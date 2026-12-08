"""The forms: an 1860s Chicago engine house, hose house, precinct station, sub-station,
the Bridewell's wooden prison, and the hospitals. RECONSTRUCTED unless a site's source gives
a size (the Jewish Hospital, the Lake Hospital, the County Hospital): no picture of any of these
buildings is read, so each is the period's type at the size its company or ward needs, in the
1904 kits' brick, stone, slate and tin, or the 1835 kit's clapboard and shingle.

Every composition is in its own frame: x across the front (west to east as built), y back
from the street, the front the S face (looking -y), centred on the origin. build.py turns it
to face its street.
"""
FT = 0.3048


def box(w, d, x0=None, y0=None):
    x0 = -w / 2 if x0 is None else x0
    y0 = -d / 2 if y0 is None else y0
    return [round(x0, 3), round(y0, 3), round(x0 + w, 3), round(y0 + d, 3)]


def side_faces(n, margin, low, high, levels=None):
    f = {"bays": {"n": n, "margin": margin}, "storeys": [low, high]}
    return f


SEG = lambda w=0.95, h=2.2, sill=0.9, hood="cornice": {"kind": "segment", "w": w, "h": h, "sill": sill, "hood": hood}
FLAT = lambda w=0.9, h=2.0, sill=0.9, hood="none": {"kind": "flat", "w": w, "h": h, "sill": sill, "hood": hood}
ROUND = lambda w=1.0, h=2.4, sill=0.9, hood="arch": {"kind": "round", "w": w, "h": h, "sill": sill, "hood": hood}


def belfry(at, z0, w=2.6, wall="brick_red", cap="tin"):
    """The bell and watch tower over an engine house front (the alarm bell, the lookout)."""
    return {"name": "the bell tower over the front", "at": at, "z0": z0, "plan": "square", "wall": wall,
            "stages": [{"w": w, "h": 1.6, "cornice": True, "cornice_proj": 0.15},
                       {"w": w, "h": 2.8, "openings": {"kind": "round", "w": 0.9, "h": 1.9, "sill": 0.5, "hood": "none", "count": 1},
                        "cornice": True, "cornice_proj": 0.3}],
            "cap": {"kind": "pyramid", "h": 2.4, "covering": cap}, "finial": 0.7}


def engine_house(doors=1, hose=False):
    """Brick, two storeys, the apparatus floor behind arched doors wide enough for a steamer
    and its team; the company's sitting and sleeping rooms above; a bell tower."""
    w = {1: 8.2, 2: 13.0}[doors]
    if hose:
        w = 12.0
    d = 24.0
    st = [5.2, 4.3]
    door_s = [w / 2] if doors == 1 and not hose else [w * 0.28, w * 0.72]
    upper = [round(w * k / (len(door_s) * 2 + 1), 2) for k in range(1, len(door_s) * 2 + 1)] if len(door_s) > 1 else [1.6, w / 2, w - 1.6]
    front = {"bays": {"at": door_s},
             "storeys": [{"kind": "door_round", "w": 3.4, "h": 4.3, "sill": 0.0, "hood": "arch"},
                         dict(SEG(1.0, 2.3, 0.9, "cornice"), bays={"at": upper})],
             "pilasters": [{"s": 0.35, "w": 0.7, "proj": 0.12}, {"s": round(w - 0.35, 2), "w": 0.7, "proj": 0.12}]}
    b = {"name": "the engine house: the apparatus floor and the company's rooms over it", "box": box(w, d),
         "storeys": st, "wall": "brick_red", "trim": "stone_trim", "water_table": 0.35, "belts": [1],
         "cornice": {"kind": "bracketed", "proj": 0.55, "brackets": 0.55}, "roof": {"kind": "flat", "covering": "tin"},
         "parapet": 0.8,
         "faces": {"S": front,
                   "E": {"bays": {"n": 5, "margin": 2.6}, "storeys": [SEG(0.9, 1.9, 1.6, "none"), SEG(0.9, 2.1, 0.9, "none")]},
                   "W": {"bays": {"n": 5, "margin": 2.6}, "storeys": [SEG(0.9, 1.9, 1.6, "none"), SEG(0.9, 2.1, 0.9, "none")]},
                   "N": {"bays": {"at": [w / 2]}, "storeys": [{"kind": "door_flat", "w": 2.6, "h": 3.2, "sill": 0.0, "hood": "none"},
                                                               SEG(0.9, 2.1, 0.9, "none")]}}}
    comp = {"blocks": [b], "towers": [belfry([0.0, round(-d / 2 + 2.2, 2)], sum(st) + 0.8)],
            "chimneys": [{"at": [round(w / 2 - 0.9, 2), round(d / 2 - 2.0, 2)], "z0": sum(st), "h": 2.2, "w": 0.7, "d": 0.9,
                          "material": "brick_wall", "cap": True, "cap_material": "stone_trim"}]}
    return w, d, comp


