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
         "victory_monument_1933": 1928, "chicago_coliseum_1933": 1900}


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
        "Starbuck's design. It has hardly changed since. Wall and tower heights are estimated.",
        parts=[part(rect(1029.8, -4198.9, 1057.5, -4176.1), 10.5, "#a8a291", "#3b3e43"),
               part(rect(1021.8, -4183.6, 1029.8, -4176.1), 10.5, "#a8a291", "#3b3e43"),
               part(rect(1023.0, -4198.9, 1029.8, -4183.6), 10.5, "#a8a291", "#3b3e43")])
    olivet = dict(
        id="olivet_baptist_1933", custom=custom, confidence="inferred",
        label="Olivet Baptist Church",
        source_ids=[FOOTPRINTS, "negro_in_chicago_1922_olivet", "preservation_chicago_olivet"],
        note="Built in 1874–76 as First Baptist Church and bought by Olivet in 1918, when it was the "
        "largest Black congregation in Chicago. Its faceted steeple, about 160 feet high, is shown "
        "as in the 1922 photograph; when it came down is not known. Other heights are estimated.",
        parts=[part(rect(1715.0, -5419.2, 1755.6, -5387.2), 13.0, "#9b9480", "#3d3f44"),
               part(rect(1706.6, -5395.0, 1715.0, -5386.4), 13.0, "#9b9480", "#3d3f44"),
               part(rect(1706.6, -5419.2, 1715.0, -5395.0), 13.0, "#9b9480", "#3d3f44")])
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
        "war museum, kept when the hall was built behind it. Plan and heights from the 1911 Sanborn "
        "sheet (the hall 65 feet to the top, the annex 40 feet); the front, windows and roof from the "
        "George R. Lawrence photograph. The towers' sizes and the eave height are estimated. The hall "
        "closed in 1971 and was pulled down from 1982.",
        parts=[part(strip(0, 92.4, 0, 4.0), 6.8, "#8d877b", "#6f6a62"),
               part(strip(0, 92.4, 4.0, 52.0), 19.8, "#8a5a45", "#4d4f52"),
               part(strip(92.4, 114.9, 0, 51.8), 12.2, "#875a46", "#4f4b48"),
               part(strip(114.9, 123.4, 0, 51.8), 6.1, "#7f5644", "#4f4b48")])
    return [lakeside, armory, overton, bee, quinn, olivet, victory, coliseum]


def install(context):
    """Add the landmarks to the south district; return their reserved ground."""
    sites = buildings()
    south = next(d for d in context["fair_districts"] if d["district"] == "south")
    south["buildings"].extend(sites)
    context["source_ids"] = sorted(set(context["source_ids"]).union(*(s["source_ids"] for s in sites)))
    return unary_union([unary_union([Polygon(p["pts"]) for p in s["parts"]]).buffer(3) for s in sites])


if __name__ == "__main__":
    import json
    print(json.dumps([dict(id=s["id"], parts=len(s["parts"])) for s in buildings()]))
