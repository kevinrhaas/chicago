/** Prairie survivors. A dated 1933 record owns each lot, its walking
 * surfaces and both renderings. Never import the 1904 people or history. */
import * as T from 'three';
import {bearingToYaw} from './angles.js';
import {applyFairFinish} from './fair-materials-1933.js';
import {cheapenGlass,paneLayout} from './glass.js';
import {applyBrickBond,brickBondFromSearch} from './brick-bond.js';
import {seatJointFloor} from './buildings.js';
import {patchNightWindows} from './night-lights.js';

function shell(row,base,confidence,light,decks){
  const {id,e,n,height_m:H,roof_m:R}=row;
  const [x,y,X,Y,floor,levels,roof,flight,bays]=row.front;
  const angle=bearingToYaw(row.rotation_deg),c=Math.cos(angle),s=Math.sin(angle);
  const xy=(u,v)=>[e+u*c-v*s,n+u*s+v*c];
  const p=(u,v,h)=>{const [a,b]=xy(u,v);return [a,base+h,-b]};
  const pos=[],rgb=[],color=new T.Color(),face=new T.Color(row.color);
  const pale=face.clone().lerp(new T.Color(0xe4d6b8),.42);
  const shade=face.clone().multiplyScalar(.74),slate=0x454549;
  function q(a,b,c,d,col){
    color.set(col);
    for(const point of [a,b,c,c,d,a]){
      pos.push(...point);
      rgb.push(color.r,color.g,color.b);
    }
  }
  function box(a,b,A,B,h,z,col,dx=0,dy=dx){
    const ring=(l,i,j)=>[p(a+i,b+j,l),p(A-i,b+j,l),p(A-i,B-j,l),p(a+i,B-j,l)];
    const low=ring(h,0,0),high=ring(z,dx,dy);
    for(let i=0;i<4;i++)q(low[i],low[(i+1)%4],high[(i+1)%4],high[i],col);
    q(...high,col);
  }
  const width=Y-y,depth=X-x,coach=row.pts.length>4;
  const carriage=row.id.endsWith('_coach_house');
  if(coach){
    const ring=h=>row.pts.map(([e,n])=>[e,base+h,-n]),a=ring(0),b=ring(H);
    for(let i=0;i<a.length;i++)q(a[i],a[(i+1)%a.length],b[(i+1)%a.length],b[i],face);
    const plan=b.map(([e,,z])=>new T.Vector2(e,-z));
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(plan,[]))q(b[i],b[j],b[k],b[i],slate);
  }else{
    box(x,y,X,Y,-.04,H,face);
    if(floor>.1)box(x-.04,y-.06,X+.08,Y+.06,0,floor,shade);
    for(const z of [floor,H-.45,H-.17]){
      box(x-.13,y-.12,X+.19,Y+.12,z,z+.15,pale);
    }
    if(R>.02){
      const inset=roof==='mansard'?.11:.49;
      box(x,y,X,Y,H,H+R,slate,depth*(roof==='gable'?.001:inset*.77),width*inset);
      if(roof==='mansard'&&R>1.65){
        for(let v=y+2;v<Y-1;v+=3.44){
          const u=X-.19;
          box(X-depth*.09,v-.65,u,v+.65,H,H+1.35,pale);
          box(u,v-.46,u+.047,v+.46,H+.23,H+1.2,0x20323c);
          box(X-depth*.09,v-.72,u+.16,v+.72,H+1.35,H+1.69,slate,.18,.59);
        }
      }
      if(R>1.7){
        const a=x+depth*.28;
        box(a,y+.6,a+.8,y+1.35,H,H+R+.78,0x884b37);
        box(a-.08,y+.52,a+.88,y+1.43,H+R+.78,H+R+.97,pale);
      }
    }
  }
  const axis=row.walk?(row.walk[1]+row.walk[2])/2:null;
  const door=flight?(flight[0]+flight[1])/2:(axis??(y+Y)/2);
  const sill=flight?.[5]??floor,storey=(H-floor)/levels;
  const xs=(bays??[]).filter(v=>v>y+.48&&v<Y-.48);
  for(let v=y+1.44;v<Y-.88;v+=2.85){
    if(!xs.some(b=>Math.abs(b-v)<1.8)&&Math.abs(v-door)>1.82)xs.push(v);
  }
  // Modelling the window faces separately keeps real shadows at the sills.
  function window(u,v,h,side,front){
    const w=front ? .5 : .43,b=h+.63,t=h+storey*.79;
    const offset=u+side*.045;
    function pane(a,A,l,L,col,d){
      const point=(m,z)=>front?p(offset+d,m,z):p(m,offset+side*d,z);
      const f=side<0||front;
      q(point(f?a:A,l),point(f?A:a,l),point(f?A:a,L),point(f?a:A,L),col);
    }
    pane(v-w,v+w,b,t,0x283743,0);
    pane(v-w,v+w,(b+t)/2,(b+t)/2+.064,pale,.018);
    if(front){
      box(u,v-w-.12,u+.17,v+w+.12,b-.11,b,pale);
      box(u,v-w-.1,u+.14,v+w+.1,t,t+.17,pale);
      if(!light)pane(v-.034,v+.034,b,t,pale,.037);
    }
  }
  for(let i=0;i<levels;i++){
    const h=floor+i*storey;
    for(const v of xs)if(i||Math.abs(v-door)>(carriage?2.28:1.27))window(X,v,h,1,true);
    if(!coach)for(let u=x+1.88;u<X-1;u+=3.62){
      window(y,u,h,-1,false);window(Y,u,h,1,false);
    }
  }
  if(floor>1.24&&!coach)for(const v of xs){
    if(Math.abs(v-door)>1.39)box(X+.07,v-.42,X+.115,v+.42,.29,.88,0x293842);
  }
  // Keep the wide vehicle opening legible while the earlier model loads.
  const half=carriage?1.55:.74;
  const a=door-half,b=door+half;
  // The south entrance at Sears–Meeker sits alongside the main block.
  if(door<y)box(X-1.4,a-.1,X,y+.04,-.04,sill+2.95,face);
  box(X,a,X+.1,b,sill,sill+2.66,0x493224);
  box(X+.1,a+.07,X+.16,b-.07,sill+2.08,sill+2.58,0x213841);
  if(carriage){
    box(X+.155,door-.042,X+.19,door+.042,sill,sill+2.64,shade);
    for(const k of [-1,1]){
      const center=door+k*half*.5;
      if(!light)for(let i=-2;i<=2;i++){
        const v=center+i*.26;
        box(X+.097,v-.014,X+.117,v+.014,sill+.14,sill+2.05,0x2c251e);
        box(X+.16,v-.018,X+.186,v+.018,sill+2.08,sill+2.58,shade);
      }
      box(X+.1,center-.71,X+.139,center+.71,sill+.15,sill+.27,shade);
    }
  }
  for(const v of [a,b])box(X,v-.1,X+.26,v+.1,sill,sill+2.71,pale);
  box(X,a-.2,X+.36,b+.2,sill+2.71,sill+2.95,pale);
  if(flight){
    const [first,last,landing,run,count,rise,turn]=flight;
    function tread(j,u,v,U,V){
      const h=rise*(count-j)/count;
      box(u,v,U,V,0,h,j%2?shade:pale);
      if(!turn){
        for(const t of [v-.085,V+.085]){
          box(u,t-.085,U,t+.085,0,h+.55,face);
          if(j===0||j===count-1)box(u,t-.119,U,t+.119,h+.55,h+.686,pale);
        }
      }
      decks.push({id:'prairie_'+id+':'+j,kind:'step',noFall:true,
        pts:[xy(u,v),xy(U,v),xy(U,V),xy(u,V)],y:base+h});
    }
    tread(0,X,first,X+landing,last);
    for(let j=1;j<count;j++){
      if(turn)tread(j,X+turn,first-j*run,X+landing,first-(j-1)*run);
      else tread(j,X+landing+(j-1)*run,first,X+landing+j*run,last);
    }
  }
  // The detailed model carries its own private walk. Its proxy ends on
  // the same stone edge so detail changes never remove the path.
  if(row.walk){
    const [u,low,high,h]=row.walk;
    const stone=0xbab1a1,turn=flight?.[6];
    if(turn){
      const toe=flight[0]-(flight[4]-1)*flight[3];
      box(X+turn,low,X+flight[2],toe,-.02,h,stone);
      box(X+flight[2],low,u,high,-.02,h,stone);
    }else{
      const toe=flight?X+flight[2]+(flight[4]-1)*flight[3]:X;
      if(Math.abs(axis-door)>.1){
        // The garden gate is offset at Jones and Coleman–Ames.
        const half=(high-low)/2,mid=(toe+u)/2;
        box(toe,door-half,mid-half,door+half,-.02,h,stone);
        box(mid-half,Math.min(low,door-half),mid+half,Math.max(high,door+half),-.02,h,stone);
        box(mid+half,low,u,high,-.02,h,stone);
      }else box(toe,low,u,high,-.02,h,stone);
    }
  }
  const g=new T.BufferGeometry(),m=new T.MeshStandardMaterial({vertexColors:true,roughness:.87});
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(pos.length/3).fill(1),1));
  g.computeVertexNormals();
  applyFairFinish(g,m,'prairie_'+id);
  confidence?.patch(m);
  const mesh=new T.Mesh(g,m);
  mesh.name='context:fair:prairie_'+id;
  mesh.castShadow=mesh.receiveShadow=true;
  const center=new T.Vector3(...p((X+x)/2,(Y+y)/2,H/2));
  const slot={mesh,row,base,angle,center,away:0,active:null};
  // Keep a single entry in the context's pick list through all swaps.
  mesh.raycast=function(ray,hits){
    if(!slot.active)return T.Mesh.prototype.raycast.call(this,ray,hits);
    const hit=ray.intersectObject(slot.active.scene,true)[0];
    if(hit)hits.push({...hit,object:this});
  };
  return slot;
}

