# Furniture/prop polish, step 1 (AI 3D pilot): loose bits off, floor, museum height.
# python3 islands.py in.glb out.glb height_m [keep_frac]
# Drop loose bits, stand the piece on the floor centred, scale to the museum's catalogued height.
import sys, numpy as np, trimesh
src, dst, H = sys.argv[1], sys.argv[2], float(sys.argv[3]); frac = float(sys.argv[4]) if len(sys.argv) > 4 else 0.01
sc = trimesh.load(src, force='scene')
geoms = list(sc.dump()) if hasattr(sc, 'dump') else [sc]
m = trimesh.util.concatenate(geoms) if len(geoms) > 1 else geoms[0]
before = len(m.faces)
pos = trimesh.Trimesh(vertices=m.vertices.copy(), faces=m.faces.copy(), process=False)
pos.merge_vertices(merge_tex=True, merge_norm=True)
lab = trimesh.graph.connected_component_labels(pos.face_adjacency, node_count=len(pos.faces))
area = np.bincount(lab, weights=pos.area_faces)
keep = area >= area.max() * frac
mask = keep[lab]
m.update_faces(mask); m.remove_unreferenced_vertices()
lo, hi = m.bounds; s = H / (hi[1] - lo[1])
m.apply_translation([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2]); m.apply_scale(s)
m.export(dst)
print(f'{src.split("/")[-1]}: {before} -> {len(m.faces)} faces, islands {len(area)} -> {int(keep.sum())}, size {np.round(m.extents,2).tolist()} m')
