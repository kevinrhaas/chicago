#!/usr/bin/env python3
"""T-4233. Check July 1 fair evidence without treating a map as an opening record."""
import argparse
from datetime import date, datetime
from functools import lru_cache
import json
from pathlib import Path
import re

DATA = Path(__file__).resolve().parents[1] / "data"
# These particular editions underpin the traced district footprints. A photograph
# of the 1934 fair can illustrate a comparison but cannot take their place.
PLANS = {"1893": ("union_news_jackson_park_1893", "1893"),
         "1933": ("sanborn_1933_century_progress", "April 1933")}
GUIDES = {"1893": "flinn_1893_official_guide", "1933": "century_of_progress_1933_official_guide"}
# T-4427. Small 1893 attractions placed by a dated 1893-94 source other than
# the Union News plan, which draws no footprint for them: Rand McNally's
# Handbook map squares (the model Eiffel Tower, F-6) and Barrett's account of
# the Ferris Wheel's plant, 700 ft from the wheel and outside the grounds. Each
# still needs a period description of the thing itself.
PLACED_1893 = {
    "eiffel_model": ("rand_mcnally_1893_exposition_handbook", "flinn_1893_official_guide"),
    "ferris_power_house": ("barrett_1894_electricity", "tribune_ferris_wheel_1893"),
}
# T-4661. Small Midway buildings and stands that the April 1933 plan ("From Plans")
# does not draw and the 1933 pictures of the finished fair do. Each is placed and
# measured through a solved camera in SOUTH-MIDWAY.md and needs the picture it is in.
PLACED_1933 = {
    "midway_sheds_1933": ("loc_midway_amusement_1933", "koss_century_progress_panorama_1933"),
    "midway_ring_1933": ("loc_midway_amusement_1933",),
    "midway_show_annex_1933": ("loc_midway_amusement_1933",),
    "circle_swing_1933": ("koss_century_progress_panorama_1933",),
    "midway_drive_stands_1933": ("koss_century_progress_panorama_1933",),
}
PLACED = {"1893": PLACED_1893, "1933": PLACED_1933}


# These buildings lie outside the exposition plan. Require the reviewed
# neighbourhood sheets in pairs. The corrected sheets supply construction
# annotations, not a licence to backdate all of the 1950 footprints. See
# STRUCTURES.md for the directory checks and the excluded later additions.
SHEET_27 = {"sanborn_1911_chicago_v3_sheet_27": "1911", "sanborn_1950_chicago_v3_sheet_27": "1950"}
OFFSITE_1933 = {
    "western_bank_note_1933": {
        **SHEET_27,
        "loc_chicago_white_pages_1932_m_z": "1932",
        "loc_chicago_white_pages_1933_09_lyngd_z": "1933-09",
    },
    "indiana_service_1933": SHEET_27,
    "indiana_lofts_1933": SHEET_27,
    "e18th_flats_1933": SHEET_27,
    "soldiers_home_1933": {
        "sanborn_1912_chicago_v4_sheet_83": "1912",
        "sanborn_1950_chicago_v4_sheet_83": "1950",
        "chicago_landmarks_soldiers_home": None,
        "chicago_soldiers_home_parcel": None,
    },
    "mercy_hospital_1933": {
        "sanborn_1911_chicago_v3_sheet_87": "1911",
        "sanborn_1950_chicago_v3_sheet_87": "1950",
        "chicagology_mercy_hospital": None,
        "glessner_house_mercy_postcard_c1910": "c. 1910",
        "loc_chicago_white_pages_1932_m_z": "1932",
        "loc_chicago_white_pages_1933_09_lyngd_z": "1933-09",
    },
    "calumet_factory_1933": {
        "sanborn_1911_chicago_v3_sheet_28": "1911",
        "sanborn_1911_chicago_v3_sheet_35": "1911",
        "sanborn_1950_chicago_v3_sheet_35": "1950",
    },
    "cullerton_block_1933": {
        "sanborn_1911_chicago_v3_sheet_35": "1911",
        "sanborn_1950_chicago_v3_sheet_35": "1950",
    },
}


