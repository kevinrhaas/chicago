// SPDX-License-Identifier: GPL-3.0-or-later
import { ballRows, drapedRows, featherWing, limbForm, turnedForm } from './round-profile-1893.js';
// Sophia Hayden's Woman's Building. Plate 45 is the view across the lagoon.
// The shaded first-floor walks, hanging gardens and central clerestory
// are open geometry in the existing district batch.
export function drawWoman(record,datum,bottom,{light,strip,vertex,stair}) {
  const [hall,rotunda,portico] = record.parts;
  const hull=hall.pts;
  const {sin,cos,PI,hypot} = Math;
  const length=(a,b)=>hypot(b[0]-a[0],b[1]-a[1]);
  const half=length(hull[7],hull[0])/2, depth=length(hull[7],hull[6]);
  const base=bottom-datum;
  const wall=hall.wall, trim='#fff9eb', stone='#c9bba4', shade='#a69781';
  const shadow='#62564b', sill='#ddceb8', dark='#302e2c', sash='#838d92';
  const tile='#9e4c38', rib='#758786', glass=rotunda.roof, garden='#566344';
  // The side pavilions project beyond the recessed center. Respect both
  // three-metre setbacks in the registered twelve-corner footprint.
  const wing=half-24.1, end=8.59, eave=14.74, rail=18.30, belt=8.02;
  let xy;
  function orient(i,j,k,l) {
    const p=hull[i],q=hull[j],r=hull[k],s=hull[l];
    const width=length(p,q), depth=length(p,s);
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
  // Return the two short edges of a moulding as well as its soffit.
  function ledge(a,b,f,t,y,h,color) {
    panel(a,b,f,y,h,color);
    lid(a,b,f,t,h,color);
    lid(b,a,f,t,y,shade);
    strip(xy(b,f),xy(b,t),datum+y,datum+h,color);
    strip(xy(a,t),xy(a,f),datum+y,datum+h,color);
  }
  function box(a,b,f,t,y,h,color) {
    ledge(a,b,f,t,y,h,color);
    panel(b,a,t,y,h,color);
  }
  function opening(a,b,z,y,h,tint=sash,door=false) {
    const l=xy(a,z),r=xy(b,z),lo=datum+y,hi=datum+h;
    const u=(door?113:1)/256,w=u+109/256;
    vertex(l,lo,tint,u,0); vertex(r,lo,tint,w,0); vertex(r,hi,tint,w,1);
    vertex(l,lo,tint,u,0); vertex(r,hi,tint,w,1); vertex(l,hi,tint,u,1);
  }
  function stem(x,z,y,h,a,b,color,n=light?4:7) {
    const at=(i,r)=>xy(x+r*sin(i*2*PI/n),z-r*cos(i*2*PI/n));
    for (let i=0;i<n;i++)
      strip(at(i,a),at(i+1,a),datum+y,datum+h,color,at(i+1,b),at(i,b));
  }
  function oval(x,y,z,w,h,color,n=6) {
    const at=i=>[x+w*cos(i*2*PI/n),y+h*sin(i*2*PI/n),z];
    for (let i=0;i<n;i++) face(color,at(i),at(i+1),[x,y,z-.075]);
  }
  function bead(x,y,u,v,w,z,tint) {
    const k=w*.5/hypot(u-x,v-y),dx=(v-y)*k,dy=(x-u)*k;
    face(tint,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z]);
  }
  function column(x,z,y,h,r) {
    stem(x,z,y,h,r,r*.82,trim);
    const dx=1.49*r;
    if (light) {
      panel(x-dx,x+dx,z-r,h-.3,h,wall);
      return;
    }
    stem(x,z,h-.33,h,r*.91,r*1.58,wall,6);
    box(x-dx,x+dx,z-dx,z+dx,y,y+.18,wall);
    panel(x-dx,x+dx,z-dx,h-.14,h,trim);
  }
  function railings(a,b,z,y,h,n) {
    panel(a,b,z,y,y+.12,sill);
    panel(a,b,z,y+h-.12,y+h,trim);
    const dx=(b-a)/n;
    if (y===belt) {
      // The upper gallery sees the inside and top of the parapet too.
      panel(b,a,z+.21,y+h-.12,y+h,sill);
      panel(b,a,z+.21,y,y+.12,stone);
      lid(a,b,z,z+.21,y+h,trim);
      lid(a,b,z,z+.21,y+.12,sill);
    }
    for (let j=0;j<n;j++) {
      const x=a+dx*(j+.5), r=dx*.26;
      if (y===belt) panel(x+r*.8,x-r*.8,z+.125,y+.12,y+h-.12,wall);
      if (light) panel(x-r,x+r,z,y+.12,y+h-.12,wall);
      else {
        const p=(u,t)=>[x+u*r,y+h*t,z];
        face(wall,p(-1,.11),p(1,.11),p(.52,.33),p(-.52,.33));
        face(trim,p(-.52,.33),p(.52,.33),p(1,.62),p(-1,.62));
        face(wall,p(-1,.62),p(1,.62),p(.44,.9),p(-.44,.9));
      }
    }
  }
  function sashWindow(x,z,y,h,w) {
    opening(x-w/2,x+w/2,z,y,h);
    const edge=w/2+.14;
    panel(x-edge,x+edge,z-.016,y-.13,y,stone);
    panel(x-edge,x+edge,z-.024,h,h+.22,trim);
    if (!light) {
      for (const s of [-1,1]) {
        const u=x+s*(w/2+.06);
        panel(u-.075,u+.075,z-.023,y,h,stone);
      }
      panel(x-edge-.07,x+edge+.07,z-.041,h+.22,h+.31,shade);
      panel(x-.07,x+.07,z-.06,y,h,sill);
    }
  }
  // Inset round-headed windows on the end wings and clerestory.
  function roundLight(x,z,y,h,r,top,tint=sash) {
    // A negative radius faces the other side of the roof.
    const sign=Math.sign(r);
    opening(x-r,x+r,z,y,h,tint);
    const n=light?4:8;
    const arc=(j,a,b)=>[x-a*cos(j*PI/n),h+b*sin(j*PI/n),z];
    for (let j=0;j<n;j++) {
      face(dark,arc(j+1,r,top),arc(j,r,top),[x,h,z]);
      if (!light)
        face(trim,arc(j,r,top),arc(j+1,r,top),arc(j+1,r+sign*.16,top+.16),arc(j,r+sign*.16,top+.16));
    }
    if (!light) {
      panel(x-r,x+r,z-sign*.03,h-.05,h+.09,sill);
      panel(x-r-sign*.15,x+r+sign*.15,z-sign*.04,y-.17,y,stone);
    }
  }
  function arch(x,r,spring,h,f,t,n) {
    const at=(i,w,z)=>[x-w*cos(i*PI/n),spring+w*sin(i*PI/n),z];
    for (let i=0;i<n;i++) {
      const p=at(i,r,f),q=at(i+1,r,f);
      face(wall,p,q,[q[0],h,f],[p[0],h,f]);
      face(stone,p,at(i,r,t),at(i+1,r,t),q);
      if (!light)
        face(trim,at(i,r,f-.04),at(i+1,r,f-.04),at(i+1,r+.13,f-.04),at(i,r+.13,f-.04));
    }
  }
  // The lagoon plate shows dark projecting lower lights. Keep both faces
  // of the tilted sash visible when looking up from the arcade.
  function tiltedSash(x,z,y,r) {
    const nose=z<1?.39:.82;
    const pane=(a,b,d,tint)=>strip(xy(x+a,z-nose+d),xy(x+b,z-nose+d),
      datum+y,datum+y+.78,tint,xy(x+b,z-.007+d),xy(x+a,z-.007+d));
    pane(-r,r,0,sash);
    pane(r,-r,0,shadow);
    if (!light) {
      for (const u of [-r+.04,0,r-.04]) pane(u-.04,u+.04,-.024,dark);
      panel(x-r,x+r,z-nose-.02,y-.08,y+.01,dark);
    }
  }
  // Flower urns line the parapet above the arches. Share the lower
  // column pitch so their square pedestals align with the spandrels.
  function urn(x,z,y) {
    if (light) {
      face(trim,[x-.11,y,z],[x+.11,y,z],[x+.33,y+.41,z],[x-.33,y+.41,z]);
      panel(x-.32,x+.32,z,y+.41,y+.64,garden);
      return;
    }
    stem(x,z,y,y+.45,.12,.36,trim,5);
    const rim=i=>[x+.36*sin(i*2*PI/5),y+.45,z-.36*cos(i*2*PI/5)];
    const leaf=i=>{
      const a=i*2*PI/5, r=.33+.05*sin(x+a);
      return [x+r*sin(a),y+.63+.07*sin(x+2*a),z-r*cos(a)];
    };
    for (let i=0;i<5;i++) {
      face(garden,rim(i),rim(i+1),leaf(i+1),leaf(i));
      face(i%2?garden:'#758457',leaf(i),leaf(i+1),[x-.04,y+.74,z]);
    }
  }
  function swags(l,r,z,y,n) {
    const pitch=(r-l)/n;
    for (let i=0;i<n;i++) {
      const x=l+i*pitch;
      const at=(u,h)=>[x+u*pitch,y-u*(1-u)+h,z-.12*u*(1-u)];
      for (let j=0;j<3;j++) {
        const a=j/3,b=(j+1)/3;
        face(stone,at(a,0),at(b,0),at(b,.11),at(a,.11));
      }
    }
  }
  function arcade(l,r,lagoon) {
    const f=4.89,t=7.84,spring=5.37,floor=1.28;
    const pitch=(r-l)/9;
    ledge(l,r,f-.14,t,base,floor,sill);
    panel(l,r,t-.04,floor,belt,shadow);
    for (let i=0;i<9;i++) {
      const x=l+pitch*(i+.5);
      arch(x,pitch*.5,spring,7.72,f,t,light?5:9);
      opening(x-.95,x+.95,t-.08,2.07,5.91);
      if (!light) {
        panel(x-.99,x+.99,t-.12,2,2.18,sill);
        panel(x-.99,x+.99,t-.12,5.83,6.08,wall);
      }
    }
    for (let i=0;i<=9;i++) {
      const x=l+i*pitch;
      column(x,f+.18,floor,spring,.19);
      if (!light) panel(x-.35,x+.35,f-.12,spring-.19,spring+.04,trim);
    }
    railings(l,r,f-.09,floor,.81,light?35:61);
    ledge(l,r,f-.35,t,7.56,belt,trim);
    // The windows are recessed behind the balustraded second-storey walk.
    ledge(l,r,7.57,t,belt,14.14,wall);
    for (let i=0;i<7;i++) {
      const x=l+(r-l)*(i+.5)/7;
      sashWindow(x,7.50,9.48,12.81,1.60);
      if (lagoon && (x<0?i<3:i===4||i===6)) tiltedSash(x,7.50,9.91,.77);
      if (!light) {
        for (const u of [-1,1]) panel(x+u*1.28-.14,x+u*1.28+.14,7.45,8.96,13.43,trim);
        panel(x-.8,x+.8,7.42,12.48,12.58,sill);
      }
    }
    railings(l,r,f-.16,belt,.93,light?27:54);

    for (let i=0;i<=9;i++) {
      const x=l+i*pitch+(i===0?.42:i===9?-.42:0);
      panel(x-.22,x+.22,f-.19,belt,belt+1.08,trim);
      panel(x+.22,x-.22,f+.07,belt,belt+1.08,wall);
      lid(x-.22,x+.22,f-.19,f+.07,belt+1.08,trim);
      urn(x,f-.06,belt+1.08);
    }
    ledge(l,r,5.73,8.2,13.55,eave,trim);
    panel(l,r,5.71,14.11,14.28,shade);
    if (!light) swags(l,r,5.67,13.9,24);
  }
  // Arnold's view along the gallery shows the same flared, leafy capitals
  // on the square returns as on the front, with a small swag below.
  function capital(x,z,turn=0,flank=false) {
    const at=(u,y,d)=>turn?[x+turn*d,y,z+turn*u]:[x+u,y,z-d];
    const band=(w,y,d,r,h,t,color)=>
      face(color,at(-w,y,d),at(w,y,d),at(r,h,t),at(-r,h,t));
    // A pointed leaf folds forward along its spine.
    function leaf(u,y,v,h,w,d) {
      const root=at(u,y,d), tip=at(v,h,d+.06);
      const side=k=>at((u+v)/2+k*w,y+.64*(h-y),d+.025);
      const mid=at((u+v)/2,y+.47*(h-y),d+.155);
      face(wall,root,mid,tip,side(-1));
      face(trim,root,side(1),tip,mid);
    }
    band(.24,12.55,.01,.42,13.12,.10,stone);
    if (flank) {
      for (const s of [-1,0,1]) leaf(.13*s,12.54,.31*s,13.08,.118,.08);
      return;
    }
    band(.41,13.065,.092,.45,13.11,.15,sill);
    band(.45,13.11,.15,.45,13.20,.15,trim);
    band(.27,12.49,0,.30,12.52,.07,stone);
    band(.30,12.52,.07,.30,12.60,.07,sill);
    for (const s of [-1,1]) {
      leaf(0,12.60,s*.28,13.08,.092,.071);
      if (light) continue;
      leaf(.16*s,12.58,.33*s,12.92,.078,.078);
      const ring=(i,r,d)=>at(.34*s+r*cos(i*PI/3),12.975+r*sin(i*PI/3),d);
      for (let i=0;i<6;i++) {
        face(trim,ring(i,.127,.13),ring(i+1,.127,.13),ring(i+1,.063,.19),ring(i,.063,.19));
        face(shade,ring(i,.063,.19),ring(i+1,.063,.19),at(.34*s,12.975,.125));
      }
    }
    if (light) return;
    leaf(0,12.56,0,13.125,.105,.16);
    if (turn) {
      const swag=(i,h)=>at(.27*cos(i*PI/5),12.51+h-.19*sin(i*PI/5),.075);
      for (let i=0;i<5;i++)
        face(sill,swag(i+1,0),swag(i,0),swag(i,.065),swag(i+1,.065));
    }
  }
  // The projecting folds in the portal relief peak at the centre. Break
  // up the straight hems and vary their overlap as the groups recede.
  function relief() {
    const groups=[
      [-5.27,.41,.73,.27],[-4.13,.67,.66,.12],[-3.05,1.01,.67,.25],
      [-2.09,1.38,.59,.28],[-1.07,1.48,.50,-.14],[0,2.06,.52,.06],
      [1.02,1.56,.57,.17],[2.02,1.23,.61,-.29],[2.98,1.08,.58,-.16],
      [4.13,.77,.68,-.38],[5.28,.38,.78,-.34],
    ];
    for (const [x,h,w,lean] of groups) {
      const y=eave+.055,z=3.12+.021*Math.abs(x),n=light?4:8;
      // The central folds hang almost straight. At either end they bunch
      // towards the rake, with a short, broad spread along the sill.
      const pleat=(i,t)=>{
        const k=i/n*2-1;
        const curve=.105*(1-k*k)*sin(x*4+t);
        const depth=.096*(1-k*k)+(i%2?.045:0);
        const bend=4*t*(1-t);
        const flare=1-.47*t-bend*(.23+.13*cos(x));
        return [x+t*lean+w*(k*flare+curve)+.17*bend*sin(3*x),
          y+t*h*(.50+.07*k),z-depth-.041*bend-t*.024];
      };
      const fold=(i,a,b)=>face(wall,pleat(i,a),pleat(i+1,a),pleat(i+1,b),pleat(i,b));
      for (let i=0;i<n;i++) {
        if (light) fold(i,0,1);
        else { fold(i,0,.48); fold(i,.48,1); }
      }
      const u=x+lean;
      const shoulder=s=>[u+.27*s,y+(.763-.04*s)*h,z-.084];
      const middle=[u,y+.64*h,z-.22];
      if (light) face(wall,pleat(0,1),pleat(n,1),middle);
      else for (let i=0;i<n;i++) face(wall,pleat(i,1),pleat(i+1,1),middle);
      face(sill,pleat(0,1),middle,shoulder(-1));
      face(trim,middle,pleat(n,1),shoulder(1));
      face(wall,shoulder(-1),middle,shoulder(1));
      oval(u,y+.838*h,z-.148,.156,.12*h,trim,light?4:7);
      if (!light) for (const s of [-1,1]) {
        const elbow=u+s*.36, drop=y+h*(.51+.12*sin(5*x+s));
        bead(u+s*.18,y+.70*h,elbow,drop,.17,z-.163,wall);
        bead(elbow,drop,elbow+.17*s,drop+.21*sin(9*x+s),.117,z-.16,trim);
      }
    }
  }
  function pediment(back) {
    const peak=17.69, slope=(peak-eave)/end;
    face(stone,[-end,eave,3.29],[end,eave,3.29],[0,peak,3.29]);
    face(wall,[end,eave,back],[-end,eave,back],[0,peak,back]);
    relief();
    // Cut a stepped profile across both raking cornices. Close the
    // underside so the overhang is visible from the foot of the stair.
    for (const s of [-1,1]) {
      const edge=(u,h,z)=>[s*u,peak-u*slope+h,z];
      // Mitre each profile at the top of the horizontal cornice.
      const run=(h,z,k,t,color)=>{
        const row=(a,d)=>{
          const u=end+(a-.061)/slope;
          return [edge(s<0?u:0,a,d),edge(s<0?0:u,a,d)];
        };
        const [a,b]=row(h,z),[c,d]=row(k,t);
        face(color,a,b,d,c);
      };
      const a=edge(0,0,3.29),b=edge(end,0,3.29),c=edge(end,0,back),d=edge(0,0,back);
      if (s<0) face(portico.roof,b,a,d,c); else face(portico.roof,a,b,c,d);
      run(-.38,3.29,-.38,3.01,shade);
      run(-.38,3.01,-.26,3.01,sill);
      run(-.26,3.01,-.18,2.77,shade);
      run(-.18,2.77,-.08,2.77,trim);
      run(-.08,2.77,.055,2.88,stone);
      run(.055,2.88,.055,3.30,wall);
      run(.055,3.30,0,3.30,sill);
      if (!light) {
        for (let j=0;j<29;j++) {
          const u=.05+j*.24;
          const a=s<0?u+.127:u,b=s<0?u:u+.127;
          face(trim,edge(a,-.52,3.106),edge(b,-.52,3.106),
            edge(b,-.38,3.106),edge(a,-.38,3.106));
        }
        for (let i=1;i<=7;i++) {
          const x=i*1.13;
          oval(s*x,peak-slope*x+.134,3.018,.12,.135,sill);
        }
      }
    }
    // The crest in the Transept Portal plate has a broad scallop shell
    // above a low rectangular base.
    ledge(-.55,.55,2.84,3.27,peak-.085,peak+.27,stone);
    const count=light?8:16;
    const fan=i=>{
      const a=(i/count-.5)*2.72;
      return [.47*sin(a),peak+.38+.54*cos(a),i%2?2.85:3.04];
    };
    const root=[0,peak+.19,2.77];
    for (let i=0;i<count;i++) {
      face(i%2?trim:sill,root,fan(i+1),fan(i));
      face(stone,root,fan(i),fan(i+1));
    }
    for (const s of [-1,1]) oval(.34*s,peak+.225,2.79,.205,.159,trim,light?4:7);
    ledge(-end,end,2.75,3.32,14.65,eave+.061,trim);
    ledge(-end,end,3.01,3.31,14.53,14.65,sill);
    if (!light) {
      panel(-end,end,3.112,14.32,14.53,shade);
      for (let i=-35;i<=35;i++) {
        const x=i*.24;
        panel(x-.063,x+.063,3.054,14.32,14.53,trim);
      }
    }
  }
  // The Field Museum's Transept Portal. Double doors sit below divided fanlights.
  // A band of leaded diamonds catches the light inside the upper loggia.
  function portal(x,t) {
    const z=t-.08, pane='#96a19e', wood='#49382f';
    panel(x-1.12,x+1.12,z,1.31,5.16,dark);
    panel(x-1.02,x+1.02,z-.02,3.90,5.06,pane);
    const n=light?6:10;
    const at=(i,r)=>[x-r*cos(i*PI/n),5.16+.82*r*sin(i*PI/n),z];
    for (let i=0;i<n;i++) {
      face(pane,at(i+1,1.02),at(i,1.02),[x,5.16,z]);
      face(dark,at(i,1.02),at(i+1,1.02),at(i+1,1.12),at(i,1.12));
    }
    panel(x-1.14,x+1.14,z-.04,5.06,5.21,dark);
    panel(x-1.16,x+1.16,z-.05,3.78,3.92,dark);
    panel(x-.048,x+.048,z-.06,1.31,6.03,dark);
    panel(x-.94,x+.94,z,8.03,12.18,dark);
    for (const sign of [-1,1]) {
      const u=x+.533*sign, v=x+.44*sign;
      panel(u-.46,u+.46,z-.02,1.39,3.76,wood);
      panel(v-.36,v+.36,z-.02,9.56,11.08,pane);
      if (light) continue;
      for (const y of [1.55,2.65]) {
        panel(u-.36,u+.36,z-.04,y,y+.94,dark);
        panel(u-.31,u+.31,z-.06,y+.05,y+.89,shadow);
      }
      oval(x+sign*.14,2.48,z-.05,.058,.068,sill);
      for (const k of [-1,1]) {
        const bar=v+k*.22;
        panel(bar-.018,bar+.018,z-.04,9.56,11.08,dark);
        for (let i=0;i<4;i++) {
          const y=9.56+i*.38;
          bead(v,y,bar,y+.19,.032,z-.05,dark);
          bead(bar,y+.19,v,y+.38,.032,z-.05,dark);
        }
      }
      panel(v-.36,v+.36,z-.04,11.08,11.18,wood);
    }
  }
  function central() {
    const f=5.54,t=9.36,pitch=2.95,spring=5.48;
    // Broad stair, three deep bays and four freestanding Ionic shafts.
    const treads=Array.from({length:8},(_,j)=>[3.08+j*.291,.163*(j+1)]);
    for (const [j,[z,h]] of treads.entries()) {
      const side=7.75-.16*j;
      ledge(-side,side,z,t,base,h,j%2?sill:wall);
    }
    panel(-end,end,t,base,13.32,shadow);
    for (const i of [-1,0,1]) {
      const x=i*pitch;
      const clear=pitch/2-.226*1.49;
      stair?.(xy,{left:x-clear,right:x+clear,end:t-.17,treads});
      arch(x,pitch/2,spring,7.75,f,t,light?7:13);
      portal(x,t);
    }
    for (const x of [-1.5,-.5,.5,1.5].map(i=>i*pitch)) {
      column(x,f+.23,1.3,spring,.226);
      stem(x,3.99,belt+.91,12.65,.222,.182,trim);
      stem(x,3.99,12.50,13.20,.19,.36,wall);
      capital(x,3.797);
      if (!light) {
        for (const s of [-1,1]) capital(x+.193*s,3.99,s,true);
        box(x-.41,x+.41,3.58,4.40,13.07,13.20,trim);
        stem(x,3.99,12.46,12.55,.206,.243,sill);
      }
      box(x-.45,x+.45,3.55,4.46,belt,belt+.92,wall);
      if (!light) {
        ledge(x-.35,x+.35,f-.127,f+.46,spring-.125,spring,trim);
        for (const s of [-1,1]) {
          oval(x+s*.22,spring-.17,f-.132,.14,.145,trim,8);
          oval(x+s*.22,spring-.17,f-.197,.079,.08,stone);
        }
        if (Math.abs(x)<pitch) {
          oval(x,spring+1.30,f-.09,.36,.36,stone,10);
          oval(x,spring+1.30,f-.18,.27,.27,trim,10);
          // Sprays over the two spandrel roundels in the portal plate.
          for (const s of [-1,1]) {
            const at=(u,h,d)=>[x+s*u,spring+h,f-d];
            for (let j=0;j<4;j++) {
              const u=.09+j*.126, h=1.59-.039*j;
              const root=at(u,h,.055),tip=at(u+.27,h+.23-.044*j,.068);
              const mid=at(u+.14,h+.117-.021*j,.174);
              const a=at(u+.11,h+.21-.021*j,.081),b=at(u+.18,h+.011-.021*j,.074);
              face(sill,root,s<0?a:b,tip,mid);
              face(trim,root,mid,tip,s<0?b:a);
            }
          }
        }
        stem(x,3.99,belt+.92,belt+1.08,.35,.28,sill,8);
        panel(x-.32,x+.32,3.53,belt+.13,belt+.8,stone);
        panel(x-.25,x+.25,3.51,belt+.20,belt+.73,trim);
      }
    }
    for (const sign of [-1,1]) {
      const l=sign<0?-end:pitch*1.5, r=sign<0?-pitch*1.5:end;
      ledge(l,r,f,t,base,7.73,wall);
      strip(xy(sign*4.425,sign<0?f:t),xy(sign*4.425,sign<0?t:f),datum+1.25,datum+spring,stone);
      const center=sign*(end-1.18);
      // Arnold's East Loggia looks past the square returns all the way
      // down the terrace. Keep the cross passage clear above the first floor.
      const left=center-1.18,right=center+1.18;
      box(left,right,3.48,8.15,base,7.61,wall);
      for (const [a,b] of [[3.48,4.64],[7.37,t]]) {
        box(left,right,a,b,belt,13.20,wall);
        box(left-.07,right+.07,a-.07,b+.07,belt,belt+.88,sill);
        capital(center-sign*1.18,(a+b)/2,-sign);
        if (!light) {
          box(left-.14,right+.14,a-.13,b+.13,belt+.88,belt+1.04,trim);
          box(left-.12,right+.12,a-.11,b+.11,13.07,13.19,trim);
        }
      }
      for (const k of [-1,1]) {
        const x=center+k*.66;
        ledge(x-.31,x+.31,3.28,3.58,1.28,13.20,trim);
        capital(x,3.24);
        for (const y of [1.18,7.32,8.64])
          panel(x-.39,x+.39,3.22,y,y+.32,sill);
      }
    }
    ledge(-end,end,3.21,t,7.61,belt,trim);
    railings(-6.29,6.29,3.65,belt,.81,light?22:44);
    box(-end,end,3.23,t,13.20,eave,wall);
    ledge(-end,end,3.09,3.245,13.21,13.36,trim);
    panel(-end,end,3.17,13.38,13.48,shade);
    panel(-end,end,3.16,14.26,14.41,shade);
    pediment(3.34+length(portico.pts[1],portico.pts[2]));
    // The portal photograph shows a scalloped frieze between the two
    // projecting caps. Carry its rhythm across the smaller screen too.
    swags(-6,6,3.14,14,12);
    for (let i=-6;i<=6;i++) oval(i,14.02,3.07,.09,.115,trim,light?4:7);
  }
  // A light third-storey screen runs around both roof gardens. The wider
  // center bays have a rail and a shaded planting bed behind the posts.
  function gardenScreen(l,r,z,count,narrow) {
    const low=eave+.24, high=rail-.27;
    ledge(l,r,z,z+.66,eave-.05,low,sill);
    ledge(l,r,z,z+.66,high,rail,trim);
    const step=(r-l)/count;
    for (let i=0;i<=count;i++) {
      const x=l+i*step, w=i===0||i===count?.21:.12;
      if (light) {
        panel(x-w,x+w,z+.12,low,high,trim);
        panel(x+w,x-w,z+.22,low,high,wall);
      }
      else box(x-w,x+w,z+.12,z+.45,low,high,trim);
    }
    panel(l,r,z+.22,low+.72,low+.83,stone);
    panel(r,l,z+.29,low+.72,low+.83,stone);
    if (!narrow) {
      for (let i=0;i<count;i++) {
        const x=l+(i+.5)*step, u=x-step*.41,w=x+step*.41;
        if (light) {
          panel(u,w,z+1.6,eave-.09,low+.44,stone);
          oval(x,low+.64,z+1.66,step*.47,.48,garden,4);
        } else {
          box(u,w,z+1.56,z+2.36,eave-.09,low+.44,stone);
          lid(u+.06,w-.06,z+1.6,z+2.32,low+.46,shadow);
          // Varied, low clumps keep the long view through the roof screens.
          for (const j of [-1,0,1]) {
            const p=x+j*step*.24;
            const leaf=k=>[p+step*.19*sin(k*PI/3),low+.46,z+1.96-.34*cos(k*PI/3)];
            for (let k=0;k<6;k++)
              face((j+k)%2?garden:'#758457',leaf(k),leaf(k+1),[p+.08,low+.91+.14*sin(2*p),z+1.99]);
          }
        }
      }
    }
  }
  function group(x,z) {
    // A small silhouette in the round at each end of the garden railing.
    box(x-.83,x+.83,z-.7,z+.7,rail-.16,rail+.39,wall);
    const y=rail+.39, k=.96, n=light?6:12;
    // T-4576. The winged figure was four stacked posts between two flat boards, its
    // companions a post and a ball each. Turn the three as draped bodies with heads, give
    // the tall one arms and wings of lapping feathers hung from an arm; the places, heights
    // and the wings' reach are the earlier ones, the modelling a liberty of the same kind.
    const carve=(tint,...ps)=>face(tint,...ps);
    const turned=(rows,sides,tint)=>turnedForm(carve,rows,sides,tint);
    turned(drapedRows([x,y,z],k,0,light),n,wall);
    turned(ballRows([x,y+2.8*k,z-.02],[.15*k,.2*k,.165*k],light?3:5),light?6:8,trim);
    for (const s of [-1,1]) {
      const u=x+s*1.16;
      if (light) {
        const wing=[[x,y+1.67,z],[u,y+2.53,z-.19],[u+s*.25,y+3.49,z+.16],[x,y+2.17,z]];
        face(trim,...wing); face(trim,...wing.reverse());
        continue;
      }
      const bone=[[x+s*.22,y+2.2,z+.16],[x+s*.8,y+2.62,z+.2],[u+s*.25,y+3.49,z+.16]];
      limbForm(carve,bone,[.11,.08,.025],6,trim);
      featherWing(carve,bone,[[x+s*.12,y+1.25,z+.24],[u,y+2.3,z+.12],[u+s*.25,y+3.49,z+.16]],
        7,[trim,wall],sill,s<0);
      // Arms held a little out from the sides, hands forward.
      limbForm(carve,[[x+s*.28*k,y+2.33*k,z],[x+s*.47*k,y+1.9*k,z-.12],[x+s*.42*k,y+1.55*k,z-.36],
        [x+s*.41*k,y+1.45*k,z-.43]],[.11*k,.085*k,.055*k,.02*k],6,wall);
      // The two companions at her knees.
      const c=[x+s*.55,y,z-.33], m=.47;
      turned(drapedRows(c,m,s*-.05,true),8,sill);
      turned(ballRows([c[0]-s*.02,y+2.8*m,c[2]-.01],[.16*m,.2*m,.17*m],3),6,trim);
    }
  }
  // Arnold's East Loggia shows a glazed panel door at the end of the
  // upper walk. The reveal is on the inner face of each projecting wing.
  function balconyDoor(s) {
    const jamb=(u,y,d)=>[s*(wing-d),y,6.22-s*u];
    const inset=(l,r,y,h,d,tint)=>{
      face(tint,jamb(l,y,d),jamb(r,y,d),jamb(r,h,d),jamb(l,h,d));
    };
    inset(-1.22,1.22,8.03,12.86,.052,trim);
    inset(-.91,.91,8.04,12.64,.082,shade);
    inset(-.82,.82,8.04,12.48,.108,dark);
    inset(-.79,.79,10.72,10.81,.13,sill);
    inset(-1.32,1.32,12.81,13.13,.16,trim);
    // The East Loggia plate shows three shallow risers at the far door.
    for (let i=0;i<3;i++) {
      const y=belt+.11*i, d=.94-.26*i;
      inset(-1.28,1.28,y,y+.11,d,shade);
      face(sill,jamb(-1.28,y+.11,d),jamb(1.28,y+.11,d),
        jamb(1.28,y+.11,d-.27),jamb(-1.28,y+.11,d-.27));
    }
    if (!light) {
      for (const y of [8.46,9.49]) {
        inset(-.64,.64,y,y+.89,.15,shadow);
        inset(-.56,.56,y+.07,y+.82,.17,dark);
      }
      for (let i=-2;i<=2;i++) {
        const x=i*.31;
        inset(x-.025,x+.025,10.86,12.45,.15,sash);
      }
      inset(-.79,.79,11.59,11.64,.16,sash);
    }
  }
  // Jackson's south lagoon photograph shows hanging cloth in the five
  // wide openings. Set the shade behind the screen on the long elevation.
  function gardenShade(x) {
    const l=x-6.48,r=x+6.48;
    for (const [f,t,y,h] of [[1.53,4.81,17.25,17.87],[4.81,8.1,17.87,17.25]]) {
      face('#c5a984',[l,y,f],[r,y,f],[r,h,t],[l,h,t]);
      face(shade,[l,h,t],[r,h,t],[r,y,f],[l,y,f]);
    }
    for (const i of [l,r]) for (const d of [1.64,7.98])
      stem(i,d,eave-.1,17.3,.079,.079,shadow,4);
    const step=(r-l)/5, n=light?2:5;
    for (let j=0;j<5;j++) {
      const dip=.32+.18*(j===2?2:1)+.12*sin(x+j);
      const fold=(k,t)=> {
        const u=k/n,v=u*(1-u)*4;
        return [l+(j+u)*step,17.25-t*(.14+dip*v),1.53-.18*v*t];
      };
      for (let i=0;i<n;i++) {
        face('#ae8460',fold(i,1),fold(i+1,1),fold(i+1,0),fold(i,0));
        if (!light)
          face(sill,fold(i,1.18),fold(i+1,1.18),fold(i+1,1),fold(i,1));
      }
    }
  }
  function pavilion(s,lagoon) {
    balconyDoor(s);
    const x=s*(half-12.05),l=x-12.05,r=x+12.05;
    // One grouped triple on each floor and two isolated upper lights.
    for (let j=-1;j<=1;j++) {
      const p=x+j*3.34;
      roundLight(p,.47,3.15,5.54,1.32,1.28);
      sashWindow(p,.46,9.72,12.75,1.46);
      if (lagoon && s<0 && j>=0) tiltedSash(p,.46,10.07,.70);
    }
    if (!light) {
      for (let j=-1.5;j<=1.5;j++) {
        const u=x+j*3.34;
        panel(u-.211,u+.211,.396,9.24,13.26,trim);
        panel(u-.38,u+.38,.372,13.04,13.29,sill);
        panel(u-.31,u+.31,.339,9.07,9.27,sill);
        panel(u-.165,u+.165,.39,3.09,5.57,sill);
        panel(u-.25,u+.25,.35,5.42,5.65,trim);
      }
    }
    for (const k of [-1,1]) {
      sashWindow(x+k*9.22,.46,10.45,12.87,1.05);
      const u=x+k*6.48;
      ledge(u-.76,u+.76,.24,.7,base,eave-.23,wall);
      ledge(u-.81,u+.81,.15,.84,13.27,13.56,trim);
      group(u,1.01);
      if (!light) {
        panel(u-.47,u+.47,.20,9.08,13.24,sill);
        panel(u-.42,u+.42,.16,9.16,13.24,wall);
      }
    }
    ledge(l,r,.22,1.21,base,.68,stone);
    ledge(l,r,.14,1.24,7.56,belt,trim);
    ledge(l,r,.03,1.41,14.04,eave,trim);
    ledge(l,r,.08,.57,13.29,13.56,sill);
    panel(l,r,.05,14.11,14.28,shade);
    gardenScreen(l+.42,x-6.48,.29,5,true);
    gardenScreen(x-6.48,x+6.48,.29,5,false);
    gardenScreen(x+6.48,r-.42,.29,5,true);
    gardenShade(x);
    for (const k of [-1,1]) {
      const u=x+k*6.48;
      ledge(u-.85,u+.85,.16,1.75,eave,rail,wall);
      panel(u-.57,u+.57,.13,eave+.61,rail-.51,shade);
      panel(u-.48,u+.48,.10,eave+.74,rail-.61,sill);
    }
    if (!light) swags(l+.75,r-.75,.12,13.9,21);
  }
  function endGarden(span) {
    // Two short returns keep the roof walks legible on the flyover.
    // The gaps lead back to the glazed hall. Leave the central view open.
    for (const sign of [-1,1]) {
      const x=sign*(span-12.05);
      box(x-11.55,x+11.55,.66,23.93,14.2,eave-.08,hall.roof);
      box(x-11.55,x+11.55,23.55,23.93,eave-.08,eave+.38,sill);
      for (const dz of [1.8,6.7,11.56,16.46,21.36]) {
        const u=x-sign*11.37;
        box(u-.21,u+.21,dz-.21,dz+.21,eave-.09,eave+.91,trim);
        if (dz<21) box(u-.12,u+.12,dz,dz+4.91,eave+.54,eave+.72,wall);
      }
    }
  }
  function endFront() {
    const span=depth/2;
    endGarden(span);
    for (const s of [-1,1]) {
      const x=s*18.59;
      for (let j=-2;j<=2;j++) {
        const u=x+j*3.58;
        roundLight(u,.465,3.22,5.3,1.29,1.32);
        sashWindow(u,.45,9.52,12.88,1.56);
      }
      for (const k of [-1,1]) {
        const u=x+k*9.82;
        ledge(u-.61,u+.61,.31,.68,base,eave-.18,wall);
      }
    }
    for (const i of [-1,0,1]) {
      const x=i*3.52;
      roundLight(x,.4,1.19,5.15,1.36,1.48);
      opening(x-1.26,x+1.26,.34,1.15,3.53,'#716657',true);
      sashWindow(x,.36,9.48,12.77,1.59);
    }
    ledge(-span,span,.2,1.36,base,.78,sill);
    ledge(-span,span,.11,1.37,7.58,belt,trim);
    ledge(-span,span,.04,1.5,14.04,eave,trim);
    for (const s of [-1,1]) {
      const x=s*5.87;
      ledge(x-.99,x+.99,.19,.78,.13,eave,wall);
      group(x,1.03);
      ledge(x-.74,x+.74,.29,1.69,eave,rail,wall);
      gardenScreen(x>0?x+.7:-span+.37,x>0?span-.37:x-.7,.34,11,false);
    }
    gardenScreen(-5.4,5.4,.34,5,true);
  }
  function front(lagoon) {
    central();
    arcade(-wing,-end,lagoon);
    arcade(end,wing,lagoon);
    pavilion(-1,lagoon); pavilion(1,lagoon);
    // Low pitched gallery roofs on either side of the portico.
    for (const s of [-1,1]) {
      const a=s<0?-wing:end,b=s<0?-end:wing;
      face(tile,[a,eave,5.85],[b,eave,5.85],[b,16.09,14.12],[a,16.09,14.12]);
      panel(a,b,14.1,14.09,16.09,sill);
      const x=s*end;
      const pts=[[x,eave,5.85],[x,16.09,14.12],[x,eave,14.12]];
      face(wall,...pts); face(wall,...pts.reverse());
      if (!light) for (let i=1;i<=4;i++) {
        const u=a+i*(b-a)/5;
        face(shade,[u-.06,eave+.03,5.85],[u+.06,eave+.03,5.85],
          [u+.06,16.14,14.12],[u-.06,16.14,14.12]);
      }
    }
  }
  function clerestory() {
    // The rotunda sits beneath a longer glazed roof in
    // plate 45. Alternate clear and muted panels mark the iron glazing bars.
    const mid=depth/2, l=28.2;
    const halfRoof=length(rotunda.pts[0],rotunda.pts[1])/2+2.25;
    const f=mid-halfRoof,t=mid+halfRoof,h=20.83,peak=24.76;
    box(-l,l,f,t,14.05,h,wall);
    for (const s of [-1,1]) {
      const z=s<0?f:t;
      panel(l*s,-l*s,z+s*.13,h-.58,h-.34,shade);
      panel(l*s,-l*s,z+s*.12,h-.32,h,trim);
      for (const x of [-19.84,0,19.84]) {
        for (let j=0;j<4;j++) {
          const u=x+(j-1.5)*2.38;
          roundLight(u,z+s*.04,16.81,18.37,-s*1.03,.67);
        }
      }
      // End gables on the short axis of the hall.
      const x=s*l;
      const gable=[[x,h,f],[x,h,t],[x,peak,mid]];
      if (s<0) gable.reverse();
      face(sill,...gable);
      for (let j=0;j<10;j++) {
        const a=-l+j*2*l/10,b=a+2*l/10;
        const pts=[[a,h,z],[b,h,z],[b,peak,mid],[a,peak,mid]];
        if (s>0) pts.reverse();
        face(j%2===0?glass:'#93afb8',...pts);
        const strip=[[a,h+.07,z],[a+.19,h+.07,z],[a+.19,peak+.07,mid],[a,peak+.07,mid]];
        if (s>0) strip.reverse();
        face(rib,...strip);
      }
    }
    box(-l-.12,l+.12,mid-.19,mid+.19,peak-.12,peak+.17,rib);
  }
  orient(7,0,1,6);
  // These blocks terminate at the back walls of the arcades so the
  // courtyard recesses and the roof terraces remain open in both modes.
  box(-wing,wing,9.44,depth-9.44,base,14.19,hall.roof);
  for (const s of [-1,1]) {
    const l=s<0?-half+.54:wing,r=s<0?-wing:half-.54;
    box(l,r,.54,depth-.54,base,14.21,wall);
    lid(l,r,.55,depth-.55,14.23,hall.roof);
    const a=s<0?-wing:end,b=s<0?-end:wing;
    box(a,b,7.9,depth-7.9,base,14.22,sill);
  }
  clerestory();
  front(true);
  orient(1,6,7,0); front(false);
  orient(0,1,6,7); endFront();
  orient(6,7,0,1); endFront();
}
