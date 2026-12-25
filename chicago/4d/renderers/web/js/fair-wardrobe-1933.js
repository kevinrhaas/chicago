// SPDX-License-Identifier: GPL-3.0-or-later
// Anonymous crowd wardrobe. Same Y-up metre frame, left = +X, front = +Z
// as the portable humans. See VISITORS.md for the date and clothing evidence.
import * as T from 'three';
import {summerClothes} from './summer-clothes-1933.js';
import {summerFace,capOf} from './summer-faces-1933.js';

const tau=Math.PI*2;
const complexions=[0xc38660,0xe3ac81,0x935736,0xdb9670,0xc98b64,0xf2c8a1,0x73452f,0xe5ab8d,0xb87549,0xd59971];
// T-4607: four dark suits, two mid greys and browns, three light summer cloths; the dresses gain the
// white and the black of the Midway street photograph for a brown and an ochre (VISITORS.md).
const suits=[0x433f39,0xb4a17d,0x343951,0x968578,0x55493d,0x9a9a94,0x373c40,0x82807a,0xcfc4a8];
const dresses=[0x355079,0x9f5147,0x346661,0xe3c595,0x554858,0xa55b69,0x71826c,0x353851,0x7698b2,0xf0eadc,0x2b2b30];
const trims=[0x903330,0xe6cda7,0x394659,0x327573,0x9c6f38,0x6e3147];
const uniforms={vendor:0xece6d7,waiter:0xfff5df,grounds:0xb4a184,ticket:0x334568,
  operator:0x334564,guide:0xb23a2a,police:0xad3225,usher:0x525e64};
export function appearance(record,seed){
  const {role,sex,child=false}=record;
  const palette=sex==='f'?dresses:suits;
  const variant=record.variant ?? seed%12;
  return {role,sex,child,variant,skin:complexions[(seed>>>5)%complexions.length],
    cloth:uniforms[role] ?? palette[(seed>>>9)%palette.length],
    accent:role==='visitor'?trims[(seed>>>14)%trims.length]:0xa33329};
}

// The study's outfit for one figure, as summerClothes and summerFace cut it,
// for the shared people who now walk the fair (fair-people-1933.js): which
// figures wear a jacket, the cloth, trousers and shirt, a print, the hat.
// sRGB hex, as above; human-wear-1933.js and human-menswear.js lay it on.
const ivory=0xf5ebd6, bone=0xe9e5db, coal=0x22222a;
export function studyLook(record,seed){
  const a=appearance(record,seed);
  const {role,sex,child,variant:v,accent}=a;
  const police=role==='police',guide=role==='guide',female=sex==='f',visitor=role==='visitor';
  // T-4435: a Boy Scout in the khaki shirt and breeches of the 1930s uniform.
  const cloth=police||guide?0xb6332a:role==='usher'?0x535f67:role==='scout'?0x9a8758:a.cloth;
  const formal=police||guide||role==='usher'||role==='operator'||role==='ticket';
  const jacket=(!female||police||guide)&&!child&&(formal||role==='waiter'||(visitor&&[0,1,3,5,6,8,10].includes(v)));
  const print=female&&visitor&&v%3===1;
  const trousers=police||guide||role==='waiter'?coal:role==='vendor'?0x3a4149:
    visitor&&jacket&&v===6?0xe7ddd0:cloth; // T-4607: white trousers under a dark jacket
  // T-4607: the shoes summerClothes cuts, and a woman's tan where it has only near-black.
  const shoes=role==='grounds'||formal?coal:v%3===0?0x502c26:v%3===1&&visitor?0xe7ddd0:female&&visitor?0x9a7350:0x302829;
  const shirt=role==='grounds'?new T.Color(cloth).lerp(new T.Color(ivory),.32).getHex():
    !female&&visitor&&!jacket?[ivory,0xc8d4dd,bone][v%3]:police?0xc8d4dd:cloth;
  return {role,sex,child,variant:v,cloth,accent,trousers,shirt,shoes,jacket,print,cap:capOf(a)};
}

// Retarget the shared anonymous portable actor's actual walk. A dress or
// work uniform gets the same stride, with its own knee, waist and hem fit.
// Read the animated joints once. Never edit the asset in the human cache.
export function readStride(gltf){
  const rig=gltf.scene.clone(true);
  const walk=gltf.animations.find(a=>a.name==='walk');
  const mixer=new T.AnimationMixer(rig);
  mixer.clipAction(walk).play();
  const joint=name=>rig.getObjectByName(name);
  const leg=['l','r'].map(s=>['thigh','calf','foot'].map(k=>joint(k+'_'+s)));
  const point=b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld);
  const angle=(a,b)=>Math.atan2(b.z-a.z,a.y-b.y);
  const frames=[];
  for(let i=0;i<48;i++){
    mixer.setTime(i/48*walk.duration);
    rig.updateMatrixWorld(true);
    frames.push(leg.map(bones=>{
      const [hip,knee,foot]=bones.map(point);
      const thigh=angle(hip,knee);
      return [thigh,angle(knee,foot)-thigh,foot.y];
    }));
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(rig);
  return frames;
}

