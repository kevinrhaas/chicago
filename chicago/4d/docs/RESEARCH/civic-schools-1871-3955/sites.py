"""The sites: the 1871 city's public school-houses, its parish schools, its asylums and homes,
North Market Hall and the livery stables the directory lists at numbers this build can place.
Where the sources put each, and how build.py places it.

`spot` is a function of the building's (width, depth) returning (e, n, facing) in the 1871
scene's local metres; facing is the compass bearing the front looks toward, or a letter.

LEFT OUT, and why (stated so nobody re-reads the lists for them):
- The Dearborn School: Andreas, 'The Dearborn-school building was torn down during the summer
  of 1871'; the school met that autumn in rented Johnson Hall.
- Schools held in a church or its basement (the Calumet Avenue Primary in the Congregational
  church; the Lutheran First, Second and Third schools and St. Paul's first school; the Salem
  school), and a school 'attached to' a church this scene does not draw (St. James', the
  Bohemian school behind St. Wenceslaus): their rooms are inside a church, not a building.
- The Maxwell Street girls' school: the directory gives no place on the street.
- Places the scene's plan does not reach or the directory gives no spot in: the Catholic Asylum
  for Boys and the Reform and Industrial School ('situated in Bridgeport'), the Soldiers' Home
  (already built), the Old Ladies' Home (rooms in the Kimball block).
- Livery stables at numbers on streets whose 1871 numbering no source here models (most of the
  West Division's, Twenty-second Street's, Michigan and Cottage Grove Avenues' far south), and
  the stables on Court Place behind the Washington Street fronts and Sawyer & Brown's on
  Couch Place between Clark and Dearborn (the plan draws neither alley there), and the School of
  the Holy Angels (Emerald and Egan Avenues, past the streets the plan draws). The city's many unnamed
  stables are already in the scene as the context city's stable kits.
- Horse-railway car barns: placed by T-4167 (below) where a source names the place: the
  Chicago City Railway's at State and Twentieth Streets (Andreas), the West Division Railway's
  at the city limits on its Madison and Randolph lines (Edwards' alarm list). The North
  Chicago Railway's barn and the South Side companies' car shop (Edwards lists only their
  hands, 'S. C. City Ry. car shop', with no place) are still left for a source.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "civic-houses-1871-3955"))
from place import (face_between, face_between_ew, at_corner, grid_on_ew, grid_on_ns, on_ns, on_ew,  # noqa: E402
                   corner, corner_lines, on_diagonal, polyline, PLAN, B, ROOT)

ED = "edwards_chicago_directory_1871"
AN = "andreas_1885_v2"

ED_SCH = "City and County Record, 'Schools and Boundaries of Districts' (Internet Archive OCR djvu.txt lines 5048-5446)"
ED_PAR = "'Schools Independent of the Board of Education': the Catholic parochial schools, the German Lutheran schools and others (djvu.txt lines 5446-5560)"
ED_ASY = "'Hospitals and Asylums', 'Asylums' (front matter; djvu.txt lines 5726-5770)"
ED_HALL = "'Halls and Buildings': 'North Market Hall - Michigan, nr. N. Clark' (djvu.txt line 7318)"
ED_LIV = "Edwards' Official Business Directory, 'Livery, Boarding and Sale Stables' (printed pp. 1044-1045; djvu.txt lines 275132-275185)"
AN_SCH = "vol. 2, 'The Schools', the public schools one by one and the schools the fire destroyed (djvu.txt lines 28370-29330)"
NUMS = "the scene's own model of the 1871 street numbers (data/context/1871/directory_fronts.json `numbering`)"
DEAR = ("the 1909 renumbering table's Dearborn Avenue (old 141 = new 641, 164 = 672, 400 = 1138, 402 = 1148, 538 = 1416 North; "
        "the North Division's north-south streets taken to number alike)")
CHAV = ("the 1909 renumbering table's Chicago Avenue (old 36 = new 511 West, 86 = 427 West: the North Division's cross streets "
        "counted east from the river, even numbers south; the other cross streets taken to number alike)")

FT = 0.3048
B.GRID_Y.pop("Hubbard", None)     # the plan's Hubbard is Hubbard Court on the South Side, not the North Division's street
GRID_X = dict(B.GRID_X, **{"Wood": -1800, "Leavitt": -2200, "Hoyne": -2100, "Lincoln St": -1900, "Robey": -2000,
                           "Western": -2400, "Elizabeth": -1232, "Centre": -1200, "Johnson": -900, "Lytle": -1232,
                           "Newberry": -832, "Noble": -1400, "Henshaw": -2000, "Deering": -1100, "Forest": 332, "Fourth": -50, "Hurlbut": -470,
                           "Cottage Grove": 800, "Emerald": -732, "Wentworth": -200, "Page": -1830})
GRID_Y = dict(B.GRID_Y, **{"Ohio": 600, "Warren": 60, "Fulton": 300, "Walnut": 232, "Indiana W": 530, "Erie": 660, "Wabansia": 1700,
                           "Cornelia": 1000, "Second": 900, "Cortland": 1900, "Thirty-second": -3200, "Douglas": -3500,
                           "Egan": -3900, "Twentieth": -2000, "Chestnut": 860, "Cornell": 860, "Seventeenth": -1700,
                           "Nineteenth": -1900, "Twenty-first": -2100})


def grid_pt(gx, gy):
    n = PLAN.interp_y(gy, 0.0)
    e = 0.0
    for _ in range(4):
        e = PLAN.interp_x(gx, n)
        n = PLAN.interp_y(gy, e)
    return e, n


def gc(x, y, corner_, w, d, front, reach=100):
    """A corner building at the address grid's crossing of streets x and y (names or grid
    numbers), on the plan's nearest drawn lines."""
    gx = GRID_X[x] if isinstance(x, str) else x
    gy = GRID_Y[y] if isinstance(y, str) else y
    e, n = grid_pt(gx, gy)
    return corner_lines(e, n, corner_, w, d, front, reach)


def _snap_ns(e, n, side, d, reach=75):
    sn = PLAN.snap_ns(e, n, reach)
    if not sn:
        raise SystemExit(f"no N-S line near {e:.0f},{n:.0f}")
    x, hw, _ = sn
    sg = 1 if side == "e" else -1
    return x + sg * (hw + 0.6 + d / 2), n, ("w" if side == "e" else "e")


def _snap_ew(e, n, side, d, reach=75):
    sn = PLAN.snap_ew(e, n, reach)
    if not sn:
        raise SystemExit(f"no E-W line near {e:.0f},{n:.0f}")
    y, hw = sn
    sg = 1 if side == "n" else -1
    return e, y + sg * (hw + 0.6 + d / 2), ("s" if side == "n" else "n")


def g_ns(x, gy, side, d):
    """On a north-south street (a name or grid number) at grid gy, on side e|w: on the plan's
    line of that name where it draws one, else on the nearest line it draws."""
    gx = GRID_X[x] if isinstance(x, str) else x
    e, n = grid_pt(gx, gy)
    if isinstance(x, str):
        ee, _k = PLAN.ns_e(x, n, "South " if n < -528 else "North ")
        if ee is not None and abs(ee - e) < 120:
            e = ee
    return _snap_ns(e, n, side, d)


def g_ew(gx, y, side, d):
    gy = GRID_Y[y] if isinstance(y, str) else y
    e, n = grid_pt(gx, gy)
    return _snap_ew(e, n, side, d)


def cl(ns, ew, division, corner_, w, d, front, reach=75):
    """A corner where both streets are drawn but one is not within the plan tool's 30 m snap."""
    e, n = corner(ns, ew, division)
    return corner_lines(e, n, corner_, w, d, front, reach)


# ---------------------------------------------------------------- the 1871 street numbers
_NUM = json.load(open(ROOT / "data/context/1871/directory_fronts.json"))["numbering"]["streets"]
_SHORT = lambda s: s.replace(" Street", "").replace(" Avenue", "")
_NS_ON = {"Monroe Street": ["Adams Street", "Jackson Street", "Van Buren Street", "Harrison Street", "Polk Street", "Taylor Street"]}
_EW_ON = {"Fifth Avenue": ["Franklin Street"]}


def _anchors(street):
    s = _NUM[street]
    at = list(s["at"].items())
    gridkey = (lambda c: B.GRID_Y[_SHORT(c)]) if s["axis"] == "ns" else (lambda c: B.GRID_X[_SHORT(c)])
    last, num = at[-1]
    for c in (_NS_ON if s["axis"] == "ns" else _EW_ON).get(last, []):
        # carried on past the model's last read cross street at its own spacing, 34 numbers to
        # the grid's 100 (a regular block): an inference, said in each site's note
        at.append((c, round(num + 34 * abs(gridkey(c) - gridkey(last)) / 100)))
    return s, at


def num_spot(street, number, d, division="s"):
    """The front of an old-numbered address on a modelled street: the face its number falls on,
    the number's share of the face, the side its parity takes."""
    s, at = _anchors(street)
    odd_side = s["odd"]
    even_side = {"n": "s", "s": "n", "e": "w", "w": "e"}[odd_side]
    side = odd_side if number % 2 else even_side
    for (a, na), (b, nb) in zip(at, at[1:]):
        if na <= number <= nb:
            frac = (number - na) / (nb - na)
            if s["axis"] == "ns":
                return face_between(_SHORT(street), _SHORT(a), _SHORT(b), division, side, frac, d)
            return face_between_ew(_SHORT(street), _SHORT(a), _SHORT(b), division, side, frac, d)
    if number < at[0][1] and s["axis"] == "ns":      # between the river and the first cross street
        a, na = at[0]; b, nb = at[1]
        frac = (number - na) / (nb - na)
        return face_between(_SHORT(street), _SHORT(a), _SHORT(b), division, side, frac, d)
    raise SystemExit(f"{street} {number}: outside the model")


def dear_n(old):
    """New North number for an old North Division north-south number (Dearborn Avenue's table)."""
    pts = [(0, 450), (141, 641), (164, 672), (400, 1138), (538, 1416), (700, 1740)]
    for (a, x), (b, y) in zip(pts, pts[1:]):
        if a <= old <= b:
            return x + (old - a) * (y - x) / (b - a)
    raise SystemExit(old)


def chav_w(old):
    """New West (positive) for an old North Division east-west number (Chicago Avenue's spacing)."""
    return 511 - (old - 36) * (511 - 427) / (86 - 36)


def S(**k):
    return k


def school(**k):
    k.setdefault("function", "school")
    return S(**k)


