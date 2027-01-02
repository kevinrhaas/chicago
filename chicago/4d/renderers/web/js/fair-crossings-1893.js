// SPDX-License-Identifier: GPL-3.0-or-later
// Registered plan, measured water cuts, photographic plates and limits of
// the reconstruction in docs/RESEARCH/worlds-fairs/1893/CANAL-CROSSINGS.md.
import * as THREE from 'three';
import { lettering } from './fair-signs-1893.js';
import { islandCrossings, courtAnimal } from './island-crossings-1893.js';

// Coordinates are EN metres. Banks are distances from the west threshold,
// not the ramp ends. The eastern Machinery landing opens onto a cross walk.
export const canalCrossings = [
  { id: 'north_canal_bridge', label: 'North canal bridge',
    // Moved in 2027 to the line plates 3 and 21 agree on; the plan drew it aslant (data/traces/fairgrounds/1893/landmark-views/manufactures.json).
    a: [4707.054, -11682.541], b: [4777.949, -11649.896],
    width: 12.2, rise: 2.5, banks: [28.5, 67.5], headA: 1.4, headB: 1.3, style: 'stone', lamps: 'deck',
    // Plate 3: a seated cat on the near bank, standing bears by the hall, steps down to the quays on the south side.
    figure: ['panther', 'bear'], quayStairs: [
      {end: -1, sides: [-1], count: 9, width: 5.15, apron: 12.75},
      {end: 1, sides: [-1], count: 7, width: 2.9, apron: 7.0, turnout: 8.9, open: true}],
    note: 'The north promenade crossed the canal between Electricity and Manufactures. The Union News plan shows the crossing; two official photographs fix its line and the place of the bears at the Manufactures end. The ramp and pale arcade borrow their form from the photographed court bridges.' },
  { id: 'electricity_basin_bridge', label: 'Bridge at the head of the Grand Basin',
    // Moved in 2027: plates 5, 17 and 21 put the hall end six metres nearer the basin than the plan does.
    a: [4802.103, -11903.368], b: [4876.158, -11876.736],
    figure: 'bear', headA: 1.4, headB: .7, figureLift: .3, quayStairs: [{end: 1, sides: [-1,1], count: 7, width: 2.9, apron: 7.0, turnout: 8.7, open: true}],
    width: 12, rise: 2.45, banks: [25.9, 67.4], style: 'stone', lamps: true,
    note: 'Walk from Electricity to the great Manufactures hall across the canal at the head of the basin. The official photographs show low arches, closely spaced balusters and clusters of lamps above the piers. Dimensions and colours are estimates.' },
  { id: 'machinery_agriculture_bridge', label: 'Machinery and Agriculture bridge',
    // Moved in 2027: plates 17, 21, 24 and 25 put it six metres farther from the basin than the plan does.
    a: [4888.597, -12073.095], b: [4958.264, -12043.997], railSetbackB: 4.8,
    figure: 'ox', quayStairs: [
      {end: -1, sides: [-1], count: 8, width: 5.15, apron: 12.75},
      {end: 1, sides: [-1], count: 5, width: 3.15, apron: 7.0, turnout: 9.15},
    ],
    width: 13.5, rise: 2.75, banks: [15.2, 62.6], style: 'stone', lamps: true,
    note: 'Machinery Hall and the Agricultural Building faced one another across the South Canal. The crossing let visitors pass between them without following the longer promenade by the Colonnade. The deck, lamps and arch dimensions are reconstructed.' },
  // T-4406 (Kevin, 2026-12-18: "there should be a crossing of the water
  // there"). Union News draws a short bridge over the neck between the
  // South Pond and the South Inlet, from Agriculture's east corner walk to
  // the La Rábida and Krupp strip. Ends sit on equal ground either side.
  { id: 'south_inlet_bridge', label: 'South Inlet bridge',
    a: [5248.667, -12061.573], b: [5283.333, -12051.867],
    width: 7, rise: 1.6, banks: [8, 19.5], style: 'timber', lamps: false,
    note: 'The Union News plan draws a short bridge over the neck where the South Pond meets the South Inlet. It joined the walk by the Agricultural Building to the convent of La Rábida and the Krupp pavilion. The plan gives its place and rough width only; the timber span, its height and rails are reconstructed.' },
];

