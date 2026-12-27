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
echo "Copying $what. Keep this tab open."
part="$to.part"
if ! printf 'url = "%s"\n' "$link" | curl -fL --progress-bar --config - | gcloud storage cp - "$part"; then
  gcloud storage rm "$part" >/dev/null 2>&1
  echo 'The copy failed. The link may have expired: get a fresh one and run this again.'; exit 1
fi
# A zip ends with its table of contents, so a cut-off file or an error page is caught here.
if ! gcloud storage cat -r -66000 "$part" | python3 -c 'import sys; sys.exit(b"PK\x05\x06" not in sys.stdin.buffer.read())'; then
  gcloud storage rm "$part" >/dev/null 2>&1
  echo 'What arrived is not a whole zip file, so it was not kept. Get a fresh link and run this again.'; exit 1
fi
gcloud storage mv "$part" "$to" && echo "Done: $what is in your private storage."
