// SPDX-License-Identifier: GPL-3.0-or-later
// One transaction per turn. Keep the story flags, clue and errand in the same save so
// an item can't vanish between leaving a conversation and opening the Pack. No player
// text, narration, actor references, or information about a different district is saved.
const stores = new Map();
export function journalFor(scene) {
  if (!stores.has(scene)) stores.set(scene, createJournal(scene));
  return stores.get(scene);
}
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 240;
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const marked = v => plain(v) && validId(v.id) && typeof v.label === 'string' && typeof v.reply === 'string';
function decode(text, scene) {
  const data = JSON.parse(text);
  if (data?.version !== 1 || data.scene !== scene || !Array.isArray(data.people)) throw Error('Wrong journal');
  const rows = new Map();
  for (const p of data.people) {
    if (!plain(p) || !validId(p.id) || rows.has(p.id) || typeof p.name !== 'string' || !plain(p.state)
      || (p.clue != null && !marked(p.clue)) || (p.item != null && (!p.clue || !marked(p.item) || p.state.collected !== true))
      || (p.witness != null && (!p.item || !validId(p.witness.id) || p.witness.id === p.id || typeof p.witness.name !== 'string'))
      || (p.complete && !p.witness)) throw Error('Incomplete journal');
    rows.set(p.id, p);
  }
  return rows;
}

export function createJournal(scene, storage = () => globalThis.localStorage) {
  const key = 'chicago4d.encounters.v1.' + scene;
  const listeners = new Set();
  let problem = null, rows = new Map(), last = null;
  function read() {
    if (problem) return;
    let raw;
    try { raw = storage().getItem(key); } catch { problem = 'storage'; return; }
    if (raw === last) return;
    try { rows = raw === null ? new Map() : decode(raw, scene); last = raw; }
    catch { problem = 'damaged'; } // Leave an unreadable copy untouched.
  }
  function save(person) {
    rows.set(person.id, person);
    if (!problem) {
      try {
        const raw = JSON.stringify({ version: 1, scene, people: [...rows.values()] });
        storage().setItem(key, raw);
        last = raw;
      } catch { problem = 'storage'; }
    }
    for (const fn of listeners) { try { fn(); } catch { /* A view can refresh next time. */ } }
    return person;
  }
  return {
    get error() { return problem; },
    get(id) { read(); return rows.get(id); },
    people() { read(); return [...rows.values()]; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // Only a reward effect creates an object. Previewing an item or repeating an answer never does.
    record({ personId: id, name }, turn) {
      if (!validId(id) || !plain(turn?.state) || (turn.state.key != null && turn.state.key !== scene + ':' + id)) return null;
      read();
      // The read may have picked up a newer visit. A delayed greeting must
      // not roll back a story, substitute a different mark or orphan an item.
      const prior = rows.get(id);
      const state = { ...turn.state };
      if (prior?.state.story) state.story = true;
      if (prior?.clue) state.mark = prior.state.mark;
      const row = { ...prior, id, name: typeof name === 'string' ? name : prior?.name ?? 'A passerby',
        young: !!turn.young, state };
      for (const e of turn.effects ?? []) {
        if (row.young) continue;
        if (e.type === 'clue' && !row.clue && marked(turn.clue)) row.clue = turn.clue;
        if (e.type === 'collect' && row.clue && state.story && state.mark === turn.state.mark
          && !row.item && marked(turn.item)) row.item = turn.item;
      }
      state.clue = !!row.clue;
      state.collected = !!row.item;
      return save(row);
    },
    acknowledge(from, by) {
      read();
      const source = rows.get(from), witness = rows.get(by);
      if (!source?.item || !witness || witness.young || from === by || source.witness) return null;
      return save({ ...source, witness: { id: by, name: witness.name } });
    },
    returnTo(id) {
      read();
      const source = rows.get(id);
      return source?.witness && !source.complete ? save({ ...source, complete: true }) : null;
    },
  };
}

export function nextStep(row) {
  if (!row.item) return row.state.story ? 'Ask to take the object.' : 'Hear the story and ask to take the object.';
  if (row.complete) return 'Word brought back from ' + row.witness.name + '.';
  if (row.witness) return 'Bring word from ' + row.witness.name + ' back to ' + row.name + '.';
  return 'Show it to another person nearby, then bring word back.';
}

// Use the current trek's own directions and waypoint. Off a trek, prefer a nearby
// named free-roam destination over an arbitrary camera or an interior viewpoint.
export function destinationFor(treks, scene, here) {
  const run = treks?.state;
  const trek = run && treks.list.find(t => t.id === run.id);
  if (trek) {
    const goal = run.phase === 'getting-there' ? trek.start : trek.goals.find(g => g.id === run.goal);
    if (goal?.at) return { id: goal.id ?? trek.id, label: goal.label, how: goal.how, e: goal.at[0], n: goal.at[1], trek: true };
    return null;
  }
  let dest = null, best = Infinity;
  for (const a of scene.anchors ?? []) {
    if (scene.roam_starts?.ids?.length && !scene.roam_starts.ids.includes(a.id)) continue;
    const d = Math.hypot(a.local_e - here.e, a.local_n - here.n);
    if (!(d > 12 && d < best) || !(a.short || a.label)) continue;
    best = d;
    dest = { id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n };
  }
  return dest;
}
