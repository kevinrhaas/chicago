/** The Comptroller's cash room. Lohr, Fair Management pp. 205–206 and 210.
 * A sightline through two existing lights, never a public teller window.
 * BANK.md distinguishes the recorded work from the conjectural fittings. */
const casework='#323c42', steel='#858579', brass='#b79a5b', rim='#544c40',
      walnut='#5c3924', oak='#986c46', paper='#dacbaa', ink='#453d30';

export function bankRoom(f, api, datum, left, right) {
  const {light, strip, slab, vertex}=api, {xy,panel}=f;
  // Depth runs inward from the front of the fins. The back is just
  // short of the wall of the long blue range behind the entrance.
  const at=(x,d)=>xy(x,-d);
  function box(x,d,y,w,z,h,c,top=c) {
    const p=[at(x-w/2,d),at(x+w/2,d),at(x+w/2,d+z),at(x-w/2,d+z)];
    for(let i=0;i<4;i++) strip(p[i],p[(i+1)%4],datum+y,datum+y+h,c);
    slab(p,datum+y+h,top);
  }
  // Short cylinders pointing toward the glass for dials and paper rolls.
  function drum(x,d,y,r,len,c,end) {
    const n=light?8:12;
    const pt=(i,z)=>{
      const a=i*2*Math.PI/n;
      return [at(x+r*Math.cos(a),z),datum+y+r*Math.sin(a)];
    };
    for(let i=0;i<n;i++) {
      const p=pt(i,d),q=pt(i+1,d),s=pt(i,d+len),t=pt(i+1,d+len);
      for(const [a,b] of [[at(x,d),datum+y],p,q]) vertex(a,b,end);
      for(const [a,b] of [p,s,t,p,t,q]) vertex(a,b,c);
    }
  }
  const lo=left-.95, hi=right+.95;
  panel(lo,hi,.19,2.5,'#463e34',-2.37);
  strip(at(lo,2.37),at(lo,1.25),datum+.19,datum+2.5,rim);
  strip(at(hi,1.25),at(hi,2.37),datum+.19,datum+2.5,rim);
  // The underside of the ceiling faces the desks.
  strip(at(hi,1.23),at(lo,1.23),datum+2.5,datum+2.5,rim,at(lo,2.37),at(hi,2.37));
  // Recessed lights sit either side of a solid pier.
  panel(left+.56,right-.56,.19,2.46,casework,-1.26);
  for(const x of [left,right]){
    panel(x-.56,x+.56,.19,.63,casework,-1.23);
    api.glazing.strip(at(x-.56,1.23),at(x+.56,1.23),datum+.63,datum+2.45);
    box(x,1.27,.19,1.8,.93,.88,walnut);
    box(x,1.265,1.07,1.84,.98,.065,oak,rim);
  }

  // Receipt verification: open ruled book, a pen, deposit slips and
  // three rows of wrapped change. No figures or customer names invented.
  const top=1.135, book=left-.19;
  box(book,1.34,top,.475,.325,.027,'#364436');
  for(const dir of [-1,1]){
    const x=book+dir*.112;
    box(x,1.35,top+.027,.214,.303,.021,paper);
    for(let i=0;i<(light?3:8);i++)
      slab([at(x-.09,1.61-i*.031),at(x+.09,1.61-i*.031),at(x+.09,1.614-i*.031),at(x-.09,1.614-i*.031)],datum+top+.049,steel);
  }
  box(book-.25,1.373,top,.014,.206,.013,ink);
  box(book-.25,1.40,top+.013,.014,.023,.003,brass);
  box(left+.257,1.51,top,.314,.285,.043,oak);
  for(let i=0;i<3;i++)
    for(let j=0;j<4-i;j++)
      drum(left+.158+j*.066+i*.033,1.533,top+.075+.057*i,.032,.182,'#bca179',steel);
  box(left-.26,1.82,top,.35,.21,.086,walnut);
  box(left-.26,1.831,top+.086,.32,.182,.045,paper);
  // Desk light over the books, on a brass post under a shaded hood.
  box(left+.24,1.94,top,.25,.162,.045,brass);
  box(left+.24,2.01,top+.045,.028,.03,.43,brass);
  box(left+.24,1.83,top+.46,.407,.242,.033,paper);
  box(left+.24,1.81,top+.493,.443,.27,.073,'#23493f');
  box(left+.24,1.86,top+.566,.343,.175,.037,'#396458');

  // Locked case and a document tray in the adjoining bay.
  const x=right+.09;
  box(x,1.797,top,.86,.50,.98,casework);
  box(x,1.76,top+.066,.75,.037,.85,steel);
  box(x,1.737,top+.081,.72,.023,.82,'#414949');
  for(const h of [.16,.72]) box(x+.358,1.696,top+h,.065,.066,.107,brass);
  drum(x,1.70,top+.63,.109,.037,brass,brass);
  drum(x,1.653,top+.63,.079,.047,casework,ink);
  drum(x,1.629,top+.63,.042,.024,steel,steel);
  if(!light) for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    box(x+.091*Math.cos(a),1.694,top+.625+.091*Math.sin(a),.009,.006,.01,ink);
  }
  drum(x,1.657,top+.343,.046,.081,brass,brass);
  box(x-.105,1.627,top+.326,.257,.03,.034,brass);
  box(right-.186,1.339,top,.46,.275,.058,oak);
  box(right-.186,1.36,top+.058,.403,.224,.036,paper);
  box(right-.186,1.359,top+.094,.074,.225,.003,'#956242');
}
