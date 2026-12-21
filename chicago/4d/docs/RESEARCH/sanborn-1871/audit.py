"""T-4482. Read-only comparison of 1868–69 tracings with the October 8, 1871 town.

Run from chicago/4d. Use --write to replace only the companion reports in this folder.
"""
import argparse
import copy
import csv
import io
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from scipy.ndimage import find_objects
from shapely import STRtree, Polygon, unary_union
from shapely.affinity import translate

sys.path.insert(0, str(Path.cwd() / "generators"))
import city_1871_emit as emit
import sanborn_draw_1871 as sd


HERE = Path(__file__).resolve().parent
ORDER = [9, 3, 24]
REASONS = {
    "unfitted": "not drawn: its block's outlines and streets disagree",
    "reading": "storeys and construction only: its block's outlines and streets disagree",
    "off_row": "not drawn: its row lands off its block",
    "no_block": "on no block:",
}


def priority(sheet):
    return ORDER.index(sheet) if sheet in ORDER else sheet + len(ORDER)


def replay():
    data = json.loads(Path("data/context/1871.json").read_text())
    city = emit.City(json.loads(emit.PLAN.read_text()))

    def land(e, n):
        return city.town((e, n)) and city.field_height(e, n) >= emit.GRADE - .01

    draw = sd.Draw(data["buildings"], [], data["walk_surfaces"], data["walk_decks"],
                   land=land, blocked=None, district=None, pick=None, census_kits=None,
                   lattice=(emit.ANCHOR, emit.ANGLE))
    draw.blocks()
    draw.fit()
    return draw, city


def conflicts(draw):
    doc = json.loads(sd.DRAWN.read_text())
    reasons = {i: key for i, text in enumerate(doc["reasons"])
               for key, prefix in REASONS.items() if text.startswith(prefix)}
    rows, by_sheet = {}, defaultdict(Counter)
    for k, (t, _) in enumerate(draw.T):
        code, b = doc["outcomes"][t["id"]]
        if code in reasons:
            why = reasons[code]
            rows[k] = (why, b or "")
            by_sheet[t["sheet"]][why] += 1
            if (why == "no_block") != (draw.own[k] == 0):
                raise ValueError("Block assignment changed for " + t["id"])
    tally = [dict(sheet=s, **{key: counts[key] for key in REASONS})
             for s, counts in sorted(by_sheet.items(), key=lambda item: priority(item[0]))]
    total = Counter(why for why, _ in rows.values())
    if total != dict(unfitted=325, reading=76, off_row=58, no_block=128):
        raise ValueError(f"Review baseline changed, recheck scope: {total}")
    return rows, tally


def position(draw, k, dx, dy):
    label = draw.own[k]
    poly = draw.T[k][1]
    return draw.push(translate(poly, dx, dy), label) if label else poly


