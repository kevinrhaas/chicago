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
  function blade(slot,x,y,length,w,angle,value) {
    const c=cos(angle),s=sin(angle), dx=(slot%2)*128, dy=(slot>>1)*128;
    for(let t=0;t<length;t+=.65) {
      const f=t/length, r=w*sin(f*Math.PI)**.74;
      for(let j=-r;j<r;j+=.65) {
        const u=Math.round(x+j*c+t*s),v=Math.round(y+t*c-j*s);
        if(u<1||u>126||v<1||v>126) continue;
        const k=((v+dy)*256+u+dx)*4;
        const a=value*(.77+.22*f)*(Math.abs(j)<.46?1.18:j>0?.76:1);
        pixels[k]=a; pixels[k+1]=a*.99; pixels[k+2]=a*.81; pixels[k+3]=255;
      }
    }
  }
  for(let i=0;i<128*128;i++) pixels.set([83,88,63,255],((i>>7)*256+i%128)*4);
  for(let i=0;i<310;i++) blade(0,136*rand()-4,136*rand()-4,12+rand()*14,4+rand()*4,rand()*TAU,135+105*rand());
  for(let t=1;t<=3;t++) {
    const lean=(t-2)*.14;
    blade(t,64,3,109,2.1,lean,146);
    for(let i=0;i<11;i++) {
      const y=9+i*7.7, angle=i===10?lean:lean+(i%2?-1:1)*(.64+rand()*.75);
      const size=(31+rand()*20)*(1-.24*y/100);
      blade(t,64+y*sin(lean),y,size,size*(.2+rand()*.1),angle,163+rand()*88);
    }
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

function plant(shrub,shoots,light,column) {
  const P=[],U=[],C=[],I=[],rand=sequence(shrub?1933:438);
  // Dark wood and shaded undersides lead to warmer, sunlit new tips.
  function panel(a,b,c,d,k,m,tile=0,tone=0) {
    const start=P.length/3;
    const soil=tone===-1;
    const r=soil?.29:.147+.084*tone,g=soil?.19:.316+.073*tone,blue=soil?.095:.085-.022*tone;
    for(const [p,f,u,v] of [[a,k,0,0],[b,k,1,0],[c,m,1,1],[d,m,0,1]]) {
      P.push(...p); C.push(r*f,g*f,blue*f);
      U.push((tile%2+.02+.96*u)/2,((tile>>1)+.02+.96*v)/2);
    }
    I.push(start,start+1,start+2,start,start+2,start+3);
  }
  if(!shoots) {
    // Rounded shoulders, an undercut at the foot and small uneven lobes.
    const steps=shrub?16:18, rings=[];
    for(const [y,r,k] of shrub?
      [[0,.545,.64],[.048,.40,.42],[.085,.31,.21],[.18,.44,.29],[.41,.59,.49],[.69,.515,.81],[.85,.37,1.15],[.94,.1,1.4],[.96,0,1.48]]:
      [[0,.548,.59],[.05,.44,.37],[.08,.41,.19],[.11,.45,.23],[.33,.5,.51],[.69,.48,.72],[.86,.425,1.09],[.91,.30,1.39],[.935,0,1.43]]) {
      const pts=[];
      for(let i=0;i<steps;i++) {
        const a=TAU*i/steps;
        const R=r*(.98+.13*rand()+.09*sin(a*5));
        const Y=y*(.93+.08*rand()+.03*sin(a*3));
        if(shrub) pts.push([R*cos(a),Y,R*sin(a)]);
        else {
          const j=i<9?i:17-i;
          pts.push([(j/8-.5)*(.99+.008*rand()),y*(.97+.055*rand()),(i<9?1:-1)*r*(.97+.045*rand())]);
        }
      }
      if(rings.length) {
        const [base,B]=rings.at(-1);
        for(let i=0;i<steps;i++) {
          const j=(i+1)%steps;
          panel(base[i],base[j],pts[j],pts[i],B,k,0,y<.1?-1:rand()*1.48-.55);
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
        y+size*(t*h+w*sin(twist)*l)*(column?.31:1),
        z+size*(t*l*dz-w*(cos(twist)*dx+sin(twist)*h*dz))
      ];
      const f=(.47+1.23*y)*(.76+rand()*.62);
      panel(point(-.54,-.5),point(-.54,.5),point(.46,.5),point(.46,-.5),
        f*.39,f*1.35,1+Math.floor(rand()*3),tone);
    }
    // A loose golden-angle spiral fills the crown up to its centre.
    const sprays=column?(light?530:1100):light?126:shrub?423:283;
    for(let i=0;i<sprays;i++) {
      const a=shrub||column?i*2.39996+.21*rand():rand()*TAU;
      const y=shrub?.12+.855*(i+rand())/sprays:.13+.76*rand();
      const size=.185+.177*rand(),tone=rand()*1.4-.35;
      if(column) {
        // The Horticultural Building clips its tall screens to a shoulder
        // inside the grille. Continue the sprays across their level tops.
        const t=i/sprays, cap=t>.938, lift=cap?.993:t/.938;
        const r=cap?.56*Math.sqrt(rand()):Math.min(.84+.29*lift,1.21-.34*lift,2.56-2*lift);
        shoot(r*sin(a),lift,r*cos(a),a,cap?1.4:.15+rand(),size*(light?1.56:1.27),tone);
      } else if(shrub) {
        const r=(.635+.054*sin(5*a))*Math.sqrt(1-((y-.46)/.54)**2);
        shoot(r*sin(a),y,r*cos(a),a+.72*rand()-.36,.12+.9*y+rand()*.49,size,tone);
      } else if(!(i%11)) {
        const side=i%2?1:-1;
        shoot(side*.49,y,rand()-.5,side*TAU/4,.24+rand()*1.07,size,tone);
      } else if(i%3) {
        const side=i%2?1:-1;
        shoot(rand()-.5,y,side*(.505-.059*y*y),side>0?0:Math.PI,.26+rand()*1.1,size,tone);
      } else shoot(rand()-.5,.91+(rand()-.5)*.1,(rand()-.5)*.85,a,.21+rand()*.93,size,tone);
    }
    // Unclipped new growth around the soil edge.
    for(let i=0;!column&&i<(light?13:25);i++) {
      const a=shrub?TAU*rand():i%2?0:Math.PI;
      const x=shrub?.461*sin(a):rand()-.5, z=.476*cos(a);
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

export function createHedges(rows,ground,confidence,detail,topiary=[]) {
  const light=detail==='light',meshes=[],batches=[];
  if(!topiary.length&&!rows.some(([k])=>k==='hedge'||k==='shrub')) return {meshes,update(){}};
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
  for(const kind of ['hedge','shrub','topiary']) for(const shoots of [false,true]) {
    const shrub=kind==='shrub',column=kind==='topiary',items=[];
    if(column&&!shoots) continue;
    for(const [type,e,n,h,yaw,,w,d,bed] of column?topiary:rows) {
      if(kind!==type) continue;
      const rand=sequence(Math.floor(e*71+n*391)),swap=!column&&w<d;
      const width=shrub?h:swap?d:w,depth=shrub?h:swap?w:d;
      const a=yaw*TAU/360+(swap?TAU/4:0)+(shrub?TAU*rand():0);
      const parts=shoots&&kind==='hedge'?Math.ceil(width/1.15):1;
      const lanes=shoots&&kind==='hedge'?Math.max(1,Math.round(depth/1.26)):1;
      for(let j=0;j<lanes;j++) for(let i=0;i<parts;i++) {
        const x=width*((i+.5)/parts-.5),z=depth*((j+.5)/lanes-.5);
        const E=e+x*cos(a)+z*sin(a),N=n-x*sin(a)+z*cos(a),base=bed??ground(E,N);
        const v=.65+.56*rand();
        items.push({e:E,n:N,reach:column?(light?31:56):shoots?(light?17:32):(light?115:175)+width/2,
          tint:new T.Color(v,.78+.295*rand(),1.85-v*.88),
          matrix:new T.Matrix4().compose(p.set(E,base-.012,-N),
            q.setFromAxisAngle(up,-a-(rand()<.5?0:Math.PI)),s.set(width/parts,h*(shoots&&!column?.96+.08*rand():1),depth/lanes))});
      }
    }
    if(!items.length) continue;
    const mesh=new T.InstancedMesh(plant(shrub,shoots,light,column),mats[+shoots],items.length);
    mesh.name='context:fair:furnishing:'+kind+(shoots?':shoots':'');
    mesh.receiveShadow=true;mesh.castShadow=!shoots&&!light;
    const write=(j,t)=>{mesh.setMatrixAt(j,t.matrix);mesh.setColorAt(j,t.tint);};
    items.forEach((t,i)=>write(i,t));
    mesh.computeBoundingSphere();
    if(shoots) {mesh.count=0;mesh.visible=false;}
    meshes.push(mesh); batches.push({mesh,items,write});
  }
  const last=new T.Vector3(Infinity,Infinity,Infinity);
  function update(dt,camera) {
    if(!camera?.position||last.distanceToSquared(camera.position)<2.25) return;
    last.copy(camera.position);
    for(const {mesh,items,write} of batches) {
      let count=0;
      for(const t of items) if((t.e-last.x)**2+(t.n+last.z)**2+(t.matrix.elements[13]-last.y)**2<t.reach**2) write(count++,t);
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
