"""T-3725: a mansard carried round a bowed front and a recessed entrance corner.

The street front's bow is the K08 record's circle, not a second measured curve.
All roof rings, the cornice, gutter and deck rail follow offsets of that outline.
The notch has two real masonry walls; its door and stoop stand on the recessed one.
Only a plain straight mansard and the north entrance corner are supported here.
Unseen tin above the curb uses triangular panels of a distance-to-eave hip.
"""
from __future__ import annotations

import dataclasses
import copy
import math
import random

FRONT = "k01.wall.street_front"
NORTH = "k01.wall.side.north"
RECESS = "k01.wall.entrance_recess"
RETURN = "k01.wall.entrance_return"
ARC_SEGMENTS = 24


def resolve(raw, p):
    if not raw:
        return p
    if not isinstance(raw, dict) or not {"bow", "notch"} <= set(raw) <= {"bow", "notch", "street_cresting"}:
        raise ValueError("front_outline takes bow (a front K08 bow id), notch, and optional street_cresting")
    if raw.get("street_cresting", "all") not in ("all", "bow"):
        raise ValueError("front_outline.street_cresting is all or bow")
    n = raw["notch"]
    if not isinstance(n, dict) or set(n) != {"corner", "depth_m", "width_m"} or n["corner"] != "north":
        raise ValueError("front_outline.notch takes corner: north, depth_m and width_m")
    dep, wid = float(n["depth_m"]), float(n["width_m"])
    if not all(math.isfinite(v) for v in (dep, wid)) or not (0.5 <= dep <= min(4., p.depth_m / 3)
                                                           and 1.5 <= wid <= p.width_m / 2):
        raise ValueError("front_outline.notch: depth 0.5-4 m, width 1.5 m to half the front")
    if not p.stone or not p.mansard or p.mansard["bulge"] != 0 or any((
            p.cant_corner, p.round_corner, p.front_pier, p.pavilions,
            p.frontispiece, p.shaped_gable, p.street_dress, p.street_iron, p.shutters)):
        raise ValueError("front_outline requires a plain stone front and straight mansard")
    if set(p.mansard) & {"crown", "straight", "walled_ends", "short_end", "side_parapet", "street_run_m"}:
        raise ValueError("front_outline cannot be combined with another mansard outline")
    if any(w["roof"]["kind"] == "mansard" for w in p.rear_wings):
        raise ValueError("front_outline does not join a rear wing's mansard")
    dk = p.mansard.get("deck") or {}
    if set(dk) - {"curb", "curb_m", "deck_pitch_deg", "cresting"} or set(dk.get("cresting", {})) - {"variant", "height_m", "inset_m"}:
        raise ValueError("front_outline supports the plain iron deck cresting only")
    if p.wall_head.get("cornice") != "k10.cornice.moulded_stone" or set(p.wall_head.get("walls", ())) != {FRONT, NORTH, "k01.wall.side.south", "k01.wall.rear_service"}:
        raise ValueError("front_outline carries the moulded stone cornice round all four walls")
    if (p.boundary or {}).get("layout") != "open":
        raise ValueError("front_outline currently requires an open front boundary")
    found = [b for b in p.bays if b["id"] == raw["bow"] and b["wall"] == FRONT]
    if len(found) != 1 or found[0]["variant"]["plan"]["kind"] != "bow":
        raise ValueError("front_outline.bow must name one K08 bow on the street front")
    bay = found[0]
    plan = bay["variant"]["plan"]
    half, rise = float(plan["chord_m"]) / 2, float(plan["rise_m"])
    mid, start = float(bay["s_m"]), p.width_m - wid
    if mid - half <= 0.2 or mid + half >= start - 0.3 or rise <= 0:
        raise ValueError("front_outline: the bow must clear both the street corner and the notch")
    if p.eave_overhang_m * 2 >= min(dep, wid):
        raise ValueError("front_outline: the entrance notch must remain open between its eaves")
    out = {"bow": bay["id"], "notch": {"corner": "north", "depth_m": dep, "width_m": wid},
           "start_m": start, "centre_m": mid, "half_chord_m": half, "rise_m": rise,
           "radius_m": (half * half + rise * rise) / (2 * rise),
           "street_cresting": raw.get("street_cresting", "all")}
    af = copy.deepcopy(p.arched_front)
    if af:
        if any(g["component"] != "k01.opening.door_leaf" for g in af["groups"]) or any(
                af.get(k) for k in ("frieze", "frontispiece", "portico", "balconettes", "grilles", "stoop_rails", "carved_band", "banded")):
            raise ValueError("front_outline supports the entrance's round arch, not a grouped front")
        for g in af["groups"]:
            g["lights"] = tuple((a - start, b - start, *rest) for a, b, *rest in g["lights"])
            g["cuts"] = tuple(x - start for x in g["cuts"])
            g["piers"] = tuple((a - start, b - start) for a, b in g["piers"])
            g["keystone"]["s_m"] -= start
            g["bay"] = 0
        out["recess_arches"] = af
    openings = []
    for op in p.openings:
        if op.wall == FRONT and op.s_m > start:
            if op.s_m - op.width_m / 2 < start + .12:
                raise ValueError("front_outline: an opening straddles the entrance notch")
            op = dataclasses.replace(op, wall=RECESS, s_m=op.s_m - start)
        elif op.wall == FRONT and op.s_m + op.width_m / 2 > start - .12:
            raise ValueError("front_outline: an opening reaches the entrance return")
        elif op.wall == NORTH and op.s_m - op.width_m / 2 < dep + .2:
            raise ValueError("front_outline: a flank opening is on the removed corner")
        openings.append(op)
    for b in p.bays:
        if b["id"] != bay["id"] and (b["wall"] == FRONT and b["span_m"][1] > start
                                    or b["wall"] == NORTH and b["span_m"][0] < dep):
            raise ValueError("front_outline: another bay reaches the entrance notch")
    for pipe in (p.rainwater or {}).get("downpipes", ()):
        if pipe["wall"] == FRONT or pipe["wall"] == NORTH and pipe["s_m"] < dep:
            raise ValueError("front_outline: put downpipes on an unchanged flank or rear wall")
    for d in p.mansard.get("dormers", ()):
        if d["face"] == "street" and d["along_m"] + d["width_m"] / 2 > start - .2:
            raise ValueError("front_outline: a dormer reaches the entrance notch")
    for ch in p.chimneys:
        if ch["u_m"] > p.depth_m - dep - .3 and ch["v_m"] > start - .3:
            raise ValueError("front_outline: a stack stands on the removed corner")
    return dataclasses.replace(p, front_outline=out, openings=tuple(openings), arched_front={})


