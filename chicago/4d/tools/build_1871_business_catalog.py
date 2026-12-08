#!/usr/bin/env python3
"""Publish scan-reviewed directory readings; optionally export the citywide OCR review queue."""
import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_1871_directory_fronts import CONTEXT, OUT, ROOT, citywide_address_re, page_index

CATALOG = OUT.with_name("business_catalog.json")
RESEARCH = ROOT / "data/research/directories/edwards_1871"
NOTES = RESEARCH / "catalog_notes.json"
FOOTE_ID = "dewitt_c_poole_57_randolph"
STREETS = {
    "West Lake": r"(?:West|W\.?)\s+Lake",
    "West Randolph": r"(?:West|W\.?)\s+Randolph",
    "West Madison": r"(?:West|W\.?)\s+Madison",
    "North Clark": r"(?:North|N\.?)\s+Clark",
    "South Water": r"(?:South|S\.?)\s+Water",
}
TARGET = re.compile(r"\b(?:" + "|".join(f"(?P<s{i}>{v})" for i, v in enumerate(STREETS.values())) + r")\b", re.I)
RESIDENCE = re.compile(r"\b(?:r|h|bds|res)\.\s+", re.I)


def read_catalog(ocr, audit):
    fronts = json.loads(OUT.read_text())
    source = fronts["source_id"]
    raw = ocr.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    if sha != fronts["trade_weight_audit"]["ocr_sha256"]:
        raise ValueError("Unrecognized OCR edition or byte encoding")
    lines = raw.decode().split("\n")
    pages = page_index(lines)
    classified = next(i for i, line in enumerate(lines) if "Classified List of all Trades" in " ".join(line.split()))
    alpha = next(i for i, page in enumerate(pages) if i > 9000 and page >= 60)
    faces = {f["id"]: f for f in fronts["faces"]}
    firms = []
    for firm in fronts["firms"]:
        row = {k: firm[k] for k in ("id", "name", "trade", "address", "numbers", "listings")}
        row.update(number=row["numbers"][0], street=faces[firm["face"]]["street"],
                   source_id=source, date=1871, location_status="located", face=firm["face"])
        if firm["id"] == FOOTE_ID:
            row["aliases"] = [row["name"]]
            row["name"] = "Dewitt C. Foote"
            row["name_note"] = "Both printed entries read Foote. Indexed OCR form: Dewitt C. Poole."
            row["listings"] = [
                dict(row["listings"][0], scan_image=318),
                dict(section="classified", page=996, scan_image=993, line=264043,
                     text=lines[264042].strip()),
            ]
        firms.append(row)
    reviewed = {}
    with (RESEARCH / "readings.tsv").open() as notes:
        for r in csv.DictReader(notes, delimiter="\t"):
            start, end = int(r["line"]), int(r["end"])
            numbers = [int(n) for n in r["numbers"].split(",")]
            listings = [dict(section="classified", page=int(r["page"]), line=start, end_line=end,
                             text="\n".join(lines[start-1:end]).strip(), scan_image=int(r["image"]))]
            for span in filter(None, (r["alpha_lines"] or "").split(",")):
                bounds = [int(v) for v in span.split("-")]
                n, last = bounds[0], bounds[-1]
                listings.append(dict(section="alphabetical", page=pages[n-1], line=n, end_line=last,
                                     text="\n".join(lines[n-1:last]).strip(), page_basis="OCR running page"))
                reviewed[n] = r["street"]
            reviewed[end] = r["street"]
            row = dict(id=f"edwards_1871_c_{start}", name=r["name"], trade=r["trade"],
                       address=" and ".join(map(str, numbers)) + " " + r["street"],
                       numbers=numbers, number=numbers[0], street=r["street"], date=1871,
                       source_id=source, location_status="unlocated", listings=listings)
            if r["aliases"]:
                row["aliases"] = r["aliases"].split("|")
            firms.append(row)

    notes = json.loads(NOTES.read_text())
    for firm in firms:
        if firm["id"] in notes:
            firm["research"] = notes[firm["id"]]

    address = citywide_address_re(json.loads(CONTEXT.read_text()))
    city = Counter()
    counts = defaultdict(Counter)
    seen_reviewed = set()
    for i in range(alpha, len(lines)):
        n = i + 1
        line = lines[i]
        section = "alphabetical" if i < classified else "classified"
        business = RESIDENCE.split(line, maxsplit=1)[0] if i < classified else line
        matches = list(TARGET.finditer(line))
        city_matches = list(address.finditer(line)) if re.search(r"\d", line) else []
        if city_matches:
            city[section] += 1
        streets = {list(STREETS)[int(m.lastgroup[1:])] for m in matches}
        if n in reviewed:
            streets.add(reviewed[n])
        statuses = {}
        for street in sorted(streets):
            if reviewed.get(n) == street:
                status = "accepted"
                seen_reviewed.add(n)
            elif not re.search(STREETS[street], business, re.I):
                status = "rejected_residence"
            else:
                status = "awaiting_review"
            counts[street][status] += 1
            statuses[street] = status
        if audit and (streets or city_matches):
            record = dict(line=n, page=pages[i], section=section, raw=line, disposition=statuses,
                          address_candidates=[m.group() for m in city_matches])
            audit.write(json.dumps(record, ensure_ascii=False) + "\n")
    assert seen_reviewed == set(reviewed)
    return dict(schema=1, source_id=source, date=1871, ocr_sha256=sha, firms=firms,
                audit=dict(citywide_numbered_candidate_lines=city, target_listing_lines=counts))


