// SPDX-License-Identifier: GPL-3.0-or-later
// Illinois Central, looking south from Lake Park Place. Local +x points east.
// Rand McNally view 89 and the April 18 Tribune, see downtown/SOUTH-STATION.md.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { createDowntownTransit } from './downtown-transit-1893.js';
import { lettering } from './fair-signs-1893.js';

const brick='#9d5643', clay='#bd7454', stone='#b09281', light='#d0b59f';
const glass='#334551', sash='#593e31', dark='#322e2a', iron='#394247', slate='#495058';

export function createSouthStation(site,ground,confidence,detail) {
  if(!site) return {pieces:[],footprints:[],decks:[],buildings:0};
  const {id,e,n,frontage_m,depth_m,tower_m,roof_m,shed_length_m,shed_width_m,tracks}=site;
  const half=frontage_m/2, base=ground(e,n), full=detail!=='light';
  const g=sculpture(), {box,quad,tri,rod}=g;
  const footprints=[],pieces=[],decks=[];
  function rect(x0,x1,z0,z1) {
    return [[e+x0,n-z0],[e+x1,n-z0],[e+x1,n-z1],[e+x0,n-z1]];
  }
  function wall(x0,x1,z0,z1,height) {
    footprints.push({id:id+':'+footprints.length,top:base+height,
      pts:rect(x0,x1,z0,z1)});
  }
  function block(x0,x1,z0,z1,y0,y1,tint) {
    box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[x1-x0,y1-y0,z1-z0],tint);
  }
  function hip(x,z,w,d,y,top,ridge=0) {
    const a=[x-w/2,y,z-d/2], b=[x+w/2,y,z-d/2], c=[x+w/2,y,z+d/2], k=[x-w/2,y,z+d/2];
    const l=[x,top,z-ridge/2],r=[x,top,z+ridge/2];
    tri(a,b,l,slate); tri(c,k,r,slate);
    if(ridge) {quad(b,c,r,l,slate);quad(k,a,l,r,slate);}
    else {tri(b,c,r,slate);tri(k,a,l,slate);}
    box([x,y,z],[w,.45,d],dark);
  }
  // Stone voussoirs and intrados. Fill only the spandrels of the street arch.
  function arch(x,y,z,r,t,depth,passage=false) {
    const count=full?20:10;
    for(let i=0;i<count;i++) {
      const p=(j,radius,dz=0)=>[x+radius*Math.cos(j*Math.PI/count),
        y+radius*Math.sin(j*Math.PI/count),z+dz];
      const a=p(i,r),b=p(i+1,r),c=p(i+1,r+t),d=p(i,r+t);
      quad(a,b,c,d,i%2?stone:light);
      quad(a,p(i,r,depth),p(i+1,r,depth),b,stone);
      if(passage) {
        quad(c,d,[d[0],10.6,z],[c[0],10.6,z],stone);
        quad(p(i,r,depth),p(i+1,r,depth),[b[0],10.6,z+depth],[a[0],10.6,z+depth],stone);
      } else {
        tri([x,y,z+.035],p(i,r,.035),p(i+1,r,.035),glass);
      }
    }
  }
  function window(x,y,z,w,h,side=0) {
    // side ±1 denotes an east or west wall.
    const bar=(u,v,out,width,height,depth,color)=>{
      if(side)box([x+side*out,y+v,z+u],[depth,height,width],color);
      else box([x+u,y+v,z-out],[width,height,depth],color);
    };
    bar(0,0,.048,w,h,.12,glass);
    bar(0,-h/2,.14,w+.24,.18,.34,stone);
    if(full) {
      bar(0,0,.14,.08,h,.09,sash);
      bar(0,h*.16,.14,w,.09,.09,sash);
      bar(0,h/2,.13,w+.22,.14,.32,clay);
    }
  }

  // Three great window arches. The carriage portal occupies the two west
  // bays at grade. Its walk ends at the recessed ticket-room doors.
  const west=-half, east=-7, tx=-12.4, portal=-24;
  block(west-.8,half,-9,10,-.08,.032,'#a18e71');
  block(west-.8,east,depth_m,78,-.08,.032,'#99876e');
  block(west,east,0,depth_m,10.6,38.5,brick);
  block(west,portal-5.2,-.2,depth_m,-.35,10.6,stone);
  block(portal+5.2,east,-.2,depth_m,-.35,10.6,stone);
  block(portal-5.2,portal+5.2,10,depth_m,-.35,10.6,stone);
  wall(west,portal-5.2,-.2,10,roof_m);
  wall(portal+5.2,east,-.2,10,tower_m);
  wall(west,east,10,depth_m,roof_m);
  arch(portal,3.9,-.34,5.2,1.05,10.34,true);
  block(portal-5.2,portal+5.2,0,10,10.55,10.62,stone);
  for(const sign of [-1,1]) {
    box([portal+sign*5.72,1.95,-.22],[1.05,3.9,.26],light);
    for(let j=1;j<5;j++)box([portal+sign*5.72,j*.8,-.38],[1.09,.08,.08],stone);
    box([portal+sign*1.4,2.12,9.9],[2.78,4.35,.25],sash);
    for(const dx of [-.64,.64])box([portal+sign*1.4+dx,2.8,9.73],[1.14,2.26,.12],glass);
  }
  // Granite courses taper into the arch. Keep the walk clear at grade.
  for(let i=1;i<12;i++) {
    const y=i*.86, gap=Math.sqrt(Math.max(0,6.25**2-Math.max(0,y-3.9)**2));
    block(west,portal-gap,-.24,0,y-.022,y+.022,'#8b7062');
    block(portal+gap,east,-.24,0,y-.022,y+.022,'#8b7062');
  }
  for(const x of [-16.26,-12.56,-8.86])window(x,5.85,-.21,2.44,2.9);
  for(const y of [10.6,13.7,34,38.35])block(west-.22,east+.22,-.47,depth_m+.22,y-.21,y+.14,clay);
  for(let i=0;i<6;i++)window(-30.05+3.85*i,12.12,-.23,2.3,1.66);
  for(const x of [-28,-20,tx]) {
    arch(x,30.5,-.57,3.03,.58,.57);
    for(const side of [-1,1])box([x+side*3.32,22.22,-.25],[.58,16.56,.62],stone);
    for(let j=0;j<4;j++)for(const dx of [-1.91,0,1.91])window(x+dx,16.12+4.08*j,0,1.74,3.13);
    for(const dx of [-1.4,1.4])box([x+dx,31.75,-.61],[.13,2.6,.12],sash);
    for(const dx of [-1.8,0,1.8]) {
      window(x+dx,35.74,0,1.25,1.91);
      arch(x+dx,36.7,-.25,.63,.18,.25);
    }
  }
  for(let i=0;i<12;i++)for(let j=0;j<8;j++) {
    const z=2.53+4.42*i,y=4+4.36*j;
    window(west,y,z,1.82,2.7,-1);
    if(z>10 && y>18)window(east,y,z,1.82,2.7,1);
  }
  for(let i=0;i<6;i++)for(let j=0;j<8;j++) {
    const x=-30.05+4.12*i, y=4+4.36*j;
    box([x,y,depth_m+.05],[1.93,2.55,.12],glass);
    box([x,y-1.28,depth_m+.16],[2.22,.18,.34],stone);
  }
  hip(-20,depth_m/2,25.4,depth_m+.4,38.65,roof_m,depth_m-25);
  box([-29.4,39.4,9],[1.6,9,1.52],brick);
  box([-29.4,44,9],[1.88,.4,1.8],clay);

  // The Tribune reports the clock as forthcoming. Keep the seat for a
  // dial, without an illuminated face or hands assigning a departure.
  const tw=10.4, tz=4.9;
  box([tx,46.8,tz],[tw,21,tw],brick);
  for(const y of [39.4,48.7,50.2,56.8,57.5])box([tx,y,tz],[tw+.6,.42,tw+.6],clay);
  for(const sx of [-1,1])for(const sz of [-1,1]) {
    const x=tx+4.88*sx,z=tz+4.88*sz;
    box([x,47.7,z],[1.06,20,1.06],stone);
    rod([x,57.7,z],[x,60.85,z],.84,.03,slate,8);
  }
  for(const [dx,dz] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    const p=(d,y,o)=>[tx+dx*d-dz*o,y,tz+dz*d+dx*o];
    rod(p(5.18,53.52,0),p(5.48,53.52,0),2.2,2.2,stone,28);
    rod(p(5.48,53.52,0),p(5.55,53.52,0),1.92,1.92,'#665246',28);
    for(const offset of [-2.55,-.85,.85,2.55]) {
      box(p(5.24,44.06,offset),dx?[.18,6.81,1.08]:[1.08,6.81,.18],glass);
      if(full)for(let j=0;j<4;j++)box(p(5.37,41.52+j*1.63,offset),dx?[.18,.19,1.21]:[1.21,.19,.18],clay);
    }
  }
  hip(tx,tz,11.1,11.1,57.86,tower_m);

  // Low wing bridging the trains. The waiting room turns toward Lake
  // Michigan in an east-facing arched bay with a gridded glass wall.
  block(east,half,0,depth_m,6.4,14,brick);
  for(let i=0;i<12;i++)window(-5.18+3.19*i,10.38,-.12,2.1,4.65);
  block(east,half+.4,-.4,depth_m,6.08,6.55,light);
  for(let j=0;j<3;j++) {
    const x=19.2+j*5.12;
    arch(x,11.3,-.52,2.12,.42,.52);
  }
  block(17,half,-.15,16,14,17.65,brick);
  for(let j=0;j<6;j++)window(18.48+j*2.47,15.66,-.15,1.37,1.96);
  hip(24.7,7.9,16.13,16.9,17.6,23.3);
  // Gable facing east.
  for(const sign of [-1,1]) {
    const edge=32+sign*21.8;
    quad([east,14,edge],[east,27,32],[half,27,32],[half,14,edge],slate);
    tri([half,14,edge],[half,27,32],[half,14,32],brick);
  }
  hip(5.1,5.65,24.2,12,14,18.3);
  for(let j=0;j<13;j++)window(half,9.84,2.16+j*4.07,2.34,4.12,1);
  for(let j=0;j<5;j++)window(half,15.66,1.56+j*2.97,1.37,1.96,1);
  // The photograph from the tracks shows a glazed lunette over the bay.
  for(let j=0;j<20;j++) {
    const p=(i,r)=>[half+.22,13.3+.59*r*Math.sin(i*Math.PI/20),32+r*Math.cos(i*Math.PI/20)];
    tri([half+.22,13.3,32],p(j,13.92),p(j+1,13.92),glass);
    quad(p(j,13.92),p(j,14.35),p(j+1,14.35),p(j+1,13.92),dark);
    if(j%2===0)rod([half+.29,13.3,32],p(j,13.92),.08,.08,iron,5,false);
  }
  const bay=half+7.62;
  block(half,bay,24.38,39.62,6.4,15.5,brick);
  for(let j=0;j<6;j++)window(bay,10.82,25.83+j*2.47,2.15,6.23,1);
  for(const z of [25,39]) {
    box([bay-.5,3.26,z],[1.06,6.76,1.06],stone);
    wall(bay-1,bay,z-.54,z+.54,6.5);
  }
  block(half-.1,bay+.4,24.1,39.9,15.35,15.88,slate);

  // Eight tracks in pairs below a steel train shed. The north ends
  // stop beneath the hall with an apron in front of the buffers.
  const westRail=-6.35, shedEnd=depth_m+shed_length_m, pitch=shed_width_m/tracks;
  const trackEnd=shedEnd+26;
  block(westRail,westRail+shed_width_m,2,trackEnd,-.08,.052,'#786e5f');
  const glassRoof=sculpture(), ridge=westRail+shed_width_m/2;
  const roofs=full?22:11, eave=9.6;
  const roofRows=[[-shed_width_m/2,eave],[-5,14.2],[-5,16],[0,17.25],[5,16],[5,14.2],[shed_width_m/2,eave]];
  const beam=(a,b,r)=>rod(a,b,r,r,iron,5,false);
  for(let j=0;j<=roofs;j++) {
    const z=depth_m+shed_length_m*j/roofs, next=z+shed_length_m/roofs;
    for(const x of [westRail,westRail+shed_width_m]) {
      box([x,eave/2,z],[.31,eave+.25,.31],iron);
      box([x,.49,z],[.55,1,.55],stone);
      wall(x-.28,x+.28,z-.28,z+.28,eave);
      if(j<roofs) {
        // Upper rows of side lights between the iron posts.
        block(x-.12,x+.12,z,next,6.53,7.04,iron);
        block(x-.12,x+.12,z,next,8.71,eave+.16,iron);
        glassRoof.quad([x,7.04,z],[x,7.04,next],[x,8.71,next],[x,8.71,z],'#8fa9b0');
        if(full)for(let k=1;k<5;k++)box([x,7.87,z+(next-z)*k/5],[.13,1.69,.12],iron);
      }
    }
    if(j)beam([westRail,eave,z],[westRail+shed_width_m,eave,z],.12);
    for(let k=1;k<roofRows.length;k++) {
      const [ax,ay]=roofRows[k-1], [bx,by]=roofRows[k];
      const a=[ridge+ax,ay,z], b=[ridge+bx,by,z];
      beam(a,b,.16);
      if(j===roofs) continue;
      const glassPanel=k>=2 && k<=5 || j%3===1;
      (glassPanel?glassRoof:g).quad(a,b,[b[0],by,next],[a[0],ay,next],glassPanel?'#8fa9b0':slate);
      beam(a,[a[0],ay,next],.09);
    }
    if(j)for(const s of [-1,1]) {
      beam([ridge+s*5,14,z],[ridge+s*12,eave,z],.086);
      beam([ridge+s*5,14,z],[ridge,eave,z],.086);
      if(full)beam([ridge+s*5,14,z],[ridge+s*5,eave,z],.085);
    }
  }
  for(let j=0;j<tracks;j++) {
    const x=westRail+(j+.5)*pitch;
    for(const side of [-1,1])box([x+side*.752,.156,(trackEnd+3)/2],[.069,.068,trackEnd-3],'#959897');
    for(let z=3;z<trackEnd-.22;z+=full ? .79 : 1.6) {
      quad([x-1.29,.119,z],[x+1.29,.119,z],[x+1.29,.119,z+.22],[x-1.29,.119,z+.22],sash);
    }
    box([x,.66,3.2],[2.6,.4,.36],dark);
    wall(x-1.3,x+1.3,3,3.4,.86);
    if(j%2===0) {
      const px=x+pitch/2;
      block(px-1.28,px+1.28,4,shedEnd,-.1,.198,stone);
      decks.push({id:id+':platform:'+j/2,kind:'platform',y:base+.198,pts:rect(px-1.28,px+1.28,4,shedEnd)});
      for(const z of [11,31,51]) {
        box([px,3.31,z],[.29,6.58,.32],iron);
        wall(px-.15,px+.15,z-.16,z+.16,6.4);
      }
      for(const side of [-1,1])box([px+side*1.23,.206,(4+shedEnd)/2],[.1,.025,shedEnd-4],light);
    }
  }

  // The opening account places three iron flights off a common south
  // balcony. Here they land between track pairs, leaving rail clearance
  // underneath. Restrict the railings to the level of each walking surface.
  const level=6.55, edge=depth_m+3.6, rise=(level-.198)/35, run=.31;
  const fence=(x,z,x1,z1)=>({a:[e+x,n-z],b:[e+x1,n-z1]});
  function surface(kind,x0,x1,z0,z1,h,walls) {
    const deck={id:id+':'+kind+':'+decks.length,kind,pts:rect(x0,x1,z0,z1),
      y:base+h,noFall:true,allowUnder:true};
    decks.push(deck);
    footprints.push({id:deck.id,pts:deck.pts,top:deck.y+1.05,walls,guardDeck:deck});
  }
  block(westRail,half,depth_m,edge,level-.32,level,iron);
  const barriers=[fence(westRail,depth_m,half,depth_m)];
  function guard(x,z,x1,z1) {
    barriers.push(fence(x,z,x1,z1));
    beam([x,level+1,z],[x1,level+1,z1],.06);
    const posts=Math.ceil(Math.hypot(x1-x,z1-z)/.91);
    for(let i=0;i<=posts;i++) {
      box([x+(x1-x)*i/posts,level+.5,z+(z1-z)*i/posts],[.07,1,.07],iron);
    }
  }
  guard(westRail,depth_m,westRail,edge);
  guard(half,depth_m,half,edge);
  let last=westRail;
  for(const track of [1,3,5]) {
    const x=westRail+pitch*track;
    guard(last,edge,x-1.2,edge);
    last=x+1.2;
    box([x,level+3.86,depth_m+.21],[3.78,.22,.46],stone);
    box([x,level+1.85,depth_m+.06],[3.12,3.7,.23],sash);
    for(const sign of [-1,1]) {
      box([x+sign*1.66,level+1.86,depth_m+.13],[.21,3.74,.36],stone);
      box([x+sign*.73,level+2.25,depth_m+.21],[1.28,2.5,.12],glass);
      const side=x+sign*1.2;
      for(const h of [-.17,1])beam([side,level+h,edge],[side,.198+h,edge+34*run],h<0?.112:.06);
    }
    for(let j=0;j<34;j++) {
      const z=edge+j*run,h=level-(j+1)*rise;
      block(x-1.2,x+1.2,z,z+run,h-rise,h,iron);
      box([x,h-.022,z+run-.02],[2.38,.05,.051],stone);
      if(j%2===0)for(const sign of [-1,1])box([x+sign*1.2,h+.49,z],[.06,1.25,.06],iron);
      surface('step',x-1.2,x+1.2,z,z+run,h,[fence(x-1.2,z,x-1.2,z+run),fence(x+1.2,z,x+1.2,z+run)]);
    }
  }
  guard(last,edge,half,edge);
  surface('balcony',westRail,half,depth_m,edge,level,barriers);

  // Three detached express and baggage houses south of Twelfth.
  for(let j=0;j<3;j++) {
    const x=-19,z=117+j*49, h=j===2?6.3:9.6;
    box([x,h/2-.13,z],[16,h+.26,42],brick);
    hip(x,z,16.6,42.6,h,h+4.7,26);
    wall(x-8,x+8,z-21,z+21,h+4.7);
    for(let k=0;k<7;k++)for(const sign of [-1,1]) {
      const at=z-17.4+k*5.8;
      box([x+8*sign,2,at],[.2,4,3.7],sash);
      box([x+8*sign,4.14,at],[.55,.29,4.24],stone);
      if(j<2)window(x+8*sign,7.2,at,1.86,2.1,sign);
    }
  }

  // Lettering on the north face reads east to west.
  box([2.12,7.25,-.47],[17.21,1.35,.18],dark);
  lettering((tint,...points)=>quad(...points.map(([x,y,z])=>[2.12-x,y,z]),tint),
            'ILLINOIS CENTRAL',0,6.87,-.58,16,.78,'#dfc98a','roman');
  function add(mesh,name,glazed) {
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
      roughness:glazed ? .24 : .8,transparent:glazed,opacity:glazed ? .55 : 1,depthWrite:!glazed});
    confidence?.patch(mat);
    const piece=new THREE.Mesh(mesh.geometry(),mat);
    piece.name=name;
    piece.position.set(e,base,-n);
    piece.castShadow=piece.receiveShadow=full&&!glazed;
    pieces.push({piece,pick:()=>site});
  }
  add(g,'1893:'+id,false);
  add(glassRoof,'1893:'+id+':glazing',true);

  // Continue the same representative track gauge and ballast from Lake
  // Park, away from the dead ends and station platforms.
  const through=createDowntownTransit([{...site,id:id+':through',kind:'rail'}],ground,confidence,detail);
  for(const {piece} of through.pieces)pieces.push({piece,pick:()=>site});
  return {pieces,footprints,decks,buildings:4};
}
