#!/usr/bin/env python3
"""T-4035: Chicago's climate by month and hour, for Settings › Weather › Auto.

Reads NOAA NCEI's U.S. Climate Normals 1991-2020 for Chicago O'Hare (GHCN station
USW00094846): the hourly normals (temperature with its 10th and 90th percentiles, the
share of hours clear / few / scattered / broken / overcast, the mean wind speed and the
most frequent wind direction, every hour of every day) and the monthly normals (days with
0.01, 0.10 and 0.50 in of precipitation, days with 0.1 in of snowfall). It writes them,
averaged over each month at every third hour, to

    data/weather/chicago_normals_1991_2020.json        the record (sources named in it)
    renderers/web/js/weather-climate.js                the same numbers, for the renderer

so the renderer never reaches into data/ (AGENTS.md rule 5). `--check` re-derives both
from the cached download and fails on drift; `--fetch` reads the NCEI service afresh.

    python3 tools/derive_weather_climate.py --fetch     # NCEI -> data/weather/raw cache -> both files
    python3 tools/derive_weather_climate.py --check     # both files match the cache
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / "data" / "weather" / "chicago_normals_1991_2020.json"
OUT_JS = ROOT / "renderers" / "web" / "js" / "weather-climate.js"
CACHE = ROOT / "data" / "weather" / "raw"
STATION = "USW00094846"
API = "https://www.ncei.noaa.gov/access/services/data/v1"
HOURLY_URL = f"{API}?dataset=normals-hourly-1991-2020&stations={STATION}&format=csv&startDate=0001-01-01&endDate=9996-12-31"
MONTHLY_URL = f"{API}?dataset=normals-monthly-1991-2020&stations={STATION}&format=json"
HOURLY_KEEP = ["HLY-TEMP-NORMAL", "HLY-TEMP-10PCTL", "HLY-TEMP-90PCTL", "HLY-CLOD-PCTCLR", "HLY-CLOD-PCTFEW",
               "HLY-CLOD-PCTSCT", "HLY-CLOD-PCTBKN", "HLY-CLOD-PCTOVC", "HLY-WIND-AVGSPD", "HLY-WIND-1STDIR",
               "HLY-WIND-VCTDIR"]
MONTHLY_KEEP = ["MLY-PRCP-NORMAL", "MLY-PRCP-AVGNDS-GE001HI", "MLY-PRCP-AVGNDS-GE010HI",
                "MLY-PRCP-AVGNDS-GE050HI", "MLY-SNOW-AVGNDS-GE001TI"]
SLOTS = list(range(0, 24, 3))


def fetch(url: str) -> str:
    with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310 (a fixed https URL)
        return r.read().decode("utf-8")


def raw_cache(refresh: bool) -> tuple[list[dict], list[dict]]:
    """The download reduced to the fields used, cached so --check needs no network."""
    hourly_p, monthly_p = CACHE / "ohare_hourly_used.csv", CACHE / "ohare_monthly_used.json"
    if refresh or not hourly_p.exists() or not monthly_p.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        rows = list(csv.DictReader(io.StringIO(fetch(HOURLY_URL))))
        # Only every third hour is used: the cache keeps those, and the fields named.
        rows = [r for r in rows if int(r["DATE"][6:8]) in SLOTS]
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=["DATE", *HOURLY_KEEP], lineterminator="\n")
        w.writeheader()
        for r in rows:
            w.writerow({"DATE": r["DATE"], **{k: r[k].strip() for k in HOURLY_KEEP}})
        hourly_p.write_text(buf.getvalue())
        mly = json.loads(fetch(MONTHLY_URL))
        monthly_p.write_text(json.dumps([{"DATE": m["DATE"], **{k: m[k].strip() for k in MONTHLY_KEEP}} for m in mly],
                                        indent=1) + "\n")
    return list(csv.DictReader(io.StringIO(hourly_p.read_text()))), json.loads(monthly_p.read_text())


def derive(hourly: list[dict], monthly: list[dict]) -> dict:
    by = {}
    for r in hourly:
        m, h = int(r["DATE"][0:2]), int(r["DATE"][6:8])
        by.setdefault((m, h), []).append(r)
    months = []
    for m in range(1, 13):
        mm = next(x for x in monthly if int(x["DATE"]) == m)
        slots = []
        for h in SLOTS:
            rs = by[(m, h)]
            def mean(k, rs=rs):
                # NCEI marks a value it does not publish -9999 (or -7777/-8888): left out of
                # the month's mean; a slot with none at all is filled from its neighbours below.
                v = [float(x[k]) for x in rs if float(x[k]) > -7000]
                # math.fsum, not sum(): exactly rounded on every Python (3.12 changed sum() of floats).
                return math.fsum(v) / len(v) if v else None
            # The most frequent direction: the octant most days name at this hour.
            octs = [int(float(x["HLY-WIND-1STDIR"])) for x in rs if 1 <= float(x["HLY-WIND-1STDIR"]) <= 8]
            mode = max(range(1, 9), key=lambda o: (octs.count(o), -o))
            # The resultant (vector) direction, a circular mean of the days'.
            vd = [float(x["HLY-WIND-VCTDIR"]) for x in rs if float(x["HLY-WIND-VCTDIR"]) >= 0]
            sx = math.fsum(math.sin(math.radians(v)) for v in vd)
            cx = math.fsum(math.cos(math.radians(v)) for v in vd)
            slots.append({
                "h": h,
                "t": round(mean("HLY-TEMP-NORMAL"), 1), "t10": round(mean("HLY-TEMP-10PCTL"), 1),
                "t90": round(mean("HLY-TEMP-90PCTL"), 1),
                "sky": [None if mean(k) is None else round(mean(k), 1) for k in ("HLY-CLOD-PCTCLR", "HLY-CLOD-PCTFEW", "HLY-CLOD-PCTSCT",
                                                   "HLY-CLOD-PCTBKN", "HLY-CLOD-PCTOVC")],
                "mph": round(mean("HLY-WIND-AVGSPD"), 1),
                "dir": (mode - 1) * 45,
                "vdir": round(math.degrees(math.atan2(sx, cx)) % 360),
            })
        # A slot NCEI left without cloud figures takes the mean of the slots either side.
        for i, sl in enumerate(slots):
            if any(v is None for v in sl["sky"]):
                a, b = slots[i - 1]["sky"], slots[(i + 1) % len(slots)]["sky"]
                sl["sky"] = [round(((x or 0) + (y or 0)) / (2 if x is not None and y is not None else 1), 1)
                             for x, y in zip(a, b)]
        months.append({
            "m": m,
            "prcp_in": float(mm["MLY-PRCP-NORMAL"]),
            "wet_days": float(mm["MLY-PRCP-AVGNDS-GE001HI"]),
            "wet10_days": float(mm["MLY-PRCP-AVGNDS-GE010HI"]),
            "wet50_days": float(mm["MLY-PRCP-AVGNDS-GE050HI"]),
            "snow_days": float(mm["MLY-SNOW-AVGNDS-GE001TI"]),
            "slots": slots,
        })
    return {
        "_doc": "GENERATED by tools/derive_weather_climate.py from NOAA NCEI's 1991-2020 U.S. Climate Normals for "
                "Chicago O'Hare (USW00094846). Each month's hours 00, 03 ... 21 local standard time, averaged over the "
                "month's days: temperature normal and its 10th/90th percentiles (deg F), the share of hours clear / "
                "few / scattered / broken / overcast (%), mean wind speed (mph), the most frequent direction "
                "(deg, the wind blows FROM it) and the resultant direction. Monthly: precipitation normal (in), days "
                "with >= 0.01, 0.10 and 0.50 in, days with >= 0.1 in snowfall. Do not hand-edit.",
        "station": STATION,
        "sources": ["ncei_normals_1991_2020_chicago_ohare"],
        "units": {"t": "degF", "mph": "mph", "dir": "deg from", "sky": "% of hours CLR FEW SCT BKN OVC"},
        "months": months,
    }


def as_js(doc: dict) -> str:
    return ("// GENERATED by tools/derive_weather_climate.py from data/weather/chicago_normals_1991_2020.json\n"
            "// (NOAA NCEI 1991-2020 Climate Normals, Chicago O'Hare; source ncei_normals_1991_2020_chicago_ohare).\n"
            "// Do not hand-edit: `--check` fails on drift. T-4035, Settings › Weather › Auto (weather.js).\n"
            f"export const CLIMATE = Object.freeze({json.dumps(doc['months'], separators=(',', ':'))});\n")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--fetch", action="store_true", help="download the normals afresh")
    ap.add_argument("--check", action="store_true", help="fail if the written files drift from the cache")
    a = ap.parse_args()
    doc = derive(*raw_cache(a.fetch))
    text = json.dumps(doc, indent=1) + "\n"
    js = as_js(doc)
    if a.check:
        bad = [p for p, want in ((OUT_JSON, text), (OUT_JS, js)) if not p.exists() or p.read_text() != want]
        for p in bad:
            print(f"derive_weather_climate: {p.relative_to(ROOT)} drifts from the normals; re-run the tool")
        if not bad:
            print("derive_weather_climate: OK — the climate table matches the NCEI normals")
        return 1 if bad else 0
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(text)
    OUT_JS.write_text(js)
    print(f"derive_weather_climate: wrote {OUT_JSON.relative_to(ROOT)} and {OUT_JS.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
