"""Re-parent a slice's imported glTF material instances onto this renderer's own masters.

Editor commandlet, run after import_web_slice.py (a separate pass: Interchange
finishes its own material instances after the import script returns, and would
put its parent back):

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment: SLICE_DIR (its export.json names the year; ground_pbr.json and
surface_pbr.json, written by run_slice.py, name the committed texture sets).

Which surface a material name is lives in slice_rules.py. check_materials.py runs this
whole file against a stand-in library that checks every class, property and pin name
without making a material, so a graph mistake shows before a Metal compiler is needed.
"""
import json
import os
import sys
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import slice_rules as rules  # noqa: E402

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


def _import_tex(src, dest_dir, kind):
    """Import one committed PBR map once; kind 'color' | 'normal' | 'normal_gl' | 'mask'."""
    name = Path(src).stem
    path = f'{dest_dir}/{name}'
    if not unreal.EditorAssetLibrary.does_asset_exist(path):
        t = unreal.AssetImportTask()
        t.filename = src; t.destination_path = dest_dir; t.automated = True; t.save = True; t.replace_existing = True
        tools.import_asset_tasks([t])
    tex = unreal.load_asset(path)
    if kind in ('normal', 'normal_gl'):
        tex.set_editor_property('flip_green_channel', kind == 'normal_gl')   # ours are OpenGL, Unreal reads DirectX
        tex.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_NORMALMAP)
        tex.set_editor_property('srgb', False)
    elif kind == 'mask':   # sampled as LinearColor, matching the default T_White_Linear
        tex.set_editor_property('srgb', False)
    unreal.EditorAssetLibrary.save_loaded_asset(tex, only_if_is_dirty=False)
    return tex


def _tex(m, name, default, sampler, uv, x, y):
    t = MEL.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, x, y)
    t.set_editor_property('parameter_name', name)
    t.set_editor_property('texture', default)
    t.set_editor_property('sampler_type', sampler)
    MEL.connect_material_expressions(uv, '', t, 'UVs')
    return t


def _uv(m, prefix, y, second=False):
    """TexCoord * scale + offset from Interchange's <prefix>_OffsetScale (x, y offset; z, w scale);
    `second` also reads <prefix>_TexCoord, 1 for the mesh's second UV set."""
    tc = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1600, y)
    if second:
        tc = _node(m, unreal.MaterialExpressionLinearInterpolate, -1700, y,
                   [('A', _node(m, unreal.MaterialExpressionTextureCoordinate, -1900, y)),
                    ('B', _node(m, unreal.MaterialExpressionTextureCoordinate, -1900, y + 100, coordinate_index=1)),
                    ('Alpha', _scalar(m, prefix + '_TexCoord', 0.0, -1900, y + 200))])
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


def _node(m, cls, x, y, inputs=(), **props):
    """One expression with its properties set and its pins wired: inputs = (pin, from[, output])."""
    e = MEL.create_material_expression(m, cls, x, y)
    for k, v in props.items():
        e.set_editor_property(k, v)
    for pin, source, *output in inputs:
        MEL.connect_material_expressions(source, output[0] if output else '', e, pin)
    return e


def _scalar(m, name, default, x, y):
    return _node(m, unreal.MaterialExpressionScalarParameter, x, y, parameter_name=name, default_value=default)


def _vector(m, name, default, x, y):
    return _node(m, unreal.MaterialExpressionVectorParameter, x, y, parameter_name=name,
                 default_value=unreal.LinearColor(*default))


def _const3(m, value, x, y):
    return _node(m, unreal.MaterialExpressionConstant3Vector, x, y, constant=unreal.LinearColor(*value, 1))


