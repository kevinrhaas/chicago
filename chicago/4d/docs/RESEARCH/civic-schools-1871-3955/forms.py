"""The forms: the 1871 city's public school-houses, its parochial schools, asylums and homes,
North Market Hall and its livery stables. RECONSTRUCTED unless a site's source gives a size or
a number of storeys (Andreas's school histories give storeys, materials and, for the Kinzie, the
Lincoln and the Douglas schools, the measures): no picture of any of these buildings is read, so
each is the period's type for its use at the size its use needs, in the 1904 kits' brick, stone,
slate and tin, or the 1835 kit's clapboard and shingle.

Every composition is in its own frame: x across the front, y back from the street, the front the
S face (looking -y), centred on the origin. build.py turns it to face its street.
"""
import importlib.util
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "civic_houses_recipes", Path(__file__).resolve().parent.parent / "civic-houses-1871-3955" / "recipes.py")
_r = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_r)
box, SEG, FLAT, ROUND, FT = _r.box, _r.SEG, _r.FLAT, _r.ROUND, _r.FT

DOOR = lambda w=1.8, h=3.3: {"kind": "door_round", "w": w, "h": h, "sill": 0.0, "hood": "arch"}


def cupola(at, z0, w=3.0, cap="tin", h=2.6, kind="dome", bell=True):
    """The bell cupola over a school-house roof."""
    st = {"w": w, "h": h, "cornice": True, "cornice_proj": 0.25}
    if bell:
        st["openings"] = {"kind": "round", "w": round(w * 0.32, 2), "h": round(h * 0.65, 2), "sill": 0.4, "hood": "none", "count": 1}
    return {"name": "the bell cupola", "at": at, "z0": z0, "plan": "square", "wall": "clapboard" if cap == "tin" else "brick_red",
            "stages": [st], "cap": {"kind": kind, "h": round(w * 0.65, 2), "covering": cap}, "finial": 0.8}


