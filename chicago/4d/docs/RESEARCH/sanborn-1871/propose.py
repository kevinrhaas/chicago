"""Print a separate source correction for T-4482. Nothing is written to the tree."""
import argparse
import difflib
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / "tools"))
from register_sanborn_1868_9 import serialize_rows


# Trace coordinates are in the ledger's 2000 px rendering. Each box is rounded
# outward or inward to its nearest pixel. See README for the source readings.
REJECT = {
    9: {"s9_t0002": (1887, 66, 1901, 78), "s9_t0910": (103, 1408, 120, 1424)},
    3: {"s3_t0603": (177, 1453, 526, 1485), "s3_t0608": (1199, 1448, 1204, 1487),
        "s3_t0611": (1204, 1390, 1220, 1487)},
    10: {"s10_t0022": (1965, 54, 1980, 83)},
    15: {"s15_t1752": (62, 1430, 73, 1442)},
}


def verify_scans(directory):
    ledger = json.loads(Path("data/traces/sanborn_1868_9/ledger.json").read_text())
    sources = {row["sheet"]: row["source"]["fetched"] for row in ledger["rows"]}
    for sheet in sorted(set(REJECT) | {8, 24, 29}):
        scan = directory / f"{sheet}.jpg"
        if hashlib.sha256(scan.read_bytes()).hexdigest() != sources[sheet]["rendered_sha256"]:
            raise ValueError(f"Expected ledger rendering for sheet {sheet}")
        print(f"Verified {scan}", file=sys.stderr)


def verify_outcomes():
    """Never propose removing a trace that now supplies a building or reading."""
    drawn = json.loads(Path("data/traces/sanborn_1868_9/drawn_1871.json").read_text())
    for remove in REJECT.values():
        for key in remove:
            code, target = drawn["outcomes"][key]
            reason = "on no block:" if key == "s9_t0910" else "not drawn: its block's outlines and streets disagree"
            if target is not None or not drawn["reasons"][code].startswith(reason):
                raise ValueError(f"Review changed town use of {key}")


def correction(sheet, remove):
    path = Path(f"data/traces/sanborn_1868_9/tracings/sheet_{sheet:02}.json")
    before = path.read_text()
    doc = json.loads(before)
    if serialize_rows(doc, "buildings") != before:
        raise ValueError(f"Review serialization of {path}")
    affected = {b["id"]: b for b in doc["buildings"] if b["id"] in remove}
    if set(affected) != set(remove):
        raise ValueError(f"Review trace IDs on sheet {sheet}")
    for key, row in affected.items():
        x, y = zip(*row["pixel_polygon"])
        bounds = tuple(round(v) for v in (min(x), min(y), max(x), max(y)))
        if (bounds != remove[key] or row["storeys"] is not None
                or row["lettering"] or row["use_label"] or row["figure"] != "none found"):
            raise ValueError(f"Review updated reading of {key}")
    doc["buildings"] = [b for b in doc["buildings"] if b["id"] not in remove]
    doc["dropped"]["T-4482 printed numbers, index frame or track lines"] = len(remove)
    after = serialize_rows(doc, "buildings")
    return "".join(difflib.unified_diff(before.splitlines(True), after.splitlines(True),
                                        fromfile=f"a/{path}", tofile=f"b/{path}"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scans", type=Path, help="Verify local 2000 px ledger images, named by sheet number.")
    args = parser.parse_args()
    if args.scans:
        verify_scans(args.scans)
    verify_outcomes()
    sys.stdout.write("".join(correction(sheet, remove) for sheet, remove in REJECT.items()))