def read(path):
    return json.loads((DATA / path).read_text(encoding="utf-8"))


@lru_cache(maxsize=None)
def evidence(key):
    record = read(f"sources/{key}.json")
    if record["id"] != key or not record.get("verified"):
        raise ValueError(f"Unverified date evidence: {key}")
    return record["date"]


def later_source(value, target):
    """Only reject an unambiguously later day, month or year.

    Ranges, undated prints and recollections require a separate reading.
    """
    value = value.strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return date.fromisoformat(value) > target
    if re.fullmatch(r"\d{4}", value):
        return int(value) > target.year
    if re.fullmatch(r"[A-Za-z]+ \d{4}", value):
        try:
            return datetime.strptime(value, "%B %Y").date() > target
        except ValueError:
            pass
    return False


def check_site(year, site, target):
    key, label = site["id"], site["label"]
    if year == "1933" and site.get("custom") == "south_side_landmark":
        # T-4401. City landmarks outside the fair, dated by their National
        # Register forms; the photographs of surviving fabric are later.
        from south_landmarks_1933 import BUILT
        if BUILT.get(key, 9999) > target.year:
            raise ValueError(f"{key}: no construction date before {target}")
        for source in site["source_ids"]:
            if not read(f"sources/{source}.json").get("verified"):
                raise ValueError(f"{key}: unverified source {source}")
        if key == "victory_monument_1933" and max(p["height_m"] for p in site["parts"]) > 9:
            raise ValueError("The Victory Monument's soldier was added in 1936")
    elif year == "1933" and key in OFFSITE_1933:
        if site["confidence"] != "reconstructed" or set(site["source_ids"]) != set(OFFSITE_1933[key]):
            raise ValueError(f"{key}: review the neighbourhood reconstruction and its sources")
        for source, edition in OFFSITE_1933[key].items():
            record = read(f"sources/{source}.json")
            if record["id"] != source or not record.get("verified") or record.get("date") != edition:
                raise ValueError(f"{key}: review changed evidence for {source}")
    else:
        if key in PLACED[year]:
            require(site, *PLACED[year][key])
        elif PLANS[year][0] not in site["source_ids"]:
            raise ValueError(f"{key}: review footprint against the {year} plan")
        for source in site["source_ids"]:
            when = evidence(source)
            if later_source(when, target):
                # Publication dates for reviewed comparative evidence. None of
                # these establishes opening on July 1. Keep the mapped footprint
                # and require independent period controls for the later details.
                if year == "1893" and (source, when) == ("werner_1894_fair_photographs", "1894") and key in {
                    "state_" + state for state in (
                        "joint_territorial arkansas california colorado connecticut delaware florida louisiana "
                        "idaho indiana iowa kansas kentucky maine massachusetts maryland michigan minnesota "
                        "missouri nebraska montana new_hampshire new_jersey north_dakota ohio rhode_island "
                        "south_dakota texas utah vermont virginia washington west_virginia wisconsin"
                    ).split()
                }:
                    # State pavilion elevations, see STATE-PAVILIONS.md.
                    if site["confidence"] != "reconstructed":
                        require(site, GUIDES[year])
                elif year == "1893" and (key, source, when) == (
                        "foreign_sweden", "swedish_norwegian_flag_circular_1899", "1899"):
                    require(site, "official_views_columbian_1893", "official_directory_columbian_1893")
                elif year == "1893" and (source, when) == ("higinbotham_1898_fair_report", "1898") and key in {
                    "ferris_wheel", "midway_16", "midway_37", "midway_30", "midway_11",
                    "midway_5", "midway_26", "midway_34", "eiffel_model",
                }:
                    require(site, "tribune_ferris_wheel_1893" if key == "ferris_wheel" else GUIDES[year])
                elif (year, key, source, when) == ("1893", "ferris_power_house", "barrett_1894_electricity", "1894"):
                    # T-4427. Barrett's report of the 1893 installations describes the
                    # plant that lit and drove the wheel; the wheel ran from June 21.
                    require(site, "tribune_ferris_wheel_1893")
                elif (year, key, source, when) == ("1933", "sky_ride_1933", "lohr_fair_management_sky_ride", "1952"):
                    # Engineering account for the cars and return track only. See SKY-SERVICE.md.
                    require(site, GUIDES[year])
                    require(site, "kaufmann_fabry_century_progress_panorama_1933")
                elif (year, key, source, when) == ("1933", "hall_of_science_1933", "lohr_fair_management_sky_ride", "1952"):
                    # T-4673. Lohr pp. 189–190 covers ambulance operations across
                    # both seasons. Bartley p. 8 places the hospital here in June
                    # 1933. Neither fixes an entrance or parking bay. See EMERGENCY-CARE.md.
                    require(site, PLANS[year][0], GUIDES[year], "century_progress_visitor_guide_june_1933")
                elif (year, key, source, when) == ("1933", "gate_23rd_1933", "lohr_fair_management_sky_ride", "1952"):
                    # T-4712. Lohr pp. 167 and 246 describes pay stations across
                    # both seasons. The photographed arrow suggests a direction
                    # only. Keep the gate on 1933 evidence. See PAY-TELEPHONES.md.
                    require(site, PLANS[year][0], GUIDES[year], "kaufmann_fabry_century_progress_panorama_1933")
                    if site["confidence"] != "reconstructed":
                        raise ValueError(f"{key}: the pay booths have no confirmed July 1 location")
                elif (year, key, source, when) == ("1933", "general_exhibits", "lohr_fair_management_sky_ride", "1952"):
                    # T-4665. Lohr p. 191 identifies the receiving office and
                    # triplicate ticket only. The 1933 guide p. 145 corroborates
                    # booth intake. Keep the building on the April plan.
                    require(site, PLANS[year][0], GUIDES[year])
                elif (year, key, source, when) == (
                        "1893", "service_building", "johnson_1897_columbian_exposition_v1", "1897"):
                    # T-4954. The fair's official history prints two photographs of the building
                    # taken while it was in use. Its outline and place stay with the plan.
                    require(site, PLANS[year][0])
                elif (year, key, source, when) == ("1933", "leif_eriksen_concession", "lohr_fair_management_sky_ride", "1952"):
                    # Lohr names and describes the Cactus Pergola only; the footprint
                    # and its 50 ft height stay with the April 1933 plan. See LAWNS.md.
                    require(site, PLANS[year][0])
                elif (year, key, source, when) == (
                        "1933", "travel_and_transport", "popular_mechanics_1934_06_travel_transport", "1934"):
                    # T-4661. A second-season colour plate, for the dome's heights, towers and
                    # shades only. The footprint and the design stay with the plan and the guide.
                    require(site, PLANS[year][0], GUIDES[year])
                elif (year, key, source, when) != ("1933", "time_fortune_1933", "kf_time_fortune_1933", "1934"):
                    raise ValueError(f"{key}: review {source} ({when}) as later evidence for {target}")
    if year == "1933":
        # Distinguish Ford's new pavilion from the 1933 glass exhibits and cars.
        for text in (key, label):
            name = re.sub(r"[^a-z0-9]+", " ", text.lower())
            if re.search(r"\b1934\b|\bford (?:motor company |exposition )?(?:building|pavilion|rotunda)\b", name):
                raise ValueError(f"{key}: second-season exhibit in the July 1933 scene")
    if set(site["source_ids"]) == {PLANS[year][0]} and site["confidence"] != "reconstructed":
        raise ValueError(f"{key}: plan alone does not confirm construction")


