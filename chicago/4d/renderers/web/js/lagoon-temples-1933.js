/** T-4199. April Sanborn scan 2, Official Guide, and Official View Book,
 * leaves 16, 17 and 23. See docs/RESEARCH/worlds-fairs/1933/TEMPLES.md.
 * All four outlines and overall heights come from the district packet. */
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';

const red='#b62c20', oxblood='#84211b', honey='#edb448', gilt='#ffdb7b';
const jade='#196152', blue='#244e68', ivory='#f6efdd', shadow='#352d29';
const wood='#844127', darkTile='#204e47', tile='#386960';
const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
const centre=pts=>pts.reduce(([x,y],p)=>[x+p[0]/pts.length,y+p[1]/pts.length],[0,0]);
const inset=(pts,t)=>pts.map(p=>mix(p,centre(pts),t));

// Preserve the edge numbers in the plan but draw each face from outside.
function around(pts,visit) {
  const next=i=>pts[(i+1)%pts.length];
  const ccw=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0)>0;
  pts.forEach((p,i)=>ccw ? visit(p,next(i),i) : visit(next(i),p,i));
}

function joinery(datum,api) {
  const {strip,slab,vertex,light}=api;
  const frame=facadeFrame(datum,api);
  function wall(pts,base,height,tint,lid) {
    around(pts,(a,b)=>strip(a,b,datum+base,datum+height,tint));
    if (lid) slab(pts,datum+height,lid);
  }
  function post(p,r,lo,hi,tint,sides=light ? 4:8) {
    const pts=Array.from({length:sides},(_,i)=>{
      const angle=(i+.5)*2*Math.PI/sides;
      return [p[0]+r*Math.cos(angle),p[1]+r*Math.sin(angle)];
    });
    wall(pts,lo,hi,tint,tint);
  }
  // Vertices of the swept eaves have independent heights at every corner.
  function quad(a,b,c,d,tint) {
    for (const [p,h] of [a,b,c,a,c,d]) vertex(p,datum+h,tint);
  }
  return {frame,wall,post,quad};
}

// Front enclosure, Newberry NBY 416953. The diagonal on Sanborn 2
// fixes a plausible frontage. Stop both returns short of the public
// walks. The photographs do not establish the back of the enclosure.
function bendixGate(base,datum,api) {
  const {light,strip,slab,vertex}=api;
  const {frame,post,wall}=joinery(datum,api);
  const east=[1880.38,-2958.48], north=[1865.09,-2946.64];
  const {xy}=frame(east,north);
  const green='#205643', dark='#18382e', rail='#b53322';
  // The clear gap straddles the axis of the north-east stair at 13 m.
  function screen(a,b,count,gate,skipStart=false) {
    const {xy,w}=frame(a,b);
    const pitch=w/count;
    // The top, front and reverse are visible through the open pattern.
    function bar(l,r,bottom,top,d,tint) {
      const pts=[xy(l,d),xy(r,d),xy(r,-d),xy(l,-d)];
      strip(pts[0],pts[1],datum+bottom,datum+top,tint);
      strip(pts[2],pts[3],datum+bottom,datum+top,tint);
      slab(pts,datum+top,tint);
    }
    api.walkEdges(base,[a,b]);
    bar(0,w,-.12,.86,.054,dark);
    bar(0,w,.86,.93,.066,rail);
    bar(0,w,1.4,1.47,.066,rail);
    for (let i=0;i<=count;i++) {
      const x=i*pitch;
      if (i || !skipStart) {
        const r=i===gate ? .136:.1, high=i===gate ? 2.02:1.74;
        const foot=[xy(x-r,r),xy(x+r,r),xy(x+r,-r),xy(x-r,-r)];
        wall(foot,-.12,high,green,green);
        if (!light) wall(inset(foot,.21),high,high+.058,green,jade);
      }
      if (i===count) continue;
      // NBY 415335 shows rectangular openwork on a dark lower panel.
      // The central bar joins reversed pairs of stepped fret ends.
      const cells=light ? 1:3;
      for (let k=0;k<cells;k++) {
        const left=x+.09+(pitch-.18)*k/cells;
        const right=left+(pitch-.18)/cells, mid=(left+right)/2;
        const span=(right-left)*.39;
        bar(mid-span,mid+span,1.143,1.189,.027,rail);
        if (k) bar(left-.023,left+.023,.93,1.4,.03,rail);
        for (const y of [1.018,1.268]) {
          const lo=y<1.1 ? .93:1.189, hi=y<1.1 ? 1.143:1.4;
          bar(mid-.033,mid+.033,lo,hi,.023,rail);
          if (light) continue;
          for (const start of [left,right-span]) bar(start,start+span,y,y+.044,.027,rail);
        }
      }
    }
  }
  screen(east,xy(10.35),4,4);
  screen(xy(15.58),north,2,0);
  screen(east,[1879.55,-2982.5],9,-1,true);
  screen(north,[1855.24,-2946.72],4,-1,true);

  // Estimate the little booth from the two adjacent faces and the
  // flared pyramidal roof. Its use and any lettering are uncertain.
  const x=8.74, d=1.93, apex=xy(x,d), timber='#96683e', trim='#d2a970';
  const corners=r=>[xy(x-r,d),xy(x,d+r),xy(x+r,d),xy(x,d-r)];
  const booth=corners(.95), eaves=corners(1.28);
  api.walkEdges(base,[...booth,booth[0]]);
  wall(booth,-.12,2.32,timber);
  around(booth,(a,b)=>{
    const {panel,w,ledge}=frame(a,b);
    panel(.074,w-.074,1.14,2.18,'#39474b',.021);
    panel(0,w,0,.16,dark,.026);
    if (light) return;
    ledge(.035,w-.035,1.075,1.14,trim,.085,timber);
    panel(.1,w-.1,.27,.94,trim,.018);
    panel(.15,w-.15,.32,.89,timber,.035);
    panel(.06,w-.06,2.18,2.26,trim,.04);
  });
  wall(eaves,2.32,2.405,green);
  around(eaves,(a,b)=>{
    for (const p of [a,b]) vertex(p,datum+2.405,'#d8c1a0');
    vertex(apex,datum+3,'#d8c1a0');
    for (const p of [b,a,apex]) vertex(p,datum+2.32,dark);
  });
  post(apex,.061,2.94,3.16,'#ebbb59',5);
}

