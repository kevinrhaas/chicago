// T-4600. The Moroccan Village on its April 1933 plot. The Official Guide
// (pp. 95-96, 133 and 217) gives an arcade of shops within plain white walls, a
// government exhibit and a restaurant; the Koss panorama of 1933 shows long
// white walls and one battlemented block above the roofs. The court's plan,
// sizes and goods are reconstructed (L-1933-moroccan-village-4600). No picture
// on file shows a minaret, so none is drawn. The part names follow
// data/traces/fairgrounds/1933/midway-villages.json in order.
import { signWriter } from './exhibition-signs-1933.js';
import { villageKit } from './village-kit-1933.js';
import { lampRow } from './night-lamps-1933.js';

const names=['back_range','north_block','gate_jamb_n','gate_jamb_s','gate_arch','battlement_block','souk_north',
  'restaurant','wall_north','wall_south_west','wall_south','wall_east'];
export const moroccanParts=names;

const white='#f1ebdd', shade='#d8cfbc', cedar='#6d4a31', iron='#2c2a29', dark='#2e2a2b', sand='#c8b28a';
// T-4638. The brown inside an open shop or behind a lattice, which is a lamplit room after dark.
const room='#5a3214';
// Paint on the gate, the doors and the kiosks, after the printed card "Looking
// Through Morocco" (newberry_villages_1933): blue gate, red scallops, green doors.
const paint={gate:'#4a7196',trim:'#a83d2f',door:'#3f5b46',shutter:'#39506b',kiosk:'#39506b'};
const cloth=['#9c3b2e','#c08a35','#38566f','#6f7f4a','#7a2f3b','#d9c9a0'], brass='#b7924e';

