// The Official Guide (p.188) places a taffy maker and a flower shop on
// this bridge. The two unnamed bays, fittings and stock are reconstructed.
// See BRIDGE-DETAIL.md. Local depth is measured back from the shop line.
export function venetianCounter({flowers,part,face,full,center,width,paint,cream,metal}) {
  const dark=0x493a37, enamel=0xfff2da;
  // The display side keeps the half metre recess. Beside it a service
  // opening looks through to the work surface across a clear staff aisle.
  const left=center-width/2, right=center+width/2;
  part(0,1.65,2.84,width+1.49,3.3,.2,cream);
  part(0,2.73,1.65,width+1.49,1.14,2.18,cream);
  part(0,.021,1.65,width+1.49,.042,2.18,dark);
  for (const u of [left-1.26,right+.08]) part(u,1.1,1.65,.12,2.2,2.18,cream);
  part(center,.45,.39,width,.9,.66,paint);
  part(center,.94,.398,width,.08,.79,cream);
  part(center,.877,.049,width,.043,.033,metal);
  part(center-width/4,1.57,.535,width/2,1.18,.05,0x456271);
  part(center,1.571,.047,.062,1.182,.087,metal);
  part(center-width/4,1.93,.277,width/2,.055,.47,metal);
  part(center,.492,2.47,width,.9,.54,paint);
  part(center,.97,2.44,width,.056,.6,enamel);
  part(center,1.625,2.589,width,.055,.302,dark);
  for(let i=0;i<7;i++) {
    const u=left+.28+i*.49;
    part(u,1.746,2.576,.37,.187,.235,i%2?enamel:paint);
    part(u,1.855,2.576,.38,.031,.24,metal);
  }
  if(flowers) {
    // Three pails in the showcase and one on the back bench. The right
    // half of the public sill is reserved for passing a bouquet across.
    for(let i=0;i<4;i++) {
      const u=left+.3+i*.6,z=i===3?2.456:.277,base=i===3?.998:.98;
      const sides=full?14:8, step=2*Math.PI/sides;
      const pail=(a,h,r)=>[u+r*Math.cos(a),base+h,z+r*Math.sin(a)];
      for(let m=0;m<sides;m++) {
        const a=m*step, b=(m+1)*step;
        face(pail(a,0,.102),pail(a,.26,.144),pail(b,.26,.144),pail(b,0,.102),metal);
        face(pail(a,.26,.144),pail(a,.29,.144),pail(b,.29,.144),pail(b,.26,.144),cream);
        face(pail(a,.29,0),pail(b,.29,.144),pail((a+b)/2,.29,.144),pail(a,.29,.144),dark);
      }
      for(let j=-1;j<=1;j++) {
        const h=.235+.07*((i+j+4)%3), x=u+j*.089, d=z+j*.06;
        part(x,base+.29+h/2,d,.02,h,.018,0x357249);
        const tint=[0xeea225,0xa52735,0xffdcca][(i+j+4)%3];
        const petal=(a,r,dz)=>[x+r*Math.cos(a),base+.29+h+r*Math.sin(a),d+dz];
        const petals=full?8:5;
        for(let l=0;l<petals;l++) {
          const a=2*Math.PI*l/petals,b=2*Math.PI*(l+1)/petals;
          face(petal(a,0,0),petal(b,.049,-.018),petal((a+b)/2,.084,-.028),petal(a,.049,-.018),tint);
        }
        part(x,base+.29+h,d-.008,.04,.042,.023,0xfac843);
        if(full) for(const s of [-1,1]) {
          const b=base+.165+h+s*.035;
          const leaf=[[x,b-.04,d],[x+s*.065,b,d-.02],[x+s*.085,b+.065,d],[x,b+.022,d+.012]];
          face(...(s===1?leaf.reverse():leaf),0x477856);
        }
      }
    }
    return;
  }
  // A striped batch stretched across a slab, with cut lengths alongside.
  const slab=center+.67;
  part(slab,1.032,2.398,1.95,.068,.475,metal);
  for(let j=0;j<5;j++) {
    part(slab-.205,1.095,2.27+j*.036,1.33,.058,.036,j%2?enamel:0xbb4832);
    part(slab+.555+j*.084,1.095,2.355,.069,.058,.18,j%2?enamel:0xbb4832);
  }
  // Wrapped pieces in shallow partitioned trays. Each wrapper narrows at
  // both ends and opens in a fan, keeping the coloured centre exposed.
  const paper=0xf7dfb5;
  for(let i=0;i<3;i++) {
    const x=left+.3+.6*i, z=.275;
    part(x,1.005,z,.576,.05,.43,dark);
    for(const s of [-1,1]) {
      part(x+s*.276,1.066,z,.024,.072,.43,metal);
      part(x,1.054,z+s*.204,.528,.048,.022,cream);
    }
    for(let j=0;j<(full?4:2);j++) for(const s of [-1,1]) {
      const u=x+s*.125, d=z-.14+j*.093;
      const tint=[0xf29d65,0xffecb7,0xba5037][(i+j)%3];
      if(!full) { part(u,1.07,d,.118,.08,.072,tint); continue; }
      const wrap=(k,a,r)=>[u+k,1.07+r*Math.cos(a),d+r*Math.sin(a)];
      for(let m=0;m<8;m++) {
        const a=m*Math.PI/4,b=(m+1)*Math.PI/4;
        face(wrap(-.058,a,.04),wrap(-.058,b,.04),wrap(.058,b,.04),wrap(.058,a,.04),tint);
        for(const k of [-1,1]) {
          const fold=[wrap(k*.058,a,.04),wrap(k*.058,b,.04),wrap(k*.078,b+.35,.01),wrap(k*.078,a+.35,.01)];
          face(...(k===1?fold:fold.reverse()),paper);
        }
      }
      for(const k of [-1,1]) {
        const flap=[wrap(.077*k,.25,.01),wrap(.11*k,.5,.043),wrap(.11*k,3.64,.043),wrap(.077*k,3.39,.01)];
        face(...flap,paper);
        face(...flap.reverse(),paper);
      }
    }
  }
}
