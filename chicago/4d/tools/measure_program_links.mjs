#!/usr/bin/env node
/**
 * measure_program_links.mjs — what each of a year's shader programs costs the GPU to link (T-4107).
 *
 * The low-end PC (i5-10400 / UHD 630, Edge, 2026-12-11): the last minute of 1871's load is
 * the GPU process linking ~155 programs, ten cores busy, ~770 core-seconds in all. Starting
 * the links earlier or all together changed nothing (the work is the same), so the only way
 * down is less work: fewer programs, or cheaper ones. This finds which.
 *
 *  1. CAPTURE. Boots the page (--url, the year's walk URL) with linkProgram wrapped: every
 *     program's vertex and fragment source as the page links it, on THIS machine's GPU (the
 *     sources depend on its limits and on the tier the device profile picks).
 *  2. TIME. A second browser, with the GPU program caches off, compiles and links each
 *     captured program alone, one after another, and waits for each (LINK_STATUS): its cost
 *     with nothing else in the way. Programs are grouped by SHADER_NAME (`material.name`).
 *  3. ABLATE (the --ablate costliest programs): each again with one feature's #define taken
 *     out (shadows, the environment map, fog, the season patch, the photo-surface patch), so
 *     the table says which feature the cost is in.
 *
 * Usage (Windows example):
 *   set PW_EXECUTABLE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe
 *   node tools/measure_program_links.mjs --url "https://dev.chicago.polecat.live/4d/dev/walk/?year=1871" --out t4107-links
 * Options: --ablate N (default 6), --repeat N (time each program N times, default 1; a second
 *   link of the same source hits the driver's own cache in ~10 ms even with the caches off,
 *   so only the first run of each is a cold link),
 *   --timeout-s N (boot timeout, default 900), --headed (show the windows).
 * Writes <out>/sources.json, <out>/links.json and prints the tables.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const arg = (name, dflt = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : dflt;
};
const URL_ = arg('url');
const OUT = arg('out', 'program-links');
const ABLATE = Number(arg('ablate', 6));
const REPEAT = Math.max(1, Number(arg('repeat', 1)));
const TIMEOUT_S = Number(arg('timeout-s', 900));
const HEADED = process.argv.includes('--headed');
if (!URL_) { console.error('usage: measure_program_links.mjs --url <walk url with ?year=> [--out dir]'); process.exit(2); }

let chromium;
for (const name of ['playwright', 'playwright-core']) {
  try { ({ chromium } = await import(name)); break; } catch { /* next */ }
}
if (!chromium) {
  const root = execSync('npm root -g').toString().trim();
  ({ chromium } = await import(pathToFileURL(path.join(root, 'playwright', 'index.js')).href));
}
fs.mkdirSync(OUT, { recursive: true });

// No program cache of any kind: every link is a cold one, as on a first visit.
const ARGS = ['--disable-gpu-program-cache', '--disable-gpu-shader-disk-cache', '--ignore-gpu-blocklist'];
const launch = async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'links-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: !HEADED, args: ARGS, executablePath: process.env.PW_EXECUTABLE || undefined,
    viewport: { width: 1600, height: 900 },
  });
  return { ctx, dir };
};
const close = async ({ ctx, dir }) => { await ctx.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may hold it */ } };