def group_tests(draw, rows, proposed):
    """Compare shifts without changing block membership or using town footprints as controls."""
    groups, town = defaultdict(list), defaultdict(list)
    for k in rows:
        if rows[k][0] in ("unfitted", "reading"):
            groups[draw.group(k)].append(k)
    if len(groups) != 30 or len(draw.shift) != 281:
        raise ValueError(f"Check group assignment: {len(groups)} of {len(draw.shift)}")
    centres = np.array([(b["e"], b["n"]) for b in draw.buildings])
    for b, label in zip(draw.buildings, draw.cell(*centres.T)):
        town[label].append(sd.footprint(b))

    # Limit repeated full-grid scans to the same padded block used by Draw.frontage.
    regions = find_objects(draw.labels)
    results = []
    for g in sorted(groups, key=lambda pair: (priority(pair[1]), pair[0])):
        label, sheet = g
        ks = groups[g]
        local = copy.copy(draw)
        iy, ix = regions[label - 1]
        x0, y1, _, _ = draw.grid
        pad = int(sd.FRONT_NEAR_M) + 2
        top, left = max(0, iy.start - pad), max(0, ix.start - pad)
        local.labels = draw.labels[top:iy.stop + pad, left:ix.stop + pad]
        local.grid = (x0 + sd.RES * left, y1 - sd.RES * top, *local.labels.shape[::-1])
        town_front = local.frontage(label, town[label])
        dx, dy = draw.shift[g]
        for du, dv in [(0, 0), (-1, 0), (1, 0), (0, -1), (0, 1)]:
            x, y = dx + du, dy + dv
            if math.hypot(x, y) > sd.SHIFT_MAX_M:
                continue
            kept, hits, samples, lost = [], 0, 0, 0
            for k in ks:
                poly = proposed[k] if (du, dv) == (0, 0) else position(draw, k, x, y)
                mask = draw.cell(*draw.samples(poly)) == label
                if mask.mean() < .5:
                    lost += 1
                else:
                    hits += int(mask.sum())
                    samples += len(mask)
                    if poly.area >= sd.ADD_MIN_M2:
                        kept.append(poly)
            front = local.frontage(label, kept)
            failed = []
            if not samples or hits < sd.FIT_MIN * samples:
                failed.append("coverage")
            if lost > sd.ROW_LOST_MAX * len(ks):
                failed.append("rows")
            if front < town_front - sd.FRONT_LOSS_MAX:
                failed.append("frontage")
            results.append(dict(sheet=sheet, block=label, outlines=len(ks),
                                test="shift" if (du, dv) == (0, 0) else "sensitivity",
                                east_m=x, north_m=y, lost=lost,
                                kept_coverage=round(hits / samples, 4) if samples else "",
                                kept_front=round(front, 4), town_front=round(town_front, 4),
                                failed="|".join(failed) or "review"))
    return results


def ways(draw, poly):
    core = poly.buffer(-sd.GRACE_M)
    return "|".join(sorted({draw.ways.kinds[i] for i in draw.ways.tree.query(
        core, predicate="intersects")}))


def clip(draw, poly):
    nearby = draw.ways.near(poly, 1)
    clipped = poly.difference(unary_union(nearby).buffer(.05)) if nearby else poly
    if clipped.geom_type == "Polygon":
        return clipped
    parts = [part for part in clipped.geoms if part.geom_type == "Polygon"]
    return max(parts, key=lambda part: part.area, default=Polygon())


