// SPDX-License-Identifier: GPL-3.0-or-later
// T-4568: exercise the actual pose pack, venue data, draw lists and transforms.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { gunzipSync } from 'node:zlib';

const web=new URL('../renderers/web/',import.meta.url);
const file=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const hooks=registerHooks({resolve(spec,ctx,next) {
  if(spec==='three') return {url:new URL('vendor/three-0.185.1/three.module.js',web).href,shortCircuit:true};
  return next(spec,ctx);
}});
const { Vector3, Matrix4 }=await import('three');
const {beginPerformance}=await import('../renderers/web/js/human-performance.js');
const {ballStand,wingsStand,floridaStand,wildStand,performanceAt,journey}=await import('../renderers/web/js/stand-audience.js');
const {createBallCrowd}=await import('../renderers/web/js/ball-crowd-1871.js');
const {wildWestAudience}=await import('../renderers/web/js/wild-west-audience-1893.js');
const {standRenderer,readPoses,gesture}=await import('../renderers/web/js/stand-figures.js');
hooks.deregister();

const data=gunzipSync(readFileSync(new URL('js/stand-poses.bin',web)));
const pack=await readPoses(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
assert.equal(pack.poses.length,4);
for(const {geom,mouth,lap} of pack.poses) {
  assert.ok(mouth.y-lap.y>.35);
  assert.equal(geom.morphAttributes.position.length,14);
  assert.ok(geom.index.count<18000);
  for(const p of geom.morphAttributes.position) assert.equal(p.count,geom.attributes.position.count);
}
const doc=file('humans/ball_games_1871');
const wings=file('context/1933').fair_districts.flatMap(d=>d.buildings).find(r=>r.id==='pageant_grandstand');
const ground=()=>178;
const date='1871-09-29';
let fire=false;
const ball=createBallCrowd({doc,people:file('humans/inside_1871').people,date:()=>date,hour:()=>16,off:()=>fire});
const fallback=wildWestAudience({ground});
fallback.update('15:00','1893-05-07');
const sample=eye=>fallback.riders(eye).map(r=>r.m);
assert.deepEqual(sample({e:4000,n:-11683}),sample({e:4150,n:-11683}));
fallback.dedicated=true;
assert.equal(sample({e:4000,n:-11683}).length,0);
const standing=ball.outdoors({e:doc.placement.local_e,n:doc.placement.local_n},600,5000,true);
assert.ok(standing.length && standing.every(r=>!/^ball:t\d+:/.test(r.person)));
assert.equal(performanceAt('ball','1871-01-01','16:00',ball),null);
fire=true;
assert.equal(performanceAt('ball',date,'16:00',ball),null);
fire=false;
assert.equal(performanceAt('wild','1893-05-07','12:00'),null);
assert.equal(performanceAt('florida','1933-03-01','13:00'),null);

const stands=[await wildStand(ground),ballStand(doc,ground),floridaStand(178),wingsStand(wings,ground)];
const api=standRenderer(pack,stands,ball);
const dates=['1893-05-07',date,'1933-07-04','1933-07-04'];
const testTimes=[['14:45','17:30'],['14:37','17:20'],['09:19','21:28'],['10:34','21:40']];
for(const [i,s] of api.sections.entries()) {
  const {seats,name}=s.stand;
  const day=dates[i];
  const positions=new Set(seats.map(p=>p.pos.map(x=>x.toFixed(3)).join(',')));
  assert.equal(positions.size,seats.length);
  assert.equal(new Set(seats.map(p=>p.palette)).size,12);
  assert.ok(seats.length>[11000,1500,500,1300][i],name+' capacity');
  const pair=seats.findIndex(p=>p.side && !p.delay);
  assert.ok(pair>=0 && seats.some(p=>!p.side));
  const a=seats[pair], b=seats[pair+1];
  assert.ok(a.party===b.party && b.delay>0 && a.side===-b.side);
  const t=28-a.phase*23;
  assert.ok(gesture(a,t).turn>.5 && gesture(b,t).turn>.5);
  const eater=seats.find(p=>p.snack<.10 && !p.side);
  assert.equal(gesture(eater,49-eater.seed*34).lift,1);
  assert.ok(seats.some(p=>p.snack>.14 && p.snack<.23));
  for(const p of seats.filter((_,i)=>i%233===0)) {
    for(const reverse of [false,true]) {
      const start=journey(p,0,reverse), end=journey(p,p.duration+1.6,reverse);
      assert.equal(start.opacity,0);
      assert.equal(end.walk+end.rise,0);
      assert.ok(new Vector3(...end.pos).distanceTo(new Vector3(...p.pos))<1e-6);
      for(const time of [...p.route.times,p.duration]) {
        const left=journey(p,time-.001,reverse), right=journey(p,time+.001,reverse);
        assert.ok(new Vector3(...left.pos).distanceTo(new Vector3(...right.pos))<.02,name+' turn continuity');
      }
    }
  }
  const eye=new Vector3(...a.pos), far=eye.clone().addScalar(180);
  const draw=(eye,hour='16:00',dt=.5,tier='full',reduced=false)=>api.update(eye,dt,day,hour,tier,true,reduced);
  draw(far);
  const full=s.mesh.count;
  assert.ok(s.mesh.visible && full>seats.length*.5);
  const ids=seats.slice(0,full).map(p=>p.id);
  for(const [tier,max] of [['full',160],['balanced',96],['light',48]]) {
    for(const camera of [eye,eye,eye,far,eye]) {
      draw(camera,'16:00',.5,tier);
      assert.deepEqual(seats.slice(0,s.mesh.count).map(p=>p.id),ids);
      assert.ok(api.stats.bodies<=max);
      if(camera===far) assert.equal(api.stats.bodies,0);
    }
  }
  assert.ok(api.stats.bodies>0);
  // Talk uses the same seated figure, with no new draw or per-seat rig.
  const key='spectator:'+name+':'+a.id;
  const listener=()=>api.nearby(eye.x,-eye.z,6,eye.y+1).find(x=>x.actor.id===key)?.actor;
  const actor=listener();
  assert.ok(actor && actor.seated && !actor.disposed,name+' local seat');
  assert.equal(actor,listener());
  assert.equal(actor.extraId,'extra:'+([1,2].includes(a.dress)?'f':'m')+':'+key);
  assert.equal(api.nearby(eye.x,-eye.z,6,eye.y+20).length,0);
  const figures=api.group.children.filter(m=>m.morphTexture);
  const seated=figures[a.dress], matrix=new Matrix4();
  function turns() {
    const pose={morphTargetInfluences:new Float32Array(14)};
    for(let index=0;index<seated.count;index++) {
      seated.getMatrixAt(index,matrix);
      if(Math.hypot(matrix.elements[12]-eye.x,matrix.elements[14]-eye.z)>.01) continue;
      seated.getMorphAt(index,pose);
      return pose.morphTargetInfluences;
    }
    assert.fail(name+' lost the seated figure');
  }
  const drawCount=api.group.children.length;
  const player=beginPerformance(actor);
  player.speak({text:'Can you see from there?',delivery:'talk',duration:4,voiced:true});
  for(const side of [-1,1]) {
    const listenerEye=eye.clone().add(new Vector3(side*1.6*Math.cos(a.yaw),1,-side*1.6*Math.sin(a.yaw)));
    for(let frame=0;frame<12;frame++) draw(listenerEye,'16:00',.05);
    const weights=turns();
    assert.ok(weights[side>0?1:0]>.75 && weights[2]<.05,name+' turns toward the visitor');
    assert.equal(api.group.children.length,drawCount);
    assert.equal(actor,listener());
  }
  player.end();
  for(let frame=0;frame<16;frame++) draw(eye,'16:00',.1);
  assert.equal(actor.conversation,null);
  draw(eye,'16:00',.1,'full',true);
  const frozen=turns();
  const quiet=beginPerformance(actor,{reducedMotion:true});
  draw(eye,'16:00',.1,'full',true);
  assert.deepEqual(turns(),frozen);
  quiet.end();
  draw(far);
  assert.ok(actor.disposed && !listener());
  draw(eye);
  assert.ok(listener() && listener()!==actor && listener().extraId===actor.extraId);
  const [entry,exit]=testTimes[i];
  for(const hour of [entry,exit]) {
    draw(eye,hour);
    assert.ok(s.mesh.count>0 && s.mesh.count<full);
    let m;
    for(let step=0;step<60 && !m;step++) {
      draw(eye,hour,.5);
      m=seats.find(p=>p.moving?.walk===1 && p.moving.opacity===1);
    }
    assert.ok(m,name+' '+hour+' has walkers');
    assert.ok(!api.nearby(m.pos[0],-m.pos[2],6,m.pos[1]+1).some(x=>x.actor.id==='spectator:'+name+':'+m.id));
    const pos=m.moving.pos;
    draw(eye,hour,0);
    assert.deepEqual(m.moving.pos,pos);
    draw(eye,hour,1,'full',true);
    assert.deepEqual(m.moving.pos,pos);
    draw(eye,hour,.1);
    assert.notDeepEqual(m.moving?.pos,pos);
  }
  draw(eye,'04:00');
  assert.ok(!s.mesh.visible && api.stats.bodies===0);
  assert.equal(api.nearby(eye.x,-eye.z,6,eye.y+1).length,0);
  console.log(name,full,'of',seats.length,'seats at 16:00, approach, entry and exit OK');
}
api.dispose();
