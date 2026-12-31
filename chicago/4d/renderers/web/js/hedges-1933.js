/** Reconstructed summer planting. Layout and heights come from the fair
 * rows. Foliage type and clipping are garden interpretations. */
import * as T from 'three';
import { fairPlantSeason } from './fair-plant-season.js';
import { patchLeafLight } from './leaf-light.js';

const TAU=Math.PI*2, {sin,cos}=Math;
function sequence(seed) {
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// One dense, shaded interior and three different open sprays. Paint into
// memory so the same meshes work in the map builder without a canvas.
function leafSheet() {
  const pixels=new Uint8ClampedArray(256*256*4), rand=sequence(1933);
  for(let i=0;i<pixels.length;i+=4) {
    pixels[i]=pixels[i+1]=138; pixels[i+2]=104;
  }
  // A bent midrib, paired veins and two differently lit faces keep the
  // clipped sprays legible at eye level. Wrap the interior pattern at its
  // edges so that adjacent panels don't end in a cut line.
  function blade(slot,x,y,length,w,angle,value,bend=0) {
    const c=cos(angle),s=sin(angle), dx=(slot%2)*128, dy=(slot>>1)*128;
    for(let t=0;t<length;t+=.62) {
      const f=t/length, arch=sin(f*Math.PI), r=w*arch**.76;
      const shift=bend*arch;
      for(let j=-r;j<r;j+=.62) {
        const u=Math.round(x+(j+shift)*c+t*s),v=Math.round(y+t*c-(j+shift)*s);
        if(slot&&(u<1||u>126||v<1||v>126)) continue;
        const k=(((v&127)+dy)*256+(u&127)+dx)*4;
        const d=Math.abs(j)/r, vein=(f-.19*d+.044*d*d)*5;
        const rib=Math.abs(j)<.64-.3*f ? .25 :
          Math.abs(vein-Math.round(vein))<.062 ? .14*(1-d) : 0;
        const a=value*(.78+.22*f)*((j>0?.79:1)-.11*d*d+rib);
        pixels[k]=a*(.91+.12*f); pixels[k+1]=a; pixels[k+2]=a*(.88-.2*f); pixels[k+3]=255;
      }
    }
  }
  for(let i=0;i<128*128;i++) pixels.set([83,88,63,255],((i>>7)*256+i%128)*4);
  for(let i=0;i<310;i++) blade(0,128*rand(),128*rand(),12+rand()*14,4+rand()*4,rand()*TAU,135+105*rand());
  for(let t=1;t<=3;t++) {
    const lean=(t-2)*.15;
    blade(t,64,3,105,2,lean,146);
    // Paired, alternate and spreading tips on the three masked tiles.
    for(let i=0;i<12;i++) {
      const y=8+(t===1?Math.floor(i/2)*15:i*7.1);
      const angle=lean+(i%2?-1:1)*(.58+rand()*.57+(t===3?.25:0));
      const length=(34+rand()*18)*(1-.29*y/100);
      blade(t,64+y*sin(lean),3+y*cos(lean),length,length*(.18+rand()*.106),
        angle,173+rand()*82,(rand()-.5)*6);
    }
    blade(t,64+88*sin(lean),3+88*cos(lean),33,7,lean,249);
  }
  function texture(data,n) {
    const map=new T.DataTexture(data,n,n);
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true; map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter; map.needsUpdate=true;
    return map;
  }
  const fill=new Uint8Array(128*128*4);
  for(let y=0;y<128;y++) fill.set(pixels.subarray(y*1024,y*1024+512),y*512);
  return [texture(fill,128),texture(new Uint8Array(pixels.buffer),256)];
}

// Newberry 417261. The Electrical Court sites are tangent to a 14 m
// circle at 18 degree intervals, with larger breaks for the approaches.
// Fit only those sites. Keep both the soil and the close sprays on the arc.
const court={east:2362.945,north:-3181.09,radius:14,span:TAU/20,depth:.82};
function courtSite(e,n,a,depth) {
  return depth===court.depth &&
    Math.hypot(e-court.east-court.radius*sin(a),n-court.north-court.radius*cos(a))<.02;
}

// T-4775. Interpreted clipping around an off-centre leader. Apply
// the same shoulders to the full and light sprays and to the underlying
// shrub, so the crest stays put as the visitor crosses the detail limit.
function shoulder(a) {
  return .53*sin(3*a)+.27*cos(5*a-.7)+.20*sin(a);
}
function crown(a,r,y) {
  const k=shoulder(a), spread=r*(1+.126*k);
  return [spread*sin(a)+.081*y*y, y*(1+.30*k*r), spread*cos(a)];
}

function plant(shrub,shoots,light,column,arc) {
  const P=[],U=[],C=[],I=[],rand=sequence(shrub?1933:438);
  // Dark wood and shaded undersides lead to warmer, sunlit new tips.
  function panel(a,b,c,d,k,m,tile=0,tone=0,cap=false) {
    const start=P.length/3;
    const soil=tone===-1, flip=tile&&tone<.35;
    const r=soil?.29:.147+.084*tone,g=soil?.19:.316+.073*tone,blue=soil?.095:.085-.022*tone;
    for(const [p,f,u,v] of [[a,k,0,0],[b,k,1,0],[c,m,1,1],[d,m,0,1]]) {
      P.push(...p); C.push(r*f,g*f,blue*f);
      U.push((tile%2+.02+.96*(flip?1-u:u))/2,((tile>>1)+.02+.96*v)/2);
    }
    I.push(start,start+1,start+2);
    // The cap converges on a single point. Keep the panel UV stride
    // but omit the collapsed triangle from the index buffer.
    if(!cap) I.push(start,start+2,start+3);
  }
  if(!shoots) {
    // Rounded shoulders, an undercut at the foot and small uneven lobes.
    const steps=shrub?16:18, rings=[];
    for(const [y,r,k] of shrub?
      [[0,.416,.49],[.029,.351,.33],[.075,.277,.21],[.18,.443,.29],[.41,.571,.49],[.67,.507,.81],[.837,.379,1.15],[.919,.179,1.4],[.96,0,1.48]]:
      [[0,.548,.59],[.05,.44,.37],[.08,.41,.19],[.11,.45,.23],[.33,.5,.51],[.69,.48,.72],[.86,.425,1.09],[.91,.30,1.39],[.935,0,1.43]]) {
      const pts=[];
      for(let i=0;i<steps;i++) {
        if(shrub) {
          const a=TAU*(.25-i/steps);
          const R=r*(.96+.09*rand());
          const Y=y*(1+(.1*rand()-.05)*r);
          pts.push(crown(a,R,Y));
        } else if(arc) {
          // Reuse the eight existing panels on either side. Clip the crown
          // level and overlap the cap by a centimetre inside the next bush.
          const u=(i<9?i:17-i)/8-.5;
          const angle=u*(court.span+.02/court.radius);
          const radius=court.radius+(i<9?-1:1)*r*court.depth;
          pts.push([radius*sin(angle)/(court.span*court.radius),
            y*(1+.012*sin(u*15)),(court.radius-radius*cos(angle))/court.depth]);
        } else {
          // Adler's clipped borders continue past every pool crossbar.
          // Fit the ends to the modeled pitch instead of shrinking
          // each section. Both shoulders meet at the same crest.
          const j=i<9?i:17-i, end=j===0||j===8;
          const lift=end?y:r===0?y*(1+.016*sin(j*4)):y*(.98+.04*rand());
          const reach=end?r:r*(.97+.045*rand());
          pts.push([j/8-.5,lift,(i<9?1:-1)*reach]);
        }
      }
      if(rings.length) {
        const [base,B]=rings.at(-1);
        for(let i=0;i<steps;i++) {
          const j=(i+1)%steps;
          panel(base[i],base[j],pts[j],pts[i],B,k,0,y<.1?-1:rand()*1.48-.55,shrub&&r===0);
        }
      }
      rings.push([pts,k]);
    }
  } else {
    // Each spray grows out of a shaded pocket. Vary the shoot angle and
    // the twist of the leaf pairs independently of the outline.
    function shoot(x,y,z,a,elev,size,tone) {
      const dx=sin(a),dz=cos(a),h=sin(elev),l=cos(elev),twist=(rand()-.5)*2;
      const point=(t,w)=>[
        x+size*(t*l*dx+w*(cos(twist)*dz-sin(twist)*h*dx)),
        y+size*(t*h+w*sin(twist)*l)*(column?.345:1),
        z+size*(t*l*dz-w*(cos(twist)*dx+sin(twist)*h*dz))
      ];
      const f=(.47+1.23*y)*(.76+rand()*.62);
      panel(point(-.54,-.5),point(-.54,.5),point(.46,.5),point(.46,-.5),
        f*.39,f*1.35,1+Math.floor(rand()*3),tone);
    }
    // In the guide views of Sears and the Italian Pavilion, the border
    // reads as a continuous dark mass. Cover the plain faces between the
    // outer shoots with the dense leaf tile. Each quad replaces one spray.
    const profile=[[0,.69,.20],[.19,.93,.38],[.44,1,.49],[.66,1,.68],
      [.84,.93,.87],[.98,.62,1.08]];
    if(column) {
      const sectors=12;
      let last;
      for(const [y,r,k] of profile) {
        const pts=Array.from({length:sectors},(_,i)=>{
          const a=TAU*i/sectors, radius=r*(1+.035*sin(a*5+y));
          return [radius*sin(a),y,radius*cos(a)];
        });
        if(last) for(let i=0;i<sectors;i++) {
          const j=(i+1)%sectors;
          panel(last.pts[i],last.pts[j],pts[j],pts[i],last.k,k);
        }
        last={pts,k};
      }
      for(let i=0;i<sectors;i+=2) {
        const p=last.pts;
        panel(p[i],p[i+1],p[(i+2)%sectors],[0,1,0],last.k,1.18);
      }
    }
    // A loose golden-angle spiral fills the crown up to its centre.
    const sprays=column ? (light?530:1100)-I.length/6 : light?126:shrub?423:283;
    for(let i=0;i<sprays;i++) {
      const a=shrub||column?i*2.39996+.21*rand():rand()*TAU;
      const y=shrub?.12+.855*(i+rand())/sprays:.13+.76*rand();
      const size=.185+.177*rand(),tone=rand()*1.4-.35;
      if(column) {
        // The Horticultural Building clips its tall screens to a shoulder
        // inside the grille. Continue the sprays across their level tops.
        const t=i/sprays, cap=t>.915, lift=cap ? .992 : .068+.995*t;
        let j=1;
        while(j<profile.length-1&&profile[j][0]<lift) j++;
        const [y0,r0]=profile[j-1],[y1,r1]=profile[j];
        const r=cap ? .62*Math.sqrt(rand()) : r0+(r1-r0)*(lift-y0)/(y1-y0)
          +.035*sin(a*5+lift)+.073*(rand()-.43);
        const tilt=cap ? .34+.68*rand() : .225+.97*rand()-.62*Math.max(0,1-lift*5);
        shoot(r*sin(a),lift,r*cos(a),a,tilt,size*(light?1.4:1.16),tone);
      } else if(shrub) {
        // Droop the outer skirt towards the bed and fan new tips up
        // over the pockets between shoulders.
        const r=(.591+.026*sin(9*a))*Math.sqrt(1-((y-.46)/.54)**2);
        const k=shoulder(a), tilt=1.65*y-.45+.37*k+.52*rand();
        const [x,h,z]=crown(a,r,.032+.936*y);
        shoot(x,h,z,a+.96*rand()-.48,tilt,size*(.93+.125*k),tone+.54*k);
      } else if(!(i%22)) {
        const side=i%44?1:-1;
        shoot(side*.49,y,rand()-.5,side*TAU/4,.24+rand()*1.07,size,tone);
      } else if(i%3&&i%11) {
        const side=i%2?1:-1;
        shoot(rand()-.5,y,side*(.505-.059*y*y),side>0?0:Math.PI,.26+rand()*1.1,size,tone);
      } else {
        // A fine fringe stands above the clipped face in the daylight
        // esplanade photograph. Redirect alternate end sprays to the rim.
        const z=i%11?(rand()-.5)*.82:(i%4<2?.36:-.36);
        shoot(rand()-.5,.915+(rand()-.5)*.09,z,a,.42+rand()*.85,size,tone);
      }
    }
    // Unclipped new growth around the soil edge.
    for(let i=0;!column&&i<(light?13:25);i++) {
      const a=shrub?TAU*rand():i%2?0:Math.PI;
      const x=shrub?.374*sin(a):rand()-.5, z=(shrub?.374:.476)*cos(a);
      for(let j=0;j<3;j++) {
        const b=a+rand()*2.4-1.2, px=x+.119*sin(b), pz=z+.119*cos(b);
        const y=.084+.139*rand();
        panel([x-.014*cos(b),0,z+.014*sin(b)],[x+.014*cos(b),0,z-.014*sin(b)],
          [px+.002,y,pz],[px-.002,y,pz],.16,2.13,0,rand()*1.85);
      }
    }
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',P,3],['color',C,3],['uv',U,2],
    ['_confidence',new Float32Array(P.length/3).fill(1),1]]) geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setIndex(I); geo.computeVertexNormals();
  // Wrap each shrub in a continuous strip. Map hedge panels by face.
  if(!shoots) {
    const {normal,uv}=geo.attributes;
    for(let i=0;i<normal.count;i+=4) {
      const n=new T.Vector3().fromBufferAttribute(normal,i);
      for(let j=i;j<i+4;j++) {
        if(shrub) uv.setXY(j,2+((i/4)%16+(j%4===1||j%4===2?1:0))/16,P[3*j+1]);
        else uv.setXY(j,Math.abs(n.y),Math.abs(n.z));
      }
    }
  }
  return geo;
}

