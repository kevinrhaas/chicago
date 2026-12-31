/** The peoples who lived on the 1893 fairgrounds as an exhibit, and the whaler moored beside
 * them (T-4433, Kevin 2026-12-19 "Keep going" on the fair):
 *
 *   - the Ethnographical grounds of the Department of Anthropology on the east shore of South
 *     Pond, between the water and the Intramural trestle west of the Leather Building (Rand
 *     McNally's handbook, O 24; Flinn p. 54): the Kwakwaka'wakw house from Fort Rupert with its
 *     carved poles and a canoe on the bank, the Penobscot families' birch-bark wigwams and
 *     canoes, and the Iroquois bark house beside them (The Dream City, plates "The Totem Poles"
 *     and "Penobscot Indians");
 *   - the Esquimaux Village of the Labrador Inuit inside the 57th Street entrance (A 14), a
 *     stockade with its dwellings, kayaks and sledges (Rand McNally; The Dream City);
 *   - the old whaling bark Progress of New Bedford, moored along the east side of South Pond
 *     close to the Ethnographical exhibit (P 23/24), 25 cents to go aboard.
 *
 * Places come from the handbook's map squares fitted to the drawn fair (the grid fits the
 * buildings to about half a square) and from the plates' views; sizes, colours and the
 * dwellings' make are estimates, declared in L-1893-peoples-villages-4433. The painted house
 * front and the poles' carving are left plain rather than invented. Research note:
 * docs/RESEARCH/worlds-fairs/1893/PEOPLES-VILLAGES.md. */
import * as THREE from 'three';
import {paintedOnce} from './canvas-release.js';
import {kit,material} from './edges-1893.js';
import {buildFleetTemplate,fleetDeckPlan} from './fleet-model.js';
import {vesselMaterial,ropeMaterial} from './vessel-model.js';
import {onView} from './fair-calendar-1893.js';

const RAND='rand_mcnally_handbook_1893', FLINN='flinn_1893_official_guide',
  DREAM='dream_city_1893_ethnology_plates', BECK='beck_wcf_ethnology_villages_2016',
  PEABODY='peabody_kwakwakawakw_wce_1893', MUN='mun_labrador_inuit_1893',
  WESTERLY='westerly_progress_charles_phelps', WHALE_BLOG='worldsfair1893_progress_whaler';

function hash(...v) {
  let s=0; for(const x of v) s=Math.sin(s*12.9898+x*78.233+1.618)*43758.5453;
  return s-Math.floor(s);
}
const tint=(hex,k)=>{ const c=new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); };

/* -------------------------------------------------------------------------- */
/* where                                                                       */
/* -------------------------------------------------------------------------- */

/** The Intramural trestle along the grounds (context intramural.main, points 53 to 52): the
 * strip between it and South Pond is laid off along it, s metres from its north point and
 * `off` metres out from it toward the pond. */
export const TRESTLE=Object.freeze([[5361.434,-12153.585],[5461.984,-12266.918]]);
const U=(()=>{ const [[a,b],[c,d]]=TRESTLE, L=Math.hypot(c-a,d-b); return [(c-a)/L,(d-b)/L]; })();
const W=[U[1],-U[0]];             // out from the trestle, toward the pond
export const along=(s,off)=>[TRESTLE[0][0]+U[0]*s+W[0]*off, TRESTLE[0][1]+U[1]*s+W[1]*off];

/** Every site, with what it is for the gate step (tools/test_peoples_villages_1893.mjs): `foot`
 * is its ground plan [w along the trestle or east, d toward the front], `face` the way its front
 * looks (unit e,n). */
export const SITES=Object.freeze({
  iroquois: {at:along(36,17), face:W, foot:[6.2,4.6]},
  wigwams: [[48,15.5,2.4],[55.5,13.8,2.3],[63,15.8,2.5],[70.5,14.2,2.2]].map(([s,o,r])=>({at:along(s,o),r})),
  birchCanoes: [{at:along(60,31),len:5.2},{at:along(66,33),len:4.8}],
  house: {at:along(104,30), face:W, foot:[12,13]},
  poles: [[-6.6,3.6,11.2,.36],[-3.4,4.6,13.6,.42],[3.3,4.4,12.4,.40],[6.5,3.2,9.6,.34],[-9.4,6.2,8.4,.31]],
  dugout: {at:along(97,52), len:9.4},
  // The Esquimaux Village: its stockade (w east-west, d north-south) east of the trestle's turn
  // and north of the north-west pond; the gate on its east side, toward the 57th Street entrance.
  inuit: {at:[4240,-10456], foot:[42,36]},
  // The Progress alongside the bank, her starboard side to it, her bow to the north-west.
  progress: {at:[5360,-12290], heading:[-0.6,0.8], scale:32.8/43},
});

/* -------------------------------------------------------------------------- */
/* a painted sign or two                                                       */
/* -------------------------------------------------------------------------- */

const SIGNS=[['ESQUIMAUX VILLAGE','ADMISSION 25 CENTS','#2a3446','#efe4c4'],
  ['WHALING BARK "PROGRESS"','OF NEW BEDFORD \u00b7 25 CENTS','#1f2a22','#efe1bb']];
function signAtlas() {
  if(typeof document==='undefined') return null;
  const Wd=512,H=128,cv=document.createElement('canvas'); cv.width=Wd; cv.height=H*SIGNS.length;
  const g=cv.getContext('2d');
  SIGNS.forEach(([a,b,bg,fg],i)=>{
    const y=i*H;
    g.fillStyle=bg; g.fillRect(0,y,Wd,H);
    g.strokeStyle=fg; g.lineWidth=4; g.strokeRect(8,y+8,Wd-16,H-16);
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
    let size=46; g.font=`bold ${size}px Georgia, 'Times New Roman', serif`;
    while(g.measureText(a).width>Wd-40 && size>14) { size-=2; g.font=`bold ${size}px Georgia, 'Times New Roman', serif`; }
    g.fillText(a,Wd/2,y+H*.38);
    g.font=`bold 26px Georgia, 'Times New Roman', serif`; g.fillText(b,Wd/2,y+H*.74);
    for(let k=0;k<70;k++) { g.fillStyle=`rgba(60,45,30,${.03+.05*hash(i,k)})`; g.fillRect(hash(k,i)*Wd,y+hash(i+k,3)*H,2+hash(k,7)*12,1+hash(k,9)*3); }
  });
  const map=paintedOnce(new THREE.CanvasTexture(cv));
  map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4;
  return map;
}
const signUv=(i)=>{ const v0=1-(i+1)/SIGNS.length+.004,v1=1-i/SIGNS.length-.004; return [[.004,v0],[.996,v0],[.996,v1],[.004,v1]]; };

/* -------------------------------------------------------------------------- */
/* shapes, in a kit's local frame (x across, y toward the front, z up)        */
/* -------------------------------------------------------------------------- */

