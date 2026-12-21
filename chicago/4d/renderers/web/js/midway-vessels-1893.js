// SPDX-License-Identifier: GPL-3.0-or-later
// Jarvis stereo cards, Library of Congress 2022654103, 2022654104,
// 2023634575. These props have no assigned contents or function.
export function cask1893({quad,tri,light}) {
  const n=light?10:16;
  const wood=['#8b6547','#795637','#876143','#815d3f','#906847'];
  const strap='#493e32', edge='#756451';
  const ring=(r,y)=>Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n;
    return [r*Math.cos(a),y,r*Math.sin(a)];
  });
  const base=ring(.314,0);
  let last=base;
  function row(r,y,color) {
    const next=ring(r,y);
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      quad(last[i],next[i],next[j],last[j],color??wood[i%wood.length]);
    }
    last=next;
  }
  // Narrow chimes, a rounded bilge and two hoops at either end.
  row(.321,.032);
  row(.335,.037,strap);
  row(.344,.082,strap);
  row(.331,.089,edge);
  row(.356,.235);
  row(.369,.24,strap);
  row(.375,.279,strap);
  row(.362,.285,edge);
  row(.377,.5);
  row(.362,.715);
  row(.375,.721,strap);
  row(.369,.76,strap);
  row(.356,.765,edge);
  row(.331,.911);
  row(.344,.918,strap);
  row(.335,.963,strap);
  row(.321,.968,edge);
  row(.314,1);
  row(.286,1,'#a07b57');
  row(.286,.971,'#513e31');
  for(let i=0;i<n;i++) {
    const j=(i+1)%n;
    tri([0,.971,0],last[j],last[i],'#745339');
    tri([0,0,0],base[i],base[j],strap);
  }
}

// Lipped, pale plank box on a dark raised base. +Z faces the avenue.
export function vergeBox1893({quad,light}) {
  const board=['#d6c9b1','#dfd4bd','#d9cdb5','#e3d7bf'];
  const foot='#6c5844', lip='#b3a690';
  const square=(r,y)=>[[-r,y,r],[r,y,r],[r,y,-r],[-r,y,-r]];
  let last=square(.235,0);
  quad(last[3],last[2],last[1],last[0],foot);
  function row(r,y,tint) {
    const next=square(r,y);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(last[i],last[j],next[j],next[i],tint);
    }
    last=next;
  }
  row(.235,.181,foot);
  row(.271,.181,'#564939');
  row(.271,.21,'#82705c');
  for(let i=0;i<7;i++) {
    const y=.21+i*.105;
    if(!light) {
      row(.266,y+.005,lip);
      row(.271,y+.01,'#a29580');
    }
    row(.271,y+.105,board[i%4]);
  }
  row(.263,.948,lip);
  row(.263,.958,'#605445');
  row(.282,.96,'#998971');
  row(.282,.991,lip);
  row(.275,1,'#e6dbc5');
  quad(...last,'#d8cbb7');
}
