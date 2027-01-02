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
import { steelwork, towerPost, TOWER } from './ferris-steel-1893.js';

const foot = 0.3048;
const rim = 125 * foot;
const inside = rim - 40 * foot;
const axle = 140 * foot;
const cars = 36;
const step = 2 * Math.PI / cars;
const iron = 0x4e5456;
const dark = 0x33373a;
const edge = 0x5d6363;
const ocher = 0xc68d4a;
const trim = 0xf6ddad;
// The towers stood in a lighter grey than the wheel (the street view's sunlit plates).
const steel = 0x636a69;
const shade = 0x474d4d;
const side = 15 * foot;

/** The wheel's frame for whatever hangs on it (T-4428: its lamps, fair-lighting-1893.js): metres, the
 *  wheel turning in the x-y plane about the axle at `axle` over the base, its two faces at z = +-side. */
export const FERRIS_FRAME = Object.freeze({ foot, rim, inside, axle, side, cars });
/** A point up one of a tower's four stanchions, in the station's frame: `sign` the tower (z side),
 *  `xSide` -1/1 west/east leg, `outer` 0/1 inner/outer leg, `t` 0 at the shoe to 1 at the bearing. */
export function ferrisPost(sign, xSide, outer, t) {
  return towerPost(sign, xSide, outer, t);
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

  // A striped standard leans out from each bearing (plates 91 and 105).
  function standard(sign) {
    const z = sign * (TOWER.near + TOWER.farTop) / 2, h = 7.4, lean = 0.36 * sign;
    const base = new THREE.Vector3(0, axle + 0.6, z), head = new THREE.Vector3(0, axle + 0.6 + h, z + lean * h);
    beam(base, head, 0.11, 0xddd1af);
    box(head.x, head.y + 0.05, head.z, 0.2, 0.2, 0.2, ocher);
    const roof = head.y - 0.12;
    flagPanels((tint, ...points) => {
      const start = positions.length / 3;
      const [a,b,c] = points.map(p => p.xyz);
      const nz = Math.sign((b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]));
      rgb.setHex(tint);
      for (const {xyz,wind} of points) {
        cloth[positions.length / 3] = wind;
        positions.push(xyz[0], xyz[1], xyz[2] - lean * (roof - xyz[1]));
        normals.push(0, 0, nz);
        colors.push(rgb.r, rgb.g, rgb.b);
      }
      indices.push(start, start+1, start+2, start, start+2, start+3);
    }, [0,head.z], [-3.7,head.z], roof, 13*.15, light,
    {colors:[0xa33835, 0xf6edda], bands:13, canton:0x354970});
  }

  function face(tint,a,b,c,d) {
    const k=positions.length/3;
    rgb.setHex(tint);
    const u=b.map((v,i)=>v-a[i]), w=c.map((v,i)=>v-a[i]);
    const out=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]], size=Math.hypot(...out)||1;
    for (const p of d?[a,b,c,d]:[a,b,c]) {
      positions.push(...p);
      normals.push(out[0]/size,out[1]/size,out[2]/size);
      colors.push(rgb.r,rgb.g,rgb.b);
    }
    indices.push(k,k+1,k+2);
    if (d) indices.push(k,k+2,k+3);
  }
  // A turned fitting about a vertical line: [height, radius] from the bottom up.
  function turned(x,z,rings,sides,tint) {
    rgb.setHex(tint);
    for (let j=1;j<rings.length;j++) {
      const [h0,r0]=rings[j-1],[h1,r1]=rings[j], dh=h1-h0, dr=r1-r0, l=Math.hypot(dh,dr);
      if (!l) continue;
      const k=positions.length/3;
      for (let i=0;i<=sides;i++) {
        const t=i%sides*2*Math.PI/sides, a=Math.sin(t), b=Math.cos(t);
        for (const [h,r] of [[h0,r0],[h1,r1]]) {
          positions.push(x+a*r,h,z+b*r); normals.push(a*dh/l,-dr/l,b*dh/l); colors.push(rgb.r,rgb.g,rgb.b);
        }
        if (i===sides) continue;
        const q=k+2*i;
        if (r0) indices.push(q,q+2,q+3);
        if (r1) indices.push(q,q+3,q+1);
      }
    }
  }
  // Keep both leaves in the stationary batch. Record the hinge and
  // vertex span while stamping so we can swing just the selected gate.
  const leaves=[];
  function gateLeaf(index,sign,side,x,z,draw) {
    const first=positions.length/3;
    draw();
    leaves.push({index,sign,side,x,z,first,end:positions.length/3});
  }
  ferrisStation({access,e,n,base,box,beam,face,turned,light,levels:platformLevels,gateLeaf});
  const works = steelwork({ positions, normals, colors, indices, rgb, light });
  // The forged axle: 32 inches through and 45 feet long.
  hub(0, 32 * foot / 12, 45 * foot, edge);
  for (const sign of [-1, 1]) {
    standard(sign);
    works.tower(sign, { steel, shade, dark });
  }

  // Keep fixed steelwork and the two bearing flags separate from the
  // rotating wheel. The cars share one geometry and translate without
  // inheriting the rotation of their supporting rods.
  const station = batch('ferris-wheel-1893',1,true);
  works.wheel({ rim, inside, side, axle, cars, iron, bright: edge, dark });
  const wheel=batch('ferris-wheel-1893:rim');
  wheel.geometry.translate(0,-axle,0);
  wheel.position.y+=axle;

  // Nine by thirteen by twenty-seven feet. Five broad lights along each
  // side. Both ends have a centre door, glazed transom and brass pull.
  const w=13*foot, d=27*foot, h=cabinHeight;
  const cream=0xaca28b, walnut=0x764932;
  // Read from plates 91 and 105 and the near view of a car at its platform: a low band of boards, tall
  // lights with a darker upper sash, clear glass seen right through, a shallow curved roof and a
  // dark iron floor frame showing below the boards.
  // T-4953: beside the white halls of plate 91 the cars read nearly as dark as the rim, and from below
  // (the street view) their floors are close to black.
  const body=0x8f8671, roofing=0x4a4540, sash=0x5a5a53, frame=0x292827;
  const sill=-h+.47, eave=-.42, head=eave-.1, rail=-1.06;
  const both=(tint,a,b,c,d)=>{ works.quad(tint,...[a,b,c,d].map(p=>new THREE.Vector3(...p))); works.quad(tint,...[d,c,b,a].map(p=>new THREE.Vector3(...p))); };
  function carriage(passenger) {
    // Timber boards in the car the visitor rides. Finishes and plank widths are estimates.
    if (passenger) for (let i=0;i<20;i++) box((i-9.5)*w/20,-h-.027,0,w/20-.004,.054,d,i%3 ? 0x95603e : 0x865535);
    else box(0,-h-.027,0,w,.054,d,0x2e2a27);
    // the floor frame: a deep channel round the edge and bearers across
    for (const s of [-1,1]) {
      box(s*(w/2-.03),-h-.17,0,.1,.24,d+.1,frame);
      box(0,-h-.17,s*(d/2-.02),w-.16,.24,.1,frame);
      if (!light) box(s*.72,-h-.15,0,.12,.19,d-.14,frame);
    }
    if (!light) for (const z of [-2.6,0,2.6]) box(0,-h-.13,z,w-.16,.15,.12,frame);
    // the roof: a low segment across the car, closed at the ends, with a light fascia at the eaves
    const half=w/2+.13, long=d/2+.14, n=light ? 4 : 8, arc=i=>{const t=i/n*2-1; return [t*half,eave+.02+.56*(1-Math.abs(t)**2.3)];};
    for (let i=0;i<n;i++) {
      const [x0,y0]=arc(i), [x1,y1]=arc(i+1);
      works.quad(roofing,...[[x0,y0,long],[x1,y1,long],[x1,y1,-long],[x0,y0,-long]].map(p=>new THREE.Vector3(...p)));
      works.quad(0x8d8168,...[[x0,y0-.03,-long],[x1,y1-.03,-long],[x1,y1-.03,long],[x0,y0-.03,long]].map(p=>new THREE.Vector3(...p)));
      for (const s of [-1,1]) both(0x5a5348,[x0,eave,s*(d/2+.02)],[x1,eave,s*(d/2+.02)],[x1,y1,s*(d/2+.02)],[x0,y0,s*(d/2+.02)]);
    }
    for (const s of [-1,1]) {
      const end=s*d/2;
      box(s*(w/2+.07),eave-.03,0,.1,.1,d+.3,cream);
      box(0,eave-.03,s*(d/2+.08),w+.04,.1,.1,cream);
      if (!light) box(s*(w/2-.03),head,0,.1,.12,d,cream);
      if (!light) box(0,head,s*(d/2-.03),w,.12,.1,cream);
      // the boarded band under the lights, with its sill
      box(s*(w/2-.03),(sill-h)/2,0,.09,sill+h,d,body);
      if (!light) box(s*(w/2-.01),sill,0,.17,.06,d+.06,cream);
      if (!light) box(s*(w/2-.03),rail,0,.05,.045,d,cream);
      for (const t of [-1,1]) {
        const x=t*(w/4+.28), wide=w/2-.56;
        box(x,(sill-h)/2,end-s*.03,wide,sill+h,.09,body);
        if (!light) box(x,sill,end-s*.01,wide,.06,.17,cream);
        if (!light) box(x,rail,end-s*.03,wide,.045,.05,cream);
        box(t*.57,(eave-h)/2,end-s*.02,.11,eave+h,.13,cream);
      }
      for (let j=0;j<=5;j++) {
        const z=(j/5-.5)*(d-.12);
        box(s*(w/2-.04),(eave+sill)/2,z,.13,eave-sill,j%5 ? .1 : .15,cream);
      }
      if (!passenger) {
        // obscured upper sashes, and the iron guards over the lower lights
        const x=s*(w/2-.045), wide=(d-.12)/5;
        both(sash,[x,rail,-d/2+.1],[x,rail,d/2-.1],[x,head-.05,d/2-.1],[x,head-.05,-d/2+.1]);
        for (const t of [-1,1]) both(sash,[t*.63,rail,end-s*.045],[t*(w/2-.1),rail,end-s*.045],[t*(w/2-.1),head-.05,end-s*.045],[t*.63,head-.05,end-s*.045]);
        if (!light) for (let j=0;j<5;j++) for (let k=1;k<5;k++) {
          const z=(j-2+(k/5-.5))*wide;
          both(frame,[x,sill,z-.011],[x,sill,z+.011],[x,rail,z+.011],[x,rail,z-.011]);
        }
        door(end);
      } else if (s>0) door(end);
    }
    // T-4619: the Tribune's "forty revolving chairs, made of wire and screwed to the floor"
    // (ferris-cabin-1893.js has their places). Each is a plate, a post, a round seat and a
    // hooped wire back; in the other cars a seat and a back are enough to read through the lights.
    for (const c of cabinChairs()) {
      if (passenger) chair(c.x,c.z,c.yaw);
      else if (!light) {
        const r=.17, S=Math.sin(c.yaw), C=Math.cos(c.yaw), p=(a,b,q)=>[c.x+a*C+q*S,-h+b,c.z-a*S+q*C];
        works.quad(0x4c4034,...[p(-r,.45,r),p(r,.45,r),p(r,.45,-r),p(-r,.45,-r)].map(q=>new THREE.Vector3(...q)));
        both(0x2f3033,p(-r,.45,-r),p(r,.45,-r),p(r,.84,-r),p(-r,.84,-r));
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
    const s=Math.sign(end), z=end-s*.02;
    box(0,-h+.44,z,1.03,.88,.08,body);
    if (!light) box(0,-h+.44,z,.78,.6,.1,cream);
    if (!light) box(0,eave-.2,z,1.03,.1,.08,cream);
    for (const sign of [-1,1]) {
      box(sign*.47,(eave-h+.8)/2,z,.09,eave+h-.84,.08,cream);
      if (!light) box(.38,-1.75,z+sign*.07,.044,.32,.048,0x9a7b45);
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
