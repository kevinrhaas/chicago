// SPDX-License-Identifier: GPL-3.0-or-later
// T-4439. The Navy's brick Battleship Illinois on her pier, and the three caravels of Columbus.
//
// The Illinois: Rand, McNally's Handbook puts her in square F 21, east of the light-house, where "a
// curved pier extends into the lake, and seemingly moored to it ... is the United States Naval
// exhibit", a full-sized model above the water line of the coast-line battle-ships Massachusetts,
// Indiana and Oregon, her hull of brick laid to the vessel's contour and finished in Portland cement,
// her turrets, superstructure and great guns of cement on wood framing; its table gives her 69.25 by
// 348 feet. The 1892 souvenir map of the grounds (Zeese & Co., Library of Congress) draws her lying
// inside the Naval Pier just south of the North Inlet, bow to the south-east; fitted to the drawn fair
// on four buildings (docs/RESEARCH/worlds-fairs/1893/NAVAL.md) its ship is 108 m long. Official Views,
// plate 69, is the elevation: low white hull with a straight stem, round turrets fore and aft, the
// domed secondary turrets and boats on the superstructure between two funnels, curved boat cranes,
// one military mast with two tops forward of the second funnel, ladders down her side, a flag at
// each end, and the pier's lamps behind her at both ends. Her deck is walked from the pier by a
// gangway on her port side; deck heights, the pier's width, its lamps and her fittings are estimates.
//
// The caravels: the Santa Maria (built for Spain) and the Pinta and Nina (built for the United States)
// sailed from Cadiz on 18 February 1893; the Santa Maria dropped anchor before the fair on 7 July
// (her captain's log, Chicagology), 71 ft 3 in long and 25 ft 8 in in beam, and the Handbook has them
// moored near the Convent of La Rabida. Official Views plate 85 shows the Santa Maria at a stone quay
// before a long two-storey front, plate 86 the Pinta and the Nina stern to stern at a quay below the
// Agricultural Building. We read those as the Casino's south quay on the South Inlet and the quay at
// Agriculture's east front: both berths, the two smaller ships' sizes and the day they came (drawn
// with the Santa Maria's) are reconstructions (L-1893-naval-caravels-4439).
import * as THREE from 'three';
import {kit,material} from './edges-1893.js';
import {ropeMaterial} from './vessel-model.js';
import {onView} from './fair-calendar-1893.js';

const RAND='rand_mcnally_handbook_1893', VIEWS='official_views_columbian_1893',
  ZEESE='loc_zeese_souvenir_map_1893', CONCAS='chicagology_caravels_1893';

function hash(...v) {
  let s=0; for(const x of v) s=Math.sin(s*12.9898+x*78.233+1.618)*43758.5453;
  return s-Math.floor(s);
}
const tint=(hex,k)=>{ const c=new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); };

/** The Illinois where she lies: her middle, her heading (unit e, n; stern to bow), length and beam (m). */
export const ILLINOIS=Object.freeze({e:5053.85,n:-11031.45,heading:Object.freeze([0.8762,-0.4819]),length:106.35,beam:21.11,deck:4.5});
/** The Naval Pier's centre line, from the bank by the Naval Observatory, along her port side and round her bow. */
export const NAVAL_PIER=Object.freeze({width:7,deck:1.4,line:Object.freeze([[4955.5,-10994],[4985,-10989.5],[5003.3,-10986.41],
  [5118.96,-11050.03],[5120.97,-11051.34],[5122.77,-11052.94],[5124.3,-11054.79],[5125.54,-11056.86],[5126.46,-11059.08],
  [5127.03,-11061.42],[5131.62,-11089.03]].map(Object.freeze))});

/**
 * The three caravels: id, name, middle, heading (stern to bow), length and beam (m), the side their
 * gangway is on (+1 port, -1 starboard; `quay`: it lands on the Landing Pier's deck at that height),
 * and their decks: waist, castles aft (quarter and poop) and fore.
 */
export const CARAVELS=Object.freeze([
  Object.freeze({id:'santa_maria_caravel_1893',name:'Santa Maria',at:[5313.8,-11949.1],heading:[0.918,0.397],length:21.7,beam:7.82,side:1,quay:1.77,
    waist:2.0,rail:3.1,quarter:{from:-.42,z:3.9},poop:{from:-.78,z:5.3},fore:{from:.6,z:3.5},stern:.62,
    masts:[{x:.04,h:19.5,top:13.5,yards:[[12.2,15.5,'square'],[17.6,6.5,'square']]},{x:.42,h:13.5,yards:[[11.8,9.5,'square']]},
      {x:-.52,h:12.5,yards:[[8.5,13,'lateen']]}],bowsprit:9,awning:[-.38,.1],shields:true,hull:0x5a3f28,upper:0x7a5a3a}),
  Object.freeze({id:'pinta_caravel_1893',name:'Pinta',at:[5245.8,-12024.5],heading:[0.316,-0.949],length:19,beam:5.6,side:-1,
    waist:1.9,rail:2.9,quarter:{from:-.45,z:3.6},poop:null,fore:{from:.74,z:3.1},stern:.58,
    masts:[{x:.02,h:17,top:12.2,yards:[[11,13,'square'],[15.5,5.5,'square']]},{x:.42,h:12,yards:[[10.2,8,'square']]},
      {x:-.55,h:11,yards:[[7.5,11,'lateen']]}],bowsprit:7.5,awning:[-.42,.05],hull:0x4b3626,upper:0x6c5136}),
  Object.freeze({id:'nina_caravel_1893',name:'Ni\u00f1a',at:[5239.4,-12005.9],heading:[-0.316,0.949],length:17.3,beam:5.4,side:1,
    waist:1.85,rail:2.8,quarter:{from:-.5,z:3.4},poop:null,fore:null,stern:.6,
    masts:[{x:.05,h:15,top:11.5,yards:[[10.2,15.5,'lateen']]},{x:.42,h:12,yards:[[8.4,11.5,'lateen']]},
      {x:-.44,h:10.5,yards:[[7.2,9.5,'lateen']]}],bowsprit:0,awning:[-.5,-.1],hull:0x4e3828,upper:0x735637}),
]);

