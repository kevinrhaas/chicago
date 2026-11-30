#!/bin/bash
# T-3794 / T-3795: set up cloud play in the chicago-stream project. Safe to run again: each step
# checks what is already there. Run where gcloud is signed in as the project's owner (Cloud
# Shell is simplest), from the repository:
#
#   bash chicago/4d/tools/stream/setup.sh [project]
#   GPUS=l4,t4 bash …/setup.sh    let the older T4 stand in when no L4 is free (default: L4 only)
#   AWS_ROLE=… AWS_SG=… bash …/setup.sh   (or aws/starter.env, read when present)
#                                 the second cloud: when Google has no GPU free, players get an AWS
#                                 machine in Ohio (aws/setup-aws.sh prints these). Kept on later runs
#                                 without them; two machines at once then (one Google GPU, one AWS)
#
# It makes
#   stream-starter@   the starter's account: may start and delete machines, write the ledger
#   stream-machine@   each machine's account: may only delete (its own) machines
#   a sign-in grant   the starter may sign one-hour sign-in passes as chicago-61643's Firebase
#                     admin account (Token Creator on that one account), so players sign in once
#   <project>-ledger  the bucket holding each month's machine-hours (hours/YYYY-MM.json)
#   a firewall rule   HTTPS (and HTTP for the certificate) to machines tagged chicago-stream
#   play-chicago      the Cloud DNS zone play.chicago.polecat.live (the owner, 2026-11-28): each
#                     session lands at <year>-<four letters>.play.chicago.polecat.live, an A record
#                     the starter writes and deletes (DNS Administrator in this project). The zone is
#                     delegated from polecat.live's own DNS by four NS records named play.chicago,
#                     one for each of the zone's name servers (printed below)
#   chicago-stream-starter  the Cloud Run service (tools/stream/starter), open to the browser;
#                     who may start a machine is checked inside it, against the Firestore rules
#   budget-alerts     the Pub/Sub topic the $100 budget reports to, pushed to the starter's
#                     /budget, which stops every machine at 100 % (T-3795)
#   chicago-stream-probe  an hourly Cloud Scheduler call to the starter's /probe: for a week it
#                     asks Google for a GPU machine (deleted at once) and logs whether one was free
#   chicago-stream-sweep  a call to the starter's /sweep every five minutes: a session whose
#                     machine went early is closed and reported to the owner (console inbox + email)
# and prints the starter's address for js/sign-in-config.js (streamStarter).
set -euo pipefail
PROJECT=${1:-chicago-stream}
REGION=us-central1
HERE=$(cd "$(dirname "$0")" && pwd)
gc() { gcloud --project "$PROJECT" "$@"; }

echo "== APIs"
gc services enable compute.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  pubsub.googleapis.com storage.googleapis.com billingbudgets.googleapis.com iam.googleapis.com cloudscheduler.googleapis.com \
  iamcredentials.googleapis.com dns.googleapis.com

echo "== accounts"
for sa in stream-starter stream-machine; do
  gc iam service-accounts describe "$sa@$PROJECT.iam.gserviceaccount.com" >/dev/null 2>&1 \
    || gc iam service-accounts create "$sa" --display-name "Chicago 4D $sa"
done
STARTER="stream-starter@$PROJECT.iam.gserviceaccount.com"
MACHINE="stream-machine@$PROJECT.iam.gserviceaccount.com"
# A machine may delete machines and nothing else.
gc iam roles describe streamSelfDelete >/dev/null 2>&1 || gc iam roles create streamSelfDelete \
  --title "Chicago stream machine: delete itself" --permissions compute.instances.delete,compute.instances.get --stage GA
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$MACHINE" --role "projects/$PROJECT/roles/streamSelfDelete" --condition None >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$STARTER" --role roles/compute.instanceAdmin.v1 --condition None >/dev/null
gcloud iam service-accounts add-iam-policy-binding "$MACHINE" --project "$PROJECT" --member "serviceAccount:$STARTER" --role roles/iam.serviceAccountUser >/dev/null
# One sign-in (the owner's yes, 2026-11-27): the starter may ask IAM to sign a one-hour Firebase
# sign-in pass as the Firebase project's admin account, and nothing else there.
FIREBASE_PROJECT=${FIREBASE_PROJECT:-chicago-61643}
FIREBASE_SA=$(gcloud iam service-accounts list --project "$FIREBASE_PROJECT" --filter "email~^firebase-adminsdk" --format "value(email)" 2>/dev/null | head -1)
if [ -n "$FIREBASE_SA" ]; then
  gcloud iam service-accounts add-iam-policy-binding "$FIREBASE_SA" --project "$FIREBASE_PROJECT" \
    --member "serviceAccount:$STARTER" --role roles/iam.serviceAccountTokenCreator --condition None >/dev/null
  echo "the starter signs sign-in passes as $FIREBASE_SA"
