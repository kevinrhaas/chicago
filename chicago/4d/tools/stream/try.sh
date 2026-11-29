#!/bin/bash
# Try stream settings on the live session machine without building an image: run from Cloud Shell
# in chicago-stream while a session is live. It puts the session script from a branch of this
# repo on the newest session machine, with extra container settings and browser flags, and
# restarts the town (the player's page reconnects by itself; the sign-in pass lasts an hour).
#
#   bash tools/stream/try.sh <branch> '<-e VAR=value ...>' '<chromium flags>'
#   bash tools/stream/try.sh <branch> '' ''        # back to the branch's own settings
set -uo pipefail
REF=${1:?branch}; ENVS=${2:-}; FLAGS=${3:-}
PROJECT=${PROJECT:-chicago-stream}
read -r NAME ZONE < <(gcloud compute instances list --project "$PROJECT" --filter='labels.app=chicago-stream' \
  --sort-by=~creationTimestamp --format='value(name,zone.basename())' | head -1)
[ -n "${NAME:-}" ] || { echo "no session machine is running"; exit 1; }
RAW="https://raw.githubusercontent.com/kevinrhaas/chicago/$REF/chicago/4d/tools/stream/machine/session.sh"
gcloud compute ssh "$NAME" --project "$PROJECT" --zone "$ZONE" --quiet --command "sudo bash -s" <<REMOTE
set -e
curl -sfL '$RAW' -o /opt/chicago-stream/session.sh.new && chmod 755 /opt/chicago-stream/session.sh.new
mv /opt/chicago-stream/session.sh.new /opt/chicago-stream/session.sh
printf 'TRY_ENV=(%s)\nTRY_CHROME=%q\n' '$ENVS' '$FLAGS' > /etc/default/chicago-stream
cat /etc/default/chicago-stream
systemctl restart chicago-stream
sleep 20
docker logs town 2>&1 | grep -i -E 'Stream settings active|Encoder:|capture:' | tail -3
REMOTE