/** Half her beam at t (stern -1 to bow +1): the battleship's round stern and fine bow. */
export function illinoisHalf(t) {
  const B=ILLINOIS.beam/2;
  if(t>=.2) return B*Math.sqrt(Math.max(0,1-Math.pow((t-.2)/.8,2.2)));
  if(t<=-.45) return B*Math.sqrt(Math.max(0,1-Math.pow((-t-.45)/.55,2)));
  return B;
}
/** Half a caravel's beam at t: a broad transom stern, a full bow. */
export function caravelHalf(c,t) {
  const B=c.beam/2;
  if(t>=0) return B*Math.sqrt(Math.max(0,1-Math.pow(t,2.4)));
  return B*(1-(1-c.stern)*Math.pow(-t,2.5));
}
const frameOf=(at,h)=>{ const [he,hn]=h, L=Math.hypot(he,hn), a=he/L, b=hn/L;
  return {a,b,w:(x,y)=>[at[0]+x*a-y*b,at[1]+x*b+y*a],inv:(e,n)=>{ const de=e-at[0],dn=n-at[1]; return [de*a+dn*b,-de*b+dn*a]; }}; };
/** A hull's water-line outline in (e, n), `pad` m out. */
export function hullOutline(half,L,at,heading,pad=0,steps=24) {
  const F=frameOf(at,heading), one=[], two=[];
  for(let i=0;i<=steps;i++) { const t=-1+2*i/steps, x=t*L/2, y=half(t)+pad; one.push(F.w(x+(i===steps?pad:i===0?-pad:0),y)); two.push(F.w(x+(i===steps?pad:i===0?-pad:0),-y)); }
  return [...one,...two.reverse()];
}
/** The Naval Pier's deck outline (its centre line offset either side). */
export function pierOutline(pad=0) {
  const P=NAVAL_PIER.line, hw=NAVAL_PIER.width/2+pad, l=[], r=[];
  for(let i=0;i<P.length;i++) {
    const a=P[Math.max(0,i-1)], b=P[Math.min(P.length-1,i+1)], dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy);
    const nx=-dy/L, ny=dx/L;
    l.push([P[i][0]+nx*hw,P[i][1]+ny*hw]); r.push([P[i][0]-nx*hw,P[i][1]-ny*hw]);
  }
  return [...l,...r.reverse()];
}
/** What a boat steered on the lake keeps out of (lake-craft-1893.js): her hull and the pier. */
export function navalObstacles1893() {
  return [{id:'naval:illinois',kind:'hull',pts:hullOutline(illinoisHalf,ILLINOIS.length,[ILLINOIS.e,ILLINOIS.n],ILLINOIS.heading,1)},
    {id:'naval:pier',kind:'pier',pts:pierOutline(.5)}];
}

// A ring of `sides` about (x, y), rings [z, r, tint] from the bottom up.
function lathe(K,x,y,z0,rings,sides=10) {
  const at=(z,r,i)=>{ const a=i/sides*Math.PI*2; return K.pos(x+Math.cos(a)*r,y+Math.sin(a)*r,z0+z); };
  for(let k=0;k+1<rings.length;k++) {
    const [za,ra,ta]=rings[k],[zb,rb]=rings[k+1];
    for(let i=0;i<sides;i++) K.quad(at(za,ra,i),at(za,ra,i+1),at(zb,rb,i+1),at(zb,rb,i),ta);
  }
}
// A small boat on a frame already placed: length along x, keel at z.
function boat(K,x,y,z,len,beam,hullTint,inside=0x8a6e4e) {
  const n=6, sec=[];
  for(let i=0;i<=n;i++) { const t=-1+2*i/n, w=beam/2*Math.sqrt(Math.max(0,1-Math.pow(Math.abs(t),2.6)))+.02;
    sec.push([[x+t*len/2,y-w,z+.7],[x+t*len/2,y-w*.6,z],[x+t*len/2,y+w*.6,z],[x+t*len/2,y+w,z+.7]]); }
  for(let i=0;i<n;i++) for(let j=0;j<3;j++) K.quad(K.pos(...sec[i][j]),K.pos(...sec[i+1][j]),K.pos(...sec[i+1][j+1]),K.pos(...sec[i][j+1]),j===1?inside:hullTint);
}
// A flag on a staff: stripes and a canton (the ensign), or one colour.
function flag(K,x,y,z,w,h,stripes) {
  if(!stripes) { K.wall(x,y,x-w,y,z-h,z,0x24356b); return; }
  for(let i=0;i<7;i++) { const z1=z-h*i/7, z0=z-h*(i+1)/7; K.wall(x,y,x-w,y,z0,z1,i%2?0xf1ece0:0xa52a2a); }
  K.wall(x,y+.01,x-w*.42,y+.01,z-h*4/7,z,0x22325f);
}

