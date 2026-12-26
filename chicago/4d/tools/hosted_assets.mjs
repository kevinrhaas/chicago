#!/usr/bin/env node
/**
 * Models the media host serves instead of the site — T-4640 (docs/SITE-BUDGET.md § 32).
 *
 *     node tools/hosted_assets.mjs --stamp [SITE]     write each listed model's media name, hash and size
 *     node tools/hosted_assets.mjs --publish SITE     publish.sh: write SITE/data/hosted-assets.json
 *     node tools/hosted_assets.mjs --check [SITE]     the gate: the stamp, the mirror and the catalogue agree
 *     node tools/hosted_assets.mjs --stage DIR        the upload workflow: build the published bytes alone
 *     node tools/hosted_assets.mjs --list [SITE]      "<file> <media>" for every listed model (the upload list)
 *     node tools/hosted_assets.mjs --verify           read each object back from the public address
 *     node tools/hosted_assets.mjs --self-test
 *
 * WHY. GitHub Pages refuses a site over 1 GB, which holds this tree to about 815 MiB, and
 * on 2026-12-25 it stood at 795 of a 798 MiB budget. One file was 34 MiB of that: the
 * Glessner house's full model. The media host (tools/audio-hosting.json, the bucket the
 * audio, the narration, the films and the furniture already load from) has no such
 * ceiling, so a model listed in tools/hosted-assets.json is fetched from there.
 *
 * WHAT IS HOSTED. The model's PUBLISHED bytes: the assets/web derivative as
 * share_glb_sheets.mjs rewrote it, naming its shared sheets beside its own address. The
 * sheets stay on the site, and the page parses the model against its site address, so
 * nothing else about it moves. The object is named by its content, media/<sha256>.glb,
 * and never changes under a page that cached it.
 *
 * THE MIRROR KEEPS THE FILE; A DEPLOY LEAVES IT OUT. `publish.sh` writes the whole tree,
 * hosted models included, so every local harness, the gate and a page on localhost (an
 * origin the host does not allow) load the model from the mirror exactly as before. The
 * two deploys (this repository's deploy.yml and kevinrhaas/chicago-dev) each list the
 * year packs again as their last step on the tree they upload; that listing, the bare
 * `write_year_packs.mjs SITE`, is where a hosted model that matches its stamp leaves the
 * tree (`stripHosted`). `publish.sh` passes `--mirror`, which keeps it. The budget
 * (validate.py, site_budget.py) counts what a deploy uploads, so it leaves the same
 * files out of its total.
 *
 * WHAT A VISITOR GETS IF THE HOST REFUSES. renderers/web/js/published-assets.js asks the
 * host, holds the bytes to the hash and size here, then asks the site's own address (a
 * kept year's offline copy answers there); scene-loader.js then draws the house's lighter
 * model (`falls_back_to`, which must ship on the site) and says so. A stale stamp is never
 * a broken page either: a model whose mirror bytes are not the stamped ones is left out
 * of the catalogue, so it stays on the site in every tier until it is stamped and
 * uploaded, and `--check` fails the gate with the command.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shareSheets, sheetsNamedBy } from './share_glb_sheets.mjs';
import { validateHostedAssets } from '../renderers/web/js/published-assets.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT4D = path.resolve(HERE, '..');
const DEFAULT_SITE = path.resolve(ROOT4D, '../../site/4d');
export const CONFIG = path.join(ROOT4D, 'tools/hosted-assets.json');
export const HOSTING = path.join(ROOT4D, 'tools/audio-hosting.json');
export const CATALOGUE = 'data/hosted-assets.json';
const REL = /^data\/gltf\/[A-Za-z0-9_.\/-]+\.glb$/;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** tools/hosted-assets.json, held to its shape. `assets` may be empty: nothing is hosted. */
export function readConfig(file = CONFIG) {
  const config = readJson(file);
  if (config.schema !== 1 || !config.assets || typeof config.assets !== 'object' || Array.isArray(config.assets)
    || !Array.isArray(config.origins) || !config.origins.length)
    throw new Error(`${path.basename(file)}: schema 1 with origins and assets expected`);
  for (const [rel, a] of Object.entries(config.assets)) {
    if (!REL.test(rel) || rel.includes('..') || rel.includes('//')) throw new Error(`${rel}: not a published model path`);
    if (typeof a.falls_back_to !== 'string' || !REL.test(a.falls_back_to) || a.falls_back_to === rel
      || config.assets[a.falls_back_to])
      throw new Error(`${rel}: falls_back_to must name another model that ships on the site`);
  }
  return config;
}

/** The one address setting: the media host every hosted file shares. */
export function publicBase(file = HOSTING) {
  const base = new URL(readJson(file).public_base);
  if (base.protocol !== 'https:' || !base.pathname.endsWith('/')) throw new Error('audio-hosting.json: public_base must be an https directory');
  return base.href;
}

