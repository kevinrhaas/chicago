// Daggett Roller Chair Company. See ROLLER-CHAIRS.md for the photographs
// and the distinction between the rentals and the two suggested outings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const pi=Math.PI, steel=0xb6b5a8, enamel=0x223142, rubber=0x201e20, brass=0xb77d39;
const rides=[
  {id:'daggett_chair_1933',word:'roller chair',name:'Roller chair · Avenue of Flags',
    ends:[['chair_flags_north','North',1968.28,-2410],['chair_flags_south','South',1969.55,-2570]],
    note:'Visitors could hire a four-wheel chair and a college student trained to explain the sights. A photograph at the Firestone fountain shows chair 607 with a scalloped sunshade.'},
  {id:'daggett_rickshaw_1933',word:'rickshaw',name:'Rickshaw · Court of States',
    ends:[['rickshaw_states_west','Federal Building',2403,-2747],['rickshaw_states_east','East',2490,-2784.7]],
    note:'The guide lists the jinrikisha separately from the four-wheel roller chair. A photograph of a race at the fair shows a runner pulling a two-wheeler with a transverse grip.'},
];

// One batch for the carriage and one moving part per wheel. Local forward
// is -Z. The spokes and the voids between the side rails are real openings.
function carriage(rickshaw,light,material) {
  const pieces=[],wheels=[],tubes=light?5:8,segments=light?16:32;
  function add(g,x,y,z,tint) {
    g.translate(x,y,z);
    const c=new THREE.Color(tint),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    pieces.push(g);
  }
  function batch() {
    const g=mergeGeometries(pieces);
    pieces.length=0;
    g.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1),1));
    const mesh=new THREE.Mesh(g,material);
    mesh.receiveShadow=mesh.castShadow=true;
    return mesh;
  }
  function box(x,y,z,w,h,d,c) {
    add(new THREE.BoxGeometry(w,h,d),x,y,z,c);
  }
  function cushion(x,y,z,w,h,d,c) {
    add(new THREE.SphereGeometry(1,light?10:20,light?6:10).scale(w,h,d),x,y,z,c);
  }
  function bar(a,b,r,c) {
    const u=new THREE.Vector3(...a),v=new THREE.Vector3(...b).sub(u);
    const g=new THREE.CylinderGeometry(r,r,v.length(),tubes);
    const p=u.addScaledVector(v,.5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
    add(g,p.x,p.y,p.z,c);
  }
  function wheel(x,y,z,spoked) {
    const t=spoked?.015:.019;
    add(new THREE.TorusGeometry(y-t,t,tubes,segments).rotateY(pi/2),0,0,0,rubber);
    add(new THREE.TorusGeometry(y-2*t,.007,5,segments).rotateY(pi/2),0,0,0,steel);
    if(spoked){
      const count=light?18:32;
      for(let i=0;i<count;i++) {
        const a=2*pi*i/count, r=y-2*t;
        bar([i%2?.022:-.022,0,0],[0,r*Math.cos(a),r*Math.sin(a)],.0022,steel);
      }
    }else{
      add(new THREE.CylinderGeometry(y-2*t,y-2*t,.027,segments).rotateZ(pi/2),0,0,0,enamel);
      // The edge of the valve is visible against the solid wheel disc.
      const side=Math.sign(x)*.017;
      bar([side,y-.045,0],[side,y-.063,0],.004,steel);
    }
    bar([-.052,0,0],[.052,0,0],.026,steel);
    cushion(Math.sign(x)*.05,0,0,.014,.024,.024,brass);
    const piece=batch();
    wheels.push({piece,x,y,z,spin:0});
  }
  const width=rickshaw?.434:.37, seat=rickshaw?.61:.53;
  for(const side of [-1,1]){
    if(rickshaw)wheel(side*.528,.464,0,true);
    else{
      wheel(side*.425,.195,.27,false);
      wheel(side*.32,.105,-.59,false);
    }
  }
  const leather=rickshaw?0x64372d:0x966044;
  const frame=rickshaw?enamel:steel;
  box(0,seat-.107,0,width*2,.07,.55,frame);
  box(0,seat-.046,0,width*2-.045,.087,.548,leather);
  cushion(0,seat-.024,0,width,.052,.295,leather);
  box(0,seat+.248,.253,width*2-.045,.52,.05,leather);
  for(let j=0;j<5;j++){
    const z=.164+j*.014;
    cushion(0,seat+.064+j*.112,z,width,.082,.074,j%2?leather:rickshaw?0x703c31:0xa76e50);
    if(!light)for(const s of [-1,1])cushion(s*width*.55,seat+.064+j*.112,z-.061,.012,.012,.008,leather);
  }
  if(rickshaw){
    bar([-.53,.464,0],[.53,.464,0],.023,enamel);
    box(0,.32,-.521,.725,.045,.368,enamel);
    box(0,.381,-.69,.725,.115,.028,enamel);
    for(const s of [-1,1]){
      const x=s*width;
      // Axle bearings, spring and stays connecting the fenders back to the tub.
      box(s*.368,.473,0,.067,.099,.11,enamel);
      for(const t of [-1,1]){
        bar([s*.368,.439,0],[s*.368,.49,t*.246],.014,steel);
        bar([s*.45,.464,0],[s*.48,.659,t*.454],.009,enamel);
      }
      bar([s*.457,.922,0],[s*.526,.96,0],.014,enamel);
      // Mudguards above the two wire wheels and the straighter arm pads.
      add(new THREE.CylinderGeometry(.498,.498,.11,segments,1,true,-pi*.39,pi*.78)
        .rotateX(-pi/2).rotateY(pi/2),s*.528,.464,0,enamel);
      bar([x,.526,.22],[x,.941,.22],.018,enamel);
      bar([x,.526,-.222],[x,.941,-.222],.018,enamel);
      box(x,.953,0,.094,.048,.547,leather);
      bar([x,.517,-.135],[s*.348,.32,-.505],.02,enamel);
      bar([s*.348,.32,-.505],[s*.416,.62,-.52],.016,enamel);
      bar([x,.54,.046],[s*.367,.72,-1.31],.023,enamel);
      bar([s*.367,.72,-1.31],[s*.35,.922,-1.72],.023,enamel);
      bar([s*.187,.92,-1.72],[s*.37,.92,-1.72],.029,leather);
    }
    bar([-.36,.92,-1.72],[.36,.92,-1.72],.021,enamel);
  }else{
    const canvas=0xc04230,trim=0xffe5b5;
    box(0,.233,-.214,.75,.036,.995,enamel);
    box(0,.266,-.518,.69,.033,.338,rubber);
    if(!light)for(let j=-5;j<=5;j++)box(j*.061,.286,-.52,.014,.006,.30,0x47352b);
    bar([-.425,.195,.27],[.425,.195,.27],.019,steel);
    for(const side of [-1,1]){
      const x=side*width;
      for(const z of [-.286,0,.295])bar([x,.228,z],[x,.802,z],.013,steel);
      for(let j=0;j<6;j++){
        const y=.29+.098*j;
        bar([x,y,-.286],[x,y,.32],.013,steel);
        if(side===1)bar([-x,y,.318],[x,y,.318],.013,steel);
      }
      box(side*.29,.211,.27,.065,.07,.091,enamel);
      bar([x,.796,.268],[x,1.073,.38],.015,steel);
      bar([x,.766,.284],[x,1.531,.248],.011,steel);
      bar([x,.81,.281],[x,1.531,-.294],.01,steel);
      for(const s of [-1,1])bar([side*.32+s*.032,.105,-.59],[side*.32+s*.032,.227,-.563],.01,steel);
      box(x,.805,0,.062,.035,.563,leather);
      bar([x,.822,-.28],[x,.822,.28],.006,trim);
    }
    bar([-width,1.07,.38],[width,1.07,.38],.022,enamel);
    // A flat canopy with a scalloped valance on all four sides.
    box(0,1.533,-.018,.912,.024,.774,canvas);
    for(const side of [-1,1]){
      for(const cross of [true,false]){
        const pitch=cross?.152:.129;
        for(let i=0;i<6;i++){
          const u=(i-2.5)*pitch;
          const hem=new THREE.SphereGeometry(1,light?8:14,light?3:5,0,2*pi,pi/2,pi/2);
          hem.scale(cross?.078:.012,.076,cross?.012:.066);
          add(hem,cross?u:side*.448,1.526,cross?side*.378-.018:u-.018,canvas);
        }
      }
      bar([-.45,1.548,side*.381-.018],[.45,1.548,side*.381-.018],.008,trim);
      bar([side*.45,1.548,-.407],[side*.45,1.548,.372],.008,trim);
    }
    // White enamel plate visible on the back of the Firestone photograph.
    box(0,.741,.345,.221,.11,.009,trim);
    const digits=[[[.8,1],[.37,1],[.1,.55],[.1,.13],[.28,0],[.68,0],[.81,.13],[.81,.45],[.68,.56],[.1,.56]],
      [[.12,.17],[.12,.83],[.3,1],[.69,1],[.86,.83],[.86,.17],[.69,0],[.3,0],[.12,.17]],
      [[.1,1],[.9,1],[.24,0]]];
    for(const [i,path] of digits.entries()){
      const point=([x,y])=>[(i-1.5+x)*.06,.706+y*.071,.351];
      for(let j=1;j<path.length;j++)bar(point(path[j-1]),point(path[j]),.0043,enamel);
    }
  }
  return {body:batch(),wheels};
}

