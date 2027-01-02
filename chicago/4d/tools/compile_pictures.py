#!/usr/bin/env python3
"""Compile the pictures of each building for its card's Images tab (T-2389).

The owner, 2026-10-11: "As you build each once can you include those photos images of
the house on the card for the house on another tab". The pictures already exist: the
Prairie library's image records (chicago/prairie_1904_v1/research/images/stream-*.json,
merged into data/images.json) with their downloaded copies in the public image store
(kevinrhaas/chicago-images), and the photograph and illustration records in data/sources/
that a structure record cites. This joins them to the structures the walkthrough draws and
writes one slim file per scene, so a card can show its building's pictures without a
visitor's phone fetching the library's 2.5 MB index.

    python3 tools/compile_pictures.py               write data/pictures/<scene>.json
    python3 tools/compile_pictures.py --check       derive in memory and report; write nothing
    python3 tools/compile_pictures.py --self-test   prove the joins and refusals on fixtures

GENERATED, NOT COMMITTED. data/pictures/ is ignored by git and written by publish.sh just
before the mirror. The library is edited by other tickets all the time (T-2368 added 201
held copies in one PR), and a committed derivation of it would go stale on dev the moment
any of them merged — so the file is made from whatever the tree holds when it ships.

WHAT JOINS A PICTURE TO A BUILDING, and nothing else does:
  - 1904: a Prairie structure id carries its street number (`goodman_house_1612_prairie`,
    `glessner_house` is 1800). The library's `by_parcel["prairie_<n>"]` and the records
    whose `building_ids` name a building at that number (buildings-index.tsv) are its
    pictures. A building the index marks demolished before 1904 or absent from the site
    is a different house on the same lot, so its pictures are not this one's.
  - 1893_downtown: only reviewed Prairie plates of the same property in or before
    the fair year. The downtown sidecar index identifies the modeled houses. Neither
    a 1904 camera nor a shared address can identify the appearance of an earlier house.
  - other scenes: a photograph or illustration record in data/sources/ that the
    structure record names, and the picture named by a reference view's camera
    (data/reference_views/<id>/<view>.json, the image gate).
  - a group camera's `card_members` (T-3335): the `also_render` members that camera's
    picture actually shows, named one by one. A whole-fort bird's-eye is a picture of each
    blockhouse and range in it, not only of the anchor its camera hangs on; a member left out
    (hidden behind another, or not drawn) gets nothing. Members never get the camera's spot.
  - a place of the 1893 districts (data/city_places_1893/<id>.json: a building drawn by its own
    module, with no structure record): the picture of every solved camera of it, from the
    committed copy beside the camera, and a link to every other photograph or illustration its
    `source_ids` name. See `add_city_places` for its captions, credit and rights.
  - an accessory (coach house, conservatory, rear or alley building, shed) shows only the
    pictures whose title names that kind of building.

WHAT COUNTS AS A PICTURE OF IT. Maps, site plans, text, permits and documents are kept out
(the library's Images section and the Evidence tab carry those), and so are newspaper
"detail" items, which in this library are portraits of people. What is left is photographs,
prints, plates, postcards and drawings of the building, inside and out.

EVERY PICTURE CARRIES ITS CREDIT. A record without a holder or a creator is not dropped; it
is shown with what it has and says "holder not recorded". A held copy is shown from the
image store; anything else is listed as a link to its holder, never hot-linked.

FOR INSPECT'S PHOTOS TAB (T-2645) each entry also carries, where the data records it:
  - `years`: [earliest, latest] — the library's own `date_earliest`/`date_latest`, or for a
    data/sources record the four-digit years its `date` names. Absent when neither says a
    year: the tab then calls the picture undated, never guesses one.
  - `spot`: where the picture was taken from, ONLY when a solved camera of this building in
    data/reference_views/ names it (the image gate): `u`, `v` and `h` in the structure's
    footprint frame (u east, v north, h metres over its grade), `bearing` (degrees clockwise
    from north, in the same frame) and `pitch`. A drawing's elevation camera, which stands
    hundreds of metres off with a field of view under SPOT_MIN_FOV_DEG to imitate the
    drawing's straight-on look, is not a place anyone stood and carries no spot.
"""

import argparse
import hashlib
import json
import math
import re
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = ROOT.parent / "prairie_1904_v1"
IMAGES = LIBRARY / "data" / "images.json"
BUILDINGS = LIBRARY / "research" / "images" / "buildings-index.tsv"
SOURCES = ROOT / "data" / "sources"
STRUCTURES = ROOT / "data" / "structures"
SIDECARS = ROOT / "data" / "sidecars"
VIEWS = ROOT / "data" / "reference_views"
OUT = ROOT / "data" / "pictures"
PLACE_NAMES = ROOT / "data" / "jaunts" / "_names" / "place-names.json"

# Library kinds and views that are not pictures of a building.
NOT_PICTURE_KINDS = {"document", "permit record", "fire insurance map", "atlas plate"}
NOT_PICTURE_VIEWS = {"text", "map", "site plan"}
# The index's statuses that mean the record is another building on the same lot.
OTHER_HOUSE = re.compile(r"demolished before 1904|absent from this site|likely absent", re.I)
# data/sources types that are pictures.
SOURCE_PICTURE_TYPES = {"photograph", "illustration"}
# Accessories and the words a picture's title uses for them.
ACCESSORY = {
    "coach_house": r"coach|carriage|barn|stable|garage",
    "conservatory": r"conservatory|greenhouse|palm",
    "rear_building": r"rear|coach|carriage|barn|stable",
    "alley_building": r"alley|coach|carriage|barn|stable",
}
# Which numbers the Prairie structures that do not carry one stand at.
NUMBER_OF = {"glessner_house": "1800"}

# A solved camera narrower than this is a drawing's far-off elevation camera, not a spot (T-2645).
SPOT_MIN_FOV_DEG = 5.0
YEAR_RE = re.compile(r"\b(1[6-9]\d\d|20\d\d)\b")

# Sort: how a visitor reads a building — its fronts first, then the street, drawings, rooms.
VIEW_RANK = {
    "front elevation": 0, "oblique front": 0, "side elevation": 1, "rear": 1,
    "entrance detail": 2, "detail": 2, "roof detail": 2, "courtyard": 2, "courtyard detail": 2,
    "street view": 3, "aerial": 3, "plan": 4, "section": 4, "interior": 5,
}
PERIOD_RANK = {"in-period": 0, "near-period": 1, "later": 2}
KIND_RANK = {"photograph": 0, "stereograph": 0, "postcard": 0, "aerial": 0}   # prints 1, drawings 2
KIND_RANK.update({k: 2 for k in ("architectural drawing", "measured drawing")})

KIND_LABEL = {
    "photograph": "PHOTO", "stereograph": "STEREO", "postcard": "POSTCARD",
    "engraving": "ENGRAVING", "lithograph": "LITHO", "publication plate": "PLATE",
    "architectural drawing": "DRAWING", "measured drawing": "MEASURED DWG",
    "bird's-eye view": "BIRD'S-EYE", "aerial": "AERIAL", "newspaper item": "NEWSPAPER",
    "illustration": "ILLUSTRATION",
}


def clip(text, n):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text if len(text) <= n else text[: n - 1].rstrip(" ,;:—-") + "…"


def first_sentence(text, n):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    m = re.match(r"(.+?[.;])(\s|$)", text)
    return clip(m.group(1) if m and len(m.group(1)) > 20 else text, n).rstrip(";,: ")


