"""The slice's look, as plain rules: which surface a material name is, how bright the
hour is, and which meshes Nanite may draw. No `unreal` import, so tools/test_unreal_slice.py
checks it without an engine; materials.py, import_masters.py and dress_slice.py read it.
"""
import math

import web_fair33
import web_fair93
import web_patches
import web_south

# --- Surfaces -----------------------------------------------------------------
# A set of our own library laid over a surface as DETAIL: colour by ratio (the texel over
# the set's mean), so the surface keeps the colour the web gives it and gains grain.
# The projection is the web's wall-relief.js one: along the course and up the face, in metres.
DETAIL_SETS = {
    'brick': 'prairie_1904_brick/panel/pressed_red_running',
    'stone': 'prairie_1904_stone/limestone_bedford',
    'slate': 'prairie_1904_roofs/slate_pennsylvania',
    'macadam': 'cc0_ambientcg/Ground102',
    'cinders': 'cc0_ambientcg/Ground102',
    'asphalt': 'prairie_1904_pbr/roadway/sheet_asphalt',
    'paving_brick': 'prairie_1904_pbr/roadway/vitrified_paving_brick',
    # The walk's and curb's own sheets carry their joints, which must not repeat small.
    'cement': 'prairie_1904_stone/limestone_bedford',
    'sandstone': 'prairie_1904_stone/limestone_bedford',
}
# How strongly each set's figure shows, and at what fraction of its true size. The web
# already lays each street sheet once at true size, about a centimetre to the pixel, so a
# street's detail is only the grit under foot: a finer sheet, not a second set of stones.
DETAIL = {
    'brick': {'strength': 0.85, 'normal': 0.8, 'scale': 1.0},
    'stone': {'strength': 0.55, 'normal': 0.45, 'scale': 1.0},
    'slate': {'strength': 0.75, 'normal': 0.7, 'scale': 1.0},
    'macadam': {'strength': 0.35, 'normal': 0.5, 'scale': 0.5},
    'cinders': {'strength': 0.40, 'normal': 0.6, 'scale': 0.5},
    'asphalt': {'strength': 0.35, 'normal': 0.35, 'scale': 0.23},
    'paving_brick': {'strength': 0.0, 'normal': 0.0, 'scale': 1.0},   # its own courses say it all
    'cement': {'strength': 0.45, 'normal': 0.35, 'scale': 0.6},
    'sandstone': {'strength': 0.45, 'normal': 0.45, 'scale': 0.6},
}
# Slow light and dark over tens of metres, so a tiled street does not read as a carpet.
MACRO = {'macadam': 0.22, 'asphalt': 0.18, 'paving_brick': 0.16, 'cement': 0.12, 'sandstone': 0.10, 'cinders': 0.22}

STREET_SURFACES = (('vitrified_brick', 'paving_brick'), ('sheet_asphalt', 'asphalt'), ('macadam', 'macadam'),
                   ('earth_and_cinders', 'cinders'), ('cement_walk', 'cement'), ('sandstone_curbstone', 'sandstone'),
                   ('curb-face', 'sandstone'), ('curb_face', 'sandstone'))


def is_street(name):
    n = name.lower()
    return n.startswith('street-grid') or n.startswith('street_grid')


def street_surface(name):
    """The library surface of one street-grid material, or None (posts, parkways)."""
    if not is_street(name):
        return None
    n = name.lower()
    return next((surface for part, surface in STREET_SURFACES if part in n), None)


def flat_surface(name, has_texture):
    """Detail for a building material that is one flat colour. Only a material NAMED for its
    stuff gets that stuff's figure: a draft roof or cornice states no material, and the
    slice does not give it one."""
    if has_texture:
        return None
    n = name.lower()
    if 'unit' in n or 'paving' in n:
        return None
    for part in ('brick', 'stone', 'slate'):
        if part in n:
            return part
    return None


def pale_share(colour):
    """How much of a set's light and dark a wall of this flat colour takes: all of it up to a
    middling wall, less above. The sets are of ordinary, darker stuff; their joints against
    their bricks, laid at full strength on a pale front, make a checkerboard of it."""
    r, g, b = colour[:3]
    return min(1.0, 0.35 / max(0.2126 * r + 0.7152 * g + 0.0722 * b, 1e-3))


def is_soft(name):
    """Growing things a person walks through: the Glessner lawn's 20,000 modelled blades of grass, its
    wall vines, a glasshouse's leaves. A master's every triangle is solid otherwise, and a walker stops
    dead against a blade 2 mm wide and 2 cm tall (T-3908). A `door_leaf` is a door."""
    n = name.lower()
    return 'turf_blade' in n or 'vines' in n or 'foliage' in n


