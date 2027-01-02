// T-3532: replace obsolete synthetic-tone assertions with recorded-audio contracts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSound, curve } from '../renderers/web/js/sound.js';
import { selectScene, createStudioScore } from '../renderers/web/js/studio-score.js';
import { createJourney } from '../renderers/web/js/journey.js';
import { createRecordedAudio, STATEMENT, MUSIC_FADE, nearbyWater, waterKind, musicFor, windGain, playlistOrder, scoreCueFor } from '../renderers/web/js/recorded-audio.js';

// Studio music is optional. A stop can override a district without dropping
// the local river layer, including two goals at the same destination.
{
  const route = { opening: 'arrival', bed: 'travelling', closing: 'home',
    stops: { gate: 'welcome', back: 'return' }, fx: { gate: [['bell', .3, false]] } };
  const score = { maps: { '1835': { gain: .8, rate: 1, zones: { river: 'water', walk: 'street', inside: 'inn' },
    fx: { river: [['ripples', .2, true]] }, routes: { walkA: route } } } };
  const near = { year: '1835', water: 'river', distance: 20, moving: true };
  const choose = extra => selectScene(score, { ...near, ...extra });
  assert.equal(choose({year: '1812'}), null);
  assert.equal(choose({}).cue, 'water');
  assert.equal(choose({distance: 58}).cue, 'street');
  assert.equal(choose({room: true}).cue, 'inn');
  const gate = choose({jaunt: {id: 'walkA', stop: 'gate'}});
  assert.equal(gate.cue, 'welcome');
  assert.deepEqual(gate.fx.map(f => f.id), ['ripples', 'bell']);
  assert.equal(choose({trek: {id: 'walkA', goal: {id: 'back'}}}).cue, 'return');
  assert.equal(choose({jaunt: {id: 'walkA', phase: 'closing'}}).cue, 'home');
  const player = createStudioScore({ctx: {}, preview: score});
  assert.equal(player.sync({...near, active: false, musicOn: true}), false);
  assert.deepEqual(player.state.playing, []);
  player.dispose();
}

const catalog = JSON.parse(fs.readFileSync(new URL('../renderers/web/audio/catalog.json', import.meta.url)));
assert.deepEqual(['1812','1835','1904'].map(y => musicFor(catalog,y).length), [3,2,10]);
assert(musicFor(catalog,'1812').every(t => t.title.includes('Frontier')));
assert(musicFor(catalog,'1835').every(t => t.title.includes('Border')));
// T-3569: the owner's ten ragtime tracks replace the 1904 waltzes, which stay catalogued but retired.
assert(musicFor(catalog,'1904').every(t => t.id.startsWith('ragtime-') && !t.title.includes('Waltz')));
assert.deepEqual(catalog.assets.filter(a => a.kind==='music' && a.title.includes('Waltz')).map(a => a.runtime_enabled), [false,false]);
assert.deepEqual(catalog.music_shuffle_eras, ['1904'], 'only 1904 shuffles; 1812/1835 keep their order');
assert.deepEqual(playlistOrder(4,false,() => .99), [0,1,2,3]);
{
  // Fisher-Yates over a seeded generator: a permutation, random start, no repeat across a wrap.
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const starts = new Set();
  for (let k = 0; k < 400; k++) {
    const order = playlistOrder(10, true, rng, k % 10);
    assert.deepEqual([...order].sort((a,b) => a-b), [...Array(10).keys()]);
    assert.notEqual(order[0], k % 10, 'a fresh shuffle never reopens with the track that just ended');
    starts.add(order[0]);
  }
  assert.equal(starts.size, 10, 'every track can open the playlist');
  assert.deepEqual(playlistOrder(1,true,rng,0), [0]);
}
assert.equal(musicFor(catalog,'1888').length, 0, 'no cross-era music fallback');
assert.equal(nearbyWater({ loaded: false }, {x:0,z:0}), null);
const terrain = { epochId:'test', loaded: true, heightfield: { contains: () => true }, isWater: x => x >= 20 };
assert.equal(nearbyWater(terrain, {x:0,z:0}).distance, 24);
assert.equal(nearbyWater(terrain, {x:0,y:32,z:0}).distance, 40,
  'water attenuates with the full listener-to-water distance, including altitude');
assert.equal(nearbyWater(terrain, {x:24,y:200,z:0}), null,
  'flying above a river leaves acoustic range rather than becoming louder again');