def hose_house(elevator=False):
    w, d = (6.6, 16.0) if not elevator else (7.6, 15.0)
    st = [4.6, 3.8] if not elevator else [5.6]
    front = {"bays": {"at": [w / 2]},
             "storeys": [{"kind": "door_round", "w": 2.9 if not elevator else 3.6, "h": 3.9 if not elevator else 4.8, "sill": 0.0, "hood": "arch"}]
             + ([dict(SEG(0.95, 2.1, 0.8, "cornice"), bays={"at": [1.7, w - 1.7]})] if not elevator else [])}
    sides = [SEG(0.85, 1.8, 1.6, "none")] + ([SEG(0.85, 2.0, 0.8, "none")] if not elevator else [])
    b = {"name": "the hose house" if not elevator else "the hose elevator's house", "box": box(w, d), "storeys": st,
         "wall": "brick_red", "trim": "stone_trim", "water_table": 0.3, "belts": [1] if not elevator else [],
         "cornice": {"kind": "bracketed", "proj": 0.45, "brackets": 0.45}, "roof": {"kind": "flat", "covering": "tin"},
         "parapet": 0.6,
         "faces": {"S": front, "E": {"bays": {"n": 3, "margin": 2.5}, "storeys": sides},
                   "W": {"bays": {"n": 3, "margin": 2.5}, "storeys": sides}, "N": "blank"}}
    comp = {"blocks": [b]}
    if not elevator:
        comp["towers"] = [belfry([0.0, round(-d / 2 + 1.8, 2)], sum(st) + 0.6, w=2.2)]
    return w, d, comp


def precinct_station():
    """A precinct station house: two storeys over a raised basement, the desk and the court
    on the principal floor, the lockup in the basement behind barred windows."""
    w, d = 15.0, 24.0
    st = [2.4, 4.6, 4.2]
    front = {"bays": {"n": 5, "margin": 1.9},
             "storeys": [FLAT(0.9, 0.9, 1.0, "none"), ROUND(1.15, 3.0, 1.0, "arch"), SEG(1.1, 2.7, 0.9, "cornice")],
             "override": [{"bays": [2], "storeys": [1], "kind": "door_round", "w": 1.8, "h": 3.6, "sill": 0.0, "hood": "arch"},
                          {"bays": [2], "storeys": [0], "kind": "blank"}],
             "pilasters": [{"s": 0.4, "w": 0.8, "proj": 0.15}, {"s": w - 0.4, "w": 0.8, "proj": 0.15}]}
    sides = {"bays": {"n": 6, "margin": 2.0}, "storeys": [FLAT(0.8, 0.8, 1.1, "none"), SEG(1.0, 2.8, 1.0, "cornice"), SEG(1.0, 2.5, 0.9, "cornice")]}
    b = {"name": "the station house: the lockup below, the desk and the police court over it", "box": box(w, d), "storeys": st,
         "wall": "brick_red", "trim": "stone_trim", "rustic_storeys": 1, "water_table": 0.3, "belts": [1, 2],
         "quoins": True, "cornice": {"kind": "bracketed", "proj": 0.7, "brackets": 0.7},
         "roof": {"kind": "flat", "covering": "tin"}, "parapet": 0.9,
         "faces": {"S": front, "E": sides, "W": sides, "N": {"bays": {"n": 4, "margin": 2.2}, "storeys": sides["storeys"]}}}
    comp = {"blocks": [b], "steps": [{"face": "S", "s": w / 2, "w": 3.0, "rise": 1.2, "run": 1.8}],
            "flagpoles": [{"at": [0.0, round(-d / 2 + 1.0, 2), sum(st)], "h": 8.0, "flag": [2.6, 1.6], "wave": "us_flag_37_star", "toward": [0.7, 0.7]}]}
    return w, d, comp


