"""landmark_1871 — the pre-fire city's masonry landmarks, in pure Python (T-3688).

See `landmark_1871_params` for the composition a record carries. Like the K12, K16,
haystack and monument archetypes this module writes its glTF itself with no Blender, and
`generators/landmark_1871_emit.py` calls `glb()` for each record; `mesh_inputs` hashes this
file, the emitter and the params module into each asset's freshness record.

## What it reuses from 1904

The materials are the 1904 kits', so the landmarks wear the same stone, brick, slate and
tin as Prairie Avenue's K01 houses: the K02 stone library's Lemont limestone (the "Athens
marble" Chicago quarried at Lemont and Joliet, of which the Sherman House, the Court House
wings and the Chamber of Commerce were built) and its dressed trim; the K03 brick panels;
the K04 Vermont slate and painted standing-seam tin. The elements are the K01 kit's in
kind, cut to a public building's scale: K06's sash and glass in deep reveals, K09's
window heads (a cornice hood, a moulded arch with its keystone, a pediment), K10's
bracketed cornice swept round the whole block, K02's rusticated base and long-and-short
quoins, K05's mansard with its curb and dormers. They are rebuilt here rather than called,
because the K01 contract's ranges are a house's (a principal floor of 0.8-1.8 m, a front of
a few bays) and widening them would re-stale every Prairie Avenue house.

## The fire's hook

Every material carries a role in the node's `extras.fire.roles` — `roof` (slate, tin,
domes, cupolas: what burns and falls), `glazing` (glass and sash: what breaks), `walls`
(the masonry that stood afterwards), `trim` and `iron` — so the fire renderer (T-3687) can
hide what fell, char what stood and leave the shell, without a second mesh. A record's
`fire` block (inside `form.composition`) says which shell this building left — its `fate`,
what was `left` standing and the `time` — and lands in `extras.fire.shell`.
"""

from __future__ import annotations

import contextlib
import json
import math
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from archetypes.landmark_1871_params import LandmarkParams  # noqa: E402


def _seqsum(xs):
    """Add left to right, one term at a time: 3.11's `sum()` spelled out, so the bytes
    agree on every CPython (T-2363; prairie_draft._seqsum). Never call the built-in
    `sum()` in this module: `tools/check_exact_sums.py` counts them."""
    total = 0
    for x in xs:
        total = total + x
    return total

GENERATOR = "chicago-4d generators/archetypes/landmark_1871.py (T-3688)"
ROOT = Path(__file__).resolve().parents[2]
STONE = ROOT / "assets" / "textures" / "prairie_1904_stone"   # K02
ROOFS = ROOT / "assets" / "textures" / "prairie_1904_roofs"   # K04
T1835 = ROOT / "assets" / "textures" / "chicago_1835_pbr"     # the 1835 town's wood (T-3689)
#: the 1835 maps are 1024 px PNG masters; a landmark embeds them at this size, as JPEG
K1835_PX = 256
BRICK = ROOT / "assets" / "textures" / "prairie_1904_brick"   # K03
SHEETS = ROOT / "assets" / "textures" / "landmark_1871_sheets"   # T-3888: painted lettering
#: T-4168: the photographed CC0 finishes the 1871 context city already wears (T-3951)
PHOTO = ROOT / "assets" / "textures" / "photo_1871_cc0"

#: T-4628: the photographed wood (1024 px scans) is embedded at this size, and at half of it in
#: the phone's twin: a cottage's five wood finishes at full size were ten 1024 px maps. Its
#: relief map is embedded at half size in both, so the two twins ship one relief sheet: at
#: 512 px the four relief sheets alone were 0.8 MB of the published tree, over its budget
WOOD_PX = 512

CONF = {"attested": 0.0, "inferred": 0.5, "reconstructed": 1.0}
#: T-4009 (the owner's phone, 2026-12-10): build the phone's lighter twin of a landmark. The
#: same record, envelope, openings and confidence; it leaves out what a phone cannot spend
#: memory on: the sash bars and frames inside the glass, the stone's course lines, every
#: other cornice bracket and dentil, an iron railing's every other bar, and the faces of a
#: sill, hood or bracket that lie against the wall. `build(params, light=True)` sets it.
_LIGHT = False


def _BACK():
    """The face a box laid against the wall keeps behind it (its side 2, at d0): left out of
    the light twin, where it is inside the wall (T-4009)."""
    return (2,) if _LIGHT else ()

#: name -> (library, fabric or None, linear colour, roughness, fire role, extra)
MATERIALS = {
    "stone_wall": ("k02", "limestone_lemont", (1.0, 1.0, 1.0), 0.88, "walls", {}),
    "marble_wall": ("k02", "limestone_bedford", (1.0, 1.0, 1.0), 0.84, "walls", {}),
    # stone darkened by a decade or more of soft-coal smoke, as the 1860s photographs show it
    "stone_weathered": ("k02", "limestone_lemont", (0.58, 0.56, 0.52), 0.9, "walls", {}),
    "brick_wall": ("k03", "pressed_red_running", (1.0, 1.0, 1.0), 0.9, "walls", {}),
    "brick_cream": ("k03", "common_buff_common_6", (1.0, 0.97, 0.86), 0.9, "walls", {}),
    "stone_trim": ("k02", "dressed_trim", (1.0, 1.0, 1.0), 0.86, "trim", {}),
    "iron_stone": (None, None, (0.62, 0.58, 0.50), 0.62, "iron", {}),
    "joint": (None, None, (0.20, 0.19, 0.17), 0.95, "walls", {}),
    "slate": ("k04", "slate_vermont", (1.0, 1.0, 1.0), 0.62, "roof", {}),
    "tin": ("k04", "tin_standing_seam_painted", (1.0, 1.0, 1.0), 0.6, "roof", {}),
    "tin_dark": (None, None, (0.07, 0.075, 0.07), 0.55, "roof", {}),
    "glass": (None, None, (0.05, 0.065, 0.075), 0.04, "glazing", {"alpha": 0.42}),
    "sash": (None, None, (0.16, 0.12, 0.08), 0.6, "glazing", {}),
    "backing": (None, None, (0.018, 0.017, 0.016), 1.0, "glazing", {}),
    "door": (None, None, (0.24, 0.14, 0.07), 0.55, "glazing", {}),
    "iron": (None, None, (0.05, 0.05, 0.055), 0.55, "iron", {}),
    "clock": (None, None, (0.80, 0.78, 0.72), 0.5, "roof", {}),
    "awning": (None, None, (0.62, 0.57, 0.46), 0.95, "roof", {}),
    # T-3689: the frame city, in the 1835 town's own wood (textures/chicago_1835_pbr):
    # white-lead clapboard (painted, a record's `tint` gives its colour), the same boards
    # unpainted and weathered, sawn boards for barns and sheds, and weathered shingles
    "clapboard": ("k1835", "walls/clapboard_white_lead_paint", (1.0, 1.0, 1.0), 0.7, "walls", {}),
    "clapboard_bare": ("k1835", "walls/clapboard_weathered_oak", (1.0, 1.0, 1.0), 0.86, "walls", {}),
    "boards": ("k1835", "walls/vertical_sawn_board", (1.0, 1.0, 1.0), 0.88, "walls", {}),
    "shingle": ("k1835", "roofs/wood_shingles_weathered", (1.0, 1.0, 1.0), 0.85, "roof", {}),
    "wood_trim": (None, None, (0.40, 0.37, 0.32), 0.8, "trim", {}),
    "wood_white": (None, None, (0.80, 0.79, 0.74), 0.7, "trim", {}),
    # the old City Cemetery's grass-grown grave mounds (T-3689): sod, a flat colour
    "sod": (None, None, (0.11, 0.15, 0.05), 0.97, "walls", {}),
    # and the lake shore's sand, the 1835 kit's own dune sand
    "sand": ("k1835", "ground/lake_michigan_dune_sand", (1.0, 1.0, 1.0), 0.95, "walls", {}),
    # and the Water Tower's grounds (T-3689): a stone kerb and the iron railing on it, in
    # the 1835 kit's limestone and forged iron (small maps, where K02's stone is not)
    "rubble_stone": ("k1835", "masonry/limestone_rubble_lime_mortar", (1.0, 1.0, 1.0), 0.9, "walls", {}),
    "wrought_iron": ("k1835", "props/wrought_iron_forged", (1.0, 1.0, 1.0), 0.6, "iron", {}),
    # T-3888: a ball ground's and a college yard's ground and timber work. Painted boards
    # (a fence's lettered advertisements, a scoreboard, a sign over a gate) take their
    # letters from the record's own `sheet` (a painted atlas, `assets/textures/
    # landmark_1871_sheets/<name>.jpg`, and its layout `.json`), placed by explicit UVs
    "lettered": ("sheet", None, (1.0, 1.0, 1.0), 0.85, "walls", {}),
    "turf": (None, None, (0.16, 0.22, 0.08), 0.97, "walls", {}),
    "dirt": ("k1835", "ground/lake_michigan_dune_sand", (0.62, 0.50, 0.40), 0.97, "walls", {}),
    "canvas": (None, None, (0.82, 0.80, 0.74), 0.9, "roof", {}),
    "flag": (None, None, (0.72, 0.12, 0.10), 0.9, "roof", {}),
    # the ball ground's seats, benches and goods (Kevin 2026-12-01, "a grey blob"): planks that
    # read as planks. `grain: v` lays a map whose grain runs up the image along the face's run
    # instead, so a seat's or a crate's boards run along it
    "plank": ("k1835", "waterfront/plank_walk_weathered", (1.0, 1.0, 1.0), 0.86, "trim", {}),
    "plank_fresh": ("k1835", "timber/fresh_sawn_framing", (1.0, 1.0, 1.0), 0.8, "trim", {"grain": "v"}),
    "staves": ("k1835", "timber/sawn_board_weathered", (1.0, 1.0, 1.0), 0.82, "trim", {}),
    # T-4147: the old City Cemetery's stones (`markers`): a marble tablet a few years in the
    # weather, the same marble grey and blotched after twenty, and the lettering cut into them,
    # dark in its own shadow; the soil splashed up a stone's foot and the green of the damp
    # (NPS Preservation Brief 48: marble and limestone "more vulnerable to weathering")
    "marble_stone": ("k02", "limestone_bedford", (0.88, 0.88, 0.86), 0.8, "walls", {}),
    "marble_old": ("k02", "limestone_lemont", (0.80, 0.81, 0.78), 0.88, "walls", {}),
    "incised": (None, None, (0.11, 0.11, 0.10), 0.95, "walls", {}),
    # T-4194: the old Catholic Cemetery's wooden crosses, "somber with black paint or bright
    # with fanciful colors" (Pinkerton 1878, p. 75): the paint a few years in the weather
    "paint_black": (None, None, (0.035, 0.034, 0.032), 0.78, "trim", {}),
    "paint_blue": (None, None, (0.13, 0.21, 0.33), 0.8, "trim", {}),
    "paint_red": (None, None, (0.36, 0.10, 0.07), 0.8, "trim", {}),
    "grime": (None, None, (0.09, 0.085, 0.06), 0.97, "walls", {}),
    # T-4168 (the Court House "reads flat grey close up", PR 2710; "photo maps for the landmark
    # materials", PR 2615): photographed finishes, the same CC0 scans the context city's walls and
    # roofs wear (assets/textures/photo_1871_cc0, T-3951). The K02 libraries' walling is a smooth
    # tint whose joints are geometry (`course_m`), so a block without courses read as one flat
    # sheet; these carry their stones' joints, faces and wear in the map. A record opts in by its
    # composition's `"finish": "photo"` (PHOTO_FINISH), so every other landmark keeps its bytes.
    # Appended last: MATERIALS' order is the GLB's material order.
    "ashlar_wall": ("cc0", "limestone_ashlar_pale", (1.0, 1.0, 1.0), 0.86, "walls", {}),
    "ashlar_stone": ("cc0", "limestone_ashlar_pale", (0.85, 0.83, 0.8), 0.88, "walls", {}),
    "ashlar_sooted": ("cc0", "limestone_sooted", (1.0, 1.0, 1.0), 0.9, "walls", {}),
    "slate_dark": ("cc0", "slate", (1.0, 1.0, 1.0), 0.6, "roof", {}),
    # T-4629: dressed stone as one flat colour (the K02 dressed-trim sheet's own mean), for a
    # composition whose `"finish": "plain_trim"` (PLAIN_TRIM) leaves that sheet out of its GLB: on a
    # works or a rubble church the trim is sills, copings and caps, and its normal map was most
    # of the model's bytes. Appended last, as above.
    "stone_plain": (None, None, (0.59, 0.54, 0.42), 0.86, "trim", {}),
    # T-4628 (the owner's walkthrough, 2026-12-24: the O'Leary cottage "a clean white box", its
    # barn "stretched wood grain"): the frame city's unpainted wood from the same photographed
    # CC0 scans, at their own size (the 1835 maps above are embedded at 256 px, so a barn wall's
    # one 4.6 m board map read as stretched grain). Weathered lap siding, the same siding under
    # old whitewash, rough vertical barn boards, weathered wood shingles, a board door, and bare
    # weathered trim. Appended last: MATERIALS' order is the GLB's material order.
    "siding_weathered": ("cc0", "siding_weathered", (1.0, 1.0, 1.0), 0.9, "walls", {"px": WOOD_PX}),
    "siding_whitewash": ("cc0", "clapboard_painted", (0.74, 0.72, 0.66), 0.84, "walls", {"px": WOOD_PX}),
    "boards_weathered": ("cc0", "boards_weathered", (1.0, 1.0, 1.0), 0.9, "walls", {"px": WOOD_PX}),
    "shingle_wood": ("cc0", "shingle_wood", (1.0, 1.0, 1.0), 0.88, "roof", {"px": WOOD_PX}),
    "door_boards": ("cc0", "boards_weathered", (0.86, 0.8, 0.72), 0.86, "glazing", {"px": WOOD_PX}),
    "wood_weathered": (None, None, (0.19, 0.165, 0.14), 0.9, "trim", {}),
    "wood_whitewash": (None, None, (0.62, 0.6, 0.54), 0.84, "trim", {}),
    # the dark stripe of a shop awning's duck (`awning`). The photographs are brown prints, so
    # the stripes are seen and their colour is ours (L-awning-porch-4959)
    "awning_stripe": (None, None, (0.34, 0.20, 0.15), 0.95, "roof", {}),
}
ROLE_OF = {k: v[4] for k, v in MATERIALS.items()}
WALL_MAT = {"marble": "marble_wall", "lockport_marble": "marble_wall", "limestone": "stone_wall",
            "lockport_weathered": "stone_weathered", "limestone_pale": "marble_wall",
            "brick_red": "brick_wall", "brick_cream": "brick_cream", "iron_stone": "iron_stone",
            "clapboard": "clapboard", "clapboard_bare": "clapboard_bare", "boards": "boards",
            "sod": "sod", "sand": "sand", "limestone_rubble": "rubble_stone", "wrought_iron": "wrought_iron",
            "siding_weathered": "siding_weathered", "siding_whitewash": "siding_whitewash",
            "boards_weathered": "boards_weathered"}
#: T-4168: a composition's `"finish": "photo"` wears the photographed CC0 finishes in place of
#: the K02/K04 walling and slate, the record's fabric names (and so its card's words) unchanged
PHOTO_FINISH = {"marble_wall": "ashlar_wall", "stone_wall": "ashlar_stone",
                "stone_weathered": "ashlar_sooted", "slate": "slate_dark"}
#: T-4629: a composition's `"finish": "plain_trim"` draws its dressed stone flat (see `stone_plain`)
PLAIN_TRIM = {"stone_trim": "stone_plain"}
FINISHES = {"photo": PHOTO_FINISH, "plain_trim": PLAIN_TRIM}
_FINISH = {}


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _mul(a, k):
    return (a[0] * k, a[1] * k, a[2] * k)


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _unit(v):
    m = math.sqrt(_dot(v, v)) or 1.0
    return (v[0] / m, v[1] / m, v[2] / m)


def _tile(mat: str) -> tuple:
    lib, fab = MATERIALS[mat][0], MATERIALS[mat][1]
    if lib == "k02":
        return tuple(json.loads((STONE / fab / "material.json").read_text())["tile_m"])
    if lib == "k04":
        return tuple(json.loads((ROOFS / fab / "material.json").read_text())["tile_m"])
    if lib == "k03":
        return tuple(json.loads((BRICK / "panel" / fab / "material.json").read_text())["tile_m"])
    if lib == "k1835":
        span = json.loads((T1835 / fab / "material.json").read_text())["span_m"]
        return (span, span)
    if lib == "cc0":
        return tuple(json.loads((PHOTO / fab / "material.json").read_text())["tile_m"])
    return (1.0, 1.0)


def _images(mat: str) -> dict:
    lib, fab = MATERIALS[mat][0], MATERIALS[mat][1]
    if lib == "k02":
        m = json.loads((STONE / fab / "material.json").read_text())
        return {"basecolor": STONE / fab / m["web"]["basecolor"], "normal": STONE / fab / m["web"]["normal_gl"]}
    if lib == "k04":
        m = json.loads((ROOFS / fab / "material.json").read_text())
        return {"basecolor": ROOFS / fab / m["web"]["basecolor"], "normal": ROOFS / fab / m["web"]["normal_gl"]}
    if lib == "k03":
        m = json.loads((BRICK / "panel" / fab / "material.json").read_text())
        return {"basecolor": BRICK / "panel" / fab / m["web"]["basecolor"],
                "normal": BRICK / "panel" / fab / m["web"]["normal_gl"]}
    if lib == "k1835":
        stem = fab.split("/")[-1]
        return {"basecolor": T1835 / fab / f"{stem}_basecolor.png", "normal": T1835 / fab / f"{stem}_normal_gl.png"}
    if lib == "cc0":
        m = json.loads((PHOTO / fab / "material.json").read_text())["maps"]
        return {"basecolor": PHOTO / fab / m["basecolor"]["file"], "normal": PHOTO / fab / m["normal_gl"]["file"]}
    return {}


def _image_bytes(src: Path, px: int | None = None) -> bytes:
    """A map's bytes as the GLB embeds them: the K02-K04 web JPEGs as they are, the 1835
    PNG masters scaled to K1835_PX and saved as JPEG (as city_context_emit does); a map
    whose material names its own size (`px`, T-4628) scaled to that."""
    if src.suffix == ".png" or px:
        import io
        from PIL import Image
        px = px or K1835_PX
        im = Image.open(src).convert("RGB").resize((px, px), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=88, optimize=False)
        return buf.getvalue()
    return src.read_bytes()


def texture_files() -> list:
    """Every map a landmark may embed: mesh_inputs hashes them (the painted sheets too)."""
    return sorted({p for m in MATERIALS for p in _images(m).values()} | set(SHEETS.glob("*.jpg")) | set(SHEETS.glob("*.json")))


class _Prim:
    def __init__(self, tile):
        self.tile = tile
        self.pos, self.nrm, self.uv, self.conf, self.idx = [], [], [], [], []


