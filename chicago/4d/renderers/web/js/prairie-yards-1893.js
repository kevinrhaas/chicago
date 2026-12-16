// SPDX-License-Identifier: GPL-3.0-or-later
// T-4342. The K12 alley socket is at grade midway across the door wall.
// +Z looks into the lane. The earlier atlas controls each individual plan.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpture } from './basin-mesh.js';

const slate='#535656', iron='#363531', limestone='#c3ab8a', glass='#3b4544';

function alley({pts:[nw,sw,se,ne]}, ground, full) {
  const {quad,geometry}=sculpture();
  // Subdivide on grade so the crown and worn wheel paths follow the terrain.
  const bands=full ? [[0,.09,'#938371'],[.09,.36,'#aa9880'],[.36,.4,'#907d67'],
    [.4,.6,'#af9b80'],[.6,.64,'#907d67'],[.64,.91,'#aa9880'],[.91,1,'#938371']]
    : [[0,1,'#aa9880']];
  const sections=Math.ceil(Math.abs(sw[1]-nw[1])/6);
  function at(t,s) {
    const [e,n]=nw.map((v,i)=>(v+(sw[i]-v)*t)*(1-s)+(ne[i]+(se[i]-ne[i])*t)*s);
    return [e,ground(e,n)+.027+Math.min(s,1-s)*.045,-n];
  }
  for(let i=0;i<sections;i++) {
    const u=i/sections, v=(i+1)/sections;
    for(const [a,b,color] of bands)quad(at(u,a),at(v,a),at(v,b),at(u,b),color);
  }
  return geometry();
}