def substation():
    """A sub-station on the city's edge: a two-storey frame house with the lockup at the back."""
    w, d = 8.6, 14.0
    st = [3.4, 3.0]
    b = {"name": "the sub-station house", "box": box(w, d), "storeys": st, "wall": "clapboard", "trim": "wood_trim",
         "cornice": {"kind": "light", "proj": 0.3, "material": "wood_trim"},
         "roof": {"kind": "gable", "h": 3.2, "eave": 0.45, "covering": "shingle", "ridge": "y"},
         "faces": {"S": {"bays": {"at": [1.9, 4.3, 6.7]},
                         "storeys": [FLAT(0.9, 1.9, 0.8, "cornice"), FLAT(0.85, 1.7, 0.8, "cornice")],
                         "override": [{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 1.1, "h": 2.4, "sill": 0.3, "hood": "cornice"}]},
                   "E": {"bays": {"n": 3, "margin": 2.4}, "storeys": [FLAT(0.85, 1.8, 0.9), FLAT(0.85, 1.6, 0.8)]},
                   "W": {"bays": {"n": 3, "margin": 2.4}, "storeys": [FLAT(0.85, 1.8, 0.9), FLAT(0.85, 1.6, 0.8)]},
                   "N": {"bays": {"at": [w / 2]}, "storeys": [FLAT(0.5, 0.5, 1.6), FLAT(0.85, 1.6, 0.8)]}}}
    comp = {"blocks": [b], "tint": {"clapboard": [0.82, 0.80, 0.72]},
            "steps": [{"face": "S", "s": 4.3, "w": 1.6, "rise": 0.6, "run": 1.0}],
            "chimneys": [{"at": [0.0, 1.0], "z0": 7.6, "h": 1.4, "w": 0.6, "d": 0.6, "material": "brick_wall", "cap": True, "cap_material": "brick_wall"}]}
    return w, d, comp


def bridewell():
    """The old Bridewell's wooden buildings (Andreas): a long two-storey cell house of rough
    boards behind the keeper's frame house on Fifth Avenue."""
    w, d = 12.0, 40.0
    keeper = {"name": "the keeper's house and office on the avenue", "box": box(12.0, 9.0, -6.0, -20.0), "storeys": [3.3, 3.0],
              "wall": "clapboard_bare", "trim": "wood_trim", "cornice": {"kind": "light", "proj": 0.3, "material": "wood_trim"},
              "roof": {"kind": "gable", "h": 3.0, "eave": 0.4, "covering": "shingle", "ridge": "x"},
              "faces": {"S": {"bays": {"at": [2.0, 4.6, 7.4, 10.0]}, "storeys": [FLAT(0.9, 1.9, 0.8), FLAT(0.85, 1.6, 0.8)],
                              "override": [{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 1.1, "h": 2.3, "sill": 0.2, "hood": "none"}]},
                        "E": {"bays": {"n": 2, "margin": 2.5}, "storeys": [FLAT(0.85, 1.8, 0.9), FLAT(0.85, 1.6, 0.8)]},
                        "W": {"bays": {"n": 2, "margin": 2.5}, "storeys": [FLAT(0.85, 1.8, 0.9), FLAT(0.85, 1.6, 0.8)]},
                        "N": "blank"}}
    cells = {"name": "the cell house: rough boards, small high barred windows", "box": box(10.0, 30.0, -5.0, -11.0), "storeys": [3.2, 3.0],
             "wall": "boards", "trim": "wood_trim", "cornice": {"kind": "light", "proj": 0.2, "material": "wood_trim"},
             "roof": {"kind": "gable", "h": 2.6, "eave": 0.35, "covering": "shingle", "ridge": "y"},
             "faces": {"E": {"bays": {"n": 9, "margin": 1.8}, "storeys": [FLAT(0.5, 0.6, 2.0), FLAT(0.5, 0.6, 1.9)]},
                       "W": {"bays": {"n": 9, "margin": 1.8}, "storeys": [FLAT(0.5, 0.6, 2.0), FLAT(0.5, 0.6, 1.9)]},
                       "N": {"bays": {"at": [5.0]}, "storeys": [{"kind": "door_flat", "w": 1.2, "h": 2.3, "sill": 0.0, "hood": "none"}, None]},
                       "S": "blank"}}
    comp = {"blocks": [keeper, cells],
            "chimneys": [{"at": [3.5, -15.5], "z0": 6.3, "h": 1.3, "w": 0.6, "d": 0.6, "material": "brick_wall", "cap": True, "cap_material": "brick_wall"}]}
    return w, d, comp


