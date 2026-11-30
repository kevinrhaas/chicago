"""Re-parent a slice's imported glTF material instances onto vertex-colour masters.

Editor commandlet, run after import_web_slice.py (a separate pass: Interchange
finishes its own material instances after the import script returns, and would
put its parent back):

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment: SLICE_DIR (its export.json names the year).
"""
import json
import os
from pathlib import Path

import unreal

year = json.loads((Path(os.environ['SLICE_DIR']) / 'export.json').read_text())['year']
tools = unreal.AssetToolsHelpers.get_asset_tools()

# Interchange's glTF materials ignore COLOR_0, and the web town is coloured largely
# by vertex colour (the batched buildings, trees' tints, yards). These masters
# take the same parameter names as Interchange's glTF instances and multiply in
# the vertex colour, so each imported instance is simply re-parented onto one.
MEL = unreal.MaterialEditingLibrary
MASTER_DIR = '/Game/WebSlice/Materials'
WHITE = unreal.load_asset('/InterchangeAssets/gltf/Textures/T_White_srgb')
WHITE_LIN = unreal.load_asset('/InterchangeAssets/gltf/Textures/T_White_Linear')
FLAT_N = unreal.load_asset('/InterchangeAssets/gltf/Textures/T_Generic_N')


def _tex(m, name, default, sampler, uv, x, y):
    t = MEL.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, x, y)
    t.set_editor_property('parameter_name', name)
    t.set_editor_property('texture', default)
    t.set_editor_property('sampler_type', sampler)
    MEL.connect_material_expressions(uv, '', t, 'UVs')
    return t


def _uv(m, prefix, y):
    """TexCoord0 * scale + offset from Interchange's <prefix>_OffsetScale (x, y offset; z, w scale)."""
    tc = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1600, y)
    os_ = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -1600, y + 80)
    os_.set_editor_property('parameter_name', prefix + '_OffsetScale')
    os_.set_editor_property('default_value', unreal.LinearColor(0, 0, 1, 1))
    off = MEL.create_material_expression(m, unreal.MaterialExpressionComponentMask, -1400, y + 40)
    off.set_editor_property('r', True); off.set_editor_property('g', True)
    off.set_editor_property('b', False); off.set_editor_property('a', False)
    sc = MEL.create_material_expression(m, unreal.MaterialExpressionComponentMask, -1400, y + 120)
    sc.set_editor_property('r', False); sc.set_editor_property('g', False)
    sc.set_editor_property('b', True); sc.set_editor_property('a', True)
    # A vector parameter's first output is RGB only; the scale lives in B and A.
    for target in (off, sc):
        if not MEL.connect_material_expressions(os_, 'RGBA', target, ''):
            unreal.log_warning('CHICAGO_SLICE could not connect ' + prefix + '_OffsetScale RGBA')
    mul = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -1250, y)
    MEL.connect_material_expressions(tc, '', mul, 'A'); MEL.connect_material_expressions(sc, '', mul, 'B')
    add = MEL.create_material_expression(m, unreal.MaterialExpressionAdd, -1100, y)
    MEL.connect_material_expressions(mul, '', add, 'A'); MEL.connect_material_expressions(off, '', add, 'B')
    return add


