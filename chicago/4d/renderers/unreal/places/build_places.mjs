#!/usr/bin/env node
/**
 * build_places.mjs — the native app's place data (T-1475): one compact JSON file per
 * year, made from the same published files, by the same modules, as the web's Go to
 * list and place cards.
 *
 *   node build_places.mjs --all --out <dir>
 *   node build_places.mjs --year 1904 --out <project>/Content/ChicagoData
 *   node build_places.mjs --all --out <dir> --inputs-ready   (the three derived inputs exist)
 *
 * WHAT IT READS is listed in `inputs` below and nowhere else: files publish.sh puts on the
 * public site (scenes, sidecars, goto, terrain, context streets, today's streets), and the
 * three overlays publish.sh derives (reader, pictures, inspect), derived here the same way.
 * It never opens data/research, data/sources, data/residents or a ticket. A household's
 * people are not carried: the sidecar's `residents` reach the file only as the names the
 * web's own search and titles already show.
 *
 * WHAT IT WRITES is a whitelist, field by field. Names come from destinations.js, titles and
 * summaries from popup.js `cardOpening` and the compiled summary records, facts from
 * inspect-sources.js `buildingFacts` (the list Inspect's Details tab shows). A reason that
 * the web holds back as "written for researchers" is held back here with the same words.
 *
 * Nothing is upgraded. A claim with no sources keeps an empty list, a place with no record
 * says `provenance: "none"`, and a record under review carries its reason.
 *
 * Frame: local east/north metres. Unreal X = e*100, Y = -n*100 (import_scene.py, and the
 * web slices).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const APP = path.resolve(import.meta.dirname, '../../..');
export const YEARS = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'];
export const SCHEMA = 'chicago4d-places/1';
const js = (name) => import(pathToFileURL(path.join(APP, 'renderers/web/js', name)));

const { createDestinations, DESTINATION_GROUPS } = await js('destinations.js');
const { displayName } = await js('display-name.js');
const { cardOpening } = await js('popup.js');
const { clean, fallbackSummary, overviewMore, sentenceCount, FRONT_PAGE } = await js('fallback-summary.js');
const { builtPhrase } = await js('range-words.js');
const { readerCopy } = await js('reader-text.js');
const { buildingFacts, sourceTitle, sourceTag } = await js('inspect-sources.js');
const { occupiedPolygons } = await js('occupied-footprints.js');
const { t } = await js('strings/index.js');
const { gradeTerm } = await js('strings/terms.js');

const GRADES = ['attested', 'inferred', 'reconstructed'];
/** A record's location line can name the file it was read off; the web's search text keeps it, this file does not. */
const FILE_WORD = /\(?\b(?:data|docs|tools|assets|generators)\/\S+/g;
const round = (v, k = 100) => Math.round(v * k) / k;

/** The three files publish.sh derives rather than commits. */
export function deriveInputs() {
  for (const args of [['tools/compile_reader_text.py'], ['tools/compile_pictures.py'], ['tools/compile_summaries.py', '--build']]) {
    const run = spawnSync('python3', args, { cwd: APP, encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`${args[0]} failed: ${run.stderr || run.stdout}`);
  }
}

/** The loader's own entry list (scene-loader.js loadScene): the index rows, then its context models. */
function loadRegistry(index, scene, read) {
  const registry = new Map();
  for (const row of index.structures ?? []) {
    const id = typeof row === 'string' ? row : row.id;
    registry.set(id, { id, sidecar: read(row.sidecar ? `data/${row.sidecar}` : `data/sidecars/${scene.id}/${id}.json`) });
  }
  for (const model of index.context_models ?? []) {
    if (registry.has(model.id) || model.scene !== scene.id || model.target_date !== scene.target_date) continue;
    const citations = (model.citation_ids ?? []).map((key) => index.model_sources?.[key]);
    if (!citations.length || citations.some((c) => !c)) throw new Error(`${scene.id}/${model.id}: a district source does not resolve`);
    registry.set(model.id, { id: model.id, sidecar: { ...model, citations } });
  }
  return registry;
}

/** The ground as the web's map paints it (navigation.js groundRGB): 0 water, 1..19 land by height. */
function groundRaster(meta, bin) {
  const step = Math.max(1, Math.ceil(Math.max(meta.cols, meta.rows) / 320));
  const cols = Math.ceil(meta.cols / step), rows = Math.ceil(meta.rows / step);
  const heights = new Int16Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const out = Buffer.alloc(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const h = heights[Math.min(meta.rows - 1, y * step) * meta.cols + Math.min(meta.cols - 1, x * step)] * meta.scale + meta.offset;
      out[y * cols + x] = h < -0.02 ? 0 : 1 + Math.max(0, Math.min(18, Math.round(Math.max(0, h) * 4)));
    }
  }
  return { e: meta.origin_e, n: meta.origin_n, cell: meta.cell_m * step, cols, rows, rle: rle(out) };
}

/** [value, run, value, run, …]: the raster is long runs of water and flat ground. */
function rle(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length;) {
    let j = i;
    while (j < bytes.length && bytes[j] === bytes[i]) j++;
    out.push(bytes[i], j - i);
    i = j;
  }
  return out;
}