def load_json(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def building_numbers(tsv_text):
    """pa-id -> street number on Prairie, for buildings that stood on their lot in 1904."""
    out = {}
    for line in tsv_text.splitlines():
        cols = line.split("\t")
        if len(cols) < 2 or not cols[0].startswith("pa-"):
            continue
        status = cols[4] if len(cols) > 4 else ""
        if OTHER_HOUSE.search(status) or "predecessor" in cols[0]:
            continue
        m = re.match(r"(\d{4}) S\. Prairie Avenue$", cols[1].strip())
        if m:
            out[cols[0]] = m.group(1)
    return out


def structure_place(sid):
    """(number on Prairie or None, accessory kind or None) for a structure id."""
    if sid in NUMBER_OF:
        return NUMBER_OF[sid], None
    m = re.search(r"_(\d{4})_prairie(?:_([a-z_]+))?$", sid)
    if not m:
        return None, None
    suffix = m.group(2)
    if sid.startswith("shed_"):
        return m.group(1), "rear_building"
    if suffix in (None, "front"):
        return m.group(1), None
    return m.group(1), suffix if suffix in ACCESSORY else "rear_building"


def library_entry(r, store, primary=True):
    local = r.get("local") or {}
    ref = r.get("reference_copy") or {}
    credit = ref.get("credit") or {}
    held = None
    prefix, base = (store or {}).get("prefix"), (store or {}).get("base_url")
    disp, thumb = local.get("display"), local.get("thumb") or local.get("display")
    if disp and prefix and base and disp.startswith(prefix) and thumb.startswith(prefix):
        held = {"t": thumb[len(prefix):], "f": disp[len(prefix):]}
        px = local.get("original_px")
        if isinstance(px, list) and len(px) == 2 and px[1]:
            held["a"] = round(px[0] / px[1], 3)
    e = {
        "id": r["id"],
        "kind": KIND_LABEL.get(r.get("kind"), clip(r.get("kind"), 16).upper()),
        "view": r.get("view") or None,
        "title": clip(credit.get("title") or r.get("title"), 160),
        "date": clip(credit.get("date") or r.get("date"), 60) or None,
        "creator": clip(credit.get("creator") or r.get("creator"), 120) or None,
        "holder": clip(credit.get("repository") or r.get("repository"), 140) or None,
        "collection": clip(credit.get("collection") or r.get("collection"), 100) or None,
        "url": credit.get("catalog_url") or r.get("catalog_url") or None,
        "rights": r.get("rights") or None,
        "period": r.get("period") or None,
        "street": bool(r.get("streetscape")),
        "library": True,
    }
    if ref:
        e["reference_copy"] = True
    if held:
        e["held"] = held
    lo, hi = r.get("date_earliest"), r.get("date_latest")
    lo, hi = (lo if isinstance(lo, int) else None), (hi if isinstance(hi, int) else None)
    if lo is not None or hi is not None:
        e["years"] = [lo, hi]
    # Held first; the building's own fronts before the street it stands in, and a picture
    # OF it (named first) before one it stands in the corner of; photographs before prints
    # before drawings; then the picture nearest the scene year.
    year = r.get("date_earliest") or r.get("date_latest")
    e["_sort"] = (0 if held else 1, VIEW_RANK.get(r.get("view"), 3), 0 if primary else 1,
                  KIND_RANK.get(r.get("kind"), 1), PERIOD_RANK.get(r.get("period"), 1),
                  abs(year - 1904) if isinstance(year, int) else 999, r["id"])
    return e


def source_years(date):
    """[earliest, latest] of the four-digit years a source record's date names, or None."""
    ys = [int(y) for y in YEAR_RE.findall(str(date or ""))]
    return [min(ys), max(ys)] if ys else None


def camera_spot(cam):
    """Where a solved camera stood, in the structure's footprint frame, or None (T-2645).

    The camera looks along `basis_right_up_forward`'s forward vector where it has one (an
    inclined or rolled photograph), else along `yaw_deg`, level. None for a camera with no
    eye, a diagnostic_only camera, or one narrower than SPOT_MIN_FOV_DEG (a drawing's elevation camera)."""
    if cam.get("diagnostic_only") is True:
        return None
    eye = cam.get("eye")
    if not (isinstance(eye, list) and len(eye) == 3 and all(isinstance(x, (int, float)) for x in eye)):
        return None
    px, f = cam.get("image_px"), cam.get("focal_px")
    if isinstance(px, list) and len(px) == 2 and isinstance(f, (int, float)) and f > 0:
        if math.degrees(2 * math.atan(px[1] / 2 / f)) < SPOT_MIN_FOV_DEG:
            return None
    basis = cam.get("basis_right_up_forward")
    if isinstance(basis, list) and len(basis) == 3 and isinstance(basis[2], list) and len(basis[2]) == 3:
        fe, fn, fu = basis[2]
        bearing = math.degrees(math.atan2(fe, fn))
        pitch = math.degrees(math.asin(max(-1.0, min(1.0, fu))))
    elif isinstance(cam.get("yaw_deg"), (int, float)):
        bearing, pitch = float(cam["yaw_deg"]), 0.0
    else:
        return None
    return {"u": round(eye[0], 2), "v": round(eye[1], 2), "h": round(eye[2], 2),
            "bearing": round(bearing % 360, 1), "pitch": round(pitch, 1)}


def source_entry(d):
    rights = d.get("rights_status")
    years = source_years(d.get("date"))
    e = {
        "id": d["id"],
        "kind": KIND_LABEL.get(d.get("type"), "PICTURE"),
        "view": None,
        "title": first_sentence(d.get("citation"), 160),
        "date": clip(d.get("date"), 60) or None,
        "creator": clip(d.get("author"), 120) or None,
        "holder": first_sentence(d.get("repository"), 140) or None,
        "collection": None,
        "url": d.get("url") or d.get("archived_url") or None,
        "rights": rights.replace("_", " ") if isinstance(rights, str) else None,
        "period": None,
        "street": False,
        "library": False,
        "_sort": (1, 0, 0, 0 if d.get("type") == "photograph" else 1, 1, int(re.search(r"\d{4}", str(d.get("date") or "9999")).group(0))
                  if re.search(r"\d{4}", str(d.get("date") or "")) else 9999, d["id"]),
    }
    if years:
        e["years"] = years
    return e


def is_picture(r):
    if r.get("kind") in NOT_PICTURE_KINDS or r.get("view") in NOT_PICTURE_VIEWS:
        return False
    if r.get("kind") == "newspaper item" and r.get("view") in (None, "detail"):
        return False
    return True


# T-4271. The 1893 district uses some of the same structure IDs as 1904.
# Keep these joins independent of later parcel histories, citations and cameras.
# The single-property plates precede the street views on each card.
DOWNTOWN = "1893_downtown"
PRAIRIE_PLATES = {
    "a16-cgy-landowner-1874-1620-law": ("law_house_1620_prairie",),
    "a16-inland-1890-hj-mcbirney-residence": ("house_1625_prairie",),
    # The edge of this plate shows Pullman before the 1892 remodeling.
    "a16-inland-1891-dexter-residence": ("dexter_house_1721_prairie",),
    "a16-cgy-landowner-1874-1730-dewey": ("house_1730_prairie",),
    "a18-rba-taylor-2135-glessner-ne": ("glessner_house", "keith_house_1808_prairie"),
    "a18-rba-ia-1888-glessner": ("glessner_house",),
    "a18-cornell-adw-glessner": ("glessner_house",),
    "a18-gh-cornell-glessner-rear-c1887": ("glessner_house",),
    "dw-rb-inland-kimball-1801-entrance-plate": ("kimball_house_1801_prairie",),
    "a18-rba-ia-1888-keith-1808": ("keith_house_1808_prairie",),
    "dw-rb-inland-ames-coleman-1811-plate": ("coleman_ames_house_1811_prairie",),
    "cgn-1816-landowner-1874-henderson": ("henderson_house_1816_prairie",),
    "a19-pictorial-1893-ream": ("ream_house_1901_prairie",),
    "a19-pictorial-1893-field": ("marshall_field_house_1905_prairie",
                                 "marshall_field_house_1905_prairie_conservatory"),
    "a20-chicagology-2026-wahl-landowner-1874": ("house_2026_prairie",),
    "dw-aabn-1876-09-30-sherman-2100-plate": ("sherman_house_2100_prairie",),
    "a19-nby-newchicagoalbum-1883-residences": (
        "dent_house_1823_prairie", "marshall_field_house_1905_prairie", "moulton_lowden_house_1912_prairie"),
    "st-picturesque-chicago-1892-prairie-avenue-p199": (
        "glessner_house", "keith_house_1808_prairie", "wheeler_house_1812_prairie"),
    # The 1893 guide numbers these fronts along each curb. Omit the uncertain
    # succession at 1709, the earlier house at 1726 and the renumbered Allerton lot.
    "st-randmcnally-1893-p233-east-1700-1800": (
        "hibbard_house_1701_prairie", "dexter_house_1721_prairie", "pullman_house_1729_prairie",
        "kimball_house_1801_prairie", "coleman_ames_house_1811_prairie"),
    "st-randmcnally-1893-p233-west-1700-1800": (
        "house_1712_prairie", "walker_house_1720_prairie", "house_1730_prairie", "house_1736_prairie",
        "glessner_house", "keith_house_1808_prairie", "wheeler_house_1812_prairie"),
    "st-randmcnally-1893-p269-east-1800-1900": (
        "dent_house_1823_prairie", "doane_house_1827_prairie", "ream_house_1901_prairie",
        "marshall_field_house_1905_prairie", "kellogg_house_1923_prairie", "armour_corwith_house_1945_prairie"),
    "st-randmcnally-1893-p269-west-1800-1900": (
        "henderson_house_1816_prairie", "marsh_house_1824_prairie", "house_1828_prairie",
        "jones_house_1834_prairie", "elbridge_keith_house_1900_prairie", "edson_keith_house_1906_prairie",
        "moulton_lowden_house_1912_prairie"),
}


def downtown_structure_ids(index):
    return {row["id"] for key in ("structures", "context_models") for row in index.get(key, [])}


def prairie_pictures(sids, records, store):
    """Use the held, credited plates directly, without importing the 1904 gallery."""
    cards = {}
    for iid, subjects in PRAIRIE_PLATES.items():
        row = records.get(iid)
        if not row or not is_picture(row):
            continue
        lo, hi = row.get("date_earliest"), row.get("date_latest")
        if not (isinstance(lo, int) and isinstance(hi, int) and lo <= hi <= 1893):
            continue
        if row.get("rights") not in {"public domain", "no known restrictions"}:
            continue
        picture = library_entry(row, store)
        if not (picture.get("held") and picture["url"] and picture["holder"]):
            continue
        picture.pop("_sort")
        for sid in subjects:
            if sid in sids:
                cards.setdefault(sid, []).append({k: v for k, v in picture.items() if v})
    return cards


def derive(images, tsv_text, sources, structure_texts, scenes, views):
    """-> {scene: {"image_store": ..., "by_structure": {sid: [entry, ...]}}}.

    images: the library's merged data/images.json (or None when the library is absent);
    sources: {id: record}; structure_texts: {sid: text of data/structures/<sid>.json};
    scenes: {scene: [sid, ...]}; views: {sid: [camera, ...]}.
    """
    store = (images or {}).get("image_store") or {}
    recs = {r["id"]: r for r in (images or {}).get("images", [])}
    number_of_pa = building_numbers(tsv_text or "")
    pas_at = {}
    for pa, n in number_of_pa.items():
        pas_at.setdefault(n, set()).add(pa)
    by_building = (images or {}).get("by_building", {})
    by_parcel = (images or {}).get("by_parcel", {})
    picture_sources = {k for k, v in sources.items() if v.get("type") in SOURCE_PICTURE_TYPES}
    # A source id is named in a structure record as a value or inside its prose notes.
    src_pat = re.compile(r'(?<![A-Za-z0-9_])(' + "|".join(map(re.escape, sorted(picture_sources, key=len, reverse=True)))
                         + r')(?![A-Za-z0-9_])') \
        if picture_sources else None

    # T-3677: a held library copy that names the reference views it is the exact picture of
    # (`reference_views`, "<structure>/<view>") stands in for those cameras' missing
    # `library_image`, but only while the camera's own photo file is byte-identical to the copy's
    # original (`local.original_sha256`), so a changed or different picture never inherits a spot.
    copy_of_view = {}
    for r in recs.values():
        sha = (r.get("local") or {}).get("original_sha256")
        for v in r.get("reference_views") or []:
            if sha:
                copy_of_view[v] = (r["id"], sha)

    def library_of(cam):
        if cam.get("library_image"):
            return cam["library_image"]
        rid, sha = copy_of_view.get(cam.get("_view"), (None, None))
        return rid if rid and sha == cam.get("_photo_sha256") else None

    # T-3335: a group camera lends its picture to the members it names in `card_members`.
    member_views = {}
    for anchor, cams in views.items():
        for cam in cams:
            rendered = set(cam.get("also_render") or [])
            for m in cam.get("card_members") or []:
                if m in rendered and m != anchor:
                    member_views.setdefault(m, []).append(cam)

    # A structure's own source text is shared across all scene dates.
    # Scan it once, keeping each scene's extra camera citations separate.
    text_citations = {}
    out = {}
    for scene, sids in sorted(scenes.items()):
        by_structure = {}
        out[scene] = {
            "_doc": "GENERATED by chicago/4d/tools/compile_pictures.py at publish — the pictures of each "
                    "building for its card's Images tab, with their credits. Not committed; edit the "
                    "Prairie library's streams or data/sources/, not this file.",
            "scene": scene,
            "image_store": {"base_url": store.get("base_url"), "repository": store.get("repository")}
            if store.get("base_url") else None,
            "library_viewer": "../prairie-1904/" if scene == "1904" else None,
            "by_structure": by_structure,
        }
        if scene == DOWNTOWN:
            out[scene]["by_structure"] = prairie_pictures(sids, recs, store)
            continue  # Never run the ordinary source or camera joins for these houses.
        for sid in sorted(sids):
            entries, seen_urls = {}, set()
            number, accessory = structure_place(sid)
            lib_ids = set()
            if number and scene == "1904":
                lib_ids.update(by_parcel.get(f"prairie_{number}", []))
                for pa in pas_at.get(number, ()):
                    lib_ids.update(by_building.get(pa, []))
            for cam in views.get(sid, []) + member_views.get(sid, []):
                if library_of(cam) and (not cam.get("scene") or cam["scene"] == scene):
                    lib_ids.add(library_of(cam))
            for iid in lib_ids:
                r = recs.get(iid)
                if not r or not is_picture(r):
                    continue
                # A record that names buildings but not this one shows its neighbours, or the
                # house that stood on this lot before (a predecessor is not in number_of_pa).
                named = {number_of_pa.get(b) for b in r.get("building_ids") or []}
                if r.get("building_ids") and number and number not in named:
                    continue
                if accessory and not re.search(ACCESSORY[accessory], r.get("title") or "", re.I):
                    continue
                ids = r.get("building_ids") or []
                entries[iid] = library_entry(r, store, primary=not ids or number_of_pa.get(ids[0]) == number)
            for e in entries.values():
                if e["url"]:
                    seen_urls.add(e["url"])
            if sid not in text_citations:
                text_citations[sid] = set(src_pat.findall(structure_texts.get(sid, ""))) if src_pat else set()
            cited = text_citations[sid].copy()
            cited.update(c["source_id"] for c in views.get(sid, []) if c.get("source_id") in picture_sources)
            cited.update(c["source_id"] for c in member_views.get(sid, [])
                         if c.get("source_id") in picture_sources and (not c.get("scene") or c["scene"] == scene))
            for s_id in sorted(cited):
                d = sources[s_id]
                if s_id in entries or (d.get("url") and d.get("url") in seen_urls):
                    continue
                entries[s_id] = source_entry(d)
            # T-2645: "from this spot", only where this building's own solved camera names it.
            for cam in views.get(sid, []):
                spot = camera_spot(cam)
                for key in (library_of(cam), cam.get("source_id")):
                    if spot and key in entries and "spot" not in entries[key]:
                        entries[key]["spot"] = spot
            if entries:
                ordered = sorted(entries.values(), key=lambda e: e["_sort"])
                for e in ordered:
                    del e["_sort"]
                    for k in [k for k, v in e.items() if v is None or v is False]:
                        if k not in ("held",):
                            del e[k]
                by_structure[sid] = ordered
    return out


def read_tree():
    images = load_json(IMAGES)
    tsv = BUILDINGS.read_text(encoding="utf-8") if BUILDINGS.exists() else ""
    sources = {}
    for f in sorted(SOURCES.glob("*.json")):
        d = load_json(f)
        if isinstance(d, dict) and d.get("id"):
            sources[d["id"]] = d
    structure_texts = {f.stem: f.read_text(encoding="utf-8") for f in sorted(STRUCTURES.glob("*.json"))}
    skip = {"index", "terrain", "exclusions", "fauna_sources", "flora_sources", "flora_clamp", "residents_sources"}
    scenes = {}
    for d in sorted(p for p in SIDECARS.iterdir() if p.is_dir() and re.fullmatch(r"\d{4}", p.name)):
        scenes[d.name] = [f.stem for f in d.glob("*.json") if f.stem not in skip]
    downtown = SIDECARS / DOWNTOWN / "index.json"
    if downtown.exists():
        scenes[DOWNTOWN] = downtown_structure_ids(load_json(downtown))
    # T-4935: the other 1893 districts have no structure records; their buildings are place records.
    for d in sorted(SIDECARS.glob("1893_*")):
        if d.name != DOWNTOWN and (d / "index.json").exists():
            scenes[d.name] = []
    views = {}
    if VIEWS.exists():
        for f in sorted(VIEWS.glob("*/*.json")):
            if f.name.endswith(".match.json"):
                continue
            cam = load_json(f, {})
            if isinstance(cam, dict):
                cam["_view"] = f"{f.parent.name}/{f.stem}"
                photo = (f.parent / cam["photo"]).resolve() if isinstance(cam.get("photo"), str) else None
                if photo and photo.is_file():
                    cam["_photo_sha256"] = hashlib.sha256(photo.read_bytes()).hexdigest()
                views.setdefault(f.parent.name, []).append(cam)
    return images, tsv, sources, structure_texts, scenes, views


def summary(out):
    for scene, doc in out.items():
        bs = doc["by_structure"]
        n = sum(len(v) for v in bs.values())
        held = sum(1 for v in bs.values() for e in v if e.get("held"))
        print(f"   {scene}: {len(bs)} buildings with pictures — {n} pictures, {held} held, {n - held} linked")


def self_test():
    fails = []
    tsv = ("pa-1612-1\t1612 S. Prairie Avenue\tGoodman\t\tinferred present\n"
           "pa-1709-46\t1709 S. Prairie Avenue\tWilliams\t\tdemolished before 1904\n"
           "pa-1709-47\t1709 S. Prairie Avenue\tKellogg\t\tinferred present\n")
    store = {"base_url": "https://example.test/files/", "prefix": "research/images/files/", "repository": "x/y"}
    def img(i, **kw):
        r = {"id": i, "kind": "photograph", "view": "front elevation", "title": i, "building_ids": [],
             "streetscape": False, "period": "in-period", "date_earliest": 1900}
        r.update(kw)
        return r
    held = {"display": "research/images/files/a.jpg", "thumb": "research/images/files/a-thumb.jpg", "original_px": [1200, 800]}
    images = {"image_store": store, "by_parcel": {"prairie_1612": ["map", "front"]},
              "by_building": {"pa-1612-1": ["front", "text", "portrait", "neighbour", "street"],
                              "pa-1709-46": ["old", "before"], "pa-1709-47": ["new"]},
              "images": [img("front", building_ids=["pa-1612-1"], local=held,
                             reference_copy={"credit": {"title": "The front", "repository": "Holder"}}),
                         img("map", kind="atlas plate", view="map"),
                         img("text", kind="newspaper item", view="text"),
                         img("portrait", kind="newspaper item", view="detail"),
                         img("neighbour", building_ids=["pa-1709-47"]),
                         img("street", view="street view", streetscape=True, building_ids=["pa-1612-1", "pa-1709-47"]),
                         img("old", building_ids=["pa-1709-46"]), img("new", building_ids=["pa-1709-47"]),
                         img("before", view="oblique front", streetscape=True, building_ids=["pa-1709-46"]),
                         img("barn", building_ids=["pa-1612-1"], title="Coach house from the alley")]}
    images["by_building"]["pa-1612-1"].append("barn")
    sources = {"plate": {"id": "plate", "type": "illustration", "citation": "A plate of the inn. More.",
                         "url": "https://holder.test/p", "repository": "Holder library."},
               "book": {"id": "book", "type": "book", "citation": "A book."}}
    texts = {"inn": '{"sources": ["plate", "book"]}'}
    scenes = {"1904": ["goodman_house_1612_prairie", "goodman_house_1612_prairie_coach_house",
                       "kellogg_house_1709_prairie"], "1835": ["inn"]}
    views = {"goodman_house_1612_prairie": [
        {"library_image": "front", "eye": [30.0, -5.0, 1.6], "yaw_deg": 290, "image_px": [1200, 800], "focal_px": 1000},
        {"library_image": "street", "eye": [-400, 5.0, 3.0], "yaw_deg": 90, "image_px": [1600, 1500], "focal_px": 47000}]}
    out = derive(images, tsv, sources, texts, scenes, views)
    g = [e["id"] for e in out["1904"]["by_structure"].get("goodman_house_1612_prairie", [])]
    def expect(cond, what):
        if not cond:
            fails.append(what)
    expect(g[:1] == ["front"], f"the held front leads 1612's pictures (got {g})")
    expect("map" not in g and "text" not in g, "maps and text are not pictures of a building")
    expect("portrait" not in g, "a newspaper detail (a portrait) is not a picture of the house")
    expect("neighbour" not in g, "a picture naming only another building is not this one's")
    expect("street" in g, "a street view naming this building is kept")
    f0 = out["1904"]["by_structure"]["goodman_house_1612_prairie"][0]
    expect(f0.get("held") == {"t": "a-thumb.jpg", "f": "a.jpg", "a": 1.5}, f"held copy resolves into the store ({f0.get('held')})")
    expect(f0.get("title") == "The front" and f0.get("holder") == "Holder", "the reference copy's credit is the one shown")
    ch = [e["id"] for e in out["1904"]["by_structure"].get("goodman_house_1612_prairie_coach_house", [])]
    expect(ch == ["barn"], f"a coach house shows only pictures that name it (got {ch})")
    k = [e["id"] for e in out["1904"]["by_structure"].get("kellogg_house_1709_prairie", [])]
    expect("old" not in k and "before" not in k and "new" in k,
           f"a house demolished before 1904 lends its lot no pictures, street views included (got {k})")
    inn = out["1835"]["by_structure"].get("inn", [])
    expect([e["id"] for e in inn] == ["plate"], "a cited illustration source is a picture; a cited book is not")
    expect(inn and "held" not in inn[0] and inn[0].get("url") == "https://holder.test/p", "a source with no held copy is a link")
    # T-2645: the years the data records, and a spot only where a solved camera stood.
    by = {e["id"]: e for e in out["1904"]["by_structure"]["goodman_house_1612_prairie"]}
    expect(by["front"].get("years") == [1900, None], f"a library record carries its own years ({by['front'].get('years')})")
    expect(by["front"].get("spot") == {"u": 30.0, "v": -5.0, "h": 1.6, "bearing": 290.0, "pitch": 0.0},
           f"a solved camera gives its picture a spot ({by['front'].get('spot')})")
    expect("spot" not in by["street"], "a drawing's far-off elevation camera is not a spot")
    diagnostic_views = {"goodman_house_1612_prairie": [dict(views["goodman_house_1612_prairie"][0], diagnostic_only=True)]}
    diagnostic = derive(images, tsv, sources, texts, scenes, diagnostic_views)
    diagnostic_front = next(e for e in diagnostic["1904"]["by_structure"]["goodman_house_1612_prairie"] if e["id"] == "front")
    expect(diagnostic_front == {k: v for k, v in by["front"].items() if k != "spot"},
           "a diagnostic camera retains its picture and credit but offers no historical camera spot")
    expect("spot" not in by.get("barn", {}) and "spot" not in out["1904"]["by_structure"]
           ["goodman_house_1612_prairie_coach_house"][0], "a picture no camera names has no spot")
    expect(source_years("1963 (sheets 1-5); 1965 (sheet 6)") == [1963, 1965] and source_years("n.d.") is None,
           "a source's years are the ones its date names, and none where it names none")
    # T-3335: a group camera's picture reaches the members it names, and only those.
    group_images = dict(images, images=images["images"] + [img("fort", view="aerial", local=held)])
    group_views = {"goodman_house_1612_prairie": [{"library_image": "fort", "scene": "1904", "eye": [0, 90, 60],
                                                   "yaw_deg": 200, "also_render": ["kellogg_house_1709_prairie",
                                                   "goodman_house_1612_prairie_coach_house"],
                                                   "card_members": ["kellogg_house_1709_prairie", "nowhere"]}]}
    group = derive(group_images, tsv, sources, texts, scenes, group_views)["1904"]["by_structure"]
    kg = {e["id"]: e for e in group.get("kellogg_house_1709_prairie", [])}
    expect("fort" in kg and kg["fort"].get("held") and "spot" not in kg["fort"],
           f"a card member shows the group picture, held, with no spot ({sorted(kg)})")
    expect("fort" in {e["id"] for e in group.get("goodman_house_1612_prairie", [])},
           "the group camera's anchor keeps its picture")
    unnamed = {k: [dict(c, card_members=[]) for c in v] for k, v in group_views.items()}
    ug = derive(group_images, tsv, sources, texts, scenes, unnamed)["1904"]["by_structure"]
    expect("fort" not in {e["id"] for e in ug.get("kellogg_house_1709_prairie", [])},
           "a rendered member the camera does not name in card_members gets no picture")
    # T-3677: a held copy naming a camera's view joins it only while the camera's photo is that copy.
    copy_images = dict(images, images=images["images"] + [img("copy", local=dict(held, original_sha256="abc"),
                                                              reference_views=["inn/plate"])])
    cam = {"_view": "inn/plate", "_photo_sha256": "abc", "source_id": "plate", "eye": [5.0, 6.0, 1.7],
           "yaw_deg": 90, "image_px": [1200, 800], "focal_px": 1000}
    joined = {e["id"]: e for e in derive(copy_images, tsv, sources, texts, scenes, {"inn": [cam]})["1835"]["by_structure"]["inn"]}
    expect("copy" in joined and joined["copy"].get("held") and joined["copy"].get("spot", {}).get("u") == 5.0,
           f"a held copy naming the camera's view takes its spot ({sorted(joined)})")
    stale = {e["id"]: e for e in derive(copy_images, tsv, sources, texts, scenes,
                                        {"inn": [dict(cam, _photo_sha256="other")]})["1835"]["by_structure"]["inn"]}
    expect("copy" not in stale and stale["plate"].get("spot"),
           f"a camera whose photo is not the copy keeps its own source entry ({sorted(stale)})")
    tilt = camera_spot({"eye": [0, 0, 2], "basis_right_up_forward": [[1, 0, 0], [0, 0, 1], [0, -0.9950042, 0.0998334]]})
    expect(tilt and tilt["bearing"] == 180.0 and tilt["pitch"] == 5.7, f"a basis camera's bearing and pitch ({tilt})")
    # T-4271. One published sidecar and one additional model. The two scenes
    # can share the very same plate without sharing the camera or the gallery.
    house, loan = "glessner_house", "dexter_house_1721_prairie"
    ids = downtown_structure_ids({"structures": [{"id": house}], "context_models": [{"id": loan}]})
    taylor, dexter = "a18-rba-taylor-2135-glessner-ne", "a16-inland-1891-dexter-residence"
    later = "a18-rba-ia-1888-glessner"
    def plate(i, end):
        return img(i, date_earliest=1887, date_latest=end, repository="Museum", local=held,
                   rights="public domain", catalog_url="https://holder.test/" + i)
    photos = {"image_store": store, "images": [
        plate(taylor, 1889), plate(dexter, 1891), plate(later, 1904), plate("other", 1888)]}
    views = {house: [{"library_image": taylor, "eye": [1, 2, 3], "yaw_deg": 90},
                     {"library_image": "other", "eye": [2, 0, 3], "yaw_deg": 60}]}
    both = derive(photos, "", sources, {house: '"plate"'}, {"1904": [house], DOWNTOWN: ids}, views)
    prairie = both[DOWNTOWN]["by_structure"]
    expect({s: [p["id"] for p in items] for s, items in prairie.items()} == {house: [taylor], loan: [dexter]},
           "Prairie cards require a reviewed subject and a plate dated through 1893")
    expect(not both[DOWNTOWN]["library_viewer"] and not any("spot" in p for v in prairie.values() for p in v)
           and any(p.get("spot") for p in both["1904"]["by_structure"][house]),
           "the 1904 camera and gallery stay in 1904")
    field = "marshall_field_house_1905_prairie"
    glass = field + "_conservatory"
    image = "a19-pictorial-1893-field"
    cards = prairie_pictures({field, glass}, {image: plate(image, 1893)}, store)
    expect(set(cards) == {field, glass} and cards[field] == cards[glass],
           "the 1893 plate shows the house and its conservatory together")
    # The 1893 districts' places: a committed copy with credit, a link where the record says so.
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp) / "shop"
        folder.mkdir()
        (folder / "front.jpg").write_bytes(b"x")
        src = {k: {"id": k, "type": t, "rights_status": r, "rights_note": n, "citation": f"The {k} picture of the shop.",
                   "author": "A. Maker", "date": "1895", "repository": "Holder", "url": f"https://holder.test/{k}"}
               for k, t, r, n in (("open", "photograph", "public_domain", ""),
                                  ("unsettled", "photograph", "check_required", "Read for forms only."),
                                  ("kept", "photograph", "check_required", "Read for form only; no copy is committed."),
                                  ("page", "website", "check_required", ""), ("book", "book", "public_domain", ""))}
        def cam(view, source):
            return {"_view": f"shop/{view}", "source_id": source, "photo": "front.jpg", "eye": [1, 2, 3], "yaw_deg": 5}
        def cards(**more):
            made = {"1893_x": {"scene": "1893_x", "by_structure": {}}}
            shop = {"id": "shop", "module": "shop", "scene": "1893_x", "label": "The shop", "source_ids": ["open", "book", "kept"]}
            add_city_places(made, [{**shop, **more}], src, {"shop": [cam("a", more.pop("shows", "open"))]}, root=Path(tmp))
            return made["1893_x"]["by_structure"]["shop"]
        first, link = cards(pictures={"a": {"caption": "The front."}})
        expect(first["held"] == {"f": "1893_x-plates/shop--front.jpg", "t": "1893_x-plates/shop--front-thumb.jpg"}
               and first["caption"] == "The front." and first["holder"] == "Holder" and "spot" not in first,
               f"a place shows its camera's committed copy, captioned and credited ({first})")
        expect(link["id"] == "kept" and "held" not in link, "a source that keeps no copy is a link")
        expect(any(p.get("reference_copy") and p["rights"] == "rights not settled" for p in cards(shows="unsettled")),
               "an unsettled source's copy is marked a reference copy")
        expect(not any("held" in p for p in cards(shows="kept")), "a committed copy is not shown against its record")
        expect("date" not in cards(shows="page")[0], "a web page's date is not its picture's")
        try:
            cards(pictures={"no-such-view": {}})
            fails.append("a caption for a view that does not exist is refused")
        except ValueError:
            pass
    for fail in fails:
        print(f"FAIL: {fail}")
    if fails:
        return 1
    print("OK: joins, filters, accessories, demolished lots and credits all behave")
    return 0


