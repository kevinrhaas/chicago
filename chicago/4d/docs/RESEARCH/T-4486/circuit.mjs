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
// Native ES modules and assets from chicago/4d. No viewer or network.
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const THREE=await import('three');
const {solarPosition,sunDirection}=await mod('world');

const {decideWeather}=await mod('weather');
const wind=await mod('wind-gust');
const {createTownCrowd}=await mod('town-crowd-1871');
const {roadHeightOf}=await mod('town-1871');
const {tierTargets, MID}=await mod('crowd');
const {routeFor,routeDistanceNear,createTransportLoop}=await mod('transport-loop');
const {offHours}=await mod('town-transport');
const ctx=read('data/context/1871.json'),inside=read('data/humans/inside_1871.json');
const loops=read('data/transport/driven/loops.json');
const streets=ctx.streets.filter(r=>!Array.isArray(r)&&r.width_m>0);
const road=roadHeightOf(ctx.walk_surfaces);
const bridge=ctx.bridges.find(b=>b.id==='state_street_bridge');
const deck=ctx.walk_decks.find(s=>s.id===bridge.id);
const date='1871-10-08',lat=41.8867,lon=-87.6380;
const sites=[
 ['state-madison',838,-526,1,0],
 ['haymarket',-640,-251,-1,0],
 ['dekoven',-317,-1965,1,0],
 ['state-bridge',...bridge.center,0,1],
];
const routes=loops.rows.filter(r=>r.scene==='1871').map(row=>({row,route:routeFor(row.route)}));
const round=x=>Number(x.toFixed(5));
const results=[];
for (const [hhmm,h] of [['12:00',12],['17:45',17.75]]) {
  const weather=decideWeather({date,hhmm});
  const town=wind.setTownWind({mps:weather.windMps,fromDeg:weather.windFrom});
  const sun=solarPosition({lat,lon,date,localMeanTime:hhmm});
  const dir=sunDirection(sun.azimuthDeg,sun.elevationDeg);

  const lit=sun.elevationDeg>0;
  for (const tier of ['full','light']) {
    let t=0;
    const crowd=createTownCrowd({streets,people:inside.people,hour:()=>h+t/3600,date:()=>date,tier:()=>tier});
    for (const [site,e,n,de,dn] of sites) {
      const nearest=routes.filter(({row})=>!offHours(row.hours,h)).map(o=>({...o,...routeDistanceNear(o.route,e,n,1)})).sort((a,b)=>a.off_m-b.off_m)[0];
      const {row,route,off_m,distance_m}=nearest;
      let fallback=0,poses=0;
      const assembly={pose(){poses++;},advance(){},visible(){},stop(){},dispose(){}};
      const actor=createTransportLoop({...row,route,assembly,initial_distance_m:distance_m,
        heightAt:(x,y)=>{const z=road(x,y);if(z==null)fallback++;return z??0;}});
      const trace=[],camera=new THREE.PerspectiveCamera(tier==='full'?60:68,tier==='full'?16/9:390/844,.1,750);
      wind.setGustClock(0);
      let wheelError=0,straight=0,curved=0,split=0,prior=actor.snapshot(),gustLo=Infinity,gustHi=-Infinity;
      let previous=new Set(),entered=0,left=0;
      for(let f=0;f<=120;f++){
        t=f/15;
        const dist=(t-4)*1.45,x=e+de*dist,y=n+dn*dist;
        const surface=site==='state-bridge'?deck.y:road(x,y);
        assert(Number.isFinite(surface));
        camera.position.set(x,(surface??0)+1.65,-y);
        camera.lookAt(x+de,camera.position.y,-y-dn);
        camera.updateMatrixWorld(true);
        if(f){actor.update(1/15);wind.advanceGust(1/15);}
        const snap=actor.snapshot();
        if (f) {
          const ds=snap.total_distance_m-prior.total_distance_m;
          // Skip the step spanning a turn boundary, where the two substeps can have different steering.
          if(Math.abs(snap.steering_rad-prior.steering_rad)>1e-7)split++;
          else if(ds>0){
            const turn=Math.tan(snap.steering_rad)/row.wheelbase_m;
            if(Math.abs(turn)>1e-7)curved++; else straight++;
            for(let i=0;i<4;i++){
              const axle=i<2?1:1/Math.cos(snap.steering_rad);
              const expected=ds*(axle+(i%2?1:-1)*turn*row.track_m/2);
              const angle=snap.wheel_rotation_rad[i]-prior.wheel_rotation_rad[i];
              const measured=Math.atan2(Math.sin(angle),Math.cos(angle))*row.wheel_radii_m[i];
              wheelError=Math.max(wheelError,Math.abs(measured-expected));
            }
          }
        }
        prior=snap;
        const g=wind.gustAt(x,y);
        assert(Math.abs(g-wind.gustAtScene(x,-y))<1e-8);
        gustLo=Math.min(gustLo,g);gustHi=Math.max(gustHi,g);
        if(f%15)continue;
        const nearby=crowd.outdoors({e:x,n:y},90,1560);
        const ids=new Set(nearby.map(a=>a.person?.id??a.person??a.id??JSON.stringify(a.lane)));
        if(f){for(const id of ids)if(!previous.has(id))entered++;for(const id of previous)if(!ids.has(id))left++;}
        previous=ids;
        const inView=nearby.filter(o=>o.lane.some(([u,v])=>{
          const p=new THREE.Vector3(u,(road(u,v)??surface??0)+1,-v).project(camera);
          return Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&Math.abs(p.z)<=1;
        })).length;
        trace.push({t,surface,x:round(x),y:round(y),lanes:nearby.length,lanesWithPointInView:inView,metres:round(snap.total_distance_m),wheel:round(snap.wheel_rotation_rad[0]),gust:round(g),wagon:snap.at_enu_m,wheelGap:snap.wheel_gap_m});
      }
      actor.dispose?.();
      assert(straight+curved>0 && wheelError<1e-5);
      assert(gustHi>gustLo);
      // A controlled forward and reverse crossing in the same detail mode.
      const boundary=MID[tier][1],swaps=[];
      let was;
      for(const d of [boundary-8,boundary-2,boundary+1,boundary+4,boundary+1,boundary-1,boundary-4,boundary-8]){
        const target=tierTargets(d,tier,{was});swaps.push([d,target.v,target.t]);was=target;
      }
      results.push({site,hhmm,tier,roadHeightFallbacks:fallback,route:row.id,nearestMetres:round(off_m),poses,straight,curved,split,maxWheelStepErrorMetres:round(wheelError),
        windFrom:weather.windFrom,mps:weather.windMps,windDir:town.dir,windShader:[wind.uTownWind.value.x,wind.uTownWind.value.y],gust:[round(gustLo),round(gustHi)],
        elevation:round(sun.elevationDeg),azimuth:round(sun.azimuthDeg),oneMetreShadowEN:lit?[round(-dir.x/dir.y),round(dir.z/dir.y)]:null,
        entered,left,swaps,trace});
      console.log(site,hhmm,tier,row.id,round(off_m),trace[0].lanes,straight,curved,split,round(wheelError));
    }
  }
}
assert.equal(results.length,16);
writeFileSync(new URL('circuit.json',import.meta.url),JSON.stringify({date,results},null,2)+'\n');
