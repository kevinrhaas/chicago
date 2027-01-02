// SPDX-License-Identifier: GPL-3.0-or-later
// T-4279. Rand McNally's southward view, p. 89, shows regular tree files
// flanking walks near Twelfth. See SOUTH-WALKS.md for the inferred sections.
import * as THREE from 'three';
import { walkMaterial, projectWalk } from './prairie-walks-1893.js';
import { sculpture } from './basin-mesh.js';
import {indianaDoor} from './south-fronts-1893.js';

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
  result.push(...rows.filter(r=>r[4]==='south_indiana'||r[4]==='prairie_indiana'));
  return result;
}

export function lamp(g,base,full) {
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
  const inner = key === 'prairie_indiana' ? 5.75 : 6;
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
      band(a,a+.84,inner,6.32,iron);
      for(let i=0; i<8; i++) {
        const t = a+.04+i*.1;
        quad(at(t,6.03,.145),at(t+.04,6.03,.145),at(t+.04,6.29,.145),at(t,6.29,.145),coping);
      }
      band(a+.84,b,inner,6.32,curb);
    } else band(a,b,inner,6.32,curb);
    quad(at(a,inner),at(a,inner,bottom),at(b,inner,bottom),at(b,inner),face);
    quad(at(b,outside),at(b,outside,bottom),at(a,outside,bottom),at(a,outside),face);
  }
  if (north.cut || n>-1300) quad(at(0,outside),at(0,outside,bottom),at(0,inner,bottom),at(0,inner),face);
  if (south.cut || v<-2900) quad(at(len,inner),at(len,inner,bottom),at(len,outside,bottom),at(len,outside),face);
  const pts = [en(0,inner),en(len,inner),en(len,outside),en(0,outside)];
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

// Atlas section 15 shows the west side of Indiana with houses on the
// returns and rear doors along the alley. Join each return to the exact
// outside corner of the longitudinal walk. Leave the mouth of the alley open.
function westReturns(out,g,ground,full,row,id,doc,deck) {
  const batches=doc.batches;
  const ends=[];
  const entries=doc.south_fronts.filter(r=>r.id.startsWith('south_1893_indiana_west_')&&
    r.n<row[1]&&r.n>row[3]&&(r.kind==='house'||r.kind==='flats'));
  const liftAt=([e,n],h)=>[e,ground(e,n)+h,-n];
  // Join the private paths to the outside edge of the three public walks.
  // Use the same projection for every door, including the Eighteenth returns.
  function entriesOn(face,from,to) {
    const length=Math.hypot(to[0]-from[0],to[1]-from[1]);
    const dx=(to[0]-from[0])/length,dy=(to[1]-from[1])/length;
    for(const r of entries.filter(site=>site.faces[0]===face)) {
      const [e,n]=indianaDoor(r);
      const distance=(e-from[0])*dx+(n-from[1])*dy;
      const a=from[0]+dx*distance,b=from[1]+dy*distance;
      const gap=Math.hypot(e-a,n-b);
      const run=gap-(r.kind==='house'?1.41:.07);
      if(run<=0)throw new Error('No garden walk at '+r.id);
      const half=r.kind==='house'?.56:1.44;
      const en=(s,t)=>[a+t*dx+s*(e-a)/gap,b+t*dy+s*(n-b)/gap];
      const y=.09;
      const path=[en(0,-half),en(0,half),en(run,half),en(run,-half)];
      const count=Math.ceil(run/(full?1.4:3));
      for(let j=0;j<count;j++) {
        const edge=s=>liftAt(en(s*run/count,-half),y);
        const other=s=>liftAt(en(s*run/count,half),y);
        g.quad(edge(j),other(j),other(j+1),edge(j+1),flags[j%flags.length]);
      }
      out.decks.push({id:r.id+':path',pts:path,y:liftAt(path[0],y)[1],heightAt:(p,q)=>ground(p,q)+y});
    }
  }
  entriesOn(1,deck.pts[2],deck.pts[3]);
  for(const [i,sign] of [[0,-1],[1,1]]) {
    const corner=deck.pts[3-i];
    const [e,n]=row.slice(i*2,i*2+2);
    const street=batches.flatMap(b=>b.rows).find(r=>r[2]===e&&r[3]===n&&r[0]<e-50);
    if(!street)throw new Error('Missing cross street at '+id);
    const len=Math.hypot(street[0]-e,street[1]-n);
    const dx=(street[0]-e)/len,dy=(street[1]-n)/len;
    const start=(corner[0]-e)*dx+(corner[1]-n)*dy;
    const end=59-start, width=street[4]==='prairie_e16th'?2:2.6;
    // Fit the inner edge to the avenue's skew instead of assuming a right angle.
    const [a,b]=deck.pts[2+i].map((x,j)=>x-corner[j]);
    const skew=(a*dx+b*dy)/(sign*(a*dy-b*dx));
    const en=(s,d)=>{
      const t=s+skew*d*(1-s/end);
      return [corner[0]+dx*t+sign*dy*d,corner[1]+dy*t-sign*dx*d];
    };
    const point=(s,d,h=lift)=>liftAt(en(s,d),h);
    const strip=(a,b,c,d,tint)=>sign>0?g.quad(d,c,b,a,tint):g.quad(a,b,c,d,tint);
    const band=(a,b,c,d,tint)=>strip(point(a,c),point(b,c),point(b,d),point(a,d),tint);
    const count=Math.ceil(end/(full?1.6:4.8));
    for(let j=0;j<count;j++) {
      const a=end*j/count,b=end*(j+1)/count;
      const split=full&&j?a+.021:a;
      if(split>a)band(a,split,.27,width,joint);
      band(split,b,.27,width,flags[j%flags.length]);
      band(a,b,0,.27,curb);
      strip(point(a,0),point(a,0,-.02),point(b,0,-.02),point(b,0),face);
      strip(point(b,width),point(b,width,-.02),point(a,width,-.02),point(a,width),face);
    }
    strip(point(end,0),point(end,0,-.02),point(end,width,-.02),point(end,width),face);
    out.decks.push({id:id+':return:'+i,pts:[en(0,0),en(end,0),en(end,width),en(0,width)],
      y:point(end/2,width/2)[1],heightAt:deck.heightAt});
    if(i===0)entriesOn(2,en(0,width),en(end,width));
    else entriesOn(0,en(end,width),en(0,width));
    ends.push([en(61-start,0),en(65-start,0)]);
  }
  // Hold the unbuilt block between Twentieth and Twenty-first open.
  if(!entries.length)return;
  const [a,b]=ends[0],[c,d]=ends[1];
  const count=Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1])/4);
  const at=(s,t)=>{
    const x=a[0]+s*(c[0]-a[0]),y=a[1]+s*(c[1]-a[1]);
    return liftAt([x+t*(b[0]+s*(d[0]-b[0])-x),y+t*(b[1]+s*(d[1]-b[1])-y)],.05);
  };
  out.decks.push({id:'alley:'+row[1],pts:[a,b,d,c],y:at(.5,.5)[1],heightAt:(e,n)=>ground(e,n)+.05});
  const ruts=[0,.25,.32,.68,.75,1];
  for(let k=0;k<count;k++)for(let j=0;j<ruts.length-1;j++) {
    const x=ruts[j],y=ruts[j+1],s=k/count,t=(k+1)/count;
    g.quad(at(s,x),at(s,y),at(t,y),at(t,x),j%2?0x887865:0x9f9178);
  }
}

