// SPDX-License-Identifier: GPL-3.0-or-later
// T-4503. Official Views, plate 38, lower right, looking north from the
// Terminal. The sign face is +Z, the shorter view at left is the west wall.
// The hidden sides, colors, stock and dimensions are reconstructed.
import { lettering } from './fair-signs-1893.js';

export function lemonadeStand({quad,tri,light}) {
  const cream='#e6d9c0', shade='#b3a48e', milk='#fff0d4', putty='#d5c5a9';
  const brass='#b9985a', umber='#73513d', dark='#443126', ink='#2a2623';
  const bay=1.76, edge=2.64, eave=3.15;
  let side=0;
  function turn([x,y,z]) {
    switch(side) {
      case 1: return [-z,y,x];
      case 2: return [-x,y,-z];
      case 3: return [z,y,-x];
      default: return [x,y,z];
    }
  }
  function face(color,a,b,c,d) { quad(turn(a),turn(b),turn(c),turn(d),color); }
  function panel(l,r,b,t,z,color) {
    face(color,[l,b,z],[r,b,z],[r,t,z],[l,t,z]);
  }
  function box(x,b,z,w,h,d,color) {
    const l=x-w/2,r=x+w/2,f=z+d/2,k=z-d/2,t=b+h;
    const low=[[l,b,f],[r,b,f],[r,b,k],[l,b,k]];
    const high=low.map(([a,,c])=>[a,t,c]);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(color,low[i],low[j],high[j],high[i]);
    }
    face(color,...high);
    face(color,...low.reverse());
  }

  // Mouldings wrap all four faces. Each course shares a mitre with
  // its neighbor, including the horizontal returns under the eaves.
  function courses(rows) {
    for(let i=1;i<rows.length;i++) {
      const [b,r]=rows[i-1], [t,s,color]=rows[i];
      face(color,[-r,b,r],[r,b,r],[s,t,s],[-s,t,s]);
    }
  }
  function post(x) {
    const corner=Math.abs(x)===edge;
    const w=corner ? .19 : .113;
    box(x,.905,edge,w,1.505,w,cream);
    for(const y of [.935,2.107]) {
      box(x,y,edge,w+.047,.134,w+.04,putty);
      box(x,y+.131,edge,w+.067,.045,w+.061,milk);
    }
    if(!light) {
      for(const dx of [-.026,.026])
        panel(x+dx-.008,x+dx+.008,1.118,2.091,edge+w/2+.004,shade);
    }
  }
  function window(x,open) {
    if(open) {
      // A narrow transom with close-spaced uprights above the serving hatch.
      panel(x-.84,x+.84,1.94,2.35,2.577,dark);
      box(x,1.908,edge,1.68,.044,.085,putty);
      const n=light?9:18;
      for(let i=1;i<n;i++) {
        const u=x-.83+1.66*i/n;
        panel(u-.014,u+.014,1.947,2.344,2.63,shade);
      }
    } else {
      panel(x-.89,x+.89,.93,2.39,2.571,putty);
      panel(x-.89,x+.89,.93,2.39,2.555,umber);
      if(!light) {
        for(let i=-8;i<=8;i++) {
          const u=x+i*.095;
          panel(u-.005,u+.005,.942,2.34,2.577,shade);
        }
      }
      panel(x-.83,x+.83,.964,1.02,2.58,cream);
    }
  }
  for(side=0;side<4;side++) {
    courses([[-.04,2.697],[.134,2.697,shade],[.175,edge,cream],
      [.774,edge,cream],[.802,2.681,shade],[.857,2.681,milk],
      [.873,2.82,putty],[.93,2.82,milk],[.93,2.36,putty],[0,2.36,umber]]);
    for(const x of [-bay,0,bay]) {
      // The signs are painted in recessed panels, below the counter lip.
      panel(x-.731,x+.731,.24,.721,2.65,putty);
      face(shade,[x-.748,.745,2.672],[x+.748,.745,2.672],
        [x+.731,.721,2.65],[x-.731,.721,2.65]);
      for(const dx of [-.755,.755]) box(x+dx,.18,2.654,.052,.607,.049,cream);
      window(x,(side===0 && x<0)||(side===1 && x!==0));
    }
    for(const x of [-edge,-bay/2,bay/2]) post(x);
    courses([[2.317,2.44],[2.317,edge,dark],[2.274,eave,shade],
      [2.344,eave,cream],[2.38,3.105,putty],[2.42,3.105,milk]]);
    // Low pyramidal roof with a fine pointed iron crest along the eaves.
    tri(turn([-3.105,2.42,3.105]),turn([3.105,2.42,3.105]),
      [0,3.95,0],side%2?'#8f8274':'#958878');
    if(!light) {
      for(let i=-4;i<=4;i++) {
        const x=i*.64;
        tri(turn([x-.011,2.424,3.105]),turn([x+.011,2.424,3.105]),
          [0,3.958,0],'#7a7066');
      }
    }
    const n=28,step=6.16/n;
    for(let i=0;i<n;i++) {
      const x=i*step-3.08,h=i%7===0?.22:.136;
      tri(turn([x-.046,2.42,3.08]),turn([x+.046,2.42,3.08]),turn([x,2.42+h,3.08]),milk);
      if(!light) {
        panel(x+.025,x+step-.025,2.44,2.463,3.08,putty);
        face(cream,[x,2.433,3.088],[x+.055,2.478,3.088],
          [x,2.472+h*.42,3.088],[x-.055,2.478,3.088]);
      }
    }
  }
  side=0;
  box(0,2.304,0,5.18,.035,5.18,dark);
  quad([-2.42,.037,2.42],[2.42,.037,2.42],[2.42,.037,-2.42],[-2.42,.037,-2.42],dark);
  box(0,3.908,0,.12,.118,.12,putty);
  const top=Array.from({length:8},(_,i)=>{
    const a=i*Math.PI/4;
    return [.101*Math.sin(a),4.05,.101*Math.cos(a)];
  });
  for(let i=0;i<top.length;i++) {
    const j=(i+1)%top.length;
    tri(top[i],top[j],[0,4.22,0],brass);
    tri(top[j],top[i],[0,3.963,0],umber);
  }

  // Small capitals for POP CORN. The second sign has thinner horizontal
  // strokes, prominent serifs and nearly uniform letter height.
  const start=-bay-.566;
  for(const [word,offset,width,height] of [
    ['P',0,.142,.198],['OP',.163,.28,.16],
    ['C',.509,.148,.198],['ORN',.678,.454,.16]
  ]) lettering(face,word,start+offset+width/2,.435,2.659,width,height,ink);
  lettering(face,'LEMONADE',bay,.443,2.659,1.237,.169,ink,'roman');

  // Center blind drops below the sill. Its folds fan away from the wall
  // to clear the projecting ledge and catch the light across the hem.
  const folds=light?10:24;
  function fabric(i) {
    const t=i/folds,x=(t-.5)*1.654,wave=Math.cos(6*Math.PI*t);
    return [[x,2.3,2.69],[x,.958,2.859+wave*.019],
      [x,.461+wave*.017,2.883+wave*.035]];
  }
  for(let i=0;i<folds;i++) {
    const a=fabric(i),b=fabric(i+1);
    face(putty,a[1],b[1],b[0],a[0]);
    face(cream,a[2],b[2],b[1],a[1]);
  }

  // Inside the open bay, leave the middle of the ledge free to serve.
  // The paper sacks and fruit are conjectural, not a menu or price list.
  for(let i=0;i<(light?2:4);i++) {
    const x=-2.435+.121*i,z=2.536+(i%2)*.053;
    box(x,.93,z,.109,.185,.104,i%2?'#dcb984':'#ecd09f');
    const p=[x,1.154+i*.006,z];
    const rim=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([u,v])=>[x+u*.054,1.115,z+v*.052]);
    for(let j=0;j<4;j++) tri(rim[j],rim[(j+1)%4],p,j%2?milk:'#f2d991');
  }
  box(-1.244,.93,2.559,.476,.061,.317,umber);
  box(-1.244,.988,2.559,.486,.021,.327,brass);
  for(let i=0;i<(light?4:7);i++) {
    const x=-1.403+i%4*.105,z=2.487+Math.floor(i/4)*.124;
    const color=i%2?'#efc037':'#f3d44c';
    const rim=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([u,v])=>[x+u*.041,1.046,z+v*.033]);
    for(let j=0;j<4;j++) {
      const a=rim[j],b=rim[(j+1)%4];
      tri(a,b,[x,1.088,z],color);
      tri(b,a,[x,1.005,z],'#bc8827');
    }
  }
}
