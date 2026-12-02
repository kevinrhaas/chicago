"""T-3000: a mansard's deck dressed as 1801 Prairie's is in J. W. Taylor's photograph.

TICKET T-3000 (piece 3 of T-2540). Taylor's c. 1895 print of the Kimball house shows the
main mansard's steep faces stopping at a curb, and on the curb, all along the two faces the
camera sees, a rail of pierced iron cresting about 0.55 m high; a tall turned finial stands
at the front's north corner on a small slated pyramid the curb's corner rises into, and a
second, plainer one at the front's south end. The record names this as its mansard's
`deck` (k01_frontage_params resolves it through `resolve` here), and this module builds it
on the K05 mansard k01_frontage.roof already raises:

  dress()     after the K05 union: each corner hood, a slated pyramid in the lower faces'
              slate standing on the deck's corner, its outer faces on the curb's lines; the K10 kit's iron cresting (`k10.cresting.iron_ridge`, its posts,
              bars, scrolls and spears) along each side of the curb, `inset_m` onto the deck
              and its base bar let into it, stretched to the record's height and stopped short
              of every corner; and a turned finial at every corner, on a hood's apex where one
              stands and on the deck where none does

The cresting's pattern is the kit's, not the print's (whose panels read only as a dense
pierced band at this scale), and the finials' turnings are this module's: docs/LIBERTIES.md
L-kimball-1801-deck-cresting-3000 says which numbers are read and which are reconstructed.
"""

from __future__ import annotations

import math
import random

#: the curb's four corners, by the two K01 faces that meet at each
CORNERS = ("street_south", "street_north", "rear_south", "rear_north")
CRESTING = "k10.cresting.iron_ridge"
SIDES = ("south", "north", "street", "rear")
HOOD_INSET_M = 0.02        # a hood's base stands this far inside the curb's lines
HOOD_FOOT_M = 0.05         # a hood's foot stands this far under the curb, buried in the roof
CORNER_CLEAR_M = 0.05      # the cresting stops this far short of a hood's base
CROSS_CLEAR_M = 0.1        # ... and this far short of a pavilion's cross roof (T-1890)
FINIAL_CLEAR_M = 0.12      # ... and this far short of a plain finial's turning
FINIAL_INSET_M = 0.15      # a plain finial stands this far inside both curb lines
WALL_CLEAR_M = 0.03        # T-3384: the cresting stops this far short of a wall carried up through the roof
LET_IN_M = 0.03            # a finial's foot let into what carries it
#: T-3634: a crenellated cresting's bounds, (least, most, default) where a record may size it:
#: its merlons' width, their centres and their rise over the band, and the band's least depth,
#: the least crenel between two merlons, the plate's thickness and its foot let into the deck
CRENEL = {"height_m": (0.15, 1.0), "merlon_m": (0.08, 0.4, 0.15), "pitch_m": (0.2, 1.0, 0.34),
          "rise_m": (0.04, 0.3, 0.09), "band_m": 0.05, "gap_m": 0.06, "plate_m": 0.035, "let_in_m": 0.03}
FINIAL_SEGS = 12
#: a finial's turning, (r, y) as fractions of its radius and height: a collar on the
#: foot, a vase, a ball between two rings, a waisted neck, a bulb, then the spike
FINIAL = ((0.0, 0.0), (0.9, 0.0), (0.9, 0.04), (0.55, 0.07), (0.5, 0.14), (1.0, 0.22), (1.0, 0.26),
          (0.45, 0.31), (0.4, 0.38), (0.8, 0.43), (0.8, 0.47), (0.4, 0.52), (0.3, 0.6), (0.65, 0.65),
          (0.3, 0.71), (0.12, 0.75), (0.06, 0.94), (0.0, 1.0))


class ParamError(ValueError):
    pass