def lay_recess(a, cid, O, R, length, E, yf, thickness, openings):
    """The recessed entrance retains K07's arch and the masonry cut to its round head."""
    original = a.p
    beds = a.front_course_beds
    courses, top = a.front_courses, a.front_ytop
    try:
        a.p = dataclasses.replace(original, arched_front=original.front_outline.get("recess_arches", {}),
                                  front_bays=(original.front_bays[original.entrance_bay - 1] - original.front_outline["start_m"],),
                                  entrance_bay=1)
        a.stone_front(cid, O, R, length, E, yf, thickness, openings)
    finally:
        a.p = original
        a.front_course_beds = beds
        a.front_courses, a.front_ytop = courses, top


def wall_cuts(p):
    q = p.front_outline
    return {FRONT: (q["start_m"], p.width_m, 0., p.eave_m),
            NORTH: (0., q["notch"]["depth_m"], 0., p.eave_m)}


def yard_params(p):
    """K11/K14 read the entrance's street axis and the actual built stoop's foot.

    They retain the original public street line. Only the private masonry frame
    changes at the notch; restore its opening's street-axis coordinate for them.
    """
    return dataclasses.replace(p, openings=tuple(
        dataclasses.replace(op, wall=FRONT, s_m=op.s_m + p.front_outline["start_m"])
        if op.wall == RECESS else op for op in p.openings))


