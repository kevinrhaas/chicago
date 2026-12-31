"""South Side block coverage and rail alignments for the July 1933 fair.

The USGS 1926 survey supplies the pattern of built ground, not lot boundaries.
Use the 1911-derived rectangles from the 1904 layer only on that ground.
"""
from pathlib import Path
import json

import numpy as np
from shapely import STRtree, intersects_xy
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[1] / "data"
TRACE = ROOT / "traces/century_progress_1933"
INK = TRACE / "south_side_ink.json"


def read(path):
    return json.loads(path.read_text())


def extract(warp):
    """Optional re-reading of the USGS warp described in context_inputs.json."""
    from PIL import Image
    survey = read(TRACE / "south_side.json")
    raster = read(TRACE / "context_inputs.json")["usgs_raster"]
    image = Image.open(warp)
    if list(image.size) != raster["size_px"]:
        raise ValueError("Expected the 4 m USGS warp")
    rgb = np.asarray(image.convert("RGB"))[survey["crop_y"]:]
    ink = rgb.max(axis=2) < 88
    ys = np.arange(ink.shape[0])
    edge = np.interp(ys, *np.array(survey["rail_west"]).T[::-1])
    # Each row contains alternating start and exclusive-end columns. Preserve
    # gaps within blocks, especially open courts and the rail yard near 26th.
    rows = []
    for y in range(47, 1337):
        row = ink[y].copy()
        row[:82] = False
        row[int(edge[y]):] = False
        switches = np.flatnonzero(np.diff(np.r_[False, row, False]))
        rows.append([y, *switches.tolist()])
    header = json.dumps({"source_ids": survey["source_ids"][:1]})[:-1]
    INK.write_text(header + ', "rows": [\n' + ',\n'.join(json.dumps(r) for r in rows) + '\n]}\n')


def projection(survey, raster, registration):
    ox, oy = registration["origin_utm_e_n"]
    rx, ry = raster["origin_utm_e_n"]
    cell = raster["pixel_m"]
    return rx-ox+cell/2, ry-oy-cell*(survey["crop_y"]+.5), cell


def streets(raster, registration):
    survey = read(TRACE / "south_side.json")
    x0, y0, scale = projection(survey, raster, registration)
    # gaps-3b. Ellis and Lake Park Avenues past Michael Reese Hospital, redrawn in local metres
    # from the Sanborn sheet the hospital is built from (south_landmark_sites.json "streets").
    realign = read(TRACE / "south_landmark_sites.json").get("streets", {})
    for i, (name, points) in enumerate(survey["streets"]):
        extra = ["sanborn_1912_chicago_v4_sheet_83"] if name == "East 35th Street" else []
        key = f"south_side_{i+1:02d}"
        line = [[round(x0+x*scale, 2), round(y0-y*scale, 2)] for x, y in points]
        if key in realign:
            name, line, extra = realign[key]["name"], realign[key]["points"], extra + realign[key]["sources"]
        yield {"type": "Feature", "id": key, "properties": {
            "id": key, "name": name, "district": "south_side", "role": "street",
            "describes": "1926", "sources": survey["source_ids"][:1]+extra,
            "checked_in_1933": survey["source_ids"][1:2]},
            "geometry": {"type": "LineString", "coordinates": line}}
    # T-4421. Giles (Forest) Avenue, drawn on the Sanborn sheets but not
    # traced from the USGS survey; already in local metres.
    giles = read(TRACE / "giles_avenue_1933.json")
    yield {"type": "Feature", "id": giles["id"], "properties": {
        "id": giles["id"], "name": giles["name"], "district": "south_side", "role": "street",
        "describes": giles["describes"], "sources": giles["sources"], "checked_in_1933": []},
        "geometry": {"type": "LineString", "coordinates": giles["points"]}}


