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


def make_master(name, blend, two_sided, shading=None):
    path = f'{MASTER_DIR}/{name}'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset(name, MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    # The figures are skeletal meshes with face morphs: without these usages a game
    # build draws them with the default grey material.
    m.set_editor_property('used_with_skeletal_mesh', True)
    m.set_editor_property('used_with_morph_targets', True)
    m.set_editor_property('blend_mode', blend)
    m.set_editor_property('two_sided', two_sided)
    if blend == unreal.BlendMode.BLEND_MASKED:
        m.set_editor_property('opacity_mask_clip_value', 0.35)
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
    if shading == 'skin':
        # Light scatters under skin: Unreal's subsurface profile (its default skin
        # profile), so faces and hands are not lit like painted plaster.
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_SUBSURFACE_PROFILE)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


MASTERS = {}
for blend_key, blend in (('Opaque', unreal.BlendMode.BLEND_OPAQUE), ('Mask', unreal.BlendMode.BLEND_MASKED),
                         ('Blend', unreal.BlendMode.BLEND_TRANSLUCENT)):
    for ds in (False, True):
        MASTERS[(blend_key, ds)] = make_master(f'M_WebSlice_{blend_key}{"_DS" if ds else ""}', blend, ds)


for shading in ('skin',):
    MASTERS[(shading, True)] = make_master(f'M_WebSlice_{shading.capitalize()}', unreal.BlendMode.BLEND_OPAQUE, True, shading)


def figure_kind(name):
    """The portable humans' skin materials, by name."""
    n = name.lower()
    if n.startswith('skin') or '_skin' in n:
        return 'skin'
    return None


def reparent(mi):
    """MI_Default_<Opaque|Mask|Blend>[_DS] -> the matching vertex-colour master."""
    parent = mi.get_editor_property('parent')
    pname = parent.get_name() if parent else ''
    kind = 'Mask' if '_Mask' in pname else 'Blend' if '_Blend' in pname else 'Opaque'
    master = MASTERS[(kind, pname.endswith('_DS'))]
    fk = figure_kind(mi.get_name())
    if fk and kind == 'Opaque':
        kind, master = fk, MASTERS[(fk, True)]
        pname = pname if pname.endswith('_DS') else pname + '_DS'
    mi.modify()
    MEL.set_material_instance_parent(mi, master)
    # Say two-sidedness on the instance too: leaf cards seen from below are back faces,
    # and an instance that does not override it showed the elms' crowns only edge-on.
    ds = pname.endswith('_DS')
    over = mi.get_editor_property('base_property_overrides')
    over.set_editor_property('override_two_sided', True)
    over.set_editor_property('two_sided', ds)
    mi.set_editor_property('base_property_overrides', over)
    MEL.update_material_instance(mi)
    unreal.EditorAssetLibrary.save_loaded_asset(mi, only_if_is_dirty=False)
    return kind




def _import_tex(src, dest_dir, kind):
    """Import one committed PBR map once; kind 'color' | 'normal' | 'mask'."""
    name = Path(src).stem
    path = f'{dest_dir}/{name}'
    if not unreal.EditorAssetLibrary.does_asset_exist(path):
        t = unreal.AssetImportTask()
        t.filename = src; t.destination_path = dest_dir; t.automated = True; t.save = True; t.replace_existing = True
        tools.import_asset_tasks([t])
    tex = unreal.load_asset(path)
    if kind == 'normal':
        tex.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_NORMALMAP)
        tex.set_editor_property('srgb', False)
    elif kind == 'mask':   # sampled as LinearColor, matching the default T_White_Linear
        tex.set_editor_property('srgb', False)
    unreal.EditorAssetLibrary.save_loaded_asset(tex, only_if_is_dirty=False)
    return tex


def _world_uv(m, span_param, default_cm, x, y):
    wp = MEL.create_material_expression(m, unreal.MaterialExpressionWorldPosition, x - 400, y)
    xy = MEL.create_material_expression(m, unreal.MaterialExpressionComponentMask, x - 250, y)
    for c, v in (('r', True), ('g', True), ('b', False), ('a', False)):
        xy.set_editor_property(c, v)
    MEL.connect_material_expressions(wp, '', xy, '')
    span = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, x - 250, y + 100)
    span.set_editor_property('parameter_name', span_param); span.set_editor_property('default_value', default_cm)
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionDivide, x - 100, y)
    MEL.connect_material_expressions(xy, '', uv, 'A'); MEL.connect_material_expressions(span, '', uv, 'B')
    return uv


