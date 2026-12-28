// Daggett Roller Chair Company. See ROLLER-CHAIRS.md for the photographs
// and the distinction between the rentals and the two suggested outings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PACES, speedStep, controlWords, standHere } from './land-drive-1933.js';
import { saturdayChairTours1933 } from './fair-crowd-1933.js';
import { loop1933, CHAIR_TOUR_1933 } from './fair-circuits-1933.js';

const pi=Math.PI, steel=0xb6b5a8, enamel=0x223142, rubber=0x201e20, brass=0xb77d39;
const rearAxle=.27;
/**
 * T-4430 (Kevin, 2026-12-19: "chairs in other years"): the Daggett company's college students
 * (Official Guide, pp. 144, 195: they pushed the chairs and explained the sights) and the
 * rickshaw's runner (the race photograph: in the shafts, the crossbar at his waist), on the people
 * rigs, baked as the 1893 attendants are (rolling-chair-attendants-1893.js). `at` is where his soles
 * stand along the chair's line from its frame (the visitor's own place at the handle, or in the
 * shafts), `bar` where his hands hold, in front of his soles (behind them for the runner) and up
 * from them, half a grip's width apart; `beside` how far to the right he walks while the visitor
 * pushes. Their dress and these places are reconstructed (L-1933-roller-crew-4430).
 */
export const CREW=Object.freeze({
  chair:Object.freeze({at:-.95,bar:Object.freeze({ahead:.57,y:1.07+.06,half:.21})}),
  rickshaw:Object.freeze({at:2.05,bar:Object.freeze({ahead:-.33,y:.92+.082,half:.26})}),
  beside:.78, stride:1.36, steps:12, wear:'chair_1933',
});
const rides=[
  {id:'daggett_chair_1933',word:'roller chair',name:'Roller chair · Avenue of Flags',
    ends:[['chair_flags_north','North',1968.28,-2410],['chair_flags_south','South',1969.55,-2570]],
    note:'Visitors could hire a four-wheel chair and a college student trained to explain the sights. The Official Guide quotes $1 per hour for a roller chair on p. 195 and $1.40 for a wheel chair on p. 144. A Firestone fountain photograph shows chair 607 with a scalloped shade.'},
  {id:'daggett_rickshaw_1933',word:'rickshaw',name:'Rickshaw · Court of States',
    ends:[['rickshaw_states_west','Federal Building',2403,-2747],['rickshaw_states_east','East',2490,-2784.7]],
    note:'The Official Guide quotes $1.40 an hour for a rickshaw (p. 195). A 1933 Kaufmann & Fabry photograph shows a passenger under an arched, scalloped hood and a runner pulling the shafts.'},
];

