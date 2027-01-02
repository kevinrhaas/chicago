/** July planting. Official Views, Court of Honor and Administration Building,
 * for the silhouettes. Flinn pp. 81–82 for the season's flowering plants.
 * The cultivars, stone profiles and colors are interpretive. */
import * as THREE from 'three';
import { potSoil, fairShoot, petalOffset, smoothFlowerFolds } from './fair-plant-season.js';

const { cos, sin, PI }=Math;
const turn=PI*2;
const add=(p,q)=>[p[0]+q[0],p[1]+q[1],p[2]+q[2]];
const at=(p,a,r,h,s=0)=>[p[0]+r*cos(a)-s*sin(a),p[1]+h,p[2]+r*sin(a)+s*cos(a)];
const origin=[0,0,0];
const greens=[0x376136,0x527b30,0x395e26,0x6b8434,0x587f47,0x2c5331];
export const planted=new Set(['urn','planter','flowerbed','hedge','shrub']);

// Generate one instanced prototype per tier. Petals in the bedding display
// are tinted independently, leaving the foliage between them green.
export function fairFlowers(kind,tint,light,close) {
  const body={p:[],c:[],tags:[],uv:[]}, petals={p:[],c:[],tags:[],uv:[]}, palette=new Map();
  const bodyFolds=new Map(), petalFolds=new Map();
  let corolla=null, target=body, stoneVertices=0, part=1;
  // A single season tag covers a whole head, down to its pollen.
  // Keep a third of the clumps flowering in the autumn viewing mode.
  const season=i=>i%3?3:2;
  let seed=kind==='urn'?139:kind==='planter'?37:287;
  function rand() {
    seed=Math.imul(1664525,seed)+1013904223>>>0;
    return seed/4294967296;
  }
  const pick=a=>a[Math.floor(rand()*a.length)];
  function ink(hex) {
    if (!palette.has(hex)) palette.set(hex,new THREE.Color(hex).toArray());
    return palette.get(hex);
  }
  function point(v,rgb,k) {
    const {p,c}=target;
    if(v.soil || (close && !light && part && (v.radial || v.length===5 || part>1))) {
      const folds=target===body?bodyFolds:petalFolds;
      if(!folds.has(v)) folds.set(v,[]);
      folds.get(v).push(p.length/3);
    }
    p.push(v[0],v[1],v[2]);
    c.push(rgb[0]*k,rgb[1]*k,rgb[2]*k);
    target.tags.push(part);
    target.uv.push(v[3]??0,v[4]??-1);
    petalOffset(target.uv,v,corolla,0,W,H,D);
  }
  function tri(a,b,d,col,i=1,j=i,k=i) {
    const rgb=ink(col);
    point(a,rgb,i); point(b,rgb,j); point(d,rgb,k);
  }
  function quad(a,b,d,e,col,i=1,j=i,k=i,l=j) {
    tri(a,b,d,col,i,j,k);
    tri(a,d,e,col,i,k,l);
  }
  function shoot(path,radii,col=0x68833a) {
    const light=i=>.71+.51*i/(path.length-1);
    fairShoot(path,radii,(a,b,d,e,i)=>quad(a,b,d,e,col,light(i-1),light(i-1),light(i),light(i)));
  }
  function stem(a,b,r,col=0x68833a) {
    const t=Math.atan2(b[2]-a[2],b[0]-a[0]);
    if (light||r<.004||!close) {
      quad(at(a,t,0,0,-r),at(a,t,0,0,r),at(b,t,0,0,r*.72),at(b,t,0,0,-r*.72),col,.65,.69,1.05,.93);
      return;
    }
    if (!bed && !hedge) return shoot([a,b],[r,r*.68],col);
    const rib=(q,taper,i)=>at(q,t,r*taper*cos(turn*i/3),0,r*taper*sin(turn*i/3));
    for (let i=0;i<3;i++) {
      quad(rib(a,1,i),rib(b,.68,i),rib(b,.68,i+1),rib(a,1,i+1),col,.55,.93,.93,.55);
    }
  }
  // A turned shell with a reeded neck and spoon-shaped flutes below
  // the bead. Dark fillets and the hollow inside the rim catch little sun.
  function stone() {
    const count=close?(light?24:45):10, ivory=0xf0e3cd;
    const section=close?[
      [0,.226,.51],[.016,.229,.68],[.042,.229,.92],[.054,.22,1.02],[.06,.203,.77],
      [.067,.203,.65],[.076,.198,1],[.08,.181,.9],[.097,.169,.8],[.12,.136,.75],
      [.14,.124,.69],[.148,.124,.44],[.151,.129,.61],[.163,.13,1],[.173,.115,.72],
      [.184,.104,.77,.005],[.245,.095,.75,.008],[.295,.11,.58,.007],[.31,.119,.5],
      [.317,.138,.73],[.328,.141,.69],[.333,.137,.44],[.339,.135,.43],
      [.348,.176,.56],[.37,.209,.66,.006],[.408,.262,.81,.014],[.459,.307,.9,.017],
      [.51,.335,.95,.014],[.544,.347,.94,.009],[.554,.349,.74],[.558,.357,.7],
      [.566,.36,1],[.571,.353,.71],[.58,.352,.54],[.585,.364,.61],[.596,.381,.8],
      [.613,.388,.98],[.628,.38,1.05],[.637,.369,1.04],[.637,.338,.94],[.631,.33,.59],
      [.598,.327,.27]
    ]:[
      [0,.222,.63],[.055,.218,1],[.147,.116,.69],[.279,.101,.81],[.355,.178,.56],
      [.462,.308,.82],[.565,.352,.93],[.581,.35,.64],[.594,.385,.83],[.63,.38,1],[.63,.326,.86]
    ];
    const ring=([y,r,l,groove=0])=>Array.from({length:count},(_,i)=>{
      const recessed=groove&&i%3===0;
      return [at(origin,turn*i/count,r-(recessed?groove:0),y),l*(recessed?.66:1)];
    });
    let last=ring(section[0]);
    for (let k=1;k<section.length;k++) {
      const next=ring(section[k]);
      for (let i=0;i<count;i++) {
        const j=(i+1)%count;
        quad(last[i][0],next[i][0],next[j][0],last[j][0],ivory,last[i][1],next[i][1],next[j][1],last[j][1]);
      }
      last=next;
    }
    stoneVertices=body.p.length/3;
    const fallen=p=>[...p.slice(0,4),p[4]-17];
    potSoil(last.map(([p])=>p),.614,close,(a,b,c,k)=>tri(a,b,c,0x60432a,...k),
      light ? null : (a,b,c)=>tri(fallen(a),fallen(b),fallen(c),0xcb4935,.53,.79,.94));
  }

  function tub() {
    // Splayed, boarded sides with raised stiles and iron hoops.
    for(let i=0;i<4;i++) {
      const a=PI*i/2;
      const face=(u,y,z=0)=>at(origin,a,.243+y*.102+z,y,u*(.243+y*.102+z));
      const band=(u,v,y,h,col,z=0)=>{
        quad(face(u,y,z),face(u,h,z),face(v,h,z),face(v,y,z),col,.69,.98,.98,.69);
      };
      band(-1,1,0,.61,0x43271b);
      if (close) {
        // Fit seven bevelled boards between the stiles. The dark back
        // shows through their joints. Leave the planting seed untouched.
        const edge=(u,z,v,w,col,k,l)=>quad(face(u,0,z),face(u,.615,z),face(v,.615,w),face(v,0,w),
          col,.62*k,.96*k,.96*l,.62*l);
        for(let k=0;k<7;k++) {
          const u=.24*k-.84, col=[0x95603d,0xaa7348,0x8b5530][(k+i)%3];
          const z=.006+.001*sin(5*k+i);
          edge(u+.004,0,u+.023,z,col,.56,1.24);
          edge(u+.023,z,u+.217,z,col,1.08,.89);
          edge(u+.217,z,u+.236,0,col,.91,.47);
        }
        for(const d of [-1,1]) {
          edge(.84*d,0,.84*d,.01,0x68381f,.4,.82);
          edge(.84*d,.01,d,.01,0x79482c,1.16,.8);
        }
        // Return both hoop edges into the wood. The rolled top catches
        // a thin line of sky even on the shaded face of the tub.
        for(const y of [.062,.493,.578]) {
          const lip=(h,z,b,w,col)=>quad(face(-1,h,z),face(-1,b,w),face(1,b,w),face(1,h,z),col);
          lip(y,0,y+.004,.014,0x211b16);
          lip(y+.004,.014,y+.032,.014,0x38332c);
          lip(y+.032,.014,y+.037,0,0x887352);
          for(const t of [-.924,.924]) {
            const a=face(t-.025,y+.018,.014), b=face(t+.025,y+.018,.014);
            quad(face(t,y+.027,.016),b,face(t,y+.009,.016),a,0xd29648,1.36,.86,.51,.79);
          }
        }
      } else {
        for(let k=0;k<3;k++) band(2*k/3-.99,2*(k+1)/3-1.009,.008,.609,k%2?0x865433:0x926342,.002);
        for (const d of [-1,1]) band(d*.84,d,0,.61,0x754329,.01);
        for (const y of [.062,.493,.578]) {
          band(-1,1,y,y+.037,0x2c2925,.013);
          band(-1,1,y+.033,y+.038,0x65563d,.014);
        }
      }
      quad(face(-1,.615,.013),face(-1,.615,-.023),face(1,.615,-.023),face(1,.615,.013),0xa9794e);
      tri(face(-1,.614),[0,.585,0],face(1,.614),0x41271d);
    }
  }
  // Spreading blades with a folded midrib. The inner blades stand erect.
  function blades() {
    const n=close?(light?25:39):17;
    for(let i=0;i<n;i++) {
      const f=i/n, a=i*2.39996, r=.025+f*.35, h=.383-f*.118+rand()*.069;
      const bend=.03+.19*f, width=.011+f*.016, twist=rand()-.5;
      const color=pick([0x638035,0x678742,0x415c2a,0x426233,0x456125]);
      // Plate 15. An upright fan stands above the round pot, with
      // broad shoulders and a few outer leaves reaching over the lip.
      // The species and use of this form at the state houses are inferred.
      const upright=kind==='urn';
      const v=(t,s)=>{
        if (!upright) return at([0,.613,0],a+.36*t*twist,r*(.12+.88*t),h*t+bend*t*(1-t)-bend*t*t,
          s*width*(1-t*t));
        const fan=.068+.36*f, curl=.017+.226*f*f;
        const y=t*(h+.094+curl*(1-2*t)), span=width*(.65+1.7*sin(PI*t))*(1-t**4);
        return at([0,.613,0],a+twist*t*.69,fan*(.18+.82*t*t),
          y+s*span*twist*t,s*span);
      };
      if (!close) {
        const w=upright?2.3:1.9;
        tri(v(.15,w),v(.15,-w),v(1,0),color,.4,.49,1.3);
        continue;
      }
      // Redirect one strip on the inner, overlapping blades to soil relief.
      const parts=(light?4:7)-(kind==='urn' && i<(light?12:23) ? 1 : 0);
      for(let j=0;j<parts;j++) {
        const x=j/parts,y=(j+1)/parts;
        for (const s of [-1,1]) {
          const mid=t=>upright?at(v(t,0),a,-.009*(1-t),0):add(v(t,0),[0,-.009*(1-t),0]);
          const k=(.32+.99*x)*(s<0?.76:1);
          if(j===parts-1) tri(mid(x),v(x,s),mid(y),color,k,k*1.11,k*1.22);
          else quad(mid(x),v(x,s),v(y,s),mid(y),color,k,k*1.2,k*1.34,k*1.12);
        }
      }
    }
  }

  // A palmate, shallowly scalloped leaf. The darker band follows its ribs.
  function leaf(p,a,r,lift,col,detail,shade=1) {
    const v=(t,s,h)=>at(p,a,r*t,r*(lift*t+h),s*r);
    const soft=close&&!light;
    // The bedding shares the scalloped margin shader at both detail
    // levels. Spend fewer triangles on its rim to allow a second whorl.
    const n=bed?(light?8:12):detail?24:soft?15:close?10:6;
    const roll=.22*sin(a*11+31*p[1]), age=.5+.5*cos(17*a+41*p[0]-18*p[2]);
    const cant=.13*sin(11*a+23*p[1]);
    const rim=(j,f)=>{
      const t=turn*j/n;
      // Broader distal lobes, asymmetrical shoulders and a basal notch
      // around the stalk. Older trailing blades curl down at the margin.
      const l=close?1.048+.065*sin(3*t+a):j%2?1:.791;
      const x=f*l*(.28+.89*cos(t)), side=f*l*sin(t)*(.92+cant*cos(t));
      const cup=f*(.28-.23*f)+f*f*(.15-.39*age-.18*cos(t));
      const q=v(x,side,cup+side*roll+f*(.086*sin(3*t+cant)+.032*sin(5*t+a)));
      if (bed) q[1]=Math.max(.025,q[1]);
      if (close) q.push(f*cos(t),3+f*sin(t));
      return q;
    };
    const mid=v(0,0,0);
    if (close) mid.push(0,3);
    // Reuse rim points so veins and lobes curve smoothly. The radial
    // coordinates in the material trace the raised ribs onto the blade.
    const border=Array.from({length:n},(_,i)=>rim(i,1));
    const inner=detail&&Array.from({length:n},(_,i)=>rim(i,.58));
    for(let i=0;i<n;i++) {
      const j=(i+1)%n, b=border[i],d=border[j];
      if(detail) {
        const u=inner[i], w=inner[j];
        const light=i=>shade*(.84+.08*cos(turn*i/n*3+a));
        const dark=light(i), next=light(j);
        tri(mid,u,w,col,.95*shade,dark,next);
        quad(u,b,d,w,col,dark,shade*1.11,shade*1.11,next);
      } else tri(mid,b,d,col,.69*shade,1.06*shade,1.06*shade);
    }
  }
  // Petals spread over an inclined receptacle. Some heads face the path,
  // others the sky. Keep an ochre eye and a dark throat even in Light.
  function bloom(center,a,r,tilt,col,detail,double=false) {
    corolla=center;
    const sx=cos(tilt),sy=sin(tilt), t0=rand()*turn;
    function v(t,w,h,side=0) {
      const x=w*cos(t)-side*sin(t), z=w*sin(t)+side*cos(t);
      return at(center,a,r*(x*sx+h*sy),r*(h*sx-x*sy),r*z);
    }
    // Slightly cupped and newly opened florets among mature umbels.
    // A few rolled florets open among the petals on the same umbel.
    const openness = close ? .36+.64*(1-Math.abs(cos(t0*2.5))**8) : 1;
    r *= openness;
    const n=5;
    // The upper pair of a geranium straddles the uphill axis of its
    // receptacle (negative x). Let the pair roll with the individual
    // flower without changing the random sequence of the next shoot.
    const roll = close ? PI-PI/n + .49*sin(t0*3) : t0;
    for (let i=0;i<n;i++) {
      const t=roll+i*turn/n, rise=.226+rand()*.16+(1-openness)*1.27;
      if (!close) {
        tri(center,v(t-.7,.873,.25),v(t+.7,.84,.235),col,.33,1.23,1.09);
        continue;
      }
      // The two upper petals extend past the three lower ones. A cupped
      // surface rolls over near its rim. The outer vertices deliberately
      // extend past the rounded margin cut by the shared depth/colour shader.
      const upper=!double && i<2;
      const span=(upper?1.093:.927)+.047*sin(13*t);
      const width=(double?.554:upper?.469:.391)+.034*cos(8*t);
      const turnBack=(upper?1.12:1.65)+.47*cos(t0+3*t);
      function blade(x,y) {
        const curl=Math.max(0,y-.67);
        const h=rise*y+.101*x*x+.109*x*y*sin(4*t)-turnBack*curl*curl
          +.13*curl*sin(7*x+2*t)+.19*(1-openness)*x*x;
        const pos=v(t,span*y,h,width*x+.078*y*y*cos(5*t));
        // The extra band identifies the upper pair's nectar guides.
        // Keep the two tissue flags outside the local [-2,2] span.
        pos.push(x+(upper?4:0),y-5);
        return pos;
      }
      const base=blade(0,0);
      if (detail) {
        const l=blade(-1.08,.49), m=blade(0,.49), q=blade(1.08,.49);
        tri(base,l,m,col,.43,.93,.84);
        tri(base,m,q,col,.43,.84,.95);
        const b=blade(-1.07,bed?1.08:.83), d=blade(1.07,bed?1.08:.83);
        const tip=blade(0,1.08);
        tri(l,b,m,col,.93,1.13,.84);
        tri(b,tip,m,col,1.13,1.27,.84);
        tri(q,m,d,col,.95,.84,1.14);
        tri(m,tip,d,col,.84,1.27,1.14);
        if(!bed) {
          tri(b,blade(-.84,1.07),tip,col,1.13,1.24,1.27);
          tri(tip,blade(.84,1.07),d,col,1.27,1.23,1.14);
        }
      } else {
        const tip=blade(0,1.12);
        tri(base,blade(-1.91,.61),tip,col,.36,1.07,1.38);
        tri(base,tip,blade(1.91,.61),col,.36,1.38,1.09);
      }
    }
    if (!close) { corolla=null; return; }
    // Flinn lists tea roses for July. Mix open heads with cupped
    // doubles, keeping the second whorl on the same seasonal centre.
    if (double) {
      const count=detail?5:4;
      for (let i=0;i<count;i++) {
        const t=roll+(i+.5)*turn/count;
        const height=.55+.24*(1-openness)+.069*sin(5*t+t0+i);
        const inner=(x,y)=>{
          const p=v(t,.43*y-.08*x*x,height*y+.053*x*x,.31*x+.17*y*y);
          p.push(x,y-5);
          return p;
        };
        const base=inner(0,0), tip=inner(0,1.11);
        tri(base,inner(-1.75,.63),tip,col,.36,.77,1.28);
        tri(base,tip,inner(1.75,.63),col,.36,1.28,.96);
      }
    }
    // Keep the pollen yellow in the beds, independent of petal tint.
    if (bed) target=body;
    const count=detail?5:3;
    for(let i=0;i<count;i++) {
      const t=t0+i*turn/count;
      if (detail&&!bed) {
        // A fine, splayed filament carries a two-lobed amber anther.
        // Two triangles per anther replace the old solid yellow centre.
        const h=.33+.065*sin(i*5+t0), w=.159+.026*sin(2*t);
        tri(v(t,.022,.004,-.022),v(t,.022,.004,.022),v(t,w,h),0xffdeb3,.75,.93,1.43);
        const end=(x,y)=>{
          const pos=v(t,w+.034*y,h+.044*y,.068*x);
          pos.push(x,y-9);
          return pos;
        };
        quad(end(-1,-1),end(1,-1),end(1,1),end(-1,1),0xffb123,.84,.95,1.53,1.46);
      } else {
        tri(v(0,0,.213),v(t,.173,.064),v(t+turn/count,.173,.064),0xffbf37,1.53,.83,.41);
      }
    }
    if(detail) tri(v(0,.031,.014),v(PI,.031,.014),v(t0,.035,.431),0xfff5b8,.82,.71,1.47);
    corolla=null;
  }
  function bouquet() {
    const radius=kind==='urn'?.345:.29;
    const colors=tint?[tint,0xfff6e5,0xffd3bb,0xe79c94]:[0xc32031,0xe3312e,0xe74a37,0xb41230];
    const count=close?(light?24:28):13;
    for(let i=0;i<count;i++) {
      const a=i*2.39996, d=i%3, length=radius*(.68+.17*d)+rand()*.039;
      const base=at(origin,a,.116,.591);
      const end=at(origin,a,length,.718+rand()*.107-.029*d);
      const green=pick(greens), flower=i%8===0?0xffedc6:pick(colors);
      if (!close) {
        const high=add(end,[0,.072,0]);
        stem(base,high,.009);
        leaf(end,a,.141,-.43,green,false);
        part=season(i);
        bloom(high,a,.071,.89,flower,false);
        part=1;
        continue;
      }
      // Let the weight of the umbel pull a bowed branch away from
      // its root. Preserve the original sequence of flowering nodes.
      if (light) stem(base,end,.008);
      else {
        const bend=at(origin,a,.058+.5*length,.5*(.591+end[1])+.036,.024*cos(i*7));
        shoot([base,bend,end],[.008,.0055,.0037]);
      }
      for (let j=0;j<(light?3:5);j++) {
        const t=a+j*2.41;
        const u=at(end,t,.048+rand()*.039,-.036+rand()*.044);
        leaf(u,t,.055+rand()*.044,rand()-.89,j%2?green:pick(greens),!light&&j===0);
        stem(end,u,.003);
      }
      if (i%4===1) continue;
      const head=at(end,a,.028+rand()*.047,.049+rand()*.067);
      part=season(i);
      stem(end,head,.004,0x77832f);
      const florets=light?6:8;
      for(let j=0;j<florets;j++) {
        const f=j/florets,t=a+j*2.4;
        const v=at(head,t,Math.sqrt(f)*.058,.051*(1-f));
        stem(head,v,.0018,0x6e6d39);
        bloom(v,t,.027+rand()*.011,f*1.38,j%4===1&&i%8?pick(colors):flower,!light);
      }
      part=1;
    }
    // Arching sprays of ivy geranium over the edge, longer on alternate sides.
    const sprays=close?12:8;
    for(let i=0;i<sprays;i++) {
      const a=i*turn/sprays+rand()*.22;
      let tip=at(origin,a,radius*.71,.613);
      const edge=kind==='urn'?.39:.316/Math.max(Math.abs(cos(a)),Math.abs(sin(a)));
      const drop=.112+rand()*.199;
      const n=close?(light?5:8):3;
      const runner=[tip], radii=[.0044];
      for(let j=1;j<=n;j++) {
        const t=j/n;
        const next=at(origin,a,edge+.043-.102*(1-t)**3,.62+.138*sin(PI*t)-t**2*drop,.044*sin(4*t));
        if (close&&!light) {
          runner.push(next); radii.push(.0044-.0022*t);
        } else stem(tip,next,.004);
        const tilt=a+(j%2?1.19:-1.19)+.41*sin(i+j);
        leaf(next,tilt,(.095-.034*t)*(close?1:1.29),-.51-t*.5,pick(greens),close&&!light&&j===n-1,.91);
        tip=next;
      }
      if (runner.length>1) shoot(runner,radii);
      if (i%3===2) {
        part=season((i-2)/3);
        bloom(tip,a,.047,1.39,pick(colors),close);
        if(close) {
          const floret=at(tip,a,.008,.043,-.055);
          stem(tip,floret,.0018);
          bloom(floret,a-.24,.033,1.28,pick(colors),true);
        }
        part=1;
      }
    }
  }
  // The regular planting plan has irregular edges at leaf scale. Build the
  // beds in metres before normalizing so the flowers are roughly circular.
  const bed=kind==='flowerbed', hedge=kind==='hedge';
  const W=bed?6:hedge?5.5:1, D=bed?2.52:hedge?1.25:1, H=bed?.58:hedge?.96:1;
  // A dark, planted core under the outermost leaves. Irregular heights
  // between shoots break up the outline at the foot and the crown.
  function core(x,z,rx,rz,h,a,col) {
    // Gather the lower branches onto small rooted stools. Let the
    // foliage overhang the shaded foot instead of cutting straight down.
    const sides=bed?(close?6:7):5;
    const ring=(q,y)=>Array.from({length:sides},(_,i)=>{
      const t=i*turn/sides+a, k=q*(.86+.18*rand());
      return [x+k*rx*cos(t),h*(y+.114*rand()*y),z+k*rz*sin(t)];
    });
    const low=bed?null:ring(.245,0), mid=ring(bed?1:.89,.38), top=ring(bed?.83:.74,.743);
    for(let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      // Bed foliage tapers to a buried root and dies back with the shoots.
      // Trade the lower ring of each clump for the continuous soil below.
      if (bed) tri([x,0,z],mid[i],mid[j],col,.144,.43,.34);
      else quad(low[i],mid[i],mid[j],low[j],col,.144,.43,.34,.144);
      quad(mid[i],top[i],top[j],mid[j],col,.43,.67,.76,.34);
      tri(top[i],top[j],[x,h,z],col,.67,.76,.81);
    }
  }

  // Dark foliage under an irregular fringe, as in Official Views 34 and
  // 57. Interpret the leaf shape without assigning a particular species.
  // T-4775. Let the lagoon shrubs spread in unequal fans from the
  // stool. The same shoulder and low trailing arms shape both the
  // rooted mass and the sprays, including the distant leaders.
  function bank(a) {
    return .54*cos(3*a+.32)+.29*sin(5*a)+.17*cos(a);
  }
  // Whole twigs cut from cards over the mound of a shrub, full to the ground and ragged at the tip.
  function twigs(count,length,spread,sunlit,shaded) {
    for(let i=0;i<count;i++) {
      const a=i*2.39996, t=(i+.5)/count, k=sin(i*12.9898), c=cos(a), s=sin(a);
      const r=(.5+.09*bank(a))*spread*Math.sqrt(Math.max(.04,1-((t-.28)/.76)**2));
      const lift=t>.72?.9:t>.35?.4+.3*k:-.15+.2*k, g=Math.hypot(1,lift), m=.5*sin(a*3);
      const e=[c/g,lift/g,s/g], b=[-s*cos(m)-c*sin(m)*e[1],sin(m)/g,c*cos(m)-s*sin(m)*e[1]];
      const len=length*(1+.18*k), o=[.05*t+.6*r*c,Math.max(.03,.05+.85*t),.6*r*s];
      const p=(w,v)=>{ const q=o.map((z,n)=>z+e[n]*len*v+b[n]*len*.6*w); q[1]=Math.max(.012,q[1]); return [...q,w,20+v]; };
      const color=(t>.4+.3*k?sunlit:shaded)[i%3], shade=.66+.5*t;
      tri(p(-1,0),p(1,0),p(1,1),color,.66*shade,.66*shade,1.1*shade);
      tri(p(-1,0),p(1,1),p(-1,1),color,.66*shade,1.1*shade,1.1*shade);
    }
  }
  function bushes() {
    const n=hedge?9:6, knots=[];
    for(let i=0;i<n;i++) {
      const a=i*2.4;
      const x=hedge?(i-4)*.56:.199*cos(a), z=hedge?.033*sin(a):.182*sin(a);
      const h=hedge?.865+.025*cos(7*i):.555+.126*rand()+.116*bank(a);
      // The thicket's own leaves, not its dark heart, make the outline.
      core(x,z,hedge?.50:.37,hedge?.495:.366,hedge?h:h*.9,a,pick(greens));
      knots.push([x,h,z]);
    }
    if (!hedge) {
      core(.09,0,.43,.373,.8,0,0x3d6128);
      knots.push([.09,.881,0]);
    }
    // Near at hand in Full, real shoots stand out of a body of card-cut twigs.
    const shoots=close?(hedge?(light?358:558):(light?181:78)):14;
    const shaded=[0x274932,0x36542a,0x3b5e37];
    const sunlit=[0x577b38,0x6c883d,0x819445,0x597d45];
    // Across the lagoon the same bush is a fine-grained mound (plate 57).
    // Cover the clumps with short leaves instead of a few large ones.
    if (!close&&!hedge) {
      // Full detail cuts whole twigs from cards (see fair-plant-season.js).
      if (!light) {
        twigs(46,.34,1,sunlit,shaded);
        return;
      }
      const count=100;
      for(let i=0;i<count;i++) {
        seed=Math.imul(i+1,0x9e3779b1)>>>0;
        const a=i*2.39996, t=(i+.5)/count, k=rand()*2-1;
        const r=(.515+.09*bank(a)+.055*k)*Math.sqrt(Math.max(.02,1-((t-.3)/.72)**2));
        const y=.09+(.9+.04*bank(a))*t, c=cos(a), s=sin(a);
        const p=(out,side,up)=>[.05*t+(r+out)*c-side*s,Math.max(.018,y+up),(r+out)*s+side*c];
        const len=.22*(1+.25*k), width=len*.29;
        const lean=(rand()-.5)*1.3, up=rand()<.3+.4*t?.7:-.55;
        const color=pick(rand()<.15+.72*t?sunlit:shaded), shade=.66+.5*t;
        tri([...p(-.02,-width,0),-1,0],[...p(-.02,width,.02*k),1,0],
          [...p(len*.55,lean*len,up*len),0,1],color,.62*shade,.7*shade,1.16*shade);
      }
      return;
    }
    if (close&&!hedge&&!light) twigs(150,.285,1.4,sunlit,shaded);
    for (let i=0;i<shoots;i++) {
      // Preserve the same leading stems across distance and detail
      // changes. Distribute later stems around and between them.
      seed=Math.imul(i+1,0x9e3779b1)>>>0;
      // Break up diagonal rows in the hedge without changing the
      // leading shoots used by the distant prototype.
      const spray=close && i>=14;
      // Two incommensurate strides distribute height and azimuth.
      const a=spray?turn*i*.754877666:i*2.4;
      const t=(.971+i*(spray?.569840291:Math.SQRT2))%1;
      const arm=hedge?0:bank(a);
      const r=(.478+.104*arm+.026*cos(9*a))*(1-.94*t**4);
      const end=hedge&&i%8===0;
      const z=hedge?(end||t>.703?(rand()-.5)*.884:(i%2?.458:-.458)):r*sin(a);
      const x=hedge?(end?(i%16?-2.527:2.527):((spray?a/turn%1:rand())-.5)*5.05):r*cos(a)+.091*t*t;
      const y=hedge?Math.min(.82+.052*rand(),.127+t*1.039):.138+t*.738
        +(.052+.129*t)*arm*(1-t**7)+.028*sin(9*a);
      const out=end?(i%16?PI:0):hedge?(i%2?1.54:-1.54):a;
      const twig=at([x,y,z],out,.026+.042*rand(),.029*rand());
      // Grow each shoot from inside the closest rooted clump. Keep this
      // connection at distance too, even along the clipped hedge ends.
      const knot=knots.reduce((p,q)=>
        (x-p[0])**2+(z-p[2])**2 < (x-q[0])**2+(z-q[2])**2?p:q);
      const root=[knot[0],Math.min(y*.67,knot[1]*.6),knot[2]];
      // The lagoon plates show dark uneven banks with small shoots
      // projecting above and hanging below the denser inner branches.
      // Bow the outer sprays through a fork. Keep the first fourteen
      // leaders across both distance levels and the clipped hedge ends.
      const rise=.03*(t-.5)+.048*cos(4*a)+.043*arm;
      const tip=spray?at(twig,out,-.019+.028*sin(9*a),rise,.066*sin(7*a)):twig;
      if (spray) tip[1]=Math.max(.064,tip[1]);
      const fork=spray?at(twig,out,-.063,.018,.081*cos(3*a)):root;
      stem(root,spray?fork:tip,.0038,0x574735);
      if (spray) stem(fork,tip,.0029,0x647134);
      const leaves=close && !light?5:4;
      for(let j=0;j<leaves;j++) {
        const side=j===0?0:(j%2?1:-1)*(.72+.19*j);
        const b=spray?out+side+.46*sin(13*a+j):out+j*2.39+.55*sin(13*a+j);
        const v=tip.map((k,d)=>k+(fork[d]-k)*j*(spray?.216:.062));
        const color=pick(rand()<.18+.69*t+.19*arm?sunlit:shaded);
        const len=(.107+rand()*.059)*(close?(spray&&light?1.08:1):1.36);
        const lift=spray?(rand()-.5)*.112+.11*(t-.36)-.009*j:(rand()-.61)*.122+.07*t-.016*(1-t);
        const width=len*((spray?.37:.305)+.085*rand()), twist=(spray?.89:.51)*sin(b*11+i);
        const shade=(spray?.52+t*.5+.10*cos(3*a)-.031*j:.56+t*.48)
          *(1+.18*arm);
        // The garden shader serrates the margins and shades the veins
        // from these blade coordinates in the existing foliage batch.
        // Trade the last folded pair of faces for the curved stem.
        const folded=close && j%2===0 && (!spray||j<leaves-2);
        const p=(u,s)=>{
          const pos=at(v,b,len*u,lift*u+s*width*twist+(folded?Math.abs(s)*.012:0),s*width);
          if(spray) pos[1]=Math.min(1.04*H,Math.max(.018,pos[1]));
          return [...pos,s,u];
        };
        if(folded) {
          const base=p(0,0), tip=p(1,0);
          for (const s of [-1,1]) {
            quad(base,p(0,s),p(1,s),tip,color,.49*shade,.65*shade,
              (1.14+s*.09)*shade,1.2*shade);
          }
        } else {
          quad(p(0,-1),p(0,1),p(1,1),p(1,-1),color,.51*shade,.63*shade,1.19*shade,shade);
        }
      }
    }
  }

  function bedding() {
    // One low earthen crown on both tiers. Return its edges into the turf
    // and vary the surface without consuming the flower placement stream.
    // Even the tallest bed (.71 m, set 12 mm down) must stay below the
    // furnishing's contact shade at 101 mm or it cuts patches out of it.
    part=0;
    const xs=[-.5,-.47,-.35,-.23,-.11,0,.11,.23,.35,.47,.5];
    const rows=[-.5,-.42,0,.42,.5].map((z,j)=>xs.map((x,i)=>{
      const edge=Math.abs(x)===.5 || Math.abs(z)===.5;
      if(edge) return [W*x,0,D*z];
      const y=.051+.018*cos(i*4+j*7)+.018*(1-2*Math.abs(z));
      return [W*x+.057*sin(13*j+5*i),y,D*z+.034*cos(i*8+j*3)];
    }));
    const shade=p=>.34+10*p[1]+.09*sin(9*p[0]+16*p[2]);
    for(let j=1;j<rows.length;j++) for(let i=1;i<xs.length;i++) {
      const a=rows[j-1][i-1], b=rows[j][i-1], c=rows[j][i], d=rows[j-1][i];
      // At all four corners split from the outer corner to the high point.
      if (!a[1] && !c[1]) quad(b,c,d,a,0x66442d,shade(b),shade(c),shade(d),shade(a));
      else quad(a,b,c,d,0x66442d,shade(a),shade(b),shade(c),shade(d));
    }
    part=1;
    const n=close?9:6, m=close?3:2;
    for(let i=0;i<n;i++) for(let j=0;j<m;j++) {
      const x=(i-(n-1)*.5)*5.68/n, z=(j-(m-1)*.5)*2.2/m;
      core(x,z,4.7/n,1.555/m,.234+rand()*.071,i+j,pick(greens));
    }
    // Use the same first forty shoots from the walk to the far bank.
    // A low-discrepancy sequence lets each tier fill the gaps between
    // earlier plants. Bend the canopy into low drifts as in Official
    // Views 55, retaining the rectangular beds and their assigned tints.
    const heads=close?(light?65:119):40;
    for(let i=0;i<heads;i++) {
      seed=Math.imul(i+1,0x9e3779b1)>>>0;
      const x=((.5+i*.754877666)%1-.5)*W*.934;
      const z=((.5+i*.569840291)%1-.5)*D*.92;
      const drift=sin(3*x+z)*cos(5*z-x);
      const a=rand()*turn, h=.414+rand()*.113+.064*drift;
      const base=[x,0,z], tip=at(base,a,.061+rand()*.056,h);
      const double=drift+rand()>.66;
      const radius=.069+rand()*.039, tilt=.27+rand()*.79;
      const flower=season(i);
      // Keep the lower shoot supporting its leaves after bloom ends.
      const joint=f=>base.map((v,j)=>v+f*(tip[j]-v));
      const leaves=light?2:3, fork=close?joint(.51+(leaves-1)*.134):base;
      if (close) stem(base,fork,.008);
      part=flower;
      stem(fork,tip,close?.0055:.008);
      target=petals;
      bloom(tip,a,close?radius:radius*1.47,tilt,0xffffff,close&&!light,double);
      target=body;
      part=1;
      if (close) {
        for(let k=0;k<leaves;k++) {
          // Centre each folded leaf on the shoot, darkest at its foot.
          const t=a+2.39*k, f=.51+k*.134, r=.124+rand()*.057;
          const lift=.45-rand()*.62;
          leaf(joint(f),t,r,lift,pick(greens),false,.68+k*.18);
        }
      }
    }
    if (close) {
      const n=light?35:57;
      for (const edge of [-1,1]) for (let i=0;i<n;i++) {
        const t=(i+rand())/n;
        const p=t<.7?[(t/.7-.5)*W,.163+rand()*.103,edge*1.092]:[edge*2.806,.165+rand()*.082,(t-.85)*D*3.13];
        const a=(t<.7?PI/2:0)+(edge===1?0:PI)+rand()-.5;
        const size=.125+rand()*.074, lift=-.3-rand()*.419, tone=pick(greens);
        // A low fringe grows out of the bedding at different angles.
        // Leave gaps of soil between it and the turf.
        const joint=at(p,a,.28*size,.28*size*lift);
        stem(at(p,a,-.134,-p[1]),joint,.0035);
        leaf(joint,a,size,lift,tone,false,.82);
        if(!light) {
          const low=at(p,a,.097,.127-p[1]+.024*sin(i*3));
          stem(joint,low,.0025);
          leaf(low,a+.94*sin(i*2),size*.72,-.33,tone,false,.78);
        }
      }
    }
  }

  if (bed) bedding();
  else if (hedge||kind==='shrub') bushes();
  else {
    part=0;
    if(kind==='urn') stone();
    else tub();
    part=1;
    blades();
    bouquet();
  }
  // Estimate ambient shade once per prototype. Store the heights of
  // overhanging leaves on a small grid. A leaf above a vertex darkens
  // it most at contact and gradually less towards the canopy edge.
  function shade() {
    const {p,c}=body;
    const bins=new Float32Array(64*64), scale=35;
    const index=i=>32+Math.floor(scale*p[i])+64*(32+Math.floor(scale*p[i+2]));
    for(let i=0;i<p.length;i+=3) {
      const k=index(i);
      bins[k]=Math.max(bins[k],p[i+1]);
    }
    for(let i=0;i<p.length;i+=3) {
      const k=index(i), y=p[i+1];
      if (y<.374) continue;
      let shade=0;
      for(let u=-1;u<=1;u++) for(let v=-1;v<=1;v++) {
        const d=bins[k+u+64*v]-y;
        if (d>.016) shade+=Math.min(1,29*d)*Math.max(0,1-2*d);
      }
      // Preserve bounced light beneath the skirt. Shoots hanging below
      // the rim have little sky exposure but are open to the paving.
      const value=1-(y<.63?.038:.063)*shade;
      c[i]*=value; c[i+1]*=value; c[i+2]*=value;
    }
  }
  if (close&&(kind==='urn'||kind==='planter')) shade();

  function geometry({p,c,tags,uv}) {
    if (!p.length) return null;
    if (bed||hedge) for(let i=0;i<p.length;i+=3) {
      p[i]/=W; p[i+1]/=H; p[i+2]/=D;
    }
    const g=new THREE.BufferGeometry();
    // Flex in normalized height, including trailing foliage below the rim.
    const pot=kind==='urn'||kind==='planter', root=pot?.613:bed?.26:0;
    const parts=new Float32Array(tags.length*2);
    for(let i=0;i<tags.length;i++) {
      const h=p[i*3+1]-root;
      parts[2*i]=tags[i];
      // Reserve +4 in the leaf U channel for tender bedding, including
      // stalks. Hedges, shrubs and the vessel itself stay year-round.
      if ((bed||pot) && tags[i]) uv[4*i]+=4;
      if(tags[i]) parts[2*i+1]=Math.min(1,Math.max(0,pot?Math.abs(h):h)/(1-root));
    }
    g.setAttribute('fairPlant',new THREE.BufferAttribute(parts,2));
    // These leaves already have folded outlines and ribs in their mesh.
    g.setAttribute('gardenLeaf',new THREE.Float32BufferAttribute(uv,4));
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
    g.computeVertexNormals();
    // Round the turned fillets without averaging into recessed flutes.
    const normals=g.getAttribute('normal');
    smoothFlowerFolds(normals,p===body.p?bodyFolds:petalFolds);
    for (let i=0;i<stoneVertices;i++) {
      const x=p[3*i], z=p[3*i+2], u=normals.getX(i),v=normals.getZ(i);
      const r=Math.hypot(x,z), k=(x*u+z*v)/(r*r);
      if (Math.abs(x*v-z*u)>.194*r) continue;
      const y=normals.getY(i), len=Math.hypot(k*r,y);
      normals.setXYZ(i,k*x/len,y/len,k*z/len);
    }
    return g;
  }
  return {body:geometry(body),petals:geometry(petals)};
}
