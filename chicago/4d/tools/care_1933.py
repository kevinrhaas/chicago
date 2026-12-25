"""South Side institutions and industry in July 1933. Sanborn 3/35, 3/87 and 4/83."""
from shapely.geometry import Polygon
from shapely.ops import unary_union


def buildings():
    # Rectangles run CCW starting at the north-west corner. Heights to roof
    # include the upper storey. Unmarked heights use neighbouring floor pitches.
    def part(x0, y0, x1, y1, height, wall):
        return dict(pts=[xy(x0, y1), xy(x0, y0), xy(x1, y0), xy(x1, y1)],
                    height_m=height, style="flat", wall=wall, roof="#554f4e")

    # The 35th Street property line is nearly E-W. Its building was skewed
    # roughly 22 degrees toward the railway. Keep the twin rear wings separate.
    def xy(x, y):
        return [round(2458.55+.926*x-.377*y, 5), round(-6196.09+.377*x+.926*y, 5)]

    buff = "#c4a88c"
    home = dict(id="soldiers_home_1933", custom="south_side_hospital", label="St. Joseph’s Home (former Soldiers’ Home)",
                confidence="reconstructed",
                source_ids=["sanborn_1912_chicago_v4_sheet_83", "sanborn_1950_chicago_v4_sheet_83",
                            "chicago_landmarks_soldiers_home", "chicago_soldiers_home_parcel"],
                note="A home for Civil War veterans became a Catholic home for children. "
                "The older front and rear wings include the 1923 extension. "
                "The light wells, wall heights and window details are approximate.",
                parts=[
                    part(0, -12.7, 11.1, 0, 18.29, buff),
                    part(11.1, -12.7, 18.8, -5.2, 14.3, buff),
                    part(-2.25, -12.7, 0, -2.6, 13.5, buff),
                    part(-12.2, -42.35, -2.25, -1.7, 15, buff),
                    part(4.7, -26.5, 12.6, -12.7, 13.6, buff),
                    part(4.7, -40.5, 12.6, -26.5, 9, buff),
                ])

    # Mercy at Prairie and 26th. Metres from the southwest parcel corner.
    # Retain the old wards and chapel. Later corrected sheets admit dated
    # additions through the X-ray building of 1932, omitting elevated links.
    def xy(x, y):
        return [round(1432+x-.012*y, 5), round(-4551.6+y+.029*x, 5)]

    red, dark, tile = "#90564a", "#804d41", "#a97056"
    mercy = dict(id="mercy_hospital_1933", custom="south_side_hospital", label="Mercy Hospital and nurses’ residence",
                 confidence="reconstructed",
                 source_ids=["sanborn_1911_chicago_v3_sheet_87", "sanborn_1950_chicago_v3_sheet_87",
                             "chicagology_mercy_hospital", "glessner_house_mercy_postcard_c1910", "loc_chicago_white_pages_1932_m_z",
                             "loc_chicago_white_pages_1933_09_lyngd_z"],
                 note="Mercy’s 1869 building, at 26th Street and Calumet Avenue, is drawn from a postcard of about 1910. "
                 "Successive wards, the nurses’ residence, service plant and 1932 X-ray building "
                 "extended the hospital north toward 25th Street. Both directories list the hospital at 2537 Prairie and the club at 2525. The dispensary address changed between 1932 and September 1933. Heights, setbacks and the later wings’ fronts are estimated.",
                 parts=[
                     part(71, 0, 103, 12.5, 19.5, red),
                     part(92.5, 12.5, 102, 23.7, 18.6, red),
                     part(92.5, 23.7, 105, 33, 18.6, red),
                     part(92.5, 33, 102, 40.4, 17, red),
                     part(69.5, 23.7, 92.5, 33, 15.85, red),
                     part(69.5, 33, 90.6, 40, 5, red),
                     part(41.8, .4, 67.5, 12.5, 22.86, dark),
                     part(41.8, 12.5, 50.8, 44, 21.6, dark),
                     part(21.6, .4, 34.9, 38.8, 20.73, red),
                     part(34.9, 5.8, 41.8, 9.5, 18, red),
                     part(67.5, 9.1, 71, 12.5, 18, red),
                     part(5.6, 42, 21.6, 85.5, 21.34, tile),
                     part(21.6, 38.8, 34.8, 56, 20.6, tile),
                     part(87.4, 40.4, 102.3, 84, 23.77, tile),
                     part(102.3, 40.4, 104.3, 51.3, 26.82, tile),
                     part(56, 73, 87.4, 84, 19, tile),
                     part(42.5, 79, 51.8, 96.4, 13, tile),
                     part(6, 116, 24.5, 138.5, 18, dark),
                     part(24.5, 118.5, 51.5, 134, 25, dark),
                     part(59, 117.5, 84, 132.5, 21.94, red),
                     part(59, 101.4, 84, 117.5, 5.5, red),
                     part(61.2, 87, 107.8, 98, 9, red),
                 ])
    # 320 East 21st. Use the calumet_2032 parcel in street_grid/1904.json
    # for the land only. Image 42 of the corrected volume dates the factory
    # to 1920. On the 124 ft frontage the low northern range occupies 1/5,
    # with a stair and lift projecting into it at the Calumet end.
    nw, sw, se, ne = [1476.02, -3558.32], [1476.26, -3596.2], [1530.83, -3595.58], [1530.53, -3557.73]

    def along(a, b, t):
        return [round(x+(y-x)*t, 5) for x, y in zip(a, b)]

    w, e = along(nw, sw, .2), along(ne, se, .2)
    lift = along(w, e, .84)
    tail = along(lift, along(nw, ne, .84), .4)
    head = along(e, ne, .4)

    def factory_part(pts, feet, wall="#9a634b"):
        return dict(pts=pts, height_m=round(feet*.3048, 2), style="flat", wall=wall, roof="#555353")

    factory = dict(id="calumet_factory_1933", label="320 East 21st Street · Calumet Avenue factory",
                   confidence="reconstructed",
                   source_ids=["sanborn_1911_chicago_v3_sheet_28", "sanborn_1911_chicago_v3_sheet_35",
                               "sanborn_1950_chicago_v3_sheet_35"],
                   note="Built in 1920, this eight-storey factory at 2024–2036 South Calumet had a reinforced "
                   "concrete frame, floors and roof behind brick curtain walls. A later insurance map shows "
                   "six wire-glass skylights and an open shipping dock. Their 1933 appearance and the "
                   "window pattern are uncertain.",
                   parts=[factory_part([w, sw, se, e], 110),
                          factory_part([nw, w, lift, tail, head, ne], 20),
                          factory_part([tail, lift, e, head], 110)])
    # Only the north 123 feet of prairie_2000. The sheet calls this
    # 1922 reinforced-concrete building 100 feet high, the stair and
    # elevator head 112 feet. The corrected names are undated.
    cullerton = dict(id="cullerton_block_1933", label="221–237 East Cullerton Street · factory",
                     confidence="reconstructed",
                     source_ids=["sanborn_1911_chicago_v3_sheet_35", "sanborn_1950_chicago_v3_sheet_35"],
                     note="An eight-storey factory built in 1922 turned the corner at 2000–2010 South Prairie. "
                     "A later insurance map records brick walls, a reinforced concrete frame, four wire-glass "
                     "roof lights and a gravity tank for the sprinklers. The tank supports and window pattern "
                     "are estimates.",
                     parts=[factory_part([[1340.53, -3482.84], [1340.73, -3520.36],
                                          [1394.84, -3519.79], [1394.5, -3482.3]], 100, "#af805f")])
    from indiana_1933 import indiana_buildings
    return [home, mercy, factory, cullerton, *indiana_buildings()]


def install(context):
    sites = buildings()
    south = next(d for d in context["fair_districts"] if d["district"] == "south")
    south["buildings"].extend(sites)
    context["source_ids"] = sorted(set(context["source_ids"]).union(*(s["source_ids"] for s in sites)))
    # Reserve the open courts, as well as the building fabric, against infill.
    courts = unary_union([unary_union([Polygon(p["pts"]) for p in s["parts"]]).convex_hull for s in sites])
    import south_landmarks_1933  # T-4401: photographed South Side landmarks.
    return unary_union([courts, south_landmarks_1933.install(context)])
