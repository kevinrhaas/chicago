import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
const root=pathToFileURL(process.cwd()+'/'), web=new URL('renderers/web/',root), vendor=new URL('vendor/three-0.185.1/',web);
registerHooks({resolve(spec,ctx,next){
  if(spec==='three')return {url:new URL('three.module.js',vendor).href,shortCircuit:true};
  if(spec.startsWith('three/addons/'))return {url:new URL(spec.slice(6),vendor).href,shortCircuit:true};
  return next(spec,ctx);
}});
const read=f=>JSON.parse(readFileSync(new URL(f,root)));
const mod=async name=>import(new URL('js/'+name+'.js',web));
// Compare the same parked locomotive on two revisions. Preserve its route and timetable.
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const THREE=await import('three');
const {setTownWind}=await mod('wind-gust');
const {decideWeather}=await mod('weather');
const check=process.argv[2]==='--check';
const baseline=check?null:process.argv[2];
const revised=process.argv[3]??'renderers/web/js/trains-1871.js';
const script=new URL('js/trains-1871.js',web).href;
const revisions={after:revised};
if(baseline)revisions.before=baseline;
registerHooks({load(url,ctx,next){
  if(url.startsWith(script+'?build=')){
    const file=revisions[new URL(url).searchParams.get('build')];
    return {format:'module',shortCircuit:true,source:readFileSync(resolve(file),'utf8')};
  }
  return next(url,ctx);
}});
const rows=[];
for(const build of Object.keys(revisions)){
  const T=await import(script+'?build='+build);
  for(const tier of ['full','light']){
    const doc=read('data/transport/trains_1871.json');
    // Suppress unrelated traffic, including random valve jets. Leave the stack's clock untouched.
    doc.trips=doc.trips.filter(x=>x.id==='cnw-out-155');
    doc.locals=[];doc.standing=[];
    const layer=await T.mountTrains1871({dataBase:new URL('data/',root),doc,hour:()=>16-1/60,detail:()=>tier,document:null});
    const camera=new THREE.PerspectiveCamera(60,1.6,.1,2000);
    camera.position.set(211,12,-222);camera.lookAt(231,8,-205);camera.updateMatrixWorld();
    const weather=decideWeather({date:'1871-10-08',hhmm:'15:59'});
    setTownWind({fromDeg:weather.windFrom,mps:weather.windMps});
    const smoke=layer.group.getObjectByName('trains:smoke');
    const matrix=new THREE.Matrix4(),pos=new THREE.Vector3();
    const first=()=>{smoke.getMatrixAt(0,matrix);pos.setFromMatrixPosition(matrix);return [pos.x,-pos.z,pos.y];};
    const saved=Math.random;
    try{
      Math.random=()=>.99;
      for(let i=0;i<25&&!smoke.count;i++)layer.update(.05,camera);
      assert(smoke.count>0&&smoke.count<100,JSON.stringify(layer.snapshot().shown));
      const a=first();
      for(let i=0;i<40;i++)layer.update(.05,camera);
      const b=first();
      const east=(b[0]-a[0])/2,north=(b[1]-a[1])/2;
      const mps=Math.hypot(east,north),heading=Math.atan2(east,north)*180/Math.PI;
      assert.equal(layer.snapshot().shown.find(t=>t.id===doc.trips[0].id).speed,0);
      assert(Math.abs(mps-Math.hypot(1.1,.6))<.001);
      if(build==='after')assert(Math.abs(heading-(weather.windFrom+180)%360)<.01);
      setTownWind({fromDeg:270,mps:3});
      layer.update(.1,camera,{paused:true});
      const frozen=first();
      for(let i=0;i<20;i++)layer.update(.05,camera);
      const c=first();
      if(build==='after'){
        assert.deepEqual(frozen,b);
        assert(Math.abs(c[0]-b[0]-mps)<.001&&Math.abs(c[1]-b[1])<.001);
      }
      const row={build,tier,windFrom:weather.windFrom,heading,mps,a,b,frozen,c};
      rows.push(row);
      if(check)console.log('1871 locomotive wind',tier,'bearing',heading.toFixed(2),'speed',mps.toFixed(3),'paused position unchanged');
      else console.log(row);
    }finally{Math.random=saved;layer.dispose();}
  }
}
if(baseline)for(const tier of ['full','light']){
  const a=rows.find(r=>r.tier===tier&&r.build==='before');
  const b=rows.find(r=>r.tier===tier&&r.build==='after');
  assert.deepEqual(a.a,b.a);
  assert(Math.abs(a.mps-b.mps)<.001);
  assert.equal(a.b[2],b.b[2]);
}
if(!check)writeFileSync(new URL('plume.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
