#!/usr/bin/env python3
"""Compile per-scene provenance sidecars from the dataset.

    python3 tools/compile_scene.py --scene 1835
    python3 tools/compile_scene.py --all
    python3 tools/compile_scene.py --all --check     # re-derive, change nothing

The renderer reads these, never the raw dataset. That is deliberate: the sidecar
is a flattened, resolved view of one structure at one date, with its citations
already joined in — so the walkthrough and the archival record cannot drift apart,
and the renderer never has to reimplement the phase-resolution rule.

"Cannot drift apart" was a statement about the design and not a check on it until
`--check` existed: the derived files are committed so the site needs no build step,
and a record edited without a recompile shipped a walkthrough quoting the previous
dataset. `tools/check.sh` re-derives them on every commit for the same reason it
re-derives the liberties — drift is a gate failure, not a discovery.

Pure Python, no Blender. See docs/GLB-CONTRACT.md § "The sidecar".
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

sys.path.insert(0, str(ROOT / "tools"))
from occupied_footprints import additional_parts  # noqa: E402
from period_models import period_models  # noqa: E402
from review_constraint import record_reason  # noqa: E402
from tiers import tier_ladder, tier_label  # noqa: E402
from exclusion_scope import ruled_for  # noqa: E402
from associations import HOME_KINDS, WORK_KINDS, read_bounds  # noqa: E402
sys.path.insert(0, str(ROOT / "generators"))
from common.materials import fabric_tone  # noqa: E402
from common import versions as V  # noqa: E402
from grade_structures import grade_street  # noqa: E402
import readable_text  # noqa: E402
from flag_form_contract import compiled_form_attributes  # noqa: E402
from scene_selection import selection_errors, structure_is_selected  # noqa: E402


CHECK = False
DRIFT: list[str] = []

_GRADER = None


def structure_grader():
    """The structure grade (AGENTS.md rule 12, T-2686): one picture join for the whole run."""
    global _GRADER
    if _GRADER is None:
        from grade_structures import grader
        _GRADER = grader()
    return _GRADER

# Which write-up a reconstructed building's card points at, by the programme that
# raised it. A record with no reconstruction block is a researched building and
# keeps its own per-record dossier path.
RESEARCH_DOSSIER = {
    "inferred_anonymous": "docs/RESEARCH/inferred_infill_1835.md",
    "inferred_household": "docs/RESEARCH/residents_1835_inferred.md",
}

# T-0516. The dossier follows the programme that RAISED the roof, and after the
# retirement of 2026-09-02 that is no longer the same question as the status. The
# owner retired the reconstructed resident population and ruled its 31 roofs kept
# as anonymous stock, so they now read `inferred_anonymous` — but they were never
# dealt by an anonymous parcel, and sending them to the infill programme's write-up
# would put a visitor in front of a document about a deal that never dealt them.
# The phase is the durable answer, so the phase is what this keys on.
PROGRAMME_DOSSIER = {
    "phase2_inferred_households": "docs/RESEARCH/residents_1835_inferred.md",
}


def research_doc(structure: dict) -> str:
    """The dossier that covers this record, or `""` where none has been written.

    The path used to be asserted by convention — `docs/RESEARCH/<id>.md` for
    anything with no reconstruction block — and the convention is right about 302
    of 332 records and wrong about 30, which are documented buildings whose
    write-up nobody has done yet. The card rendered the guess as a link either
    way, so a third of the town's most interesting buildings offered a link that
    breaks (ROADMAP K26). Resolving it here rather than in the renderer is what
    lets a static card be honest about it: the compiler can see the repository
    and a browser on the deployed site cannot see even the file it is asking for.

    Emitting `""` rather than dropping the key keeps the sidecar one shape
    everywhere, which is the same rule `residents` follows.
    """
    block = structure.get("reconstruction") or {}
    path = PROGRAMME_DOSSIER.get(
        block.get("programme_phase"),
        RESEARCH_DOSSIER.get(block.get("status"),
                             f"docs/RESEARCH/{structure['id']}.md"))
    return path if (ROOT / path).exists() else ""


def load(p: Path):
    return json.loads(p.read_text())


# T-2259. A household's home and workplace are read from its `associated_with` rows,
# never from the singular `lives_at`/`works_at` pair, which `tools/associations.py`
# keeps only until T-2261 retires it. The scene date bounds the read: a row that a
# source CLOSES before the manifest's `scene_date` is a place the household had
# left, and the pair this replaces could only ever mean the place on that day.
LINK_KINDS = {"lives_at": HOME_KINDS, "works_at": WORK_KINDS}


def place_links(hh: dict, scene: dt.date) -> dict:
    """{'lives_at'|'works_at': [row, ...]} — the rows that put this record under a roof.

    Only `resolves_to: structure` rows count: a street, a face or a division is
    where the evidence stopped, not a building a card can be shown on. Rows keep
    the record's own order, so the first is the one the card names."""
    out = {}
    for key, kinds in LINK_KINDS.items():
        rows = []
        for r in hh.get("associated_with") or []:
            if r.get("kind") not in kinds or r.get("resolves_to") != "structure":
                continue
            ends = read_bounds(r.get("to")) if r.get("to") is not None else None
            if ends and ends[1] < scene:
                continue
            rows.append(r)
        if rows:
            out[key] = rows
    return out


def first_place(links: dict, key: str) -> str | None:
    """The structure the card names for `key`: the first of `place_links`' rows."""
    rows = links.get(key)
    return rows[0]["place_or_structure_id"] if rows else None


def row_sources(row: dict) -> list:
    """A row's citations: its `source_id` and any `also_sources` (T-1273)."""
    return [s for s in [row.get("source_id"), *(row.get("also_sources") or [])] if s]


def emit(path: Path, doc, *, compact: bool = False) -> None:
    """Write a derived file — or, under `--check`, prove the committed one is
    exactly what this compiler would write.

    `compact` drops the indentation. Every sidecar is read by a machine, but a
    building's sidecar is also read by a person with a diff in front of them, and
    the indentation is for that reader. `people.json` has 1,400 rows and no
    reader of that kind — it is a directory the browser filters — and indented it
    is 1.6 MB against 0.7 MB compact, so it is the one file written this way."""
    if isinstance(doc, dict):
        doc = reader_copy(path.name, doc)
    text = (json.dumps(doc, separators=(",", ":"), ensure_ascii=False) if compact
            else json.dumps(doc, indent=2, ensure_ascii=False)) + "\n"
    if not CHECK:
        path.write_text(text)
        return
    rel = path.relative_to(ROOT)
    if not path.exists():
        DRIFT.append(f"{rel} is missing")
    elif path.read_text() != text:
        DRIFT.append(f"{rel} is not what the dataset compiles to")


# ---------------------------------------------------------------- the reader's copy (T-2825)
#
# The owner, 2026-10-18: the research records a person opens name no internal ticket
# number and no internal record id, in any mode. The ground's claims and the open
# questions are research prose written for the people building the town, compiled here
# into the two sidecars the Sources hub reads, so they are rewritten here, by the rule
# every research surface shares (tools/readable_text.py). The paths are the fields the
# renderer prints (js/ground.js, js/exclusions.js, js/citations.js), and nothing else:
# ids, keys and grades are the data's and stay as they are.
READER_PATHS = readable_text.SIDECAR_PATHS
_NAMES = None


def reader_copy(name: str, doc: dict) -> dict:
    """`doc` with every string READER_PATHS lists for `name` rewritten for a reader."""
    global _NAMES
    paths = READER_PATHS.get(name)
    if not paths:
        return doc
    if _NAMES is None:
        _NAMES = readable_text.Names(ROOT)
    # A copy: the citations in it are the joined source records every other sidecar of
    # the scene shares, and a building's card is not this rewrite's to change.
    doc = json.loads(json.dumps(doc))
    readable_text.rewrite_paths(doc, paths, _NAMES)
    for u in doc.get("uncertain") or []:
        # The claim that carries an open question, and the research note it is argued in,
        # said as words: the renderer printed both as code.
        if u.get("carried_by"):
            u["carried_by_label"] = readable_text.words(str(u["carried_by"]).split(".")[-1])
        dossier = u.get("dossier")
        if isinstance(dossier, dict) and dossier.get("file"):
            dossier["label"] = readable_text.path_words(dossier["file"], _NAMES)
            if dossier.get("anchor"):
                dossier["anchor"], _ = readable_text.rewrite(dossier["anchor"], _NAMES)
    return doc


def vertical_anchor(archetype: str) -> str:
    """What this archetype's `y = 0` sits on — `terrain` or `water`.

    docs/GLB-CONTRACT.md pins the convention and says it is "declared per archetype";
    this reads that declaration off the parameter module rather than keeping a second
    list here, for the same reason `terrain_inputs_sha` has one definition: two copies
    agree until the day one of them matters. An archetype that declares nothing is
    placed against the terrain, which is what every building wants.

    Import failures are deliberately NOT fatal. A missing parameter module is already
    an error the staleness gate raises with a better message, and a sidecar compile is
    not the place to discover it.
    """
    gen = str(ROOT / "generators")
    if gen not in sys.path:
        sys.path.insert(0, gen)
    try:
        mod = __import__(f"archetypes.{archetype}_params", fromlist=["VERTICAL_ANCHOR"])
    except Exception:  # noqa: BLE001
        return "terrain"
    return getattr(mod, "VERTICAL_ANCHOR", "terrain")


def walk_surface_m(structure: dict, phase: dict):
    """The height, above this structure's own `y = 0`, of a surface a visitor may
    STAND on — or `None` for the 330 structures that have no such surface.

    Only bridges have one, and for a bridge it is the deck. The number is the
    generator's own `deck_height_m`, read off the resolved parameter object rather
    than recomputed here or measured off the GLB, for the same reason
    `vertical_anchor` above reads its declaration off the parameter module: the
    deck a visitor stands on and the deck the mesh draws have to be ONE number, and
    two definitions agree until the day one of them matters. `mesh_inputs` already
    imports these modules without Blender, so this costs the compile nothing.

    Why the renderer cannot just measure it. The deck IS a distinct primitive in the
    GLB, named by its material, so its top face is findable — but the material names
    are not part of docs/GLB-CONTRACT.md, and a renderer keyed on one would be
    reading a generator convention nobody promised to keep. The drawbridge also
    carries gallows frames five metres above its deck, so the structure's bounding
    box is not the answer either.

    Silent on failure for the same reason `vertical_anchor` is: a parameter module
    that will not import is the staleness gate's error to raise, with a better
    message than a sidecar compile could give.
    """
    arch = structure.get("archetype")
    if not arch:
        return None
    gen = str(ROOT / "generators")
    if gen not in sys.path:
        sys.path.insert(0, gen)
    try:
        mod = __import__(f"archetypes.{arch}_params", fromlist=["from_phase"])
        params = mod.from_phase(phase)
        value = getattr(params, "deck_height_m", None)
        reader = getattr(mod, "walk_surface_profile", None)
        if callable(reader):
            profile = reader(params)
            if profile is not None:
                # A declared profile follows the mesh's exact parameter heights.
                # Rounding only its scalar base would contradict its endpoints.
                return float(profile["stations_m"][0][1])
    except Exception:  # noqa: BLE001
        return None
    # Preserve the historical four-decimal scalar contract for every flat deck.
    return round(float(value), 4) if value is not None else None


def walk_surface_profile(structure: dict, phase: dict):
    """Optional archetype-owned local-span profile; omit for every flat default."""
    arch = structure.get("archetype")
    if not arch:
        return None
    gen = str(ROOT / "generators")
    if gen not in sys.path:
        sys.path.insert(0, gen)
    try:
        mod = __import__(f"archetypes.{arch}_params", fromlist=["from_phase"])
    except ImportError:
        return None
    reader = getattr(mod, "walk_surface_profile", None)
    if not callable(reader):
        return None
    return reader(mod.from_phase(phase, structure))

def underpinning(structure: dict, phase: dict):
    """T-3492: the phase's underpinning, with the front doors the renderer steps up to.

    The record says THAT a building stands on an underpinning and how far its sill
    clears the highest ground under its walls (`phase.underpinning`); the renderer
    (renderers/web/js/underpinning.js) measures the ground and builds it. What the
    renderer cannot see is where the doors are, because a GLB is triangles, so they are
    read here off the resolved parameter object, the same way `walk_passages` reads a
    passage: `front_wall(params)` is the set-out the mesh itself cuts its openings from,
    so the step and the door it serves are one set of numbers. `front_v_m` is the front
    wall's plane, the footprint's max-v edge, in the footprint's own (u, v) frame.

    `None` when the phase states no underpinning. A stated one on an archetype with no
    `front_wall` keeps its underpinning and gets no step.
    """
    block = phase.get("underpinning")
    if not isinstance(block, dict):
        return None
    out = {
        "kind": block.get("kind", "fieldstone"),
        "sill_clear_m": float(block.get("sill_clear_m", 0.2)),
        "confidence": block.get("confidence", "reconstructed"),
        "note": block.get("note", ""),
        "doors": [],
    }
    arch = structure.get("archetype")
    gen = str(ROOT / "generators")
    if gen not in sys.path:
        sys.path.insert(0, gen)
    try:
        mod = __import__(f"archetypes.{arch}_params", fromlist=["from_phase"])
        params = mod.from_phase(phase, structure)
        wall = mod.front_wall(params)
        front_v = max(float(pt[1]) for pt in phase.get("footprint", {}).get("polygon", []))
    except Exception:  # noqa: BLE001
        return out
    out["front_v_m"] = round(front_v, 4)
    out["doors"] = [[round(float(o["u0"]), 4), round(float(o["u1"]), 4)]
                    for o in wall.get("openings", []) if o.get("kind") == "door"]
    return out


def walk_passages(structure: dict, phase: dict):
    """T-2943: the passages a visitor may walk THROUGH a building's footprint, or `None`.

    The walker treats a footprint as a solid wall (walker.js `pushOut`). A building whose
    model has a real opening through it — Glessner's carriage passage from Prairie Avenue
    to the court — declares it here, in the footprint's own frame, so the renderer can
    carve it out of the wall without reaching into a generator (AGENTS.md rule 5).

    Read off the resolved parameter object, the same way `walk_surface_m` reads a deck:
    the opening the walker lets you through and the opening the mesh draws have to be one
    set of numbers. Today that is the masonry house's `underpass` (`plan_WS`, its two
    soffit heights, its floor), which `masonry_house_v4_detail.underpass` builds as two
    reveals (p-s, r-q) with OPEN ends p-q and r-s; its paving sits at the frontage's
    `passage_front_z` / `passage_court_z` where those are given. Every figure is the
    record's: `clear_m` is the lower soffit above the higher paving, nothing added.

    Silent on failure, like `walk_surface_m`: an archetype with no such opening, or a
    parameter module that will not import, declares no passage.
    """
    arch = structure.get("archetype")
    if not arch:
        return None
    gen = str(ROOT / "generators")
    if gen not in sys.path:
        sys.path.insert(0, gen)
    try:
        mod = __import__(f"archetypes.{arch}_params", fromlist=["from_phase"])
        params = mod.from_phase(phase)
        detail = getattr(params, "detail", None) or {}
    except Exception:  # noqa: BLE001
        return None
    # T-4157: a landmark composition (a train shed you walk into through its open track
    # arches) declares its passages itself, in the footprint frame its blocks are laid in.
    comp = getattr(params, "composition", None)
    if isinstance(comp, dict) and comp.get("passages"):
        return [{
            "kind": p.get("kind", "passage"),
            "polygon": [[round(float(x), 4), round(float(y), 4)] for x, y in p["polygon"]],
            "open_edges": [[int(a), int(b)] for a, b in p["open_edges"]],
            "floor_m": round(float(p.get("floor_m", 0.0)), 4),
            "clear_m": round(float(p["clear_m"]), 4),
            "note": p.get("note", ""),
        } for p in comp["passages"]]
    under = detail.get("underpass") if isinstance(detail, dict) else None
    if not under or len(under.get("pts") or []) != 4:
        return None
    front = detail.get("prairie_frontage") or {}
    floors = [under.get("floor_z", 0.0)] + [front[k] for k in ("passage_front_z", "passage_court_z") if k in front]
    floor = max(float(v) for v in floors)
    soffit = min(float(under["ceiling_prairie_z"]), float(under["ceiling_court_z"]))
    # T-2976: where the carriage way is sunk below the ground, the pieces of it the
    # generator lays (approach, threshold, passage floor, court ramp), each a plan quad
    # and its paving height at the four corners. The renderer cuts the field out over
    # them and the walk follows them; the generator's own function, so the two agree.
    ground = []
    try:
        fmod = __import__(f"archetypes.{arch}_v4_frontage", fromlist=["passage_ground"])
        ground = fmod.passage_ground(params)
    except Exception:  # noqa: BLE001
        ground = []
    return [{
        "kind": "carriage passage",
        "polygon": [[round(float(x), 4), round(float(y), 4)] for x, y in under["pts"]],
        # Edges (by vertex index) a visitor walks in and out through; the other two are walls.
        "open_edges": [[0, 1], [2, 3]],
        "floor_m": round(floor, 4),
        "clear_m": round(soffit - floor, 4),
        **({"ground": [{"polygon": [list(pt) for pt in g["pts"]], "z_m": g["z"]} for g in ground]}
           if ground else {}),
        "note": ("The model's own opening through the footprint (the underpass), carried from "
                 "the generator's parameters: its plan, its lower soffit above its higher "
                 "paving. Walking through it is how the scene is visited, not a claim about "
                 "who passed there."),
    }]


def resolve_phase(structure: dict, target: dt.date):
    """Exactly one phase must cover the date — the same rule the validator and
    the generator apply. Duplicated deliberately in three places is worse than
    duplicated in two, so if this grows further it moves to a shared module."""
    hits = []
    for ph in structure.get("phases", []):
        r = ph.get("documented_range", {})
        try:
            frm, to = dt.date.fromisoformat(r["from"]), dt.date.fromisoformat(r["to"])
        except (KeyError, ValueError):
            continue
        if frm <= target <= to:
            hits.append(ph)
    if len(hits) > 1:
        raise SystemExit(f"{structure['id']}: {len(hits)} phases cover {target}")
    return hits[0] if hits else None


#: Which fields of a source record a visitor is shown, and which stay in the
#: repository — declared, because the alternative is what happened for the life
#: of this project. `data/source.schema.json` grew four fields whose own
#: descriptions say they are written for a reader ("so an agent reaching for it
#: sees the limit before the citation"), and `cite()` never carried one of them,
#: so nothing anywhere read them. That fault is a third kind, after the two
#: STATUS § 28-30 found: not a field read and never emitted, and not a field
#: emitted and never read, but a field that never entered the interface at all.
#: Neither direction of `check_sidecar_contract` can see it, because a shape
#: unioned over what is emitted cannot report what was never offered.
#:
#: The set that CAN be enumerated is the schema, so the partition is over the
#: schema's own properties and `check_source_surface` fails on a property in
#: neither half. Adding a field to a source record now costs one line saying
#: whether a visitor sees it — which is the whole mechanism, and the reason this
#: lives beside `cite()` rather than in a document.
SOURCE_FIELD_SURFACE: dict[str, str] = {
    # --- shown on the citation line -----------------------------------------
    "citation": "visitor: the citation itself",
    "url": "visitor: where to read it",
    "archived_url": "visitor: whether it can be re-read at all",
    "tier": "visitor: the rung, with tier_label supplying the words",
    "transcribes": "visitor: WHY the rung is what it is when the URL is a modern page",
    "carries_no_document": "visitor: the reading that established the page reprints nothing",
    "what_it_supplies": "visitor: what this source can legitimately be used for",
    "what_it_does_not_supply": "visitor: what it is assumed to give and does not",
    # --- kept in the repository ---------------------------------------------
    "id": "internal: the join key; the citation text is what a person reads",
    "type": "internal: machinery, and the tier label says the same thing in words",
    "author": "internal: already inside the citation string",
    "date": "internal: already inside the citation string",
    "describes_date": "internal: the phase's documented_range is the visitor's form of this",
    "repository": "internal: already inside the citation string",
    "locator": "internal: already inside the citation string",
    "rights_status": "internal: governs asset derivation, not the reading of a claim",
    "rights_note": "internal: same",
    "rights_checked": "internal: same",
    "asset_use": "internal: same",
    "verified": "internal: a workflow flag; an unverified source may not be cited anyway",
    "access_notes": "internal: fetch problems, addressed to whoever fetches next",
    "note": "internal: the working note; its reader-facing halves are the four fields above",
}