/** The streets this year's web map draws, and a plain line where there are none. */
function mapStreets(scene, index, bounds, read) {
  const inside = (pts) => pts.some(([e, n]) => e >= bounds.eMin && e <= bounds.eMax && n >= bounds.nMin && n <= bounds.nMax);
  const flat = (pts) => pts.flatMap(([e, n]) => [round(e, 10), round(n, 10)]);
  if (index.streets?.length) {
    return { era: 'period', note: null, lines: index.streets.filter((s) => s.path_local_enu_m?.length)
      .map((s) => ({ name: s.name_1835 ?? s.name ?? null, pts: flat(s.path_local_enu_m) })) };
  }
  if (scene.id === '1871') {
    return { era: 'period', note: null, lines: (read('data/context/1871.json').streets ?? [])
      .filter((s) => Array.isArray(s.a) && Array.isArray(s.b) && inside([s.a, s.b]))
      .map((s) => ({ name: s.name ?? null, pts: flat([s.a, s.b]) })) };
  }
  if (scene.id === '1904') {
    // The web's 1904 map draws today's lines, having no period street layer of its own.
    const doc = read('data/modern/streets.json');
    const at = Object.fromEntries(Object.keys(doc.fields ?? {}).map((k, i) => [k, i]));
    const nameAt = Array.isArray(doc.fields) ? doc.fields.indexOf('name') : at.name ?? 0;
    const lines = [];
    for (const row of doc.segments) {
      const xy = row.at(-1), pts = [];
      for (let i = 0; i + 1 < xy.length; i += 2) pts.push([xy[i], xy[i + 1]]);
      if (inside(pts)) lines.push({ name: doc.names[row[nameAt]] ?? null, pts: flat(pts) });
    }
    return { era: 'today', note: "Street lines are today's streets.", lines };
  }
  return { era: null, note: 'This map has no street lines for this year.', lines: [] };
}

/** The web's own sentences, less the way to a tab this card has not got. */
const noTabs = (text) => String(text ?? '').replace(/: see the Photos tab/g, '').replace(/of the pictures on the Images tab show it/g, "of the web version's pictures show it")
  .replace(/a picture on the Images tab shows it/g, 'a picture in the web version shows it');

/** The head of a building's Overview, as apps/inspect-view.js `render` draws it (that module needs a page). */
function overview(s, summary, opening) {
  const a = s.attributes ?? {}, chip = (text, grade) => ({ v: text, g: grade ?? null });
  const name = summary?.name ?? opening.title, address = summary?.address ?? opening.address;
  const built = builtPhrase(a.built?.value).replace(/^in /, ''), today = String(a.present_status?.value ?? '');
  const chips = summary
    ? [chip(summary.status.text, summary.status.grade), chip(`Built ${summary.built.phrase ?? summary.built.year}`, summary.built.grade),
      chip(summary.use, a.function?.confidence)]
    : [...(today ? [chip(/^still standing/i.test(today) ? 'Still standing' : today.split(/[—–-]/)[0].trim(), a.present_status.confidence)] : []),
      ...(built ? [chip(`Built ${built}`, a.built.confidence)] : []), chip(opening.kind[0], a.function?.confidence)];
  let lead = summary?.summary ?? opening.lead, composed = !summary && opening.composed;
  const words = String(lead ?? '').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  if (!summary && lead && (words > FRONT_PAGE.words || sentenceCount(lead) > FRONT_PAGE.sentences)) {
    lead = fallbackSummary(s, { kind: opening.kind[0] ?? '', today }).text;
    composed = true;
  }
  const more = lead ? overviewMore(s, { lead, head: `${name} ${address ?? ''}`, sourceTitle }) : [];
  return { title: name, address, chips: chips.filter((c) => c.v), summary: noTabs([lead, ...more].filter(Boolean).join(' ')),
    summaryFrom: summary ? 'authored' : composed || more.length ? 'composed' : 'record',
    lookFor: (summary?.lookFor ?? []).slice(0, 3).map((x) => chip(x.text, x.grade)), notable: (summary?.notable ?? []).slice(0, 3).map((x) => chip(x.text, x.grade)) };
}

