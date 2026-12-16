// SPDX-License-Identifier: GPL-3.0-or-later
// Court of Honor tub palms. Official Views 22 and 23 show a very short
// stock, many feather-like leaves and a tapered square box with board
// sides. Plate 12 shows the same shape against the Peristyle.
export function drawPalm1893(light,near,{tri,quad,taper,fronds}) {
  const {sin,cos,PI}=Math;
  const turn=PI*(3-Math.sqrt(5));
  const wood=['#987454','#b1906d','#a58365','#af8968','#997657'];
  const dark='#473828', edge='#715039', cap='#bc9369', soil='#443526';
  const levels=light?3:5;
  const width=y=>.092+.125*y;

  // Sloped rails and boards follow the batter of the box. Its top is
  // open, with a raised mitred rim and a recessed surface of soil.
  for(let side=0;side<4;side++) {
    const a=side*PI/2;
    const p=(u,y,r=width(y))=>[u*cos(a)+r*sin(a),y,u*sin(a)-r*cos(a)];
    function panel(l,r,y,h,d,color) {
      const pt=(t,v)=>p(t*width(v),v,width(v)+d);
      quad(pt(l,y),pt(l,h),pt(r,h),pt(r,y),color);
    }
    if(near){
      panel(-1,1,0,.194,0,dark);
      const step=.146/levels;
      for(let k=0;k<levels;k++) {
        const y=.02+k*step;
        panel(-.9,.9,y,y+step-.0016,.0017,wood[(side+k)%5]);
        if(!light) {
          // Subtle grain follows the horizontal boards.
          const grain=(t,h)=>p(t*width(y+h),y+h,width(y+h)+.0028);
          const x=-.6+.14*sin(7*k+side);
          tri(grain(x,.007),grain(x+.82,.008),grain(x+.16,.009),'#896649');
          tri(grain(-x,.018),grain(-x-.74,.016),grain(-x-.17,.016),'#c09c74');
          tri(grain(-x,.022),grain(-x-.49,.023),grain(-x-.11,.0238),'#8c6a4e');
        }
      }
      for(const s of [-1,1]) {
        panel(.812*s,s*1.043,0,.197,.0045,edge);
        if(!light) {
          const bevel=y=>p(.812*s*width(y),y,width(y)+.0045);
          const inner=y=>p(.805*s*width(y),y,width(y)+.0017);
          quad(bevel(0),bevel(.194),inner(.194),inner(0),dark);
          for(const y of [.037,.099,.157]) {
            const x=s*width(y)*.904, r=width(y)+.006;
            quad(p(x-.004,y,r),p(x,y+.004,r),p(x+.004,y,r),p(x,y-.004,r),'#443e36');
          }
        }
      }
      panel(-1,1,.003,.019,.005,edge);
      panel(-1,1,.166,.188,.005,edge);
      panel(-1,1,.188,.194,.005,dark);
    } else {
      // Preserve the dark rail across the lawn without overlapping faces.
      panel(-1,1,0,.166,0,wood[side]);
      panel(-1,1,.166,.194,0,dark);
    }
    const profile=(r,y,t,h,color)=>quad(p(-r,y,r),p(-t,h,t),p(t,h,t),p(r,y,r),color);
    // In plate 22 the rim catches light even on the shaded side.
    profile(near ? .124 : width(.194),.194,.125,near ? .206 : .211,near ? edge : cap);
    if(near){
      profile(width(.194),.194,.124,.194,dark);
      profile(.125,.206,.121,.211,cap);
      profile(.121,.211,.101,.211,'#d2b48d');
      profile(.101,.211,.101,.192,dark);
    }
  }
  const rim=near ? .101 : .125, depth=near ? .192 : .211;
  quad([-rim,depth,-rim],[-rim,depth,rim],[rim,depth,rim],[rim,depth,-rim],soil);
  if(near&&!light) for(let i=0;i<27;i++) {
    const a=turn*i, r=.064+.029*cos(i*2.73)**2;
    const x=r*cos(a),z=r*sin(a);
    tri([x-.006,depth,z],[x,depth+.005,z+.008],[x+.009,depth,z],i%2?'#675138':'#34291f');
  }

  // Old leaf bases overlap just above the soil. New fronds start here,
  // leaving the lower part of the stalk bare, as in the lawn photograph.
  const radial=(a,r,y,s=0)=>[r*cos(a)-s*sin(a),y,r*sin(a)+s*cos(a)];
  taper(0,0,depth,.105,.058,.058,.76,dark,near?9:4);
  if(near)for(let i=0;i<(light?10:26);i++) {
    const a=i*turn, y=.197+.0028*i;
    const root=radial(a,.05,y),tip=radial(a,.073,y+.05);
    const left=radial(a-.38,.061,y+.035),right=radial(a+.38,.061,y+.035);
    tri(left,tip,right,i%2?'#947448':'#815a34');
    tri(root,left,right,i%2?'#62432a':'#4c3d28');
  }

  // A leaf has a curved central rib and paired tapered leaflets. The
  // oldest leaves spread and hang low. The central spears grow upright.
  fronds?.();
  const green=['#567437','#5b7837','#466a38','#68813c','#587936','#587738'];
  const pale=['#7f954c','#94a352','#6f9146','#8fa552','#779746','#7a9945'];
  const deep=['#385725','#445e2e','#35562a','#516930','#45662c','#43672f'];
  const leaves=light?17:21;
  for(let i=0;i<leaves;i++) {
    if(!near&&light&&(i===6||i===11||i===15))continue;
    const youth=i/(leaves-1), a=turn*i+.16*cos(i*3.72);
    const r=.516-.412*youth**1.8+.031*sin(i*4.23);
    const base=.239+.029*youth, start=.022+.019*(1-youth);
    const rise=.325+.673*youth**.858+.057*(1-youth)*cos(i*5.18)-base;
    const bow=(.117+.039*cos(i*5.9))*(1-youth)+.003;
    const twist=.995*sin(i*3.37)-.092;
    const k=i%green.length;
    const U=cos(a),V=sin(a);
    const atAngle=(r,y,s)=>[U*r-V*s,y,V*r+U*s];
    const centre=t=>[start+r*t*(.82+.18*t),base+rise*t+4*bow*t*(1-t)];
    const point=(t,side=0,h=0)=>{
      const [d,y]=centre(t);
      return atAngle(d,y+h,side);
    };
    if(!near) {
      // At a distance each spray becomes a few separated groups. Keep
      // the crown hollow and preserve the exposed bases of the ribs.
      const steps=light?3:7;
      const first=.194-.064*youth;
      tri(point(0,-.011),point(0,.011),point(first),deep[k]);
      for(let j=0;j<steps;j++) {
        const t=first+(.998-first)*j/steps, u=first+(.998-first)*(j+1)/steps;
        const v=Math.min(.999,u+.112-.044*(j/steps));
        const w=((light ? .103 : .076)+.013*sin(j+i))*(.65+.35*sin(PI*(j+.33)/steps));
        for(const s of [-1,1]) {
          const h=w*(s*sin(twist)+.16*youth-.031)*(1-.45*youth);
          const tip=j===steps-1?point(1):point(v,w*s*cos(twist),Math.min(h,.999-centre(v)[1]));
          const root=j===steps-1?point(t+.013,w*.49*s,h*.45):point(u);
          tri(point(t),root,tip,s===1?((i+j)%3?green:pale)[k]:deep[k]);
        }
        if(!light&&j===3)tri(point(t),point(u),point(v-.04,-.016,.027),green[k]);
      }
      continue;
    }

    const segments=light?5:7;
    const widthAt=t=>(light ? .00167 : .00116)+.0062*(1-t)**1.75;
    const at=(t,j)=>point(t,j*widthAt(t),j===0?widthAt(t)*.72:0);
    for(let j=0;j<segments;j++) {
      const t=j/segments,u=(j+1)/segments;
      quad(at(t,-1),at(t,0),at(u,0),at(u,-1),j===0?'#84622e':'#a6ab59');
      quad(at(t,0),at(t,1),at(u,1),at(u,0),j===0?'#68502f':'#71813e');
      if(!light&&j<3)quad(at(t,1),at(t,-1),at(u,-1),at(u,1),'#54472c');
    }

    // The leaflets alternate along the rib. Twist the feather plane,
    // fold each blade over its own ridge and let the tips sag with age.
    const pairs=light?13:22;
    const first=.23-.094*youth;
    for(let j=0;j<pairs;j++)for(const s of [-1,1]) {
      const noise=sin(25.4*i+5.122*j+s*1.46);
      const v=(j+.47+.14*s+.126*noise)/pairs, t=first+(.976-first)*v;
      const blade=(.162-.058*youth)*(.32+.68*sin(PI*v)**.61)*(1+.193*noise)*(1-v)**.24;
      // Anchor each leaflet on the linear segment actually drawn.
      const lo=Math.floor(t*segments), f=t*segments-lo;
      const [d0,y0]=centre(lo/segments), [d1,y1]=centre((lo+1)/segments);
      const d=d0+(d1-d0)*f;
      const y=y0+(y1-y0)*f+.72*((1-f)*widthAt(lo/segments)+f*widthAt((lo+1)/segments));
      const climb=rise+4*bow*(1-2*t), run=r*(.82+.36*t);
      const theta=Math.atan2(climb,run), C=cos(theta),S=sin(theta);
      const tilt=twist+.42*sin(4*t+i)+noise*.176;
      const advance=.384+.722*v+.134*noise, lift=.444+.116*noise;
      const transverse=s*cos(tilt)-lift*sin(tilt);
      const normal=s*sin(tilt)+lift*cos(tilt);
      const fall=.176+.315*(1-youth)+.054*noise;
      const w=(light ? .0107 : .00635)*(.78+.22*sin(PI*v))*(1+.168*noise);
      const shape=(b,u=0,f=0)=>{
        const along=b*advance*blade+u, up=b*normal*blade+f;
        const xyz=atAngle(d+C*along-S*up,y+S*along+C*up-fall*blade*b*b,b*transverse*blade);
        // The shared blade shader follows each leaflet from its attached
        // base to its free end. Heat curls the tips without lifting the bases.
        return [...xyz,.76*u/w,b];
      };
      const root=shape(0), left=shape(.35,-w),right=shape(.35,w),tip=shape(1);
      const shade=(j+2*i+(s>0?1:0))%green.length;
      if(light) {
        tri(root,left,right,deep[shade]);
        tri(right,left,tip,green[shade]);
      } else {
        const ridge=shape(.42,0,.0026);
        // quad splits on its first and third corners. Cross each half
        // from margin to ridge so the two faces meet on the raised fold.
        quad(left,tip,ridge,root,green[shade]);
        quad(right,root,ridge,tip,(s*noise>.19?pale:deep)[shade]);
      }
    }
  }
}