#: The keys `cite()` may take from a source record, derived from the partition
#: rather than typed twice. `tier_label` is computed here and is not a schema
#: property, so it is named on its own.
VISITOR_SOURCE_FIELDS: tuple[str, ...] = tuple(
    k for k, why in SOURCE_FIELD_SURFACE.items() if why.startswith("visitor")
)


def cite(source_ids, sources: dict) -> list[dict]:
    """Join source ids to the citation the visitor reads. One shape, one place:
    the popup and the exclusions list quote the same record the same way.

    `tier_label` travels with the number because the number on its own says
    nothing. The card has printed "tier 4" since it was written, next to a
    citation, at a visitor who has no table to look it up in — and the whole
    argument of this panel is that a person can judge the evidence for
    themselves. The words come out of `data/source.schema.json` through
    `tools/tiers.py`, the same ladder `check_evidence_ladder` enforces, so the
    rung a value is held to and the rung a visitor is shown cannot come apart.

    And the rung's REASON travels with it, which it did not. A rung is a
    judgement about a document, and on ten of these records the document is not
    the page: `chicagology_lastwardance` is rung 2 because it reprints the
    *Chicago Tribune* of 14 August 1910 printing John Dean Caton's own
    recollection, and a visitor following that citation arrived at a modern
    blog stamped "tier 2 · near-primary recollection" with nothing on the card
    saying why. That is the ladder made to look like an over-grade by the one
    field that would have explained it. `transcribes` and its opposite number
    `carries_no_document` are the reading that fixed the rung, and they are on
    the line now.

    So are the source's own stated limits. `hathaway_1834` says in its record
    that it does NOT supply building footprints — a claim that reached this
    project's brief before anyone opened the scan, and the correction stayed in
    the repository. A source shown without its limits is the one thing this
    panel is not for.

    The four new fields are omitted when a record does not carry them, rather
    than emitted empty: a source with no stated limit should render nothing on
    the card, not an empty heading, and thirteen of twenty-nine records carry
    them. The four that every citation has kept their unconditional shape, so a
    renderer reading `c.tier` still reads a key that is always there.
    """
    ladder = tier_ladder()
    always = ("citation", "url", "archived_url", "tier")
    out = []
    for s in sorted(source_ids):
        if s not in sources:
            continue
        rec = sources[s]
        c: dict = {"source_id": s}
        for key in always:
            c[key] = rec.get(key, "") if key != "tier" else rec.get("tier")
        c["tier_label"] = tier_label(rec.get("tier"), ladder)
        for key in VISITOR_SOURCE_FIELDS:
            if key not in always and rec.get(key):
                c[key] = rec[key]
        out.append(c)
    return out


def compile_exclusions(scene_id: str, scene: dict, target: dt.date,
                       sources: dict, exclusions: dict, outdir: Path,
                       in_scene: dict | None = None) -> int:
    """The structures researched and deliberately LEFT OUT of this scene.

    `data/exclusions.json` is the authored research record and has lived only in
    the repository, where a visitor cannot read it. A town of eight buildings
    looks the same whether a structure is missing because nobody looked, because
    the evidence dates it after the scene, or because it had already come down —
    and those are three completely different statements about the research. This
    derives the second and third kinds, with their citations joined, so the
    walkthrough can say which it is.

    Filtered by the scene's own year rather than shipped wholesale: an entry
    whose `earliest_scene` this scene has reached is not an exclusion here, and
    the validator reports that contradiction rather than this compiler hiding it.
    """
    in_scene = in_scene or {}
    year = target.year
    entries = []
    # T-1739. The record is the 1835 town's: every entry is a building researched for the
    # town by the river. A scene that does not list `exclusions` (1904, on Prairie Avenue
    # three kilometres south) gets the file with both lists EMPTY and a standard that says
    # why, so the panel says so rather than listing 1835 buildings under a 1904 badge.
    applies = "exclusions" in scene.get("layers", [])
    for ex in (exclusions.get("excluded", []) if applies else []):
        # T-2489: and of the scenes that list it, only the entries ruled FOR this one.
        # An entry with no `scenes` is the 1835 town's (tools/exclusion_scope.py).
        if not ruled_for(ex, scene_id):
            continue
        earliest = str(ex.get("earliest_scene") or "")
        if earliest.isdigit() and int(earliest) <= year:
            continue
        entries.append({
            "id": ex.get("id"),
            "name": ex.get("name", ex.get("id")),
            "reason": ex.get("reason", ""),
            "detail": ex.get("detail", ""),
            "earliest_scene": ex.get("earliest_scene"),
            "citations": cite(ex.get("sources", []) or [], sources),
        })

    uncertain = compile_watch_list(scene_id, sources, exclusions, in_scene) if applies else []

    emit(outdir / "exclusions.json", {
        "scene": scene_id,
        "target_date": scene["target_date"],
        # What the list covers, stated in the derived file so the renderer quotes
        # it rather than composing its own claim about the dataset's completeness.
        "standard": ("Structures this project researched and deliberately left out of "
                     "this scene, with the evidence that dates them. It is not a list of "
                     "everything missing: most of the town is simply not built yet.") if applies
                    else ("No structure has been researched for this scene and left out yet. "
                          "The record of what was left out, and why, is the 1835 town's, and "
                          "none of it stands on this ground."),
        "excluded": entries,
        # T-0305: this sentence counted, and it had gone wrong the way the
        # paraphrase it replaced went wrong. "One of them is standing in front of
        # you" was true of four entries and stopped being true at the second
        # standing one — the New York House, on 2026-08-29 — a day before a fifth
        # entry was added and nobody read it. It counts nothing now: each entry
        # carries its own `standing` flag and the chip beside it says which.
        "uncertain_standard": "Structures whose status on this date is genuinely OPEN — "
                              "neither built with confidence nor ruled out. They are the "
                              "third category, and each one says whether it is standing in "
                              "front of you or was never found on the ground.",
        "uncertain": uncertain,
    })
    return len(entries)


def compile_watch_list(scene_id: str, sources: dict, exclusions: dict,
                       in_scene: dict) -> list[dict]:
    """The open questions, which are neither a building nor an exclusion.

    A visitor can be told what stands and, since the exclusions shipped, what was
    researched and left out. Between those sits a third statement the walkthrough
    could not make: researched, and still open. Three of the five are empty
    ground for the same reason a gap is empty — nobody could establish whether
    the building was there — and two are standing in the scene, each with an
    `inferred` claim carrying the doubt: the New York House's side of Wells, and
    (T-0305) the corner S. B. Cobb's saddlery stands on. Putting the standing
    ones under "what is not here" would be false about them, which is why they
    get their own section rather than a footnote on somebody else's.

    `standing` is derived from the scene rather than read off the entry: whether
    a structure resolves into 1 July 1835 is a fact about the dataset and the
    date, and an entry that asserted it would be one more thing to drift.
    """
    out = []
    for item in exclusions.get("watch_list", []):
        if not ruled_for(item, scene_id):
            continue
        wid = item.get("id")
        phase = in_scene.get(wid)
        entry = {
            "id": wid,
            "name": item.get("name", wid),
            "question": item.get("question", ""),
            "consequence": item.get("consequence", ""),
            "standing": phase is not None,
            "no_source_record": item.get("no_source_record", ""),
            "dossier": item.get("dossier", {}),
            "citations": cite(item.get("sources", []) or [], sources),
        }
        # For the one that IS standing, name the claim on its own record that
        # carries the doubt and repeat that claim's grade — so the section and
        # the provenance card cannot describe the same uncertainty differently.
        ref = (item.get("carried_by") or "").strip()
        if phase is not None and ref.count(".") == 1:
            _, field = ref.split(".")
            claim = phase.get(field) or {}
            entry["carried_by"] = ref
            entry["carried_confidence"] = claim.get("confidence", "")
        out.append(entry)
    return out


# Keys that are the claim's machinery rather than part of what it states: the
# grade itself, the evidence behind it, the reasoning, the names already shown in
# the heading, and the `mesh` map, which is a statement ABOUT the figures
# rather than one of them (it is attached to the rows below instead). Everything
# else in a block is a figure the spec authored and a visitor is entitled to read.
#
# `zone` is in the heading exactly as `id` and `label` are — a surface-material
# block is titled by it — so it is machinery here for the same reason.
GROUND_META_KEYS = {"confidence", "bed_confidence", "sources", "note", "label",
                    "id", "zone", "mesh"}

# The blocks of `terrain_spec.json`, in the order a visitor should meet them:
# what the water is, what it does under the surface, how the land leaves it, what
# each division stands at, and what was laid on top. Order is authored because
# reading order is a piece of writing; membership is not — anything inside these
# blocks that grades itself is surfaced, so a zone added to the spec appears here
# the day it is added.
GROUND_GROUPS = [
    ("water", "the water surface"),
    ("reaches", "the channel beds"),
    ("channel_profile", "the channel cross-section"),
    ("bank", "the bank"),
    ("divisions", "the three divisions"),
    ("marsh_strips", "the marshy shore"),
    ("swales", "the prairie swales"),
    ("watercourses", "the watercourses"),
    ("approaches", "the bridge approaches"),
    ("street_sections", "the street sections"),
    ("dunes", "the lakefront sand hills"),
    ("micro_relief", "the surface texture"),
    ("surface_materials", "what the ground is made of"),
    # The graded ground (e1871_postfire, T-1738): a zone table of street crowns and a
    # traced waterline rather than a natural shore and three divisions. Distinct
    # names, so an 1835 block and a 1904 one are never held to each other's reads.
    ("lake_surface", "the lake surface"),
    ("street_crowns", "the street crowns"),
    ("graded_ground", "the graded lots"),
    ("fill", "the fill over the 1835 ground"),
    ("earthworks", "the railroad embankment"),
    ("made_ground", "the made ground beside the tracks"),
    ("lake_shelf", "the lake bed"),
    ("original_surface", "where the 1835 ground still shows"),
    ("surface_texture", "the surface texture"),
    # The 1812 ground (e1830_natural, T-2003): an overlay on the 1834 table, so only the
    # blocks it authors are its own. Named with their year so no 1835 block is held to
    # them; generators/terrain_gen_e1830.py is what reads them.
    ("lake_stage_1812", "the 1812 lake stage"),
    ("water_bodies_1812", "the 1812 river"),
    ("outlet_channel_1812", "the channel behind the spit"),
    ("channel_west_bank_ruling", "the channel's west bank"),
    ("spit_1812", "the baymouth spit"),
    ("isthmus_1812", "the spit's neck"),
    ("north_lake_shore_1812", "the lake shore north of the spit"),
    ("south_lake_sand_hills_1812", "the sand hills south of Twelfth Street"),
    ("twelfth_street_shore_join_1812", "the lake shore at Twelfth Street"),
    ("battle_bank_1812", "the high sand bank of the battle"),
    ("heald_small_elevation_1812", "Heald's small elevation"),
    ("tenth_street_rise_1812", "a low rise near the later Tenth Street"),
    ("state_slough_1812", "the State Street slough, holding water"),
    ("north_side_slough_1812", "the north-side slough, holding water"),
]


def ground_fields(block: dict) -> list[dict]:
    """The figures a spec block states, as the block states them.

    No prose is composed here. A division says `near_ft: 2.4` and the card says
    `near_ft 2.4`, because the moment this function starts writing "rising gently
    from the bank" it is making a claim the record does not.

    Nested structure is skipped rather than flattened: a swale's `line` is a
    polyline of eleven numbers that tells a reader nothing, and the alignment it
    describes is exactly the thing that entry admits is invented.

    A field the terrain generator does not read carries its `mesh:` declaration
    here, on the row, for the reason the provenance card puts the
    same mark beside a building's attribute: a figure a visitor is shown with a
    confidence chip over it, and no vertex behind it, reads as something they are
    looking at. The declaration is authored on the block, in a map keyed by field
    name, and travels to the row so the panel cannot show one without the other.
    """
    declared = block.get("mesh") or {}
    out = []
    for key, value in block.items():
        if key in GROUND_META_KEYS or key.endswith("_note"):
            continue
        if isinstance(value, (dict, type(None))):
            continue
        if isinstance(value, list):
            if len(value) > 4 or any(isinstance(v, (list, dict)) for v in value):
                continue
        field = {"key": key, "value": value}
        if isinstance(declared, dict) and declared.get(key):
            field["mesh"] = declared[key]
        out.append(field)
    return out


def ground_claim(group: str, path: str, block: dict, sources: dict) -> dict | None:
    """One graded statement the ground makes about itself, joined to its evidence.

    A block earns a card by carrying a confidence, which is the same rule the
    provenance popup applies to a building's attributes: a value with a grade on
    it is a claim, and a claim a visitor cannot read is one this project has not
    really made. `channel_profile` grades itself under `bed_confidence`, so the
    key travels with the claim rather than being normalised away — the spec is a
    generator input whose bytes are hashed into the terrain's staleness, and
    tidying its vocabulary would re-stale the ground for a rename.
    """
    key = "confidence" if "confidence" in block else (
        "bed_confidence" if "bed_confidence" in block else None)
    if key is None:
        return None
    notes = [str(block[k]) for k in block if k == "note" or k.endswith("_note")]
    return {
        "id": path,
        "group": group,
        "label": (block.get("label") or block.get("id") or block.get("zone")
                  or path.split(".")[-1]),
        "confidence": block[key],
        "confidence_key": key,
        "fields": ground_fields(block),
        "sources": block.get("sources", []) or [],
        "citations": cite(block.get("sources", []) or [], sources),
        "notes": notes,
    }


def ground_claims(spec: dict, sources: dict) -> list[dict]:
    """Every graded statement in one epoch's terrain spec, in reading order.

    One enumeration, two callers — this compiler, which puts the claims on the
    Evidence panel, and `tools/validate.py`, which holds them to the citation
    rule. A gate walking its own copy of the spec would check a set of claims
    that could quietly stop being the set a visitor reads, which is the drift
    this project keeps closing in other places.
    """
    claims = []
    for group, group_label in GROUND_GROUPS:
        block = spec.get(group)
        if isinstance(block, dict):
            claim = ground_claim(group_label, group, block, sources)
            if claim:
                claims.append(claim)
        elif isinstance(block, list):
            for i, item in enumerate(block):
                if not isinstance(item, dict):
                    continue
                key = item.get("id") or item.get("zone") or i
                claim = ground_claim(group_label, f"{group}.{key}", item, sources)
                if claim:
                    claims.append(claim)
    return claims


def compile_residents_sources(scene_id: str, sources: dict, outdir: Path, *,
                              include_legacy: bool = True) -> int:
    """The citations the residents layer stands on, joined once for the panel.

    ROADMAP K52, and the argument is `compile_fauna_sources`'s exactly. What a
    household record carries is a list of `source_id`s and a bare id on a card is
    not a citation, so the join is done here, where every other join in this
    project is done, and `renderers/web/js/citations.js` renders it.

    THE DIFFERENCE FROM FAUNA IS THE SHAPE OF THE READ. The browser fetches the
    manifest and then one household record per row a visitor opens, so this file
    must cover every household — not only the ones a building sidecar reaches.
    It carries no resident figure of its own: the people are read from
    `data/residents/`, and a census of which figures reach a visitor must not
    have two answers to the same question.
    """
    cited: set[str] = set()

    def walk(node) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                if key == "sources" and isinstance(value, list):
                    cited.update(str(v) for v in value)
                else:
                    walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    if include_legacy:
        root = DATA / "residents"
        index_path = root / "index.json"
        if not index_path.exists():
            return 0
        index = load(index_path)
        walk(index)
        for entry in index.get("households", []):
            household_path = root / entry.get("file", "")
            if household_path.exists():
                walk(load(household_path))
        # Candidate identities (T-0442) and the 1844 directory (T-0569) live
        # alongside the household records and need the same citation join.
        for name in ("research_pilot.json", "directory_1844.json"):
            supplementary = root / name
            if supplementary.exists():
                walk(load(supplementary))
    # A later scene's own household cards (T-2702) are what its person card opens
    # (Inspect › People): a census servant's card quotes the census the way an 1835
    # card quotes its poll list, not a bare source id.
    if has_own_people(scene_id):
        for household_path in sorted((residents_root(scene_id) / "households").glob("*.json")):
            walk(load(household_path))

    citations = cite(sorted(cited), sources)
    emit(outdir / "residents_sources.json", {
        "scene": scene_id,
        "standard": "Every source the household records cite, joined once so the people "
                    "section of the Evidence panel quotes a source exactly the way the "
                    "building card and the exclusions list do.",
        "citations": {c["source_id"]: c for c in citations},
    })
    return len(citations)


#: Honorifics and suffixes a name may END in, which are not the surname. "John
#: Bates Jr." is a Bates; "Reynolds John Hon." is a Reynolds. The letter-list
#: transcriptions carry these in the order the paper printed them, which is not
#: always forename-first.
_NOT_A_SURNAME = {
    "jr", "sr", "sen", "jun", "miss", "mrs", "mr", "hon", "esq", "rev", "dr",
    "col", "capt", "maj", "gen", "win", "wm", "jas", "jno", "chas", "thos",
    "unnamed",
}
#: Words a placeholder entry ends in: "Mark Beaubien's family, unnamed", "The four
#: Temple children". Sorting those under F and C would scatter a household's
#: admissions away from the household; the id's leading token names it.
_PLACEHOLDER_WORDS = {"family", "household", "children", "wife", "rest", "member"}
#: A particle that travels with the surname: "St Cyr", "Van Horne", "De Vries".
_PARTICLES = {"st", "st.", "van", "von", "de", "du", "le", "la", "mc", "mac", "o'"}


def surname_of(name: str, person_id: str) -> str:
    """The word a directory sorts this person under, lower-cased and diacritics
    folded — derived from the name, never typed.

    Last word after stripping a parenthetical ("Billy Caldwell (Sauganash)"), a
    trailing comma clause ("Mark Beaubien's family, unnamed" keeps its first
    clause) and trailing honorifics; a particle before it is kept ("St Cyr"). A
    placeholder entry — "the rest of the Robinson household" — falls back to the
    record id's leading token, which the mint writes as the surname.
    """
    import re
    import unicodedata

    def fold(s: str) -> str:
        s = unicodedata.normalize("NFD", s)
        return "".join(ch for ch in s if unicodedata.category(ch) != "Mn").lower()

    s = re.sub(r"\([^)]*\)", "", str(name or ""))
    s = s.split(",")[0].strip()
    tokens = [t for t in s.split() if t]
    while tokens and fold(tokens[-1]).rstrip(".") in _NOT_A_SURNAME:
        tokens.pop()
    last = fold(tokens[-1]).strip(".") if tokens else ""
    id_token = fold(str(person_id or "").split("_")[0])
    if not last or last in _PLACEHOLDER_WORDS or not re.search(r"[a-z]", last):
        return id_token or last
    if len(tokens) >= 2 and fold(tokens[-2]) in _PARTICLES:
        return f"{fold(tokens[-2]).rstrip('.')} {last}"
    return last


def arrival_year(value) -> int | None:
    """`1826`, `1835-07-01` → the year; anything else → None. The household's
    `arrival.value` is a string in two shapes (a bare year, an ISO date), and the
    directory's year pills need one integer per row."""
    m = __import__("re").match(r"^\s*(\d{4})", str(value or ""))
    return int(m.group(1)) if m else None


#: The person-level evidence arrays, in the order `residents.js` shows them, plus
#: the biographical block. The row carries only WHICH kinds a person has: the
#: appearances themselves stay on the household record, which the card fetches.
PERSON_EVIDENCE_KINDS = (
    ("press_evidence", "press"),
    ("civic_evidence", "civic"),
    ("book_evidence", "book"),
    ("church_evidence", "church"),
    ("census_evidence", "census"),
    ("biographical_evidence", "biographical"),
)

#: How a person came to be in this town, as ONE word a row can be marked by. The
#: flags are not exclusive — 85 civic-mint people also carry the projected
#: subtype — so this is a precedence, weakest evidence first, and the filter in
#: `people.js` reads the underlying flags rather than this word.
#: `transient` is the exception to the precedence below rather than a rung on it: the
#: other four grade how well the town knew a RESIDENT, and a visitor of the season is not
#: one. It is decided by the household the row came from (T-1353), not by a person flag,
#: so it is passed in rather than read off the person.
HOW_KNOWN = ("documented", "letter_list", "civic_mint", "projected", "transient", "reconstructed")