def _detail(m, y=2000):
    """One committed PBR set laid by the face's own frame, as wall-relief.js lays the web's.

    Along the course t = up x n, up the face b = n x t, uv = (p.t, -p.b) / span: courses run
    level on every wall and up every roof slope whatever the building's bearing, and no
    mesh needs UVs. `DetailPlanar` 1 lays it flat instead (streets). Returns the colour
    ratio (mean 1), the bump in the surface's tangent space, and the set's roughness and
    shade as ratios.
    """
    E = unreal
    n = _node(m, E.MaterialExpressionVertexNormalWS, -3000, y)
    up = _const3(m, (0, 0, 1), -3000, y + 100)
    east = _const3(m, (1, 0, 0), -3000, y + 200)
    level = _node(m, E.MaterialExpressionCrossProduct, -2800, y, [('A', up), ('B', n)])
    # A level face has no course direction of its own: a hair of east decides it.
    nudge = _node(m, E.MaterialExpressionMultiply, -2800, y + 100, [('A', east)], const_b=0.001)
    level = _node(m, E.MaterialExpressionAdd, -2650, y, [('A', level), ('B', nudge)])
    planar = _scalar(m, 'DetailPlanar', 0.0, -2800, y + 250)
    t = _node(m, E.MaterialExpressionLinearInterpolate, -2500, y, [('A', level), ('B', east), ('Alpha', planar)])
    t = _node(m, E.MaterialExpressionNormalize, -2350, y, [('', t)])
    b = _node(m, E.MaterialExpressionCrossProduct, -2200, y + 100, [('A', n), ('B', t)])
    wp = _node(m, E.MaterialExpressionWorldPosition, -2800, y + 400)
    wp = _node(m, E.MaterialExpressionTruncateLWC, -2650, y + 400, [('', wp)])
    u = _node(m, E.MaterialExpressionDotProduct, -2050, y, [('A', wp), ('B', t)])
    v = _node(m, E.MaterialExpressionDotProduct, -2050, y + 100, [('A', wp), ('B', b)])
    v = _node(m, E.MaterialExpressionMultiply, -1900, y + 100, [('A', v)], const_b=-1.0)
    uv = _node(m, E.MaterialExpressionAppendVector, -1750, y, [('A', u), ('B', v)])
    span = _node(m, E.MaterialExpressionAppendVector, -1750, y + 200,
                 [('A', _scalar(m, 'DetailSpanUCm', 100.0, -1950, y + 200)), ('B', _scalar(m, 'DetailSpanVCm', 100.0, -1950, y + 300))])
    uv = _div(m, uv, '', span, '', -1600, y)
    bc = _tex(m, 'DetailBaseColor', WHITE, E.MaterialSamplerType.SAMPLERTYPE_COLOR, uv, -1400, y)
    nm = _tex(m, 'DetailNormal', FLAT_N, E.MaterialSamplerType.SAMPLERTYPE_NORMAL, uv, -1400, y + 250)
    orm = _tex(m, 'DetailORM', WHITE_LIN, E.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR, uv, -1400, y + 500)
    strength = _scalar(m, 'DetailStrength', 0.0, -1200, y + 750)
    one = _node(m, E.MaterialExpressionConstant, -1200, y + 850, r=1.0)
    lum = _const3(m, (0.2126, 0.7152, 0.0722), -1400, y - 150)

    def ratio(source, output, mean, yy, ceiling=2.2):
        """1 + strength * (value / its mean - 1), held under a ceiling (a mortar joint is far above a brick's mean)."""
        r = _node(m, E.MaterialExpressionDivide, -1050, yy, [('A', source, output), ('B', mean)])
        r = _node(m, E.MaterialExpressionMin, -950, yy, [('A', r)], const_b=ceiling)
        return _node(m, E.MaterialExpressionLinearInterpolate, -800, yy, [('A', one), ('B', r), ('Alpha', strength)])

    grey = _node(m, E.MaterialExpressionDotProduct, -1200, y, [('A', bc, 'RGB'), ('B', lum)])
    colour = ratio(grey, '', _scalar(m, 'DetailMeanLuminance', 1.0, -1200, y + 100), y)
    rough = ratio(orm, 'G', _scalar(m, 'DetailMeanRoughness', 1.0, -1200, y + 600), y + 500, 1.6)
    shade = _node(m, E.MaterialExpressionLinearInterpolate, -800, y + 650, [('A', one), ('B', orm, 'R'), ('Alpha', strength)])
    # The bump as a world vector (green runs down the face in this convention), then into
    # the surface's own tangent space, where the base normal map already is.
    bump = _node(m, E.MaterialExpressionSubtract, -1000, y + 250,
                 [('A', _node(m, E.MaterialExpressionMultiply, -1100, y + 250, [('A', nm, 'R'), ('B', t)])),
                  ('B', _node(m, E.MaterialExpressionMultiply, -1100, y + 350, [('A', nm, 'G'), ('B', b)]))])
    bump = _node(m, E.MaterialExpressionMultiply, -850, y + 250, [('A', bump), ('B', _scalar(m, 'DetailNormalScale', 0.0, -1000, y + 400))])
    bump = _node(m, E.MaterialExpressionTransform, -700, y + 250, [('', bump)],
                 transform_source_type=E.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD,
                 transform_type=E.MaterialVectorCoordTransform.TRANSFORM_TANGENT)
    # Slow light and dark over the ground plan, from the same set far enlarged and blurred
    # by mips: two sizes that never line up.
    xy = _node(m, E.MaterialExpressionComponentMask, -2500, y + 1100, [('', wp)], r=True, g=True, b=False, a=False)
    macro = []
    for k, cm in enumerate((1900.0, 4700.0)):
        muv = _node(m, E.MaterialExpressionDivide, -2300, y + 1100 + 200 * k, [('A', xy)], const_b=cm)
        mt = _tex(m, 'DetailBaseColor', WHITE, E.MaterialSamplerType.SAMPLERTYPE_COLOR, muv, -2100, y + 1100 + 200 * k)
        mt.set_editor_property('mip_value_mode', E.TextureMipValueMode.TMVM_MIP_BIAS)
        mt.set_editor_property('const_mip_value', 4)
        macro.append(_node(m, E.MaterialExpressionDotProduct, -1850, y + 1100 + 200 * k, [('A', mt, 'RGB'), ('B', lum)]))
    slow = _node(m, E.MaterialExpressionAdd, -1650, y + 1100, [('A', macro[0]), ('B', macro[1])])
    slow = _node(m, E.MaterialExpressionMultiply, -1500, y + 1100, [('A', slow)], const_b=0.5)
    slow = _node(m, E.MaterialExpressionDivide, -1350, y + 1100, [('A', slow), ('B', _scalar(m, 'MacroMeanLuminance', 1.0, -1500, y + 1250))])
    slow = _node(m, E.MaterialExpressionLinearInterpolate, -1200, y + 1100,
                 [('A', one), ('B', slow), ('Alpha', _scalar(m, 'MacroStrength', 0.0, -1350, y + 1250))])
    colour = _node(m, E.MaterialExpressionMultiply, -650, y, [('A', colour), ('B', slow)])
    return colour, bump, rough, shade


