// SPDX-License-Identifier: GPL-3.0-or-later
// Execute the native shared clock/latches, actor update and route; no browser or copied clock implementation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { THREE, createHumanExpression, expressionTestScope } from './human_expression_test_scope.mjs';
import { createApproachPlanner } from '../renderers/web/js/human-approach.js';

// Match native source blocks in both LF and CRLF checkouts.
const readSource = async (name) => (await readFile(new URL(`../renderers/web/js/${name}`, import.meta.url), 'utf8'))
  .replaceAll('\r\n', '\n');
const main = await readSource('main.js');
const engine = await readSource('humans.js');
const { standaloneExpressionPool } = expressionTestScope(engine, THREE);
const standing = await readSource('standing-horses.js');
function required(match, label) { assert(match, `Actual native ${label} must resolve`); return match; }
const clockSource = required(main.match(/function tick\([^\n]*\) \{([\s\S]*?)\n    if \(!gateOpen\)/), 'tick clock')[1];
const call = required(main.match(/api\.humans\?\.update\([^;]+;/g)?.filter(s => s.includes('walker.state')), 'human update calls');
assert.equal(call.length, 1, 'One native human update per tick');
const horseCall = required(main.match(/standingHorses\.update\(camera, [^;]+;/), 'standing update')[0];
const latches = required(main.match(/  let visualClockReset = true;([\s\S]*?)\n  crashGuard\.watchContext/), 'visible clock event latches')[0].replace(/\n  crashGuard\.watchContext$/, '');
const hold = required(main.match(/    setAnimationHold\(on\) \{([\s\S]*?)\n    \},/), 'animation hold')[1];
const pause = required(main.match(/gateOpen = true;\s*visualClockReset = true;/), 'pause clock reset')[0];
const enter = required(main.match(/gateOpen = false;\s*visualClockReset = true;/), 'entry clock reset')[0];
function bus(extra = {}) {
  const handlers = new Map();
  return {...extra, addEventListener(name, fn) { const rows = handlers.get(name) ?? []; rows.push(fn); handlers.set(name, rows); },
    fire(name) { for (const fn of handlers.get(name) ?? []) fn(); }};
}
function clockHarness(absent = false) {
  const document = bus({hidden:false}), window = bus(), dom = bus(), loops = [], calls = [], horses = [];
  const camera = {}, state = {}, clock = {delta:0, reads:0, getDelta() { this.reads++; return this.delta; }};
  const api = absent ? {} : {humans:{update(dt, c, s, visualDt) { assert.strictEqual(c, camera); assert.strictEqual(s, state); calls.push({dt, visualDt}); }}};
  const standingHorses = {update(c, dt, options) { assert.strictEqual(c,camera); horses.push({dt,...options}); }};
  const factory = new Function('document','window','renderer','clock','api','camera','walker','standingHorses','paceGpu','clearFrameEnd', `
    let animationHold = false, gateOpen = false, contextPaused = false;
    const frameLoop = () => {}, contextNeedsReload = () => false;
    ${latches}
    return {
      tick() { ${clockSource}\n${call[0]}\n${horseCall}\nreturn {frameDt, dt, visualDt}; },
      hold(on) { ${hold} }, pause() { ${pause} }, enter() { ${enter} },
      state() { return {visualClockReset,contextPaused}; }
    };`);
  const gl = {}, cleared = [];
  const native = factory(document,window,{domElement:dom,getContext:()=>gl,setAnimationLoop(fn) { loops.push(fn); }},clock,api,camera,{state},standingHorses,true,context=>cleared.push(context));
  return {document,window,dom,calls,horses,loops,gl,cleared,...native,tick(delta) { clock.delta = delta; const before = clock.reads; const row = native.tick(); assert.equal(clock.reads-before,1,'Consume the native clock once per tick'); return row; }};
}
function total(deltas, held = false, gated = false) {
  const h = clockHarness(); if (held) h.hold(true); if (gated) h.pause();
  let elapsed = 0; for (const delta of deltas) elapsed += h.tick(delta).frameDt;
  return elapsed;
}
// Original bounded locomotion/hold assertions remain; cosmetic idle is a separate fourth argument.
assert(Math.abs(total(Array(4).fill(.25))-1)<1e-12, 'Four slow frames must advance one second');
assert(Math.abs(total(Array(60).fill(1/60))-1)<1e-12, 'Fast/slow native locomotion time must match');
assert.equal(total([1]),.25,'Long pauses retain the quarter-second locomotion clamp');
assert.equal(total([.2,.2],true),0,'Capture hold stops human locomotion');
assert.equal(total([.2,.2],false,true),0,'Arrival gate stops human locomotion');
clockHarness(true).tick(.2); // An absent human layer is a normal year/scene case.
const h = clockHarness();
assert.equal(h.tick(25).visualDt,0,'First real frame cannot consume unseen visual time');
assert.deepEqual(h.tick(1.75),{frameDt:.25,dt:.05,visualDt:1.75},'Slow visible idle keeps wall time; locomotion/effects remain bounded');
assert.deepEqual(h.calls.at(-1),{dt:.25,visualDt:1.75},'Only the human fourth argument receives raw cosmetic time');
assert.deepEqual(h.horses.at(-1),{dt:1.75,paused:false,visualFrame:true},'Standing horse gets the same separate cosmetic time');
h.hold(true); assert.deepEqual(h.tick(.2),{frameDt:0,dt:0,visualDt:0});
h.hold(false); assert.equal(h.tick(20).visualDt,0,'Resuming a hold rejects its invisible interval');
assert.equal(h.tick(.2).visualDt,.2);
h.hold(true); h.hold(false); assert.equal(h.tick(20).visualDt,0,'Hold/resume also resets when no held tick occurred');
h.pause(); assert.equal(h.tick(.2).frameDt,0); h.enter(); assert.equal(h.tick(20).visualDt,0,'World entry resets the visual interval');
h.tick(.2); h.document.hidden = true; h.document.fire('visibilitychange'); assert.equal(h.tick(20).visualDt,0);
h.document.hidden = false; h.document.fire('visibilitychange'); assert.equal(h.tick(20).visualDt,0,'Shown page rejects hidden elapsed time');
h.tick(.2); h.document.hidden=true; h.document.fire('visibilitychange'); h.document.hidden=false; h.document.fire('visibilitychange');
assert.equal(h.tick(20).visualDt,0,'Hidden/shown without any hidden tick still rebases visual time');
for (const event of ['pageshow','pagehide']) { h.tick(.2); h.window.fire(event); assert.equal(h.tick(20).visualDt,0,`${event} rebases the first visual frame`); }
h.tick(.2); h.dom.fire('webglcontextlost'); assert.equal(h.state().visualClockReset,true); assert.equal(h.state().contextPaused,true); assert.equal(h.loops.at(-1),null);
assert.equal(h.cleared.length,1); assert.equal(h.cleared[0],h.gl,'Context loss clears the last draw fence');
h.tick(0); h.dom.fire('webglcontextrestored'); assert.equal(h.state().visualClockReset,true); assert.equal(h.state().contextPaused,false); assert.equal(typeof h.loops.at(-1),'function');
assert.equal(h.tick(20).visualDt,0,'Context restoration rejects the old document gap');
for (const invalid of [NaN,Infinity,-1]) assert.equal(h.tick(invalid).visualDt,0,'Invalid raw intervals never reach cosmetic helpers');

// Actual HumanActor update: substitute only its external scene/body collaborators.
const constants = required(engine.match(/export const HUMAN_TIERS[\s\S]*?export const RECHECK_S = [^;]+;/), 'human distance constants')[0].replace(/^export /gm,'');
const choose = required(engine.match(/export function chooseHumanLod\([\s\S]*?\n\}/), 'native human LOD selector')[0].replace(/^export /,'');
const update = required(engine.match(/\n  update\(dt, cameraPosition, visualDt = dt\) \{([\s\S]*?)\n  \}\n\n  dispose/), 'human update')[1];
const dispose = required(engine.match(/\n  dispose\(\) \{([\s\S]*?)\n  \}\n\}/), 'human disposal')[1];
// T-3493: update() rests older faces' lids via human-skin.js restingLid; lift the real one.
const skin = await readSource('human-skin.js');
const lid = required(skin.match(/export const AGE = [^;]+;/), 'face age constants')[0].replace(/^export /,'')
  + '\n' + required(skin.match(/export function restingLid\([\s\S]*?\n\}/), 'resting lid')[0].replace(/^export /,'');
// T-3553: update() mends any bone a pose layer left not a number (humans.js restBones/mendBones); lift the real ones.
const mend = required(engine.match(/export function restBones\([\s\S]*?\n\}\nexport function mendBones\([\s\S]*?\n\}/), 'bone mend')[0].replace(/^export /gm,'');
// T-4325: update() keeps a body's world matrices (human-world-matrices.js) on its first pose; the
// stand-in bodies here have no bones, so nothing is kept and three's own update runs.
const keepNone = () => 0;
const actorUpdate = new Function('THREE', 'standaloneExpressionPool', 'rememberWorldMatrices', 'rememberWorldMatrix', `return function(dt, cameraPosition, visualDt = dt) {${constants}\n${lid}\n${choose}\n${mend}\n${update}}`)(THREE, standaloneExpressionPool, keepNone, keepNone);
const actorDispose = new Function(dispose);
function body() { const values = []; return {values,scene:new THREE.Group(),faces:[{}],mixer:{update(dt) { values.push(dt); }}}; }
function actor() {
  const a = {disposed:false,recheck:0,inRange:true,tier:'full',lod:0,wanted:0,instance:{lod:{}},root:new THREE.Group(),
    counters:{updates:0,animated:0,faced:0},body:body(),visualIdleBody:null,state:'standing',clipName:'idle_natural_v1',
    blinkClock:0,expression:{},walks:[],walk(dt) { this.walks.push(dt); },setLod(lod) { this.wanted=lod; return Promise.resolve(); },applyFace(){},blinkFace(){},applyCosts(){},teardown(){},
    // T-3439: parked levels, pruned when the figure leaves range.
    parked:new Map(),clock:0,pruned:[],prune(all=false) { this.pruned.push(all); if (all) this.parked.clear(); },
    // T-3553: work at a task (human-tasks.js) eases its posture in on the bounded dt.
    stepTask(){},dropTaskThings(){},
    // T-4317: a figure not drawn puts its tools out of sight with it.
    stowTaskThings(){}};
  a.emotion = createHumanExpression({ id: 'clock-fixture', scene: a.root, pool: standaloneExpressionPool('full') });
  a.distanceForTest = 2;
  a.step = (dt, visualDt) => actorUpdate.call(a,dt,{distanceTo() { return a.distanceForTest; }},visualDt);
  return a;
}
// T-4560. Reuse the actor options across a change of clip and a released
// grip. Neither a held prop nor an authored idle should leave a stale flag.
{
  const person = actor(), seen = [];
  person.life = { bound: true, apply(_, opts) { seen.push([opts.naturalStanding, opts.busy, opts.basket]); } };
  person.actions = { carrying: 'r' };
  person.step(.05, .05);
  person.actions.basket = true;
  person.step(.05, .05);
  person.actions.basket = false;
  person.actions.carrying = null;
  person.step(.05, .05);
  person.clipName = 'idle';
  person.taskState = { kind: 'haul' };
  person.placeTaskThings = () => {};
  person.step(.05, .05);
  person.taskState = null;
  person.step(.05, .05);
  assert.deepEqual(seen, [[true, true, false], [true, false, true], [true, false, false], [false, true, false], [false, false, false]]);
}
const a = actor(); a.step(.05,50); assert.equal(a.body.values.at(-1),0,'New body starts without unseen animation');
a.step(.05,1.8); assert.equal(a.body.values.at(-1),1.8); assert.equal(a.walks.at(-1),.05); assert(Math.abs(a.blinkClock-.1)<1e-12,'Face and routes keep bounded dt');
for (const mode of [{state:'walking'},{state:'talking'},{state:'working'},{state:'standing',clipName:'idle'},{state:'standing',clipName:'idle_natural_v1',oneShot:true}]) {
  a.state=mode.state; a.clipName=mode.clipName??'idle_natural_v1'; a.body.oneShot=mode.oneShot; a.step(.05,50);
  assert.equal(a.body.values.at(-1),.05,'Walking/talking/work/old idle/one-shot preserve original bounded dt');
}
a.state='standing'; a.clipName='idle_natural_v1'; a.body.oneShot=false; a.step(.05,50); assert.equal(a.body.values.at(-1),0,'Standing transition does not catch up');
a.step(.05,.2); assert.equal(a.body.values.at(-1),.2);
a.body=body(); a.step(.05,50); assert.equal(a.body.values.at(-1),0,'LOD replacement starts its own idle clock');
a.step(.05,.2); for (const invalid of [NaN,Infinity,-1]) { a.step(.05,invalid); assert.equal(a.body.values.at(-1),0); }
a.distanceForTest=100; const beforeFar=a.body.values.length; a.step(.05,50); assert.equal(a.body.values.length,beforeFar,'Far actor holds its mixer');
a.distanceForTest=2; a.step(.05,50); assert.equal(a.body.values.at(-1),0,'Animation-range re-entry rejects unseen time');
a.step(.05,.2); a.parked.set(1,body()); a.distanceForTest=200; a.step(.05,50); assert.equal(a.inRange,false); assert.equal(a.visualIdleBody,null);
assert.equal(a.parked.size,0,'Leaving draw range lets go of every parked level'); assert.equal(a.pruned.at(-1),true);
a.distanceForTest=2; a.step(.25,50); a.step(.25,50); assert.equal(a.body.values.at(-1),0,'Draw-range re-entry starts without catchup');
a.step(0,0); assert.equal(a.body.values.at(-1),0,'A held visual tick advances no idle');
// T-3481: a figure on a looped route walks on while out of range (so she comes round again), and
// walks once a frame, not twice, on the frame she comes back into range.
{ const w = actor(); w.route = [{}, {}];
  w.distanceForTest = 500; w.step(.05,.05); assert.equal(w.walks.length, 0, 'the frame it leaves range it is not walked twice');
  w.step(.05,.05); assert.deepEqual(w.walks, [.05], 'out of range, a route walker still walks');
  w.recheck = 0; w.distanceForTest = 2; w.step(.05,.05); assert.equal(w.walks.length, 2, 'back in range: one walk that frame');
  w.step(.05,.05); assert.equal(w.walks.length, 3);
  const still = actor(); still.distanceForTest = 500; still.step(.05,.05); still.step(.05,.05); assert.equal(still.walks.length, 0, 'a figure with no route does nothing out of range'); }
// T-3543: one-time requests also finish offscreen, with no double step on re-entry.
{ const w = actor(); w.path = {};
  w.distanceForTest = 500; w.step(.05,.05);
  w.step(.05,.05); assert.deepEqual(w.walks, [.05], 'an offscreen one-time path keeps advancing');
  assert.equal(w.body.values.length, 0, 'offscreen path movement does not animate the mesh');
  w.recheck = 0; w.distanceForTest = 2; w.step(.05,.05);
  assert.equal(w.walks.length, 2, 'a requested walk advances once on the re-entry frame'); }
actorDispose.call(a); const disposedCount=a.body; assert.equal(a.step(.05,50),false); assert.equal(a.body,disposedCount);
const layerUpdate = required(engine.match(/\n    update\(dt, camera, visitor = null, visualDt = dt\) \{([\s\S]*?)\n    \},/), 'human layer update')[1];
// T-3495: `kept` is the jaunt's hold on the everyday people; a held figure is not updated either.
// T-3553: `hide` takes a figure a stop's neighbourhood no longer keeps out of sight.
// T-3553: `inSight` (drawn, out of doors) is what lets a figure a hold falls on walk on (`stay`).
const inSight = (a) => !!a.root?.visible && !!a.inRange && !a.indoors && !a.disposed;
const layerOf = (shown, kept = () => true, one = {}) => {
  const actors = new Map([['one',{inRange:true,instance:{},root:{visible:true},update(...args){forwarded.push(args);},...one}]]);
  const hairBudget = {actors,update(...args){hairFrames.push(args);}};
  const fn = new Function('actors','near','emit','THREE','shown','kept','hide','hairBudget','tier','inSight','keep','timing','eyeAt','meet','guests','layFigure','view',`return function(dt,camera,visitor=null,visualDt=dt){${layerUpdate}}`)(actors,new Set(),()=>{},{},shown,(a) => !!a.stay || kept(a),(a)=>{a.root.visible=false;},hairBudget,'full',inSight,new Set(),null,null,
    // T-4293: the camera's track and the levels prepared ahead (human-approach.js); these stand-ins prepare nothing.
    createApproachPlanner({ choose: () => -1 }),
    // T-4293: the street walkers' figures the crowd keeps outside `actors`, ranked by the same track.
    new Set(),
    // T-4323: each figure updated is laid on the ground (figure-contact.js); the stand-in counts them.
    (a) => { grounded.push(a); return false; },
    // T-4325: who is outside the picture (humans.js createUnseen); this camera sees everyone.
    { aim() {}, unseen: () => false });
  fn.one = actors.get('one');
  return fn;
};
const forwarded=[], hairFrames=[], grounded=[]; const layer = layerOf(true);
const eye={}; layer(.05,{position:eye},{e:1,n:2},3); assert.deepEqual(forwarded.at(-1),[.05,eye,3]);
layer(.05,{position:eye}); assert.deepEqual(forwarded.at(-1),[.05,eye,.05],'Optional visual argument retains existing callers');
assert.equal(grounded.length, forwarded.length, 'every figure the layer updates is laid on the ground (T-4323)');
assert.deepEqual(hairFrames.at(-1),[null,.05,'full'],'The native layer forwards the same cosmetic interval to its hair budget');
const beforeHiddenHair = hairFrames.length;
const beforeHidden = forwarded.length; layerOf(false)(.05,{position:eye}); assert.equal(forwarded.length,beforeHidden,'People hidden (T-3439): no figure is updated or loaded');
assert.equal(hairFrames.length,beforeHiddenHair,'People hidden also stops the native hair-budget tick');
layerOf(true, () => false, { areaHeld: true, root: { visible: false } })(.05,{position:eye}); assert.equal(forwarded.length,beforeHidden,'Held by a jaunt (T-3495): the figure is not updated or loaded');
layerOf(true, () => false, { root: { visible: false }, inRange: false })(.05,{position:eye}); assert.equal(forwarded.length,beforeHidden,'Held by a jaunt (T-3495): a figure out of sight is held at once');
{ // T-3553: a hold falling on a figure in sight never takes it out of sight; it walks on (stay).
  const walking = layerOf(true, () => false); walking(.05,{position:eye});
  assert.equal(forwarded.length,beforeHidden + 1,'a figure in sight when a hold falls on it walks on');
  assert.equal(walking.one.stay,true); assert.equal(walking.one.root.visible,true,'and is not taken out of sight'); }

// Actual shared horse-layer activation: reduced motion, ancestor/range visibility and tier changes cannot bank unseen time.
const horseUpdate = required(standing.match(/    update\(camera, dt = 0, ([\s\S]*?)\n    \},\n    async setTier/), 'horse update');
const horseSignature = horseUpdate[1].slice(0,horseUpdate[1].indexOf(' {\n')).replace(/\)$/, '');
const horseBody = horseUpdate[1].slice(horseUpdate[1].indexOf(' {\n')+3);
const horseTier = required(standing.match(/    async setTier\(next\) \{([\s\S]*?)\n    \},\n    pickAt/), 'horse tier change')[1];
const horseReset = required(standing.match(/  const resetIdleClock = [\s\S]*?\n  motionPreference\?\.addEventListener\?\.\('change', resetIdleClock\);/), 'horse preference reset')[0];
const reach = required(standing.match(/const REACH = [^;]+;\nconst draws = [^;]+;/), 'horse reach')[0];
const horseFactory = new Function('assert','globalThis',`return function(){
  ${reach}
  let tier='full', disposed=false, revision=0, active=null,lastCamera=null;
  const group={visible:true,parent:null}, confidence=null, motionPreference={matches:false,listeners:[],addEventListener(event,fn){this.listeners.push(fn);}};
  const eye={distanceTo(){return distance;}}, values=[];let distance=2;
  const make=()=>({group:{visible:true,position:{}},root:{traverse(fn){fn({isMesh:true});}},idleWasActive:false,idle:{status:{disposed:false},update(dt,options){values.push({dt,...options});}}});
  const withinReach=()=>false,load=async()=>{active??=make();},retire=()=>{if(active)active.idleWasActive=false;active=null;},abort=null;
  ${horseReset}
  active=make();const camera={getWorldPosition(v){return v;}};
  const out={update(camera,dt=0,${horseSignature}){${horseBody}},async setTier(next){${horseTier}}};
  return {values,group,frame(dt,options){out.update(camera,dt,options);},tier:out.setTier.bind(out),distance(v){distance=v;},reduced(v){motionPreference.matches=v;for(const fn of motionPreference.listeners)fn();}};
}`)(assert,{document:{hidden:false}});
const horse = horseFactory(); horse.frame(100,{visualFrame:false}); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Visibility-only refresh must not prime first real horse frame');
horse.frame(.2,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,.2);
horse.frame(100,{paused:true,visualFrame:true}); assert.equal(horse.values.at(-1).dt,0);
horse.frame(100,{paused:false,visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Horse pause resumes without catchup');
horse.frame(.2,{visualFrame:true});
horse.reduced(true); horse.reduced(false); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Preference change without a rendered tick rebases horse');
horse.frame(.2,{visualFrame:true}); horse.reduced(true); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0); assert.equal(horse.values.at(-1).reducedMotion,true);
horse.reduced(false); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0);
horse.frame(.2,{visualFrame:true}); horse.group.visible=false; horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0);
horse.group.visible=true; horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Ancestor visibility resumes without catchup');
horse.frame(.2,{visualFrame:true}); horse.distance(100); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0);
horse.distance(2); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Horse range re-entry rebases idle');
horse.frame(.2,{visualFrame:true}); await horse.tier('balanced'); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Tier refresh does not prime a new real idle interval');
horse.frame(.2,{visualFrame:true}); await horse.tier('light'); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'T-3542: Light keeps the standing horse, and its tier refresh primes nothing');
horse.distance(40); const last=horse.values.length; horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).visible,false,'Light draws the horse nearer: beyond its 30 m it is not shown'); assert.ok(horse.values.length>last);
horse.distance(2);
await horse.tier('balanced'); horse.frame(100,{visualFrame:true}); assert.equal(horse.values.at(-1).dt,0,'Reloaded owner has a separate activation clock');

