# Furniture/prop polish (AI 3D pilot, T-4586): turn a polished piece about its upright axis, so a wall
# piece drawn side-on has its back at -z as lamp-draw.mjs hangs it, then centre it again on the floor.
# python3 polish_turn.py in.glb out.glb DEGREES
import sys, numpy as np, trimesh
src, dst, deg = sys.argv[1], sys.argv[2], float(sys.argv[3])
sc = trimesh.load(src, force='scene')
geoms = list(sc.dump()) if hasattr(sc, 'dump') else [sc]
m = trimesh.util.concatenate(geoms) if len(geoms) > 1 else geoms[0]
m.apply_transform(trimesh.transformations.rotation_matrix(np.radians(deg), [0, 1, 0]))
lo, hi = m.bounds
m.apply_translation([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
m.export(dst, include_normals=True)
print(f'{src.split("/")[-1]}: turned {deg:g} deg, size {np.round(m.extents, 3).tolist()} m')
