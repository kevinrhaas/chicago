// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn pp. 76–77, the Forestry plan and both short-end views.
// See docs/RESEARCH/worlds-fairs/1893/FORESTRY-VIEWS.md.
import { roofFlag } from './roof-cloth-1893.js';

const pine='#b18a64', oak='#865c3a', walnut='#583c2b', shade='#382920', glass='#3c413e';
const bark=['#523125','#654437','#695746','#603826','#77503c','#584733'];
const tan=['#977654','#8d5a41','#865c3a','#8a623e'];
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export function drawForestry(record,datum,bottom,{light,vertex,strip,slab,decks,walkEdges}) {
  const [porch,upper]=record.parts, [a,b,,d]=porch.pts;
  const L=length(a,b), W=length(a,d);
  const floor=.08, eave=6.35, wall=5.24, column=.72;
  const ridge=upper.height_m, spring=ridge-3.4, shoulder=spring-1.67;
  const end=(L-length(upper.pts[0],upper.pts[1]))/2;
  const hip=W*.34;
  // Local coordinates run down the west facade and then toward the lake.
  // The map is not exactly rectangular. Keep its oblique axes.
  function plan(x,z) {
    return [0,1].map(i=>a[i]+(b[i]-a[i])*x/L+(d[i]-a[i])*z/W);
  }
  const rectangle=(l,r,f,t)=>[plan(l,f),plan(r,f),plan(r,t),plan(l,t)];
  function obstacle(corners) {
    walkEdges?.(porch,[...corners,corners[0]]);
  }
  // This is a low timber sill at grade. The perimeter is open between
  // supports. Only the hall and the bundled columns stop the walker.
  const deck=rectangle(0,L,0,W);
  decks?.push({id:record.id+':veranda',pts:deck,y:datum+floor});
  slab(deck,datum+floor,oak);
  obstacle(rectangle(wall,L-wall,wall,W-wall));

  // T-4576: a trunk was five flat sides on phones and eight elsewhere, a straight taper in two
  // tones. Twelve sides now (six on phones: the fewest that still shade round), the butt a
  // little fuller where the bole was cut, and the bark's ridges and furrows told in its tones.
  function trunk(at,x,z,r,high,seed) {
    const sides=light?6:12, rings=light?[[0,1],[1,.8]]:[[0,1.09],[.11,1],[1,.8]];
    const furrow=[0,1,0,3,0,1,5,0,1,0,3,1];
    for(let k=0;k<sides;k++) {
      function edge(j,scale) {
        const angle=2*Math.PI*j/sides;
        const radius=r*scale*(1+.045*Math.sin(seed+j%sides));
        return at(x+radius*Math.cos(angle),z+radius*Math.sin(angle));
      }
      const tint=bark[(seed+furrow[(k*(light?2:1)+seed)%12])%bark.length];
      for(let j=1;j<rings.length;j++) {
        const [t,lower]=rings[j-1], [u,upper]=rings[j];
        strip(edge(k,lower),edge(k+1,lower),datum+floor+(high-floor)*t,datum+floor+(high-floor)*u,tint,edge(k+1,upper),edge(k,upper));
      }
    }
  }

  for(let i=0;i<4;i++) {
    const long=i%2===0, w=long?L:W, bays=long?33:13;
    const at=[plan,(x,z)=>plan(L-z,x),(x,z)=>plan(L-x,W-z),(x,z)=>plan(z,W-x)][i];
    const panel=(l,r,z,y,h,tint)=>strip(at(l,z),at(r,z),datum+y,datum+h,tint);
    function timber(x,y,u,h,z,half,tint,both=true) {
      const span=Math.hypot(u-x,h-y), dx=half*(h-y)/span, dy=half*(u-x)/span;
      const face=[ [x+dx,y-dy],[u+dx,h-dy],[u-dx,h+dy],[x-dx,y+dy] ];
      for(const j of [0,1,2,0,2,3])vertex(at(face[j][0],z),datum+face[j][1],tint);
      if(both)for(const j of [2,1,0,3,2,0])vertex(at(face[j][0],z),datum+face[j][1],tint);
    }
    strip(at(0,0),at(w,0),bottom,datum+floor,walnut);
    panel(0,w,0,eave-.28,eave,walnut);
    const offset=long?end:hip, depth=long?hip:end;
    // Hipped bark skirt and its underside. A restrained course pattern
    // follows the rake, never the ground plane.
    const point=(x,t)=>at(x+(offset-2*x*offset/w)*t,depth*t);
    const level=t=>datum+eave+t*(shoulder-eave);
    const courses=light?1:32;
    for(let j=0;j<courses;j++) {
      const t=j/courses, next=(j+1)/courses;
      strip(point(0,t),point(w,t),level(t),level(next),tan[[0,3,0,3,3][j%5]],point(w,next),point(0,next));
    }
    strip(point(w,0),point(0,0),level(0),level(1),shade,point(0,1),point(w,1));

    const pitch=(w-2*column)/bays;
    panel(column,w-column,column,5.88,eave,oak);
    panel(w-column,column,column+.17,5.88,eave,walnut);
    for(let j=0;j<bays;j++) {
      const x=column+j*pitch, r=x+pitch, m=(x+r)/2, seed=i*41+j;
      // Board seams die into the diagonal joints at the porch corners.
      if(!light)for(let k=0;k<12;k++) {
        const u=x+k*pitch/12, back=Math.min(u,w-u-.018,wall);
        slab([at(u,0),at(u+.018,0),at(u+.018,back),at(u,back)],datum+floor+.004,walnut);
      }
      // One 16–20 inch log flanked by two smaller trunks. At corners,
      // draw the bundle once, on the outgoing face.
      const radius=.21+.01*(seed%5);
      trunk(at,x,column,radius,6.12,seed);
      for(const side of [-1,1])trunk(at,x+.365*side,column,.127,6.12,seed+side+2);
      const edge=[at(x-.49,column-.24),at(x+.49,column-.24),at(x+.49,column+.24),at(x-.49,column+.24)];
      obstacle(edge);
      if(!light) {
        panel(x-.145,x+.145,column-.26,1.49,1.68,pine);
        panel(x-.105,x+.105,column-.27,1.57,1.59,walnut);
      }
      if(!light) {
        // Tie the columns into the frame over the walking surface.
        strip(at(x-.095,column),at(x-.095,wall),datum+5.78,datum+6.05,walnut);
        strip(at(x+.095,wall),at(x+.095,column),datum+5.78,datum+6.05,walnut);
        strip(at(x+.095,column),at(x-.095,column),datum+5.78,datum+5.78,oak,at(x-.095,wall),at(x+.095,wall));
      }
      // The photograph shows two spoke panels above a suspended V.
      const z=column-.055;
      for(const y of [3.88,4.33,5.66]) {
        panel(x,r,z,y,y+.1,pine);
        panel(r,x,z+.14,y,y+.1,oak);
      }
      timber(m,3.43,m,5.93,z-.014,.07,pine);
      for(const s of [-1,1]) {
        timber(m,3.43,m+s*.51,3.92,z-.03,.058,pine);
        const u=m+s*.94;
        for(const dir of [-1,1])timber(u-.62,5-.6*dir,u+.62,5+.6*dir,z+.04*dir,.05,pine);
        if(!light || !long) {
          timber(u-.64,5,u+.64,5,z-.08,.046,pine);
          timber(u,4.36,u,5.64,z-.09,.046,pine);
        }
        if(!long && !light) {
          // Small solid lozenges cover the spoke joints in the end view.
          for(const side of [-1,1]) {
            vertex(at(u,z-.11),datum+5-.18*side,oak);
            vertex(at(u+.17*side,z-.11),datum+5,oak);
            vertex(at(u-.17*side,z-.11),datum+5,oak);
          }
        }
        if(!light) {
          for(const dx of [-.7,.7])timber(u+dx,4.04,u+dx,5.86,z+.1,.036,oak);
        }
      }
      // Bare staffs were common in the uncoloured view. The individual
      // emblems and exact sequence are uncertain.
      if(j>0 && (long?j%2===0:true)) {
        const p=k=>at(x+.048*Math.cos(k*Math.PI/2),.39+.048*Math.sin(k*Math.PI/2));
        for(let k=0;k<4;k++)strip(p(k),p(k+1),datum+eave,datum+11.36,walnut);
        if(!long && [3,7,10].includes(j))
          roofFlag(vertex,p(0),at(x+1.71,.39),datum+11.14,.89,light,
            {colors:['#a74738','#fff3dd'],tip:.2});
      }
    }

    // Stripped slabs and deep timber jambs under the veranda. The plan
    // shows the broad east vestibule opposite a narrower west entry.
    const inner=long?31:11, step=(w-2*wall)/inner;
    for(let j=0;j<inner;j++) {
      const x=wall+j*step, r=x+step;
      const middle=Math.abs(j-(inner-1)/2);
      const door=(i!==1 && middle===0)||(i===2&&middle===1);
      const tint=bark[(j+2*i)%bark.length];
      panel(x,r,wall,0,eave+wall*(shoulder-eave)/depth,tint);
      panel(x,x+.165,wall-.05,floor,6.55,pine);
      const margin=door ? .36 : .63, l=x+margin, right=r-margin;
      const y=door?floor:.83, top=door?4.16:3.46;
      panel(l-.13,right+.13,wall-.08,y,top+.14,door?pine:oak);
      const sash=(x,y,u,v)=>vertex(at(x,wall-.135),datum+y,door?pine:'#87958b',((door?113:1)+109*u)/256,v);
      sash(l,y,0,0);sash(right,y,1,0);sash(right,top,1,1);
      sash(l,y,0,0);sash(right,top,1,1);sash(l,top,0,1);
      if(door || !light) {
        for(const side of [l,right]) {
          panel(side-.088,side+.088,wall-.24,y,top+.15,pine);
          for(const s of [-1,1])strip(at(side+.088*s,wall-.24),at(side+.088*s,wall-.04),datum+y,datum+top+.15,walnut);
        }
        panel(l-.24,right+.24,wall-.25,top+.15,top+.29,oak);
        panel(l-.11,right+.11,wall-.17,top+.34,5.38,glass);
        if(door) {
          const m=(l+right)/2;
          panel(m-.05,m+.05,wall-.19,y,top,pine);
          for(const s of [-1,1])timber(m,5.34,m+s*(right-l)*.48,top+.4,wall-.19,.07,pine);
        }
      }
    }
    // The raised longitudinal monitor is considerably narrower than
    // the second mapped mass. Its ends show three screened openings.
    const hi=w-offset, count=long?29:3;
    panel(offset,hi,depth,shoulder,spring,oak);
    const span=(hi-offset)/(long?count:5);
    for(let j=0;j<count;j++) {
      const x=offset+(long?j:j+1)*span;
      panel(x+.095,x+span-.095,depth-.03,shoulder+.18,spring-.21,long?glass:walnut);
      if(long) {
        for(const s of [-1,1])timber(x+.16,s>0?shoulder+.18:spring-.21,x+span-.16,
          s>0?spring-.21:shoulder+.18,depth-.06,.061,pine);
      } else {
        // The end photograph shows a mullion between two crossed screens
        // in each frame, with a pronounced dark line below the sill.
        const lo=shoulder+.18, top=spring-.21;
        for(const u of [x+.1,x+span/2,x+span-.1])panel(u-.064,u+.064,depth-.14,lo,top,pine);
        for(const y of [lo,top])panel(x,x+span,depth-.17,y-.063,y+.063,pine);
        panel(x,x+span,depth-.13,lo-.14,lo-.062,shade);
        for(const u of [x,x+span/2]) {
          timber(u+.13,lo,u+span/2-.13,top,depth-.06,.039,pine,false);
          timber(u+.13,top,u+span/2-.13,lo,depth-.09,.039,pine,false);
        }
      }
    }
    if(long) {
      strip(at(offset,hip),at(hi,hip),datum+spring,datum+ridge,tan[0],at(hi,W/2),at(offset,W/2));
      // The elevation seen from the lake in Flinn, p. 76, carries the
      // cresting around the two long cornices.
      timber(offset,spring+.63,hi,spring+.63,hip,.05,walnut);
      const spans=light ? count : count*2;
      for(let j=0;j<spans;j++) {
        const x=offset+(hi-offset)*j/spans, r=offset+(hi-offset)*(j+1)/spans;
        for(const k of [0,1])timber(x,spring+k*.63,r,spring+(1-k)*.63,hip,.046,walnut);
      }
    } else {
      // Picturesque World's Fair. Vertical bark strips meet the sloping
      // bargeboards. A short open truss and pendant frame the gable peak.
      const mid=w/2, half=mid-hip, n=light?24:60;
      const roof=x=>ridge-Math.abs(mid-x)*(ridge-spring)/half;
      // Each strip shares the edge of its neighbour. Keep the slight
      // relief inside the frame and taper to a single point at each lip.
      const batten=j=>at(mid+half*j/n,end-(j%2?.024:0));
      const top=j=>datum+ridge-Math.abs(j)*(ridge-spring)/n;
      for(let j=-n;j<n;j++) {
        const l=batten(j), r=batten(j+1);
        const tint=[pine,tan[0],oak,tan[1]][(j+n)%4];
        if(j<n-1) {
          vertex(l,datum+spring,tint);
          vertex(r,datum+spring,tint);
          vertex(r,top(j+1),tint);
        }
        if(j>-n) {
          vertex(l,datum+spring,tint);
          vertex(r,top(j+1),tint);
          vertex(l,top(j),tint);
        }
      }
      const chord=ridge-.96;
      panel(mid-2.72,mid+2.72,end-.16,chord-.063,chord+.063,pine);
      panel(mid-.07,mid+.07,end-.19,chord-.34,ridge,pine);
      panel(hip,w-hip,end-.08,spring-.054,spring+.054,walnut);
      for(const s of [-1,1]) {
        for(const j of [0,1,2]) {
          const x=mid+s*j*.85, u=x+s*.85;
          timber(x,chord,u,roof(u),end-.1,.055,pine,false);
          if(j)panel(x-.046,x+.046,end-.14,chord-.18,roof(x),pine);
        }
        if(!light) {
          // The colored plate resolves a double diamond in the middle.
          for(const r of [.23,.39]) {
            const x=mid+s*r, y=spring+1.02;
            for(const k of [-1,1])timber(mid,y+k*r*1.38,x,y,end-.066+.01*k,.028,walnut,false);
          }
          // Exposed ends of the rafters beneath the roof trim.
          for(let j=1;j<=15;j++) {
            const x=mid+s*half*j/16;
            panel(x-.05,x+.05,end-.155,roof(x)-.22,roof(x),walnut);
          }
        }
        const lip=mid+s*half;
        timber(lip,spring,w/2,ridge,end-.08,.126,pine);
        for(let j=0;j<12;j++) {
          const x=k=>lip+(w/2-lip)*k/12, y=k=>spring+(ridge-spring)*k/12;
          for(const side of [0,1])timber(x(j),y(j)+.63*side,x(j+1),y(j+1)+.63*(1-side),end-.04,.038,walnut);
        }
        timber(lip,spring+.63,w/2,ridge+.63,end-.04,.045,walnut);
      }
    }
  }
  for(const x of [end,L-end]) {
    const mast=plan(x,W/2);
    for(let k=0;k<6;k++) {
      const q=j=>plan(x+.11*Math.cos(j*Math.PI/3),W/2+.11*Math.sin(j*Math.PI/3));
      strip(q(k),q(k+1),datum+ridge-.34,datum+ridge+7.2,walnut);
    }
    roofFlag(vertex,mast,plan(x+4.62,W/2),datum+ridge+6.94,2.44,light,
      {colors:['#ac352c','#fff3dd'],bands:13,canton:'#2f4267',stars:true});
  }
}