/** The Illinois, her pier and her gangway. */
function battleship(K,F,light,level,ground,add,ropes,footprints,decks,record,confidence) {
  const {length:L,deck:D}=ILLINOIS, white=0xe7e4dc, shade=0xcfcbc1, dark=0x34332f, wood=0xb39e7c;
  const n=light?18:34, xs=[];
  for(let i=0;i<=n;i++) xs.push(-1+2*i/n);
  const half=illinoisHalf;
  // The hull: brick sides in cement, slightly drawn in at the deck, and her deck of planks.
  for(let i=0;i<n;i++) {
    const t0=xs[i],t1=xs[i+1],x0=t0*L/2,x1=t1*L/2,h0=half(t0),h1=half(t1);
    for(const s of [1,-1]) {
      K.quad(K.pos(x0,s*h0,-1.3),K.pos(x1,s*h1,-1.3),K.pos(x1,s*h1,.35),K.pos(x0,s*h0,.35),shade);
      K.quad(K.pos(x0,s*h0,.35),K.pos(x1,s*h1,.35),K.pos(x1,s*h1*.97,D),K.pos(x0,s*h0*.97,D),white);
    }
    K.quad(K.pos(x0,-h0*.97,D),K.pos(x1,-h1*.97,D),K.pos(x1,h1*.97,D),K.pos(x0,h0*.97,D),wood);
  }
  // A white bulwark at the bow and the stern; side lights (scuttles) along her; two casemate ports a side.
  for(const s of [1,-1]) {
    for(let x=-44;x<=44;x+=3.6) {
      const t=x/(L/2), h=half(t)*.985+.03;
      if(h<2) continue;
      K.wall(x-.22,s*h,x+.22,s*h,3.0,3.4,dark);
    }
    for(const x of [-8.4,3.9]) { const h=ILLINOIS.beam/2+.04; K.wall(x-1.4,s*h,x+1.4,s*h,2.4,3.8,0x8f8c84); K.wall(x-.5,s*(h+.02),x+.5,s*(h+.02),2.8,3.4,dark); }
  }
  // The superstructure deck amidships, the 13-inch turrets fore and aft, the domed 8-inch turrets on it.
  K.block(-.5,0,D,41,15.2,2.6,white);
  K.block(1.5,0,D+2.6,22,6.4,2.2,0x6d6a62);
  K.block(1.5,0,D+4.8,22.4,6.8,.18,0xbdb8ac);
  const tur=(x,y,z,r,h,cap)=>lathe(K,x,y,z,[[0,r,white],[h,r,white],[h+cap,r*.72,shade],[h+cap+.05,0,shade]],light?10:16);
  for(const [x,dir] of [[-26.6,-1],[23.4,1]]) {
    tur(x,0,D,4.5,3.4,.5);
    for(const y of [-.95,.95]) K.bar([x+dir*3.8,y,D+2.1],[x+dir*13.2,y,D+2.35],.8,dark);
    footprints.push({id:'battleship_illinois_1893:turret:'+(dir>0?'fore':'aft'),pts:hullOutline(()=>4.6,9.2,F.w(x,0),ILLINOIS.heading,0,8),top:level+D+3.9});
  }
  for(const x of [-13.9,9.5]) for(const s of [1,-1]) {
    tur(x,s*5.6,D+2.6,3.0,2.0,1.4);
    for(const y of [-.55,.55]) K.bar([x,s*(5.6+2.5)+y,D+3.7],[x,s*(5.6+8.9)+y,D+4.0],.5,dark);
  }
  footprints.push({id:'battleship_illinois_1893:superstructure',pts:[F.w(-21,-7.7),F.w(20,-7.7),F.w(20,7.7),F.w(-21,7.7)],top:level+D+2.6});
  // Two funnels with a light band, ventilators, the boat cranes and the boats between them.
  for(const x of [-6.4,9.0]) {
    lathe(K,x,0,D+2.6,[[0,1.35,dark],[9.3,1.35,dark],[9.3,1.4,0xd6d2c8],[10.3,1.4,0xd6d2c8],[10.3,1.35,dark],[12.3,1.35,dark]],light?10:14);
  }
  for(const [x,y] of [[-9.5,2.4],[-9.5,-2.4],[12.4,2.6],[12.4,-2.6],[-1.2,3.1],[-1.2,-3.1]])
    lathe(K,x,y,D+4.8,[[0,.32,white],[1.5,.32,white],[1.7,.55,white],[2.2,.55,0x2a2926]],6);
  for(const s of [1,-1]) {
    const p=[[1.5,s*2.4,D+4.8],[1.5,s*2.4,D+9.6],[1.5,s*3.4,D+11.0],[1.5,s*5.0,D+11.4],[1.5,s*6.0,D+10.6]];
    for(let i=0;i+1<p.length;i++) K.bar(p[i],p[i+1],.34,dark);
    boat(K,1.5,s*5.4,D+2.75,8.5,1.9,0xece9e1);
    boat(K,-44,s*(half(-44/(L/2))+.9),D+1.3,7.0,1.7,0xece9e1);
    K.bar([-41,s*(half(-41/(L/2))-.2),D],[-41,s*(half(-41/(L/2))+1),D+2.8],.16,dark);
    K.bar([-47,s*(half(-47/(L/2))-.2),D],[-47,s*(half(-47/(L/2))+1),D+2.8],.16,dark);
  }
  // The military mast with its two fighting tops, the bridge before it, and the searchlights.
  lathe(K,17,0,D+2.6,[[0,.85,dark],[16.6,.7,dark]],light?8:12);
  for(const [z,r] of [[11.2,2.3],[16.8,1.8]]) lathe(K,17,0,D+z,[[0,r*.8,dark],[.15,r,dark],[1.0,r,dark],[1.0,r*.2,dark]],light?10:16);
  K.bar([17,0,D+19.2],[17,0,D+25.2],.28,dark);
  K.bar([17,-2.4,D+22.6],[17,2.4,D+22.6],.14,dark);
  K.block(13.6,0,D+2.6,3.2,4.2,2.6,white);
  K.block(13.6,0,D+5.2,3.6,14,.2,0x8c877c);
  for(const s of [1,-1]) for(const [x,y,z] of [[13.6,s*6.3,D+5.4],[-9.5,s*5.2,D+2.6]]) lathe(K,x,y,z,[[0,.45,dark],[.9,.45,dark],[.9,.6,0x9c988c],[1.1,0,0x9c988c]],8);
  // Staffs and flags: the ensign astern, the jack at the bow.
  K.bar([-L/2+1.2,0,D],[-L/2+1.2,0,D+7.5],.14,dark); flag(K,-L/2+1.1,0,D+7.4,3.2,1.8,true);
  K.bar([L/2-1.5,0,D],[L/2-1.5,0,D+4.2],.12,dark); flag(K,L/2-1.6,0,D+4.1,1.5,1.0,false);
  // Accommodation ladders down her starboard side to the water, and boats lying off.
  for(const x of [-33,29]) {
    const h=half(x/(L/2));
    for(let k=0;k<=10;k++) { const f=k/10; K.bar([x-1.6+f*3.4,-(h+.2+f*.3),D-.1-f*(D-.6)],[x-1.6+f*3.4,-(h+1.4+f*.3),D-.1-f*(D-.6)],.1,0x6a5a48); }
    K.bar([x-1.6,-(h+.2),D],[x+1.8,-(h+.5),.6],.12,dark); K.bar([x-1.6,-(h+1.4),D],[x+1.8,-(h+1.7),.6],.12,dark);
    K.block(x+2.6,-(h+1.1),.1,2.2,1.6,.4,0x6a5a48);
  }
  for(const [x,y,l] of [[-30,-16.5,6.5],[6,-15.5,7],[14,-17.8,8.5]]) boat(K,x,y,-.25,l,1.9,0xefece4);
  // Rails along her deck edge (wire, drawn as lines).
  const W=(x,y,z)=>{ const [e,nn]=F.w(x,y); return [e,level+z,-nn]; };
  for(const s of [1,-1]) {
    for(let i=1;i<n-1;i++) {
      const x0=xs[i]*L/2,x1=xs[i+1]*L/2,h0=half(xs[i])*.95,h1=half(xs[i+1])*.95;
      if(s===1 && x0>-41.6 && x0<-39) continue;
      ropes.push(...W(x0,s*h0,D+1.05),...W(x1,s*h1,D+1.05),...W(x0,s*h0,D+.55),...W(x1,s*h1,D+.55),...W(x0,s*h0,D),...W(x0,s*h0,D+1.05));
    }
    for(const x of [-21,20]) ropes.push(...W(x,s*7.6,D+2.6),...W(x,s*7.6,D+3.6));
    ropes.push(...W(-21,s*7.6,D+3.6),...W(20,s*7.6,D+3.6));
    // shrouds of the military mast, stays to the stem and the stern staff
    ropes.push(...W(17,s*.6,D+11.2),...W(14.5,s*7.2,D+2.6));
  }
  ropes.push(...W(17,0,D+16.8),...W(L/2-1.5,0,D+4.2));

  // Her deck, to walk: the outline drawn in from her side, at the deck.
  const ring=hullOutline((t)=>Math.max(.2,half(t)*.97-.4),L-1.2,[ILLINOIS.e,ILLINOIS.n],ILLINOIS.heading,0,n);
  decks.push({id:'battleship_illinois_1893:deck',y:level+D,pts:ring});
  for(const [id,x] of [['jack',L/2-1.5],['ensign',-L/2+1.2]]) footprints.push({id:'battleship_illinois_1893:'+id,pts:hullOutline(()=>.3,.6,F.w(x,0),ILLINOIS.heading,0,4),top:level+D+3});

  // The pier: plank deck on piles, a rail and lamps along its lake side.
  const P=kit(), PL=NAVAL_PIER.line, pd=level+NAVAL_PIER.deck;
  const outline=pierOutline(), m=PL.length;
  const root=ground(...PL[0]);
  const deckH=(i)=>i===0?Math.max(pd,root):pd;
  P.frame(0,0,0,1,0);
  for(let i=0;i+1<m;i++) {
    const a=outline[i],b=outline[i+1],c=outline[2*m-2-i],d=outline[2*m-1-i];
    P.quad([a[0],deckH(i),-a[1]],[b[0],deckH(i+1),-b[1]],[c[0],deckH(i+1),-c[1]],[d[0],deckH(i),-d[1]],0x8f8572);
    for(const [p0,p1] of [[a,b],[d,c]]) {
      P.quad([p0[0],deckH(i)-.35,-p0[1]],[p1[0],deckH(i+1)-.35,-p1[1]],[p1[0],deckH(i+1),-p1[1]],[p0[0],deckH(i),-p0[1]],0x6f5f48);
      const seg=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]), k=Math.max(1,Math.round(seg/4));
      for(let j=0;j<k;j++) { const f=j/k, e=p0[0]+(p1[0]-p0[0])*f, nn=p0[1]+(p1[1]-p0[1])*f;
        P.bar([e,nn,-1.2+level],[e,nn,deckH(i)-.3],.32,0x4e4234); }
    }
  }
  // Lamps on posts at both ends of her and along the lake edge (plate 69).
  // ...on both edges, 0.4 m in, every 24 m or so from the pier's first bend to its end.
  const lampAt=[];
  for(const side of [1,-1]) for(let i=2;i+1<m;i++) {
    const a=PL[i], b=PL[i+1], dx=b[0]-a[0], dy=b[1]-a[1], seg=Math.hypot(dx,dy), k=Math.max(1,Math.floor(seg/24)), off=(NAVAL_PIER.width/2-.4)*side;
    for(let j=(i===2?1:0);j<k;j++) lampAt.push([a[0]+dx*j/k-dy/seg*off,a[1]+dy*j/k+dx/seg*off]);
    if(i+2===m) lampAt.push([b[0]-dy/seg*off,b[1]+dx/seg*off]);
  }
  for(const [e,nn] of lampAt) {
    const [lx,ly]=F.inv(e,nn);
    if(lx>-43&&lx<-24&&ly<14) continue;   // not on the gangway
    P.bar([e,nn,pd],[e,nn,pd+3.4],.16,0x2c2b28);
    P.block(e,nn,pd+3.3,.46,.46,.6,0xe8dfc4);
    P.block(e,nn,pd+3.9,.56,.56,.12,0x2c2b28);
  }
  add(P.geometry(),material(confidence,{roughness:.95}),'naval-pier',record);
  for(let i=1;i+1<m;i++) { const a=outline[2*m-1-i], b=outline[2*m-2-i];
    ropes.push(a[0],pd+1.0,-a[1],b[0],pd+1.0,-b[1]); }
  decks.push({id:'battleship_illinois_1893:pier',y:pd,pts:outline,
    heightAt:(e,nn)=>{ const a=PL[0],b=PL[1],dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy;
      const t=((e-a[0])*dx+(nn-a[1])*dy)/L2; return t<1&&root>pd?root+(pd-root)*Math.max(0,t):pd; }});

  // The gangway: a ramp up the pier's inner edge, a landing over her port rail at the after deck.
  const G=kit(); G.frame(ILLINOIS.e,ILLINOIS.n,level,F.a,F.b);
  const gw=1.6, x0=-26, x1=-39, rise=D-NAVAL_PIER.deck;
  const yA=11.8, yB=yA+gw;
  G.quad(G.pos(x0,yA,NAVAL_PIER.deck),G.pos(x0,yB,NAVAL_PIER.deck),G.pos(x1,yB,D),G.pos(x1,yA,D),0x8a7458);
  G.block((x1-.8),(8.4+yB)/2,D-.25,1.6,yB-8.4,.25,0x8a7458);
  for(const y of [yA,yB]) { for(let k=0;k<=4;k++) { const x=x0+(x1-x0)*k/4, z=NAVAL_PIER.deck+rise*k/4; G.bar([x,y,z],[x,y,z+1],.07,0x4a3a2a); }
    G.bar([x0,y,NAVAL_PIER.deck+1],[x1,y,D+1],.06,0x4a3a2a); }
  G.bar([x1-1.6,yB,D],[x1-1.6,yB,D+1],.07,0x4a3a2a);
  add(G.geometry(),material(confidence),'illinois-gangway',record);
  const ramp=[F.w(x0,yA),F.w(x0,yB),F.w(x1,yB),F.w(x1,yA)];
  const g0=F.w(x0,(yA+yB)/2), g1=F.w(x1,(yA+yB)/2), gl=Math.abs(x1-x0), gu=[(g1[0]-g0[0])/gl,(g1[1]-g0[1])/gl];
  decks.push({id:'battleship_illinois_1893:gangway',kind:'step',y:level+NAVAL_PIER.deck,pts:ramp,
    heightAt:(e,nn)=>{ const t=((e-g0[0])*gu[0]+(nn-g0[1])*gu[1])/gl; return t<-.02||t>1.02?null:level+NAVAL_PIER.deck+rise*Math.max(0,Math.min(1,t)); }});
  decks.push({id:'battleship_illinois_1893:landing',y:level+D,pts:[F.w(x1-1.6,8.0),F.w(x1+.1,8.0),F.w(x1+.1,yB),F.w(x1-1.6,yB)]});
  return {gangwayFoot:F.w(x0-.3,(yA+yB)/2)};
}