/** A ring-built solid of revolution about the local z axis at (x,y): rings [[z,r,tint],...]. */
function lathe(K,x,y,z0,rings,sides=8,phase=0,uv=null) {
  const at=(z,r,i)=>{ const a=phase+i/sides*Math.PI*2; return K.pos(x+Math.cos(a)*r,y+Math.sin(a)*r,z0+z); };
  for(let k=0;k+1<rings.length;k++) {
    const [za,ra,ta]=rings[k],[zb,rb]=rings[k+1];
    for(let i=0;i<sides;i++) K.quad(at(za,ra,i),at(za,ra,i+1),at(zb,rb,i+1),at(zb,rb,i),tint(ta,.92+.12*hash(k,i,x)),
      uv?[uv(i/sides,za),uv((i+1)/sides,za),uv((i+1)/sides,zb),uv(i/sides,zb)]:undefined);
  }
}

/** Birch bark, for the wigwams (T-4576): the pale sheet with its dark lenticels lying across it,
 * the peeled and weathered patches, and here and there a seam sewn down a sheet's edge. It tiles;
 * the sheets' own tones and their laps stay the builder's (wigwam). The wigwams were coursed as
 * shingles by the photographed surfaces, which read as stone; a mapped piece is left alone. */
function barkSkin(light) {
  if(typeof document==='undefined') return null;
  const S=light?256:512, u=S/512, cv=document.createElement('canvas'); cv.width=cv.height=S;
  const g=cv.getContext('2d');
  g.fillStyle='#f1ece2'; g.fillRect(0,0,S,S);
  for(let j=0;j<46;j++) { // peeled and weathered patches
    const x=hash(j,1)*S, y=hash(j,2)*S, w=(20+90*hash(j,3))*u, h=(8+34*hash(j,4))*u;
    g.fillStyle=hash(j,5)<.5?`rgba(255,252,244,${.25+.3*hash(j,6)})`:`rgba(150,128,100,${.1+.16*hash(j,6)})`;
    for(const dx of [-S,0,S]) for(const dy of [-S,0,S]) { g.beginPath(); g.ellipse(x+dx,y+dy,w,h,0,0,Math.PI*2); g.fill(); }
  }
  for(let j=0;j<(light?260:520);j++) { // lenticels
    const x=hash(j,11)*S, y=hash(j,12)*S, len=(5+34*hash(j,13)*hash(j,14))*u, w=(1+1.5*hash(j,15))*u;
    g.fillStyle=`rgba(58,42,28,${.25+.45*hash(j,16)})`;
    for(const dx of [-S,0]) g.fillRect(x+dx,y,len,w);
  }
  for(let j=0;j<3;j++) { // a sewn edge
    const x=(60+hash(j,21)*392)*u, y0=hash(j,22)*S, len=(120+160*hash(j,23))*u;
    g.fillStyle='rgba(70,52,36,.55)'; g.fillRect(x,y0,1.5*u,len);
    g.fillStyle='rgba(40,30,22,.7)';
    for(let y=y0;y<y0+len;y+=9*u) g.fillRect(x-3*u,y,7.5*u,1.5*u);
  }
  const map=paintedOnce(new THREE.CanvasTexture(cv));
  map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4; map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
}

/** A Penobscot wigwam: a cone of birch-bark sheets on poles that stand out above it. */
function wigwam(K,r,h,v) {
  const sides=14, bark=[0xb3a48a,0xa39377,0xbfb197], band=0x4a3d30;
  const rings=[];
  for(let k=0;k<=6;k++) { const z=h*k/6, rr=r*(1-k/6*.94); rings.push([z,rr,k%2?bark[(v+k)%3]:bark[(v+k+1)%3]]); }
  lathe(K,0,0,0,rings,sides,hash(v)*.4,(a,z)=>[a*5+v*.37,z/1.4+v*.23]);
  // The dark seams where the sheets lap.
  for(const k of [1,2,3,4]) { const z=h*k/6+.03, rr=r*(1-k/6*.94)+.02;
    for(let i=0;i<sides;i++) { const a0=i/sides*Math.PI*2+hash(v)*.4,a1=(i+1)/sides*Math.PI*2+hash(v)*.4;
      K.quad(K.pos(Math.cos(a0)*rr,Math.sin(a0)*rr,z),K.pos(Math.cos(a1)*rr,Math.sin(a1)*rr,z),
        K.pos(Math.cos(a1)*(rr-.01),Math.sin(a1)*(rr-.01),z+.06),K.pos(Math.cos(a0)*(rr-.01),Math.sin(a0)*(rr-.01),z+.06),band); } }
  // The door: a hide hung over a low opening on the front.
  K.quad(K.pos(-.45,r*.93+.03,0),K.pos(.45,r*.93+.03,0),K.pos(.3,r*.62+.03,1.45),K.pos(-.3,r*.62+.03,1.45),0x3a2c20);
  // The poles crossing at the top.
  for(let i=0;i<6;i++) { const a=i/6*Math.PI*2+.3;
    K.bar([Math.cos(a)*r*.1,Math.sin(a)*r*.1,h*.92],[-Math.cos(a)*.55,-Math.sin(a)*.55,h+.95],.07,0x5b4632); }
}

/** A canoe: a hull from stem to stern, sheer swept up at the ends.
 * T-4576: the hull was a V of one flat board a side on a flat floor; its section is now the
 * round of a hollowed log or a bark skin on ribs (five strakes a side, two on phones), with a
 * gunwale's thickness between the outside and the inside. The same length, beam, depth and sheer. */
function canoe(K,len,beam,depth,hullTint,insideTint,ends=.5,light=false) {
  const n=light?10:18, m=light?2:5, sec=[];
  for(let i=0;i<=n;i++) {
    const t=i/n, x=(t-.5)*len, w=beam/2*Math.pow(Math.sin(Math.PI*t),.7), lift=ends*Math.pow(Math.abs(2*t-1),3);
    sec.push({x,w,top:depth+lift,bot:.04+lift*.6});
  }
  // The half-section, gunwale (j=0) to keel (j=m): full in the bilge, fair into the keel.
  const half=(q,j,s,inset=0)=>{ const u=j/m, y=q.w*Math.pow(1-Math.pow(u,2.2),1/2.2);
    return K.pos(q.x,s*Math.max(0,y-inset*(1-u)),q.top-(q.top-q.bot)*Math.pow(u,1.25)+inset*u*1.4); };
  for(let i=0;i<n;i++) {
    const a=sec[i],b=sec[i+1];
    for(const s of [1,-1]) {
      for(let j=0;j<m;j++) {
        const out=tint(hullTint,(j===m-1?.82:1)*(.95+.1*hash(i,j,len))), ins=tint(insideTint,.9+.14*hash(j,i,beam));
        const q=[half(a,j,s),half(b,j,s),half(b,j+1,s),half(a,j+1,s)], r=[half(a,j,s,.045),half(b,j,s,.045),half(b,j+1,s,.045),half(a,j+1,s,.045)];
        if(s>0) { K.quad(q[0],q[1],q[2],q[3],out); K.quad(r[1],r[0],r[3],r[2],ins); }
        else { K.quad(q[1],q[0],q[3],q[2],out); K.quad(r[0],r[1],r[2],r[3],ins); }
      }
      K.quad(half(a,0,s),half(b,0,s),half(b,0,s,.045),half(a,0,s,.045),tint(insideTint,1.12)); // the gunwale
    }
  }
}

/** A hull is one smooth skin (a hollowed log, a sheet of bark): the photographed surfaces
 * (fair-photo-1893.js) take it as their carved family, a faint wander and no courses, where the
 * wood family laid shingle courses on every face that looks up (T-4576). */
