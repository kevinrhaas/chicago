#!/usr/bin/env python3
"""AI 3D batch on our own Spot L4 (owner, 2026-12-18: "let's proceed").

Reads jobs.json ({"jobs": [{"name", "image_url", "height_m"}]}), and for each job:
cut the background out (rembg isnet-general-use), run TRELLIS.2 (MIT, microsoft/TRELLIS.2-4B,
fixed seed), export a GLB at about 60k triangles with 2048 textures. Polishing (loose bits,
museum height, slimming) runs afterwards on the GitHub runner, the same as for fal's output.

    python run_trellis.py jobs.json OUTDIR
"""
import io, json, os, sys, time, urllib.request
os.environ.setdefault('OPENCV_IO_ENABLE_OPENEXR', '1')
os.environ.setdefault('PYTORCH_CUDA_ALLOC_CONF', 'expandable_segments:True')
import numpy as np, torch
from PIL import Image
from rembg import remove, new_session
from trellis2.pipelines import Trellis2ImageTo3DPipeline
import o_voxel

jobs = json.load(open(sys.argv[1]))['jobs']
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
seg = new_session('isnet-general-use')
# TRELLIS.2 loads its own background remover, BRIA RMBG-2.0: a gated, non-commercial model. Our
# pictures arrive already cut out (RGBA, or cut here with rembg's isnet), so a stand-in that
# returns the picture unchanged takes its place and RMBG-2.0 is never fetched.
import trellis2.pipelines.rembg as _rembg_mod
class _KeepCutout:
    def __init__(self, *a, **k): pass
    def __call__(self, img, *a, **k): return img
    def __getattr__(self, name): return lambda *a, **k: self   # .to() / .cuda() / .cpu() / .eval()
for _n in [n for n in dir(_rembg_mod) if n[:1].isupper()]: setattr(_rembg_mod, _n, _KeepCutout)
pipe = Trellis2ImageTo3DPipeline.from_pretrained('microsoft/TRELLIS.2-4B'); pipe.cuda()
receipt = []
# A machine started after one Google took back carries on: pieces already made are kept.
_prev = os.path.join(out, 'receipt.json')
if os.path.exists(_prev):
    receipt = [r for r in json.load(open(_prev)) if 'error' not in r and os.path.exists(os.path.join(out, r['name'] + '.glb'))]
_done = {r['name'] for r in receipt}

def cutout(img):
    """Background out, alpha made hard, specks dropped, centred on a square with a margin."""
    from scipy import ndimage
    rgba = remove(img.convert('RGB'), session=seg)
    a = np.array(rgba)
    m = a[..., 3] > 128
    lab, n = ndimage.label(m)
    if n > 1:
        size = ndimage.sum(m, lab, range(1, n + 1))
        m = np.isin(lab, np.where(size >= size.max() * 0.02)[0] + 1)
    a[..., 3] = np.where(m, 255, 0)
    rgba = Image.fromarray(a); rgba = rgba.crop(rgba.getchannel('A').getbbox())
    s = int(max(rgba.size) * 1.1); sq = Image.new('RGBA', (s, s))
    sq.paste(rgba, ((s - rgba.width) // 2, (s - rgba.height) // 2)); return sq

for job in jobs:
    if job['name'] in _done: continue
    t0 = time.time()
    try:
        req = urllib.request.Request(job['image_url'], headers={'User-Agent': 'chicago-4d-ai3d'})
        img = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read()))
        img.thumbnail((1536, 1536))
        # "cutout": false: the picture was cut out and checked by hand already (RGBA, square)
        cut = img.convert('RGBA') if job.get('cutout', True) is False else cutout(img)
        cut.save(os.path.join(out, job['name'] + '-cutout.png'))
        seed = job.get('seed', 1); torch.manual_seed(seed)
        def make(**kw):
            try: m = pipe.run(cut, seed=seed, **kw)[0]   # the pipeline reseeds itself unless told
            except TypeError: m = pipe.run(cut, **kw)[0]
            m.simplify(16777216); return m
        kw = {'pipeline_type': job['pipeline_type']} if job.get('pipeline_type') else {}
        try: mesh = make(**kw)
        except Exception as e:
            # a piece with fine open work (spindles, lattice) can run the L4 out of memory at the
            # cascade's top step: free what it held and make it once more at the plain 1024 step
            if 'memory' not in str(e) and 'CUDA' not in str(e): raise
            print('out of GPU memory, once more at 1024:', str(e)[:120], flush=True)
            import gc; gc.collect(); torch.cuda.empty_cache()
            kw = {'pipeline_type': '1024'}; mesh = make(**kw)
        def to_glb(remesh):
            return o_voxel.postprocess.to_glb(
                vertices=mesh.vertices, faces=mesh.faces, attr_volume=mesh.attrs, coords=mesh.coords,
                attr_layout=mesh.layout, voxel_size=mesh.voxel_size, aabb=[[-0.5] * 3, [0.5] * 3],
                decimation_target=job.get('triangles', 60000), texture_size=job.get('texture', 2048),
                remesh=remesh, remesh_band=1, remesh_project=0)
        try: glb = to_glb(job.get('remesh', True))
        except Exception as e:
            # the remesh step (CuMesh) can run the L4 out of memory on a busy surface: keep the
            # pipeline's own mesh, decimated, instead (polish.sh welds and simplifies it after)
            if 'CUDA' not in str(e) and 'memory' not in str(e): raise
            print('remesh failed, once more without it:', str(e)[:120], flush=True)
            import gc; gc.collect(); torch.cuda.empty_cache()
            glb = to_glb(False); kw = {**kw, 'remesh': False}
        path = os.path.join(out, job['name'] + '.glb'); glb.export(path, extension_webp=False)
        receipt.append({'name': job['name'], 'seconds': round(time.time() - t0), 'bytes': os.path.getsize(path),
                        'height_m': job.get('height_m'), 'image_url': job['image_url'],
                        'kind': job.get('kind'), 'seed': job.get('seed', 1), **kw})
    except Exception as e:  # one bad piece never sinks the batch
        receipt.append({'name': job['name'], 'error': str(e)[:400]})
    print(receipt[-1], flush=True)
    if len(receipt) >= 3 and all('error' in r for r in receipt):   # the same fault every time: stop, don't burn the batch
        json.dump(receipt, open(os.path.join(out, 'receipt.json'), 'w'), indent=2); sys.exit('first three pieces failed: ' + receipt[-1]['error'][:200])
    json.dump(receipt, open(os.path.join(out, 'receipt.json'), 'w'), indent=2)   # so far, for a cut-short batch
    torch.cuda.empty_cache()
json.dump(receipt, open(os.path.join(out, 'receipt.json'), 'w'), indent=2)
