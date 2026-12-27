#!/usr/bin/env node
/**
 * check_places.mjs — hold the built place files to the published records (T-1475).
 *
 *   node check_places.mjs DIR [--year Y] [--web FILE]
 *   node check_places.mjs --self-test DIR
 *
 * Nothing here is shared with build_places.mjs: this reads the raw sidecars, scenes and
 * pictures itself and compares. It holds that
 *   - every structure, corner, viewpoint and drawn landmark of the year is there, once;
 *   - every source index resolves to a source that has a citation, and each claim's sources
 *     and grade are exactly the record's, in order (so none is dropped, added or upgraded);
 *   - a record under review says so, with its reason, and nothing else does;
 *   - names are the record's own or the web's short one;
 *   - no shown text carries a file path, a ticket number, a snake_case id or a web tab's name;
 *   - with --web, every name and position is the one the running web page lists
 *     (capture_web_names.mjs writes that file).
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const APP = path.resolve(import.meta.dirname, '../../..');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const YEARS = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'];
const LEAK = /\b(?:data|docs|tools|generators|assets|tickets|research)\/\S+|\bT-\d{3,5}\b|\b[a-z0-9]+(?:_[a-z0-9]+)+\b|\b(?:Photos|Images|People|Details|Sources|Research) tab\b/;

/** Is a point inside a ring's box? The ring is flat: e, n, e, n, … */
const within = (r, { e, n }) => [[0, e], [1, n]].every(([k, v]) => {
  const side = r.filter((_, i) => i % 2 === k);
  return v >= Math.min(...side) && v <= Math.max(...side);
});

export function checkYear(year, doc, web = null) {
  const bad = [], tally = { places: doc.places.length, claims: 0, unsourced: 0, review: 0, noRecord: 0 };
  const say = (m) => { bad.push(`${year}: ${m}`); };
  const D = path.join(APP, 'data');
  const scene = read(path.join(D, `scenes/${year}.json`)), index = read(path.join(D, `sidecars/${year}/index.json`));
  const goto = read(path.join(D, `goto/${year}.json`)), names = read(path.join(D, `pictures/${year}.json`)).names ?? {};
  const byId = new Map(doc.places.map((p) => [p.id, p]));
  if (byId.size !== doc.places.length) say('a place id is there twice');

  const records = new Map((index.structures ?? []).map((r) => [r.id ?? r, read(path.join(D, `sidecars/${year}/${r.id ?? r}.json`))]));
  for (const m of index.context_models ?? []) if (!records.has(m.id)) records.set(m.id, { ...m, citations: m.citation_ids.map((k) => index.model_sources[k]) });
  const want = new Set([...[...records.keys()].map((id) => `structure:${id}`), ...(scene.anchors ?? []).map((a) => `anchor:${a.id}`),
    ...(index.intersections ?? []).map((i) => `intersection:${i.id}`), ...(goto.places ?? []).map((p) => `place:${p.id}`)]);
  for (const id of want) if (!byId.has(id)) say(`${id} is missing`);
  for (const id of byId.keys()) if (!want.has(id)) say(`${id} is not in the year's published data`);

  for (const [at, s] of doc.sources.entries()) if (!s.citation || !s.title) say(`source ${at} (${s.id}) has no citation or title`);
  const idsOf = (list) => (list ?? []).map((i) => doc.sources[i]?.id ?? `?${i}`).join();
  for (const p of doc.places) {
    for (const [what, text] of [['name', p.name], ['title', p.title], ['sub', p.sub], ['summary', p.summary], ['address', p.address],
      ['about', p.about], ['grade reason', p.gradeWhy], ['review', p.review], ...(p.aka ?? []).map((a) => ['aka', a]),
      ...[...(p.chips ?? []), ...(p.lookFor ?? []), ...(p.notable ?? [])].map((c) => ['card line', c.v]),
      ...(p.facts ?? []).flatMap((f) => [['fact', f.l], ['value', f.v], ['reason', doc.reasons[f.n]]])]) {
      const hit = LEAK.exec(text ?? '');
      if (hit) say(`${p.id}: its ${what} shows "${hit[0]}"`);
    }
    for (const c of [...(p.chips ?? []), ...(p.lookFor ?? []), ...(p.notable ?? [])]) {
      if (c.g !== null && !['attested', 'inferred', 'reconstructed'].includes(c.g)) say(`${p.id}: "${c.v}" is graded ${c.g}`);
    }
    if (!p.name) say(`${p.id} has no name`);
    if (p.kind !== 'structure') {
      tally.noRecord++;
      if (p.provenance !== 'none' || p.grade || p.facts) say(`${p.id} claims provenance the web does not give it`);
      continue;
    }
    const s = records.get(p.id.slice(10));
    if (!s) continue;
    // `documented_range` counts as a claim only when it holds a date, as on the card.
    const r = s.documented_range, pl = s.placement ?? {};
    const claims = [...(r?.from || r?.to ? [r] : []), { confidence: pl.position_confidence, sources: pl.position_sources, note: pl.position_note },
      ...(s.footprint?.confidence ? [s.footprint] : []), ...Object.values(s.attributes ?? {})];
    const mine = p.facts.slice(-claims.length);
    if (p.facts.length < claims.length) say(`${p.id}: ${claims.length} claims in the record, ${p.facts.length} here`);
    claims.forEach((c, i) => {
      tally.claims++;
      if (!c.sources?.length) tally.unsourced++;
      if (mine[i]?.g !== (c.confidence || 'reconstructed')) say(`${p.id}: "${mine[i]?.l}" is ${mine[i]?.g}, the record says ${c.confidence}`);
      if (idsOf(mine[i]?.s) !== (c.sources ?? []).join()) say(`${p.id}: "${mine[i]?.l}" cites [${idsOf(mine[i]?.s)}], the record [${c.sources ?? ''}]`);
      if (!!c.note !== mine[i]?.n >= 0) say(`${p.id}: "${mine[i]?.l}" ${c.note ? 'lost' : 'gained'} its reason`);
    });
    for (const f of p.facts) for (const i of f.s) if (!doc.sources[i]) say(`${p.id}: "${f.l}" cites source ${i}, which is not there`);
    if (idsOf(p.cites) !== (s.citations ?? []).map((c) => c.source_id).join()) say(`${p.id}: its citation list is not the record's`);
    if ((s.review_required === true) !== (p.review !== undefined)) say(`${p.id}: review status is not the record's`);
    if (p.review !== undefined) { tally.review++; if (!p.review) say(`${p.id}: under review with no reason`); }
    if (p.grade !== (s.grade?.value ?? r?.confidence ?? pl.position_confidence ?? 'reconstructed')) say(`${p.id}: grade ${p.grade} is not the record's`);
    const own = names[p.id.slice(10)] ?? s.called ?? s.name;
    if (s.reconstruction?.status !== 'inferred_anonymous' && p.name !== own) say(`${p.id}: named "${p.name}", the web says "${own}"`);
  }
  if (web) {
    const kinds = new Set(['structure', 'anchor', 'intersection', 'place']);
    let seen = 0, rides = 0, shifted = 0;
    for (const w of web.targets.filter((x) => kinds.has(x.kind))) {
      const p = byId.get(`${w.kind}:${w.id}`);
      // The boats' and trains' stops are made while the 3-D page runs; the file says it lacks them.
      if (!p && w.id.startsWith('stop:') && !want.has(`place:${w.id}`) && doc.not_carried.some((x) => x.startsWith('ride stops'))) { rides++; continue; }
      if (!p) { say(`${w.kind}:${w.id} is on the web and not here`); continue; }
      seen++;
      if (p.name !== w.label) say(`${p.id}: named "${p.name}", the web page "${w.label}"`);
      const off = Number.isFinite(w.e) !== Number.isFinite(p.e) || (Number.isFinite(w.e) && Math.hypot(w.e - p.e, w.n - p.n) > 0.05);
      // The page cuts porches into ten 1893 outlines (context.js prairieLandings), which moves the
      // mean of the corners within the same house. Counted, and held to that house's own box.
      if (off && (p.rings ?? []).some((r) => within(r, w))) shifted++;
      else if (off) {
        say(`${p.id}: at ${p.e},${p.n}, the web page ${w.e},${w.n}`);
      }
    }
    if (seen !== doc.places.length) say(`${doc.places.length - seen} places are not on the web page`);
    tally.web = seen;
    Object.assign(tally, { rideStopsNotCarried: rides, elsewhereInSameHouse: shifted });
  }
  return { bad, tally };
}

