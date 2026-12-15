import { applyFairFinish } from './fair-materials-1933.js';
/** 1933 Sky Ride. Two map anchors, one mesh and a clear span for passage.
 * The visitor guide gives 628 ft overall and a 200 ft ride level. Truss
 * proportions and observation decks follow the Kaufmann & Fabry view.
 * Crossed stays and the lattice over the tracks follow the profile in
 * the 1933 Official Guide, p. 120, credited to Robinson & Steinman.
 * Cable spacing, detailing and rocket car locations are illustrative. */
import * as THREE from 'three';

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const [west, east] = building.parts.map(({ pts, height_m: height }) => {
    const e = pts.reduce((t, p) => t + p[0], 0) / pts.length;
    const n = pts.reduce((t, p) => t + p[1], 0) / pts.length;
    return { e, n, height, base: Math.min(...pts.map(([x, y]) => ground(x, y))) };
  });
  const span = Math.hypot(east.e - west.e, east.n - west.n);
  const de = (east.e - west.e) / span, dn = (east.n - west.n) / span;
  const positions = [], colors = [], color = new THREE.Color();
  const steel = 0x4a5662, pale = 0x98a3ae, cable = 0x373e47;
  const trim = 0xf4edd7, red = 0xb32f29, glass = 0x26405a;

  // Local axes along the ride, across it and up. Each strut has its own
  // cross-section, so the open steelwork stays visible from the lagoon.
  function face(p, i, j, k, l) {
    for (const id of l === undefined ? [i, j, k] : [i, j, k, i, k, l]) {
      const { x, y, z } = p[id];
      positions.push(west.e + x * de - y * dn, z, -(west.n + x * dn + y * de));
      colors.push(color.r, color.g, color.b);
    }
  }
  function beam(a, b, width, depth, tint, ends = false) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const d = end.clone().sub(start).normalize();
    const u = (Math.abs(d.z) > .98 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1))
      .cross(d).normalize();
    const v = d.clone().cross(u).multiplyScalar(depth * .5);
    u.multiplyScalar(width * .5);
    const p = [];
    for (const c of [start, end]) {
      p.push(c.clone().sub(u).sub(v), c.clone().add(u).sub(v),
        c.clone().add(u).add(v), c.clone().sub(u).add(v));
    }
    color.setHex(tint);
    for (let i = 0; i < 4; i++) face(p, i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4);
    if (ends) {
      face(p, 0, 3, 2, 1);
      face(p, 4, 5, 6, 7);
    }
  }
  function box(x, y, z, length, width, height, tint) {
    beam([x - length / 2, y, z], [x + length / 2, y, z], width, height, tint, true);
  }

  // The roof view looking down on the crossing shows a projecting bay
  // on the centre of each long side, canted sashes and an open promenade.
  function observatory(x, crown) {
    const roof = crown - 4.3;
    const outline = [[-7,-10],[7,-10],[7,-5],[10,-5],[10,5],[7,5],
      [7,10],[-7,10],[-7,5],[-10,5],[-10,-5],[-7,-5]];
    for (const [i, a] of outline.entries()) {
      const b = outline[(i + 1) % outline.length];
      const n = Math.round(Math.hypot(b[0]-a[0], b[1]-a[1]) / 1.48);
      const dx = (b[0]-a[0])/n, dy = (b[1]-a[1])/n;
      const pt = (j,z,offset=0) => [x+a[0]+dx*j+Math.sign(dy)*offset,
        a[1]+dy*j-Math.sign(dx)*offset,roof+z];
      // The top hinge projects out beyond the sill.
      beam(pt(0,-1.45,.06),pt(n,-1.45,.06),.37,2,glass,true);
      beam(pt(0,-2.4),pt(n,-2.4),.6,.24,pale,true);
      beam(pt(0,-.52,.14),pt(n,-.52,.14),.64,.21,trim,true);
      beam(pt(0,1),pt(n,1),.12,.12,trim,true);
      if (!light) for (let j=0; j<n; j++) {
        beam(pt(j,-2.35,.29),pt(j,-.53,.45),.12,.14,trim);
        beam(pt(j,0),pt(j,1),.09,.09,steel);
      }
    }
    for (const [z,h,tint] of [[-3.18,1.4,pale],[-.23,.48,trim]]) {
      box(x,0,roof+z,14,20,h,tint);
      for (const s of [-1,1]) box(x+s*8.5,0,roof+z,3,10,h,tint);
    }
    box(x,0,crown-2.17,6,9,4.26,pale);
    box(x,0,crown-.12,6.3,9.3,.24,steel);
    for (const s of [-1,1]) {
      box(x+s*4.25,0,roof+1.24,2.6,4,2.48,steel);
      box(x+s*4.25,0,roof+2.52,2.86,4.26,.18,pale);
      for (const t of [-1,1]) {
        const tip=[x+s*7,t*10,roof-8.7];
        beam(tip,[x+s*7,t*10,roof-3.6],.48,.48,steel);
        beam(tip,[x+s*5,t*7.4,roof-3.6],.39,.39,steel);
      }
    }
  }

  const ride = 200 * .3048;

  // Keep the low light enclosure and the dark eaves visible in the
  // Kaufmann & Fabry print. The doorway widths and sash layout are inferred.
  function station(x, base) {
    box(x,0,base+1.9,15,22.8,5.2,trim);
    box(x,0,base+.28,15.25,23.04,.62,steel);
    box(x,0,base+4.47,15.84,23.62,.32,steel);
    box(x,0,base+4.75,15.91,23.69,.25,pale);
    for (const s of [-1,1]) {
      box(x+s*7.66,0,base+1.57,.44,4.95,3.17,glass);
      box(x+s*8.05,0,base+3.25,1.24,5.5,.18,steel);
      for (const j of [-1,0,1]) box(x+s*7.88,2.45*j,base+1.59,.12,.12,3.2,pale);
      box(x, s*11.46,base+2.64,11.6,.17,1.55,glass);
      for (const k of [-1,1]) {
        box(x+s*7.54,k*7.14,base+2.64,.17,6.12,1.55,glass);
        box(x+s*7.66,k*2.71,base+2.09,.39,.36,4.25,pale);
      }
      if (!light) {
        for (let j=-5;j<=5;j++) box(x+j*1.15,s*11.56,base+2.64,.082,.11,1.64,pale);
        for (const k of [-1,1]) for (let j=-3;j<=3;j++)
          box(x+s*7.64,k*7.14+j,base+2.64,.11,.08,1.64,pale);
        for (const j of [-1,1]) box(x+s*7.88,j*1.21,base+1.12,.12,2.44,.11,pale);
        box(x+s*7.88,0,base+2.61,.12,4.91,.11,pale);
      }
    }
  }

  function tower(x, { base, height }) {
    const crown = base + height;
    const ring = z => {
      const r = 1 - .19 * z / height;
      return [[-6.2, -9], [6.2, -9], [6.2, 9], [-6.2, 9]].map(([i, j]) => [x + i * r, j * r, base + z]);
    };
    station(x, base);
    box(x, 0, base + height / 2, 4.6, 5.7, height - 2, steel);
    if (!light) for (const i of [-1,1]) for (const j of [-1,1]) {
      box(x+i*2.32, j*2.86, base+height/2, .31,.31,height-12,pale);
    }
    const bays = light ? 9 : 12;
    const foot = ring(4.8), head = ring(height - 7);
    for (let i = 0; i < 4; i++) beam(foot[i], head[i], .8, .8, steel);
    for (let j = 0; j < bays; j++) {
      const lo = ring(4.8 + j * (height - 11.8) / bays);
      const hi = ring(4.8 + (j + 1) * (height - 11.8) / bays);
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4;
        beam(lo[i], lo[k], .36, .5, pale);
        beam(lo[i], hi[k], .39, .4, steel);
        if (!light) beam(lo[k], hi[i], .33, .32, steel);
      }
    }
    box(x, 0, base + ride - 1.2, 24, 26, 2.4, steel);
    box(x, 0, base + ride + .15, 24.5, 26.5, .38, trim);
    box(x, 0, base + ride + 6.8, 23, 24, .55, pale);
    if (!light) for (const side of [-1, 1]) {
      for (let i = -4; i <= 4; i++) {
        box(x + i * 2.6, side * 11, base + ride + 3.5, .22, .22, 6.3, steel);
      }
    }
    observatory(x, crown);
  }
  tower(0, west);
  tower(span, east);

  // The broadside view shows a doorway on each level, a belt between
  // the two window ribbons and a sharply folded, symmetrical end panel.
  function rocket(x, y, z, number) {
    const mid = z - 3.43, silver = 0xbfc7c9, dark = 0x26323c;
    // Short bogie above the roof, clear of the two side braces.
    for (const s of [-1,1]) {
      box(x+s*1.64,y,z+.02,.52,.87,.51,steel);
      beam([x+s*1.64,y,z],[x+s*1.25,y,mid+2.59],.22,.24,dark);
    }
    box(x,y,z+.31,3.72,.33,.16,pale);
    box(x,y,mid,6.5,3.04,1.04,red);
    for (const t of [-1,1]) {
      box(x,y,mid+t*1.02,6.5,2.94,1,glass);
      box(x,y,mid+t*2.05,6.5,3,1.06,silver);
      box(x,y,mid+t*2.58,6.52,3.1,.09,trim);
    }
    for (const s of [-1,1]) {
      const side = y+s*1.53;
      for (const t of [-1,1]) {
        const level = mid+t*1.02;
        for (const edge of [-1,1]) {
          box(x,side,level+edge*.5,6.5,.095,.068,trim);
          if (!light) beam([x+edge*2.12,side,level-.5],
            [x+edge*1.61,side,level+.5],.092,.08,trim);
        }
        for (const j of [-3.16,-.62,.62,3.16]) box(x+j,side,level,.085,.1,1.03,trim);
        if (!light) {
          box(x,side,level,.05,.1,1.02,trim);
          for (const j of [-.62,.62]) box(x+j,side,mid+t*2,.061,.073,1,trim);
        }
      }
      // Fold each end over the longitudinal axis. The centre projects
      // furthest at the belt. The two smaller windows taper towards it.
      const tip = (h,w,d=0) => new THREE.Vector3(x+s*(3.25+.65*(1-Math.abs(h)/2.625)+d), y+w*s, mid+h);
      function end(h,k,w,v,tint,d=0) {
        color.setHex(tint);
        const panel = [tip(h,-w,d),tip(h,w,d),tip(k,v,d),tip(k,-v,d)];
        face(h<k ? panel : panel.reverse(),0,1,2,3);
      }
      for (const t of [-1,1]) {
        end(0,t*.52,1.52,1.52,red);
        end(t*.52,t*2.625,1.52,1.52,silver);
        end(t*.55,t*1.47,.46,1.09,glass,.035);
        if (!light) {
          beam(tip(t*.53,0,.07).toArray(),tip(t*1.48,0,.07).toArray(),.084,.07,trim);
        }
        for (const u of [-1,1]) {
          const a=tip(0,u*1.52), b=tip(t*2.625,u*1.52), c=tip(0,u*1.52);
          c.x=x+s*3.25;
          color.setHex(steel);
          face([a,b,c],0,u === t ? 2 : 1,u === t ? 1 : 2);
          if (!light) beam(tip(t*.52,u*.42,.05).toArray(),
            tip(t*2.58,u*1.5,.05).toArray(),.092,.082,trim);
        }
      }
      if (!light) {
        for (const h of [-.22,0,.22]) for (const i of [-1,1])
          box(x+i*2.71,side,mid+h,.77,.09,.064,dark);
        // Circled car number on the belt. The front view identifies 6.
        const pt = (a,b) => [x+s*(3.93-.2476*Math.abs(b)),y+a*s,mid+b];
        for (let j=0; j<12; j++) {
          const rim = i=>pt(.298*Math.cos(i*Math.PI/6),.298*Math.sin(i*Math.PI/6));
          beam(rim(j),rim(j+1),.041,.041,trim);
        }
        const strokes = {
          1:[[-.08,.09],[0,.16],[0,-.16]],
          4:[[.067,-.17],[.067,.17],[-.106,-.04],[.12,-.04]],
          6:[[.08,.16],[-.008,.15],[-.092,.018],[-.092,-.112],[0,-.17],[.092,-.12],[.092,-.034],[0,.01],[-.09,-.025]],
          7:[[-.1,.16],[.098,.16],[-.055,-.17]],
        }[number];
        for (let j=1; j<strokes.length; j++) beam(pt(...strokes[j-1]),pt(...strokes[j]),.046,.046,trim);
      }
    }
  }
  for (const side of [-1, 1]) {
    const cableAt = t => [span * t, side * 5.5,
      west.base + (east.base - west.base) * t + ride + 6 - 4 * 3.6 * t * (1 - t)];
    const sections = light ? 12 : 24;
    for (let i = 0; i < sections; i++) {
      beam(cableAt(i / sections), cableAt((i + 1) / sections), .29, .29, cable);
    }
    // The two long diagonal stays meet over midspan. The smaller
    // crossed members below them taper toward the two stations.
    const westTop = west.base + west.height - 7;
    const eastTop = east.base + east.height - 7;
    const upperChord = t => {
      const [x, y] = cableAt(t);
      const fromWest = westTop + (east.base + ride + 6 - westTop) * t;
      const fromEast = west.base + ride + 6 + (eastTop - west.base - ride - 6) * t;
      return [x, y, Math.min(fromWest, fromEast)];
    };
    beam([0, side * 5.5, westTop], cableAt(1), .35, .35, steel);
    beam([span, side * 5.5, eastTop], cableAt(0), .35, .35, steel);
    const panels = light ? 12 : 20;
    for (let i = 0; i < panels; i++) {
      const t0 = i / panels, t1 = (i + 1) / panels;
      if (i > 0) beam(upperChord(t0), cableAt(t1), .21, .21, pale);
      if (i + 1 < panels) beam(upperChord(t1), cableAt(t0), .21, .21, pale);
    }
    for (const source of [0, 1]) {
      const start = [source * span, side * 5.5, source ? eastTop : westTop];
      for (const ratio of light ? [.10, .25, .40] : [.08, .11, .22, .25, .32, .39, .44]) {
        beam(start, upperChord(source ? 1 - ratio : ratio), .21, .21, steel);
      }
    }
    // Suspended spreaders are especially clear looking out from the
    // west tower. Keep their top member clear of the moving gear.
    for (let i=1; i<panels; i++) {
      const [x,y,z]=cableAt(i/panels);
      box(x,y,z+1.72,.17,4.26,.17,steel);
      for (const s of [-1,1]) {
        beam([x,y+s*1.98,z+1.72],[x,y+s*1.98,z],.16,.16,steel);
        beam([x,y+s*1.98,z],[x,y+s*.12,z],.115,.12,steel);
      }
    }
    for (const [t,id] of side > 0 ? [[.19,6],[.58,4]] : [[.37,1],[.81,7]]) rocket(...cableAt(t), id);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .76 });
  applyFairFinish(geometry, material, building.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:sky-ride-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