# A model may ask for glass that light passes through (KHR_materials_transmission): Interchange brings that in as a near-white
# card. The web draws such a pane as a dark opaque plate with this share of its colour (glass.js `cheapenGlass`).
PANE_DARK = 0.12


def is_glass_name(name):
    n = name.lower()
    return 'glass' in n and 'house' not in n


def is_lawn(name):
    n = name.lower()
    if 'blade' in n:             # the Glessner verge's standing blades keep their three greens
        return False
    return any(w in n for w in ('grass', 'lawn', 'sward', 'turf', 'dooryard_green', 'parkway'))


def is_leaf(name):
    """Thin and lit from behind: leaves, and the web's reed and grass blades and seed heads, which carry
    no "leaf" in their names (flora_corridor.js). As plain cards those are black against the sun."""
    n = name.lower()
    if n.replace('-', '_').startswith(('flora_sward', 'flora_mask')):
        return True
    return any(w in n for w in ('leaves', 'leaf', 'foliage', 'vines')) and 'door' not in n and 'gold' not in n


def is_contact_patch(label):
    """The web lays a small patch over the ground at a plant's foot whose whole picture, litter
    and shade, is drawn in its shader (plant-ground.js). A glTF carries only the bare sheet,
    which lies white across the curb; Unreal's own light shades the foot of a tree."""
    layer, _, rest = label.partition('__')
    return layer in ('street-trees', 'front-yards', 'back-yards', 'trees') and '__MeshBasicMaterial_' in '__' + rest


# Plants of the whole years whose names do not say "leaf": what grows in 1871's yards and in 1933's hedges. Not in `is_leaf`: the slices use that, and theirs were not drawn again.
YEAR_PLANTS = ('plant_crops', 'plant_flowers', 'plant_shrub', 'plant_weeds', 'hedge_near', 'fair_hedge33_sprays')

# The weeds of the railway lands (railway.js) are crossed cards whose normal points up on both faces, and matt: the web
# lights them as it lights the ground they stand on, passes no light through them, and draws no shadow of them.
YEAR_CARDS = ('railway_tufts',)


# The web's sheet for near trees has four by four fields. Bark and plain white are the last two (trees.js: 14 and
# 15), so what lies right of the first number and above the second is wood, and light does not pass through it.
TREE_WOOD = (0.5, 0.25)
# Stand-in houses whose fronts the web paints in a shader (web_fronts.py): the material's name -> its surface.
FRONTS = {'context_facade_': 'Front1904', 'fair_wall33_': 'Front1933'}
# The South Side of 1933, whose windows, bricks, slates, treads and turf are all drawn in the web's shaders (web_south.py).
SOUTH = {f'{k}_': v for k, v in web_south.KINDS.items()}


def numbered(materials):
    """Whether 1933's houses bring their own numbers. The export's record of their walls names every coordinate set it
    wrote; one from before names two only, and a mesh asked for a set it has not may answer with another one."""
    return any(k.startswith('fair_wall33_') and 'TEXCOORD_2' in str(v.get('numbers')) for k, v in materials.items())


def capped(materials):
    """Whether their cornices and roofs bring their numbers too."""
    return any(k.startswith('fair_wall33_') and 'on a cornice' in str(v.get('numbers')) for k, v in materials.items())


def broken_promises(manifest):
    """Materials the export calls carried as a surface (web_shaders.json) that `year_surface` gives another one, whatever
    Interchange made of them: their windows or bricks would be missing without a word."""
    kinds = {n: {year_surface(n, w, manifest['materials'].get(n))[0] for w in ('Opaque', 'Opaque_Mask', 'Opaque_Blend')} for n in manifest.get('web_shaders', {}).get('claims', {})}
    return [f'{n} is carried as {k} by the export and gets {", ".join(sorted(kinds[n]))}' for n, k in sorted(manifest.get('web_shaders', {}).get('claims', {}).items()) if k not in kinds[n]]


