// Isolated storage exercise. All objects are session-local. All writes roll back.
import pg from "pg";
import assert from "node:assert/strict";
import {
  application,
  Session,
  Reference,
  Journal,
  synthetic,
  target,
  view,
} from "../dist/index.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
const url = new URL(process.env.FJELL_TEST_DSN);
assert.equal(url.protocol, "postgresql:");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/provider");
assert.equal(url.search, "");
const db = new pg.Client({ connectionString: url.href });
const journal = new Journal();
const source = new Reference();
const session = new Session(journal, source, () => synthetic, true);
const client = new Client({ name: "storage-check", version: "0.1.0" }),
  server = application(session);
const [a, b] = InMemoryTransport.createLinkedPair();
const call = async (name, args) => {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError);
  return result.structuredContent;
};
const query =
  "SELECT shard,payload FROM (SELECT * FROM hot UNION ALL SELECT * FROM cold) AS partitions WHERE tenant=$1 AND build=$2 ORDER BY shard";
async function read(warm = false) {
  const { rows } = await db.query(
    warm ? "SELECT payload FROM warm ORDER BY shard" : query,
    warm ? [] : [synthetic.scope, 84],
  );
  assert.equal(rows.length, 3);
  journal.receive(
    synthetic,
    rows.map((r) => r.payload),
  );
  return call("ask", { required: target, detail: true });
}
try {
  await db.connect();
  await Promise.all([server.connect(a), client.connect(b)]);
  await db.query("BEGIN");
  await db.query(
    "CREATE TEMP TABLE hot(tenant text,build int,shard text,payload jsonb,PRIMARY KEY(tenant,build,shard))",
  );
  await db.query("CREATE TEMP TABLE cold(LIKE hot INCLUDING ALL)");
  for (const row of source.pull(synthetic.scope, target, true)) {
    await db.query(
      "INSERT INTO hot VALUES($1,84,$2,$3),('hidden',84,$2,'{}')",
      [synthetic.scope, row.shard, row],
    );
  }
  const baseline = await read();
  assert.deepEqual(baseline.ids, { linux: [1], mac: [2], win: [] });
  assert.equal(baseline.confirmedCount, 2);
  const watches = [];
  for (const detail of [false, true]) {
    const args = { required: target, detail };
    const { cursor } = await call("poll", args);
    watches.push({ ...args, cursor });
  }
  async function unchanged(stage, warm = false) {
    assert.deepEqual(await read(warm), baseline);
    for (const args of watches)
      assert.deepEqual((await call("poll", args)).events, []);
    console.log(stage, "same cut, zero watcher events");
  }
  await db.query("SAVEPOINT before_move");
  await db.query(
    "CREATE INDEX read_cut ON hot(tenant,build,shard) INCLUDE (payload)",
  );
  await unchanged("index");
  await db.query(
    "WITH moved AS (DELETE FROM hot WHERE shard='linux' AND tenant=$1 RETURNING *) INSERT INTO cold SELECT * FROM moved",
    [synthetic.scope],
  );
  await unchanged("archive");
  await db.query(
    "CREATE TEMP TABLE warm AS " +
      query.replace("$1", "'fixture'").replace("$2", "84"),
  );
  await unchanged("warm", true);
  await db.query("ROLLBACK TO before_move");
  await unchanged("rollback");
  const rerun = {
    view,
    build: 84,
    rev: 3,
    shard: "linux",
    total: 3,
    failed: 1,
  };
  await db.query(
    "UPDATE hot SET payload=$1 WHERE tenant=$2 AND shard='linux'",
    [rerun, synthetic.scope],
  );
  assert.equal((await read()).gaps.linux, "unavailable-history");
  assert.deepEqual((await call("poll", watches[0])).events, []);
  assert.equal((await call("poll", watches[1])).events[0].kind, "withdrawn");
  console.log("authority correction: one withdrawal, count silent");
} finally {
  try {
    await db.query("ROLLBACK");
  } finally {
    await db.end();
    await client.close();
    await server.close();
    journal.close();
  }
}
