import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ResourceUpdatedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { setImmediate as drain } from "node:timers/promises";
import {
  application,
  Journal,
  Session,
  Reference,
  synthetic,
  target,
  view,
} from "../dist/index.js";
import { spawnSync } from "node:child_process";
const q = { required: target, detail: true };
const real = () => new Client({ name: "consumer", version: "0.1.0" });
async function link(t, j, current) {
  const session = new Session(j, new Reference(), current);
  const server = application(session),
    client = real(),
    messages = [];
  const [a, b] = InMemoryTransport.createLinkedPair();
  client.setNotificationHandler(ResourceUpdatedNotificationSchema, (n) => {
    messages.push(n.params.uri);
  });
  await Promise.all([server.connect(b), client.connect(a)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  return { client, session, messages };
}
test("official stdio discovery and cross-process isolation", async (t) => {
  const clients = [real(), real()];
  for (const c of clients) {
    await c.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["dist/cli.js", "--synthetic"],
      }),
    );
    t.after(async () => c.close());
  }
  const [one, two] = clients;
  const tools = (await one.listTools()).tools;
  assert.deepEqual(
    tools.map((x) => x.name),
    ["ask", "refine", "excerpt", "propose", "poll"],
  );
  for (const tool of tools)
    assert.equal(tool.inputSchema.additionalProperties, false);
  const call = async (c, name, args) =>
    (await c.callTool({ name, arguments: args })).structuredContent;
  assert.equal((await call(one, "ask", q)).observedCount, 3);
  assert.equal((await call(one, "refine", q)).confirmedCount, 2);
  assert.equal((await call(two, "ask", q)).confirmedCount, null);
  const { receipt } = await call(one, "excerpt", {
    shard: "linux",
    id: 1,
    rev: 2,
  });
  assert.equal(
    (await call(two, "propose", { receipt, label: "readiness-timeout" }))
      .status,
    "invalid-request",
  );
  const req = { receipt, label: "readiness-timeout" };
  assert.equal((await call(one, "propose", req)).review, "suggested");
  assert.equal((await call(one, "poll", q)).reading.suggestions.length, 1);
  for (const name of ["query", "file", "url", "accept"])
    assert.equal((await call(one, name, {})).status, "invalid-request");
  const noOptIn = spawnSync(process.execPath, ["dist/cli.js"], {
    encoding: "utf8",
  });
  assert.equal(noOptIn.status, 2);
  assert.equal(noOptIn.stdout, "");
});
test("subscription updates only the changed resource and sends no protected data after revocation", async (t) => {
  const j = new Journal(),
    r = new Reference();
  j.receive(synthetic, r.pull(synthetic.scope, target, true));
  const { client, messages } = await link(t, j, () => synthetic);
  const [a, b] = (await client.listResources()).resources.map(({ uri }) => ({
    uri,
  }));
  const read = async (res) =>
    JSON.parse((await client.readResource(res)).contents[0].text);
  await client.subscribeResource(a);
  await client.subscribeResource(b);
  assert.equal((await read(a)).reading.confirmedCount, 2);
  j.receive(synthetic, r.pull(synthetic.scope, target, true));
  await drain();
  assert.deepEqual(messages, []);
  const linux = {
    view,
    build: 84,
    shard: "linux",
    rev: 3,
    failed: 1,
    total: 3,
  };
  j.receive(synthetic, [linux]);
  await drain();
  assert.deepEqual(messages, [b.uri]);
  assert.deepEqual((await read(b)).reading.ids, [["mac", 2]]);
  await client.unsubscribeResource(b);
  j.receive(synthetic, [{ ...linux, ids: [0] }]);
  await drain();
  assert.deepEqual(messages, [b.uri]);
  j.revoke(synthetic);
  await drain();
  assert.deepEqual(messages, [b.uri, a.uri]);
  assert.deepEqual(await read(b), { status: "access-lost", next: "stop" });
  assert.deepEqual((await client.listResources()).resources, []);
  assert.deepEqual((await client.listTools()).tools, []);
  await assert.rejects(client.subscribeResource(a), /Unavailable/);
  await assert.rejects(
    client.readResource({ uri: "fjell://build/1/ids" }),
    /Unavailable/,
  );
  j.close();
});
test("count-only subscriptions and grant expiry", async (t) => {
  const j = new Journal();
  let g = { ...synthetic, access: "count" };
  const { client, messages } = await link(t, j, () => g);
  const available = (await client.listResources()).resources;
  assert.equal(available.length, 1);
  await assert.rejects(
    client.subscribeResource({ uri: "fjell://build/84/ids" }),
    /Unavailable/,
  );
  const { uri } = available[0];
  await client.subscribeResource({ uri });
  g = null;
  await new Promise((resolve) => setTimeout(resolve, 1150));
  assert.deepEqual(messages, [uri]);
  j.close();
});
