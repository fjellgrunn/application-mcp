import { reference, scopeOf } from "./exact.js";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, createHash } from "node:crypto";
import type { Shard } from "@fjell/sync";
import { isDeepStrictEqual as equal } from "node:util";
import { z } from "zod";
import {
  type Row,
  type Grant,
  type Question,
  merge,
  supports,
  binding,
  version,
  owner,
  evidence,
  target,
} from "./provider.js";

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
export type Proof = z.infer<typeof selection> & { reference: string };
export type Suggestion = Proof & {
  label: z.infer<typeof label>;
  review: "suggested" | "owner-approved" | "owner-rejected";
  idempotencyKey: string;
};
const recorded = selection.extend({
  reference: evidence.shape.reference,
  label,
  review: z.enum(["suggested", "owner-approved", "owner-rejected"]),
  idempotencyKey: z.uuid(),
});
function provenance(g: Grant) {
  return {
    view: "failed-tests/1",
    scope: scopeOf(g),
    namespace: g.scope,
    subject: createHash("sha256")
      .update(JSON.stringify([g.epoch, g.principal]))
      .digest("hex"),
    expires: g.expires,
    model: g.model,
    prompt: g.prompt,
  };
}
type Reading = ReturnType<typeof reference> & {
  revisions: Partial<Question["required"]>;
} & { suggestions?: Suggestion[] };
type Change = {
  id: string;
  kind: "snapshot" | "changed" | "withdrawn";
  reading: Reading;
};
interface Watch {
  q: Question;
  reading: Reading;
  events: Change[];
}
export interface State {
  rows: Row[];
  suggestions: Suggestion[];
  proofs: (Proof & { disputed: boolean })[];
  watches: Watch[];
  closed: boolean;
}
// Contradictory excerpt references have no tie breaker. Only an owner
// revision advance can restore interpretation support for that source.
export function witness(s: State, p: Proof) {
  if (!supports(s.rows, p.shard, p.id, p.rev)) return false;
  const prior = s.proofs.find(
    (x) => x.shard === p.shard && x.id === p.id && x.rev === p.rev,
  );
  if (!prior) {
    s.proofs.push({
      shard: p.shard,
      id: p.id,
      rev: p.rev,
      reference: p.reference,
      disputed: false,
    });
    return true;
  }
  if (prior.reference !== p.reference) prior.disputed = true;
  return !prior.disputed;
}
export function read(state: State, q: Question): Reading {
  const required = { ...q.required };
  const revisions: Reading["revisions"] = {};
  for (const r of state.rows) {
    revisions[r.shard] = r.rev;
    required[r.shard] = Math.max(required[r.shard], r.rev);
  }
  const a = { ...reference(state.rows, { ...q, required }), revisions };
  if (!q.detail) return a;
  return {
    ...a,
    suggestions: state.suggestions.filter(
      (s) => s.review !== "owner-rejected" && s.rev >= q.required[s.shard],
    ),
  };
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
function meaning(r: Reading) {
  // An identical result at a later cut is silent. The stored reading still
  // advances so a subsequent resource read returns the latest revisions.
  const { revisions: _, ...rest } = r;
  return rest;
}
function refresh(s: State) {
  const changed: Question[] = [];
  s.proofs = s.proofs.filter((p) =>
    p.disputed
      ? s.rows.some((r) => r.shard === p.shard && r.rev === p.rev)
      : supports(s.rows, p.shard, p.id, p.rev),
  );
  s.suggestions.sort((a, b) =>
    a.shard < b.shard ? -1 : a.shard > b.shard ? 1 : a.id - b.id,
  );
  s.suggestions = s.suggestions.filter((p) => witness(s, p));
  for (const watch of s.watches) {
    const reading = read(s, watch.q);
    const old = watch.reading;
    watch.reading = reading;
    if (same(meaning(old), meaning(reading))) continue;
    const lost =
      (old.confirmedCount !== null && reading.confirmedCount === null) ||
      old.ids?.some(
        ([s, id]) => !reading.ids?.some(([n, i]) => s === n && i === id),
      ) ||
      old.suggestions?.some(
        (p) =>
          !reading.suggestions?.some(
            (n) => n.idempotencyKey === p.idempotencyKey,
          ),
      );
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
export function poll(s: State, q: Question, cursor?: string) {
  let w = s.watches.find((x) => same(x.q, q));
  if (!w) {
    // Keep the two published resources pinned. Expired custom watches
    // transparently resnapshot on their next cursor-based request.
    if (s.watches.length >= 16) {
      const oldest = s.watches.findIndex((x) => !same(x.q.required, target));
      s.watches.splice(oldest, 1);
    }
    const reading = read(s, q);
    w = {
      q,
      reading,
      events: [{ id: randomUUID(), kind: "snapshot", reading }],
    };
    s.watches.push(w);
  }
  const index = w.events.findIndex((x) => x.id === cursor);
  const current = w.events.at(-1)!;
  if (index === -1)
    return {
      status: cursor ? "resnapshot" : "snapshot",
      cursor: current.id,
      reading: w.reading,
    };
  const events = w.events.slice(index + 1, index + 3);
  if (events.length === 2 && Buffer.byteLength(JSON.stringify(events)) > 3000)
    events.pop();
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
  #db: DatabaseSync;
  #listeners = new Set<(key: string, q: Question[]) => void>();
  constructor(path = ":memory:") {
    this.#db = new DatabaseSync(path);
    this.#db.exec(
      "PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS audiences_v1(audience TEXT PRIMARY KEY, context TEXT NOT NULL); CREATE TABLE IF NOT EXISTS questions_v1(context TEXT PRIMARY KEY, state TEXT NOT NULL)",
    );
  }
  close() {
    this.#db.close();
  }
  listen(fn: (key: string, q: Question[]) => void) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }
  transaction<T>(g: Grant, fn: (s: State) => T): T {
    const key = JSON.stringify(binding(g));
    this.#db.exec("BEGIN IMMEDIATE");
    let changed: Question[], result: T;
    try {
      this.#db
        .prepare("INSERT OR IGNORE INTO audiences_v1 VALUES (?,?)")
        .run(g.epoch, key);
      if (!this.#matches(g, key)) throw Error("denied");
      const row = this.#db
        .prepare("SELECT state FROM questions_v1 WHERE context=?")
        .get(key);
      const s: State = row
        ? JSON.parse(String(row.state))
        : { rows: [], proofs: [], suggestions: [], watches: [], closed: false };
      if (s.closed || g.expires <= Date.now()) throw Error("denied");
      result = fn(s);
      changed = refresh(s);
      const encoded = JSON.stringify(s);
      if (encoded !== row?.state)
        this.#db
          .prepare("INSERT OR REPLACE INTO questions_v1 VALUES (?,?)")
          .run(key, encoded);
      this.#db.exec("COMMIT");
    } catch (e) {
      this.#db.exec("ROLLBACK");
      throw e;
    }
    if (changed.length) for (const fn of this.#listeners) fn(key, changed);
    return structuredClone(result);
  }
  #matches(g: Grant, key: string) {
    const bound = this.#db
      .prepare("SELECT context FROM audiences_v1 WHERE audience=?")
      .get(g.epoch);
    return !bound || bound.context === key;
  }
  usable(g: Grant) {
    if (!this.#matches(g, JSON.stringify(binding(g)))) return false;
    const row = this.#db
      .prepare("SELECT state FROM questions_v1 WHERE context=?")
      .get(JSON.stringify(binding(g)));
    return (
      g.expires > Date.now() && (!row || !JSON.parse(String(row.state)).closed)
    );
  }
  cursor(g: Grant, detail: boolean) {
    const raw = this.#db
      .prepare("SELECT state FROM questions_v1 WHERE context=?")
      .get(JSON.stringify(binding(g)));
    const state: State = JSON.parse(String(raw?.state ?? "{}"));
    return state.watches
      ?.find((w) => w.q.detail === detail && same(w.q.required, target))
      ?.events.at(-1)?.id;
  }
  /** Trusted host only. Export the already sampled record, never log text. */
  recorded(g: Grant) {
    if (g.access !== "evidence") throw Error("denied");
    return this.transaction(g, (s) => ({
      context: provenance(g),
      records: s.suggestions,
      disputes: s.proofs
        .filter((p) => p.disputed)
        .map(({ shard, id, rev }) => ({ shard, id, rev })),
    }));
  }
  /** Require a live host-verified grant for this exact recording authority.
   * The verifier checks the authenticated origin, evidence references and
   * owner approval if present. It must never trust peer-supplied roles. */
  applyRecorded(
    g: Grant,
    packet: unknown,
    verify: (copy: ReturnType<Journal["recorded"]>) => boolean,
  ) {
    if (g.access !== "evidence") throw Error("denied");
    const { context, records, disputes } = z
      .strictObject({
        context: z.unknown(),
        records: z.array(recorded).max(9),
        disputes: z.array(selection).max(9),
      })
      .parse(packet);
    const expected = provenance(g);
    if (
      !equal(context, expected) ||
      verify(structuredClone({ context: expected, records, disputes })) !== true
    )
      throw Error("denied");
    this.transaction(g, (s) => {
      for (const conflict of disputes) {
        const head = s.rows.find((r) => r.shard === conflict.shard);
        if (!head || head.rev < conflict.rev) throw Error("source-required");
        if (head.rev > conflict.rev) continue;
        const proof = s.proofs.find(
          (p) =>
            p.shard === conflict.shard &&
            p.id === conflict.id &&
            p.rev === conflict.rev,
        );
        if (proof) proof.disputed = true;
        else s.proofs.push({ ...conflict, reference: "", disputed: true });
      }
      for (const r of records) {
        if (!supports(s.rows, r.shard, r.id, r.rev)) throw Error("withdrawn");
        if (!witness(s, r)) continue;
        const prior = s.suggestions.find(
          (p) =>
            p.idempotencyKey === r.idempotencyKey ||
            (p.shard === r.shard && p.id === r.id),
        );
        if (!prior) s.suggestions.push(r);
        else if (!equal({ ...prior, review: r.review }, r))
          throw Error("owner-review-required");
        else if (r.review !== "suggested") {
          if (prior.review !== "suggested" && prior.review !== r.review)
            throw Error("owner-review-required");
          prior.review = r.review;
        }
      }
    });
  }
  receive(g: Grant, rows: unknown[]) {
    this.transaction(g, (s) => {
      s.rows = merge(s.rows, rows);
    });
  }
  revoke(g: Grant) {
    const key = JSON.stringify(binding(g));
    this.#db
      .prepare("INSERT OR REPLACE INTO questions_v1 VALUES (?,?)")
      .run(key, '{"closed":true}');
    for (const fn of this.#listeners) fn(key, []);
  }
  reject(g: Grant, id: string) {
    return this.#review(g, id, "owner-rejected");
  }
  approve(g: Grant, id: string) {
    return this.#review(g, id, "owner-approved");
  }
  #review(g: Grant, id: string, decision: "owner-approved" | "owner-rejected") {
    return this.transaction(g, (s) => {
      const entry = s.suggestions.find((x) => x.idempotencyKey === id);
      if (!entry) throw Error("missing");
      if (entry.review !== "suggested" && entry.review !== decision)
        throw Error("owner-review-required");
      entry.review = decision;
      return entry;
    });
  }
}
export function sourceKey(g: Grant, shard: Shard, id: number) {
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