SITES = [
    # ================================================================ public schools
    school(id="central_high_school_1871", kind="high_school", division="w",
           name="Central High School, West Monroe Street",
           built=(1856, "attested"), fate="survived",
           who=["The Chicago High School, the city's one high school, with its normal department (George Howland, principal)"],
           address="Monroe Street between Halsted and Desplaines Streets",
           where="South side of West Monroe Street between Desplaines and Halsted Streets.",
           spot=lambda w, d: face_between_ew("West Monroe", "Desplaines", "Halsted", "w", "s", 0.55, d),
           pos_note="'High School - Monroe, bet. Halsted and Desplaines' (the directory). The side and the place along the block are reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH + ": 'the Central High School building was completed in the fall of 1856'"]),
    school(id="jones_school_1871", kind=("school", {"storeys": 3, "w": 20.0, "d": 17.0}), division="s",
           name="Jones School, Clark and Harrison Streets",
           built=(1850, "attested"), fate="burned",
           who=["Jones School (Norton W. Boomer, principal): the South Division between Jackson Street and Polk Street"],
           burning_by=("1871-10-09T02:00", "Andreas lists the Jones among the school-houses the fire destroyed; the corner of Clark and Harrison stands on the burnt district's southern edge, which the fire reached once it crossed the river south of Van Buren, a little before the Bridewell at Polk Street (about two o'clock). Two o'clock is inferred."),
           address="Clark Street, corner of Harrison",
           where="Corner of Clark and Harrison Streets.",
           spot=lambda w, d: at_corner("Clark", "Harrison", "s", "ne", w, d, "w"),
           pos_note="'Jones School - Clark, cor. Harrison' (the directory); Andreas: the building for the Jones district 'completed during the second week in March, 1850', and among the ten city school-houses the fire destroyed ('Jones,' corner Clark and Harrison streets, $13,170). Which corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="scammon_school_1871", kind=("school", {"storeys": 2, "w": 18.0, "d": 16.0}), division="w",
           name="Scammon School, West Madison Street",
           built=(1846, "attested"), fate="survived",
           who=["Scammon School (A. Henry Vanzwoll, principal)"],
           address="Madison Street between Halsted and Green Streets",
           where="West Madison Street just east of Halsted Street.",
           spot=lambda w, d: face_between_ew("West Madison", "Desplaines", "Halsted", "w", "s", 0.8, d),
           pos_note="'Scammon School - Madison, bet. Halsted and [Green]' (the directory, the second street lost in the OCR); Andreas: brick, two storeys, built 1846 'on land belonging to the School Fund on Madison Street, east of Halsted', with a four-room frame house added on the lot in 1862. Set east of Halsted on Andreas's word; the side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="kinzie_school_1871", kind=("school", {"storeys": 2, "w": 45 * FT, "d": 70 * FT}), division="n",
           name="Kinzie School, Ohio and LaSalle Streets",
           built=(1846, "attested"), fate="burned",
           who=["Kinzie School (James Hannan, principal)"],
           address="Ohio Street, corner of LaSalle",
           where="Corner of Ohio and North LaSalle Streets.",
           spot=lambda w, d: at_corner("LaSalle", "Ohio", "n", "nw", w, d, "s"),
           pos_note="'Kinzie School - Ohio, cor. LaSalle' (the directory); Andreas: completed January 1846 'on the corner of LaSalle Avenue and Ohio Street', forty-five by seventy feet, two storeys; it and its branch of 1862 were destroyed by the fire. Which corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH], size_note="45 ft by 70 ft, two storeys (Andreas)"),
    school(id="franklin_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0, "roof": "mansard"}), division="n",
           name="Franklin School, Division and Sedgwick Streets",
           built=(1869, "attested"), fate="burned",
           who=["Franklin School (Albert R. Sabin, principal)"],
           address="Division Street, corner of Sedgwick",
           where="Corner of Division and Sedgwick Streets.",
           spot=lambda w, d: at_corner("Sedgwick", "Division", "n", "se", w, d, "n"),
           pos_note="'Franklin School - Division, cor. Sedgwick' (the directory); Andreas: the new building 'ready for occupancy January 4, 1869', four storeys with four rooms to a storey like the Hayes, burned with its branch in the fire ($77,195). Which corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="washington_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0, "roof": "mansard"}), division="w",
           name="Washington School, Morgan Street",
           built=(1871, "attested"), fate="survived",
           who=["Washington School (Benjamin R. Cutter, principal), in its new house of the summer of 1871"],
           address="Morgan Street between Erie and Ohio Streets",
           where="Morgan Street between West Erie and West Ohio Streets.",
           spot=lambda w, d: (-1180.5 - (6.5 + 3.5 + 0.6 + d / 2), 683.0, "e"),
           pos_note="Andreas: 'A new building was erected for the Washington School in the summer of 1871, on Morgan Street, between Erie and Ohio. This structure, four stories high, built of brick, was one of the most imposing school buildings in the city.' The directory still lists the school at its old corner (W. Indiana and Sangamon), where the Sangamon-street School then met. The 1871 plan's West Side trace (Mitchell's 1870 map) draws North Morgan Street south of Ohio Street's line and north of Erie's (local N 499 and 750) but not the block between, so the school fronts Morgan's line carried across that block (local E -1180.5), midway between Ohio's line (N 620) and Erie's (N 745); the side is reconstructed.",
           sources=[AN, ED], loc=[AN_SCH, ED_SCH]),
    school(id="sangamon_street_school_1871", kind=("school", {"storeys": 2, "w": 16.0, "d": 15.0}), division="w",
           name="Sangamon Street School (the old Washington School)",
           built=(1851, "attested"), fate="survived",
           who=["Sangamon-street School, primary grades (Mrs. Laura D. Ayres, principal), in the Washington School's old house"],
           address="West Indiana Street, corner of Sangamon",
           where="Corner of West Indiana and Sangamon Streets.",
           spot=lambda w, d: _snap_ew(grid_pt(-932, 530)[0] + 14, 534.0, "n", d),
           pos_note="'Washington School - W. Indiana, cor. N. Sangamon' (the directory); Andreas: the lot bought in April 1851 'on the corner of West Indiana and Sangamon streets', 'a two-story brick structure'; when the Washington School moved to Morgan Street in 1871 'the old building was occupied by the Sangamon-street School'. The plan draws no Sangamon Street there: set on West Indiana Street's north side at Sangamon's place on the address grid (932 W), its front to Indiana; the corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="moseley_school_1871", kind=("school", {"storeys": 3, "w": 20.0, "d": 17.0}), division="s",
           name="Moseley School, Michigan Avenue and Twenty-fourth Street",
           built=(1856, "attested"), fate="survived",
           who=["Moseley School (S. N. Griffith, principal)"],
           address="Michigan Avenue, corner of Twenty-fourth Street",
           where="Corner of Michigan Avenue and Twenty-fourth Street.",
           spot=lambda w, d: _snap_ns(*corner("Michigan", "Twenty-fourth", "s"), "w", d, 150),
           pos_note="'Mosely School - Michigan av. cor. 24th' (the directory); Andreas: 'erected in 1856, corner of Michigan Avenue and Twenty-fourth Street ... of brick, three stories high'. The plan draws no Twenty-fourth Street at the avenue: set on Michigan's west side at the address grid's Twenty-fourth; the corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="brown_school_1871", kind=("school", {"storeys": 3, "w": 22.0, "d": 18.0}), division="w",
           name="Brown School, Warren Avenue",
           built=(1857, "inferred"), fate="survived",
           who=["Brown School (J. K. Merrill, principal)"],
           address="Warren Avenue between Wood and Page Streets",
           where="Warren Avenue near Wood Street.",
           spot=lambda w, d: gc("Wood", "Warren", "nw", w, d, "s"),
           pos_note="'Brown School - Warren av. bet. Wood and Page' (the directory); Andreas: the site bought on Warren Avenue in 1853-1855, a wooden house first and then the brick building (the OCR of the passage is torn; its cost $25,000). The plan draws no Warren Avenue there: the school is set at the address grid's Warren and Wood (1800 W) on the nearest lines the plan draws (the house taken as fronting them); place reconstructed in place, and so is the building's height.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="foster_school_1871", kind=("school", {"storeys": 3, "w": 20.0, "d": 17.0}), division="w",
           name="Foster School, Union Street",
           built=(1857, "attested"), fate="survived",
           who=["Foster School (Orville T. Bright, principal)"],
           address="Union Street between O'Brien and Dussold Streets",
           where="Union Street near Twelfth Street.",
           spot=lambda w, d: face_between("Union", "Twelfth", "Mitchell", "w", "w", 0.35, d),
           pos_note="'Foster School - Union, bet. O'Brien and Dussold' (the directory); Andreas: the brick main building of 1857, 'three stories high, and costing $28,000', 'on Union Street near Twelfth', beside the wooden house of 1855 and a branch of 1862. O'Brien and Dussold are not drawn by name: set on Union a little south of Twelfth; the side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="ogden_school_1871", kind=("school", {"storeys": 3, "w": 20.0, "d": 17.0}), division="n",
           name="Ogden School, Chestnut Street",
           built=(1856, "attested"), fate="burned",
           who=["Ogden School (George W. Heath, principal)"],
           address="Chestnut Street between Dearborn and State Streets",
           where="Chestnut Street between North Dearborn and North State Streets.",
           spot=lambda w, d: g_ew(-18, "Chestnut", "n", d),
           pos_note="'Ogden School - Chestnut, bet. Dearborn and N. State' (the directory); Andreas: the lot bought in 1856 'on Chestnut Street, north of Chicago Avenue', 'brick, three stories high'; 'The great fire destroyed the building'. Chestnut Street (860 N) is set on the address grid; the side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="newberry_school_1871", kind=("school", {"storeys": 4, "w": 24.0, "d": 21.0}), division="n",
           name="Newberry School, Orchard and Willow Streets",
           built=(1858, "attested"), fate="survived",
           who=["Newberry School (Corydon G. Stowell, principal): 971 pupils in September 1871"],
           address="Orchard Street, corner of Willow",
           where="Corner of Orchard and Willow Streets.",
           spot=lambda w, d: at_corner("Orchard", "Willow", "n", "se", w, d, "w"),
           pos_note="'Newberry School - Orchard, cor. Willow' (the directory); Andreas: built 1858, 'twenty-three rooms, including an assembly hall', 'situated on the very border of the fire limits on the northwest', opened on 10 October 1871 as a hospital and supply depot for the burned-out. Which corner is reconstructed; the storeys are reconstructed (Andreas: the Skinner was 'built upon the same plan as the Newberry', four storeys).",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="wells_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0}), division="w",
           name="Wells School, Ashland Avenue and Cornelia Street",
           built=(1866, "attested"), fate="survived",
           who=["Wells School (Jeremiah Mahoney, principal)"],
           address="Ashland Avenue, corner of Cornelia Street",
           where="Corner of Ashland Avenue (Reuben Street) and Cornelia Street.",
           spot=lambda w, d: gc("Ashland", "Cornelia", "sw", w, d, "e"),
           pos_note="'Wells School - Ashland av. cor. Cornelia' (the directory); Andreas: dedicated 14 September 1866, brick, 'in the center of a plat of ground of forty-five thousand square feet', 'fronting east on Reuben Street, now known as Ashland Avenue, and extending south on Cornelia'. Ashland (1600 W) and Cornelia (about 1630 N) are set on the address grid; the storeys are reconstructed (the Dore was built to its plan, four storeys).",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="skinner_school_1871", kind=("school", {"storeys": 4, "w": 24.0, "d": 21.0, "wing": (14.0, 12.0, 3)}), division="w",
           name="Skinner School, Jackson and Aberdeen Streets",
           built=(1859, "attested"), fate="survived",
           who=["Skinner School (Ira S. Baker, principal)"],
           address="Jackson Street, corner of Aberdeen",
           where="Corner of West Jackson and Aberdeen Streets.",
           spot=lambda w, d: gc("Aberdeen", "Jackson", "nw", w, d, "s"),
           pos_note="'Skinner School - Jackson, cor. Aberdeen' (the directory); Andreas: 'In 1859, a brick structure, four stories in height, with wing, was erected at the corner of Aberdeen and Jackson streets'. Aberdeen (1100 W) is set on the address grid; the corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="haven_school_1871", kind=("school", {"storeys": 3, "w": 22.0, "d": 18.0, "roof": "mansard"}), division="s",
           name="Haven School, Wabash Avenue",
           built=(1862, "attested"), fate="survived",
           who=["Haven School (Leslie Lewis, principal)"],
           address="Wabash Avenue near Fifteenth Street",
           where="Wabash Avenue south of Twelfth Street.",
           spot=lambda w, d: g_ns("Wabash", -1450, "w", d),
           pos_note="'Haven School - Wabash av. near 15th' (the directory); Andreas: dedicated 20 September 1862, 'on Wabash Avenue, south of Twelfth', 'three stories high, with basement and attic'. Set on Wabash by the address grid at 1450 S; the side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="cottage_grove_school_1871", kind=("frame_school", {"w": 16.0, "d": 22.0}), division="s",
           name="Cottage Grove School, Douglas Avenue",
           built=(1866, "attested"), fate="survived",
           who=["Cottage Grove School (James H. Broomell, principal)"],
           address="Douglas Place near Cottage Grove Avenue",
           where="Douglas Place (Thirty-fifth Street) near Cottage Grove Avenue.",
           spot=lambda w, d: g_ew(640, "Douglas", "s", d),
           pos_note="'Cottage Grove School - Douglas place, near Cottage Grove av.' (the directory); Andreas: built in the fall of 1866, 'pleasantly situated in the center of extensive grounds, shaded by native forest trees. The building was of wood, costing about $24,000'. Douglas Place (3500 S) is set on the address grid west of Cottage Grove Avenue, on the south side (the old University's grounds take the corner east of the avenue); place reconstructed in place.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="holden_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0}), division="s",
           name="Holden School, Deering and Thirty-first Streets",
           built=(1868, "attested"), fate="survived",
           who=["Holden School (Charles F. Babcock, principal)"],
           address="Deering Street, corner of Thirty-first",
           where="Corner of Deering and Thirty-first Streets, Bridgeport.",
           spot=lambda w, d: gc("Deering", "Thirty-first", "nw", w, d, "s"),
           pos_note="'Holden School - Cor. of Deering and 31st' (the directory); Andreas: dedicated 2 May 1868, 'a four-story brick structure' costing over $70,000. Deering Street is set on the address grid (about 1100 W); the corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="holstein_school_1871", kind=("frame_school", {"w": 12.0, "d": 16.0}), division="w",
           name="Holstein School, Cortland Street",
           built=(1863, "reconstructed"), fate="survived",
           who=["Holstein School (Eliza Lundegreen, principal)"],
           address="Cortland Street near Henshaw",
           where="Cortland Street near Henshaw Street, Holstein.",
           spot=lambda w, d: gc("Henshaw", "Cortland", "ne", w, d, "s"),
           pos_note="'Holstein School - Cortlandt, near Henshaw' (the directory); Andreas: a country school taken into the city in 1863, 'One room was added in 1867'. Cortland (1900 N) and Henshaw (taken as about 2000 W) are set on the address grid; side and place reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="dore_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0}), division="w",
           name="Dore School, West Harrison Street",
           built=(1867, "attested"), fate="survived",
           who=["Dore School (H. H. Belfield, principal)"],
           address="Harrison Street east of Halsted",
           where="West Harrison Street just east of Halsted Street.",
           spot=lambda w, d: face_between_ew("West Harrison", "Desplaines", "Halsted", "w", "n", 0.75, d),
           pos_note="'Dore School - Harrison, east of Halsted' (the directory); Andreas: 'on Harrison Street, near Halsted ... constructed upon the plan of the Wells and Holden school-houses, being of brick, four stories high', completed December 1867. The side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="carpenter_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0}), division="w",
           name="Carpenter School, Centre Avenue and Second Street",
           built=(1868, "attested"), fate="survived",
           who=["Carpenter School (Alfred Kirk, principal)"],
           address="Centre Avenue, corner of Second Street",
           where="Corner of Centre Avenue and Second Street.",
           spot=lambda w, d: corner_lines(-1630.0, 860.0, "sw", w, d, "e", 40),
           pos_note="'Carpenter School - Cor. Centre av. and 2d' (the directory); Andreas: erected 1868, four storeys, the lot 'a frontage of two hundred and thirteen feet on Centre Avenue, and ran back on Second Street ... two hundred and five feet'. The 1871 plan's West Side trace (Mitchell's 1870 map) draws Second Street from the west as far as the line it names North Ann Street (local E -1612, N 864) and names no Centre Avenue north of Kinzie, so the school is taken as standing on that corner, fronting the north-south line and backing on Second Street; the corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="hayes_school_1871", kind=("school", {"storeys": 4, "w": 26.0, "d": 22.0}), division="w",
           name="Hayes School, Leavitt Street",
           built=(1868, "attested"), fate="survived",
           who=["Hayes School (A. N. Merriman, principal)"],
           address="Leavitt Street between Walnut and Fulton",
           where="Leavitt Street between Walnut and Fulton Streets.",
           spot=lambda w, d: g_ns("Leavitt", 265, "w", d),
           pos_note="'Hayes School - Leavitt, bet. Walnut and Fulton' (the directory); Andreas: built 1868 'on Leavitt Street, between Walnut and Fulton', brick, four storeys, 'modeled after the Holden-school house'. Leavitt (2200 W) is set on the address grid between Walnut and Fulton (about 265 N); the side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="clarke_school_1871", kind=("school", {"storeys": 3, "w": 22.0, "d": 18.0}), division="w",
           name="Clarke School, Ashland Avenue",
           built=(1869, "attested"), fate="survived",
           who=["Clarke School (Frank B. Williams, principal)"],
           address="Ashland Avenue between Sampson and Leavitt",
           where="Ashland Avenue south of Harrison Street.",
           spot=lambda w, d: g_ns("Ashland", -700, "w", d),
           pos_note="'Clark School - Ashland av. bet. Sampson and [Leavitt]' (the directory; its district runs from Taylor and Ashland west along Harrison); Andreas: completed 1 January 1869. Sampson Street is not on any plan read here: set on Ashland Avenue (1600 W) just south of Harrison by the address grid; place, side and height are reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="douglas_school_1871", kind=("school", {"storeys": 3, "w": 82 * FT, "d": 76 * FT, "wing": (60 * FT, 52 * FT, 3)}), division="s",
           name="Douglas School, Forest Avenue and Thirty-second Street",
           built=(1870, "attested"), fate="survived",
           who=["Douglas School (Alfred P. Burbank, principal)"],
           address="Forest Avenue, corner of Thirty-first (Andreas: Thirty-second)",
           where="Forest Avenue near Thirty-first and Thirty-second Streets.",
           spot=lambda w, d: gc("Forest", "Thirty-second", "nw", w, d, "e"),
           pos_note="'Douglas School - Forest av. cor. 31st' (the directory); Andreas: erected 1870 'on the corner of Forest Avenue and Thirty-second Street', 'of brick, three stories in height, eighty-two by seventy-six feet, with wing sixty by fifty-two feet'. Andreas's corner is taken (he gives the measure too); Forest Avenue (about 332 E) is set on the address grid.",
           sources=[AN, ED], loc=[AN_SCH, ED_SCH], size_note="82 by 76 ft with a wing 60 by 52 ft, three storeys (Andreas)"),
    school(id="lincoln_school_1871", kind=("school", {"storeys": 3, "w": 82 * FT, "d": 76 * FT, "wing": (60 * FT, 52 * FT, 3)}), division="n",
           name="Lincoln School, Larrabee Street",
           built=(1870, "attested"), fate="survived",
           who=["Lincoln School (Maria H. Haven, head assistant)"],
           address="Larrabee Street between Belden and Fullerton Avenues",
           where="Larrabee Street between Belden and Fullerton Avenues.",
           spot=lambda w, d: face_between("Larrabee", "Belden", "Fullerton", "n", "e", 0.5, d),
           pos_note="'Lincoln School - Larrabee, bet. Belden and Fullerton av.' (the directory); Andreas: erected September 1870 'on Lincoln Street, between Belden and Fullerton avenues', 'of brick, three stories high, eighty-two by seventy-six feet, with a wing sixty by fifty-two feet', and with the Newberry the only public school-houses of the North Division the fire left. The directory's street is taken; the side is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH], size_note="82 by 76 ft with a wing 60 by 52 ft, three storeys (Andreas)"),
    # ---------------------------------------------------------------- primaries
    school(id="pearson_street_primary_1871", kind=("frame_school", {"w": 15.0, "d": 20.0}), division="n",
           name="Pearson Street Primary School",
           built=(1867, "attested"), fate="burned",
           who=["Pearson-street Primary School (Mary J. Synon, principal)"],
           address="Pearson Street, corner of Market",
           where="Corner of Pearson and North Market Streets.",
           spot=lambda w, d: at_corner("Market", "Pearson", "n", "ne", w, d, "s"),
           pos_note="'Pearson Street Primary School - Pearson, cor. Market' (the directory); Andreas: 'opened January 2, 1867, and located at the corner of Pearson and Market streets. The building was destroyed in the great fire'. Which corner, and the frame, are reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="elizabeth_street_primary_1871", kind=("frame_school", {"w": 14.0, "d": 18.0}), division="w",
           name="Elizabeth Street Primary School",
           built=(1867, "attested"), fate="survived",
           who=["Elizabeth-street Primary School (Hattie N. Winchell, principal)"],
           address="Elizabeth Street, corner of Lake",
           where="Corner of West Lake and Elizabeth Streets.",
           spot=lambda w, d: gc("Elizabeth", "Lake", "nw", w, d, "s"),
           pos_note="'Elizabeth Street Primary School - Elizabeth, cor. Lake' (the directory); Andreas: opened 2 January 1867 'on Lake Street, corner of Elizabeth'. Elizabeth Street is set on the address grid (about 1232 W); the corner and frame are reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="rolling_mill_primary_1871", kind=("frame_school", {"w": 10.0, "d": 14.0}), division="w",
           name="Rolling Mill Primary School",
           built=(1855, "attested"), fate="survived",
           who=["Rolling Mill Primary School (Sarah O. Babcock, principal)"],
           address="Ashland Avenue, corner of Wabansia Avenue",
           where="Corner of Ashland and Wabansia Avenues.",
           spot=lambda w, d: gc("Ashland", "Wabansia", "nw", w, d, "e"),
           pos_note="'Rolling Mill Primary School - Ashland av. cor. Wabansia av.' (the directory); Andreas: the first No. Twelve school-house, a two-storey wooden house of 1855 built on the Brown School lot, moved here in 1867, with a wooden addition. Ashland (1600 W) and Wabansia (1700 N) are set on the address grid.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="walsh_primary_1871", kind=("frame_school", {"w": 16.0, "d": 22.0}), division="w",
           name="Walsh School, Twentieth and Johnson Streets",
           built=(1867, "attested"), fate="survived",
           who=["Walsh-street School (Mary E. S. Brown, principal)"],
           address="Twentieth Street, corner of Johnson",
           where="Corner of West Twentieth and Johnson Streets.",
           spot=lambda w, d: gc("Johnson", "Twentieth", "nw", w, d, "s"),
           pos_note="'Walsh Street Primary School - Walsh, cor. John' (the directory); Andreas: opened 6 May 1867 'on Twentieth Street, corner of Johnson', 'of the same size and internal arrangement as the Cottage Grove', 'a two-story wooden structure'. Andreas's corner is taken; Johnson Street (now Peoria, 900 W) is set on the address grid.",
           sources=[AN, ED], loc=[AN_SCH, ED_SCH]),
    school(id="mitchell_street_primary_1871", kind=("frame_school", {"w": 14.0, "d": 18.0}), division="w",
           name="Mitchell Street Primary School",
           built=(1869, "attested"), fate="survived",
           who=["Mitchell-street Primary School (Tammie E. Flowers, principal)"],
           address="Mitchell Street between Union and Jefferson",
           where="Mitchell Street between Jefferson and Union Streets.",
           spot=lambda w, d: _mitchell(d),
           pos_note="Andreas: 'formerly known as the Mitchell-street Primary, was opened in November, 1869, being located on Mitchell Street, between Union and Jefferson streets', its principal having had the DeKoven-street Primary before. The directory's record gives 'DeKoven, near Desplaines', the old school's place; Andreas's later account of the move is taken. The plan draws Mitchell Street only west of Union: set on its line carried a half block east; the side and the frame are reconstructed.",
           sources=[AN, ED], loc=[AN_SCH, ED_SCH]),
    school(id="elm_street_primary_1871", kind=("frame_school", {"w": 16.0, "d": 22.0}), division="n",
           name="Elm Street Primary School",
           built=(1868, "attested"), fate="burned",
           who=["Elm-street Primary School (Sarah N. Smith, principal)"],
           address="Rush Street, corner of Elm",
           where="Corner of Rush and Elm Streets.",
           spot=lambda w, d: at_corner("Rush", "Elm", "n", "sw", w, d, "e"),
           pos_note="'Elm Street Primary School - Rush, cor. Elm' (the directory); Andreas: built 1868 'on the corner of Rush and Elm streets ... of wood, two stories high, built upon the same plan as the Cottage Grove-school house', and 'destroyed in the great fire'. Which corner is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="wentworth_avenue_primary_1871", kind=("school", {"storeys": 2, "w": 15.0, "d": 18.0}), division="s",
           name="Wentworth Avenue Primary School",
           built=(1868, "attested"), fate="survived",
           who=["Wentworth-avenue Primary School (Mary E. Reed, principal)"],
           address="Wentworth Avenue, corner of Twentieth",
           where="Corner of Wentworth Avenue and Twentieth Street.",
           spot=lambda w, d: g_ns("Wentworth", -2010, "w", d),
           pos_note="'Wentworth Avenue Primary School - Wentworth av. cor. 20th' (the directory); Andreas: opened 5 September 1868, 'a two-story structure erected at a cost of nearly $20,000'. Wentworth Avenue (200 W, the line the plan names Fifth Avenue there) is set by the address grid at Twentieth; the plan draws no Twentieth Street there, so the corner is taken as the avenue's front; the brick is reconstructed.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    school(id="blue_island_avenue_primary_1871", kind=("frame_school", {"w": 12.0, "d": 16.0}), division="w",
           name="Blue Island Avenue Primary School",
           built=(1869, "reconstructed"), fate="survived",
           who=["Blue Island Avenue Primary School (Catherine H. Johnson, principal)"],
           address="Blue Island Avenue near Western Avenue",
           where="Blue Island Avenue near Western Avenue.",
           spot=lambda w, d: gc("Western", -2250, "ne", w, d, "w"),
           pos_note="'Blue Island Avenue Primary School - Blue Island av. near Western av.' (the directory). Set on Western Avenue by the address grid where Blue Island Avenue comes to it (about 2250 S); the place is reconstructed.",
           sources=[ED], loc=[ED_SCH]),
    school(id="north_branch_primary_1871", kind=("school", {"storeys": 2, "w": 18.0, "d": 18.0}), division="n",
           name="North Branch Primary School, Vedder Street",
           built=(1870, "inferred"), fate="burned",
           who=["North Branch Primary School (F. Emma Coss, principal)"],
           address="Vedder Street east of Halsted",
           where="Vedder Street just east of Halsted Street.",
           spot=lambda w, d: g_ew(-760, 1220, "s", d),
           pos_note="Andreas: opened 1869 in the North Star Mission and moved in 1870 'to Vedder Street, east of Halsted, and the next year it was swept away by the great fire' ($32,000). Vedder Street is set by the address grid just east of Halsted; the side is reconstructed.",
           sources=[AN, ED], loc=[AN_SCH, ED_SCH]),
    school(id="lasalle_street_primary_1871", kind=("school", {"storeys": 2, "w": 20.0, "d": 18.0}), division="n",
           name="LaSalle Street Primary School, North Clark Street",
           built=(1869, "attested"), fate="burned",
           who=["LaSalle-street Primary School (Elizabeth C. Rust, principal); the deaf-mute class's first room (1870)"],
           burning_by=("1871-10-10T01:00", "Andreas lists the LaSalle-street Primary, 'Clark Street near North Avenue', among the school-houses the fire destroyed; the fire reached North Avenue and the park's edge late on the Monday night. One o'clock on the Tuesday morning is inferred."),
           address="Clark Street near North Avenue, opposite Lincoln Park",
           where="North Clark Street north of North Avenue, opposite Lincoln Park.",
           # On the bend's far side, where Clark Street runs north-west along the old City Cemetery: between LaSalle and Clark, as the
           # directory has it. (Until 2026-12-26 the plan had no Clark Street here and it stood across the street, in the cemetery.)
           spot=lambda w, d: on_diagonal("North Clark Street", (523.6, 2757.7), 20.0, (400.0, 3032.0), -1, d),
           pos_note="'La Salle Street Primary School - Bet. LaSalle and Clark, north of North av.' (the directory); Andreas: 'located on Clark Street, near North Avenue, and opened in November, 1869 ... destroyed by the great fire' ($32,650), 'on North Clark Street, opposite Lincoln Park'. Set on the west side of Clark (the LaSalle side, facing the park) 70 m up the street from North Avenue.",
           sources=[AN, ED], loc=[AN_SCH, ED_SCH]),
    school(id="lincoln_street_primary_1871", kind=("frame_school", {"w": 12.0, "d": 16.0}), division="w",
           name="Lincoln Street Primary School",
           built=(1869, "reconstructed"), fate="survived",
           who=["Lincoln Street Primary School (Ellen J. Kennedy, principal)"],
           address="Lincoln Street, corner of West Indiana",
           where="Corner of Lincoln and West Indiana Streets.",
           spot=lambda w, d: gc("Lincoln St", "Indiana W", "nw", w, d, "s"),
           pos_note="'Lincoln Street Primary School - Lincoln, cor. W. Indiana' (the directory). Lincoln Street (now Wolcott, 1900 W) and West Indiana (Grand, 530 N) are set on the address grid; corner and form reconstructed.",
           sources=[ED], loc=[ED_SCH]),
    school(id="third_avenue_primary_1871", kind=("school", {"storeys": 2, "w": 15.0, "d": 18.0}), division="s",
           name="Third Avenue Primary School",
           built=(1870, "attested"), fate="survived",
           who=["Third-avenue Primary School (Mary J. Dewey, principal)"],
           address="Third Avenue near Twelfth Street",
           where="Third Avenue just north of Twelfth Street.",
           spot=lambda w, d: _snap_ew(729.0, -2151.0, "n", d),
           pos_note="'Third Avenue Primary School - Bet. 3d and 4th avs. near 12th' (the directory); Andreas: organised 28 February 1870, 'on Third Avenue, near Twelfth Street'. The plan draws no Third Avenue there: the school is set on Twelfth Street's north side where the avenue would meet it, its front to Twelfth; place reconstructed in place.",
           sources=[ED, AN], loc=[ED_SCH, AN_SCH]),
    # ================================================================ parish schools
    S(id="holy_family_boys_school_1871", kind=("parochial", {"w": 16.0, "d": 26.0, "storeys": 3}), division="w", function="school",
      name="Holy Family School for Boys, Morgan Street",
      built=(1868, "reconstructed"), fate="survived",
      who=["The Holy Family parish school for boys (Jesuit parish)"],
      address="Morgan Street near Twelfth",
      where="Morgan Street just north of Twelfth Street.",
      spot=lambda w, d: _snap_ew(grid_pt(-1000, -1200)[0] + 20, -2182.0, "n", d),
      pos_note="'Holy Family - (For boys) - Morgan, near 12th' (the directory). The plan draws no Morgan Street there: set on West Twelfth Street's north side at Morgan's place on the address grid (1000 W), its front to Twelfth; place reconstructed in place.",
      sources=[ED], loc=[ED_PAR]),
    S(id="holy_family_girls_school_1871", kind=("parochial", {"w": 14.0, "d": 22.0, "storeys": 3}), division="w", function="school",
      name="Holy Family School for Girls, West Taylor Street",
      built=(1868, "reconstructed"), fate="survived",
      who=["The Holy Family parish school for girls"],
      address="West Taylor Street near Lytle",
      where="West Taylor Street near Lytle Street.",
      spot=lambda w, d: g_ew(-1210, "Taylor", "n", d),
      pos_note="'Holy Family - (For girls) - W. Taylor, near Lytle' (the directory). Lytle Street is taken as about 1232 W on the address grid; side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="holy_name_school_1871", kind=("parochial", {"w": 14.0, "d": 22.0, "storeys": 3}), division="n", function="school",
      name="Holy Name School, Huron Street",
      built=(1868, "reconstructed"), fate="burned",
      who=["The Holy Name parish school"],
      address="Huron Street between North State and Cass",
      where="Huron Street between North State and Cass Streets.",
      spot=lambda w, d: face_between_ew("Huron", "State", "Cass", "n", "s", 0.5, d),
      pos_note="'Holy Name - Huron, bet. N. State and Cass' (the directory). The side and the place along the block are reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_boniface_school_1871", kind=("parochial", {"w": 14.0, "d": 20.0, "storeys": 2}), division="w", function="school",
      name="St. Boniface School, Cornell and Noble Streets",
      built=(1868, "reconstructed"), fate="survived",
      who=["St. Boniface's (German) parish school"],
      address="Cornell Street, north-east corner of Noble",
      where="North-east corner of Cornell and Noble Streets.",
      spot=lambda w, d: gc("Noble", "Cornell", "ne", w, d, "s"),
      pos_note="'St. Bonifacius - Cornell, ne. cor. Noble' (the directory). Noble (1400 W) and Cornell (taken as about 860 N, by St. Boniface's church on Chestnut) are set on the address grid.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_francis_school_1871", kind=("parochial", {"w": 16.0, "d": 22.0, "storeys": 3}), division="w", function="school",
      name="St. Francis' Schools, West Twelfth and Newberry",
      built=(1868, "reconstructed"), fate="survived",
      who=["St. Francis' (German) parish schools for boys and for girls"],
      address="West Twelfth Street, corner of Newberry Avenue",
      where="Corner of West Twelfth Street and Newberry Avenue.",
      spot=lambda w, d: gc("Newberry", "Twelfth", "ne", w, d, "s"),
      pos_note="'St. Francis - W. 12th, cor. Newberry' and 'St. Francis', (for girls) - W. 12th, cor. Newberry' (the directory), drawn as one house. Newberry Avenue is taken as about 832 W on the address grid; the corner is reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_johns_boys_school_1871", kind=("parochial", {"w": 14.0, "d": 22.0, "storeys": 3}), division="s", function="school",
      name="St. John's School for Boys, Clark Street",
      built=(1868, "reconstructed"), fate="survived",
      who=["St. John's parish school for boys"],
      address="Clark Street between Seventeenth and Eighteenth",
      where="Clark Street between Seventeenth and Eighteenth Streets.",
      spot=lambda w, d: face_between("Clark", "Seventeenth", "Eighteenth", "s", "e", 0.5, d),
      pos_note="'St. John's, (for boys) - Clark, bet. 17th and 18th' (the directory). Side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_johns_girls_school_1871", kind=("parochial", {"w": 13.0, "d": 20.0, "storeys": 2}), division="s", function="school",
      name="St. John's School for Girls, Fourth Avenue",
      built=(1868, "reconstructed"), fate="survived",
      who=["St. John's parish school for girls"],
      address="Fourth Avenue between Eighteenth and Nineteenth",
      where="Fourth Avenue between Eighteenth and Nineteenth Streets.",
      spot=lambda w, d: g_ns("Fourth", -1850, "w", d),
      pos_note="'St. John's, (for girls) - 4th av. bet. 18th and 19th' (the directory). Set on Fourth Avenue by the address grid; side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_josephs_school_1871", kind=("parochial", {"w": 14.0, "d": 20.0, "storeys": 3}), division="n", function="school",
      name="St. Joseph's School, Chicago Avenue and Cass",
      built=(1868, "reconstructed"), fate="burned",
      who=["St. Joseph's (German) parish school"],
      address="Chicago Avenue, corner of Cass",
      where="Corner of Chicago Avenue and Cass Street.",
      spot=lambda w, d: at_corner("Cass", "Chicago", "n", "se", w, d, "n"),
      pos_note="'St. Joseph's - Chicago av. cor. Cass' (the directory). Which corner is reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_marys_girls_school_1871", kind=("parochial", {"w": 13.0, "d": 24.0, "storeys": 3}), division="s", function="school",
      name="St. Mary's School for Girls, Wabash Avenue",
      built=(1865, "reconstructed"), fate="burned",
      who=["St. Mary's parish school for girls"],
      address="Nos. 131 and 133 Wabash Avenue",
      where="Wabash Avenue between Madison and Monroe Streets.",
      spot=lambda w, d: face_between("Wabash", "Madison", "Monroe", "s", "e", 0.35, d),
      pos_note="'St. Mary's, (for girls) - 131 and 133 Wabash av.' (the directory). Wabash Avenue's old numbers are not modelled; read on the numbering of State, its neighbour (Madison at 142, odd east), 131-133 is just north of Madison, but St. Mary's church stood at Wabash and Madison, so the school is set on the east side a little south of the corner. Inferred block, reconstructed place.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_mary_of_the_lake_school_1871", kind=("parochial", {"w": 16.0, "d": 24.0, "storeys": 3}), division="n", function="school",
      name="St. Mary's of the Lake School, Cass Street",
      built=(1865, "reconstructed"), fate="burned",
      who=["St. Mary's of the Lake school"],
      address="Cass Street near Chicago Avenue",
      where="Cass Street just south of Chicago Avenue.",
      spot=lambda w, d: face_between("Cass", "Superior", "Chicago", "n", "w", 0.55, d),
      pos_note="'St. Mary's of the Lake - Cass, near Chicago av.' (the directory). Side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_michaels_school_1871", kind=("parochial", {"w": 14.0, "d": 22.0, "storeys": 3}), division="n", function="school",
      name="St. Michael's School, Hurlbut Street",
      built=(1868, "reconstructed"), fate="burned",
      who=["St. Michael's (German) parish school"],
      address="No. 188 Hurlbut Street",
      where="Hurlbut Street south of North Avenue.",
      spot=lambda w, d: g_ns("Hurlbut", 1560, "w", d),
      pos_note="'St. Michael's, (German) - 188 Hurlbut' (the directory). No table read converts Hurlbut Street's old numbers, so the school is set by St. Michael's parish at North Avenue, just south of it; place reconstructed in place.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_patricks_school_1871", kind=("parochial", {"w": 16.0, "d": 24.0, "storeys": 3}), division="w", function="school",
      name="St. Patrick's Schools, Desplaines Street",
      built=(1866, "reconstructed"), fate="survived",
      who=["St. Patrick's parish schools for boys and for girls"],
      address="Desplaines Street near Adams",
      where="South Desplaines Street just north of Adams Street.",
      spot=lambda w, d: face_between("Desplaines", "Monroe", "Adams", "w", "w", 0.72, d),
      pos_note="'St. Patrick's, (for boys) - Desplaines, near Adams' and the same for girls (the directory), drawn as one house. Side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_peters_school_1871", kind=("parochial", {"w": 14.0, "d": 22.0, "storeys": 3}), division="s", function="school",
      name="St. Peter's School, Clark and Polk Streets",
      built=(1866, "reconstructed"), fate="survived",
      who=["St. Peter's (German) parish school"],
      address="Clark Street, corner of Polk",
      where="Corner of Clark and Polk Streets.",
      spot=lambda w, d: at_corner("Clark", "Polk", "s", "sw", w, d, "e"),
      pos_note="'St. Peter's - Clark, cor. Polk' (the directory). Which corner is reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_johns_lutheran_school_1871", kind=("parochial", {"w": 12.0, "d": 18.0, "frame": True}), division="w", function="school",
      name="St. John's German Lutheran School, Fulton and Hoyne",
      built=(1868, "reconstructed"), fate="survived",
      who=["The German Evangelical Lutheran school attached to St. John's Church"],
      address="Fulton Street, corner of Hoyne",
      where="Corner of Fulton and Hoyne Streets.",
      spot=lambda w, d: gc("Hoyne", "Fulton", "ne", w, d, "s"),
      pos_note="'German Evangelical Lutheran School, attached to St. John's Church - Fulton, cor. Hoyne' (the directory). Hoyne (2100 W) and Fulton (300 N) are set on the address grid; corner and frame reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="zion_lutheran_school_1871", kind=("parochial", {"w": 11.0, "d": 16.0, "frame": True}), division="w", function="school",
      name="Zion Church School, Union and Mitchell",
      built=(1868, "reconstructed"), fate="survived",
      who=["St. Paul's (German United Lutheran) second school, adjoining Zion Church"],
      address="Union Street, north-west corner of Mitchell",
      where="North-west corner of Union and Mitchell Streets.",
      spot=lambda w, d: at_corner("Union", "Mitchell", "w", "nw", w, d, "e"),
      pos_note="'Second School - Adjoining Zion Church, Union, nw. cor. Mitchell' (the directory).",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_peters_lutheran_school_1871", kind=("parochial", {"w": 11.0, "d": 16.0, "frame": True}), division="w", function="school",
      name="St. Peter's Church School, Chicago Avenue and Noble",
      built=(1868, "reconstructed"), fate="survived",
      who=["St. Paul's (German United Lutheran) fourth school, adjoining St. Peter's Church"],
      address="Chicago Avenue, corner of Noble",
      where="Corner of West Chicago Avenue and Noble Street.",
      spot=lambda w, d: gc("Noble", "Chicago", "sw", w, d, "n"),
      pos_note="'Fourth School - Adjoining St. Peter's Church, Chicago av. cor. Noble' (the directory). Noble Street (1400 W) is set on the address grid; corner and frame reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="st_pauls_second_school_1871", kind=("parochial", {"w": 11.0, "d": 16.0, "frame": True}), division="n", function="school",
      name="St. Paul's Second School, Larrabee Street",
      built=(1868, "reconstructed"), fate="burned",
      who=["St. Paul's (German United Lutheran) second school"],
      address="Larrabee Street near Clybourn Avenue",
      where="Larrabee Street near Clybourn Avenue.",
      spot=lambda w, d: g_ns(-600, 1680, "w", d),
      pos_note="'S. Paul's Second School - Larrabee, near Clybourn av.' (the directory). Set on Larrabee (600 W) by the address grid where Clybourn Avenue crosses it (about 1680 N); side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    S(id="german_english_school_van_buren_1871", kind=("school", {"storeys": 3, "w": 14.0, "d": 20.0}), division="s", function="school",
      name="German and English School, Van Buren Street",
      built=(1866, "reconstructed"), fate="burned",
      who=["A German and English school"],
      address="Van Buren Street between Clark Street and Fourth Avenue",
      where="Van Buren Street between Clark Street and Fourth Avenue.",
      spot=lambda w, d: face_between_ew("Van Buren", "Fourth", "Clark", "s", "n", 0.5, d),
      pos_note="'German and English School - VanBuren, bet. Clark and 4th av.' (the directory). Side and place reconstructed.",
      sources=[ED], loc=[ED_PAR]),
    # ================================================================ asylums and homes
    S(id="magdalen_asylum_1871", kind=("asylum", {"w": 22.0, "d": 15.0, "storeys": 3}), division="n", function="asylum",
      name="Magdalen Asylum, North Market and Elm Streets",
      built=(1866, "reconstructed"), fate="burned",
      who=["The Magdalen Asylum (the House of the Good Shepherd's charge)"],
      address="North Market Street, south-west corner of Elm",
      where="South-west corner of North Market and Elm Streets.",
      spot=lambda w, d: at_corner("Market", "Elm", "n", "sw", w, d, "e"),
      pos_note="'Magdalen Asylum - N. Market, sw. cor. Elm' (the directory).",
      sources=[ED], loc=[ED_ASY]),
    S(id="newsboys_home_1871", kind=("asylum", {"w": 12.0, "d": 22.0, "storeys": 3, "mansard": False}), division="s", function="asylum",
      name="Newsboys' and Bootblacks' Home, Quincy Street",
      built=(1868, "reconstructed"), fate="burned",
      who=["The Newsboys' and Bootblacks' Home"],
      address="Nos. 122 and 124 Quincy Street",
      where="Quincy Street just east of Clark Street.",
      spot=lambda w, d: _snap_ew(corner("Clark", "Quincy", "s")[0] + 13.0 + w / 2, corner("Clark", "Quincy", "s")[1], "s", d),
      pos_note="'Newsboys' and Bootblacks' Home - 122 and 124 Quincy' (the directory). Quincy Street's old numbers are not modelled; read on Madison's (Clark at 125, even south), 122-124 is the last front east of Clark on the south side. Inferred from the neighbouring street's model.",
      sources=[ED], loc=[ED_ASY, NUMS]),
    S(id="nursery_half_orphan_asylum_1871", kind=("asylum", {"w": 24.0, "d": 16.0, "storeys": 3}), division="n", function="asylum",
      name="Nursery and Half Orphan Asylum, Wisconsin and Franklin",
      built=(1866, "reconstructed"), fate="burned",
      who=["The Chicago Nursery and Half Orphan Asylum"],
      address="Wisconsin Street, corner of Franklin",
      where="Corner of Wisconsin and North Franklin Streets.",
      spot=lambda w, d: at_corner("Franklin", "Wisconsin", "n", "se", w, d, "n"),
      pos_note="'Nursery and Half Orphan Asylum - Wisconsin, cor. Franklin' (the directory). Which corner is reconstructed.",
      sources=[ED], loc=[ED_ASY]),
    S(id="erring_womans_refuge_1871", kind=("asylum", {"w": 18.0, "d": 14.0, "frame": True}), division="s", function="asylum",
      name="Erring Woman's Refuge, Indiana Avenue and Thirty-first",
      built=(1866, "reconstructed"), fate="survived",
      who=["The Erring Woman's Refuge for Reform"],
      address="Indiana Avenue, corner of Thirty-first Street",
      where="Corner of Indiana Avenue and Thirty-first Street.",
      spot=lambda w, d: at_corner("Indiana", "Thirty-first", "s", "nw", w, d, "e"),
      pos_note="'Erring Woman's Refuge - Indiana av. cor. 31st' (the directory). Corner and frame reconstructed.",
      sources=[ED], loc=[ED_ASY]),
    S(id="st_vincent_house_of_providence_1871", kind=("asylum", {"w": 22.0, "d": 15.0, "storeys": 3}), division="n", function="asylum",
      name="St. Vincent's House of Providence, Huron Street",
      built=(1866, "reconstructed"), fate="burned",
      who=["St. Vincent's House of Providence"],
      address="No. 301 Huron Street",
      where="Huron Street between Clark and Dearborn Streets.",
      spot=lambda w, d: g_ew(-chav_w(301) - 40, "Huron", "n", d),
      pos_note="'St. Vincent House of Providence - 301 Huron' (the directory). Huron's old numbers counted east from the river at Chicago Avenue's spacing put No. 301 at about " + f"{chav_w(301):.0f}" + " W; odd numbers north. The Third Precinct station stands on that block's north side (the directory), so the house is set a few lots west of it. Inferred from the neighbouring street's table, so reconstructed in place.",
      sources=[ED], loc=[ED_ASY, CHAV]),
    S(id="st_pauls_orphan_asylum_1871", kind=("asylum", {"w": 16.0, "d": 14.0, "frame": True}), division="n", function="asylum",
      name="St. Paul's Presbyterian Orphan Asylum, Ontario Street",
      built=(1866, "reconstructed"), fate="burned",
      who=["St. Paul's Presbyterian Orphan Asylum"],
      address="No. 185 Ontario Street",
      where="Ontario Street between LaSalle and Wells Streets.",
      spot=lambda w, d: g_ew(-chav_w(185), "Ontario", "n", d),
      pos_note="'St. Paul's Presbyterian Orphan Asylum - 185 Ontario' (the directory). Counted east from the river at Chicago Avenue's spacing, No. 185 is about " + f"{chav_w(185):.0f}" + " W; odd numbers north. Inferred from the neighbouring street's table, so reconstructed in place.",
      sources=[ED], loc=[ED_ASY, CHAV]),
    S(id="protestant_orphan_asylum_1871", kind=("asylum", {"w": 28.0, "d": 16.0, "storeys": 3}), division="s", function="asylum",
      name="Protestant Orphan Asylum, Michigan Avenue",
      built=(1866, "reconstructed"), fate="survived",
      who=["The Chicago Protestant Orphan Asylum"],
      address="Michigan Avenue, corner of Twenty-seventh (the OCR reads '27ih')",
      where="Corner of Michigan Avenue and Twenty-seventh Street.",
      spot=lambda w, d: _snap_ns(*corner("Michigan", "Twenty-seventh", "s"), "w", d, 150),
      pos_note="'Protestant Orphan Asylum - Michigan av. cor. 27th' (the directory). The plan draws no Twenty-seventh Street at the avenue: set on Michigan's west side at the address grid's Twenty-seventh; the side is reconstructed.",
      sources=[ED], loc=[ED_ASY]),
    S(id="st_mary_st_joseph_orphan_asylum_1871", kind=("asylum", {"w": 26.0, "d": 16.0, "storeys": 3}), division="n", function="asylum",
      name="St. Mary and St. Joseph Orphan Asylum, Superior and State",
      built=(1865, "reconstructed"), fate="burned",
      who=["The St. Mary and St. Joseph Orphan Asylum (the Sisters of Mercy)"],
      address="Superior Street, north-east corner of State",
      where="North-east corner of Superior and North State Streets.",
      spot=lambda w, d: at_corner("State", "Superior", "n", "ne", w, d, "w"),
      pos_note="'St. Mary and St. Joseph Orphan Asylum - Superior, ne. cor. State' (the directory). The Cathedral of the Holy Name stands on that corner itself (Andreas vol. 2, p. 753), so the asylum is set beside it on the same corner's ground, its front on State Street north of the church; its place on the block is reconstructed.",
      sources=[ED], loc=[ED_ASY]),
    S(id="washingtonian_home_1871", kind=("asylum", {"w": 22.0, "d": 15.0, "storeys": 3}), division="w", function="asylum",
      name="Washingtonian Home, Madison and Ogden",
      built=(1866, "reconstructed"), fate="survived",
      who=["The Washingtonian Home for inebriates"],
      address="Madison Street, corner of the Southwestern Plank Road",
      where="West Madison Street at the Southwestern Plank Road (Ogden Avenue).",
      spot=lambda w, d: g_ew(-1660, "Madison", "s", d),
      pos_note="'Washingtonian Home - Madison, cor. South-western plank road' (the directory); the alarm list's box 272 is 'Madison street and Southwestern plank road'. The plank road is Ogden Avenue, which crosses Madison by Ashland; set on Madison by the address grid there. Side and place reconstructed.",
      sources=[ED], loc=[ED_ASY, "City and County Record, 'Fire Alarm and Police Telegraph', box No. 272"]),
    S(id="foundlings_home_1871", kind=("asylum", {"w": 16.0, "d": 16.0, "frame": True}), division="w", function="asylum",
      name="Chicago Foundlings' Home, West Randolph Street",
      built=(1871, "reconstructed"), fate="survived",
      who=["The Chicago Foundlings' Home (visitors Tuesdays, Thursdays and Saturdays, 10 to 3)"],
      address="Nos. 266 and 268 West Randolph Street",
      where="West Randolph Street west of Halsted Street.",
      spot=lambda w, d: g_ew(-1010, "Randolph", "s", d),
      pos_note="'Chicago Foundlings' Home - 266 and 268 W. Randolph' (the directory). The 1909 table's West Chicago Avenue gives old 227 as new 1113 W; the West Division's other cross streets taken to number alike, old 266 is about new 1010 W, even numbers south as on West Chicago Avenue. Inferred from the neighbouring street's table, so reconstructed in place.",
      sources=[ED], loc=[ED_ASY, "the 1909 renumbering table's West Chicago Avenue (old 227 = new 1113 West)"]),
    # ================================================================ market hall
    S(id="north_market_hall_1871", kind="market_hall", division="n", function="market_hall",
      name="North Market Hall, Michigan Street",
      built=(1868, "inferred"), fate="burned",
      who=["North Market Hall: the North Division's market, its hall over it (August VonderWense, janitor)"],
      address="Michigan Street near North Clark",
      where="Michigan Street just east of North Clark Street.",
      spot=lambda w, d: face_between_ew("Michigan", "Clark", "Dearborn", "n", "n", 0.25, d),
      pos_note="'North Market Hall - Michigan, nr. N. Clark' (the directory's halls); Andreas: the Third Precinct's station of 1863 was 'at the north end of North Market Hall, Michigan Street east of Clark', and 'The old North Side Market Hall was burned April 18, 1868'; the 1871 directory lists it again, with a janitor, so a hall stood there in 1871 (built after the 1868 fire, inferred). Set east of Clark on Andreas's word; the side is reconstructed.",
      sources=[ED, AN], loc=[ED_HALL, "alphabetical directory: 'VonderWense August, janitor, North Market Hall'", "vol. 2, 'Police', the precincts of 1863; 'Fires', 1868"]),
]


