/** Whiting–Nash parking tower. The 1933 guide, pp. 51 and 221,
 * puts the display east of the trains. See NASH.md for the fit. */
import * as T from 'three';
import { smoothRuns } from './smooth-normals.js';
import { parkedCar } from './approaches-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { applyFairFinish } from './fair-materials-1933.js';

export function addNash1933(result,ground,confidence,detail,flags) {
  const site={id:'whiting_nash_1933',label:'Whiting–Nash parking tower',
    confidence:'reconstructed',source_ids:['century_of_progress_1933_official_guide'],
    note:'The Whiting Corporation displayed sixteen Nash cars on a moving parking elevator. A glass showroom at the base let visitors watch each car arrive. The 1933 guide gives the tower a height of 80 feet. The position beside the exhibition trains is estimated from its diagram. The cars here are stationary. Their shapes, the showroom details and the lighting colors are reconstructions.'};
  const e=2600.359,n=-5901.308,base=ground(e,n),light=detail==='light';
  const xy=(x,y)=>[e+.9592877*x-.28243073*y,n+.28243073*x+.9592877*y];
  const pos=(x,y,h)=>{const [a,b]=xy(x,y);return [a,base+h,-b]};
  const sides=[-1,1],silver=0xbfc8c5,steel=0x445564,cream=0xefe8c8,red=0xaf4034;
  const opaque=[],panes=[],rgb=[],color=new T.Color();
  function push(p,c) {
    if(c==null){panes.push(...p);return}
    opaque.push(...p);color.set(c).toArray(rgb,rgb.length);
  }
  function quad(a,b,c,d,tint){for(const p of [a,b,c,a,c,d])push(p,tint)}
  function block(x,y,z,w,d,h,tint,k=1) {
    const ring=(a,b)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>pos(x+w*u*a/2,y+d*v*a/2,b));
    const l=ring(1,z),r=ring(k,z+h);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(l[i],l[j],r[j],r[i],tint);
    }
    quad(...r,tint);
    if(z>.01)quad(...l.reverse(),tint);
  }

  // Cross-shaped showroom, low metal canopy, glazed perimeter. Dark
  // rails hold the panes away from the solid stone skirt and the soffit.
  const plan=[[-5,-4],[-3,-4],[-3,-6.5],[4,-6.5],[4,-3],[8,-3],
    [8,3],[4,3],[4,6.5],[-3,6.5],[-3,4],[-5,4]];
  const footprint=plan.map(p=>xy(...p));
  result.footprints.push({id:site.id,pts:footprint,top:base+24.384});
  for(const [i,[x,y]] of plan.entries()) {
    const [u,v]=plan[(i+1)%plan.length];
    const a=z=>pos(x,y,z),b=z=>pos(u,v,z);
    quad(a(0),b(0),b(.32),a(.32),steel);
    quad(a(.32),b(.32),b(3.7),a(3.7),null);
    quad(a(3.7),b(3.7),b(3.88),a(3.88),red);
    quad(a(3.88),b(3.88),b(4),a(4),silver);
    const count=Math.ceil(Math.hypot(u-x,v-y)/1.88);
    for(let j=0;j<count;j++)
      block(x+(u-x)*j/count,y+(v-y)*j/count,.27,.106,.106,3.45,silver);
    if(!light)quad(a(2.81),b(2.81),b(2.89),a(2.89),silver);
  }
  for(const [z,tint] of [[.29,0xb8ad98],[3.7,cream],[4,steel]]) {
    for(const f of T.ShapeUtils.triangulateShape(plan.map(p=>new T.Vector2(...p)),[]))
      for(const i of f)push(pos(...plan[i],z),tint);
  }
  // Two glazed entry leaves on the drive side, with a transom,
  // kick plates and polished pulls. The interior stays closed.
  block(8,0,2.52,.14,3.12,.09,silver);
  for(const s of sides) {
    block(8,s*.75,.32,.13,1.39,.25,steel);
    block(8.07,s*.15,1.08,.065,.056,.6,silver);
    for(const z of [1.08,1.63])block(8.02,s*.15,z,.13,.062,.055,steel);
    block(7.96,s*1.31,3.93,.064,.064,2.54,silver);
    flags?.fly(xy(7.96,s*1.31),base+6.39,1.55,.58,s>0?0xae403a:0x466c94);
  }

  // Two files of eight carriers. Keep the steel floor edges projecting
  // outside the glazed enclosure, with light from inside each pocket.
  const pitch=2.64;
  const enamel=[0x345a75,0x823c36,0xab813a,0x22434d,0x3a6261,0x8f443d,0x485479,0x522d34];
  for(let i=0;i<8;i++) {
    const z=i===0 ? .425 : 4.16+(i-1)*pitch;
    block(0,0,z-.12,5.85,6.26,.12,steel);
    block(0,0,z,.13,5.73,i?pitch-.12:3.36,i%2?0xf9e1a9:0xa3cdd0);
    for(const s of sides) {
      const x=s*1.35;
      const lift=(x,y,h,...etc)=>block(x,y,z-.045+h,...etc);
      parkedCar({block:lift,solid:()=>{},quad,tri:(a,b,c,tint)=>{for(const p of [a,b,c])push(p,tint)},pos:(a,b,h)=>pos(a,b,z-.045+h),light},x,0,s,
        enamel[(i+(s>0?0:3))%8]);
      if(!light){
        // Slim grille, hood spine, sill and division of the side lights.
        lift(x,s*1.36,1.23,.046,1.42,.034,silver);
        lift(x,s*2.217,.56,.64,.045,.56,steel);
        for(const j of [-1,0,1])lift(x+.21*j,s*2.246,.55,.043,.021,.6,silver);
      }
      for(const k of sides) {
        lift(x+.76*k,-s*.52,1.18,.06,2.46,.052,silver);
        lift(x+.742*k,-s*1.11,1.19,.061,.07,.57,steel);
        if(light)continue;
        lift(x+k*.51,s*2.095,.79,.21,.16,.18,cream);
        lift(x+k*.83,0,.385,.22,1.86,.086,steel);
      }
    }
    if(!i)continue;
    for(const s of sides) {
      const sheet=(a,b,c,d)=>quad(pos(a,b,z),pos(c,d,z),pos(c,d,z+pitch-.2),pos(a,b,z+pitch-.2),null);
      sheet(s*2.58,-2.89,s*2.58,2.89);
      sheet(-2.58,s*2.89,2.58,s*2.89);
      block(s*2.82,0,z+pitch-.22,.17,6.24,.14,silver);
      block(0,s*3.04,z+pitch-.22,5.54,.15,.14,silver);
    }
  }
  for(const s of sides) {
    for(const t of sides)block(s*2.58,t*2.89,4,.18,.18,18.61,silver);
    block(0,s*2.89,4,.092,.092,18.61,silver);
    if(!light)for(const t of sides)block(s*2.58,t*1.32,4,.052,.052,18.61,silver);
  }
  block(0,0,22.53,5.93,6.38,.45,steel);
  block(0,0,22.98,6.08,6.51,.094,silver);
  const word=signWriter(base,{light,vertex:([a,b],y,tint)=>push([a,y,-b],tint)});
  for(const s of sides) {
    for(const [x,y] of [[s*2.43,0],[0,s*2.7]]) {
      const face={xy:(u,d)=>xy(x+s*(x?d:-u),y+s*(y?d:u))};
      block(x,y,23.074,x ? .1 : 4.55,y ? .1 : 4.55,.1,steel);
      word(face,'NASH',-2.2,23.154,1.18,red,{width:4.4,gap:.18,radius:.05,depth:.1});
    }
  }
  for(const glass of [false,true]) {
    const g=new T.BufferGeometry(),p=glass?panes:opaque;
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('_confidence',new T.Float32BufferAttribute(new Float32Array(p.length/3).fill(.55),1));
    g.computeVertexNormals();
    if(!glass) smoothRuns(g,[[0,p.length/3,32]]); // T-4447: the cars shade round
    const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:!glass});
    if(glass) {
      m.color.set(0x8bb7cb);m.roughness=.19;m.transparent=true;
      m.opacity=.16;m.depthWrite=false;m.forceSinglePass=true;
    } else {
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      applyFairFinish(g,m,site.id);
    }
    confidence?.patch(m);
    const piece=new T.Mesh(g,m);
    piece.name=site.id+(glass?':glass':'');
    piece.castShadow=!glass&&!light;piece.receiveShadow=true;
    result.pieces.push({piece,pick:()=>site});
  }
  result.buildings++;
  return site;
}
