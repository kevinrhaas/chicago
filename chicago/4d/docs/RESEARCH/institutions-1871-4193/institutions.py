"""T-4193: where the 1871 institutions, seminaries, convents and churches the town lacked stood,
and what the sources say of each. Imported by build.py.

Two kinds of record come out of this file:

- STRUCTURES: buildings built on the landmark_1871 archetype (as T-3955 built the city's schools,
  asylums and homes), placed on the 1871 plan's own street lines by
  docs/RESEARCH/civic-houses-1871-3955/place.py. Each `spot` is a function of the building's
  (width, depth) returning (e, n, facing) in the scene's local metres.
- LANDMARKS: convents and small churches added to data/landmarks/research.json as T-4007 drew the
  other 93 churches and ten convents: a church's size class and tower, or a convent's plain house
  under a gable (tools/build_landmarks.py places and builds them).

NOTED ONLY, and why (so nobody re-reads the lists for them):
- The Chicago Reform and Industrial School and the Catholic Asylum for Boys: Edwards (1871) says
  only 'Situated in Bridgeport'; Andreas vol. 2 has no sketch of either that places it, and vol. 3
  speaks of the Reform School only as a fund and a commission. No site read; not drawn.
- St. Stanislaus Kostka (Polish Catholic, Rev. Jos. Juszkiewicz): Edwards prints no address and
  neither Andreas vol. 2 nor vol. 3 places the 1871 church. Not drawn.
- Bethlehem Norwegian Lutheran Church, 'Sangamon, nw. cor. Philip' (Edwards): Phillips Street
  ('fr. Halsted w. to N. Carpenter, W. D.', Edwards' street guide) is not drawn on the 1870 plan and
  no source here gives its line. Not drawn.
- Swan Mission, at the Rock Island car works: the works lay about 4.5 miles south of the river,
  outside the scene (generators/city_1871_emit.py BOUNDS).
- Belden Avenue Mission: Edwards gives the street (Halsted east to the lake) and no place on it.
- Prairie Avenue Seminary and the Academy of the Christian Brothers: Edwards' numbers are torn in
  the OCR ('H->1 Prairie av.', '(Kt East Van Burt-n'); no place read.
- The Academy of the Holy Name (295-297 Huron): the Sisters of Charity's academy (Andreas vol. 2,
  p. 117: 'Sisters of Charity (see Academy of the Holy Name)'); their house opposite the cathedral
  already stands (sisters_of_charity_convent_1871).
- Dearborn Seminary's old building at 81-83 Wabash: the seminary left it for Wabash and
  Twenty-second Street in September 1871 (its inset in Edwards); what the old building held after
  is not read, and the downtown street wall stands there.
- Rooms, not buildings (no room sign-and-card layer exists for the 1871 town yet; see README):
  the Old Ladies' Home (Kimball block), the Brainard, Charity and Hahnemann dispensaries, Bryant &
  Stratton's, Dyhrenfurth's, the Conservatory of Music, the College of Pharmacy, Bennett College
  and the Law Department.
"""
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / "civic-houses-1871-3955"))
from place import at_corner, corner, on_ns, on_ew, PLAN, B  # noqa: E402

ED = "edwards_chicago_directory_1871"
AN = "andreas_1885_v2"
AN3 = "andreas_1886_v3"

ED_COL = "City and County Record, 'Academies and Seminaries' and 'Colleges and Seminaries' (Internet Archive OCR djvu.txt lines 5596-5662)"
ED_ASY = "City and County Record, benevolent societies: 'HOME FOR THE FRIENDLESS - No 911 Wabash av.' (djvu.txt line 6733)"
ED_CONV = "City and County Record, 'Catholic Convents' (djvu.txt lines 4817-4853)"
ED_CH = "City and County Record, the churches (djvu.txt lines 3804-4870)"
ED_INSET = ("the Dearborn Seminary's advertising inset (djvu.txt lines 1955-1985): 'After a very successful experience "
            "of fifteen years, in the building erected for its special use, at 81 & 83 Wabash Ave., it has become "
            "necessary ... to remove the Seminary ... the elegant and capacious residence of C. Follansbee, Esq., Cor. "
            "Wabash Ave. and Twenty-second Street, standing in the midst of ample grounds ... the next year of the "
            "school will open on September 18, 1871'")