#: T-1400. A pill is read by a visitor, and three of the programme's stage keys are
#: written for the tool that owns them rather than for a reader: `readmissions` is a
#: pass, not a kind of person; `underdocumented` is a word about the sources, not about
#: these ninety-odd men and women; `transients` is the cohort's name and "visitors" is
#: what the town called them. The rest of the keys read as themselves and are spelled
#: straight through, so this map stays the exception and never the vocabulary.
STAGE_PILL_LABEL = {
    "readmissions": "re-admitted",
    "underdocumented": "under-documented",
    "transients": "visitors",
}


def how_known(person: dict, transient: bool = False) -> str:
    if transient:
        return "transient"
    if person.get("letter_list_only"):
        return "letter_list"
    if person.get("civic_mint"):
        return "civic_mint"
    if person.get("resident_subtype") == "projected_resident":
        return "projected"
    # T-2023 appends anonymous invented lodging identities. Their source names
    # are explicitly a programme draw; do not label them as named in evidence.
    # Earlier source-read categories above and all older lodger rows stay intact.
    if (person.get("grade") == "reconstructed"
            and (person.get("reconstruction") or {}).get("stage") == "lodgers"
            and (person.get("dealt_by") or {}).get("ticket") == "T-2023"):
        return "reconstructed"
    # This explicit mint category invents names; grade alone does not.
    # Readmitted and underdocumented source-read names keep their evidence category.
    if (person.get("grade") == "reconstructed"
            and person.get("resident_subtype") == "reconstructed_trade_head"
            and (person.get("reconstruction") or {}).get("stage") == "trade_households"):
        return "reconstructed"
    # T-3690: the 1871 city's carded people (tools/town_people_1871.py), every name ours.
    if (person.get("grade") == "reconstructed"
            and (person.get("reconstruction") or {}).get("stage") == "reconstructed_resident"):
        return "reconstructed"
    return "documented"


#: How many role labels a LIST row carries. A person's roles live on the record
#: and the card reads them from there; the row needs enough to label and to
#: search, which for this corpus's widest career (five roles) is all of them,
#: and a cap keeps a future reading from silently fattening 1,282 rows.
ROLE_LABELS_ON_ROW = 5


def role_year(role: dict) -> int | None:
    """The year a role's bound starts in — `1833-11` → 1833 — or its end where it
    has no start, or None where the evidence dates it to nothing. The list prints
    ONE year beside a role word because a row is one line; the card prints the
    whole bound at its own precision."""
    for key in ("from", "to"):
        m = __import__("re").match(r"^\s*(\d{4})", str(role.get(key) or ""))
        if m:
            return int(m.group(1))
    return None


def role_word(role: dict) -> str | None:
    """The controlled word where the source's wording has been adjudicated into
    the vocabulary, the wording AS PRINTED where it has not (T-1254 is where the
    rest are ruled on). One of the two is always present on a role."""
    return role.get("role") or role.get("as_printed") or None


def role_row_view(person: dict) -> dict:
    """The roles of one person, in the shape a LIST needs: labels to print, words
    to search, and the two counts a filter tests.

    `persons[].roles[]` is the canonical dated record of a trade, a profession or
    an office (index.json `_roles_doc`), and 262 people carry 267 of them — 127
    reaching 1 July 1835 and 140 not. The singular `occupation` view only ever
    showed the first kind, so a man printed as a brickmaker in 1839 read on the
    directory row as a person with no trade at all. The row carries the label and
    the search words; the dated timeline, its precision, how it was dated, its
    note and its sources stay on the record, which the card fetches.

    Sorted by the year the bound opens, undated last, so a row's labels and the
    card's timeline read in the same order.
    """
    roles = [r for r in (person.get("roles") or []) if isinstance(r, dict)]
    if not roles:
        return {}
    ordered = sorted(roles, key=lambda r: (role_year(r) is None, role_year(r) or 0,
                                           str(role_word(r) or "")))
    labels = []
    words_seen: list[str] = []
    for role in ordered:
        word = role_word(role)
        if len(labels) < ROLE_LABELS_ON_ROW:
            labels.append({
                "word": word,
                "kind": role.get("kind"),
                "year": role_year(role),
                "at_scene_date": bool(role.get("covers_scene_date")),
            })
        for token in (role.get("role"), role.get("as_printed")):
            if token and str(token) not in words_seen:
                words_seen.append(str(token))
    return {
        "roles": len(roles),
        "roles_at_scene_date": sum(1 for r in roles if r.get("covers_scene_date")),
        "role_labels": labels,
        "role_words": words_seen,
    }


#: The scene whose households live in `data/residents/` itself, and the manifest
#: `tools/rebuild_resident_index.py` derives there. Every other scene keeps its own
#: households apart, in `data/residents_<scene>/` (T-2702), so no 1835 card can reach a
#: later town's directory and no later card can move a figure the 1835 town model reads.
LEGACY_RESIDENTS_SCENE = "1835"


def residents_root(scene_id: str) -> Path:
    """Where a scene's household records live."""
    if scene_id == LEGACY_RESIDENTS_SCENE:
        return DATA / "residents"
    return DATA / f"residents_{scene_id}"


def has_own_people(scene_id: str) -> bool:
    """A scene other than 1835 that holds household records of its own (T-2702). Its
    directory is compiled whether or not the scene lists the `residents` layer: that
    layer is the drawer's People, City, Population and Order book, which read the 1835
    town's files (T-1740), while the directory is read by the summary records and,
    later, the Navigator's People app."""
    return (scene_id != LEGACY_RESIDENTS_SCENE
            and (residents_root(scene_id) / "households").is_dir())


def business_names(scene_id: str) -> dict:
    root = DATA / "context" / scene_id
    for path in (root / "business_catalog.json", root / "directory_fronts.json"):
        if path.exists():
            return {firm["id"]: firm["name"] for firm in load(path)["firms"]}
    return {}


def scene_people_manifest(scene_id: str, root: Path) -> dict | None:
    """The household manifest `compile_people` walks, or None when there is none.

    1835's is `data/residents/index.json`, derived by tools/rebuild_resident_index.py.
    A later scene's is its `households/` directory itself, in file order, and every card
    in it is held here to the rules a card is held to before it can enter a directory:
    its id is its file's name; every person has an id, a name and a grade on the ladder;
    an attested person and an attested place cite sources that resolve in data/sources/;
    a home or workplace names a structure that stands in the scene; and nobody arrives
    after the scene date. A card that fails stops the build — a person no source puts
    under a roof is not a person this directory can carry.
    """
    if scene_id == LEGACY_RESIDENTS_SCENE:
        index_path = root / "index.json"
        return load(index_path) if index_path.exists() else None
    hdir = root / "households"
    if not hdir.is_dir():
        return None
    scene_doc = load(DATA / "scenes" / f"{scene_id}.json")
    scene_date = scene_doc["target_date"]
    on_date = dt.date.fromisoformat(scene_date)
    standing = {p.stem for p in (DATA / "sidecars" / scene_id).glob("*.json")}
    known_sources = {p.stem for p in (DATA / "sources").glob("*.json")}
    grades = ("attested", "inferred", "reconstructed")
    faults = []
    households = []
    seen_people = set()
    directory_firms = None
    for path in sorted(hdir.glob("*.json")):
        rel = f"households/{path.name}"
        hh = load(path)
        where = f"{root.relative_to(ROOT) if root.is_relative_to(ROOT) else root}/{rel}"
        if hh.get("id") != path.stem:
            faults.append(f"{where}: id `{hh.get('id')}` is not the file's name")
        if hh.get("scene") != scene_id:
            faults.append(f"{where}: scene `{hh.get('scene')}` is not {scene_id}")
        arrival = (hh.get("arrival") or {}).get("value")
        m = re.match(r"^\s*(\d{4})", str(arrival or ""))
        if m and int(m.group(1)) > on_date.year:
            faults.append(f"{where}: arrives {arrival}, after the scene date {scene_date}")
        for r in hh.get("associated_with") or []:
            if r.get("resolves_to") == "structure" and r.get("place_or_structure_id") not in standing:
                faults.append(f"{where}: `{r.get('place_or_structure_id')}` does not stand in the "
                              f"{scene_id} scene")
            cited = [s for s in [r.get("source_id"), *(r.get("also_sources") or [])] if s]
            if r.get("tier") == "attested" and not cited:
                faults.append(f"{where}: an attested place with no source")
            faults += [f"{where}: source `{s}` does not resolve" for s in cited if s not in known_sources]
        persons = hh.get("persons") or []
        if hh.get("record_kind") == "individual" and (
                len(persons) != 1 or hh.get("residence_status") not in ("resident", "nonresident", "unknown")):
            faults.append(f"{where}: individual directory records need one identity and a residence status")
        if not persons:
            faults.append(f"{where}: a household with nobody in it")
        for person in persons:
            pid = person.get("id")
            if not pid or not person.get("name"):
                faults.append(f"{where}: a person with no id or no name")
                continue
            if pid in seen_people:
                faults.append(f"{where}: person `{pid}` is in two households")
            seen_people.add(pid)
            if person.get("grade") not in grades:
                faults.append(f"{where}: {pid} has grade `{person.get('grade')}`, not one of "
                              f"{', '.join(grades)}")
            for role in person.get("business_roles", []):
                if directory_firms is None:
                    directory_firms = business_names(scene_id)
                years = (role.get("start_year"), role.get("end_year"))
                if (role.get("firm_id") not in directory_firms
                        or role.get("role") not in ("proprietor", "partner", "employee")
                        or not all(type(y) is int for y in years)
                        or not years[0] <= on_date.year <= years[1]
                        or role.get("confidence") != "attested" or person.get("grade") != "attested"
                        or not role.get("note") or not role.get("sources")
                        or not set(role["sources"]) <= known_sources):
                    faults.append(f"{where}: {pid} has an invalid documented business role")
            srcs = person.get("sources") or []
            if person.get("grade") == "attested" and not srcs:
                faults.append(f"{where}: {pid} is attested and cites no source")
            if person.get("grade") in ("inferred", "reconstructed") and not person.get("note"):
                faults.append(f"{where}: {pid} is {person.get('grade')} with no note saying why")
            faults += [f"{where}: {pid} cites `{s}`, which does not resolve"
                       for s in srcs if s not in known_sources]
        households.append({"id": hh.get("id"), "file": rel})
    if faults:
        raise SystemExit("people directory for " + scene_id + " refused:\n  " + "\n  ".join(faults))
    return {"scene_date": scene_date, "vocabulary": {}, "counts": {}, "households": households}