def _pbr_set(m, prefix, default_span_cm, y):
    """World-space sampled basecolour, normal and ORM of one committed PBR set."""
    uv = _world_uv(m, prefix + 'SpanCm', default_span_cm, -1500, y)
    bc = _tex(m, prefix + 'BaseColor', WHITE, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, uv, -1200, y)
    nm = _tex(m, prefix + 'Normal', FLAT_N, unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, uv, -1200, y + 200)
    orm = _tex(m, prefix + 'ORM', WHITE_LIN, unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR, uv, -1200, y + 400)
    mean = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -1200, y + 600)
    mean.set_editor_property('parameter_name', prefix + 'Mean'); mean.set_editor_property('default_value', unreal.LinearColor(0.2, 0.2, 0.2, 1))
    return bc, nm, orm, mean


def _mul(m, a, ao, b, bo, x, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, x, y)
    MEL.connect_material_expressions(a, ao, e, 'A'); MEL.connect_material_expressions(b, bo, e, 'B')
    return e


def _div(m, a, ao, b, bo, x, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionDivide, x, y)
    MEL.connect_material_expressions(a, ao, e, 'A'); MEL.connect_material_expressions(b, bo, e, 'B')
    return e


def _lerp(m, a, ao, b, bo, alpha, x, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionLinearInterpolate, x, y)
    MEL.connect_material_expressions(a, ao, e, 'A'); MEL.connect_material_expressions(b, bo, e, 'B')
    MEL.connect_material_expressions(alpha, '', e, 'Alpha')
    return e


def make_ground_master():
    """The web's baked ground colour, carried by real surfaces: photo-scanned CC0 grass
    and earth sets (assets/textures/cc0_ambientcg) laid in world space and tinted so their mean is the bake's colour.
    Where the bake is green the grass set shows, where it is bare the earth set; the
    bake keeps the colour at a few metres and the sets give grain, relief and roughness."""
    path = f'{MASTER_DIR}/M_WebSlice_Ground'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset('M_WebSlice_Ground', MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_MASKED)
    m.set_editor_property('two_sided', True)   # draped streets are wound either way
    m.set_editor_property('opacity_mask_clip_value', 0.5)
    tc = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1500, -400)
    bake = _tex(m, 'BaseColorTexture', WHITE, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, tc, -1200, -400)
    gbc, gn, gorm, gmean = _pbr_set(m, 'Grass', 300.0, 0)
    ebc, en, eorm, emean = _pbr_set(m, 'Earth', 300.0, 800)
    # Greenness of the bake: G above the mean of R and B, scaled to 0..1.
    r = MEL.create_material_expression(m, unreal.MaterialExpressionComponentMask, -900, -600)
    for c, v in (('r', True), ('g', False), ('b', False), ('a', False)):
        r.set_editor_property(c, v)
    g = MEL.create_material_expression(m, unreal.MaterialExpressionComponentMask, -900, -500)
    for c, v in (('r', False), ('g', True), ('b', False), ('a', False)):
        g.set_editor_property(c, v)
    b = MEL.create_material_expression(m, unreal.MaterialExpressionComponentMask, -900, -400)
    for c, v in (('r', False), ('g', False), ('b', True), ('a', False)):
        b.set_editor_property(c, v)
    for e in (r, g, b):
        MEL.connect_material_expressions(bake, 'RGB', e, '')
    rb = MEL.create_material_expression(m, unreal.MaterialExpressionAdd, -750, -500)
    MEL.connect_material_expressions(r, '', rb, 'A'); MEL.connect_material_expressions(b, '', rb, 'B')
    half = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -750, -400); half.set_editor_property('r', 0.5)
    rbh = _mul(m, rb, '', half, '', -650, -500)
    diff = MEL.create_material_expression(m, unreal.MaterialExpressionSubtract, -550, -500)
    MEL.connect_material_expressions(g, '', diff, 'A'); MEL.connect_material_expressions(rbh, '', diff, 'B')
    gain = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -550, -400)
    gain.set_editor_property('parameter_name', 'GreenGain'); gain.set_editor_property('default_value', 25.0)
    gw = _mul(m, diff, '', gain, '', -450, -500)
    sat = MEL.create_material_expression(m, unreal.MaterialExpressionSaturate, -350, -500)
    MEL.connect_material_expressions(gw, '', sat, '')
    # Each set tinted so its mean becomes the bake's colour.
    gtint = _div(m, bake, 'RGB', gmean, '', -700, 0)
    etint = _div(m, bake, 'RGB', emean, '', -700, 800)
    gcol = _mul(m, gbc, 'RGB', gtint, '', -500, 0)
    ecol = _mul(m, ebc, 'RGB', etint, '', -500, 800)
    col = _lerp(m, ecol, '', gcol, '', sat, -250, 300)
    MEL.connect_material_property(col, '', unreal.MaterialProperty.MP_BASE_COLOR)
    nrm = _lerp(m, en, 'RGB', gn, 'RGB', sat, -250, 500)
    MEL.connect_material_property(nrm, '', unreal.MaterialProperty.MP_NORMAL)
    rough = _lerp(m, eorm, 'G', gorm, 'G', sat, -250, 700)
    MEL.connect_material_property(rough, '', unreal.MaterialProperty.MP_ROUGHNESS)
    ao = _lerp(m, eorm, 'R', gorm, 'R', sat, -250, 900)
    MEL.connect_material_property(ao, '', unreal.MaterialProperty.MP_AMBIENT_OCCLUSION)
    MEL.connect_material_property(bake, 'A', unreal.MaterialProperty.MP_OPACITY_MASK)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


