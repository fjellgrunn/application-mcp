// Accept only the closed synthetic run from python-sync examples/peers.py --feed.
// A deployment authenticates the peer in its host and checks the same binding.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  application,
  Journal,
  Session,
  Reference,
  synthetic,
} from "../dist/index.js";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const fixture = JSON.parse(
  readFileSync(new URL("../fixtures/build-84.json", import.meta.url)),
);
const live = {
  ...synthetic,
  parents: [],
  schema: fixture.scope.schema,
  epoch: fixture.scope.audience,
  policy: fixture.scope.policy,
};
const journal = new Journal();
const session = new Session(journal, new Reference(), () => live, true);
const server = application(session),
  client = new Client({ name: "peer-consumer", version: "0.1.0" });
const [a, b] = InMemoryTransport.createLinkedPair();
let i = 0,
  rows = 0,
  bytes = 0;
try {
  await Promise.all([server.connect(a), client.connect(b)]);
  for await (const line of createInterface({ input: process.stdin })) {
    assert.ok(line.length < 16384);
    const { required, expected, name } = fixture.steps[i++];
    const { binding, answer, messages } = JSON.parse(line);
    assert.deepEqual(binding, {
      view: fixture.view,
      profile: fixture.profile,
      detail: "ids",
      required,
      scope: fixture.scope,
    });
    assert.deepEqual(answer, expected);
    rows += messages.length;
    bytes += Buffer.byteLength(JSON.stringify(messages));
    journal.receive(live, messages);
    const result = await client.callTool({
      name: "ask",
      arguments: { required, detail: true },
    });
    const data = result.structuredContent;
    assert.deepEqual(data.binding, binding);
    assert.deepEqual(
      {
        observedCount: data.observedCount,
        confirmedCount: data.confirmedCount,
        confirmedTotal: data.total,
        ids: data.supported,
        gaps: Object.entries(data.gaps),
      },
      expected,
    );
    console.log(name, data.confirmedCount, data.supported);
  }
  assert.equal(i, fixture.steps.length);
  console.log(
    JSON.stringify({
      steps: i,
      peerRows: rows,
      peerPayloadBytes: bytes,
      ...session.metrics,
    }),
  );
} finally {
  await client.close();
  await server.close();
  journal.close();
}
