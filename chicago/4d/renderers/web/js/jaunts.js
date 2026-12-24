import { count as countField } from './field-log.js'; // T-2660: started and finished, on this device only
import { authoredLeg } from './travel-estimate.js'; // T-3355: a leg's own mode
/** Content-only session state. No destination or jaunt identity is special. */
export const SESSION_KEY = 'c4d.jaunt.session.v1';
export const emptyState = () => ({ jaunt: null, session: null, leg: 0, stopIndex: 0,
  visited: [], vars: {}, inventory: [], events: [], eventSeq: 0, phase: 'menu', choice: null,
  mode: null, modeChosen: false, estimate: null, notice: null, restored: false, context: null, contextDismissed: false });
export function matches(test, vars, inventory) {
  if (!test) return true;
  if (test.all) return test.all.every(t => matches(t, vars, inventory));
  if (test.any) return test.any.some(t => matches(t, vars, inventory));
  if (test.not) return !matches(test.not, vars, inventory);
  if (test.has) return inventory.includes(test.has);
  const a = vars[test.var], b = test.value;
  return ({ '<': a < b, '<=': a <= b, '==': a === b, '!=': a !== b, '>=': a >= b, '>': a > b })[test.op] ?? false;
}
export const currentStop = s => s.jaunt?.stops.find(stop => stop.id === s.visited[s.stopIndex]?.id);
// T-3355: the mode this leg travels in. An authored leg may name its own (a long ride
// Instantly); it applies until the visitor picks a mode, so a mode the visitor picked,
// and Straight there, still win. T-3405: "picked" is `modeChosen`, not "differs from the
// default": a visitor who chose Fly on a Fly jaunt was still sent Instantly on such legs.
const ownLegMode = (s, fromId, toId) => {
  if (!s.jaunt || s.modeChosen || s.mode !== s.jaunt.default_mode) return s.mode;
  const own = authoredLeg(s.jaunt, fromId, toId)?.mode;
  return own && (s.jaunt.allowed_modes || []).includes(own) ? own : s.mode;
};
export function legMode(s) {
  if (s.instant) return 'instantly';
  return ownLegMode(s, s.fromStopId, currentStop(s)?.id);
}
/** T-3405: the mode the picker shows — the leg being travelled, or at a stop the leg to
 *  its one next stop — so a leg that goes its own way says so, and can be changed. */
export function shownMode(s) {
  if (!s.jaunt) return s.mode;
  const phase = s.phase === 'detail' ? s.detailPhase : s.phase;
  if (['travelling', 'paused'].includes(phase)) return s.instant ? s.mode : legMode(s);
  const stop = currentStop(s), next = s.visited[s.stopIndex + 1]?.id
    ?? (stop?.choices?.length ? null : stop?.next);
  return next && s.jaunt.stops.some(x => x.id === next) ? ownLegMode(s, stop.id, next) : s.mode;
}
const money = cents => Math.abs(cents) < 100 ? `${Math.abs(cents)} ¢` : `$${(Math.abs(cents) / 100).toFixed(2)}`;
const label = name => name.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
// Units a visitor can read as a resource. Any other unit (the pilot's `preference`) is
// the outing's own bookkeeping for branching, and is never shown as a chip or a cost.
const SHOWN_UNITS = new Set(['cents', 'minutes', 'count']);
export const shownResource = spec => SHOWN_UNITS.has(spec?.unit);
export function formatResource(name, value, spec = {}) {
  if (spec.unit === 'cents') return `${label(name)} ${money(value)}`;
  if (spec.unit === 'minutes') return `${label(name)} ${value} min`;
  return `${label(name)} ${value}`;
}
function rawEffects(s, list = []) {
  const vars = { ...s.vars }, inventory = new Set(s.inventory);
  let overflow = null;
  for (const e of list) {
    if (e.var) {
      const spec = s.jaunt.variables[e.var], raw = e.op === 'set' ? e.value : vars[e.var] + e.value;
      if (raw < spec.min || raw > spec.max) overflow ??= { kind: 'variable', name: e.var, raw, spec };
      vars[e.var] = Math.max(spec.min, Math.min(spec.max, raw));
    } else if (e.op === 'add') {
      if (!inventory.has(e.item) && inventory.size >= (s.jaunt.inventory?.capacity ?? 0))
        overflow ??= { kind: 'inventory', item: e.item };
      else inventory.add(e.item);
    } else if (e.op === 'remove') inventory.delete(e.item);
  }
  return { vars, inventory: [...inventory], overflow };
}
export function choiceStatus(s, choice) {
  if (!matches(choice.when, s.vars, s.inventory)) {
    const test = choice.when;
    if (test?.var && s.jaunt.variables[test.var]?.unit === 'cents')
      return { available: false, reason: `Needs ${money(test.value)} · you have ${money(s.vars[test.var])}` };
    if (test?.has) return { available: false, reason: `Needs ${label(test.has)}` };
    return { available: false, reason: 'Unavailable after your earlier choices' };
  }
  const result = rawEffects(s, choice.effects);
  if (result.overflow?.kind === 'inventory')
    return { available: false, reason: `Basket full · ${s.inventory.length} of ${s.jaunt.inventory.capacity}` };
  if (result.overflow?.kind === 'variable') {
    const { name, raw, spec } = result.overflow;
    if (spec.unit === 'cents' && raw < spec.min)
      return { available: false, reason: `Not enough ${label(name).toLowerCase()} · you have ${money(s.vars[name])}` };
    return { available: false, reason: `${label(name)} is already at its ${raw > spec.max ? 'maximum' : 'minimum'}` };
  }
  return { available: true, reason: null };
}
export const choicesFor = s => (currentStop(s)?.choices || []).filter(c => choiceStatus(s, c).available);
export function choiceConsequence(s, choice) {
  const details = [];
  for (const e of choice.effects || []) {
    if (e.var) {
      const spec = s.jaunt.variables[e.var];
      if (!shownResource(spec)) continue;
      if (spec.unit === 'cents' && e.op === 'inc' && e.value < 0)
        details.push(`costs ${money(e.value)} · you have ${money(s.vars[e.var])}`);
      else if (e.op === 'inc') details.push(`${label(e.var)} ${e.value >= 0 ? '+' : ''}${e.value} · you have ${s.vars[e.var]}`);
      else details.push(`${label(e.var)} becomes ${formatResource(e.var, e.value, spec).replace(`${label(e.var)} `, '')}`);
    } else if (e.op === 'add') details.push(`adds ${label(e.item).toLowerCase()} · basket ${s.inventory.length}/${s.jaunt.inventory?.capacity ?? 0}`);
    else if (e.op === 'remove') details.push(`uses ${label(e.item).toLowerCase()}`);
  }
  return details.length ? details.join(' · ') : choice.consequence;
}
export function resourceSummary(s) {
  const rows = Object.entries(s.jaunt?.variables || {}).filter(([, spec]) => shownResource(spec)).map(([name, spec]) => formatResource(name, s.vars[name], spec));
  if (s.jaunt?.inventory) rows.push(`Basket ${s.inventory.length}/${s.jaunt.inventory.capacity}`);
  return rows;
}
/**
 * T-3432 (owner, 2026-11-06: "the last stop screen should be more obvious that you are at
 * the last stop"): this stop is where the outing ends. A stop whose next is an ending, or whose
 * every choice goes to one; a stop that goes on, or that may (one choice continues), is not.
 */
