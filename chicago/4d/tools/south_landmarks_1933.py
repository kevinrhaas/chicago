"""South Side landmarks standing on 1 July 1933 (T-4401).

Plans come from the City of Chicago Building Footprints (syp8-uezg),
projected to EPSG:26916 minus (447072.7, 4637395.8) as in MIDCITY.md, then
nudged where needed so each front clears the project's drawn street.
renderers/web/js/south-landmarks-1933.js draws each one from its
photographs; docs/RESEARCH/worlds-fairs/1933/SOUTH-LANDMARKS.md names them.
Heights are estimated from the recorded storey counts and the photographs.
"""
from shapely.geometry import Polygon
from shapely.ops import unary_union

FOOTPRINTS = "chicago_building_footprints_2026"
# Year each one was finished, from its National Register form (Olivet:
# Preservation Chicago). The later photographs show surviving fabric; these
# dates are what put each building in the July 1933 scene.
BUILT = {"lakeside_press_1933": 1929, "eighth_regiment_armory_1933": 1915, "overton_hygienic_1933": 1923,
         "chicago_bee_1933": 1931, "quinn_chapel_1933": 1892, "olivet_baptist_1933": 1876,
         "victory_monument_1933": 1928, "chicago_coliseum_1933": 1900, "binga_arcade_1933": 1929,
         # Michael Reese: the latest date printed on each building's 1933 parts (the 1911 sheet for the rest).
         "michael_reese_hospital_1933": 1907, "reese_surgical_building_1933": 1927, "reese_nurses_school_1933": 1930,
         "reese_dispensary_1933": 1928, "reese_hahnemann_home_1933": 1911, "reese_power_house_1933": 1911,
         "sarah_morris_hospital_1933": 1911, "meyer_house_1933": 1925}


def ccw(pts):
    return pts if Polygon(pts).exterior.is_ccw else pts[::-1]


def rect(e0, n0, e1, n1):
    return ccw([[e0, n0], [e1, n0], [e1, n1], [e0, n1]])


def part(pts, height, wall, roof="#4f4b48", **extra):
    return dict(pts=ccw([[round(e, 2), round(n, 2)] for e, n in pts]), height_m=height,
                style="flat", wall=wall, roof=roof, **extra)


