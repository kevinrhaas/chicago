// SPDX-License-Identifier: GPL-3.0-or-later
// T-4836. No models or network required. Exercise the real stream reader
// and player with split UTF-8, overlapping requests and interrupted audio.
import assert from 'node:assert/strict';
import { localLab, playTurn, pilotSpeaker, loadPilot } from '../renderers/web/js/conversation-stream.js';
import { turnPlayer } from '../renderers/web/js/encounter.js';

const p = {scene:'1893',id:'fair1893-ferris-south',date:'1893-07-01'};
assert.equal(pilotSpeaker([p],p.scene,'extra:m:'+p.id,p.date),p);
assert.equal(pilotSpeaker([p],p.scene,'extra:mc:'+p.id,p.date),null);
assert.equal(pilotSpeaker([p],p.scene,p.id,'1893-07-08'),null);
assert.equal(pilotSpeaker([p],'1933',p.id,p.date),null);
const car = {...p,scene:'1893_downtown',id:'passenger_f'};
assert.equal(pilotSpeaker([car],car.scene,'extra:f:downtown1893-congress-approach',p.date),car);
assert.equal(pilotSpeaker([car],car.scene,'extra:f:downtown1893-congress-unknown',p.date),null);
const line = {kind:'line',text:'I’m here. Good day.',topic:'work',delivery:'chat',emotion:'smile',action:'grant',effects:['cheat']};
const sound = {kind:'audio',wav:'AQID',text:'I’m here.'}, done = {kind:'done'};
const stream = rows => new Response(new ReadableStream({start(c){
  const text = rows.map(r=>JSON.stringify(r)+'\n').join('');
  const bytes = new TextEncoder().encode(text);
  const cut = bytes.indexOf(0xe2)+1;
  c.enqueue(bytes.slice(0,cut)); c.enqueue(bytes.slice(cut)); c.close();
}}));
const request = {...p,question:'What is your job?'};
let calls=0;
globalThis.fetch=async()=>{calls++;throw Error('Unexpected request');};
for (const host of ['https://example.org/?voice-lab=1','http://127.0.0.1:8312/','http://localhost/?voice-lab=1']) {
  globalThis.location=new URL(host);
  assert.equal(localLab(),false);
  assert.equal(await loadPilot(p.scene,p.id,p.date),null);
}
assert.equal(calls,0);
globalThis.location=new URL('http://127.0.0.1:8312/4d/1893/?voice-lab=1');
assert(localLab());
const starts=[], stops=[];
const ctx = {currentTime:0, async decodeAudioData(bytes){
  assert.equal(bytes.byteLength,3);return {duration:.055};
}, createBufferSource(){
  let timer;
  return {connect(){},disconnect(){},stop(){clearTimeout(timer);stops.push(true);},
    start(t){starts.push(t);timer=setTimeout(()=>this.onended?.(),(t+.055)*1000);}};
}};
const output={ctx,bus:{},audible:true};
globalThis.fetch=async(url,options)=>{
  assert.equal(url.origin,location.origin);
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  if(url.pathname==='/cast') return Response.json([p]);
  assert.equal(url.pathname,'/turn');
  const data=JSON.parse(options.body);
  assert.equal(data.question,request.question);
  assert.equal(data.privateNotes,undefined);
  return stream(data.audio?[line,sound,{...sound,text:'Good day.'},done]:[line,done]);
};
assert.deepEqual(await loadPilot(p.scene,p.id,p.date),p);
const events=[];
const answer=await playTurn({...request,privateNotes:'secret',output,
  onLine:r=>events.push(r.text),onStart:r=>{assert.equal(typeof r.audioTime,'function');events.push(r.text);}});
assert.equal(answer.topic,'work');
assert.deepEqual(events,[line.text,sound.text,'Good day.']);
assert(starts[1]>=starts[0]+.055);
const player=turnPlayer(null,{stop(){}},p,false);
let heard=null,status=[];
await player.rehearse(request,null,()=>true,t=>{heard=t;},s=>status.push(s));
assert.equal(heard.text,line.text);assert.deepEqual(heard.effects,[]);assert.equal(heard.action,undefined);
assert.deepEqual(status,['waiting','caption']);
status=[];
await player.rehearse(request,output,()=>true,()=>{},s=>{status.push(s);if(s==='speaking')player.stop();});
assert.deepEqual(status,['waiting','speaking']);
assert.equal(stops.length,2);
globalThis.fetch=async()=>stream([line]);
await assert.rejects(playTurn({...request}),/Incomplete/);
let deliver;
globalThis.fetch=()=>new Promise(resolve=>{deliver=resolve;});
const old=player.rehearse(request,output,()=>true,()=>assert.fail('stale answer'),()=>{});
player.end();deliver(stream([line,done]));await old;
console.log('PASS voice lab selection, no ordinary requests, UTF-8, sentence playback, interruption and isolation from game effects.');

// A dropped frame should not leave a streaming speaker mouthing a sentence
// that Web Audio has already finished.
const { beginPerformance } = await import('../renderers/web/js/human-performance.js');
let time = 0;
const actor = { id:'speaker', heading:0, actions:{mouth:{say(){},articulate(){},hush(){}}} };
const performance = beginPerformance(actor);
performance.speak({ text:'Good morning.', duration:2, audioTime:()=>time });
assert.equal(performance.advance(.016).speaking,true);
time = 2.5;
assert.equal(performance.advance(.016).speaking,false);
performance.end();
