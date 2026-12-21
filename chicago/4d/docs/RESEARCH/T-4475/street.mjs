// Run from chicago/4d. Both arguments are 4d roots, each with a generated assets/web.
// The camera and light are shared across revisions. No model-specific material overrides.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [before, after, site] = process.argv.slice(2);
const target = {
  grace: ['grace_episcopal_church_1871__church_1869_1871', [2, -19], [10, 1, 10]],
  haven: ['haven_school_1871__school_1871', [6, -28], [-2, -9, 8]],
  centenary: ['centenary_methodist_church_1871__church_1867_1871', [4, -22], [11.58, 0, 11]],
}[site];
if (!target) throw Error('Use street.mjs BASE_4D NEW_4D grace|haven|centenary');
const [asset, eye, aim] = target;
const { chromium } = createRequire(path.resolve('tools/qa.mjs'))('playwright');
const output = path.dirname(fileURLToPath(import.meta.url));
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;display:flex">
<script type="importmap">{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { initKTX2, registerKTX2 } from '/renderers/web/js/ktx2.js';
const renderer = new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

window.draw = async (device, w, h, fov) => {
  initKTX2(renderer,{textures:device==='phone'?'light':'full', workers:1});
  const loader=registerKTX2(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));
  const pair=document.createElement('canvas');
  pair.width=2*w; pair.height=h;
  renderer.setSize(w,h);
  const cam = new THREE.PerspectiveCamera(fov,w/h,0.2,130);
  const [x,n] = ${JSON.stringify(eye)}, [tx,tn,tz] = ${JSON.stringify(aim)};
  cam.position.set(x,1.65,-n);
  cam.lookAt(tx,tz,-tn);
  for (const version of ['before','after']) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe8ecef);
    scene.add(new THREE.HemisphereLight(0xdfe8f0,0x8a8070,1.4));
    const sun = new THREE.DirectionalLight(0xfff4e0,2.3);
    sun.position.set(-29,46,35);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera,{left:-31,right:31,top:35,bottom:-26,near:1,far:150});
    sun.shadow.mapSize.set(1536,1536);
    sun.shadow.normalBias = 0.035;
    scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x9a9686}));
    ground.rotation.x = -Math.PI/2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    scene.add(ground);
    const {scene: model} = await loader.loadAsync('/'+version+'-'+device+'.glb');
    model.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
    scene.add(model);
    renderer.render(scene,cam);
    pair.getContext('2d').drawImage(renderer.domElement,version==='before'?0:w,0);
  }
  return pair.toDataURL('image/jpeg',0.91).split(',')[1];
};
</script>`;
const files = new Map();
for (const [revision, root] of Object.entries({before,after})) {
  for (const [device,suffix] of [['desktop','.glb'],['phone','.light.glb']]) {
    const glb = path.resolve(root, 'assets/web',asset+suffix);
    fs.accessSync(glb);
    files.set('/'+revision+'-'+device+'.glb',glb);
  }
}
const vendor = path.resolve('renderers/web');
const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  const src=files.get(req.url) || path.resolve('.'+req.url);
  if((!files.has(req.url)&&(!src.startsWith(vendor+'/')||!/[.](js|wasm)$/.test(src)))||!fs.existsSync(src)){
    res.writeHead(404);res.end();return;
  }
  res.setHeader('Content-Type',src.endsWith('.js')?'text/javascript':src.endsWith('.wasm')?'application/wasm':'model/gltf-binary');
  fs.createReadStream(src).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{if(m.type()==='error'||/Couldn't load texture/.test(m.text()))errors.push(m.text());});
  page.setDefaultTimeout(120000);
  await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof window.draw==='function');
  for(const [device,w,h,fov] of [['desktop',760,650,63],['phone',390,844,67]]){
    await page.setViewportSize({width:w*2,height:h});
    const pair=await page.evaluate(args=>window.draw(...args),[device,w,h,fov]);
    if(errors.length)throw Error(errors.join(' | '));
    fs.writeFileSync(path.join(output,site+'-'+device+'.jpg'),Buffer.from(pair,'base64'));
  }
} finally {
  await browser?.close();
  server.close();
}
