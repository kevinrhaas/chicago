// Guide, foldout and pp. 143–44, 195. Controls in scene metres east and
// south, following the two hatched lines between the surveyed features.
// The offsets and terminal bends are reconstructed, not survey readings.
const mainland=[
  [1888,2410],[1886,2428],[1884,2441],[1884,2464],[1880,2483],[1870,2495],[1874.8,2517],
  [1879.35,2542],[1883.7,2701.9],[1881.2,2841],[1881,2886],[1834,2886],[1832,3004],
  [1806,3024],[1806,3111],[1822,3171],[1843,3290],[1876,3446],[1890,3570],
  [1952,3730],[1997,3844],[2047,3990],[2051,4028],[2077,4093],[2079,4130],[2075,4215],[2091,4345],[2160,4500],
  [2200,4670],[2245,4840],[2268,4920],[2316,5040],[2378,5124],[2402,5144],
  [2395,5197],[2403,5250],[2425,5291],[2455,5311],[2471.3,5360],[2492.6,5435],
  [2506,5478],[2529,5551],[2549,5609],[2579.7,5702.1],[2623.5,5836.6],[2641.6,5890.9],
  [2669.1,5954.7],[2699.2,6027.2],[2730.8,6094.7],[2762.9,6163.6],[2794.4,6234.2],
  [2821.3,6291.9],[2843,6336]
];
const island=[
  [2042,2287],[2107.5,2284.9],[2230.2,2283.2],[2260,2281],[2289,2283],[2317,2304],
  [2482,2301],[2509,2301],[2514,2321.4],[2391,2410],[2391,2484],[2393,2616],[2398,2636],
  [2331,2731],[2330,2770],[2311,2820],[2301,2873],[2346,2892],[2381,2912],
  [2382,2932.5],[2409,2934],[2408,3000],[2410,3065],[2412,3114],[2433,3160],
  [2434,3196],[2426,3308],[2432,3380],[2450,3413],[2452,3455],[2442,3490],
  [2460,3638],[2462,3684],[2432,3697],[2360,3697],[2352,3677],[2354,3647]
];
import { BUS_HITCH, BUS_WHEEL, busSteer } from './bus-wheel-1933.js';
import { PACES, speedStep, laneStep, laneHome, controlWords, standHere } from './land-drive-1933.js';

const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=([x,y],[u,v],f)=>[x+(u-x)*f,y+(v-y)*f];
function unit(a,b) { const d=gap(a,b);return [(b[0]-a[0])/d,(b[1]-a[1])/d]; }

// Join two right-hand lanes around each terminus, offsetting both sides
// of the centre line at the bisector so the lanes stay parallel in curves.
function lanes(line){
  return line.map(([x,y],i)=>{
    const [u,v]=unit(line[Math.max(0,i-1)],line[Math.min(line.length-1,i+1)]);
    return [x-1.83*v,y+1.83*u];
  });
}
export function circuit(isle){
  const line=isle?island:mainland;
  const south=isle?[[2356,3610],[2332,3609],[2332,3629]]:[[2841.9,6351],[2843,6374],[2820,6388],[2820,6404],[2842,6403],[2856,6380]];
  const north=isle?[[2037,2285],[2036,2245],[2004,2245],[2006,2289]]:
    [[1942,2408],[1942,2334],[1912.89,2310.64],[1883,2306],[1883,2376]];
  const pts=[...lanes(line),...south,...lanes([...line].reverse()),...north];
  const path=[];
  for(let i=0;i<pts.length;i++){
    const b=pts[i], prev=pts.at(i-1), next=pts[(i+1)%pts.length];
    const a=mix(b,prev,Math.min(.48,19/gap(b,prev)));
    const c=mix(b,next,Math.min(.48,19/gap(b,next)));
    for(let j=0;j<=24;j++){
      const t=j/24;
      path.push(mix(mix(a,b,t),mix(b,c,t),t));
    }
  }
  path.push(path[0]);
  return path;
}