def resolve(deck: dict, m: dict, depth: float, width: float, overhang: float, pitch: float,
            chimneys, bays=()) -> dict:
    """The record's `mansard.deck`, bounded. `m` is the resolved mansard (its curb), `pitch`
    the deck's (roof_pitch_deg). Returns what dress() builds from."""
    crown = m.get("crown")
    # T-3713: a mansard crown over a street pavilion (2115's, the Armour photograph's tower)
    # stands through the curb as a hipped one does, and the cresting stops short of it alike;
    # a crown over a stretch of the front (`over_front`) is still refused
    if crown and crown.get("form", "mansard") not in ("hip", "mansard") or crown and "over_bay" not in crown:
        raise ParamError("mansard.deck dresses a mansard's own deck; a crown over a stretch of the front "
                         "stands on it (a crown over a pavilion may: the cresting stops short of it)")
    run = m["lower_rise_m"] / math.tan(math.radians(m["lower_pitch_deg"]))
    # T-1890: a leaned street face stands the street curb its own run in
    u0, u1 = -overhang + run, depth + overhang - m.get("street_run_m", run)
    v0, v1 = -overhang + run, width + overhang - run
    # T-3384: the deck runs on to a side wall carried up through the roof, to the wall's inner face
    walled = {e["wall"]: e for e in m.get("walled_ends", [])}
    # (on a party wall the railing runs on over the wall to the line, where the neighbour's meets it,
    # in front of the stack on the wall, as Chicagology's photograph shows it)
    if "south" in walled:
        v0 = 0.0 if walled["south"]["party"] else walled["south"]["thickness_m"]
    if "north" in walled:
        v1 = width - (0.0 if walled["north"]["party"] else walled["north"]["thickness_m"])
    out = {"curb": [round(x, 4) for x in (u0, u1, v0, v1)], "curb_m": m["curb_m"],
           "deck_pitch_deg": pitch, **({"walled": sorted(walled)} if walled else {}),
           **({"party": sorted(w for w, e in walled.items() if e["party"])} if walled else {})}
    cr = deck.get("cresting")
    if cr is not None:
        h, ins = float(cr["height_m"]), float(cr.get("inset_m", 0.08))
        # T-3634: a crenellated cresting (2017's) is a low band, under the kit's least iron
        lo = CRENEL["height_m"][0] if cr.get("pattern") == "crenellated" else 0.3
        if not lo <= h <= 1.0 or not 0.03 <= ins <= 0.3:
            raise ParamError(f"mansard.deck.cresting: {lo}-1.0 m high, 0.03-0.3 m inside the curb")
        out["cresting"] = {"variant": CRESTING, "height_m": h, "inset_m": ins}
        # T-2964: on the curb's sides a picture shows it on (1816's street and north; its south
        # curb stands behind the flank bay's own crowned deck), all four by default
        sd = cr.get("sides")
        if sd is not None:
            if not sd or set(sd) - set(SIDES) or len(set(sd)) != len(sd):
                raise ParamError(f"mansard.deck.cresting.sides: some of {', '.join(SIDES)}, once each")
            out["cresting"]["sides"] = list(sd)
        # T-1881 (2026-11-02): or one rail round the deck and the decks of the K08 sections whose
        # mansards are joined to it (1729's: one curb and one rail over every section in the
        # Detroit print), a finial at each of the joined curb's corners (dress_joined)
        if cr.get("joined") is not None:
            if cr["joined"] is not True or sd is not None or cr.get("painted") is not None:
                raise ParamError("mansard.deck.cresting.joined: true, round the whole joined curb (no sides, iron)")
            out["cresting"]["joined"] = True
        # T-1871: or the kit's pattern in the eave's painted timber, not iron (1700-1706's
        # deck railing, a white fret in Chicagology's photograph)
        if cr.get("painted") is not None:
            if cr["painted"] is not True:
                raise ParamError("mansard.deck.cresting.painted: true, or leave it out for the iron")
            out["cresting"]["painted"] = True
        # T-3384: or not the kit's pattern but the photograph's own painted fret (1700-1706's,
        # k01_mansard_walled.fret_pieces), in panels about `panel_m` between posts
        if cr.get("pattern") == "crenellated":
            # T-3634: or a row of square merlons on a solid band, in iron (2017's, Chicagology's
            # photograph: blocks about 0.15 m wide at about 0.34 m centres along the curb)
            if cr.get("painted") is not None or cr.get("joined") or cr.get("panel_m") is not None:
                raise ParamError("mansard.deck.cresting.pattern: crenellated is iron, on the deck's own sides")
            mw, pt, rs = (float(cr.get(k, CRENEL[k][2])) for k in ("merlon_m", "pitch_m", "rise_m"))
            for k, x in (("merlon_m", mw), ("pitch_m", pt), ("rise_m", rs)):
                if not CRENEL[k][0] <= x <= CRENEL[k][1]:
                    raise ParamError(f"mansard.deck.cresting.{k} {x}: {CRENEL[k][0]}-{CRENEL[k][1]} m")
            if pt < mw + CRENEL["gap_m"] or rs > h - CRENEL["band_m"]:
                raise ParamError(f"mansard.deck.cresting: merlons {mw} m wide at {pt} m centres leave a "
                                 f"{CRENEL['gap_m']} m crenel, and rise {rs} m over a band at least "
                                 f"{CRENEL['band_m']} m deep in its {h} m")
            out["cresting"].update({"pattern": "crenellated", "merlon_m": mw, "pitch_m": pt, "rise_m": rs})
        elif any(cr.get(k) is not None for k in ("merlon_m", "pitch_m", "rise_m")):
            raise ParamError("mansard.deck.cresting.merlon_m, pitch_m and rise_m size a crenellated cresting")
        elif cr.get("pattern") is not None:
            if cr["pattern"] != "fret" or cr.get("painted") is not True or cr.get("joined"):
                raise ParamError("mansard.deck.cresting.pattern: fret, painted, on the deck's own sides")
            pm = float(cr.get("panel_m", 1.0))
            if not 0.6 <= pm <= 1.6:
                raise ParamError(f"mansard.deck.cresting.panel_m {pm}: 0.6-1.6 m between posts")
            out["cresting"]["pattern"] = "fret"
            out["cresting"]["panel_m"] = pm
        elif cr.get("panel_m") is not None:
            raise ParamError("mansard.deck.cresting.panel_m sizes a fret's panels (pattern: fret)")
    fn = deck.get("finials")
    if fn is not None:
        fh, fr = float(fn["height_m"]), float(fn["radius_m"])
        if not 0.8 <= fh <= 3.0 or not 0.05 <= fr <= 0.2:
            raise ParamError("mansard.deck.finials: 0.8-3.0 m high, 0.05-0.2 m in radius")
        out["finials"] = {"height_m": fh, "radius_m": fr}
    hd = deck.get("hoods")
    if hd is not None:
        at = list(hd["corners"])
        b, r = float(hd["base_m"]), float(hd["rise_m"])
        if not at or set(at) - set(CORNERS) or len(set(at)) != len(at):
            raise ParamError(f"mansard.deck.hoods.corners: some of {', '.join(CORNERS)}, once each")
        if not 0.5 <= b <= 1.6 or not 0.5 <= r <= 2.5 or b > min(u1 - u0, v1 - v0) / 3:
            raise ParamError("mansard.deck.hoods: a 0.5-1.6 m base, no more than a third of the deck, "
                             "rising 0.5-2.5 m")
        if not fn:
            raise ParamError("mansard.deck.hoods carry a finial each: name mansard.deck.finials")
        out["hoods"] = {"corners": at, "base_m": b, "rise_m": r}
    if not out.keys() & {"cresting", "finials"}:
        raise ParamError("mansard.deck names its cresting, its finials or both")
    # T-1894: a street dormer whose pediment rises over the curb stands through the street run's
    # line: the cresting stops CROSS_CLEAR_M short of its body either side (`dress`)
    over = [d for d in m.get("dormers", ()) if d.get("over_curb")]
    if over and "cresting" in out:
        out["dormer_gaps"] = sorted((round(float(d["along_m"]) - d["width_m"] / 2 - CROSS_CLEAR_M, 4),
                                     round(float(d["along_m"]) + d["width_m"] / 2 + CROSS_CLEAR_M, 4)) for d in over)
    if crown:
        # T-3562: a hipped crown over a pavilion (1815's, Chicagology's square-on print) stands
        # through the curb, and the cresting either side of it stops short of its slates
        if deck.get("hoods") or deck.get("cross_roof") or (out.get("cresting") or {}).get("joined"):
            raise ParamError("mansard.deck under a crown: no hoods, cross roof or joined rail")
        E = float(crown.get("eave_m", m["curb_m"] - m["lower_rise_m"]))
        out["crown"] = {"x": [crown["x0"] - crown["overhang_m"], crown["x1"] + crown["overhang_m"]],
                        "v": [-crown["z1"] - crown["overhang_m"], -crown["z0"] + crown["overhang_m"]],
                        "eave_m": E}
        if crown.get("form", "mansard") == "hip":
            out["crown"].update(ridge_m=crown["ridge_m"], pitch_deg=crown["pitch_deg"],
                                end_pitch_deg=crown["end_pitch_deg"])
        else:
            # T-3713: a mansard crown's lower faces, drawn in at its own pitch from the main
            # eave to its curb, are what the cresting's foot meets (its bulge is not followed:
            # CROSS_CLEAR_M stands the rail clear of a convex face's few centimetres)
            out["crown"].update(ridge_m=crown["curb_m"], pitch_deg=crown["lower_pitch_deg"],
                                end_pitch_deg=crown["lower_pitch_deg"])
        if crown.get("deck"):   # T-3713: the crown's own deck, dressed after the main one's (crown_dress)
            out["crown"]["deck"] = crown["deck"]
    if (out.get("cresting") or {}).get("joined") and (deck.get("hoods") or deck.get("cross_roof") or not fn):
        raise ParamError("mansard.deck.cresting.joined: a finial at every corner (finials), no hoods or cross roof")
    if deck.get("cross_roof"):
        out["cross_roof"] = _cross_roof(deck["cross_roof"], out, bays, depth)
    # a stack across the curb line would cut the rail: none may stand on it, but T-3634: a
    # stack on the cornice astride a side wall (2017's north stack, at the photograph's left
    # edge) stands through the side's curb, and that side's cresting stops either side of it
    for c in chimneys:
        sx, sz = c["plan_m"]
        lines = ((("v", u0, u1, None, v0, "south"),) if "south" not in walled else ()) + \
                ((("v", u0, u1, None, v1, "north"),) if "north" not in walled else ()) + \
                (("u", v0, v1, u0, None, None), ("u", v0, v1, u1, None, None))
        for along, lo, hi, cu, cv, side in lines:
            if cv is not None and abs(c["v_m"] - cv) < sz / 2 + 0.1 and lo < c["u_m"] < hi:
                if c.get("on_cornice") and lo + sx / 2 + 0.3 < c["u_m"] < hi - sx / 2 - 0.3:
                    out.setdefault("stack_gaps", {}).setdefault(side, []).append(
                        (round(c["u_m"] - sx / 2 - CROSS_CLEAR_M, 4), round(c["u_m"] + sx / 2 + CROSS_CLEAR_M, 4)))
                    continue
                raise ParamError(f"chimney at ({c['u_m']}, {c['v_m']}) stands on the curb at v {cv:.2f}")
            if cu is not None and abs(c["u_m"] - cu) < sx / 2 + 0.1 and lo < c["v_m"] < hi:
                raise ParamError(f"chimney at ({c['u_m']}, {c['v_m']}) stands on the curb at u {cu:.2f}")
    return out


