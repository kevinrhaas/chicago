#!/bin/bash
# Copies an Unreal download straight from Epic or GitHub into our private bucket, for the owner to
# run in Google Cloud Shell so nothing crosses a slow home connection:
#   gcloud storage cat gs://chicago-stream-unreal/copy.sh > copy.sh && bash copy.sh
# It asks for the download link and never stores or prints it: such a link works like a short-lived key.
set -uo pipefail
BUCKET=${BUCKET:-gs://chicago-stream-unreal}
read -rsp 'Paste the download link, then press Return (it stays hidden): ' link; echo
case "$link" in
  https://github.com/EpicGames/UnrealEngine/*)
    # GitHub's own page address only works in a signed-in browser.
    echo 'That link needs your GitHub sign-in. Start the download in Chrome, then copy its address from chrome://downloads.'; exit 1;;
  https://codeload.github.com/EpicGames/UnrealEngine/*)
    to="$BUCKET/source/UnrealEngine-5.8.2.zip"; what='the 5.8.2 source code';;
  https://*[Ll]inux*5.8.2*.zip*) to="$BUCKET/engine/Linux_Unreal_Engine_5.8.2.zip"; what='the Linux engine 5.8.2';;
  https://*)
    # The link need not carry the file's name; the build checks the engine's version either way.
    read -rp "I can't tell the file from this link. Is it the Linux engine 5.8.2 zip? (yes/no) " sure
    [ "$sure" = yes ] || { echo 'Nothing was copied.'; exit 1; }
    to="$BUCKET/engine/Linux_Unreal_Engine_5.8.2.zip"; what='the Linux engine 5.8.2';;
  *) echo 'That is not a download link. Nothing was copied.'; exit 1;;
esac
case "$to:$link" in */source/*:*5.8.2*) ;; */source/*) echo 'That source link is not for 5.8.2. Nothing was copied.'; exit 1;; esac
part="$to.part"
get() { printf 'url = "%s"\n' "$link" | curl -fL --config - "$@"; }

# Bytes FIRST to LAST, on standard output. Epic's server closes a connection after some 150 MB, so
# they come 64 MB at a time through a file, and one that is cut off goes on from the byte it reached.
bytes() {
  local at=$1 last=$2 end size stuck=0 slice
  slice=$(mktemp "$work/slice.XXXX")
  while [ $at -le "$last" ]; do
    end=$((at + slice_size - 1)); [ $end -le "$last" ] || end=$last
    get -sS --speed-limit 1000 --speed-time 60 -r "$at-$end" > "$slice" 2> "$work/error"
    size=$(stat -c %s "$slice")
    if [ "$size" -gt 0 ] && [ "$size" -le $((end - at + 1)) ]; then
      cat "$slice" || break
      at=$((at + size)); stuck=0; echo "$size" >> "$work/copied"
    else
      stuck=$((stuck + 1)); [ $stuck -lt 6 ] || break
      sleep $((stuck * ${WAIT:-3}))
    fi
  done
  rm -f "$slice"
}

# One piece of the file, skipped when an earlier run already stored it whole.
piece() {
  local n=$1 first=$(($1 * step)) last=$((($1 + 1) * step - 1)) name
  [ $last -lt "$total" ] || last=$((total - 1))
  name="$part-$total-$(printf %02d "$n")"
  if grep -q "^ *$((last - first + 1)) .*$name\$" "$have"; then echo $((last - first + 1)) >> "$work/copied"; return; fi
  bytes "$first" "$last" | gcloud storage cp - "$name" 2>/dev/null
  gcloud storage ls -l "$name" >> "$have" 2>/dev/null
}

progress() {
  while sleep "${EVERY:-20}"; do
    awk -v t="$total" -v now="$(date +%H:%M)" '{s += $1} END {printf "%s  %.1f%% of %.1f GB copied\n", now, 100 * s / t, t / 1e9}' "$work/copied"
  done
}

echo "Copying $what. Keep this tab open."
# Epic's server hands out ranges, so its large file goes in pieces, six at a time, and a run that was
# cut off carries on from the pieces it stored. GitHub's does not: it would send the whole file for this
# question, hence the time limit, and that smaller file goes in one with curl's own counter showing.
total=$(get -sS --max-time 20 -r 0-0 -D - -o /dev/null 2>/dev/null | tr -d '\r' | sed -n 's/^[Cc]ontent-[Rr]ange: bytes 0-0\///p' | tail -1)
if [ "${total:-0}" -gt 0 ] 2>/dev/null; then
  step=${STEP:-1342177280}; [ $((total / step)) -lt 32 ] || step=$((total / 32 + 1))   # Google joins 32 at most
  count=$(((total + step - 1) / step)); slice_size=${SLICE:-67108864}
  work=$(mktemp -d); have=$work/have; : > "$work/copied"; trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$work"' EXIT
  gcloud storage ls -l "$part-$total-*" > "$have" 2>/dev/null
  progress & ticker=$!
  pieces=(); names=()
  for ((n = 0; n < count; n++)); do
    names+=("$part-$total-$(printf %02d "$n")")
    while [ "$(jobs -rp | grep -vcx "$ticker")" -ge 6 ]; do sleep 0.2; done
    piece "$n" & pieces+=($!)
  done
  wait "${pieces[@]}"; kill "$ticker"
  grep -q 'error: 40' "$work/error" 2>/dev/null && echo 'The link has expired.'
  for name in "${names[@]}"; do
    grep -q "$name\$" "$have" || { echo 'Some pieces did not arrive. Get a fresh link and run this again: it carries on where it stopped.'; exit 1; }
  done
  got=$(awk -v p="$part-$total-" 'index($0, p) {size[$NF] = $1} END {for (k in size) sum += size[k]; printf "%.0f", sum}' "$have")
  [ "$got" = "$total" ] || { echo 'Some pieces are not whole. Get a fresh link and run this again: it carries on where it stopped.'; exit 1; }
  gcloud storage objects compose "${names[@]}" "$part" || exit 1
  gcloud storage rm "${names[@]}" >/dev/null 2>&1
elif ! get | gcloud storage cp - "$part" 2>"${TMPDIR:-/tmp}/copy-error"; then
  gcloud storage rm "$part" >/dev/null 2>&1
  echo 'The copy failed. The link may have expired: get a fresh one and run this again.'; exit 1
fi
# A zip ends with its table of contents, so a cut-off file or an error page is caught here.
if ! gcloud storage cat -r -66000 "$part" | python3 -c 'import sys; sys.exit(b"PK\x05\x06" not in sys.stdin.buffer.read())'; then
  gcloud storage rm "$part" >/dev/null 2>&1
  echo 'What arrived is not a whole zip file, so it was not kept. Get a fresh link and run this again.'; exit 1
fi
gcloud storage mv "$part" "$to" && echo "Done: $what is in your private storage."
