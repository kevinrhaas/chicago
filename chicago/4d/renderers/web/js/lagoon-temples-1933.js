/** T-4199. April Sanborn scan 2, Official Guide, and Official View Book,
 * leaves 16, 17 and 23. See docs/RESEARCH/worlds-fairs/1933/TEMPLES.md.
 * All four outlines and overall heights come from the district packet. */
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
function religion(record,datum,bottom,api) {
  const {frame,wall}=joinery(datum,api);
  const {light,vertex}=api;
  const [hall,chapel,rotunda,tower]=record.parts;
  const white='#fff7e7', gold='#cf873e', glass='#42616d';
  const base=bottom-datum, low=hall.height_m;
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
  wall(hall.pts,base,low,white,hall.roof);
  around(hall.pts,(a,b,i)=>{
    const f=frame(a,b),{w,ledge,panel}=f;
    ledge(0,w,low-.21,low,ivory,.12);
    if (i===6) {
      // Nearly blank assembly hall, with three red suspended panels
      // directly above the dark glazed entrance.
      for (const z of [low-.72,low-2.14]) panel(0,w,z,z+.17,red,.045);
      const x=w*.34;
      panel(x,x+9,0,3.08,glass,.06);
      for (let j=0;j<3;j++) {
        const start=x+j*3;
        panel(start,start+.14,0,3.08,blue,.1);
        ledge(start,start+3,3.08,low,red,.24,oxblood);
        ledge(start,start+.23,3.08,low,oxblood,.38,red);
      }
    } else if (i===5) {
      // Dark arched entrance on the drive, Kaufmann & Fabry panorama.
      const mid=w/2, r=1.68;
      panel(mid-r,mid+r,0,3.88,shadow,.05);
      const edge=t=>[f.xy(mid-r*Math.cos(t),.05),datum+3.88+1.97*Math.sin(t)];
      for (let j=0;j<10;j++) {
        const [p,y]=edge(j*Math.PI/10),[q,z]=edge((j+1)*Math.PI/10);
        vertex(f.xy(mid,.05),datum+3.88,shadow);
        vertex(q,z,shadow);
        vertex(p,y,shadow);
      }
      panel(mid-1.4,mid+1.4,0,2.68,glass,.07);
      panel(mid-.05,mid+.05,0,2.68,ivory,.09);
      ledge(mid-2.1,mid+2.1,2.68,2.89,ivory,.94);
    } else if (i===1) ribbon(f,1.5,w*.6,4.44);
    else if (i===2 || i===4) {
      const n=i===2 ? 13:5;
      const length=i===2 ? w-4:Math.min(w*.45,23);
      const first=i===2 ? 2:w-length-2;
      for (let j=0;j<n;j++) {
        const x=first+j*length/n;
        ribbon(f,x,x+length/n-.22,i===2 ? low-1.55:4);
      }
      const x=i===2 ? w*.62:w*.4;
      panel(x-1.5,x+1.5,0,2.95,blue,.04);
      ledge(x-2,x+2,2.95,3.19,red,.85,oxblood);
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
  wall(rotunda.pts,base,rotunda.height_m,red,rotunda.roof);
  around(rotunda.pts,(a,b)=>{
    const {w,panel}=frame(a,b);
    panel(0,w,rotunda.height_m-.62,rotunda.height_m-.34,oxblood,.05);
  });
  const [x,n]=centre(tower.pts);
  const square=r=>[[x-r,n-r],[x+r,n-r],[x+r,n+r],[x-r,n+r]];
  const h=tower.height_m, shaft=65*.3048, crown=shaft-3.25;
  wall(tower.pts,base,low,white,ivory);
  around(tower.pts,(a,b)=>{
    const {w,panel}=frame(a,b);
    panel(.11,w-.11,.96,3.38,glass,.048);
    panel(0,w,3.42,5.86,gold,.038);
    if (!light) {
      panel(.13,w-.13,3.66,5.56,'#e6ac67',.045);
      panel(.13,w-.13,4.85,4.94,gold,.051);
      panel(w*.5-.035,w*.5+.035,.96,3.38,blue,.059);
    }
  });
  // The upper shaft is square in the photograph on p. 147, above the
  // round footprint drawn on the April plan. Three fins turn each corner.
  const shaftPlan=square(2.48);
  wall(shaftPlan,low,shaft,white,ivory);
  around(shaftPlan,(a,b)=>{
    const f=frame(a,b);
    for (const t of [.35,.65]) lancet(f,f.w*t,.58,low+.42,crown-.84);
    for (let j=0;j<3;j++) {
      const z=crown-.58+j*.3;
      for (const x of [-.33,f.w-1]) f.ledge(x,x+1.33,z,z+.17,oxblood,.33,oxblood);
    }
    f.panel(0,f.w,crown+.34,shaft,'#726a5f',.04);
    for (let j=0;j<8;j++) {
      const x=j*f.w/8;
      f.ledge(x,x+.38,crown+.34,shaft,ivory,.145,'#a7a393');
    }
  });
  // The view book shows a scarlet, stepped pinnacle above the louvres.
  for (const [r,s,t] of [[1.28,0,.39],[.75,.39,.65],[.24,.65,1]]) {
    const y=shaft+(h-shaft)*s, top=shaft+(h-shaft)*t;
    const pts=square(r);
    wall(pts,y,top,red,oxblood);
    if (r>.3) around(pts,(a,b)=>frame(a,b).ledge(r-.085,r+.085,y,top,oxblood,.1));
  }
}

// Official View Book leaf 23. The deep rectangular entry has two slender
// blades between solid jambs. Everything stays within the exhibit outline.
function monitor(record,datum,bottom,api) {
  const {frame,wall}=joinery(datum,api);
  const {pts,height_m:h}=record.parts[0];
  const [a,b,c,d]=pts, base=bottom-datum;
  const innerA=mix(a,b,.2),innerD=mix(d,c,.2);
  const stone='#eee0b8',glass='#617c83',shade='#af925d';
  wall([innerA,b,c,innerD],base,h-.77,stone,'#9e977e');
  for (const [p,q,n] of [[b,innerA,2],[innerD,c,2],[c,b,3]]) {
    const f=frame(p,q);
    for (let i=0;i<n;i++) {
      const x=(i+.5)*f.w/n;
      f.panel(x-.92,x+.92,.82,h-1.62,glass,.05);
      for (let j=0;j<6;j++) f.panel(x-.92,x+.92,.82+j*.58,.89+j*.58,blue,.067);
      if (!api.light) f.panel(x-.03,x+.03,.82,h-1.62,blue,.075);
    }
  }
  const rear=frame(innerA,innerD);
  rear.panel(0,rear.w,0,h-.25,shade,.025);
  rear.panel(rear.w*.41,rear.w*.59,0,h-.25,glass,.045);
  for (const t of [.41,.5,.59]) rear.panel(rear.w*t-.16,rear.w*t+.16,0,h-.25,blue,.06);
  rear.panel(rear.w*.41,rear.w*.59,2.6,2.75,blue,.07);
  const front=frame(a,d);
  const corner=(t,v)=>mix(mix(a,d,t),mix(innerA,innerD,t),v);
  for (const [l,r] of [[0,.032],[.325,.345],[.655,.675],[.968,1]]) {
    wall([corner(l,0),corner(r,0),corner(r,1),corner(l,1)],base,h-.25,stone);
  }
  wall([a,d,innerD,innerA],h-.25,h,ivory,stone);
  front.panel(0,front.w,h-.085,h,wood,.02);
  api.strip(innerA,innerD,datum+h-.25,datum+h-.25,shade,d,a);
}

export function drawTemple(record,datum,bottom,api) {
  switch (record.id) {
    case 'chinese_lama_temple': return bendix(record,datum,bottom,api);
    case 'japanese_pavilion': return japan(record,datum,bottom,api);
    case 'hall_of_religion': return religion(record,datum,bottom,api);
    case 'christian_science_pavilion': return monitor(record,datum,bottom,api);
  }
}
