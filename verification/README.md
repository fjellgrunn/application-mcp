# Build 84 · Installed release checks

**26 December 2026.** The first observation was three failures with no
confirmed count. The requested revisions confirmed **two of nine**. Linux
test 1 and Mac test 2 were supported until the Linux rerun. Its summary
withdrew Linux 1 and the associated suggestion. Its detail identified Linux
0. Mac 2 and the count remained supported. Replaying the old message did
not reverse the correction.

[Agent exercise](../agent/SKILL.md) · [Trial transcript](../docs/trial.md) ·
[Operations](../docs/playbooks.md) · [Language guide](https://getfjell.com/agents.html#application-mcp)

## Repeat the integration

Inspect [the shell script](replay.sh), [placement consumer](placement.mjs)
and [pinned SHA-256 digests](SHA256SUMS) before running them. Use Bash on an
isolated Linux machine with a local Docker Unix socket, Node.js 22.14+ or
24, npm, Python 3.11+ with venv and pip, OpenSSL 3, Rust 1.89+ with Cargo,
a C linker, Git, curl, tar, diff, unzip and sha256sum. Allow downloads
from GitHub, package registries and Docker Hub. From the repository root run

```sh
bash verification/replay.sh
```

The test installs public artifacts in a new temporary directory, which it
retains for inspection. It checks the seven artifact hashes, fixture copies
and installed TypeScript code, exercises the real stdio client and all 25
application tests, and sends seven synthetic reads from an independent
Python process into the MCP client. Rust checks the same fixture against the
reviewed answers. Each run starts two disposable containers on loopback and
stops them on exit. No service account or existing database is required.
The test does not launch a model or deploy an application.

The [contract](https://github.com/fjellgrunn/specification/releases/tag/v0.2.0)
and [conformance release](https://github.com/fjellgrunn/conformance/releases/tag/v0.2.0)
identify the exact-read profile. The fixture digest is
`6ae64316dc3d54fa26b5b46a44c1d92e2a6af42ef8bc69631fcb441207f04fb9`.
The conformance distribution records earlier offline-edit dependency pins.
This replay explicitly installs the newer Sync artifacts.

## Release record

| Component | Immutable source | Review and checks | Distribution |
|---|---|---|---|
| TypeScript Sync | [2f22fc3](https://github.com/fjellgrunn/sync/tree/2f22fc32a3efea0cecf28b435beabc3c35fe979c) | [PR 1](https://github.com/fjellgrunn/sync/pull/1) · [CI](https://github.com/fjellgrunn/sync/actions/runs/51872467736) | [0.2.0](https://github.com/fjellgrunn/sync/releases/tag/v0.2.0) |
| Python Sync | [1326dee](https://github.com/fjellgrunn/python-sync/tree/1326dee37323bbfff2b78935e500c73cffadbc53) | [PR 1](https://github.com/fjellgrunn/python-sync/pull/1) · [CI](https://github.com/fjellgrunn/python-sync/actions/runs/51874233147) | [0.2.0](https://github.com/fjellgrunn/python-sync/releases/tag/v0.2.0) |
| Rust Sync | [e396abf](https://github.com/fjellgrunn/rust-sync/tree/e396abf186c2644e628a183c79c27419ca9fb3ed) | [PR 1](https://github.com/fjellgrunn/rust-sync/pull/1) · [CI](https://github.com/fjellgrunn/rust-sync/actions/runs/51874233034) | [0.2.0](https://github.com/fjellgrunn/rust-sync/releases/tag/v0.2.0) |
| Application MCP | [e923302](https://github.com/fjellgrunn/application-mcp/tree/e9233029a842c00a5d7c310b12ddcd4efc9da0e5) | [PR 1](https://github.com/fjellgrunn/application-mcp/pull/1) · [CI](https://github.com/fjellgrunn/application-mcp/actions/runs/51874433888) | [0.1.0](https://github.com/fjellgrunn/application-mcp/releases/tag/v0.1.0) |
| Ledger and roster | [f8089b5](https://github.com/fjellgrunn/example-rust-react/tree/f8089b5d54e866156c95bb104aa580d381eb51fb) | [PR 1](https://github.com/fjellgrunn/example-rust-react/pull/1) · [CI](https://github.com/fjellgrunn/example-rust-react/actions/runs/51874758368) | [0.1.0](https://github.com/fjellgrunn/example-rust-react/releases/tag/v0.1.0) |
| Read Provider | [555472e](https://github.com/fjellgrunn/read-provider/tree/555472e3fe95b4f71dab02a5a5dfe075641da317) | [PR 1](https://github.com/fjellgrunn/read-provider/pull/1) | [0.1.0](https://github.com/fjellgrunn/read-provider/releases/tag/v0.1.0) |
| Placement | [b46f31f](https://github.com/fjellgrunn/placement/tree/b46f31f3f8f1b339994b78342e67d82c2fd1424f) | [PR 1](https://github.com/fjellgrunn/placement/pull/1) | [0.1.0](https://github.com/fjellgrunn/placement/releases/tag/v0.1.0) |
| Optimizer | [8f28700](https://github.com/fjellgrunn/optimizer/tree/8f287002794b4972cb4db136315d9a2488ffebbd) | [PR 1](https://github.com/fjellgrunn/optimizer/pull/1) | [0.1.0](https://github.com/fjellgrunn/optimizer/releases/tag/v0.1.0) |
| Specification | [54b7d95](https://github.com/fjellgrunn/specification/tree/54b7d95e7f690dc199d80f56cc292973ca752c70) | [PR 1](https://github.com/fjellgrunn/specification/pull/1) | [0.2.0](https://github.com/fjellgrunn/specification/releases/tag/v0.2.0) |
| Conformance | [4c39454](https://github.com/fjellgrunn/conformance/tree/4c39454df2bee8ccae6b147ee0244843fc0e7e90) | [PR 1](https://github.com/fjellgrunn/conformance/pull/1) | [0.2.0](https://github.com/fjellgrunn/conformance/releases/tag/v0.2.0) |

These are GitHub source releases. Verify the downloads against each
release's SHA256SUMS. For individual installations in separate clean
consumers use the following commands with the corresponding downloads.

```sh
npm install --save-exact ./fjell-sync-0.2.0.tgz
npm install --save-exact ./fjell-application-mcp-0.1.0.tgz
node node_modules/@fjell/application-mcp/examples/demo.mjs
python -m pip install ./fjell_sync-0.2.0-py3-none-any.whl
cargo add --git https://github.com/fjellgrunn/rust-sync --rev e396abf186c2644e628a183c79c27419ca9fb3ed fjell-sync
```

Application MCP pins Sync and Read Provider by source revision. Installing
another copy of Sync directly can duplicate the dependency. The roster has
its own [local setup](https://github.com/fjellgrunn/example-rust-react/blob/v0.1.0/docs/roster.md).
It uses fixed synthetic coaches. Keep it on loopback.

## Replay the independent storage checks

The optimizer release includes a second
[acceptance archive](https://github.com/fjellgrunn/optimizer/releases/download/v0.1.0/fjell-optimizer-0.1.0-acceptance.zip).
Its SHA-256 is `a65845f9109a2382dae90c994211120bd47a172c6c242cd464b5dd3956db9084`.
Review the scripts and use a separate isolated Linux host with a local Docker
engine. From the extracted `fjell-acceptance` directory run

```sh
bash smoke/from-release.sh
bash joint/local.sh
```

The baseline and memoized feeds had the same SHA-256,
`f336376b27c1aa27fbc4841754a21fd1ef8d0f350db3934eb7788db14edd6ec5`.
Both supplied all seven answers to the released MCP consumer. This feed sent
12 owner rows from the physical lab. The Python device replay below exports
its retained snapshots after every pull, so its row count differs.

On a new standalone PostgreSQL instance, a 65,536-row canary abstained
after one observation, adopted a verified plan, retained it through cooldown
and rolled back on a deliberately changed comparison. The original indexes
and ordered answers were restored. A separate replication-enabled fixture
refused the change before DDL. Do not change replication or backup settings
on an existing database for this test. [Recorded benchmarks](https://github.com/fjellgrunn/optimizer/blob/v0.1.0/docs/benchmark.md)
show that manual tuning won all four workloads. A canary can legitimately
abstain or abort on another host.

## What changed and how it was checked

The [stale-ID regression](https://github.com/fjellgrunn/sync/commit/5840c4b43d7bfa9c01d00a1f2aefbf06e20ffef9)
preceded the reducer fix. A count-only revision replaces the complete
previous owner report. The TypeScript reducer follows a minimum revision.
Python, Rust and the application’s TypeScript provider can instead request
an exact cut. A superseded revision yields unavailable history. A same-cut
contradiction remains disputed until the owner supplies a newer revision.
Each answer covers disjoint shards. The roster separately joins decisions
by player identity.

| Gate | Recorded result |
|---|---|
| TypeScript Sync | 14 tests. Full statement, line, function and branch coverage for the reducer. |
| Python Sync | 83 tests on each of Python 3.11–3.14. All 522 changed statements, 124 branches and 53 functions covered. |
| Rust Sync | 21 tests across all targets. The exact reader reached 99.60% lines, 100% functions and 98.91% branches. |
| Application MCP | 25 tests. c8 measured 100% statements, lines and functions with 96.98% branches. The Node coverage report uses different branch accounting. |
| Placement | 20 tests in the released PostgreSQL and SeaweedFS lab. A separate integrated run checked raw projections before journal ingestion. |
| Optimizer | 45 tests in the isolated suite. All statements, functions and lines and 98.06% of branches covered. |
| Conformance | All 58 corpus verdicts and both cross-language SQL rollback orders passed from the published ZIP. |
| Roster | 12 Rust, 13 web unit, 14 Python and 17 browser tests. Reconnect, stale and competing submissions, policy loss, a temporary outage and an interrupted acknowledgement were exercised. |

Separate implementation and review agents compared all 1,024 partitions of
the ten base reports. The Python test used actual mutual TLS on loopback.
The installed Python and Rust readers independently reproduced the seven
fixture states. The [blind trial](../docs/trial.md) used an independent
consumer with the task and the tool interface only. The lab reenacts the
two proposed labels deterministically. A review caught loss of comparison
evidence after roster conflicts and outages. Regression tests reproduced
both problems before the fixes.

## Cost and rollback

- Seven peer pulls transferred nine owner rows. Application frames totaled
  4,926 request and 2,655 response bytes before TLS and TCP overhead.
  The local host then supplied 20 snapshot rows over the seven reads.
  Seven MCP results contained 3,323 logical JSON bytes and 7,806 SDK result
  bytes. These are different measurements of the same results.
- In the integrated lab, three hot SQL bodies totaled 43,266 bytes. The
  three named projections totaled 777 bytes from versioned object ranges.
  A warm hit read 777 cached bytes and no object ranges. Upload, integrity
  checks, standby storage and network framing cost extra. Indexing, copy,
  verification, cold reads, archiving, warming, eviction and rollback kept
  the same storage revision and produced zero events. Only the subsequent
  owner correction withdrew Linux support.
- The integrated 40-call run returned 21,238 logical model bytes and 49,364
  SDK result bytes. Its two backend calls were synthetic excerpt reads
  totaling 163 bytes. Separate placement I/O is measured above.
- The roster used 14 logical store reads per example request. With 60 local
  requests per path, REST and GraphQL medians were 11.91 and 11.98 ms.
  GraphQL count returned 45 bytes and still needed all 14 reads. These
  timings describe a single isolated lab.

For recovery, revoke the new grant, stop application sessions and peer
pulls, retain authoritative receipts and restore the previous Sync 0.1.0
pins. Fresh installs of all three prior versions replayed an offline edit.
Start any new application rollout with a fresh journal and resnapshot. The
prior ledger binary served entry zero and preserved all 46 synthetic roster
Items. The placement lab restored SQL reads after the archived phase.

A separate installed check used the npm release
[@fjell/lib-sequelize 5.3.0](https://github.com/fjellgrunn/lib-sequelize/releases/tag/v5.3.0)
and its [documented UUID override](https://github.com/fjellgrunn/lib-sequelize/blob/v5.3.0/README.md#dependency-security).
See [PR 137](https://github.com/fjellgrunn/lib-sequelize/pull/137) and the
[observation playbook](https://github.com/fjellgrunn/lib-sequelize/blob/v5.3.0/agent/observation.md).
Its dry-run observer passed the two-session isolation and stop checks.
The provider returned the same ordered results after reverting to 5.2.1.
Source-only Python dependencies lack registry advisory coverage. These
measurements cover the pinned releases in isolated labs. No automatic
customer database change or hosted application service was enabled.
The application needs real host authorization and retention policies.
Offline revocation takes effect at the next contact or local grant expiry.