const mainStops=[
  [201,'stadium','Soldier Field'],[480,'sky','Sky Ride west tower'],
  [1020,'exhibits','General Exhibits'],[1420,'firestone','Firestone'],
  [1920,'midway','Midway'],[2260,'fort','Fort Dearborn'],[2630,'homes','Model homes'],
  [2927.25,'transfer','31st Street'],[3430,'travel','Travel and Transport'],
  [3910,'rail','Railroad exhibition'],[4213.75,'south','South Entrance'],
  [4880,'pageant','Wings of a Century'],[5440,'motors','General Motors'],
  [5850,'homes_back','Model homes'],[6580,'midway_back','Midway'],
  [6900,'paris','Streets of Paris'],[7350,'exhibits_back','General Exhibits'],
  [7760,'press','Press Building'],[8270,'stadium_back','Soldier Field'],
  [8656.5,'terminal','North Entrance · mainland'],[8726,'loop','North Entrance · return loop']
];
const islandStops=[
  [17.25,'bridge','North Entrance · island'],[526.25,'adler','Adler Planetarium'],
  [796,'foods','Foods and Agriculture'],[991,'federal','Federal Building'],
  [1245,'east','Sky Ride east tower'],[1470,'electrical','Electrical Group'],
  [1700,'enchanted','Enchanted Island'],[2160.5,'venetian','Venetian Bridge'],
  [2780,'enchanted_back','Enchanted Island'],[2990,'electrical_back','Electrical Group'],
  [3210,'east_back','Sky Ride east tower'],[3440,'federal_back','Federal Building'],
  [3630,'foods_back','Foods and Agriculture'],[3930,'adler_back','Adler Planetarium']
];

// The long saloon cuts across the opposite lane at several tight bends.
// For each pair of overlapping swept envelopes, admit one direction at
// a time. The four chainages are the outbound and return entry and exit
// in metres along the circuit, including steering clearance.
const mainlandBends=[
  [10,132,8419,8526],[451,567,7984,8089],[623,710,7840,7928],
  [1999,2059,6497,6527],[2871,2950,5582,5676],[2978,3114,5415,5549],
  [4180,4200,4341,4371]
];
const islandBends=[
  [2,34,4410,4423],[242,331,4109,4194],[464,524,3888,3971],
  [616,709,3716,3795],[847,897,3515,3579],[957,1045,3364,3455],
  [1088,1283,3131,3343],[1405,1509,2908,3009],[1675,1853,2584,2739],
  [1987,2063,2346,2445],[2090,2163,2253,2341]
];

function route(isle,ground){
  const path=circuit(isle), at=[0];
  for(let i=1;i<path.length;i++) at.push(at[i-1]+gap(path[i-1],path[i]));
  const length=at.at(-1);
  const ahead=(s,t)=>(t-s+length)%length;
  function point(s){
    const d=(s+length)%length;
    let a=0,b=at.length-1;
    while(b-a>1){
      const m=(a+b)>>1;
      if(at[m]>d)b=m;else a=m;
    }
    return mix(path[a],path[b],(d-at[a])/(at[b]-at[a]));
  }
  function pose(s){
    const [e,z]=point(s), [u,v]=unit(point(s-3),point(s+3));
    return {e,n:-z,u,v,heading:(Math.atan2(u,-v)*180/Math.PI+360)%360};
  }
  // The level timber deck extends to the two abutments, well past the
  // shoreline. Sample its ends even when the wheels are over lagoon water.
  const deck=isle?Math.max(ground(2088.465,-2285.196),ground(2251.197,-2282.933))+.13:0;
  function road(e,n){
    if(isle&&e>2081&&e<2259&&n>-2295){
      const blend=Math.max(0,Math.min(1,(e-2081)/7,(2259-e)/7));
      return deck*blend+(1-blend)*(ground(e,n)+.082);
    }
    return ground(e,n)+.082;
  }
  const stops=(isle?islandStops:mainStops).map(([s,key,label])=>{
    const p=pose(s);
    // At the front step opening, outside the swept body but inside
    // the ropes. These are reconstruction controls, not station numbers.
    const dest=isle?(s<2160?'Venetian Bridge':'North Entrance'):(s<4213||s>8600?'South Entrance':'North Entrance');
    const e=p.e+.49*p.u-2.22*p.v,n=p.n-.49*p.v-2.22*p.u;
    return {s,key,pose:p,e,n,y:ground(e,n),yaw_deg:(p.heading+270)%360,id:'greyhound_'+key,name:label+' → '+dest};
  });
  const bends=(isle?islandBends:mainlandBends).flatMap(([a,b,c,d])=>[[a,c,d],[c,a,b]]);
  return {isle,point,pose,length,stops,ahead,road,bends};
}

