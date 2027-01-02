"""The sky over a tiled year: a picture on a dome (T-3910, T-4699). Under 1835's closed sky the engine's clouds, marched in
every frame, took 11.2 ms of 20.9, and 2.3 more for the shadow of the deck, which was there only to keep the sun off the ground.

The picture is the web's own sky, brought by the export (`sky/web.gz`) and turned by web_sky.py into the light that looks here as
it looks there. The engine's own sky is still drawn once and caught, for the light it gives: web_sky.light makes of both the sky
light's picture, with the web's clouds for what mirrors it and the engine's light for what stands in it. An export from before
T-4699 has no such picture; then the engine's sky is caught a second time, larger, and stands on the dome itself.

run_tiles.py runs this as an import's last step, with drawing switched on, when the unit `frame/year` was made. The unit's stamp
holds the scene's hour and weather, the web's picture and this file, so another sky makes it anew.

What a visitor could miss: the clouds stand still, and they do not shift against each other for one who flies up.
"""
import json
import os
import subprocess
import time
import traceback
from pathlib import Path

import unreal

JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
HOME, DOME_M = JOB['root'] + '/frame', 60000
CLEAR_OF_HAZE_M = 50000  # the haze over the ground ends short of the web's sky, which has its own: over it the lowest two degrees went dark blue
SIZE = 2048              # of a side of the cube: a view of 90 degrees 1920 wide has a pixel of the picture for each of its own
CLEAR = 30000            # cd/m2: what the picture holds at the sun's place in clear air (1812: 42,000); behind a cloud it is under 20,000
LIGHT_SIZE = 256         # of the sky light's own picture, which has no sun in it: the sun is a light of its own
lib, mel, tools = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary, unreal.AssetToolsHelpers.get_asset_tools()
actors, levels = unreal.get_editor_subsystem(unreal.EditorActorSubsystem), unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)