// T-4608. The bank of shrubs at the foot of a hall. The guide's pages 45, 67
// and 101 show it: one low, uneven mass, taller at the wall, with bare soil
// at its lip. The mass is a single surface over a 2.4 by 1.3 m length of bed,
// so nothing hidden is drawn: 192 triangles near, 36 beyond walking range.
// Local -Z faces the visitor. Lengths here are metres; the height is one.
const BED={w:2.4,d:1.3,lift:.09};
const CROWNS=[[-.83,.24,.50,.46,.97],[.06,.30,.55,.40,.80],[.87,.22,.47,.47,1.04],
  [-.38,-.23,.40,.33,.55],[.47,-.25,.41,.32,.49],[-1.02,-.33,.27,.24,.36],[1.06,-.35,.24,.23,.33],[.05,-.39,.27,.21,.31]];
function crownAt(x,z) {
  let y=0,which=-1;
  for(const [i,[a,b,r,s,h]] of CROWNS.entries()) {
    // A flat-topped dome with a steep shoulder, broken by the shoots.
    const t=1-((x-a)/r)**2-((z-b)/s)**2;
    if(t<=0) continue;
    const v=h*t**.36*(1+.07*sin(x*17+z*11+i)+.05*sin(z*29-x*7));
    if(v>y) {y=v;which=i;}
  }
  return [y,which];
}
function border(level,light) {
  const P=[],U=[],C=[],I=[],rand=sequence(4608);
  const put=(x,y,z,c,u,v)=>{P.push(x/BED.w,y,z/BED.d);C.push(...c);U.push(u,v);};
  const greens=[[.150,.290,.085],[.205,.350,.095],[.135,.262,.098],[.235,.372,.110],[.180,.318,.080],[.215,.345,.125],[.160,.300,.088],[.225,.360,.090]];
  const face=()=>{const k=P.length/3;I.push(k-4,k-3,k-2,k-4,k-2,k-1);};
  if(level<2) {
    const nx=level?6:16,nz=level?3:6, at=[];
    for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
      const rim=i===0||i===nx||j===0||j===nz;
      const x=(i/nx-.5)*BED.w,z=(j/nz-.5)*BED.d;
      // The far mass samples the same crowns and never dips to bare soil.
      let [y,k]=crownAt(x*(level?.9:1),z*(level?.78:.97));
      if(level) y=Math.max(y,.30+.5*(j/nz));
      const soil=y<.05;
      // Ends stay full at the wall side so lengths join without a slit.
      const h=j===0?(soil?-.03:Math.min(y,.1)):rim&&i%nx===0?Math.max(.05,y*.8):Math.max(.045,y);
      at.push({x,y:h,z,c:soil||h<.08?[.26,.18,.10]:greens[Math.max(0,k)].map(v=>v*(.42+1.15*h))});
    }
    for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) {
      const q=[at[j*(nx+1)+i],at[(j+1)*(nx+1)+i],at[(j+1)*(nx+1)+i+1],at[j*(nx+1)+i+1]];
      // The core material maps its leaf tile in metres on the plane named here.
      const slope=Math.abs(q[1].y-q[0].y)/(BED.d/nz), side=Math.abs(q[3].y-q[0].y)/(BED.w/nx);
      const flat=slope<1&&side<1;
      for(const p of q) put(p.x,p.y,p.z,p.c,flat?1:0,flat||side>slope?0:1);
      face();
    }
  } else {
    const count=light?190:520;
    for(let n=0;n<count;) {
      const x=(rand()-.5)*2.36,z=(rand()-.5)*1.2,[y,k]=crownAt(x,z);
      if(y<.12) {n+=.2;continue;}
      n++;
      const e=.03,gx=(crownAt(x+e,z)[0]-crownAt(x-e,z)[0])/(2*e),gz=(crownAt(x,z+e)[0]-crownAt(x,z-e)[0])/(2*e);
      const steep=Math.min(2.4,Math.hypot(gx,gz));
      const a=Math.atan2(-gx,-gz)+rand()*1.5-.75, el=Math.max(.05,1.35-.5*steep+rand()*.5-.3);
      const drop=steep>1.2?rand()*.75:rand()*.12, size=(.17+.15*rand())*(light?1.22:1);
      const h=sin(el),l=cos(el),t=(rand()-.5)*2,dx=sin(a),dz=cos(a);
      const pt=(f,w)=>[x+size*(f*l*dx+w*(cos(t)*dz-sin(t)*h*dx)),y*(1-drop)+(drop<.2?.035:0)+size*(f*h+w*sin(t)*l),z+size*(f*l*dz-w*(cos(t)*dx+sin(t)*h*dz))];
      const lit=(.55+.75*y*(1-drop))*(.8+.45*rand()), tile=1+Math.floor(rand()*3);
      // One bush in the bed is in flower on its sunny crown.
      const bloom=k===4&&drop<.3&&rand()<.72;
      const c=bloom?[1.75,1.42,1.36]:greens[k];
      for(const [f,w,u,v,m] of [[-.5,-.5,0,0,.5],[-.5,.5,1,0,.5],[.5,.5,1,1,1.35],[.5,-.5,0,1,1.35]])
        put(...pt(f,w),c.map(q=>q*lit*(bloom?.75+.25*m:m)),(tile%2+.02+.96*u)/2,((tile>>1)+.02+.96*v)/2);
      face();
    }
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',P,3],['color',C,3],['uv',U,2],
    ['_confidence',new Float32Array(P.length/3).fill(1),1]]) geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setIndex(I);
  if(level<2) {
    // Smooth across the shared grid, so the mass has no facets.
    const g=geo.clone();g.computeVertexNormals();
    const sum=new Map(),key=i=>P[3*i].toFixed(4)+P[3*i+2].toFixed(4),n=g.attributes.normal;
    for(let i=0;i<n.count;i++) {const k=key(i),v=sum.get(k)??[0,0,0];v[0]+=n.getX(i);v[1]+=n.getY(i);v[2]+=n.getZ(i);sum.set(k,v);}
    for(let i=0;i<n.count;i++) {const v=new T.Vector3(...sum.get(key(i))).normalize();n.setXYZ(i,v.x,v.y,v.z);}
    geo.setAttribute('normal',n.clone());g.dispose();
  } else geo.computeVertexNormals();
  return geo;
}

