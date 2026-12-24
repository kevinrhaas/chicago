// T-4478. Run from chicago/4d. Photographic camera in its city frame, yard subset.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dest, old] = process.argv.slice(2);
if (!dest) throw Error('Usage: node docs/RESEARCH/great-central-1871/assemble.mjs OUT [BASELINE_4D]');
mkdirSync(dest, {recursive:true});
const root=process.cwd();
const server=createServer((req,res)=>{
  try {
    const name=new URL(req.url,'http://localhost').pathname.slice(1);
    if(!name){
      res.writeHead(200,{'Content-Type':'text/html'});
      return res.end('<!DOCTYPE html><script type=importmap>{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>');
    }
    const relative=name.startsWith('old/')?name.slice(4):name;
    const base=name.startsWith('old/')?path.resolve(old):root;
    const file=path.resolve(base,relative);
    if(!file.startsWith(base+'/')) throw Error(name);
    if(relative==='data/railway/1871.json'){
      const doc=JSON.parse(readFileSync(file,'utf8'));
      doc.tracks=doc.tracks.filter(t=>t.line==='illinois_central');
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(doc));
    }
    res.setHeader('Content-Type',({'.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.png':'image/png'})[path.extname(file)]||'application/octet-stream');
    res.end(readFileSync(file));
  }catch {console.log('Missing '+req.url);res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({timeout:120000,executablePath:process.env.PW_EXECUTABLE, args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
  for(const before of (old?[true,false]:[false])) {
  const page=await browser.newPage();page.setDefaultTimeout(420000);
  page.on('console',m=>{if(m.type()!=='warning')console.log(m.text())});
  await page.exposeFunction('save', (name,src)=>writeFileSync(path.join(dest,name+'.jpg'),Buffer.from(src.split(',')[1],'base64')));
  await page.goto('http://127.0.0.1:'+server.address().port+'/?assets=/assets/');
  await page.evaluate(async({before})=>{
    const THREE=await import('three');
    const { GLTFLoader }=await import('three/addons/loaders/GLTFLoader.js');
    const { createRailway }=await import('/renderers/web/js/railway.js');
    const { mountTrains1871 }=await import('/renderers/web/js/trains-1871.js');
    const { createLandmarks }=await import('/renderers/web/js/landmarks.js');
    const prefix=before?'/old/':'/';
    const dataBase=new URL(prefix+'data/',location.href);
    const get=async p=>(await fetch(new URL(p,dataBase))).json();
    const id='great_central_depot_1871';
    const photo=await get('reference_views/'+id+'/loc_stereo_1s01449.json');
    const p=await get('sidecars/1871/'+id+'.json');
    const field='terrain/epochs/e1871_prefire/';
    const hf=await get(field+'heightfield.json');
    const alt=new Int16Array(await (await fetch(new URL(field+hf.bin,dataBase))).arrayBuffer());
    function surfaceHeight(e,n) {
      const a=(e-hf.origin_e)/hf.cell_m, b=(n-hf.origin_n)/hf.cell_m;
      if(a<0||b<0||a>hf.cols-1||b>hf.rows-1)return 0;
      const i=Math.min(Math.floor(a),hf.cols-2),j=Math.min(Math.floor(b),hf.rows-2),u=a-i,v=b-j;
      const h=k=>alt[k]*(1-u)+alt[k+1]*u;
      return ((1-v)*h(j*hf.cols+i)+v*h((j+1)*hf.cols+i))*hf.scale+hf.offset;
    }
    const terrain={surfaceHeight,grid:{cellM:hf.cell_m,originE:hf.origin_e,originN:hf.origin_n},isWater:(e,n)=>surfaceHeight(e,n)<0};
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(0xe8ecef);
    scene.add(new THREE.HemisphereLight(0xdfe8f0,0x8a8070,2.6));
    const sun=new THREE.DirectionalLight(0xf2f2f0,0.9);
    sun.position.set(0,75,0);scene.add(sun);
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    const loader=new GLTFLoader();
    for(const key of ['ground','water']){
      const obj=(await loader.loadAsync(prefix+'assets/'+hf.glb[key])).scene;
      obj.traverse(o=>{if(o.isMesh)o.material=new THREE.MeshStandardMaterial({color:key==='water'?0x758d97:0x988c75,side:THREE.DoubleSide})});
      scene.add(obj);
    }
    const rad=Math.PI/180;
    async function place(rec,base=prefix+'assets/gltf/',light=false) {
      const file=rec.asset.split('/').at(-1);
      const obj=(await loader.loadAsync(base+(light?file.replace('.glb','.light.glb'):file))).scene;
      const {local_e:e,local_n:n,rotation_deg:r}=rec.placement;
      obj.position.set(e,surfaceHeight(e,n),-n);
      obj.rotation.y=-r*rad;scene.add(obj);
      return obj;
    }
    console.log("terrain ready");
    const lm=await get('landmarks/1871.json');
    lm.landmarks=lm.landmarks.filter(l=>l.id!==id&&l.e>1100&&l.e<1550&&l.n>-700&&l.n<140);
    lm.grounds=lm.grounds.filter(g=>g.id==='ic_depot_grounds_1871');
    const marks=createLandmarks({doc:lm,terrain});
    scene.add(marks.group);
    console.log('yard '+JSON.stringify(marks.census));
    const problems=[];
    const railway=await createRailway({terrain,sceneId:'1871',dataBase,assetBase:new URL('/assets/',location.href),problems});
    console.log("track ready");
    const trains=await mountTrains1871({dataBase,problems});
    if(problems.length)throw Error(problems.join('\n'));
    scene.add(railway.group,trains.group);
    const piles={count:0, minBurial:Infinity, low:Infinity, high:-Infinity, missed:0};
    railway.group.traverse(o=>{
      if(o.userData.cellKind!=='railway-deck-piles')return;
      const m=new THREE.Matrix4();
      for(let k=0;k<o.count;k++){
        o.getMatrixAt(k,m);
        const [e,y,z]=m.elements.slice(12,15);
        if(e<1250||e>1350||z<600||z>1800)continue;
        const top=y+m.elements[5];
        const bed=surfaceHeight(e,-z);
        if(y>=0||top<=0||y>bed)piles.missed++;
        piles.minBurial=Math.min(piles.minBurial,bed-y);
        piles.low=Math.min(piles.low,y);
        piles.high=Math.max(piles.high,top);
        piles.count++;
      }
    });
    console.log('trestle '+JSON.stringify(piles));
    if(!piles.count||piles.missed)throw Error('Bad trestle contact');
    const camera=new THREE.PerspectiveCamera(52,1,0.2,1350);
    const {local_e:e,local_n:n,rotation_deg:r}=p.placement;
    const a=r*rad, local=([x,y,h])=>new THREE.Vector3(e+x*Math.cos(a)+y*Math.sin(a),surfaceHeight(e,n)+h,-n+x*Math.sin(a)-y*Math.cos(a));
    const [w,h]=photo.image_px,[cx,cy]=photo.principal_px;
    const passenger=await get('sidecars/1871/great_central_depot_passenger_house_1871.json');
    for(const mobile of [false,true]){
      const width=mobile?390:w, height=mobile?844:h;
      renderer.setSize(width,height);
      const station=await place(p,undefined,mobile), hall=await place(passenger,undefined,mobile);
      const label=before?'before':'after';
      camera.position.copy(local(photo.eye));
      const t=(photo.yaw_deg+r)*rad;
      camera.lookAt(camera.position.x+Math.sin(t),camera.position.y,camera.position.z-Math.cos(t));
      const scale=width/w, imageH=height/scale, frameH=imageH+2*Math.abs(h/2-cy);
      camera.fov=2*Math.atan(frameH/2/photo.focal_px)/rad;
      camera.setViewOffset(w,frameH,w/2-cx,frameH/2-imageH/2+h/2-cy,w,imageH);
      function pose(){
        camera.updateProjectionMatrix();camera.updateMatrixWorld();
        marks.update(camera);railway.update(camera);
        trains.setClock(15*3600);
        trains.update(0,camera);
      }
      async function shot(name){
        renderer.render(scene,camera);
        await window.save(name,renderer.domElement.toDataURL('image/jpeg',.90));
        console.log("saved "+name);
      }
      pose();
      const suffix=mobile?'phone':'desktop';
      await shot('original-pose-'+label+'-'+suffix);
      // Preserve lens, principal point and eye height. Fit a clear sightline in the assembled yard.
      const yard=await (await fetch('/docs/RESEARCH/great-central-1871/yard-camera.json')).json();
      camera.position.copy(local(yard.eye));
      const az=(yard.yaw_deg+r)*rad;
      camera.lookAt(camera.position.x+Math.sin(az),camera.position.y,camera.position.z-Math.cos(az));
      pose();
      await shot(label+'-'+suffix);
      camera.clearViewOffset();camera.aspect=width/height;
      camera.fov=46;
      camera.position.set(1170,195,548);camera.lookAt(1270,2,273);pose();await shot('approach-'+label+'-'+suffix);
      if(!mobile&&!before){
        camera.position.copy(local([-8,-22,12]));
        camera.lookAt(local([-17,47,10]));pose();await shot('frontage');
        camera.position.copy(local([-1,66,9]));camera.lookAt(local([-16,66,9]));camera.fov=77;pose();await shot('lettering');
        camera.fov=46;
        camera.position.set(1210,24,1060);camera.lookAt(1305,0,954);pose();await shot('trestle');
        camera.position.set(1306,4.5,1045);camera.lookAt(1296,2,1045);pose();await shot('breakwater');
      }
      scene.remove(station,hall);
    }
  },{before});
  await page.close();
  }
} finally {await browser.close();server.close();}
