"""Give a year's imported materials surfaces that read the web's vertex colours and tints.

Editor commandlet, started by run_tiles.py in the staging copy after import_tiles.py. It is
a second process because Interchange finishes its own material instances after the first
script returns, and would put its parent back.

Interchange's glTF materials ignore vertex colour, which most of the web town is coloured
by, and know nothing of an instance's own tint, which every tree and plant here has. These
surfaces take the same parameter names and multiply both in, so an imported instance only
changes its parent. materials.py does the same for a slice, without tints; it keeps its
masters outside the year's folder, where a swap would not carry them.

Environment: TILES_JOB. The job's `dress` names the units to go over. Only packages of the
year are saved, by name; the engine's own assets are read and never changed.
"""
import json
import math
import os
import sys
import time
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import slice_rules as rules  # noqa: E402

JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
HOME = f"{JOB['root']}/surfaces"
MEL, lib = unreal.MaterialEditingLibrary, unreal.EditorAssetLibrary
tools = unreal.AssetToolsHelpers.get_asset_tools()
t0 = time.time()
result = {'packages': [], 'dressed': {}, 'errors': []}
WHITE = unreal.load_asset('/InterchangeAssets/gltf/Textures/T_White_srgb')
WHITE_LINEAR = unreal.load_asset('/InterchangeAssets/gltf/Textures/T_White_Linear')
FLAT = unreal.load_asset('/InterchangeAssets/gltf/Textures/T_Generic_N')
# --- What a leaf does with light. One rule for crowns, reeds, grass and seed heads (T-3910).
# These three, and rules.LEAF_THROUGH, are tuned until four views stood near the web's; none is measured from a real leaf.
LEAF_KEEPS = 0.65                    # of its colour, sent back on the side it is lit from: what goes through is not also sent back
LEAF_DEPTH = 0.1                     # how fast the sun is lost with the depth of leaves behind a leaf; 1 is a solid thing's shadow
# Of the day's light round a crown, what is handed from leaf to leaf to its inside. Under a closed sky the web still sends
# its full sun through every blade, about half of all the light on its reeds; the larger share stands for that. By eye and by numbers in 1835.
LEAF_WITHIN = 0.60 if rules.SKIES[JOB.get('sky', 'fair')]['hides_sun'] else 0.10
P, S, B = unreal.MaterialProperty, unreal.MaterialSamplerType, unreal.BlendMode


