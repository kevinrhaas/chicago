"""The ground plants of a year: the one actor that holds an empty instanced mesh for each shared shape.

Run by run_tiles.py as an editor commandlet over the staging copy, with TILES_JOB=<job.json>. The plants
themselves are packed files beside the project's other data; Source/Chicago4D/ChicagoPlants.cpp stands up
those near the visitor in these meshes. The surfaces they wear are the year's leaves with the light flora.js
sends through a blade, and belong to this unit too. Only the packages made here are saved.
"""
import json
import math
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
# `Between` is the sky's light handed on between blades: a little for grass blades, by how open the corner stands, none for the rest.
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
extra += float3(0.073, 0.054, 0.035) * PI * Sky * hue * min(0.47, Shows * Between) * step(1e-4, Between);
return extra * Skin * Ribs;
"""


# A long blade near by (flora.js, the branch for kinds 2.5 to 3.05): its face rolls from edge to edge, so one half turns to the sun when the other
# turns away, and it has ribs, a keel and a pale margin, all gone when a blade is a few pixels wide. xyz is the normal, w what the colour is
# multiplied by, over the mean the corners hold. And a tuft's sheet (kinds 3.05 to 3.5), whose stems each turn a little to the side: without that a
# sheet that stands edge on to the sun is black from end to end.
ROLL = """
float3 n = normalize(N) * Side;
if (Leans > 0.5) { n.xy += float2(n.y, -n.x) * Stem.x * 0.5 * 0.90; return float4(normalize(n), 1); }
if (Rolls < 0.5 || UV.y < 0.999) return float4(n, 1);
float x = UV.x, edge = abs(x * 2 - 1);
float seen = 1 - smoothstep(0.012, 0.05, fwidth(x));
float keel = 1 - smoothstep(0.01, 0.1, edge), fold = smoothstep(0.37, 0.85, edge);
float3 across = ddx(W) * ddx(x) + ddy(W) * ddy(x);
across /= max(length(across), 1e-9);
n = normalize(n + across * (x - 0.5) * (0.32 + 0.5 * fold) * seen);
return float4(n, (0.84 + (0.062 * sin(x * 94.248) + 0.22 * keel + 0.18 * fold) * seen) / 0.922);
"""


# Where a sheet is cut out round its blades, as flora.js's fragment shader does it: near by at one share of the picture's alpha, and lower once a
# blade is only a pixel or so wide, so that a far clump does not thin out. At the year's 0.333 each blade of a tuft is a fifth wider and its drooping
# tip longer. `Kind` is 1 for a tuft's sheet, 2 for a leaf (juniper's row is cut lower), 0 for what has hard edges of its own. The answer is yes or no.
# 3 is a card: its three blades are worked out here as the web does it, each card's its own, and never thinner than about a third of a pixel to either
# side. From the picture of them (left half; the right half is a floret's and is cut as it is) a card 40 m off kept only thin spikes of its sward.
# And no plant stands where the visitor does: the web deals none whose clump overlaps a walking body (flora.js, `crowdsTheWalker`). `Clear` is that
# distance and `Top` the height of the eye over its root from which it is seen all the same, in metres, each mesh's own (plants_year.js, `clears`).
# A tuft goes grain by grain over its last `Over` metres before `Ends`, where the web's middle cards go on alone.
CARD = """
float x = 0.5 + (UV.x * 2 - 0.5) / max(0.001, 1 - UV.y), thin = min(0.16, 0.35 * fwidth(x)), edge = 1;
float own = frac(sin(dot(floor(O.xy * 0.64), float2(12.9898, 78.233))) * 43758.5453);
for (int i = 0; i < 3; i++) {
    float turn = frac(own * 3.71 + i * 0.38), t = UV.y / (i == 1 ? 1.0 : 0.71 + 0.23 * turn);
    float centre = (i + 0.5) / 3 + 0.11 * sin(t * 3.14159 + i * 2.1 + turn * 2) * t * t;
    float halfWidth = 0.13 * pow(max(0, 1 - t), 0.55) * smoothstep(0, 0.08, t);
    if (t <= 1) edge = min(edge, abs(x - centre) - max(halfWidth, thin));
}
"""
CUTS = """
float cut = 0.5;
float2 wide = fwidth(UV);
if (Kind > 2.5 && UV.x < 0.5) {
CARD    if (edge > 0) return 0;
    cut = -1;
} else if (Kind > 1.5 && Kind < 2.5) {
    float2 a = ddx(UV) * float2(2, 8), b = ddy(UV) * float2(2, 8);
    cut = lerp(floor(UV.y * 8) == 2 ? 0.15 : 0.35, 0.08, smoothstep(0.04, 0.25, max(length(a), length(b))));
} else if (Kind > 0.5 && Kind < 1.5) cut = lerp(0.46, 0.25, smoothstep(0.012, 0.12, max(wide.x, wide.y)));
float far = length((Cam - O).xy) / 100;
if (Clear > 0 && far < Clear && Cam.z - O.z < Top * 100) return 0;
if (Over > 0 && saturate((Ends - far) / Over) <= frac(52.9829189 * frac(dot(Parameters.SvPosition.xy + 5.588238 * View.StateFrameIndexMod8, float2(0.06711056, 0.00583715))))) return 0;
return Shows < cut ? 0 : 1;
""".replace('CARD', CARD)
# And its shade: paler into the blade from its edge. Not from the picture either, which holds no shade where a blade is wider than it was drawn.
# What its corners were lifted by for the picture's sake (flora_corridor.js, FLORET_GAIN) is taken off here as well.
SHADED = 'if (Kind < 2.5 || UV.x >= 0.5) return Skin;\n' + CARD + 'return (0.84 + 0.16 * smoothstep(0, 0.08, -edge)) / 1.25;'
CUT_KIND = {'sward': 1.0, 'leaf': 2.0, 'mask': 3.0}
OWN = ('Clear', 'Top', 'Ends', 'Over')      # a shape's own numbers, in the order its component holds them


# How open a corner stands (`vChiLit`) over the root the corner carries of it: a drawn blade, and a tuft's sheet, which keeps 0.68 of its glow.
BETWEEN = {'solid': round(GLOW_MOST ** 0.5, 2), 'sward': round((GLOW_MOST / 0.68) ** 0.5, 2)} if GLOW_MOST else {}


# The far prairie's clumps (flora.js, plantMaterial with `billboard`, and `chiFade`): each turns its face to the visitor round its own
# root, and shows on a ring of its own, going and coming grain by grain over the metres the export names for its kind (`fades_m`: 8 and 8 for a
# clump, and 20 for a card of the middle distance, which stands from the visitor on). Outside its ring it is folded to a point.
RINGED = {'flora-far': '_Far', 'flora-mid': '_Mid'}
RING = 'float2 To = (Cam - O).xy; float D = length(To) / 100;\n'
TURNED = 'float2 A = normalize(F.xy), B = To / max(length(To), 1); float C = dot(A, B), S = A.x * B.y - A.y * B.x;\n'
FAR_STANDS = RING + 'if (D >= Out || D <= In) return O - P;\n' + TURNED + 'float2 R = (P - O).xy; return float3(C * R.x - S * R.y - R.x, S * R.x + C * R.y - R.y, 0);'
# The web turns a card's face to the visitor after three.js has taken its normal, and leaves that one to the sun and the sky: wherever the visitor
# stands, a card is lit as one that leans south (flora.js: kinds 3.5 to 4.5 are not among those whose `normal` is set again). What shines
# through the card goes by the face as it is turned.
FAR_LIES = 'float2 A = normalize(F.xy); return float3(A.y * N.x - A.x * N.y, A.x * N.x + A.y * N.y, N.z) * Side;'
FAR_FACES = RING + TURNED + 'return float3(C * N.x - S * N.y, S * N.x + C * N.y, N.z);'
FAR_FADES = RING + 'return saturate((Out - D) / max(Goes, 0.001)) * saturate((D - In) / max(Comes, 0.001));'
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
    # The web's blades are a Lambert surface, which its sky (an environment map) never reaches: the sun, and the light through a blade, are all
    # they have. So no sky on them here either, neither dull nor as a shine, or the field turns olive and grey.
    for what in (P.MP_AMBIENT_OCCLUSION, P.MP_SPECULAR):
        none = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, 900, 0)
        none.set_editor_property('r', 0.0)
        MEL.connect_material_property(none, '', what)

    def node(cls, y, **props):
        n = MEL.create_material_expression(m, getattr(unreal, 'MaterialExpression' + cls), 900, y)
        for k, v in props.items():
            n.set_editor_property(k, v)
        return n

    def join(a, out, b, into):
        if not MEL.connect_material_expressions(a, out, b, into):
            errors.append(f'M_Year_Sward: {a.get_name()} did not join {into}')
    place, where = node('TextureCoordinate', 1000), node('TruncateLWC', 1100)
    join(node('WorldPosition', 1100, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE), '', where, '')
    root, eye, foot = (node('TransformPosition', 1200, transform_source_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_INSTANCE, transform_type=unreal.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD),
                       node('TruncateLWC', 1250), node('TruncateLWC', 1300))
    join(node('Constant3Vector', 1200, constant=unreal.LinearColor(0, 0, 0, 1)), '', root, '')
    join(root, '', foot, '')
    join(node('CameraPositionWS', 1250), '', eye, '')
    kind = node('ScalarParameter', 960, parameter_name='Kind', default_value=0.0)
    skin = node('TextureSampleParameter2D', 300, parameter_name='BaseColorTexture', texture=MEL.get_material_default_texture_parameter_value(m, 'BaseColorTexture'))
    shade = node('Custom', 350, code=SHADED, output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    takes = {'Kind': (kind, ''), 'UV': (place, ''), 'O': (foot, ''), 'Skin': (skin, 'RGB')}
    wants = [unreal.CustomInput() for _ in takes]
    for pin, k in zip(wants, takes):
        pin.set_editor_property('input_name', k)
    shade.set_editor_property('inputs', wants)
    for k, (a, out) in takes.items():
        join(a, out, shade, k)
    stems = node('TextureSampleParameter2D', 1150, parameter_name='NormalTexture', texture=MEL.get_material_default_texture_parameter_value(m, 'NormalTexture'), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    roll = node('Custom', 1000, code=ROLL, output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT4)
    takes = {'N': node('VertexNormalWS', 1050), 'Side': node('TwoSidedSign', 1060), 'UV': place, 'W': where, 'Rolls': node('ScalarParameter', 1070, parameter_name='Rolls', default_value=0.0),
             'Leans': node('ScalarParameter', 1080, parameter_name='Leans', default_value=0.0), 'Stem': stems}
    wants = [unreal.CustomInput() for _ in takes]
    for pin, k in zip(wants, takes):
        pin.set_editor_property('input_name', k)
    roll.set_editor_property('inputs', wants)
    for k, a in takes.items():
        join(a, 'RGB' if a is stems else '', roll, k)
    shown = node('Multiply', 150)      # a plant's own colour under what its surface shows there
    turned, ribs, ribbed = node('ComponentMask', 1000, r=True, g=True, b=True, a=False), node('ComponentMask', 1030, r=False, g=False, b=False, a=True), node('Multiply', 50)
    join(roll, '', turned, '')
    join(roll, '', ribs, '')
    m.set_editor_property('tangent_space_normal', False)
    MEL.connect_material_property(turned, '', P.MP_NORMAL)
    join(shown, '', ribbed, 'A')
    join(ribs, '', ribbed, 'B')
    MEL.connect_material_property(ribbed, '', P.MP_BASE_COLOR)
    corner, own, sky = node('VertexColor', 100), node('Multiply', 200), node('SkyLightEnvMapSample', 400)
    join(corner, '', own, 'A')
    join(node('PerInstanceCustomData3Vector', 250, data_index=0, const_default_value=unreal.LinearColor(1, 1, 1, 1)), '', own, 'B')
    join(own, '', shown, 'A')
    join(shade, '', shown, 'B')
    join(node('Constant3Vector', 450, constant=unreal.LinearColor(0, 0, 1, 1)), '', sky, 'Direction')
    join(node('Constant', 500, r=1.0), '', sky, 'Roughness')
    feeds = {'Own': (own, ''), 'Shows': (corner, 'A'), 'Skin': (shade, ''), 'Sky': (sky, ''), 'Sun': (node('AtmosphericLightColor', 600), ''),
             'L': (node('AtmosphericLightVector', 650), ''), 'V': (node('CameraVectorWS', 700), ''), 'N': (node('PixelNormalWS', 750), ''), 'Between': (node('ScalarParameter', 850, parameter_name='Between', default_value=0.0), ''), 'Ribs': (ribs, '')}
    glow = node('Custom', 800, code=GLOW.replace('GLOW_MOST', str(float(GLOW_MOST))), output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    pins = []
    for k in feeds:
        pins.append(unreal.CustomInput())
        pins[-1].set_editor_property('input_name', k)
    glow.set_editor_property('inputs', pins)
    for k, (n, out) in feeds.items():
        join(n, out, glow, k)
    MEL.connect_material_property(glow, '', P.MP_EMISSIVE_COLOR)
    cuts = {'UV': place, 'Shows': MEL.get_material_property_input_node(m, P.MP_OPACITY_MASK), 'Kind': kind, 'O': foot, 'Cam': eye,
            **{k: node('ScalarParameter', 1350 + 50 * i, parameter_name=k, default_value=0.0, use_custom_primitive_data=True, primitive_data_index=i) for i, k in enumerate(OWN)}}
    cut, pins = node('Custom', 950, code=CUTS, output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT1), []
    for k in cuts:
        pins.append(unreal.CustomInput())
        pins[-1].set_editor_property('input_name', k)
    cut.set_editor_property('inputs', pins)
    for k, n in cuts.items():
        join(n, '', cut, k)
    MEL.connect_material_property(cut, '', P.MP_OPACITY_MASK)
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
    stands = node('VertexNormalWS', 750)
    MEL.connect_material_property(custom(FAR_LIES, 800, 'CMOT_FLOAT3', F=face, N=stands, Side=node('TwoSidedSign', 780)), '', P.MP_NORMAL)
    join(custom(FAR_FACES, 860, 'CMOT_FLOAT3', F=face, N=stands, **turned), '', MEL.get_material_property_input_node(m, P.MP_EMISSIVE_COLOR), 'N')
    grain, cut = node('MaterialFunctionCall', 950), node('Multiply', 1000)
    if not grain.set_material_function(unreal.load_asset(DITHER)):
        errors.append(f'{DITHER} is not there')
    fades = {k: node('ScalarParameter', 850 + 50 * i, parameter_name=k, default_value=0.0) for i, k in enumerate(('Goes', 'Comes'))}
    join(custom(FAR_FADES, 900, 'CMOT_FLOAT1', **ring, **fades), '', grain, 'Alpha Threshold')
    join(MEL.get_material_property_input_node(m, P.MP_OPACITY_MASK), '', cut, 'A')
    join(grain, '', cut, 'B')
    MEL.connect_material_property(cut, '', P.MP_OPACITY_MASK)
    MEL.recompile_material(m)
    return m


def dressed(was, far, fades=()):
    """The same surface as this unit's own, hung from M_Year_Sward, or from the far prairie's."""
    name = was.get_name() + far
    if name not in worn:
        mi = worn[name] = fresh(was.get_path_name(), name)
        MEL.set_material_instance_parent(mi, clump if far else blade)
        for k, metres in zip(('Goes', 'Comes'), fades):
            MEL.set_material_instance_scalar_parameter_value(mi, k, float(metres))
        for kind, which in CUT_KIND.items():
            if f'flora_{kind}_' in name:
                MEL.set_material_instance_scalar_parameter_value(mi, 'Kind', which)
        for kind, share in BETWEEN.items():
            if f'flora_{kind}_' in name:
                MEL.set_material_instance_scalar_parameter_value(mi, 'Between', share)
                MEL.set_material_instance_scalar_parameter_value(mi, 'Rolls', float(kind == 'solid'))
                MEL.set_material_instance_scalar_parameter_value(mi, 'Leans', float(kind == 'sward'))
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
clump = far_sward() if blade and any(s['set'] in RINGED for s in JOB['plant_shapes']) else None
root = parts.k2_gather_subobject_data_for_instance(holder)[0]
held = 0
for s in JOB['plant_shapes']:
    far = RINGED.get(s['set'], '')
    mesh = unreal.load_asset(f"{ROOT}/prototypes/{s['id']}/{s['id']}_L0")
    if mesh is None:
        errors.append(f"{s['id']} is not in the project")
        continue
    made, _ = parts.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.InstancedStaticMeshComponent))
    comp = found.get_associated_object(parts.k2_find_subobject_data_from_handle(made))
    comp.set_static_mesh(mesh)
    for i, slot in enumerate(mesh.static_materials if blade else []):
        if isinstance(slot.material_interface, unreal.MaterialInstanceConstant):
            comp.set_material(i, dressed(slot.material_interface, far, s['fades_m'] if far else ()))
        else:
            errors.append(f"{s['id']} wears {slot.material_interface}, which is no surface of the year")
    comp.set_collision_profile_name('NoCollision')
    comp.set_editor_property('cast_shadow', False)      # none of them casts one on the web
    # Nor does one throw light or keep it off on the web. Here each plant of half a metre or so was pictured for Lumen as a wall is, again and again round
    # the visitor: 0.7 to 1 GB and frames of 3 ms more with the cards. They are lit as before.
    for what in ('affect_dynamic_indirect_lighting', 'affect_distance_field_lighting'):
        comp.set_editor_property(what, False)
    comp.set_cull_distances(0, int(s['gone_m'] * 100))
    # The web changes a plant's level at so many metres, however small the plant. The engine measures the plant as it stands, and most stand at a
    # quarter to half of their shared mesh: unmended, a tuft's nearest level ended at 2 m instead of 6.7, and the card for 31 m came at 8 to 12.
    if s.get('size') and mesh.get_num_lods() > 1:
        b, (wide, high) = mesh.get_bounds(), s['size']
        comp.set_editor_property('instance_lod_distance_scale', b.sphere_radius / math.hypot(b.box_extent.x * wide, b.box_extent.y * wide, b.box_extent.z * high))
    comp.set_num_custom_data_floats(5 if far else 3)    # the web's own tint of each plant, and a card's ring
    for i, v in enumerate([*(s.get('clear_m') or (0, 0)), *(s.get('ends_m') or (0, 0))]):
        comp.set_default_custom_primitive_data_float(i, v)
    comp.set_editor_property('component_tags', [unreal.Name('plant:' + s['id'])])
    held += 1
package = holder.get_outermost()
packages = [package, *(m.get_outermost() for m in (*(x for x in (blade, clump) if x), *worn.values()))]
if '/__ExternalActors__/' not in package.get_name():
    errors.append(f'the holder would be saved in {package.get_name()}, not in a file of its own')
elif not unreal.EditorLoadingAndSavingUtils.save_packages(packages, False):
    errors.append('the holder and its surfaces could not be saved')
Path(JOB['plants_result']).write_text(json.dumps({'errors': errors, 'packages': [p.get_name() for p in packages], 'shapes': held, 'seconds': round(time.time() - t0, 1)}))
