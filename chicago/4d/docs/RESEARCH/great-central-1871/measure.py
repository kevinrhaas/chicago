"""T-4478. Run from chicago/4d. Vertical train clearance in a local section of both GLBs."""
import json
import math
from pathlib import Path
import numpy as np
from shapely import LineString, Point, Polygon, STRtree, box, polygons


def read(path):
    return json.loads(Path(path).read_text())


def triangles(path):
    b = Path(path).read_bytes()
    length = int.from_bytes(b[12:16], 'little')
    doc = json.loads(b[20:20+length])
    assert len(doc['nodes']) == 1 and set(doc['nodes'][0]).isdisjoint({'translation','scale','rotation','matrix'})

    def attr(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        dtype = {5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
        k = 3 if a['type']=='VEC3' else 1
        size = np.dtype(dtype).itemsize
        return np.ndarray((a['count'],k), dtype=dtype, buffer=b,
                          offset=28+length+v.get('byteOffset',0)+a.get('byteOffset',0),
                          strides=(v.get('byteStride',size*k),size))

    return np.vstack([attr(p['attributes']['POSITION'])[attr(p['indices']).reshape(-1,3)]
                      for p in doc['meshes'][0]['primitives']])


def local(points):
    # glTF +x is the building's east, -z its north.
    r = math.radians(base['rotation_deg'])
    c,s = math.cos(r), math.sin(r)
    return (np.array(points)-[base['local_e'],base['local_n']]) @ [[c,s],[-s,c]]


base = read('data/sidecars/1871/great_central_depot_1871.json')['placement']
other = read('data/sidecars/1871/great_central_depot_passenger_house_1871.json')['placement']
assert base['rotation_deg']==other['rotation_deg']
print('Passenger house SW in shed frame', local([other['local_e'],other['local_n']]))
rail = read('data/railway/1871.json')
trains = read('data/transport/trains_1871.json')
stock = trains['stock']
stock.pop("doc", None)
half = max(v['width_m'] for v in stock.values())/2
high = max(v['height_m'] for v in stock.values())
records = {t['id']:t for t in rail['tracks']}
hf = read('data/terrain/epochs/e1871_prefire/heightfield.json')
level = np.fromfile('data/terrain/epochs/e1871_prefire/heightfield.bin',dtype='<i2').reshape(hf['rows'],hf['cols'])
level = level*hf['scale']+hf['offset']


def terrain(e,n):
    u,v=(e-hf['origin_e'])/hf['cell_m'],(n-hf['origin_n'])/hf['cell_m']
    i,j=int(u),int(v)
    return np.array([j+1-v,v-j]) @ level[j:j+2,i:i+2] @ [i+1-u,u-i]


ground = terrain(base['local_e'],base['local_n'])
print('Ground, ballast, tie and rail elevations',ground,
      ground+rail['ballast']['lift_m'],ground+rail['ballast']['lift_m']+rail['ties']['exposed_m'],
      ground+rail['ballast']['lift_m']+rail['ties']['exposed_m']+rail['rail']['height_m'])
# The renderer draws up to 120 mm of a nominal 150 mm tie. The rail
# rests on its exposed top, above the cinders between successive ties.
bed = ground + rail['ballast']['lift_m']
seat = bed + rail['ties']['exposed_m']
assert seat - min(rail['ties']['depth_m'], .12) < bed < seat
assert np.isclose(seat - bed, .025)
rail_names=['ic_main_w']+[f'ic_shed_{i}' for i in range(2,7)]
for tier in ['', '.light']:
    path='assets/gltf/great_central_depot_1871__depot_1856_1871'+tier+'.glb'
    mesh=triangles(path)
    # Conservative triangle bounding boxes, including mouldings. Test wall depth plus 0.4 m each side.
    mn,mx = mesh.min(axis=1),mesh.max(axis=1)
    def clear(x0,x1):
        overlap=(mn[:,0]<=x1)&(mx[:,0]>=x0)&(mx[:,2]>=-1.6)&(mn[:,2]<=.4)&(mx[:,1]>.01)
        return mn[overlap,1].min()
    print(path,'pedestrian centreline clear height',clear(34.09,34.11))
    assert clear(34.09,34.11)>3.2
    entrances = [(2.65,14.15), (18.8,31.8), (36.45,47.95)]
    for route, tid in enumerate(rail_names):
        t = records[tid]
        xy=local(t['centreline_local_m'])
        i, = np.nonzero((xy[:-1,1]<0)&(xy[1:,1]>=0))[0]
        a,b=xy[i:i+2]
        x=a[0]-a[1]*(b[0]-a[0])/(b[1]-a[1])
        # Include both ends of the longest car as it passes the screen.
        span=max(v['length_m'] for v in stock.values())
        relevant=xy[np.abs(xy[:,1])<=span+4,0]
        assert np.ptp(relevant)<.02
        left,right = entrances[route // 2]
        assert left < min(relevant) - half and max(relevant) + half < right
        assert np.allclose(t['top_of_rail_m'][i:i+2], seat + rail['rail']['height_m'], atol=.001)
        lowest=clear(min(relevant)-half,max(relevant)+half)
        extra=lowest-(max(t['top_of_rail_m'][i:i+2])-ground+high)
        assert extra>0
        print(tid,'centre %.3f, conservative clearance %.3f'%(x,extra))

for n in (-1000,-700,-400):
    print('N',n)
    for tid in ('ic_main_w','ic_main_e'):
        rec=records[tid]
        points=np.array(rec['centreline_local_m'])
        ix, = np.nonzero((points[:-1,1]<n)&(points[1:,1]>=n))[0]
        e=np.interp(n,points[ix:ix+2,1],points[ix:ix+2,0])
        assert abs(terrain(e,n) - (3.2 if n==-400 else -3.0)) < .001
        assert abs(rec['top_of_rail_m'][ix] - (3.349 if n==-400 else 3.499)) < .001
        print(tid, 'easting %.3f, terrain %.3f, rail %.3f'%(e,terrain(e,n),rec['top_of_rail_m'][ix]))

# The two continuous mains have no authored crossover within this window.
# Compare their separation on shared northings, independent of vertex sampling.
northings=np.arange(-680.,-320.)
centres=[]
for name in ('ic_main_w','ic_main_e'):
    pts=np.array(records[name]['centreline_local_m'])
    pts=pts[(pts[:,1]>-700)&(pts[:,1]<-300)]
    assert np.all(np.diff(pts[:,1])>0)
    centres.append(np.interp(northings,pts[:,1],pts[:,0]))
delta=centres[1]-centres[0]
print('Signed main separation min %.2f at N %.0f, crossings near'%(
      delta.min(),northings[delta.argmin()]),northings[1:][np.diff(np.sign(delta))!=0])
assert delta.min() > 2 * half, 'independent main tracks foul one another'

# A signed distance along an east-west line can overstate clearance around
# a bend. Follow both bogies of every sampled coach to include body overhang.
def coach_footprints(axis):
    coach = stock['coach']
    length = coach['length_m']
    pts = np.array(axis.coords)
    cumulative = np.r_[0., np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]

    def sample(s):
        return np.column_stack([np.interp(s, cumulative, pts[:, i]) for i in range(2)])

    stations = np.arange(0., cumulative[-1], .25)
    head = sample(stations + .28 * length)
    tail = sample(stations - .28 * length)
    centres = (head + tail) / 2
    keep = (centres[:, 1] >= -580) & (centres[:, 1] <= -354)
    direction = (head - tail)[keep]
    direction /= np.linalg.norm(direction, axis=1)[:, None]
    normal = direction[:, ::-1] * [-1., 1.]
    return polygons(np.stack([
        centres[keep] + x * direction * length / 2 + y * normal * coach['width_m'] / 2
        for x, y in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    ], axis=1))


window = box(1200, -680, 1400, -321)
west, east = [LineString(records[tid]['centreline_local_m']).intersection(window)
              for tid in ('ic_main_w', 'ic_main_e')]
assert west.distance(east) > 3.5
east_sweep = STRtree(coach_footprints(east))
gap = east_sweep.query_nearest(coach_footprints(west), return_distance=True)[1].min()
print('Main axis clearance %.3f m, sampled coach gap %.3f m' % (west.distance(east), gap))
assert gap > .4

# The eastern main is clear even if this run's timetable uses the west main.
parked = []
for car in trains['standing']:
    if car['track'] != 'ic_east_3' or car['n'] > -315:
        continue
    centre = np.array([car['e'], car['n']])
    body = stock[car['kind']]
    axis = np.subtract(car['yaw_to'], car['yaw_from'])
    axis = axis / np.linalg.norm(axis)
    normal = axis[::-1] * [-1., 1.]
    parked.append(polygons([centre + x * axis * body['length_m'] / 2 + y * normal * body['width_m'] / 2
                            for x, y in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]))
gap = east_sweep.query_nearest(parked, return_distance=True)[1].min()
print('Parked car gap %.3f m' % gap)
assert gap > 1.

# Register the existing shanty through the very same Corlies camera.
lm=read('data/landmarks/1871.json')
hut=next(v for v in lm['landmarks'] if v['id']=='ic_yard_switch_shanty_1871')
camera=read('data/reference_views/great_central_depot_1871/loc_stereo_1s01449.json')
x,y=local([hut['e'],hut['n']])-camera['eye'][:2]
theta=math.atan2(x,y)-math.radians(camera['yaw_deg'])
print('Shanty centre projected x %.1f in a %d px view'%(
      camera['principal_px'][0]+camera['focal_px']*math.tan(theta),camera['image_px'][0]))

# Sensitivity only. Back-project an approximate hut sill at grade into today's model.
def back_project(px,py):
    x0,y0,h=camera['eye']
    cx,cy=camera['principal_px']
    d=h*camera['focal_px']/(py-cy)
    off=(px-cx)*d/camera['focal_px']
    r=math.radians(camera['yaw_deg'])
    return [x0+off*math.cos(r)+d*math.sin(r),y0-off*math.sin(r)+d*math.cos(r)]


def dist2line(point,points):
    a=points[:-1]
    b=points[1:]-a
    t=((point-a)*b).sum(axis=1)/np.maximum((b*b).sum(axis=1),1e-10)
    return np.linalg.norm(point-(a+np.clip(t,0,1)[:,None]*b),axis=1).min()


for row in [538,542,546]:
    centre=back_project(752,row)
    d,tid=min((dist2line(centre,local(records[k]['centreline_local_m'])),k) for k in rail_names)
    print('Hut sill row %d, estimated local centre (%.2f,%.2f), %.2f m from %s'%(row,*centre,d,tid))


# Register the front without altering the primary catalogued camera. These
# are the three photographed crowns, read on the 1400 × 966 crop, left to right.
assert all(read(f'data/sidecars/1871/{name}.json')['target_date'] == '1871-10-08'
           for name in ('great_central_depot_1871', 'great_central_depot_passenger_house_1871'))
assert np.allclose(local([other['local_e'], other['local_n']]), [-30., 22.], atol=.002)
marks = {v['id']: v for v in lm['landmarks']}
coal = Polygon(local(marks['ic_yard_coal_stage_1871']['pts']))
tank = Polygon(local(marks['ic_yard_water_tank_1871']['pts']))
print('Original camera in coal-stage plan bounds:', coal.contains(Point(camera['eye'][:2])))
yard = {**camera, **read(Path(__file__).with_name('yard-camera.json'))}
assert yard['eye'][2] == camera['eye'][2]
targets = np.array([[453., 355.], [749., 355.], [1001., 379.]])
crowns = np.array([[8.4, 0., 9.6], [25.3, 0., 10.2], [42.2, 0., 9.6]])


def project(points, pose):
    yaw = math.radians(pose['yaw_deg'])
    c, s = math.cos(yaw), math.sin(yaw)
    x, y, z = (np.array(points) - np.array(pose['eye'])).T
    return np.column_stack((x*c - y*s, -z)) * (pose['focal_px'] / (x*s + y*c))[:, None] + pose['principal_px']


for label, pose in [('Catalogued', camera), ('Yard', yard)]:
    errors = project(crowns, pose) - targets
    print(label, 'crown offsets px', errors.round(1).tolist(), 'small arch crown px',
          project([[34.1, 0., 3.5]], pose).round(1).tolist())
yard_errors = project(crowns, yard) - targets
assert np.linalg.norm(yard_errors, axis=1).max() < 22
assert np.linalg.norm(project([[34.1, 0., 3.5]], yard)[0] - [890.,459.]) < 18
# A camera in the gap, with a clear line of sight to the pavilion as well as all the arches.
# The triangle is the whole viewing wedge up to the screen, in plan.
eye = yard['eye'][:2]
view = Polygon([eye, (-7.4, -.6), (50.6, 0)])
axes = [LineString(local(t['centreline_local_m'])) for t in records.values() if t['line'] == 'illinois_central']
nearest = min(ax.distance(Point(eye)) for ax in axes)
print('Yard camera to track %.3f m, sightlines to coal %.3f m, to tank %.3f m' %
      (nearest, view.distance(coal), view.distance(tank)))
assert nearest >= 2 and view.distance(coal) > 0 and view.distance(tank) > 0