def make(name, blend, two_sided, water=False, leaves=False, matt=False):
    path = f'{HOME}/{name}'
    if lib.does_asset_exist(path):
        return unreal.load_asset(path)
    m = tools.create_asset(name, HOME, unreal.Material, unreal.MaterialFactoryNew())
    for k, v in (('blend_mode', blend), ('two_sided', two_sided), ('used_with_instanced_static_meshes', True)):
        m.set_editor_property(k, v)

    def node(cls, x, y, **props):
        e = MEL.create_material_expression(m, getattr(unreal, 'MaterialExpression' + cls), x, y)
        for k, v in props.items():
            e.set_editor_property(k, v)
        return e

    def join(a, out, b, pin):
        if not MEL.connect_material_expressions(a, out, b, pin):
            result['errors'].append(f'{name}: {a.get_class().get_name()}.{out} does not join {pin}')

    def times(a, ao, b, bo, x, y):
        e = node('Multiply', x, y)
        join(a, ao, e, 'A')
        join(b, bo, e, 'B')
        return e

    def picture(param, default, sampler, y):
        """A texture parameter under Interchange's <param>_OffsetScale (xy offset, zw scale)."""
        uv = node('TextureCoordinate', -1700, y)
        os_ = node('VectorParameter', -1700, y + 90, parameter_name=param + '_OffsetScale', default_value=unreal.LinearColor(0, 0, 1, 1))
        off = node('ComponentMask', -1450, y + 60, r=True, g=True, b=False, a=False)
        scale = node('ComponentMask', -1450, y + 150, r=False, g=False, b=True, a=True)
        join(os_, 'RGBA', off, '')
        join(os_, 'RGBA', scale, '')
        add = node('Add', -1150, y)
        join(times(uv, '', scale, '', -1300, y), '', add, 'A')
        join(off, '', add, 'B')
        t = node('TextureSampleParameter2D', -950, y, parameter_name=param, texture=default, sampler_type=sampler)
        join(add, '', t, 'UVs')
        return t

    factor = node('VectorParameter', -950, 260, parameter_name='BaseColorFactor', default_value=unreal.LinearColor(1, 1, 1, 1))
    tint = node('PerInstanceCustomData3Vector', -950, -300, data_index=0, const_default_value=unreal.LinearColor(1, 1, 1, 1))
    own = times(node('VertexColor', -950, -180), '', tint, '', -650, -200)
    if water:
        MEL.connect_material_property(factor, '', P.MP_BASE_COLOR)
        MEL.connect_material_property(node('Constant', -600, 200, r=0.06), '', P.MP_ROUGHNESS)
    else:
        base = picture('BaseColorTexture', WHITE, S.SAMPLERTYPE_COLOR, 0)
        colour = times(times(base, 'RGB', factor, '', -650, 0), '', own, '', -400, 0)
        kept = times(colour, '', node('Constant', -400, 100, r=LEAF_KEEPS), '', -200, 50) if leaves else colour
        MEL.connect_material_property(kept, '', P.MP_BASE_COLOR)
        if leaves:   # sun comes through a leaf, yellower than it went in, as in materials.py
            m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
            # rules.passed_through: the leaf's tint where the colour is green, a petal's own elsewhere
            red, grn, blu = (node('ComponentMask', -900, 1900 + 80 * i, **{c: c == k for c in 'rgba'}) for i, k in enumerate('rgb'))
            for n in (red, grn, blu):
                join(colour, '', n, '')
            most, floor, over, less, much, green = (node(c, -700 + 110 * i, 1950) for i, c in enumerate(('Max', 'Max', 'Divide', 'Subtract', 'Multiply', 'Saturate')))
            join(red, '', most, 'A')
            join(blu, '', most, 'B')
            join(most, '', floor, 'A')
            join(node('Constant', -700, 2100, r=1e-4), '', floor, 'B')
            join(grn, '', over, 'A')
            join(floor, '', over, 'B')
            join(over, '', less, 'A')
            join(node('Constant', -450, 2100, r=1.0), '', less, 'B')
            join(less, '', much, 'A')
            join(node('Constant', -300, 2100, r=rules.GREEN_FROM), '', much, 'B')
            join(much, '', green, '')
            through = node('LinearInterpolate', 0, 1950)
            join(node('Constant3Vector', -150, 2150, constant=unreal.LinearColor(*rules.PETAL_THROUGH, 1)), '', through, 'A')
            join(node('Constant3Vector', -150, 2250, constant=unreal.LinearColor(*rules.LEAF_THROUGH, 1)), '', through, 'B')
            join(green, '', through, 'Alpha')
            passed = times(colour, '', through, '', -150, 250)
            MEL.connect_material_property(passed, '', P.MP_SUBSURFACE_COLOR)
            MEL.connect_material_property(node('ScalarParameter', -150, 420, parameter_name='LeafDepth', default_value=LEAF_DEPTH), '', P.MP_OPACITY)
            # Daylight handed on from leaf to leaf. Lumen follows it to the first leaf only and leaves the inside of a crown black.
            up = node('Add', -650, 1500)
            join(node('PixelNormalWS', -850, 1450), '', up, 'A')
            join(node('Constant3Vector', -850, 1550, constant=unreal.LinearColor(0, 0, 1, 1)), '', up, 'B')
            sky = node('SkyLightEnvMapSample', -450, 1500)
            join(up, '', sky, 'Direction')
            join(node('Constant', -650, 1620, r=1.0), '', sky, 'Roughness')
            sun = times(node('AtmosphericLightColor', -650, 1700), '', node('Constant', -650, 1800, r=1 / (4 * math.pi)), '', -450, 1700)   # lux from one side, as the mean over all sides
            day = node('Add', -300, 1600)
            join(sky, '', day, 'A')
            join(sun, '', day, 'B')
            share = node('ScalarParameter', -300, 1750, parameter_name='LeafWithin', default_value=LEAF_WITHIN)
            within = times(times(day, '', share, '', -150, 1600), '', passed, '', -50, 1450)
        if blend != B.BLEND_OPAQUE:
            MEL.connect_material_property(times(base, 'A', factor, 'A', -400, 200), '', P.MP_OPACITY_MASK if blend == B.BLEND_MASKED else P.MP_OPACITY)
        mr = picture('MetallicRoughnessTexture', WHITE_LINEAR, S.SAMPLERTYPE_LINEAR_COLOR, 500)
        for param, out, prop, default, y in (('RoughnessFactor', 'G', P.MP_ROUGHNESS, 1.0, 500), ('MetallicFactor', 'B', P.MP_METALLIC, 0.0, 700)):
            k = node('ScalarParameter', -700, y + 80, parameter_name=param, default_value=default)
            MEL.connect_material_property(times(mr, out, k, '', -400, y), '', prop)
        MEL.connect_material_property(picture('NormalTexture', FLAT, S.SAMPLERTYPE_NORMAL, 950), 'RGB', P.MP_NORMAL)
        if matt:
            MEL.connect_material_property(node('Constant', -400, 850, r=0.0), '', P.MP_SPECULAR)
        glow = node('VectorParameter', -950, 1300, parameter_name='EmissiveFactor', default_value=unreal.LinearColor(0, 0, 0, 1))
        if leaves:
            total = node('Add', 100, 1350)
            join(glow, '', total, 'A')
            join(within, '', total, 'B')
            glow = total
        MEL.connect_material_property(glow, '', P.MP_EMISSIVE_COLOR)
    MEL.recompile_material(m)
    return m