def compile_people(scene_id: str, outdir: Path) -> int:
    """One row per PERSON, flattened from the 1,380 household records, so the
    drawer's People section and its Go-to list can search a town of 1,404 without
    a fetch each.

    `data/residents/index.json` is a manifest of HOUSEHOLDS: it summarises a
    record for the household browser and says nothing about the people in it
    beyond a grade tally. A directory is the other axis — a visitor looks for a
    surname, a trade, a division, a year — and every one of those figures lives
    on the person or on the household record around them, which the browser
    only fetches when a row is opened. Fetching 1,380 files to build a search
    index in the browser is not a design; compiling the flat view here, beside
    every other join this project does, is.

    THE ROW IS A POINTER, NOT A COPY OF THE RECORD. It carries what a list needs
    to sort, filter and label — name, surname, household, grade, trade, division,
    the arrival bound and its precision, the flags that say how the person is
    known, which building they lived or worked at — and the household `file`, so
    the card fetches the record itself and renders it with the same code the
    household browser uses. The notes, the appearances and the citations stay on
    the record: a figure quoted twice is a figure that drifts, and the census in
    `tools/measure_layer_reads.py` reads the record's own text.

    AND THE ROW SAYS WHAT THE SINGULAR FIELD CANNOT (T-1255). `occupation` is a
    generated view of the roles that cover 1 July 1835, so a person whose only
    dated role is a trade printed in 1839 carries no trade on the row at all —
    262 people hold 267 roles and 140 of those roles are outside the scene
    window. `role_row_view` above puts the labels, the search words and the two
    counts a filter tests on the row, marked by whether each role reaches the
    scene date; the dated timeline itself stays on the record.

    `occupation` is `null` where the record says `none_recorded` (1,270 of them).
    That is the same fact — the ABSENCE of a record, which the occupation note
    on the card explains — in the shape a filter can test, and the row keeps the
    attribute's confidence beside it so the absence is still graded.

    Sorted by surname then name, with the surname derived (`surname_of`) rather
    than typed. Emitted through `emit()` so `--check` holds it to the dataset
    like every sidecar.
    """
    import unicodedata

    root = residents_root(scene_id)
    index = scene_people_manifest(scene_id, root)
    if index is None:
        return 0
    scene = dt.date.fromisoformat(index["scene_date"])
    vocab = index.get("vocabulary", {}) or {}
    manifest_counts = index.get("counts", {}) or {}

    def fold(s) -> str:
        s = unicodedata.normalize("NFD", str(s or ""))
        return "".join(ch for ch in s if unicodedata.category(ch) != "Mn").lower()

    def value_of(block):
        return block.get("value") if isinstance(block, dict) else block

    # T-1172. The re-admissions of the borderline roster are a RECONSTRUCTION and live
    # outside the mints' directory on purpose (tools/readmit_borderline_roster.py says
    # why), so the scene is where the two meet: a ruling re-prices the `present` of a
    # card the research left `uncertain`, and a minted card joins the town as its own
    # row. Nothing here reaches back into data/residents/households/ — the inferred
    # value the ruling stands beside travels with the row so a reader sees both.
    readmissions_path = DATA / "reconstruction" / f"{scene_id}_readmissions.json"
    readmissions = load(readmissions_path) if readmissions_path.exists() else {}
    ruling_for = {r["household_id"]: r for r in readmissions.get("presence_rulings", [])}
    minted_rows = readmissions.get("minted", [])

    # T-1347. The trade households are the same shape one stage on: drawn heads the order
    # book ordered, living outside the mints' directory for the reason the re-admissions
    # do, and joining the town here as their own rows. Nothing here reaches back into
    # data/residents/households/ either.
    # T-1371, stage `lodgers`. Two overlays out of one ledger: the CARDS the stage minted
    # (a container per lodging house, holding the people drawn into its beds) and the
    # SEATS it gave people the layer already holds. A seat writes nothing into a research
    # card — `data/residents/households/` is re-derived by the mint writers — so the seat
    # is carried here, the same way T-1172's presence rulings are.
    lodgers_path = DATA / "reconstruction" / f"{scene_id}_lodgers_seated.json"
    lodgers = load(lodgers_path) if lodgers_path.exists() else {}
    lodger_rows_minted = lodgers.get("minted", [])
    seat_for = {s["person"]: s for s in lodgers.get("seats", [])}

    trades_path = DATA / "reconstruction" / f"{scene_id}_trade_households.json"
    trades = load(trades_path) if trades_path.exists() else {}
    trade_rows_minted = trades.get("minted", [])

    # T-1531, stage `institutional_households`. The two people the town's nine standing
    # institutional roofs can honestly be said to have housed: the keeper at the light,
    # whose appointment is recorded "with quarters", and whoever kept the Michigan Street
    # house Watkins taught in, whose own record's function is domestic. The other seven
    # roofs are refused by name in `1835_institutional_lodging.json`. Outside the mints'
    # directory for the reason the three above are.
    institutional_path = DATA / "reconstruction" / f"{scene_id}_institutional_households.json"
    institutional = load(institutional_path) if institutional_path.exists() else {}
    institutional_rows_minted = institutional.get("minted", [])

    # T-1353. The summer crowd, and the one set of rows in this file that is NOT the town's
    # own population. They live outside the mints' directory for the reason the two above
    # do and for one more: a card in data/residents/households/ is a card the manifest, the
    # town census and every resident count read, and a visitor of the season must not move
    # any of them. The People view gets them so a visitor can see the crowd and filter it
    # away again; `transient` on the row is what makes that askable.
    # T-1376, from T-1177. The men of the company the 1832 Black Hawk roll heads INDIAN.
    # The same shape again, and here for one more reason than the three above: these are
    # the town's OWN people — the country was theirs — and the town carried twenty men of
    # the other company on that page and none of these. Every row is review_required and
    # touches_removal and the card says so in its own words.
    #
    # ONE STAGE, A LIST OF SUB-STAGE REPORTS (T-1504). `underdocumented` is built a cohort
    # at a time — the programme's own note says so — and each cohort writes its own report
    # beside its own id prefix in data/residents/underdocumented/. Reading a single file
    # here made the People view a function of which cohort happened to be written first,
    # which is why `underdocumented_by_sub_stage` below has always been able to count more
    # sub-stages than this block could ever feed it. The list is the fix, and the order in
    # it is the order the cohorts were built.
    #
    # T-1377, in the list since T-1579. The free Black households the 1833 certificate
    # fee counts at the floor of the 1835 bracket. Their seven cards were written, gated
    # and standing in data/residents/underdocumented/ from the day they were minted, and
    # for as long as the list held two lines they reached the People view not at all:
    # 0 of 15 people, and a `free_black` pill that read 0 beside a cohort that exists.
    # AGENTS.md, 2026-09-17, is explicit that these are people the town must keep and
    # show, so an unlisted cohort here is not a tidy-up — it is the record failing to
    # carry what it holds. The gate below is why it cannot happen a third time.
    underdocumented_reports = [
        DATA / "reconstruction" / f"{scene_id}_native_and_metis.json",   # T-1376, hh_um_
        DATA / "reconstruction" / f"{scene_id}_church_register.json",    # T-1504, hh_cr_
        DATA / "reconstruction" / f"{scene_id}_free_black.json",         # T-1377, hh_fb_
    ]
    underdocumented_rows_minted = []
    underdocumented_sub_stages = []
    for path in underdocumented_reports:
        if path.exists():
            doc = load(path)
            underdocumented_rows_minted.extend(doc.get("minted", []))
            if doc.get("sub_stage"):
                underdocumented_sub_stages.append(doc["sub_stage"])

    # A COHORT WRITTEN AND NOT LISTED GOES RED HERE (T-1579, acceptance 4). The fault this
    # gate refuses is silence: the cards sit in the directory, validate.py holds them to
    # every rule it holds a card to, and the only thing missing is a line in the list
    # above — so nothing anywhere went red while seven households stood outside the town
    # for as long as the list was short. What the directory holds and what the reports
    # mint are now required to be the same set of files, prefix by prefix, and a card no
    # listed report accounts for is a build failure rather than a discovery on the site.
    ud_dir = root / "underdocumented"
    if ud_dir.is_dir():
        on_disk = {f"underdocumented/{p.name}" for p in ud_dir.glob("*.json")}
        minted_files = {m["file"] for m in underdocumented_rows_minted if m.get("file")}
        unaccounted = sorted(on_disk - minted_files)
        if unaccounted:
            def prefix(rel: str) -> str:
                stem = rel.split("/")[-1]
                return "_".join(stem.split("_")[:2]) + "_"
            by_prefix = {}
            for rel in unaccounted:
                by_prefix.setdefault(prefix(rel), []).append(rel)
            told = "; ".join(f"{k} ({len(v)} card(s), e.g. {v[0]})"
                             for k, v in sorted(by_prefix.items()))
            raise SystemExit(
                f"{len(unaccounted)} under-documented card(s) no listed report mints, so "
                f"the town cannot see them: {told}. Either add the cohort's report to "
                f"`underdocumented_reports` in {Path(__file__).name} — the way T-1579 "
                f"added 1835_free_black.json — or say in that report why the card is "
                f"written and refused. A card in data/residents/underdocumented/ that "
                f"reaches no row in data/sidecars/1835/people.json is a person the "
                f"project holds and does not show.")
        stranded = sorted(minted_files - on_disk)
        if stranded:
            raise SystemExit(
                f"{len(stranded)} under-documented report row(s) name a card that is not "
                f"in data/residents/underdocumented/: {', '.join(stranded[:5])}"
                f"{' …' if len(stranded) > 5 else ''}")

    transients_path = DATA / "reconstruction" / f"{scene_id}_transient_persons.json"
    transients_doc = load(transients_path) if transients_path.exists() else {}
    transient_rows_minted = transients_doc.get("minted", [])

    # T-1375, from T-1177. The community every person belongs to, derived by
    # tools/derive_person_community.py off what the layer already says — a household's
    # origin block, or a reconstructed person's own name-pool community — and graded no
    # higher than the field it was read from. The row carries the tier and the rule that
    # fired beside the value, because `yankee` inferred from "New England" and `metis`
    # stated by a parentage sentence are not the same kind of claim and the card says so.
    # The vocabulary is the rules file's, in the rules file's order, so the filter's pills
    # read in a stated order rather than by count.
    community_path = root / "community.json"
    community_rules_path = root / "community_rules.json"
    community = load(community_path).get("persons", {}) if community_path.exists() else {}
    community_vocab = (load(community_rules_path).get("vocabulary", [])
                       if community_rules_path.exists() else [])

    # T-1400, from T-1394. THE STAGE THAT MINTED A PERSON, carried onto the row so the
    # directory can be asked the one question the `grade` pill cannot answer. 1,943 of
    # these 3,228 people are graded `reconstructed`, and until this row they were one
    # undifferentiated word: a Fort Dearborn private drawn against the Act of 1821, a
    # visitor of the season drawn against a bounded cohort, a wife counted by a
    # household size and a boarding-house lodger drawn against a bed all read the same.
    # They are not the same kind of invention and they are not replaced by the same kind
    # of evidence — a muster roll retires the whole garrison file, and nothing in it
    # touches a modelled family — so the reader is owed the distinction.
    #
    # `person.reconstruction.stage` is the value, already committed on every card by the
    # tool that wrote it, so nothing here re-derives a stage from a record's shape. A
    # person with no stage was READ rather than drawn, and every one of those 1,285 is
    # graded `attested` or `inferred`: the partition is the layer's own.
    #
    # The vocabulary is the programme's, in the programme's order, with the programme's
    # own title as the pill's tooltip — so an order the owner set in
    # 1835_resident_reconstruction_programme.json is the order a visitor reads, and a
    # stage cannot be renamed in one place and not the other. A stage found on a card
    # that the programme does not declare is appended rather than dropped: a filter that
    # silently hid a cohort would be the exact failure this row exists to prevent.
    programme_path = DATA / "reconstruction" / f"{scene_id}_resident_reconstruction_programme.json"
    programme_stages = (load(programme_path).get("stages", [])
                        if programme_path.exists() else [])
    stage_title = {s.get("key"): s.get("title") for s in programme_stages if s.get("key")}
    stage_order = [s.get("key") for s in programme_stages if s.get("key")]

    def division_row_view(hh) -> dict:
        """The division this person's household is shown under, and where it came from.

        T-1523. The card's own `division` is what a SOURCE states, and `unplaced` on the
        1,305 households no source places anywhere. T-1522 dealt those a division off the
        order book's household shape and `tools/carry_policy_only_division.py` carries it
        onto the card as `division_reconstructed`; this is where it reaches a visitor, so
        the People view's division filter holds the whole town instead of 39 % of it.

        The dealt value is shown and MARKED, never merged: `division_tier` reads
        `reconstructed` exactly when the division is dealt and is absent when a source
        states it, the same shape `community`/`community_tier` already uses one line
        below. A row a visitor filters to `south` can always be asked which kind of south
        it is.
        """
        stated = hh.get("division") or "unplaced"
        if stated != "unplaced":
            return {"division": stated}
        dealt = hh.get("division_reconstructed")
        value = dealt.get("value") if isinstance(dealt, dict) else None
        if not value:
            return {"division": stated}
        return {"division": value, "division_tier": "reconstructed",
                "division_rule": "policy_only_deal"}

    firm_names = business_names(scene_id)

    def row_for(hh, person, rel, ruling=None, minted=None, trade=None, transient=None,
                lodging=None, underdocumented=None, institutional=None):
        occ = person.get("occupation") or {}
        occ_value = occ.get("value")
        arrival = hh.get("arrival") or {}
        links = place_links(hh, scene)
        present = (hh.get("present_on_scene_date") or {}).get("value")
        row = {
            "id": person.get("id"),
            "name": person.get("name"),
            "household": hh.get("id"),
            "household_name": hh.get("name"),
            "file": rel,
            "relationship": person.get("relationship"),
            "grade": person.get("grade"),
            "stage": (person.get("reconstruction") or {}).get("stage"),
            "occupation": None if occ_value in (None, "", "none_recorded") else occ_value,
            "letter_list_only": bool(person.get("letter_list_only")),
            "civic_mint": bool(person.get("civic_mint")),
            "resident_subtype": person.get("resident_subtype"),
            "how_known": how_known(person, transient=transient is not None),
            **division_row_view(hh),
            "arrival_year": arrival_year(arrival.get("value")),
            "arrival_precision": arrival.get("precision"),
            "present": present,
            "community": (community.get(person.get("id")) or {}).get("value"),
            "community_tier": (community.get(person.get("id")) or {}).get("tier"),
            "community_rule": (community.get(person.get("id")) or {}).get("rule"),
            "lives_at": first_place(links, "lives_at"),
            "works_at": first_place(links, "works_at"),
            **role_row_view(person),
        }
        if hh.get("record_kind") == "individual":
            row.update(record_kind="individual", household=None, household_name=None,
                       residence_status=hh["residence_status"])
        if person.get("business_roles"):
            row["business_roles"] = [dict(role, firm_name=firm_names[role["firm_id"]])
                                     for role in person["business_roles"]]
        lived = person.get("lived_here")
        if lived:
            # A CHILD OF THE HOUSE WHO LIVED HERE IN OTHER YEARS (T-3382). The card names the
            # years and whether that span reaches the scene date; a child gone before it (or
            # born after it) reads absent, one the sources do not place either way uncertain,
            # so the pins and the 'Here on 1 July' filter never put them in the house in 1904.
            row["lived_here"] = {k: lived.get(k) for k in ("years", "on_scene_date") if lived.get(k)}
            on = lived.get("on_scene_date")
            if on == "no":
                row["present"] = "absent"
            elif on == "unknown" and row["present"] == "present":
                row["present"] = "uncertain"
        if person.get("own_card"):
            row["own_card"] = person["own_card"]
        # A NAME GRADED BELOW ITS PERSON (T-3553, the owner 2026-11-17): a real person no source
        # names, given a name of ours, is attested and their name reconstructed. The name card's
        # edge shows the weaker of the two, so the name never reads as the record's.
        name_grade = (person.get("name_basis") or {}).get("grade")
        rank = {"attested": 0, "inferred": 1, "reconstructed": 2}
        if rank.get(name_grade, -1) > rank.get(row["grade"], 9):
            row["name_grade"] = name_grade
        seat = seat_for.get(person.get("id"))
        if seat is not None and not row["lives_at"]:
            # THE SEAT IS THE ONLY PLACE THIS PERSON IS GIVEN A ROOF, and it is written
            # at `reconstructed` over a card that says nothing. A seat never overwrites a
            # roof the sources give — the test above is the whole of that rule.
            row["lives_at"] = seat["place"]
            row["lodging_seat"] = {
                "place": seat["place"],
                "place_name": seat["place_name"],
                "relationship": seat["relationship"],
                "group": seat["group"],
                "drawn_solitary_by": seat["drawn_solitary_by"],
                "note": seat["basis"]["note"],
                "replaced_by": seat["replaceable_by"]["match"],
            }
        if lodging is not None:
            lh = hh.get("lodging_household") or {}
            row["lodging_household"] = {
                "ticket": lh.get("ticket"),
                "place": lh.get("place"),
                "place_name": lh.get("place_name"),
                "beds_ordinary": lh.get("beds_ordinary"),
                "beds_crowded": lh.get("beds_crowded"),
                "stands_on": lh.get("stands_on"),
                "replaced_by": (person.get("replaceable_by") or {}).get("match"),
            }
        if ruling is not None:
            block = ruling["present_on_scene_date"]
            row["present"] = block["value"]
            row["readmission"] = {
                "class": ruling["class"],
                "kind": "presence_ruled",
                "stood_at": ruling["the_inferred_value_this_stands_beside"],
                "persistence": ruling["persistence"],
                "years_before_the_scene": ruling["years_before_the_scene"],
                "seed": ruling["seed"],
                "note": block["basis"]["note"],
                "replaced_by": block["replaceable_by"]["match"],
            }
        elif minted is not None:
            rm = hh.get("readmission") or {}
            row["readmission"] = {
                "class": rm.get("class"),
                "kind": "card_minted",
                "name_as_read": rm.get("name_as_read"),
                "stands_on": rm.get("stands_on"),
                "note": ((hh.get("present_on_scene_date") or {}).get("basis") or {}).get("note"),
                "replaced_by": (person.get("replaceable_by") or {}).get("match"),
            }
        elif institutional is not None:
            ih = hh.get("institutional_household") or {}
            owed = hh.get("household_owed") or {}
            row["institutional_household"] = {
                "ticket": ih.get("ticket"),
                "place": ih.get("place"),
                "place_name": ih.get("place_name"),
                "family": ih.get("family"),
                "bucket": ih.get("bucket"),
                "stands_on": ih.get("stands_on"),
                "household_size_owed": owed.get("size_drawn"),
                "kin_seated_by": owed.get("seated_by"),
                "replaced_by": (person.get("replaceable_by") or {}).get("match"),
            }
        elif trade is not None:
            th = hh.get("trade_household") or {}
            owed = hh.get("household_owed") or {}
            row["reconstructed_trade"] = {
                "ticket": th.get("ticket"),
                "bucket": th.get("bucket"),
                "trade": th.get("trade"),
                "stands_on": th.get("stands_on"),
                "household_size_owed": owed.get("size_drawn"),
                "kin_seated_by": owed.get("seated_by"),
                "replaced_by": (person.get("replaceable_by") or {}).get("match"),
            }
        elif underdocumented is not None:
            ud = hh.get("underdocumented") or {}
            row["underdocumented"] = {
                "ticket": ud.get("ticket"),
                "sub_stage": ud.get("sub_stage"),
                "class": ud.get("class"),
                "name_as_read": ud.get("name_as_read"),
                "as_printed": ud.get("as_printed"),
                "company_as_printed": ud.get("company_as_printed"),
                "place_of_enrollment_as_printed": ud.get("place_of_enrollment_as_printed"),
                "stands_on": ud.get("stands_on"),
                "note": ((hh.get("present_on_scene_date") or {}).get("basis") or {}).get("note"),
                "replaced_by": (person.get("replaceable_by") or {}).get("match"),
            }
            # READ OFF THE CARD, NOT ASSERTED HERE (T-1579). Both flags used to be typed
            # `True` for every row of this stage, which was true of the only two cohorts
            # the list could reach: the 1832 company roll and the baptismal register are
            # both records of people the removal of 1835-36 took. The free Black cohort is
            # not, and its own cards say so — `touches_removal: false` on all seven. A
            # row that carried `true` anyway would put the removal onto seven households
            # no source connects to it, which is the misstatement this layer exists to
            # refuse. `review_required` is still true on every card of the stage; it is
            # read rather than typed for the same reason.
            row["review_required"] = bool(hh.get("review_required"))
            row["touches_removal"] = bool(hh.get("touches_removal"))
        elif transient is not None:
            tr = hh.get("transient") or {}
            lodged = (hh.get("lodged_at") or [{}])[0]
            row["transient"] = {
                "ticket": tr.get("ticket"),
                "household_kind": tr.get("household_kind"),
                "cohort_row": tr.get("cohort_row"),
                "sleeping_class": tr.get("sleeping_class"),
                "sleeping_place": tr.get("sleeping_place"),
                # T-1407: a hand's vessel or works, by id and as the card says it.
                **({"belongs_to": tr["belongs_to"], "belongs_to_name": tr["belongs_to_name"],
                    "post": tr["post"]} if tr.get("belongs_to") else {}),
                "point_adopted": tr.get("point_adopted"),
                "point_reading": tr.get("point_reading"),
                "lodged_at_kind": lodged.get("kind"),
                "lodged_at_place": lodged.get("place_id"),
                "lodged_at_resolves_to": lodged.get("resolves_to"),
                "lodged_at_note": (lodged.get("basis") or {}).get("note"),
                "stands_on": tr.get("stands_on"),
                "replaced_by": (person.get("replaceable_by") or {}).get("match"),
            }
        return row

    rows: list[dict] = []

    # T-1466. ONE COUNTER PER PATH INTO THIS DIRECTORY, taken where the rows are
    # appended rather than assembled afterwards from whatever counts happen to exist.
    #
    # WHY IT IS DONE HERE AND NOT IN THE COUNTS BLOCK. `smoke_renderer.mjs` holds an
    # identity over the People directory — stated == manifest + everything minted
    # outside the manifest's directory — and that identity was written by hand and
    # EXTENDED by hand, once per stage: T-1172 added the re-admissions, T-1347 the
    # drawn trade heads, T-1353 the summer crowd. Two later loops were added below and
    # nobody extended it again, so the assertion read
    #
    #     3228 != 2269 + 182 + 308 + 307        (short by 162; 134 by 2026-09-21)
    #
    # and had been RED on dev at both viewports for a day. The 134 were the lodging
    # stage's 47 and the under-documented company's 87 — both minted outside
    # data/residents/households/ for exactly the reason the other three are, and both
    # perfectly correct. NOTHING WAS WRONG WITH THE LAYER: the identity was short.
    #
    # A hand-written sum of the paths a person remembered is the fault, so the sum
    # stops being hand-written. Every loop below seals its own contribution into
    # `by_source`, the smoke asserts the KEY SET as well as the total, and a SEVENTH
    # loop added without a `seal()` beside it makes `stated` disagree with the sum —
    # while a seventh loop added WITH one fails the key-set check until the assertion
    # is told about it. Either way the next stage is stopped rather than absorbed.
    by_source: dict[str, int] = {}
    _mark = 0

    def seal(name: str) -> None:
        nonlocal _mark
        by_source[name] = len(rows) - _mark
        _mark = len(rows)

    households = 0
    for entry in index.get("households", []):
        rel = entry.get("file", "")
        path = root / rel
        if not path.exists():
            continue
        hh = load(path)
        if hh.get("record_kind") != "individual":
            households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, rel, ruling=ruling_for.get(hh.get("id"))))
    seal("manifest")

    readmitted_households = 0
    for minted in minted_rows:
        path = root / minted["file"]
        if not path.exists():
            continue
        hh = load(path)
        readmitted_households += 1
        households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, minted["file"], minted=minted))
    seal("readmitted")

    trade_households = 0
    for minted in trade_rows_minted:
        path = root / minted["file"]
        if not path.exists():
            continue
        hh = load(path)
        trade_households += 1
        households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, minted["file"], trade=minted))
    seal("reconstructed_trades")

    lodging_households = 0
    for minted in lodger_rows_minted:
        path = root / minted["file"]
        if not path.exists():
            continue
        hh = load(path)
        lodging_households += 1
        households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, minted["file"], lodging=minted))
    seal("lodgers")

    institutional_households = 0
    for minted in institutional_rows_minted:
        path = root / minted["file"]
        if not path.exists():
            continue
        hh = load(path)
        institutional_households += 1
        households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, minted["file"], institutional=minted))
    seal("institutional")

    underdocumented_households = 0
    for minted in underdocumented_rows_minted:
        path = root / minted["file"]
        if not path.exists():
            continue
        hh = load(path)
        underdocumented_households += 1
        households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, minted["file"], underdocumented=minted))
    seal("underdocumented")

    transient_households = 0
    for minted in transient_rows_minted:
        path = root / minted["file"]
        if not path.exists():
            continue
        hh = load(path)
        transient_households += 1
        for person in hh.get("persons", []) or []:
            rows.append(row_for(hh, person, minted["file"], transient=minted))
    seal("transients")

    rows.sort(key=lambda r: (surname_of(r["name"], r["id"]), fold(r["name"]), str(r["id"])))

    # T-1353. EVERY TALLY BELOW COUNTS THE TOWN'S OWN PEOPLE, and the visitors are counted
    # on rows of their own. The distinction is not decorative: `by_grade`, `by_presence`,
    # `households` and `by_arrival_year` are read straight by tools/model_town_1835.py,
    # which is the model the reconstruction order book is cut from, so folding 307 visitors
    # into them would have the town order houses, trades and families for people who were
    # going home on the next boat. The `people` count and the row list below carry
    # everybody, because the directory lists everybody; `residents` and `transients`
    # partition it.
    affiliates = [r for r in rows if r.get("residence_status") in ("nonresident", "unknown")]
    resident_rows = [r for r in rows if not r.get("transient")
                     and r.get("residence_status") not in ("nonresident", "unknown")]

    def tally(key):
        counts: dict = {}
        for r in resident_rows:
            v = r.get(key)
            if v is None:
                continue
            counts[v] = counts.get(v, 0) + 1
        return dict(sorted(counts.items(), key=lambda kv: str(kv[0])))

    occupations = tally("occupation")
    communities = tally("community")
    by_grade = {g: sum(1 for r in resident_rows if r["grade"] == g)
                for g in (vocab.get("grades") or ["attested", "inferred", "reconstructed"])}
    divisions = {d: sum(1 for r in resident_rows if r["division"] == d)
                 for d in (vocab.get("divisions") or sorted(tally("division")))}
    presence = {p: sum(1 for r in resident_rows if r["present"] == p)
                for p in (vocab.get("presence") or sorted(tally("present")))}
    # `documented` is a statement about a RESIDENT's evidence, so the visitors are taken
    # out of it rather than folded in: a summer crowd nobody named would otherwise have
    # read as 307 more documented Chicagoans. They are counted on their own row.
    known = {
        "documented": sum(1 for r in resident_rows if r["how_known"] == "documented"),
        "reconstructed": sum(1 for r in resident_rows if r["how_known"] == "reconstructed"),
        "letter_list": sum(1 for r in resident_rows if r["letter_list_only"]),
        "civic_mint": sum(1 for r in resident_rows if r["civic_mint"]),
        "projected": sum(1 for r in resident_rows
                         if r["resident_subtype"] == "projected_resident"),
        "transient": len(rows) - len(resident_rows),
    }
    with_address = sum(1 for r in resident_rows if r["lives_at"] or r["works_at"])
    readmitted = [r for r in rows if r.get("readmission")]
    trade_heads = [r for r in rows if r.get("reconstructed_trade")]
    transients = [r for r in rows if r.get("transient")]
    underdocumented = [r for r in rows if r.get("underdocumented")]

    # THE TALLY IS HELD TO THE LIST IT COUNTS (T-1579, acceptance 3). `underdocumented_
    # by_sub_stage` groups the rows by the key each card carries, so its key set can only
    # ever be as wide as the reports the block above actually read — which is exactly how
    # it printed one key for a year and never looked wrong. Two assertions close that:
    # every listed report's own `sub_stage` must appear, and the parts must sum to the
    # whole. A counter that cannot be short is a counter worth reading.
    ud_by_sub_stage = {
        k: sum(1 for r in underdocumented if r["underdocumented"]["sub_stage"] == k)
        for k in sorted({r["underdocumented"]["sub_stage"] for r in underdocumented})}
    missing_sub_stages = sorted(set(underdocumented_sub_stages) - set(ud_by_sub_stage))
    if missing_sub_stages:
        raise SystemExit(
            f"underdocumented_by_sub_stage is missing {', '.join(missing_sub_stages)}: a "
            f"report is in `underdocumented_reports` and not one of its rows reached the "
            f"People view.")
    if sum(ud_by_sub_stage.values()) != len(underdocumented):
        raise SystemExit(
            f"underdocumented_by_sub_stage sums to {sum(ud_by_sub_stage.values())} over "
            f"{len(underdocumented)} under-documented rows: a row carries a sub_stage the "
            f"tally does not group.")

    # T-1400. Counted over EVERY row rather than over the residents alone, because
    # `transients` is one of these keys: a stage tally that took the visitors out would
    # print 0 beside the pill that selects 307 of them. The resident/visitor partition
    # is `residents` and `transients` above and stays there.
    stage_counts = {}
    for r in rows:
        stage_counts[r["stage"]] = stage_counts.get(r["stage"], 0) + 1
    def stage_label(key):
        return STAGE_PILL_LABEL.get(key, key.replace("_", " "))
    stage_vocab = [{"value": k, "label": stage_label(k), "title": stage_title.get(k) or "",
                    "count": stage_counts.get(k, 0)}
                   for k in stage_order if stage_counts.get(k)]
    for k in sorted(x for x in stage_counts if x and x not in stage_order):
        stage_vocab.append({"value": k, "label": stage_label(k), "title": "",
                            "count": stage_counts[k]})

    former = scene_former_residents(scene_id, root)
    emit(outdir / "people.json", {
        "scene": scene_id,
        # T-2702. A later scene's rows point into its own records, so the `file` a row
        # carries is relative to this root rather than to data/residents/.
        **({"residents_root": str(root.relative_to(ROOT))}
           if scene_id != LEGACY_RESIDENTS_SCENE else {}),
        "standard": "One row per person in data/residents/, flattened from the household "
                    "records so the People section and the Go-to list can search the town "
                    "without a fetch each; the row points at its household file, and the "
                    "record itself is what a card renders.",
        "counts": {
            "people": len(rows),
            "households": households,
            "manifest_persons": manifest_counts.get("persons"),
            "letter_list_only": known["letter_list"],
            "civic_mint": known["civic_mint"],
            "projected_residents": known["projected"],
            "documented": known["documented"],
            "reconstructed_identities": known["reconstructed"],
            "by_grade": by_grade,
            # T-1400. The stage of the reconstruction programme that minted each person,
            # and the people no stage minted — which is every person a source names.
            "by_stage": {k: stage_counts.get(k, 0) for k in stage_order},
            "read_from_a_source": stage_counts.get(None, 0),
            "reconstructed_by_a_stage": sum(v for k, v in stage_counts.items() if k),
            # T-1466. THE SIX PATHS A PERSON REACHES THIS FILE BY, each counted where
            # its rows are appended (see `seal` above). `by_stage` answers WHO DREW a
            # person; this answers WHICH LOOP PUT THE ROW HERE, and only the second of
            # those can be held against `people` as an identity — a stage may fill
            # attributes on a card the manifest already carries, a loop never can.
            # Sums to `people` by construction, which is the point: the smoke reads the
            # key set as well as the total, so a seventh path is a red gate rather than
            # a number that quietly drifts.
            "by_source": by_source,
            "by_division": divisions,
            "by_presence": presence,
            "by_arrival_year": {str(k): v for k, v in sorted(tally("arrival_year").items())},
            "with_address": with_address,
            "with_lives_at": sum(1 for r in resident_rows if r["lives_at"]),
            "with_works_at": sum(1 for r in resident_rows if r["works_at"]),
            "with_occupation": sum(1 for r in resident_rows if r["occupation"]),
            "by_community": {v["value"]: communities.get(v["value"], 0)
                             for v in community_vocab},
            "community_known": sum(1 for r in resident_rows
                                   if r["community"] not in (None, "unknown")),
            "with_roles": sum(1 for r in resident_rows if r.get("roles")),
            "roles": sum(r.get("roles", 0) for r in resident_rows),
            "with_a_role_at_scene_date": sum(1 for r in resident_rows
                                             if r.get("roles_at_scene_date")),
            "with_every_role_off_scene_date": sum(
                1 for r in resident_rows
                if r.get("roles") and not r.get("roles_at_scene_date")),
            "readmitted": len(readmitted),
            "readmitted_households": readmitted_households,
            # The persons the re-admission MINTED, which is exactly the number by which
            # this file's people count exceeds data/residents/index.json's. The manifest
            # is derived from the mints' directory and cannot see a reconstruction, so the
            # two are meant to differ by this and by nothing else.
            "readmitted_persons": sum(
                1 for r in readmitted if r["readmission"]["kind"] == "card_minted"),
            "readmitted_by_kind": {
                kind: sum(1 for r in readmitted if r["readmission"]["kind"] == kind)
                for kind in ("presence_ruled", "card_minted")},
            "readmitted_by_class": {
                cls: sum(1 for r in readmitted if r["readmission"]["class"] == cls)
                for cls in sorted({r["readmission"]["class"] for r in readmitted})},
            # T-1347. The heads the order book ordered at a trade, drawn as their own
            # households. Like the re-admissions, they are invisible to the manifest.
            "reconstructed_trade_heads": len(trade_heads),
            "reconstructed_trade_households": trade_households,
            "reconstructed_lodging_households": lodging_households,
            # T-1531. The two roofs of the town's nine institutional ones whose own
            # committed record puts a household under them. The other seven are refused
            # by name in data/reconstruction/1835_institutional_lodging.json.
            "institutional_households": institutional_households,
            "lodging_seats": sum(1 for r in rows if r.get("lodging_seat")),
            "reconstructed_trade_by_trade": {
                t: sum(1 for r in trade_heads if r["reconstructed_trade"]["trade"] == t)
                for t in sorted({r["reconstructed_trade"]["trade"] for r in trade_heads})},
            # T-1376, T-1504, T-1377. Three cohorts the ordinary passes could not reach:
            # the men of the company the 1832 roll heads INDIAN, the two women St Mary's
            # baptismal register names, and the free Black households the 1833 certificate
            # fee counts. Counted WITH the residents and not apart: unlike the summer
            # crowd, these are not visitors. Every one is held for the review AGENTS.md
            # commits to, which is what `review_required` counts. `touches_removal` is a
            # narrower claim and is NOT counted here, because it is not true of all three.
            "underdocumented": len(underdocumented),
            "underdocumented_households": underdocumented_households,
            "underdocumented_review_required": sum(
                1 for r in underdocumented if r.get("review_required")),
            "underdocumented_by_sub_stage": ud_by_sub_stage,
            # T-1353. The summer crowd, counted APART. Every other figure in this block
            # counts the town's own people; these three count the visitors, and the
            # difference is the whole distinction the Chicago American drew when it put
            # the population at 2,500 to 3,000 and the strangers at "some hundreds more".
            "transients": len(transients),
            "transient_households": transient_households,
            "residents": len(resident_rows),
            **({"business_affiliates_outside_resident_count": len(affiliates)} if affiliates else {}),
            "transient_point_adopted": (transients_doc.get("the_point_adopted") or {})
                                        .get("persons"),
            "transient_reserved_not_minted": (transients_doc.get("totals") or {})
                                              .get("reserved_not_minted"),
            "transient_by_household_kind": {
                k: sum(1 for r in transients if r["transient"]["household_kind"] == k)
                for k in sorted({r["transient"]["household_kind"] for r in transients})},
            "transient_by_sleeping_class": {
                c: sum(1 for r in transients if r["transient"]["sleeping_class"] == c)
                for c in sorted({r["transient"]["sleeping_class"] for r in transients} - {None})},
        },
        "vocabulary": {
            "occupations": [{"value": k, "count": v} for k, v in occupations.items()],
            "communities": [{"value": v["value"], "label": v["label"],
                             "count": communities.get(v["value"], 0)}
                            for v in community_vocab],
            "divisions": list(vocab.get("divisions") or divisions.keys()),
            "grades": list(vocab.get("grades") or by_grade.keys()),
            "stages": stage_vocab,
            "presence": list(vocab.get("presence") or presence.keys()),
            "relationships": list(vocab.get("relationships") or sorted(tally("relationship"))),
            "arrival_precision": list(vocab.get("arrival_precision") or sorted(tally("arrival_precision"))),
            "how_known": list(HOW_KNOWN),
            "role_kinds": list(vocab.get("role_kinds") or []),
            "evidence_kinds": [label for _, label in PERSON_EVIDENCE_KINDS],
        },
        "people": rows,
        **({"former_residents": former} if former else {}),
    }, compact=True)
    if scene_id == "1871":
        by_business = {}
        for row in rows:
            for role in row.get("business_roles", []):
                by_business.setdefault(role["firm_id"], []).append(
                    {"id": row["id"], "name": row["name"], "role": role["role"]})
        emit(outdir / "business_people.json", {"scene": scene_id, "firms": by_business}, compact=True)
    return len(rows)