// ---- 1. capture ---------------------------------------------------------------------------
const sourcesFile = path.join(OUT, 'sources.json');
let captured;
if (fs.existsSync(sourcesFile) && process.argv.includes('--reuse')) {
  captured = JSON.parse(fs.readFileSync(sourcesFile, 'utf8'));
} else {
  const b = await launch();
  const page = b.ctx.pages()[0] ?? await b.ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(() => {
    window.__links = [];
    for (const C of [self.WebGLRenderingContext, self.WebGL2RenderingContext]) {
      if (!C) continue;
      const link = C.prototype.linkProgram;
      C.prototype.linkProgram = function (p) {
        try {
          const shaders = this.getAttachedShaders(p) || [];
          let vs = '', fs = '';
          for (const s of shaders) {
            if (this.getShaderParameter(s, this.SHADER_TYPE) === this.VERTEX_SHADER) vs = this.getShaderSource(s) || '';
            else fs = this.getShaderSource(s) || '';
          }
          window.__links.push({ t: Math.round(performance.now()), vs, fs, gl2: this instanceof self.WebGL2RenderingContext });
        } catch { /* captured what it could */ }
        return link.call(this, p);
      };
    }
  });
  const t0 = Date.now();
  await page.goto(URL_, { timeout: 120000 });
  let ready = false;
  while (Date.now() - t0 < TIMEOUT_S * 1000) {
    await page.waitForTimeout(2000);
    ready = await page.evaluate(() => !!window.__chicago4d?.ready).catch(() => false);
    if (ready) break;
  }
  await page.waitForTimeout(5000);
  const links = await page.evaluate(() => window.__links);
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER);
  });
  await close(b);
  const seen = new Map();
  for (const l of links) {
    const key = `${l.vs}\u0000${l.fs}`;
    if (seen.has(key)) { seen.get(key).links++; continue; }
    const name = (l.fs.match(/#define SHADER_NAME (.*)/) || l.vs.match(/#define SHADER_NAME (.*)/) || [])[1] ?? '';
    seen.set(key, { name: name.trim() || '(unnamed)', t: l.t, vs: l.vs, fs: l.fs, gl2: l.gl2, links: 1 });
  }
  captured = { url: URL_, ready, readyS: (Date.now() - t0) / 1000, errors, renderer, linked: links.length, programs: [...seen.values()] };
  fs.writeFileSync(sourcesFile, JSON.stringify(captured));
  console.log(`captured ${links.length} links, ${captured.programs.length} distinct programs; ready ${ready} in ${captured.readyS.toFixed(0)} s on ${renderer}; page errors ${errors.length}`);
}

// ---- 2 + 3. time each program alone, then the costliest with features taken out -----------
const FEATURES = {
  shadows: (s) => s.replace(/^#define USE_SHADOWMAP\b.*$/m, '').replace(/^#define SHADOWMAP_TYPE_\w+.*$/m, ''),
  envmap: (s) => s.replace(/^#define USE_ENVMAP\b.*$/m, '').replace(/^#define ENVMAP_\w+.*$/gm, ''),
  fog: (s) => s.replace(/^#define USE_FOG\b.*$/m, '').replace(/^#define FOG_EXP2\b.*$/m, ''),
};
const b = await launch();
const page = b.ctx.pages()[0] ?? await b.ctx.newPage();
await page.goto('about:blank');
const timeAll = async (jobs) => page.evaluate(async ({ jobs, repeat }) => {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false });
  // a batched mesh's program needs the multi-draw extension switched on, as three does
  gl.getExtension('WEBGL_multi_draw');
  const one = (vs, fs) => {
    const t0 = performance.now();
    const v = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(v, vs); gl.compileShader(v);
    const f = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(f, fs); gl.compileShader(f);
    const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS);
    const ms = performance.now() - t0;
    const log = ok ? '' : (gl.getProgramInfoLog(p) || gl.getShaderInfoLog(f) || gl.getShaderInfoLog(v) || '').slice(0, 160);
    gl.deleteProgram(p); gl.deleteShader(v); gl.deleteShader(f);
    return { ms, ok, log };
  };
  const out = [];
  for (const j of jobs) {
    const runs = [];
    for (let r = 0; r < repeat; r++) runs.push(one(j.vs, j.fs));
    out.push({ id: j.id, ms: runs.map((x) => x.ms), ok: runs.every((x) => x.ok), log: runs.find((x) => !x.ok)?.log ?? '' });
    await new Promise((res) => setTimeout(res, 0));
  }
  return out;
}, { jobs, repeat: REPEAT });

const progs = captured.programs.filter((p) => p.gl2 !== false);
const base = await timeAll(progs.map((p, id) => ({ id, vs: p.vs, fs: p.fs })));
const rows = base.map((r) => ({ ...r, name: progs[r.id].name, fsKB: Math.round(progs[r.id].fs.length / 1024),
  min: r.ms[0], season: /uChiSeasonKind/.test(progs[r.id].fs), photo: /PHOTO_|uPhoto/.test(progs[r.id].fs) }));
const total = rows.reduce((s, r) => s + r.min, 0);
console.log(`\nALONE: ${rows.length} programs, ${(total / 1000).toFixed(1)} s of linking one after another (${rows.filter((r) => !r.ok).length} failed)`);
const byName = new Map();
for (const r of rows) { const g = byName.get(r.name) ?? { n: 0, ms: 0, max: 0 }; g.n++; g.ms += r.min; g.max = Math.max(g.max, r.min); byName.set(r.name, g); }
console.log('name | programs | total s | worst ms');
for (const [name, g] of [...byName].sort((a, b) => b[1].ms - a[1].ms).slice(0, 40)) console.log(`${name} | ${g.n} | ${(g.ms / 1000).toFixed(2)} | ${g.max.toFixed(0)}`);

const ablations = [];
const top = [...rows].filter((r) => r.ok).sort((a, b) => b.min - a.min).slice(0, ABLATE);
for (const r of top) {
  const p = progs[r.id];
  const jobs = [];
  for (const [feature, cut] of Object.entries(FEATURES)) {
    const vs = cut(p.vs), fs = cut(p.fs);
    if (vs !== p.vs || fs !== p.fs) jobs.push({ id: feature, vs, fs });
  }
  const timed = await timeAll(jobs);
  ablations.push({ name: r.name, ms: r.min, without: Object.fromEntries(timed.map((t) => [t.id, t.ok ? Math.round(t.ms[0]) : `failed: ${t.log}`])) });
}
console.log('\nCOSTLIEST, with one feature taken out (ms):');
for (const a of ablations) console.log(`${a.name} ${a.ms.toFixed(0)} ms ->`, JSON.stringify(a.without));
await close(b);

fs.writeFileSync(path.join(OUT, 'links.json'), JSON.stringify({
  url: captured.url, renderer: captured.renderer, readyS: captured.readyS, linked: captured.linked,
  programs: rows.map(({ id, name, fsKB, min, ms, ok, season, photo, log }) => ({ id, name, fsKB, ms: min, runs: ms, ok, season, photo, log })),
  byName: Object.fromEntries(byName), totalMs: total, ablations,
}, null, 1));
console.log(`\nwrote ${path.join(OUT, 'links.json')}`);
