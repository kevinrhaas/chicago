"""The ground plants of a year: the one actor that holds an empty instanced mesh for each shared shape.

Run by run_tiles.py as an editor commandlet over the staging copy, with TILES_JOB=<job.json>. The plants
themselves are packed files beside the project's other data; Source/Chicago4D/ChicagoPlants.cpp stands up
those near the visitor in these meshes. The surfaces they wear are the year's leaves with the light flora.js
sends through a blade, and belong to this unit too. Only the packages made here are saved.
"""
import json
import os
import time
from pathlib import Path

import unreal

t0 = time.time()
JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
YEAR, ROOT = JOB['year'], JOB['root']
UNIT = 'plants/year'
HOME = f'{ROOT}/plants'
MEL, P = unreal.MaterialEditingLibrary, unreal.MaterialProperty
GLOW_MOST = JOB['glow_most']      # none in an older export, whose corners say nothing of light: its plants keep the year's leaves
errors = []
# flora.js's `chiExtra`, term by term, with its LEAF numbers. A blade is a thin skin: what comes through it and round it is
# many times what it reflects, and that is what makes a sunlit prairie bright. The web gives it no shade, under trees and
# under cloud alike, and neither does this. `Shows` is the root of the corner's share of GLOW_MOST (flora_corridor.js `glows`).
# Unreal's picture stands lighter than the web's, most of all under trees and cloud, where the eye opens to the shade and this light
# has none. Whole, it glared: the river bank of 1835 stood at 2.7 times the web's green, 1812's grass under trees at 2.5, in the sun
# at 1.4. This share is set by those pictures, not measured from a leaf.
GLOW_SHARE = 0.55
GLOW = """
float nl = dot(N, L);
float ahead = pow(saturate(dot(V, -L) * 0.5 + 0.5), 3.2);
float3 hue = Own / max(max(Own.r, Own.g), max(Own.b, 1e-4));
float open = Shows * Shows * GLOW_MOST;
float3 filtered = hue * float3(0.66, 1.0, 0.42) * open;
float3 extra = Sun * (0.74 * max(-nl, 0) * (0.42 + 0.58 * ahead) + 0.34 * max(nl, 0)) * filtered + PI * Sky * 0.05 * filtered;
float3 h = normalize(L + V);
float edge = 0.035 + 0.965 * pow(1 - saturate(dot(V, h)), 5);
extra += Sun * pow(max(dot(N, h), 0), 38) * edge * 0.85 * step(0, nl) * open;
return GLOW_SHARE * extra * Skin;
"""


# The far prairie's clumps (flora.js, plantMaterial with `billboard`, and `chiFade`): each turns its face to the visitor round its own
# root, and shows on a ring of its own, coming and going over 8 m grain by grain. Outside its ring it is folded to a point.
FADE_M = 8
RING = 'float2 To = (Cam - O).xy; float D = length(To) / 100;\n'
TURNED = 'float2 A = normalize(F.xy), B = To / max(length(To), 1); float C = dot(A, B), S = A.x * B.y - A.y * B.x;\n'
FAR_STANDS = RING + 'if (D >= Out || D <= In) return O - P;\n' + TURNED + 'float2 R = (P - O).xy; return float3(C * R.x - S * R.y - R.x, S * R.x + C * R.y - R.y, 0);'
FAR_FACES = RING + TURNED + 'return float3(C * N.x - S * N.y, S * N.x + C * N.y, N.z) * Side;'
FAR_FADES = RING + f'return saturate((Out - D) / {FADE_M}) * saturate((D - In) / {FADE_M});'
DITHER = '/Engine/Functions/Engine_MaterialFunctions02/Utility/DitherTemporalAA'


def fresh(was, name):
    """A copy that belongs to this unit."""
    lib, path = unreal.EditorAssetLibrary, f'{HOME}/{name}'
    if lib.does_asset_exist(path):
        lib.delete_asset(path)
    made = lib.duplicate_asset(was, path)
    if made is None:
        raise RuntimeError(f'{was} cannot be copied for the plants')
    return made


