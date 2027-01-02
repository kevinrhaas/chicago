/** Wooded Island shoreline. Low rushes under the leaning willow thickets
 * of Official Views plate 57 and Olmsted's account, pp. 678–679. */
const {sin,cos,PI}=Math;
const turn=2*PI;
const gold=PI*(3-Math.sqrt(5));
const reeds=['#809144','#617836','#94a54d','#638337','#b1ac5b'];
const leaves=['#7c9a59','#9caf75','#719359','#75906d','#a9ba84'];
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
    // The central blades are stiffer. Older blades on the outer
    // edge turn over, with the crease at a different height on each.
    const folded=group>3 && i%3===1;
    const lift=.85+.17*sin(i*7.4)-radius*.69-(folded?.21:0);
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
      const joint=(folded?.74:.49)+.091*sin(i*1.7);
      const l=point(joint,-1),r=point(joint,1);
      if(folded) {
        l[1]+=.18;
        r[1]+=.18;
      }
      quad(point(0,-.58),point(0,.58),r,l,shade[(i+group)%5]);
      tri(l,r,tip,folded?'#ac9e57':reeds[i%5]);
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

// Beyond walking range the lagoon plates show soft, fine-grained mounds
// that reach down to the rushes. Wrap each stem in many short leaves over
// a dark spindle, in the same place and height as its close model.
function thicket(x,z,h,i,light,tri) {
  const sides=light?3:4, r=.245+.05*cos(i*5), foot=.05+.04*sin(i*3);
  const ring=j=>{
    const b=i+turn*j/sides;
    return [x*.9+.6*r*cos(b),h*(.5+.05*sin(3*b)),z*.9+.6*r*sin(b)];
  };
  for(let j=0;j<sides;j++) {
    const u=ring(j),v=ring(j+1);
    tri(v,u,[x,h-.1,z],j%2?'#3b5430':'#334b30');
    tri(u,v,[x*.8+.5*r*cos(i),foot-.07,z*.8+.5*r*sin(i)],'#2b402a');
  }
  const count=light?12:60;
  for(let j=0;j<count;j++) {
    const t=(j+.5)/count, a=j*gold+i*1.7, k=sin(j*12.9+i*78.2);
    const c=cos(a), s=sin(a), y=foot+.07+(h-.03-foot)*t;
    // Full to the ground, closing to a leafy tip.
    const d=r*(1+.2*k)*Math.sqrt(Math.max(.02,1-((t-.36)/.68)**2));
    const pull=.84+.16*Math.min(1,t/.5);
    const at=(out,side,up)=>[x*pull+(d+out)*c-side*s,y+up,z*pull+(d+out)*s+side*c];
    const length=(light?.22:.118)*(1+.24*k), width=(light?.066:.027)*(1-.2*k);
    const sweep=.6*sin(j*7.3+i), up=t>.72&&j%3?.8:-.55;
    const tint=t>.42+.3*k?leaves:shade;
    tri([...at(-.03,-width,0),-1,0],[...at(-.03,width,.02*k),1,0],
      [...at(length*.5,sweep*length,up*length),0,1],tint[(i+j)%5]);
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
    if(close||!light) taper(.08*c,.08*s,-.1,h+.1,.019,.019,.28,'#635738',3,
      x-.08*c,z-.08*s,false);

    if(!close) { thicket(x,z,h,i,light,tri); continue; }

    // Keep a compact shadow core around the stem. Stagger its lower
    // fringe and leave the wood exposed below the outer shoots.
    const spread=.21+.052*cos(i*5);
    const sides=6;
    const shoulder=(j,t)=>{
      const b=a+turn*(j%sides)/sides;
      const d=spread*(.69+.14*cos(4*b+t));
      return [x*(1-.13*t)+d*cos(b),h-.166*t+.038*sin(5*b+2*t),z*(1-.13*t)+d*sin(b)];
    };
    for(let j=0;j<sides;j++) {
      const u=shoulder(j,0),v=shoulder(j+1,0);
      tri(u,v,[x,h+.054,z],shade[(i+j+1)%5]);
      const l=shoulder(j,1),m=shoulder(j+1,1);
      quad(l,m,v,u,shade[(i+j)%4]);
      tri(l,m,[x*.59,h*.42,z*.59],'#334b30');
    }

    // Plate 57 shows light upright tips above darker hanging skirts.
    const sprays=light?11:15;
    for(let j=0;j<sprays;j++) {
      const b=gold*j+a,u=cos(b),v=sin(b);
      const upright=(3*i+j)%7===0;
      const y=h+(upright?0:.045)-.146*((j*7)%15)/14;
      const fall=upright?-.053:Math.min(y-.208,.13+.24*r+.069*sin(b*4));
      const reach=spread*(1.16+.16*u+.14*cos(b*5))*(upright?.7:1);
      const path=(t,w)=>{
        const d=reach*t*(1.83-.83*t);
        return [x+u*d-v*w,y+.093*sin(t*PI)-fall*t*t,z+v*d+u*w];
      };
      // Alternate the leaves along the actual wood segments so the
      // petioles stay attached even at sharp bends. Spacing is wider
      // on the two-segment twigs, with an extra leaf on every other one.
      const segments=light?2:3;
      for(let k=0;k<segments;k++) {
        const f=k/segments,g=(k+1)/segments;
        quad(path(f,-.004),path(f,.004),path(g,.004),path(g,-.004),'#757440');
        const p=path(f,0),q=path(g,0);
        const count=light&&j%2===0?4:3;
        for(let l=1;l<=count;l++) {
          const index=k*count+l, side=index%2?-1:1;
          const t=index/(segments*count);
          const phase=b*5+index*1.47;
          const yaw=b+side*(.91+.36*cos(phase))+.21*t;
          const dx=cos(yaw), dz=sin(yaw);
          const length=.101+.032*sin(phase);
          const drop=.046+.091*t+.028*cos(phase)-(upright?.13:0);
          const width=.018+.004*sin(phase*3);
          const base=p.map((val,axis)=>val+(q[axis]-val)*l/count);
          const blade=(v,w)=>[base[0]+dx*length*v-dz*w*width,
            base[1]-drop*v+w*width*sin(phase),base[2]+dz*length*v+dx*w*width,w,v];
          const tone=t<.38&&!upright?shade:leaves;
          quad(blade(0,-1),blade(0,1),blade(1,1),blade(1,-1),tone[(i+j+index)%5]);
        }
      }
    }
  }
}
