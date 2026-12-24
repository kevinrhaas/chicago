// T-4484. Paired inspection of the emitted street mesh and its furniture.
// Run in chicago/4d. BASELINE_4D needs the old city, streets.glb and furniture.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
const {chromium} = createRequire(import.meta.url)('playwright');
const [out, previous] = process.argv.slice(2);
if (!out || !previous) throw Error('Usage: node pairs.mjs OUT BASELINE_4D');
mkdirSync(out, {recursive:true});

// T-4509. Keep both positions of the Lake Street hydrant in the same frame.
const corners = process.argv.includes('--corners');
const cameras = corners ? {
  'hydrant.0049': [80.38,-114.28,80.38,-102.78],
  'hydrant.0071': [-508.23,-1191.35,-512.53,-1191.41],
  'hydrant.0072': [64.95,1272.10,60.65,1272.01],
  'hydrant.0073': [61.35,1445.51,57.05,1445.41],
  'hydrant.0074': [-20.04,1891.67,-19.97,1887.37],
  'hydrant.0075': [-63.71,1707.41,-63.72,1711.71],
  'firebox.272': [-2314.84,-555.13,-2318.27,-557.70],
} : {
  49: [-756.39,-4399.57,-752.64,-4400.64],
  51: [-1369.50,-4789.90,-1365.78,-4791.08],
  156: [-441.20,2212.58,-437.32,2212.99],
  173: [-443.95,3497.12,-440.91,3494.67],
  182: [-841.48,2705.52,-844.45,2702.98],
  327: [104.14,-3217.45,106.52,-3214.35],
  Adams: [-2741,-853,-2735,-855],
  Washington: [-2915,-370,-2909,-368],
  Randolph: [-1259,-261,-1253,-259],
};
const sites = Object.values(cameras);
const scoped = new Set(['data/context/1871.json', 'data/context/1871/streets.glb', 'data/street_furniture/1871.json']);
const server = createServer((req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost').pathname;
    if (url === '/') {
      res.setHeader('Content-Type','text/html');
      return res.end('<!DOCTYPE html><script type=importmap>{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>');
    }
    const old = url.startsWith('/old/');
    const file = url.slice(old ? 5 : 1);
    const root = old && scoped.has(file) ? path.resolve(previous) : process.cwd();
    const full = path.resolve(root,file);
    if (!full.startsWith(root + '/')) throw Error('Bad path');
    let bytes = readFileSync(full);
    if (file === 'data/street_furniture/1871.json') {
      const doc = JSON.parse(bytes);
      doc.items = doc.items.filter(it => sites.some(([e,n]) => Math.hypot(e-it.e,n-it.n) < 40));
      bytes = JSON.stringify(doc);
    } else if (file === 'data/context/1871.json') {
      const {target_date, walk_surfaces, surface_heights_m, streets} = JSON.parse(bytes);
      const keep = ({a,b}) => sites.some(([e,n]) =>
        e >= Math.min(a[0],b[0])-60 && e <= Math.max(a[0],b[0])+60 &&
        n >= Math.min(a[1],b[1])-60 && n <= Math.max(a[1],b[1])+60);
      bytes = JSON.stringify({target_date, walk_surfaces: walk_surfaces.filter(keep), surface_heights_m, streets: streets.filter(keep)});
    }
    const mime = {'.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.png':'image/png'};
    res.setHeader('Content-Type',mime[path.extname(full)] ?? 'application/octet-stream');
    res.end(bytes);
  } catch (e) {
    console.error('Missing', req.url, e.message);
    res.writeHead(404);res.end();
  }
});
await new Promise(done => server.listen(0,'127.0.0.1',done));
const browser = await chromium.launch({executablePath:process.env.PW_EXECUTABLE,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
  for (const phase of ['before','after']) {
    const page = await browser.newPage();
    page.on('console',msg => { if (msg.type()!=='warning') console.log(msg.text()); });
    await page.exposeFunction('save', (name,src) => {
      if (!Object.keys(cameras).some(id => name==='full-'+id || name==='light-'+id)) throw Error(name);
      writeFileSync(path.join(out,name+'-'+phase+'.jpg'),Buffer.from(src.split(',')[1],'base64'));
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/?assets=/assets/');
    await page.evaluate(async ({phase,cameras,corners}) => {
      const T = await import('three');
      const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
      const {mergeGeometries} = await import('three/addons/utils/BufferGeometryUtils.js');
      const {createStreetFurniture} = await import('/renderers/web/js/street-furniture.js');
      const {dressStreetSurfaces, STREET_DECAL_ORDER} = await import('/renderers/web/js/street-surfaces-1871.js');
      const dataBase = new URL(phase==='before'?'/old/data/':'/data/',location.href);
      const doc = await (await fetch(new URL('context/1871.json',dataBase))).json();
      if (doc.target_date !== '1871-10-08') throw Error(doc.target_date);
      const rings = await (await fetch('/data/context/1871/detail-rings.json')).json();
      const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
      renderer.toneMapping = T.ACESFilmicToneMapping;
      const loader = new GLTFLoader();
      const roads = (await loader.loadAsync(new URL('context/1871/streets.glb',dataBase).href)).scene;
      roads.updateMatrixWorld(true);
      // Use the same layer/material batching order as city-context.js. Skip only cells out of range.
      const batches = new Map();
      roads.traverse(o => {
        if (!o.isMesh) return;
        const layer = o.userData.layer ?? o.parent.userData.layer;
        if (STREET_DECAL_ORDER[layer] == null) return;
        const box = new T.Box3().setFromObject(o);
        if (!Object.values(cameras).some(([e,n]) => box.distanceToPoint(new T.Vector3(e,3.38,-n)) < 60)) return;
        const key = o.material.uuid+':'+layer;
        if (!batches.has(key)) batches.set(key,{material:o.material,layer,parts:[]});
        batches.get(key).parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
      });
      for (const detail of ['full','light']) {
        const light = detail==='light', w = light ? 390 : 1280, h = light ? 780 : 800;
        renderer.setSize(w,h);
        const scene = new T.Scene();
        scene.background = new T.Color(0xdbe5e9);
        scene.add(new T.HemisphereLight(0xdfe8f0,0x898370,1.88));
        const sun = new T.DirectionalLight(0xffefcf,2.2);
        sun.position.set(-.6,.72,.4);
        const ground = new T.Mesh(new T.PlaneGeometry(180,180), new T.MeshStandardMaterial({color:0x887b48}));
        ground.rotation.x = -Math.PI/2;
        scene.add(sun,ground);
        const meshes = [...batches.values()].map(({material,parts,layer}) => {
          const mesh = new T.Mesh(mergeGeometries(parts,false),material.clone());
          mesh.userData.layers = [layer];
          return mesh;
        });
        const surfaces = dressStreetSurfaces(meshes,{walkSurfaces:doc.walk_surfaces,
          heights:doc.surface_heights_m,detail,rings,streets:doc.streets});
        const walks = meshes.filter(m => m.userData.layers.includes('walks'));
        if (walks.length !== 1 || walks[0].material.depthWrite || walks[0].renderOrder !== STREET_DECAL_ORDER.walks)
          throw Error('The walks must resolve as one decal batch');
        const terrain = {surfaceHeight:()=>3.2,isWater:()=>false};
        const problems = [];
        const furniture = await createStreetFurniture({dataBase,sceneId:'1871',terrain,detail,problems});
        if (problems.length) throw Error(problems.join(', '));
        if (corners) {
          for (const id of Object.keys(cameras)) {
            const present = furniture.records.some(r => r.id===id);
            if (present !== (phase==='after' || id==='hydrant.0049')) throw Error('unexpected placement '+id);
          }
        } else {
          const count = furniture.records.filter(r => r.kind==='fire_alarm_box' && cameras[r.box]).length;
          if (count !== (phase==='before'?0:6)) throw Error('unexpected station count '+count);
        }
        scene.add(...meshes,...surfaces.meshes,furniture.group);
        const camera = new T.PerspectiveCamera(light?64:54,w/h,.1,40);
        // Wait for the asynchronous ground-detail photographs, before the first frame is saved.
        await new Promise(resolve => { T.DefaultLoadingManager.onLoad=resolve; new T.FileLoader().load('/data/context/1871/detail-rings.json'); });
        for (const [name,[e,n,x,y]] of Object.entries(cameras)) {
          ground.position.set(e,3.197,-n);
          camera.position.set(e,4.88,-n);
          const aim = corners ? (name.startsWith('hydrant') ? 3.85 : 4.19) : (Number.isFinite(+name) ? 4.19 : 3.23);
          camera.lookAt(x,aim,-y);
          camera.updateMatrixWorld();
          furniture.update(0,camera);
          renderer.render(scene,camera);
          await window.save(detail+'-'+name,renderer.domElement.toDataURL('image/jpeg',.93));
          console.log(phase,detail,name,'OK');
        }
      }
    },{phase,cameras,corners});
    await page.close();
  }
} finally {await browser.close();server.close();}
