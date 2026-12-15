// SPDX-License-Identifier: GPL-3.0-or-later
// The Marine Café, Official Views 46, 48 and 52. The bridge is off the
// short west face. Keep the approach clear on the outside of the trace.
import { roofFlag } from './roof-cloth-1893.js';
import { cafeFrame, marineLanding } from './marine-landing-1893.js';

const chalk='#f3e6ce', warm='#d6bd91', post='#684732', wood='#966747';
const shade='#372d29', glass='#394445', roof='#654238', slate='#654c46', gilt='#ca9b51';
const sides=[-1,1];
const rect=(x,z,w,d)=>[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]];

export function drawMarineCafe(record,datum,bottom,kit) {
  const {light,strip,vertex,slab,decks}=kit;
  const part=record.parts[0];
  const W=38.1,D=21.87;
  const at=cafeFrame(part);
  const base=bottom-datum;
  function face(c,p,q,r,s) {
    const put=([x,y,z])=>vertex(at(x,z),datum+y,c);
    put(p); put(q); put(r);
    if (s) {put(r); put(s); put(p);}
  }
  function belt(low,high,y,h,tint,cap) {
    const l=low.map(p=>at(...p)),r=low===high?l:high.map(p=>at(...p));
    for(let i=0;i<l.length;i++) {
      const j=(i+1)%l.length;
      strip(l[i],l[j],datum+y,datum+h,typeof tint==='function'?tint(i):tint,r[j],r[i]);
    }
    if (cap) slab(r,datum+h,cap);
  }
  function box(x,z,w,d,y,h,c,cap=c) {
    const p=rect(x,z,w/2,d/2);
    belt(p,p,y,h,c,cap);
  }
  // A gallery spans one directed edge of a rectangle or tower. The
  // outer railing is built through, with diagonal boards at each bay.
  function gallery(p,q,awning) {
    const X=q[0]-p[0],Z=q[1]-p[1],len=Math.hypot(X,Z);
    const pt=(u,y,d=0)=>[p[0]+X*u+Z*d/len,y,p[1]+Z*u-X*d/len];
    function bar(a,b,y,h,c,d=0) {
      face(c,pt(a,y,d),pt(b,y,d),pt(b,h,d),pt(a,h,d));
    }
    function brace(a,b,y,h,w) {
      const l=pt(a,y),r=pt(b,h),s=pt(b,h+w),t=pt(a,y+w);
      face(wood,l,r,s,t);
      if(!light) face(wood,t,s,r,l);
    }
    box(p[0],p[1],.16,.16,.22,7.68,post);
    for(const y of [3.87,7.39]) {
      bar(0,1,y,y+.26,post);
      bar(0,1,y+.26,y+.33,warm);
      if(!light) {
        brace(0,.32,y-.66,y,.14);
        brace(.68,1,y,y-.66,.14);
      }
    }
    bar(0,1,4.38,4.48,post);
    bar(0,1,5.17,5.3,post);
    if (!light) {brace(0,1,4.46,5.08,.11);brace(0,1,5.08,4.46,.11);}
    if (awning) for (const y of [3.86,7.38]) {
      const count=light?1:8;
      for(let i=0;i<count;i++) {
        const u=i/count,v=(i+1)/count,c=i%2?'#d5b88d':chalk;
        const l=pt(u,y-.97,1.07),r=pt(v,y-.97,1.07),s=pt(v,y),t=pt(u,y);
        face(c,l,r,s,t);
        face(warm,t,s,r,l);
        bar(u,v,y-1.16,y-.97,c,1.07);
      }
    }
  }
  // Recesses behind the galleries leave space for tabletops. Plate 52
  // shows the veranda through the open side but no interior seating plan.
  box(19.05,10.93,36,19.8,base,.29,'#b3a78d',warm);
  box(19.05,10.93,29,13.1,.29,12.62,'#bd9066');
  box(19.05,10.93,35.98,19.8,3.94,4.35,wood,warm);
  belt(rect(19.05,10.93,18.3,10.24),rect(19.05,10.93,12.4,5),7.68,10.92,slate,roof);
  for(const side of sides) {
    for(let i=0;i<12;i++) {
      const x=19.05+side*(i-5.5)*2.4;
      const z=10.93-side*6.59;
      for(const y of [.55,4.58,10.68]) {
        const h=y>10?1.21:2.81;
        strip(at(x-side*.73,z),at(x+side*.73,z),datum+y,datum+y+h,glass);
        if(!light) box(x,z,.075,.09,y,y+h,warm);
      }
      if(!light && i%2===0 && (i<5||i>6)) {
        for(const y of [.29,4.35]) {
          const t=z-side*1.72;
          box(x,t,.14,.14,y,y+.73,wood);
          box(x,t,1.27,.87,y+.72,y+.8,chalk);
          for(const d of sides) {
            box(x+d*.82,t,.42,.46,y,y+.44,wood);
            box(x+d*.99,t,.095,.46,y+.43,y+.88,post);
          }
        }
      }
    }
    for(const i of [0,1,2,3,4,5,6]) {
      const x=19.05+side*14.54, z=10.93+side*(i-3)*1.74;
      for(const y of [.55,4.58]) strip(at(x,z-side*.65),at(x,z+side*.65),datum+y,datum+y+2.77,glass);
    }
    for(let i=0;i<7;i++) {
      const x=side===1?36.98:1.12;
      const z=10.93+side*(i-3.5)*2.05;
      gallery([x,z],[x,z+side*2.05],side<0);
    }
    for(let i=0;i<14;i++) {
      const x=19.05+side*(i-7)*2.17,z=10.93-side*9.86;
      if (side<0 || (i!==6 && i!==7)) gallery([x,z],[x+side*2.17,z],side>0||i%3===1);
    }
  }
  // The central entrance has a low striped tent between the
  // two drums. The pointed canopy remains below the second-floor rail.
  const mid=19.05;
  for(const y of [.29,4.35]) {
    box(mid,4.22,3,.29,y,y+2.91,post);
    box(mid,4.03,2.72,.12,y,y+2.69,shade);
    box(mid,3.95,.094,.09,y,y+2.69,gilt);
  }
  for(const x of [17.18,20.92]) box(x,.23,.105,.105,.08,2.87,post);
  for(let i=0;i<18;i++) {
    const x=17.01+i*.227, u=x+.227;
    const h=t=>3.75-.51*Math.abs(t-mid);
    const tent=[[x,h(x),.13],[u,h(u),.13],[u,h(u)+.044,4],[x,h(x)+.044,4]];
    face(i%2?chalk:warm,...tent);
    face(warm,...tent.reverse());
    face(chalk,[x,h(x)-.17,.13],[u,h(u)-.17,.13],[u,h(u),.13],[x,h(x),.13]);
  }
  box(mid,.58,3.52,1.16,base,.145,wood,warm);
  kit.stair(at,{left:17.31,right:20.79,end:3.89,treads:[[0,.145],[1.03,.29]]});

  // Four steep, nearly pyramidal roofs, each projecting over a pale
  // corbelled stage. A slight kick in the eaves catches the light.
  for(const x of [10.27,27.83]) for(const z of [6.91,14.95]) {
    const tip=part.height_m-(z<10?1.58:2.86);
    box(x,z,8.06,7.32,7.9,11.76,wood);
    box(x,z,8.68,7.89,11.75,12.08,post);
    box(x,z,8.57,7.83,12.08,14.14,chalk);
    const edge=rect(x,z,4.32,3.95);
    for(let i=0;i<4;i++) {
      const [u,v]=edge[i], [w,q]=edge[(i+1)%4];
      const pt=t=>at(u+(w-u)*t,v+(q-v)*t);
      for(let j=0;j<4;j++) strip(pt(.068+j*.25),pt(.18+j*.25),datum+13,datum+14,glass);
      if (!light) for(let j=0;j<12;j++) {
        const t=(j+.5)/12;
        box(u+(w-u)*t,v+(q-v)*t,.24,.24,11.31,11.87,shade);
      }
    }
    const shoulder=rect(x,z,3.91,3.46);
    belt(rect(x,z,4.77,4.24),shoulder,14.07,14.95,slate);
    belt(shoulder,rect(x,z,.14,.14),14.95,tip,roof,wood);
    box(x,z,.086,.086,tip,tip+1.38,gilt);
    box(x,z,.18,.18,tip+1.13,tip+1.3,gilt);
  }
  box(mid,11,9.36,6.21,11.8,14.12,post);
  belt(rect(mid,11,5.2,3.41),rect(mid,11,.11,.11),14.12,20.08,roof,post);
  box(mid,11,.1,.1,20,23.76,wood);
  roofFlag(vertex,at(mid,11),at(mid+2.77,11),datum+23.55,1.44,light,
    {colors:['#9d3d37',chalk],bands:13,canton:'#293e59',stars:true});

  const n=light?10:20;
  for (const [x,z] of [[3.24,3.31],[14.22,3.31],[23.88,3.31],[34.86,3.31],[3.24,18.56],[34.86,18.56]]) {
    const ring=r=>Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),z+r*Math.sin(i*2*Math.PI/n)]);
    const edge=ring(2.76);
    for(const [y,h] of [[base,.29],[3.94,4.35],[7.63,7.88]]) belt(edge,edge,y,h,wood,warm);
    for (let i=0;i<n;i++) {
      const q=edge[i],p=edge[(i+1)%n];
      gallery(q,p,z<D/2 && q[1]+p[1]<2*z || x<W/2 && q[0]+p[0]<2*x);
    }
    belt(edge,edge,7.88,10.03,i=>i%2?post:chalk);
    belt(ring(3.37),ring(2.87),10,10.63,slate);
    belt(ring(3.37),edge,10,9.89,post);
    belt(ring(2.87),ring(.07),10.63,18.21,roof,gilt);
    box(x,z,.08,.08,18.18,19.58,gilt);
    box(x,z,.19,.19,19.29,19.47,gilt);
  }
  marineLanding({at,face,box,datum,decks,light});
}
