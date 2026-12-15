/** Wooded Island shoreline. Low rushes under the leaning willow thickets
 * of Official Views plate 57 and Olmsted's account, pp. 678–679. */
const {sin,cos,PI}=Math;
const turn=2*PI;
const gold=PI*(3-Math.sqrt(5));
const greens=['#667d38','#586b36','#7b8c45','#486134','#96a255'];

// Blade bases are buried in the bank. Bend the outer blades further
// towards the water and keep a scattering of upright cattail spikes.
export function rushes(light,close,{tri,quad,taper}) {
  const count=close?(light?51:76):(light?18:26);
  for(let i=0;i<count;i++) {
    const a=i*gold, c=cos(a), s=sin(a);
    const radius=.45*Math.sqrt((i*13.61%count)/count);
    const lift=.87+.154*sin(i*7.4)-radius*.68;
    const out=.08+radius*.99;
    const point=(t,w)=>{
      const r=radius+out*t*t;
      return [r*c-s*w+.08*t*t, t*lift-.16*(1-t), r*s+c*w];
    };
    const width=close?.023:.057;
    const color=greens[i%greens.length];
    const tip=point(1,0);
    if (close) {
      const l=point(.56,-width),r=point(.56,width);
      quad(point(0,-width*.6),point(0,width*.6),r,l,color);
      tri(l,r,tip,greens[(i+2)%greens.length]);
    } else tri(point(0,-width),point(0,width),tip,color);
  }
  if (!close) return;
  for(let i=0;i<(light?2:4);i++) {
    const x=.14*cos(i*gold), z=.14*sin(i*gold), h=.76+.09*sin(4*i);
    taper(x,z,-.1,h+.1,.007,.007,.72,'#647441',3);
    taper(x,z,h,.13,.016,.016,.77,'#694632',5);
    taper(x,z,h+.13,.049,.004,.004,0,'#a18457',3);
  }
}

// Positive local X points down the bank. Keep the silhouette in both
// tiers, adding hanging sprays with slim lanceolate leaves up close.
export function willows(light,close,{tri,quad,taper}) {
  const n=light?7:10;
  for(let i=0;i<n;i++) {
    const a=i*gold, c=cos(a), s=sin(a), r=.14+i*.051;
    const h=.89-.69*r+.086*sin(i*4.7);
    const x=.13+r*c,z=r*s;
    taper(.08*c,.08*s,-.09,h+.09,.019,.019,.28,'#635738',3,
      x-.08*c,z-.08*s,false);

    // The darker interior connects each twig to the stool. Stagger
    // crown shoulders in angle and height so the masses overlap.
    const spread=.21+.052*cos(i*5);
    const sides=close?7:4;
    const shoulder=(j,t)=>{
      const b=a+turn*j/sides;
      const d=spread*(.86+.23*cos(3*b+t));
      return [x*(1-.23*t)+d*cos(b),h-.34*t+.067*sin(7*b),z*(1-.23*t)+d*sin(b)];
    };
    for(let j=0;j<sides;j++) {
      const u=shoulder(j,0),v=shoulder(j+1,0),l=shoulder(j,1),m=shoulder(j+1,1);
      tri(u,v,[x,h+.092,z],greens[(i+j+1)%5]);
      quad(l,m,v,u,j%2?'#3b542e':'#466036');
      tri(l,m,[x*.5,h*.14,z*.5],'#31492e');
    }

    // Arch branchlets out over the lower foliage. Alternate leaf
    // pairs, with the tips hanging lower towards the outside.
    const sprays=close?(light?11:15):4;
    for(let j=0;j<sprays;j++) {
      const b=gold*j+a,u=cos(b),v=sin(b);
      const y=h+.088-.23*j/sprays;
      const fall=.17+.24*r+.08*sin(b*4);
      const path=(t,w)=>[x+u*spread*1.37*t-v*w,
        y+.126*sin(t*PI)-fall*t*t,z+v*spread*1.37*t+u*w];
      if(!close) {
        tri(path(0,0),path(.53,-.11),path(.53,.11),greens[(j+i)%5]);
        tri(path(.53,-.11),path(1,0),path(.53,.11),greens[(j+i+1)%5]);
        continue;
      }
      const leafCount=light?5:7;
      for(let k=0;k<leafCount;k++) {
        const f=k/leafCount,g=(k+1)/leafCount;
        const base=path(f,0);
        quad(path(f,-.005),path(f,.005),path(g,.004),path(g,-.004),'#696735');
        const side=k%2?.102:-.102;
        const leaf=(t,w)=>[base[0]+u*.095*t-v*(side*t+w),base[1]+.045*sin(t*PI)-.156*t,
          base[2]+v*.095*t+u*(side*t+w)];
        const blade=greens[(i+j+k)%greens.length], tip=leaf(1,0);
        const left=leaf(.47,-.033), right=leaf(.47,.033);
        tri(base,left,right,blade);
        tri(left,tip,right,blade);
      }
    }
  }
}
