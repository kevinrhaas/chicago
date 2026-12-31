// SPDX-License-Identifier: GPL-3.0-or-later
// Chicago Tribune, June 18, 1893. The wheel lies in the east/west plane,
// carried by one tapering tower on either side of a north/south axle.
// The cars hang vertically from their own pivots, even on the upper arc.
import * as THREE from 'three';
import { CABIN, cabinChairs } from './ferris-cabin-1893.js';
import { flagPanels } from './roof-cloth-1893.js';
import { reducedMotion } from './motion.js';
import { ferrisStation } from './ferris-station-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const foot = 0.3048;
const rim = 125 * foot;
const inside = rim - 40 * foot;
const axle = 140 * foot;
const cars = 36;
const step = 2 * Math.PI / cars;
const iron = 0x424346;
const dark = 0x303239;
const edge = 0x635950;
const ocher = 0xc68d4a;
const trim = 0xf6ddad;
const glass = 0x374756;
const side = 15 * foot;

/** The wheel's frame for whatever hangs on it (T-4428: its lamps, fair-lighting-1893.js): metres, the
 *  wheel turning in the x-y plane about the axle at `axle` over the base, its two faces at z = +-side. */
export const FERRIS_FRAME = Object.freeze({ foot, rim, inside, axle, side, cars });
/** A point up one of a tower's four stanchions, in the station's frame: `sign` the tower (z side),
 *  `xSide` -1/1 west/east leg, `outer` 0/1 inner/outer leg, `t` 0 at the shoe to 1 at the bearing. */
export function ferrisPost(sign, xSide, outer, t) {
  const half = 25 * foot + (3 * foot - 25 * foot) * t;
  const spread = 40 * foot + (6 * foot - 40 * foot) * t;
  return [xSide * half, axle * t, sign * (5.25 + outer * spread)];
}

// Higinbotham p. 88 gives about 25 minutes for the complete ride.
// Six loading stops followed by one through turn (Chicagology introduction).
// The split, dwell and acceleration are estimates. Integrate speed so
// each stop meets the service platforms without an angular jump.
const loadingSeconds = 900, throughSeconds = 600;
function ramp(t, duration) {
  const ease = 4;
  if (t <= 0) return 0;
  if (t >= duration) return 1;
  if (t < ease) return t*t/(2*ease*(duration-ease));
  if (t > duration-ease) return 1-ramp(duration-t,duration);
  return (t-ease/2)/(duration-ease);
}

const cycle=loadingSeconds+throughSeconds;
export function ferrisAngle(seconds) {
  const t=seconds%cycle;
  if (t >= loadingSeconds) return 2*Math.PI * (1+ramp(t-loadingSeconds,throughSeconds));
  const section = loadingSeconds/6;
  return Math.PI/3 * (Math.floor(t/section)+ramp(t%section,section-20));
}

// All six stationary car thresholds come from the same dimensions as
// the rotating batch. Boarding is from the north, exit to the south.
const cabinHeight = 9 * foot;
export const platformLevels = Array.from({length:3}, (_,i) => {
  const angle = (i+.5)*step;
  return { x:rim*Math.sin(angle), floor:axle-rim*Math.cos(angle)-cabinHeight };
});

