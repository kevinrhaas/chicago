#!/usr/bin/env python3
"""T-3911: the rented build machines stay under the owner's limits and get every file they need."""
import importlib.util
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
CLOUD = ROOT/'renderers/unreal/cloud'
WORKFLOW = (ROOT.parent.parent/'.github/workflows/chicago-4d-unreal-build.yml').read_text()


def load(name):
    spec = importlib.util.spec_from_file_location(name, CLOUD/f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


spend, pack, native = load('spend'), load('pack_source'), load('build_native')

# The limits the owner approved on 2026-12-27; raising one needs his yes.
assert spend.LIMITS == {'Linux': 10.0, 'Win64': 25.0}
for (platform, model) in spend.RATES:
    rows = []
    for n in range(100):
        more = spend.reserve(rows, platform, model, f'm{n}')
        if more is None:
            break
        rows = more
    assert rows, f'{platform} {model} can never start'
    assert n < 99 and spend.spent(rows, platform) <= spend.LIMITS[platform]
rows = spend.reserve([], 'Linux', 'SPOT', 'a')
assert spend.spent(rows, 'Win64') == 0
closed = spend.close(rows, 'a', 1)
assert closed[0]['cost'] == round(spend.RATES['Linux', 'SPOT'], 2) and not closed[0]['open']
assert spend.close(closed, 'a', 3) == closed, 'a closed machine is not charged again'
assert spend.close(rows, 'a', 99)[0]['hours'] == spend.MAX_HOURS['Linux']

# A machine Google does not delete by itself is not covered by the ledger or the $100 budget stop.
limits = dict(re.findall(r'platform=(\w+);.* hours=(\w+)', WORKFLOW))
assert limits == {'Linux': '5h30m', 'Win64': '8h'} and spend.MAX_HOURS == {'Linux': 5.5, 'Win64': 8.0}
assert '--max-run-duration "$hours"' in WORKFLOW
assert '--instance-termination-action DELETE' in WORKFLOW and 'branches-ignore: [main, dev]' in WORKFLOW

models, _ = pack.assets()
assert len(models) > 100
missing = [m for m in models if not (ROOT/'assets'/m).exists()]
assert not missing, f'the 1835 scene names models that are not here: {missing[:5]}'

# What the import script loads from the repository's tools has to travel with it.
imports = (ROOT/'renderers/unreal/Scripts/import_scene.py').read_text()
packed = (CLOUD/'pack_source.py').read_text()
for module in re.findall(r'^from (\w+) import', imports, re.M):
    assert not (ROOT/f'tools/{module}.py').exists() or f'tools/{module}.py' in packed, f'tools/{module}.py is not packed'

project = {'Plugins': [{'Name': 'PythonScriptPlugin', 'Enabled': True}, {'Name': 'PixelStreaming', 'Enabled': False}]}
assert native.with_plugin(project, 'PixelStreaming2')['Plugins'] == [
    {'Name': 'PythonScriptPlugin', 'Enabled': True}, {'Name': 'PixelStreaming2', 'Enabled': True}]
assert (ROOT/'renderers/unreal/Config/DefaultGame.ini').read_text().count('0.1.0-dev.253f02657') == 1
print(f'unreal cloud builds: limits hold, {len(models)} models present')