def shape_tests(draw, city, rows, proposed, alternatives):
    tracks = emit.track_segments_1871()

    def rail(poly):
        return int(emit.on_track(list(poly.exterior.coords)[:-1], tracks))

    # Compare adjacency in the sheet's registered coordinates before pushing rows.
    traces = STRtree([p for _, p in draw.T])
    built = [sd.footprint(b) for b in draw.buildings]
    town = STRtree(built)
    extents = STRtree([draw.hull(b) for b in draw.buildings])
    results, pairs = [], defaultdict(list)
    for k, trial in sorted([*[(k, "shift") for k in rows], *[(k, "sensitivity") for k in alternatives]],
                           key=lambda item: (priority(draw.T[item[0]][0]["sheet"]), item[0])):
        t, original = draw.T[k]
        why, target = rows[k]
        poly = proposed[k] if trial == "shift" else alternatives[k]
        label, sheet = draw.group(k)
        adjoining = [draw.T[j][0]["id"] for j in traces.query(original, predicate="dwithin",
                     distance=sd.GRACE_M) if j != k and draw.T[j][0]["sheet"] == sheet]
        current = [draw.buildings[j]["id"] for j in town.query(poly, predicate="intersects")
                   if built[j].intersection(poly).area > .01]
        cut = clip(draw, poly)
        share = cut.area / poly.area
        row = dict(sheet=sheet, block=label or "", test=trial, trace=t["id"], reason=why,
                   reading_target=target, beyond_controls_m=t["beyond_controls_m"],
                   area_m2=round(poly.area, 2), east_m=round(poly.centroid.x, 2),
                   north_m=round(poly.centroid.y, 2),
                   adjoining="|".join(sorted(adjoining)), overlapping="|".join(sorted(current)),
                   way=ways(draw, poly), rail=rail(poly),
                   on_block=round(float((draw.cell(*draw.samples(poly)) == label).mean()), 4)
                   if label else "", retained=round(share, 4), inscribed="", rect_share="",
                   grown="", rect_way="", rect_rail="", rect_clash="", rect_land="", pair_clash="", screen="")
        results.append(row)
        if share < sd.KEEP_MIN:
            row["screen"] = "cut"
            continue
        if cut.area < sd.ADD_MIN_M2:
            row["screen"] = "small"
            continue
        option = sd.rect_for(cut, draw.ways)
        if option is None:
            row["screen"] = "no_rectangle"
            continue
        rec, inscribed = option
        ratio = sd.footprint(rec).intersection(cut).area / cut.area
        rec, grown = sd.roomy(rec, storeys=t.get("storeys"))
        rect = sd.footprint(rec)
        clashes = sorted(draw.buildings[j]["id"] for j in extents.query(draw.hull(rec))
                         if draw.clash(rec, draw.buildings[j]))
        land = all(draw.land(*p) and city.slip_free(p) for p in list(rect.exterior.coords)[:-1])
        row.update(inscribed=int(inscribed), rect_share=round(ratio, 4), grown=int(grown),
                   rect_way=ways(draw, rect), rect_rail=rail(rect), rect_clash="|".join(clashes),
                   rect_land=int(land))
        failed = []
        if ratio < sd.IRREGULAR_MIN:
            failed.append("shape")
        if sd.too_big(rec):
            failed.append("size")
        if row["rect_way"] or row["rect_rail"] or not land:
            failed.append("access")
        if clashes:
            failed.append("occupied")
        if not label or (draw.cell(*draw.samples(poly)) == label).mean() < .5:
            failed.append("block")
        row["screen"] = "|".join(failed) or "review"
        if not failed:
            pairs[trial, sheet, label].append((row, rec))
    for group in pairs.values():
        for row, rec in group:
            hits = [other["trace"] for other, candidate in group
                    if row is not other and draw.clash(rec, candidate)]
            if hits:
                row["pair_clash"] = "|".join(sorted(hits))
                row["screen"] = "pair"
    return results