def make_master(name, blend, two_sided, shading=None, detail=False):
    """The masters that stand in for Interchange's glTF ones: the same parameter names, plus
    what those drop or the slice needs (vertex colour, the exact normal scale, the baked
    occlusion on its own UV set, Nanite)."""
    path = f'{MASTER_DIR}/{name}'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    P = unreal.MaterialProperty
    m = tools.create_asset(name, MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    # The figures are skeletal meshes with face morphs: without these usages a game
    # build draws them with the default grey material.
    m.set_editor_property('used_with_skeletal_mesh', True)
    m.set_editor_property('used_with_morph_targets', True)
    # Nanite asks the same of every slot. In -game the engine does not set the flag by
    # itself: it logs "missing usage flag Nanite" and draws the mesh's coarse fallback,
    # which is what the bare elms and torn Glessner reveals of November were.
    if blend != unreal.BlendMode.BLEND_TRANSLUCENT:
        m.set_editor_property('used_with_nanite', True)
    m.set_editor_property('blend_mode', blend)
    m.set_editor_property('two_sided', two_sided)
    if blend == unreal.BlendMode.BLEND_MASKED:
        m.set_editor_property('opacity_mask_clip_value', 0.35)
    extra = _detail(m) if detail else None
    vc = _node(m, unreal.MaterialExpressionVertexColor, -700, -300)
    base = _tex(m, 'BaseColorTexture', WHITE, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, _uv(m, 'BaseColorTexture', 0), -900, 0)
    fac = _vector(m, 'BaseColorFactor', (1, 1, 1, 1), -900, 250)
    col = _mul(m, _mul(m, base, 'RGB', fac, '', -500, 0), '', vc, '', -300, 0)
    if extra:
        col = _mul(m, col, '', extra[0], '', -150, 0)
    MEL.connect_material_property(col, '', P.MP_BASE_COLOR)
    if blend != unreal.BlendMode.BLEND_OPAQUE:
        a = _mul(m, base, 'A', fac, 'A', -300, 200)
        MEL.connect_material_property(a, '', P.MP_OPACITY_MASK if blend == unreal.BlendMode.BLEND_MASKED else P.MP_OPACITY)
    mr = _tex(m, 'MetallicRoughnessTexture', WHITE_LIN, unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR,
              _uv(m, 'MetallicRoughnessTexture', 500), -900, 500)
    r = _mul(m, mr, 'G', _scalar(m, 'RoughnessFactor', 1.0, -900, 700), '', -500, 500)
    if extra:
        r = _mul(m, r, '', extra[2], '', -300, 500)
    MEL.connect_material_property(r, '', P.MP_ROUGHNESS)
    mt = _mul(m, mr, 'B', _scalar(m, 'MetallicFactor', 0.0, -900, 800), '', -500, 650)
    MEL.connect_material_property(mt, '', P.MP_METALLIC)
    # glTF's normal scale: 0 is a flat face, 1 the map as it is.
    nt = _tex(m, 'NormalTexture', FLAT_N, unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, _uv(m, 'NormalTexture', 900), -900, 900)
    nrm = _node(m, unreal.MaterialExpressionLinearInterpolate, -500, 900,
                [('A', _const3(m, (0, 0, 1), -700, 900)), ('B', nt, 'RGB'), ('Alpha', _scalar(m, 'NormalScale', 1.0, -700, 1000))])
    if extra:
        nrm = _node(m, unreal.MaterialExpressionAdd, -350, 900, [('A', nrm), ('B', extra[1])])
    MEL.connect_material_property(nrm, '', P.MP_NORMAL)
    # Baked occlusion, on the second UV set where the glTF says so (the Glessner granite).
    ao = _tex(m, 'OcclusionTexture', WHITE_LIN, unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR,
              _uv(m, 'OcclusionTexture', 1400, second=True), -900, 1400)
    ao = _node(m, unreal.MaterialExpressionLinearInterpolate, -500, 1400,
               [('A', _node(m, unreal.MaterialExpressionConstant, -700, 1400, r=1.0)), ('B', ao, 'R'),
                ('Alpha', _scalar(m, 'OcclusionStrength', 1.0, -700, 1500))])
    if extra:
        ao = _mul(m, ao, '', extra[3], '', -350, 1400)
    MEL.connect_material_property(ao, '', P.MP_AMBIENT_OCCLUSION)
    MEL.connect_material_property(_vector(m, 'EmissiveFactor', (0, 0, 0, 1), -900, 1200), '', P.MP_EMISSIVE_COLOR)
    if shading == 'skin':
        # Light scatters under skin: Unreal's subsurface profile (its default skin
        # profile), so faces and hands are not lit like painted plaster.
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_SUBSURFACE_PROFILE)
    elif shading == 'leaves':
        # Sun comes through a leaf, yellower than it went in. Lit like card, the elms'
        # crowns were nearly black from below; this keeps their shade deep and the crown green.
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
        through = _mul(m, col, '', _vector(m, 'LeafThrough', (0.62, 0.70, 0.26, 1), -500, 250), '', -150, 250)
        MEL.connect_material_property(through, '', P.MP_SUBSURFACE_COLOR)
    MEL.recompile_material(m)
    unreal.EditorAssetLibrary.save_loaded_asset(m)
    return m