def _cross_roof(c: dict, dk: dict, bays, depth: float) -> dict:
    """T-1890: a street-front pavilion's cross roof run back through the deck's corner (1801's
    south pavilion: the Taylor photograph and HABS photograph 1 both show its slated roof
    running back from behind the coped gable over the curb, to a finial on its ridge's end
    about 4.5 m behind the front, where the cresting along the front stops and the corner
    has no finial of its own). `over_bay` names the K08 shallow projection whose gable carries
    the roof (`roof.gable.behind`, k08_bays.Bay._gable_behind); its plan is read off the bay,
    in the curb's (u, v): its cheeks' v, its ridge's v and height, and its end's u."""
    u0, u1, v0, v1 = dk["curb"]
    b = next((x for x in bays if x["id"] == c.get("over_bay")), None)
    bh = (((b or {}).get("variant") or {}).get("roof") or {}).get("gable", {}).get("behind")
    if b is None or b["wall"] != "k01.wall.street_front" or not b["variant"].get("shallow") or not bh:
        raise ParamError(f"mansard.deck.cross_roof.over_bay {c.get('over_bay')!r}: a shallow projection on the "
                         f"street front whose gable carries a roof behind it (roof.gable.behind)")
    g = b["variant"]["roof"]["gable"]
    pts = b["variant"]["plan"]["points"]
    xl, xr = float(pts[1][0]), float(pts[2][0])
    il, ir = (float(x) for x in g.get("inset_m", (0.0, 0.0)))
    s = float(b["s_m"])
    lo, hi, mid = s + xl, s + xr, s + (xl + il + xr - ir) / 2
    end, ridge = depth - float(bh["run_back_m"]), float(bh["ridge_m"])
    if hi >= v1 and v0 < lo:
        corner = "street_north"
    elif lo <= v0 and hi < v1:
        corner = "street_south"
    else:
        raise ParamError("mansard.deck.cross_roof: the pavilion's roof runs back through one of the street "
                         "front's curb corners, and only one")
    if not (u0 + 1.0 <= end < u1 - 0.5 and ridge > dk["curb_m"]):
        raise ParamError(f"mansard.deck.cross_roof: its ridge stands over the curb's {dk['curb_m']} m and its end "
                         f"on the deck, 0.5 m or more behind the street curb at u {u1:.2f} (not u {end:.2f})")
    out = {"over_bay": b["id"], "corner": corner, "v_m": [round(lo, 4), round(hi, 4)],
           "ridge_v_m": round(mid, 4), "ridge_m": ridge, "end_u_m": round(end, 4)}
    if c.get("hood") is not None:
        out["hood"] = _cross_hood(c["hood"], dk, end, mid, ridge)
    return out


def _cross_hood(h: dict, dk: dict, end: float, mid: float, ridge: float) -> dict:
    """T-1890: the slated hood over a cross roof's ridge end (HABS photograph 1 of 1801: a
    small slated pyramid, its hips white-flashed, capping the end where the cross roof's
    ridge meets the deck, the finial on its apex; on the Taylor print it stands behind the
    ridge and only lifts the finial). A square `base_m` across, centred on the ridge's end,
    rising to `rise_m` over the ridge; its foot HOOD_FOOT_M under the deck's lowest point
    under it, so the deck behind and the cross roof's slopes in front bury it all round."""
    if set(h) - {"base_m", "rise_m", "flashing_m"}:
        raise ParamError(f"mansard.deck.cross_roof.hood takes base_m, rise_m and flashing_m, not {sorted(h)}")
    b, r = float(h["base_m"]), float(h["rise_m"])
    fl = float(h.get("flashing_m", 0.0))
    u0, u1, v0, v1 = dk["curb"]
    ua, ub, va, vb = end - b / 2, end + b / 2, mid - b / 2, mid + b / 2
    if not 0.5 <= b <= 1.6 or not 0.3 <= r <= 2.0 or not (fl == 0.0 or 0.03 <= fl <= 0.12):
        raise ParamError("mansard.deck.cross_roof.hood: a 0.5-1.6 m base rising 0.3-2.0 m over the ridge, "
                         "its hips' flashing 0.03-0.12 m a side (or none)")
    if not (u0 + HOOD_INSET_M <= ua and ub <= u1 - HOOD_INSET_M and v0 + HOOD_INSET_M <= va
            and vb <= v1 - HOOD_INSET_M):
        raise ParamError(f"mansard.deck.cross_roof.hood: its {b} m base on the ridge's end stands inside the "
                         f"curb, {HOOD_INSET_M} m or more from each of its lines")
    low = min(ua - u0, u1 - ub, va - v0, v1 - vb)   # the base's corner nearest a curb line
    foot = dk["curb_m"] + low * math.tan(math.radians(dk["deck_pitch_deg"])) - HOOD_FOOT_M
    return {"base_m": b, "rise_m": r, "flashing_m": fl, "u_m": [round(ua, 4), round(ub, 4)],
            "v_m": [round(va, 4), round(vb, 4)], "foot_m": round(foot, 4), "apex_m": round(ridge + r, 4)}