export function createHedges(rows,ground,confidence,detail,topiary=[]) {
  const light=detail==='light',meshes=[],batches=[];
  if(!topiary.length&&!rows.some(([k])=>k==='hedge'||k==='shrub'||k==='border')) return {meshes,update(){}};
  const mats=leafSheet().map((map,i)=>{
    const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,alphaTest:i?.43:0,vertexColors:true,roughness:.86});
    // Keep the leaf scale in metres even on a sixty-metre run of hedge.
    if(!i) mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        #if defined(USE_INSTANCING) && defined(USE_MAP)
        vec3 p=position * vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vMapUv=uv.x>=2. ? vec2((uv.x-2.)*floor(10.*length(instanceMatrix[1].xyz)+.5),p.y*3.) :
          (uv.x>.65 ? p.xz : uv.y>.68 ? p.xy : p.zy)*2.9;
        #endif`);
    };
    const prepare = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader,renderer) => {
      prepare.call(mat,shader,renderer);
      fairPlantSeason(shader,{hedge:true});
    };
    mat.customProgramCacheKey = () => 'fair-hedges-1933-' + i;
    patchLeafLight(mat,{lowSpec:light});
    confidence?.patch(mat);
    mat.addEventListener('dispose',()=>map.dispose());
    return mat;
  });
  const up=new T.Vector3(0,1,0),q=new T.Quaternion(),s=new T.Vector3(),p=new T.Vector3();
  for(const kind of ['hedge','shrub','topiary','court']) for(const shoots of [false,true]) {
    const shrub=kind==='shrub',column=kind==='topiary',items=[];
    const arc=kind==='court';
    if((column&&!shoots)||(arc&&shoots)) continue;
    for(const [type,e,n,h,yaw,,w,d,bed] of column?topiary:rows) {
      if((arc?'hedge':kind)!==type) continue;
      const rand=sequence(Math.floor(e*71+n*391)),swap=!column&&w<d;
      const curved=type==='hedge'&&courtSite(e,n,yaw*TAU/360,d);
      if(!shoots&&curved!==arc) continue;
      const width=curved?court.span*court.radius:shrub?h:swap?d:w,depth=shrub?h:swap?w:d;
      // Rotate the low clipped borders slightly. The tall screens stay
      // aligned with their trellises.
      const turn=shrub ? TAU*rand() : column&&h<1 ? .18*sin(e+n) : 0;
      const a=yaw*TAU/360+(swap?TAU/4:0)+turn;
      const parts=shoots&&kind==='hedge'?Math.ceil(width/1.15):1;
      const lanes=shoots&&kind==='hedge'?Math.max(1,Math.round(depth/1.26)):1;
      for(let j=0;j<lanes;j++) for(let i=0;i<parts;i++) {
        const x=width*((i+.5)/parts-.5),z=depth*((j+.5)/lanes-.5);
        const tangent=curved?a+x/court.radius:a;
        const E=curved?court.east+court.radius*sin(tangent):e+x*cos(a)+z*sin(a);
        const N=curved?court.north+court.radius*cos(tangent):n-x*sin(a)+z*cos(a);
        const base=bed??ground(E,N),v=.65+.56*rand();
        const tint=curved?new T.Color(.49+.16*v,.61+.12*rand(),.61+.16*v)
          :new T.Color(v,.78+.295*rand(),1.85-v*.88);
        // A half-turn on a curved core would bow it away from the pool.
        const flip=!arc&&rand()>=.5;
        items.push({e:E,n:N,reach:column?(light?31:56):shoots?(light?17:32):(light?115:175)+width/2,
          tint, matrix:new T.Matrix4().compose(p.set(E,base-.012,-N),
            q.setFromAxisAngle(up,-tangent-(flip?Math.PI:0)),s.set(width/parts,h*(shoots&&!column?.96+.08*rand():1),depth/lanes))});
      }
    }
    if(!items.length) continue;
    const mesh=new T.InstancedMesh(plant(shrub,shoots,light,column,arc),mats[+shoots],items.length);
    mesh.name='context:fair:furnishing:'+(arc?'hedge:court':kind)+(shoots?':shoots':'');
    mesh.receiveShadow=true;mesh.castShadow=!shoots&&!light;
    const write=(j,t)=>{mesh.setMatrixAt(j,t.matrix);mesh.setColorAt(j,t.tint);};
    items.forEach((t,i)=>write(i,t));
    mesh.computeBoundingSphere();
    if(shoots) {mesh.count=0;mesh.visible=false;}
    meshes.push(mesh); batches.push({mesh,items,write});
  }
  // T-4608. Lengths of the hall borders: a full mass near the visitor, a
  // coarse one beyond, and leaf sprays over the beds within reach of the eye.
  const beds=[];
  for(const [type,e,n,h,yaw,,w,d] of rows) {
    if(type!=='border') continue;
    const rand=sequence(Math.floor(e*71+n*391)),a=yaw*TAU/360,parts=Math.max(1,Math.round(w/BED.w));
    for(let i=0;i<parts;i++) {
      const x=w*((i+.5)/parts-.5),E=e+x*cos(a),N=n-x*sin(a),v=.72+.42*rand();
      beds.push({e:E,n:N,tint:new T.Color(v,.82+.24*rand(),1.6-v*.72),
        matrix:new T.Matrix4().compose(p.set(E,ground(E,N)+BED.lift,-N),q.setFromAxisAngle(up,-a),
          s.set(w/parts,h*(.82+.38*rand()),d))});
    }
  }
  if(beds.length) {
    const near=light?42:62;
    for(const [level,from,reach] of [[0,0,near],[1,near,light?125:185],[2,0,light?22:34]]) {
      const items=beds.map(b=>({...b,from,reach}));
      const mesh=new T.InstancedMesh(border(level,light),mats[level===2?1:0],items.length);
      mesh.name='context:fair:furnishing:border'+['',':distant',':shoots'][level];
      mesh.receiveShadow=true;mesh.castShadow=level===0&&!light;
      const write=(j,t)=>{mesh.setMatrixAt(j,t.matrix);mesh.setColorAt(j,t.tint);};
      items.forEach((t,i)=>write(i,t));
      mesh.computeBoundingSphere();
      if(level!==1) {mesh.count=0;mesh.visible=false;}
      meshes.push(mesh);batches.push({mesh,items,write});
    }
  }
  const last=new T.Vector3(Infinity,Infinity,Infinity);
  function update(dt,camera) {
    if(!camera?.position||last.distanceToSquared(camera.position)<2.25) return;
    last.copy(camera.position);
    for(const {mesh,items,write} of batches) {
      let count=0;
      for(const t of items) {
        const d2=(t.e-last.x)**2+(t.n+last.z)**2+(t.matrix.elements[13]-last.y)**2;
        if(d2<t.reach**2&&!(t.from&&d2<t.from**2)) write(count++,t);
      }
      mesh.count=count;mesh.visible=count>0;
      if(count) for(const attr of [mesh.instanceMatrix,mesh.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,count*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }
  return {meshes,update};
}
