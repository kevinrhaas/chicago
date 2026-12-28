// SPDX-License-Identifier: GPL-3.0-or-later
// T-4667. The Official Guide names these games. The rules, painted sights,
// scoring and prize handover here are playable interpretations. The counter
// surfaces are those in stalls-1933.js. All distances are in metres.
import * as THREE from 'three';
import { gameStations1933 } from './game-stations-1933.js';

const games = [['hoop', 'Hoop-la'], ['roll', 'Rollaball'], ['fish', 'Fish Pond']];
const stand = 2.05, gravity = 9.81;
const cream = 0xfff0ca, blue = 0x1672d7, red = 0xc5342c, wood = 0x7b4828;
const gold = 0xffcf24, dark = 0x38241c;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = u => u*u*(3-2*u);

// A single active set of props. The local X axis follows the sill to
// the right and positive Z extends out toward the player in the lane.
function equipment(parent) {
  const materials = new Map();
  function mesh(shape, color, x, y, z) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({
      color, roughness: .68, emissive: color === gold ? 0x8f5200 : 0,
    }));
    const item = new THREE.Mesh(shape, materials.get(color));
    item.position.set(x, y, z);
    parent.add(item);
    return item;
  }
  function box(x,y,z,w,h,d,c) {
    return mesh(new THREE.BoxGeometry(w,h,d), c,x,y,z);
  }
  function ring(x,y,z,r,t,c) {
    const hoop = mesh(new THREE.TorusGeometry(r,t,8,40),c,x,y,z);
    hoop.rotation.x = Math.PI/2;
    return hoop;
  }
  function rod(r,c) {
    const item = mesh(new THREE.CylinderGeometry(r,r,1,8),c,0,0,0);
    const up = new THREE.Vector3(0,1,0), axis = new THREE.Vector3();
    return (a,b) => {
      axis.subVectors(b,a);
      item.scale.y = axis.length();
      item.position.lerpVectors(a,b,.5);
      item.quaternion.setFromUnitVectors(up,axis.normalize());
    };
  }
  function clear() {
    parent.traverse(child => child.geometry?.dispose());
    parent.clear();
    for (const material of materials.values()) material.dispose();
    materials.clear();
  }
  return { box, ring, rod, mesh, clear };
}

// A painted band marks the selected peg. A horizontal hoop clears the
// peg if the far corners of its square section fit inside the opening.
function hoopGame({box,ring}, target) {
  const z = -.214;
  box(target,1.285,z,.111,.09,.111,gold);
  const hoop = ring(0,0,0,.174,.016,blue);
  const flight = .51, fall = .5*gravity*flight*flight;
  const rest = 1.106;
  function pose(x,t) {
    // Aim at the centre of the board. A rim strike glances off to the
    // side of the peg instead of sliding straight through it.
    const nearest = Math.round(x/.51)*.51, offset = x-nearest;
    const miss = Math.abs(offset)>.084;
    const u = Math.min(1,t/flight), v = Math.max(0,t-flight);
    const deflect = miss ? Math.sign(offset)*(.249-Math.abs(offset)) : 0;
    const collision = ease(clamp((u-.84)/.16,0,1));
    hoop.position.set(x*(.91+.09*u)+deflect*collision,
      rest+.235*(1-u)+fall*u*(1-u)+.115*collision*(1-collision)
        +Math.max(0,.44*v-.5*gravity*v*v),
      z-.035+.45*(1-u));
    hoop.rotation.z = .13*Math.sin(2*Math.PI*u);
  }
  return { pose, duration:.7, hit:x=>Math.abs(x-target)<=.084 };
}

