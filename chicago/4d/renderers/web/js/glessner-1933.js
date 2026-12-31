import { bias } from './paving-depth-1933.js';
/** John J. Glessner House, July 1933. See GLESSNER.md for evidence and costs. */
import * as T from 'three';
import { tintGlessnerGranite } from './glessner-stone.js';
import { filterGlessnerRoof } from './glessner-roof-filter.js';
import { cheapenGlass, paneLayout } from './glass.js';
import { patchNightWindows } from './night-lights.js';
import { patchVineLeafLight } from './leaf-light.js';
import { applyFairFinish } from './fair-materials-1933.js';

const id='glessner_house';
const note='John Glessner still lived here during the fair. The Glessners moved into H. H. Richardson’s house in December 1887. The later research center conversion changed the stable and courtyard in 1946. The sidewalk joints and summer planting are inferred.';
const asset='gltf/glessner_house__as_built_1887.glb';

// Continue the limestone walk at the outer edge of the measured front
// garden. Keep clear of the 18th Street tower and both driveway mouths.
export function house1933({frame,detail,confidence}){
  const pos=[],rgb=[],tint=new T.Color(),p=frame.at;
  function tri(a,b,c,color){
    tint.set(color);
    pos.push(...a,...b,...c);
    for(let i=0;i<3;i++)rgb.push(tint.r,tint.g,tint.b);
  }
  function slab(u,v,width,length,y,color){
    const a=p(u,v,y),b=p(u+width,v,y),c=p(u+width,v+length,y),d=p(u,v+length,y);
    tri(a,b,c,color);tri(a,c,d,color);
  }
  const slabs=[0xbbb6a8,0xc5bfae,0xbeb9aa,0xc4bdab,0xb8b3a6];
  for(const [i,[a,b,y]] of [[.01,.95,.052],[.95,3.76,.044],[3.76,10.87,.052],
    [10.87,14.19,.068],[14.19,22.56,.052],[22.56,25.94,.052]].entries()){
    const count=Math.ceil((b-a)/1.6), w=(b-a)/count;
    for(let j=0;j<count;j++)slab(54,a+j*w,2.6,w-.013,y,slabs[(3*i+j)%5]);
  }
  for(let i=0;i<36;i++)slab(i*1.5,23.81,1.486,2.13,.056,slabs[i%5]);
  // Low blades at the garden edge, outside the front walk and carriage drive.
  const n=detail==='light'?180:470;
  for(let i=0;i<n;i++){
    const v=i%2?4+(i*.187%6.79):14.25+(i*.151%8.06);
    const u=53.22+(i*.093% .095),h=.115+(i*.057%.08);
    tri(p(u-.039,v,.01),p(u+.025,v+.025,.01),p(u+.055,v-.031,h),i%3?0x677d32:0x78843d);
  }
  const g=new T.BufferGeometry(),m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...bias(-.6)});
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(pos.length/3).fill(.5),1));
  g.computeVertexNormals();
  applyFairFinish(g,m,'glessner_walk_1933');
  confidence?.patch(m);
  const mesh=new T.Mesh(g,m);
  mesh.name='context:fair:glessner-walk-1933';
  mesh.receiveShadow=true;
  return {pieces:[mesh],decks:[],footprints:[],note,
    source_ids:['habs_glessner_house_il_1015_drawings','sanborn_1911_chicago_v3_sheet_28','glessner_story_of_a_house_1923']};
}

// Keep native glass, stone, roof and night treatments. Quantized vertices
// must be converted to house metres before grouping sash lights into panes.
function prepare(gltf,record,confidence,lowMem){
  const root=gltf.scene;
  root.updateMatrixWorld(true);
  let match=false;
  root.traverse(o=>{
    const tag=o.userData;
    if(tag.structure_id===id && tag.phase_id===record.sidecar.phase && tag.detail_profile==='glessner_v4')match=true;
    if(!o.isMesh)return;
    const g=o.geometry;
    if(!g.attributes._confidence)throw Error('missing confidence');
    let mat=o.material;
    if(mat.transmission>0){
      const coords=new Float32Array(g.attributes.position.count*3),v=new T.Vector3();
      for(let i=0;i<coords.length/3;i++)
        v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld).toArray(coords,3*i);
      const {pane,win}=paneLayout(coords,g.index?.array);
      g.setAttribute('_pane',new T.BufferAttribute(pane,4));
      g.setAttribute('_paneWin',new T.BufferAttribute(win,4));
      o.material=cheapenGlass(mat,'dark');
      mat.dispose();
      mat=o.material;
      patchNightWindows(mat);
    }
    if(mat.name==='glessner_vines')patchVineLeafLight(mat,{lowSpec:lowMem});
    tintGlessnerGranite(mat,record);
    filterGlessnerRoof(mat,record,g);
    confidence?.patch(mat);
    o.castShadow=o.receiveShadow=true;
  });
  if(!match)throw Error('unexpected model or phase');
}

