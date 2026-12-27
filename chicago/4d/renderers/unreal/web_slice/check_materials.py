"""Check materials.py's graphs without a shader compiler or a material.

Editor commandlet on a slice project that import_web_slice.py has filled:

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

It runs materials.py as it is, with the calls that make, wire, compile and save things
replaced by a recorder. Every expression class, property, property type, pin and output is
checked against the engine's own class defaults, and every instance parameter against the
master it is set on. No asset is created or saved and nothing reaches the shader cache.
It cannot say how a surface looks, or that Metal accepts it: that is the materials step.

Writes SLICE_DIR/unreal_materials_check.json; the log line is CHICAGO_MATERIALS_CHECK.
"""
import json
import os
import runpy
from pathlib import Path

import unreal

problems, masters, instances = [], {}, {}
real_mel, real_lib, real_tools = unreal.MaterialEditingLibrary, unreal.EditorAssetLibrary, unreal.AssetToolsHelpers
MASTER_DIR = '/Game/WebSlice/Materials'


def problem(text):
    if text not in problems:
        problems.append(text)


def check_property(cls, key, value):
    """The property exists on the class and takes this value, tried on a throwaway struct-free compare."""
    try:
        now = unreal.get_default_object(cls).get_editor_property(key)
    except Exception as exc:
        problem(f'{cls.__name__}.{key}: {exc}')
        return
    if now is None or isinstance(value, (Recorded, unreal.Object)):
        return
    number = (int, float)
    if isinstance(now, bool) != isinstance(value, bool) and not isinstance(value, number):
        problem(f'{cls.__name__}.{key} takes {type(now).__name__}, given {type(value).__name__}')
    elif not isinstance(now, number) and not isinstance(value, type(now)) and not (isinstance(now, unreal.Name) and isinstance(value, str)):
        problem(f'{cls.__name__}.{key} takes {type(now).__name__}, given {type(value).__name__}')


class Recorded:
    """Stands in for one expression or master."""

    def __init__(self, cls, owner=None, name=''):
        self.cls, self.owner, self.name, self.props, self.pins = cls, owner, name, {}, {}
        self.nodes, self.outputs = [], {}

    def set_editor_property(self, key, value):
        check_property(self.cls, key, value)
        self.props[key] = value

    def get_name(self):
        return self.name


class Mel:
    """The editing library, recording."""

    def __getattr__(self, name):
        return getattr(real_mel, name)

    def create_material_expression(self, m, cls, x=0, y=0):
        e = Recorded(cls, m)
        m.nodes.append(e)
        return e

    def connect_material_expressions(self, a, out, b, pin):
        d = unreal.get_default_object(b.cls)
        pins = [str(p) for p in real_mel.get_material_expression_input_names(d)]
        if pin and pin not in pins:
            problem(f'{b.cls.__name__} has no input {pin!r}: {pins}')
        self._output(a, out)
        b.pins[pin or (pins[0] if pins else '')] = a
        return True

    def _output(self, a, out):
        outs = [str(o) for o in real_mel.get_material_expression_output_names(unreal.get_default_object(a.cls))]
        if out and out not in outs:
            problem(f'{a.cls.__name__} has no output {out!r}: {outs}')

    def connect_material_property(self, a, out, prop):
        self._output(a, out)
        a.owner.outputs[str(prop)] = a
        return True

    def recompile_material(self, m):
        parameters(m)

    def set_material_instance_parent(self, mi, master):
        instances[mi.get_path_name()] = master
        return True

    def update_material_instance(self, mi):
        return True

    def _set(self, mi, name, value, kind):
        master = instances.get(mi.get_path_name())
        if not master or kind not in parameters(master).get(name, ()):
            problem(f'{mi.get_name()}: {kind} parameter {name} is not on {master.name if master else "no master"}')
        return True

    def set_material_instance_scalar_parameter_value(self, mi, name, value, *_):
        float(value)
        return self._set(mi, name, value, 'scalar')

    def set_material_instance_vector_parameter_value(self, mi, name, value, *_):
        return self._set(mi, name, value, 'vector')

    def set_material_instance_texture_parameter_value(self, mi, name, value, *_):
        if not value:
            problem(f'{mi.get_name()}: no texture for {name}')
        return self._set(mi, name, value, 'texture')


def parameters(m):
    out = {}
    for e in m.nodes:
        if 'parameter_name' in e.props:
            kind = 'scalar' if 'Scalar' in e.cls.__name__ else 'vector' if 'Vector' in e.cls.__name__ else 'texture'
            out.setdefault(str(e.props['parameter_name']), set()).add(kind)
    return out


class Library:
    """The asset library, reading only."""

    def __getattr__(self, name):
        return getattr(real_lib, name)

    def does_asset_exist(self, path):
        return False if path.startswith(MASTER_DIR) else real_lib.does_asset_exist(path)

    def save_loaded_asset(self, *a, **k):
        return True

    def set_metadata_tag(self, *a):
        return None


class Tools:
    def create_asset(self, name, folder, cls, factory):
        masters[name] = Recorded(cls, None, name)
        return masters[name]

    def import_asset_tasks(self, tasks):
        for t in tasks:
            if not Path(t.filename).exists():
                problem('no such texture: ' + t.filename)


class Picture:
    """A texture that the real pass would import."""

    def __init__(self, path):
        self.path = path

    def set_editor_property(self, key, value):
        check_property(unreal.Texture2D, key, value)


class Helpers:
    @staticmethod
    def get_asset_tools():
        return Tools()


real_load = unreal.load_asset
unreal.MaterialEditingLibrary, unreal.EditorAssetLibrary, unreal.AssetToolsHelpers = Mel(), Library(), Helpers
unreal.load_asset = lambda path: Picture(path) if path.startswith('/Game/WebSlice/PBR/') else real_load(path)
kept = Path(os.environ['SLICE_DIR']) / 'unreal_materials.json'
before = kept.read_bytes() if kept.exists() else None
try:
    done = runpy.run_path(str(Path(__file__).resolve().parent / 'materials.py'))['done']
finally:
    unreal.MaterialEditingLibrary, unreal.EditorAssetLibrary, unreal.AssetToolsHelpers = real_mel, real_lib, real_tools
    unreal.load_asset = real_load
    if before is None:
        kept.unlink(missing_ok=True)
    else:
        kept.write_bytes(before)

report = {'problems': problems, 'instances_by_kind': done,
          'masters': {n: {'expressions': len(m.nodes), 'used_with_nanite': bool(m.props.get('used_with_nanite')),
                          'texture_samples': sum('TextureSample' in e.cls.__name__ for e in m.nodes),
                          'outputs': sorted(m.outputs)} for n, m in masters.items()}}
(Path(os.environ['SLICE_DIR']) / 'unreal_materials_check.json').write_text(json.dumps(report, indent=2))
unreal.log_warning('CHICAGO_MATERIALS_CHECK ' + json.dumps({'problems': len(problems), 'masters': len(masters), 'instances': sum(done.values())}))
for text in problems:
    unreal.log_error('CHICAGO_MATERIALS_CHECK ' + text)
