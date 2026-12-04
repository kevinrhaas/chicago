"""Validate reviewed, source-bound Places edits before the bake starts."""

import json
import math
import re
from sys import float_info

MAX_RECIPE_BYTES = 2 * 1024 * 1024


def fail(label, reason):
    raise ValueError(f"Cleanup recipe {label}: {reason}")


def fields(item, label, required, optional=()):
    if not isinstance(item, dict) or not set(required) <= item.keys() or item.keys() - set(required) - set(optional):
        fail(label, "missing or unknown fields")


def number(value, label, lower, upper):
    if type(value) not in (int, float) or not lower <= value <= upper or not math.isfinite(value):
        fail(label, f"expected a number between {lower} and {upper}")


def vector(value, size, label, lower=-10000, upper=10000):
    if not isinstance(value, list) or len(value) != size:
        fail(label, f"expected {size} coordinates")
    for component in value:
        number(component, label, lower, upper)


def words(value, label, limit):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        fail(label, f"expected text no longer than {limit} characters")


def identifier(value, label):
    if not isinstance(value, str) or len(value) > 64 or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value):
        fail(label, f"invalid ID {value!r}")


def region(item, label):
    fields(item, label, ("min", "max"), ("yaw", "materials"))
    vector(item["min"], 3, label)
    vector(item["max"], 3, label)
    if any(lo >= hi for lo, hi in zip(item["min"], item["max"])):
        fail(label, "each maximum must be greater than its minimum")
    if "yaw" in item:
        number(item["yaw"], label, -360, 360)
    if "materials" in item:
        names = item["materials"]
        if not isinstance(names, list) or not names:
            fail(label, "expected source material names")
        for name in names:
            words(name, label, 160)


def texture(source, label, *, projected, around=False):
    bounds = ("min", "max", "corners", "swapAxes")
    fields(source, label, ("material", "plane") if projected else ("material",),
           bounds if projected else (*bounds, "weight"))
    words(source["material"], label, 160)
    if "corners" in source:
        corners = source["corners"]
        if "min" in source or "max" in source or not isinstance(corners, list) or len(corners) != 4:
            fail(label, "use four texture corners or a min/max rectangle")
        for corner in corners:
            vector(corner, 2, label, 0, 1)
        turns = []
        for a, b, c in zip(corners, corners[1:] + corners[:1], corners[2:] + corners[:2]):
            turns.append((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]))
        if min(turns) <= 0 <= max(turns):
            fail(label, "texture corners must outline a convex quadrilateral")
    else:
        vector(source.get("min"), 2, label, 0, 1)
        vector(source.get("max"), 2, label, 0, 1)
        if any(a == b for a, b in zip(source["min"], source["max"])):
            fail(label, "expected a nonempty source texture patch")
    if "swapAxes" in source and type(source["swapAxes"]) is not bool:
        fail(label, "swapAxes must be true or false")
    if projected:
        planes = ("xy", "xz", "yz", "around") if around else ("xy", "xz", "yz")
        if source["plane"] not in planes:
            fail(label, "invalid texture projection plane")
    elif "weight" in source:
        number(source["weight"], label, 0.001, 100)


def crop_corners(source):
    if "corners" in source:
        corners = tuple(tuple(corner) for corner in source["corners"])
    else:
        left, bottom = source["min"]
        right, top = source["max"]
        corners = ((left, bottom), (right, bottom), (right, top), (left, top))
    return (corners[0], corners[3], corners[2], corners[1]) if source.get("swapAxes") else corners