def require(site, *sources):
    missing = set(sources).difference(site["source_ids"])
    if missing:
        raise ValueError(f"{site['id']}: missing period evidence {sorted(missing)}")


def check_details(year, sites, target):
    guide = GUIDES[year]
    if year == "1893":
        # Scientific American, July 1 (inaugural rides), and the dated fire
        # photographs linked in JULY-FIRST.md. A publication date alone
        # cannot establish the start of wheel operation.
        if target < date(1893, 6, 21):
            raise ValueError("Ferris Wheel inaugural rides were June 21")
        if target >= date(1893, 7, 10):
            raise ValueError("Revisit the intact Cold Storage model after the July 10 fire")
        # Flinn p. 49 distinguishes the scheduled show from its sheds.
        require(sites["stock_sheds_1"], guide)
        if target < date(1893, 8, 21) and "August 21" not in read(
                "traces/fairgrounds/1893/exhibits.json")["stock_sheds_1"][0]:
            raise ValueError("Retain the later livestock show date at the July stock yards")
        cold = sites["cold_storage_house"]
        require(cold, guide)
        roofs = [p["height_m"] for p in cold["parts"] if not p.get("base_m") and p["style"] != "tower"]
        if not roofs or not any(p["style"] == "tower" and
                                0 < p.get("base_m", 0) <= max(roofs) < p["height_m"]
                                for p in cold["parts"]):
            raise ValueError("Cold Storage needs its pre-fire roof and observatory")
        require(sites["ferris_wheel"], "tribune_ferris_wheel_1893")
        if date.fromisoformat(evidence("tribune_ferris_wheel_1893")) > target:
            raise ValueError("Wheel dimensions need the pre-July Tribune account")
    else:
        # Book of the Fair, “Special Events”, first paragraph.
        if target < date(1933, 5, 27):
            raise ValueError("The fair gates opened on May 27, 1933")
        require(sites["sky_ride_1933"], guide)
        require(sites["travel_rail_exhibit_1933"], guide)
        covers = ("time_fdr_1933", "time_hirohito_1932")
        require(sites["time_fortune_1933"], guide, *covers, "fortune_covers_1932")
        if any(date.fromisoformat(evidence(key)) > target for key in covers):
            raise ValueError("TIME issue postdates the fair scene")
        if evidence("fortune_covers_1932") != "July and August 1932":
            raise ValueError("Review the two Fortune sign illustrations")