def railway(context, survey, project):
    # The Talbot extensions are offset by up to several blocks here. Retain
    # the fair's own main line, with a representative bundle at the spacing
    # of the 1904 context tracks. Only the physical section carries forward.
    old = read(ROOT / "railway/1904_context.json")
    batch = next(b for b in context["batches"] if b["id"] == "illinois_central")
    batch["width_note"] = "The map marks the through route. The broader track bed and yard groups are inferred."
    main = [row[:2] for row in batch["rows"]] + [batch["rows"][-1][2:4]]
    # Stop short of the bounded terrain at both ends, allowing for the
    # new six-track bed, which is wider than the old map stripe.
    for end, near in ((0,1),(-1,-2)):
        p, q = main[end], main[near]
        main[end] = [round(a+(b-a)*.08, 3) for a,b in zip(p,q)]
    groups = [{"name": "Illinois Central", "line": main, "count": 6}]
    x0, y0, scale = project
    for name, points, count in survey["yards"]:
        groups.append({"name": name, "count": count, "line": [
            [round(x0+x*scale, 2), round(y0-y*scale, 2)] for x, y in points]})
    # Read the north extension's repeated spacing, independent of its datum.
    starts = sorted(t["centreline_local_m"][0][0] for t in old["tracks"] if t["id"].endswith("_north"))
    pitch = round(float(np.median(np.diff(starts))), 2)
    if not 3.5 < pitch < 5:
        raise ValueError("Check the inherited Illinois Central section")
    aprons = [[[round(x0+x*scale, 2), round(y0-y*scale, 2)] for x, y in ring]
              for ring in survey["ballast"]]
    station = central_station_tracks(groups, aprons, pitch)
    return {"groups": groups, "ballast": aprons, "station": station, "pitch_m": pitch, "gauge_m": old["gauge_m"],
            "tie_m": [old["ties"][k] for k in ("length_m", "width_m", "spacing_m")],
            "rail_m": [old["rail"][k] for k in ("head_width_m", "height_m")],
            "source_ids": survey["source_ids"][:2] + old["sources"] + [survey["ballast_source"],
                "kaufmann_fabry_century_progress_panorama_1933", "koss_century_progress_panorama_1933",
                "century_of_progress_1933_official_guide", "irm_illinois_central_1198", "irm_illinois_central_1380",
                "crt_worlds_fair_service_1933", "irm_twin_coach_1932",
                "irm_chicago_rapid_transit_1808", "irm_chicago_rapid_transit_1268"],
            "note": "Track counts, spacing, ties, grades and sidings are reconstructed. Routes follow the USGS survey and Lake Survey chart. "
                    "The 1933 panoramas show overhead steelwork. The wire supports, track assignments and boarding platforms are estimates. "
                    "The two electric cars follow the 1926 Illinois Central motor and trailer dimensions. "
                    "The trip between 12th, 18th and 23rd Streets illustrates suburban travel. Stops, reversals and times are reconstructed."}