const ashlar = 0xf3eddf, ivory = 0xfffaee, shadow = 0xbdb3a1, trim = 0xfbf5e7, joint = 0xa99f8d;
const bronze = 0x433e37, gilt = 0xa88952, oak = 0x846349, rail = 0x615449;

/** The 1893 bridges' carriageways a walker may cross ({ id, a, b, width }): the canals' and the island's. */
export function fairBridgeWays() {
  return [...canalCrossings, ...islandCrossings].map(({ id, a, b, width }) => ({ id, a, b, width }));
}

export function fairCrossings(ground, confidence, detail, specs = [...canalCrossings, ...islandCrossings]) {
  const out = { pieces: [], decks: [], footprints: [], streets: [], sites: [], lamps: [] };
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
  // Where the beasts stand at the far end: on the bank, or farther back where the plates put them.
  const head = right + (spec.headB ?? 0), tail = left - (spec.headA ?? 0);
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
    const bank=end<0 ? tail : head;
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

  // Plate 5. The shadow line below the balusters breaks into small
  // projecting teeth. Form the front, sides and soffit of each one. Its
  // back meets the fascia and its top is covered by the projecting lip.
  function dentils(x,u,z,s) {
    const n=Math.max(1,Math.round((u-x)/.245));
    const inner=z+s*.035, outer=z+s*.13;
    for(let i=0;i<n;i++) {
      const p=x+(u-x)*(i+.24)/n,q=x+(u-x)*(i+.76)/n;
      const a=y(p)-.058,b=y(q)-.058,d=.128;
      const A=[p,a,outer],B=[q,b,outer],C=[q,b-d,outer],D=[p,a-d,outer];
      const E=[p,a-d,inner],F=[q,b-d,inner];
      quad(ivory,A,B,C,D);
      quad(trim,A,D,E,[p,a,inner]);
      quad(trim,C,B,[q,b,inner],F);
      quad(shadow,D,C,F,E);
    }
  }

  // The café photograph reads as one muted walking surface. Avoid a
  // five-board repeating stripe, especially in the coarser Light mesh.
  const boards=iron ? [0xaa947d,0xb09a83,0xa8927b,0xb29c85,0xad9780]
                    : [0xaa8765,0xb19070,0xa98362,0xb59673,0xb18d69];
  // Keep deck joint lines exactly on the numeric stations. Subdivide only
  // within a linear segment so seams cannot make a lip or a floating tread.
  for (let i=1; i<stations.length; i++) {
    const [x,h]=stations[i-1], [u,k]=stations[i];
    const tread = u <= runA;
    const count = stone || tread ? 1 : Math.ceil((u-x)/(full ? .24 : .55));
    for (let j=0; j<count; j++) {
      const p=x+j*(u-x)/count, q=x+(j+1)*(u-x)/count;
      const end=stone || tread ? q : q-.009;
      const variation=Math.imul(1009*i+j,0x9e3779b9)>>>16;
      const color=tread ? (k>h ? shadow : trim) : stone ? 0xc7bba5 : boards[variation%boards.length];
      quad(color,[p,y(p),-w],[end,y(end),-w],[end,y(end),w],[p,y(p),w],true);
      if (!stone && !tread) quad(rail,[end,y(end),-w],[q,y(q),-w],[q,y(q),w],[end,y(end),w]);
    }
    quad(stone ? shadow : rail,[x,h-.23,-w],[x,h-.23,w],[u,k-.23,w],[u,k-.23,-w]);
    for (const s of [-1,1]) {
      const z=s*w;
      quad(stone ? ashlar : oak,[x,h,z],[x,h-.23,z],[u,k-.23,z],[u,k,z]);
      if (stone && !tread) {
        girder(x,u,h-.19,k-.19,.132,z-.052,z+.052,shadow);
        if (full) dentils(x,u,z,s);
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
    const end = x === 0 ? u : x;
    const course = stone ? ashlar : 0xeee6d5;
    const cuts = [x, ...stations.map(([t])=>t).filter(t=>t>x && t<u),u];
    for (let i=1; i<cuts.length; i++) {
      const p=cuts[i-1], q=cuts[i];
      for (const s of [-1,1]) {
        const z=s*(w-.06);
        quad(course,[p,-1,z],[q,-1,z],[q,y(q)-.18,z],[p,y(p)-.18,z]);
        if (iron && p>=runA) {
          // Pale coping and strongly shaded horizontal joints at the
          // stepped quoins of plate 48. Continue the coping up the bank.
          girder(p,q,y(p)-.34,y(q)-.34,.151,z-.156,z+.156,trim);
          if (full) {
            const cap=y(end)-.34, rows=Math.floor(cap/.365);
            const start=y(p)-.344, stop=y(q)-.344;
            for(let j=1;j<=rows;j++) {
              const h=cap-j*.365;
              // Clip the bed joint to the foot of the sloping coping.
              if(h>=Math.max(start,stop)) continue;
              const at=start===stop ? p : p+(q-p)*(start-h)/(start-stop);
              const a=start<h ? at : p,b=stop<h ? at : q,t=z+s*.015;
              quad(joint,[a,h,t],[b,h,t],[b,h-.017,t],[a,h-.017,t]);
            }
          }
        }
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
    const h=y(end)-.2;
    quad(shadow,[end,-1,-w],[end,-1,w],[end,h,w],[end,h,-w]);
    // Rusticated abutment courses meet the springing line at each bank.
    for (const s of [-1,1]) {
      const z=s*(w-.22);
      const cap=iron ? h-.14 : h;
      const rows=Math.ceil((cap+1)/.35);
      if (iron) block(end-.61,end+.61,cap,h+.017,z-.411,z+.411,ivory);
      for (let j=0; j<rows; j++) {
        const dy=iron ? .365 : (cap+1)/rows;
        const d=cap-j*dy;
        if (!iron) {
          block(end-.56,end+.56,d-dy+.012,d,z-.35,z+.35,j%2 ? course : trim);
          continue;
        }
        const b=d-dy+.01, endFace=z+s*.354;
        block(end-.53,end+.53,b,d,z-.35,z+.35,shadow);
        // Bevel each outer block and alternate the projection. The
        // photograph gives a broken edge but no measured joint spacing.
        const face=endFace+s*(j%2 ? .043 : .076);
        const l=end-.50, r=end+.50;
        quad(j%2 ? ashlar : 0xdad2bf,[l,b+.045,face],[r,b+.045,face],[r,d-.04,face],[l,d-.04,face]);
        quad(trim,[l,d-.04,face],[r,d-.04,face],[r+.03,d,endFace],[l-.03,d,endFace]);
        quad(rail,[l,b+.045,face],[r,b+.045,face],[r+.03,b,endFace],[l-.03,b,endFace]);
        for (const t of [-1,1]) quad(ashlar,[end+.50*t,b+.045,face],[end+.50*t,d-.04,face],
          [end+.53*t,d,endFace],[end+.53*t,b,endFace]);
      }
    }
  }
  if (stone || iron) {
    approach(0,left);
    approach(right,L);
  }

  // The central lamp in plates 5 and 27 stands well above the two
  // smaller lanterns. The pale globe is cradled by a dark open frame.
  function lantern(x,h,z,triple) {
    const height=triple ? 3.01 : 2.08, top=h+height;
    // T-4416: where each globe burns, [e, n, y], for the night layer (fair-lighting-1893.js).
    out.lamps?.push([...en(x,z), top+.24]);
    if (triple) for (const s of [-1,1]) out.lamps?.push([...en(x+s*.411,z), h+1.15+.26]);
    lathe(x,h,z,[[0,.215],[.11,.215],[.16,.16],[.48,.113],[.55,.145],[.62,.092],[height,.057]],bronze);
    if (triple) {
      const arm=h+1.15;
      lathe(x,h,z,[[.86,.09],[.94,.148],[1.02,.148],[1.16,.092]],bronze);
      for (const s of [-1,1]) {
        const u=x+s*.411;
        brace(x,arm-.13,u,arm,z,.077,bronze);
        if(full) brace(x,arm-.34,u,arm,z,.044,bronze);
        lathe(u,arm,z,[[-.062,.054],[.08,.092],[.122,.155]],bronze,6);
        lathe(u,arm,z,[[.122,.114],[.405,.141]],0xf4e5b6,6);
        lathe(u,arm,z,[[.405,.154],[.443,.178],[.515,.081],[.616,.006]],bronze,6);
        if (full) for (let j=0; j<6; j++) {
          const t=(j+.5)*Math.PI/3, a=Math.cos(t), b=Math.sin(t);
          const frame=(y,r,d)=>[u+r*a+d*b,arm+y,z+r*b-d*a];
          quad(bronze,frame(.12,.115,.015),frame(.12,.115,-.015),
            frame(.41,.143,-.015),frame(.41,.143,.015));
        }
      }
      if (full) {
        block(x-.29,x+.29,h,h+.066,z-.29,z+.29,bronze);
        lathe(x,h,z,[[1.67,.073],[1.72,.109],[1.77,.096],[1.815,.072]],bronze);
        lathe(x,h,z,[[2.84,.059],[2.88,.098],[2.91,.098],[2.986,.066]],bronze);
      }
    }
    lathe(x,top,z,[[-.05,.067],[.018,.106],[.056,.134],[.108,.09]],bronze);
    lathe(x,top,z,[[.078,.055],[.156,.122],[.253,.15],[.329,.139],[.398,.083],[.418,.006]],0xfff7d7);
    // Each curved support returns to the underside of the crown.
    for (let j=0;j<4;j++) {
      const t=(j+.5)*Math.PI/2, a=Math.cos(t), b=Math.sin(t);
      const row=(y,r,d)=>[x+a*r+b*d,top+y,z+b*r-a*d];
      const cage=full ? [[.06,.103],[.16,.211],[.35,.246],[.69,.169],[.8,.179]]
                      : [[.06,.103],[.26,.244],[.8,.179]];
      for (let i=1;i<cage.length;i++) {
        const [k,r]=cage[i-1],[l,v]=cage[i];
        quad(bronze,row(k,r,-.027),row(k,r,.027),row(l,v,.027),row(l,v,-.027));
        quad(bronze,row(k,r-.022,0),row(k,r+.022,0),row(l,v+.022,0),row(l,v-.022,0));
      }
    }
    lathe(x,top,z,[[.778,.003],[.78,.19],[.881,.237],[.933,.27],[1.045,.066]],bronze);
    lathe(x,top,z,[[1.045,.049],[1.098,.069],[1.18,.007]],gilt,5);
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
        const color=i%3===0 ? trim : i%3===1 ? 0xece4d2 : ivory;
        quad(color,[p+.012,h,f],[q-.012,k,f],
          [q+skew(v)-.012,rim(v),f],[p+skew(t)+.012,rim(t),f]);
        quad(trim,[p,h,s*w],[q,k,s*w],[q,k,f],[p,h,f]);
        quad(ivory,[p+skew(t),rim(t),z],[q+skew(v),rim(v),z],
          [q+skew(v),rim(v),f],[p+skew(t),rim(t),f]);
      }
    }
  }
  function datePanel(x,h,z,s) {
    // Plates 3, 5 and 27. The pier on a viewer's left reads 1492, the one on the right 1892.
    // A visitor on the +z bank sees decreasing deck stations to the right.
    block(x-.48,x+.48,h-.29,h+.29,z-.05,z+.05,shadow);
    block(x-.45,x+.45,h-.265,h+.265,z-.074,z+.074,ivory);
    const face=(color,...points)=>quad(color,...points.map(([u,v,w])=>[x-s*u,v,w]));
    lettering(face,(x<mid)===(s<0) ? '1492' : '1892',0,h-.138,z+s*.081,.714,.276,0x796f61,'roman');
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
    const count=Math.ceil((right-left)/1.32);
    // Keep the cross-bracing open even at the crown, where the old
    // lower chord rose directly into the deck in both detail settings.
    const rib=t=>base-.92+(rise-.25)*4*t*(1-t);
    for (let i=0; i<count; i++) {
      const t=i/count, v=(i+1)/count;
      const x=left+(right-left)*t, u=left+(right-left)*v;
      const h=rib(t), k=rib(v);
      for (const s of [-1,1]) {
        const z=s*(w-.22);
        girder(x,u,h,k,.155,z-.145,z+.145,ashlar);
        girder(x,u,y(x)-.39,y(u)-.39,.17,z-.13,z+.13,rail);
        if (i) block(x-.052,x+.052,h+.105,y(x)-.335,z-.066,z+.066,trim);
        brace(x,h+.105,u,y(u)-.357,z,.067,trim);
        if (full) {
          brace(x,y(x)-.357,u,k+.105,z-.074*s,.067,trim);
          girder(x,u,h-.04,k-.04,.041,z-.176,z+.176,trim);
          // The narrow girder above the main diagonals has its own
          // zigzag in plate 48. Keep it directly behind the pale flange.
          const t=z+s*.144;
          girder(x,u,y(x)-.409,y(u)-.409,.035,t-.026,t+.026,ashlar);
          for(let j=0;j<6;j++) {
            const p=x+j*(u-x)/6,q=x+(j+1)*(u-x)/6;
            const a=y(p)-(j%2 ? .232 : .38),b=y(q)-(j%2 ? .38 : .232);
            quad(trim,[p,a,t],[q,b,t],[q,b+.029,t],[p,a+.029,t]);
          }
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
        // A long middle field between two short ones below each standard.
        const edge=i=>x-r+len*(panels===3 ? [0,.24,.76,1][i] : i/panels);
        for (let i=0; i<panels; i++) {
          const p=edge(i), q=edge(i+1);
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
      ? [[.255,.109],[.345,.085],[.415,.14],[.521,.138],[.714,.063],[.806,.066],[.918,.137]]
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
    const plan=[[start+.45,'end'],[tail,'bank'],...(tail<left ? [[left,'plain']] : []),[pierA,'cluster'],[mid,'mid'],[pierB,'cluster'],
      ...(head>right ? [[right,'plain']] : []),[head,'bank'],[stop-.45,'end']];
    const wide=kind=>kind==='cluster' ? 2.15 : kind==='bank' ? (spec.figure ? 2.96 : 1.28) : .82;
    const last=plan.length-1;
    for (let i=0; i<=last; i++) {
      const [x,kind]=plan[i];
      const cluster=kind==='cluster', end=kind==='end', bank=kind==='bank';
      const len=wide(kind);
      if (bank && spec.figure) {
        // Pale bears at the basin, heavier oxen on the South Canal.
        const t=s*(w+.40), h=y(x)+1.20+(kind==='bank' && x===head ? spec.figureLift ?? 0 : 0);
        block(x-1.38,x+1.38,-1,h-.16,t-.89,t+.89,ashlar);
        block(x-1.44,x+1.44,h-.98,h-.87,t-.94,t+.94,trim);
        block(x-1.48,x+1.48,h-.16,h,t-.98,t+.98,ivory);
        block(x-1.31,x+1.31,h,h+.135,t-.66,t+.66,trim);
        courtAnimal({full,quad,x,h:h+.135,z:t,facing:i===1 ? 1 : -1,kind:Array.isArray(spec.figure) ? spec.figure[+(i>1)] : spec.figure});
        out.footprints.push({id:id+':plinth:'+s+':'+i,
          pts:rect(x-1.48,x+1.48,t-.98,t+.98),top:h+2});
      } else {
        pedestal(x,z,y(x),len,cluster || bank ? .79 : .61);
      }
      if (spec.lamps === true && (cluster || kind==='mid' || (end && !(i===last && east?.turnout)))) {
        lantern(x,y(x)+1.21,z,cluster);
      }
      if (i===last) continue;
      const q=plan[i+1][0];
      const next=wide(plan[i+1][1]);
      const p=i===last-1 && east ? east.outer : x+len/2-.03;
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
  // Plate 3. Tall single lamps stand on the roadway just inside the beasts' pedestals.
  if (stone && spec.lamps==='deck') for (const s of [-1,1]) for (const x of [tail+2.4,head-2.4]) {
    const z=s*(w-1.15);
    lantern(x,y(x),z,false);
    out.footprints.push({id:id+':lamp:'+s+':'+x.toFixed(0),pts:rect(x-.25,x+.25,z-.25,z+.25),top:y(x)+3});
  }
  // Dark pipes through pale, tapered posts. A round section carries
  // the highlight around the handrail as the visitor turns.
  function pipe(x,u,h,k,z,radius) {
    const n=full ? 7 : 4;
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const p=radius*Math.sin(a),q=radius*Math.sin(b),t=z+radius*Math.cos(a),v=z+radius*Math.cos(b);
      quad(bronze,[x,h+p,t],[u,k+p,t],[u,k+q,v],[x,h+q,v]);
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
        if (iron) {
          const top=h+1.138;
          block(x-.091,x+.091,h-.087,h+.096,z-.091,z+.091,ashlar);
          const ring=(k,r)=>[[x-r,k,z-r],[x-r,k,z+r],[x+r,k,z+r],[x+r,k,z-r]];
          const foot=ring(h+.096,.073), cap=ring(top,.046);
          for(let j=0;j<4;j++) {
            const k=(j+1)%4;
            quad(trim,foot[j],foot[k],cap[k],cap[j]);
          }
          quad(ivory,...cap);
          if (full) block(x-.061,x+.061,top-.112,top-.025,z-.058,z+.058,trim);
        } else {
          block(x-.061,x+.061,h-.075,h+1.135,z-.061,z+.061,tint);
          if (full) block(x-.081,x+.081,h+1.135,h+1.185,z-.081,z+.081,rail);
        }
      };
      for (let j=0; j<count; j++) {
        const x=p+j*(u-p)/count, q=p+(j+1)*(u-p)/count;
        const h=pitch(x), k=pitch(q);
        post(x);
        if (i===bounds.length-1 && j===count-1) post(q);
        if (iron) {
          girder(x,q,h-.018,k-.018,.081,z-.13,z+.13,ashlar);
          pipe(x,q,h+1.04,k+1.04,z,.042);
          pipe(x,q,h+.455,k+.455,z,.027);
        } else {
          girder(x,q,h+.02,k+.02,.115,z-.085,z+.085,oak);
          girder(x,q,h+.52,k+.52,.06,z-.042,z+.042,tint);
          girder(x,q,h+1,k+1,.09,z-.085,z+.085,rail);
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
    // Continue the inclined coping to the level quay instead of
    // stepping the cheek at each tread. Preserve the collision runs.
    for (const [name,x] of [['inner',inner-end*.32],['outer',outer]]) {
      const at=x+end*.32, a=Math.min(x,at), b=Math.max(x,at);
      const z=s*w, v=s*bottom, top=h+.94, foot=base+.94;
      for (const u of [a,b]) {
        quad(ashlar,[u,-.65,z],[u,-.65,v],[u,foot-.08,v],[u,top-.08,z]);
        const t=u+(u===a ? -.042 : .042);
        quad(trim,[t,top-.08,z],[t,foot-.08,v],[t,foot,v],[t,top,z]);
        quad(shadow,[t,top-.08,z],[t,foot-.08,v],[u,foot-.08,v],[u,top-.08,z]);
      }
      quad(ivory,[a-.042,top,z],[b+.042,top,z],[b+.042,foot,v],[a-.042,foot,v]);
      for (const [t,k] of [[z,top],[v,foot]]) {
        quad(ashlar,[a,-.65,t],[b,-.65,t],[b,k-.08,t],[a,k-.08,t]);
        quad(trim,[a-.042,k-.08,t],[b+.042,k-.08,t],[b+.042,k,t],[a-.042,k,t]);
      }
      for (let j=0; j<count; j++) {
        const p=z+s*j*run/count, q=z+s*(j+1)*run/count;
        out.footprints.push({id:key+':'+name+j,pts:rect(a,b,Math.min(p,q),Math.max(p,q)),top:h+.83-j*.15});
      }
    }
    // Where the flight comes down on a promenade the walk runs on, with no quay rail of its own.
    if (!f.open) {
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
      block(x-.174,x+.174,base+.95,base+1.03,at-.174,at+.174,ivory);
      if(full) {
        block(x-.164,x+.164,base+.036,base+.138,at-.164,at+.164,ashlar);
        block(x-.156,x+.156,base+.899,base+.95,at-.156,at+.156,ashlar);
        lathe(x,base+1.03,at,[[0,.194],[.084,.128],[.126,.018]],ivory,4);
        // On plate 27 these square standards stand over projecting
        // courses. Extend the lowest blocks down to the waterline.
        for(let k=0;k<4;k++) {
          const h=base-.155-.415*k,t=at+s*.084;
          block(x-.264,x+.264,h-.387,h,t-.126,t+.126,k%2 ? trim : ashlar);
        }
      }
    }
    for (const k of [.45,.86]) {
      pipe(inner,exit,base+k,base+k,at,.031);
    }
    out.footprints.push({id:key+':edge',
      pts:rect(Math.min(inner,exit),Math.max(inner,exit),at-.16,at+.16),top:base+1.03});
    }
    const junction=en(center,s*(bottom+1.68));
    out.streets.push({a:en(center,s*(w-1)),b:junction,width_m:f.width,name:record.label},
      {a:junction,b:en(exit,s*(bottom+1.68)),width_m:3.36,name:record.label});
  }
  spec.landing?.({full,quad,block,girder,lathe,rect,out,id,w,base});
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
