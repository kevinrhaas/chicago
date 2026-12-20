# Polish step 1c: colour regions, so a room can re-colour a generated piece.
# python3 polish_regions.py in.glb out.glb [K=2]
# The base colour's texels the mesh uses are split into K colour groups (k-means in Lab, on
# chroma and lightness), and the group is written into the base colour's alpha: the darkest
# group 1.0 (usually the frame: wood or iron, kept as photographed), the others 0.5 and 0.0
# in order of chroma (cloth first). The piece stays OPAQUE, so the alpha is never drawn; the page
# reads it to tint a region (furniture-draw.mjs). Each group's mean sRGB colour goes in the
# material's extras (regions: [{alpha, mean}]), which the page divides a wanted colour by.
import sys, json, numpy as np, trimesh
from PIL import Image
from scipy.cluster.vq import kmeans2
src, dst = sys.argv[1], sys.argv[2]; K = int(sys.argv[3]) if len(sys.argv) > 3 else 2
sc = trimesh.load(src, force='scene')
name, m = next(iter(sc.geometry.items()))
mat = m.visual.material; tex = mat.baseColorTexture.convert('RGBA'); W, H = tex.size
img = np.array(tex).astype(np.float32) / 255
# the texels the mesh uses: rasterise UV triangles coarsely (a 256 grid is enough for a mask of use)
uv = m.visual.uv; G = 256
used = np.zeros((G, G), bool)
P = np.stack([uv[:, 0] * G, (1 - uv[:, 1]) * G], 1)
for f in m.faces:
    a, b, c = P[f]; x0, x1 = int(max(0, min(a[0], b[0], c[0]))), int(min(G - 1, max(a[0], b[0], c[0])))
    y0, y1 = int(max(0, min(a[1], b[1], c[1]))), int(min(G - 1, max(a[1], b[1], c[1])))
    used[y0:y1 + 1, x0:x1 + 1] = True
usedF = np.array(Image.fromarray(used.astype(np.uint8) * 255).resize((W, H), Image.NEAREST)) > 0
def lab(rgb):
    c = np.where(rgb > 0.04045, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    X = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]])
    X = X / np.array([0.9505, 1.0, 1.089])
    f = np.where(X > 0.008856, np.cbrt(X), 7.787 * X + 16 / 116)
    return np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], 1)
px = img[usedF][:, :3]
rng = np.random.default_rng(1); sample = px[rng.choice(len(px), min(60000, len(px)), replace=False)]
L = lab(sample); feat = np.stack([L[:, 0] * 0.5, L[:, 1], L[:, 2]], 1)   # chroma counts double lightness
cent, _ = kmeans2(feat, K, seed=1, minit='++')
allL = lab(img[..., :3].reshape(-1, 3)); allF = np.stack([allL[:, 0] * 0.5, allL[:, 1], allL[:, 2]], 1)
lab_ix = np.argmin(((allF[:, None, :] - cent[None]) ** 2).sum(-1), 1).reshape(H, W)
chroma = np.hypot(cent[:, 1], cent[:, 2]); light = cent[:, 0]
order = sorted(range(K), key=lambda i: (light[i] + chroma[i]))   # darkest, least coloured first: the frame
alphas = [1.0, 0.5, 0.0][:K]
amap = np.zeros((H, W), np.float32); regions = []
for rank, i in enumerate(order):
    sel = lab_ix == i
    amap[sel] = alphas[rank]
    mean = img[sel & usedF][:, :3].mean(0) if (sel & usedF).any() else np.zeros(3)
    regions.append({'alpha': alphas[rank], 'mean': [round(float(v), 4) for v in mean], 'share': round(float((sel & usedF).sum() / max(1, usedF.sum())), 3)})
from scipy import ndimage
amap = ndimage.median_filter(amap, size=3)   # no speckle at a region's edge
img[..., 3] = amap
mat.baseColorTexture = Image.fromarray((img.clip(0, 1) * 255).astype(np.uint8), 'RGBA')
mat.alphaMode = 'OPAQUE'
sc.metadata.setdefault('extras', {})
print(json.dumps({'regions': regions}))
json.dump({'regions': regions}, open(dst + '.regions.json', 'w'))
sc.export(dst)
