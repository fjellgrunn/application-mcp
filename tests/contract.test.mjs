import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { exact, reference, scopeOf } from "../dist/exact.js";
import { view, synthetic, merge, target } from "../dist/provider.js";
const file = readFileSync("fixtures/build-84.json");
const fixture = JSON.parse(file);
test("A's reviewed fixture matches the independent reader and both provider modes", () => {
  assert.equal(
    createHash("sha256").update(file).digest("hex"),
    "6ae64316dc3d54fa26b5b46a44c1d92e2a6af42ef8bc69631fcb441207f04fb9",
  );
  let rows = [];
  for (const { name, send, required, expected } of fixture.steps) {
    rows = merge(
      rows,
      send.map((x) => ({ ...x, view, build: 84 })),
    );
    const q = { required, detail: true };
    assert.deepEqual(reference(rows, q), expected, name);
    for (const optimize of [false, true]) {
      const { binding, answer } = exact(
        synthetic,
        rows,
        q,
        () => true,
        optimize,
      );
      assert.deepEqual(answer, expected, name);
      assert.deepEqual(binding, {
        view,
        scope: scopeOf(synthetic),
        profile: fixture.profile,
        required,
        detail: "ids",
      });
      assert.equal(
        Object.hasOwn(
          exact(synthetic, rows, { ...q, detail: false }, () => true, optimize)
            .answer,
          "ids",
        ),
        false,
      );
    }
  }
});
test("authorization checked on continuation and full typed path retained", () => {
  const rows = merge(
    [],
    fixture.steps
      .slice(0, 3)
      .flatMap((s) => s.send)
      .map((x) => ({ ...x, view, build: 84 })),
  );
  const g = {
    ...synthetic,
    parents: [
      { kt: "team", pk: 0 },
      { kt: "region", pk: "0" },
    ],
  };
  const q = { required: target, detail: true };
  let calls = 0;
  const { binding } = exact(g, rows, q, () => {
    calls++;
    return true;
  });
  assert.deepEqual(binding.scope.key.loc, [
    { kt: "team", lk: 0 },
    { kt: "region", lk: "0" },
  ]);
  let count = 0;
  assert.throws(() => exact(g, rows, q, () => ++count < calls), /denied/i);
  assert.throws(() => exact(g, rows, q, () => false), /denied/i);
});