function coach(site,kit,full) {
  const {box,quad,tri,geometry}=sculpture();
  const {width:w,depth:d}=site, left=-w/2, right=w/2;
  const {roof,storeys,opening,carriage,hoist,sash,workyard}=kit;
  const floor=storeys.ground_m, eave=floor+storeys.loft_m;
  const frame=site.material==='frame';
  const body=frame ? '#c4ae86' : ['#925b46','#a86d56','#955d51','#a58164'][Math.floor(w*10)%4];
  const wood=frame ? '#655441' : ['#574636','#6b4738','#495545'][Math.floor(d*10)%3];
  const trim=frame ? '#ece0c5' : limestone;
  const set=opening.leaf_set_m, leaf=opening.leaf_m;
  const [minimum,maximum]=carriage.range_clear_m;
  const doors=w>12 ? 2 : 1, span=w/doors;
  const gap=Math.min(maximum,Math.max(minimum,span*.42));
  // Set the core behind the opening leaves on both long walls.
  const skin=set+leaf+.02;
  box([0,(eave-.14)/2,-d/2],[w,eave+.14,d-2*skin],body);
  box([0,.13,-d/2],[w+.06,.42,d-2*skin],limestone);
  const clear=workyard.clear_of_walls_m, paving=workyard.paving_m;
  box([0,paving-.08,-d-1],[w-clear*2,.16,2],'#a08670');

  function facade(side) {
    const z=t=>side===1?t:-d-t;
    function solid(x,y,out,width,height,depth,color) {
      if(!full && depth<.27)panel(x,y-height/2,out+depth/2,width,height,color);
      else box([x,y,z(out)],[width,height,depth],color);
    }
    function panel(x,y,out,width,height,color) {
      const a=x-side*width/2,b=x+side*width/2;
      quad([a,y,z(out)],[b,y,z(out)],[b,y+height,z(out)],[a,y+height,z(out)],color);
    }
    function arch(x,width,head) {
      // Segmental rowlock arch around the recessed boarded head.
      const radius=width/2, rise=carriage.rise_m;
      const crown=u=>head-rise*u*u;
      const point=(u,t)=>[x+side*u*(radius+t*carriage.ring_m),
        crown(u)+t*carriage.ring_m,z(carriage.ring_proud_m)];
      const count=full?11:5;
      for(let i=0;i<count;i++) {
        const u=i*2/count-1, v=(i+1)*2/count-1;
        const a=point(u,0), b=point(v,0);
        quad(a,b,point(v,1),point(u,1),i%2?trim:'#b39a7a');
        quad(a,b,[b[0],head,z(.001)],[a[0],head,z(.001)],body);
        quad(a,[a[0],a[1],z(-set)], [b[0],b[1],z(-set)],b,body);
      }
    }
    // Full-width wall strips around cut openings, with jambs and soffits.
    function course(lo,hi,openings) {
      function wall(a,b,bottom,top) {
        if(b>a && top>bottom)panel((a+b)/2,bottom,0,b-a,top-bottom,body);
      }
      let cursor=left;
      for(const [x,width,sill,head,kind] of openings) {
        const a=x-width/2,b=x+width/2;
        wall(cursor,a,lo,hi);
        if(lo<0)solid((a+cursor)/2,.13,.014,a-cursor,.42,.05,trim);
        wall(a,b,lo,sill);
        wall(a,b,head,hi);
        // Four reveals join the front panel to the recessed leaf or glass.
        const back=kind==='sash' ? sash.set_m : set;
        const corners=side===1 ? [[a,sill],[b,sill],[b,head],[a,head]]
          : [[b,sill],[a,sill],[a,head],[b,head]];
        for(let j=0;j<4;j++) {
          const p=corners[j], q=corners[(j+1)%4];
          quad([...p,z(0)],[...q,z(0)],[...q,z(-back)],[...p,z(-back)],body);
        }
        cursor=b;
        if(kind==='bay' && !frame)arch(x,width,head);
        else solid(x,head+.095,.012,width+.26,.19,.12,trim);
        solid(x,sill-.045,.01,width+.16,.09,.17,trim);
        const h=head-sill;
        if(kind==='sash') {
          panel(x,sill,-sash.set_m,width,h,glass);
          if(full) {
            for(const y of [sill+.03,(head+sill)/2,head-.03])
              panel(x,y-.03,-.066,width,sash.bar_m,wood);
            for(const offset of [0,-width/2+.03,width/2-.03])
              panel(x+offset,sill,-.065,sash.muntin_m,h,wood);
          }
        } else {
          for(const sign of [-1,1]) {
            solid(x+sign*width/4,(head+sill)/2,-set-leaf/2,
              width/2-opening.meeting_gap_m/2,h,leaf,wood);
            if(full) {
              const hinges=kind==='bay'?carriage.hinges:[.21,h-.21];
              const [strap,bar]=carriage.strap;
              const length=Math.min(width*.32,strap);
              for(const y of hinges)
                panel(x+sign*(width-length)/2,sill+y,-set+.026,length,bar,iron);
              for(let i=.19;i<width/2;i+=.19)
                panel(x+sign*i,sill,-set+.005,.014,h,iron);
              panel(x+sign*.078,sill+h*.44,-set+.025,.05,.23,iron);
            }
          }
          if(kind==='loft') {
            const [bw,bh]=hoist.section;
            solid(x,head+hoist.above_head_m,(hoist.projection_m-hoist.embed_m)/2,
              bw,bh,hoist.projection_m+hoist.embed_m,wood);
            if(full)solid(x,head+.03,hoist.projection_m-.1,.06,.34,.07,iron);
          }
        }
      }
      wall(cursor,right,lo,hi);
      if(lo<0)solid((right+cursor)/2,.13,.014,right-cursor,.42,.05,trim);
    }
    const low=[],upper=[];
    for(let i=0;i<doors;i++) {
      const x=left+span*(i+.5), offset=(span+gap)/4;
      const bay=side===1 || w>9;
      for(const sign of [-1,1]) {
        if(!bay || span-gap>3.3)low.push([x+sign*offset,1,1.36,2.75,'sash']);
        upper.push([x+sign*span*.32,.94,floor+.63,eave-.54,'sash']);
      }
      low.push([x,bay?gap:1.25,.05,bay?2.98:2.39,bay?'bay':'door']);
      upper.push([x,side===1?1.54:.96,floor+.1,eave-.64,side===1?'loft':'sash']);
      if(bay)solid(x,.008,.135,gap+.24,.07,.28,'#b6a189');
    }
    const order=([x],[y])=>x-y;
    for(const x of [left,right]) {
      const a=x===side*right ? 0 : -skin, b=-skin-a;
      quad([x,-.14,z(a)],[x,-.14,z(b)],[x,eave,z(b)],[x,eave,z(a)],body);
    }
    course(-.14,floor,low.sort(order));
    course(floor,eave,upper.sort(order));
    solid(0,floor,.025,w+.04,.12,.14,trim);
    solid(0,eave-.08,.11,w+.08,.16,.26,wood);
  }
  facade(1);
  facade(-1);

  // Truncate the ridge on deep ranges. Keep the eaves clear of the
  // adjoining buildings where two traced 2S outlines share a party line.
  const run=Math.min(d/2,3.6), rise=run*Math.tan(roof.pitch_deg*Math.PI/180);
  const top=eave+rise, verge=Math.min(roof.verge_m,.09);
  const l=left-verge, r=right+verge;
  for(const side of [1,-1]) {
    const x1=side===1?l:r, x2=side===1?r:l;
    const z=side===1?0:-d, outer=z+side*roof.eave_m, ridge=z-side*run;
    const lip=eave-rise*roof.eave_m/run;
    quad([x1,lip,outer],[x2,lip,outer],[x2,top,ridge],[x1,top,ridge],slate);
    quad([x2,lip,outer],[x1,lip,outer],[x1,eave,z],[x2,eave,z],wood);
    box([0,lip-.06,outer],[r-l,.13,.1],iron);
  }
  if(d>2*run)quad([l,top,-run],[r,top,-run],[r,top,run-d],[l,top,run-d],slate);
  for(const x of [left,right]) {
    const z1=x===right?0:-d, z2=-d-z1;
    const a=[x,eave,z1], b=[x,eave,z2], c=[x,top,z2+(z1===0?run:-run)];
    if(d>2*run)quad(a,b,c,[x,top,z1+(z1===0?-run:run)],body);
    else tri(a,b,c,body);
  }
  return {geo:geometry(),top};
}

export function createPrairieYards(rows,ground,confidence,detail) {
  const pieces=[], footprints=[], full=detail!=='light';
  if(!rows.length)return {pieces,footprints,buildings:0,decks:[]};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91});
  confidence?.patch(material);
  for(const lane of rows.filter(row=>row.kind==='lane')) {
    const geometries=[alley(lane,ground,full)];
    let end=geometries[0].index.count/3;
    const ranges=[{record:lane,end}];
    for(const record of rows) {
      if(record.block!==lane.block || record.kind!=='coach')continue;
      const {id,pts,e,n,rotation_deg}=record;
      const base=Math.max(...pts.map(p=>ground(...p)));
      const {geo,top}=coach(record,lane.kit,full);
      geo.applyMatrix4(new THREE.Matrix4().makeRotationY(rotation_deg*Math.PI/180).setPosition(e,base,-n));
      geometries.push(geo);
      end+=geo.index.count/3;
      ranges.push({record,end});
      footprints.push({id,pts,top:base+top});
    }
    const piece=new THREE.Mesh(mergeGeometries(geometries),material);
    piece.name='prairie-yards-1893:'+lane.block;
    piece.receiveShadow=piece.castShadow=full;
    pieces.push({piece,pick:index=>ranges.find(r=>index<r.end)?.record});
  }
  return {pieces,footprints,buildings:footprints.length,decks:[]};
}
