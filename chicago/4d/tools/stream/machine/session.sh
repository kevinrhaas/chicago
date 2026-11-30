#!/bin/bash
# T-3793 / T-3794: one cloud play session, run at boot by chicago-stream.service.
#
# The starter put the session on the machine's metadata: chicago-url (the year to open) and
# session-token (the secret in the player's link). This script
#   1. writes a Caddyfile for the session's clean address, https://<year>-<four letters>.play.
#      chicago.polecat.live (play-host, which the starter names in Cloud DNS), and for
#      https://<external ip with dashes>.sslip.io, the fallback: the link ?k=<token> sets a cookie and every later request must carry it, so the stream answers
#      only the player who was handed the link;
#   2. starts Chromium in the Selkies streamer with the GPU, opening the town at that year
#      (the player signs in inside the stream, as on any device: the machine holds no sign-in);
#   3. sets the guest attributes chicago/host (the address that answered) and chicago/ready=1 once
#      the stream answers through HTTPS, the town's browser runs and the streamer's encoder takes
#      a connection, which the starter reads to hand back the link. Each step on the way goes in
#      chicago/stage (lib.mjs STAGES), so the launch page shows the player what the machine is
#      doing while they wait;
#   4. deletes its own machine after ten minutes with nobody connected. Google deletes it after
#      two hours in any case (maxRunDuration, set by the starter); on AWS the machine powers itself
#      off at two hours, which ends it, and the starter ends any that run five minutes past.
set -uo pipefail
# Two clouds (the owner, 2026-11-29): on Google the session is in the machine's metadata and its
# steps go in guest attributes; on AWS (starter/aws.mjs) the session is JSON in the user-data and
# its steps go in the machine's own tags, chicago:<step>, which its role may write.
MD=http://metadata.google.internal/computeMetadata/v1
IMDS=http://169.254.169.254/latest
CLOUD=google
grep -qi amazon /sys/class/dmi/id/sys_vendor 2>/dev/null && CLOUD=aws
if [ "$CLOUD" = aws ]; then
  IMT=$(curl -sf -m 5 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 21600' "$IMDS/api/token") || { echo "no metadata on this machine"; exit 0; }
  imds() { curl -sf -H "X-aws-ec2-metadata-token: $IMT" "$IMDS/$1"; }
  SESSION=$(imds user-data) || { echo "no session on this machine"; exit 0; }
  ID=$(imds meta-data/instance-id); REGION=$(imds meta-data/placement/region)
  attr() { jq -er --arg k "$1" '.[$k] // empty' <<<"$SESSION"; }
  guest() { aws ec2 create-tags --region "$REGION" --resources "$ID" --tags "Key=chicago:$1,Value=$2" >/dev/null 2>&1 || true; }
  # AWS has no run limit of its own: two hours, then power off, which ends the machine.
  shutdown -P +120 "two hours: the cloud play session ends" >/dev/null 2>&1 || true
else
  md() { curl -sf -H 'Metadata-Flavor: Google' "$MD/$1"; }
  attr() { md "instance/attributes/$1"; }
  guest() { curl -sf -X PUT --data "$2" -H 'Metadata-Flavor: Google' "$MD/instance/guest-attributes/chicago/$1" || true; }
fi

URL=$(attr chicago-url) || { echo "no session on this machine"; exit 0; }
TOKEN=$(attr session-token)
[[ "$TOKEN" =~ ^[0-9a-f]{32,}$ ]] || { echo "bad session token"; exit 1; }
[[ "$URL" =~ ^https://[a-z0-9./-]+/$ ]] || { echo "bad town address"; exit 1; }
# The stream cannot pass the pointer lock through to the player's browser, so the town looks by
# dragging (js/controls/pointerlock.js, dragLook).
URL="$URL?look=drag"
guest stage boot
# One sign-in: the starter's one-hour pass for the player's own account, which the town reads
# from the address and forgets (js/sign-in.js). Without one the player signs in in the stream.
PASS=$(attr sign-in-pass || true)
[[ "$PASS" =~ ^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$ ]] && URL="$URL#cloud-signin=$PASS"
if [ "$CLOUD" = aws ]; then IP=$(imds meta-data/public-ipv4); else IP=$(md instance/network-interfaces/0/access-configs/0/external-ip); fi
SSLIP="${IP//./-}.sslip.io"
# Clean address (the owner, 2026-11-28): used when the starter's record for it points here, asked
# of the zone's own name servers so no resolver can hold an early "no such name". It is
# usually out before the machine has booted; a minute without it means the sslip.io name.
PLAY=$(attr play-host || true)
[[ "$PLAY" =~ ^[0-9]{4}-[a-z0-9]{4}\.[a-z0-9.-]+\.[a-z]+$ ]] || PLAY=""
named() {
  local ns
  ns=$(dig +short NS "${PLAY#*.}" | head -1)
  [ -n "$ns" ] && [ "$(dig +short +norecurse @"$ns" "$PLAY" A | head -1)" = "$IP" ]
}
SITES=$SSLIP
HOST=$SSLIP
if [ -n "$PLAY" ] && command -v dig >/dev/null; then
  for _ in $(seq 1 20); do
    if named; then SITES="$PLAY, $SSLIP"; HOST=$PLAY; break; fi
    sleep 3
  done
fi
echo "serving on $SITES"
if [ "$CLOUD" = aws ]; then
  NAME=$(attr name)
else
  NAME=$(md instance/name)
  ZONE=$(md instance/zone | awk -F/ '{print $NF}')
  PROJECT=$(md project/project-id)
fi
guest ready 0
guest host ""

cat > /etc/caddy/Caddyfile <<EOF
{
	admin off
}
$SITES {
	@enter query k=$TOKEN
	handle @enter {
		header Set-Cookie "chicago_stream=$TOKEN; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=7200"
		redir * / 302
	}
	@ok header_regexp session Cookie chicago_stream=$TOKEN
	handle @ok {
		reverse_proxy 127.0.0.1:3000
	}
	handle {
		respond "This cloud machine belongs to another session." 403
	}
}
EOF
systemctl start caddy
guest stage gate

docker rm -f town >/dev/null 2>&1 || true
# Tuning without a new image (tools/stream/try.sh): extra container settings and browser flags.
TRY_ENV=(); TRY_CHROME=""
[ -f /etc/default/chicago-stream ] && . /etc/default/chicago-stream
# The starter only asks for GPU machines; without one (an admin's plumbing test on a plain
# machine) the town still opens, drawn by the CPU.
# With the GPU the town draws on it and the stream is encoded on it (NVENC): the container gets
# the render node and the modeset device, and the CDI list of driver files is made afresh so it
# names the graphics and encoder libraries (a list made before they were installed left them out,
# and Chromium fell back to drawing in software; 2026-11-27).
GPU=()
if grep -qi 0x10de /sys/bus/pci/devices/*/vendor; then
  nvidia-ctk cdi generate --output=/var/run/cdi/nvidia.yaml >/dev/null 2>&1 || true
  GPU=(--gpus all --runtime nvidia --device /dev/nvidia-modeset --device /dev/dri:/dev/dri
       -e NVIDIA_DRIVER_CAPABILITIES=all -e DRINODE=/dev/dri/renderD128 -e DRI_NODE=/dev/dri/renderD128)
  guest stage gpu
fi
# The player gets the town and nothing else: no desktop menus or window frames, no file
# transfer, no shared viewers, no clipboard and no Selkies side panel.
LOCK=(-e HARDEN_DESKTOP=true -e HARDEN_OPENBOX=true -e NO_DECOR=true
      -e SELKIES_FILE_TRANSFERS=none -e SELKIES_ENABLE_SHARING=false
      -e "SELKIES_ENABLE_CLIPBOARD=false|locked" -e "SELKIES_UI_SHOW_SIDEBAR=false|locked")
# Streamed as a game: every frame encoded at a steady 60 (Turbo; the image's own default sends
# only what changed, then sharpens a still screen), at a constant bitrate that the streamer
# lowers when the line congests, starting at 12 Mbps. Locked, because the player's browser
# remembers its own picks from earlier sessions.
STREAM=(-e "SELKIES_VIDEO_STREAMING_MODE=true|locked" -e "SELKIES_RATE_CONTROL_MODE=cbr|locked"
        -e "SELKIES_VIDEO_BITRATE=12000,2000-40000" -e "SELKIES_FRAMERATE=60,30-60")
docker run -d --name town "${GPU[@]}" "${LOCK[@]}" "${STREAM[@]}" "${TRY_ENV[@]}" \
  -e PUID=1000 -e PGID=1000 -e TZ=America/Chicago -e TITLE="Chicago 4D" \
  -e CHROME_CLI="--kiosk --start-fullscreen --ignore-gpu-blocklist --enable-gpu-rasterization --autoplay-policy=no-user-gesture-required $TRY_CHROME $URL" \
  -p 127.0.0.1:3000:3000 --shm-size=2g \
  lscr.io/linuxserver/chromium:latest
guest stage streamer

# Holding a key never opens the Mac's accent picker (à á â…; the owner, 2026-11-29, holding A to
# walk). The streamer takes the keyboard through a text field laid over the picture, and macOS
# offers its press-and-hold accents in any field that can be typed in. On a computer (a fine
# pointer) the field is made read-only: it keeps the focus and every key still reaches the
# streamer, which reads the keys themselves, not the field's text. A touch screen keeps it, for
# its on-screen keyboard. The container copies the page into place before its web server starts,
# so this waits for the web server.
WEB=/usr/share/selkies/web
cat > /tmp/chicago-keys.js <<'JS'
(() => {
  const fine = matchMedia('(pointer: fine)');
  const fix = () => {
    const field = document.getElementById('overlayInput');
    if (field && fine.matches && !field.readOnly) field.readOnly = true;
  };
  new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('focusin', fix, true);
  fix();
})();
JS
for _ in $(seq 1 30); do
  if curl -sf -o /dev/null http://127.0.0.1:3000/ && docker exec town test -f "$WEB/index.html"; then
    docker cp /tmp/chicago-keys.js "town:$WEB/chicago-keys.js" \
      && docker exec town sh -c "grep -q chicago-keys.js $WEB/index.html || sed -i 's#</head>#<script src=\"chicago-keys.js\"></script></head>#' $WEB/index.html" \
      && echo "keys: accent picker off" || echo "keys: could not add chicago-keys.js"
    break
  fi
  sleep 2
done

# Ready once the certificate is issued and the page answers through the gate, the town's browser
# runs, and the streamer's own connection (/websocket, behind the container's web server) answers:
# the web server answers at once, before the encoder behind it, and a player sent in then saw a
# black "Connecting" screen. Anything but a bad-gateway answer there means the encoder is up. If it
# never answers in 90 seconds the player is sent in anyway, as before. Should the clean name's
# certificate not come within two minutes while the sslip.io one has, that one is handed out.
answers() { curl -sf -o /dev/null --resolve "$1:443:127.0.0.1" -H "Cookie: chicago_stream=$TOKEN" "https://$1/"; }
WSKEY=$(head -c 16 /dev/urandom | base64)
https_ok=0; browser_ok=0; stream_ok=0; since=0; said=streamer
say() { [ "$said" = "$1" ] || { guest stage "$1"; said=$1; }; }
for i in $(seq 1 120); do
  if [ "$https_ok" = 0 ]; then
    if answers "$HOST"; then
      https_ok=1; guest host "$HOST"
    elif [ "$HOST" != "$SSLIP" ] && [ "$i" -ge 40 ] && answers "$SSLIP"; then
      HOST=$SSLIP; https_ok=1; guest host "$HOST"; echo "no certificate for $PLAY: serving on $HOST"
    fi
  fi
  # The container's processes show in the machine's own process list; the town's browser is the
  # one started with --kiosk.
  if [ "$browser_ok" = 0 ] && pgrep -f -- '--kiosk' >/dev/null 2>&1; then
    browser_ok=1
  fi
  if [ "$https_ok" = 1 ] && [ "$stream_ok" = 0 ]; then
    # An upgraded connection stays open, so curl ends it at -m and still prints the 101.
    code=$(curl -s -o /dev/null -m 2 -w '%{http_code}' --http1.1 --resolve "$HOST:443:127.0.0.1" \
      -H "Cookie: chicago_stream=$TOKEN" -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
      -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: $WSKEY" "https://$HOST/websocket" || true)
    case "$code" in 000|502|503|504|"") ;; *) stream_ok=1 ;; esac
  fi
  if [ "$https_ok" = 1 ]; then
    if [ "$browser_ok" = 1 ]; then say browser; else say cert; fi
    if [ "$stream_ok" = 1 ] && [ "$browser_ok" = 1 ]; then say stream; guest ready 1; echo "session ready on $HOST"; break; fi
    since=$((since + 3))
    if [ "$since" -ge 90 ]; then guest ready 1; echo "session ready on $HOST (the encoder did not answer in 90 s)"; break; fi
  fi
  sleep 3
done

# Idle watch: nobody connected for ten minutes ends the session. It counts the time someone was
# connected, and before the machine goes it tells the starter when and why (T-3795: the owner's
# list of sessions on the visitors page), proving itself with its own session token.
STARTER=$(attr starter-url || true)
[[ "$STARTER" =~ ^https://[a-z0-9.-]+\.run\.app$ ]] || STARTER=""
idle=0
connected=0
# The idle limit the starter passes from the console's settings (five to thirty minutes); ten
# without one.
IDLE=$(md instance/attributes/idle-seconds 2>/dev/null || true)
[[ "$IDLE" =~ ^[0-9]+$ ]] && [ "$IDLE" -ge 300 ] && [ "$IDLE" -le 1800 ] || IDLE=600
while sleep 30; do
  if [ "$(ss -Htn state established '( sport = :443 )' | wc -l)" -gt 0 ]; then idle=0; connected=$((connected + 30)); else idle=$((idle + 30)); fi
  if [ "$idle" -ge "$IDLE" ]; then
    echo "idle $((IDLE / 60)) minutes: ending the session"
    guest ready 0
    if [ -n "$STARTER" ]; then
      curl -sf -m 15 -X POST -H 'Content-Type: application/json' \
        --data "{\"name\":\"$NAME\",\"token\":\"$TOKEN\",\"reason\":\"idle\",\"connected\":$connected}" \
        "$STARTER/ended" >/dev/null || true
    fi
    # On AWS powering off ends the machine (it was started to terminate on shutdown).
    [ "$CLOUD" = aws ] && poweroff
    tok=$(md instance/service-accounts/default/token | jq -r .access_token)
    curl -sf -X DELETE -H "Authorization: Bearer $tok" \
      "https://compute.googleapis.com/compute/v1/projects/$PROJECT/zones/$ZONE/instances/$NAME" >/dev/null || poweroff
    sleep 300
    poweroff
  fi
done
