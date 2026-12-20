// The frame house and storey profiles come from the 1871 and Prairie kits.
// Only the local plans and approaches determine where buildings go.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { yardBuildings } from './woodlawn-yards-1893.js';
import { woodlawnFences } from './woodlawn-fences-1893.js';
import { drawNeighbor, neighborStairs } from './neighbor-1893.js';
import { drawHotel, hotelApproach } from './hotel-1893.js';
import { ingramHotel } from './ingram-hotel-1893.js';
import { worldsInn } from './worlds-inn-1893.js';
import { thomasHotel } from './thomas-hotel-1893.js';
import { epworthHotel } from './epworth-1893.js';
import { vendomeHotel } from './vendome-hotel-1893.js';
import { shopFronts } from './gibbs-shops-1893.js';
import { addWestGrounds } from './west-grounds-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const forms = {
  cottage:[7.2,12.6,'Cottage'], house:[7.5,14.5,'House'], flat:[8.2,17,'Flats'],
  store:[7.5,18,'Store'], hotel:[13.4,21,'Lodging house'], shop:[9,18,'Shops and flats'],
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
    const [e,n,angle,kind,variant,w,d,h,face,blueBook,stories,profile='',mapNumber,citation]=row;
    const address=blueBook ?? (citation?mapNumber:null);
    const [width,depth,label]=forms[kind];
    const levels=stories ?? (h>=12?4:h>=9?3:h>=5?2:1);
    const nominal=[0,3.65,7,10.5,13.4][levels];
    const key=[kind,variant,levels,profile].join(':');
    const pts=corners(e,n,w,d,angle);
    const y=ground(e,n);
    const {street,sheet}=plan.faces[face];
    const place=address ? address+' '+street : street;
    const sources=sheet ? ['raymond_whitcomb_jackson_park_1893','sanborn_1895_woodlawn_volume16'] : plan.source_ids;
    if (blueBook) sources.push('chicago_blue_book_1893');
    if (citation) sources.push(citation[0]);
    const record={
      id:'neighbor_1893_'+Math.round(e*100)+'_'+Math.round(-n*100),
      label:label+' · '+place, source_ids:sources, confidence:'reconstructed',
      note:sheet
        ? (citation ? 'This address appears in the '+citation[1]+'. The building present in July 1893 is uncertain. '
          : blueBook ? 'This address appears in the 1893 Chicago Blue Book. '
          : 'The 1895 map gives '+mapNumber+' '+street+'. Its presence in July 1893 is uncertain. ')
          +'The footprint and storeys follow the later Sanborn plan, sheet '+sheet+'. The exterior and setbacks are estimates.'
        : 'Period records guide the character of this block on '+place+'. The individual lot, height and finish are estimates.',
    };
    if (!groups.has(key)) {
      const shape=sculpture(), distant=sculpture();
      const walk=drawNeighbor(shape,light,kind,width,depth,nominal,variant,profile);
      drawNeighbor(distant,'far',kind,width,depth,nominal,variant,profile);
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
  yardBuildings(plan.yards,ground,material,light,pieces,footprints,corners);
  woodlawnFences(plan.fences,ground,light,pieces,confidence);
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
  for (const [build,site] of [
    [epworthHotel,plan.epworth],[ingramHotel,plan.ingram],
    [thomasHotel,plan.thomas],[worldsInn,plan.worlds_inn],
  ]) {
    const {piece,footprint}=build(site,ground,material,light,corners,decks);
    pieces.push(piece);
    footprints.push(footprint);
  }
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
    hotelApproach(decks,footprints.at(-1),building.position.y,i,hotel.parts);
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