def walls(p, existing):
    q, d = p.front_outline, p.front_outline["notch"]["depth_m"]
    D, W, s = p.depth_m, p.width_m, q["start_m"]
    bands = existing[FRONT][-1]
    return {RECESS: ("rough_stone_trim", (D - d, 0., -s), (0., 0., -1.), W - s, p.front_thickness_m, bands),
            RETURN: ("rough_stone_trim", (D, 0., -s), (-1., 0., 0.), d, p.front_thickness_m, bands)}


def outline(p, out=0., bow=True):
    """CCW (x,z) loop of the parallel wall line, including the concave entrance turn."""
    q, D, W = p.front_outline, p.depth_m, p.width_m
    s, d = q["start_m"], q["notch"]["depth_m"]
    loop = [(-out, -W - out), (D - d + out, -W - out),
            (D - d + out, -s - out), (D + out, -s - out)]
    if bow:
        r = q["radius_m"] + out
        cx, cz = D + q["rise_m"] - q["radius_m"], -q["centre_m"]
        if r <= 0 or not -1 < (D + out - cx) / r < 1:
            raise ValueError("front_outline: roof inset has passed the bow's circle")
        end = math.acos((D + out - cx) / r)
        loop += [(cx + r * math.cos(t), cz + r * math.sin(t))
                 for t in (-end + 2 * end * j / ARC_SEGMENTS for j in range(ARC_SEGMENTS + 1))]
    loop += [(D + out, out), (-out, out)]
    return loop


def _distance(q, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0., min(1., ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (dx * dx + dz * dz)))
    return math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dz)


def shell(p, k5, E, o, f):
    """Closed lower ring stack and a shallow tin hip; no coplanar bow roof underneath."""
    m = p.mansard
    run = m["lower_rise_m"] / math.tan(math.radians(m["lower_pitch_deg"]))
    rings = [(E - f, outline(p, o)), (E, outline(p, o))]
    for j in range(1, m["segments"] + 1):
        rings.append((E + m["lower_rise_m"] * j / m["segments"], outline(p, o - run * j / m["segments"])))
    polys = []
    def face(points, role, normal):
        pl = k5.oriented(points, role, normal)
        if pl:
            polys.append(pl)
    for tri in k5.earclip(rings[0][1]):
        face([(x, rings[0][0], z) for x, z in tri], "soffit", (0., -1., 0.))
    for j, ((ya, ra), (yb, rb)) in enumerate(zip(rings, rings[1:])):
        for i, a in enumerate(ra):
            k = (i + 1) % len(ra)
            b, c, d = ra[k], rb[k], rb[i]
            normal = (b[1] - a[1], 0., a[0] - b[0])
            # Curved offsets change their end angles; triangulate the narrow bands explicitly.
            role = "fascia" if j == 0 else "covering"
            face([(a[0], ya, a[1]), (b[0], ya, b[1]), (c[0], yb, c[1])], role, normal)
            face([(a[0], ya, a[1]), (c[0], yb, c[1]), (d[0], yb, d[1])], role, normal)
    y, ring = rings[-1]
    edges = list(zip(ring, ring[1:] + ring[:1]))
    pitch = math.tan(math.radians(p.roof_pitch_deg))
    def point(q):
        return (q[0], y + min(_distance(q, a, b) for a, b in edges) * pitch, q[1])
    def top(tri, level):
        if level == 0:
            face([point(q) for q in tri], "covering", (0., 1., 0.))
            return
        a, b, c = tri
        ab, bc, ca = (tuple((u + v) / 2 for u, v in zip(x, z)) for x, z in ((a, b), (b, c), (c, a)))
        for small in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)):
            top(small, level - 1)
    # Equal subdivision on all cap triangles keeps shared edges watertight.
    for tri in k5.earclip(ring):
        top(tri, 1)
    return polys, E - f, {"curb_m": E + m["lower_rise_m"]}


def body(p, k5, lo, hi):
    ring = outline(p, 0.)
    return k5.extrude(ring, lo, hi, lambda x, z, y: (x, y, z), "wall", "base", "hidden")


