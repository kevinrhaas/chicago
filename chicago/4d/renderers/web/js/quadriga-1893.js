// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn pp. 40–42 and Official Views plate 13. Positive Z faces the Basin.
// The four abreast draw the car. The two riders behind them hold standards.
import * as THREE from 'three';
import { skin, limb } from './peristyle-figures-1893.js';

export function addQuadriga(add, cap, light) {
  const staff = 0xf4ebd9, fold = 0xd1c0a7, relief = 0xb7a68e;
  const sides = light ? 6 : 16;
  let x, z, scale;
  function place(g, a = 0, b = 0, d = 0, tint = staff) {
    add(g.scale(scale,scale,scale), x+a*scale, cap+b*scale, z+d*scale, tint);
  }
  // Sections [height, forward, half width, half depth, lateral shift].
  // The barrel uses upright sections running from the croup to the chest.
  // T-4576: every mass is one splined, round skin (peristyle-figures-1893.js) where it
  // was an eight-sided loft with straight runs between sections, so a flank swells, a
  // leg bends through its joints and the ends close in domes. `folds` pleats drapery.
  function form(rows, tint = staff, n = sides, barrel = false, folds = 0) {
    if (light && rows.length>4) rows=[rows[0],rows[Math.floor(rows.length/2)],rows.at(-2),rows.at(-1)];
    const rings = rows.map(([h,d,w,r=w,a=0]) => [[a,h,d],[w,0,0],barrel ? [0,r,0] : [0,0,-r]]);
    place(skin(rings,n,light ? {dome:.2,poles:1}
      : folds ? {sub:3,dome:.12,poles:1,folds,depth:.15} : {sub:3,dome:.5}),0,0,0,tint);
  }
  // Thin rods (reins, poles, the standards whose tips fix the 150 ft summit) stay the
  // plain four-sided rods they were; anything with girth is a round, domed member.
  function link(a,b,r,tint=staff,end=r) {
    if (!light && Math.max(r,end) >= .07) {
      place(limb([a,b],[r,end],r >= .15 ? 10 : 8,{dome:.7}),0,0,0,tint);
      return;
    }
    const v=new THREE.Vector3().subVectors(new THREE.Vector3(...b),new THREE.Vector3(...a));
    const g=new THREE.CylinderGeometry(end,r,v.length(),light ? 3 : 4,1,true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
    place(g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,tint);
  }
  function horse(s,outer) {
    const bow=outer ? .51 : 0, turn=outer ? s*.81 : -s*.17;
    form([[3,-1.95,.32,.41],[3,-1.57,.77,.89],[2.89,-.89,.66,.81],
      [2.8,.03,.77,.88],[2.94,1,.78,1],[2.99,1.58,.54,.68],[3.14,1.74,.25,.35]],staff,sides,true);
    form([[2.8,1,.58,.67],[3.55,.94,.68,1],[4.36-bow*.4,1.23,.52,.75,turn*.23],
      [5.05-bow,1.62,.4,.55,turn*.51],[5.37-bow,1.97,.33,.35,turn*.65]]);
    form([[4.34-bow,2.91,.19,.19,turn],[4.62-bow,2.81,.29,.33,turn],
      [5.02-bow,2.32,.42,.67,turn*.79],[5.42-bow,2.18,.38,.44,turn*.68],
      [5.59-bow,2.09,.21,.21,turn*.66]]);
    for (const k of [-1,1]) {
      link([turn*.66+k*.21,5.41-bow,2.09],[turn*.66+k*.34,5.9-bow,2.13],.123,staff,.015);
      const a=k*.43;
      for (const front of [true,false]) {
        const lift=front ? (k===s ? .72 : 0) : (k===s ? 0 : .36);
        const hoof=front ? (lift ? 1.47 : 1.19) : (lift ? -.99 : -1.79);
        const knee=front ? (lift ? 1.87 : 1.12) : -1.64;
        form([[lift,hoof,.204,.24,a],[lift+.21,hoof-.07,.17,.19,a],
          [lift+.46,hoof-.15,.113,.14,a],[1.25+lift*.7,knee,.164,lift ? .34 : .22,a],
          [2.36,front ? 1.26 : -1.08,.26,.38,a],[3.08,front ? 1.03 : -1.31,.347,.53,a]],
          staff,light ? 4 : 10);
      }
      if (!light) {
        place(new THREE.OctahedronGeometry(.066),turn*.74+k*.361,5.18-bow,2.46,relief);
        place(new THREE.OctahedronGeometry(.059),turn+k*.17,4.59-bow,3.07,relief);
        link([k*.47,3.8,1.57],[0,3.17,1.89],.072,relief);
        link([turn*.68+k*.36,5.36-bow,2.04],[turn*.76+k*.416,5.05-bow,2.45],.045,fold);
        link([turn*.76+k*.416,5.05-bow,2.45],[turn+k*.25,4.49-bow,2.93],.045,fold);
      }
    }
    form([[.55,-2.65,.1,.13,-.56*s],[1.4,-2.44,.29,.34,-.38*s],
      [2.7,-2.27,.26,.27,-.15*s],[3.44,-1.65,.23]],fold,light ? 3 : 8);
    if (!light) form([[3.6,.23,.18,.28],[4.47-bow*.4,.65,.28,.28,turn*.25],
      [5.2-bow,1.24,.23,.41,turn*.55],[5.54-bow,1.87,.16,.26,turn*.65]],fold,8);
  }
  // High waist and folded skirts on the guides. Shorter cloaks clear
  // the wheels and the riders' knees.
  function figure(s,rider) {
    const guide=s && !rider, foot=rider ? 1.34 : s ? 0 : 3.2;
    const lean=guide ? -s*.23 : 0;
    const h=foot+3.35;
    if (guide) form([[0,0,.71,.64],[.46,-.2,.8,.88,-s*.14],[1.6,-.09,.62,.58],
      [2.49,0,.42,.31,lean]],staff,light ? 5 : 24,false,8);
    else for (const k of [-1,1]) {
      const a=k*(rider ? .79 : .29);
      link([a,foot,0],[a,foot+1,.38],.16);
      link([a,foot+.93,.36],[k*.27,foot+2,0],.225,staff,.33);
    }
    form([[h-1.56,-.08,.55,.41],[h-1,0,.39,.32,lean],
      [h-.25,0,.63,.38,lean],[h,.03,.44,.29,lean]]);
    form([[h-.15,.01,.18,.17,lean],[h+.17,.03,.158,.19,lean],
      [h+.29,.137,.204,.216,lean],[h+.64,.04,.285,.34,lean],[h+.82,-.03,.265,.254,lean]]);
    if (!light) {
      form([[h+.31,-.17,.23,.2,lean],[h+.66,-.06,.354,.394,lean],
        [h+.85,-.047,.26,.312,lean],[h+.917,-.052,.11,.14,lean]],fold);
      place(new THREE.OctahedronGeometry(.09).scale(.67,1.35,1),lean,h+.486,.353);
      for (const k of [-1,1]) {
        place(new THREE.OctahedronGeometry(.045).scale(1.45,.61,.84),lean+k*.12,h+.561,.312,relief);
        link([lean+k*.34,h-.09,.21],[lean,h-.65,.39],.058,fold);
      }
      place(new THREE.CylinderGeometry(.401,.43,.106,16,1,true).scale(1,.99,.88),lean,h-.99,0,fold);
    }
    if (!guide) form([[foot+1,-.62,.86,.38],[h-1.42,-.45,.72,.38],
      [h-.2,-.2,.74,.29],[h,-.08,.36,.19]],fold,light ? 4 : 18,false,6);
    for (const k of [-1,1]) {
      const high=s && k!==s;
      const elbow=[lean+k*.91,h-(high ? .04 : .56),.25];
      const hand=[lean+k*(guide ? 1.42 : 1.13),h+(high ? .51 : -.53),guide ? .42 : 1];
      link([lean+k*.43,h-.22,0],elbow,.22,staff,.16);
      link(elbow,hand,.16,staff,.105);
      if (!light) {
        place(new THREE.SphereGeometry(.162,10,7),...hand);
        place(new THREE.SphereGeometry(.18,10,7),...elbow);
        if (guide) link(hand,[k*(high ? 1.89 : 2.2),high ? 4.56 : 3.61,.63],.042,relief);
        if (rider && !high) link(hand,[.27*k,4.54,2.91],.04,relief);
      }
      if (rider && high) {
        const u=hand[0];
        link([u,2.9,1],[u,10.5,1],.059,fold);
        place(new THREE.BoxGeometry(1.58,.84,.17),u,9.28,1);
        for (const j of [-1,1]) link([u,10.5,1],[u+j*.81,9.6,1],.043);
      }
    }
  }
  for (const s of [-1,1]) {
    x=s*1.18; z=2.21; scale=1;
    horse(s,false);
    x=s*4.54; z=2.52+.14*s; scale=.88;
    horse(s,true);
    x=s*2.96; z=4.39+.14*s; scale=1;
    figure(s,false);
    x=s*4.78; z=-3.25; scale=.84;
    horse(s,false);
    figure(s,true);
  }
  x=0; z=-2.85; scale=1;
  figure(0,false);
  // T-4576: the car was a box. In Full its front sweeps round in one curve from side
  // to side, to the same width, length and height, over a deck cut to the same plan.
  const sweep=(r,d,back,from=Math.PI)=>Array.from({length:17},(_,i)=>{
    const t=from+(Math.PI-2*from)*i/16;
    return new THREE.Vector2(-r*Math.cos(t),-.35-d*Math.sin(t));
  }).concat(back);
  if (light) {
    place(new THREE.BoxGeometry(3.43,.28,3.25),0,3.06,0,fold);
    place(new THREE.BoxGeometry(3.43,1.1,.3),0,3.62,1.51);
  } else {
    const deck=new THREE.Shape([new THREE.Vector2(-1.71,1.625),...sweep(1.71,1.31,[new THREE.Vector2(1.71,1.625)],0)]);
    place(new THREE.ExtrudeGeometry(deck,{depth:.28,bevelEnabled:false}).rotateX(-Math.PI/2),0,2.92,0,fold);
    const wall=new THREE.Shape([new THREE.Vector2(-1.71,.95),...sweep(1.71,1.31,[new THREE.Vector2(1.71,.95)],0),
      new THREE.Vector2(1.44,.95),...sweep(1.44,1.04,[new THREE.Vector2(-1.44,.95)],0).reverse().slice(1)]);
    place(new THREE.ExtrudeGeometry(wall,{depth:1.1,bevelEnabled:false}).rotateX(-Math.PI/2),0,3.07,0);
  }
  if (!light) {
    place(new THREE.TorusGeometry(.57,.128,8,24),0,3.27,1.71,fold);
    place(new THREE.OctahedronGeometry(.25),0,3.84,1.88);
  }
  link([-2.32,1.85,0],[2.32,1.85,0],.23,fold);
  for (const s of [-1,1]) {
    const a=s*2;
    place(new THREE.TorusGeometry(1.7,.15,light ? 3 : 8,light ? 12 : 40).rotateY(Math.PI/2),a,1.85,0);
    for (let j=0; j<8; j++) {
      const t=j*Math.PI/4;
      link([a,1.85,0],[a,1.85+1.69*Math.sin(t),1.69*Math.cos(t)],.11,fold);
    }
    link([s*1.15,1.85,0],[s*1.15,3,0],.19);
    link([s*1.3,3.71,light ? 1.46 : 1.15],[s*1.2,3.57,5.5],.091,fold);
    if (!light) {
      link([s*1.13,6.02,1],[s*1.17,4.52,7.96],.044,fold);
    }
  }
}
