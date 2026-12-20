#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4326 (People H41): the regeneration report for every exported human level.
//
//   node tools/human_lod_cost_report.mjs            the table, every asset, every level
//   node tools/human_lod_cost_report.mjs --check    the ratchet check.sh runs
//   node tools/human_lod_cost_report.mjs --json F   the whole report as JSON (F = - for stdout)
//
// Reads every non-fixture GLB in assets/humans/web (the files the town loads), and for each
// level lists triangles, skinned vertices, primitives (draw calls a figure), materials,
// morph-target vertices, joints, embedded pictures (encoded bytes and RGBA8+mip bytes on
// the GPU) and file bytes. A coarser level that costs more than the next finer one on any
// of tools/human_lod_cost.mjs RATCHETED fails --check unless
// data/humans/lod-cost-exceptions.json carries it with its measured reason and the largest
// delta allowed; one that grows past that delta fails too, so a new LOD regression from a
// bake or an export cannot land silently. The fixture (c4d_fixture) is the contract's test
// rig, not a townsperson, and is left out by name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { levelCost, regressions, judge, RATCHETED } from './human_lod_cost.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(APP, 'assets/humans/web');
const EXCEPTIONS = path.join(APP, 'data/humans/lod-cost-exceptions.json');
const FIXTURE = /^c4d_fixture\./;
const NAME = /^([a-z0-9_]+)\.lod([0-9])\.glb$/;

export function buildReport(dir = WEB) {
  const assets = {}, refused = [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort();
  let fixtures = 0;
  for (const file of files) {
    if (FIXTURE.test(file)) { fixtures++; continue; }
    const m = NAME.exec(file);
    if (!m) { refused.push(`${file}: not <asset_id>.lod<N>.glb`); continue; }
    (assets[m[1]] ??= {})[Number(m[2])] = levelCost(fs.readFileSync(path.join(dir, file)));
  }
  for (const [asset, levels] of Object.entries(assets)) {
    const lods = Object.keys(levels).map(Number).sort();
    if (lods.join() !== '0,1,2,3') refused.push(`${asset}: levels ${lods.join(',')}, the contract exports 0,1,2,3`);
  }
  // The same picture in many files: the page decodes it once (shared-images.js), so the
  // unique bytes are what a town that loads every level would hold at most.
  const pictures = new Map();
  let pictureRefs = 0, totalEncoded = 0, totalGpu = 0;
  for (const levels of Object.values(assets)) for (const level of Object.values(levels)) {
    for (const p of level.pictures) {
      pictureRefs++; totalEncoded += p.bytes; totalGpu += p.gpu;
      if (!pictures.has(p.sha256)) pictures.set(p.sha256, p);
    }
  }
  const unique = [...pictures.values()];
  const found = regressions(assets);
  const files_counted = Object.values(assets).reduce((n, l) => n + Object.keys(l).length, 0);
  const byLod = [0, 1, 2, 3].map((lod) => {
    const rows = Object.values(assets).map((l) => l[lod]).filter(Boolean);
    const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
    return { lod, files: rows.length, triangles: sum('triangles'), skinned_vertices: sum('skinned_vertices'),
      primitives: sum('primitives'), materials: sum('materials'), morph_vertices: sum('morph_vertices'),
      texture_bytes: sum('texture_bytes'), texture_gpu_bytes: sum('texture_gpu_bytes'), file_bytes: sum('file_bytes') };
  });
  return {
    schema: 'human_lod_cost_report_v1',
    source: 'assets/humans/web',
    ratcheted: RATCHETED,
    files_counted, fixtures_left_out: fixtures, assets: Object.keys(assets).length,
    by_lod: byLod,
    pictures: { references: pictureRefs, unique: unique.length,
      encoded_bytes: totalEncoded, unique_encoded_bytes: unique.reduce((n, p) => n + p.bytes, 0),
      gpu_bytes: totalGpu, unique_gpu_bytes: unique.reduce((n, p) => n + p.gpu, 0) },
    regressions: found,
    refused,
    levels: Object.fromEntries(Object.entries(assets).map(([a, l]) => [a, Object.fromEntries(Object.entries(l)
      .map(([lod, c]) => [lod, { ...c, pictures: c.pictures.map((p) => p.sha256.slice(0, 12)) }]))])),
  };
}

const MiB = (n) => (n / 1048576).toFixed(2);
function table(report) {
  const lines = [];
  const cols = ['lod', 'tris', 'skinned_v', 'prims', 'mats', 'morph_v', 'pics', 'tex_KiB', 'gpu_MiB', 'file_KiB'];
  lines.push(['asset'.padEnd(46), ...cols.map((c) => c.padStart(9))].join(' '));
  for (const [asset, levels] of Object.entries(report.levels)) {
    for (const [lod, c] of Object.entries(levels)) {
      const flag = report.regressions.some((r) => r.asset === asset && String(r.lod) === lod) ? ' <' : '';
      lines.push([(lod === '0' ? asset : '').padEnd(46), lod, c.triangles, c.skinned_vertices, c.primitives, c.materials,
        c.morph_vertices, c.images, (c.texture_bytes / 1024).toFixed(0), MiB(c.texture_gpu_bytes), (c.file_bytes / 1024).toFixed(0)]
        .map((v, i) => (i ? String(v).padStart(9) : v)).join(' ') + flag);
    }
  }
  lines.push('');
  for (const r of report.by_lod) {
    lines.push(`LOD${r.lod}: ${r.files} files, ${r.triangles} triangles, ${r.skinned_vertices} skinned vertices, ${r.primitives} primitives, `
      + `${r.materials} materials, ${r.morph_vertices} morph vertices, pictures ${MiB(r.texture_bytes)} MiB encoded / ${MiB(r.texture_gpu_bytes)} MiB on the GPU`);
  }
  const p = report.pictures;
  lines.push(`pictures: ${p.references} references, ${p.unique} distinct; encoded ${MiB(p.encoded_bytes)} MiB (${MiB(p.unique_encoded_bytes)} distinct), `
    + `GPU ${MiB(p.gpu_bytes)} MiB (${MiB(p.unique_gpu_bytes)} distinct)`);
  lines.push(`${report.files_counted} non-fixture files across ${report.assets} assets (${report.fixtures_left_out} fixture files left out)`);
  for (const r of report.regressions) lines.push(`coarser costs more: ${r.asset} LOD${r.lod} ${r.metric} ${r.coarser} > LOD${r.finer_lod} ${r.finer} (+${r.delta})`);
  return lines.join('\n');
}

function main(argv) {
  const report = buildReport();
  const jsonAt = argv.indexOf('--json');
  if (jsonAt >= 0) {
    const out = JSON.stringify(report, null, 1) + '\n';
    if (argv[jsonAt + 1] === '-' || !argv[jsonAt + 1]) process.stdout.write(out); else fs.writeFileSync(argv[jsonAt + 1], out);
  }
  if (!argv.includes('--check')) {
    if (jsonAt < 0) console.log(table(report));
    return 0;
  }
  const exceptions = JSON.parse(fs.readFileSync(EXCEPTIONS, 'utf8'));
  const { failures, notes } = judge(report.regressions, exceptions.exceptions ?? []);
  failures.unshift(...report.refused);
  for (const n of notes) console.log(`NOTE ${n}`);
  if (failures.length) {
    for (const f of failures) console.log(`FAIL ${f}`);
    return 1;
  }
  console.log(`OK: ${report.files_counted} non-fixture human levels costed; every coarser level costs no more than the finer one `
    + `on ${RATCHETED.join(', ')}, except ${report.regressions.length} measured exception(s)`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
