import { skySeats, SKY_CUSHION } from './sky-passengers-1933.js';
// Lohr, Fair Management, pp. 173 and 232–233. A car comes off the haul
// rope, rounds the back of the tower on rigid rails and takes the other
// span. The dwell and acceleration times are inferred. See SKY-SERVICE.md.
const topSpeed=500*.3048/60;
const ramp=10, dwell=24;
export const fleet=10, track=11.6, tail=10.5, panels=20;
// Local finished floor heights below the running rope, shared with the coachwork.
export const lowerFloor=-5.58, upperFloor=-3.185;
export const trackHeight=219*.3048;
export const cableDrop=t=>4*1.25*t*(1-t);

export function skyService(west,east,span,ground,place) {
  const de=(east.e-west.e)/span,dn=(east.n-west.n)/span;
  const turns=Math.PI*track;
  const run=span+2*tail+turns;
  const ride=run/topSpeed+ramp;
  const leg=dwell+ride;
  const stops=[west,east].map((tower,i)=>{
    const a=i?-12.75:12.75,v=i?-7:7,e=tower.e+a*de-v*dn,n=tower.n+a*dn+v*de;
    return {id:i?'sky_island':'sky_mainland',name:i?'Sky Ride · Northerly Island':'Sky Ride · Mainland',
      e,n,y:ground(e,n),yaw_deg:(Math.atan2(de,dn)*180/Math.PI+(i?360:540))%360};
  });
  const cars=Array.from({length:fleet},(_,i)=>({
    id:'sky_rocket_'+(i+1), name:i===0?'Sky Ride · Brother Crawford':'Sky Ride · Rocket '+(i+1), word:'Sky Ride car',
    halfWidth:1.55, height:5.25, seated:true, body:{length:7.8}
  }));
  let clock=0;
  const holds=new Set();
  function update(dt=0) {
    if (dt>0 && !holds.size) clock=(clock+dt)%(2*leg);
    for(const [i,car] of cars.entries()) {
      const phase=(clock+i*2*leg/fleet)%(2*leg);
      const eastbound=phase<leg;
      const t=Math.max(0,phase%leg-dwell);
      const speed=topSpeed*Math.min(1,t/ramp,(ride-t)/ramp);
      const distance=t<ramp ? .5*t*speed : t<=ride-ramp ?
        topSpeed*(t-ramp/2) : run-.5*(ride-t)*speed;
      // The second half is the first rotated 180 degrees about the span
      // centre. The tangent is continuous at each end of the rear bend.
      const angle=Math.max(0,Math.min(Math.PI,(distance-span-tail)/track));
      const ca=Math.cos(angle),sa=Math.sin(angle), dir=eastbound?1:-1;
      const along=distance<span+tail ? distance : distance<span+tail+turns ?
        span+tail+track*sa : span+run-distance;
      const x=eastbound?along:span-along, y=-dir*track*ca;
      const e=west.e+x*de-y*dn, n=west.n+x*dn+y*de;
      const fe=dir*(de*ca-dn*sa),fn=dir*(dn*ca+de*sa);
      // Interpolate the actual straight sections of the modelled track.
      const u=Math.max(0,Math.min(1,x/span)), j=Math.floor(u*panels);
      const d=cableDrop(j/panels), drop=d+(u*panels-j)*(cableDrop((j+1)/panels)-d);
      const z=west.base+(east.base-west.base)*u+trackHeight-drop;
      place(i,e,n,z,Math.atan2(fn,fe));
      // The central benches face the glass, outward from the loop. Put
      // the eye in the broad side light, clear of the inclined mullion.
      car.e=e+1.32*fe+.82*fn;
      car.n=n+1.32*fn-.82*fe;
      car.y=z+lowerFloor;
      car.body.e=e; car.body.n=n; car.body.y=car.y;
      car.travel=(Math.atan2(fe,fn)*180/Math.PI+360)%360;
      car.heading=(car.travel+90)%360;
      car.speed=speed;
      Object.assign(car.floor??={plan:'rocket'},{e,n,y:car.y,heading:car.travel});
      car.stop=t===0 ? stops[eastbound?0:1] : null;
      car.nextStop=stops[eastbound?1:0];
    }
  }
  update();
  // T-4390: the riders' seats as the cars lie now (fair-riders-1933.js), each facing out over the side.
  const riders=cars.map((car,i)=>skySeats(i+1).map((seat,j)=>({key:car.id+':'+j,kind:'rider',sex:seat.sex,look:seat.v,seat,car})));
  function seated() {
    return riders.flat().map(r=>{
      const h=r.car.travel*Math.PI/180,fe=Math.sin(h),fn=Math.cos(h),{x,y,side,upper}=r.seat,{e,n,y:floor}=r.car.body;
      return {key:r.key,kind:r.kind,sex:r.sex,look:r.look,e:e+x*fe-y*fn,n:n+x*fn+y*fe,
        y:floor+(upper?upperFloor-lowerFloor:0)+SKY_CUSHION,heading:(r.car.travel-90*side+360)%360};
    });
  }
  return {upperDeck:upperFloor-lowerFloor,stops,cars:()=>cars,seated,update,
    hold(id,on) {
      if(!on) holds.delete(id);
      // Keep dispatch spacing when a step-on or step-off animation
      // straddles the end of the dwell.
      else if(cars.some(car=>car.id===id&&car.stop)) holds.add(id);
    }
  };
}
