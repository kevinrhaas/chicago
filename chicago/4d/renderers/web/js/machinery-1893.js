// SPDX-License-Identifier: GPL-3.0-or-later
import { hallInterior } from './hall-interiors-1893.js';
// Machinery Hall. See the 1893 research notes and Official Views, plates 22
// and 25. The two public fronts share a loggia but have different porches.
export function drawMachinery(record, datum, bottom, {light, strip, vertex, slab, peak}) {
  const [hall] = record.parts;
  const [a,b,,d] = hall.pts;
  const len = p => Math.hypot(p[0]-a[0],p[1]-a[1]);
  const W=len(b), D=len(d), base=bottom-datum, pi=Math.PI;
  const ivory=hall.wall, trim='#fff8e8', stone='#d4c5ac', line='#ac9981';
  const back='#82705c', dark='#403935', recess='#282b2e', ochre='#946c41';
  const metal='#6d7067', roof=hall.roof, rib='#606157', zinc='#b2b5a9', sash='#9ea8a2';
  const signs=[-1,1];

  // Looking at the current elevation, x runs to the right and z runs
  // inward. The surveyed wall at the Court is the northern edge a–b.
  let side=0;
  function xy(x,z) {
    const u=(side===0?x:side===1?W-z:side===2?W-x:z)/W;
    const v=(side===0?z:side===1?x:side===2?D-z:D-x)/D;
    return [a[0]+u*(b[0]-a[0])+v*(d[0]-a[0]),a[1]+u*(b[1]-a[1])+v*(d[1]-a[1])];
  }
  function put([x,z,y],tint) { vertex(xy(x,z),datum+y,tint); }
  function face(tint,p,q,r,s) {
    put(p,tint); put(q,tint); put(r,tint);
    if (s) { put(p,tint); put(r,tint); put(s,tint); }
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function shell(pts,y,h,tint,cover=tint) {
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],datum+y,datum+h,tint));
    if (cover) slab(pts,datum+h,cover);
  }
  function block(l,r,f,t,y,h,tint,cover) {
    shell([xy(l,f),xy(r,f),xy(r,t),xy(l,t)],y,h,tint,cover);
    if (y>.01) face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function glass(l,r,z,y,h,door=false,tint=sash) {
    const u=(door?113:1)/256,v=u+109/256;
    const p=xy(l,z), q=xy(r,z);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+y,tint,v,0);vertex(q,datum+h,tint,v,1);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+h,tint,v,1);vertex(p,datum+h,tint,u,1);
  }
  function ring(x,z,r,n,depth=1) {
    const row=[];
    for (let i=0;i<n;i++) {
      const theta=(2*i+1)*pi/n;
      row.push(xy(x+r*Math.cos(theta),z+r*depth*Math.sin(theta)));
    }
    return row;
  }
  function profile(x,z,n,courses,cap=false,depth=1) {
    let row;
    courses.forEach(([h,r,color],k)=>{
      const next=ring(x,z,r,n,depth);
      if (row) for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(row[i],row[j],datum+courses[k-1][0],datum+h,color,next[j],next[i]);
      }
      row=next;
    });
    if (cap) slab(row,datum+courses.at(-1)[0],cap);
  }
  function statue(x,z,y,h,wings=false,depth=1) {
    // A draped silhouette, wider through the shoulders and at the hem.
    const n=light?4:6;
    const levels=light?[[0,.19],[.67,.14],[.78,.21],[.84,.08],[1,.08]]:
      [[0,.22],[.25,.18],[.54,.12],[.71,.22],[.82,.14],[.84,.064],[.93,.103],[1,.053]];
    profile(x,z,n,levels.map(([a,b])=>[y+h*a,h*b,stone]),ivory,depth);
    if (wings) for (const s of signs) {
      const p=[x+s*.11*h,z,y+.56*h], q=[x+s*.44*h,z+.06*h,y+.92*h];
      const r=[x+s*.24*h,z+.12*h,y+.81*h];
      face(line,p,q,r);face(stone,r,q,p);
    }
  }
  function column(x,z,y,h,r,grand=false) {
    const n=grand?(light?5:8):(light?4:5);
    const levels=light||!grand ? [[y,r*1.35],[y+.57,r,stone],[h-.52,r*.8,ivory],[h,r*1.46,trim]] :
      [[y,r*1.4],[y+r*.79,r*1.4,stone],[y+r*1.21,r,trim],[h-r*1.4,r*.84,ivory],
       [h-r*.98,r*1.08,stone],[h-r*.24,r*1.45,trim],[h,r*1.47,ivory]];
    profile(x,z,n,levels);
    if (grand&&!light) {
      block(x-r*1.34,x+r*1.34,z-r*1.34,z+r*1.34,y,y+r*.6,stone);
      block(x-r*1.44,x+r*1.44,z-r*1.44,z+r*1.44,h-r*.27,h,trim);
    }
  }
  function arcade(l,r,n,f,corner=false) {
    const bay=(r-l)/n, t=5.25, count=light?4:6;
    // Cut the arch through to a dark inner door. The outer fillet and
    // soffit follow the same curve. The raised gallery sits on its crown.
    panel(l,r,t,base,6.49,dark);
    panel(l,r,t,6.49,17.6,back);
    for (let i=0;i<n;i++) {
      const x=l+(i+.5)*bay, w=Math.min(1.47,bay*.34), spring=3.29;
      glass(x-w,x+w,t-.036,.04,4.72,true,'#82654a');
      glass(x-.99,x+.99,t-.04,7.01,12.64,false,'#847e6f');
      if (!light) {
        glass(x-1,x+1,t-.04,13.02,15.38);
        panel(x-1.13,x+1.13,t-.08,15.37,15.57,stone);
      }
      for (const s of signs) {
        const edge=x+s*w, end=x+s*bay/2;
        panel(Math.min(edge,end),Math.max(edge,end),f,base,6.20,ivory);
        strip(xy(edge,s<0?f:t),xy(edge,s<0?t:f),datum+base,datum+spring,stone);
        if (!light) {
          panel(Math.min(edge,end),Math.max(edge,end),f-.065,3.16,3.36,trim);
          for (const level of [.81,1.64,2.45,4.49,5.22])
            panel(Math.min(edge,end),Math.max(edge,end),f-.025,level,level+.036,line);
        }
      }
      const at=(k,rr,z)=>[x+rr*Math.cos(pi*k/count),z,spring+rr*Math.sin(pi*k/count)];
      for (let j=0;j<count;j++) {
        const p=at(j,w,f),q=at(j+1,w,f);
        face(ivory,q,p,[p[0],f,6.2],[q[0],f,6.2]);
        face(stone,p,q,at(j+1,w,t),at(j,w,t));
        if (!light) face(trim,q.map((v,k)=>k===1?v-.064:v),
          p.map((v,k)=>k===1?v-.064:v),at(j,w+.195,f-.064),at(j+1,w+.195,f-.064));
      }
      if (!light) {
        const left=l+i*bay;
        for(let j=0;j<6;j++){
          const xx=left+(j+.5)*bay/6;
          panel(xx-.06,xx+.06,f-.03,6.57,7.23,ivory);
        }
      }
    }
    for (let i=0;i<=n;i++) column(l+i*bay,f+.63,6.39,16.56,corner?.62:.47,corner&&!light&&i===0);
    block(l,r,f-.21,t,6.15,6.54,trim);
    panel(l,r,f-.23,7.17,7.31,ivory);
    block(l,r,f-.16,t,16.53,18.3,ivory);
    panel(l,r,f-.18,16.73,16.88,line);
    block(l,r,f-.35,t,18.24,18.56,trim);
    if (!corner) {
      panel(l,r,f-.10,18.56,19.46,stone);
      panel(l,r,f-.135,18.76,19.31,back);
      if (!light) for(let k=0;k<n*6;k++) {
        const x=l+(k+.5)*bay/6;
        panel(x-.092,x+.092,f-.17,18.75,19.33,ivory);
      }
      panel(l,r,f-.19,19.29,19.51,trim);
    }
  }

  // Each portal has two open belfries. Jackson's frontal view shows the
  // recessed arch, rustication, urns and tall taper ending in a figure.
  function belfry(x,z,north) {
    const pt=(k,r)=>[x+r*Math.cos(pi*k/4),z+r*Math.sin(pi*k/4)];
    const at=(a,b,j)=>[x+a*Math.cos(j*pi/2)-b*Math.sin(j*pi/2),
      z+a*Math.sin(j*pi/2)+b*Math.cos(j*pi/2)];
    const blockAt=(w,h,k,tint)=>block(x-w,x+w,z-w,z+w,h,k,tint);
    blockAt(4.11,26.5,27.43,ivory);
    blockAt(4.58,27.36,28.46,stone);
    // Four square piers leave a view through the first arch stage.
    for (const s of signs) for (const t of signs) {
      const u=x+s*2.67, v=z+t*2.67;
      block(u-1.25,u+1.25,v-1.25,v+1.25,28.43,36.2,ivory);
      if (!light) {
        for (let i=0;i<6;i++) {
          const y=28.8+i*1.11;
          block(u-1.34,u+1.34,v-1.34,v+1.34,y,y+.53,trim);
        }
      }
    }
    for (let i=0;i<4;i++) {
      const place=(a,b,h)=>[...at(a,b,i),h];
      const arc=(j,b)=>place(1.44*Math.cos(j*pi/6),b,33.44+1.44*Math.sin(j*pi/6));
      for (let j=0;j<6;j++) {
        const p=arc(j,-3.92),q=arc(j+1,-3.92);
        face(ivory,q,p,[p[0],p[1],36.23],[q[0],q[1],36.23]);
        face(line,p,q,arc(j+1,-2),arc(j,-2));
      }
      if (!light) for (const s of signs) {
        const [u,v]=at(1.68*s,-4.09,i);
        column(u,v,28.44,33.61,.25);
      }
    }
    blockAt(4.26,35.95,36.42,line);
    blockAt(4.75,36.35,36.95,trim);
    blockAt(4.14,36.95,38.1,ivory);
    const n=8;
    if (!north) {
      blockAt(2.84,38.08,42.13,ivory);
      for (let j=0;j<4;j++) {
        strip(xy(...at(-.72,-2.88,j)),xy(...at(.72,-2.88,j)),datum+38.11,datum+40.7,dark);
        const [u,v]=at(3.13,3.13,j);
        profile(u,v,light?4:7,[[38,.26],[38.5,.45,stone],[39,.29,ivory],[39.8,.06,ochre]]);
      }
      blockAt(3.24,42.1,42.55,trim);
    }
    const floor=north?38.08:42.52;
    const radius=north?2.94:2.38;
    for(let i=0;i<n;i++) {
      const [u,v]=pt(i,radius);
      const w=light?.54:.38;
      if (light) profile(u,v,4,[[floor,w],[46.3,w,ivory]]);
      else {
        column(u,v,floor,46.3,w);
        column(...pt(i+.24,radius),floor,46.3,.19);
      }
    }
    profile(x,z,n,light?[[46.12,3.29],[46.87,3.53,trim],[48.7,2.64,stone],
      [52.67,1.13,ivory],[56.07,.39,stone]] :
      [[46.12,3.29],[46.77,3.53,trim],[47.27,3.07,line],[48.02,3.12,ivory],
       [48.39,3.22,trim],[48.48,2.45,trim],[50.03,1.83,stone],[52.1,1.3,ivory],
       [52.54,1.67,line],[53,1.5,trim],[54.3,.80,stone],[55.26,.58,ivory],
       [55.62,.84,line],[56.13,.68,stone]],stone);
    if (!light) for(let i=0;i<n;i++) {
      const [u,v]=pt(i+.5,2.81);
      profile(u,v,5,[[48.17,.3],[48.97,.38,trim],[50.24,.042,stone]]);
    }
    statue(x,z,56.05,3.95,true);
  }

  // Stroke lettering follows the flat east lintel and the curved northern one.
  function lettering(text,width,h,y,locate) {
    if (light) return;
    const alphabet={
      A:'043064 1353',B:'04005061625303636404',C:'6100030464',D:'04004061634404',
      E:'60000464 0252',F:'600004 0252',H:'0004 0262 6064',I:'0060 3034 0464',
      L:'000464',M:'0400326064',N:'04006460',O:'100103145463615010',P:'04005061625202',
      R:'04005061625202 3264',S:'600002626404',T:'0060 3034',U:'000314546360',
      W:'0014325460',X:'0064 0460'
    };
    const pitch=width/text.length;
    for (let i=0;i<text.length;i++) {
      if (!alphabet[text[i]]) continue;
      for (const line of alphabet[text[i]].split(' ')) {
        const pos=k=>[(i+.155+.115*Number(line[k]))*pitch-width/2,y+h*(1-Number(line[k+1])/4)];
        for(let j=2;j<line.length;j+=2) {
          const [a,b]=pos(j-2),[c,d]=pos(j);
          const r=.035/Math.hypot(c-a,d-b), u=(b-d)*r, v=(c-a)*r;
          face(dark,locate(a-u,b-v),locate(c-u,d-v),locate(c+u,d+v),locate(a+u,b+v));
        }
      }
    }
  }
  function portico(x,north) {
    const center=north?11:12;
    const z=center-4.69;
    const width=20.5;
    block(x-width,x+width,z,z+12,9.47,26.54,ivory,roof);
    for(const [a,b] of [[x-width,x-1.64],[x+1.64,x+width]]) {
      block(a,b,z,z+.48,base,9.47,ivory);
      panel(Math.max(a,x-11.7),Math.min(b,x+11.7),z-.05,.28,9.47,dark);
    }
    // Leave the recessed aisle open between the two solid tower bases.
    for(const u of [x-width,x+10])
      block(u,u+10,z+.48,z+12,base,9.47,ivory);
    hallInterior('machinery',{vertex,light,xy,datum},x,.51,z,1.64,8.96);
    for (const s of signs) {
      const u=x+s*(width-.27);
      block(u-.37,u+.37,5.16,z+.16,base,16.43,ivory);
    }
    panel(x-11.7,x+11.7,z-.05,9.47,16.02,dark);
    for (let j=-2;j<=2;j++) {
      const u=x+j*4.36;
      if(j) glass(u-1.64,u+1.64,z-.10,.36,9.47,true,'#8c633d');
      glass(u-1.58,u+1.58,z-.11,9.62,14.93,false,'#74695b');
    }
    block(x-width-.4,x+width+.4,z-.45,z+12.4,25.37,25.94,stone);
    block(x-width-.94,x+width+.94,z-.81,z+12.8,26.23,26.69,trim);
    panel(x-width,x+width,z-.17,26.65,27.72,ivory);
    panel(x-11.04,x+11.04,z-.19,26.71,27.54,back);
    if (!light) for (let j=-26;j<=26;j++) panel(x+j*.42-.11,x+j*.42+.11,z-.21,26.72,27.59,ivory);
    panel(x-11.35,x+11.35,z-.26,27.52,27.8,trim);
    for (const sign of signs) belfry(x+sign*15.7,center,north);
    for (let i=-2;i<=2;i++) {
      const u=x+4.12*i;
      block(u-.66,u+.66,z-.37,z+.81,26.6,28.1,stone);
      statue(u,z+.12,28.06,3.57);
    }
    for (let i=0;i<3;i++) block(x-13.72+i*.18,x+13.72-i*.18,.12+i*.32,z-.13,i*.17,(i+1)*.17,stone,ivory);

    if (north) {
      const arc=(a,k)=>[x+11.35*Math.sin(a)*k,z-.22-5.42*Math.cos(a)*k];
      const n=light?12:24;
      const pts=k=>Array.from({length:n+1},(_,i)=>xy(...arc((i/n-.5)*pi,k)));
      for(let j=0;j<6;j++) column(...arc((j/5-.5)*pi,.92),.46,14.86,.77,true);
      shell(pts(1.02),14.78,15.26,trim);
      shell(pts(1),15.24,16.65,ivory);
      shell(pts(1.065),16.62,17,trim);
      shell(pts(.97),16.96,17.79,stone);
      shell(pts(1),17.72,18.02,trim);
      lettering('WORLDS COLUMBIAN EXPOSITION',28.4,.82,15.56,
        (u,y)=>[...arc(u/10,1.014),y]);
      let prev=pts(.85), level=18;
      for (let j=1;j<=5;j++){
        const t=j*pi/10;
        const high=18+3.25*Math.sin(t), next=pts(.85*Math.cos(t));
        if (j===5) peak(prev,datum+level,xy(x,z-.22),datum+high,zinc);
        else for (let i=0;i<n;i++) strip(prev[i],prev[i+1],datum+level,datum+high,
          i%2?ivory:stone,next[i+1],next[i]);
        prev=next;level=high;
      }
      for (let i=-2;i<=2;i++) statue(...arc(i*.62,.96),18.02,3.03);
    } else {
      for (let j=0;j<6;j++) column(x+(j-2.5)*4.55,1.89,.44,16.83,.78,true);
      block(x-13.03,x+13.03,.72,z,16.8,19.71,ivory);
      block(x-13.52,x+13.52,.37,z,19.55,20.02,trim);
      lettering('PALACE OF MECHANIC ARTS',20.19,.99,17.82,(u,y)=>[x+u,.68,y]);
      face(stone,[x-13.34,.62,19.87],[x+13.34,.62,19.87],[x,.62,25.10]);
      face(back,[x-11.4,.57,20.35],[x+11.4,.57,20.35],[x,.57,24.52]);
      for (const sign of signs) {
        const left=sign<0?x-13.34:x, right=sign<0?x:x+13.34;
        const lo=sign<0?20.02:25.1, hi=sign<0?25.1:20.02;
        face(metal,[left,.37,lo],[right,.37,hi],[right,z,hi],[left,z,lo]);
        face(trim,[left,.37,lo-.41],[right,.37,hi-.41],[right,.37,hi],[left,.37,lo]);
      }
      if (!light) for(let j=-6;j<=6;j++) statue(x+j*1.56,.50,20.02,4-.53*Math.abs(j),false,.38);
    }
  }

  // A low dome, arcaded drum and a little lantern at each end of the
  // public galleries. See the close view beside Administration, plate 25.
  function corner(x,z) {
    const n=light?12:20;
    block(x-9.55,x+9.55,z-9.55,z+9.55,18.47,19.83,ivory,stone);
    block(x-9.8,x+9.8,z-9.8,z+9.8,19.7,20.04,trim);
    profile(x,z,n,[[20.02,8.85],[20.44,8.7,stone],[22.99,8.70,dark],[23.47,8.81,trim]]);
    for(let i=0;i<n;i++) {
      const a=(2*i+1)*pi/n;
      const u=x+8.73*Math.cos(a),v=z+8.73*Math.sin(a);
      profile(u,v,4,[[20.4,.34],[23.45,.39,ivory],[24.42,.051,stone]]);
    }
    let prev=ring(x,z,8.54,n),lo=23.44;
    const steps=light?4:7;
    for (let i=1;i<=steps;i++) {
      const t=i*1.38/steps;
      const curr=ring(x,z,8.54*Math.cos(t),n), hi=23.44+6.09*Math.sin(t);
      for (let j=0;j<n;j++) {
        const k=(j+1)%n;
        strip(prev[j],prev[k],datum+lo,datum+hi,ivory,curr[k],curr[j]);
      }
      prev=curr; lo=hi;
    }
    profile(x,z,8,[[lo-.03,1.8],[29.91,1.9,stone],[30.09,1.45,trim],[32.32,1.45,dark],
      [32.57,1.65,trim],[33.68,.92,roof],[34.04,.28,stone],[35.4,.08,ochre]]);
    for(let i=0;i<8;i++) {
      const a=pi*i/4;
      profile(x+1.45*Math.cos(a),z+1.45*Math.sin(a),4,[[30,.18],[32.45,.18,trim]]);
    }
    if (!light) for (const u of signs) for (const v of signs) {
      profile(x+u*7.82,z+v*7.82,8,[[20.01,1.03],[20.64,1.33,stone],
        [23.02,.9,ivory],[23.31,1.18,trim],[25.28,.05,stone]]);
    }
  }

  // The three arched train-house roofs run east–west. The end screens
  // stand behind the court galleries, with a raised roof monitor above.
  function vault(x,w) {
    const start=12.5,end=W-5;
    const n=light?10:18;
    function arch(i,z,r=1) {
      const t=pi*i/n;
      return [x+w*r*Math.cos(t),z,18.67+9.43*r*Math.sin(t)];
    }
    for(let i=0;i<n;i++) {
      const p=arch(i,start), q=arch(i+1,start);
      face(i%2?roof:metal,p,arch(i,end),arch(i+1,end),q);
      face('#536169',[x,start,18.67],p,q);
      face(metal,[x,end,18.67],arch(i+1,end),arch(i,end));
      face(rib,arch(i,start-.095,.93),arch(i,start-.095,1.01),
        arch(i+1,start-.095,1.01),arch(i+1,start-.095,.93));
    }
    const sections=light?14:22;
    for (let j=1;j<sections;j++) {
      const u=2*j/sections-1, high=18.67+9.43*Math.sqrt(1-u*u);
      panel(x+w*u-.086,x+w*u+.086,start-.14,18.67,high,line);
    }
    for (const t of [.19,.44,.69,.91]) {
      const r=w*Math.sqrt(1-t*t), h=18.67+t*9.43;
      panel(x-r,x+r,start-.13,h-.07,h+.07,rib);
    }
    for (const [a,b] of [[24,W/2-15],[W/2+15,W-22]]) {
      for(const s of signs) {
        const edge=x+s*w*.64;
        const front=s===1?a:b, rear=s===1?b:a;
        const panelAt=(x0,lo,hi,tint)=>strip(xy(x0,front),xy(x0,rear),datum+lo,datum+hi,tint);
        panelAt(edge,25.7,28.39,metal);
        panelAt(edge+s*.04,26.32,27.93,dark);
        for (let j=0;j<12;j++) {
          const z=a+j*(b-a)/12;
          const u=edge+s*.14;
          strip(xy(u,s===1?z:z+.19),xy(u,s===1?z+.19:z),datum+26.17,datum+28.13,stone);
        }
        face(roof,[edge,front,28.31],[edge,rear,28.31],[x,rear,31.72],[x,front,31.72]);
        for(let j=0;j<=12;j++) {
          const z=a+j*(b-a)/12;
          face(rib,[edge,z,28.38],[edge,z+s*.16,28.38],[x,z+s*.16,31.79],[x,z,31.79]);
        }
      }
      for(const f of [a,b]) {
        const r=(f===a?1:-1)*w*.64;
        panel(x-r,x+r,f,25.7,28.34,stone);
        face(ivory,[x-r,f,28.34],[x+r,f,28.34],[x,f,31.72]);
      }
    }
    // The drum and louvred cupola on the central transept stand above
    // the long ridges, visible behind the twin northern towers.
    const nSides=light?8:12;
    profile(x,W/2,nSides,[[18.2,18.9],[30.75,18.9,stone],[31.32,19.21,trim],
      [34.88,8.12,metal],[36.27,8.12,back],[36.66,8.53,zinc],[39.55,.38,roof]]);
    statue(x,W/2,39.42,1.87,true);
  }

  // Return the core walls only as far as the two porticoes. The central
  // viewing aisles extend behind these walls into the otherwise solid hall.
  const inset=7.65;
  panel(inset,W/2-20,inset,base,16.39,ivory);
  panel(W/2+20,W-5.22,inset,base,16.39,ivory);
  strip(xy(inset,D-5.22),xy(inset,D/2+20),bottom,datum+16.39,ivory);
  strip(xy(inset,D/2-20),xy(inset,inset),bottom,datum+16.39,ivory);
  panel(W-5.22,inset,D-5.22,base,16.39,ivory);
  strip(xy(W-5.22,inset),xy(W-5.22,D-5.22),bottom,datum+16.39,ivory);
  block(5.22,W-5.22,5.22,D-5.22,16.37,18.35,ivory,metal);
  for (side of [1,2]) {
    const width=side===1?D:W, l=side===1?20:0, r=side===1?width:width-20;
    const n=Math.round((r-l)/5.45), step=(r-l)/n;
    block(l,r,.67,5.32,base,18.57,stone,metal);
    block(l,r,.48,5.32,17.84,18.26,ivory);
    for (let i=0;i<n;i++) {
      const x=l+(i+.5)*step;
      glass(x-1.73,x+1.73,.58,i%9===4?.2:1.42,6,i%9===4);
      glass(x-1.74,x+1.74,.57,7.04,16.96);
      if(!light) panel(l+i*step,l+i*step+.33,.54,.32,17.89,ivory);
    }
  }
  for (side of [0,3]) {
    const width=side===0?W:D, count=side===0?22:8;
    arcade(1.3,18.7,4,1.16,true);
    arcade(width-18.7,width-1.3,4,1.16,true);
    arcade(19.78,width/2-20.27,count,2.25);
    arcade(width/2+20.27,width-19.78,count,2.25);
    for (const x of [19.5,width-19.5]) block(x-.81,x+.81,1.28,5.37,base,18.55,ivory);
    portico(width/2,side===0);
  }
  side=0;
  for(const [x,z] of [[10,10],[W-10,10],[10,D-10]]) {
    corner(x,z);
    for(const u of signs) for(const v of signs)
      block(x+u*8.61-.80,x+u*8.61+.80,z+v*8.61-.8,z+v*8.61+.8,base,18.59,ivory);
  }
  // Return the arcade onto the short side of each end pavilion.
  side=1;arcade(1.3,18.7,4,1.16,true);
  side=2;arcade(W-18.7,W-1.3,4,1.16,true);
  side=3;
  for(const center of [D/2-42.9,D/2,D/2+42.9]) vault(center,20.71);
}
