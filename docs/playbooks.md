# Migration, operating limits and rollback

**Opt in.** Install this separate source archive alongside existing
diagnostics. No change to Doctor or to an authoritative record is required.
Start with the synthetic client and a fresh private journal. Prototype
databases from work before 0.1.0 have incompatible evidence fields.
Do not reopen or overwrite them. Keep them private for recovery, issue a
fresh grant, restore write floors and current authorized owner snapshots,
then register questions again. Discard old cursors and receipts. Do not
migrate unverified suggestions.

**Scope.** The application supports failed-tests/1, build 84, three named
disjoint shards and test slots 0–2. Authorized deletion is a newer empty
partition with total zero. Supported schema names are ci/1 and test/1.
Up to three additional typed parents fit beside build and shard. Use a
separate join by independent key for overlapping populations. Latest-only
snapshots provide no global simultaneity, arbitrary SQL or time travel.

**Delivery.** A transaction persists each resulting answer and stable event
ID with the frontier. Store the cursor only after applying the events.
At-least-once delivery permits duplicates. Keep eight events per question
and sixteen questions per grant. The two standard resources remain pinned
once registered. The oldest nonstandard question can expire. Unknown and
expired cursors produce a fresh snapshot. A changed grant needs a new
session. Notifications coalesce under load. A second SQLite handle observes
changes on a one-second heartbeat. Poll for resumable delivery.

**Limits.** A session admits 64 calls, 2048 argument bytes, one 512-code-unit
redacted excerpt per read and 128 incoming reports per batch. The stdio
demo caps buffered input at 16 KiB. A tool result is bounded to 8192
serialized bytes with a conservative 120000-byte data budget. SDK-result
bytes include structured and text forms. Model bytes count the logical JSON
once. Backend counters measure source pulls and excerpt calls, not SQL plans,
transport overhead, protocol discovery, errors or model tokens. Configure
timeouts, storage access, retention and request rate at the trusted host.

**Canary and recovery.** Use an isolated audience first. Compare all seven
fixture results, restart replay, cross-tenant denial and the Linux withdrawal.
Abort on any leaked field, old inference, duplicated effect, incorrect count,
unexpected notification, or failed authorization check. Stop admitting new
sessions, revoke the grant, close sessions and stop the application process.
Restore the prior host configuration with the feature disabled. Keep Doctor
independent and preserve authoritative journals. A new rollout requires a
fresh audience and resnapshot. No production database migration is involved.