/**
 * T-3459: the season a dated stop stands in, by its month (March to May spring, June to
 * August summer, September to November fall, December to February winter), or null for
 * a stop with no date. The owner, 2026-11-07: a jaunt that says spring 1812 opened in his
 * own Winter, because a stop's date moved the sun and never the Season.
 */
export function seasonOfDate(date) {
  const month = Number(/^\d{4}-(\d{2})-\d{2}$/.exec(date ?? '')?.[1]);
  if (!(month >= 1 && month <= 12)) return null;
  return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'][month - 1];
}
/**
 * T-3495 (owner, 2026-11-07: "by default with the jaunts when going on them the people should
 * be hidden so that they don't interfere ... I am concerned about all these soldiers around the
 * fort hanging out 24 7"): the people a stop calls for, by person id: its own `people`, then
 * the people its person cards link. Everyone else stays out of the scene while the jaunt is on.
 */
export function stopPeople(stop) {
  const linked = (stop?.links || []).filter(l => l?.kind === 'person').map(l => l.id);
  return [...new Set([...(Array.isArray(stop?.people) ? stop.people : []), ...hostIds(stop), ...linked].filter(id => typeof id === 'string' && id))];
}
/** T-3525: the people who tell a stop, standing at their marks (jaunt-hosts.js). */
export const hostIds = stop => (Array.isArray(stop?.hosts) ? stop.hosts : []).map(h => h?.person).filter(id => typeof id === 'string' && id);
/** T-3525: who a jaunt keeps in the scene now: the stop's people, and on the way from a stop
 *  its hosts too, so the one who sent the visitor on does not vanish behind them. */
export function keptPeople(s) {
  const here = [...stopPeople(currentStop(s)), ...hostsAhead(s).flatMap(hostIds)];
  if (!['travelling', 'paused'].includes(s?.phase)) return [...new Set(here)];
  const from = s.jaunt?.stops.find(stop => stop.id === s.fromStopId);
  return [...new Set([...here, ...hostIds(from)])];
}
/** The owner, 2026-12-07: "none of the jaunts should make you wait for the person to show, the
 *  people should be positioned near the default stop for the jaunt and they should be in view
 *  when you land". How many stops ahead on the route have their hosts already out at their marks. */
export const HOSTS_AHEAD = 3;
/** The next HOSTS_AHEAD stops on this outing's route that have hosts, nearest first. */
export function hostsAhead(s, count = HOSTS_AHEAD) {
  if (!s?.jaunt?.stops || !Array.isArray(s.visited) || !s.visited.length) return [];
  const byId = new Map(s.jaunt.stops.map(x => [x.id, x]));
  return routeStops(s).stops.filter(x => x.index > s.stopIndex).slice(0, count)
    .map(x => byId.get(x.id)).filter(stop => hostIds(stop).length);
}
/** T-3553: the people a stop's stage plays (jaunt-stage.js); their everyday figures stay held. */
export const stagedIds = stop => (Array.isArray(stop?.stage?.cast) ? stop.stage.cast : []).map(c => c?.person).filter(id => typeof id === 'string' && id);
/** T-3553: who the crowd keeps now: the stop's people, but never one its stage plays (their
 *  staged figure is them), so nobody is drawn twice. */
export const crowdKept = s => { const staged = new Set(stagedIds(currentStop(s))); return keptPeople(s).filter(id => !staged.has(id)); };
/**
 * T-3553 (the owner, 2026-11-16: "make sure there are people present and doing interactive works
 * and daily activities and relevant actions and in scene of jaunt all eras"): a stop that plays
 * no history of its own (no `stage`) and has nobody telling it (no `hosts`) keeps the town's own
 * people about its stand, going about their day, where T-3495 held everyone out. The stop it is,
 * or null where the stop's own people are the scene.
 */
export const localsStop = stop => (stop && !stop.stage?.cast?.length && !hostIds(stop).length ? stop : null);
/** T-3459: the season a stop is shown in: its date's, else the jaunt's ambience, else null. */
export const stopSeason = (jaunt, stop) => seasonOfDate(stop?.date) || jaunt?.ambience?.season || null;
/** T-3459: the light a jaunt opens in, for its menu row and welcome: its ambience, else the
 *  first stop's own hour and its date's season. */
export function openingLight(jaunt) {
  const first = jaunt?.stops?.[0];
  const hour = first?.hour || jaunt?.ambience?.hour, season = stopSeason(jaunt, first);
  return hour || season ? { ...(hour ? { hour } : {}), ...(season ? { season } : {}) } : null;
}
export function isFinalStop(s) {
  const stop = currentStop(s);
  if (!stop || s.stopIndex < s.visited.length - 1) return false;
  const ends = next => next === '$end' || (s.jaunt.endings || []).some(x => x.id === next);
  const choices = stop.choices || [];
  const chosen = choices.find(c => c.id === s.choice);
  if (chosen) return ends(chosen.next ?? stop.next);
  if (choices.length && choices.some(c => c.next)) return choices.every(c => ends(c.next ?? stop.next));
  return stop.next != null ? ends(stop.next) : s.stopIndex === s.jaunt.stops.length - 1;
}
/**
 * T-3754: how many stops this outing's route takes, the ones walked and the most still ahead.
 * A jaunt whose choices branch holds more stops than any one route visits (Errands Before the
 * March: six places, four on every route), so counting the file said "Final stop · 4 of 6" at
 * its real last stop, and the owner read it as the jaunt stopping short. A choice taken (or
 * picked and not yet taken) counts the way it goes; one not yet made counts its longest way.
 */
