#!/usr/bin/env python3
"""The 1871 photographic surface library, from CC0 photo-scanned sets (T-3951).

    python3 tools/photo_1871_textures.py            rebuild assets/textures/photo_1871_cc0/
                                                    from the downloaded originals
    python3 tools/photo_1871_textures.py --check    every map the library's material.json
                                                    names is on disk with those bytes

The owner, 2026-12-01: "Like better surfaces on everything." The 1871 city's walls, roofs,
pavements and walks were drawn as flat procedural paint (the kit atlas, the street tiles)
or from the procedural K02-K04 and 1835 libraries; this library gives them photographed
surfaces instead: modern photo-scans of brick, dressed stone, painted and weathered boards,
wood shingles, slate, tar, chipped paint, boulders and dry mud, every one released CC0 by
Poly Haven or ambientCG. They are a surface finish, not evidence: which building wears
which, its colour and its course scale are the scene's reconstruction
(L-1871-photo-surfaces-3951).

The originals are kept out of the repository, in the evidence tree
(`$PHOTO_1871_ORIGINALS`, default
/home/user/chicago-evidence/evidence/1871-perfect-2026-12-01/T-3951/), with the
`*.info.json` and `*.files.json` the Poly Haven API returned. Each material.json records
the source page, the author, the SHA-256 of every original map read and what was done to
it. Every map is written at 1024 px (roughness at 512 px), JPEG; `detail/` holds three
grey high-pass tiles (wood, dirt, stone) the street surfaces overlay on their painted
layouts (renderers/web/js/street-surfaces-1871.js).
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "textures" / "photo_1871_cc0"
ORIGINALS = Path(os.environ.get("PHOTO_1871_ORIGINALS",
                                "/home/user/chicago-evidence/evidence/1871-perfect-2026-12-01/T-3951"))
PX = 1024
ROUGH_PX = 512
DETAIL_PX = 512

PH = "https://polyhaven.com/a/"
ACG = "https://ambientcg.com/view?id="

#: id -> source, physical tile (metres, as the source states it or as we read it), role,
#: and the colour treatment: `desat` (0 keeps the photograph's colour, 1 makes it grey,
#: so a building's own tint carries the colour), `gain` (a brightness multiplier).
LIBRARY = {
    "brick_common": dict(site="polyhaven", id="red_brick", tile_m=1.4, desat=0.15, gain=1.0,
                         role="Chicago common brick: soft-burnt, uneven, lime mortar (the city's walls, side and party walls)"),
    "brick_pressed": dict(site="polyhaven", id="red_brick_03", tile_m=1.0, desat=0.1, gain=1.05,
                          role="pressed brick fronts: hard, dark, fine joints"),
    "limestone_ashlar": dict(site="polyhaven", id="sandstone_blocks_08", tile_m=3.0, desat=0.35, gain=1.0,
                             role="Athens (Joliet) limestone, 'Athens marble', dressed ashlar as new-cut"),
    "limestone_sooted": dict(site="polyhaven", id="large_sandstone_blocks", tile_m=3.0, desat=0.4, gain=1.08,
                             role="the same stone after a decade of soft-coal smoke: streaked and darkened"),
    "clapboard_painted": dict(site="ambientcg", id="WoodSiding009", tile_m=0.8, desat=0.9, gain=1.12,
                              role="painted lapped weatherboard (clapboard), seven boards to the tile at about 0.11 m"),
    "boards_weathered": dict(site="polyhaven", id="weathered_planks", tile_m=2.0, desat=0.2, gain=1.0,
                             role="unpainted vertical boards gone grey: sheds, barns, board fences and the plank walks"),
    "siding_weathered": dict(site="polyhaven", id="weathered_plank_siding", tile_m=1.57, desat=0.2, gain=1.15,
                             role="unpainted lapped siding gone grey and brown"),
    "shingle_wood": dict(site="polyhaven", id="roof_slates_02", tile_m=3.0, desat=0.15, gain=1.0,
                         role="weathered sawn wood shingles (the source names them slates; they are split wood)"),
    "slate": dict(site="ambientcg", id="RoofingTiles003", tile_m=1.25, desat=0.3, gain=1.25,
                  role="slate in rectangular courses"),
    "tar_gravel": dict(site="polyhaven", id="bitumen", tile_m=20.0, desat=0.5, gain=1.15,
                       role="a flat roof's tar and gravel (the source is a bitumen sheet)"),
    "cast_iron_paint": dict(site="ambientcg", id="PaintedMetal012", tile_m=1.0, desat=0.85, gain=1.0, flatten=0.55,
                            role="painted cast iron: a pale paint coat chipped and rust-spotted at its edges"),
    "boulders": dict(site="polyhaven", id="cobblestone_floor_03", tile_m=2.4, desat=0.25, gain=1.05,
                     role="boulder pavement: rounded lake boulders set in sand"),
    "dirt": dict(site="polyhaven", id="brown_mud_dry", tile_m=1.3, desat=0.1, gain=1.0,
                 role="dry trodden street dirt"),
    # T-4168: the Court House's walls (generators/archetypes/landmark_1871.py `finish: photo`): the same
    # scan, paler and greyer, at the buff of the K02 Bedford ashlar the Court House wore before
    "limestone_ashlar_pale": dict(site="polyhaven", id="sandstone_blocks_08", tile_m=3.0, desat=0.5, gain=1.2,
                                  role="Athens (Joliet) limestone, 'Athens marble', a few seasons up: the Court House's pale buff ashlar"),
}
#: The street tiles' photographic detail: grey high-pass luminance, mean 128.
DETAIL = {"wood": "boards_weathered", "dirt": "dirt", "stone": "limestone_ashlar"}
#: The massing strip (renderers/web/js/photo-surfaces-1871.js): one grey high-pass layer per
#: surface, stacked top to bottom, DETAIL_PX square each; the order is the renderer's layer index.
STRIP = ["brick_common", "limestone_ashlar", "clapboard_painted", "boards_weathered",
         "shingle_wood", "slate", "cast_iron_paint", "dirt"]
#: Ground layers appended to the strip from the project's own procedural rail library (reused,
#: not photographs: assets/textures/prairie_1904_rail, T-2478): a yard's trodden cinders, the
#: made ground of fill, and the limestone of a lake edge.
RAIL = ROOT / "assets/textures/prairie_1904_rail"
STRIP_OWN = {"cinders": RAIL / "ground/trodden_cinders/trodden_cinders_basecolor.png",
             "fill": RAIL / "edge/made_ground/made_ground_basecolor.png",
             "riprap": RAIL / "edge/riprap_limestone/riprap_limestone_basecolor.png"}
STRIP_OWN_TILE_M = {"cinders": 4.0, "fill": 4.0, "riprap": 4.0}


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def originals(spec):
    """(basecolor, normal_gl, roughness) original paths of one source."""
    if spec["site"] == "polyhaven":
        d, i = ORIGINALS / "polyhaven", spec["id"]
        return d / f"{i}_diff_1k.jpg", d / f"{i}_nor_gl_1k.jpg", d / f"{i}_rough_1k.jpg"
    d, i = ORIGINALS / "ambientcg", spec["id"]
    return d / f"{i}_1K-JPG_Color.jpg", d / f"{i}_1K-JPG_NormalGL.jpg", d / f"{i}_1K-JPG_Roughness.jpg"


def jpeg(image: Image.Image, quality: int) -> bytes:
    buf = io.BytesIO()
    image.save(buf, "JPEG", quality=quality, optimize=True, progressive=False, subsampling=2 if image.mode == "RGB" else 0)
    return buf.getvalue()


def treat(base: Image.Image, spec) -> Image.Image:
    a = np.asarray(base.convert("RGB"), dtype=np.float32)
    grey = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    k = float(spec.get("desat", 0.0))
    a = a * (1 - k) + grey[..., None] * k
    if spec.get("flatten"):
        # pull the chips and rust toward the paint's own mean, so a coat reads, not a wreck
        mean = a.reshape(-1, 3).mean(axis=0)
        a = mean + (a - mean) * (1 - float(spec["flatten"]))
    a = a * float(spec.get("gain", 1.0))
    return Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8), "RGB")


def highpass(image: Image.Image, px: int) -> Image.Image:
    """Grey detail of a seamless tile, its broad light removed (wrapped blur), mean 128."""
    g = np.asarray(image.convert("L").resize((px, px), Image.Resampling.LANCZOS), dtype=np.float32)
    blur = gaussian_filter(g, px / 16, mode="wrap")
    d = g - blur
    d = d / max(1e-3, float(np.percentile(np.abs(d), 98))) * 100 + 128
    return Image.fromarray(np.clip(np.rint(d), 0, 255).astype(np.uint8), "L")


def build():
    records = {}
    files = {}
    for name, spec in LIBRARY.items():
        srcs = originals(spec)
        missing = [p for p in srcs if not p.exists()]
        if missing:
            raise SystemExit(f"photo_1871: missing original {missing[0]} (set PHOTO_1871_ORIGINALS)")
        base = treat(Image.open(srcs[0]), spec).resize((PX, PX), Image.Resampling.LANCZOS)
        normal = Image.open(srcs[1]).convert("RGB").resize((PX, PX), Image.Resampling.LANCZOS)
        rough = Image.open(srcs[2]).convert("L").resize((ROUGH_PX, ROUGH_PX), Image.Resampling.LANCZOS)
        out = {f"{name}/{name}_basecolor.jpg": jpeg(base, 86),
               f"{name}/{name}_normal_gl.jpg": jpeg(normal, 90),
               f"{name}/{name}_roughness.jpg": jpeg(rough, 88)}
        info = {}
        if spec["site"] == "polyhaven":
            p = ORIGINALS / "polyhaven" / f"{spec['id']}.info.json"
            if p.exists():
                j = json.loads(p.read_text())
                info = {"name": j.get("name"), "authors": sorted(j.get("authors", {})),
                        "dimensions_mm": j.get("dimensions")}
        mean = [round(float(v), 1) for v in np.asarray(base, dtype=np.float32).reshape(-1, 3).mean(axis=0)]
        records[name] = {
            "id": name, "library": "photo_1871_cc0", "ticket": "T-3951", "role": spec["role"],
            "tile_m": [spec["tile_m"], spec["tile_m"]],
            "source": {"site": spec["site"], "asset": spec["id"],
                       "url": (PH if spec["site"] == "polyhaven" else ACG) + spec["id"],
                       "license": "CC0 1.0", **info,
                       "originals_sha256": {p.name: sha(p.read_bytes()) for p in srcs}},
            "derived": {"basecolor": f"1K JPG diffuse, desaturated {spec.get('desat', 0)}, gain {spec.get('gain', 1)}"
                                     + (f", contrast flattened {spec['flatten']}" if spec.get("flatten") else "")
                                     + f", {PX} px sRGB",
                        "normal_gl": f"1K JPG OpenGL normal (+Y), {PX} px linear",
                        "roughness": f"1K JPG roughness, {ROUGH_PX} px linear"},
            "mean_basecolor_srgb": mean,
            "maps": {k.split("/")[-1].removeprefix(name + "_").removesuffix(".jpg"): {"file": k.split("/")[-1], "bytes": len(v), "sha256": sha(v)}
                     for k, v in out.items()},
            "confidence": "reconstructed",
            "note": "A modern photo-scan used as a surface finish; it is evidence of nothing in 1871 Chicago.",
        }
        files.update(out)
        files[f"{name}/material.json"] = (json.dumps(records[name], indent=2) + "\n").encode()
    for kind, name in DETAIL.items():
        spec = LIBRARY[name]
        files[f"detail/{kind}_detail.jpg"] = jpeg(highpass(treat(Image.open(originals(spec)[0]), spec), DETAIL_PX), 85)
    strip = Image.new("L", (DETAIL_PX, DETAIL_PX * (len(STRIP) + len(STRIP_OWN))))
    for k, name in enumerate(STRIP):
        spec = LIBRARY[name]
        strip.paste(highpass(treat(Image.open(originals(spec)[0]), spec), DETAIL_PX), (0, k * DETAIL_PX))
    for k, path in enumerate(STRIP_OWN.values()):
        strip.paste(highpass(Image.open(path), DETAIL_PX), (0, (len(STRIP) + k) * DETAIL_PX))
    files["detail/surfaces_strip.jpg"] = jpeg(strip, 76)
    index = {"library": "photo_1871_cc0", "ticket": "T-3951", "license": "CC0 1.0 (every source)",
             "materials": {k: {"tile_m": v["tile_m"], "url": v["source"]["url"], "mean_basecolor_srgb": v["mean_basecolor_srgb"]}
                           for k, v in records.items()},
             "detail": {f"{k}_detail.jpg": {"from": v, "bytes": len(files[f"detail/{k}_detail.jpg"]),
                                            "sha256": sha(files[f"detail/{k}_detail.jpg"])} for k, v in DETAIL.items()}}
    index["detail"]["surfaces_strip.jpg"] = {"from": STRIP + [str(p.relative_to(ROOT)) for p in STRIP_OWN.values()],
                                             "layer_px": DETAIL_PX,
                                             "tile_m": [LIBRARY[n]["tile_m"] for n in STRIP] + list(STRIP_OWN_TILE_M.values()),
                                             "bytes": len(files["detail/surfaces_strip.jpg"]),
                                             "sha256": sha(files["detail/surfaces_strip.jpg"])}
    files["manifest.json"] = (json.dumps(index, indent=2) + "\n").encode()
    return files


def check() -> int:
    bad = 0
    man = OUT / "manifest.json"
    if not man.exists():
        print("photo_1871: no manifest.json"); return 1
    index = json.loads(man.read_text())
    for name in index["materials"]:
        rec = json.loads((OUT / name / "material.json").read_text())
        for m in rec["maps"].values():
            p = OUT / name / m["file"]
            if not p.exists() or sha(p.read_bytes()) != m["sha256"]:
                print(f"photo_1871: {p.relative_to(ROOT)} is not the bytes its material.json records"); bad += 1
    for f, m in index["detail"].items():
        p = OUT / "detail" / f
        if not p.exists() or sha(p.read_bytes()) != m["sha256"]:
            print(f"photo_1871: {p.relative_to(ROOT)} is not the bytes the manifest records"); bad += 1
    if set(index["materials"]) != set(LIBRARY):
        print("photo_1871: the manifest and the tool's LIBRARY name different materials"); bad += 1
    print(f"photo_1871: {len(index['materials'])} materials, {len(index['detail'])} detail tiles — {'OK' if not bad else 'FAIL'}")
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    if a.check:
        sys.exit(check())
    files = build()
    for rel, data in files.items():
        p = OUT / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
    total = sum(len(v) for k, v in files.items())
    print(f"photo_1871: wrote {len(files)} files, {total:,} bytes, to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