def scene_former_residents(scene_id: str, root: Path) -> dict:
    """T-3266: who lived in each house before the scene date (and, for a house nobody is
    listed in on that day, after), keyed by structure id — `former_residents.json` beside
    a later scene's households, built by tools/build_former_residents_1904.py. Carried
    into people.json so the People tab of a building needs no second fetch. A house the
    scene does not stand, or a source that does not resolve, stops the compile."""
    path = root / "former_residents.json"
    if scene_id == LEGACY_RESIDENTS_SCENE or not path.exists():
        return {}
    doc = json.loads(path.read_text(encoding="utf-8"))
    known_sources = {p.stem for p in (DATA / "sources").glob("*.json")}
    faults = []
    for sid, house in doc.get("houses", {}).items():
        if not (DATA / "structures" / f"{sid}.json").exists():
            faults.append(f"{path.name}: `{sid}` is not a structure")
        blocks = house.get("former", []) + house.get("later", [])
        cited = [s for b in blocks for s in b.get("sources", [])]
        cited += (house.get("unlisted_on_scene_date") or {}).get("sources", [])
        faults += [f"{path.name}: {sid}: source `{s}` does not resolve" for s in cited if s not in known_sources]
    if faults:
        raise SystemExit("former residents:\n  " + "\n  ".join(faults))
    return doc.get("houses", {})


def compile_fauna_sources(scene_id: str, sources: dict, outdir: Path, *,
                          enabled: bool = True) -> int:
    """The citations the fauna layer stands on, joined once for the walkthrough.

    ROADMAP K51. `data/fauna/` is authored research and the renderer now reads it
    straight — the zone records and the manifest are fetched by the browser as
    they are committed, which is what makes the read map in
    `tools/measure_layer_reads.py` scannable at all. What a zone record carries
    is a list of `source_id`s, and a bare id on a card is not a citation: this
    project's own argument is that a visitor should be able to judge the
    evidence, and `renderers/web/js/citations.js`'s single citation renderer
    wants the joined record — the rung, the words for the rung, what the page
    reprints and the source's own stated limits.

    So the join is done here, where every other join in this project is done, and
    nowhere else. The fauna layer cites seven sources today; the file is keyed by
    id because a species reaches it by id, and it carries no fauna figure of its
    own — the animals are read from `data/fauna/`, not from here, and the census
    that counts which figures reach a visitor must not have two answers.
    """
    cited: set[str] = set()

    def walk(node) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                if key == "sources" and isinstance(value, list):
                    cited.update(str(v) for v in value)
                else:
                    walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    if enabled:
        index_path = DATA / "fauna" / "index.json"
        if not index_path.exists():
            return 0
        index = load(index_path)
        walk(index)
        for entry in index.get("zones", []):
            zone_path = DATA / "fauna" / entry.get("file", "")
            if zone_path.exists():
                walk(load(zone_path))

    citations = cite(sorted(cited), sources)
    emit(outdir / "fauna_sources.json", {
        "scene": scene_id,
        "standard": "Every source the animal records cite, joined once so the wildlife "
                    "section of the Evidence panel quotes a source exactly the way the "
                    "building card and the exclusions list do.",
        "citations": {c["source_id"]: c for c in citations},
    })
    return len(citations)


def compile_flora_sources(scene_id: str, sources: dict, outdir: Path, *,
                          enabled: bool = True) -> int:
    """The citations the plant records stand on, joined once for the panel.

    T-0281, and the argument is `compile_fauna_sources`'s exactly. `data/flora/`
    is authored research and the browser fetches it as committed — the manifest
    and each zone record — which is what keeps the read map in
    `tools/measure_layer_reads.py` scannable. What a zone and each of its species
    carry is a list of `source_id`s, and a bare id on a card is not a citation.

    The plant records are the THIRD layer to need this join and the second to
    need it twice over: a species cites its own sources and the community it
    stands in cites others for its extent, so the file is keyed by id and both
    reads come out of the one fetch. It carries no plant figure of its own — the
    densities are read from `data/flora/`, and the census that counts which
    figures reach a visitor must not have two answers to one question.
    """
    cited: set[str] = set()

    def walk(node) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                if key == "sources" and isinstance(value, list):
                    cited.update(str(v) for v in value)
                else:
                    walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    if enabled:
        index_path = DATA / "flora" / "index.json"
        if not index_path.exists():
            return 0
        index = load(index_path)
        walk(index)
        for entry in index.get("zones", []):
            zone_path = DATA / "flora" / entry.get("file", "")
            if zone_path.exists():
                walk(load(zone_path))

    citations = cite(sorted(cited), sources)
    emit(outdir / "flora_sources.json", {
        "scene": scene_id,
        "standard": "Every source the plant records cite, joined once so the plants "
                    "section of the Evidence panel quotes a source exactly the way the "
                    "building card and the wildlife list do.",
        "citations": {c["source_id"]: c for c in citations},
    })
    return len(citations)


def compile_flora_clamp(scene_id: str, outdir: Path, *, enabled: bool = True) -> int:
    """The declared cost of the forb lattice's ceiling, carried to the browser.

    T-0281's second half, and the reason it is a COMPILE rather than a copy in
    `tools/publish.sh`. `tools/forb_clamp_baseline.json` is the declaration
    T-0019 made and `node tools/measure_sward_draw.mjs --gate` holds: every
    (community, stratum, side) the ceiling binds, with the density its records
    ask for and the share of it the lattice can carry. It lives under `tools/`
    because it is a gate's baseline, and `tools/` is not published — so a card
    wanting those figures had two dishonest options and one honest one.

    The dishonest ones are typing the table into the renderer, which is what
    docs/LIBERTIES.md L186 already does and which goes stale the first time a
    flora record moves, and copying the file into `data/` by hand, which is the
    same staleness with an extra file to forget. The honest one is this: derive
    it where every other derived file in this project is derived, so
    `tools/compile_scene.py --check` — which `tools/check.sh` runs — fails the
    moment the committed sidecar stops matching the declaration behind it. The
    figures a visitor reads and the figures the gate holds cannot drift apart
    without the build going red.

    Nothing is recomputed here and nothing may be: this reads the declaration and
    carries it. A second calculation of the same share would be a second answer
    to the question `measure_sward_draw.mjs` already owns.
    """
    if not enabled:
        emit(outdir / "flora_clamp.json", {
            "scene": scene_id,
            "standard": "This scene has no plant layer.",
            "clamped": [],
            "fits": [],
        })
        return 0

    declared = ROOT / "tools" / "forb_clamp_baseline.json"
    if not declared.exists():
        return 0
    doc = load(declared)
    emit(outdir / "flora_clamp.json", {
        "scene": scene_id,
        "standard": "The forb lattice's ceiling as tools/forb_clamp_baseline.json declares "
                    "it, carried unchanged so the plants section can state the share of "
                    "each record the scene is able to draw rather than typing a table. "
                    "Nothing here is recalculated: tools/measure_sward_draw.mjs --gate "
                    "owns these numbers and tools/compile_scene.py --check holds this copy "
                    "to them.",
        "declared_by": "tools/forb_clamp_baseline.json",
        "measured": doc.get("measured"),
        "stand": doc.get("stand"),
        "cell_m": doc.get("cell"),
        "per_cell": doc.get("perCell"),
        "slot_area_m2": doc.get("slotAreaM2"),
        "ceiling_per_m2": doc.get("ceilingPerM2"),
        "clamped": doc.get("clamped", []),
        "fits": doc.get("fits", []),
    })
    return len(doc.get("clamped", []))


def southern_edge_text() -> str:
    """Where the modelled ground stops on the south, and what the plat has beyond it.

    Composed from `tools/measure_southern_ground.py` rather than written here, for the
    same reason the relief row reads `heightfield.json`: a sentence about the extent of
    the ground that is typed into prose is a sentence that survives the ground moving.
    """
    from measure_southern_ground import measure  # noqa: PLC0415

    m = measure()
    field, corridor = m["field"], m["washington_corridor"]
    census, tier = m["south_of_plat"], m["tier"]
    south_of_field = field["south_edge_n_m"] - tier["madison_at"]["state"]
    return (
        f"The modelled box ends {abs(field['south_edge_n_m']):.0f} m south of the forks, "
        f"and that line falls inside Washington Street's own 80 ft corridor: "
        f"{corridor['area_m2'] / 1e4:.2f} ha of the street's south half, over "
        f"{corridor['length_m']:.0f} m of its length, lies off the field. Madison Street "
        f"— the 1830 town plat's south boundary, fixed here from the section corner at "
        f"State and Madison — is {south_of_field:.1f} m further south again, so the plat's "
        f"last tier of blocks, {tier['area_ha']:.2f} ha on {tier['lots']} lots between "
        f"Market and State, is not modelled ground at all. Of the "
        f"{census['land_ha']:.2f} ha of land the field does hold south of Washington's "
        f"corridor, none is in the South Division: it is the far bank of the South "
        f"Branch. Past every edge of the box the ground is a plain skirt carrying the "
        f"edge heights outward, which claims nothing about 1835. Measured from the "
        f"committed heightfield and the committed street lines, not asserted."
    )


def compile_ground(scene_id: str, scene: dict, sources: dict, outdir: Path) -> int:
    """What the ground claims, for the visitor standing on it.

    Every building in this scene can tell you what it asserts, how sure of it we
    are, which sources say so and where the record is weakest. The surface all of
    them stand on could tell you none of that. `terrain_spec.json` is as fully
    graded as any structure record — a documented water plane, three inferred
    division levels arguing from period narrative feet, a conjectural bank face
    and a channel cross-section that says on its own face that it carries no
    evidence at all — and none of it reached any surface a visitor could read.
    The ground even dithers under the confidence view, which shows that a grade
    exists while saying nothing about what it grades.

    Derived, never authored: the spec is a generator input, hashed into the
    terrain's staleness, and this compiler only ever reads it. The measured
    figures come off `heightfield.json`, which the generator wrote — so the
    relief a visitor is told about is the relief the mesh actually has, not a
    number copied into prose and left to rot.
    """
    epoch = scene.get("terrain_epoch", "")
    ep_dir = DATA / "terrain" / "epochs" / epoch
    spec_path = ep_dir / "terrain_spec.json"
    if not spec_path.exists():
        emit(outdir / "terrain.json", {
            "scene": scene_id, "epoch": epoch, "claims": [], "not_modelled": [],
            "standard": f"No terrain spec is committed for epoch '{epoch}', so the "
                        f"ground in this scene makes no recorded claims.",
        })
        return 0

    spec = load(spec_path)
    datum = load(DATA / "datum.json")
    hf = load(ep_dir / "heightfield.json") if (ep_dir / "heightfield.json").exists() else {}

    claims = ground_claims(spec, sources)

    vert = datum.get("vertical", {})
    # The one claim the ground makes that is not in its own spec. Z = 0 is the
    # 1835 water surface by definition, and what that surface stood at above the
    # sea is a working assumption the whole vertical datum hangs off — recorded
    # in datum.json, graded conjectural there, and read by nobody.
    if vert.get("lake_stage_confidence"):
        claims.append({
            "id": "datum.lake_stage",
            "group": "the vertical datum",
            "label": "How high the 1835 water surface stood",
            "confidence": vert["lake_stage_confidence"],
            "confidence_key": "lake_stage_confidence",
            "fields": [{"key": "export_offset_ft_asl", "value": vert.get("export_offset_ft_asl")}],
            "sources": [],
            "citations": [],
            "notes": [t for t in (vert.get("lake_stage_note"), vert.get("internal")) if t],
        })

    relief = (hf.get("relief_ft") or {})
    grid = spec.get("grid", {})
    context = [
        {"label": "Zero", "text": spec.get("vertical", {}).get("datum", "")},
        {"label": "Vertical exaggeration",
         "text": spec.get("vertical", {}).get("exaggeration_note", "")},
        {"label": "The modelled box", "text": grid.get("note", "")},
    ]
    if relief:
        # Measured off the committed heightfield rather than asserted: the whole
        # argument for refusing the dossier's 4-8x exaggeration is that the site
        # really is this flat, and a visitor should get that figure from the mesh
        # they are standing on.
        context.append({
            "label": "Measured relief",
            "text": f"Land in the modelled box runs {relief.get('land_min')} to "
                    f"{relief.get('land_max')} ft above the water surface, and the "
                    f"channel floor reaches {relief.get('channel_min')} ft below it. "
                    f"Measured from the committed heightfield, not asserted.",
        })

    # T-0026. The box's own note above tells a reader how many samples it holds and
    # what it cost to publish; it does not tell them WHERE IT ENDS, and the south edge
    # is the one a visitor meets. Walk to the south side of Washington Street and the
    # town's modelled ground is already behind you — the box's edge falls inside that
    # street's own platted corridor, and the plat has a whole further tier of blocks
    # below it that this reconstruction does not contain. Same discipline as the relief
    # row: every figure is measured off the committed heightfield and the committed
    # street lines by `tools/measure_southern_ground.py`, so the card cannot drift from
    # the ground the day the terrain is extended.
    if epoch == "e1834_harbor_cut":
        context.append({"label": "Where the ground stops on the south",
                        "text": southern_edge_text()})

    emit(outdir / "terrain.json", {
        "scene": scene_id,
        "target_date": scene["target_date"],
        "epoch": epoch,
        "scope": spec.get("scope", ""),
        # The spec's own caveat, verbatim, for the same reason the exclusions list
        # quotes its own standard: the section's honesty claim belongs to the
        # dataset, not to whichever renderer happens to be displaying it.
        "standard": spec.get("critical_caveat", ""),
        "context": [c for c in context if c["text"]],
        "claims": claims,
        # Researched, sited, and outside this box — the terrain's own version of
        # "what is not here", which the same spec has recorded since it was written.
        "not_modelled": [
            {"dossier_zone": z.get("dossier_zone"), "why": z.get("why", "")}
            for z in spec.get("not_modelled_in_this_box", [])
        ],
    })
    return len(claims)


