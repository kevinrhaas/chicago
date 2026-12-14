// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';

// Street in Cairo. The temple occupies the west end, the mosque stands to
// the left of the exhibit walk and the two-storey kiosk faces down it.
// Orient the local front to each lane, following all four registered corners.
export function drawCairo(record,datum,bottom,{light,strip,vertex,stair}) {
  const {sin,cos,PI,hypot}=Math;
  const ivory='#f5e5c6', stucco='#e8d0ae', sand='#cba884', red='#984e37';
  const stone='#ac8668', roof='#a48167', umber='#624236', dark='#302727';
  const blue='#415969', wood='#8d5a41', ochre='#b58553', gilt='#d3a34d';
  const base=bottom-datum;
  let xy,width,depth;
  function orient(part,side=0) {
    const hull=record.parts[part].pts;
    const [p,q,r,s]=hull.map((_,i)=>hull[(i+side)%4]);
    width=hypot(q[0]-p[0],q[1]-p[1]);
    depth=hypot(s[0]-p[0],s[1]-p[1]);
    xy=(x,z)=>{
      const u=x/width+.5,v=z/depth;
      const at=i=>((1-u)*p[i]+u*q[i])*(1-v)+((1-u)*s[i]+u*r[i])*v;
      return [at(0),at(1)];
    };
  }
  function v([x,y,z],color) { vertex(xy(x,z),datum+y,color); }
  function face(color,a,b,c,d) {
    v(a,color); v(b,color); v(c,color);
    if (d) { v(a,color); v(c,color); v(d,color); }
  }
  function panel(a,b,z,y,h,color) { strip(xy(a,z),xy(b,z),datum+y,datum+h,color); }
  function lid(a,b,f,t,y,color) {
    face(color,[a,y,f],[b,y,f],[b,y,t],[a,y,t]);
  }
  function box(a,b,f,t,y,h,color,cap=color) {
    panel(a,b,f,y,h,color);
    panel(b,a,t,y,h,color);
    strip(xy(b,f),xy(b,t),datum+y,datum+h,color);
    strip(xy(a,t),xy(a,f),datum+y,datum+h,color);
    lid(a,b,f,t,h,cap);
    if (y>.2) lid(b,a,f,t,y,umber);
  }
  function plinth() { box(-width/2,width/2,0,depth,base,.12,sand); }
  function screen(x,z,y,h,r,color=wood) {
    const a=xy(x-r,z),b=xy(x+r,z),lo=datum+y,hi=datum+h;
    vertex(a,lo,color,.005,0); vertex(b,lo,color,.43,0); vertex(b,hi,color,.43,1);
    vertex(a,lo,color,.005,0); vertex(b,hi,color,.43,1); vertex(a,hi,color,.005,1);
  }
  function line(x,y,u,v,w,z,tint) {
    const k=w*.5/hypot(u-x,v-y),dx=(v-y)*k,dy=(x-u)*k;
    face(tint,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z]);
  }
  function disc(x,z,y,r,tint,n=8) {
    const pt=i=>[x+r*cos(i*2*PI/n),y+r*sin(i*2*PI/n),z];
    for (let i=1;i<n-1;i++) face(tint,pt(0),pt(i),pt(i+1));
  }
  // The western court. Axes, batter and levels follow the frontal Luksor
  // view. The side photograph shows the coves turning around both returns.
  orient(1);
  plinth();
  box(-8.48,8.48,5.66,depth,.1,6.45,sand,roof);
  for (const s of [-1,1]) {
    const a=4.9*s-3.18,b=a+6.36;
    const l=a-.33,r=b+.33;
    strip(xy(l,5),xy(r,5),datum+.1,datum+9.75,stucco,xy(b,5),xy(a,5));
    strip(xy(r,5),xy(r,9.4),datum+.1,datum+9.75,sand,xy(b,9.4),xy(b,5));
    strip(xy(l,9.4),xy(l,5),datum+.1,datum+9.75,sand,xy(a,5),xy(a,9.4));
    panel(b,a,9.4,6.43,9.75,sand);
    box(a-.04,b+.04,4.945,9.46,9.69,9.78,umber);
    for (let i=0;i<4;i++) {
      const edge=[a,b,b,a],z=[5,5,9.4,9.4],j=(i+1)%4;
      const dx=k=>edge[k]===a?-1:1,dz=k=>z[k]===5?-1:1;
      const n=i%2?12:18;
      const p=(u,d)=>xy(edge[i]+dx(i)*d+u*(edge[j]-edge[i]+(dx(j)-dx(i))*d),
        z[i]+dz(i)*d+u*(z[j]-z[i]+(dz(j)-dz(i))*d));
      for (let k=0;k<n;k++) {
        const u=k/n,v=(k+1)/n;
        strip(p(u,0),p(v,0),datum+9.78,datum+10.97,ivory,p(v,.39),p(u,.39));
        const w=(k+.73)/n;
        strip(p(u,.022),p(w,.022),datum+9.78,datum+10.97,blue,p(w,.412),p(u,.412));
      }
    }
    box(a-.42,b+.42,4.58,9.82,10.96,11.05,ivory,roof);
    // Pigmented registers. Symbolic riders, seated figures and bands of
    // processional relief suggest the painted scenes without inventing text.
    for (const y of [2.22,2.92,3.62,6.35,7.12,7.82,8.43])
      panel(a,b,4.958,y,y+.047,umber);
    for (let j=0;j<6;j++) {
      const x=a+.55+j*1.05;
      panel(x-.23,x+.05,4.932,8.6,9.01,j%2?red:blue);
      disc(x-.09,4.915,9.14,.127,umber,6);
      line(x-.12,8.73,x+.21,8.73,.14,4.91,wood);
      line(x+.19,8.74,x+.27,8.45,.102,4.912,umber);
      if (!light) {
        line(x+.06,8.89,x+.29,9.02,.067,4.91,stone);
        line(x+.3,8.55,x+.3,9.3,.035,4.923,umber);
        for (const y of [6.55,7.32,8.01]) {
          panel(x-.35,x+.29,4.945,y,y+.045,ochre);
          for (let k=-1;k<=1;k++)
            line(x+k*.27,y,x+k*.24+.09,y+.26-(j+k)%2*.12,.051,4.926,k?wood:blue);
        }
      }
    }
    const center=4.9*s,hub=center+s*1.44;
    disc(hub,4.92,4.02,.38,umber);
    disc(hub,4.89,4.02,.299,stucco);
    for (let j=0;j<3;j++)
      line(hub-.32*cos(j*PI/3),4.02-.32*sin(j*PI/3),hub+.32*cos(j*PI/3),4.02+.32*sin(j*PI/3),.04,4.87,wood);
    line(hub-.15,4.55,hub+.15,4.55,.43,4.9,red);
    line(hub,4.66,hub+s*.08,5.52,.36,4.92,blue);
    disc(hub+s*.09,4.91,5.79,.18,umber);
    line(hub,5.34,hub-.66*s,5.56,.126,4.88,wood);
    line(hub-.66*s,5.1,hub-.66*s,6.05,.054,4.89,umber);
    const horse=center-s*1.51;
    line(horse-.61,4.65,horse+.61,4.65,.48,4.92,ochre);
    line(horse-.53*s,4.56,horse-.92*s,5.22,.36,4.9,wood);
    line(horse-.87*s,5.24,horse-1.28*s,5.03,.22,4.89,umber);
    for (const dir of [-1,1])
      line(horse+dir*.46,4.58,horse+dir*.83,3.68,.102,4.9,wood);
    for (let j=0;j<16;j++) {
      const x=a+.21+j*.396;
      for (const y of [2.31,3.01]) {
        panel(x-.123,x+.123,4.91,y,y+.39,j%2?blue:wood);
        if (!light) disc(x,4.92,y+.47,.102,umber,5);
      }
    }
    // Two separate tapering obelisks, each with a four-faced pyramidion.
    const x=s*4.84;
    const pt=(i,y,r)=>[x+(i===0||i===3?-r:r),y,2.1+(i<2?-r:r)];
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(ochre,pt(i,.1,.77),pt(j,.1,.77),pt(j,15.92,.404),pt(i,15.92,.404));
      face(gilt,pt(i,15.92,.404),pt(j,15.92,.404),[x,16.93,2.1]);
    }
    if (!light) for (let j=0;j<19;j++) {
      const y=1.03+.76*j,z=1.307+.023*y;
      line(x-.14,y,x+.1,y+.28,.044,z,stone);
      panel(x-.13,x+.14,z-.011,y+.32,y+.38,sand);
    }
    // Low courtyard returns, leaving both obelisks clear from the Midway.
    const e=width/2-.052;
    const start=s>0?8.45:-e,end=s>0?e:-8.45;
    box(start,end,4.26,depth-.24,.1,s>0?6.77:5.36,stucco,roof);
    box(start,end,.32,4.4,.1,2.66,sand);
    for (let i=0;i<4;i++) screen(start+1.71+i*2.85,4.211,3.72,4.94,.51);
    const edge=s*8.39;
    box(edge-.72,edge+.72,.079,1.78,.1,5.9,stucco);
    box(edge-.87,edge+.87,.005,1.86,5.87,6.09,sand);
  }
  box(-2.03,2.03,4.66,6,.1,6.49,sand);
  panel(-.76,.76,4.6,.43,4.12,dark);
  // The apron and steps fall inside the temple's surveyed lot. Leave
  // enough of the top step in front of the closed door to stand there.
  const templeSteps=[[3.45,.21],[3.71,.32],[3.97,.43]];
  for (const [z,h] of templeSteps) box(-1.06,1.06,z,4.7,.1,h,stucco);
  stair?.(xy,{left:-1.06,right:1.06,end:4.6,treads:[[0,.12],...templeSteps]},1);
  box(-.81,.81,4.51,4.67,2.28,4.05,stone);
  // The close view of the Egyptian Theatre resolves this little card
  // above the opening and the striped booth's projecting ticket notice.
  panel(-.291,.291,4.486,2.31,2.82,ivory);
  lettering(face,'19',0,2.353,4.453,.212,.144,dark,'roman');
  if (!light) {
    lettering(face,'CATALOGUE',0,2.677,4.453,.523,.088,dark);
    lettering(face,'NUMBER',0,2.537,4.453,.464,.105,dark);
    for (const s of [-1,1]) panel(s*.185-.045,s*.185+.045,4.449,2.422,2.437,umber);
    panel(-.204,.204,4.48,2.89,3.27,stucco);
    face(umber,[-.079,2.954,4.45],[.079,2.954,4.45],[.146,3.25,4.45],[-.146,3.25,4.45]);
    panel(-.099,.099,4.423,3.127,3.169,ochre);
  }
  strip(xy(-2,4.59),xy(2,4.59),datum+6.08,datum+7.07,ochre,xy(2.27,3.92),xy(-2.27,3.92));
  box(-2.31,2.31,3.88,5.17,7.05,7.18,stucco);
  panel(-1.61,1.61,4.08,6.51,6.74,blue);
  panel(-1.36,1.36,4.24,6.35,6.52,umber);
  disc(0,3.95,6.5,.323,red,12);
  box(1.86,2.97,2.62,3.88,.1,2.89,wood);
  for (let j=0;j<9;j++) panel(1.86,2.97,2.592,.22+j*.29,.34+j*.29,stucco);
  panel(2.12,2.68,2.56,1.21,1.81,dark);
  box(1.8,3.03,2.56,3.93,2.83,2.99,roof);
  panel(1.54,2.35,2.54,1.962,2.614,umber);
  lettering(face,'TICKET',1.945,2.357,2.516,.69,.166,ivory);
  lettering(face,'OFFICE',1.945,2.124,2.516,.67,.166,ivory);
  // Looking down from the Wheel, the west gate is hyphenated.
  lettering(face,'CAIRO-STREET',14.729,5.51,4.207,7.435,.726,dark);
  // The photographed placard above the booth is badly faded. The
  // close-up confirms the two lines starting with SACRED. The side
  // view of the west pylon resolves the temple name and spelling.
  box(1.887,2.995,2.61,2.689,2.951,4.187,umber);
  panel(1.917,2.965,2.581,2.996,4.142,ivory);
  lettering(face,'LUKSOR',2.441,3.765,2.549,.645,.123,dark,'roman');
  if (!light) {
    lettering(face,'EGYPTIAN TEMPLE',2.441,3.935,2.549,.956,.131,umber);
    panel(2.182,2.7,2.549,3.661,3.682,wood);
    lettering(face,'SACRED TOMBS',2.441,3.429,2.549,.886,.097,wood);
    lettering(face,'SACRED MUSIC',2.441,3.254,2.549,.886,.097,wood);
  }
  // Right jamb. The lower line fades out, so stop at SOUVENIR.
  const jamb=8.727;
  panel(jamb-.339,jamb+.339,.049,.43,5.78,ivory);
  let level=4.267;
  for (const ch of 'TINTYPE PHOTOS') {
    if (ch!==' ') lettering(face,ch,jamb,level,.013,ch==='I' ? .176 : .286,.201,dark,'roman');
    level-=.253;
  }
  if (!light) {
    const word=(text,y,w,h,slope=0)=>{
      const slant=([x,b,z])=>[x,b+(x-jamb)*slope,z];
      const draw=(ink,...quad)=>face(ink,...quad.map(slant));
      lettering(draw,text,jamb,y,.013,w,h,dark);
    };
    for (let i=0;i<4;i++) {
      const dx=.079*cos(PI*i/4),dy=.079*sin(PI*i/4);
      line(jamb-dx,5.682-dy,jamb+dx,5.682+dy,.018,.012,umber);
    }
    word('HAVE',5.435,.482,.126);
    word('YOUR',5.302,.364,.083);
    word('PICTURE',5.057,.569,.165,.254);
    word('TAKEN',4.914,.365,.086,.157);
    word('ON A',4.77,.324,.103);
    word('DONKEY',4.581,.536,.144);
    word('A SUITABLE',.789,.585,.119,.196);
    word('SOUVENIR',.564,.581,.168);
  }
  function lathe(x,z,levels,n=light?8:16,phase=0) {
    const at=(i,r)=>xy(x+r*sin(i*2*PI/n+phase),z-r*cos(i*2*PI/n+phase));
    for (let k=1;k<levels.length;k++) {
      const [y,a]=levels[k-1],[h,b,color]=levels[k];
      for (let i=0;i<n;i++) {
        if (b) strip(at(i,a),at(i+1,a),datum+y,datum+h,color,at(i+1,b),at(i,b));
        else {
          vertex(at(i,a),datum+y,color);
          vertex(at(i+1,a),datum+y,color);
          vertex(xy(x,z),datum+h,color);
        }
      }
    }
  }
  function arch(x,z,y,h,r,cap,trim,striped=false) {
    const n=light?6:12;
    const arc=(i,w)=>[x+w*cos(i*PI/n),h+(cap+w-r)*sin(i*PI/n),z];
    panel(x-r,x+r,z,y,h,dark);
    for (let i=0;i<n;i++) {
      face(dark,[x,h,z],arc(i,r),arc(i+1,r));
      face(striped&&i%2?wood:trim,arc(i,r),arc(i,r*1.23),arc(i+1,r*1.23),arc(i+1,r));
    }
  }
  // Three balcony levels with a pierced lantern. The crown ring and beads
  // continue above the crop in Official Views 103 (see LOC 2014645371).
  orient(2,1);
  plinth();
  box(-6.52,6.52,2.2,depth-.052,.1,8.63,stucco,roof);
  box(-6.49,6.49,6.19,depth-.14,8.62,11.19,ivory,roof);
  box(-6.31,6.31,.12,2.34,.1,5.11,stucco);
  for (const x of [-3.52,1.9,3.4,4.9]) {
    for (const s of [-1,1]) arch(x+s*.39,2.151,6.01,7.14,.31,.42,ivory);
    disc(x,2.154,7.89,.34,dark);
  }
  screen(4.17,.084,3.27,4.58,.76);
  box(-5.41,-.15,1.87,5.64,8.53,9.67,umber,wood);
  lathe(-2.83,3.75,[[9.63,1.32],[10.41,1.32,wood],[10.49,1.51,umber],[10.61,0,roof]],8);
  const mx=-1.55,mz=10.64;
  box(mx-1.24,mx+1.24,mz-1.24,mz+1.24,11,13.17,sand);
  lathe(mx,mz,[[13.16,1.76],[13.88,1.414,stucco],[13.892,0,sand]],4,PI/4);
  lathe(mx,mz,[[13.74,1.21],[14.29,1.28,ivory],[15.52,1.24,stucco],
    [15.75,1.32,sand],[15.92,1.32,ivory],[15.94,1.14,stone],[16.94,1.16,stucco],
    [17.05,1.24,ivory],[18.06,1.71,sand],[18.19,1.76,ivory],[18.22,0,roof]]);
  lathe(mx,mz,[[18.19,1.05],[20.99,1.01,sand],[21.23,1.09,ivory],[21.94,1.45,stone],
    [22.12,1.51,ivory],[22.17,0,roof]]);
  lathe(mx,mz,[[24.12,.79],[24.78,1.13,sand],[24.94,1.21,ivory],[24.97,0,roof]]);
  lathe(mx,mz,[[24.94,.54],[25.92,.49,stucco],[26.01,.65,stone],
    [26.46,.81,ivory],[26.89,.72,stucco],[27.49,.11,ivory],[29.21,.045,gilt]],light?8:12);
  const radial=(theta,r,y)=>[mx+r*sin(theta),y,mz-r*cos(theta)];
  for (let j=0;j<8;j++) {
    const t=j*PI/4;
    const [x,,z]=radial(t,.719,0);
    lathe(x,z,[[22.11,.132],[24.02,.127,ivory],[24.28,.22,sand]],light?4:6);
    const p=(angle,y)=>radial(t+angle,1.176,y);
    face(wood,p(-.102,15.96),p(.102,15.96),p(.102,16.52),p(-.102,16.52));
    face(wood,p(-.102,16.52),p(.102,16.52),p(0,16.72));
    if (!light) for (let j=0;j<3;j++) {
      const y=19.01+j*.59;
      const q=(angle,h)=>radial(t+angle,1.067,y+h);
      for (const a of [0,.393]) {
        face(ivory,q(a,-.28),q(a+.21,0),q(a,.28),q(a-.21,0));
        face(stone,q(a,-.16),q(a+.127,0),q(a,.16),q(a-.127,0));
      }
    }
  }
  for (const [y,r] of [[18.2,1.71],[22.14,1.45],[24.95,1.14]]) {
    const n=light?8:16;
    for (let i=0;i<n;i++) {
      const t=i*2*PI/n,b=t+2*PI/n;
      const p=(angle,dr,h)=>radial(angle,r+dr,y+h);
      face(wood,p(t,0,.57),p(b,0,.57),p(b,0,.63),p(t,0,.63));
      const [x,,z]=p(t,0,0);
      lathe(x,z,[[y-.04,.058],[y+.73,.047,umber]],4);
      if (light) continue;
      face(stucco,p(t-.078,-.38,-1),p(t+.078,-.38,-1),p(t+.096,.041,-.17),p(t-.096,.041,-.17));
      face(ochre,p(t+.036,0,.09),p(t+.09,0,.09),p(b-.038,0,.57),p(b-.091,0,.57));
      face(ochre,p(b-.09,0,.09),p(b-.036,0,.09),p(t+.091,0,.57),p(t+.038,0,.57));
    }
  }
  for (let j=0;j<3;j++) {
    const y=27.52+.42*j,r=.183-.029*j;
    lathe(mx,mz,[[y,.07],[y+r,r,gilt],[y+2*r,0,gilt]],6);
  }
  for (let j=0;j<10;j++) {
    const point=(i,r)=>[mx+r*cos(i*PI/5),29.39+r*sin(i*PI/5),mz];
    const a=point(j,.20),b=point(j,.27),c=point(j+1,.27),d=point(j+1,.20);
    face(gilt,a,b,c,d); face(gilt,d,c,b,a);
  }
  // Neither portal covers the path. The flanking signs and sloping canvas
  // stop at the edges of the surveyed solids.
  function awning(a,b,f,t,y,tint) {
    const n=light?3:9;
    for (let j=0;j<n;j++) {
      const l=a+(b-a)*j/n,r=a+(b-a)*(j+1)/n;
      const c=j%2?ivory:tint;
      face(c,[l,y,f],[r,y,f],[r,y+.65,t],[l,y+.65,t]);
      face(c,[r,y,f],[l,y,f],[l,y+.65,t],[r,y+.65,t]);
      if (!light) panel(l,r,f,y-.11,y,c);
    }
  }
  // LOC 2014645371: dark, heavy capitals with square feet, to the
  // right under the grilled opening. The entrance wall opposite has
  // the contrasting Roman letters shown in Official Views 103.
  lettering(face,'CAIRO',1.35,1.949,.069,4.37,1.28,dark,'block');
  for(let j=0;j<6;j++) {
    const x=3.54+.25*j,y=3.393+.21*j;
    panel(x-.019,x+.019,.049,3.27,4.58,sand);
    panel(3.41,4.93,.047,y-.021,y+.021,sand);
  }
  box(3.6,5.49,.054,1.26,.1,2.75,wood);
  for (let i=0;i<7;i++) panel(3.6,5.49,.031,.29+.32*i,.44+.32*i,ivory);
  panel(4.12,4.97,.008,1.13,1.85,dark);

  // Recessed shops, projecting screened windows and corbelled timber
  // boxes alternate along the *inside* streets (parade and donkey views).
  function shop(x,z,k,h=8.35) {
    const c=[wood,umber,ochre][k%3];
    panel(x-1.03,x+1.03,z-.03,.34,2.84,dark);
    panel(x-1.15,x+1.15,z-.065,.22,.7,c);
    if (!light) {
      for (const dx of [-1.04,1.04]) panel(x+dx-.08,x+dx+.08,z-.08,.6,2.96,c);
      for (let j=0;j<4;j++) panel(x-.86+j*.43,x-.54+j*.43,z-.09,.83,1.24+j%3*.24,[red,blue,gilt,stone][j]);
    }
    if (!(k%2)) awning(x-1.43,x+1.43,z-1.36,z+.01,2.42,k%4?red:blue);
    const y=4.04+(k%3)*.19;
    if (k%3===1) {
      for (const d of [-.49,.49]) screen(x+d,z-.055,y,h-1.56,.35,c);
      return;
    }
    const f=z-.78,top=Math.min(h-.57,y+2.46);
    box(x-.88,x+.88,f,z+.02,y,top,c);
    screen(x,f-.031,y+.27,top-.22,.758,ochre);
    if (light) return;
    box(x-1,x+1,f-.17,z+.04,top-.06,top+.095,umber);
    for (let i=-2;i<=2;i++) panel(x+.296*i-.025,x+.296*i+.025,f-.064,y+.26,top-.19,c);
    panel(x-.87,x+.87,f-.069,top-.89,top-.807,c);
    for (const s of [-1,1]) {
      const u=x+s*.56;
      strip(xy(u-.08,z-.05),xy(u+.08,z-.05),datum+y-.83,datum+y,umber,xy(u+.08,f+.08),xy(u-.08,f+.08));
      const l=x+s*.91;
      strip(xy(l,f+.4-.26*s),xy(l,f+.4+.26*s),datum+y+.29,datum+top-.17,umber);
    }
  }
  // Lane sides and back of the mosque.
  for (const side of [0,2]) {
    orient(2,side);
    const s=side===2?1:-1;
    for (let j=0;j<4;j++) {
      const x=s*(-4.35+j*3.48);
      arch(x,.03,.17,3.07,.94,1.12,ivory,true);
      screen(x,.039,5.23,7.58,.61,ochre);
    }
  }
  orient(2,3);
  for (let j=-1;j<=1;j++) {
    arch(j*3.76,0,.19,3.15,1.16,1.23,ivory,true);
    screen(j*3.76,0,5.66,7.49,.5);
  }
  // North row. The central kiosk stands opposite the promenade entrance.
  orient(0);
  plinth();
  const cuts=[-width/2,-59,-41,-28,-17,-7,6,19,28,42,55,68,width/2];
  const heights=[7.5,8.52,7.79,10.16,10.48,10.81,9.17,8.57,10.72,8.19,8.77,7.65];
  for (let j=0;j<heights.length;j++) {
    const a=cuts[j],b=cuts[j+1],h=heights[j],f=1.58+.12*(j%3);
    box(a,b,f,depth-.06,.1,h,[stucco,ivory,sand][j%3],roof);
    box(a,b,f-.18,depth-.11,h-.07,h+.16,sand,stone);
    if (j===5||j===4) continue;
    const bays=Math.floor((b-a)/3.38);
    for (let i=0;i<bays;i++) {
      const x=a+(b-a)*(i+.5)/bays;
      if (j>=2) shop(x,f,j+i,h);
      else screen(x,f-.06,4.67,6.31,.54);

    }
  }
  for (let i=0;i<3;i++) {
    const x=-15.18+i*3.26;
    arch(x,1.62,.2,4.1,1.05,1.93,ivory,true);
    for (const d of [-.46,.46]) arch(x+d,1.62,7,8.31,.348,.53,ivory);
    disc(x,1.621,9.48,.33,dark);
  }
  for (let j=0;j<12;j++) {
    const x=-16.59+j*.816;
    face(stucco,[x-.3,10.63,1.57],[x+.3,10.63,1.57],[x,11.21,1.57]);
    if (!light) box(x-.16,x+.16,1.59,1.9,10.62,10.94,stucco);
  }
  lathe(-12.06,6.15,[[10.55,2.39],[11.36,2.39,stucco],[11.48,2.49,stone],
    [12.53,2.21,ivory],[13.42,1.41,ivory],[13.98,.092,stucco],[14.58,0,gilt]]);
  // School pavilion: striped double archivolt, five openings above a
  // corbelled sill and two broad, separate hoods.
  const k=-1.86;
  box(k-2.56,k+2.56,.68,2,.1,6.26,stucco);
  arch(k,.63,1.16,3.01,1.15,1.19,ivory,true);
  for (let j=0;j<11;j++) panel(k-1.095,k+1.095,.59,1.32+j*.183,1.362+j*.183,wood);
  for (let j=0;j<16;j++) {
    const pt=(i,r)=>[k+r*cos(i*PI/16),4.4+(r-.79)*sin(i*PI/16),.62];
    face(j%2?ivory:umber,pt(j,1.96),pt(j,2.27),pt(j+1,2.27),pt(j+1,1.96));
  }
  for (const s of [-1,1]) {
    const x=k+s*2.15;
    box(x-.17,x+.17,.43,.72,.12,4.44,ivory);
    box(x-.29,x+.29,.4,.77,4.31,4.53,sand);
    disc(x,.648,5.63,.197,wood);
    arch(k+s*4.07,1.76,.19,2.94,.78,.59,ivory);
    screen(k+s*4.07,1.74,5.26,6.8,.55);
  }
  box(k-2.84,k+2.84,.39,2,6.04,6.47,sand);
  box(k-2.97,k+2.97,.34,2,6.44,6.56,ivory);
  panel(k-2.73,k+2.73,1.7,6.55,9.05,umber);
  for (let j=-2;j<=2;j++) arch(k+j*1.03,1.66,6.56,8.01,.479,.58,sand);
  for (let j=0;j<6;j++) {
    const x=k+(j-2.5)*1.03;
    lathe(x,.59,[[6.55,.133],[6.74,.163,sand],[6.83,.11,ivory],[8.05,.106,ivory],[8.17,.18,sand]],light?4:7);
    if (j===5) continue;
    for (let i=0;i<6;i++) {
      const p=n=>[x+.515-.386*cos(n*PI/6),8.11+.46*sin(n*PI/6),.52];
      face(ivory,p(i),p(i+1),[p(i+1)[0],8.83,.52],[p(i)[0],8.83,.52]);
    }
  }
  for (let j=0;j<26;j++) {
    const x=k+(j-12.5)*.21;
    panel(x-.031,x+.031,.48,6.55,7.25,ivory);
    if (!light) panel(x-.049,x+.049,.46,7.032,7.164,ochre);
  }
  panel(k-2.73,k+2.73,.44,7.18,7.29,ivory);
  for (const y of [8.76,9.99]) {
    box(k-3.29,k+3.29,.045,2.1,y,y+.19,umber,wood);
    if (!light) for (let j=-24;j<=24;j++) {
      const x=k+j*.133;
      face(sand,[x,y-.096,.02],[x+.058,y+.13,.02],[x-.058,y+.13,.02]);
    }
  }
  for (let i=-1;i<=1;i++) arch(k+i*1.52,1.74,8.96,9.29,.537,.53,ivory);
  // Back wall facing 59th Street. Keep it much plainer than the stalls.
  orient(0,2);
  for (let j=-21;j<=21;j++) {
    const x=j*3.84;
    screen(x,.02,4.42,5.94,.46);
    if (j%6===0) panel(x-.68,x+.68,.013,.12,2.51,wood);
  }
  // East wing. Plain punched plaster walls toward the fair, a second row
  // of mashrabiya and awnings facing the lane behind.
  orient(3);
  plinth();
  const half=width/2;
  const ends=[-half+1.62,-half+11.88,-13.46,-5.14,7.07,14.86,25.89,half];
  const roofs=[10.32,9.71,8.83,10.12,8.57,9.12,8.32];
  for (let i=0;i<roofs.length;i++) {
    const a=ends[i],b=ends[i+1],h=roofs[i],z=i%2?2.07:1.62;
    box(a,b,z,depth-1.5,.1,h,i%3?stucco:ivory,roof);
    box(a,b,z-.085,depth-1.45,h-.03,h+.13,sand);
    const n=Math.floor((b-a)/3.57);
    for (let j=0;j<n;j++) {
      const x=a+(b-a)*(j+.5)/n;
      for (const d of [-.519,.519]) screen(x+d,z-.036,h-2.99,h-1.38,.386,stone);
      if (i>0) {
        if (j%3===1) panel(x-.6,x+.6,z-.05,.12,2.54,wood);
        else screen(x,z-.052,1.87,3.42,.46);
      }
    }
  }
  for (let i=0;i<12;i++) {
    const x=-half+2.04+i*.85;
    box(x-.23,x+.23,1.58,1.96,10.42,10.83,ivory);
  }
  lettering(face,'CAIRO',-half+6.118,5.43,1.566,4.925,.903,dark,'roman');
  panel(-half+3.85,-half+8.29,1.56,.12,4.53,umber);
  panel(-half+4.24,-half+7.88,1.53,.12,4.17,dark);
  if (!light) for (let j=0;j<12;j++) {
    const x=-half+3.97+j*.365;
    panel(x-.071,x+.071,1.51,2.99,4.18,wood);
  }
  awning(-half+1.63,-half+10.2,.041,1.67,3.36,red);
  for (const x of [-half+1.83,-half+9.96]) box(x-.062,x+.062,.054,.18,.1,3.43,wood);
  box(-half+12,-half+13.88,.23,1.84,.12,2.88,ochre);
  for (let j=0;j<7;j++) panel(-half+12,-half+13.88,.18,.32+j*.35,.47+j*.35,ivory);
  panel(-half+12.4,-half+13.46,.14,1.18,2.02,umber);
  // At the bend the traveler passes the tall paired openings on one
  // side and sees projecting wood screens on both sides of the street.
  orient(3,3);
  for (const x of [-4.73,-.02,4.69]) {
    arch(x,1.57,.14,4.32,1.51,1.93,ivory,true);
    for (const s of [-1,1]) {
      const u=x+s*1.62;
      box(u-.15,u+.15,1.34,1.65,.12,4.45,sand);
      box(u-.26,u+.26,1.21,1.68,4.31,4.52,ivory);
    }
    screen(x,1.534,7.48,9,.53);
  }
  orient(3,2);
  for (let i=0;i<19;i++) shop(-33.21+i*3.55,1.5,i);
  // The return walls of the west court and the small temple furnishings.
  orient(1,1);
  for (let i=0;i<5;i++) {
    const x=-5.4+i*3.7;
    panel(x-.92,x+.92,0,.68,2.74,umber);
    screen(x,0,3.88,5.77,.69,wood);
  }
  orient(1);
  for (const s of [-1,1]) {
    const x=s*1.39;
    box(x-.39,x+.39,3.06,4.09,.12,.85,stone);
    box(x-.42,x+.42,3.02,4.13,.82,.92,ochre);
    lathe(x,3.58,[[.89,.27],[1.18,.244,wood],[1.46,.132,umber],[1.56,0,stone]],light?5:9);
  }
  box(-3.54,-2.33,3.49,4.66,.11,.98,stone);
  box(-3.3,-2.56,3.73,4.62,.95,1.91,ochre);
  box(-3.19,-2.67,3.31,4.23,.93,1.86,stucco);
  lathe(-2.93,4.06,[[1.79,.33],[2.27,.28,umber],[2.51,.39,wood],[2.62,.14,stone],
    [2.76,.223,ochre],[3.03,.241,umber],[3.21,0,wood]],light?5:9);
  for (const x of [-3.19,-2.67]) {
    box(x-.073,x+.073,3.67,4.19,1.92,2.14,ochre);
    box(x-.068,x+.068,3.91,4.14,2.05,2.47,wood);
  }
  box(5.7,7.88,3.61,5.05,.12,1.87,wood);
  panel(5.83,7.73,3.57,.73,1.81,roof);
  box(5.64,7.93,3.53,4.97,1.82,1.98,umber);
  if (!light) {
    for (const x of [-5.66,-4.91]) {
      lathe(x,.57,[[.1,.25],[.67,.34,ochre],[.69,0,stone]],7);
      for (let i=0;i<9;i++) {
        const a=i*2*PI/9,y=1.51+.23*cos(i*2.4);
        const b=[x+.34*sin(a),y,.57+.34*cos(a)];
        const c=[x+.4*sin(a+.31),y-.3,.57+.4*cos(a+.31)];
        face('#718053',[x,.67,.57],b,c);
        face('#657146',[x,.67,.57],c,b);
      }
    }
  }
}
