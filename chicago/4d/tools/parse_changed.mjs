#!/usr/bin/env node
/**
 * parse_changed.mjs — do the scripts a change touches still parse?
 *
 *   node tools/parse_changed.mjs <base> <head>     the pull request's two ends
 *   node tools/parse_changed.mjs --self-test
 *
 * WHY THIS EXISTS (owner, 2026-12-25: "check batches, not every PR"). A draft pull
 * request, or one parked on `hold`, no longer gets the dev gate's nine jobs — about
 * two runner-hours on every push — until it is marked ready or folded into a batch
 * (.github/workflows/chicago-4d-check.yml, WHICH PULL REQUESTS GET THE FULL GATE).
 * What it gets instead is one short job, and this is the third of that job's three
 * questions: a script with a syntax error in it is the cheapest fault there is to
 * catch and the most complete to ship — a renderer module that does not parse is a
 * blank page for everyone — so it is caught while the work is still a draft instead of
 * two hours into the gate of the batch that carries it.
 *
 * WHAT IT READS. Every file the change adds or modifies, by the three-dot diff (what
 * the branch changed since it left its base, never what a merge of dev brought in),
 * whose name says what it is:
 *
 *   .js .mjs   parsed as a module, as check.sh's "renderer modules parse" step does
 *   .py        parsed with Python's own ast
 *   .sh        `bash -n`
 *
 * Each is read out of <head> through git, never out of the working tree, so the job
 * needs no checkout of the paths it asks about: in the workflow's blobless clone only
 * these few files are ever fetched. Vendored code is not ours to parse and is left out.
 *
 * WHAT IT IS NOT. Not the gate, and not a substitute for it: it asks whether a file
 * parses, not whether it is right, and it asks nothing at all of data, meshes or
 * pictures. Nothing merges on it (.github/steward/merge-ready.sh reads the nine gate
 * checks by name and this is not one of them).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** How each kind of file is parsed: a command that reads the source on stdin. */
const PARSERS = [
  { ext: ['.js', '.mjs'], what: 'module', cmd: ['node', ['--input-type=module', '-c']] },
  { ext: ['.py'], what: 'python',
    cmd: ['python3', ['-c', 'import ast,sys\ntry: ast.parse(sys.stdin.read())\n'
                            + 'except SyntaxError as e: sys.exit(f"SyntaxError: {e}")']] },
  { ext: ['.sh'], what: 'shell', cmd: ['bash', ['-n']] },
];
/** Somebody else's code, carried here whole. Not ours to parse, and not ours to fix. */
const VENDORED = /(^|\/)(vendor|node_modules)\//;
/** A change this wide is a regeneration, not an edit; parse this many and say so. */
const MOST = 400;

const parserFor = (file) => PARSERS.find((p) => p.ext.some((e) => file.endsWith(e)));

/**
 * Parse what `head` holds of every script changed since it left `base`, in the git
 * repository at `cwd`. Returns { asked, parsed, bad: [{file, said}], skipped }.
 */
export function parseChanged(base, head, cwd = process.cwd()) {
  const git = (args, input) => spawnSync('git', args, { cwd, input, encoding: 'utf8',
                                                        maxBuffer: 256 * 1024 * 1024 });
  const diff = git(['diff', '--name-only', '--diff-filter=AMR', '-z', `${base}...${head}`]);
  if (diff.status !== 0) {
    throw new Error(`git could not compare ${base}...${head}: ${(diff.stderr || '').trim()}`);
  }
  const changed = diff.stdout.split('\0').filter(Boolean);
  const ours = changed.filter((f) => parserFor(f) && !VENDORED.test(f));
  const asked = ours.slice(0, MOST);
  const bad = [];
  for (const file of asked) {
    const blob = git(['show', `${head}:${file}`]);
    if (blob.status !== 0) {
      bad.push({ file, said: `could not be read from ${head}: ${(blob.stderr || '').trim()}` });
      continue;
    }
    const { cmd } = parserFor(file);
    const r = spawnSync(cmd[0], cmd[1], { input: blob.stdout, encoding: 'utf8' });
    if (r.status !== 0) {
      const said = `${r.stderr || ''}${r.stdout || ''}`.trim().split('\n')
        .filter((l) => l.trim()).slice(0, 6).join('\n      ');
      bad.push({ file, said: said || `the parser exited ${r.status} and said nothing` });
    }
  }
  return { changed: changed.length, asked: asked.length, bad,
           skipped: ours.length - asked.length };
}

/* ------------------------------------------------------------------ self-test */