def on_the_ground(rows: list[dict], scene: dict) -> list[dict]:
    """The junctions a scene can offer: those on its own modelled ground (T-1739).

    Go to paints every row of `intersections` and travel rides to it, and the survey
    control is the 1835 town's, up by the river. The 1904 scene's ground is a box on
    Prairie Avenue three kilometres south, so a junction outside the box is a place the
    walker would stand on the constant beyond the ground's edge. The box is the one the
    epoch's generator wrote into heightfield.json — the same one measure_anchors holds
    the scene's own viewpoints to."""
    hf_path = DATA / "terrain" / "epochs" / scene.get("terrain_epoch", "") / "heightfield.json"
    if not hf_path.exists():
        return rows
    box = load(hf_path).get("box_local_enu_m") or {}
    (e0, e1), (n0, n1) = box.get("e", (-1e9, 1e9)), box.get("n", (-1e9, 1e9))
    return [r for r in rows
            if e0 <= r["local_e"] <= e1 and n0 <= r["local_n"] <= n1]


def compile_intersections(datum: dict) -> list[dict]:
    """Every verified street-control junction, flattened for navigation.

    The renderer reads sidecars, never the raw research dataset.  Street
    intersections therefore belong in the scene index beside the structures:
    one derived list, re-derived by ``--check``, rather than a second set of
    coordinates typed into the interface.  The names come from the same street
    dictionary the placement checks use, and local ENU is derived from the
    committed datum exactly as structure placement is below.
    """
    doc = load(DATA / "traces" / "street_control.json")
    streets = doc.get("streets", {})
    out = []
    for iid, control in sorted((doc.get("control") or {}).items()):
        street_ids = control.get("streets", []) or []
        names = [streets.get(s, {}).get("name", s.replace("_", " ").title())
                 for s in street_ids]
        modern = [streets.get(s, {}).get("modern", "") for s in street_ids]
        out.append({
            "id": iid,
            "label": " & ".join(names),
            "streets": street_ids,
            "search_terms": [x for x in [*names, *modern] if x],
            "local_e": round(control["utm_e"] - datum["origin_utm_e"], 3),
            "local_n": round(control["utm_n"] - datum["origin_utm_n"], 3),
        })
    return out


# T-0111.  How far a drawn track may run past the end of its own platted line.
# The measured need is one bridge abutment: Dearborn's causeway deck ends 2.70 m
# north of where the platted line stops, and a track that cannot reach it stops
# on bare crest.  Four metres carries that and nothing like a block, so an
# overrun that would amount to an unplatted street fails here rather than
# arriving quietly in the picture.
DRAWN_TRACK_OVERHANG_MAX_M = 4.0


def _plat_offsets(plat: list[tuple[float, float]],
                  point: tuple[float, float]) -> tuple[float, float]:
    """(lateral offset from the platted line, overhang past its ends), metres.

    The terminal segments are read as LINES rather than as segments, so a point
    beyond the end reports the offset it actually has from the street's own
    bearing plus the distance it runs past the end — two separate numbers,
    because they are two separate ways of ceasing to be that street.  Interior
    segments are clamped as usual.
    """
    e, n = point
    lateral = float("inf")
    overhang = 0.0
    last = len(plat) - 2
    for i in range(len(plat) - 1):
        (ae, an), (be, bn) = plat[i], plat[i + 1]
        de, dn = be - ae, bn - an
        length = math.hypot(de, dn) or 1e-9
        ux, uy = de / length, dn / length
        t = (e - ae) * ux + (n - an) * uy
        lo = -math.inf if i == 0 else 0.0
        hi = math.inf if i == last else length
        held = min(max(t, lo), hi)
        lateral = min(lateral, math.hypot(e - (ae + ux * held), n - (an + uy * held)))
        if i == 0:
            overhang = max(overhang, -t)
        if i == last:
            overhang = max(overhang, t - length)
    return lateral, max(overhang, 0.0)


def compile_streets(scene_id: str, target_date: str,
                    sources: dict) -> tuple[str, list[dict]]:
    """The dated street surface and name layer consumed by the renderer.

    Street research is authored under ``data/streets`` and flattened into the
    same scene index that already carries structures and verified junctions.
    That keeps raw research out of the browser, joins citations once, and makes
    ``compile_scene --check`` the drift gate for the visible roads too.

    The rendered strip is deliberately NOT the whole platted corridor: an
    80-foot legal right-of-way and the wagon-worn earth inside it are different
    claims.  Both widths travel so the readout can identify the street across
    the corridor while flora is cleared only from the narrower travelled part.

    T-0111 SPLIT THE LINE THE SAME WAY THE WIDTHS WERE ALREADY SPLIT, and the
    reason is a measurement rather than a preference.  ``path_local_enu_m`` is
    the PLATTED line, and it is read by ``generate_plat_lots.py`` — which
    re-derives every block face by offsetting the whole polyline — and by
    ``plat_corridors``, which the corridor-intrusion gate scores against.  So a
    three-metre bend appended to it to carry Dearborn's worn track onto its
    causeway moved platted lot lines the length of the street (PLAT GRID DRIFT)
    and pushed the drawbridge itself into a corridor it had not been in
    (30 laps against a committed 29, the deck newly lapping by 0.66 m).  Both
    were measured on the appended path before this field existed.

    ``drawn_track_local_enu_m`` is the optional second line: the wagon-worn
    wheel line the renderer paints, which the plat, corridor and lot
    derivations never read.  It is bounded here rather than trusted — every
    point stays inside the street's own platted corridor and may run past the
    platted line's ends by at most ``DRAWN_TRACK_OVERHANG_MAX_M`` — so the
    field can reach a bridge abutment and cannot quietly become a second plat.
    """
    path = DATA / "streets" / f"{scene_id}.json"
    if not path.exists():
        return "No dated street layer is committed for this scene.", []
    doc = load(path)
    if doc.get("scene") != scene_id:
        raise SystemExit(f"{path.relative_to(ROOT)}: scene must be {scene_id!r}")
    if doc.get("target_date") != target_date:
        raise SystemExit(f"{path.relative_to(ROOT)}: target_date must be {target_date!r}")

    common_sources = doc.get("sources", []) or []
    default_corridor = doc.get("corridor_width_m", 24.384)
    out = []
    seen: set[str] = set()
    for raw in doc.get("streets", []) or []:
        sid = raw.get("id", "")
        if not sid or sid in seen:
            raise SystemExit(f"{path.relative_to(ROOT)}: missing or duplicate street id {sid!r}")
        seen.add(sid)
        points = raw.get("path_local_enu_m")
        if (not isinstance(points, list) or len(points) < 2
                or any(not isinstance(p, list) or len(p) != 2
                       or any(not isinstance(v, (int, float)) or not math.isfinite(v) for v in p)
                       for p in points)):
            raise SystemExit(f"{path.relative_to(ROOT)}: {sid} needs two or more finite [e,n] points")
        corridor = raw.get("corridor_width_m", default_corridor)
        track = raw.get("track_width_m")
        # A PLATTED BUT UNOPENED STREET HAS NO TRACK, and until T-0797 this layer had no
        # way to say so: every record was required to draw a worn strip inside its
        # corridor. Wright rules twelve east-west lines across the School Section that
        # nobody had yet driven — the owner read the sheet on 2026-09-05 as "no alleys and
        # no street names but still a grid" — so `opened: false` and a zero track are a
        # legal pair, and they must travel together. A zero track with no such declaration
        # is still the old error, because it would silently erase a street that existed.
        opened = raw.get("opened", True)
        if not isinstance(corridor, (int, float)) or not isinstance(track, (int, float)):
            raise SystemExit(f"{path.relative_to(ROOT)}: {sid} track width must be inside its corridor")
        if opened is False:
            if track != 0:
                raise SystemExit(f"{path.relative_to(ROOT)}: {sid} is declared unopened and "
                                 "still draws a track — an unopened street has no worn strip")
        elif not 0 < track < corridor:
            raise SystemExit(f"{path.relative_to(ROOT)}: {sid} track width must be inside its corridor")
        drawn = raw.get("drawn_track_local_enu_m")
        if drawn is not None:
            if (not isinstance(drawn, list) or len(drawn) < 2
                    or any(not isinstance(p, list) or len(p) != 2
                           or any(not isinstance(v, (int, float)) or not math.isfinite(v)
                                  for v in p)
                           for p in drawn)):
                raise SystemExit(f"{path.relative_to(ROOT)}: {sid}.drawn_track_local_enu_m "
                                 "needs two or more finite [e,n] points")
            if not str(raw.get("drawn_track_note", "")).strip():
                raise SystemExit(f"{path.relative_to(ROOT)}: {sid} draws a track off its "
                                 "platted line and says nothing about why — "
                                 "drawn_track_note must state what bounds the invention")
            plat = [(float(e), float(n)) for e, n in points]
            for pe, pn in drawn:
                lateral, overhang = _plat_offsets(plat, (float(pe), float(pn)))
                if lateral > corridor / 2.0:
                    raise SystemExit(
                        f"{path.relative_to(ROOT)}: {sid} draws its track {lateral:.2f} m "
                        f"off the platted line at [{pe}, {pn}] — outside its own "
                        f"{corridor:.3f} m corridor, which makes it a different street")
                if overhang > DRAWN_TRACK_OVERHANG_MAX_M:
                    raise SystemExit(
                        f"{path.relative_to(ROOT)}: {sid} draws its track {overhang:.2f} m "
                        f"past the end of the platted line at [{pe}, {pn}] — the limit is "
                        f"{DRAWN_TRACK_OVERHANG_MAX_M:.1f} m, enough to meet a bridge "
                        "abutment and not enough to be an unplatted street")
        for key in ("geometry_confidence", "surface_confidence", "wear_confidence"):
            if raw.get(key, "reconstructed") not in ("attested", "inferred", "reconstructed"):
                raise SystemExit(f"{path.relative_to(ROOT)}: {sid}.{key} is not a confidence grade")
        street_sources = sorted(set([*common_sources, *(raw.get("sources", []) or [])]))
        missing = [s for s in street_sources if s not in sources]
        if missing:
            raise SystemExit(f"{path.relative_to(ROOT)}: {sid} cites missing source(s): {', '.join(missing)}")
        out.append({
            "id": sid,
            "name_1835": raw["name_1835"],
            "name_2026": raw["name_2026"],
            "name_changed": bool(raw.get("name_changed", False)),
            "path_local_enu_m": points,
            # Only where one is authored, so every street without a drawn track
            # compiles to exactly the entry it always did.
            **({"drawn_track_local_enu_m": drawn,
                "drawn_track_note": raw["drawn_track_note"]} if drawn is not None else {}),
            "corridor_width_m": corridor,
            "track_width_m": track,
            # Only on the records that declare it, so every street compiled before
            # T-0797 compiles to exactly the entry it always did.
            **({"opened": False,
                "status_1835": raw.get("status_1835", "platted, unopened, unworn"),
                "alleys": bool(raw.get("alleys", False))} if opened is False else {}),
            "surface": raw["surface"],
            "traffic": raw["traffic"],
            "geometry_confidence": raw.get("geometry_confidence", "reconstructed"),
            # The street's own grade (T-2686): attested where a plat or survey of the
            # time draws it, else its line's. The ribbon stands on this one.
            "grade": grade_street(raw, scene_id, structure_grader()[1], sources),
            "surface_confidence": raw.get("surface_confidence", "reconstructed"),
            "wear_confidence": raw.get("wear_confidence", "reconstructed"),
            "note": raw.get("note", ""),
            "citations": cite(street_sources, sources),
        })
    return doc.get("surface_standard", ""), out


def compile_lodging_occupancy() -> dict[str, dict]:
    """structure_id -> who is on this card tonight, and what the empty beds are.

    T-1406, out of T-1385 and T-1372. T-1370 gave fifteen lodging places a bed count and
    T-1371 slept 122 people in them, and the card in front of a visitor said
    neither: it printed the beds under a flat sentence reading "Nobody is seated
    in these beds yet. Who slept here is T-1371." That sentence outlived the
    ticket it named by a day and then it was simply false — the Tremont's twelve
    beds had twelve people in them and the card still said the house was empty.

    THE LEDGER IS THE ONLY SOURCE OF THE NUMBERS. `1835_lodgers_seated.json` is
    re-derived by `tools/seat_lodgers_1835.py --check` in `tools/check.sh`, so
    every figure carried here is a committed quantity; this function adds no
    arithmetic of its own beyond one subtraction the ledger's own refusals
    already state the answer to.

    AND THE FOUR WAYS INTO A BED ARE KEPT APART, because they are four different
    strengths of claim about the same house. Somebody the residents layer already
    housed here is evidence about this roof. Somebody SEATED here from elsewhere
    in the layer is a real person the sources do not place — the seat is the
    invention, not the person. A lodger DRAWN for an empty bed is a claim about a
    ratio and about nobody. A minted keeper is a roof this project raised being
    given somebody to keep it. A single occupancy figure would flatten all four
    into a number a reader would take for a census.

    AN EMPTY BED IS NAMED OR IT IS NOT PRINTED AS EMPTY. Two houses stand short —
    the New York House and the Sauganash — and the ledger's own refusal says why
    in both cases: no committed record gives their division, and a person drawn
    into a lodging house has to be ordered out of the order book's bucket for
    one. That refusal travels onto the card verbatim, because "8 beds empty" with
    no reason beside it reads as a finding about 1835 rather than about us.
    """
    path = DATA / "reconstruction" / "1835_lodgers_seated.json"
    if not path.exists():
        return {}
    ledger = load(path)
    keeper_for = {k["place"]: k for k in ledger.get("keepers", [])}
    refusal_for = {r["place"]: r for r in ledger.get("refusals", []) if r.get("place")}

    out: dict[str, dict] = {}
    for house in ledger.get("houses", []):
        beds = house["beds_ordinary"]
        people = house["occupancy_after"]
        empty = max(0, beds - people)
        how = []
        if house["occupied_before"]:
            how.append(f"{house['occupied_before']} the residents layer already "
                       f"housed here")
        if house["seated"]:
            how.append(f"{len(house['seated'])} seated here from elsewhere in the "
                       f"layer, where no source gives them a roof")
        if house["minted_lodgers"]:
            how.append(f"{house['minted_lodgers']} drawn against the order book's "
                       f"lodging buckets for beds that were standing empty")
        if house["minted_keeper"]:
            how.append("a keeper drawn for a roof this programme raised")
        statement = (f"{people} on this card against an ordinary night's {beds} beds"
                     + (": " + ", ".join(how) + "." if how else "."))

        keeper = keeper_for.get(house["id"]) or {}
        out[house["id"]] = {
            "people": people,
            "beds_ordinary": beds,
            "empty": empty,
            "statement": statement,
            # The ledger's refusal, verbatim where it made one. Never a sentence
            # of this compiler's own: an unexplained empty bed is a question, and
            # answering it here would be answering it with nothing.
            "empty_note": (refusal_for.get(house["id"], {}).get("note", "")
                           if empty else ""),
            "keeper_persons": keeper.get("persons_on_the_keeper_s_card", 0),
            "keeper_owed": keeper.get("owed_by") or "",
        }
    return out


def compile_lodging() -> dict[str, dict]:
    """structure_id -> how many people that lodging place could sleep.

    T-1370. The beds are derived in `tools/build_lodging_model_1835.py`, which
    apportions figures the town model already owns across the lodging places this
    dataset actually holds; `tools/check.sh` re-derives that file, so what is
    carried here is a committed quantity and not a number this compiler invents.

    WHY THE CARD NEEDS IT. The town model states a bed bracket for the whole town
    and says in as many words that it "gives no boarding house a capacity of its
    own". A visitor standing in front of the Green Tree Tavern could read every
    dimension of it and not the one fact the building is FOR. The grade travels
    with the number, because a capacity apportioned from a reconstructed outline
    is reconstructed however well attested the tavern is.

    Missing file is empty, not fatal: a checkout that has not built the model yet
    compiles a scene with no bed counts on it, which is a card with one section
    fewer rather than a build that cannot run.
    """
    path = DATA / "reconstruction" / "1835_lodging_model.json"
    if not path.exists():
        return {}
    model = load(path)
    figures = model["the_figures_this_model_does_not_move"]
    occupancy = compile_lodging_occupancy()
    out: dict[str, dict] = {}
    for place in model["places"]:
        out[place["id"]] = {
            "class": place["class"],
            "beds_ordinary": place["beds_ordinary"],
            "beds_crowded": place["beds_crowded"],
            "ceiling": figures["ceiling"],
            "clamped_at_1840_maximum": place["clamped_at_1840_maximum"],
            "enclosed_floor_m2": place["enclosed_floor_m2"],
            "confidence": place["capacity_grade"],
            # `note`, not `basis`: this is a GRADED CLAIM and the tier gate holds
            # every one of them to the same shape — an `inferred` value with no
            # reasoning recorded is refused, and it refused this block the first
            # time it was compiled under the model file's own word for it.
            "note": place["basis"],
            "replaceable_by": place["replaceable_by"],
            # T-1406. Who is actually in them, from T-1371's ledger. `None` where
            # the stage never reached this house, which the renderer prints as the
            # silence it is rather than as an empty house.
            "occupancy": occupancy.get(place["id"]),
        }
    # The rows the model carries WITHOUT beds, and the reason on each. A building
    # that reaches the card saying nothing about its lodging reads as an oversight;
    # one that says why it has no number is the honest version of the same silence.
    for row in model["not_open_on_the_scene_date"] + model["lodging_outside_the_programme"]:
        out[row["id"]] = {
            "class": None,
            "beds_ordinary": None,
            "beds_crowded": None,
            "ceiling": figures["ceiling"],
            "clamped_at_1840_maximum": False,
            "enclosed_floor_m2": None,
            "confidence": "reconstructed",
            "note": row["why_no_beds"],
            "replaceable_by": "",
            # No beds to fill, so no occupancy to state: `note` above already says
            # why this row carries no number, and a second sentence about nobody
            # sleeping in beds that do not exist would read as a finding.
            "occupancy": None,
        }
    return out