def _hospital_block(name, bx, st, wall="brick_red", roof=None, n_front=5, n_side=5, door=True, mat_trim="stone_trim"):
    fs = [SEG(1.05, min(2.6, h - 1.3), 0.9, "cornice") for h in st]
    front = {"bays": {"n": n_front, "margin": 1.8}, "storeys": fs}
    if door:
        front["override"] = [{"bays": [n_front // 2], "storeys": [0], "kind": "door_round", "w": 1.7, "h": min(3.3, st[0] - 0.2), "sill": 0.0, "hood": "arch"}]
    side = {"bays": {"n": n_side, "margin": 1.8}, "storeys": fs}
    return {"name": name, "box": bx, "storeys": st, "wall": wall, "trim": mat_trim, "water_table": 0.4, "belts": [1],
            "cornice": {"kind": "bracketed", "proj": 0.6, "brackets": 0.6},
            "roof": roof or {"kind": "hip", "h": 2.6, "eave": 0.5, "covering": "slate"},
            "faces": {"S": front, "E": side, "W": side, "N": {"bays": {"n": n_front, "margin": 1.8}, "storeys": fs}}}


def county_hospital():
    """Andreas: 'the main building seventy feet long by fifty-five feet wide and four stories
    high, with a wing on the south side sixty-three feet long by sixty feet wide'. The front is
    the main building's long side to Eighteenth Street... here laid to Arnold Street."""
    mw, md = 70 * FT, 55 * FT          # 21.3 x 16.8
    ww, wd = 60 * FT, 63 * FT          # 18.3 across x 19.2 long
    main = _hospital_block("the main building, four storeys (Andreas: 70 x 55 ft)", box(mw, md, -mw / 2, -md / 2),
                           [4.3, 4.0, 4.0, 3.8], n_front=7, n_side=5)
    wing = _hospital_block("the wing (Andreas: 63 x 60 ft)", box(ww, wd, -ww / 2, md / 2), [4.3, 4.0, 3.8],
                           n_front=5, n_side=6, door=False)
    wing["faces"]["S"] = "none"
    comp = {"blocks": [main, wing],
            "towers": [{"name": "the cupola over the main building", "at": [0.0, 0.0], "z0": 16.1 + 2.6, "plan": "square",
                        "wall": "brick_red", "stages": [{"w": 3.2, "h": 2.6, "openings": {"kind": "round", "w": 0.9, "h": 1.7, "sill": 0.5, "hood": "none", "count": 1}, "cornice": True, "cornice_proj": 0.3}],
                        "cap": {"kind": "dome", "h": 1.8, "covering": "tin"}, "finial": 0.8}],
            "steps": [{"face": "S", "s": mw / 2, "w": 3.0, "rise": 0.9, "run": 1.4}]}
    return mw, md + wd, comp, (0.0, wd / 2)   # centre offset of the whole


def mercy_hospital():
    """The north wing (the old St. Agnes Academy, 1864) and the central building and south wing
    of 1869, room for three hundred patients (Andreas). The front looks east to Calumet; built
    here with the front S and the wings W and E of the centre."""
    cw, cd = 18.0, 20.0
    ww, wd = 16.0, 18.0
    centre = _hospital_block("the central building of 1869", box(cw, cd, -cw / 2, -cd / 2), [4.4, 4.2, 4.0, 3.8],
                             roof={"kind": "mansard", "h": 4.0, "covering": "slate", "dormers": {"n": 4}}, n_front=5, n_side=5)
    left = _hospital_block("the 1864 wing (the old St. Agnes Academy)", box(ww, wd, -cw / 2 - ww, -cd / 2 + 1.0), [4.2, 4.0, 3.8], n_front=4, n_side=4, door=False)
    right = _hospital_block("the 1869 wing", box(ww, wd, cw / 2, -cd / 2 + 1.0), [4.2, 4.0, 3.8], n_front=4, n_side=4, door=False)
    left["faces"]["E"] = "none"; right["faces"]["W"] = "none"
    comp = {"blocks": [centre, left, right],
            "towers": [{"name": "the cupola over the centre", "at": [0.0, 0.0], "z0": 16.4 + 4.0, "plan": "square", "wall": "brick_red",
                        "stages": [{"w": 3.4, "h": 3.0, "openings": {"kind": "round", "w": 1.0, "h": 2.0, "sill": 0.5, "hood": "none", "count": 1}, "cornice": True, "cornice_proj": 0.3}],
                        "cap": {"kind": "dome", "h": 2.0, "covering": "tin"}, "finial": 1.2}],
            "steps": [{"face": "S", "s": cw / 2, "w": 3.2, "rise": 1.0, "run": 1.5}]}
    return cw + 2 * ww, cd, comp, (0.0, 0.0)


def house_hospital(storeys=3, w=9.5, d=18.0, mansard=False):
    st = [4.0, 3.8, 3.5][:storeys]
    roof = {"kind": "mansard", "h": 3.4, "covering": "slate", "dormers": {"n": 2}} if mansard else {"kind": "flat", "covering": "tin"}
    b = _hospital_block("the house", box(w, d), st, roof=roof, n_front=3, n_side=5)
    b["parapet"] = 0 if mansard else 0.5
    comp = {"blocks": [b], "steps": [{"face": "S", "s": w / 2, "w": 1.8, "rise": 1.0, "run": 1.3}]}
    return w, d, comp, (0.0, 0.0)


def jewish_hospital():
    """Andreas: 'of red brick, two-and-a-half stories high, eighty feet front by forty feet deep'."""
    w, d = 80 * FT, 40 * FT
    b = _hospital_block("the hospital: red brick, two storeys and a half (Andreas: 80 x 40 ft)", box(w, d), [4.2, 4.0],
                        roof={"kind": "mansard", "h": 3.4, "covering": "slate", "dormers": {"n": 6}}, n_front=9, n_side=4)
    comp = {"blocks": [b], "steps": [{"face": "S", "s": w / 2, "w": 2.6, "rise": 1.1, "run": 1.4}]}
    return w, d, comp, (0.0, 0.0)


def alexian_hospital():
    w, d = 21.0, 15.0
    b = _hospital_block("the hospital, enlarged about 1869", box(w, d), [4.0, 3.8, 3.6],
                        roof={"kind": "gable", "h": 4.0, "eave": 0.5, "covering": "slate", "ridge": "x"}, n_front=7, n_side=4)
    comp = {"blocks": [b], "towers": [{"name": "the chapel's bell-cote over the front", "at": [0.0, round(-d / 2 + 0.8, 2)], "z0": 11.4, "plan": "square",
                                       "wall": "brick_red", "stages": [{"w": 1.8, "h": 4.6, "openings": {"kind": "round", "w": 0.7, "h": 1.5, "sill": 2.6, "hood": "none", "count": 1}, "cornice": True, "cornice_proj": 0.15}],
                                       "cap": {"kind": "pyramid", "h": 2.2, "covering": "slate"}, "finial": 0.9}],
            "steps": [{"face": "S", "s": w / 2, "w": 2.0, "rise": 0.9, "run": 1.2}]}
    return w, d, comp, (0.0, 0.0)


def lake_hospital():
    """Andreas: 'a main building, two stories and basement, forty-eight by twenty-four feet, and
    two wings, each one story and basement, of thirty-two by sixty feet'; of wood, reconstructed."""
    mw, md = 48 * FT, 24 * FT
    ww, wd = 32 * FT, 60 * FT
    main = {"name": "the main building (Andreas: 48 x 24 ft, two storeys and basement)", "box": box(mw, md, -mw / 2, -md / 2),
            "storeys": [1.8, 3.4, 3.2], "wall": "clapboard", "trim": "wood_trim",
            "cornice": {"kind": "light", "proj": 0.35, "material": "wood_trim"},
            "roof": {"kind": "hip", "h": 2.6, "eave": 0.45, "covering": "shingle"},
            "faces": {"S": {"bays": {"n": 5, "margin": 1.6}, "storeys": [FLAT(0.7, 0.6, 0.9), FLAT(0.9, 2.0, 0.8, "cornice"), FLAT(0.9, 1.9, 0.8, "cornice")],
                            "override": [{"bays": [2], "storeys": [1], "kind": "door_flat", "w": 1.2, "h": 2.5, "sill": 0.2, "hood": "cornice"}]},
                      "N": {"bays": {"n": 5, "margin": 1.6}, "storeys": [FLAT(0.7, 0.6, 0.9), FLAT(0.9, 2.0, 0.8), FLAT(0.9, 1.9, 0.8)]},
                      "E": "none", "W": "none"}}
    def wing(x0, name):
        return {"name": name, "box": box(ww, wd, x0, -md / 2 + 1.0), "storeys": [1.8, 3.6], "wall": "clapboard", "trim": "wood_trim",
                "cornice": {"kind": "light", "proj": 0.3, "material": "wood_trim"},
                "roof": {"kind": "gable", "h": 2.4, "eave": 0.4, "covering": "shingle", "ridge": "y"},
                "faces": {"S": {"bays": {"n": 2, "margin": 2.4}, "storeys": [FLAT(0.7, 0.6, 0.9), FLAT(0.9, 2.2, 0.8)]},
                          "N": {"bays": {"n": 2, "margin": 2.4}, "storeys": [FLAT(0.7, 0.6, 0.9), FLAT(0.9, 2.2, 0.8)]},
                          "E": {"bays": {"n": 7, "margin": 1.8}, "storeys": [FLAT(0.7, 0.6, 0.9), FLAT(0.9, 2.2, 0.8)]},
                          "W": {"bays": {"n": 7, "margin": 1.8}, "storeys": [FLAT(0.7, 0.6, 0.9), FLAT(0.9, 2.2, 0.8)]}}}
    comp = {"blocks": [main, wing(-mw / 2 - ww, "the west ward wing (Andreas: 32 x 60 ft, one storey and basement)"),
                       wing(mw / 2, "the east ward wing (Andreas: 32 x 60 ft, one storey and basement)")],
            "tint": {"clapboard": [0.80, 0.78, 0.70]}}
    return mw + 2 * ww, wd, comp, (0.0, (wd - md) / 2 - 1.0 + 0.0)


def infirmary():
    """Andreas: 'a large two-story wooden building' moved onto the lot in 1864, 'soon after
    raised' (a storey added under it)."""
    w, d = 11.0, 16.0
    st = [3.4, 3.4, 3.1]
    b = {"name": "the infirmary: a two-storey frame house, raised", "box": box(w, d), "storeys": st, "wall": "clapboard", "trim": "wood_trim",
         "cornice": {"kind": "light", "proj": 0.4, "material": "wood_trim"},
         "roof": {"kind": "gable", "h": 3.4, "eave": 0.45, "covering": "shingle", "ridge": "y"},
         "faces": {"S": {"bays": {"n": 4, "margin": 1.7}, "storeys": [FLAT(0.9, 1.9, 0.8, "cornice")] * 3,
                         "override": [{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 1.1, "h": 2.4, "sill": 0.2, "hood": "cornice"}]},
                   "E": {"bays": {"n": 4, "margin": 2.0}, "storeys": [FLAT(0.85, 1.8, 0.8)] * 3},
                   "W": {"bays": {"n": 4, "margin": 2.0}, "storeys": [FLAT(0.85, 1.8, 0.8)] * 3},
                   "N": {"bays": {"n": 3, "margin": 2.0}, "storeys": [FLAT(0.85, 1.8, 0.8)] * 3}}}
    comp = {"blocks": [b], "tint": {"clapboard": [0.84, 0.82, 0.75]},
            "steps": [{"face": "S", "s": 4.0, "w": 1.6, "rise": 0.6, "run": 1.0}]}
    return w, d, comp, (0.0, 0.0)


def marine_hospital():
    """The 1852 Marine Hospital: a three-storey brick block with a cupola (reconstructed: no
    picture or measure of it is read)."""
    w, d = 30.0, 18.0
    b = _hospital_block("the Marine Hospital", box(w, d), [4.2, 4.0, 3.8],
                        roof={"kind": "hip", "h": 3.0, "eave": 0.6, "covering": "tin"}, n_front=9, n_side=5)
    comp = {"blocks": [b], "towers": [{"name": "the cupola", "at": [0.0, 0.0], "z0": 12.0 + 3.0, "plan": "square", "wall": "brick_red",
                                       "stages": [{"w": 3.0, "h": 2.8, "openings": {"kind": "round", "w": 0.9, "h": 1.8, "sill": 0.5, "hood": "none", "count": 1}, "cornice": True, "cornice_proj": 0.3}],
                                       "cap": {"kind": "dome", "h": 1.8, "covering": "tin"}, "finial": 0.8}],
            "steps": [{"face": "S", "s": w / 2, "w": 3.0, "rise": 1.1, "run": 1.5}]}
    return w, d, comp, (0.0, 0.0)


def form(kind):
    """(width, depth, composition, centre offset of the footprint's middle from the frame's)."""
    w, d, c, off = _form(kind)
    for k, st in enumerate(c.get("steps") or []):
        if "s" in st:   # the generator's flight: n risers of ~0.17 m between s0 and s1 on block 0's face
            n = max(1, round(st["rise"] / 0.17))
            c["steps"][k] = {"block": 0, "face": st["face"], "s0": round(st["s"] - st["w"] / 2, 2),
                             "s1": round(st["s"] + st["w"] / 2, 2), "n": n, "rise": round(st["rise"] / n, 3),
                             "tread": round(st["run"] / n, 3)}
    for b in c["blocks"]:
        dm = (b.get("roof") or {}).get("dormers")
        if isinstance(dm, dict) and "n" in dm:   # n dormers evenly along the front and the back
            x0, y0, x1, y1 = b["box"]
            L, k = x1 - x0, dm["n"]
            at = [round((i + 0.5) * L / k, 2) for i in range(k)]
            spec = {"kind": "arched", "w": 1.2, "h": 2.0, "body": "wood_trim", "at": at}
            b["roof"]["dormers"] = {"S": dict(spec), "N": dict(spec)}
    return w, d, c, off


def _form(kind):
    if kind == "engine":
        w, d, c = engine_house(1); return w, d, c, (0.0, 0.0)
    if kind == "engine_ladder":
        w, d, c = engine_house(2); return w, d, c, (0.0, 0.0)
    if kind == "engine_hose":
        w, d, c = engine_house(2, hose=True); return w, d, c, (0.0, 0.0)
    if kind == "ladder":
        w, d, c = engine_house(1); c["blocks"][0]["box"] = box(9.0, 26.0); return 9.0, 26.0, _ladder(c), (0.0, 0.0)
    if kind == "hose":
        w, d, c = hose_house(); return w, d, c, (0.0, 0.0)
    if kind == "hose_elevator":
        w, d, c = hose_house(True); return w, d, c, (0.0, 0.0)
    if kind == "precinct":
        w, d, c = precinct_station(); return w, d, c, (0.0, 0.0)
    if kind == "substation":
        w, d, c = substation(); return w, d, c, (0.0, 0.0)
    if kind == "bridewell":
        w, d, c = bridewell(); return w, d, c, (0.0, 0.0)
    return {"county_hospital": county_hospital, "mercy": mercy_hospital, "house_hospital": house_hospital,
            "jewish": jewish_hospital, "alexian": alexian_hospital, "lake_hospital": lake_hospital,
            "infirmary": infirmary, "marine": marine_hospital}[kind]()


def _ladder(c):
    """A truck house: the engine house's form, a little wider and deeper for the long ladder truck."""
    b = c["blocks"][0]
    b["name"] = "the truck house: the long ladder truck's floor and the company's rooms over it"
    b["faces"]["S"]["bays"] = {"at": [4.5]}
    b["faces"]["S"]["storeys"][1]["bays"] = {"at": [1.7, 4.5, 7.3]}
    b["faces"]["S"]["pilasters"] = [{"s": 0.35, "w": 0.7, "proj": 0.12}, {"s": 8.65, "w": 0.7, "proj": 0.12}]
    b["faces"]["N"]["bays"] = {"at": [4.5]}
    c["towers"][0]["at"] = [0.0, -10.8]
    c["chimneys"][0]["at"] = [3.6, 11.0]
    return c
