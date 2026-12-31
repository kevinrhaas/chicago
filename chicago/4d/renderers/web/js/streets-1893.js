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

/** T-4620: the roadways that leave the terrain box, as one flat mesh on the apron. */
/** T-4620: on Light, past this many metres a street building is drawn as its mass. */
const MASS_FROM_M=380;
/** And past this many it is not drawn, as Light's trees are not (street-canopy.js DISTANT_REACH_M). */
export const MASS_REACH_M=1500;
/** The walls and roof of a far shell: its faces of MASS_FACE_M2 and over. Windows, trim bands
 * and chimneys are smaller, and at this distance on a phone they are under a pixel or two. */
const MASS_FACE_M2=2.4;
function massOf(shell) {
  const position=shell.getAttribute('position'), index=shell.getIndex();
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
  const count=index ? index.count : position.count, at=(i)=>index ? index.getX(i) : i, keep=[];
  for (let i=0;i<count;i+=3) {
    a.fromBufferAttribute(position,at(i));
    b.fromBufferAttribute(position,at(i+1)).sub(a);
    c.fromBufferAttribute(position,at(i+2)).sub(a);
    if (b.cross(c).length()/2>=MASS_FACE_M2/2) keep.push(at(i),at(i+1),at(i+2));
  }
  // The shell's own vertex buffers, with a shorter index.
  const mass=new THREE.BufferGeometry();
  for (const [name,attribute] of Object.entries(shell.attributes)) mass.setAttribute(name,attribute);
  mass.setIndex(keep);
  return mass;
}

function outskirtStreets(beyond,streets,tracks=false) {
  const half=(tracks ? beyond.track_width_m : streets.width_m)/2;
  const y=beyond.ground_m+(tracks ? beyond.track_height_m : Math.max(.08,streets.lift_m ?? 0));
  const position=[], index=[];
  for (const [,e0,n0,e1,n1] of tracks ? beyond.tracks.map((t)=>[null,...t]) : beyond.streets) {
    const length=Math.hypot(e1-e0,n1-n0), x=-(n1-n0)/length*half, z=(e1-e0)/length*half;
    const at=position.length/3;
    position.push(e0+x,y,-n0+z, e0-x,y,-n0-z, e1-x,y,-n1-z, e1+x,y,-n1+z);
    index.push(at,at+1,at+2, at,at+2,at+3);
    if (!tracks) continue;
    // The fill's two banks and its far end, down to the ground.
    const g=beyond.ground_m-.5, top=position.length/3, bank=top+4;
    position.push(e0+x,y,-n0+z, e0-x,y,-n0-z, e1-x,y,-n1-z, e1+x,y,-n1+z);
    position.push(e0+x,g,-n0+z, e0-x,g,-n0-z, e1-x,g,-n1-z, e1+x,g,-n1+z);
    index.push(top,bank,bank+3, top,bank+3,top+3, top+1,top+2,bank+2, top+1,bank+2,bank+1, top+2,top+3,bank+3, top+2,bank+3,bank+2);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    color:tracks ? '#6b6258' : streets.color,roughness:1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));
  mesh.name='context:fair:outskirts:'+(tracks ? 'railway' : 'streets');
  mesh.receiveShadow=true;
  return {mesh,owner:{id:'outskirts_1893_'+(tracks ? 'railway' : 'streets'),
    label:tracks ? 'The Illinois Central beyond the modelled ground' : 'Streets beyond the modelled ground',
    source_ids:beyond.source_ids,confidence:'reconstructed',note:beyond.note}};
}