const stampOf = (bytes) => { const hash = sha256(bytes); return { media: `media/${hash}.glb`, sha256: hash, bytes: bytes.length }; };
const stamped = (a) => a && /^[a-f0-9]{64}$/.test(a.sha256 ?? '') && a.media === `media/${a.sha256}.glb` && Number.isSafeInteger(a.bytes);

/**
 * What publish writes to SITE/data/hosted-assets.json, and what stands in its way.
 * A listed model enters the catalogue only when the mirror's bytes are the stamped ones
 * and its fallback ships; otherwise it stays a plain site file and `problems` says why.
 */
export function buildCatalogue(site, config = readConfig(), base = publicBase()) {
  const problems = [];
  const assets = {};
  for (const [rel, a] of Object.entries(config.assets)) {
    const file = path.join(site, rel);
    if (!existsSync(file)) { problems.push(`${rel}: listed in hosted-assets.json and not in the mirror`); continue; }
    if (!existsSync(path.join(site, a.falls_back_to))) {
      problems.push(`${rel}: its fallback ${a.falls_back_to} is not in the mirror`); continue;
    }
    const now = stampOf(readFileSync(file));
    if (!stamped(a) || a.sha256 !== now.sha256 || a.bytes !== now.bytes) {
      problems.push(`${rel}: the mirror's bytes (${now.sha256.slice(0, 12)}, ${now.bytes}) are not the stamped ones `
        + `(${String(a.sha256).slice(0, 12)}, ${a.bytes}) — run \`node tools/hosted_assets.mjs --stamp\`, commit it, `
        + 'and let chicago-4d-hosted-assets.yml upload the new object; until then this model ships on the site');
      continue;
    }
    assets[rel] = { ...now, sheets: sheetsNamedBy(site, rel) };
  }
  const catalogue = Object.keys(assets).length
    ? { schema: 1, public_base: base, origins: config.origins, assets } : { schema: 1, assets: {} };
  validateHostedAssets(catalogue);
  return { catalogue, problems };
}

export const catalogueText = (catalogue) => `${JSON.stringify(catalogue)}\n`;

/** The catalogue a site carries, or null: an older mirror, or a fixture, hosts nothing. */
export function readCatalogue(site) {
  const file = path.join(site, CATALOGUE);
  if (!existsSync(file)) return null;
  const catalogue = readJson(file);
  validateHostedAssets(catalogue);
  return catalogue;
}

/** Hosted files still in `site` whose bytes are the catalogue's: what a deploy leaves out. */
export function hostedFilesIn(site, catalogue = readCatalogue(site)) {
  const out = [];
  for (const [rel, a] of Object.entries(catalogue?.assets ?? {})) {
    const file = path.join(site, rel);
    if (!existsSync(file)) continue;
    const bytes = readFileSync(file);
    if (bytes.length === a.bytes && sha256(bytes) === a.sha256) out.push({ rel, bytes: a.bytes });
  }
  return out;
}

/**
 * A deploy's step (write_year_packs.mjs runs it): remove each hosted model from the tree
 * about to be uploaded. Only a file that IS the hosted object goes; anything else is
 * left and reported, never thrown, because a deploy is not gated on this.
 */
export function stripHosted(site) {
  let catalogue;
  try { catalogue = readCatalogue(site); } catch (error) { return { removed: [], kept: [`catalogue unread: ${error.message}`] }; }
  const removed = [];
  const kept = [];
  const match = new Set(hostedFilesIn(site, catalogue).map((f) => f.rel));
  for (const [rel, a] of Object.entries(catalogue?.assets ?? {})) {
    const file = path.join(site, rel);
    if (!existsSync(file)) continue;
    if (!match.has(rel)) { kept.push(`${rel}: not the hosted bytes, left on the site`); continue; }
    rmSync(file);
    removed.push({ rel, bytes: a.bytes });
  }
  return { removed, kept };
}

/** The upload workflow's tree: exactly publish.sh's model steps, nothing else of the site. */
export function stage(dir, root = ROOT4D) {
  execFileSync('python3', [path.join(root, 'tools/recover_glessner_v4.py'), '--materialize'], { stdio: 'inherit' });
  const out = path.join(dir, 'data/gltf');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const web = path.join(root, 'assets/web');
  for (const name of readdirSync(web)) if (name.endsWith('.glb')) cpSync(path.join(web, name), path.join(out, name));
  if (existsSync(path.join(web, 'versions'))) cpSync(path.join(web, 'versions'), path.join(out, 'versions'), { recursive: true });
  return shareSheets(dir);
}

