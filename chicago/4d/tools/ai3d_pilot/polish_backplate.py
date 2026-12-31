# Furniture/prop polish for a wall bracket (AI 3D pilot, T-4586): a bracket drawn three-quarters on comes
# back with its round wall plate turned toward the viewer and ragged at the rim, so it cannot sit on a wall.
# This cuts everything behind CUT_FRAC of the depth (the plate and the arm's last length) and turns a new
# round plate there, flat on the back (-z), of the old plate's own width and colour, with a boss out to
# where the arm was cut. The piece must already have its back at -z (polish_turn.py). With REF (the cut-out
# picture the model was made from) the metal region's colours are lifted, channel by channel and at most
# METAL_GAIN_MAX times, to the picture's own metal: the model's brass comes back a dull olive.
# python3 polish_backplate.py in.glb out.glb [CUT_FRAC] [REF.png]
import sys, numpy as np, trimesh
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; cut_frac = float(sys.argv[3]) if len(sys.argv) > 3 else 0.2
REF = sys.argv[4] if len(sys.argv) > 4 else None
SEG, METAL_GAIN_MAX = 48, 2.2
sc = trimesh.load(src, force='scene')
geoms = list(sc.dump()) if hasattr(sc, 'dump') else [sc]
m = trimesh.util.concatenate(geoms) if len(geoms) > 1 else geoms[0]
lo, hi = m.bounds; back = lo[2]; zc = lo[2] + cut_frac * (hi[2] - lo[2])
v, f, uv = m.vertices, m.faces, m.visual.uv
behind = v[:, 2] < zc
plate = v[behind]
R = (plate[:, 1].max() - plate[:, 1].min()) / 2           # the plate's height is its true width (it was turned about the upright)
# the arm where it was cut: the vertices just in front of the cut
ring = v[(v[:, 2] >= zc) & (v[:, 2] < zc + 0.012)]
ax, ay = np.median(ring[:, 0]), np.median(ring[:, 1]); ar = float(np.clip(np.percentile(np.hypot(ring[:, 0] - ax, ring[:, 1] - ay), 80), 0.006, 0.010))
# the plate's colour: the texel of the plate vertex nearest the plate's median colour
tex = np.asarray(m.visual.material.baseColorTexture.convert('RGBA'), dtype=np.float32) / 255.0
if REF:
    ref = np.asarray(Image.open(REF).convert('RGBA'), dtype=np.float32) / 255.0
    rp = ref[ref[:, :, 3] > 0.8][:, :3]
    rmetal = rp[(rp.max(axis=1) - rp.min(axis=1) > 0.15) & (rp.mean(axis=1) > 0.2)]   # the picture's coloured, lit metal
    tm = tex[:, :, 3] > 0.75
    gain = np.clip(np.median(rmetal, axis=0) / np.maximum(np.median(tex[tm][:, :3], axis=0), 1e-3), 1.0, METAL_GAIN_MAX)
    tex = tex.copy(); tex[tm, :3] = np.clip(tex[tm, :3] * gain, 0, 1)
    m.visual.material.baseColorTexture = Image.fromarray((tex * 255).astype(np.uint8), 'RGBA')
    print('metal lifted by', np.round(gain, 2).tolist())
th, tw = tex.shape[:2]
puv = uv[behind]
px = np.clip((puv[:, 0] % 1.0) * tw, 0, tw - 1).astype(int); py = np.clip((1.0 - (puv[:, 1] % 1.0)) * th, 0, th - 1).astype(int)
pc = tex[py, px]; metal = pc[:, 3] > 0.75
med = np.median(pc[metal][:, :3], axis=0)
pick = np.where(metal)[0][np.argmin(np.abs(pc[metal][:, :3] - med).sum(axis=1))]
kuv = puv[pick]
keep = ~behind[f].all(axis=1)
m.update_faces(keep); m.remove_unreferenced_vertices()
# the new plate, turned in smooth strips (each strip shades as one curve; a strip's end is a hard edge):
# the rim's wall, then a moulded rim, a dished field and a trumpet rising to the pipe, then the pipe out
# to where the arm was cut
d = zc - back; pr = ar * 1.15; r0 = R * 0.78
trumpet = [(r0 - (r0 - pr) * t, 0.010 + 0.026 * t ** 3) for t in np.linspace(0, 1, 13)[1:]]
strips = [[(R, 0.0), (R, 0.006)],
          [(R, 0.006), (R * 0.985, 0.0095), (R * 0.95, 0.0115), (R * 0.9, 0.012), (R * 0.84, 0.0112), (r0, 0.010)] + trumpet,
          [(pr, 0.036), (pr, d + 0.004)]]
a = np.linspace(0, 2 * np.pi, SEG + 1)
V, F, N = [], [], []
for strip in strips:
    p = np.array(strip); t = np.gradient(p, axis=0); n = np.stack([t[:, 1], -t[:, 0]], axis=1); n /= np.linalg.norm(n, axis=1)[:, None]
    base = len(V)
    for (r, z), (nr, nz) in zip(strip, n):
        for j in range(SEG + 1):
            V.append([ax + r * np.cos(a[j]), ay + r * np.sin(a[j]), back + z]); N.append([nr * np.cos(a[j]), nr * np.sin(a[j]), nz])
    for b in range(len(strip) - 1):
        for j in range(SEG):
            p_, q = base + b * (SEG + 1) + j, base + (b + 1) * (SEG + 1) + j
            F += [[p_, p_ + 1, q + 1], [p_, q + 1, q]]
ring0 = len(V)
for j in range(SEG + 1): V.append([ax + pr * np.cos(a[j]), ay + pr * np.sin(a[j]), back + d + 0.004]); N.append([0, 0, 1])
cap = len(V); V.append([ax, ay, back + d + 0.004]); N.append([0, 0, 1])
for j in range(SEG): F.append([ring0 + j, ring0 + j + 1, cap])
new = trimesh.Trimesh(vertices=np.array(V), faces=np.array(F), vertex_normals=np.array(N), visual=trimesh.visual.TextureVisuals(uv=np.tile(kuv, (len(V), 1)), material=m.visual.material), process=False)
m.vertex_normals = np.array(m.vertex_normals)   # the kept piece shades as it did; the plate by its own profile
out = trimesh.util.concatenate([m, new])
out.visual.material = m.visual.material
lo, hi = out.bounds
out.apply_translation([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
out.export(dst, include_normals=True)
print(f'{src.split("/")[-1]}: plate re-turned, radius {R:.3f} m at ({ax:.3f}, {ay:.3f}), arm radius {ar:.3f}, size {np.round(out.extents, 3).tolist()} m, {len(out.faces)} faces')