class Mesh:
    """Indexed, flat-shaded faces per material, with metric UVs (the K01 rule:
    TEXCOORD_0 = surface metres over the tile, image y up the wall)."""

    def __init__(self):
        self.prims = {}
        #: a level face's run: its map's u lies along this (x, y, 0) instead of x, so a stand's
        #: treads and seats have their boards along the row whichever way the row runs
        self.along = None
        #: flags that fly in the wind: drawn by the renderer's cloth (flags.js), not here
        self.flags = []
        #: (x, y) of the vertical axis a round thing is drawn about while `round_about` holds it:
        #: a face looking out from that axis takes smooth normals, bent to each corner's own
        #: bearing, so a many-sided drum shades as a cylinder (the 1871 smoothing sweep)
        self.radial = None

    @contextlib.contextmanager
    def round_about(self, x, y):
        """Faces drawn inside this look out from the vertical axis through (x, y) and are
        shaded round about it (see `radial`); the cap's and foot's level faces stay flat."""
        prior, self.radial = self.radial, (x, y)
        try:
            yield
        finally:
            self.radial = prior

    def _radial_normals(self, pts, n):
        """Each corner's normal: the face's own, turned about the axis to that corner's bearing.
        None (flat) for a face that does not look out from the axis: a level cap, a reveal."""
        cx, cy = self.radial
        h = math.hypot(n[0], n[1])
        if h < 0.2:
            return None
        gx = _seqsum(p[0] for p in pts) / len(pts) - cx
        gy = _seqsum(p[1] for p in pts) / len(pts) - cy
        g = math.hypot(gx, gy)
        if g < 1e-6 or (n[0] * gx + n[1] * gy) / (h * g) < 0.9:
            return None
        am = math.atan2(n[1], n[0])
        out = []
        for p in pts:
            dx, dy = p[0] - cx, p[1] - cy
            if math.hypot(dx, dy) < 1e-6:   # a cone's apex on the axis keeps its face's normal
                out.append(n)
                continue
            d = (math.atan2(dy, dx) - am + math.pi) % (2 * math.pi) - math.pi
            c, s = math.cos(d), math.sin(d)
            out.append((n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]))
        return out

    def _prim(self, mat):
        mat = _FINISH.get(mat, mat)
        if mat not in self.prims:
            self.prims[mat] = _Prim(_tile(mat))
        return self.prims[mat]

    def face(self, mat, pts, conf, hint=None, normals=None, uvm=None):
        """A planar convex polygon. Wound to face `hint` when given, else as passed. `normals`,
        one a corner, shades it smooth (a round thing's side); else it is flat, unless
        `round_about` holds an axis it looks out from. `uvm`, one a corner, is its own metric
        (u, v) on the surface, where the map must run unbroken from one face onto the next
        (a curved soffit's chords); else each face lays the map on its own plane."""
        n = (0.0, 0.0, 0.0)
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            n = _add(n, ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]),
                         (a[0] - b[0]) * (a[1] + b[1])))
        if _dot(n, n) < 1e-14:
            return
        n = _unit(n)
        if hint is not None and _dot(n, hint) < 0:
            pts = list(reversed(pts))
            n = _mul(n, -1)
            if normals is not None:
                normals = list(reversed(normals))
            if uvm is not None:
                uvm = list(reversed(uvm))
        if normals is None and self.radial is not None:
            normals = self._radial_normals(pts, n)
        pr = self._prim(mat)
        tu, tv = pr.tile
        if abs(n[2]) > 0.95:
            t = self.along or (1.0, 0.0, 0.0)
        else:
            t = _unit((-n[1], n[0], 0.0))
        b = _cross(n, t)
        grain_v = MATERIALS[mat][5].get("grain") == "v"
        base = len(pr.pos)
        for i, p in enumerate(pts):
            pr.pos.append(p)
            pr.nrm.append(n if normals is None else normals[i])
            u, v = (_dot(p, t) / tu, -_dot(p, b) / tv) if uvm is None else (uvm[i][0] / tu, -uvm[i][1] / tv)
            pr.uv.append((v, u) if grain_v else (u, v))
            pr.conf.append(conf)
        for i in range(1, len(pts) - 1):
            pr.idx += [base, base + i, base + i + 1]

    def quad(self, mat, a, b, c, d, conf, hint=None, normals=None, uvm=None):
        self.face(mat, [a, b, c, d], conf, hint, normals, uvm)

    def face_uv(self, mat, pts, uvs, conf, hint):
        """A planar convex polygon with its own UVs (glTF's, v down from the image's top):
        a lettered board's cell of its sheet (T-3888)."""
        n = (0.0, 0.0, 0.0)
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            n = _add(n, ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]),
                         (a[0] - b[0]) * (a[1] + b[1])))
        if _dot(n, n) < 1e-14:
            return
        n = _unit(n)
        if _dot(n, hint) < 0:
            pts, uvs = list(reversed(pts)), list(reversed(uvs))
            n = _mul(n, -1)
        pr = self._prim(mat)
        base = len(pr.pos)
        for p, uv in zip(pts, uvs):
            pr.pos.append(p)
            pr.nrm.append(n)
            pr.uv.append(uv)
            pr.conf.append(conf)
        for i in range(1, len(pts) - 1):
            pr.idx += [base, base + i, base + i + 1]

    def box(self, mat, corners, conf, skip=()):
        """A convex hexahedron from its 8 corners: bottom 0-3, top 4-7, each ring the same way
        round. Faces wound outward from its centre; `skip` names faces left out
        ('bottom', 'top', 0..3 for the sides from corner i to i+1)."""
        c = _mul(corners[0], 0.0)
        for p in corners:
            c = _add(c, _mul(p, 1 / 8))
        faces = {"bottom": [corners[0], corners[1], corners[2], corners[3]],
                 "top": [corners[4], corners[5], corners[6], corners[7]]}
        for i in range(4):
            j = (i + 1) % 4
            faces[i] = [corners[i], corners[j], corners[j + 4], corners[i + 4]]
        for k, f in faces.items():
            if k in skip:
                continue
            fc = _mul(_add(_add(f[0], f[1]), _add(f[2], f[3])), 0.25)
            self.face(mat, f, conf, _sub(fc, c))

    def prism(self, mat, ring, z0, z1, conf, top=True, bottom=False, center=None):
        """A vertical prism over a convex ring of (x, y)."""
        n = len(ring)
        cx = _seqsum(p[0] for p in ring) / n
        cy = _seqsum(p[1] for p in ring) / n
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            mid = ((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy, 0.0)
            self.quad(mat, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1), conf, mid)
        if top:
            self.face(mat, [(p[0], p[1], z1) for p in ring], conf, (0, 0, 1))
        if bottom:
            self.face(mat, [(p[0], p[1], z0) for p in ring], conf, (0, 0, -1))

    @property
    def triangles(self):
        return _seqsum(len(p.idx) // 3 for p in self.prims.values())


class Frame:
    """A wall's own frame: s along it (left to right seen from outside), z up, d outward."""

    def __init__(self, origin, tangent, normal):
        self.o, self.t, self.n = origin, tangent, normal

    def p(self, s, z, d=0.0):
        return (self.o[0] + self.t[0] * s + self.n[0] * d,
                self.o[1] + self.t[1] * s + self.n[1] * d, z)

    @property
    def out(self):
        return (self.n[0], self.n[1], 0.0)

    def fbox(self, m, mat, s0, s1, z0, z1, d0, d1, conf, skip=()):
        """A box in this frame: s0-s1 along, z0-z1 up, d0-d1 out (d1 > d0)."""
        cs = [self.p(s0, z0, d1), self.p(s1, z0, d1), self.p(s1, z0, d0), self.p(s0, z0, d0)]
        cs += [(q[0], q[1], z1) for q in cs]
        m.box(mat, cs, conf, skip)


def face_frame(box, face):
    x0, y0, x1, y1 = box
    if face == "S":
        return Frame((x0, y0), (1, 0), (0, -1)), x1 - x0
    if face == "N":
        return Frame((x1, y1), (-1, 0), (0, 1)), x1 - x0
    if face == "E":
        return Frame((x1, y0), (0, 1), (1, 0)), y1 - y0
    return Frame((x0, y1), (0, -1), (-1, 0)), y1 - y0


# --------------------------------------------------------------------------- openings


#: How many chords an opening's curved head is drawn with, by the span it shows a visitor on
#: the walk (the 1871 smoothing sweep, round 2). Eight over a half circle, and four over a
#: segmental head or each side of a pointed one, was every head's count: a shop front's or a
#: portal's arch read as a polygon from the walk. (span from, chords) rows, the last that fits;
#: a head that shows narrower than the first row keeps the old counts.
HEAD_CHORDS = {
    "round": ((1.5, 12), (2.5, 16), (4.0, 24), (8.0, 32)),
    "segment": ((1.5, 6),),
    "pointed": ((1.5, 6), (2.5, 8)),
}
#: The phone's twin (round 3): the same rows but for its segmental and its lesser pointed heads.
HEAD_CHORDS_LIGHT = {
    "round": ((1.5, 12), (2.5, 16), (4.0, 24)),
    "segment": (),
    "pointed": ((2.5, 8),),
}
#: Where that visitor stands: off the front (m), eye above the ground (m). A head up a wall is
#: farther from the eye, and its span counts for less: w x STAND_M / its distance.
STAND_M, EYE_M = 6.0, 1.6


def _chords(kind, w, n, z=0.0):
    """The chord count of a `kind` head spanning `w` and springing at height `z`; `n` where no
    row of its twin's table fits."""
    shown = w * STAND_M / math.hypot(STAND_M, max(0.0, z - EYE_M))
    for span, k in (HEAD_CHORDS_LIGHT if _LIGHT else HEAD_CHORDS)[kind]:
        if shown >= span - 1e-9:
            n = k
    return n


def _is_disc(o):
    """A round window: an `oculus` as high as it is wide is a whole circle, not a round head
    on a square foot (the 1871 smoothing sweep, round 2)."""
    return o["kind"] == "oculus" and abs(o["h"] - o["w"]) < 1e-6


def _arc_under(a, b, zt, n):
    """The lower half of a round window's circle, left to right under its centre line zt."""
    r = (b - a) / 2
    return [((a + b) / 2 - r * math.cos(math.pi * i / n), zt - r * math.sin(math.pi * i / n)) for i in range(n + 1)]


def _arc_centres(o, a, b, zt, arc):
    """For each chord of `_arc`'s head, the (s, z) centre its curve is struck from: what a
    reveal's or a hood's face on that chord is shaded round. None for a flat head."""
    w = b - a
    kind = o["kind"].removeprefix("open_")
    k = len(arc) - 1
    if kind in ("round", "pair_round", "door_round", "oculus"):
        return [((a + b) / 2, zt)] * k
    if kind == "segment":
        rise = o.get("rise", w * 0.15)
        return [((a + b) / 2, zt + rise - (w * w / 4 + rise * rise) / (2 * rise))] * k
    if kind in ("pointed", "door_pointed"):
        return [(b, zt)] * (k // 2) + [(a, zt)] * (k // 2)
    return None


def _arc(o, a, b, zt):
    """The head of an opening a-b whose rectangle stops at zt: points left to right."""
    w = b - a
    kind = o["kind"].removeprefix("open_")   # T-3944: an open archway has its head's shape
    if kind in ("round", "pair_round", "door_round", "oculus"):
        r = w / 2
        n = o.get("chords") or _chords("round", w, 8, zt)
        return [((a + b) / 2 + r * math.cos(math.pi - math.pi * i / n), zt + r * math.sin(math.pi * i / n))
                for i in range(n + 1)]
    if kind == "segment":
        rise = o.get("rise", w * 0.15)
        R = (w * w / 4 + rise * rise) / (2 * rise)
        zc = zt + rise - R
        th = math.asin((w / 2) / R)
        n = _chords("segment", w, 4, zt)
        return [((a + b) / 2 + R * math.sin(-th + 2 * th * i / n), zc + R * math.cos(-th + 2 * th * i / n))
                for i in range(n + 1)]
    if kind in ("pointed", "door_pointed"):
        # an equilateral Gothic head (T-3689): each side struck from the far springer
        n = _chords("pointed", w, 4, zt)
        left = [(b + w * math.cos(math.pi - (math.pi / 3) * i / n), zt + w * math.sin(math.pi - (math.pi / 3) * i / n))
                for i in range(n + 1)]
        right = [(a + w * math.cos(math.pi / 3 - (math.pi / 3) * i / n), zt + w * math.sin(math.pi / 3 - (math.pi / 3) * i / n))
                 for i in range(1, n + 1)]
        return left + right
    return [(a, zt), (b, zt)]


def _soffit_normal(fr, p, c, sign):
    """The unit normal at head point `p` (s, z) of a curve struck from `c`: towards the
    centre (`sign` 1, a soffit) or away from it (-1, a hood's back)."""
    ds, dz = (c[0] - p[0]) * sign, (c[1] - p[1]) * sign
    ln = math.hypot(ds, dz) or 1.0
    return (fr.t[0] * ds / ln, fr.t[1] * ds / ln, dz / ln)


def curved_band(m, mat, fr, pts, cen, d0, d1, conf, sign):
    """The face swept from depth d0 to d1 along the curve `pts` [(s, z)] of frame `fr`, shaded
    round the centre `cen` (s, z) its chords are struck from, the map unbroken along it: a
    soffit that looks to the centre (`sign` 1) or a hood's back that looks away (-1)."""
    run = 0.0
    for p0, p1 in zip(pts, pts[1:]):
        n0, n1 = (_soffit_normal(fr, q, cen, sign) for q in (p0, p1))
        step = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        m.quad(mat, fr.p(*p0, d0), fr.p(*p1, d0), fr.p(*p1, d1), fr.p(*p0, d1), conf, _unit(_add(n0, n1)),
               [n0, n1, n1, n0], [(d0, run), (d0, run + step), (d1, run + step), (d1, run)])
        run += step


def _rise(o, w):
    k = o["kind"].removeprefix("open_")
    if k in ("round", "pair_round", "door_round", "oculus"):
        return w / 2
    if k == "segment":
        return o.get("rise", w * 0.15)
    if k in ("pointed", "door_pointed"):
        return w * math.sqrt(3) / 2
    return 0.0


def wall(m: Mesh, fr: Frame, s0, s1, z0, z1, openings, mat, conf, course=None, rustic=False):
    """The wall s0-s1 x z0-z1 of frame `fr`, cut by `openings` — each a dict with s (centre),
    w, z (sill above z0... given absolute here as zs) and h and kind — then courses on its
    solid pieces. Openings must lie inside the band and not overlap."""
    ops = sorted(openings, key=lambda o: o["s"])
    out = fr.out
    pieces = []
    x = s0
    for o in ops:
        a, b = o["s"] - o["w"] / 2, o["s"] + o["w"] / 2
        zs, zh = o["zs"], o["zs"] + o["h"]
        zt = zh - _rise(o, o["w"])
        if a > x + 1e-6:
            pieces.append((x, a, z0, z1))
        if zs > z0 + 1e-6:
            pieces.append((a, b, z0, zs))
        if zh < z1 - 1e-6:
            pieces.append((a, b, zh, z1))
        arc = _arc(o, a, b, zt)
        if len(arc) > 2:
            mid = len(arc) // 2
            tl, tr = fr.p(a, zh), fr.p(b, zh)
            for i in range(mid):
                m.face(mat, [tl, fr.p(*arc[i]), fr.p(*arc[i + 1])], conf, out)
            for i in range(mid, len(arc) - 1):
                m.face(mat, [tr, fr.p(*arc[i]), fr.p(*arc[i + 1])], conf, out)
            m.face(mat, [tl, fr.p(*arc[mid]), tr], conf, out)
            if _is_disc(o):   # the wall under a round window's centre line, cut to its circle
                low = _arc_under(a, b, zt, len(arc) - 1)
                bl, br = fr.p(a, zs), fr.p(b, zs)
                for i in range(mid):
                    m.face(mat, [bl, fr.p(*low[i]), fr.p(*low[i + 1])], conf, out)
                for i in range(mid, len(low) - 1):
                    m.face(mat, [br, fr.p(*low[i]), fr.p(*low[i + 1])], conf, out)
                m.face(mat, [bl, fr.p(*low[mid]), br], conf, out)
        x = b
    if s1 > x + 1e-6:
        pieces.append((x, s1, z0, z1))
    for (a, b, za, zb) in pieces:
        m.quad(mat, fr.p(a, za), fr.p(b, za), fr.p(b, zb), fr.p(a, zb), conf, out)
        if course and not _LIGHT:
            step = course
            z = math.floor(za / step) * step + step
            while z < zb - 0.02:
                th = 0.035 if rustic else 0.012
                m.quad("joint", fr.p(a, z - th / 2, 0.004), fr.p(b, z - th / 2, 0.004),
                       fr.p(b, z + th / 2, 0.004), fr.p(a, z + th / 2, 0.004), conf, out)
                z += step


#: How far past its opening's edges the dark panel behind a window may reach (m), inside the
#: wall that hides it: the panel hangs 0.4 m behind the glass, and cut to the opening's own
#: outline it left a crescent of sky round every arched head seen from the walk.
PANEL_REACH_M = 0.35


def _dark_panel(m, fr, o, ring, depth, conf):
    """The dark behind a window's glass. In a solid wall it is a plain rectangle, two triangles
    however round the head: what shows the head's curve is the wall in front of it (the 1871
    smoothing sweep, round 3). `panel` says so: how far the wall that hides it runs, [s0, s1]
    and its top, or None to keep to the opening's own width and height (a tower's narrow face,
    a storey with an archway through it). A hollow block's wall, whose back is seen, and a
    trim's lights pass none and keep the opening's outline."""
    d = -depth - o.get("back", 0.4)
    if "panel" not in o:
        m.face("backing", [fr.p(q[0], q[1], d) for q in ring], conf, fr.out)
        return
    a, b = o["s"] - o["w"] / 2, o["s"] + o["w"] / 2
    z0, z1 = o["zs"], o["zs"] + o["h"]
    if o["panel"]:
        lo, hi, top = o["panel"]
        a, b = min(a, max(lo, a - PANEL_REACH_M)), max(b, min(hi, b + PANEL_REACH_M))
        z1 = max(z1, min(top, z1 + PANEL_REACH_M))
    m.quad("backing", fr.p(a, z0, d), fr.p(b, z0, d), fr.p(b, z1, d), fr.p(a, z1, d), conf, fr.out)


def opening_fill(m: Mesh, fr: Frame, o, conf, trim="stone_trim"):
    """Reveal, glazing, sash, sill and head of one cut opening."""
    a, b = o["s"] - o["w"] / 2, o["s"] + o["w"] / 2
    zs, zh = o["zs"], o["zs"] + o["h"]
    zt = zh - _rise(o, o["w"])
    kind = o["kind"]
    depth = o.get("depth", 0.30)
    arc = _arc(o, a, b, zt)
    # a curved head's soffit is shaded round the centre each chord is struck from (`rcen`, one
    # a ring edge, None for a jamb or a sill), and its map runs unbroken along the curve, so the
    # chords read as one curved face (the 1871 smoothing sweep, round 2)
    cen = _arc_centres(o, a, b, zt, arc) or []
    disc = _is_disc(o)
    if disc:   # a round window: the circle whole, from its left side round under and back over
        ring = _arc_under(a, b, zt, len(arc) - 1) + list(reversed(arc))[1:-1]
        rcen = [cen[0]] * len(ring)
    else:
        # outline anticlockwise seen from outside: a,zs -> b,zs -> up right side -> arc right to left
        ring = [(a, zs), (b, zs)] + list(reversed(arc))
        rcen = [None, None] + list(reversed(cen)) + [None]
    cx = (a + b) / 2
    cz = (zs + zh) / 2
    run = 0.0
    for i in range(len(ring)):
        p0, p1 = ring[i], ring[(i + 1) % len(ring)]
        if abs(p0[0] - p1[0]) < 1e-9 and abs(p0[1] - p1[1]) < 1e-9:
            continue
        mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        hint_s, hint_z = cx - mid[0], cz - mid[1]
        hint = (fr.t[0] * hint_s, fr.t[1] * hint_s, hint_z)
        if kind.startswith("open_") and abs(p0[1] - zs) < 1e-9 and abs(p1[1] - zs) < 1e-9:
            continue   # T-3944: an open archway has no sill; the track runs through it
        nrm = uvm = None
        if cen and rcen[i]:
            n0, n1 = (_soffit_normal(fr, p, rcen[i], 1.0) for p in (p0, p1))
            step = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
            nrm, uvm = [n0, n1, n1, n0], [(0.0, run), (0.0, run + step), (-depth, run + step), (-depth, run)]
            run += step
        m.quad(o.get("reveal", "stone_wall"), fr.p(p0[0], p0[1], 0), fr.p(p1[0], p1[1], 0),
               fr.p(p1[0], p1[1], -depth), fr.p(p0[0], p0[1], -depth), conf, hint, nrm, uvm)
    if kind.startswith("open_"):
        return   # T-3944: a train shed's track arch is open — no glass, sash, sill or head
    back = [fr.p(q[0], q[1], -depth) for q in ring]
    if o.get("pane_grid"):
        from archetypes import landmark_classical
        landmark_classical.sash(m, fr, o, ring, zt, depth, conf, trim)
    elif kind.startswith("door") and o.get("leaf"):
        _board_door(m, fr, o, a, b, zs, zt, depth, conf)
    elif kind.startswith("door"):
        leaf_top = zs + o["door_h"] if o.get("door_h") else zt
        if o.get("door_h"):  # T-4473: Crosby's tall arch continues over the leaves
            m.face("backing", [fr.p(x, y, -depth - 0.1) for x, y in ring], conf, fr.out)
            fan = [(a, leaf_top), (b, leaf_top)] + list(reversed(arc))
            m.face("glass", [fr.p(x, y, -depth) for x, y in fan], conf, fr.out)
            back = [fr.p(x, y, -depth) for x, y in ((a, zs), (b, zs), (b, leaf_top), (a, leaf_top))]
        m.face("door", back, conf, fr.out)
        # the leaves' meeting stile and panels' rails, read as dark lines
        m.quad("iron", fr.p(cx - 0.03, zs, -depth + 0.01), fr.p(cx + 0.03, zs, -depth + 0.01),
               fr.p(cx + 0.03, leaf_top, -depth + 0.01), fr.p(cx - 0.03, leaf_top, -depth + 0.01), conf, fr.out)
        if zh - zs > 3.2:   # a fanlight over the leaves
            m.quad("sash", fr.p(a, leaf_top - 0.08, -depth + 0.02), fr.p(b, leaf_top - 0.08, -depth + 0.02),
                   fr.p(b, leaf_top, -depth + 0.02), fr.p(a, leaf_top, -depth + 0.02), conf, fr.out)
    else:
        _dark_panel(m, fr, o, ring, depth, conf)
        m.face("glass", back, conf, fr.out)
        if o.get("mullion"):
            half = o["mullion"] / 2
            fr.fbox(m, trim, cx - half, cx + half, zs, zh, -depth + 0.025, -0.04, conf)
        gd = -depth + 0.015
        bar = 0.05 if kind != "store" else 0.09
        bars = []
        if o.get("tracery"):
            _window_tracery(m, fr, o, zt, depth, conf, trim)
            if not _LIGHT:
                bars.append(("h", zs + (zt - zs) * 0.46))
        elif _LIGHT and kind != "store":
            pass   # T-4009: the light twin's glass is the glass alone, over its backing
        elif kind == "store":
            n = max(1, round((b - a) / 1.6))
            for k in range(1, n):
                bars.append(("v", a + (b - a) * k / n))
            bars.append(("h", zt - 0.55))
        elif o.get("lights"):
            # T-4628: a double-hung sash's own lights, `[across, up each sash]` (six over six is
            # [3, 2]): the meeting rail at mid-height, thin glazing bars between the panes
            nx, nz = o["lights"]
            for j in range(1, nx):
                bars.append(("v", a + (b - a) * j / nx, 0.022))
            for j in range(1, 2 * nz):
                bars.append(("h", zs + (zt - zs) * j / (2 * nz), 0.05 if j == nz else 0.022))
        else:
            if (b - a) > 0.75 or kind == "pair_round":
                bars.append(("v", cx))
            if kind != "oculus":
                bars.append(("h", zs + (zt - zs) * 0.52))
        mat = "iron" if kind == "store" else o.get("sash", "sash")
        for k, v, *own in bars:
            bar = own[0] if own else (0.05 if kind != "store" else 0.09)
            if k == "v":
                top = zh if kind in ("round", "pair_round", "segment", "oculus", "pointed") else zt
                m.quad(mat, fr.p(v - bar / 2, zs, gd), fr.p(v + bar / 2, zs, gd),
                       fr.p(v + bar / 2, top, gd), fr.p(v - bar / 2, top, gd), conf, fr.out)
            else:
                m.quad(mat, fr.p(a, v - bar / 2, gd), fr.p(b, v - bar / 2, gd),
                       fr.p(b, v + bar / 2, gd), fr.p(a, v + bar / 2, gd), conf, fr.out)
        if kind != "store" and not _LIGHT and not disc:   # the frame round the sash, inside the reveal
            f = 0.07
            sm = o.get("sash", "sash")
            m.quad(sm, fr.p(a, zs, gd), fr.p(b, zs, gd), fr.p(b, zs + f, gd), fr.p(a, zs + f, gd), conf, fr.out)
            m.quad(sm, fr.p(a, zs, gd), fr.p(a + f, zs, gd), fr.p(a + f, zt, gd), fr.p(a, zt, gd), conf, fr.out)
            m.quad(sm, fr.p(b - f, zs, gd), fr.p(b, zs, gd), fr.p(b, zt, gd), fr.p(b - f, zt, gd), conf, fr.out)
            if o.get("lights"):   # and the head of the upper sash
                m.quad(sm, fr.p(a, zt - f, gd), fr.p(b, zt - f, gd), fr.p(b, zt, gd), fr.p(a, zt, gd), conf, fr.out)
    if o.get("shuttered"):
        # Closed louvres in front of the sash, framed by two stiles and rails.
        fr.fbox(m, "sash", a, b, zs, zh, -0.04, 0.015, conf)
        for x in (a, b):
            fr.fbox(m, "wood_trim", x - 0.045, x + 0.045, zs, zh, 0, 0.10, conf)
        for z in (zs, zh):
            fr.fbox(m, "wood_trim", a - 0.05, b + 0.05, z - 0.04, z + 0.04, 0, 0.11, conf)
        count = max(1, round((zh - zs) / (0.13 if _LIGHT else 0.09)))
        for i in range(count):
            z = zs + (zh - zs) * (i + 0.5) / count
            m.quad("wood_trim", fr.p(a, z - 0.03, 0.09), fr.p(b, z - 0.03, 0.09),
                   fr.p(b, z + 0.03, 0.02), fr.p(a, z + 0.03, 0.02), conf, fr.out)
    if o.get("casing"):
        # T-4628: a frame house's plain board casing round the opening, on the siding's face:
        # two side boards and a head board with a drip cap over it
        cw = o["casing"]
        cm = o.get("casing_material", trim)
        cp = 0.028
        for e0, e1 in ((a - cw, a), (b, b + cw)):
            fr.fbox(m, cm, e0, e1, zs, zh, -0.01, cp, conf, skip=("bottom",) + _BACK())
        fr.fbox(m, cm, a - cw - 0.02, b + cw + 0.02, zh, zh + cw * 1.15, -0.01, cp + 0.008, conf, skip=_BACK())
        if not _LIGHT:
            fr.fbox(m, cm, a - cw - 0.05, b + cw + 0.05, zh + cw * 1.15, zh + cw * 1.15 + 0.03, -0.01, cp + 0.045, conf, skip=_BACK())
    # sill
    if kind not in ("store", "door_round", "door_flat", "door_pointed", "oculus"):
        fr.fbox(m, o.get("casing_material", trim) if o.get("casing") else trim, a - 0.1, b + 0.1, zs - 0.12, zs, -0.02, 0.09,
                conf, skip=("bottom",) + _BACK())
    hood = o.get("hood", "none")
    if hood == "cornice" and _LIGHT:   # T-4009: the hood's frieze and cap as one block
        fr.fbox(m, trim, a - 0.22, b + 0.22, zh + 0.05, zh + 0.44, -0.02, 0.12, conf, skip=_BACK())
    elif hood == "cornice":
        fr.fbox(m, trim, a - 0.12, b + 0.12, zh + 0.05, zh + 0.30, -0.02, 0.06, conf, skip=("bottom",))
        fr.fbox(m, trim, a - 0.22, b + 0.22, zh + 0.30, zh + 0.44, -0.02, 0.17, conf)
    elif hood in ("arch", "segment") and len(arc) > 2:
        wband = o.get("hood_w", 0.16)
        cxz = ((a + b) / 2, zt)
        cen = _arc_centres(o, a, b, zt, arc)
        run = 0.0
        for i in range(len(arc) - 1):
            p0, p1 = arc[i], arc[i + 1]

            def outp(p):
                if o["kind"] == "segment":
                    return (p[0], p[1] + wband)
                dx, dz = p[0] - cxz[0], p[1] - cxz[1]
                r = math.hypot(dx, dz) or 1.0
                return (p[0] + dx / r * wband, p[1] + dz / r * wband)
            q0, q1 = outp(p0), outp(p1)
            m.quad(trim, fr.p(p0[0], p0[1], 0.07), fr.p(q0[0], q0[1], 0.07),
                   fr.p(q1[0], q1[1], 0.07), fr.p(p1[0], p1[1], 0.07), conf, fr.out)
            if _LIGHT:
                continue   # T-4009: the band's face alone; its 7 cm edge is seen edge-on
            nrm = uvm = None
            if cen:   # the band's back, shaded round the head's centre like the soffit under it
                n0, n1 = (_soffit_normal(fr, p, cen[i], -1.0) for p in (p0, p1))
                step = math.hypot(q1[0] - q0[0], q1[1] - q0[1])
                nrm, uvm = [n0, n1, n1, n0], [(0.0, run), (0.0, run + step), (0.07, run + step), (0.07, run)]
                run += step
            m.quad(trim, fr.p(q0[0], q0[1], 0.0), fr.p(q1[0], q1[1], 0.0),
                   fr.p(q1[0], q1[1], 0.07), fr.p(q0[0], q0[1], 0.07), conf,
                   (fr.t[0] * ((q0[0] + q1[0]) / 2 - cxz[0]), fr.t[1] * ((q0[0] + q1[0]) / 2 - cxz[0]),
                    (q0[1] + q1[1]) / 2 - cxz[1]), nrm, uvm)
        fr.fbox(m, trim, cx - 0.12, cx + 0.12, zh - 0.10, zh + 0.22, -0.02, 0.12, conf, skip=("bottom",) + _BACK())
    elif hood == "crown":
        # T-3688: a large curved pediment on two consoles over the window's head (the
        # Chamber of Commerce's upper windows): the consoles stand at the springing, the
        # cornice runs over them and the segmental pediment rises off it
        zsp = zt
        w2 = (b - a) / 2 + 0.38
        for sc in (a - 0.2, b + 0.2):
            fr.fbox(m, trim, sc - 0.13, sc + 0.13, zsp - 0.7, zh + 0.12, -0.02, 0.2, conf, skip=("bottom",))
        fr.fbox(m, trim, cx - w2, cx + w2, zh + 0.12, zh + 0.34, -0.02, 0.24, conf)
        rise = w2 * 0.42
        n = 8 if _LIGHT else 16   # its curved top: sixteen chords, shaded round (the sweep, round 2)
        R = (w2 * w2 + rise * rise) / (2 * rise)
        zc = zh + 0.34 + rise - R
        th0 = math.asin(w2 / R)
        top = [(cx + R * math.sin(-th0 + 2 * th0 * i / n), zc + R * math.cos(-th0 + 2 * th0 * i / n)) for i in range(n + 1)]
        zb = zh + 0.34
        for i in range(n):
            (s0_, z0_), (s1_, z1_) = top[i], top[i + 1]
            m.face(trim, [fr.p(cx, zb, 0.2), fr.p(s0_, z0_, 0.2), fr.p(s1_, z1_, 0.2)], conf, fr.out)
        curved_band(m, trim, fr, top, (cx, zc), -0.02, 0.2, conf, -1.0)
        fr.fbox(m, trim, cx - 0.16, cx + 0.16, zh - 0.15, zh + 0.34 + rise * 0.8, -0.02, 0.26, conf, skip=("bottom",))
    elif hood == "pediment":
        fr.fbox(m, trim, a - 0.15, b + 0.15, zh + 0.05, zh + 0.25, -0.02, 0.12, conf, skip=("bottom",) + _BACK())
        pk = zh + 0.25 + (b - a + 0.4) * 0.22
        tri = [fr.p(a - 0.2, zh + 0.25, 0.13), fr.p(b + 0.2, zh + 0.25, 0.13), fr.p(cx, pk, 0.13)]
        m.face(trim, tri, conf, fr.out)
        for (p, q) in ((tri[0], tri[2]), (tri[2], tri[1])):
            pb, qb = _sub(p, _mul(fr.out, 0.15)), _sub(q, _mul(fr.out, 0.15))
            m.quad(trim, p, q, (q[0], q[1], q[2] + 0.06), (p[0], p[1], p[2] + 0.06), conf, (0, 0, 1))
            m.quad(trim, (p[0], p[1], p[2] + 0.06), (q[0], q[1], q[2] + 0.06),
                   (qb[0], qb[1], qb[2] + 0.06), (pb[0], pb[1], pb[2] + 0.06), conf, (0, 0, 1))


def _board_door(m: Mesh, fr: Frame, o, a, b, zs, zt, depth, conf):
    """T-4628: a door that is carpentry, where `door` was one flat sheet with a dark line down
    it. `leaf` "panel": a four-panel door, its stiles, rails and muntin standing 25 mm proud of
    the panels, a knob at the lock rail. `leaf` "batten": a board door, its boards upright, held
    by a batten top and bottom and a brace between them, on two strap hinges (`leaves` 2: a
    wagon door's pair). The leaf stands `depth` back in its frame."""
    style = o["leaf"]
    back = -depth
    if style == "panel":
        mat = o.get("door_material", "door")
        m.quad(mat, fr.p(a, zs, back), fr.p(b, zs, back), fr.p(b, zt, back), fr.p(a, zt, back), conf, fr.out)
        st, proud = 0.11, 0.025
        h = zt - zs
        lock = zs + h * 0.42
        cx = (a + b) / 2
        skip = ("bottom",) + _BACK()
        for e0, e1 in ((a, a + st), (b - st, b)):                       # the stiles
            fr.fbox(m, mat, e0, e1, zs, zt, back, back + proud, conf, skip=skip)
        for z0, z1 in ((zs, zs + 0.2), (lock - 0.07, lock + 0.07), (zt - 0.12, zt)):   # bottom, lock and top rails
            fr.fbox(m, mat, a + st, b - st, z0, z1, back, back + proud, conf, skip=_BACK())
        if not _LIGHT:
            for z0, z1 in ((zs + 0.2, lock - 0.07), (lock + 0.07, zt - 0.12)):   # the muntin between the panels
                fr.fbox(m, mat, cx - 0.045, cx + 0.045, z0, z1, back, back + proud, conf, skip=("bottom", "top") + _BACK())
        hand = b - st / 2 if o.get("hand", "right") == "right" else a + st / 2
        fr.fbox(m, "iron", hand - 0.025, hand + 0.025, lock - 0.025, lock + 0.025, back + proud, back + proud + 0.05, conf, skip=_BACK())
        return
    mat = o.get("door_material", "door_boards")
    bat = o.get("batten_material", "wood_weathered")
    n = int(o.get("leaves", 1))
    for k in range(n):
        l0, l1 = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
        if n > 1:   # a finger's gap where the leaves meet
            l0, l1 = l0 + (0.008 if k else 0.0), l1 - (0.008 if k < n - 1 else 0.0)
        m.quad(mat, fr.p(l0, zs, back), fr.p(l1, zs, back), fr.p(l1, zt, back), fr.p(l0, zt, back), conf, fr.out)
        zb, zc = zs + 0.22, zt - 0.22
        bw, proud = 0.13, 0.03
        for z in (zb, zc):
            fr.fbox(m, bat, l0 + 0.04, l1 - 0.04, z - bw / 2, z + bw / 2, back, back + proud, conf, skip=_BACK())
        # the brace, from the hinge side's foot up to the latch side's head
        hinge_left = (k % 2 == 0) if n > 1 else o.get("hand", "right") == "right"
        s_lo, s_hi = (l0 + 0.06, l1 - 0.06) if hinge_left else (l1 - 0.06, l0 + 0.06)
        z_lo, z_hi = zb + bw / 2, zc - bw / 2
        if not _LIGHT and z_hi - z_lo > 0.3:
            run = math.hypot(s_hi - s_lo, z_hi - z_lo)
            dz = bw / 2 * abs(s_hi - s_lo) / run * 2   # the board's width, measured up the door
            dz = min(dz, (z_hi - z_lo) * 0.5)
            ring = [(s_lo, z_lo), (s_hi, z_hi - dz), (s_hi, z_hi), (s_lo, z_lo + dz)]
            m.box(bat, [fr.p(s, z, back) for s, z in ring] + [fr.p(s, z, back + proud) for s, z in ring], conf, skip=("bottom",))
        # two strap hinges and a latch, iron
        hs = l0 if hinge_left else l1
        for z in (zb, zc):
            e0, e1 = (hs, hs + 0.38) if hinge_left else (hs - 0.38, hs)
            fr.fbox(m, "iron", e0, e1, z - 0.02, z + 0.02, back + proud, back + proud + 0.012, conf, skip=_BACK())
        if not _LIGHT:
            ls = l1 - 0.09 if hinge_left else l0 + 0.09
            lz = zs + min(1.05, (zt - zs) * 0.5)
            fr.fbox(m, "iron", ls - 0.05, ls + 0.05, lz - 0.015, lz + 0.015, back, back + 0.035, conf, skip=_BACK())


# --------------------------------------------------------------------------- facades


def bay_centres(spec, length):
    if spec is None:
        return []
    if "at" in spec:
        return [float(s) for s in spec["at"]]
    n = int(spec["n"])
    ml, mr = (spec.get("margin", [1.5, 1.5]) + [spec.get("margin", [1.5, 1.5])[0]])[:2] \
        if isinstance(spec.get("margin"), list) else (spec.get("margin", 1.5),) * 2
    if n == 1:
        return [length / 2]
    step = (length - ml - mr) / (n - 1)
    return [ml + step * i for i in range(n)]


def storey_z(block):
    z = [block.get("z0", 0.0)]
    for h in block["storeys"]:
        z.append(z[-1] + h)
    return z


def inner_wall(m: Mesh, fr: Frame, L, span, za, zb, ops, inner, conf, trim):
    """T-4157: the inside of a hollow block's face (a train shed you walk into), `thick`
    in from the outside, seen from within: the same openings cut through it, an open
    archway's reveal carried right through the wall, a door or window filled from inside
    where its outside fill stands."""
    th = inner.get("thick", 0.45)
    o2 = fr.p(L, 0.0, -th)
    fi = Frame((o2[0], o2[1]), (-fr.t[0], -fr.t[1]), (-fr.n[0], -fr.n[1]))
    mat = WALL_MAT.get(inner.get("wall", "boards"), inner.get("wall", "boards"))
    mirrored = []
    for o in ops:
        q = dict(o, s=L - o["s"], reveal=mat)
        if o["kind"].startswith("open_"):
            o["depth"] = th   # the outside reveal runs through to this face
        else:
            q["depth"] = max(0.02, th - o.get("depth", 0.30))
        mirrored.append(q)
    wall(m, fi, L - span[1], L - span[0], za, zb, mirrored, mat, conf)
    for q in mirrored:
        if not q["kind"].startswith("open_"):
            opening_fill(m, fi, q, conf, trim)


def _face_wall(block, fk):
    """The walling of one face of a block: the block's own, or the face's `wall` (T-4628: a
    frame cottage's street front whitewashed, its sides left bare)."""
    f = (block.get("faces") or {}).get(fk)
    own = f.get("wall") if isinstance(f, dict) else None
    return WALL_MAT[own or block.get("wall", "limestone")]


def awning(m: Mesh, fr: Frame, s, w, ztop, conf):
    """A shop awning let down over one bay: striped duck hung from a rail on the wall to a
    front rail out over the walk, sagging between them, with a scalloped valance, and the iron
    arms that hold the front rail off the wall. The cloth has an underside of its own, so it
    does not vanish over a visitor on the walk. Carbutt's Sherman House (No. 52), Clark's
    Field & Leiter and the Adams House engraving show striped awnings of this kind; the
    stripe's width, the sag and the scallop are ours (L-awning-porch-4959)."""
    out = 1.75
    drop = max(0.9, min(1.55, ztop - 3.1))   # its front rail stays over a tall man's hat
    val, scallop, thick = 0.2, 0.12, 0.012
    n = max(3, int(w / 0.3) | 1)             # an odd count, so both ends are the same stripe
    cuts = (0.0, 1.0) if _LIGHT else (0.0, 0.35, 0.7, 1.0)

    def at(u):   # (d, z) on the cloth, u from the wall to the front rail
        return 0.05 + (out - 0.05) * u, ztop - drop * u - 0.07 * 4 * u * (1 - u)

    a = s - w / 2
    zr = ztop - drop
    for i in range(n):
        s0, s1 = a + w * i / n, a + w * (i + 1) / n
        mat = "awning_stripe" if i % 2 == 0 else "awning"
        for u0, u1 in zip(cuts, cuts[1:]):
            (d0, z0), (d1, z1) = at(u0), at(u1)
            m.quad(mat, fr.p(s0, z0, d0), fr.p(s1, z0, d0), fr.p(s1, z1, d1), fr.p(s0, z1, d1), conf, (0, 0, 1))
            m.quad(mat, fr.p(s0, z0 - thick, d0), fr.p(s1, z0 - thick, d0), fr.p(s1, z1 - thick, d1),
                   fr.p(s0, z1 - thick, d1), conf, (0, 0, -1))
        # the valance: a straight hem on the phone's twin, one round tab to a stripe on the full
        zv, sm = zr - val, (s0 + s1) / 2
        h = (s1 - s0) / 2
        foot = [(s0, zv - scallop / 2), (s1, zv - scallop / 2)] if _LIGHT else \
            [(s0, zv), (sm - h * 0.6, zv - scallop * 0.8), (sm, zv - scallop), (sm + h * 0.6, zv - scallop * 0.8), (s1, zv)]
        ring = foot + [(s1, zr), (s0, zr)]
        m.face(mat, [fr.p(q, z, out) for q, z in ring], conf, fr.out)
        m.face(mat, [fr.p(q, z, out - thick) for q, z in ring], conf, _mul(fr.out, -1))
    if _LIGHT:
        return
    fr.fbox(m, "iron", a, a + w, zr - 0.035, zr - thick, out - 0.05, out - thick, conf)   # the front rail
    for e in (a + 0.03, a + w - 0.03):       # and an arm at either end, hinged low on the wall
        r, low = 0.014, zr - 0.3
        m.box("iron", [fr.p(e - r, low - r, 0.03), fr.p(e + r, low - r, 0.03), fr.p(e + r, zr - 0.05 - r, out - 0.03),
                       fr.p(e - r, zr - 0.05 - r, out - 0.03), fr.p(e - r, low + r, 0.03), fr.p(e + r, low + r, 0.03),
                       fr.p(e + r, zr - 0.05 + r, out - 0.03), fr.p(e - r, zr - 0.05 + r, out - 0.03)], conf)


def block_faces(m: Mesh, block, conf):
    """Walls, openings, belts, quoins of one block. Returns its wall head z."""
    zs_block = storey_z(block)
    trim = block.get("trim", "stone_trim")
    course = block.get("course_m")
    faces = block.get("faces") or {}
    box = block["box"]
    for fk in ("S", "E", "N", "W"):
        f = faces.get(fk, "blank")
        if f == "none":
            continue
        # a face may divide its height its own way (the Chamber's front windows run lower
        # than the side's, over no shop fronts): `levels` replaces the block's storeys there
        fd = f if isinstance(f, dict) else {}
        mat = _face_wall(block, fk)
        zs = storey_z({"z0": block.get("z0", 0.0), "storeys": fd["levels"]}) if fd.get("levels") else zs_block
        rustic_n = fd.get("rustic_storeys", block.get("rustic_storeys", 0))
        fr, L = face_frame(box, fk)
        # T-3918: a face may be walled over only part of its length (`span` [s0, s1]), where
        # another block carries the rest of the front in its own storeys (the Palmer House's
        # corner section on Quincy Street, taller-storeyed than the wing beside it)
        span = fd.get("span") or [0.0, L]
        bays = bay_centres(f.get("bays"), L) if isinstance(f, dict) else []
        specs = (f.get("storeys") or []) if isinstance(f, dict) else []
        skip = {tuple(x) for x in (f.get("skip") or [])} if isinstance(f, dict) else set()
        over = (f.get("override") or []) if isinstance(f, dict) else []
        ground_open = []
        # T-4473: one ground entrance through several storeys. Its bay is skipped
        # in their ordinary rows. Cut each band but make the reveal only once.
        portal = fd.get("portal")
        if portal:
            portal = dict(portal, zs=zs[0], reveal=mat)
            ptop = zs[0] + portal["h"]
            opening_fill(m, fr, portal, conf, trim)
        for k in range(len(zs) - 1):
            za, zb = zs[k], zs[k + 1]
            ops = []
            spec = specs[k] if k < len(specs) else None
            sbays = bay_centres(spec["bays"], L) if spec and spec.get("bays") else bays
            for i, s in enumerate(sbays):
                o = {x: y for x, y in spec.items() if x != "bays"} if spec else None
                for ov in over:
                    if i in ov.get("bays", [i]) and k in ov.get("storeys", [k]):
                        o = dict(o or {}, **{x: y for x, y in ov.items() if x not in ("bays", "storeys")})
                if not o or o.get("kind") == "blank" or (i, k) in skip:
                    continue
                o["s"] = s
                o["zs"] = za + o.get("sill", 0.9)
                o.setdefault("h", 2.4)
                o.setdefault("w", 1.2)
                o.setdefault("kind", "flat")
                o["reveal"] = o.get("jamb", mat)
                # A dimensioned masonry pier splits a bay into independent cuts,
                # reveals, sashes and hoods (Merchants' Insurance, T-4473).
                if o["kind"] == "pair_round" and "pier" in o:
                    pier = o["pier"]
                    if not 0 < pier < o["w"]:
                        raise ValueError("paired lights need a pier narrower than their bay")
                    width = (o["w"] - pier) / 2
                    for side in (-1, 1):
                        ops.append(dict(o, kind="round", w=width, s=s + side * (width + pier) / 2))
                else:
                    ops.append(o)
            rustic = k < rustic_n
            if k == 0:
                ground_open = [o for o in ops if o["kind"].startswith("open_") and o["zs"] <= za + 1e-6]
            cuts = ops
            if portal and za < ptop:
                if k == 0:
                    ground_open.append(portal)
                cut = dict(portal, zs=za, h=min(zb, ptop) - za)
                if zb < ptop:
                    cut["kind"] = "flat"
                cuts = ops + [cut]
            wall(m, fr, span[0], span[1], za, zb, cuts, mat, conf,
                 course=(0.5 if rustic else course), rustic=rustic)
            inner = block.get("inner")
            if inner and fk in inner.get("faces", ()):
                inner_wall(m, fr, L, span, za, zb, ops, inner, conf, trim)
            through = any(o["kind"].startswith("open_") for o in ops)   # an archway shows what is behind
            for o in ops:
                if not inner:   # the wall that hides the dark behind its windows (`_dark_panel`)
                    o["panel"] = None if through else (span[0] + 0.05, span[1] - 0.05, zs[-1] - 0.05)
                opening_fill(m, fr, o, conf, trim)
                if o["kind"] == "store":   # the iron colonettes either side of a shop front
                    for e in (o["s"] - o["w"] / 2, o["s"] + o["w"] / 2):
                        fr.fbox(m, "iron", e - 0.09, e + 0.09, o["zs"], o["zs"] + o["h"], -0.05, 0.08, conf, skip=("bottom",))
            if isinstance(f, dict) and k == 0 and f.get("awnings"):
                aw = f["awnings"]
                for i, s in enumerate(bays):
                    if aw != "all" and i not in aw:
                        continue
                    awning(m, fr, s, (spec or {}).get("w", 1.2) + 0.4, zb - 0.35, conf)
        # pilaster strips (rusticated where the block's base is), full height
        if isinstance(f, dict):
            for pl in f.get("pilasters") or []:
                ps, pw = pl["s"], pl.get("w", 1.2)
                pd = pl.get("proj", 0.15)
                zt_ = zs[pl.get("to", len(zs) - 1)]
                zp = zs[pl.get("from", 0)]
                fr.fbox(m, WALL_MAT.get(pl["material"], pl["material"]) if pl.get("material") else mat,
                        ps - pw / 2, ps + pw / 2, zp, zt_, 0.0, pd, conf, skip=("bottom",))
                # T-3918: a smooth pilaster (Field & Leiter's marble piers) has no channelled joints
                z = zp + 0.5 if pl.get("joints", True) and not _LIGHT else zt_
                while z < zt_ - 0.05:
                    m.quad("joint", fr.p(ps - pw / 2, z - 0.02, pd + 0.004), fr.p(ps + pw / 2, z - 0.02, pd + 0.004),
                           fr.p(ps + pw / 2, z + 0.02, pd + 0.004), fr.p(ps - pw / 2, z + 0.02, pd + 0.004), conf, fr.out)
                    z += 0.5
        # belts at the floor lines asked for
        e0 = span[0] - 0.06 if span[0] <= 0.0 else span[0]
        e1 = span[1] + 0.06 if span[1] >= L else span[1]
        for k in fd.get("belts", block.get("belts", [])):
            z = zs[k]
            runs = [(e0, e1)]
            if portal and z < ptop:
                s, r = portal["s"], portal["w"] / 2
                runs = [(e0, s - r), (s + r, e1)]
            for a, b in runs:
                fr.fbox(m, trim, a, b, z - 0.12, z + 0.12, -0.02, 0.07, conf)
        if block.get("water_table"):
            # T-4157: broken where an open archway comes down to the ground (the track runs through)
            w0, w1 = -0.05 if span[0] <= 0.0 else span[0], L + 0.05 if span[1] >= L else span[1]
            for o in sorted(ground_open, key=lambda o: o["s"]):
                a = o["s"] - o["w"] / 2
                if a > w0:
                    fr.fbox(m, trim, w0, a, zs[0], zs[0] + block["water_table"], -0.02, 0.06, conf, skip=("bottom",))
                w0 = o["s"] + o["w"] / 2
            if w1 > w0:
                fr.fbox(m, trim, w0, w1, zs[0], zs[0] + block["water_table"], -0.02, 0.06, conf, skip=("bottom",))
        # quoins at a face's two ends, long and short in turn
        if block.get("quoins"):
            q0 = zs[min(rustic_n, len(zs) - 1)]
            j = 0
            z = q0
            while z < zs[-1] - 0.05:
                h = min(0.5, zs[-1] - z)
                for end in (0, 1):
                    ln = 0.85 if (j + end) % 2 == 0 else 0.5
                    a, b = (0.0, ln) if end == 0 else (L - ln, L)
                    fr.fbox(m, trim, a, b, z + 0.02, z + h - 0.02, -0.02, 0.035, conf, skip=("bottom",) + _BACK())
                z += h
                j += 1
    return zs_block[-1]


def _profile(kind, proj):
    """A cornice's section, (out, up) from the wall face at the wall head."""
    if kind == "light":
        return [(0, -0.45), (0.06, -0.45), (0.06, -0.3), (proj * 0.6, -0.15), (proj, -0.1), (proj, 0.05), (0, 0.05)]
    return [(0, -0.95), (0.08, -0.95), (0.08, -0.62), (0.18, -0.55), (0.18, -0.42),
            (proj, -0.3), (proj, -0.08), (proj + 0.06, 0.0), (proj + 0.06, 0.08), (0, 0.08)]


def sweep_box(m, mat, box, sides, z, profile, conf):
    """Sweep a section round the named sides of a box at height z (mitred where two meet)."""
    x0, y0, x1, y1 = box
    order = ["S", "E", "N", "W"]
    for si, side in enumerate(order):
        if side not in sides:
            continue
        prev_on = order[si - 1] in sides
        next_on = order[(si + 1) % 4] in sides
        fr, L = face_frame(box, side)
        for i in range(len(profile) - 1):
            (o0, u0), (o1, u1) = profile[i], profile[i + 1]
            a0 = -o0 if prev_on else 0.0
            b0 = L + o0 if next_on else L
            a1 = -o1 if prev_on else 0.0
            b1 = L + o1 if next_on else L
            p = [fr.p(a0, z + u0, o0), fr.p(b0, z + u0, o0), fr.p(b1, z + u1, o1), fr.p(a1, z + u1, o1)]
            du, do = u1 - u0, o1 - o0
            hint = _add(_mul(fr.out, du), (0, 0, -do)) if abs(du) + abs(do) > 0 else fr.out
            m.quad(mat, *p, conf, hint)
        for end, on in ((0.0, prev_on), (L, next_on)):
            if on:
                continue
            ring = [fr.p(end, z + u, o) for (o, u) in profile]
            tan = (fr.t[0] * (-1 if end == 0 else 1), fr.t[1] * (-1 if end == 0 else 1), 0)
            m.face(mat, ring, conf, tan)


def brackets(m, mat, box, sides, z, proj, spacing, conf):
    for side in sides:
        fr, L = face_frame(box, side)
        n = max(2, int(L / (spacing * (2 if _LIGHT else 1))))
        for i in range(n + 1):
            s = 0.3 + (L - 0.6) * i / n
            fr.fbox(m, mat, s - 0.11, s + 0.11, z - 0.62, z - 0.3, 0.0, proj * 0.92, conf, skip=("top",) + _BACK())


def battlement(m: Mesh, pts, z, spec, mat, conf):
    """A crenellated parapet (T-3689) along the closed ring `pts` (anticlockwise seen from
    above) from z: a solid band `base` high, then merlons `merlon` wide and `h` high with
    `gap` between them, `depth` thick, set flush with the wall face."""
    h, base = spec.get("h", 0.9), spec.get("base", 0.35)
    mw, gap, dep = spec.get("merlon", 0.8), spec.get("gap", 0.55), spec.get("depth", 0.45)
    proj = spec.get("proj", 0.0)
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 1e-6:
            continue
        t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        fr = Frame(a, t, (t[1], -t[0]))
        fr.fbox(m, mat, -proj, L + proj, z, z + base, -dep, proj, conf, skip=("bottom",))
        k = max(1, round((L + gap) / (mw + gap)))
        w = (L + gap) / k - gap
        for j in range(k):
            s0 = j * (w + gap)
            fr.fbox(m, mat, s0 - (proj if j == 0 else 0.0), s0 + w + (proj if j == k - 1 else 0.0),
                    z + base, z + base + h, -dep, proj, conf, skip=("bottom",))


def _profile_normals(prof, seg, crease=0.6):
    """For a round thing's outline `prof` [(r, z)] from its foot up, drawn `seg`-sided: each
    segment's (out, up) normal at its lower and its upper ring. Smooth where two segments meet
    at a shallow angle (a swell, a dome's curve); a hard edge where they meet at a sharp one
    (a foot's step, a lip), cos of the angle under `crease`. The slope is the flats', not the
    corners', so a four-sided dome's quads keep their own lean."""
    ap = math.cos(math.pi / seg)
    segn = []
    for (ra, za), (rb, zb) in zip(prof, prof[1:]):
        dr, dz = (rb - ra) * ap, zb - za
        ln = math.hypot(dr, dz)
        segn.append((dz / ln, -dr / ln) if ln > 1e-12 else (1.0, 0.0))   # a degenerate quad is never drawn

    def blend(a, b):
        if b is None or a[0] * b[0] + a[1] * b[1] < crease:
            return a
        x, y = a[0] + b[0], a[1] + b[1]
        ln = math.hypot(x, y)
        return (x / ln, y / ln)
    return [(blend(sn, segn[k - 1] if k > 0 else None), blend(sn, segn[k + 1] if k + 1 < len(segn) else None))
            for k, sn in enumerate(segn)]


def _turn(nrz, a):
    """An (out, up) profile normal turned to bearing `a` about the vertical."""
    return (nrz[0] * math.cos(a), nrz[0] * math.sin(a), nrz[1])


def urn(m: Mesh, at, h, conf, mat="stone_trim"):
    """A stone urn on a pier: a square foot, a swelling body and a knob (T-3688)."""
    x, y, z = at
    sides = 6 if _LIGHT else 8
    prof = [(0.22, 0.0), (0.22, 0.12), (0.10, 0.18), (0.10, 0.28), (0.26, 0.42), (0.30, 0.6),
            (0.24, 0.78), (0.12, 0.86), (0.07, 0.92), (0.07, 1.0)]
    if _LIGHT:   # T-4009: the foot, the swell and the knob, six-sided
        prof = [(0.22, 0.0), (0.22, 0.12), (0.10, 0.28), (0.30, 0.6), (0.12, 0.86), (0.07, 1.0)]
    # smooth round its swell, hard at the foot's step and the knob's lip (the 1871 smoothing sweep)
    nrm = _profile_normals([(r * h / 1.1, t * h) for r, t in prof], sides)
    for ((ra, ta), (rb, tb)), (na, nb) in zip(zip(prof, prof[1:]), nrm):
        ring_a = [(x + ra * h / 1.1 * math.cos(2 * math.pi * k / sides), y + ra * h / 1.1 * math.sin(2 * math.pi * k / sides)) for k in range(sides)]
        ring_b = [(x + rb * h / 1.1 * math.cos(2 * math.pi * k / sides), y + rb * h / 1.1 * math.sin(2 * math.pi * k / sides)) for k in range(sides)]
        for k in range(sides):
            j = (k + 1) % sides
            am = 2 * math.pi * (k + 0.5) / sides
            ak, aj = 2 * math.pi * k / sides, 2 * math.pi * j / sides
            m.quad(mat, (*ring_a[k], z + ta * h), (*ring_a[j], z + ta * h), (*ring_b[j], z + tb * h), (*ring_b[k], z + tb * h),
                   conf, (math.cos(am), math.sin(am), (ra - rb) * 2),
                   normals=[_turn(na, ak), _turn(na, aj), _turn(nb, aj), _turn(nb, ak)])
    top = [(x + 0.07 * h / 1.1 * math.cos(2 * math.pi * k / sides), y + 0.07 * h / 1.1 * math.sin(2 * math.pi * k / sides), z + h) for k in range(sides)]
    m.face(mat, top, conf, (0, 0, 1))


def _roof_boards(m: Mesh, slopes, spec, conf):
    """T-4628: a pitched roof's carpentry, where a slope was one plane with nothing under it: each
    slope `[eave a, eave b, ridge b, ridge a]` is given its boards' thickness (`t`), so the
    eaves' underside and the roof's edge are there to be seen from the yard, and a rake
    (barge) board `rake` deep down each gable end, in `rake_by_face`'s material on a gable
    end that is painted."""
    t = spec.get("t", 0.05)
    mat = spec.get("material", "wood_weathered")
    rake, by_face = spec.get("rake", 0.14), spec.get("rake_by_face") or {}
    for q in slopes:
        low = [(p[0], p[1], p[2] - t) for p in q]
        m.box(mat, low + list(q), conf, skip=("top",) + ((2,) if _LIGHT else ()))
        if not rake:
            continue
        # the ends of the slope: the edges eave b -> ridge b and ridge a -> eave a
        for (pa, pb) in ((q[1], q[2]), (q[3], q[0])):
            mid = ((q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4)
            # in from the edge by the board's own thickness, toward the slope's middle
            ax = 0 if abs(pa[0] - pb[0]) < 1e-9 else 1   # the edge runs in the plane x = const or y = const
            sgn = 1.0 if mid[ax] > pa[ax] else -1.0
            # the gable end it hangs on, whose paint it may wear (`rake_by_face`)
            rmat = by_face.get(("W" if sgn > 0 else "E") if ax == 0 else ("S" if sgn > 0 else "N"), mat)

            def inn(p, k=0.03):
                return (p[0] + sgn * k, p[1], p[2]) if ax == 0 else (p[0], p[1] + sgn * k, p[2])
            lo = [(pa[0], pa[1], pa[2] - t - rake), (pb[0], pb[1], pb[2] - t - rake)]
            ring = [inn(lo[0], -0.012), inn(lo[1], -0.012), inn(lo[1]), inn(lo[0])]
            m.box(rmat, ring + [(p[0], p[1], p[2] + t + rake - 0.006) for p in ring], conf)


def roof(m: Mesh, block, ztop, conf, sides):
    x0, y0, x1, y1 = block["box"]
    r = block.get("roof") or {"kind": "flat"}
    cov = r.get("covering", "slate")
    kind = r["kind"]
    if kind == "flat":
        par = block.get("parapet")
        if par:
            for side in sides:
                fr, L = face_frame(block["box"], side)
                fr.fbox(m, WALL_MAT[block.get("wall", "limestone")], 0.0, L, ztop, ztop + par, -0.35, 0.0, conf, skip=("bottom",))
                fr.fbox(m, "stone_trim", -0.05, L + 0.05, ztop + par, ztop + par + 0.12, -0.42, 0.06, conf)
        m.face("tin_dark" if cov == "slate" else cov,
               [(x0, y0, ztop + 0.04), (x1, y0, ztop + 0.04), (x1, y1, ztop + 0.04), (x0, y1, ztop + 0.04)], conf, (0, 0, 1))
        bal = block.get("balustrade")
        if bal:   # T-3688: an open stone balustrade round the roof's edge (the Sherman House's belvedere)
            bh = bal.get("h", 1.0)
            for side in sides:
                fr, L = face_frame(block["box"], side)
                railing(m, fr, 0.0, L, ztop + (par or 0), bh, conf, bal.get("kind", "stone"), d=bal.get("out", 0.0))
            par = (par or 0) + bh
        urns = block.get("urns")
        if urns:   # T-3688: urns on the parapet's piers (the Court House's 1870 wings)
            for side in sides:
                fr, L = face_frame(block["box"], side)
                n = max(1, round(L / urns.get("every", 4.0)))
                for k in range(n + 1):
                    urn(m, fr.p(L * k / n, ztop + (par or 0), -0.2), urns.get("h", 1.1), conf)
        if block.get("battlement"):
            battlement(m, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], ztop + (par or 0), block["battlement"],
                       WALL_MAT[block.get("wall", "limestone")], conf)
        return ztop + (par or 0)
    if kind == "hip":
        h = r["h"]
        e = r.get("eave", 0.3)
        ring = [(x0 - e, y0 - e), (x1 + e, y0 - e), (x1 + e, y1 + e), (x0 - e, y1 + e)]
        w, d = x1 - x0, y1 - y0
        if w >= d:
            ridge = [(x0 + d / 2, (y0 + y1) / 2), (x1 - d / 2, (y0 + y1) / 2)]
            m.face(cov, [(*ring[0], ztop), (*ring[1], ztop), (*ridge[1], ztop + h), (*ridge[0], ztop + h)], conf, (0, -1, 1))
            m.face(cov, [(*ring[2], ztop), (*ring[3], ztop), (*ridge[0], ztop + h), (*ridge[1], ztop + h)], conf, (0, 1, 1))
            m.face(cov, [(*ring[1], ztop), (*ring[2], ztop), (*ridge[1], ztop + h)], conf, (1, 0, 1))
            m.face(cov, [(*ring[3], ztop), (*ring[0], ztop), (*ridge[0], ztop + h)], conf, (-1, 0, 1))
        else:
            ridge = [((x0 + x1) / 2, y0 + w / 2), ((x0 + x1) / 2, y1 - w / 2)]
            m.face(cov, [(*ring[1], ztop), (*ring[2], ztop), (*ridge[1], ztop + h), (*ridge[0], ztop + h)], conf, (1, 0, 1))
            m.face(cov, [(*ring[3], ztop), (*ring[0], ztop), (*ridge[0], ztop + h), (*ridge[1], ztop + h)], conf, (-1, 0, 1))
            m.face(cov, [(*ring[0], ztop), (*ring[1], ztop), (*ridge[0], ztop + h)], conf, (0, -1, 1))
            m.face(cov, [(*ring[2], ztop), (*ring[3], ztop), (*ridge[1], ztop + h)], conf, (0, 1, 1))
        return ztop + h
    if kind == "gable":
        # T-3689: a pitched roof over a frame house or barn, its ridge along the block's
        # longer side unless `ridge` names the axis ("x" or "y"); the gable ends are
        # closed in the block's own wall, the eaves and rakes run out by `eave`.
        h = r["h"]
        e = r.get("eave", 0.3)
        along_x = r.get("ridge", "x" if (x1 - x0) >= (y1 - y0) else "y") == "x"
        gables = [k for k in (("W", "E") if along_x else ("S", "N")) if (block.get("faces") or {}).get(k, "blank") != "none"] \
            if r.get("boards") else (("W", "E") if along_x else ("S", "N"))
        if along_x:
            ym = (y0 + y1) / 2
            a0, a1 = x0 - e, x1 + e
            dz = e * h / ((y1 - y0) / 2)
            slopes = [[(a0, y0 - e, ztop - dz), (a1, y0 - e, ztop - dz), (a1, ym, ztop + h), (a0, ym, ztop + h)],
                      [(a1, y1 + e, ztop - dz), (a0, y1 + e, ztop - dz), (a0, ym, ztop + h), (a1, ym, ztop + h)]]
            m.face(cov, slopes[0], conf, (0, -1, 1))
            m.face(cov, slopes[1], conf, (0, 1, 1))
            if "W" in gables:
                m.face(_face_wall(block, "W"), [(x0, y0, ztop), (x0, y1, ztop), (x0, ym, ztop + h)], conf, (-1, 0, 0))
            if "E" in gables:
                m.face(_face_wall(block, "E"), [(x1, y0, ztop), (x1, y1, ztop), (x1, ym, ztop + h)], conf, (1, 0, 0))
        else:
            xm = (x0 + x1) / 2
            a0, a1 = y0 - e, y1 + e
            dz = e * h / ((x1 - x0) / 2)
            slopes = [[(x0 - e, a1, ztop - dz), (x0 - e, a0, ztop - dz), (xm, a0, ztop + h), (xm, a1, ztop + h)],
                      [(x1 + e, a0, ztop - dz), (x1 + e, a1, ztop - dz), (xm, a1, ztop + h), (xm, a0, ztop + h)]]
            m.face(cov, slopes[0], conf, (-1, 0, 1))
            m.face(cov, slopes[1], conf, (1, 0, 1))
            if "S" in gables:
                m.face(_face_wall(block, "S"), [(x0, y0, ztop), (x1, y0, ztop), (xm, y0, ztop + h)], conf, (0, -1, 0))
            if "N" in gables:
                m.face(_face_wall(block, "N"), [(x0, y1, ztop), (x1, y1, ztop), (xm, y1, ztop + h)], conf, (0, 1, 0))
        if r.get("boards"):
            _roof_boards(m, slopes, r["boards"], conf)
        # T-4472: actual pitched dormers, sitting on the slope above the eaves.
        for d in r.get("pitched_dormers") or []:
            fr, _ = face_frame(block["box"], d["face"])
            run = (y1 - y0 if along_x else x1 - x0) / 2
            for s in d["at"]:
                dormer(m, fr, s, ztop, 0.0, run, h, d, CONF.get(d.get("confidence"), conf), cov)
        return ztop + h
    # mansard: a curved or straight lower slope to a curb, then a low deck
    h = r["h"]
    i0 = r.get("inset", 0.25)
    run = r.get("run", h * 0.32)
    curve = r.get("curve", 0.0)   # how far the slope bellies out at mid-height
    # a curved slope: eight bands up it (four on the phone's twin), shaded smooth up the curve
    # with its map unbroken from band to band, the hips kept sharp; it stood in four flat bands
    # (the 1871 smoothing sweep, round 2)
    n = (4 if _LIGHT else 8) if curve else 1
    rings = []
    for k in range(n + 1):
        t = k / n
        off = i0 + run * t - curve * math.sin(math.pi * t)
        rings.append((off, ztop + h * t))
    lean, up = [], [0.0]   # each band's (out, up) normal; the slope's length to each ring
    for (oa, za), (ob, zb) in zip(rings, rings[1:]):
        ln = math.hypot(ob - oa, zb - za)
        lean.append(((zb - za) / ln, (ob - oa) / ln))
        up.append(up[-1] + ln)
    for k in range(n):
        (oa, za), (ob, zb) = rings[k], rings[k + 1]
        ca = [(x0 + oa, y0 + oa), (x1 - oa, y0 + oa), (x1 - oa, y1 - oa), (x0 + oa, y1 - oa)]
        cb = [(x0 + ob, y0 + ob), (x1 - ob, y0 + ob), (x1 - ob, y1 - ob), (x0 + ob, y1 - ob)]
        na, nb = (_unit((lean[k][0] + lean[i][0], lean[k][1] + lean[i][1], 0.0))[:2]
                  for i in (max(k - 1, 0), min(k + 1, n - 1)))
        for j, nrm in enumerate([(0, -1, 0.4), (1, 0, 0.4), (0, 1, 0.4), (-1, 0, 0.4)]):
            q = (j + 1) % 4
            if n == 1:
                m.quad(cov, (*ca[j], za), (*ca[q], za), (*cb[q], zb), (*cb[j], zb), conf, nrm)
                continue
            tx, ty = -nrm[1], nrm[0]   # along the side, as a face lays its own map
            lo, hi = (nrm[0] * na[0], nrm[1] * na[0], na[1]), (nrm[0] * nb[0], nrm[1] * nb[0], nb[1])
            m.quad(cov, (*ca[j], za), (*ca[q], za), (*cb[q], zb), (*cb[j], zb), conf, nrm, [lo, lo, hi, hi],
                   [(ca[j][0] * tx + ca[j][1] * ty, up[k]), (ca[q][0] * tx + ca[q][1] * ty, up[k]),
                    (cb[q][0] * tx + cb[q][1] * ty, up[k + 1]), (cb[j][0] * tx + cb[j][1] * ty, up[k + 1])])
    off, zc = rings[-1]
    # the curb: a moulded band, then the deck in tin
    cring = (x0 + off, y0 + off, x1 - off, y1 - off)
    sweep_box(m, "stone_trim" if r.get("curb", "stone") == "stone" else "tin_dark", cring, ["S", "E", "N", "W"], zc,
              [(0, -0.05), (0.12, -0.05), (0.12, 0.12), (0, 0.12)], conf)
    m.face("tin_dark", [(x0 + off, y0 + off, zc + 0.1), (x1 - off, y0 + off, zc + 0.1),
                        (x1 - off, y1 - off, zc + 0.1), (x0 + off, y1 - off, zc + 0.1)], conf, (0, 0, 1))
    if r.get("balustrade"):
        # T-3918: an open stone balustrade along the cornice's top, in front of the mansard's
        # foot (Field & Leiter's store, as the Clark album's photograph shows it)
        bal = r["balustrade"]
        for side in (bal.get("sides") or sides):
            fr, L = face_frame(block["box"], side)
            railing(m, fr, 0.0, L, ztop, bal.get("h", 0.9), conf, bal.get("kind", "stone"), d=bal.get("out", 0.4))
    if r.get("cresting"):
        for side in ["S", "E", "N", "W"]:
            fr, L = face_frame(cring, side)
            fr.fbox(m, "iron", 0, L, zc + 0.12, zc + 0.55, -0.02, 0.0, conf, skip=("bottom", "top"))
    # dormers on the slope, at the face's bays or where named
    for dk, dsp in (r.get("dormers") or {}).items():
        fr, L = face_frame(block["box"], dk)
        faces = block.get("faces") or {}
        fsp = faces.get(dk) if isinstance(faces.get(dk), dict) else {}
        # Field & Leiter has both round lights and pedimented dormers on one slope.
        for group in dsp if isinstance(dsp, list) else [dsp]:
            at = group.get("at") or bay_centres(fsp.get("bays"), L)
            for s in at:
                dormer(m, fr, s, ztop, i0, run, h, group, conf, cov)
    return zc


def dormer(m, fr, s, ztop, i0, run, h, d, conf, cov):
    w, dh = d.get("w", 1.4), d.get("h", min(h * 0.75, 2.6))
    zb = ztop + d.get("z_off", 0.35)
    front = -(i0 + run * (zb - ztop) / h) - 0.05
    front += d.get("projection", 0.0)  # stand clear of a curved slope
    back = front - max(0.9, run)
    # T-4473. The Jackson Street triplets project beyond the curved mansard.
    front += d.get("projection_m", 0.0)
    kind = d.get("kind", "arched")
    body = d.get("body", "stone_trim")
    if d.get("barrel_hood"):
        from archetypes import landmark_classical
        landmark_classical.barrel_dormer(m, fr, s, ztop, i0, run, d, conf, cov)
        return
    if kind == "pointed":
        # Carry the little ridge back into the parent slope, no farther.
        front += 0.12
        back = front - run * (dh + d["rise"]) / h - 0.18
    if kind == "oculus":
        # a round light in a moulded frame set in the slope's face
        r = w / 2
        cz = zb + dh / 2
        # twenty-four sides and its drum shaded round, where it stood twelve-sided and flat
        # (the 1871 smoothing sweep, round 2); the phone's twin keeps twelve sides
        k = 12 if _LIGHT else 24
        ring = [(s + r * math.cos(2 * math.pi * i / k), cz + r * math.sin(2 * math.pi * i / k)) for i in range(k)]
        outer = [(s + (r + 0.18) * math.cos(2 * math.pi * i / k), cz + (r + 0.18) * math.sin(2 * math.pi * i / k)) for i in range(k)]
        for i in range(k):
            j = (i + 1) % k
            m.quad(body, fr.p(*ring[i], front + 0.12), fr.p(*outer[i], front + 0.12),
                   fr.p(*outer[j], front + 0.12), fr.p(*ring[j], front + 0.12), conf, fr.out)
        curved_band(m, body, fr, outer + outer[:1], (s, cz), front - 0.4, front + 0.12, conf, -1.0)
        m.face("glass", [fr.p(*q, front + 0.06) for q in ring], conf, fr.out)
        m.face("backing", [fr.p(*q, front - 0.3) for q in ring], conf, fr.out)
        return
    zt = zb + dh
    fr.fbox(m, body, s - w / 2 - 0.15, s + w / 2 + 0.15, zb, zt, back, front, conf, skip=("bottom",))
    o = {"kind": "round" if kind == "arched" else "flat", "s": s, "w": w - 0.25, "zs": zb + 0.25,
         "h": dh - 0.55, "hood": "none", "depth": 0.12, "reveal": body}
    if kind == "pointed":
        o.update(kind="pointed", h=dh + d["rise"] * 0.60 - 0.25, w=w - 0.45)
    # The glass lies on the dormer's face. Field & Leiter's north pavilion
    # has two arched lights separated by a stone mullion under one pediment.
    paired = d.get("paired")
    if paired:
        o["w"] = w / 2 - 0.2
    for centre in (s - w / 4, s + w / 4) if paired else (s,):
        a, b = centre - o["w"] / 2, centre + o["w"] / 2
        arc = _arc(o, a, b, o["zs"] + o["h"] - _rise(o, o["w"]))
        ring = [(a, o["zs"]), (b, o["zs"])] + list(reversed(arc))
        if kind == "pointed" or paired or d.get("backing"):
            m.face("backing", [fr.p(*q, front + 0.005) for q in ring], conf, fr.out)
        m.face("glass", [fr.p(*q, front + 0.01) for q in ring], conf, fr.out)
    if not paired:
        m.quad("sash", fr.p(s - 0.03, o["zs"], front + 0.015), fr.p(s + 0.03, o["zs"], front + 0.015),
               fr.p(s + 0.03, o["zs"] + o["h"], front + 0.015), fr.p(s - 0.03, o["zs"] + o["h"], front + 0.015), conf, fr.out)
    # its head: a pediment, a segment or a round hood
    hk = d.get("head", "pediment")
    if hk == "pediment":
        rake = front if kind == "pointed" else front + 0.08
        rise = d["rise"] if kind == "pointed" else (w + 0.6) * 0.28
        tri = [fr.p(s - w / 2 - 0.3, zt, rake), fr.p(s + w / 2 + 0.3, zt, rake),
               fr.p(s, zt + rise, rake)]
        m.face(body, tri, conf, fr.out)
        tb = [(q[0] + fr.n[0] * (back - front - 0.08), q[1] + fr.n[1] * (back - front - 0.08), q[2]) for q in tri]
        m.quad(cov, tri[0], tri[2], tb[2], tb[0], conf, (-fr.t[0], -fr.t[1], 1))
        m.quad(cov, tri[2], tri[1], tb[1], tb[2], conf, (fr.t[0], fr.t[1], 1))
    else:
        fr.fbox(m, body, s - w / 2 - 0.3, s + w / 2 + 0.3, zt, zt + 0.25, back, front + 0.1, conf)


def round_sides(t):
    """How many sides a round tower is drawn with. Twelve where a stage's faces carry
    something counted per face (openings, a clock, a battlement, a balustrade), which more
    sides would multiply; else enough that its outline reads round (the 1871 smoothing sweep):
    sixteen for a stack, twenty-four for a stair or drum, thirty-two for a gasholder's tank."""
    if any(st.get(k) for st in t["stages"] for k in ("openings", "clock", "battlement", "balustrade")):
        return 12
    w = max(st["w"] for st in t["stages"])
    return 16 if w < 4.0 else 24 if w < 15.0 else 32


def _stage_sides(t, st, sides):
    """How many sides one stage of a tower is drawn with: the tower's own count, but a round
    tower kept at twelve for another stage's sake (the Pumping Station's stack under its
    battlement, Park Row's stair under and over its lights) takes what its width asks where
    the stage itself carries nothing counted per face (the 1871 smoothing sweep, round 2).
    The phone's twin keeps the tower's count."""
    if _LIGHT or t.get("plan", "square") != "round" or sides != 12 \
            or any(st.get(k) for k in ("openings", "clock", "battlement", "balustrade", "inner")):
        return sides
    return 16 if st["w"] < 4.0 else 24 if st["w"] < 15.0 else 32


def _bow(t, st, sides, side_len, faces):
    """For a round tower's twelve-sided stage whose faces carry openings or a dial: half the
    width of the flat strip each face keeps for them, where there is wall to spare each side
    of it to bend round the drum, else None. `faces` is each face's openings."""
    if _LIGHT or t.get("plan", "square") != "round" or sides != 12 or st.get("inner") or st.get("battlement"):
        return None
    half = 0.0
    for ops in faces:
        for o in ops:
            half = max(half, abs(o["s"] - side_len / 2) + o["w"] / 2 + 0.25)
    if st.get("clock"):
        half = max(half, st.get("clock_r", min(side_len, st["h"]) * 0.3) + st.get("clock_rim", 0.0) + 0.1)
    return half if 0.0 < half < side_len / 2 - 0.15 else None


def tower(m: Mesh, t, conf):
    """A stack of prisms (square, octagonal or round) with openings and a cap."""
    plan = t.get("plan", "square")
    if plan != "round":
        return _tower(m, t, conf, {"square": 4, "octagon": 8}[plan])
    # a round tower's walls, cornices and cap shade smooth about its axis (the 1871 sweep)
    with m.round_about(*t["at"]):
        _tower(m, t, conf, round_sides(t))


def _tower(m: Mesh, t, conf, base):
    cx, cy = t["at"]
    z = t.get("z0", 0.0)
    plan = t.get("plan", "square")
    wallmat = WALL_MAT[t.get("wall", "limestone")]
    for st in t["stages"]:
        w, h = st["w"], st["h"]
        sides = _stage_sides(t, st, base)
        R = (w / 2) / math.cos(math.pi / sides)
        rot = math.pi / sides if plan != "square" else math.pi / 4
        ring = [(cx + R * math.cos(rot + 2 * math.pi * i / sides), cy + R * math.sin(rot + 2 * math.pi * i / sides))
                for i in range(sides)]
        side_len = 2 * R * math.sin(math.pi / sides)
        # T-3886: a stage's `openings` may be a list, each naming its own faces (the First
        # National Bank's cut corner has its door on the diagonal and windows either side)
        op_list = st.get("openings")
        op_list = op_list if isinstance(op_list, list) else [op_list]
        face_op, face_ops = [], []
        for i in range(sides):
            ops = []
            op = next((o for o in op_list if o and (o.get("faces") is None or i in o["faces"])), None)
            if op:
                n = op.get("count", 1)
                for k in range(n):
                    o = {"kind": op.get("kind", "round"), "w": op.get("w", side_len * 0.45),
                         "h": op.get("h", h * 0.6), "s": side_len * (k + 1) / (n + 1),
                         "hood": op.get("hood", "none"), "depth": op.get("depth", 0.25), "reveal": wallmat}
                    if op.get("pane_grid"):
                        o.update(pane_grid=op["pane_grid"], s=side_len / 2 + (k - (n - 1) / 2) * op["spacing"])
                    o["zs"] = z + op.get("sill", (h - o["h"]) / 2)
                    if not st.get("inner"):   # a plain dark panel behind it, no wider than it
                        o["panel"] = None
                    ops.append(o)
            face_op.append(op)
            face_ops.append(ops)
        # A round drum whose twelve faces carry lights (the Court House's): each face keeps a
        # flat strip for its light where it stood, and the wall either side of it bends round
        # the drum to a corner drawn in, so its outline reads round with no light added or moved
        # (the 1871 smoothing sweep, round 2). `rim(r)`: the drum's outline at radius r.
        bow = _bow(t, st, sides, side_len, face_ops)
        if bow:
            rho, turn = math.hypot(w / 2, bow), math.atan2(bow, w / 2)

            def rim(r):
                out = []
                for i in range(sides):
                    mid = rot + 2 * math.pi * (i + 0.5) / sides
                    for a_ in (mid - math.pi / sides, mid - turn, mid + turn):
                        out.append((cx + r * math.cos(a_), cy + r * math.sin(a_)))
                return out
            bent = rim(rho)
        else:
            def rim(r):
                return [(cx + r * math.cos(rot + 2 * math.pi * i / sides), cy + r * math.sin(rot + 2 * math.pi * i / sides))
                        for i in range(sides)]
        for i in range(sides):
            if i in t.get("omit_faces", ()):  # the adjoining range already carries this wall
                continue
            a, b = ring[i], ring[(i + 1) % sides]
            tx, ty = (b[0] - a[0]) / side_len, (b[1] - a[1]) / side_len
            fr = Frame(a, (tx, ty), (ty, -tx))
            op, ops = face_op[i], face_ops[i]
            if bow:
                wall(m, fr, side_len / 2 - bow, side_len / 2 + bow, z, z + h, ops, wallmat, conf)
                for p0, p1 in ((bent[3 * i], bent[3 * i + 1]), (bent[3 * i + 2], bent[(3 * i + 3) % len(bent)])):
                    m.quad(wallmat, (*p0, z), (*p1, z), (*p1, z + h), (*p0, z + h), conf,
                           ((p0[0] + p1[0]) / 2 - cx, (p0[1] + p1[1]) / 2 - cy, 0.0))
            else:
                wall(m, fr, 0.0, side_len, z, z + h, ops, wallmat, conf)
            if st.get("inner"):
                inset = st["inner"]["thick"] * math.tan(math.pi / sides)
                inner_wall(m, fr, side_len, (inset, side_len - inset), z, z + h,
                           ops, st["inner"], conf, "stone_trim")
            for o in ops:
                if op.get("louvre"):
                    o2 = dict(o)
                    opening_fill(m, fr, dict(o2, kind=o2["kind"]), conf)
                else:
                    opening_fill(m, fr, o, conf)
            if st.get("clock") and i in st.get("clock_faces", range(sides)):
                cz = z + h * st.get("clock_at", 0.55)
                rr = st.get("clock_r", min(side_len, h) * 0.3)
                cn = 16 if _LIGHT else 32   # a dial's rim: thirty-two sides (the sweep, round 2)
                circ = [fr.p(side_len / 2 + rr * math.cos(2 * math.pi * k / cn), cz + rr * math.sin(2 * math.pi * k / cn), 0.03)
                        for k in range(cn)]
                if st.get("clock_rim"):
                    bezel = _circ(side_len / 2, cz, rr + st["clock_rim"], 0, math.tau, cn)[:-1]
                    m.face("iron", [fr.p(*p, 0.02) for p in bezel], conf, fr.out)
                m.face("clock", circ, conf, fr.out)
                m.quad("iron", fr.p(side_len / 2 - 0.02, cz, 0.04), fr.p(side_len / 2 + 0.02, cz, 0.04),
                       fr.p(side_len / 2 + 0.02, cz + rr * 0.8, 0.04), fr.p(side_len / 2 - 0.02, cz + rr * 0.8, 0.04), conf, fr.out)
        if st.get("cornice", True):
            proj = st.get("cornice_proj", 0.35)
            m.prism("stone_trim", rim((rho if bow else R) + proj), z + h - 0.05, z + h + 0.3, conf, top=True, bottom=True)
        if st.get("battlement"):
            bt = st["battlement"]
            Rt = R + bt.get("out", 0.0)
            ringt = [(cx + Rt * math.cos(rot + 2 * math.pi * i / sides), cy + Rt * math.sin(rot + 2 * math.pi * i / sides))
                     for i in range(sides)]
            battlement(m, ringt, z + h + (0.3 if st.get("cornice", True) else 0.0), bt, wallmat, conf)
        if st.get("balustrade"):
            m.prism("stone_trim", rim((rho if bow else R) + st.get("cornice_proj", 0.35) - 0.1), z + h + 0.3, z + h + 1.1, conf, top=False)
        z += h + (0.3 if st.get("cornice", True) else 0.0)
    cap = t.get("cap") or {"kind": "flat"}
    w = t["stages"][-1]["w"] * cap.get("w_ratio", 1.0)
    R = (w / 2) / math.cos(math.pi / sides)
    rot = math.pi / sides if plan != "square" else math.pi / 4
    ch = cap.get("h", w * 0.6)
    mat = cap.get("covering", "tin_dark")
    kind = cap["kind"]
    domed = kind in ("dome", "bell", "lantern_dome")
    seg = max(16, sides) if domed and plan != "square" else sides
    # a broad dome (the Court House's, the round house's): thirty-two sides and ten rings, its
    # eave and its crown both turned finer (the sweep, round 3)
    broad = domed and plan != "square" and w >= 6.0 and not _LIGHT
    if broad:
        seg = max(32, seg)
    if kind == "pyramid":
        apex = (cx, cy, z + ch)
        for i in range(sides):
            a = (cx + R * math.cos(rot + 2 * math.pi * i / sides), cy + R * math.sin(rot + 2 * math.pi * i / sides), z)
            b = (cx + R * math.cos(rot + 2 * math.pi * (i + 1) / sides), cy + R * math.sin(rot + 2 * math.pi * (i + 1) / sides), z)
            mid = ((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy, 0.5)
            m.face(mat, [a, b, apex], conf, mid)
        ztop = z + ch
    elif kind in ("dome", "bell", "lantern_dome"):
        prof = []
        rings = 10 if broad else 7
        for k in range(rings + 1):
            t_ = k / rings
            if kind == "bell" and cap.get("flared_eaves"):
                # A broad, shallow skirt rising to the belfry cap's narrow crown.
                r = R * (0.1 + 0.9 * (1 - t_) ** 2)
            elif kind == "bell":   # an ogee: swelling out then drawing in to a neck
                r = R * (1.0 + 0.12 * math.sin(math.pi * t_) - 0.85 * t_ ** 1.6)
            else:
                r = R * math.cos(t_ * math.pi / 2)
            prof.append((max(r, 0.02), z + ch * (math.sin(t_ * math.pi / 2) if kind != "bell" else t_)))
        if cap.get("flared_eaves"):
            eave = _circ(cx, cy, R, rot, rot + math.tau, seg)[:-1]
            m.prism(mat, eave, z - 0.14, z, conf, top=False, bottom=True)
        # smooth up its curve; round about it too, unless it is a square plan's four-sided
        # (cloister) dome, whose hips stay sharp (the 1871 smoothing sweep)
        nrm = _profile_normals(prof, seg, crease=0.0)
        for k in range(rings):
            (ra, za), (rb, zb) = prof[k], prof[k + 1]
            na, nb = nrm[k]
            for i in range(seg):
                a0 = rot + 2 * math.pi * i / seg
                a1 = rot + 2 * math.pi * (i + 1) / seg
                pa0 = (cx + ra * math.cos(a0), cy + ra * math.sin(a0), za)
                pa1 = (cx + ra * math.cos(a1), cy + ra * math.sin(a1), za)
                pb1 = (cx + rb * math.cos(a1), cy + rb * math.sin(a1), zb)
                pb0 = (cx + rb * math.cos(a0), cy + rb * math.sin(a0), zb)
                am = (a0 + a1) / 2
                b0, b1 = (am, am) if plan == "square" else (a0, a1)
                m.quad(mat, pa0, pa1, pb1, pb0, conf, (math.cos(am), math.sin(am), (zb - za) / max(ch, 0.1)),
                       normals=[_turn(na, b0), _turn(na, b1), _turn(nb, b1), _turn(nb, b0)])
        ztop = prof[-1][1]
        if kind == "lantern_dome":
            prior, m.radial = m.radial, None   # the lantern is an octagon: its faces stay flat
            lw = cap.get("lantern_w", w * 0.28)
            lh = cap.get("lantern_h", lw * 1.6)
            lr = [(cx + lw / 2 * math.cos(2 * math.pi * i / 8 + math.pi / 8), cy + lw / 2 * math.sin(2 * math.pi * i / 8 + math.pi / 8)) for i in range(8)]
            m.prism("stone_trim", lr, ztop - 0.2, ztop + lh, conf)
            m.prism(mat, [(cx + (p[0] - cx) * 1.25, cy + (p[1] - cy) * 1.25) for p in lr], ztop + lh, ztop + lh + 0.2, conf)
            apex = (cx, cy, ztop + lh + 0.2 + lw * 0.5)
            for i in range(8):
                a, b = lr[i], lr[(i + 1) % 8]
                m.face(mat, [(*a, ztop + lh + 0.2), (*b, ztop + lh + 0.2), apex], conf,
                       ((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy, 0.4))
            ztop = apex[2]
            m.radial = prior
    else:
        ring = [(cx + R * math.cos(rot + 2 * math.pi * i / sides), cy + R * math.sin(rot + 2 * math.pi * i / sides)) for i in range(sides)]
        m.face("tin_dark", [(*p, z + 0.05) for p in ring], conf, (0, 0, 1))
        ztop = z
    fh = t.get("finial", 0.0)
    if fh:   # the iron rod and its ball, shaded round (the 1871 smoothing sweep)
        with m.round_about(cx, cy):
            fr_ = [(cx + 0.06 * math.cos(2 * math.pi * i / 6), cy + 0.06 * math.sin(2 * math.pi * i / 6)) for i in range(6)]
            m.prism("iron", fr_, ztop - 0.1, ztop + fh, conf)
            bl = [(cx + 0.2 * math.cos(2 * math.pi * i / 8), cy + 0.2 * math.sin(2 * math.pi * i / 8)) for i in range(8)]
            m.prism("iron", bl, ztop + fh * 0.3, ztop + fh * 0.3 + 0.35, conf, bottom=True)


def pediment(m, blocks, g, conf):
    b = blocks[g["block"]]
    fr, L = face_frame(b["box"], g["face"])
    z = g.get("z", storey_z(b)[-1] + 0.08)
    s, w, h = g["s"], g["w"], g["h"]
    th = g.get("depth", 0.5)
    kind = g.get("kind", "pediment")
    if kind == "segment":
        n = 8 if _LIGHT else 16   # its curved head: sixteen chords, shaded round (the sweep, round 2)
        R = (w * w / 4 + h * h) / (2 * h)
        zc = z + h - R
        th0 = math.asin((w / 2) / R)
        top = [(s + R * math.sin(-th0 + 2 * th0 * i / n), zc + R * math.cos(-th0 + 2 * th0 * i / n)) for i in range(n + 1)]
    elif kind == "scroll":
        top = [(s - w / 2, z), (s - w / 2, z + h * 0.45), (s - w * 0.3, z + h * 0.55), (s - w * 0.18, z + h * 0.85),
               (s, z + h), (s + w * 0.18, z + h * 0.85), (s + w * 0.3, z + h * 0.55), (s + w / 2, z + h * 0.45), (s + w / 2, z)]
    else:
        top = [(s - w / 2, z), (s, z + h), (s + w / 2, z)]
    ring = [(s - w / 2, z)] + [q for q in top if not (abs(q[1] - z) < 1e-9 and abs(q[0] - (s - w / 2)) < 1e-9)]
    if abs(ring[-1][1] - z) > 1e-9:
        ring.append((s + w / 2, z))
    # front and back faces, fanned from the base centre (the outline is star-shaped from there)
    c = (s, z)
    for d, hint in ((0.02, fr.out), (-th, _mul(fr.out, -1))):
        for i in range(len(ring) - 1):
            m.face(g.get("material", "stone_trim"), [fr.p(*c, d), fr.p(*ring[i], d), fr.p(*ring[i + 1], d)], conf, hint)
    if kind == "segment":   # its covering follows the curve, shaded round it
        curved_band(m, g.get("covering", "tin_dark"), fr, top, (s, zc), -th, 0.12, conf, -1.0)
    for i in range(len(ring) - 1):
        p0, p1 = ring[i], ring[i + 1]
        if kind == "segment" or (abs(p0[1] - z) < 1e-9 and abs(p1[1] - z) < 1e-9):
            continue
        mid = ((p0[0] + p1[0]) / 2 - s, (p0[1] + p1[1]) / 2 - z)
        m.quad(g.get("covering", "tin_dark") if kind != "scroll" else "stone_trim",
               fr.p(*p0, 0.12), fr.p(*p1, 0.12), fr.p(*p1, -th), fr.p(*p0, -th), conf,
               (fr.t[0] * mid[0], fr.t[1] * mid[0], mid[1] + 0.01))
    if g.get("clock"):
        cz = z + h * 0.45
        rr = min(w, h) * 0.22
        k = 16 if _LIGHT else 32   # a dial's and a round light's rim (the sweep, round 2)
        circ = [fr.p(s + rr * math.cos(2 * math.pi * i / k), cz + rr * math.sin(2 * math.pi * i / k), 0.05) for i in range(k)]
        m.face("clock", circ, conf, fr.out)
    if g.get("oculus"):
        cz = z + h * 0.42
        rr = min(w, h) * 0.18
        k = 12 if _LIGHT else 24
        circ = [fr.p(s + rr * math.cos(2 * math.pi * i / k), cz + rr * math.sin(2 * math.pi * i / k), 0.05) for i in range(k)]
        m.face("glass", circ, conf, fr.out)


def railing(m: Mesh, fr: Frame, a, b, z, h, conf, kind="iron", d=0.0, along="s"):
    """An open railing from a to b (along s at depth d, or along d at s = d when `along` is
    "d"), z to z + h (T-3688): an iron one is a top and a bottom rail, thin bars and a post
    every few metres; a stone balustrade is a plinth, turned balusters (read as square
    posts), a cap rail and a pier every few metres. Both stay open between the bars, as the
    stereographs show them, where a solid band read as a dark wall."""
    if b < a:
        a, b = b, a
    iron = kind == "iron"
    mat = "iron" if iron else "stone_trim"
    rail, bar, gap, post, every = (0.06, 0.025, 0.2, 0.08, 3.0) if iron else (0.16, 0.13, 0.32, 0.36, 3.2)
    if _LIGHT and iron:
        gap *= 2   # T-4009: the light twin's railing has every other bar
    plinth = 0.04 if iron else 0.16
    t = 0.05 if iron else 0.3   # the rails' depth

    def bx(s0, s1, z0, z1, w, skip=()):
        if along == "s":   # runs along the wall, its outer face at depth d
            fr.fbox(m, mat, s0, s1, z0, z1, d - w, d, conf, skip)
        else:              # runs out from the wall, its side face at s = d
            fr.fbox(m, mat, d - w, d, z0, z1, s0, s1, conf, skip)

    bx(a, b, z, z + plinth, t, skip=("bottom",))
    bx(a - (0.02 if iron else 0.06), b + (0.02 if iron else 0.06), z + h - rail, z + h, t + (0.0 if iron else 0.06))
    L = b - a
    npost = max(1, round(L / every))
    for k in range(npost + 1):
        sp = a + L * k / npost
        s0, s1 = max(a, sp - post / 2), min(b, sp + post / 2)
        bx(s0, s1, z + plinth, z + h - rail, max(t, post), skip=("bottom", "top"))
    for k in range(npost):
        p0 = a + L * k / npost + post / 2
        p1 = a + L * (k + 1) / npost - post / 2
        nb = max(0, int((p1 - p0) / gap))
        for j in range(nb):
            sb = p0 + (p1 - p0) * (j + 0.5) / nb
            # an iron bar is two faces, front and back (its 2 cm ends are never seen)
            ends = (1, 3) if along == "s" else (0, 2)
            bx(sb - bar / 2, sb + bar / 2, z + plinth, z + h - rail, bar if not iron else 0.02,
               skip=("bottom", "top") + (ends if iron else ()))
        if iron and p1 - p0 > 0.2:   # the middle rail an iron gallery carries under its top
            bx(p0, p1, z + h * 0.18, z + h * 0.18 + 0.03, 0.02)


def porch(m, blocks, p, conf, towers=()):
    if "tower" in p:  # a portico on the same diagonal as the entrance steps
        fr, L = tower_face_frame(towers[p["tower"]], p["face"])
    else:
        fr, L = face_frame(blocks[p["block"]]["box"], p["face"])
    s0, s1, h, dep = p["s0"], p["s1"], p["h"], p["depth"]
    z0 = p.get("z0", 0.0)
    n = p.get("columns", 4)
    cr = p.get("column_r", 0.25)
    # a column's shaft: sixteen-sided and shaded round, fewer on the phone's twin (the 1871
    # smoothing sweep; it stood eight-sided and flat, a prism at the door a visitor walks to)
    cs = 12 if _LIGHT else 16   # (twelve on the phone's twin since the sweep's round 3)
    # a porch of columns under a deep slab carries a moulded beam, not a plain block: at the
    # Sherman House the block's shaded face was the wall's own colour, and its four columns
    # seemed to hold up nothing (L-awning-porch-4959)
    beam = bool(n) and p.get("slab", 0.8) >= 0.4 and not p.get("arcade_rise")
    for i in range(n):
        s = s0 + 0.1 + cr + (s1 - s0 - 0.2 - 2 * cr) * i / max(1, n - 1)
        ring = [fr.p(s + cr * math.cos(2 * math.pi * k / cs), z0, dep - 0.1 - cr + cr * math.sin(2 * math.pi * k / cs))[:2]
                for k in range(cs)]
        with m.round_about(*fr.p(s, z0, dep - 0.1 - cr)[:2]):
            m.prism(p.get("shaft", p.get("material", "stone_trim")), ring, z0, z0 + h, conf, top=False)
        if beam:
            # a column's two ends, turned: a plinth and the round base on it, and under the beam
            # a neck ring, a cushion that swells out of the shaft, and a square abacus
            mat = p.get("material", "stone_trim")
            dc = dep - 0.1 - cr

            def turned(stages):
                for (ra, za), (rb, zb) in zip(stages, stages[1:]):
                    lo, hi = ([fr.p(s + r * math.cos(2 * math.pi * k / cs), z, dc + r * math.sin(2 * math.pi * k / cs))
                               for k in range(cs)] for r, z in ((ra, za), (rb, zb)))
                    cx, cy, _ = fr.p(s, 0.0, dc)
                    for k in range(cs):
                        j = (k + 1) % cs
                        mid = ((lo[k][0] + lo[j][0]) / 2 - cx, (lo[k][1] + lo[j][1]) / 2 - cy, (ra - rb) / max(zb - za, 1e-3) * cr)
                        m.quad(mat, lo[k], lo[j], hi[j], hi[k], conf, mid)

            u, top = min(1.0, cr / 0.42), z0 + h
            fr.fbox(m, mat, s - cr * 1.3, s + cr * 1.3, z0, z0 + 0.2 * u, dc - cr * 1.3, dc + cr * 1.3, conf, skip=("bottom",))
            fr.fbox(m, mat, s - cr * 1.28, s + cr * 1.28, top - 0.15 * u, top, dc - cr * 1.28, dc + cr * 1.28, conf, skip=("top",))
            with m.round_about(*fr.p(s, z0, dc)[:2]):
                if _LIGHT:
                    turned([(1.24 * cr, z0 + 0.2 * u), (1.24 * cr, z0 + 0.34 * u), (cr, z0 + 0.42 * u)])
                    turned([(cr, top - 0.36 * u), (1.2 * cr, top - 0.15 * u)])
                else:
                    turned([(1.2 * cr, z0 + 0.2 * u), (1.28 * cr, z0 + 0.25 * u), (1.28 * cr, z0 + 0.31 * u),
                            (1.17 * cr, z0 + 0.37 * u), (1.1 * cr, z0 + 0.39 * u), (1.1 * cr, z0 + 0.43 * u), (cr, z0 + 0.47 * u)])
                    turned([(cr, top - 0.56 * u), (1.07 * cr, top - 0.54 * u), (1.07 * cr, top - 0.5 * u), (cr, top - 0.48 * u)])
                    turned([(cr, top - 0.36 * u), (1.1 * cr, top - 0.3 * u), (1.2 * cr, top - 0.22 * u), (1.24 * cr, top - 0.15 * u)])
        elif p.get("capitals"):   # a square plinth and a capital's abacus, a column's two ends
            dc = dep - 0.1 - cr
            for za, zb, k in ((z0, z0 + 0.45, 1.3), (z0 + h - 0.55, z0 + h, 1.4)):
                fr.fbox(m, p.get("material", "stone_trim"), s - cr * k, s + cr * k, za, zb, dc - cr * k, dc + cr * k, conf)
    if p.get("arcade_rise"):
        # Carbutt no. 55. Each arch springs from adjacent capitals. The raised
        # central hood stands proud of the deck, with a lower arc either side.
        rise = p["arcade_rise"]
        pitch = (s1 - s0 - 0.2 - 2 * cr) / (n - 1)
        spring = z0 + h
        mat = p.get("material", "stone_trim")
        sides = 8 if _LIGHT else 16
        for i in range(n - 1):
            centre = s0 + 0.1 + cr + (i + 0.5) * pitch
            high = 2 * i == n - 2
            peak = rise * (1.56 if high else 0.72)
            for j in range(sides):
                ring = []
                for k in (j, j + 1):
                    angle = k * math.pi / sides
                    for r in (pitch / 2 - cr, pitch / 2):
                        ring.append((centre + r * math.cos(angle), spring + peak * (2 * r / pitch) * math.sin(angle)))
                m.box(mat, [fr.p(*ring[k], d) for d in (dep - 2 * cr - 0.1, dep + (0.32 if high else 0.04))
                            for k in (0, 1, 3, 2)], conf)
                # A narrow lighter bead picks out the face of the casting.
                d = dep + (0.35 if high else 0.07)
                lip = [(0.7 * u + 0.3 * v, 0.7 * z + 0.3 * w)
                       for (u, z), (v, w) in ((ring[1], ring[0]), (ring[3], ring[2]))]
                m.quad("iron_stone", fr.p(*lip[0], d), fr.p(*ring[1], d),
                       fr.p(*ring[3], d), fr.p(*lip[1], d), conf, fr.out)
            if not high:
                fr.fbox(m, mat, centre - pitch / 2, centre + pitch / 2,
                        spring + peak - 0.08, spring + rise, dep - 2 * cr, dep, conf)
        h += rise
    slab = p.get("slab", 0.8)
    if beam:
        # the beam over the columns' faces, in from the slab's edge: an architrave in two
        # bands, a plain frieze, and a cornice stepping out over them to the slab's own edge
        # and a hand past it, its soffit throwing the shade that parts it from the wall
        mat, za = p.get("material", "stone_trim"), z0 + h
        k = min(1.0, slab / 0.85)
        course = [(0.0, 0.16, 0.13), (0.16, 0.36, 0.10), (0.36, 0.40, 0.05), (0.40, 0.70, 0.12),
                  (0.70, 0.78, 0.04), (0.78, 0.94, -0.10 * k), (0.94, 1.0, -0.15 * k)]
        if _LIGHT:
            course = [(0.0, 0.36, 0.10), (0.36, 0.70, 0.12), (0.70, 1.0, -0.12 * k)]
        under = -1.0
        for a, b, i in course:   # a band shows its underside where it stands out past the one below
            fr.fbox(m, mat, s0 + i, s1 - i, za + slab * a, za + slab * b, 0.0, dep - i, conf,
                    skip=(2,) if i < under or a == 0.0 else (2, "bottom"))
            under = i
    elif slab:  # a porch under a separate arched hood needs no horizontal slab
        fr.fbox(m, p.get("material", "stone_trim"), s0, s1, z0 + h, z0 + h + slab, 0.0, dep, conf)
    bal = p.get("balcony")
    if bal:
        # T-3688: an open railing round the porch's top (front and both ends), iron unless
        # the record names a stone balustrade
        kind = bal.get("kind", "iron") if isinstance(bal, dict) else "iron"
        rh = bal.get("h", 0.95) if isinstance(bal, dict) else 0.95
        zb = z0 + h + slab
        railing(m, fr, s0, s1, zb, rh, conf, kind, d=dep)
        railing(m, fr, 0.0, dep - 0.05, zb, rh, conf, kind, d=s0 + (0.05 if kind == "iron" else 0.3), along="d")
        railing(m, fr, 0.0, dep - 0.05, zb, rh, conf, kind, d=s1, along="d")


def tower_face_frame(t, i):
    """The frame of face `i` of a tower's lowest stage, as tower() lays its walls (T-4091)."""
    cx, cy = t["at"]
    plan = t.get("plan", "square")
    sides = {"square": 4, "octagon": 8}[plan] if plan != "round" else _stage_sides(t, t["stages"][0], round_sides(t))
    w = t["stages"][0]["w"]
    R = (w / 2) / math.cos(math.pi / sides)
    rot = math.pi / sides if plan != "square" else math.pi / 4
    a = (cx + R * math.cos(rot + 2 * math.pi * i / sides), cy + R * math.sin(rot + 2 * math.pi * i / sides))
    b = (cx + R * math.cos(rot + 2 * math.pi * (i + 1) / sides), cy + R * math.sin(rot + 2 * math.pi * (i + 1) / sides))
    side_len = 2 * R * math.sin(math.pi / sides)
    tx, ty = (b[0] - a[0]) / side_len, (b[1] - a[1]) / side_len
    return Frame(a, (tx, ty), (ty, -tx)), side_len


def steps(m, blocks, p, conf, towers=()):
    # T-4091: a flight may stand on a tower's face (`tower`: its index, `face`: the face's
    # number as the tower's openings count them), the First National Bank's corner door
    if "tower" in p:
        fr, L = tower_face_frame(towers[p["tower"]], p["face"])
    else:
        fr, L = face_frame(blocks[p["block"]]["box"], p["face"])
    n, rise, tread = p["n"], p.get("rise", 0.17), p.get("tread", 0.32)
    for i in range(n):
        fr.fbox(m, p.get("material", "stone_trim"), p["s0"], p["s1"], 0.0, rise * (n - i), 0.0, tread * (i + 1) + p.get("landing", 0.0) * (i == 0),
                conf, skip=("bottom",))


def stoop(m, blocks, p, conf):
    """T-4628: a frame cottage's stoop as the 1871 photographs show the O'Learys': a plank
    landing `out` deep before the door, s0 to s1 along the face and `z` above the ground, on
    posts, and a flight of `n` risers running down ALONG the wall from the landing's end
    (`run` "left" toward s = 0, "right" away from it), where `steps` can only come straight
    out from a face. Open plank treads between two strings, the outer string a deep skirt
    board (`skirt`, painted where the photograph shows it so); a hand rail on square posts
    round the landing's open sides and down the flight's outer side (`rail`, its height;
    0 for none)."""
    fr, L = face_frame(blocks[p["block"]]["box"], p["face"])
    s0, s1, out, z = p["s0"], p["s1"], p.get("out", 1.0), p["z"]
    n, tread = p["n"], p.get("tread", 0.26)
    rise = z / n
    mat, post = p.get("material", "plank"), p.get("post_material", "wood_weathered")
    skirt = p.get("skirt", "wood_weathered")
    rail_h = p.get("rail", 0.85)
    left = p.get("run", "left") == "left"
    sgn = -1.0 if left else 1.0
    top = s0 if left else s1            # where the flight leaves the landing
    end = s1 if left else s0            # the landing's closed end
    foot = top + sgn * tread * (n - 1)  # the foot of the lowest tread
    prior, m.along = m.along, (fr.t[0], fr.t[1], 0.0)
    # the landing's planks, on a bearer along its outer edge and its end
    fr.fbox(m, mat, s0, s1, z - 0.045, z, 0.0, out, conf)
    fr.fbox(m, skirt, min(s0, s1), max(s0, s1), z - 0.19, z - 0.045, out - 0.04, out, conf, skip=("top",))
    fr.fbox(m, skirt, end - 0.02, end + 0.02, z - 0.19, z - 0.045, 0.0, out - 0.04, conf, skip=("top",))
    # the treads: n - 1 of them below the landing
    for i in range(1, n):
        a, b = top + sgn * tread * (i - 1), top + sgn * (tread * i + 0.02)
        zt = z - rise * i
        fr.fbox(m, mat, min(a, b), max(a, b), zt - 0.04, zt, 0.03, out - 0.03, conf)
    m.along = prior

    def board(sa, sb, za, zb, depth, d0, d1, material, skip=()):
        """A board from (sa, za) to (sb, zb) along the face, `depth` deep below that line."""
        la, lb = max(0.0, za - depth), max(0.0, zb - depth)   # a string's foot stands on the ground
        lo = [fr.p(sa, la, d1), fr.p(sb, lb, d1), fr.p(sb, lb, d0), fr.p(sa, la, d0)]
        hi = [fr.p(sa, za, d1), fr.p(sb, zb, d1), fr.p(sb, zb, d0), fr.p(sa, za, d0)]
        m.box(material, lo + hi, conf, skip)

    # the two strings: the inner one against the wall, the outer one the skirt the street sees.
    # Each runs from under the landing's edge to the ground at the flight's foot.
    zf = max(0.0, z - rise * (n - 1) - 0.04)
    for d0, d1, deep, material in ((0.0, 0.03, 0.24, post), (out - 0.03, out, p.get("skirt_depth", 0.3), skirt)):
        board(top, foot, z - 0.045, zf, deep, d0, d1, material)
    # posts under the landing's outer corners and its middle, carried up as the rail's posts
    pw = 0.09
    posts = [(top, True), (end, True)] + ([((s0 + s1) / 2, False)] if abs(s1 - s0) > 1.6 else [])
    for sp, up in posts:
        sp = sp - sgn * pw / 2 if sp == top else sp + sgn * pw / 2 if sp == end else sp
        fr.fbox(m, post, sp - pw / 2, sp + pw / 2, 0.0, z + (rail_h if up and rail_h else -0.19), out - pw, out, conf, skip=("bottom",))
    fr.fbox(m, post, end - pw / 2 + sgn * pw / 2, end + pw / 2 + sgn * pw / 2, 0.0, z - 0.19, 0.02, 0.02 + pw, conf, skip=("bottom", "top"))
    if rail_h:
        rw = 0.06
        # along the landing's outer edge, and across its closed end back to the wall
        fr.fbox(m, post, min(s0, s1), max(s0, s1), z + rail_h - rw, z + rail_h, out - pw + 0.015, out - 0.015, conf)
        fr.fbox(m, post, end + sgn * 0.015, end + sgn * (pw - 0.015), z + rail_h - rw, z + rail_h, 0.0, out - pw, conf, skip=_BACK())
        if not _LIGHT:
            for zz in (z + rail_h * 0.5,):
                fr.fbox(m, post, min(s0, s1), max(s0, s1), zz - 0.03, zz + 0.03, out - pw + 0.025, out - 0.025, conf)
                fr.fbox(m, post, end + sgn * 0.025, end + sgn * (pw - 0.025), zz - 0.03, zz + 0.03, 0.0, out - pw, conf, skip=_BACK())
        # down the flight's outer side to a newel at its foot
        nz = max(0.0, z - rise * (n - 1))
        fs = foot - sgn * pw / 2
        fr.fbox(m, post, fs - pw / 2, fs + pw / 2, 0.0, nz + rail_h, out - pw, out, conf, skip=("bottom",))
        board(top - sgn * pw / 2, fs, z + rail_h, nz + rail_h, rw, out - pw + 0.015, out - 0.015, post)


# --------------------------------------------------------------------------- timber work (T-3888)
# A ball ground's fence, stands and scoreboard, and a college yard's fence and walks, are
# carpentry no masonry block describes: free posts and beams, sloping plank roofs, rows of
# seats and painted boards. Each is in the footprint frame (x east, y north, z up, metres).


def line_frame(a, b):
    """A frame along the ground line a -> b, seen from the side on which a is to the left:
    its outward normal is a -> b turned clockwise."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy)
    t = (dx / L, dy / L)
    return Frame((a[0], a[1]), t, (t[1], -t[0])), L


def timber(m, t, conf):
    """A post, beam or bench: `box` [x0, y0, x1, y1] from z[0] to z[1]; or a beam `w` wide
    along `line` [[x, y], [x, y]] (at `d` off it, out toward its seen side); with `every`,
    square posts `w` across, that far apart, along the line instead."""
    mat = t.get("material", "wood_trim")
    z0, z1 = t["z"]
    if "box" in t:
        x0, y0, x1, y1 = t["box"]
        m.prism(mat, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, conf)
        return
    fr, L = line_frame(*t["line"])
    w, d = t.get("w", 0.15), t.get("d", 0.0)
    depth = t.get("depth", w)
    if t.get("every"):
        # the end posts stand wholly inside the run, so a post's face never lies in the face of
        # whatever the run stops against (a gate post, a stand's end board)
        n = max(1, round(L / t["every"]))
        for k in range(n + 1):
            s = w / 2 + 0.03 + (L - w - 0.06) * k / n
            fr.fbox(m, mat, s - w / 2, s + w / 2, z0, z1, d - depth / 2, d + depth / 2, conf, skip=("bottom",))
    else:
        fr.fbox(m, mat, 0.0, L, z0, z1, d - depth / 2, d + depth / 2, conf, skip=("bottom",))


def slab(m, s, conf, skip=()):
    """A plank plane through four corners [[x, y, z] x 4], `t` thick below them: a stand's
    sloping roof, a gallery's floor."""
    top = [tuple(p) for p in s["pts"]]
    th = s.get("t", 0.08)
    m.box(s.get("material", "shingle"), [(p[0], p[1], p[2] - th) for p in top] + top, conf, skip)


def _slab_sides(s):
    """A slab's four edge faces, each as the set of its corners (to the millimetre)."""
    th = s.get("t", 0.08)
    top = [tuple(p) for p in s["pts"]]
    low = [(p[0], p[1], p[2] - th) for p in top]
    return [frozenset(tuple(round(v, 3) for v in q) for q in (top[i], top[(i + 1) % 4], low[i], low[(i + 1) % 4]))
            for i in range(4)]


def slabs(m, specs, conf_of):
    """A record's slabs. Where two meet edge to edge the faces between them are inside the roof:
    they are left out (they glinted through its crown as a dashed line of light), and a run of
    slabs that bend gently one into the next (a train shed's arched roof) is shaded as the one
    curve it is, its map unbroken over it (the 1871 smoothing sweep, round 3)."""
    count = {}
    sides = [_slab_sides(s) for s in specs]
    for four in sides:
        for f in four:
            count[f] = count.get(f, 0) + 1
    up = []
    for s in specs:
        n = _unit(_cross(_sub(s["pts"][1], s["pts"][0]), _sub(s["pts"][3], s["pts"][0])))
        up.append(n if n[2] >= 0 else _mul(n, -1))
    run = [0.0]   # the length of roof before each slab, along its run
    for k in range(1, len(specs)):
        joined = sides[k][0] == sides[k - 1][2]
        run.append(run[-1] + math.dist(specs[k - 1]["pts"][0], specs[k - 1]["pts"][3]) if joined else 0.0)

    def bent(k, j, mine, theirs):
        """Slab k's normal at the edge it shares with slab j: between the two, if they do."""
        if 0 <= j < len(specs) and sides[k][mine] == sides[j][theirs] and 0.8 < _dot(up[k], up[j]) < 0.99999:
            return _unit(_add(up[k], up[j]))
        return None
    for k, s in enumerate(specs):
        skip = tuple(i for i in range(4) if count[sides[k][i]] > 1)
        lo, hi = bent(k, k - 1, 0, 2), bent(k, k + 1, 2, 0)
        if not lo and not hi:
            slab(m, s, conf_of(s), skip)
            continue
        top = [tuple(p) for p in s["pts"]]
        th, mat, conf = s.get("t", 0.08), s.get("material", "shingle"), conf_of(s)
        low = [(p[0], p[1], p[2] - th) for p in top]
        slab(m, s, conf, skip + ("top", "bottom"))
        nrm = [lo or up[k], lo or up[k], hi or up[k], hi or up[k]]
        wide, far = math.dist(top[0], top[1]), run[k] + math.dist(top[0], top[3])
        uvm = [(0.0, run[k]), (wide, run[k]), (wide, far), (0.0, far)]
        m.face(mat, top, conf, up[k], nrm, uvm)
        m.face(mat, low, conf, _mul(up[k], -1), [_mul(q, -1) for q in nrm], uvm)


def _runs(L, gaps, half):
    """[0, L] less a gap `half` either side of each s in `gaps`, as (s0, s1) runs."""
    runs, s = [], 0.0
    for g in sorted(gaps):
        if g - half > s + 0.3:
            runs.append((s, g - half))
        s = max(s, g + half)
    if L > s + 0.3:
        runs.append((s, L))
    return runs


def tiers(m, t, conf):
    """A stand's seats: `n` rows, each `rise` higher and `tread` deeper than the one before,
    climbing back from the front row's edge `line` (its seen side, the field, in front);
    `z0` the front row's floor. Each row is a plank floor on a boarded riser and a bench
    along its back. With `legs` (metres apart) the bench is a seat plank on board legs, open
    beneath, so each row reads as its own line of shadow; `aisles` (distances along the
    line) leave a gangway a metre wide through every row's bench (Kevin 2026-12-01: the
    stands read as a grey blob)."""
    fr, L = line_frame(*t["line"])
    n, rise, tread = t["n"], t.get("rise", 0.45), t.get("tread", 0.8)
    z0 = t.get("z0", 0.5)
    mat, bench = t.get("material", "boards"), t.get("bench", "wood_trim")
    legs = t.get("legs", 0)
    runs = [(max(a, 0.05), min(b, L - 0.05)) for a, b in _runs(L, t.get("aisles") or [], 0.55)]
    prior, m.along = m.along, (fr.t[0], fr.t[1], 0.0)
    for i in range(n):
        zf = z0 + i * rise
        d1, d0 = -i * tread, -(i + 1) * tread
        # a row's own ends are left to the boarded end below, which lies in their plane
        fr.fbox(m, mat, 0.0, L, 0.0 if i == 0 else zf - rise, zf, d0, d1, conf,
                skip=("bottom", 1, 3) if t.get("ends", True) else ("bottom",))
        if not legs:
            # the bench: a seat plank 0.43 m up on a front board, 0.3 m deep, at the row's back
            fr.fbox(m, bench, 0.0, L, zf + 0.38, zf + 0.44, d0 + 0.04, d0 + 0.36, conf)
            fr.fbox(m, bench, 0.0, L, zf, zf + 0.38, d0 + 0.30, d0 + 0.33, conf, skip=("bottom", "top"))
            continue
        for s0, s1 in runs:
            # the seat: a plank 5 cm thick and 30 cm deep, 5 cm clear of the next riser
            fr.fbox(m, bench, s0, s1, zf + 0.40, zf + 0.45, d0 + 0.05, d0 + 0.35, conf)
            k = max(1, round((s1 - s0) / legs))
            for j in range(k + 1):
                s = s0 + 0.12 + (s1 - s0 - 0.24) * j / k
                fr.fbox(m, bench, s - 0.025, s + 0.025, zf, zf + 0.40, d0 + 0.09, d0 + 0.31, conf, skip=("bottom", "top"))
    m.along = prior
    if t.get("ends", True):   # the boarded ends of the rows
        top = z0 + (n - 1) * rise
        for s in (0.0, L):
            pts = [fr.p(s, 0.0, 0.0), fr.p(s, z0, 0.0), fr.p(s, top, -(n - 1) * tread), fr.p(s, top, -n * tread),
                   fr.p(s, 0.0, -n * tread)]
            m.face(mat, pts, conf, (fr.t[0] * (1 if s else -1), fr.t[1] * (1 if s else -1), 0.0))


def bench(m, b, conf):
    """A plank bench along `line`: a seat `h` high and `depth` deep on board legs every
    `every` metres, open beneath (the players' benches by the diamond)."""
    fr, L = line_frame(*b["line"])
    h, dep, mat = b.get("h", 0.45), b.get("depth", 0.32), b.get("material", "plank_fresh")
    prior, m.along = m.along, (fr.t[0], fr.t[1], 0.0)
    fr.fbox(m, mat, 0.0, L, h - 0.05, h, -dep / 2, dep / 2, conf)
    k = max(1, round(L / b.get("every", 1.8)))
    for j in range(k + 1):
        s = 0.15 + (L - 0.3) * j / k
        fr.fbox(m, mat, s - 0.03, s + 0.03, 0.0, h - 0.05, -dep / 2 + 0.04, dep / 2 - 0.04, conf, skip=("bottom", "top"))
    m.along = prior


def barrel(m, b, conf):
    """A water barrel at `at`, radius `r` at its bilge and `h` high: twelve staves bellied
    out between narrower heads, a lid, and four iron hoops standing just proud of them."""
    x, y = b["at"]
    r, h = b.get("r", 0.3), b.get("h", 0.9)
    mat = b.get("material", "staves")
    rings = [(0.0, 0.86), (0.5, 1.0), (1.0, 0.86)]

    def ring(z, k):
        return [(x + r * k * math.cos(2 * math.pi * i / 12), y + r * k * math.sin(2 * math.pi * i / 12), z) for i in range(12)]

    # smooth round and up its belly (the 1871 smoothing sweep)
    nrm = _profile_normals([(r * k, h * z) for z, k in rings], 12, crease=0.0)
    for ((za, ka), (zb, kb)), (na, nb) in zip(zip(rings, rings[1:]), nrm):
        lo, hi = ring(h * za, ka), ring(h * zb, kb)
        for i in range(12):
            j = (i + 1) % 12
            mid = ((lo[i][0] + lo[j][0]) / 2 - x, (lo[i][1] + lo[j][1]) / 2 - y, 0.0)
            ai, aj = 2 * math.pi * i / 12, 2 * math.pi * j / 12
            m.quad(mat, lo[i], lo[j], hi[j], hi[i], conf, mid, normals=[_turn(na, ai), _turn(na, aj), _turn(nb, aj), _turn(nb, ai)])
    m.face(mat, ring(h - 0.03, 0.84), conf, (0, 0, 1))
    with m.round_about(x, y):
        for zf in (0.08, 0.3, 0.7, 0.92):
            z = h * zf
            k = 0.86 + 0.14 * (1.0 - abs(zf - 0.5) * 2.0) + 0.03
            lo, hi = ring(z - 0.025, k), ring(z + 0.025, k)
            for i in range(12):
                j = (i + 1) % 12
                mid = ((lo[i][0] + lo[j][0]) / 2 - x, (lo[i][1] + lo[j][1]) / 2 - y, 0.0)
                m.quad(b.get("hoops", "iron"), lo[i], lo[j], hi[j], hi[i], conf, mid)


def crate(m, c, conf):
    """A plank crate on the ground: `box` [x0, y0, x1, y1], `z` [0, h]; its boards run round
    it, a lid a little proud of its sides and two iron straps across it."""
    x0, y0, x1, y1 = c["box"]
    z0, z1 = c["z"]
    mat, strap = c.get("material", "plank_fresh"), c.get("straps", "iron")
    long_x = (x1 - x0) >= (y1 - y0)
    prior, m.along = m.along, ((1.0, 0.0, 0.0) if long_x else (0.0, 1.0, 0.0))
    m.prism(mat, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1 - 0.05, conf, top=False)
    e = 0.02
    m.prism(mat, [(x0 - e, y0 - e), (x1 + e, y0 - e), (x1 + e, y1 + e), (x0 - e, y1 + e)], z1 - 0.05, z1, conf, bottom=True)
    m.along = prior
    w, o = 0.045, 0.02
    for f in (0.22, 0.78):
        if long_x:
            s = x0 + (x1 - x0) * f
            ring = [(s - w / 2, y0 - o), (s + w / 2, y0 - o), (s + w / 2, y1 + o), (s - w / 2, y1 + o)]
        else:
            s = y0 + (y1 - y0) * f
            ring = [(x0 - o, s - w / 2), (x1 + o, s - w / 2), (x1 + o, s + w / 2), (x0 - o, s + w / 2)]
        m.prism(strap, ring, z0, z1 - 0.05, conf, top=False)


_LAYOUT = {}


def sheet_layout(name: str) -> dict:
    if name not in _LAYOUT:
        _LAYOUT[name] = json.loads((SHEETS / f"{name}.json").read_text())
    return _LAYOUT[name]


def lettered(m, p, conf, sheet):
    """A painted board: the sheet's cell `board`, on the plane `d` off the ground line
    `line`, from z[0] to z[1], read from the line's seen side. `back` boards it behind."""
    fr, L = line_frame(*p["line"])
    z0, z1 = p["z"]
    d = p.get("d", 0.0)
    u0, v0, u1, v1 = sheet_layout(sheet)["boards"][p["board"]]
    if p.get("arched_line"):
        # Green Room. Split the sheet in the white space between lines. Follow
        # the crown with the proprietor's name only, keeping the shop name level.
        rise = p["arched_line"]
        n = 12 if _LIGHT else 24
        # Proportions within the cell are taken from the two printed lines.
        base = z1 - z0 - rise
        for i in range(n):
            pair = []
            for q in (i / n, (i + 1) / n):
                top = z1 - rise * math.sin(math.pi * (q - 0.5)) ** 2
                pair.append((q * L, top, u0 + (u1 - u0) * q))
            (a, za, ua), (b, zb, ub) = pair
            cuts = [(z0, z0, v1), (z0 + 0.6 * base, z0 + 0.6 * base, v0 + 0.45 * (v1 - v0)),
                    (za - 0.36 * base, zb - 0.36 * base, v0 + 0.36 * (v1 - v0)), (za, zb, v0)]
            for (lo, ro, v), (hi, ri, w) in zip(cuts, cuts[1:]):
                m.face_uv("lettered", [fr.p(a, lo, d), fr.p(b, ro, d), fr.p(b, ri, d), fr.p(a, hi, d)],
                          [(ua, v), (ub, v), (ub, w), (ua, w)], conf, fr.out)
            m.box(p["back"], [fr.p(s, z, dist) for dist in (d - 0.1, d - 0.02)
                              for s, z in ((a, z0), (b, z0), (b, zb), (a, za))], conf)
        return
    if p.get("end_rise"):  # a board following a pediment's rake
        rise = p["end_rise"]
        ring = [(0.0, z0), (L, z0 + rise), (L, z1 + rise), (0.0, z1)]
        m.face_uv("lettered", [fr.p(s, z, d) for s, z in ring],
                  [(u0, v1), (u1, v1), (u1, v0), (u0, v0)], conf, fr.out)
        if p.get("back"):
            _solid(m, p["back"], _MFrame(*p["line"][0], fr.t, fr.n), ring, d - 0.10, d - 0.02, conf)
        return
    if p.get("arch_rise"):
        # T-3944: a board whose head is a segmental arch rising `arch_rise` to z[1] at its
        # middle (a train shed's lettered arch face); the sheet's cell is laid flat across it
        rise = p["arch_rise"]
        R = (L * L / 4 + rise * rise) / (2 * rise)
        zc = z1 - R
        th0 = math.asin(min(1.0, (L / 2) / R))
        n = 16
        arc = [(L / 2 + R * math.sin(th0 - 2 * th0 * i / n), zc + R * math.cos(th0 - 2 * th0 * i / n))
               for i in range(n + 1)]   # right to left
        pts2 = [(0.0, z0), (L, z0)] + arc

        def _uv(s, z):
            return (u0 + (u1 - u0) * s / L, v1 - (v1 - v0) * (z - z0) / (z1 - z0))
        m.face_uv("lettered", [fr.p(s, z, d) for s, z in pts2], [_uv(s, z) for s, z in pts2], conf, fr.out)
        return
    m.face_uv("lettered", [fr.p(0.0, z0, d), fr.p(L, z0, d), fr.p(L, z1, d), fr.p(0.0, z1, d)],
              [(u0, v1), (u1, v1), (u1, v0), (u0, v0)], conf, fr.out)
    if p.get("back"):
        # its board 2 cm behind the letters, not 5 mm: at 5 mm a 24-bit depth buffer cannot part
        # them past a few tens of metres, and the letters shredded against the board as a walker
        # passed (Kevin 2026-12-01, the ball ground's ENTRANCE and LADIES' ENTRANCE)
        fr.fbox(m, p["back"], -0.05, L + 0.05, z0 - 0.05, z1 + 0.05, d - 0.08, d - 0.02, conf)


def _screen_head(o, s):
    """The underside of opening `o` (s, w, h, rise) at s: its jamb height, then its segmental head."""
    a, w = o["s"] - o["w"] / 2, o["w"]
    rise = min(o.get("rise", w / 2), w / 2)
    zt = o["h"] - rise
    R = (w * w / 4 + rise * rise) / (2 * rise)
    dx = s - (a + w / 2)
    return zt - (R - rise) + math.sqrt(max(0.0, R * R - dx * dx))


def arch_screen(m, sc, conf, sheet):
    """A train shed's arched front (T-3944): one thin wall along the ground line `line`, square
    to `spring` at its two ends and rising in a segmental arc to `crown` in its middle, cut by
    `openings` (each s, w, h to its crown, rise; `open` archways through it, else a recessed
    panel). Its front is painted from the sheet's cell `board`, laid over the whole wall
    (0..L by 0..crown), so its lettering follows the arch; its back, edges and soffits are
    plain. A coping runs over the arc."""
    fr, L = line_frame(*sc["line"])
    zs, zc_ = sc["spring"], sc["crown"]
    t = sc.get("thick", 0.6)
    rise = zc_ - zs
    R = (L * L / 4 + rise * rise) / (2 * rise)

    def top(s):
        return zc_ - R + math.sqrt(max(0.0, R * R - (s - L / 2) ** 2))
    ops = sorted(sc["openings"], key=lambda o: o["s"])
    cuts = {0.0, L}
    for i in range(25):
        cuts.add(L * i / 24)
    for o in ops:
        a, b = o["s"] - o["w"] / 2, o["s"] + o["w"] / 2
        for i in range(13):
            cuts.add(a + (b - a) * i / 12)
    cuts = sorted(cuts)
    u0, v0, u1, v1 = sheet_layout(sheet)["boards"][sc["board"]] if sheet and sc.get("board") else (0, 0, 1, 1)
    back = sc.get("back", "boards")
    edge = sc.get("edge", "wood_trim")

    def uv(s, z):
        return (u0 + (u1 - u0) * s / L, v1 - (v1 - v0) * z / zc_)

    def under(s):
        for o in ops:
            if o["s"] - o["w"] / 2 - 1e-9 <= s <= o["s"] + o["w"] / 2 + 1e-9:
                return o
        return None
    for sa, sb in zip(cuts, cuts[1:]):
        if sb - sa < 1e-6:
            continue
        sm = (sa + sb) / 2
        o = under(sm)
        lo_a = _screen_head(o, sa) if o else 0.0
        lo_b = _screen_head(o, sb) if o else 0.0
        q = [(sa, lo_a), (sb, lo_b), (sb, top(sb)), (sa, top(sa))]
        m.face_uv("lettered" if sheet and sc.get("board") else back, [fr.p(s, z, 0.0) for s, z in q],
                  [uv(s, z) for s, z in q], conf, fr.out)
        m.face(back, [fr.p(s, z, -t) for s, z in q], conf, _mul(fr.out, -1))
        # the coping over the arc, a little proud of both faces
        ta, tb = top(sa), top(sb)
        m.box(edge, [fr.p(sa, ta - 0.02, 0.12), fr.p(sb, tb - 0.02, 0.12), fr.p(sb, tb - 0.02, -t - 0.12),
                     fr.p(sa, ta - 0.02, -t - 0.12), fr.p(sa, ta + 0.2, 0.12), fr.p(sb, tb + 0.2, 0.12),
                     fr.p(sb, tb + 0.2, -t - 0.12), fr.p(sa, ta + 0.2, -t - 0.12)], conf)
        if o:   # the soffit of the arch's head
            hint = (0.0, 0.0, -1.0)
            m.face(edge, [fr.p(sa, lo_a, 0.0), fr.p(sb, lo_b, 0.0), fr.p(sb, lo_b, -t), fr.p(sa, lo_a, -t)], conf, hint)
    for s in (0.0, L):   # the two ends, and the jambs of every opening
        m.face(edge, [fr.p(s, 0.0, 0.0), fr.p(s, 0.0, -t), fr.p(s, top(s), -t), fr.p(s, top(s), 0.0)], conf,
               (fr.t[0] * (1 if s else -1), fr.t[1] * (1 if s else -1), 0.0))
    for o in ops:
        a, b = o["s"] - o["w"] / 2, o["s"] + o["w"] / 2
        for s, sign in ((a, 1), (b, -1)):
            zj = _screen_head(o, s)
            m.face(edge, [fr.p(s, 0.0, 0.0), fr.p(s, 0.0, -t), fr.p(s, zj, -t), fr.p(s, zj, 0.0)], conf,
                   (fr.t[0] * sign, fr.t[1] * sign, 0.0))
        if not o.get("open", True):   # a closed bay: a dark-painted panel set back in it
            dp = -min(0.3, t * 0.5)
            ring = [(a, 0.0), (b, 0.0)] + [(a + (b - a) * (12 - i) / 12, _screen_head(o, a + (b - a) * (12 - i) / 12))
                                         for i in range(13)]
            m.face(o.get("fill", "door"), [fr.p(s, z, dp) for s, z in ring], conf, fr.out)
            for wn in o.get("windows") or []:   # its window: glass in a white frame
                ws, ww, wz, wh = wn["s"], wn["w"], wn["z"], wn["h"]
                fr.fbox(m, "wood_white", ws - ww / 2 - 0.08, ws + ww / 2 + 0.08, wz - 0.08, wz + wh + 0.08, dp, dp + 0.04, conf)
                m.quad("glass", fr.p(ws - ww / 2, wz, dp + 0.05), fr.p(ws + ww / 2, wz, dp + 0.05),
                       fr.p(ws + ww / 2, wz + wh, dp + 0.05), fr.p(ws - ww / 2, wz + wh, dp + 0.05), conf, fr.out)
    for imp in sc.get("imposts") or []:   # the moulded caps at the arch's springing
        fr.fbox(m, edge, imp["s0"], imp["s1"], imp["z0"], imp["z1"], -t - imp.get("out", 0.15), imp.get("out", 0.15), conf)


def flag(m, f, conf, sheet=None):
    """A flag flying from a pole's head, `flag` [w, h], out along `toward` (a unit (x, y));
    painted from the sheet's `board` when it names one, else plain `material`."""
    x, y, z = f["at"]
    zt = z + f["h"]
    fw, fh = f["flag"]
    dx, dy = f.get("toward", (1.0, 0.0))
    pts = [(x, y, zt - 0.1), (x + dx * fw, y + dy * fw, zt - 0.25), (x + dx * fw, y + dy * fw, zt - 0.25 - fh * 0.9),
           (x, y, zt - 0.1 - fh)]
    if f.get("board") and sheet:
        u0, v0, u1, v1 = sheet_layout(sheet)["boards"][f["board"]]
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        m.face_uv("lettered", pts, uvs, conf, (-dy, dx, 0.0))
        m.face_uv("lettered", pts, uvs, conf, (dy, -dx, 0.0))
        return
    m.face(f.get("material", "flag"), pts, conf, (-dy, dx, 0.0))
    m.face(f.get("material", "flag"), pts, conf, (dy, -dx, 0.0))


# --------------------------------------------------------------------------- street detail (T-3949)
# The second detail pass against more pictures of each landmark: what the side-by-sides showed
# the masses lacked — iron balconies on their consoles, sign boards and fascias laid on a
# face, gas lamps at the doors, dentil courses under the cornices, chimney caps. Each is
# opt-in from the record (`balconies`, `face_boxes`, `lamps`, a cornice's `dentils`, a
# chimney's `cap`), so a record that names none builds the bytes it built before.


def _console(m, fr, s, ztop, drop, out, w, mat, conf):
    """A bracket under a projecting floor: a wedge `w` thick at s, its top `out` deep at
    ztop, tapering to the wall `drop` below."""
    for e in (s - w / 2, s + w / 2):
        m.face(mat, [fr.p(e, ztop, 0.0), fr.p(e, ztop, out), fr.p(e, ztop - drop, 0.0)], conf,
               (fr.t[0] * (e - s), fr.t[1] * (e - s), 0.0))
    a, b = s - w / 2, s + w / 2
    slope = _unit((fr.n[0] * drop, fr.n[1] * drop, -out))
    m.quad(mat, fr.p(a, ztop, out), fr.p(b, ztop, out), fr.p(b, ztop - drop, 0.0), fr.p(a, ztop - drop, 0.0), conf, slope)


def balcony(m, blocks, b, conf):
    """An iron balcony on a block's face (the hotels' and the Court House's galleries): a
    floor `depth` deep from s0 to s1 (or one `w` wide at each of `at`) at z, carried on
    consoles, with an open railing round its front and ends."""
    blk = blocks[b["block"]]
    fr, L = face_frame(blk["box"], b["face"])
    runs = [(s - b.get("w", 1.6) / 2, s + b.get("w", 1.6) / 2) for s in b["at"]] if "at" in b else [(b["s0"], b["s1"])]
    dep, z, h = b.get("depth", 0.9), b["z"], b.get("h", 0.95)
    floor = b.get("floor", "iron")
    kind = b.get("kind", "iron")
    for s0, s1 in runs:
        fr.fbox(m, floor, s0, s1, z - 0.1, z, 0.0, dep, conf)
        n = max(1, round((s1 - s0) / b.get("bracket_every", 1.4)))
        for k in range(n + 1):
            _console(m, fr, s0 + 0.12 + (s1 - s0 - 0.24) * k / n, z - 0.1, min(0.6, dep * 0.7), dep * 0.85, 0.07,
                     b.get("consoles", floor), conf)
        railing(m, fr, s0, s1, z, h, conf, kind, d=dep)
        if b.get("ends", True):
            inset = 0.03 if kind == "iron" else 0.3
            railing(m, fr, 0.0, dep - 0.03, z, h, conf, kind, d=s0 + inset, along="d")
            railing(m, fr, 0.0, dep - 0.03, z, h, conf, kind, d=s1, along="d")


def face_box(m, blocks, f, conf):
    """A box laid on a block's face: s0-s1 along it, z0-z1 up, d0-d1 out from the wall — a
    sign board or shop fascia, an iron column of a shop front, a stone sill course, a
    skylight's curb on a roof. Repeated at each of `at` (its centre, `w` wide) when given."""
    blk = blocks[f["block"]]
    fr, L = face_frame(blk["box"], f["face"])
    runs = [(s - f["w"] / 2, s + f["w"] / 2) for s in f["at"]] if "at" in f else [(f["s0"], f["s1"])]
    for s0, s1 in runs:
        fr.fbox(m, f.get("material", "wood_trim"), s0, s1, f["z0"], f["z1"], f.get("d0", 0.0), f.get("d1", 0.1), conf,
                skip=tuple(f.get("skip", ())))


def _tapered_lamp(m, la, conf):
    """T-4473. The fluted cast pedestal, narrowing panes and finial in Carbutt No. 195."""
    x, y = la["at"]
    z = la.get("z0", 0.0)
    h, ph, q = z + la["h"], la["pedestal_h"], la["lantern"]
    n = 8 if _LIGHT else 12

    def ring(r, count=n, groove=0.0):
        return [(x + (r - groove * (i % 2)) * math.cos(math.tau * i / count),
                 y + (r - groove * (i % 2)) * math.sin(math.tau * i / count)) for i in range(count)]

    # Flutes interrupt the highlights on the shaft. Keep the collars smooth.
    m.prism("iron", ring(0.116, 2 * n, 0.016), z + 0.28, z + ph - 0.18, conf, top=False)
    with m.round_about(x, y):
        for r, lo, hi in ((0.165, 0, 0.08), (0.14, 0.08, 0.28), (0.15, 0.28, 0.34),
                          (0.137, ph - 0.2, ph - 0.13), (0.108, ph - 0.13, ph),
                          (la["post_r"], ph, h - z - 0.9)):
            m.prism("iron", ring(r), z + lo, z + hi, conf)
        for r, lo, hi in ((0.072, -1.03, -0.96), (0.091, -0.95, -0.92),
                          (0.078, -0.92, -0.84), (0.096, -0.86, -0.82)):
            m.prism("iron", ring(r), h + lo, h + hi, conf, bottom=True)

    def square(w, a, cx=x, cy=y):
        return [(cx - w, cy - w, a), (cx + w, cy - w, a), (cx + w, cy + w, a), (cx - w, cy + w, a)]

    low = square(q * 0.38, h - 0.83)
    high = square(q * 0.88, h - 0.46)
    m.box("glass", low + high, conf, skip=("top", "bottom"))
    for a, b in zip(low, high):
        m.box("iron", square(0.013, a[2], *a[:2]) + square(0.013, b[2], *b[:2]), conf)
    m.box("iron", square(q, h - 0.48) + square(q, h - 0.44), conf)
    m.box("tin_dark", square(q, h - 0.44) + square(q * 0.27, h - 0.2), conf)
    with m.round_about(x, y):
        for r, lo, hi in ((0.07, -0.2, -0.13), (0.092, -0.13, -0.10),
                          (0.018, -0.10, 0.01), (0.035, -0.02, 0.055)):
            m.prism("iron", ring(r), h + lo, h + hi, conf, bottom=True)


def lamp(m, la, conf):
    """A gas lamp on an iron post (the pairs at the Court House's and the Chamber's doors):
    a fluted base, the post, a cross-bar and a four-paned lantern under a sheet-iron cap."""
    if la.get("tapered"):
        return _tapered_lamp(m, la, conf)
    x, y = la["at"]
    z0, h = la.get("z0", 0.0), la.get("h", 3.4)

    # the base, pedestal and post: twelve-sided (eight on the phone's twin) and shaded round
    # about the post, where they stood six- and eight-sided and flat (the 1871 smoothing sweep)
    sides = 8 if _LIGHT else 12

    def ring(r, n=sides):
        return [(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    ph = la.get("pedestal_h")   # T-3944: a tall fluted pedestal (the North-Western's lamp, No. 195)
    with m.round_about(x, y):
        if ph:
            m.prism("iron", ring(0.16), z0, z0 + 0.25, conf)
            m.prism("iron", ring(0.12), z0 + 0.25, z0 + ph - 0.15, conf, top=False)
            m.prism("iron", ring(0.09), z0 + ph - 0.15, z0 + ph, conf)
        else:
            m.prism("iron", ring(0.13), z0, z0 + 0.6, conf)
        m.prism("iron", ring(la.get("post_r", 0.055)), z0 + (ph or 0.6), z0 + h - 0.55, conf, top=False)
    bar = la.get("bar", 0.28)
    m.prism("iron", [(x - bar, y - 0.025), (x + bar, y - 0.025), (x + bar, y + 0.025), (x - bar, y + 0.025)],
            z0 + h - 0.7, z0 + h - 0.65, conf, bottom=True)
    q = la.get("lantern", 0.17)
    sq = [(x - q, y - q), (x + q, y - q), (x + q, y + q), (x - q, y + q)]
    m.prism("glass", [(x - q * 0.7, y - q * 0.7), (x + q * 0.7, y - q * 0.7), (x + q * 0.7, y + q * 0.7), (x - q * 0.7, y + q * 0.7)],
            z0 + h - 0.55, z0 + h - 0.08, conf, top=False)
    m.prism("iron", sq, z0 + h - 0.08, z0 + h, conf, bottom=True)
    apex = (x, y, z0 + h + 0.22)
    for i in range(4):
        a, b = sq[i], sq[(i + 1) % 4]
        m.face("iron", [(*a, z0 + h), (*b, z0 + h), apex], conf, ((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y, 0.3))


def dentils(m, mat, box, sides, z, spacing, conf, size=0.14):
    """A dentil course: small blocks `spacing` apart under a cornice's lowest fascia."""
    for side in sides:
        fr, L = face_frame(box, side)
        n = max(2, int(L / (spacing * (2 if _LIGHT else 1))))
        for i in range(n):
            s = (L * (i + 0.5)) / n
            # front and underside only: the ends are 0.12 m and seen edge-on from the street,
            # so each dentil costs two quads (a long cornice carries hundreds of them)
            fr.fbox(m, mat, s - size * 0.4, s + size * 0.4, z - 1.02, z - 1.02 + size, 0.0, 0.12, conf, skip=("top", 1, 2, 3))


def chimney_cap(m, ch, conf):
    """A chimney's corbelled cap: a band 0.1 m wider each way round its top."""
    x, y = ch["at"]
    w, d = ch.get("w", 1.0) / 2 + 0.1, ch.get("d", 0.6) / 2 + 0.1
    zt = ch["z0"] + ch["h"]
    m.prism(ch.get("cap_material", ch.get("material", "brick_wall")), [(x - w, y - d), (x + w, y - d), (x + w, y + d), (x - w, y + d)],
            zt - 0.25, zt, conf, bottom=True)


def finial(m, f, conf):
    """A roof finial (T-3949): a square pedestal, an octagonal urn and an iron spike with a ball.
    `at` [x, y, z]; `h` the whole height; `w` the pedestal's width."""
    x, y, z = f["at"]
    h, w = f.get("h", 2.4), f.get("w", 0.7)
    mat = f.get("material", "stone_trim")
    m.prism(mat, [(x - w / 2, y - w / 2), (x + w / 2, y - w / 2), (x + w / 2, y + w / 2), (x - w / 2, y + w / 2)],
            z, z + h * 0.3, conf)
    oct_ = lambda r: [(x + r * math.cos(2 * math.pi * k / 8 + math.pi / 8), y + r * math.sin(2 * math.pi * k / 8 + math.pi / 8)) for k in range(8)]
    m.prism(mat, oct_(w * 0.3), z + h * 0.3, z + h * 0.38, conf)
    m.prism(mat, oct_(w * 0.45), z + h * 0.38, z + h * 0.58, conf, bottom=True)
    with m.round_about(x, y):   # the iron spike and its ball shade round (the 1871 smoothing sweep)
        m.prism("iron", oct_(0.05), z + h * 0.58, z + h, conf)
        m.prism("iron", oct_(0.13), z + h * 0.8, z + h * 0.88, conf, bottom=True)


def aedicule(m, g, conf):
    """A pedimented crest over a cut corner (T-3949, the Tribune's): on the ground line `line`
    (seen from the side where its first point is to the left), `over` beyond each end, a
    pierced stone parapet `parapet` high from z, an entablature, a pediment `h` high and
    `depth` deep, and a finial on its apex."""
    fr, L = line_frame(*g["line"])
    ov, z, ph = g.get("over", 0.4), g["z"], g.get("parapet", 1.2)
    h, th = g.get("h", 1.5), g.get("depth", 1.2)
    s0, s1 = -ov, L + ov
    railing(m, fr, s0, s1, z, ph, conf, kind="stone", d=0.15)
    ze = z + ph
    fr.fbox(m, "stone_trim", s0 - 0.15, s1 + 0.15, ze, ze + 0.45, -th, 0.3, conf)
    zp = ze + 0.45
    sm = (s0 + s1) / 2
    for d, out in ((0.25, 1.0), (-th, -1.0)):
        m.face("stone_trim", [fr.p(s0 - 0.1, zp, d), fr.p(s1 + 0.1, zp, d), fr.p(sm, zp + h, d)], conf,
               (fr.n[0] * out, fr.n[1] * out, 0.0))
    half = (s1 - s0) / 2 + 0.1
    for a, sgn in ((s0 - 0.1, -1.0), (s1 + 0.1, 1.0)):
        m.quad("stone_trim", fr.p(a, zp, 0.25), fr.p(sm, zp + h, 0.25), fr.p(sm, zp + h, -th), fr.p(a, zp, -th), conf,
               (fr.t[0] * sgn * h, fr.t[1] * sgn * h, half))
    if g.get("finial"):
        p = fr.p(sm, zp + h - 0.1, (0.25 - th) / 2)
        finial(m, {"at": [p[0], p[1], p[2]], "h": g["finial"], "w": 0.5}, conf)


def _tracery_band(m, fr, inner, outer, base, front, conf, trim="stone_trim"):
    """A closed moulding on a face. Keep its outline on Light, omit the returns."""
    for i in range(len(inner)):
        a, b = inner[i - 1], inner[i]
        c, d = outer[i], outer[i - 1]
        m.quad(trim, fr.p(*a, front), fr.p(*b, front), fr.p(*c, front), fr.p(*d, front), conf, fr.out)
        if not _LIGHT:
            for p, q, r in ((a, b, d), (c, d, b)):
                hint = _add(_mul((*fr.t, 0), p[0] - r[0]), (0, 0, p[1] - r[1]))
                m.quad(trim, fr.p(*p, base), fr.p(*q, base), fr.p(*q, front), fr.p(*p, front), conf, hint)


def _window_tracery(m, fr, o, spring, depth, conf, trim):
    """T-4473. Arched lights sharing a reveal, with roundels over their heads."""
    spec = o["tracery"]
    s, w, z = o["s"], o["w"], o["zs"]
    n = spec["lights"]
    r = spec["radius"]
    cz = spring + spec["above_spring"]
    base = -depth + 0.025
    pitch = w / n
    band = 0.1 * pitch
    # Stone jambs of adjacent lights meet to form one mullion.
    for i in range(n):
        cx = s + (i - (n - 1) / 2) * pitch
        # Raise each arch to meet the nearest roundel. The middle of
        # the three lights rises higher between its neighbours' two heads.
        dx = min(abs(cx - s - offset) for offset in spec["roundels"])
        top = cz - math.sqrt((r + pitch / 2) ** 2 - dx ** 2) + 0.025

        def outline(rad, bottom):
            return [(cx - rad, bottom), (cx + rad, bottom)] + _circ(cx, top, rad, 0, math.pi, 8)

        _tracery_band(m, fr, outline(pitch / 2 - band, z + band),
                      outline(pitch / 2, z), base, -0.04, conf, trim)
    for offset in spec["roundels"]:
        inner = _circ(s + offset, cz, r * 0.78, 0, math.tau, 16)[:-1]
        outer = _circ(s + offset, cz, r, 0, math.tau, 16)[:-1]
        _tracery_band(m, fr, inner, outer, base, -0.025, conf, trim)
    if spec.get("medallion"):
        radius = spec["medallion"]
        ring = _circ(s, spring + w / 2 - radius - 0.05, radius, 0, math.tau, 16)[:-1]
        m.face(trim, [fr.p(*p, -0.02) for p in ring], conf, fr.out)


def gable_light(m, blocks, spec, conf):
    """T-4472. A traceried light can cross the wall head into the gable. Like the
    dormer glazing, set its backing against the stone and build the frame out."""
    fr, _ = face_frame(blocks[spec["block"]]["box"], spec["face"])
    s, z = spec["centre"]
    w, h = spec["w"], spec["h"]
    if spec["kind"] == "circle":
        n = 16 if _LIGHT else 32
        ring = _circ(s, z, w / 2, 0, math.tau, n)[:-1]
        outer = _circ(s, z, w / 2 + 0.18, 0, math.tau, n)[:-1]
        _tracery_band(m, fr, ring, outer, 0, 0.19, conf)
        for mat, depth in (("backing", 0.02), ("glass", 0.04)):
            m.face(mat, [fr.p(x, y, depth) for x, y in ring], conf, fr.out)
        return
    star = spec["kind"] == "star"
    if star:
        points = spec.get("points", 5)
        ring = []
        for i in range(2 * points):
            r = 0.33 if i % 2 else 0.5
            a = i * math.pi / points
            ring.append((s + w * r * math.sin(a), z + h * r * math.cos(a)))
    else:
        # A pointed head above an apron tapering down to the centre.
        a, b = s - w / 2, s + w / 2
        ring = [(s, z - h / 2), (a, z - 0.30 * h)]
        ring += _arc({"kind": "pointed"}, a, b, z + h / 2 - w * math.sqrt(3) / 2)
        ring += [(b, z - 0.30 * h)]
    outer = [(x + (x - s) * 0.40 / w, y + (y - z) * 0.40 / h) for x, y in ring]
    _tracery_band(m, fr, ring, outer, 0, 0.24, conf)
    # A star is concave, so triangulate from its centre.
    for i, p in enumerate(ring):
        for mat, depth in (("backing", 0.02), ("glass", 0.04)):
            m.face(mat, [fr.p(s, z, depth), fr.p(*p, depth), fr.p(*ring[i - 1], depth)], conf, fr.out)
    if star:
        return

    def circle(x, y, radius, band, depth):
        n = 12 if _LIGHT else 24
        inner = _circ(x, y, radius - band, 0, math.tau, n)[:-1]
        outer = _circ(x, y, radius, 0, math.tau, n)[:-1]
        _tracery_band(m, fr, inner, outer, 0.045, depth, conf)

    # Three touching roundels, each divided by four interlocking circles.
    r = 0.236 * w
    for x, y in ((s - r, z - 0.7 * r), (s + r, z - 0.7 * r), (s, z + 1.03 * r)):
        circle(x, y, r, 0.078 * r, 0.20)
        for i in range(4):
            angle = math.pi / 4 + i * math.pi / 2
            circle(x + 0.45 * r * math.cos(angle), y + 0.45 * r * math.sin(angle),
                   0.50 * r, 0.052 * r, 0.14 + 0.012 * (i % 2))


def medallion(m, md, conf):
    """A round carved panel on a wall (T-3949): `at` [x, y] on the wall line, `normal` its
    outward unit vector, centre height z, radius r; a raised ring round a sunk face."""
    x, y = md["at"]
    nx, ny = md["normal"]
    tx, ty = -ny, nx
    z, r = md["z"], md.get("r", 0.8)

    # thirty-two sides and its rim shaded round, where it stood sixteen-sided and flat (the 1871
    # smoothing sweep, round 2); the phone's twin keeps sixteen sides
    n = 16 if _LIGHT else 32
    fr = Frame((x, y), (tx, ty), (nx, ny))

    def ring(rr, d):
        return [fr.p(rr * math.cos(2 * math.pi * k / n), z + rr * math.sin(2 * math.pi * k / n), d) for k in range(n)]
    outer = ring(r, 0.14)
    m.face(md.get("material", "stone_trim"), outer, conf, (nx, ny, 0.0))
    m.face(md.get("face_material", "wood_trim"), ring(r * 0.72, 0.16), conf, (nx, ny, 0.0))
    rim = [(r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n + 1)]
    curved_band(m, md.get("material", "stone_trim"), fr, rim, (0.0, z), 0.0, 0.14, conf, -1.0)


# --- T-4147: grave markers ---------------------------------------------------------------
# The old City Cemetery's stones were boxes. A block with a `marker` is built here instead of as
# a block: the shapes of the stones Americans set over graves before the Civil War, as the
# National Park Service's Preservation Brief 48 sorts them (pp. 2-3): the single-element upright
# tablet set in the ground, its head cut round, segmental, shouldered or pointed; the obelisk on
# its stacked bases; and the two engineered markers over a grave, the box tomb and the table
# tomb, a ledger on legs. Which stone is which, its size, its lean and its stone are reconstructed
# (L-old-city-cemetery-markers-4147); Colbert and Chamberlin attest only "old headstones scattered
# about" (pp. 265-266).

MARKER_KINDS = ("tablet", "obelisk", "box_tomb", "table_tomb", "cross")
#: T-4194: a cross's three forms: a painted wooden cross, a chiseled marble cross on its stepped
#: base, and a cross on a lettered pedestal (Pinkerton's "great cenotaph or monument")
CROSS_STYLES = ("wood", "stone", "monument")
CROSS_PAINT = {"black": "paint_black", "white": "wood_white", "blue": "paint_blue", "red": "paint_red",
               "bare": "boards"}
MARKER_TOPS = ("round", "segmental", "shouldered", "pointed", "flat")
MARKER_STONE = {"limestone_pale": "marble_stone", "marble": "marble_stone", "lockport_marble": "marble_stone",
                "limestone": "marble_old", "lockport_weathered": "stone_weathered",
                "boards": "boards"}   # the pine head-boards (Colbert and Chamberlin, p. 267)


def _r9(x):
    """A transcendental's result held to 1e-9 m, so the bytes agree on every platform's libm."""
    return round(x, 9) + 0.0


def _circ(cs, cz, r, a0, a1, n):
    return [(_r9(cs + r * math.cos(a0 + (a1 - a0) * k / n)), _r9(cz + r * math.sin(a0 + (a1 - a0) * k / n)))
            for k in range(n + 1)]


def _seg(w, hs, rise, n=6):
    """A segmental (or, at rise = w/2, round) head from (w/2, hs) over to (-w/2, hs)."""
    R = (rise * rise + w * w / 4) / (2 * rise)
    a = _r9(math.asin(min(1.0, (w / 2) / R)))
    return _circ(0.0, hs + rise - R, R, math.pi / 2 - a, math.pi / 2 + a, n)


def marker_profile(top, w, h, z0):
    """A tablet's outline in (s, z), as convex pieces (a shouldered head is three)."""
    if top == "flat":
        return [[(-w / 2, z0), (w / 2, z0), (w / 2, h), (-w / 2, h)]]
    if top in ("round", "segmental"):
        rise = min(w / 2, h * 0.35) if top == "round" else w * 0.13
        hs = h - rise
        return [[(-w / 2, z0), (w / 2, z0)] + _seg(w, hs, rise, 8 if top == "round" else 5)]
    if top == "pointed":
        rise = min(w * 0.62, h * 0.4); hs = h - rise
        a = (rise * rise - w * w / 4) / w   # each side's centre, `a` beyond the middle
        R = w / 2 + a
        right = _circ(-a, hs, R, 0.0, _r9(math.atan2(rise, a)), 4)
        left = [(-x, z) for x, z in reversed(right[:-1])]
        return [[(-w / 2, z0), (w / 2, z0)] + right + left]
    # shouldered: the body, a segmental lobe in the middle, a quarter-round shoulder each side
    lobe = w * 0.62; rise = min(w * 0.2, h * 0.18); hs = h - rise
    sh = (w - lobe) / 2
    body = [(-w / 2, z0), (w / 2, z0), (w / 2, hs), (-w / 2, hs)]
    mid = [(-lobe / 2, hs), (lobe / 2, hs)] + _seg(lobe, hs, rise, 5)[1:-1]
    right = [(lobe / 2, hs), (w / 2, hs)] + _circ(lobe / 2, hs, sh, 0.0, math.pi / 2, 3)[1:]
    left = [(-x, z) for x, z in reversed(right)]
    return [body, mid, right, left]


class _MFrame:
    """A marker's frame: s along its face, t out of its lettered face, z up, about (cx, cy);
    `lean` degrees tips it forward (+) or back about its foot."""

    def __init__(self, cx, cy, es, et, lean=0.0):
        self.cx, self.cy, self.es, self.et = cx, cy, es, et
        self.c, self.sn = _r9(math.cos(math.radians(lean))), _r9(math.sin(math.radians(lean)))

    def p(self, s, t, z):
        t2 = t * self.c + z * self.sn
        z2 = -t * self.sn + z * self.c
        return (self.cx + s * self.es[0] + t2 * self.et[0], self.cy + s * self.es[1] + t2 * self.et[1], z2)


def _solid(m, mat, fr, ring, t0, t1, conf, skip_back=False):
    """A convex outline in (s, z) cut through from t0 to t1: a slab of stone."""
    front = [fr.p(s, t1, z) for s, z in ring]
    back = [fr.p(s, t0, z) for s, z in ring]
    ms = _seqsum(q[0] for q in ring) / len(ring); mz = _seqsum(q[1] for q in ring) / len(ring)
    cen = fr.p(ms, (t0 + t1) / 2, mz)
    m.face(mat, front, conf, _sub(front[0], cen) if len(front) else None)
    if not skip_back:
        m.face(mat, list(reversed(back)), conf, _sub(back[0], cen))
    for i in range(len(ring)):
        j = (i + 1) % len(ring)
        q = [back[i], back[j], front[j], front[i]]
        mid = _mul(_add(_add(q[0], q[1]), _add(q[2], q[3])), 0.25)
        m.face(mat, q, conf, _sub(mid, cen))


def _hbox(m, mat, fr, s0, s1, t0, t1, z0, z1, conf):
    _solid(m, mat, fr, [(s0, z0), (s1, z0), (s1, z1), (s0, z1)], t0, t1, conf)


def _lettering(m, fr, t, s_half, z_top, z_bot, conf, seed):
    """Lines of cut lettering on a face at t: a name in larger letters, then the dates and a
    verse, each a dark band where the cut letters' shadow reads at a few paces."""
    z = z_top; k = 0
    while z - 0.02 > z_bot and k < 6:
        big = k == 0
        hh = 0.032 if big else 0.018
        ww = s_half * (0.78 if big else (0.62, 0.7, 0.48, 0.56, 0.4)[(k + seed) % 5])
        m.face("incised", [fr.p(-ww, t, z - hh), fr.p(ww, t, z - hh), fr.p(ww, t, z), fr.p(-ww, t, z)], conf,
               _sub(fr.p(0, t + 1, 0), fr.p(0, t, 0)))
        z -= hh + (0.05 if big else 0.035); k += 1


def _grime(m, fr, ring_w, t, h, conf):
    """The soil splashed up a stone's foot and the damp's green over it."""
    if _LIGHT:
        return
    m.face("grime", [fr.p(-ring_w, t, -0.02), fr.p(ring_w, t, -0.02), fr.p(ring_w, t, h), fr.p(-ring_w, t, h)], conf,
           _sub(fr.p(0, t + 1, 0), fr.p(0, t, 0)))


def _cross_rings(cw, ch, z0, z1, za, span, ends):
    """A Latin cross in (s, z) as convex pieces: the upright from z0 to z1, the arm `ch` deep
    centred at za and `span` across. `ends` "pointed" cuts the head and the arms' ends to a
    point (a carpenter's cross), "plain" leaves them square."""
    w = cw / 2
    a = span / 2
    if ends == "pointed":
        tip = min(cw * 0.7, ch * 0.7)
        up = [(-w, z0), (w, z0), (w, z1 - tip), (0.0, z1), (-w, z1 - tip)]
        right = [(w, za - ch / 2), (a - tip, za - ch / 2), (a, za), (a - tip, za + ch / 2), (w, za + ch / 2)]
    else:
        up = [(-w, z0), (w, z0), (w, z1), (-w, z1)]
        right = [(w, za - ch / 2), (a, za - ch / 2), (a, za + ch / 2), (w, za + ch / 2)]
    left = [(-s, z) for s, z in reversed(right)]
    return [up, right, left]


def grave_cross(m: Mesh, fr, mk, wide, deep, h, stone, conf, seed):
    """T-4194: a grave's cross (Pinkerton 1878, p. 75: "the cross, in every manner of design,
    somber with black paint or bright with fanciful colors, or still white in chiseled marble").
    `style` wood: a painted wooden cross, square battens set in the ground; stone: a marble Latin
    cross on a stepped base lettered on its front; monument: a cross on a pedestal of stacked
    bases and a lettered die. Its size, design, paint and lean are reconstructed."""
    style = mk.get("style", "wood")
    ends = mk.get("ends", "plain")
    if style == "wood":
        mat = CROSS_PAINT[mk.get("paint", "black")]
        th = mk.get("thick", 0.055)
        cw = min(0.085, wide * 0.18)
        span = min(wide, h * 0.56)
        for ring in _cross_rings(cw, cw * 0.9, -0.12, h, h - max(0.2, h * 0.27), span, ends):
            _solid(m, mat, fr, ring, -th / 2, th / 2, conf)
        return
    if style == "stone":
        z = -0.05
        for wd, dp, hh, mat in ((wide, deep, 0.2, "stone_weathered"), (wide * 0.72, deep * 0.72, 0.16, stone)):
            _hbox(m, mat, fr, -wd / 2, wd / 2, -dp / 2, dp / 2, z, z + hh, conf)
            z += hh
        _lettering(m, fr, deep * 0.36 + 0.003, wide * 0.3, z - 0.035, z - 0.15, conf, seed)
        th = min(0.1, deep * 0.4)
        cw = min(0.13, wide * 0.24)
        tall = h - z
        for ring in _cross_rings(cw, cw * 0.95, z, h, h - tall * 0.3, min(wide * 0.9, tall * 0.58), ends):
            _solid(m, stone, fr, ring, -th / 2, th / 2, conf)
        _grime(m, fr, wide / 2 + 0.001, deep / 2 + 0.002, 0.14, conf)
        return
    # monument: stacked bases, the die with its inscription, a cap course, the cross over all
    base = min(wide, deep)
    z = -0.05
    for wd, hh, mat in ((base, 0.24, "stone_weathered"), (base * 0.8, 0.18, stone), (base * 0.6, 0.62, stone),
                        (base * 0.7, 0.08, stone), (base * 0.44, 0.14, stone)):
        _hbox(m, mat, fr, -wd / 2, wd / 2, -wd / 2, wd / 2, z, z + hh, conf)
        if hh == 0.62:
            _lettering(m, fr, wd / 2 + 0.003, wd / 2 - 0.05, z + hh - 0.08, z + 0.1, conf, seed)
        z += hh
    th = base * 0.2
    cw = base * 0.22
    tall = max(0.6, h - z)
    for ring in _cross_rings(cw, cw, z, z + tall, z + tall * 0.7, tall * 0.58, ends):
        _solid(m, stone, fr, ring, -th / 2, th / 2, conf)
    _grime(m, fr, base / 2 + 0.002, base / 2 + 0.002, 0.12, conf)


def marker(m: Mesh, b, conf):
    """One grave marker (T-4147), from its block's box and its `marker`."""
    mk = b["marker"]
    x0, y0, x1, y1 = b["box"]
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    front = mk.get("front", "W")
    et = {"E": (1, 0), "W": (-1, 0), "N": (0, 1), "S": (0, -1)}[front]
    es = (-et[1], et[0])
    fr = _MFrame(cx, cy, es, et, mk.get("lean", 0.0))
    wide = abs(x1 - x0) if et[0] == 0 else abs(y1 - y0)
    deep = abs(y1 - y0) if et[0] == 0 else abs(x1 - x0)
    h = _seqsum(b["storeys"])
    stone = MARKER_STONE.get(b.get("wall", "limestone"), "marble_old")
    kind = mk["kind"]
    seed = int(mk.get("seed", 0))
    if kind == "tablet":
        th = mk.get("thick", 0.08)
        top = mk.get("top", "round")
        for ring in marker_profile(top, wide, h, -0.12):
            _solid(m, stone, fr, ring, -th / 2, th / 2, conf)
        if mk.get("lettered", True):
            hs = h - (wide * 0.5 if top in ("round", "pointed") else wide * 0.2)
            _lettering(m, fr, th / 2 + 0.003, wide / 2 - 0.04, hs - 0.04, 0.22, conf, seed)
            if not _LIGHT and top in ("round", "segmental", "pointed"):   # a cut line following the head
                ring = marker_profile(top, wide - 0.07, h - 0.035, hs - 0.2)[0][2:]
                for (sa, za), (sb, zb) in zip(ring, ring[1:]):
                    nx, nz = zb - za, -(sb - sa); L = math.sqrt(nx * nx + nz * nz) or 1; nx, nz = 0.008 * nx / L, 0.008 * nz / L
                    m.face("incised", [fr.p(sa - nx, th / 2 + 0.003, za - nz), fr.p(sb - nx, th / 2 + 0.003, zb - nz),
                                       fr.p(sb + nx, th / 2 + 0.003, zb + nz), fr.p(sa + nx, th / 2 + 0.003, za + nz)],
                           conf, _sub(fr.p(0, 1, 0), fr.p(0, 0, 0)))
        _grime(m, fr, wide / 2 + 0.001, th / 2 + 0.002, mk.get("grime", 0.1), conf)
        _grime(m, fr, wide / 2 + 0.001, -th / 2 - 0.002, mk.get("grime", 0.1), conf)
        return
    if kind == "cross":
        grave_cross(m, fr, mk, wide, deep, h, stone, conf, seed)
        return
    if kind == "obelisk":
        # stacked bases, the die with its inscription, a cap course, the tapering shaft and its point
        base = min(wide, deep)
        z = -0.05
        for wd, hh, mat in ((base, 0.25, "stone_weathered"), (base * 0.8, 0.18, stone), (base * 0.62, 0.55, stone),
                            (base * 0.7, 0.07, stone)):
            _hbox(m, mat, fr, -wd / 2, wd / 2, -wd / 2, wd / 2, z, z + hh, conf)
            if hh == 0.55:
                _lettering(m, fr, wd / 2 + 0.003, wd / 2 - 0.05, z + hh - 0.08, z + 0.1, conf, seed)
            z += hh
        sh0, sh1 = base * 0.42, base * 0.27
        tall = max(0.8, h - z - 0.15)
        ring = lambda r, zz: [fr.p(-r, -r, zz), fr.p(r, -r, zz), fr.p(r, r, zz), fr.p(-r, r, zz)]
        m.box(stone, ring(sh0 / 2, z) + ring(sh1 / 2, z + tall), conf, skip=("bottom",))
        apex = fr.p(0, 0, z + tall + 0.15)
        top = ring(sh1 / 2, z + tall)
        cen = fr.p(0, 0, z + tall)
        for i in range(4):
            tri = [top[i], top[(i + 1) % 4], apex]
            mid = _mul(_add(_add(tri[0], tri[1]), tri[2]), 1 / 3)
            m.face(stone, tri, conf, _sub(mid, cen))
        _grime(m, fr, base / 2 + 0.002, base / 2 + 0.002, 0.12, conf)
        return
    # the two tombs over a grave, its long side along s
    L, W = wide, deep
    if kind == "box_tomb":
        _hbox(m, "stone_weathered", fr, -L / 2, L / 2, -W / 2, W / 2, -0.05, 0.12, conf)   # the footing course
        _hbox(m, stone, fr, -L / 2 + 0.05, L / 2 - 0.05, -W / 2 + 0.05, W / 2 - 0.05, 0.12, h - 0.09, conf)
        for ss in (-1, 1):   # the corner pilasters
            for tt in (-1, 1):
                _hbox(m, stone, fr, ss * (L / 2 - 0.05) - 0.07, ss * (L / 2 - 0.05) + 0.07,
                      tt * (W / 2 - 0.05) - 0.07, tt * (W / 2 - 0.05) + 0.07, 0.12, h - 0.09, conf)
        _hbox(m, stone, fr, -L / 2 - 0.02, L / 2 + 0.02, -W / 2 - 0.02, W / 2 + 0.02, h - 0.09, h, conf)   # the lid
        _grime(m, fr, L / 2 - 0.05, W / 2 - 0.05 + 0.002, 0.28, conf)
        _grime(m, fr, L / 2 - 0.05, -(W / 2 - 0.05) - 0.002, 0.28, conf)
    else:   # table_tomb: a ledger on six legs
        for ss in (-1, 0, 1):
            for tt in (-1, 1):
                sc, tc = ss * (L / 2 - 0.14), tt * (W / 2 - 0.12)
                _hbox(m, stone, fr, sc - 0.07, sc + 0.07, tc - 0.07, tc + 0.07, -0.05, h - 0.09, conf)
        _hbox(m, stone, fr, -L / 2, L / 2, -W / 2, W / 2, h - 0.09, h, conf)
    # the ledger's (or lid's) inscription, read standing at the grave's side
    lid = _MFrame(cx, cy, es, (0.0, 0.0), 0.0)
    zt = h + 0.003
    zz = W / 2 - 0.12; k = 0
    while zz > -W / 2 + 0.15 and k < 6:
        hh = 0.04 if k == 0 else 0.022
        ww = (L / 2 - 0.2) * (0.8 if k == 0 else (0.6, 0.7, 0.5)[(k + seed) % 3])
        m.face("incised", [(cx + es[0] * -ww + et[0] * (zz - hh), cy + es[1] * -ww + et[1] * (zz - hh), zt),
                           (cx + es[0] * ww + et[0] * (zz - hh), cy + es[1] * ww + et[1] * (zz - hh), zt),
                           (cx + es[0] * ww + et[0] * zz, cy + es[1] * ww + et[1] * zz, zt),
                           (cx + es[0] * -ww + et[0] * zz, cy + es[1] * -ww + et[1] * zz, zt)], conf, (0, 0, 1))
        zz -= hh + 0.06; k += 1
    del lid


def lantern_sign(m, spec, conf):
    """The four-panel hanging lantern and its finial on Andreas vol. 2, p. 598."""
    x, y, z = spec["at"]
    w, h = spec["w"], spec["h"]

    def rim(scale, height):
        r = scale * w / 2
        return [(x + a * r, y + b * r, z + height * h) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]

    for a, b, bottom, top in ((0.24, 1, 0, 0.14), (1.07, 1.07, 0.14, 0.18),
                              (1.07, 1.07, 0.64, 0.68), (1, 0.42, 0.68, 0.77)):
        m.box("iron", rim(a, bottom) + rim(b, top), conf)
    base = rim(1, 0.18)
    for i, p in enumerate(base):
        fr, length = line_frame(p[:2], base[(i + 1) % 4][:2])
        fr.fbox(m, "iron", 0, length, z + h * 0.18, z + h * 0.64, -0.12, 0, conf)
        fr.fbox(m, "wood_white", 0.07, length - 0.07, z + h * 0.2, z + h * 0.62, 0, 0.02, conf)
        medallion(m, {"at": fr.p(length / 2, z, -0.09)[:2], "normal": fr.n, "z": z + h * 0.41,
                      "r": w * 0.31, "material": "iron", "face_material": "wood_trim"}, conf)
        # A double border stands in for the illegible round emblem.
        medallion(m, {"at": fr.p(length / 2, z, -0.05)[:2], "normal": fr.n, "z": z + h * 0.41,
                      "r": w * 0.16, "material": "wood_white", "face_material": "iron"}, conf)
        for f in (0.25, 0.57):
            fr.fbox(m, "iron", w * 0.24, w * 0.76, z + h * f - 0.032, z + h * f + 0.032, 0.02, 0.05, conf)
    finial(m, {"at": [x, y, z + h * 0.77], "h": h * 0.23, "w": w * 0.42, "material": "iron"}, conf)


def theatre_eagle(m, spec, conf):
    """McVicker's cornice eagle. Sweep the paired wings out to the primary
    feathers. The cast figure faces Madison Street, along local +y."""
    x, y, z = spec["at"]
    half, h = spec["span"] / 2, spec["h"]

    def section(s, height, w, thickness):
        return [(x + half * (s + a * w), y + h * b * thickness, z + h * height)
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]

    body = [(0, 0, 0.13, 0.13), (0, 0.23, 0.06, 0.09), (0, 0.44, 0.15, 0.16),
            (0, 0.64, 0.095, 0.11), (-0.065, 0.85, 0.085, 0.1)]
    for a, b in zip(body, body[1:]):
        m.box("iron", section(*a) + section(*b), conf)
    m.box("iron", section(-0.16, 0.72, 0.1, 0.04) + section(-0.09, 0.82, 0.04, 0.05), conf)
    for sign in (-1, 1):
        sections = [(0.08, 0.39, 0.6), (0.29, 0.48, 0.92), (0.48, 0.61, 1),
                    (0.7, 0.66, 0.94), (0.87, 0.70, 0.86), (1, 0.75, 0.78)]
        rings = [[(x + sign * half * s, y + d * h, z + t * h)
                  for d, t in ((-0.07, lo), (0.07, lo), (0.07, hi), (-0.07, hi))]
                 for s, lo, hi in sections]
        for a, b in zip(rings, rings[1:]):
            m.box("iron", a + b, conf)
        for s, lo, _ in sections[1:-1]:
            m.box("iron", section(sign * (s + 0.08), lo - 0.11, 0.012, 0.025)
                  + section(sign * s, lo + 0.06, 0.088, 0.052), conf)


def eagle(m, blocks, e, conf):
    """An eagle on a cornice plinth. Only its wing and body outlines read in
    the Booksellers' Row engraving (T-4473). Build them in relief on both twins."""
    fr, _ = face_frame(blocks[e["block"]]["box"], e["face"])
    s, z, w, h = e["s"], e["z"], e["w"], e["h"]
    x, y, _ = fr.p(s, z, e.get("d", 0.0))
    frame = _MFrame(x, y, fr.t, fr.n)
    _hbox(m, "stone_trim", frame, -w * .21, w * .21, -.25, .25, z, z + .2 * h, conf)

    def relief(outline, depth):
        ring = [(u * w, z + v * h) for u, v in outline]
        _solid(m, e.get("material", "iron"), frame, ring, -depth, depth, conf)

    relief([(-.12, .2), (.12, .2), (.07, .54), (-.07, .54)], .08)  # tail
    relief([(-.05, .34), (.05, .34), (.14, .65), (.06, .89), (-.08, .89), (-.14, .65)], .15)
    relief([(-.19, .86), (-.05, .81), (.06, .85), (.04, 1), (-.07, 1)], .10)
    for side in (-1, 1):
        relief([(side * u, v) for u, v in ((.06, .68), (.5, .52), (.36, .80),
                                           (.20, .91), (.06, .81))], .07)
        for i in range(3):
            a = .195 + .088 * i
            relief([(side * a, .71), (side * (a + .14), .34 + .046 * i),
                    (side * (a + .09), .66)], .055)


def street_detail(m, c, blocks, base_conf):
    """Everything T-3949 adds, read from the record's composition."""
    for sign in c.get("lantern_signs") or []:
        lantern_sign(m, sign, CONF.get(sign.get("confidence"), base_conf))
    for bird in c.get("theatre_eagles") or []:
        theatre_eagle(m, bird, CONF.get(bird.get("confidence"), base_conf))
    for f in c.get("finials") or []:
        finial(m, f, CONF.get(f.get("confidence"), base_conf))
    for e in c.get("eagles") or []:
        eagle(m, blocks, e, CONF.get(e.get("confidence"), base_conf))
    for g in c.get("aedicules") or []:
        aedicule(m, g, CONF.get(g.get("confidence"), base_conf))
    for light in c.get("gable_lights") or []:
        gable_light(m, blocks, light, CONF.get(light.get("confidence"), base_conf))
    for md in c.get("medallions") or []:
        medallion(m, md, CONF.get(md.get("confidence"), base_conf))
    for b in c.get("balconies") or []:
        balcony(m, blocks, b, CONF.get(b.get("confidence"), base_conf))
    for f in c.get("face_boxes") or []:
        face_box(m, blocks, f, CONF.get(f.get("confidence"), base_conf))
    for la in c.get("lamps") or []:
        lamp(m, la, CONF.get(la.get("confidence"), base_conf))
    for ch in c.get("chimneys") or []:
        if ch.get("cap"):
            chimney_cap(m, ch, CONF.get(ch.get("confidence"), base_conf))
    for b in blocks:
        ct = b.get("corbel_table")
        if ct:   # a Gothic parapet's corbel table: small corbels along the wall head
            faces = b.get("faces") or {}
            sides = [k for k in ("S", "E", "N", "W") if faces.get(k, "blank") not in ("none",)]
            zt = ct.get("z", storey_z(b)[-1])
            for side in ct.get("sides", sides):
                fr, L = face_frame(b["box"], side)
                n = max(2, int(L / ct.get("every", 0.7)))
                for i in range(n):
                    s = L * (i + 0.5) / n
                    _console(m, fr, s, zt, ct.get("h", 0.45), ct.get("proj", 0.28), ct.get("w", 0.24),
                             WALL_MAT[b.get("wall", "limestone")], CONF.get(b.get("confidence"), base_conf))
        cor = b.get("cornice") or {}
        if cor.get("dentils"):
            faces = b.get("faces") or {}
            sides = [k for k in ("S", "E", "N", "W") if faces.get(k, "blank") != "none"]
            dentils(m, cor.get("material", "stone_trim"), b["box"], sides, storey_z(b)[-1], cor["dentils"],
                    CONF.get(b.get("confidence"), base_conf))


def face_line(blocks, p):
    """A lettered board placed on a block's face (`block`, `face`, `s0`, `s1`) rather than by
    its ground line: the line that face's frame runs along, so `d` is out from the wall."""
    if "line" in p or "block" not in p:
        return p
    fr, _ = face_frame(blocks[p["block"]]["box"], p["face"])
    a, b = fr.p(p["s0"], 0.0), fr.p(p["s1"], 0.0)
    return dict(p, line=[[a[0], a[1]], [b[0], b[1]]])


def build(params: LandmarkParams, light: bool = False) -> Mesh:
    """The landmark's mesh; `light` builds the phone's lighter twin (T-4009, `_LIGHT`)."""
    global _LIGHT, _FINISH
    _LIGHT = bool(light)
    _FINISH = FINISHES.get(params.composition.get("finish"), {})
    try:
        return _build(params)
    finally:
        _LIGHT = False
        _FINISH = {}


def grave_mound(m, b, conf):
    """A grave's mound in the sod: its block's length, breadth and height, heaped round over its
    long axis and shaded soft. It was drawn as its block's four upright walls under a hipped
    roof, a little house in the grass (the 1871 smoothing sweep, round 3)."""
    x0, y0, x1, y1 = b["box"]
    e, z0 = b["roof"].get("eave", 0.3), b.get("z0", 0.0)
    h = storey_z(b)[-1] - z0 + b["roof"]["h"]
    cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 + e, (y1 - y0) / 2 + e
    n = 8 if _LIGHT else 12
    shape = ((1.0, 0.0), (0.62, 0.92)) if _LIGHT else ((1.0, 0.0), (0.8, 0.5), (0.46, 0.94))

    def ring(k, t):   # a rounded oblong: a circle's corner drawn out toward the box's
        out = []
        for i in range(n):
            c, s = (math.cos(math.tau * (i + 0.5) / n), math.sin(math.tau * (i + 0.5) / n))
            x, y = (math.copysign(abs(v) ** 0.7, v) for v in (c, s))
            up = 0.8 + 1.6 * t   # how far its face leans back there
            out.append(((cx + rx * k * x, cy + ry * k * y, z0 + h * t), _unit((c / rx, s / ry, up / min(rx, ry)))))
        return out
    rings = [ring(*q) for q in shape]
    for lo, hi in zip(rings, rings[1:]):
        for i in range(n):
            q = [lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]]
            m.face("sod", [p for p, _ in q], conf, _add(q[0][1], q[1][1]), [v for _, v in q])
    m.face("sod", [p for p, _ in rings[-1]], conf, (0, 0, 1), [v for _, v in rings[-1]])


def _build(params: LandmarkParams) -> Mesh:
    params.validate()
    c = params.composition
    m = Mesh()
    base_conf = CONF.get(c.get("confidence", "inferred"), 0.5)
    blocks = c["blocks"]
    for b in blocks:
        conf = CONF.get(b.get("confidence"), base_conf)
        if b.get("marker"):   # T-4147: a grave marker, not a building's mass
            marker(m, b, conf)
            continue
        if b.get("wall") == "sod" and (b.get("roof") or {}).get("kind") == "hip":
            grave_mound(m, b, conf)
            continue
        zt = block_faces(m, b, conf)
        faces = b.get("faces") or {}
        sides = [k for k in ("S", "E", "N", "W") if faces.get(k, "blank") != "none"]
        cor = b.get("cornice")
        if cor:
            prof = _profile(cor.get("kind", "bracketed"), cor.get("proj", 0.8))
            runs = cor.get("sides", sides)
            sweep_box(m, cor.get("material", "stone_trim"), b["box"], runs, zt, prof, conf)
            if cor.get("brackets"):
                brackets(m, cor.get("material", "stone_trim"), b["box"], runs, zt, cor.get("proj", 0.8), cor["brackets"], conf)
            zt += 0.08
        roof(m, b, zt, conf, sides)
    for g in c.get("pediments") or []:
        pediment(m, blocks, g, CONF.get(g.get("confidence"), base_conf))
    for t in c.get("towers") or []:
        tower(m, t, CONF.get(t.get("confidence"), base_conf))
    for p in c.get("porches") or []:
        porch(m, blocks, p, CONF.get(p.get("confidence"), base_conf), c.get("towers") or ())
    for p in c.get("steps") or []:
        steps(m, blocks, p, CONF.get(p.get("confidence"), base_conf), c.get("towers") or ())
    for p in c.get("stoops") or []:   # T-4628: a landing on posts and a flight along the wall
        stoop(m, blocks, p, CONF.get(p.get("confidence"), base_conf))
    for r in c.get("railings") or []:   # T-3688: a free-standing railing along a block's face (a square's fence on its kerb)
        fr, L = face_frame(blocks[r["block"]]["box"], r["face"])
        railing(m, fr, r.get("s0", 0.0), r.get("s1", L), r["z"], r.get("h", 1.0),
                CONF.get(r.get("confidence"), base_conf), r.get("kind", "iron"), d=r.get("d", 0.0))
    for ch in c.get("chimneys") or []:
        x, y = ch["at"]
        w, d = ch.get("w", 1.0), ch.get("d", 0.6)
        m.prism(ch.get("material", "brick_wall"), [(x - w / 2, y - d / 2), (x + w / 2, y - d / 2), (x + w / 2, y + d / 2), (x - w / 2, y + d / 2)],
                ch["z0"], ch["z0"] + ch["h"], CONF.get(ch.get("confidence"), base_conf))
    for f in c.get("flagpoles") or []:
        x, y, z = f["at"]
        ring = [(x + 0.07 * math.cos(2 * math.pi * k / 6), y + 0.07 * math.sin(2 * math.pi * k / 6)) for k in range(6)]
        with m.round_about(x, y):   # a pole shades round (the 1871 smoothing sweep)
            m.prism(f.get("material", "iron"), ring, z, z + f["h"], base_conf)
        if f.get("flag") and f.get("wave"):
            # a flag that flies in the wind is the renderer's cloth (flags.js), hung at the
            # pole's head from the GLB's extras, painted to `wave` (its pattern)
            fw, fh = f["flag"]
            m.flags.append({"pattern": f["wave"], "head": [x, y, round(z + f["h"], 3)], "foot": [x, y, z],
                            "radius_m": 0.07, "fly_m": fw, "hoist_m": fh, "confidence": base_conf})
        elif f.get("flag"):
            flag(m, f, base_conf, c.get("sheet"))
    for t in c.get("timbers") or []:
        timber(m, t, CONF.get(t.get("confidence"), base_conf))
    slabs(m, c.get("slabs") or [], lambda s: CONF.get(s.get("confidence"), base_conf))
    for t in c.get("tiers") or []:
        tiers(m, t, CONF.get(t.get("confidence"), base_conf))
    for b in c.get("benches") or []:
        bench(m, b, CONF.get(b.get("confidence"), base_conf))
    for b in c.get("barrels") or []:
        barrel(m, b, CONF.get(b.get("confidence"), base_conf))
    for k in c.get("crates") or []:
        crate(m, k, CONF.get(k.get("confidence"), base_conf))
    for p in c.get("lettered") or []:
        lettered(m, face_line(blocks, p), CONF.get(p.get("confidence"), base_conf), c["sheet"])
    for sc in c.get("arch_screens") or []:   # T-3944: a train shed's lettered arched front
        arch_screen(m, sc, CONF.get(sc.get("confidence"), base_conf), c.get("sheet"))
    street_detail(m, c, blocks, base_conf)   # T-3949
    for detail in c.get("classical_trim", ()):
        from archetypes import landmark_classical
        landmark_classical.dress(m, c, detail, CONF.get(detail.get("confidence"), base_conf))
    return m


def _pad(b: bytes, fill: bytes = b"\x00") -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


def glb(params: LandmarkParams, structure_id: str, phase_id: str, fire: dict | None = None,
        light: bool = False) -> bytes:
    # The shell this building left: the composition's own `fire` block unless one is passed.
    src = fire if fire is not None else (params.composition.get("fire") or {})
    shell = {k: src[k] for k in ("fate", "left", "time") if k in src}
    """The structure's GLB, glTF y-up: the frame's (x, y, z) is written as (x, z, -y).
    `light` writes the phone's twin (T-4009): the same node, record and phase, lighter."""
    m = build(params, light=light)
    tint = dict(params.composition.get("tint") or {})
    # T-4168: a fabric's tint follows it to its photo finish (and T-4629's plain trim likewise)
    if params.composition.get("finish") in FINISHES:
        for k, v in FINISHES[params.composition["finish"]].items():
            if k in tint and v not in tint:
                tint[v] = tint[k]
    bin_ = bytearray()
    views, accessors = [], []

    def view(data: bytes, target=None):
        nonlocal bin_
        off = len(bin_)
        bin_ += _pad(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target:
            v["target"] = target
        views.append(v)
        return len(views) - 1

    def accessor(values, ctype, typ, comps, target, minmax=False):
        flat = [x for v in values for x in (v if comps > 1 else (v,))]
        fmt = {5126: "f", 5125: "I", 5123: "H"}[ctype]
        acc = {"bufferView": view(struct.pack(f"<{len(flat)}{fmt}", *flat), target),
               "componentType": ctype, "count": len(values), "type": typ}
        if minmax:
            acc["min"] = [struct.unpack("<f", struct.pack("<f", min(v[k] for v in values)))[0] for k in range(comps)]
            acc["max"] = [struct.unpack("<f", struct.pack("<f", max(v[k] for v in values)))[0] for k in range(comps)]
        accessors.append(acc)
        return len(accessors) - 1

    images, textures, image_of = [], [], {}
    materials, primitives, roles = [], [], {}
    for name in MATERIALS:   # fixed order: the same bytes every run
        pr = m.prims.get(name)
        if pr is None or not pr.idx:
            continue
        lib, fab, color, rough, role, extra = MATERIALS[name]
        color = tuple(round(c * t, 4) for c, t in zip(color, tint.get(name, (1.0, 1.0, 1.0))))
        mat = {"name": name, "pbrMetallicRoughness": {"baseColorFactor": [*color, extra.get("alpha", 1.0)],
                                                      "metallicFactor": 0.0, "roughnessFactor": rough}}
        if "alpha" in extra:
            mat["alphaMode"] = "BLEND"
        if color == (1.0, 1.0, 1.0) and "alpha" not in extra:
            del mat["pbrMetallicRoughness"]["baseColorFactor"]
        imgs = _images(name)
        if name == "lettered":   # T-3888: the record's own painted sheet
            fab = params.composition["sheet"]
            imgs = {"basecolor": SHEETS / f"{fab}.jpg"}
        for r_, src in imgs.items():
            if (fab, r_) not in image_of:
                images.append({"name": src.stem.removesuffix("_web"), "mimeType": "image/jpeg",
                               "bufferView": view(_image_bytes(src, extra.get("px", 0) // (2 if light or r_ == "normal" else 1) or None))})
                textures.append({"sampler": 0, "source": len(images) - 1})
                image_of[(fab, r_)] = len(textures) - 1
        if imgs:
            mat["pbrMetallicRoughness"]["baseColorTexture"] = {"index": image_of[(fab, "basecolor")], "texCoord": 0}
            if "normal" in imgs:
                mat["normalTexture"] = {"index": image_of[(fab, "normal")], "texCoord": 0}
        materials.append(mat)
        roles.setdefault(role, []).append(name)
        pos = [(round(p[0], 4), round(p[2], 4), round(-p[1], 4)) for p in pr.pos]
        nrm = [(round(n[0], 4), round(n[2], 4), round(-n[1], 4)) for n in pr.nrm]
        uv = [(round(u[0], 5), round(u[1], 5)) for u in pr.uv]
        primitives.append({
            "attributes": {"POSITION": accessor(pos, 5126, "VEC3", 3, 34962, True),
                           "NORMAL": accessor(nrm, 5126, "VEC3", 3, 34962),
                           "TEXCOORD_0": accessor(uv, 5126, "VEC2", 2, 34962),
                           "_CONFIDENCE": accessor(pr.conf, 5126, "SCALAR", 1, 34962)},
            "indices": accessor(pr.idx, 5123 if len(pos) < 65536 else 5125, "SCALAR", 1, 34963),
            "material": len(materials) - 1})
    name = f"{structure_id}__{phase_id}"
    extras = {"structure_id": structure_id, "phase_id": phase_id,
              "fire": {"roles": roles, **({"shell": shell} if shell else {})},
              **({"flags": m.flags} if m.flags else {}),
              **({"detail": "light"} if light else {})}
    gltf = {"asset": {"version": "2.0", "generator": GENERATOR}, "scene": 0, "scenes": [{"nodes": [0]}],
            "nodes": [{"name": name, "mesh": 0, "extras": extras}],
            "meshes": [{"name": name, "primitives": primitives}], "materials": materials,
            "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(bin_)}]}
    if images:
        gltf |= {"images": images, "textures": textures,
                 "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]}
    js = _pad(json.dumps(gltf, separators=(",", ":"), sort_keys=True).encode(), b" ")
    body = bytes(bin_)
    total = 12 + 8 + len(js) + 8 + len(body)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<I4s", len(js), b"JSON") + js
            + struct.pack("<I4s", len(body), b"BIN\x00") + body)
