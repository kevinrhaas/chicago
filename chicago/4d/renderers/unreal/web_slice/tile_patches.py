"""The Unreal half of web_patches.py: a material that lays one of the web's surfaces of 1871 and 1904 on what the glTF holds. Called by tile_materials.py."""
import unreal

P, S, M = unreal.MaterialProperty, unreal.MaterialSamplerType, unreal.MaterialEditingLibrary
LIFTED = 'return (C.rgb + Over.a * fmod(floor(round(Steps * 255) / float3(1, 6, 36) + 0.01), 6)) * Over.rgb;'
OUTS = (('Lie', 'CMOT_FLOAT3'), ('Smooth', 'CMOT_FLOAT1'), ('Sky', 'CMOT_FLOAT1'), ('Keep', 'CMOT_FLOAT1'), ('Shine', 'CMOT_FLOAT1'))


def pictures(said, tile_picture):
    """The web's own pictures as textures, one size for all its surfaces: {pin: asset}."""
    got = {}
    for pin, p in said.items():
        if pin == 'WebStrip':
            got[pin] = tile_picture('T_Photo_strip', p['file'])
            ways = {'power_of_two_mode': unreal.TexturePowerOfTwoSetting.PAD_TO_POWER_OF_TWO, 'mip_gen_settings': unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE}
        else:
            got[pin] = tile_picture(f'T_{pin}', p['file'], packing='TC_DEFAULT' if p['mips'] else 'TC_VECTOR_DISPLACEMENTMAP')
            edge = unreal.TextureAddress.TA_WRAP if p['wrap'] else unreal.TextureAddress.TA_CLAMP
            ways = {'address_x': edge, 'address_y': edge, 'filter': unreal.TextureFilter.TF_TRILINEAR if p['smooth'] else unreal.TextureFilter.TF_NEAREST,
                    # A side that is no power of two has no smaller copies: it is stretched, and read by its share all the same.
                    **({'power_of_two_mode': unreal.TexturePowerOfTwoSetting.STRETCH_TO_POWER_OF_TWO} if p['mips'] else {'mip_gen_settings': unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS, 'never_stream': True})}
        for k, v in ways.items():
            got[pin].set_editor_property(k, v)
    return got


def laid(s, assets, node, join, custom, colour, own, uv, rough, more=None, y=10000):
    """One surface of web_patches.py as a node: ((colour, ''), lie, smooth, sky, keep, shine), each (expression, its output)."""
    here, plain = node('WorldPosition', -1700, y), node('TruncateLWC', -1500, y)
    lies = node('VertexNormalWS', -1100, y + 100)
    if s['local']:      # a building's own metres, wherever it stands and however it is turned
        was, here = here, node('TransformPosition', -1600, y, transform_source_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD, transform_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_INSTANCE)
        join(was, '', here, '')
        turned = node('Transform', -900, y + 100, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_INSTANCE)
        join(lies, '', turned, '')
        lies = turned
    join(here, '', plain, '')
    near = node('WorldPosition', -1700, y + 200, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    maps = {pin: (node('TextureObject', -1100, y + 500 + 150 * i, texture=assets[pin], sampler_type=S.SAMPLERTYPE_LINEAR_COLOR), '') for i, pin in enumerate(s['pins'])}
    if s['second']:
        more = {**(more or {}), 'Second': (node('TextureCoordinate', -1100, y + 400, coordinate_index=1), '')}
    e = custom(s['code'], -700, y, 'CMOT_FLOAT3', Colour=(colour, ''), Own=(own, ''), UV=(uv, ''), P=(plain, ''), Near=(near, ''), N=(lies, ''),
               Side=(node('TwoSidedSign', -1100, y + 200), ''), Rough=rough, **(more or {}), **maps)
    outs = []
    for k, t in OUTS:
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', k)
        o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, t))
        outs.append(o)
    e.set_editor_property('additional_outputs', outs)
    first = node('ComponentMask', -400, y, r=True, g=True, b=True, a=False)
    join(e, 'return', first, '')
    return (first, ''), (e, 'Lie'), (e, 'Smooth'), (e, 'Sky'), (e, 'Keep'), (e, 'Shine')