/** A caravel in her own frame (x stern to bow, y to port, z up from the water). */
function caravel(K,c,light,ropes,W) {
  const L=c.length, n=light?10:18, half=(t)=>caravelHalf(c,t), ts=[];
  for(let i=0;i<=n;i++) ts.push(-1+2*i/n);
  const deckAt=(t)=>c.poop&&t<c.poop.from?c.poop.z:t<c.quarter.from?c.quarter.z:c.fore&&t>c.fore.from?c.fore.z:c.waist;
  const railAt=(t)=>deckAt(t)+(deckAt(t)===c.waist?c.rail-c.waist+.5*t*t:1.0)+(t>.5&&!c.fore?(t-.5)*1.4:0);
  const hull=c.hull, upper=c.upper, wale=0x2a1f16, deckWood=0x9b8160;
  for(let i=0;i<n;i++) {
    const t0=ts[i],t1=ts[i+1],x0=t0*L/2,x1=t1*L/2,h0=half(t0),h1=half(t1),r0=railAt((t0+t1)/2);
    for(const s of [1,-1]) {
      K.quad(K.pos(x0,s*h0*.7,-1.4),K.pos(x1,s*h1*.7,-1.4),K.pos(x1,s*h1,.3),K.pos(x0,s*h0,.3),0x2b241d);
      K.quad(K.pos(x0,s*h0,.3),K.pos(x1,s*h1,.3),K.pos(x1,s*h1,c.waist+.2),K.pos(x0,s*h0,c.waist+.2),hull);
      K.quad(K.pos(x0,s*h0,c.waist+.2),K.pos(x1,s*h1,c.waist+.2),K.pos(x1,s*h1*.86,r0),K.pos(x0,s*h0*.86,r0),upper);
      for(const z of [1.0,c.waist+.1]) K.quad(K.pos(x0,s*(h0+.05),z),K.pos(x1,s*(h1+.05),z),K.pos(x1,s*(h1+.05),z+.22),K.pos(x0,s*(h0+.05),z+.22),wale);
      // rail cap
      K.quad(K.pos(x0,s*h0*.86,r0),K.pos(x1,s*h1*.86,r0),K.pos(x1,s*(h1*.86-.18),r0),K.pos(x0,s*(h0*.86-.18),r0),0x3a2a1c);
    }
    const d=deckAt((t0+t1)/2);
    const k=d>c.waist?.84:.95;
    K.quad(K.pos(x0,-h0*k,d),K.pos(x1,-h1*k,d),K.pos(x1,h1*k,d),K.pos(x0,h0*k,d),deckWood);
  }
  // The breaks of the castles, the transom and the stem.
  const breaks=[c.quarter.from,...(c.poop?[c.poop.from]:[]),...(c.fore?[c.fore.from]:[])];
  for(const tb of breaks) {
    const x=tb*L/2, h=half(tb)*.95, z0=Math.min(deckAt(tb-.01),deckAt(tb+.01)), z1=Math.max(deckAt(tb-.01),deckAt(tb+.01));
    K.wall(x,-h,x,h,z0,z1,upper); K.wall(x,h,x,-h,z0,z1,upper);
    K.wall(x,-h,x,h,z1,z1+.9,0x6a4c30);
  }
  { const x=-L/2, h=half(-1);
    K.wall(x,-h*.7,x,h*.7,-1.4,.3,0x2b241d); K.wall(x,-h,x,h,.3,railAt(-1),upper);
    K.wall(x-.03,-h*.5,x-.03,h*.5,railAt(-1)-1.8,railAt(-1)-.5,0x8a6a3e); }
  K.bar([L/2-.2,0,-1.2],[L/2+.9,0,railAt(1)+.4],.3,hull);
  if(c.bowsprit) K.bar([L/2-2,0,railAt(1)-.4],[L/2+c.bowsprit*.8,0,railAt(1)+1.8],.28,0x5a4630);
  // Vertical skids down the waist (plates 85 and 86).
  for(let x=-L*.3;x<=L*.3;x+=1.6) for(const s of [1,-1]) { const h=half(x/(L/2))+.08; K.bar([x,s*h,.6],[x,s*h,c.waist+.7],.12,wale); }
  // Shields along the Santa Maria's castle rail (plate 85).
  if(c.shields) for(let x=-L/2+1;x<c.quarter.from*L/2-.4;x+=1.15) for(const s of [1,-1]) {
    const h=half(x/(L/2))+.07, z=railAt(-.9)-.55;
    K.wall(x-.4,s*h,x+.4,s*h,z-.6,z,(Math.round(x*2)%2)?0xb3302a:0xd8b24a);
  }
  // A white awning over the waist.
  if(c.awning) { const [a,b]=c.awning, xa=a*L/2, xb=b*L/2, ha=half(a)*.85, hb=half(b)*.85, z=c.rail+1.5;
    K.quad(K.pos(xa,-ha,z),K.pos(xb,-hb,z),K.pos(xb,0,z+.5),K.pos(xa,0,z+.5),0xe9e3d3);
    K.quad(K.pos(xa,0,z+.5),K.pos(xb,0,z+.5),K.pos(xb,hb,z),K.pos(xa,ha,z),0xe9e3d3);
    for(const x of [xa,xb]) for(const s of [1,-1]) K.bar([x,s*half(x/(L/2))*.85,c.waist],[x,s*half(x/(L/2))*.85,z],.08,0x5a4630); }
  // Masts, tops, yards with their sails furled, a stern lantern.
  const masts=[];
  for(const [k,m] of c.masts.entries()) {
    const x=m.x*L/2, base=deckAt(m.x);
    K.bar([x,0,base-.5],[x,0,m.h],m.h>15?.42:.32,0x5b4630);
    masts.push({x,h:m.h});
    if(m.top) { for(let i=0;i<10;i++) { const a0=i/10*Math.PI*2,a1=(i+1)/10*Math.PI*2, r=.95;
      K.quad(K.pos(x+Math.cos(a0)*r,Math.sin(a0)*r,m.top),K.pos(x+Math.cos(a1)*r,Math.sin(a1)*r,m.top),K.pos(x+Math.cos(a1)*r*1.1,Math.sin(a1)*r*1.1,m.top+1.2),K.pos(x+Math.cos(a0)*r*1.1,Math.sin(a0)*r*1.1,m.top+1.2),i%2?0xe8e0cc:0x2b2620); } }
    for(const [z,len,kind] of m.yards) {
      if(kind==='lateen') {
        const a=[x+len*.42,0,z-len*.32], b=[x-len*.5,0,z+len*.5];
        K.bar(a,b,.18,0x5b4630); K.bar([a[0],.18,a[2]+.1],[b[0],.18,b[2]+.1],.36,0xe2d8c0);
        ropes.push(...W(a[0],0,a[2]),...W(x+len*.6,0,deckAt((x+len*.6)/(L/2))+.6));
      } else {
        K.bar([x,-len/2,z],[x,len/2,z],.2,0x5b4630); K.bar([x+.18,-len/2*.92,z-.12],[x+.18,len/2*.92,z-.12],.36,0xe2d8c0);
        for(const s of [1,-1]) ropes.push(...W(x,s*len/2,z),...W(x,0,Math.min(m.h,z+3.2)));
      }
    }
    // shrouds, three a side, and a stay forward
    for(const s of [1,-1]) for(let j=0;j<3;j++) { const xr=x-.6+j*.6, h=half(xr/(L/2));
      ropes.push(...W(x,0,(m.top??m.h-1)-.2),...W(xr,s*h,railAt(xr/(L/2)))); }
    const fwd=k===0&&c.masts[1]?c.masts[1].x*L/2:L/2+(c.bowsprit?c.bowsprit*.7:0);
    ropes.push(...W(x,0,m.h-.4),...W(fwd,0,k===0?c.masts[1].h*.6:railAt(1)+1.4));
  }
  K.bar([-L/2-.3,0,railAt(-1)],[-L/2-.3,0,railAt(-1)+1.6],.1,0x2c2620);
  K.block(-L/2-.3,0,railAt(-1)+1.6,.5,.5,.8,0xd9c48a);
  K.bar([-L/2+.6,0,railAt(-1)],[-L/2+.6,0,railAt(-1)+5],.1,0x2c2620);
  K.wall(-L/2+.55,0,-L/2-1.9,0,railAt(-1)+3.6,railAt(-1)+5,c.name==='Santa Maria'?0xc33b2d:0xd9b44a);
  return {masts,deckAt,railAt,half};
}