export function routeCount(s) {
  const jaunt = s?.jaunt;
  if (!jaunt?.stops?.length) return 0;
  const byId = new Map(jaunt.stops.map(x => [x.id, x])), memo = new Map(), path = new Set();
  const ahead = id => {
    if (memo.has(id)) return memo.get(id);
    const stop = byId.get(id);
    if (!stop || path.has(id)) return 0;
    path.add(id);
    let most = 0;
    for (const next of stop.choices?.length ? stop.choices.map(c => c.next ?? stop.next) : [stop.next])
      if (byId.has(next)) most = Math.max(most, 1 + ahead(next));
    path.delete(id); memo.set(id, most);
    return most;
  };
  const visited = s.visited?.length ? s.visited : [{ id: jaunt.stops[0].id }], last = visited.at(-1);
  const stop = byId.get(last.id), picked = stop?.choices?.find(c => c.id === s.choice);
  const next = last.committed ? last.next : picked && s.stopIndex === visited.length - 1 ? picked.next ?? stop.next : undefined;
  const more = last.committed || next !== undefined ? (byId.has(next) ? 1 + ahead(next) : 0) : ahead(last.id);
  return visited.length + more;
}
/**
 * T-3753 (the owner, 2026-11-26: "Allow users to jump directly to a specific stop within a
 * jaunt rather than only progressing sequentially"): the stops of the route the visitor is on,
 * in order, each { id, index, state }: the stops already on it ('seen', or 'here' where they
 * stand or are going), then the ones it goes on to ('ahead'): from its last stop, by each
 * stop's own way on (and the choice picked at the stop they stand at). A stop that asks for a
 * choice before it goes on ends what is known: `open` says a choice there decides the rest, so
 * a stop on another branch is never offered. Every stop of a jaunt without choices is listed.
 */
const wayOn = (stop, choiceId) => { const c = stop?.choices?.find(x => x.id === choiceId); return c ? (c.next ?? stop.next) : stop?.next; };
export function routeStops(s) {
  if (!s?.jaunt || !s.visited?.length) return { stops: [], open: false };
  const byId = new Map(s.jaunt.stops.map(x => [x.id, x]));
  const stops = s.visited.map((v, i) => ({ id: v.id, index: i, state: i === s.stopIndex ? 'here' : 'seen' }));
  const lastIndex = s.visited.length - 1, last = s.visited[lastIndex];
  if (last.committed) return { stops, open: false };
  const on = new Set(stops.map(x => x.id));
  let stop = byId.get(last.id), next = wayOn(stop, lastIndex === s.stopIndex ? s.choice : null);
  while (typeof next === 'string' && byId.has(next) && !on.has(next)) {
    on.add(next); stops.push({ id: next, index: stops.length, state: 'ahead' });
    stop = byId.get(next); next = wayOn(stop, null);
  }
  const open = next == null && !!stop?.choices?.some(c => byId.has(c.next ?? stop.next));
  return { stops, open };
}
export const canNext = s => (s.phase === 'atStop' || (s.phase === 'detail' && s.detailPhase === 'atStop'))
  && !!(s.stopIndex < s.visited.length - 1 || currentStop(s)?.next || s.choice);
const append = (s, type, data = {}, eventId = null) => {
  const eventSeq = s.eventSeq + 1;
  return { ...s, eventSeq, events: [...s.events,
    { id: eventId || `${s.session}:${eventSeq}`, type, ...data }] };
};
function effects(s, list = []) {
  const { vars, inventory } = rawEffects(s, list);
  return { ...s, vars, inventory };
}
function initialResources(jaunt) {
  return { vars: Object.fromEntries(Object.entries(jaunt.variables || {}).map(([k, v]) => [k, v.initial])),
    inventory: [...(jaunt.inventory?.initial || [])] };
}
function revise(s) {
  const kept = s.visited.slice(0, s.stopIndex + 1).map((v, i) => i === s.stopIndex
    ? { id: v.id } : { ...v });
  let resources = { ...s, ...initialResources(s.jaunt) };
  for (const visit of kept.slice(0, -1)) {
    const stop = s.jaunt.stops.find(x => x.id === visit.id);
    const choice = stop?.choices?.find(x => x.id === visit.choice);
    resources = effects(resources, choice?.effects);
  }
  const cut = s.events.findIndex(event => event.type === 'decision' && event.stop === currentStop(s).id);
  resources = { ...resources, visited: kept, choice: null, phase: 'atStop', outcome: null,
    error: null, events: cut < 0 ? s.events : s.events.slice(0, cut), restored: false };
  return append(resources, 'revise', { stop: currentStop(s).id });
}
const fallbackEnding = () => ({ id: 'content-error', fallback: true, completion_eligible: false, read_s: 0,
  text: 'This outing reached an unfinished ending. Return to the Jaunts Menu and choose another route.' });
