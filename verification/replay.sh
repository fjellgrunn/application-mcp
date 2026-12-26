#!/usr/bin/env bash
# Run on an isolated development machine with a local Docker engine.
# Read README.md first. All connections and credentials inside the lab are synthetic.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
umask 077
work=$(mktemp -d "${TMPDIR:-/tmp}/fjell-evidence.XXXXXXXX")
pg_id=
object_id=
cleanup() {
  local failed=0
  if [[ -n "$object_id" ]]; then local_docker stop --time 3 "$object_id" >/dev/null || failed=1; fi
  if [[ -n "$pg_id" ]]; then local_docker stop --time 3 "$pg_id" >/dev/null || failed=1; fi
  if ((failed)); then echo "Check the temporary containers before leaving the lab." >&2; exit 1; fi
}
trap cleanup EXIT
cd "$work"
printf 'Consumer and lockfiles will remain in %s\n' "$work"
cp "$here/placement.mjs" .
for command in node npm python3 openssl cargo git sha256sum unzip curl docker; do
  command -v "$command" >/dev/null
done
if [[ -n "${DOCKER_CONTEXT:-}" && -n "${DOCKER_HOST:-}" ]]; then
  echo "Select one local Docker endpoint." >&2
  exit 1
fi
endpoint=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
unset DOCKER_CONTEXT DOCKER_HOST
local_docker() { docker --host "$endpoint" "$@"; }
[[ "$endpoint" == unix://* ]] || { echo "Use an isolated local Docker engine." >&2; exit 1; }
local_docker info --format '{{.ServerVersion}}'
get() {
  local repo=$1 version=$2 file=$3
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --connect-timeout 15 --max-time 180 --output "$file" \
    "https://github.com/fjellgrunn/$repo/releases/download/v$version/$file"
}
get application-mcp 0.1.0 fjell-application-mcp-0.1.0.tgz
get placement 0.1.0 fjell-placement-0.1.0.tgz
get read-provider 0.1.0 fjell-read-provider-0.1.0.tgz
get sync 0.2.0 fjell-sync-0.2.0.tgz
get python-sync 0.2.0 fjell_sync-0.2.0-py3-none-any.whl
get rust-sync 0.2.0 fjell-rust-sync-0.2.0-source.zip
get conformance 0.2.0 fjell-conformance-0.2.0-source.zip
sha256sum -c "$here/SHA256SUMS"
unzip -q fjell-conformance-0.2.0-source.zip
unzip -q fjell-rust-sync-0.2.0-source.zip
fixture=fjell-conformance-0.2.0/fixtures/fjell-adaptive-v1/read-1/build-84.json
cmp "$fixture" fjell-rust-sync-0.2.0/fixtures/build-84.json
npm init -y >/dev/null
npm install --save-exact ./fjell-application-mcp-0.1.0.tgz ./fjell-placement-0.1.0.tgz
npm audit
app=node_modules/@fjell/application-mcp
cmp "$fixture" "$app/fixtures/build-84.json"
for dep in sync-0.2.0 read-provider-0.1.0; do
  mkdir "$dep"
  tar -xzf "fjell-$dep.tgz" -C "$dep" --strip-components=1
  diff -ru "$dep/dist" "node_modules/@fjell/${dep%-*}/dist"
done
node "$app/examples/demo.mjs"
(cd "$app" && node --test tests/*.test.mjs)
python3 -m venv .venv
. .venv/bin/activate
python -m pip install ./fjell_sync-0.2.0-py3-none-any.whl
python -m pip check
guides=$(python -c 'import fjell_sync,pathlib; print(pathlib.Path(fjell_sync.__file__).parent/"guides")')
cmp "$fixture" "$guides/fixtures/build-84.json"
python "$guides/examples/peers.py" --feed | node "$app/examples/peer.mjs"
(cd fjell-rust-sync-0.2.0 && cargo run --locked --example read1 < fixtures/build-84.json) >rust.jsonl
python - "$fixture" <<'PY'
import json, sys
with open(sys.argv[1]) as f:
    expected = [step["expected"] for step in json.load(f)["steps"]]
with open("rust.jsonl") as f:
    actual = [json.loads(line) for line in f]
if actual != expected or len(expected) != 7:
    raise SystemExit("Rust did not reproduce all seven reviewed answers")
print("Rust reproduced all seven answers")
PY

# Same pinned engines as the published placement lab. No host volumes or existing database.
pg_id=$(local_docker run --rm -d -p 127.0.0.1::5432 \
  -e POSTGRES_DB=placement -e POSTGRES_PASSWORD=synthetic \
  postgres@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93)
object_id=$(local_docker run --rm -d -p 127.0.0.1::8333 \
  chrislusf/seaweedfs@sha256:99e4fa17c0e5e449e75faa67957a6216b4c342f9c5ab868474c25d5f028c3aef \
  server -s3 -dir=/data)
pg_addr=$(local_docker port "$pg_id" 5432/tcp)
s3_addr=$(local_docker port "$object_id" 8333/tcp)
export PLACEMENT_TEST_PG="postgres://postgres:synthetic@${pg_addr}/placement"
export PLACEMENT_TEST_S3="http://${s3_addr}"
export PLACEMENT_TEST_BUCKET=fjell-lab-build84
for attempt in {1..90}; do
  if local_docker exec "$pg_id" pg_isready -h 127.0.0.1 -U postgres -d placement >/dev/null && \
    curl --noproxy '*' --silent --fail --max-time 2 "$PLACEMENT_TEST_S3/" >/dev/null; then
    node placement.mjs
    exit 0
  fi
  sleep 1
done
echo "The isolated placement lab did not become ready." >&2
exit 1
