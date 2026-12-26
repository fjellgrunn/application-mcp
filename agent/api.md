# Interface map

The [server](../src/index.ts) registers five tools and two JSON resources.
[Session](../src/session.ts) checks the host grant, input and result budgets.
[Journal](../src/journal.ts) commits the current frontier, suggestions, watches
and event IDs together. [Exact reads](../src/exact.ts) compare the installed
provider against an independent reducer and join ID pages once.

| Tool | Input | Guarantee |
|---|---|---|
| ask | required, detail | Exact latest-only read. A newer retained cut reports unavailable-history. |
| refine | same | One authorized pull for missing, outdated or insufficient partitions. Stop and reassess. |
| excerpt | shard, id, rev | One supported redacted record and a session-local receipt. |
| propose | receipt, label | Retry-safe suggestion. A competing label needs owner review. |
| poll | required, detail, optional cursor | Follow each owner from a minimum cut. Return a snapshot or up to two changes. |

Use a boolean for detail and positive safe integers for all three revisions.
The resources `fjell://build/84/count` and `fjell://build/84/ids` follow the
synthetic starting cut. Notifications carry only the URI. Read or poll for
data. A resource read can return access-lost after revocation.

The host provides `Source.pull`, `Source.excerpt` and the grant resolver.
`Journal.receive` ingests a pre-authorized batch. `approve` and `reject`
require a separate authenticated owner decision outside the tool surface.
`recorded` and `applyRecorded` exchange recorded interpretations under the
same grant. The receiver's verifier must authenticate origin, evidence
references and review authority. There is no model sampling during merge.