function selfTest() {
  let failures = 0;
  const check = (what, ok, detail) => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`);
    if (!ok) failures += 1;
  };
  const box = mkdtempSync(path.join(tmpdir(), 'parse-changed-'));
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid',
                GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  const git = (...a) => {
    const r = spawnSync('git', a, { cwd: box, env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const put = (file, text) => {
    mkdirSync(path.dirname(path.join(box, file)), { recursive: true });
    writeFileSync(path.join(box, file), text);
  };
  const commit = (msg) => { git('add', '-A'); git('commit', '-q', '-m', msg); return git('rev-parse', 'HEAD'); };
  /** A branch off `from` carrying `files`; returns its head. */
  const branch = (name, from, files) => {
    git('checkout', '-q', '-B', name, from);
    for (const [f, text] of Object.entries(files)) put(f, text);
    return commit(name);
  };

  try {
    git('init', '-q', '-b', 'dev');
    put('renderers/web/js/town.js', "export const town = 'chicago';\n");
    put('tools/emit.py', 'print("ok")\n');
    put('tools/run.sh', '#!/usr/bin/env bash\necho ok\n');
    put('renderers/web/js/broken-on-dev.js', 'export const = ;\n');
    const base = commit('dev');

    const good = branch('good', base, {
      'renderers/web/js/town.js': "export const town = 'chicago';\nexport const year = 1871;\n",
      'renderers/web/js/new.mjs': "import { town } from './town.js';\nawait Promise.resolve(town);\n",
      'tools/emit.py': 'def emit():\n    return 1\n',
      'tools/run.sh': '#!/usr/bin/env bash\nif true; then echo ok; fi\n',
      'data/town.json': '{ this is not JSON and is not asked',
    });
    let r = parseChanged(base, good, box);
    check('a change whose four scripts all parse is green', r.bad.length === 0,
          r.bad.map((b) => b.file).join(', '));
    check('…and all four were actually parsed', r.asked === 4, `${r.asked} asked of ${r.changed} changed`);
    check('…while a file that was not touched is not asked about, broken or not',
          !r.bad.some((b) => b.file.includes('broken-on-dev')));

    for (const [name, file, text, word] of [
      ['a renderer module', 'renderers/web/js/town.js', "export const town = 'chicago'\nexport const = 1871;\n", /SyntaxError/],
      ['a new .mjs tool', 'tools/new_tool.mjs', "import { x } from './x.mjs'\nconst y = {;\n", /SyntaxError/],
      ['a Python tool', 'tools/emit.py', 'def emit(:\n    return 1\n', /SyntaxError/],
      ['a shell script', 'tools/run.sh', '#!/usr/bin/env bash\nif true; then echo ok\n', /syntax error/],
    ]) {
      const head = branch(`bad-${file.replace(/\W/g, '-')}`, base, { [file]: text });
      r = parseChanged(base, head, box);
      check(`${name} that does not parse is RED`, r.bad.length === 1 && r.bad[0].file === file,
            r.bad.map((b) => b.file).join(', ') || 'nothing reported');
      check('…with the parser’s own words, not just a name', word.test(r.bad[0]?.said || ''),
            (r.bad[0]?.said || '').split('\n')[0].slice(0, 100));
    }

    // Vendored code is somebody else's, and a draft that updates it is not held to it.
    const vend = branch('vendored', base, { 'renderers/web/vendor/three.js': 'this is ( not ours\n' });
    r = parseChanged(base, vend, box);
    check('vendored code is not parsed', r.asked === 0 && r.bad.length === 0, `${r.asked} asked`);

    // A deleted script has nothing to parse; the delete is not an error.
    git('checkout', '-q', '-B', 'deleted', base); git('rm', '-q', 'tools/emit.py');
    const gone = commit('deleted');
    r = parseChanged(base, gone, box);
    check('a deleted script is not asked for', r.asked === 0 && r.bad.length === 0);

    // THREE DOTS, NOT TWO. dev moves under every open PR; what dev changed meanwhile is
    // not this branch's and must not be parsed as if it were (nor blamed on it).
    const mine = branch('mine', base, { 'tools/mine.mjs': 'export const mine = 1;\n' });
    git('checkout', '-q', 'dev');
    put('tools/theirs.mjs', 'export const = broken on dev after the branch left;\n');
    const moved = commit('dev moves');
    r = parseChanged(moved, mine, box);
    check('what dev changed after the branch left is not this change’s to answer for',
          r.asked === 1 && r.bad.length === 0, `${r.asked} asked, ${r.bad.length} bad`);

    // The command line: exit status is the verdict.
    const cli = (...a) => spawnSync('node', [fileURLToPath(import.meta.url), ...a], { cwd: box, encoding: 'utf8' });
    const badHead = git('rev-parse', 'bad-tools-emit-py');
    check('the command exits 0 on a clean change', cli(base, good).status === 0);
    const red = cli(base, badHead);
    check('…and 1 on a broken one, naming the file', red.status === 1 && /tools\/emit\.py/.test(red.stdout + red.stderr));
    check('…and 2, not 0, when it cannot compare the two ends',
          cli(base, 'no-such-commit').status === 2);
    check('…and 2 when it is given no ends at all', cli().status === 2);
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} FAILED` : '\nparse_changed self-test: all passed');
  process.exit(failures ? 1 : 0);
}

/* ------------------------------------------------------------------------ cli */

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === '--self-test') selfTest();
  const [base, head] = args;
  if (!base || !head) {
    console.error('usage: parse_changed.mjs <base> <head>   |   parse_changed.mjs --self-test');
    process.exit(2);
  }
  let r;
  try { r = parseChanged(base, head); } catch (e) {
    console.error(`parse_changed: ${e.message}`);
    process.exit(2);
  }
  if (r.skipped) {
    console.log(`  note  ${r.skipped} more changed script(s) were not parsed (the first ${MOST} were); the full gate parses the rest`);
  }
  if (r.bad.length) {
    console.error(`changed scripts: ${r.bad.length} of ${r.asked} do NOT parse:\n`);
    for (const b of r.bad) console.error(`  ${b.file}\n      ${b.said}\n`);
    process.exit(1);
  }
  console.log(`changed scripts OK — ${r.asked} parsed, of ${r.changed} file(s) this change adds or modifies`);
}
