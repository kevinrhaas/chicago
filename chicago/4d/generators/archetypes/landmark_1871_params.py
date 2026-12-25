"""landmark_1871_params — the 1871 fire landmarks' masonry compositions (T-3688).

A landmark of the pre-fire city (the Court House, the great hotels, the Chamber of
Commerce, Crosby's Opera House, the State Street stores) is not a row house: it is a
composition of rectangular masses, each with its own storeys, its own bay rhythm on each
face, its own cornice and roof, and towers, pediments and porches set on them. The record
carries that composition as one form attribute, `composition`, read off the building's
pictures and texts (each element says which in the record's note), and the generator
(`generators/archetypes/landmark_1871.py`) lays it in the 1904 kits' materials: the K02
stone library's Lemont limestone and dressed trim, the K03 brick panels, the K04 slates
and tin, K06-style sash and glass.

The frame: the footprint polygon's own origin, x (u) east, y (v) north, z up, metres; the
record's `rotation_deg` turns the whole onto the 1870 grid. Every block is an axis-aligned
box in that frame. A face is named by the way it looks: S faces -y, N +y, E +x, W -x; a
distance `s` along a face runs left to right as a visitor standing in front of it sees it.

This module only resolves and refuses; it makes no geometry.
"""

from __future__ import annotations

import copy
from dataclasses import dataclass, field

CONFIDENCE_VALUE = {"attested": 0.0, "inferred": 0.5, "reconstructed": 1.0}

#: The form attributes that reach the mesh. A record's other attributes (its stone named in
#: words, its storey count, its height in feet) are the evidence the composition was read
#: against and are stated, not built twice.
CONSUMED = {"composition"}

#: the fabrics a composition may name, each the 1904 kit's own (see landmark_1871.MATERIALS)
WALLS = ("marble", "lockport_marble", "limestone", "brick_red", "brick_cream", "iron_stone",
         "lockport_weathered", "limestone_pale", "clapboard", "clapboard_bare", "boards", "sod", "sand",
         "limestone_rubble", "wrought_iron",
         # T-4628: the frame city's unpainted wood, photographed (landmark_1871.MATERIALS)
         "siding_weathered", "siding_whitewash", "boards_weathered")
ROOFS = ("slate", "tin", "tin_dark", "shingle", "stone_trim", "sod", "sand", "rubble_stone", "wrought_iron",
         "shingle_wood")
LEAVES = ("panel", "batten")   # T-4628: a door that is carpentry (landmark_1871._board_door)
OPENINGS = ("flat", "segment", "round", "pair_round", "store", "door_round", "door_flat",
            "oculus", "blank", "pointed", "door_pointed",
            # T-3944: an archway left open (a train shed's track arches): its reveal only
            "open_round", "open_segment", "open_flat")
HOODS = ("none", "cornice", "arch", "pediment", "segment", "crown")
CAPS = ("dome", "bell", "pyramid", "flat", "lantern_dome")
FACES = ("S", "N", "E", "W")
MARKER_KINDS = ("tablet", "obelisk", "box_tomb", "table_tomb", "cross")   # T-4147; T-4194 the cross
CROSS_STYLES = ("wood", "stone", "monument")   # T-4194
CROSS_PAINTS = ("black", "white", "blue", "red", "bare")
CROSS_ENDS = ("plain", "pointed")
MARKER_TOPS = ("round", "segmental", "shouldered", "pointed", "flat")


class ParamError(ValueError):
    """A composition the landmark generator cannot build."""


