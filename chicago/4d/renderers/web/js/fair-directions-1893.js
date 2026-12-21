// SPDX-License-Identifier: GPL-3.0-or-later
// T-4498. See FAIR-DIRECTIONS.md for the difference between the photographed
// boards and the inferred directions along the registered walks.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';
import { boards, pails } from './fair-verges-1893.js';
import { teaBoards } from './tea-boards-1893.js';
import { pointingHand, toiletSign } from './toilet-1893.js';
import { lawnSign } from './lawn-1893.js';
import { WALK_LIFT } from './fair-walks.js';
import { cask1893, vergeBox1893 } from './midway-vessels-1893.js';
import { visitorBoard } from './visitor-board-1893.js';
import { visitorBoards, withVisitorNotes } from './visitor-notes-1893.js';
import { lemonadeStand } from './lemonade-1893.js';
import { wasteBin1893 } from './fair-bins-1893.js';

const guide = 'flinn_1893_official_guide', views = 'official_views_columbian_1893';
const photographs = 'fair_signs_1893';
function record(id, label, note, ...source_ids) {
  return { id, label, note, source_ids, confidence: 'reconstructed' };
}
const directions = record('fair_directions_1893', 'Directions around the fair',
  'The Official Guide promised “ample directions on all sides.” The hands and painted boards follow photographs. These destinations and placements are reconstructed from the paths.', guide, photographs, views);
const service = record('fair_pails_1893', 'Cleaning the grounds',
  'Carts collected sweepings and restaurant refuse each night. These open metal pails suggest how a stand might have gathered its waste. Their design and places are inferred.', 'higinbotham_1898_fair_report');

export const notices = [
  [record('ceylon_tea_boards_1893', 'This way to the tea pavilion',
    'Two notices overlap on the Ceylon lawn in The Dream City. The hand, small price lettering and painted scene are interpretations.', photographs),
    teaBoards, 4738.38, -10691.59, -42.45, 1, 2.2, .17, 1.95],
  [record('midway_services_1893', 'A sign in three languages',
    'Two views along the Midway appear to show opposite faces of the same notice in English, German and French. The sign is reconstructed. The facility itself is not modeled.', photographs),
    toiletSign, 3091, -11090.3, 270.39, 1, .54, .025, 1.5],
  [record('basin_lawn_notice_1893', 'Please keep off the grass',
    'A photograph looking across the basin toward Electricity shows this small tilted board. The exact spot on the lawn and date of installation are uncertain.', photographs),
    lawnSign, 5025.34, -12005.62, 23.675, .72, .39, .055, .72]
];

// Distinct from the inferred service pails. These objects sit on the
// outer pavement in the photographs. Contents and use are unknown.
const box=record('midway_verge_box_1893', 'Planked boxes on the Midway',
  'Two photographs show pale, lidded boxes on dark plinths. Their purpose and exact locations are uncertain.', photographs);
export const vessels = [
  [record('midway_cask_1893', 'Cask opposite the Egyptian temple',
    'A hooped cask stands by a wooden step in a photograph of the temple. Its contents are unknown.', photographs),
    cask1893,3202,-11091,0,.56,.215,.215,.56],
  [box,vergeBox1893,3298.1,-11123.2,179.6,1.18,.335,.335,1.18],
  [box,vergeBox1893,3750.4,-11116.12,179.6,1.18,.335,.335,1.18]
];

// +X is the reader's right, +Z faces the walk. Two short projecting arms
// on the Midway (Official Views 95), a pale square post elsewhere (63).
function fingerboard({quad, light}, left, right, midway) {
  const enamel='#efe7cf', end='#beb392', ink='#262522', metal='#564b3b';
  function wood(x,y,z,w,h,d,paint) {
    const base=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>[x+a*w/2,y,z+b*d/2]);
    const top=base.map(([u,v,t])=>[u,v+h,t]);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(base[i],base[j],top[j],top[i],i%2 ? end : paint);
    }
    quad(...top,paint);
    quad(...base.reverse(),end);
  }
  const post=midway?'#544336':'#ddd4b9';
  wood(0,-.04,-.055,.076,1.79,.076,post);
  wood(0,1.75,-.055,.09,.025,.09,post);
  for(const side of [-1,1]) {
    const text=side<0?left:right, y=side<0?1.605:1.395;
    const width=Math.min(midway ? .96 : 1.13,.069*text.length), span=width+.355;
    const center=midway?side*(span/2-.097):0;
    wood(center,y-.091,0,span,.182,.034,enamel);
    const face=(color,...corners)=>quad(...corners.map(([x,v])=>[x,v,.020]),color);
    lettering(face,text,center-side*.115,y-.053,0,width,.106,ink);
    const pen=(color,...corners)=>face(color,...corners.map(([x,v])=>[x+center,v]));
    pointingHand(pen,ink,side,span/2-.266,y-.068,.00242);
    if(!light) {
      // Head of each fastening above and below the line of writing.
      for(const h of [-.074,.074]) wood(0,y+h-.006,.019,.012,.012,.004,metal);
    }
  }
}