def year_surface(name, was, record=None):
    """Which surface of tile_materials.py an imported material wears: (kind, two sided). `was` is Interchange's parent,
    `record` what the export says of the material."""
    two = was.endswith('_DS')
    if (kind := web_patches.worn(name, record)) and '_Blend' not in was:      # the town and the streets of 1871 and the great works, web_patches.py
        return kind, two
    if (record or {}).get('photo') and '_Blend' not in was:      # the web lays photographs over it, web_photos.py
        return ('PhotoEdge' if record['photo'].get('edge') else 'PhotoGround' if name.startswith('context_ground') else 'Photo'), two
    if name.startswith('water_surface'):
        return 'Water', True
    if name.endswith('_baked_from_above') and '_Blend' not in was and not name.startswith('burnt_'):      # a tile's own ground, ground_grain.py
        return 'GroundMask' if '_Mask' in was else 'Ground', two
    if '_softedge_' in name:      # where a strip runs out: its corners carry how much of it is left (tile_capture.js)
        return 'SoftEdge', two
    if (fair := web_fair33.kind_of(name, record)) and '_Mask' not in was:      # 1933's grounds, walks, finishes, fence and show windows, some of them see-through
        return fair, two
    if '_Mask' in was:
        if name.startswith('timber_'):      # trees: crowns by themselves, or trunk, twigs and leaves on one sheet (tree-surface.js)
            return 'Crown' if is_leaf(name) else 'Tree', True
        if name.replace('-', '_').startswith(YEAR_CARDS):
            return 'Card', True
        plant = is_leaf(name) or name.replace('-', '_').startswith(YEAR_PLANTS)
        return ('Leaves', True) if plant else ('Mask', two)
    if '_Blend' in was:
        return 'Blend', two
    for start, kind in {**FRONTS, **SOUTH}.items():
        if name.startswith(start) and kind not in web_south.LOTS:
            return kind, two
    if fair := web_fair93.surface_of(name):      # the 1893 fair's photographs and coats, web_fair93.py
        return fair, two
    if name.startswith('fair_street_'):      # the 1893 fair's pavings, web_paving.py
        return ('FairStreetWorn' if name.startswith('fair_street_worn_') else 'FairStreet'), two      # trodden ground is cut away toward its rim
    # Seed heads, stalks and flower eyes: the web draws them without gloss (flora.js, Lambert). With
    # the usual gloss a dull sky lay as a grey film on a cattail's dark brown.
    if name.replace('-', '_').startswith('flora_solid'):
        return 'Matt', two
    return ('Stretched' if (record or {}).get('stretched') else 'Opaque'), two      # set down drawn out, so its light is set right (web_fair33.STRETCHED)


# What light passed through a leaf keeps of the leaf's colour: greener leaves send on a yellower light.
# A petal or a straw is not green and sends on its own colour, or red flowers turn yellow.
LEAF_THROUGH = (0.62, 0.70, 0.26)
PETAL_THROUGH = (0.53, 0.53, 0.53)      # as much light in all, and no tint
GREEN_FROM = 4.0                        # a colour counts as wholly green when its green is a quarter over its red and blue


def passed_through(r, g, b):
    """The colour on the far side; tile_materials.py builds the same sum in its nodes."""
    green = min(1.0, max(0.0, (g / max(r, b, 1e-4) - 1.0) * GREEN_FROM))
    return tuple(c * (p + (l - p) * green) for c, l, p in zip((r, g, b), LEAF_THROUGH, PETAL_THROUGH))


# --- Light --------------------------------------------------------------------
SUN_TOP_OF_ATMOSPHERE_LUX = 128000.0


def daylight(elevation_deg, offset=0.0):
    """Sunlight and exposure for a clear sky at one sun elevation.

    Unreal's directional light with an atmosphere is stated ABOVE the air, and the
    SkyAtmosphere dims and reddens it for the hour; the ground light below is only used
    to choose the exposure. Direct light: the solar constant through a clear sky
    (extinction 0.21 per air mass, Kasten and Young's air mass). Sky light: the IESNA
    clear-sky curve, 800 + 15,500 sqrt(sin h) lux. Exposure: a 0.18 surface in that light,
    one stop under, because a street of 1904 is half elm shade. The camera may open a stop
    and a half for a view wholly in shade (the Glessner House's north wall gets no sun on a
    July morning), so shade reads as shade and the stone can still be seen.
    """
    h = max(elevation_deg, 0.0)
    s = math.sin(math.radians(h))
    air = 1.0 / (s + 0.50572 * (h + 6.07995) ** -1.6364)
    direct = SUN_TOP_OF_ATMOSPHERE_LUX * math.exp(-0.21 * air) * s
    sky = 800.0 + 15500.0 * math.sqrt(s)
    if elevation_deg < 0:                       # twilight: about a decade each 2.8 degrees
        sky *= 10 ** (max(elevation_deg, -12.0) / 2.8)
    total = direct + sky
    ev = math.log2(total * 0.18 / math.pi * 100.0 / 12.5) - 1.0 + offset
    return {'sun_lux': SUN_TOP_OF_ATMOSPHERE_LUX, 'ground_lux': round(total), 'ev100': round(ev, 2),
            'ev100_min': round(ev - 1.5, 2), 'ev100_max': round(ev + 0.5, 2)}