// One batch for the carriage and one moving part per wheel. Local forward
// is -Z. The spokes and the voids between the side rails are real openings.
function carriage(rickshaw,light,material,{numbered=true,disc=enamel}={}) {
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
  // An odd number of cells leaves a broad central panel. Project the
  // surrounding cells onto a radius at each corner to round the edges.
  function pad(x,y,z,w,h,d,r,c) {
    const k=light?3:5, g=new THREE.BoxGeometry(1,1,1,k,k,k);
    const p=g.attributes.position,n=g.attributes.normal;
    const core=new THREE.Vector3(w/2-r,h/2-r,d/2-r);
    const corner=new THREE.Vector3(),normal=new THREE.Vector3();
    for(let i=0;i<p.count;i++){
      normal.fromBufferAttribute(p,i).multiplyScalar(2*k).round();
      corner.set(Math.sign(normal.x),Math.sign(normal.y),Math.sign(normal.z));
      normal.sub(corner).normalize().toArray(n.array,3*i);
      corner.multiply(core).addScaledVector(normal,r).toArray(p.array,3*i);
    }
    add(g,x,y,z,c);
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
      const count=light?20:32;
      for(const side of [-1,1])
        bar([side*.029,0,0],[side*.037,0,0],.041,steel);
      for(let i=0;i<count;i++) {
        const a=2*pi*i/count, r=y-2*t;
        // Tangential spokes lace in opposing pairs on each hub flange.
        const b=a+(i%4<2?1:-1)*1.22;
        bar([i%2?.033:-.033,.036*Math.cos(b),.036*Math.sin(b)],
          [0,r*Math.cos(a),r*Math.sin(a)],.0022,steel);
      }
    }else{
      add(new THREE.CylinderGeometry(y-2*t,y-2*t,.027,segments).rotateZ(pi/2),0,0,0,disc);
      // The edge of the valve is visible against the solid wheel disc.
      const side=Math.sign(x)*.017;
      bar([side,y-.045,0],[side,y-.063,0],.004,steel);
      bar([0,0,0],[2*side,0,0],y*.255,0x404858);
      if(!light)add(new THREE.TorusGeometry(y-.048,.003,5,segments).rotateY(pi/2),side*.8,0,0,steel);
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
      wheel(side*.425,.195,rearAxle,false);
      wheel(side*.32,.105,-.59,false);
    }
  }
  const leather=rickshaw?0x64372d:0x966044;
  const frame=rickshaw?enamel:steel;
  box(0,seat-.107,0,width*2,.07,.55,frame);
  const welt=rickshaw?0xa36549:0xc18b61;
  pad(0,seat-.03,0,width*2-.022,.115,.554,.045,leather);
  bar([.025-width,seat-.03,-.277],[width-.025,seat-.03,-.277],.005,welt);
  box(0,seat+.248,.253,width*2-.045,.52,.05,leather);
  for(let j=0;j<5;j++){
    const z=.164+j*.014;
    pad(0,seat+.064+j*.112,z,width*2-.026,.125,.144,.049,j%2?leather:rickshaw?0x703c31:0xa76e50);
    if(!light)for(const s of [-1,1])cushion(s*width*.55,seat+.064+j*.112,z-.071,.012,.012,.008,welt);
  }
  if(rickshaw){
    // T-4712. Passenger hood in Kaufmann & Fabry's 1933 title photograph
    // (CHAIR-HIRE.md). The front bow sits higher than the back. A valance
    // hangs at either side, leaving the passenger's forward view open.
    const cloth=0xe5d1a8, binding=0xc6a77c, spans=light?12:24;
    const arch=(x,t)=>1.48+.14*t+.16*Math.sqrt(Math.max(0,1-(x/.456)**4));
    function textile(cols,rows,point,color) {
      const g=new THREE.PlaneGeometry(1,1,cols,rows);
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++)
        g.attributes.position.setXYZ(j*(cols+1)+i,...point(i/cols,j/rows));
      g.computeVertexNormals();
      add(g,0,0,0,color);
    }
    const zAt=t=>.365-.891*t;
    textile(spans,8,(u,t)=>{
      const x=.912*(u-.5);
      return [x,arch(x,t)-.014*Math.sin(2*pi*t)**2,zAt(t)];
    },cloth);
    // The rear apron hangs below the back bow, between the uprights.
    textile(spans,1,(u,v)=>{
      const x=(.912-.11*v)*(u-.5);
      return [x,arch(x,0)*(1-v)+1.08*v,.365-.085*v];
    },binding);
    for(const t of [0,.5,1]){
      const bow=i=>{
        const x=.912*(i/spans-.5);
        return [x,arch(x,t)-.006,zAt(t)];
      };
      for(let i=0;i<spans;i++)bar(bow(i),bow(i+1),.009,enamel);
    }
    for(const s of [-1,1]){
      const side=s*.456;
      for(const t of [0,.5,1])bar([s*.43,.94,.18],[side,arch(side,t),zAt(t)],.009,enamel);
      bar([s*.434,.95,-.217],[side,1.62,-.526],.008,enamel);
      bar([s*.394,.687,.279],[side,1.48,.365],.014,enamel);
      cushion(s*.455,.942,.18,.014,.024,.024,brass);
      const hem=(t,v)=>[side*(1+.012*v),arch(side,t)-v*(.062+.047*Math.sin(5*pi*t)**2),zAt(t)];
      const count=light?20:40;
      textile(count,1,hem,cloth);
      textile(count,1,(t,v)=>hem(t,1+.1*v),binding);
    }
    bar([-.53,.464,0],[.53,.464,0],.023,enamel);
    // Frame the exposed back and tie it down to the tub between the fenders.
    for(const s of [-1,1]){
      bar([s*.394,.508,.277],[s*.394,1.125,.277],.016,enamel);
      bar([s*.394,.508,.277],[s*.367,.465,.02],.013,enamel);
      if(!light)for(const y of [.56,.695,1.094])cushion(s*.394,y,.291,.009,.009,.006,brass);
    }
    bar([-.395,1.12,.279],[.395,1.12,.279],.016,enamel);
    bar([-.395,.687,.279],[.395,.687,.279],.013,enamel);
    box(0,.32,-.521,.725,.045,.368,enamel);
    box(0,.381,-.69,.725,.115,.028,enamel);
    bar([-.363,.438,-.69],[.363,.438,-.69],.014,steel);
    if(!light)for(let i=-5;i<=5;i++)
      box(.062*i,.348,-.507,.055,.012,.317,i%2?0x674531:0x795337);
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
      // Rolled edges follow the exact mudguard arc, leaving the spokes exposed.
      for(const edge of [-1,1])
        add(new THREE.TorusGeometry(.498,.006,5,segments,pi*.78).rotateZ(.11*pi).rotateY(pi/2),
          s*.528+edge*.055,.464,0,0x465367);
      pad(x,.953,0,.094,.048,.547,.019,leather);
      if(!light)bar([x+s*.047,.951,-.25],[x+s*.047,.951,.25],.004,welt);
      bar([x,.517,-.135],[s*.348,.32,-.505],.02,enamel);
      bar([s*.348,.32,-.505],[s*.416,.62,-.52],.016,enamel);
      // A narrow underbrace joins the shaft ahead of the footrest.
      bar([s*.348,.318,-.536],[s*.367,.72,-1.31],.013,enamel);
      bar([x,.54,.046],[s*.367,.72,-1.31],.023,enamel);
      bar([s*.367,.72,-1.31],[s*.35,.922,-1.72],.023,enamel);
      bar([s*.187,.92,-1.72],[s*.37,.92,-1.72],.029,leather);
      for(const grip of [.189,.36])bar([s*grip,.92,-1.72],[s*(grip+.01),.92,-1.72],.031,brass);
    }
    bar([-.36,.92,-1.72],[.36,.92,-1.72],.021,enamel);
  }else{
    const canvas=0xc04230,trim=0xffe5b5;
    box(0,.233,-.214,.75,.036,.995,enamel);
    box(0,.266,-.518,.69,.033,.338,rubber);
    bar([-.377,.248,-.712],[.377,.248,-.712],.012,steel);
    if(!light)for(let j=-5;j<=5;j++)box(j*.061,.286,-.52,.014,.006,.30,0x47352b);
    bar([-.425,.195,rearAxle],[.425,.195,rearAxle],.019,steel);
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
      pad(x,.805,0,.062,.035,.563,.014,leather);
      bar([x,.786,.28],[x,.831,.28],.023,brass);
      for(const z of [-.294,.248])bar([x,1.506,z],[x,1.523,z],.021,brass);
      bar([x,.822,-.28],[x,.822,.28],.006,trim);
    }
    bar([-width,1.07,.38],[width,1.07,.38],.022,enamel);
    for(const s of [-1,1]){
      bar([s*.119,1.07,.38],[s*.307,1.07,.38],.027,leather);
      for(const grip of [.115,.3])bar([s*grip,1.07,.38],[s*(grip+.012),1.07,.38],.029,brass);
    }
    // A flat canopy with a scalloped valance on all four sides.
    box(0,1.533,-.018,.912,.024,.774,canvas);
    for(const side of [-1,1]){
      for(const cross of [true,false]){
        // A thin folded canvas hem with bound edges, in six scallops.
        const span=cross?.912:.774, count=light?36:72;
        const hem=new THREE.PlaneGeometry(span,1,count,2), p=hem.attributes.position;
        const rgb=new Float32Array(p.count*3);
        for(let i=0;i<=count;i++){
          const u=i/count, wave=Math.sin(6*pi*u)**2;
          const drop=.017+.067*Math.sqrt(wave);
          for(let j=0;j<=2;j++){
            const k=i+j*(count+1),t=j===0?0:j===1?drop-.007:drop;
            const across=span*(u-.5), billow=side*((cross?.387:.456)+.12*wave*t);
            p.setXYZ(k,cross?across:billow,1.521-t,(cross?billow:across)-.018);
            new THREE.Color(j===2?trim:canvas).multiplyScalar(.78+.22*wave).toArray(rgb,3*k);
          }
        }
        hem.setAttribute('color',new THREE.BufferAttribute(rgb,3));
        hem.computeVertexNormals();
        pieces.push(hem);
      }
      bar([-.45,1.548,side*.381-.018],[.45,1.548,side*.381-.018],.008,trim);
      bar([side*.45,1.548,-.407],[side*.45,1.548,.372],.008,trim);
    }
    // Only the hire carries the photographed number, never the entire fleet.
    if(!numbered)return {body:batch(),wheels};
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
  // The rear axle follows the semicircle. The passenger sits slightly
  // ahead of it, so the seat sweeps a wider arc than the axle does.
  const rear=rickshaw?0:rearAxle, radius=1.75, straight=len-2+rear;
  const turnEnd=straight+pi*radius, distance=turnEnd+2-rear;
  const cruise=1.08, ramp=2, dwell=7, duration=distance/cruise+ramp;
  function frame(end,s,side=0) {
    const sign=end?-1:1;
    const t=Math.min(pi,Math.max(0,(s-straight)/radius));
    const along=s<straight?s+2-rear:s>turnEnd?len+turnEnd-s:len+radius*Math.sin(t);
    const u=end?len-along:along,v=sign*(radius+side)*Math.cos(t);
    const yaw=Math.atan2(de,dn)-(end*pi+t);
    return {e:a+de*u+dn*v+rear*Math.sin(yaw),n:b+dn*u-de*v+rear*Math.cos(yaw),yaw};
  }
  const stops=ends.map(([id,label],end)=>{
    const {e,n,yaw}=frame(end,0,1.65);
    return {id,name:name+' · '+label,e,n,y:ground(e,n),yaw_deg:(yaw*180/pi+630)%360};
  });
  const car={id,name,word,seated:true,halfWidth:rickshaw?.575:.46,height:rickshaw?1.78:1.55,
    body:{length:rickshaw?2.23:1.16}};
  let end=0, clock=0, held=false, hired=false, last=0;
  // T-4413 land: the visitor at the handle or in the shafts ({ s, speed, back }), where the chair
  // is along its outing (`at`), and an outing its pusher finishes after the visitor got down
  let driven=null, at=0, returning=false;
  const crew={e:0,n:0,y:0,h:0,rolled:0,moving:false,bar:true,item:{m:new THREE.Matrix4(),step:-1,bar:true}};
  function place(s,speed) {
    const {e,n,yaw}=frame(end,s), y=ground(e,n)+(rickshaw?.082:.06);
    const heading=(yaw*180/pi+720)%360, center=rickshaw?.65:.15;
    at=s;
    Object.assign(car,{e,n,y,speed,heading,travel:heading,stop:speed?null:stops[end],nextStop:stops[1-end],seated:true});
    if(driven) {
      // the pusher's place behind the chair's handle; the puller's between the rickshaw's shafts
      const k=rickshaw?2.05:-.95, fe=Math.sin(yaw), fn=Math.cos(yaw);
      Object.assign(car,{e:e+fe*k,n:n+fn*k,y:ground(e+fe*k,n+fn*k),seated:false,
        stop:Math.abs(speed)>.05?null:s<.4?stops[end]:s>distance-.4?stops[1-end]:standHere(id,e+fn*1.3,n-fe*1.3)});
    }
    Object.assign(car.body,{e:e+Math.sin(yaw)*center,n:n+Math.cos(yaw)*center,y});
    // T-4430: the company's student at the handle (the runner in the shafts), or, while the visitor
    // pushes or pulls, walking beside on the right; his steps counted from the ground covered
    {
      const fe=Math.sin(yaw), fn=Math.cos(yaw), k=driven?.1:rickshaw?CREW.rickshaw.at:CREW.chair.at, side=driven?CREW.beside:0;
      const ce=e+fe*k+fn*side, cn=n+fn*k-fe*side;
      crew.rolled+=Math.abs(s-last);
      crew.e=ce; crew.n=cn; crew.y=ground(ce,cn); crew.h=Math.atan2(fe,-fn);
      crew.moving=Math.abs(speed)>.05; crew.bar=!driven;
    }
    body.position.set(e,y,-n);
    body.rotation.y=-yaw;
    const curve=Math.max(0,Math.min(turnEnd,s)-Math.max(straight,last));
    const swivel=THREE.MathUtils.smoothstep(Math.min(s-straight,turnEnd-s),-.10,.10);
    for(const w of wheels){
      // The outside wheel covers more ground during a left turn.
      const travel=s-last-curve+curve*Math.hypot(radius+w.x,rear-w.z)/radius;
      w.spin=(w.spin-travel/w.y)%(2*pi);
      w.piece.position.set(w.x,w.y,w.z).applyQuaternion(body.quaternion).add(body.position);
      const steer=swivel*Math.atan2(rear-w.z,radius+w.x);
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
    /** T-4430: who pushes or pulls it, for rolling-chair-attendants-1893.js's baked layer:
     *  { kind ('chair' | 'rickshaw'), m (soles, facing +z), step (or -1 standing), bar }. */
    attendant(eye=null,reach=Infinity) {
      if(eye && Math.hypot(crew.e-eye.e,crew.n-eye.n)>reach)return null;
      const it=crew.item;
      it.m.makeRotationY(crew.h).setPosition(crew.e,crew.y,-crew.n);
      it.step=crew.moving?Math.floor((((crew.rolled/CREW.stride)%1)+1)%1*CREW.steps)%CREW.steps:-1;
      it.bar=crew.bar; it.kind=rickshaw?'rickshaw':'chair';
      return it;
    },
    waitFor(stop) {
      const i=stops.findIndex(p=>p.id===stop);
      if(i>=0 && !hired)park(i);
    },
    hold(key,on) { if(key===id) held=on; },
    riding(key,on) {
      if(key!==id)return;
      // T-4413 land: left out on the promenade, its pusher takes it on to the end of its outing
      if(!on && at>.4 && at<distance-.4) { hired=true; returning=true; return; }
      hired=on; returning=false;
      if(!on)park(end);
    },
    // T-4413 land: the visitor pushes the chair (or pulls the rickshaw) along its outing, at a walk
    // (the rickshaw at a run, with Shift); at the far end it turns about for the way back.
    driver:{
      controls:key=>key===id?controlWords(rickshaw?'pull':'push'):null,
      take(key) {
        if(key!==id)return false;
        driven={s:at,speed:car.speed??0,back:0};held=false;returning=false;
        place(at,driven.speed);
        return true;
      },
      drive(key,ctl,dt) {
        if(key!==id||!driven)return null;
        if(driven.s>distance-.02&&Math.abs(driven.speed)<.05&&ctl?.throttle>.12){place(distance,0);park(1-end);driven.s=0;}
        driven.s+=speedStep(driven,ctl,rickshaw?PACES.pulled:PACES.walked,dt,distance-driven.s,driven.s);
        place(driven.s,driven.speed);
        return {speed:driven.speed,held:null,over:driven.over};
      },
      give(key) {
        if(key!==id||!driven)return;
        const s=driven.s;
        driven=null;
        clock=dwell+Math.max(0,Math.min(duration,s/cruise+ramp/2));
        place(s,s<.4?0:.001);
      },
    },
    update(dt) {
      if(!hired || held || driven || !(dt>0))return;
      clock+=dt;
      if(clock<=dwell)return;
      const t=clock-dwell;
      if(t>=duration){place(distance,0);park(1-end);if(returning){returning=false;hired=false;}return;}
      const speed=cruise*Math.min(t/ramp,1,(duration-t)/ramp);
      const s=t<ramp?.5*t*speed:t>duration-ramp?distance-.5*(duration-t)*speed:cruise*(t-ramp/2);
      place(s,speed);
    }
  };
}