export function drawMoroccan(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light}=k, word=signWriter(datum,api), lit=lampRow(record.id);
  if (record.parts.length!==names.length) throw new Error('The Moroccan Village trace and its drawing disagree');
  const at=Object.fromEntries(names.map((n,i)=>[n,record.parts[i]]));
  const o=k.inside(at.back_range.pts), S=(s,t)=>o.at(s+2,t-53.3);
  const R=(s0,s1,t0,t1)=>[S(s0,t0),S(s1,t0),S(s1,t1),S(s0,t1)];
  api.slab(k.ccw(record.floor),datum+.1,sand);
  // T-4636: the sand is a floor of its own, so nobody stands ankle-deep in it.
  api.decks?.push({id:record.id+':floor',kind:'court',y:datum+.1,pts:record.floor.map(p=>[...p])});

  // Stepped battlements along a parapet, both faces and the caps.
  function battlement(pts,y,h=.72,tint=white) {
    for (const side of ['W','S','E','N']) {
      const f=k.face(pts,side), n=Math.max(2,Math.round(f.w/1.25)), step=f.w/n, d=-.3;
      for (let i=0;i<n;i++) {
        const x=(i+.5)*step;
        for (const [r,lo,hi] of light ? [[.34,0,h]] : [[.4,0,h*.5],[.2,h*.5,h]]) {
          const a=x-r, b=x+r;
          f.panel(a,b,y+lo,y+hi,tint,0);
          k.quad(k.at3(f,b,y+lo,d),k.at3(f,a,y+lo,d),k.at3(f,a,y+hi,d),k.at3(f,b,y+hi,d),tint);
          k.quad(k.at3(f,a,y+lo,d),k.at3(f,a,y+lo),k.at3(f,a,y+hi),k.at3(f,a,y+hi,d),tint);
          k.quad(k.at3(f,b,y+lo),k.at3(f,b,y+lo,d),k.at3(f,b,y+hi,d),k.at3(f,b,y+hi),tint);
          k.quad(k.at3(f,a,y+hi),k.at3(f,b,y+hi),k.at3(f,b,y+hi,d),k.at3(f,a,y+hi,d),tint);
        }
      }
    }
  }
  // A flat roof behind a parapet with a rounded coping.
  function block(name,{crown=false,drop=.7}={}) {
    const {pts,height_m:h,wall,roof}=at[name], g=k.inside(pts), top=crown ? h-.72 : h;
    k.walls(pts,top,wall);
    const q=g.rect(.3,g.L-.3,.3,g.D-.3);
    q.forEach((a,i)=>{ const b=q[(i+1)%4], c=pts[i], d=pts[(i+1)%4];
      k.quad([...b,top-drop],[...a,top-drop],[...a,top],[...b,top],wall);
      k.quad([...c,top],[...d,top],[...b,top],[...a,top],wall); });
    k.cap(q,top-drop,roof);
    if (crown) battlement(pts,top);
    else for (const side of ['W','S','E','N']) { const f=k.face(pts,side); if (!light) f.ledge(-.06,f.w+.06,h-.16,h,wall,.08); }
    return top;
  }
  // Rows of roof-beam ends standing out of the plaster.
  function beams(f,y,x0=.6,x1=f.w-.6) {
    if (light) return;
    for (let x=x0;x<=x1;x+=1.1) f.ledge(x-.07,x+.07,y,y+.14,cedar,.34);
  }
  // Two boarded leaves with strap hinges.
  function leaves(f,x,w,h,tint) {
    f.ledge(x-w/2,x+w/2,.06,h,tint,.07);
    f.panel(x-.025,x+.025,.08,h-.03,dark,.085);
    if (light) return;
    for (const y of [h*.22,h*.75]) for (const s of [-1,1]) {
      const a=x+s*w*.48, b=x+s*w*.08; f.panel(Math.min(a,b),Math.max(a,b),y-.035,y+.035,iron,.09);
    }
    for (const s of [-.25,.25]) f.panel(x+s*w-.012,x+s*w+.012,.1,h-.05,dark,.08);
  }
  // A horseshoe doorway in a square painted panel (alfiz).
  function shoe(f,x,w,h,tint,panel) {
    const R=w/2*1.12;
    f.panel(x-R-.34,x+R+.34,h*.5,h+.34,panel,.03);
    k.lancet(f,x,.05,w,h-R*1.45,'shoe',tint,paint.trim,{band:.1,out:.05,base:true});
    if (!light) { f.panel(x-.02,x+.02,.06,h-.12,dark,.06);
      for (const y of [h*.2,h*.55]) for (const s of [-.24,.24]) f.panel(x+s*w-w*.2,x+s*w+w*.2,y-.03,y+.03,iron,.062); }
  }
  function grille(f,x,y,w,h,tint=paint.shutter) {
    f.panel(x-w/2,x+w/2,y,y+h,room,.02);
    f.ledge(x-w/2-.1,x+w/2+.1,y-.12,y,white,.12);
    const n=light ? 3 : Math.round(w/.17), m=light ? 2 : Math.round(h/.17);
    for (let i=0;i<=n;i++) f.panel(x-w/2+i*w/n-.018,x-w/2+i*w/n+.018,y,y+h,tint,.05);
    for (let i=0;i<=m;i++) f.panel(x-w/2,x+w/2,y+i*h/m-.018,y+i*h/m+.018,tint,.055);
  }
  function awning(f,x0,x1,y,out,tint) {
    const n=light ? 3 : Math.max(4,Math.round((x1-x0)/.42));
    for (let i=0;i<n;i++) {
      const a=x0+(x1-x0)*i/n, b=x0+(x1-x0)*(i+1)/n, t=i%2 ? '#eadfc4' : tint;
      k.two(k.at3(f,a,y-.62,out),k.at3(f,b,y-.62,out),k.at3(f,b,y,.02),k.at3(f,a,y,.02),t);
      k.two(k.at3(f,a,y-.84,out),k.at3(f,b,y-.84,out),k.at3(f,b,y-.62,out),k.at3(f,a,y-.62,out),t);
    }
    for (const x of [x0+.06,x1-.06]) k.post(f.xy(x,out-.04),.035,k.low,y-.6,cedar,5);
  }
  function carpet(f,x,y,w,h,i,d=.06) {
    const a=cloth[i%6], b=cloth[(i+2)%6], c=cloth[(i+5)%6];
    f.panel(x-w/2,x+w/2,y,y+h,a,d); f.panel(x-w/2+.11,x+w/2-.11,y+.14,y+h-.14,b,d+.012);
    f.panel(x-w/2+.2,x+w/2-.2,y+.26,y+h-.26,a,d+.02);
    if (light) return;
    for (let j=0;j<3;j++) { const m=y+h*(.27+.23*j), r=w*.16;
      k.quad(k.at3(f,x-r,m,d+.03),k.at3(f,x,m-r,d+.03),k.at3(f,x+r,m,d+.03),k.at3(f,x,m+r,d+.03),c); }
    for (let j=0;j<Math.round(w/.09);j++) f.panel(x-w/2+.02+j*.09,x-w/2+.05+j*.09,y-.1,y,'#d9c9a0',d);
  }
  const lantern=(c,y)=>{ lit(...c,{y:datum+y+.19,halo:.8,s:.8});
    k.post(c,.012,y+.42,y+.95,iron,4);
    k.turned(c,light ? 6 : 8,[[.05,y-.05,brass],[.17,y+.08,'#faedcf'],[.17,y+.3,'#faedcf'],[.2,y+.32,brass],[.02,y+.46,brass]]); };
  const jar=(c,s,tint)=>k.turned(c,light ? 8 : 14,[[.09*s,k.low,tint],[.24*s,.26*s,tint],[.25*s,.4*s,tint],[.1*s,.62*s,tint],[.13*s,.72*s,tint],[0,.7*s,dark]]);
  const tray=(f,x,y,r)=>{ const n=light ? 10 : 18; for (let i=0;i<n;i++) { const a=2*Math.PI*i/n, b=2*Math.PI*(i+1)/n;
    k.tri(k.at3(f,x,y,.07),k.at3(f,x+r*Math.cos(a),y+r*Math.sin(a),.04),k.at3(f,x+r*Math.cos(b),y+r*Math.sin(b),.04),brass); } };

  // The long back range: plain plaster, one horseshoe doorway and two pairs of shutters.
  block('back_range');
  {
    const f=k.face(at.back_range.pts,'E'), b=k.face(at.back_range.pts,'W');
    // On this face x runs from the south end (s = 30) to the north.
    shoe(f,20,2.5,3,paint.door,paint.gate); leaves(f,14.5,2.1,2.3,paint.shutter); leaves(f,8,3,2.3,paint.shutter);
    beams(f,3.5); beams(b,3.5);
    for (const x of [5,12,19,26]) grille(b,x,1.7,1,1.2);
    for (const [x,i] of [[3.6,0],[4.9,3],[23.2,4],[24.6,1],[26,2]]) carpet(f,x,.75,1.05,2.1,i);
    for (const x of [18.1,21.9]) lantern(f.xy(x,.45),2.7);
    k.post(f.xy(3,.1),.03,2.88,2.94,iron,4);
  }
  // The tall north block, with a line of lean-to shops on its court side.
  {
    block('north_block');
    const f=k.face(at.north_block.pts,'S'), pts=at.north_block.pts;
    for (const side of ['W','E','N']) {
      const g=k.face(pts,side);
      for (let x=2;x<g.w-1;x+=3.4) { grille(g,x,4.3,.9,1.3); if (side!=='W') k.lancet(g,x,.9,1.15,1.9,'shoe',room,white,{band:.16}); }
      beams(g,6);
    }
    beams(f,6); for (const x of [2,5.2,8.4,11.6]) grille(f,x,4.5,.85,1.15);
    // Boarded kiosks with latticed fronts and sloping tops.
    for (const [x0,x1,i] of [[.6,4.4,0],[5.2,9,1],[9.8,14,2]]) {
      f.ledge(x0,x1,k.low,2.7,paint.kiosk,1.7);
      const D=(x,y,d)=>k.at3(f,x,y,d);
      k.quad(D(x0-.15,2.68,2),D(x1+.15,2.68,2),D(x1+.15,3.35,0),D(x0-.15,3.35,0),paint.kiosk);
      const g=k.frame(f.xy(x0,1.7),f.xy(x1,1.7));
      g.panel(.25,g.w-.25,1,2.3,room,.02); g.ledge(.15,g.w-.15,.86,1,cedar,.4);
      for (let j=0;j<4;j++) { const x=.6+j*(g.w-1.2)/3; if (j%2) tray(g,x,1.75,.2); else g.panel(x-.24,x+.24,1.25,2.15,cloth[(i+j)%6],.05); }
      if (!light) for (let j=0;j<7;j++) jar(g.xy(.4+j*(g.w-.8)/6,.2),.34,[clay,brass,'#5f7f86'][j%3],1);
      lantern(g.xy(g.w/2,.55),2.1);
    }
  }
  // The gate on the drive, one wide horseshoe through a square block.
  {
    const a=at.gate_arch, h=a.height_m, whole=R(14,24,83.5,88.5), g=k.inside(whole);
    for (const n of ['gate_jamb_n','gate_jamb_s']) k.walls(at[n].pts,h-.72,at[n].wall);
    k.passage(a.pts,['E','W'],2.75,h-.72,'shoe',paint.gate,paint.trim,{band:.17,soffit:white});
    k.cap(whole,h-.72,a.roof); battlement(whole,h-.72);
    for (const side of ['E','W']) {
      const f=k.face(whole,side), mid=f.w/2;
      f.panel(mid-3.6,mid-1.9,k.low,6.4,paint.gate,.03); f.panel(mid+1.9,mid+3.6,k.low,6.4,paint.gate,.03);
      for (const [x0,x1,y0,y1] of [[mid-3.72,mid-3.6,0,6.52],[mid+3.6,mid+3.72,0,6.52],[mid-3.72,mid+3.72,6.4,6.52]]) f.ledge(x0,x1,y0,y1,paint.trim,.09);
      for (const s of [-1,1]) { k.lancet(f,mid+s*4.35,1,.62,2.1,'shoe',room,white,{band:.1}); grille(f,mid+s*4.35,4.1,.6,1.1); lantern(f.xy(mid+s*2.4,.6),3.3); }
      f.ledge(0,f.w,6.52,6.68,white,.1);
    }
    // Doors folded back inside the passage.
    for (const [q,s] of [[17.18,1],[20.82,-1]]) { const p=S(q,84), r=S(q,86); const f=s>0 ? k.frame(p,r) : k.frame(r,p); f.ledge(0,2,.12,2.9,paint.door,.1); }
    const f=k.face(whole,'E'), text='MOROCCO', size=.5, span=size*((text.length-1)*1.07+.9);
    word({xy:(x,d)=>f.xy(x,.03+d)},text,f.w/2-span/2,5.8,size,white,{depth:.05});
  }
  // The battlemented block that stands over the roofs in the panorama.
  {
    block('battlement_block',{crown:true});
    const p=at.battlement_block.pts;
    for (const side of ['W','S','E','N']) {
      const f=k.face(p,side);
      f.ledge(0,f.w,7.4,7.56,white,.1); f.ledge(0,f.w,8.2,8.36,white,.12);
      for (let i=0;i<(light ? 3 : 5);i++) { const x=(i+.5)*f.w/(light ? 3 : 5); k.lancet(f,x,5.4,.62,6.3,'shoe',room,white,{band:.12}); }
      if (side==='W'||side==='E') { shoe(f,f.w/2,1.6,2.9,paint.door,paint.gate); for (const x of [1.2,f.w-1.2]) grille(f,x,1.5,.8,1.2); }
    }
  }
  // The souk: an arcade of open shops toward the court, a plain wall to the drive.
  {
    block('souk_north');
    const f=k.face(at.souk_north.pts,'W'), g=k.face(at.souk_north.pts,'E'), n=4, step=f.w/n;
    beams(f,4.3); beams(g,4.3);
    for (let i=0;i<n;i++) {
      const x=(i+.5)*step;
      k.lancet(f,x,.05,2,2,'shoe',room,shade,{band:.18,base:true}); k.lancet(g,x,.8,1.5,2,'shoe',room,shade,{band:.16});
      f.ledge(x-1,x+1,.05,.85,cedar,.5); carpet(f,x-.45,1.2,.7,1.35,i,.12); tray(f,x+.5,1.85,.26);
      for (let j=0;j<(light ? 2 : 4);j++) k.turned(f.xy(x-.75+j*.5,.32),light ? 7 : 12,[[.1,.85,[brass,clay,'#5f7f86',brass][j]],[.16,1,[brass,clay,'#5f7f86',brass][j]],[.05,1.2,brass],[.08,1.27,brass],[0,1.26,dark]]);
      if (i%2) lantern(f.xy(x,.9),2.35);
      awning(f,x-1.25,x+1.25,3.3,1.6,cloth[i]); carpet(g,x+1.18,.9,.62,1.7,i+3);
    }
  }
  // The restaurant along the south side, its terrace under striped awnings.
  {
    block('restaurant');
    const f=k.face(at.restaurant.pts,'N'), n=6, step=f.w/n;
    beams(f,4.7);
    for (let i=0;i<n;i++) {
      const x=(i+.5)*step;
      if (i===2) k.lancet(f,x,.05,1.7,2.1,'shoe',paint.door,shade,{band:.18,base:true});
      else k.lancet(f,x,.8,1.9,2.1,'shoe','#39474b',shade,{band:.18});
      if (i!==2) { awning(f,x-1.35,x+1.35,3.75,2.1,cloth[i%2 ? 0 : 2]); if (i%2) lantern(f.xy(x,1.2),2.6); }
      grille(f,x+step/2-(i===n-1 ? .6 : 0),4,.6,.6);
    }
    for (const side of ['S','W','E']) { const g=k.face(at.restaurant.pts,side); beams(g,4.7); for (let x=2;x<g.w-1;x+=3.6) grille(g,x,1.6,1,1.3); }
    const c=(s,t,turn)=>{
      const p=S(s,t); k.turned(p,light ? 10 : 18,[[.3,k.low,cedar],[.1,.24,cedar],[.42,.5,cedar],[.46,.54,brass],[0,.545,brass]]);
      for (let i=0;i<(light ? 3 : 4);i++) { const a=turn+i*2*Math.PI/(light ? 3 : 4); k.turned([p[0]+.92*Math.cos(a),p[1]+.92*Math.sin(a)],light ? 8 : 12,[[.24,k.low,cloth[i%6]],[.29,.22,cloth[i%6]],[.24,.42,cloth[i%6]],[0,.44,cloth[(i+1)%6]]]); }
    };
    for (const [s,t,a] of [[31.6,66,0],[31.4,69.2,.4],[31.6,75.6,.9],[31.4,78.6,.2],[29.2,67.6,.7]]) c(s,t,a);
  }
  for (const n of ['wall_north','wall_south_west','wall_south','wall_east']) {
    const {pts,height_m:h}=at[n]; k.box(pts,k.low,h-.5,white,shade); battlement(pts,h-.5,.5);
  }
  // Carpets laid out on the sand, with pots and trays on them.
  const goods=[[6.2,61.2,1.4,2.1,0],[8.4,61,1.5,2,3],[24,60.8,1.5,2.2,4],[26.4,61.4,1.4,2,1],[6.4,70.6,1.5,2.2,2]];
  goods.forEach(([s,t,a,b,i])=>{
    for (const [f,y,c] of [[1,.114,i],[.8,.124,i+2],[.62,.134,i]]) k.cap(R(s-a/2*f,s+a/2*f,t-b/2*f,t+b/2*f),y,cloth[c%6]);
    for (let j=0;j<(light ? 3 : 5);j++) { const c=S(s-.42*a+j*a*.84/(light ? 2 : 4),t+(j%2 ? .3 : -.1)*b);
      if (j%2) k.turned(c,light ? 8 : 14,[[.1,k.low,brass],[.24,.2,brass],[.26,.22,brass],[0,.18,brass]]); else jar(c,.5,[clay,'#5f7f86',brass][(i+j)%3]); }
  });
  // Stock set out in the court.
  for (const [s,t,q] of [[4.4,75.4,1],[5.1,75.1,.8],[4.6,74.6,.7],[13.6,74.9,1.05],[26.6,59.2,1],[27.4,59.4,.8],[24.6,77.6,1.1]]) jar(S(s,t),q,q>.9 ? clay : '#5f7f86');
}
const clay='#a0603f';