function prepare(gltf,slot,confidence){
  const {row,angle,base}=slot;
  const root=gltf.scene;
  let match=false,meshes=0;
  const brickBonds=brickBondFromSearch(globalThis.location?.search);
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    const {structure_id:id,phase_id:phase}=o.userData;
    if(id||phase){
      if(id!==row.id||phase!==row.phase)throw Error('incorrect historical asset');
      match=true;
    }
    if(!o.isMesh)return;
    meshes++;
    const g=o.geometry;
    if(!g.attributes._confidence)throw Error('missing confidence');
    if(o.material.transmission>0){
      const mat=o.material,coords=new Float32Array(g.attributes.position.count*3),v=new T.Vector3();
      for(let i=0;i<coords.length/3;i++)v.fromBufferAttribute(g.attributes.position,i)
        .applyMatrix4(o.matrixWorld).toArray(coords,3*i);
      const {pane,win}=paneLayout(coords,g.index?.array);
      g.setAttribute('_pane',new T.BufferAttribute(pane,4));
      g.setAttribute('_paneWin',new T.BufferAttribute(win,4));
      o.material=cheapenGlass(mat,'dark');
      mat.dispose();
    }
    const mat=o.material;
    if((mat.name==='glass'||mat.name==='draft_glass')&&row.id!=='hanford_house_2008_calumet')
      patchNightWindows(mat);
    applyBrickBond(mat,{on:brickBonds});
    seatJointFloor(mat);
    // The 1904 batcher carries the model's weathering as a scalar. On a
    // standalone mesh, feed it to the standard vertex colour multiplier.
    const tone=g.attributes._tone;
    if(tone&&!g.attributes.color){
      const rgb=new Float32Array(tone.count*3);
      for(let i=0;i<tone.count;i++)rgb.fill(tone.getX(i),3*i,3*i+3);
      g.setAttribute('color',new T.BufferAttribute(rgb,3));
      mat.vertexColors=true;
    }
    // Evidence for the 1904 material cannot promote the 1933 reconstruction.
    g.setAttribute('_confidence',new T.Uint8BufferAttribute(
      new Uint8Array(g.attributes.position.count).fill(255),1,true));
    confidence?.patch(mat);
    o.castShadow=o.receiveShadow=true;
  });
  if(!match||!meshes)throw Error('unidentified house');
  root.applyMatrix4(new T.Matrix4().makeRotationY(angle).setPosition(row.e,base,-row.n));
  root.updateMatrixWorld(true);
}