function bendix(record,datum,bottom,api) {
  const {frame,wall,post,quad}=joinery(datum,api);
  const {light,slab,vertex}=api;
  const [base,upper]=record.parts;
  bendixGate(base,datum,api);
  // The upper square traces the roof. Leave a continuous walk under
  // its eaves, including behind the posts on the narrowest return.
  const plinth=inset(base.pts,.15), core=inset(upper.pts,.29);
  const h=upper.height_m, floor=4*.3048, beam=floor+16*.3048;
  const peak=h-1.82, collar=base.height_m, spring=collar-2.2;
  // NBY 417363 shows matching frames above the colonnade and on the
  // clerestory. The coloured views (417252, 415910) disagree on the paint.
  // Use existing fair finish pigments for the gilding and the glazing.
  const gold='#ebbb59', glass='#45616b', lacquer='#ce3020', green='#328164';
  function paintedBeam({panel},l,r,y,rise) {
    const mid=(l+r)/2, half=(r-l)*.15;
    panel(l,r,y,y+rise,green,.032);
    panel(mid-half,mid+half,y+.035,y+rise-.035,blue,.056);
    if (light) return;
    panel(mid-half+.04,mid+half-.04,y+.07,y+rise-.07,'#487996',.077);
    for (const x of [l+.13,r-.13]) {
      panel(x-.047,x+.047,y,y+rise,gold,.053);
      panel(x-.068,x+.068,y+.094,y+rise-.094,red,.075);
    }
  }
  const stone='#d3bfa0', straw='#df9332';
  wall(plinth,bottom-datum,floor,stone,'#e1cfb2');
  wall(core,floor,collar,red);
  // Seven intervals round each side give 28 unique red lacquer columns.
  api.walkEdges(base,[...core,core[0]]);
  api.decks.push({id:record.id+':veranda',kind:'terrace',noFall:true,pts:plinth,y:datum+floor});
  around(plinth,(a,b,side)=>{
    const face=frame(a,b), {w,xy,panel,ledge}=face;
    const bay=(w-.72)/7;
    // The painted frieze spans the capitals behind its projecting fascia.
    const c=centre(plinth);
    const p=mix(a,c,.13),q=mix(b,c,.13);
    wall([a,b,q,p],beam,beam+.87,darkTile);
    quad([b,beam],[a,beam],[p,beam],[q,beam],blue);
    // Join the beam to the inner wall above the walk. Looking up from
    // the terrace should reveal a painted soffit, including on the wider
    // return where the outer plan diverges furthest from the inner one.
    const under=(u,depth)=>[mix(mix(q,p,u),mix(core[plinth.indexOf(b)],core[plinth.indexOf(a)],u),depth),beam+.25];
    for (let i=0;i<7;i++) {
      const l=i/7,r=(i+1)/7;
      quad(under(l,0),under(r,0),under(r,1),under(l,1),jade);
      if (!light) {
        const inset=(u,d)=>[under(u,d)[0],beam+.21];
        quad(inset(l+.01,.09),inset(r-.01,.09),inset(r-.01,.91),inset(l+.01,.91),blue);
      }
    }
    panel(0,w,floor-.14,floor,ivory,.035);
    if (!light) panel(0,w,floor-.2,floor-.14,'#a28c70',.024);
    for (let i=0;i<7;i++) {
      const x=.36+i*bay, p=xy(x,-.36);
      post(p,.205,floor,beam+.04,lacquer);
      paintedBeam(face,x+.11,x+bay-.11,beam+.41,.34);
      panel(x+.09,x+bay-.09,beam+.025,beam+.31,green,.036);
      // Sloping shoulders of the two brackets above each opening.
      if (!light) for (const dir of [1,-1]) {
        const root=dir>0 ? x:x+bay;
        const edge=(span,d)=>xy(root+dir*span,d);
        const lo=-.36-.1*dir,hi=-.36+.1*dir;
        api.strip(edge(0,hi),edge(.15,hi),datum+beam-.34,datum+beam,red,
          edge(.5,hi),edge(0,hi));
        api.strip(edge(.15,lo),edge(0,lo),datum+beam-.34,datum+beam,oxblood,
          edge(0,lo),edge(.5,lo));
        quad([edge(.15,hi),beam-.34],[edge(.15,lo),beam-.34],
          [edge(.5,lo),beam],[edge(.5,hi),beam],oxblood);
      }
      api.walkEdges(base,[xy(x-.205,-.36),xy(x+.205,-.36)]);
      if (!light) {
        post(p,.28,floor,floor+.18,ivory);
        ledge(x-.115,x+.115,beam-.035,beam+.76,gold,.097,oxblood);
        panel(x-.068,x+.068,beam+.15,beam+.58,red,.118);
        ledge(x-.21,x+.21,beam+.29,beam+.42,blue,.2,honey);
      }
    }
    panel(0,w,beam+.75,beam+.84,red,.049);
    // The illustrated stair returns lie inside the mapped veranda.
    const left=w*.5-1.38, right=w*.5+1.38, run=.165;
    api.walkEdges(base,[a,xy(left),xy(left,7*run)],[xy(right,7*run),xy(right),b]);
    for (let j=0;j<7;j++) {
      const lo=floor*j/7, hi=floor*(j+1)/7, out=(7-j)*run;
      ledge(left,right,lo,hi,stone,out,ivory);
      if (!light) panel(left,right,hi-.038,hi,ivory,out+.015);
      const pts=[xy(left,out),xy(right,out),xy(right,out-run),xy(left,out-run)];
      api.decks.push({id:record.id+':stair:'+side+':'+j,kind:'step',pts,y:datum+hi});
    }
  });
  around(core,(a,b)=>{
    const {w,xy,panel,ledge}=frame(a,b);
    const bay=w/7;
    for (let i=0;i<7;i++) {
      const x=bay*i;
      post(xy(x),.14,floor,beam,oxblood,4);
      const door=i===3, sill=floor+1.22, head=beam-.49;
      const l=x+.13,r=x+bay-.13, mid=(l+r)*.5;
      if (door) panel(l,r,floor,sill,oxblood,.027);
      else panel(l,r,floor,sill,stone,.027);
      panel(l,r,sill,head,glass,.027);
      if (light) {
        panel(mid-.04,mid+.04,sill,head,red,.059);
        continue;
      }
      // Tall divided panes and the deep weathering over the pale dado.
      ledge(l,r,sill-.115,sill,door ? red:ivory,.121,door ? oxblood:stone);
      for (let j=1;j<=5;j++) {
        const t=l+(r-l)*j/6, rail=sill+(head-sill)*j/6;
        panel(t-.023,t+.023,sill,head,j===3 ? red:gold,.057);
        panel(l,r,rail-.028,rail+.028,j===3 ? gold:blue,.082);
      }
      if (door) {
        ledge(mid-.028,mid+.028,floor,head,red,.138,oxblood);
        for (const t of [mid-.11,mid+.11]) panel(t-.026,t+.026,floor+.82,floor+1.02,gold,.062);
      }
    }
  });

  const clerestory=inset(upper.pts,.15);
  wall(clerestory,spring,collar+.39,red);
  around(clerestory,(a,b)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    const pitch=w/5;
    panel(0,w,spring,spring+.17,gold,.04);
    panel(0,w,spring+1.4,spring+1.5,gold,.06);
    for (let i=0;i<5;i++) {
      const x=pitch*i;
      paintedBeam(face,x,x+pitch,spring+.17,.5);
      paintedBeam(face,x,x+pitch,spring+1.5,.69);
      ledge(x,x+.19,spring+.09,collar+.31,green,.14,jade);
      if (!light) {
        for (let j=1;j<3;j++) {
          const t=x+pitch*j/3;
          panel(t-.041,t+.041,spring+.67,spring+1.4,oxblood,.036);
        }
        ledge(x-.02,x+.21,spring+1.19,spring+1.51,jade,.3,gold);
      }
    }
  });

  // Revolve a section of the corner pendant or the ridge finial.
  function turned(p,y,sides,profile) {
    let ring,h;
    for (const [rise,r,tint] of profile) {
      const rim=Array.from({length:sides},(_,i)=>{
        const angle=2*Math.PI*(i+.5)/sides;
        return [p[0]+r*Math.cos(angle),p[1]+r*Math.sin(angle)];
      });
      if (ring) for (let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        api.strip(ring[i],ring[j],datum+h,datum+y+rise,tint,rim[j],rim[i]);
      }
      ring=rim;
      h=y+rise;
    }
    slab(ring,datum+h,gilt);
  }

  // On the upper deck parallel ribs terminate at the hips (NBY 417363).
  // On the lower deck join each corner directly to the corresponding
  // clerestory post, even where the two surveyed outlines are off centre.
  function roof(outline,eave,high,pointed) {
    const n=light ? 12:pointed ? 80:72, rows=light ? 3:pointed ? 5:3, c=centre(outline);
    around(outline,(a,b)=>{
      const end=p=>pointed ? c:clerestory[outline.indexOf(p)];
      const left=end(a),right=end(b),mid=mix(a,b,.5);
      const rise=t=>eave+(high-eave)*t*(.31+.69*t);
      const hip=t=>rise(t)+.68*(1-t)**(pointed ? 4:2);
      const limit=u=>pointed ? 2*Math.min(u,1-u):1;
      function rib(i,t) {
        const u=i/n, l=mix(a,left,t),r=mix(b,right,t);
        // At the apex a single rib reaches the crown.
        const point=pointed ? [a[0]+(b[0]-a[0])*u+(c[0]-mid[0])*t,
                               a[1]+(b[1]-a[1])*u+(c[1]-mid[1])*t]:mix(l,r,u);
        const sweep=.68*(2*u-1)**4*(pointed ? 1:(1-t)**2);
        const roll=!light && i%2 ? .032*Math.min(1,(limit(u)-t)*15):0;
        return [point,rise(t)+sweep+roll];
      }
      for (let i=0;i<n;i++) {
        const u=i/n, v=(i+1)/n;
        const [l,lh]=rib(i,0), [r,rh]=rib(i+1,0);
        quad([l,lh-.16],[r,rh-.16],[r,rh],[l,lh],light || i%2 ? gold:gilt);
        const t0=limit(u),t1=limit(v);
        for (let j=0;j<rows;j++) {
          const t=j/rows, next=(j+1)/rows;
          if (t>=Math.max(t0,t1)-1e-8) break;
          const p=rib(i,Math.min(t,t0)),q=rib(i+1,Math.min(t,t1));
          const s=rib(i,Math.min(next,t0)),r=rib(i+1,Math.min(next,t1));
          const tone=light || i%2 ? gold:honey;
          // A clipped course ends with one triangle at the diagonal.
          if (t<t1-1e-8) for (const [pt,y] of [p,q,r]) vertex(pt,datum+y,tone);
          if (t<t0-1e-8) for (const [pt,y] of [p,r,s]) vertex(pt,datum+y,tone);
        }
        const seat=pointed ? collar+.34:beam+.84;
        const inside=p=>(pointed ? clerestory:plinth)[outline.indexOf(p)];
        const k=mix(inside(a),inside(b),u),m=mix(inside(a),inside(b),v);
        quad([r,rh-.16],[l,lh-.16],[k,seat],[m,seat],light || i%2 ? darkTile:jade);
      }
      if (light) return;
      // Raised gold hip caps, with a line of small ornaments at the
      // outer ends. The exact forms of the animals remain unresolved.
      const steps=pointed ? 18:5;
      for (const p of [a,b]) {
        const section=t=>{
          const y=hip(t), h=mix(p,end(p),t);
          const near=mix(h,mix(p===a ? b:a,p===a ? right:left,t),.014);
          const pair=[[h,y+.14],[near,y-.099]];
          return p===a ? pair:pair.reverse();
        };
        for (let i=0;i<steps-(pointed ? 1:0);i++) {
          const [l,r]=section(i/steps),[s,t]=section((i+1)/steps);
          quad(l,r,t,s,gold);
        }
      }
      const span=Math.hypot(left[0]-a[0],left[1]-a[1]);
      // Seven small rising silhouettes between the larger end pieces in
      // NBY 415335. Lean each neck toward the tip of its hip.
      for (let i=0;i<9;i++) {
        const t=(.075+.218*i)/span,large=i===8 || i===0;
        const y=hip(t),r=large ? .102:.056;
        const p=mix(a,left,t), q=mix(a,left,t-r/span);
        const lo=y+.045,hi=y+(large ? .49:.319);
        const pts=[[q[0]-r,q[1]],[q[0],q[1]-r],[q[0]+r,q[1]],[q[0],q[1]+r]];
        const foot=pts.map(s=>[p[0]+(s[0]-q[0])*.74,p[1]+(s[1]-q[1])*.74]);
        for (let j=0;j<4;j++) {
          const k=(j+1)%4;
          api.strip(foot[j],foot[k],datum+lo,datum+hi,gold,pts[k],pts[j]);
        }
        slab(pts,datum+hi,gilt);
      }
      const pendant=mix(a,mid,.012);
      turned(pendant,hip(0),5,[[-.85,.022],[-.66,.038,straw],[-.6,.134,gilt],
        [-.43,.058,gold],[-.39,.094,straw],[-.34,.03,gold],[-.1,.03,straw]]);
    });
  }
  roof(base.pts,beam+1.04,spring,false);
  roof(upper.pts,collar+.62,peak,true);
  const c=centre(upper.pts);
  wall(inset(upper.pts,.91),peak-.57,peak+.09,gold,gilt);
  turned(c,peak,light ? 5:10,[[.08,.54],[.22,.36,gold],[.29,.19,straw],
    [.48,.32,gold],[.7,.3,gold],[.84,.21,gilt],[.9,.4,straw],[1.01,.36,gilt],
    [1.07,.16,gold],[1.55,.096,gold],[1.63,.048,straw],[1.71,.084,gilt],[1.82,.022,gold]]);
}