def buildings():
    custom = "south_side_landmark"
    lakeside = dict(
        id="lakeside_press_1933", custom=custom, confidence="inferred",
        label="R. R. Donnelley & Sons, Lakeside Press Calumet plant",
        source_ids=[FOOTPRINTS, "nrhp_calumet_plant_donnelley_1983", "commons_calumet_plant_photos_2008",
                    "chicagology_donnelley_aerial_1935"],
        note="The printers of the Lakeside Press filled this whole block between 21st and 22nd Streets "
        "from 1912 to 1929. Howard Van Doren Shaw designed the north and east sections; the west and "
        "south sections, the fourteen-storey corner tower and the main entrance on 22nd Street were "
        "finished in 1929 under Charles Z. Klauder. Red brick piers rise eight storeys over a limestone "
        "ground floor carved with old printers' marks. Storey heights and the tower crown are estimated.",
        parts=[part([[1552.1, -3744.3], [1642.2, -3742.2], [1642.0, -3723.6], [1659.4, -3723.4],
                     [1625.0, -3614.7], [1551.2, -3615.4]], 37.5, "#8a4a3c", "#5d5754"),
               part([[1642.2, -3742.2], [1660.6, -3741.7], [1659.4, -3723.4], [1642.0, -3723.6]],
                    62.0, "#86473a", "#5d5754")])
    armory = dict(
        id="eighth_regiment_armory_1933", custom=custom, confidence="inferred",
        label="Eighth Regiment Armory",
        source_ids=[FOOTPRINTS, "nrhp_eighth_regiment_armory_1986", "commons_eighth_regiment_armory_1915"],
        note="Built in 1914–15 for the Eighth Regiment of the Illinois National Guard, the only regiment "
        "in the country commanded entirely by Black officers. It fought in France in 1918 as the 370th "
        "Infantry, and in 1922 Forest Avenue was renamed for Lt. George L. Giles, killed in action. "
        "Brown brick and Bedford stone front along Giles Avenue. The drill hall, trussed across nearly "
        "the full depth of the building, shows its plain gable end and fire escape to the south in the "
        "1915 photograph; how far north it runs, the plan of the rooms beside it and the heights are "
        "estimated.",
        parts=[part(rect(1511.2, -6280.3, 1549.0, -6235.3), 15.6, "#6e4a38"),
               part(rect(1511.2, -6310.7, 1515.4, -6280.3), 15.6, "#6e4a38"),
               part(rect(1515.4, -6310.7, 1549.0, -6280.3), 17.0, "#b9a98e", "#555150")])
    overton = dict(
        id="overton_hygienic_1933", custom=custom, confidence="attested",
        label="Overton Hygienic Building",
        source_ids=[FOOTPRINTS, "nrhp_overton_hygienic_1986", "commons_overton_hygienic_2008"],
        note="Anthony Overton built this four-storey office building in 1922–23 for his Overton Hygienic "
        "cosmetics company and his Douglass National Bank, which failed in 1932. Z. Erol Smith faced it in "
        "wire-cut brick and white terra cotta; the brick is drawn red-brown as in the 2008 photograph, "
        "though the NR form calls it yellow-brown. In July 1933 the Overton company was moving to the new "
        "Chicago Bee Building down the block. Storefront details are estimated.",
        parts=[part(rect(917.3, -6434.3, 938.8, -6394.9), 17.0, "#7c3b2e")])
    bee = dict(
        id="chicago_bee_1933", custom=custom, confidence="inferred",
        label="Chicago Bee Building",
        source_ids=[FOOTPRINTS, "nrhp_chicago_bee_1986", "commons_chicago_bee_2007"],
        note="Built 1929–31 for Anthony Overton's newspaper, the Chicago Bee, with shops below and offices "
        "and flats above. Its Art Deco front is glazed terra cotta in pale and dark green, black and "
        "gold. The plain brick building at the south end shares the city footprint; its 1933 "
        "form is estimated.",
        parts=[part([[918.9, -6526.5], [918.5, -6503.6], [932.0, -6503.4], [932.1, -6526.5]], 13.2, "#c9dcc0"),
               part([[918.9, -6533.95], [918.9, -6526.5], [932.1, -6526.5], [932.1, -6533.6]], 9.5, "#8b4a3a"),
               part([[932.1, -6533.6], [932.1, -6518.4], [955.5, -6518.2], [955.75, -6533.45]], 8.0, "#8b4a3a")])
    quinn = dict(
        id="quinn_chapel_1933", custom=custom, confidence="attested",
        label="Quinn Chapel A.M.E. Church",
        source_ids=[FOOTPRINTS, "nrhp_quinn_chapel_1979", "commons_quinn_chapel_2013"],
        note="Chicago's oldest Black congregation, founded in 1844 and a station of the Underground "
        "Railroad, built this rusticated stone church at 24th and Wabash in 1891–92 to Henry F. "
        "Starbuck's design. It has hardly changed since. Heights are read from photographs; the south and "
        "east sides are estimated.",
        parts=[part(rect(1029.8, -4198.9, 1057.5, -4176.1), 12.3, "#9d9586", "#3b3e43"),
               part(rect(1021.8, -4183.6, 1029.8, -4176.1), 26.3, "#9d9586", "#3b3e43"),
               part(rect(1023.0, -4198.9, 1029.8, -4183.6), 20.1, "#9d9586", "#3b3e43")])
    olivet = dict(
        id="olivet_baptist_1933", custom=custom, confidence="attested",
        label="Olivet Baptist Church",
        source_ids=[FOOTPRINTS, "negro_in_chicago_1922_olivet", "preservation_chicago_olivet", "olivet_corner_1942"],
        note="Built in 1874–76 as First Baptist Church and bought by Olivet in 1918, when it was the "
        "largest Black congregation in Chicago. Rock-faced Joliet limestone with sandstone trim. The steeple, "
        "about 160 feet high, still stood in a photograph of May 1942. Other heights are read from "
        "photographs; the south and east sides are estimated.",
        parts=[part(rect(1715.0, -5419.2, 1755.6, -5387.2), 12.8, "#aba08a", "#3d3f44"),
               part(rect(1706.6, -5395.0, 1715.0, -5386.4), 20.7, "#aba08a", "#3d3f44"),
               part(rect(1706.6, -5419.2, 1715.0, -5395.0), 15.0, "#aba08a", "#3d3f44")])
    victory = dict(
        id="victory_monument_1933", custom=custom, confidence="inferred",
        label="Victory Monument",
        source_ids=["nrhp_victory_sculpture_1986", "commons_victory_monument_2007"],
        note="Dedicated in 1928 to the Eighth Regiment's men who served in France, on the boulevard "
        "parkway just south of 35th Street. Leonard Crunelle's bronze reliefs are set in a granite "
        "drum by John A. Nyden. The soldier on top was added in 1936, so in 1933 the drum ends at "
        "its carved cap. The size is estimated from photographs.",
        parts=[part([[1690 + 3.1 * c, -6212 + 3.1 * s] for c, s in
                     ((1, 0), (.707, .707), (0, 1), (-.707, .707), (-1, 0), (-.707, -.707), (0, -1), (.707, -.707))],
                    8.8, "#d8d4c8", "#cfcabd")])
    # T-4421. The Coliseum, from the 1911 Sanborn sheet (vol. 3 sheet 12): laid out
    # along the drawn Wabash Avenue, its front on the east line of the 100 ft street,
    # the hall's north wall 146.5 m south of the south line of 14th Street.
    def wabash(a, b):
        # a metres south along the drawn Wabash centreline, b metres east of the front.
        return [round(1012.946 + a * 0.013474 + b * 0.999909, 2),
                round(-2690.095 - a * 0.999909 + b * 0.013474, 2)]

    def strip(a0, a1, b0, b1):
        return [wabash(a0, b0), wabash(a1, b0), wabash(a1, b1), wabash(a0, b1)]
    coliseum = dict(
        id="chicago_coliseum_1933", custom=custom, confidence="attested",
        label="Chicago Coliseum",
        source_ids=["sanborn_1911_chicago_v3_sheet_12", "commons_chicago_coliseum_lawrence_c1906",
                    "wikipedia_chicago_coliseum"],
        note="Opened in 1900 on Wabash Avenue between 14th and 16th Streets, Chicago's great hall for "
        "conventions, automobile shows, bicycle races and boxing; the Republican national conventions "
        "of 1904 to 1920 met here, and the Black Hawks played hockey here until 1932. Its castellated "
        "rock-faced front, with round towers and the arched entrance, was the wall of the Libby Prison "
        "war museum, kept when the hall was built behind it. Plan from the 1911 Sanborn "
        "sheet; the heights of the front, its towers, the hall's windows and roof read through a "
        "camera solved on the George R. Lawrence photograph, which shows the roof's glazed ridge about "
        "five metres higher than the sheet's 65 feet. The colours are estimated (the photograph is black "
        "and white). The hall closed in 1971 and was pulled down from 1982.",
        parts=[part(strip(0, 92.4, 0, 4.0), 5.95, "#8d877b", "#6f6a62"),
               part(strip(0, 92.4, 4.0, 52.0), 24.9, "#8a5a45", "#4d4f52"),
               part(strip(92.4, 114.9, 0, 51.8), 12.2, "#875a46", "#4f4b48"),
               part(strip(114.9, 123.4, 0, 51.8), 6.1, "#7f5644", "#4f4b48")])
    # T-4426. The Binga State Bank and the Binga Arcade, from the 1950 Sanborn sheet (vol. 4
    # sheet 76): the arcade's corner on the building lines of the drawn 100 ft State Street and
    # 66 ft 35th Street; a metres west along 35th, b metres north.
    def corner(a, b):
        return [round(886.2 - a, 2), round(-6172.9 + b, 2)]
    binga = dict(
        id="binga_arcade_1933", custom=custom, confidence="attested",
        label="Binga Arcade and Binga State Bank",
        source_ids=["sanborn_1950_chicago_v4_sheet_76", "iit_binga_arcade_arf_offices"],
        note="Jesse Binga, the banker of the Black Belt, built the Binga State Bank at 3452 South State in "
        "1924 and the five-storey Binga Arcade on the corner of 35th Street in 1929, with shops along 35th, "
        "an arcade behind them, offices above and a ballroom on the top floor. The bank failed in July 1930 "
        "and Binga was jailed; in 1933 the arcade still stood at the heart of Bronzeville. The pale terra cotta "
        "fronts, their round-headed street bays and the bank's columned stone front follow photographs taken "
        "after the Armour Research Foundation bought them; plan and storeys from a later insurance map. "
        "The colours are estimated. The arcade was pulled down in 1965.",
        parts=[part([corner(0, 0), corner(0, 15.85), corner(38.1, 15.85), corner(38.1, 0)], 21.0, "#d8d1c1", "#5a5550"),
               part([corner(0, 15.85), corner(0, 22.85), corner(9.1, 22.85), corner(9.1, 15.85)], 10.4, "#cfc6b2", "#5a5550"),
               part([corner(9.1, 15.85), corner(9.1, 22.85), corner(38.1, 22.85), corner(38.1, 15.85)], 5.2, "#7a5442", "#5a5550")])
    return [lakeside, armory, overton, bee, quinn, olivet, victory, coliseum, binga, *reese()]


