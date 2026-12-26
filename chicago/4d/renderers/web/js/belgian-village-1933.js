// T-4600. The Belgian Village ("Picturesque Belgium") on its April 1933 plot.
// The skyline is read off the Koss panorama of 1933 and the market square off
// the photograph in the Official Guide (printed p. 125); the View Book's
// painting (leaf 37) gives the roofs their colours. The backs, the drive side,
// sizes and signs are reconstructed (L-1933-belgian-village-4600). The part
// names follow data/traces/fairgrounds/1933/midway-villages.json in order.
import { signWriter } from './exhibition-signs-1933.js';
import { villageKit, oak } from './village-kit-1933.js';
import { lampRow } from './night-lamps-1933.js';

const names=['church','apse','cloister','inn','north_jamb_a','north_jamb_b','north_arch','bastion',
  'north_house_a','north_house_b','east_house_a','east_house_b','white_house','tall_house','square_house',
  'turret','gate_jamb_w','gate_jamb_e','gate_arch','fence_house_a','fence_house_b','fence_house_c',
  'fence_shed','square_house_w','fence_house_e','gothic_house','west_jamb_n','west_jamb_s','west_arch',
  'white_range','dormer_house','round_tower','south_house_a','south_house_b','town_hall','hall_porch',
  'guild_house_a','guild_house_b','drive_house_a','drive_house_b','drive_house_c','drive_house_d',
  'east_jamb_n','east_jamb_s','east_arch','terrace','wall_north','wall_north_east','wall_east'];
export const belgianParts=names;

const stone='#d9cfb8', dressed='#e6dcc4', lead='#4f5a68', dark='#2c2a29', shutter=['#3f5b46','#7a3a2c','#39506b'];
const beam='#54402f', setts='#a5917c', green='#4b6b3f', clay='#a0603f';