AN_FR = "vol. 2, pp. 671-672, 'Chicago Home for the Friendless'"
AN_CTS = "vol. 2, p. 438, 'Chicago Theological Seminary'"
AN_BTS = "vol. 2, pp. 438-439, 'The Chicago Baptist Theological Seminary'"
AN_PRIV = "vol. 2, pp. 115-117, the private schools 1858-71"

NUMBERING = json.load(open(ROOT / "data/context/1871/street_numbering.json"))
_NUM = {nm: s for s in NUMBERING["streets"] for nm in s["names"]}


def num_point(street, number):
    """The point on `street`'s line where its old (pre-1909) `number` falls, by the scene's own
    model of the old numbering (data/context/1871/street_numbering.json): piecewise-linear over the
    anchors the directory prints, carried on past them at the street's own spacing."""
    s = _NUM[street]
    A, r = s["anchors"], s["rate"]
    if not A:
        x = number / r
    elif number <= A[0][1]:
        x = A[0][0] - (A[0][1] - number) / r
    elif number >= A[-1][1]:
        x = A[-1][0] + (number - A[-1][1]) / r
    else:
        for (x0, n0), (x1, n1) in zip(A, A[1:]):
            if n0 <= number <= n1:
                x = x0 + (number - n0) * (x1 - x0) / (n1 - n0)
                break
    t = s["origin_t"] + (x if s["dir"] == 1 else -x)
    return s["c"][0] + s["u"][0] * t, s["c"][1] + s["u"][1] * t


def S(**k):
    return k