MASTERS = {}
for blend_key, blend in (('Opaque', unreal.BlendMode.BLEND_OPAQUE), ('Mask', unreal.BlendMode.BLEND_MASKED),
                         ('Blend', unreal.BlendMode.BLEND_TRANSLUCENT)):
    for ds in (False, True):
        MASTERS[(blend_key, ds)] = make_master(f'M_WebSlice_{blend_key}{"_DS" if ds else ""}', blend, ds)
MASTERS[('skin', True)] = make_master('M_WebSlice_Skin', unreal.BlendMode.BLEND_OPAQUE, True, 'skin')
MASTERS[('leaves', True)] = make_master('M_WebSlice_Leaves', unreal.BlendMode.BLEND_MASKED, True, 'leaves')
for ds in (False, True):
    MASTERS[('detail', ds)] = make_master(f'M_WebSlice_Detail{"_DS" if ds else ""}', unreal.BlendMode.BLEND_OPAQUE, ds, detail=True)


def figure_kind(name):
    """The portable humans' skin materials, by name."""
    n = name.lower()
    if n.startswith('skin') or '_skin' in n:
        return 'skin'
    return None


def has_colour_map(mi):
    t = MEL.get_material_instance_texture_parameter_value(mi, 'BaseColorTexture')
    return bool(t) and not t.get_name().startswith('T_White')


