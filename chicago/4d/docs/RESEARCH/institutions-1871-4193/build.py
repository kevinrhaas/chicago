#!/usr/bin/env python3
"""T-4193 (Kevin 2026-12-14): the 1871 institutions, seminaries, convents and churches still missing.

    python3 docs/RESEARCH/institutions-1871-4193/build.py            # write the records
    python3 docs/RESEARCH/institutions-1871-4193/build.py --probe    # print where each lands, write nothing

Filed on the owner's word ("tell me if anything at all is missing", then "seminaries and nunneries" and
"cathedrals or any other major religious buildings") from the 1871 missing-places audit of 2026-12-14.

What this writes (sites and sources: institutions.py; README.md has the item-by-item account):
- data/structures/<id>.json for each of institutions.STRUCTURES, on the landmark_1871 archetype, in the
  period's forms T-3955 built the city's schools and homes in (civic-schools-1871-3955/forms.py), placed
  on the 1871 plan's own street lines (civic-houses-1871-3955/place.py). Unpictured: reconstructed forms.
- data/structures/grace_episcopal_church_1871.json, Grace Church built to Andreas's engraving (grace.py).
- data/landmarks/research.json, merged in place: the convents and small churches of institutions.landmarks()
  as T-4007 drew the others, and grace_episcopal_1871's generic massing withdrawn from 1871 (kept for 1904).

The records are written once by this script and then are the data: generators/landmark_1871_emit.py builds
their GLBs and tools/build_landmarks.py places the research landmarks.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
sys.path.insert(1, str(HERE.parent / "civic-houses-1871-3955"))
sys.path.insert(2, str(ROOT / "tools"))

import place  # noqa: E402
import institutions as I  # noqa: E402


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


# T-3955's machinery, loaded under names of their own (their folder's sites.py is not ours)
CS = _load("civic_schools_build_3955", HERE.parent / "civic-schools-1871-3955" / "build.py")
CF = _load("civic_schools_forms_3955", HERE.parent / "civic-schools-1871-3955" / "forms.py")

LIBERTY = "L-1871-institutions-4193"


# ------------------------------------------------------------------ forms T-3955 lacks
def _brick_block(name, bx, storeys, n_front, n_side, roof, door=True):
    return CF._brick(name, bx, storeys, n_front, n_side, roof, door=door)


def cts():
    """The Chicago Theological Seminary's two halls on its corner lot, fronting Union Park: Keyes Hall
    (1865) and the north wing of Carpenter Hall (1868-69), each of brick with a stone water table,
    the chapel and lecture-room in the wing's ground storey lit by tall round-headed windows."""
    st_k = [4.2, 3.8, 3.6, 3.4]
    st_c = [6.0, 3.8, 3.6]
    keyes = _brick_block("Keyes Hall (1865): studies, rooms for general use and dormitories for thirty-eight students",
                         CF.box(18.0, 15.0, -24.0, -7.5), st_k, 5, 4,
                         {"kind": "hip", "h": 3.6, "eave": 0.55, "covering": "slate"})
    carp = _brick_block("Carpenter Hall's north wing (1869): a chapel and lecture-room, twenty suites of rooms over them",
                        CF.box(20.0, 15.0, 2.0, -7.5), st_c, 5, 4,
                        {"kind": "mansard", "h": 3.8, "covering": "slate", "dormers": {"n": 4}})
    front = dict(carp["faces"]["S"])
    front["storeys"] = [CF.ROUND(1.4, 4.0, 1.2, "arch")] + list(front["storeys"][1:])
    carp["faces"]["S"] = front
    comp = {"blocks": [keyes, carp],
            "steps": [{"face": "S", "s": 10.0, "w": 3.0, "rise": 1.0, "run": 1.4}],
            "towers": [CF.cupola([12.0, 0.0], round(sum(st_c) + 3.4, 2), w=3.0)],
            "chimneys": [{"at": [x, 4.0], "z0": z, "h": 4.2, "w": 0.8, "d": 0.8, "material": "brick_wall", "cap": True,
                          "cap_material": "stone_trim"} for x, z in ((-20.0, sum(st_k)), (-10.0, sum(st_k)), (6.0, sum(st_c)), (18.0, sum(st_c)))]}
    return 44.0, 15.0, comp, (0.0, 0.0)


def residence(w=18.0, d=16.0, name="C. Follansbee's residence, the seminary's house from September 1871"):
    """C. Follansbee's 'elegant and capacious residence', the Dearborn Seminary from September 1871: an
    Italianate brick villa of two storeys and an attic, its cupola over a low hipped roof. (The Prairie
    Avenue Seminary's house is drawn in the same form, at its own size.)"""
    w, d, comp, off = CF.asylum(w=w, d=d, storeys=2, mansard=False)
    comp["blocks"][0]["name"] = name
    comp["blocks"][0]["cornice"] = {"kind": "bracketed", "proj": 0.9, "brackets": 0.7}
    return w, d, comp, off