function endingFor(s, next) {
  const endings = s.jaunt.endings || [];
  if (next === '$end') return endings.find(x => !x.default && matches(x.when, s.vars, s.inventory))
    || endings.find(x => x.default) || fallbackEnding();
  const ending = endings.find(x => x.id === next);
  return ending && matches(ending.when, s.vars, s.inventory) ? ending : fallbackEnding();
}
function move(s, index) {
  return append({ ...s, fromStopId: index === s.stopIndex ? s.fromStopId : currentStop(s)?.id, context: null, contextDismissed: false, stopIndex: index, leg: s.leg + 1, phase: 'travelling', choice: null, error: null, instant: false },
    'depart', { stop: s.visited[index].id, leg: s.leg + 1 });
}
export function reduce(s, e) {
  if (e.type === 'START') {
    if (!e.jaunt?.stops?.length || e.jaunt.review_required) throw new Error('Jaunt unavailable');
    return append({ ...emptyState(), jaunt: e.jaunt, session: e.session, leg: 1, phase: 'opening',
      visited: [{ id: e.jaunt.stops[0].id }], mode: e.jaunt.allowed_modes?.includes(e.mode) ? e.mode : e.jaunt.default_mode,
      modeChosen: e.chosen === true && !!e.jaunt.allowed_modes?.includes(e.mode),
      ...initialResources(e.jaunt) }, 'start');
  }
  if (!s.jaunt) return s;
  if (['ARRIVE', 'STOPPED', 'FAILED', 'CONTEXT'].includes(e.type) && (e.session !== s.session || e.leg !== s.leg)) return s;
  if (e.type === 'CONTEXT' && s.phase === 'travelling') return { ...s, context: e.context };
  if (e.type === 'DISMISS_CONTEXT') return { ...s, contextDismissed: true };
  if (e.type === 'END') return emptyState();
  // The owner, 2026-11-16: the closing scene (jaunt-pace.js) ends on its own clock, at the
  // visitor's Finish Jaunt, or when they open the menu: then comes Outing complete.
  if (s.phase === 'closing') {
    if (['FINISH', 'NEXT', 'MENU'].includes(e.type)) return { ...s, phase: 'outcome' };
    return s;
  }
  // …and the flight to the first stop, read to by its opening, can be skipped to the stop.
  if (e.type === 'SKIP' && s.phase === 'opening')
    return append({ ...s, phase: 'atStop', error: null }, 'arrival', { stop: currentStop(s).id, leg: s.leg });
  // T-3405: picking the mode the jaunt is already on still counts when the leg was going
  // its own way (the picker showed that leg's mode): from then on every leg takes it.
  if (e.type === 'MODE' && s.jaunt.allowed_modes?.includes(e.mode) && s.phase !== 'outcome'
    && (e.mode !== s.mode || !s.modeChosen)) {
    if (e.mode === s.mode && shownMode(s) === e.mode && legMode(s) === e.mode) return { ...s, modeChosen: true };
    const changed = append({ ...s, mode: e.mode, modeChosen: true }, 'mode', { mode: e.mode });
    return ['travelling', 'paused'].includes(s.phase) ? move(changed, s.stopIndex) : changed;
  }
  if (e.type === 'INSTANT' && ['travelling', 'paused'].includes(s.phase))
    return { ...move(s, s.stopIndex), instant: true };
  if (e.type === 'RIDE' && s.phase === 'paused') return move(s, s.stopIndex);
  if (e.type === 'ARRIVE' && ['opening', 'travelling'].includes(s.phase))
    return append({ ...s, phase: 'atStop', error: null }, 'arrival', { stop: currentStop(s).id, leg: s.leg });
  if (e.type === 'FAILED' && s.phase === 'travelling') return { ...s, error: e.message };
  if (e.type === 'STOPPED' && s.phase === 'travelling')
    return append({ ...s, phase: 'paused', leg: s.leg + 1, error: null }, 'pause', { reason: e.reason });
  if (e.type === 'MENU') {
    if (['menu', 'outcome'].includes(s.phase)) return s;
    // T-3432: the flight to the start is landed when the menu opens, so it resumes at the stop.
    return append({ ...s, phase: 'menu', resumePhase: s.phase === 'detail' ? s.detailPhase || 'atStop' : s.phase === 'paused' ? 'travelling'
      : s.phase === 'opening' ? 'atStop' : s.phase, leg: s.leg + 1 }, 'pause');
  }
  if (e.type === 'RESUME' && s.phase === 'menu') {
    const resumed = append({ ...s, phase: s.resumePhase || 'atStop' }, 'resume');
    return resumed.phase === 'travelling' ? move(resumed, s.stopIndex) : resumed;
  }
  if (e.type === 'DETAIL' && ['atStop', 'travelling', 'paused'].includes(s.phase))
    return { ...s, phase: 'detail', detailPhase: s.phase, leg: s.leg + (s.phase === 'travelling' ? 1 : 0) };
  if (e.type === 'RETURN' && s.phase === 'detail')
    return s.detailPhase === 'travelling' ? move(s, s.stopIndex) : { ...s, phase: s.detailPhase || 'atStop', detailPhase: null };
  if (e.type === 'RETRY' && s.phase === 'travelling' && s.error) return move(s, s.stopIndex);
  if (e.type === 'PREV' && ['travelling', 'paused', 'atStop', 'detail'].includes(s.phase)) return s.stopIndex ? move(s, s.stopIndex - 1) : s;
  // T-3753: straight to a stop of the route (routeStops), back or ahead, as Skip the ride goes.
  // Ahead, each stop between is passed as Next stop passes it (its choice, where one is picked
  // at the stop the visitor stands at, else none), so a saved outing replays to the same place.
  if (e.type === 'JUMP' && ['opening', 'atStop', 'travelling', 'paused', 'detail'].includes(s.phase)) {
    const to = routeStops(s).stops.find(x => x.id === e.stop);
    if (!to) return s;
    if (to.index === s.stopIndex) return s.phase === 'opening' ? reduce(s, { type: 'SKIP' }) : s;
    if (to.state !== 'ahead') return { ...move(s, to.index), instant: true };
    const from = currentStop(s)?.id, lastIndex = s.visited.length - 1;
    let t = { ...s, phase: 'atStop', detailPhase: null, stopIndex: lastIndex, choice: s.stopIndex === lastIndex ? s.choice : null };
    while (t.visited.length - 1 < to.index) {
      const before = t;
      t = reduce(t, { type: 'NEXT' });
      if (t === before || t.phase !== 'travelling') return s;
      if (t.visited.length - 1 < to.index) t = { ...t, phase: 'atStop' };
    }
    return { ...t, fromStopId: from, instant: true };
  }
  if (e.type === 'REVISE' && ['atStop', 'detail'].includes(s.phase) && s.visited[s.stopIndex]?.committed) return revise(s);
  if (!['atStop', 'detail'].includes(s.phase)) return s;
  if (e.type === 'CHOOSE' && !s.visited[s.stopIndex].committed && choicesFor(s).some(c => c.id === e.id)) return { ...s, choice: e.id };
  if (e.type !== 'NEXT' || !canNext(s)) return s;
  if (s.stopIndex < s.visited.length - 1) return move(s, s.stopIndex + 1);
  const stop = currentStop(s), choice = stop.choices?.find(c => c.id === s.choice), next = choice?.next ?? stop.next;
  if (next === 'Previous') return s.stopIndex ? move(s, s.stopIndex - 1) : s;
  const eventId = e.eventId || `${s.session}:decision:${stop.id}:${choice?.id ?? 'continue'}`;
  if (s.events.some(event => event.id === eventId)) return s;
  let updated = effects(s, choice?.effects);
  updated = append({ ...updated, visited: s.visited.map((v, i) => i === s.stopIndex ? { ...v, committed: true, choice: choice?.id, next } : v) },
    'decision', { stop: stop.id, choice: choice?.id ?? null }, eventId);
  const ending = next === '$end' || s.jaunt.endings.some(x => x.id === next) ? endingFor(updated, next) : null;
  // A runtime with a closing scene (`e.closing`) shows a real ending before Outing complete.
  if (ending) return append({ ...updated, phase: e.closing && !ending.fallback ? 'closing' : 'outcome', outcome: ending, choice: null, leg: s.leg + 1,
    error: ending.fallback ? 'No declared ending matched this route.' : null }, 'complete', { ending: ending.id });
  if (!s.jaunt.stops.some(x => x.id === next)) throw new Error('Unknown validated stop');
  return move({ ...updated, visited: [...updated.visited, { id: next }] }, updated.visited.length);
}