def add_place_names(out, names):
    """T-3436: Go to names each building the way the jaunts do ('Pullman House', from
    data/jaunts/_names/place-names.json) once it has read this file: its Places rows and its
    Photos. A building the file does not name keeps its record's title in the app."""
    for scene, doc in out.items():
        known = (names or {}).get(scene) or {}
        doc["names"] = {sid: known[sid] for sid in sorted(known) if isinstance(known.get(sid), str)}
    return out



# The fair is a set of named buildings in a district mesh, without individual
# sidecar files. Join by explicit exhibit and sightline, never by title or lot.
# Only the reviewed pedestrian cameras below may offer From this spot.
GALLERY_1893 = {
    "stock": "This is an architectural drawing. It has no camera position.",
    "agriculture": "The fitted camera falls inside the Manufactures and Liberal Arts Building.",
    **dict.fromkeys(("machinery", "mines", "transportation", "arts", "japan"),
                    "The fitted camera position is over water."),
    **dict.fromkeys(("horticulture", "manufactures", "government"),
                    "The photograph was fitted from an elevated viewpoint."),
}
# Ground distance toward the subject on the horizontal center ray. These
# visitor comparisons preserve the survey fit in sightlines.json. See
# docs/RESEARCH/worlds-fairs/1893/EXHIBIT-PHOTOS.md for the obstructions.
COMPARISON_M_1893 = {
    "anthropology": 6, "cairo": 22, "cairo_minaret": 10, "libbey_field": 29,
}
WALK_1893 = {"electricity", "woman", "illinois", "chinese", "vienna", "german",
             "java", "libbey", "dairy", *COMPARISON_M_1893}


