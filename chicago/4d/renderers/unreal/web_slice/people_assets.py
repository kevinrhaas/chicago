"""The engine's assets of a joined person (join_people.py): three surfaces shared by everybody, and for each person or dress one
mesh with its farther levels, its pictures and its movements. For import_people.py (the test) and import_life.py (a year).

What the Instanced Skinned Mesh component needs, each of which fails without an error in the picture when it is missing:
  1  one mesh for each dress, with its farther levels imported onto the same skeleton;
  2  Optimize for Instancing on every level's build settings, or the movements are refused and no level ever changes;
  3  "used with instanced skinned meshes" on the materials, or a packaged app draws the grey default material;
  4  an Anim Sequence Transform Provider asset that names the mesh and its movements. Their data is made when it is cooked.

A copy of a dress can bring colours of its own, as numbers of its instance (life_year.py packs them in this order): three that
multiply the skin, three of the hair, then three for each garment in the order of its number in the mesh's second picture
coordinate. A colour below nought, or a copy that brings no numbers, leaves what the dress's own pictures show. A garment with a
colour is painted plain with it, as the web does.
"""
from pathlib import Path

import unreal

import gltf_import

lib, mel, tools = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary, unreal.AssetToolsHelpers.get_asset_tools()
skeletal = unreal.get_editor_subsystem(unreal.SkeletalMeshEditorSubsystem)
P, S = unreal.MaterialProperty, unreal.MaterialSamplerType
SKIN, HAIR, GARMENTS = 0, 3, 6      # where each begins among a person's numbers
OWN = {     # what stands between a picture and the colour that is seen; GetPerInstanceCustomData is the engine's own
    'skin': ('Tint', SKIN, 1, 'return Picture * Tint;'),
    'hair': ('Own', HAIR, -1, 'return Picture * Gain * (Own.r < 0 ? Hair : Own);'),
    'cloth': ('First', GARMENTS, -1, f"""int n = int(Whose.x * 16) - 1;
if (n < 0) return Picture;
n = {GARMENTS} + n * 3;
float3 own = float3(GetPerInstanceCustomData(Parameters, n, -1), GetPerInstanceCustomData(Parameters, n + 1, -1), GetPerInstanceCustomData(Parameters, n + 2, -1));
return own.r < 0 ? Picture : own;"""),
}

# The web gives skin the sky's light 2.1 times (human-skin.js SKIN.environment); without it a face stands in the shade of its own coat.
# The engine has no such number for a surface, so what is missing is added as light of its own: the level's sky light from the side
# the skin faces (the engine's own sum, GetSkySHDiffuse), so it is as bright as the day is and goes out with it.
SKY_ON_SKIN = 2.1
SKY = f"""float4 n = float4(Faces, 1), b = n.xyzz * n.yzzx;
float3 sky = float3(dot(View.SkyIrradianceEnvironmentMap[0], n), dot(View.SkyIrradianceEnvironmentMap[1], n), dot(View.SkyIrradianceEnvironmentMap[2], n))
 + float3(dot(View.SkyIrradianceEnvironmentMap[3], b), dot(View.SkyIrradianceEnvironmentMap[4], b), dot(View.SkyIrradianceEnvironmentMap[5], b))
 + View.SkyIrradianceEnvironmentMap[6].xyz * (n.x * n.x - n.y * n.y);
return Skin * max(0, sky) * View.SkyLightColor.rgb * {SKY_ON_SKIN - 1:.3f};"""