def make_master(name, blend, two_sided):
    path = f'{MASTER_DIR}/{name}'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset(name, MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('blend_mode', blend)
    m.set_editor_property('two_sided', two_sided)
    if blend == unreal.BlendMode.BLEND_MASKED:
        m.set_editor_property('opacity_mask_clip_value', 0.4)
    vc = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -700, -300)
    base = _tex(m, 'BaseColorTexture', WHITE, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, _uv(m, 'BaseColorTexture', 0), -900, 0)
    fac = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -900, 250)
    fac.set_editor_property('parameter_name', 'BaseColorFactor')
    fac.set_editor_property('default_value', unreal.LinearColor(1, 1, 1, 1))
    m1 = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -500, 0)
    MEL.connect_material_expressions(base, 'RGB', m1, 'A'); MEL.connect_material_expressions(fac, '', m1, 'B')
    m2 = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -300, 0)
    MEL.connect_material_expressions(m1, '', m2, 'A'); MEL.connect_material_expressions(vc, '', m2, 'B')
    MEL.connect_material_property(m2, '', unreal.MaterialProperty.MP_BASE_COLOR)
    if blend != unreal.BlendMode.BLEND_OPAQUE:
        a = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -300, 200)
        MEL.connect_material_expressions(base, 'A', a, 'A'); MEL.connect_material_expressions(fac, 'A', a, 'B')
        MEL.connect_material_property(a, '', unreal.MaterialProperty.MP_OPACITY_MASK if blend == unreal.BlendMode.BLEND_MASKED
                                      else unreal.MaterialProperty.MP_OPACITY)
    mr = _tex(m, 'MetallicRoughnessTexture', WHITE_LIN, unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR,
              _uv(m, 'MetallicRoughnessTexture', 500), -900, 500)
    rf = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -900, 700)
    rf.set_editor_property('parameter_name', 'RoughnessFactor'); rf.set_editor_property('default_value', 1.0)
    r = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -500, 500)
    MEL.connect_material_expressions(mr, 'G', r, 'A'); MEL.connect_material_expressions(rf, '', r, 'B')
    MEL.connect_material_property(r, '', unreal.MaterialProperty.MP_ROUGHNESS)
    mf = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -900, 800)
    mf.set_editor_property('parameter_name', 'MetallicFactor'); mf.set_editor_property('default_value', 0.0)
    mt = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -500, 650)
    MEL.connect_material_expressions(mr, 'B', mt, 'A'); MEL.connect_material_expressions(mf, '', mt, 'B')
    MEL.connect_material_property(mt, '', unreal.MaterialProperty.MP_METALLIC)
    nt = _tex(m, 'NormalTexture', FLAT_N, unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, _uv(m, 'NormalTexture', 900), -900, 900)
    MEL.connect_material_property(nt, 'RGB', unreal.MaterialProperty.MP_NORMAL)
    ef = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -900, 1200)
    ef.set_editor_property('parameter_name', 'EmissiveFactor'); ef.set_editor_property('default_value', unreal.LinearColor(0, 0, 0, 1))
    MEL.connect_material_property(ef, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


MASTERS = {}
for blend_key, blend in (('Opaque', unreal.BlendMode.BLEND_OPAQUE), ('Mask', unreal.BlendMode.BLEND_MASKED),
                         ('Blend', unreal.BlendMode.BLEND_TRANSLUCENT)):
    for ds in (False, True):
        MASTERS[(blend_key, ds)] = make_master(f'M_WebSlice_{blend_key}{"_DS" if ds else ""}', blend, ds)


def reparent(mi):
    """MI_Default_<Opaque|Mask|Blend>[_DS] -> the matching vertex-colour master."""
    parent = mi.get_editor_property('parent')
    pname = parent.get_name() if parent else ''
    kind = 'Mask' if '_Mask' in pname else 'Blend' if '_Blend' in pname else 'Opaque'
    master = MASTERS[(kind, pname.endswith('_DS'))]
    mi.modify()
    MEL.set_material_instance_parent(mi, master)
    unreal.EditorAssetLibrary.save_loaded_asset(mi, only_if_is_dirty=False)
    return kind



done = {}
for path in unreal.EditorAssetLibrary.list_assets(f'/Game/WebSlice/{year}', recursive=True, include_folder=False):
    o = unreal.load_asset(path)
    if isinstance(o, unreal.MaterialInstanceConstant):
        kind = reparent(o)
        done[kind] = done.get(kind, 0) + 1
(Path(os.environ['SLICE_DIR']) / 'unreal_materials.json').write_text(json.dumps(done, indent=2))
unreal.log_warning('CHICAGO_SLICE_MATERIALS ' + json.dumps(done))