def _corner(dk, name):
    """A corner's (u, v) on the curb and the inward signs (su, sv) along u and v."""
    u0, u1, v0, v1 = dk["curb"]
    face, side = name.split("_")
    u, su = (u1, -1.0) if face == "street" else (u0, 1.0)
    v, sv = (v0, 1.0) if side == "south" else (v1, -1.0)
    return u, v, su, sv


def crown_gap(dk, along, at, y):
    """T-3562: where a hipped crown (k01_frontage_params._hip_crown), or (T-3713) a mansard
    crown's lower faces (k01_frontage_params._mansard_crown), stands through a cresting
    line at `at` (a v along u, or a u along v), the stretch of that line its slates cover at
    the cresting's foot `y`, widened CROSS_CLEAR_M each side; None where it stands clear. The
    crown's section at `y` is its fascia's rectangle drawn in by its pitches: the sides and
    the back end at `pitch_deg`, the street end at `end_pitch_deg`."""
    c = dk.get("crown")
    if not c or y >= c["ridge_m"]:
        return None
    rise = max(y - c["eave_m"], 0.0)
    ds, de = rise / math.tan(math.radians(c["pitch_deg"])), rise / math.tan(math.radians(c["end_pitch_deg"]))
    ua, ub = c["x"][0] + ds, c["x"][1] - de
    va, vb = c["v"][0] + ds, c["v"][1] - ds
    if ub <= ua or vb <= va:
        return None
    (lo, hi), (ca, cb) = ((ua, ub), (va, vb)) if along == "u" else ((va, vb), (ua, ub))
    if not ca < at < cb:
        return None
    return (lo - CROSS_CLEAR_M, hi + CROSS_CLEAR_M)


def deck_y(dk, inset):
    """The deck's surface `inset` inside the curb (both its slopes rise alike from the curb)."""
    return dk["curb_m"] + inset * math.tan(math.radians(dk["deck_pitch_deg"]))


def hoods(a, dk, conf):
    """Each corner hood: four slated faces rising from a square on the deck's corner, its outer
    edges HOOD_INSET_M inside the curb's lines, to the apex `rise_m` over the curb. Its foot
    is HOOD_FOOT_M under the curb, so the deck and the lower faces bury it all round. Laid as
    faces of their own rather than joined into the K05 union: the hood stands astride the
    deck's hip, and K05's roof graph would read the hood's inner hip and the deck's as one."""
    hd = dk.get("hoods")
    xh = (dk.get("cross_roof") or {}).get("hood")
    if xh:
        _cross_hood_faces(a, dk, xh, conf)
    if not hd:
        return
    from .k01_frontage import _cross, _sub, _unit
    b, r = hd["base_m"], hd["rise_m"]
    mat = "mansard_slate" if a.fabric.get("mansard_slate") else "slate_covering"
    for name in hd["corners"]:
        u, v, su, sv = _corner(dk, name)
        ua, ub = sorted((u + su * HOOD_INSET_M, u + su * (HOOD_INSET_M + b)))
        va, vb = sorted((v + sv * HOOD_INSET_M, v + sv * (HOOD_INSET_M + b)))
        y0, apex = dk["curb_m"] - HOOD_FOOT_M, (( ua + ub) / 2, dk["curb_m"] + r, -(va + vb) / 2)
        seed = a.instance("k01.roof.deck_hood", "roof", {"base_m": b, "rise_m": r, "corner": name},
                          {"apex": apex})
        foot = [(ua, y0, -va), (ub, y0, -va), (ub, y0, -vb), (ua, y0, -vb)]
        for i in range(4):
            p, q = foot[i], foot[(i + 1) % 4]
            n = _unit(_cross(_sub(q, p), _sub(apex, p)))
            if n[1] < 0:
                p, q = q, p
                n = _unit(_cross(_sub(q, p), _sub(apex, p)))
            up = _unit(_sub(apex, ((p[0] + q[0]) / 2, y0, (p[2] + q[2]) / 2)))
            a.prim(mat).face([p, q, apex], n, a.basis(mat, p, _unit(_sub(q, p)), up, seed), conf)


def _cross_hood_faces(a, dk, xh, conf):
    """T-1890: the cross roof's hood (_cross_hood): four slated faces from its square foot to
    the apex over the ridge's end, laid as a corner hood's are, and along each hip a roll of
    pale zinc `flashing_m` down each face either side, a centimetre proud of the slate."""
    from .k01_frontage import _cross, _sub, _unit
    xr = dk["cross_roof"]
    (ua, ub), (va, vb), y0 = xh["u_m"], xh["v_m"], xh["foot_m"]
    apex = (xr["end_u_m"], xh["apex_m"], -xr["ridge_v_m"])
    mat = "mansard_slate" if a.fabric.get("mansard_slate") else "slate_covering"
    seed = a.instance("k01.roof.deck_hood", "roof", {"base_m": xh["base_m"], "rise_m": xh["rise_m"],
                                                      "corner": "cross_roof"}, {"apex": apex})
    foot = [(ua, y0, -va), (ub, y0, -va), (ub, y0, -vb), (ua, y0, -vb)]
    normals = []
    for i in range(4):
        p, q = foot[i], foot[(i + 1) % 4]
        n = _unit(_cross(_sub(q, p), _sub(apex, p)))
        if n[1] < 0:
            p, q = q, p
            n = _unit(_cross(_sub(q, p), _sub(apex, p)))
        normals.append(n)
        up = _unit(_sub(apex, ((p[0] + q[0]) / 2, y0, (p[2] + q[2]) / 2)))
        a.prim(mat).face([p, q, apex], n, a.basis(mat, p, _unit(_sub(q, p)), up, seed), conf)
    w = xh.get("flashing_m", 0.0)
    if not w:
        return
    zinc = "k04_zinc_sheet"
    for i in range(4):   # hip i runs from foot[i] up to the apex, between faces i-1 and i
        c = foot[i]
        along = _unit(_sub(apex, c))
        for n, far in ((normals[i - 1], foot[i - 1]), (normals[i], foot[(i + 1) % 4])):
            off = tuple(0.012 * x for x in n)
            side = _unit(_cross(n, along))
            if side[0] * (far[0] - c[0]) + side[1] * (far[1] - c[1]) + side[2] * (far[2] - c[2]) < 0:   # into the face, not off it
                side = tuple(-x for x in side)
            p0 = tuple(c[k] + off[k] for k in range(3))
            p1 = tuple(apex[k] + off[k] for k in range(3))
            q0 = tuple(p0[k] + w * side[k] for k in range(3))
            q1 = tuple(p1[k] + w * 0.3 * side[k] for k in range(3))   # narrowing up to the apex
            a.prim(zinc).face([p0, q0, q1, p1], n, a.basis(zinc, p0, along, side, seed), conf)


def _stretch(pieces, y0, s):
    """Stretch pieces upward from y0 by s, their normals turned to match (inverse transpose)."""
    for pc in pieces:
        m = pc.mesh
        m.pos = [(q[0], y0 + (q[1] - y0) * s, q[2]) for q in m.pos]
        nn = []
        for n in m.nrm:
            x, y, z = n[0], n[1] / s, n[2]
            ln = math.sqrt(x * x + y * y + z * z) or 1.0
            nn.append((x / ln, y / ln, z / ln))
        m.nrm = nn


