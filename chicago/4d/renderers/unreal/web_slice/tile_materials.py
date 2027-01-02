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
import ground_grain  # noqa: E402
import web_relief  # noqa: E402
import web_fronts  # noqa: E402
import web_paving  # noqa: E402
import web_south  # noqa: E402
import web_photos  # noqa: E402
import web_fair93  # noqa: E402
import web_leaves  # noqa: E402
import web_water  # noqa: E402
import web_basin  # noqa: E402
import tile_fair33  # noqa: E402
import web_fair33  # noqa: E402
import web_patches  # noqa: E402
import tile_patches  # noqa: E402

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
# That was before leaf pictures kept their colour where they are cut (texture_positions.js, colourUnderCut): far leaves were 12 to 17% darker then, so all four are to be judged anew.
LEAF_KEEPS = 0.65                    # of its colour, sent back on the side it is lit from: what goes through is not also sent back
LEAF_DEPTH = 0.1                     # how fast the sun is lost with the depth of leaves behind a leaf; 1 is a solid thing's shadow
# Of the day's light round a crown, what is handed from leaf to leaf to its inside. Under a closed sky the web still sends
# its full sun through every blade, about half of all the light on its reeds; the larger share stands for that. By eye and by numbers in 1835.
LEAF_WITHIN = 0.60 if rules.SKIES[JOB.get('sky', 'fair')]['hides_sun'] else 0.10      # reeds, grass and seed heads
LEAF_LIGHTNESS = sum(w * c for w, c in zip((0.2126, 0.7152, 0.0722), rules.LEAF_THROUGH))
# A near tree on one sheet gets the web's own share of the sky for a leaf (web_leaves.sky_share), under every sky. With the 0.06 it once had the
# shaded side of a crown stood black at the web's exposure. A grown tree's crown has the web's whole sum instead, leaf by leaf (web_leaves.crown).
CROWN_WITHIN = web_leaves.sky_share(LEAF_LIGHTNESS)
# A baked ground whose green is this much of its red is taken for grass: nothing at the first, all at the second. Set by eye.
GREEN_GROUND = (0.92, 1.06)
DITHER = '/Engine/Functions/Engine_MaterialFunctions02/Utility/DitherTemporalAA'
P, S, B = unreal.MaterialProperty, unreal.MaterialSamplerType, unreal.BlendMode


