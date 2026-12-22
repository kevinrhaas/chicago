"""Moving level strips, control for the 1871 photographed detail layer."""
from pathlib import Path
from PIL import Image
import json,math
import numpy as np
D=Path(__file__).parent
out=[]
for row in json.loads((D/'circuit.json').read_text())['results']:
    site=row['site']
    name,repeat,strength=('wood',2.,.55) if site=='state-bridge' else ('dirt',1.3,.5 if site=='dekoven' else .3)
    tile=Image.open(f'assets/textures/photo_1871_cc0/detail/{name}_detail.jpg').convert('L')
    full=row['tier']=='full'
    w,h,fov=(192,108,60) if full else (90,195,68)
    F=h*.5/math.tan(math.radians(fov/2))
    # Screen row 0 at the horizon. Compare the same floor points across adjacent frames.
    Y,X=np.mgrid[int(h*.09):h//2,0:w]
    z=F*1.65/(Y+.5)
    ratio=z/(z+1.45/15)
    px=(X+.5-w/2)*ratio+w/2-.5
    py=(Y+.5)*ratio-.5-Y.min()
    i=np.floor(px).astype(int).clip(0,w-2)
    j=np.floor(py).astype(int).clip(0,len(Y)-2)
    x,y=px-i,py-j
    mip=np.log2((z/F)*tile.width/repeat).round().astype(int).clip(0,8)
    tex=[np.asarray(tile.resize((tile.width>>k,tile.width>>k),Image.Resampling.BOX),float) for k in range(9)]
    errors=[]
    for f in range(3):
        u,v=((X+.5-w/2)*z/F/repeat)%1,((z+1.45*f/15)/repeat)%1
        g=np.empty_like(z)
        for k in np.unique(mip):
            a=tex[k]
            m=mip==k
            g[m]=a[(v[m]*len(a)).astype(int),(u[m]*len(a)).astype(int)]
        g=(1+(g/255-.5)*2*strength).clip(.4,1.6)*(144 if row['oneMetreShadowEN'] else 78)
        if f:
            interp=(1-x)*((1-y)*last[j,i]+y*last[j+1,i])+x*((1-y)*last[j,i+1]+y*last[j+1,i+1])
            errors.extend(abs(g-interp)[2:,2:-2].ravel())
        last=g
    out.append(dict(site=site,time=row['hhmm'],tier=row['tier'],tile=name,p95=round(float(np.percentile(errors,95)),3)))
print(out)
(D/'detail.json').write_text(json.dumps(out,indent=2)+'\n')
