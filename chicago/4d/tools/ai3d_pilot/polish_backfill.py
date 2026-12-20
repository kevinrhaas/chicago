# Polish step 1b: guessed backs and false metal.
# python3 backfill.py in.glb out.glb [--metal]
# TRELLIS.2 guesses the side the photo never saw; it often comes out near-black, and wood or cloth
# often comes out partly metallic (black under a dim room's light). Without --metal the metal
# channel is zeroed. Every dark texel on a face turned away from the camera (+Z is the photo's
# view) takes the colour of the nearest surface texel on the mirrored point (z -> -z) that the
# photo did see, so a sofa's back gets its own cloth and frame instead of black.
import sys, numpy as np, trimesh
from PIL import Image
from scipy.spatial import cKDTree
src, dst = sys.argv[1], sys.argv[2]; metal = '--metal' in sys.argv
sc = trimesh.load(src, force='scene')
assert len(sc.geometry) == 1, 'one mesh expected'
name, m = next(iter(sc.geometry.items()))
mat = m.visual.material; uv = m.visual.uv
tex = mat.baseColorTexture.convert('RGBA'); T = 1024
if tex.size[0] > T: tex = tex.resize((T, T), Image.LANCZOS)
W, H = tex.size; img = np.array(tex).astype(np.float32)
# rasterise every face into texel space: texel -> (face, barycentric)
F = m.faces; V = m.vertices; N = m.face_normals
UVp = np.stack([uv[:, 0] * W, (1 - uv[:, 1]) * H], 1)
tx_face = -np.ones((H, W), np.int32); tx_pos = np.zeros((H, W, 3), np.float32)
for f in range(len(F)):
    a, b, c = UVp[F[f]]
    x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(W - 1, np.ceil(max(a[0], b[0], c[0]))))
    y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(H - 1, np.ceil(max(a[1], b[1], c[1]))))
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
    l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
    l3 = 1 - l1 - l2; e = -0.02
    ins = (l1 >= e) & (l2 >= e) & (l3 >= e)
    if not ins.any(): continue
    yy, xx = (ys[ins] - .5).astype(int), (xs[ins] - .5).astype(int)
    tx_face[yy, xx] = f
    tx_pos[yy, xx] = l1[ins, None] * V[F[f][0]] + l2[ins, None] * V[F[f][1]] + l3[ins, None] * V[F[f][2]]
used = tx_face >= 0
nz = np.where(used, N[np.maximum(tx_face, 0)][..., 2], 0)
lum = img[..., :3].max(-1) / 255
seen = used & (nz > 0.25) & (lum > 0.12)
back = used & (nz < -0.1) & (lum < 0.18)
cz = (m.bounds[0][2] + m.bounds[1][2]) / 2
if seen.sum() > 100 and back.any():
    tree = cKDTree(tx_pos[seen]); cols = img[seen][:, :3]
    q = tx_pos[back].copy(); q[:, 2] = 2 * cz - q[:, 2]
    _, k = tree.query(q, k=4)
    img[back, :3] = np.median(cols[k], axis=1) * 0.85   # a touch darker: the back is in its own shade
print(f'{src.split("/")[-1]}: texels used {used.mean():.2f}, back dark refilled {back.sum()}, metal {"kept" if metal else "zeroed"}')
mat.baseColorTexture = Image.fromarray(img.clip(0, 255).astype(np.uint8))
if not metal and mat.metallicRoughnessTexture is not None:
    mr = np.array(mat.metallicRoughnessTexture.convert('RGB')); mr[..., 2] = 0
    rough = mr[..., 1].astype(np.float32); mr[..., 1] = np.clip(rough, 140, 255).astype(np.uint8)   # no mirror gloss on wood or cloth
    mat.metallicRoughnessTexture = Image.fromarray(mr).resize((W, H))
    mat.metallicFactor = 0.0
sc.export(dst)
