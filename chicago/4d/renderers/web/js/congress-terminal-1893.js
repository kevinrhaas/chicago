// SPDX-License-Identifier: GPL-3.0-or-later
// The 1892 Tribune view looks southeast into the stub. The track runs
// south (+z), with the ticket stairs in the building on its east (+x).
import * as THREE from 'three';
import { alleyTrain } from './alley-train-1893.js';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';

export function createCongressTerminal(site, ground, confidence, detail) {
  const pieces=[], footprints=[], decks=[];
  if (!site) return {pieces,footprints,decks,buildings:0};
  const full=detail!=='light';
  const {e,n,id,floor_m:floor,length_m:length,platform_m:end}=site;
  const base=ground(e,n);
  const {box,quad,rod,geometry}=sculpture();
  const iron='#343b3b', green='#36514d', rail='#73726c', board='#af8961';
  const trim='#dfcdab', glass='#39494d', oak='#62432d', red='#8c5342', brass='#eabf75';
  const rect=(x0,x1,z0,z1)=>[[e+x0,n-z0],[e+x1,n-z0],[e+x1,n-z1],[e+x0,n-z1]];
  function wall(x0,x1,z0,z1,top) {
    footprints.push({id:id+':'+footprints.length,pts:rect(x0,x1,z0,z1),top:base+top});
  }
  function deck(x0,x1,z0,z1,y,kind) {
    decks.push({id:id+':'+kind+':'+decks.length,pts:rect(x0,x1,z0,z1),y:base+y,kind,noFall:true});
  }
  const beam=(a,b,r=.065,color=iron)=>rod(a,b,r,r,color,6);
  function sign(x,y,z,w,h,text) {
    box([x,y,z],[w+.15,h+.13,.14],oak);
    box([x,y,z-.08],[w,h,.05],green);
    // Congress faces north. East is to the reader's left from the street.
    const front=([u,v,w])=>[x-u,v,w];
    lettering((color,...points)=>quad(...points.map(front),color),text,0,y-h*.28,z-.116,
      w-.42,h*.56,brass,'roman');
  }

  // A single terminal track. Keep the rails clear of the Congress street band.
  const bed=floor-1.18;
  for(const x of [-1.46,1.46,4.47]) {
    box([x,bed-.42,length/2],[.18,.84,length],iron);
    for(const y of [bed-.8,bed]) box([x,y,length/2],[.33,.09,length],green);
  }
  for(let z=.32;z<length;z+=9.38) {
    box([1.5,bed-.78,z],[6.58,.57,.36],green);
    for(const [x,s] of [[-1.46,1],[4.47,-1]]) {
      const g=ground(e+x,n-z)-base-.12, top=bed-.6;
      box([x,(g+top)/2,z],[.23,top-g,.24],iron);
      box([x,g+.32,z],[.53,.64,.54],'#867c70');
      box([x,top-.44,z],[.42,.25,.44],green);
      beam([x,top-1.56,z],[x+s*1.45,top-.28,z],.1);
      if(full) {
        for(const side of [-1,1]) box([x+side*.13,(g+top)/2,z],[.054,top-g,.32],green);
      }
      // The east posts support the walking surface from below. The deck
      // already guards its perimeter against entry at ground level.
      if(s===1 || z>end) wall(x-.26,x+.26,z-.26,z+.26,top);
    }
  }
  for(let z=.29;z<length;z+=full?.64:1.1) {
    box([0,bed+.12,z],[2.69,.18,.21],'#634e40');
    if (full && z<end) box([3.1,floor+.006,z],[3.01,.014,.025],oak);
  }
  for(const x of [-.718,.718]) {
    box([x,bed+.29,length/2],[.087,.16,length],iron);
    box([x,bed+.39,length/2],[.095,.05,length],rail);
  }
  box([1.46,bed-.14,.12],[6.58,1.04,.21],green);
  for(let x=-1.7;x<4.8;x+=.68) box([x,bed-.14,0],[.08,1.03,.09],iron);
  for(const x of [-.76,.76]) beam([x,bed+1.02,.45],[x,bed+.3,1.54],.095);
  box([0,bed+.94,.38],[2.6,.36,.36],'#803628');

  // Horizontal end rails above the deep, stiffened fascia in the Tribune view.
  for(const x of [-1.46,-.73,0,.73,1.46])box([x,bed+.71,.062],[.067,1.22,.078],iron);
  for(const y of [.52,.8,1.08,1.32])box([0,bed+y,.062],[3,.053,.066],iron);

  // Wood side platform and its humped roof. The east rail breaks for the stair.
  box([3.13,floor-.19,end/2],[3.26,.38,end],board);
  box([1.61,floor-.066,end/2],[.21,.15,end],trim);
  for(const x of [1.65,3.17,4.52]) box([x,floor-.74,end/2],[.17,.78,end],green);
  deck(1.5,4.76,0,end,floor,'platform');
  for(const [a,b] of [[0,6.8],[9.8,end]]) {
    for(let z=a;z<b;z+=full?1.35:2.7) box([4.66,floor+.51,z],[.065,1.02,.065],iron);
    for(const y of [.45,1]) box([4.66,floor+y,(a+b)/2],[.075,.075,b-a],green);
    wall(4.61,4.76,a,b,floor+1.07);
  }
  for(const z of [.07,end-.07]) {
    for(let x=1.58;x<4.75;x+=.36) box([x,floor+.52,z],[.045,1.04,.045],iron);
    for(const y of [.39,1.05]) box([3.13,floor+y,z],[3.26,.085,.1],green);
    wall(1.5,4.76,z-.05,z+.05,floor+1.1);
  }
  const curve=(i,z)=>[3.1-1.92*Math.cos(i*Math.PI/10),floor+2.77+.79*Math.sin(i*Math.PI/10),z];
  for(let i=0;i<10;i++) {
    quad(curve(i,.9),curve(i,end-2),curve(i+1,end-2),curve(i+1,.9),'#496564');
    if(full) beam(curve(i,.9),curve(i,end-2),.031,green);
  }
  for(let z=1.15;z<end-1;z+=6.5) {
    for(let i=0;i<10;i++) beam(curve(i,z),curve(i+1,z),.055,trim);
    box([3.1,floor+2.78,z],[3.94,.13,.13],green);
    if(z>6.8 && z<9.8) continue;
    for(const [x,s] of [[1.86,1],[4.33,-1]]) {
      box([x,floor+1.41,z],[.103,2.82,.103],green);
      beam([x,floor+2.04,z],[x+s*.71,floor+2.77,z],.049,trim);
      wall(x-.06,x+.06,z-.06,z+.06,floor+2.8);
    }
  }
  sign(3.1,floor+2.49,.87,3.65,.51,'CONGRESS');

  // First flight south to a second-level ticket window, then right (west)
  // to the platform. Each walk surface uses the same edges as its tread.
  const landing=3.42;
  for(let i=0;i<19;i++) {
    const z=1.1+i*.3, h=.18*(i+1);
    box([11.66,h/2-.07,z+.15],[3.6,h+.14,.3],oak);
    box([11.66,h-.03,z+.14],[3.6,.06,.32],board);
    deck(9.86,13.46,z,z+.3,h,'step');
  }
  box([11.66,landing/2-.07,8.45],[3.6,landing+.14,3.3],oak);
  deck(9.86,13.46,6.8,10.1,landing,'landing');
  for(let i=0;i<17;i++) {
    const x=9.86-i*.3, h=landing+.18*(i+1);
    box([x-.15,h/2-.07,8.3],[.3,h+.14,3],oak);
    box([x-.14,h-.03,8.3],[.32,.06,3],board);
    deck(x-.3,x,6.8,9.8,h,'step');
  }
  for(const x of [9.91,13.41]) beam([x,1.09,1.1],[x,4.4,6.8],.059,oak);
  for(const z of [6.86,9.74]) {
    beam([9.85,4.44,z],[4.76,7.47,z],.056,oak);
    for(let i=0;i<=16;i+=2) box([9.71-i*.3,landing+.64+.18*i,z],[.056,.94,.056],trim);
  }
  sign(11.66,5.69,10.02,3.27,.6,'TICKETS   5¢');
  box([11.66,4.52,10.07],[2.14,1.72,.14],oak);
  box([11.66,4.81,9.98],[1.74,1.04,.06],glass);
  for(let x=10.9;x<12.53;x+=.19) box([x,4.81,9.933],[.03,1.04,.04],brass);
  box([11.66,4.26,9.89],[2.36,.12,.5],board);

  // Adjoining masonry fronts. The openings at street level and on the
  // west wall of the station block remain clear from the stair to the deck.
  function mass(a,b,c,d,h,color) {
    box([(a+b)/2,(h-.24)/2,(c+d)/2],[b-a,h+.24,d-c],color);
    wall(a,b,c,d,h);
  }
  mass(-16.5,-2.39,.6,22,12.15,red);
  mass(4.76,9.86,.6,6.8,10.91,'#c59970');
  mass(4.76,9.86,9.8,10.1,10.91,'#c59970');
  mass(4.76,13.46,10.1,19,10.91,'#c59970');
  mass(13.46,20.44,.6,19,10.91,'#c59970');
  box([11.66,8.44,.97],[3.6,4.94,.74],'#c59970');
  box([12.6,10.94,9.8],[15.68,.23,18.4],iron);
  box([7.31,10.19,8.3],[5.1,1.44,3],'#c59970');
  for(const x of [9.45,13.87]) {
    box([x,3.35,.52],[.18,6.7,.22],oak);
    box([x,.59,.44],[.33,1.18,.37],trim);
    box([x,5.31,.38],[.39,.17,.51],trim);
  }
  box([11.66,5.68,.62],[3.6,.61,.21],glass);
  for(let i=-3;i<=3;i++)box([11.66+i*.57,5.68,.49],[.06,.61,.08],oak);
  box([11.66,6.04,.45],[4.77,.16,.52],trim);
  for(const x of [10.89,12.43]) {
    box([x,8.68,.49],[1.29,2.25,.24],trim);
    box([x,8.68,.32],[1.07,2,.13],glass);
    box([x,8.68,.24],[1.1,.09,.06],oak);
  }
  sign(11.66,4.85,.45,5.56,.91,'ALLEY ELEVATED');
  sign(11.66,4.06,.5,4.25,.55,'JACKSON PARK');
  for(const [a,b,h] of [[-16.5,-2.39,12.15],[4.76,20.44,10.91]]) {
    const w=b-a, mid=(a+b)/2;
    for(const y of [h-.44,h-.09,h+.19]) box([mid,y,.44],[w+.16,.16,.58],trim);
    const bays=a<0?6:7;
    for(let j=0;j<bays;j++) {
      const x=a+(j+.5)*w/bays;
      const overStair=a>0 && x>9.1 && x<14.16;
      if(a<0) {
        box([x,1.03,.54],[1.17,1.94,.16],oak);
        box([x,1.03,.43],[.97,1.78,.08],glass);
        box([x,2.06,.45],[1.36,.17,.38],trim);
        box([x,1.03,.35],[.074,1.8,.09],oak);
      } else if(!overStair) {
        box([x,1.89,.52],[1.97,3.73,.19],oak);
        box([x,1.98,.39],[1.77,3.04,.1],glass);
        box([x,3.02,.31],[1.85,.13,.1],board);
        box([x,3.87,.34],[2.23,.17,.38],trim);
        box([x,.24,.29],[1.95,.45,.36],trim);
        if(full) box([x,1.76,.28],[.077,2.59,.1],board);
      }
      for(const y of [5.48,h-2.22]) {
        if(overStair) continue;
        box([x,y,.51],[1.21,2.16,.22],trim);
        box([x,y,.36],[.99,1.94,.086],glass);
        box([x,y,.29],[1,.062,.065],oak);
        box([x,y-1.11,.38],[1.4,.15,.51],trim);
        if(a<0) {
          for(const s of [-1,1])beam([x+.71*s,y+1.14,.26],[x,y+1.47,.26],.09,trim);
        }
        if(full) {
          box([x,y,.3],[.063,1.96,.067],oak);
          box([x,y+1.16,.36],[1.43,.14,.54],trim);
        }
      }
    }
  }
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84,side:THREE.DoubleSide});
  confidence?.patch(material);
  const piece=new THREE.Mesh(geometry(),material);
  piece.name='1893:'+id;
  piece.position.set(e,base,-n);
  piece.castShadow=piece.receiveShadow=full;
  pieces.push({piece,pick:()=>site});
  if(site.train) {
    const train=new THREE.Mesh(alleyTrain(site.train,full),material);
    train.name=piece.name+':train';
    train.position.set(e,base+bed+.415,-n);
    train.castShadow=train.receiveShadow=full;
    pieces.push({piece:train,pick:()=>site});
  }
  return {pieces,footprints,decks,buildings:2};
}
