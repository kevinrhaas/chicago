#!/bin/bash
# T-3911: runs once at boot on the rented Linux machine (the workflow passes it as the startup
# script). Unpacks Epic's ready-made Linux engine from our private bucket, builds, and copies the
# package, receipt and logs back. The workflow then deletes the machine; Google deletes it at its
# time limit whatever happens here.
set -uo pipefail
meta() { curl -sf -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/attributes/$1"; }
OUT=$(meta results) ENGINE=$(meta engine) COMMIT=$(meta commit)
LOG=/var/log/chicago-build.log
exec > >(tee -a "$LOG") 2>&1
say() { echo "$(date -u +%H:%M) $1"; echo "$1" | gcloud storage cp - "$OUT/STATUS" >/dev/null 2>&1; }
finish() {
  gcloud storage cp /work/project/Scripts/*.log /work/project/Scripts/*.json "$OUT/logs/" >/dev/null 2>&1
  gcloud storage cp "$LOG" "$OUT/logs/machine.log" >/dev/null 2>&1
  say "$1"
  # Off at once: the job that deletes this machine can wait a long time for a runner.
  shutdown -h now; exit 0
}
[ -e /work/started ] && finish failed   # a restart never builds twice
mkdir -p /work/engine && touch /work/started

say 'installing'
export DEBIAN_FRONTEND=noninteractive
command -v gcloud >/dev/null || snap install google-cloud-cli --classic
apt-get update -q && apt-get install -yq unzip zstd python3 libicu70 libnss3 libnspr4 libdbus-1-3 libatk1.0-0 \
  libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
  libgbm1 libpango-1.0-0 libcairo2 libasound2 libvulkan1 libsm6 libice6 fontconfig || finish failed

if [ "$ENGINE" = rehearsal ]; then   # everything but the engine: the machine, its tools and its bucket
  say 'rehearsing'
  gcloud storage cp "$OUT/source.tgz" /work/ && tar -xzf /work/source.tgz -C /work || finish failed
  useradd -m builder; chown -R builder /work
  sudo -u builder -H python3 /work/4d/renderers/unreal/cloud/build_native.py --help || finish failed
  mkdir -p /work/package && echo '{"rehearsal": true}' > /work/package/build-receipt.json
  gcloud storage cp /work/package/build-receipt.json "$OUT/" || finish failed
  df -h /work; nproc; free -g
  finish done
fi
say 'copying the engine'
gcloud storage cp "$ENGINE" /work/engine.zip && gcloud storage cp "$OUT/source.tgz" /work/ || finish failed
say 'unpacking the engine'
unzip -q /work/engine.zip -d /work/engine && rm /work/engine.zip || finish failed
tar -xzf /work/source.tgz -C /work || finish failed
ROOT=$(dirname "$(find /work/engine -maxdepth 3 -type d -name Engine | head -1)")
[ -f "$ROOT/Engine/Build/Build.version" ] || { echo "no engine in the zip"; finish failed; }

# Unreal refuses to run as root.
useradd -m builder; chown -R builder /work
say 'building'
( while sleep 60; do gcloud storage cp "$LOG" "$OUT/logs/machine.log" >/dev/null 2>&1; done ) & beat=$!
sudo -u builder -H python3 /work/4d/renderers/unreal/cloud/build_native.py --platform Linux --streaming \
  --engine "$ROOT" --commit "$COMMIT" --project-dir /work/project --archive-dir /work/package
code=$?
kill $beat
[ $code = 0 ] || finish failed
say 'saving the build'
tar -C /work/package -cf - . | zstd -q -T0 -o /work/Chicago1835-Linux.tar.zst || finish failed
(cd /work && sha256sum Chicago1835-Linux.tar.zst > SHA256SUMS.txt)
gcloud storage cp /work/Chicago1835-Linux.tar.zst /work/SHA256SUMS.txt /work/package/build-receipt.json "$OUT/" || finish failed
finish done