def crop_uv(u, v, corners):
    return tuple((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
                 for a, b, c, d in zip(*corners))


def lathe_profile(profile, label):
    if not isinstance(profile, list) or not 2 <= len(profile) <= 32:
        fail(label, "expected 2 to 32 lathe profile points")
    for point in profile:
        vector(point, 2, label, -0.5, 0.5)
        number(point[0], label, 0, 0.5)
    if (not any(radius for radius, _ in profile) or any(radius == 0 for radius, _ in profile[1:-1])
            or any(a[1] >= b[1] for a, b in zip(profile, profile[1:]))):
        fail(label, "lathe heights must increase and only the ends may reach the axis")


def part(item, label, *, template=False):
    optional = ("yaw", "pitch", "bevel", "profile", "segments")
    fields(item, label, ("shape", "center", "size", "texture"), (*optional, "textureSlot") if template else optional)
    shape = item["shape"]
    if shape not in ("box", "cylinder", "lathe"):
        fail(label, "unsupported replacement shape")
    vector(item["center"], 3, label)
    vector(item["size"], 3, label, 0.001, 20)
    number(item.get("yaw", 0), label, -360, 360)
    number(item.get("pitch", 0), label, -90, 90)
    if "bevel" in item:
        if shape == "lathe":
            fail(label, "use the lathe profile to shape its edges")
        number(item["bevel"], label, 0, min(item["size"]) / 3)
    if "segments" in item and (shape != "cylinder" or type(item["segments"]) is not int
                               or not 3 <= item["segments"] <= 96):
        fail(label, "cylinder segments must be a whole number between 3 and 96")
    if shape == "lathe":
        lathe_profile(item.get("profile"), label)
    elif "profile" in item:
        fail(label, "only a lathe uses a profile")
    if "textureSlot" in item:
        identifier(item["textureSlot"], label)
    texture(item["texture"], label, projected=True, around=shape in ("lathe", "cylinder"))


def replacement_parts(parts, label, *, template=False):
    if not isinstance(parts, list) or not 1 <= len(parts) <= 48:
        fail(label, "expected replacement parts")
    for shape in parts:
        part(shape, label, template=template)


def placement(item, parts, label):
    fields(item, label, ("at",), ("yaw", "scale", "textures"))
    vector(item["at"], 3, label)
    number(item.get("yaw", 0), label, -360, 360)
    if "scale" in item:
        vector(item["scale"], 3, label, 0.05, 20)
    overrides = item.get("textures", {})
    slots = {part["textureSlot"] for part in parts if "textureSlot" in part}
    if not isinstance(overrides, dict) or overrides.keys() - slots:
        fail(label, "texture overrides must name slots from the archetype")
    for slot, crop in overrides.items():
        shapes = [part["shape"] for part in parts if part.get("textureSlot") == slot]
        texture(crop, label, projected=True, around=all(shape in ("lathe", "cylinder") for shape in shapes))


def tint_color(value, label):
    if not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        fail(label, "expected a six-digit RGB tint")


def surfaces(items, seen):
    if not isinstance(items, list) or len(items) > 128:
        fail("surfaces", "expected up to 128 fixed surface patches")
    for item in items:
        fields(item, "surface", ("id", "center", "size", "plane", "textures"), ("yaw", "feather", "repeat", "tint"))
        ident = item["id"]
        identifier(ident, "surface")
        if ident in seen:
            fail(ident, "duplicate ID")
        seen.add(ident)
        vector(item["center"], 3, ident)
        vector(item["size"], 2, ident, 0.02, 20)
        if item["plane"] not in ("xy", "xz", "yz"):
            fail(ident, "invalid surface plane")
        number(item.get("yaw", 0), ident, -360, 360)
        number(item.get("feather", 0.12), ident, 0, 0.45)
        vector(item.get("repeat", [1, 1]), 2, ident, 1, 32)
        if "tint" in item:
            tint_color(item["tint"], ident)
        textures = item["textures"]
        if not isinstance(textures, list) or not 1 <= len(textures) <= 4:
            fail(ident, "expected 1 to 4 nearby texture patches")
        for crop in textures:
            texture(crop, ident, projected=False)


def surface_groups(groups, patch_ids, seen):
    if not isinstance(groups, list) or len(groups) > 128:
        fail("surfaceGroups", "expected up to 128 named groups of fixed surface patches")
    for group in groups:
        fields(group, "surface group", ("id", "name", "patches"))
        ident = group["id"]
        identifier(ident, "surface group")
        if ident in seen:
            fail(ident, "duplicate ID")
        seen.add(ident)
        words(group["name"], ident, 80)
        patches = group["patches"]
        if not isinstance(patches, list) or not 1 <= len(patches) <= len(patch_ids):
            fail(ident, "expected a nonempty list of reviewed surface patch IDs")
        members = set()
        for patch in patches:
            identifier(patch, ident)
            if patch not in patch_ids or patch in members:
                fail(ident, "each group member must name a distinct reviewed surface patch")
            members.add(patch)


def document_bytes(path):
    with path.open("rb") as source:
        data = source.read(MAX_RECIPE_BYTES + 1)
    if len(data) > MAX_RECIPE_BYTES:
        fail(path.name, "exceeds 2 MiB")
    return data


def read_document(path, *, object_pairs_hook=None):
    return json.loads(document_bytes(path).decode("utf-8"), object_pairs_hook=object_pairs_hook)


def source_identity(document, source_sha=None):
    if type(document["version"]) is not int or document["version"] != 1:
        fail("version", "unsupported version")
    pin = document["sourceSha256"]
    if not isinstance(pin, str) or not re.fullmatch(r"[0-9a-f]{64}", pin) or (source_sha and source_sha != pin):
        fail("sourceSha256", "use the SHA-256 of the exact reviewed MatterPak")


def validate_furniture_placements(placements, reserved=()):
    if not isinstance(placements, list) or len(placements) > 64:
        fail("placements", "expected up to 64 furniture placements")
    seen = set(reserved)
    for placement in placements:
        fields(placement, "placement", ("id", "catalogId", "at", "rotation"))
        ident = placement["id"]
        identifier(ident, "placement")
        if not ident.startswith("furniture-") or ident in seen:
            fail(ident, "expected a unique furniture instance ID")
        seen.add(ident)
        identifier(placement["catalogId"], ident)
        vector(placement["at"], 2, ident, -float_info.max, float_info.max)
        number(placement["rotation"], ident, -180, 180)


def validate_recipe(recipe, source_sha=None):
    fields(recipe, "document", ("version", "sourceSha256", "objects"),
           ("route", "navigation", "archetypes", "surfaces", "surfaceGroups", "placements"))
    source_identity(recipe, source_sha)
    archetypes = recipe.get("archetypes", {})
    if not isinstance(archetypes, dict) or len(archetypes) > 128:
        fail("archetypes", "expected up to 128 named object models")
    for ident, model in archetypes.items():
        identifier(ident, "archetype")
        fields(model, ident, ("parts",))
        replacement_parts(model["parts"], ident, template=True)
    objects = recipe["objects"]
    if not isinstance(objects, list) or not 1 <= len(objects) <= 512:
        fail("objects", "expected 1 to 512 reviewed objects")
    seen = set()
    for item in objects:
        fields(item, "object", ("id", "action", "regions", "note"),
               ("exclude", "retain", "offset", "yaw", "smooth", "parts", "catalog", "faceCount", "archetype", "placement"))
        ident = item["id"]
        identifier(ident, "object")
        if ident in seen:
            fail(ident, "duplicate ID")
        seen.add(ident)
        words(item["note"], ident, 800)
        action = item["action"]
        if action not in ("keep", "repair", "remove", "replace"):
            fail(ident, "expected keep, repair, remove or replace")
        if "retain" in item and action != "replace":
            fail(ident, "retained scan parts belong to a replacement")
        for key in ("regions", "exclude", "retain"):
            boxes = item.get(key, [])
            if not isinstance(boxes, list) or len(boxes) > 64 or (key == "regions" and not boxes):
                fail(ident, f"invalid {key}")
            for box in boxes:
                region(box, ident)
        if "faceCount" in item:
            lo_hi = item["faceCount"]
            vector(lo_hi, 2, ident, 1, 10000000)
            if any(type(value) is not int for value in lo_hi) or lo_hi[0] > lo_hi[1]:
                fail(ident, "invalid expected face count")
        if "offset" in item:
            if action == "remove":
                fail(ident, "a removed object cannot move")
            vector(item["offset"], 3, ident, -10, 10)
        if "yaw" in item:
            if action == "remove":
                fail(ident, "a removed object cannot rotate")
            number(item["yaw"], ident, -180, 180)
        if action == "repair":
            smoothing = item.get("smooth")
            fields(smoothing, ident, ("passes", "limit"))
            number(smoothing["passes"], ident, 1, 12)
            number(smoothing["limit"], ident, 0.001, 0.15)
            if type(smoothing["passes"]) is not int:
                fail(ident, "smooth passes must be a whole number")
        elif "smooth" in item:
            fail(ident, "only repair edits can smooth the original surface")
        if action == "replace":
            if "archetype" in item:
                key = item["archetype"]
                identifier(key, ident)
                if key not in archetypes or "parts" in item:
                    fail(ident, "use one known archetype or inline replacement parts")
                placement(item.get("placement"), archetypes[key]["parts"], ident)
            else:
                if "placement" in item:
                    fail(ident, "placement requires a named archetype")
                replacement_parts(item.get("parts"), ident)
        elif item.keys() & {"parts", "archetype", "placement"}:
            fail(ident, "only replace edits can add a replacement model")
        if "catalog" in item:
            if action == "remove":
                fail(ident, "removed surfaces cannot have a visitor card")
            catalog = item["catalog"]
            fields(catalog, ident, ("name", "description"), ("category", "tags"))
            words(catalog["name"], ident, 80)
            words(catalog["description"], ident, 550)
            if "category" in catalog:
                words(catalog["category"], ident, 80)
            if "tags" in catalog:
                tags = catalog["tags"]
                if not isinstance(tags, list) or len(tags) > 12:
                    fail(ident, "expected up to 12 search tags")
                for tag in tags:
                    words(tag, ident, 50)
    patches = recipe.get("surfaces", [])
    surfaces(patches, seen)
    if "surfaceGroups" in recipe:
        surface_groups(recipe["surfaceGroups"], {patch["id"] for patch in patches}, seen)
    validate_furniture_placements(recipe.get("placements", []), seen)
    if "navigation" in recipe:
        navigation = recipe["navigation"]
        fields(navigation, "navigation", ("cell", "radius"), ("dynamicObjects",))
        number(navigation["cell"], "cell", 0.04, 0.20)
        number(navigation["radius"], "radius", 0.23, 0.45)
        if "dynamicObjects" in navigation and type(navigation["dynamicObjects"]) is not bool:
            fail("navigation", "dynamicObjects must be true or false")
    route = recipe.get("route", [])
    if not isinstance(route, list) or len(route) > 64:
        fail("route", "expected a list of required reachable stops")
    for point in route:
        fields(point, "route", ("name", "at"))
        words(point["name"], "route", 80)
        vector(point["at"], 2, "route")
    return recipe


def load_recipe(path, source_sha=None):
    return validate_recipe(read_document(path), source_sha)


def review_object_ids(recipe):
    return [edit["id"] for edit in recipe["objects"] if "catalog" in edit]


def unique_choice_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            fail("choices", f"duplicate key {key!r}")
        result[key] = value
    return result


def apply_surface_edits(patches, edits):
    if not isinstance(edits, dict):
        fail("surfaceEdits", "expected choices keyed by reviewed surface ID")
    authored = {patch["id"]: patch for patch in patches}
    changed = {}
    for ident, choice in edits.items():
        identifier(ident, "surfaceEdits")
        if ident not in authored:
            fail(ident, "surface is not in the reviewed recipe")
        fields(choice, ident, (), ("tint", "textureFrom"))
        if not choice:
            fail(ident, "choose a surface tint or photo texture")
        target = {**authored[ident]}
        if "textureFrom" in choice:
            donor = choice["textureFrom"]
            identifier(donor, ident)
            if donor not in authored or authored[donor]["plane"] != target["plane"]:
                fail(ident, "choose a reviewed photo texture on the same surface plane")
            for key in ("textures", "repeat", "feather"):
                target.pop(key, None)
                if key in authored[donor]:
                    target[key] = authored[donor][key]
        if "tint" in choice:
            tint_color(choice["tint"], ident)
            target["tint"] = choice["tint"].lower()
        changed[ident] = target
    return [changed.get(patch["id"], patch) for patch in patches]


def apply_choices(recipe, choices, *, recipe_sha256=None):
    validate_recipe(recipe)
    fields(choices, "choices", ("version", "sourceSha256", "decisions"),
           ("recipeSha256", "moves", "rotations", "surfaceEdits", "placements"))
    source_identity(choices, recipe["sourceSha256"])
    if "recipeSha256" in choices and (not recipe_sha256 or choices["recipeSha256"] != recipe_sha256):
        fail("recipeSha256", "use the exact cleanup recipe loaded by the viewer")
    placements = choices.get("placements", [])
    if placements and "recipeSha256" not in choices:
        fail("recipeSha256", "furniture placements require the exact cleanup recipe")
    decisions = choices["decisions"]
    if not isinstance(decisions, dict):
        fail("choices", "expected decisions keyed by reviewed object ID")
    eligible = set(review_object_ids(recipe))
    for ident, decision in decisions.items():
        identifier(ident, "choices")
        if decision not in ("keep", "refine", "remove"):
            fail(ident, "choose keep, refine or remove")
        if ident not in eligible:
            fail("choices", f"{ident!r} has no reviewed catalog object")
    moves = choices.get("moves", {})
    if not isinstance(moves, dict):
        fail("moves", "expected positions keyed by reviewed object ID")
    for ident, delta in moves.items():
        identifier(ident, "moves")
        if ident not in eligible or decisions.get(ident) == "remove":
            fail(ident, "only retained reviewed objects can move")
        vector(delta, 2, ident)
    rotations = choices.get("rotations", {})
    if not isinstance(rotations, dict):
        fail("rotations", "expected angles keyed by reviewed object ID")
    for ident, delta in rotations.items():
        identifier(ident, "rotations")
        if ident not in eligible or decisions.get(ident) == "remove":
            fail(ident, "only retained reviewed objects can rotate")
        number(delta, ident, -180, 180)
    objects = []
    for edit in recipe["objects"]:
        ident = edit["id"]
        decision = decisions.get(ident, "refine")
        applied = edit
        if decision != "refine":
            keys = ("id", "regions", "exclude", "note", "faceCount")
            applied = {key: edit[key] for key in keys if key in edit}
            applied["action"] = decision
            if decision == "keep":
                applied["catalog"] = edit["catalog"]
        if ident in moves:
            east, north, up = applied.get("offset", (0, 0, 0))
            de, dn = moves[ident]
            applied = {**applied, "offset": [east + de, north + dn, up]}
        if ident in rotations:
            yaw = applied.get("yaw", 0) + rotations[ident]
            if yaw >= 180:
                yaw -= 360
            elif yaw < -180:
                yaw += 360
            applied = {**applied, "yaw": yaw}
        objects.append(applied)
    result = {**recipe, "objects": objects}
    validate_furniture_placements(placements)
    result.pop("placements", None)
    if placements:
        result["placements"] = placements
    if "surfaceEdits" in choices:
        patches = apply_surface_edits(recipe.get("surfaces", []), choices["surfaceEdits"])
        if "surfaces" in recipe:
            result["surfaces"] = patches
    return validate_recipe(result, recipe["sourceSha256"])


def by_id(items, label):
    if not isinstance(items, list):
        fail(label, "expected a list of edits or patches")
    indexed = {}
    for item in items:
        if not isinstance(item, dict) or "id" not in item:
            fail(label, "each entry needs an ID")
        ident = item["id"]
        identifier(ident, label)
        if ident in indexed:
            fail(label, f"duplicate ID {ident!r}")
        indexed[ident] = item
    return indexed


def compose_recipe(base, fragments, source_sha=None):
    recipe = load_recipe(base, source_sha)
    pinned = recipe["sourceSha256"]
    groups = {"objects": "dropObjects", "surfaces": "dropSurfaces", "archetypes": "dropArchetypes",
              "surfaceGroups": "dropSurfaceGroups"}
    for path in fragments:
        fragment = read_document(path)
        fields(fragment, path.name, ("version", "sourceSha256"), (*groups, *groups.values()))
        source_identity(fragment, pinned)
        for group, drop in groups.items():
            if group not in fragment and drop not in fragment:
                continue
            label = f"{path.name} {group}"
            removals = fragment.get(drop, [])
            if not isinstance(removals, list):
                fail(label, f"expected a list of IDs in {drop}")
            for ident in removals:
                identifier(ident, label)
            if len(set(removals)) != len(removals):
                fail(label, f"duplicate IDs in {drop}")
            if group == "archetypes":
                current = dict(recipe.get(group, {}))
                additions = fragment.get(group, {})
                if not isinstance(additions, dict):
                    fail(label, "expected named archetypes")
            else:
                current = by_id(recipe.get(group, []), label)
                additions = by_id(fragment.get(group, []), label)
            if missing := set(removals) - current.keys():
                fail(label, "cannot drop unknown IDs " + ", ".join(sorted(missing)))
            for ident in removals:
                del current[ident]
            if duplicate := current.keys() & additions.keys():
                fail(label, f"replacements require {drop}: " + ", ".join(sorted(duplicate)))
            current.update(additions)
            recipe[group] = current if group == "archetypes" else list(current.values())
    return validate_recipe(recipe, pinned)


if __name__ == "__main__":
    import argparse
    import hashlib
    from pathlib import Path

    parser = argparse.ArgumentParser(description="Compose a Places cleanup recipe or apply source-bound choices")
    parser.add_argument("--base", type=Path, required=True, help="Existing recipe on the same MatterPak")
    parser.add_argument("--output", type=Path, required=True, help="New recipe file")
    parser.add_argument("--matterpak", type=Path, help="Verify the archive bytes against the recipe pins")
    parser.add_argument("--choices", type=Path, help="Object decisions, moves, rotations, and surface finishes for a reviewed recipe")
    parser.add_argument("fragments", type=Path, nargs="*", help="Ordered source-pinned recipe fragments")
    args = parser.parse_args()
    if bool(args.choices) == bool(args.fragments):
        parser.error("supply --choices or one or more recipe fragments")
    try:
        source_sha = None
        if args.matterpak:
            with args.matterpak.open("rb") as archive:
                source_sha = hashlib.file_digest(archive, "sha256").hexdigest()
        if args.choices:
            plan = read_document(args.choices, object_pairs_hook=unique_choice_keys)
            reviewed = document_bytes(args.base)
            recipe = validate_recipe(json.loads(reviewed.decode("utf-8")), source_sha)
            result = apply_choices(recipe, plan, recipe_sha256=hashlib.sha256(reviewed).hexdigest())
        else:
            result = compose_recipe(args.base, args.fragments, source_sha)
        data = (json.dumps(result, indent=2, ensure_ascii=False) + "\n").encode()
        if len(data) > MAX_RECIPE_BYTES:
            fail("output", "exceeds 2 MiB")
        with args.output.open("xb") as target:
            target.write(data)
    except (ValueError, OSError) as error:
        parser.exit(1, f"Could not write Places cleanup recipe: {error}\n")
    print(args.output)
