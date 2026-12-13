"""cycles_render.py — path-trace a view exported by the app (T-4173).

    python -m ... (inside Blender's Python, or the bpy wheel):
    blender -b --python tools/pathtrace/cycles_render.py -- VIEW.glb OUT.png [--samples 128]
        [--width 1280 --height 720] [--device CPU|GPU] [--exposure 0] [--no-haze]

VIEW.glb and VIEW.json come from tools/site_films.mjs's `export` job, which flattens the
town as the app holds it around one camera pose. This script lights it physically and
renders it with Cycles, Blender's unbiased path tracer:

  - a sun at the app's own bearing and height (0.53 degrees wide, so shadows soften
    with distance as real ones do) under a physical (Nishita) sky for that sun, so the
    sky's colour, the bounce light off the ground and walls, and the warmth of a low
    sun all come from the light model rather than from the app's hand-tuned fill;
  - materials as the app gave them, with tagged surfaces made physical: water a
    smooth dielectric (IOR 1.33) that reflects the sky, window glass thin glass,
    leaves and grass a little translucent to the sun behind them, lamps glowing;
  - the app's camera (position, direction, vertical field of view);
  - the app's air: its fog density laid over the render by depth (mist pass);
  - denoised (OpenImageDenoise), AgX view transform.

Nothing here is read by the app; the renders are stills for the gallery and the site.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    opts = {'samples': 128, 'width': None, 'height': None, 'device': 'CPU', 'exposure': 0.0,
            'haze': True, 'haze_amount': 0.35, 'project': 1.0, 'appsky': 1.0, 'sun': 6.0, 'sky': 1.0, 'bounces': 6, 'blend': None}
    pos = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--no-haze':
            opts['haze'] = False
        elif a.startswith('--'):
            k = a[2:]
            v = argv[i + 1]
            i += 1
            opts[k] = v if k in ('device', 'blend') else float(v)
        else:
            pos.append(a)
        i += 1
    if len(pos) < 2:
        sys.exit('usage: cycles_render.py -- VIEW.glb OUT.png [options]')
    return pos[0], pos[1], opts


GLB, OUT, O = args()
META = json.load(open(os.path.splitext(GLB)[0] + '.json'))


def t2b(v):
    """three (x east, y up, z south) -> Blender (x east, y north, z up)."""
    return Vector((v[0], -v[2], v[1]))


# ---- scene ---------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB, import_shading='NORMALS', merge_vertices=False)
for o in list(scene.objects):
    if o.type == 'CAMERA':
        bpy.data.objects.remove(o, do_unlink=True)


# ---- flat ground pieces that overlap ---------------------------------------------------
# The app lays street paving, yards and walks as flat pieces that overlap at the same
# height (crossings, lot corners). A raster draws one over the other; a path tracer's ray
# leaving one piece hits its twin at distance zero, so the pair shades black. Each
# connected piece of a flat mesh is lifted by its own hair (at most 1 cm), so the top one
# is seen and lit and the one under it is hidden. Pieces move whole, so no seam opens
# inside one.
def lift_overlaps(o):
    me = o.data
    n = len(me.polygons)
    if n < 2:
        return False
    # Water is one sheet a mirror looks at: leave it whole.
    if any(s.material and '|water' in s.material.name for s in o.material_slots):
        return False
    nz = np.zeros(n * 3)
    me.polygons.foreach_get('normal', nz)
    if (nz.reshape(-1, 3)[:, 2] > 0.999).mean() < 0.98:
        return False
    ev = np.zeros(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', ev)
    ev = ev.reshape(-1, 2)
    label = np.arange(len(me.vertices))
    while True:  # connected pieces: spread the lowest vertex index along the edges
        lo = np.minimum(label[ev[:, 0]], label[ev[:, 1]])
        before = label.copy()
        np.minimum.at(label, ev[:, 0], lo)
        np.minimum.at(label, ev[:, 1], lo)
        label = label[label]
        if np.array_equal(label, before):
            break
    _, piece = np.unique(label, return_inverse=True)
    co = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    co[:, 2] += ((piece * 7919) % 401) * 2.5e-5
    me.vertices.foreach_set('co', co.ravel())
    me.update()
    return True


lifted = [o.name for o in scene.objects if o.type == 'MESH' and lift_overlaps(o)]
print(f'flat pieces lifted apart: {len(lifted)}')


# ---- materials -----------------------------------------------------------------------
def principled(mat):
    for n in mat.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return n
    return None


def ensure_vertex_colour(mat, bsdf):
    """glTF multiplies COLOR_0 into the base colour; make sure the import did."""
    nt = mat.node_tree
    if any(n.type in ('VERTEX_COLOR', 'ATTRIBUTE') for n in nt.nodes):
        return
    base = bsdf.inputs['Base Color']
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Color'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    if base.is_linked:
        src = base.links[0].from_socket
        nt.links.new(src, mix.inputs['A'])
    else:
        mix.inputs['A'].default_value = base.default_value
    nt.links.new(vc.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], base)


has_colour = set()
for o in scene.objects:
    if o.type == 'MESH' and o.data.color_attributes:
        for s in o.material_slots:
            if s.material:
                has_colour.add(s.material.name)

LEAVES = []
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    bsdf = principled(mat)
    if not bsdf:
        continue
    name = mat.name.split('.')[0]
    tag = name.rsplit('|', 1)[1] if '|' in name else ''
    if mat.name in has_colour:
        ensure_vertex_colour(mat, bsdf)
    # Matte by default: the app's materials are tuned for a raster sun with no
    # reflections, and plaster, brick, timber and earth are rough.
    if not bsdf.inputs['Roughness'].is_linked:
        bsdf.inputs['Roughness'].default_value = max(bsdf.inputs['Roughness'].default_value, 0.45)
    bsdf.inputs['Specular IOR Level'].default_value = 0.35
    if tag == 'water':
        bsdf.inputs['Roughness'].default_value = 0.035
        bsdf.inputs['Specular IOR Level'].default_value = 0.5
        bsdf.inputs['IOR'].default_value = 1.33
        b = bsdf.inputs['Base Color']
        if not b.is_linked:
            c = b.default_value
            b.default_value = (c[0] * 0.35, c[1] * 0.4, c[2] * 0.4, 1)
        bsdf.inputs['Alpha'].default_value = 1.0
        # A light breeze on the surface: small ripples, so the mirror breaks up as a river's does.
        nt = mat.node_tree
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.0, 3.0, 1.0)
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.2; nz.inputs['Detail'].default_value = 6
        bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.2; bump.inputs['Distance'].default_value = 0.05
        nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
        nt.links.new(nz.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    elif tag == 'glass':
        bsdf.inputs['Transmission Weight'].default_value = 0.9
        bsdf.inputs['Roughness'].default_value = 0.02
        bsdf.inputs['IOR'].default_value = 1.5
        bsdf.inputs['Alpha'].default_value = 1.0
        bsdf.inputs['Specular IOR Level'].default_value = 0.5
    elif tag == 'leaf':
        bsdf.inputs['Roughness'].default_value = 0.6
        # Thin leaves pass light: a share of what falls on the back comes through, tinted
        # by the leaf, so a backlit crown glows instead of going black.
        nt = mat.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        tr = nt.nodes.new('ShaderNodeBsdfTranslucent')
        b = bsdf.inputs['Base Color']
        if b.is_linked:
            nt.links.new(b.links[0].from_socket, tr.inputs['Color'])
        else:
            tr.inputs['Color'].default_value = b.default_value
        mixs = nt.nodes.new('ShaderNodeMixShader')
        mixs.inputs['Fac'].default_value = 0.3
        surf = out.inputs['Surface'].links[0].from_socket
        nt.links.new(surf, mixs.inputs[1])
        nt.links.new(tr.outputs['BSDF'], mixs.inputs[2])
        nt.links.new(mixs.outputs['Shader'], out.inputs['Surface'])
        # The translucent layer has no alpha of its own: cut it by the card's, or the clear
        # part of every leaf card shows as a pale square.
        a = bsdf.inputs['Alpha']
        if a.is_linked:
            cut = nt.nodes.new('ShaderNodeMixShader')
            clear = nt.nodes.new('ShaderNodeBsdfTransparent')
            nt.links.new(a.links[0].from_socket, cut.inputs['Fac'])
            nt.links.new(clear.outputs['BSDF'], cut.inputs[1])
            nt.links.new(mixs.outputs['Shader'], cut.inputs[2])
            nt.links.new(cut.outputs['Shader'], out.inputs['Surface'])
        LEAVES.append((mat, tr))
    elif tag == 'emit':
        bsdf.inputs['Emission Strength'].default_value = max(bsdf.inputs['Emission Strength'].default_value, 6.0)

# ---- the app's own colour, projected from the camera ---------------------------------
# The export carries VIEW-albedo.png: the app's frame drawn under a flat white light, so
# each pixel is the colour the app's shaders paint on that surface (the procedural
# prairie, soot, weathering, signs). Window coordinates project it from the camera onto
# every surface; outside the frame the exported colours and textures stand. The path
# tracer then lights that colour, so the still keeps the app's look and gains real light.
ALBEDO = os.path.join(os.path.dirname(GLB), META['albedo']) if META.get('albedo') else None
if ALBEDO and O.get('project', 1.0) > 0:
    img = bpy.data.images.load(ALBEDO)
    img.colorspace_settings.name = 'sRGB'
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        bsdf = principled(mat)
        if not bsdf:
            continue
        tag = mat.name.split('.')[0].rsplit('|', 1)[1] if '|' in mat.name else ''
        # Leaves sway in the app's vertex shader, so its frame has them a little off where the
        # export put them; they keep their own leaf texture and colour instead.
        if tag in ('water', 'glass', 'emit', 'leaf'):
            continue
        nt = mat.node_tree
        tc = nt.nodes.new('ShaderNodeTexCoord')
        it = nt.nodes.new('ShaderNodeTexImage')
        it.image = img
        it.extension = 'EXTEND'
        it.interpolation = 'Closest'
        nt.links.new(tc.outputs['Window'], it.inputs['Vector'])
        # Inside the frame: 0 < x, y < 1.
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Window'], sep.inputs['Vector'])
        inside = None
        for axis in ('X', 'Y'):
            for op, v in (('GREATER_THAN', 0.0), ('LESS_THAN', 1.0)):
                m = nt.nodes.new('ShaderNodeMath'); m.operation = op; m.inputs[1].default_value = v
                nt.links.new(sep.outputs[axis], m.inputs[0])
                if inside is None:
                    inside = m
                else:
                    mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'
                    nt.links.new(inside.outputs[0], mm.inputs[0]); nt.links.new(m.outputs[0], mm.inputs[1])
                    inside = mm
        fac = nt.nodes.new('ShaderNodeMath'); fac.operation = 'MULTIPLY'; fac.inputs[1].default_value = float(O.get('project', 1.0))
        nt.links.new(inside.outputs[0], fac.inputs[0])
        base = bsdf.inputs['Base Color']
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MIX'
        nt.links.new(fac.outputs[0], mix.inputs['Factor'])
        if base.is_linked:
            nt.links.new(base.links[0].from_socket, mix.inputs['A'])
        else:
            mix.inputs['A'].default_value = base.default_value
        nt.links.new(it.outputs['Color'], mix.inputs['B'])
        nt.links.new(mix.outputs['Result'], base)
        for lm, tr in LEAVES:
            if lm == mat:
                nt.links.new(mix.outputs['Result'], tr.inputs['Color'])

# ---- camera --------------------------------------------------------------------------
cm = META['camera']
cam_data = bpy.data.cameras.new('app-camera')
cam_data.sensor_fit = 'VERTICAL'
cam_data.angle_y = math.radians(cm['fovV'])
cam_data.clip_start = 0.1
cam_data.clip_end = 20000
cam = bpy.data.objects.new('app-camera', cam_data)
scene.collection.objects.link(cam)
cam.location = t2b(cm['position'])
fwd = t2b(cm['forward']).normalized()
cam.rotation_euler = fwd.to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam

# ---- sun and sky ---------------------------------------------------------------------
sun = META['sun']
sdir = t2b(sun['dir']).normalized()          # points from the ground to the sun
elev = math.asin(max(-1, min(1, sdir.z)))
light = bpy.data.lights.new('sun', 'SUN')
light.angle = math.radians(0.53)
light.energy = O['sun'] * max(0.0, math.sin(elev)) ** 0.25 if elev > 0 else 0.0
# The sun lamp carries the direct light; its colour is the sky model's for that height.
low = max(0.0, min(1.0, 1 - elev / math.radians(30)))
light.color = (1.0, 1.0 - 0.18 * low, 1.0 - 0.42 * low)
sun_obj = bpy.data.objects.new('sun', light)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (-sdir).to_track_quat('-Z', 'Y').to_euler()

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links
for n in list(wn):
    wn.remove(n)
sky = wn.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
sky.sun_disc = False                       # the lamp is the sun; the sky is the dome only
sky.sun_elevation = max(elev, math.radians(0.5))
sky.sun_rotation = math.atan2(sdir.x, sdir.y)   # 0 puts the sun due north, pi/2 due east (measured)
sky.altitude = 180
sky.air_density = 1.0
sky.dust_density = 1.6
bg = wn.new('ShaderNodeBackground')
bg.inputs['Strength'].default_value = 0.1 * O['sky']
outn = wn.new('ShaderNodeOutputWorld')
wl.new(sky.outputs['Color'], bg.inputs['Color'])
SKYIMG = os.path.join(os.path.dirname(GLB), META['sky']) if META.get('sky') else None
if SKYIMG and O['appsky'] > 0:
    # What the camera and reflections see is the app's own sky (its clouds, its blue);
    # what lights the town is the physical sky above.
    tc = wn.new('ShaderNodeTexCoord')
    mp = wn.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2)   # app picture: u = 0 north, clockwise
    env = wn.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(SKYIMG)
    env.image.colorspace_settings.name = 'sRGB'
    wl.new(tc.outputs['Generated'], mp.inputs['Vector'])
    wl.new(mp.outputs['Vector'], env.inputs['Vector'])
    bg2 = wn.new('ShaderNodeBackground')
    bg2.inputs['Strength'].default_value = O['appsky']
    wl.new(env.outputs['Color'], bg2.inputs['Color'])
    lp = wn.new('ShaderNodeLightPath')
    either = wn.new('ShaderNodeMath'); either.operation = 'MAXIMUM'
    wl.new(lp.outputs['Is Camera Ray'], either.inputs[0])
    wl.new(lp.outputs['Is Glossy Ray'], either.inputs[1])
    mixw = wn.new('ShaderNodeMixShader')
    wl.new(either.outputs[0], mixw.inputs['Fac'])
    wl.new(bg.outputs['Background'], mixw.inputs[1])
    wl.new(bg2.outputs['Background'], mixw.inputs[2])
    wl.new(mixw.outputs['Shader'], outn.inputs['Surface'])
else:
    wl.new(bg.outputs['Background'], outn.inputs['Surface'])

# ---- render settings -----------------------------------------------------------------
scene.render.engine = 'CYCLES'
cy = scene.cycles
cy.device = 'GPU' if O['device'] == 'GPU' else 'CPU'
if cy.device == 'GPU':
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == kind
                break
        except TypeError:
            continue
cy.samples = int(O['samples'])
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.02
cy.use_denoising = True
cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces = int(O['bounces'])
cy.diffuse_bounces = 4
cy.glossy_bounces = 4
cy.transmission_bounces = 6
cy.transparent_max_bounces = 64
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.blur_glossy = 1.0
cy.sample_clamp_indirect = 10.0
scene.render.resolution_x = int(O['width'] or META.get('width', 1280))
scene.render.resolution_y = int(O['height'] or META.get('height', 720))
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = O['exposure']
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_depth = '8'
scene.render.filepath = OUT

# ---- the app's air, by depth ---------------------------------------------------------
fog = META.get('fog')
if O['haze'] and fog and fog.get('density'):
    vl = scene.view_layers[0]
    vl.use_pass_mist = True
    world.mist_settings.start = 0
    world.mist_settings.depth = 10000
    world.mist_settings.falloff = 'LINEAR'
    scene.use_nodes = True
    ct = scene.node_tree
    for n in list(ct.nodes):
        ct.nodes.remove(n)
    rl = ct.nodes.new('CompositorNodeRLayers')
    comp = ct.nodes.new('CompositorNodeComposite')
    # mist (0..1 over 10 km) -> metres -> exp2 fog factor 1 - exp(-(d * density)^2)
    m1 = ct.nodes.new('CompositorNodeMath'); m1.operation = 'MULTIPLY'; m1.inputs[1].default_value = 10000 * fog['density']
    m2 = ct.nodes.new('CompositorNodeMath'); m2.operation = 'POWER'; m2.inputs[1].default_value = 2
    m3 = ct.nodes.new('CompositorNodeMath'); m3.operation = 'MULTIPLY'; m3.inputs[1].default_value = -1
    m4 = ct.nodes.new('CompositorNodeMath'); m4.operation = 'EXPONENT'
    m5 = ct.nodes.new('CompositorNodeMath'); m5.operation = 'SUBTRACT'; m5.inputs[0].default_value = 1
    m6 = ct.nodes.new('CompositorNodeMath'); m6.operation = 'MULTIPLY'; m6.inputs[1].default_value = O['haze_amount']; m6.use_clamp = True
    # The sky is not hazed again: the mist pass reads 1 there.
    m7 = ct.nodes.new('CompositorNodeMath'); m7.operation = 'LESS_THAN'; m7.inputs[1].default_value = 0.999
    m8 = ct.nodes.new('CompositorNodeMath'); m8.operation = 'MULTIPLY'
    mix = ct.nodes.new('CompositorNodeMixRGB')
    fc = fog['color']
    # The haze takes the sky's horizon brightness, the app's hue.
    mix.inputs[2].default_value = (fc[0], fc[1], fc[2], 1)
    links = ct.links
    links.new(rl.outputs['Mist'], m1.inputs[0])
    links.new(m1.outputs[0], m2.inputs[0])
    links.new(m2.outputs[0], m3.inputs[0])
    links.new(m3.outputs[0], m4.inputs[0])
    links.new(m4.outputs[0], m5.inputs[1])
    links.new(m5.outputs[0], m6.inputs[0])
    links.new(rl.outputs['Mist'], m7.inputs[0])
    links.new(m6.outputs[0], m8.inputs[0])
    links.new(m7.outputs[0], m8.inputs[1])
    links.new(m8.outputs[0], mix.inputs['Fac'])
    links.new(rl.outputs['Image'], mix.inputs[1])
    links.new(mix.outputs[0], comp.inputs['Image'])

if O.get('blend'):
    bpy.ops.wm.save_as_mainfile(filepath=O['blend'])
bpy.ops.render.render(write_still=True)
print('wrote', OUT)