def set_detail(mi, surface, planar):
    s, d = SURFACES[surface], rules.DETAIL[surface]
    c = MEL.get_material_instance_vector_parameter_value(mi, 'BaseColorFactor')
    share = 1.0 if planar else rules.pale_share((c.r, c.g, c.b))      # planar: the streets, which have their own sheets
    for param, key in (('DetailBaseColor', 'bc'), ('DetailNormal', 'n'), ('DetailORM', 'orm')):
        MEL.set_material_instance_texture_parameter_value(mi, param, s[key])
    for param, value in (('DetailPlanar', 1.0 if planar else 0.0),
                         ('DetailSpanUCm', s['span_cm'][0] * d['scale']), ('DetailSpanVCm', s['span_cm'][1] * d['scale']),
                         ('DetailStrength', d['strength'] * share), ('DetailNormalScale', d['normal']),
                         ('DetailMeanLuminance', s['mean_luminance']), ('DetailMeanRoughness', s['mean_roughness']),
                         ('MacroMeanLuminance', s['mean_luminance']), ('MacroStrength', rules.MACRO.get(surface, 0.0) if planar else 0.0)):
        MEL.set_material_instance_scalar_parameter_value(mi, param, value)


def source_parent(mi):
    """The Interchange parent this instance was imported with. It says the glTF's blend and
    sidedness, and it is gone after the first pass, so the first pass writes it down: the
    building masters stay in the project between runs."""
    kept = unreal.EditorAssetLibrary.get_metadata_tag(mi, 'SliceParent')
    if kept:
        return kept
    parent = mi.get_editor_property('parent')
    name = parent.get_name() if parent else ''
    if name.startswith('MI_'):
        unreal.EditorAssetLibrary.set_metadata_tag(mi, 'SliceParent', name)
    return name