def add_exposition(doc, images, sources, *, root=ROOT):
    # The sparse browser builds omit research documents. Like 1933, keep
    # both compiler inputs with the fair survey.
    folder = root / "data/traces/fairgrounds/1893"
    notes = load_json(folder / "exhibits.json")
    controls = load_json(folder / "sightlines.json")
    if not isinstance(notes, dict) or not isinstance(controls, dict):
        raise ValueError(f"Missing 1893 exhibits.json or sightlines.json in {folder}")
    context = load_json(root / "data/context/1893.json")
    sites = [b for district in context["fair_districts"] for b in district["buildings"]]
    sites.extend(context["fair_basin"]["sites"])
    sites.append(context["fair_landmark"])
    by_id = {b["id"]: b for b in sites}
    if set(by_id) != set(notes) or len(sites) != len(notes):
        raise ValueError("1893 exhibit notes must identify every site exactly once")
    titles = {"flinn_1893_official_guide": "Flinn, Official Guide (1893)",
              "union_news_jackson_park_1893": "Union News fair plan (1893)",
              "official_directory_columbian_1893": "Handy, Official Directory (1893)",
              "official_views_columbian_1893": "Official Views (1893), with Andrews (1905)",
              "tribune_ferris_wheel_1893": "Chicago Tribune (1893)",
              "barrett_1894_electricity": "Barrett, Electricity at the Columbian Exposition (1894)",
              "rand_mcnally_1893_exposition_handbook": "Rand, McNally Handbook of the Exposition (1893)"}
    doc["exhibitSources"] = {k: {"title": title, "url": sources[k]["url"]} for k, title in titles.items()}
    doc["exhibits"] = {}
    for sid, (text, source, page) in notes.items():
        if not text.strip() or source not in titles or not page.strip():
            raise ValueError(f"Missing visitor text or source locator for {sid}")
        doc["exhibits"][sid] = {"text": text, "source": source, "page": page}
    if not images:
        return
    seen = set()
    for row in images["images"]:
        key = row.get("fair_1893_sightline")
        if not key:
            continue
        sid = row["fair_1893_structure"]
        view = controls[key]
        if key in seen or sid != view["structure_id"]:
            raise ValueError(f"Duplicate or mismatched 1893 plate {key}")
        seen.add(key)
        picture = library_entry(row, images["image_store"])
        picture.pop("_sort")
        picture["street"] = False
        # Several views have the same kind and orientation. Give the two
        # Cairo and Libbey plates their distinct, reviewed display titles.
        picture["exhibit_caption"] = row["title"]
        if not picture.get("held") or not picture["holder"] or not picture["url"]:
            raise ValueError(f"Missing held copy or credit for {key}")
        if key in WALK_1893:
            if row["kind"] != "photograph":
                raise ValueError(f"A drawn view cannot have a photo spot ({key})")
            # Local ENU axes. Retain the survey's height for evidence. As for
            # Prairie photographs, visitors stand at their own eye height.
            u, v = by_id[sid]["parts"][0]["pts"][0]
            e, n = view["origin_en"]
            x, y, h = (value / view["scale"] for value in view["eye"])
            # The scans include shift and cropping. Aim at the ray through
            # the image center, which can differ from the optical axis.
            right, up, axis = view["basis_right_up_forward"]
            w, height = view["image_px"]
            cx, cy = view["principal_px"]
            forward = [a + (r * (w / 2 - cx) + b * (cy - height / 2)) / view["focal_px"]
                       for a, r, b in zip(axis, right, up)]
            bearing = math.atan2(forward[0], forward[1])
            closer = COMPARISON_M_1893.get(key, 0)
            x += closer * math.sin(bearing)
            y += closer * math.cos(bearing)
            picture["spot"] = {
                "u": round(e + x - u, 4), "v": round(n + y - v, 4), "h": round(h, 3),
                "bearing": round(math.degrees(bearing) % 360, 4),
                "pitch": round(math.degrees(math.atan2(forward[2], math.hypot(*forward[:2]))), 4),
            }
            if closer:
                picture["spot"]["closer_m"] = closer
        else:
            picture["view_note"] = GALLERY_1893[key]
        doc["by_structure"].setdefault(sid, []).append(picture)
    if seen != WALK_1893 | GALLERY_1893.keys() or WALK_1893 & GALLERY_1893.keys():
        raise ValueError("Every registered 1893 plate needs a unique viewpoint decision")


