# Fjell Application MCP

This TypeScript server exposes a fixed, read-only application view through the Model Context Protocol (MCP). It returns authorized counts and record IDs, lets a client request a redacted excerpt and stores suggestions for separate owner review. A client can subscribe to changes or resume from a cursor.

Version 0.1.0 supports one view of test results for Build 84. The host controls access, the source records and the private SQLite journal. To run diagnostics against an exported project, use the separate [Doctor MCP server](https://github.com/fjellgrunn/mcp).

[QuickStart](https://getfjell.com/quickstarts/watch-desk.html) · [Source 0.1.0](https://github.com/fjellgrunn/application-mcp/tree/248bb79811e70f6bc9dc206aa684f108df05ac17) · [API](agent/api.md)

## Tools and inputs

| Tool | Input | Result |
| --- | --- | --- |
| `ask` | Required revision per source and a detail flag | Count or IDs at those exact revisions, with any gaps |
| `refine` | The same request | One attempt to retrieve missing, stale or incomplete inputs |
| `excerpt` | Source, record ID and revision | Redacted record and a receipt for this session |
| `propose` | Receipt and label | A suggestion for review |
| `poll` | Required minimum revisions, detail flag and optional cursor | A snapshot or a page of changes |

The server provides no tool for arbitrary SQL, files, remote URLs, source changes or approvals.

## Reproduce the answer

Use Node.js 22.14+ or 24. From this source tree run

```sh
npm ci
npm test
npm run example
```

The SDK client discovers the tools over stdio. It requests `{linux: 2, mac: 2, win: 1}`. The first response has observed count 3 and no confirmed count.
The second confirms **2 of 9**. The third identifies Linux 1 and Mac 2.
Each revision belongs to a separate source. The three results may have been recorded at different times.

For the [GitHub source release](https://github.com/fjellgrunn/application-mcp/releases/tag/v0.1.0), check SHA256SUMS and install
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
playbook](docs/playbooks.md) before changing a deployment. The host must review a suggestion before applying it.

## Choose a consumer

| Source edition | Supported operation | Limit |
|---|---|---|
| [TypeScript Sync 0.2.0](https://github.com/fjellgrunn/sync/tree/v0.2.0) | Reduce complete shard reports from a minimum revision | Host supplies durable state and authentication |
| [Python Sync 0.2.0](https://github.com/fjellgrunn/python-sync/tree/v0.2.0) | Exchange bounded snapshots over mutual TLS, persist a SQLite replica and query exact revisions | Host supplies grants and trust roots |
| [Rust Sync 0.2.0](https://github.com/fjellgrunn/rust-sync/tree/v0.2.0) | Read and page authorized reports at exact revisions, or combine reports at minimum revisions | Host supplies transport and persistence |
| [Read Provider 0.1.0](https://github.com/fjellgrunn/read-provider/tree/v0.1.0) | Query an exact revision for each owner through TypeScript | Only retained evidence can satisfy history |
| Application MCP 0.1.0 | Ask, refine, excerpt, propose, subscribe and poll | Fixed view and explicit host authorization |

Use [the canonical fixture](fixtures/build-84.json) to compare the seven
exact answers. For the minimum revision operation a later revision can satisfy
the floor. Never substitute that answer for a historical read.
