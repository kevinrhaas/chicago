"""Court House and northeast gate in the 1600 px Lovejoy & Foster stereo half."""
import json
from math import cos, radians, sin
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares


def read(file):
    return json.loads(Path(file).read_text())


def world(card, u, v, z):
    p = card["placement"]
    a = radians(p["rotation_deg"])
    return (p["local_e"] + cos(a) * u + sin(a) * v,
            p["local_n"] - sin(a) * u + cos(a) * v, z)


def main():
    camera = read("data/reference_views/cook_county_court_house_1871/loc_1s12325.json")
    house = read("data/sidecars/1871/cook_county_court_house_1871.json")
    square = read("data/sidecars/1871/court_house_square_1871.json")
    # Measured by eye on the published 1600 x 1592 card. The two east wing
    # corners at cornice and grade, west wing cornice, cupola gallery and stair.
    controls = [
        (84.24, 39.62, 25, 340, 740), (59.86, 39.62, 25, 705, 790),
        (84.24, 39.62, 0, 340, 1300), (59.86, 39.62, 0, 705, 1290),
        (29.38, 39.62, 25, 1180, 905), (44.62, 19.81, 36.58, 820, 688),
        (37.97, 45.70, 0, 1140, 1290),
    ]
    points = [world(house, u, v, h) for u, v, h, x, y in controls]
    lamps = square["attributes"]["composition"]["value"]["lamps"]
    pair = sorted((l["at"] for l in lamps if l["at"][1] > 100), reverse=True)
    assert len(pair) == 2
    points.extend(world(square, u, v, 0) for u, v in pair)
    pixels = np.array([(x, y) for *_, x, y in controls] + [(825, 1360), (1015, 1360)])
    cx, cy = camera["principal_px"]
    e, n, z = world(house, *camera["eye"])
    heading = (camera["yaw_deg"] + house["placement"]["rotation_deg"]) % 360
    original = (e, n, heading, camera["focal_px"], cy, z)

    def project(view):
        east, north, yaw, focal, horizon, height = view
        x, y, z = (np.array(points) - [east, north, height]).T
        c, s = cos(radians(yaw)), sin(radians(yaw))
        scale = focal / (x * s + y * c)
        return np.column_stack((cx + scale * (x * c - y * s), horizon - scale * z))

    def rms(error):
        return np.sqrt((error ** 2).sum() / len(error))

    def compare(label, view):
        xy = project(view)
        err = xy - pixels
        print(label, "lamp columns", xy[-2:, 0].round(1))
        print(f"RMS per point in pixels, building {rms(err[:-2]):.1f}, lamps {rms(err[-2:]):.1f}")

    compare("Published camera", original)
    # Level camera northeast of the square. Keep the image centre in x and
    # allow the horizon, focal length, yaw and position to vary together.
    joint = least_squares(lambda v: (project(v) - pixels).ravel(), original,
                          bounds=([567, -255, 175, 400, 1080, 1.2],
                                  [970, 250, 260, 6000, 1360, 4]))
    compare("Joint fit", joint.x)
    print("Position EN, yaw, focal length, horizon, eye height", joint.x.round(2))


if __name__ == "__main__":
    main()