def grained(tiles, node, join, custom, colour, share=None):
    """The ground's colour under the web's grit, or its blades where the ground is green, and its relief in the world's frame (ground_grain.py)."""
    here, plain = node('WorldPosition', -1700, 4000), node('TruncateLWC', -1500, 4000)
    join(here, '', plain, '')
    seen = {}
    for i, (k, t) in enumerate((k, tiles[k]) for k in ('grass', 'grit')):
        # The top row of the web's picture lies north, and Unreal's y runs south.
        at = custom(f"return P.xy / {100 * t['metres']};", -1300, 4000 + 200 * i, 'CMOT_FLOAT2', P=(plain, ''))
        e = node('TextureSample', -1100, 4000 + 200 * i, texture=t['asset'], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR)
        join(at, '', e, 'UVs')
        seen[k.capitalize()] = (e, 'RGB')
    green = custom(f'return smoothstep({GREEN_GROUND[0]}, {GREEN_GROUND[1]}, C.g / max(C.r, 0.0001));', -900, 4000, 'CMOT_FLOAT1', C=(colour, ''))
    g, b = tiles['grit'], tiles['grass']
    town, slope = '', ''
    if turf := tiles.get('turf'):      # the web's town: its turf stands in for the prairie's blades (ground_grain.py)
        two = 'CMOT_FLOAT2'
        say = {k: ', '.join(f'{v:.6f}' for v in turf[k]) for k in ('dark', 'light')}
        on = custom(f"float4 Box = float4({', '.join(str(v) for v in turf['mask']['box'])});\n" + ground_grain.TURF_MASK_AT, -1300, 4600, two, P=(plain, ''))
        at = custom(f"float Metres = {turf['metres']};\n" + ground_grain.TURF_AT, -1300, 4800, two, P=(plain, ''))
        mask = node('TextureSample', -1100, 4600, texture=turf['mask']['asset'], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR, mip_value_mode=unreal.TextureMipValueMode.TMVM_MIP_LEVEL, const_mip_value=0)
        tile = node('TextureSample', -1100, 4800, texture=turf['asset'], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR)
        join(on, '', mask, 'UVs')
        join(at, '', tile, 'UVs')
        here_ = custom(ground_grain.TURF_HERE, -900, 4600, 'CMOT_FLOAT1', P=(plain, ''), At=(on, ''), M=(mask, 'R'))
        blade = custom(f"float Mean = {turf['mean']}; float3 Dark = float3({say['dark']}), Light = float3({say['light']});\n" + ground_grain.TURF_SHOWN, -900, 4800, 'CMOT_FLOAT3',
                       P=(plain, ''), T=(tile, 'RGB'))
        seen.update(Turf=(tile, 'RGB'), Town=(here_, ''))
        town, slope = 'K = lerp(K, Blade, Town * Green);\n', 'XY = lerp(XY, Turf.gb * 2 - 1, Town * Green);\n'
    last = 'return C * K;'
    if far := tiles.get('far'):      # the web's far prairie, which comes over the ground with the distance (ground_grain.py)
        two, three = 'CMOT_FLOAT2', lambda v: f"float3({', '.join(f'{x:.6f}' for x in v)})"
        near = node('WorldPosition', -1700, 5000, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
        p, read = far['patches'], {}
        for i, (k, code, asset, more) in enumerate((('Map', f"float4 Box = float4({', '.join(str(v) for v in far['box'])});\n" + ground_grain.FAR_AT, far['asset'], dict(mip_value_mode=unreal.TextureMipValueMode.TMVM_MIP_LEVEL, const_mip_value=0)),
                                                    ('Blades', f"float Metres = {far['grain_m']};\n" + ground_grain.FAR_BLADES_AT, b['asset'], {}),
                                                    ('Patch', f"float Metres = {p['metres']};\n" + ground_grain.FAR_PATCH_AT, p['asset'], {}), ('Fine', f"float Metres = {p['metres']};\n" + ground_grain.FAR_FINE_AT, p['asset'], {}))):
            e = node('TextureSample', -1100, 5000 + 200 * i, texture=asset, sampler_type=S.SAMPLERTYPE_LINEAR_COLOR, **more)
            join(custom(code, -1300, 5000 + 200 * i, two, P=(plain, '')), '', e, 'UVs')
            read[k] = (e, 'RGBA')
        seen.update(Far=(custom(f"float Start = {far['start_m']}, Full = {far['full_m']};\n" + ground_grain.FAR_HERE, -900, 5000, 'CMOT_FLOAT1', Share=(share, 'R'), Near=(near, '')), ''),
                    Away=(custom(f"float Mean = {b['mean']}, Streak = {far['streak']}, Most = {p['gain']}; float4 Mid = float4({', '.join(str(v) for v in p['mean'])}); float3 Gain = {three(far['gain'])}, Own = {three(far['tint'])};\n" + ground_grain.FAR_SHOWN,
                                 -900, 5200, 'CMOT_FLOAT3', Near=(near, ''), **read), ''))
        last = 'return lerp(C * K, Away, Far);'
    shown = custom(f"float3 K = lerp(lerp(1, Grit.r / {g['mean']}, {g['tone']}), lerp(1, Grass.r / {b['mean']}, {b['tone']}), Green);\n{town}{last}", -700, 4000, 'CMOT_FLOAT3',
                   C=(colour, ''), Green=(green, ''), **seen, **({'Blade': (blade, '')} if turf else {}))
    lie = custom(f"float2 XY = lerp((Grit.gb * 2 - 1) * {g['relief']}, (Grass.gb * 2 - 1) * {b['relief']}, Green);\n{slope}"
                 'float3 E = normalize(float3(1, 0, 0) - N * N.x), No = normalize(float3(0, -1, 0) + N * N.y);\nreturn normalize(E * XY.x + No * XY.y + N * Side);',
                 -700, 4200, 'CMOT_FLOAT3', N=(node('VertexNormalWS', -900, 4300), ''), Side=(node('TwoSidedSign', -900, 4400), ''), Green=(green, ''), **seen)
    return shown, lie


def boarded(sheets, node, join, custom, colour):
    """The boards, logs or shingles of the web over a wall's colour (web_relief.py). Which sheet, how large and how strong is said on each instance."""
    first = next(iter(sheets.values()))
    here, plain, n = node('WorldPosition', -1700, 5000), node('TruncateLWC', -1500, 5000), node('VertexNormalWS', -1500, 5100)
    join(here, '', plain, '')
    size, up, tone = (node('ScalarParameter', -1500, 5200 + 100 * i, parameter_name=k, default_value=v) for i, (k, v) in enumerate((('ReliefTile', first['tile_m']), ('ReliefUpright', 0.0), ('ReliefTone', 0.0))))
    at = custom(web_relief.PLACE, -1200, 5000, 'CMOT_FLOAT2', P=(plain, ''), N=(n, ''), Tile=(size, ''), Upright=(up, ''))

    def seen(k, kind, y, **more):
        e = node('TextureSampleParameter2D', -900, y, parameter_name=f'Relief{k}', texture=first['assets'][k], sampler_type=kind, **more)
        join(at, '', e, 'UVs')
        return e
    whole = dict(mip_value_mode=unreal.TextureMipValueMode.TMVM_MIP_LEVEL, const_mip_value=16)      # the last, single pixel is the sheet's mean
    c, cm = seen('Colour', S.SAMPLERTYPE_COLOR, 5000), seen('Colour', S.SAMPLERTYPE_COLOR, 5250, **whole)
    r, rm = seen('Packed', S.SAMPLERTYPE_LINEAR_COLOR, 5500), seen('Packed', S.SAMPLERTYPE_LINEAR_COLOR, 5750, **whole)
    stands = node('TransformPosition', -900, 6400, transform_source_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD,
                  transform_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_INSTANCE)      # in the building's own frame, wherever it is set down
    join(here, '', stands, '')
    above = custom('return P.z / 100;', -700, 6400, 'CMOT_FLOAT1', P=(stands, ''))
    shown = custom(web_relief.toned(), -500, 5000, 'CMOT_FLOAT3', C=(colour, ''), S=(c, 'RGB'), M=(cm, 'RGB'), Tone=(tone, ''), Up=(above, ''),
                   Foot=(node('ScalarParameter', -900, 6600, parameter_name='ReliefFoot', default_value=0.0), ''))
    lie = custom(web_relief.LIE, -500, 6000, 'CMOT_FLOAT3', P=(plain, ''), N=(n, ''), S=(seen('Normal', S.SAMPLERTYPE_NORMAL, 6000), 'RGB'), Upright=(up, ''), Side=(node('TwoSidedSign', -900, 6200), ''))
    return shown, lie, (r, rm)


def tile_picture(name, file, srgb=False, packing='TC_VECTOR_DISPLACEMENTMAP'):
    """A tile of the web as it is: linear, not compressed, going on without an edge."""
    path = f'{HOME}/{name}'
    if not lib.does_asset_exist(path):
        t = unreal.AssetImportTask()
        for k, v in dict(filename=file, destination_path=HOME, destination_name=name, automated=True, save=False, replace_existing=True).items():
            t.set_editor_property(k, v)
        tools.import_asset_tasks([t])
    got = unreal.load_asset(path)
    if got is None:
        result['errors'].append(f'{file} did not become a texture')
        return WHITE_LINEAR
    for k, v in (('srgb', srgb), ('compression_settings', getattr(unreal.TextureCompressionSettings, packing))):
        got.set_editor_property(k, v)
    return got


def fronted(year, node, join, custom, colour):
    """The painted front of a stand-in house over its wall's colour (web_fronts.py): (colour, how much of it is a pane)."""
    first, second = node('TextureCoordinate', -1100, 7100), node('TextureCoordinate', -1100, 7200, coordinate_index=1)
    if year == '1904':
        def field(start, how_many, unset):
            parts = [node('PerInstanceCustomData', -1500, 7300 + 90 * (start + i), data_index=start + i, const_default_value=unset) for i in range(how_many)]
            return custom(f"return float{how_many}({', '.join('ABCD'[:how_many])});", -1100, 7300 + 90 * start, f'CMOT_FLOAT{how_many}', **{k: (p, '') for k, p in zip('ABCD', parts)})
        both = custom(web_fronts.fronts_04(), -700, 7000, 'CMOT_FLOAT4', Colour=(colour, ''), UV=(first, ''), Which=(second, ''),
                      Style=(field(3, 4, 5.0), ''), Size=(field(7, 3, 1.0), ''))      # a style of 5 is the web's word for a house without a painted front
    else:
        near = node('WorldPosition', -1700, 7000, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
        here, plain = node('WorldPosition', -1700, 7300), node('TruncateLWC', -1500, 7300)
        join(here, '', plain, '')
        # Asked for a coordinate it has not, a mesh may answer with another one, so the export's own record says whether they are there.
        own = rules.numbered(PAVINGS)
        told = custom('return float4(A.xy, B.xy);' if own else 'return 0;', -1100, 7500, 'CMOT_FLOAT4',
                      **{k: (node('TextureCoordinate', -1500, 7400 + 100 * i, coordinate_index=i if own else 0), '') for k, i in (('A', 2), ('B', 3))})
        both = custom(web_fronts.fronts_33(capped=rules.capped(PAVINGS)), -700, 7000, 'CMOT_FLOAT4', Colour=(colour, ''), Packed=(node('VertexColor', -1100, 7000), 'A'), UV=(first, ''), Half=(second, ''), Told=(told, ''),
                      P=(near, ''), N=(node('VertexNormalWS', -1100, 7400), ''), EN=(custom('return P.xy / 100;', -1100, 7300, 'CMOT_FLOAT2', P=(plain, '')), ''))
    seen, pane = node('ComponentMask', -450, 7000, r=True, g=True, b=True, a=False), node('ComponentMask', -450, 7100, r=False, g=False, b=False, a=True)
    join(both, '', seen, '')
    join(both, '', pane, '')
    return seen, pane


def southern(kind, node, join, custom, colour):
    """A surface of 1933's South Side over its own colour (web_south.py): the colour, then how it lies, how much is a pane, what a cut-out keeps; each but the first (expression, its output)."""
    here, plain = node('WorldPosition', -1700, 8000), node('TruncateLWC', -1500, 8000)
    join(here, '', plain, '')
    near = node('WorldPosition', -1700, 8200, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    sets = [node('TextureCoordinate', -1500, 8300 + 100 * i, coordinate_index=i if kind in web_south.NUMBERED else 0) for i in range(4)]
    a, b = (custom('return float4(X.xy, Y.xy);', -1100, 8300 + 200 * i, 'CMOT_FLOAT4', X=(sets[2 * i], ''), Y=(sets[2 * i + 1], '')) for i in range(2))
    e = custom(web_south.read()[kind], -700, 8000, 'CMOT_FLOAT3', Colour=(colour, ''), Packed=(node('VertexColor', -1100, 8000), 'A'), A=(a, ''), B=(b, ''), P=(near, ''), W=(plain, ''),
               N=(node('VertexNormalWS', -1100, 8100), ''), Side=(node('TwoSidedSign', -1100, 8200), ''))
    more = []
    for k, t in (('Lie', 'CMOT_FLOAT3'), ('Glass', 'CMOT_FLOAT1'), ('Keep', 'CMOT_FLOAT1')):
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', k)
        o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, t))
        more.append(o)
    e.set_editor_property('additional_outputs', more)
    first = node('ComponentMask', -400, 8000, r=True, g=True, b=True, a=False)
    join(e, 'return', first, '')
    return first, (e, 'Lie'), (e, 'Glass'), (e, 'Keep')


def paved(r, node, join, custom, picture, uv):
    """The World's Fair's paving over its picture (web_paving.py): {dust, grit, change, tread}, `change` the colour's factor; each is (expression, its output)."""
    half = node('Constant', -1500, 2500, r=0.5)

    def fourth(turn, y):
        e = node('Subtract', -700, y)
        join(picture('BaseColorTexture', WHITE, S.SAMPLERTYPE_COLOR, y, at=custom('return ' + web_paving.turned(turn) + ';', -1300, y, 'CMOT_FLOAT2', UV=(uv, ''))), 'A', e, 'A')
        join(half, '', e, 'B')
        return e, ''
    dust, grit = fourth(r['dust_turn'], 2500), fourth(r['grit_turn'], 2750)
    size, strength, board = (node('ScalarParameter', -1700, 3000 + 100 * i, parameter_name=n, default_value=0.0) for i, n in enumerate(('StoneM', 'StoneK', 'Board')))
    here = node('WorldPosition', -1700, 3250)
    # Twelve kilometres from the origin a plain number holds a millimetre, an eighth of a grain of sand. So the
    # stones are counted from the exact position, and only what is left within one turn of the pattern goes on.
    turn = custom(f'return max(StoneM, 0.001) * {100 * web_paving.CELLS}.0;', -1500, 3100, 'CMOT_FLOAT1', StoneM=(size, ''))
    share, left, cell = node('Divide', -1300, 3200), node('Frac', -1150, 3200), node('Multiply', -1000, 3200)
    join(here, '', share, 'A')
    join(turn, '', share, 'B')
    join(share, '', left, '')
    join(left, '', cell, 'A')
    join(node('Constant', -1150, 3300, r=float(web_paving.CELLS)), '', cell, 'B')
    plain = node('TruncateLWC', -1500, 3400)
    join(here, '', plain, '')
    near = node('WorldPosition', -1700, 3550, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    across, down = node('DDX', -1500, 3500), node('DDY', -1500, 3600)
    join(near, '', across, '')
    join(near, '', down, '')
    pixel = custom('return (abs(X.xy) + abs(Y.xy)) * 0.01;', -1300, 3550, 'CMOT_FLOAT2', X=(across, ''), Y=(down, ''))
    # Unreal's x is east and its y is south, in centimetres
    ground = custom('return float2(P.x, -P.y) * 0.01;', -1300, 3400, 'CMOT_FLOAT2', P=(plain, ''))
    flat = custom('return P.xy;', -850, 3200, 'CMOT_FLOAT2', P=(cell, ''))
    worked = custom(web_paving.code(r), -600, 3000, 'CMOT_FLOAT4', EN=(ground, ''), Cell=(flat, ''), Px=(pixel, ''), Dust=dust, Grit=grit, StoneM=(size, ''), StoneK=(strength, ''), UV=(uv, ''), Board=(board, ''))
    change, tread = (node('ComponentMask', -400, 3000 + 100 * i, r=not i, g=not i, b=not i, a=bool(i)) for i in range(2))
    join(worked, '', change, '')
    join(worked, '', tread, '')
    return {'dust': dust, 'grit': grit, 'change': (change, ''), 'tread': (tread, '')}


def corner_colour(node, join, y):
    """A corner's own colour. What the web lays on above 1 comes at a fraction of it, and its material says how many times it counts (`corner_times`, tile_capture.js brightOnes)."""
    e = node('Multiply', -820, y)
    join(node('VertexColor', -1000, y), '', e, 'A')
    join(node('ScalarParameter', -1000, y + 80, parameter_name='CornerTimes', default_value=1.0), '', e, 'B')
    return e


def photographed(r, node, join, custom, colour):
    """The web's photographs over a corner's own colour (web_photos.py): colour, bent normal, what is kept of a frayed edge, how wet; each but the first (expression, its output)."""
    here, plain = node('WorldPosition', -1700, 8000), node('TruncateLWC', -1500, 8000)
    near = node('WorldPosition', -1700, 8200, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    join(here, '', plain, '')
    layer = custom('return round(UV.x);', -1100, 8300, 'CMOT_FLOAT1', UV=(node('TextureCoordinate', -1500, 8300, coordinate_index=1), ''))
    said = {k: (node('ScalarParameter', -1500, 8400 + 90 * i, parameter_name='Photo' + k, default_value=1.0), '') for i, k in enumerate(('Scale', 'Soot', 'Bump', *(['Edge'] if r['of_ground'] == 'edges' else [])))}
    corner = custom('return float4(C.rgb, A);', -1100, 8700, 'CMOT_FLOAT4', C=(corner_colour(node, join, 8600), ''), A=(node('VertexColor', -1500, 8800), 'A'))
    strip = node('TextureObject', -1500, 8900, texture=r['asset'], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR)
    e = custom(web_photos.code(r, r['of_ground'] if r['of_ground'] == 'edges' else r['muddy'] if r['of_ground'] else None), -700, 8000, 'CMOT_FLOAT3', Colour=(colour, ''), Vertex=(corner, ''), Layer=(layer, ''),
               P=(plain, ''), N=(node('VertexNormalWS', -1100, 8100), ''), Near=(near, ''), Strip=(strip, ''), **said)
    more = []
    for k, t in (('Lie', 'CMOT_FLOAT3'), ('Keep', 'CMOT_FLOAT1'), ('Wet', 'CMOT_FLOAT1')):
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', k)
        o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, t))
        more.append(o)
    e.set_editor_property('additional_outputs', more)
    first = node('ComponentMask', -400, 8000, r=True, g=True, b=True, a=False)
    join(e, 'return', first, '')
    return first, (e, 'Lie'), (e, 'Keep'), (e, 'Wet')


def watered(r, node, join, custom, colour, ripple):
    """The web's river and lake (web_water.py): colour, how it lies, how rough it is and how much it mirrors; each but the first (expression, its output)."""
    here, plain = node('WorldPosition', -1700, 9000), node('TruncateLWC', -1500, 9000)
    join(here, '', plain, '')
    near = node('WorldPosition', -1700, 9200, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    across, down = node('DDX', -1500, 9200), node('DDY', -1500, 9300)
    join(near, '', across, '')
    join(near, '', down, '')
    pins = {'At': custom('return P.xzy * 0.01;', -1200, 9000, 'CMOT_FLOAT3', P=(plain, '')),      # Unreal's x is east and its y south, in centimetres
            'V': custom('return V.xzy;', -1200, 9100, 'CMOT_FLOAT3', V=(node('CameraVectorWS', -1500, 9100), '')),
            'Px': custom('return length(abs(X.xy) + abs(Y.xy)) * 0.01;', -1200, 9200, 'CMOT_FLOAT1', X=(across, ''), Y=(down, '')),
            'Far': custom('return length(P) * 0.01;', -1200, 9300, 'CMOT_FLOAT1', P=(near, '')),
            'Fine': custom('return float2(N.x, -N.y) * K;', -700, 9400, 'CMOT_FLOAT2', N=(ripple, 'RGB'), K=(node('ScalarParameter', -900, 9500, parameter_name='NormalScale', default_value=1.0), '')),
            'Body': custom('return C.rgb;', -700, 9500, 'CMOT_FLOAT3', C=(colour, '')),
            'Sun': custom('return L.xzy;', -700, 9550, 'CMOT_FLOAT3', L=(node('AtmosphericLightVector', -900, 9550), '')),
            'Rough0': node('ScalarParameter', -900, 9600, parameter_name='RoughnessFactor', default_value=0.17), 'T': node('Time', -900, 9700)}
    if r.get('basin'):
        pins['Bed'] = node('TextureObject', -900, 9800, texture=r['basin']['asset'], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR)
    e = custom(web_water.code(r), -400, 9000, 'CMOT_FLOAT3', **{k: (v, '') for k, v in pins.items()})
    more = []
    for k, t in (('Lie', 'CMOT_FLOAT3'), ('Rough', 'CMOT_FLOAT1'), ('Spec', 'CMOT_FLOAT1'), *([('Metal', 'CMOT_FLOAT1')] if r.get('basin') else [])):
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', k)
        o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, t))
        more.append(o)
    e.set_editor_property('additional_outputs', more)
    body = node('ComponentMask', -200, 9000, r=True, g=True, b=True, a=False)
    join(e, 'return', body, '')
    return body, (e, 'Lie'), (e, 'Rough'), (e, 'Spec'), *([(e, 'Metal')] if r.get('basin') else [])