def _turn(pieces, uc, zc):
    """Turn pieces built along X about the origin onto a run along Z: (x, y, z) -> (uc - z, y,
    zc + x), a rotation about the vertical, so winding and normals stay true."""
    for pc in pieces:
        m = pc.mesh
        m.pos = [(uc - q[2], q[1], zc + q[0]) for q in m.pos]
        m.nrm = [(-n[2], n[1], n[0]) for n in m.nrm]


def _cant_cut(p, dk, ins):
    """T-3186: where a canted corner's face crosses the cresting's lines, `ins` inside the curb:
    the side runs it stops ({side: (end, where)}), and the face's own run from the street
    side's line to the side wall's, as (u, v) points."""
    from .k01_frontage_params import cant_corner_plan
    plan = cant_corner_plan(p.cant_corner, p.depth_m, p.width_m)
    (fu, fv), _ = plan["ends"]
    nu, nv = plan["normal"]
    u0, u1, v0, v1 = dk["curb"]
    k = nu * fu + nv * fv + (u1 - p.depth_m) - ins     # the face's line, moved out to the curb, in
    north = p.cant_corner["corner"] == "north"
    us, vside = u1 - ins, (v1 - ins if north else v0 + ins)
    vs, uside = (k - nu * us) / nv, (k - nv * vside) / nu
    return {"stops": {"street": ("hi" if north else "lo", vs), ("north" if north else "south"): ("hi", uside)},
            "ends": ((us, vs), (uside, vside)) if north else ((uside, vside), (us, vs))}


def _aim(pieces, x, z, d):
    """T-3186: pieces built along X about the origin turned onto the plan direction d = (dx, dz)
    and moved to (x, z): a rotation about the vertical, as _turn's, so winding stays true."""
    for pc in pieces:
        m = pc.mesh
        m.pos = [(x + q[0] * d[0] - q[2] * d[1], q[1], z + q[0] * d[1] + q[2] * d[0]) for q in m.pos]
        m.nrm = [(n[0] * d[0] - n[2] * d[1], n[1], n[0] * d[1] + n[2] * d[0]) for n in m.nrm]


#: T-1881: on a joined curb, a jog shorter than this (a section's face set a little in from the
#: house's at a flush corner) carries no rail and one finial at its middle, not one at each end
JOG_M = 0.6
#: ... and a run of the joined rail as short as this is laid (a section's return between its
#: finials, 0.3-1 m on 1729's), where K10's own minimum would leave a gap in the one rail
JOINED_MIN_M = 0.25


def joined_outline(dk, decks):
    """T-1881: the joined curb: the union of the house's curb rectangle and each joined section's
    curb (each square to the plan) as one loop of (u, v) corners, walked with the decks on its
    left, collinear corners dropped. A section clear of the house's curb is refused."""
    u0, u1, v0, v1 = dk["curb"]
    rects = [(u0, v0, u1, v1)]
    for d in decks:
        us, vs = [q[0] for q in d["curb"]], [q[1] for q in d["curb"]]
        for q in d["curb"]:   # a section's curb is square to the plan: its corners on two u's and two v's
            if min(abs(q[0] - x) for x in (min(us), max(us))) > 1e-3 or min(abs(q[1] - y) for y in (min(vs), max(vs))) > 1e-3:
                raise ValueError(f"{d['bay']}: a joined section's curb stands square to the house's")
        rects.append((min(us), min(vs), max(us), max(vs)))
    xs = sorted({round(c, 4) for r in rects for c in (r[0], r[2])})
    ys = sorted({round(c, 4) for r in rects for c in (r[1], r[3])})
    inside = lambda x, y: any(r[0] < x < r[2] and r[1] < y < r[3] for r in rects)
    cov = {(i, j): inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)
           for i in range(len(xs) - 1) for j in range(len(ys) - 1)}
    c = lambda i, j: cov.get((i, j), False)
    nxt = {}   # directed boundary edges, the covered cell on the left in (u, v)
    for (i, j), on in cov.items():
        if not on:
            continue
        if not c(i, j - 1):
            nxt[(i, j)] = (i + 1, j)
        if not c(i + 1, j):
            nxt[(i + 1, j)] = (i + 1, j + 1)
        if not c(i, j + 1):
            nxt[(i + 1, j + 1)] = (i, j + 1)
        if not c(i - 1, j):
            nxt[(i, j + 1)] = (i, j)
    start = min(nxt)
    loop, k = [start], nxt[start]
    while k != start:
        if len(loop) > len(nxt):
            raise ValueError("the joined curb is not one loop")
        loop.append(k)
        k = nxt[k]
    if len(loop) != len(nxt):
        raise ValueError("the joined curb is not one loop (a section stands clear of the house's curb)")
    pts = [(xs[i], ys[j]) for i, j in loop]
    keep = []
    for n, p in enumerate(pts):
        a, b = pts[n - 1], pts[(n + 1) % len(pts)]
        if abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9:
            keep.append(p)
    return keep