function smoothHull(g) {
  g.setAttribute('aFairFamily',new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(11),1));
  return g;
}

/** A carved pole: stacked figures as swellings of the trunk in weathered cedar and paint; the
 * carving itself is not drawn (see the card). Two poles carry spread wings at the top.
 *
 * T-4576: each was eight flat sides of beads in solid bands. It is now one tapering cedar log,
 * turned round (20 sides, 10 on phones), the figures soft swellings of it and its top a worn
 * end, wearing a painted skin (poleSkin): straight grain, the long checks a cedar log opens as
 * it dries, the grey of weather at the top and the damp at the foot, and the same bands of paint
 * in the same places, now worn off along the grain. Form and surface only: no crest is drawn. */
const POLE_PAINT=[0x1d1916,0x8b2c20,0x2f5f5b,0xd8cfbc];
const POLE_CEDAR=0x8a6f55, POLE_COLS=8, POLE_SPAN=14.4, POLE_BARE=5, POLE_PALE=6;
/** The stacked figures of pole `v`, foot to top: where each stands, how far it swells and what
 * paint its middle carries (null: bare cedar). The same numbers the 2026-12 poles drew. */
export function poleFigures(h,r,v) {
  const out=[];
  let z=0, k=0;
  while(z<h-.3) {
    const seg=Math.min(h-z,1.3+hash(v,k)*1.1);
    out.push({z,seg,swell:.03+.07*hash(k,v,3),
      paint:hash(v,k,7)<.55?null:POLE_PAINT[Math.floor(hash(k,v,9)*POLE_PAINT.length)]});
    z+=seg; k++;
  }
  return out;
}
const smooth=(a,b,t)=>{ const u=Math.max(0,Math.min(1,(t-a)/(b-a))); return u*u*(3-2*u); };
/** The log's radius at height z: a butt that tapers to the top, each figure a soft swelling
 * between two shallow waists, the top end worn round. */
export function poleRadius(h,r,figures,z) {
  const f=figures.find(q=>z<q.z+q.seg)??figures.at(-1), t=Math.max(0,Math.min(1,(z-f.z)/f.seg));
  const body=r*(1.07-.2*z/h)*(.965+f.swell*smooth(0,.25,t)*(1-smooth(.7,1,t)));
  const worn=Math.max(0,(z-(h-.16))/.16);
  return body*Math.sqrt(Math.max(.2,1-.62*worn*worn));
}
/** The poles' skin: one column of the sheet for each pole (its foot at the bottom, POLE_SPAN m
 * to the sheet's height), one of bare cedar and one of pale grain for the painted wings. `bump`
 * is the same grain and checks as heights, for the light to catch (full detail only). */
