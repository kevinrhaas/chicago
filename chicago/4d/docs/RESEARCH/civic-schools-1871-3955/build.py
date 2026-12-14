#!/usr/bin/env python3
"""T-3955 (Kevin 2026-12-04): the 1871 city's public and parish schools, its asylums and homes,
North Market Hall and its named livery stables, each its own landmark_1871 structure at the
address the 1871 directory (and Andreas's school histories) give, burning or standing as the
accounts say. The second batch after the firehouses, police stations and hospitals
(docs/RESEARCH/civic-houses-1871-3955, whose placing helpers this reuses).

    python3 docs/RESEARCH/civic-schools-1871-3955/build.py            # write data/structures/<id>.json
    python3 docs/RESEARCH/civic-schools-1871-3955/build.py --probe    # print where each lands, write nothing

Kevin, 2026-12-04, asked "any other civic structures we are missing?", picked "Schools,
asylums, markets next", added "Oh plus the parochial schools too", and asked of stables "i am
wondering if we are missing a bunch of those".

The records are written once by this script and then are the data (the generator,
generators/landmark_1871_emit.py, builds their GLBs). Sites and sources: sites.py; forms:
recipes.py; placing on the 1871 plan's own street lines: place.py.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(1, str(HERE.parent / "civic-houses-1871-3955"))
ROOT = HERE.parents[2]

import place  # noqa: E402
from sites import SITES, REFUSED  # noqa: E402
from forms import form  # noqa: E402

ORIGIN_E, ORIGIN_N = 447072.7, 4637395.8   # data/datum.json
LIBERTY = "L-1871-civic-schools-3955"
FUNCTION_WORD = {"school": "school-house", "asylum": "asylum or home", "market_hall": "market hall", "stable": "livery stable"}


def facing_of(f):
    return place.FACING[f] if isinstance(f, str) else float(f)


def spot(site, w, d):
    if site.get("spot"):
        e, n, f = site["spot"](w, d)
        return e, n, facing_of(f)
    if site.get("diag"):
        street, cross_street, metres, sgn = site["diag"]
        # Blue Island Avenue leaves Halsted Street at Harrison: start at that crossing, run south-west
        start = place.cross(street, cross_street, place.corner("Halsted", "Harrison", "w"))
        toward = (start[0] - 200, start[1] - 200)
        return place.on_diagonal(street, start, metres, toward, sgn, d)
    if site.get("diag2"):
        a, b, metres, sgn, head = site["diag2"]
        near = {"west": place.corner("Halsted", "Chicago", "w"), "east": place.corner("State", "Twenty-second", "s"),
                "sw": place.corner("Halsted", "Twenty-second", "w")}[head]
        if head == "east":
            near = place.corner("Clark", "Twenty-second", "s")
        start = place.cross(a, b, near)
        toward = {"west": (start[0] - 300, start[1]), "east": (start[0] + 300, start[1]), "sw": (start[0] - 300, start[1] - 300)}[head]
        return place.on_diagonal(a, start, metres + d * 0, toward, sgn, d)
    raise SystemExit(site["id"])


def rotation(facing, e, n):
    """The record's rotation_deg: the frame's S face (bearing 180) turned to `facing`, on the
    plan's own grid tilt where the street is axis-aligned."""
    rot = (facing - 180.0) % 360.0
    if abs(((facing + 45) % 90) - 45) < 1e-6:      # an axis-aligned street: take the plan's tilt
        # The grid's tilt is read along the nearest N-S line a block either way and the median
        # taken: at a crossing the nearest segment can be a short skew stub of the cross street,
        # which would turn a house 8-15 degrees off its own street.
        tilts = []
        for k in (-80, -60, -40, -20, 0, 20, 40, 60, 80):
            try:
                t = place.tilt_ns(e, n + k)
            except SystemExit:
                continue
            if abs(t) < 5.0:
                tilts.append(t)
        if tilts:
            rot = (rot + sorted(tilts)[len(tilts) // 2]) % 360.0
    return round(rot, 2)


def poly_world(e, n, rot, poly):
    th = math.radians(rot); c, s = math.cos(th), math.sin(th)
    return [(e + u * c + v * s, n - u * s + v * c) for u, v in poly]


def record(site, trouble=lambda P: []):
    w, d, comp, off = form(site["kind"])
    e, n, facing = spot(site, w, d)
    rot = rotation(facing, e, n)
    nudge = 0.0
    # the footprint's polygon is the union's bounding outline of the blocks, in the frame
    xs = [b["box"][0] for b in comp["blocks"]] + [b["box"][2] for b in comp["blocks"]]
    ys = [b["box"][1] for b in comp["blocks"]] + [b["box"][3] for b in comp["blocks"]]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    # place so the front (y0) lies on the building line the spot assumed (centre at -d/2 .. d/2)
    shift = -(y0 + d / 2)          # how far the frame's front sits from where spot put it
    th = math.radians(rot)
    e -= shift * math.sin(th) * -1 * 0 if False else 0
    # the spot put the frame's centre d/2 behind the building line; the frame's front is at y0
    dy = (-d / 2) - y0
    e += dy * math.sin(th); n += dy * math.cos(th)
    poly = [[round(x0, 3), round(y0, 3)], [round(x1, 3), round(y0, 3)], [round(x1, 3), round(y1, 3)], [round(x0, 3), round(y1, 3)]]
    # Where the spot laps a lane, an alley or a building already standing, slide the house
    # along its street (the frame's x axis) to the nearest clear place, at most 40 m.
    if trouble(poly_world(e, n, rot, poly)):
        ux, uy = math.cos(th), -math.sin(th)
        for k in [s * m for m in range(2, 41, 2) for s in (1, -1)]:
            if not trouble(poly_world(e + k * ux, n + k * uy, rot, poly)):
                e += k * ux; n += k * uy; nudge = k
                break
    fire = {"fate": "burned", "left": "walls"} if site["fate"] == "burned" else {"fate": "survived", "left": "whole"}
    frame_walls = all(b.get("wall") in ("clapboard", "clapboard_bare", "boards") for b in comp["blocks"])
    if site["fate"] == "burned" and frame_walls:
        fire = {"fate": "burned", "left": "nothing"}
    fire["sources"] = [s for s in site["sources"] if s == "andreas_1885_v2"] or site["sources"][:1]
    fire["note"] = fire_note(site)
    comp = dict(comp)
    comp["fire"] = fire
    comp["note"] = ("No picture of this building is read: its form is the period's type for a " + site.get("function_word", FUNCTION_WORD[site["function"]])
                    + " at the size its use needs (forms.py), reconstructed" + (", at the size its source gives (" + site["size_note"] + ")" if site.get("size_note") else "")
                    + "; see " + LIBERTY + ".")
    comp["sources"] = site["sources"]
    built, bconf = site["built"]
    rng_to = "1871-10-09" if site["fate"] == "burned" else "1871-12-31"
    rec = {
        "id": site["id"],
        "name": site["name"],
        "archetype": "landmark_1871",
        "function": {"value": site["function"], "confidence": "attested", "sources": site["sources"],
                     "note": "; ".join(site["who"]) + ". " + site["address"] + "."},
        "built": {"value": built, "confidence": bconf, "sources": site["sources"],
                  "note": built_note(site)},
        "research_note": research_note(site),
        "phases": [{
            "id": f"{site['function']}_1871",
            "documented_range": {"from": f"{built}-01-01", "to": rng_to, "confidence": "inferred", "sources": site["sources"],
                                 "note": f"Standing by {built} ({bconf}) and listed in the 1871 directory; "
                                         + ("burned in the fire of 8-10 October 1871." if site["fate"] == "burned" else "outside the burnt district, it stood after the fire; the range ends with the year the 1871 scene covers.")},
            "position": {"utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": rot,
                         "symbolic_location": site["where"],
                         "confidence": "reconstructed" if any(k in site["pos_note"] for k in ("reconstructed in place", "taken as", "place reconstructed", "place along the block is reconstructed", "place on the block is reconstructed")) else "inferred",
                         "sources": site["sources"],
                         "note": site["pos_note"] + (f" Slid {abs(nudge):.0f} m along the street from the spot the address gives, to clear a lane or a building already standing there." if nudge else "") + f" Its middle stands at local E {e:.1f} N {n:.1f}, its front on the building line of the street as the 1871 scene draws it (data/context/1871.json), turned to face it." + (" " + REFUSED[site["id"]] if site["id"] in REFUSED else ""),
                         "derivation": {"method": "not_derivable", "reason": "Set at the address the directory gives on the 1871 plan's own street lines (docs/RESEARCH/civic-schools-1871-3955/sites.py, with civic-houses-1871-3955/place.py); no traced footprint of it is in data/traces."}},
            "footprint": {"polygon": poly, "confidence": "reconstructed",
                          "sources": site["sources"],
                          "note": footprint_note(site, x1 - x0, y1 - y0)},
            "form": {"composition": {"value": comp, "confidence": "reconstructed", "sources": site["sources"],
                                     "note": "The period's type for its use, at its use's size; see " + LIBERTY + "."}},
        }],
    }
    return rec, (e, n, rot, poly, nudge)


def fire_note(site):
    if site.get("burning_by"):
        return site["burning_by"][1]
    if site["fate"] == "burned":
        return "Within the burnt district (data/fire/1871.json); burned with its quarter. What stood afterwards is reconstructed."
    return "Outside the burnt district (data/fire/1871.json): it stood."


def built_note(site):
    b, conf = site["built"]
    if conf == "reconstructed":
        return f"No date of building is read; {b} is reconstructed, bounded by its listing at the place in the 1871 directory."
    src = next((l for l in site["loc"] if l.startswith("vol. 2")), site["loc"][0])
    return (f"Built {b} (" if conf == "attested" else f"Standing by {b} (") + src + ")."


def research_note(site):
    return (f"{site['name'].upper()}, built by T-3955 (Kevin 2026-12-04, asked what civic buildings were missing: 'Schools, asylums, markets next'; 'Oh plus the parochial schools too'; of stables, 'i am wondering if we are missing a bunch of those'). "
            f"{'; '.join(site['who'])}. {site['address']}. Read in: " + "; ".join(site["loc"]) + ". "
            "No picture of it is read, so its form is the period's type at its use's size (reconstructed, " + LIBERTY + ").")


def footprint_note(site, W, D):
    if site.get("size_note"):
        return f"{W:.1f} m across the front by {D:.1f} m deep: {site['size_note']}; how the parts lie together is reconstructed."
    return f"{W:.1f} m across the front by {D:.1f} m deep: the period's type for its use, reconstructed."


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    only = set(x for x in a.only.split(",") if x)
    sys.path.insert(0, str(ROOT / "tools"))
    from build_1871_street_walls import landmark_polys, inside
    lms = [(lid, P) for lid, P in landmark_polys()]
    fire = json.load(open(ROOT / "data/fire/1871.json"))
    zones = [(z["id"], z["local"]) for z in fire["zones"] if z.get("local")]
    placed = []
    for site in SITES:
        if only and site["id"] not in only:
            continue
        def trouble(P, sid=site["id"]):
            t = [lid for lid, L in lms if lid != sid and (any(inside(x, y, L) for x, y in P) or any(inside(x, y, P) for x, y in L))]
            t += [o for o, Q in placed if any(inside(x, y, Q) for x, y in P) or any(inside(x, y, P) for x, y in Q)]
            if place.PLAN.on_carriageway(P):
                t.append("road")
            return t
        try:
            rec, (e, n, rot, poly, nudge) = record(site, trouble)
        except (SystemExit, Exception) as ex:   # noqa: BLE001
            print(f"{site['id']:42s} FAILED {type(ex).__name__}: {ex}")
            continue
        P = poly_world(e, n, rot, poly)
        zone = next((zid for zid, Z in zones if inside(e, n, Z)), None)
        clash = [lid for lid, L in lms if lid != site["id"] and (any(inside(x, y, L) for x, y in P) or any(inside(x, y, P) for x, y in L) or inside(e, n, L))]
        clash += [o for o, Q in placed if any(inside(x, y, Q) for x, y in P) or any(inside(x, y, P) for x, y in Q)]
        road = place.PLAN.on_carriageway(P)
        if road:
            road = next((st["name"] or st.get("street_id") for st in place.PLAN.doc["streets"] if [st["a"], st["b"]] == [road[0], road[1]]), "?")
        flag = []
        if nudge:
            flag.append(f"nudged {nudge:+.0f}")
        if (zone is not None and zone != "saturday_fire") != (site["fate"] == "burned") and not (site["fate"] == "burned" and site.get("burning_by")):
            flag.append(f"ZONE {zone} vs {site['fate']}")
        if clash:
            flag.append(f"CLASH {clash}")
        if road:
            flag.append(f"ROAD {road}")
        print(f"{site['id']:42s} E {e:8.1f} N {n:8.1f} rot {rot:6.1f} {'  '.join(flag)}")
        placed.append((site["id"], P))
        if not a.probe:
            out = ROOT / "data/structures" / f"{site['id']}.json"
            out.write_text(json.dumps(rec, indent=1, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
