// SPDX-License-Identifier: GPL-3.0-or-later
// Midway concession 5. Official Views, plate 110. See MIDWAY-DAHOMEY.md.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

export const villageMidway = [['midway_5', drawDahomey]];

function drawDahomey(record,datum,bottom,{vertex,light,walkEdges}) {
  // Face south from the avenue. Right is west. Keep the four mapped
  // corners and follow the palisade around the ticket opening.
  const [,se,ne,nw]=record.parts[0].pts;
  const {hypot,cos,sin,PI,ceil}=Math, tau=2*PI;
  const width=hypot(ne[0]-nw[0],ne[1]-nw[1]);
  const depth=hypot(ne[0]-se[0],ne[1]-se[1]);
  const en=(x,z)=>ne.map((a,i)=>a+(.5+x/width)*(nw[i]-a)+z/depth*(se[i]-a));
  const base=bottom-datum;
  const bark='#71472e',post='#513321',split='#986c40',wicker='#c09862';
  const sun='#d6b575',wash='#efe1bd',ink='#28211e',shade='#201813';
  const grass=['#ac7d47','#c89c5d','#bb9052','#d5b270','#b1864d'];
  // Stable irregularities in the cut reed ends and roof courses.
  const noise=i=>.5+.5*sin(i*26.3+sin(i*3.19)*7);
  // Sample the middle of the wooden kick panel in the district atlas.
  // This picks up its grain without a glass reflection or recessed edge.
  const timber=new Map([[bark,'#ad6e49'],[post,'#835335'],[split,'#e2a565'],[wicker,'#ffda96']]);
  function face(c,a,b,d,e) {
    const grain=timber.get(c);
    const put=([x,y,z])=>vertex(en(x,z),datum+y,grain||c,grain ? .55 : .94,.13);
    put(a); put(b); put(d);
    if(e) { put(d); put(e); put(a); }
  }
  const panel=(l,r,z,b,h,c)=>face(c,[l,b,z],[r,b,z],[r,h,z],[l,h,z]);
  function walls(l,r,f,g) {
    walkEdges?.(record.parts[0],[en(l,f),en(r,f),en(r,g),en(l,g),en(l,f)]);
  }
  function box(l,r,f,g,b,h,c) {
    if(b===base)walls(l,r,f,g);
    panel(l,r,f,b,h,c); panel(r,l,g,b,h,c);
    face(c,[r,b,f],[r,b,g],[r,h,g],[r,h,f]);
    face(c,[l,b,g],[l,b,f],[l,h,f],[l,h,g]);
    face(c,[l,h,f],[r,h,f],[r,h,g],[l,h,g]);
  }
  function pole(x,z,r,b,h,c,n=light?4:6) {
    if(b===base && (z>4 || z>2.2&&z<4 || r>.3))walls(x-r,x+r,z-r,z+r);
    const p=(i,y)=>[x+r*sin(tau*i/n),y,z-r*cos(tau*i/n)];
    for(let j=0;j<n;j++) {
      face(c,p(j,b),p(j+1,b),p(j+1,h),p(j,h));
      if(j>0&&j<n-1) face(c,p(0,h),p(j,h),p(j+1,h));
    }
  }
  // Hips recede in overlapping courses. A short ridge keeps the
  // oblique end faces intact even on the almost square watch platforms.
  function hip(x,z,w,d,eave,rise,ridge,detail=false) {
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
    const count=light?2:detail?4:3;
    for(let side=0;side<4;side++) {
      const [u,v]=corners[side], [a,b]=corners[(side+1)%4];
      const at=(k,t,y=0)=>[x+(u+k*(a-u))*(w+(ridge-w)*t),eave+rise*t+y,z+(v+k*(b-v))*d*(1-t)];
      for(let j=0;j<count;j++) {
        const low=j/count, high=(j+1)/count, lap=j ? .075 : .12;
        const n=light?1:detail?8:3;
        for(let i=0;i<n;i++) {
          const l=i/n,r=(i+1)/n;
          const color=grass[(j*3+i+side)%5];
          const tip=(i,t)=>at(i,t,j===count-1?0:-.045);
          face(color,at(l,low),at(r,low),tip(r,high),j===count-1&&u===a?null:tip(l,high));
          const fringe=k=>at(k,low,-lap*(.72+.52*noise(39*k+side+j)));
          face(j?split:bark,fringe(l),fringe(r),at(r,low),at(l,low));
          if(detail&&!light) {
            face(sun,at(l,low,.005),at(l+.042,low,.005),at(l+.012,low-.008,-lap-.093));
          }
        }
      }
      face(post,at(1,0,-.06),at(0,0,-.06),[x,eave-.06,z]);
    }
    box(x-ridge,x+ridge,z-.045,z+.045,eave+rise-.05,eave+rise+.035,wicker);
  }

  // Front palisade with full-height reed bundles, tied rails, and the
  // heavy log header visible to the east of the gate.
  const extent=width/2-.17;
  for(const side of [-1,1]) {
    const l=side<0?-extent:2.81, r=side<0?-2.81:extent;
    box(l,r,.42,.54,base,2.09,bark);
    const n=ceil((r-l)/(light ? .19 : .068));
    for(let i=0;i<n;i++) {
      const a=l+i*(r-l)/n,b=l+(i+1)*(r-l)/n,t=noise(i+53*side);
      const z=.38-.029*t,y=2.1+.17*t;
      const c=[split,'#a47c47',bark,'#88623d','#bea16b'][Math.floor(t*4.999)];
      face(c,[a,base,z],[b,base,.405],[b,y-.08,.405],[a,y,z]);
      if(!light) face(post,[b,base,.405],[b,base,.42],[b,y-.08,.42],[b,y-.08,.405]);
    }
    for(let i=0;i<=8;i++) {
      const x=l+i*(r-l)/8;
      pole(x,.35,.085,base,2.26+.11*noise(i),post);
      if(!light) for(const h of [.99,2.01]) pole(x,.35,.096,h,h+.058,wicker,5);
    }
    for(const h of [.13,.98,2.01]) box(l,r,.278,.38,h,h+.065,wicker);
    const x=side*extent;
    box(x-.06,x+.06,.45,depth-.14,base,2.12,split);
    for(let j=1;j<=8;j++) pole(x,depth*j/8-.15,.087,base,2.23,bark);
    for(const dx of [-.074,.074]) {
      const f=x+dx;
      for(const y of [.9,1.96]) box(f-.02,f+.02,.48,depth-.18,y,y+.065,wicker);
    }
  }
  box(-extent,extent,depth-.23,depth-.12,base,2.11,bark);
  box(-9.04,-2.57,.295,.55,2.29,2.55,bark);
  for(const x of [-8.95,-6.88,-4.82,-2.78]) {
    pole(x,.42,.106,base,2.58,post);
    if(!light) for(let j=0;j<3;j++) box(x-.05+j*.042,x-.026+j*.042,.266,.59,2.27,2.56,wicker);
  }

  // The quarter-dollar price is shown at the booth in plate 110.
  function price(x,y,z,w,h,c) {
    lettering(face,'ADMISSION 25',x-w*.039,y,z,w*.922,h,c);
    lettering(face,'C',x+w*.469,y+.244*h,z,w*.062,.614*h,c);
    panel(x+w*.465,x+w*.476,z,y+.086*h,y+h,c);
  }

  for(const side of [-1,1]) {
    // Two ticket windows. Dark returns behind the gridded sash,
    // alternating infill panels, and a projecting sill.
    const x=side*2.19;
    box(x-.59,x+.59,.36,2.05,base,1.98,bark);
    panel(x-.44,x+.44,.339,1.31,1.92,shade);
    for(const j of [-2,-1,1,2]) {
      const q=x+.213*j;
      box(q-.018,q+.018,.302,.354,1.30,1.935,wicker);
      if(Math.abs(j)===2) {
        const p=x+.32*Math.sign(j);
        panel(p-.094,p+.094,.327,1.53,1.71,'#a98363');
      }
    }
    for(const y of [1.285,1.695,1.9]) box(x-.46,x+.46,.29,.35,y,y+.032,wicker);
    box(x-.56,x+.56,.175,.38,1.247,1.307,sun);
    if(!light) {
      panel(x-.55,x+.55,.34,.916,1.23,ink);
      price(x,1.003,.33,1.024,.15,wash);
      for(const j of [-1,1]) pole(x+j*.558,.365,.055,base,2.024,post);
      for(let j=-4;j<=4;j++) {
        const p=x+j*.121;
        panel(p-.055,p+.055,.351,base,.898,j%2?bark:split);
      }
      // Thin semicircular grille at the bottom of each opening.
      for(let i=0;i<9;i++) {
        const p=(k,r)=>[x+r*cos(k*PI/9),1.283+r*sin(k*PI/9),.293];
        face(wicker,p(i,.201),p(i+1,.201),p(i+1,.168),p(i,.168));
      }
    }
    hip(x,1.16,.686,1.01,2,.44,.07,true);

    // Open square platforms. Rails cross in two planes, separated
    // from the fascia to keep the X legible from the street.
    const t=.069+side*1.663;
    box(t-.83,t+.83,2.08,3.96,2.45,2.66,post);
    box(t-.853,t+.853,2.065,3.975,2.61,2.69,wicker);
    face(post,[t-.83,2.45,3.96],[t+.83,2.45,3.96],[t+.83,2.45,2.08],[t-.83,2.45,2.08]);
    for(const dx of [-.75,.75]) for(const z of [2.27,3.77]) {
      pole(t+dx,z,.093,base,2.64,bark);
      pole(t+dx,z,.047,2.63,4.33,split);
    }
    for(let k=0;k<4;k++) {
      const a=[[1,0],[0,1],[-1,0],[0,-1]][k];
      const p=(u,y,v)=>[t+u*a[0]+v*a[1],y,3.02+u*a[1]-v*a[0]];
      for(const s of [-1,0,1]) {
        const l=3.425-Math.max(0,s)*.72,r=3.425+Math.min(0,s)*.72;
        const v=.79+s*.024;
        face(wicker,p(-.79,l,v),p(.79,r,v),p(.79,r+.092,v),p(-.79,l+.092,v));
        face(split,p(.79,r,v),p(-.79,l,v),p(-.79,l+.092,v),p(.79,r+.092,v));
        if(!light) face(sun,p(-.79,l+.092,v+.023),p(.79,r+.092,v+.023),
          p(.79,r+.092,v-.023),p(-.79,l+.092,v-.023));
      }
      if(!light) for(const u of [-.33,.33]) {
        const [px,,pz]=p(u,0,.75);
        pole(px,pz,.024,3.49,4.36,bark,4);
      }
    }
    hip(t,3.02,.882,1.025,4.295,.565,.159,true);
    pole(side*1.73,2.96,.033,4.22,9.37,split);
  }

  // The plate shows tall poles and one unfurled flag. Its colors are
  // inferred from the inscription. Use a third of the fly per stripe.
  // Re-space the four or eight standard wind panels at the two seams.
  const stations=light?[0,1/6,1/3,2/3,1]:[0,1/9,2/9,1/3,4/9,5/9,2/3,5/6,1];
  function cloth(_,y,c,u,v,[x,z,run,span]) {
    const t=stations[Math.round((stations.length-1)*run/span)];
    vertex(en(1.73-3.02*t,2.96),y,c,u,v,[x,z,t*span,span]);
  }
  roofFlag(cloth,en(1.73,2.96),en(-1.29,2.96),datum+9.31,1.9,light,
    {colors:['#274769','#f2eddb','#af4131'],vertical:true,bands:1});
  const red='#773c29',ochre='#dfa961';
  box(-1.8,1.8,2.82,2.96,4.85,5.808,post);
  panel(-1.69,1.69,2.8,4.88,5.8,red);
  for(const s of [-1,1]) {
    const x=s*1.847;
    box(x-.31,x+.31,2.75,2.95,4.83,5.78,bark);
    // Keep the clipped frame but omit the figurative advertisements.
    const inset=(r,y,h,c)=>{
      panel(x-r,x+r,2.74-h,y,5.76,c);
      face(c,[x-r,5.76,2.74-h],[x+r,5.76,2.74-h],
        [x+r-.14,5.76+r*.707,2.74-h],[x-r+.14,5.76+r*.707,2.74-h]);
    };
    inset(.281,4.856,0,ochre);
    inset(.255,4.884,.009,red);
    for(const z of [2.75,2.95]) {
      const d=z===2.75?1:-1;
      face(bark,[x-.31*d,5.78,z],[x+.31*d,5.78,z],[x+.15*d,6,z],[x-.15*d,6,z]);
    }
    for(const d of [-1,1]) {
      const f=2.85-.1*d,g=2.85+.1*d;
      face(split,[x+.31*d,5.78,f],[x+.31*d,5.78,g],[x+.15*d,6,g],[x+.15*d,6,f]);
    }
    face(split,[x-.15,6,2.75],[x+.15,6,2.75],[x+.15,6,2.95],[x-.15,6,2.95]);
  }
  lettering(face,'DAHOMEY VILLAGE',0,5.505,2.786,3.035,.241,ochre,'block');
  if(!light) {
    lettering(face,'BENIN-FRENCH-COLONY',0,5.217,2.786,2.62,.187,wash,'block');
    lettering(face,'WEST-AFRICA-COAST',0,4.932,2.786,2.98,.192,ochre,'roman');
  }
  box(-.93,1.05,2.042,2.3,2.52,2.699,bark);
  box(-.79,1.19,1.982,2.04,2.12,2.72,wash);
  price(.174,2.387,1.966,1.793,.259,ink);
  if(!light) lettering(face,'NO FREE LIST',.2,2.189,1.966,1.018,.105,ink);
  // Keep a break in the low rail for admission between the booths.
  for(const s of [-1,1]) {
    const a=s<0?-1.66:.74;
    box(a,a+.92,.266,.363,.86,.939,bark);
    for(let i=0;i<4;i++)pole(a+i*.294,.313,.026,base,.88,post,4);
    walls(a,a+.92,.266,.363);
  }
  const pave=(w,f,t)=>face('#b9a489',[-w,.042,f],[w,.042,f],[w,.042,t],[-w,.042,t]);
  pave(1.53,.01,5.9);
  pave(8.31,5.9,12.5);
  for(const s of [-1,1]) box(s*1.62-.055,s*1.62+.055,.28,2.21,base,2.49,split);

  // Pulpit and the turned-up scallops of the street parasol.
  const cx=1.195,cz=1.066;
  pole(cx,cz,.414,base,1.643,'#b99870',10);
  pole(cx,cz,.454,1.639,1.69,wicker,10);
  const mast=1.425;
  pole(mast,cz,.029,1.54,3.281,ink);
  if(!light) for(let i=0;i<10;i++) {
    const t=tau*i/10;
    pole(cx+.409*sin(t),cz-.409*cos(t),.018,base,1.642,wicker,4);
  }
  const n=light?10:14;
  const at=(i,r,y)=>[mast+r*sin(tau*i/n),y,cz-r*cos(tau*i/n)];
  for(let i=0;i<n;i++) {
    const c=i%2?'#6f4234':'#b99367', top=at(0,0,3.18);
    const a=at(i,1,2.98), b=at(i+1,1,2.98);
    face(c,a,b,top); face(bark,b,a,top);
    const k=light?2:4;
    for(let j=0;j<k;j++) {
      const edge=u=>{
        const p=at(i+u,1+.04*sin(8*i+u),2.57-.108*sin(PI*u)+.046*cos(i*3));
        p[0]-=.159+.055*cos(i);
        return p;
      };
      const u=j/k,v=(j+1)/k;
      const t=at(i+u,1,2.98),w=at(i+v,1,2.98);
      face(c,edge(u),edge(v),w,t); face(post,edge(v),edge(u),t,w);
    }
  }

  // Three houses along the southern range. The smaller huts and four
  // cooking shelters leave a central gathering space inside the fence.
  function house(x,z,w,d,h,rise) {
    box(x-w,x+w,z-d,z+d,base,h,split);
    panel(x-.465,x+.465,z-d-.013,base,1.77,shade);
    for(const s of [-1,1]) {
      pole(x+s*(w-.04),z-d,.06,base,h,post);
      if(w>2) panel(x+s*w*.66-.39,x+s*w*.66+.39,z-d-.02,.87,1.65,post);
    }
    if(!light) {
      for(const y of [.44,h-.21]) {
        for(const s of [-1,1]) box(x+s*w-.05,x+s*w+.05,z-d,z+d,y,y+.065,bark);
        box(x-w,x+w,z+d,z+d+.047,y,y+.073,bark);
      }
      for(const dx of [-.49,.49]) pole(x+dx,z-d-.037,.05,base,1.83,post,4);
    }
    hip(x,z,w+.36,d+.39,h,rise,w*.52);
  }
  house(0,15.34,5.86,2.56,2.25,1.06);
  for(const s of [-1,1]) {
    house(12.48*s,15.34,5.255,2.56,2.34,1.17);
    house(6.12*s,3.59,1.72,1.65,1.92,.64);
    house(10.88*s,3.35,1.68,1.83,1.985,.92);
    house(15.64*s,3.62,1.59,1.67,1.91,.78);
    for(const x of [10.38,15.5]) {
      for(const dx of [-1.9,1.9]) for(const z of [7.15,10.77])
        pole(x*s+dx,z,.071,base,2.26,post);
      hip(x*s,8.96,2.28,2.12,2.27,1.02,.96);
    }
  }
}