def central_station_tracks(groups, aprons, pitch):
    """T-4424: Central Station's stub tracks, their fan and lead (surroundings_1933.json).

    Appended after the surveyed groups so every index other modules use stays put.
    Returns the platform layout surroundings-1933.js builds on."""
    spec = read(TRACE / "surroundings_1933.json")["station"]
    lead = spec["lead"]
    (e0, n0), (e1, n1) = lead[0], lead[1]
    length = ((e1-e0)**2 + (n1-n0)**2) ** .5
    # rail-yards-1933.js offsets a group's tracks along (dn, -de) / length.
    ue, un = (n1-n0)/length, -(e1-e0)/length
    joins = [[round(e0+ue*k*pitch/2, 2), round(n0+un*k*pitch/2, 2)] for k in (1, -1)]
    west = min(joins)
    east = max(joins)
    lines = []
    for i, e in enumerate(spec["tracks"]):
        join = west if e < lead[0][0] else east
        line = [[e, spec["bumper_n"]], [e, spec["fan_n"]], join]
        groups.append({"name": f"Central Station platform track {i+1}", "count": 1, "line": line})
        lines.append(LineString(line))
    groups.append({"name": "Central Station lead", "count": 2, "line": lead})
    lines.append(LineString(lead))
    bed = unary_union([*(l.buffer(2.4, cap_style="flat") for l in lines[:-1]),
                       lines[-1].buffer(pitch+.25, cap_style="flat"),
                       box(min(spec["tracks"][0]-2.4, spec["platforms"][0][0]-.9), spec["platform_n"][1],
                           max(spec["tracks"][-1]+2.4, spec["platforms"][-1][1]+.9), spec["bumper_n"])])
    bed = bed.simplify(.3)
    if bed.geom_type != "Polygon" or not bed.is_valid:
        raise ValueError("Central Station's bed is not one polygon")
    aprons.append([[round(x, 2), round(y, 2)] for x, y in list(bed.exterior.coords)[:-1]])
    return {"bumper_n": spec["bumper_n"], "platform_n": spec["platform_n"], "canopy_n": spec["canopy_n"],
            "platforms": spec["platforms"], "first_group": len(groups)-len(spec["tracks"])-1}


def cut_streets(features):
    """T-4424: drop the street ends that lie on Central Station's tracks (surroundings_1933.json)."""
    spec = read(TRACE / "surroundings_1933.json")["street_cut"]
    cut = Polygon(spec["pts"])
    for item in features:
        if item["id"] not in spec["routes"]:
            continue
        rest = shape(item["geometry"]).difference(cut)
        parts = list(getattr(rest, "geoms", [rest]))
        keep = max(parts, key=lambda g: g.length)
        if keep.is_empty or keep.geom_type != "LineString":
            raise ValueError(f"Cutting {item['id']} left no street")
        item["geometry"]["coordinates"] = [[round(x, 2), round(y, 2)] for x, y in keep.coords]


def reserve(context, water, tracks):
    obstacles = [shape(f["geometry"]) for f in water["features"]]
    for group in context["fair_districts"]:
        for record in group["buildings"]:
            obstacles.extend(Polygon(part["pts"]) for part in record["parts"])
    scene = read(ROOT / "scenes/1933.json")
    obstacles.extend(Point(a["local_e"], a["local_n"]).buffer(4)
                     for a in [scene["spawn"], *scene["anchors"]])
    for key in scene["structure_ids"]:
        sidecar = read(ROOT / "sidecars/1933" / (key+".json"))
        placement = sidecar["placement"]
        plan = rotate(Polygon(sidecar["footprint"]["polygon"]), -placement["rotation_deg"], origin=(0,0))
        obstacles.append(translate(plan, placement["local_e"], placement["local_n"]).buffer(7))
    # Crossing the railroad is legitimate. Running the road down a track
    # for a block (particularly on Indiana Avenue) is a registration error.
    aprons = [Polygon(ring) for ring in tracks["ballast"]]
    beds = [LineString(g["line"]).buffer(g["count"]*tracks["pitch_m"]/2, join_style="mitre")
            for g in tracks["groups"]]
    if any(not a.is_valid for a in aprons) or STRtree(obstacles).query(
            aprons + beds, predicate="intersects").size:
        raise ValueError("Rail yard crosses water, a stop or a building")
    track_union = unary_union(beds)
    obstacles.extend(a.buffer(1) for a in aprons)
    obstacles.extend(LineString(g["line"]).buffer(g["count"]*tracks["pitch_m"]/2+3)
                     for g in tracks["groups"])
    for batch in context["batches"]:
        for row in batch["rows"]:
            line = LineString((row[:2], row[2:4]))
            if batch["map_street"] and line.intersection(track_union).length > 80:
                raise ValueError(f"Street runs along the railway at {row[5]}")
            obstacles.append(line.buffer(batch["width_m"]/2+2.2))
    return unary_union(obstacles)