def compile_residents(housing: bool = True) -> dict[str, list[dict]]:
    """structure_id -> the households the residents layer attaches to it.

    THE REASON THIS EXISTS. `data/residents/` is a dataset layer with no geometry
    (docs/LIBERTIES.md L1: v1 draws no human figures), so nothing in the renderer
    had any way to reach it and ninety-six researched Chicagoans were invisible on
    the site — the exact complaint the owner made about work that had "landed".
    A building is the only place a visitor meets a resident, so the household
    travels in the building's own sidecar and the card shows who lived or worked
    there, with each person's accuracy grade shown as plainly as an attribute's
    confidence.

    `basis` is the sentence the inferred-household programme owes the reader: a
    building raised BECAUSE of a hypothesised household has to say so in the same
    breath as it names them, or the card reads as evidence of a person.
    """
    index_path = DATA / "residents" / "index.json"
    if not index_path.exists():
        return {}
    index = load(index_path)
    scene = dt.date.fromisoformat(index["scene_date"])
    programme_path = DATA / "reconstruction" / "1835_inferred_household_programme.json"
    raised = {}
    if programme_path.exists():
        raised = {b["id"]: b for b in load(programme_path).get("buildings", [])}

    out: dict[str, list[dict]] = {}
    for entry in index.get("households", []):
        hh = load(DATA / "residents" / entry["file"])
        # T-2259: every row of each family that reaches a roof, not one singular link
        # per family, so a household dated at two homes is on both buildings' cards.
        links = {}
        for key, rows in place_links(hh, scene).items():
            for row in rows:
                links.setdefault(row["place_or_structure_id"], []).append((key, row))
        for sid, pairs in links.items():
            kinds = {k for k, _ in pairs}
            relation = ("lived and worked here" if len(kinds) == 2
                        else "lived here" if "lives_at" in kinds else "worked here")
            grades = sorted({p.get("grade") for p in hh.get("persons", [])})
            building = raised.get(sid)
            if building and building.get("kind") == "inferred":
                basis = ("THIS BUILDING IS IN THE MODEL BECAUSE OF THIS HOUSEHOLD. Neither is "
                         "documented: the household is inferred from the town's demonstrable "
                         "needs and the roof was raised to house it. Its existence, position "
                         "and size are all inventions, and the chips above say so.")
            elif building:
                basis = ("The building is documented and the household is the one the sources "
                         "attach to it; this parcel built the record they had been waiting for.")
            elif sid.startswith("recon_") and "reconstructed" in grades:
                basis = ("An anonymous roof of the reconstruction programme, ADOPTED by this "
                         "household rather than raised for it. The roof's own existence and "
                         "position stay conjectural; what the adoption adds is an argued "
                         "occupant instead of an anonymous count-unit.")
            else:
                basis = ""
            out.setdefault(sid, []).append({
                "household": hh["id"],
                "name": hh["name"],
                "division": hh.get("division", ""),
                "relation": relation,
                "why": pairs[0][1].get("note", ""),
                "sources": sorted({s for _, row in pairs for s in row_sources(row)}),
                "basis": basis,
                "persons": [{
                    "name": person.get("name", ""),
                    "relationship": person.get("relationship", ""),
                    "grade": person.get("grade", "reconstructed"),
                    "occupation": (person.get("occupation") or {}).get("value", ""),
                    "note": person.get("note", ""),
                } for person in hh.get("persons", [])],
                "research_note": hh.get("research_note", ""),
            })
    overlay_lodgers(out)
    if housing:
        overlay_housing(out)
        overlay_trade_roofs(out)
    for households in out.values():
        households.sort(key=lambda h: h["household"])
    return out


def overlay_lodgers(out: dict[str, list[dict]]) -> None:
    """Put T-1371's boarders on the building card that holds their bed (T-1406).

    THE HOUSEHOLDS THE MANIFEST CANNOT CARRY. `compile_residents` walks
    `data/residents/index.json`, and that manifest is a summary of
    `data/residents/households/` and nothing else, by `rebuild_resident_index.py`'s
    own rule. The reconstruction programme therefore writes its people BESIDE that
    directory — `readmitted/`, `reconstructed_trades/`, `lodgers/` — so the mint
    writers can re-derive the research cards without the reconstruction being
    rewritten under them. The consequence for the card was that 75 drawn lodgers
    and 5 drawn keepers existed in the dataset, reached the People view, and were
    invisible on the one surface where a visitor meets a resident: the house they
    slept in. `compile_people` already overlays these rows for its own directory;
    this is the same overlay for the building card.

    TWO OVERLAYS OUT OF ONE LEDGER, and they are not the same claim.

      * A CONTAINER CARD per house, holding the people this stage drew for its
        empty beds. It is not a family and it says so on the card, in the record's
        own words — `data/residents/` cannot hold a person outside a household and
        the people who boarded in one house were not kin.
      * A SEAT, for somebody the layer already holds whom no source gives a roof.
        The seat writes nothing into the research card (that directory is
        re-derived), so it is carried here exactly as T-1172's presence rulings
        are. The person is real; the roof over them is the invention, and the
        block says which is which rather than letting the reader assume.

    A LODGER'S TRADE IS NOT PRINTED WHERE THE STAGE REFUSED TO DRAW ONE. The
    drawn lodgers carry `occupation: none_recorded`, which is that refusal in the
    vocabulary's own word — T-1371 wrote it down: "No lodger gets a trade; that is
    a different table." Rendered as a trade it would read as "none recorded" in
    the slot where every other person on the card shows work, i.e. as a fact about
    an 1835 lodger instead of about this project's stages. It is dropped, and the
    relationship carries the row.
    """
    path = DATA / "reconstruction" / "1835_lodgers_seated.json"
    if not path.exists():
        return
    ledger = load(path)

    def trade(value: str) -> str:
        return "" if value in (None, "", "none_recorded") else value

    for minted in ledger.get("minted", []):
        card_path = DATA / "residents" / minted["file"]
        if not card_path.exists():
            continue
        hh = load(card_path)
        lodging = hh.get("lodging_household") or {}
        out.setdefault(minted["place"], []).append({
            "household": hh["id"],
            "name": hh["name"],
            "division": hh.get("division", ""),
            "relation": "lodged here",
            "why": next((row["note"] for row in hh.get("associated_with") or []
                         if row.get("kind") == "lodging"
                         and row.get("place_or_structure_id") == minted["place"]), ""),
            "sources": [],
            "basis": lodging.get("note", ""),
            "persons": [{
                "name": person.get("name", ""),
                "relationship": person.get("relationship", ""),
                "grade": person.get("grade", "reconstructed"),
                "occupation": trade((person.get("occupation") or {}).get("value", "")),
                "note": person.get("note", ""),
            } for person in hh.get("persons", [])],
            "research_note": hh.get("research_note", ""),
        })

    grades: dict[str, dict[str, str]] = {}
    for seat in ledger.get("seats", []):
        card_path = DATA / "residents" / seat["file"]
        if seat["file"] not in grades:
            card = load(card_path) if card_path.exists() else {}
            grades[seat["file"]] = {person.get("id"): person.get("grade", "reconstructed")
                                    for person in card.get("persons", [])}
        out.setdefault(seat["place"], []).append({
            "household": seat["household"],
            "name": seat["name"],
            "division": "",
            # T-1808: the household the placement pass seated here keeps the house.
            "relation": ("keeps this house" if seat.get("relationship") == "keeper"
                         else "lodged here"),
            "why": (seat.get("basis") or {}).get("note", ""),
            "sources": [],
            "basis": ("SEATED HERE, NOT RECORDED HERE. This person is one the residents "
                      "layer already holds and no source says where they slept; the bed "
                      "is the invention and the person is not. Their own card carries "
                      "their evidence and is not touched by the seat."),
            "persons": [{
                "name": seat["name"],
                "relationship": seat.get("relationship", ""),
                "grade": grades[seat["file"]].get(seat["person"], "reconstructed"),
                "occupation": trade(seat.get("trade", "")),
                "note": "",
            }],
            "research_note": "",
        })


def overlay_housing(out: dict[str, list[dict]]) -> None:
    """Put T-1971's housing deal on the building card of the roof it names.

    THE PRESENT WITH NO ROOF. 1,003 households the residents layer holds present on
    1 July 1835 (and, since T-1972, the households T-1386's rulings put in the town as far
    as the census's people per dwelling allows) reached no roof through their own card, and their cards cannot be given
    one: every folder is re-derived whole and two stages refuse a roof outright. So
    `tools/house_the_present_1835.py` writes the seat beside the card, exactly as the
    lodgers' seats travel, and this carries it to the one surface where a visitor meets
    a resident. `housing=False` on `compile_residents` is how that tool reads the town
    without reading its own deal back.

    The block says which half is invented: the people are the layer's, with their own
    grades and their own evidence on their cards; the roof over them is the deal's
    (docs/LIBERTIES.md L354), and any other roof the deal admits would have done.
    """
    path = DATA / "reconstruction" / "1835_housing_seats.json"
    if not path.exists():
        return
    for seat in load(path).get("seats", []):
        card_path = DATA / "residents" / seat["file"]
        if not card_path.exists():
            continue
        hh = load(card_path)
        out.setdefault(seat["place"], []).append({
            "household": hh["id"],
            "name": hh["name"],
            "division": hh.get("division", ""),
            "relation": seat["relation"],
            "why": seat["words"],
            "sources": [],
            # T-4165 (A2): the visitor's words. The rule and the deal are in docs/LIBERTIES.md
            # L354; the card names the liberty and says plainly which half is ours.
            "basis": ("Placed under this roof by us (liberty L354). This household was in the "
                      "town on 1 July 1835, but no record says where it lived, so it is shown "
                      "here. The people come from the records; the roof is our choice."
                      if seat.get("presence") != "ruled_in" else
                      "Placed under this roof by us (liberty L354). The records of this "
                      "household stop a little before 1 July 1835 and nothing puts it anywhere "
                      "else, so it is counted as still in town; no record says where it lived. "
                      "The people come from the records; the roof is our choice."),
            "persons": [{
                "name": person.get("name", ""),
                "relationship": person.get("relationship", ""),
                "grade": person.get("grade", "reconstructed"),
                "occupation": ((person.get("occupation") or {}).get("value", "")
                               if isinstance(person.get("occupation"), dict) else ""),
                "note": person.get("note", ""),
            } for person in hh.get("persons", [])],
            "research_note": hh.get("research_note", ""),
        })
    # T-2244: a store whose keeper slept on another roof stood with nobody living over it,
    # and the keeper is listed on it as having worked there. Only the keeper is listed: the
    # household is on the card of the roof it slept under.
    kept = ((load(path).get("the_keepers") or {}).get("kept_from_elsewhere") or {})
    for row in kept.get("stores", []):
        card_path = DATA / "residents" / row["file"]
        if not row.get("listed_on_the_store_card") or not card_path.exists():
            continue
        hh = load(card_path)
        out.setdefault(row["structure_id"], []).append({
            "household": hh["id"],
            "name": hh["name"],
            "division": hh.get("division", ""),
            "relation": row["relation"],
            "why": row["words"],
            "sources": [],
            "basis": ("KEPT HERE, AND HOUSED ELSEWHERE (T-2244). The business register stands "
                      "this house of trade on this store, and the town already places its "
                      "keeper's household on another roof, so the keeper is listed here as "
                      "having worked here and nobody is seated over the store. Neither roof is "
                      "recorded for this person in 1835 (L354); the keeper is not invented."),
            "persons": [{
                "name": person.get("name", ""),
                "relationship": person.get("relationship", ""),
                "grade": person.get("grade", "reconstructed"),
                "occupation": ((person.get("occupation") or {}).get("value", "")
                               if isinstance(person.get("occupation"), dict) else ""),
                "note": person.get("note", ""),
            } for person in hh.get("persons", []) if person.get("id") == row["person_id"]],
            "research_note": hh.get("research_note", ""),
        })


def overlay_trade_roofs(out: dict[str, list[dict]]) -> None:
    """Put T-1989's trade-roof deal on the card of the shop, store or warehouse it names.

    The keepers the employment ledger owes a house of their own slept somewhere (the
    housing deal saw to that) and worked nowhere, while trade roofs of their own trade
    stood empty. `tools/seat_trade_roofs_1835.py` writes the meeting beside the card, as
    the housing deal does, and this carries it to the roof. Only the keeper is listed:
    the rest of the household sleeps where the card or the housing deal puts it. It sits
    under `housing=True` so neither deal reads the other's seats back as its own input.
    """
    path = DATA / "reconstruction" / "1835_trade_roof_seats.json"
    if not path.exists():
        return
    for seat in load(path).get("seats", []):
        card_path = DATA / "residents" / seat["file"]
        if not card_path.exists():
            continue
        hh = load(card_path)
        out.setdefault(seat["structure_id"], []).append({
            "household": hh["id"],
            "name": hh["name"],
            "division": hh.get("division", ""),
            "relation": seat["relation"],
            "why": seat["words"],
            "sources": [],
            "basis": ("KEPT HERE BY THE DEAL, NOT RECORDED HERE (L361). This keeper's trade "
                      "is one the premises ruling gives a house of its own, and no source says "
                      "where it stood; this is the nearest empty roof of that trade in their "
                      "division. The roof is the invention and the keeper is not."),
            "persons": [{
                "name": person.get("name", ""),
                "relationship": person.get("relationship", ""),
                "grade": person.get("grade", "reconstructed"),
                "occupation": ((person.get("occupation") or {}).get("value", "")
                               if isinstance(person.get("occupation"), dict) else ""),
                "note": person.get("note", ""),
            } for person in hh.get("persons", []) if person.get("id") == seat["person_id"]],
            "research_note": hh.get("research_note", ""),
        })


def compile_versions(scene_id: str, target: dt.date, outdir: Path, build_sidecar,
                     resolved: dict[str, dict]) -> int:
    """STRUCTURE VERSIONS, compiled beside the scene and fetched only on request (T-1727).

    `data/structures/versions/<id>/<label>.json` is a whole alternate record of one
    structure (see generators/common/versions.py). Each version the scene resolves is
    compiled by the SAME builder as the canonical record, into
    `sidecars/<scene>/versions/<id>/<label>.json`, and listed in
    `sidecars/<scene>/versions/index.json`.

    That index is deliberately NOT the scene index. `index.json` is what every visitor
    downloads at boot; the versions index is fetched by `scene-loader.js` only when the
    address carries `?structure=<id>&version=<label>`, so the boot payload does not grow
    with every alternate the owner commits. It is always written, empty or not, so the
    loader reads one shape and never a 404.

    A version is listed only where its canonical structure is also in the scene: the
    switch SWAPS a building, it never adds one the default town does not have.
    """
    if str(ROOT / "generators") not in sys.path:
        sys.path.insert(0, str(ROOT / "generators"))
    vdir = outdir / "versions"
    if not CHECK:
        vdir.mkdir(parents=True, exist_ok=True)
    listed: dict[str, list[dict]] = {}
    written: set[Path] = set()
    for v in V.load_versions(ROOT):
        sid, label, st = v["id"], v["label"], v["record"]
        if sid not in resolved or st.get("id") != sid or V.label_problem(label):
            continue      # tools/validate.py names each of these; nothing to swap here
        phase = resolve_phase(st, target)
        if phase is None:
            continue
        sidecar = build_sidecar(st, phase)
        sidecar["asset"] = (None if phase.get("drawn_by")
                            else f"gltf/{V.asset_key(sid, label, phase['id'])}")
        if sidecar["asset"]:
            lods = V.lod_asset_keys(V.asset_key(sid, label, phase['id']))
            if lods:
                sidecar["asset_lods"] = {level: f"gltf/{key}" for level, key in lods.items()}
        block = st.get("version") or {}
        sidecar["version"] = {
            "label": label,
            "summary": block.get("summary", ""),
            "test_fixture": bool(block.get("test_fixture", False)),
            "default_sidecar": f"sidecars/{scene_id}/{sid}.json",
        }
        path = vdir / sid / f"{label}.json"
        if not CHECK:
            path.parent.mkdir(parents=True, exist_ok=True)
        emit(path, sidecar)
        written.add(path)
        listed.setdefault(sid, []).append({
            "label": label,
            "summary": sidecar["version"]["summary"],
            "test_fixture": sidecar["version"]["test_fixture"],
            "phase": phase["id"],
            "sidecar": f"sidecars/{scene_id}/versions/{sid}/{label}.json",
            "asset": sidecar["asset"],
        })
    index_path = vdir / "index.json"
    emit(index_path, {
        "scene": scene_id,
        "standard": "T-1727. The committed alternates of single structures, selected by "
                    "?structure=<id>&version=<label>. Fetched by the renderer only when "
                    "the address asks for a version — never at boot — and each row swaps "
                    "exactly one building of this scene for its alternate record and mesh. "
                    "version=default names the canonical record.",
        "structures": {sid: rows for sid, rows in sorted(listed.items())},
    })
    written.add(index_path)
    # The same sweep as the scene's own: a version withdrawn from data/ must not go on
    # being served from its last compile.
    for stale in sorted(vdir.rglob("*.json")) if vdir.is_dir() else []:
        if stale in written:
            continue
        if CHECK:
            DRIFT.append(f"{stale.relative_to(ROOT)} is a version sidecar the dataset no "
                         f"longer carries")
        else:
            stale.unlink()
    return sum(len(rows) for rows in listed.values())