def add_reference_views(doc, scene, names, *, root=ROOT):
    """Public reading links. Keep external sources separate from stored plates and cameras."""
    rows = load_json(root / f"data/traces/fairgrounds/{scene}/reference-views.json")
    teich_views = {
        "teich-417065": "Adler Planetarium · COP1357",
        "teich-416721": "Cascades of the Months · COP1016",
        "teich-417261": "Circular Court of the Electrical Building · COP133",
        "teich-416852": "Entrance to Horticultural Building · COP1148",
        "teich-417028": "Entrance to Hall of Religion · COP1352",
        "teich-417071": "East Entrance to Hall of Religion · COP1164",
        "teich-415152": "Hall of Religion from Board Walk · COP1353",
    }
    doc["fairReferences"] = {}
    for sid, pages in rows.items():
        if sid not in names or not pages:
            raise ValueError(f"Unknown or empty {scene} reference subject {sid}")
        references = []
        for key, entry in pages.items():
            caption = entry.get("caption") if isinstance(entry, dict) else entry
            if not isinstance(caption, str) or not caption.strip():
                raise ValueError(f"Missing {scene} comparison for {sid} on {key}")
            years = [int(scene), int(scene)]
            if isinstance(entry, dict):
                # Individually credited, dated views outside the numbered guide series.
                if not re.fullmatch(r"[a-z]+-[a-z0-9]+", key) or not all(
                        isinstance(entry.get(k), str) and entry[k].strip()
                        for k in ("url", "title", "holder")):
                    raise ValueError(f"Incomplete reference {scene} {sid} {key}")
                url, title, holder = entry["url"], entry["title"], entry["holder"]
                # A later view can document surviving fabric. Preserve the date
                # of the evidence separately from the date of the scene.
                if "years" in entry:
                    years = entry["years"]
                    if not (isinstance(years, list) and len(years) == 2 and
                            all(type(y) is int for y in years) and 1800 <= years[0] <= years[1] <= 2100):
                        raise ValueError(f"Invalid dating for {scene} {sid} {key}")
                link = urlsplit(url)
                if link.scheme != "https" or link.netloc not in {
                        "upload.wikimedia.org", "chicagology.com", "archive.org", "calisphere.org",
                        "neonatology.net", "www.nps.gov"}:
                    raise ValueError(f"Unexpected reference URL for {scene} {sid} {key}")
            elif scene == "1893" and re.fullmatch(r"shepp-[0-9]{3}", key):
                page = int(key[6:])
                if page not in range(23, 526, 2):
                    raise ValueError(f"Invalid Shepp page for {sid} on {key}")
                title = f"Shepp’s World’s Fair Photographed · Page {page}"
                holder = "James W. and Daniel B. Shepp via Internet Archive"
                url = f"https://archive.org/download/sheppsworldsfair00shep_0/page/{page}.jpg"
            elif scene == "1933" and re.fullmatch(r"viewbook-[1-9][0-9]?", key):
                scan = int(key[9:])
                if not 4 <= scan <= 69:
                    raise ValueError(f"Invalid Official View Book scan for {sid} on {key}")
                title = f"A Century of Progress, Official View Book · Scan {scan}"
                holder = "A Century of Progress via Internet Archive"
                url = f"https://archive.org/details/officialviewbook00cent/page/n{scan}/mode/1up"
            elif re.fullmatch(r"loc-[0-9]{10}", key):
                url = f"https://www.loc.gov/pictures/item/{key[4:]}/"
                title = f"Photographs and prints · Item {key[4:]}"
                holder = "Library of Congress"
            elif scene == "1933" and key in ("uic-44", "uic-45", "uic-50", "uic-327", "uic-1131", "uic-1133", "uic-1533"):
                url = f"https://collections.carli.illinois.edu/digital/collection/uic_cop/id/{key[4:]}"
                title = f"A Century of Progress · UIC {key[4:]}"
                holder = "University of Illinois Chicago Library"
                years = [1932, 1932] if key in ("uic-1131", "uic-1133") else [1933, 1934]
            elif scene == "1933" and key in teich_views:
                url = f"https://collections.carli.illinois.edu/digital/collection/nby_teich/id/{key[6:]}"
                title = teich_views[key]
                holder = "Newberry Library, Curt Teich Postcard Archives"
                if key in ("teich-417261", "teich-416721"):
                    years = [1933, 1934]  # The card does not distinguish the two seasons.
            elif not re.fullmatch(r"[1-9][0-9]*", key) or int(key) > (115 if scene == "1893" else 235):
                raise ValueError(f"Invalid {scene} reference for {sid} on {key}")
            elif scene == "1893":
                url = f"https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_{key}"
                title = f"Official Views of the World’s Columbian Exposition · Plate {key}"
                holder = "Project Gutenberg"
            else:
                url = f"https://archive.org/details/officialguideboo00centu/page/n{key}/mode/1up"
                title = f"A Century of Progress, Official Guide · Scan {key}"
                holder = "University of Illinois Urbana-Champaign via Internet Archive"
            references.append(dict(id=f"source-{scene}-{key}", title=title, url=url, holder=holder,
                                   caption=caption, years=years))
        doc["fairReferences"][sid] = references