/**
 * T-4597: chairs in use. The Official Guide's chairs were hired with a college student to push
 * them (pp. 144, 195), and until now the model's only chair stood parked until the visitor took
 * it. One chair now tours each loop tools/fair_crowd_1933.mjs keeps for it on the main walks
 * (fair-crowd-1933.js saturdayChairTours1933), pushed at the hire's own pace: one instanced draw
 * for all of them (the chair's Light geometry, wheels merged in), its student on the attendants'
 * baked layer (`attendant`, as the hire's) and a seated rider on the fair's rider figures
 * (`riders`, fair-figures-1893.js). They carry a rider already, so they are not boarded: the
 * hire at the Avenue of Flags stays the chair a visitor takes. Where each tours, who rides and
 * how many are out are reconstructed (L-1933-roller-chairs-in-use-4597).
 */
export const TOUR=Object.freeze({speed:1.08,lift:.082,seat:Object.freeze({y:.5575,z:.092}),
  reach:Object.freeze({light:160,balanced:240,full:320})});
function tours(result,ground,material,detail) {
  const rows=saturdayChairTours1933;
  if(!rows.length)return null;
  const {body,wheels}=carriage(false,true,material,{numbered:false});
  const geometry=mergeGeometries([body.geometry,...wheels.map(w=>w.piece.geometry.clone().translate(w.x,w.y,w.z))]);
  for(const w of wheels)w.piece.geometry.dispose();
  body.geometry.dispose();
  const mesh=new THREE.InstancedMesh(geometry,material,rows.length);
  mesh.name='daggett_chair_tours_1933';
  mesh.frustumCulled=false; mesh.castShadow=mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const seat=new THREE.Matrix4().makeRotationY(pi).setPosition(0,TOUR.seat.y,TOUR.seat.z);
  const chairs=rows.map(([site,e,n,x,y],i)=>{
    const path=loop1933(e,n,x,y,CHAIR_TOUR_1933.radius), cum=[0];
    for(let k=1;k<path.length;k++)cum.push(cum[k-1]+Math.hypot(path[k][0]-path[k-1][0],path[k][1]-path[k-1][1]));
    const length=cum.at(-1);
    return {site,path,cum,length,s:((i*.618034+.21)%1)*length,rolled:(i*.37%1)*CREW.stride,e:0,n:0,
      m:new THREE.Matrix4(),rider:{m:new THREE.Matrix4(),i:i*3+1,kind:'seated'},
      crew:{m:new THREE.Matrix4(),step:-1,bar:true,kind:'chair',e:0,n:0}};
  });
  function point(c,s) {
    s=((s%c.length)+c.length)%c.length;
    let k=1;
    while(k<c.cum.length-1&&c.cum[k]<s)k++;
    const f=(s-c.cum[k-1])/((c.cum[k]-c.cum[k-1])||1), a=c.path[k-1], b=c.path[k];
    return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
  }
  function place(c) {
    const [e,n]=point(c,c.s), [ae,an]=point(c,c.s-.45), [be,bn]=point(c,c.s+.45);
    // heading across the chair's own length, so the six chords of a bend read as one turn
    const yaw=Math.atan2(be-ae,bn-an), fe=Math.sin(yaw), fn=Math.cos(yaw);
    c.e=e; c.n=n;
    c.m.makeRotationY(-yaw).setPosition(e,ground(e,n)+TOUR.lift,-n);
    c.rider.m.multiplyMatrices(c.m,seat);
    const ce=e+fe*CREW.chair.at, cn=n+fn*CREW.chair.at;
    c.crew.e=ce; c.crew.n=cn;
    c.crew.m.makeRotationY(Math.atan2(fe,-fn)).setPosition(ce,ground(ce,cn)+TOUR.lift,-cn);
    c.crew.step=Math.floor((((c.rolled/CREW.stride)%1)+1)%1*CREW.steps)%CREW.steps;
  }
  const reach=TOUR.reach[detail]??TOUR.reach.full;
  let eye=null;
  function draw() {
    let count=0;
    for(const c of chairs){
      if(eye&&Math.hypot(c.e-eye.e,c.n-eye.n)>reach)continue;
      mesh.setMatrixAt(count++,c.m);
    }
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
  }
  for(const c of chairs)place(c);
  draw();
  const record={id:'daggett_chair_tours_1933',label:'Roller chair in use',confidence:'reconstructed',
    source_ids:['century_of_progress_1933_official_guide'],
    note:'The Official Guide offers roller chairs with a college student to push them and explain the exhibits (pp. 144, 195), and names the Daggett Roller Chair Company (p. 185). This chair, its rider, its student and the walk it tours are reconstructed.'};
  const service={stops:[],routes:[],cars:()=>[],hold(){},chairs,
    update(dt) {
      if(!(dt>0))return;
      for(const c of chairs){c.s=(c.s+TOUR.speed*dt)%c.length;c.rolled+=TOUR.speed*dt;place(c);}
      draw();
    },
    /** The seated riders within `reach` of the eye, for fair-figures-1893.js (context.js placeRideFigures). */
    riders(at,within=reach) {
      eye=at;
      return chairs.filter(c=>Math.hypot(c.e-at.e,c.n-at.n)<=within).map(c=>c.rider);
    }};
  mesh.fairService=service;
  result.pieces.push({piece:mesh,pick:()=>record});
  for(const c of chairs)(result.chairHires??=[]).push({tour:c,
    attendant:(at=null,within=Infinity)=>at&&Math.hypot(c.crew.e-at.e,c.crew.n-at.n)>within?null:c.crew});
  return service;
}