def dress_joined(a, dk, conf):
    """T-1881 (2026-11-02): one rail of the K10 kit's iron cresting round the house's deck and
    the decks of the sections joined to it (1729's, one curb and one rail over every section in
    the Detroit print), `inset_m` in from the joined curb, with a turned finial at each of its
    corners where the two runs' rail lines cross; the rail stops short of each finial. A short
    jog (JOG_M) carries one finial at its middle instead of two and no rail."""
    from . import k10_frontage
    from .k09_trim import lathe, Piece
    K = k10_frontage._kit()
    data = K.load()
    decks = getattr(a, "joined_decks", [])
    for d in decks:
        if abs(d["curb_m"] - dk["curb_m"]) > 1e-3:
            raise ValueError(f"{d['bay']}: a joined section's curb ({d['curb_m']} m) stands at the house's "
                             f"({dk['curb_m']} m)")
    cr, fn = dk["cresting"], dk["finials"]
    ins = cr["inset_m"]
    pitch = min([math.tan(math.radians(dk["deck_pitch_deg"]))] + [d["pitch"] for d in decks])
    y_cap = dk["curb_m"] + pitch * ins
    pts = joined_outline(dk, decks)
    n = len(pts)
    # the rail's loop: each corner moved `ins` in along both its runs' inward normals
    tan = [((pts[(k + 1) % n][0] - pts[k][0]), (pts[(k + 1) % n][1] - pts[k][1])) for k in range(n)]
    tan = [(t[0] / math.hypot(*t), t[1] / math.hypot(*t)) for t in tan]
    nin = [(-t[1], t[0]) for t in tan]          # the inside is on the left of each run
    rail = [(pts[k][0] + ins * (nin[k - 1][0] + nin[k][0]), pts[k][1] + ins * (nin[k - 1][1] + nin[k][1]))
            for k in range(n)]
    seg = [math.dist(rail[k], rail[(k + 1) % n]) for k in range(n)]
    jog = [s < JOG_M for s in seg]
    posts = {}   # where finials stand, keyed by corner (or by a jog's run, at its middle)
    for k in range(n):
        if jog[k] and jog[k - 1]:
            raise ValueError("the joined curb turns twice in a jog's length")
        if jog[k]:
            q0, q1 = rail[k], rail[(k + 1) % n]
            posts[("jog", k)] = ((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
        elif not jog[k - 1]:
            posts[("corner", k)] = rail[k]
    clear = fn["radius_m"] + FINIAL_CLEAR_M
    laid = {"cresting": [], "finials": [], "joined": [d["bay"] for d in decks]}
    for k in range(n):
        if jog[k]:
            continue
        q0, q1 = rail[k], rail[(k + 1) % n]
        s0 = clear + (seg[k - 1] / 2 if jog[k - 1] else 0.0)
        s1 = clear + (seg[(k + 1) % n] / 2 if jog[(k + 1) % n] else 0.0)
        L = seg[k] - s0 - s1
        if L < JOINED_MIN_M:   # a short return still carries its rail between its two finials
            continue
        t = tan[k]
        mu, mv = q0[0] + t[0] * (s0 + L / 2), q0[1] + t[1] * (s0 + L / 2)
        seed = a.instance(CRESTING, "cresting", {"length_m": round(L, 4), "ridge_cap_top_m": round(y_cap, 4),
                                                 "height_m": cr["height_m"], "host": "joined mansard deck",
                                                 "run": k}, {"ridge": (mu, y_cap, -mv)})
        var = K.Variant(dict(next(v for v in data["variants"] if v["id"] == CRESTING)), data)
        var.seed, var.rng = seed, random.Random(seed)
        got = var.cresting(0.0, L, y_cap, 0.0, host="joined mansard deck")
        _aim(var.pieces, mu, -mv, (t[0], -t[1]))     # the plan's (x, z) = (u, -v)
        top = max(q[1] for pc in var.pieces for q in pc.mesh.pos)
        _stretch(var.pieces, y_cap - 0.007, cr["height_m"] / (top - (y_cap - 0.007)))
        laid["cresting"].append({"run": k, "from": [round(c, 3) for c in q0], "to": [round(c, 3) for c in q1],
                                 "length_m": round(L, 3), "posts": len(got)})
        k10_frontage._lay(a, var.pieces, conf, CRESTING)
    foot = y_cap - LET_IN_M
    for key in sorted(posts):
        u, v = posts[key]
        name = f"{key[0]} {key[1]}"
        a.instance("k01.roof.deck_finial", "finial", {"height_m": fn["height_m"], "corner": name,
                                                       "host": "joined mansard deck"}, {"foot": (u, foot, -v)})
        pc = Piece(f"finial {name}", "iron", "rooted", host="joined mansard deck")
        lathe(pc.mesh, (u, -v), [(fn["radius_m"] * r, foot + fn["height_m"] * y) for r, y in FINIAL], FINIAL_SEGS)
        k10_frontage._lay(a, [pc], conf, "k01.roof.deck_finial")
        laid["finials"].append({"corner": name, "at": [round(u, 3), round(v, 3)], "foot_m": round(foot, 3)})
    a.deck = laid


def dress(a, dk, conf):
    """The cresting along each side of the curb and a finial at every corner (module doc)."""
    if getattr(a.p, "front_outline", None):
        from . import k01_front_outline
        return k01_front_outline.deck(a, dk, conf)
    if (dk.get("cresting") or {}).get("joined"):
        return dress_joined(a, dk, conf)
    from . import k10_frontage
    K = k10_frontage._kit()
    data = K.load()
    hoods(a, dk, conf)
    hd = dk.get("hoods") or {"corners": [], "base_m": 0.0, "rise_m": 0.0}
    fn = dk.get("finials")
    u0, u1, v0, v1 = dk["curb"]
    laid = {"cresting": [], "finials": []}

    def stop(name):   # how far along each side from this corner the cresting stops
        if name and name.split("_")[1] in dk.get("party", ()):
            return 0.0            # T-3384: over a party wall to the line, the neighbour's rail beyond
        if name and name.split("_")[1] in dk.get("walled", ()):
            return WALL_CLEAR_M   # T-3384: at a wall carried up through the roof, up to its face
        if name in hd["corners"]:
            return HOOD_INSET_M + hd["base_m"] + CORNER_CLEAR_M
        if fn:
            return FINIAL_INSET_M + fn["radius_m"] + FINIAL_CLEAR_M
        return 0.25

    xr = dk.get("cross_roof")
    cr = dk.get("cresting")
    if cr:
        ins = cr["inset_m"]
        y_cap = deck_y(dk, ins)
        sides = (("south", "u", v0 + ins, u0, u1, "rear_south", "street_south"),
                 ("north", "u", v1 - ins, u0, u1, "rear_north", "street_north"),
                 ("street", "v", u1 - ins, v0, v1, "street_south", "street_north"),
                 ("rear", "v", u0 + ins, v0, v1, "rear_south", "rear_north"))
        cant = _cant_cut(a.p, dk, ins) if getattr(a.p, "cant_corner", None) else None
        runs = []
        for side, along, at, lo, hi, c_lo, c_hi in sides:
            if side not in cr.get("sides", SIDES):
                continue
            end, where = (cant or {"stops": {}})["stops"].get(side, (None, None))
            lo, hi = (where, hi) if end == "lo" else (lo, where) if end == "hi" else (lo, hi)
            s0, s1 = lo + stop(c_lo), hi - stop(c_hi)
            if xr:   # T-1890: the run stops short of a pavilion's cross roof through its corner
                if side == "street":
                    s0, s1 = ((xr["v_m"][1] + CROSS_CLEAR_M, s1) if xr["corner"] == "street_south"
                              else (s0, xr["v_m"][0] - CROSS_CLEAR_M))
                elif xr["corner"] in (c_lo, c_hi):
                    s1 = xr["end_u_m"] - CROSS_CLEAR_M
                    if xr.get("hood"):   # ... and short of the hood on its end
                        s1 = min(s1, xr["hood"]["u_m"][0] - CORNER_CLEAR_M)
            gaps = [g for g in [crown_gap(dk, along, at, y_cap)] if g]
            if side == "street":   # T-1894: and either side of a dormer standing over the curb
                gaps += [tuple(g) for g in dk.get("dormer_gaps", ())]
            gaps += [tuple(g) for g in (dk.get("stack_gaps") or {}).get(side, ())]   # T-3634
            if gaps:   # T-3562: and either side of a hipped crown standing through its line
                pieces = [(s0, s1)]
                for g0, g1 in sorted(gaps):
                    pieces = [q for a0, a1 in pieces for q in ((a0, min(a1, g0)), (max(a0, g1), a1))]
                runs += [(side, along, at, a0, a1, k) for k, (a0, a1) in enumerate(pieces)]
            else:
                runs.append((side, along, at, s0, s1, None))
        for side, along, at, s0, s1, piece in runs:
            L = s1 - s0
            if L < k10_frontage.MIN_CRESTING_M:
                continue
            mid = (s0 + s1) / 2
            ridge = (mid, y_cap, -at) if along == "u" else (at, y_cap, -mid)
            if cr.get("pattern") == "crenellated":   # T-3634: the photograph's merlons, in iron
                a.instance("k01.roof.deck_crenellation", "cresting",
                           {"length_m": round(L, 4), "foot_m": round(y_cap, 4), "height_m": cr["height_m"],
                            "merlon_m": cr["merlon_m"], "pitch_m": cr["pitch_m"], "host": "mansard deck",
                            "side": side, **({"piece": piece} if piece is not None else {})}, {"ridge": ridge})
                pieces, n = crenel_pieces(L, y_cap - 0.01, cr["height_m"], cr["merlon_m"], cr["pitch_m"],
                                          cr["rise_m"], "mansard deck")
                if along == "u":
                    _aim(pieces, mid, -at, (1.0, 0.0))
                else:
                    _turn(pieces, at, -mid)
                laid["cresting"].append({"side": side, "from_m": round(s0, 3), "to_m": round(s1, 3),
                                         "pattern": "crenellated", "merlons": n})
                k10_frontage._lay(a, pieces, conf, "k01.roof.deck_crenellation")
                continue
            if cr.get("pattern") == "fret":   # T-3384: the photograph's painted fret, not the kit's
                from .k01_mansard_walled import fret_pieces
                a.instance("k01.roof.deck_fret", "cresting", {"length_m": round(L, 4), "foot_m": round(y_cap, 4),
                                                              "height_m": cr["height_m"], "panel_m": cr["panel_m"],
                                                              "host": "mansard deck", "side": side}, {"ridge": ridge})
                pieces = fret_pieces(L, y_cap - 0.01, cr["height_m"], cr["panel_m"], "mansard deck")
                if along == "u":
                    _aim(pieces, mid, -at, (1.0, 0.0))
                else:
                    _turn(pieces, at, -mid)
                laid["cresting"].append({"side": side, "from_m": round(s0, 3), "to_m": round(s1, 3),
                                         "pattern": "fret"})
                k10_frontage._lay(a, pieces, conf, "k01.roof.deck_fret")
                continue
            seed = a.instance(CRESTING, "cresting", {"length_m": round(L, 4), "ridge_cap_top_m": round(y_cap, 4),
                                                     "height_m": cr["height_m"], "host": "mansard deck",
                                                     "side": side, **({"piece": piece} if piece is not None else {})},
                              {"ridge": ridge})
            var = K.Variant(dict(next(v for v in data["variants"] if v["id"] == CRESTING)), data)
            var.seed, var.rng = seed, random.Random(seed)
            if along == "u":   # a run along X, at z = -v
                posts = var.cresting(mid, L, y_cap, -at, host="mansard deck")
            else:              # built along X about the origin, then turned onto Z at x = u
                posts = var.cresting(0.0, L, y_cap, 0.0, host="mansard deck")
                _turn(var.pieces, at, -mid)
            top = max(q[1] for pc in var.pieces for q in pc.mesh.pos)
            _stretch(var.pieces, y_cap - 0.007, cr["height_m"] / (top - (y_cap - 0.007)))
            laid["cresting"].append({"side": side, "from_m": round(s0, 3), "to_m": round(s1, 3),
                                     "posts": len(posts)})
            if cr.get("painted"):
                for pc in var.pieces:
                    pc.role = "timber"
            k10_frontage._lay(a, var.pieces, conf, CRESTING)
        if cant:   # T-3186: and along the canted corner's curb, between the two runs it stopped
            (ua, va), (ub, vb) = cant["ends"]
            span = math.hypot(ub - ua, vb - va)
            L = span - 2 * stop(None)
            d = ((ub - ua) / span, -(vb - va) / span)        # in the plan's (x, z) = (u, -v)
            mid = ((ua + ub) / 2, -(va + vb) / 2)
            seed = a.instance(CRESTING, "cresting", {"length_m": round(L, 4), "ridge_cap_top_m": round(y_cap, 4),
                                                     "height_m": cr["height_m"], "host": "mansard deck",
                                                     "side": "cant"}, {"ridge": (mid[0], y_cap, mid[1])})
            var = K.Variant(dict(next(v for v in data["variants"] if v["id"] == CRESTING)), data)
            var.seed, var.rng = seed, random.Random(seed)
            posts = var.cresting(0.0, L, y_cap, 0.0, host="mansard deck")
            _aim(var.pieces, mid[0], mid[1], d)
            top = max(q[1] for pc in var.pieces for q in pc.mesh.pos)
            _stretch(var.pieces, y_cap - 0.007, cr["height_m"] / (top - (y_cap - 0.007)))
            laid["cresting"].append({"side": "cant", "from_m": 0.0, "to_m": round(L, 3), "posts": len(posts)})
            k10_frontage._lay(a, var.pieces, conf, CRESTING)
    if fn:
        from .k09_trim import lathe, Piece
        for name in CORNERS + (("cross_roof",) if xr else ()):
            if xr and name == xr["corner"]:
                continue   # T-1890: under the pavilion's cross roof, whose ridge's end carries it
            if name == "cross_roof" and xr.get("hood"):   # on its hood's apex, over the end
                x, z = xr["end_u_m"], -xr["ridge_v_m"]
                foot, host = xr["hood"]["apex_m"] - LET_IN_M, "cross roof hood"
            elif name == "cross_roof":
                x, z = xr["end_u_m"] + fn["radius_m"], -xr["ridge_v_m"]
                foot, host = xr["ridge_m"] - LET_IN_M, "cross roof"
            else:
                u, v, su, sv = _corner(dk, name)
            if name == "cross_roof":
                pass
            elif name in hd["corners"]:
                c = HOOD_INSET_M + hd["base_m"] / 2
                foot = dk["curb_m"] + hd["rise_m"] - LET_IN_M
                host = "corner hood"
            else:
                c = FINIAL_INSET_M
                foot = deck_y(dk, c) - LET_IN_M
                host = "mansard deck"
            if name != "cross_roof":
                x, z = u + su * c, -(v + sv * c)
                cw = dk.get("crown")
                if cw and cw["x"][0] < x < cw["x"][1] and cw["v"][0] < -z < cw["v"][1]:
                    continue   # T-3562: the corner stands under a hipped crown's slates
            a.instance("k01.roof.deck_finial", "finial", {"height_m": fn["height_m"], "corner": name,
                                                           "host": host}, {"foot": (x, foot, z)})
            pc = Piece(f"finial {name}", "iron", "rooted", host=host)
            lathe(pc.mesh, (x, z), [(fn["radius_m"] * r, foot + fn["height_m"] * y) for r, y in FINIAL],
                  FINIAL_SEGS)
            k10_frontage._lay(a, [pc], conf, "k01.roof.deck_finial")
            laid["finials"].append({"corner": name, "foot_m": round(foot, 3), "on": host})
    if (dk.get("crown") or {}).get("deck"):
        laid["crown"] = crown_dress(a, dk["crown"]["deck"], conf)
    a.deck = laid


#: T-3713: a crown deck's cresting stops this far short of each corner, as the main deck's
#: does where no finial or hood stands (dress's `stop`)
CROWN_STOP_M = 0.25


def crown_dress(a, cd, conf):
    """T-3713: a mansard crown's own deck (k01_frontage_params._crown_deck_dress), as the
    Armour photograph draws 2115's pavilion crown: the K10 kit's iron cresting along each side
    of its curb, `inset_m` onto the deck, stopped CROWN_STOP_M short of every corner."""
    from . import k10_frontage
    K = k10_frontage._kit()
    data = K.load()
    u0, u1, v0, v1 = cd["curb"]
    laid = {"cresting": []}
    cr = cd.get("cresting")
    if cr:
        ins = cr["inset_m"]
        y_cap = deck_y(cd, ins)
        for side, along, at, lo, hi in (("south", "u", v0 + ins, u0, u1), ("north", "u", v1 - ins, u0, u1),
                                        ("street", "v", u1 - ins, v0, v1), ("rear", "v", u0 + ins, v0, v1)):
            s0, s1 = lo + CROWN_STOP_M, hi - CROWN_STOP_M
            L = s1 - s0
            if L < k10_frontage.MIN_CRESTING_M:
                continue
            mid = (s0 + s1) / 2
            ridge = (mid, y_cap, -at) if along == "u" else (at, y_cap, -mid)
            seed = a.instance(CRESTING, "cresting", {"length_m": round(L, 4), "ridge_cap_top_m": round(y_cap, 4),
                                                     "height_m": cr["height_m"], "host": "mansard crown",
                                                     "side": side}, {"ridge": ridge})
            var = K.Variant(dict(next(v for v in data["variants"] if v["id"] == CRESTING)), data)
            var.seed, var.rng = seed, random.Random(seed)
            if along == "u":
                posts = var.cresting(mid, L, y_cap, -at, host="mansard crown")
            else:
                posts = var.cresting(0.0, L, y_cap, 0.0, host="mansard crown")
                _turn(var.pieces, at, -mid)
            top = max(q[1] for pc in var.pieces for q in pc.mesh.pos)
            _stretch(var.pieces, y_cap - 0.007, cr["height_m"] / (top - (y_cap - 0.007)))
            laid["cresting"].append({"side": side, "from_m": round(s0, 3), "to_m": round(s1, 3),
                                     "posts": len(posts)})
            k10_frontage._lay(a, var.pieces, conf, CRESTING)
    return laid


def crenel_pieces(L: float, y0: float, height: float, merlon: float, pitch: float, rise: float, host: str):
    """T-3634: a crenellated cresting `L` long along X about the origin, its foot at y0: a solid
    band `height - rise` high under a merlon at each end and at about `pitch` centres between,
    each `merlon` wide and `rise` over the band. One closed iron plate, its foot let into the
    deck, so no face of it lies on another's. Returns (pieces, merlons)."""
    from .k09_trim import Piece, prism
    C = CRENEL
    n = max(2, round((L - merlon) / pitch) + 1)
    step = (L - merlon) / (n - 1)
    if step < merlon + C["gap_m"] - 1e-9:
        n = max(2, int((L - merlon) // (merlon + C["gap_m"])) + 1)
        step = (L - merlon) / (n - 1)
    lo, yb, yt = y0 - C["let_in_m"], y0 + height - rise, y0 + height
    top = []
    for k in range(n):
        x0 = -L / 2 + k * step
        top += [(x0, yb), (x0, yt), (x0 + merlon, yt), (x0 + merlon, yb)]
    top[0], top[-1] = (-L / 2, lo), (L / 2, lo)    # the ends run straight down to the foot
    pc = Piece("crenellated cresting", "iron", "rooted", host=host)
    prism(pc.mesh, list(reversed(top)), -C["plate_m"] / 2, C["plate_m"] / 2, back=True)
    return [pc], n


def crown_finial(a, cr, conf):
    """T-3175: a hipped crown's turned finial (k01_frontage_params._hip_crown), standing on
    its ridge's street end, the apex the end's hip and the two side hips meet at, its foot
    let into the ridge; the deck's turning, laid as a deck finial on the crown."""
    from . import k10_frontage
    from .k09_trim import lathe, Piece
    fn = cr["finial"]
    x, z = cr["ridge_x_m"][1], (cr["z0"] + cr["z1"]) / 2
    foot = cr["ridge_m"] - LET_IN_M
    a.instance("k01.roof.deck_finial", "finial", {"height_m": fn["height_m"], "corner": "crown",
                                                   "host": "mansard crown"}, {"foot": (x, foot, z)})
    pc = Piece("finial crown", "iron", "rooted", host="mansard crown")
    if fn.get("form") == "cross":
        cross(pc.mesh, x, z, foot, fn["height_m"], fn["radius_m"])
    else:
        lathe(pc.mesh, (x, z), [(fn["radius_m"] * r, foot + fn["height_m"] * y) for r, y in FINIAL], FINIAL_SEGS)
    k10_frontage._lay(a, [pc], conf, "k01.roof.deck_finial")


#: T-3562: a cross finial's parts as fractions of its height, read off 1815's square-on print
#: (about 0.9 m over the crown's apex): the square block on the ridge, the cap flared over it,
#: then the cross's shaft, its arms near the head
CROSS_BLOCK, CROSS_CAP, CROSS_ARMS = 0.32, (0.32, 0.6), (0.82, 0.9)


def cross(m, x, z, foot, h, r):
    """T-3562: a cross over a square block and a wider cap, its arms across the street (along
    z) so the street sees it face-on, as on 1815's pavilion crown in Chicagology's square-on
    print: the block 0.35 `r` each side of the axis, the cap `r`, the shaft 0.4 `r` thick and
    the arms reaching 0.6 `r`."""
    from .k09_trim import box
    b, t, w = 0.35 * r, 0.2 * r, 0.6 * r
    box(m, x - b, x + b, foot, foot + CROSS_BLOCK * h, z - b, z + b)
    box(m, x - r, x + r, foot + CROSS_CAP[0] * h, foot + CROSS_CAP[1] * h, z - r, z + r)
    box(m, x - t, x + t, foot + CROSS_CAP[1] * h, foot + h, z - t, z + t)
    box(m, x - t, x + t, foot + CROSS_ARMS[0] * h, foot + CROSS_ARMS[1] * h, z - w, z + w)