def _brick(name, bx, st, n_front, n_side, roof, door=True, door_at=None, n_back=None):
    fs = [SEG(1.1, min(2.7, h - 1.3), 0.9, "cornice") for h in st]
    front = {"bays": {"n": n_front, "margin": 1.8}, "storeys": fs,
             "pilasters": [{"s": 0.4, "w": 0.8, "proj": 0.12}, {"s": round(bx[2] - bx[0] - 0.4, 2), "w": 0.8, "proj": 0.12}]}
    if door:
        front["override"] = [{"bays": [door_at if door_at is not None else n_front // 2], "storeys": [0], **DOOR(1.9, min(3.4, st[0] - 0.2))}]
    side = {"bays": {"n": n_side, "margin": 1.8}, "storeys": fs}
    return {"name": name, "box": bx, "storeys": st, "wall": "brick_red", "trim": "stone_trim", "water_table": 0.45,
            "belts": list(range(1, len(st))), "cornice": {"kind": "bracketed", "proj": 0.6, "brackets": 0.6},
            "roof": roof, "faces": {"S": front, "E": side, "W": side, "N": {"bays": {"n": n_back or n_front, "margin": 1.8}, "storeys": fs}}}


def school(storeys=3, w=22.0, d=18.0, wing=None, roof="hip", cupola_on=True):
    """A Chicago public school-house of the 1850s-60s: brick over a stone water table, a
    stone-dressed door in the middle of the front, tall segment-headed windows lighting the
    class-rooms, a hipped (or mansard) roof, the bell in a cupola over the ridge."""
    st = ([4.4, 4.2, 4.1, 4.0])[:storeys]
    if roof == "mansard":
        rf = {"kind": "mansard", "h": 4.0, "covering": "slate", "dormers": {"n": max(2, round(w / 5.5))}}
    else:
        rf = {"kind": "hip", "h": round(min(w, d) * 0.22, 2), "eave": 0.55, "covering": "slate"}
    nf = max(3, round(w / 3.1)) | 1
    ns = max(3, round(d / 3.2))
    main = _brick("the school-house: class-rooms on every floor, the assembly hall at the top", box(w, d), st, nf, ns, rf)
    blocks = [main]
    D = d
    if wing:
        ww, wd, wst = wing
        wg = _brick("the rear wing", box(ww, wd, -ww / 2, d / 2), ([4.4, 4.2, 4.1, 4.0])[:wst], max(3, round(ww / 3.1)), max(3, round(wd / 3.2)),
                    {"kind": "hip", "h": round(min(ww, wd) * 0.2, 2), "eave": 0.5, "covering": "slate"}, door=False)
        wg["faces"]["S"] = "none"
        blocks.append(wg)
        D = d + wd
    comp = {"blocks": blocks, "steps": [{"face": "S", "s": w / 2, "w": 3.2, "rise": 1.0, "run": 1.5}]}
    top = sum(st) + (rf["h"] if roof == "hip" else 4.0)
    if cupola_on:
        comp["towers"] = [cupola([0.0, 0.0], round(top - 0.6, 2), w=3.2 if storeys >= 3 else 2.6)]
    comp["chimneys"] = [{"at": [round(s * (w / 2 - 1.2), 2), round(d / 2 - 2.0, 2)], "z0": sum(st), "h": round(rf.get("h", 4.0) + 1.0, 2),
                         "w": 0.8, "d": 0.8, "material": "brick_wall", "cap": True, "cap_material": "stone_trim"} for s in (-1, 1)]
    return w, D, comp, (0.0, (D - d) / 2)


def high_school():
    """The Central High School of 1856 on Monroe Street: reconstructed as a three-storey brick
    school-house of the period's 'Gothic' kind, its front marked by a square tower over the door."""
    w, d = 30.0, 20.0
    w_, D, comp, off = school(3, w, d, roof="hip", cupola_on=False)
    st = sum(comp["blocks"][0]["storeys"])
    comp["towers"] = [{"name": "the tower over the front door", "at": [0.0, round(-d / 2 - 0.2, 2)], "z0": 0.0, "plan": "square", "wall": "brick_red",
                       "stages": [{"w": 5.0, "h": round(st, 2), "cornice": True, "cornice_proj": 0.2},
                                  {"w": 4.4, "h": 4.2, "openings": {"kind": "round", "w": 1.2, "h": 2.6, "sill": 0.8, "hood": "arch", "count": 1}, "cornice": True, "cornice_proj": 0.35}],
                       "cap": {"kind": "pyramid", "h": 5.0, "covering": "slate"}, "finial": 1.2}]
    return w, D, comp, off


def frame_school(w=14.0, d=20.0, storeys=2):
    """A two-storey frame school-house (the Cottage Grove plan: Andreas has the Walsh-street and
    the Elm-street schools built to it): clapboard, a front gable, a bell cupola on the ridge."""
    st = [4.0, 3.8][:storeys]
    fs = [FLAT(1.0, 2.3, 0.9, "cornice") for _ in st]
    nf = max(3, round(w / 2.8)) | 1
    b = {"name": "the frame school-house", "box": box(w, d), "storeys": st, "wall": "clapboard", "trim": "wood_trim",
         "cornice": {"kind": "light", "proj": 0.4, "material": "wood_trim"},
         "roof": {"kind": "gable", "h": round(w * 0.3, 2), "eave": 0.5, "covering": "shingle", "ridge": "y"},
         "faces": {"S": {"bays": {"n": nf, "margin": 1.6}, "storeys": fs,
                         "override": [{"bays": [nf // 2], "storeys": [0], "kind": "door_flat", "w": 1.6, "h": 2.8, "sill": 0.3, "hood": "cornice"}]},
                   "E": {"bays": {"n": max(3, round(d / 3.2)), "margin": 1.8}, "storeys": fs},
                   "W": {"bays": {"n": max(3, round(d / 3.2)), "margin": 1.8}, "storeys": fs},
                   "N": {"bays": {"n": 3, "margin": 2.0}, "storeys": fs}}}
    comp = {"blocks": [b], "tint": {"clapboard": [0.86, 0.84, 0.76]},
            "towers": [cupola([0.0, round(-d / 2 + 2.6, 2)], round(sum(st) + w * 0.3 * 0.55, 2), w=2.2)],
            "steps": [{"face": "S", "s": w / 2, "w": 2.2, "rise": 0.6, "run": 1.0}],
            "chimneys": [{"at": [0.0, round(d / 2 - 2.5, 2)], "z0": round(sum(st) + w * 0.3 * 0.5, 2), "h": 1.6, "w": 0.6, "d": 0.6,
                          "material": "brick_wall", "cap": True, "cap_material": "brick_wall"}]}
    return w, d, comp, (0.0, 0.0)


def parochial(w=14.0, d=22.0, storeys=3, frame=False):
    """A parish school beside its church: a plain brick (or frame) block, a gable to the street
    with the bell in a bell-cote on its peak."""
    if frame:
        w_, d_, comp, off = frame_school(w, d, 2)
        comp["blocks"][0]["name"] = "the parish school-house"
        return w_, d_, comp, off
    st = [4.2, 4.0, 3.8][:storeys]
    fs = [SEG(1.05, min(2.6, h - 1.3), 0.9, "cornice") for h in st]
    nf = max(3, round(w / 3.0)) | 1
    b = {"name": "the parish school", "box": box(w, d), "storeys": st, "wall": "brick_red", "trim": "stone_trim", "water_table": 0.4,
         "belts": [1], "cornice": {"kind": "light", "proj": 0.35, "material": "stone_trim"},
         "roof": {"kind": "gable", "h": round(w * 0.32, 2), "eave": 0.4, "covering": "slate", "ridge": "y"},
         "faces": {"S": {"bays": {"n": nf, "margin": 1.7}, "storeys": fs,
                         "override": [{"bays": [nf // 2], "storeys": [0], **DOOR(1.8, min(3.3, st[0] - 0.2))}]},
                   "E": {"bays": {"n": max(3, round(d / 3.2)), "margin": 1.8}, "storeys": fs},
                   "W": {"bays": {"n": max(3, round(d / 3.2)), "margin": 1.8}, "storeys": fs},
                   "N": {"bays": {"n": 3, "margin": 2.0}, "storeys": fs}}}
    z = round(sum(st) + w * 0.32 - 0.6, 2)
    comp = {"blocks": [b],
            "towers": [{"name": "the bell-cote on the gable", "at": [0.0, round(-d / 2 + 0.6, 2)], "z0": z, "plan": "square", "wall": "brick_red",
                        "stages": [{"w": 1.8, "h": 2.6, "openings": {"kind": "round", "w": 0.7, "h": 1.5, "sill": 0.6, "hood": "none", "count": 1}, "cornice": True, "cornice_proj": 0.15}],
                        "cap": {"kind": "pyramid", "h": 1.8, "covering": "slate"}, "finial": 1.0}],
            "steps": [{"face": "S", "s": w / 2, "w": 2.4, "rise": 0.8, "run": 1.2}]}
    return w, d, comp, (0.0, 0.0)


def asylum(w=26.0, d=16.0, storeys=3, frame=False, mansard=True):
    """An asylum or home of the 1860s: a broad brick block of dormitories over the day rooms,
    a mansard (or hipped) roof, a cupola; the smaller homes a frame house of two storeys."""
    if frame:
        st = [3.6, 3.4]
        fs = [FLAT(0.95, 2.0, 0.85, "cornice") for _ in st]
        nf = max(3, round(w / 2.6)) | 1
        b = {"name": "the home: a large frame house", "box": box(w, d), "storeys": st, "wall": "clapboard", "trim": "wood_trim",
             "cornice": {"kind": "light", "proj": 0.45, "material": "wood_trim"},
             "roof": {"kind": "hip", "h": round(min(w, d) * 0.3, 2), "eave": 0.5, "covering": "shingle"},
             "faces": {"S": {"bays": {"n": nf, "margin": 1.4}, "storeys": fs,
                             "override": [{"bays": [nf // 2], "storeys": [0], "kind": "door_flat", "w": 1.2, "h": 2.5, "sill": 0.3, "hood": "cornice"}]},
                       "E": {"bays": {"n": max(2, round(d / 3.0)), "margin": 1.6}, "storeys": fs},
                       "W": {"bays": {"n": max(2, round(d / 3.0)), "margin": 1.6}, "storeys": fs},
                       "N": {"bays": {"n": 3, "margin": 1.8}, "storeys": fs}}}
        comp = {"blocks": [b], "tint": {"clapboard": [0.84, 0.82, 0.74]},
                "steps": [{"face": "S", "s": w / 2, "w": 1.8, "rise": 0.7, "run": 1.1}],
                "chimneys": [{"at": [round(s * w / 4, 2), 0.0], "z0": round(sum(st) + min(w, d) * 0.15, 2), "h": 1.8, "w": 0.6, "d": 0.6,
                              "material": "brick_wall", "cap": True, "cap_material": "brick_wall"} for s in (-1, 1)]}
        return w, d, comp, (0.0, 0.0)
    st = [4.2, 4.0, 3.8, 3.6][:storeys]
    rf = ({"kind": "mansard", "h": 3.8, "covering": "slate", "dormers": {"n": max(2, round(w / 5.0))}} if mansard
          else {"kind": "hip", "h": round(min(w, d) * 0.22, 2), "eave": 0.55, "covering": "slate"})
    nf = max(3, round(w / 3.0)) | 1
    b = _brick("the asylum: day rooms below, dormitories over them", box(w, d), st, nf, max(3, round(d / 3.2)), rf)
    comp = {"blocks": [b], "steps": [{"face": "S", "s": w / 2, "w": 2.8, "rise": 1.0, "run": 1.4}],
            "towers": [cupola([0.0, 0.0], round(sum(st) + 3.4, 2), w=2.8)],
            "chimneys": [{"at": [round(s * (w / 2 - 1.5), 2), 0.0], "z0": sum(st), "h": 4.6, "w": 0.8, "d": 0.8,
                          "material": "brick_wall", "cap": True, "cap_material": "stone_trim"} for s in (-1, 1)]}
    return w, d, comp, (0.0, 0.0)


def market_hall():
    """North Market Hall: the market's stalls behind round arches on the ground floor, the hall
    (the Third Precinct's station once, the drill room of the companies of 1861) over it."""
    w, d = 18.0, 42.0
    st = [5.0, 5.4]
    arches = {"kind": "door_round", "w": 2.6, "h": 4.2, "sill": 0.0, "hood": "arch"}
    upper = ROUND(1.3, 3.4, 1.1, "arch")
    b = {"name": "the market hall: stalls below, the hall above", "box": box(w, d), "storeys": st, "wall": "brick_red", "trim": "stone_trim",
         "water_table": 0.3, "belts": [1], "cornice": {"kind": "bracketed", "proj": 0.6, "brackets": 0.6},
         "roof": {"kind": "gable", "h": 5.2, "eave": 0.6, "covering": "slate", "ridge": "y"},
         "faces": {"S": {"bays": {"n": 3, "margin": 3.2}, "storeys": [arches, upper]},
                   "N": {"bays": {"n": 3, "margin": 3.2}, "storeys": [arches, upper]},
                   "E": {"bays": {"n": 9, "margin": 2.4}, "storeys": [dict(arches, w=2.2, h=3.8), upper]},
                   "W": {"bays": {"n": 9, "margin": 2.4}, "storeys": [dict(arches, w=2.2, h=3.8), upper]}}}
    comp = {"blocks": [b], "towers": [cupola([0.0, 0.0], round(sum(st) + 4.4, 2), w=3.0)],
            "flagpoles": [{"at": [0.0, round(-d / 2 + 1.2, 2), round(sum(st) + 4.6, 2)], "h": 6.0, "flag": [2.4, 1.5], "wave": "us_flag_37_star", "toward": [0.7, 0.7]}]}
    return w, d, comp, (0.0, 0.0)


def livery(w=15.0, d=30.0, storeys=2, frame=False):
    """A livery, boarding and sale stable: the carriage way through a broad arch in the middle,
    the office beside it, the stalls behind, the hay loft over them with its loft door."""
    if frame:
        st = [4.4, 3.2]
        b = {"name": "the livery stable: stalls below, the hay loft above", "box": box(w, d), "storeys": st, "wall": "boards", "trim": "wood_trim",
             "cornice": {"kind": "light", "proj": 0.3, "material": "wood_trim"},
             "roof": {"kind": "gable", "h": round(w * 0.3, 2), "eave": 0.4, "covering": "shingle", "ridge": "y"},
             "faces": {"S": {"bays": {"at": [w / 2]}, "storeys": [{"kind": "door_flat", "w": 3.6, "h": 3.8, "sill": 0.0, "hood": "none"},
                                                                  {"kind": "door_flat", "w": 1.6, "h": 2.0, "sill": 0.3, "hood": "none"}]},
                       "E": {"bays": {"n": max(4, round(d / 3.4)), "margin": 2.0}, "storeys": [FLAT(0.7, 0.8, 1.6), None]},
                       "W": {"bays": {"n": max(4, round(d / 3.4)), "margin": 2.0}, "storeys": [FLAT(0.7, 0.8, 1.6), None]},
                       "N": {"bays": {"at": [w / 2]}, "storeys": [{"kind": "door_flat", "w": 3.0, "h": 3.4, "sill": 0.0, "hood": "none"}, None]}}}
        comp = {"blocks": [b], "tint": {"boards": [0.72, 0.62, 0.50]}}
        return w, d, comp, (0.0, 0.0)
    st = [5.0, 3.8, 3.6][:storeys]
    up = [SEG(1.0, 2.0, 0.9, "cornice")] * (storeys - 1)
    side_bays = max(1, round((w / 2 - 2.6) / 2.4))
    at = [round(1.4 + k * 2.4, 2) for k in range(side_bays)]
    at = at + [w / 2] + [round(w - a, 2) for a in reversed(at)]
    mid = len(at) // 2
    front = {"bays": {"at": at}, "storeys": [SEG(1.1, 2.4, 1.0, "cornice")] + up,
             "override": [{"bays": [mid], "storeys": [0], "kind": "door_round", "w": 4.0, "h": 4.4, "sill": 0.0, "hood": "arch"}]
             + [{"bays": [mid], "storeys": [k], "kind": "door_flat", "w": 1.6, "h": 2.2, "sill": 0.2, "hood": "none"} for k in range(1, storeys)],
             "pilasters": [{"s": 0.35, "w": 0.7, "proj": 0.12}, {"s": round(w - 0.35, 2), "w": 0.7, "proj": 0.12}]}
    sides = {"bays": {"n": max(4, round(d / 3.4)), "margin": 2.0}, "storeys": [FLAT(0.8, 0.9, 1.7)] + [SEG(0.9, 1.6, 1.0, "none")] * (storeys - 1)}
    b = {"name": "the livery stable: the carriage way, office and stalls below, the hay loft above", "box": box(w, d), "storeys": st,
         "wall": "brick_red", "trim": "stone_trim", "water_table": 0.3, "belts": [1],
         "cornice": {"kind": "bracketed", "proj": 0.5, "brackets": 0.5}, "roof": {"kind": "flat", "covering": "tin"}, "parapet": 0.8,
         "faces": {"S": front, "E": sides, "W": sides,
                   "N": {"bays": {"at": [w / 2]}, "storeys": [{"kind": "door_flat", "w": 3.2, "h": 3.6, "sill": 0.0, "hood": "none"}] + [None] * (storeys - 1)}}}
    return w, d, {"blocks": [b]}, (0.0, 0.0)


def car_barn(w=22.0, d=64.0, tracks=3):
    """T-4167: a horse-railway car barn: a long brick shed, the cars run in through a tall
    doorway for each track in its street end, the horses stalled down the sides and their
    hay over them; low windows along the flanks. The period's type, reconstructed."""
    st = [5.2, 3.4]
    at = [round(w * (k + 0.5) / tracks, 2) for k in range(tracks)]
    front = {"bays": {"at": at}, "storeys": [{"kind": "door_round", "w": 3.6, "h": 4.4, "sill": 0.0, "hood": "arch"},
                                             SEG(0.9, 1.4, 1.0, "none")],
             "pilasters": [{"s": 0.35, "w": 0.7, "proj": 0.12}, {"s": round(w - 0.35, 2), "w": 0.7, "proj": 0.12}]}
    sides = {"bays": {"n": max(6, round(d / 4.0)), "margin": 2.5}, "storeys": [FLAT(0.8, 0.9, 1.9), SEG(0.7, 1.0, 1.0, "none")]}
    b = {"name": "the car barn: the cars on their tracks and the horses' stalls below, the hay loft above", "box": box(w, d), "storeys": st,
         "wall": "brick_red", "trim": "stone_trim", "water_table": 0.3,
         "cornice": {"kind": "light", "proj": 0.35, "material": "wood_trim"},
         "roof": {"kind": "gable", "h": round(w * 0.22, 2), "eave": 0.5, "covering": "shingle", "ridge": "y"},
         "faces": {"S": front, "E": sides, "W": sides,
                   "N": {"bays": {"at": at}, "storeys": [{"kind": "door_flat", "w": 3.4, "h": 4.0, "sill": 0.0, "hood": "none"}, None]}}}
    return w, d, {"blocks": [b]}, (0.0, 0.0)


def form(kind):
    """(width, depth, composition, centre offset): kind is a name, or (name, kwargs)."""
    name, kw = (kind, {}) if isinstance(kind, str) else kind
    w, d, c, off = {"school": school, "high_school": high_school, "frame_school": frame_school, "parochial": parochial,
                    "asylum": asylum, "market_hall": market_hall, "livery": livery, "car_barn": car_barn}[name](**kw)
    for k, st in enumerate(c.get("steps") or []):
        if "s" in st:
            n = max(1, round(st["rise"] / 0.17))
            c["steps"][k] = {"block": 0, "face": st["face"], "s0": round(st["s"] - st["w"] / 2, 2),
                             "s1": round(st["s"] + st["w"] / 2, 2), "n": n, "rise": round(st["rise"] / n, 3),
                             "tread": round(st["run"] / n, 3)}
    for b in c["blocks"]:
        dm = (b.get("roof") or {}).get("dormers")
        if isinstance(dm, dict) and "n" in dm:
            x0, y0, x1, y1 = b["box"]
            L, k = x1 - x0, dm["n"]
            at = [round((i + 0.5) * L / k, 2) for i in range(k)]
            spec = {"kind": "arched", "w": 1.2, "h": 2.0, "body": "wood_trim", "at": at}
            b["roof"]["dormers"] = {"S": dict(spec), "N": dict(spec)}
    return w, d, c, off
