#!/usr/bin/env node
// write_year_packs.mjs — the per-year packs a visitor can keep on the device (T-2561).
//
//   node tools/write_year_packs.mjs <site/4d>      # a DEPLOY's last listing (see below)
//   node tools/write_year_packs.mjs --mirror <site/4d>   # publish.sh runs it last
//   node tools/write_year_packs.mjs --self-test    # check.sh: the rules, no site needed
//   node tools/write_year_packs.mjs --check <site/4d>   # every listed file is what it says
//
// For every year with a scene it writes:
//
//   packs/<year>.json      the pack: every file the year can ask for, with a
//                          content hash and size. renderers/web/js/year-pack.js
//                          downloads it into Cache Storage and, on a later
//                          publish, fetches only the entries whose hash moved.
//                          The fair lists share unchanged entries with 1904.
//   packs/index.json       one line per year (id, file count, bytes), so the
//                          welcome can quote the size without the whole list.
//   <year>/app.webmanifest the home-screen app for that year's door.
//   sw.js                  offline/sw.js, at the root so its scope is
//                          the whole app (KILL = true when offline/sw-off
//                          exists — the kill switch; see that file's header).
//
// WHAT A YEAR'S PACK HOLDS. Everything under walk/ (the app), the year's door,
// the changelog What's-New reads, build.json, and data/ — except data that is
// genuinely split by year: GLBs (a year takes the ones its own sidecars
// name, plus the terrain epochs' grounds, which every year may load) and the other
// years' sidecars. Year-named context documents and asset folders also stay with
// their year; a full city must not inflate every other destination's download.
// The rest of data/ is shared and goes
// in every pack, because every year's cards and layers read from it and a pack
// that missed one file would fail offline at the moment a visitor opens that card.
// Checked against a recorded 1835 boot: all 687 GLBs it loaded are in 1835's pack.
//
// A MODEL ON THE MEDIA HOST (T-4640, tools/hosted_assets.mjs). A model the site's
// data/hosted-assets.json lists is in its year's pack at its own address whether or not
// the file is in the tree: its hash, size and sheets come from that catalogue, the pack
// carries the catalogue (`hosted`), and year-pack.js downloads the bytes from the media
// host and stores them under the logical address, so a kept year still draws the model
// offline. AND THIS IS WHERE A DEPLOY LEAVES THE FILE OUT. Both deploys (deploy.yml here,
// kevinrhaas/chicago-dev) run the bare `write_year_packs.mjs SITE` as their last listing
// of the tree they upload, so the bare form removes each hosted model that is the hosted
// object, after the packs are written. publish.sh passes --mirror, which keeps the file:
// the local mirror is whole, and every harness loads the model from it as before.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandYearPack, FAIR_PACK_BASE, planUpdate } from '../renderers/web/js/year-pack.js';
import { sheetsNamedBy } from './share_glb_sheets.mjs';
import { createAssetAliasContract, validateAssetAliases, assetAliasIdInput } from '../renderers/web/js/published-assets.js';
import { readCatalogue as readHostedCatalogue, stripHosted } from './hosted_assets.mjs';

export const ASSET_ALIAS_CAPABILITY = 'c4d-published-assets/1';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT4D = path.resolve(HERE, '..');
export const SW_SOURCE = path.join(ROOT4D, 'offline/sw.js');
export const SW_OFF = path.join(ROOT4D, 'offline/sw-off');
export const HASH_HEX = 16;
// Read from the network first while online; the pack's copy answers offline.
export const NETWORK_FIRST = ['build.json', 'js/changelog.js', 'walk/js/changelog.js'];
const GLB_REF = /gltf\/[A-Za-z0-9_.\/-]+?\.(?:glb|ktx2|bin)/g;
const SIDE_YEAR = /^data\/sidecars\/(\d{4})(?:_[a-z0-9_-]+)?\//;

export const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, HASH_HEX);

/** Years with a scene: the doors a pack can open. */
export function packYears(site) {
  const dir = path.join(site, 'data/scenes');
  return existsSync(dir)
    ? readdirSync(dir).map((f) => (f.match(/^(\d{4})\.json$/) || [])[1]).filter(Boolean).sort() : [];
}