def add_fair_pictures(out, scene, *, root=ROOT):
    """Scene positions for fair exteriors that have no individual house placement."""
    doc = out[scene]
    context = load_json(root / f"data/context/{scene}.json")
    sites_by_id = {item["id"]: item for district in context["fair_districts"] for item in district["buildings"]}
    names = {key: item["label"] for key, item in sites_by_id.items()}
    # These freestanding landmarks use a centre rather than a district polygon.
    centred = {site["id"]: site for site in (context["fair_landmark"], *context.get("fair_basin", {}).get("sites", []))}
    names.update({sid: site["label"] for sid, site in centred.items()})
    # Bridge records have axes, not district polygons. They support reading
    # links independently of the camera and footprint checks for held plates.
    bridge_ids = {b["id"] for b in context.get("lagoon_bridges", [])}
    if context.get("north_bridge"):
        bridge_ids.add(context["north_bridge"]["id"])
    add_reference_views(doc, scene, names.keys() | bridge_ids, root=root)
    for bridge in [*context.get("lagoon_bridges", []), context.get("north_bridge")]:
        if bridge and bridge.get("label"):
            names[bridge["id"]] = bridge["label"]
    refs = set(doc.get("fairReferences", {})) | set(doc["by_structure"])
    doc["archiveNames"] = {sid: names[sid] for sid in sorted(refs & names.keys())}
    base = f"https://kevinrhaas.github.io/chicago-images/fair-{scene}/files/"
    if not doc.get("image_store"):
        doc["image_store"] = {"base_url": base, "repository": "kevinrhaas/chicago-images"}
    seen = {entry["id"] for rows in doc["by_structure"].values() for entry in rows}
    for row in load_json(root / f"data/traces/fairgrounds/{scene}/photos.json"):
        key, sites = row["id"], row["sites"]
        if (key in seen or not re.fullmatch(r"[a-z0-9-]+", key) or not sites
                or len(set(sites)) != len(sites) or not set(sites) <= names.keys()):
            raise ValueError(f"Duplicate or unknown fair picture or building: {key}, {sites}")
        seen.add(key)
        if (not all(row.get(k) for k in ("title", "caption", "credit", "rights", "rights_basis"))
                or not all(row[k].startswith("https://") for k in ("catalog_url", "image_url", "fetched_from"))
                or not all(re.fullmatch("[0-9a-f]{64}", row[k]) for k in ("display_sha256", "thumb_sha256"))
                or (row["rights"] != "public domain" and not row.get("reference_copy"))):
            raise ValueError(f"Missing fair picture provenance: {key}")
        if "spot" in row:
            spot = row["spot"]
            if (row["kind"] == "PRINT" or spot["frame"] != "scene"
                    or not all(math.isfinite(spot[k]) for k in ("u", "v", "bearing", "pitch", "h", "fov"))
                    or not (0 < spot["h"] < 2.1 and 0 < spot["fov"] < 180 and -90 < spot["pitch"] < 90)):
                raise ValueError(f"Invalid fair walking viewpoint: {key}")
        # A high camera or a composite plate cannot have a walking spot.
        # Keep the alternative with its subject, including on shared panoramas.
        views = row.get("walk_views", {})
        if "walk_views" in row:
            if (scene != "1933" or "spot" in row or row["kind"] != "PHOTO"
                    or not row.get("view_note", "").strip() or set(views) != set(sites)):
                raise ValueError(f"Invalid ground comparisons for {key}")
            for sid, pose in views.items():
                if (set(pose) != {"e", "n", "yaw", "pitch"}
                        or not all(math.isfinite(v) for v in pose.values())
                        or not (0 <= pose["yaw"] < 360 and -60 <= pose["pitch"] <= 60)):
                    raise ValueError(f"Invalid ground comparison for {key} at {sid}")
        entry = {k: row[k] for k in ("id", "kind", "title", "caption", "creator", "rights",
                                     "reference_copy", "years", "spot") if k in row}
        entry.update(holder=row["credit"], url=row["catalog_url"],
                     date=str(row["years"][0]) if row.get("years") else None,
                     held={"f": base + key + ".jpg", "t": base + key + "-thumb.jpg"})
        for sid in sites:
            doc["names"][sid] = names[sid]
            picture = entry
            if views:
                picture = dict(entry, walk_view=views[sid], view_note=row["view_note"])
            if scene == "1893":
                # From this spot uses the same first surveyed vertex as the
                # 1893 fitted views. A shared plate has one walking destination,
                # on the first (central) exhibit, and stays visible on the others.
                picture = dict(entry)
                spot = picture.pop("spot", None)
                if spot and sid == sites[0]:
                    # Match recordFor in context.js for all centre-based sites.
                    if sid in centred:
                        u, v = centred[sid]["e"], centred[sid]["n"]
                    else:
                        u, v = sites_by_id[sid]["parts"][0]["pts"][0]
                    picture["spot"] = {k: spot[k] for k in ("bearing", "pitch", "h", "fov")}
                    picture["spot"].update(u=round(spot["u"] - u, 4), v=round(spot["v"] - v, 4))
                    picture["view_note"] = "Estimated position at walking height."
                elif spot:
                    picture["view_note"] = f"Open {names[sites[0]]} to stand near the camera position."
                else:
                    picture["view_note"] = row["view_note"]
            doc["by_structure"].setdefault(sid, []).append(picture)


# Only exact, credited source scans with a recorded display basis may ship here.
# SHA-256 and crop descriptions are in each asset directory's README.
LANDMARKS = {
    "loc_stereo_1s12371_sherman_house": (
        "landmarks_1871_t3688/loc_1s12371_sherman_house_left.jpg",
        "f2896201165ff9c92a8386805bd7ed8ba22893600a47b13fe3fa6a1219ee0ed6",
        "Sherman House at Clark and Randolph before the fire, left half of a stereograph."),
    "loc_stereo_1s47902_crosbys_opera_house": (
        "landmarks_1871_t3688/loc_1s47902_crosbys_opera_house_left.jpg",
        "f54a7c0b010db2510c0f59d2e0fa6fe69ef92f7c1d21567b67c6d38471c4d6a3",
        "Crosby’s Opera House on Washington Street before the fire, left half of a stereograph."),
    "loc_stereo_1s12325_court_house": (
        "landmarks_1871_t3688/loc_1s12325_court_house_left.jpg",
        "e0950504e4fa06d6e9360f453e405719a588a1287fefb92bf0a54cf758f45c8c",
        "The Court House before the fire, left half of a stereograph."),
    "andreas_1885_v2_academy_of_design_plate": (
        "landmarks_1871_t3920/andreas_1885_v2_p558_academy_of_design.jpg",
        "df56751d52db6d3fd0a0bad91d9c38ebb0a4add8e96d412d9e50bb09581cdd98",
        "The Academy of Design before the fire, shown in an 1885 engraving."),
}


def add_landmarks(doc, sources, write=False):
    for key, (filename, digest, caption) in LANDMARKS.items():
        path = SOURCES / "assets" / filename
        src = sources[key]
        if (src.get("rights_status") not in ("no_known_restrictions", "public_domain")
                or not all(src.get(k) for k in ("repository", "author", "url", "date"))
                or hashlib.sha256(path.read_bytes()).hexdigest() != digest):
            raise ValueError(f"Check display credit, rights and source scan for {key}")
        records = [p for items in doc["by_structure"].values() for p in items if p["id"] == key]
        if not records:
            raise ValueError(f"No building cites {key}")
        full = f"1871-plates/{key}.jpg"
        thumb = f"1871-plates/{key}-thumb.jpg"
        for p in records:
            # These are source scans, not the library camera's own matching copy.
            p.pop("spot", None)
            p.update(held={"f": full, "t": thumb}, title=src["citation"], caption=caption,
                     date=src["date"], years=source_years(src["date"].split(" (")[0]),
                     holder=src["repository"].split(". The left half")[0])
        if write:
            write_scan(path, full, thumb)


PLACES = ROOT / "data" / "city_places_1893"
# A committed copy is shown unless its own record says it may not be.
LINK_ONLY = re.compile(r"\blink[- ]only\b|\bno copy (?:is|may be)\b|\bnot (?:to )?be (?:copied|reproduced|shown)\b", re.I)
PLACE_COPY_PX, PLACE_COPY_QUALITY = 1280, 78


def link_only(source):
    return (source.get("rights_status") == "restricted"
            or bool(LINK_ONLY.search(str(source.get("rights_note") or ""))))


def read_places(folder=PLACES):
    """The buildings drawn one module each; the folder's map plans carry no module."""
    found = [load_json(p) for p in sorted(Path(folder).glob("*.json"))]
    return [p for p in found if isinstance(p, dict) and p.get("module")]


def plain_date(text):
    """'1888-07' and '1893-11-11' as a visitor writes them."""
    text = re.sub(r"\s*\(publication\)", "", str(text or "")).strip()
    m = re.fullmatch(r"(\d{4})-(\d\d)(?:-(\d\d))?", text)
    if not m:
        return text or None
    month = ("January", "February", "March", "April", "May", "June", "July", "August",
             "September", "October", "November", "December")[int(m.group(2)) - 1]
    return " ".join(filter(None, (str(int(m.group(3))) if m.group(3) else "", month, m.group(1))))


def place_entry(source, note):
    """One picture of a place: its source's credit, with the caption and date the place gives it."""
    e = source_entry(source)
    e.pop("_sort")
    e["date"] = plain_date(e["date"])
    e["title"] = clip(str(source.get("citation") or "").replace("[", "").replace("]", ""), 200)
    if e["holder"] and e["holder"].count("(") > e["holder"].count(")"):
        e["holder"] += ")"   # cut at a semicolon inside its brackets
    if source.get("type") not in SOURCE_PICTURE_TYPES:
        # A page or newspaper that prints the picture: its own date is not the picture's.
        e["kind"] = KIND_LABEL["illustration" if source.get("type") == "newspaper" else "photograph"]
        if source.get("type") != "newspaper":
            e["creator"], e["date"] = "photographer not named", None
            e.pop("years", None)
    if source.get("rights_status") == "check_required":
        e["rights"] = "rights not settled"
    for key in ("caption", "date", "years"):
        if key in note:
            e[key] = note[key]
    return e