export function drawBelgian(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light}=k, word=signWriter(datum,api), lit=lampRow(record.id);
  if (record.parts.length!==names.length) throw new Error('The Belgian Village trace and its drawing disagree');
  const at=Object.fromEntries(names.map((n,i)=>[n,record.parts[i]]));
  // Every plan shares one frame, so a point anywhere in the village can be named in it.
  const o=k.inside(at.church.pts), S=(s,t)=>o.at(s-22.5,t-13);
  const R=(s0,s1,t0,t1)=>[S(s0,t0),S(s1,t0),S(s1,t1),S(s0,t1)];
  const P=(s,t,y)=>[...S(s,t),y];

  // The square and the lanes: small setts over the whole precinct.
  api.slab(k.ccw(record.floor),datum+.1,setts);
  // T-4636: the setts are a floor of their own, so nobody stands ankle-deep in them.
  api.decks?.push({id:record.id+':floor',kind:'court',y:datum+.1,pts:record.floor.map(p=>[...p])});

  // The common house: walls, roof, gables, rows of casements and a door.
  function house(name,{axis,eave,gable='plain',back=gable,trim=stone,fronts={},over=.28,rows=1,door={},bands=true,timber,tall=1.25}) {
    const {pts,wall,roof,height_m:ridge}=at[name];
    k.walls(pts,eave,wall);
    k.roof(pts,axis,eave,ridge,roof,{over});
    const ends=axis==='s' ? ['N','S'] : ['W','E'];
    ends.forEach((side,i)=>{
      const f=k.face(pts,side), kind=i ? back : gable;
      k.gable(f,eave,ridge,kind,wall,trim);
      if (timber) framing(f,eave,ridge);
      else if (f.w>4) {
        const y=eave+.5, room=(ridge-eave)*.42;
        if (room>1) k.window(f,f.w/2,y,Math.min(1.5,f.w*.2),Math.min(1.5,room),{stone:trim,cols:2,rows:1});
      }
    });
    for (const side of ['W','S','E','N']) {
      const spec=fronts[side];
      if (spec===0) continue;
      const f=k.face(pts,side), storey=eave/rows, wide=spec?.wide ?? 1.25;
      const n=spec?.n ?? Math.max(1,Math.floor(f.w/(light ? 3.4 : 2.7)));
      f.panel(0,f.w,k.low,.45,lead,.03);
      for (let r=0;r<rows;r++) {
        const base=r*storey;
        if (bands && r) (light ? f.panel(0,f.w,base-.08,base+.08,trim,.03) : f.ledge(0,f.w,base-.09,base+.07,trim,.07));
        for (let i=0;i<n;i++) {
          const x=(i+.5)*f.w/n, w=Math.min(wide,f.w/n-.7);
          if (!r && door[side]===i) { k.door(f,x,1.15,2.35,{stone:trim,tint:shutter[(i+n)%3]}); continue; }
          if (w<.5) continue;
          k.window(f,x,base+.95,w,Math.min(tall,storey-1.35),{stone:trim,cols:spec?.cols ?? 2,shutter:spec?.shutter});
        }
      }
    }
  }
  // Half-timbering on a plaster gable, as on the left of the View Book's square.
  function framing(f,eave,ridge) {
    for (let y=eave-.1;y<ridge-1;y+=1.35) {
      const half=(ridge-y)/(ridge-eave)*f.w/2;
      f.panel(f.w/2-Math.min(half,f.w/2),f.w/2+Math.min(half,f.w/2),y,y+.17,beam,.05);
      if (light) continue;
      for (let x=f.w/2-half+.5;x<f.w/2+half-.3;x+=.95) {
        const top=Math.min(y+1.35,ridge-Math.abs(x-f.w/2)*(ridge-eave)/(f.w/2)-.15);
        if (top>y+.3) f.panel(x-.07,x+.07,y+.17,top,beam,.05);
      }
    }
  }
  const stack=(s,t,y0,y1,tint='#8a6552')=>k.chimney(S(s,t),y0,y1,tint);

  // The church: a steep roof over a buttressed nave, a three-sided apse to the north.
  {
    const {pts,wall,roof,height_m:ridge}=at.church, eave=13, apse=at.apse.pts;
    k.walls(pts,eave,wall);
    k.roof(pts,'s',eave,ridge,roof,{over:.35});
    k.walls(apse,eave,wall);
    const head=P(24.8,18,ridge-.05);
    for (let i=0;i<apse.length;i++) {
      const a=apse[i], b=apse[(i+1)%apse.length], c=[S(22.5,13),S(22.5,23)];
      const shared=[a,b].every(p=>c.some(q=>k.len(p,q)<.01));
      if (shared) continue;
      k.tri([...a,eave-.1],[...b,eave-.1],head,roof);
      const f=k.frame(a,b), w=Math.min(1.5,f.w*.42);
      k.lancet(f,f.w/2,4.4,w,8.6,'point','#39474b',dressed,{band:.2});
      f.ledge(0,f.w,eave-.35,eave-.1,dressed,.2);
      f.ledge(-.35,.35,k.low,10.6,wall,.75);
      f.ledge(-.42,.42,10.6,10.85,dressed,.82);
      if (!light) for (const u of [-.25,0,.25]) f.ledge(f.w/2+u*w-.04,f.w/2+u*w+.04,4.4,9.2,dressed,.07);
    }
    const S0=k.face(pts,'S'), N0=k.face(pts,'N');
    k.gable(S0,eave,ridge,'plain',wall,dressed);
    k.tri(k.at3(N0,0,eave),k.at3(N0,N0.w,eave),k.at3(N0,N0.w/2,ridge),wall);
    // The market gable: a rose, a stepped blind arcade, a deep door and an iron cross.
    const rose=(r,d,t)=>{ const q=[]; const n=light ? 12 : 24;
      for (let i=0;i<n;i++) { const a=2*Math.PI*i/n; q.push([5+r*Math.cos(a),16.4+r*Math.sin(a)]); }
      q.forEach((p,i)=>k.tri(k.at3(S0,5,16.4,d),k.at3(S0,...p,d),k.at3(S0,...q[(i+1)%n],d),t)); };
    rose(1.25,.05,dressed); rose(.98,.08,'#39474b');
    if (!light) { S0.panel(4.95,5.05,15.45,17.35,dressed,.1); S0.panel(4.05,5.95,16.35,16.45,dressed,.1); }
    k.lancet(S0,5,5.6,2.9,9,'point','#39474b',dressed,{band:.24});
    for (const u of light ? [-.5,.5] : [-.9,-.3,.3,.9]) S0.ledge(5+u-.05,5+u+.05,5.6,10.2,dressed,.07);
    for (const [u,h] of [[-3.3,10.4],[3.3,10.4]]) k.lancet(S0,5+u,7,.9,h,'point','#7d705c',dressed,{band:.12});
    k.door(S0,5,2,3.9,{kind:'point',stone:dressed});
    S0.ledge(0,S0.w,4.75,4.98,dressed,.14);
    k.post(S(39.4,18),.045,ridge,ridge+1.7,dark,5);
    k.quad(P(39.4,17.6,ridge+1.1),P(39.4,18.4,ridge+1.1),P(39.4,18.4,ridge+1.19),P(39.4,17.6,ridge+1.19),dark);
    k.quad(P(39.4,18.4,ridge+1.1),P(39.4,17.6,ridge+1.1),P(39.4,17.6,ridge+1.19),P(39.4,18.4,ridge+1.19),dark);
    for (const side of ['W','E']) {
      const f=k.face(pts,side), n=4, step=f.w/n;
      f.ledge(0,f.w,eave-.35,eave-.05,dressed,.24);
      f.ledge(0,f.w,3.9,4.1,dressed,.14);
      for (let i=0;i<n;i++) {
        const x=(i+.5)*step;
        k.lancet(f,x,4.6,1.9,9,'point','#39474b',dressed,{band:.22});
        for (const u of light ? [0] : [-.48,0,.48]) f.ledge(x+u-.05,x+u+.05,4.6,u ? 9.6 : 10.5,dressed,.07);
      }
      for (let i=0;i<=n;i++) {
        const x=Math.min(f.w-.35,Math.max(.35,i*step));
        f.ledge(x-.35,x+.35,k.low,6.4,wall,1.05);
        f.ledge(x-.3,x+.3,6.4,11.2,wall,.7);
        f.ledge(x-.38,x+.38,11.2,11.5,dressed,.78);
        if (!light) f.ledge(x-.4,x+.4,6.4,6.6,dressed,1.12);
      }
      f.eave=eave;
      const slope=(ridge-eave)/5;
      for (const x of [2.4,6.6,10.8,14.8]) k.dormer(f,x,16,.75,.7,slope,roof,roof);
      if (side==='W') { k.dormer(f,8.7,13.4,2.1,2.7,slope,wall,roof); }
    }
    // The flèche rides the ridge above the second bay.
    const c=S(31.6,18), n=light ? 8 : 12;
    k.turned(c,n,[[.95,ridge-1.2,lead],[.95,ridge+.7,lead],[1.12,ridge+.8,lead],[.8,ridge+.95,dark],[.8,ridge+2.9,dark],
      [1.15,ridge+3.05,lead],[.72,ridge+4.1,lead],[0,30.4,lead]]);
    if (!light) for (let i=0;i<8;i++) { const a=2*Math.PI*i/8; k.post([c[0]+.86*Math.cos(a),c[1]+.86*Math.sin(a)],.07,ridge+.9,ridge+3,lead,4); }
    k.post(c,.03,30.2,31.6,dark,4);
  }
  // The pent-roofed brick range that shuts the churchyard off from the fence.
  {
    const {pts,wall,roof}=at.cloister;
    k.walls(pts,3.4,wall); k.roof(pts,'s',3.4,5.2,roof,{over:.3});
    for (const side of ['N','S']) k.gable(k.face(pts,side),3.4,5.2,'plain',wall,stone);
    const f=k.face(pts,'W'), g=k.face(pts,'E');
    for (const x of [3,7.4,16.8,23.5]) k.window(f,x,1.5,1.05,1,{cols:2,rows:1});
    k.door(f,12.4,1.3,2.5,{stone:dressed});
    for (let i=0;i<7;i++) k.lancet(g,2+i*3.9,.4,2.3,1.6,'round','#3b332d',stone,{band:.2,base:true});
  }

  // North end: a brick inn, the archway beside it with its broken stepped shoulder, a round bastion.
  house('inn',{axis:'s',eave:6,gable:'step',rows:2,door:{E:1},fronts:{W:{n:3,cols:2},N:{n:3}}});
  {
    const f=k.face(at.inn.pts,'W'); f.eave=6;
    k.dormer(f,5,6.4,2.2,1.5,4.4/5,at.inn.wall,at.inn.roof);
    const ja=at.north_jamb_a, jb=at.north_jamb_b, a=at.north_arch;
    k.box(ja.pts,k.low,ja.height_m,ja.wall,ja.roof);
    k.walls(jb.pts,4.2,jb.wall);
    k.passage(a.pts,['W','E'],2.7,a.height_m,'round',a.wall,stone,{band:.34});
    k.cap(a.pts,a.height_m,a.roof);
    // Stepped shoulders fall from the inn to the churchyard wall.
    const b=k.inside(jb.pts);
    for (let i=0;i<5;i++) k.box(b.rect(i*1.04,(i+1)*1.04,0,3.5),4.1,6.5-i*.46,jb.wall,stone);
    for (const side of ['W','E']) {
      const g=k.face(ja.pts,side), q=k.face(a.pts,side), r=k.face(jb.pts,side);
      k.window(g,g.w/2,4.7,1.4,1.5,{cols:2}); k.window(q,q.w/2,5.35,1.3,1,{cols:2,rows:1});
      k.window(r,side==='W' ? 2.2 : 3,3.6,1.7,1.35,{cols:3});
    }
    // The timber oriel on the churchyard side of the arch.
    const w=k.face(jb.pts,'W');
    w.ledge(1.2,3.4,3.35,5.05,beam,.72);
    for (let i=0;i<3;i++) w.panel(1.32+i*.7,1.92+i*.7,4.05,4.9,'#39474b',.74);
    const D=(x,y,d)=>k.at3(w,x,y,d);
    k.quad(D(1.05,5.05,.9),D(3.55,5.05,.9),D(3.3,5.75,.05),D(1.3,5.75,.05),jb.roof);
  }
  {
    const c=S(-1,27), {wall,roof}=at.bastion, n=light ? 16 : 28;
    k.turned(c,n,[[3.3,k.low,wall],[3.3,5.4,wall],[3.75,5.3,stone],[3.75,5.5,stone],[3.2,7.7,roof],[2.2,8.2,roof],
      [2.15,8.2,wall],[2.15,10.4,wall],[2.75,10.35,stone],[2.75,10.55,stone],[1.5,12.2,roof],[0,14,roof]]);
    for (let i=0;i<(light ? 6 : 10);i++) {
      const a=2*Math.PI*i/(light ? 6 : 10), d=[Math.cos(a),Math.sin(a)], r=3.32;
      const p=[c[0]+r*d[0]+.45*d[1],c[1]+r*d[1]-.45*d[0]], q=[c[0]+r*d[0]-.45*d[1],c[1]+r*d[1]+.45*d[0]];
      k.window(k.frame(p,q),.45,2.3,.7,1.2,{cols:1});
    }
  }
  house('north_house_a',{axis:'s',eave:5.9,gable:'step',rows:2,door:{W:1},fronts:{W:{shutter:shutter[0]}}});
  house('north_house_b',{axis:'t',eave:5.6,gable:'step',rows:2,door:{W:1}});
  house('east_house_a',{axis:'t',eave:6.2,gable:'neck',back:'step',rows:2,door:{E:1,W:1},fronts:{E:{n:3,cols:3,wide:1.7}}});
  house('east_house_b',{axis:'t',eave:5.8,gable:'plain',rows:2,door:{E:2,W:1},timber:true,fronts:{E:{n:3}}});

  // The fence side, small and plain toward the drive as the panorama shows it.
  house('white_house',{axis:'s',eave:6,gable:'step',back:'plain',rows:2,door:{E:1},trim:'#cfc6b2',tall:1,fronts:{W:{n:4,wide:.7,cols:1},E:{n:4,shutter:shutter[2]}}});
  house('tall_house',{axis:'s',eave:8.7,gable:'step',rows:3,door:{S:1,E:1},fronts:{S:{n:3,cols:2},E:{n:4}}});
  house('square_house',{axis:'t',eave:6,gable:'plain',rows:2,door:{S:1},trim:dressed,fronts:{S:{n:3,cols:2,shutter:shutter[1]}}});
  house('fence_house_a',{axis:'t',eave:7.1,rows:2,fronts:{W:{n:1},N:0,S:0,E:{n:1}}});
  house('fence_house_b',{axis:'t',eave:3.4,rows:1,door:{E:1},fronts:{W:{n:2,wide:.7,cols:1}}});
  house('fence_house_c',{axis:'t',eave:6.6,rows:2,door:{E:1},fronts:{W:{n:1},N:0}});
  house('fence_shed',{axis:'s',eave:2.6,rows:1,fronts:{W:0,E:0}});
  house('square_house_w',{axis:'t',eave:7.4,gable:'plain',back:'step',rows:2,door:{E:1},fronts:{E:{n:3,cols:3,wide:1.5}}});
  house('fence_house_e',{axis:'t',eave:4.5,gable:'step',back:'plain',rows:1,door:{E:0},fronts:{W:{n:2,wide:.8,cols:1}}});

  // The slim stair turret behind the arch gate, with its open lantern.
  {
    const c=S(58.3,32.6), {wall,roof}=at.turret, n=light ? 10 : 16;
    k.turned(c,n,[[1.25,k.low,wall],[1.25,12.2,wall]]);
    for (const y of [9.6,11.8,13.8]) k.turned(c,n,[[1.25,y,stone],[1.4,y+.04,stone],[1.4,y+.22,stone],[1.25,y+.26,stone]]);
    k.turned(c,n,[[1.2,12.2,wall],[1.2,14.6,wall],[1.62,15.1,stone],[1.62,15.3,stone],[1.05,15.34,dark],[1.05,16.4,dark],
      [1.68,16.45,stone],[1.68,16.62,stone],[1.0,17.2,roof],[.34,17.6,roof],[.3,18.1,stone],[0,19.2,stone]]);
    for (let i=0;i<8;i++) { const a=2*Math.PI*i/8; k.post([c[0]+1.36*Math.cos(a),c[1]+1.36*Math.sin(a)],.1,15.3,16.46,stone,5); }
    const f=k.frame(S(59.56,32.95),S(59.56,32.25));
    k.window(f,.35,10.3,.4,1.1,{cols:1,rows:1}); k.window(f,.35,12.6,.36,.8,{cols:1,rows:1});
  }
  // The arch gate: pilasters, two entablatures, a great casement and a scrolled gable.
  {
    const w=at.gate_jamb_w, e=at.gate_jamb_e, a=at.gate_arch, top=8.4;
    for (const j of [w,e]) k.walls(j.pts,top,j.wall);
    k.passage(a.pts,['S','N'],2.2,top,'round',a.wall,dressed,{band:.32});
    const whole=R(60,65,30.8,41.2);
    k.roof(whole,'t',top,10.9,a.roof,{over:.3});
    for (const side of ['W','E']) k.gable(k.face(whole,side),top,10.9,'plain',a.wall,dressed);
    for (const side of ['S','N']) {
      const f=k.face(whole,side), mid=f.w/2;
      for (const [y,h] of [[4.35,.5],[7.9,.45]]) {
        f.ledge(0,f.w,y,y+h,dressed,.16); f.ledge(0,f.w,y+h,y+h+.13,dressed,.32);
        if (!light) for (let i=0;i<26;i++) f.panel((i+.25)*f.w/26,(i+.75)*f.w/26,y+.1,y+h-.1,'#a89a80',.175);
      }
      for (const x of [.3,mid-2.25,mid+2.25,f.w-.3]) {
        f.ledge(x-.2,x+.2,0,4.35,dressed,.18); f.ledge(x-.17,x+.17,4.98,7.9,dressed,.18);
        f.ledge(x-.28,x+.28,0,.5,dressed,.26);
      }
      k.window(f,mid,5.25,2.6,2.45,{cols:4,stone:dressed});
      for (const s of [-1,1]) {
        k.window(f,mid+s*3.7,5.3,1.35,2.3,{cols:2,stone:dressed});
        k.window(f,mid+s*3.7,2.95,1.2,1.05,{cols:2,rows:1,stone:dressed});
        k.door(f,mid+s*3.7,.95,2.2,{kind:'point',stone:dressed});
      }
      const g=k.frame(f.xy(mid-2.5,.12),f.xy(mid+2.5,.12));
      k.gable(g,8.48,12.3,'neck',a.wall,dressed);
      k.window(g,g.w/2,9.2,.7,.85,{cols:1,rows:1,stone:dressed});
      k.turned(g.xy(g.w/2,-.15),light ? 8 : 12,[[.12,12.25,dressed],[.26,12.55,dressed],[.12,12.8,dressed],[0,13.3,dressed]]);
    }
  }

  // The house with the two tiers of traceried windows, its sides banded red and white.
  {
    const {pts,wall,roof,height_m:ridge}=at.gothic_house, eave=9;
    k.walls(pts,eave,wall); k.roof(pts,'s',eave,ridge,roof,{over:.15});
    const N=k.face(pts,'N'), B=k.face(pts,'S');
    N.panel(0,N.w,k.low,eave,dressed,.03);
    k.gable(N,eave,ridge,'plain',dressed,dressed); k.gable(B,eave,ridge,'plain',wall,dressed);
    for (const [y,spring] of [[1.4,3.3],[5.3,7.3]]) {
      for (const x of [1.5,4.2,6.9]) {
        k.lancet(N,x,y,1.8,spring,'point','#39474b',dressed,{band:.2,out:.06});
        N.ledge(x-.06,x+.06,y,spring+.9,'#c9bda0',.12);
        N.ledge(x-.9,x+.9,spring-.1,spring+.02,'#c9bda0',.12);
        N.panel(x-.9,x+.9,spring+.02,spring+.32,'#c9bda0',.09);
      }
      N.ledge(0,N.w,spring+1.55,spring+1.72,dressed,.22);
    }
    for (const x of [.12,N.w-.12]) N.ledge(x-.18,x+.18,0,eave,dressed,.3);
    k.window(N,N.w/2-.8,10,.9,1.5,{cols:1,stone:'#c9bda0'}); k.window(N,N.w/2+.8,10,.9,1.5,{cols:1,stone:'#c9bda0'});
    for (const side of ['W','E']) {
      const f=k.face(pts,side);
      // Stone courses in the brick, stopping at the window and door frames.
      for (let y=.9;y<eave-.3;y+=light ? 1.6 : .8) {
        const gaps=[...([1.5,5.3].some(v=>y>v-.35 && y<v+2.3) ? [[1.42,2.98],[f.w-3.38,f.w-1.82]] : []), ...(side==='E' && y<3.6 ? [[4.1,5.9]] : [])].sort((p,q)=>p[0]-q[0]);
        let x=0;
        for (const [l,r] of [...gaps,[f.w,f.w]]) { if (l>x) f.panel(x,l,y,y+.17,stone,.02); x=Math.max(x,r); }
      }
      for (const y of [1.5,5.3]) for (const x of [2.2,f.w-2.6]) k.window(f,x,y,1.25,2.1,{cols:2,stone:dressed});
      f.ledge(0,f.w,eave-.3,eave-.02,dressed,.18);
    }
    k.door(k.face(pts,'E'),5,1.2,2.6,{stone:dressed});
    k.turned(S(86.2,21.2),light ? 10 : 16,[[.95,k.low,wall],[.95,6.6,wall],[1.1,6.7,stone],[1.1,6.95,stone],[0,9.6,at.north_house_b.roof]]);
  }

  // The white gatehouse on the park fence. The lane to the drive runs through it.
  {
    const n=at.west_jamb_n, s=at.west_jamb_s, a=at.west_arch, top=6.2;
    for (const j of [n,s]) k.walls(j.pts,top,j.wall);
    k.passage(a.pts,['W','E'],1.7,top,'round',a.wall,'#cfc6b2',{band:.26});
    const whole=R(92,103,4,7.8), g=k.inside(whole), y=top, h=7.8, v=.35, m0=[...g.at(1.9,1.9),h], m1=[...g.at(9.1,1.9),h];
    const c=[[-v,-v],[11+v,-v],[11+v,3.8+v],[-v,3.8+v]].map(q=>[...g.at(...q),y-.1]);
    k.quad(c[0],c[1],m1,m0,a.roof); k.quad(c[2],c[3],m0,m1,a.roof); k.tri(c[1],c[2],m1,a.roof); k.tri(c[3],c[0],m0,a.roof);
    k.quad(c[3],c[2],c[1],c[0],oak);
    // The doors stand open against the passage walls.
    for (const [q,sg] of [[95,1],[100.4,-1]]) {
      const p=S(q,7.6), r=S(q,5);
      const f=sg>0 ? k.frame(r,p) : k.frame(p,r);
      f.ledge(0,f.w,.12,2.9,'#5d4634',.09);
      if (!light) for (const y0 of [.6,1.5,2.4]) f.panel(.05,f.w-.05,y0,y0+.12,dark,.1);
    }
  }
  {
    const {pts,wall,roof}=at.white_range;
    k.walls(pts,3,wall); k.roof(pts,'s',3,5.2,roof); for (const q of ['N','S']) k.gable(k.face(pts,q),3,5.2,'plain',wall,'#cfc6b2');
    k.window(k.face(pts,'E'),2.3,.95,1.5,1.3,{cols:3,shutter:shutter[0]});
  }
  house('dormer_house',{axis:'t',eave:6,gable:'plain',back:'step',rows:2,door:{N:2,E:1},trim:'#cfc6b2',fronts:{W:{n:2,wide:.7,cols:1},N:{n:4,shutter:shutter[2]}}});
  {
    const f=k.face(at.dormer_house.pts,'N'); f.eave=6;
    for (const x of [2,4.5,7,9.2]) for (const y of [6.7,8.2]) k.dormer(f,x,y,.8,.65,3.9/3.4,at.dormer_house.wall,at.dormer_house.roof);
  }

  // The tall round tower: rendered drums between string courses under an eight-arched belvedere.
  {
    const c=S(109.4,18.2), {wall,roof}=at.round_tower, n=light ? 20 : 36;
    k.turned(c,n,[[2.7,k.low,wall],[2.7,7.7,wall]]);
    k.turned(c,n,[[2.62,7.7,wall],[2.62,14.3,wall]]);
    k.turned(c,n,[[2.55,14.3,wall],[2.55,20.7,wall]]);
    for (const [y,r] of [[7.5,2.7],[14.1,2.62]]) k.turned(c,n,[[r,y,stone],[r+.2,y+.06,stone],[r+.2,y+.28,stone],[r-.08,y+.34,stone]]);
    k.turned(c,n,[[2.55,20.4,stone],[2.95,20.8,stone],[2.95,21.1,stone],[2.2,21.1,stone],[2.2,21.9,stone]]);
    k.turned(c,n,[[1.7,21.9,'#1f2224'],[1.7,24.6,'#1f2224']]);
    k.turned(c,n,[[2.2,24.6,stone],[2.45,24.7,stone],[2.95,24.95,stone],[2.95,25.2,stone],[2.2,25.7,roof],[1.75,26.6,roof],[1.6,27.6,roof],
      [1.95,27.85,stone],[1.95,28.1,stone],[1.5,28.2,roof],[0,28.8,roof]]);
    for (let i=0;i<8;i++) {
      const a=2*Math.PI*(i+.5)/8, u=[Math.cos(a),Math.sin(a)], b=2*Math.PI*i/8;
      k.post([c[0]+2.02*u[0],c[1]+2.02*u[1]],.36,21.9,24.62,stone,light ? 5 : 8);
      k.post([c[0]+2.72*u[0],c[1]+2.72*u[1]],.12,25.2,25.75,stone,5);
      // Little square lights climb one side, as in the panorama.
      const d=[Math.cos(b),Math.sin(b)], r=2.2, half=.86;
      const f=k.frame([c[0]+r*d[0]+half*d[1],c[1]+r*d[1]-half*d[0]],[c[0]+r*d[0]-half*d[1],c[1]+r*d[1]+half*d[0]]);
      const arc=k.arch(.28,1.44,23.8,'round',light ? 5 : 8);
      for (let j=1;j<arc.length;j++) k.quad(k.at3(f,...arc[j-1],-.12),k.at3(f,...arc[j],-.12),k.at3(f,arc[j][0],24.65,-.12),k.at3(f,arc[j-1][0],24.65,-.12),stone);
    }
    for (const [q,ys] of [[Math.PI*.98,[2.4,5.4,9.8,12.4,16.6,19]],[Math.PI*.38,[5.4,12.4,19]]]) for (const y of ys) {
      const d=[Math.cos(q),Math.sin(q)], r=(y<7.7 ? 2.7 : y<14.3 ? 2.62 : 2.55)-.02, h=.3;
      k.window(k.frame([c[0]+r*d[0]+h*d[1],c[1]+r*d[1]-h*d[0]],[c[0]+r*d[0]-h*d[1],c[1]+r*d[1]+h*d[0]]),h,y,.42,.62,{cols:1,rows:1});
    }
    k.door(k.frame(S(106.72,18.8),S(106.72,17.6)),.6,1,2.2,{stone});
  }
  house('south_house_a',{axis:'s',eave:5.6,gable:'step',rows:2,door:{N:1},fronts:{N:{n:3,cols:3,wide:1.6}}});
  house('south_house_b',{axis:'s',eave:5.2,gable:'neck',back:'plain',rows:2,door:{N:1},fronts:{N:{n:3},E:{n:2,shutter:shutter[0]}}});

  // The town hall: a long blue roof between chimneyed crow-steps, with the belfry astride it.
  {
    const {pts,wall,roof,height_m:ridge}=at.town_hall, eave=6.6;
    k.walls(pts,eave,wall); k.roof(pts,'s',eave,ridge,roof,{over:.3});
    for (const side of ['N','S']) {
      const f=k.face(pts,side); k.gable(f,eave,ridge,'step',wall,dressed);
      for (const y of [1,4.1]) for (const x of [2.2,4.5,6.8]) k.window(f,x,y,1.5,y>2 ? 1.8 : 2,{cols:2,stone:dressed});
      k.window(f,4.5,7.4,2.3,1.7,{cols:3,stone:dressed}); k.lancet(f,4.5,10,.8,10.8,'point','#39474b',dressed);
      f.ledge(0,f.w,3.45,3.62,dressed,.1); f.ledge(0,f.w,eave-.12,eave+.06,dressed,.1);
    }
    for (const side of ['W','E']) {
      const f=k.face(pts,side), n=6, step=f.w/n;
      f.ledge(0,f.w,3.45,3.65,dressed,.12); f.ledge(0,f.w,eave-.35,eave-.05,dressed,.2); f.panel(0,f.w,k.low,.6,'#8f8571',.05);
      for (let i=0;i<n;i++) {
        const x=(i+.5)*step;
        if (side==='E' && i===3) k.door(f,x,1.7,3,{kind:'point',stone:dressed});
        else k.lancet(f,x,.95,1.5,2.2,'point','#39474b',dressed,{band:.16});
        k.window(f,x,4.15,1.6,1.9,{cols:2,stone:dressed});
        if (!light && !(side==='E' && i===3)) f.ledge(x-.045,x+.045,.95,3.3,dressed,.08);
      }
      f.eave=eave; for (const x of [2.6,5.6,11.4,14.4]) k.dormer(f,x,8,1,1,(ridge-eave)/4.5,wall,roof);
    }
    for (const s of [88.6,104.4]) stack(s,44,ridge-.6,15,'#a89a80');
    const c=S(96.3,44), q=(r)=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([a,b])=>S(96.3+a,44+b));
    k.box(q(1.3),ridge-1.8,14.9,'#7f8a84',lead);
    k.box(q(1.5),14.9,15.15,lead); k.box(q(.85),15.15,16.7,dark,lead);
    for (const [a,b] of [[-1.2,-1.2],[1.2,-1.2],[1.2,1.2],[-1.2,1.2],[0,-1.2],[0,1.2],[1.2,0],[-1.2,0]]) k.post(S(96.3+a,44+b),.11,15.15,16.72,lead,4);
    k.box(q(1.55),16.7,16.9,lead);
    const spire=q(1.3), tip=[...c,21];
    spire.forEach((a,i)=>k.tri([...a,16.9],[...spire[(i+1)%4],16.9],tip,lead));
    k.post(c,.04,20.8,22.2,dark,4);
    for (const side of ['W','S','E','N']) {
      const f=k.face(q(1.31),side), m=1.31, y=13.75, n=light ? 14 : 24, disc=(r,d,t)=>{ for (let i=0;i<n;i++) {
        const a=2*Math.PI*i/n, b=2*Math.PI*(i+1)/n;
        k.tri(k.at3(f,m,y,d),k.at3(f,m+r*Math.cos(a),y+r*Math.sin(a),d),k.at3(f,m+r*Math.cos(b),y+r*Math.sin(b),d),t);
      } };
      disc(.82,.03,dark); disc(.7,.05,'#efe6cf');
      f.panel(m-.03,m+.03,y,y+.55,dark,.07); f.panel(m,m+.38,y-.03,y+.03,dark,.07);
    }
  }
  // Its Gothic porch: a flight rising along the front to a canopied landing.
  {
    const {height_m:h}=at.hall_porch, n=17, w=7.2-3.2;
    k.box(R(93,96.2,35.2,39.5),k.low,h,at.hall_porch.wall,at.hall_porch.roof);
    for (let i=0;i<n;i++) k.box(R(89+i*w/n,93,35.75,39.5),i ? i*h/n : k.low,(i+1)*h/n,'#c9bda0','#d6cbb1');
    // A sloping parapet with a panelled newel at its foot.
    const pr=(t0,t1)=>{
      const a=P(89,t0,1.05), b=P(93,t0,h+1), c=P(93,t1,h+1), d=P(89,t1,1.05), z=p=>[p[0],p[1],k.low];
      k.quad(a,b,c,d,dressed); k.quad(z(a),z(b),b,a,at.hall_porch.wall); k.quad(z(c),z(d),d,c,at.hall_porch.wall); k.quad(z(d),z(a),a,d,at.hall_porch.wall);
    };
    pr(35.2,35.75);
    k.box(R(88.6,89.25,35.1,35.85),k.low,1.7,dressed); k.turned(S(88.92,35.47),light ? 8 : 14,[[.12,1.7,dressed],[.3,1.95,dressed],[.12,2.25,dressed],[0,2.5,dressed]]);
    for (const [s,t] of [[93.2,35.45],[96,35.45],[93.2,39.2],[96,39.2]]) {
      k.box(R(s-.22,s+.22,t-.22,t+.22),h,h+3.5,dressed); const p=R(s-.26,s+.26,t-.26,t+.26);
      p.forEach((a,i)=>k.tri([...a,h+3.5],[...p[(i+1)%4],h+3.5],P(s,t,h+5.2),dressed));
    }
    const top=R(93,96.2,35.2,39.5);
    for (const side of ['W','N','S']) {
      const f=k.face(top,side), l=.42, r=f.w-.42, steps=light ? 8 : 16, a=k.arch(l,r,h+1.75,'point',steps);
      for (let i=0;i<steps;i++) for (const d of [0,-.3]) {
        const q=[k.at3(f,...a[i],d),k.at3(f,...a[i+1],d),k.at3(f,a[i+1][0],h+4.1,d),k.at3(f,a[i][0],h+4.1,d)];
        if (d) q.reverse(); k.quad(...q,dressed);
        if (!d) k.quad(k.at3(f,...a[i]),k.at3(f,...a[i],-.3),k.at3(f,...a[i+1],-.3),k.at3(f,...a[i+1]),'#b8aa8c');
      }
      f.ledge(0,f.w,h+4.1,h+4.35,dressed,.14); f.ledge(0,f.w,h+4.35,h+5,'#c9bda0',.02);
      if (!light) for (let i=0;i<Math.round(f.w/.5);i++) f.panel(.14+i*.5,.38+i*.5,h+4.42,h+4.9,'#6f6350',.03);
      if (side==='W') { f.ledge(0,f.w,h,h+.95,dressed,0); }
    }
    k.cap(top,h+5,lead); k.cap(top,h+4.08,'#8f8571',true);
    k.lancet(k.face(at.town_hall.pts,'W'),6.6,h,1.5,h+1.5,'point',oak,dressed,{band:.18});
  }

  // Crow-stepped guild houses along the square, windows in unbroken bands.
  for (const [name,eave,rows] of [['guild_house_a',7.9,3],['guild_house_b',8.7,3]]) {
    const {pts,wall,roof,height_m:ridge}=at[name], storey=eave/rows;
    k.walls(pts,eave,wall); k.roof(pts,'t',eave,ridge,roof,{over:.2});
    for (const side of ['W','E','N','S']) {
      const f=k.face(pts,side), front=side==='W', n=Math.round(f.w/1.02);
      f.panel(0,f.w,k.low,.5,'#8f8571',.04);
      if (front || side==='E') k.gable(f,eave,ridge,'step',wall,dressed);
      if ((name==='guild_house_a' && side==='S') || (name==='guild_house_b' && side==='N')) continue;
      for (let r=0;r<rows;r++) {
        const y=r*storey+.95, h=storey-1.25;
        f.ledge(0,f.w,(r+1)*storey-.12,(r+1)*storey+.05,dressed,.11);
        if (r) f.ledge(0,f.w,y-.16,y-.03,dressed,.09);
        if (front && !r) {
          k.window(f,1.9,y-.2,2.5,h+.3,{cols:4,stone:dressed}); k.window(f,f.w-1.9,y-.2,2.5,h+.3,{cols:4,stone:dressed});
          k.door(f,f.w/2,1.2,2.4,{stone:dressed,tint:name==='guild_house_a' ? shutter[0] : oak});
        } else k.window(f,f.w/2,y,(n-1)*1.0,h,{cols:light ? Math.round(n/2) : n,stone:dressed});
      }
      if (front || side==='E') { k.window(f,f.w/2,eave+.45,2.7,1.5,{cols:3,stone:dressed}); k.window(f,f.w/2,eave+2.7,.9,.9,{cols:1,rows:1,stone:dressed}); }
    }
  }
  house('drive_house_a',{axis:'t',eave:6,gable:'step',rows:2,door:{E:1,W:1},fronts:{E:{n:3,cols:3,wide:1.7,shutter:0}}});
  house('drive_house_b',{axis:'t',eave:6.4,gable:'plain',rows:2,timber:true,door:{E:1,W:1},fronts:{E:{n:4,shutter:shutter[1]}}});
  house('drive_house_c',{axis:'t',eave:6.8,gable:'step',back:'step',rows:2,door:{E:1,W:1},fronts:{E:{n:3,cols:3,wide:1.8}}});
  house('drive_house_d',{axis:'t',eave:5.8,gable:'plain',back:'neck',rows:2,door:{E:2,W:1},trim:dressed,fronts:{E:{n:4}}});
  for (const [s,t,y0,y1] of [[8,28,9.4,11.6],[19,35.5,9,11.6],[31.5,41.5,10,12.4],[61,52,9.6,11.8],[81.7,60,11,13.2],[57.5,8,9.4,11.2],[59.5,18.5,13.4,15.8],[114,27,9,11]]) stack(s,t,y0,y1);

  // The gate on the drive: a crow-stepped front over a broad arch.
  {
    const n=at.east_jamb_n, s=at.east_jamb_s, a=at.east_arch, top=6.9, whole=R(105,114.8,40,44);
    for (const j of [n,s]) k.walls(j.pts,top,j.wall);
    k.passage(a.pts,['E','W'],1.75,top,'round',a.wall,dressed,{band:.34});
    k.roof(whole,'t',top,9.6,a.roof,{over:.1});
    for (const side of ['E','W']) {
      const f=k.face(whole,side); k.gable(f,top,9.6,'step',a.wall,dressed);
      f.ledge(0,f.w,5.15,5.32,dressed,.14);
      const size=.62, text='OLD BELGIUM', span=size*((text.length-1)*1.07+.9);
      f.ledge(f.w/2-span/2-.35,f.w/2+span/2+.35,5.5,6.62,'#3b2c22',.12);
      word({xy:(x,d)=>f.xy(x,.12+d)},text,f.w/2-span/2,5.74,size,'#f0dca8',{depth:.05});
      for (const x of [.95,f.w-.95]) lamp(f.xy(x,.6),3.1);
    }
  }
  // Low walls shut the gaps between the houses.
  for (const name of ['wall_north','wall_north_east','wall_east']) {
    const {pts,wall,roof}=at[name]; k.box(pts,k.low,2.95,wall,roof);
    const g=k.inside(pts); k.box(g.rect(-.08,g.L+.08,-.08,g.D+.08),2.95,3.2,stone);
  }

  // The square's furniture, from the photograph: the raised terrace with its
  // steps, three tall poles ringed with tubs, tables, clipped trees and a flag.
  {
    const {pts,height_m:h,wall}=at.terrace;
    k.box(pts,k.low,h,wall,setts);
    const f=k.face(pts,'E');
    f.ledge(0,3.2,h,h+.75,wall,0); f.ledge(7.6,f.w,h,h+.75,wall,0);
    k.box(R(66,77.4,19.7,20),h-.02,h+.75,wall,stone);
    for (let i=0;i<4;i++) f.ledge(3.4,7.4,0,h-(i+1)*h/5,'#c9bda0',.36*(i+1));
  }
  function lamp(c,y) {
    lit(...c,{y:datum+y+.26,halo:.95,s:.95});
    k.post(c,.05,y-.5,y,dark,5);
    k.turned(c,8,[[.1,y,dark],[.2,y+.08,'#faedcf'],[.24,y+.42,'#faedcf'],[.3,y+.45,dark],[0,y+.72,dark]]);
  }
  const seg=light ? 8 : 14;
  for (const [s,t] of [[70,25.5],[80.5,24],[84,33.5]]) {
    const c=S(s,t), y=4.9;
    k.turned(c,seg,[[.19,k.low,oak],[.13,10.6,oak],[0,10.65,oak]]);
    // An open platform on slanted struts, the tubs standing round its edge.
    k.turned(c,seg,[[.1,y-.01,beam],[1.3,y,beam],[1.3,y+.14,beam],[0,y+.15,beam]]);
    for (let i=0;i<(light ? 6 : 8);i++) {
      const a=2*Math.PI*(i+.5)/(light ? 6 : 8), u=[Math.cos(a),Math.sin(a)], w=[-u[1]*.045,u[0]*.045];
      const P=(r,h,j)=>[c[0]+u[0]*r+w[0]*j,c[1]+u[1]*r+w[1]*j,h], y0=y-1.25;
      k.two(P(.12,y0,-1),P(1.08,y,-1),P(1.08,y,1),P(.12,y0,1),beam);
      for (const j of [-1,1]) k.two(P(.12,y0-.12,j),P(1.2,y,j),P(1.08,y,j),P(.12,y0,j),beam);
    }
    for (let i=0;i<9;i++) {
      const a=2*Math.PI*i/9, q=[c[0]+.99*Math.cos(a),c[1]+.99*Math.sin(a)];
      k.turned(q,light ? 6 : 10,[[.23,y+.15,'#6b4d35'],[.28,y+.5,'#6b4d35'],[.24,y+.88,'#6b4d35'],[0,y+.88,oak]]);
    }
  }
  // T-4636: measured from the setts (datum + .1), so a chair is a chair's height to sit on.
  const table=(s,t,turn)=>{
    const c=S(s,t), n=light ? 10 : 18;
    k.turned(c,n,[[.52,.8,beam],[.52,.86,beam],[0,.861,'#8a6a4a']]);
    k.turned(c,8,[[.26,k.low,beam],[.07,.3,beam],[.07,.81,beam]]);
    for (let i=0;i<(light ? 3 : 4);i++) {
      const a=turn+2*Math.PI*i/(light ? 3 : 4), d=[Math.cos(a),Math.sin(a)], q=[c[0]+.92*d[0],c[1]+.92*d[1]], e=[-d[1],d[0]];
      const b=(u,v)=>[q[0]+u*d[0]+v*e[0],q[1]+u*d[1]+v*e[1]];
      const sq=(u0,u1,v0,v1)=>[b(u0,v0),b(u1,v0),b(u1,v1),b(u0,v1)];
      k.box(sq(-.2,.2,-.2,.2),.53,.57,'#8a6a4a');
      for (const v of [-.18,.18]) { k.box(sq(.16,.2,v-.02,v+.02),k.low,1.02,beam); k.box(sq(-.2,-.16,v-.02,v+.02),k.low,.53,beam); }
      k.box(sq(.165,.195,-.18,.18),.76,1,'#8a6a4a');
    }
  };
  [[68.6,38.6,0],[71.8,38.9,.6],[79,39,.3],[83,38.6,1],[68,29.4,.2],[81,18.8,.8],[83.4,19.4,.1]].forEach(q=>table(...q));
  // Clipped bays in tubs beside the doors, as at the foot of the hall stairs.
  const topiary=(s,t)=>{
    const c=S(s,t), n=light ? 8 : 14;
    k.turned(c,n,[[.2,k.low,clay],[.3,.45,clay],[.33,.5,clay],[0,.5,oak]]);
    k.turned(c,6,[[.04,.5,oak],[.04,1.9,oak]]);
    for (const [y,r] of [[1,.44],[1.85,.36]]) k.turned(c,light ? 10 : 18,(light ? [0,.25,.5,.75,1] : [0,.12,.25,.38,.5,.62,.75,.88,1])
      .map((q,i,all)=>[i%(all.length-1) ? r*Math.sin(q*Math.PI) : 0,y-r*Math.cos(q*Math.PI),green]));
  };
  for (const q of [[87.6,35.2],[87.6,36.6],[65.6,33.6],[65.6,38.4],[85.4,14.2],[104.2,44.7],[115.6,44.4]]) topiary(...q);
  // The flag on the guild houses: black, yellow and red, hung from a slanted staff.
  const f=k.face(at.guild_house_a.pts,'W');
  {
    const p=k.at3(f,2,5.4,.05), q=k.at3(f,1.1,7,1.7);
    const thin=.03; k.quad(p,[p[0],p[1],p[2]+thin],[q[0],q[1],q[2]+thin],q,oak); k.quad(q,[q[0],q[1],q[2]+thin],[p[0],p[1],p[2]+thin],p,oak);
    ['#262225','#d8a92f','#a5332b'].forEach((tint,i)=>{
      const u=j=>[k.at3(f,1.1+.9*j,7-1.6*j,1.7-1.6*j)][0], a=u(i*.27), b=u((i+1)*.27);
      const lo=v=>[v[0],v[1],v[2]-1.75];
      k.two(lo(b),lo(a),a,b,tint);
    });
  }
  // The guide names Restaurant Leopold (p. 133). Its place here is a guess.
  {
    const g=k.face(at.guild_house_b.pts,'W'), text='RESTAURANT LEOPOLD', size=.46, span=size*((text.length-1)*1.07+.9), y=3.02;
    g.ledge(g.w/2-span/2-.2,g.w/2+span/2+.2,y-.12,y+.6,'#3b2c22',.16);
    word({xy:(x,d)=>g.xy(x,.16+d)},text,g.w/2-span/2,y+.02,size,'#f0dca8',{depth:.04});
    for (const x of [1,g.w-1]) lamp(g.xy(x,.5),3.4);
    for (const x of [1.4,g.w-1.4]) lamp(k.face(R(60,65,30.8,41.2),'S').xy(x,.5),3.2);
  }
  // T-4638. Lanterns on iron arms by the doors round the square and in the lanes, so the
  // setts are lit after dark. No picture on file shows the village's lamps
  // (L-1933-villages-lamplight-4638).
  for (const [name,side,u,y] of [['tall_house','E',.5,3.15],['square_house','S',.5,3.05],['white_house','E',.62,3.05],
    ['gothic_house','N',.13,3.6],['gothic_house','E',.24,3.1],['town_hall','W',.12,3.3],['guild_house_a','W',.24,3.3],
    ['inn','E',.5,3.05],['north_house_a','W',.5,3],['east_house_a','W',.5,3.05],['drive_house_b','W',.5,3.1],
    ['drive_house_d','W',.5,3.05],['fence_house_c','E',.7,3.05]]) {
    const f=k.face(at[name].pts,side), x=f.w*u;
    f.ledge(x-.022,x+.022,y+.76,y+.8,dark,.52);
    lamp(f.xy(x,.5),y);
  }
}