@dataclass
class LandmarkParams:
    composition: dict
    footprint: list
    seed: int = 0
    confidence: dict = field(default_factory=dict)

    def conf(self, attr: str, default: str = "reconstructed") -> float:
        return CONFIDENCE_VALUE[self.confidence.get(attr, default)]

    def validate(self) -> None:
        c = self.composition
        blocks = c.get("blocks") or []
        if not blocks:
            raise ParamError("a landmark needs at least one block")
        if c.get("finish", "photo") not in ("photo", "plain_trim"):
            raise ParamError("finish, where given, is 'photo' (T-4168: the CC0 photographed walling and slate) "
                             "or 'plain_trim' (T-4629: dressed stone drawn as one flat colour)")
        for i, b in enumerate(blocks):
            where = f"blocks[{i}] ({b.get('name', '?')})"
            x0, y0, x1, y1 = b["box"]
            if not (x1 - x0 > 0.199 and y1 - y0 > 0.199):
                raise ParamError(f"{where}: box must be at least 0.2 m each way (a pavilion breaks forward that little)")
            if not (x1 - x0 < 120 and y1 - y0 < 120):
                raise ParamError(f"{where}: box over 120 m — no 1871 building was that long")
            st = b.get("storeys") or []
            if not st or any(not (0.15 <= h <= 15.0) for h in st):
                raise ParamError(f"{where}: storey heights must each be 0.15-15 m (a grave's mound or a "
                                 f"frame cottage's floor raised on posts is a storey; a hall storey, like "
                                 f"the Chamber of Commerce's exchange room, is one)")
            if b.get("wall", "limestone") not in WALLS:
                raise ParamError(f"{where}: wall {b.get('wall')!r} is not one of {WALLS}")
            mk = b.get("marker")
            if mk is not None:   # T-4147: a grave marker (landmark_1871.marker)
                if mk.get("kind") not in MARKER_KINDS:
                    raise ParamError(f"{where}: marker kind {mk.get('kind')!r} is not one of {MARKER_KINDS}")
                if mk.get("top", "round") not in MARKER_TOPS:
                    raise ParamError(f"{where}: marker top {mk.get('top')!r} is not one of {MARKER_TOPS}")
                if mk.get("front", "W") not in FACES:
                    raise ParamError(f"{where}: a marker's lettered front faces one of {FACES}")
                if not (-90.0 <= mk.get("lean", 0.0) <= 90.0) or not (0.03 <= mk.get("thick", 0.08) <= 0.3):
                    raise ParamError(f"{where}: a marker leans -90 to 90 degrees and is 0.03-0.3 m thick")
                if mk.get("kind") == "cross" and (mk.get("style", "wood") not in CROSS_STYLES
                                                  or mk.get("paint", "black") not in CROSS_PAINTS
                                                  or mk.get("ends", "plain") not in CROSS_ENDS):
                    raise ParamError(f"{where}: a cross's style is one of {CROSS_STYLES}, its paint one of "
                                     f"{CROSS_PAINTS} and its ends one of {CROSS_ENDS}")
            roof = b.get("roof") or {"kind": "flat"}
            if roof.get("kind") not in ("flat", "mansard", "hip", "gable"):
                raise ParamError(f"{where}: roof kind must be flat, mansard, hip or gable")
            if roof.get("kind") == "gable" and roof.get("ridge", "x") not in ("x", "y"):
                raise ParamError(f"{where}: a gable's ridge runs along x or y")
            if roof.get("covering", "slate") not in ROOFS:
                raise ParamError(f"{where}: roof covering must be one of {ROOFS}")
            for fk, f in (b.get("faces") or {}).items():
                if fk not in FACES:
                    raise ParamError(f"{where}: face {fk!r} is not one of {FACES}")
                if f in ("none", "blank"):
                    continue
                if f.get("wall") is not None and f["wall"] not in WALLS:
                    raise ParamError(f"{where} face {fk}: wall {f['wall']!r} is not one of {WALLS}")
                for o in list(f.get("storeys") or []) + list(f.get("override") or []):
                    if o and o.get("leaf") is not None and not isinstance(o["leaf"], list) and o["leaf"] not in LEAVES:
                        raise ParamError(f"{where} face {fk}: a door's leaf {o['leaf']!r} is not one of {LEAVES}")
                fst = f.get("levels") or st
                if abs(sum(fst) - sum(st)) > 0.01:
                    raise ParamError(f"{where} face {fk}: its levels {fst} must rise to the "
                                     f"block's wall head ({sum(st)} m)")
                for k, o in enumerate(f.get("storeys") or []):
                    if o is None:
                        continue
                    if o.get("kind", "flat") not in OPENINGS:
                        raise ParamError(f"{where} face {fk} storey {k}: opening kind "
                                         f"{o.get('kind')!r} is not one of {OPENINGS}")
                    if o.get("hood", "none") not in HOODS:
                        raise ParamError(f"{where} face {fk} storey {k}: hood "
                                         f"{o.get('hood')!r} is not one of {HOODS}")
                    if o.get("kind") != "blank" and k < len(fst):
                        if o.get("sill", 0.9) + o.get("h", 2.4) > fst[k] + 0.01:
                            raise ParamError(f"{where} face {fk} storey {k}: an opening "
                                             f"{o.get('sill', 0.9)} + {o.get('h', 2.4)} m does "
                                             f"not fit its {fst[k]} m storey")
        for i, p in enumerate(c.get("stoops") or []):   # T-4628
            if not (0 <= p.get("block", -1) < len(blocks)) or p.get("face") not in FACES:
                raise ParamError(f"stoops[{i}]: names a block and one of its faces {FACES}")
            if p.get("run", "left") not in ("left", "right"):
                raise ParamError(f"stoops[{i}]: the flight runs 'left' or 'right' along the wall")
            if not (p.get("n", 0) >= 2 and 0.12 <= p["z"] / p["n"] <= 0.23):
                raise ParamError(f"stoops[{i}]: {p.get('n')} risers to a landing {p.get('z')} m up: "
                                 f"a riser is 0.12-0.23 m")
        for i, t in enumerate(c.get("towers") or []):
            if (t.get("cap") or {}).get("kind", "dome") not in CAPS:
                raise ParamError(f"towers[{i}]: cap must be one of {CAPS}")
            if not t.get("stages"):
                raise ParamError(f"towers[{i}]: a tower needs at least one stage")


def from_phase(phase: dict, record: dict | None = None) -> LandmarkParams:
    form = phase.get("form") or {}
    comp = form.get("composition")
    if not isinstance(comp, dict) or not isinstance(comp.get("value"), dict):
        raise ParamError("form.composition must carry the building's composition as its value")
    confidence = {k: form[k].get("confidence", "reconstructed") for k in sorted(CONSUMED) if k in form}
    sid = (record or {}).get("id", "")
    seed = sum((i + 1) * ord(ch) for i, ch in enumerate(sid)) % 100003
    p = LandmarkParams(composition=copy.deepcopy(comp["value"]),
                       footprint=[list(map(float, q)) for q in phase["footprint"]["polygon"]],
                       seed=seed, confidence=confidence)
    p.validate()
    return p