def livery(id, name, addr, where, spot, note, kind=("livery", {}), fate="burned", extra_src=(), loc_extra=()):
    return S(id=id, kind=kind, division="s", function="stable", name=name, built=(1866, "reconstructed"), fate=fate,
             who=[name.split(",")[0] + ": livery, boarding and sale stable"], address=addr, where=where, spot=spot,
             pos_note=note, sources=[ED], loc=[ED_LIV] + list(loc_extra))


SITES += [
    livery("schall_trudell_stable_1871", "Schall & Trudell's Livery Stable, Randolph Street", "Nos. 75 and 77 Randolph Street",
           "North side of Randolph Street between State and Dearborn Streets.",
           lambda w, d: num_spot("Randolph", 76, d),
           "'Schall & Trudell, 75 and 77 Randolph' (the classified list; 'livery, sale and boarding stable' in the alphabetical). Placed on " + NUMS + ": State at 57, Dearborn at 91, odd north.", loc_extra=[NUMS]),
    livery("egleston_stable_1871", "W. W. Egleston & Co.'s Livery Stable, State Street", "No. 147 State Street",
           "East side of State Street between Madison and Monroe Streets.",
           lambda w, d: num_spot("State Street", 155, d),
           "'Egleston W. W. & Co. 147 State' (the classified list). Placed on " + NUMS + ": Madison at 142, Monroe at 176, odd east. No. 147 falls on the deep lot of Newton's stable round the corner (54 Madison), so it is set at the model's No. 155, the first ground clear of it on the face; its place along the block is reconstructed.", loc_extra=[NUMS]),
    livery("yott_stable_1871", "Francis Yott's Livery Stable, State Street", "No. 180 State Street",
           "West side of State Street just south of Monroe Street.",
           lambda w, d: num_spot("State Street", 180, d),
           "'Yott Francis, 180 State' (the classified list; 'Yott Frank, livery stable, 180 State' in the alphabetical). Placed on " + NUMS + ", carried on past Monroe (176) at 34 numbers to a block; even west.", loc_extra=[NUMS]),
    livery("rinne_stable_1871", "L. H. Rinne's Livery Stable, State Street", "No. 192 State Street",
           "West side of State Street between Monroe and Adams Streets.",
           lambda w, d: num_spot("State Street", 192, d),
           "'L. H. Rinne, livery and sale stable, 192 State' (the alphabetical; the classified's '102 State' read as the OCR's slip for 192). Placed on " + NUMS + ", carried on past Monroe (176) at 34 numbers to a block; even west.", loc_extra=[NUMS]),
    livery("lingle_stable_1871", "Alfred Lingle's Livery Stable, Dearborn Street", "No. 159 Dearborn Street",
           "East side of Dearborn Street between Madison and Monroe Streets.",
           lambda w, d: num_spot("Dearborn Street", 159, d),
           "'Lingle Alfred, livery, 159 Dearborn' (the alphabetical; the classified's OCR reads '1.50'). Placed on " + NUMS + ": Madison at 130, Monroe at 166, odd east.", loc_extra=[NUMS]),
    livery("campbell_stable_1871", "James A. Campbell & Co.'s Livery Stables, State Street", "Nos. 269 and 271 State Street",
           "East side of State Street between Jackson and Van Buren Streets.",
           lambda w, d: num_spot("State Street", 270, d),
           "'Campbell James A Co. livery and boarding stables, 269 and 271 State' (the alphabetical). Placed on " + NUMS + ", carried on past Monroe at 34 numbers to a block (Jackson about 244, Van Buren about 278); odd east.", loc_extra=[NUMS]),
    livery("hanchett_carter_stable_1871", "Hanchett & Carter's Livery Stable, State Street", "Nos. 282 and 284 State Street",
           "West side of State Street just south of Van Buren Street.",
           lambda w, d: num_spot("State Street", 283, d),
           "'Hanchett & Carter, livery stable, 282 and 284 State' (the alphabetical). Placed on " + NUMS + ", carried on past Monroe at 34 numbers to the grid's 100 (Van Buren about 278, Harrison about 346); even west.", loc_extra=[NUMS]),
    livery("bennett_stable_1871", "H. J. Bennett's Livery Stable, State Street", "Nos. 454 and 456 State Street",
           "West side of State Street between Polk and Taylor Streets.",
           lambda w, d: num_spot("State Street", 455, d),
           "'Bennett H. J. livery stable, 454 and 456 State' (the alphabetical). Placed on " + NUMS + ", carried on past Monroe at 34 numbers to the grid's 100 (Polk about 414, Taylor about 482); even west. The carrying-on is an inference.", fate="survived", loc_extra=[NUMS]),
    livery("newton_stable_1871", "William Newton & Co.'s Livery Stable, Madison Street", "No. 54 Madison Street",
           "South side of Madison Street just east of State Street.",
           lambda w, d: num_spot("Madison", 46, d),
           "'Newton William & Co. 54 Madison' (the classified list). Placed on " + NUMS + ": Wabash at 22, State at 56, even south. The model's No. 54 falls on State Street's walk, so the stable is set at its No. 46, a lot back from the corner, clear of the walk and of the corner ground where the scene's State-and-Madison stand looks north; its place along the block is reconstructed.", loc_extra=[NUMS]),
    livery("nau_stable_1871", "Charles Nau's Livery Stable, Washington Street", "No. 215 Washington Street",
           "North side of Washington Street just east of Franklin Street.",
           lambda w, d: num_spot("Washington", 213, d),
           "'Nau Charles, livery stable, 215 Washington' (both lists). Placed on " + NUMS + ", carried on past Fifth Avenue (182) at 34 numbers to a block (Franklin about 216); odd north.", loc_extra=[NUMS]),
    livery("dutton_stable_1871", "Silas Dutton's Livery Stable, Franklin Street", "No. 13 Franklin Street",
           "East side of Franklin Street between South Water and Lake Streets.",
           lambda w, d: face_between("Franklin", "South Water", "Lake", "s", "e", 0.6, d),
           "'Dutton Silas, livery and boarding stable, 13 Franklin' (both lists). Franklin Street's old numbers are not modelled; numbered as LaSalle is (South Water 1, Lake 20, odd east), No. 13 is between South Water and Lake on the east side. Inferred from the neighbouring street's model.", loc_extra=[NUMS]),
    livery("howes_stable_1871", "John Howes' Livery Stable, Franklin Street", "No. 50 Franklin Street",
           "West side of Franklin Street between Lake and Randolph Streets.",
           lambda w, d: face_between("Franklin", "Lake", "Randolph", "s", "w", 0.8, d),
           "'Howes John, livery and boarding stable, 50 Franklin' (both lists). Numbered as LaSalle is (Lake 20, Randolph 57, even west), No. 50 is near Randolph on the west side. Inferred from the neighbouring street's model.", loc_extra=[NUMS]),
    livery("us_express_stables_1871", "United States Express Co.'s Stables, Monroe Street", "Nos. 203 and 205 Monroe Street",
           "North side of Monroe Street just west of Fifth Avenue.",
           lambda w, d: face_between_ew("Monroe", "Fifth", "Franklin", "s", "n", 0.3, d),
           "'Knights H. H. Capt. supt. U. S. Ex. Stables, 203 and 205 Monroe' (the alphabetical). Monroe's old numbers are not modelled; numbered as Madison is (Fifth Avenue at 195, odd north), Nos. 203-205 are just west of Fifth Avenue on the north side. Inferred from the neighbouring street's model.", loc_extra=[NUMS]),
    livery("brookman_skinner_stable_1871", "Brookman & Skinner's Livery Stables, Wabash Avenue", "Nos. 47 and 49 Wabash Avenue",
           "East side of Wabash Avenue between Lake and Randolph Streets.",
           lambda w, d: face_between("Wabash", "Lake", "Randolph", "s", "e", 0.25, d),
           "'Brookman & Skinner, livery stables, 47 and 49 Wabash av.' (the alphabetical). Wabash's old numbers are not modelled; numbered as State is (Lake 40, Randolph 74, odd east), Nos. 47-49 are a little south of Lake on the east side. Inferred from the neighbouring street's model.", loc_extra=[NUMS]),
    livery("schuman_stable_1871", "William Schuman's Livery Stable, Van Buren Street", "No. 16 Van Buren Street",
           "North side of Van Buren Street between Michigan and Wabash Avenues.",
           lambda w, d: face_between_ew("Van Buren", "Michigan", "Wabash", "s", "n", 0.6, d),
           "'Schuman William, 16 Van Buren' (the classified list). Numbered as Lake Street is (Wabash at 22, even north), No. 16 is between Michigan and Wabash on the north side. Inferred from the neighbouring street's model.", loc_extra=[NUMS]),
    livery("haas_powell_stable_1871", "Haas & Powell's Livery Stable, West Madison Street", "Nos. 25 to 31 West Madison Street",
           "West Madison Street between Canal and Clinton Streets.",
           lambda w, d: face_between_ew("West Madison", "Canal", "Clinton", "w", "n", 0.55, d),
           "'Haas & Powell, livery stable, 25 to 31 W. Madison' (both lists). The West Division's numbers began at the river, so Nos. 25-31 are in the first block west of it, between Canal and Clinton; the side is reconstructed.", fate="survived"),
    livery("gillett_stable_1871", "G. W. Gillett's Livery Stable, North State Street", "Nos. 51 to 57 North State Street",
           "East side of North State Street near Indiana Street.",
           lambda w, d: g_ns("State", dear_n(54), "e", d),
           "'Gillett G. W. 51 to 57 N. State' (the classified list). Numbered like Dearborn Avenue in the 1909 table, old 54 is about new " + f"{dear_n(54):.0f}" + " North; odd east.", loc_extra=[DEAR]),
    livery("mortran_stable_1871", "Nathan Mortran's Livery Stable, North Wells Street", "Nos. 53 and 55 North Wells Street",
           "East side of North Wells Street near Indiana Street.",
           lambda w, d: g_ns("Wells", dear_n(54), "e", d),
           "'Mortran Nathan, 53 and 55 N. Wells' (the classified list). Numbered like Dearborn Avenue in the 1909 table, about new " + f"{dear_n(54):.0f}" + " North; odd east.", loc_extra=[DEAR]),
    livery("healy_stable_1871", "P. J. Healy's Livery Stable, North Clark Street", "No. 256 North Clark Street",
           "West side of North Clark Street north of Chicago Avenue.",
           lambda w, d: g_ns("Clark", dear_n(256), "w", d),
           "'Healy P. J. 256 N. Clark' (the classified list). Numbered like Dearborn Avenue in the 1909 table, about new " + f"{dear_n(256):.0f}" + " North; even west.", loc_extra=[DEAR]),
    livery("doughty_stable_1871", "Addison Doughty's Livery Stable, North Clark Street", "No. 523 North Clark Street",
           "East side of North Clark Street near Schiller Street.",
           lambda w, d: g_ns("Clark", dear_n(523), "e", d),
           "'Doughty Addison, 523 N. Clark' (the classified list). Numbered like Dearborn Avenue in the 1909 table, about new " + f"{dear_n(523):.0f}" + " North; odd east.", loc_extra=[DEAR]),
    livery("niemann_stable_1871", "C. H. Niemann's Livery Stable, North Wells Street", "Nos. 655 to 659 North Wells Street",
           "East side of North Wells Street north of North Avenue.",
           lambda w, d: g_ns("Wells", dear_n(657), "e", d),
           "'Niemann C. H. grocer and livery stable, 655 to 659 N. Wells' (the alphabetical). Numbered like Dearborn Avenue in the 1909 table, carried past its last read pair, about new " + f"{dear_n(657):.0f}" + " North; odd east. Inferred.", loc_extra=[DEAR]),
    livery("cregan_stable_1871", "Henry Cregan's Livery Stable, Ohio Street", "No. 170 Ohio Street",
           "South side of Ohio Street between Wells and Franklin Streets.",
           lambda w, d: g_ew(-chav_w(170), "Ohio", "s", d),
           "'Cregan Henry, 170 Ohio' (the classified list). Counted east from the river at Chicago Avenue's spacing, about " + f"{chav_w(170):.0f}" + " W; even south. Inferred from the neighbouring street's table.", loc_extra=[CHAV]),
    livery("sheppard_stable_1871", "W. H. Sheppard's Livery Stable, Superior Street", "No. 357 Superior Street",
           "North side of Superior Street just east of State Street.",
           lambda w, d: g_ew(-chav_w(357), "Superior", "n", d),
           "'Sheppard W. H. 357 Superior' (the classified list). Counted east from the river at Chicago Avenue's spacing, about " + f"{-chav_w(357):.0f}" + " E; odd north. Inferred from the neighbouring street's table.", loc_extra=[CHAV]),
    livery("smith_flagg_stable_1871", "Smith & Flagg's Livery Stable, Indiana Street", "Nos. 214 and 216 Indiana Street",
           "South side of Indiana Street near Wells Street.",
           lambda w, d: g_ew(-chav_w(215), 530, "s", d),
           "'Smith & Flagg, 214 and 216 Indiana' (the classified list). Counted east from the river at Chicago Avenue's spacing, about " + f"{chav_w(215):.0f}" + " W; even south. Inferred from the neighbouring street's table.", loc_extra=[CHAV]),
    livery("millemann_stable_1871", "David Millemann's Livery Stable, Lincoln Avenue", "Nos. 1 and 3 Lincoln Avenue",
           "The first front of Lincoln Avenue, at its foot by North Avenue.",
           lambda w, d: _lincoln_foot(d),
           "'Millemann David, livery stable, 1 and 3 Lincoln av.' (the alphabetical). Set at the avenue's foot, where its numbers begin, on the odd (east) hand; inferred.", kind=("livery", {"frame": True})),
]


