// SPDX-License-Identifier: GPL-3.0-or-later
// T-4836. Explicit localhost rehearsal only. No hosted URL, credentials,
// remote fallback or persistent player transcript. One sentence per WAV.
export const localLab = (url = globalThis.location) =>
  url?.protocol === 'http:' && url.hostname === '127.0.0.1' && new URLSearchParams(url.search).get('voice-lab') === '1';

export async function playTurn({scene,id,date,question,previous,delivery,emotion,output,signal,onLine,onStart,onDone}) {
  if (globalThis.location?.hostname !== '127.0.0.1' || location.protocol !== 'http:') throw Error('Local rehearsal only');
  const {ctx,bus,audible} = output ?? {};
  const audio = !!(audible && ctx && bus && (output.volume ?? 1) > 0);
  const response = await fetch(new URL('/turn', location.origin), {
    mode:'same-origin',
    signal, method:'POST', cache:'no-store', redirect:'error', credentials:'omit',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({scene,id,date,question,previous,delivery,emotion,audio}),
  });
  if (!response.ok || !response.body) throw Error('Local speaker unavailable');
  const reader = response.body.getReader(), decoder = new TextDecoder();
  const playing = new Set(), ended = [];
  let next = 0, buffer = '', line, done;
  function stop() {
    for (const source of playing) { source.stop(); source.disconnect(); source.onended?.(); }
  }
  signal?.addEventListener('abort',stop,{once:true});
  try {
    while (!done) {
      const chunk = await reader.read();
      if (chunk.done) throw Error('Incomplete local turn');
      buffer += decoder.decode(chunk.value,{stream:true});
      if (buffer.length > 4000000) throw Error('Long local turn');
      let split;
      while ((split = buffer.indexOf('\n')) >= 0) {
        const packet = JSON.parse(buffer.slice(0,split));
        buffer = buffer.slice(split+1);
        signal?.throwIfAborted();
        if (packet.kind === 'line' && !line) {
          line = packet;
          onLine?.(packet);
        } else if (packet.kind === 'audio' && audio && line) {
          const bytes = Uint8Array.from(atob(packet.wav),c=>c.charCodeAt(0));
          const clip = await ctx.decodeAudioData(bytes.buffer);
          signal?.throwIfAborted();
          const node = ctx.createBufferSource();
          node.buffer = clip;
          node.connect(bus);
          playing.add(node);
          const start = Math.max(ctx.currentTime + .025, next);
          const timer = setTimeout(() => {
            if (playing.has(node) && !signal?.aborted) onStart?.({
              text:packet.text, duration:clip.duration, ms:packet.ms, emotion:packet.emotion ?? line.emotion,
              audioTime:()=>Math.max(0,ctx.currentTime-start),
            });
          }, Math.max(0,start-ctx.currentTime)*1000);
          ended.push(new Promise(resolve=>{node.onended = () => {
            clearTimeout(timer); playing.delete(node); node.disconnect(); resolve();
          };}));
          node.start(start);
          next = start + clip.duration + .075;
        } else if (packet.kind === 'done' && line && (!audio || ended.length)) {
          done = packet;
          onDone?.(packet);
          break;
        } else throw Error('Invalid local turn');
      }
    }
    await Promise.all(ended);
    signal?.throwIfAborted();
    return line;
  } finally {
    stop();
    signal?.removeEventListener('abort',stop);
    reader.cancel().catch(()=>{});
  }
}

// Fair extras keep their full identity in the journal. Only their
// voice lookup refers to the reviewed role, never a borrowed biography.
export function pilotSpeaker(cast, scene, id, date) {
  if (typeof id !== 'string' || !Array.isArray(cast)) return null;
  let key = id;
  if (scene === '1893' || scene === '1933') key = key.replace(/^extra:[mf]:/,'');
  if (scene === '1893_downtown' && /^extra:f:downtown1893-congress-(approach|stairs-west)$/.test(id)) key = 'passenger_f';
  if (scene === '1893_downtown') {
    const seat = /^extra:([mf]):downtown-seat-\d+$/.exec(id);
    if (seat) key = 'seated_passenger_' + seat[1];
    else if (/^extra:m:downtown1893-congress-(?:leiter|stairs-east)$/.test(id)) key = id.slice(8);
  }
  const actor = cast.find(p=>p.scene===scene && p.id===key);
  if (actor?.date === date) return actor ?? null;
  return scene === '1893' && actor?.alsoOn?.includes(date) ? {...actor, date} : null;
}

export async function loadPilot(scene,id,date,signal) {
  if (!localLab()) return null;
  const response = await fetch(new URL('/cast',location.origin), {
    signal, mode:'same-origin', redirect:'error', credentials:'omit', cache:'no-store',
  });
  return response.ok ? pilotSpeaker(await response.json(),scene,id,date) : null;
}
