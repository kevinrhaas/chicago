// SPDX-License-Identifier: GPL-3.0-or-later
// T-4576: turned profiles for the state buildings' domes, bells and carved masses.
// The builders loft a ring through three or four straight sections, so a dome read as
// stacked cones however many sides it had. turned() passes one smooth curve through the
// builder's own sections: every radius and level a view or a text gave stays exactly
// where it was, and only the straight runs between them are bent. Nothing is added.

// Sections are the loft's own [scale about the ring's centre, level, finish]; `r` is the
// ring's radius in metres, wanted only to weigh a metre out against a metre up. Each run
// is cut into `steps` pieces that keep the upper section's finish, as the loft colours
// them. A run that ends on the axis ([0,level]) closes level, as a dome does; `tip`
// keeps a point there (a spire, a finial).
export function turned(r,steps,sections,tip=false) {
  const n=sections.length;
  if(steps<2||n<3) return sections;
  const p=sections.map(([k,y])=>[k*r,y]), last=p[n-1], prior=p[n-2];
  const q=[[2*p[0][0]-p[1][0],2*p[0][1]-p[1][1]],...p,
    !tip&&last[0]===0?[-prior[0],prior[1]]:[2*last[0]-prior[0],2*last[1]-prior[1]]];
  // Centripetal knots: the curve cannot loop or overshoot between unevenly spaced sections.
  const gap=(a,b)=>Math.max(1e-6,Math.sqrt(Math.hypot(a[0]-b[0],a[1]-b[1])));
  const mix=(a,b,ta,tb,t)=>[0,1].map(i=>(a[i]*(tb-t)+b[i]*(t-ta))/(tb-ta));
  const out=[sections[0]];
  for(let i=1;i<n;i++) {
    const [a,b,c,d]=[q[i-1],q[i],q[i+1],q[i+2]];
    const t1=gap(a,b),t2=t1+gap(b,c),t3=t2+gap(c,d);
    for(let j=1;j<steps;j++) {
      const t=t1+(t2-t1)*j/steps;
      const ab=mix(a,b,0,t1,t),bc=mix(b,c,t1,t2,t),cd=mix(c,d,t2,t3,t);
      const [x,y]=mix(mix(ab,bc,0,t2,t),mix(bc,cd,t1,t3,t),t1,t2,t);
      out.push([Math.max(x/r,.004),y,sections[i][2]]);
    }
    out.push(sections[i]);
  }
  return out;
}

// Sides for a round piece of radius `r` metres: a facet about a third of a metre long on
// Full and never fewer than `least`, so a column and a seventy-foot dome both read round
// (round-normals-1893.js then lights ten sides and up as a curve). Light keeps the
// builder's own cheap count.
export const sidesFor=(light,cheap,r,least=12)=>light?cheap:
  Math.max(least,Math.min(36,2*Math.ceil(Math.PI*r/.34)));
