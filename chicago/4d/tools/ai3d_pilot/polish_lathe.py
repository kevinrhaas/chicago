# Furniture/prop polish for a turned piece (AI 3D pilot, T-4586): the image-to-3D services break
# clear and thin glass into shards (a lamp chimney, a font), yet a table lamp is a turned form. This
# re-turns the piece about its upright axis from the generated model's OWN profile and colours:
#   - the surface is sampled; per height band the outer radius is read in SECTORS round the axis (each
#     sector's outermost samples) and the band takes a low-middle sector, so a shard or a wick key, which
#     stands in a few sectors only, is not turned into a flange; then median-filtered along the height;
#   - a band's colour is the median base colour of its samples near that radius; a pale, grey band is glass
#     (alpha 0.5 in the base colour, as polish_regions.py marks a region), the rest alpha 1.0;
#   - with REF (the cut-out picture the model was made from, the piece upright and whole in it), a band
#     that is not glass takes its colour from the picture's own row at that height (coloured metal its
#     lit colour there): the model's metal comes back dull (a brass burner brown), its foot's underside pale;
#   - the result is a lathe of SEG sides with one texture row a band, smooth-shaded, standing on the
#     floor, centred, HEIGHT_M tall, its top closed.
# python3 polish_lathe.py in.glb out.glb HEIGHT_M [BANDS] [SEG] [REF.png]
import sys, json, io, numpy as np, trimesh
from PIL import Image
from scipy.ndimage import median_filter

src, dst, H = sys.argv[1], sys.argv[2], float(sys.argv[3])
BANDS = int(sys.argv[4]) if len(sys.argv) > 4 else 256
SEG = int(sys.argv[5]) if len(sys.argv) > 5 else 24
REF = sys.argv[6] if len(sys.argv) > 6 else None
SECTORS, SECTOR_PCT, BAND_PCT, GLASS_LUMA, GLASS_CHROMA = 16, 90, 40, 0.5, 0.12

sc = trimesh.load(src, force='scene')
geoms = list(sc.dump()) if hasattr(sc, 'dump') else [sc]
m = trimesh.util.concatenate(geoms) if len(geoms) > 1 else geoms[0]
tex = np.asarray(m.visual.material.baseColorTexture.convert('RGB'), dtype=np.float32) / 255.0
pts, fi = trimesh.sample.sample_surface(m, 400000, seed=7)
tri = m.vertices[m.faces[fi]]
bary = trimesh.triangles.points_to_barycentric(tri, pts)
uv = (m.visual.uv[m.faces[fi]] * bary[:, :, None]).sum(axis=1)
th, tw = tex.shape[:2]
px = np.clip((uv[:, 0] % 1.0) * tw, 0, tw - 1).astype(int)
py = np.clip((1.0 - (uv[:, 1] % 1.0)) * th, 0, th - 1).astype(int)
col = tex[py, px]

lo, hi = m.bounds
band = np.clip(((pts[:, 1] - lo[1]) / (hi[1] - lo[1]) * BANDS).astype(int), 0, BANDS - 1)
# the axis: the middle of each band's spread, the median over the bands
mids = []
for b in range(BANDS):
    p = pts[band == b]
    if len(p) > 50:
        mids.append([(np.percentile(p[:, 0], 5) + np.percentile(p[:, 0], 95)) / 2, (np.percentile(p[:, 2], 5) + np.percentile(p[:, 2], 95)) / 2])
cx, cz = np.median(np.array(mids), axis=0)
rad = np.hypot(pts[:, 0] - cx, pts[:, 2] - cz)
sector = ((np.arctan2(pts[:, 0] - cx, pts[:, 2] - cz) + np.pi) / (2 * np.pi) * SECTORS).astype(int) % SECTORS
r = np.zeros(BANDS); c = np.zeros((BANDS, 3)); have = np.zeros(BANDS, bool)
for b in range(BANDS):
    k = band == b
    if k.sum() < 30: continue
    per = [np.percentile(rad[k & (sector == q)], SECTOR_PCT) for q in range(SECTORS) if (k & (sector == q)).sum() >= 5]
    if len(per) < SECTORS // 2: continue
    r[b] = np.percentile(per, BAND_PCT); have[b] = True
    near = k & (np.abs(rad - r[b]) <= 0.25 * r[b] + 0.002 * (hi[1] - lo[1]))
    c[b] = np.median(col[near if near.sum() > 10 else k], axis=0)
