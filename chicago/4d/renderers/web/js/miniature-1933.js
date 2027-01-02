import { ShapeUtils, Vector2 } from 'three';
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { drawFairFingerpost } from './fair-directions-1933.js';

// Sanborn image 3 groups the miniature village in irregular rows. The tower
// heights are mapped. See MINIATURE.md for the tentative location of The Tavern.
const ash='#e8d4af', cream='#f7ebd6', wood='#50372d', dark='#342827';
const slate='#58565d', copper='#764432', pane='#53626a', shade='#28242a';
const roofs=[slate,'#98563c','#80503d','#586366'];
const render=[ash,'#dbb685',cream,'#d6b09a','#f1ddb8'];
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
const center=p=>p.reduce(([e,n],[x,y])=>[e+x/p.length,n+y/p.length],[0,0]);

export function drawMiniature(record,datum,bottom,api) {
  const {strip,vertex,slab,peak,light}=api, frame=facadeFrame(datum,api);
  const word=signWriter(datum,{vertex,light:true});
  const at=y=>datum+y;
  const point=(p,y,c)=>vertex(p,at(y),c);
  const edge=(pts,i)=>frame(pts[(i+1)%pts.length],pts[i]); // Clockwise traces.
  const inset=(ring,c,k)=>ring.map(p=>mix(c,p,k));
  function band(ring,lo,hi,c,top=ring) {
    ring.forEach((p,i)=>{
      const j=(i+1)%ring.length;
      strip(p,ring[j],at(lo),at(hi),c,top[j],top[i]);
    });
  }
  function diagonal(f,x,y,u,v,w,c=wood,d=.078) {
    const {xy}=f;
    const l=Math.hypot(u-x,v-y), a=(y-v)*w/(2*l), b=(u-x)*w/(2*l);
    const quad=[[x-a,y-b],[u-a,v-b],[u+a,v+b],[x+a,y+b]];
    for(const i of [0,1,2,0,2,3]) point(xy(quad[i][0],d),quad[i][1],c);
  }
  function sash(f,x,w,y,h,glazing=pane) {
    const {panel}=f;
    panel(x-w/2-.055,x+w/2+.055,y-.06,y+h+.06,dark,.062);
    panel(x-w/2,x+w/2,y,y+h,glazing,.072);
    panel(x-.023,x+.023,y,y+h,wood,.087);
    if(light) return;
    panel(x-w/2,x+w/2,y+h*.58,y+h*.58+.039,wood,.085);
    panel(x-w/2-.09,x+w/2+.09,y-.086,y-.02,cream,.094);
    if(glazing!==pane) {
      for(const d of [-.25,.25]) panel(x+d*w-.012,x+d*w+.012,y,y+h,wood,.081);
      for(const t of [.18,.38,.78]) panel(x-w/2,x+w/2,y+h*t,y+h*t+.021,wood,.081);
    }
  }
  // A pair of sloping roof planes over a narrow front, with both gables closed.
  function roof(f,x0,x1,depth,eave,high,wall,tiles) {
    const {xy}=f, m=(x0+x1)/2;
    const a=xy(x0,.14), b=xy(x1,.14), t=xy(m,.14);
    const l=xy(x0,-depth), r=xy(x1,-depth), s=xy(m,-depth);
    point(a,eave,wall); point(b,eave,wall); point(t,high,wall);
    point(r,eave,wall); point(l,eave,wall); point(s,high,wall);
    strip(l,a,at(eave),at(high),tiles,t,s);
    strip(b,r,at(eave),at(high),tiles,s,t);
    diagonal(f,x0,eave,m,high,.098,wood,.163);
    diagonal(f,m,high,x1,eave,.098,wood,.163);
  }
  function houses(f,start,n,depth,y,h,seed) {
    const {w,panel,ledge}=f, pitch=(w-start)/n;
    for(let i=0;i<n;i++) {
      const j=i+seed, a=start+i*pitch, b=a+pitch, x=(a+b)*.5;
      const tint=render[j%render.length], top=h-((j*3)%5)*.115;
      panel(a,b,.04,y,tint,.012);
      roof(f,a,b,depth,y,top,tint,roofs[j%4]);
      ledge(a,b,y-.12,y+.03,wood,.174);
      panel(a+.03,a+.135,0,y,wood,.048);
      panel(b-.135,b-.03,0,y,wood,.048);
      const entry=(j%2===0?-.24:.24)*pitch;
      const door=Math.min(2.07,y-.29);
      panel(x+entry-.39,x+entry+.39,0,door,shade,.044);
      if(!light) {
        panel(x+entry-.32,x+entry+.32,.04,door-.05,wood,.057);
        panel(x+entry-.25,x+entry+.25,door-.63,door-.11,pane,.074);
      }
      const cx=x-entry*.79, glass=Math.min(pitch*.28,1.85);
      sash(f,cx,glass,.62,Math.min(1.16,y-.94),j%3===1 ? '#919891' : pane);
      if(!light && j%2) {
        const c=j%3 ? '#4c655e' : copper;
        for(const side of [-1,1]) {
          const u=cx+side*(glass*.5+.235);
          panel(u-.14,u+.14,.6,Math.min(1.82,y-.29),c,.047);
          for(const v of [.7,Math.min(1.64,y-.43)]) panel(u-.12,u+.12,v,v+.055,dark,.059);
        }
      }
      if(y>3) {
        panel(a,b,2.14,2.27,wood,.068);
        for(const s of [-1,1]) {
          sash(f,x+s*.18*pitch,pitch*.21,2.52,.83,'#959b90');
          panel(x+s*.34*pitch-.05,x+s*.34*pitch+.05,2.23,y,wood,.082);
          diagonal(f,x+s*.34*pitch,2.26,x+s*.47*pitch,y-.14,.1);
        }
        panel(x-.065,x+.065,2.25,y,wood,.069);
      }
      const count=pitch>5 ? 3 : 1;
      for(let k=0;k<count;k++) {
        const u=x+pitch*(k-(count-1)/2)*.18;
        panel(u-.19,u+.19,y+.13,y+.13+(top-y)*.22,dark,.176);
      }
      if(!light && top-y>1.2) {
        panel(x-.055,x+.055,y+(top-y)*.55,top-.07,wood,.172);
        panel(x-pitch*.26,x+pitch*.26,y+(top-y)*.49,y+(top-y)*.54,wood,.174);
      }
    }
  }

  // T-4885. Kaufmann & Fabry (kf_miniature_1933) show pale round
  // tabletops and dark folding chairs to either side of the counter.
  // The groups and sizes are estimates, kept on the paved court apron.
  function cafe({xy}) {
    const iron='#413937', enamel='#f4ebcf', slat='#835b42';
    const chair = (x,z,angle) => {
      const sn=Math.sin(angle), cs=Math.cos(angle);
      const local=(u,v)=>xy(x+u*cs+v*sn,z-u*sn+v*cs);
      // The side frames cross below the seat. Give each rail a square
      // section so it stays visible when seen from the front.
      for(const s of [-1,1]) {
        const u=s*.204;
        for(const k of [-1,1]) {
          const rise=k===1?.941:.535, foot=.202*k, tip=k===1?-.254:.178;
          const section=v=>[local(u-.015,v+.036),local(u+.015,v+.036),
            local(u+.015,v),local(u-.015,v)];
          band(section(foot),.07,rise,iron,section(tip));
        }
      }
      const seat=[local(-.19,.18),local(.19,.18),local(.19,-.18),local(-.19,-.18)];
      band(seat,.493,.531,slat);
      slab(seat,at(.531),slat);
      const back=frame(local(-.201,-.23),local(.201,-.23));
      back.ledge(0,.402,.829,.951,slat,.029);
      strip(local(.201,-.23),local(-.201,-.23),at(.829),at(.951),slat);
      if(!light) strip(local(-.204,.2),local(.204,.2),at(.169),at(.2),iron);
    };
    for(const [x,z,a] of [[-.24,1.07,.27],[7.81,1.14,-.41],[9.7,1.02,.16]]) {
      const sides=light?8:12;
      const rim=Array.from({length:sides},(_,j)=>{
        const t=j*2*Math.PI/sides;
        return xy(x+.436*Math.sin(t),z+.436*Math.cos(t));
      });
      slab(rim,at(.826),enamel);
      band(rim,.779,.826,'#c8bda6');
      for(const u of [-.19,.19]) {
        for(const k of [-1,1]) {
          const brace=frame(xy(x-.302,z+u),xy(x+.302,z+u));
          diagonal(brace,.302+k*.28,.067,.302-k*.25,.783,.038,iron,0);
          diagonal(brace,.302-k*.25,.783,.302+k*.28,.067,.038,iron,0);
        }
      }
      for(const k of [-1,1]) chair(x+k*.65*Math.cos(a),z+k*.65*Math.sin(a),-a-k*Math.PI/2);
    }
    // The round flowering shrub on the left stands in a tapered tub.
    const bush=xy(1.11,1.21);
    const rim=Array.from({length:8},(_,j)=>xy(1.11+.255*Math.sin(j*Math.PI/4),1.21+.255*Math.cos(j*Math.PI/4)));
    band(inset(rim,bush,.76),.071,.41,copper,rim);
    band(inset(rim,bush,1.07),.36,.425,wood);
    // Break up the crown with small clumps and flecks of blossom.
    const foliage=inset(rim,bush,1.27);
    band(rim,.41,.639,'#3f552b',foliage);
    peak(foliage,at(.639),bush,at(.871),'#61713b');
    for(let i=0;i<9;i++) {
      const a=i*2.4, r=.33*Math.sqrt(i/9), h=.779-.17*r+.034*Math.sin(i*5);
      const x=1.11+r*Math.cos(a),z=1.21+r*Math.sin(a);
      const leaves=Array.from({length:5},(_,j)=>{
        const t=a+j*2*Math.PI/5;
        return xy(x+.149*Math.sin(t),z+.149*Math.cos(t));
      });
      const stem=xy(x,z);
      const crown=inset(leaves,stem,.77), green=i%2?'#42612f':'#6c803f';
      band(leaves,h-.11,h+.052,green,crown);
      peak(crown,at(h+.052),stem,at(h+.108),'#708444');
      peak([...leaves].reverse(),at(h-.11),stem,at(h-.237),'#394c2d');
      if(!light || i%2) for(const j of [1,3]) {
        const p=mix(crown[j],crown[j+1],.42);
        const petals=Array.from({length:5},(_,k)=>{
          const t=.4*Math.PI*k+j;
          return [p[0]-.046*Math.sin(t),p[1]+.046*Math.cos(t)];
        });
        peak(petals,at(h+.046),p,at(h+.109),j===1?cream:'#dda981');
      }
    }
    // The district index keeps the mapped part. Close its perimeter and
    // the ends of the two table groups, leaving the counter face open.
    const part=record.parts[2], p=part.pts;
    api.walkEdges(part,[...p,p[0]],
      [xy(0,0),xy(-1.23,.45),xy(-1.23,1.6),xy(1.56,1.66),xy(1.56,0)],
      [xy(6.79,0),xy(6.79,1.72),xy(8.57,1.72),xy(10.71,1.43),xy(10.71,0)]);
  }

  // Kaufmann & Fabry's tavern view shows a clipped gable flanked by
  // faceted window bays. Both bays project above the ground-floor counter.
  function tavern(f,width,h) {
    const {xy,panel,ledge}=f, m=width/2, y=3.76;
    cafe(f);
    panel(0,width,0,y,cream,.011);
    panel(0,width,0,2.18,shade,.026);
    // The light grille at the left end, timber brackets and shallow
    // serving sill are legible in the print. The display is conjectural.
    for(let i=0;i<6;i++) panel(.12+i*.17,.148+i*.17,.28,1.66,ash,.075);
    for(const y of [.66,1.11,1.54]) panel(.08,1.05,y,y+.032,ash,.073);
    ledge(1.16,m+.09,0,.954,'#614336',.29);
    ledge(1.1,m+.17,.954,1.026,wood,.402);
    ledge(1.1,m+.17,1.026,1.05,ash,.408);
    ledge(1.4,2.09,.49,.845,ash,.301);
    panel(1.55,1.94,.567,.763,dark,.313);
    if(!light) {
      for(let i=0;i<6;i++) {
        const u=1.56+i*.326;
        panel(u-.053,u+.053,1.05,1.26+.064*(i%3),'#816652',.099);
        panel(u-.024,u+.024,1.26+.064*(i%3),1.36+.064*(i%3),ash,.099);
      }
      for(let i=1;i<11;i++) panel(1.19+i*.22,1.204+i*.22,.14,.94,wood,.295);
      ledge(1.17,m+.1,.082,.147,wood,.316);
    }
    for(const x of [1.16,m+.12,width-.11]) ledge(x-.09,x+.09,0,2.08,wood,.275);
    for(const x of [1.16,m+.12,width-.11]) {
      for(const side of [-1,1]) diagonal(f,x,1.34,x+side*.436,2.09,.106,wood,.28);
    }
    // Recessed timber reveal at the right. The print shows a bright
    // opening under canvas, but its depth and use are unresolved.
    for(const x of [4.37,6.39]) ledge(x-.08,x+.08,0,2.043,wood,.182);
    ledge(4.45,6.31,.07,.14,ash,.227);
    panel(4.46,6.3,.14,1.995,'#484139',.032);
    for(const x of [4.55,6.21]) {
      ledge(x-.075,x+.075,.14,2,wood,.102);
      panel(x-.05,x+.05,.26,1.87,pane,.114);
    }
    // Sloped canvas and short scalloped valances just under the right
    // bay and at the next counter. Keep the lettering above unobscured.
    for (const [l,r] of [[4.47,6.28],[7.53,9.12]]) {
      const lo=xy(l,.83), hi=xy(r,.83), a=xy(l,.07), b=xy(r,.07);
      strip(lo,hi,at(1.876),at(2.049),cream,b,a);
      strip(hi,lo,at(1.876),at(2.049),ash,a,b);
      panel(l,r,1.81,1.876,cream,.83);
      const w=(r-l)/12;
      const pieces=light?2:4;
      for(let i=0;i<12;i++) {
        const u=l+i*w;
        for(let k=0;k<pieces;k++) {
          const edge=t=>point(xy(u+t*w,.83),1.81-.048*Math.sin(t*Math.PI),cream);
          point(xy(u+w*.5,.83),1.81,cream); edge(k/pieces); edge((k+1)/pieces);
        }
      }
    }
    ledge(0,width,2.04,2.12,dark,.28);
    // Official Pictures, top plate on n29. Small plain capitals flank
    // a blackletter title. The right-hand legend takes more of the board.
    panel(1.65,width-1.65,2.11,2.39,'#211e1b',.069);
    for (const x of [m-1.048,m+.836])
      panel(x-.014,x+.014,2.15,2.34,cream,.098);
    word(f,'GRILL',m-1.802,2.179,.126,cream,{width:.637,gap:.026,depth:.109});
    word(f,'RESTAURANT',m+.925,2.188,.093,cream,{width:1.036,gap:.016,depth:.109});

    // A painted wordmark with broken curves, broad downstrokes, and
    // diamond terminals. Coordinates below are tenths of a cap height.
    function ink(x,pts) {
      const path=pts.map(([u,v])=>new Vector2(u,v));
      for (const tri of ShapeUtils.triangulateShape(path,[])) for (const k of tri) {
        const p=path[k];
        point(xy(m-.87+(x+p.x)*.0217,.104),2.143+p.y*.0218,cream);
      }
    }
    function capitalT(x) {
      ink(x,[[0,8.33],[1,9.74],[2.94,10],[6.82,9.37],[9.08,9.46],
        [7.94,8.16],[6,7.96],[2,8.62]]);
      ink(x,[[4.4,7.83],[2.5,5.94],[2.37,3.67],[3.38,1.95],[5.24,1.23],
        [7.19,1.47],[8.46,2.48],[8.68,2.1],[7.29,.56],[5.25,-.1],
        [2.61,.26],[.57,2.15],[.04,4.36],[.85,6.4],[2.67,7.69]]);
      ink(x,[[4.12,4.23],[4.12,7.26],[6.12,8.4],[6.12,4.14],[3.59,2.58],[3.18,3.02]]);
    }
    function stem(x) {
      ink(x,[[0,6.52],[1.31,7.57],[2.33,6.81],[2.33,1.55],[2.96,1.04],
        [1.63,0],[.36,.86],[.36,6.01]]);
    }
    function arch(x) {
      ink(x,[[1.86,5.31],[4.68,7.52],[6.25,6.53],[6.25,1.91],[6.95,1.27],
        [5.46,0],[4.26,.97],[4.26,5.52],[3.59,5.93],[2.06,4.64]]);
    }
    function smallE(x) {
      ink(x,[[.19,5.33],[3.96,7.51],[6.1,4.81],[2.09,2.49],[3.86,1.53],
        [5.81,2.52],[6.12,2.13],[3,0],[.12,1.39],[.12,1.88],[2.18,3.42],
        [3.82,4.54],[2.28,6.13],[2.28,3.79],[.19,2.38]]);
    }
    capitalT(0);
    ink(10,[[0,9.1],[2.32,10.12],[2.32,1.56],[2.96,.97],[1.58,0],[.34,.74],[.34,8.67]]);
    arch(10);
    smallE(17.91);
    capitalT(27);
    ink(37,[[.22,5.56],[3.52,7.52],[5.32,6.94],[6.4,7.37],[6.4,1.68],
      [7.02,1.12],[5.71,.06],[4.43,1.02],[4.43,5.96],[2.36,6.54],[2.36,1.77],
      [3.12,1.24],[4.03,1.81],[4.33,1.36],[2.06,.01],[.22,1.16]]);
    ink(44.22,[[0,6.39],[1.39,7.52],[2.59,6.53],[2.59,1.76],[4.65,1.09],[4.65,5.96],
      [3.86,6.51],[5.25,7.53],[6.57,6.42],[6.57,1.82],[3.32,0],[.66,1.17],[.66,5.92]]);
    smallE(51.73);
    stem(58.34);
    ink(58.34,[[1.83,5.76],[3.97,7.5],[5.12,6.77],[6.25,6.96],
      [5.08,5.17],[3.11,5.76],[1.94,4.99]]);
    stem(64.87);
    arch(64.87);
    ledge(0,width,y-.096,y+.023,wood,.145);
    for(const height of [2.39,2.87]) panel(0,width,height,height+.088,wood,.051);
    for(const x of [m-.78,m,m+.78]) panel(x-.048,x+.048,2.38,y,wood,.064);
    for(const x of [m-.78,m]) {
      diagonal(f,x,2.4,x+.78,y,.086);
      diagonal(f,x,y,x+.78,2.4,.086);
    }
    for(const side of [-1,1]) sash(f,m+side*1.19,.68,2.93,.67,'#b4b5a5');
    const e=h-.155, t=1.57, r=.82;
    // The central front terminates in a short straight ridge at the top.
    strip(xy(m-t,.077),xy(m+t,.077),at(y),at(e),cream,xy(m+r,.077),xy(m-r,.077));
    strip(xy(0,-7.14),xy(0),at(y),at(e),slate,xy(m-r,.077),xy(m-r,-7.14));
    strip(xy(width),xy(width,-7.14),at(y),at(e),slate,xy(m+r,-7.14),xy(m+r,.077));
    strip(xy(width,-7.14),xy(0,-7.14),at(y),at(e),ash,xy(m-r,-7.14),xy(m+r,-7.14));
    slab([xy(m-r,.077),xy(m+r,.077),xy(m+r,-7.14),xy(m-r,-7.14)],at(e),slate);
    // Close the low end of each sloping cheek behind the turrets.
    for(const s of [-1,1]) {
      const a=xy(m+s*t,.077), b=xy(m+s*m), c=xy(m+s*r,.077);
      point(s>0?a:b,y,slate); point(s>0?b:a,y,slate); point(c,e,slate);
      diagonal(f,m+s*t,y,m+s*r,e,.089,wood,.135);
      diagonal(f,m+s*.78,y,m+s*1.13,y+.7,.066,wood,.125);
    }
    panel(m-r,m+r,e-.12,e,wood,.118);
    const g=frame(xy(m-t,.08),xy(m+t,.08));
    for(const s of [-1,1]) sash(g,t+s*.346,.61,4.03,.86,'#b8b6a7');
    panel(m-.81,m+.81,3.879,3.955,wood,.179);
    for(const x of [m-.71,m,m+.71]) panel(x-.048,x+.048,y,e,wood,.181);

    for(const x of [.77,width-.77]) {
      const c=xy(x,.085);
      const bay=Array.from({length:8},(_,i)=>{
        const a=(2*i+1)*Math.PI/8;
        return xy(x+.904*Math.cos(a),.085-.904*Math.sin(a));
      });
      band(bay,2.08,3.91,cream);
      slab(bay,at(2.08),dark);
      for (const h0 of [2.08,2.34,2.83,3.82]) {
        const rim=inset(bay,c,h0===3.82?1.12:1.062);
        band(rim,h0,h0+.09,wood);
        slab(rim,at(h0+.09),dark);
      }
      for(let j=x<m ? 3 : 4;j<(x<m ? 7 : 8);j++) {
        const b=frame(bay[j],bay[(j+1)%8]);
        b.panel(0,.08,2.18,3.9,dark,.048);
        sash(b,b.w*.5,b.w-.135,2.98,.76,'#afbac0');
        if (!light) {
          b.ledge(.015,b.w-.015,2.77,2.925,wood,.131);
          for(let k=0;k<5;k++) {
            const u=.084+.13*k;
            b.panel(u-.054,u+.054,2.91,2.962+.021*((j+k)%3),['#596b3a','#a25539','#536036'][k%3],.119);
          }
        }
      }
      const brim=inset(bay,c,1.12);
      peak(brim,at(3.91),c,at(h),slate);
      if (!light) for(let k=1;k<9;k++) {
        const a=k/9, b=a+.017;
        band(inset(brim,c,1-a+.028),3.91+a*(h-3.91),3.91+b*(h-3.91),
          '#484044',inset(brim,c,1-b+.028));
      }
    }
  }

  // The southward Midway view suggests a gabled tower nearest the lake
  // and a lantern over a hipped roof on the drive. The sheet gives heights.
  function tower(p,h,lake) {
    const c=center(p), wall=h*(lake ? .717 : .596);
    if(!lake) {
      // The plan includes the foot of the tower. COP1184 shows a narrower
      // upper stage behind the gate. The lantern stays at the mapped 48 ft.
      const stage=inset(p,c,.66);
      band([...p].reverse(),3.85,4.14,copper,[...stage].reverse());
      band([...stage].reverse(),4.14,wall,ash);
      p=stage;
    }
    const rim=inset(p,c,1.055).reverse();
    band(rim,wall-.2,wall,wood);
    slab(rim,at(wall),dark);
    for(let i=0;i<4;i++) {
      const f=edge(p,i), {w,panel}=f;
      if(!lake) {
        for (const u of [w*.26,w*.74]) sash(f,u,w*.41,wall-1.12,.69,shade);
        panel(0,w,wall-2.13,wall-2.03,wood,.09);
        panel(w/2-.18,w/2+.18,wall-3.96,wall-2.73,shade,.032);
        if(i===2||i===3) legend(f,'MIDGET VILLAGE',w/2,wall-1.83,w-.24,.44,.055);
        continue;
      }
      const n=3;
      for(let k=0;k<n;k++) {
        const x=(k+.5)*w/n;
        sash(f,x,.71,wall-1.33,.82,shade);
        if(k%2===1) panel(x-.19,x+.19,wall-3.51,wall-2.55,pane,.053);
      }
      panel(0,w,wall-1.66,wall-1.51,copper,.062);
    }
    if(lake) {
      const f=edge(p,0);
      roof(f,0,f.w,8.38,wall,h,ash,slate);
      for(const j of [0,2]) {
        const g=edge(p,j), x=g.w/2;
        g.panel(x-.32,x+.32,wall+.29,wall+1.4,shade,.174);
      }
      return;
    }
    const base=inset(p,c,.24).reverse(), cone=inset(p,c,.315).reverse();
    band(rim,wall,11.98,'#a14b32',base);
    slab(base,at(11.98),wood);
    for(let k=0;k<4;k++) {
      const f=frame(base[k],base[(k+1)%4]);
      for(const x of [.111,f.w-.111]) f.ledge(x-.108,x+.108,11.98,13.26,wood,.126);
    }
    band(cone,13.25,13.46,wood);
    peak(cone,at(13.46),c,at(h),copper);
  }

  // The street gable visible beyond Flying Turns in the southward view
  // is provisionally placed on the broad gallery beside the village.
  function gallery(f,y,h) {
    const {w,panel,ledge}=f, x=w/2;
    roof(f,0,w,13.4,y,h,cream,copper);
    panel(0,w,0,y,cream,.015);
    panel(.28,w-.28,.86,y-.42,shade,.047);
    ledge(0,w,.78,.94,wood,.23);
    ledge(0,w,y-.46,y-.31,wood,.22);
    for(let i=0;i<=4;i++) {
      const a=.22+i*(w-.44)/4;
      ledge(a-.11,a+.11,0,y,wood,.12);
    }
    panel(0,w,y-.1,y+.08,wood,.166);
    for(const d of [-1,1]) {
      diagonal(f,x,y,x+d*1.9,y+1.87,.12,wood,.183);
      panel(x+d*1.9-.07,x+d*1.9+.07,y,y+2.49,wood,.178);
      panel(x+d*3.3-.07,x+d*3.3+.07,y,y+1.46,wood,.178);
      const g=frame(f.xy(0,.14),f.xy(w,.14));
      sash(g,x+d*.58,.69,y+2.11,.79);
    }
    panel(x-.078,x+.078,y,h,wood,.19);
    panel(x-2.7,x+2.7,y+1.84,y+1.99,wood,.188);
  }

  // Card COP1184, Newberry 416634. The historical lettering appears only on
  // the photographed elevations. The place name in the guide UI stays neutral.
  const title=signWriter(datum,{vertex,light});
  function legend(f,label,x,y,w,h,depth) {
    title(f,label,x-w/2,y,h,dark,{depth,width:w,gap:w*.151/label.length,radius:.075});
  }

  function portal(f) {
    const {xy,panel,ledge,w}=f, x=14.07, pale='#dac8a9', stone='#bda786';
    const gate=3.54, spring=1.58, half=1.22, crown=2.92;
    const merlons=(a,b,y,n)=>{
      const pitch=(b-a)/n;
      for(let i=0;i<n;i++) {
        const u=a+(i+.5)*pitch, h=pitch*.29;
        if(light) panel(u-h,u+h,y,y+.25,pale,.15);
        else {
          ledge(u-h,u+h,y,y+.22,stone,.12);
          ledge(u-h-.026,u+h+.026,y+.22,y+.27,ash,.16);
        }
      }
    };
    function ashlar(a,b,top) {
      ledge(a,b,0,top,stone,.026);
      if(!light) {
        const tints=['#b49d86','#cbbb9f','#d0c0a6','#baa586','#c3b393'];
        for(let i=0;i<Math.floor(top/.27);i++) {
          let u=a,j=0;
          while(u+.08<b) {
            const v=Math.min(b,u+(j===0&&i%2 ? .38 : .71)+.09*Math.sin(j+i*5));
            panel(u+.009,v-.009,i*.27,i*.27+.256,tints[Math.floor(Math.abs(Math.sin(i*15.41+j*42.9+a))*271)%5],.033+.004*((j*5+i*3)%4));
            u=v; j++;
          }
        }
      }
      ledge(a,b,top-.17,top-.05,wood,.1);
      ledge(a,b,top-.08,top,ash,.17);
      merlons(a,b,top,Math.round((b-a)/.58));
    }
    frame(xy(w),xy(0)).ledge(0,w,2.13,3.35,stone,.35);
    ashlar(0,x-gate,3.36);
    ashlar(x-gate,x+gate,4.29);
    ashlar(x+gate,w,3.36);

    // Pointed opening and radiating voussoirs. Each side is a separate arc.
    panel(x-1.36,x+1.36,0,spring,wood,.077);
    panel(x-half,x+half,0,spring,shade,.081);
    for(const side of [-1,1]) {
      const radius=((crown-spring)**2+half**2)/(2*half);
      const sweep=Math.acos((radius-half)/radius);
      const arc=(r,t,c,d)=>point(xy(x+side*(half-radius+r*Math.cos(t)),d),spring+r*Math.sin(t),c);
      for(let j=0;j<9;j++) {
        const a=(side>0?j:j+1)*sweep/9, b=a+side*sweep/9;
        point(xy(x,.081),spring,shade);
        arc(radius,a,shade,.081); arc(radius,b,shade,.081);
        const c=j%2 ? pale : stone;
        arc(radius,a,c,.126); arc(radius+.139,a,c,.126); arc(radius+.139,b,c,.126);
        arc(radius,a,c,.126); arc(radius+.139,b,c,.126); arc(radius,b,c,.126);
      }
      const mid=x+side*(half+.07);
      ledge(mid-.07,mid+.07,0,spring,pale,.123);
    }
    const plank=(u,r,y,h)=>ledge(u-r,u+r,y,y+h,wood,.136);
    plank(x,2.46,3.14,.06);
    ledge(x-2.43,x+2.43,3.2,3.985,pale,.135);
    legend(f,'THE MIDGET VILLAGE',x,3.54,4.49,.315,.191);
    ledge(x-1.52,x+1.52,3.258,3.283,wood,.142);
    // The smaller line is not legible in either card.
    plank(x,2.46,3.985,.08);
    for(const u of [3.84,4.82,w-4.82,w-3.84]) {
      sash(f,u,.50,1.93,.78,shade);
      ledge(u-.30,u+.30,1.82,1.97,wood,.20);
    }
    // The smaller stepped entrance on the left sits beneath the parapet.
    const door=7.27;
    panel(door-.85,door+.85,0,2.02,dark,.102);
    for(const side of [-1,1]) {
      const a=door+side*.39;
      panel(a-.36,a+.36,.07,1.93,wood,.115);
      panel(a-.28,a+.28,.79,1.82,shade,.119);
      if(!light) {
        plank(door+side*.095,.022,.81,.26);
        ledge(a-.19,a+.19,.19,.64,dark,.128);
        ledge(a-.02,a+.02,.79,1.82,wood,.13);
      }
      plank(door+side*.88,.044,0,2.10);
      plank(door+side*.55,.36,2.02,.082);
      plank(door+side*.24,.043,2.10,.42);
    }
    plank(door,.28,2.52,.085);

    function turret(u,end) {
      const sections=light?8:16;
      const disk=(r,n=sections)=>Array.from({length:n},(_,i)=>{
        const a=i*Math.PI*2/n;
        return xy(u+r*Math.cos(a),-.07-r*Math.sin(a));
      });
      const shoulder=end?4.38:5.51, foot=end ? .74 : 1.02;
      const sill=disk(foot,8), shaft=disk(foot*.74);
      band(disk(foot*.70,8),0,1.78,stone);
      band(disk(foot*.70,8),1.78,2.08,pale,sill);
      band(sill,2.08,4.03,pale);
      // Individual stone courses turn the exposed facets, stopping at the wall.
      if(!light) for(let i=4;i<8;i++) {
        const g=frame(sill[i],sill[(i+1)%8]);
        for(let j=0;j<7;j++) {
          const a=2.09+j*.272, split=(j+i)%2===0?g.w*.48:g.w;
          g.panel(.009,split-.009,a,a+.255,(i+j*7)%3===1?stone:'#c5b08e',.006);
          if(split<g.w) g.panel(split+.009,g.w-.009,a,a+.255,'#baa78f',.006);
        }
      }
      band(sill,4.03,4.12,wood);
      band(sill,4.12,4.32,copper,disk(foot*.74,8));
      slab(sill,at(4.12),copper);
      band(shaft,4.32,shoulder,ash);
      panel(u-.14,u+.14,3.55,3.79,shade,foot-.042);
      if(!end) {
        for(const side of [-1,0,1]) {
          const a=(side+1.5)*Math.PI/4, b=a+Math.PI/4;
          const edge=t=>xy(u+foot*.74*Math.cos(t),-.07+foot*.74*Math.sin(t));
          const win=frame(edge(b),edge(a));
          win.panel(win.w*.28,win.w*.72,5.03,5.37,shade,.071);
        }
        panel(u-.15,u+.15,.54,1.49,shade,foot*.7-.022);
      }
      // Flared eaves, tapering domes and knobs seen against the sky.
      const profile=end ? [[.95,0],[.34,.96],[.42,1.12],[.39,1.30],[.12,1.65],[.08,1.94]]
        : [[1.02,0],[.85,.14],[.71,.36],[.66,.85],[.49,1.12],[.11,1.42],[.17,1.52],[.12,1.68],[.07,1.82]];
      let last=disk(profile[0][0]);
      band(disk(foot*.74),shoulder-.12,shoulder,wood,last);
      slab(last,at(shoulder),wood);
      for(let i=1;i<profile.length;i++) {
        const [r,y]=profile[i], next=disk(r);
        band(last,shoulder+profile[i-1][1],shoulder+y,i===1||r<.15?wood:copper,next);
        last=next;
      }
      slab(last,at(shoulder+profile.at(-1)[1]),wood);
    }
    turret(1.55,true);
    turret(x-gate,false);
    turret(x+gate,false);
  }

  for (const [i,{pts,height_m:h}] of record.parts.entries()) {
    const y=[2.53,h*.717,3.76,3.27,2.04,2.16,h*.596][i];
    for(let j=0;j<pts.length;j++) {
      const f=edge(pts,j), {w,panel}=f;
      strip(pts[(j+1)%pts.length],pts[j],bottom,at(i===6?3.85:y),render[i%5]);
      if(i===1 || i===6 || (i===2 && j===2) || (i===3 && j===2)) continue;
      if((i===0 && [3,5,6].includes(j)) || (i===4 && j===2) || (i===5 && [3,4].includes(j))) continue;
      const n=Math.round(w/3.85);
      for(let k=0;k<n;k++) {
        const x=(k+.5)*w/n;
        if(k%4===0) panel(x-.47,x+.47,0,Math.min(2,y-.18),shade,.055);
        else sash(f,x,.8,.72,.89);
      }
      panel(0,w,.12,.23,wood,.047);
      panel(0,w,y-.14,y,wood,.056);
    }
    // Backing closes the court's splayed corners below the individual roofs.
    if(i!==1 && i!==6) slab(pts,at(y),slate);
    if(i===1 || i===6) tower(pts,h,i===1);
    if(i===0) {
      houses(edge(pts,3),0,2,5.8,y,h,2);
      houses(edge(pts,5),0,5,5.68,y,h,1);
      houses(edge(pts,6),0,2,4.98,y,h,3);
    }
    if(i===2) {
      const f=edge(pts,2);
      tavern(f,7.4,h);
      houses(f,7.4,3,7.14,y,h,1);
    }
    if(i===3) gallery(edge(pts,2),y,h);
    if(i===4) houses(edge(pts,2),0,2,6.83,y,h,3);
    if(i===5) {
      houses(edge(pts,3),1.26,7,3.35,y,h,1);
      portal(edge(pts,4));
    }
  }

  // Newberry 415868 shows the post beyond the right turret, two boards
  // pointing north and four south. Only FIRE ALARM is legible. The other
  // destinations and the position on the verge are inferred from the
  // Midway itinerary (1933 Official Guide, pp. 217–218) and the mapped paths.
  drawFairFingerpost(datum,api,[2233.90,-4450.20],[
    {bearing:351,boards:[
      {label:'FLYING TURNS'},
      null,
      {label:'23 ST ENTRANCE'},
    ]},
    {bearing:171,boards:[
      {label:'31 ST ENTRANCE'},
      {label:'FIRE ALARM',dark:true},
      {label:'FORT DEARBORN'},
      {label:'HOME AND INDUSTRIAL',below:'ARTS GROUP'},
    ]},
  ]);
}