def bow_dormer(a, d, m, E):
    """The ordinary round dormer, translated and turned onto the bow's radial plane."""
    from . import k05_roofs as k5
    q, p = a.p.front_outline, a.p
    delta = -d["along_m"] + q["centre_m"]
    r = q["radius_m"] + p.eave_overhang_m
    theta = math.asin(delta / r)
    nx, nz = math.cos(theta), math.sin(theta)
    mx = p.depth_m + q["rise_m"] - q["radius_m"] + r * nx
    mz = -q["centre_m"] + r * nz
    g = a.round_dormer_body(d, "street", 0., 0., m["lower_rise_m"], m["lower_pitch_deg"], 0., E)
    turn = lambda v: (mx + v[0] * nx - v[2] * nz, v[1], mz + v[0] * nz + v[2] * nx)
    vec = lambda v: (v[0] * nx - v[2] * nz, v[1], v[0] * nz + v[2] * nx)
    for key in ("body", "roof"):
        if g.get(key):
            g[key] = [k5.Poly([turn(v) for v in pl.v], pl.role) for pl in g[key]]
    g["recesses"] = [[k5.Poly([turn(v) for v in pl.v], pl.role) for pl in rc] for rc in g["recesses"]]
    for key in ("O", "sill_pt", "top_pt"):
        g["geom"][key] = turn(g["geom"][key])
    g["geom"]["R"] = vec(g["geom"]["R"])
    return g


def gutter(a, A):
    """Parallel eave outline in rainwater()'s existing run representation."""
    line = outline(a.p, A)
    n = len(line)
    # Rear runs from the south corner toward the north corner in the clockwise gutter order.
    line = list(reversed(line))
    dirs, outs, lengths = [], [], []
    for v, w in zip(line, line[1:] + line[:1]):
        L = math.dist(v, w)
        dx, dz = (w[0] - v[0]) / L, (w[1] - v[1]) / L
        lengths.append(L); dirs.append((dx, 0., dz)); outs.append((-dz, 0., dx))
    rear = n - 1
    return line, dirs, outs, lengths, {"k01.wall.rear_service": rear, NORTH: n - 2, "k01.wall.side.south": 0}, \
        {"k01.wall.rear_service": A, NORTH: A - a.p.front_outline["notch"]["depth_m"], "k01.wall.side.south": A}


def cornice(a, K, data, bays, conf):
    """K10's stone section, frieze and consoles along the same curved/notched outline."""
    from . import k10_frontage as k10
    p = a.p
    v = next(x for x in data["variants"] if x["id"] == k10.STONE)
    prof = [tuple(q) for q in data["parts"]["profiles"][v["profile"]]["points"]]
    height = max(h for _, h in prof)
    if p.wall_head.get("depth_m"):
        scale = float(p.wall_head["depth_m"]) / height
        prof = [(n, h * scale) for n, h in prof]
        height *= scale
    foot = a.soffit_m - height
    seed = a.instance(k10.STONE, "cornice", {"outline": p.front_outline, "height_m": height},
                      {"soffit": (p.depth_m, a.soffit_m, 0.)})
    var = K.Variant({"id": k10.STONE, "kind": "moulded", "material": "stone"}, data)
    var.seed, var.rng = seed, random.Random(seed)
    # K10 sweeps clockwise around the building; its right side faces out.
    line = list(reversed(outline(p)))
    path = [(x, foot, z) for x, z in line + line[:1]]
    pc = var.piece("stone cornice on front outline", "stone", "open", run_names=[FRONT, RECESS, RETURN])
    K.sweep(pc.mesh, path, K.Y, prof, side=1., sgn=1., caps=(False, False))
    a.wall_head = {"cornice": k10.STONE, "cornice_m": [foot, a.soffit_m],
                   "walls": list(p.wall_head["walls"]) + [RECESS, RETURN], "outline": p.front_outline}
    k10._stone_frieze_blocks(a, K, var, prof, foot, [(path, (False, False))],
                            list(p.wall_head["walls"]) + [RECESS, RETURN])
    k10._lay(a, var.pieces, conf, k10.STONE)


