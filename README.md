# Fjell application MCP

Build 84 initially shows three failures. Two reports are old and one is absent.
Can the build owner rely on that count? Ask the application, refine the answer,
then keep watching as a rerun changes a failed test without changing the total.

**Source edition 0.1.0** · [Agent instructions](AGENTS.md) · [API](agent/api.md) · [Operations](docs/playbooks.md) · [Trial](docs/trial.md) · [Release checks](https://github.com/fjellgrunn/application-mcp/tree/1f85793c20cdc17576da2baf34a1ca1a7d53fc45/verification)

This opt-in TypeScript server supports the fixed, disjoint Build 84 view.
The [Doctor server](https://github.com/fjellgrunn/mcp) stays separate.
Doctor reports diagnostic counts and never needs these application records.
There is no SQL, arbitrary file or network tool, source mutation or approval tool.

## Reproduce the answer

Use Node.js 22.14+ or 24. From this source tree run

```sh
npm ci
npm test
npm run example
```

The SDK client discovers the tools over stdio. It asks at Linux 2, Mac 2 and
Windows 1. The first response has observed count 3 and no confirmed count.
The second confirms **2 of 9**. The third identifies Linux 1 and Mac 2.
These revisions form an owner cut. They do not imply a simultaneous snapshot.

For a downloaded GitHub release, check SHA256SUMS and install
`npm install --save-exact ./fjell-application-mcp-0.1.0.tgz`.
Use `node node_modules/@fjell/application-mcp/examples/demo.mjs` in a clean
consumer. To connect a local MCP client, launch the installed
`fjell-application-mcp` executable with the single argument `--synthetic`.
It starts with one disposable in-memory audience, no production connection
and no access to operating system credentials through tools.

```mermaid
flowchart LR
  P[Authorized peer reports] --> J[Private SQLite journal]
  J --> R[Exact read or following watch]
  R --> C[Confirmed count and supported IDs]
  J --> W[Resumable events]
  C --> E[Authorized excerpt]
  E --> S[Reviewable suggestion]
  P -->|newer revision| X[Withdraw old support]
  X --> S
  X --> W
```

Use [the integration guide](agent/use.md) to supply a live grant and scoped
evidence. See [the trial](docs/trial.md) for a host-driven rerun and [the
playbook](docs/playbooks.md) before changing a deployment. A suggestion
cannot make a player eligible, override a record or submit a lineup.

## Choose a consumer

| Source edition | Supported operation | Limit |
|---|---|---|
| [TypeScript Sync 0.2.0](https://github.com/fjellgrunn/sync/tree/v0.2.0) | Reduce complete shard reports from a minimum revision | Host supplies durable state and authentication |
| [Python Sync 0.2.0](https://github.com/fjellgrunn/python-sync/tree/v0.2.0) | Exchange bounded snapshots over mutual TLS, persist a SQLite replica and ask for an exact cut | Host supplies grants and trust roots |
| [Rust Sync 0.2.0](https://github.com/fjellgrunn/rust-sync/tree/v0.2.0) | Read and page authorized reports at exact revisions, or reduce a minimum cut | Host supplies transport and persistence |
| [Read Provider 0.1.0](https://github.com/fjellgrunn/read-provider/tree/v0.1.0) | Resolve an exact cut through the TypeScript adapter | Only retained evidence can satisfy history |
| Application MCP 0.1.0 | Ask, refine, excerpt, propose, subscribe and poll | Fixed view and explicit host authorization |

Use [the canonical fixture](fixtures/build-84.json) to compare the seven
exact answers. For the minimum revision operation a later revision can satisfy
the floor. Never substitute that answer for a historical read.
