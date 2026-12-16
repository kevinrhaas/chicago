#!/usr/bin/env node
// T-3748: compile the real flora material and geometry. The local test server
// exposes private factories; it changes no product exports or renderer code.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const {chromium}=createRequire(import.meta.url)('playwright');
const exports=['plantMaterial','shrubGeometry','tuftGeometry','forbGeometry','cardGeometry','spikeGeometry','spireGeometry',
  'panicleGeometry','rayGeometry','pompomGeometry','domeGeometry','corymbGeometry','compoundGeometry'];
const server=http.createServer((req,res)=>{
  const pathname=req.url.split('?')[0];
  if(pathname==='/') {
    res.setHeader('Content-Type','text/html');
    res.end('<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>');return;
  }
  const file=path.join(root,'renderers/web',pathname);
  if(!fs.existsSync(file)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream');
  if(pathname==='/js/flora.js')res.end(fs.readFileSync(file,'utf8')+'\nexport { '+exports.join(',')+' };\n');
  else fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE||undefined,
  args:['--no-sandbox','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const result=await page.evaluate(async()=>{
    const THREE=await import('three'),flora=await import('/js/flora.js');
    const {NEAR_FETCH_GLSL}=await import('/js/flora-gpu-near.js');
    const {foliageAtlas}=await import('/js/foliage-atlas.js');
    const {applySeasonLook,patchFoliage,FOLIAGE}=await import('/js/season.js');
    const {swardAtlas}=await import('/js/flora-sward.js');
    const atlas=foliageAtlas(),sward=swardAtlas();
    const renderer=new THREE.WebGLRenderer();renderer.setSize(96,96);
    const target=new THREE.WebGLRenderTarget(96,96);
    const scene=new THREE.Scene();scene.background=new THREE.Color(0);
    const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(4,5,3);scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xcce2ff,0x403b2c,.6));
    const camera=new THREE.PerspectiveCamera(48,1,.1,30);camera.position.set(2,1.8,3);camera.lookAt(0,.65,0);
    const uniforms={uChiTime:{value:0},uChiWind:{value:new THREE.Vector2(.82,.57)},uChiSway:{value:.15},
      uChiWaveK:{value:1},uChiSun:{value:new THREE.Vector3(4,5,3).normalize()},
      uChiSunCol:{value:new THREE.Vector3(.9,.8,.7)},uChiSky:{value:new THREE.Vector3(.025,.03,.04)},uChiFoliage:{value:atlas},uChiSward:{value:sward}};
    const tex=values=>{
      const t=new THREE.DataTexture(new Float32Array(values),1,1,THREE.RGBAFormat,THREE.FloatType);
      t.needsUpdate=true;return t;
    };
    const transforms=[2,1.8,.35,.72],ring=[10000,1,0,0];
    const fetchTextures=[tex([0,0,0,6]),tex(transforms),tex([1,1,1,.5]),tex(ring)];
    const gpuNear={glsl:NEAR_FETCH_GLSL,uniforms:Object.fromEntries(fetchTextures.map((t,i)=>['uNearI'+i,{value:t}]))};
    gpuNear.uniforms.uNearW={value:1};
    function mesh(source,{gpu=false,billboard=false}={}) {
      const g=new THREE.InstancedBufferGeometry().copy(source);g.instanceCount=1;
      g.setAttribute('aFlora',new THREE.InstancedBufferAttribute(new Float32Array(transforms),4));
      g.setAttribute('aChiRing',new THREE.InstancedBufferAttribute(new Float32Array(ring),4));
      g.setAttribute('aChiFamily',new THREE.InstancedBufferAttribute(new Float32Array([0]),1));
      const material=flora.plantMaterial({uniforms,billboard,gpuNear:gpu?gpuNear:null});
      patchFoliage(material,FOLIAGE.grass);
      const o=gpu?new THREE.Mesh(g,material):new THREE.InstancedMesh(g,material,1);
      o.frustumCulled=false;return o;
    }
    function read(o) {
      scene.add(o);renderer.setRenderTarget(target);renderer.render(scene,camera);
      const pixels=new Uint8Array(96*96*4);renderer.readRenderTargetPixels(target,0,0,96,96,pixels);scene.remove(o);
      let lit=0,energy=0;
      for(let i=0;i<pixels.length;i+=4) {const v=pixels[i]+pixels[i+1]+pixels[i+2];energy+=v;if(v>3)lit++;}
      return {pixels,lit,energy};
    }
    const source=flora.tuftGeometry(9,4),cpu=mesh(source),gpu=mesh(source,{gpu:true}),parity=[];
    applySeasonLook('summer');
    for(const time of [0,2.3,9]) {
      uniforms.uChiTime.value=time;const a=read(cpu),b=read(gpu);
      const delta=a.pixels.reduce((sum,v,i)=>sum+Math.abs(v-b.pixels[i]),0)/a.pixels.length;
      parity.push({time,cpuLit:a.lit,gpuLit:b.lit,delta});
    }
    // Compare projected heights at the same gust phase. Winter lodging
    // is reversible, independent of whether the tuft came from the GPU.
    function top(o) {
      const {pixels}=read(o);
      for(let y=95;y>=0;y--) for(let x=0;x<96;x++) {
        const i=(y*96+x)*4;
        if(pixels[i]+pixels[i+1]+pixels[i+2]>3)return y;
      }
      return -1;
    }
    const grass=[];
    for(const [season,mm] of [['summer','07'],['winter','01'],['summer','07']]) {
      applySeasonLook(season,'1835-'+mm+'-15');
      grass.push([top(cpu),top(gpu)]);
    }
    for(const o of [cpu,gpu]){o.geometry.dispose();o.material.dispose();}source.dispose();
    // Test the actual root, blade, and runner geometry, including
    // species/edge packing in the fetched placement word and the atlas.
    function grassPatch(spec, dimensions, family) {
      const tuft=flora.tuftGeometry(...spec),a=mesh(tuft),b=mesh(tuft,{gpu:true});
      a.geometry.attributes.aFlora.setXYZW(0,...dimensions);
      fetchTextures[1].image.data.set(dimensions);
      fetchTextures[1].needsUpdate=true;
      a.geometry.attributes.aChiFamily.setX(0,family);
      fetchTextures[0].image.data[3]=22+(family+2)/16;
      fetchTextures[0].needsUpdate=true;
      const frames=[];
      for (const [season,mm] of [['summer','07'],['winter','01'],['summer','07']]) {
        applySeasonLook(season,'1835-'+mm+'-15');
        const x=read(a),y=read(b);
        const delta=x.pixels.reduce((sum,v,i)=>sum+Math.abs(v-y.pixels[i]),0)/x.pixels.length;
        frames.push({lit:x.lit,energy:x.energy,delta});
      }
      for(const o of [a,b]){o.geometry.dispose();o.material.dispose();}tuft.dispose();
      return {family,frames};
    }
    // Low runners on short stands bridge the interior of a patch.
    // Worn edges and open sand retain their narrow footprints.
    const shortStands = [[7,3,9],[6,2,4],[3,1,3],[2,1,2]].map(spec =>
      [0,.25,4].map(family => grassPatch(spec,[.34,.42,.19,.72],family)));
    const patches = [0,.25,2,3,5].map(family => grassPatch([7,3,9],transforms,family));
    // Project two small markers with the production shader. One sits
    // partway up a forb stem and one on the foot of its tilted head.
    // Their centroids should move together at different gust phases.
    function marker(head) {
      const rise=.78, g=new THREE.PlaneGeometry(.26,.26);
      if (!head) g.translate(0,rise,0);
      g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(12).fill(1),3));
      for(const key of ['aDir','aSide'])g.setAttribute(key,new THREE.Float32BufferAttribute(new Float32Array(16),4));
      if (head) for(let i=0;i<4;i++)g.attributes.aSide.setW(i,-2);
      const o=mesh(g);g.dispose();
      o.geometry.attributes.aFlora.setXYZW(0,1,1,0,0);
      if (head) {
        o.setMatrixAt(0,new THREE.Matrix4().makeRotationZ(.61).setPosition(0,rise,0));
        o.geometry.attributes.aChiFamily.setX(0,rise);
      }
      return o;
    }
    function centre(o) {
      const {pixels,lit}=read(o);
      let x=0,y=0;
      for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>3){
        x+=i/4%96;y+=Math.floor(i/384);
      }
      return [x/lit,y/lit];
    }
    const stalk=marker(false),foot=marker(true),joints=[];
    for (const [season,month] of [['summer','07'],['winter','01']]) {
      applySeasonLook(season,'1835-'+month+'-15');
      for(const time of [1,4]) {
        uniforms.uChiTime.value=time;
        const [x,y]=centre(stalk),[u,v]=centre(foot);
        joints.push({x,y,error:Math.hypot(x-u,y-v)});
      }
    }
    for(const o of [stalk,foot]){o.geometry.dispose();o.material.dispose();}
    uniforms.uChiTime.value=9;
    const stages=flora.forbGeometry(3),herb=mesh(stages),bolt=[];
    for(const [season,day] of [['spring','04-15'],['spring','05-29'],['summer','07-15']]) {
      applySeasonLook(season,'1835-'+day);
      bolt.push(top(herb));
    }
    herb.geometry.dispose();herb.material.dispose();stages.dispose();
    const surfaces=[];
    for(const [name,source,billboard] of [['forb',flora.forbGeometry(3),false],['card',flora.cardGeometry(7),true]]) {
      const o=mesh(source,{billboard}),counts={};
      for(const season of ['spring','summer','fall','winter']){applySeasonLook(season);const a=read(o);counts[season]=a.lit;}
      surfaces.push({name,counts});o.geometry.dispose();o.material.dispose();source.dispose();
    }
    // All three shrub tiers share the same material. Only deciduous shrubs
    // shed their sprays. An evergreen must retain its January silhouette.
    const shrubs=[];
    for (const detail of [1,2,3]) for (const family of [0,5]) {
      const source=flora.shrubGeometry(undefined,'shrub-test',1,detail),o=mesh(source);
      o.geometry.attributes.aChiFamily.setX(0,family);
      const counts={};
      for (const [season,month] of [['winter','01'],['spring','04'],['summer','07'],['fall','10']]) {
        applySeasonLook(season,'1835-'+month+'-15');
        counts[season]=read(o).lit;
      }
      shrubs.push({detail,family,...counts});
      o.geometry.dispose();o.material.dispose();source.dispose();
    }
    const heads=[];
    camera.position.set(4,3,6);camera.lookAt(0,2,0);
    for(const name of ['spike','spire','panicle','ray','pompom','dome','corymb','compound']) {
      const source=flora[name+'Geometry'](false),o=mesh(source),counts={};
      for(const season of ['summer','spring','winter']){applySeasonLook(season);counts[season]=read(o).lit;}
      heads.push({name,counts});o.geometry.dispose();o.material.dispose();source.dispose();
    }
    const {plantGround}=await import('/js/plant-ground.js');
    const soil=new THREE.Group(),cover=plantGround(soil,()=>0,null,'full','timber');
    cover.begin();
    cover.consider({x:0,y:0,z:0,h:15,yaw:.8,pick:.25,v:{H:15,rootFoot:{radius:.36,bearing:.2}},
      kind:{spec:{speciesId:'populus_deltoides'}}},1);
    cover.finish();
    camera.position.set(0,2,1);camera.lookAt(0,0,0);
    const earth=read(soil).lit;
    cover.dispose();
    const runnable=renderer.info.programs.every(p=>p.diagnostics?.runnable!==false);
    for(const t of fetchTextures)t.dispose();atlas.dispose();sward.dispose();target.dispose();renderer.dispose();applySeasonLook('summer');
    return {parity,grass,patches,shortStands,joints,bolt,surfaces,shrubs,heads,earth,runnable};
  });
  assert(result.runnable&&!errors.length,errors.join('\n'));
  const [july,january,again]=result.grass;
  assert.deepEqual(july,again);
  assert(january[0]>0 && july[0]>january[0],JSON.stringify(result.grass));
  assert(result.grass.every(([a,b])=>Math.abs(a-b)<=1));
  for(const [prairie,verge,sand] of result.shortStands) {
    assert(prairie.frames[0].lit > verge.frames[0].lit && prairie.frames[0].lit > sand.frames[0].lit,
      JSON.stringify({prairie,verge,sand}));
  }
  for(const {frames} of [...result.patches,...result.shortStands.flat()]) {
    assert.deepEqual(frames[0],frames[2]);
    assert(frames.every(f=>f.lit>0&&f.delta<.1),JSON.stringify(frames));
    assert(frames[0].lit>frames[1].lit,JSON.stringify(frames));
  }
  assert(result.patches[0].frames[0].lit>result.patches[1].frames[0].lit,'Grass retreats along a worn verge');
  assert(result.joints.every(j=>j.error<1),JSON.stringify(result.joints));
  assert(Math.abs(result.joints[0].x-result.joints[2].x)+Math.abs(result.joints[0].y-result.joints[2].y)>1,
    'Seasonal lean must actually move the joint');
  const [april,may,summer]=result.bolt;
  assert(april>0 && may>april && Math.abs(may-summer)<=1,JSON.stringify(result.bolt));
  assert(result.earth>20,JSON.stringify(result.earth));
  for(const r of result.parity)assert(r.cpuLit>30&&r.gpuLit>30&&r.delta<.1,JSON.stringify(r));
  for(const r of result.surfaces)assert(Object.values(r.counts).every(n=>n>0),JSON.stringify(r));
  for(const r of result.shrubs) {
    assert(r.summer>0 && r.winter>0,JSON.stringify(r));
    if (r.family===5) assert(r.winter>=.95*r.summer,JSON.stringify(r));
    else {
      assert(r.winter<.25*r.summer,JSON.stringify(r));
      for (const n of [r.spring,r.fall]) assert(n>r.winter && n<r.summer,JSON.stringify(r));
    }
  }
  for(const r of result.heads)assert(r.counts.summer>0&&r.counts.spring===0&&r.counts.winter>0,JSON.stringify(r));
  console.log('PASS real flora GLSL: CPU/fetched wind parity, folded broad leaves, camera-facing cards, deciduous dormancy, evergreen retention and seasonal flower withholding',JSON.stringify(result));
} finally {await browser.close();server.close();}