def reparent(mi):
    """MI_Default_<Opaque|Mask|Blend>[_DS] -> the matching master, by blend, name and map."""
    pname = source_parent(mi)
    name = mi.get_name()
    ds = pname.endswith('_DS')
    kind = 'Mask' if '_Mask' in pname else 'Blend' if '_Blend' in pname else 'Opaque'
    key, surface, planar = (kind, ds), None, False
    if kind == 'Opaque' and figure_kind(name):
        key = (figure_kind(name), True)
    elif kind == 'Mask' and rules.is_leaf(name):
        key = ('leaves', True)
    elif kind == 'Opaque':
        surface = rules.street_surface(name)
        planar = surface is not None and 'face' not in name   # a curb's face stands up
        surface = surface or rules.flat_surface(name, has_colour_map(mi))
        if surface in SURFACES:
            key = ('detail', ds)
    cutoff = MEL.get_material_instance_scalar_parameter_value(mi, 'AlphaCutoff') if kind == 'Mask' else 0
    mi.modify()
    MEL.set_material_instance_parent(mi, MASTERS[key])
    if key[0] == 'detail':
        set_detail(mi, surface, planar)
    # Say two-sidedness on the instance too: leaf cards seen from below are back faces,
    # and an instance that does not override it showed the elms' crowns only edge-on.
    over = mi.get_editor_property('base_property_overrides')
    over.set_editor_property('override_two_sided', True)
    over.set_editor_property('two_sided', key[1])
    if 0 < cutoff < 1:      # the glTF's own cut line for a leaf card, not one number for all
        over.set_editor_property('override_opacity_mask_clip_value', True)
        over.set_editor_property('opacity_mask_clip_value', cutoff)
    mi.set_editor_property('base_property_overrides', over)
    MEL.update_material_instance(mi)
    unreal.EditorAssetLibrary.save_loaded_asset(mi, only_if_is_dirty=False)
    return key[0] if key[0] != 'detail' else 'detail:' + surface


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


def make_ground_master():
    """The web's baked ground colour, carried by real surfaces: photo-scanned CC0 grass
    and earth sets (assets/textures/cc0_ambientcg) laid in world space and tinted so their mean is the bake's colour.
    Where the bake is green the grass set shows, where it is bare the earth set; the
    bake keeps the colour at a few metres and the sets give grain, relief and roughness."""
    path = f'{MASTER_DIR}/M_WebSlice_Ground'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset('M_WebSlice_Ground', MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('used_with_nanite', True)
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
    """Lawns and parkways: the mown-lawn set in world space, its mean brought to the colour
    of our own 1904 grass plat (prairie_1904_pbr/parkway/grass_plat)."""
    path = f'{MASTER_DIR}/M_WebSlice_Grass'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset('M_WebSlice_Grass', MASTER_DIR, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('used_with_nanite', True)
    m.set_editor_property('two_sided', True)
    gbc, gn, gorm, gmean = _pbr_set(m, 'Grass', 300.0, 0)
    # The scan is a well-watered modern lawn, half again as green as the plat the web lays.
    lawn = _vector(m, 'LawnColor', (0.080, 0.122, 0.036, 1), -900, -200)
    col = _mul(m, _div(m, gbc, 'RGB', gmean, '', -700, 0), '', lawn, '', -500, 0)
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
surface_file = Path(os.environ['SLICE_DIR']) / 'surface_pbr.json'
SURFACES = {}
for surface, spec in (json.loads(surface_file.read_text()) if surface_file.exists() else {}).items():
    d = f"/Game/WebSlice/PBR/{spec['id']}"
    SURFACES[surface] = {'bc': _import_tex(spec['basecolor'], d, 'color'), 'n': _import_tex(spec['normal'], d, spec['normal_kind']),
                         'orm': _import_tex(spec['orm'], d, 'mask'), 'span_cm': [v * 100 for v in spec['span_m']],
                         'mean_luminance': spec['mean_luminance'], 'mean_roughness': spec['mean_roughness']}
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
    m.set_editor_property('used_with_nanite', True)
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
    m.set_editor_property('used_with_nanite', True)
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
    return rules.is_glass_name(mi.get_name()) or 'Transmission' in source_parent(mi)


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
    elif isinstance(o, unreal.MaterialInstanceConstant) and grass_master and rules.is_lawn(o.get_name()):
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