def surface(home, kind):
    """The surface all the skin, cloth or hair wears. Each dress hangs its own pictures in it."""
    name = f'M_Person_{kind.title()}'
    if lib.does_asset_exist(f'{home}/{name}'):
        return unreal.load_asset(f'{home}/{name}')
    m = tools.create_asset(name, home, unreal.Material, unreal.MaterialFactoryNew())
    for k, v in (('used_with_skeletal_mesh', True), ('used_with_instanced_skinned_mesh', True), ('two_sided', True),
                 ('blend_mode', unreal.BlendMode.BLEND_MASKED if kind == 'hair' else unreal.BlendMode.BLEND_OPAQUE)):
        m.set_editor_property(k, v)
    if kind == 'hair':
        m.set_editor_property('opacity_mask_clip_value', .25)
    if kind == 'skin':        # as materials.py lights the slices' figures
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_SUBSURFACE_PROFILE)

    def node(cls, x, y, **props):
        n = mel.create_material_expression(m, getattr(unreal, 'MaterialExpression' + cls), x, y)
        for k, v in props.items():
            n.set_editor_property(k, v)
        return n

    def join(a, out, b, into):
        if not mel.connect_material_expressions(a, out, b, into):
            raise RuntimeError(f'{name}: {a.get_name()} did not join {into}')
    white = '/InterchangeAssets/gltf/Textures/'
    colour = node('TextureSampleParameter2D', -900, 0, parameter_name='Colour', texture=unreal.load_asset(white + 'T_White_srgb'), sampler_type=S.SAMPLERTYPE_COLOR)
    rough = node('TextureSampleParameter2D', -900, 300, parameter_name='Rough', texture=unreal.load_asset(white + 'T_White_Linear'), sampler_type=S.SAMPLERTYPE_LINEAR_COLOR)
    times = node('Multiply', -300, 400)
    join(rough, 'G', times, 'A')
    join(node('ScalarParameter', -900, 600, parameter_name='RoughnessFactor', default_value=1.0), '', times, 'B')
    own, first, otherwise, code = OWN[kind]
    feeds = {'Picture': (colour, 'RGB'),
             own: (node('PerInstanceCustomData3Vector', -900, 750, data_index=first, const_default_value=unreal.LinearColor(otherwise, otherwise, otherwise, 1)), '')}
    if kind == 'hair':
        feeds['Hair'] = node('VectorParameter', -900, 900, parameter_name='Hair', default_value=unreal.LinearColor(.1, .06, .04, 1)), ''
        feeds['Gain'] = node('ScalarParameter', -900, 1050, parameter_name='Gain', default_value=1.0), ''
    if kind == 'cloth':
        feeds['Whose'] = node('TextureCoordinate', -900, 900, coordinate_index=1), ''

    def custom(y, code, feeds):
        does, pins = node('Custom', -500, y, code=code, output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT3), []
        for k in feeds:
            pins.append(unreal.CustomInput())
            pins[-1].set_editor_property('input_name', k)
        does.set_editor_property('inputs', pins)
        for k, (n, out) in feeds.items():
            join(n, out, does, k)
        return does
    seen = custom(0, code, feeds)
    ends = [(seen, '', P.MP_BASE_COLOR), (times, '', P.MP_ROUGHNESS), *([(colour, 'A', P.MP_OPACITY_MASK)] if kind == 'hair' else []),
            *([(custom(200, SKY, {'Skin': (seen, ''), 'Faces': (node('VertexNormalWS', -900, 1050), '')}), '', P.MP_EMISSIVE_COLOR)] if kind == 'skin' else [])]
    if not all([mel.connect_material_property(*e) for e in ends]):
        raise RuntimeError(f'{name} did not go together')
    mel.recompile_material(m)
    lib.save_loaded_asset(m)
    return m