/**
 * @param {(e:number,n:number)=>number} ground  the drawn ground (the bed, under water)
 * @returns {{pieces:{mesh:THREE.Object3D,record:object,triangles?:number}[],footprints:object[],decks:object[],ships:object[]}}
 */
export async function naval1893(ground,confidence,detail,{level=0.193}={}) {
  const light=detail==='light', pieces=[], footprints=[], decks=[], ships=[];
  const record=(id,label,note,source_ids,extra={})=>({id,label,note,source_ids,confidence:'reconstructed',...extra});
  const add=(geometry,mat,name,rec)=>{
    if(!geometry.attributes.position.count) return null;
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.name='context:fair:naval1893:'+name;
    mesh.castShadow=mesh.receiveShadow=true;
    pieces.push({mesh,record:rec});
    return mesh;
  };
  const lines=(name,arr,rec)=>{
    if(!arr.length) return;
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));
    const l=new THREE.LineSegments(g,ropeMaterial()); l.material.opacity=.85; l.name='context:fair:naval1893:'+name;
    pieces.push({mesh:l,record:rec,triangles:0});
  };

  // --- The Battleship Illinois and the Naval Pier.
  const illinoisRecord=record('battleship_illinois_1893','Battleship Illinois',
    'The Navy\u2019s exhibit: a full-sized model, above the water line, of the new coast-line battleships Indiana, Massachusetts and Oregon, 348 feet long and 69 feet in beam, standing on piles and heavy timbers in the lake at the foot of a curved pier, so that she seemed moored to it. Her sides are brick laid to the ship\u2019s shape and finished in cement; her turrets, superstructure and great guns are cement on wood framing; her decks, mast, funnels and bridge were built as on a real ship. Sailors lived aboard and drilled at the guns, torpedoes and boats; most of her guns were real, and the Navy\u2019s bureaus showed their work on the berth deck below. Walk up the gangway from the pier. Her lines follow the Official Views plate and the 1892 map of the grounds; her fittings, colours and the pier\u2019s size are estimates.',
    [RAND,VIEWS,ZEESE]);
  {
    const F=frameOf([ILLINOIS.e,ILLINOIS.n],ILLINOIS.heading), K=kit(), ropes=[];
    K.frame(ILLINOIS.e,ILLINOIS.n,level,F.a,F.b);
    const {gangwayFoot}=battleship(K,F,light,level,ground,add,ropes,footprints,decks,illinoisRecord,confidence);
    add(K.geometry(),material(confidence,{roughness:.82}),'illinois',illinoisRecord);
    lines('illinois-rails',ropes,illinoisRecord);
    ships.push({id:illinoisRecord.id,at:[ILLINOIS.e,ILLINOIS.n],gangwayFoot,outline:hullOutline(illinoisHalf,ILLINOIS.length,[ILLINOIS.e,ILLINOIS.n],ILLINOIS.heading)});
  }

  // --- The caravels, from the day the Santa Maria anchored off the fair.
  const caravelNote={
    santa_maria_caravel_1893:'A copy of Columbus\u2019s flagship, built for the Spanish government at Cadiz and Barcelona for the four-hundredth anniversary. She sailed from Cadiz on 18 February 1893 by Havana and New York, came up the St. Lawrence and the lakes, and dropped anchor before the fair on 7 July, 147 days out; 71 ft 3 in long, 25 ft 8 in in beam. Thousands came aboard to see every part of her. The Official Views plate shows her at a stone quay, her yards bare, an awning over her waist and painted shields along her stern castle; she is drawn at the Casino\u2019s quay on the South Inlet, near the Convent of La R\u00e1bida, a reading of that plate. Her colours and fittings are estimates.',
    pinta_caravel_1893:'A copy of the Pinta, built at the expense of the United States, which crossed with the Santa Maria and the Ni\u00f1a. The Official Views plate shows her moored stern to stern with the Ni\u00f1a at a quay below the Agricultural Building, square yards on her fore and main masts and a lateen yard on her mizzen; she is drawn there from the day the Santa Maria came, 7 July (her own day is not known). Her size, colours and fittings are estimates from the plate.',
    nina_caravel_1893:'A copy of the Ni\u00f1a, built at the expense of the United States, which crossed with the Santa Maria and the Pinta. The Official Views plate shows her stern to stern with the Pinta at a quay below the Agricultural Building, with the long slanting lateen yards she carried on every mast and no raised deck at her bow; she is drawn there from the day the Santa Maria came, 7 July (her own day is not known). Her size, colours and fittings are estimates from the plate.',
  };
  for(const c of CARAVELS) {
    if(!onView(c.id)) continue;
    const rec=record(c.id,c.name,caravelNote[c.id],[VIEWS,RAND,CONCAS]);
    const F=frameOf(c.at,c.heading), K=kit(), ropes=[];
    const W=(x,y,z)=>{ const [e,n]=F.w(x,y); return [e,level+z,-n]; };
    K.frame(c.at[0],c.at[1],level,F.a,F.b);
    const s=caravel(K,c,light,ropes,W);
    add(K.geometry(),material(confidence,{roughness:.9}),c.id,rec);
    lines(c.id+'-rigging',ropes,rec);
    for(const m of s.masts) footprints.push({id:c.id+':mast:'+m.x.toFixed(1),pts:hullOutline(()=>.35,.7,F.w(m.x,0),c.heading,0,4),top:level+m.h});
    // Her deck, to walk: the waist level, and the castles up a short stair across the break.
    const L=c.length, ring=hullOutline((t)=>Math.max(.15,s.half(t)*.93-.2),L-.6,c.at,c.heading,0,light?10:18);
    const breaks=[c.quarter.from,...(c.poop?[c.poop.from]:[]),...(c.fore?[c.fore.from]:[])];
    const heightAt=(e,n)=>{ const [x]=F.inv(e,n), t=x/(L/2);
      for(const tb of breaks) { const d=(t-tb)*L/2; if(Math.abs(d)<1.25) { const lo=s.deckAt(tb-(tb<0?-.02:.02)), hi=s.deckAt(tb+(tb<0?-.02:.02));
        const f=tb<0?(1.25-d)/2.5:(d+1.25)/2.5; return level+lo+(hi-lo)*Math.max(0,Math.min(1,f)); } }
      return level+s.deckAt(t); };
    decks.push({id:c.id+':deck',kind:'step',y:level+c.waist,pts:ring,heightAt});
    // A gangway from the quay to her waist, square from her side until it is 2.5 m onto the bank.
    const gx=-.05*L, side=c.side, railY=s.half(gx/(L/2));
    let reach=1.5;
    while(!c.quay && reach<14 && ground(...F.w(gx,side*(railY+reach)))<level+.25) reach+=.25;
    const top=F.w(gx,side*(railY-.3)), foot=F.w(gx,side*(railY+reach+(c.quay?.2:2.5)));
    const yTop=level+c.waist, yFoot=c.quay??ground(...foot);
    const G=kit(), gw=1.1, gl=Math.hypot(foot[0]-top[0],foot[1]-top[1]), gu=[(foot[0]-top[0])/gl,(foot[1]-top[1])/gl];
    G.frame(top[0],top[1],yTop,gu[0],gu[1]);
    const rise=yFoot-yTop;
    G.quad(G.pos(0,-gw/2,0),G.pos(gl,-gw/2,rise),G.pos(gl,gw/2,rise),G.pos(0,gw/2,0),0x8a7458);
    for(const y of [-gw/2,gw/2]) { for(const x of [0,gl/2,gl]) G.bar([x,y,rise*x/gl],[x,y,rise*x/gl+1.0],.06,0x5a4632);
      G.bar([0,y,1.0],[gl,y,rise+1.0],.05,0x5a4632); }
    add(G.geometry(),material(confidence),c.id+'-gangway',rec);
    const gp=[[0,-gw/2],[gl,-gw/2],[gl,gw/2],[0,gw/2]].map(([x,y])=>[top[0]+gu[0]*x-gu[1]*y,top[1]+gu[1]*x+gu[0]*y]);
    decks.push({id:c.id+':gangway',kind:'step',y:yTop,pts:gp,
      heightAt:(e,n)=>{ const t=((e-top[0])*gu[0]+(n-top[1])*gu[1])/gl; return t<-.02||t>1.02?null:yTop+rise*Math.max(0,Math.min(1,t)); }});
    ships.push({id:c.id,at:c.at,gangwayFoot:foot,outline:hullOutline(s.half,L,c.at,c.heading)});
  }
  return {pieces,footprints,decks,ships};
}