/** One year's file. `read` may be replaced by a test. */
export function buildYear(year) {
  const hash = createHash('sha256'), inputs = new Set();
  const bytes = (rel) => {
    const buf = readFileSync(path.join(APP, rel));
    if (!inputs.has(rel)) { inputs.add(rel); hash.update(rel).update(buf); }
    return buf;
  };
  const read = (rel) => JSON.parse(bytes(rel));

  const scene = read(`data/scenes/${year}.json`);
  const index = read(`data/sidecars/${year}/index.json`);
  const goto = read(`data/goto/${year}.json`);
  const reader = read(`data/reader/structures_${year}.json`);
  const inspect = read(`data/inspect/${year}.json`);
  const pictures = read(`data/pictures/${year}.json`);
  const epoch = `data/terrain/epochs/${scene.terrain_epoch}`;
  const meta = read(`${epoch}/heightfield.json`);
  const registry = loadRegistry(index, scene, read);

  // The footprint's centre, as main.js structurePosition gives it to Go to.
  // The rings are navigation.js structureOutlines' (that module needs three.js, so not node).
  const rings = new Map([...registry].map(([id, { sidecar }]) => {
    const { local_e: e0 = 0, local_n: n0 = 0, rotation_deg: deg = 0 } = sidecar.placement ?? {};
    const cos = Math.cos(deg * Math.PI / 180), sin = Math.sin(deg * Math.PI / 180);
    return [id, occupiedPolygons(sidecar.footprint).map((ring) => ring.map(([u, v]) => [e0 + u * cos + v * sin, n0 - u * sin + v * cos]))];
  }));
  // Walked over or through, so not a solid: walker.js footprintsFrom leaves these out.
  const isOpen = (s) => s.placement?.vertical_anchor === 'water' || !!s.drawn_by || ['camp', 'lodge_camp'].includes(s.archetype);
  const positionOf = (id) => {
    const s = registry.get(id)?.sidecar, pts = rings.get(id)?.[0], p = s?.placement;
    if (!pts?.length || isOpen(s)) return Number.isFinite(p?.local_e) && Number.isFinite(p?.local_n) ? { e: p.local_e, n: p.local_n } : null;
    return { e: pts.reduce((a, p) => a + p[0], 0) / pts.length, n: pts.reduce((a, p) => a + p[1], 0) / pts.length };
  };
  const destinations = createDestinations({ scene, index, registry, people: null, businesses: { businesses: [] }, positionOf, places: goto });
  destinations.addPhotos(pictures);
  const targets = destinations.targets.filter((x) => ['structure', 'place', 'intersection', 'anchor'].includes(x.kind));

  const sources = [], sourceAt = new Map(), reasons = [], reasonAt = new Map();
  const sceneYear = /^\d{4}/.exec(String(scene.target_date))?.[0] ?? null;
  const source = (id, citations) => {
    const c = citations.get(id) ?? (typeof inspect.sources?.[id] === 'object' ? inspect.sources[id] : null);
    if (!c) return -1;
    if (!sourceAt.has(id)) {
      const date = inspect.sources?.[id]?.date ?? inspect.source_dates?.[id] ?? null;
      sourceAt.set(id, sources.length);
      sources.push({ id, title: sourceTitle(c.citation) || t('inspect-sources.source.untitled'), citation: c.citation ?? '',
        url: c.url || '', archived: c.archived_url || '', kind: sourceTag(c.tier, date, sceneYear) });
    }
    return sourceAt.get(id);
  };
  const reason = (text) => {
    if (!text) return -1;
    if (!reasonAt.has(text)) { reasonAt.set(text, reasons.length); reasons.push(text); }
    return reasonAt.get(text);
  };

  const unresolved = [];
  const places = targets.map((target) => {
    const place = { id: `${target.kind}:${target.id}`, kind: target.kind, group: target.group, name: target.label, sub: target.sub ?? '',
      search: target.search.replace(FILE_WORD, ' ').replace(/\s+/g, ' ').trim() };
    if (Number.isFinite(target.e) && Number.isFinite(target.n)) Object.assign(place, { e: round(target.e), n: round(target.n) });
    if (target.kind !== 'structure') {
      if (Number.isFinite(target.yaw_deg)) place.yaw = target.yaw_deg;
      if (target.title && target.title !== target.label) place.title = target.title;
      return { ...place, provenance: 'none' };
    }
    const record = registry.get(target.id);
    const s = readerCopy(record.sidecar, reader);
    const called = displayName(s, target.id);
    const opening = cardOpening(s, called);
    const summary = inspect.summaries?.[target.id] ?? null;
    const citations = new Map((s.citations ?? []).filter((c) => c.source_id).map((c) => [c.source_id, c]));
    const cite = (ids) => ids.map((id) => {
      const at = source(id, citations);
      if (at < 0) unresolved.push(`${year}/${target.id}: ${id}`);
      return at;
    }).filter((at) => at >= 0);
    const facts = buildingFacts(s, summary).map((f) => {
      const row = { l: f.label, g: GRADES.includes(f.grade) ? f.grade : 'ungraded', s: cite(f.sources) };
      if (f.value) row.v = f.value;
      if (f.note) row.n = reason(clean(f.note) ? f.note : t('inspect-sources.why.researchers'));
      if (f.absent) row.absent = true;
      return row;
    });
    const flags = [];
    if (s.placement?.placement_provisional) flags.push('Position is provisional. The coordinates are a stand-in, not a survey.');
    if (s.reconstruction?.status === 'inferred_anonymous') {
      flags.push('Reconstructed building. No record names this one or its lot. Its kind and size follow the buildings the records show in this part of town.');
    }
    if (called.vacant) flags.push('No household is recorded here, which is not evidence that it stood empty.');
    const shape = rings.get(target.id) ?? [];
    Object.assign(place, {
      ...overview(s, summary, opening), provenance: 'record', grade: target.presence, gradeWhy: noTabs(s.grade?.why), position: target.position,
      about: opening.kind.join(' · '), aka: opening.aka,
      facts, cites: cite((s.citations ?? []).map((c) => c.source_id)), flags,
      rings: shape.map((ring) => ring.flatMap(([e, n]) => [round(e), round(n)])),
    });
    // Ground you can stand on or walk through, so the native jump may land inside it.
    if (isOpen(s) || ['parade', 'open_ground'].includes(s.attributes?.kind?.value)) place.open = true;
    if (s.review_required === true) place.review = String(s.review_reason ?? '').trim();
    return place;
  });
  if (unresolved.length) throw new Error(`citations that do not resolve:\n  ${unresolved.join('\n  ')}`);

  const bounds = { eMin: meta.origin_e, eMax: meta.origin_e + (meta.cols - 1) * meta.cell_m,
    nMin: meta.origin_n, nMax: meta.origin_n + (meta.rows - 1) * meta.cell_m };
  const doc = {
    schema: SCHEMA, scene: year, title: scene.title, date: scene.target_date,
    spawn: { e: scene.spawn.local_e, n: scene.spawn.local_n, yaw: scene.spawn.yaw_deg },
    grades: Object.fromEntries(GRADES.map((g) => [g, { label: gradeTerm(g).label, meaning: gradeTerm(g).meaning }])),
    groups: DESTINATION_GROUPS.filter((g) => places.some((p) => p.group === g.id)).map((g) => ({ id: g.id, label: g.label })),
    // Said on the panel, so a native visitor knows what the web has and this does not.
    not_carried: ['people', 'businesses', 'photos', 'liberties', 'open questions', 'ride stops made by the running page'],
    map: { ground: groundRaster(meta, bytes(`${epoch}/${meta.bin}`)), streets: mapStreets(scene, index, bounds, read) },
    sources, reasons, places,
  };
  doc.inputs_sha256 = hash.digest('hex');
  return doc;
}

async function main() {
  const argv = process.argv.slice(2);
  const value = (name) => { const i = argv.indexOf(name); return i < 0 ? null : argv[i + 1]; };
  const out = value('--out'), year = value('--year');
  const years = argv.includes('--all') ? YEARS : year ? [year] : [];
  if (!out || !years.length || years.some((y) => !YEARS.includes(y))) {
    console.error(`usage: build_places.mjs (--all | --year ${YEARS.join('|')}) --out DIR [--inputs-ready]`);
    process.exit(2);
  }
  if (!argv.includes('--inputs-ready')) deriveInputs();
  else if (!existsSync(path.join(APP, 'data/reader'))) throw new Error('--inputs-ready, but data/reader is not there');
  mkdirSync(out, { recursive: true });
  for (const y of years) {
    const text = `${JSON.stringify(buildYear(y))}\n`;
    writeFileSync(path.join(out, `places_${y}.json`), text);
    const doc = JSON.parse(text);
    console.log(`${y}: ${doc.places.length} places, ${doc.sources.length} sources, ${doc.map.streets.lines.length} street lines, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KiB`);
  }
}
if (import.meta.main) await main();