function poleSkin(poles,light) {
  if(typeof document==='undefined') return null;
  // 256 px round a log and 1024 up the sheet at full detail: about a centimetre a pixel.
  const H=light?512:1024, Wd=H*2, cw=Wd/POLE_COLS, ux=cw/256, uy=H/1024;
  const mk=(w,h)=>{ const cv=document.createElement('canvas'); cv.width=w; cv.height=h; return cv; };
  const cv=mk(Wd,H), g=cv.getContext('2d'), bv=light?null:mk(Wd/2,H/2), b=bv?.getContext('2d');
  const mixHex=(c,d,t,k=1)=>'#'+new THREE.Color(c).lerp(new THREE.Color(d),t).multiplyScalar(k).getHexString();
  if(b) { b.scale(.5,.5); b.fillStyle='rgb(150,150,150)'; b.fillRect(0,0,Wd,H); }
  const silver=0xa39c90;
  for(let c=0;c<POLE_COLS;c++) {
    const x0=c*cw, P=poles[c], pale=c===POLE_PALE, base=pale?0xd9d2c4:POLE_CEDAR;
    const rnd=(...v)=>hash(c+1,...v);
    // The wood itself: narrow strips of a slightly different tone each, some gone grey.
    const strip=3*ux, strips=Math.ceil(cw/strip);
    for(let i=0;i<strips;i++) {
      g.fillStyle=mixHex(base,silver,pale?0:.4*rnd(i,1)*rnd(i,5),.9+.2*rnd(i,2));
      g.fillRect(x0+i*strip,0,strip+.5,H);
    }
    // The bands of paint, ragged at their edges and worn off along the grain.
    if(P) for(const [k,f] of poleFigures(P.h,P.r,P.v).entries()) {
      if(f.paint==null) continue;
      const yb=H-(f.z+f.seg*.25)/POLE_SPAN*H, yt=H-(f.z+f.seg*.7)/POLE_SPAN*H;
      // the band's own ragged outline first, then the tone of each strip inside it
      g.fillStyle=mixHex(f.paint,POLE_CEDAR,.16);
      g.beginPath(); g.moveTo(x0,yt);
      for(let i=0;i<=strips;i++) g.lineTo(x0+i*strip,yt+(rnd(k,i%strips,3)-.5)*9*uy);
      for(let i=strips;i>=0;i--) g.lineTo(x0+i*strip,yb+(rnd(k,i%strips,4)-.5)*11*uy);
      g.closePath(); g.fill();
      for(let i=0;i<strips;i++) {
        g.fillStyle=mixHex(f.paint,POLE_CEDAR,.1+.12*rnd(k,i,6),.95+.1*rnd(k,i,8));
        g.fillRect(x0+i*strip,yt+5*uy,strip+.5,yb-yt-11*uy);
      }
      const flakes=Math.round((yb-yt)/uy*256/150);
      for(let j=0;j<flakes;j++) {
        // slivers gone along the grain, more toward the band's edges where the weather gets under it
        const e=rnd(k,j,11), edge=rnd(k,j,12)<.5?e*e*.5:1-e*e*.5, len=(8+62*rnd(k,j,13)*rnd(k,j,14))*uy;
        const x=x0+(3+rnd(k,j,18)*250)*ux, y=yt+(yb-yt)*edge, w=(1.2+2.6*rnd(k,j,19))*ux;
        g.fillStyle=mixHex(POLE_CEDAR,silver,.3*rnd(k,j,15),.85+.3*rnd(k,j,16));
        g.globalAlpha=.55+.4*rnd(k,j,17);
        g.beginPath(); g.moveTo(x,y-len/2); g.quadraticCurveTo(x+w,y,x,y+len/2); g.quadraticCurveTo(x-w,y,x,y-len/2); g.fill();
      }
      g.globalAlpha=1;
    }
    // Straight grain, dark and light.
    for(let j=0;j<(light?260:520);j++) {
      const x=x0+rnd(j,21)*(cw-2*ux), y=rnd(j,22)*H, len=(30+280*rnd(j,23))*uy, w=ux*(1+rnd(j,26)), dark=rnd(j,24)<.62, a=dark?.06+.15*rnd(j,25):.05+.1*rnd(j,25);
      g.fillStyle=dark?`rgba(38,26,17,${a})`:`rgba(238,224,198,${a})`;
      g.fillRect(x,y-len/2,w,len);
      if(b) { b.fillStyle=dark?`rgba(70,70,70,${a*1.6})`:`rgba(225,225,225,${a*1.6})`; b.fillRect(x,y-len/2,w,len); }
    }
    // The checks: long cracks down the grain, each a dark line with a lit lip.
    if(!pale) for(let j=0;j<(light?8:15);j++) {
      let x=x0+(6+rnd(j,31)*244)*ux, y=rnd(j,32)*H;
      const n=Math.round(3+16*rnd(j,33)*rnd(j,34)), w=(1.6+1.6*rnd(j,35))*ux, step=18*uy;
      for(let i=0;i<n;i++) {
        const taper=Math.sin(Math.PI*(i+.5)/n);
        g.fillStyle=`rgba(24,16,11,${.3+.5*taper})`; g.fillRect(x,y,w*(.5+.6*taper),step+uy);
        g.fillStyle='rgba(250,236,210,.14)'; g.fillRect(x+w*(.5+.6*taper),y,ux,step+uy);
        if(b) { b.fillStyle=`rgba(20,20,20,${.4+.55*taper})`; b.fillRect(x,y,w*(.5+.6*taper)+ux,step+uy); }
        y+=step; x+=(rnd(j,i,36)-.5)*2.4*ux;
      }
    }
    // Weather: grey toward the top of the log, dark and damp at its foot.
    if(P) {
      const top=H-P.h/POLE_SPAN*H, wash=g.createLinearGradient(0,top,0,top+H*.3);
      wash.addColorStop(0,'rgba(176,170,158,.42)'); wash.addColorStop(1,'rgba(176,170,158,0)');
      g.fillStyle=wash; g.fillRect(x0,0,cw,top+H*.3);
      const damp=g.createLinearGradient(0,H,0,H-70*uy);
      damp.addColorStop(0,'rgba(30,24,18,.6)'); damp.addColorStop(1,'rgba(30,24,18,0)');
      g.fillStyle=damp; g.fillRect(x0,H-70*uy,cw,70*uy);
    }
  }
  const tex=(canvas,srgb)=>{ const t=paintedOnce(new THREE.CanvasTexture(canvas)); if(srgb) t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t; };
  return {map:tex(cv,true),bump:bv?tex(bv,false):null};
}
const poleUv=(col,u,z)=>[(col+.02+.96*u)/POLE_COLS,z/POLE_SPAN];
function pole(K,h,r,v,wings,col,light) {
  const figures=poleFigures(h,r,v), sides=light?10:20, step=light?.5:.2, n=Math.ceil((h-.16)/step);
  const zs=[]; for(let k=0;k<=n;k++) zs.push((h-.16)*k/n);
  zs.push(...(light?[h]:[h-.11,h-.06,h-.025,h]));
  // The seam of the skin is at the back, away from the pond.
  const at=(z,i)=>{ const a=-Math.PI/2+i/sides*Math.PI*2, rr=poleRadius(h,r,figures,z); return K.pos(Math.cos(a)*rr,Math.sin(a)*rr,z); };
  for(let k=0;k+1<zs.length;k++) {
    const za=zs[k], zb=zs[k+1];
    for(let i=0;i<sides;i++) K.quad(at(za,i),at(za,i+1),at(zb,i+1),at(zb,i),0xffffff,
      [poleUv(col,i/sides,za),poleUv(col,(i+1)/sides,za),poleUv(col,(i+1)/sides,zb),poleUv(col,i/sides,zb)]);
  }
  // The log's worn end, closed.
  { const tip=K.pos(0,0,h+.03), uv=poleUv(col,.5,h-.05);
    for(let i=0;i<sides;i++) K.quad(at(h,i),at(h,i+1),tip,tip,0xd8d2c8,[uv,uv,uv,uv]); }
  if(wings) { const span=r*6.5, zz=h-.9;
    // Each wing: a weathered cedar board tapering from the body to a raised tip, a painted bar
    // along it and a dark tip; drawn from both sides and closed along its edges.
    // the boards' grain runs along them
    const grain=(c,x,z)=>[(c+.1+.5*(z-zz+.3)/1.3)/POLE_COLS,.2+(x+span)/POLE_SPAN];
    for(const s of [-1,1]) {
      const face=(y,p,tint,c)=>{ const q=p.map(([x,z])=>K.pos(s*x,y,z)), uv=p.map(([x,z])=>grain(c,s*x,z));
        if(y>0) K.quad(q[0],q[1],q[2],q[3],tint,uv); else K.quad(q[3],q[2],q[1],q[0],tint,[uv[3],uv[2],uv[1],uv[0]]); };
      const board=[[0,zz-.2],[span*.82,zz+.25],[span*.82,zz+.6],[0,zz+.85]], tip=[[span*.82,zz+.25],[span,zz+.5],[span,zz+.66],[span*.82,zz+.6]];
      const bar=[[span*.12,zz+.1],[span*.72,zz+.36],[span*.72,zz+.48],[span*.12,zz+.42]];
      for(const y of [.05,-.05]) {
        face(y,board,0xffffff,POLE_BARE); face(y,tip,POLE_PAINT[0],POLE_PALE); face(y*1.4,bar,POLE_PAINT[1],POLE_PALE);
      }
      const rim=[board[0],board[1],tip[1],tip[2],board[2],board[3]];
      for(let i=0;i+1<rim.length;i++) { const [xa,za]=rim[i],[xb,zb]=rim[i+1], dark=i===1||i===2||i===3;
        K.quad(K.pos(s*xa,.05,za),K.pos(s*xb,.05,zb),K.pos(s*xb,-.05,zb),K.pos(s*xa,-.05,za),dark?POLE_PAINT[0]:0xe6e0d6,
          [grain(dark?POLE_PALE:POLE_BARE,s*xa,za),grain(dark?POLE_PALE:POLE_BARE,s*xb,zb),grain(dark?POLE_PALE:POLE_BARE,s*xb,zb),grain(dark?POLE_PALE:POLE_BARE,s*xa,za)]); }
    }
  }
}

/** Vertical planks across a wall from (x0,y0) to (x1,y1), up to a height given along it. */
function planks(K,x0,y0,x1,y1,z0,top,w,base,v,skip) {
  const L=Math.hypot(x1-x0,y1-y0), n=Math.max(1,Math.round(L/w));
  for(let i=0;i<n;i++) {
    const t0=i/n,t1=(i+1)/n, xa=x0+(x1-x0)*t0,ya=y0+(y1-y0)*t0,xb=x0+(x1-x0)*t1,yb=y0+(y1-y0)*t1;
    if(skip?.((t0+t1)/2)) continue;
    // T-4576: a plank's top is cut to the rake it meets (it was square, a saw-tooth under the roof)
    K.quad(K.pos(xa,ya,z0),K.pos(xb,yb,z0),K.pos(xb,yb,top(t1)),K.pos(xa,ya,top(t0)),tint(base,.84+.24*hash(v,i)));
  }
}

/** The Kwakwaka'wakw house: a big cedar-plank house under a low gabled roof of wide boards, its
 * gable end the front, an oval doorway at the middle and the smoke-hole boards on the ridge. */
