// SPDX-License-Identifier: GPL-3.0-or-later
// T-4505. Official Views 38, between the two lamps west of the popcorn
// counter. The pale boards and open iron supports are visible. Their
// sections, paint and fastenings are inferred. The sitter faces -Z.
export function terminalBench1893({quad,tri,light}) {
  const iron='#343530', rim='#474740';
  // Sweep an X span along a side profile. Each row gives the two edges
  // of one cut in Y,Z. Only the ends of the whole piece need caps.
  function strip(x,width,rows,tint) {
    const l=x-width/2, r=x+width/2;
    let last;
    for (const [y,z,h,d] of rows) {
      const cut=[[l,y,z],[r,y,z],[r,h,d],[l,h,d]];
      if (!last) quad(...cut,tint);
      else for (let i=0;i<4;i++) {
        const j=(i+1)%4;
        quad(last[i],cut[i],cut[j],last[j],tint);
      }
      last=cut;
    }
    quad(...last.reverse(),tint);
  }
  const seat=z=>.438+.034*((z-.015)/.32)**2;
  const rake=y=>.144+.226*(y-.40);
  const paint=['#d8ccb1','#e1d5bb','#dacdb2'];
  // Five slightly cupped seat slats, with a rounded leading edge.
  for (let i=0;i<5;i++) {
    const z=-.321+i*.10;
    const cut=d=>[seat(d),d,seat(d)-.032,d];
    const rows=[cut(z),cut(z+.089)];
    if (!i && !light) rows.unshift([seat(z)-.009,-.33,seat(z)-.024,-.33]);
    strip(0,1.96,rows,paint[i%3]);
  }
  const back=y=>[y,rake(y),y,rake(y)+.03];
  for (const y of [.554,.752]) {
    strip(0,1.96,[back(y),back(y+.151)],paint[y<.7?0:1]);
  }
  for (const x of [-.81,0,.81]) {
    // The back standard continues down to the splayed rear foot.
    const leg=(y,z,w)=>[y,z,y,z+w];
    const upright=y=>leg(y,rake(y)+.028,.035);
    strip(x,.039,[leg(0,.235,.068),leg(.104,.204,.038),
      leg(.303,.155,.036),upright(.4),upright(.94)],iron);
    strip(x,.038,[leg(0,-.307,.074),leg(.112,-.243,.037),
      leg(.304,-.175,.034),leg(.426,-.215,.045)],iron);
    const rail=z=>[seat(z)-.029,z,seat(z)-.058,z];
    strip(x,.046,[-.29,-.17,0,.204].map(rail),rim);
    if (light) continue;
    // Arched brace below the seat and small domed bolt heads.
    const arch=z=>[.38-4*z*z,z,.359-4*z*z,z];
    strip(x,.024,[-.182,-.12,-.06,0,.06,.12,.182].map(arch),iron);
    for (const y of [.63,.828]) {
      const head=[x,y,rake(y)-.007];
      const edge=i=>{
        const a=i*Math.PI/3, h=y+.012*Math.sin(a);
        return [x+.012*Math.cos(a),h,rake(h)+.001];
      };
      for (let i=0;i<6;i++) tri(head,edge(i+1),edge(i),rim);
    }
  }
}
