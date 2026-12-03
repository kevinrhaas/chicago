"""Validate reviewed, source-bound Places edits before the bake starts."""

import json
import math
import re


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


def part(item, label):
    fields(item, label, ("shape", "center", "size", "texture"), ("yaw", "pitch", "bevel"))
    if item["shape"] not in ("box", "cylinder"):
        fail(label, "unsupported replacement shape")
    vector(item["center"], 3, label)
    vector(item["size"], 3, label, 0.001, 20)
    number(item.get("yaw", 0), label, -360, 360)
    number(item.get("pitch", 0), label, -90, 90)
    if "bevel" in item:
        number(item["bevel"], label, 0, min(item["size"]) / 3)
    source = item["texture"]
    fields(source, label, ("material", "min", "max", "plane"))
    words(source["material"], label, 160)
    vector(source["min"], 2, label, 0, 1)
    vector(source["max"], 2, label, 0, 1)
    if source["plane"] not in ("xy", "xz", "yz") or any(a == b for a, b in zip(source["min"], source["max"])):
        fail(label, "expected a nonempty source texture patch and projection plane")


def load_recipe(path, source_sha=None):
    if path.stat().st_size > 2 * 1024 * 1024:
        fail("file", "exceeds 2 MiB")
    recipe = json.loads(path.read_text(encoding="utf-8"))
    fields(recipe, "document", ("version", "sourceSha256", "objects"), ("route", "navigation"))
    if type(recipe["version"]) is not int or recipe["version"] != 1:
        fail("version", "unsupported version")
    pin = recipe["sourceSha256"]
    if not isinstance(pin, str) or not re.fullmatch(r"[0-9a-f]{64}", pin) or (source_sha and source_sha != pin):
        fail("sourceSha256", "use the SHA-256 of the exact reviewed MatterPak")
    objects = recipe["objects"]
    if not isinstance(objects, list) or not 1 <= len(objects) <= 128:
        fail("objects", "expected 1 to 128 reviewed objects")
    seen = set()
    for item in objects:
        fields(item, "object", ("id", "action", "regions", "note"),
               ("exclude", "retain", "offset", "smooth", "parts", "catalog", "faceCount"))
        ident = item["id"]
        if not isinstance(ident, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", ident) or len(ident) > 64 or ident in seen:
            fail("id", f"invalid or duplicate ID {ident!r}")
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
            parts = item.get("parts")
            if not isinstance(parts, list) or not 1 <= len(parts) <= 48:
                fail(ident, "expected replacement parts")
            for shape in parts:
                part(shape, ident)
        elif "parts" in item:
            fail(ident, "only replace edits can add replacement parts")
        if "catalog" in item:
            if action == "remove":
                fail(ident, "removed surfaces cannot have a visitor card")
            catalog = item["catalog"]
            fields(catalog, ident, ("name", "description"))
            words(catalog["name"], ident, 80)
            words(catalog["description"], ident, 550)
    if "navigation" in recipe:
        navigation = recipe["navigation"]
        fields(navigation, "navigation", ("cell", "radius"))
        number(navigation["cell"], "cell", 0.04, 0.20)
        number(navigation["radius"], "radius", 0.23, 0.45)
    route = recipe.get("route", [])
    if not isinstance(route, list) or len(route) > 64:
        fail("route", "expected a list of required reachable stops")
    for point in route:
        fields(point, "route", ("name", "at"))
        words(point["name"], "route", 80)
        vector(point["at"], 2, "route")
    return recipe