def caught(name, size, beam, at, disc):
    """The sky seen from the start, as a cube picture of its own. Nothing that stands in the year is in it."""
    drawn_as = beam.get_editor_property('atmosphere_sun_disk_color_scale').copy()      # without copy() it follows the light, and black is put back
    beam.set_editor_property('atmosphere_sun_disk_color_scale', drawn_as if disc else unreal.LinearColor(0, 0, 0, 1))
    target = tools.create_asset('RT_Year_Sky', HOME, unreal.TextureRenderTargetCube, unreal.TextureRenderTargetCubeFactoryNew())
    target.set_editor_property('hdr', True)
    target.set_editor_property('size_x', size)
    eye = actors.spawn_actor_from_class(unreal.SceneCaptureCube, at)
    lens = eye.get_component_by_class(unreal.SceneCaptureComponentCube)
    shows = []
    for what in ('Fog', 'Atmosphere', 'Cloud'):
        flag = unreal.EngineShowFlagsSetting()
        flag.set_editor_property('show_flag_name', what)
        flag.set_editor_property('enabled', True)
        shows.append(flag)
    for k, v in {'texture_target': target, 'capture_every_frame': False, 'capture_on_movement': False, 'always_persist_rendering_state': True,
                 'capture_source': unreal.SceneCaptureSource.SCS_SCENE_COLOR_HDR, 'show_flag_settings': shows,
                 'primitive_render_mode': unreal.SceneCapturePrimitiveRenderMode.PRM_USE_SHOW_ONLY_LIST}.items():
        lens.set_editor_property(k, v)
    for _ in range(6):       # the first ones are drawn while the clouds' own surface is still being built
        lens.capture_scene()
        unreal.AutomationLibrary.finish_loading_before_screenshot()
    lens.capture_scene()
    picture = unreal.RenderingLibrary.render_target_create_static_texture_cube_editor_only(
        target, f'{HOME}/{name}', unreal.TextureCompressionSettings.TC_HDR_COMPRESSED, unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
    export = unreal.AssetExportTask()
    export.object, export.filename, export.automated, export.prompt, export.replace_identical = target, str(Path(JOB['sky_result']).with_name(name + '.hdr')), True, False, True
    kept = unreal.Exporter.run_asset_export_task(export)
    actors.destroy_actor(eye)
    beam.set_editor_property('atmosphere_sun_disk_color_scale', drawn_as)
    lib.delete_loaded_asset(target)
    if not picture or not kept:
        raise RuntimeError(f'{name}: no picture came of the sky')
    return picture


def dome_look(picture, sun_shows):
    look = tools.create_asset('M_Year_Sky', HOME, unreal.Material, unreal.MaterialFactoryNew())
    for k, v in (('shading_model', unreal.MaterialShadingModel.MSM_UNLIT), ('two_sided', True), ('is_sky', True)):
        look.set_editor_property(k, v)
    here, eye, way, seen = (mel.create_material_expression(look, c, x, y) for c, x, y in (
        (unreal.MaterialExpressionWorldPosition, -900, 0), (unreal.MaterialExpressionCameraPositionWS, -900, 200),
        (unreal.MaterialExpressionSubtract, -700, 0), (unreal.MaterialExpressionTextureSampleParameterCube, -400, 0)))
    for k, v in (('texture', picture), ('sampler_type', unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR), ('parameter_name', 'Sky')):
        seen.set_editor_property(k, v)
    joined = [mel.connect_material_expressions(here, '', way, 'A'), mel.connect_material_expressions(eye, '', way, 'B'),
              mel.connect_material_expressions(way, '', seen, 'UVs')]
    light = seen
    if sun_shows:      # the picture cannot hold the light of the sun's disc: where it stands in clear air the engine's own is added, and glows
        disc, light = mel.create_material_expression(look, unreal.MaterialExpressionSkyAtmosphereLightDiskLuminance, -400, 300), mel.create_material_expression(look, unreal.MaterialExpressionCustom, -100, 100)
        pins = [unreal.CustomInput() for _ in range(2)]
        for pin, name in zip(pins, ('Sky', 'Disc')):
            pin.set_editor_property('input_name', name)
        for k, v in (('code', f'return Sky + (max(Sky.r, max(Sky.g, Sky.b)) > {CLEAR} ? Disc : 0);'),
                     ('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3), ('inputs', pins)):
            light.set_editor_property(k, v)
        joined += [mel.connect_material_expressions(seen, 'RGB', light, 'Sky'), mel.connect_material_expressions(disc, '', light, 'Disc')]
    joined.append(mel.connect_material_property(light, '' if sun_shows else 'RGB', unreal.MaterialProperty.MP_EMISSIVE_COLOR))
    if not all(joined):
        raise RuntimeError(f"the dome's surface did not go together: {joined}")
    mel.recompile_material(look)
    return look


def brought(name, size):
    """A picture web_sky.py wrote, as a texture of the year: half floats packed four to one, and the dome's with smaller copies of itself, since 75 rows lie in a degree at the horizon."""
    task = unreal.AssetImportTask()
    for k, v in dict(filename=str(Path(JOB['sky_result']).with_name(name + '.dds')), destination_path=HOME, destination_name=name, automated=True, save=False, replace_existing=True).items():
        task.set_editor_property(k, v)
    tools.import_asset_tasks([task])
    got = unreal.load_asset(f'{HOME}/{name}')
    if not isinstance(got, unreal.TextureCube if size is None else unreal.Texture2D) or (size and [got.blueprint_get_size_x(), got.blueprint_get_size_y()] != size):
        raise RuntimeError(f'{name} did not become the texture it is')
    for k, v in (('srgb', False), ('compression_settings', unreal.TextureCompressionSettings.TC_HDR_COMPRESSED), ('never_stream', True),
                 ('mip_gen_settings', unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS if size is None else unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE)):
        got.set_editor_property(k, v)
    if size:
        got.set_editor_property('address_x', unreal.TextureAddress.TA_WRAP)
        got.set_editor_property('address_y', unreal.TextureAddress.TA_CLAMP)
    return got


def web_look(picture, sky):
    """The web's own sky on the dome. The picture is laid out as the web lays out its clouds (web_sky.py); over it the sun's disc, as Sky.js draws it."""
    look = tools.create_asset('M_Year_Sky', HOME, unreal.Material, unreal.MaterialFactoryNew())
    for k, v in (('shading_model', unreal.MaterialShadingModel.MSM_UNLIT), ('two_sided', True), ('is_sky', True)):
        look.set_editor_property(k, v)
    here, eye, seen, light = (mel.create_material_expression(look, c, x, y) for c, x, y in (
        (unreal.MaterialExpressionWorldPosition, -700, 0), (unreal.MaterialExpressionCameraPositionWS, -700, 200), (unreal.MaterialExpressionTextureObject, -700, 400), (unreal.MaterialExpressionCustom, -300, 0)))
    seen.set_editor_property('texture', picture)
    seen.set_editor_property('sampler_type', unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
    pins = [unreal.CustomInput() for _ in range(3)]
    for pin, name in zip(pins, ('Here', 'Eye', 'Sky')):
        pin.set_editor_property('input_name', name)
    f, sun = (lambda *v: ', '.join(f'{x:.9g}' for x in v)), sky['sun']
    code = f"""float3 d = normalize(Here - Eye);
float2 uv = float2(atan2(d.x, -d.y) / 6.28318530718 + 0.5, 1 - sqrt(saturate((asin(clamp(d.z, -1, 1)) - ({f(sky['lowest'])})) / (1.57079632679 - ({f(sky['lowest'])})))));
float2 dx = ddx(uv), dy = ddy(uv);      // north round by the east to north again: the step across the seam is no step
dx.x -= round(dx.x);
dy.x -= round(dy.x);
float3 lit = Texture2DSampleGrad(Sky, SkySampler, uv, dx, dy).rgb;
float3 off = d - normalize(float3({f(*sun['toward'])}));      // a cosine this near to 1 is too coarse for a disc's edge
lit = lerp(lit, float3({f(*sun['light'])}), 1 - smoothstep({f(1 - sun['from_cos'] - sun['over'])}, {f(1 - sun['from_cos'])}, 0.5 * dot(off, off)));
return lit * {f(2.0 ** sky['ev100'])};"""
    for k, v in (('code', code), ('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3), ('inputs', pins)):
        light.set_editor_property(k, v)
    joined = [mel.connect_material_expressions(a, '', light, b) for a, b in ((here, 'Here'), (eye, 'Eye'), (seen, 'Sky'))] + [mel.connect_material_property(light, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)]
    if not all(joined):
        raise RuntimeError(f"the dome's surface did not go together: {joined}")
    mel.recompile_material(look)
    return look


def run():
    if not levels.load_level(JOB['level']):
        raise RuntimeError(f"{JOB['level']} did not open")
    mine = {a.get_actor_label(): a for a in actors.get_all_level_actors() if unreal.Name('unit:frame/year') in a.get_editor_property('tags')}
    deck, sun, fill, start = (mine[f'Year_{n}'] for n in ('Clouds', 'Sun', 'SkyLight', 'Start'))
    beam, hides = sun.light_component, JOB['sky_rule']['hides_sun']
    at = start.get_actor_location()
    web = JOB.get('web_sky')
    soft = caught('T_Year_SkyLight', LIGHT_SIZE, beam, at, False)      # the engine's own sky: the light everything in the year was judged in
    if web:
        seen = brought('T_Year_WebSky', web['size'])
        subprocess.run([JOB['python'], str(Path(__file__).with_name('web_sky.py')), os.environ['TILES_JOB']], check=True, env={k: v for k, v in os.environ.items() if not k.startswith('PYTHON')})
        lib.delete_loaded_asset(soft)
        soft, look = brought('T_Year_WebLight', None), web_look(seen, web)
    else:
        unreal.log_warning("CHICAGO_SKY this export carries no sky of the web's: the engine's own clouds are drawn")
        seen = caught('T_Year_Sky', SIZE, beam, at, True)
        look = dome_look(seen, not hides)
    dome = actors.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0))
    dome.set_actor_label('Year_SkyDome')
    dome.set_folder_path(sun.get_folder_path())
    dome.set_editor_property('tags', sun.get_editor_property('tags'))
    dome.set_editor_property('is_spatially_loaded', False)
    ball, body = unreal.load_asset('/Engine/EngineSky/SM_SkySphere'), dome.static_mesh_component
    body.set_static_mesh(ball)
    body.set_material(0, look)
    dome.set_actor_scale3d(unreal.Vector(*[DOME_M * 100 / ball.get_bounds().sphere_radius] * 3))
    for k, v in {'cast_shadow': False, 'affect_dynamic_indirect_lighting': False, 'affect_distance_field_lighting': False, 'visible_in_ray_tracing': False}.items():
        body.set_editor_property(k, v)      # the sky's light comes from the sky light alone, once
    body.set_collision_enabled(unreal.CollisionEnabled.NO_COLLISION)
    deck.get_component_by_class(unreal.VolumetricCloudComponent).set_editor_property('visible', False)     # it stays, unseen: live clouds are one switch away
    fill.light_component.set_editor_property('source_type', unreal.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP)
    fill.light_component.set_editor_property('cubemap', soft)
    beam.set_editor_property('cast_cloud_shadows', False)
    if web:
        mine['Year_Haze'].component.set_editor_property('fog_cutoff_distance', CLEAR_OF_HAZE_M * 100.0)
    if hides:      # it lights the air, and nothing that stands in the year
        beam.set_editor_property('lighting_channels', unreal.LightingChannels(channel0=False, channel1=True, channel2=False))
    packs = {o.get_package().get_name(): o.get_package() for o in (seen, soft, look, dome, deck, sun, fill, mine['Year_Haze'])}
    if not unreal.EditorLoadingAndSavingUtils.save_packages(list(packs.values()), False):
        raise RuntimeError('a package of the sky could not be saved')
    return sorted(packs)


t0, said = time.time(), {'packages': [], 'error': None}
try:
    said['packages'] = run()
except Exception:
    said['error'] = traceback.format_exc()[-1200:]
said['seconds'] = round(time.time() - t0, 1)
Path(JOB['sky_result']).write_text(json.dumps(said, indent=1))