# ================================================================== structures
STRUCTURES = [
    S(id="home_for_the_friendless_1871", kind=("asylum", {"w": 30.0, "d": 16.0, "storeys": 3, "mansard": False}),
      function="asylum", function_word="home for women and children", division="s",
      name="Chicago Home for the Friendless, Wabash Avenue",
      built=(1859, "attested"), fate="survived",
      who=["Chicago Home for the Friendless: 'a temporary home for worthy women and children, and to provide them homes in the country' (Edwards); "
           "77 inmates at the beginning of 1871, 1,008 women and 574 children admitted that year (Andreas)"],
      address="No. 911 Wabash Avenue",
      where="East side of Wabash Avenue, at old No. 911, south of Twenty-second Street.",
      spot=lambda w, d: on_ns(*num_point("Wabash Avenue", 911), "e", d),
      pos_note=("'HOME FOR THE FRIENDLESS - No 911 Wabash av.' (Edwards 1871). Set where No. 911 falls on Wabash Avenue's "
                "east side (the odd side, as the directory's numbers run) by the scene's own model of the old numbering "
                "(data/context/1871/street_numbering.json): the model's last anchor on the avenue is No. 579 near "
                "Fourteenth Street, so No. 911 is carried on past it at the avenue's own spacing, and its place along "
                "the block is reconstructed."),
      size_note="the house of 1859, its addition north of 1865 and its rebuilding and enlarging of 1869 (Andreas) taken together as one brick home of three storeys",
      sources=[ED, AN], loc=[ED_ASY, AN_FR + ": a lot on Wabash Avenue given by Jonathan Burr in 1858, 'within a little more than a year, a commodious building was ready'; in 1865 'a lot north of the Home' and $1,000 'toward the cost of erecting an addition'; 'In 1869, the old building was found to be too small, and so it was thoroughly reconstructed and enlarged'"]),

    S(id="chicago_theological_seminary_1871", kind=("cts", {}), function="school", function_word="theological seminary",
      division="w",
      name="Chicago Theological Seminary, Ashland and Warren Avenues",
      built=(1865, "attested"), fate="survived",
      who=["Chicago Theological Seminary (Congregational): Keyes Hall of 1865, 'studies, rooms for general use, and dormitories for thirty-eight students', "
           "and the north wing of Carpenter Hall, 'ready for use' in 1869, with 'a chapel, lecture-room and twenty suites of rooms for students' (Andreas)"],
      address="Warren Avenue, corner of Ashland Avenue",
      where="North-west corner of Ashland and Warren Avenues, facing Union Park.",
      spot=lambda w, d: at_corner("Ashland", "Warren", "w", "nw", w, d, "e"),
      pos_note=("'CHICAGO THEOLOGICAL SEMINARY - Warren av. cor. Ashland av.' (Edwards 1871); Andreas: in April 1862 Philo Carpenter gave "
                "the Seminary 'the ground on the northwest corner of Ashland and Warren avenues, also fronting on Union Park'. Set on "
                "the corner's building lines, its front to Ashland Avenue and the park. Which hall stands where on the lot is reconstructed."),
      size_note="two halls (Andreas): Keyes Hall, sized for dormitories for 38 students, and Carpenter Hall's north wing with its chapel, lecture-room and twenty suites",
      sources=[ED, AN], loc=[ED_COL, AN_CTS]),

    S(id="baptist_theological_seminary_1871", kind=("school", {"storeys": 4, "w": 24.0, "d": 16.0, "roof": "mansard"}),
      function="school", function_word="theological seminary", division="s",
      name="Baptist Theological Seminary, Rhodes Avenue",
      built=(1869, "attested"), fate="survived",
      who=["The Baptist Theological Seminary of the Baptist Theological Union (Rev. G. W. Northrup, president): forty-six students in 1870 (Andreas)"],
      address="Rhodes Avenue between University Place and College Place",
      where="Rhodes Avenue by the University, across the street west of its grounds.",
      spot=lambda w, d: _beside_university(w, d),
      pos_note=("'BAPTIST THEOLOGICAL SEMINARY - Rhodes av. bet. University av. and College av.' (Edwards 1871); Edwards' street guide: "
                "'UNIVERSITY PL. fr. Cottage Grove av. w. to Rhodes' and 'RHODES AV. fr. 32d s. to Douglas pl.' The 1870 plan draws "
                "neither Rhodes Avenue nor University Place, so the seminary is set across the lane west of the University's "
                "grounds (university_grounds_1871), between Thirty-fourth and Thirty-fifth Streets, on the west side of the "
                "street the scene's reconstructed lattice draws along the grounds' west edge, where Rhodes Avenue ran, its front "
                "east to the street and the University; place reconstructed in place."),
      size_note="the 'seminary-building' dedicated on 1 July 1869, its buildings costing $30,000 (Andreas); four storeys of brick reconstructed",
      sources=[ED, AN], loc=[ED_COL, AN_BTS + ": 'On July 1, 1869, two students were graduated, and the seminary-building was dedicated on the same day'"]),

    S(id="dearborn_seminary_1871", kind=("residence", {}), function="school", function_word="ladies' seminary in a residence",
      division="s",
      name="Dearborn Seminary, Wabash Avenue and Twenty-second Street",
      built=(1871, "attested"), fate="survived",
      who=["Dearborn Seminary for ladies (Z. Grover, principal), moved in September 1871 from the building erected for it at 81 and 83 "
           "Wabash Avenue into C. Follansbee's residence (its inset in Edwards)"],
      address="Wabash Avenue, corner of Twenty-second Street (Edwards' list prints No. ?65, its first figure lost in the OCR)",
      where="South-east corner of Wabash Avenue and Twenty-second Street, in its grounds.",
      spot=lambda w, d: _set_back(at_corner("Wabash", "Twenty-second", "s", "se", w, d, "w"), 6.0),
      pos_note=("'DEARBORN SEMINARY FOR LADIES - ?65 Wabash av.' (Edwards' list, the first figure lost in the OCR) and its inset: "
                "'the elegant and capacious residence of C. Follansbee, Esq., Cor. Wabash Ave. and Twenty-second Street, standing "
                "in the midst of ample grounds'. The scene's model of the old numbering puts No. 865 at Twenty-second Street on "
                "the avenue's east (odd) side, so the south-east corner is taken (inferred); the house stands 6 m back in its "
                "grounds, which is reconstructed."),
      size_note="a large residence in ample grounds (the inset); two storeys and an attic under a cupola, reconstructed",
      sources=[ED, AN], loc=[ED_COL, ED_INSET, AN_PRIV + ": 'Dearborn Seminary, Z. Grover, principal, Nos. 79 and 81 Wabash Avenue, 1860-1871'"]),

    S(id="st_agatha_academy_1871", kind=("asylum", {"w": 20.0, "d": 14.0, "storeys": 3, "mansard": True}),
      function="school", function_word="convent academy", division="s",
      name="Academy of St. Agatha (Sisters of Mercy), Michigan Avenue",
      built=(1859, "inferred"), fate="survived",
      who=["Academy of St. Agatha, kept by the Sisters of Mercy (Andreas)"],
      address="Michigan Avenue between Twenty-fifth and Twenty-sixth Streets",
      where="East side of Michigan Avenue between Twenty-fifth and Twenty-sixth Streets.",
      spot=lambda w, d: on_ns(1187.0, _mid(corner("Michigan", "Twenty-fifth", "s"), corner("Michigan", "Twenty-sixth", "s"))[1], "e", d),
      pos_note=("'ACADEMY OF S. AGATHA - Michigan av. bet. 25th and 26th' (Edwards 1871). Andreas lists 'St Agatha's (Sisters of "
                "Mercy), Calumet Avenue, corner Rio Grande Street, 1859', its earlier house. Set in the middle of the block "
                "face, on the east side of the avenue's widest drawn line here (the 1870 plan draws the avenue twice between "
                "Twenty-fourth and Twenty-sixth Streets); the side and the place along the block are reconstructed."),
      sources=[ED, AN], loc=[ED_COL, AN_PRIV]),

    S(id="chicago_academy_1871", kind=("asylum", {"w": 14.0, "d": 14.0, "storeys": 2, "mansard": False}),
      function="school", function_word="private academy", division="s",
      name="Chicago Academy, Eighteenth Street",
      built=(1871, "reconstructed"), fate="survived",
      who=["The Chicago Academy, a private school (Edwards)"],
      address="No. 11 Eighteenth Street",
      where="Eighteenth Street at old No. 11, west of Michigan Avenue.",
      spot=lambda w, d: on_ew(*num_point("Eighteenth Street", 11), "n", d),
      pos_note=("'CHICAGO ACADEMY - 11 18th' (Edwards 1871). Set where No. 11 falls on Eighteenth Street by the scene's own model of "
                "the old numbering (street_numbering.json, numbered at its division's pooled rate, reconstructed); the side is "
                "reconstructed."),
      sources=[ED], loc=[ED_COL]),
]


