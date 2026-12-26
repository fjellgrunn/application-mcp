# Verification

Run the [source tests](../tests) after `npm ci`. The installed package ships
compiled declarations and examples. Use the source revision in FJELL_AGENT.json
for the tests. Run the packaged demo separately.

```sh
npm run lint
npm test
npm run example
node --test --experimental-test-coverage --test-coverage-include='dist/*.js' tests/*.test.mjs
npm audit
npm pack --dry-run
```

In the source checkout, supply FJELL_TEST_DSN for an isolated loopback
PostgreSQL 17 database named provider. Run `npm run test:pg`. The exercise
uses temporary tables within a rolled-back transaction. Check that both
watchers stay quiet during index creation, archive movement, a warm copy
and rollback. The subsequent Linux correction must wake only identities.
Never direct the test at a production store.

Compare the [fixture](../fixtures/build-84.json) to
[conformance](https://github.com/fjellgrunn/conformance/blob/36abd6c9ae473c8739154ddcef70152aae141fa6/fixtures/fjell-adaptive-v1/read-1/build-84.json).
The [consumer tests](../tests/contract.test.mjs) verify its SHA-256.
