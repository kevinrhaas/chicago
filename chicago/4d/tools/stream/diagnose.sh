#!/bin/bash
# Where a cloud play session's frames go: run from Cloud Shell in chicago-stream while a session
# is live. It finds the newest session machine and prints, from inside it, the busiest threads
# (the town's own JavaScript is CrRendererMain), the GPU's draw and encoder load, the machine's
# cores, and what the streamer chose for capture and encoding.
#
# With the town's browser started with --remote-debugging-port=9222 (try.sh), it also runs
# machine/cdp_probe.py from that branch inside the town's network: the town's own frame rate and
# where its main thread spends a turn of the camera.
#
#   bash tools/stream/diagnose.sh [branch] [levels]
#
# `levels` compares the town's detail levels instead: Full, Balanced and Light at three 1904 stands,
# each read standing and turning, then the level the town chose is put back.
set -uo pipefail
REF=${1:-dev}; MODE=${2:-}
[[ -z "$MODE" || "$MODE" == levels ]] || { echo "unknown mode: $MODE"; exit 1; }
PROJECT=${PROJECT:-chicago-stream}
read -r NAME ZONE < <(gcloud compute instances list --project "$PROJECT" --filter='labels.app=chicago-stream' \
  --sort-by=~creationTimestamp --format='value(name,zone.basename())' | head -1)
[ -n "${NAME:-}" ] || { echo "no session machine is running"; exit 1; }
echo "== $NAME ($ZONE)"
gcloud compute ssh "$NAME" --project "$PROJECT" --zone "$ZONE" --quiet --command 'sudo bash -s' <<'REMOTE'
echo "== cores: $(nproc) $(lscpu | sed -n "s/^Model name: *//p")"
echo "== load: $(cut -d" " -f1-3 /proc/loadavg)"
echo "== busiest threads (percent of one core, 3 s)"
top -b -H -n 2 -d 3 -w 160 | awk '/^top -/{n++} n==2' | sed -n '7,22p' | awk '{printf "%6s %s\n", $9, $12}'
echo "== GPU: draw %, encoder %, clock MHz (5 samples)"
for _ in 1 2 3 4 5; do nvidia-smi --query-gpu=utilization.gpu,utilization.encoder,clocks.gr --format=csv,noheader; sleep 1; done
echo "== chromium flags"
ps -eo args | grep -m1 -o -- '--type=gpu-process.*' | tr ' ' '\n' | grep -E 'use-gl|use-angle|gpu|ozone|vulkan' | head -12
echo "== streamer"
docker logs town 2>&1 | grep -i -E 'encoder|capture|zero.?copy|nvenc|dri3|colorspace|framerate|demot|served' | tail -14
REMOTE
PROBE="https://raw.githubusercontent.com/kevinrhaas/chicago/$REF/chicago/4d/tools/stream/machine/cdp_probe.py"
echo "== town (browser debugging port)"
curl -sfL "$PROBE" | gcloud compute ssh "$NAME" --project "$PROJECT" --zone "$ZONE" --quiet \
  --command "sudo nsenter -t \"\$(sudo docker inspect -f '{{.State.Pid}}' town)\" -n python3 - $MODE"