def unpacked(node, join, custom, picture):
    """A grown tree's leaves (web_leaves.py): the picture, with the tufts and blades the web packs into its coordinate, graded as the web grades it; and how thin they are."""
    said = web_leaves.read(day=JOB.get('leaves'))
    seat = node('VertexInterpolator', -1500, 0)
    join(custom(said['seat'], -1700, 0, 'CMOT_FLOAT4', uv=(node('TextureCoordinate', -1900, 0), '')), '', seat, '')
    at, tuft = (node('ComponentMask', -1300, 120 * i, **{c: c in k for c in 'rgba'}) for i, k in enumerate(('rg', 'ba')))
    join(seat, '', at, '')
    join(seat, '', tuft, '')
    seen = picture('BaseColorTexture', WHITE, S.SAMPLERTYPE_COLOR, 0, at)
    along = node('ComponentMask', -1300, 260, r=False, g=True, b=False, a=False)
    join(at, '', along, '')
    steps = [node(c, -1150, 240 + 80 * i) for i, c in enumerate(('DDX', 'DDY'))]
    for s in steps:
        join(along, '', s, '')
    wide = custom('return abs(X) + abs(Y);', -1000, 260, 'CMOT_FLOAT1', X=(steps[0], ''), Y=(steps[1], ''))
    whole = custom(said['leaf'], -750, 0, 'CMOT_FLOAT4', Seen=(seen, 'RGBA'), vMapUv=(at, ''), chiTuft=(tuft, ''), Wide=(wide, ''), Front=(node('TwoSidedSign', -1000, 380), ''))
    also(whole, 'Membrane', 'CMOT_FLOAT1')
    return Parts(whole, node, join), (whole, 'Membrane')


