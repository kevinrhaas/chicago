/** July 1933. The guide gives the landing names and fares. Sailing lines,
 * fleet size, running times and berths are illustrative. See LAUNCH-SERVICE.md.
 * All positions below are east, north in metres. */
import { CatmullRomCurve3, Vector3 } from 'three';

// The same centre bay serves both directions. Hold a straight course
// north and south of the bridge until the stern is clear of the piles.
const channel = 2176.35;
const lanes = {
  north: [[2131,-2297],[2137,-2296],[2150,-2297],[2200,-2322],
          [2248,-2400],[2272,-2550],[2281,-2662],[2293,-2714]],
  federal: [[2266,-2774],[2210,-2825],[2187,-2870],[channel,-2903],[channel,-2916],
            [channel,-2952],[channel,-2967],[2156,-3004],[2129,-3017]],
  science: [[2108,-2972],[2130,-2966],[2203,-2973],[2234,-3000],
            [2240,-3050],[2257,-3130],[2267,-3200],[2290,-3270],[2324,-3318]],
  enchanted: [[2323,-3365],[2299,-3435],[2282,-3520],[2260,-3655],
              [2264,-3742],[2249,-3774],[2232,-3779]],
  venetian: [[2184,-3718],[2160,-3655],[2110,-3530],[2102,-3300],
             [2094,-3210],[2130,-3140],[2164,-3040],[channel,-2972],
             [channel,-2952],[channel,-2916],[channel,-2903],[2158,-2863],[2117,-2810],
             [2060,-2690],[2070,-2520],[2117,-2360],[2126,-2332]],
  gate: [[2284,-3146],[2277,-3149],[2273,-3136],[2273,-3101],
         [2279,-3095],[2285,-3104]],
};
const dwell = 16;
// Spring the stern off the side before swinging the bow. The small
// transverse movement keeps the counter clear of the boarding lip.
const spring = 2.65;
const along = (b,x) => new Vector3(
  b.e + x*Math.cos(b.yaw) + spring*Math.sin(b.yaw),
  b.n + x*Math.sin(b.yaw) - spring*Math.cos(b.yaw), 0);

function leg(a,b) {
  // Approach parallel to the platform. The turn at the North Entrance
  // fits the short reach between the float and the North Bridge.
  const path = new CatmullRomCurve3([
    along(a,0), along(a,a.key==='north' ? 3 : 10),
    ...lanes[a.key].map(([e,n])=>new Vector3(e,n,0)), along(b,-10), along(b,0)
  ]);
  path.arcLengthDivisions = Math.ceil(path.getLength()*2);
  return {path, length:path.getLength()};
}

function circuit(name, boats, interval) {
  // A boat leaves every interval. The long return leg takes the time
  // of three intervals. Two boats therefore begin their trip underway.
  const docks = boats.filter(b=>b.stop);
  const legs = docks.map((a,i)=>leg(a,docks[(i+1)%docks.length]));
  // The map reads the same splines as the launch. Include the short
  // lateral move between each landing and its line of approach.
  const pts=[];
  for(const [i,{path,length}] of legs.entries()){
    const b=docks[i], steps=Math.ceil(length/(b.key==='gate'?4:15));
    pts.push([b.e,b.n]);
    for(let j=0;j<=steps;j++){
      const v=path.getPointAt(j/steps);
      pts.push([v.x,v.y]);
    }
  }
  pts.push(pts[0]);
  const cycle=interval*boats.length;
  const pos = new Vector3(), dir = new Vector3(), stern = new Vector3();
  let clock = 0;
  // Every station has a boat at the same time. Hold this clock during a
  // boarding animation so a following launch cannot run into a held one.
  const tick = dt => {
    if (!boats.some(b=>b.held)) clock=(clock+dt)%cycle;
    for(let i=0;i<boats.length;i++){
      const phase=(clock+i*interval)%cycle;
      const k=Math.min(docks.length-1,Math.floor(phase/interval));
      const elapsed=phase-k*interval, parked=elapsed<dwell;
      const span=k===docks.length-1 ? cycle-k*interval : interval;
      const seconds=span-dwell;
      const t=Math.max(0,elapsed-dwell);
      const ramp=Math.min(14,seconds*.2), end=Math.min(t,seconds-t);
      const speed=Math.min(1,end/ramp);
      const distance=t<ramp ? t*t/(2*ramp) :
        t>seconds-ramp ? seconds-ramp-end*end/(2*ramp) : t-ramp/2;
      // The long northbound run eases off as it approaches North
      // Entrance. This clears the shared channel before the next boat
      // from Federal arrives. The derivative below gives the speed.
      const progress=distance/(seconds-ramp);
      // T-4436: with an eighth launch the return leg spans four intervals.
      // A gentler bias puts her through the Science Bridge channel between
      // the southbound boats from Federal (the window is about .05 to .3).
      const bias=span>interval ? (span>3*interval ? .17 : .44) : 0;
      const u=progress+bias*progress*(1-progress);
      // T-4413 boats: a boat at the visitor's helm is away; her stand-in keeps her slot.
      const {mesh,car,wake,oar}=boats[i].away ?? boats[i], berth=docks[k], {path,length}=legs[k];
      const next=docks[(k+1)%docks.length];
      if(parked){
        pos.set(berth.e,berth.n,0);
        mesh.rotation.y=berth.yaw;
      } else {
        path.getPointAt(u,pos);
        // The long hull spans a length of curve. Align it along the
        // chord through that reach to avoid a sharp swing in the seats.
        const half=car.body.length/(2*length);
        path.getPointAt(Math.min(1,u+half),dir);
        path.getPointAt(Math.max(0,u-half),stern);
        dir.sub(stern).normalize();
        const approach=t<seconds/2 ? berth : next;
        const f=Math.max(0,1-end/5);
        const slip=f*f*(3-2*f);
        const yaw=approach.yaw;
        pos.x-=spring*slip*Math.sin(yaw);
        pos.y+=spring*slip*Math.cos(yaw);
        const dx=(1-slip)*dir.x+slip*Math.cos(yaw);
        const dy=(1-slip)*dir.y+slip*Math.sin(yaw);
        mesh.rotation.y=Math.atan2(dy,dx);
      }
      mesh.position.x=car.e=pos.x;
      mesh.position.z=-(car.n=pos.y);
      car.body.e=car.e;
      car.body.n=car.n;
      car.heading=(450-mesh.rotation.y*180/Math.PI)%360;
      car.speed=speed*length/(seconds-ramp)*(1+bias*(1-2*progress));
      car.stop=parked ? berth.stop : null;
      car.nextStop=next.stop;
      if(wake){
        wake.visible=speed>.06;
        wake.scale.x=speed;
        wake.scale.z=.5+.5*speed;
      }
      if(oar){
        const phase=2*Math.PI*t/2.6;
        oar.rotation.y=speed*.31*Math.sin(phase);
        oar.rotation.x=speed*(.015+.068*Math.cos(phase));
      }
    }
  };
  return {
    tick,
    route:{name,word:boats[0].car.word,pts},
    serves: id=>docks.some(b=>b.stop.id===id),
    untilDock: ()=>clock%interval<dwell ? 0 : interval-clock%interval,
  };
}

