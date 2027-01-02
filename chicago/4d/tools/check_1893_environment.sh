#!/usr/bin/env bash
# Full district walks build an entire city in each renderer tier. Keep this
# extended, street-level sweep runnable separately from the fast checks.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/build_fair_context_1893.py --check
python3 tools/build_fair_context_1893_downtown.py --check
python3 tools/test_structure_timeline.py
python3 tools/test_structure_registry.py
python3 tools/test_context_reuse_1893.py
python3 tools/test_woodlawn_addresses_1893.py
python3 tools/test_woodlawn_lots_1893.py
python3 tools/build_prairie_stairs_1893.py --check
python3 tools/test_period_models.py
python3 tools/test_prairie_loans.py
node tools/test_prairie_loans.mjs --stairs
python3 tools/test_prairie_streets_1893.py
python3 tools/test_south_streets_1893.py
python3 tools/test_downtown_west_1893.py
python3 tools/test_south_fronts_1893.py
python3 tools/test_south_additions_1893.py
for test in tools/test_*_1893.mjs tools/test_fair_districts.mjs; do
  # The district harness supplies the Three.js loader, walker and terrain
  # to checkFairPeople for both tiers. The module has no standalone runner.
  if [[ "$test" == tools/test_fair_people_1893.mjs ]]; then continue; fi
  printf '\n%s\n' "$test"
  node "$test"
done
