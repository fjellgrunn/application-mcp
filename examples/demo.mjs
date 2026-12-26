// Consumer only. Pass an alternative stdio server command and its arguments
// to exercise another provider behind this same application interface.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { strict as assert } from "node:assert";
import { fileURLToPath } from "node:url";
const [command, ...args] = process.argv.slice(2);
const client = new Client({ name: "fjell-cut-consumer", version: "0.1.0" });
const required = { linux: 2, mac: 2, win: 1 };
async function call(name, params = {}) {
  const result = await client.callTool({ name, arguments: params });
  assert.ok(!result.isError, JSON.stringify(result.content));
  const answer = result.structuredContent;
  console.log(JSON.stringify({ name, answer }));
  return answer;
}
try {
  await client.connect(
    new StdioClientTransport(
      command
        ? { command, args }
        : {
            command: process.execPath,
            args: [
              fileURLToPath(new URL("../dist/cli.js", import.meta.url)),
              "--synthetic",
            ],
          },
    ),
  );
  const names = (await client.listTools()).tools.map((t) => t.name);
  console.log(JSON.stringify({ names }));
  for (const name of ["ask", "refine", "excerpt", "propose", "poll"])
    assert.ok(names.includes(name));
  const first = await call("ask", { required, detail: false });
  assert.equal(first.observedCount, 3);
  assert.equal(first.confirmedCount, null);
  assert.deepEqual(first.gaps, {
    linux: "outdated",
    mac: "outdated",
    win: "missing",
  });
  const counts = await call("refine", { required, detail: false });
  assert.equal(counts.confirmedCount, 2);
  assert.equal(counts.total, 9);
  assert.equal(counts.ids, null);
  const detail = await call("refine", { required, detail: true });
  assert.deepEqual(detail.ids, { linux: [1], mac: [2], win: [] });
  assert.equal(detail.next, "stop");
} finally {
  await client.close();
}