assert.throws(()=>horse.frame(NaN,{visualFrame:true}),/finite and nonnegative/);
assert.throws(()=>horse.frame(-1,{visualFrame:true}),/finite and nonnegative/);

const route = required(engine.match(/\n  walk\(dt\) \{([\s\S]*?)\n  \}\n\n  \/\*\*/), 'human route')[1];
// T-4109: walk() asks the module's keep-off test (humans.js keepOff/refusedStep) of a route beat; none here.
const walk = new Function('dt','findClip','const keepOff = null, refusedStep = () => false;\n' + route);
const walker = {state:'walking',route:[{local_e:0,local_n:0},{local_e:.2,local_n:0},{local_e:.2,local_n:.2}],
  body:{clips:new Map()},walkSpeed:1,leg:0,legT:0,e:0,n:0,placements:0,place(){this.placements++;}};
walk.call(walker,.25,()=>null); assert.equal(walker.leg,1,'Slow frame consumes a route corner without losing elapsed time');
assert(Math.abs(walker.e-.2)<1e-12&&Math.abs(walker.n-.05)<1e-12);
walker.state='standing';const before={e:walker.e,n:walker.n,leg:walker.leg,placements:walker.placements};walk.call(walker,.25,()=>null);
assert.deepEqual({e:walker.e,n:walker.n,leg:walker.leg,placements:walker.placements},before,'Standing actors remain planted');
function hashPhaseT(id) { let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; }
// T-3639: past 30 m a figure is posed every second frame, past 50 m every third, with all the
// time between, so it moves as far and as fast in fewer steps; near ones are posed every frame.
for (const [m, every] of [[10, 1], [29.9, 1], [40, 2], [60, 3]]) {
  const far = actor(); far.state = 'walking'; far.clipName = 'walk'; far.distanceForTest = m; far.inRange = true;
  for (let i = 0; i < 12; i++) far.step(0.016, 16);
  const posed = far.body.values;
  assert.equal(posed.length, 12 / every, `${m} m: posed ${posed.length} times in 12 frames, every ${every}`);
  assert(Math.abs(posed.reduce((x, y) => x + y, 0) - 12 * 0.016) < 1e-9 || every > 1 && Math.abs(posed.reduce((x, y) => x + y, 0) + far.animDt - 12 * 0.016) < 1e-9, `${m} m: no time lost to the stride`);
  assert(posed.every((v) => Math.abs(v - 0.016 * every) < 1e-9 || v === posed[0]), `${m} m: each pose carries the frames since the last`);
  assert.equal(far.counters.animated, posed.length);
}
// A newly drawn walk mesh cannot wait for a later pose slot. Include any
// unspent time from the previous mesh once, then resume normal throttling.
for (const m of [40, 60]) {
  const far = actor(); far.state = 'walking'; far.clipName = 'walk'; far.inRange = true;
  far.distanceForTest = m; far.animTurn = 0; far.animDt = .02; far.needsWalkPose = true;
  far.step(.016, .016);
  assert.equal(far.body.values.length, 1);
  assert.ok(Math.abs(far.body.values[0] - .036) < 1e-9);
  assert.equal(far.animDt, 0);
  assert.equal(far.needsWalkPose, false);
  far.step(.016,.016);
  assert.equal(far.body.values.length, 1, 'resume the normal cadence');
}
{ // a crowd at one distance is spread over the frames by id, not posed all on the same one
  const turns = new Set(); for (let i = 0; i < 40; i++) turns.add(Math.floor(hashPhaseT(`p${i}:pose`) * 6) % 3);
  assert.equal(turns.size, 3, 'figures at the same distance take their poses on different frames');
}
console.log('PASS: native clock/latches preserve bounded locomotion and routes; cosmetic idle resets across visibility, holds, context, body/range/tier and reduced motion; far figures posed every 2nd/3rd frame with no time lost (T-3639)');
