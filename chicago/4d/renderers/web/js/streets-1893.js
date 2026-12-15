// The frame house and storey profiles come from the 1871 and Prairie kits.
// Only the local plans and approaches determine where buildings go.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { drawNeighbor, neighborStairs } from './neighbor-1893.js';
import { drawHotel, hotelStairs } from './hotel-1893.js';
import { epworthHotel } from './epworth-1893.js';
import { vendomeHotel } from './vendome-hotel-1893.js';
import { shopFronts } from './gibbs-shops-1893.js';
import { addWestGrounds } from './west-grounds-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const forms = {
  cottage:[7.2,12.6,'Cottage'], house:[7.5,14.5,'House'], flat:[8.2,17,'Flats'],
  hotel:[13.4,21,'Lodging house'], shop:[9,18,'Shops and flats'],
};

export function streetFronts(doc,ground,detail,confidence,corners) {
  const light=detail==='light';
  const {neighborhood:plan,background_massing:shops}=doc;
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.91});
  confidence?.patch(material);
  const pieces=[], footprints=[], decks=[], groups=new Map();
  const up=new THREE.Vector3(0,1,0), q=new THREE.Quaternion();
  const p=new THREE.Vector3(), scale=new THREE.Vector3();

  function insert(row) {
    const [e,n,angle,kind,variant,w,d,h,face,address]=row;
    const [width,depth,label]=forms[kind];
    const levels=h>=12?4:h>=9?3:h>=5?2:1;
    const nominal=[0,3.65,7,10.5,13.4][levels];
    const key=[kind,variant,levels].join(':');
    const pts=corners(e,n,w,d,angle);
    const y=ground(e,n);
    const place=address ? address+' Oglesby Avenue' : plan.faces[face]?.street;
    const record={
      id:'neighbor_1893_'+Math.round(e*100)+'_'+Math.round(-n*100),
      label:label+' · '+place, source_ids:plan.source_ids, confidence:'reconstructed',
      note:address
        ? 'The 1895 insurance plan supplies the approximate footprint on this block. The street number predates Chicago’s renumbering. The appearance in July 1893 is reconstructed.'
        : 'Period records guide the character of this block on '+place+'. The individual lot, height and finish are estimates.',
    };
    if (!groups.has(key)) {
      const shape=sculpture(), distant=sculpture();
      const walk=drawNeighbor(shape,light,kind,width,depth,nominal,variant);
      drawNeighbor(distant,'far',kind,width,depth,nominal,variant);
      const geo=shape.geometry();
      geo.computeBoundingBox();
      groups.set(key,{geo,shell:distant.geometry(),walk,rows:[]});
    }
    const group=groups.get(key);
    // Local +Z toward the street. Scale the whole porch with its lot.
    const rot=q.setFromAxisAngle(up,(180-angle)*Math.PI/180);
    const matrix=new THREE.Matrix4().compose(p.set(e,y,-n),rot,scale.set(w/width,h/nominal,d/depth));
    group.rows.push({matrix,record});
    const footprint={id:record.id,pts,top:y+group.geo.boundingBox.max.y*scale.y};
    if(group.walk) neighborStairs(decks,footprint,matrix,group.walk,depth/2);
    footprints.push(footprint);
  }
  plan.rows.forEach(insert);
  const updateVendome=vendomeHotel(doc,ground,confidence,light,pieces,footprints,decks);
  const updateShops=shopFronts(shops,ground,material,light,pieces,footprints,decks);

  // Repartition only on movement. Each pick follows the current instance order.
  const batches=[];
  for (const [key,{geo,shell,rows}] of groups) {
    function batch(geometry,tier) {
      const mesh=new THREE.InstancedMesh(geometry,material,rows.length);
      mesh.name='context:fair:neighbors:'+key+':'+tier;
      mesh.receiveShadow=true;
      const records=[];
      rows.forEach(({matrix,record},i)=>{mesh.setMatrixAt(i,matrix);records.push(record);});
      mesh.computeBoundingSphere(); // Conservative for either subset.
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pieces.push({mesh,owner:(_,i)=>records[i]});
      return {mesh,records};
    }
    const front=batch(geo,'front'), far=batch(shell,'far');
    far.mesh.count=0;
    batches.push({front,far,rows});
  }
  const epworth=epworthHotel(plan.epworth,ground,material,light,corners);
  pieces.push(epworth.piece);
  footprints.push(epworth.footprint);
  const {hotel}=plan;
  const g=sculpture();
  const cloth=drawHotel(g,light,hotel.parts);
  const building=new THREE.Mesh(g.geometry(),material);
  tagFairCloth(building.geometry,cloth);
  building.name='context:fair:hotel_59th_1893';
  building.receiveShadow=true;
  building.castShadow=!light;
  building.position.y=ground(hotel.parts[0].e,hotel.parts[0].n);
  building.geometry.computeBoundingBox();
  pieces.push({mesh:building,owner:hotel});
  hotel.parts.forEach(({e,n,w,d,bearing_deg},i)=>{
    footprints.push({id:hotel.id+':'+i,pts:corners(e,n,w,d,bearing_deg),
      top:building.position.y+building.geometry.boundingBox.max.y});
    if(i===0) hotelStairs(decks,footprints.at(-1),building.position.y,hotel.parts[0]);
  });

  const west=addWestGrounds(pieces,footprints,ground,material,light);
  const last=new THREE.Vector3(Infinity,Infinity,Infinity);
  function update(camera) {
    const eye=camera.position;
    if (last.distanceToSquared(eye)<16) return;
    last.copy(eye);
    updateShops(eye);
    updateVendome(eye);
    const limit=(light?175:330)**2;
    for (const {front,far,rows} of batches) {
      front.mesh.count=far.mesh.count=0;
      for (const {matrix,record} of rows) {
        p.setFromMatrixPosition(matrix);
        const {mesh,records}=p.distanceToSquared(eye)<limit?front:far;
        records[mesh.count]=record;
        mesh.setMatrixAt(mesh.count++,matrix);
      }
      for (const {mesh} of [front,far]) {
        mesh.visible=mesh.count>0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  return {pieces,footprints,decks,update,west};
}