/** Read each object back from the public address, as a page on each allowed origin would. */
export async function verify(config = readConfig(), base = publicBase(), fetcher = globalThis.fetch) {
  const problems = [];
  const rows = [];
  for (const [rel, a] of Object.entries(config.assets)) {
    if (!stamped(a)) { problems.push(`${rel}: not stamped`); continue; }
    for (const origin of config.origins) {
      const response = await fetcher(new URL(a.media, base), { headers: { Origin: origin }, redirect: 'error' });
      const bytes = Buffer.from(await response.arrayBuffer());
      const allow = response.headers.get('access-control-allow-origin');
      const type = response.headers.get('content-type');
      const cache = response.headers.get('cache-control');
      if (response.status !== 200) problems.push(`${rel}: HTTP ${response.status} for ${origin}`);
      else {
        if (bytes.length !== a.bytes || sha256(bytes) !== a.sha256) problems.push(`${rel}: the hosted bytes are not the stamped ones`);
        if (allow !== origin && allow !== '*') problems.push(`${rel}: no CORS for ${origin} (${allow})`);
        if (type !== 'model/gltf-binary') problems.push(`${rel}: content type ${type}`);
        if (!/immutable/.test(cache ?? '') || !/max-age=31536000/.test(cache ?? '')) problems.push(`${rel}: cache-control ${cache}`);
      }
      rows.push({ rel, origin, status: response.status, bytes: bytes.length, allow, type, cache });
    }
  }
  return { problems, rows };
}

/**
 * For a browser check on a mirror the host's bytes are not asked of: answer the media
 * host's addresses from `site` (or `from`, where the mirror was stripped), CORS open.
 */