export function createSouthWalks(doc,ground,confidence,detail) {
  const out = {pieces:[],footprints:[],decks:[],treeStems:[],buildings:0};
  const material = walkMaterial(detail,confidence);
  for (const [i,row] of blocks(doc.batches).entries()) {
    const [e,n,u,v,key,name] = row;
    const id = key+':walk:'+i;
    const g = sculpture();
    edge(out,g,ground,detail==='full',row,-1,id+':west',doc.batches);
    // The surveyed Prairie walks already cover the east curb of Indiana.
    if (key==='prairie_indiana') {
      const deck=out.decks.at(-1);
      westReturns(out,g,ground,detail==='full',row,id,doc,deck);
    } else edge(out,g,ground,detail==='full',row,1,id+':east',doc.batches);
    const piece = new THREE.Mesh(projectWalk(g.geometry()),material);
    piece.name = 'context:'+id;
    piece.castShadow = piece.receiveShadow = true;
    const site = {
      id, label:name+' sidewalks', e:(e+u)/2,n:(n+v)/2, confidence:'reconstructed',
      source_ids:['greeley_carlson_1891_92_volume_1','rand_mcnally_1893_downtown_views','picturesque_chicago_1892_prairie_avenue'],
      note:key==='prairie_indiana'
        ? 'The west walk and side streets follow atlas section 15. Alley surfaces and lamp spacing are estimates.'
        : key==='south_indiana'
        ? 'Walks between Fourteenth and Sixteenth follow the registered avenue. Their paving, width and lamp positions are estimates.'
        : 'The guide shows tree-lined sidewalks near Twelfth Street. The paving, lamps, curb positions and planting intervals are estimates.',
    };
    out.pieces.push({piece,pick:()=>site});
  }
  return out;
}
