// SPDX-License-Identifier: GPL-3.0-or-later
// T-4279. Rand McNally's southward view, p. 89, shows regular tree files
// flanking walks near Twelfth. See SOUTH-WALKS.md for the inferred sections.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const flags = [0xc3baa8, 0xb9b19e, 0xbbb3a4, 0xb7afa1, 0xbcb2a1, 0xc1b6a4];
const curb = 0xcfc7b2, face = 0x938978, joint = 0x817865;
const grass = [0x79804f, 0x777e51, 0x75804f, 0x797c49];
const iron = 0x37403e, coping = 0x564f44;
const lift = .14, carriageSpacing = 21, carriageWidth = 1.5;

// State and Wabash have been cut at the intersections. Michigan is one
// continuous carriageway. Read the cross streets to cut just its walks.
function blocks(batches) {
  const rows = batches.flatMap(b => b.rows);
  const avenue = rows.find(r => r[4] === 'prairie_michigan');
  const result = rows.filter(r => ['south_state', 'south_wabash'].includes(r[4]));
  if (!avenue || !result.length) return [];
  const [e0,n0,e1,n1,key,name] = avenue;
  const stops = new Set([n0,n1]);
  const x = n => e0 + (n-n0)*(e1-e0)/(n1-n0);
  for (const [a,b,c,d,id] of rows) {
    if (!id.startsWith('south_')) continue;
    for (const [e,n] of [[a,b],[c,d]]) {
      if (n<n0 && n>n1 && Math.abs(x(n)-e)<.01) stops.add(n);
    }
  }
  const ns = [...stops].sort((a,b) => b-a);
  for (let j=1; j<ns.length; j++) {
    result.push([x(ns[j-1]),ns[j-1],x(ns[j]),ns[j],key,name]);
  }
  result.push(...rows.filter(r=>r[4]==='south_indiana'));
  return result;
}

function lamp(g,base,full) {
  const sides = full ? 8 : 5;
  const stem = full
    ? [[0,.21],[.1,.21],[.14,.17],[.72,.14],[.78,.18],[.85,.1],[3.44,.062],[3.5,.13],[3.55,.13],[3.6,.18]]
    : [[0,.2],[.81,.15],[.88,.095],[3.53,.07],[3.6,.18]];
  g.lathe(base,stem,iron,sides);
  g.lathe(base,[[3.6,.18],[3.95,.245],[4.08,.18]],0xe9dfba,sides);
  g.lathe(base,[[4.08,.18],[4.11,.25],[4.2,.06],[4.31,0]],iron,sides);
  if (full) {
    g.lathe(base,[[3.93,.25],[3.97,.25]],iron,sides);
    g.lathe(base,[[.86,.107],[.94,.107]],0x79664a,sides);
  }
}

// Find the road continuing on this side only. At a T, keep the walk
// opposite the side street continuous across both blocks.
function endOfWalk(batches,e,n,sign,dir,drift) {
  let otherDrift = drift;
  for (const {rows,width_m} of batches) {
    for (const [x,y,u,v] of rows) {
      if (Math.abs(u-x) <= Math.abs(v-y)) {
        const [a,b] = dir*(v-y)<0 ? [x,y] : [u,v];
        if (Math.hypot(a-e,b-n)<.01 && v!==y) otherDrift = (u-x)/(v-y);
        continue;
      }
      const [a,b] = sign*(u-x)>0 ? [x,y] : [u,v];
      if (Math.hypot(a-e,b-n)>.01) continue;
      const slope = (v-y)/(u-x);
      return {slope, cut:dir*width_m*.5*Math.hypot(1,slope)};
    }
  }
  // Bisect the turn. The two uncapped walks then share an exact joint
  // along the outside of a T even when the avenue changes direction.
  return {slope:-Math.tan((Math.atan(drift)+Math.atan(otherDrift))/2),cut:0};
}