/** Use the scene's existing asset loader so meshopt, KTX2, shared sheets
 * and retries behave just as for the always-loaded buildings. */
export function adopt1933(doc,ground,confidence,detail){
  const slots=[],pieces=[],footprints=[],decks=[],used=new Set();
  const ids=new Set(doc.reused_structure_ids);
  for(const row of doc.reused_structures??[]){
    const {id,phase,asset,pts}=row;
    if(!ids.has(id)||used.has(id)||!/^[a-z0-9_]+$/.test(id)||!/^[a-z0-9_]+$/.test(phase)||
        asset!=='gltf/'+id+'__'+phase+'.glb')continue;
    used.add(id);
    const base=Math.min(...pts.map(([x,y])=>ground(x,y)));
    const slot=shell(row,base,confidence,detail==='light',decks);
    slots.push(slot);
    pieces.push({mesh:slot.mesh,record:{...row,confidence:'reconstructed'}});
    footprints.push({id:'prairie_'+id,pts,top:base+row.height_m+row.roof_m});
  }
  function visit({city,loaded,dispose,lowMem}){
    const update=city.update,release=city.dispose;
    const small=lowMem||detail==='light',limit=small?3:6,range=small?105:150;
    let loading=0,closed=false;
    function restore(s){
      if(!s.active)return;
      const old=s.active;
      s.active=null;
      old.scene.removeFromParent();
      s.mesh.visible=true;
      dispose(old);
    }
    async function request(s){
      s.loading=true;loading++;
      let candidate;
      try{
        const {id,phase,asset,asset_lods}=s.row;
        const sidecar={id,phase,asset,asset_lods};
        const result=await loaded.loadDetailAsset({id,sidecar},'light');
        candidate=result.gltf;
        if(closed||!s.wanted||!city.group.visible)return;
        if(result.assetIsPlaceholder||result.texturesLost?.length)throw Error('incomplete asset');
        prepare(candidate,s,confidence);
        city.group.add(candidate.scene);
        s.mesh.visible=false;
        // Keep only the render graph. The glTF parser can retain the
        // original GLB bytes as well as decoded buffers for every house.
        s.active={scene:candidate.scene};
        candidate=null;
      }catch(error){
        s.failed=true;
        if(!closed)console.warn('Prairie Avenue retains the simplified exterior',s.row.id,error);
      }finally{
        if(candidate)dispose(candidate);
        s.loading=false;loading--;
      }
    }
    // In a dense row, bound both simultaneously resident houses and
    // concurrent downloads. Favour current slots by 18 m as the eye turns.
    city.update=(dt,camera,...rest)=>{
      update?.(dt,camera,...rest);
      if(closed||!camera?.position)return;
      for(const s of slots){
        s.distance=camera.position.distanceTo(s.center);
        s.loadDistance=s.distance-(s.active||s.loading?18:0);
        s.wanted=false;
        s.away=s.distance>range+55?s.away+(dt||0):0;
      }
      slots.sort((a,b)=>a.loadDistance-b.loadDistance);
      let count=0;
      for(const s of slots){
        if(s.failed||count>=limit||!city.group.visible)continue;
        if(s.distance<=range||s.active&&s.away<8||s.loading&&s.distance<range+18){
          s.wanted=true;count++;
        }
      }
      for(const s of slots)if(!s.wanted)restore(s);
      for(const s of slots){
        if(loading>=(small?1:2))break;
        if(!s.active&&!s.loading&&s.wanted)void request(s);
      }
    };
    city.dispose=()=>{
      if(closed)return;
      closed=true;
      for(const s of slots)restore(s);
      release?.();
    };
  }
  return {pieces,footprints,decks,visit};
}