def comparison(draw, rows, proposed):
    """North-up detail windows sharing one scale and a fixed town underlay."""
    from shapely import LineString, box

    palette = dict(unfitted="#bf4029", reading="#007969", off_row="#8550b0", no_block="#1846bb")
    windows = [(9, 392, -623, "Monroe, west side of the sheet"),
               (3, 513, -11, "South Water and the river"),
               (24, -1587, -3830, "Works near West Twenty-second")]
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1380" height="870" viewBox="0 0 1380 870">',
           '<title>1871 Sanborn conflicts at three locations. North is up.</title>',
           '<defs><clipPath id="panel"><rect width="432" height="300"/></clipPath></defs>',
           '<rect width="1380" height="870" fill="#fff"/>',
           '<g font-family="DejaVu Sans, sans-serif" fill="#1d3347">']

    def text(x, y, size, label):
        svg.append(f'<text x="{x}" y="{y}" font-size="{size}">{label}</text>')

    text(24, 34, 24, "1868–69 Sanborn outlines over the reconstructed town of October 8, 1871")
    text(1125, 34, 16, "North ↑")
    svg.append('<path d="M1245 31v-5h60v5" fill="none" stroke="#1d3347" stroke-width="2"/>')
    text(1310, 33, 15, "20 m")
    tracks = {segment for group in emit.track_segments_1871().values() for segment in group}
    for column, (sheet, e, n, title) in enumerate(windows):
        x = 24 + 450 * column
        text(x, 72, 18, f"{sheet}  ·  {title}")
        bounds = box(e - 72, n - 50, e + 72, n + 50)

        def path(poly):
            points = poly.exterior.coords if poly.geom_type == "Polygon" else poly.coords
            return "M" + " ".join(f"{(a-e+72)*3:.1f},{(50+n-b)*3:.1f}" for a, b in points)

        base = ['<rect width="432" height="300" fill="#fbf5e6"/>']
        for j in sorted(draw.ways.tree.query(bounds)):
            p = draw.ways.polys[j]
            shade = "#c9d6e2" if draw.ways.kinds[j] == "road" else "#e2e9ef"
            for part in getattr(p, "geoms", [p]):
                base.append(f'<path d="{path(part)}Z" fill="{shade}"/>')
        for b in draw.buildings:
            if abs(b["e"] - e) > 110 or abs(b["n"] - n) > 90:
                continue
            p = sd.footprint(b)
            if p.intersects(bounds):
                base.append(f'<path d="{path(p)}Z" fill="#a1adb8" stroke="#fff"/>')
        for a, b in sorted(tracks):
            line = LineString([a, b])
            if line.intersects(bounds):
                base.append(f'<path d="{path(line)}" stroke="#122334" stroke-dasharray="6 3" stroke-width="2"/>')
        for y, stage in [(110, "Registered"), (455, "Shift and push test")]:
            text(x, y - 11, 15, stage)
            svg.append(f'<g transform="translate({x},{y})" clip-path="url(#panel)">')
            svg.extend(base)
            for k, (reason, _) in rows.items():
                t, poly = draw.T[k]
                if t["sheet"] != sheet:
                    continue
                if y == 455:
                    poly = proposed[k]
                if poly.intersects(bounds):
                    svg.append(f'<path d="{path(poly)}Z" fill="{palette[reason]}" fill-opacity=".12" '
                               f'stroke="{palette[reason]}" stroke-width="1.8"><title>{t["id"]}</title></path>')
            svg.append('</g>')
        text(x, 778, 14, f"Centre E {e} m   N {n} m")
    labels = ["Unfitted", "Reading only", "Off row", "No block", "Town building", "Ways and decks"]
    colors = [*palette.values(), "#a1adb8", "#d0dce6"]
    for i, (color, label) in enumerate(zip(colors, labels)):
        x = 24 + 192 * i
        svg.append(f'<rect x="{x}" y="800" width="17" height="17" fill="{color}"/>')
        text(x + 25, 814, 16, label)
    text(1180, 814, 16, "– – –   Track")
    text(24, 851, 16, "Only conflict outlines are colored. White space and unmarked ground give no evidence of vacancy.")
    return "\n".join(svg + ["</g></svg>", ""])


def report(name, rows, write):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=rows[0], lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    path = HERE / name
    if write:
        path.write_text(output.getvalue())
    elif path.read_text() != output.getvalue():
        raise ValueError(f"Comparison changed in {name}")
    print(name, len(rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    draw, city = replay()
    rows, tally = conflicts(draw)
    proposed = {k: position(draw, k, *draw.shift.get(draw.group(k), (0, 0))) for k in rows}
    report("sheets.csv", tally, args.write)
    groups = group_tests(draw, rows, proposed)
    report("groups.csv", groups, args.write)
    alternatives = {}
    for group in groups:
        if group["test"] != "sensitivity" or group["failed"] != "review":
            continue
        for k in rows:
            if draw.group(k) == (group["block"], group["sheet"]):
                if k in alternatives:
                    raise ValueError("Multiple trial shifts pass for the same group. Review them individually.")
                alternatives[k] = position(draw, k, group["east_m"], group["north_m"])
    tested = shape_tests(draw, city, rows, proposed, alternatives)
    report("outlines.csv", [r for r in tested if r["test"] == "shift"], args.write)
    report("alternatives.csv", [r for r in tested if r["test"] == "sensitivity"], args.write)
    path = HERE / "comparison.svg"
    svg = comparison(draw, rows, proposed)
    if args.write:
        path.write_text(svg)
    elif path.read_text() != svg:
        raise ValueError("Comparison changed in comparison.svg")
    print(path.name)
