// Run only in the isolated, synthetic PostgreSQL and SeaweedFS lab.
// Each process uses a fresh placement namespace and an in-memory journal.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { install, PostgresPlacement, S3Objects } from "@fjell/placement";
import { lab, season } from "./node_modules/@fjell/placement/examples/lab.mjs";
import {
  application,
  Session,
  Journal,
  Reference,
  synthetic,
  target,
  view,
} from "@fjell/application-mcp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
const env = await lab();
const journal = new Journal();
const ref = new Reference();
const session = new Session(journal, ref, () => synthetic, true);
const client = new Client({ name: "fjell-integration", version: "1.0.0" });
const server = application(session);
const [a, b] = InMemoryTransport.createLinkedPair();
const call = async (name, args) => {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, JSON.stringify(result.content));
  return result.structuredContent;
};
const item = (id, parents, fields, views = {}) => ({
  id,
  parents,
  fields,
  refs: {},
  views,
});
const profile = {
  format: "fjell.domain/1",
  name: "BuildPlacement",
  version: 1,
  items: {
    project: item("integer", [], { name: { type: "string" } }),
    build: item("integer", ["project"], { name: { type: "string" } }),
    shard: item(
      "string",
      ["build", "project"],
      { report: { type: "string" }, notes: { type: "string" } },
      { answer: ["report"] },
    ),
  },
};
const events = season[0].events;
const parents = [
  { key: { kt: "project", pk: 0 }, events, name: "Synthetic" },
  {
    key: { kt: "build", pk: 84, loc: [{ kt: "project", lk: 0 }] },
    events,
    name: "Build 84",
  },
];
const reports = ref.pull(synthetic.scope, target, true);
function pack(rows) {
  return [
    ...parents,
    ...rows.map((row) => ({
      key: {
        kt: "shard",
        pk: row.shard,
        loc: [
          { kt: "build", lk: 84 },
          { kt: "project", lk: 0 },
        ],
      },
      events,
      report: JSON.stringify(row),
      notes: "restricted synthetic detail ".repeat(500),
    })),
  ];
}
const keys = pack(reports)
  .slice(2)
  .map((x) => x.key);
const io = [];
try {
  await Promise.all([server.connect(a), client.connect(b)]);
  await install(env.pool);
  const db = new PostgresPlacement(
    env.pool,
    new S3Objects(env.client, env.bucket),
    profile,
    {
      scope: randomUUID(),
      warm: true,
      onEvent: (e) => io.push(e),
    },
  );
  let ticket = await db.create(pack(reports));
  const firstRevision = ticket.revision;
  const ingest = async (expectedRows) => {
    const rows = [];
    for (const key of keys) {
      const { value, revision } = await db.view(key, "answer", ticket.revision);
      assert.equal(revision, ticket.revision);
      assert.deepEqual(value.key, key);
      assert.deepEqual(Object.keys(value.fields), ["report"]);
      const row = JSON.parse(value.fields.report);
      assert.equal(row.shard, key.pk);
      assert.equal(row.view, view);
      assert.equal(row.build, 84);
      rows.push(row);
    }
    assert.deepEqual(rows, expectedRows);
    journal.receive(synthetic, rows);
  };
  await ingest(reports);
  for (const [shard, id, label] of [
    ["linux", 1, "readiness-timeout"],
    ["mac", 2, "unexpected-order"],
  ]) {
    const { receipt } = await call("excerpt", { shard, id, rev: 2 });
    await call("propose", { receipt, label });
  }
  const q = { required: target, detail: true };
  const baseline = await call("ask", q);
  assert.equal(baseline.confirmedCount, 2);
  assert.equal(baseline.suggestions.length, 2);
  assert.deepEqual(baseline.ids, { linux: [1], mac: [2], win: [] });
  const watches = [];
  for (const detail of [false, true]) {
    const args = { required: target, detail };
    const { cursor } = await call("poll", args);
    watches.push({ ...args, cursor });
  }
  const unchanged = async (stage, kind) => {
    assert.equal(ticket.revision, firstRevision);
    const n = io.length;
    await ingest(reports);
    assert.deepEqual(
      io.slice(n).map((e) => e.kind),
      [kind, kind, kind],
    );
    assert.deepEqual(await call("ask", q), baseline);
    for (const w of watches)
      assert.deepEqual((await call("poll", w)).events, []);
    console.log(
      stage,
      ticket.phase,
      ticket.revision,
      kind,
      io.slice(n).reduce((sum, e) => sum + e.bytes, 0),
      "bytes, no changes",
    );
  };

  // Run DDL in this disposable lab only. The containers are discarded after the read.
  await env.pool.query(
    "CREATE INDEX build84_space_rev ON fjell_placement_v1.items(space,revision)",
  );

  await unchanged("indexed", "sql");
  ticket = await db.begin(ticket, { retentionSeconds: 1 });
  for (const phase of ["copied", "verified", "cold"]) {
    ticket = await db.step(ticket);
    assert.equal(ticket.phase, phase);
    await unchanged(phase, phase === "cold" ? "range" : "sql");
  }
  await delay(1100);
  ticket = await db.reclaim(ticket);
  assert.equal(ticket.phase, "archived");
  await db.evict();
  await unchanged("archived", "range");
  await unchanged("warm", "hit");
  await db.evict();
  await unchanged("evicted", "range");
  ticket = await db.rollback(ticket);
  assert.equal(ticket.phase, "sql");
  await unchanged("rollback", "sql");
  const changed = structuredClone(reports);
  const linux = changed.find((x) => x.shard === "linux");
  linux.rev = 3;
  delete linux.ids;
  ticket = await db.replace(ticket.revision, pack(changed));
  await ingest(changed);
  assert.deepEqual((await call("poll", watches[0])).events, []);
  const ev = await call("poll", watches[1]);
  assert.equal(ev.events.length, 1);
  assert.equal(ev.events[0].kind, "withdrawn");
  assert.deepEqual(
    ev.events[0].reading.suggestions.map((s) => s.shard),
    ["mac"],
  );
  assert.deepEqual(ev.events[0].reading.ids, [["mac", 2]]);
  assert.deepEqual(await call("poll", watches[1]), ev);
  linux.ids = [0];
  ticket = await db.replace(ticket.revision, pack(changed));
  await ingest(changed);
  assert.deepEqual((await call("poll", watches[0])).events, []);
  const detail = await call("poll", { ...watches[1], cursor: ev.cursor });
  assert.deepEqual(
    detail.events.map((e) => e.kind),
    ["changed"],
  );
  assert.deepEqual(detail.events[0].reading.ids, [
    ["linux", 0],
    ["mac", 2],
  ]);
  journal.receive(synthetic, reports);
  assert.deepEqual((await call("poll", watches[0])).events, []);
  assert.deepEqual(
    (await call("poll", { ...watches[1], cursor: detail.cursor })).events,
    [],
  );
  const current = await call("ask", {
    ...q,
    required: { ...target, linux: 3 },
  });
  assert.deepEqual(current.ids, { linux: [0], mac: [2], win: [] });
  assert.equal(current.confirmedCount, 2);
  assert.deepEqual(
    current.suggestions.map((s) => s.shard),
    ["mac"],
  );
  assert.equal((await call("ask", q)).gaps.linux, "unavailable-history");
  console.log(
    "rerun count quiet, withdrawal once, Mac retained, replay harmless",
    session.metrics,
  );
} finally {
  await client.close();
  await server.close();
  journal.close();
  await env.close();
}
