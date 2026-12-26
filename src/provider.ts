import { frontier, shards, snapshot, type Shard, type Cut } from "@fjell/sync";
import { z } from "zod";
export const view = "failed-tests/1";
export const version = z.int().positive();
export const owner = z.enum(shards);
export const cut = z.strictObject({
  linux: version,
  mac: version,
  win: version,
});
export const question = z.strictObject({ required: cut, detail: z.boolean() });
export type Question = z.infer<typeof question>;
const code = z.string().regex(/^[a-zA-Z0-9_.:\/-]{1,64}$/);
const parent = z.strictObject({
  kt: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)
    .refine(
      (x) =>
        !Object.hasOwn(Object.prototype, x) &&
        !["prototype", "test", "shard", "build"].includes(x),
    ),
  pk: z.union([z.int().refine((x) => !Object.is(x, -0)), code]),
});
/** This object is supplied by the host, never by a tool argument. A grant
 * covers the entire fixed three-owner view or none of it. */
export const grant = z.strictObject({
  principal: code,
  scope: code,
  schema: z.enum(["ci/1", "test/1"]),
  parents: z
    .array(parent)
    .max(3)
    .refine((ps) => new Set(ps.map((p) => p.kt)).size === ps.length),
  policy: code,
  epoch: code,
  expires: version,
  access: z.enum(["count", "identity", "evidence"]),
  model: code,
  prompt: code,
});
export type Grant = z.infer<typeof grant>;
export function binding(g: Grant) {
  return {
    view,
    build: 84,
    filter: "failed",
    order: "shard,id",
    ...grant.parse(g),
  };
}
export type Claim = ReturnType<typeof snapshot>;
const marker = z.strictObject({
  view: z.literal(view),
  build: z.literal(84),
  shard: owner,
  rev: version,
});
const tombstone = marker.extend({ deleted: z.literal(true) });
const empty = marker.extend({
  failed: z.literal(0),
  total: z.literal(0),
  ids: z.tuple([]),
});
const dispute = marker.extend({ disputed: z.literal(true) });
type Marker = z.infer<typeof tombstone> | z.infer<typeof dispute>;
export type Row = Claim | Marker;
export interface Source {
  // Private owner feed. A scoped adapter supplies only requested evidence.
  pull(
    scope: string,
    required: Cut,
    detail: boolean,
    missing: Shard[],
  ): unknown[];
  // Only pre-redacted excerpts. The host must enforce policy before reading.
  excerpt(
    shard: Shard,
    id: number,
    rev: number,
  ): { reference: string; text: string } | null;
}
export const evidence = z.strictObject({
  reference: code,
  text: z.string().max(512),
});
export function merge(previous: Row[], received: unknown[]): Row[] {
  if (!Array.isArray(received) || received.length > 128) throw Error("batch");
  const incoming = Array.from(received, (value) => {
    const removed = empty.safeParse(value);
    if (removed.success)
      return {
        ...marker.parse({
          view,
          build: 84,
          shard: removed.data.shard,
          rev: removed.data.rev,
        }),
        deleted: true as const,
      };
    const flag = z.union([tombstone, dispute]).safeParse(value);
    return flag.success ? flag.data : snapshot(value);
  });
  const all = [...previous, ...incoming];
  return shards.flatMap<Row>((shard) => {
    const local = all.filter((r) => r.shard === shard);
    const rev = Math.max(...local.map((r) => r.rev));
    const rows = local.filter((r) => r.rev === rev);
    const base = { view, build: 84, shard, rev } as const;
    const deleted = rows.some((r) => "deleted" in r);
    if (
      rows.some((r) => "disputed" in r) ||
      (deleted && rows.some((r) => "failed" in r))
    )
      return [{ ...base, disputed: true }];
    if (deleted) return [{ ...base, deleted: true }];
    return frontier(rows);
  });
}
export function supports(rows: Row[], shard: Shard, id: number, rev: number) {
  const claims = rows.filter((r) => r.shard === shard);
  const row = claims[0];
  return (
    claims.length === 1 &&
    row?.rev === rev &&
    "failed" in row &&
    !!row.ids?.includes(id)
  );
}
export const initial: Claim[] = [
  { view, build: 84, shard: "linux", rev: 1, total: 3, failed: 1, ids: [0] },
  { view, build: 84, shard: "mac", rev: 1, total: 3, failed: 2 },
];
export const target = Object.freeze({ linux: 2, mac: 2, win: 1 });
export const synthetic: Grant = {
  principal: "demo",
  scope: "fixture",
  schema: "test/1",
  parents: [{ kt: "project", pk: 0 }],
  policy: "synthetic:1",
  epoch: "fixture-1",
  expires: Number.MAX_SAFE_INTEGER,
  access: "evidence",
  model: "example-1",
  prompt: "triage-1",
};
export class Reference implements Source {
  pull(
    scope: string,
    _required: Cut,
    detail: boolean,
    missing: readonly Shard[] = shards,
  ) {
    if (scope !== synthetic.scope) throw Error("scope");
    return missing.map((shard) => {
      const ids = { linux: [1], mac: [2], win: [] }[shard];
      return {
        view,
        build: 84,
        shard,
        rev: target[shard],
        failed: ids.length,
        total: 3,
        ...(detail ? { ids } : {}),
      };
    });
  }
  excerpt(shard: Shard, id: number, rev: number) {
    if (shard === "linux" && rev === 2 && id === 1)
      return {
        reference: "L2-1",
        text: "Readiness probe timed out after 30 seconds. Process still starting.",
      };
    if (shard === "mac" && rev === 2 && id === 2)
      return {
        reference: "M2-2",
        text: "Expected rows [a,b]. Received [b,a].",
      };
    return null;
  }
}