// In the portable pose all dimensions are measured from the soles.
// Translate the rigid pieces into one indexed skin and soften the
// shoulders and waist. A broad hem bridges both legs during the stride.
const joints=[['root',null,0,0,0],['torso','root',0,.985,0],['head','torso',0,1.504,0]];
for(const s of [1,-1]){
  const k=s===1?'L':'R';
  joints.push(['upperArm'+k,'torso',s*.205,1.409,0],['forearm'+k,'upperArm'+k,s*.235,1.102,0],
    ['thigh'+k,'root',.095*s,.91,0],['calf'+k,'thigh'+k,.095*s,.49,0],['foot'+k,'calf'+k,.095*s,.081,0]);
}
const index=Object.fromEntries(joints.map(([k],i)=>[k,i]));
function buildSkin(style){
  const groups={};
  const part=name=>groups[name] ??= new T.Group();
  const input={...style,part};
  summerClothes(input); summerFace(input);
  const positions=[],normals=[],colors=[],bones=[],weights=[],indices=[];
  const v=new T.Vector3(),matrix=new T.Matrix3(),tint=new T.Color();
  const materials=new Set(),geometries=new Set();
  for(const [name,group] of Object.entries(groups)){
    group.updateMatrixWorld(true);
    group.traverse(m=>{
      if(!m.isMesh)return;
      const g=m.geometry,{position,normal,color}=g.attributes;
      geometries.add(g); materials.add(m.material);
      const offset=positions.length/3;
      matrix.getNormalMatrix(m.matrixWorld);
      for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld);
        const {x,y,z}=v;
        positions.push(x,y,z);
        v.fromBufferAttribute(normal,i).applyNormalMatrix(matrix);
        normals.push(v.x,v.y,v.z);
        if(color)tint.fromBufferAttribute(color,i).multiply(m.material.color);
        else tint.copy(m.material.color);
        colors.push(tint.r,tint.g,tint.b);
        let k=name,other='root',w=0;
        if(k==='skirt'){
          k='thighL';other='thighR';
          w=T.MathUtils.smoothstep(-x,-.152,.152);
          const move=1-T.MathUtils.smoothstep(y,.76,.99);
          bones.push(index[k],index[other],index.root,0);
          weights.push((1-w)*move,w*move,1-move,0);
          continue;
        }
        if(k.startsWith('upperArm')){
          other='torso';w=T.MathUtils.smoothstep(y,1.37,1.49)*.62;
        }else if(k.startsWith('forearm')){
          other='upperArm'+k.at(-1);w=T.MathUtils.smoothstep(y,1.065,1.142);
        }else if(k.startsWith('thigh'))w=T.MathUtils.smoothstep(y,.85,.988);
        else if(k.startsWith('calf')){
          if(y<.16){other='foot'+k.at(-1);w=1-T.MathUtils.smoothstep(y,.096,.16);}
          else {other='thigh'+k.at(-1);w=T.MathUtils.smoothstep(y,.434,.544);}
        }
        bones.push(index[k],index[other],0,0);
        weights.push(1-w,w,0,0);
      }
      for(let i=0;i<(g.index?.count??position.count);i++)indices.push(offset+(g.index?g.index.getX(i):i));
    });
  }
  for(const x of [...materials,...geometries])x.dispose();
  const out=new T.BufferGeometry();
  out.setIndex(indices);
  for(const [k,a] of [['position',positions],['normal',normals],['color',colors]])
    out.setAttribute(k,new T.Float32BufferAttribute(a,3));
  out.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4));
  out.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  return out;
}
// The contact patch follows the foot even when the sun shadow is too
// coarse for a shoe. Both feet share one geometry and draw per near figure.
function contact(){
  const g=new T.BufferGeometry(),p=[],c=[],idx=[];
  for(const [k,alpha] of [.36,.27,.11,0].entries()){
    const t=[.003,.35,.68,1][k];
    for(let i=0;i<16;i++){
      p.push(Math.sin(tau*i/16)*t*.14,.006,Math.cos(tau*i/16)*t*.238);
      c.push(.018,.013,.011,alpha);
      if(k){const a=k*16+i,b=k*16+(i+1)%16;idx.push(a-16,a,b-16,b-16,a,b);}
    }
  }
  g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,4));
  return g;
}
function broom(material){
  const g=new T.BufferGeometry(),p=[],c=[],idx=[];
  const rings=[[0,.161,.04,0x997237],[.155,.117,.028,0xc59f55],[.175,.112,.03,0x783e2a],
    [.19,.11,.029,0xe1b958],[.29,.025,.02,0x98743b],[.31,.014,.014,0x593225],[1.43,.013,.013,0xb78149]];
  for(const [j,[h,w,d,col]] of rings.entries()){
    for(let i=0;i<12;i++){
      p.push(w*Math.sin(tau*i/12),h,d*Math.cos(tau*i/12));
      c.push(...new T.Color(col).multiplyScalar(i%2 ? .86:1).toArray());
      if(j){const a=j*12+i,b=j*12+(i+1)%12;idx.push(a-12,b-12,a,b-12,b,a);}
    }
  }
  g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();
  return new T.Mesh(g,material);
}