/** Break a real file eight ways; each must be caught. */
function selfTest(dir) {
  const doc = read(path.join(dir, 'places_1835.json'));
  if (checkYear('1835', doc).bad.length) throw new Error('self-test needs a file that passes');
  const at = (d, id) => d.places.find((p) => p.id === `structure:${id}`);
  const held = doc.places.find((p) => p.review).id;
  const breaks = {
    'a claim upgraded': (d) => { at(d, 'sauganash_hotel').facts.find((f) => f.g === 'reconstructed').g = 'attested'; },
    'a source dropped': (d) => { at(d, 'sauganash_hotel').facts[0].s.pop(); },
    'a dangling source': (d) => { at(d, 'sauganash_hotel').cites.push(9999); },
    'a review flag cleared': (d) => { delete d.places.find((p) => p.id === held).review; },
    'a name changed': (d) => { at(d, 'sauganash_hotel').name = 'Sauganash Inn'; },
    'a place left out': (d) => { d.places.pop(); },
    'a file path shown': (d) => { at(d, 'sauganash_hotel').summary += ' See data/structures/sauganash_hotel.json'; },
    'a grade given to a viewpoint': (d) => { d.places.find((p) => p.kind === 'anchor').grade = 'attested'; },
  };
  for (const [what, make] of Object.entries(breaks)) {
    const d = structuredClone(doc);
    make(d);
    if (!checkYear('1835', d).bad.length) throw new Error(`self-test: ${what} was not caught`);
    console.log(`self-test: ${what} is caught`);
  }
}

if (import.meta.main) {
  const argv = process.argv.slice(2), dir = argv.find((a, i) => !a.startsWith('--') && !['--year', '--web'].includes(argv[i - 1]));
  const value = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
  if (!dir) { console.error('usage: check_places.mjs DIR [--year Y] [--web FILE] | --self-test DIR'); process.exit(2); }
  if (argv.includes('--self-test')) { selfTest(dir); process.exit(0); }
  let failed = 0;
  for (const year of value('--year') ? [value('--year')] : YEARS) {
    const file = path.join(dir, `places_${year}.json`);
    if (!existsSync(file)) { console.log(`FAIL ${year}: no file`); failed++; continue; }
    const { bad, tally } = checkYear(year, read(file), value('--web') ? read(value('--web')) : null);
    failed += bad.length;
    for (const m of bad.slice(0, 20)) console.log(`FAIL ${m}`);
    if (bad.length > 20) console.log(`FAIL ${year}: and ${bad.length - 20} more`);
    console.log(`${bad.length ? 'FAIL' : 'ok'} ${year}: ${JSON.stringify(tally)}`);
  }
  process.exit(failed ? 1 : 0);
}