export function createCustom(building, ground, confidence, detail, access={}) {
  const light = detail === 'light';
  const feet = building.parts.slice(0, 2).flatMap(part => part.pts);
  const e = feet.reduce((sum, p) => sum + p[0], 0) / feet.length;
  const n = feet.reduce((sum, p) => sum + p[1], 0) / feet.length;
  const base = Math.min(...feet.map(([x, y]) => ground(x, y)));
  const positions = [], colors = [], normals = [], indices = [];
  const cloth = [];
  const unitBox = new THREE.BoxGeometry();
  const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, light ? 12 : 24);
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const rgb = new THREE.Color();
  const turn = new THREE.Quaternion();

  // Indexed, vertex-colored batches reuse the two primitives even in
  // Full, where the car mullions alone would otherwise need hundreds.
  function stamp(primitive, tint, x, y, z, w, h, d, rotation) {
    const offset = positions.length / 3;
    const { position, normal } = primitive.attributes;
    rgb.setHex(tint);
    for (let i = 0; i < position.count; i++) {
      v.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d);
      if (rotation) v.applyQuaternion(rotation);
      positions.push(v.x + x, v.y + y, v.z + z);
      v.fromBufferAttribute(normal, i);
      if (rotation) v.applyQuaternion(rotation);
      normals.push(v.x, v.y, v.z);
      colors.push(rgb.r, rgb.g, rgb.b);
    }
    for (const i of primitive.index.array) indices.push(offset + i);
  }
  function box(x, y, z, w, h, d, tint) {
    stamp(unitBox, tint, x, y, z, w, h, d);
  }
  const span = new THREE.Vector3();
  function beam(a, b, section, tint = iron) {
    span.subVectors(b, a);
    const length = span.length();
    turn.setFromUnitVectors(up, span.normalize());
    stamp(unitBox, tint, (a.x+b.x)/2, (a.y+b.y)/2, (a.z+b.z)/2,
      section, length, section, turn);
  }
  function hub(z, diameter, depth, tint) {
    turn.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    stamp(drum, tint, 0, axle, z, diameter, depth, diameter, turn);
  }
  function point(angle, r, z) {
    return new THREE.Vector3(Math.sin(angle) * r, axle + Math.cos(angle) * r, z);
  }

  // The ground photograph and the colored Picturesque view show an
  // arched passage under the tower and flags above the axle bearings.
  // Span, panel divisions, cloth and matching treatment on the opposite
  // side are reconstructed. Stay within the existing tower footprints.
  function towerTrim(sign) {
    const z = sign * 6.35;
    box(0, axle + 1.95, z, 0.12, 5.9, 0.12, 0xddd1af);
    box(0, axle + 4.98, z, 0.19, 0.19, 0.19, ocher);
    // Each bearing carries a striped standard with a dark canton.
    flagPanels((tint, ...points) => {
      const start = positions.length / 3;
      const [a,b,c] = points.map(p => p.xyz);
      const nz = Math.sign((b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]));
      rgb.setHex(tint);
      for (const {xyz,wind} of points) {
        cloth[positions.length / 3] = wind;
        positions.push(...xyz);
        normals.push(0, 0, nz);
        colors.push(rgb.r, rgb.g, rgb.b);
      }
      indices.push(start, start+1, start+2, start, start+2, start+3);
    }, [0,z], [-4.8,z], axle + 4.7, 13*.194, light,
    {colors:[0xa33835, 0xf6edda], bands:13, canton:0x354970});
    const cover = 0x66817a;
    const steps = light ? 8 : 14;
    for (const direction of [-1, 1]) {
      const x = direction * 5.25;
      for (const d of [5.67, 11.2, 16.65]) {
        box(x, 2.06, sign * d, 0.22, 4.12, 0.22, dark);
      }
      box(x, 4.11, sign * 11.4, 0.34, 0.36, 12, edge);
      box(x, 1.59, sign * 11.4, 0.2, 3.18, 12, cover);
      box(x, 3.19, sign * 11.4, 0.29, 0.09, 12, trim);
    }
    const arc = i => {
      const t = (i / steps - 0.5) * Math.PI;
      return new THREE.Vector3(5.25 * Math.sin(t), 4.11 + 1.92 * Math.cos(t), 11.4 * sign);
    };
    for (let i = 0; i < steps; i++) {
      const a = arc(i), b = arc(i + 1);
      turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(b.y - a.y, b.x - a.x));
      stamp(unitBox, cover, (a.x + b.x) / 2, (a.y + b.y) / 2, a.z,
        a.distanceTo(b) + 0.05, 0.14, 12, turn);
      stamp(unitBox, 0xb4bda9, (a.x + b.x) / 2, (a.y + b.y) / 2, 17.46 * sign,
        a.distanceTo(b) + 0.08, 0.56, 0.16, turn);
      if (!light) {
        beam(a.setZ(17.56 * sign), b.setZ(17.56 * sign), 0.08, edge);
        stamp(unitBox, dark, a.x, a.y, 17.57 * sign, 0.08, 0.62, 0.09, turn);
      }
    }
  }

  function face(tint,a,b,c,d) {
    const k=positions.length/3;
    rgb.setHex(tint);
    const nz=Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
    for (const p of [a,b,c,d]) {
      positions.push(...p);
      normals.push(0,0,nz);
      colors.push(rgb.r,rgb.g,rgb.b);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  // Keep both leaves in the stationary batch. Record the hinge and
  // vertex span while stamping so we can swing just the selected gate.
  const leaves=[];
  function gateLeaf(index,sign,side,x,z,draw) {
    const first=positions.length/3;
    draw();
    leaves.push({index,sign,side,x,z,first,end:positions.length/3});
  }
  ferrisStation({access,e,n,base,box,beam,face,light,levels:platformLevels,gateLeaf});
  hub(0, 32 * foot / 12, 45 * foot, dark);
  for (const sign of [-1, 1]) {
    towerTrim(sign);
    hub(sign * side, 16 * foot, 0.68, iron);
    hub(sign * (side + 0.41), 12 * foot, 0.18, edge);
    hub(sign * 6.25, 10 * foot, 0.42, iron);

    function post(xSide, outer, t) {
      return new THREE.Vector3(...ferrisPost(sign, xSide, outer, t));
    }
    for (const x of [-1, 1]) {
      for (const outer of [0, 1]) {
        const footPoint = post(x, outer, 0);
        box(footPoint.x, 0.5, footPoint.z, 1.54, 1.22, 1.54, 0x8f8778);
        if (light || !outer) {
          beam(footPoint, post(x, outer, 1), 0.65, iron);
        } else {
          // Open lattice on the two outer legs in the street photograph.
          // Keep the shoes and bearings fixed. Station visitors see daylight
          // between the paired chords and alternating web members.
          const at=(t,flange)=>{
            const v=post(x,outer,t);
            v.x+=flange*.267;
            return v;
          };
          for (const flange of [-1,1]) beam(at(0,flange),at(1,flange),.172,iron);
          const divisions=56;
          for (let j=0;j<divisions;j++) {
            const side=j%2?1:-1;
            beam(at(j/divisions,side),at((j+1)/divisions,-side),.096,edge);
          }
        }
      }
    }
    const bays = light ? 4 : 7;
    for (let k = 0; k < bays; k++) {
      const bottom = k / bays, top = (k + 1) / bays;
      for (const inner of [0, 1]) {
        beam(post(-1, inner, top), post(1, inner, top), 0.31, edge);
        // Keep the boarding entrance and canopy clear of cross braces.
        if (k === 0) continue;
        beam(post(-1, inner, bottom), post(1, inner, top), 0.19, dark);
        if (!light) beam(post(1, inner, bottom), post(-1, inner, top), 0.19, dark);
      }
      for (const x of [-1, 1]) {
        beam(post(x, 0, top), post(x, 1, top), 0.31, edge);
        beam(post(x, 0, bottom), post(x, 1, top), 0.2, dark);
        if (!light) beam(post(x, 1, bottom), post(x, 0, top), 0.2, dark);
      }
    }
    box(0, axle, sign * 6.16, 2.44, 1.16, 1.83, dark);
  }

  // Keep fixed steelwork and the two bearing flags separate from the
  // rotating wheel. The cars share one geometry and translate without
  // inheriting the rotation of their supporting rods.
  const station = batch('ferris-wheel-1893',1,true);
  for (let i=0; i<cars; i++) {
    const angle=(i+.5)*step, next=angle+step;
    for (const z of [-side,side]) {
      const outer=point(angle,rim,z);
      const inner=point(angle,inside,z);
      if (light) {
        // T-4576: the two rims are circles, not 36-sided polygons: each panel's chord is bent
        // in two here and in four on Full (a 144-gon, the kink under 3 degrees).
        const mid=angle+step/2;
        beam(outer,point(mid,rim,z),.51,edge);
        beam(point(mid,rim,z),point(next,rim,z),.51,edge);
        beam(inner,point(mid,inside,z),.35,iron);
        beam(point(mid,inside,z),point(next,inside,z),.35,iron);
      } else {
        // Open web and twin flanges of the two circular trusses.
        for (const [radius,depth] of [[rim,.55],[inside,.35]]) {
          for (const s of [-1,1]) {
            const r=radius+s*depth/2;
            for (let j=0;j<4;j++) beam(point(angle+step*j/4,r,z),point(angle+step*(j+1)/4,r,z),.128,edge);
          }
          const count=radius===rim ? 12 : 8;
          for (let j=0; j<count; j++) {
            const d=j%2===0 ? depth/2 : -depth/2;
            beam(point(angle+step*j/count,radius+d,z),
              point(angle+step*(j+1)/count,radius-d,z),.069,iron);
          }
        }
      }
      beam(inner,outer,.25);
      beam(inner,point(next,rim,z),.17);
      if (!light) beam(outer,point(next,inside,z),.096,edge);
      // Paired 2½-inch suspension rods, fanning out at the inner crown.
      for (const s of [-1,1]) beam(point(angle,2.2,z),point(angle+s*step*.5,inside,z),light?.09:.064,dark);
      if (!light) {
        for (const joint of [inner,outer]) box(joint.x,joint.y,z,.54,.55,.31,edge);
      }
    }
    beam(point(angle,rim,-side),point(angle,rim,side),.19);
    beam(point(angle,inside,-side),point(angle,inside,side),.21);
    if (!light) beam(point(angle,inside,-side),point(next,inside,side),.14);
  }
  const wheel=batch('ferris-wheel-1893:rim');
  wheel.geometry.translate(0,-axle,0);
  wheel.position.y+=axle;

  // Nine by thirteen by twenty-seven feet. Five broad lights along each
  // side. Both ends have a centre door, glazed transom and brass pull.
  const w=13*foot, d=27*foot, h=cabinHeight;
  const cream=0xf3dfb0, walnut=0x764932;
  // At street distance one opaque mass stands in for the glazing. In
  // the occupied car the actual lights and both doorways must be clear.
  function carriage(passenger) {
    if (passenger) {
      // Timber boards, dadoes, sills, cornice and the end door frames.
      // Finishes and plank widths are estimates. Leave a clear aisle.
      for (let i=0;i<20;i++) box((i-9.5)*w/20,-h-.027,0,w/20-.004,.054,d,i%3 ? 0x95603e : 0x865535);
      for (const sign of [-1,1]) {
        box(sign*(w/2-.05),-h+.41,0,.1,.82,d,ocher);
        box(sign*(w/2-.04),-1.92,0,.21,.072,d,walnut);
        box(sign*(w/2-.04),-.356,0,.19,.075,d,walnut);
        for (const t of [-1,1]) {
          box(t*(w/4+.26),-h+.41,sign*d/2,w/2-.52,.82,.1,ocher);
          box(t*(w/4+.26),-1.92,sign*d/2,w/2-.52,.075,.18,walnut);
        }
        box(0,-.39,sign*d/2,1.14,.14,.106,cream);
      }
      // T-4619: the Tribune's "forty revolving chairs, made of wire and screwed to the floor"
      // (ferris-cabin-1893.js has their places). Each is a plate, a post, a round seat and a
      // hooped wire back.
      for (const c of cabinChairs()) chair(c.x,c.z,c.yaw);
    } else {
      box(0,-h+.41,0,w,.82,d,ocher);
      box(0,-1.085,0,w-.092,1.71,d-.092,glass);
    }
    box(0,-.163,0,w+.135,.246,d+.19,0x9a5237);
    box(0,-.285,0,w+.15,.087,d+.20,cream);
    box(0,-h+(passenger ? -.1 : .046),0,w+.125,.108,d+.155,dark);
    for (const s of [-1,1]) {
      const end=s*d/2;
      if (!passenger) box(0,-1.875,end,w,.095,.118,cream);
      box(s*w/2,-1.875,0,.118,.095,d,cream);
      for (let j=0; j<=5; j++) {
        const z=(j/5-.5)*(d-.12);
        box(s*(w/2-.04),-1.097,z,.141,1.61,.115,cream);
        if (j<5 && !light) {
          box(s*(w/2+.008),-2.285,z+(d-.12)/10,.033,.447,1.374,walnut);
          box(s*(w/2+.03),-2.285,z+(d-.12)/10,.027,.38,1.31,0xd6a254);
        }
      }
      if (passenger) {
        if (s>0) door(end);
      } else {
        box(0,-1.47,end,1.038,2.31,.106,walnut);
        box(0,-1.095,end+s*.067,.854,1.25,.051,glass);
        box(0,-2.164,end+s*.067,.854,.609,.051,0xb17c42);
      }
      for (const t of [-1,1]) box(t*.569,-1.49,end,.109,2.357,.156,cream);
      if (!light) {
        if (!passenger) box(.373,-1.75,end+s*.125,.044,.341,.055,0xeac275);
        box(s*(w/2+.012),-.63,0,.076,.053,d,trim);
        if (!passenger) box(0,-.63,end+s*.076,w,.053,.038,trim);
        for (const t of [-1,1]) box(t*1.21,-1.214,end,.052,1.31,.089,trim);
        for (const t of [-1,1]) box(t*.941,-h-.064,s*1.91,.13,.148,4.02,iron);
      }
    }
  }
  function chair(x,z,yaw) {
    const wire=0x2f3033, seat=CABIN.seat, r=CABIN.chair/2;
    const spin=new THREE.Quaternion().setFromAxisAngle(up,yaw);
    // a point of the chair's own frame (a across, b up from the floor, c forward) in the car's
    const at=(a,b,c)=>[x+a*Math.cos(yaw)+c*Math.sin(yaw),-h+b,z-a*Math.sin(yaw)+c*Math.cos(yaw)];
    const put=(prim,tint,a,b,c,sw,sh,sd)=>stamp(prim,tint,...at(a,b,c),sw,sh,sd,spin);
    put(drum,wire,0,.008,0,.27,.016,.27);
    put(drum,wire,0,seat/2,0,.045,seat-.03,.045);
    put(drum,0x4c4034,0,seat-.016,0,2*r,.032,2*r);
    // the back: two wires up from the seat's rim and a hoop between them
    const top=seat+.4, back=-r+.02;
    for (const a of [-1,1]) put(unitBox,wire,a*(r-.05),(seat+top)/2,back,.014,top-seat,.014);
    put(unitBox,wire,0,top,back,2*r-.086,.014,.014);
    if (!light) {
      put(unitBox,wire,0,seat+.2,back,2*r-.086,.011,.011);
      for (const a of [-.07,.07]) put(unitBox,wire,a,(seat+top)/2+.1,back,.009,top-seat-.2,.009);
    }
  }
  function door(end) {
    box(0,-h+.44,end,1.03,.88,.106,walnut);
    box(0,-h+.44,end,.84,.67,.124,0xb17c42);
    for (const sign of [-1,1]) {
      box(sign*.48,-1.15,end,.08,1.43,.102,walnut);
      box(.38,-1.81,end+sign*.079,.044,.32,.048,0xeac275);
    }
  }
  carriage(false);
  const carsMesh=batch('ferris-wheel-1893:cars',cars);

  // One extra draw only while aboard. The open state replaces the
  // threshold door with a gangplank. Mirror the car for south-side exit.
  carriage(true);
  const shell=indices.length;
  door(-d/2);
  const closed=indices.slice(shell);
  indices.length=shell;
  box(0,-h-.045,-4.65,1.012,.088,1.12,walnut);
  for (const sign of [-1,1]) box(sign*.49,-h,-4.65,.034,.032,1.12,trim);
  const plank=indices.slice(shell);
  indices.length=shell;
  indices.push(...closed);
  const cabin=batch('ferris-wheel-1893:cabin');
  carsMesh.geometry.addEventListener('dispose',()=>{
    cabin.geometry.dispose();
    cabin.material.dispose();
  });
  cabin.position.set(0,0,0);
  carsMesh.add(cabin);
  cabin.visible=false;

  // The two visible ends of the drive on each side spin in the opposite
  // direction. The engine itself was sunk beneath the eastern half.
  const radius=4.5*foot;
  const center=2.853;
  const gap=8*foot;
  const ringCount=24;
  const onRim=(j,r)=>new THREE.Vector3(Math.sin(j*2*Math.PI/ringCount)*r,
    Math.cos(j*2*Math.PI/ringCount)*r,0);
  for (let j=0; j<ringCount; j++) {
    beam(onRim(j,radius-.13),onRim(j+1,radius-.13),.155,edge);
    if (j%3===0) beam(onRim(j,0),onRim(j,radius-.18),.147,iron);
    if (!light) beam(onRim(j,radius-.08),onRim(j,radius),.127,dark);
  }
  box(0,0,0,.44,.44,.29,edge);
  const gears=batch('ferris-wheel-1893:drive',4);
  unitBox.dispose();
  drum.dispose();

  const matrix=new THREE.Matrix4();
  carsMesh.position.copy(wheel.position);
  carsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  gears.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Keep the sphere in the same local frame as the moving instances.
  carsMesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),rim+6);
  gears.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,center,0),Math.hypot(gap,side)+radius+.5);
  let selected=-1;
  function pose(angle, totalAngle) {
    wheel.rotation.z=-angle;
    let slot=0;
    for (let i=0;i<cars;i++) {
      const phi=(i+.5)*step+angle;
      const x=rim*Math.sin(phi), y=rim*Math.cos(phi);
      if (i===selected) cabin.position.set(x,y,0);
      else carsMesh.setMatrixAt(slot++,matrix.makeTranslation(x,y,0));
    }
    carsMesh.count=slot;
    cabin.visible=selected>=0;
    let i=0;
    matrix.makeRotationZ(totalAngle*rim/radius);
    for (const x of [-gap,gap]) for (const z of [-side,side]) {
      gears.setMatrixAt(i++,matrix.setPosition(x,center,z));
    }
    gears.instanceMatrix.needsUpdate=carsMesh.instanceMatrix.needsUpdate=true;
  }
  pose(0,0);
  let seconds=0,last=0,offset=0,loading=null;
  const platforms=Array.from({length:6},(_,i)=>{
    const level=platformLevels[i<3 ? 2-i : i-3];
    return {e:e+(i<3 ? -1 : 1)*level.x,n:n+6.45,y:base+level.floor};
  });

  // A quarter turn about each upright folds the leaves back onto the
  // landing. The normal turns with the face. Undo before opening another.
  let gate=null;
  function swing(index,sign,direction) {
    const {position,normal}=station.geometry.attributes;
    for (const leaf of leaves) {
      if (leaf.index!==index || leaf.sign!==sign) continue;
      const turn=direction*sign*leaf.side;
      for (let i=leaf.first;i<leaf.end;i++) {
        const x=position.getX(i)-leaf.x, z=position.getZ(i)-leaf.z;
        position.setXYZ(i,leaf.x+turn*z,position.getY(i),leaf.z-turn*x);
        normal.setXYZ(i,turn*normal.getZ(i),normal.getY(i),-turn*normal.getX(i));
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  }
  function setGate(index,sign) {
    if ((!gate && !sign) || (gate?.index===index && gate.sign===sign)) return;
    if (gate) swing(gate.index,gate.sign,-1);
    gate=sign ? {index,sign} : null;
    if (gate) swing(index,sign,1);
    const end=sign ? plank : closed;
    cabin.geometry.index.array.set(end,shell);
    cabin.geometry.index.needsUpdate=true;
    cabin.geometry.setDrawRange(0,shell+end.length);
    cabin.rotation.y=sign===1 ? Math.PI : 0;
  }

  function dock(t) {
    if (!loading) loading={start:last,stop:Math.ceil(last/step)};
    const u=Math.min(1,Math.max(0,t));
    last=loading.start+(loading.stop*step-loading.start)*u*u*(3-2*u);
    pose(last%(2*Math.PI),last);
  }
  station.userData.ferris={
    e,n,base,platforms,duration:cycle,dock,
    // The middle of the through turn is the crown for a car that
    // starts straight down. Offset for this particular loading berth.
    /** T-4619: the middle of the occupied car's floor while a visitor is aboard, else null
     *  (ferris-cabin-1893.js seats its riders and stands its conductor by it). */
    cabinFloor() {
      return selected<0 ? null : {e:e+cabin.position.x,n,y:base+axle+cabin.position.y-h};
    },
    topTime(index) {
      return Math.round(loadingSeconds+throughSeconds/2+(index-2.5)*(throughSeconds-4)/cars);
    },
    ride(index,time,door=null) {
      if (!loading) dock(1);
      // At angle zero, slot 20 is the westernmost car at the platforms.
      // Align to the next set of cars without rewinding the pinions.
      selected=(20-index-loading.stop%cars+cars)%cars;
      const elapsed=Math.max(0,Math.min(cycle,time));
      last=loading.stop*step+(elapsed===cycle ? 4*Math.PI : ferrisAngle(elapsed));
      pose(last%(2*Math.PI),last);
      setGate(index,elapsed===0 && door==='north' ? -1 : elapsed===cycle && door==='south' ? 1 : 0);
      return {e:e+cabin.position.x,n,y:base+axle+cabin.position.y-h};
    },
    release() {
      if (!loading) return;
      setGate(-1,0);
      selected=-1;
      // Nine full turns are a whole number of pinion revolutions.
      last=offset=last%(18*Math.PI);
      seconds=0;
      loading=null;
      pose(last%(2*Math.PI),last);
    }
  };

  station.userData.advanceRide=(dt,elevation=30,paused=false)=>{
    if (loading || paused || !Number.isFinite(dt) || dt<=0 || elevation<=0 || reducedMotion() ||
        !station.visible || station.parent?.visible===false) return;
    // Rim to pinion ratio is 250/9. Retaining the completed circuits
    // keeps the gears continuous through a loading or cycle boundary.
    seconds=(seconds+dt)%(9*cycle);
    const angle=ferrisAngle(seconds);
    const total=offset+angle+4*Math.PI*Math.floor(seconds/cycle);
    if (total===last) return;
    last=total;
    pose(total%(2*Math.PI),total);
  };
  return [station,wheel,carsMesh,gears];

  function batch(name,count=1,fixed=false) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setAttribute('_confidence',new THREE.BufferAttribute(
      new Float32Array(positions.length/3).fill(1),1));
    geometry.setIndex(indices);
    if (fixed) tagFairCloth(geometry,cloth);
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.69});
    confidence?.patch(material);
    const mesh=count>1 ? new THREE.InstancedMesh(geometry,material,count) : new THREE.Mesh(geometry,material);
    mesh.position.set(e,base,-n);
    mesh.name='context:fair:'+name;
    mesh.receiveShadow=true;
    positions.length=colors.length=normals.length=indices.length=0;
    return mesh;
  }
}