# --- The whole years' sky (T-1474); the slices keep `daylight` alone ----------
# Cover and density of the engine's cloud surface for each sky weather.js can name, set by eye
# against the web's own pictures of 1812 to 1904. `clear` is no scene's yet and was never drawn.
# `caught`: the sky is drawn once, at the import, into a picture on a dome (tile_sky.py). Marched in every frame, a broken sky's clouds
# took 19 of 30 ms by 1904's lake. A clear one is marched until somebody has seen it drawn.
SKIES = {
    'clear': {'cover': -0.35, 'density': 0.008, 'hides_sun': False, 'caught': False},
    'fair': {'cover': -0.2, 'density': 0.008, 'hides_sun': False, 'caught': True},
    'broken': {'cover': 0.0, 'density': 0.008, 'hides_sun': False, 'caught': True},
    'overcast': {'cover': 0.5, 'density': 0.012, 'hides_sun': True, 'caught': True},
}
# Skylight over the engine's own. Measured on a grey plate in the open, a fair sky gave 15 percent
# of the light on level ground with the sun at 43 degrees; NBS Building Science Series 152 (Gillette)
# calls a sky clear up to about 20. One number does for every sun height: against the clear-sky
# curve in `daylight` the engine is short by nearly the same factor from 15 to 70 degrees.
SKY_LIGHT = 1.3

# How rough a surface may be and still get mirrored rays of its own, by year; the engine's 0.4 elsewhere. The glass of the
# 1893 halls has the web's 0.25: a door that fills a screen of 3840 by 2160 took some 2 ms of rays, and without them no
# picture looks different. The basins have 0.07. Above it the light that reaches the place still serves for its mirror.
MIRRORS_UNTIL = {'1893': 0.2}


def sky_of(scene):
    """The web's own sky at the scene's day and hour (weather.js), and where it was read.

    An export that says none gets a fair sky, and the import says that nobody recorded it."""
    said = ((scene.get('shown') or {}).get('weather') or {}).get('cloud')
    kind, by = (said, 'the export') if said in SKIES else ('fair', f"nothing: the export names {'no weather' if said is None else f'a sky unknown here, {said!r}'}")
    return kind, SKIES[kind], by


def sun_elevation(pose):
    """Degrees above the horizon of a stamp's `sun` (renderer frame, y up)."""
    x, y, z = pose.get('sun') or (0.3, 0.8, 0.5)
    return math.degrees(math.atan2(y, math.hypot(x, z)))


# --- Nanite -------------------------------------------------------------------
def nanite_ok(parents):
    """May Nanite draw a mesh with these slot material names (the masters' names)?

    Unreal checks every slot, and ONE that Nanite cannot draw sends the whole mesh to its
    fallback: by default a mesh cut to 1% error, which is what stood in for the elms and the
    Glessner House in November. A see-through slot is such a slot.
    """
    return bool(parents) and not any('Blend' in p or 'Water' in p for p in parents)


WEB_LENS = 1 / math.tan(math.radians(55) / 2)      # the web's eye sees 55 degrees from top to bottom (the walk of the app, 85.6 degrees across at 16:9, is the same)
LEAF_MAX = 1024                                    # HierarchicalInstancedStaticMesh.cpp: a sixteenth of a group's pieces make one cluster, this many at the most


def levels_as_on_the_web(rows, radius_m, distances):
    """InstanceLODDistanceScale for one group of pieces, `rows` of its x, y, z, turn (4) and scale (3), in metres.

    The web changes a tree's detail at a distance and nothing else. Unreal reckons with the piece's size, by the middle
    between the group's smallest and largest scale, and it changes a whole cluster, when its nearest edge is that far. A wood of large
    trees so kept its `mid` cards, whose leaves face every way, to 225 m and stood less than half as bright as the web's tufts there.
    The cluster's half width is taken off at the farthest change within 200 m; all nearer changes still come no sooner than on the web."""
    scales = [[r[k] for r in rows] for k in (7, 8, 9)]
    size = max((min(s) + max(s)) / 2 for s in scales)
    change = max((d for d in distances if 0 < d <= 200), default=None)
    if not change or size <= 0:
        return 1 / max(size, 1e-3)
    each = min(LEAF_MAX, max(1, len(rows) // 16))
    wide, deep = (max(r[k] for r in rows) - min(r[k] for r in rows) for k in (0, 2))
    half = radius_m * size + (0.0 if each == 1 else math.sqrt(wide * deep * each / len(rows) / 2))
    return max(0.5, 1 - half / change) / size