// Garden elevation of the Japanese Pavilion, Official View Book leaf 17.
// The long axis runs east to west. Both gabled wings face the northern court.
function japan(record,datum,bottom,api) {
  const {frame,wall,post,quad}=joinery(datum,api);
  const {light,vertex}=api;
  const [main,east,west]=record.parts;

  function timber(pts,lo,hi,door) {
    wall(pts,lo,hi,ivory);
    around(pts,(a,b,i)=>{
      const {w,panel,ledge}=frame(a,b);
      let bays=Math.max(3,Math.round(w/3.35));
      if (door===i && bays%2===0) bays++;
      const bay=w/bays;
      const sill=Math.max(.24,lo+(lo>0 ? .85:.55));
      const top=hi-.42;
      panel(0,w,Math.max(lo,0),sill-.1,lo>0 ? ivory:'#bc8c63',.025);
      if (lo>0) {
        ledge(0,w,sill-.25,sill,wood,.27);
        ledge(0,w,sill-.85,sill-.68,wood,.25);
      }
      panel(0,w,top,top+.18,wood,.05);
      for (let j=0;j<bays;j++) {
        const x=j*bay;
        const entry=i===door && j===Math.floor(bays/2);
        panel(x+.16,x+bay-.16,entry ? 0:sill,top,entry ? shadow:'#ddd0b0',.04);
        if (light) panel(x,x+.14,lo,hi,wood,.075);
        else {
          ledge(x,x+.205,lo,hi,wood,.11);
          for (let k=1;k<=5;k++) {
            const s=x+k*bay/6;
            panel(s-.03,s+.03,entry ? 0:sill,top,k===3 ? wood:'#f6d495',.058);
          }
          for (const k of [.33,.66]) {
            const y=sill+(top-sill)*k;
            panel(x+.15,x+bay-.15,y,y+.055,wood,.065);
          }
        }
      }
      ledge(0,w,hi-.22,hi,wood,.18,shadow);
    });
  }

  // Both slopes meet at a continuous ridge. Sweep the bargeboards up at
  // the two ends and close each gable with a timber-framed plaster field.
  function gable(pts,lo,hi) {
    const [a,b,c,d]=pts;
    const left=mix(a,d,.5), right=mix(b,c,.5);
    const rise=hi-lo-.42;
    // Timber soffit spans the overhang, with a raised barge at either end.
    quad([a,lo-.22],[b,lo-.22],[c,lo-.22],[d,lo-.22],wood);
    const n=light ? 6:14;
    for (const [l,r,lRidge,rRidge] of [[b,a,right,left],[d,c,left,right]]) {
      const at=(u,t)=>{
        const p=mix(mix(l,r,u),mix(lRidge,rRidge,u),t);
        return [p,lo+rise*(.7*t+.3*t*t)+.27*Math.abs(2*u-1)**6];
      };
      for (let i=0;i<n;i++) {
        const u=i/n,v=(i+1)/n;
        for (let j=0;j<3;j++) {
          const f=j/3,g=(j+1)/3;
          quad(at(u,f),at(v,f),at(v,g),at(u,g),i%2 ? tile:'#33665b');
        }
        const [p,y]=at(u,0),[q,z]=at(v,0);
        quad([p,lo-.22],[q,lo-.22],[q,z-.14],[p,y-.14],wood);
        quad([p,y-.14],[q,z-.14],[q,z],[p,y],darkTile);
        const [s,sy]=at(u,1),[t,ty]=at(v,1);
        quad([s,sy],[t,ty],[t,ty+.14],[s,sy+.14],darkTile);
      }
    }
    for (const [p,q,r] of [[a,d,left],[c,b,right]]) {
      const y=datum+lo+.27;
      vertex(p,y,ivory);vertex(q,y,ivory);vertex(r,y+rise,ivory);
      const {w,panel,xy}=frame(p,q);
      panel(0,w,lo-.1,lo+.48,wood,.05);
      for (const side of [0,w]) {
        const start=xy(side,.06),end=xy(w*.5,.06);
        const [l,r]=side===0 ? [[start,lo],[end,lo+rise]] : [[end,lo+rise],[start,lo]];
        quad(l,r,[r[0],r[1]+.27],[l[0],l[1]+.27],wood);
      }
      if (!light) panel(w*.5-.1,w*.5+.1,lo+.47,lo+rise,wood,.055);
      post(r,.15,hi-.47,hi,honey,5);
      if (!light) {
        for (const side of [-1,1]) {
          const start=xy(w*.5,.1),end=xy(w*.5+side*.42,.1);
          const [l,r]=side===1 ? [[start,hi-.55],[end,hi-.12]] : [[end,hi-.12],[start,hi-.55]];
          quad(l,r,[r[0],r[1]+.12],[l[0],l[1]+.12],honey);
        }
      }
    }
  }

  function porch(a,b,at,width,depth,base,rise) {
    const {w,xy,panel}=frame(a,b);
    const x=w*at;
    const n=light ? 8:16;
    const curve=t=>base+rise*Math.cos(t*Math.PI/2)**3;
    for (let i=0;i<n;i++) {
      const t=2*i/n-1, next=2*(i+1)/n-1;
      const l=x+t*width*.5, r=x+next*width*.5;
      const lo=curve(t),hi=curve(next);
      const p=xy(l,depth),q=xy(r,depth);
      quad([p,lo],[q,hi],[xy(r),hi+.52],[xy(l),lo+.52],darkTile);
      quad([p,lo-.21],[q,hi-.21],[q,hi],[p,lo],honey);
      quad([q,base-.42],[p,base-.42],[xy(l),base-.42],[xy(r),base-.42],wood);
      quad([p,base-.42],[q,base-.42],[q,hi-.21],[p,lo-.21],wood);
    }
    for (const side of [-1,1]) {
      const p=xy(x+side*width*.36,depth*.87);
      post(p,.13,0,base-.25,wood);
      if (!light) post(p,.17,base-.62,base-.43,honey);
    }
    panel(x-width*.27,x+width*.27,0,base-.38,shadow,.12);
  }

  const lower=inset(main.pts,.11),upper=inset(main.pts,.23);
  const h=main.height_m;
  timber(lower,bottom-datum,4.07,0);
  timber(upper,4.2,7.68);
  around(main.pts,(a,b,i)=>{
    const p=mix(a,centre(main.pts),.25),q=mix(b,centre(main.pts),.25);
    api.strip(a,b,datum+3.85,datum+4.75,darkTile,q,p);
    api.strip(a,b,datum+3.66,datum+3.85,wood);
    if (i===0) {
      const {w,xy}=frame(a,b);
      const l=w*.5-2.55,r=w*.5+2.55;
      gable([xy(l,-2),xy(l,-5),xy(r,-5),xy(r,-2)],7.83,9.48);
    }
  });
  gable(inset(main.pts,.135),7.42,h);
  porch(lower[1],lower[0],.5,5.5,.96,3.48,1);

  const p=west.pts,e=east.pts;
  const eastWing=[e[3],e[0],e[1],e[2]];
  const westWing=[p[5],p[0],mix(p[4],p[3],.5),p[4]];
  const link=[p[1],p[2],p[3],westWing[2]];
  for (const [shape,height] of [[eastWing,east.height_m],[westWing,west.height_m]]) {
    const skin=inset(shape,.13);
    timber(skin,bottom-datum,4.9,0);
    // Reorder each plan to put its long edges along the roof ridge.
    gable([shape[1],shape[2],shape[3],shape[0]],4.61,height);
    porch(skin[1],skin[0],.5,4.45,1.74,3.31,.9);
  }
  wall(link,bottom-datum,4.45,ivory,darkTile);
  const bridge=frame(link[1],link[0]);
  bridge.panel(0,bridge.w,.78,3.62,wood,.06);
  for (let x=.25;x<bridge.w-1;x+=1.6) bridge.panel(x,x+1.26,1.02,3.43,'#b5b9aa',.095);
}

