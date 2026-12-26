#!/usr/bin/env node
// General Exhibits and the public walks between Science and Twenty-third Street.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { WALK } = await import('../renderers/web/js/travel-settings.js');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { WALK23 } = await import('../renderers/web/js/surroundings-1933.js');

const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, yawDelta: 0, pitchDelta: 0, flying: false, clearLook() {} };

const routes=JSON.parse(await readFile(new URL('traces/fairgrounds/1933/lagoon-walks.json',dataBase),'utf8')).features;
const paths=[
  "West pavilion promenade",
  "South wing to General Exhibits",
  "Court of Honor north portico walk",
  "Hall of Science south entrance",
  "General Exhibits lagoon promenade",
  "Walk from the Hall of Science to Religion",
  "Concession and publishers link",
  "Monitor pavilion approach",
  "Hall of Religion rear walk",
  "Hall of Religion lagoon garden",
  "Hall of Religion auditorium walk",
  "Hall of Religion tower path",
  "Hall of Religion south garden walk",
  "General Exhibits gallery walk 1",
  "General Exhibits gallery walk 2",
  "General Exhibits gallery walk 3",
  "General Exhibits gallery walk 4",
  "General Exhibits gallery walk 5",
  "General Exhibits western gallery",
  "Garden of Comfort link",
  "Garden of Comfort kiosk row",
  "Garden of Comfort rear path",
  "Sinclair and Firestone promenade",
  "Diorama and restaurant walk",
  "Lunch room entrance",
  "Walgreen garden path",
  "Twenty-third Street main gate",
  "Western Midway boundary walk",
  "Firestone arcade approach",
  "Firehouse and workshops",
  "Storehouse passage",
  "Carpenter shop passage"
];
for (const detail of ['full', 'light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1933.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId: '1933', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const {state}=walker;
  let metres=0;
  // Start each incline between the numbered tower and its court. The
  // first three turn south on top of the arcade and then east towards
  // the next pavilion. The last ends at the oval hall.
  const ramps=[
    [[1951,-3230],[1951,-3224.28],[1910.45,-3225.29],[1911.64,-3263.05],[1941,-3262.85]],
    [[1952.54,-3300],[1952.54,-3294.46],[1912.83,-3295.45],[1914.02,-3333.22],[1943,-3333.02]],
    [[1954.14,-3370],[1954.14,-3364.64],[1915.21,-3365.61],[1916.4,-3403.38],[1946,-3403.18]],
    [[1955.73,-3440],[1955.73,-3434.82],[1917.59,-3435.77],[1918,-3449]]
  ];
  const roof=city.decks.find(d=>d.id==='general_exhibits:arcade').y;
  const walks=paths.map(name=>({name,line:routes.find(r=>r.name===name)?.line}));
  ramps.forEach((line,i)=>walks.push({name:'General Exhibits ramp '+(i+1),line,ramp:true}));
  // The western edge of the boundary walk meets the bottom tread. Walk
  // both sides of the span where the fence and forecourt lamps stand below.
  const W=WALK23, deck=city.decks.find(d=>d.id===W.id+':deck');
  const foot=Math.max(...city.decks.filter(d=>d.id?.startsWith(W.id+':stair:1:')).flatMap(d=>d.pts.map(p=>p[0])));
  const path=routes.find(r=>r.name==='Western Midway boundary walk');
  const i=path.line.findIndex(([,n])=>n<W.n);
  assert(i>0 && path.line[i-1][1]>=W.n+W.width/2 && path.line[i][1]<=W.n-W.width/2,'full landing width');
  for(const [e] of path.line.slice(i-1,i+1)) assert(Math.abs(e-path.width_m/2-foot)<.01,'east stair meets the Midway walk');
  for(const n of [W.n-.6,W.n+.6]) walks.push({name:'23rd Street steel walk',bridge:true,
    line:[[W.west-10,n],[W.west+1,n],[W.east-1,n],[foot+path.width_m/2,n]]});
  // Approach by the first court, then turn north over the Avenue.
  // A second line checks both directions across the newly accessible roof.
  const arcade=[1907.45,-3182.06], landing=[1928.6,-3113.45];
  walks.push({name:'First court to Science',upper:true,line:[
    [1925,-3181.84],arcade,[1906.25,-3145.15],[1907.58,-3136.59],
    [1911.58,-3128.91],[1917.8,-3122.87],[1928.6,-3118.6],landing
  ]});
  walks.push({name:'First terrace',upper:true,line:[
    [1925,-3181.84],arcade,[1908,-3193],[1947,-3193]
  ]});
  const avenue=routes.find(r=>r.name==='Avenue at the Sky Ride');
  const cross=avenue.line.findIndex(([e,n])=>e===1910.42&&n===-3126.15);
  assert(cross>0 && cross<avenue.line.length-1);
  walks.push({name:'Avenue beneath the viaduct',below:true,line:avenue.line.slice(cross-1,cross+2)});
  for(const {name,line,ramp,bridge,upper,below} of walks) {
    assert(line?.length>1,name);
    // Reverse the walk and change pace. Turn at the corners, without
    // teleporting to the other side of a wall or stepping over a pool.
    for(const sprint of [false,true]) {
      const [start,...points]=sprint?[...line].reverse():line;
      walker.teleport({local_e:start[0],local_n:start[1]});
      for(const point of points) {
        const [e,n]=point;
        let left=Math.hypot(e-state.e,n-state.n);
        if(!sprint)metres+=left;
        const speed=sprint?WALK.sprintSpeed:WALK.speed;
        while(left>.002) {
          const yawDelta=-Math.atan2(e-state.e,n-state.n)-state.yaw;
          walker.update(Math.min(.05,left/speed),{...move,sprint,yawDelta});
          const after=Math.hypot(e-state.e,n-state.n);
          assert(dry(state.e,state.n)&&!state.blocked&&after<left-.001&&Math.abs(after-(left-Math.min(.05*speed,left)))<.001,
            name+' blocked at '+state.e+', '+state.n+' approaching '+[e,n]);
          left=after;
        }
        if(upper || below) {
          const expected=upper && point!==line[0] ? roof : field.sample(e,n);
          assert(Math.abs(state.groundY-expected)<.002,name+' height at '+[e,n]+' is '+state.groundY);
        }
        if(ramp) {
          const expected=line.indexOf(point)>=2 ? roof : field.sample(e,n);
          assert(Math.abs(state.groundY-expected)<.002,name+' height at '+[e,n]+' is '+state.groundY);
        }
        if(bridge) {
          const expected=e>W.west && e<W.east ? deck.y : field.sample(e,n);
          assert(Math.abs(state.groundY-expected)<.002,name+' height at '+[e,n]+' is '+state.groundY);
        }
      }
    }
  }
  // Below that same span the visitor must still stop at the fence.
  walker.teleport({local_e:2003,local_n:W.n,yaw_deg:90,platformY:field.sample(2003,W.n)});
  for(let i=0;i<30;i++)walker.update(.05,move);
  assert(state.e>2004 && state.e<2005.8,'the 23rd Street fence still blocks passage at grade');
  // A turn from the middle of an incline cannot take the visitor off
  // its open rail. The tall cross hall also closes the upper approach.
  const stopAt=(e,n,direction,limit)=>{
    walker.teleport({local_e:e,local_n:n});
    const y=state.groundY;
    for(let i=0;i<12;i++)
      walker.update(.05,{...move,sprint:true,yawDelta:(direction>0?0:Math.PI)-state.yaw});
    assert(direction*(state.n-limit)<0 && direction*(state.n-n)>1,
      'edge at '+[e,n]+' ended at '+[state.e,state.n]);
    assert(Math.abs(state.groundY-y)<.07,'walked off upper approach');
  };
  stopAt(1928.6,-3114.5,1,-3112.1);
  walker.teleport({local_e:1906.2,local_n:-3146,yaw_deg:90,platformY:roof});
  for(let i=0;i<20;i++)walker.update(.05,{...move,sprint:true});
  assert(state.e>1908 && state.e<1910.1 && Math.abs(state.groundY-roof)<.002,
    'viaduct guard failed at '+[state.e,state.n,state.groundY]);
  stopAt(1930,-3224.8,-1,-3227);
  stopAt(1910.45,-3225.29,1,-3223);
  stopAt(1941,-3262.85,1,-3258.9);
  city.dispose();
  console.log(detail,walks.length,'lagoon routes,',metres.toFixed(1),'metres walked both ways');
}
