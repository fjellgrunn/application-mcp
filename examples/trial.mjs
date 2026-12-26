// Consumer terminal for a blind trial. The synthetic owner advances its cut
// only on an external lab signal, never via a model-accessible update tool.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  application,
  Journal,
  Session,
  Reference,
  synthetic,
  initial,
  view,
} from "../dist/index.js";
import { createInterface } from "node:readline";
import { ResourceUpdatedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
const j = new Journal();
j.receive(synthetic, initial);
const session = new Session(j, new Reference(), () => synthetic);
const server = application(session),
  client = new Client({ name: "blind-trial", version: "0.1.0" });
const [a, b] = InMemoryTransport.createLinkedPair();
const send = (x) => console.log(JSON.stringify(x));
client.setNotificationHandler(ResourceUpdatedNotificationSchema, (msg) =>
  send(msg),
);
try {
  await Promise.all([server.connect(a), client.connect(b)]);
  const list = await client.listTools();
  send(list);
  send(await client.listResources());
  let stage = 0;
  for await (const line of createInterface({ input: process.stdin })) {
    if (line === "quit") break;
    if (line === "wait") {
      const rev3 = {
        view,
        build: 84,
        shard: "linux",
        rev: 3,
        failed: 1,
        total: 3,
      };
      const update = [[rev3], [{ ...rev3, ids: [0] }]][stage++];
      if (update) j.receive(synthetic, update);
      send({ ownerUpdate: !!update });
      continue;
    }
    try {
      const req = JSON.parse(line);
      if (req.subscribe)
        send(await client.subscribeResource({ uri: req.subscribe }));
      else if (req.read) send(await client.readResource({ uri: req.read }));
      else send((await client.callTool(req)).structuredContent);
    } catch {
      send({ error: "Invalid request" });
    }
  }
} finally {
  send(session.metrics);
  await client.close();
  await server.close();
  j.close();
}
