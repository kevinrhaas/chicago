"""Compile the six map districts without shipping trace pixels and unresolved sites."""
import json
from pathlib import Path
from math import isfinite
import re

from shapely.geometry import Point, Polygon, LineString, shape
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[1]
DIRECTORIES = {"1893": ("honor", "north", "midway"), "1933": ("burnham", "lagoon", "south")}
STYLES = {"hall", "gable", "glass", "dome", "tower", "pavilion", "artdeco",
          "flat", "cylinder", "tent", "rotunda"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def compile_districts(year, context, water):
    """Keep roofs and piers separate from the visitor's walking surface."""
    source = ROOT / "data/traces/fairgrounds" / year
    scene = read(ROOT / "data/scenes" / (year + ".json"))
    stops = [Point(p["local_e"], p["local_n"]) for p in [scene["spawn"], *scene["anchors"]]]
    wet = prep(unary_union([shape(f["geometry"]) for f in water["features"]]))
    roads = unary_union([LineString([r[:2], r[2:4]]).buffer(batch["width_m"] / 2, cap_style=2)
                         for batch in context["batches"] for r in batch["rows"]])
    landmark = context["fair_landmark"]
    occupied = {landmark["id"]: unary_union([Polygon(p["pts"]) for p in landmark["footprints"]])}
    districts = []
    for name in DIRECTORIES[year]:
        data = read(source / (name + ".json"))
        if data["district"] != name or str(data["year"]) != year or not data["buildings"]:
            raise ValueError(f"Wrong or empty district {name}")
        result = {"year": year, "district": name, "label": data["label"], "liberty": f"L-{year}-exhibition-districts", "buildings": []}
        for item in data["buildings"]:
            key = item["id"]
            if key in occupied or not item["label"].strip() or not item["note"].strip():
                raise ValueError(f"Duplicate or incomplete fair building {key}")
            ids = item.get("source_ids", data["source_ids"])
            if not ids or not all((ROOT / "data/sources" / (sid + ".json")).is_file() for sid in ids):
                raise ValueError(f"Missing sources for {key}: {ids}")
            parts, walls = [], []
            for raw in item["parts"]:
                part = {k: raw[k] for k in ("pts", "height_m", "base_m", "style", "wall", "roof", "accent", "plate98") if k in raw}
                part.setdefault("style", "hall" if year == "1893" else "artdeco")
                if part["style"] not in STYLES or not 0 <= part.get("base_m", 0) < part["height_m"] < 250:
                    raise ValueError(f"Unknown style or invalid levels at {key}")
                for tint in ("wall", "roof", "accent"):
                    if tint in part and not re.fullmatch(r"#[a-fA-F0-9]{6}", part[tint]):
                        raise ValueError(f"Invalid {tint} at {key}")
                if not all(isfinite(v) for p in part["pts"] for v in p):
                    raise ValueError(f"Invalid position at {key}")
                plan = Polygon(part["pts"])
                if not plan.is_valid or plan.area < .01:
                    raise ValueError(f"Invalid outline at {key}")
                if not part.get("base_m"):
                    walls.append(plan)
                parts.append(part)
            if not walls:
                raise ValueError(f"No ground plan at {key}")
            footprint = unary_union(walls)
            if wet.intersects(footprint) or any(p.distance(footprint) < .5 for p in stops):
                raise ValueError(f"{key} touches water or a visitor stand")
            if footprint.intersection(roads).area > 1:
                raise ValueError(f"{key} intrudes on a street")
            for other, neighbor in occupied.items():
                if footprint.intersects(neighbor) and footprint.intersection(neighbor).area > 1:
                    raise ValueError(f"{key} and {other} overlap")
            occupied[key] = footprint
            building = {k: item[k] for k in ("id", "label", "custom", "note") if k in item}
            if key == 'pageant_stage' and year == '1933':
                building['track'] = item['track']
            # Go to uses an optional [part, edge] frontage for a public
            # service on an otherwise ambiguous entrance (23rd Street).
            if "entry" in item:
                entry = item["entry"]
                if not (isinstance(entry, list) and len(entry) == 2
                        and all(type(i) is int and i >= 0 for i in entry)
                        and entry[0] < len(parts)
                        and entry[1] < len(parts[entry[0]]["pts"])):
                    raise ValueError(f"Invalid entrance edge for {key}")
                building["entry"] = entry
            building.update(parts=parts, source_ids=ids, confidence="reconstructed")
            result["buildings"].append(building)
        districts.append(result)
    return districts
