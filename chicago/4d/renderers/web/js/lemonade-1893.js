// SPDX-License-Identifier: GPL-3.0-or-later
// T-4503, T-4662. Official Views, plate 38, lower right, looking north from the
// Terminal. The sign face is +Z, the shorter view at left is the west wall.
// The hidden sides, colors, joinery and dimensions are reconstructed.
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
  function transom(x) {
    // Both end bays have a dark band above the same horizontal rail.
    // The short uprights are legible above POP CORN only.
    panel(x-.84,x+.84,1.934,2.35,2.577,dark);
    box(x,1.908,edge,1.68,.039,.098,shade);
    if(side===0 && x>0) return;
    for(let i=1;i<20;i++) {
      const u=x-.82+1.64*i/20;
      if(light) {
        panel(u-.016,u+.016,1.947,2.246,2.63,shade);
      } else {
        box(u,1.947,2.621,.027,.299,.033,shade);
        panel(u-.023,u+.023,1.957,1.993,2.644,putty);
        panel(u-.024,u+.024,2.087,2.111,2.644,putty);
      }
    }
    box(x,2.222,2.63,1.68,.053,.067,umber);
  }
  function window(x,open) {
    const lemonade=side===0 && x>0;
    if(open || lemonade) transom(x);
    if(open) return;
    const head=lemonade?1.922:2.32;
    // Keep the backs of the closed bays dark, without daylight seams
    // through the rear wall when looking in at the popcorn window.
    panel(x-.88,x+.88,.921,head,2.571,putty);
    if(side!==2) panel(x-.88,x+.88,.921,head,2.55,dark);
    if(!light || lemonade) {
      for(let i=-8;i<=8;i++) {
        const u=x+i*.095;
        panel(u-.005,u+.005,.942,head,2.577,shade);
      }
    }
    if(lemonade) {
      for(const dx of [-.796,.796]) box(x+dx,.93,2.592,.046,1.004,.068,shade);
      box(x,.94,2.594,1.55,.126,.05,cream);
      if(!light) box(x,1.065,2.595,1.55,.018,.068,milk);
    } else {
      panel(x-.83,x+.83,.964,1.02,2.58,cream);
    }
  }
  for(side=0;side<4;side++) {
    const inside=side===2?dark:umber;
    courses([[-.04,2.697],[.134,2.697,shade],[.175,edge,cream],
      [.774,edge,cream],[.802,2.681,shade],[.857,2.681,milk],
      [.873,2.82,putty],[.93,2.82,milk],[.93,2.55,putty],[.93,2.36,side===2?dark:putty],
      [0,2.36,inside]]);
    if(side===2) panel(-2.635,2.635,.924,2.32,2.525,dark);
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
    courses([[2.303,eave],[2.303,3.167,shade],[2.327,3.167,milk],[2.327,eave,cream]]);
    // Low pyramidal roof with a fine pointed iron crest along the eaves.
    tri(turn([-3.105,2.42,3.105]),turn([3.105,2.42,3.105]),
      [0,3.95,0],side%2?'#8f8274':'#958878');
    if(!light) {
      for(let i=-4;i<=4;i++) {
        const x=i*.64;
        tri(turn([x-.011,2.424,3.105]),turn([x+.011,2.424,3.105]),
          [0,3.958,0],'#8d8072');
      }
    }
    // Taller points divide the repeating open crest into four runs.
    const n=28,step=6.16/n;
    panel(-3.08,3.08,2.438,2.454,3.08,putty);
    for(let i=0;i<n;i++) {
      const x=i*step-3.08,h=i%7===0?.204:.124;
      const tip=2.42+h;
      panel(x-.017,x+.017,2.42,tip-.032,3.09,cream);
      face(milk,[x,tip-.084,3.097],[x+.042,tip-.048,3.097],
        [x,tip,3.097],[x-.042,tip-.048,3.097]);
      if(!light) {
        for(const d of [-1,1])
          tri(turn([x,2.45,3.101]),turn([x+d*.079,2.455,3.101]),
            turn([x+d*.041,2.497,3.101]),putty);
        if(i%7===0) box(x,2.464,3.088,.071,.035,.055,milk);
      }
    }
  }
  side=0;
  box(0,2.304,0,5.18,.035,5.18,dark);
  // T-4505. The continuous court now supplies the floor under the seller.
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
  const folds=light?16:32;
  function fabric(i) {
    const t=i/folds,x=(t-.5)*1.654,wave=Math.cos(8*Math.PI*t);
    const hem=.533+wave*.014+.007*Math.sin(6*Math.PI*t);
    return [[x,2.30,2.69],[x,1.35-.11*(2*t-1)**2,2.824+wave*.009],
      [x,.958,2.859+wave*.019],[x,hem,2.883+wave*.035],
      [x,hem-.022,2.87+wave*.035]];
  }
  for(let i=0;i<folds;i++) {
    const a=fabric(i),b=fabric(i+1);
    face(shade,a[1],b[1],b[0],a[0]);
    face(cream,a[2],b[2],b[1],a[1]);
    face(cream,a[3],b[3],b[2],a[2]);
    face(umber,a[4],b[4],b[3],a[3]);
  }
  // The sill in plate 38 reads as a single uninterrupted line. No
  // individual products or price cards can be identified on its surface.
}