def compile_scene(scene_id: str, sources: dict, exclusions: dict) -> int:
    scene = load(DATA / "scenes" / f"{scene_id}.json")
    target = dt.date.fromisoformat(scene["target_date"])
    datum = load(DATA / "datum.json")
    records = [load(p) for p in sorted((DATA / "structures").glob("*.json"))]
    errors = selection_errors(scene, (st["id"] for st in records))
    if errors:
        raise ValueError(f"scene {scene_id}: " + "; ".join(errors))
    chosen_versions = {}
    version_labels = scene.get("structure_versions", {})
    if not isinstance(version_labels, dict):
        raise ValueError(f"scene {scene_id}: structure_versions must map structure IDs to version labels")
    if version_labels:
        available = {(item["id"], item["label"]): item["record"] for item in V.load_versions(ROOT)}
        for sid, label in version_labels.items():
            if sid not in scene.get("structure_ids", []):
                raise ValueError(f"scene {scene_id}: version selected for a structure outside structure_ids: {sid}")
            if not isinstance(label, str) or V.label_problem(label):
                raise ValueError(f"scene {scene_id}: invalid version label for '{sid}': {label!r}")
            record = available.get((sid, label))
            if (record is None or record.get("id") != sid or record.get("version", {}).get("label") != label
                    or record["version"].get("test_fixture")):
                raise ValueError(f"scene {scene_id}: version '{label}' of '{sid}' does not resolve to a build")
            phase = resolve_phase(record, target)
            if phase is None or phase.get("drawn_by"):
                raise ValueError(f"scene {scene_id}: version '{label}' of '{sid}' has no asset phase on {target}")
            chosen_versions[sid] = (record, phase, label)
    outdir = DATA / "sidecars" / scene_id
    outdir.mkdir(parents=True, exist_ok=True)

    written, skipped, scoped_out = 0, [], []
    index = []
    residents = compile_residents()
    trade_roofs_path = DATA / "reconstruction" / "1835_trade_roof_seats.json"
    trade_roofs_unseatable = ({u["structure_id"]: u for u in
                               load(trade_roofs_path).get("unseatable", [])}
                              if trade_roofs_path.exists() else {})
    lodging = compile_lodging()
    # id -> the phase that resolves into this scene, for the watch list below
    resolved: dict[str, dict] = {}
    # id -> name, so a `part_of` row can print the principal's name (T-1980)
    structure_names = {p.stem: load(p).get("name", p.stem)
                       for p in (DATA / "structures").glob("*.json")}

    # ONE SIDECAR BUILDER, TWO CALLERS (T-1727). The canonical records below and the
    # structure VERSIONS after them (data/structures/versions/<id>/<label>.json) are
    # compiled by this one function, so an alternate build's card can never be a
    # thinner or differently-shaped account of its evidence than the default's.
    def build_sidecar(st: dict, phase: dict) -> dict:
        # gather every source cited anywhere in this phase, so the popup can show
        # the evidence without the renderer walking the dataset
        cited: set[str] = set()

        def collect(node):
            if isinstance(node, dict):
                for s in node.get("sources", []) or []:
                    cited.add(s)
                for v in node.values():
                    collect(v)
            elif isinstance(node, list):
                for v in node:
                    collect(v)

        collect(phase)
        for key in ("function", "occupants", "present_status", "built", "lot_address", "land_owner",
                    "part_of", "stated_use"):
            collect(st.get(key, {}))
        if st.get("reconstruction", {}).get("source_id"):
            cited.add(st["reconstruction"]["source_id"])
        for household in residents.get(st["id"], []):
            cited.update(household["sources"])

        # `geometry` travels with the attribute because it qualifies the chip next
        # to it: a documented value the mesh does not contain is a true statement
        # about the evidence and a false one about the view, and the popup has to
        # be able to say which it is showing.
        # Runtime flag values have a real declared reader; do not compile a
        # silently unbuilt anchor or a false card geometry omission marker.
        attributes = compiled_form_attributes(phase.get("form") or {}, ROOT)
        # T-3037: `built` is the structure's build date as its sources give it, which the
        # card prints; the phase's range below is not one (see `from_is`).
        for key in ("function", "occupants", "present_status", "built"):
            if key in st:
                attributes[key] = {k: v for k, v in st[key].items() if k in
                                   ("value", "confidence", "sources", "note", "geometry")}
        # T-0423. A LOT-AND-BLOCK ADDRESS IS AN ATTRIBUTE OF THE BUILDING, and it travels
        # as one so that the card renders it with the same chip, sources and reasoning as
        # everything else it says. The row's `value` is the title the address gives the
        # house — `display-name.js` reads it from here rather than from a second copy —
        # and its grade is the bottom tier, because the words are read and the lot lines
        # they land on are not. The record's own `lot_address` block keeps the block and
        # lot numbers; the card wants the sentence, not the arithmetic.
        if "lot_address" in st:
            attributes["lot_address"] = {
                "value": st["lot_address"]["title"],
                "confidence": st["lot_address"]["confidence"],
                "sources": st["lot_address"]["sources"],
                "note": st["lot_address"]["note"],
            }

        # T-1478. AND WHICH LOT IT TURNED OUT TO STAND ON, which is the row above's
        # opposite number: `lot_address` is a lot a SOURCE printed, this is a lot the
        # grid drew afterwards and found a committed footprint already on. It travels as
        # an attribute for the same reason — a visitor asking "where is this, exactly?"
        # is asking one question and should not have to know which of the two answers the
        # building happens to have. `sources` is EMPTY and that is the honest value: no
        # source names this lot, which is what the row's own note says at length and what
        # its grade (the weaker of the lot lines and the numeral) already prices in.
        if "stands_on_lot" in st:
            seat = st["stands_on_lot"]
            where = ("lot %d" % seat["lot_number"]) if seat["lot_number"] is not None \
                else "an unnumbered lot"
            attributes["stands_on_lot"] = {
                "value": "%s, %s" % (where, seat["grid"].replace("_", " ")),
                "confidence": seat["confidence"],
                "sources": [],
                "note": seat["note"],
            }

        # T-0609. WHO ENTERED THE GROUND UNDER THE ROOF is an attribute of the building
        # for the same reason the address is: it is a claim with a source, a grade and a
        # reason, and the card already renders those. The register is a register of
        # TRANSACTIONS, so the row's own words are what travel — the block's `note`
        # carries what it does not claim, which is the part a visitor most needs.
        if "land_owner" in st:
            attributes["land_owner"] = {
                "value": st["land_owner"]["value"],
                "confidence": st["land_owner"]["confidence"],
                "sources": st["land_owner"]["sources"],
                "note": st["land_owner"]["note"],
            }

        # T-1980. THE BUILDING THIS ONE IS PART OF — the fort's barn, the tannery's
        # bark shed. The record names the principal by id; the card wants its name,
        # so the row's `value` is the principal's own `name` (the id where a record
        # is missing, which the completion audit refuses anyway). The keepers are
        # the principal's and stay on the principal's card.
        if "part_of" in st:
            principal = st["part_of"]["value"]
            attributes["part_of"] = {
                "value": structure_names.get(principal, principal),
                "confidence": st["part_of"]["confidence"],
                "sources": st["part_of"].get("sources", []),
                "note": st["part_of"]["note"],
            }

        # T-1985. WHY NOBODY IS SEATED HERE, where the record says so — a freight shed
        # whose keeper no source names, a house whose named occupant's card refuses the
        # seat. The value travels as the reason's id and the card words it; the note is
        # the argument, and it is the part a visitor asking "who lived here?" needs.
        if "stated_use" in st:
            attributes["stated_use"] = {
                "value": st["stated_use"]["value"],
                "confidence": st["stated_use"]["confidence"],
                "sources": st["stated_use"].get("sources", []),
                "note": st["stated_use"]["note"],
            }
        # T-1989. An anonymous trade roof cannot carry the statement on its record (the
        # generator owns it), so the trade-roof deal states it and this carries it.
        elif st["id"] in trade_roofs_unseatable:
            u = trade_roofs_unseatable[st["id"]]
            attributes["stated_use"] = {
                "value": u["value"],
                "confidence": "reconstructed",
                "sources": ["owner_chicago_1835_reconstruction_spec_2026"],
                "note": u["note"],
            }

        # THE PHASE'S CLAIM ABOUT ITSELF. Every `form` attribute has carried its
        # note to the card since the card was written; the two phase-level blocks
        # a visitor is most likely to ask about — was it here, and how do you know
        # where — carried only a confidence chip, and `documented_range` did not
        # reach the sidecar at all. The popup has read `documented_range` since it
        # was written and this compiler never wrote it, so the line has never once
        # rendered: the question the whole scene rests on was answered nowhere in
        # the walkthrough while being argued at length in the record.
        #
        # Note the shape is the SAME as an attribute's — value/confidence/sources/
        # note — because the card renders these rows with the attribute renderer.
        # Two renderers describing the same kind of claim differently is the drift
        # this project keeps closing.
        rng = phase.get("documented_range", {})
        pos = phase.get("position", {})
        provisional = pos.get("utm_e") is None
        if provisional:
            local_e = local_n = 0.0
        else:
            local_e = round(pos["utm_e"] - datum["origin_utm_e"], 3)
            local_n = round(pos["utm_n"] - datum["origin_utm_n"], 3)

        sidecar = {
            "id": st["id"],
            "phase": phase["id"],
            "name": st["name"],
            "aka": st.get("aka", []),
            "archetype": st["archetype"],
            # A phase whose geometry moved to another layer has no GLB, and the
            # sidecar says so in the field the loader reads rather than by
            # naming a file that is not there. `drawn_by` travels with it so the
            # renderer can say WHAT draws it instead — a null asset alone would
            # be indistinguishable from a bake that failed to land. The estray
            # pen is the first: a pound is a fence, and the roof it wore until
            # 2026-08-18 existed only because `outbuilding` cannot build a
            # roofless structure (docs/LIBERTIES.md L60, T-0051).
            "asset": None if phase.get("drawn_by")
                     else f"gltf/{st['id']}__{phase['id']}.glb",
            "scene": scene_id,
            "target_date": scene["target_date"],
            # THE STRUCTURE'S OWN GRADE (T-2686, AGENTS.md rule 12): attested when a
            # reasonable picture of it exists, inferred when maps or text record it and
            # nothing shows it, reconstructed when our model of the town placed it. One
            # word for the building, beside the per-attribute grades below, which it
            # neither replaces nor overrides. tools/grade_structures.py is the rule.
            "grade": structure_grader()[0](scene_id, st["id"], rng.get("confidence", "reconstructed")),
            # Was it here at all? The scene date falls inside this span by
            # construction — resolve_phase would not have returned the phase
            # otherwise — so what the card has to show is not the fact but the
            # STRENGTH of it, and the reasoning behind the end of the range, which
            # for a building nobody followed past 1834 is the weakest claim on it.
            "documented_range": {
                "from": rng.get("from", ""),
                "to": rng.get("to", ""),
                "confidence": rng.get("confidence", "reconstructed"),
                "sources": rng.get("sources", []),
                "note": rng.get("note", ""),
                # T-3037. What each end IS — a dated beginning or end, a first or last
                # sighting — carried only where the record says, so a card never prints a
                # bound the record chose (the scene's own year, most often) as a date.
                **{k: rng[k] for k in ("from_is", "to_is") if k in rng},
                # T-3527: a structure drawn only while its range holds (the 1812 gathering's
                # camps, 12-16 August): the renderer hides it on any other day the Season or
                # a jaunt sets (buildings.js setDate). Without the flag a range is a claim on
                # a card and nothing hides.
                **({"drawn_only_within": True} if rng.get("drawn_only_within") is True else {}),
            },
            # What this phase IS, in the record's own words. Written for a reader
            # and read by nobody: it is where a record says that a building holding
            # the post office for three years is not the post office on the scene
            # date, which no chip can express.
            "change_note": phase.get("change_note", ""),
            # The Overview's opening where the change_note cannot be it (too long, or about
            # nothing but the phase's fabric). `build_note`, the builders' log, is never carried.
            **({"history": phase["history"]} if phase.get("history") else {}),
            "placement": {
                "local_e": local_e,
                "local_n": local_n,
                "rotation_deg": pos.get("rotation_deg", 0.0),
                "position_confidence": pos.get("confidence", "reconstructed"),
                "position_sources": pos.get("sources", []),
                "position_note": pos.get("note", ""),
                "symbolic_location": pos.get("symbolic_location", ""),
                "uncertainty_m": 20,
                "placement_provisional": provisional,
                # `terrain` for a building, `water` for a bridge. The renderer must
                # not sample the heightfield for the second kind: mid-channel the
                # ground surface is the river bed, and a bridge placed on it sinks.
                "vertical_anchor": vertical_anchor(st["archetype"]),
                # T-0001. How high above that anchor a visitor may STAND — a
                # bridge deck, and nothing else in this dataset has one. `null`
                # for a building, whose walkable surface is the ground the walker
                # is already standing on.
                "walk_surface_m": walk_surface_m(st, phase),
                **({"walk_surface_profile": profile}
                   if (profile := walk_surface_profile(st, phase)) is not None else {}),
                # T-3492: a sill carried clear of sloping ground, and the doors to step up to.
                **({"underpinning": under}
                   if (under := underpinning(st, phase)) is not None else {}),
            },
            # Carry the footprint's own confidence, not just its geometry — a bare
            # polygon loses precisely the thing the confidence view exists to show.
            #
            # And carry its ARGUMENT, which this compiler dropped on the floor from
            # the day it was written. The footprint note is the longest and most
            # load-bearing uncertainty statement on most of these records — six of
            # the eight say PLACEHOLDER in their first line — and it reached no
            # visitor, while a roof pitch carried its chip, its sources and its
            # reasoning. Worse, the tint stopped carrying it deliberately: when an
            # unknown SIZE was found dithering whole buildings into ghost massing,
            # the massing rule was narrowed to the attributes that say what a
            # building WAS, on the stated understanding that dimensional
            # uncertainty is carried in the sidecar "where the popup shows it".
            # The sidecar carried it. The popup was never given it. Same shape as
            # `documented_range` and `research_note` before it.
            "footprint": {
                "polygon": phase.get("footprint", {}).get("polygon", []),
                "confidence": phase.get("footprint", {}).get("confidence", "reconstructed"),
                "sources": phase.get("footprint", {}).get("sources", []),
                "note": phase.get("footprint", {}).get("note", ""),
                **({"additional_polygons": occupied}
                   if (occupied := additional_parts(st, phase)) else {}),
                # T-2943: openings a visitor may walk through (walker.js), only where one exists.
                **({"passages": passages} if (passages := walk_passages(st, phase)) else {}),
            },
            "attributes": attributes,
            # Who was here. Empty on most buildings and never absent, so the card
            # reads one shape everywhere and the sidecar contract can see the field.
            "residents": residents.get(st["id"], []),
            "citations": cite(cited, sources),
            "research_note": st.get("research_note", ""),
            # A reconstruction block used to mean one dossier, because there was
            # only one kind of it. Since K21 the inferred-household layer's 31
            # buildings carry one too, and the layer they belong to is written up
            # in its own dossier — sending them to the anonymous-infill programme's
            # write-up would put a visitor in front of a document about aggregate
            # count-units when the building they clicked exists for a particular
            # argued household. Keyed on the status rather than on the block's mere
            # presence, so a third status cannot inherit the wrong dossier by
            # default; anything with no block keeps its per-record path — and
            # the path is resolved against the repository, so a card never
            # offers a dossier nobody wrote (see research_doc() above).
            "research_doc": research_doc(st),
            "review_required": st.get("review_required", False),
        }
        # Written ONLY on the phases that have it, unlike `residents`, which is
        # written empty everywhere so the card reads one shape. The difference is
        # that this one is a rare exception rather than a per-record field: 330
        # sidecars carrying `drawn_by: null` would be 330 files of diff saying
        # nothing, in a mirror that is published byte-for-byte.
        # AGENTS.md's standing constraint is the one rule this project puts above the
        # work, and until T-0268 it reached a browser once, as a console line about the
        # scene. The boolean above lets the card SAY a building is held; this says what
        # it is held for, in the record's own words rather than a paraphrase — the same
        # sentence `measure_review_constraint.py` assertion 6 judges, read by the module
        # they share, and re-derived against these bytes by assertion 7. Written only on
        # the records that carry the flag, like `drawn_by` below: nine files rather than
        # 330 saying nothing in a mirror that is published byte-for-byte.
        # T-2825. What the card, the target tag and Go to call a named building, where its
        # name carries the production step it was modelled in ("…, K01 frontage assembly",
        # "(district draft; refined by T-1908)", "map-led"): the name with that taken off,
        # by readable_text.plain_name, every word left the record's own. Written only where
        # it differs, like `drawn_by`; `name` stays what the generators and the GLB read.
        called = readable_text.plain_name(sidecar.get("name") or "")
        if called and called != sidecar.get("name"):
            sidecar["called"] = called
        if sidecar["review_required"]:
            reason = record_reason(st)
            if reason:
                sidecar["review_reason"] = reason
        if phase.get("drawn_by"):
            sidecar["drawn_by"] = phase["drawn_by"]["layer"]
        if st.get("reconstruction"):
            sidecar["reconstruction"] = st["reconstruction"]
            # THE LAY AND THE WEAR (T-1962), read off the material sheet's own rule
            # (FIN-W/FIN-L) so the renderer's silvering takes the household's age,
            # not the programme's date. Only where the fabric rule dealt a class.
            tone = fabric_tone(st["reconstruction"])
            if tone:
                sidecar["fabric_tone"] = tone
        # HOW MANY SLEPT HERE (T-1370). Written only on the fifteen lodging
        # places the model gives beds to, like `reconstruction` above and unlike
        # `residents`: 330 sidecars carrying `lodging: null` would be 330 files of
        # diff saying nothing, in a mirror published byte-for-byte.
        if st["id"] in lodging:
            sidecar["lodging"] = lodging[st["id"]]
        return sidecar

    for st in records:
        if not structure_is_selected(scene, st["id"]):
            scoped_out.append(st["id"])
            continue
        phase = resolve_phase(st, target)
        if phase is None:
            if "structure_ids" in scene:
                raise ValueError(f"scene {scene_id}: selected structure '{st['id']}' has no "
                                 f"phase covering {target}")
            skipped.append(st["id"])
            continue
        if st["id"] in chosen_versions:
            chosen_record, chosen_phase, label = chosen_versions[st["id"]]
            sidecar = build_sidecar(chosen_record, chosen_phase)
            asset = V.asset_key(st["id"], label, chosen_phase["id"])
            sidecar["asset"] = f"gltf/{asset}"
            if lods := V.lod_asset_keys(asset):
                sidecar["asset_lods"] = {level: f"gltf/{key}" for level, key in lods.items()}
        else:
            sidecar = build_sidecar(st, phase)
            if st["id"] == "glessner_house" and phase.get("form", {}).get("detail_profile", {}).get("value") == "glessner_v4":
                sidecar["asset_lods"] = {"light": "gltf/glessner_house__as_built_1887.light.glb"}
            elif sidecar.get("asset") and (ROOT / "assets" / sidecar["asset"].replace(".glb", ".light.glb")).is_file():
                # T-4009: the phone twin its generator writes beside the master (the 1871
                # landmarks): the same record and phase, lighter, loaded only at Light.
                sidecar["asset_lods"] = {"light": sidecar["asset"].replace(".glb", ".light.glb")}
        emit(outdir / f"{st['id']}.json", sidecar)
        resolved[st["id"]] = phase
        index.append({"id": st["id"], "name": st["name"],
                      "sidecar": f"sidecars/{scene_id}/{st['id']}.json",
                      "asset": sidecar["asset"]})
        written += 1

    street_standard, streets = compile_streets(scene_id, scene["target_date"], sources)
    emit(outdir / "index.json", {
        "scene": scene_id,
        "target_date": scene["target_date"],
        "intersections": on_the_ground(compile_intersections(datum), scene),
        "street_standard": street_standard,
        "streets": streets,
        "structures": index,
        **period_models(scene, records, sources, resolve_phase, build_sidecar, ROOT),
        "excluded_by_date": skipped,
        **({"excluded_by_scope": scoped_out} if "structure_ids" in scene else {}),
    })

    versions_written = compile_versions(scene_id, target, outdir, build_sidecar, resolved)

    left_out = compile_exclusions(scene_id, scene, target, sources, exclusions, outdir,
                                  in_scene=resolved)
    ground = compile_ground(scene_id, scene, sources, outdir)
    layers = scene.get("layers", [])
    # Preserve the published joins for existing scenes. The three fair scenes
    # only carry a layer's evidence when the scene actually draws that layer.
    fair_scene = scene_id == "1933" or scene_id == "1893" or scene_id.startswith("1893_")
    draw_fauna = not fair_scene or "fauna" in layers
    draw_flora = not fair_scene or "flora" in layers
    fauna_cites = compile_fauna_sources(scene_id, sources, outdir, enabled=draw_fauna)
    flora_cites = compile_flora_sources(scene_id, sources, outdir, enabled=draw_flora)
    flora_clamped = compile_flora_clamp(scene_id, outdir, enabled=draw_flora)
    resident_cites = compile_residents_sources(scene_id, sources, outdir,
                                              include_legacy=not fair_scene or "residents" in layers)
    # T-1739. The directory is the 1835 town's — every row is a household of 1 July
    # 1835 — so only a scene that lists `residents` gets one; the renderer asks for
    # none otherwise. Without this the 1904 scene carried 3,308 people of 1835.
    # T-2702. …and a later scene that holds household records of its own gets ITS
    # directory, from its own records (data/residents_<scene>/), whether or not it lists
    # the layer: the layer is the drawer's 1835 People, City, Population and Order book.
    people = (compile_people(scene_id, outdir)
              if "residents" in layers or has_own_people(scene_id) else 0)

    # A SIDECAR WHOSE STRUCTURE HAS GONE IS NOT INERT, which is why this sweeps
    # rather than leaves them. The compiler only ever wrote sidecars, so a record
    # deleted between two compiles left its sidecar behind — and the derived layers
    # read `data/sidecars/`, not `data/structures/`, so the town went on fencing and
    # planting the yard of a house that no longer existed while every gate stayed
    # green: the layer re-derived exactly, from an input nobody had noticed was a
    # ghost. Found 2026-08-22 in T-0105's own merge, which left three of them.
    keep = {entry["id"] for entry in index} | set(skipped) | {
        "index", "exclusions", "terrain", "fauna_sources", "flora_sources",
        "flora_clamp", "residents_sources"} | ({"people"} if people else set())
    if scene_id == "1871" and people:
        keep.add("business_people")
    for stale in sorted(outdir.glob("*.json")):
        if stale.stem in keep:
            continue
        if CHECK:
            DRIFT.append(f"{stale.relative_to(ROOT)} is a sidecar for a structure the "
                         f"dataset no longer carries")
        else:
            stale.unlink()

    print(f"scene {scene_id}: {written} sidecar(s), {left_out} researched exclusion(s), "
          f"{ground} ground claim(s), {fauna_cites} fauna source(s), "
          f"{flora_cites} flora source(s), {flora_clamped} clamped plant layer(s), "
          f"{resident_cites} resident source(s), {people} people in the directory, "
          f"{versions_written} structure version(s)"
          + (f", {len(skipped)} excluded by date ({', '.join(skipped)})" if skipped else ""))
    return written


def main() -> int:
    global CHECK
    ap = argparse.ArgumentParser()
    ap.add_argument("--scene")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--check", action="store_true",
                    help="re-derive and fail on drift; write nothing")
    args = ap.parse_args()
    CHECK = args.check

    sources = {}
    for p in sorted((DATA / "sources").glob("*.json")):
        s = load(p)
        sources[s["id"]] = s
    exclusions = load(DATA / "exclusions.json")

    scenes = ([p.stem for p in sorted((DATA / "scenes").glob("*.json"))]
              if args.all or not args.scene else [args.scene])
    for scene_id in scenes:
        compile_scene(scene_id, sources, exclusions)
    if CHECK:
        for d in DRIFT:
            print(f"   DRIFT: {d}")
        if DRIFT:
            print(f"{len(DRIFT)} derived file(s) disagree with the dataset — "
                  f"run: python3 tools/compile_scene.py --all")
            return 1
        print("OK: every committed sidecar is what the dataset compiles to")
    # A scene can deliberately consist of terrain and generic context before any
    # named structure is admitted. Zero named sidecars is not a failed compile.
    return 0 if scenes else 1


if __name__ == "__main__":
    sys.exit(main())
