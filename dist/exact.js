import { createProvider, profile, } from "@fjell/read-provider";
import { shards } from "@fjell/sync";
import { isDeepStrictEqual as equal } from "node:util";
import { view } from "./provider.js";
export function scopeOf(g) {
    const loc = g.parents.map((p) => ({ kt: p.kt, lk: p.pk }));
    return {
        audience: g.epoch,
        policy: g.policy,
        schema: "test/1",
        key: { kt: "build", pk: 84, ...(loc.length ? { loc } : {}) },
        filters: {},
        order: ["shard", "id"],
    };
}
/** Independent exact-cut oracle over the reduced frontier. Only the latest
 * revision survives. Do not substitute a minimum-cut answer for history. */
export function reference(rows, q) {
    const gaps = [], ids = [];
    let observedCount = 0, total = 0;
    for (const shard of shards) {
        const own = rows.filter((r) => r.shard === shard);
        const r = own[0];
        if (!r)
            gaps.push([shard, "missing"]);
        else if (r.rev > q.required[shard])
            gaps.push([shard, "unavailable-history"]);
        else if (own.length > 1 || "disputed" in r)
            gaps.push([shard, "disputed"]);
        else {
            if ("failed" in r)
                observedCount += r.failed;
            if (r.rev < q.required[shard])
                gaps.push([shard, "outdated"]);
            else if ("failed" in r) {
                total += r.total;
                if (q.detail) {
                    if (!r.ids)
                        gaps.push([shard, "insufficient-detail"]);
                    else
                        for (const id of r.ids)
                            ids.push([shard, id]);
                }
            }
        }
    }
    const confirmed = gaps.every(([, gap]) => gap === "insufficient-detail");
    return {
        observedCount,
        confirmedCount: confirmed ? observedCount : null,
        confirmedTotal: confirmed ? total : null,
        ...(q.detail ? { ids } : {}),
        gaps,
    };
}
/** The host has already authorized every stored row. Recheck on every
 * page. One bounded provider per call avoids sharing a grant or cursor. */
export function exact(g, rows, q, authorize, optimize = false) {
    const scope = scopeOf(g), detail = q.detail ? "ids" : "count";
    const binding = {
        profile,
        view,
        scope,
        required: q.required,
        detail,
    };
    if (!authorize())
        throw Error("denied");
    const expected = reference(rows, q);
    // A dispute flag (withheld competing rows) cannot be turned back into
    // owner claims. Use the local reader for this explicitly marked case.
    if (rows.some((r) => "disputed" in r))
        return { binding, answer: expected };
    const p = createProvider({
        scope,
        owners: [...shards],
        authorize,
        optimize,
        pageSize: 1,
    });
    try {
        for (const r of rows) {
            if ("disputed" in r)
                continue;
            const { shard, rev } = r;
            p.accept(shard, [
                {
                    shard,
                    rev,
                    ...("deleted" in r
                        ? { total: 0, failed: 0, ids: [] }
                        : {
                            total: r.total,
                            failed: r.failed,
                            ...(r.ids ? { ids: r.ids } : {}),
                        }),
                },
            ]);
        }
        const page = p.read(view, scope, q.required, detail);
        const { answer } = page;
        let cursor = page.next;
        while (cursor) {
            const more = p.read(view, scope, q.required, detail, cursor);
            if (!equal(more.binding, binding))
                throw Error("binding");
            answer.ids.push(...more.answer.ids);
            cursor = more.next;
        }
        if (!equal(page.binding, binding) || !equal(answer, expected))
            throw Error("provider mismatch");
        return { binding, answer };
    }
    finally {
        p.close();
    }
}