export function replaySession(jaunt, saved, session = 1) {
  if (!saved || saved.jaunt !== jaunt.id || saved.content_version !== jaunt.content_version || !Array.isArray(saved.events))
    throw new Error('version');
  if (saved.events.length > 500 || saved.events.some(e => !e || typeof e.id !== 'string' || typeof e.type !== 'string'))
    throw new Error('corrupt');
  const picked = [...saved.events].reverse().find(e => e.type === 'mode')?.mode;
  const mode = picked || jaunt.default_mode;
  let state = reduce(emptyState(), { type: 'START', jaunt, session, mode, chosen: !!picked });
  state = reduce(state, { type: 'ARRIVE', session, leg: state.leg });
  for (const event of saved.events.filter(e => e.type === 'decision')) {
    if (state.phase === 'outcome' || currentStop(state)?.id !== event.stop) throw new Error('corrupt');
    if (event.choice != null) state = reduce(state, { type: 'CHOOSE', id: event.choice });
    state = reduce(state, { type: 'NEXT', eventId: event.id });
    if (state.phase === 'closing') state = reduce(state, { type: 'FINISH' });
    if (state.phase === 'travelling') state = reduce(state, { type: 'ARRIVE', session, leg: state.leg });
  }
  if (saved.events.some(e => e.type === 'complete') && state.phase !== 'outcome') throw new Error('corrupt');
  const position = [...saved.events].reverse().find(e => ['arrival', 'depart'].includes(e.type) && e.stop);
  const positionIndex = position && state.visited.findIndex(visit => visit.id === position.stop);
  if (positionIndex >= 0 && state.phase !== 'outcome') state = { ...state, stopIndex: positionIndex };
  return state.phase === 'outcome' ? { ...state, restored: true }
    : { ...state, phase: 'menu', resumePhase: 'atStop', restored: true };
}