function rollGame({box,mesh}, target, pitch) {
  const slope = .336/.595, angle = Math.atan(slope);
  const floor = z => 1.044+(.134-z)*slope;
  const half = pitch/2-.17;
  for (const side of [-1,1]) {
    const stripe = box(target+side*half, floor(-.365)+.015,-.365,.028,.012,.144,gold);
    stripe.rotation.x = angle;
    box(target, floor(-.365+side*.055)+.015,-.365+side*.055,half*2,.012,.018,gold);
  }
  // The ball has a contrasting belt so the uphill rotation is visible.
  const radius = .054, ball = mesh(new THREE.SphereGeometry(radius,20,16),red,0,0,0);
  const belt = mesh(new THREE.TorusGeometry(radius-.002,.006,8,28),cream,0,0,0);
  const distance = .455/Math.cos(angle);
  const accel = gravity*Math.sin(angle)*5/7; // solid sphere rolling without slipping
  const climb = Math.sqrt(2*distance/accel);
  function pose(x,t) {
    const lane = Math.round(x/pitch)*pitch;
    const dx = clamp(x-lane, -pitch/2+.103,pitch/2-.103);
    const sink = Math.abs(dx) < half-radius;
    const back = t-climb, u = Math.min(climb,t);
    const s = accel*u*(climb-u/2) - (sink || back<0 ? 0 : .5*accel*back*back);
    const z = .09-s*Math.cos(angle);
    const drop = sink && back>0 ? Math.min(.075,.5*gravity*back*back) : 0;
    ball.position.set(lane+dx,floor(z)+radius/Math.cos(angle)-drop,z);
    ball.rotation.x = -s/radius;
    belt.position.copy(ball.position);
    belt.rotation.x = ball.rotation.x;
  }
  return { pose, duration:2*climb, hit:x=>Math.abs(x-target)<half-radius };
}

function floatDepth(x) {
  return Math.abs(Math.round(x/.36))%2 ? -.282 : -.052;
}

function pondGame({ring,rod,mesh}, target) {
  ring(target,1.182,floatDepth(target),.104,.025,gold);
  mesh(new THREE.CylinderGeometry(.024,.024,.086,12),gold,target,1.324,floatDepth(target));
  const pole = rod(.013,wood), line = rod(.0045,cream);
  const grip = new THREE.Vector3(.31,1.17,1.49);
  const tip = new THREE.Vector3(), hook = new THREE.Vector3();
  const eye = ring(0,0,0,.047,.009,red);
  // A small painted catch comes forward from the float as the line rises.
  const fish = mesh(new THREE.SphereGeometry(1,14,10),blue,0,0,0);
  fish.scale.set(.042,.083,.032);
  const tail = mesh(new THREE.ConeGeometry(.052,.061,4),red,0,0,0);
  const dot = mesh(new THREE.SphereGeometry(.009,8,6),cream,0,0,0);
  function pose(x,t) {
    const lower = ease(Math.min(1,t/.48));
    const lift = ease(clamp((t-.48)/.56,0,1));
    const caught = Math.abs(x-Math.round(x/.36)*.36)<.075 && t>.48;
    // Keep the cane in front of the hanging shelves. The line swings
    // in to the stem and then out to the clear side of the tank.
    tip.set(x,1.84-.14*lower+.3*lift,.14);
    hook.set(x,1.483-.18*lower+.39*lift,.09+(floatDepth(x)-.09)*lower*(1-lift));
    pole(grip,tip);
    line(tip,hook);
    eye.position.copy(hook);
    fish.visible = tail.visible = dot.visible = caught;
    fish.position.set(x,hook.y-.092,hook.z);
    tail.position.set(x,hook.y-.19,hook.z);
    dot.position.set(x+.013,hook.y-.05,hook.z+.026);
  }
  return { pose, duration:1.12, hit:x=>Math.abs(x-target)<.075 };
}

function sightOffset(x,kind) {
  // Include the pitch of the viewing camera. Interpolate between the
  // staggered fish stems so the sight moves continuously along the lip.
  const project = (position,z,y) =>
    position*(stand-.18+(1.65-1.052)*Math.tan(.2))/(stand-z+(1.65-y)*Math.tan(.2));
  if (kind==='roll') return project(x,-.365,1.34);
  if (kind==='hoop') return project(x,-.214,1.285);
  const i = clamp(Math.floor(x/.36),-3,2);
  const bead = k => project(.36*k,floatDepth(.36*k),1.18);
  return bead(i)+(bead(i+1)-bead(i))*(x/.36-i);
}

