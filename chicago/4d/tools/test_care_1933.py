"""Check July 1933 institution and factory placement on the compiled grid."""
import json
from pathlib import Path
from shapely.geometry import LineString, Polygon, box
from shapely.affinity import rotate
from shapely.ops import unary_union
from care_1933 import buildings
from indiana_1933 import indiana_buildings
from fair_survivals_1933 import reserve_geometry


def check():
    root = Path(__file__).resolve().parents[1] / "data"
    ctx = json.loads((root/"context/1933.json").read_text())
    sites = {s["id"]:s for d in ctx["fair_districts"] for s in d["buildings"]}
    rails = ctx["rail_yards"]
    roads = [(LineString((row[:2],row[2:4])), batch["width_m"]/2+2.2, row[4])
             for batch in ctx["batches"] for row in batch["rows"]]
    end = [r for r,_,route in roads if route=="south_side_24"][-1]
    infill = []
    for m in ctx["background_massing"]["masses"]:
        x,y,w,d = m["e"],m["n"],m["w"]/2,m["d"]/2
        infill.append(rotate(box(x-w,y-d,x+w,y+d),-m["bearing_deg"]))
    lots = {p["id"]: p for p in json.loads((root/"street_grid/1904.json").read_text())["parcels"]}
    reused = {h["id"]: reserve_geometry(h, root) for h in ctx["reused_structures"]}
    factories = {"calumet_factory_1933": ("calumet_2032", [33.53, 6.1, 33.53]),
                 "cullerton_block_1933": ("prairie_2000", [30.48])}
    indiana = {b["id"] for b in indiana_buildings()}
    assert indiana == {"western_bank_note_1933", "indiana_service_1933", "indiana_lofts_1933", "e18th_flats_1933"}
    for s in buildings():
        assert sites[s["id"]]==s
        assert all((root/"sources"/(k+".json")).exists() for k in s["source_ids"])
        parts = [Polygon(p["pts"]) for p in s["parts"]]
        assert all(g.is_valid and g.exterior.is_ccw for g in parts)
        plan = unary_union(parts)
        assert abs(plan.area-sum(p.area for p in parts))<.001
        assert box(1100,-7140,3620,-1960).contains(plan)
        assert not any(g.intersects(plan.convex_hull) for g in infill)
        assert all(plan.distance(r)>=margin for r,margin,_ in roads)
        assert all(plan.distance(LineString(g["line"]))>=g["count"]*rails["pitch_m"]/2+3
                   for g in rails["groups"])
        assert all(plan.distance(Polygon(r))>1 for r in rails["ballast"])
        if s["id"] in indiana:
            assert all(plan.distance(house) > 1.7 for house in reused.values())
            assert {"sanborn_1911_chicago_v3_sheet_27", "sanborn_1950_chicago_v3_sheet_27"} <= set(s["source_ids"])
            if s["id"] == "indiana_lofts_1933":
                assert plan.distance(reused["house_1813_indiana_coach_house"]) < 1.8
            if s["id"] == "western_bank_note_1933":
                assert [p["height_m"] for p in s["parts"]] == [20.12, 4.88, 12.19, 14.63]
                assert {"loc_chicago_white_pages_1932_m_z", "loc_chicago_white_pages_1933_09_lyngd_z"} <= set(s["source_ids"])
        if s["id"] in factories:
            parcel, heights = factories[s["id"]]
            land = Polygon(lots[parcel]["polygon_local_m"])
            assert land.buffer(.01).covers(plan)
            assert [p["height_m"] for p in s["parts"]] == heights
            assert all(plan.distance(house) > 5 for house in reused.values())
            assert "sanborn_1950_chicago_v3_sheet_35" in s["source_ids"]
            if parcel == "calumet_2032":
                assert abs(land.area-plan.area) < .01
                assert 8 < plan.distance(reused["wheeler_kohn_house_2018_calumet"]) < 9
            else:
                assert .61 < plan.area/land.area < .62
        if s["id"]=="soldiers_home_1933":
            assert 8<end.distance(plan)<15
            assert min(g.distance(end) for g in infill)>7.45
        print(s["id"],len(parts),"parts,",round(plan.area),"square metres,",
              round(min(plan.distance(r) for r,_,_ in roads),2),"m to nearest mapped street centre")


if __name__=="__main__":
    check()
