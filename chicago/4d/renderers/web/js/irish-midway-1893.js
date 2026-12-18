// SPDX-License-Identifier: GPL-3.0-or-later
// Laird 1893, leaves 165 and 188; Shepp 1893, pp. 486–489.
// Keep both registered lots. Inside each, the same drawing operations
// provide the walker with the edges of towers, cottages and cloister.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

export const irishMidway = new Map([['midway_37',draw],['midway_34',draw]]);
const lime='#ece1c9', chalk='#faf1df', grey='#98958a', ash='#bdb7a6', sand='#cbbda2',
  flint='#77756f', slate='#545857', black='#2e2924', oak='#77543c', green='#275d48',
  gorse='#c8a66b', straw='#a18450', rush='#776244', gold='#eaba62';
const {cos,sin,PI}=Math;

function draw({id,parts}, datum, bottom, {light,vertex,walkEdges}) {
  const hart=id==='midway_37', ground=bottom-datum;
  let part, base, xy;
  // Coordinates from the left edge of each footprint as seen from the Plaisance, z inward.
  function frame(i,j) {
    part=parts[i];
    const [a,b,c,d]=[0,1,2,3].map(k=>part.pts[(j+k)%4]);
    const W=Math.hypot(b[0]-a[0],b[1]-a[1]), D=Math.hypot(d[0]-a[0],d[1]-a[1]);
    base=xy=(x,z)=>{
      const u=x/W,v=z/D;
      const at=k=>(a[k]*(1-u)+b[k]*u)*(1-v)+(d[k]*(1-u)+c[k]*u)*v;
      return [at(0),at(1)];
    };
  }
  function turn(x=0,z=0,n=0) {
    const a=cos(n*PI/2), b=sin(n*PI/2);
    xy=(u,v)=>base(x+u*a-v*b,z+u*b+v*a);
  }
  function face(c,a,b,d,e) {
    const put=([x,y,z])=>vertex(xy(x,z),datum+y,c);
    put(a);put(b);put(d);
    if(e){put(a);put(d);put(e);}
  }
  function close(p) {walkEdges(part,[...p,p[0]]);}
  function top(l,r,z,t,y,c) {
    face(c,[l,y,z],[r,y,z],[r,y,t],[l,y,t]);
  }
  function wall(l,r,z,b,h,c) {
    face(c,[l,b,z],[r,b,z],[r,h,z],[l,h,z]);
  }
  function box(l,r,z,t,b,h,c) {
    wall(l,r,z,b,h,c);wall(r,l,t,b,h,c);
    for(const [x,a,d] of [[l,t,z],[r,z,t]])face(c,[x,b,a],[x,b,d],[x,h,d],[x,h,a]);
    top(l,r,z,t,h,c);
    if(b===ground)close([xy(l,z),xy(r,z),xy(r,t),xy(l,t)]);
    else top(r,l,z,t,b,c);
  }
  function round(x,z,y,h,r,s,c,n=light?10:18,cap=true) {
    const at=(i,w,k)=>[x+w*cos(i*2*PI/n),k,z+w*sin(i*2*PI/n)];
    const ring=[];
    for(let i=0;i<n;i++){
      const p=at(i,r,y),a=at(i,s,h),b=at(i+1,s,h);
      face(c,p,at(i+1,r,y),b,s?a:null);
      if(cap&&s)face(c,[x,h,z],a,b);
      if(y===ground)ring.push(xy(p[0],p[2]));
    }
    if(ring.length)close(ring);
  }
  // Dressed stone accents. Alternate broad and narrow quoins and break
  // the uniform wash of roughcast with isolated flat courses.
  function rubble(l,r,z,b,h) {
    if(light)return;
    const N=Math.floor((r-l)/.84);
    for(let i=0;i<(h-b)/.36-1;i++)for(let j=0;j<N;j++) {
      const k=(i*131+j*19+i*j*7)%23;
      if(k>3&&j&&j!==N-1)continue;
      const x=l+(r-l)*j/N,y=b+i*.36;
      wall(x+.02,x+(r-l)/N-.02,z-.012,y+.015,y+.34,[ash,'#a5a298','#aba699','#89887e'][k%4]);
    }
  }
  function pane(x,z,y,w,h,door=false) {
    wall(x-w/2-.084,x+w/2+.084,z-.028,y-.085,y+h+.085,door?oak:chalk);
    const p=(i,j)=>vertex(xy(x+w*(i-.5),z-.046),datum+y+j*h,door?'#a47854':'#adc6c7',
      ((door?113:1)+109*i)/256,j*.99);
    p(0,0);p(1,0);p(1,1);p(0,0);p(1,1);p(0,1);
    if(!light)wall(x-w/2-.12,x+w/2+.12,z-.067,y-.09,y-.01,ash);
  }
  function paving(l,r,z,t) {
    top(l,r,z,t,.11,'#bcad95');
    const pitch=light?1.19:.71;
    for(let i=0;z+i*pitch<t-.04;i++) {
      const a=z+i*pitch;
      for(let j=0;l+j*pitch*1.61<r-.04;j++){
        const u=l+j*pitch*1.61;
        top(u,Math.min(u+pitch*1.61-.018,r),a,Math.min(a+pitch-.019,t),.119,
          ['#d2c4ac','#cdbda4','#c7b69c','#d0bfa3'][(i*j+3*j+i*7)%4]);
      }
    }
  }
  function banner(x,z,y,w,h,text,c=chalk,ink=black,style='roman') {
    box(x-w/2,x+w/2,z,z+.11,y,y+h,c);
    wall(x-w/2,x+w/2,z-.012,y+.025,y+.054,oak);
    wall(x-w/2,x+w/2,z-.012,y+h-.055,y+h-.024,oak);
    lettering(face,text,x,y+h*.171,z-.03,w*.923,h*.681,ink,style);
  }
  function standard(x,z,y,h,w,us=false,stars=true) {
    round(x,z,y,h,.054,.034,oak,6);
    roofFlag(vertex,xy(x,z),xy(x+w,z+w*.16),datum+h-.14,w*.53,light||!stars,
      us?{colors:['#ab4238',chalk],bands:13,canton:'#33496a',stars:true}:{colors:[green]});
  }
  // A real opening. Each piece has an intrados and front and back spandrels.
  // Pointed archivolts at Cashel, circular segments at Drogheda.
  function arch(x,z,t,y,r,rise,h,c,pointed=false) {
    const n=light?10:20;
    // [distance out from opening, projection towards street]. The three
    // narrow orders on leaf 165 sit inside a much broader pointed hood.
    const profile=pointed
      ? [[0,0],[0,.09],[.14,.09],[.14,.18],[.29,.18],[.29,.27],[.44,.27],
          [.44,.15],[1.01,.15],[1.01,.33],[1.17,.33],[1.17,0]]
      : [[0,0],[0,.14],[.216,.14],[.216,0]];
    const at=(k,b=0,d=z)=>{
      const u=k*PI/n;
      return [x-(r+b)*cos(u),y+(rise+b)*sin(u)*(pointed?1-.31*Math.abs(cos(u)):1),d];
    };
    for(let i=0;i<n;i++){
      const a=at(i),b=at(i+1),p=at(i,0,t),q=at(i+1,0,t);
      const up=v=>[v[0],h,v[2]];
      face(c,a,b,up(b),up(a)); face(c,q,p,up(p),up(q)); face(flint,p,q,b,a);
      for(let k=1;k<profile.length;k++) {
        const v=(j,[w,d])=>at(j,w,z-d);
        const a=profile[k-1],b=profile[k];
        const stone=a[0]===b[0]?flint:k===8?grey:(i+k)%3?ash:sand;
        face(stone,v(i,a),v(i+1,a),v(i+1,b),v(i,b));
      }
    }
    // Carry the arch section down both jambs, including the returns.
    if(pointed)for(const j of [0,n]){
      const foot=([u,,v])=>[u,.09,v];
      const row=profile.map(([w,d])=>at(j,w,z-d));
      if(!j)row.reverse();
      for(let k=1;k<row.length;k++){
        const a=row[k-1],b=row[k];
        face(a[0]===b[0]?flint:Math.abs(b[0]-a[0])>.5?grey:ash,foot(a),foot(b),b,a);
      }
      close(row.map(([u,,v])=>xy(u,v)));
    }
    top(x-r,x+r,z,t,h,c);
  }
  function teeth(l,r,z,y,count) {
    const w=(r-l)/(2*count-1);
    for(let i=0;i<count;i++) {
      const a=l+2*w*i;
      box(a,a+w,z,z+.44,y,y+.63,ash);
      if(!light)box(a-.045,a+w+.045,z-.04,z+.48,y+.58,y+.69,sand);
    }
  }
  function drum(x,z,h,r) {
    const n=light?16:24;
    round(x,z,ground,h,r,r,ash,n);
    round(x,z,.09,.59,r+.18,r+.08,grey,n);
    round(x,z,h-.62,h-.32,r,r+.19,grey,n,false);
    round(x,z,h-.32,h+.08,r+.19,r+.19,sand,n);
    for(let j=0;j<n;j++){
      const a=j*2*PI/n;
      turn(x+(r+.09)*sin(a),z-(r+.09)*cos(a),4*j/n);
      if(j%(n/8)===0)box(-.46,.46,-.16,.31,h,h+.82,ash);
      if(!light) {
        for(let i=2;i<h/.41-2;i++){
          const k=(i*31+i*j+j*7)%37;
          if(k>5)continue;
          const w=r*Math.tan(PI/n)*.8,d=i*.41;
          wall(-w,w,.082,d,d+.38,k<3?'#b6ad99':'#cbc6b4');
        }
      }
      if(j%(n/8)===0){
        const y=j%(n/4)===0?3:6.94;
        for(const b of [y,10.34]){
          wall(-.1,.1,.059,b,b+1.23,black);
          if(!light)wall(-.15,.15,.049,b-.08,b,flint);
        }
      }
    }
    turn();
  }
  // Laird 188 shows two hipped, striped shelters flanking the low gate.
  // The counter and rear lining are inferred behind the shaded openings.
  function booth(x) {
    box(x-.67,x+.67,.2,1.11,ground,1.02,green);
    box(x-.67,x+.67,1.03,1.11,1.02,2.28,oak);
    box(x-.74,x+.74,.09,1.16,1.01,1.09,oak);
    for(const s of [-1,1]){
      const u=x+s*.62;
      box(u-.045,u+.045,.2,.29,1.08,2.29,green);
      if(!light){
        box(u-.045,u+.045,.29,1.03,1.08,1.21,green);
        wall(u-.036,u+.036,.18,.15,.99,gorse);
      }
    }
    if(!light){
      wall(x-.53,x+.53,.18,.24,.9,oak);
      wall(x-.47,x+.47,.16,.3,.84,green);
      wall(x-.57,x+.57,1.01,1.19,2.16,rush);
      box(x-.67,x+.67,.2,1.1,2.19,2.29,green);
    }
    const corners=[[x-.87,.03],[x+.87,.03],[x+.87,1.26],[x-.87,1.26]];
    for(let i=0;i<4;i++){
      const [u,v]=corners[i],[w,d]=corners[(i+1)%4];
      const at=(j,h)=>[u+(w-u)*j/9,h,v+(d-v)*j/9];
      for(let j=0;j<9;j++){
        const shade=j%2?green:chalk;
        face(shade,at(j,2.28),at(j+1,2.28),[x,2.87,.65]);
        face(shade,at(j,2.15),at(j+1,2.15),at(j+1,2.28),at(j,2.28));
        if(!light)face(shade,at(j,2.15),at(j+.5,2.09),at(j+1,2.15));
      }
    }
    round(x,.65,2.84,3.02,.065,.024,gold,6);
  }
  // Laird 188. Twin drums and a high bridge above the low entry.
  function drogheda() {
    top(.02,11.29,-.66,9.75,.09,sand);
    paving(4.03,7.25,-.64,9.71);
    for(let i=0;i<2;i++) {
      const x=i?9.12:2.2;
      booth(i?7.97:3.35);
      drum(x,3.23,12.33,1.93);
      standard(x,3.23,12.32,18.28,2.93,!i);
      const a=i?7.21:.18;
      box(a,a+3.91,4.81,8.87,ground,3.06,lime);
      box(a-.11,a+4.03,4.66,9,3,3.22,slate);
      turn(i?7.21:4.09,i?8.87:4.81,i?3:1);
      pane(2.03,0,1.08,2.25,1.34);
      box(.57,3.49,-.19,.06,1,1.1,oak);
      if(!light)banner(2.03,-.12,2.51,2.3,.48,'TICKETS');
      turn();
    }
    const x=5.66;
    arch(x,2.62,3.84,2.75,1.68,1.07,4.48,ash);
    arch(x,2.78,3.68,8.65,1.83,.85,11.57,ash);
    box(3.96,7.36,2.43,2.71,4.26,4.53,sand);
    teeth(4.04,7.28,2.56,4.53,4);
    teeth(3.98,7.34,2.78,11.57,5);
    for(let i=0;i<7;i++)box(4.15+.47*i,4.37+.47*i,2.13,2.85,9.84,10.14,grey);
    banner(x,2.21,10.09,3.68,1.12,'IRISH VILLAGE',chalk,black,'sans');
    if(!light)bannerBack(x,3.78,10.12,2.96,1,'IRISH VILLAGE');
  }
  function bannerBack(x,z,y,w,h,text){
    turn(x,z,2);banner(0,0,y,w,h,text);turn();
  }
  // Laird 165. Stepped pointed arch, shallow corner turrets on tapered
  // corbels and the rows of white and dark lettering above and below.
  function cashel(){
    top(.01,16.06,-.62,5.93,.091,ash);
    paving(4.93,11.11,-.61,5.86);
    for(const s of [-1,1]){
      const x=8.04+6.52*s,a=s<0?.36:11.28;
      box(a,a+4.44,.61,5.71,ground,11.76,grey);
      rubble(a,a+4.44,.61,.12,11);
      const u=s<0?.28:13.36;
      pane(u+1.22,.61,1,1.29,1.18);
      box(u+.33,u+2.1,.18,.65,.91,1.06,oak);
      if(!light)banner(u+1.22,.44,2.39,1.96,.46,'TICKETS');
      round(x,1.08,5.33,7.54,.18,.77,grey,9);
      round(x,1.08,7.54,13.89,.77,.77,ash,9);
      round(x,1.08,13.89,14.5,.78,1.03,grey,9);
      round(x,1.08,14.5,14.88,1.03,1.03,sand,9);
      round(x,1.08,14.88,15.53,.85,.14,slate,9);
      for(let j=0;j<8;j++){
        const a=j*PI/4;
        turn(x+.89*sin(a),1.08-.89*cos(a),j/2);
        box(-.18,.18,-.12,.13,14.87,15.21,ash);
        if(!light)box(-.115,.115,-.09,.23,14.09,14.54,flint);
      }
      turn();
      standard(x,1.08,15.31,18.74,3.14,s<0,s>0);
    }
    arch(8.04,.61,5.71,4.38,3.24,4.07,11.75,grey,true);
    box(.25,15.83,.28,5.86,11.33,11.96,ash);
    teeth(1.97,14.1,.29,11.96,8);teeth(.24,15.84,5.42,11.96,10);
    for(let i=0;i<20;i++)box(2.29+i*.596,2.54+i*.596,.29,.7,11,11.4,flint);
    banner(8.04,.41,9.79,8.91,1.17,'IRISH VILLAGE.');
    box(5,11.08,3,3.14,4.68,5.5,lime);
    lettering(face,'IRISH VILLAGE',8.04,4.8,2.98,5.54,.56,green);
    for(const x of [5.13,10.95])box(x-.024,x+.024,3.03,3.09,5.49,6.54,oak);
    for(let j=0;j<2;j++){
      turn(j?15.73:.35,j?.72:5.63,j?1:3);
      if(!light)banner(2.45,-.055,9.87,4.93,1.03,'IRISH VILLAGE');
      teeth(.23,4.76,-.08,11.96,3);
    }
    turn();
  }
  // Thatch rolled over the eaves. Raise the drips over each opening
  // and split full-detail courses into bundles along the visible edge.
  function cottage(w,d,storeys=1,shade=lime,gable=false) {
    const h=storeys===2?5.65:3.04,r=h+d*.32,m=w/2;
    box(0,w,0,d,ground,h+.19,shade);
    for(const x of [w*.185,m,w*.815]) {
      const door=x===m;
      pane(x,0,door?.12:.93,door?1.14:.88,door?2.13:1.16,door);
      if(storeys===2)pane(x,0,3.65,1.04,1.31);
      if(!light){
        wall(x+.49,x-.49,d+.024,.95,2.12,slate);
        wall(x+.024,x-.024,d+.04,.95,2.12,chalk);
      }
    }
    if(!light)for(const [x,a] of [[0,-1],[w,1]]){
      face(slate,[x+a*.021,1,d/2-.44*a],[x+a*.021,1,d/2+.44*a],
        [x+a*.021,2.27,d/2+.44*a],[x+a*.021,2.27,d/2-.44*a]);
    }
    if(gable){
      // The dairy range faces the Midway end-on in Shepp 487.
      const a=[-.2,h,-.14],b=[w+.2,h,-.14],p=[m,r,-.14];
      const back=([x,y])=>[x,y,d+.14];
      face(shade,a,b,p);face(shade,back(b),back(a),back(p));
      face(rush,back(a),a,p,back(p));
      face(straw,p,b,back(b),back(p));
      for(const [x,y] of [a,b]){
        const v=[x,y,-.18],u=[x,y-.17,-.18],f=[m,r,-.18],g=[m,r-.17,-.18];
        face(oak,...(x<m?[u,g,f,v]:[g,u,v,f]));
      }
      if(!light)box(m-.11,m+.11,-.2,d+.2,r-.09,r+.09,oak);
      banner(m,-.23,h+.13,w*.58,.61,'THE IRISH VILLAGE');
      return;
    }
    const edge=[[-.29,-.34],[w+.29,-.34],[w+.29,d+.31],[-.29,d+.31]];
    const ridge=[[d*.23,d/2],[w-d*.23,d/2],[w-d*.23,d/2],[d*.23,d/2]];
    for(let k=0;k<4;k++){
      const j=(k+1)%4;
      const n=light?(k===0?6:1):k===0?22:4;
      function at(i){
        const u=i/n,a=1-u;
        const x=edge[k][0]*a+edge[j][0]*u,z=edge[k][1]*a+edge[j][1]*u;
        const b=h-.26+.14*cos(6*PI*u)+(i===0||i===n?0:.036*sin(i*19));
        return [[x,b,z],[x,b+.31,z],[ridge[k][0]*a+ridge[j][0]*u,r,d/2]];
      }
      for(let i=0;i<n;i++){
        const [a,b,p]=at(i),[c,e,q]=at(i+1);
        face(rush,a,c,e,b);
        const tint=light?straw:['#b09561','#b99f6b','#aa905f','#b3985c'][(i*17+k)%4];
        face(tint,b,e,q,k%2?null:p);
        if(!light&&k===0)face(gorse,b,[b[0]+.047,b[1]-.42,b[2]-.027],[b[0]+.094,b[1],b[2]-.015]);
      }
    }
    if(!light)box(d*.23,w-d*.23,d/2-.13,d/2+.13,r-.13,r+.09,rush);
    const a=w*.7;
    box(a,a+.62,d/2-.27,d/2+.27,r-.5,r+.78,ash);
    if(!light)box(a-.07,a+.69,d/2-.34,d/2+.34,r+.69,r+.88,flint);
    if(!light)round(a+.3,d/2,r+.86,r+1.06,.13,.16,oak,7);
  }
  // Shepp 489. The low striped lattice porch, arced welcome and shield
  // distinguish the two-storey cottage from the surrounding workshops.
  function welcome(){
    cottage(9,6.16,2);
    for(const x of [.31,3.27,5.73,8.69]){
      box(x-.21,x+.21,-1.64,-1.42,ground,2.72,oak);
      if(!light)for(let i=0;i<12;i++){
        const y=.1+i*.18;
        for(let j=0;j<2;j++){
          const v=x+(j?.21:-.21),u=2*x-v,z=-1.66-j*.01;
          const p=[[v,y,z],[u,y+.37,z],[u,y+.43,z],[v,y+.06,z]];
          face(lime,...(j?p.reverse():p));
        }
      }
    }
    face(slate,[-.09,2.62,-1.85],[9.09,2.62,-1.85],[9.09,3.43,.07],[-.09,3.43,.07]);
    box(-.09,9.09,-1.86,-1.69,2.56,2.67,oak);
    box(2.54,6.46,-1.92,-1.81,2.73,3.87,lime);
    wall(2.61,6.39,-1.94,2.8,3.8,green);
    const lift=x=>.39-.172*(x-4.5)**2;
    const warp=(c,...ps)=>face(c,...ps.map(([x,y,z])=>[x,y+lift(x),z]));
    lettering(warp,'CEAD MILE FAILTE',4.5,2.94,-1.96,3.37,.333,lime,'roman');
    for(const x of [2.88,6.12]){
      for(const [dx,dy] of [[.088,0],[-.088,0],[0,.105]]) {
        const p=i=>[x+dx+.09*cos(i*PI/3),3.51+dy+.09*sin(i*PI/3),-1.97];
        for(let j=1;j<5;j++)face(gorse,p(0),p(j),p(j+1));
      }
    }
    const v=(x,y)=>[4.5+x,y,-1.68];
    face(ash,v(-.55,4.44),v(.55,4.44),v(.55,5.64),v(-.55,5.64));
    face(ash,v(-.55,4.44),v(0,3.86),v(.55,4.44));
    wall(4.09,4.91,-1.71,4.44,5.43,green);
    face(gold,[4.15,5.22,-1.76],[4.83,5.08,-1.76],[4.83,5.22,-1.76],[4.15,5.36,-1.76]);
    face(gold,[4.16,4.54,-1.76],[4.67,4.54,-1.76],[4.83,5.23,-1.76],[4.56,4.68,-1.76]);
    for(let i=0;i<6;i++)wall(4.22+.09*i,4.26+.09*i,-1.73,4.63-.023*i,5.21,gold);
    box(4.46,4.54,-1.64,-1.53,3.56,5.8,oak);
  }
  function cross(x,z) {
    box(x-.6,x+.6,z-.4,z+.4,ground,.31,flint);
    box(x-.39,x+.39,z-.32,z+.32,.3,.71,ash);
    box(x-.14,x+.14,z-.14,z+.14,.68,4.14,sand);
    box(x-.86,x+.86,z-.12,z+.12,3,3.29,ash);
    const n=light?12:24;
    const p=(i,r,d)=>[x+r*cos(i*2*PI/n),3.14+r*sin(i*2*PI/n),z+d];
    for(let i=0;i<n;i++){
      for(const a of [-.094,.094]){
        const r=a<0?.62:.44,s=1.06-r;
        face(sand,p(i,r,a),p(i+1,r,a),p(i+1,s,a),p(i,s,a));
      }
      face(grey,p(i,.62,-.094),p(i,.62,.094),p(i+1,.62,.094),p(i+1,.62,-.094));
    }
  }
  function paired(x,z,y) {
    wall(x-.48,x+.48,z-.036,y-.06,y+1.31,sand);
    for(const s of [-1,1])wall(x+s*.19-.12,x+s*.19+.12,z-.059,y,y+1.21,black);
    if(!light)box(x-.54,x+.54,z-.14,z,y-.14,y-.053,flint);
  }
  // The two faces in Shepp 487 have different inscriptions. A projecting
  // walk crowns the keep and an extra stair turret rises on the right.
  function blarney(){
    const x=12.17,z=11.73,w=10.83,d=8.16,h=14.58;
    box(x,x+w,z,z+d,ground,h,grey);
    box(x-.35,x+w+.35,z-.35,z+d+.35,h-.61,h,ash);
    for(let i=0;i<4;i++){
      turn(x+(i===1||i===2?w:0),z+(i>=2?d:0),i);
      const W=i%2?d:w;
      rubble(0,W,0,.28,h-.78);
      for(let j=0;j<3;j++){
        paired(W*.34,0,3.74+j*3.08);
        paired(W*.79,0,3.74+j*3.08);
      }
      if(i===0)pane(3.46,0,.13,1.4,2.43,true);
      if(!light)for(let j=0;j<11;j++){
        const a=(j+.5)*W/11;
        box(a-.145,a+.145,-.39,.04,h-1.13,h-.58,flint);
        box(a-.19,a+.19,-.46,.06,h-.81,h-.58,ash);
      }
      teeth(.03,W-.03,-.32,h,i%2?6:8);
      if(!i)banner(W/2,-.54,h-.34,W,.99,'BLARNEY CASTLE');
      if(i===3&&!light)banner(W/2,-.55,h-.33,W,.95,'VILLAGE OF IRISH INDUSTRIES');
    }
    turn();
    box(x+w-.64,x+w+2.16,z+1.23,z+5.4,ground,h+1.34,grey);
    teeth(x+w-.64,x+w+2.16,z+1.23,h+1.34,3);
    for(let j=0;j<4;j++)wall(x+w+.76,x+w+1.03,z+1.19,2.67+j*3.24,3.84+j*3.24,black);
    turn(x+w+2.16,z+1.23,1);
    rubble(0,4.17,0,.18,h+1.2);
    for(let j=0;j<4;j++)paired(2.06,0,2.17+j*3.25);
    teeth(0,4.17,0,h+1.34,4);
    turn();
    standard(x+.55,z+.58,h,20.65,3.1,true);
    standard(x+.55,z+d-.61,h,19.89,2.97);
    standard(x+w+1.26,z+2.15,h+1.29,23.25,3.54);
    standard(x+w-.81,z+d-.61,h,19.89,2.76,true,false);
  }
  // A covered walk with paired colonnettes, open on the axis of the
  // portal. End openings lead towards the cottages in the outer range.
  function cloister(){
    const z=4.41,x=24.53;
    paving(x-.35,x+13.95,.13,z+.52);
    box(x-.35,x+13.95,z-4.31,z+.61,3.55,3.86,slate);
    for(let j=0;j<=5;j++){
      const a=x+j*13.6/5;
      box(a-.23,a+.23,z-.19,z+.21,ground,.38,flint);
      for(const s of [-1,1])round(a+s*.107,z,.34,2.64,.104,.082,ash,6,false);
      box(a-.23,a+.23,z-.21,z+.21,2.46,2.67,sand);
      if(j<5)arch(a+13.6/10,z-.16,z+.16,2.63,13.6/10,.78,3.69,grey);
    }
  }
  function aberdeen(){
    top(0,40.5,0,31.31,.09,'#c9b792');
    for(let j=0;j<3;j++){
      turn(.54+j*7.61,.4);
      cottage(7.42,5.64,1,j===0?lime:chalk,j!==2);
    }
    turn(.61,.28,0);
    top(0,22.7,5.86,7.5,.103,sand);
    for(let j=0;j<3;j++) {
      turn(6,6.42+j*6.54,1);
      cottage(6.23,5.57,1,j%2?lime:sand);
      turn(35.03,12.65+j*6.54,3);
      cottage(6.23,5.1,1,j%2?sand:chalk);
    }
    for(let j=0;j<5;j++) {
      turn(.44+j*7.99,26.19);
      cottage(7.78,4.75,1,j%2?chalk:lime);
    }
    turn();
    box(39.55,40.08,.2,6.29,ground,2.46,lime);
    box(23.51,24.55,.25,4.82,ground,3.67,ash);
    box(38.13,39.77,.19,4.82,ground,3.67,ash);
    cloister();
    top(11.11,26.31,10.89,20.8,.11,'#75824b');
    top(15.02,16.3,10.83,11.79,.12,sand);
    cross(9.64,13.07);
    blarney();
  }
  function keep(){
    // The keep and broken hall wall stand across the end of the court.
    box(.28,9.14,23.42,32.11,ground,10.26,grey);
    rubble(.28,9.14,23.42,.43,10.2);
    for(let j=0;j<2;j++)for(let i=0;i<2;i++)paired(2.63+3.92*i,23.42,4.32+3.1*j);
    pane(4.59,23.42,.1,1.44,2.31,true);
    box(.09,9.35,23.19,32.28,9.91,10.47,sand);
    teeth(.09,9.33,23.2,10.47,7);
    teeth(.09,9.33,31.78,10.47,7);
    standard(4.59,27.7,10.41,14.67,2.89);
    round(1.73,24.69,ground,12.94,1.55,1.38,ash);
    round(1.73,24.69,12.91,13.26,1.52,1.52,grey);
    round(1.73,24.69,13.26,15.24,1.64,0,slate);
    for(const h of [8.76,11.25])wall(1.56,1.9,23.23,h,h+1.05,black);
    box(9.14,25.87,26,32.11,ground,4.02,grey);
    box(9.14,25.87,26.48,31.82,4,4.21,slate);
    for(let j=0;j<4;j++){
      const a=9.15+4.17*j;
      const h=[8.51,7.94,6.73,5.89][j];
      box(a,a+4.15,25.71,26.47,ground,h,ash);
      rubble(a,a+4.15,25.71,.27,h);
      for(let k=0;k<5;k++)box(a+k*.81,a+k*.81+.83,25.72,26.44,h,h+.15+((k*19+j*2)%5)*.2,grey);
      pane(a+2.07,25.71,.91,1.43,1.88);
      if(j<3)paired(a+2.09,25.71,h-2.29);
    }
  }
  function dye(x,z,c) {
    round(x,z,ground,.64,.32,.43,oak,10,false);
    round(x,z,.55,.62,.43,.43,flint,10,false);
    round(x,z,.64,.646,.43,.38,sand,10,false);
    round(x,z,.56,.63,.36,.38,c,10);
  }
  // Cameron, p. 652, puts the garden between the cottages. Shepp's
  // porch view shows a low edge against the pale walk. The lawn, drifts
  // of summer flowers and their colours inside that edge are inferred.
  function border(side){
    const edge=side?14.63:8.76, inward=side?-1:1;
    // Carry an uneven strip of dark soil right under the leaves.
    const lip=i=>[edge+inward*(1.29+.19*sin(i*2.17+side)),.2,6.18+i*1.111];
    for(let i=0;i<10;i++){
      const a=lip(i), b=lip(i+1), u=[edge,.225,a[2]], v=[edge,.225,b[2]];
      const soil=['#785c40','#725638','#6d533b'][(i+side)%3];
      if(side)face(soil,a,u,v,b); else face(soil,u,a,b,v);
    }
    const greens=['#516e36','#789545','#3b5d34','#879e56'];
    for(let j=0;j<10;j++){
      const phase=2.39*j+side*4.1;
      const x=edge+inward*(.7+.15*sin(phase)),z=6.78+j*1.1+.065*cos(phase);
      const root=[x,.195,z];
      // A low mound of shaded earth around the base of each rosette.
      const mound=k=>[x+.47*cos(k*PI/3),.197,z+.52*sin(k*PI/3)];
      for(let k=0;k<6;k++)face('#4f4128',[x,.246,z],mound(k),mound(k+1));
      for(let i=0;i<(light?8:13);i++){
        const a=phase+i*2.4, c=cos(a),s=sin(a);
        const d=.57+.14*sin(i*7+phase), h=.46+.115*cos(i*9-phase);
        const at=(r,y,w=0)=>[x+c*r-s*w,y,z+s*r+c*w];
        const left=at(.58*d,h+.12,-.137),right=at(.58*d,h+.12,.137);
        const tip=at(d,h-.041),color=greens[(i+j)%4];
        if(light)face(color,root,left,tip,right);
        else {
          // A folded blade rolls over either side of the lower midrib.
          const rib=at(.6*d,h+.078);
          face('#38562d',root,left,rib);
          face(color,root,rib,right);
          face(color,left,tip,rib);
          face(greens[(i+j+1)%4],rib,tip,right);
        }
      }
      const tint=['#e9c270','#d56945','#af4141','#f3dfac'][Math.floor(j/3+side)%4];
      for(let i=0;i<(light?2:4);i++){
        const a=i*2.39+phase,c=cos(a),s=sin(a);
        const r=.22+.12*cos(7*a), h=.71+.11*sin(3*a)+.055*cos(phase);
        const u=x+c*r,v=z+s*r,head=[u,h,v];
        // A narrow, three-sided stalk meets the underside of the bloom.
        const foot=k=>[u+.011*cos(k*2*PI/3),.193,v+.011*sin(k*2*PI/3)];
        for(let k=0;k<3;k++)face('#43613a',foot(k),foot(k+1),head);
        if(!light)for(const dir of [-1,1]){
          const l=h-.19+dir*.048, dx=c*dir, dz=s*dir;
          face(greens[(i+j)%4],[u,l,v],[u+.071*dx+.044*dz,l+.06,v+.071*dz-.044*dx],
            [u+.166*dx,l+.08,v+.166*dz],[u+.071*dx-.044*dz,l+.06,v+.071*dz+.044*dx]);
        }
        const petal=(t,d,lift)=>[u+d*cos(t),h+lift-.42*d*cos(t-a),v+d*sin(t)];
        const radius=(light?.113:.089)+.023*cos(4*a);
        for(let k=0;k<5;k++){
          const b=a+k*2*PI/5;
          const l=petal(b-.60,.79*radius,.02), m=petal(b+.60,.79*radius,.02);
          if(light)face(tint,head,l,m);
          else face(tint,head,l,petal(b,radius,.047),m);
        }
        // Rise from the receptacle so the contrasting eye stays attached.
        const eye=[u,h+.033,v];
        for(let k=0;k<3;k++)face(gold,eye,petal(a+k*2*PI/3,.029,0),petal(a+(k+1)*2*PI/3,.029,0));
      }
    }
  }
  function garden(){
    top(0,26.18,-.55,32.47,.089,'#c6ae87');
    top(4.11,7.12,-.59,23.45,.102,sand);
    top(7.12,19.82,18.22,20.48,.102,sand);
    top(8.16,17.67,2.32,4.82,.102,sand);
    turn(3.25,.43,1);cottage(7.36,2.85);
    turn(3.25,8.22,1);cottage(7.44,2.85,1,chalk);
    turn(3.25,16.12,1);cottage(6.85,2.85);
    turn(19.43,9.93,3);welcome();
    turn(20.07,17.99,3);cottage(7.55,5.73);
    turn(20.07,25.67,3);cottage(7.36,5.73,1,sand);
    turn();
    for(let i=0;i<3;i++)dye(3.76,1.14+i*.89,['#915139','#97622c','#6b513a'][i]);
    cross(16.25,11.42);
    box(8.65,14.74,6.07,17.4,ground,.19,flint);
    top(8.76,14.63,6.18,17.29,.2,'#718344');
    border(0);border(1);
    // Sloping cap on the existing curb. Recessed joins between lengths.
    for(const side of [0,1]){
      turn(side?14.74:8.65,side?17.4:6.07,side?2:0);
      for(const [n,w,end] of [[13,11.33,false],[7,5.87,true]]){
        const point=(x,z,h)=>end?[5.98-z,h,x]:[x,h,z];
        for(let j=0;j<n;j++){
          const a=j*w/n+.007, b=(j+1)*w/n-.007;
          const c=[ash,grey,'#b1ac99'][(j*7+side)%3];
          face(c,point(0,a,.188),point(.022,a,.231),point(.022,b,.231),point(0,b,.188));
          face(c,point(.022,a,.231),point(.11,a,.228),point(.11,b,.228),point(.022,b,.231));
          face(c,point(.11,a,.228),point(.11,a,.189),point(.11,b,.189),point(.11,b,.228));
        }
      }
    }
    turn();
    keep();
  }
  frame(1,hart?0:2);
  if(hart)drogheda(); else cashel();
  frame(0,hart?1:2);
  if(hart)garden(); else aberdeen();
}