else
  echo "!! no firebase-adminsdk account readable in $FIREBASE_PROJECT: players sign in again inside the stream"
fi

# Clean addresses: the starter names each machine in the play zone, and takes the name away.
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$STARTER" --role roles/dns.admin --condition None >/dev/null

echo "== play zone"
PLAY_ZONE=play-chicago
PLAY_DOMAIN=play.chicago.polecat.live
gc dns managed-zones describe "$PLAY_ZONE" >/dev/null 2>&1 || gc dns managed-zones create "$PLAY_ZONE" \
  --dns-name "$PLAY_DOMAIN." --description "Chicago 4D cloud play: one name per session"
echo "polecat.live needs NS records named play.chicago for each of:"
gc dns managed-zones describe "$PLAY_ZONE" --format "value(nameServers)" | tr ';' '\n'

echo "== ledger bucket"
BUCKET="$PROJECT-ledger"
gcloud storage buckets describe "gs://$BUCKET" >/dev/null 2>&1 \
  || gcloud storage buckets create "gs://$BUCKET" --project "$PROJECT" --location "$REGION" --uniform-bucket-level-access
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$STARTER" --role roles/storage.objectAdmin >/dev/null

echo "== firewall"
gc compute firewall-rules describe allow-chicago-stream >/dev/null 2>&1 || gc compute firewall-rules create allow-chicago-stream \
  --network default --direction INGRESS --allow tcp:80,tcp:443 --target-tags chicago-stream --source-ranges 0.0.0.0/0 \
  --description "Chicago 4D cloud play: the stream (443) and its certificate (80)"

echo "== starter"
# Cloud Run builds the starter from source with the project's default compute account, which
# new projects no longer give the Cloud Build role by themselves.
NUM=$(gcloud projects describe "$PROJECT" --format "value(projectNumber)")
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$NUM-compute@developer.gserviceaccount.com" \
  --role roles/cloudbuild.builds.builder --condition None >/dev/null
