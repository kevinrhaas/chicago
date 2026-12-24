"""T-4476. Test the corner against three views and check the south elevation.

Run from chicago/4d with NumPy and SciPy. All coordinates are manual readings
on the dimensions cited in README.md. This never writes a camera or model.
"""

from math import cos, radians, sin

import numpy as np
from scipy.optimize import least_squares

from corner_fit import read, world


def load_card(name):
    card = read(f"data/sidecars/1871/{name}_1871.json")
    assert card["target_date"] == "1871-10-08"
    return card


def published(name, view, building):
    camera = read(f"data/reference_views/{name}_1871/{view}.json")
    e, n, z = world(building, *camera["eye"])
    yaw = (camera["yaw_deg"] + building["placement"]["rotation_deg"]) % 360
    return np.array([e, n, yaw, camera["focal_px"], camera["principal_px"][1], z])


def rms(errors):
    return np.sqrt(np.mean(np.sum(errors**2, axis=1)))


def compare(title, start, width, points, targets, lamps=(), old_pair=(), fixed_height=False):
    """Each fit uses the building alone first. Then include the lamp readings."""
    count = len(points)
    xyz = np.array([*points, *lamps])
    measured = np.array(targets)
    assert measured.shape == (len(xyz), 2)

    def project(view, positions=xyz):
        e, n, yaw, focal, horizon, height = view
        x, y, z = (positions - [e, n, height]).T
        c, s = cos(radians(yaw)), sin(radians(yaw))
        depth = x * s + y * c
        assert (depth > 0).all()
        scale = focal / depth
        return np.column_stack((width / 2 + scale * (x * c - y * s), horizon - scale * z))

    def report(label, v):
        xy = project(v)
        residual = xy - measured
        msg = f"{label} · building {rms(residual[:count]):.1f}"
        if lamps:
            xs = xy[count:count + 2, 0]
            prior = project(v, np.array(old_pair))
            msg += f", lamps {rms(residual[count:]):.1f}, columns {xs.round(1)}, old {prior[:, 0].round(1)}"
        print(msg, "view", np.round(v, 2))

    print(title)
    if width != 900:
        report("Published", start)
    # Fit a level camera with horizontal centre held. Allow vertical shift
    # as in the building-only records. These are fits, not surveyed locations.
    for limit in ([count, len(xyz)] if lamps else [count]):
        def expand(view):
            return np.r_[view, 1.6] if fixed_height else view

        def delta(view):
            return (project(expand(view)) - measured)[:limit].ravel()

        size = 5 if fixed_height else 6
        minimum = [565, -800, 160, width / 4, 0, 1.2]
        eye_limit = 4 if width == 1600 and start[2] < 270 else 25
        maximum = [970, 250, 360, width * 4, width, eye_limit]
        fit = least_squares(delta, start[:size], bounds=(minimum[:size], maximum[:size]))
        assert fit.success
        report("Building only" if limit == count else "Joint", expand(fit.x))


def main():
    house = load_card("cook_county_court_house")
    hotel = load_card("sherman_house")
    square = load_card("court_house_square")
    north = published("cook_county_court_house", "loc_1s12325", house)
    south = published("cook_county_court_house", "andreas_p65", house)
    carbutt = published("sherman_house", "loc_1s12371", hotel)
    features = square["attributes"]["composition"]["value"]["lamps"]
    pair = sorted([lamp for lamp in features if lamp["at"][1] > 100],
                  key=lambda lamp: lamp["at"][0], reverse=True)
    assert len(pair) == 2
    # Use the post's ground and the base of its iron cap, excluding the finial.
    lamps = [world(square, *lamp["at"], level * lamp["h"])
             for level in [0, 1] for lamp in pair]
    # Mid-block north pair in a45c420c17. Show their x positions at the
    # exact same camera, without fitting them into the observed opening.
    previous = [world(square, u, 109.8, 0) for u in (42.9, 35.7)]
    hotel_points = [(45.72, 0, 30), (0, 0, 30), (45.72, 54.86, 30), (45.72, 0, 0), (0, 0, 0)]
    compare("Carbutt 52", carbutt, 1600, [world(hotel, *q) for q in hotel_points],
            [(1056, 321), (160, 401), (1397, 508), (1056, 1116), (160, 1083),
             (640, 1240), (595, 1210), (640, 1101), (595, 1090)], lamps, previous)
    blocks = house["attributes"]["composition"]["value"]["blocks"]
    east = next(b["box"] for b in blocks if b["name"] == "east wing")
    west = next(b["box"] for b in blocks if b["name"] == "west wing")
    assert east == [59.86, 0, 84.24, 39.62] and west == [5, 0, 29.38, 39.62]
    # Width sensitivity only. The 164 ft span describes the old building.
    # 56 and 58 ft are trial widths for the later fronts, never observations.
    for label, span, width in [("Built", east[0] - west[2], east[2] - east[0]),
                               ("Trial 56", 164 * .3048, 56 * .3048),
                               ("Trial 58", 164 * .3048, 58 * .3048)]:
        a = 44.62 + span / 2
        b = a + width
        d, e = 89.24 - a, 89.24 - b
        # Near wing corners at cornice and grade, far lit front corners,
        # watch gallery, stair foot, Clark Street pavilion, north portico.
        anchors = [(b, 39.62, 25), (a, 39.62, 25), (b, 39.62, 0), (a, 39.62, 0),
                   (d, 39.62, 25), (e, 39.62, 25), (44.62, 19.81, 36.58),
                   (37.97, 45.70, 0), (89.24, 27.01, 25), (b, 27.01, 25),
                   (53.77, 39.62, 22), (35.48, 39.62, 22)]
        points = [world(house, *q) for q in anchors]
        compare(label + ", Lovejoy & Foster 22", north, 1600, points,
                [(340, 740), (705, 790), (340, 1300), (705, 1290),
                 (1326, 905), (1478, 940), (820, 688), (1140, 1290), (130, 763),
                 (230, 785), (948, 875), (1168, 904), (825, 1385), (1015, 1385),
                 (825, 1228), (1015, 1228)], lamps, previous)
        # For the higher view only the nine legible anchors in this list.
        # The stair is harder to read through the grading works.
        compare(label + ", Courthouse7", [600, -230, 220, 1100, 420, 8], 900,
                [points[j] for j in (0, 1, 2, 3, 4, 5, 6, 8, 9)],
                [(240, 220), (452, 255), (240, 573), (452, 551), (811, 302), (889, 323),
                 (514, 178), (110, 223), (166, 238), (560, 657), (670, 665),
                 (560, 580), (670, 580)], lamps, previous)
        rear = [(b, 0, 25), (b, 0, 0), (a, 0, 25), ((b + a) / 2, -.5, 28.08),
                (b, 39.62, 25), (b, 39.62, 0), (e, 0, 25), (e, 0, 0),
                (44.62, 0, 25.28), (44.62, 19.81, 36.58)]
        compare(label + ", Andreas p. 65", south, 2306, [world(house, *q) for q in rear],
                [(1405, 402), (1405, 882), (1085, 432), (1238, 377), (1750, 442),
                 (1745, 860), (418, 495), (418, 815), (750, 452), (1000, 318)],
                fixed_height=True)


if __name__ == "__main__":
    main()