// The two faces of the hall come from different views. The drive entrance
// has a red screen. The lagoon side has a shallow court and high windows.
// T-4655. The 1933 boardwalk view (Newberry 415152) shows two flights. Keep
// their openings independent of the low return at the carillon. The
// Sanborn TERRACE follows the long diagonal wall up to the chapel.
function gardenTerrace(record,datum,bottom,api,top) {
  const [hall,,rotunda,tower]=record.parts;
  const {frame,wall,post,quad}=joinery(datum,api);
  const {walkEdges,slab,strip,decks,light}=api;
  const wing=frame(hall.pts[3],hall.pts[2]);
  // u runs south-east from the bend, v towards the lagoon.
  const p=(u,v)=>wing.xy(wing.w-u,v);
  const iron='#343d3b',shell='#f6eddf',paving='#c6bba9',riser='#938976';
  const width=2.55,turn=2.45,centreDoor=wing.w*.38;
  const left=centreDoor-1.9,right=centreDoor+1.9;
  const a=p(wing.w-2,0),b=p(wing.w-2,width),c=p(turn,width);
  const d=p(turn,11.65),t=tower.pts,r=rotunda.pts;
  const floor=[hall.pts[2],a,b,c,d,t[11],t[10],t[9],t[8],t[7],
    r[3],r[2],r[1],r[0],r[11]];
  function deck(name,pts,h,kind='step') {
    slab(pts,datum+h,paving);
    decks.push({id:record.id+':garden:'+name,kind,pts,y:datum+h,noFall:true});
  }
  deck('terrace',floor,top,'terrace');
  // walkEdges replaces the solid footprint with walls. Retain the
  // complete building perimeter, including the back and the drive.
  walkEdges(hall,[...hall.pts,hall.pts[0]]);

  function guard(from,to) {
    const {w,xy}=frame(from,to);
    const {ledge}=frame(xy(0,-.075),xy(w,-.075));
    walkEdges(hall,[from,to]);
    strip(from,to,bottom,datum+top,shell);
    const count=Math.ceil(w/1.8);
    for(let j=0;j<=count;j++)
      post(xy(.035+(w-.07)*j/count,-.056),.034,top,top+.91,iron,4);
    for(const h of light?[.36,.88]:[.22,.44,.66,.88])
      ledge(0,w,top+h,top+h+.037,iron,.037);
  }
  guard(a,b);
  guard(b,p(right,width));
  guard(p(left,width),c);
  guard(c,p(turn,4.95));
  guard(p(turn,9.25),d);
  guard(d,t[11]);
  // Both lagoon photographs put a continuous pale return behind
  // the doors. Close the plan gap behind the landing, keeping the
  // center of the tower used by the night lights and the photo pose.
  const h=datum+hall.height_m;
  strip(t[7],r[3],bottom,h,shell);
  strip(r[4],t[6],bottom,h,shell);
  slab([t[7],r[3],r[4],t[6]],h,hall.roof);
  walkEdges(hall,[t[7],r[3]],[r[4],t[6]]);

  // Paired dark tufts above the capped posts in Newberry 415152.
  for(const v of [4.56,9.64]) {
    const pt=p(turn-.19,v);
    post(pt,.18,top,top+.94,shell);
    post(pt,.22,top+.94,top+1,ivory);
    post(pt,.14,top+1,top+1.09,'#996348');
    post(pt,.204,top+1.09,top+1.18,'#b5805f');
    for(const j of [-1,0,1]) {
      post(p(turn-.19+j*.04,v+j*.115),.146,top+1.14,
        top+(j===0?1.43:1.34),j===0?'#3b5b2d':'#486635');
    }
    walkEdges(hall,[p(turn-.32,v-.14),p(turn-.32,v+.14)]);
  }

  // The two pale cheek walls step down at the intermediate landing.
  // Nine treads plus the terrace give ten rises. The rendering and
  // collision planes share the same edges at each riser.
  function stairs(from,to,name) {
    const {w,xy}=frame(from,to);
    const mid=w/2, step=.29,landing=.76,run=8*step+landing;
    const back=i=>i*step+(i>4?landing-step:0);
    const y=i=>top*(10-i)/10;
    for(let i=0;i<10;i++) {
      const u=back(i);
      strip(xy(0,u),xy(w,u),i===9?bottom:datum+y(i+1),datum+y(i),riser);
      if(i===9)break;
      const v=back(i+1);
      deck(name+':'+i,[xy(0,u),xy(0,v),xy(w,v),xy(w,u)],y(i+1));
    }
    for(const [x,outer] of [[0,-.21],[w,w+.21]]) {
      for(const [lo,hi,h] of [[0,run/2,top],[run/2,run,y(5)]]) {
        wall([xy(x,lo),xy(x,hi),xy(outer,hi),xy(outer,lo)],
          bottom-datum,h+.06,shell,ivory);
      }
      // The guard turns down over the upper cheek at the landing.
      const from=xy((x+outer)/2),to=xy((x+outer)/2,run/2-.1);
      const rail=frame(from,to);
      const z=top+.06;
      for(const dh of light?[.38,.82]:[.2,.41,.62,.83]) {
        rail.ledge(0,rail.w,z+dh,z+dh+.035,iron,.033);
      }
      post(rail.xy(.02,.016),.031,z,top+.94,iron,4);
      post(rail.xy(rail.w-.015,.016),.031,z,top+.94,iron,4);
      walkEdges(hall,[xy(x),xy(x,run)]);
    }
    walkEdges(hall,[xy(mid),xy(mid,run)]);
    // The center handrail levels off where the two flights meet.
    const z=i=>y(i)+.85;
    for(const i of [0,4,5,9])
      post(xy(mid,back(i)),.033,y(i+1),z(i),iron);
    const sides=light?4:8;
    const section=i=>Array.from({length:sides},(_,j)=>{
      const a=(j+.5)*Math.PI*2/sides;
      return [xy(mid+.033*Math.cos(a),back(i)),z(i)+.033*Math.sin(a)];
    });
    for(const [i,j] of [[0,4],[4,5],[5,9]]) {
      const s=section(i),e=section(j);
      for(let k=0;k<sides;k++)quad(s[k],s[(k+1)%sides],e[(k+1)%sides],e[k],iron);
    }
  }
  stairs(p(turn,4.95),p(turn,9.25),'tower');
  stairs(p(right,width),p(left,width),'wing');
}