KINDS = {(k, ds): make(f"M_Year_{k}{'_DS' if ds else ''}", b, ds, matt=k == 'Matt')
         for k, b in (('Opaque', B.BLEND_OPAQUE), ('Matt', B.BLEND_OPAQUE), ('Mask', B.BLEND_MASKED), ('Blend', B.BLEND_TRANSLUCENT)) for ds in (False, True)}
KINDS['Water', True] = make('M_Year_Water', B.BLEND_OPAQUE, True, water=True)
KINDS['Leaves', True] = make('M_Year_Leaves', B.BLEND_MASKED, True, leaves=True)
MINE = {m.get_path_name() for m in KINDS.values()}


def save(objects):
    packages = {o.get_package().get_name(): o.get_package() for o in objects}
    if packages and not unreal.EditorLoadingAndSavingUtils.save_packages(list(packages.values()), False):
        result['errors'].append(f'could not save {len(packages)} packages')
    return sorted(packages)


result['packages'] = save(list(KINDS.values()))
for unit in JOB['dress']:
    kind, name = unit.split('/', 1)
    done = []
    for path in lib.list_assets(f"{JOB['root']}/{kind}/{name.replace('-', 'm')}", recursive=True, include_folder=False):
        data = lib.find_asset_data(path)
        if str(data.asset_class_path.asset_name) != 'MaterialInstanceConstant':
            continue
        mi = data.get_asset()
        parent = mi.get_editor_property('parent')
        if parent is None:
            result['errors'].append(f'{path} has no parent')
            continue
        if parent.get_path_name() in MINE:
            continue
        kind_two = rules.year_surface(name, parent.get_name())
        look = KINDS[kind_two]
        MEL.set_material_instance_parent(mi, look)
        # Said on the instance too: one that does not override it showed leaf cards edge-on only.
        over = mi.get_editor_property('base_property_overrides')
        over.set_editor_property('override_two_sided', True)
        over.set_editor_property('two_sided', kind_two[1])
        mi.set_editor_property('base_property_overrides', over)
        MEL.update_material_instance(mi)
        done.append(mi)
        result['dressed'][look.get_name()] = result['dressed'].get(look.get_name(), 0) + 1
    save(done)
result['seconds'] = round(time.time() - t0, 1)
out = Path(JOB['surfaces_result'])
out.with_suffix('.tmp').write_text(json.dumps(result, indent=1))
out.with_suffix('.tmp').replace(out)
unreal.log(f"CHICAGO_TILES surfaces: {result['dressed']}")