def person(who, joined, root, masters):
    """One line of join_people.py's people.json, whose files lie in `joined`, as assets in <root>/<name>."""
    name = who['person']
    home = f'{root}/{name}'
    if lib.does_asset_exist(f'{home}/{name}_Movements'):        # made last, so this person is whole
        moves = unreal.load_asset(f'{home}/{name}_Movements')
        return moves.get_editor_property('skinned_asset'), moves
    lib.delete_directory(home)
    task = unreal.AssetImportTask()
    for k, v in (('filename', str(Path(joined) / (name + '.glb'))), ('destination_path', home), ('automated', True), ('save', True), ('options', gltf_import.options())):
        task.set_editor_property(k, v)
    tools.import_asset_tasks([task])
    got = [unreal.load_asset(p) for p in lib.list_assets(home, recursive=True, include_folder=False)]
    meshes = [o for o in got if isinstance(o, unreal.SkeletalMesh)]
    plays = {o.get_name(): o for o in got if isinstance(o, unreal.AnimSequence)}
    pictures = {o.get_name(): o for o in got if isinstance(o, unreal.Texture2D)}
    if len(meshes) != 1:
        raise RuntimeError(f'{name}: {len(meshes)} meshes came in, not one: {[o.get_name() for o in got]}')
    mesh = meshes[0]
    for level in (1, 2):
        if skeletal.import_lod(mesh, level, str(Path(joined) / f'{name}.lod{level}.glb')) != level:
            raise RuntimeError(f'{name}: level {level} did not come in')
    # Most of the cloth picture is small squares of one colour each. A streamed picture comes in at the size the nearest
    # person's map needs, which for a square is next to nothing, and then the coat takes its neighbours' colours.
    for kind in ('cloth', 'cloth_rough', 'hair'):
        pictures[f'{name}_{kind}'].set_editor_property('never_stream', True)
        lib.save_loaded_asset(pictures[f'{name}_{kind}'])
    looks = []
    for slot in mesh.get_editor_property('materials'):
        kind = str(slot.get_editor_property('material_slot_name'))
        look = tools.create_asset(f'MI_{name}_{kind}', home, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        mel.set_material_instance_parent(look, masters[kind])
        mel.set_material_instance_texture_parameter_value(look, 'Colour', pictures[f'{name}_{kind}'])
        if kind == 'cloth':
            rough = pictures[f'{name}_cloth_rough']
            rough.set_editor_property('srgb', False)
            rough.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_MASKS)
            lib.save_loaded_asset(rough)
            mel.set_material_instance_texture_parameter_value(look, 'Rough', rough)
        else:
            mel.set_material_instance_scalar_parameter_value(look, 'RoughnessFactor', {'skin': .68, 'hair': .65}[kind])
        if kind == 'hair':
            mel.set_material_instance_vector_parameter_value(look, 'Hair', unreal.LinearColor(*who['hair'], 1))
            mel.set_material_instance_scalar_parameter_value(look, 'Gain', who['hair_gain'])
        mel.update_material_instance(look)
        lib.save_loaded_asset(look)
        slot.set_editor_property('material_interface', look)
        looks.append(slot)
    mesh.set_editor_property('materials', looks)
    for level in range(skeletal.get_lod_count(mesh)):
        build = skeletal.get_lod_build_settings(mesh, level)
        build.set_editor_property('optimize_for_instancing', True)
        skeletal.set_lod_build_settings(mesh, level, build)
    lib.save_loaded_asset(mesh, only_if_is_dirty=False)
    factory = unreal.TransformProviderDataFactory()
    factory.set_editor_property('provider_data_class', unreal.AnimSequenceTransformProviderData)
    moves = tools.create_asset(f'{name}_Movements', home, unreal.AnimSequenceTransformProviderData, factory)
    listed = []
    for clip in who['clips']:
        q = unreal.AnimSequenceTransformProviderSequence()
        q.set_editor_property('sequence', next(o for n, o in plays.items() if n.endswith('_' + clip)))      # Interchange puts the mesh's name before the clip's
        listed.append(q)
    moves.set_editor_property('skinned_asset', mesh)
    moves.set_editor_property('sequences', listed)
    lib.save_loaded_asset(moves, only_if_is_dirty=False)
    return mesh, moves


def told(mesh, moves):
    """What the saved assets hold, read back."""
    return {'person': mesh.get_name(), 'slots': [f"{s.get_editor_property('material_slot_name')}: {s.get_editor_property('material_interface').get_name()}" for s in mesh.get_editor_property('materials')],
            'levels': [{'vertices': skeletal.get_num_verts(mesh, i), 'sections': skeletal.get_num_sections(mesh, i),
                        'optimize_for_instancing': skeletal.get_lod_build_settings(mesh, i).get_editor_property('optimize_for_instancing')} for i in range(skeletal.get_lod_count(mesh))],
            'plays': [round(q.get_editor_property('sequence').get_play_length(), 3) for q in moves.get_editor_property('sequences')]}