idx = np.arange(BANDS)
r = np.interp(idx, idx[have], r[have]); c = np.stack([np.interp(idx, idx[have], c[have][:, i]) for i in range(3)], axis=1)
r = median_filter(r, size=5, mode='nearest'); c = median_filter(c, size=(5, 1), mode='nearest')
luma = c.mean(axis=1); chroma = c.max(axis=1) - c.min(axis=1)
glass = (luma > GLASS_LUMA) & (chroma < GLASS_CHROMA)
glass = median_filter(glass.astype(np.uint8), size=7, mode='nearest').astype(bool)
glass[:3] = False   # the foot's underside is never glass
c[:3] = c[3]        # nor pale: its rim takes the foot's colour
if REF:
    ref = np.asarray(Image.open(REF).convert('RGBA'), dtype=np.float32) / 255.0
    rows = np.where((ref[:, :, 3] > 0.8).sum(axis=1) > 0)[0]; top_row, bot_row = rows.min(), rows.max()
    for b in range(BANDS):
        if glass[b]: continue
        row = int(round(bot_row - (b + 0.5) / BANDS * (bot_row - top_row)))
        xs = np.where(ref[row, :, 3] > 0.8)[0]
        if len(xs) < 3: continue
        mid = xs[len(xs) // 4: max(len(xs) // 4 + 1, 3 * len(xs) // 4)]
        c[b] = np.median(ref[row, mid, :3], axis=0)
        if c[b].max() - c[b].min() > 0.1:   # coloured metal (brass): its lit colour, not its shaded middle,
            px = ref[row, xs, :3]; px = px[px.max(axis=1) - px.min(axis=1) > 0.1]   # for the room shades the piece again
            o = np.argsort(px.mean(axis=1)); c[b] = px[o[int(len(o) * 0.6): max(int(len(o) * 0.6) + 1, int(len(o) * 0.85))]].mean(axis=0)
    c[~glass] = median_filter(c, size=(5, 1), mode='nearest')[~glass]

s = H / (hi[1] - lo[1])
ys = (idx + 0.5) / BANDS * H; ys[0] = 0.0; ys[-1] = H
rs = r * s
a = np.linspace(0, 2 * np.pi, SEG + 1)
V, UV, F, N = [], [], [], []
slope = np.gradient(rs, ys)   # the profile's lean: a wall's normal points out, a shoulder's up or down
for b in range(BANDS):
    n = np.array([1.0, -slope[b]]); n /= np.linalg.norm(n)
    for j in range(SEG + 1):
        V.append([rs[b] * np.sin(a[j]), ys[b], rs[b] * np.cos(a[j])]); UV.append([j / SEG, (b + 0.5) / BANDS])
        N.append([n[0] * np.sin(a[j]), n[1], n[0] * np.cos(a[j])])
for b in range(BANDS - 1):
    for j in range(SEG):
        p, q = b * (SEG + 1) + j, (b + 1) * (SEG + 1) + j
        F += [[p, p + 1, q + 1], [p, q + 1, q]]
top = len(V); V.append([0, H, 0]); UV.append([0.5, (BANDS - 0.5) / BANDS]); N.append([0, 1, 0])
bot = len(V); V.append([0, 0, 0]); UV.append([0.5, 0.5 / BANDS]); N.append([0, -1, 0])
for j in range(SEG):
    p = (BANDS - 1) * (SEG + 1) + j; F.append([p, p + 1, top])
    F.append([j + 1, j, bot])
img = np.zeros((BANDS, 4, 4), np.uint8)
img[:, :, :3] = (np.clip(c[::-1], 0, 1) * 255).astype(np.uint8)[:, None, :]
img[:, :, 3] = np.where(glass[::-1], 128, 255)[:, None]
mat = trimesh.visual.material.PBRMaterial(baseColorTexture=Image.fromarray(img, 'RGBA'), metallicFactor=0.0, roughnessFactor=0.6, alphaMode='OPAQUE')
out = trimesh.Trimesh(vertices=np.array(V), faces=np.array(F), vertex_normals=np.array(N), visual=trimesh.visual.TextureVisuals(uv=np.array(UV), material=mat), process=False)
out.export(dst, include_normals=True)
regions = [{'alpha': 1.0, 'mean': np.round(c[~glass].mean(axis=0), 4).tolist(), 'share': round(float((~glass).mean()), 3)},
           {'alpha': 0.5, 'mean': np.round(c[glass].mean(axis=0), 4).tolist(), 'share': round(float(glass.mean()), 3)}]
json.dump({'regions': regions}, open(dst[:-4] + '.regions.json', 'w'))
print(f'{src.split("/")[-1]}: turned, {BANDS} bands x {SEG} sides, {len(F)} faces, widest {2 * rs.max():.3f} m, glass bands {int(glass.sum())}, flame bands start {int(np.argmax(glass))}')
