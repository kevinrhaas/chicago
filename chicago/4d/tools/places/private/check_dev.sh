#!/usr/bin/env bash
# Rehearse the candidate against a fresh local Firestore database, a private CPU
# worker and fixture identities. Requires the published site and the emulator JAR.
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${FIRESTORE_EMULATOR_JAR:?Set FIRESTORE_EMULATOR_JAR to a local Firestore emulator JAR}"
if [[ ! -f ../../site/4d/walk/visitors.html || ! -f ../../site/places/index.html ]]; then
  echo 'Build the local site with bash tools/publish.sh before running this check.' >&2
  exit 1
fi
scratch=$(mktemp -d)
emulator_pid=''
cleanup() {
  if [[ -n "$emulator_pid" ]]; then kill "$emulator_pid" 2>/dev/null || true; wait "$emulator_pid" 2>/dev/null || true; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
node --input-type=module - "$scratch/firestore.rules" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
import { rulesFromDoc } from './tools/publish_firestore_rules.mjs';
const rules = rulesFromDoc(readFileSync('docs/SIGN-IN.md', 'utf8'));
writeFileSync(process.argv[2], rules.replaceAll("'OWNER_EMAIL'", "'owner@example.com'"));
JS
port=$(python3 - <<'PY'
import socket
with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    print(listener.getsockname()[1])
PY
)
export FIRESTORE_EMULATOR_HOST="127.0.0.1:$port"
java -XX:ActiveProcessorCount=2 -Xmx640m -jar "$FIRESTORE_EMULATOR_JAR" \
  --host 127.0.0.1 --port "$port" --project_id demo-test --rules "$scratch/firestore.rules" > "$scratch/emulator.log" 2>&1 &
emulator_pid=$!
for ((attempt=0; attempt<60; attempt++)); do
  if ! kill -0 "$emulator_pid" 2>/dev/null; then cat "$scratch/emulator.log" >&2; exit 1; fi
  if curl --silent --max-time 1 --output /dev/null "http://$FIRESTORE_EMULATOR_HOST/"; then break; fi
  sleep 1
done
curl --silent --show-error --max-time 2 --output /dev/null "http://$FIRESTORE_EMULATOR_HOST/"
node tools/test_launch_rights_emulator.mjs
export PLACES_PUBLISHED_SITE="$(cd ../../site/4d && pwd)"
for viewport in desktop phone; do
  PLACES_TEST_VIEWPORT="$viewport" node tools/places/private/test_import.mjs
done
node tools/places/private/test_visits.mjs