def sward():
    """The year's leaves with flora.js's own two lights: what a plain matt sheet sends back, and `chiExtra`. The stand-ins
    M_Year_Leaves has for the second (light from behind, daylight handed on inside a crown) go, or it would count twice."""
    m = fresh(f'{ROOT}/surfaces/M_Year_Leaves', 'M_Year_Sward')
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_DEFAULT_LIT)
    kept = MEL.get_material_property_input_node(m, P.MP_BASE_COLOR)      # colour x what a leaf keeps of it
    whole = MEL.get_inputs_for_material_expression(m, kept)[0]
    MEL.connect_material_property(whole, '', P.MP_BASE_COLOR)

    def node(cls, y, **props):
        n = MEL.create_material_expression(m, getattr(unreal, 'MaterialExpression' + cls), 900, y)
        for k, v in props.items():
            n.set_editor_property(k, v)
        return n

    def join(a, out, b, into):
        if not MEL.connect_material_expressions(a, out, b, into):
            errors.append(f'M_Year_Sward: {a.get_name()} did not join {into}')
    corner, own, sky = node('VertexColor', 100), node('Multiply', 200), node('SkyLightEnvMapSample', 400)
    join(corner, '', own, 'A')
    join(node('PerInstanceCustomData3Vector', 250, data_index=0, const_default_value=unreal.LinearColor(1, 1, 1, 1)), '', own, 'B')
    join(node('Constant3Vector', 450, constant=unreal.LinearColor(0, 0, 1, 1)), '', sky, 'Direction')
    join(node('Constant', 500, r=1.0), '', sky, 'Roughness')
    skin = node('TextureSampleParameter2D', 300, parameter_name='BaseColorTexture', texture=MEL.get_material_default_texture_parameter_value(m, 'BaseColorTexture'))
    feeds = {'Own': (own, ''), 'Shows': (corner, 'A'), 'Skin': (skin, 'RGB'), 'Sky': (sky, ''), 'Sun': (node('AtmosphericLightColor', 600), ''),
             'L': (node('AtmosphericLightVector', 650), ''), 'V': (node('CameraVectorWS', 700), ''), 'N': (node('PixelNormalWS', 750), '')}
    glow = node('Custom', 800, code=GLOW.replace('GLOW_MOST', str(float(GLOW_MOST))).replace('GLOW_SHARE', str(GLOW_SHARE)), output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    pins = []
    for k in feeds:
        pins.append(unreal.CustomInput())
        pins[-1].set_editor_property('input_name', k)
    glow.set_editor_property('inputs', pins)
    for k, (n, out) in feeds.items():
        join(n, out, glow, k)
    MEL.connect_material_property(glow, '', P.MP_EMISSIVE_COLOR)
    MEL.recompile_material(m)
    return m


def far_sward():
    """M_Year_Sward for the clumps of the far prairie: custom data 3 and 4 are the metres to which and from which each shows."""
    m = fresh(blade.get_path_name(), 'M_Year_Sward_Far')
    m.set_editor_property('tangent_space_normal', False)
    m.set_editor_property('max_world_position_offset_displacement', 600.0)      # or a clump that has turned is culled by the box it had before

    def node(cls, y, **props):
        n = MEL.create_material_expression(m, getattr(unreal, 'MaterialExpression' + cls), 1500, y)
        for k, v in props.items():
            n.set_editor_property(k, v)
        return n

    def join(a, out, b, into):
        if not MEL.connect_material_expressions(a, out, b, into):
            errors.append(f'M_Year_Sward_Far: {a.get_name()} did not join {into}')

    def plain(a, y):
        n = node('TruncateLWC', y)
        join(a, '', n, '')
        return n

    def custom(code, y, out, **feeds):
        n, pins = node('Custom', y, code=code, output_type=getattr(unreal.CustomMaterialOutputType, out)), []
        for k in feeds:
            pins.append(unreal.CustomInput())
            pins[-1].set_editor_property('input_name', k)
        n.set_editor_property('inputs', pins)
        for k, a in feeds.items():
            join(a, '', n, k)
        return n
    root = node('TransformPosition', 100, transform_source_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_INSTANCE, transform_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD)
    join(node('Constant3Vector', 50, constant=unreal.LinearColor(0, 0, 0, 1)), '', root, '')
    face = node('Transform', 200, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_INSTANCE, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
    join(node('Constant3Vector', 150, constant=unreal.LinearColor(0, 1, 0, 1)), '', face, '')
    ring = {'O': plain(root, 300), 'Cam': plain(node('CameraPositionWS', 350), 400), 'Out': node('PerInstanceCustomData', 450, data_index=3, const_default_value=1e6), 'In': node('PerInstanceCustomData', 500, data_index=4, const_default_value=0.0)}
    turned = {k: ring[k] for k in ('O', 'Cam')}
    where = plain(node('WorldPosition', 550, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS), 600)
    MEL.connect_material_property(custom(FAR_STANDS, 700, 'CMOT_FLOAT3', F=face, P=where, **ring), '', P.MP_WORLD_POSITION_OFFSET)
    MEL.connect_material_property(custom(FAR_FACES, 800, 'CMOT_FLOAT3', F=face, N=node('VertexNormalWS', 750), Side=node('TwoSidedSign', 780), **turned), '', P.MP_NORMAL)
    grain, cut = node('MaterialFunctionCall', 950), node('Multiply', 1000)
    if not grain.set_material_function(unreal.load_asset(DITHER)):
        errors.append(f'{DITHER} is not there')
    join(custom(FAR_FADES, 900, 'CMOT_FLOAT1', **ring), '', grain, 'Alpha Threshold')
    join(MEL.get_material_property_input_node(m, P.MP_OPACITY_MASK), '', cut, 'A')
    join(grain, '', cut, 'B')
    MEL.connect_material_property(cut, '', P.MP_OPACITY_MASK)
    MEL.recompile_material(m)
    return m


def dressed(was, far):
    """The same surface as this unit's own, hung from M_Year_Sward, or from the far prairie's."""
    name = was.get_name() + ('_Far' if far else '')
    if name not in worn:
        mi = worn[name] = fresh(was.get_path_name(), name)
        MEL.set_material_instance_parent(mi, clump if far else blade)
        MEL.update_material_instance(mi)
    return worn[name]


if not unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level(JOB['level']):
    raise RuntimeError('no level for ' + YEAR)
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
parts = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
found = unreal.SubobjectDataBlueprintFunctionLibrary

holder = actors.spawn_actor_from_class(unreal.Actor, unreal.Vector(0, 0, 0))
holder.set_actor_label('Year_ground_plants')
holder.set_folder_path(unreal.Name(f'{YEAR}/{UNIT}'))
holder.set_editor_property('tags', [unreal.Name(t) for t in ('Chicago4D', 'ChicagoTiles', 'ChicagoPlants', f'year:{YEAR}', f'unit:{UNIT}')])
holder.set_editor_property('is_spatially_loaded', False)
blade, worn = sward() if GLOW_MOST else None, {}
clump = far_sward() if blade and any(s['set'] == 'flora-far' for s in JOB['plant_shapes']) else None
root = parts.k2_gather_subobject_data_for_instance(holder)[0]
held = 0
for s in JOB['plant_shapes']:
    far = s['set'] == 'flora-far'
    mesh = unreal.load_asset(f"{ROOT}/prototypes/{s['id']}/{s['id']}_L0")
    if mesh is None:
        errors.append(f"{s['id']} is not in the project")
        continue
    made, _ = parts.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.InstancedStaticMeshComponent))
    comp = found.get_associated_object(parts.k2_find_subobject_data_from_handle(made))
    comp.set_static_mesh(mesh)
    for i, slot in enumerate(mesh.static_materials if blade else []):
        if isinstance(slot.material_interface, unreal.MaterialInstanceConstant):
            comp.set_material(i, dressed(slot.material_interface, far))
        else:
            errors.append(f"{s['id']} wears {slot.material_interface}, which is no surface of the year")
    comp.set_collision_profile_name('NoCollision')
    comp.set_editor_property('cast_shadow', False)      # none of them casts one on the web
    comp.set_cull_distances(0, int(s['gone_m'] * 100))
    comp.set_num_custom_data_floats(5 if far else 3)    # the web's own tint of each plant, and a far clump's ring
    comp.set_editor_property('component_tags', [unreal.Name('plant:' + s['id'])])
    held += 1
package = holder.get_outermost()
packages = [package, *(m.get_outermost() for m in (*(x for x in (blade, clump) if x), *worn.values()))]
if '/__ExternalActors__/' not in package.get_name():
    errors.append(f'the holder would be saved in {package.get_name()}, not in a file of its own')
elif not unreal.EditorLoadingAndSavingUtils.save_packages(packages, False):
    errors.append('the holder and its surfaces could not be saved')
Path(JOB['plants_result']).write_text(json.dumps({'errors': errors, 'packages': [p.get_name() for p in packages], 'shapes': held, 'seconds': round(time.time() - t0, 1)}))
