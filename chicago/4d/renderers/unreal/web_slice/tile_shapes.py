"""The simplified shape of every mesh of a year (its distance field), made once right after an import (T-3951).

Lumen follows the sky's light through these shapes. They are derived from a mesh and kept in the engine's own cache,
never in the project, and an import does not make them. Without this step the first start from the editor binary makes
them in the background, and until then the light is another one. A cooked app has them from its cook.

Environment: TILES_JOB, a job file run_tiles.py wrote: {root, result}. It runs on a copy of the project.
"""
import json
import os
import time
from pathlib import Path

import unreal

JOB, begun = json.loads(Path(os.environ['TILES_JOB']).read_text()), time.time()
AT_ONCE = 300
found = unreal.AssetRegistryHelpers.get_asset_registry().get_assets_by_path(JOB['root'], recursive=True)
names = sorted(str(a.package_name) for a in found if str(a.asset_class_path.asset_name) == 'StaticMesh')
done = 0
for i in range(0, len(names), AT_ONCE):
    held = [unreal.load_asset(n) for n in names[i:i + AT_ONCE]]
    unreal.AutomationLibrary.finish_loading_before_screenshot()      # waits for all that is still being made of an asset, shapes included
    done += sum(isinstance(m, unreal.StaticMesh) for m in held)
    del held
    unreal.SystemLibrary.collect_garbage()
Path(JOB['result']).write_text(json.dumps({'on': unreal.SystemLibrary.get_console_variable_bool_value('r.GenerateMeshDistanceFields'),
                                           'meshes': len(names), 'done': done, 'seconds': round(time.time() - begun, 1)}))