function edge(out,g,ground,full,row,sign,id,batches) {
  const [e,n,u,v,key] = row;
  const drift = (u-e)/(v-n);
  const north = endOfWalk(batches,e,n,sign,-1,drift);
  const south = endOfWalk(batches,u,v,sign,1,drift);
  const len = n + north.cut - v - south.cut;
  const boulevard = key === 'prairie_michigan';
  // The Auditorium Extension reaches farther into the west reservation.
  const narrow = boulevard && sign < 0 && n > -1300;
  const outside = boulevard ? (narrow ? 9.6 : 12) : 9;
  const grove = n < -1900 && v > -2550 &&
    (boulevard || (key === 'south_wabash' && sign > 0));
  const walk = boulevard && !narrow ? 8.75 : grove ? 7.2 : 6.32;
  const scale = Math.hypot(1,drift);
  // Intersect the shifted avenue and cross-street lines, including their
  // small survey skews. Vertices at a shared continuous joint must agree.
  const corner = ({cut,slope},d) =>
    (cut+slope*sign*d*scale)/(1-slope*drift);
  const en = (s,d) => {
    const t = s/len;
    const y = (1-t)*(n+corner(north,d)) + t*(v+corner(south,d));
    return [e + drift*(y-n) + sign*d*scale,y];
  };
  const at = (s,d,h=lift) => {
    const [x,y] = en(s,d);
    return [x,ground(x,y)+h,-y];
  };
  const quad = (a,b,c,d,tint) => sign > 0 ? g.quad(a,b,c,d,tint) : g.quad(d,c,b,a,tint);
  const band = (a,b,c,d,tint) => quad(at(a,c),at(b,c),at(b,d),at(a,d),tint);
  const bottom = -.02;
  const phase = Math.abs(Math.round(e*7+n*19+sign*13));
  const panels = Math.ceil(len/(full ? 1.6 : 4.8));
  // Preserve the same transverse carriage walks and tree gaps in both
  // modes. The approach paths include a stone return at each corner.
  const returns = [0];
  for (let s=carriageSpacing; s<len-2*carriageWidth; s+=carriageSpacing) returns.push(s);
  returns.push(len-carriageWidth);
  for (let j=0; j<panels; j++) {
    const a = len*j/panels;
    const b = len*(j+1)/panels;
    const k = phase+j*7+Math.floor(j/3);
    // Each joint occupies its own strip in the top plane. No decals on
    // the paving, which is particularly visible at a low grazing angle.
    const split = full && j ? a+.021 : a;
    if (split>a) band(a,split,walk,outside,joint);
    band(split,b,walk,outside,flags[k%flags.length]);
    if (walk>6.32) {
      let t = a;
      for (const s of returns) {
        if (s>=b || s+carriageWidth<=t) continue;
        if (t<s) band(t,s,6.32,walk,grass[k%grass.length]);
        const end = Math.min(s+carriageWidth,b);
        band(Math.max(t,s),end,6.32,walk,flags[k%flags.length]);
        t = end;
      }
      if (t<b) band(t,b,6.32,walk,grass[k%grass.length]);
    }
    // Two short iron gratings set flush into the stone at the low edge.
    if (full && (j===2 || j===panels-3)) {
      band(a,a+.84,6,6.32,iron);
      for(let i=0; i<8; i++) {
        const t = a+.04+i*.1;
        quad(at(t,6.03,.145),at(t+.04,6.03,.145),at(t+.04,6.29,.145),at(t,6.29,.145),coping);
      }
      band(a+.84,b,6,6.32,curb);
    } else band(a,b,6,6.32,curb);
    quad(at(a,6),at(a,6,bottom),at(b,6,bottom),at(b,6),face);
    quad(at(b,outside),at(b,outside,bottom),at(a,outside,bottom),at(a,outside),face);
  }
  if (north.cut || n>-1300) quad(at(0,outside),at(0,outside,bottom),at(0,6,bottom),at(0,6),face);
  if (south.cut || v<-2900) quad(at(len,6),at(len,6,bottom),at(len,outside,bottom),at(len,outside),face);
  const pts = [en(0,6),en(len,6),en(len,outside),en(0,outside)];
  const heightAt = (x,y) => ground(x,y)+lift;
  out.decks.push({id,pts,y:heightAt(...en(len/2,7)),heightAt});
  const free = y => y < -2910 || y > -2870; // Sixteenth Street rail reservation
  const post = sign > 0 ? 6 : len-6;
  const point = at(post,6.53);
  if (free(-point[2])) {
    lamp(g,point,full);
    const corners = [[-.21,-.21],[.21,-.21],[.21,.21],[-.21,.21]];
    out.footprints.push({id:id+':lamp',pts:corners.map(([s,d])=>en(post+s,6.53+d)),top:point[1]+4.31});
  }
  if (grove) {
    for (let i=0,s=12; s<len-10; s+=10.8+.8*Math.sin(phase+i++)) {
      if (Math.abs(s-post)<5 || returns.some(t=>s>t-.36 && s<t+carriageWidth+.36)) continue;
      const [x,y]=en(s,boulevard ? 7.16 : 6.75);
      if (free(y)) out.treeStems.push({e:x,n:y,y:heightAt(x,y),h:8+1.4*Math.sin(i*2.17+phase)});
    }
  }
}

export function createSouthWalks(doc,ground,confidence,detail) {
  const out = {pieces:[],footprints:[],decks:[],treeStems:[],buildings:0};
  const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93});
  confidence?.patch(material);
  for (const [i,row] of blocks(doc.batches).entries()) {
    const [e,n,u,v,key,name] = row;
    const id = key+':walk:'+i;
    const g = sculpture();
    edge(out,g,ground,detail==='full',row,-1,id+':west',doc.batches);
    edge(out,g,ground,detail==='full',row,1,id+':east',doc.batches);
    const piece = new THREE.Mesh(g.geometry(),material);
    piece.name = 'context:'+id;
    piece.castShadow = piece.receiveShadow = true;
    const site = {
      id, label:name+' sidewalks', e:(e+u)/2,n:(n+v)/2, confidence:'reconstructed',
      source_ids:['rand_mcnally_1893_downtown_views','picturesque_chicago_1892_prairie_avenue'],
      note:key==='south_indiana'
        ? 'Walks between Fourteenth and Sixteenth follow the registered avenue. Their paving, width and lamp positions are estimates.'
        : 'The guide shows tree-lined sidewalks near Twelfth Street. The paving, lamps, curb positions and planting intervals are estimates.',
    };
    out.pieces.push({piece,pick:()=>site});
  }
  return out;
}