def _mitchell(d):
    hw = next(st["width_m"] / 2 + st.get("walk_m", 0) for st in PLAN.doc["streets"] if st.get("name") == "Mitchell Street")
    e = (corner("Jefferson", "Twelfth", "w")[0] + corner("Union", "Twelfth", "w")[0]) / 2
    from place import on_ew_line
    return on_ew_line(e, -2563.8, hw, "s", d)


def _quincy(w, d):
    e, n = corner("Clark", "Quincy", "s")
    y, hw = PLAN.snap_ew(e + 30, n, 30)
    xs, hw_ns, _ = PLAN.snap_ns(e, n, 30)
    return xs + hw_ns + 0.6 + w / 2 + 1.0, y - (hw + 0.6 + d / 2), "n"


def _lincoln_foot(d):
    pts = [p for a, b in polyline("Lincoln Avenue") for p in (a, b)]
    foot = min(pts, key=lambda p: p[1])
    far = max(pts, key=lambda p: p[1])
    return on_diagonal("Lincoln Avenue", foot, 40.0, far, 1, d)


_TWO = ("TWO TRACINGS OF ONE STREET. The corridor is the 1835 plat's {plat}, derived from the "
        "street control; this building fronts the building line of the 1871 scene's {street} (traced "
        "from Mitchell's 1870 map), the street a visitor walks in front of it, and the two tracings "
        "disagree by about {m} m here, a measurement about the plat and the georeference rather "
        "than a building in the road. The only escape ({esc} m {dir}) would set it back from the walk it "
        "fronts{extra}. Refused rather than repaired (T-3955).")