def _mid(a, b):
    return (a[0] + b[0]) / 2, (a[1] + b[1]) / 2


def _set_back(spot, metres):
    e, n, f = spot
    if f == "w":
        return e + metres, n, f
    if f == "e":
        return e - metres, n, f
    if f == "n":
        return e, n - metres, f
    return e, n + metres, f


def _beside_university(w, d):
    """West of university_grounds_1871 (its west edge, local E ~2121.6 at N -6134..-6016), across the
    lattice street the scene draws there: the seminary's front looks east to it and the University."""
    g = json.load(open(ROOT / "data/structures/university_grounds_1871.json"))["phases"][0]["position"]
    ge = g["utm_e"] - 447072.7
    gn = g["utm_n"] - 4637395.8
    # the scene draws a street of its reconstructed lattice along the grounds' west edge (local E
    # ~2115), where Rhodes Avenue ran west of the University: the seminary fronts it from the west
    return on_ns(ge - 6.0, gn + 30.0, "w", d)


# ================================================================== research landmarks (T-4007's kinds)
CONVENT_FORM = {"parts": [["box", 0, 0, 0, 12, 10, 20, "brick"], ["gable", 0, 0, 10, 12, 4, 20, "slate"],
                          ["box", 0, -8, 14, 1.2, 2.2, 1.2, "brick"]]}
CONVENT_NOTE = ("Drawn as a plain house of three storeys under a gable, the form T-4007 gave the period's convent "
                "houses; nothing of this one's form is sourced.")


def _archer_point(number, side_m):
    """A point `side_m` off Archer Road's line (positive: north-west side) where old No. `number`
    falls by the scene's numbering model, and the bearing of a front looking back at the road."""
    s = _NUM["Archer Road"]
    e, n = num_point("Archer Road", number)
    u = s["u"]
    nx, ny = -u[1], u[0]          # the north-west normal
    br = math.degrees(math.atan2(nx, ny)) % 360.0
    return [round(e + nx * side_m, 2), round(n + ny * side_m, 2)], round(br, 2)


