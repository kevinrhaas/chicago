// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Kevin 2026-12-09 (1871, Dearborn Street: "one of these guys you could interact with and one you
 * could not"): a figure of the crowd that no record names (crowd-walkers.js, identity 'extra') is
 * still someone you can greet, hear a story from and ask. It is given an id of its own,
 * `extra:<class>:<key>` (class m, f, mc or fc: a man, a woman, a boy, a girl), and borrows the
 * roles, sex, age and origin, and the voice, of one of the town's own tellers of that class.
 *
 * Both libraries carry the same list for each class, in the same order: data/tales/<scene>.json
 * `stand_ins` holds the tellers' ids (tools/build_tales.py), data/street/<scene>.json `stand_ins`
 * the voice each of them speaks in (tools/build_street_talk.mjs). One hash of the figure's key
 * picks the same place in both, so the story and the voice agree. Nothing of the stand-in's own
 * record (their name, their persona, their own stories) is ever given to the figure.
 */

/** A small stable hash (FNV-1a) of a string. */
function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

const EXTRA = /^extra:(m|f)(c?):(.+)$/;
const FEMALE = /woman|girl|lady|wife|mrs|miss|maid|^glessner_frances_m_1904$|^ryan_kate_1904_cook$|^nelson_christine_1904_errand$/i;
const CHILD = /(^|_)(boy|girl|toddler|child|teen)(_|$)/i;

/** True for an id made by extraId. */
export const isExtra = (personId) => EXTRA.test(String(personId ?? ''));

/** The id of a crowd figure: its class read from its body (`assetId`), then its crowd key. */
export function extraId(key, assetId = '') {
  const a = String(assetId ?? '');
  const sex = FEMALE.test(a) ? 'f' : 'm';
  return `extra:${sex}${CHILD.test(a) ? 'c' : ''}:${key}`;
}

/** The sex and childhood an extra id was given: { sex, child } or null. */
export function extraClass(personId) {
  const m = EXTRA.exec(String(personId ?? ''));
  return m ? { sex: m[1], child: m[2] === 'c' } : null;
}

/** Where in its class's list an extra falls, or -1 (none, or no list). */
function slotOf(lists, personId) {
  const m = EXTRA.exec(String(personId ?? ''));
  if (!m) return { list: null, i: -1 };
  const list = lists?.[m[1] + m[2]]?.length ? lists[m[1] + m[2]] : lists?.[m[1]];
  if (!list?.length) return { list: null, i: -1 };
  return { list, i: fnv(m[3]) % list.length };
}

/** From a list keyed by class (`stand_ins`), the entry for this extra, or null. */
export function standInOf(lists, personId) {
  const { list, i } = slotOf(lists, personId);
  return i < 0 ? null : list[i] || null;
}

/** How an extra is named on screen: "A man in the crowd", "A girl in the crowd". */
export function extraLabel(personId) {
  const c = extraClass(personId);
  if (!c) return 'Someone in the crowd';
  return `${c.child ? (c.sex === 'f' ? 'A girl' : 'A boy') : (c.sex === 'f' ? 'A woman' : 'A man')} in the crowd`;
}
