"""The masters of 1933's grounds, walks, finishes, fence and show windows for tile_materials.py (T-4675).

What they draw is the web's own text and pictures (web_fair33.py), which run_tiles.py had turned over before the editor
started: the job's `fair33`. Here it is wired to what Unreal knows of a pixel. One master stands for each set of parts the web
switches on; the numbers a material was given are said on its instance.
"""
import unreal

import web_fair33

P, S = unreal.MaterialProperty, unreal.MaterialSamplerType
V, PS = unreal.MaterialVectorCoordTransformSource, unreal.MaterialPositionTransformSource
SECOND = ('Codes', 'Uv', 'Road', 'Drive', 'Sheet', 'Fence1933')      # their corners have a second pair of numbers
CARVED = ('Side', 'Road', 'Drive')                                  # they wear a relief as a picture
# How each picture is kept: the ten grounds and the walks' wear whole, for their slopes are steps of 1/255; the finishes and the grit packed.
PACKED = {'uS33': 'TC_VECTOR_DISPLACEMENTMAP', 'fairWear': 'TC_VECTOR_DISPLACEMENTMAP', 'uFairSurfaces': 'TC_BC7', 'fairGrit': 'TC_DEFAULT'}


def has(variant, words):
    return bool(set(variant.split('_')) & set(words))


def pictures(said, tile_picture):
    """The pictures of the job as assets: {the web's name: asset}."""
    got = {}
    for name, file in ((said or {}).get('files') or {}).items():
        t = got[name] = tile_picture(f'T_Fair33_{name}', file, False, PACKED[name])
        t.set_editor_property('mip_gen_settings', unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE)
        for k in ('address_x', 'address_y'):
            t.set_editor_property(k, unreal.TextureAddress.TA_WRAP)
        if name in web_fair33.STACKS and not isinstance(t, unreal.Texture2DArray):
            raise ValueError(f'{file} became a {type(t).__name__}, not a stack of pictures')
    return got


def variants(said):
    """{variant: see-through} to make. A finish may be glass all through: whether one is, only its import knows."""
    codes = (said or {}).get('codes') or {}
    return {**{v: v == 'Pane1933' for v in codes}, **({'Finish1933_Clear': True} if 'Finish1933' in codes else {})}


def master_of(variant):
    return f"M_Year_{variant}{'_Blend' if variant in ('Pane1933', 'Finish1933_Clear') else ''}"      # slice_rules.nanite_ok knows a see-through one by that word