export function streetFronts(doc,ground,detail,confidence,corners) {
  const light=detail==='light';
  const {neighborhood:plan,background_massing:shops}=doc;
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.91});
  confidence?.patch(material);
  const pieces=[], footprints=[], decks=[], groups=new Map();
  const up=new THREE.Vector3(0,1,0), q=new THREE.Quaternion();
  const p=new THREE.Vector3(), scale=new THREE.Vector3();

  // T-4620: `beyond` rows stand past the terrain box on the level apron, in pattern only.
  function insert(row,beyond=null) {
    const [e,n,angle,kind,variant,w,d,h,face,blueBook,stories,profile='',mapNumber,citation]=row;
    const address=blueBook ?? (citation?mapNumber:null);
    const [width,depth,label]=forms[kind];
    const levels=stories ?? (h>=12?4:h>=9?3:h>=5?2:1);
    const nominal=[0,3.65,7,10.5,13.4][levels];
    const key=[kind,variant,levels,profile].join(':');
    const pts=corners(e,n,w,d,angle);
    const y=beyond ? beyond.ground_m : ground(e,n);
    const {street,sheet,use}=beyond ? {street:face} : plan.faces[face];
    const place=address ? address+' '+street : street;
    // T-4620: an outline read off the 1895 plan by its tint, with no number or name read.
    const read=use==='plan';
    const sources=read ? ['sanborn_1895_woodlawn_volume16']
      : sheet ? ['raymond_whitcomb_jackson_park_1893','sanborn_1895_woodlawn_volume16'] : plan.source_ids;
    if (blueBook) sources.push('chicago_blue_book_1893');
    if (citation) sources.push(citation[0]);
    const record=beyond ? {
      id:'outskirts_1893_'+Math.round(e*100)+'_'+Math.round(-n*100),
      label:label+' · '+place, source_ids:beyond.source_ids, confidence:'reconstructed',
      note:'The town ran on past the ground modelled here. This building stands for the houses of '+street
        +' in pattern only. No record places it.',
    } : {
      id:'neighbor_1893_'+Math.round(e*100)+'_'+Math.round(-n*100),
      label:label+' · '+place, source_ids:sources, confidence:'reconstructed',
      note:read
        ? 'The 1895 Sanborn plan, sheet '+sheet+', draws a '+(profile.startsWith('frame')||kind==='cottage'||kind==='store'?'frame':'brick')
          +' building on this spot. Where it stands and its size follow the plan. Whether it stood in July 1893, its storeys and its front are estimates.'
        : sheet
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
      const shell=distant.geometry();
      groups.set(key,{geo,shell,mass:light ? massOf(shell) : null,walk,rows:[]});
    }
    const group=groups.get(key);
    // Local +Z toward the street. Scale the whole porch with its lot.
    const rot=q.setFromAxisAngle(up,(180-angle)*Math.PI/180);
    const matrix=new THREE.Matrix4().compose(p.set(e,y,-n),rot,scale.set(w/width,h/nominal,d/depth));
    group.rows.push({matrix,record});
    if (beyond) return;
    const footprint={id:record.id,pts,top:y+group.geo.boundingBox.max.y*scale.y};
    if(group.walk) neighborStairs(decks,footprint,matrix,group.walk,depth/2);
    footprints.push(footprint);
  }
  plan.rows.forEach((row)=>insert(row));
  const beyond=plan.outskirts;
  if (beyond) {
    beyond.rows.forEach((row)=>insert(row,beyond));
    const streets=doc.batches.find((b)=>b.id==='streets');
    pieces.push(outskirtStreets(beyond,streets),outskirtStreets(beyond,streets,true));
  }
  yardBuildings(plan.yards,ground,material,light,pieces,footprints,corners);
  const {update:updateFences}=woodlawnFences(plan.fences,ground,light,pieces,confidence);
  const updateVendome=vendomeHotel(doc,ground,confidence,light,pieces,footprints,decks);
  const updateShops=shopFronts(shops,ground,material,light,pieces,footprints,decks);

  // Repartition only on movement. Each pick follows the current instance order.
  const batches=[];
  for (const [key,{geo,shell,mass,rows}] of groups) {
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
    // T-4620: on Light a house past MASS_FROM_M is its walls and roof alone.
    const block=mass ? batch(mass,'mass') : null;
    if (block) block.mesh.count=0;
    batches.push({front,far,block,rows});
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
    updateFences(eye);
    const limit=(light?175:330)**2, massFrom=MASS_FROM_M**2, massReach=MASS_REACH_M**2;
    for (const {front,far,block,rows} of batches) {
      front.mesh.count=far.mesh.count=0;
      if (block) block.mesh.count=0;
      for (const {matrix,record} of rows) {
        p.setFromMatrixPosition(matrix);
        const away=p.distanceToSquared(eye);
        if (block && away>massReach) continue;
        const {mesh,records}=away<limit ? front : block && away>massFrom ? block : far;
        records[mesh.count]=record;
        mesh.setMatrixAt(mesh.count++,matrix);
      }
      for (const {mesh} of block ? [front,far,block] : [front,far]) {
        mesh.visible=mesh.count>0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  return {pieces,footprints,decks,update,west};
}
