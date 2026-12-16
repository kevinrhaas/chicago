// Detached rear buildings on the later insurance sheets. Model fronts face
// away from the dwelling. Local +Z points toward the back of the parcel.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

function outbuilding(kind,levels,wide,light) {
  const g=sculpture(), shed=kind==='shed', brick=kind==='brick';
  const w=wide?10:shed?4:6, x=w/2, z=2.5;
  const h=shed?2.35:levels===2?5.65:levels===1.5?4.1:3.12;
  const peak=h+(shed?.65:levels===1.5?2.05:1.38);
  const wall=brick?0x975c46:shed?0x97866c:wide?0xb8a588:0xc2b397;
  const trim=brick?0xd6c19b:0xe3d6b7, roof=brick?0x504949:0x635949;
  const door=brick?0x495c50:0x71523c, iron=0x352e29;
  g.box([0,h/2-.04,0],[w-.16,h+.08,4.64],wall);
  for (const s of [-1,1]) {
    g.tri([-x+.08,h,s*2.32],[x-.08,h,s*2.32],[0,peak-.05,s*2.32],wall);
    g.quad([0,peak,z],[0,peak,-z],[s*x,h,-z],[s*x,h,z],roof);
    g.box([s*(x-.06),h-.05,0],[.12,.12,5],trim);
    if (!light) {
      g.box([s*(x-.15),h/2,2.34],[.13,h,.08],trim);
      g.box([s*(x-.07),.15,0],[.06,.3,4.65],0x766556);
      if (!shed) for (const at of [-1,1]) {
        g.box([s*(x-.065),1.94,at],[.04,.81,.91],trim);
        g.box([s*(x-.04),1.94,at],[.03,.66,.76],0x393638);
        g.box([s*(x-.02),1.94,at],[.03,.66,.045],trim);
      }
    }
  }
  function entry(at,y,width,height,pair) {
    const mid=y+height/2;
    g.box([at,mid,2.35],[width+.21,height+.22,.11],trim);
    g.box([at,mid,2.41],[width,height,.04],door);
    if (pair) g.box([at,mid,2.443],[.048,height,.035],iron);
    if (light) return;
    for (const s of [-1,1]) {
      g.box([at,mid+s*height*.36,2.445],[width,.095,.03],0x987555);
      for (const end of [-1,1])
        g.box([at+end*.41*width,mid+s*height*.36,2.47],[width*.17,.058,.03],iron);
      if (pair) {
        const a=at+s*.04,b=at+s*.47*width,t=mid+height*.32,u=mid-height*.32;
        g.quad([a,t,2.455],[b,u,2.455],[b,u+.12,2.455],[a,t+.12,2.455],0x987555);
      }
    }
  }
  for (const at of wide?[-2.3,2.3]:[0]) entry(at,.08,shed?1.32:3.2,shed?1.95:2.59,!shed);
  if (levels>1) {
    entry(0,3.22,1.86,1.68,true);
    g.box([0,5.15,2.35],[.16,.18,.3],iron);
  } else if (!shed) {
    g.box([0,h+.24,2.35],[.82,.48,.08],iron);
    if (!light) for (const y of [.08,.23,.38]) g.box([0,h+y,2.42],[.84,.065,.09],trim);
  }
  return {geometry:g.geometry(),w,peak};
}

export function yardBuildings(yards,ground,material,light,pieces,footprints,corners) {
  const groups=new Map();
  for (const row of yards) {
    const [,,,w,,levels,kind]=row, wide=w>=8.4;
    const key=[kind,levels,wide].join(':');
    if (!groups.has(key)) groups.set(key,{...outbuilding(kind,levels,wide,light),rows:[]});
    groups.get(key).rows.push(row);
  }
  const transform=new THREE.Object3D();
  for (const [key,group] of groups) {
    const mesh=new THREE.InstancedMesh(group.geometry,material,group.rows.length);
    mesh.name='context:fair:yards:'+key;
    mesh.receiveShadow=true;
    const records=group.rows.map(([e,n,bearing,w,d,,kind,sheet,street],i)=>{
      const y=ground(e,n);
      transform.position.set(e,y,-n);
      transform.rotation.y=(180-bearing)*Math.PI/180;
      transform.scale.set(w/group.w,1,d/5);
      transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
      const id='yard_1893_'+Math.round(e*100)+'_'+Math.round(-n*100);
      footprints.push({id,pts:corners(e,n,w,d,bearing),top:y+group.peak});
      const use=kind==='brick'?'Brick stable':kind==='frame'?'Frame stable':'Outbuilding';
      return {id,label:use+' · behind '+street,confidence:'reconstructed',
        source_ids:['raymond_whitcomb_jackson_park_1893','sanborn_1895_woodlawn_volume16'],
        note:'Sanborn sheet '+sheet+' shows this rear building in 1895. Its presence in July 1893 is uncertain. The roof, doors and finishes are estimates.'};
    });
    pieces.push({mesh,owner:(_,i)=>records[i]});
  }
}
