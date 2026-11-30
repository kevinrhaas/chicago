#!/bin/bash
# The AWS session image (the owner, 2026-11-29): the same machine as Google's (machine/provision.sh
# and machine/session.sh), built on Amazon's Deep Learning base image for Ubuntu 22.04, which comes
# with the NVIDIA driver. Run in AWS CloudShell (Ohio) after setup-aws.sh:
#
#   curl -fsSL https://raw.githubusercontent.com/kevinrhaas/chicago/dev/chicago/4d/tools/stream/aws/build-ami.sh | bash
#
# It reads the two machine scripts from dev, starts one build machine (a Spot g6.xlarge, then a Spot
# g4dn.xlarge, then a plain m6i.xlarge on demand: the image needs no GPU to be built, and a new
# account's GPU quota may still be 0), lets provision.sh install the rest and power off, makes the
# image (tagged app=chicago-stream, which the starter looks for) and ends the build machine. About
# 20 minutes, well under $1. Older images stay until deleted by hand.
set -euo pipefail
REGION=${AWS_REGION:-us-east-2}
export AWS_DEFAULT_REGION=$REGION
SRC=${SRC:-https://raw.githubusercontent.com/kevinrhaas/chicago/dev/chicago/4d/tools/stream/machine}
STAMP=$(date -u +%Y%m%d-%H%M)
NAME="stream-build-$STAMP"
T=$(mktemp -d)
curl -fsSL "$SRC/provision.sh" -o "$T/provision.sh"
curl -fsSL "$SRC/session.sh" -o "$T/session.sh"
grep -q 'CHICAGO PROVISIONED' "$T/provision.sh" && grep -q 'CLOUD=aws' "$T/session.sh" || { echo "the machine scripts from $SRC are not the two-cloud ones"; exit 1; }

BASE=$(aws ssm get-parameter --name /aws/service/deeplearning/ami/x86_64/base-oss-nvidia-driver-gpu-ubuntu-22.04/latest/ami-id \
  --query Parameter.Value --output text 2>/dev/null || true)
if [ -z "$BASE" ] || [ "$BASE" = None ]; then
  BASE=$(aws ec2 describe-images --owners amazon --filters 'Name=name,Values=Deep Learning Base OSS Nvidia Driver GPU AMI (Ubuntu 22.04)*' Name=state,Values=available \
    --query 'sort_by(Images,&CreationDate)[-1].ImageId' --output text)
fi
[[ "$BASE" =~ ^ami- ]] || { echo "no Deep Learning base image found in $REGION"; exit 1; }
echo "base image $BASE"

# The build machine's user-data: put session.sh in place, then run provision.sh. Gzipped, since the
# two scripts are over AWS's 16 KB user-data limit as text.
{
  echo '#!/bin/bash'
  echo 'install -d /opt/chicago-stream'
  echo "cat > /opt/chicago-stream/session.sh <<'CHICAGO_SESSION_EOF'"; cat "$T/session.sh"; echo 'CHICAGO_SESSION_EOF'
  echo "cat > /opt/chicago-stream/provision.sh <<'CHICAGO_PROVISION_EOF'"; cat "$T/provision.sh"; echo 'CHICAGO_PROVISION_EOF'
  echo 'bash /opt/chicago-stream/provision.sh'
} > "$T/user-data.sh"
gzip -9 -c "$T/user-data.sh" > "$T/user-data.gz"

try() { # instance-type spot|demand
  local market=()
  [ "$2" = spot ] && market=(--instance-market-options 'MarketType=spot,SpotOptions={SpotInstanceType=one-time,InstanceInterruptionBehavior=terminate}')
  aws ec2 run-instances --image-id "$BASE" --instance-type "$1" "${market[@]}" \
    --user-data "fileb://$T/user-data.gz" --metadata-options HttpTokens=required \
    --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$NAME},{Key=app,Value=chicago-stream-build}]" \
    --query 'Instances[0].InstanceId' --output text 2>"$T/err" || { sed 's/^/  /' "$T/err" >&2; return 1; }
}
ID=""
for want in "g6.xlarge spot" "g4dn.xlarge spot" "m6i.xlarge demand"; do
  set -- $want
  if ID=$(try "$1" "$2"); then echo "build machine $ID ($1, $2)"; break; fi
  echo "no $1 ($2); trying the next"
  ID=""
done
[ -n "$ID" ] || { echo "no build machine could start; try again later"; exit 1; }
cleanup() { aws ec2 terminate-instances --instance-ids "$ID" >/dev/null || true; }
trap cleanup EXIT

echo "provisioning (the machine powers itself off when done)…"
done=0
for _ in $(seq 1 120); do
  state=$(aws ec2 describe-instances --instance-ids "$ID" --query 'Reservations[0].Instances[0].State.Name' --output text)
  aws ec2 get-console-output --instance-id "$ID" --latest --output text > "$T/console" 2>/dev/null || true
  grep -q "CHICAGO PROVISIONED" "$T/console" && done=1
  [ "$state" = stopped ] && break
  [ "$state" = terminated ] && { echo "the build machine was taken back (Spot) or ended; run this again"; exit 1; }
  sleep 15
done
[ "$state" = stopped ] || { echo "the build machine did not finish in 30 minutes"; exit 1; }
if [ "$done" != 1 ]; then
  aws ec2 get-console-output --instance-id "$ID" --output text > "$T/console" 2>/dev/null || true
  grep -q "CHICAGO PROVISIONED" "$T/console" || { echo "the build machine stopped without finishing; console tail:"; tail -40 "$T/console"; exit 1; }
fi
IMAGE=$(aws ec2 create-image --instance-id "$ID" --name "chicago-stream-$STAMP" \
  --description "Chicago 4D cloud play: Ubuntu + NVIDIA driver, Docker, Selkies Chromium, Caddy (tools/stream/machine)" \
  --tag-specifications "ResourceType=image,Tags=[{Key=app,Value=chicago-stream}]" "ResourceType=snapshot,Tags=[{Key=app,Value=chicago-stream}]" \
  --query ImageId --output text)
echo "making image $IMAGE…"
# A large disk can take longer than one wait (ten minutes); the snapshot is already taken.
for _ in 1 2 3 4 5 6; do aws ec2 wait image-available --image-ids "$IMAGE" 2>/dev/null && break; done
[ "$(aws ec2 describe-images --image-ids "$IMAGE" --query 'Images[0].State' --output text)" = available ] || { echo "image $IMAGE is still not ready after an hour"; exit 1; }
echo "image $IMAGE (chicago-stream-$STAMP) is ready; the starter uses the newest tagged app=chicago-stream"
