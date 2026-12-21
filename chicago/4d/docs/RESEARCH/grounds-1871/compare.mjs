// T-4476. Run from chicago/4d. The group renderer resolves the October 8 sidecars.
// Use the actual grounds, parkway tree and flag materials on a shared grade.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const root = process.cwd();
const current = path.resolve('renderers/web/js/street-surfaces-1871.js');
const before = current, after = current;
const trial = process.argv[3];
if (!['before','after'].includes(trial)) throw Error('Usage: node compare.mjs output-directory before|after');
const {chromium} = createRequire(path.join(root,'tools/qa.mjs'))('playwright');
const {renderGroup} = await import(pathToFileURL(path.resolve('tools/photo_match_group.mjs')));
const read = name => JSON.parse(fs.readFileSync(name,'utf8'));
const out = path.resolve(process.argv[2] || 'docs/RESEARCH/grounds-1871');
fs.mkdirSync(out,{recursive:true});
const ids = {
  court:['court_house_square_1871','cook_county_court_house_1871'],
  water:['water_tower_grounds_1871','pumping_works_grounds_1871','chicago_water_tower_1871','chicago_pumping_station_1871']
};
const groups = Object.fromEntries(Object.entries(ids).map(([site,[structure_id,...also_render]]) =>
  [site,renderGroup(root,{structure_id,also_render,scene:'1871'})]));
const plan = read('data/context/1871.json');
const trees = read('data/street_trees/1871.json');
const lawns = read('data/landmarks/1871.json');
const near = (x,y) => Math.hypot(x-519,y+327)<95 || Math.hypot(x-1167,y-1150)<93;
const subset = {...trees,trees:trees.trees.filter(t=>near(t.e,t.n) || Math.hypot(t.e-1167,t.n-1150)<195),
  ground_trees:trees.ground_trees.filter(t=>t.ground==='court_house_square'),outer_trees:{}};