def surface(m, s, assets, blank, node, join, custom, times, picture, placed, factor, own):
    """The whole material. `blank` holds what an instance without a picture of its own shows: white, white_linear, flat."""
    def put(got, prop):
        M.connect_material_property(*got, prop)
    rough, more = (node('ScalarParameter', -1100, 400, parameter_name='RoughnessFactor', default_value=1.0), ''), None
    metal = node('ScalarParameter', -700, 780, parameter_name='MetallicFactor', default_value=0.0)
    # A shop front's corner holds its house's tint, and in its fourth number what of it is above 1 (overOf in tile_capture.js): the family's match is laid on here.
    over = node('VectorParameter', -1500, -100, parameter_name='CornerOver', default_value=unreal.LinearColor(1, 1, 1, 0))
    corner = custom(LIFTED, -1100, -200, 'CMOT_FLOAT3', C=(own, ''), Steps=(node('VertexColor', -1500, -250), 'A'), Over=(over, 'RGBA'))
    if s['whole']:      # it reads its own pictures, each where the web's formula has slid it
        place = node('VectorParameter', -1700, 90, parameter_name='BaseColorTexture_OffsetScale', default_value=unreal.LinearColor(0, 0, 1, 1))
        uv = custom('return UV.xy * At.zw + At.xy;', -1300, 0, 'CMOT_FLOAT2', UV=(node('TextureCoordinate', -1700, 0), ''), At=(place, 'RGBA'))
        bare = custom('return C.rgb;', -1100, 260, 'CMOT_FLOAT3', C=(factor, ''))
        # The engine turned the green of a glTF's relief round as it read it (InterchangeGltfTranslator.cpp); the web reads it as it is, and its loader turns the scale's second number round instead (GLTFLoader.js, a mesh without tangents).
        more = {'Bend': (custom('return float2(K, K);', -1100, 1050, 'CMOT_FLOAT2', K=(node('ScalarParameter', -1300, 1050, parameter_name='NormalScale', default_value=1.0), '')), ''),
                **{pin: (node('TextureObjectParameter', -1100, 1150 + 150 * i, parameter_name=k, texture=blank[b], sampler_type=t), '') for i, (pin, k, b, t) in enumerate((
                    ('Map', 'BaseColorTexture', 'white', S.SAMPLERTYPE_COLOR), ('Bump', 'NormalTexture', 'flat', S.SAMPLERTYPE_NORMAL),
                    ('Packed', 'MetallicRoughnessTexture', 'white_linear', S.SAMPLERTYPE_LINEAR_COLOR), ('Shade', 'OcclusionTexture', 'white_linear', S.SAMPLERTYPE_LINEAR_COLOR))) if pin in s['takes']}}
        colour, lie, smooth, sky, keep, shine = laid(s, assets, node, join, custom, bare, corner, uv, rough, more)
        m.set_editor_property('tangent_space_normal', False)
        put(lie, P.MP_NORMAL)
        put((metal, ''), P.MP_METALLIC)
    else:
        base = picture('BaseColorTexture', blank['white'], S.SAMPLERTYPE_COLOR, 0)
        packed = picture('MetallicRoughnessTexture', blank['white_linear'], S.SAMPLERTYPE_LINEAR_COLOR, 500)
        bare = custom('return B * C.rgb * O;', -900, 0, 'CMOT_FLOAT3', B=(base, 'RGB'), C=(factor, ''), O=(corner, ''))
        colour, lie, smooth, sky, keep, shine = laid(s, assets, node, join, custom, bare, corner, placed['BaseColorTexture'], (times(packed, 'G', *rough, -900, 500), ''))
        put((times(packed, 'B', metal, '', -400, 700), ''), P.MP_METALLIC)
        sees = node('LinearInterpolate', -500, 1150)
        if s['bent']:
            m.set_editor_property('tangent_space_normal', False)
            put(lie, P.MP_NORMAL)
        else:
            lies = node('LinearInterpolate', -500, 950)
            join(node('Constant3Vector', -700, 900, constant=unreal.LinearColor(0, 0, 1, 1)), '', lies, 'A')
            join(picture('NormalTexture', blank['flat'], S.SAMPLERTYPE_NORMAL, 950), 'RGB', lies, 'B')
            join(node('ScalarParameter', -700, 1050, parameter_name='NormalScale', default_value=1.0), '', lies, 'Alpha')
            put((lies, ''), P.MP_NORMAL)
        join(node('Constant', -700, 1120, r=1.0), '', sees, 'A')
        join(picture('OcclusionTexture', blank['white_linear'], S.SAMPLERTYPE_LINEAR_COLOR, 1150, second=True), 'R', sees, 'B')
        join(node('ScalarParameter', -700, 1250, parameter_name='OcclusionStrength', default_value=1.0), '', sees, 'Alpha')
        sky = (times(sees, '', *sky, -300, 1150), '')
    put(colour, P.MP_BASE_COLOR)
    if s['shines']:
        put(shine, P.MP_SPECULAR)
    put(smooth, P.MP_ROUGHNESS)
    put(sky, P.MP_AMBIENT_OCCLUSION)
    if s['cut']:
        put(keep, P.MP_OPACITY_MASK)
    put((node('VectorParameter', -950, 1300, parameter_name='EmissiveFactor', default_value=unreal.LinearColor(0, 0, 0, 1)), ''), P.MP_EMISSIVE_COLOR)