export function wardrobe(stride){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,side:T.DoubleSide});
  const brush=broom(material),up=new T.Vector3(0,1,0);
  const patch=contact(),shade=new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  });
  // Cloth folded into the wiping hand. Its underside rests on the
  // actual worktop, whether a high counter or a low café table.
  const rag=new T.Mesh(new T.BoxGeometry(.148,.023,.105),new T.MeshStandardMaterial({color:0xf2ebd6,roughness:.99}));
  const shirts=new Map();
  function figure(record,style,light){
    const key=[...Object.values(style),light].join('/');
    let entry=shirts.get(key);
    if(!entry){
      entry={geometry:buildSkin({...style,light}),users:0};
      shirts.set(key,entry);
    }
    entry.users++;
    const mesh=new T.SkinnedMesh(entry.geometry,material);
    const rig={};
    for(const [name,parent,x,y,z] of joints){
      const bone=rig[name]=new T.Bone();
      bone.name=name;
      bone.position.set(x,y,z);
      if(parent)bone.position.sub(new T.Vector3(...joints[index[parent]].slice(2)));
      (rig[parent]??mesh).add(bone);
    }
    mesh.bind(new T.Skeleton(Object.values(rig)));
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.91,0),1.24);
    mesh.castShadow=mesh.receiveShadow=true;
    const tool=record.action==='sweep'?brush.clone():null;
    if(tool)mesh.add(tool);
    const cloth=record.action==='wipe'?rag.clone():null;
    if(cloth)mesh.add(cloth);
    const hand=new T.Vector3();
    const feet=new T.InstancedMesh(patch,shade,2);
    const stamp=new T.Matrix4();
    feet.frustumCulled=false;
    mesh.add(feet);
    // Allow each broom's lower fibres to flex independently.
    if(tool)tool.geometry=brush.geometry.clone();
    function pose(t,metres,walking,attention){
      const amount=walking?(attention?.stride??1):0;
      const phase=metres/.89%1;
      const frame=stride[Math.floor(phase*stride.length)%stride.length];
      const swing=Math.cos(tau*phase), beat=Math.sin(1.74*t);
      const {action,compact}=record;
      const lowTable=cloth && record.counter<.8;
      const lean=lowTable?1.04:cloth ? .18:tool ? .13:.009*beat;
      let lift=Infinity;
      for(let i=0;i<2;i++){
        const side=i?'R':'L',sign=i?-1:1;
        const thigh=rig['thigh'+side],calf=rig['calf'+side],foot=rig['foot'+side];
        // Straighten the stance knee for the longer trouser cut. Preserve
        // the sampled stride and flexion of the leg clearing the ground.
        const [angle,flex,sole]=frame[i];
        const extend=Math.min(-flex*.42,.089)*(1-T.MathUtils.smoothstep(sole,.075,.126));
        const a=angle-extend,b=flex+2*extend;
        thigh.rotation.x=-a*amount;
        calf.rotation.x=-b*amount;
        foot.rotation.x=(a+b)*amount;
        lift=Math.min(lift,.91-.42*Math.cos(thigh.rotation.x)-.409*Math.cos(foot.rotation.x)-.081);
        const arm=rig['upperArm'+side],forearm=rig['forearm'+side];
        arm.rotation.set(-.035+amount*(sign*swing*.245+.035),.02*beat,.02*sign);
        forearm.rotation.set(-.075,0,0);
        if(i && action==='sell'){
          const reach=(compact ? .14:.4)+.041*beat;
          const rise=((record.counter??1)+.106)/mesh.scale.y-1.409;
          const elbow=2*Math.acos(T.MathUtils.clamp(Math.hypot(reach,rise)/.614,0,.998));
          arm.rotation.x=-(Math.atan2(reach,-rise)-elbow/2);
          forearm.rotation.x=-elbow;
          arm.rotation.z=0;
        }
        if(i && cloth){
          // Stay on the octagonal top, clear of the edge and parasol.
          // Undo the body lean, then solve the two arm segments in
          // their vertical plane. The wrist is offset from the palm.
          const targetX=lowTable?-.091+.066*beat:-.217+.097*beat;
          const x=targetX/mesh.scale.x+.205;
          const z=((lowTable ? .605:.503)+.013*beat)/mesh.scale.z;
          const y=(record.counter+.058)/mesh.scale.y-.985;
          const depth=z*Math.cos(lean)-y*Math.sin(lean);
          const rise=y*Math.cos(lean)+z*Math.sin(lean)-.424;
          const reach=Math.sqrt(x*x+depth*depth-.047*.047);
          const u=.307,v=Math.hypot(.312,.03);
          const elbow=Math.acos(T.MathUtils.clamp((rise*rise+reach*reach-u*u-v*v)/(2*u*v),-1,1));
          const yaw=Math.atan2(x,depth)+Math.atan2(.047,reach);
          const arc=Math.atan2(v*Math.sin(elbow),u+v*Math.cos(elbow));
          arm.rotation.set(arc-Math.atan2(reach,-rise),yaw,0,'YXZ');
          forearm.rotation.x=Math.atan2(.03,.312)-elbow;
        }
        if(i && action==='guide'){
          const gesture=Math.max(0,Math.sin(t*.82))**2;
          arm.rotation.set(-.14-.63*gesture,0,-.08-.63*gesture);
          forearm.rotation.x=-.16-.66*gesture;
        }
        if(i&&tool){
          arm.rotation.set(-.46,0,.25*beat);
          forearm.rotation.x=-.54;
        }
      }
      rig.root.position.y=-lift;
      if(feet.visible){
        for(let i=0;i<2;i++){
          const side=i?'R':'L';
          const a=rig['thigh'+side].rotation.x,b=-rig['foot'+side].rotation.x;
          const height=.91-.42*Math.cos(a)-.409*Math.cos(b)-.081-lift;
          const strength=Math.max(0,1-height/.08);
          stamp.makeScale(strength,1,strength);
          stamp.setPosition(i?-.095:.095,0,.055-.42*Math.sin(a)-.409*Math.sin(b));
          feet.setMatrixAt(i,stamp);
        }
        feet.instanceMatrix.needsUpdate=true;
      }
      rig.torso.rotation.set(lean,amount*.058*swing+(1-amount)*(cloth?0:.038*Math.sin(t*.52)),0);
      rig.head.rotation.set((lowTable?-.4:0)+.04*Math.sin(1.1*t),.19*Math.sin(t*.67)+.08*beat,.018*beat);
      if(attention){
        rig.head.rotation.y-=attention.glance;
        rig.head.rotation.x+=attention.pitch;
        rig.forearmR.rotation.x-=attention.gesture;
      }
      if(tool||cloth){
        mesh.updateWorldMatrix(true,true);
        hand.set(-.017,-.312,.03);
        rig.forearmR.localToWorld(hand);
        mesh.worldToLocal(hand);
        if(tool){
          tool.position.set(-.19+.37*beat,0,.68+.11*Math.cos(1.74*t));
          tool.quaternion.setFromUnitVectors(up,hand.sub(tool.position).normalize());
          // The head is raked as the shaft moves. Keep every fibre
          // on the surface without tilting the end through the pavement.
          const bristles=tool.geometry.attributes.position;
          const m=stamp.makeRotationFromQuaternion(tool.quaternion).elements;
          for(let j=0;j<12;j++)bristles.setY(j,-(m[1]*bristles.getX(j)+m[9]*bristles.getZ(j))/m[5]);
          bristles.needsUpdate=true;
        }else{
          cloth.position.set(hand.x,record.counter/mesh.scale.y+.012,hand.z);
          cloth.rotation.y=.23*beat;
        }
      }
    }
    return {mesh,pose,feet,dispose(){
      feet.dispose();tool?.geometry.dispose();
      mesh.removeFromParent(); mesh.skeleton.dispose();
      if(!--entry.users){entry.geometry.dispose();shirts.delete(key);}
    }};
  }
  return {figure,dispose(){patch.dispose();shade.dispose();brush.geometry.dispose();rag.geometry.dispose();rag.material.dispose();material.dispose();}};
}