def compile_mainland(context, water, raster, registration):
    survey = read(TRACE / "south_side.json")
    project = projection(survey, raster, registration)
    x0, y0, scale = project
    tracks = railway(context, survey, project)
    context["rail_yards"] = tracks
    context["source_ids"] = sorted(set(context["source_ids"]) | set(tracks["source_ids"]) | {
        "chicago_downtown_survey_1933", "chicagology_plymouth_old_st_marys",
        "jevne_almini_1866_plymouth_congregational_plate",
    })
    import care_1933
    courts = care_1933.install(context)
    obstacles = reserve(context, water, tracks)
    # T-4254. Keep the former Pullman parcel open for fair parking.
    # On three other lots use surviving 1911 house cores and their front
    # approaches in place of rectangles generated from broad USGS ink.
    # These are clearance envelopes, not facade or lot measurements.
    obstacles = unary_union([obstacles, courts, box(1411, -3196, 1493, -3152),
                             box(1412, -3230, 1441, -3217),
                             box(1414, -3415, 1441, -3403),
                             box(1364, -3355, 1394, -3340),
                             box(1337, -3261, 1393, -3240)])
    from fair_survivals_1933 import earlier_buildings, reserve_geometry
    earlier_houses = earlier_buildings(ROOT)
    context["reused_structures"] = earlier_houses
    context["reused_structure_ids"] = [h["id"] for h in earlier_houses]
    context["source_ids"] = sorted(set(context["source_ids"]).union(
        *(h["source_ids"] for h in earlier_houses)))
    # Reserve each house including its stoop, wings and rear ranges.
    obstacles = unary_union([obstacles, *(reserve_geometry(h, ROOT).buffer(5) for h in earlier_houses)])
    # T-4418: Central Station and the viaducts (surroundings-1933.js) stand clear of survey boxes.
    obstacles = unary_union([obstacles, *(Polygon(s["pts"]) for s in read(TRACE / "surroundings_1933.json")["reserve"])])
    protected = prep(obstacles)
    width, height = raster["size_px"]
    ink = np.zeros((height, width), dtype=bool)
    for y, *runs in read(INK)["rows"]:
        for a,b in zip(runs[::2], runs[1::2]):
            ink[y,a:b] = True
    free = ink.copy()
    yy, xx = np.nonzero(ink)
    free[yy,xx] &= ~intersects_xy(obstacles.buffer(2.9), x0+xx*scale, y0-yy*scale)
    earlier = read(ROOT / "context/1904.json")
    masses = []
    claimed = []
    # Only Sanborn measurements, never the synthetic 1904 infill or the
    # earlier Robinson projection. Require actual dark coverage in 1926.
    for row in earlier["buildings"]:
        e,n,bearing,w,d,h,rise,roof,material,tone,_,source,rule,*_ = row
        sheet = earlier["enums"]["src"][source]
        if sheet not in ("20", "28", "35") or min(w,d)<4 or e-w/2<1105:
            continue
        plan = rotate(box(e-w/2,n-d/2,e+w/2,n+d/2), -bearing, origin=(e,n))
        if plan.bounds[0]<1105 or protected.intersects(plan) or any(plan.intersects(p) for p in claimed):
            continue
        left,low,right,high = plan.bounds
        xs = np.arange(round((left-x0)/scale), round((right-x0)/scale)+1)
        ys = np.arange(round((y0-high)/scale), round((y0-low)/scale)+1)
        occupied = ink[np.ix_(ys,xs)]
        if occupied.mean()<.55 or not ink[round((y0-n)/scale),round((e-x0)/scale)]:
            continue
        claimed.append(plan)
        palette = earlier["palette"][earlier["enums"]["material"][material]]
        masses.append(dict(e=e,n=n,w=w,d=d,bearing_deg=bearing,height_m=h,
                           color=palette[tone % len(palette)], style=0, sheet=sheet))
    if claimed:
        free[yy,xx] &= ~intersects_xy(unary_union(claimed).buffer(3.6), x0+xx*scale,y0-yy*scale)

    # Extend the survey west to State after selecting the measured
    # outlines. The 1904 records in this strip are all projected.
    import fair_elevated_blocks_1933 as elevated
    elevated.extend(free, project, obstacles)
    templates = elevated.profiles(earlier)
    western = []
    survey["source_ids"].append(elevated.SOURCE)
    context["source_ids"] = sorted(set(context["source_ids"]) | {elevated.SOURCE})

    # Partition the remaining ink, rather than filling street blocks. Only
    # contiguous rectangles at least two cells on a side and six cells in area survive.
    for y,x in zip(*np.nonzero(free)):
        if not free[y,x]:
            continue
        y,x = int(y),int(x)
        seed = (x*193 + y*719 + x*y*31) % 997
        large = y<290 or 420<y<600 or x>296
        limit = 8+seed%5 if large else 5+seed%3
        if x < elevated.END:
            limit = min(12, elevated.END-x)
        best = (0,0,0)
        width_px = limit
        for j in range(1,limit+1):
            row = free[y+j-1,x:x+width_px]
            if not row[0]:
                break
            if not row.all():
                width_px = int(row.argmin())
            if width_px<2:
                break
            if j>=2:
                best = max(best,(width_px*j,width_px,j))
        area,cols,rows = best
        # Group the long western frontages. Keep narrow detached
        # marks off the elevated corridor at this map scale.
        if area < (28 if x < elevated.END else 6):
            continue
        free[y:y+rows,x:x+cols] = False
        e,n = round(x0+scale*(x+(cols-1)/2),2),round(y0-scale*(y+(rows-1)/2),2)
        w,d = cols*scale-1.3,rows*scale-1.3
        if protected.intersects(box(e-w/2,n-d/2,e+w/2,n+d/2)):
            raise ValueError(f"Blocked inland footprint at {e}, {n}")
        # Large loft and commercial blocks on the north approach. Lower
        # brick flats, terraces and small stores predominate to the south.
        loft = area>=30 and large
        storeys = 4+seed%6 if loft and y<290 else 3+seed%4 if loft else 2+seed%3
        kind = 3 if loft else 2 if x<105 or abs(y-900)<10 else 1 if rows>=5 else 0
        if x < elevated.END:
            if not loft and seed%3:
                kind = 1 if rows > cols else 0
            pool = templates[kind]
            h, color = pool[seed % len(pool)]
            western.append(dict(e=e, n=n, w=w, d=d, bearing_deg=0,
                                height_m=h, color=color, style=kind))
            continue
        palette = earlier["palette"]["stone" if seed%6==0 else "brick"]
        masses.append(dict(e=e,n=n,w=w,d=d,bearing_deg=0,height_m=round(storeys*(3.8 if loft else 3.25)+.65,2),
                           color=palette[seed%len(palette)],style=kind))
    if not claimed or len(masses)<500:
        raise ValueError("Lost the South Side survey or Prairie Avenue measurements")
    # Do not renumber the original district's building picks.
    masses.extend(western)
    # T-4400. Lay the block, lot and alley pattern over the survey and
    # rebuild generic ink rectangles as period houses, flats and shops.
    import south_fabric_1933 as fabric
    rail_edge = np.interp(np.arange(height), *np.array(survey["rail_west"]).T[::-1])
    kept, added, city_fabric, fabric_trees = fabric.build(context, masses, obstacles, ink, project, rail_edge)
    masses = kept + added
    city_fabric["walk_rows"] = fabric.walk_rows(context, obstacles, rail_edge, project)
    context["south_fabric"] = city_fabric
    context["source_ids"] = sorted(set(context["source_ids"]) | set(fabric.SOURCES))
    # Keep existing 1904 tree positions on the parkway only where the 1933
    # grid still agrees. Material and scale are proxies, not a tree census.
    plans = [rotate(box(m["e"]-m["w"]/2, m["n"]-m["d"]/2,
                        m["e"]+m["w"]/2, m["n"]+m["d"]/2), -m["bearing_deg"]) for m in masses]
    elm_site = fabric.keep_walks_clear(context, city_fabric, plans)
    buildings = STRtree(plans)
    if len(buildings.query(plans, predicate="intersects")[0]) != len(plans):
        raise ValueError("Overlapping South Side masses")
    rows = next(b["rows"] for b in context["batches"] if b["id"] == "streets")
    street_grid = STRtree([LineString([r[:2], r[2:4]]) for r in rows])
    edge = np.interp(np.arange(height), *np.array(survey["rail_west"]).T[::-1])
    trees = []
    for e,n,h,r,*_ in earlier["trees"]:
        if not (1107<e<2980 and -7110<n<-1970) or e>x0+scale*edge[round((y0-n)/scale)]:
            continue
        point = Point(e,n)
        road = street_grid.nearest(point)
        if not 7.7 < street_grid.geometries[road].distance(point) < 12.5 or protected.intersects(point):
            continue
        point = elm_site(point)
        if point is None:
            continue
        e, n = round(point.x, 2), round(point.y, 2)
        if len(buildings.query(point,predicate="dwithin",distance=r*.77)):
            continue
        if any((x-e)**2+(y-n)**2<45 for x,y in trees):
            continue
        trees.append((e,n))
        context["fair_furnishings"].append(["elm",e,n,h,0,None,0,0])
    import parkway_1933
    parkway_1933.plant(context, read(ROOT / "street_trees/1904.json"), protected, buildings, trees)
    # T-4400 parkway elms on the residential frontages, clear of every house.
    # T-4596: one in a grass plat stands inside the street's own reserve, so the point
    # checked against reserved ground is the one behind the walk.
    for (e, n), height_m, behind in fabric_trees:
        point = elm_site(Point(e, n))
        if point is None:
            continue
        e, n = point.x, point.y
        if protected.intersects(Point(behind)) or len(buildings.query(point, predicate="dwithin", distance=1.6)):
            continue
        if any((x-e)**2+(y-n)**2 < 64 for x, y in trees[-40:]):
            continue
        e, n = round(e, 2), round(n, 2)
        trees.append((e, n))
        context["fair_furnishings"].append(["elm", e, n, round(height_m, 1), 0, None, 0, 0])
    context["mainland_tree_count"] = len(trees)
    context["source_ids"] = sorted(set(context["source_ids"]) | {
        "chicago_tribune_1922_07_06_pullman_wrecked", "glessner_prairie_avenue_in_the_news_1933",
        "habs_glessner_house_il_1015_drawings", "glessner_story_of_a_house_1923",
        "inland_architect_1888_02_keith_plate", "levy_1812_prairie_photo",
        "chicagology_1812_wheeler_c1955_photo", "chicagology_1638_prairie_photo",
        "hmdb_prairie_lost_houses_1600_1700",
        "glessner_blog_2014_11_elbridge_keith_house", "habs_kimball_house_il_1077",
        "taylor_c1895_kimball_residence_1801", "gatlin_programme_1919_field_jr_plate",
    })
    context["background_massing"] = {
        "id": "south_side_1933", "label": "South Side streets", "confidence": "reconstructed",
        "liberty": "L-1933-fair-neighborhood-routes", "source_ids": survey["source_ids"],
        "color": "#a8674b", "masses": masses,
        "note": "Approximate building volumes from the developed areas on the 1926 USGS survey. Selected 1911 Sanborn outlines survive in the model where the survey shows construction. Lot divisions, continued occupancy, heights, roof forms and facades are uncertain."}


if __name__ == "__main__":
    import sys
    extract(sys.argv[1])