// A small fairground shell already stands in the correct parcel. Reuse the
// published reduced exterior only when a visitor reaches Prairie Avenue.
// Preserve explicit version links and the original small-device startup.
export function visitGlessner1933({loaded,buildings,city,confidence,lowMem,dispose,renderer}){
  if(lowMem&&renderer&&!["WEBGL_compressed_texture_astc","WEBGL_compressed_texture_etc",
    "WEBGL_compressed_texture_s3tc","EXT_texture_compression_bptc"].some(k=>renderer.extensions.has(k)))return;
  const row=loaded.registry.get(id), frame=buildings.matrixOf(id);
  if(!frame||row?.version||row?.sidecar?.scene!=='1933'||
      row.sidecar.asset!=='gltf/versions/glessner_house/pre-v4/glessner_house__as_built_1887.glb')return;
  const shell=[];
  for(const batch of buildings.batches)batch.userData.batchIndex?.forEach((owner,i)=>{
    if(owner===id&&batch.getVisibleAt(i))shell.push([batch,i]);
  });
  if(!shell.length)return;
  const detail={id,sidecar:{...row.sidecar,asset,asset_lods:{light:asset.replace('.glb','.light.glb')},
    research_note:note+' Up close the detailed exterior reuses the measured pre-conversion house. The recorded comparisons describe the starting model.'}};
  const center=new T.Vector3(24.57,4,-11.28).applyMatrix4(frame);
  const previous=city.update, pick=city.pickAt, release=city.dispose;
  const ray=new T.Raycaster();
  let active=null,loading=false,closed=false,failed=false,near=false,away=0;
  function restore(){
    if(!active)return;
    active.scene.removeFromParent();
    for(const [batch,i] of shell)batch.setVisibleAt(i,true);
    dispose(active);
    active=null;
  }
  async function request(){
    loading=true;
    let candidate;
    try{
      const result=await loaded.loadDetailAsset(detail,'light');
      candidate=result.gltf;
      if(closed||!near)return;
      if(result.assetIsPlaceholder||result.texturesLost?.length)throw Error('incomplete model');
      prepare(candidate,detail,confidence,lowMem);
      const root=candidate.scene;
      root.applyMatrix4(frame);
      root.updateMatrixWorld(true);
      buildings.group.add(root);
      for(const [batch,i] of shell)batch.setVisibleAt(i,false);
      active=candidate;
      candidate=null;
    }catch(error){
      failed=true;
      candidate?.scene?.removeFromParent();
      if(!closed)for(const [batch,i] of shell)batch.setVisibleAt(i,true);
      if(!closed)console.warn('Glessner House retains its comparison exterior',error);
    }finally{
      if(candidate)dispose(candidate);
      loading=false;
    }
  }
  city.update=(dt,camera,...args)=>{
    previous?.(dt,camera,...args);
    if(!camera?.position||failed||closed)return;
    const d=camera.position.distanceToSquared(center);
    near=d<(lowMem?105:145)**2;
    if(near&&!active&&!loading)void request();
    away=d>240**2?away+(dt||0):0;
    if(active&&away>12)restore();
  };
  city.pickAt=(ndc,camera)=>{
    const old=pick(ndc,camera);
    if(!active||!camera||!buildings.group.visible)return old;
    ray.setFromCamera(ndc??new T.Vector2(),camera);
    const hit=ray.intersectObject(active.scene,true)[0];
    if(!hit||old&&old.distance<hit.distance)return old;
    return {id,record:detail,point:hit.point,distance:hit.distance};
  };
  city.dispose=()=>{
    closed=true;
    restore();
    release?.();
  };
}
