"""The grain under a visitor's feet, for the grounds that are baked from above (T-3910).

A tile's ground is one picture at 20 cm to the pixel. The web's shader lays two small tiles
over the same colours, 1.6 m each: the grit of a road (ground-strip-mask.js) and the blades of
the prairie (grass-grain.js), as light and dark about their own mean and as relief. Both come out of plain functions
of the web, run here by node, and how strongly they show is read from the web's shaders.

A town whose record says short turf (1835's) has a third tile, 2 m of cropped grass, clover and crumbs
(turf-tile.js), laid where the web's own zone finder puts the town. The picture from above does not say
which bare ground is a road and which is worn turf, so all of it has the road's grit; the web gives worn
turf finer crumbs.
"""
from __future__ import annotations

import json
import re
import struct
import subprocess
import zlib
from pathlib import Path

WEB, DATA = Path(__file__).resolve().parents[2] / 'web/js', Path(__file__).resolve().parents[3] / 'data/flora'
NODE = """
const [web, out] = process.argv.slice(1); const fs = await import('node:fs');
const { gritTilePixels, GRIT_TILE_PX, GRIT_TILE_M } = await import(web + '/ground-strip-mask.js');
const { grassGrainPixels, GRASS_GRAIN_PX, GRASS_GRAIN_M } = await import(web + '/grass-grain.js');
const said = {};
for (const [name, px, size, metres] of [['grit', gritTilePixels(), GRIT_TILE_PX, GRIT_TILE_M], ['grass', grassGrainPixels({ surface: true }), GRASS_GRAIN_PX, GRASS_GRAIN_M]]) {
  let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i];
  fs.writeFileSync(`${out}/${name}.rgba`, Buffer.from(px.buffer)); said[name] = { size, metres, mean: sum / (px.length / 4) / 255 };
}
console.log(JSON.stringify(said));
"""

# Which communities stand on lot lines or everywhere is all the turf's edge asks. The marsh and the timber follow the water, which
# this page does not know; the turf is left on under them, where the plants and the river hide it.
TURF = """
const [web, data, year, out] = process.argv.slice(1); const fs = await import('node:fs');
const read = (f) => JSON.parse(fs.readFileSync(`${data}/${f}`, 'utf8')), at = (f) => import(web + '/' + f);
const { isTurfCommunity, extentBounds, turfTilePixels, turfTileMeanGrain, TURF_TILE_PX, TURF_TILE_M } = await at('turf-tile.js');
const { zoneFinder } = await at('flora-zones.js'), { ZONE_BLEND_MAX_M: far } = await at('zone-blend.js');
const index = read('index.json'), here = index.zones.filter((z) => z.plantable_in_scene && (!z.scenes || z.scenes.includes(year)));
const zones = here.filter((z) => z.extent?.kind === 'polygon').map((z) => { const r = read(z.file); return { ...z, extent: r.extent ?? z.extent, priority: r.extent?.priority ?? z.priority, turf: isTurfCommunity(r) }; })
  .concat({ id: 'open', priority: 0, turf: false, extent: { kind: 'elevation_band', elev_m: [-1, 1] } }).sort((a, b) => b.priority - a.priority);
const turf = zones.find((z) => z.turf);
if (!turf) { console.log('null'); process.exit(); }
const b = extentBounds(turf.extent), cell = Math.max(2, Math.max(b.e1 - b.e0 + 2 * far, b.n1 - b.n0 + 2 * far) / 252);
const w = Math.ceil((b.e1 - b.e0 + 2 * far) / cell) + 4, h = Math.ceil((b.n1 - b.n0 + 2 * far) / cell) + 4, e0 = b.e0 - far - 2 * cell, n0 = b.n0 - far - 2 * cell;
const find = zoneFinder(zones, { surfaceHeight: () => 0, heightfield: { loaded: true, originE: e0, originN: n0, widthM: w * cell, depthM: h * cell } }, { distance: () => 1e9 });
const raw = new Uint8Array(w * h), mask = new Uint8Array(w * h * 4).fill(255);
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  let hits = 0;
  for (const [e, n] of [[-0.3, -0.1], [0.1, -0.3], [0.3, 0.1], [-0.1, 0.3]]) if (find(e0 + (i + 0.5 + e) * cell, n0 + (j + 0.5 + n) * cell)?.turf) hits++;
  raw[j * w + i] = Math.round(255 * hits / 4);
}
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  let sum = 0;
  if (i && j && i < w - 1 && j < h - 1) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum += raw[(j + y) * w + i + x];
  mask.fill(Math.round(sum / 9), (j * w + i) * 4, (j * w + i) * 4 + 3);
}
const px = turfTilePixels(), greens = read(index.palettes.find((p) => p.id === turf.palette).file).greens;
fs.writeFileSync(`${out}/turf.rgba`, Buffer.from(px.buffer)); fs.writeFileSync(`${out}/turf_mask.rgba`, Buffer.from(mask.buffer));
console.log(JSON.stringify({ size: TURF_TILE_PX, metres: TURF_TILE_M, mean: turfTileMeanGrain(px), dark: greens[0], light: greens[2] ?? greens.at(-1), mask: { w, h, box: [e0, n0, w * cell, h * cell] } }));
"""
# The lines of the web's shader (terrain.js TURF_FRAGMENT, flora.js) that TURF_SHOWN and the mask above say again. One that has moved stops the import.
TURF_SAYS = {
    'terrain.js': ('smoothstep(0.12, 0.88, chiTurfM + 0.30 * (chiTurfNoise(chiTurfEN / 21.0 + 9.4) - 0.5) + 0.30 * (chiTurfNoise(chiTurfEN / 3.3 + 5.1) - 0.5))',
                   'vec2(chiTurfNoise(chiTurfEN / 9.0), chiTurfNoise(chiTurfEN / 9.0 + 13.7)) - 0.5', 'chiTurfUv + 0.6 * chiTurfShear', 'chiTurfNoise(chiTurfEN / 0.9 + 21.0) - 0.5',
                   'mix(uTurfSodDark * 0.62, uTurfSodLight, clamp((chiTurfG - 0.22) * 2.1 + 0.30 * chiTurfVig, 0.0, 1.0))',
                   '(chiTurfT.gb * 2.0 - 1.0) * mix(0.55, 1.0, chiTurfSod) * chiTurfW', 'q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z);'),
    'flora.js': ('const TURF_MASK_TAP_AT = [[-0.30, -0.10], [0.10, -0.30], [0.30, 0.10], [-0.10, 0.30]];', 'const TURF_MASK_MAX_PX = 256;', 'const TURF_MASK_MIN_M = 2;',
                 'sodDark: palette?.greens?.[0]', 'sodLight: palette?.greens?.[2]'),
}
TURF_NOISE = ('struct Web { float Hash(float2 p) { float3 q = frac(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return frac((q.x + q.y) * q.z); }\n'
              'float Noise(float2 p) { float2 i = floor(p), f = frac(p), u = f * f * (3 - 2 * f);\n'
              'return lerp(lerp(Hash(i), Hash(i + float2(1, 0)), u.x), lerp(Hash(i + float2(0, 1)), Hash(i + 1), u.x), u.y); } } W;\n'
              'float2 EN = float2(P.x, -P.y) / 100;\n')
