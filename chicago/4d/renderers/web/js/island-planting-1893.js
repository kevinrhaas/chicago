/** Wooded Island shoreline. Low rushes under the leaning willow thickets
 * of Official Views plate 57 and Olmsted's account, pp. 678–679. */
const {sin,cos,PI}=Math;
const turn=2*PI;
const gold=PI*(3-Math.sqrt(5));
const reeds=['#809144','#617836','#94a54d','#638337','#b1ac5b'];
const leaves=['#829e55','#99ac65','#6e9546','#74935e','#adc183'];
const shade=['#445e34','#53703f','#5e8144','#3b5b38','#6e8845'];

// Unequal clumps of upright and bowed blades. Darker, tightly packed
// roots flare into sunlit tips. Positive local X points down the bank.
export function rushes(light,close,{tri,quad,taper}) {
  const count=close?(light?51:76):(light?18:26);
  for(let i=0;i<count;i++) {
    const group=i%7, a=group*gold, b=a+.63*sin(9.4*i)+.75*sin(4*i);
    const radius=.36*Math.sqrt(group/6);
    const c=cos(b),s=sin(b);
    const x=.77*radius*cos(a)+.094*c, z=.77*radius*sin(a)+.094*s;
    const lift=.85+.17*sin(i*7.4)-radius*.69;
    const reach=.1+radius*(.96+.25*cos(i*1.6));
    const width=close?.018+.006*sin(i*5):.056;
    const point=(t,w)=>{
      const bend=reach*t*(.46+.54*t)+.23*radius*t;
      const side=width*w+.06*sin(t*PI)*sin(i);
      return [x+c*bend-s*side+.087*t*t, lift*t-.16*(1-t)+.19*reach*sin(t*PI),
        z+s*bend+c*side,w,.2+.8*t];
    };
    const tip=point(1,0);
    if(close) {
      const l=point(.54,-1),r=point(.54,1);
      quad(point(0,-.58),point(0,.58),r,l,shade[(i+group)%5]);
      tri(l,r,tip,reeds[i%5]);
    } else tri(point(0,-.65),point(0,.65),tip,reeds[i%5]);
  }
  if (!close) return;
  for(let i=0;i<(light?2:4);i++) {
    const x=.14*cos(i*gold), z=.14*sin(i*gold), h=.76+.09*sin(4*i);
    const lean=.023+.044*cos(i*4);
    taper(x,z,-.12,h+.12,.007,.007,.72,'#647441',3,lean,0,false);
    taper(x+lean,z,h,.13,.015,.015,.77,'#694632',5);
    taper(x+lean,z,h+.13,.049,.004,.004,0,'#a18457',3);
  }
}

// Several stems rise from one stool. Preserve the broad outline in the
// distance, then resolve each outer tuft into sprays within walking range.
export function willows(light,close,{tri,quad,taper}) {
  const n=light?7:10;
  for(let i=0;i<n;i++) {
    const a=i*gold, c=cos(a), s=sin(a), r=.14+i*.048;
    const h=.89-.69*r+.086*sin(i*4.7);
    const x=.13+r*c,z=r*s;
    taper(.08*c,.08*s,-.1,h+.1,.019,.019,.28,'#635738',3,
      x-.08*c,z-.08*s,false);

    // Keep a compact shadow core around the stem. Stagger its lower
    // fringe and leave the wood exposed below the outer shoots.
    const spread=.21+.052*cos(i*5);
    const sides=close?7:3;
    const shoulder=(j,t)=>{
      const b=a+turn*(j%sides)/sides;
      const d=spread*(.88+.19*cos(3*b+t));
      return [x*(1-.13*t)+d*cos(b),h-.22*t+.063*sin(5*b+2*t),z*(1-.13*t)+d*sin(b)];
    };
    for(let j=0;j<sides;j++) {
      const u=shoulder(j,0),v=shoulder(j+1,0),l=shoulder(j,1),m=shoulder(j+1,1);
      tri(u,v,[x,h+.1,z],leaves[(i+j+1)%5]);
      quad(l,m,v,u,shade[(i+j)%4]);
      tri(l,m,[x*.59,h*.42,z*.59],'#334b30');
    }

    // Flex the stems outwards first, then down. A longer outer sweep
    // breaks up the water side without mirroring the sheltered bank.
    const sprays=close?(light?11:15):6;
    for(let j=0;j<sprays;j++) {
      const b=gold*j+a,u=cos(b),v=sin(b);
      const y=h+.092-.18*j/sprays;
      const fall=Math.min(y-.207,.12+.23*r+.072*sin(b*4));
      const reach=spread*(1.16+.16*u+.14*cos(b*5));
      const path=(t,w)=>{
        const d=reach*t*(1.83-.83*t);
        return [x+u*d-v*w,y+.093*sin(t*PI)-fall*t*t,z+v*d+u*w];
      };
      if(!close) {
        const l=path(.46,-.094), m=path(.46,.094);
        tri([...path(0,0),0,0],[...l,-1,.46],[...m,1,.46],leaves[(i+j)%5]);
        const tip=path(1,0);
        tip[1]-=.09;
        tri([...l,-1,.46],[...tip,0,1],[...m,1,.46],j%2?leaves[(i+j+2)%5]:shade[(i+j+1)%5]);
        continue;
      }
      // Blade coordinates carry the tapered edge, rib and vein detail
      // into the shared seasonal material and its shadow pass.
      const segments=light?3:4;
      for(let k=0;k<segments;k++) {
        const f=k/segments,g=(k+1)/segments;
        quad(path(f,-.004),path(f,.004),path(g,.004),path(g,-.004),'#757440');
      }
      for(let k=1;k<=segments;k++) {
        const f=k/segments;
        const base=path(f,0);
        for(const side of [-1,1]) {
          const phase=b*5+k*1.5+side;
          const yaw=b+side*(.73+.48*cos(phase))+.21*f;
          const dx=cos(yaw), dz=sin(yaw);
          const length=.089+.034*sin(phase);
          const drop=.048+.097*f+.035*cos(phase);
          const width=.020+.005*sin(phase*3);
          const blade=(t,w)=>[base[0]+dx*length*t-dz*w*width,
            base[1]-drop*t+w*width*sin(phase),base[2]+dz*length*t+dx*w*width,w,t];
          quad(blade(0,-1),blade(0,1),blade(1,1),blade(1,-1),
            leaves[(i+j+2*k+side)%5]);
        }
      }
    }
  }
}
