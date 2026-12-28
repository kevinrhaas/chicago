#!/usr/bin/env python3
"""No 1835 building stands in the ground, or over it, in the native Unreal preview (T-1473).

    python3 tools/check_unreal_ground_contact.py              the gate
    python3 tools/check_unreal_ground_contact.py --report     every structure, worst first
    python3 tools/check_unreal_ground_contact.py --self-test  the old rule and three faults must fire

The owner, 2026-09-20: multiple Unreal buildings sink into the ground. The importer bedded each
one at the lowest of 25 points across its mesh's BOUNDING BOX, which reaches past the eaves and
into the empty corner beside a wing, onto ground no wall stands on. The web renderer had the
same fault and fixed it with T-3029; `renderers/unreal/Scripts/ground_contact.py` now holds
the importer to the same feet.

This stands every structure as the importer does and measures the contact at the record's own
footprint and doors, on the committed heightfield. `verify_scene.py` holds the imported level to
the same limits with its actors' real heights and traces against the imported terrain.
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "renderers/unreal/Scripts")]
import ground_contact as gc  # noqa: E402
from heightfield import Heightfield  # noqa: E402

SCENE = "1835"


def load():
    scene = json.loads((ROOT / f"data/scenes/{SCENE}.json").read_text())
    field = Heightfield.load(ROOT / "data/terrain/epochs" / scene["terrain_epoch"])
    doors, town = gc.load_doors(ROOT), []
    for row in json.loads((ROOT / f"data/sidecars/{SCENE}/index.json").read_text())["structures"]:
        sid = row if isinstance(row, str) else row["id"]
        side = json.loads((ROOT / f"data/sidecars/{SCENE}/{sid}.json").read_text())
        if side.get("asset"):
            prims, box = gc.read_mesh(ROOT / "assets" / side["asset"])
            town.append((side, gc.feet_of(prims), box, doors.get(sid, [])))
    return field, town


def old_height(side, feet, box, field):
    """The importer's rule before T-1473: the lowest of a 5 x 5 grid over the bounding box."""
    p = side["placement"]
    return min(field.height(*gc.to_enu(p["local_e"], p["local_n"], p.get("rotation_deg") or 0.0, x, z))
               for x, z in gc.box_grid(box))


def measure(field, town, height_of):
    rows = {}
    for side, feet, box, doors in town:
        if gc.STANDS_ON.get(side["archetype"]) != "water":
            rows[side["id"]] = gc.contact(height_of(side, feet, box), gc.wall_points(side, feet),
                                          doors, field.height)
    return rows


def tiny_glb(positions, normals, indices):
    data = struct.pack(f"<{len(positions)}f{len(normals)}f{len(indices)}I", *positions, *normals, *indices)
    cut = [0, 4 * len(positions), 4 * (len(positions) + len(normals)), len(data)]
    head = json.dumps({
        "buffers": [{"byteLength": len(data)}], "materials": [{"doubleSided": True}],
        "bufferViews": [{"buffer": 0, "byteOffset": a, "byteLength": b - a} for a, b in zip(cut, cut[1:])],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": len(positions) // 3, "type": "VEC3",
                       "min": [min(positions[k::3]) for k in range(3)], "max": [max(positions[k::3]) for k in range(3)]},
                      {"bufferView": 1, "componentType": 5126, "count": len(normals) // 3, "type": "VEC3"},
                      {"bufferView": 2, "componentType": 5125, "count": len(indices), "type": "SCALAR"}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1}, "indices": 2, "material": 0}]}]}).encode()
    head += b" " * (-len(head) % 4)
    return (struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(data)) + struct.pack("<I4s", len(head), b"JSON")
            + head + struct.pack("<I4s", len(data), b"BIN\0") + data)


def corners(pos, idx):
    """Each face as its three places, in no order: turning a face, or giving it corners of its own, changes none."""
    return [sorted(tuple(pos[3 * i:3 * i + 3]) for i in idx[t:t + 3]) for t in range(0, len(idx) - 2, 3)]