// T-4575 (round-7 audit: "the lagoon is nearly empty"). Hired gondolas out on
// the water (guide p. 195: $2 a person an hour): each keeps a closed round in
// the open middle of a lagoon, between the launches' two lines and 25 m or
// more from either, never calling at a landing. The rounds, the pace and the
// number of boats are illustrative (L-1933-lagoon-gondolas-4575).
export const gondolaRounds = {
  south: [[2187,-3430],[2183,-3480],[2182,-3540],[2186,-3600],[2196,-3636],[2212,-3644],
          [2224,-3628],[2228,-3580],[2228,-3520],[2226,-3460],[2218,-3424],[2202,-3414]],
  north: [[2152,-2500],[2148,-2560],[2150,-2630],[2158,-2672],[2172,-2684],[2186,-2672],
          [2192,-2630],[2194,-2560],[2190,-2500],[2180,-2468],[2166,-2466]],
};
function round(boats, lane, pace) {
  const path = new CatmullRomCurve3(lane.map(([e,n])=>new Vector3(e,n,0)), true);
  path.arcLengthDivisions = Math.ceil(path.getLength()*2);
  const length = path.getLength();
  const pos = new Vector3(), dir = new Vector3(), stern = new Vector3();
  let clock = 0;
  return dt => {
    clock += dt;
    for(let i=0;i<boats.length;i++){
      const {mesh,car,oar} = boats[i].away ?? boats[i];
      const u = ((clock*pace/length + i/boats.length)%1+1)%1, half = car.body.length/(2*length);
      path.getPointAt(u,pos);
      path.getPointAt((u+half)%1,dir);
      path.getPointAt((u-half+1)%1,stern);
      dir.sub(stern).normalize();
      mesh.rotation.y = Math.atan2(dir.y,dir.x);
      mesh.position.x = car.e = car.body.e = pos.x;
      mesh.position.z = -(car.n = car.body.n = pos.y);
      car.heading = (450-mesh.rotation.y*180/Math.PI)%360;
      car.speed = pace;
      car.stop = car.nextStop = null;
      if(oar){
        const phase = 2*Math.PI*(clock+i*.9)/2.6;
        oar.rotation.y = .31*Math.sin(phase);
        oar.rotation.x = .015+.068*Math.cos(phase);
      }
    }
  };
}

export function launchService(boats) {
  const services = [
    circuit('North and South Lagoons',boats.filter(b=>b.car.word==='launch'),145),
    circuit('Water Gate gondola',boats.filter(b=>b.car.word==='gondola'&&!b.round),100),
  ];
  const rounds = Object.keys(gondolaRounds).map(key=>[key,boats.filter(b=>b.round===key)])
    .filter(([,crew])=>crew.length).map(([key,crew])=>round(crew,gondolaRounds[key],1.05));
  const cars=boats.map(b=>b.car);
  function update(dt=0) {
    if(!Number.isFinite(dt)||dt<0)return;
    for(const run of services)run.tick(dt);
    for(const run of rounds)run(dt);
  }
  update(0);
  return {
    update,
    cars:()=>cars,
    waitFor(id) {
      const line=services.find(s=>s.serves(id));
      if(!line)return false;
      const dt=line.untilDock();
      if(dt>0)line.tick(dt+.001);
      return cars.some(c=>c.stop?.id===id);
    },
    stops:boats.filter(b=>b.stop).map(b=>b.stop),
    routes:services.map(s=>s.route),
    hold(id,on){
      const b=boats.find(b=>b.car.id===id);
      if(b&&(!on||b.car.stop))b.held=on;
    },
  };
}
