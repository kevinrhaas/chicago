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
function lathe(K,x,y,z0,rings,sides=8,phase=0) {
  const at=(z,r,i)=>{ const a=phase+i/sides*Math.PI*2; return K.pos(x+Math.cos(a)*r,y+Math.sin(a)*r,z0+z); };
  for(let k=0;k+1<rings.length;k++) {
    const [za,ra,ta]=rings[k],[zb,rb]=rings[k+1];
    for(let i=0;i<sides;i++) K.quad(at(za,ra,i),at(za,ra,i+1),at(zb,rb,i+1),at(zb,rb,i),tint(ta,.92+.12*hash(k,i,x)));
  }
}

/** A Penobscot wigwam: a cone of birch-bark sheets on poles that stand out above it. */
function wigwam(K,r,h,v) {
  const sides=14, bark=[0xb3a48a,0xa39377,0xbfb197], band=0x4a3d30;
  const rings=[];
  for(let k=0;k<=6;k++) { const z=h*k/6, rr=r*(1-k/6*.94); rings.push([z,rr,k%2?bark[(v+k)%3]:bark[(v+k+1)%3]]); }
  lathe(K,0,0,0,rings,sides,hash(v)*.4);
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

/** A canoe: a hull from stem to stern, sheer swept up at the ends. */
function canoe(K,len,beam,depth,hullTint,insideTint,ends=.5) {
  const n=10, sec=[];
  for(let i=0;i<=n;i++) {
    const t=i/n, x=(t-.5)*len, w=beam/2*Math.pow(Math.sin(Math.PI*t),.7), lift=ends*Math.pow(Math.abs(2*t-1),3);
    sec.push({x,w,top:depth+lift,bot:.04+lift*.6});
  }
  for(let i=0;i<n;i++) {
    const a=sec[i],b=sec[i+1];
    for(const s of [1,-1]) {
      K.quad(K.pos(a.x,s*a.w,a.top),K.pos(b.x,s*b.w,b.top),K.pos(b.x,s*b.w*.55,b.bot),K.pos(a.x,s*a.w*.55,a.bot),hullTint);
      K.quad(K.pos(a.x,s*a.w*.94,a.top-.02),K.pos(b.x,s*b.w*.94,b.top-.02),K.pos(b.x,0,b.bot+.06),K.pos(a.x,0,a.bot+.06),insideTint);
    }
    K.quad(K.pos(a.x,a.w*.55,a.bot),K.pos(b.x,b.w*.55,b.bot),K.pos(b.x,-b.w*.55,b.bot),K.pos(a.x,-a.w*.55,a.bot),tint(hullTint,.8));
  }
}

/** A carved pole: stacked figures as swellings of the trunk in weathered cedar and paint; the
 * carving itself is not drawn (see the card). Two poles carry spread wings at the top. */
const POLE_PAINT=[0x1d1916,0x8b2c20,0x2f5f5b,0xd8cfbc];
function pole(K,h,r,v,wings) {
  const cedar=0x8a6f55, rings=[[0,r*1.05,cedar]];
  let z=0, k=0;
  while(z<h-.3) {
    const seg=Math.min(h-z,1.3+hash(v,k)*1.1), bulge=r*(1.08+.28*hash(k,v,3)), waist=r*(.86+.08*hash(v,k,5));
    const paint=hash(v,k,7)<.55?cedar:POLE_PAINT[Math.floor(hash(k,v,9)*POLE_PAINT.length)];
    rings.push([z+seg*.25,bulge,paint],[z+seg*.7,bulge*.97,cedar],[z+seg,waist,cedar]);
    z+=seg; k++;
  }
  rings.push([h,r*.7,cedar],[h+.12,r*.3,cedar]);
  lathe(K,0,0,0,rings,8,hash(v)*.5);
  if(wings) { const span=r*6.5, zz=h-.9;
    // Each wing: weathered cedar tapering from the body to a raised tip, a painted bar along it
    // and a dark tip; drawn from both sides.
    for(const s of [-1,1]) for(const y of [.05,-.05]) {
      const q=(a,b,c,d,t)=>y>0?K.quad(a,b,c,d,t):K.quad(d,c,b,a,t);
      q(K.pos(0,y,zz-.2),K.pos(s*span*.82,y,zz+.25),K.pos(s*span*.82,y,zz+.6),K.pos(0,y,zz+.85),cedar);
      q(K.pos(s*span*.82,y,zz+.25),K.pos(s*span,y,zz+.5),K.pos(s*span,y,zz+.66),K.pos(s*span*.82,y,zz+.6),POLE_PAINT[0]);
      q(K.pos(s*span*.12,y*1.4,zz+.1),K.pos(s*span*.72,y*1.4,zz+.36),K.pos(s*span*.72,y*1.4,zz+.48),K.pos(s*span*.12,y*1.4,zz+.42),POLE_PAINT[1]);
    }
  }
}

/** Vertical planks across a wall from (x0,y0) to (x1,y1), up to a height given along it. */
function planks(K,x0,y0,x1,y1,z0,top,w,base,v,skip) {
  const L=Math.hypot(x1-x0,y1-y0), n=Math.max(1,Math.round(L/w));
  for(let i=0;i<n;i++) {
    const t0=i/n,t1=(i+1)/n, xa=x0+(x1-x0)*t0,ya=y0+(y1-y0)*t0,xb=x0+(x1-x0)*t1,yb=y0+(y1-y0)*t1;
    if(skip?.((t0+t1)/2)) continue;
    K.wall(xa,ya,xb,yb,z0,Math.min(top((t0+t1)/2)),tint(base,.84+.24*hash(v,i)));
  }
}

/** The Kwakwaka'wakw house: a big cedar-plank house under a low gabled roof of wide boards, its
 * gable end the front, an oval doorway at the middle and the smoke-hole boards on the ridge. */
function bigHouse(K,w,d,v) {
  const eave=3.1, rise=1.9, cedar=0xa39582, roof=0x7d766a, dark=0x1c1712;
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
  K.gable(0,0,eave,w,d,rise,roof,.35);
  // The movable roof boards over the smoke hole.
  K.block(0,0,eave+rise-.02,2.6,3.2,.14,tint(roof,.85));
  K.block(0,front+.35,0,w+.4,.7,.18,tint(cedar,.7)); // the plank platform before the front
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
    for(const [i,[x,y,ph,r]] of SITES.poles.entries()) {
      const [e,n]=[S.at[0]+S.face[1]*x+S.face[0]*(d/2+y),S.at[1]-S.face[0]*x+S.face[1]*(d/2+y)];
      const P=kit(); frameAt(P,[e,n],S.face,ground(e,n)-.15);
      pole(P,ph,r,i+11,i===1||i===2);
      add(P.geometry(),material(confidence,{roughness:.92}),'pole:'+i,kwakRecord);
      footprints.push({id:'kwakwakawakw_village_1893:pole:'+i,pts:box([e,n],S.face,r*2.4,r*2.4),top:ground(e,n)+ph});
    }
    add(K.geometry(),material(confidence,{roughness:.93}),'kwakwakawakw-house',kwakRecord);
    footprints.push({id:'kwakwakawakw_village_1893:house',pts:foot,top:h+5});
    const C=kit(), c=SITES.dugout;
    C.frame(c.at[0],c.at[1],ground(...c.at)+.02,U[0],U[1]);
    canoe(C,c.len,1.25,.62,0x1f1b18,0x7a4a30,.75);
    add(C.geometry(),material(confidence),'dugout',kwakRecord);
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
    for(const [i,c] of SITES.birchCanoes.entries()) {
      K.frame(c.at[0],c.at[1],ground(...c.at)+.02,U[0],U[1]);
      canoe(K,c.len,.85,.34,0xd6c8a9,0xb99b72,.45);
    }
    add(K.geometry(),material(confidence,{roughness:.9}),'penobscot',penobscotRecord);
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
