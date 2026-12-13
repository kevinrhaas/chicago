#!/usr/bin/env node
/**
 * T-4165 (A1) — a downloaded year is kept after a reload, and after a deploy.
 *
 *   node tools/stamp_stable_mtimes.mjs <site-dir>          stamp every file, print a count
 *   node tools/stamp_stable_mtimes.mjs --verify <site-dir>  refuse any file not stamped
 *   node tools/stamp_stable_mtimes.mjs --self-test
 *
 * WHY. GitHub Pages answers every file with `Cache-Control: max-age=600` and an ETag made
 * of the file's modification time and size (`"6b1d6937-f3dc1"` is mtime 0x6b1d6937, size
 * 0xf3dc1). A deploy writes every file afresh, so every file's mtime, and so every ETag,
 * changes at every deploy, the unchanged ones too. A browser that kept a year asks "is my
 * copy still good?" (If-None-Match) and, the tag having moved, is sent the whole file again:
 * after any deploy a return visit re-downloads the year (1871 86 MB, 1904 151 MB on
 * 2026-12-05). The dev preview deploys after every merge, so there it was nearly every visit.
 * Measured 2026-12-12 against production: a reload inside one deploy fetched 4.8 MB of 1835's
 * 42 MB; leaf_atlas.ktx2, unchanged for weeks, carried a different ETag on dev and production.
 *
 * WHAT. Just before the upload, each file's mtime is set from its own bytes: a fixed epoch
 * (2020-01-01 UTC) plus the first 27 bits of its SHA-256, in seconds. An unchanged file then
 * keeps its ETag from deploy to deploy and is answered 304 (a few hundred bytes); a changed
 * file gets a new one. Pages honours If-None-Match ahead of If-Modified-Since (checked
 * 2026-12-12: a matching tag with an old date is 304, a stale tag with a future date is 200),
 * so the out-of-order dates this gives never decide anything. The Last-Modified header is a
 * fingerprint now, not a date. Two different files of the same size share a tag only when
 * their hashes agree in 27 bits: about one changed file in 134 million.
 *
 * Run by both deploys on the assembled `site/` (deploy.yml for production; the dev preview's
 * own workflow in kevinrhaas/chicago-dev), after every step that writes a file, because a
 * copy (`fs.cp`, the preview's assembler) drops the times. Nothing else reads mtimes.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

export const EPOCH_S = Date.UTC(2020, 0, 1) / 1000;
export const SPAN_BITS = 27;

/** The mtime (seconds) a file with these bytes is stamped with. */
export function stableSeconds(bytes) {
  const digest = crypto.createHash('sha256').update(bytes).digest();
  return EPOCH_S + (digest.readUInt32BE(0) >>> (32 - SPAN_BITS));
}

/** Every regular file under `dir` (links followed as the Pages upload's tar follows them). */
function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const st = fs.statSync(full);
    if (st.isDirectory()) yield* files(full);
    else if (st.isFile()) yield full;
  }
}

/** Stamp (or, with check, only compare) every file. → { files, changed, wrong: [rel] } */
export function stamp(dir, { check = false } = {}) {
  let count = 0, changed = 0;
  const wrong = [];
  for (const file of files(dir)) {
    count += 1;
    const want = stableSeconds(fs.readFileSync(file));
    const have = Math.floor(fs.statSync(file).mtimeMs / 1000);
    if (have === want) continue;
    if (check) { wrong.push(path.relative(dir, file)); continue; }
    fs.utimesSync(file, want, want);
    changed += 1;
  }
  return { files: count, changed, wrong };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stable-mtimes-'));
  const ok = (cond, what) => { if (!cond) { console.error(`self-test FAIL: ${what}`); process.exit(1); } console.log(`   self-test | ok  ${what}`); };
  try {
    fs.mkdirSync(path.join(dir, 'a/b'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a/b/same.bin'), 'the same bytes');
    fs.writeFileSync(path.join(dir, 'a/other.json'), '{"x":1}');
    const first = stamp(dir);
    ok(first.files === 2 && first.changed === 2, 'a fresh tree is stamped, every file');
    const t1 = fs.statSync(path.join(dir, 'a/b/same.bin')).mtimeMs;
    ok(stamp(dir, { check: true }).wrong.length === 0, '--verify passes a stamped tree');
    // A second deploy: every file written again (new mtime), one file's bytes changed.
    fs.writeFileSync(path.join(dir, 'a/b/same.bin'), 'the same bytes');
    fs.writeFileSync(path.join(dir, 'a/other.json'), '{"x":2}');
    ok(stamp(dir, { check: true }).wrong.length === 2, '--verify refuses rewritten files (a fresh copy is not stamped)');
    stamp(dir);
    ok(fs.statSync(path.join(dir, 'a/b/same.bin')).mtimeMs === t1, 'an unchanged file keeps its mtime (so its ETag) across deploys');
    ok(Math.floor(fs.statSync(path.join(dir, 'a/other.json')).mtimeMs / 1000) === stableSeconds(Buffer.from('{"x":2}')),
      'a changed file takes the mtime of its new bytes');
    ok(stableSeconds(Buffer.from('{"x":1}')) !== stableSeconds(Buffer.from('{"x":2}')), 'two contents give two mtimes');
    const s = stableSeconds(Buffer.alloc(0));
    ok(s >= EPOCH_S && s < EPOCH_S + 2 ** SPAN_BITS && s * 1000 < Date.now(), 'mtimes fall between 2020-01-01 and now');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('stamp_stable_mtimes self-test PASS');
}

const argv = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  if (argv.includes('--self-test')) selfTest();
  else {
    const check = argv.includes('--verify');
    const dir = argv.find(a => !a.startsWith('--'));
    if (!dir || !fs.existsSync(dir)) { console.error('usage: stamp_stable_mtimes.mjs [--verify] <site-dir>'); process.exit(2); }
    const t0 = Date.now();
    const r = stamp(dir, { check });
    if (check && r.wrong.length) {
      console.error(`stable mtimes: ${r.wrong.length} of ${r.files} files not stamped, e.g. ${r.wrong.slice(0, 5).join(', ')}`);
      process.exit(1);
    }
    console.log(`stable mtimes: ${r.files} files${check ? ' all stamped' : `, ${r.changed} stamped`} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}