for (const id of ['tree.00411','tree.00412'])if(!subset.trees.find(t=>t.id===id))throw Error('Missing '+id);
console.log('Street trees',subset.trees.length,'Ground trees',subset.ground_trees.length);
const ground = {...lawns,landmarks:[],grounds:lawns.grounds.filter(g=>g.id==='court_house_square_walks_1871')};
if(subset.ground_trees.length !== 19 || !ground.grounds.length)throw Error('check square coverage');
const walks = plan.walk_surfaces.filter(w=>w.a && near(...w.a));
const assets = new Map([
  ['/layers/street_trees/1871.json',subset],['/layers/ground',ground],['/layers/walks',walks],['/layers/groups',groups]
]);
const html = `<!doctype html><meta charset=utf-8><script type=importmap>{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script><script type=module>
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createStreetTrees} from '/renderers/web/js/street-trees.js';
import {createLandmarks} from '/renderers/web/js/landmarks.js';
import {dressStreetSurfaces} from '/renderers/web/js/street-surfaces-1871.js';
const fetchDoc = s => fetch('/layers/'+s).then(r=>r.json());
async function run(){
 const terrain={surfaceHeight:()=>3.2,isWater:()=>false},problems=[];
 const [groups,doc,walkSurfaces]=await Promise.all(['groups','ground','walks'].map(fetchDoc));
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;
 const scene=new T.Scene();scene.background=new T.Color(0xe4eaf0);
 const sun=new T.DirectionalLight(0xfff3d8,2.2);sun.position.set(-55,75,25);
 scene.add(sun,new T.HemisphereLight(0xf2f5fc,0xbfb59c,1.7));
 const loader=new GLTFLoader();
 const land=createLandmarks({doc,terrain});scene.add(land.group);
 const trees=await createStreetTrees({dataBase:new URL('/layers/',location.href),terrain,sceneId:'1871',problems,mode:'fall'});
 if(problems.length||!trees.records.length)throw Error(problems.join('; '));
 scene.add(trees.group);
 const base=new T.Mesh(new T.PlaneGeometry(2400,2400),new T.MeshStandardMaterial({color:0x9b9b75}));
 base.rotation.x=-Math.PI/2;base.position.set(750,3.2,-480);scene.add(base);
 const rings={radius_m:{full:100},rings:[{points:[[519,-327]]},{points:[[1167,1150]]}]};
 const models = new T.Group();scene.add(models);
 let current=null, surface;
 const prepared=new Map();
 window.build=async (site,detail,version)=>{
   if(current!==site+detail){
    await trees.setDetail(detail);
    models.clear();
    for(const member of groups[site]){
     let file=member.glb;
     if(detail==='light')file=file.replace('.glb','.light.glb');
     const object=(await loader.loadAsync('/'+file)).scene;
     const p=member.placement;
     object.position.set(p.local_e,3.2,-p.local_n);
     object.rotation.y=-p.rotation_deg*Math.PI/180;models.add(object);
    }
    current=site+detail;
   }
   if(surface)for(const mesh of surface.meshes)scene.remove(mesh);
   const key=detail+version;
   if(!prepared.has(key)){
    const dress=version==='before'
     ? (await import('/renderers/web/js/street-surfaces-1871.js?before')).dressStreetSurfaces
     : dressStreetSurfaces;
    prepared.set(key,dress([],{walkSurfaces,rings,detail}));
   }
   surface=prepared.get(key);
   if(surface.census.worksWalks!==12||surface.census.worksStones!==8)throw Error('Water Works walks unavailable');
   scene.add(...surface.meshes);return surface.census;
 };
 window.draw=({eye,yaw,w,h,f,cx=w/2,cy=h/2,aim,mirror=false})=>{
   r.setSize(w,h);
   const cam=new T.PerspectiveCamera(2*Math.atan(h/2/f)*180/Math.PI,w/h,.28,500);
   cam.setViewOffset(w,h,w/2-cx,h/2-cy,w,h);
   const [e,n,y]=eye,t=yaw*Math.PI/180;
   cam.position.set(e,3.2+y,-n);
   if(aim)cam.lookAt(aim[0],3.2+aim[2],-aim[1]);
   else cam.lookAt(e+Math.sin(t),3.2+y,-n-Math.cos(t));
   trees.update(0,{position:cam.position});trees.settle({position:cam.position});
   r.render(scene,cam);
   let canvas=r.domElement;
   if(mirror){
     canvas=document.createElement('canvas');
     canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d');
     ctx.translate(w,0);ctx.scale(-1,1);ctx.drawImage(r.domElement,0,0);
   }
   return canvas.toDataURL('image/jpeg',.93).split(',')[1];
 };
 window.ready=true;
}
run().catch(e=>window.error=String(e.stack));
</script>`;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/favicon.ico'){res.writeHead(204);return res.end();}
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}
 if(assets.has(url.pathname)){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(assets.get(url.pathname)));}
 let file=path.join(root,url.pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(404);return res.end();}
 if(url.pathname.endsWith('/street-surfaces-1871.js')) file=url.search?before:after;
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE || undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage();page.on('requestfailed',r=>console.error(r.url(),r.failure()));page.on('pageerror',e=>console.error(e));
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-800));});
 await page.goto('http://127.0.0.1:'+server.address().port+'/?assets=/assets/');
 await page.waitForFunction(()=>window.ready||window.error,null,{timeout:420000});
 const err=await page.evaluate(()=>window.error);if(err)throw Error(err);
 const shot=async(name,pose)=>{
   const pixels=await page.evaluate(x=>window.draw(x),pose);
   fs.writeFileSync(path.join(out,name+'.jpg'),Buffer.from(pixels,'base64'));console.log(name);
 };
 const set=async(site,detail='full',version='after')=>{
   const c=await page.evaluate(args=>window.build(...args),[site,detail,version]);
   console.log(site,detail,version,c.worksWalks,c.worksStones,c.flagWalks);
 };
 const solved=(id,name,w,h)=>{
   const camera=read('data/reference_views/'+id+'/'+name+'.json');
   const p=read('data/sidecars/1871/'+id+'.json').placement;
   const [u,v,y]=camera.eye,t=p.rotation_deg*Math.PI/180,k=w/camera.image_px[0];
   return {eye:[p.local_e+u*Math.cos(t)+v*Math.sin(t),p.local_n-u*Math.sin(t)+v*Math.cos(t),y],
    yaw:camera.yaw_deg+p.rotation_deg,f:k*camera.focal_px,cy:k*camera.principal_px[1],w,h};
 };

 for(const detail of ['full','light']){
  const full=detail==='full', frame=full?{w:1280,h:800,f:950}:{w:390,h:780,f:445};
  const {w,h}=frame,k=Math.min(w/1600,h/1592), suffix='-'+detail+'-'+trial;
  await set('court',detail,trial);
  await shot('corner'+suffix,{eye:[580,-253,19],aim:[560,-278,1],...frame,f:full?1020:440});
  const fixed=solved('cook_county_court_house_1871','loc_1s12325',1600*k,h);
  fixed.w=w;fixed.cy+=h/2-796*k;
  await shot('loc'+suffix,fixed);
  await shot('joint'+suffix,{eye:[604.56,-231.67,2.99],yaw:221.50,w,h,f:2195.85*k,cy:h/2+(1263.45-796)*k});
  await set('water',detail,trial);
  await shot('clark'+suffix,{eye:[1012.033,1072.962,1.341],yaw:60.84659,w,h,f:2363.283*Math.min(w/1000,h/1125),cy:h/2+(910.882-562.5)*Math.min(w/1000,h/1125),mirror:true});
  await shot('tower'+suffix,{eye:[1091,1126,30],aim:[1117,1146,1],...frame});
  await shot('pump'+suffix,{eye:[1168,1150,19],aim:[1183,1164,1],...frame});
 }
}finally{await browser.close();server.close();}