def make_grass_master():
    """Lawns and parkways: the mown-lawn set in world space, at its own colour."""
    path = f'{MASTER_DIR}/M_WebSlice_Grass'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset('M_WebSlice_Grass', MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('two_sided', True)
    gbc, gn, gorm, gmean = _pbr_set(m, 'Grass', 300.0, 0)
    # The scan is a well-watered modern lawn; a July parkway of 1904 reads drier.
    tint = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -900, -200)
    tint.set_editor_property('parameter_name', 'LawnTint'); tint.set_editor_property('default_value', unreal.LinearColor(0.72, 0.70, 0.52, 1))
    col = _mul(m, gbc, 'RGB', tint, '', -500, 0)
    MEL.connect_material_property(col, '', unreal.MaterialProperty.MP_BASE_COLOR)
    MEL.connect_material_property(gn, 'RGB', unreal.MaterialProperty.MP_NORMAL)
    MEL.connect_material_property(gorm, 'G', unreal.MaterialProperty.MP_ROUGHNESS)
    MEL.connect_material_property(gorm, 'R', unreal.MaterialProperty.MP_AMBIENT_OCCLUSION)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


pbr_file = Path(os.environ['SLICE_DIR']) / 'ground_pbr.json'
pbr = json.loads(pbr_file.read_text()) if pbr_file.exists() else None
PBR = {}
if pbr:
    for role, spec in pbr.items():
        d = f"/Game/WebSlice/PBR/{spec['id']}"
        PBR[role] = {'bc': _import_tex(spec['basecolor'], d, 'color'), 'n': _import_tex(spec['normal'], d, 'normal'),
                     'orm': _import_tex(spec['orm'], d, 'mask'), 'span_cm': spec['span_m'] * 100, 'mean': spec['mean_linear']}
ground_master = make_ground_master() if pbr else None
grass_master = make_grass_master() if pbr else None


def set_pbr(mi, prefix, role):
    p = PBR[role]
    MEL.set_material_instance_texture_parameter_value(mi, prefix + 'BaseColor', p['bc'])
    MEL.set_material_instance_texture_parameter_value(mi, prefix + 'Normal', p['n'])
    MEL.set_material_instance_texture_parameter_value(mi, prefix + 'ORM', p['orm'])
    MEL.set_material_instance_scalar_parameter_value(mi, prefix + 'SpanCm', p['span_cm'])
    MEL.set_material_instance_vector_parameter_value(mi, prefix + 'Mean', unreal.LinearColor(*p['mean'], 1.0))


def make_water_master():
    """Open water: the web's colour, near-mirror roughness, so Lumen reflects the sky."""
    path = f'{MASTER_DIR}/M_WebSlice_Water'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset('M_WebSlice_Water', MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('two_sided', True)
    fac = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -600, 0)
    fac.set_editor_property('parameter_name', 'BaseColorFactor'); fac.set_editor_property('default_value', unreal.LinearColor(0.05, 0.12, 0.15, 1))
    MEL.connect_material_property(fac, '', unreal.MaterialProperty.MP_BASE_COLOR)
    r = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -600, 200); r.set_editor_property('r', 0.06)
    MEL.connect_material_property(r, '', unreal.MaterialProperty.MP_ROUGHNESS)
    sp = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -600, 300); sp.set_editor_property('r', 0.5)
    MEL.connect_material_property(sp, '', unreal.MaterialProperty.MP_SPECULAR)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


