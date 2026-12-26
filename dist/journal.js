import { reference, scopeOf } from "./exact.js";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual as equal } from "node:util";
import { z } from "zod";
import { merge, supports, binding, version, owner, evidence, } from "./provider.js";
export const label = z.enum([
    "readiness-timeout",
    "unexpected-order",
    "undetermined",
]);
export const selection = z.strictObject({
    shard: owner,
    id: z
        .int()
        .min(0)
        .max(2)
        .refine((n) => !Object.is(n, -0)),
    rev: version,
});
const recorded = selection.extend({
    reference: evidence.shape.reference,
    label,
    review: z.enum(["suggested", "owner-approved"]),
    idempotencyKey: z.uuid(),
});
function provenance(g) {
    return {
        view: "failed-tests/1",
        scope: scopeOf(g),
        namespace: g.scope,
        expires: g.expires,
        model: g.model,
        prompt: g.prompt,
    };
}
export function read(state, q) {
    const required = { ...q.required };
    const revisions = {};
    for (const r of state.rows) {
        revisions[r.shard] = r.rev;
        required[r.shard] = Math.max(required[r.shard], r.rev);
    }
    const a = { ...reference(state.rows, { ...q, required }), revisions };
    if (!q.detail)
        return a;
    return {
        ...a,
        suggestions: state.suggestions.filter((s) => s.rev >= q.required[s.shard]),
    };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function meaning(r) {
    // An identical result at a later cut is silent. The stored reading still
    // advances so a subsequent resource read returns the latest revisions.
    const { revisions: _, ...rest } = r;
    return rest;
}
function refresh(s) {
    const changed = [];
    s.suggestions.sort((a, b) => a.shard < b.shard ? -1 : a.shard > b.shard ? 1 : a.id - b.id);
    s.suggestions = s.suggestions.filter((p) => supports(s.rows, p.shard, p.id, p.rev));
    for (const watch of s.watches) {
        const reading = read(s, watch.q);
        const old = watch.reading;
        watch.reading = reading;
        if (same(meaning(old), meaning(reading)))
            continue;
        const lost = (old.confirmedCount !== null && reading.confirmedCount === null) ||
            old.ids?.some(([s, id]) => !reading.ids?.some(([n, i]) => s === n && i === id)) ||
            old.suggestions?.some((p) => !reading.suggestions?.some((n) => n.idempotencyKey === p.idempotencyKey));
        watch.events.push({
            id: randomUUID(),
            kind: lost ? "withdrawn" : "changed",
            reading,
        });
        watch.events = watch.events.slice(-8);
        changed.push(watch.q);
    }
    return changed;
}
export function poll(s, q, cursor) {
    let w = s.watches.find((x) => same(x.q, q));
    if (!w) {
        if (s.watches.length >= 16)
            throw Error("capacity");
        const reading = read(s, q);
        w = {
            q,
            reading,
            events: [{ id: randomUUID(), kind: "snapshot", reading }],
        };
        s.watches.push(w);
    }
    const index = w.events.findIndex((x) => x.id === cursor);
    const current = w.events.at(-1);
    if (index === -1)
        return {
            status: cursor ? "resnapshot" : "snapshot",
            cursor: current.id,
            reading: w.reading,
        };
    const events = w.events.slice(index + 1, index + 3);
    return {
        status: "delta",
        events,
        cursor: events.at(-1)?.id ?? cursor,
        more: index + 1 + events.length < w.events.length,
    };
}
/** Exact context is part of the primary key. Never store record text,
 * transport addresses or model credentials here. */
export class Journal {
    #db;
    #listeners = new Set();
    constructor(path = ":memory:") {
        this.#db = new DatabaseSync(path);
        this.#db.exec("PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS questions_v1(context TEXT PRIMARY KEY, state TEXT NOT NULL)");
    }
    close() {
        this.#db.close();
    }
    listen(fn) {
        this.#listeners.add(fn);
        return () => this.#listeners.delete(fn);
    }
    transaction(g, fn) {
        const key = JSON.stringify(binding(g));
        this.#db.exec("BEGIN IMMEDIATE");
        let changed, result;
        try {
            const row = this.#db
                .prepare("SELECT state FROM questions_v1 WHERE context=?")
                .get(key);
            const s = row
                ? JSON.parse(String(row.state))
                : { rows: [], suggestions: [], watches: [], closed: false };
            if (s.closed || g.expires <= Date.now())
                throw Error("denied");
            result = fn(s);
            changed = refresh(s);
            const encoded = JSON.stringify(s);
            if (encoded !== row?.state)
                this.#db
                    .prepare("INSERT OR REPLACE INTO questions_v1 VALUES (?,?)")
                    .run(key, encoded);
            this.#db.exec("COMMIT");
        }
        catch (e) {
            this.#db.exec("ROLLBACK");
            throw e;
        }
        if (changed.length)
            for (const fn of this.#listeners)
                fn(key, changed);
        return structuredClone(result);
    }
    usable(g) {
        const row = this.#db
            .prepare("SELECT state FROM questions_v1 WHERE context=?")
            .get(JSON.stringify(binding(g)));
        return (g.expires > Date.now() && (!row || !JSON.parse(String(row.state)).closed));
    }
    /** Trusted host only. Export the already sampled record, never log text. */
    recorded(g) {
        if (g.access !== "evidence")
            throw Error("denied");
        return this.transaction(g, (s) => ({
            context: provenance(g),
            records: s.suggestions,
        }));
    }
    /** Require a live host-verified grant for this exact recording authority.
     * The verifier checks the authenticated origin, evidence references and
     * owner approval if present. It must never trust peer-supplied roles. */
    applyRecorded(g, packet, verify) {
        if (g.access !== "evidence")
            throw Error("denied");
        const { context, records } = z
            .strictObject({ context: z.unknown(), records: z.array(recorded).max(9) })
            .parse(packet);
        const expected = provenance(g);
        if (!equal(context, expected) ||
            verify(structuredClone({ context: expected, records })) !== true)
            throw Error("denied");
        this.transaction(g, (s) => {
            for (const r of records) {
                if (!supports(s.rows, r.shard, r.id, r.rev))
                    throw Error("withdrawn");
                const prior = s.suggestions.find((p) => p.idempotencyKey === r.idempotencyKey ||
                    (p.shard === r.shard && p.id === r.id));
                if (!prior)
                    s.suggestions.push(r);
                else if (!equal({ ...prior, review: r.review }, r))
                    throw Error("owner-review-required");
                else if (r.review === "owner-approved")
                    prior.review = r.review;
            }
        });
    }
    receive(g, rows) {
        this.transaction(g, (s) => {
            s.rows = merge(s.rows, rows);
        });
    }
    revoke(g) {
        const key = JSON.stringify(binding(g));
        this.#db
            .prepare("INSERT OR REPLACE INTO questions_v1 VALUES (?,?)")
            .run(key, '{"closed":true}');
        for (const fn of this.#listeners)
            fn(key, []);
    }
    approve(g, id) {
        return this.transaction(g, (s) => {
            const entry = s.suggestions.find((x) => x.idempotencyKey === id);
            if (!entry)
                throw Error("missing");
            entry.review = "owner-approved";
            return entry;
        });
    }
}
export function sourceKey(g, shard, id) {
    return {
        kt: "test",
        pk: id,
        loc: [
            { kt: "shard", lk: shard },
            { kt: "build", lk: 84 },
            ...g.parents.map(({ kt, pk }) => ({ kt, lk: pk })),
        ],
    };
}
