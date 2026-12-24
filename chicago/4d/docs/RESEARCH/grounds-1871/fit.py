"""T-4476. Compare two orientations of Clark's NBY 1382 against the October 8 sidecars.

Run from chicago/4d. Image coordinates refer to the 1200 x 1350 stereo half
stored beside this file. The result is a sightline estimate, not a survey.
"""

import json
from math import cos, radians, sin, sqrt
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares


def world(building, u, v, z):
    record = Path(f"data/sidecars/1871/chicago_{building}_1871.json")
    site = json.loads(record.read_text())["placement"]
    angle = radians(site["rotation_deg"])
    return (site["local_e"] + cos(angle) * u + sin(angle) * v,
            site["local_n"] - sin(angle) * u + cos(angle) * v, z)


def controls(sign):
    # In both hypotheses the shaft sits above the west door. A southern eye
    # sees the southwest turret closest. A northern eye sees the northwest.
    for z, y in [(53.2, 80), (47.2, 212), (20.42, 726), (0, 1120)]:
        yield world("water_tower", 7.65, 7.65, z), (846, y)
    corners = [(1.1, 14.2, 812, 815), (1.1, 1.1, 1034, 865), (14.2, 14.2, 667, 830)]
    for u, v, x, y in corners:
        yield world("water_tower", u, v if sign == 1 else 15.3 - v, 13.5), (x, y)
    yield world("water_tower", 1.1, 7.65, 0), (924, 1123)

    # Front corner, entry pavilion and far corner. The stack stays at its
    # recorded asymmetric position regardless of the hypothesized viewpoint.
    front = [(0, 0, 18.3, 203, 865), (0, 0, 0, 203, 1111),
             (21.64, -1.2, 0, 546, 1111), (21.64, -1.2, 16.0, 546, 881),
             (0, 18.29, 15.9, 130, 887)]
    for u, v, z, x, y in front:
        yield world("pumping_station", u if sign == 1 else 43.28 - u, v, z), (x, y)
    yield world("pumping_station", 18.1, 24.39, 39.5), (382, 618)


def fit(sign):
    points = list(controls(sign))

    def residuals(camera):
        east, north, bearing, focal, horizon, height = camera
        c, s = cos(radians(bearing)), sin(radians(bearing))
        errors = []
        for (x, y, z), (u, v) in points:
            dx, dy = x - east, y - north
            depth = dx * s + dy * c
            errors.extend([600 + sign * focal * (dx * c - dy * s) / depth - u,
                           horizon - focal * (z - height) / depth - v])
        # Weak eye-height prior at roughly the tower's pixel scale.
        return [*errors, 20 * (height - 1.65)]

    result = least_squares(
        residuals, [1050, 1155 + 30 * sign, 90 + 25 * sign, 1800, 1080, 1.65],
        bounds=([850, 920, 10, 500, 950, 1.2], [1125, 1400, 170, 5000, 1140, 3]),
    )
    errors = result.fun[:-1]
    print("Original" if sign == 1 else "Reversed",
          "RMS px", round(np.linalg.norm(errors) / sqrt(len(points)), 2))
    print("E, N, bearing, focal px, horizon px, height", result.x.round(4))
    print("Projected minus observed in px", errors.reshape(-1, 2).round(1))


if __name__ == "__main__":
    fit(1)
    fit(-1)