TURF_AT = TURF_NOISE + 'return EN / Metres + 0.6 * (float2(W.Noise(EN / 9), W.Noise(EN / 9 + 13.7)) - 0.5);'
TURF_MASK_AT = 'return (float2(P.x, -P.y) / 100 - Box.xy) / Box.zw;'
TURF_HERE = TURF_NOISE + ('if (any(At <= 0) || any(At >= 1) || M <= 0.002) return 0;\n'
                          'return smoothstep(0.12, 0.88, M + 0.30 * (W.Noise(EN / 21 + 9.4) - 0.5) + 0.30 * (W.Noise(EN / 3.3 + 5.1) - 0.5));')
# What the web's blade is over what the web's mean is: the picture from above already holds the mean, patches and all.
TURF_SHOWN = TURF_NOISE + ('float V = 0.30 * (W.Noise(EN / 0.9 + 21) - 0.5);\n'
                           'return lerp(Dark * 0.62, Light, saturate((T.r - 0.22) * 2.1 + V)) / lerp(Dark * 0.62, Light, saturate((Mean - 0.22) * 2.1 + V));')


# The far prairie (terrain.js, FAR_SWARD_FRAGMENT): with the distance from the visitor the web lays its communities' own colours over the ground,
# with the patches of the prairie and with the blades once more, turned and eleven times as large, which a flat view draws out into long streaks;
# from above a finer read of the patches stands in for them. A tile's picture is taken without it; how much of each spot it covers at its fullest,
# paths and wet ground told apart, is a picture of the tile's own, and the map of colours and the numbers come with the export (tile_capture.js, farRecord).
FAR_SAYS = ('mat2(0.6157, 0.7880, -0.7880, 0.6157) * chiFsEN / uFarSwRamp.w', 'texture2D(uSward, chiFsUv).r / max(uSwardMean, 1e-6)', 'smoothstep(uFarSwRamp.x, uFarSwRamp.y, distance(vChiWorld, cameraPosition))',
            'smoothstep(0.12, 0.34, abs(cameraPosition.y - vChiWorld.y) / max(distance(vChiWorld, cameraPosition), 1.0))',
            'mix(mix(1.0, chiFsGrain, uFarSwRamp.z), 1.0 + 0.24 * uMacroGain * chiFine.r + 0.10 * chiFine.g, chiFsSteep)',
            'vec3 chiFsC = chiFs.rgb * chiFs.rgb * uFarSwGain * (1.0 + mix(0.18, 0.30, chiFar) * chiPatch) * (vec3(1.0) + vec3(0.07, 0.035, -0.13) * chiMacro.a) * chiFsTex;',
            'chiPrairie = mix(chiPrairie, diffuseColor.rgb * min(vec3(1.0), chiFsC), chiFsW);', 'mat2(0.8910, -0.4540, 0.4540, 0.8910) * vChiWorld.xz / uMacroM', 'float chiPatch = chiMacro.r * uMacroGain;',
            'float chiFar = smoothstep(150.0, 600.0, distance(vChiWorld, cameraPosition));', 'mat2(0.5446, -0.8387, 0.8387, 0.5446) * vChiWorld.xz / (uMacroM * 0.1729) + vec2(0.37, 0.61)) - uMacroMean')
