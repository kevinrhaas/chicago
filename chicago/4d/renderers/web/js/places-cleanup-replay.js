/** A source-bound cleanup plan played against the place's ordered object catalog. */
const INTRO_SECONDS = 1;
const TARGET_DURATION_SECONDS = 75;
const MAX_ITEM_SECONDS = 1.25;
const MIN_ITEM_SECONDS = 0.15;
const BEFORE_FRACTION = 0.4;
const DECISIONS = new Set(['keep', 'refine', 'remove']);

function catalogTimeline(entries, groupOf) {
  const groups = new Map();
  const ids = new Set();
  for (const entry of entries) {
    const { id } = entry;
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('Invalid or repeated cleanup object ID');
    ids.add(id);
    const group = groupOf(entry);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ entry, group });
  }
  return { ids, timeline: [...groups.values()].flat() };
}

export function cleanupDecisions(plan, sourceSha256, ids, originals = ids) {
  if (plan?.version !== 1 || !/^[a-f0-9]{64}$/.test(sourceSha256) || plan.sourceSha256 !== sourceSha256
      || !plan.decisions || typeof plan.decisions !== 'object' || Array.isArray(plan.decisions)) {
    throw new Error('Cleanup plan does not match this MatterPak source');
  }
  for (const [id, choice] of Object.entries(plan.decisions)) {
    if (!ids.has(id) || !DECISIONS.has(choice)) throw new Error('Invalid cleanup decision for ' + id);
    if (choice === 'keep' && !originals.has(id)) throw new Error('Original scan object is unavailable for ' + id);
  }
  return Object.freeze(Object.fromEntries([...ids].map((id) =>
    [id, Object.hasOwn(plan.decisions, id) ? plan.decisions[id] : 'refine'])));
}

/** Times are in seconds. The caller owns the clock and any temporary scene changes. */
export function createCleanupReplay({
  entries,
  sourceSha256,
  hasOriginal = (entry) => entry.hasOriginal === true,
  groupOf = (entry) => entry.category || '',
  render = () => {},
}) {
  const { ids, timeline } = catalogTimeline(entries, groupOf);
  const total = timeline.length;
  const secondsPerItem = (TARGET_DURATION_SECONDS - INTRO_SECONDS) / Math.max(1, total);
  const itemSeconds = Math.min(MAX_ITEM_SECONDS, Math.max(MIN_ITEM_SECONDS, secondsPerItem));
  const duration = total ? INTRO_SECONDS + itemSeconds * total : 0;
  const listeners = new Set();
  let original;
  let decisions;
  let choiceCache;
  let appliedIds;
  let applied;
  let state;

  function choicesAt(completed) {
    if (applied === completed) return choiceCache;
    const next = { ...original };
    const touched = [];
    for (let i = 0; i < completed; i++) {
      const { id } = timeline[i].entry;
      next[id] = decisions[id];
      touched.push(id);
    }
    appliedIds = Object.freeze(touched);
    applied = completed;
    choiceCache = Object.freeze(next);
    return choiceCache;
  }

  function playhead(status, time) {
    const active = status !== 'idle';
    let phase = active ? 'intro' : null;
    let completed = 0;
    let cue;
    if (active && time >= INTRO_SECONDS) {
      const elapsed = time - INTRO_SECONDS;
      const index = Math.min(total - 1, Math.floor(elapsed / itemSeconds));
      const appliedCurrent = elapsed >= (index + BEFORE_FRACTION) * itemSeconds;
      cue = timeline[index];
      completed = index + Number(appliedCurrent);
      phase = status === 'complete' ? 'complete' : appliedCurrent ? 'after' : 'before';
    }
    const choices = active ? choicesAt(completed) : null;
    return Object.freeze({
      status, active, time, duration, completed, total, phase,
      focus: cue?.entry ?? null,
      group: cue?.group ?? null,
      decision: cue ? decisions[cue.entry.id] : null,
      choices, applied: active ? appliedIds : null,
    });
  }

  state = playhead('idle', 0);

  function setPlayhead(status, time) {
    const before = state;
    const frame = playhead(status, time);
    state = frame;
    if (before.status !== frame.status || before.choices !== frame.choices
        || before.focus !== frame.focus || before.phase !== frame.phase) render(frame);
    for (const listener of listeners) listener(frame);
    return frame;
  }

  function seek(seconds) {
    if (!state.active || !Number.isFinite(seconds)) return state;
    const time = Math.max(0, Math.min(seconds, duration));
    if (time === state.time) return state;
    const status = time === duration ? 'complete' : state.status === 'playing' ? 'playing' : 'paused';
    return setPlayhead(status, time);
  }

  return {
    get state() { return state; },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start(plan) {
      if (!total) return state;
      const originals = new Set(timeline.filter(({ entry }) => hasOriginal(entry)).map(({ entry }) => entry.id));
      decisions = cleanupDecisions(plan, sourceSha256, ids, originals);
      original = Object.fromEntries([...ids].map((id) => [id, originals.has(id) ? 'keep' : 'refine']));
      applied = undefined;
      return setPlayhead('playing', 0);
    },
    advance(seconds) {
      return state.status === 'playing' && seconds > 0 ? seek(state.time + seconds) : state;
    },
    pause() {
      return state.status === 'playing' ? setPlayhead('paused', state.time) : state;
    },
    resume() {
      return state.status === 'paused' ? setPlayhead('playing', state.time) : state;
    },
    seek,
    restart() {
      return state.active ? setPlayhead('playing', 0) : state;
    },
    exit() {
      if (!state.active) return state;
      original = decisions = choiceCache = appliedIds = applied = undefined;
      return setPlayhead('idle', 0);
    },
  };
}
