# Embed the application server

Use one Session per connection and a private Journal per trust domain.
A host callback resolves the current authenticated principal and grant on
each operation. Never populate it from a tool request. One grant covers
all three shards or none. Use an opaque globally unique audience in epoch
for each grant. Rotate it on every policy, scope or subject change. Never
embed a principal, credential, address or path in that audience.

```js
import { application, Session, Journal, Reference, synthetic, initial } from "@fjell/application-mcp";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
const journal = new Journal();
journal.receive(synthetic, initial);
const session = new Session(journal, new Reference(), () => synthetic);
await application(session).connect(new StdioServerTransport(process.stdin, process.stdout, {maxBufferSize: 16384}));
```

This snippet uses a synthetic grant only. Real hosts supply their own
pre-authorized feed and redactor, a private SQLite path and a callback that
returns null on loss of access. Cap ingress and connection rate at the host.
Validate tenant, owner, ordered keys, schema, policy and visibility *before*
loading counts. Accept only complete owner snapshots. Require immutable
reference and log content at each source revision. Changing an input must
advance its revision. A conflicting reference withdraws the interpretation.
Use a new owner revision to resolve a dispute. An owner rejection is terminal
at the current revision. A reviewed hypothesis is still a separate record.

The host owns transport authentication and write receipts. Enforce any
read-your-writes floor on the peer before exporting its snapshots. For
the independent [Python peer](https://github.com/fjellgrunn/python-sync),
install its 0.2.0 source release, then pipe its synthetic output into the
checked-out application.

```sh
python ../python-sync/examples/peers.py --feed | node examples/peer.mjs
```

The example accepts the seven reviewed fixture bindings only. It is a
consumer test, never an authorization path for untrusted JSON.