def _two(street, m, esc, dir, extra="", plat=None):
    return _TWO.format(plat=plat or street, street=street, m=m, esc=esc, dir=dir, extra=extra)


# Laps of the 1835 plat's street corridors (tools/measure_corridor_intrusion.py), refused in
# writing: each building stands on the 1871 scene's own building line of the street it fronts.
REFUSED = {
    "dutton_stable_1871": _two("Franklin Street", "0.5", "0.5", "east"),
    "howes_stable_1871": _two("Franklin Street", "6", "5.8", "west"),
    "nau_stable_1871": _two("Washington Street", "4", "4.0", "north"),
    "schall_trudell_stable_1871": _two("Randolph Street", "4", "4.4", "south"),
    "haas_powell_stable_1871": _two("Madison Street", "12", "16.6", "north"),
    "gillett_stable_1871": _two("North State Street", "5", "5.4", "east", plat="Wolcott Street (North State Street by 1871)"),
    "sheppard_stable_1871": _two("Superior Street", "11", "24.9", "south"),
    "north_market_hall_1871": _two("Michigan Street", "12", "32.9", "north",
                                   extra=", across the whole of the 1871 scene's Michigan Street"),
    "st_mary_st_joseph_orphan_asylum_1871": _two(
        "North State Street", "3", "14.5", "east", plat="Wolcott Street (North State Street by 1871)",
        extra=" beside the cathedral, and would then lap the plat's Superior Street"),
}


