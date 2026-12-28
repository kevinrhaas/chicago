#!/bin/bash
# Follows a build machine through the status file it writes: watch.sh NAME ZONE RESULTS MINUTES
# Exits 0 when the build is done, 1 when it failed or the machine is gone, 3 when time ran out here.
name=$1 zone=$2 out=$3 end=$(( $(date +%s) + $4*60 )) last=''
while [ "$(date +%s)" -lt "$end" ]; do
  sleep "${EVERY:-60}"
  s=$(gcloud storage cat "$out/STATUS" 2>/dev/null | tr -d '\r' || true); s=${s:-starting}
  [ "$s" = "$last" ] || { echo "$(date -u +%H:%M) $s"; last=$s; }
  case "$s" in
    done) gcloud storage cat "$out/logs/machine.log" | tail -40; gcloud storage cat "$out/build-receipt.json"; exit 0;;
    failed) gcloud storage cat "$out/logs/machine.log" | tail -150; exit 1;;
  esac
  found=$(gcloud compute instances list --filter="name=$name AND zone:$zone" --format='value(name)') || continue
  [ -n "$found" ] || { echo "::error::Google took the machine back during: $s"; exit 1; }
done
exit 3