def _bonfield_point(frac, side_m):
    s = _NUM["Bonfield Street"]
    t = s["t"][0] + frac * (s["t"][1] - s["t"][0])
    e, n = s["c"][0] + s["u"][0] * t, s["c"][1] + s["u"][1] * t
    u = s["u"]
    nx, ny = u[1], -u[0]          # the east normal
    br = math.degrees(math.atan2(nx, ny)) % 360.0
    return [round(e + nx * side_m, 2), round(n + ny * side_m, 2)], round(br, 2)


def landmarks():
    bridget_at, bridget_br = _archer_point(698, 8.0 + 1.0 + 17.0)
    simpson_at, simpson_br = _bonfield_point(0.45, 6.5 + 1.0 + 13.0)
    LIB = "L-1871-institutions-4193"
    ed = lambda loc: {"id": ED, "locator": loc}
    return [
        {"id": "house_of_the_good_shepherd_1871", "name": "House of the Good Shepherd", "kind": "massing", "years": ["1871"],
         "at": {"division": "n", "ns": "Sedgwick", "ew": "Division", "corner": "ne", "bearing": 90.0, "along_n_m": 26.0},
         "where": "E. side Sedgwick, near Division",
         "form": CONVENT_FORM,
         "sources": [ed("the directory's list of Catholic convents (front matter; Internet Archive OCR text line 4835): 'HOUSE OF THE GOOD SHEPHERD - E. side Sedgwick, near Division'"),
                     {"id": AN3, "locator": "vol. 3, 'The House of the Good Shepherd': the Sisters came in 1858; 'In 1869, a brick edifice was erected. The great fire of 1871 left their home in ruins'"}],
         "grade": "documented", "position_grade": "inferred", "form_grade": "reconstructed",
         "form_note": CONVENT_NOTE,
         "note": ("East side of Sedgwick Street a little north of Division Street (Edwards); 26 m north of the corner is this project's "
                  "choice. Andreas (vol. 3) puts the order's 1869 brick edifice on its 'original site, at the corner of North Market "
                  "and Hill streets', which the directory lists as the Sisters' convent (sisters_of_the_good_shepherd_convent_1871, "
                  "already drawn); the house on Sedgwick is the directory's second listing."),
         "ticket": "T-4193", "liberty": LIB, "kind_words": "A convent", "burned_1871": True},
        {"id": "redemptorist_fathers_convent_1871", "name": "Convent of the Redemptorist Fathers (St. Michael's)", "kind": "massing",
         "years": ["1871"],
         "at": {"local": [-150.4, 2905.0], "basis": "on Church Street's west side behind st_michaels_church_1871, the church the Redemptorists served",
                "beside": "st_michaels_church_1871", "bearing": 0.0},
         "where": "No. 190 Church",
         "form": CONVENT_FORM,
         "sources": [ed("the directory's list of Catholic convents (front matter; Internet Archive OCR text line 4846): 'CONVENT OF THE REDEMPTORIST FATHERS - No. 190 Church'"),
                     {"id": AN, "locator": "vol. 2, p. 391: 'The Redemptorist Fathers arrived in 1860, and organized the German Congregation of St. Michael's'"}],
         "grade": "documented", "position_grade": "inferred", "form_grade": "reconstructed",
         "form_note": CONVENT_NOTE,
         "note": ("No. 190 Church Street (Edwards): the scene's numbering model for Church Street is its division's pooled rate and "
                  "does not reach this far north, so the house is set on Church Street's west side behind St. Michael's, the "
                  "Redemptorists' church (Andreas), at the church's own latitude; this project's choice."),
         "ticket": "T-4193", "liberty": LIB, "kind_words": "A convent", "burned_1871": True},
        {"id": "st_bridgets_bridgeport_1871", "name": "St. Bridget's Church (Catholic), Bridgeport", "kind": "church", "years": ["1871"],
         "at": {"local": bridget_at, "bearing": bridget_br,
                "basis": "on Archer Road's north-west side where its school's number, No. 698, falls by the scene's old-numbering model"},
         "where": "Archer av. cor. Church place, Bridgeport",
         "form": {"size": "medium", "mat": "brick"},
         "sources": [ed("the directory's list of Roman Catholic churches (front matter; Internet Archive OCR text line 4763): 'ST. BRIDGET'S - Archer av. cor. Church place, Bridgeport. Rev. John H. Grogan'"),
                     ed("'Schools Independent of the Board of Education' (djvu.txt line 5494): 'ST. BRIDGET'S CATHOLIC SCHOOL - 698 Archer'")],
         "grade": "documented", "position_grade": "reconstructed", "form_grade": "reconstructed",
         "form_note": "Drawn in the medium class, of brick: the class and material are this project's reading of a Bridgeport parish of 1871, not a description of the building.",
         "note": ("Church Place ('fr. Fuller to Archer av.', Edwards' street guide) is not drawn on the 1870 plan; the church is set on "
                  "Archer Road where its school's number falls by the scene's numbering model (Archer Road numbered at its "
                  "division's pooled rate, reconstructed), on the road's north-west side, this project's choice."),
         "ticket": "T-4193", "liberty": LIB},
        {"id": "all_saints_episcopal_1871", "name": "All Saints Church (Episcopal)", "kind": "church", "years": ["1871"],
         "at": {"division": "w", "ns": "Carpenter", "ew": "Fourth", "corner": "nw"},
         "where": "Cor. of Carpenter and Fourth",
         "form": {"size": "small", "mat": "frame_white", "roof_mat": "roof_dark", "front": "e"},
         "sources": [ed("the directory's list of Episcopal churches (front matter; Internet Archive OCR text line 4197): 'ALL SAINTS - Cor. of Carpenter and Fourth, Rev. James Greene, rector'"),
                     {"id": AN, "locator": "vol. 2, p. 413: All Saints 'organized only shortly prior to 1871'"}],
         "grade": "documented", "position_grade": "documented", "form_grade": "reconstructed",
         "form_note": "Drawn in the small class, of frame: a parish organized shortly before 1871 (Andreas); the class and material are this project's reading.",
         "note": "The directory names the corner, not which of its four; the north-west is this project's choice.",
         "ticket": "T-4193", "liberty": LIB},
        {"id": "shields_mission_1871", "name": "Shields' Mission (Baptist)", "kind": "church", "years": ["1871"],
         "at": {"division": "s", "ns": "Wentworth", "ew": "Twenty-sixth", "corner": "sw"},
         "where": "26th and Wentworth av.",
         "form": {"size": "small", "mat": "frame_white", "roof_mat": "roof_dark", "front": "e", "tower": "belfry", "tower_h": 10, "spire_h": 3, "tower_s": 2.6},
         "sources": [ed("the directory's list of Baptist churches and missions (front matter; Internet Archive OCR text line 3937): 'SHIELDS' MISSION - Sustained by the First Baptist Church, 26th and Wentworth av.'")],
         "grade": "documented", "position_grade": "documented", "form_grade": "reconstructed",
         "form_note": "A mission chapel drawn small, of frame, with a low belfry: this project's reading of a mission a congregation sustained, not a description.",
         "note": "The directory names the crossing, not which of its four corners; the south-west is this project's choice.",
         "ticket": "T-4193", "liberty": LIB},
        {"id": "simpson_chapel_1871", "name": "Simpson Chapel (Methodist)", "kind": "church", "years": ["1871"],
         "at": {"local": simpson_at, "bearing": simpson_br,
                "basis": "on Bonfield Street's east side, the street the source names; its place along the street reconstructed"},
         "where": "Bonfield, near C. & A. R. R. crossing",
         "form": {"size": "small", "mat": "frame_white", "roof_mat": "roof_dark", "tower": "belfry", "tower_h": 10, "spire_h": 3, "tower_s": 2.6},
         "sources": [ed("the directory's list of Methodist churches (front matter; Internet Archive OCR text line 4404): 'SIMPSON CHAPEL - Bonfield, near C. & A. R. R. crossing'"),
                     ed("the street guide (djvu.txt line 7686): 'BONFIELD, fr. Archer av. n. to Hickory, S. D.'")],
         "grade": "documented", "position_grade": "reconstructed", "form_grade": "reconstructed",
         "form_note": "A chapel drawn small, of frame, with a low belfry: this project's reading, not a description.",
         "note": ("Bonfield Street ran from Archer Avenue north to Hickory Street (Edwards' street guide), two short blocks; the "
                  "railroad crossing it names is not drawn on the 1870 plan, so the chapel is set on the street's east side a "
                  "little under halfway north from Archer, this project's choice."),
         "ticket": "T-4193", "liberty": LIB},
    ]