FAR_AT = 'return (float2(P.x, -P.y) / 100 - Box.xy) / Box.zw;'
FAR_BLADES_AT = 'float2 EN = float2(P.x, -P.y) / 100; return float2(0.6157 * EN.x - 0.7880 * EN.y, 0.7880 * EN.x + 0.6157 * EN.y) / Metres;'
FAR_PATCH_AT = 'float2 V = P.xy / 100; return float2(0.8910 * V.x + 0.4540 * V.y, -0.4540 * V.x + 0.8910 * V.y) / Metres;'
FAR_FINE_AT = 'float2 V = P.xy / 100; return float2(0.5446 * V.x + 0.8387 * V.y, -0.8387 * V.x + 0.5446 * V.y) / (Metres * 0.1729) + float2(0.37, 0.61);'
FAR_HERE = 'return Share * smoothstep(Start, Full, length(Near) / 100);'
FAR_SHOWN = ('float M = length(Near) / 100; float4 A = Patch - Mid, F = Fine - Mid;\n'
             'float Blade = lerp(lerp(1, Blades.r / Mean, Streak), 1 + 0.24 * Most * F.r + 0.10 * F.g, smoothstep(0.12, 0.34, abs(Near.z) / 100 / max(M, 1)));\n'
             'return Own * min(1, Map.rgb * Map.rgb * Gain * (1 + lerp(0.18, 0.30, smoothstep(150, 600, M)) * A.r * Most) * (1 + float3(0.07, 0.035, -0.13) * A.a) * Blade);')
PATCHES = """
const [web, out] = process.argv.slice(1); const fs = await import('node:fs');
const { MACRO_PX, MACRO_M, macroPixels, macroStats } = await import(web + '/prairie-macro.js');
const px = macroPixels(), { mean, gain } = macroStats(px); fs.writeFileSync(`${out}/patches.rgba`, Buffer.from(px.buffer));
console.log(JSON.stringify({ size: MACRO_PX, metres: MACRO_M, mean, gain }));
"""


def far(out: Path, layer: dict, export: Path, web=WEB) -> dict:
    """The far prairie's map of colours and the web's patches as pictures, with the web's numbers."""
    text = re.sub(r'\s+', ' ', (Path(web) / 'terrain.js').read_text())
    for line in FAR_SAYS:
        if text.count(line) != 1:
            raise ValueError(f"terrain.js: the far prairie's line is there {text.count(line)} times, not once: {line[:80]}")
    seen = (Path(export) / layer['file']).read_bytes()
    if len(seen) != layer['w'] * layer['h'] * 4 or not any(seen[3::4]):
        raise ValueError(f"{layer['file']}: {len(seen)} bytes, {sum(map(bool, seen[3::4]))} spots over nothing, are no map of {layer['w']} x {layer['h']}")
    (out / 'far.png').write_bytes(png(bytes(b if i % 4 != 3 else 255 for i, b in enumerate(seen)), layer['w'], layer['h']))
    said = json.loads(subprocess.run(['node', '--input-type=module', '-e', PATCHES, str(WEB), str(out)], check=True, capture_output=True, text=True).stdout)
    raw = out / 'patches.rgba'
    (out / 'patches.png').write_bytes(png(raw.read_bytes(), said['size']))
    raw.unlink()
    (out / 'far_none.png').write_bytes(png(b'\0\0\0\xff' * 16, 4))      # for a tile the far prairie nowhere covers
    return {**layer, 'file': str(out / 'far.png'), 'none': {'file': str(out / 'far_none.png')}, 'patches': {**said, 'file': str(out / 'patches.png')}}


