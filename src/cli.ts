#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  application,
  Journal,
  Reference,
  Session,
  synthetic,
  initial,
} from "./index.js";
if (process.argv.length !== 3 || process.argv[2] !== "--synthetic") {
  console.error(
    "Use --synthetic for the isolated demo. Embed application() for a host-authorized session.",
  );
  process.exitCode = 2;
} else {
  const journal = new Journal();
  journal.receive(synthetic, initial);
  const server = application(
    new Session(journal, new Reference(), () => synthetic),
  );
  await server.connect(
    new StdioServerTransport(process.stdin, process.stdout, {
      maxBufferSize: 16384,
    }),
  );
}