export function createMidwayGames({site, ground, world}) {
  const stations = gameStations1933(site);
  const level = stations.length
    ? Math.max(...site.parts.flatMap(part => part.pts.map(([e,n])=>ground(e,n)))) : 0;
  const bays = stations.map(({id, kind:index, xy}) => {
    const [kind,name] = games[index];
    const [e,n] = xy(0,stand), [a,b] = xy();
    return {id,kind,name,e,n,y:ground(e,n),yaw:Math.atan2(e-a,b-n)};
  });
  const group = new THREE.Group();
  group.name = 'Midway counter play';
  const kit = equipment(group);
  const rounds = new Map();
  let game = null, disposed = false;
  function stop() {
    if (!game) return;
    game = null;
    group.removeFromParent();
    kit.clear();
  }
  function start(bay) {
    const index = bays.indexOf(bay);
    if (disposed || index<0) return false;
    stop();
    const {xy, step, kind, row, bay:slot} = stations[index];
    const [e,n] = xy();
    group.position.set(e,level,-n);
    group.rotation.y = bay.yaw;
    world.add(group);
    const pitch = [.51,step*.74/3,.36][kind];
    const count = [5,3,7][kind];
    const span = [1.10,1.12,1.155][kind];
    const round = rounds.get(bay.id) ?? 0;
    // Cycle through the real positions without randomness or a price.
    const center = (count-1)/2;
    const first = (Math.floor(slot/3) + row)%(count-1);
    const initial = first<center ? first : first+1;
    const target = ((initial+round)%count-center)*pitch;
    const props = [hoopGame,rollGame,pondGame][kind](kit,target,pitch);
    const bead = kit.mesh(new THREE.SphereGeometry(.042,16,10),blue,0,0,0);
    const slider = kit.box(0,1.012,.18,.136,.024,.081,cream);
    kit.box(0,1.005,.19,2.18,.01,.041,dark);
    game = { ...props, span, bead, slider, bay, round, step, aiming:true, time:0 };
    aim(0);
    return true;
  }
  function aim(value) {
    if (!game?.aiming || !Number.isFinite(value)) return;
    const x = game.x = clamp(value,-1,1)*game.span;
    // Project the target onto the front lip from the standing point.
    const kind = game.bay.kind;
    const offset = sightOffset(x,kind);
    game.bead.position.set(offset,1.052,.18);
    game.slider.position.x = offset;
    game.pose(x,0);
  }
  function play() {
    if (!game?.aiming) return false;
    game.aiming = game.bead.visible = game.slider.visible = false;
    return true;
  }
  function update(dt) {
    if (!game || game.aiming || game.done || !(dt>0)) return null;
    const t = game.time = Math.min(game.time+dt,game.duration);
    game.pose(game.x,t);
    if (t<game.duration) return null;
    game.done = true;
    rounds.set(game.bay.id,game.round+1);
    const win = game.hit(game.x);
    if (win) {
      const x = -.37*game.step-.215;
      kit.box(x,1.09,.11,.29,.18,.20,red);
      kit.box(x,1.09,.11,.045,.183,.204,cream);
      kit.box(x,1.09,.11,.293,.184,.036,cream);
    }
    const messages = {
      hoop: ['Try for the marked peg.', 'Right over the peg!'],
      roll: ['Roll into the marked pocket.', 'Into the pocket!'],
      fish: ['Aim for the marked float.', 'You landed a fish!'],
    };
    return {win,detail:messages[game.bay.kind][Number(win)]};
  }
  function dispose() {
    stop();
    rounds.clear();
    disposed = true;
  }
  return {bays,start,aim,play,update,stop,dispose};
}