def turf_files(year, web=WEB, data=DATA) -> list:
    """What the turf of this year is made of: nothing in a year whose record has no community with its own bounds."""
    index = json.loads((Path(data) / 'index.json').read_text())
    own = [z for z in index['zones'] if str(year) in (z.get('scenes') or []) and z['extent'].get('kind') == 'polygon']
    return [Path(web) / f for f in ('turf-tile.js', 'flora-zones.js', 'zone-blend.js', 'lakeshore.js')] + [Path(data) / 'index.json'] + \
        [Path(data) / f for z in own for f in (z['file'], next(p['file'] for p in index['palettes'] if p['id'] == z['palette']))] if own else []


def turf(out: Path, year, web=WEB, data=DATA) -> dict | None:
    """The town's turf in a year that has one, or None: its tile, its mask, the metres of ground the mask covers and the record's two greens."""
    for name, lines in TURF_SAYS.items():
        text = re.sub(r'\s+', ' ', (Path(web) / name).read_text())
        for line in lines:
            if text.count(line) != 1:
                raise ValueError(f"{name}: the turf's line is there {text.count(line)} times, not once: {line[:80]}")
    said = json.loads(subprocess.run(['node', '--input-type=module', '-e', TURF, str(web), str(data), str(year), str(out)], check=True, capture_output=True, text=True).stdout)
    if said is None:
        return None
    for name, w, h in (('turf', said['size'], said['size']), ('turf_mask', said['mask']['w'], said['mask']['h'])):
        raw = out / f'{name}.rgba'
        (out / f'{name}.png').write_bytes(png(raw.read_bytes(), w, h))
        raw.unlink()
    said['mask']['file'], said['file'] = str(out / 'turf_mask.png'), str(out / 'turf.png')
    for k in ('dark', 'light'):
        said[k] = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (v / 255 for v in said[k])]
    return said


def numbers(web=WEB):
    """How strongly each shows, from the web's shaders; a number that has moved stops the import."""
    def one(name, what, pattern):
        got = re.findall(pattern, (Path(web) / name).read_text())
        if len(got) != 1:
            raise ValueError(f'{name}: {what} is there {len(got)} times, not once')
        return got[0]
    dry, _ = one('streets.js', 'the grit\'s strength', r'chiDirt \* mix\(1\.0, chiGrain, mix\(([\d.]+), ([\d.]+), chiWet\)\)')
    thin, lush = one('terrain.js', 'the blades\' strength', r'float chiSwardK = mix\(([\d.]+), ([\d.]+), chiSwardClump\)')
    relief, _ = one('terrain.js', 'the blades\' relief', r'\(chiSward\.gb \* 2\.0 - 1\.0\) \* \(([\d.]+) - ([\d.]+) \* chiWet\)')
    return {'grit': {'tone': float(dry), 'relief': 1.0}, 'grass': {'tone': (float(thin) + float(lush)) / 2, 'relief': float(relief)}}


def png(rgba: bytes, size: int, high: int | None = None) -> bytes:
    rows = b''.join(b'\0' + rgba[i:i + size * 4] for i in range(0, len(rgba), size * 4))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, high or size, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')


def write(out: Path, web=WEB, year=None, layer=None, export=None) -> dict:
    """The two tiles as PNG in `out`: {name: {file, size, metres, mean, tone, relief}}, the turf of a year that has one, and the far prairie of an export that brings its map."""
    out.mkdir(parents=True, exist_ok=True)
    said = json.loads(subprocess.run(['node', '--input-type=module', '-e', NODE, str(web), str(out)], check=True, capture_output=True, text=True).stdout)
    for name, n in numbers(web).items():
        raw = out / f'{name}.rgba'
        data = raw.read_bytes()
        if len(data) != said[name]['size'] ** 2 * 4:
            raise ValueError(f'{name}: {len(data)} bytes are no {said[name]["size"]} px square')
        # The alpha of the grass is a mask the web uses for its gold and green runners; not carried yet.
        data = bytes(b if i % 4 != 3 else 255 for i, b in enumerate(data))
        (out / f'{name}.png').write_bytes(png(data, said[name]['size']))
        raw.unlink()
        said[name].update(n, file=str(out / f'{name}.png'))
    if year and (town := turf(out, year, web)):
        said['turf'] = town
    if layer:
        said['far'] = far(out, layer, export, web)
    return said