# Michael Reese Hospital on 1 July 1933 (gaps-3b). The 1950 Sanborn sheet (vol. 3 sheet 128)
# prints when most buildings went up; what it leaves undated is taken from the 1911 edition of
# the same sheet. Each scan is laid on the model by the north-east corner of Cottage Grove and
# 29th (the building lines of the drawn 66 ft streets), turned so 29th Street runs east-west, at
# the sheets' 50 ft to the inch (6 scan pixels a foot).
def sheet_xf(p0, turn_deg):
    from math import cos, radians, sin
    c, s, k = cos(radians(turn_deg)), sin(radians(turn_deg)), .3048 / 6

    def xf(x, y):
        de, dn = (x - p0[0]) * k, -(y - p0[1]) * k
        return [round(1822.1 + c * de - s * dn, 2), round(-4955.7 + s * de + c * dn, 2)]
    return xf


S1950 = sheet_xf((1380, 5375), -.38)   # file 01790_03_1950-0128
S1911 = sheet_xf((1325, 5317), .32)    # file 01790_03_1911-0128
REESE_1950 = "sanborn_1950_chicago_v3_sheet_128"
REESE_1911 = "sanborn_1911_chicago_v3_sheet_128"


def reese():
    from shapely.geometry import Polygon as P
    custom = "south_side_landmark"

    def traced(xf, px, storeys, height, wall, roof="#55514c", **extra):
        return part([xf(x, y) for x, y in px], height, wall, roof, storeys=storeys, **extra)

    main_px = [(2623, 4233), (2937, 4233), (2997, 4457), (3150, 4577), (3203, 4577), (3237, 4677), (3497, 4303),
               (3743, 4483), (3537, 4763), (3603, 4870), (3757, 5023), (4123, 5027), (4207, 5333), (3447, 5333),
               (3447, 5200), (3413, 5193), (3423, 5155), (3277, 4977), (2997, 4837), (2957, 4830), (2823, 4870)]
    main = dict(
        id="michael_reese_hospital_1933", custom=custom, confidence="inferred",
        label="Michael Reese Hospital",
        source_ids=[REESE_1911, REESE_1950, "loc_teich_michael_reese_1950"],
        note="Michael Reese Hospital was opened in 1881 at 29th Street and Groveland (later Ellis) Avenue "
        "with money left by the real-estate man Michael Reese, for patients of every creed. Its main building, "
        "put up in 1905–07 to designs by Richard E. Schmidt, was a long fireproof block of brick and tile, six "
        "storeys with sun rooms on the roof, its wings fanning out from a central spine. Plan and storeys from "
        "the 1911 and 1950 insurance maps; its fronts follow a Curt Teich postcard of about 1950, and the brick's colour is estimated.",
        parts=[traced(S1911, main_px, 6, 26.0, "#a3856a")])
    surgical = dict(
        id="reese_surgical_building_1933", custom=custom, confidence="inferred",
        label="Michael Reese Hospital, Surgical Building",
        source_ids=[REESE_1950],
        note="The surgical building east of the main hospital, of reinforced concrete with brick walls, "
        "built in 1925–27. Plan and storeys from a later insurance map; the fronts are estimated.",
        parts=[part([[e, n] for e, n in P([S1950(x, y) for x, y in [(3995, 4810), (4560, 4810), (4600, 5110), (3995, 5110)]])
                     .difference(P([S1911(x, y) for x, y in main_px]).buffer(.3, join_style="mitre")).simplify(.05).exterior.coords[:-1]],
                    14.0, "#a27257", "#55514c", storeys=3)])
    school = dict(
        id="reese_nurses_school_1933", custom=custom, confidence="inferred",
        label="Michael Reese Hospital Training School for Nurses",
        source_ids=[REESE_1950],
        note="The nurses' school and residence west of Ellis Avenue: a seven-storey block of reinforced "
        "concrete with brick curtain walls, built in 1923, and an eight-storey wing up to 28th Street with "
        "an auditorium beside it, built in 1930. Plan and storeys from a later insurance map; the fronts are "
        "estimated.",
        parts=[traced(S1950, [(1500, 4133), (2192, 4017), (2392, 4758), (1700, 4867), (1500, 4717)], 7, 26.5, "#a5735a"),
               traced(S1950, [(1383, 3067), (1908, 3067), (1913, 3258), (1417, 3283)], 8, 30.0, "#a5735a"),
               traced(S1950, [(1417, 3283), (1683, 3267), (1867, 3983), (1608, 4017)], 8, 30.0, "#a5735a"),
               traced(S1950, [(1797, 3583), (2000, 3553), (2192, 4017), (1867, 3980)], 1, 6.0, "#9e6c55")])
    dispensary = dict(
        id="reese_dispensary_1933", custom=custom, confidence="inferred",
        label="Michael Reese Hospital Dispensary",
        source_ids=[REESE_1950],
        note="The out-patient dispensary on the corner of 29th Street and Ellis Avenue. Its first two storeys "
        "were built in 1928; the third and fourth were added in 1939 and the fifth and sixth in 1948, so in 1933 "
        "it stood two storeys high. Plan from a later insurance map; the fronts are estimated.",
        parts=[traced(S1950, [(1895, 4955), (2386, 4873), (2559, 5345), (1895, 5382)], 2, 9.0, "#a5735a")])
    hahnemann = dict(
        id="reese_hahnemann_home_1933", custom=custom, confidence="inferred",
        label="Nurses' home of the Hahnemann Hospital",
        source_ids=[REESE_1911, REESE_1950],
        note="A brick nurses' home of the neighbouring Hahnemann Hospital, on both the 1911 and 1950 insurance "
        "maps: three storeys and a half on Ellis Avenue and a two-storey range behind. Its fronts are estimated.",
        parts=[traced(S1950, [(2520, 3570), (2730, 3570), (2730, 3870), (2585, 3870)], 3, 13.0, "#8e5543"),
               traced(S1950, [(2730, 3590), (3590, 3590), (3590, 3700), (2730, 3700)], 2, 8.0, "#8e5543")])
    stack = S1911(3883, 3948)
    service = dict(
        id="reese_power_house_1933", custom=custom, confidence="inferred",
        label="Michael Reese Hospital nurses' home, shops and power house",
        source_ids=[REESE_1911, REESE_1950],
        note="Behind the main hospital the 1911 insurance map shows a four-storey nurses' home, a carpenter "
        "and paint shop, and the power house with its dynamos and a 165-foot concrete chimney; the hospital "
        "made its own heat and light. By 1950 a new boiler house with a 200-foot brick chimney stood here; "
        "when it replaced this range is not known, so the 1911 range is shown. Fronts and heights are estimated.",
        parts=[traced(S1911, [(2620, 3960), (3170, 3960), (3170, 4130), (2620, 4130)], 4, 15.5, "#8e5543"),
               traced(S1911, [(3170, 3960), (3475, 3960), (3475, 4140), (3170, 4140)], 3, 12.0, "#8e5543"),
               traced(S1911, [(3475, 3925), (4140, 3925), (4140, 4150), (3475, 4150)], 2, 9.5, "#8e5543"),
               part([[round(stack[0] + 1.6 * c, 2), round(stack[1] + 1.6 * s, 2)] for c, s in
                     ((1, 0), (.707, .707), (0, 1), (-.707, .707), (-1, 0), (-.707, -.707), (0, -1), (.707, -.707))],
                    50.3, "#b9b2a4", "#2a2a2a", storeys=0, chimney=True)])
    sarah = dict(
        id="sarah_morris_hospital_1933", custom=custom, confidence="inferred",
        label="Sarah Morris Hospital for Children",
        source_ids=[REESE_1911, REESE_1950, "hektoen_sarah_morris_hospital"],
        note="The children's hospital of Michael Reese, given by the family of the meat packer Nelson Morris "
        "and built in 1911 across 29th Street: five storeys of fireproof reinforced concrete with tile walls, "
        "with a clinical lecture hall behind. Plan and storeys from the 1911 and 1950 insurance maps; the "
        "fronts and iron balconies follow a photograph taken soon after it opened. Its corner door is set beside the corner.",
        parts=[traced(S1950, [(3156, 5771), (3689, 5771), (3689, 6033), (3589, 6056), (3622, 6367), (3178, 6460)], 5, 21.0, "#b5917a"),
               traced(S1950, [(3689, 6033), (3900, 6011), (3911, 6322), (3622, 6367), (3589, 6056)], 2, 8.5, "#a5735a")])
    meyer = dict(
        id="meyer_house_1933", custom=custom, confidence="inferred",
        label="Meyer House",
        source_ids=[REESE_1950],
        note="Meyer House, built in 1925 on the corner of 29th Street and Lake Park Avenue, a five-storey "
        "building of reinforced concrete with brick walls, joined to the children's hospital beside it. "
        "Plan and storeys from a later insurance map; the fronts are estimated.",
        parts=[traced(S1950, [(3900, 5771), (4411, 5771), (4444, 6656), (4122, 6689), (3956, 6344), (3900, 6189)], 5, 20.0, "#a27257")])
    return [main, surgical, school, dispensary, hahnemann, service, sarah, meyer]


def install(context):
    """Add the landmarks to the south district; return their reserved ground."""
    sites = buildings()
    south = next(d for d in context["fair_districts"] if d["district"] == "south")
    south["buildings"].extend(sites)
    context["source_ids"] = sorted(set(context["source_ids"]).union(*(s["source_ids"] for s in sites)))
    # T-4623: Michael Reese's entrance court, open to the corner of 29th and Ellis in its postcard.
    front = next(s for s in sites if s["id"] == "michael_reese_hospital_1933")["parts"][0]["pts"]
    court = Polygon([front[0], [1886.0, -4950.0], [1890.0, -4958.0], front[7]])
    return unary_union([court, *(unary_union([Polygon(p["pts"]) for p in s["parts"]]).buffer(3) for s in sites)])


if __name__ == "__main__":
    import json
    print(json.dumps([dict(id=s["id"], parts=len(s["parts"])) for s in buildings()]))