def surface(variant, said, assets, tile_m, m, node, join, custom, picture, factor, own, defaults):
    """The whole graph of one master. `factor` and `own` are the material's colour and the corner's with the instance's tint."""
    white, linear, flat = defaults
    code = said['codes'][variant.replace('_Clear', '')]
    base = picture('BaseColorTexture', white, S.SAMPLERTYPE_COLOR, 0)
    mr = picture('MetallicRoughnessTexture', linear, S.SAMPLERTYPE_LINEAR_COLOR, 500)
    shine = custom('return float2(R * M.g, K * M.b);', -500, 500, 'CMOT_FLOAT2', M=(mr, 'RGB'), R=(node('ScalarParameter', -700, 580, parameter_name='RoughnessFactor', default_value=1.0), ''),
                   K=(node('ScalarParameter', -700, 680, parameter_name='MetallicFactor', default_value=0.0), ''))
    coloured = custom('return Map * Factor.rgb;', -500, 0, 'CMOT_FLOAT3', Map=(base, 'RGB'), Factor=(factor, ''))
    here, plain = node('WorldPosition', -1900, 8000), node('TruncateLWC', -1700, 8000)
    join(here, '', plain, '')
    near = node('WorldPosition', -1900, 8200, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    normal, side = node('VertexNormalWS', -1900, 8300), node('TwoSidedSign', -1900, 8400)
    first = node('TextureCoordinate', -1900, 8500)
    glow = node('VectorParameter', -950, 1300, parameter_name='EmissiveFactor', default_value=unreal.LinearColor(0, 0, 0, 1))
    MEL = unreal.MaterialEditingLibrary
    MEL.connect_material_property(glow, '', P.MP_EMISSIVE_COLOR)
    if variant == 'Pane1933':
        shown = custom(code['code'], -300, 300, 'CMOT_FLOAT1', A=(custom('return A * F;', -500, 300, 'CMOT_FLOAT1', A=(base, 'A'), F=(factor, 'A')), ''), P=(near, ''), N=(normal, ''))
        for got, prop in (((custom('return C * O;', -300, 0, 'CMOT_FLOAT3', C=(coloured, ''), O=(own, '')), ''), P.MP_BASE_COLOR), ((shown, ''), P.MP_OPACITY),
                          ((custom('return S.x;', -300, 500, 'CMOT_FLOAT1', S=(shine, '')), ''), P.MP_ROUGHNESS), ((custom('return S.y;', -300, 600, 'CMOT_FLOAT1', S=(shine, '')), ''), P.MP_METALLIC)):
            MEL.connect_material_property(*got, prop)
        return
    second = node('TextureCoordinate', -1900, 8600, coordinate_index=1) if has(variant, SECOND) else first
    told = custom('return float3(B, A);', -1400, 8600, 'CMOT_FLOAT3', B=(second, ''), A=(node('VertexColor', -1900, 8700), 'A'))

    # Where a thing's own metres are asked for: its place and axes, in the town's frame. A tile's own shape stands unturned on the
    # middle of its tile, and its metres are the town's: the web does not know tiles, and a joint runs on from one to the next.
    ownframe = not has(variant, ('Ground', 'Uv', 'Walk1933'))
    if ownframe:
        axes, sides = [], {}
        for i, v in enumerate(((1, 0, 0), (0, 0, 1), (0, 1, 0))):
            t = node('Transform', -1600, 8800 + 100 * i, transform_source_type=V.TRANSFORMSOURCE_INSTANCE, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
            join(node('Constant3Vector', -1900, 8800 + 100 * i, constant=unreal.LinearColor(*v, 1)), '', t, '')
            sides['XYZ'[i]] = (t, '')
            axes.append((custom('return A.xzy;', -1400, 8800 + 100 * i, 'CMOT_FLOAT3', A=(t, '')), ''))
        within = node('TransformPosition', -1600, 9100, transform_source_type=PS.TRANSFORMPOSSOURCE_WORLD, transform_type=PS.TRANSFORMPOSSOURCE_INSTANCE)
        join(here, '', within, '')
        stood, origin = node('TransformPosition', -1600, 9200, transform_source_type=PS.TRANSFORMPOSSOURCE_INSTANCE, transform_type=PS.TRANSFORMPOSSOURCE_WORLD), node('TruncateLWC', -1400, 9200)
        join(node('Constant3Vector', -1900, 9200, constant=unreal.LinearColor(0, 0, 0, 1)), '', stood, '')
        join(stood, '', origin, '')
        at = custom(f'''float3 Long = float3(length(X), length(Y), length(Z)), At = L.xzy / 100 * Long, From = O.xzy / 100;
bool Tile = all(abs(Long - 1) < 0.001) && X.x > 0.99999 && Y.y > 0.99999 && all(abs(frac(From.xz / {tile_m}) - 0.5) < 0.0001) && abs(From.y) < 0.01;
return Tile ? At + From : At;''', -1100, 9100, 'CMOT_FLOAT3', L=(within, ''), O=(origin, ''), X=axes[0], Y=axes[1], Z=axes[2])
        normal = custom(web_fair33.STRETCHED, -1500, 8300, 'CMOT_FLOAT3', N=(normal, ''), **sides)
    else:
        axes = [(node('Constant3Vector', -1400, 8800 + 100 * i, constant=unreal.LinearColor(*v, 1)), '') for i, v in enumerate(((1, 0, 0), (0, 1, 0), (0, 0, 1)))]
        at = axes[0][0]
    if has(variant, CARVED):
        lies = node('LinearInterpolate', -700, 950)
        join(node('Constant3Vector', -900, 900, constant=unreal.LinearColor(0, 0, 1, 1)), '', lies, 'A')
        join(picture('NormalTexture', flat, S.SAMPLERTYPE_NORMAL, 950), 'RGB', lies, 'B')
        join(node('ScalarParameter', -900, 1050, parameter_name='NormalScale', default_value=1.0), '', lies, 'Alpha')
        laid = node('Transform', -500, 950, transform_source_type=V.TRANSFORMSOURCE_TANGENT, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
        join(lies, '', laid, '')
    else:
        laid = custom('return N * Side;', -500, 950, 'CMOT_FLOAT3', N=(normal, ''), Side=(side, ''))
    pins = {'Base': (coloured, ''), 'Map': (base, 'RGB'), 'Own': (own, ''), 'Told': (told, ''), 'UV': (first, ''), 'P': (near, ''), 'W': (plain, ''), 'N': (normal, ''), 'Laid': (laid, ''), 'L': (at, ''),
            'X': axes[0], 'Y': axes[1], 'Z': axes[2], 'Side': (side, ''), 'Shine': (shine, '')}
    numbers = [node('ScalarParameter', -1400, 9400 + 90 * i, parameter_name='Fair' + k.capitalize(), default_value=0.0) for i, k in enumerate(web_fair33.NUMBERS)]
    for i, k in enumerate(('Kn', 'Km')):
        pins[k] = (custom('return float4(A, B, C, D);', -1100, 9400 + 400 * i, 'CMOT_FLOAT4', **{q: (n, '') for q, n in zip('ABCD', numbers[4 * i:4 * i + 4])}), '')
    if code['walk']:
        for i, k in enumerate(('Tint', 'Bond', 'Walk')):
            pins[k] = (node('VectorParameter', -1100, 10200 + 200 * i, parameter_name='Fair' + k, default_value=unreal.LinearColor(0, 0, 0, 0) if k == 'Tint' else unreal.LinearColor(1, 1, 0, 0)), 'RGBA')
    for i, k in enumerate(code['textures']):
        pins[k] = (node('TextureObjectParameter', -1100, 10800 + 200 * i, parameter_name='BaseColorTexture', texture=white, sampler_type=S.SAMPLERTYPE_COLOR) if k == 'bumpMap' else
                   node('TextureObject', -1100, 10800 + 200 * i, texture=assets[k], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR), '')
    e = custom(code['code'], -300, 8000, 'CMOT_FLOAT3', **pins)
    more = []
    for k, t in (('Lie', 'CMOT_FLOAT3'), ('Rough', 'CMOT_FLOAT1'), ('Metal', 'CMOT_FLOAT1')):
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', k)
        o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, t))
        more.append(o)
    e.set_editor_property('additional_outputs', more)
    colour = node('ComponentMask', 0, 8000, r=True, g=True, b=True, a=False)
    join(e, 'return', colour, '')
    m.set_editor_property('tangent_space_normal', False)
    for got, prop in (((colour, ''), P.MP_BASE_COLOR), ((e, 'Lie'), P.MP_NORMAL), ((e, 'Rough'), P.MP_ROUGHNESS), ((e, 'Metal'), P.MP_METALLIC)):
        MEL.connect_material_property(*got, prop)
    if variant.endswith('_Clear'):
        MEL.connect_material_property(custom('return A * F;', -500, 300, 'CMOT_FLOAT1', A=(base, 'A'), F=(factor, 'A')), '', P.MP_OPACITY)
        return
    sees = custom('return lerp(1, O, K);', -500, 1150, 'CMOT_FLOAT1', O=(picture('OcclusionTexture', linear, S.SAMPLERTYPE_LINEAR_COLOR, 1150, second=True), 'R'),
                  K=(node('ScalarParameter', -700, 1250, parameter_name='OcclusionStrength', default_value=1.0), ''))
    MEL.connect_material_property(sees, '', P.MP_AMBIENT_OCCLUSION)


def given(mi, name, record, said):
    """What the web gave one material, on its instance."""
    MEL = unreal.MaterialEditingLibrary
    for k in web_fair33.NUMBERS:
        if k in (record.get('surface') or {}):
            MEL.set_material_instance_scalar_parameter_value(mi, 'Fair' + k.capitalize(), float(record['surface'][k]))
    for k, v in (said['walks'].get(name) or {}).items():
        MEL.set_material_instance_vector_parameter_value(mi, 'Fair' + k, unreal.LinearColor(*v))