def form(kind):
    name, kw = (kind, {}) if isinstance(kind, str) else kind
    mine = {"cts": cts, "residence": residence}
    if name not in mine:
        kw = dict(kw)
        block_name = kw.pop("name", None)      # a T-3955 kind given a name of its own (round 3)
        w, d, c, off = CF.form((name, kw))
        if block_name:
            c["blocks"][0]["name"] = block_name
        return w, d, c, off
    w, d, c, off = mine[name](**kw)
    # the same normalising pass T-3955's form() gives its kinds: steps by block face, dormers by face
    for k, st in enumerate(c.get("steps") or []):
        if "s" in st:
            n = max(1, round(st["rise"] / 0.17))
            blk = 1 if name == "cts" else 0       # the steps go up to the wing's chapel door
            s = st["s"]                            # measured along the block's front from its left end
            c["steps"][k] = {"block": blk, "face": st["face"], "s0": round(s - st["w"] / 2, 2),
                             "s1": round(s + st["w"] / 2, 2), "n": n, "rise": round(st["rise"] / n, 3),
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


def research_note(site):
    return (f"{site['name'].upper()}, built by T-4193 (Kevin 2026-12-14, on the 1871 missing-places audit: 'tell me if anything "
            f"at all is missing', then 'seminaries and nunneries'). {'; '.join(site['who'])}. {site['address']}. Read in: "
            + "; ".join(site["loc"]) + ". No picture of it is read, so its form is the period's type at its use's size "
            "(reconstructed, " + site.get("liberty", LIBERTY) + ").")


# T-3955's record() reads these from its own module at call time
CS.LIBERTY = LIBERTY
CS.form = form
CS.research_note = research_note


SEAT = {
    "home_for_the_friendless_1871": (9.71, 0.60, "No. 911 falls on the Twenty-third Street crossing, so the house is carried "
                                     "south along the avenue, where the plan's east building line of Wabash Avenue lies "
                                     "9.7 m further east than at the number's point; its front is set on that line."),
}


def structure_records(probe):
    from build_1871_street_walls import landmark_polys, inside
    lms = [(lid, P) for lid, P in landmark_polys()]
    rl = json.load(open(ROOT / "data/landmarks/1871.json"))
    lms += [(L["id"], [tuple(p) for p in L["pts"]]) for L in rl.get("landmarks", []) if L.get("pts")]
    fire = json.load(open(ROOT / "data/fire/1871.json"))
    zones = [(z["id"], z["local"]) for z in fire["zones"] if z.get("local")]
    out, placed = [], []
    for site in I.STRUCTURES:
        def trouble(P, sid=site["id"]):
            t = [lid for lid, L in lms if lid != sid and (any(inside(x, y, L) for x, y in P) or any(inside(x, y, P) for x, y in L))]
            t += [o for o, Q in placed if any(inside(x, y, Q) for x, y in P) or any(inside(x, y, P) for x, y in Q)]
            if place.PLAN.on_carriageway(P):
                t.append("road")
            return t
        CS.LIBERTY = site.get("liberty", LIBERTY)
        rec, (e, n, rot, poly, nudge) = CS.record(site, trouble)
        CS.LIBERTY = LIBERTY
        if site["id"] in SEAT:
            # carried along the street off a crossing, the house stands where the plan's building line lies
            # further out than at the number's point: set its front on the line there
            # (tools/seat_1871_structures_off_streets.py measures the step)
            de, dn, why = SEAT[site["id"]]
            e, n = e + de, n + dn
            pos = rec["phases"][0]["position"]
            pos["utm_e"] = round(pos["utm_e"] + de, 3)
            pos["utm_n"] = round(pos["utm_n"] + dn, 3)
            pos["note"] = pos["note"].replace(" Its middle stands at", f" {why} Its middle stands at")
            import re
            pos["note"] = re.sub(r"stands at local E (-?[0-9.]+) N (-?[0-9.]+)",
                                 lambda m: f"stands at local E {float(m.group(1)) + de:.1f} N {float(m.group(2)) + dn:.1f}",
                                 pos["note"])
        comp = rec["phases"][0]["form"]["composition"]["value"]
        comp["note"] = comp["note"].replace("(forms.py)", "(docs/RESEARCH/institutions-1871-4193)")
        rec["phases"][0]["build_note"] = ("Built T-4193 (" + site.get("built_on", "2026-12-18")
                                          + ") on the landmark_1871 archetype; no picture found, form reconstructed.")
        if site.get("history"):
            rec["phases"][0]["history"] = site["history"]
        P = CS.poly_world(e, n, rot, poly)
        zone = next((zid for zid, Z in zones if inside(e, n, Z)), None)
        flag = []
        if nudge:
            flag.append(f"nudged {nudge:+.0f}")
        if (zone is not None and zone != "saturday_fire") != (site["fate"] == "burned"):
            flag.append(f"ZONE {zone} vs {site['fate']}")
        clash = trouble(P)
        if clash:
            flag.append(f"CLASH {clash}")
        print(f"{site['id']:42s} E {e:8.1f} N {n:8.1f} rot {rot:6.1f} {'  '.join(flag)}")
        placed.append((site["id"], P))
        out.append(rec)
    return out


def merge_research(probe, grace_built, pictured=None):
    path = ROOT / "data/landmarks/research.json"
    doc = json.load(open(path))
    new = I.landmarks()
    ids = {L["id"] for L in new}
    kept = [L for L in doc["landmarks"] if L["id"] not in ids]
    if grace_built:
        for L in kept:
            if L["id"] == "grace_episcopal_1871":
                L["years"] = ["1904"]
                L["note"] = ("Withdrawn from 1871 by T-4193 (2026-12-18): the church is built as its own structure, "
                             "data/structures/grace_episcopal_church_1871.json, to Andreas's engraving (vol. 2, p. 411); "
                             "this generic massing still stands for 1904.")
    # round 4: the churches built from a period picture withdraw their T-4007 massing from 1871
    for mod in (pictured or []):
        for L in kept:
            if L["id"] == mod.WITHDRAWS:
                L["years"] = [y for y in L["years"] if y != "1871"]
                L["note"] = mod.WITHDRAW_NOTE
    # keep the file's order: a new record goes after the last T-4007 record of its kind
    for L in new:
        print(f"{L['id']:42s} {L['kind']:8s} {L['where']}")
    doc["landmarks"] = kept + new
    if not probe:
        path.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--no-grace", action="store_true")
    ap.add_argument("--no-pictured", action="store_true", help="leave out the round-4 churches built to a picture")
    a = ap.parse_args()
    recs = structure_records(a.probe)
    grace = None
    if not a.no_grace:
        import grace as G
        grace = G.record()
        recs.append(grace)
        from build_1871_street_walls import landmark_polys, inside
        e, n, rot = G.where()
        P = CS.poly_world(e, n, rot, grace["phases"][0]["footprint"]["polygon"])
        rl = json.load(open(ROOT / "data/landmarks/1871.json"))
        lms = list(landmark_polys()) + [(L["id"], [tuple(p) for p in L["pts"]]) for L in rl.get("landmarks", []) if L.get("pts")]
        clash = [lid for lid, L in lms if lid not in (G.SID, "grace_episcopal_1871")
                 and (any(inside(x, y, L) for x, y in P) or any(inside(x, y, P) for x, y in L))]
        if place.PLAN.on_carriageway(P):
            clash.append("road")
        print(f"{grace['id']:42s} {G.where_note()} {'CLASH ' + str(clash) if clash else ''}")
    pictured = []
    if not a.no_pictured:
        # round 4 (2026-12-19): churches built to a period picture, each withdrawing a T-4007 massing
        import messiah
        from build_1871_street_walls import landmark_polys, inside
        rl = json.load(open(ROOT / "data/landmarks/1871.json"))
        lms = list(landmark_polys()) + [(L["id"], [tuple(p) for p in L["pts"]]) for L in rl.get("landmarks", []) if L.get("pts")]
        for mod in (messiah,):
            rec = mod.record()
            e, n, rot = mod.where()
            P = CS.poly_world(e, n, rot, rec["phases"][0]["footprint"]["polygon"])
            clash = [lid for lid, L in lms if lid not in (mod.SID, mod.WITHDRAWS)
                     and (any(inside(x, y, L) for x, y in P) or any(inside(x, y, P) for x, y in L))]
            if place.PLAN.on_carriageway(P):
                clash.append("road")
            print(f"{rec['id']:42s} {mod.where_note()} {'CLASH ' + str(clash) if clash else ''}")
            recs.append(rec)
            pictured.append(mod)
    for rec in recs:
        if not a.probe:
            (ROOT / "data/structures" / f"{rec['id']}.json").write_text(json.dumps(rec, indent=1, ensure_ascii=False) + "\n")
    merge_research(a.probe, grace is not None, pictured)


if __name__ == "__main__":
    main()
