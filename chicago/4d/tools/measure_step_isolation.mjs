#!/usr/bin/env node
/**
 * measure_step_isolation.mjs — what every gate step WRITES, measured rather than assumed.
 *
 *   node tools/measure_step_isolation.mjs --build     run the gate instrumented, write the file
 *   node tools/measure_step_isolation.mjs --tool tools/x.py   measure one gated tool into it
 *   node tools/measure_step_isolation.mjs --reclassify  re-ask git which writes are ignored
 *   node tools/measure_step_isolation.mjs --self-test prove the reader's own assertions fire
 *
 * WHY THIS EXISTS (T-1339, out of T-1336). check.sh runs its steps in a job pool over ONE
 * working tree. A step that mutates that tree — even for the fraction of a second a
 * self-test needs to prove a check fires on a drift — is read by whatever runs beside it,
 * and the gate reports red on a tree that is green. Four PRs went red that way in one
 * afternoon before the cause was found, and each looked like a defect.
 *
 * T-1336 fixed the six offenders it found and put a retry behind them: a step that fails
 * in the pool is re-run once the pool has drained, and named if it then passes. That makes
 * the VERDICT correct. It does not stop the seventh being written — and two of the six
 * carried comments claiming they already worked on a copy, so a convention is not enough.
 *
 * SO THE ANSWER IS A MEASUREMENT, exactly as T-1302 answered "which tools write?" with
 * tools/writer_inventory.json rather than a pattern over the source. Behaviour is the only
 * thing that can answer this, behaviour is too slow for a per-commit gate, so the slow part
 * is run here and the gate reads the file (tools/audit_step_isolation.mjs).
 *
 * HOW. One instrumented gate run, not a second sweep. PYTHONPATH reaches every python
 * subprocess through `sitecustomize`, NODE_OPTIONS=--require reaches every node one, and
 * each records the files it opened for writing that resolve INSIDE the repo. A tool writing
 * its own tempdir is doing the right thing and is not recorded — that distinction is the
 * whole measurement, and getting it wrong once already produced a false finding
 * (resolve_id_collisions.mjs copies two tools OUT to a fixture; an early probe read the
 * SOURCE argument of copyFileSync and reported it as a writer).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: APP, encoding: 'utf8' }).trim();
const OUT = path.join(APP, 'tools', 'step_isolation.json');
const PROBE = path.join(APP, 'tools', 'isolation_probe');

const DOC = 'MEASURED by tools/measure_step_isolation.mjs --build (T-1339). One row per tool the '
      + 'gate ran, listing every file it opened for writing INSIDE the repo. A row with an empty '
      + '`wrote` was measured and wrote nothing here; a tool absent from this file was never '
      + 'measured, which is what the coverage half of tools/audit_step_isolation.mjs refuses. '
      + 'Writes to a tempdir are not recorded and are not findings — that is the distinction the '
      + 'measurement turns on. Each in-repo write is then CLASSIFIED by `git check-ignore` at '
      + 'measure time (T-2075): an ignored path is a build product and is listed under '
      + '`wrote_ignored`; any other path is a tree mutation and is listed under `wrote`, which the '
      + 'audit refuses. A tracked path is never ignored, so no write to one is excused. An ignored '
      + 'build product is still SHARED STATE a concurrent step can read mid-write, and its '
      + 'regeneration is idempotent rather than atomic: classifying it says which question the '
      + 'gate may ask, not that it is safe. Regenerate when a tool changes; this is too slow for a per-commit '
      + 'gate and does not belong in one, the same call T-1302 made for writer_inventory.json. '
      + 'WHAT THIS DOES NOT PROVE: it is one tree state, so a CONDITIONAL writer is invisible to '
      + 'it. ticket.mjs check was one — it wrote nothing on a consistent tree and REPAIRED '
      + 'tickets.json on a stale one — until T-1341 made it compare instead of write (probed both '
      + 'ways: wrote [] on each). So this file says no tool wrote on the tree it was measured on, which is '
      + 'weaker than saying no tool writes, and the difference is the conditional case.';

/** A gate step's command, as check.sh declares it — the key both files agree on. */
export function declaredSteps(checkSh) {
  const lines = checkSh.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(step|selftest)\s/.exec(lines[i]);
    if (!m) continue;
    // A declaration is `step "label" \` with the command on the lines below, or a
    // single line calling a shell function. Join continuations before splitting.
    let joined = lines[i];
    while (/\\\s*$/.test(joined) && i + 1 < lines.length) joined = joined.replace(/\\\s*$/, '') + ' ' + lines[++i].trim();
    // strip `step`/`selftest` and the quoted label that follows it
    const rest = joined.replace(/^\s*(step|selftest)\s+/, '');
    const lab = /^"((?:[^"\\]|\\.)*)"\s*/.exec(rest);
    const cmd = (lab ? rest.slice(lab[0].length) : rest).trim();
    if (cmd) out.push({ kind: m[1], command: cmd.replace(/\s+/g, ' ') });
  }
  return out;
}