def validate(catalog):
    fronts = json.loads(OUT.read_text())
    with (RESEARCH / "readings.tsv").open() as f:
        readings = list(csv.DictReader(f, delimiter="\t"))
    firms = {f["id"]: f for f in catalog["firms"]}
    assert len(firms) == len(catalog["firms"]) == len(fronts["firms"]) + len(readings)
    for old in fronts["firms"]:
        row = firms[old["id"]]
        assert all(row[k] == old[k] for k in ("face", "trade", "address", "numbers"))
        if old["id"] == FOOTE_ID:
            assert row["name"] == "Dewitt C. Foote" and row["aliases"] == [old["name"]]
            first, second = row["listings"]
            assert first == dict(old["listings"][0], scan_image=318)
            assert second["page"] == 996 and second["line"] == 264043 and second["scan_image"] == 993
            assert " ".join(second["text"].split()) == "Foote Dewitt C. 57 Randolph"
        else:
            assert row["name"] == old["name"] and row["listings"] == old["listings"]
    notes = json.loads(NOTES.read_text())
    assert {key: row["research"] for key, row in firms.items() if "research" in row} == notes
    for key, note in notes.items():
        cited = {firms[key]["source_id"]} | {c["source_id"] for c in note["citations"]}
        assert all(set(a["sources"]) <= cited for a in note["attributes"].values())
    assert catalog["ocr_sha256"] == fronts["trade_weight_audit"]["ocr_sha256"]
    assert len({(r["name"], r["street"], r["numbers"]) for r in readings}) == len(readings)
    for r in readings:
        row = firms["edwards_1871_c_" + r["line"]]
        assert row["location_status"] == "unlocated" and "face" not in row
        assert row["source_id"] == fronts["source_id"] and row["date"] == 1871
        assert row["street"] == r["street"] and row["name"] == r["name"]
        assert row.get("aliases", []) == (r["aliases"].split("|") if r["aliases"] else [])
        assert row["numbers"] == [int(n) for n in r["numbers"].split(",")]
        assert row["trade"] == r["trade"] and row["listings"][0]["scan_image"] == int(r["image"])
        assert all(l["line"] > 0 and l["page"] > 0 and l["text"] for l in row["listings"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ocr", type=Path)
    parser.add_argument("--audit-jsonl", type=Path, help="write citywide raw OCR candidates")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.audit_jsonl and not args.ocr:
        parser.error("--audit-jsonl requires --ocr")
    if args.ocr:
        if args.audit_jsonl:
            with args.audit_jsonl.open("w") as out:
                catalog = read_catalog(args.ocr, out)
        else:
            catalog = read_catalog(args.ocr, None)
        validate(catalog)
        output = json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n"
        if args.check:
            assert CATALOG.read_text() == output, "Regenerate business_catalog.json"
        else:
            CATALOG.write_text(output)
    elif args.check:
        validate(json.loads(CATALOG.read_text()))
    else:
        parser.error("provide --ocr or --check")
