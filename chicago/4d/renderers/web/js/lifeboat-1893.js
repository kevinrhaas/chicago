// SPDX-License-Identifier: GPL-3.0-or-later
// T-4664. Higinbotham, Report of the President, pp. 233–234, places a lifeboat
// continuously at Woman's Landing. Plate 45 of Official Views fixes the stair,
// not the boat. The open pulling boat and berth are reconstructed (LIFEBOAT.md).
export function drawLifeboat(g, float, n, water, light) {
  // Inside the north end, between stair and end rail. Keep the passenger
  // face of the float free and the working lines off the boarding walk.
  const e=float-1, north=n+6.04;
  const at=(x,y,z)=>[e+x,water+y,z-north];
  const oak=0x77452c, ash=0xc69252, paint=0xf3e9d1, keel=0x472e29;
  const cord=0xc5a476, stripe=0x254557, iron=0x333539;
  const sides=[-1,1], steps=light?12:24;
  const width=t=>.028+.8*(1-t*t);
  const sheer=t=>.5+.21*t*t;
  const rim=(side,t)=>at(side*width(t),sheer(t),2.55*t);
  for(const side of sides) {
    // Outside planks, contrasting sheer strake, gunwale, inner frames and sole.
    const section=t=>{
      const x=width(t)*side, h=sheer(t), z=2.55*t;
      return [at(0,-.23,z), at(.72*x,-.08,z), at(.91*x,.18,z),
        at(.98*x,h-.12,z), at(x,h,z), at(.91*x,h,z),
        at(.81*x,.11,z), at(0,.11,z)];
    };
    for(let i=1;i<=steps;i++) {
      const t=2*i/steps-1, a=section(t-2/steps), b=section(t);
      const colors=[keel,paint,paint,stripe,oak,0xd9c5a1,ash];
      for(let j=0;j<colors.length;j++) {
        const pts=[a[j],a[j+1],b[j+1],b[j]];
        g.quad(...(side===1?pts:pts.reverse()),colors[j]);
      }
      if(!light) {
        g.rod(a[2],b[2],.013,.013,0xbbaa90,5,false);
        g.rod(a[4],b[4],.027,.027,oak,6,false);
        if(i%2===0)g.rod(b[5],b[6],.022,.022,oak,5,false);
      }
    }
    const end=2.55*side;
    g.rod(at(0,-.23,end),at(0,.77,end),.034,.058,oak,7);
    // Paired thole pins, stowed oars and two padded fenders at the float.
    for(const t of [-.19,.19]) {
      const x=width(t)*side*.96;
      for(const dz of [-.055,.055])
        g.rod(at(x,sheer(t),2.55*t+dz),at(x,.63,2.55*t+dz),.021,.02,iron,5);
    }
    const u=side*.43;
    g.rod(at(u,.39,-1.5),at(u,.39,1.12),.027,.035,ash,7);
    g.box(at(u,.385,1.37),[.14,.038,.57],oak);
    g.oval(at(.894,.34,side*.55),[.105,.24,.105],cord,7,4);
    g.rod(rim(1,side*.22),at(1,.68,side*.55),.021,.021,cord,5);
  }
  for(const z of [-1.68,-.56,.56,1.68]) {
    const w=width(z/2.55)*1.82;
    g.box(at(0,.328,z),[w,.06,.29],oak);
    g.box(at(0,.356,z),[w,.018,.25],ash);
  }
  // Coiled line on the forward floorboards, no permanent cordon ashore.
  const count=light?12:40;
  for(let i=0;i<count;i++) {
    const coil=k=>{
      const t=k/count, a=t*Math.PI*(light?2:6), r=.105+.152*t;
      return at(r*Math.cos(a),.14,-1.1+r*Math.sin(a));
    };
    g.rod(coil(i),coil(i+1),.024,.024,cord,5,false);
  }
  // A painter to the existing north pile and a stern line to the stair post.
  for(const [end,x,h,z] of [[-1,float+.18,1.31,-n-8.73],[1,float,.94,-n-3.08]]) {
    const tie=at(0,.725,end*2.55), bend=[(x+e)/2,water+.76,(z+tie[2])/2];
    g.rod(tie,bend,.018,.018,cord,6);
    g.rod(bend,[x,water+h,z],.018,.018,cord,6);
  }
  return {id:'womans_landing:lifeboat',e,n:north,bearing:0,length:5.22,beam:1.72};
}