// The depot and corral prints show empty chairs side by side, some
// with pale wheel discs. Place a small illustrative rank to the west
// of the north stop, well outside the two running lanes. CHAIR-HIRE.md.
function waitingChairs(result,ground,material) {
  const record={id:'daggett_chair_rank_1933',label:'Roller chairs waiting for hire',
    confidence:'reconstructed',source_ids:['century_of_progress_1933_official_guide'],
    note:'Take the chair with the student at the north stop. The Official Guide gives two hourly rates for chairs, $1 on p. 195 and $1.40 on p. 144. It also offers kiddy cabs for 75 cents a day without specifying their operator or pickup point. The size and position of this waiting rank are reconstructed.'};
  const parts=[];
  for(const [i,n] of [-2414,-2415.12,-2416.24].entries()){
    const e=1963.25, y=ground(e,n)+.06;
    const {body,wheels}=carriage(false,true,material,{numbered:false,disc:i===1?enamel:0xd8d1bb});
    const place=g=>parts.push(g.rotateY(-pi/2).translate(e,y,-n));
    place(body.geometry);
    for(const w of wheels)place(w.piece.geometry.translate(w.x,w.y,w.z));
    const pts=[[-.42,-.49],[.73,-.49],[.73,.49],[-.42,.49]].map(([x,z])=>[e+x,n+z]);
    (result.footprints??=[]).push({id:record.id+':'+i,pts,top:y+1.56});
  }
  const piece=new THREE.Mesh(mergeGeometries(parts),material);
  piece.name=record.id;
  piece.castShadow=piece.receiveShadow=true;
  result.pieces.push({piece,pick:()=>record});
}

export function addChairService(result,ground,confidence,detail) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,side:THREE.DoubleSide});
  confidence?.patch(material);
  const records=rides.map(ride=>{
    const model=carriage(ride.word==='rickshaw',detail==='light',material);
    const record={id:ride.id,label:ride.name,confidence:'reconstructed',
      source_ids:['century_of_progress_1933_official_guide'],
      note:ride.note+' Daggett Roller Chair Company offered both hires. This short outing, its pickup points and the paint colors are reconstructed.'};
    model.body.fairService=hire(ride,model,ground);
    (result.chairHires??=[]).push(model.body.fairService);
    for(const [i,piece] of [model.body,...model.wheels.map(w=>w.piece)].entries()){
      piece.name=ride.id+(i?'_wheel_'+i:'');
      result.pieces.push({piece,pick:()=>record});
    }
    return record;
  });
  waitingChairs(result,ground,material);
  tours(result,ground,material,detail);
  return records;
}