function listFiles(site, rel = '') {
  const out = [];
  for (const e of readdirSync(path.join(site, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...listFiles(site, r));
    else out.push(r);
  }
  return out;
}

/**
 * Which years load each GLB: a GLB named in data/sidecars/<year>/ belongs to that
 * year; one named by data/terrain/ belongs to every year. A name in the app's code
 * or in prose (liberties, comparisons) is not a load: scene-loader.js names the
 * Glessner file to recognise it, and counting that put 59 MB in every year's pack.
 * A GLB nothing names also goes to every year: a pack that holds a file too many
 * costs bytes, a pack that misses one breaks offline.
 *
 * T-3232: a shared texture sheet (data/gltf/sheets/) is named inside the GLBs that use
 * it, not by any record, so `sheetsOf(glb)` reads those names and a sheet belongs to
 * every year its GLBs belong to — to every year, if one of them does.
 */
export function glbOwners(files, read, sheetsOf = () => []) {
  const owners = new Map();
  const add = (glb, owner) => (owners.get(glb) || owners.set(glb, new Set()).get(glb)).add(owner);
  for (const rel of files) {
    if (!/\.(json|js)$/.test(rel)) continue;
    const year = rel.match(SIDE_YEAR)?.[1];
    const every = rel.startsWith('data/terrain/');
    if (!year && !every) continue;
    for (const m of read(rel).matchAll(GLB_REF)) add(`data/${m[0]}`, year || '*');
  }
  for (const rel of files) {
    if (!/^data\/gltf\/.+\.glb$/.test(rel)) continue;
    const of = owners.get(rel) ?? new Set(['*']);
    for (const sheet of sheetsOf(rel)) for (const o of of) add(sheet, o);
  }
  return owners;
}

export function yearFiles(files, year, owners) {
  return files.filter((rel) => {
    // T-2685: the home page's destination clips are the Observatory's, not a year's app.
    if (rel.startsWith('walk/portal/clips/')) return false;
    // T-3750: the Architecture site (its specimens, studies and data) is a site of its own
    // for expert readers, not part of any year's town; a kept year does not carry it.
    if (rel.startsWith('walk/architecture/')) return false;
    // T-3532: audio is opt-in and streamed. A town download must not silently
    // fetch every era and both music codecs. Explicit offline audio packs are
    // a separate future choice; keep the catalogue/UI available offline.
    if (/^walk\/audio\/.*\.(ogg|m4a|mp3)$/.test(rel)) return false;
    if (/^asset-aliases\.[a-f0-9]{64}\.json$/.test(rel)) return true;
    if (rel.startsWith('walk/') || rel === `${year}/index.html` || rel === `${year}/app.webmanifest`
      || NETWORK_FIRST.includes(rel)) return true;
    if (!rel.startsWith('data/')) return false;
    const side = rel.match(SIDE_YEAR)?.[1];
    if (side) return side === year;
    // T-4807: only the year that can request a grouped cast needs those bytes.
    const cast = rel.match(/^data\/humans\/instances\/(\d{4})\/boot-[a-f0-9]{16}\.bin$/)?.[1];
    if (cast) return cast === year;
    // A year's prebuilt layers (T-2677) are that year's alone, like its sidecars.
    const pre = rel.match(/^data\/prebuilt\/(\d{4})\//)?.[1];
    if (pre) return pre === year;
    const contextYear = rel.match(/^data\/context\/(\d{4})(?:_[a-z0-9_-]+)?(?:\/|\.json$|-kit\.json$)/)?.[1];
    if (contextYear) return contextYear === year;
    // The card pictures published with a scene are read in that scene's year only.
    const plates = rel.match(/^data\/pictures\/(\d{4})(?:_[a-z_]+)?-plates\//)?.[1];
    if (plates) return plates === year;
    if (/^data\/gltf\/.+\.(glb|ktx2|bin)$/.test(rel)) {
      const o = owners.get(rel);
      return !o || o.has('*') || o.has(year);
    }
    return true;
  });
}

// The update rule is the page's own, imported, so the self-test proves the shipped code.
export { planUpdate };

export function appManifest(year) {
  return {
    name: `4D Chicago · ${year}`,
    short_name: `Chicago ${year}`,
    description: `The walkable reconstruction of Chicago in ${year}, kept on this device.`,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#16150f',
    theme_color: '#16150f',
    icons: [
      { src: '../walk/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '../walk/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '../walk/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

export function swText(killed = existsSync(SW_OFF)) {
  const src = readFileSync(SW_SOURCE, 'utf8').replace('const ASSET_ALIAS_CONTRACT = null;',
    `const ASSET_ALIAS_CONTRACT = (${createAssetAliasContract.toString()})();`);
  if (!/^const KILL = false;$/m.test(src)) throw new Error('offline/sw.js has no `const KILL = false;` line');
  return killed ? src.replace(/^const KILL = false;$/m, 'const KILL = true;') : src;
}

/** Explicit CLI flags or the immutable HTML pointer name the one catalogue in use. */
export function publicationAliases(site, { assetAliases = null, canonicalRoot = null } = {}) {
  const html = path.join(site, 'walk/index.html');
  const pointer = existsSync(html) && readFileSync(html, 'utf8').match(/<meta\b[^>]*name=["']c4d-asset-aliases["'][^>]*>/i)?.[0];
  if (!assetAliases && !pointer) return null;
  const attr = (name) => pointer?.match(new RegExp(`${name}=["']([^"']+)["']`, 'i'))?.[1];
  const expected = attr('data-sha256');
  if (pointer && (!/^[a-f0-9]{64}$/.test(expected) || attr('content') !== `/4d/dev/asset-aliases.${expected}.json`))
    throw new Error('Invalid immutable publication alias pointer');
  const file = path.resolve(assetAliases || path.join(site, `asset-aliases.${expected}.json`));
  if (path.dirname(file) !== path.resolve(site)) throw new Error('Publication catalogue must be at its app root');
  const catalogue = validateAssetAliases(JSON.parse(readFileSync(file, 'utf8')), 'https://publication.invalid/4d/dev/');
  const id = createHash('sha256').update(assetAliasIdInput(catalogue.aliases)).digest('hex');
  if (id !== catalogue.id || path.basename(file) !== `asset-aliases.${id}.json` || (pointer && expected !== id))
    throw new Error('Publication catalogue ID/pointer mismatch');
  if (!canonicalRoot && (path.basename(site) !== 'dev' || path.basename(path.dirname(site)) !== '4d'))
    throw new Error('Canonical root must be explicit outside the published 4d/dev layout');
  canonicalRoot = path.resolve(canonicalRoot || path.join(site, '..'));
  const bytes = (rel) => {
    const alias = catalogue.aliases[rel];
    const buffer = readFileSync(path.join(alias ? canonicalRoot : site, rel));
    if (alias && (buffer.length !== alias.bytes || createHash('sha256').update(buffer).digest('hex') !== alias.sha256))
      throw new Error(`Publication source changed: ${rel}`);
    return buffer;
  };
  // Validate every canonical source, even when no year currently owns the file.
  for (const rel of Object.keys(catalogue.aliases)) bytes(rel);
  return { catalogue, filename: path.basename(file), canonicalRoot, bytes };
}

function packDelta(pack, base) {
  const { files } = pack;
  const header = { ...pack };
  delete header.files;
  delete header.assetAliases;
  const next = new Set(files.map(row => row[0]));
  const previous = new Map(base.files.map(row => [row[0], row]));
  // The base ID covers the order, so positions suffice for entries left out.
  const drop = base.files.flatMap(([rel], index) => next.has(rel) ? [] : [index]);
  const add = files.filter(([rel, hash, bytes]) => {
    const row = previous.get(rel);
    return !row || row[1] !== hash || row[2] !== bytes;
  });
  return { ...header, delta: { baseId: base.id, drop, add } };
}

export function writeYearPacks(site, options = {}) {
  const aliases = publicationAliases(site, options);
  writeFileSync(path.join(site, 'sw.js'), swText());
  // The kill switch, the page's side: year-pack.js reads build.json on every visit.
  if (existsSync(SW_OFF) && existsSync(path.join(site, 'build.json'))) {
    const stamp = JSON.parse(readFileSync(path.join(site, 'build.json'), 'utf8'));
    writeFileSync(path.join(site, 'build.json'), `${JSON.stringify({ ...stamp, sw_off: true }, null, 2)}\n`);
  }
  const years = packYears(site);
  for (const year of years) {
    if (!existsSync(path.join(site, year))) mkdirSync(path.join(site, year), { recursive: true });
    writeFileSync(path.join(site, year, 'app.webmanifest'), `${JSON.stringify(appManifest(year), null, 1)}\n`);
  }
  // T-4640: a hosted model is listed whether or not its file is in this tree.
  const hosted = hostedOf(site);
  const absent = (rel) => !!hosted?.assets[rel] && !existsSync(path.join(site, rel));
  const files = [...new Set([...listFiles(site).filter((rel) => !rel.startsWith('packs/')),
    ...Object.keys(aliases?.catalogue.aliases || {}), ...Object.keys(hosted?.assets || {})])].sort();
  const read = (rel) => aliases ? aliases.bytes(rel) : readFileSync(path.join(site, rel));
  const owners = glbOwners(files, (rel) => read(rel).toString('utf8'),
    (rel) => absent(rel) ? hosted.assets[rel].sheets ?? []
      : sheetsNamedBy(aliases?.catalogue.aliases[rel] ? aliases.canonicalRoot : site, rel));
  const sums = new Map();
  const sum = (rel) => sums.get(rel) || sums.set(rel, (() => {
    if (absent(rel)) return [hosted.assets[rel].sha256.slice(0, HASH_HEX), hosted.assets[rel].bytes];
    const bytes = read(rel);
    return [hashOf(bytes), bytes.length];
  })()).get(rel);
  mkdirSync(path.join(site, 'packs'), { recursive: true });
  const packs = years.map((year) => {
    const list = yearFiles(files, year, owners).map((rel) => [rel, ...sum(rel)]);
    const id = hashOf(list.map((f) => f.join(' ')).join('\n') + (aliases ? `\naliases ${aliases.catalogue.id}` : ''));
    const bytes = list.reduce((s, f) => s + f[2], 0);
    return { year, id, count: list.length, bytes, network_first: NETWORK_FIRST, files: list,
      ...hostedFor(hosted, list), ...(aliases ? { assetAliases: aliases.catalogue } : {}) };
  });
  const summary = {};
  const base = packs.find(pack => pack.year === FAIR_PACK_BASE);
  for (const pack of packs) {
    const { year, id, count, bytes } = pack;
    const published = ['1893', '1933'].includes(year) && base ? packDelta(pack, base) : pack;
    writeFileSync(path.join(site, 'packs', `${year}.json`), `${JSON.stringify(published)}\n`);
    summary[year] = { id, count, bytes };
  }
  writeFileSync(path.join(site, 'packs', 'index.json'), `${JSON.stringify(summary, null, 1)}\n`);
  return summary;
}

/** T-4640: the site's hosted-model catalogue as written (with each model's sheets), or null. */
function hostedOf(site) {
  const catalogue = readHostedCatalogue(site);
  return catalogue && Object.keys(catalogue.assets).length ? catalogue : null;
}

/** The part of the catalogue a pack's own files need: where year-pack.js downloads them from. */
function hostedFor(hosted, list) {
  if (!hosted) return {};
  const assets = Object.fromEntries(list.filter(([rel]) => hosted.assets[rel]).map(([rel]) => {
    const { media, sha256, bytes } = hosted.assets[rel];
    return [rel, { media, sha256, bytes }];
  }));
  return Object.keys(assets).length
    ? { hosted: { schema: 1, public_base: hosted.public_base, origins: hosted.origins, assets } } : {};
}

/** The shipped packs list what ships: every entry exists, at its hash and size. */
export function checkYearPacks(site, options = {}) {
  const aliases = publicationAliases(site, options);
  const hosted = hostedOf(site);
  const problems = [];
  const killed = existsSync(SW_OFF);
  if (readFileSync(path.join(site, 'sw.js'), 'utf8') !== swText(killed)) {
    problems.push(`sw.js is not offline/sw.js${killed ? ' with KILL = true' : ''} — publish.sh was not re-run`);
  }
  const summary = JSON.parse(readFileSync(path.join(site, 'packs/index.json'), 'utf8'));
  const years = packYears(site);
  const readPack = (year) => JSON.parse(readFileSync(path.join(site, 'packs', `${year}.json`), 'utf8'));
  const base = years.includes(FAIR_PACK_BASE) ? readPack(FAIR_PACK_BASE) : null;
  for (const year of years) {
    const pack = expandYearPack(year === FAIR_PACK_BASE ? base : readPack(year), base);
    if (JSON.stringify(pack.assetAliases || null) !== JSON.stringify(aliases?.catalogue || null))
      problems.push(`${year}: the pack does not carry the exact publication alias catalogue`);
    if (summary[year]?.id !== pack.id) problems.push(`packs/index.json does not carry ${year}'s pack id`);
    const identity = hashOf(pack.files.map(f => f.join(' ')).join('\n') + (aliases ? `\naliases ${aliases.catalogue.id}` : ''));
    if (identity !== pack.id) problems.push(`${year}: the expanded inventory does not match its pack id`);
    if (JSON.stringify(pack.hosted || null) !== JSON.stringify(hostedFor(hosted, pack.files).hosted || null))
      problems.push(`${year}: the pack does not carry the site's hosted-model catalogue for its own files`);
    for (const [rel, hash, size] of pack.files) {
      const abs = path.join(aliases?.catalogue.aliases[rel] ? aliases.canonicalRoot : site, rel);
      // T-4640: a deployed tree holds no file for a hosted model; the catalogue speaks for it.
      const host = hosted?.assets[rel];
      if (host && !existsSync(abs)) {
        if (host.bytes !== size || host.sha256.slice(0, HASH_HEX) !== hash) problems.push(`${year}: ${rel} is not the hosted model its pack entry describes`);
        continue;
      }
      if (!existsSync(abs)) { problems.push(`${year}: ${rel} is in the pack and not in its declared source`); continue; }
      const bytes = aliases ? aliases.bytes(rel) : readFileSync(abs);
      if (bytes.length !== size || hashOf(bytes) !== hash) problems.push(`${year}: ${rel} is not the file its pack entry describes`);
    }
    if (!pack.files.some(([rel]) => rel === `${year}/index.html`)) problems.push(`${year}: the pack does not hold its own door`);
  }
  return problems;
}

function selfTest() {
  const fail = [];
  const ok = (cond, what) => { if (!cond) fail.push(what); };
  const files = ['walk/index.html', 'walk/js/main.js', '1835/index.html', '1904/index.html', 'build.json',
    'js/changelog.js', 'tickets.json', 'index.html', 'data/scenes/1835.json', 'data/residents/a.json',
    'data/sidecars/1835/a.json', 'data/sidecars/1904/b.json', 'data/terrain/epochs/e1834.json',
    'data/gltf/a__1835.glb', 'data/gltf/b__1904.glb', 'data/gltf/terrain__e1834.glb', 'data/gltf/loose.glb',
    'data/context/1871.json', 'data/context/1871/kit.glb', 'data/context/1871/infrastructure.glb',
    'data/context/1871-kit.json', 'data/context/shared-kit.glb', 'data/context/1904.json',
    'data/liberties.json', 'prairie-1904/index.html', 'walk/js/scene-loader.js',
    'data/prebuilt/1835/frontage.json', 'data/prebuilt/1835/frontage.bin.gz',
    'walk/audio/catalog.json', 'walk/audio/credits.html', 'walk/audio/1835/music.ogg',
    'walk/audio/1835/music.m4a', 'walk/audio/1812/music.ogg', 'walk/audio/river.mp3'];
  const text = {
    'data/sidecars/1835/a.json': '{"asset":"gltf/a__1835.glb"}',
    'data/sidecars/1904/b.json': '{"asset":"gltf/b__1904.glb"}',
    'data/terrain/epochs/e1834.json': '{"glb":"gltf/terrain__e1834.glb"}',
    // A prose mention is not a load: liberties naming a 1904 file must not pull it into 1835.
    'data/liberties.json': '{"note":"see gltf/b__1904.glb"}',
    'walk/js/scene-loader.js': "asset === 'gltf/b__1904.glb'",
  };
  const owners = glbOwners(files, (rel) => text[rel] || '');
  const y1835 = new Set(yearFiles(files, '1835', owners));
  ok(y1835.has('data/gltf/a__1835.glb'), '1835 holds its own GLB');
  ok(!y1835.has('data/gltf/b__1904.glb'), '1835 does not hold a 1904 GLB that a liberty or the code merely names');
  ok(y1835.has('data/gltf/terrain__e1834.glb'), 'a terrain GLB is in every pack');
  ok(y1835.has('data/gltf/loose.glb'), 'a GLB nothing names stays in (missing one breaks offline)');
  ok(!y1835.has('data/sidecars/1904/b.json') && y1835.has('data/sidecars/1835/a.json'), 'sidecars split by year');
  const cast = 'data/humans/instances/1812/boot-0123456789abcdef.bin';
  ok(yearFiles([cast], '1812', owners).includes(cast) && !yearFiles([cast], '1835', owners).includes(cast),
    'the 1812 grouped cast stays in the 1812 pack');
  // T-3232: a shared sheet goes where the GLBs that name it go.
  const sheetFiles = [...files, 'data/gltf/sheets/0123456789abcdef.ktx2', 'data/gltf/sheets/fedcba9876543210.ktx2'];
  const named = { 'data/gltf/b__1904.glb': ['data/gltf/sheets/0123456789abcdef.ktx2'],
    'data/gltf/loose.glb': ['data/gltf/sheets/fedcba9876543210.ktx2'] };
  const sheetOwners = glbOwners(sheetFiles, (rel) => text[rel] || '', (rel) => named[rel] ?? []);
  const s1835 = new Set(yearFiles(sheetFiles, '1835', sheetOwners));
  ok(!s1835.has('data/gltf/sheets/0123456789abcdef.ktx2')
    && yearFiles(sheetFiles, '1904', sheetOwners).includes('data/gltf/sheets/0123456789abcdef.ktx2'),
    'a sheet only a 1904 GLB names is in the 1904 pack and not 1835\'s (T-3232)');
  ok(s1835.has('data/gltf/sheets/fedcba9876543210.ktx2'), 'a sheet a GLB of every year names is in every pack (T-3232)');
  ok(y1835.has('data/prebuilt/1835/frontage.bin.gz') && !yearFiles(files, '1904', owners).includes('data/prebuilt/1835/frontage.bin.gz'),
    'a year\'s prebuilt layers are in its own pack and no other (T-2677)');
  ok(y1835.has('1835/index.html') && !y1835.has('1904/index.html'), 'each pack holds its own door only');
  ok(y1835.has('walk/audio/catalog.json') && y1835.has('walk/audio/credits.html')
    && ![...y1835].some(p=>/^walk\/audio\/.*\.(ogg|m4a|mp3)$/.test(p)),
    'town packs keep audio credits but do not force optional audio downloads');
  ok(y1835.has('js/changelog.js') && y1835.has('build.json'), 'the network-first files are in the pack for offline');
  ok(!y1835.has('tickets.json') && !y1835.has('prairie-1904/index.html') && !y1835.has('index.html'),
    'files the walk never loads stay out');
  const district = ['data/sidecars/1893_downtown/index.json', 'data/gltf/district.glb',
    'data/context/1893_downtown.json'];
  const districtOwners = glbOwners(district, () => '{"asset":"gltf/district.glb"}');
  ok(yearFiles(district, '1893', districtOwners).length === district.length
    && yearFiles(district, '1933', districtOwners).length === 0,
  'the 1893 pack holds its downtown sidecars, context and referenced GLBs');
  const plate = ['data/pictures/1893_englewood-plates/a.jpg'];
  ok(yearFiles(plate, '1893', owners).length === 1 && yearFiles(plate, '1904', owners).length === 0,
    'a district\'s card pictures are in the 1893 pack and no other');
  const shared = ['walk/index.html', 'same', 6];
  const oldPack = { year: '1904', id: 'before', files: [['1904/index.html', 'old', 5], shared,
    ['walk/js/year-pack.js', 'old', 3]], assetAliases: { id: 'aliases' } };
  for (const year of ['1893', '1933']) {
    const nextPack = { year, id: 'after', count: 3, bytes: 17, network_first: [],
      files: [[`${year}/index.html`, 'new', 7], shared, ['walk/js/year-pack.js', 'new', 4]],
      assetAliases: oldPack.assetAliases };
    const compressed = packDelta(nextPack, oldPack);
    const expanded = expandYearPack(compressed, oldPack);
    ok(JSON.stringify(expanded) === JSON.stringify(nextPack)
      && planUpdate(expanded, nextPack).fetch.length === 0, `the ${year} delta reproduces the full offline manifest`);
    let rejected = false;
    try { expandYearPack(compressed, { ...oldPack, id: 'stale' }); } catch { rejected = true; }
    ok(rejected, `the ${year} delta refuses a different build of the 1904 pack`);
  }
  const context1871 = yearFiles(files, '1871', owners).filter(p => p.startsWith('data/context/'));
  ok(context1871.includes('data/context/1871.json') && context1871.includes('data/context/1871/kit.glb')
    && context1871.includes('data/context/1871/infrastructure.glb') && context1871.includes('data/context/1871-kit.json')
    && !context1871.includes('data/context/1904.json'), 'the 1871 city and portable meshes belong to 1871');
  ok(![...y1835].some(p => /^data\/context\/1871/.test(p))
    && yearFiles(files, '1904', owners).includes('data/context/1904.json')
    && y1835.has('data/context/shared-kit.glb'), 'other years exclude 1871 context but retain shared context assets');
  const old = { files: [['a', '1'], ['b', '2'], ['c', '3']] };
  const plan = planUpdate(old, { files: [['a', '1'], ['b', '9'], ['d', '4']] });
  ok(plan.fetch.map((f) => f[0]).join() === 'b,d', 'an update fetches only the changed and the new');
  ok(plan.drop.join() === 'c', 'an update drops what left the pack');
  ok(planUpdate(null, old).fetch.length === 3, 'a first install fetches everything');
  ok(planUpdate(old, old, new Set(['a', 'c'])).fetch.map((f) => f[0]).join() === 'b', 'an evicted file is fetched again');
  ok(/^const KILL = true;$/m.test(swText(true)) && /^const KILL = false;$/m.test(swText(false)), 'the kill switch flips one line');
  for (const f of fail) console.error(`write_year_packs self-test FAIL: ${f}`);
  if (fail.length) process.exit(1);
  console.log('write_year_packs self-test: ok (pack membership, the update diff, the kill switch)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--asset-alias-capability')) {
    console.log(JSON.stringify({ capability: ASSET_ALIAS_CAPABILITY, schema: 1, catalogue: 'c4d-published-assets',
      meta: 'c4d-asset-aliases', logicalPackSources: true, logicalGltfResources: true, ktx2Aliases: true, textureBufferAliases: true, prebuiltAliases: true,
      supported: ['data/gltf/**/*.glb', 'data/gltf/**/*.ktx2', 'data/prebuilt/YYYY/*.bin.gz'],
      supportedPaths: ['data/gltf/**/*.glb', 'data/gltf/**/*.ktx2', 'data/prebuilt/YYYY/*.bin.gz'],
      consumers: [...['published-assets.js', 'scene-loader.js', 'terrain.js', 'ktx2.js', 'frontage.js', 'streets.js', 'yards.js', 'year-pack.js']
        .map((name) => ({ source: `renderers/web/js/${name}`, published: `walk/js/${name}`, transform: 'copy' })),
        { source: 'offline/sw.js', published: 'sw.js', transform: 'native-swText' },
        { source: 'tools/write_year_packs.mjs', published: null, transform: 'source-only' }] }));
  } else if (args[0] === '--self-test') selfTest();
  else {
    const checking = args[0] === '--check';
    if (checking) args.shift();
    // T-4640: publish.sh's mirror keeps its hosted models; a deploy's bare listing leaves them out.
    const mirror = args[0] === '--mirror';
    if (mirror) args.shift();
    const site = path.resolve(args.shift() || path.join(ROOT4D, '../../site/4d'));
    const options = {};
    while (args.length) {
      const flag = args.shift();
      if (!['--asset-aliases', '--canonical-root'].includes(flag) || !args.length)
        throw new Error('Unknown or incomplete pack option');
      options[flag === '--asset-aliases' ? 'assetAliases' : 'canonicalRoot'] = path.resolve(args.shift());
    }
    if (checking) {
      const problems = checkYearPacks(site, options);
      for (const p of problems) console.error(`year packs: ${p}`);
      if (problems.length) process.exit(1);
      console.log('year packs: every listed file is the file it describes');
    } else {
      const summary = writeYearPacks(site, options);
      for (const [year, s] of Object.entries(summary))
        console.log(`   pack ${year}: ${s.count} files, ${(s.bytes / 1e6).toFixed(1)} MB`);
      if (!mirror) {
        const { removed, kept } = stripHosted(site);
        for (const f of removed) console.log(`   hosted on the media host, left out of this tree: ${f.rel} (${(f.bytes / 1048576).toFixed(3)} MiB)`);
        for (const why of kept) console.log(`   hosted models: ${why}`);
      }
    }
  }
}
