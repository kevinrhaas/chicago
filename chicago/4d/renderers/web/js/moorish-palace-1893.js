// August Fiedler's Moorish Palace (T-4953). Official Views plate 98, from the wheel, shows the street front from
// above with its sign, the north-east minaret, the crested pavilion, the octagon and the ribbed dome. Plate 91,
// from a roof on 60th Street, shows the whole west wall with its painted advertisements, the other minaret and
// the dome's height. The two cameras meet on the same dome. Halligan's street portrait supplies the arcade.
// The ground floor of the front, the two hidden sides and the colours are reconstructed.
import {lettering} from './fair-signs-1893.js';

export function drawMoorish(record, datum, bottom, {light, strip, vertex, slab, peak}) {
  const [hall, annex, crown] = record.parts;
  const tau = Math.PI * 2;
  const distance = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1]);
  const lerp = (a,b,t) => [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  const plaster = '#dfc697', shadow = '#7a5a45', tile = '#2e4f4b', gold = '#c29045';
  const ivory = '#f3e6c6', clay = '#b06a49', roof = '#8d8273', recess = '#26231f';
  const glass = '#6f8a8a', iron = '#343c3c', paint = '#4a3a30', slate = '#6f6a63';
  const y = level => datum + level;
  const floor = bottom - datum;

  // Read from the northeast corner, along the Midway toward the wheel.
  // Interpolation keeps all the masonry inside the registered quadrilaterals.
  function plan({pts:[sw,se,ne,nw]}) {
    const w=distance(ne,nw), d=distance(ne,se);
    const at=(x,z) => lerp(lerp(ne,nw,x/w),lerp(se,sw,x/w),z/d);
    return {w,d,at};
  }
  const {w,d,at}=plan(hall);
  const ring=(fn,n,r,phase=0) => Array.from({length:n},(_,i) => {
    const t=tau*(i+phase)/n;
    return fn(r*Math.cos(t),r*Math.sin(t));
  });
  function course(a,b,lo,hi,tint) {
    a.forEach((p,i) => {
      const j=(i+1)%a.length;
      strip(p,a[j],y(lo),y(hi),tint,b[j],b[i]);
    });
  }
  function block(x0,x1,z0,z1,lo,hi,color,top=color) {
    const pts=[at(x0,z0),at(x1,z0),at(x1,z1),at(x0,z1)];
    course(pts,pts,lo,hi,color);
    slab(pts,y(hi),top);
  }
  function pane(fn,a,b,lo,hi,door=false) {
    const u=(door ? 113 : 1)/256, v=u+109/256;
    const tint=door ? '#72513d' : glass;
    const l=fn(a), r=fn(b);
    vertex(l,y(lo),tint,u,0); vertex(r,y(lo),tint,v,0); vertex(r,y(hi),tint,v,1);
    vertex(l,y(lo),tint,u,0); vertex(r,y(hi),tint,v,1); vertex(l,y(hi),tint,u,1);
  }
  const front = (x0,x1,lo,hi,z,color) => strip(at(x0,z),at(x1,z),y(lo),y(hi),color);

  // Rising horseshoe heads, with a splayed mouth over a narrow jamb.
  function arch(x,z,w,lo,hi,map=at) {
    const r=w*.5;
    const rise=Math.min((hi-lo)*.49,r*1.32);
    const stem=hi-rise;
    // T-4576: on Full the horseshoe is drawn through twice the points (a Catmull-Rom midpoint
    // in each span, the crown mirrored so it closes round), so the head reads as a curve.
    const coarse = light ? [[0,.8],[.35,1],[.77,.69],[1,0]]
      : [[0,.8],[.2,.965],[.4,1],[.61,.9],[.8,.69],[.94,.36],[1,0]];
    const head = light ? coarse : coarse.flatMap((p,k) => {
      if (k===coarse.length-1) return [p];
      const a=coarse[Math.max(0,k-1)], c=coarse[k+1];
      const e=coarse[k+2] ?? [coarse[k][0],-coarse[k][1]];
      return [p,[0,1].map(i=>(-a[i]+9*p[i]+9*c[i]-e[i])/16)];
    });
    function opening(offset,tint,border) {
      const radius=r+border;
      const p=(side,k)=>map(x+side*k*radius,z-offset);
      strip(p(-1,.8),p(1,.8),y(lo),y(stem),tint);
      for (const sign of [-1,1]) {
        for (let j=1;j<head.length;j++) {
          const point=idx=>vertex(p(sign,head[idx][1]),y(stem+head[idx][0]*(rise+border)),tint);
          vertex(p(0,0),y(stem),tint);
          point(sign>0 ? j-1 : j);
          point(sign>0 ? j : j-1);
        }
      }
    }
    if (!light) opening(.032,gold,.115);
    opening(.068,recess,0);
    pane(u=>map(u,z-.09),x-r*.67,x+r*.67,lo+.04,stem-.03);
    if (!light) {
      strip(map(x-.05,z-.115),map(x+.05,z-.115),y(lo),y(stem-.02),plaster);
      strip(map(x-.92*r,z-.12),map(x+.92*r,z-.12),y(stem-.065),y(stem+.035),ivory);
      // Radial voussoirs frame the upper gallery.
      if (r>.83) {
        for (const sign of [-1,1]) {
          for (let i=0;i<head.length-1;i++) {
            const stone=(j,s)=>vertex(map(x+sign*head[j][1]*(r+s),z-.092),
              y(stem+head[j][0]*(rise+s)),(i>>1)%2?ivory:clay);
            const a=sign>0?i:i+1, b=sign>0?i+1:i;
            stone(a,0); stone(a,.21); stone(b,.21);
            stone(a,0); stone(b,.21); stone(b,0);
          }
        }
      }
    }
  }

  /** A wall read left to right from outside: P(u, k), k metres proud of it, with a few drawing tools. */
  function wall(a,b) {
    const len=distance(a,b), ux=(b[0]-a[0])/len, uy=(b[1]-a[1])/len;
    const P=(u,k=0)=>[a[0]+ux*u+uy*k,a[1]+uy*u-ux*k];
    const rect=(u0,u1,lo,hi,k,color)=>strip(P(u0,k),P(u1,k),y(lo),y(hi),color);
    /** A projecting course with its soffit and top. */
    const ledge=(u0,u1,lo,hi,k,color,under=shadow)=>{
      rect(u0,u1,lo,hi,k,color);
      strip(P(u0,k),P(u1,k),y(hi),y(hi),color,P(u1,0),P(u0,0));
      strip(P(u0,0),P(u1,0),y(lo),y(lo),under,P(u1,k),P(u0,k));
      strip(P(u0,0),P(u0,k),y(lo),y(hi),color); strip(P(u1,k),P(u1,0),y(lo),y(hi),color);
    };
    /** Painted courses, pale and dark by turns, as on the towers and the pavilion. */
    const bands=(u0,u1,lo,hi,step=.62,k=.012)=>{ for(let h=lo;h+.2<hi;h+=light?step*2:step) rect(u0,u1,h,Math.min(hi,h+step*.3),k,'#c39a6c'); };
    const fan=(u,h,r,k,color,from=0,to=tau,ry=r)=>{ const n=light?8:18;
      for(let i=0;i<n;i++){ const t=from+(to-from)*i/n,q=from+(to-from)*(i+1)/n;
        vertex(P(u,k),y(h),color); vertex(P(u+r*Math.cos(t),k),y(h+ry*Math.sin(t)),color); vertex(P(u+r*Math.cos(q),k),y(h+ry*Math.sin(q)),color); } };
    const text=(words,u,h,width,height,color=paint,style='sans',k=.05)=>lettering((tint,...q)=>{
      const [p0,p1,p2,p3]=q.map(([x,g])=>[P(x,k),y(g)]);
      for(const [p,g] of [p0,p1,p2,p0,p2,p3]) vertex(p,g,tint);
    },words,u,h,0,width,height,color,style);
    return {len,P,rect,ledge,bands,fan,text,map:(x,z)=>P(x,-z),pane:(u0,u1,lo,hi,k,door)=>pane(u=>P(u,k),u0,u1,lo,hi,door)};
  }

  const top=15, deck=14.15, face=1;       // wall head, flat roof behind it, and the front wall's line
  const corner=3.3;                        // the square towers that carry the minarets
  const W=wall(at(w,face),at(w,d)), rearPlan=plan(annex);
  const back=[rearPlan.at(0,0),rearPlan.at(rearPlan.w,0),rearPlan.at(rearPlan.w,rearPlan.d),rearPlan.at(0,rearPlan.d)];
  const northWall=wall(at(0,face),at(w,face)), eastWall=wall(at(0,d),at(0,face));

  // ---- walls, roof and parapet ---------------------------------------------------------------
  const walls=[northWall,W,eastWall,wall(back[1],back[2]),wall(back[2],back[3]),wall(back[3],back[0]),wall(at(annexEast(),d),at(0,d))];
  function annexEast(){ return w-distance(back[0],back[1]); }
  for(const q of walls){
    strip(q.P(0),q.P(q.len),bottom,y(top),q===northWall?plaster:'#d9d0b9');
    strip(q.P(q.len,-.55),q.P(0,-.55),y(deck),y(top),plaster);
    strip(q.P(0),q.P(q.len),y(top),y(top),ivory,q.P(q.len,-.55),q.P(0,-.55));
    q.rect(0,q.len,.03,.55,.03,shadow); q.ledge(0,q.len,top-.14,top+.05,.1,shadow);
  }
  slab([at(0,face),at(w,face),at(w,d),at(0,d)],y(deck),roof); slab(back,y(deck),roof);

  // ---- the west wall: paired windows with round heads, painted advertising (plate 91) ----------
  const pairs=(q,first,count,awnings)=>{
    for(let i=0;i<count;i++){
      const c=first+i*4.18, draped=awnings && i>1;
      if(!light && i%2===0 && i) { q.rect(c-2.2,c-2.08,.6,13.1,.09,slate); q.rect(c-2.27,c-2.01,13.1,13.45,.12,slate); }
      for(const s of [-.68,.68]){
        q.rect(c+s-.56,c+s+.56,8.25,10.5,.02,ivory); q.pane(c+s-.48,c+s+.48,8.32,10.42,.035);
        if(!light){ q.rect(c+s-.48,c+s+.48,9.3,9.38,.05,shadow); q.rect(c+s-.03,c+s+.03,8.32,10.42,.05,shadow); }
        q.fan(c+s,11.42,.6,.02,ivory); q.fan(c+s,11.42,.5,.035,recess);
      }
      q.ledge(c-1.34,c+1.34,8.06,8.25,.12,ivory); q.ledge(c-1.34,c+1.34,10.5,10.72,.1,ivory);
      // pale cloths looped under the lintels, held back to the sides
      if(draped){ q.fan(c,10.55,1.05,.15,ivory,Math.PI,tau,.62); if(!light) for(const s of [-1,1]) for(let j=0;j<3;j++) q.rect(c+s*(1.3+j*.06)-.05,c+s*(1.3+j*.06)+.05,8.6+j*.35,10.5,.13+j*.02,j%2?ivory:'#d8c8a8'); }
    }
  };
  pairs(W,6.9,6,true);
  pairs(wall(back[1],back[2]),2.7,4,false);
  W.text('GREATEST SHOW',7.4,13.05,5.3,.62); W.text('ON THE GROUNDS',7.1,12.2,5.9,.62);
  [['CASTAN’S',10.75],['PANOPTICUM',8.45],['FROM',7.35],['BERLIN',6.3]].forEach(([t,h])=>W.text(t,4.55,h,{FROM:1.2,BERLIN:1.5}[t]??1.9,.46));
  W.text('MAZE',4.5,3.75,1.9,.72);
  W.rect(3.45,5.6,8.3,9.05,.03,'#b99c74');

  // ---- the two hidden sides, plain --------------------------------------------------------------
  for(const q of [walls[2],walls[4],walls[5],walls[6]]) {
    const n=Math.floor(q.len/4.6);
    for(let i=0;i<n;i++) for(const s of [-.68,.68]) { const c=(i+.5)*q.len/n+s; q.pane(c-.48,c+.48,8.3,10.9,.035); q.rect(c-.56,c+.56,8.1,8.28,.06,ivory); if(!light) q.pane(c-.48,c+.48,2.2,5,.035); }
  }

  // ---- the street front -------------------------------------------------------------------------
  const cx=w-36, left=cx-8, right=cx+8;    // the entrance under the dome, 16 m wide
  function wing(a,b,count) {
    const q=northWall, bay=(b-a)/count;
    q.bands(a,b,.7,top-1); q.ledge(a,b,6.9,7.35,.2,ivory); q.ledge(a,b,13.3,13.75,.16,clay); q.rect(a,b,13.85,14.1,.03,gold);
    for(let i=0;i<count;i++){
      const x=a+(i+.5)*bay, door=i===Math.floor(count/2);
      arch(x,face-.06,bay*.62,7.95,12.9);
      q.pane(x-bay*.37,x+bay*.37,door?0:.95,5.6,.05,door);
      q.rect(x-bay*.41,x+bay*.41,5.6,5.9,.09,ivory);
      if(!light){
        q.rect(x-bay*.41,x+bay*.41,.7,.95,.09,shadow);
        for(const k of door?[0]:[-.135,.135]) q.rect(x+k*bay-.05,x+k*bay+.05,door?0:.95,5.6,.1,shadow);
        q.rect(x-bay*.37,x+bay*.37,4.15,4.28,.1,shadow);
        // small piers pick out the shadows between the openings
        const p=a+i*bay;
        if(i){ block(p-.14,p+.14,face-.3,face,7.35,12.95,ivory); block(p-.26,p+.26,face-.38,face,7.35,7.7,shadow); block(p-.26,p+.26,face-.38,face,12.6,12.95,gold); }
        // canvas shades, as in the Halligan photograph
        if(!door && i%2===0){
          const half=bay*.42;
          strip(at(x-half,face-1.45),at(x+half,face-1.45),y(4.55),y(5.75),'#d8b983',at(x+half,face-.1),at(x-half,face-.1));
          strip(at(x+half,face-1.45),at(x-half,face-1.45),y(4.55),y(5.75),'#b79a68',at(x-half,face-.1),at(x+half,face-.1));
          front(x-half,x+half,4.3,4.55,face-1.45,ivory); strip(at(x+half,face-1.44),at(x-half,face-1.44),y(4.3),y(4.55),ivory);
        }
      }
    }
  }
  wing(corner+.35,left,Math.round((left-corner-.35)/3.2)); wing(right,w-corner-.35,Math.round((w-corner-.35-right)/3.2));
  // The entrance steps one metre forward and a little higher. Its sign reads from the wheel.
  block(left,right,.04,2.6,floor,16.1,plaster,ivory);
  const E=wall(at(left,.04),at(right,.04));
  E.bands(0,16,.7,12.4); E.rect(0,16,.03,.6,.03,shadow); E.ledge(0,16,15.8,16.15,.14,ivory); E.ledge(0,16,12.55,12.85,.14,gold);
  E.rect(.25,15.75,12.95,15.7,.03,'#5b4a3e'); E.text('MOORISH PALACE',8,13.3,14.6,1.85,ivory,'block',.07);
  for(const a of [0,14.2]) { E.rect(a,a+1.8,.6,12.5,.04,ivory); E.bands(a,a+1.8,.7,12.4,.62,.055); }
  for(let i=-2;i<=2;i++){
    const u=8+i*2.5, x=left+u;
    arch(x,-.02,1.75,8,12.1);
    E.pane(u-1,u+1,0,4.9,.06,true);
    if(!light){ E.rect(u-.06,u+.06,0,4.9,.09,ivory); E.rect(u-1.02,u+1.02,3.55,3.7,.1,gold);
      for(const s of [-1,1]) { block(x+s*1.06-.1,x+s*1.06+.1,-.28,.03,7.9,11.1,plaster); block(x+s*1.06-.18,x+s*1.06+.18,-.36,.03,7.55,7.9,clay); block(x+s*1.06-.18,x+s*1.06+.18,-.36,.03,11.1,11.4,gold); } }
  }
  // the lettered entrance canopy
  { const a=left+1.3,b=right-1.3,z0=-1.9;
    const pts=[at(a,z0),at(b,z0),at(b,.03),at(a,.03)];
    course(pts,pts,5.5,6.6,ivory); slab(pts,y(6.6),shadow); for(const i of [0,2,1,0,3,2]) vertex(pts[i],y(5.5),shadow);
    const C=wall(at(a,z0),at(b,z0)); C.rect(0,b-a,5.42,5.56,.03,clay); C.rect(0,b-a,6.54,6.68,.03,clay); C.text('MOORISH PALACE',(b-a)/2,5.72,11.4,.66,iron,'sans',.04);
    for(const x of [a+.2,b-.42]) block(x,x+.22,z0+.14,z0+.36,floor,5.5,iron);
  }

  // ---- corner towers and minarets ---------------------------------------------------------------
  const sides=light?10:20;
  function minaret(x0) {                    // x0: the tower's east edge
    const c=corner, z0=.55, cxm=x0+c/2, czm=z0+c/2;
    block(x0,x0+c,z0,z0+c,floor,17.1,plaster);
    const quads=[wall(at(x0,z0),at(x0+c,z0)),wall(at(x0+c,z0),at(x0+c,z0+c)),wall(at(x0+c,z0+c),at(x0,z0+c)),wall(at(x0,z0+c),at(x0,z0))];
    quads.forEach((q,i)=>{
      const low=i===0||(x0>1?i===1:i===3);   // the street faces show to the ground, the others above the roof
      q.bands(0,c,low?.7:15.3,13,.62); q.bands(0,c,15.25,17,.62);
      if(low){ q.rect(0,c,.03,.6,.02,shadow); for(const [h,t] of [[13.05,ivory],[13.45,shadow],[13.8,ivory]]) q.ledge(0,c,h,h+.24,.12+(h-13)*.12,t);
        q.rect(0,c,8.05,8.2,.03,shadow); q.rect(0,c,6.95,7.1,.03,shadow);
        // three slit windows step down with the stair inside
        for(let j=0;j<3;j++){ const u=.85+j*.68,h=11.9-j*.55; q.rect(u-.17,u+.17,h-1.55,h,.035,recess); q.fan(u,h,.17,.035,recess,0,Math.PI); }
      }
      q.rect(c/2-.24+(i%2?.9:0),c/2+.24+(i%2?.9:0),15.5,16.5,.035,recess); q.fan(c/2+(i%2?.9:0),16.5,.24,.035,recess,0,Math.PI);
    });
    const around=(a,z)=>at(cxm+a,czm+z);
    const row=(r,n=sides,phase=0)=>ring(around,n,r,phase);
    // square to octagon: pale broaches at the corners
    const oct=row(1.62,8,.5), h0=17.1, h1=19.55, oct1=row(1.2,8,.5);
    course(oct,oct1,h0,h1,ivory);
    if(!light) for(let i=0;i<8;i++) for(let j=0;j<3;j++){ const t=.06+j*.17,q=t+.06, a=lerp(oct[i],oct1[i],t),b=lerp(oct[(i+1)%8],oct1[(i+1)%8],t),c2=lerp(oct[(i+1)%8],oct1[(i+1)%8],q),e2=lerp(oct[i],oct1[i],q);
      const o=m=>lerp(around(0,0),m,1.012); strip(o(a),o(b),y(h0+t*(h1-h0)),y(h0+q*(h1-h0)),'#c39a6c',o(c2),o(e2)); }
    [[x0,z0],[x0+c,z0],[x0+c,z0+c],[x0,z0+c]].forEach(([a,b],i)=>{
      const sx=i===1||i===2?-1:1, sz=i>1?-1:1, p=at(a,b),q=at(a+sx*.97,b),r=at(a,b+sz*.97),tip=at(a+sx*.75,b+sz*.75);
      const t=(m,n,g)=>{ vertex(m,y(h0),ivory); vertex(n,y(h0),ivory); vertex(g,y(18.5),ivory); };
      if(sx*sz>0){ t(p,q,tip); t(r,p,tip); } else { t(q,p,tip); t(p,r,tip); }
    });
    const stack=(rings,tints)=>{ for(let j=1;j<rings.length;j++){ const [lo,r0]=rings[j-1],[hi,r1]=rings[j]; course(row(r0),row(r1),lo,hi,tints[(j-1)%tints.length]); } };
    stack([[19.5,1.14],[19.62,1.2],[19.75,1.08],[21.9,1]],[ivory,ivory,plaster]);
    stack([[21.9,1.06],[22.25,1.06],[22.3,1],[22.6,1],[22.65,1.1],[22.95,1.14],[23.25,1.36],[23.6,1.52],[23.72,1.52]],[gold,ivory,clay,plaster,shadow,gold,ivory,shadow]);
    slab(row(1.52),y(23.72),shadow);
    // four arched lights in the shaft, in pale frames
    for(let j=0;j<4;j++){ const t0=tau*(j+.5)/4, side=(r,da)=>around(r*Math.cos(t0+da),r*Math.sin(t0+da));
      for(const [da,lo,hi,r,tint] of [[.44,20,21.3,1.06,ivory],[.27,20.1,21.25,1.09,recess]]) { strip(side(r,-da),side(r,da),y(lo),y(hi),tint);
        const n=light?3:6; for(let m=0;m<n;m++){ const a=Math.PI*m/n,b=Math.PI*(m+1)/n; vertex(side(r,0),y(hi),tint); vertex(side(r,-da*Math.cos(Math.PI-a)),y(hi+da*Math.sin(a)*.9),tint); vertex(side(r,-da*Math.cos(Math.PI-b)),y(hi+da*Math.sin(b)*.9),tint); } } }
    // gallery rail, open columns, ribbed bulb and spike
    for(let i=0;i<sides;i++){ const t=tau*i/sides, p=(r,da)=>around(r*Math.cos(t+da),r*Math.sin(t+da)); strip(p(1.46,-.02),p(1.46,.02),y(23.72),y(24.62),iron); strip(p(1.45,.02),p(1.45,-.02),y(23.72),y(24.62),iron); }
    for(const h of [24.15,24.6]){ course(row(1.49),row(1.49),h,h+.07,iron); course(row(1.44).reverse(),row(1.44).reverse(),h,h+.07,iron); }
    stack([[23.72,.34],[25.9,.34]],[shadow]);
    for(let i=0;i<8;i++){ const t=tau*(i+.5)/8, p=(a,b)=>around(.62*Math.cos(t)+a,.62*Math.sin(t)+b), k=ring(p,light?4:6,.075); course(k,k,23.72,25.85,ivory); }
    stack([[25.85,.62],[25.86,.8],[26.1,.82],[26.15,.66]],[shadow,ivory,gold]);
    const bulb=[[26.15,.66],[26.45,.76],[26.85,.78],[27.25,.7],[27.6,.52],[27.9,.3],[28.15,.13],[28.3,.07]];
    stack(bulb,[ivory]);
    if(!light) for(let i=0;i<10;i++) for(let j=1;j<bulb.length;j++){ const t=tau*(i+.5)/10, p=([,r],da)=>around((r+.02)*Math.cos(t+da/r),(r+.02)*Math.sin(t+da/r)); strip(p(bulb[j-1],-.022),p(bulb[j-1],.022),y(bulb[j-1][0]),y(bulb[j][0]),tile,p(bulb[j],.022),p(bulb[j],-.022)); }
    stack([[28.3,.07],[28.5,.12],[28.62,.05]],[gold]); peak(row(.05),y(28.62),around(0,0),y(29.2),gold);
  }
  minaret(.02); minaret(w-corner-.02);

  // ---- the crested pavilion under the dome --------------------------------------------------------
  const cap=plan(crown), pw=cap.w, pd=cap.d, foot=deck, crest=20.4;
  const corners=[cap.at(0,0),cap.at(pw,0),cap.at(pw,pd),cap.at(0,pd)];
  corners.forEach((p,i)=>{
    const q=wall(p,corners[(i+1)%4]), L=q.len, mid=L/2;
    strip(q.P(0),q.P(L),y(foot),y(crest),plaster); strip(q.P(L,-.35),q.P(0,-.35),y(19.5),y(crest),shadow);
    strip(q.P(0),q.P(L),y(crest),y(crest),ivory,q.P(L,-.35),q.P(0,-.35));
    for(let h=foot+.9;h<18;h+=.62) for(const [a,b] of [[0,mid-2.9],[mid+2.9,L]]) q.rect(a,b,h,h+.2,.015,'#c39a6c');
    // the wide double opening in its carved frame
    q.rect(mid-2.85,mid+2.85,foot,18.1,.03,clay); q.rect(mid-2.72,mid+2.72,foot,17.95,.05,ivory); q.rect(mid-2.05,mid+2.05,foot,17.2,.07,'#a98d68');
    for(const s of [-1,1]) q.rect(mid+s*1.02-.9,mid+s*1.02+.9,foot,17.05,.085,'#8a7355');
    q.rect(mid-2.05,mid+2.05,17.05,17.2,.1,shadow);
    if(!light){ const ties=(a,b,lo,hi,n,along)=>{ for(let j=0;j<n;j++){ const t0=j/n,t1=(j+1)/n,tm=(t0+t1)/2, u=t=>along?a+(b-a)*t:(a+b)/2, g=t=>along?(lo+hi)/2:lo+(hi-lo)*t, e=along?(hi-lo)*.36:(b-a)*.36;
          const pt=along?[[u(t0+.06/n),g(0)],[u(tm),g(0)-e],[u(t1-.06/n),g(0)],[u(tm),g(0)+e]]:[[u(0)-e,g(tm)],[u(0),g(t0+.06/n)],[u(0)+e,g(tm)],[u(0),g(t1-.06/n)]];
          for(const m of [0,1,2,0,2,3]) vertex(q.P(pt[m][0],.07),y(pt[m][1]),clay); } };
      ties(mid-2.68,mid-2.1,foot,17.9,7); ties(mid+2.1,mid+2.68,foot,17.9,7); ties(mid-2.05,mid+2.05,17.3,17.9,7,true); }
    // dark and pale brackets, cornice, and the crest of pale zigzags on a dark ground
    q.rect(0,L,18.15,18.85,.06,recess);
    const nb=light?Math.round(L/1.1):Math.round(L/.42);
    for(let j=0;j<nb;j++){ const u=(j+.5)*L/nb,b=L/nb; q.rect(u-b*.3,u+b*.3,18.5,18.8,.1,ivory); if(!light) q.rect(u-b*.14,u+b*.14,18.2,18.5,.1,ivory); }
    q.ledge(-.3,L+.3,18.85,19.15,.34,ivory); q.rect(0,L,19.15,crest-.12,.03,recess);
    const nz=Math.round(L/(light?1.3:.66));
    for(let j=0;j<nz;j++){ const a=j*L/nz,b=(j+1)*L/nz,m=(a+b)/2; for(const [u,h] of [[a,20.2],[m,19.3],[b,20.2]]) vertex(q.P(u,.06),y(h),ivory);
      if(!light) for(const [u,h] of [[m-.14,19.25],[m,19.18],[m+.14,19.25]]) vertex(q.P(u,.08),y(h),ivory); }
    q.ledge(-.05,L+.05,crest-.14,crest+.04,.12,ivory);
  });
  slab(corners,y(19.5),roof);

  // ---- octagon, skirt and dome -------------------------------------------------------------------
  const center=(x,z)=>cap.at(pw/2+x,pd/2+z), cos8=Math.cos(Math.PI/8);
  const oct=a=>ring(center,8,a/cos8,.5);
  const drum=oct(5.95);
  drum.forEach((p,i)=>{ const q=wall(p,drum[(i+1)%8]), L=q.len;
    strip(q.P(0),q.P(L),y(19.5),y(22),plaster);
    q.rect(0,L,21.55,22,.03,ivory); q.rect(0,.5,19.5,21.55,.03,ivory); q.rect(L-.5,L,19.5,21.55,.03,ivory);
    q.rect(.75,L-.75,19.95,21.35,.03,shadow); q.rect(.87,L-.87,20.05,21.25,.045,'#c9ad7f'); q.rect(1.15,L-1.15,20.35,20.95,.06,slate);
    if(!light) for(let j=0;j<8;j++){ const a=.1+j*(L-.2)/8,b=a+(L-.2)/8; for(const [u,h] of [[a+.05,21.77],[(a+b)/2,21.62],[b-.05,21.77],[a+.05,21.77],[b-.05,21.77],[(a+b)/2,21.92]]) vertex(q.P(u,.045),y(h),clay); } });
  const eaves=oct(6.45), n=light?24:40, circle=r=>ring(center,n,r);
  for(const i of [0,1,2,3,4,5,6,7]){ const j=(i+1)%8; strip(drum[i],drum[j],y(22),y(22),shadow,eaves[j],eaves[i]); }
  course(eaves,eaves,22,22.14,ivory);
  // the skirt runs from the octagon's eave to the round kerb
  { const k=circle(6.12), on=i=>{ const t=tau*i/n, f=(t+tau/16)%(tau/8)-tau/16, r=6.45/Math.cos(f); return center(r*Math.cos(t),r*Math.sin(t)); };
    for(let i=0;i<n;i++) strip(on(i),on(i+1),y(22.14),y(23.02),'#d9d2bd',k[(i+1)%n],k[i]); }
  course(circle(6.12),circle(6.32),23.02,23.14,ivory); course(circle(6.32),circle(6.32),23.14,23.3,ivory); course(circle(6.32),circle(6.02),23.3,23.42,ivory);
  // Profile read from plate 91: [height, radius].
  const profile=[[23.4,5.98],[24.2,6.1],[25.1,6.15],[26,6.13],[27,6.02],[28,5.86],[28.9,5.52],[29.7,5.08],[30.5,4.5],[31.2,3.96],[31.9,3.36],[32.6,2.62],[33.2,1.94],[33.7,1.36],[34.2,.88],[34.65,.55],[35,.4]];
  const run=[0]; for(let i=1;i<profile.length;i++) run.push(run[i-1]+Math.hypot(profile[i][0]-profile[i-1][0],profile[i][1]-profile[i-1][1]));
  const skin=light?profile.filter((_,i)=>i%2===0):profile;
  for(let j=1;j<skin.length;j++) course(circle(skin[j-1][1]),circle(skin[j][1]),skin[j-1][0],skin[j][0],j%2?'#d6d1c2':'#d9d4c6');
  const arc=h=>{ for(let i=1;i<profile.length;i++) if(h<=profile[i][0]){ const t=(h-profile[i-1][0])/(profile[i][0]-profile[i-1][0]); return run[i-1]+t*(run[i]-run[i-1]); } return run.at(-1); };
  /** A point `lift` off the skin at angle t, a run of s metres up it. */
  const on=(t,s,lift=.055)=>{ let i=1; while(i<run.length-1 && run[i]<s) i++; const q=Math.min(1,Math.max(0,(s-run[i-1])/(run[i]-run[i-1])));
    const h=profile[i-1][0]+q*(profile[i][0]-profile[i-1][0]), r=profile[i-1][1]+q*(profile[i][1]-profile[i-1][1]), dh=profile[i][0]-profile[i-1][0], dr=profile[i][1]-profile[i-1][1], l=Math.hypot(dh,dr);
    return {p:center((r+lift*dh/l)*Math.cos(t),(r+lift*dh/l)*Math.sin(t)),h:y(h-lift*dr/l),r}; };
  /** A raised ribbon of cast ornament along [angle, run] points; `w0`, `w1` its widths at the ends. */
  const ribbon=(pts,w0,w1=w0,closed=false)=>{
    const edge=pts.map(([t,s],i)=>{ const a=pts[closed?(i+pts.length-2)%(pts.length-1):Math.max(0,i-1)], b=pts[closed?(i+1)%(pts.length-1):Math.min(pts.length-1,i+1)], r=on(t,s).r;
      const dx=(b[0]-a[0])*r, ds=b[1]-a[1], l=Math.hypot(dx,ds)||1, k=(w0+(w1-w0)*i/(pts.length-1))/2; return [on(t-ds/l*k/r,s+dx/l*k),on(t+ds/l*k/r,s-dx/l*k)]; });
    for(let i=1;i<edge.length;i++){ const [a,b]=edge[i-1],[c,e]=edge[i]; for(const q of [b,e,c,b,c,a]) vertex(q.p,q.h,tile); } };
  const line=(t0,s0,t1,s1,m)=>Array.from({length:m+1},(_,i)=>[t0+(t1-t0)*i/m,s0+(s1-s0)*i/m]);
  const cells=20, cell=tau/cells, S={base:arc(23.5),n0:arc(25),n1:arc(25.9),c0:arc(27),c1:arc(28.7),u0:arc(30),u1:arc(31.35),tip:run.at(-1)-.08};
  for(let i=0;i<cells;i++){
    const t=(i+.5)*cell, m=light?1:2, wd=light?.2:.17;
    ribbon(line(t,S.base,t,S.n0,1),.2);
    for(const s of [-1,1]){ ribbon(line(t,S.n0,t+s*cell/2,S.n1,m),wd); ribbon(line(t+s*cell/2,S.n1,t,S.c0,m),wd); }
    // two rows of rings, the upper row between the lower, joined by pointed cusps
    const hoop=(tc,a,b)=>{ const mid=(a+b)/2, rs=(b-a)/2-.06, r=on(tc,mid).r, rt=Math.min(rs,cell*r/2-.1), k=light?8:18; ribbon(Array.from({length:k+1},(_,j)=>[tc+Math.sin(tau*j/k)*rt/r,mid-Math.cos(tau*j/k)*rs]),light?.2:.16,light?.2:.16,true); };
    hoop(t,S.c0,S.c1); hoop(t+cell/2,S.u0,S.u1);
    for(const s of [-1,1]){ const a=t, b=t+s*cell/2, g=S.u0-S.c1; ribbon(light?line(a,S.c1,b,S.u0,1):[[a,S.c1],[a+s*cell*.13,S.c1+g*.16],[a+s*cell*.3,S.c1+g*.34],[a+s*cell*.35,S.c1+g*.56],[a+s*cell*.43,S.c1+g*.74],[b,S.u0]],wd); }
    ribbon(line(t+cell/2,S.u1,t+cell/2,S.tip,light?4:8),.22,.07);
    if(!light) for(const [tc,s] of [[t,S.n0],[t+cell/2,S.n1],[t,S.c0],[t,S.c1],[t+cell/2,S.u0],[t+cell/2,S.u1]]){ const c=on(tc,s,.08); for(let j=0;j<8;j++){ const a=tau*j/8,b=tau*(j+1)/8,q=v=>on(tc+Math.cos(v)*.17/c.r,s+Math.sin(v)*.17,.07); const A=q(a),B=q(b); vertex(c.p,c.h,tile); vertex(B.p,B.h,tile); vertex(A.p,A.h,tile); } }
  }
  // the finial: collar, ball, small urn and spike
  const spire=[[34.95,.44],[35.1,.44],[35.16,.2],[35.9,.11],[36,.24],[36.12,.3],[36.26,.24],[36.34,.1],[36.9,.08],[36.98,.17],[37.1,.17],[37.16,.06],[38,.045]];
  for(let j=1;j<spire.length;j++) course(ring(center,light?6:12,spire[j-1][1]),ring(center,light?6:12,spire[j][1]),spire[j-1][0],spire[j][0],gold);
  peak(ring(center,light?6:12,.045),y(38),center(0,0),y(crown.height_m),gold);

  // ---- the gabled skylight roof over the theatre (its west slope shows in plate 91) ----------------
  { const ridge=16.3, half=5.7, z0=d-9.6, x=w-ridge, e0=at(x-half,z0), e1=at(x+half,z0), r0=at(x,z0);
    const far=rearPlan.d-1.2, toRear=q=>{ const dx=(back[2][0]-back[1][0])/rearPlan.d, dy=(back[2][1]-back[1][1])/rearPlan.d, k=9.6+far; return [q[0]+dx*k,q[1]+dy*k]; };
    const f0=toRear(e0), f1=toRear(e1), g0=toRear(r0), lo=15.6, hi=20.1;
    for(const [a,b] of [[e0,e1],[e1,f1],[f1,f0],[f0,e0]]) strip(a,b,y(deck),y(lo),plaster);
    for(const [a,b,c] of [[e0,e1,r0],[f1,f0,g0]]) { vertex(a,y(lo),plaster); vertex(b,y(lo),plaster); vertex(c,y(hi),plaster); }
    strip(e1,f1,y(lo),y(hi),slate,g0,r0); strip(f0,e0,y(lo),y(hi),slate,r0,g0);
    const P=(a,b,t,u,o)=>{ const q=lerp(lerp(a,b,u),lerp(r0,g0,u),t); return [q,y(lo+(hi-lo)*t+o)]; };
    for(const [a,b] of [[e1,f1],[f0,e0]]) { const back2=a===f0; const Q=(t,u)=>P(back2?e0:a,back2?f0:b,t,back2?1-u:u,.05);
      const pts=[Q(.55,.02),Q(.55,.98),Q(.93,.98),Q(.93,.02)]; for(const i of [0,1,2,0,2,3]) vertex(pts[i][0],pts[i][1],'#cfd6d2'); }
  }
}
