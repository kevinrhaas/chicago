// SPDX-License-Identifier: GPL-3.0-or-later
// Registered plan, measured water cuts, photographic plates and limits of
// the reconstruction in docs/RESEARCH/worlds-fairs/1893/CANAL-CROSSINGS.md.
import * as THREE from 'three';
import { islandCrossings, courtAnimal } from './island-crossings-1893.js';

// Coordinates are EN metres. Banks are distances from the west threshold,
// not the ramp ends. The eastern Machinery landing opens onto a cross walk.
export const canalCrossings = [
  { id: 'north_canal_bridge', label: 'North canal bridge',
    a: [4709.727, -11687.761], b: [4774.756, -11645.029],
    width: 12.2, rise: 2.5, banks: [15.204, 57.252], style: 'stone', lamps: true,
    note: 'The north promenade crossed the canal between Electricity and Manufactures. This crossing follows the opposing approaches on the Union News plan. The ramp and pale arcade borrow their form from the photographed court bridges.' },
  { id: 'electricity_basin_bridge', label: 'Bridge at the head of the Grand Basin',
    a: [4801.389, -11901.62], b: [4864.182, -11873.488],
    figure: 'bear', quayStairs: [{end: 1, sides: [-1,1], count: 9, width: 5.15, apron: 18.25}],
    width: 12, rise: 2.45, banks: [12.927, 51.621], style: 'stone', lamps: true,
    note: 'Walk from Electricity to the great Manufactures hall across the canal at the head of the basin. The official photographs show low arches, closely spaced balusters and clusters of lamps above the piers. Dimensions and colours are estimates.' },
  { id: 'machinery_agriculture_bridge', label: 'Machinery and Agriculture bridge',
    a: [4884.002, -12068.431], b: [4955.136, -12037.659], railSetbackB: 4.8,
    figure: 'ox', quayStairs: [
      {end: -1, sides: [-1], count: 8, width: 5.15, apron: 12.75},
      {end: 1, sides: [-1], count: 5, width: 3.15, apron: 7.0, turnout: 9.15},
    ],
    width: 13.5, rise: 2.75, banks: [17.574, 65.76], style: 'stone', lamps: true,
    note: 'Machinery Hall and the Agricultural Building faced one another across the South Canal. The crossing let visitors pass between them without following the longer promenade by the Colonnade. The deck, lamps and arch dimensions are reconstructed.' },
];

const ashlar = 0xd4cab5, ivory = 0xf4ecd7, shadow = 0x978b79, trim = 0xe7deca;
const bronze = 0x433e37, gilt = 0xa88952, oak = 0x846349, rail = 0x615449;

export function fairCrossings(ground, confidence, detail, specs = [...canalCrossings, ...islandCrossings]) {
  const out = { pieces: [], decks: [], footprints: [], streets: [], sites: [] };
  // The cast finish is shared by the pale courts. Keep the timber/iron
  // spans on a separate material so the pale stone shader cannot leak.
  const materials = new Map();
  for (const spec of specs) {
    const stone = spec.style === 'stone';
    if (!materials.has(stone)) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide });
      confidence?.patch(m);
      materials.set(stone, m);
    }
    buildCrossing(spec, ground, materials.get(stone), detail !== 'light', out);
  }
  return out;
}