export function busService(ground){
  const routes=[route(false,ground),route(true,ground)],fleet=[];
  const stops=routes.flatMap(r=>r.stops);
  function add(key,mesh,footprint){
    const route=routes.find(r=>r.stops.some(x=>x.key===key));
    const i=route.stops.findIndex(x=>x.key===key);
    const stop=route.stops[i];
    footprint.moving=true;
    const car={id:mesh.name,name:'Greyhound auto-liner · '+(route.isle?'island':'mainland'),
      word:'bus',body:{length:15.1},height:2.68,halfWidth:1.34,seated:true,speed:0,stop,nextStop:route.stops[(i+1)%route.stops.length]};
    fleet.push({car,route,mesh,footprint,s:stop.s,metres:0,i,wait:14,held:false});
    move(fleet.at(-1));
  }
  function move(bus){
    const {route,mesh,footprint,s,car}=bus;
    // T-4413 land: the wheel may take her anywhere across her paved road (lat m to the left of
    // her lane, swing her nose off it); handed back, the driver eases her onto her lane again.
    const lane=bus.lane, p=route.pose(s), lat=lane?.lat ?? 0;
    const heading=(p.heading-(lane?.swing ?? 0)+360)%360, h=heading*Math.PI/180;
    const u=Math.sin(h), v=-Math.cos(h), e=p.e+lat*p.v, n=p.n+lat*p.u, base=route.road(e,n);
    const ahead=route.pose(s+5).heading;
    const turn=((heading-ahead+540)%360-180)*Math.PI/180;
    // Limit hitch swing within the headroom of the narrow transit lanes.
    bus.hitch=Math.max(-.11,Math.min(.11,turn));
    mesh.roll(bus.metres,bus.hitch);
    mesh.position.set(e,base,-n);
    mesh.rotation.y=(90-heading)*Math.PI/180;
    footprint.top=base+2.68;
    for(let i=0;i<4;i++){
      const x=i===1||i===2?7.55:-7.55,y=i>=2?1.34:-1.34;
      footprint.pts[i][0]=e+x*u+y*v;
      footprint.pts[i][1]=n-x*v+y*u;
    }
    car.body.e=e;car.body.n=n;car.body.y=base;car.travel=heading;
    if(bus.driven){
      // T-4413 land: the visitor at the wheel, in the driver's own place in the tractor's cab
      // (fair-buses-1933.js driver(): 5.1 m ahead, 0.4 m left), the eye just before his face.
      car.e=e+5.3*u+.405*v;car.n=n-5.3*v+.405*u;
      car.y=base+.58;car.heading=heading;car.floor=null;
      return;
    }
    // The rider sits facing the open side, not the tractor.
    car.e=e+.49*u-.36*v;car.n=n-.49*v-.36*u;
    car.y=base+.6;car.heading=(heading+90)%360;
    car.floor={plan:'greyhound',e,n,y:car.y,heading};
  }
  function step(dt){
    for(const bus of fleet){
      if(bus.held||bus.driven)continue;
      const {route,car}=bus;
      // T-4413 land: handed back off her lane, the driver eases her onto it as she goes on
      if(bus.lane&&car.speed>.3&&laneHome(bus.lane,dt))bus.lane=null;
      if(bus.wait>0){
        bus.wait=Math.max(0,bus.wait-dt);
        continue;
      }
      const left=route.ahead(bus.s,car.nextStop.s);
      let free=left;
      for(const other of fleet) if(bus!==other&&route===other.route)
        free=Math.min(free,Math.max(0,route.ahead(bus.s,other.s)-20));
      for(const [entry,start,end] of route.bends){
        const toEntry=route.ahead(bus.s,entry);
        if(toEntry>30||toEntry>free+1)continue;
        for(const other of fleet){
          if(other.route===route&&other.s>=start&&other.s<=end)
            free=Math.min(free,Math.max(0,toEntry-.5));
        }
      }
      // Ease into the brake zone on approach, and slow for the bends.
      const turn=Math.abs((route.pose(bus.s+15).heading-route.pose(bus.s).heading+540)%360-180);
      const target=Math.min(route.isle?5.6:7.6,Math.sqrt(2.4*free),Math.sqrt(1420/(turn+1)));
      car.speed=Math.max(car.speed-1.5*dt,Math.min(target,car.speed+1.15*dt));
      const run=Math.min(free,dt*car.speed);
      if(run>0)car.stop=null;
      bus.metres+=run;
      bus.s=(bus.s+run)%route.length;
      if(left-run<.001){
        bus.i=(bus.i+1)%route.stops.length;
        bus.s=car.nextStop.s;car.stop=car.nextStop;
        car.nextStop=route.stops[(bus.i+1)%route.stops.length];
        car.speed=0;bus.wait=14;
      }
      move(bus);
    }
  }
  // T-4413 land: the wheel of an auto-liner. The visitor drives her along her own road, anywhere
  // across its paving, at the fair's pace; the bus behind keeps its distance, and she cannot be
  // run into the bus ahead. Handed back, her driver takes her on to her next stop and her
  // round goes on from there: nobody waits at a stop for a bus that never comes.
  const find=id=>fleet.find(b=>b.car.id===id);
  const nextAhead=(bus)=>{
    let best=null,d=Infinity;
    for(const [i,stop] of bus.route.stops.entries()){
      const a=bus.route.ahead(bus.s,stop.s);
      if(a>.5&&a<d){d=a;best=i;}
    }
    return best;
  };
  const LAT=[-.45,2.2];
  const driver={
    controls:id=>find(id)?controlWords('wheel'):null,
    take(id){
      const bus=find(id);
      if(!bus)return false;
      bus.lane??={lat:0,swing:0};
      bus.driven={speed:bus.car.speed,back:0};
      bus.held=false;bus.wait=0;
      move(bus);
      return true;
    },
    drive(id,ctl,dt){
      const bus=find(id);
      if(!bus?.driven)return null;
      const {route,car}=bus,st=bus.driven;
      let room=Infinity,roomBack=Infinity,held=null;
      for(const other of fleet){
        if(other===bus||other.route!==route)continue;
        room=Math.min(room,route.ahead(bus.s,other.s)-17);
        roomBack=Math.min(roomBack,route.ahead(other.s,bus.s)-17);
      }
      const ds=speedStep(st,ctl,PACES.greyhound,dt,room,roomBack);
      if(ctl?.throttle>.12&&room<2)held='a bus ahead';
      const kerb=laneStep(bus.lane,ctl?.steer,ds,dt,...LAT);
      held??=kerb;
      bus.s=(bus.s+ds+route.length)%route.length;
      bus.metres+=ds;
      const i=nextAhead(bus);
      if(i!==null){bus.i=(i-1+route.stops.length)%route.stops.length;car.nextStop=route.stops[i];}
      car.speed=Math.abs(st.speed);
      car.stop=null;
      if(car.speed<.05){
        // standing: at a stop's sign, that stop; anywhere else, down beside her open side
        const at=route.stops.find(x=>Math.min(route.ahead(bus.s,x.s),route.ahead(x.s,bus.s))<4);
        const p=route.pose(bus.s),lat=bus.lane.lat-2.22;
        car.stop=at??standHere(car.id,p.e+.49*p.u+lat*p.v,p.n-.49*p.v+lat*p.u);
      }
      move(bus);
      return {speed:st.speed,held,over:st.over};
    },
    give(id){
      const bus=find(id);
      if(!bus?.driven)return;
      const v=Math.max(0,bus.driven.speed);
      bus.driven=null;
      const i=nextAhead(bus);
      if(i!==null){bus.i=(i-1+bus.route.stops.length)%bus.route.stops.length;bus.car.nextStop=bus.route.stops[i];}
      bus.car.stop=null;bus.car.speed=v;bus.wait=0;
      move(bus);
    },
  };
  const mapRoutes=routes.map(r=>{
    const count=Math.ceil(r.length/15);
    const pts=Array.from({length:count+1},(_,i)=>{
      const [e,z]=r.point(r.length*i/count);
      return [e,-z];
    });
    return {word:'bus',name:'Greyhound · '+(r.isle?'island':'mainland'),pts};
  });
  // Run the pavement beneath the existing .082 m fair walks. Leave the
  // timber crossing alone. Give both tracks a light tyre wear gradient.
  function pave(quad){
    for(const route of routes){
      const count=Math.ceil(route.length/3);
      let last;
      for(let i=0;i<=count;i++){
        const p=route.pose(route.length*i/count);
        const bridge=route.isle&&p.e>2086&&p.e<2254&&p.n>-2295;
        const row=[-1.83,-1.31,-.92,.92,1.31,1.83].map(y=>{
          const e=p.e+y*p.v,n=p.n+y*p.u;
          return [e,n,ground(e,n)+.069];
        });
        if(!bridge&&last)for(let j=0;j<5;j++)
          quad(last[j],row[j],row[j+1],last[j+1],j%2?'#817b71':'#8a857b');
        last=bridge?null:row;
      }
    }
  }
  // T-4390: each coach's driver in the tractor's cab as it lies at the hitch (fair-riders-1933.js),
  // his wheel turned as she steers; nobody there while the visitor drives.
  function seated(){
    const [x,y,z]=BUS_WHEEL.seat;
    return fleet.map((bus,i)=>{
      const {body,travel}=bus.car,turn=bus.hitch??0,h=travel*Math.PI/180,c=Math.cos(turn),s=Math.sin(turn);
      const u=Math.sin(h),v=-Math.cos(h),dx=x-BUS_HITCH,a=BUS_HITCH+dx*c-y*s,b=dx*s+y*c;
      return {key:bus.car.id,kind:'driver',sex:'m',look:i,e:body.e+a*u+b*v,n:body.n-a*v+b*u,y:body.y+z,
        heading:(travel-turn*180/Math.PI+360)%360,steer:busSteer(turn),hidden:!!bus.driven};
    });
  }
  return {stops,add,pave,routes:mapRoutes,driver,seated,
    cars:()=>fleet.map(b=>b.car),
    hold(id,on){const b=fleet.find(b=>b.car.id===id);if(b)b.held=on&&!!b.car.stop&&!b.driven;},
    update(dt){
      if(!Number.isFinite(dt))return;
      while(dt>0){const t=Math.min(.1,dt);step(t);dt-=t;}
    }
  };
}
