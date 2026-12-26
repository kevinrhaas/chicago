// July 1933. Stops have fixed public access points. The passenger eye and
// the vehicle mesh use the same moving frame supplied by each renderer.
import { roomOf } from './ride-floors.js';
import { reducedMotion } from './motion.js';

const parked = (car,stop) => car.stop?.id === stop.id && Math.abs(car.speed) < .01;
const degrees = 180 / Math.PI;
const transfer = (car,stop) => Math.abs(car.y - (stop.y ?? car.y)) > 3
  || Math.hypot(car.e - stop.e, car.n - stop.n) > 8;

// T-4407: the 1893 fair's electric launches ride the same way, under their own year's stop ids.
export function fairTransit1933(services, reduce = reducedMotion, { year = '1933', base = null } = {}) {
  const stations = [], places = [];
  let active = null;
  for (const line of services) {
    const cars = line.cars();
    for (const stop of line.stops) {
      const car = cars.find(c => parked(c,stop)) ?? cars.find(c=>c.nextStop?.id===stop.id) ?? cars[0];
      const id = 'stop:'+year+':' + stop.id;
      const yaw = parked(car,stop) ? Math.atan2(car.e-stop.e,car.n-stop.n)*degrees : 0;
      stations.push({id,line,stop,word:car.word});
      places.push({id,platformY:car.word==='elevated train'||stop.raised?stop.y:undefined,e:stop.e,n:stop.n,yaw_deg:stop.yaw_deg ?? yaw,label:stop.name,
        sub:car.word+(line.closed?.() ? ' · Not running on this day' : ' · Interact to board'),from:'transit:'+year});
    }
  }

  function at({line,stop}) {
    return line.cars().find(c => parked(c,stop));
  }
  function boardable(e,n,reach,groundY) {
    const offers = [];
    for (const point of stations) {
      const {id, stop, word} = point;
      // A line with long platforms supplies its local point of access.
      // All other stops keep their fixed mark.
      const access=point.line.boardAt ? point.line.boardAt(stop,e,n,groundY) : stop;
      if (!access || Math.hypot(e-access.e,n-access.n)>reach) continue;
      if ((word==='elevated train'||stop.raised) && Number.isFinite(groundY) && Math.abs(groundY-stop.y)>1) continue;
      const car=at(point);
      // Offer the fixed stop even when the car is away. The ray for a
      // click can also hit the actual car alongside it.
      offers.push({id,kind:'fair',word:car?.word ?? word,name:stop.name,station:point,waiting:!car,closed:point.line.closed?.() ?? null,upperDeck:!!point.line.upperDeck,
        e:access.e,n:access.n,boardFrom:access.from,y:stop.y ?? car?.y ?? 0,length:1,width:0,height:2,yaw:0,speed:0,
        hit:car && (access.hit ?? {e:car.body?.e ?? car.e,n:car.body?.n ?? car.n,y:car.y,
          yaw:Math.PI-(car.travel ?? car.heading)/degrees, height:car.height ?? 3,
          width:2*car.halfWidth,length:car.body?.length ?? 5})});
    }
    return offers;
  }

  function prepare(offer,{upper=false}={}) {
    const {line,stop} = offer.station;
    if (line.closed?.()) return null;
    let car=at(offer.station);
    if (!car) {
      // "Wait and board" skips the wait on this line only. Keep the other
      // traffic and the fair clock untouched. Never board a moving car.
      if (line.waitFor) line.waitFor(stop.id);
      else for(let seconds=0;seconds<1800 && !at(offer.station);seconds++) line.update(1);
      car=at(offer.station);
    }
    if (!car) return null;
    // Deck choice belongs to this passenger only. Keep the car origin on
    // the lower floor for chase views, station picking and the next trip.
    active={line,id:car.id,rise:upper && line.upperDeck || 0};
    line.hold(car.id,true);
    line.riding?.(car.id,true);
    const name=line.upperDeck ? car.name+(active.rise?' · Upper deck':' · Lower deck') : car.name;
    // Transfer from the visitor's actual position. A long walk down the
    // platform must not be animated diagonally through several carriages.
    // (T-4407: a ship's gangway is walked first, and her inside stair passed in a fade: transit-ride.js)
    return {...car,name,kind:'fair',transfer:transfer(car,offer.boardFrom ?? stop)};
  }
  function seat(id) {
    if (id !== active?.id) return null;
    const car=active.line.cars().find(c=>c.id===id);
    if (!car) return null;
    const stop=car.stop && parked(car,car.stop) ? car.stop : null;
    // T-4413 land: from the driver's place the visitor walks off; never a cut
    return {...car,stop,y:car.y+(active.driven?0:active.rise),transfer:!active.driven && stop && transfer(car,stop),
      body:car.body ?? {e:car.e,n:car.n,y:car.y,length:5}};
  }
  // Kevin, 2026-12-25: the floor of the car the passenger rides, to walk about (ride-walk.js)
  function room(id) {
    if (id !== active?.id || active.driven) return null;
    const floor = roomOf(active.line.cars().find((c) => c.id === id));
    return floor && active.rise ? { ...floor, y: floor.y + active.rise } : floor;
  }
  // T-4407: a passenger where they stand: the visitor handed a launch's wheel back to her pilot.
  function seatAboard(car) {
    const line = services.find(l => l.owns ? l.owns(car.id) : l.cars().some(c => c.id === car.id));
    if (!line) return null;
    active = {line,id:car.id,rise:0};
    line.riding?.(car.id,true);
    return {...car,kind:'fair',transfer:false};
  }
  // T-4407: a ride of two moving strips (the Moving Sidewalk): the step between them, on foot over
  // the joint, and back to the slow one before getting off. Still the one boarding.
  const strips = id => id === active?.id ? active.line : null;
  const across = id => strips(id)?.across?.(id) ?? null;
  const cross = id => strips(id)?.cross?.(id) ?? false;
  const toAlight = (id,on) => strips(id)?.toAlight?.(id,on) ?? false;
  function walkOver(id,at) {
    const line=strips(id);
    if (!line?.walkOver) return null;
    const from=room(id);
    return line.walkOver(id,at) ? {from,to:room(id)} : null;
  }
  // T-4413 land: a line with a driver's place (`line.driver`, land-drive-1933.js) can be driven
  // by its passenger: handed over at the passenger's ask, taken back on getting off.
  const driverOf = id => id === active?.id ? active.line.driver ?? null : null;
  function controls(id) { return driverOf(id)?.controls?.(id) ?? null; }
  function take(id) {
    const d=driverOf(id);
    if (!d?.take) return false;
    active.line.hold(id,false);
    active.driven=d.take(id)!==false;
    return active.driven;
  }
  function give(id) {
    const d=driverOf(id);
    if (d && active.driven) { active.driven=false; d.give?.(id); }
  }
  function release(id) {
    if (id !== active?.id) return;
    give(id);
    active.line.hold(id,false);
    active.line.riding?.(id,false);
    active=null;
  }
  function update(dt) {
    if (!(dt>0 && Number.isFinite(dt))) return;
    const quiet=reduce();
    for (const line of services) if (!quiet || active?.line===line) line.update(Math.min(dt,1));
  }
  let map=null;
  function movers(){
    return services.flatMap(line=>line.cars()).filter(c=>linesByMode[c.word] && !c.still).map(c=>({
      e:c.body?.e ?? c.e,n:c.body?.n ?? c.n,heading:c.travel ?? c.heading,colour:linesByMode[c.word][1],
    }));
  }
  return {services,places,boardable,prepare,seat,room,seatAboard,release,update,movers,controls,take,give,across,cross,toAlight,walkOver,
    drive(id,ctl,dt) { return driverOf(id)?.drive?.(id,ctl,dt) ?? null; },
    get map() { return map ??= transitMap(services,stations,typeof base==='function' ? base() : base); },
    hold(id,on) { if (id===active?.id) active.line.hold(id,on); }};
}

