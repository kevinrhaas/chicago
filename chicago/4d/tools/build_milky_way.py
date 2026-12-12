#!/usr/bin/env python3
"""The Milky Way over every scene's night — T-4162.

    tools/build_milky_way.py --source TychoSkymapII.t5_04096x02048.jpg --write
    tools/build_milky_way.py --check     the committed picture holds its shape (no network)

WHAT THIS IS. The diffuse light of the Milky Way, as one small grey picture of the whole
sky in J2000 right ascension and declination (plate carree, right ascension
0h at the centre increasing to the LEFT, as the sky is seen from inside; 512 x 256), read from NASA
Goddard's Scientific Visualization Studio "Tycho Catalog Skymap - Version 2.0" (source
record `nasa_svs_tycho_skymap_v2`): about 2.4 million stars of the Tycho and Hipparcos
catalogues plotted at their places, the faint ones lifted so the band shows.

HOW. The picture's own stars are turned back into the band's surface light:
- each 4 x 4 block of the 4096 x 2048 map is read as the MEDIAN of its sixteen linear
  luminances, so a lone bright star (which the town draws itself, from the Yale Bright
  Star Catalogue) does not survive, and the crowd of faint ones does;
- two passes of a 3 x 3 median of those blocks, then a Gaussian of 1.6 of them (about
  0.55 degrees), wrapping round in right ascension, smooth what is left of single stars,
  then each row is blurred further along right ascension by 1/cos(declination), so the
  blur is round on the sky and nothing streaks toward the poles, and each 2 x 2 is averaged into the 512 x 256 picture (0.7 degrees a texel);
- the sky well away from the band (galactic latitude over 45 degrees: the IAU 1958
  galactic pole, J2000 RA 192.85948, Dec +27.12825) is the floor and is taken off, so
  only the band itself is added to the night sky the town already draws;
- within 20 degrees of either celestial pole each row is eased toward its own mean, so
  the map's pinched rows do not draw a starburst at the pole;
- the brightest 0.2 per cent is 1, and the result is stored as sqrt(v) in 8 bits (more
  steps in the faint part, where the eye sees the band's edges).

WHAT IT IS NOT. A measurement of surface brightness: the source lifts faint stars on a
chosen curve, so the picture is the band's SHAPE (its course, its star clouds and the
dark lanes of the Great Rift), and how bright it is drawn against the night sky is the
walkthrough's choice, recorded in docs/LIBERTIES.md L-night-sky-4162.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import math
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sky" / "milky_way.png"
W, H = 512, 256
SOURCE_SHA256 = "874dbe5a59a0cafc79bc0c6017fa56d4931b87980a52451d6e9fe7308277afbd"
GAL_POLE = (192.85948, 27.12825)
# Places the band is and is not, J2000 (RA, Dec, what the picture must hold there).
ANCHORS = [
    ("Large Sagittarius star cloud", 270.9, -29.5, "bright"),
    ("Small Sagittarius star cloud, M24", 274.2, -18.5, "bright"),
    ("Scutum star cloud, M11", 282.8, -6.3, "band"),
    ("Cygnus star cloud", 300.0, 36.0, "bright"),
    ("Great Rift at Aquila (a dark lane)", 288.0, 3.0, "rift"),
    ("Sirius, taken out (no spike over its field)", 101.29, -16.72, "no_spike"),
    ("Canopus, taken out", 95.99, -52.70, "no_spike"),
    ("Cassiopeia", 10.0, 61.0, "band"),
    ("galactic north pole, Coma", 192.86, 27.13, "dark"),
    ("galactic south pole, Sculptor", 12.86, -27.13, "dark"),
    ("Big Dipper's bowl", 170.0, 55.0, "dark"),
]


def galactic_latitude(ra_deg, dec_deg):
    import numpy as np
    ra = np.radians(ra_deg)
    dec = np.radians(dec_deg)
    rg, dg = math.radians(GAL_POLE[0]), math.radians(GAL_POLE[1])
    s = np.sin(dec) * math.sin(dg) + np.cos(dec) * math.cos(dg) * np.cos(ra - rg)
    return np.degrees(np.arcsin(np.clip(s, -1, 1)))


def pixel_radec(w, h):
    import numpy as np
    x = (np.arange(w) + 0.5) / w
    y = (np.arange(h) + 0.5) / h
    ra = (0.5 - x) * 360.0 % 360.0
    dec = 90.0 - y * 180.0
    return np.meshgrid(ra, dec)


def gaussian_wrap(a, sigma):
    import numpy as np
    r = int(math.ceil(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = np.zeros_like(a)
    for i, kv in enumerate(k):
        out += kv * np.roll(a, i - r, axis=1)
    a = out
    out = np.zeros_like(a)
    padded = np.pad(a, ((r, r), (0, 0)), mode="edge")
    for i, kv in enumerate(k):
        out += kv * padded[i:i + a.shape[0]]
    return out


def widen_rows(a, sigma):
    """Blur each row further along right ascension so the blur is round ON THE SKY.

    A texel at declination d spans cos(d) as much sky across as it does up and down, so the
    row blur of gaussian_wrap is too narrow there and leaves streaks that point at the pole.
    Each row gets the extra width sqrt((sigma / cos d)^2 - sigma^2), wrapping in RA."""
    import numpy as np
    h, w = a.shape
    out = a.copy()
    for i in range(h):
        dec = 90.0 - (i + 0.5) * 180.0 / h
        c = max(math.cos(math.radians(dec)), 0.02)
        extra = math.sqrt(max(0.0, (sigma / c) ** 2 - sigma ** 2))
        if extra < 0.3:
            continue
        r = min(int(math.ceil(extra * 3)), w // 2 - 1)
        k = np.exp(-0.5 * (np.arange(-r, r + 1) / extra) ** 2)
        k /= k.sum()
        row = a[i]
        acc = np.zeros(w)
        for j, kv in enumerate(k):
            acc += kv * np.roll(row, j - r)
        out[i] = acc
    return out


def median3(a):
    import numpy as np
    padded = np.pad(a, ((1, 1), (0, 0)), mode="edge")
    stack = []
    for dy in (0, 1, 2):
        row = padded[dy:dy + a.shape[0]]
        for dx in (-1, 0, 1):
            stack.append(np.roll(row, dx, axis=1))
    return np.median(np.stack(stack), axis=0)


STARS = ROOT / "data" / "sky" / "bright_stars.json"


def take_out_bright_stars(a, mag_limit=2.0):
    """The few stars bright enough that their drawn glare outlasts the medians (Sirius,
    Canopus, ...) are taken out: each disc, wider for a brighter star, is filled with the
    median of the ring just outside it. Their places are the Yale catalogue's (J2000), the
    same list the town draws them from."""
    import json
    import numpy as np
    h, w = a.shape
    a = a.copy()
    stars = json.loads(STARS.read_text())["stars"]
    yy, xx = np.mgrid[0:h, 0:w]
    for s in stars:
        mag = s[3] / 100
        if mag > mag_limit:
            continue
        ra, dec = s[1] / 1000, s[2] / 1000
        x0 = ((0.5 - ra / 360.0) % 1.0) * w
        y0 = (90.0 - dec) / 180.0 * h
        r = 2.5 + 2.2 * (mag_limit - mag)
        dx = (xx - x0 + w / 2) % w - w / 2
        d = np.hypot(dx * min(1.0, math.cos(math.radians(dec)) + 0.05) / 1.0, yy - y0)
        disc = d <= r
        ring = (d > r) & (d <= r + 3)
        if ring.any():
            a[disc] = np.median(a[ring])
    return a


def build(source: Path):
    import numpy as np
    from PIL import Image
    raw = source.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    if sha != SOURCE_SHA256:
        raise SystemExit(f"milky way: {source} is not the SVS 4096 x 2048 t5 skymap read on 2026-12-12 (sha256 {sha})")
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    if im.size != (4096, 2048):
        raise SystemExit(f"milky way: expected 4096 x 2048, got {im.size}")
    srgb = np.asarray(im, dtype=np.float64) / 255.0
    lin = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
    lum = lin @ np.array([0.2126, 0.7152, 0.0722])
    # The source's top and bottom few rows carry a seam; the poles are well off the band.
    blocks = lum.reshape(2 * H, 4, 2 * W, 4).transpose(0, 2, 1, 3).reshape(2 * H, 2 * W, 16)
    a = np.median(blocks, axis=2)
    a = take_out_bright_stars(a)
    a = median3(median3(a))
    a = gaussian_wrap(a, 1.6)
    a = widen_rows(a, 1.6)
    a = a.reshape(H, 2, W, 2).mean(axis=(1, 3))
    ra, dec = pixel_radec(W, H)
    b = galactic_latitude(ra, dec)
    floor = float(np.median(a[np.abs(b) > 45]))
    a = np.clip(a - floor, 0, None)
    # Near the celestial poles a row of the plate carree is a small ring of sky, so the blur
    # above (along the row) leaves a fan of texels the sky would draw as a starburst at the
    # pole. Each row there is eased toward its own mean (no band is within 25 degrees of
    # either pole: Cassiopeia's part reaches about +63).
    lat = np.abs(dec[:, 0]) if dec.ndim == 2 else np.abs(dec)
    w = np.clip((lat - 70.0) / 16.0, 0.0, 1.0)
    w = (w * w * (3 - 2 * w))[:, None]
    a = a * (1 - w) + a.mean(axis=1, keepdims=True) * w
    top = float(np.quantile(a, 0.998))
    a = np.clip(a / top, 0, 1)
    enc = np.round(np.sqrt(a) * 255).astype(np.uint8)
    return enc, {"floor": floor, "top": top}


def png_gray(arr) -> bytes:
    """A deterministic 8-bit greyscale PNG (no timestamps, fixed zlib level)."""
    h, w = arr.shape
    rows = b"".join(b"\x00" + arr[y].tobytes() for y in range(h))
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def read_png_gray(path: Path):
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"milky way: {path} is not a PNG")
    pos = 8
    idat = b""
    w = h = None
    while pos < len(data):
        n = struct.unpack(">I", data[pos:pos + 4])[0]
        tag = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + n]
        if tag == b"IHDR":
            w, h, depth, ctype = struct.unpack(">IIBB", body[:10])
            if depth != 8 or ctype != 0:
                raise SystemExit(f"milky way: {path} must be 8-bit greyscale")
        elif tag == b"IDAT":
            idat += body
        pos += 12 + n
    raw = zlib.decompress(idat)
    rows = []
    stride = w + 1
    for y in range(h):
        line = raw[y * stride:(y + 1) * stride]
        if line[0] != 0:
            raise SystemExit("milky way: only unfiltered rows are written here")
        rows.append(line[1:])
    return w, h, rows


def sample(w, h, rows, ra, dec, r=2):
    """Mean of the decoded value (0..1, linear) in a small box round a sky place."""
    x0 = int(((0.5 - ra / 360.0) % 1.0) * w)
    y0 = int((90.0 - dec) / 180.0 * h)
    vals = []
    for dy in range(-r, r + 1):
        y = min(h - 1, max(0, y0 + dy))
        for dx in range(-r, r + 1):
            v = rows[y][(x0 + dx) % w] / 255.0
            vals.append(v * v)
    return sum(vals) / len(vals)


def check() -> int:
    if not OUT.exists():
        print(f"FAIL: {OUT.relative_to(ROOT)} is missing")
        return 1
    w, h, rows = read_png_gray(OUT)
    fails = []
    if (w, h) != (W, H):
        fails.append(f"size {w} x {h}, expected {W} x {H}")
    for name, ra, dec, want in ANCHORS:
        v = sample(w, h, rows, ra, dec)
        if want == "no_spike":
            field = sample(w, h, rows, ra, dec, r=6)
            v = sample(w, h, rows, ra, dec, r=1) / max(field, 1e-3)
            print(f"  {name:44s} {v:.2f} x its field")
            if v > 1.6:
                fails.append(f"{name}: {v:.2f} x its field")
            continue
        ok = {"bright": v > 0.25, "band": v > 0.08, "rift": 0.02 < v < 0.15, "dark": v < 0.02}[want]
        print(f"  {name:44s} {v:.3f} ({want})")
        if not ok:
            fails.append(f"{name}: {v:.3f}, expected {want}")
    size = OUT.stat().st_size
    if size > 200_000:
        fails.append(f"{size} bytes, over the 200 KB the night sky is allowed")
    for f in fails:
        print(f"FAIL: {f}")
    if not fails:
        print(f"OK: milky_way.png holds the band ({w} x {h}, {size} bytes)")
    return 1 if fails else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--source", type=Path, help="the SVS TychoSkymapII.t5_04096x02048.jpg")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    if a.check:
        return check()
    if not (a.source and a.write):
        ap.error("--source <TychoSkymapII.t5_04096x02048.jpg> --write, or --check")
    enc, info = build(a.source)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(png_gray(enc))
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes; floor {info['floor']:.5f}, top {info['top']:.5f})")
    return check()


if __name__ == "__main__":
    sys.exit(main())