function bigHouse(K,w,d,v) {
  const eave=HOUSE_EAVE, rise=HOUSE_RISE, cedar=0xa39582, roof=0x7d766a, dark=0x1c1712;
  const front=d/2;
  const gableTop=(t)=>eave+rise*(1-Math.abs(2*t-1));
  const door=(t)=>Math.abs(t-.5)<.06;
  // Front from +w/2 to -w/2 so it reads from the +y side.
  planks(K,w/2,front,-w/2,front,0,gableTop,.42,cedar,v,door);
  planks(K,w/2,front,-w/2,front,2.15,gableTop,.42,cedar,v+7,(t)=>!door(t));
  K.quad(K.pos(.55,front+.02,0),K.pos(-.55,front+.02,0),K.pos(-.42,front+.02,1.95),K.pos(.42,front+.02,1.95),dark);
  planks(K,-w/2,-front,w/2,-front,0,gableTop,.5,cedar,v+3);
  planks(K,-w/2,front,-w/2,-front,0,()=>eave,.55,cedar,v+5);
  planks(K,w/2,-front,w/2,front,0,()=>eave,.55,cedar,v+9);
  // The corner and ridge posts that carry the frame.
  for(const [x,y] of [[-w/2,front],[w/2,front],[-w/2,-front],[w/2,-front]]) K.block(x*.99,y*.99,0,.45,.45,eave+.15,tint(cedar,.78));
  // The movable roof boards over the smoke hole.
  K.block(0,0,eave+rise+.03,2.6,3.2,.14,tint(roof,.85));
  K.block(0,front+.35,0,w+.4,.7,.18,tint(cedar,.7)); // the plank platform before the front
}

/** The big house's roof (T-4576): the wide boards the header names, laid from the ridge down to
 * the eaves, every other one a cover board lying on its neighbours' edges. It was two flat grey
 * slopes, which the photographed surfaces (fair-photo-1893.js) coursed as shingles; as its own
 * piece it is marked boards on every face. The same planes, overhang and colour as before. */
const HOUSE_EAVE=3.1, HOUSE_RISE=1.9;
function plankRoof(K,w,d,v,light) {
  const over=.35, Wd=w/2+over, D=d/2+over, roof=0x7d766a, n=Math.round(2*D/.44), bw=2*D/n;
  for(const s of [-1,1]) for(let j=0;j<n;j++) {
    const y0=-D+j*bw, y1=y0+bw, up=j%2?.04:0, lap=j%2?.05:0, c=tint(roof,.84+.26*hash(v,j,s));
    const P=(y,x,lift)=>K.pos(s*x,y,HOUSE_EAVE+HOUSE_RISE*(1-x/Wd)+lift);
    const q=[P(y0-lap,Wd,up),P(y1+lap,Wd,up),P(y1+lap,0,up),P(y0-lap,0,up)];
    if(s>0) K.quad(q[0],q[1],q[2],q[3],c); else K.quad(q[1],q[0],q[3],q[2],c);
    if(!up||light) continue;
    // a cover board's two edges and its butt at the eave
    for(const y of [y0-lap,y1+lap]) K.quad(P(y,Wd,0),P(y,Wd,up),P(y,0,up),P(y,0,0),tint(c,.6));
    K.quad(P(y0-lap,Wd,0),P(y1+lap,Wd,0),P(y1+lap,Wd,up),P(y0-lap,Wd,up),tint(c,.7));
  }
}

/** A bark house: low walls of large bark sheets on a pole frame, a gabled bark roof. */
function barkHouse(K,w,d,v) {
  const bark=0x8a7559, wall=2.0, rise=1.3;
  for(const [x0,y0,x1,y1] of [[w/2,d/2,-w/2,d/2],[-w/2,-d/2,w/2,-d/2],[-w/2,d/2,-w/2,-d/2],[w/2,-d/2,w/2,d/2]]) {
    for(let k=0;k<3;k++) K.wall(x0,y0,x1,y1,k*wall/3,(k+1)*wall/3,tint(bark,.86+.22*hash(v,k,x0)));
  }
  K.wall(.45,d/2+.02,-.45,d/2+.02,0,1.7,0x2a2018);
  K.gable(0,0,wall,w,d,rise,tint(bark,.9),.25);
  // Gable ends filled with bark.
  K.quad(K.pos(w/2,d/2,wall),K.pos(-w/2,d/2,wall),K.pos(0,d/2,wall+rise),K.pos(0,d/2,wall+rise),tint(bark,1.05));
  K.quad(K.pos(-w/2,-d/2,wall),K.pos(w/2,-d/2,wall),K.pos(0,-d/2,wall+rise),K.pos(0,-d/2,wall+rise),tint(bark,1.05));
  for(const x of [-w/2-.1,w/2+.1]) K.bar([x,d/2+.05,wall*.45],[x,-d/2-.05,wall*.45],.06,0x4a3a2a); // binding poles
}

/** A skin tent of the Labrador summer: the high front on crossed poles, sloping back to the ground. */
function skinTent(K,w,d,h,v) {
  const skin=[0xb7a383,0xa8957a,0xc4b496][v%3], A=K.pos(0,d/2,h), FL=K.pos(-w/2,d/2,0), FR=K.pos(w/2,d/2,0),
    BL=K.pos(-w*.42,-d/2,0), BR=K.pos(w*.42,-d/2,0), BT=K.pos(0,-d/2+.6,h*.38);
  K.quad(FL,BL,BT,A,skin); K.quad(BR,FR,A,BT,tint(skin,.92)); K.quad(BL,BR,BT,BT,tint(skin,.85));
  K.quad(K.pos(w*.3,d/2+.01,0),K.pos(-w*.3,d/2+.01,0),K.pos(0,d/2+.01,h*.82),K.pos(0,d/2+.01,h*.82),0x2c241c);
  for(const s of [-1,1]) K.bar([s*w*.48,d/2+.02,0],[-s*.35,d/2+.05,h+.55],.06,0x5b4733);
  for(const s of [-1,1]) for(const y of [d/2-.3,-d/2+.4]) K.block(s*w*.5,y,0,.45,.45,.22,0x8b8478); // stones on the skirts
}

function domeHut(K,r,v) {
  const rings=[]; for(let k=0;k<=6;k++) { const a=k/6*Math.PI/2; rings.push([Math.sin(a)*r*.82,Math.cos(a)*r+.001,[0x8f8474,0x857a6a,0x998f7f][(v+k)%3]]); }
  lathe(K,0,0,0,rings,16);
  K.quad(K.pos(.42,r*.96,0),K.pos(-.42,r*.96,0),K.pos(-.36,r*.86,1.05),K.pos(.36,r*.86,1.05),0x2a231c);
}

function kayak(K,len) {
  const skin=0x4d4334, n=8;
  for(let i=0;i<n;i++) {
    const a=(i/n-.5)*len,b=((i+1)/n-.5)*len, wa=.28*Math.sin(Math.PI*i/n)+.01, wb=.28*Math.sin(Math.PI*(i+1)/n)+.01;
    for(const s of [1,-1]) {
      K.quad(K.pos(a,s*wa,.12),K.pos(b,s*wb,.12),K.pos(b,0,.3),K.pos(a,0,.3),tint(skin,1.05));
      K.quad(K.pos(a,s*wa,.12),K.pos(b,s*wb,.12),K.pos(b,0,0),K.pos(a,0,0),tint(skin,.85));
    }
  }
  K.block(0,0,.28,.55,.42,.05,0x2a221a);
}

function sled(K) {
  const wood=0x8a7356;
  for(const y of [-.33,.33]) K.block(0,y,0,3.6,.07,.22,wood);
  for(let i=0;i<9;i++) K.block(-1.6+i*.4,0,.22,.12,.85,.04,tint(wood,1.1));
  for(const y of [-.33,.33]) K.bar([-1.75,y,.2],[-2.0,y,.55],.06,wood);
}

