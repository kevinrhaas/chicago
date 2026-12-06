#!/bin/sh
set -eu
: "${PLACES_PRIVATE_ROOT:?Set a private persistent directory outside the published site}"
: "${PLACES_FIREBASE_PROJECT:?Set the isolated development Firebase project ID}"
umask 077
mkdir -p "$PLACES_PRIVATE_ROOT"
exec flock -n -F "$PLACES_PRIVATE_ROOT" node "$(dirname "$0")/server.mjs"