function religion(record,datum,bottom,api) {
  const {frame,wall}=joinery(datum,api);
  const {light,vertex}=api;
  const [hall,chapel,rotunda,tower]=record.parts;
  const white='#fff7e7', glass='#42616d';
  const base=bottom-datum, low=hall.height_m;
  const floor=1.55;
  gardenTerrace(record,datum,bottom,api,floor);
  function lancet(f,x,w,lo,hi) {
    const y=hi-w;
    f.panel(x-w*.5,x+w*.5,lo,y,glass,.059);
    vertex(f.xy(x-w*.5,.059),datum+y,glass);
    vertex(f.xy(x+w*.5,.059),datum+y,glass);
    vertex(f.xy(x,.059),datum+hi,glass);
    if (light) return;
    f.panel(x-.028,x+.028,lo,y,shadow,.069);
    for (let z=lo+.65;z<y;z+=.75) f.panel(x-w*.5,x+w*.5,z,z+.035,blue,.078);
  }
  function ribbon(f,a,b,y) {
    f.panel(a,b,y,y+1.02,glass,.05);
    f.ledge(a,b,y-.1,y,'#aea48f',.11);
    if (light) return;
    const n=Math.ceil((b-a)/1.26);
    for (let i=0;i<n;i++) {
      const x=a+(b-a)*i/n;
      f.panel(x,x+.075,y,y+1.02,shadow,.08);
      f.panel(x+.115,x+(b-a)/n-.08,y+.49,y+.94,'#9bb6b7',.081);
    }
  }
  // Newberry 417028 and 415785. Cut the portal out of the diagonal
  // wall. Each successive tooth has a return and a visible soffit.
  function portal(f) {
    const {w,xy,panel,ledge}=f;
    const mid=w/2, half=1.9, depth=.84, spring=4.33, head=5.8;
    const bronze='#483930', reveal='#998970';
    const left=mid-half, right=mid+half;
    panel(0,left,base,low,white,0);
    panel(right,w,base,low,white,0);
    panel(left,right,head,low,white,0);
    panel(left,right,base,head,shadow,-depth);
    api.slab([xy(left),xy(right),xy(right,-depth),xy(left,-depth)],datum,'#baad9b');
    function soffit(a,b,y) {
      api.strip(xy(a,-depth),xy(b,-depth),datum+y,datum+y,reveal,xy(b),xy(a));
    }
    const steps=6, rise=(head-spring)/steps, run=.15;
    for (const side of [-1,1]) {
      for (let j=0;j<=steps;j++) {
        const x=mid+side*(half-j*run), y=spring+j*rise;
        const a=xy(x), b=xy(x,-depth);
        api.strip(side<0?a:b,side<0?b:a,datum+(j?y-rise:base),datum+y,reveal);
        if (j===steps) break;
        const l=x-(side>0?run:0);
        panel(l,l+run,y,head,white,0);
        soffit(l,l+run,y);
      }
      const u=mid+side*(half+.33);
      ledge(u-.29,u+.29,base,4.46,white,.22,ivory);
      ledge(u-.36,u+.36,4.46,4.61,ivory,.39,reveal);
      for (let i=-2;i<=2;i++) {
        const v=u+.114*i, h=7.94-.38*Math.abs(i);
        ledge(v-.057,v+.057,4.61,h,white,.37-.063*Math.abs(i),ivory);
      }
      const x=mid+side*.72;
      panel(x-.68,x+.68,0,1.97,glass,-.81);
      if (!light) {
        panel(x-.68,x+.68,.06,.24,bronze,-.78);
        panel(x-.032,x+.032,.24,1.97,bronze,-.76);
        panel(x-.075,x+.075,.88,1.14,honey,-.74);
      }
    }
    soffit(mid-1,mid+1,head);
    // Keep the glazing behind the stepped masonry. Abstract the leaded
    // lights without introducing a figurative panel.
    panel(left+.02,right-.02,2.86,head,'#857059',-.82);
    for (const dx of [-1,-.5,0,.5,1])
      panel(mid+dx-.028,mid+dx+.028,2.86,head,bronze,-.765);
    for (const z of [3.4,4.12,4.84,5.56])
      panel(left+.02,right-.02,z,z+.05,bronze,-.74);
    if (!light) {
      for (const side of [-1,1]) {
        const x=mid+side*.25;
        for (const [y,tint] of [[3.05,honey],[3.78,'#a94931'],[4.5,gilt],[5.22,'#779aa2']]) {
          for (const [dx,dz] of [[0,-.28],[.19,0],[0,.28],[0,.28],[-.19,0],[0,-.28]])
            vertex(xy(x+dx,-.79),datum+y+dz,tint);
        }
      }
    }
    // A deep, two-line fascia projects over the shadowed door leaves.
    const front=.085;
    const board=frame(xy(0,-depth),xy(w,-depth));
    board.ledge(mid-1.59,mid+1.59,1.97,2.86,'#c4ac83',front+depth,bronze);
    panel(mid-1.5,mid+1.5,2.05,2.78,ivory,front+.015);
    if (!light) {
      const word=signWriter(datum,api);
      const style={inlay:true,depth:front+.04,glyphs:{X:[[[.06,0],[.84,1]],[[.06,1],[.84,0]]]}};
      word(f,'RIGHTEOUSNESS',mid-1.15,2.46,.17,bronze,style);
      word(f,'EXALTETH A NATION',mid-1.34,2.18,.17,bronze,{...style,advance:.94});
    }
  }
  api.slab(hall.pts,datum+low,hall.roof);
  around(hall.pts,(a,b,i)=>{
    const f=frame(a,b),{w,ledge,panel}=f;
    if (i===5) return portal(f);
    panel(0,w,base,low,white,0);
    ledge(0,w,low-.21,low,ivory,.12);
    if (i===6) {
      // Guide plate after p. 66. Four proud stiles extend above three
      // red panels. The clerestory occupies the next bay to the right.
      const x=w*.29, pitch=2.26, stop=x+3*pitch;
      for (const z of [low-.72,low-2.14]) {
        panel(0,x,z,z+.17,red,.045);
        panel(stop,stop+1.9,z,z+.17,red,.045);
      }
      panel(x,stop,0,2.54,'#364c56',.06);
      ledge(x-.14,stop+.14,2.54,2.68,'#453a31',.39);
      for (let j=0;j<3;j++) {
        const mid=x+(j+.5)*pitch;
        ledge(mid-pitch*.5,mid+pitch*.5,2.68,low,red,.22,oxblood);
        // Dark inset squares are legible, their devices are not.
        panel(mid-.44,mid+.44,4.59,5.58,oxblood,.24);
        panel(mid-.37,mid+.37,4.66,5.51,'#a8271e',.26);
        for (const side of [-1,1]) {
          const u=mid+.54*side;
          panel(u-.51,u+.51,.19,2.43,glass,.079);
          if (light) continue;
          panel(u-.51,u+.51,1.95,2.43,'#617c83',.091);
          panel(u-.51,u+.51,1.9,1.95,'#453a31',.096);
          const pull=mid+.14*side;
          ledge(pull-.024,pull+.024,.87,1.26,'#c89c4e',.17);
        }
      }
      for (let j=0;j<=3;j++) {
        const u=x+j*pitch;
        ledge(u-.103,u+.103,2.68,low+.37,oxblood,.38,red);
        panel(u-.061,u+.061,2.69,low+.37,'#bf3225',.4);
        panel(u-.06,u+.06,0,2.54,'#453a31',.11);
      }
      ribbon(f,stop+3.2,w-4.65,4.72);
      // Newberry 415785 has a dark shade over this window.
      ledge(stop+3,w-4.45,5.74,5.86,'#453a31',.62,shadow);
      for (const u of [w-2.45,w-1.55]) lancet(f,u,.42,1.14,2.32);
      ledge(w-2.78,w-1.22,1.04,1.14,ivory,.13,'#aea48f');
    } else if (i===1) ribbon(f,11.6,w-1.7,4.44);
    else if (i===2 || i===4) {
      // T-4602: three low pairs beyond the drive portal, then a shallow
      // pier, in Newberry 415785. The portal is at the wall's zero end.
      if (i===4) {
        for (const x of [3.8,9.7,15.6]) {
          for (const shift of [-.47,.47]) lancet(f,x+shift,.43,1.14,2.32);
          ledge(x-.78,x+.78,1.04,1.14,ivory,.13,'#aea48f');
        }
        ledge(18.6,19.5,base,low+.2,white,.2,ivory);
      }
      const n=i===2 ? 13:5;
      const length=i===2 ? w-4:Math.min(w*.45,23);
      const first=i===2 ? 2:w-length-2;
      for (let j=0;j<n;j++) {
        const x=first+j*length/n;
        ribbon(f,x,x+length/n-.22,i===2 ? low-1.55:4);
      }
      // The east doors open onto the raised garden walk.
      const sill=i===2?floor:0;
      const x=i===2 ? w*.62:Math.max(w*.4,22.4);
      panel(x-1.5,x+1.5,sill,sill+2.95,shadow,.03);
      for (const side of [-1,1]) {
        const u=x+side*.72;
        panel(u-.66,u+.66,sill+.06,sill+2.82,blue,.05);
        panel(u-.44,u+.44,sill+1.1,sill+2.55,glass,.07);
        if (!light) panel(u-side*.52-.04,u-side*.52+.04,sill+.95,sill+1.25,honey,.1);
        ledge(x+side*1.6-.12,x+side*1.6+.12,sill,sill+3.07,ivory,.16);
      }
      ledge(x-2,x+2,sill+2.95,sill+3.19,i===2?shadow:red,.85,i===2?'#453a31':oxblood);
    }
  });
  wall(chapel.pts,base,chapel.height_m,white,'#b9ad94');
  around(chapel.pts,(a,b,i)=>{
    if (i===4) return;
    const f=frame(a,b);
    if (i===2) {
      f.panel(f.w*.3,f.w*.7,0,3.93,shadow,.025);
      f.ledge(f.w*.28,f.w*.72,3.93,4.2,ivory,.54);
    }
    for (const t of [.43,.57]) lancet(f,f.w*t,.47,5.23,7.76);
  });
  // The east photographs put a dark entrance between two ribbed
  // uprights just south of the tower. Use the nearest mapped return.
  const cap=rotunda.height_m;
  api.slab(rotunda.pts,datum+cap,rotunda.roof);
  around(rotunda.pts,(a,b,i)=>{
    const {w,panel,ledge,xy}=frame(a,b);
    if (i!==0) {
      panel(0,w,base,cap,white,0);
      return;
    }
    panel(0,.26,base,cap,white,0);
    panel(w-.26,w,base,cap,white,0);
    panel(.26,w-.26,5.02,cap,white,0);
    panel(.26,w-.26,floor,5.02,shadow,-.38);
    api.strip(xy(.26),xy(.26,-.38),datum+floor,datum+5.02,'#917f6a');
    api.strip(xy(w-.26,-.38),xy(w-.26),datum+floor,datum+5.02,'#917f6a');
    api.strip(xy(.26,-.38),xy(w-.26,-.38),datum+5.02,datum+5.02,shadow,xy(w-.26),xy(.26));
    api.slab([xy(.26),xy(w-.26),xy(w-.26,-.38),xy(.26,-.38)],datum+floor,ivory);
    for (const x of [.13,w-.13]) {
      ledge(x-.11,x+.11,4.72,6.58,'#51433a',.14);
      for (const j of [-1,0,1])
        ledge(x+.071*j-.023,x+.071*j+.023,4.79,6.58,ivory,.23);
      ledge(x-.14,x+.14,4.65,4.76,ivory,.28);
    }
    if (light) return;
    for (const x of [w*.32,w*.68]) {
      panel(x-.42,x+.42,floor+.14,floor+2.49,'#32424b',-.35);
      panel(x-.42,x+.42,floor+2.56,4.93,'#394d57',-.35);
      const pull=x<w/2?w/2-.09:w/2+.09;
      panel(pull-.023,pull+.023,floor+.89,floor+1.29,honey,-.31);
    }
  });
  const [x,n]=centre(tower.pts);
  const square=r=>[[x-r,n-r],[x+r,n-r],[x+r,n+r],[x-r,n+r]];
  const h=tower.height_m, shaft=65*.3048, crown=shaft-2.79;
  // The photographed east front (Newberry 417071, 415152) has a
  // dark, continuous glazed band and pale parapet below the shaft.
  wall(tower.pts,base,low,white);
  around(tower.pts,(a,b)=>{
    const {w,panel,ledge}=frame(a,b);
    panel(0,w,2.72,4.85,shadow,.035);
    ledge(.01,w-.01,2.59,2.72,ivory,.13);
    ledge(0,w,4.85,5.10,'#47382e',.23,shadow);
    panel(.085,w-.085,2.8,4.76,glass,.055);
    if (!light) {
      panel(.085,w-.085,4.21,4.76,'#617c83',.068);
      panel(.085,w-.085,4.15,4.21,blue,.08);
      panel(w*.5-.035,w*.5+.035,2.8,4.76,blue,.09);
      ledge(.01,.085,2.72,4.85,'#594938',.12);
    }
  });
  // Keep the traced axis and the two published tower heights. The
  // lantern's dark seams are much narrower than the illuminated blades
  // in Scacheri's photograph. Each corner band turns the corner once.
  const r=2.67, shaftPlan=square(r);
  wall(shaftPlan,low,shaft,white,ivory);
  // Close the projecting corners over the rounded ground floor.
  const [sw,se,ne,nw]=shaftPlan;
  api.strip(nw,ne,datum+low,datum+low,'#a7a393',se,sw);
  around(shaftPlan,(a,b)=>{
    const f=frame(a,b);
    for (const t of [.389,.611]) {
      const u=f.w*t;
      lancet(f,u,.355,low+1.1,crown-1.83);
      f.ledge(u-.23,u+.23,low+.98,low+1.1,ivory,.11);
    }
    for (let j=0;j<3;j++) {
      const z=crown-.82+j*.33;
      const band=[f.xy(-.37,.37),f.xy(.72,.37),f.xy(.72),
        f.xy(0),f.xy(0,-.72),f.xy(-.37,-.72)];
      wall(band,z,z+.145,oxblood,red);
      for (const [p,q,u,v] of [[0,1,2,3],[0,3,4,5]])
        api.strip(band[v],band[u],datum+z,datum+z,oxblood,band[q],band[p]);
    }
    f.panel(0,f.w,crown,shaft,'#726a5f',.04);
    for (let j=0;j<8;j++) {
      const x=j*f.w/8;
      f.ledge(x+.042,x+f.w/8-.042,crown,shaft,ivory,.165,'#a7a393');
    }
  });
  // The three stages of the pinnacle taper to a thin dark silhouette
  // above the lit lantern at night. The guide plate supplies the red.
  for (const [r,s,t] of [[1.06,0,.45],[.55,.45,.66],[.16,.66,1]]) {
    const y=shaft+(h-shaft)*s, top=shaft+(h-shaft)*t;
    const pts=square(r);
    wall(pts,y,top,red,oxblood);
    if (r>.3) around(pts,(a,b)=>frame(a,b).ledge(r-.085,r+.085,y,top,oxblood,.1));
  }
}

