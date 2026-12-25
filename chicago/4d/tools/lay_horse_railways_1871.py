#!/usr/bin/env python3
"""Lay the 1871 city's horse railways: the street tracks and the lines the cars run (T-3806).

    python3 tools/lay_horse_railways_1871.py           # write data/transport/horse_railways_1871.json
    python3 tools/lay_horse_railways_1871.py --check   # the committed file is what this writes

The owner, 2026-11-27 (T-3806): "1871 horse railways: tracks and running horse cars on the State,
Madison, Randolph and North Side lines".

WHAT THE SOURCES SAY (read for this ticket; each section below carries its own citation):

  * Edwards' 1871 directory, "City Railway and Omnibus Routes" (printed p. 53): the Chicago
    [City] horse railway's cars "leave cor. of State and Randolph, via State to 22d, every minute,
    and to Cottage Grove av. and Douglas place every four minutes ... Archer road every eight
    minutes"; the North Chicago Railway's "leave foot of North Water for city limits every twelve
    minutes; for Sedgwick every twelve minutes; for Clybourn av. and Larrabee every twelve
    minutes; for Chicago av. every fifteen minutes", and "leave city limits for Lake every twelve
    minutes"; the West Division Railway's "leave cor. of State and Randolph, along Randolph to
    Robey, every five minutes, and to western limits every five minutes ... westward along
    Madison, every five minutes ... for Blue Island av. every six minutes ... for Milwaukee av.
    every ten minutes ... for Clinton and Jefferson to C. B. & Q. R. R. depot, every twelve
    minutes ... for Clinton south to Van Buren, Van Buren westward to Wood, every fifteen minutes".
  * Andreas, History of Chicago vol. 2 (1885), "City Railways" pp. 119-121: State Street first
    laid "a single track, with turnouts at street crossings" (1859) to Twelfth, then the city
    limits; the Archer road branch from State (1864); the Madison and Randolph lines (1859), sold
    to the West Division company in 1863 "on Randolph and Madison streets, extending to Union
    Park"; Blue Island Avenue "to Twelfth Street by December 22, 1863", Milwaukee (1864), Clinton
    and Jefferson (1864); the North Chicago company's Clark Street line "from North Water Street",
    "laid double to Division Street; beyond that, a single track to Fullerton Avenue", the
    Clybourn Avenue and Chicago Avenue lines (1859), Larrabee from Chicago Avenue (1864); the first
    car from Eaton, Gilbert & Co. of Troy. It quotes the same 1871 timetable.
  * Andreas vol. 3 (1886), "Local Transportation" p. 164: the Wells Street line, "Randolph to
    North Clark", was built in 1875, after the fire, so no Wells Street track is laid here.
  * Colbert and Chamberlin, Chicago and the Great Conflagration (1871), p. 99: the Chicago City
    Railway "laid down rails on State from Lake Street south to the city limits, on Madison west
    ... and on Randolph Street nearly to the city limits", the North Chicago company "on north
    Clark Street from the river to the city limits; also on Larrabee Street and Clybourne Avenue".
  * Sheahan and Upton, The Great Conflagration (1871), p. 54: "The various horse railways had
    their common starting point on State street".

WHAT IS INFERRED OR RECONSTRUCTED. The streets each line runs are attested (above); where a line
starts and turns back downtown, and which sections were double, are stated only for Clark Street,
so: State Street double from Lake to Twenty-second is INFERRED (a car a minute each way cannot run
on one track with turnouts); Randolph and Madison double, every terminal stub and crossover, the
turnouts on the single lines, the gauge (4 ft 8 1/2 in) and the strap rail's look are
RECONSTRUCTED (docs/LIBERTIES.md L-1871-horse-railways-3806). The North Chicago cars cross the
Clark Street bridge to Lake Street on Edwards' "for Lake" (INFERRED). Where the context city's plan
does not carry a street a line ran on (the Little Fort road, Robey and Wood), the track stops where the plan's street does, and the file says so.

THE SINGLE LINES' CARS (T-3844). The owner, 2026-11-28, of T-3806's leftovers: "Go ahead and fix those
then". Each single-track section Edwards gives a service for runs its own cars, at his headway, as a shuttle
on the plan's length of the line: out on the track and back on the same one, the horses walked round at a
stub at each end, the end at the line's junction drawn back far enough to clear the junction. Two cars on
one single track pass only at a turnout, so the turnouts are laid where the timetable makes them meet (one
every half headway's run: Andreas' "single track, with turnouts at street crossings"); each car keeps to its
own right through a turnout. The Cottage Grove and Douglas place cars run on Twenty-second Street, as far as
the plan carries it. Through-running to State and Randolph, and the run on Cottage Grove Avenue and on
Sedgwick Street north of Division (neither of which the plan draws on its own line), are not drawn
(`not_laid`, docs/LIBERTIES.md L-1871-horse-railways-3844). T-3868 lays both, on Mitchell's 1870 reading.

WHAT IT READS. data/context/1871.json: the streets' centrelines by name (the plan the city is
drawn on) and the bridge decks' axes. Writes the track centrelines (`rails`) the renderer draws as
strap rail flush with the paving (renderers/web/js/horse-railway-1871.js) and, for the four
double-track lines the cars run, each line's closed run (`loop`: out on the right-hand track, a
crossover and turn back at the far stub, back on the other track) and its timetable.
"""
from __future__ import annotations

import argparse
import heapq
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "data" / "context" / "1871.json"
OUT = ROOT / "data" / "transport" / "horse_railways_1871.json"
LIBERTY = "L-1871-horse-railways-3806"
LIBERTY_3844 = "L-1871-horse-railways-3844"
TICKET = "T-3806"

GAUGE_M = 1.435          # 4 ft 8 1/2 in, reconstructed
TRACK_HALF_M = 1.32      # double track: each track's centre this far either side of the crown
CORNER_R_M = 12.0        # a horse railway's street-corner curve, reconstructed
CROSSOVER_M = 14.0       # the diagonal of a terminal crossover
STUB_M = 12.0            # where a terminal crossover leaves the stub track (the car stands short of it)
STOP_BACK_M = 7.0        # a car turns back this far inside the end of its track (its horses stand beyond)
TURNOUT_EVERY_M = 420.0  # a passing turnout on a single line with no cars of its own, about every fourth block
TURNOUT_LEN_M = 46.0
# T-3844: a single line with cars passes them at turnouts laid where its timetable makes them meet
MEET_TURNOUT_LEN_M = 60.0  # 12 m out to the side, 36 m side by side, 12 m back
MEET_SPLAY_M = 12.0
JUNCTION_BACK_M = 18.0     # a shuttle turns back this far short of the junction it starts from
ACCEL_S = 4.0              # renderers/web/js/horse-railway-1871.js ACCEL_S: the timetable is the renderer's
# T-3868: a following car waits at a double line's stub crossover (stub_room)
HORSE_NOSE_M = 1.4         # a leader's nose ahead of its middle (the renderer's car envelope)
HOLD_CLEAR_M = 1.5         # kept between a waiting car's leaders and the crossover
LIBERTY_3868 = "L-1871-horse-railways-3868"
# T-4168: the plan breaks North Clark Street along the old City Cemetery's front, and the join
# across the break ran the single track straight over the graves. The cemetery's parcels on the
# plan stop "east of the actual North Clark alignment" (plan.json city_cemetery_remnants), so the
# street's line past the cemetery is its west front, moved out by CEMETERY_FRONT_M
PLAN = ROOT / "data" / "context" / "1871" / "plan.json"
CEMETERY_PARCEL = "city_cemetery_remnants"
CEMETERY_FRONT_M = 4.5     # the track's centre this far west of the parcel's front (graves 3 m inside it)
LIBERTY_4168 = "L-1871-north-clark-cemetery-front-4168"