/** The tool a command runs, or null when it is a shell function or a shell wrapper. */
export function toolOf(command) {
  // The leading boundary allows a QUOTE as well as whitespace: check.sh really does
  // carry `sh -c 'python3 tools/select_resident_research_pilot.py --self-test …'`, and a
  // \s-only boundary silently skipped it — caught by this tool's own self-test.
  // T-3870: `python3 -I tools/x.py` (isolated mode) is the same tool; the two 1871 street
  // writers run that way and were unkeyed.
  const m = /(?:^|[\s'"])(?:python3(?:\s+-I)?|node)\s+(tools\/[A-Za-z0-9_.\-]+\.(?:py|mjs))(?:[\s'"]|$)/.exec(command);
  return m ? m[1] : null;
}

/**
 * Split a tool's measured writes by asking git, not a list (T-2075, out of T-1345).
 *
 * A path `git check-ignore` claims is a BUILD PRODUCT — the site/ mirror, BOARD.md,
 * tickets.json — and goes to `wrote_ignored`; anything else is a TREE MUTATION and goes to
 * `wrote`, which the audit refuses. That replaced three hand-kept exemptions that all stated
 * the same reason in prose while git already held it as a fact, and a prefix like `site/`
 * excused tracked files too (site/index.html is committed). check-ignore never reports a
 * TRACKED path as ignored, so a write to one can never be excused by this: the
 * classification decides which question is asked, not whether one is.
 *
 * It runs once, here, at measure time, and the classification is written into the row, so
 * the per-commit audit reads it and never shells out to git per path.
 */
export function splitWrites(paths, ignored) {
  const wrote = []; const wroteIgnored = [];
  for (const p of [...new Set(paths)].sort()) (ignored.has(p) ? wroteIgnored : wrote).push(p);
  return { wrote, wrote_ignored: wroteIgnored };
}

export function ignoredBy(paths, root = ROOT) {
  const list = [...new Set(paths)];
  if (!list.length) return new Set();
  // exit 0: some ignored, 1: none, anything else: git could not answer — refuse rather than
  // read an empty answer as "nothing is ignored" or, worse, as "everything is".
  const r = spawnSync('git', ['check-ignore', '--stdin', '-z'],
    { cwd: root, input: list.join('\0') + '\0', encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0 && r.status !== 1) {
    throw new Error(`git check-ignore failed (${r.status}): ${(r.stderr || '').trim()}`);
  }
  return new Set((r.stdout || '').split('\0').filter(Boolean));
}

function rowOf(wrote, by) {
  const row = splitWrites([...wrote], ignoredBy([...wrote]));
  if (by.size) row.wrote_by = [...by].sort();
  return row;
}

function build() {
  const jsonl = fs.mkdtempSync('/tmp/c4d-iso-') + '/probe.jsonl';
  fs.writeFileSync(jsonl, '');
  const env = {
    ...process.env,
    ISOLATION_ROOT: ROOT,
    ISOLATION_OUT: jsonl,
    PYTHONPATH: PROBE + (process.env.PYTHONPATH ? ':' + process.env.PYTHONPATH : ''),
    NODE_OPTIONS: `--require ${path.join(PROBE, 'node_probe.js')}` + (process.env.NODE_OPTIONS ? ' ' + process.env.NODE_OPTIONS : ''),
    CHECK_JOBS: '1',   // serial, so no step can be blamed for a neighbour's writes
  };
  console.log('running the gate instrumented (serial, so a write is attributable)…');
  const r = spawnSync('bash', ['tools/check.sh'], { cwd: APP, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  const verdict = /^CHECK (PASS|FAIL)/m.exec((r.stdout || '').replace(/\x1b\[[0-9;]*m/g, ''));

  // Aggregated by tool, but the INVOCATION that wrote is kept beside the paths. A tool
  // like ticket.mjs is spawned by eight fixture harnesses as well as by the gate itself,
  // and "tools/ticket.mjs writes BOARD.md" is not actionable without knowing which of the
  // nine did it — the row has to say enough to find the step.
  const byTool = new Map();
  for (const line of fs.readFileSync(jsonl, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    const argv0 = (d.argv || [])[0] || '';
    const tool = argv0.includes('tools/') ? 'tools/' + argv0.split('tools/').pop() : argv0;
    const prev = byTool.get(tool) || { wrote: new Set(), by: new Set() };
    for (const w of d.wrote || []) prev.wrote.add(w);
    if ((d.wrote || []).length) prev.by.add((d.argv || []).join(' ').trim());
    byTool.set(tool, prev);
  }

  const steps = declaredSteps(fs.readFileSync(path.join(APP, 'tools', 'check.sh'), 'utf8'));
  const tools = {};
  for (const t of [...byTool.keys()].sort()) {
    const v = byTool.get(t);
    tools[t] = rowOf(v.wrote, v.by);
  }

  const doc = {
    schema: 2,
    _doc: DOC,
    measured: new Date().toISOString().slice(0, 10),
    gate_verdict: verdict ? verdict[0] : 'UNKNOWN',
    declared_steps: steps.length,
    tools,
  };
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + '\n');
  const dirty = Object.entries(tools).filter(([, v]) => v.wrote.length);
  const built = Object.values(tools).reduce((n, v) => n + v.wrote_ignored.length, 0);
  console.log(`\nwrote ${path.relative(ROOT, OUT)} — ${Object.keys(tools).length} tool(s) measured, `
    + `${steps.length} step(s) declared, gate ${doc.gate_verdict}`);
  for (const [t, v] of dirty) console.log(`  WRITES LIVE  ${t}  →  ${v.wrote.slice(0, 3).join(', ')}`);
  if (!dirty.length) console.log('  none of them wrote the live tree');
  console.log(`  ${built} write(s) to gitignored build products, classified by git check-ignore`);
  return 0;
}

/**
 * Measure ONE tool, by running exactly the commands check.sh declares for it.
 *
 * WHY THIS EXISTS. `--build` is one instrumented gate run — right for a full sweep and
 * far too heavy for the common case, which is a PR that adds a single gated tool. The
 * coverage half of the audit refuses such a PR until the tool has a row, so without this
 * every tool-adding PR paid a ~10 minute rebuild of a measurement already correct for the
 * other 337 tools. Three paid it in one evening (#1476, #1480, #1488) before it was worth
 * fixing.
 *
 * It measures the SAME WAY `--build` does — the tool's own declared step and self-test
 * commands, under the same probes — so a row minted here is not a weaker row. What it
 * gives up is stated: it sees only this tool, so it cannot notice that some OTHER tool
 * started writing. That is what the full sweep is for, and why --build stays.
 */
function buildOne(tool) {
  const sh = fs.readFileSync(path.join(APP, 'tools', 'check.sh'), 'utf8');
  const cmds = declaredSteps(sh).filter((s) => toolOf(s.command) === tool);
  if (!cmds.length) {
    console.error(`no gate step runs ${tool} — check.sh declares none, so there is `
      + 'nothing to measure and no row to mint');
    return 1;
  }
  const jsonl = fs.mkdtempSync('/tmp/c4d-iso1-') + '/probe.jsonl';
  fs.writeFileSync(jsonl, '');
  const env = {
    ...process.env,
    ISOLATION_ROOT: ROOT,
    ISOLATION_OUT: jsonl,
    PYTHONPATH: PROBE + (process.env.PYTHONPATH ? ':' + process.env.PYTHONPATH : ''),
    NODE_OPTIONS: `--require ${path.join(PROBE, 'node_probe.js')}`
      + (process.env.NODE_OPTIONS ? ' ' + process.env.NODE_OPTIONS : ''),
  };
  for (const c of cmds) {
    console.log(`  ${c.kind.padEnd(8)} ${c.command}`);
    spawnSync('bash', ['-c', c.command], { cwd: APP, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  }

  const wrote = new Set(); const by = new Set();
  for (const line of fs.readFileSync(jsonl, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    const a0 = (d.argv || [])[0] || '';
    const key = a0.includes('tools/') ? 'tools/' + a0.split('tools/').pop()
      : (path.isAbsolute(a0) && a0.startsWith(ROOT + path.sep) ? path.relative(ROOT, a0) : a0);
    if (key !== tool) continue;               // a helper it spawned is not this row
    for (const w of d.wrote || []) wrote.add(w);
    if ((d.wrote || []).length) by.add((d.argv || []).join(' ').trim());
  }

  let doc;
  try { doc = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {
    console.error(`${path.relative(ROOT, OUT)} is missing — run --build once before `
      + 'measuring a single tool into it');
    return 1;
  }
  if ((doc.schema || 1) < 2) {
    console.error(`${path.relative(ROOT, OUT)} is schema ${doc.schema || 1}, from before writes were `
      + 'classified (T-2075) — run --build once to re-measure the whole gate');
    return 1;
  }
  doc.tools[tool] = rowOf(wrote, by);
  doc.tools = Object.fromEntries(Object.keys(doc.tools).sort().map((k) => [k, doc.tools[k]]));
  doc.measured = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + '\n');

  const live = doc.tools[tool].wrote;
  console.log(`\n${tool}: ${cmds.length} declared command(s) measured — `
    + (live.length ? `WRITES THE LIVE TREE: ${live.slice(0, 3).join(', ')}` : 'wrote nothing in-tree'));
  return 0;
}

/**
 * Re-ask git about every write already measured, without re-running the gate (T-2075).
 *
 * The WRITES are behaviour and only an instrumented run can measure them; the CLASSIFICATION
 * is a fact about each path and the index, so it goes stale on its own whenever .gitignore
 * changes or a file becomes tracked, with no tool's behaviour moving at all. A serial
 * --build is past a run's 600 s foreground ceiling (timed out at 590 s on 2026-10-04 with
 * the gate unfinished), so redoing the measurement to refresh the classification would be
 * paying for the slow question to answer the cheap one. It reads a schema-1 row's `wrote`
 * as unclassified, which is how the hand-kept exemption list was retired.
 */
function reclassify() {
  let doc;
  try { doc = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {
    console.error(`${path.relative(ROOT, OUT)} is missing — run --build`);
    return 1;
  }
  const all = (r) => [...(r.wrote || []), ...(r.wrote_ignored || [])];
  const ignored = ignoredBy(Object.values(doc.tools).flatMap(all));
  for (const [t, r] of Object.entries(doc.tools)) {
    const row = splitWrites(all(r), ignored);
    if (r.wrote_by) row.wrote_by = r.wrote_by;
    doc.tools[t] = row;
  }
  delete doc.exempt;
  doc._doc = DOC;
  doc.schema = 2;
  doc.classified = new Date().toISOString().slice(0, 10);
  const { tools, ...head } = doc;
  fs.writeFileSync(OUT, JSON.stringify({ ...head, tools }, null, 2) + '\n');
  const dirty = Object.entries(tools).filter(([, v]) => v.wrote.length);
  console.log(`reclassified ${Object.keys(tools).length} row(s): ${ignored.size} path(s) gitignored, `
    + `${dirty.length} tool(s) writing a tracked or unignored path`);
  for (const [t, v] of dirty) console.log(`  WRITES LIVE  ${t}  →  ${v.wrote.slice(0, 3).join(', ')}`);
  return 0;
}

function selfTest() {
  let bad = 0;
  const ok = (c, m) => { console.log(`   ${c ? 'ok  ' : 'FAIL'}  ${m}`); if (!c) bad++; };
  const S = (s) => declaredSteps(s);

  ok(S('step "a label" \\\n  python3 tools/x.py --check\n')[0].command === 'python3 tools/x.py --check',
     'a continuation line is joined onto its declaration');
  ok(S('selftest "…and it fires" \\\n  python3 tools/x.py --self-test\n')[0].kind === 'selftest',
     'a selftest is told from a step');
  ok(S('step "renderer modules parse" check_js\n')[0].command === 'check_js',
     'a single-line declaration calling a shell function is read');
  ok(S('step "a label with \\"quotes\\" in it" \\\n  python3 tools/x.py\n')[0].command === 'python3 tools/x.py',
     'an escaped quote inside the label does not end the label');
  ok(S('# step "a commented-out step" \\\n#  python3 tools/x.py\n').length === 0,
     'a commented-out declaration is not a step');
  ok(S('step "one" \\\n  python3 tools/a.py\n\nstep "two" \\\n  node tools/b.mjs\n').length === 2,
     'two declarations are two steps');

  ok(toolOf('python3 tools/read_census_1830.py --check') === 'tools/read_census_1830.py',
     'the tool is taken out of a python command');
  ok(toolOf('node tools/rederive.mjs --self-test') === 'tools/rederive.mjs',
     'the tool is taken out of a node command');
  ok(toolOf('check_js') === null, 'a shell function names no tool');
  ok(toolOf('bash tools/publish.sh') === null, 'a bash step names no python or node tool');
  ok(toolOf("sh -c 'python3 tools/x.py --self-test'") === 'tools/x.py',
     'a tool wrapped in sh -c is still found');

  // --tool selects the SAME commands --build would have measured for that tool, which is
  // the whole basis for a row minted incrementally being as good as one from a full sweep.
  const SH2 = 'step "reads" \\\n  python3 tools/a.py --check\n'
    + 'selftest "…and it fires" \\\n  python3 tools/a.py --self-test\n'
    + 'step "another tool" \\\n  python3 tools/b.py --check\n';
  const forA = declaredSteps(SH2).filter((x) => toolOf(x.command) === 'tools/a.py');
  ok(forA.length === 2, '--tool picks up both the step and the self-test of its tool');
  ok(forA.some((x) => x.kind === 'selftest'),
     'and the self-test among them — the half that breaks things on purpose');
  ok(declaredSteps(SH2).filter((x) => toolOf(x.command) === 'tools/b.py').length === 1,
     'and does not sweep in another tool\'s commands');
  ok(declaredSteps(SH2).filter((x) => toolOf(x.command) === 'tools/nope.py').length === 0,
     'a tool no gate step runs selects nothing, so --tool refuses rather than minting an empty row');

  // THE CLASSIFICATION, against the real index rather than a fixture: a fixture would prove
  // only that the fixture agrees with itself. site/4d/ is ignored; site/index.html sits
  // under the same `site/` prefix the hand-kept list used to excuse, and is tracked.
  const probe = ['site/4d/index.html', 'chicago/4d/tickets/BOARD.md', 'chicago/4d/tickets/tickets.json',
    'site/index.html', 'chicago/4d/tools/check.sh'];
  const split = splitWrites(probe, ignoredBy(probe));
  ok(split.wrote_ignored.includes('site/4d/index.html'), 'a write to the gitignored mirror is a build product');
  ok(split.wrote_ignored.includes('chicago/4d/tickets/BOARD.md')
       && split.wrote_ignored.includes('chicago/4d/tickets/tickets.json'),
     'and so are BOARD.md and tickets.json — the two other retired exemptions, asked rather than listed');
  ok(split.wrote.includes('site/index.html'),
     'a TRACKED file under site/ is a tree mutation — the old `site/` prefix would have excused it');
  ok(split.wrote.includes('chicago/4d/tools/check.sh'), 'a tracked tool is a tree mutation');
  ok(splitWrites(['a', 'b', 'a'], new Set(['b'])).wrote.length === 1,
     'a path written twice is one row entry, not two');
  ok(ignoredBy([]).size === 0, 'no writes asks git nothing');

  console.log(bad ? `  self-test: ${bad} FAILURE(S)` : '  self-test: every assertion fires');
  return bad ? 1 : 0;
}

// ONLY RUN THE CLI WHEN THIS FILE IS THE ENTRY POINT. audit_step_isolation.mjs imports
// the two readers below, and without this guard that import executed this file's argument
// parsing and exited — the audit's own self-test printed this file's instead.
const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
const arg = isEntry ? process.argv[2] : null;
if (isEntry) {
if (arg === '--build') process.exit(build());
else if (arg === '--tool') {
  const t = process.argv[3];
  if (!t) { console.error('usage: measure_step_isolation.mjs --tool tools/x.py'); process.exit(2); }
  process.exit(buildOne(t));
} else if (arg === '--reclassify') process.exit(reclassify());
else if (arg === '--self-test') process.exit(selfTest());
else { console.error('usage: measure_step_isolation.mjs --build | --tool <tools/x> | --reclassify | --self-test'); process.exit(2); }
}