def add_city_places(out, places, sources, views, *, write=False, root=VIEWS):
    """The 1893 districts' places, general over data/city_places_1893/: a new record with a
    solved camera needs nothing here.

    A camera names its picture's source (`source_id`) and the committed copy (`photo`). That copy
    is published with its scene, small enough to send, with the source's credit. A source whose
    rights are not settled is marked as a reference copy, as the Prairie library's are (owner,
    2026-10-11: pictures are brought in with their attribution), and one whose record
    says link only, or that no copy is kept, is a link to its holder. The place may say more in
    `pictures`: {view: {caption, date, years}}, whose order is the card's; "<other place>/<view>"
    there borrows a picture that also shows this one, and a source's id captions its link. No picture carries a camera spot: these
    frames turn with their building and many of the cameras stood at windows."""
    files = {}
    for place in places:
        doc = out.get(place.get("scene"))
        if doc is None:
            raise ValueError(f"{place['id']}: no pictures file for scene {place.get('scene')}")
        notes = place.get("pictures") or {}
        cams = {}
        for cam in views.get(place["id"], []):
            view = cam["_view"].split("/")[1]
            if "." not in view:   # <view>.points.json is the camera's working, not a camera
                cams[view] = cam
        own_sources = place.get("source_ids", [])
        for key in notes:
            if key in own_sources:
                continue
            if "/" in key:
                cams[key] = next((c for c in views.get(key.split("/")[0], []) if c["_view"] == key), None)
            if cams.get(key) is None:
                raise ValueError(f"{place['id']}: pictures names no such view: {key}")
        order = [k for k in notes if k in cams] + sorted(set(cams) - set(notes))
        entries, used, shown = [], set(), set()
        for key in order:
            cam = cams[key]
            source = sources.get(cam.get("source_id"))
            if not source:
                raise ValueError(f"{cam['_view']}: no source record for its picture")
            used.add(source["id"])
            photo = (root / cam["_view"]).parent / str(cam.get("photo") or "")
            if link_only(source) or not photo.is_file():
                used.discard(source["id"])
                continue
            photo = photo.resolve()
            if photo in shown:
                continue
            shown.add(photo)
            # The copy is named for the folder that holds it, so two places share one file.
            name = re.sub(r"[^a-z0-9_-]+", "-", f"{photo.parent.name}--{photo.stem}".lower())
            full, thumb = (f"{place['scene']}-plates/{name}{end}.jpg" for end in ("", "-thumb"))
            entry = place_entry(source, notes.get(key, {}))
            entry.update(id=f"{source['id']}--{cam['_view'].split('/')[1]}", held={"f": full, "t": thumb})
            if not (entry.get("holder") or entry.get("creator")):
                raise ValueError(f"{cam['_view']}: a picture is never shown without its credit")
            if entry["rights"] == "rights not settled":
                entry["reference_copy"] = True
            entries.append(entry)
            files[full] = (photo, thumb)
        for sid in own_sources:
            source = sources.get(sid)
            if source and source.get("type") in SOURCE_PICTURE_TYPES and sid not in used:
                used.add(sid)
                entries.append(place_entry(source, notes.get(sid, {})))
        if entries:
            doc["by_structure"][place["id"]] = [
                {k: v for k, v in e.items() if v is not None and v is not False} for e in entries]
        doc.setdefault("archiveNames", {})[place["id"]] = place["label"]
    if write:
        import shutil
        for folder in {f.split("/")[0] for f in files}:
            shutil.rmtree(OUT / folder, ignore_errors=True)
        for full, (photo, thumb) in files.items():
            write_scan(photo, full, thumb, PLACE_COPY_PX)
    return files


def write_scan(path, full, thumb, full_px=None):
    (OUT / full).parent.mkdir(parents=True, exist_ok=True)
    (OUT / full).write_bytes(path.read_bytes())
    # The standalone publish and frame checks run with system Python.
    # Keep the same paths on builds without the optional image tools.
    try:
        from PIL import Image
    except ImportError:
        (OUT / thumb).write_bytes(path.read_bytes())
    else:
        if full_px:
            with Image.open(path) as image:
                image.thumbnail((full_px, full_px), getattr(Image, "Resampling", Image).LANCZOS)
                small = OUT / full
                image.convert("RGB").save(small, quality=PLACE_COPY_QUALITY, optimize=True, progressive=True)
                if small.stat().st_size > path.stat().st_size:
                    small.write_bytes(path.read_bytes())
        with Image.open(path) as image:
            image.thumbnail((480, 480), getattr(Image, "Resampling", Image).LANCZOS)
            image.convert("RGB").save(OUT / thumb, quality=85)


def plan_detail(doc, src, key, title, caption, date, year, credit, marks, sites, write):
    """Draw only the measured boxes in sheet coordinates, never a guessed streetscape."""
    if src['rights_status'] != 'public_domain' or not src['url'].startswith('https://'):
        raise ValueError(f"Check plan credit and rights for {key}")
    file = f"{doc['scene']}-plates/{key}.svg"
    for sid in sites:
        name = load_json(SIDECARS / doc['scene'] / f'{sid}.json')['name']
        doc['names'].setdefault(sid, name)
        doc['by_structure'].setdefault(sid, []).append(dict(
            id=key, kind="MAP", view="plan", title=title, caption=caption,
            date=date, years=[year, year], creator=src['author'], holder=credit,
            rights="public domain", url=src['url'], held={"t": file, "f": file}))
    if not write:
        return
    # A numbered reading key below the diagram keeps even the smallest boxes legible.
    from html import escape
    left, top, right, bottom = [fn(axis) for fn, axis in zip((min, min, max, max),
                               zip(*(box for box, _ in marks)))]
    scale = min(730 / (right-left), 290 / (bottom-top))
    ox, oy = 400 - scale*(left+right)/2, 227 - scale*(top+bottom)/2
    height = 458 + 30 * len(marks)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="{height*2}" viewBox="0 0 800 {height}">',
           f'<title>{escape(title)}</title><rect width="800" height="{height}" fill="#fff8e7"/>',
           '<g font-family="sans-serif" fill="#22382e" font-size="22">',
           f'<text x="34" y="48" font-family="serif" font-size="32">{escape(title)}</text>']
    for i, ((x, y, x2, y2), label) in enumerate(marks):
        x, x2, y, y2 = ox+scale*x, ox+scale*x2, oy+scale*y, oy+scale*y2
        letter = chr(65+i)
        svg += [f'<rect x="{x:.2f}" y="{y:.2f}" width="{x2-x:.2f}" height="{y2-y:.2f}" '
                'stroke="#2b5a50" stroke-width="2" fill="#accab4" fill-opacity=".54"/>',
                f'<text x="{(x+x2)/2:.2f}" y="{(y+y2)/2+7:.2f}" text-anchor="middle">{letter}</text>',
                f'<text x="34" y="{414+30*i}">{letter} · {escape(label)}</text>']
    svg += [f'<text x="34" y="{height-18}" font-size="18">Redrawn from the plan · boxes mark ink on the sheet, not surveyed walls.</text>',
            '</g></svg>']
    (OUT / file).parent.mkdir(parents=True, exist_ok=True)
    (OUT / file).write_text('\n'.join(svg), encoding='utf-8')


