#!/bin/bash
# Polish one generated model for the town (AI 3D pilot):
#   1. polish_islands.py   drop loose bits (islands under 1% of the largest's area), stand it on
#                          the floor centred, scale to the museum's catalogued height
#   2. gltf-transform      weld, simplify to about RATIO of its triangles (error-bounded)
#   3. polish_backfill.py  the guessed back's black texels take the mirrored front's colours;
#                          metal zeroed unless METAL=1 (iron stoves, machines)
#   4. polish_regions.py   K colour regions (default 2) in the base colour's alpha, their means
#                          beside the piece (OUT minus .glb plus .regions.json), for re-colouring
#   5. gltf-transform      textures cut to 1024 px, WebP (q 85, alpha kept), prune
#   bash tools/ai3d_pilot/polish.sh in.glb out.glb HEIGHT_M [RATIO]
set -euo pipefail
in=$1 out=$2 h=$3 ratio=${4:-0.12}
tmp=$(mktemp -d)
python3 "$(dirname "$0")/polish_islands.py" "$in" "$tmp/a.glb" "$h"
GT=(npx --yes --package @gltf-transform/cli@4.5.0 gltf-transform)
"${GT[@]}" weld "$tmp/a.glb" "$tmp/b.glb" >/dev/null
"${GT[@]}" simplify "$tmp/b.glb" "$tmp/c.glb" --ratio "$ratio" --error "${ERR:-0.004}" >/dev/null
python3 "$(dirname "$0")/polish_backfill.py" "$tmp/c.glb" "$tmp/c2.glb" ${METAL:+--metal}
python3 "$(dirname "$0")/polish_regions.py" "$tmp/c2.glb" "$tmp/c3.glb" "${REGIONS:-2}" >/dev/null
cp "$tmp/c3.glb.regions.json" "${out%.glb}.regions.json"
"${GT[@]}" resize "$tmp/c3.glb" "$tmp/d.glb" --width 1024 --height 1024 >/dev/null
"${GT[@]}" webp "$tmp/d.glb" "$tmp/e.glb" --quality 85 >/dev/null
"${GT[@]}" prune "$tmp/e.glb" "$out" >/dev/null
rm -rf "$tmp"
echo "polished $(basename "$in") -> $(basename "$out") ($(stat -c %s "$out") bytes)"