def deck(a, dk, conf):
    """K10's iron rail swept round the bowed curb, with posts at the entrance turns."""
    from . import k10_frontage as k10
    from . import k01_mansard_deck as md
    cr = dk.get("cresting")
    if not cr:
        a.deck = {"cresting": [], "finials": []}
        return
    p, q = a.p, a.p.front_outline
    run = p.mansard["lower_rise_m"] / math.tan(math.radians(p.mansard["lower_pitch_deg"]))
    ins = run - p.eave_overhang_m + cr["inset_m"]
    line = outline(p, -ins)
    K, data = k10._kit(), k10._kit().load()
    y = md.deck_y(dk, cr["inset_m"])
    laid = []
    paths = [(j, [line[j], line[(j + 1) % len(line)]], False)
             for j in (0, 1, 2, len(line) - 2, len(line) - 1)]
    paths.append((4, line[4:5 + ARC_SEGMENTS], True))
    if q["street_cresting"] == "all":
        paths += [(j, [line[j], line[j + 1]], False) for j in (3, 4 + ARC_SEGMENTS)]
    for j, path, curved in paths:
        v, w = path[0], path[-1]
        radius = q["radius_m"] - ins
        angle = math.atan2(w[1] + q["centre_m"], w[0] - (p.depth_m + q["rise_m"] - q["radius_m"]))
        L = 2 * angle * radius if curved else math.dist(v, w)
        if L < k10.MIN_CRESTING_M:
            continue
        mid = ((v[0] + w[0]) / 2, (v[1] + w[1]) / 2)
        direction = ((w[0] - v[0]) / L, (w[1] - v[1]) / L)
        seed = a.instance(md.CRESTING, "cresting", {"side": "outline", "segment": j, "length_m": L,
                                                   "height_m": cr["height_m"]}, {"ridge": (mid[0], y, mid[1])})
        var = K.Variant(dict(next(v for v in data["variants"] if v["id"] == md.CRESTING)), data)
        var.seed, var.rng = seed, random.Random(seed)
        var.cresting(0., L, y, 0., host="mansard deck")
        top = max(v[1] for pc in var.pieces for v in pc.mesh.pos)
        md._stretch(var.pieces, y - .007, cr["height_m"] / (top - y + .007))
        if curved:
            var.pieces = [pc for pc in var.pieces if pc.name not in ("base bar", "top bar")]
            cx, cz = p.depth_m + q["rise_m"] - q["radius_m"], -q["centre_m"]
            for pc in var.pieces:
                mesh = pc.mesh
                angles = [v[0] / radius for v in mesh.pos]
                mesh.pos = [(cx + (radius - v[2]) * math.cos(t), v[1], cz + (radius - v[2]) * math.sin(t))
                            for v, t in zip(mesh.pos, angles)]
                mesh.nrm = [(-n[0] * math.sin(t) - n[2] * math.cos(t), n[1],
                             n[0] * math.cos(t) - n[2] * math.sin(t)) for n, t in zip(mesh.nrm, angles)]
            C = data["parts"]["cresting"]
            original_height = top - (y - .007)
            scale = cr["height_m"] / original_height
            for label, width, from_y, h in (("base", C["bar_m"], 0., C["bar_height_m"]),
                                          ("top", C["top_bar_m"], C["top_bar_y_m"], C["top_bar_height_m"])):
                pc = var.piece(label + " bar round bow", "iron", "rooted", host="mansard deck")
                lo = y - .007 + from_y * scale
                K.sweep(pc.mesh, [(x, lo, z) for x, z in path], K.Y,
                        [(-width / 2, 0.), (width / 2, 0.), (width / 2, h * scale), (-width / 2, h * scale)],
                        caps=(True, True))
        else:
            md._aim(var.pieces, mid[0], mid[1], direction)
        k10._lay(a, var.pieces, conf, md.CRESTING)
        laid.append({"side": "outline", "segment": j, "length_m": L})
    a.deck = {"cresting": laid, "finials": []}