def add_early_plates(out, sources, write=False):
    trace = load_json(ROOT / 'data/traces/whistler_1808_fort_dearborn.json')
    parts = {p['part']: p for group in ('outside_the_stockade', 'north_bank')
             for p in trace[group]['parts']}
    src = sources['whistler_1808_fort_dearborn_draught']
    for key, title, caption, labels in [
        ('trading-house', 'Outside the fort · Whistler, 1808',
         'Redrawn plan detail. Find the trading house west of the fort and the bake house beside the agent’s house.',
         {'factory': 'Trading house', 'bake_house': 'Bake house', 'agents_house': 'Agent’s house',
          'interpreters_house': 'Interpreter’s house'}),
        ('gardens', 'Gardens and shops · Whistler, 1808',
         'Redrawn plan detail. Compare the two garden plots and the shops beside the smaller one.',
         {'officers_garden': 'Officers’ garden', 'sutlers_garden': 'Sutler’s garden',
          'merchants_shop': 'Merchant’s shop', 'armourers_shop': 'Armourer’s shop'}),
        ('north-bank', 'North bank · Whistler, 1808',
         'Redrawn plan detail. Three houses share number 31. Identifying the families in each house is an inference.',
         {'no31_west': 'Western house', 'no31_middle': 'Middle house', 'no31_east': 'Eastern house',
          'no32': 'Horse mill'}),
    ]:
        marks = [(parts[k]['sheet_px'], label + (f" · No. {parts[k]['index_no']}" if parts[k]['index_no'] else ''))
                 for k, label in labels.items()]
        plan_detail(out['1812'], src, key, title, caption, '1808 plan · reprinted in 1913', 1808,
                    'Quaife, Chicago and the Old Northwest (1913), facing p. 164 · Project Gutenberg',
                    marks, [parts[k]['record'] for k in labels], write)

    trace = load_json(ROOT / 'data/traces/harrison_1830_us_factors_house.json')
    plan_detail(out['1835'], sources[trace['source_id']], 'factors-house', 'U.S. Factor’s House · Harrison, 1830',
                'Redrawn detail. The label touches the largest mark. It may refer to the whole group.',
                '1830 plan · published in 1884', 1884, 'Andreas, History of Chicago, vol. 1, p. 113 · Internet Archive',
                [(b['bbox_px'], label) for b, label in zip(trace['blocks'],
                    ['Largest mark beside the label', 'Northwest bar', 'Southern block'])],
                ['fort_dearborn_us_factors_house'], write)
    for key, scan, digest, year in [
        ('trowbridge_first_jail_gale_1902', 'gale-n79.jpg',
         'd1fa0afa1dcd10af3b97ba11b46510fd71dd6504f6f9574aba73828e0fefb85a', 1836),
        ('trowbridge_sauganash_hotel', 'gale-n49.jpg',
         '8cc3904241f5ee86962075f653f925788008cb38ce215e63ee3ffb587eb2e591', 1835),
    ]:
        path = SOURCES / 'assets' / key / scan
        src = sources[key]
        items = [p for records in out['1835']['by_structure'].values() for p in records if p['id'] == key]
        if (not items or src['rights_status'] != 'public_domain'
                or not src['url'].startswith('https://') or hashlib.sha256(path.read_bytes()).hexdigest() != digest):
            raise ValueError(f'Check the plate and attribution for {key}')
        full, thumb = f'1835-plates/{key}.jpg', f'1835-plates/{key}-thumb.jpg'
        for p in items:
            p.update(held={'t': thumb, 'f': full}, kind='ILLUSTRATION', title=src['citation'],
                     caption=src['citation'].split(' (published')[0] + '.', rights='public domain',
                     date=f'Published 1902 · depicts {year}', years=[1902, 1902],
                     creator='W. E. S. Trowbridge', holder='E. O. Gale, Reminiscences of Early Chicago and Vicinity · Internet Archive')
        if write:
            write_scan(path, full, thumb)

    # A walk stop or a point on a street centreline, never a historical camera.
    streets = {s['id']: s['path_local_enu_m'] for s in load_json(ROOT / 'data/streets/1835.json')['streets']}
    (x, y), (x2, y2) = streets['randolph'][-2:]
    jail_e = 469  # opposite the public square's northwest corner
    jail_view = (jail_e, round(y + (jail_e-x)*(y2-y)/(x2-x), 2))
    bridge_view = next((x, y) for x, y in streets['south_water'] if x == 699)
    for scene, stops in {
        '1812': {'first_fort_outer_factory': 'first_fort_factory_front',
                 'first_fort_outer_officers_garden': 'first_fort_gardens',
                 'first_fort_outer_sutlers_garden': 'first_fort_gardens',
                 'ouilmette_house_1812': 'ouilmette_house_front', 'lalime_house_1812': 'lalime_house_front'},
        '1835': {'sauganash_hotel': 'sauganash', 'wolf_point_tavern': 'forks',
                 'log_jail': jail_view, 'log_jail_keeper_house': jail_view,
                 'dearborn_street_drawbridge': bridge_view},
    }.items():
        anchors = {a['id']: a for a in load_json(ROOT / 'data/scenes' / f'{scene}.json')['anchors']}
        for sid, stop in stops.items():
            if isinstance(stop, str):
                e, n = anchors[stop]['local_e'], anchors[stop]['local_n']
            else:
                e, n = stop
            # Sidecars locate the footprint origin, which is often a corner.
            record = load_json(SIDECARS / scene / f'{sid}.json')
            target = record['placement']
            u, v = [(min(axis)+max(axis))/2 for axis in zip(*record['footprint']['polygon'])]
            angle = math.radians(target.get('rotation_deg', 0))
            de = target['local_e'] + u*math.cos(angle) + v*math.sin(angle) - e
            dn = target['local_n'] - u*math.sin(angle) + v*math.cos(angle) - n
            yaw = math.degrees(math.atan2(de, dn)) % 360
            for p in out[scene]['by_structure'][sid]:
                if p.get('held') and not p.get('spot'):
                    p.update(walk_view=dict(e=e, n=n, yaw=round(yaw, 2), pitch=0),
                             view_note='Estimated comparison at walking height. The original has no recorded camera position.')


def add_reading(doc):
    """A page reading references the existing credited plate, never a second gallery index."""
    pages = {
        '1893': ('administration_building_1893', 'official-views-1893-23', 'Official Views · Plate 23'),
        DOWNTOWN: ('glessner_house', 'st-randmcnally-1893-p233-west-1700-1800', 'Rand McNally · Prairie Avenue, page 233'),
        '1933': ('hall_of_science_1933', 'guide-hall-of-science-1933', 'Book of the Fair · Hall of Science'),
    }
    if doc['scene'] not in pages:
        return
    site, ident, title = pages[doc['scene']]
    p = next((p for p in doc['by_structure'].get(site, []) if p['id'] == ident), None)
    if not (p and p.get('held', {}).get('f') and p['held'].get('t') and p.get('holder')
            and p.get('rights') == 'public domain' and p.get('url', '').startswith('https://')):
        raise ValueError(f'Check scan, credit and original for {ident}')
    year = int(doc['scene'][:4])
    entry = {k: p[k] for k in ('url', 'creator', 'holder', 'rights') if p.get(k)}
    # Official Views, electronic edition (Andrews, 1905, ch. V), Rand McNally
    # west frontage strip (p. 233), and Book of the Fair, landscaping (leaf 88).
    entry['excerpt'] = {
        '1893': '“Looking from the peristyle the eye met the Administration Building, a rare exemplification of the French school”',
        DOWNTOWN: '1812 · 1808 · 1800 · 18th Street · 1736 · 1730 · 1726 · 1720 · 1712 · 1702',
        '1933': '“424 acres of barren, sandy, man-made land — wrested from the bottom of Lake Michigan”',
    }[doc['scene']]
    entry.update(id=f'read-{ident}', reading=ident, kind='DOCUMENT', title=title, date=str(year), years=[year, year])
    doc.setdefault('documents', {}).setdefault(site, []).insert(0, entry)


def add_documents(doc, sources, texts):
    """Index cited maps and documents without changing the building's photo gallery."""
    index = {}
    records = {sid: texts.get(sid, "") for sid in doc["by_structure"]}
    context = ROOT / "data/context" / f"{doc['scene']}.json"
    if context.exists():
        records[""] = json.dumps(load_json(context).get("source_ids", []))
    for sid, text in records.items():
        keys = set(re.findall(r'"([a-zA-Z0-9_-]+)"', text))
        for key in sorted(keys):
            source = sources.get(key)
            if not source or source.get("type") not in ("map", "manuscript", "legal"):
                continue
            if not source.get("url") or not source.get("citation"):
                continue
            entry = source_entry(source)
            entry.pop("_sort")
            entry.update(title=clip(source["citation"], 220),
                         kind="MAP" if source["type"] == "map" else "DOCUMENT")
            index.setdefault(sid, []).append({k: v for k, v in entry.items() if v})
    if index:
        doc["documents"] = index


def downtown_comparisons(doc):
    """Public comparisons from the district's Prairie Avenue anchor, not camera fits."""
    scene = load_json(ROOT / "data/scenes/1893_downtown.json")
    anchor = next(a for a in scene["anchors"] if a["id"] == "prairie_1800")
    e, n = anchor["local_e"], anchor["local_n"]
    # Aim at each frontage in this district's own sidecar coordinates. Keith is
    # immediately south of Glessner. Neither inherits a camera from another scene.
    for sid, key in (("glessner_house", "a18-rba-taylor-2135-glessner-ne"),
                     ("keith_house_1808_prairie", "a18-rba-ia-1888-keith-1808")):
        row = next((p for p in doc["by_structure"].get(sid, []) if p["id"] == key), None)
        if not row:
            continue
        house = load_json(SIDECARS / DOWNTOWN / f"{sid}.json")
        placement = house["placement"]
        polygon = house["footprint"]["polygon"]
        u = max(x for x, _ in polygon)
        v = (max(y for _, y in polygon) + min(y for _, y in polygon)) / 2
        angle = math.radians(placement["rotation_deg"])
        de = placement["local_e"] + u * math.cos(angle) + v * math.sin(angle) - e
        dn = placement["local_n"] - u * math.sin(angle) + v * math.cos(angle) - n
        row["walk_view"] = dict(e=e, n=n, yaw=round(math.degrees(math.atan2(de, dn)) % 360, 2), pitch=8)
        row["view_note"] = "Compare the front from Prairie Avenue. The original camera position is unknown."


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    inputs = read_tree()
    out = add_place_names(derive(*inputs), load_json(PLACE_NAMES) if PLACE_NAMES.exists() else None)
    add_landmarks(out["1871"], inputs[2], write=not a.check)
    add_early_plates(out, inputs[2], write=not a.check)
    add_exposition(out["1893"], inputs[0], inputs[2])
    for scene in ("1893", "1933"):
        add_fair_pictures(out, scene)
    if DOWNTOWN in out:
        downtown_comparisons(out[DOWNTOWN])
    places = read_places()
    add_city_places(out, places, inputs[2], inputs[5], write=not a.check)
    # A place record names its maps and papers the way a structure record does.
    texts = {**inputs[3], **{p["id"]: json.dumps(p.get("source_ids", [])) for p in places}}
    # Other years can be searched without loading their whole structure registry.
    # Leave the short titles used for navigation and camera ownership untouched.
    for scene, doc in out.items():
        add_documents(doc, inputs[2], texts)
        add_reading(doc)
        labels = doc.get("archiveNames", {})
        if scene == DOWNTOWN:
            index = load_json(SIDECARS / scene / "index.json")
            labels.update({m["id"]: m["name"] for m in index.get("context_models", [])
                           if m.get("name") and m["id"] in doc["by_structure"]})
            context = load_json(ROOT / "data/context/1893_downtown.json")
            labels.update({house["id"]: house["label"] for house in context["prairie_houses"]
                           if house.get("label") and house["id"] in doc["by_structure"]})
        for sid in sorted(doc["by_structure"]):
            if sid in doc["names"]:
                continue
            path = SIDECARS / scene / f"{sid}.json"
            if path.is_file():
                label = load_json(path).get("name")
                if label:
                    labels[sid] = label
        if labels:
            doc["archiveNames"] = labels
    if not IMAGES.exists():
        print(f"   note: {IMAGES.relative_to(ROOT.parent)} is absent — 1904 has only its cited sources")
    if a.check:
        summary(out)
        print("OK: pictures derive (generated at publish; nothing written)")
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    for scene, doc in out.items():
        (OUT / f"{scene}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    summary(out)
    print(f"wrote {OUT.relative_to(ROOT)}/<scene>.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
