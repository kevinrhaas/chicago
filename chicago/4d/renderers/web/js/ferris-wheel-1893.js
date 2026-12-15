// SPDX-License-Identifier: GPL-3.0-or-later
// Chicago Tribune, June 18, 1893. The wheel lies in the east/west plane,
// carried by one tapering tower on either side of a north/south axle.
// The cars hang vertically from their own pivots, even on the upper arc.
import * as THREE from 'three';
import { flagPanels } from './roof-cloth-1893.js';
import { reducedMotion } from './motion.js';
import { lettering } from './fair-signs-1893.js';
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

function angleAt(t) {
  if (t >= loadingSeconds) return 2*Math.PI * ramp(t-loadingSeconds,throughSeconds);
  const section = loadingSeconds/6;
  return Math.PI/3 * (Math.floor(t/section)+ramp(t%section,section-20));
}

export function createCustom(building, ground, confidence, detail, access) {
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

  // Three draws share the two source primitives. The towers stay fixed,
  // the rim turns and 36 copies of a single cabin hang from their pivots.
  function takeGeometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
    geometry.setIndex(indices.slice());
    positions.length=normals.length=colors.length=indices.length=0;
    return geometry;
  }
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
    const steps = light ? 6 : 10;
    for (const direction of [-1, 1]) {
      const x = direction * 5.25;
      for (const d of [5.67, 11.2, 16.65]) {
        box(x, 1.31, sign * d, 0.22, 2.62, 0.22, dark);
      }
      box(x, 2.68, sign * 11.4, 0.34, 0.36, 12, edge);
      box(x, 0.59, sign * 11.4, 0.2, 1.18, 12, cover);
      box(x, 1.19, sign * 11.4, 0.29, 0.09, 12, trim);
    }
    const arc = i => {
      const t = (i / steps - 0.5) * Math.PI;
      return new THREE.Vector3(5.25 * Math.sin(t), 2.74 + 2.56 * Math.cos(t), 11.4 * sign);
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

  // The six car pivots at a stop are 5, 15 and 25 degrees to either
  // side of the low point. Align both sets of timber platforms with
  // the door sills. Keep the boards and closed gates clear of the cars.
  function loading(sign) {
    const north=sign<0;
    const part=building.parts[north?1:0];
    const P=(x,z)=>[e+x,n-sign*z];
    const rail=(x,y,z,h,w,d,color=0x54625f)=>box(x,y,sign*z,w,h,d,color);
    const panel=0x34544f, timber=0x906948;
    const text=north?'FERRIS WHEEL   50¢':'EXIT';
    rail(0,4.04,17.5,.83,6.85,.22,panel);
    for(const y of [3.61,4.47]) rail(0,y,17.52,.072,6.99,.31,trim);
    lettering((tint,...points)=>{
      const k=positions.length/3;
      rgb.setHex(tint);
      for(const [x,y,z] of points) {
        positions.push(sign*x,y,sign*z);
        colors.push(rgb.r,rgb.g,rgb.b);
        normals.push(0,0,sign);
      }
      indices.push(k,k+1,k+2,k,k+2,k+3);
    },text,0,3.82,17.625,north?6:1.8,.46,trim,'roman');
    // The tower's plan also contains the passage. Constrain its solid
    // sides, admitting walkers through the two central stair mouths.
    for(const dir of [-1,1]) {
      access?.walkEdges(part,[P(dir*5.18,5.25),P(dir*5.18,17.44),P(dir*7.62,17.44),
        P(dir*7.62,5.25),P(dir*5.18,5.25)]);
      for(let j=0;j<3;j++) {
        const theta=(j+.5)*step, x=dir*rim*Math.sin(theta);
        const height=axle-rim*Math.cos(theta)-9*foot;
        const width=j===2?1.36:1.86, l=x-width/2, r=x+width/2;
        const count=Math.ceil(height/.18), run=.29;
        const front=6.8, footZ=front+count*run;
        const rect=(a,b)=>[P(l,a),P(r,a),P(r,b),P(l,b)];
        const route=(a,b,y,kind)=>access?.decks.push({
          id:'ferris:'+sign+':'+dir+':'+j+':'+kind,pts:rect(a,b),y:base+y,noFall:true,kind:'step'
        });
        rail(x,height-.115,5.55,.23,width,2.5,timber);
        route(4.3,front,height,'platform');
        for(let i=0;i<count;i++) {
          const a=front+i*run, h=height*(count-i)/count;
          rail(x,h-.102,a+run/2,.204,width,run,i%2?0xb79266:0xb58b59);
          route(a,a+run,h,i);
        }
        const point=(u,y,z)=>new THREE.Vector3(u,y,sign*z);
        for(const u of [l+.045,r-.045]) {
          for(const z of [4.99,front]) rail(u,height/2+.5,z,height+1.01,.104,.104);
          for(const lift of [.52,1]) {
            rail(u,height+lift,5.89,.069,.076,1.86);
            beam(point(u,height+lift,front),point(u,lift,footZ),.071,panel);
          }
          beam(point(u,height-.24,front),point(u,-.12,footZ),.165,timber);
          for(let i=0;i<count;i+=light?5:3) {
            const v=(i+.5)/count, y=height*(1-v);
            rail(u,y+.49,front+(i+.5)*run,1.02,.065,.065);
          }
        }
        for(const lift of [.49,.98]) rail(x,height+lift,5.0,.078,width,.088,panel);
        // Keep the visitor behind the fixed gates even at a loading stop.
        const outline=[P(l,footZ),P(l,5),P(r,5),P(r,footZ)];
        if(j===0) access?.walkEdges(part,outline);
        else access?.footprints.push({id:'ferris:stair:'+sign+':'+dir+':'+j,
          pts:outline,top:base+height+1,walls:outline.slice(1).map((b,k)=>({a:outline[k],b}))});
      }
    }
  }
  loading(-1);
  loading(1);
  box(0, 0.65, 0, 36, 1.46, 10.5, 0x765b47);
  box(0, 1.38, 0, 36, 0.08, 10.5, 0xb99466);
  hub(0, 32 * foot / 12, 45 * foot, dark);
  for (const sign of [-1, 1]) {
    towerTrim(sign);
    hub(sign * side, 16 * foot, 0.68, iron);
    hub(sign * (side + 0.41), 12 * foot, 0.18, edge);
    hub(sign * 6.25, 10 * foot, 0.42, iron);

    function post(xSide, outer, t) {
      const half = THREE.MathUtils.lerp(25 * foot, 3 * foot, t);
      const spread = THREE.MathUtils.lerp(40 * foot, 6 * foot, t);
      return new THREE.Vector3(xSide * half, axle * t, sign * (5.25 + outer * spread));
    }
    for (const x of [-1, 1]) {
      for (const outer of [0, 1]) {
        const footPoint = post(x, outer, 0);
        box(footPoint.x, 0.5, footPoint.z, 1.54, 1.22, 1.54, 0x8f8778);
        beam(footPoint, post(x, outer, 1), 0.65, iron);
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

  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.67});
  confidence?.patch(material);
  const frame=new THREE.Mesh(tagFairCloth(takeGeometry(),cloth),material);
  frame.position.set(e,base,-n);
  frame.name='context:fair:ferris-wheel-1893';

  for (let i = 0; i < cars; i++) {
    const angle = (i + 0.5) * step;
    const next = angle + step;
    for (const z of [-side, side]) {
      const outer = point(angle, rim, z);
      const inner = point(angle, inside, z);
      beam(outer, point(next, rim, z), 0.56, edge);
      beam(inner, point(next, inside, z), 0.38, iron);
      beam(inner, outer, 0.31);
      beam(inner, point(next, rim, z), 0.2);
      beam(point(angle, 2.2, z), inner, light ? 0.13 : 0.09, dark);
      if (!light) beam(point(angle + step, 2.2, z), inner, 0.09, dark);
    }
    beam(point(angle, rim, -side), point(angle, rim, side), 0.19, iron);
    beam(point(angle, inside, -side), point(angle, inside, side), 0.23, iron);
    if (!light) beam(point(angle, inside, -side), point(next, inside, side), 0.18);

  }
  const spinning=new THREE.Mesh(takeGeometry().translate(0,-axle,0),material);
  spinning.position.set(e,base+axle,-n);
  spinning.name=frame.name+':rim';

  function cabin() {
    const x=0, y=0;
    const w = 13 * foot, d = 27 * foot, h = 9 * foot;
    box(x, y - h + 0.43, 0, w, 0.86, d, ocher);
    box(x, y - 1.09, 0, w - 0.06, 1.57, d - 0.06, glass);
    box(x, y - 0.15, 0, w + 0.12, 0.32, d + 0.14, trim);
    for (const sign of [-1, 1]) {
      if (!light) {
        // Five glazed bays along each long side and a divided end window.
        for (let j = 0; j <= 5; j++) {
          box(x + sign * (w / 2 - 0.05), y - 1.09, (j / 5 - 0.5) * (d - 0.12),
            0.13, 1.59, 0.12, trim);
        }
        const z=sign*d/2;
        // Each end has a central door between a pair of sash windows.
        box(x,y-h/2,z,.92,h-.27,.09,0x795137);
        box(x,y-.99,z+sign*.06,.68,1.16,.058,glass);
        for(const q of [-1,1]) box(q*.51,y-h/2,z,.11,h-.26,.13,trim);
        box(x,y-1.69,z+sign*.069,w,.086,.096,trim);
        box(.27,y-1.63,z+sign*.11,.14,.052,.078,ocher);
      } else {
        box(x + sign * w / 2, y - 1.09, 0, 0.15, 1.59, 0.19, trim);
      }
    }
  }

  cabin();
  unitBox.dispose();
  drum.dispose();
  const coaches=new THREE.InstancedMesh(takeGeometry(),material,cars);
  coaches.name=frame.name+':cars';
  coaches.position.copy(spinning.position);
  coaches.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coaches.boundingSphere=new THREE.Sphere(new THREE.Vector3(),rim+6);
  const translation=new THREE.Matrix4();
  function pose(angle) {
    spinning.rotation.z=-angle;
    for(let i=0;i<cars;i++) {
      const t=(i+.5)*step+angle;
      translation.makeTranslation(rim*Math.sin(t),rim*Math.cos(t),0);
      coaches.setMatrixAt(i,translation);
    }
    coaches.instanceMatrix.needsUpdate=true;
  }
  pose(0);
  let seconds=0;
  frame.userData.advanceRide=(dt,elevation=30,paused=false)=>{
    if(paused || !Number.isFinite(dt) || dt<=0 || elevation<=0 || reducedMotion() || !frame.visible || frame.parent?.visible===false) return;
    seconds=(seconds+dt)%(loadingSeconds+throughSeconds);
    const theta=angleAt(seconds);
    if(theta!==-spinning.rotation.z) pose(theta);
  };
  for(const mesh of [frame,spinning,coaches]) mesh.receiveShadow=true;
  return [frame,spinning,coaches];
}