function buildCrossing(spec, ground, material, full, out) {
  const { id, a, b, width, rise, banks: [left, right], style } = spec;
  const stone = style === 'stone', iron = style === 'iron';
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const de = (b[0] - a[0]) / L, dn = (b[1] - a[1]) / L;
  const en = (x, z) => [a[0] + de*x - dn*z, a[1] + dn*x + de*z];
  const rect = (x, u, z, v) => [en(x,z), en(u,z), en(u,v), en(x,v)];
  const w = width / 2;
  const mid = (left + right) / 2;
  const base = Math.max(ground(...a), ground(...b)) + .095;
  const start = spec.railSetbackA ?? .36, stop = L - (spec.railSetbackB ?? .36);

  // One height function for wheel traffic, walking, spandrels and the
  // rendered buffers. Shallow straight inclines turn into a rounded crest.
  const steps = spec.stairsA;
  const runA = steps?.run ?? 0;
  const climb = steps?.rise ?? 0;
  const r = Math.min(mid-runA, L-mid) * .55;
  const stations = [[0, base]];
  if (steps) {
    // Flat treads and nearly vertical 2 mm nosings allow a single strictly
    // increasing walk profile. The rail takes the mean stair pitch.
    for (let i=0; i<steps.count; i++) {
      const h=base+climb*(i+1)/steps.count;
      stations.push([runA*i/steps.count+.002,h],[runA*(i+1)/steps.count,h]);
    }
  }
  for (let i = -5; i <= 5; i++) {
    const t = i / 5;
    const run = i < 0 ? mid-runA : L-mid;
    const gain = i < 0 ? rise-climb : rise;
    stations.push([mid + r*t, base + rise - gain*r*t*t/(2*run-r)]);
  }
  // The flanking quay steps in plates 5, 21, 25 and 27 meet level
  // terraces, then the centre carriageway slopes up towards the crest.
  const stairs=(spec.quayStairs ?? []).map(flight=>{
    const { end, count, width, apron, turnout }=flight;
    const bank=end<0 ? left : right;
    const inner=bank+end*1.56, outer=inner+end*width;
    const h=base+count*.15;
    const nose=bank+end*.78;
    stations.push([nose,h],[outer,h]);
    if (turnout) stations.push([bank+end*turnout,base]);
    return { ...flight, bank, inner, outer, h, run: count*.425, exit:bank+end*apron };
  });
  stations.push([L,base]);
  stations.sort((a,b)=>a[0]-b[0]);
  function y(x) {
    for (let i=1; i<stations.length; i++) {
      const [u,h] = stations[i];
      if (x <= u) {
        const [v,k] = stations[i-1];
        return k + (x-v)*(h-k)/(u-v);
      }
    }
    return base;
  }
  out.decks.push({ id, y: base, pts: rect(0,L,-w,w), kind: 'bridge',
    profile: { version: 1, axis: 'local_x', stations_m: stations },
    profileFrame: { e0: a[0], n0: a[1], cos: de, sin: -dn } });
  const [e,n] = en(mid,0);
  const record = { id, e, n, label: spec.label ?? id.replaceAll('_',' '),
    confidence: 'reconstructed', note: spec.note ?? 'Crossing reconstructed from the 1893 Union News plan and the official photographic views.',
    source_ids: ['union_news_jackson_park_1893'] };
  out.sites.push(record);
  out.streets.push({ a, b, name: record.label, width_m: width });

  // Emit one non-indexed batch per span. Local +z is to the left of a
  // visitor crossing a→b. Convert EN to scene X,-Z only at the buffer.
  const positions = [], colors = [], uv = [], palette = new Map();
  function quad(color, a, b, c, d, paving = false) {
    if (!palette.has(color)) palette.set(color, new THREE.Color(color));
    const tint = palette.get(color);
    for (const [x,h,z] of [a,b,c,a,c,d]) {
      positions.push(a0 + de*x - dn*z, h, -n0 - dn*x - de*z);
      colors.push(tint.r, tint.g, tint.b);
      // FAIR_STONE recognises a local metric pavement above UV row 1000.
      if (stone) uv.push(paving ? x : 0, paving ? z + 1000 : 0);
    }
  }
  const a0 = a[0], n0 = a[1];
  function block(x, u, h, k, z, v, color) {
    girder(x, u, h, h, k-h, z, v, color);
  }
  function girder(x, u, h, k, d, z, v, color) {
    const A=[x,h,z], B=[u,k,z], C=[u,k,v], D=[x,h,v];
    const E=[x,h+d,z], F=[u,k+d,z], G=[u,k+d,v], H=[x,h+d,v];
    quad(color,A,D,C,B);
    quad(color,E,F,G,H);
    quad(color,A,B,F,E);
    quad(color,D,H,G,C);
    quad(color,A,E,H,D);
    quad(color,B,C,G,F);
  }
  // A squared brace pitched in elevation, with true thickness normal to
  // the member rather than a vertical thickness vanishing on steep braces.
  function brace(x, h, u, k, z, size, color) {
    const scale = size / (2 * Math.hypot(u-x,k-h));
    const dx = (h-k)*scale, dy = (u-x)*scale;
    const p = [[x-dx,h-dy],[u-dx,k-dy],[u+dx,k+dy],[x+dx,h+dy]];
    const s = p.map(a => [...a,z-size/2]), t = p.map(a => [...a,z+size/2]);
    quad(color,...s);
    quad(color,...t);
    for (let i=0; i<4; i++) {
      const j=(i+1)%4;
      quad(color,s[i],s[j],t[j],t[i]);
    }
  }
  function lathe(x, h, z, rings, color, sides = full ? 8 : 5) {
    let prev;
    for (const [dy,radius] of rings) {
      const ring = [];
      for (let i=0; i<sides; i++) {
        const t = (i+.5)*Math.PI*2/sides;
        ring.push([x+radius*Math.cos(t),h+dy,z+radius*Math.sin(t)]);
      }
      if (prev) {
        for (let i=0; i<sides; i++) {
          const j=(i+1)%sides;
          quad(color,prev[i],prev[j],ring[j],ring[i]);
        }
      }
      prev=ring;
    }
  }

  // Keep deck joint lines exactly on the numeric stations. Subdivide only
  // within a linear segment so seams cannot make a lip or a floating tread.
  for (let i=1; i<stations.length; i++) {
    const [x,h]=stations[i-1], [u,k]=stations[i];
    const tread = u <= runA;
    const count = stone || tread ? 1 : Math.ceil((u-x)/(full ? .24 : .55));
    for (let j=0; j<count; j++) {
      const p=x+j*(u-x)/count, q=x+(j+1)*(u-x)/count;
      const end=stone || tread ? q : q-.009;
      const color=tread ? (k>h ? shadow : trim) : stone ? 0xc7bba5 : [0xaa8765,0xb19070,0xa98362,0xb59673,0xb18d69][(j+i*2)%5];
      quad(color,[p,y(p),-w],[end,y(end),-w],[end,y(end),w],[p,y(p),w],true);
      if (!stone && !tread) quad(rail,[end,y(end),-w],[q,y(q),-w],[q,y(q),w],[end,y(end),w]);
    }
    quad(stone ? shadow : rail,[x,h-.23,-w],[x,h-.23,w],[u,k-.23,w],[u,k-.23,-w]);
    for (const s of [-1,1]) {
      const z=s*w;
      quad(stone ? ashlar : oak,[x,h,z],[x,h-.23,z],[u,k-.23,z],[u,k,z]);
      if (stone && !tread) {
        girder(x,u,h-.19,k-.19,.085,z-.095,z+.095,trim);
        girder(x,u,h-.06,k-.06,.05,z-.14,z+.14,ivory);
      }
    }
  }
  for (const x of [0,L]) {
    quad(stone ? ashlar : rail,[x,base,-w],[x,base,w],[x,base-.23,w],[x,base-.23,-w]);
  }

  // Ramped embankments. Continue down through the sampled shore slope,
  // rather than stopping at the flat datum and exposing an air gap.
  function approach(x,u) {
    const course = stone ? ashlar : 0x9f9481;
    const cuts = [x, ...stations.map(([t])=>t).filter(t=>t>x && t<u),u];
    for (let i=1; i<cuts.length; i++) {
      const p=cuts[i-1], q=cuts[i];
      for (const s of [-1,1]) {
        const z=s*(w-.06);
        quad(course,[p,-1,z],[q,-1,z],[q,y(q)-.18,z],[p,y(p)-.18,z]);
        if (stone && full && p >= runA) {
          const t=z+s*.018;
          const n=Math.ceil((q-p)/2);
          for (let j=0; j<n; j++) {
            const a=p+j*(q-p)/n, b=p+(j+1)*(q-p)/n;
            girder(a+.12,b-.12,y(a)-.83,y(b)-.83,.37,t-.026,t+.026,trim);
          }
        }
      }
    }
    const end = x === 0 ? u : x;
    const h=y(end)-.2;
    quad(shadow,[end,-1,-w],[end,-1,w],[end,h,w],[end,h,-w]);
    // Rusticated abutment courses meet the springing line at each bank.
    for (const s of [-1,1]) {
      const z=s*(w-.22);
      const rows=Math.ceil((h+1)/.35);
      for (let j=0; j<rows; j++) {
        const d=h-j*(h+1)/rows;
        block(end-.56,end+.56,d-(h+1)/rows+.012,d,z-.35,z+.35,j%2 ? course : trim);
      }
    }
  }
  if (stone || iron) {
    approach(0,left);
    approach(right,L);
  }

  function lantern(x,h,z,triple) {
    const height=triple ? 2.45 : 2.08;
    const top=h+height;
    lathe(x,h,z,[[0,.19],[.13,.19],[.28,.115],[.48,.095],[.55,.13],[.62,.084],[height,.057]],bronze);
    if (triple) {
      block(x-.66,x+.66,top-.12,top-.035,z-.057,z+.057,bronze);
      for (const s of [-1,1]) brace(x,top-.56,x+s*.60,top-.07,z,.065,bronze);
    }
    for (const offset of triple ? [-.6,0,.6] : [0]) {
      const u=x+offset, k=top+(!offset && triple ? .25 : 0);
      lathe(u,k,z,[[-.38,.067],[0,.079],[.08,.15],[.115,.16]],bronze,6);
      lathe(u,k,z,[[.11,.129],[.51,.204]],0xf4e5b6,6);
      if (full) {
        for (let j=0; j<6; j++) {
          const angle=(j+.5)*Math.PI/3;
          const a=Math.cos(angle), b=Math.sin(angle);
          const p=u+.13*a, q=z+.13*b, t=u+.207*a, v=z+.207*b;
          quad(bronze,[p-.019*b,k+.11,q+.019*a],[p+.019*b,k+.11,q-.019*a],
            [t+.019*b,k+.51,v-.019*a],[t-.019*b,k+.51,v+.019*a]);
        }
      }
      lathe(u,k,z,[[.50,.22],[.545,.25],[.675,.102],[.73,.06]],bronze,6);
      lathe(u,k,z,[[.73,.045],[.77,.069],[.87,.007]],gilt,5);
    }
  }

  // Official Views 5: broad centre light with narrower side arches,
  // recessed spandrels and an articulated band of radial voussoirs.
  const pierA=left+(right-left)*.26, pierB=right-(right-left)*.26;
  function arch(x,u) {
    const count=full ? 25 : 13;
    const spring=base-.99;
    const lift=y((x+u)*.5)-.88-spring;
    const arc=t=>spring+4*lift*t*(1-t);
    const rim=t=>arc(t)+.49;
    for (let i=0; i<count; i++) {
      const t=i/count, v=(i+1)/count;
      const p=x+t*(u-x), q=x+v*(u-x);
      const h=arc(t), k=arc(v);
      quad(0x756e62,[p,h,-w],[p,h,w],[q,k,w],[q,k,-w]);
      for (const s of [-1,1]) {
        const z=s*(w-.038), f=s*(w+.037);
        quad(ashlar,[p,h,z],[q,k,z],[q,y(q)-.2,z],[p,y(p)-.2,z]);
        const skew=t=>.31*(2*t-1);
        const color=i%3===0 ? trim : i%3===1 ? 0xe0d6c1 : ivory;
        quad(color,[p+.012,h,f],[q-.012,k,f],
          [q+skew(v)-.012,rim(v),f],[p+skew(t)+.012,rim(t),f]);
        quad(trim,[p,h,s*w],[q,k,s*w],[q,k,f],[p,h,f]);
        quad(ivory,[p+skew(t),rim(t),z],[q+skew(v),rim(v),z],
          [q+skew(v),rim(v),f],[p+skew(t),rim(t),f]);
      }
    }
  }
  function datePanel(x,h,z,s) {
    block(x-.48,x+.48,h-.29,h+.29,z-.05,z+.05,trim);
    // A small raised date on each pier face ("1892" on plate 5).
    const bars=[[0,0,0,.14],[0,.14,.13,.14],[.13,.14,.13,0],
      [.13,0,.13,-.14],[.13,-.14,0,-.14],[0,-.14,0,0],[0,0,.13,0]];
    ['23','0123456','012346','12456'].forEach((glyph,i)=>{
      const p=x-.391+i*.212;
      for (const j of glyph) {
        const [a,b,c,d]=bars[j];
        brace(p+a,h+b,p+c,h+d,z+s*.054,.025,shadow);
      }
    });
  }
  if (stone) {
    arch(left,pierA-.8);
    arch(pierA+.8,pierB-.8);
    arch(pierB+.8,right);
    for (const x of [pierA,pierB]) {
      const h=y(x)-.2;
      block(x-.8,x+.8,-1,h,-w,w,shadow);
      block(x-.95,x+.95,-1,.29,-w-.34,w+.34,shadow);
      for (const s of [-1,1]) {
        const z=s*w;
        const rows=Math.ceil((h-.26)/.34);
        for (let i=0; i<rows; i++) {
          const p=.26+i*(h-.26)/rows;
          block(x-.83,x+.83,p,p+(h-.26)/rows-.022,z-.23,z+.23,i%2 ? trim : ashlar);
        }
        block(x-.91,x+.91,h-.18,h-.03,z-.27,z+.27,ivory);
        if (full) datePanel(x,h-.55,z+s*.263,s);
      }
    }
  }

  if (iron) {
    // Plate 48 shows the sky through a light lattice between the arched
    // lower chord and the roadway. Keep the centre open for launches.
    const count=Math.ceil((right-left)/1.75);
    const rib=t=>base-.64+(rise+.16)*4*t*(1-t);
    for (let i=0; i<count; i++) {
      const t=i/count, v=(i+1)/count;
      const x=left+(right-left)*t, u=left+(right-left)*v;
      const h=rib(t), k=rib(v);
      for (const s of [-1,1]) {
        const z=s*(w-.22);
        girder(x,u,h,k,.185,z-.145,z+.145,0x8b8271);
        girder(x,u,y(x)-.39,y(u)-.39,.17,z-.13,z+.13,rail);
        if (i) block(x-.058,x+.058,h+.11,y(x)-.3,z-.06,z+.06,ashlar);
        brace(x,h+.14,u,y(u)-.34,z,.079,trim);
        if (full) {
          brace(x,y(x)-.34,u,k+.14,z-.08*s,.079,trim);
          girder(x,u,h-.04,k-.04,.041,z-.176,z+.176,trim);
        }
      }
      if (i) block(x-.077,x+.077,h,h+.16,-w+.22,w-.22,rail);
    }
  } else if (!stone) {
    // Timber bents carry the boardwalks right up the banks. Leave a
    // wider central bay without diagonal ties across the boat passage.
    const bays=2*Math.ceil((L-6)/9)+1;
    const spacing=(L-6)/(bays-1);
    const posts=Array.from({length:bays+1},(_,i)=>i*spacing+(i>bays/2 ? 6-spacing : 0));
    for (let i=1; i<posts.length; i++) {
      const x=posts[i-1], u=posts[i];
      const h=y(x)-.46, k=y(u)-.46;
      for (const s of [-1,1]) {
        const z=s*(w-.27);
        girder(x,u,h,k,.28,z-.16,z+.16,oak);
        if (i<posts.length-1) {
          block(u-.15,u+.15,-.92,k,z-.15,z+.15,rail);
          if (full) block(u-.18,u+.18,.39,.51,z-.18,z+.18,bronze);
        }
        if (i>1 && i<bays && i!==(bays+1)/2) {
          brace(x,.31,u,k,z-.1*s,.145,oak);
          brace(x,h,u,.31,z-.22*s,.145,oak);
        }
      }
      if (i<posts.length-1) block(u-.18,u+.18,k-.18,k,-w,w,oak);
    }
  }

  function pedestal(x,z,h,len,depth) {
    const d=depth/2, r=len/2;
    block(x-r,x+r,h-.11,h+1.14,z-d,z+d,trim);
    block(x-r-.04,x+r+.04,h+.04,h+.22,z-d-.045,z+d+.045,ashlar);
    block(x-r-.03,x+r+.03,h+.97,h+1.05,z-d-.03,z+d+.03,ashlar);
    block(x-r-.06,x+r+.06,h+1.14,h+1.21,z-d-.06,z+d+.06,ivory);
    if (full) {
      for (const sign of [-1,1]) {
        const t=z+sign*d, panels=Math.max(1, Math.round(len/.78));
        for (let i=0; i<panels; i++) {
          const p=x-r+i*len/panels, q=p+len/panels;
          block(p+.067,q-.067,h+.29,h+.9,t-.014,t+.014,shadow);
          block(p+.085,q-.085,h+.316,h+.876,t-.023,t+.023,ashlar);
        }
      }
    }
  }
  function balustrade(x,u,z) {
    girder(x,u,y(x),y(u),.2,z-.17,z+.17,ashlar);
    girder(x,u,y(x)+.2,y(u)+.2,.07,z-.19,z+.19,ivory);
    girder(x,u,y(x)+.91,y(u)+.91,.11,z-.155,z+.155,trim);
    girder(x,u,y(x)+1.02,y(u)+1.02,.063,z-.205,z+.205,ivory);
    const count=Math.max(1,Math.round((u-x)/(full ? .335 : .42)));
    const rings=full
      ? [[.255,.109],[.34,.095],[.435,.139],[.57,.131],[.783,.062],[.839,.079],[.918,.126]]
      : [[.255,.082],[.46,.146],[.78,.072],[.92,.117]];
    for (let i=0; i<count; i++) {
      const p=x+(i+.5)*(u-x)/count;
      lathe(p,y(p),z,rings,trim,full ? 6 : 4);
    }
  }
  function stoneRail(s) {
    const z=s*(w-.22);
    const west=stairs.find(f=>f.end<0 && f.sides.includes(s));
    const east=stairs.find(f=>f.end>0 && f.sides.includes(s));
    const piers=[start+.45,left,pierA,mid,pierB,right,stop-.45];
    for (let i=0; i<piers.length; i++) {
      const x=piers[i];
      const cluster=i===2 || i===4;
      const end=i===0 || i===6;
      const bank=i===1 || i===5;
      const len=cluster ? 2.15 : bank && spec.figure ? 2.96 : bank ? 1.28 : .82;
      if (bank && spec.figure) {
        // Pale bears at the basin, heavier oxen on the South Canal.
        const t=s*(w+.40), h=y(x)+1.20;
        block(x-1.38,x+1.38,-1,h-.16,t-.89,t+.89,ashlar);
        block(x-1.44,x+1.44,h-.98,h-.87,t-.94,t+.94,trim);
        block(x-1.48,x+1.48,h-.16,h,t-.98,t+.98,ivory);
        block(x-1.31,x+1.31,h,h+.135,t-.66,t+.66,trim);
        courtAnimal({full,quad,x,h:h+.135,z:t,facing:i===1 ? 1 : -1,kind:spec.figure});
        out.footprints.push({id:id+':plinth:'+s+':'+i,
          pts:rect(x-1.48,x+1.48,t-.98,t+.98),top:h+2});
      } else {
        pedestal(x,z,y(x),len,cluster || bank ? .79 : .61);
      }
      if (spec.lamps && (cluster || i===3 || (end && !(i===6 && east?.turnout)))) {
        lantern(x,y(x)+1.21,z,cluster);
      }
      if (i===6) continue;
      const q=piers[i+1];
      const next=i===1 || i===3 ? 2.15 : i===0 || i===4 ? (spec.figure ? 2.96 : 1.28) : .82;
      const p=i===5 && east ? east.outer : x+len/2-.03;
      const u=i===0 && west ? west.outer : q-next/2+.03;
      // Follow changes of grade at terraces on the opposite flank too.
      const breaks=[p,...stairs.map(f=>f.outer).filter(t=>t>p && t<u),u];
      for (let k=1; k<breaks.length; k++) {
        const a=breaks[k-1],b=breaks[k];
        const count=Math.max(1,Math.ceil((b-a)/3.7));
        for (let j=0; j<count; j++) {
          const t=a+(b-a)*j/count, v=a+(b-a)*(j+1)/count;
          if (j || k>1) pedestal(t,z,y(t),.408,.48);
          balustrade(t+(j ? .175 : 0),v-(j<count-1 ? .175 : 0),z);
        }
      }
    }
  }
  function lightRail(s) {
    const z=s*(w-.14), tint=iron ? ashlar : trim;
    const pitch=x=>x<runA ? base+climb*x/runA+.075 : y(x);
    const bounds=[start,...(steps ? [runA] : []),left,mid,right,stop];
    for (let i=1; i<bounds.length; i++) {
      const p=bounds[i-1], u=bounds[i];
      const count=Math.ceil((u-p)/2.4);
      const post=x=>{
        const h=pitch(x);
        block(x-.061,x+.061,h-.075,h+1.135,z-.061,z+.061,tint);
        if (full) block(x-.081,x+.081,h+1.135,h+1.185,z-.081,z+.081,rail);
      };
      for (let j=0; j<count; j++) {
        const x=p+j*(u-p)/count, q=p+(j+1)*(u-p)/count;
        const h=pitch(x), k=pitch(q);
        post(x);
        if (i===bounds.length-1 && j===count-1) post(q);
        girder(x,q,h+.02,k+.02,.115,z-.085,z+.085,oak);
        girder(x,q,h+.52,k+.52,.06,z-.042,z+.042,tint);
        girder(x,q,h+1,k+1,.09,z-.085,z+.085,rail);
        if (!iron) {
          brace(x,h+.112,q,k+1,z-.048*s,.072,tint);
          if (full) brace(x,h+1,q,k+.112,z+.048*s,.072,tint);
        }
      }
    }
    if (spec.lamps) {
      for (const x of [left,right]) {
        block(x-.15,x+.15,y(x)-.03,y(x)+.59,z-.15,z+.15,ashlar);
        lantern(x,y(x)+.59,z,false);
      }
    }
  }
  for (const s of [-1,1]) {
    if (stone) stoneRail(s);
    else lightRail(s);
    // Split the rail footprint at the top of every flight. End setbacks
    // leave the transverse walks accessible.
    const inner=s*(w-(stone ? .68 : .30)), outer=s*(w+(stone ? .26 : .08));
    const cuts=[start];
    for (const f of stairs) {
      if (f.sides.includes(s)) cuts.push(Math.min(f.inner,f.outer),Math.max(f.inner,f.outer));
    }
    cuts.push(stop);
    cuts.sort((a,b)=>a-b);
    for (let i=0; i<cuts.length; i+=2) {
      out.footprints.push({ id: id+':rail:'+s+':'+i,
        pts: rect(cuts[i],cuts[i+1],Math.min(inner,outer),Math.max(inner,outer)),
        top: base+rise+1.21 });
    }
  }
  // Each flight has a lower quay with a side exit onto the dry bank.
  // A separate footprint for each rail keeps both the top and exit open.
  for (const f of stairs) for (const s of f.sides) {
    const {end,inner,outer,exit,count,run,h}=f;
    const key=id+':quay:'+end+':'+s;
    const bottom=w+run, edge=bottom+3.36;
    const lo=Math.min(inner,outer), hi=Math.max(inner,outer);
    const center=(lo+hi)/2;
    const walkway=(tag,x,u,p,q,y)=>{
      const z=Math.min(s*p,s*q), v=Math.max(s*p,s*q);
      const a=Math.min(x,u), b=Math.max(x,u);
      block(a,b,-.61,y,z,v,trim);
      out.decks.push({id:key+':'+tag,y,pts:rect(a,b,z,v)});
    };
    for (let j=0; j<count; j++) {
      const p=w+j*run/count, q=w+(j+1)*run/count;
      const top=h-(j+1)*.15;
      walkway(j,lo,hi,p,q,top);
      const t=s*q;
      block(lo,hi,top-.04,top,t-.022,t+.022,ivory);
    }
    walkway('landing',inner,exit,bottom,edge,base);
    function wall(tag,x,u,p,q,top) {
      const a=Math.min(x,u), b=Math.max(x,u), z=Math.min(s*p,s*q), v=Math.max(s*p,s*q);
      block(a,b,-.65,top-.08,z,v,ashlar);
      block(a-.042,b+.042,top-.08,top,z-.039,v+.039,ivory);
      out.footprints.push({id:key+':'+tag,pts:rect(a,b,z,v),top});
    }
    // The raised cheeks turn down alongside the treads. Keep the
    // waterside parapet through the bend onto the lower landing.
    for (const [name,x] of [['inner',inner-end*.32],['outer',outer]]) {
      const at=x+end*.32;
      for (let j=0; j<count; j++) {
        const p=w+j*run/count;
        wall(name+j,x,at,p,p+run/count,h+.83-j*.15);
      }
    }
    wall('return',inner-end*.32,inner,bottom,edge,base+.94);
    wall('low',outer,exit,bottom-.23,bottom,base+.94);
    if (full) {
      const x=inner-end*.32;
      for (let i=0; i<4; i++) {
        const v=s*(bottom+i*.84), u=s*(bottom+(i+1)*.84);
        block(x-.042,x+.042,.76,1.27,Math.min(u,v)+.025,Math.max(u,v)-.025,trim);
      }
    }
    // The thin pipe railing turns towards the bank, ending at grade.
    const at=s*edge, span=Math.abs(exit-inner), n=Math.ceil(span/2.65);
    for (let j=0; j<=n; j++) {
      const x=inner+j*(exit-inner)/n;
      block(x-.145,x+.145,base-.20,base+.95,at-.145,at+.145,trim);
      block(x-.168,x+.168,base+.95,base+1.03,at-.168,at+.168,ivory);
    }
    for (const k of [.45,.86]) {
      block(Math.min(inner,exit),Math.max(inner,exit),base+k,base+k+.048,at-.037,at+.037,bronze);
    }
    out.footprints.push({id:key+':edge',
      pts:rect(Math.min(inner,exit),Math.max(inner,exit),at-.16,at+.16),top:base+1.03});
    const junction=en(center,s*(bottom+1.68));
    out.streets.push({a:en(center,s*(w-1)),b:junction,width_m:f.width,name:record.label},
      {a:junction,b:en(exit,s*(bottom+1.68)),width_m:3.36,name:record.label});
  }
  spec.landing?.({full,quad,block,rect,out,id,w,base});
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
  if (stone) geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const piece=new THREE.Mesh(geo,material);
  piece.name='context:fair:crossing:'+style+':'+id;
  piece.receiveShadow=true;
  piece.castShadow=true;
  out.pieces.push({ piece, pick: () => record });
}