/** Adapters own UI and travel. Tokens invalidate every obsolete completion. */
export function createJaunts({ scene = '1835', load, resolve, place, travel, enter, showMenu, render, openDetail, closeDetail, onError,
  estimate = () => null, contextForRoute = () => null, onComplete = () => {}, storage: suppliedStorage,
  // T-2652: the mode the visitor's getting-there choice asks of this Jaunt, or null for its own.
  preferredMode = () => null,
  // T-3432: the flight to the first stop. `approach(target)` is asked before the visitor is
  // set down (it reads where they are), and returns { begin(callbacks) -> bool } or null;
  // `begin` is called once they stand at the start, and flies there from where they were.
  // Without it, or when it declines (reduced motion, nothing to fly), the start is a jump.
  approach = null,
  // T-3328: the scene's hour (api.timeOfDay, T-3331). A stop with an `hour` sets it on
  // arrival, transiently; a stop without one, and the end of the jaunt, give the visitor's
  // own hour back. Optional: a harness without it plays the jaunt in the hour it has.
  // T-3377: a jaunt's `ambience` is the hour and season it opens in (a morning walk in
  // spring, a night walk in the fall): its hour stands at every stop without one of its
  // own, its season for the whole outing, and both are given back when it ends.
  hour = null, season = null,
  // T-3863 (the owner, 2026-12-05: "i left the great fire and then it says i am at before the
  // fire and the date is not right"): when the visitor leaves an outing (End, its last card,
  // Look around) `handoff({ jaunt, stop })` may take over the hour and season it held, and
  // returns true when it has; they are then not given back here. A jaunt parked at the menu,
  // or a new one started, gives them back as ever. Optional.
  handoff = null,
  // T-3495: the everyday people. `crowd.hold(ids, { locals })` keeps only the people named (a
  // stop's `stopPeople`), and at a `localsStop` (T-3553) the town's people about its stand too,
  // and holds everyone else out of the scene; `crowd.restore()` gives them all
  // back. Held from the flight to the first stop until the jaunt ends, completes or goes to
  // the menu. Optional: a harness without it plays the jaunt with whoever stands there.
  crowd = null,
  // T-3525: a stop's hosts (jaunt-hosts.js): `hosts.sync(stop, { arrived })` brings the people
  // who tell a stop to their marks on the way to it and greets the visitor on arrival;
  // `hosts.release()` lets them all go back about their day. Optional, like the crowd.
  hosts = null,
  // T-3553: a stop's stage (jaunt-stage.js): `stage.sync(stop, { arrived })` builds the stop's
  // history with its people while the visitor travels and plays it on arrival; `stage.replay()`
  // plays it again; `stage.release()` takes it away. Optional, like the hosts.
  stage = null,
  // The owner, 2026-11-16: a jaunt opens and closes on its own words (jaunt-pace.js).
  // `voiceover(jaunt, part, id)` resolves to the seconds the voice reading that part will
  // take (null when nothing will be heard), so the flight to the start is flown for as long
  // as its opening is read. `closing.begin(state, callbacks)` flies the eye to the jaunt's
  // last view while its ending shows (and is read); with it, finishing the last stop opens a
  // closing scene, and Outing complete comes after (`finish`). Both optional.
  voiceover = null, closing = null,
  // The teen playtest, 2026-12-05 ("After Finish: stuck 144 ft in the air"): when an outing
  // completes, `settle({ jaunt, stop })` sets the visitor down on the ground at its last stop
  // (the closing scene leaves them hovering over its last look). Optional.
  settle = null,
  // T-4164 (the owner, 2026-12-12; PRs 2285 and 2490 left it): the first jaunt of a visit froze
  // the page while its stand and its first leg built the route grid (19 million cells in 1812,
  // a window in 1871). `prepare(destination)` gets the first stop's ground ready off the frame
  // (route.js warmLater); start() waits for it, alongside the opening's voice. Optional.
  prepare = null,
  // T-4293 (People H07): the people's build queue reads the tour (tour-approach.js):
  // `meet.route(points)` each leg's route as travel planned it (null off a leg),
  // `meet.hosts(stop, { arrived, ahead })` who speaks next and who stands ahead, and
  // `meet.release()` when the outing is over. Optional, like the hosts.
  meet = null }) {
  const sessionKey = scene === '1835' ? SESSION_KEY : `${SESSION_KEY}.${scene}`;
  let state = emptyState(), serial = 0, request, detailRequest, destroyed = false, previousMode;
  let storage = suppliedStorage;
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  const clearSaved = () => { try { storage?.removeItem(sessionKey); } catch { /* memory-only */ } };
  const persist = () => {
    if (!state.jaunt) return clearSaved();
    try { storage?.setItem(sessionKey, JSON.stringify({ content_version: state.jaunt.content_version,
      jaunt: state.jaunt.id, events: state.events })); } catch { /* memory-only */ }
  };
  // One queue for the light, so a season (which moves the sun's day) lands before the
  // hour solved on it, and a give-back never overtakes the set it undoes.
  // T-3459: `seasonHeld` is the season the outing holds ('' when none): a dated stop's own,
  // else the jaunt's ambience; it changes only when a stop asks for another. Seasons run on
  // their own queue, and the hour waits only for a season to BEGIN (its day moves at once;
  // its woods re-grow after, seconds on a slow device): an hour held back behind the
  // re-growing left a stop in the last stop's light and date.
  let hourSet = false, hourHeld = '', seasonHeld = '', lightQueue = Promise.resolve(), seasonQueue = Promise.resolve();
  const queueLight = fn => { lightQueue = lightQueue.then(fn).catch(() => { /* the light stays; the outing goes on */ }); };
  const queueSeason = fn => {
    let begun;
    const begin = new Promise(resolve => { begun = resolve; });
    seasonQueue = seasonQueue.then(() => { try { return fn(); } finally { begun(); } })
      .catch(() => { /* the season stays; the outing goes on */ });
    queueLight(() => begin);
  };
  const restoreHour = () => {
    if (!hour || !hourSet) return;
    hourSet = false; hourHeld = '';
    queueLight(() => hour.restore());
  };
  const restoreLight = () => {
    restoreHour();
    if (!season || !seasonHeld) return;
    seasonHeld = '';
    queueSeason(() => season.restore());
  };
  // The outing is over: the page may carry its light on (a jaunt left while the 1871 city
  // burns stays on the fire night, in that roam); otherwise it is given back.
  const leaveLight = from => {
    let kept = false;
    if (handoff && from?.jaunt && (hourSet || seasonHeld)) {
      try { kept = !!handoff({ jaunt: from.jaunt, stop: currentStop(from) }); } catch { kept = false; }
    }
    if (!kept) { restoreLight(); return; }
    hourSet = false; hourHeld = ''; seasonHeld = '';
  };
  const applyHour = stop => {
    const ambience = state.jaunt?.ambience, wanted = stopSeason(state.jaunt, stop);
    const leafDate = stop?.date || ambience?.date || null;
    const seasonKey = `${wanted}@${leafDate || ''}`;
    if (season && wanted && seasonKey !== seasonHeld) {
      seasonHeld = seasonKey;
      queueSeason(() => season.set(wanted, { transient: true, date: leafDate }));
    }
    if (!hour) return;
    const value = stop?.hour || ambience?.hour;
    if (!value) { restoreHour(); return; }
    const date = stop?.hour ? stop.date : undefined, key = `${value}@${date || ''}`;
    // A relight is a sky bake: the jaunt's one hour, held stop after stop, is set once.
    if (hourSet && hourHeld === key) return;
    hourSet = true; hourHeld = key;
    queueLight(() => hour.set(value, { date, transient: true }));
  };
  // T-3495: the key of the people held to ('' = nobody kept), or null when nobody is held.
  let crowdHeld = null;
  const restoreCrowd = () => {
    if (!crowd || crowdHeld === null) return;
    crowdHeld = null;
    try { crowd.restore(); } catch { /* the people stay as they were; the outing goes on */ }
  };
  const syncCrowd = () => {
    if (!crowd) return;
    if (!state.jaunt || ['menu', 'outcome'].includes(state.phase)) { restoreCrowd(); return; }
    const ids = crowdKept(state), locals = localsStop(currentStop(state));
    const key = `${ids.join(' ')}${locals ? ` @${locals.id}` : ''}`;
    if (crowdHeld === key) return;
    crowdHeld = key;
    try { crowd.hold(ids, { locals }); } catch { /* the people stay as they were; the outing goes on */ }
  };
  // T-3525: the stop whose hosts are out ('' = none), and whether the visitor has arrived.
  let hostsKey = null;
  let hostCut = false; // true only after an actual synchronous camera cut, before its first frame
  const releaseHosts = () => {
    if (!hosts || hostsKey === null) return;
    hostsKey = null;
    try { hosts.release(); } catch { /* the people stay as they were; the outing goes on */ }
  };
  const syncHosts = () => {
    if (!hosts) return;
    if (!state.jaunt || state.phase === 'outcome') { releaseHosts(); return; }
    if (state.phase === 'menu' || state.phase === 'closing') return; // pause keeps the existing host at their mark for Resume; the closing keeps the last
    const stop = currentStop(state), arrived = state.phase === 'atStop' || (state.phase === 'detail' && state.detailPhase === 'atStop');
    const ahead = hostsAhead(state);
    const key = `${state.session}:${stop?.id ?? ''}:${arrived ? 'here' : 'coming'}:${ahead.map(x => x.id).join(',')}`;
    const cut = hostCut; hostCut = false;
    if (hostsKey === key && !cut) return;
    hostsKey = key;
    let waiting = false;
    try {
      waiting = !!hosts.sync(stop ?? null, { arrived, retain: keptPeople(state), cut, ahead,
        onReady: () => {
          if (hostsKey !== key || !state.hostWaiting) return;
          state = { ...state, hostWaiting: false }; render(state);
        } })?.waiting;
    } catch { /* the outing goes on without them */ }
    state = { ...state, hostWaiting: arrived && waiting };
  };
  // T-4293: what the people's build queue was last told ('' never; null released).
  let meetKey = null;
  const releaseMeet = () => {
    if (!meet || meetKey === null) return;
    meetKey = null;
    try { meet.release(); } catch { /* the people are built by distance; the outing goes on */ }
  };
  const syncMeet = () => {
    if (!meet) return;
    if (!state.jaunt || ['menu', 'outcome'].includes(state.phase)) { releaseMeet(); return; }
    if (state.phase === 'closing') return; // the last stop's hosts stay as they were
    const stop = currentStop(state), arrived = state.phase === 'atStop' || (state.phase === 'detail' && state.detailPhase === 'atStop');
    const ahead = hostsAhead(state);
    const key = `${state.session}:${state.leg}:${state.phase}:${stop?.id ?? ''}:${arrived ? 'here' : 'coming'}:${ahead.map(x => x.id).join(',')}`;
    if (meetKey === key) return;
    meetKey = key;
    // A leg's route comes with its ride (travel's onRoute, below); any other phase has none.
    try { meet.route(null); meet.hosts(stop ?? null, { arrived, ahead }); } catch { /* the outing goes on */ }
  };
  // T-3553: the stop whose stage is up, and whether it is playing.
  let stageKey = null;
  const releaseStage = () => {
    if (!stage || stageKey === null) return;
    stageKey = null;
    try { stage.release(); } catch { /* the outing goes on without it */ }
  };
  const syncStage = () => {
    if (!stage) return;
    if (!state.jaunt || ['outcome', 'menu'].includes(state.phase)) { releaseStage(); return; }
    if (state.phase === 'closing') return; // the last scene stays up (a fort still burning) under the closing
    const stop = currentStop(state), arrived = state.phase === 'atStop' || (state.phase === 'detail' && state.detailPhase === 'atStop');
    if (!stop?.stage?.cast?.length) { releaseStage(); return; }
    const key = `${state.session}:${stop.id}:${arrived ? 'here' : 'coming'}`;
    if (stageKey === key) return;
    stageKey = key;
    try { stage.sync(stop, { arrived }); } catch { /* the outing goes on without it */ }
  };
  const restore = () => { if (previousMode !== undefined) travel.setMode(previousMode); previousMode = undefined; };
  const cancel = (reason = 'jaunt') => travel.stop(reason);
  const dismissDetail = () => { detailRequest?.abort(); detailRequest = null; closeDetail(); };
  function dispatch(event) {
    const old = state;
    state = reduce(state, event);
    if (state === old) return false;
    // T-1258: the one moment an outing completes; the daybook's award is idempotent anyway.
    const done = p => p === 'outcome' || p === 'closing';
    if (done(state.phase) && !done(old.phase)) {
      countField('jauntFinished'); // T-2660
      try { onComplete(state); } catch { /* the outing still ends */ }
    }
    if (old.phase === 'detail' && state.phase !== 'detail') dismissDetail();
    if (state.jaunt && !['DETAIL', 'RETURN'].includes(event.type) && (state.leg !== old.leg || state.phase !== old.phase || state.mode !== old.mode || state.modeChosen !== old.modeChosen))
      state = { ...state, estimate: estimate(state) };
    if (event.cut === true) hostCut = true;
    syncCrowd();
    syncHosts();
    syncStage();
    syncMeet();
    render(state);
    if (state.phase === 'atStop' && (old.phase !== 'atStop' || old.stopIndex !== state.stopIndex || old.session !== state.session))
      applyHour(currentStop(state));
    if (old.phase === 'opening' && state.phase !== 'opening' && event.type !== 'ARRIVE') cancel('jaunt'); // T-3432: lands the flight
    if (state.phase === 'travelling' && (old.leg !== state.leg || old.phase !== state.phase)) {
      cancel(['MODE', 'INSTANT'].includes(event.type) ? 'replan' : 'jaunt'); dismissDetail();
      if (previousMode === undefined) previousMode = travel.mode;
      const token = { session: state.session, leg: state.leg }, target = resolve(currentStop(state).destination);
      const instant = legMode(state) === 'instantly';
      travel.setMode(legMode(state));
      if (!target || !travel.go(target, { token,
        onArrive: tags => dispatch({ type: 'ARRIVE', ...tags, cut: instant }),
        onStop: tags => dispatch({ type: 'STOPPED', ...tags }),
        onRoute: route => {
          if (state.session !== token.session || state.leg !== token.leg || state.phase !== 'travelling') return;
          try { meet?.route(route?.points ?? null); } catch { /* the people are built by distance */ }
          dispatch({ type: 'CONTEXT', ...token, context: contextForRoute(state, route) });
        } }))
        dispatch({ type: 'FAILED', ...token, message: 'This stop could not be reached. Try again, go back, or end the jaunt.' });
    } else if (state.phase === 'closing' && old.phase !== 'closing') {
      cancel('jaunt'); dismissDetail();
      const token = { session: state.session, leg: state.leg };
      try { closing?.begin(state, { token, onArrive: () => {}, onStop: () => {} }); } catch { /* the ending still shows */ }
    } else if (state.phase === 'detail') {
      cancel('detail');
    } else if (state.phase === 'paused') {
      cancel(); restore();
    } else if (['menu', 'outcome'].includes(state.phase)) {
      cancel(); dismissDetail(); restore();
      if (state.phase === 'outcome' && old.phase !== 'outcome' && settle) {
        try { settle({ jaunt: state.jaunt, stop: currentStop(state) }); } catch { /* the outing still ends */ }
      }
      if (state.phase === 'menu' && state.jaunt) restoreLight(); else leaveLight(old);
      showMenu({ state, returnId: state.jaunt?.id ?? old.jaunt?.id });
    }
    persist();
    return true;
  }
  async function start(id, { mode, chosen } = {}) {
    const generation = ++serial; request?.abort(); request = new AbortController();
    state = emptyState(); clearSaved(); cancel(); dismissDetail(); restore(); restoreLight(); restoreCrowd(); releaseHosts(); releaseStage(); releaseMeet(); render(state);
    try {
      const jaunt = await load(id, { signal: request.signal });
      if (destroyed || generation !== serial) return false;
      if (!jaunt?.stops?.length || jaunt.review_required) throw new Error('Jaunt unavailable');
      let ready = null;
      try { ready = prepare ? Promise.resolve(prepare(jaunt.stops[0].destination)).catch(() => null) : null; } catch { ready = null; }
      // The owner, 2026-11-16: the opening is read on the way, so the flight lasts as long
      // (asked before the visitor is moved, so nothing is seen of the wait).
      let seconds = null;
      if (voiceover) {
        try { seconds = await voiceover(jaunt, 'opening', 'opening'); } catch { seconds = null; }
        if (destroyed || generation !== serial) return false;
      }
      if (ready) {
        await ready;
        if (destroyed || generation !== serial) return false;
      }
      const target = resolve(jaunt.stops[0].destination);
      const flight = target ? approach?.(target) ?? null : null;   // T-3432: before the visitor is set down
      if (!target || !enter(target) || !place(target)) throw new Error('Starting place unavailable');
      previousMode = travel.mode;
      // T-3405: a mode handed in by the visitor's own switch (Move › Jaunts use my choice)
      // is a pick; a restart keeps whether the outing's mode was picked.
      const preferred = mode == null ? preferredMode(jaunt) : null;
      state = reduce(state, { type: 'START', jaunt, session: generation, mode: mode ?? preferred ?? undefined,
        chosen: chosen ?? preferred != null });
      // T-3432: fly to the first stop, the welcome page open on the way; a visitor who asked
      // for Instantly still jumps. A landing for any reason is the arrival.
      const token = { session: generation, leg: state.leg };
      const land = () => dispatch({ type: 'ARRIVE', ...token });
      if (state.mode !== 'instantly' && flight?.begin?.({ token, label: jaunt.places?.[jaunt.stops[0].destination.id] ?? target.label,
        seconds, onArrive: land, onStop: land })) {
        state = { ...state, estimate: estimate(state) }; syncCrowd(); syncHosts(); syncStage(); syncMeet(); render(state); applyHour(currentStop(state)); persist();
      } else land();
      countField('jauntStarted'); // T-2660
      return true;
    } catch (error) { if (generation === serial && error.name !== 'AbortError') onError(error); return false; }
    finally { if (generation === serial) request = null; }
  }
  async function restoreSession() {
    let saved;
    try {
      const raw = storage?.getItem(sessionKey);
      if (!raw) return false;
      saved = JSON.parse(raw);
      if (!saved || typeof saved.jaunt !== 'string' || !Array.isArray(saved.events)) throw new Error('corrupt');
    } catch {
      clearSaved(); state = { ...emptyState(), notice: 'A damaged saved outing was discarded.' }; render(state); return false;
    }
    try {
      const jaunt = await load(saved.jaunt);
      if (saved.content_version !== jaunt.content_version) throw new Error('version');
      state = replaySession(jaunt, saved, ++serial); render(state); persist();
      if (state.phase === 'atStop') applyHour(currentStop(state));
      return true;
    } catch (error) {
      clearSaved(); state = { ...emptyState(), notice: error.message === 'version'
        ? 'A saved outing from an older version was discarded.' : 'A damaged saved outing was discarded.' };
      render(state); return false;
    }
  }
  const explore = () => { ++serial; request?.abort(); const from = state; state = emptyState(); clearSaved(); cancel(); dismissDetail(); restore(); leaveLight(from); restoreCrowd(); releaseHosts(); releaseStage(); releaseMeet(); render(state); };
  return { start, get state() { return state; }, next: () => dispatch({ type: 'NEXT', closing: !!closing }), prev: () => dispatch({ type: 'PREV' }),
    finish: () => dispatch({ type: 'FINISH' }), skip: () => dispatch({ type: 'SKIP' }),
    choose: id => dispatch({ type: 'CHOOSE', id }), retry: () => dispatch({ type: 'RETRY' }),
    revise: () => dispatch({ type: 'REVISE' }), restore: restoreSession,
    setMode: mode => dispatch({ type: 'MODE', mode }), straight: () => dispatch({ type: 'INSTANT' }),
    jump: id => dispatch({ type: 'JUMP', stop: id }), // T-3753: straight to a stop of the route
    resumeRide: () => dispatch({ type: 'RIDE' }),
    // T-3553: Watch again: the stop's stage from the beginning.
    replay() { if (!stage || state.phase !== 'atStop' || !currentStop(state)?.stage?.cast?.length) return false;
      try { return !!stage.replay(); } catch { return false; } },
    // The burning of the fort: the visitor puts their torch to the nearest building.
    kindle() { if (!stage?.kindle || state.phase !== 'atStop' || !currentStop(state)?.stage?.fire?.visitor) return null;
      try { return stage.kindle() ?? null; } catch { return null; } },
    end() { ++serial; request?.abort(); return dispatch({ type: 'END' }); }, menu: () => dispatch({ type: 'MENU' }),
    resume() { if (state.phase !== 'menu' || !state.jaunt) return false;
      const target = state.restored ? resolve(currentStop(state).destination) : null;
      if (state.restored && (!target || !enter(target) || !place(target))) return false;
      if (!state.restored && !enter(null, { resume: true })) return false;
      if (state.restored) hostCut = true; // place(target) above is the actual camera cut
      previousMode = travel.mode; state = { ...state, restored: false }; return dispatch({ type: 'RESUME' }); },
    restart: () => state.jaunt && start(state.jaunt.id, { mode: state.mode, chosen: state.modeChosen }),
    detail(link) {
      if (!dispatch({ type: 'DETAIL' })) return false;
      detailRequest = new AbortController();
      const signal = detailRequest.signal;
      Promise.resolve().then(() => { if (!signal.aborted) return openDetail(link, { signal }); }).catch(() => {
        if (!signal.aborted) dispatch({ type: 'RETURN' });
      });
      return true;
    },
    dismissContext: () => dispatch({ type: 'DISMISS_CONTEXT' }),
    returnFromDetail: () => dispatch({ type: 'RETURN' }), explore,
    destroy() { destroyed = true; explore(); },
  };
}
