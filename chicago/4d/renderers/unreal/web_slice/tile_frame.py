"""The light and exposure of a tiled year, by its own hour (T-3910).

import_tiles.py calls this for the unit `frame/year` alone, and that unit's stamp alone covers
this file, slice_rules.py and web_light.py (run_tiles.py `frame_digest`): a change of light brings
in one small unit, not a year of tiles. The light is the slices' own (slice_rules.daylight), and so
is the local exposure, dress_slice.py's: an eye sees into an elm's shade that one exposure for
the whole frame leaves black. The exposure itself is fixed, as the web's is (web_light.py).
"""
import json
import math
import os
from pathlib import Path

import unreal

import slice_rules as rules
import web_light

HIGHLIGHT, SHADE = 0.8, 0.6   # how much of the bright and the dark contrast is kept


def clouds(sky):
    """The year's own copy of the engine's cloud surface, with this sky's cover. It lives in the year's folder, so a swap carries it."""
    home, lib = json.loads(Path(os.environ['TILES_JOB']).read_text())['root'] + '/frame', unreal.EditorAssetLibrary
    path = f'{home}/M_Year_Clouds'
    look = unreal.load_asset(path) if lib.does_asset_exist(path) else unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        'M_Year_Clouds', home, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    edit = unreal.MaterialEditingLibrary
    edit.set_material_instance_parent(look, unreal.load_asset('/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst'))   # its parent holds no pictures, so no clouds
    for k, v in (('Cloud_GlobalCoverage', sky['cover']), ('Cloud_GlobalDensity', sky['density'])):
        edit.set_material_instance_scalar_parameter_value(look, k, v)
    edit.update_material_instance(look)
    return look


def frame(scene, put, looking):
    """The year's light, air and start. `put(class, label, at, rotation)` stands one actor."""
    s = scene.get('sun') or [0.3, 0.8, 0.5]
    named, sky, said_by = rules.sky_of(scene)
    # One exposure for every weather and every view, as the web has it (web_light.py): a dull day looks dull. `ground_lux` is a clear day's.
    high = rules.sun_elevation(scene)
    day = {**rules.daylight(high), 'sky': named, 'sky_from': said_by}
    day.update(dict.fromkeys(('ev100', 'ev100_min', 'ev100_max'), web_light.exposure(high, day['ground_lux'])))
    sun = put(unreal.DirectionalLight, 'Sun', (0, 100, 0), looking(-s[0], -s[1], -s[2]))
    light = sun.light_component
    light.set_mobility(unreal.ComponentMobility.MOVABLE)
    light.set_intensity(day['sun_lux'])
    light.set_editor_property('light_source_angle', 0.53)
    light.set_editor_property('atmosphere_sun_light', True)
    light.set_editor_property('cast_cloud_shadows', sky['hides_sun'])
    fill = put(unreal.SkyLight, 'SkyLight', (0, 10, 0))
    fill.light_component.set_mobility(unreal.ComponentMobility.MOVABLE)
    # The hour and the weather stand still in a year, so the sky is caught once, when the level opens. Caught again
    # and again, every 16th frame drew the clouds into it and took 16 ms longer (1904, M5 Max, 1920x1080).
    # What changes the hour, the weather or the clouds later must call Recapture Sky on this light.
    fill.light_component.set_editor_property('real_time_capture', False)
    fill.light_component.set_editor_property('source_type', unreal.SkyLightSourceType.SLS_CAPTURED_SCENE)
    fill.light_component.set_editor_property('intensity', rules.SKY_LIGHT)
    fog = put(unreal.ExponentialHeightFog, 'Haze')
    fog.component.set_editor_property('fog_density', 0.0015)
    post = put(unreal.PostProcessVolume, 'Exposure')
    post.set_editor_property('unbound', True)
    pp = post.get_editor_property('settings')
    for k, v in {'auto_exposure_method': unreal.AutoExposureMethod.AEM_HISTOGRAM, 'auto_exposure_bias': 0.0,
                 'auto_exposure_min_brightness': day['ev100_min'], 'auto_exposure_max_brightness': day['ev100_max'],
                 'local_exposure_highlight_contrast_scale': HIGHLIGHT, 'local_exposure_shadow_contrast_scale': SHADE,
                 **({'lumen_max_roughness_to_trace_reflections': rules.MIRRORS_UNTIL[scene['id']]} if scene['id'] in rules.MIRRORS_UNTIL else {})}.items():
        pp.set_editor_property('override_' + k, True)
        pp.set_editor_property(k, v)
    post.set_editor_property('settings', pp)
    at = scene['places'][0]
    yaw = math.radians(scene['spawn']['yaw_deg'])   # a compass bearing: 0 north, 90 east
    start = put(unreal.PlayerStart, 'Start', (at['e'], at['height'] + 1.0, -at['n']), looking(math.sin(yaw), 0, -math.cos(yaw)))
    air = put(unreal.SkyAtmosphere, 'Sky')
    deck = put(unreal.VolumetricCloud, 'Clouds')
    look = clouds(sky)
    deck.get_component_by_class(unreal.VolumetricCloudComponent).set_editor_property('material', look)
    return [sun, fill, fog, post, start, air, deck, look], day
