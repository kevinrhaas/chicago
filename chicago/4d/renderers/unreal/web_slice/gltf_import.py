"""The glTF import settings a slice needs, stated here and passed with each task.

An import that names no settings takes the engine's DefaultGLTFAssetsPipeline, a file every
project on the Mac shares. On 2026-12-26 that file was found rewritten, and every import
after it came in with no materials and no error. This builds its own pipeline object in
memory: it neither reads nor changes the shared one.
"""
import json
import struct
from pathlib import Path

import unreal


def settings(p):
    """Set one new pipeline object. Never hand this an asset loaded from the engine."""
    p.set_editor_property('asset_type_sub_folders', True)   # as the engine's own: a material and
    p.set_editor_property('scene_name_sub_folder', True)     # a texture may share a name
    mesh = p.get_editor_property('mesh_pipeline')
    mesh.set_editor_property('force_collision_primitive_generation', True)
    mesh.set_editor_property('build_nanite', False)      # import_masters.py decides, slot by slot
    mesh.set_editor_property('combine_skeletal_meshes_behavior',   # as the engine's own: one body, one mesh
                             unreal.InterchangeCombineSkeletalMeshesBehavior.DO_NOT_COMBINE)
    p.get_editor_property('common_meshes_properties').set_editor_property('recompute_normals', False)
    mat = p.get_editor_property('material_pipeline')
    mat.set_editor_property('import_materials', True)
    mat.set_editor_property('material_import', unreal.InterchangeMaterialImportOption.IMPORT_AS_MATERIAL_INSTANCES)
    tex = mat.get_editor_property('texture_pipeline')
    tex.set_editor_property('import_textures', True)
    tex.set_editor_property('allow_non_power_of_two', True)   # a brick panel is 518 x 480: whole bricks


def options():
    p = unreal.InterchangeGenericAssetsPipeline()
    settings(p)
    stack = unreal.InterchangePipelineStackOverride()
    stack.add_pipeline(p)
    stack.add_pipeline(unreal.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline'))
    return stack


def images_used(glb):
    """How many of a .glb's images its materials draw: the textures its import must bring."""
    data = Path(glb).read_bytes()
    doc = json.loads(data[20:20 + struct.unpack('<I', data[12:16])[0]])
    images = set()

    def walk(o):
        for k, v in (o.items() if isinstance(o, dict) else enumerate(o) if isinstance(o, list) else ()):
            if str(k).endswith('Texture') and isinstance(v, dict) and 'index' in v:
                images.add(doc['textures'][v['index']].get('source'))
            walk(v)

    walk(doc.get('materials', []))
    return len(images)


def require_complete(glb, objects):
    """Interchange logs a texture or a material it could not bring and still reports success;
    a house must not go grey that way, so the step stops here instead."""
    want = images_used(glb)
    got = sum(isinstance(o, unreal.Texture2D) for o in objects)
    if got < want or not any(isinstance(o, unreal.MaterialInterface) for o in objects):
        raise RuntimeError(f'{Path(glb).name}: {got} of {want} textures arrived; materials must arrive too')
