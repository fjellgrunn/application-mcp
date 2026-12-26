import { reference } from "./exact.js";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type { Shard } from "@fjell/sync";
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
} from "./provider.js";

export const label = z.enum([
  "readiness-timeout",
  "unexpected-order",
  "undetermined",
]);
export const selection = z.strictObject({
  shard: owner,
  id: z.int().min(0).max(2),
  rev: version,
});
export type Proof = z.infer<typeof selection> & { reference: string };
export type Suggestion = Proof & {
  label: z.infer<typeof label>;
  review: "suggested" | "owner-approved";
  idempotencyKey: string;
};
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
  watches: Watch[];
  closed: boolean;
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
    suggestions: state.suggestions.filter((s) => s.rev >= q.required[s.shard]),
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
  s.suggestions = s.suggestions.filter((p) =>
    supports(s.rows, p.shard, p.id, p.rev),
  );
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
    if (s.watches.length >= 16) throw Error("capacity");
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
      "PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS questions_v1(context TEXT PRIMARY KEY, state TEXT NOT NULL)",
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
      const row = this.#db
        .prepare("SELECT state FROM questions_v1 WHERE context=?")
        .get(key);
      const s: State = row
        ? JSON.parse(String(row.state))
        : { rows: [], suggestions: [], watches: [], closed: false };
      if (s.closed) throw Error("denied");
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
  approve(g: Grant, id: string) {
    return this.transaction(g, (s) => {
      const entry = s.suggestions.find((x) => x.idempotencyKey === id);
      if (!entry) throw Error("missing");
      entry.review = "owner-approved";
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