def check_photos():
    # These prints were published in 1934 or catalogued across both seasons.
    # The exposure dates are unknown. Leave them available for comparison.
    photos = {p["id"]: p for p in read("traces/fairgrounds/1933/photos.json")}
    for key in ("sinclair-official", "tavern-official", "time-fortune-official", "nby-2768", "nby-2791",
                "nby-2837", "nby-2851"):
        plate = photos[key]
        if plate.get("years") == [1933, 1933] or "1934" not in plate.get("date_note", ""):
            raise ValueError(f"{key}: retain the uncertain exposure date and 1934 caveat")


def check(scene_id, show_sites):
    year = scene_id[:4]
    target = date(int(year), 7, 1)
    scene = read(f"scenes/{scene_id}.json")
    context = read(f"context/{scene_id}.json")
    if scene["target_date"] != target.isoformat() or context["date"] != target.isoformat():
        raise ValueError(f"{scene_id}: scene and context must both represent {target}")
    if scene_id.startswith("1893_"):
        return
    plan, edition = PLANS[year]
    if evidence(plan) != edition or evidence(GUIDES[year]) != year:
        raise ValueError(f"{year}: review changed plan or guide edition")
    sites = {context["fair_landmark"]["id"]: context["fair_landmark"]}
    for district in context["fair_districts"]:
        if str(district["year"]) != year:
            raise ValueError(f"Wrong fair year for {district['district']}")
        for site in district["buildings"]:
            sites[site["id"]] = site
    for site in sites.values():
        check_site(year, site, target)
    check_details(year, sites, target)
    plan_only = sorted(key for key, site in sites.items() if len(set(site["source_ids"])) == 1)
    print(f"{target}: {len(sites)} mapped sites including the landmark, "
          f"{len(plan_only)} citing only the plan. Opening status requires separate evidence.")
    if show_sites:
        print("\n".join(plan_only))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--list-plan-only", action="store_true", help="Print the sites needing corroboration")
    args = parser.parse_args()
    for scene_id in ("1893", "1893_downtown", "1893_englewood", "1893_ashland", "1893_stock_yards", "1893_north_side", "1933"):
        check(scene_id, args.list_plan_only)
    check_photos()