// Use opposing strips of the wide promenade and swing round at the end.
// Each halt comes just after the turn, already facing the next destination.
function hire(ride,{body,wheels},ground) {
  const {id,name,word,ends}=ride, rickshaw=word==='rickshaw';
  const [,,a,b]=ends[0], [,,c,d]=ends[1];
  const len=Math.hypot(c-a,d-b), de=(c-a)/len,dn=(d-b)/len;
  const radius=1.75, distance=len+pi*radius, straight=len-2;
  const cruise=1.08, ramp=2, dwell=7, duration=distance/cruise+ramp;
  function frame(end,s,side=0) {
    const sign=end?-1:1;
    const t=Math.min(pi,Math.max(0,(s-straight)/radius));
    const along=s<straight?s+2:s>distance-2?len+distance-2-s:len+radius*Math.sin(t);
    const u=end?len-along:along,v=sign*(radius+side)*Math.cos(t);
    const yaw=Math.atan2(de,dn)-(end*pi+t);
    return {e:a+de*u+dn*v,n:b+dn*u-de*v,yaw};
  }
  const stops=ends.map(([id,label],end)=>{
    const {e,n,yaw}=frame(end,0,1.65);
    return {id,name:name+' · '+label,e,n,y:ground(e,n),yaw_deg:(yaw*180/pi+630)%360};
  });
  const car={id,name,word,seated:true,halfWidth:rickshaw?.575:.46,height:rickshaw?1.21:1.55,
    body:{length:rickshaw?2.23:1.16}};
  let end=0, clock=0, held=false, hired=false, last=0;
  function place(s,speed) {
    const {e,n,yaw}=frame(end,s), y=ground(e,n)+(rickshaw?.082:.06);
    const heading=(yaw*180/pi+720)%360, center=rickshaw?.65:.15;
    Object.assign(car,{e,n,y,speed,heading,travel:heading,stop:speed?null:stops[end],nextStop:stops[1-end]});
    Object.assign(car.body,{e:e+Math.sin(yaw)*center,n:n+Math.cos(yaw)*center,y});
    body.position.set(e,y,-n);
    body.rotation.y=-yaw;
    const curve=Math.max(0,Math.min(distance-2,s)-Math.max(straight,last));
    for(const w of wheels){
      // The outside wheel covers more ground during a left turn.
      const travel=s-last-curve+curve*Math.hypot(radius+w.x,w.z)/radius;
      w.spin=(w.spin-travel/w.y)%(2*pi);
      w.piece.position.set(w.x,w.y,w.z).applyQuaternion(body.quaternion).add(body.position);
      const steer=w.z<0 && s>straight && s<distance-2 ? Math.atan2(-w.z,radius+w.x):0;
      w.piece.rotation.set(w.spin,-yaw+steer,0,'YXZ');
    }
    last=s;
  }
  function park(i) {
    end=i;
    clock=last=0;
    place(0,0);
  }
  park(0);
  return {
    stops,cars:()=>[car],routes:[{word,name,pts:[[a,b],[c,d]]}],
    waitFor(stop) {
      const i=stops.findIndex(p=>p.id===stop);
      if(i>=0 && !hired)park(i);
    },
    hold(key,on) { if(key===id) held=on; },
    riding(key,on) {
      if(key!==id)return;
      hired=on;
      if(!on)park(end);
    },
    update(dt) {
      if(!hired || held || !(dt>0))return;
      clock+=dt;
      if(clock<=dwell)return;
      const t=clock-dwell;
      if(t>=duration){park(1-end);return;}
      const speed=cruise*Math.min(t/ramp,1,(duration-t)/ramp);
      const s=t<ramp?.5*t*speed:t>duration-ramp?distance-.5*(duration-t)*speed:cruise*(t-ramp/2);
      place(s,speed);
    }
  };
}

export function addChairService(result,ground,confidence,detail) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,side:THREE.DoubleSide});
  confidence?.patch(material);
  return rides.map(ride=>{
    const model=carriage(ride.word==='rickshaw',detail==='light',material);
    const record={id:ride.id,label:ride.name,confidence:'reconstructed',
      source_ids:['century_of_progress_1933_official_guide'],
      note:ride.note+' Daggett Roller Chair Company offered both hires. This short outing, its pickup points and the paint colors are reconstructed.'};
    model.body.fairService=hire(ride,model,ground);
    for(const [i,piece] of [model.body,...model.wheels.map(w=>w.piece)].entries()){
      piece.name=ride.id+(i?'_wheel_'+i:'');
      result.pieces.push({piece,pick:()=>record});
    }
    return record;
  });
}