// Match the Stops filter and the 1871 map convention. Only draw lines
// with an actual path. The Midway symbols mark their entrance gates.
const linesByMode = {
  'elevated train': ['South Side Elevated', '#8cc0ff'],
  // 1893 (T-4414): the drawn lines keep context.js's colours.
  'Intramural train': ['Intramural Railway', '#ad663b'],
  'Alley L train': ['South Side Rapid Transit', '#8cc0ff'],
  'Illinois Central train': ['Illinois Central', '#c9a8f7'],
  'moving sidewalk': ['Moving Sidewalk', '#e3c770'],
  'miniature train': ['Miniature railroad', '#9cdc87'],
  'electric train': ['Illinois Central', '#c9a8f7'],
  'bus': ['Greyhound', '#ffc650'],
  'transfer bus': ['Cermak transfer', '#ffae84'],
  'launch': ['Lagoon shuttle', '#77daf5'],
  'electric launch': ['Electric launches', '#77daf5'],
  'gondola': ['Gondola', '#deb583'],
  'roller chair': ['Roller chair', '#eba4c6'],
  'rickshaw': ['Rickshaw', '#d0dd8a'],
  'Sky Ride car': ['Sky Ride', '#fa7869'],
};
const midway = ['Midway rides','#97df9d'];
function transitMap(services,stations,base) {
  const keys=new Map();
  // T-4414: 1893 keeps its drawn railway lines (context.js transitMap) and adds the stops.
  for (const k of base?.key ?? []) keys.set(k.label,k);
  function style(word) {
    const [label,colour]=linesByMode[word] ?? midway;
    keys.set(label,{label,colour,stop:label===midway[0]});
    return colour;
  }
  const stops=stations.map(({stop,word})=>({
    at:[stop.e,stop.n],name:stop.name,colour:style(word),
    shape:word.endsWith('train')?'square':'ring',
  }));
  const lines=[...(base?.lines ?? []),...services.flatMap(line=>line.routes ?? []).map(({pts,word,name})=>({
    name,pts,colour:style(word),weight:1.05,
  }))];
  const towers=stations.filter(s=>s.word==='Sky Ride car');
  if (towers.length===2) {
    lines.push({name:'Sky Ride',colour:style('Sky Ride car'),weight:1.1,
      pts:towers.map(({stop:s})=>[s.e,s.n])});
  }
  return {lines,stops,key:[...keys.values()]};
}