def also(e, name, kind):
    """One more output for a Custom node."""
    o = unreal.CustomOutput()
    o.set_editor_property('output_name', name)
    o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, kind))
    e.set_editor_property('additional_outputs', [o])


def crowned(node, join, custom, colour, thin):
    """The light in a grown tree's crown (web_leaves.crown): its colour and thinness under the day's dust, what the sun's light is multiplied by, and the light from the sky and the neighbouring leaves;
    how rough it is, and its highlight. A street tree past `CardFrom` is a picture on the web, which has none of a crown's light."""
    said = web_leaves.crown(leaves=JOB.get('leaves'))
    lies = {'N': (node('PixelNormalWS', -900, 2600), ''), 'Front': (node('TwoSidedSign', -900, 2800), '')}
    dusty = custom(said['dusty'], -850, 2400, 'CMOT_FLOAT3', Colour=(colour, ''), Membrane=thin, **lies)
    also(dusty, 'Left', 'CMOT_FLOAT1')
    here, root, limb, plain, side = (node(c, -2100 + 200 * i, 2500, **k) for i, (c, k) in enumerate((
        ('WorldPosition', {'world_position_shader_offset': unreal.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS}),      # before the wind, as on the web
        ('TransformPosition', {'transform_source_type': unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_INSTANCE, 'transform_type': unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD}),
        ('Subtract', {}), ('TruncateLWC', {}), ('VertexInterpolator', {}))))
    join(node('Constant3Vector', -2100, 2650, constant=unreal.LinearColor(0, 0, 0, 1)), '', root, '')      # where the tree stands: its own nought
    join(here, '', limb, 'A')
    join(root, '', limb, 'B')
    join(limb, '', plain, '')
    join(custom(said['reach'], -1400, 2500, 'CMOT_FLOAT3', Limb=(plain, '')), '', side, '')
    off, stand, far = (node(c, -2100 + 200 * i, 2800) for i, c in enumerate(('Subtract', 'TruncateLWC', 'VertexInterpolator')))
    join(root, '', off, 'A')
    join(node('CameraPositionWS', -2300, 2850), '', off, 'B')
    join(off, '', stand, '')
    join(custom(web_leaves.FAR, -1600, 2800, 'CMOT_FLOAT1', Stand=(stand, ''), CardFrom=(node('ScalarParameter', -1800, 2900, parameter_name='CardFrom', default_value=web_leaves.NEVER_M), '')), '', far, '')
    lit = custom(said['lit'], -700, 2500, 'CMOT_FLOAT3', Colour=(dusty, ''), Membrane=(dusty, 'Left'), chiCrownSide=(side, ''), Far=(far, ''), L=(node('AtmosphericLightVector', -900, 2700), ''), **lies)
    also(lit, 'Within', 'CMOT_FLOAT3')
    near = node('WorldPosition', -1000, 2950, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    gloss = custom(said['gloss'], -700, 2950, 'CMOT_FLOAT2', Membrane=thin, Near=(near, ''), Far=(far, ''), **lies)
    return (dusty, ''), (dusty, 'Left'), (lit, ''), (lit, 'Within'), gloss


class Parts:
    """One four-part value, read like a picture's outputs."""

    def __init__(self, whole, node, join):
        self.of = {'RGB': node('ComponentMask', -600, 0, r=True, g=True, b=True, a=False), 'A': node('ComponentMask', -600, 100, r=False, g=False, b=False, a=True)}
        for e in self.of.values():
            join(whole, '', e, '')


def make(name, blend, two_sided, water=False, leaves=False, matt=False, street=None, ground=None, relief=None, soft=False, crown=False, tree=False, front=None, photo=None, card=False, south=None, fair93=None, fair33=None, patch=None, stretched=False):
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
        a, out = (a.of[out], '') if isinstance(a, Parts) else (a, out)
        if not MEL.connect_material_expressions(a, out, b, pin):
            result['errors'].append(f'{name}: {a.get_class().get_name()}.{out} does not join {pin}')

    def times(a, ao, b, bo, x, y):
        e = node('Multiply', x, y)
        join(a, ao, e, 'A')
        join(b, bo, e, 'B')
        return e

    def custom(code, x, y, out, **pins):
        """HLSL with named inputs; each is (expression, its output)."""
        e = node('Custom', x, y, code=code, output_type=getattr(unreal.CustomMaterialOutputType, out))
        named = []
        for k in pins:
            i = unreal.CustomInput()
            i.set_editor_property('input_name', k)
            named.append(i)
        e.set_editor_property('inputs', named)
        for k, (a, o) in pins.items():
            join(a, o, e, k)
        return e

    def picture(param, default, sampler, y, at=None, second=False):
        """A texture parameter under Interchange's <param>_OffsetScale (xy offset, zw scale), or `at` other coordinates.
        `second` also reads <param>_TexCoord, 1 for the shape's second set of coordinates."""
        if at is not None:
            t = node('TextureSampleParameter2D', -950, y, parameter_name=param, texture=default, sampler_type=sampler)
            join(at, '', t, 'UVs')
            return t
        uv = node('TextureCoordinate', -1700, y)
        if second:
            one, uv = uv, node('LinearInterpolate', -1500, y)
            join(one, '', uv, 'A')
            join(node('TextureCoordinate', -1700, y - 90, coordinate_index=1), '', uv, 'B')
            join(node('ScalarParameter', -1700, y - 180, parameter_name=param + '_TexCoord', default_value=0.0), '', uv, 'Alpha')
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
        placed[param] = add
        return t

    placed = {}      # where on its picture each texture parameter is read
    factor = node('VectorParameter', -950, 260, parameter_name='BaseColorFactor', default_value=unreal.LinearColor(1, 1, 1, 1))
    tint = node('PerInstanceCustomData3Vector', -950, -300, data_index=0, const_default_value=unreal.LinearColor(1, 1, 1, 1))
    own = times(corner_colour(node, join, -180), '', tint, '', -650, -200)
    if water:
        colour, lie, rough, spec, *metal = watered(water, node, join, custom, factor, picture('NormalTexture', FLAT, S.SAMPLERTYPE_NORMAL, 950))
        m.set_editor_property('tangent_space_normal', False)
        for got, prop in (((colour, ''), P.MP_BASE_COLOR), (lie, P.MP_NORMAL), (rough, P.MP_ROUGHNESS), (spec, P.MP_SPECULAR), *((k, P.MP_METALLIC) for k in metal)):
            MEL.connect_material_property(*got, prop)
    elif fair33:
        tile_fair33.surface(fair33, FAIR, FAIR_SEEN, MANIFEST['grid']['tile_m'], m, node, join, custom, picture, factor, own, (WHITE, WHITE_LINEAR, FLAT))
    elif patch:
        tile_patches.surface(m, patch, PATCHED, {'white': WHITE, 'white_linear': WHITE_LINEAR, 'flat': FLAT}, node, join, custom, times, picture, placed, factor, own)
    else:
        grown = crown and not tree      # the leaves of a grown tree on their own sheet; a near tree's one sheet has neither grading nor crown light on the web
        base, thin = unpacked(node, join, custom, picture) if grown else (picture('BaseColorTexture', WHITE, S.SAMPLERTYPE_COLOR, 0), None)
        colour = times(times(base, 'RGB', factor, '', -650, 0), '', own, '', -400, 0)
        if front:
            colour, pane = fronted(front, node, join, custom, colour)
            pane = (pane, '')
        if south:
            colour, bent, pane, keep = southern(south, node, join, custom, colour)
        if photo:
            colour, bent, keep, wet = photographed(photo, node, join, custom, colour)
        if fair93:
            colour, bent, rough93, metal93 = web_fair93.finished(FAIR93, fair93, node, join, custom, colour, corner_colour(node, join, 10900), base, FAIR93['strip'], FAIR93['cast'])
        if street:
            worked = paved(street, node, join, custom, picture, placed['BaseColorTexture'])
            colour = times(colour, '', *worked['change'], -300, 0)
            colour = times(colour, '', custom(web_fair93.edging()[1], -400, 2300, 'CMOT_FLOAT1', Rel=(web_fair93.anchored(node, join)[1], ''), Bond=(node('VectorParameter', -600, 2300, parameter_name='Bond', default_value=unreal.LinearColor(0, 1, 0, 0)), 'RGBA')), '', -200, 0)      # the joints of the brick edging and the slabs
        leafy = custom(f'return C.x > {rules.TREE_WOOD[0]} && C.y < {rules.TREE_WOOD[1]} ? 0 : 1;', -600, 120, 'CMOT_FLOAT1', C=(node('TextureCoordinate', -800, 120), '')) if tree else None
        keeps = node('Constant', -400, 100, r=LEAF_KEEPS)
        if tree:      # the trunk on a tree's sheet is wood and sends all its light back
            wood, keeps = keeps, node('LinearInterpolate', -300, 100)
            join(node('Constant', -400, 160, r=1.0), '', keeps, 'A')
            join(wood, '', keeps, 'B')
            join(leafy, '', keeps, 'Alpha')
        if grown:
            (colour, _), thin, beam, inner, gloss = crowned(node, join, custom, colour, thin)
        kept = times(colour, '', keeps, '', -200, 50) if leaves else colour
        if grown:
            kept = times(kept, '', *beam, -100, 50)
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
            passed = times(passed, '', leafy, '', -50, 250) if tree else passed
            passed = times(times(passed, '', *beam, -100, 250), '', *thin, -50, 250) if grown else passed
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
            if crown:      # the web gives a tree's leaf this light as a bare number, white at every hour: under 1871's low sun it had come out orange
                day = custom(web_leaves.WHITE, -250, 1600, 'CMOT_FLOAT1', Day=(day, ''))
            share = node('ScalarParameter', -300, 1750, parameter_name='LeafWithin', default_value=1.0 if grown else CROWN_WITHIN if crown else LEAF_WITHIN)
            # In a crown only the sun's beam is yellowed; the sky's light keeps the leaf's own hue. Reeds and grass get much more
            # of the beam on the web (leaf-light.js, `lowSpec`), under a dull sky too, so what they hand on stays yellowed.
            hands = inner[0] if grown else passed if not crown else times(colour, '', node('Constant', -300, 1850, r=LEAF_LIGHTNESS), '', -150, 1750)
            hands = times(hands, '', leafy, '', -100, 1750) if tree else hands
            within = times(times(day, '', share, '', -150, 1600), '', hands, 'Within' if grown else '', -50, 1450)
        if relief:
            colour, lie, rough = boarded(relief, node, join, custom, colour)
            MEL.connect_material_property(rough[0], 'R', P.MP_AMBIENT_OCCLUSION)      # a joint sees less of the sky: under a dull one that is what draws it
            MEL.connect_material_property(colour, '', P.MP_BASE_COLOR)
        if ground:
            # How much of each spot the far prairie covers, beside the tile's own picture: nothing where a tile has none.
            covers = picture('OcclusionTexture', ground['far']['none']['asset'], S.SAMPLERTYPE_LINEAR_COLOR, 1150) if ground.get('far') else None
            colour, lie = grained(ground, node, join, custom, colour, covers)
            MEL.connect_material_property(colour, '', P.MP_BASE_COLOR)
        if blend != B.BLEND_OPAQUE:
            # A street's fourth channel is its dust, never an opacity.
            shows = keep if photo or south else custom(web_paving.rim_code(street), -400, 200, 'CMOT_FLOAT1', Edge=(custom('return UV.x;', -600, 200, 'CMOT_FLOAT1', UV=(node('TextureCoordinate', -800, 200, coordinate_index=1), '')), ''), Dust=worked['dust'], Grit=worked['grit']) if street else times(base, 'A', factor, 'A', -400, 200)
            if soft and photo:      # a strip over two grounds: its own shader says how much of it is there
                grain = node('MaterialFunctionCall', -200, 200)
                if not grain.set_material_function(unreal.load_asset(DITHER)):
                    result['errors'].append(f'{name}: {DITHER} is not there')
                join(*keep, grain, 'Alpha Threshold')
                shows = (grain, '')
            elif soft:      # the corner's own share, as grain that the frames after one another smooth out
                share, grain = times(shows, '', node('VertexColor', -650, 150), 'A', -300, 200), node('MaterialFunctionCall', -200, 200)
                if not grain.set_material_function(unreal.load_asset(DITHER)):
                    result['errors'].append(f'{name}: {DITHER} is not there')
                join(share, '', grain, 'Alpha Threshold')
                shows = grain
            MEL.connect_material_property(*(shows if photo or south else (shows, '')), P.MP_OPACITY_MASK if blend == B.BLEND_MASKED else P.MP_OPACITY)
        mr = picture('MetallicRoughnessTexture', WHITE_LINEAR, S.SAMPLERTYPE_LINEAR_COLOR, 500)
        for param, out, prop, default, y in (('RoughnessFactor', 'G', P.MP_ROUGHNESS, 1.0, 500), ('MetallicFactor', 'B', P.MP_METALLIC, 0.0, 700)):
            k = node('ScalarParameter', -700, y + 80, parameter_name=param, default_value=default)
            got = times(mr, out, k, '', -400, y)
            if (front or south) and prop == P.MP_ROUGHNESS:      # the pane is smooth and mirrors the sky; the web paints it dark and matte
                wall, got = got, node('LinearInterpolate', -300, y)
                join(wall, '', got, 'A')
                join(node('Constant', -450, y + 60, r=web_fronts.GLASS_ROUGH), '', got, 'B')
                join(*pane, got, 'Alpha')
            if grown and prop == P.MP_ROUGHNESS:
                got, shine = (node('ComponentMask', -300, y + 80 * i, r=not i, g=bool(i), b=False, a=False) for i in (0, 1))
                join(gloss, '', got, '')
                join(gloss, '', shine, '')
                MEL.connect_material_property(shine, '', P.MP_SPECULAR)
            if fair93:
                MEL.connect_material_property(*(rough93 if prop == P.MP_ROUGHNESS else metal93), prop)
                continue
            if photo and prop == P.MP_ROUGHNESS:
                got = custom(f"return lerp(Rough, {photo['wet']}, Wet);", -200, y, 'CMOT_FLOAT1', Rough=(got, ''), Wet=wet)
            if street and prop == P.MP_ROUGHNESS:
                got = custom(web_paving.rough_code(street), -200, y, 'CMOT_FLOAT1', Rough=(got, ''), Dust=worked['dust'], Grit=worked['grit'], Trod=worked['tread'])
            if relief and prop == P.MP_ROUGHNESS:
                got = custom(web_relief.ROUGH, -200, y, 'CMOT_FLOAT1', R=(got, ''), S=(rough[0], 'G'), M=(rough[1], 'G'))
            MEL.connect_material_property(got, '', prop)
        if ground or relief or photo or south or fair93:
            m.set_editor_property('tangent_space_normal', False)
            MEL.connect_material_property(*(bent if photo or south or fair93 else (lie, '')), P.MP_NORMAL)
        elif card:      # up on both faces: the engine turns a normal round with the face it sees, and this turns it back
            MEL.connect_material_property(times(node('Constant3Vector', -700, 900, constant=unreal.LinearColor(0, 0, 1, 1)), '', node('TwoSidedSign', -700, 1000), '', -500, 950), '', P.MP_NORMAL)
        else:
            lies = node('LinearInterpolate', -500, 950)      # glTF's strength of a relief: 0 is flat, 1 the picture as it is
            join(node('Constant3Vector', -700, 900, constant=unreal.LinearColor(0, 0, 1, 1)), '', lies, 'A')
            join(picture('NormalTexture', FLAT, S.SAMPLERTYPE_NORMAL, 950), 'RGB', lies, 'B')
            join(node('ScalarParameter', -700, 1050, parameter_name='NormalScale', default_value=1.0), '', lies, 'Alpha')
            if stretched:
                way, to = unreal.MaterialVectorCoordTransformSource, unreal.MaterialVectorCoordTransform
                turned, sides, back = node('Transform', -300, 950, transform_source_type=way.TRANSFORMSOURCE_TANGENT, transform_type=to.TRANSFORM_WORLD), {}, node('Transform', 0, 950, transform_source_type=way.TRANSFORMSOURCE_WORLD, transform_type=to.TRANSFORM_TANGENT)
                join(lies, '', turned, '')
                for i, k in enumerate('XYZ'):
                    sides[k] = (node('Transform', -300, 1100 + 100 * i, transform_source_type=way.TRANSFORMSOURCE_INSTANCE, transform_type=to.TRANSFORM_WORLD), '')
                    join(node('Constant3Vector', -500, 1100 + 100 * i, constant=unreal.LinearColor(*(float(i == q) for q in range(3)), 1)), '', sides[k][0], '')
                join(custom(web_fair33.STRETCHED, -150, 950, 'CMOT_FLOAT3', N=(turned, ''), **sides), '', back, '')
                lies = back
            MEL.connect_material_property(lies, '', P.MP_NORMAL)
        if not (relief or ground or leaves):      # how much of the sky a joint or a hollow sees: the web's paving and ballast bring a picture of it
            sees = node('LinearInterpolate', -500, 1150)
            join(node('Constant', -700, 1120, r=1.0), '', sees, 'A')
            join(picture('OcclusionTexture', WHITE_LINEAR, S.SAMPLERTYPE_LINEAR_COLOR, 1150, second=True), 'R', sees, 'B')
            join(node('ScalarParameter', -700, 1250, parameter_name='OcclusionStrength', default_value=1.0), '', sees, 'Alpha')
            MEL.connect_material_property(sees, '', P.MP_AMBIENT_OCCLUSION)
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
BASIN = None
if str(JOB['year']) == web_basin.YEAR:      # the waters of the fair
    BASIN = {**web_basin.read(), **web_basin.depth(Path(JOB['surfaces_result']).with_name('basin_bed.png'))}
    BASIN['asset'] = tile_picture('T_Basin_bed', BASIN['file'])
    BASIN['asset'].set_editor_property('mip_gen_settings', unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
KINDS['Water', True] = make('M_Year_Water', B.BLEND_OPAQUE, True, water=web_water.read(str(JOB['year']) == '1871', lagoon=JOB.get('web_lagoon'), basin=BASIN))      # the web's `river-water-1871.js`
KINDS['Leaves', True] = make('M_Year_Leaves', B.BLEND_MASKED, True, leaves=True)
KINDS['Card', True] = make('M_Year_Mask_Card', B.BLEND_MASKED, True, card=True)
# `Leaves` stays in both names: import_masters.py `set_nanite` keeps the area of leaf cards by it.
KINDS['Tree', True] = make('M_Year_Leaves_Tree', B.BLEND_MASKED, True, leaves=True, crown=True, tree=True)
KINDS['Crown', True] = make('M_Year_Leaves_Crown', B.BLEND_MASKED, True, leaves=True, crown=True)
for ds_ in (False, True):
    KINDS['SoftEdge', ds_] = make(f"M_Year_SoftEdge{'_DS' if ds_ else ''}", B.BLEND_MASKED, ds_, soft=True)
GRAIN = JOB.get('ground_grain') or {}
for k_, t_ in GRAIN.items():
    t_['asset'] = tile_picture(f'T_Ground_{k_}', t_['file'])
    if 'mask' in t_:
        t_['mask']['asset'] = tile_picture(f'T_Ground_{k_}_mask', t_['mask']['file'])
    for w_ in ('patches', 'none'):      # the far prairie's
        if w_ in t_:
            t_[w_]['asset'] = tile_picture(f'T_Ground_{k_}_{w_}', t_[w_]['file'])
if GRAIN:
    for k_, b_ in (('Ground', B.BLEND_OPAQUE), ('GroundMask', B.BLEND_MASKED)):
        for ds_ in (False, True):
            KINDS[k_, ds_] = make(f"M_Year_{k_.replace('Mask', '_Mask')}{'_DS' if ds_ else ''}", b_, ds_, ground=GRAIN)
RELIEF, WORN = JOB.get('relief_sheets') or {}, JOB.get('relief_worn') or {}
for k_, r_ in RELIEF.items():
    r_['assets'] = {w_: tile_picture(f'T_Relief_{k_}_{w_}', f_, w_ == 'Colour', {'Colour': 'TC_DEFAULT', 'Normal': 'TC_NORMALMAP', 'Packed': 'TC_DEFAULT'}[w_]) for w_, f_ in r_['files'].items()}
if RELIEF:
    for ds_ in (False, True):
        KINDS['Relief', ds_] = make(f"M_Year_Relief{'_DS' if ds_ else ''}", B.BLEND_OPAQUE, ds_, relief=RELIEF)
MANIFEST = json.loads((Path(JOB['export']) / 'MANIFEST.json').read_text()) if JOB.get('export') else {}
PAVINGS, CLAIMS = MANIFEST.get('materials', {}), MANIFEST.get('web_shaders', {}).get('claims', {})
STREET = web_paving.read() if any('paving' in m for m in PAVINGS.values()) else None
if STREET:
    KINDS['FairStreet', False] = make('M_Year_FairStreet', B.BLEND_OPAQUE, False, street=STREET)
    KINDS['FairStreet', True] = make('M_Year_FairStreet_DS', B.BLEND_OPAQUE, True, street=STREET)
    if any(k_.startswith('fair_street_worn_') for k_ in PAVINGS):
        for ds_ in (False, True):
            KINDS['FairStreetWorn', ds_] = make(f"M_Year_FairStreetWorn{'_DS' if ds_ else ''}", B.BLEND_MASKED, ds_, street=STREET)
for start_, kind_ in rules.FRONTS.items():
    if any(k_.startswith(start_) for k_ in PAVINGS):
        for ds_ in (False, True):
            KINDS[kind_, ds_] = make(f"M_Year_{kind_}{'_DS' if ds_ else ''}", B.BLEND_OPAQUE, ds_, front=kind_[5:])
for start_, kind_ in rules.SOUTH.items():
    if kind_ not in web_south.LOTS and any(k_.startswith(start_) for k_ in PAVINGS):
        for ds_ in (False, True):
            KINDS[kind_, ds_] = make(f"M_Year_{kind_}{'_DS' if ds_ else ''}", B.BLEND_MASKED if kind_ in web_south.MASKED else B.BLEND_OPAQUE, ds_, south=kind_)
if any(v_.get('stretched') for v_ in PAVINGS.values()):
    for ds_ in (False, True):
        KINDS['Stretched', ds_] = make(f"M_Year_Stretched{'_DS' if ds_ else ''}", B.BLEND_OPAQUE, ds_, stretched=True)
WEAR93 = {k_: web_fair93.surface_of(k_) for k_ in PAVINGS if web_fair93.surface_of(k_)}      # the 1893 fair's finishes
FAIR93 = None
if WEAR93:
    FAIR93 = {**web_fair93.read(), 'strip': tile_picture('T_Photo_strip', str(web_photos.STRIP)), 'cast': tile_picture('T_Fair93_cast', web_fair93.cast(Path(JOB['surfaces_result']).with_name('fair93_cast.png')))}
    for k_, v_ in (('power_of_two_mode', unreal.TexturePowerOfTwoSetting.PAD_TO_POWER_OF_TWO), ('mip_gen_settings', unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE)):
        FAIR93['strip'].set_editor_property(k_, v_)
    for kind_ in sorted(set(WEAR93.values())):
        for ds_ in (False, True):
            KINDS[kind_, ds_] = make(f"M_Year_{kind_}{'_DS' if ds_ else ''}", B.BLEND_OPAQUE, ds_, fair93=kind_)
FAIR = JOB.get('fair33')      # 1933's grounds, walks, finishes, fence and show windows, read from the web by run_tiles.py
FAIR_SEEN = tile_fair33.pictures(FAIR, tile_picture)
for kind_, clear_ in tile_fair33.variants(FAIR).items():
    for ds_ in (False, True):
        KINDS[kind_, ds_] = make(f"{tile_fair33.master_of(kind_)}{'_DS' if ds_ else ''}", B.BLEND_TRANSLUCENT if clear_ else B.BLEND_OPAQUE, ds_, fair33=kind_)
PATCHES = JOB.get('web_patches') or {'surfaces': {}, 'pictures': {}}      # web_patches.py, run by run_tiles.py
BUILT = web_patches.built(JOB['year'])
PATCHED = tile_patches.pictures(PATCHES['pictures'], tile_picture)
for kind_, patch_ in PATCHES['surfaces'].items():
    for ds_ in (False, True):
        KINDS[kind_, ds_] = make(f"M_Year_{kind_}{'_DS' if ds_ else ''}", B.BLEND_MASKED if patch_['cut'] else B.BLEND_OPAQUE, ds_, patch=patch_)
PHOTO = None
if any(m.get('photo') for m in PAVINGS.values()):
    PHOTO = {**web_photos.read(), 'muddy': JOB['year'] == '1871', 'asset': tile_picture('T_Photo_strip', str(web_photos.STRIP))}      # the web's `doc.scene === '1871'`
    for k_, v_ in (('power_of_two_mode', unreal.TexturePowerOfTwoSetting.PAD_TO_POWER_OF_TWO), ('mip_gen_settings', unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE)):
        PHOTO['asset'].set_editor_property(k_, v_)
    for k_, b_ in (('Photo', B.BLEND_OPAQUE), ('PhotoGround', B.BLEND_MASKED), *([('PhotoEdge', B.BLEND_MASKED)] if PHOTO['muddy'] else [])):
        for ds_ in (False, True):
            KINDS[k_, ds_] = make(f"M_Year_{k_}{'_DS' if ds_ else ''}", b_, ds_, soft=k_ == 'PhotoEdge', photo={**PHOTO, 'of_ground': {'PhotoGround': True, 'PhotoEdge': 'edges'}.get(k_, False)})
MINE = {m.get_path_name() for m in KINDS.values()}


def save(objects):
    packages = {o.get_package().get_name(): o.get_package() for o in objects}
    if packages and not unreal.EditorLoadingAndSavingUtils.save_packages(list(packages.values()), False):
        result['errors'].append(f'could not save {len(packages)} packages')
    return sorted(packages)


result['packages'] = save([*(t['asset'] for t in GRAIN.values()), *(t[k]['asset'] for t in GRAIN.values() for k in ('mask', 'patches', 'none') if k in t), *(t for r in RELIEF.values() for t in r['assets'].values()), *([PHOTO['asset']] if PHOTO else []), *([FAIR93['strip'], FAIR93['cast']] if FAIR93 else []), *FAIR_SEEN.values(), *PATCHED.values(), *([BASIN['asset']] if BASIN else []), *KINDS.values()])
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
        kind_two = rules.year_surface(mi.get_name() if kind == 'tiles' and GRAIN else name, parent.get_name(), PAVINGS.get(name) if kind == 'materials' else None)
        if kind == 'materials' and CLAIMS.get(name, kind_two[0]) != kind_two[0]:      # web_shaders.json says what the web's shader became here
            result['errors'].append(f'{name} should wear {CLAIMS[name]} and gets {kind_two[0]}')
        wears = WORN.get(name, {}).get(mi.get_name()) if kind == 'masters' and kind_two[0] == 'Opaque' else None
        if wears:
            kind_two = ('Relief', kind_two[1])
        elif kind == 'masters' and (finish := web_patches.finished(JOB['year'], mi.get_name())) in PATCHES['surfaces']:
            kind_two = (finish, kind_two[1])      # the brick and boards of 1904's coach houses
        elif kind == 'masters' and kind_two[0] == 'Opaque' and BUILT in PATCHES['surfaces'] and 'Transmission' not in parent.get_name() and MEL.get_material_instance_scalar_parameter_value(mi, 'MetallicFactor') <= web_patches.METAL:
            kind_two = (BUILT, kind_two[1])      # the smoke on 1871's named buildings
        fair = kind_two[0] in web_fair33.KINDS.values()
        look = KINDS[(web_fair33.look(name, PAVINGS[name], '_Blend' in parent.get_name()), kind_two[1]) if fair else kind_two]
        pane = 'Transmission' in parent.get_name() and MEL.get_material_instance_vector_parameter_value(mi, 'BaseColorFactor')
        MEL.set_material_instance_parent(mi, look)
        if pane:
            MEL.set_material_instance_vector_parameter_value(mi, 'BaseColorFactor', unreal.LinearColor(*(v * rules.PANE_DARK for v in (pane.r, pane.g, pane.b)), 1))
            result['panes'] = result.get('panes', 0) + 1
        # Said on the instance too: one that does not override it showed leaf cards edge-on only.
        over = mi.get_editor_property('base_property_overrides')
        over.set_editor_property('override_two_sided', True)
        over.set_editor_property('two_sided', kind_two[1])
        mi.set_editor_property('base_property_overrides', over)
        if fair:
            tile_fair33.given(mi, name, PAVINGS[name], FAIR)
        if kind_two[0] in ('FairStreet', 'FairStreetWorn'):
            for k, v in zip(('StoneM', 'StoneK', 'Board'), (*web_paving.stone(STREET, PAVINGS[name]['paving']), web_paving.boards(PAVINGS[name]['paving']))):
                MEL.set_material_instance_scalar_parameter_value(mi, k, v)
            if PAVINGS[name].get('joints'):
                MEL.set_material_instance_vector_parameter_value(mi, 'Bond', unreal.LinearColor(*web_fair93.edging()[0][PAVINGS[name]['paving']]))
        if kind_two[0] in web_fair93.KINDS:
            try:
                said = web_fair93.numbers_of(name, PAVINGS[name])
            except ValueError as e_:
                result['errors'].append(str(e_))
                continue
            for k, v in said['scalars'].items():
                MEL.set_material_instance_scalar_parameter_value(mi, k, v)
            for k, v in said['vectors'].items():
                MEL.set_material_instance_vector_parameter_value(mi, k, unreal.LinearColor(*v))
        if kind == 'materials' and PAVINGS.get(name, {}).get('corner_times'):
            MEL.set_material_instance_scalar_parameter_value(mi, 'CornerTimes', float(PAVINGS[name]['corner_times']))
        if kind == 'materials' and PAVINGS.get(name, {}).get('card_from_m'):
            MEL.set_material_instance_scalar_parameter_value(mi, 'CardFrom', float(PAVINGS[name]['card_from_m']))
        if kind == 'materials' and PAVINGS.get(name, {}).get('over'):
            MEL.set_material_instance_vector_parameter_value(mi, 'CornerOver', unreal.LinearColor(*PAVINGS[name]['over']['match'], PAVINGS[name]['over']['lift']))
        if kind_two[0] in ('Photo', 'PhotoGround', 'PhotoEdge'):
            for k, v in PAVINGS[name]['photo'].items():
                MEL.set_material_instance_scalar_parameter_value(mi, 'Photo' + k.capitalize(), float(v))
        if wears:
            sheet = RELIEF[wears['sheet']]
            for k, v in (('ReliefTile', sheet['tile_m']), ('ReliefTone', wears['tone']), ('ReliefUpright', float(wears['upright'])), ('ReliefFoot', float(wears.get('foot', 0)))):
                MEL.set_material_instance_scalar_parameter_value(mi, k, v)
            for k, v in sheet['assets'].items():
                MEL.set_material_instance_texture_parameter_value(mi, f'Relief{k}', v)
        MEL.update_material_instance(mi)
        done.append(mi)
        result['dressed'][look.get_name()] = result['dressed'].get(look.get_name(), 0) + 1
    save(done)
result['seconds'] = round(time.time() - t0, 1)
out = Path(JOB['surfaces_result'])
out.with_suffix('.tmp').write_text(json.dumps(result, indent=1))
out.with_suffix('.tmp').replace(out)
unreal.log(f"CHICAGO_TILES surfaces: {result['dressed']}")