export function createFairDirections({ground, confidence, detail}) {
  const pieces=[], footprints=[], feet=[], light=detail==='light';
  const timber=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,side:THREE.DoubleSide});
  const zinc=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.24,side:THREE.DoubleSide});
  confidence?.patch(timber);
  confidence?.patch(zinc);
  function add(mesh,site,suffix='') {
    mesh.name='context:fair:'+site.id+suffix;
    mesh.castShadow=!light;
    mesh.receiveShadow=true;
    pieces.push({mesh,site});
  }
  function place(id,e,n,angle,w,d,height,lift=0) {
    const y=ground(e,n)+lift, a=angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    const point=([x,h,z])=>[e+x*c+z*s,y+h,-n-x*s+z*c];
    const pts=[[-w,d],[w,d],[w,-d],[-w,-d]].map(([x,z])=>{
      const [u,,v]=point([x,0,z]);
      return [u,-v];
    });
    footprints.push({id,pts,top:y+height});
    return point;
  }
  // One indexed mesh per district. Do not make a draw call per letter or post.
  const groups=new Map();
  for(const [walk,metres,side,e,n,angle,back,onward] of boards) {
    const district=walk[0], midway=district==='m';
    if(!groups.has(district)) groups.set(district,sculpture());
    const g=groups.get(district);
    const point=place('direction_'+walk+'_'+metres,e,n,angle,midway ? 1.22 : .75,.085,1.775);
    const quad=(a,b,c,d,tint)=>g.quad(point(a),point(b),point(c),point(d),tint);
    feet.push([e,n,ground(e,n),.48]);
    fingerboard({quad,light},side===1?back:onward,side===1?onward:back,midway);
  }
  for(const [district,g] of groups) add(new THREE.Mesh(g.geometry(),timber),directions,':'+district);
  function fixture([site,draw,e,n,angle,scale,w,d,h],suffix='',lift=0) {
    const g=sculpture(), p=place(site.id+suffix,e,n,angle,w,d,h,lift);
    if(lift) feet.push([e,n,ground(e,n)+lift,scale*1.5]);
    const point=v=>p(v.map(x=>x*scale));
    draw({light,quad:(a,b,c,d,t)=>g.quad(point(a),point(b),point(c),point(d),t),
      tri:(a,b,c,t)=>g.tri(point(a),point(b),point(c),t)});
    add(new THREE.Mesh(g.geometry(),timber),site,suffix);
  }
  for (const entry of notices) fixture(entry);
  for (const [host,title,sub,,,e,n,angle,side] of visitorBoards) {
    const target = withVisitorNotes({id:host});
    const site = record('visitor_board_'+host, title+' · '+sub,
      target.note+' The board and its placement are inferred.', ...target.source_ids, photographs);
    fixture([site, args=>visitorBoard(args,title,sub,side), e,n,angle,1,.80,.06,1.82]);
  }
  const stand = record('popcorn_lemonade_1893','Popcorn and lemonade',
    'Looking north from the Terminal, a photograph shows the popcorn window open. A shade covers the middle bay and the lemonade window is shuttered. The position, colors, stock and attendant are reconstructed.', views);
  fixture([stand,lemonadeStand,4526,-11977,23,1,2.82,2.82,4.22]);
  vessels.forEach((entry,i)=>fixture(entry,':'+i,WALK_LIFT));
  const g=sculpture();
  wasteBin1893({quad:g.quad,tri:g.tri,light});
  const bins=new THREE.InstancedMesh(g.geometry(),zinc,pails.length);
  pails.forEach(([id,e,n,yaw],i)=>{
    place('pail_'+id,e,n,yaw,.285,.285,.76);
    feet.push([e,n,ground(e,n),1.22]);
    const matrix=new THREE.Matrix4().makeRotationY(yaw*Math.PI/180);
    matrix.scale(new THREE.Vector3(.76,.76,.76)).setPosition(e,ground(e,n),-n);
    bins.setMatrixAt(i,matrix);
  });
  add(bins,service);
  return {pieces,footprints,feet};
}