assert.equal(nearbyWater(terrain, {x:-100,z:0}), null);
assert.equal(curve(.5), .25);
const zone={epoch:'test',features:[{kind:'slough',width_m:10,line:[[20,-10],[20,10]]},{kind:'river',polygon:[[[0,-100],[100,-100],[100,100],[0,100],[0,-100]]]}]};
assert.equal(waterKind({x:20,z:0},terrain,zone),'slough','slough takes precedence over neighbouring river');
assert.equal(waterKind({x:45,z:0},terrain,zone),'river');
assert.equal(waterKind({x:200,z:0},terrain,zone),null,'unknown water is not generic surf');
assert.equal(waterKind({x:200,z:0},{...terrain,lakeShore:{n0:-100,step:100,e:[100,100,100]}},zone),'lake');
assert.equal(waterKind({x:45,z:0},{...terrain,epochId:'other'},zone),null,'epoch mismatch never reuses geography');
for(const year of ['1812','1835','1904']) {
  const town=windGain(year,'summer',null),shore=windGain(year,'summer','lake',0);
  assert(town < .13/4,'town rustle is substantially below the rejected constant wind');
  assert(shore>town && shore<.13/2,'lake exposure stays restrained, never the old windy bed');
  assert(windGain(year,'summer','lake',24)<shore);
  assert.equal(windGain(year,'summer','lake',56),town);
  assert.equal(windGain(year,'summer','river',0),town,'a river does not inherit exposed lake wind');
  assert.equal(windGain(year,'summer','slough',0),town);
  assert.equal(windGain(year,'fall',null),town/2);
  assert.equal(windGain(year,'winter','lake',0),0,'no leaf rustle in the bare season');
}
assert(windGain('1904','summer',null)<windGain('1812','summer',null),'1904 town uses a quieter mix than open early Chicago');
const selectedRiver=catalog.assets.find(a=>a.id==='river'),heldRiver=catalog.assets.find(a=>a.id==='river-held');
assert.equal(selectedRiver.runtime_enabled,true,'owner-selected calmer river recording is enabled');
assert.equal(selectedRiver.delivery.sha256,'6831b7ad102ec023194c4040776c5245b6cb47451d652a94a07dc742e28362af','the accepted recording is not silently substituted');
assert.equal(heldRiver.runtime_enabled,false,'owner-rejected busy recording remains held under its own library id');
assert.equal(heldRiver.delivery.sha256,'a63798768beaff4eba54e79293c89b81e9940d87d8742b45b0ac93130610bd5a');
assert.notEqual(selectedRiver.url,heldRiver.url);
const param = () => ({ value:0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
function context() {
  const sources = [];
  const node = () => ({ connect() {}, disconnect() {}, gain:param() });
  return { state:'running', currentTime:0, destination:node(), listener:{}, sources,
    addEventListener() {}, removeEventListener() {}, createGain:node,
    createPanner:() => ({ ...node(), positionX:param(), positionY:param(), positionZ:param() }),
    createBufferSource() { const n={...node(), start(){this.started=true;}, stop(){this.stopped=true;}}; sources.push(n);return n; },
    createMediaElementSource:node,
    decodeAudioData:async () => ({ duration:22,length:1056000,numberOfChannels:1 }),
  };
}
function mediaFactory() {
  const made=[];
  return { made, make() { const m={ paused:true, src:'', canPlayType:()=> 'probably', play(){this.paused=false;return Promise.resolve();}, pause(){this.paused=true;}, removeAttribute(){this.src='';},load(){} };made.push(m);return m; } };
}
const flush = async () => { for(let i=0;i<12;i++) await Promise.resolve(); };
{
  const ctx=context(),journey=createJourney({initial:'observatory',root:null});let last,calls=0;
  const sound=createSound({audio:()=>ctx,journey,doc:null,storage:null,every:()=>1,cancelEvery(){},
    settings:()=>({soundMaster:1,soundMusic:1,soundAmbience:1,soundEffects:1}),
    recordings:()=>({sync(s){last=s;calls++;},dispose(){}})});
  for(const state of ['observatory','locking','jumping','time-stream','landing','landed']) {
    assert(journey.go(state));assert.equal(last.musicOn,false,`${state} has no period music`);
    assert(last.active&&last.ambienceOn&&last.effectsOn,'arrival leaves ambience and effects independently enabled');
  }
  for(const state of ['exploring','inspecting','on-jaunt','touring']) {
    assert(journey.go(state));assert.equal(last.musicOn,true,`${state} permits the era playlist immediately`);
  }
  assert(journey.recall());assert.equal(last.musicOn,false,'recall stops period music');
  sound.dispose();const disposedCalls=calls;sound.sync();assert.equal(calls,disposedCalls);
}
{
  const ctx=context(), media=mediaFactory();
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),
    media:()=>media.make(),fetcher:async()=>({ok:true,json:async()=>catalog})});
  const sync=musicOn=>engine.sync({active:true,ambienceOn:true,musicOn,year:'1835'});
  sync(true);await flush();const first=media.made[0];
  first.onerror();first.onerror();assert(!engine.state.playing);
  sync(true);await flush();assert.equal(media.made.length,1,'failed media does not spin retries');
  sync(false);sync(true);await flush();
  assert(engine.state.playing,'a deliberate Music off/on retries without muting ambience');
  assert.equal(media.made.length,2);engine.dispose();
}
{
  // Natural ends advance immediately using the already-unlocked media element.
  // No timer tick or clock advance is needed, including the wrap to cue one.
  const ctx=context(), media=mediaFactory(); let connects=0;
  const original=ctx.createMediaElementSource;
  ctx.createMediaElementSource=()=>{connects++;return original();};
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),
    media:()=>media.make(),now:()=>0,random:()=>0,fetcher:async()=>({ok:true,json:async()=>catalog})});
  const sync=(year,active=true,musicOn=true)=>engine.sync({active,ambienceOn:false,musicOn,year});
  for(const year of ['1835','1812']) {
    sync(year);await flush();
    const list=musicFor(catalog,year),element=media.made.at(-1),before=media.made.length,links=connects;
    assert.equal(engine.state.track,list[0].title,'unshuffled eras open on their first cue');
    for(let i=1;i<=list.length*2;i++) {
      element.paused=true;element.onended();await flush();
      assert.equal(engine.state.track,list[i%list.length].title);
      assert(engine.state.playing,'natural end immediately starts the next cue');
      assert.equal(media.made.length,before,'all cues reuse the gesture-unlocked player');
      assert.equal(connects,links,'all cues reuse the same media graph node');
    }
    const retired=element.onended;
    sync(year,true,false);retired();await flush();
    assert(!engine.state.playing,'Music off cannot be undone by a queued ending');
    sync(year);await flush();const restarted=media.made.at(-1);
    retired();assert.equal(media.made.at(-1),restarted);assert.equal(engine.state.track,list[0].title);
  }
  {
    // T-3569: 1904 deals a shuffled order from a random start, plays all ten before any
    // repeats, and every re-deal at the wrap avoids the track that just ended.
    sync('1904');await flush();
    const list=musicFor(catalog,'1904'),element=media.made.at(-1),before=media.made.length,links=connects;
    const heard=[engine.state.track];
    for(let i=1;i<=list.length*3;i++) {
      element.paused=true;element.onended();await flush();
      heard.push(engine.state.track);
      assert(engine.state.playing);assert.equal(media.made.length,before);assert.equal(connects,links);
    }
    for(let r=0;r<3;r++) assert.equal(new Set(heard.slice(r*10,r*10+10)).size,10,`round ${r+1} plays every 1904 track once`);
    for(let i=1;i<heard.length;i++) assert.notEqual(heard[i],heard[i-1],'no track plays twice in a row');
    assert(heard.every(t=>!t.includes('Waltz')),'retired waltzes never play');
  }
  {
    const random=[.95,.3,.6,.1,.8,.2,.7,.4,.5,.05,.9];let k=0;
    const opener=seed=>{const m=mediaFactory(),c=context(),e=createRecordedAudio({ctx:c,ambience:c.createGain(),music:c.createGain(),
      media:()=>m.make(),now:()=>0,random:()=>random[(k++ + seed)%random.length],fetcher:async()=>({ok:true,json:async()=>catalog})});
      e.sync({active:true,ambienceOn:false,musicOn:true,year:'1904'});return e;};
    const firsts=new Set();
    for(let seed=0;seed<6;seed++){const e=opener(seed);await flush();firsts.add(e.state.track);e.dispose();}
    assert(firsts.size>1,'1904 opens at a random track, not always the same one');
  }
  const retired=media.made.at(-1).onended;
  sync('1835');await flush();retired();assert.equal(engine.state.track,musicFor(catalog,'1835')[0].title);
  const muted=media.made.at(-1).onended;
  sync('1835',false);muted();assert(!engine.state.playing);
  sync('1835');await flush();const disposed=media.made.at(-1).onended;
  engine.dispose();disposed();assert(!engine.state.playing);
}
{
  // A high-rate device must not quietly multiply the decoded cache budget.
  const ctx=context();
  ctx.decodeAudioData=async()=>({duration:22,length:22*192000,numberOfChannels:1});
  const options={ctx,ambience:ctx.createGain(),music:ctx.createGain(),
    environment:()=>({season:'summer',camera:{position:{x:0,y:2,z:0}},terrain:{loaded:false}}),
    fetcher:async()=>({ok:true,json:async()=>catalog,arrayBuffer:async()=>new ArrayBuffer(0)})};
  const fallback=createRecordedAudio(options);
  fallback.sync({active:true,ambienceOn:true,musicOn:false,year:'1835'});await flush();
  assert.equal(fallback.state.decodedBytes,0);
  assert(fallback.state.errors.some(e=>e.includes('14 MiB')),'fallback decoder cannot exceed the byte budget');
  fallback.dispose();
  const previous=globalThis.OfflineAudioContext;
  globalThis.OfflineAudioContext=class {
    constructor(channels,frames,rate){this.rate=rate;}
    async decodeAudioData(){return {duration:22,length:22*this.rate,numberOfChannels:1};}
  };
  try {
    const fixed=createRecordedAudio(options);
    fixed.sync({active:true,ambienceOn:true,musicOn:false,year:'1835'});await flush();
    assert.equal(fixed.state.decodedBytes,4224000,'fixed-rate decoding keeps the same cache on a192k device');
    assert.deepEqual(fixed.state.voices,['wind']);assert.deepEqual(fixed.state.errors,[]);fixed.dispose();
  } finally { if(previous)globalThis.OfflineAudioContext=previous;else delete globalThis.OfflineAudioContext; }
}
{
  const ctx=context(), doc={ hidden:false,addEventListener(){},removeEventListener(){} };
  let recorded, settings={}; let timer;
  const sound=createSound({audio:()=>ctx, doc,settings:()=>settings,scene:()=> '1835', storage:null,
    every:fn => {timer=fn;return 1;},cancelEvery(){timer=null;},
    recordings:()=> recorded={ sync(v){this.last=v;},dispose(){this.dead=true;},state:{} } });
  assert.equal(recorded.last.active,false,'first visit remains silent');
  settings={soundMaster:.5,soundAmbience:1,soundMusic:.4};sound.sync();
  assert.equal(sound.nodes.master.gain.value,.25);assert(recorded.last.active);
  doc.hidden=true;timer();assert(!recorded.last.active,'hidden tab stops recordings');
  doc.hidden=false;timer();assert(recorded.last.active);
  settings.soundMaster=0;sound.setting('soundMaster');assert(!recorded.last.active);
  assert.equal(sound.state.hum,false);assert.equal(sound.relay(),false);assert.equal(sound.ticker(1812),0);
  sound.dispose();assert(recorded.dead);assert.equal(timer,null);
}
{
  const ctx=context(), media=mediaFactory(), requests=[], timers=[];
  let season='summer',activeTerrain=terrain;
  const fixture={...catalog,water_zones:{'1835':{epoch:'test',features:[{kind:'river',polygon:[[[0,-100],[100,-100],[100,100],[0,100],[0,-100]]]}]}}};
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),media:()=>media.make(),
    environment:()=>({season,camera:{position:{x:0,y:2,z:0}},terrain:activeTerrain}),later:fn=>timers.push(fn),
    fetcher:async url=> {requests.push(String(url));return {ok:true,json:async()=>fixture,arrayBuffer:async()=>new ArrayBuffer(0)};} });
  engine.sync({active:false,ambienceOn:true,musicOn:true,year:'1835'});await flush();
  assert.equal(requests.length,0,'muted boot downloads nothing');
  engine.sync({active:true,ambienceOn:true,musicOn:true,year:'1835'});await flush();
  assert.deepEqual(engine.state.voices,['wind','river']);assert.equal(engine.state.decodedBytes,8448000);
  assert(requests.some(url=>url.endsWith('/river.mp3')),'classified river edge requests the selected recording');
  assert(!requests.some(url=>url.endsWith('/river-held.mp3')),'rejected recording is not fetched, not merely turned down');
  assert.equal(media.made.length,1);assert.match(media.made[0].src,/1835\/.*border.*ogg$/);
  season='winter';engine.update();assert.deepEqual(engine.state.voices,['river'],'bare-season suppression removes leaf rustle independently of water');
  activeTerrain={...terrain,lakeShore:{n0:-100,step:100,e:[0,0,0]}};
  engine.update();await flush();assert.deepEqual(engine.state.voices,['lake'],'lake geography selects the separate lake recording');
  assert(requests.some(url=>url.endsWith('/lake.mp3')));
  assert.equal(engine.state.decodedBytes,12672000,'three environmental loops fit the existing 14 MiB cache');
  const count=requests.length;
  fixture.water_zones['1835'].features.unshift({kind:'slough',width_m:10,line:[[24,-10],[24,10]]});
  engine.update();await flush();assert.deepEqual(engine.state.voices,[],'slough classification suppresses both water proxies');
  assert.equal(requests.length,count,'slough entry does not fetch a substitute');
  activeTerrain={...terrain,epochId:'other'};
  engine.update();await flush();assert.deepEqual(engine.state.voices,[],'unclassified water stays quiet');
  assert.equal(requests.length,count);
  assert.deepEqual(engine.state.errors,[]);
  engine.sync({active:true,ambienceOn:true,musicOn:true,year:'1904'});await flush();
  // T-3923 ("music should always fade in and out"): the old stream fades away, then is released.
  assert.notEqual(media.made[0].src,'','a scene switch fades the old stream out first, never a cut');
  timers.splice(0).forEach(fn=>fn());
  assert.equal(media.made[0].src,'','scene switch releases the old stream once it has faded');
  assert.match(media.made.at(-1).src,/1904\/ragtime-.*ogg$/,"1904 streams a ragtime cue, never a retired waltz");
  engine.sync({active:false,ambienceOn:true,musicOn:true,year:'1904'});await flush();
  assert.equal(engine.state.voices.length,0);assert.equal(engine.state.decodedBytes,0);assert.equal(engine.state.playing,false);
  engine.dispose();
}
{
  // Exercise the runtime's exclusion guard independently of river-held's id:
  // a rejected asset must remain silent even when occupying the target id.
  const ctx=context(),requests=[];
  const fixture={...catalog,assets:catalog.assets.filter(a=>a.id!=='river'&&a.id!=='river-held').concat({...heldRiver,id:'river'}),
    water_zones:{'1835':{epoch:'test',features:[{kind:'river',polygon:[[[0,-100],[100,-100],[100,100],[0,100],[0,-100]]]}]}}};
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),
    environment:()=>({season:'summer',camera:{position:{x:0,y:2,z:0}},terrain}),
    fetcher:async url=>{requests.push(String(url));return {ok:true,json:async()=>fixture,arrayBuffer:async()=>new ArrayBuffer(0)};}});
  engine.sync({active:true,ambienceOn:true,musicOn:false,year:'1835'});await flush();
  assert.deepEqual(engine.state.voices,['wind']);assert.equal(engine.state.decodedBytes,4224000);
  assert(!requests.some(url=>url.endsWith('/river-held.mp3')),'runtime_enabled:false excludes fetching even for an otherwise selected river target');
  assert.deepEqual(engine.state.errors,[]);engine.dispose();
}
{
  const ctx=context(), media=mediaFactory();let release;
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),media:()=>media.make(),
    fetcher:()=>new Promise(r=>release=r)});
  engine.sync({active:true,ambienceOn:true,musicOn:true,year:'1812'});
  engine.sync({active:false,ambienceOn:true,musicOn:true,year:'1812'});
  release({ok:true,json:async()=>catalog});await flush();
  assert.equal(media.made.length,0,'a stale catalogue completion after mute cannot start playback');engine.dispose();
}
{
  const ctx=context(), media=mediaFactory();let rejectOpus;
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),
    media:()=>{const m=media.make();m.play=function(){this.paused=false;return this.src.endsWith('.ogg')?new Promise((_,reject)=>{rejectOpus=reject;}):Promise.resolve();};return m;},
    fetcher:async()=>({ok:true,json:async()=>catalog})});
  engine.sync({active:true,ambienceOn:false,musicOn:true,year:'1812'});await flush();
  const element=media.made[0];element.onerror();
  assert.match(element.src,/\.m4a$/,'media error tries AAC');
  rejectOpus(Object.assign(Error('unsupported Opus'),{name:'NotSupportedError'}));await flush();
  assert(engine.state.playing,'late Opus rejection cannot stop successful AAC fallback');
  assert.deepEqual(engine.state.errors,[]);engine.dispose();
}
{
  const root=new URL('../renderers/web/audio/',import.meta.url);
  let total=0;
  for(const a of catalog.assets) for(const file of a.kind==='music'?[a.opus,a.aac]:[a.url]) {
    const data=fs.readFileSync(new URL(file,root));total+=data.length;assert(data.length>1000);
  }
  // T-3569: the library left the Pages artifact for R2 (T-3532; publish ships only the
  // catalogue), so this bounds the source tree, raised from 40 MiB for the owner's ten
  // 1904 ragtime tracks, and to 128 MiB for the jaunts' score (T-3710: eighteen cues, about
  // 22 MB in both codecs). T-4416: to 144 MiB for the 1893 fair's nine recordings (about 2.6 MB;
  // the tree stood at 127 MiB, under a megabyte of headroom). What a visitor holds is one streamed
  // cue, bounded below, and the fair's decoded loops are bounded in fair-audio-1893.js.
  assert(total<144*1024*1024,`both codec alternatives fit 144 MiB: ${total}`);
  for(const a of catalog.assets.filter(a=>a.id.startsWith('ragtime-')||a.id.startsWith('score-')))
    assert(a.delivery.opus.bytes<2.5*1024*1024&&a.delivery.aac.bytes<3.5*1024*1024&&a.delivery.opus.bytes*8/a.duration_s<96000,`${a.id}: compact stream`);
  assert(catalog.assets.filter(a=>a.kind==='environment').every(a=>a.license==='CC0-1.0'&&a.source_url));
  const candidates=catalog.assets.filter(a=>a.kind==='candidate');
  assert(candidates.length>=17,'expanded library includes the acquired recordings');
  assert.deepEqual(candidates.filter(a=>a.runtime_enabled).map(a=>a.id).sort(),
    // T-3865: 1871's fire, crowd and bell, and the campfire crackle placed on its fire clock.
    // T-3891: the Great Fire's falling roofs, walls and chimneys. 2026-11-30: the 18+ 1812 tellings' shots.
    // T-4121: the 1871 engines' beats, cock jets, whistle and safety valves.
    // T-4172 (L16): 1871 room tone by the room's kind (a clock, a kitchen stove, a stable's horses).
    // T-4171: the big fire, the steamers' pumps and whistles, the shovels, and the town bell for the church bell (which stays as the treks' goal bell).
    ['bell-strike-1871','fire-timber-1871','steamer-pump-1871','steamer-whistle-1871','salvage-shovel-1871','town-bell-1871','chimney-fall-1871','coyote-distant','crowd-panic-1871','crowd-walla-1871','fire-roar-1871','frame-fall-1871','hammer-nail','horse-harness','horse-walking','late-summer-katydid','redwing-call','robin-calls','roof-whoosh-1871','summer-cicada-proxy','summer-crickets','wall-fall-1871','wind-open-1871','wood-fire','wood-wagon','musket-outdoors','engine-chuff-1871','engine-cock-1871','engine-whistle-1871','engine-valve-1871','room-clock-1871','room-stove-1871','room-stable-1871',
    // T-4161: the rain and the thunder, in every year, played only by the weather in force.
    'rain-weather','thunder-strike','thunder-clap',
    // T-4175: the 1871 ball game's bat, catches, umpire's call and cheer.
    'ball-bat-1871','ball-catch-1871','ball-call-1871','ball-cheer-1871','ball-bounce-1871','ball-bat-down-1871',
    // T-4416: the 1893 fair's crowd, feet, launches, Midway music and barkers, and the band stands' two Sousa marches.
    'crowd-walla-1893','fair-footsteps-1893','launch-hum-1893','cairo-street-1893','algeria-music-1893','java-gamelan-1893',
    'midway-calls-1893','band-belle-of-chicago-1893','band-on-parade-1893',
    'band-american-republic-1893','band-poet-and-peasant-1893','band-jolly-fellows-1893','band-nearer-my-god-1893',
    'band-forge-in-the-forest-1893','band-high-school-cadets-1893','band-espana-1893','band-zampa-1893',
    'band-awakening-of-the-lion-1893','band-william-tell-1893',
    // T-4428: the fireworks' reports, held to the bursts drawn over the lake.
    'fireworks-1893','fireworks-finale-1893',
    // T-4431: three Sousa marches every band plays on the days with no printed programme.
    'band-semper-fidelis-1893','band-thunderer-1893','band-washington-post-1893',
    // T-4441: the fair's trains under way.
    'train-intramural-1893','train-steam-1893','train-cable-1893',
    // T-4441: the Moving Sidewalk while it runs.
    'sidewalk-1893',
    // T-4956: one person's steps on each ground (footsteps.js).
    'dirt-footstep','step-earth','step-grass','step-plank','step-boards','step-stone','step-snow','step-mud',
    'overheard-fort-boatman','overheard-tavern-keeper','overheard-newspaper-vendor',
    'overheard-exposition-guide','overheard-prairie-driver','overheard-fair-demonstrator'].sort());
  for (const asset of candidates) {
    assert(asset.evidence && asset.source_url);
    if (!asset.runtime_enabled) { assert.deepEqual(asset.approved_eras, []); continue; }
    assert(asset.approved_eras.length > 0);
    const p = asset.scene_placement;
    if (['moving-transport','hoof-contact'].includes(p?.mode)) {
      assert(p.bindings.length > 0 && p.bindings.every(b => asset.approved_eras.includes(b.scene)
        && b.scene_date.startsWith(b.scene+'-') && b.actor_ids.length > 0));
    } else if (['fire-roar','fire-crackle','crowd-talk','fire-crowd','struck-bell','open-wind','collapse-frame','collapse-masonry','collapse-chimney','collapse-whoosh','engine-chuff','engine-cock','engine-whistle','engine-valve','fire-timber','steamer-pump','steamer-whistle','salvage-shovel','ball-bat','ball-catch','ball-call','ball-cheer','ball-bounce','ball-bat-down'].includes(p?.mode)) {
      // T-3865: 1871's fire, crowd, bell and open wind, owned by what the scene draws (tools/test_city_audio_1871.mjs); T-4175 the ball game's.
      assert.deepEqual(asset.approved_eras, ['1871']); assert.equal(p.scene, '1871');
    } else if (['fair-crowd','fair-footsteps','launch-hum','midway-music','midway-calls','band-concert','fireworks','train-run'].includes(p?.mode)) {
      if (['crowd-walla-1893', 'fair-footsteps-1893', 'launch-hum-1893', 'train-intramural-1893'].includes(asset.id)) {
        assert.deepEqual(asset.approved_eras, asset.id === 'crowd-walla-1893' ? ['1812', '1835', '1893', '1933'] : ['1893', '1933']);
        assert.deepEqual(p.scenes, asset.approved_eras);
      } else {
        assert.deepEqual(asset.approved_eras, ['1893']); assert.equal(p.scene, '1893');
      }
      assert(p.gain > 0 && p.gain <= 0.4 && asset.duration_s <= 28, `${asset.id}: a quiet gain within the fair's budget`);
    } else if (p?.mode === 'room-tone') {
      // T-4172 (L16): 1871 room tone, played in a room of its kinds (room-tone.js; tools/test_room_tone.mjs).
      assert.deepEqual(asset.approved_eras, ['1871']); assert.equal(p.scene, '1871');
      assert(p.rooms.length > 0 && p.gain > 0 && p.gain <= 0.3, `${asset.id}: rooms and a quiet gain`);
    } else if (p?.mode === 'trek-chime') {
      // T-4171: the church bell's strike, now heard only as the treks' goal bell (trek-chime.js).
      assert.deepEqual(asset.approved_eras, ['1871']); assert.equal(p.scene, '1871');
    } else if (p?.mode === 'battle-shot') {
      // The owner, 2026-11-30: the 18+ tellings' gunshots, played only by their staged fighting (battle-audio.js).
      assert.deepEqual(asset.approved_eras, ['1812']); assert.equal(p.scene, '1812');
      assert(p.gain > 0 && p.gain <= 1 && p.half_m > 0 && p.max_distance_m > p.half_m && asset.duration_s <= 6);
    } else if (['weather-rain','weather-thunder'].includes(p?.mode)) {
      // T-4161: the weather's sounds (recorded-audio.js), heard in any year only while weather.js has it rain or storm.
      assert.deepEqual(asset.approved_eras, ['1812','1835','1871','1904']); assert.equal(p.scene, 'any');
      assert(asset.duration_s <= 24, `${asset.id}: within the loop and one-shot budgets`);
    } else if (p?.mode === 'footstep') {
      // T-4956: steps in every year, cut to single footfalls inside the recording, each at its own level.
      assert.deepEqual(asset.approved_eras, ['1812','1835','1871','1893','1904','1933']); assert.deepEqual(p.scenes, asset.approved_eras);
      assert(asset.duration_s <= 15 && !asset.loop && ['earth','grass','plank','boards','stone','snow','mud'].includes(p.surface));
      assert(p.takes.length > 0 && p.takes.every(([at, len, gain]) => at >= 0 && len >= .1 && len <= .7 && at + len <= asset.duration_s + .03 && gain > 0 && gain < 30), `${asset.id}: takes inside the recording`);
    } else if (p?.mode === 'overheard') {
      assert.deepEqual(asset.approved_eras, [p.scene]);
      assert(asset.duration_s <= 5 && !asset.loop && asset.delivery.bytes < 96000);
      assert(p.anchor && p.gain <= .4 && p.max_distance_m <= 16);
    } else if (p?.mode === 'visible-work') {
      assert.deepEqual(asset.approved_eras, ['1812']);
      assert(p.bindings.length > 0 && p.bindings.every(b => b.scene === '1812'
        && b.dates.from.startsWith('1812-') && b.dates.to.startsWith('1812-')
        && b.dates.from <= b.dates.to && b.hours.length && b.actor_ids.length && b.action_ids.length && b.task_ids.length));
    } else {
      if (asset.approved_eras.includes('1835')) assert.equal(p?.scene_date, '1835-07-01');
      if (asset.approved_eras.includes('1812')) {
        assert(asset.seasonal_placements.length > 0 && asset.seasonal_placements.every(p => p.scene_id === '1812'
          && ['spring','summer','fall','winter'].includes(p.season) && p.confidence === 'reconstructed'
          && p.flora_zone_ids.length && p.active_periods.length && p.source_ids.length
          && p.source_ids.every(id => fs.existsSync(new URL('../data/sources/'+id+'.json', import.meta.url)))));
      }
      // T-3585: 1904 is approved only through its own reconstructed parkway-elm placements.
      if (asset.approved_eras.includes('1904')) {
        assert(asset.town_placements?.length > 0 && asset.town_placements.every(p => p.scene_id === '1904'
          && ['spring','summer','fall','winter'].includes(p.season) && p.confidence === 'reconstructed'
          && p.habitat === 'parkway_elms' && p.liberty === 'L-1904-nature-sounds-3585'
          && p.active_periods.length && p.source_ids.length
          && p.source_ids.every(id => fs.existsSync(new URL('../data/sources/'+id+'.json', import.meta.url)))),
          `${asset.id}: 1904 nature needs its own town placements`);
      } else assert(!asset.town_placements, `${asset.id}: town placements without 1904 approval`);
      assert(asset.approved_eras.every(y => ['1812','1835','1904'].includes(y)), 'nature stays in the three scenes');
    }
  }
  const sound=fs.readFileSync(new URL('../renderers/web/js/sound.js',import.meta.url),'utf8');
  assert.doesNotMatch(sound,/createOscillator|createBuffer\(/,'no generated hums or tones');
  const main=fs.readFileSync(new URL('../renderers/web/js/main.js',import.meta.url),'utf8');
  assert.match(main,/gesture\.unlockAudio\(\)/);assert.match(main,/environment: \(\) =>/);
}
{
  // T-3710: the jaunts' score. Every jaunt data/music/jaunts.json names is in the catalogue's
  // plans; each cue is catalogued, verified and never in an era's playlist.
  const plan=JSON.parse(fs.readFileSync(new URL('../data/music/jaunts.json',import.meta.url)));
  const score=catalog.jaunt_score.jaunts, cues=catalog.assets.filter(a=>a.id.startsWith('score-'));
  assert.deepEqual(Object.keys(score).sort(),plan.jaunts.map(j=>j.id).sort(),'the catalogue carries every jaunt with music');
  for (const row of plan.jaunts) {
    const expected = Object.fromEntries(['opening', 'bed', 'closing'].map(role => [role, 'score-' + row[role]]));
    if (row.stops) expected.stops = Object.fromEntries(Object.entries(row.stops).map(([stop, cue]) => [stop, 'score-' + cue]));
    assert.deepEqual(score[row.id], expected, row.id + ': every assigned cue reaches the delivery catalogue');
  }
  assert.equal(cues.length,Object.keys(plan.cues).length);
  for(const a of cues){assert.equal(a.kind,'music');assert.equal(a.playlist,false,`${a.id} is the score, not a playlist track`);
    assert.ok(a.delivery.opus.bytes>0&&a.delivery.aac.bytes>0);assert.equal(a.loop,a.score_role==='bed');}
  for(const y of ['1812','1835','1904'])assert(!musicFor(catalog,y).some(a=>a.id.startsWith('score-')),`${y}'s playlist keeps the score out`);
  for(const [id,p] of Object.entries(score))for(const c of [p.opening,p.bed,p.closing,...Object.values(p.stops??{})]){
    const a=cues.find(x=>x.id===c);assert.ok(a,`${id}: ${c} catalogued`);}
  const battle=(phase,stop,extra={})=>scoreCueFor(catalog,{id:'battle-of-fort-dearborn',phase,stop,...extra},extra.played);
  // The owner, 2026-11-30: every jaunt opens on an era overture's head (the fixed fanfare) and
  // closes, after its last words, on that overture's finale (the tragedies on Remembrance).
  assert.equal(battle('opening','the-fort').asset.id,'score-overture-1812','the battle opens on the 1812 overture');
  assert.equal(battle('opening','the-fort').asset.score_statement,true,'an opening statement');
  assert.equal(battle('opening','the-fort',{played:new Set(['score-overture-1812'])}).asset.id,'score-battle-1-buildup','then its own build');
  assert.equal(battle('atStop','council').asset.id,'score-battle-1-buildup');
  assert.equal(battle('travelling','river-mouth').asset.id,'score-battle-2-march','setting out for a stop takes up its cue');
  assert.equal(battle('atStop','the-bank').asset.id,'score-battle-3-fight');
  assert.equal(battle('detail','ouilmette').asset.id,'score-battle-4-aftermath');
  assert.equal(battle('closing','ouilmette').asset.id,'score-battle-4-aftermath','the closing statement waits under the bed while the last words are spoken');
  assert.equal(battle('outcome','ouilmette').asset.id,'score-theme-remembrance','and swells in on Outing complete');
  assert.deepEqual(battle('outcome','ouilmette',{played:new Set(['score-theme-remembrance'])}),{quiet:true},'after the closing cue the music rests');
  // T-3923 (owner, 2026-11-30): the closing comes in under the last words for their final 20 s.
  assert.equal(battle('closing','ouilmette',{left:STATEMENT.under_s+5}).asset.id,'score-battle-4-aftermath','early in the closing, the bed');
  assert.deepEqual([battle('closing','ouilmette',{left:18}).asset.id,battle('closing','ouilmette',{left:18}).under],['score-theme-remembrance',true],'its last 20 s: the closing under them');
  assert.equal(battle('closing','ouilmette',{left:0}).under,false,'and at full once they are done');
  assert.equal(battle('atStop','the-bank').loop,true);assert.equal(battle('outcome','ouilmette').loop,false);
  for(const a of cues.filter(a=>a.score_statement))assert.ok(['opening','closing'].includes(a.score_role)&&a.duration_s<=60,`${a.id}: a statement is an opening or closing, a minute at most`);
  // T-3811 (owner, 2026-11-27: "These are all fine"): 1871 has its own score, the fire in three
  // movements; only Remembrance is borrowed, and never the 1812 fort's cues.
  const fire=(id,phase,stop)=>scoreCueFor(catalog,{id,phase,stop,version_of:id.replace(/-(grades-[0-9-]+|adults)$/,'')})?.asset.id;
  assert.equal(fire('the-great-fire','opening','oleary-barn'),'score-overture-1871','the fire opens on the 1871 overture');
  assert.equal(scoreCueFor(catalog,{id:'the-great-fire',phase:'opening',stop:'oleary-barn'},new Set(['score-overture-1871'])).asset.id,'score-fire-1-rising','then its rising');
  assert.equal(fire('the-great-fire-grades-3-5','atStop','court-house'),'score-fire-2-inferno','the business district burns under the inferno');
  assert.equal(fire('the-great-fire','atStop','old-cemetery'),'score-fire-3-ruins','the last refuges under the ruins');
  assert.equal(fire('the-great-fire','outcome','old-cemetery'),'score-theme-remembrance');
  assert.equal(fire('the-last-sunday','atStop','lake-street'),'score-bed-1871-city');
  assert.equal(fire('the-last-sunday-adults','atStop','dekoven'),'score-fire-1-rising','dusk at the barn turns to the fire');
  assert.equal(fire('who-started-the-fire','opening','dekoven'),'score-overture-1871');
  assert.equal(fire('who-started-the-fire','outcome','dekoven'),'score-finale-1871');
  for(const id of ['the-great-fire','who-started-the-fire','the-last-sunday','a-message-for-the-opera-house'])
    for(const c of Object.values(score[id]).flatMap(v=>typeof v==='string'?[v]:Object.values(v)))assert.ok(!/1812|battle|1904/.test(c),`${id}: ${c} is another era's music`);
  const g=(phase,played)=>scoreCueFor(catalog,{id:'glessner-household-tour-grades-3-5',phase,stop:null},played);
  assert.equal(g('opening').asset.id,'score-overture-1904','a grade version opens on the overture');
  assert.equal(g('opening',new Set(['score-overture-1904'])).asset.id,'score-bed-1904-household','a flight longer than the opening goes on into the bed');
  assert.equal(g('outcome').asset.id,'score-finale-1904','and closes on its finale');
  assert.equal(scoreCueFor(catalog,{id:'some-new-band-of-it',version_of:'killing-of-jean-lalime',phase:'atStop'}).asset.id,'score-bed-1812-mystery','an unlisted version takes its jaunt\'s plan');
  assert.equal(scoreCueFor(catalog,{id:'no-such-jaunt',phase:'atStop'}),null,'a jaunt with no score keeps the era playlist');
  assert.equal(scoreCueFor(catalog,{id:'a-decent-coat',phase:'atStop'}).asset.id,'score-bed-1835-town','T-3811: 1835 has its own town bed');
  assert.equal(scoreCueFor(catalog,{id:'over-the-draw',phase:'atStop'}).asset.id,'score-bed-1835-river');
  assert.equal(scoreCueFor(catalog,{id:'mend-the-harness',phase:'opening'}).asset.id,'score-overture-1835');
  assert.equal(scoreCueFor(catalog,{id:'scandal-at-1612',phase:'atStop'}).asset.id,'score-bed-1904-scandal','the scandal jaunts have their own bed');
  assert.equal(scoreCueFor(catalog,null),null);
  // The engine: one gesture-unlocked element plays the playlist and the beds; a cue change dips
  // the fader and starts the next one. A statement plays from a buffer beside it: the element
  // fades slowly away under it, an opening hands over to the bed rising under its last seconds,
  // a closing is never cut; then the playlist returns.
  const ctx=context(),media=mediaFactory(),queued=[];let connects=0;
  const original=ctx.createMediaElementSource;ctx.createMediaElementSource=()=>{connects++;return original();};
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),media:()=>media.make(),now:()=>0,random:()=>0,
    later:(fn,ms)=>queued.push(fn),fetcher:async()=>({ok:true,json:async()=>catalog,arrayBuffer:async()=>new ArrayBuffer(8)})});
  const run=()=>{while(queued.length)queued.shift()();};
  let jaunt=null;const sync=()=>engine.sync({active:true,ambienceOn:false,musicOn:true,year:'1812',jaunt});
  sync();await flush();
  assert(engine.state.track.includes('Frontier'),'no jaunt: the 1812 playlist');assert.equal(engine.state.score,null);
  const element=media.made.at(-1);
  jaunt={id:'battle-of-fort-dearborn',phase:'opening',stop:'the-fort',session:1};sync();
  assert(engine.state.track.includes('Frontier'),'the playlist fades, not cut');assert.equal(engine.state.statement,'score-overture-1812');
  sync();await flush();
  const overture=ctx.sources.at(-1);assert(overture.started&&engine.state.statementSounding,'the overture sounds from its buffer');
  assert.equal(queued.length,2,'one fade in flight, and the hand-over to come');
  queued.shift()();assert(!engine.state.playing,'the playlist has faded away under the overture');
  jaunt={...jaunt,phase:'atStop'};sync();assert.equal(engine.state.statement,'score-overture-1812','the first stop does not cut the overture');
  assert(!engine.state.playing,'and the bed waits for its last seconds');
  queued.shift()();assert.equal(engine.state.score,'score-battle-1-buildup','the bed rises under the overture\'s last seconds');
  assert(engine.state.playing&&element.loop);assert.equal(engine.state.statement,'score-overture-1812','both sound together');
  overture.onended();assert.equal(engine.state.statement,null);assert.equal(engine.state.score,'score-battle-1-buildup','the bed goes on');
  assert.equal(queued.length,0,'nothing to change when the overture ends');
  jaunt={...jaunt,phase:'travelling',stop:'river-mouth'};sync();run();
  assert.equal(engine.state.score,'score-battle-2-march');assert.equal(element.loop,true,'a bed loops');
  jaunt={...jaunt,phase:'atStop',stop:'the-bank'};sync();run();assert.equal(engine.state.score,'score-battle-3-fight');
  jaunt={...jaunt,phase:'closing',stop:'ouilmette'};sync();run();
  assert.equal(engine.state.score,'score-battle-4-aftermath','the last words are spoken over the bed');assert.equal(engine.state.statement,null);
  jaunt={...jaunt,phase:'outcome'};sync();await flush();
  const remembrance=ctx.sources.at(-1);
  assert.equal(engine.state.statement,'score-theme-remembrance');assert(remembrance.started,'Remembrance swells in on Outing complete');
  assert(engine.state.playing,'with the bed still fading under it');run();assert(!engine.state.playing,'then the bed is gone');
  jaunt=null;sync();assert(!remembrance.stopped,'closing the card never cuts the closing cue');assert(!engine.state.playing,'nor brings the playlist over it');
  remembrance.onended();await flush();
  assert(engine.state.track.includes('Frontier')&&engine.state.playing,'then the era playlist comes back');
  assert.equal(media.made.length,1,'one element throughout');assert.equal(connects,1,'one media graph node throughout');
  // A finished closing rests until the jaunt is over, and a new outing hears its cues again.
  jaunt={id:'killing-of-jean-lalime',phase:'closing',stop:null,session:2};sync();run();
  assert.equal(engine.state.score,'score-bed-1812-mystery');
  jaunt={...jaunt,phase:'outcome'};sync();await flush();run();
  assert.equal(engine.state.statement,'score-finale-1812');ctx.sources.at(-1).onended();
  assert(!engine.state.playing,'the music rests over Outing complete');assert.equal(engine.state.statement,null);
  jaunt={...jaunt,session:3,phase:'opening'};sync();await flush();assert.equal(engine.state.statement,'score-overture-1812','a new outing opens again');
  jaunt=null;sync();assert.equal(engine.state.statement,null,'an opening ends with its outing');assert(ctx.sources.at(-1).stopped);
  run();
  // A statement that cannot be decoded plays on the element instead, as cues always have.
  ctx.decodeAudioData=async()=>{throw Error('cannot decode');};
  jaunt={id:'killing-of-jean-lalime',phase:'opening',stop:null,session:4};sync();await flush();run();
  assert.equal(engine.state.statement,null);assert.equal(engine.state.score,'score-overture-1812','the overture streams instead');
  assert.equal(element.loop,false);
  engine.dispose();run();
}
{
  // T-3923 (owner, 2026-11-30): "have the music start toward the end faded under as a bed during the
  // closing ... then the closing themes can continue at full background volume, and when you hit
  // end they fade instead of cutting ... music should always fade in and out".
  const ctx=context(),media=mediaFactory(),queued=[];
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),media:()=>media.make(),now:()=>0,random:()=>0,
    later:(fn,ms)=>{fn.ms=ms;queued.push(fn);},fetcher:async()=>({ok:true,json:async()=>catalog,arrayBuffer:async()=>new ArrayBuffer(8)})});
  const run=()=>{while(queued.length)queued.shift()();};
  let jaunt=null;const sync=()=>engine.sync({active:true,ambienceOn:false,musicOn:true,year:'1812',jaunt});
  sync();await flush();const element=media.made.at(-1);
  jaunt={id:'killing-of-jean-lalime',phase:'atStop',stop:null,session:1};sync();
  assert.equal(queued.at(-1).ms,MUSIC_FADE.out_s*1000,'the playlist fades out over seconds, never a cut');run();
  assert.equal(engine.state.score,'score-bed-1812-mystery');
  jaunt={...jaunt,phase:'closing',left:40};sync();run();
  assert.equal(engine.state.statement,null,'with the closing words far from done, the bed alone');
  jaunt={...jaunt,left:19};sync();await flush();
  const finale=ctx.sources.at(-1);
  assert.equal(engine.state.statement,'score-finale-1812');assert(finale.started&&engine.state.statementUnder,'the finale comes in under the last words');
  assert(engine.state.playing,'the bed still under it');assert.equal(queued.at(-1).ms,STATEMENT.xfade_s*1000,'fading slowly away');run();
  assert(!engine.state.playing,'then only the finale');
  jaunt={...jaunt,left:8};sync();assert(engine.state.statementUnder,'still under while the words go on');
  jaunt={...jaunt,left:0};sync();assert(!engine.state.statementUnder&&!finale.stopped,'the words done, it swells to full');
  jaunt={...jaunt,phase:'outcome',left:null};sync();assert.equal(engine.state.statement,'score-finale-1812','Outing complete keeps it, not restarted');
  jaunt=null;sync();assert(!finale.stopped,'closing the card never cuts it');
  finale.onended();await flush();
  assert(engine.state.track.includes('Frontier'),'then the playlist');assert.equal(queued.length,0);
  // Ending a jaunt while its closing is still under the words fades it away.
  jaunt={id:'killing-of-jean-lalime',phase:'closing',stop:null,session:2,left:10};sync();await flush();run();
  const early=ctx.sources.at(-1);assert(engine.state.statementUnder);
  jaunt=null;sync();assert(early.stopped&&engine.state.statement===null,'End fades the closing away');
  run();assert(engine.state.track.includes('Frontier')&&engine.state.playing);
  // Music turned off fades the element away before it is released.
  engine.sync({active:true,ambienceOn:false,musicOn:false,year:'1812',jaunt:null});
  assert.equal(engine.state.playing,false);assert.equal(element.paused,false,'the element fades rather than stopping dead');
  assert.equal(queued.at(-1).ms,MUSIC_FADE.out_s*1000);run();assert(element.paused&&element.src==='','then it is released');
  engine.dispose();run();
}
{
  // T-3710: createSound hands the jaunt under way to the recordings, by id, version, phase and stop.
  const ctx=context(),journey=createJourney({initial:'on-jaunt',root:null});let last;let runtime=null;
  const sound=createSound({audio:()=>ctx,journey,doc:null,storage:null,every:()=>1,cancelEvery(){},
    settings:()=>({soundMaster:1,soundMusic:1,soundAmbience:1,soundEffects:1}),jaunt:()=>runtime,
    recordings:()=>({sync(s){last=s;},dispose(){}})});
  assert.equal(last.jaunt,null,'no jaunt, no score');
  runtime={jaunt:{id:'battle-of-fort-dearborn-grades-3-5',version_of:'battle-of-fort-dearborn',stops:[{id:'the-fort'},{id:'the-bank'}]},
    session:4,phase:'travelling',stopIndex:1,visited:[{id:'the-fort'},{id:'the-bank'}]};
  sound.sync();
  assert.deepEqual(last.jaunt,{id:'battle-of-fort-dearborn-grades-3-5',version_of:'battle-of-fort-dearborn',phase:'travelling',stop:'the-bank',session:4,left:null});
  runtime={...runtime,phase:'outcome',restored:true};sound.sync();
  assert.equal(last.jaunt,null,'a finished outing restored on reload plays no closing again');
  runtime=null;sound.sync();assert.equal(last.jaunt,null);sound.dispose();
  const main=fs.readFileSync(new URL('../renderers/web/js/main.js',import.meta.url),'utf8');
  assert.match(main,/jaunt: \(\) => api\.jaunts\?\.state/,'the app hands its jaunt runtime to the sound');
}
{
  // T-3922 (the owner, 2026-11-30, iPhone): music refused on the way back from another app (no tap
  // behind the play) waits for the next tap instead of giving up for the visit.
  const ctx=context(), media=mediaFactory(); let refuse=true;
  const engine=createRecordedAudio({ctx,ambience:ctx.createGain(),music:ctx.createGain(),
    media:()=>{const m=media.make();m.play=function(){if(refuse)return Promise.reject(Object.assign(Error('no tap'),{name:'NotAllowedError'}));this.paused=false;return Promise.resolve();};return m;},
    fetcher:async()=>({ok:true,json:async()=>catalog})});
  engine.sync({active:true,ambienceOn:false,musicOn:true,year:'1812'});await flush();
  assert.equal(engine.state.playing,false);assert(engine.state.blocked,'a refused play waits');assert.deepEqual(engine.state.errors,[],'and is no error');
  const made=media.made.length;engine.update();await flush();assert.equal(media.made.length,made,'it is not retried without a tap');
  refuse=false;engine.unblock();assert(engine.state.playing,'the next tap starts it');assert(!engine.state.blocked);
  engine.dispose();
}
{
  // T-3922: sound.wake() inside a tap counts a context still resuming as running, and a new
  // context (gesture-gate.js renew) rebuilds the buses and the recordings on it.
  let ctx=context();ctx.state='suspended';const journey=createJourney({initial:'on-jaunt',root:null});const seen=[];let unblocks=0;
  const sound=createSound({audio:()=>ctx,journey,doc:null,storage:null,every:()=>1,cancelEvery(){},
    settings:()=>({soundMaster:1,soundMusic:1,soundAmbience:1,soundEffects:1}),
    recordings:({ctx:c})=>({sync(s){seen.push([c,s.active]);},unblock(){unblocks++;},setSpeechActive(){},dispose(){this.dead=true;}})});
  assert.equal(seen.at(-1)[1],false,'a suspended context is silent');
  sound.wake();assert.equal(seen.at(-1)[1],true,'inside the tap that resumes it, it counts as running');assert.equal(unblocks,1);
  sound.sync();assert.equal(seen.at(-1)[1],false,'and after the tap, only if the resume took');
  const old=ctx;ctx=context();sound.sync();assert.equal(seen.at(-1)[0],ctx,'a new context gets its own recordings');assert.notEqual(old,ctx);
  assert.equal(sound.speech.ctx,ctx,'and narration is handed the new context');
  sound.dispose();
}
{
  // The owner, 2026-11-30: the 18+ tellings' gunshots (battle-audio.js), on the effects bus, from the muzzle.
  const { shotPlacement, shotHeard, createBattleAudio, SHOT_LIMITS } = await import('../renderers/web/js/battle-audio.js');
  const p = shotPlacement(catalog);
  assert.equal(p?.asset.id, 'musket-outdoors', 'the catalogued battle shot');
  assert.deepEqual(p.asset.approved_eras, ['1812']);
  const near = shotHeard(p, 5), mid = shotHeard(p, 120), far = shotHeard(p, 700);
  assert(near.gain > mid.gain && mid.gain > far.gain && near.lowpassHz > far.lowpassHz, 'fainter and duller with distance');
  assert.equal(shotHeard(p, p.max_distance_m + 1), null, 'past its reach, unheard');
  const made = [], played = [];
  const param = () => ({ value: 0, setTargetAtTime() {} });
  const nodeOf = (kind) => { const n = { kind, connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param(), playbackRate: param(),
    positionX: param(), positionY: param(), positionZ: param(), start(t) { played.push({ t, n }); }, stop() {} }; made.push(n); return n; };
  const ctx = { currentTime: 1, createBufferSource: () => nodeOf('source'), createGain: () => nodeOf('gain'), createBiquadFilter: () => nodeOf('filter'),
    createPanner: () => nodeOf('pan'), decodeAudioData: async () => ({ duration: 3.56, numberOfChannels: 1, length: 171000 }) };
  let effects = 1;
  const sound = () => ({ nodes: { effects: { connect() {} } }, speech: { ctx }, state: { silent: false, levels: { effects } } });
  const fetched = [];
  const fetcher = async (url) => { fetched.push(String(url)); return { ok: true, json: async () => catalog, arrayBuffer: async () => new ArrayBuffer(8) }; };
  const battle = createBattleAudio({ sound, fetcher, base: new URL('https://example.test/audio/'), random: () => 0.5 });
  const eye = { x: 0, y: 1.6, z: 0 };
  assert.equal(battle.shot({ x: 10, y: 1.5, z: 0 }, eye), false, 'the first shot before the recording is decoded asks for it');
  await battle.prepare();
  assert(battle.state.ready && fetched.some((u) => u.endsWith('candidates/musket-outdoors.mp3')), 'fetched and decoded once');
  assert.equal(battle.shot({ x: 10, y: 1.5, z: 0 }, eye), true, 'heard ten metres off');
  assert(played[0].t > ctx.currentTime, 'a shot is heard a little after it is seen');
  for (let i = 0; i < 20; i++) battle.shot({ x: 300 + i, y: 1.5, z: 0 }, eye);
  assert(battle.state.voices <= SHOT_LIMITS.voices, 'a volley keeps to its voices');
  effects = 0; const before = played.length;
  assert.equal(battle.shot({ x: 5, y: 1.5, z: 0 }, eye), false); assert.equal(played.length, before, 'effects off: nothing plays');
  const stage = fs.readFileSync(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url), 'utf8');
  assert.match(stage, /hear\?\.shot\?\.\(z\.at, eye\?\.\(\)\)/, 'the stage hears each shot it draws');
}
console.log('SOUND PASS — separate era libraries; no muted fetch; terrain proximity; bounded decoded memory; music stream cleanup; hidden/mute/scene races; no synthetic tones');