water_master = make_water_master()


def make_glass_master():
    """Window glass seen from the street: dark, near-mirror, so Lumen reflects sky and
    trees in it as a photograph of a house front shows. The web's transmissive white
    pane reads as a white card through Interchange, which is what this replaces."""
    path = f'{MASTER_DIR}/M_WebSlice_Glass'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset('M_WebSlice_Glass', MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('two_sided', True)
    base = MEL.create_material_expression(m, unreal.MaterialExpressionConstant3Vector, -600, 0)
    base.set_editor_property('constant', unreal.LinearColor(0.012, 0.016, 0.018, 1))
    MEL.connect_material_property(base, '', unreal.MaterialProperty.MP_BASE_COLOR)
    r = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -600, 200); r.set_editor_property('r', 0.03)
    MEL.connect_material_property(r, '', unreal.MaterialProperty.MP_ROUGHNESS)
    sp = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -600, 300); sp.set_editor_property('r', 1.0)
    MEL.connect_material_property(sp, '', unreal.MaterialProperty.MP_SPECULAR)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


glass_master = make_glass_master()


def is_glass(mi):
    n = mi.get_name().lower()
    parent = mi.get_editor_property('parent')
    p = parent.get_name() if parent else ''
    return ('glass' in n and 'glasshouse' not in n and 'house' not in n) or 'Transmission' in p or p == 'M_WebSlice_Glass'


def is_lawn(name):
    n = name.lower()
    return any(w in n for w in ('grass', 'lawn', 'sward', 'turf', 'dooryard_green', 'parkway'))


done = {}
roots = [f'/Game/WebSlice/{year}'] + (['/Game/WebSlice/Masters'] if unreal.EditorAssetLibrary.does_directory_exist('/Game/WebSlice/Masters') else [])
for path in [p for root in roots for p in unreal.EditorAssetLibrary.list_assets(root, recursive=True, include_folder=False)]:
    o = unreal.load_asset(path)
    if isinstance(o, unreal.MaterialInstanceConstant) and ground_master and 'baked_from_above' in o.get_name():
        o.modify()
        MEL.set_material_instance_parent(o, ground_master)
        set_pbr(o, 'Grass', 'grass'); set_pbr(o, 'Earth', 'earth')
        # Before 1850 the town stood on trodden sand with grass in patches: only a
        # clearly green bake turns to grass. Later, lawns and parkways are the norm.
        MEL.set_material_instance_scalar_parameter_value(o, 'GreenGain', 8.0 if int(year) < 1850 else 25.0)
        MEL.update_material_instance(o)
        unreal.EditorAssetLibrary.save_loaded_asset(o, only_if_is_dirty=False)
        done['Ground'] = done.get('Ground', 0) + 1
    elif isinstance(o, unreal.MaterialInstanceConstant) and is_glass(o):
        o.modify()
        MEL.set_material_instance_parent(o, glass_master)
        MEL.update_material_instance(o)
        unreal.EditorAssetLibrary.save_loaded_asset(o, only_if_is_dirty=False)
        done['Glass'] = done.get('Glass', 0) + 1
    elif isinstance(o, unreal.MaterialInstanceConstant) and o.get_name().startswith('water_surface'):
        o.modify()
        MEL.set_material_instance_parent(o, water_master)
        MEL.update_material_instance(o)
        unreal.EditorAssetLibrary.save_loaded_asset(o, only_if_is_dirty=False)
        done['Water'] = done.get('Water', 0) + 1
    elif isinstance(o, unreal.MaterialInstanceConstant) and grass_master and is_lawn(o.get_name()):
        o.modify()
        MEL.set_material_instance_parent(o, grass_master)
        set_pbr(o, 'Grass', 'lawn' if 'lawn' in PBR else 'grass')
        MEL.update_material_instance(o)
        unreal.EditorAssetLibrary.save_loaded_asset(o, only_if_is_dirty=False)
        done['Lawn'] = done.get('Lawn', 0) + 1
    elif isinstance(o, unreal.MaterialInstanceConstant):
        kind = reparent(o)
        done[kind] = done.get(kind, 0) + 1
(Path(os.environ['SLICE_DIR']) / 'unreal_materials.json').write_text(json.dumps(done, indent=2))
unreal.log_warning('CHICAGO_SLICE_MATERIALS ' + json.dumps(done))