def floors(town):
    """Every master the importer turns (T-1360): a floor still facing down or unlit, a moved corner."""
    out, total = [], 0
    with tempfile.TemporaryDirectory() as d:
        copy = Path(d) / "turned.glb"
        for side, *_ in town:
            master = ROOT / "assets" / side["asset"]
            data, turned = gc.floors_up(master)
            copy.write_bytes(data)
            again = gc.floors_up(copy)[1]
            a, b = gc.read_mesh(master), gc.read_mesh(copy)
            total += turned
            if again:
                out.append(f"{side['id']}: {again} floors still face down")
            if gc.dark_floors(copy):
                out.append(f"{side['id']}: {gc.dark_floors(copy)} turned floors keep normals that point down")
            if a[1] != b[1] or [corners(*p) for p in a[0]] != [corners(*p) for p in b[0]]:
                out.append(f"{side['id']}: turning its floors changed its shape")
    return out, total


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()
    field, town = load()

    def now(side, feet, box):
        return gc.stand(side["archetype"], side["placement"], feet, box, field.height)

    rows = measure(field, town, now)
    if args.self_test:
        cases = {
            "the old bounding-box rule sinks the Green Tree":
                (lambda s, f, b: old_height(s, f, b, field), "green_tree_tavern: sunk"),
            "a house anchored at its origin hangs off a slope":
                (lambda s, f, b: field.height(s["placement"]["local_e"], s["placement"]["local_n"]), ": gap"),
            "a town lowered 0.4 m is buried at its doors":
                (lambda s, f, b: now(s, f, b) - 0.4, "sauganash_hotel: door"),
            "a town raised 0.1 m floats":
                (lambda s, f, b: now(s, f, b) + 0.1, "sauganash_hotel: gap"),
        }
        bad = 0
        for label, (rule, needle) in cases.items():
            found = gc.failures(measure(field, town, rule))
            ok = any(needle in f for f in found)
            bad += not ok
            print(f"   self-test | {'ok  ' if ok else 'FAIL'} {label} ({len(found)} refusals)")
            for f in [f for f in found if needle in f][:2]:
                print(f"   self-test |      {f}")
        raft = next(t for t in town if t[0]["id"] == "south_branch_raft_bridge")
        turned = gc.floors_up(ROOT / "assets" / raft[0]["asset"])[1]
        bad += not turned
        print(f"   self-test | {'ok  ' if turned else 'FAIL'} the raft bridge is wound face down ({turned} faces)")
        # A street: one face down, and a face of no area on one of its corners.
        with tempfile.TemporaryDirectory() as d:
            street = Path(d) / "street.glb"
            street.write_bytes(tiny_glb([0, 0, 0, 1, 0, 0, 0, 0, 1], [0, -1, 0] * 3, [0, 1, 2, 0, 0, 1]))
            street.write_bytes(gc.floors_up(street)[0])
            lit = gc.floors_up(street)[1] == 0 and gc.dark_floors(street) == 0
        bad += not lit
        print(f"   self-test | {'ok  ' if lit else 'FAIL'} a turned street is lit though a face of no area shares its corner")
        # A deck wound face down, and a wall that shares two of its corners and keeps their normals.
        with tempfile.TemporaryDirectory() as d:
            deck, copy = Path(d) / "deck.glb", Path(d) / "turned.glb"
            deck.write_bytes(tiny_glb([0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -1, 0], [0, -1, 0] * 4, [0, 1, 2, 0, 3, 1]))
            data, turned = gc.floors_up(deck)
            copy.write_bytes(data)
            (was, wall), (now, both) = (gc.read_mesh(f)[0][0] for f in (deck, copy))
            ok = (turned == 1 and gc.dark_floors(copy) == 0 and gc.floors_up(copy)[1] == 0
                  and corners(was, wall) == corners(now, both) and list(both[3:]) == [0, 3, 1] and len(now) == 3 * 6)
            deck.write_bytes(tiny_glb([0, 0, 0, 1, 0, 0, 0, 0, 1], [0, 1, 0] * 3, [0, 1, 2]))
            data, turned = gc.floors_up(deck)
            copy.write_bytes(data)
            ok = ok and turned == 1 and gc.dark_floors(copy) == 0  # normals that point up already stay
        bad += not ok
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} a turned deck is lit though a wall shares its corners, and the wall stays")
        print(f"check_unreal_ground_contact self-test: {'PASS' if not bad else f'{bad} FAILED'}")
        return 1 if bad else 0

    if args.report:
        old = measure(field, town, lambda s, f, b: old_height(s, f, b, field))
        kind = {s["id"]: s["archetype"] for s, *_ in town}

        def cm(v):
            return "    -" if v is None else f"{v:5.2f}"
        print("metres; was = the old bounding-box rule, now = the feet rule\n"
              "sunk was  now   door was  now   uphill now  structure (archetype)")
        for sid in sorted(rows, key=lambda i: -max(old[i]["sunk"], old[i]["door"] or 0, old[i]["buried"])):
            a, b = old[sid], rows[sid]
            print(f"   {cm(a['sunk'])} {cm(b['sunk'])}     {cm(a['door'])} {cm(b['door'])}"
                  f"        {cm(b['buried'])}  {sid} ({kind[sid]})")
    faults, turned = floors(town)
    found = gc.failures(rows) + faults
    for f in found:
        print("FAIL " + f)
    print(f"check_unreal_ground_contact: {len(rows)} structures on the ground, "
          f"{len(town) - len(rows)} on the water, {len(gc.KNOWN)} known faults shared with the web, "
          f"{turned} floors turned to face up: "
          + ("PASS" if not found else f"{len(found)} FAIL"))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
