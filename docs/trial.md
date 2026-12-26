# What the Build 84 trial demonstrated

An independent Codex consumer received the task and a terminal connected to
the official MCP client. The consumer had no source or expected answers.
The host used synthetic logs and advanced the Linux owner in two explicit
steps. The terminal used the SDK's in-memory transport. A separate
[stdio client](../examples/demo.mjs) exercises discovery across processes.

| Request or event | Sanitized observation |
|---|---|
| Discover, ask for counts at 2, 2, 1 | Three observed, null confirmed. Linux and Mac outdated, Windows missing. |
| Refine identities | Two of nine. Linux 1 and Mac 2. |
| Read Linux 1 and propose | A 30-second readiness timeout suggested a startup delay. No confirmed root cause. |
| Read Mac 2 and propose | Reversed rows suggested unexpected ordering. No confirmed root cause. |
| Subscribe to both resources and save cursor | Initial snapshot held both suggestions. |
| Linux 3 summary | Only identities notified. Linux 1 and its interpretation withdrawn. Mac 2 retained. Count remained two. |
| Linux 3 detail | Linux 0 replaced Linux 1. Its excerpt was unavailable. No prior diagnosis transferred. |

The consumer made 17 calls and five source reads. It did not modify the
source. The diagnoses were selected by the consumer from the allowed labels.
The service did not generate the logs or sample another model. Receipts,
IDs of delivery events and private host context are omitted.

To repeat the exercise use `node examples/trial.mjs`. Send one JSON object
per line with name and arguments. Use `{"subscribe":"fjell://build/84/ids"}`
or `{"read":"fjell://build/84/ids"}` for resources. The terminal command
`wait` simulates one owner advance, twice. Use `quit` to close the session.
These commands belong to the test terminal and are absent from the MCP tools.
