// Pass the old trains-1871.js, then optionally an overlay path for the revision.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(path.resolve('tools/qa.mjs'))('playwright');
const [old,now='renderers/web/js/trains-1871.js']=process.argv.slice(2);
const app=`<!doctype html>
<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>
<script type="module">
import * as T from 'three';
import {setTownWind} from '/js/wind-gust.js';
import {decideWeather} from '/js/weather.js';
import {mountTrains1871 as before} from '/js/old.js';
import {mountTrains1871 as after} from '/js/new.js';
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
const weather=decideWeather({date:'1871-10-08',hhmm:'15:59'});
setTownWind({fromDeg:weather.windFrom,mps:weather.windMps});
window.draw=async([tier,w,h])=>{
  const pair=document.createElement('canvas');
  pair.width=2*w;pair.height=h;
  renderer.setSize(w,h);
  for(const [i,mount] of [before,after].entries()){
    const doc=await (await fetch('/trains.json')).json();
    doc.trips=doc.trips.filter(x=>x.id==='cnw-out-155');
    doc.locals=[];doc.standing=[];
    const layer=await mount({dataBase:new URL('/',location),doc,hour:()=>16-1/60,detail:()=>tier});
    const cam=new T.PerspectiveCamera(tier==='full'?40:55,w/h,.1,1800);
    cam.position.set(219,8,-193);cam.lookAt(231,8,-205);cam.updateMatrixWorld();
    const scene=new T.Scene();
    scene.background=new T.Color(0xdce2e6);
    scene.add(layer.group,new T.HemisphereLight(0xffffff,0x948980,1.4));
    const sun=new T.DirectionalLight(0xfff6ea,2.4);sun.position.set(-22,17,15);scene.add(sun);
    const floor=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x8a806f}));
    floor.rotation.x=-Math.PI/2;floor.position.set(231,3.15,-205);scene.add(floor);
    const random=Math.random;
    Math.random=()=>.99;
    for(let j=0;j<22;j++)layer.update(.2,cam);
    Math.random=random;
    const smoke=layer.group.getObjectByName('trains:smoke');
    if(smoke.count<6)throw Error('No smoke at this eye');
    const p=new T.Vector3(234.15,7.859,-204.6);
    cam.position.set(p.x-10,6,p.z+10);cam.lookAt(p.x,p.y,p.z);cam.updateMatrixWorld();
    layer.update(0,cam,{paused:true});
    console.log(tier,i,smoke.count,p.toArray().join(','));
    renderer.render(scene,cam);
    pair.getContext('2d').drawImage(renderer.domElement,i*w,0);
    layer.dispose();
  }
  return pair.toDataURL('image/jpeg',.95).split(',')[1];
};
</script>`;
const files=new Map([['/js/old.js',old],['/js/new.js',now],['/trains.json','data/transport/trains_1871.json']]);
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1').pathname;
  if(url==='/'){res.setHeader('Content-Type','text/html');return res.end(app);}
  const file=files.get(url)??(/^\/(js|vendor)\/[A-Za-z0-9._/-]+\.js$/.test(url)&&!url.includes('..')?'renderers/web'+url:null);
  if(!file||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':'application/json');
  fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage();
  const errors=[];
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>{console.error(e);errors.push(e);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.log(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'});
  for(const args of [['full',600,370],['light',290,525]]){
    const image=await page.evaluate(args=>window.draw(args),args);
    if(errors.length)throw Error(errors.join(' '));
    fs.writeFileSync(new URL('plume-'+args[0]+'.jpg',import.meta.url),Buffer.from(image,'base64'));
  }
}finally{await browser?.close();server.close();}