# ================================================================ T-4167 horse-railway car barns
ED_ALARM = "'Fire Alarm Telegraph', the list of signal boxes: '264. West Division Railway barn, city limits', between '263. Lake and Leavitt streets' and '265. Madison and Leavitt streets' (djvu.txt line 2537)"
AN_FIELD = "vol. 2, 'Trade and Manufactures', Marshall Field & Co. (p. 695): after the fire 'they resumed business in the old horse-railway barn, at the corner of State and Twentieth streets'"


def _west_division_barn(w, d):
    # Madison Street's last block before Western Avenue, the 1863 city limits where the line ends
    # (the alarm list's box 264 lies between the Leavitt Street boxes on Lake and Madison).
    e, n = grid_pt(GRID_X["Western"] + 40 + w / 2, 0)
    return _snap_ew(e, n, "n", d, reach=120)


SITES += [
    S(id="chicago_city_railway_barn_1871", kind=("car_barn", {"w": 22.0, "d": 64.0, "tracks": 3}), division="s", function="stable",
      function_word="horse-railway car barn",
      name="Chicago City Railway car barn, State and Twentieth Streets",
      built=(1864, "reconstructed"), fate="survived",
      who=["The Chicago City Railway: car barn and stables for its State Street horse cars"],
      address="State Street at the corner of Twentieth Street",
      where="State Street at Twentieth Street, beside the State Street line.",
      spot=lambda w, d: at_corner("State", "Twentieth", "s", "ne", w, d, "w"),
      pos_note="Andreas, Marshall Field & Co.: after the fire the firm 'resumed business in the old horse-railway barn, at the corner of State and Twentieth streets'; the State Street line was the Chicago City Railway's. Which corner is not said: set on the north-east, fronting State Street, its place on the block reconstructed. Outside the burnt district, it stood.",
      sources=[AN], loc=[AN_FIELD]),
    S(id="west_division_railway_barn_1871", kind=("car_barn", {"w": 22.0, "d": 64.0, "tracks": 3}), division="w", function="stable",
      function_word="horse-railway car barn",
      name="West Division Railway car barn, West Madison Street at the city limits",
      built=(1864, "reconstructed"), fate="survived",
      who=["The Chicago West Division Railway: car barn and stables at the western limits (Charles J. Barse, superintendent of the barn)"],
      address="West Madison Street at the city limits (Western Avenue)",
      where="West Madison Street's last block before Western Avenue, north side.",
      spot=_west_division_barn,
      pos_note="Edwards' alarm list: box 264, 'West Division Railway barn, city limits', between the Lake and Leavitt and the Madison and Leavitt boxes, so beyond Leavitt between Lake and Madison Streets; the timetable runs the Randolph and Madison cars 'to western limits'; the alphabetical lists 'Barse Charles J. supt. West Div. Street Ry. barn'. Set on Madison Street's north side in the last block before Western Avenue, where the 1863 limits ran and the line ends; its place along the street is reconstructed.",
      sources=[ED], loc=[ED_ALARM, "the timetable, 'City Railway and Omnibus Routes'", "alphabetical directory: 'Barse Charles J. supt. West Div. Street Ry. barn'"]),
]