EDWARDS = {"id": "edwards_chicago_directory_1871", "locator": "City Railway and Omnibus Routes, printed p. 53"}
ANDREAS2 = {"id": "andreas_1885_v2", "locator": "City Railways, pp. 119-121"}
ANDREAS3 = {"id": "andreas_1886_v3", "locator": "Local Transportation, p. 164"}
COLBERT = {"id": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 99"}
SHEAHAN = {"id": "sheahan_upton_1871_great_conflagration", "locator": "p. 54"}
MITCHELL = {"id": "mitchell_1870_chicago_map", "locator": "the railway's dotted line on Sedgwick Street, Division Street to North Avenue (raster x 1200, y 694-895), and on Twenty-second Street and Cottage Grove Avenue to Thirty-first Street (x 1510-1682, y 2271-2663); read for T-3868"}
MITCHELL_1870 = {"id": "mitchell_1870_chicago_map", "locator": "Milwaukee Avenue beginning at Kinzie Street, and the railway's dotted line on Canal Street from Lake Street to Kinzie (raster x 1077-1167, y 1293-1384); read for T-4117"}

COMPANIES = {
    "ccr": {"name": "Chicago City Railway", "short": "CHICAGO CITY RAILWAY", "map_colour": "#e6bb52",
            "livery": {"body": "#c9a54a", "panel": "#7a2a1c", "trim": "#2a1a12", "letter": "#e8d8a0"}},
    "wdr": {"name": "Chicago West Division Railway", "short": "WEST DIVISION RAILWAY", "map_colour": "#7fd08c",
            "livery": {"body": "#d8c79a", "panel": "#2f4a33", "trim": "#1c241c", "letter": "#e9dcae"}},
    "ncr": {"name": "North Chicago City Railway", "short": "NORTH CHICAGO CITY RAILWAY", "map_colour": "#ec7f93",
            "livery": {"body": "#cfb98a", "panel": "#5a2430", "trim": "#241418", "letter": "#ecdcb2"}},
}
MAP_COLOUR_BASIS = ("`map_colour`: the colour the maps draw each company's lines in, taken from its cars' paint "
                     "(lightened to read on the map), and a pale blue for the omnibus runs; a map's key, not a claim.")
LIVERY_BASIS = ("No source read for this ticket gives the companies' colours. Each company's car is painted in "
                "the manner of the period's Troy-built closed cars (a light body, a darker dash and lower panel, "
                "the company's name on the letter board), one colour per company so the three lines read apart: "
                "reconstructed (L-1871-horse-railways-3806).")

# Each line: legs of (street names, from, to). `from`/`to` name a cross street, or 'end:<w|e|n|s>' for
# the plan street's end that way. Double lines carry cars (`service`).
LINES = [
    {"id": "state_street", "operator": "ccr", "track": "double", "track_grade": "inferred",
     "name": "State Street line, Lake Street to Twenty-second Street",
     "legs": [(["State Street"], "Lake Street", "Twenty-second Street")],
     "route_grade": "attested", "sources": [COLBERT, EDWARDS, ANDREAS2, SHEAHAN],
     "note": "Colbert and Chamberlin: rails 'on State from Lake Street south to the city limits'; Edwards: cars from State and Randolph 'via State to 22d, every minute'. Double track is inferred from the one-minute headway (Andreas: single with turnouts as first laid in 1859).",
     "service": {"headway_s": 60, "board": "STATE ST. — 22D ST.", "terminal_a": "Lake Street", "terminal_b": "Twenty-second Street",
                 "basis": "Edwards' 1871 timetable: a car a minute from State and Randolph to Twenty-second; the cars that ran on to Cottage Grove Avenue and the Archer road share it here. They turn back at the Lake Street end of the track (Colbert's rails 'from Lake Street') and at Twenty-second."}},
    {"id": "state_street_south", "operator": "ccr", "track": "single", "track_grade": "reconstructed",
     "name": "State Street south of Twenty-second, to the city limits",
     "legs": [(["State Street"], "Twenty-second Street", "Thirty-first Street")],
     "route_grade": "attested", "sources": [ANDREAS2, COLBERT],
     "note": "Andreas: cars to the city limits by June 1859. Single track with turnouts is reconstructed.",
     "service": {"headway_s": 240, "board": "STATE ST. — SOUTHERN LIMITS", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'leave southern limits every four minutes for 22d'. Drawn here between Twenty-second Street and Thirty-first Street, where the 1870 map's State Street ends (T-3844); the street drawn on south of it since T-4117 is reconstructed and carries no track."}},
    {"id": "twenty_second_street", "operator": "ccr", "track": "single", "track_grade": "reconstructed",
     "name": "Twenty-second Street and Cottage Grove Avenue, State Street to Thirty-first Street",
     "legs": [(["Twenty-second Street"], "State Street", "Cottage Grove Avenue"),
              (["Cottage Grove Avenue"], "Twenty-second Street", "Thirty-first Street")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS, MITCHELL],
     "note": "Andreas: the track 'extended, on Twenty-second Street and Cottage Grove Avenue' in 1859; Edwards: cars to Cottage Grove av. and Douglas place every four minutes. Mitchell's 1870 map draws the railway east on Twenty-second and down Cottage Grove Avenue to Thirty-first Street, where the plan ends (T-3868).",
     "service": {"headway_s": 240, "board": "COTTAGE GROVE AV.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars from State and Randolph 'to Cottage Grove av. and Douglas place every four minutes'. The plan ends at Thirty-first Street, short of Douglas place, so these cars are drawn from State Street along Twenty-second and Cottage Grove Avenue to Thirty-first (T-3868)."}},
    {"id": "archer_road", "operator": "ccr", "track": "single", "track_grade": "reconstructed",
     "name": "Archer road line, State Street to Bridgeport",
     "legs": [(["Archer Road"], "State Street", "end:w")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS],
     "note": "Andreas: 'a branch track was laid upon the Archer road from State Street' in 1864, completed to Bridgeport; Edwards: Archer road cars every eight minutes.",
     "service": {"headway_s": 480, "board": "ARCHER ROAD", "single": True,
                 "basis": "Edwards' 1871 timetable: 'Archer road every eight minutes'. Drawn between State Street and the plan's end of the road (T-3844)."}},
    {"id": "randolph_street", "operator": "wdr", "track": "double", "track_grade": "reconstructed",
     "name": "Randolph Street line, State Street to the western limits",
     "legs": [(["Randolph Street"], "State Street", "end:w"), (["bridge:randolph_street_bridge"], "end:e", "end:w"),
              (["West Randolph Street"], "end:e", "end:w")],
     "route_grade": "attested", "sources": [EDWARDS, ANDREAS2, COLBERT],
     "note": "Edwards: cars from State and Randolph 'along Randolph to Robey, every five minutes, and to western limits every five minutes'. The plan does not name Robey Street; the track runs to the plan's end of West Randolph. Double track is reconstructed.",
     "service": {"headway_s": 150, "board": "RANDOLPH ST.", "terminal_a": "State Street", "terminal_b": "the western limits",
                 "basis": "Edwards' 1871 timetable: two services every five minutes, so a car about every two and a half minutes. They turn back at a stub in Randolph Street at State (reconstructed)."}},
    {"id": "madison_street", "operator": "wdr", "track": "double", "track_grade": "reconstructed",
     "name": "Madison Street line, State Street to the western limits",
     "legs": [(["Madison Street"], "State Street", "end:w"), (["bridge:madison_street_bridge"], "end:e", "end:w"),
              (["West Madison Street"], "end:e", "end:w")],
     "route_grade": "attested", "sources": [EDWARDS, ANDREAS2, COLBERT],
     "note": "Edwards: cars 'westward along Madison, every five minutes'; Colbert and Chamberlin: rails 'on Madison west'. How the Madison cars reached State and Randolph is not stated: here they turn back at State Street (reconstructed). Double track is reconstructed.",
     "service": {"headway_s": 300, "board": "MADISON ST.", "terminal_a": "State Street", "terminal_b": "the western limits",
                 "basis": "Edwards' 1871 timetable: every five minutes. They turn back at a stub in Madison Street at State (reconstructed)."}},
    {"id": "blue_island_avenue", "operator": "wdr", "track": "single", "track_grade": "reconstructed",
     "name": "Blue Island Avenue line, to Twelfth Street",
     "legs": [(["Blue Island Avenue"], "end:n", "West Twelfth Street")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS],
     "note": "Andreas: cars 'running to Twelfth Street by December 22, 1863'; Edwards: cars for Blue Island av. every six minutes. How they reached it from Madison or Randolph is not stated and is not drawn.",
     "service": {"headway_s": 360, "board": "BLUE ISLAND AV.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Blue Island av. every six minutes'. Drawn on the avenue's track as laid (T-3844)."}},
    {"id": "milwaukee_avenue", "operator": "wdr", "track": "single", "track_grade": "reconstructed",
     "name": "Milwaukee Avenue line",
     "legs": [(["North Canal Street"], "West Lake Street", "West Kinzie Street"),
              (["West Kinzie Street"], "North Canal Street", "Milwaukee Avenue"),
              (["Milwaukee Avenue"], "West Kinzie Street", "end:n")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS, MITCHELL_1870],
     "note": "Andreas: the Milwaukee line opened June 1864; Edwards: cars every ten minutes. Its extent in 1871 is not stated; the track runs the plan's length of the avenue (reconstructed). Mitchell's 1870 map starts the avenue at Kinzie Street and draws the horse railway up Canal Street to it, so the cars come up Canal from Lake and turn along Kinzie (T-4117; before, the track cut straight across the blocks south of Kinzie).",
     "service": {"headway_s": 600, "board": "MILWAUKEE AV.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Milwaukee av. every ten minutes'. Drawn on the avenue's track as laid (T-3844)."}},
    {"id": "jefferson_street", "operator": "wdr", "track": "single", "track_grade": "reconstructed",
     "name": "Jefferson Street line, Randolph to Van Buren",
     "legs": [(["North Jefferson Street", "South Jefferson Street"], "West Randolph Street", "West Van Buren Street")],
     "route_grade": "attested", "sources": [EDWARDS, ANDREAS2],
     "note": "Edwards: cars 'for Clinton and Jefferson to C. B. & Q. R. R. depot' every twelve minutes; Andreas: the Clinton and Jefferson lines opened October 1864. The extent is reconstructed.",
     "service": {"headway_s": 720, "board": "JEFFERSON ST. — C. B. & Q. DEPOT", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Clinton and Jefferson to C. B. & Q. R. R. depot, every twelve minutes'. Drawn on Jefferson Street's track as laid (T-3844)."}},
    {"id": "clinton_van_buren", "operator": "wdr", "track": "single", "track_grade": "reconstructed",
     "name": "Clinton Street line, Randolph to Van Buren, and Van Buren Street west to Wood",
     "legs": [(["North Clinton Street", "South Clinton Street"], "West Randolph Street", "West Van Buren Street"),
              (["West Van Buren Street"], "South Clinton Street", "e:-2790")],
     "route_grade": "attested", "sources": [EDWARDS, ANDREAS2],
     "note": "Edwards: cars 'for Clinton south to Van Buren, Van Buren westward to Wood, every fifteen minutes' and 'for Clinton and Jefferson to C. B. & Q. R. R. depot'. Where Clinton's track began is not stated: from Randolph here (reconstructed). The plan does not name Wood Street; the track stops at 1800 west, where Wood Street runs (reconstructed). One line since T-3844, which runs its cars round the corner.",
     "service": {"headway_s": 900, "board": "CLINTON & VAN BUREN", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Clinton south to Van Buren, Van Buren westward to Wood, every fifteen minutes'. Drawn from Randolph Street round the corner to Wood (T-3844)."}},
    {"id": "clark_street", "operator": "ncr", "track": "double", "track_grade": "attested",
     "name": "Clark Street line, Lake Street to Division Street",
     "legs": [(["Clark Street"], "Lake Street", "end:n"), (["bridge:clark_street_bridge"], "end:s", "end:n"),
              (["North Clark Street"], "end:s", "Division Street")],
     "route_grade": "attested", "sources": [ANDREAS2, COLBERT, EDWARDS],
     "note": "Andreas: the North Chicago company's Clark Street line from North Water Street, 'laid double to Division Street'; Colbert and Chamberlin: 'on north Clark Street from the river'. Edwards' cars 'leave city limits for Lake': the run across the Clark Street bridge to Lake Street is inferred from that.",
     "service": {"headway_s": 180, "board": "N. CLARK ST.", "terminal_a": "Lake Street", "terminal_b": "Division Street",
                 "basis": "Edwards' 1871 timetable: cars every twelve minutes to the city limits, to Sedgwick and to Clybourn and Larrabee, and every fifteen to Chicago avenue, all up Clark Street: about one every three minutes. Run here between Lake Street and the end of the double track at Division; beyond it the single line runs its own cars (T-3844)."}},
    {"id": "north_clark_street_single", "operator": "ncr", "track": "single", "track_grade": "attested",
     "name": "North Clark Street, Division Street to Fullerton Avenue",
     "legs": [(["North Clark Street"], "Division Street", "Fullerton Avenue")],
     "route_grade": "attested", "sources": [ANDREAS2, COLBERT],
     "note": "Andreas: 'beyond that, a single track to Fullerton Avenue'. The turnouts are reconstructed.",
     "service": {"headway_s": 720, "board": "N. CLARK ST. — CITY LIMITS", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for city limits every twelve minutes'. Drawn on the single track from Division Street to Fullerton Avenue; the cars ran through from the river (T-3844)."}},
    {"id": "division_clybourn", "operator": "ncr", "track": "single", "track_grade": "reconstructed",
     "name": "Division Street and Clybourn Avenue line",
     "legs": [(["Division Street"], "North Clark Street", "Clybourn Avenue"), (["Clybourn Avenue"], "Division Street", "end:n")],
     "route_grade": "attested", "sources": [ANDREAS2, COLBERT, EDWARDS],
     "note": "Andreas: 'From Clark Street west, on Division, to Clybourn Avenue, and thence on Clybourn Avenue to city limits', completed 1859.",
     "service": {"headway_s": 720, "board": "CLYBOURN AV.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Clybourn av. and Larrabee every twelve minutes'. Drawn on Division Street and Clybourn Avenue from Clark Street (T-3844)."}},
    {"id": "chicago_avenue", "operator": "ncr", "track": "single", "track_grade": "reconstructed",
     "name": "Chicago Avenue line, Clark Street to the North Branch",
     "legs": [(["Chicago Avenue"], "North Clark Street", "end:w")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS],
     "note": "Andreas: 'West on Chicago Avenue ... to the North Branch', completed 1859; Edwards: cars for Chicago av. every fifteen minutes. Authorized from Rush Street; built from Clark here (reconstructed).",
     "service": {"headway_s": 900, "board": "CHICAGO AV.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Chicago av. every fifteen minutes'. Drawn from Clark Street west (T-3844)."}},
    {"id": "larrabee_street", "operator": "ncr", "track": "single", "track_grade": "reconstructed",
     "name": "Larrabee Street line, north from Chicago Avenue",
     "legs": [(["Larrabee Street"], "Chicago Avenue", "Center Street")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS, COLBERT],
     "note": "Andreas: 'a single, or double, track on Larrabee Street, from Chicago Avenue to Little Fort road' (1864); Edwards: cars from 'corner Larrabee and Center'. The track runs to Center Street (T-3896 carries the plan's Larrabee Street north of Division).",
     "service": {"headway_s": 720, "board": "LARRABEE ST.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars leave 'corner Larrabee and Center ... every twelve minutes'. Drawn from Chicago Avenue to Center Street (T-3844, T-3896)."}},
    {"id": "sedgwick_street", "operator": "ncr", "track": "single", "track_grade": "reconstructed",
     "name": "Sedgwick Street line, Division Street to North Avenue",
     "legs": [(["Sedgwick Street"], "Division Street", "North Avenue")],
     "route_grade": "attested", "sources": [ANDREAS2, EDWARDS, MITCHELL],
     "note": "Andreas: the line authorized 'west [on Division] to Sedgwick and north on Sedgwick to Green Bay road', built in 1861; Edwards: cars 'for Sedgwick' leave 'cor. N. av. and Sedgwick'. Mitchell's 1870 map draws the railway up Sedgwick Street from Division Street to North Avenue (T-3868). The cars' run on Division Street from Clark is the Clybourn line's track.",
     "service": {"headway_s": 720, "board": "SEDGWICK ST.", "single": True,
                 "basis": "Edwards' 1871 timetable: cars 'for Sedgwick every twelve minutes', leaving 'cor. N. av. and Sedgwick'. Drawn on Sedgwick Street between Division Street and North Avenue, turning back short of Division (T-3868)."}},
]
NOT_LAID = [
    {"line": "Wells Street", "why": "Andreas vol. 3 p. 164: 'two and one-fifth miles of double track on Wells Street from Randolph to North Clark, by November, 1875' was built after the fire.", "sources": [ANDREAS3]},
    {"line": "Clark Street south of Lake", "why": "Andreas pp. 120: the company deferred Clark Street for ten years from 1860, the Michigan Southern holding it below Harrison; no line is in the 1871 timetable.", "sources": [ANDREAS2]},
    {"line": "Graceland", "why": "Edwards' North Chicago cars leave the foot of North Water 'for Graceland every hour' and 'leave Graceland for Lake every hour': on up North Clark Street beyond the city limits to Graceland cemetery, in Lake View. The plan the city is drawn on ends at Fullerton Avenue, the city limits, so the run north of it is not laid (T-3898). Andreas p. 747: on the Monday of the fire 'the street cars, which had been run up there for safety' stood at Graceland.", "sources": [EDWARDS, {"id": "andreas_1885_v2", "locator": "The Burning of Chicago, p. 747"}]},
    {"line": "Through cars on the single lines", "why": "Edwards' cars for the single lines leave State and Randolph (or the foot of North Water), so they ran through over the double lines. Each single line's cars are drawn as a shuttle on that line alone, turning back short of its junction (T-3844): a through car would need the junctions' curves, which no source read describes.", "sources": [EDWARDS]},
]
FIRE = {
    "service_hours": [5.5, 24.0],
    "service_hours_basis": "No source read gives the 1871 hours of service; the cars run from half past five in the morning to midnight (reconstructed).",
    "fire_stop": "1871-10-08T22:00",
    "fire_basis": ("On the night of the fire no car runs from ten o'clock Sunday night, and none on the Monday. Andreas vol. 2 p. 706, of "
                   "the Saturday night's fire on the West Side: in Clinton Street near Adams 'were half a dozen isolated street-cars, utterly "
                   "unable to get back to their stables' for the crowd; p. 747: on the Monday 'the street cars, which had been run up there "
                   "for safety' stood at Graceland; p. 753 and Colbert and Chamberlin p. 389: after the fire the rails of Clark Street were "
                   "'warped and twisted ... forced up ... two feet above the ground'. The hour the service stopped on Sunday night is reconstructed."),
    "fire_sources": [{"id": "andreas_1885_v2", "locator": "The Burning of Chicago, pp. 706, 747, 753"},
                     {"id": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 389"}],
}
HORSE_PATH = {
    "width_m": 1.95, "tone": [0.68, 0.64, 0.58], "grade": "reconstructed",
    "basis": ("Between and beside each track's rails the horses' path, worn and darkened by their hoofs and droppings: a "
              "band a little wider than the gauge, drawn as a darkening of whatever paving lies under it so that the track "
              "reads down the street at a distance. Andreas vol. 2 p. 121 has the North Chicago company's first track laid "
              "with 'an additional thickness of plank being placed in the horse-path'; the band's width and tone are "
              "reconstructed (L-1871-horse-railways-3844)."),
    "sources": [{"id": "andreas_1885_v2", "locator": "City Railways, p. 121"}],
}
# T-4168: where a track lies off the drawn streets (North Clark past the cemetery, a join round a
# park) it has a roadbed of its own: a band of packed earth under it, drawn over the ground
ROADBED = {
    "width_m": 7.0, "tone": [0.70, 0.56, 0.40], "grade": "reconstructed", "liberty": LIBERTY_4168,
    "basis": ("A horse railway is laid in a street; where the plan the city is drawn on has no street under a track "
              "(it breaks North Clark Street along the old City Cemetery's front) the track gets a roadway of packed "
              "earth about the width of a country road, so it never runs over grass or graves. Its width and tone are "
              "reconstructed (L-1871-north-clark-cemetery-front-4168)."),
}
FIRE_WARP = {
    "after_catch_min": 20, "lift_max_m": 0.6, "grade": "attested",
    "shape_grade": "reconstructed",
    "basis": ("After the fire had passed a street its rails were thrown up and bent. Andreas vol. 2 p. 753 (a witness on Clark "
              "Street): 'the iron rails were warped and twisted by the heat in a most extraordinary manner, being forced up, by "
              "longitudinal expansion, to the height of two feet above the ground, and the formerly straight rails bent into "
              "every manner of curve'; Colbert and Chamberlin p. 389: 'rails of street railways, warped so as to stand like huge "
              "pot-bails all along the street'; Sheahan and Upton p. 100: 'It twisted many of the rails of the street railroads "
              "into perfect U's, which stood inverted on the pavement.' Each rail of a burnt street is drawn so, twenty minutes "
              "after the fire's clock has the street catching (data/fire/1871.json): bowed up in arches up to two feet high, "
              "bent from side to side and turned on its edge. The fact is attested; each arch's place, height and span, and the "
              "twenty minutes, are reconstructed (L-1871-horse-railways-3844)."),
    "sources": [{"id": "andreas_1885_v2", "locator": "The Burning of Chicago, p. 753"},
                {"id": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 389"},
                {"id": "sheahan_upton_1871_great_conflagration", "locator": "p. 100"}],
}
# T-3868: who stands on the platforms. No source read names or dresses an 1871 car's crew; each car's driver
# wears a working man's dress of the 1871 town (shirt, vest and soft felt hat, or a cap) and its conductor a
# tradesman's (dark sack coat, waistcoat, round felt hat), taken from the town's own carded dress
# (assets/humans/web/hm08_variation_persons_1871.json `dress_of`), one per car by its number. T-4023 re-drew
# the town from the directory's households, so seven of these now name a neighbour's dress.
# T-4113 redrew downtown to the 1868-9 Sanborn sheets and the households moved again, so six more
# name the nearest neighbour whose dress is still cut for the same body. T-4117 re-drew the streets and
# the directory's households moved once more, so three conductors take the next card on their street.
# T-4169 drew five more streets, three parks and the lumber docks, and the households moved again, so one
# driver and two conductors take the next card on their street that is still cut for the same body.
# T-4167 laid the town's houses again (Pine Street, buildings off the walks), so two drivers and two
# conductors take the nearest card on their street still cut for the same body.
# T-4183 drew the town to the traced 1868-9 Sanborn sheets and the households moved again, so one driver
# takes the nearest card on his street still cut for the same body.
# T-4194 cleared the Haymarket and the Catholic Cemetery of houses, and the households moved again, so one
# driver and one conductor take the nearest card on their street still cut for the same body.
# T-4422 fitted more blocks to the sheets and the households moved again, so one driver and three conductors
# take the nearest card on their street still cut for the same body.
# The 1871 leftovers (rounds 2-4, 2026-12-20) re-laid lots and households again, so one driver and two
# conductors take the nearest card on their street still cut for the same body.
CREW = {
    "driver": {"asset_id": "mahoney_patrick_1835",
               "dress_of": ["hh_1871_dekoven_059_1", "hh_1871_canal_street_020_1", "hh_1871_city_13_001_1",
                            "hh_1871_north_clark_011_1", "hh_1871_state_madison_033_1", "hh_1871_west_madison_006_1",
                            "hh_1871_city_11_006_1", "hh_1871_south_clark_012_1", "hh_1871_kilgubbin_001_1",
                            "hh_1871_water_works_015_1"]},
    "conductor": {"asset_id": "glessner_john_j_1904",
                  "dress_of": ["hh_1871_city_05_004_1", "hh_1871_archer_road_015_1", "hh_1871_south_wabash_041_1",
                               "hh_1871_union_park_009_1", "hh_1871_union_park_003_1", "hh_1871_state_madison_107_1",
                               "hh_1871_west_madison_049_1", "hh_1871_north_clark_083_1", "hh_1871_west_madison_089_1",
                               "hh_1871_north_clark_002_1"]},
    "grade": "reconstructed", "liberty": LIBERTY_3868,
    "basis": ("No source read names, describes or uniforms the companies' drivers and conductors in 1871. Each car's driver, "
              "standing at the front dash with the reins, wears the dress of one of the 1871 town's working men (a shirt, "
              "vest and soft felt hat), and its conductor, on the back platform, the dress of one of its tradesmen (a dark "
              "sack coat, waistcoat and round felt hat); both are anonymous (reconstructed)."),
}

CAR = {
    "body_m": 4.88, "platform_m": 1.0, "width_m": 2.13, "floor_m": 0.82, "eaves_m": 2.95, "roof_m": 3.35,
    "wheel_d_m": 0.76, "wheelbase_m": 1.9, "windows": 7, "speed_m_s": 2.35, "dwell_s": 45,
    "horses": 2, "horse_ahead_m": 5.1, "horse_half_spacing_m": 0.36,
    "basis": ("A closed four-wheel horse car of the 1860s of the Troy builders' pattern (Andreas: the first car came from Eaton, Gilbert & Co. "
              "of Troy): a body about sixteen feet long with open platforms and dashboards at both ends, a clerestory roof with a row of deck "
              "lights, seven windows a side, the company's name on the letter board, on two axles. Its dimensions, the pair of horses, the "
              "driver standing on the front platform and the conductor on the back one, and its pace of about five miles an hour are "
              "reconstructed (L-1871-horse-railways-3806)."),
}


# ---- T-3898: the rest of the transit network ------------------------------------------------
# The owner, 2026-11-29: "if you know where all the horse car lines are and what they were called and
# colors etc of the carriages and stops etc then fill all those out, the entire transit network".
# Edwards' page names, besides the car lines above, where each company's cars leave from (DEPARTURES,
# drawn on the maps) and one more line: "OMNIBUS LINE—Parmelee's line of omnibusses run from all the
# principal hotels to the railroad depots on the departure of each train, and from the depots to the
# hotels on the arrival of each train."
LIBERTY_3898 = "L-1871-omnibus-runs-3898"
ENCYCLOPEDIA = {"id": "encyclopedia_chicago_street_railways", "locator": "Street Railways"}
PARMELEE_STABLE = {"id": "andreas_1885_v2", "locator": "The Burning of Chicago, p. 719: J. W. Parmelee at the company's stable"}

# Where Edwards' cars leave from: [street, cross street] (or [street, 'end:s']), his words, the services.
DEPARTURES = [
    {"id": "state_and_randolph", "at": ["State Street", "Randolph Street"], "name": "State and Randolph",
     "words": "Cars leave cor. of State and Randolph, via State to 22d, every minute ... Cars leave cor. of State and Randolph, along Randolph to Robey, every five minutes",
     "operators": ["ccr", "wdr"]},
    {"id": "twenty_second", "at": ["State Street", "Twenty-second Street"], "name": "State and Twenty-second",
     "words": "Leave 22d every minute ... for cor. State and Randolph.", "operators": ["ccr"]},
    {"id": "southern_limits", "at": ["State Street", "Thirty-first Street"], "name": "State Street at the southern limits",
     "words": "Leave southern limits every four minutes for 22d.", "operators": ["ccr"]},
    {"id": "foot_of_north_water", "at": ["bridge:clark_street_bridge", "end:n"], "name": "the foot of North Water",
     "position_note": "North Water Street ran along the river's north bank; the plan does not draw it at Clark Street, so the point is set where Clark Street comes off the bridge on the north bank (inferred).",
     "words": "Cars leave foot of North Water for city limits every twelve minutes; for Sedgwick every twelve minutes; for Clybourn av. and Larrabee every twelve minutes; for Chicago av. every fifteen minutes; for Graceland every hour.",
     "operators": ["ncr"]},
    {"id": "north_city_limits", "at": ["North Clark Street", "Fullerton Avenue"], "name": "North Clark at the city limits",
     "words": "Cars leave city limits for Lake every twelve minutes", "operators": ["ncr"]},
    {"id": "larrabee_and_center", "at": ["Larrabee Street", "Center Street"], "name": "Larrabee and Center",
     "words": "leave corner Larrabee and Center for same, every twelve minutes", "operators": ["ncr"]},
    {"id": "north_avenue_and_sedgwick", "at": ["Sedgwick Street", "North Avenue"], "name": "North Avenue and Sedgwick",
     "words": "leave cor. N. av. and Sedgwick for same, every twelve minutes", "operators": ["ncr"]},
]
DEPARTURES_BASIS = ("Edwards' 1871 timetable names where each company's cars leave from; each is drawn at the crossing "
                    "of the streets it names on the plan the city is drawn on. No source read gives any other stopping "
                    "place: the cars took up and set down along the line, so no other stop is drawn.")

PARMELEE = {"name": "Parmelee's Omnibus Line", "short": "PARMELEE'S OMNIBUS LINE", "map_colour": "#9ad2f4",
            "livery": {"body": "#2e3d33", "panel": "#7b2c22", "trim": "#18150f", "letter": "#e3c77e"}}
PARMELEE_LIVERY_BASIS = ("No source read gives the omnibuses' colours or lettering. They are painted as the period's "
                         "hotel omnibuses were in the trade engravings, a dark body with a red lower panel, gold "
                         "lettering and the line's name on the letter board, a different colour from every horse car "
                         "so they read apart: reconstructed (L-1871-omnibus-runs-3898).")
OMNIBUS = {
    "body_m": 4.0, "width_m": 1.9, "floor_m": 0.78, "eaves_m": 2.3, "roof_m": 2.42, "box_m": 2.66,
    "wheel_d_m": [0.92, 1.3], "wheelbase_m": 2.55, "track_m": 2.04, "windows": 5,
    "speed_m_s": 2.6, "dwell_s": 100, "horses": 2, "horse_ahead_m": 4.75, "horse_half_spacing_m": 0.36,
    # lane_m: clear of a double track's cars (track centres 1.32 m off the crown, cars 2.13 m wide)
    "lane_m": 4.2, "corner_r_m": 12.0,
    "basis": ("A closed omnibus of the 1860s: a long box body entered by a door and step at the back, a bench along "
              "each side inside under five windows, the driver on a box seat at the front of the roof with his feet "
              "on the footboard, a rail round the roof for baggage, larger wheels behind than before, drawn by a "
              "pair. The Encyclopedia of Chicago: 'Omnibuses, large carriages seating up to 30 people, first "
              "appeared in Chicago in 1852 to haul travelers between the new railroad stations and hotels.' Its "
              "dimensions, the pair, its pace (a trot, about six miles an hour) and its stand at each end are "
              "reconstructed (L-1871-omnibus-runs-3898)."),
    "sources": [ENCYCLOPEDIA, EDWARDS],
}
# Each run: a closed round of streets (legs as the car lines' legs; ("pts", [...]) for a way through a
# depot's yard), driven on the right, round which the omnibus goes from its hotel to its depot and back.
# Its stand at each end is the nearest point of the round to the building, with the building at its right.
OMNIBUS_RUNS = [
    {"id": "omnibus_tremont_central", "hotel": "tremont_house_1871", "depot": "great_central_depot_1871",
     # T-4166: the passenger house's west front, where the omnibus sets down (it stands in the yard
     # west of the shed, data/structures/great_central_depot_passenger_house_1871.json)
     "depot_door": [1236.0, -92.5],
     "board": "TREMONT HOUSE — CENTRAL DEPOT", "cars": 2,
     "name": "The Tremont House to the Great Central Depot",
     "legs": [(["Lake Street"], "Clark Street", "end:e"),
              # the depot yard (data/landmarks/1871.json ic_depot_yard_ways_1871), as the omnibus drives it: in by the
              # Lake Street gate, north along the passenger house's west front (T-4166: the house stands between the
              # gate and the hacks' stand, so the omnibus sets down at its door rather than at the shed's side),
              # round its north end and out through the Water Street gate. Start the bend north of the opening so
              # the rounded driving line clears both gateposts before heading south down the back lane.
              ("lane", [[1140.0, -117.9], [1176.0, -117.9], [1205.0, -112.0], [1220.0, -80.0], [1233.0, -45.0],
                        [1238.0, -25.0], [1216.0, 6.0], [1186.0, 9.6],
                        [1173.6, -1.4], [1173.6, -103.0], [1163.0, -111.1], [1140.0, -111.1]]),
              (["Lake Street"], "end:e", "Dearborn Street"),
              (["Dearborn Street"], "Lake Street", "Randolph Street"),
              (["Randolph Street"], "Dearborn Street", "Clark Street"),
              (["Clark Street"], "Randolph Street", "Lake Street")],
     "way": ("East along Lake Street from the Tremont House, through the Lake Street gate to the passenger "
             "house's door, out through the Water Street gate and down the back lane, and west along Lake Street, round by Dearborn, "
             "Randolph and Clark to the hotel's door again.")},
    {"id": "omnibus_sherman_wells", "hotel": "sherman_house_1871", "depot": "northwestern_wells_depot_1871",
     # the head house at the depot ground's north-east corner on Wells Street (the depot is a
     # structure since T-3944, data/structures/cnw_wells_street_depot_1871.json, not a landmark)
     "depot_door": [306.0, 228.0],
     "board": "SHERMAN HOUSE — N. W. DEPOT", "cars": 2,
     "name": "The Sherman House to the North-Western's Wells Street depot",
     # Westbound on Randolph, the outer lane grazes the Sherman House and crosses the
     # open LaSalle tunnel approach. Keep the hotel stop on Clark and turn at Washington.
     "legs": [(["Clark Street"], "Lake Street", "Washington Street"),
              (["Washington Street"], "Clark Street", "Fifth Avenue"),
              (["Fifth Avenue"], "Washington Street", "end:n"),
              (["bridge:wells_street_bridge"], "end:s", "end:n"),
              (["North Wells Street"], "end:s", "Michigan Street"),
              (["Michigan Street"], "North Wells Street", "North Kingsbury Street"),
              (["North Kingsbury Street"], "Michigan Street", "Kinzie Street"),
              (["Kinzie Street"], "North Kingsbury Street", "North Wells Street"),
              # Use North Water above the covered tunnel. Kinzie crosses its open north ramp.
              (["North Wells Street"], "Kinzie Street", "North Water Street"),
              (["North Water Street"], "North Wells Street", "North Clark Street"),
              (["North Clark Street"], "North Water Street", "end:s"),
              (["bridge:clark_street_bridge"], "end:n", "end:s"),
              (["Clark Street"], "end:n", "Lake Street")],
     "way": ("South on Clark Street from the Sherman House, west on Washington, north on Fifth Avenue over the Wells "
             "Street bridge, round by Michigan and Kingsbury Streets into Kinzie Street past the depot, back by North Water Street and "
             "over the Clark Street bridge.")},
    {"id": "omnibus_palmer_rock_island", "hotel": "palmer_house_1871", "depot": "michigan_southern_depot_1871",
     # the head house's door under the central tower on Jackson Street, at the head of LaSalle Street (the
     # depot is a structure since T-3996, data/structures/michigan_southern_rock_island_depot_1871.json)
     "depot_door": [469.6, -967.5],
     "board": "PALMER HOUSE — ROCK ISLAND DEPOT", "cars": 2,
     "name": "The Palmer House to the Michigan Southern and Rock Island depot",
     # the stand is on the round's right: the hotel's door is on State Street southbound, the depot's on
     # Jackson Street eastbound
     "legs": [(["State Street"], "Adams Street", "Van Buren Street"),
              (["Van Buren Street"], "State Street", "Fifth Avenue"),
              (["Fifth Avenue"], "Van Buren Street", "Jackson Street"),
              (["Jackson Street"], "Fifth Avenue", "Clark Street"),
              (["Clark Street"], "Jackson Street", "Adams Street"),
              (["Adams Street"], "Clark Street", "State Street")],
     "way": ("South on State Street from the Palmer House, west on Van Buren past the depot's train shed, north on "
             "Fifth Avenue, east on Jackson Street past the depot's front at the head of LaSalle Street, and back by "
             "Clark and Adams Streets.")},
    {"id": "omnibus_briggs_union", "hotel": "briggs_house_1871", "depot": "union_depot_west_side_1871",
     "board": "BRIGGS HOUSE — UNION DEPOT", "cars": 2,
     "name": "The Briggs House to the Union Depot",
     "legs": [(["Fifth Avenue"], "Madison Street", "Lake Street"),
              (["Lake Street"], "Fifth Avenue", "end:w"),
              (["bridge:lake_street_bridge"], "end:e", "end:w"),
              (["West Lake Street"], "end:e", "North Clinton Street"),
              (["North Clinton Street", "South Clinton Street"], "West Lake Street", "West Monroe Street"),
              (["West Monroe Street"], "South Clinton Street", "South Canal Street"),
              (["South Canal Street"], "West Monroe Street", "end:n"),
              (["West Madison Street"], "South Canal Street", "end:e"),
              (["bridge:madison_street_bridge"], "end:w", "end:e"),
              (["Madison Street"], "end:w", "Fifth Avenue")],
     "way": ("North on Fifth Avenue from the Briggs House, west over the Lake Street bridge, south on Clinton "
             "Street, east on Monroe and north up Canal Street past the depot, and back over the Madison Street "
             "bridge.")},
]
OMNIBUS_BASIS = ("Edwards' 1871 directory: 'Parmelee's line of omnibusses run from all the principal hotels to the "
                 "railroad depots on the departure of each train, and from the depots to the hotels on the arrival "
                 "of each train.' Four runs are drawn, each between one of the principal hotels the city builds and "
                 "a depot, two omnibuses on each: which hotel goes to which depot, the streets between, the stands "
                 "at the doors and the times are reconstructed, since no train times or routes were read "
                 "(L-1871-omnibus-runs-3898). Their stable stood at Jackson and Franklin Streets (Andreas p. 719).")


# ---- T-4141: the hacks and the private carriages ----------------------------------------------
# The owner's walkthrough, 2026-12-11: downtown on the Sunday afternoon is "nearly empty of people, horses
# and carriages". The Sherman House stereograph (Carbutt No. 52, LOC 1s12371) shows a rank of closed hacks
# standing for hire in Clark Street by the Court House square (drawn standing, data/transport/parked/
# placements.json hack_stand_clark_court_house_*). Here hacks ply round the blocks about it, and private
# carriages go out on the Sunday drive by Michigan Avenue: closed carriages, each its driver on the box over
# a pair. The rounds, their numbers and stands, the form and paint and the pace are reconstructed
# (L-1871-hacks-4141).
LIBERTY_4141 = "L-1871-hacks-4141"
HACK_SOURCE = {"id": "loc_stereo_1s12371_sherman_house", "locator": "the rank of hacks on Clark Street by the Court House square's fence"}
HACK_PROPRIETORS = {
    "hack": {"name": "a hackman", "short": "HACK", "map_colour": "#c9b27a",
             "livery": {"body": "#1d1c1a", "panel": "#3a2a24", "trim": "#121110", "letter": "#c9b27a"}},
    "carriage": {"name": "a private carriage", "short": "CARRIAGE", "map_colour": "#b7a1c9",
                 "livery": {"body": "#1e2430", "panel": "#4a2630", "trim": "#121315", "letter": "#b7a1c9"}},
}
HACKS = {
    "kind": "closed_carriage",
    # a coupe or clarence: a closed body on four wheels (smaller before), a door and drop light in each
    # side between quarter lights, a coach box over a boot before it, the driver on the box, a pair
    "body_m": 1.85, "body_z_m": -0.42, "width_m": 1.4, "floor_m": 0.62, "eaves_m": 1.78, "roof_m": 1.9,
    "box_m": 1.62, "box_z_m": 0.74, "dash_z_m": 1.42, "length_m": 3.3,
    "wheel_d_m": [0.86, 1.18], "wheelbase_m": 2.15, "track_m": 1.5, "windows": 3,
    "speed_m_s": 2.4, "dwell_s": 40, "horses": 2, "horse_ahead_m": 3.95, "horse_half_spacing_m": 0.36,
    "lane_m": 4.2, "corner_r_m": 11.0,
    "basis": ("A closed carriage of the 1860s, as the hacks stood for hire and the families of the city drove out: a coupe or "
              "clarence body on four wheels, smaller before, a door with a drop light in each side between quarter lights, "
              "the coach box over a boot before it with the driver on it, drawn by a pair. The Sherman House stereograph "
              "shows closed hacks standing in Clark Street; their form here, the size, the pair, the pace (a jog trot, about "
              "five miles an hour), the paint and where they go are reconstructed (L-1871-hacks-4141)."),
    "sources": [HACK_SOURCE],
}
# Each round: legs as the omnibus runs' (driven on the right), `stands` two points beside it, each the
# nearest point of the round with that point on its right, where a hack sets down or takes up a fare (and a
# carriage calls), and how many work it.
HACK_RUNS = [
    {"id": "hacks_court_house", "operator": "hack", "cars": 6,
     "name": "Hacks round the Court House square, Lake and State Streets",
     "legs": [(["Clark Street"], "Madison Street", "Lake Street"),
              (["Lake Street"], "Clark Street", "State Street"),
              (["State Street"], "Lake Street", "Madison Street"),
              (["Madison Street"], "State Street", "Clark Street")],
     # across Clark Street from the rank, and at the Tremont House's door on Lake Street
     "stands": [[598.0, -300.0], "tremont_house_1871"],
     "way": "North on Clark Street past the hacks' rank, east along Lake Street, south on State Street and back west by Madison."},
    {"id": "hacks_randolph_dearborn", "operator": "hack", "cars": 6,
     "name": "Hacks by Randolph, Dearborn, Monroe and Wabash",
     "legs": [(["Wabash Avenue"], "Monroe Street", "Randolph Street"),
              (["Randolph Street"], "Wabash Avenue", "Dearborn Street"),
              (["Dearborn Street"], "Randolph Street", "Monroe Street"),
              (["Monroe Street"], "Dearborn Street", "Wabash Avenue")],
     "stands": [[760.0, -238.0], [690.0, -470.0]],
     "way": "North on Wabash Avenue, west along Randolph Street, south on Dearborn Street and back east by Monroe."},
    {"id": "carriages_michigan_avenue", "operator": "carriage", "cars": 6,
     "name": "Private carriages out on the Sunday drive by Michigan Avenue",
     "legs": [(["Washington Street"], "LaSalle Street", "Michigan Avenue"),
              (["Michigan Avenue"], "Washington Street", "Adams Street"),
              (["Adams Street"], "Michigan Avenue", "LaSalle Street"),
              (["LaSalle Street"], "Adams Street", "Washington Street")],
     "stands": [[1104.0, -600.0], [640.0, -412.0]],
     "way": "East along Washington Street, south down Michigan Avenue by the lake, west along Adams Street and north up LaSalle."},
]
# T-4531: the depot's carriage way, between the Great Central's passenger house and its train shed
# (great_central_depot_passenger_house_1871's east front): a Parmelee omnibus and three hacks standing
# for the trains, in the house's own frame (x east from its west wall, y north from its south end; its
# east wall at x 14, the shed's west wall at x 30). Each stands with its pair heads north on the house
# side, the lane between it and the shed left open, and clear of the three doors in the east front
# (bays 4, 11 and 17 of 22: y 18.3, 46.0 and 69.7, each 2.6 m wide). `y` is the body's centre.
DEPOT_STAND_HOUSE = "great_central_depot_passenger_house_1871"
DEPOT_STANDS = [
    {"id": "stand_central_depot_omnibus", "vehicle": "omnibus", "operator": "parmelee", "x": 17.25, "y": 24.0,
     "name": "A Parmelee omnibus waiting at the Great Central Depot",
     "board": "PARMELEE'S LINE \u2014 ALL HOTELS"},
    {"id": "stand_central_depot_hack_1", "vehicle": "hack", "operator": "hack", "x": 17.0, "y": 35.0,
     "name": "A hack waiting at the Great Central Depot", "board": "A hack waiting at the Great Central Depot"},
    {"id": "stand_central_depot_hack_2", "vehicle": "hack", "operator": "hack", "x": 17.0, "y": 50.85,
     "name": "A hack waiting at the Great Central Depot", "board": "A hack waiting at the Great Central Depot"},
    {"id": "stand_central_depot_hack_3", "vehicle": "hack", "operator": "hack", "x": 17.0, "y": 58.85,
     "name": "A hack waiting at the Great Central Depot", "board": "A hack waiting at the Great Central Depot"},
]
DEPOT_STAND_BASIS = ("Hacks and the hotel omnibuses met the trains at a great depot's door (Edwards 1871: Parmelee's "
                     "omnibuses run 'to the railroad depots on the departure of each train, and from the depots to the "
                     "hotels on the arrival of each train'). These four stand in the carriage way along the passenger "
                     "house's east front, the town's own omnibus and hack with their pairs and drivers on the box; "
                     "the stand's place, how many stand there and which way they face are reconstructed "
                     "(L-1871-depot-stands-4531).")
LIBERTY_4531 = "L-1871-depot-stands-4531"
# how far back and on along the bearing a stand's straight runs from the body's centre (the renderer
# walks a vehicle's horses ahead of it along its line; it never moves)
STAND_BACK_M, STAND_ON_M = 10.0, 30.0


def depot_stands():
    side = json.loads((ROOT / "data" / "sidecars" / "1871" / f"{DEPOT_STAND_HOUSE}.json").read_text())
    pl = side["placement"]
    r = math.radians(pl["rotation_deg"])
    ux, uy = (math.cos(r), -math.sin(r)), (math.sin(r), math.cos(r))
    out = []
    for st in DEPOT_STANDS:
        e = pl["local_e"] + ux[0] * st["x"] + uy[0] * st["y"]
        n = pl["local_n"] + ux[1] * st["x"] + uy[1] * st["y"]
        a = (e - uy[0] * STAND_BACK_M, n - uy[1] * STAND_BACK_M)
        b = (e + uy[0] * STAND_ON_M, n + uy[1] * STAND_ON_M)
        L = STAND_BACK_M + STAND_ON_M
        out.append({"id": st["id"], "operator": st["operator"], "vehicle": st["vehicle"], "name": st["name"],
                    "board": st["board"], "standing": True, "at": [r2(e), r2(n)], "bearing_deg": pl["rotation_deg"],
                    "way": "Standing in the depot's carriage way for the trains.", "headway_s": 86400, "cars": 1,
                    "grade": "reconstructed", "liberty": LIBERTY_4531,
                    "basis": DEPOT_STAND_BASIS, "loop": rnd([a, b]), "cusp_m": [0.0, round(L, 2)],
                    "length_m": round(2 * L, 2), "stand_m": STAND_BACK_M,
                    "sources": [EDWARDS, HACK_SOURCE]})
    return out


HACK_BASIS = ("The Sherman House stereograph shows a rank of closed hacks standing for hire in Clark Street by the Court House "
              "square. Hacks ply round the blocks about it, and private carriages are out on the Sunday drive by Michigan "
              "Avenue: the rounds, how many work each, where each stands a while and their times are reconstructed "
              "(L-1871-hacks-4141); no source read gives the city's hacks or carriages by number or by street.")


def r2(v):
    return round(v, 2)


def load_plan():
    ctx = json.loads(CONTEXT.read_text())
    by = {}
    for s in ctx["streets"]:
        if s.get("name"):
            by.setdefault(s["name"], []).append((tuple(s["a"]), tuple(s["b"])))
    for d in ctx["walk_decks"]:
        if d.get("kind") == "bridge" and d.get("axis_endpoints"):
            a, b = d["axis_endpoints"]
            by[f"bridge:{d['id']}"] = [(tuple(a), tuple(b))]
    front = cemetery_front()
    if front and "North Clark Street" in by:
        by["North Clark Street"] += list(zip(front, front[1:]))
    return by


def cemetery_front():
    """T-4168: North Clark Street's line past the old City Cemetery, where the plan draws no street:
    the cemetery parcel's west front (from its south-west corner at North Avenue round to its
    north-west corner), moved CEMETERY_FRONT_M west, its ends carried onto the street's runs"""
    if not PLAN.exists():
        return None
    park = next((q for q in json.loads(PLAN.read_text()).get("parks", []) if q.get("id") == CEMETERY_PARCEL), None)
    if not park:
        return None
    poly = [tuple(q) for q in park["polygon"]]
    if poly[0] == poly[-1]:
        poly = poly[:-1]
    n = len(poly)
    mx = (min(q[0] for q in poly) + max(q[0] for q in poly)) / 2
    west = [q[0] < mx for q in poly]
    first = next(i for i in range(n) if west[i] and not west[i - 1])
    run = []
    for k in range(n):
        if not west[(first + k) % n]:
            break
        run.append(poly[(first + k) % n])
    run.sort(key=lambda q: q[1])     # south to north
    # moved h to the right of a northward run's direction is east, into the parcel: move it left
    moved = offset(run, -CEMETERY_FRONT_M)
    return [(round(q[0], 2), round(q[1], 2)) for q in moved]


def seg_closest(p, a, b):
    de, dn = b[0] - a[0], b[1] - a[1]
    L2 = de * de + dn * dn or 1e-9
    t = max(0.0, min(1.0, ((p[0] - a[0]) * de + (p[1] - a[1]) * dn) / L2))
    q = (a[0] + de * t, a[1] + dn * t)
    return q, math.hypot(p[0] - q[0], p[1] - q[1])


def seg_intersect(a, b, c, d):
    r = (b[0] - a[0], b[1] - a[1]); s = (d[0] - c[0], d[1] - c[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) < 1e-9:
        return None
    t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
    u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
    if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= u <= 1 + 1e-6:
        return (a[0] + r[0] * t, a[1] + r[1] * t)
    return None


def crossing(segs, other, tol=40.0):
    """Where the leg's street meets `other`: a true crossing, else the nearest approach of
    `other`'s points to the leg (a street that ends at it), within tol."""
    for a, b in segs:
        for c, d in other:
            x = seg_intersect(a, b, c, d)
            if x:
                return x
    best = None
    for c, d in other:
        for p in (c, d):
            for a, b in segs:
                q, dist = seg_closest(p, a, b)
                if dist <= tol and (best is None or dist < best[1]):
                    best = (q, dist)
    if best is None:
        raise SystemExit(f"lay_horse_railways_1871: no crossing within {tol} m")
    return best[0]


def chain(segs):
    """The street's segments as a graph (endpoints joined within 1.5 m)."""
    nodes, edges = [], {}

    def node(p):
        for i, q in enumerate(nodes):
            if math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5:
                return i
        nodes.append(p); edges[len(nodes) - 1] = []
        return len(nodes) - 1
    for a, b in segs:
        i, j = node(a), node(b)
        if i != j:
            w = math.hypot(a[0] - b[0], a[1] - b[1])
            edges[i].append((j, w)); edges[j].append((i, w))
    # The plan's runs of one street do not always meet end to end (a junction re-laid, a
    # mapped run beside a platted one): a loose end is joined to the nearest node within 30 m.
    for i in range(len(nodes)):
        if len(edges[i]) > 1:
            continue
        near = set(j for j, _ in edges[i]) | {i}
        best = None
        for j, q in enumerate(nodes):
            if j in near:
                continue
            d = math.hypot(nodes[i][0] - q[0], nodes[i][1] - q[1])
            if d < 30 and (best is None or d < best[0]):
                best = (d, j)
        if best:
            edges[i].append((best[1], best[0])); edges[best[1]].append((i, best[0]))
    # Pieces still apart (a run the plan breaks at a park or a railway) are joined at their
    # nearest pair of nodes, within 600 m.
    while True:
        comp, k = {}, 0
        for i in range(len(nodes)):
            if i in comp:
                continue
            st = [i]
            while st:
                u = st.pop()
                if u in comp:
                    continue
                comp[u] = k
                st += [v for v, _ in edges[u]]
            k += 1
        if k < 2:
            break
        best = None
        for i in range(len(nodes)):
            for j in range(i + 1, len(nodes)):
                if comp[i] != comp[j]:
                    d = math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1])
                    if best is None or d < best[0]:
                        best = (d, i, j)
        if best[0] > 600:
            break
        _, i, j = best
        way = round_parks(nodes[i], nodes[j])
        if way:
            # T-3985: a join that would cross a park laid on its block goes round it by the streets
            # along its edge, as the cars could, never over its grass and pond
            prev = i
            for q in way:
                nodes.append(q); k = len(nodes) - 1; edges[k] = []
                w = math.hypot(q[0] - nodes[prev][0], q[1] - nodes[prev][1])
                edges[prev].append((k, w)); edges[k].append((prev, w)); prev = k
            w = math.hypot(nodes[j][0] - nodes[prev][0], nodes[j][1] - nodes[prev][1])
            edges[prev].append((j, w)); edges[j].append((prev, w))
        else:
            edges[i].append((j, best[0])); edges[j].append((i, best[0]))
    return nodes, edges


PARKS_1871 = ROOT / "data" / "context" / "1871" / "parks_1871.json"
PARK_STREET_M = 16.0   # a park's edge (inside its streets' walks) to the bordering street's centreline


def _inside(p, poly):
    x, y = p
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def _grown(poly, d):
    """a convex polygon moved out by d metres"""
    n = len(poly)
    area = sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(n))
    sgn = -1 if area > 0 else 1
    lines = []
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        nx, ny = sgn * (b[1] - a[1]) / L, -sgn * (b[0] - a[0]) / L
        lines.append(((a[0] + nx * d, a[1] + ny * d), (b[0] + nx * d, b[1] + ny * d)))
    out = []
    for i in range(n):
        (p1, p2), (p3, p4) = lines[i - 1], lines[i]
        den = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0])
        t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / den
        out.append((p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])))
    return out


def round_parks(a, b):
    """the corners of the shorter way round a laid park that a..b would cross, or None"""
    if not PARKS_1871.exists():
        return None
    for park in json.loads(PARKS_1871.read_text())["parks"]:
        poly = [tuple(q) for q in park["polygon"]]
        if not any(_inside((a[0] + (b[0] - a[0]) * k / 50, a[1] + (b[1] - a[1]) * k / 50), poly) for k in range(51)):
            continue
        ring = _grown(poly, PARK_STREET_M)
        n = len(ring)
        ia = min(range(n), key=lambda k: math.hypot(ring[k][0] - a[0], ring[k][1] - a[1]))
        ib = min(range(n), key=lambda k: math.hypot(ring[k][0] - b[0], ring[k][1] - b[1]))
        fwd = [ring[(ia + k) % n] for k in range((ib - ia) % n + 1)]
        back = [ring[(ia - k) % n] for k in range((ia - ib) % n + 1)]
        length = lambda w: sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip([a] + w, w + [b]))
        return min((fwd, back), key=length)
    return None


def path_between(segs, x1, x2):
    nodes, edges = chain(segs)

    def nearest_seg(x):
        best = None
        for a, b in segs:
            q, d = seg_closest(x, a, b)
            if best is None or d < best[0]:
                best = (d, a, b)
        return best[1], best[2]
    a1, b1 = nearest_seg(x1); a2, b2 = nearest_seg(x2)
    idx = lambda p: min(range(len(nodes)), key=lambda i: math.hypot(nodes[i][0] - p[0], nodes[i][1] - p[1]))
    starts = {idx(a1), idx(b1)}; goals = {idx(a2), idx(b2)}
    best = None
    for s in starts:
        dist = {s: 0.0}; prev = {}; pq = [(0.0, s)]
        while pq:
            dd, u = heapq.heappop(pq)
            if dd > dist.get(u, 1e18):
                continue
            for v, w in edges[u]:
                nd = dd + w
                if nd < dist.get(v, 1e18):
                    dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
        for g in goals:
            if g in dist:
                pts = [g]
                while pts[-1] != s:
                    pts.append(prev[pts[-1]])
                pts.reverse()
                cost = dist[g] + math.hypot(nodes[s][0] - x1[0], nodes[s][1] - x1[1]) + math.hypot(nodes[g][0] - x2[0], nodes[g][1] - x2[1])
                if best is None or cost < best[0]:
                    best = (cost, [nodes[i] for i in pts])
    if best is None:
        raise SystemExit("lay_horse_railways_1871: no path along the street")
    pts = best[1]
    out = [x1]
    for p in pts:
        out.append(p)
    out.append(x2)
    # drop a first/last node that lies behind the cut point
    def behind(c, p, q):  # p lies between c and q's far side? keep only if c->p goes the way c->q goes
        return (p[0] - c[0]) * (q[0] - c[0]) + (p[1] - c[1]) * (q[1] - c[1]) < 0 or math.hypot(p[0] - c[0], p[1] - c[1]) < 0.5
    while len(out) > 2 and behind(out[0], out[1], out[2]):
        out.pop(1)
    while len(out) > 2 and behind(out[-1], out[-2], out[-3]):
        out.pop(-2)
    return out


def end_point(segs, way):
    pts = [p for s in segs for p in s]
    key = {"w": lambda p: p[0], "e": lambda p: -p[0], "s": lambda p: p[1], "n": lambda p: -p[1]}[way]
    return min(pts, key=key)


def leg_points(plan, names, frm, to, prev_end):
    segs = [s for nm in names for s in plan.get(nm, [])]
    if not segs:
        raise SystemExit(f"lay_horse_railways_1871: the plan has no {names}")

    def where(spec, first):
        if spec.startswith("end:"):
            p = end_point(segs, spec[4:])
            if first and prev_end is not None:
                # the leg continues the last one: start from its own end nearest the last point
                ends = [p for s in segs for p in s]
                p = min(ends, key=lambda q: math.hypot(q[0] - prev_end[0], q[1] - prev_end[1]))
            return p
        if spec.startswith("e:"):
            e = float(spec[2:])
            hits = [seg_intersect(a, b, (e, -1e5), (e, 1e5)) for a, b in segs]
            hits = [h for h in hits if h]
            if not hits:
                raise SystemExit(f"lay_horse_railways_1871: {names} does not reach e={e}")
            return hits[0]
        other = [s for nm in [spec] for s in plan.get(nm, [])]
        if not other:
            raise SystemExit(f"lay_horse_railways_1871: the plan has no {spec}")
        return crossing(segs, other)
    x1, x2 = where(frm, True), where(to, False)
    return path_between(segs, x1, x2)


def simplify(pts, tol=0.08):
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, p, b = out[-1], pts[i], pts[i + 1]
        q, d = seg_closest(p, a, b)
        if d > tol:
            out.append(p)
    out.append(pts[-1])
    # drop near-duplicates
    res = [out[0]]
    for p in out[1:]:
        if math.hypot(p[0] - res[-1][0], p[1] - res[-1][1]) > 0.3:
            res.append(p)
    if len(res) == 1:
        res.append(out[-1])
    return res


def fillet(pts, R=CORNER_R_M, min_deg=12.0):
    """Round each corner sharper than min_deg with an arc of radius R (cut back to fit)."""
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, p, b = pts[i - 1], pts[i], pts[i + 1]
        d1 = (p[0] - a[0], p[1] - a[1]); d2 = (b[0] - p[0], b[1] - p[1])
        L1, L2 = math.hypot(*d1), math.hypot(*d2)
        u1 = (d1[0] / L1, d1[1] / L1); u2 = (d2[0] / L2, d2[1] / L2)
        turn = math.atan2(u1[0] * u2[1] - u1[1] * u2[0], u1[0] * u2[0] + u1[1] * u2[1])
        if abs(math.degrees(turn)) < min_deg:
            out.append(p); continue
        t = R * math.tan(abs(turn) / 2)
        t = min(t, L1 * 0.45, L2 * 0.45)
        r = t / math.tan(abs(turn) / 2)
        s = (p[0] - u1[0] * t, p[1] - u1[1] * t)
        sign = 1 if turn > 0 else -1  # left turn: centre to the left
        c = (s[0] - u1[1] * r * sign, s[1] + u1[0] * r * sign)
        a0 = math.atan2(s[1] - c[1], s[0] - c[0])
        n = max(3, int(abs(turn) / math.radians(7)))
        for k in range(n + 1):
            ang = a0 + turn * k / n
            out.append((c[0] + r * math.cos(ang), c[1] + r * math.sin(ang)))
    out.append(pts[-1])
    return out


def offset(pts, h):
    """The polyline moved h to the right of its direction (negative: left), mitred."""
    out = []
    n = len(pts)
    for i in range(n):
        if i == 0:
            d = (pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
        elif i == n - 1:
            d = (pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1])
        else:
            d1 = (pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L1 = math.hypot(*d1)
            d2 = (pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); L2 = math.hypot(*d2)
            u1 = (d1[0] / L1, d1[1] / L1); u2 = (d2[0] / L2, d2[1] / L2)
            m = (u1[0] + u2[0], u1[1] + u2[1]); Lm = math.hypot(*m) or 1e-9
            m = (m[0] / Lm, m[1] / Lm)
            cos = max(0.5, m[0] * u1[0] + m[1] * u1[1])
            rt = (m[1], -m[0])
            out.append((pts[i][0] + rt[0] * h / cos, pts[i][1] + rt[1] * h / cos)); continue
        L = math.hypot(*d); rt = (d[1] / L, -d[0] / L)
        out.append((pts[i][0] + rt[0] * h, pts[i][1] + rt[1] * h))
    return out


def cum(pts):
    c = [0.0]
    for i in range(1, len(pts)):
        c.append(c[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return c


def at(pts, c, s):
    s = max(0.0, min(c[-1], s))
    for i in range(1, len(pts)):
        if c[i] >= s:
            f = (s - c[i - 1]) / ((c[i] - c[i - 1]) or 1e-9)
            return (pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f)
    return pts[-1]


def cut(pts, c, s0, s1):
    out = [at(pts, c, s0)]
    for i, p in enumerate(pts):
        if s0 < c[i] < s1:
            out.append(p)
    out.append(at(pts, c, s1))
    return out


def rnd(pts):
    return [[r2(p[0]), r2(p[1])] for p in pts]


# ---- T-3844: the single lines' cars ----------------------------------------------------------

def run_time(L, v):
    """horse-railway-1871.js runTime: a straight run of L m at v m/s, accelerating and braking over ACCEL_S."""
    a = v / ACCEL_S
    da = a * ACCEL_S * ACCEL_S / 2
    return 2 * math.sqrt(L / a) if L <= 2 * da else 2 * ACCEL_S + (L - 2 * da) / v


def run_distance(t, L, v):
    """horse-railway-1871.js runDistance."""
    a = v / ACCEL_S
    ta = ACCEL_S
    da = a * ta * ta / 2
    if L <= 2 * da:
        T = 2 * math.sqrt(L / a)
        return a * t * t / 2 if t < T / 2 else L - a * (T - t) * (T - t) / 2
    cruise = (L - 2 * da) / v
    T = 2 * ta + cruise
    if t <= ta:
        return a * t * t / 2
    if t <= ta + cruise:
        return da + v * (t - ta)
    if t >= T:
        return L
    r = T - t
    return L - a * r * r / 2


def timetable(cusp, length, headway):
    """horse-railway-1871.js createTimetable: place(t) -> (loop distance, moving)."""
    v, dwell = CAR["speed_m_s"], CAR["dwell_s"]
    t_out, t_back = run_time(cusp, v), run_time(length - cusp, v)
    count = max(1, math.ceil((2 * dwell + t_out + t_back) / headway))
    T = count * headway
    D = (T - t_out - t_back) / 2

    def place(t):
        u = t % T
        if u < D:
            return 0.0, False
        u -= D
        if u < t_out:
            return run_distance(u, cusp, v), True
        u -= t_out
        if u < D:
            return cusp, False
        u -= D
        return cusp + run_distance(u, length - cusp, v), True
    return count, T, place


def centre_frame(centre, c, x):
    """The centreline's point at x and the unit right of its direction there."""
    x = max(0.0, min(c[-1], x))
    for i in range(1, len(centre)):
        if c[i] >= x or i == len(centre) - 1:
            de, dn = centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]
            L = math.hypot(de, dn) or 1e-9
            f = (x - c[i - 1]) / ((c[i] - c[i - 1]) or 1e-9)
            p = (centre[i - 1][0] + de * f, centre[i - 1][1] + dn * f)
            return p, (dn / L, -de / L)
    raise SystemExit("lay_horse_railways_1871: empty centreline")


def lateral(x, starts, side):
    """How far right of the centreline (signed by `side`) a track runs at x through the turnouts at `starts`."""
    for m in starts:
        if m <= x <= m + MEET_TURNOUT_LEN_M:
            u = min(x - m, m + MEET_TURNOUT_LEN_M - x)
            return side * TRACK_HALF_M * min(1.0, u / MEET_SPLAY_M)
    return 0.0


def track_through(centre, c, x0, x1, starts, side):
    """The track from x0 to x1 (x1 < x0 runs backward) keeping `side` through every turnout: (points, xs)."""
    lo, hi = min(x0, x1), max(x0, x1)
    xs = {lo, hi}
    xs.update(ci for ci in c if lo < ci < hi)
    for m in starts:
        for k in (m, m + MEET_SPLAY_M, m + MEET_TURNOUT_LEN_M - MEET_SPLAY_M, m + MEET_TURNOUT_LEN_M):
            if lo < k < hi:
                xs.add(k)
    xs = sorted(xs, reverse=x1 < x0)
    pts = []
    for x in xs:
        (e, n), (rx, rn) = centre_frame(centre, c, x)
        h = lateral(x, starts, side)
        pts.append((e + rx * h, n + rn * h))
    return pts, xs


def shuttle(centre, c, xa, xb, starts):
    """A single line's closed run: out from xa to xb on the right of each turnout, back on its other side."""
    out, out_x = track_through(centre, c, xa, xb, starts, 1)
    back, back_x = track_through(centre, c, xb, xa, starts, -1)
    loop = rnd(out[:-1] + back)
    xs = out_x[:-1] + back_x
    cl = cum([tuple(p) for p in loop])
    return loop, xs, cl, cl[len(out) - 1]


def meetings(loop, xs, cl, cusp, headway):
    """Where on the centreline an out car meets a back car, by the renderer's own timetable."""
    length = cl[-1] + math.hypot(loop[-1][0] - loop[0][0], loop[-1][1] - loop[0][1])
    count, T, place = timetable(cusp, length, headway)

    def x_at(s):
        for i in range(1, len(cl)):
            if cl[i] >= s:
                f = (s - cl[i - 1]) / ((cl[i] - cl[i - 1]) or 1e-9)
                return xs[i - 1] + (xs[i] - xs[i - 1]) * f
        return xs[-1]
    found = []
    prev = {}
    t, dt = 0.0, 0.5
    while t < T:
        s0, moving0 = place(t)
        if moving0 and s0 < cusp:
            x0 = x_at(s0)
            for j in range(1, count):
                sj, movingj = place(t + j * headway)
                if movingj and sj > cusp:
                    d = x0 - x_at(sj)
                    if j in prev and prev[j][0] < 0 <= d:
                        (d1, xa_), xb_ = prev[j], x0
                        found.append(xa_ + (xb_ - xa_) * (-d1) / ((d - d1) or 1e-9))
                    prev[j] = (d, x0)
                else:
                    prev.pop(j, None)
        else:
            prev.clear()
        t += dt
    out = []
    for x in sorted(found):
        if not out or x - out[-1] > 5:
            out.append(x)
    return count, out


JOIN_M = 12.0   # T-4117: a single line leaves the end of a double one by a switch this long


def join_lines(rails, centres):
    """Where a single line starts at the end of a double one (State Street at Twenty-second, Clark
    Street at Division), its track used to begin between the double line's two track ends, so the
    rails overlapped (Kevin, T-4117: "make those tracks join neatly"). Lay it as a switch instead:
    both tracks of the double line run on to the single track JOIN_M along it, and the single
    track's own rail starts there. The cars turn back short of it (JUNCTION_BACK_M)."""
    doubles = {ln["id"] for ln in LINES if ln["track"] == "double"}
    ends = []
    for did in doubles:
        centre = centres[did]
        c = cum(centre)
        right, left = offset(centre, TRACK_HALF_M), offset(centre, -TRACK_HALF_M)
        cr, cl = cum(right), cum(left)
        ends.append((centre[0], [at(right, cr, 0.0), at(left, cl, 0.0)]))
        ends.append((centre[-1], [at(right, cr, cr[-1]), at(left, cl, cl[-1])]))
    for line in LINES:
        if line["track"] == "double":
            continue
        centre = centres[line["id"]]
        c = cum(centre)
        for first in (True, False):
            p = centre[0] if first else centre[-1]
            hit = next((tracks for q, tracks in ends if math.hypot(p[0] - q[0], p[1] - q[1]) < 1.0), None)
            if not hit or c[-1] < 3 * JOIN_M:
                continue
            s_join = JOIN_M if first else c[-1] - JOIN_M
            tip = at(centre, c, s_join)
            for k, r in enumerate(rails):
                if r["section"] != line["id"] or r.get("turnout") or r.get("crossover"):
                    continue
                q = r["pts"][0] if first else r["pts"][-1]
                if math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05:
                    rc = cum(r["pts"])
                    r["pts"] = rnd(cut(r["pts"], rc, JOIN_M, rc[-1]) if first else cut(r["pts"], rc, 0.0, rc[-1] - JOIN_M))
                    break
            else:
                continue
            for end in hit:
                rails.append({"section": line["id"], "pts": rnd([end, tip] if first else [tip, end]), "switch": True})


def ends_near(line_id, centre, centres, within=25.0):
    """Whether each end of a line lies on another line's track (a junction): (start, end)."""
    def near(p):
        for other, pts in centres.items():
            if other == line_id:
                continue
            for a, b in zip(pts, pts[1:]):
                if seg_closest(p, a, b)[1] <= within:
                    return True
        return False
    return near(centre[0]), near(centre[-1])


def single_line(line, centre, c, ends_near):
    """A single line with its own cars (T-3844): the turnouts where its cars meet, its rails and its run."""
    sv = line["service"]
    L = c[-1]
    xa = JUNCTION_BACK_M if ends_near[0] else STOP_BACK_M
    xb = L - (JUNCTION_BACK_M if ends_near[1] else STOP_BACK_M)
    starts = []
    for _ in range(6):
        loop, xs, cl, cusp = shuttle(centre, c, xa, xb, starts)
        count, meets = meetings(loop, xs, cl, cusp, sv["headway_s"])
        new = [round(x - MEET_TURNOUT_LEN_M / 2, 2) for x in meets]
        if len(new) == len(starts) and all(abs(a - b) < 0.05 for a, b in zip(new, starts)):
            break
        starts = new
    for a, b in zip(starts, starts[1:]):
        if b - a < MEET_TURNOUT_LEN_M + 20:
            raise SystemExit(f"lay_horse_railways_1871: {line['id']}: turnouts overlap")
    if starts and (starts[0] < xa + 10 or starts[-1] + MEET_TURNOUT_LEN_M > xb - 10):
        raise SystemExit(f"lay_horse_railways_1871: {line['id']}: a turnout falls in a stub")
    rails, s = [], 0.0
    for m in starts:
        rails.append({"section": line["id"], "pts": rnd(cut(centre, c, s, m))})
        for side in (1, -1):
            pts, _ = track_through(centre, c, m, m + MEET_TURNOUT_LEN_M, [m], side)
            rails.append({"section": line["id"], "pts": rnd(pts), "turnout": True})
        s = m + MEET_TURNOUT_LEN_M
    rails.append({"section": line["id"], "pts": rnd(cut(centre, c, s, L))})
    length = cl[-1] + math.hypot(loop[-1][0] - loop[0][0], loop[-1][1] - loop[0][1])
    service = {"id": line["id"], "operator": line["operator"], "section": line["id"], "single": True,
               "board": sv["board"], "headway_s": sv["headway_s"], "basis": sv["basis"], "grade": "reconstructed",
               "liberty": LIBERTY_3844, "cars": count,
               "turnouts_m": [round(m + MEET_TURNOUT_LEN_M / 2, 1) for m in starts],
               "loop": loop, "cusp_m": [0.0, round(cusp, 2)], "length_m": round(length, 2),
               "sources": [EDWARDS] + [x for x in line["sources"] if x is not EDWARDS]}
    return rails, service


# T-4194: a building standing in the middle of a street the cars run down (the West Market Hall in
# the Haymarket, Randolph Street widened round it in 1850). A double line's two tracks part round it,
# one either side, and close up again beyond. How the Randolph Street cars passed the hall is not
# recorded: the parting, its clearance and its length are reconstructed (L-1871-markets-parks-4194).
ISLANDS = [{"structure": "west_market_hall_1871", "clear_m": 1.75, "ramp_m": 30.0}]
ISLAND_CAR_HALF_M = 1.1     # half a car's body width (the renderer's car envelope, about 2.2 m)


def island_polys():
    out = []
    for isl in ISLANDS:
        f = ROOT / "data" / "structures" / f"{isl['structure']}.json"
        if not f.exists():
            continue
        ph = json.loads(f.read_text())["phases"][0]
        p = ph["position"]
        datum = json.loads((ROOT / "data" / "datum.json").read_text())
        oe, on = datum["origin_utm_e"], datum["origin_utm_n"]
        e0, n0 = p["utm_e"] - oe, p["utm_n"] - on
        th = math.radians(p["rotation_deg"]); c, s = math.cos(th), math.sin(th)
        poly = [(e0 + u * c + v * s, n0 - u * s + v * c) for u, v in ph["footprint"]["polygon"]]
        out.append((poly, isl))
    return out


def parted(centre, c, side):
    """A double line's track on `side` (+1 right, -1 left) of the centreline, parted round any island
    the centreline runs through."""
    windows = []
    for poly, isl in island_polys():
        xs, lat = [], 0.0
        for q in poly:
            best = None
            for i in range(1, len(centre)):
                a, b = centre[i - 1], centre[i]
                L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1e-9
                t = max(0.0, min(1.0, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (L * L)))
                px, py = a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
                d = math.hypot(q[0] - px, q[1] - py)
                if best is None or d < best[0]:
                    best = (d, c[i - 1] + t * L)
            xs.append(best[1]); lat = max(lat, best[0])
        if lat > 40.0 or not any(_inside(p, poly) for p in [at(centre, c, x) for x in (sum(xs) / len(xs),)]):
            continue
        half = lat + isl["clear_m"] + ISLAND_CAR_HALF_M
        windows.append((min(xs) - 2.0, max(xs) + 2.0, half, isl["ramp_m"]))
    if not windows:
        return offset(centre, side * TRACK_HALF_M)

    def h_at(x):
        h = TRACK_HALF_M
        for x0, x1, half, ramp in windows:
            if x0 <= x <= x1:
                h = max(h, half)
            elif x0 - ramp < x < x0:
                f = (x - (x0 - ramp)) / ramp
                h = max(h, TRACK_HALF_M + (half - TRACK_HALF_M) * (3 * f * f - 2 * f ** 3))
            elif x1 < x < x1 + ramp:
                f = ((x1 + ramp) - x) / ramp
                h = max(h, TRACK_HALF_M + (half - TRACK_HALF_M) * (3 * f * f - 2 * f ** 3))
        return h
    plain = offset(centre, side * TRACK_HALF_M)
    out = []
    lo = min(w[0] - w[3] for w in windows); hi = max(w[1] + w[3] for w in windows)
    pc = cum(plain)
    # the plain offset outside the windows, and the centre's frame stepped every 2 m inside them
    before = [p for p, x in zip(plain, c) if x <= lo]
    after = [p for p, x in zip(plain, c) if x >= hi]
    xs = [lo + k * 2.0 for k in range(int((hi - lo) / 2.0) + 1)] + [hi]
    for x in xs:
        if x < 0 or x > c[-1]:
            continue
        (e, n), (rx, rn) = centre_frame(centre, c, x)
        h = side * h_at(x)
        out.append((e + rx * h, n + rn * h))
    return before + out + after


def stub_room():
    """T-3868: a double line's stub holds one car. `hold_m`: how far back from the stub's end (along the run)
    a following car waits with its horses' heads clear of the crossover; `clear_m`: how far a leaving car has
    run when its back platform is off the crossover. The renderer's timetable (createTimetable) holds the next
    car there when the stand at the stub would otherwise outlast the headway."""
    car = CAR
    team = car["horse_ahead_m"] + HORSE_NOSE_M      # the car's middle to its leaders' noses
    tail = car["body_m"] / 2 + car["platform_m"]    # the car's middle to its back dash
    diagonal = math.hypot(CROSSOVER_M, 2 * TRACK_HALF_M)
    hold = (STUB_M + CROSSOVER_M + HOLD_CLEAR_M + team) - STOP_BACK_M
    clear = (STUB_M - STOP_BACK_M) + diagonal + tail + HOLD_CLEAR_M
    return {"hold_m": r2(hold), "clear_m": r2(clear), "grade": "reconstructed", "liberty": LIBERTY_3868,
            "basis": ("The stub at each end of a double line holds one car. A following car waits on its own track with its "
                      "horses' heads clear of the crossover until the car at the stub has left over it; the car at the stub "
                      "stands only as long as the headway leaves (reconstructed: no source read gives the companies' "
                      "terminal working).")}


# ---- T-3898: the departure points and Parmelee's omnibuses ----------------------------------

def building_centre(structure_id):
    """A placed 1871 structure's footprint centre (its sidecar's placement, the footprint turned by its rotation)."""
    side = json.loads((ROOT / "data" / "sidecars" / "1871" / f"{structure_id}.json").read_text())
    st = json.loads((ROOT / "data" / "structures" / f"{structure_id}.json").read_text())
    poly = None
    for ph in st["phases"]:
        poly = (ph.get("footprint") or {}).get("polygon") or poly
    pl = side["placement"]
    r = math.radians(pl["rotation_deg"])
    xs, ys = [q[0] for q in poly], [q[1] for q in poly]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    return (pl["local_e"] + cx * math.cos(r) + cy * math.sin(r), pl["local_n"] - cx * math.sin(r) + cy * math.cos(r))


def landmark_centre(landmark_id):
    marks = json.loads((ROOT / "data" / "landmarks" / "1871.json").read_text())["landmarks"]
    lm = next(m for m in marks if m["id"] == landmark_id)
    return (sum(q[0] for q in lm["pts"]) / len(lm["pts"]), sum(q[1] for q in lm["pts"]) / len(lm["pts"]))


def departures(plan):
    out = []
    for d in DEPARTURES:
        street, other = d["at"]
        segs = plan[street]
        p = end_point(segs, other[4:]) if other.startswith("end:") else crossing(segs, plan[other])
        row = {"id": d["id"], "name": d["name"], "at": [r2(p[0]), r2(p[1])], "operators": d["operators"],
               "words": d["words"], "grade": "attested", "position_grade": "inferred", "sources": [EDWARDS]}
        if d.get("position_note"):
            row["position_note"] = d["position_note"]
        out.append(row)
    return out


def circuit(plan, legs, lane, corner_r):
    """A run's closed round: its legs' centrelines joined, its corners rounded, moved `lane` m to the right of
    the way it is driven. A ("lane", pts) leg is already the omnibus's own line (a yard's ways)."""
    pts, prev = [], None
    for leg in legs:
        if leg[0] == "lane":
            seg = offset([tuple(q) for q in leg[1]], -lane)
        elif leg[0] == "pts":
            seg = [tuple(q) for q in leg[1]]
        else:
            seg = leg_points(plan, *leg, prev)
        if pts and math.hypot(seg[0][0] - pts[-1][0], seg[0][1] - pts[-1][1]) < 0.5:
            seg = seg[1:]
        pts += [tuple(q) for q in seg]
        prev = pts[-1]
    if math.hypot(pts[-1][0] - pts[0][0], pts[-1][1] - pts[0][1]) < 0.5:
        pts = pts[:-1]
    # open the ring in the middle of its first straight, so no corner falls at its ends
    m = ((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2)
    ring = simplify([m] + pts[1:] + [pts[0], m], 0.4)
    ring = fillet(ring, R=corner_r, min_deg=8.0)
    return offset(ring, lane)


def stand_at(ring, c, door):
    """How far round the ring its stand for `door` is: the ring's nearest point with the building on its right."""
    best = None
    for i in range(1, len(ring)):
        a, b = ring[i - 1], ring[i]
        q, d = seg_closest(door, a, b)
        de, dn = b[0] - a[0], b[1] - a[1]
        if (door[0] - q[0]) * dn - (door[1] - q[1]) * de <= 0:
            continue
        if best is None or d < best[0]:
            L = math.hypot(de, dn) or 1e-9
            best = (d, c[i - 1] + math.hypot(q[0] - a[0], q[1] - a[1]) * (1 if L else 0))
    if best is None:
        raise SystemExit("lay_horse_railways_1871: an omnibus stand has no side of the round facing its building")
    return best[1], best[0]


def omnibus_runs(plan):
    runs = []
    v, dwell = OMNIBUS["speed_m_s"], OMNIBUS["dwell_s"]
    for run in OMNIBUS_RUNS:
        ring = circuit(plan, run["legs"], OMNIBUS["lane_m"], OMNIBUS["corner_r_m"])
        c = cum(ring)
        P = c[-1]
        hotel = building_centre(run["hotel"])
        depot = tuple(run["depot_door"]) if run.get("depot_door") else landmark_centre(run["depot"])
        sh, dh = stand_at(ring, c, hotel)
        sd, dd = stand_at(ring, c, depot)
        cusp = (sd - sh) % P
        # the ring from the hotel's stand round to it again (the renderer closes it)
        loop = [at(ring, c, sh)] + [ring[i] for i in range(len(ring) - 1) if c[i] > sh + 0.05] \
            + [ring[i] for i in range(len(ring) - 1) if c[i] < sh - 0.05]
        loop = simplify(loop, 0.02)
        cl = cum(loop)
        length = cl[-1] + math.hypot(loop[-1][0] - loop[0][0], loop[-1][1] - loop[0][1])
        # the stand at the depot, measured round the opened ring
        cusp_s = None
        for i in range(1, len(loop)):
            q, d = seg_closest(at(ring, c, sd), loop[i - 1], loop[i])
            if d < 0.05:
                cusp_s = cl[i - 1] + math.hypot(q[0] - loop[i - 1][0], q[1] - loop[i - 1][1])
                break
        if cusp_s is None:
            cusp_s = cusp
        t_round = run_time(cusp_s, v) + run_time(length - cusp_s, v) + 2 * dwell
        headway = math.ceil(t_round / run["cars"] / 30.0) * 30
        runs.append({"id": run["id"], "operator": "parmelee", "vehicle": "omnibus", "name": run["name"],
                     "board": run["board"], "hotel": run["hotel"], "depot": run["depot"],
                     "stand_from_door_m": [round(dh, 1), round(dd, 1)], "way": run["way"],
                     "headway_s": headway, "cars": run["cars"], "grade": "reconstructed", "liberty": LIBERTY_3898,
                     "basis": OMNIBUS_BASIS,
                     "loop": rnd(loop), "cusp_m": [0.0, round(cusp_s, 2)], "length_m": round(length, 2),
                     "sources": [EDWARDS, ENCYCLOPEDIA, PARMELEE_STABLE]})
    return runs


def hack_runs(plan):
    """T-4141: the hacks' and carriages' rounds: as omnibus_runs, between two stands beside the round."""
    runs = []
    v, dwell = HACKS["speed_m_s"], HACKS["dwell_s"]
    for run in HACK_RUNS:
        ring = circuit(plan, run["legs"], HACKS["lane_m"], HACKS["corner_r_m"])
        c = cum(ring)
        P = c[-1]
        doors = [building_centre(d) if isinstance(d, str) else tuple(d) for d in run["stands"]]
        sh, dh = stand_at(ring, c, doors[0])
        sd, dd = stand_at(ring, c, doors[1])
        loop = [at(ring, c, sh)] + [ring[i] for i in range(len(ring) - 1) if c[i] > sh + 0.05] \
            + [ring[i] for i in range(len(ring) - 1) if c[i] < sh - 0.05]
        loop = simplify(loop, 0.02)
        cl = cum(loop)
        length = cl[-1] + math.hypot(loop[-1][0] - loop[0][0], loop[-1][1] - loop[0][1])
        cusp_s = None
        for i in range(1, len(loop)):
            q, d = seg_closest(at(ring, c, sd), loop[i - 1], loop[i])
            if d < 0.05:
                cusp_s = cl[i - 1] + math.hypot(q[0] - loop[i - 1][0], q[1] - loop[i - 1][1])
                break
        if cusp_s is None:
            cusp_s = (sd - sh) % P
        t_round = run_time(cusp_s, v) + run_time(length - cusp_s, v) + 2 * dwell
        headway = math.ceil(t_round / run["cars"] / 10.0) * 10
        runs.append({"id": run["id"], "operator": run["operator"], "vehicle": "hack", "name": run["name"],
                     "board": run["name"], "stand_from_door_m": [round(dh, 1), round(dd, 1)], "way": run["way"],
                     "headway_s": headway, "cars": run["cars"], "grade": "reconstructed", "liberty": LIBERTY_4141,
                     "basis": HACK_BASIS, "loop": rnd(loop), "cusp_m": [0.0, round(cusp_s, 2)], "length_m": round(length, 2),
                     "sources": [HACK_SOURCE]})
    return runs


def drawn_streets():
    """T-4168: the drawn streets and bridge decks as (a, b, half width)"""
    ctx = json.loads(CONTEXT.read_text())
    out = [(tuple(s["a"]), tuple(s["b"]), s.get("width_m", 12.0) / 2) for s in ctx["streets"]]
    out += [(tuple(d["axis_endpoints"][0]), tuple(d["axis_endpoints"][1]), d.get("width_m", 16.0) / 2)
            for d in ctx["walk_decks"] if d.get("axis_endpoints")]
    return out


def roadbed(centre, c, streets, step=3.0, bridge=24.0, least=9.0):
    """T-4168: the runs of a track's centre that no drawn street or deck lies under, as polylines
    (gaps under `bridge` m closed, runs under `least` m dropped, each carried 3 m into the street)"""
    near = [(a, b, h) for a, b, h in streets
            if min(a[0], b[0]) - 60 < max(p[0] for p in centre) and max(a[0], b[0]) + 60 > min(p[0] for p in centre)
            and min(a[1], b[1]) - 60 < max(p[1] for p in centre) and max(a[1], b[1]) + 60 > min(p[1] for p in centre)]
    runs, cur, s = [], None, 0.0
    while s <= c[-1] + 1e-6:
        p = at(centre, c, s)
        off = not any(seg_closest(p, a, b)[1] <= h + 0.5 for a, b, h in near
                      if abs(p[0] - a[0]) < 900 and abs(p[1] - a[1]) < 900)
        if off:
            if cur and s - cur[1] <= bridge:
                cur[1] = s
            else:
                if cur:
                    runs.append(cur)
                cur = [s, s]
        s += step
    if cur:
        runs.append(cur)
    return [rnd(simplify(cut(centre, c, max(0.0, a - 3), min(c[-1], b + 3)), 0.2)) for a, b in runs if b - a >= least]


def build():
    plan = load_plan()
    rails, sections, services = [], [], []
    centres = {}
    plan_streets = drawn_streets()
    for line in LINES:
        pts, prev = [], None
        for names, frm, to in line["legs"]:
            leg = leg_points(plan, names, frm, to, prev)
            if pts and math.hypot(leg[0][0] - pts[-1][0], leg[0][1] - pts[-1][1]) < 0.3:
                leg = leg[1:]
            pts += leg
            prev = pts[-1]
        centres[line["id"]] = fillet(simplify(pts))
    for line in LINES:
        centre = centres[line["id"]]
        c = cum(centre)
        sec = {"id": line["id"], "operator": line["operator"], "name": line["name"], "track": line["track"],
               "route_grade": line["route_grade"], "track_grade": line["track_grade"],
               "streets": [n for names, _, _ in line["legs"] for n in names if not n.startswith("bridge:")],
               "length_m": round(c[-1], 1), "sources": line["sources"], "note": line["note"],
               # T-3898: the line as the maps draw it
               "centre": rnd(simplify(centre, 0.6))}
        bed = roadbed(centre, c, plan_streets)
        if bed:
            sec["roadbed"] = bed
        sections.append(sec)
        if line["track"] == "double":
            right, left = parted(centre, c, 1), parted(centre, c, -1)
            rails.append({"section": line["id"], "pts": rnd(right)})
            rails.append({"section": line["id"], "pts": rnd(left)})
            cr, cl = cum(right), cum(left)
            L = c[-1]
            # terminal crossovers: at A from the left (inbound) track to the right; at B from the right to the left
            xa = [at(left, cl, STUB_M), at(right, cr, STUB_M + CROSSOVER_M)]
            xb = [at(right, cr, L - STUB_M), at(left, cl, L - STUB_M - CROSSOVER_M)]
            rails.append({"section": line["id"], "pts": rnd(xa), "crossover": True})
            rails.append({"section": line["id"], "pts": rnd(xb), "crossover": True})
            if "service" in line:
                sv = line["service"]
                s0, s1 = STOP_BACK_M, L - STOP_BACK_M
                # out: from the stub end on the inbound (left) track, back through the crossover, out on the right
                out = [at(left, cl, s0)] + cut(left, cl, s0, STUB_M)[1:] + cut(right, cr, STUB_M + CROSSOVER_M, s1)
                back_r = cut(right, cr, L - STUB_M, s1)  # from the far stub (s1) back to the crossover start, reversed below
                back = list(reversed(back_r)) if False else None
                # back: from the far stub end on the right track (s1) back along it to the crossover, over to the left track, home
                seg1 = list(reversed(cut(right, cr, L - STUB_M, s1)))
                seg2 = list(reversed(cut(left, cl, s0, L - STUB_M - CROSSOVER_M)))
                back = seg1 + seg2
                loop = simplify(out, 0.02)[:-1] + simplify(back, 0.02)
                cl_loop = cum(loop)
                services.append({"id": line["id"], "operator": line["operator"], "section": line["id"],
                                 "board": sv["board"], "terminal_a": sv["terminal_a"], "terminal_b": sv["terminal_b"],
                                 "headway_s": sv["headway_s"], "basis": sv["basis"], "grade": "reconstructed",
                                 "loop": rnd(loop), "cusp_m": [0.0, round(cum(simplify(out, 0.02))[-1], 2)],
                                 "stub": stub_room(),
                                 "length_m": round(cl_loop[-1] + math.hypot(loop[-1][0] - loop[0][0], loop[-1][1] - loop[0][1]), 2),
                                 "sources": [EDWARDS] + [s for s in line["sources"] if s is not EDWARDS]})
        elif "service" in line:
            single_rails, single_service = single_line(line, centre, c, ends_near(line["id"], centre, centres))
            rails += single_rails
            services.append(single_service)
        else:
            # single track with passing turnouts about every fourth block
            L = c[-1]
            n = int(L // TURNOUT_EVERY_M)
            marks = [TURNOUT_EVERY_M * (k + 0.5) for k in range(n) if TURNOUT_EVERY_M * (k + 0.5) + TURNOUT_LEN_M < L - 20]
            s = 0.0
            for m in marks:
                rails.append({"section": line["id"], "pts": rnd(cut(centre, c, s, m))})
                for h in (TRACK_HALF_M, -TRACK_HALF_M):
                    side = offset(centre, h); cs = cum(side)
                    mid = cut(side, cs, m + 12, m + TURNOUT_LEN_M - 12)
                    rails.append({"section": line["id"], "pts": rnd([at(centre, c, m)] + mid + [at(centre, c, m + TURNOUT_LEN_M)]), "turnout": True})
                s = m + TURNOUT_LEN_M
            rails.append({"section": line["id"], "pts": rnd(cut(centre, c, s, L))})
    join_lines(rails, centres)
    return {
        "format": "chicago4d_horse_railways_1871_v1", "ticket": TICKET, "scene": "1871",
        "generated_by": "tools/lay_horse_railways_1871.py", "liberty": LIBERTY,
        "doc": ("The 1871 city's horse railways (T-3806, T-3844): the track centrelines (`rails`; the renderer lays two strap "
                "rails on each, flush with the paving, over a worn horse path) on every street a source gives a line, and the "
                "lines the cars run (`services`): the four double-track lines, each a closed run out on the right-hand track and "
                "back on the other with a crossover at each stub, and each single line Edwards times (`single`), a shuttle out and "
                "back on its one track that passes its other cars at the turnouts laid where its timetable makes them meet "
                "(`turnouts_m`); a car every `headway_s`. Each section cites its sources; the grades are the route's (where the "
                "line ran) and the track's (single or double, and the turnouts). `fire_warp` is how the rails of the burnt "
                "district are drawn after the fire has passed them."),
        "corridor_line": "drawn",
        "corridor_line_why": "The tracks lie on the context city's drawn street centrelines (data/context/1871.json streets), the lines the roadway ribbons are laid on.",
        "gauge_m": GAUGE_M, "gauge_grade": "reconstructed",
        "gauge_basis": "No source read gives the Chicago companies' gauge; 4 ft 8 1/2 in, the gauge of the Troy-built cars' eastern street railways, is reconstructed.",
        "rail": {"kind": "strap rail on longitudinal timbers, flush with the paving", "head_m": 0.065, "grade": "reconstructed",
                 "basis": "Andreas vol. 2 p. 121: on Clark Street 'the first railway was laid, by spiking the rails to the planks, an additional thickness of plank being placed in the horse-path'; the flat rail's width and colour are reconstructed."},
        "track_half_spacing_m": TRACK_HALF_M,
        "companies": COMPANIES, "livery_grade": "reconstructed", "livery_basis": LIVERY_BASIS, "map_colour_basis": MAP_COLOUR_BASIS,
        "horse_path": HORSE_PATH, "roadbed": ROADBED, "fire_warp": FIRE_WARP, "liberty_3844": LIBERTY_3844,
        "car": CAR, "crew": CREW, "hours": FIRE, "sections": sections, "not_laid": NOT_LAID,
        "services": services, "rails": rails,
        # T-3898
        "departures": departures(plan), "departures_basis": DEPARTURES_BASIS,
        "omnibus": {**OMNIBUS, "operator": "parmelee", "proprietor": PARMELEE, "livery_grade": "reconstructed",
                    "livery_basis": PARMELEE_LIVERY_BASIS, "liberty": LIBERTY_3898, "basis_runs": OMNIBUS_BASIS,
                    "runs": omnibus_runs(plan)},
        # T-4141
        "hacks": {**HACKS, "proprietors": HACK_PROPRIETORS, "livery_grade": "reconstructed", "liberty": LIBERTY_4141,
                  "basis_runs": HACK_BASIS, "runs": hack_runs(plan)},
        # T-4531
        "stands": depot_stands(),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    doc = build()
    text = json.dumps(doc, indent=1, ensure_ascii=False) + "\n"
    if args.check:
        if not OUT.exists() or OUT.read_text() != text:
            print("lay_horse_railways_1871: data/transport/horse_railways_1871.json differs; run python3 tools/lay_horse_railways_1871.py", file=sys.stderr)
            return 1
        print(f"lay_horse_railways_1871: {len(doc['sections'])} sections, {len(doc['services'])} services current")
        return 0
    OUT.write_text(text)
    tot = sum(s["length_m"] for s in doc["sections"])
    print(f"lay_horse_railways_1871: {len(doc['sections'])} sections ({tot / 1000:.1f} km), {len(doc['rails'])} rails, {len(doc['services'])} services")
    for s in doc["sections"]:
        print(f"  {s['id']}: {s['length_m']} m ({s['track']})")
    for s in doc["services"]:
        print(f"  service {s['id']}: loop {s['length_m']} m, every {s['headway_s']} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