SERVICE=chicago-stream-starter
# Settings an earlier run gave the starter are kept unless given again.
CURRENT=$(gc run services describe "$SERVICE" --region "$REGION" --format=json 2>/dev/null || true)
kept() { python3 -c 'import json,sys
try: d=json.loads(sys.stdin.read() or "{}")
except Exception: d={}
env=(d.get("spec",{}).get("template",{}).get("spec",{}).get("containers") or [{}])[0].get("env",[])
print(next((e.get("value","") for e in env if e.get("name")==sys.argv[1]),""))' "$1" <<<"$CURRENT"; }
SECRET=$(kept BUDGET_SECRET)
[ -n "$SECRET" ] || SECRET=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
# The AWS account's values (not secrets: only the starter's Google identity may use the role) live in
# aws/starter.env, so a plain `bash setup.sh` turns the second cloud on.
[ -f "$(dirname "$0")/aws/starter.env" ] && . "$(dirname "$0")/aws/starter.env"
AWS_ROLE=${AWS_ROLE:-$(kept AWS_ROLE)}
AWS_SG=${AWS_SG:-$(kept AWS_SG)}
AWS_REGION=${AWS_REGION:-$(kept AWS_REGION)}
AWS_REGION=${AWS_REGION:-us-east-2}
AWS_DEMAND=${AWS_DEMAND:-$(kept AWS_DEMAND)}
AWS_GPUS=${AWS_GPUS:-$(kept AWS_GPUS)}
MAX=1
if [ -n "$AWS_ROLE" ]; then
  [[ "$AWS_ROLE" =~ ^arn:aws:iam::[0-9]{12}:role/[A-Za-z0-9_+=,.@-]+$ ]] || { echo "AWS_ROLE is not a role ARN: $AWS_ROLE"; exit 1; }
  [[ "$AWS_SG" =~ ^sg-[0-9a-f]+$ ]] || { echo "AWS_SG is not a security group id: $AWS_SG"; exit 1; }
  MAX=2
  echo "second cloud: AWS $AWS_REGION, role $AWS_ROLE"
fi
# The settings go ";"-separated (gcloud's ^;^ form): a GPU list such as l4,t4 holds commas.
gc run deploy "$SERVICE" --source "$HERE/starter" --region "$REGION" --service-account "$STARTER" \
  --allow-unauthenticated --max-instances 2 --memory 256Mi --cpu 1 --timeout 600 --quiet \
  --set-env-vars "^;^LEDGER_BUCKET=$BUCKET;MACHINE_SA=$MACHINE;MAX_MACHINES=$MAX;BUDGET_SECRET=$SECRET;GPUS=${GPUS:-l4};FIREBASE_SA=$FIREBASE_SA;PLAY_ZONE=$PLAY_ZONE;PLAY_DOMAIN=$PLAY_DOMAIN;AWS_ROLE=$AWS_ROLE;AWS_SG=$AWS_SG;AWS_REGION=$AWS_REGION;AWS_DEMAND=${AWS_DEMAND:-0};AWS_GPUS=${AWS_GPUS:-}"
URL=$(gc run services describe "$SERVICE" --region "$REGION" --format "value(status.url)")

echo "== budget stop"
gc pubsub topics describe budget-alerts >/dev/null 2>&1 || gc pubsub topics create budget-alerts
if gc pubsub subscriptions describe budget-alerts-to-starter >/dev/null 2>&1; then
  gc pubsub subscriptions modify-push-config budget-alerts-to-starter --push-endpoint "$URL/budget?secret=$SECRET"
else
  gc pubsub subscriptions create budget-alerts-to-starter --topic budget-alerts --push-endpoint "$URL/budget?secret=$SECRET" --ack-deadline 60
fi
ACCOUNT=$(gcloud billing projects describe "$PROJECT" --format "value(billingAccountName)" | sed 's#billingAccounts/##')
BUDGET=$(gcloud billing budgets list --billing-account "$ACCOUNT" --format "value(name)" --filter "displayName:chicago-stream" | head -1)
if [ -n "$BUDGET" ]; then
  gcloud billing budgets update "$BUDGET" --billing-account "$ACCOUNT" --notifications-rule-pubsub-topic "projects/$PROJECT/topics/budget-alerts"
  echo "budget $BUDGET reports to budget-alerts"
else
  echo "!! no budget named chicago-stream found on billing account $ACCOUNT: link its alerts to projects/$PROJECT/topics/budget-alerts by hand"
fi

echo "== availability probe (hourly; the starter stops it after a week)"
if gc scheduler jobs describe chicago-stream-probe --location "$REGION" >/dev/null 2>&1; then
  gc scheduler jobs update http chicago-stream-probe --location "$REGION" --uri "$URL/probe?secret=$SECRET" >/dev/null
else
  gc scheduler jobs create http chicago-stream-probe --location "$REGION" --schedule "7 * * * *" --time-zone America/Chicago \
    --uri "$URL/probe?secret=$SECRET" --http-method POST --attempt-deadline 540s --max-retry-attempts 0
fi
echo "the week's tally: $URL/probe"

echo "== sweep (every five minutes: a machine that goes early is reported)"
if gc scheduler jobs describe chicago-stream-sweep --location "$REGION" >/dev/null 2>&1; then
  gc scheduler jobs update http chicago-stream-sweep --location "$REGION" --uri "$URL/sweep?secret=$SECRET" >/dev/null
else
  gc scheduler jobs create http chicago-stream-sweep --location "$REGION" --schedule "*/5 * * * *" --time-zone America/Chicago \
    --uri "$URL/sweep?secret=$SECRET" --http-method POST --attempt-deadline 120s --max-retry-attempts 0
fi

echo
echo "starter: $URL"
echo "put it in chicago/4d/renderers/web/js/sign-in-config.js as streamStarter"
echo "for aws/setup-aws.sh, the starter's Google account id: $(gc iam service-accounts describe "$STARTER" --format 'value(uniqueId)')"