export async function standInHostedAssets(context, { site, from = site } = {}) {
  const catalogue = readCatalogue(site);
  if (!catalogue?.public_base) return 0;
  const files = new Map(Object.entries(catalogue.assets).map(([rel, a]) => [catalogue.public_base + a.media, rel]));
  await context.route(`${catalogue.public_base}media/*.glb`, async (route) => {
    const rel = files.get(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    if (!rel || !existsSync(path.join(from, rel))) return route.fulfill({ status: 404, headers });
    return route.fulfill({ status: 200, body: readFileSync(path.join(from, rel)),
      headers: { ...headers, 'content-type': 'model/gltf-binary' } });
  });
  return files.size;
}

function selfTest() {
  const fail = [];
  const ok = (cond, what) => { if (!cond) fail.push(what); };
  const tmp = mkdtempSync(path.join(tmpdir(), 'c4d-hosted-assets-'));
  try {
    const site = path.join(tmp, 'site');
    mkdirSync(path.join(site, 'data/gltf'), { recursive: true });
    const full = Buffer.from('glTF full model bytes');
    writeFileSync(path.join(site, 'data/gltf/a.glb'), full);
    writeFileSync(path.join(site, 'data/gltf/a.light.glb'), 'glTF light');
    const base = 'https://media.example/';
    const config = { schema: 1, origins: ['https://chicago.polecat.live'],
      assets: { 'data/gltf/a.glb': { ...stampOf(full), falls_back_to: 'data/gltf/a.light.glb' } } };
    let built = buildCatalogue(site, config, base);
    ok(!built.problems.length && built.catalogue.assets['data/gltf/a.glb']?.sha256 === sha256(full)
      && built.catalogue.public_base === base, 'a stamped model whose mirror bytes match enters the catalogue');
    writeFileSync(path.join(site, CATALOGUE), catalogueText(built.catalogue));
    ok(hostedFilesIn(site).length === 1, 'the mirror keeps the hosted file, and the budget can find it');
    // A stale stamp keeps the model on the site and out of the catalogue.
    const stale = structuredClone(config);
    stale.assets['data/gltf/a.glb'] = { ...stampOf(Buffer.from('other')), falls_back_to: 'data/gltf/a.light.glb' };
    built = buildCatalogue(site, stale, base);
    ok(built.problems.length === 1 && !Object.keys(built.catalogue.assets).length && !built.catalogue.public_base,
      'a model whose bytes are not the stamped ones stays a site file');
    const noFallback = structuredClone(config);
    noFallback.assets['data/gltf/a.glb'].falls_back_to = 'data/gltf/missing.glb';
    ok(buildCatalogue(site, noFallback, base).problems.length === 1, 'a model with no fallback on the site is not hosted');
    // A deploy removes only the file that is the hosted object.
    const deployed = path.join(tmp, 'deployed');
    cpSync(site, deployed, { recursive: true });
    let stripped = stripHosted(deployed);
    ok(stripped.removed.length === 1 && !existsSync(path.join(deployed, 'data/gltf/a.glb'))
      && existsSync(path.join(deployed, 'data/gltf/a.light.glb')), 'a deploy leaves the hosted model out and keeps its fallback');
    ok(stripHosted(deployed).removed.length === 0, 'stripping twice is a no-op');
    const drifted = path.join(tmp, 'drifted');
    cpSync(site, drifted, { recursive: true });
    writeFileSync(path.join(drifted, 'data/gltf/a.glb'), 'glTF rebuilt after the catalogue');
    stripped = stripHosted(drifted);
    ok(!stripped.removed.length && stripped.kept.length === 1 && existsSync(path.join(drifted, 'data/gltf/a.glb')),
      'a file that is not the hosted bytes is never removed');
    const bare = path.join(tmp, 'bare');
    mkdirSync(bare, { recursive: true });
    ok(stripHosted(bare).removed.length === 0 && hostedFilesIn(bare).length === 0, 'a tree with no catalogue hosts nothing');
    let refused = false;
    try { readConfig(path.join(tmp, 'bad.json')); } catch { refused = true; }
    ok(refused, 'a missing config is an error, not an empty list');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  for (const f of fail) console.error(`hosted_assets self-test FAIL: ${f}`);
  if (fail.length) process.exit(1);
  console.log('hosted_assets self-test: ok (the catalogue, a stale stamp, the fallback, a deploy\'s strip)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const mode = args.shift();
  const site = path.resolve(args[0] || DEFAULT_SITE);
  if (mode === '--self-test') selfTest();
  else if (mode === '--stamp') {
    const config = readConfig();
    let moved = 0;
    for (const [rel, a] of Object.entries(config.assets)) {
      const file = path.join(site, rel);
      if (!existsSync(file)) throw new Error(`${rel} is not in ${site}: run tools/publish.sh first`);
      const now = stampOf(readFileSync(file));
      if (a.sha256 !== now.sha256 || a.bytes !== now.bytes || a.media !== now.media) moved += 1;
      config.assets[rel] = { ...now, falls_back_to: a.falls_back_to, ...(a.why ? { why: a.why } : {}) };
    }
    writeFileSync(CONFIG, `${JSON.stringify(config, null, 1)}\n`);
    console.log(`stamped ${moved} of ${Object.keys(config.assets).length} hosted model(s)`);
  } else if (mode === '--publish') {
    const { catalogue, problems } = buildCatalogue(site);
    mkdirSync(path.join(site, 'data'), { recursive: true });
    writeFileSync(path.join(site, CATALOGUE), catalogueText(catalogue));
    for (const p of problems) console.error(`   hosted models: WARNING ${p}`);
    const held = hostedFilesIn(site, catalogue).reduce((s, f) => s + f.bytes, 0);
    console.log(`   hosted models: ${Object.keys(catalogue.assets).length} on the media host `
      + `(${(held / 1048576).toFixed(3)} MiB a deploy leaves out)`);
  } else if (mode === '--check') {
    const { catalogue, problems } = buildCatalogue(site);
    const file = path.join(site, CATALOGUE);
    if (!existsSync(file)) problems.push(`${CATALOGUE} is not published — publish.sh was not re-run`);
    else if (readFileSync(file, 'utf8') !== catalogueText(catalogue)) problems.push(`${CATALOGUE} is not what the stamp and the mirror give — publish.sh was not re-run`);
    for (const p of problems) console.error(`hosted models: ${p}`);
    if (problems.length) process.exit(1);
    console.log(`hosted models: ${Object.keys(catalogue.assets).length} stamped, in the mirror at their hash, each with its fallback on the site`);
  } else if (mode === '--stage') {
    if (!args[0]) throw new Error('usage: hosted_assets.mjs --stage DIR');
    const r = stage(site);
    console.log(`staged ${site}: ${r.sheets} sheets shared by ${r.glbs} GLB(s)`);
  } else if (mode === '--list') {
    const config = readConfig();
    for (const [rel, a] of Object.entries(config.assets)) {
      const file = path.join(site, rel);
      const now = existsSync(file) ? stampOf(readFileSync(file)) : null;
      if (!now || now.sha256 !== a.sha256) throw new Error(`${rel}: the bytes in ${site} are not the stamped ones`);
      console.log(`${file} ${a.media}`);
    }
  } else if (mode === '--verify') {
    const { problems, rows } = await verify();
    for (const r of rows) console.log(`${r.rel} for ${r.origin}: ${r.status}, ${r.bytes} bytes, ${r.type}, CORS ${r.allow}, ${r.cache}`);
    for (const p of problems) console.error(`hosted models: ${p}`);
    if (problems.length) process.exit(1);
    console.log(`hosted models: ${rows.length} reads from ${publicBase()} match their stamps`);
  } else {
    console.error('usage: hosted_assets.mjs --stamp|--publish|--check|--stage|--list|--verify [SITE] | --self-test');
    process.exit(2);
  }
}