/* -------------------------------------------------------------------------- */
/* the build                                                                   */
/* -------------------------------------------------------------------------- */

/** ground(e,n) · confidence · detail ('light' on phones) · opts.level the lagoons' water (m). */
export async function peoplesVillages1893(ground,confidence,detail,{level=0.193}={}) {
  const light=detail==='light', pieces=[], footprints=[], decks=[];
  const record=(id,label,note,source_ids,extra={})=>({id,label,note,source_ids,confidence:'reconstructed',...extra});
  const atlas=signAtlas();
  const signMat=()=>{ const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,side:THREE.DoubleSide,map:atlas,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}); confidence?.patch(m); return m; };
  const add=(geometry,mat,name,rec)=>{
    if(!geometry.attributes.position.count) return null;
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.name='context:fair:villages1893:'+name;
    mesh.castShadow=mesh.receiveShadow=true;
    pieces.push({mesh,record:rec});
    return mesh;
  };
  // A kit frame at (e,n) whose local +y looks along `face` (unit e,n).
  const frameAt=(K,[e,n],face,h)=>K.frame(e,n,h,face[1],-face[0]);
  const box=([e,n],face,w,d,pad=0)=>{
    const fy=face, fx=[face[1],-face[0]], W2=w/2+pad, D2=d/2+pad;
    return [[-W2,-D2],[W2,-D2],[W2,D2],[-W2,D2]].map(([x,y])=>[e+fx[0]*x+fy[0]*y,n+fx[1]*x+fy[1]*y]);
  };
  const lowest=(pts)=>Math.min(...pts.map(([e,n])=>ground(e,n)));

  // --- The Ethnographical grounds: the Kwakwaka'wakw house, its poles and canoe.
  const kwakRecord=record('kwakwakawakw_village_1893','Kwakwaka\u02bcwakw house and poles',
    'A party of Kwakwaka\u02bcwakw from Fort Rupert on Vancouver Island, brought by the Department of Anthropology and led by George Hunt, reached the grounds in April 1893 and lived here on the shore of South Pond through the summer, at work and dancing for the visitors who came to look at them. A plate of the time shows their house of cedar planks, carved poles standing before it and a canoe drawn up on the bank, near where the whaler Progress lay; photographs at the Peabody Museum name some of them: George Hunt, David Hunt, John Whonnock, King Tom and the man called Chicago Jim. The house front was painted and the poles carved with the families\u2019 crests: they are drawn plain here rather than invented. The house\u2019s size, the poles\u2019 heights and where each stood are estimates from the plate.',
    [DREAM,RAND,FLINN,BECK,PEABODY]);
  {
    const K=kit(), S=SITES.house, [w,d]=S.foot, foot=box(S.at,S.face,w,d), h=lowest(foot);
    frameAt(K,S.at,S.face,h);
    bigHouse(K,w,d,3);
    // T-4576: the poles share one painted skin of weathered cedar (poleSkin), a column each.
    const skin=poleSkin(SITES.poles.map(([,,ph,r],i)=>({h:ph,r,v:i+11})),light);
    const poleMat=material(confidence,{roughness:.94,...(skin?{map:skin.map}:{}),...(skin?.bump?{bumpMap:skin.bump,bumpScale:.012}:{})});
    for(const [i,[x,y,ph,r]] of SITES.poles.entries()) {
      const [e,n]=[S.at[0]+S.face[1]*x+S.face[0]*(d/2+y),S.at[1]-S.face[0]*x+S.face[1]*(d/2+y)];
      const P=kit(); frameAt(P,[e,n],S.face,ground(e,n)-.15);
      pole(P,ph,r,i+11,i===1||i===2,i,light);
      add(P.geometry(true),poleMat,'pole:'+i,kwakRecord);
      footprints.push({id:'kwakwakawakw_village_1893:pole:'+i,pts:box([e,n],S.face,r*2.4,r*2.4),top:ground(e,n)+ph});
    }
    add(K.geometry(),material(confidence,{roughness:.93}),'kwakwakawakw-house',kwakRecord);
    { const R=kit(); frameAt(R,S.at,S.face,h); plankRoof(R,w,d,3,light);
      const g=R.geometry();
      // boards on every face, slopes included (fair-photo-1893.js FAMILY.vehicle: its rule for a coach body)
      g.setAttribute('aFairFamily',new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(6),1));
      add(g,material(confidence,{roughness:.95}),'kwakwakawakw-roof',kwakRecord); }
    footprints.push({id:'kwakwakawakw_village_1893:house',pts:foot,top:h+5});
    const C=kit(), c=SITES.dugout;
    C.frame(c.at[0],c.at[1],ground(...c.at)+.02,U[0],U[1]);
    canoe(C,c.len,1.25,.62,0x1f1b18,0x7a4a30,.75,light);
    add(smoothHull(C.geometry()),material(confidence),'dugout',kwakRecord);
  }

  // --- The Penobscot wigwams and canoes, the Iroquois bark house.
  const penobscotRecord=record('penobscot_camp_1893','Penobscot wigwams',
    'Four Penobscot families from Old Town, Maine, under the care of an agent, lived here in wigwams of birch bark near the Anthropological Building, and paddled their birch-bark canoes on South Pond. A plate of the time shows three of the wigwams in a row on open ground with the Intramural railway\u2019s trestle behind them. When they came to the grounds is not known (a newspaper story of 9 July describes them): they are drawn on every day of the fair. Their number follows the plate\u2019s caption; sizes and bark colour are estimates.',
    [DREAM,BECK,RAND,FLINN]);
  const iroquoisRecord=record('iroquois_bark_house_1893','Iroquois bark house',
    'Iroquois from New York, who arrived at the end of June (a newspaper reported them on 29 June), lived in Jackson Park the rest of the summer as part of New York State\u2019s exhibit, in a bark house beside the Penobscot wigwams, and used bark canoes and dugouts on South Pond. It is drawn from 29 June. The plate shows the house at the left of the wigwams; its size, frame and roof are estimates.',
    [DREAM,BECK,RAND]);
  {
    const K=kit();
    for(const [i,{at,r}] of SITES.wigwams.entries()) {
      const h=ground(...at);
      frameAt(K,at,W,h-.05);
      wigwam(K,r,r*2.15,i);
      footprints.push({id:'penobscot_camp_1893:wigwam:'+i,pts:box(at,W,r*1.9,r*1.9),top:h+r*2.2});
    }
    // T-4576: the wigwams wear birch bark (barkSkin); the canoes are their own smooth piece.
    const bark=barkSkin(light), B=kit();
    for(const c of SITES.birchCanoes) {
      B.frame(c.at[0],c.at[1],ground(...c.at)+.02,U[0],U[1]);
      canoe(B,c.len,.85,.34,0xd6c8a9,0xb99b72,.45,light);
    }
    add(K.geometry(true),material(confidence,{roughness:.9,...(bark?{map:bark}:{})}),'penobscot',penobscotRecord);
    add(smoothHull(B.geometry()),material(confidence,{roughness:.9}),'birch-canoes',penobscotRecord);
    // The Iroquois came at the end of June (fair-calendar-1893.js ON_VIEW).
    if(onView('iroquois_bark_house_1893')) {
      const B=kit(), S=SITES.iroquois, [w,d]=S.foot, foot=box(S.at,S.face,w,d), h=lowest(foot);
      frameAt(B,S.at,S.face,h);
      barkHouse(B,w,d,2);
      add(B.geometry(),material(confidence,{roughness:.95}),'iroquois',iroquoisRecord);
      footprints.push({id:'iroquois_bark_house_1893',pts:foot,top:h+3.3});
    }
  }

  // --- The Esquimaux Village: its stockade, gate and ticket booth, the dwellings inside.
  const inuitRecord=record('esquimaux_village_1893','Esquimaux Village',
    'Fifty-nine Inuit from the coast of Labrador were recruited in the summer of 1892 by a concession that meant to show them \u201cin a life-like setting\u201d with their kayaks, sled dogs and hunting gear. They reached Chicago in October 1892 and lived in this stockade through the winter. Weeks before the opening, quarrels over how they were treated led several families to leave and set up a rival village just outside the grounds, and cases went to the Cook County courts. Visitors paid 25 cents to see those who stayed, their dogs, sledges, spears, lamps and kayaks. A plate of the time shows the stockade nearly empty after the split, with visitors watching men crack long whips. Its size, the dwellings inside and their places are estimates; the domed hut follows the plate.',
    [RAND,DREAM,MUN,BECK]);
  {
    const S=SITES.inuit, [Wd,D]=S.foot, [ce,cn]=S.at, K=kit(), T=kit();
    const g=(x,y)=>ground(ce+x,cn+y);
    // The stockade: rough vertical boards on posts, a gate in the east side.
    const sides=[[-Wd/2,-D/2,Wd/2,-D/2],[Wd/2,-D/2,Wd/2,D/2],[Wd/2,D/2,-Wd/2,D/2],[-Wd/2,D/2,-Wd/2,-D/2]];
    for(const [si,[x0,y0,x1,y1]] of sides.entries()) {
      const L=Math.hypot(x1-x0,y1-y0), k=Math.round(L/2.4);
      for(let j=0;j<k;j++) {
        const xa=x0+(x1-x0)*j/k, ya=y0+(y1-y0)*j/k, xb=x0+(x1-x0)*(j+1)/k, yb=y0+(y1-y0)*(j+1)/k;
        if(si===1 && Math.abs((ya+yb)/2)<2.2) continue; // the gate
        const ha=g(xa,ya)-.1, hb=g(xb,yb)-.1, top=2.6;
        const nb=8;
        for(let b=0;b<nb;b++) {
          const t0=b/nb,t1=(b+1)/nb, h0=ha+(hb-ha)*t0;
          K.frame(ce,cn,h0,1,0);
          K.wall(xa+(xb-xa)*t0,ya+(yb-ya)*t0,xa+(xb-xa)*t1,ya+(yb-ya)*t1,0,top+.12*hash(si,j,b),tint(0x8c7a60,.82+.26*hash(j,b,si)));
        }
        K.frame(ce,cn,ha,1,0); K.block(xa,ya,0,.22,.22,top+.25,0x5e4c38);
        footprints.push({id:'esquimaux_village_1893:stockade:'+si+':'+j,pts:[[ce+xa,cn+ya],[ce+xb,cn+yb],[ce+xb+.01,cn+yb+.01],[ce+xa+.01,cn+ya+.01]],top:ha+top});
      }
    }
    // Gate posts and the painted sign over the gate.
    const gh=g(Wd/2,0);
    K.frame(ce,cn,gh-.1,1,0);
    for(const y of [-2.2,2.2]) K.block(Wd/2,y,0,.32,.32,3.4,0x4f3f2e);
    K.block(Wd/2,0,3.2,.25,4.9,.22,0x4f3f2e);
    // The ticket booth stands just inside the gate: the walk passes close outside it.
    K.block(Wd/2-3.2,3.8,0,2.0,1.8,2.3,0xb9a888); K.gable(Wd/2-3.2,3.8,2.3,2.0,1.8,.7,0x5d5850,.2);
    K.wall(Wd/2-4.22,4.3,Wd/2-4.22,3.3,1.0,1.9,0x2e3540);
    footprints.push({id:'esquimaux_village_1893:booth',pts:[[ce+Wd/2-4.2,cn+2.9],[ce+Wd/2-2.2,cn+2.9],[ce+Wd/2-2.2,cn+4.7],[ce+Wd/2-4.2,cn+4.7]],top:gh+3});
    T.frame(ce,cn,gh-.1,1,0);
    // Read from the walk (east, +x): drawn from -y to +y; and from inside, the other way.
    T.wall(Wd/2+.2,-2.3,Wd/2+.2,2.3,3.45,4.6,0xffffff,signUv(0));
    T.wall(Wd/2+.08,2.3,Wd/2+.08,-2.3,3.45,4.6,0xffffff,signUv(0));
    add(T.geometry(true),signMat(),'inuit-sign',inuitRecord);
    // Inside: skin tents round the yard, the domed hut, kayaks on their rack, sledges, a drying rack.
    const tents=[[-15,9,-.2],[-6,12,.05],[5,11.5,.1],[-15,-8,.35],[-4,-12.5,-.1]];
    for(const [i,[x,y,a]] of tents.entries()) {
      const face=[Math.sin(Math.PI+a+Math.atan2(x,y)),Math.cos(Math.PI+a+Math.atan2(x,y))];
      const at=[ce+x,cn+y]; frameAt(K,at,face,ground(...at)-.05);
      skinTent(K,3.2,4.2,2.6,i);
      footprints.push({id:'esquimaux_village_1893:tent:'+i,pts:box(at,face,3.4,4.4),top:ground(...at)+2.8});
    }
    { const at=[ce+12,cn-7]; frameAt(K,at,[-1,0],ground(...at)-.05); domeHut(K,2.7,1);
      footprints.push({id:'esquimaux_village_1893:hut',pts:box(at,[-1,0],5.2,5.2),top:ground(...at)+2.3}); }
    { const at=[ce+14,cn+9]; K.frame(at[0],at[1],ground(...at),1,0);
      for(const x of [-2.4,2.4]) { K.bar([x,-.6,0],[x,0,1.7],.08,0x6b5640); K.bar([x,.6,0],[x,0,1.7],.08,0x6b5640); }
      K.bar([-2.8,0,1.65],[2.8,0,1.65],.08,0x6b5640);
      for(const [k,y] of [-.35,0,.35].entries()) { K.frame(at[0],at[1]+y,ground(...at)+1.72,1,0); kayak(K,5.6-k*.3); }
      footprints.push({id:'esquimaux_village_1893:kayaks',pts:[[at[0]-3,at[1]-.8],[at[0]+3,at[1]-.8],[at[0]+3,at[1]+.8],[at[0]-3,at[1]+.8]],top:ground(...at)+2.1}); }
    for(const [i,[x,y,a]] of [[-1,-3,.4],[4,-5,-.2]].entries()) { const at=[ce+x,cn+y]; K.frame(at[0],at[1],ground(...at),Math.cos(a),Math.sin(a)); sled(K); }
    { const at=[ce-4,cn+3]; K.frame(at[0],at[1],ground(...at),1,0);
      for(const x of [-1.6,1.6]) K.block(x,0,0,.12,.12,1.9,0x6b5640);
      K.bar([-1.7,0,1.85],[1.7,0,1.85],.07,0x6b5640);
      for(let i=0;i<5;i++) K.quad(K.pos(-1.4+i*.65,0,1.85),K.pos(-1.0+i*.65,0,1.85),K.pos(-1.0+i*.65,.02,1.1),K.pos(-1.4+i*.65,.02,1.1),[0x6d5a45,0x8a7a62][i%2]); }
    add(K.geometry(),material(confidence,{roughness:.92}),'esquimaux-village',inuitRecord);
  }

  // --- The whaling bark Progress, alongside the east bank of South Pond.
  const progressRecord=record('progress_whaling_bark_1893','Whaling bark Progress',
    'The old whaling bark Progress, built in 1842 at Westerly as the Charles Phelps and 107 ft 6 in long, was bought for the fair, towed from the coast through the Great Lakes and moored along the east side of South Pond close to the Ethnographical exhibit, exhibited by New Bedford. Re-rigged, sparred and painted, she showed in her saloon what the whaling trade took and used: polar bear and seal skins, blubber, whalebone, harpoons, boats; and mementos of 1871, when thirty-three whalers were abandoned in the Arctic ice and the Progress was among those that rescued their crews. Twenty-five cents to go aboard. She is drawn from the lakes\u2019 bark of the 1871 fleet scaled to her length, sails furled, her black hull, her paint and her fittings estimates.',
    [RAND,WESTERLY,WHALE_BLOG]);
  {
    const P=SITES.progress, s=P.scale, [he,hn]=P.heading, st=[hn,-he];
    const tmpl=buildFleetTemplate('bark:furled',{coarse:light});
    // A whaler's black topsides. The template leaves its hull planking (kind 0) and hull-coloured
    // work (kind 5, role 0) white for the fleet's per-hull colour, so they take the paint here;
    // the shader keeps the bottom and boot-top.
    const kind=tmpl.geometry.getAttribute('aKind'), col=tmpl.geometry.getAttribute('color');
    const plan=fleetDeckPlan('bark');
    for(let i=0;i<kind.count;i++) {
      const k=kind.getX(i), base=Math.floor(k+.5), role=Math.round((k-base)/.08);
      if(base===0 || (base===5 && role===0)) col.setXYZ(i,.05,.047,.044);
    }
    col.needsUpdate=true;
    const mat=vesselMaterial({seed:1842,confidence,weathered:true});
    const mesh=add(tmpl.geometry,mat,'progress',progressRecord);
    const m=new THREE.Matrix4().makeBasis(new THREE.Vector3(he,0,-hn),new THREE.Vector3(0,1,0),new THREE.Vector3(st[0],0,-st[1]));
    m.scale(new THREE.Vector3(s,s,s)).setPosition(P.at[0],level,-P.at[1]);
    if(mesh) { mesh.matrixAutoUpdate=false; mesh.matrix.copy(m); mesh.matrixWorldNeedsUpdate=true; }
    if(tmpl.lines) {
      const lines=new THREE.LineSegments(tmpl.lines,ropeMaterial());
      lines.material.opacity=.85;
      lines.name='context:fair:villages1893:progress-rigging';
      lines.matrixAutoUpdate=false; lines.matrix.copy(m);
      pieces.push({mesh:lines,record:progressRecord,triangles:0});
    }
    const toWorld=(x,z)=>[P.at[0]+(he*x+st[0]*z)*s,P.at[1]+(hn*x+st[1]*z)*s];
    // Her deck, to walk on: the template's own deck plan, scaled.
    const ring=[];
    for(let i=0;i<=16;i++) { const x=(.5-i/16)*(plan.L-.8); ring.push(toWorld(x,plan.half(x)-.2)); }
    for(let i=16;i>=0;i--) { const x=(.5-i/16)*(plan.L-.8); ring.push(toWorld(x,-(plan.half(x)-.2))); }
    const inv=(e,n)=>{ const de=(e-P.at[0])/s, dn=(n-P.at[1])/s; return [de*he+dn*hn, de*st[0]+dn*st[1]]; };
    decks.push({id:'progress_whaling_bark_1893:deck',y:level+plan.deckAt(0)*s,pts:ring,
      heightAt:(e,n)=>{ const [x,z]=inv(e,n), f=plan.floor(x,z); return f==null?null:level+f*s; }});
    // The gangway from the bank to her rail at the waist, and the sign at its foot.
    const gx=plan.gang, railZ=plan.half(gx);
    // It runs out square from her side until it is 2.5 m onto the bank.
    let reach=2;
    while(reach<16 && ground(...toWorld(gx,railZ+reach/s))<level+.25) reach+=.25;
    const top=toWorld(gx,railZ-.3), foot=toWorld(gx,railZ+(reach+2.5)/s);
    const yTop=level+plan.deckAt(gx)*s, yFoot=ground(...foot);
    const G=kit(), gw=1.2;
    const gl=Math.hypot(foot[0]-top[0],foot[1]-top[1]), gu=[(foot[0]-top[0])/gl,(foot[1]-top[1])/gl];
    G.frame(top[0],top[1],yTop,gu[0],gu[1]);
    const rise=yFoot-yTop;
    G.quad(G.pos(0,-gw/2,0),G.pos(gl,-gw/2,rise),G.pos(gl,gw/2,rise),G.pos(0,gw/2,0),0x8a7458);
    for(const y of [-gw/2,gw/2]) { for(const x of [0,gl/2,gl]) G.bar([x,y,rise*x/gl],[x,y,rise*x/gl+1.0],.06,0x5a4632);
      G.bar([0,y,1.0],[gl,y,rise+1.0],.05,0x5a4632); }
    add(G.geometry(),material(confidence),'progress-gangway',progressRecord);
    const gp=[[0,-gw/2],[gl,-gw/2],[gl,gw/2],[0,gw/2]].map(([x,y])=>[top[0]+gu[0]*x-gu[1]*y,top[1]+gu[1]*x+gu[0]*y]);
    decks.push({id:'progress_whaling_bark_1893:gangway',kind:'step',y:yTop,pts:gp,
      heightAt:(e,n)=>{ const t=((e-top[0])*gu[0]+(n-top[1])*gu[1])/gl; return t<-.02||t>1.02?null:yTop+rise*Math.max(0,Math.min(1,t)); }});
    const SG=kit(), sAt=[foot[0]+gu[0]*1.2-gu[1]*1.4,foot[1]+gu[1]*1.2+gu[0]*1.4];
    SG.frame(sAt[0],sAt[1],ground(...sAt),gu[1],-gu[0]);
    SG.wall(1.1,0,-1.1,0,1.0,1.55,0xffffff,signUv(1)); SG.wall(-1.1,-.02,1.1,-.02,1.0,1.55,0xffffff,signUv(1));
    add(SG.geometry(true),signMat(),'progress-sign',progressRecord);
    const SP=kit(); SP.frame(sAt[0],sAt[1],ground(...sAt),gu[1],-gu[0]);
    for(const x of [-1.0,1.0]) SP.block(x,-.05,0,.1,.1,1.6,0x4a3a2a);
    add(SP.geometry(),material(confidence),'progress-sign-posts',progressRecord);
  }

  return {pieces,footprints,decks};
}
