import { randomUUID } from "node:crypto";
import { z } from "zod";
import {} from "@fjell/sync";
import { exact, scopeOf } from "./exact.js";
import { Journal, witness, sourceKey, label, selection, poll, } from "./journal.js";
import { binding, evidence, grant, question, supports, } from "./provider.js";
export const args = {
    ask: question,
    refine: question,
    excerpt: selection,
    propose: z.strictObject({ receipt: z.uuid(), label }),
    poll: question.extend({ cursor: z.uuid().optional() }),
};
const denied = { status: "access-lost", next: "stop" };
const invalid = { status: "invalid-request", next: "stop" };
export function toolResult(data) {
    return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
        isError: ["invalid-request", "access-lost", "limit"].includes(String(data.status)),
    };
}
export class Session {
    #receipts = new Map();
    #g;
    #key;
    #provider;
    #journal;
    #current;
    #optimize;
    #closed = false;
    #listeners = new Set();
    #stop;
    metrics = {
        calls: 0,
        backendReads: 0,
        backendBytes: 0,
        modelBytes: 0,
        sdkBytes: 0,
    };
    constructor(journal, source, current, optimize = false) {
        this.#journal = journal;
        this.#provider = source;
        this.#current = current;
        this.#optimize = optimize;
        this.#g = grant.parse(current());
        this.#key = JSON.stringify(binding(this.#g));
        this.#stop = journal.listen((key, questions) => {
            if (this.#key !== key)
                return;
            if (!questions.length || !this.active())
                this.close();
            else
                for (const fn of this.#listeners)
                    fn(questions);
        });
    }
    get identities() {
        return this.#g.access !== "count";
    }
    active() {
        if (this.#closed)
            return false;
        try {
            const fresh = this.#current();
            return (!!fresh &&
                this.#journal.usable(this.#g) &&
                this.#key === JSON.stringify(binding(fresh)));
        }
        catch {
            return false;
        }
    }
    close() {
        if (this.#closed)
            return;
        this.#closed = true;
        this.#stop();
        this.#receipts.clear();
        for (const fn of this.#listeners)
            fn([]);
        this.#listeners.clear();
    }
    checkAccess() {
        if (!this.active())
            this.close();
        return !this.#closed;
    }
    cursor(detail) {
        if (!this.checkAccess() || (detail && !this.identities))
            return;
        return this.#journal.cursor(this.#g, detail);
    }
    onChange(fn) {
        this.#listeners.add(fn);
    }
    call(name, input, delivery = "tool") {
        if (!this.checkAccess())
            return denied;
        if (++this.metrics.calls > 64 || this.metrics.sdkBytes > 120000 - 8192)
            return { status: "limit", next: "stop" };
        try {
            if (!Object.hasOwn(args, name) ||
                Buffer.byteLength(JSON.stringify(input)) > 2048)
                return invalid;
            const out = this.#run(name, input);
            if (!this.checkAccess())
                return denied;
            // Include the SDK's text and structured forms, plus the full binding.
            // Trim the page before choosing its cursor. Never strand a large page.
            if (name === "poll" &&
                Array.isArray(out.events) &&
                out.events.length > 1 &&
                Buffer.byteLength(JSON.stringify(toolResult(out))) > 8192) {
                out.events.pop();
                out.cursor = out.events[0].id;
                out.more = true;
            }
            const text = JSON.stringify(out);
            const payload = delivery === "tool"
                ? toolResult(out)
                : delivery === "subscribe"
                    ? {}
                    : {
                        contents: [
                            { uri: delivery, mimeType: "application/json", text },
                        ],
                    };
            const bytes = Buffer.byteLength(JSON.stringify(payload));
            if (bytes > 8192)
                return { status: "limit", next: "stop" };
            this.metrics.sdkBytes += bytes;
            if (delivery !== "subscribe")
                this.metrics.modelBytes += Buffer.byteLength(text);
            return out;
        }
        catch {
            return this.checkAccess() ? invalid : denied;
        }
    }
    #record(value) {
        this.metrics.backendReads++;
        this.metrics.backendBytes += Buffer.byteLength(JSON.stringify(value));
        if (!this.active())
            throw Error("denied");
        return value;
    }
    #run(name, input) {
        const g = this.#g, j = this.#journal;
        if (name === "excerpt" || name === "propose") {
            if (g.access !== "evidence")
                return denied;
            if (name === "excerpt") {
                const { shard, id, rev } = selection.parse(input);
                if (!j.transaction(g, (s) => supports(s.rows, shard, id, rev)))
                    return { status: "unsupported", next: "stop" };
                const value = this.#record(this.#provider.excerpt(shard, id, rev));
                if (!value)
                    return { status: "unavailable-history", next: "stop" };
                const { reference, text } = evidence.parse(value);
                if (!j.transaction(g, (s) => witness(s, { shard, id, rev, reference })))
                    return { status: "withdrawn", next: "stop" };
                const receipt = randomUUID();
                this.#receipts.set(receipt, { shard, id, rev, reference });
                return {
                    kind: "untrusted-excerpt",
                    key: sourceKey(g, shard, id),
                    rev,
                    reference,
                    text,
                    receipt,
                    next: "propose-or-stop",
                };
            }
            const req = args.propose.parse(input);
            const proof = this.#receipts.get(req.receipt);
            if (!proof)
                return invalid;
            return j.transaction(g, (s) => this.#suggest(s, proof, req.label));
        }
        const req = args.poll.parse(input);
        if (req.detail && g.access === "count")
            return denied;
        const q = { required: req.required, detail: req.detail };
        if (name === "poll")
            return {
                question: {
                    version: "follow/1",
                    view: "failed-tests/1",
                    scope: scopeOf(g),
                    ...q,
                },
                ...j.transaction(g, (s) => poll(s, q, req.cursor)),
            };
        question.parse(input);
        const read = () => j.transaction(g, (s) => {
            const result = exact(g, s.rows, q, () => this.active(), this.#optimize);
            const a = result.answer;
            const gaps = Object.fromEntries(a.gaps);
            const ids = q.detail && !a.gaps.length
                ? {
                    linux: [],
                    mac: [],
                    win: [],
                }
                : null;
            if (ids)
                for (const [owner, id] of a.ids)
                    ids[owner].push(id);
            const revisions = Object.fromEntries(s.rows.map((r) => [r.shard, r.rev]));
            const suggestions = q.detail
                ? s.suggestions.filter((p) => p.review !== "owner-rejected" && p.rev === q.required[p.shard])
                : undefined;
            return {
                kind: "derived",
                binding: result.binding,
                observedCount: a.observedCount,
                confirmedCount: a.confirmedCount,
                total: a.confirmedTotal,
                ids,
                gaps,
                revisions,
                ...(q.detail ? { supported: a.ids, suggestions } : {}),
            };
        });
        const before = read();
        const missing = Object.entries(before.gaps)
            .filter(([, reason]) => ["outdated", "missing", "insufficient-detail"].includes(reason))
            .map(([shard]) => shard);
        if (name === "refine" && missing.length) {
            const batch = this.#record(this.#provider.pull(g.scope, { ...q.required }, q.detail, missing));
            j.receive(g, batch);
            return { ...read(), next: "stop" };
        }
        return { ...before, next: missing.length ? "refine" : "stop" };
    }
    #suggest(s, proof, value) {
        const { shard, id, rev, reference } = proof;
        if (!witness(s, proof))
            return { status: "withdrawn", next: "stop" };
        const g = this.#g;
        let suggestion = s.suggestions.find((p) => p.shard === shard && p.id === id && p.rev === rev);
        if (suggestion &&
            (suggestion.label !== value || suggestion.reference !== reference))
            return { status: "owner-review-required", next: "stop" };
        if (suggestion?.review === "owner-rejected")
            return { status: "withdrawn", next: "stop" };
        if (!suggestion) {
            suggestion = {
                ...proof,
                label: value,
                idempotencyKey: randomUUID(),
                review: "suggested",
            };
            s.suggestions.push(suggestion);
        }
        return {
            kind: "interpretation",
            ...suggestion,
            model: g.model,
            prompt: g.prompt,
            schema: g.schema,
            redaction: g.policy,
            key: sourceKey(g, shard, id),
            next: "stop",
        };
    }
}