// View Book leaf 23, inset. The porch spans about 420 of 740 image
// units across the drive front. Its lower wings have corner windows.
// The plan fixes the outer limits. Setbacks and the back are estimates.
function monitor(record,datum,bottom,api) {
  const {frame,wall}=joinery(datum,api);
  const {pts,height_m:h}=record.parts[0];
  const [a,b,c,d]=pts, base=bottom-datum;
  const stone='#f4e3bb', shade='#d5b176', bronze='#453a31', brass='#c89c4e';
  const cap='#74563a', plinth='#57473b', roof='#9e977e';
  const at=(u,v)=>mix(mix(a,d,u),mix(b,c,u),v);
  const rect=(l,r,v,j)=>[at(l,v),at(r,v),at(r,j),at(l,j)];
  const left=.22, right=.78, step=.067, back=.21;
  const [nw,sw]=[at(0,step),at(1,step)];
  const wingTop=h-.84, head=h-.45;
  const outline=[nw,at(left,step),at(left,back),at(right,back),at(right,step),sw,c,b];
  wall(outline,base,.32,plinth);
  wall(outline,.32,wingTop-.09,stone);
  wall(outline,wingTop-.09,wingTop,cap,roof);

  // The cap stands above both lower roofs. Its soffit shades the
  // gold wall and dark central door visible between the two blades.
  const porch=rect(left,right,0,back);
  api.strip(porch[2],porch[3],datum+wingTop,datum+head,stone);
  wall(porch,head,h-.08,stone);
  wall(porch,h-.08,h,cap,roof);
  api.strip(porch[3],porch[2],datum+head,datum+head,'#ad8046',porch[1],porch[0]);
  wall(porch,base,.11,plinth,'#746557');
  const inside=frame(porch[3],porch[2]), mid=inside.w*.5;
  inside.panel(0,inside.w,.11,head,shade,.025);
  inside.panel(0,inside.w,1.9,head,'#99703e',.04);
  inside.ledge(mid-1.06,mid+1.06,.11,head-.47,bronze,.13);
  for (const x of [mid-.49,mid+.49]) {
    inside.panel(x-.45,x+.45,.29,2.49,'#364c56',.15);
    inside.panel(x-.45,x+.45,2.59,head-.59,'#3c5461',.15);
    if (!api.light) {
      inside.panel(x-.45,x+.45,.11,.29,brass,.16);
      const pull=mid+(x-mid)*.3;
      inside.ledge(pull-.024,pull+.024,.95,1.38,brass,.23);
    }
  }
  for (const u of [left,right-.02])
    wall(rect(u,u+.02,0,back),.11,head,stone);
  for (const u of [left+(right-left)/3,right-(right-left)/3]) {
    wall(rect(u-.01,u+.01,.006,.05),.11,head,ivory);
    if (!api.light) for (const x of [u-.01,u+.008])
      wall(rect(x,x+.002,.001,.006),.11,head,cap);
  }

  // Six lights stacked vertically. The bars continue across the
  // corner post. The side walls also have separate windows farther back.
  const lo=.73, hi=3.63, pitch=(hi-lo)/6;
  function sash(p,q) {
    const f=frame(p,q), w=f.w;
    f.panel(0,w,lo,hi,'#617c83',.026);
    for (let i=0;i<=6;i++) {
      const y=lo+pitch*i;
      if (i<6 && !api.light)
        f.panel(.04,w-.04,y+.02,y+pitch-.02,i<3?'#567188':'#738e9c',.038);
      f.panel(0,w,y-.026,y+.026,bronze,.06);
    }
    for (const x of [0,w-.054]) f.panel(x,x+.054,lo-.03,hi+.03,bronze,.075);
    if (!api.light) f.ledge(0,w,lo-.094,lo-.03,cap,.1);
  }
  // Miter the two vertical rails at each turn.
  const face=frame(nw,sw), north=frame(b,nw);
  for (const [p,q] of [[face.xy(face.w,.075),frame(sw,c).xy(0,.075)],
      [north.xy(north.w,.075),face.xy(0,.075)]])
    api.strip(p,q,datum+lo-.03,datum+hi+.03,bronze);
  sash(nw,mix(nw,sw,.07));
  sash(mix(nw,sw,.93),sw);
  for (const [p,q,reverse] of [[sw,c,false],[b,nw,true]]) {
    const bay=(u,v)=>sash(mix(p,q,reverse?1-v:u),mix(p,q,reverse?1-u:v));
    bay(0,.105);
    bay(.27,.46);
    bay(.73,.87);
  }
  for (const t of [.2,.5,.8]) sash(mix(c,b,t-.082),mix(c,b,t+.082));
}

export function drawTemple(record,datum,bottom,api) {
  switch (record.id) {
    case 'chinese_lama_temple': return bendix(record,datum,bottom,api);
    case 'japanese_pavilion': return japan(record,datum,bottom,api);
    case 'hall_of_religion': return religion(record,datum,bottom,api);
    case 'christian_science_pavilion': return monitor(record,datum,bottom,api);
  }
}
