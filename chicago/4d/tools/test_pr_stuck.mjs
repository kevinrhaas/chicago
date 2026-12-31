#!/usr/bin/env node
/**
 * test_pr_stuck.mjs — the reporter that ends the silence around a pull request
 * nothing in this repository can move (T-1368), tested in the four states that
 * look identical from outside and must be told apart.
 *
 * WHY THIS EXISTS. A `dirty` PR has no merge ref, so the `pull_request` gate
 * cannot start, so it carries zero check runs, so `gate` — a required check —
 * never passes, so merge-ready.sh never sees `clean` and the lap correctly
 * refuses a conflict it does not own. Nothing advances. Measured on #1495 and
 * #1497 (2026-09-19) and again on #1587, #1585, #1584 and #1590 (2026-09-20):
 * six pull requests, six pairs of hands, and both of the first two merged
 * THEMSELVES within minutes of a person pushing the merge — the rest of the
 * automation was sound and the only missing piece was anyone being told.
 *
 * AND THE SHAPE ALONE DOES NOT IDENTIFY IT, which is the whole difficulty and
 * every case below:
 *
 *   #1499  dirty, zero checks — and its run was STILL GOING. It rebased onto
 *          `dev` twice, re-derived, pushed and cleared itself with no hands at
 *          all. Acting on it would have collided with a live run for nothing.
 *   #1533  dirty, zero checks — and labelled `hold`, the owner's park switch.
 *   #1576  the same, and mistaken for the deadlock on 2026-09-20 as well.
 *   #1518  `unknown` indefinitely, and merged fine when asked directly.
 *
 * THE SCRIPT IS NOT COPIED HERE. Every case runs the REAL
 * `.github/steward/pr-stuck.sh` with `gh` faked on PATH, so a change that makes
 * it shout at a held or mid-run pull request fails here rather than on `dev`.
 */
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SH = path.resolve(import.meta.dirname,
                        '..', '..', '..', '.github', 'steward', 'pr-stuck.sh');

let failures = 0;
const check = (what, ok, detail) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
};

const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000)
  .toISOString().replace(/\.\d+Z$/, 'Z');

/**
 * Run the real script against a fake `gh`.
 *   prs       [{ n, branch, sha, labels[], state, headAgeMin, checks }]
 *   claims    { "t-1368": { runStatus: 'in_progress'|'completed'|null, ageHours } }
 *   comments  { "<n>": ["existing body", …] }
 * Every write the script attempts — label, unlabel, comment — is appended to a
 * file the caller reads back, because "what did it SAY about this PR" is the
 * only question that matters here.
 */
function run({ prs = [], claims = {}, comments = {}, listExit = 0, only = '', dry = '', soft = '' }) {
  const box = mkdtempSync(path.join(tmpdir(), 'prstuck-'));
  const bin = path.join(box, 'bin');
  mkdirSync(bin, { recursive: true });
  const acted = path.join(box, 'acted.txt');

  const byNum = {};
  for (const p of prs) byNum[String(p.n)] = p;
  const cfg = {
    list: prs.map((p) => `${p.n}\t${p.branch}\t${p.sha}\t${(p.labels || []).join(',')}`).join('\n'),
    prs: byNum, claims, comments,
  };
  writeFileSync(path.join(box, 'cfg.json'), JSON.stringify(cfg));

  // One fake `gh`, driven by cfg.json. Node does the parsing because the real
  // script's calls differ only in their path and --jq expression, and matching
  // those in bash is how a fake stops resembling the API it stands for.
  writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env bash
exec node ${JSON.stringify(path.join(box, 'gh.mjs'))} "$@"
`);
  chmodSync(path.join(bin, 'gh'), 0o755);

  writeFileSync(path.join(box, 'gh.mjs'), `
import { readFileSync, appendFileSync } from 'node:fs';
const cfg = JSON.parse(readFileSync(${JSON.stringify(path.join(box, 'cfg.json'))}, 'utf8'));
const ACTED = ${JSON.stringify(acted)};
const argv = process.argv.slice(2);
const joined = argov => argov.join(' ');
const all = argv.join(' ');
const pathArg = argv.find(a => a.startsWith('repos/')) || '';
const jq = (() => { const i = argv.indexOf('--jq'); return i < 0 ? '' : argv[i + 1]; })();
const method = (() => { const i = argv.indexOf('-X'); return i < 0 ? 'GET' : argv[i + 1]; })();
const iso = (hoursAgo) => new Date(Date.now() - hoursAgo * 3600000).toISOString().replace(/\\.\\d+Z$/, 'Z');
const isoMin = (minAgo) => new Date(Date.now() - minAgo * 60000).toISOString().replace(/\\.\\d+Z$/, 'Z');
const out = (s) => { process.stdout.write(String(s) + '\\n'); process.exit(0); };

// the label vocabulary — created once, and a 422 in real life
if (method === 'POST' && /^repos\\/[^/]+\\/[^/]+\\/labels$/.test(pathArg)) {
  appendFileSync(ACTED, 'ensure-label\\n'); process.exit(0);
}
// add a label to a PR
let m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/issues\\/(\\d+)\\/labels$/);
if (m && method === 'POST') {
  const l = (argv.find(a => a.startsWith('labels[]=')) || '').split('=')[1] || '?';
  appendFileSync(ACTED, 'label ' + m[1] + ' ' + l + '\\n'); process.exit(0);
}
// remove one
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/issues\\/(\\d+)\\/labels\\/(.+)$/);
if (m && method === 'DELETE') {
  appendFileSync(ACTED, 'unlabel ' + m[1] + ' ' + m[2] + '\\n'); process.exit(0);
}
// comments: read, then post (the body arrives on stdin)
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/issues\\/(\\d+)\\/comments$/);
if (m) {
  if (method === 'POST') {
    const body = readFileSync(0, 'utf8');
    appendFileSync(ACTED, 'comment ' + m[1] + ' ' + JSON.stringify(body) + '\\n');
    process.exit(0);
  }
  out((cfg.comments[m[1]] || []).join('\\n'));
}
// the PR list
if (/^repos\\/[^/]+\\/[^/]+\\/pulls\\?/.test(pathArg)) {
  process.stdout.write(cfg.list ? cfg.list + '\\n' : '');
  process.exit(${listExit});
}
// one PR's fields
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/pulls\\/(\\d+)$/);
if (m) out((cfg.prs[m[1]] || {}).state || 'unknown');
// the claim marker
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/commits\\/heads\\/claim\\/(t-\\d+)$/);
if (m) {
  const c = cfg.claims[m[1]];
  if (!c) process.exit(1);
  if (jq.includes('committer.date')) out(iso(c.ageHours == null ? 0.1 : c.ageHours));
  out('claim ' + m[1].toUpperCase() + ' — run\\n\\n' +
      (c.runUrl === null ? '' : 'run: https://github.com/kevinrhaas/polecat-platform/actions/runs/999\\n') +
      'nonce: abc');
}
// a head commit
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/commits\\/([0-9a-f]+)$/);
if (m) {
  const pr = Object.values(cfg.prs).find(p => p.sha === m[1]);
  if (!pr) process.exit(1);
  if (pr.headAgeMin === null) out('');
  out(isoMin(pr.headAgeMin == null ? 600 : pr.headAgeMin));
}
// its check runs — the bare count the deadlock branch asks for...
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/commits\\/([0-9a-f]+)\\/check-runs$/);
if (m) {
  const pr = Object.values(cfg.prs).find(p => p.sha === m[1]);
  out(pr ? (pr.checks == null ? 0 : pr.checks) : 0);
}
// ...every check run on a head that did not pass, which the unstable branch asks
// for (T-1520). Answered from the PR whose CURRENT head is this sha, and from no
// other: \`odd\` on an older head lives under \`olderHeads\`, and asking for it is
// exactly the mistake case 16d exists to catch.
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/commits\\/([0-9a-f]+)\\/check-runs\\?.*filter=latest/);
if (m) {
  appendFileSync(ACTED + '.asked', m[1] + '\\n');
  const pr = Object.values(cfg.prs).find(p => p.sha === m[1]);
  const odd = (pr && pr.odd) || [];
  if (!odd.length) process.exit(0);
  out(odd.map(c => [c.name, c.status || 'completed', c.conclusion == null ? 'none' : c.conclusion,
                    'https://github.com/kevinrhaas/chicago/actions/runs/' + (c.run || 555) + '/job/9'].join('\\t'))
         .join('\\n'));
}
// ...and the newest \`gate\` verdict the red-gate branch asks for (T-1510). A head
// with no gate answers NOTHING, not a null string, because the script decides the
// shape on whether this call produced anything at all.
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/commits\\/([0-9a-f]+)\\/check-runs\\?/);
if (m) {
  const pr = Object.values(cfg.prs).find(p => p.sha === m[1]);
  const g = pr && pr.gate;
  if (!g) process.exit(0);
  out(g.status + ':' + (g.conclusion == null ? 'none' : g.conclusion) +
      '\\t' + 'https://github.com/kevinrhaas/chicago/actions/runs/7/job/' + (g.job == null ? 42 : g.job));
}
// the job behind that check run, for the step names
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/actions\\/jobs\\/(\\d+)$/);
if (m) {
  const pr = Object.values(cfg.prs).find(p => p.gate && String(p.gate.job == null ? 42 : p.gate.job) === m[1]);
  if (!pr || !pr.gate.steps) process.exit(1);
  out(pr.gate.steps.map(s => '  * ' + s).join('\\n'));
}
// the run that owns a claim
m = pathArg.match(/^repos\\/[^/]+\\/[^/]+\\/actions\\/runs\\/(\\d+)$/);
if (m) {
  const c = Object.values(cfg.claims).find(c => c.runStatus !== undefined);
  if (!c || c.runStatus === null) process.exit(1);
  out(c.runStatus);
}
process.exit(0);
`);

  // THE REPOSITORY IS NAMED, and the environment names a STRANGER on purpose
  // (T-1656). The script no longer reads $GITHUB_REPOSITORY — a run drives these
  // from a chicago checkout inside a polecat-platform job, so the ambient name is
  // whoever started the process — so every assertion below now also stands as proof
  // that the argument wins and the environment is ignored. The refusal itself is
  // tested at the bottom of this file.
  const r = spawnSync('bash', [SH, '--repo', 'kevinrhaas/chicago'], {
    cwd: box,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`,
           GH_TOKEN: 'fake', STUCK_ONLY: only, STUCK_DRY_RUN: dry,
           STUCK_RETRY_SLEEP: '0', STUCK_SOFT_FAIL: soft,
           GITHUB_REPOSITORY: 'kevinrhaas/polecat-platform' },
  });
  const did = existsSync(acted) ? readFileSync(acted, 'utf8') : '';
  const asked = existsSync(`${acted}.asked`) ? readFileSync(`${acted}.asked`, 'utf8') : '';
  rmSync(box, { recursive: true, force: true });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, acted: did, asked };
}

const SHA = 'aaaaaaaabbbbbbbbccccccccddddddddeeeeeeee';
const deadlocked = (over = {}) => ({
  n: 1587, branch: 'steward/t-1400-whatever', sha: SHA, labels: [],
  state: 'dirty', headAgeMin: 600, checks: 0, ...over,
});

console.log('pr-stuck.sh — a PR nothing can move is never silent, and nothing else is touched');

/* 1. THE DEADLOCK ITSELF: dirty, zero check runs, and no claim marker, so no run
 *    holds the ticket. This is #1587/#1585/#1584 on 2026-09-20, each of which
 *    needed a person and got one only because somebody happened to look. */
{
  const r = run({ prs: [deadlocked()] });
  check('a dirty PR with zero checks and no live run is reported',
        /#1587 {2}STUCK/.test(r.out), (r.out.match(/^#1587.*$/m) || ['nothing said'])[0]);
  check('…labelled `stuck`', /^label 1587 stuck$/m.test(r.acted), r.acted.trim() || 'no label');
  check('…and told, on the PR itself', /^comment 1587 /m.test(r.acted), 'no comment');
  check('…naming the cycle rather than only the symptom',
        /zero check runs/.test(r.acted) && /required check/.test(r.acted));
  check('…and the hand-resolution path is in the comment, not only in a doc',
        /setup-merge-drivers\.sh/.test(r.acted) && /PR lap/.test(r.acted));
  // Every write it attempted is in `acted`, one per line. The only verbs that
  // may appear are the three this script is allowed: create the label, apply it,
  // say why. A merge or a push would be a new line here.
  check('…and it merges, pushes and resolves nothing',
        r.acted.split('\n').filter(Boolean)
          .every((l) => /^(ensure-label|label \d+ |comment \d+ |unlabel \d+ )/.test(l)),
        r.acted.split('\n').filter((l) => l && !/^(ensure-label|label|comment|unlabel)/.test(l)).join(' | '));
}

/* 2. #1499. A PR mid-run looks EXACTLY like the deadlock and is not it: that one
 *    rebased twice, re-derived, pushed and cleared itself. T-1368 calls touching
 *    such a PR a fault of the ticket, in those words. */
{
  const r = run({ prs: [deadlocked({ n: 1499, branch: 'steward/t-1343-something' })],
                  claims: { 't-1343': { runStatus: 'in_progress', ageHours: 1 } } });
  check('a PR whose owning run is still in_progress is NOT reported',
        !/STUCK/.test(r.out), (r.out.match(/^#1499.*$/m) || [''])[0]);
  check('…and nothing at all was written to it', r.acted.replace(/ensure-label\n/g, '') === '',
        r.acted.trim());
  check('…and the run is named in the log, so the judgement can be checked',
        /claim\/t-1343 names a run that is still in_progress/.test(r.out));
}

/* 3. The same shape once that run has finished IS the deadlock. */
{
  const r = run({ prs: [deadlocked({ n: 1499, branch: 'steward/t-1343-something' })],
                  claims: { 't-1343': { runStatus: 'completed', ageHours: 5 } } });
  check('a finished run leaves its PR reportable', /#1499 {2}STUCK/.test(r.out));
  check('…and it is reported', /^label 1499 stuck$/m.test(r.acted), r.acted.trim());
}

/* 3b. A marker whose run cannot be read at all is treated as ALIVE until it is
 *     older than the three hours ticket.mjs already calls a dead run. Never act
 *     on a maybe-live run: that is rule 4b of the ticket. */
{
  const r = run({ prs: [deadlocked({ n: 1500, branch: 'steward/t-1344-x' })],
                  claims: { 't-1344': { runStatus: null, ageHours: 1 } } });
  check('an unreadable run inside the run window is assumed alive',
        !/STUCK/.test(r.out) && /assuming it is alive/.test(r.out));

  const s = run({ prs: [deadlocked({ n: 1500, branch: 'steward/t-1344-x' })],
                  claims: { 't-1344': { runStatus: null, ageHours: 9 } } });
  check('…and past it, the marker is litter and the PR is reported',
        /#1500 {2}STUCK/.test(s.out), (s.out.match(/^#1500.*$/m) || [''])[0]);
}

/* 4. `hold` — #1533 and #1576, both mistaken for the deadlock on 2026-09-20.
 *    A park a robot can overrule is not a park, and a park it SHOUTS at is not
 *    much better. Labels are read before any state is. */
{
  const r = run({ prs: [deadlocked({ n: 1576, labels: ['hold'] })] });
  check('a `hold` PR is never reported however identical it looks',
        !/STUCK/.test(r.out) && !/^label 1576/m.test(r.acted), r.acted.trim());
  check('…and the log says it was seen and left, not that it was absent',
        /#1576 {2}held/.test(r.out));
}

/* 5. `unknown` IS NOT A DIAGNOSIS. #1518 read `unknown` indefinitely and merged
 *    fine when asked directly. Reporting on it would be a lie with a label on it. */
{
  const r = run({ prs: [deadlocked({ n: 1518, state: 'unknown' })] });
  check('an `unknown` PR is not called stuck', !/STUCK/.test(r.out));
  check('…and nothing was written to it', !/^label 1518/m.test(r.acted));
}

/* 6. A LABEL THAT OUTLIVES ITS REASON IS WORSE THAN NO LABEL. The lap cleared
 *    this one; the reporter takes its own word back. */
{
  const r = run({ prs: [deadlocked({ n: 1587, state: 'blocked', labels: ['stuck'] })] });
  check('a PR that came unstuck loses the label',
        /^unlabel 1587 stuck$/m.test(r.acted), r.acted.trim() || 'nothing');
  check('…and the summary counts it', /unlabelled=1/.test(r.out));
}

/* 7. EVERY PR IS DIRTY FOR A WHILE AFTER A MERGE INTO dev (T-0857) — that is the
 *    normal state of this queue, not a fault, and the lap is what clears it.
 *    Shouting at a PR the lap has not reached yet is how a signal becomes noise. */
{
  const r = run({ prs: [deadlocked({ headAgeMin: 4 })] });
  check('a freshly-pushed dirty PR is left for the lap',
        !/STUCK/.test(r.out) && /too-young=1/.test(r.out),
        (r.out.match(/^#1587.*$/m) || [''])[0]);
}

/* 7b. …and a head whose date cannot be read is not an old one. `to_epoch`
 *     answers 0 when it cannot parse, and 0 reads as decades. */
{
  const r = run({ prs: [deadlocked({ headAgeMin: null })] });
  check('a PR whose age cannot be read is not reported on', !/STUCK/.test(r.out));
  check('…and it says that is why', /age is unknown/.test(r.out));
}

/* 8. #1590: dirty WITH a green gate. It could not merge either, and it cost
 *    hands. Reported, with the sentence that fits it rather than the other one. */
{
  const r = run({ prs: [deadlocked({ n: 1590, checks: 3 })] });
  check('a dirty PR whose gate already passed is still reported',
        /#1590 {2}STUCK/.test(r.out));
  check('…and the comment says `dirty` is not `clean` rather than talking about zero checks',
        /dirty` is not `clean/.test(r.acted) && !/zero check runs/.test(r.acted));
}

/* 9. ONE COMMENT PER STUCK HEAD. Once a sweep would bury the PR; the sweep runs
 *    on every steward push. */
{
  const before = `PR stuck: no automation in this repository can move this pull request (\`${SHA.slice(0, 8)}\`)`;
  const r = run({ prs: [deadlocked()], comments: { 1587: [before] } });
  check('a head already commented on is not commented on twice',
        !/^comment 1587/m.test(r.acted), r.acted.trim());
  check('…and the log says why, rather than going quiet', /already said so on this head/.test(r.out));
}

/* 10. A FAILED LIST FAILS THE RUN. `PRS=$(gh api …)` carries gh's status and the
 *     script has no `set -e`, so a failure leaves the list empty and the loop
 *     runs zero times — printing what a healthy empty queue prints. That is the
 *     shape that made the blind lap look green all morning on 2026-09-14, and a
 *     reporter that cannot see the queue has not reported on it. */
{
  const r = run({ prs: [], listExit: 1 });
  check('a failed PR-list call fails the run', r.code !== 0, `exit ${r.code}`);
  check('…and never reports a quiet queue it never saw', !/deadlocked=0 red-gate=0/.test(r.out));
}

/* 10b. …EXCEPT WHEN THAT FAILURE WOULD LAND ON SOMEBODY ELSE'S PULL REQUEST. A
 *      run started by a push creates a check run on the pushed head sha, and for
 *      a `steward/**` branch that sha is an open PR's head. A failing non-required
 *      check makes the PR `unstable`, and merge-ready.sh merges only on `clean` —
 *      so a rate-limited sweep would leave a FINISHED pull request waiting on
 *      checks for ever. The workflow sets STUCK_SOFT_FAIL on that trigger alone;
 *      the same sweep on a push to `dev` still fails hard, and a rate limit does
 *      not outlast the gap between the two. */
{
  const r = run({ prs: [], listExit: 1, soft: '1' });
  check('a blind sweep on a steward branch does not fail the job', r.code === 0, `exit ${r.code}`);
  check('…and is still loud about it', /::error::/.test(r.out));
  check('…and says why it is not failing, rather than looking healthy',
        /would attach to an open PR's head sha/.test(r.out));
  check('…and still never reports a queue it never saw', !/deadlocked=0 red-gate=0/.test(r.out));
}

/* 11. The honest empty queue still passes — the guard above must not cost that. */
{
  const r = run({ prs: [], listExit: 0 });
  check('a genuinely empty queue is not an error', r.code === 0, `exit ${r.code}`);
  check('…and still prints the summary', /PR stuck: deadlocked=0 red-gate=0/.test(r.out));
}

/* 12. DRY RUN WRITES NOTHING, so the first live sweep could be watched before it
 *     was trusted. */
{
  const r = run({ prs: [deadlocked()], dry: '1' });
  check('a dry run labels and comments on nothing', r.acted === '', r.acted.trim());
  check('…and still says what it found', /#1587 {2}STUCK/.test(r.out));
}

/* ------------------------------------------------------------------ T-1510
 * THE SECOND SHAPE: a RED GATE under a run that has finished. Nothing in this
 * repository owns that state — the lap merges and pushes but does not gate,
 * `merge-ready` merges only `clean`, and the run that would have fixed it is
 * over. Measured 2026-09-21: #1616's steward run completed SUCCESS 28 seconds
 * after its own gate went red, #1618's four minutes before, and both sat until
 * somebody read the logs. The near-misses below are the reason this is four
 * cases and not one: each of them looks the same from outside. */
const redGated = (over = {}) => ({
  n: 1616, branch: 'steward/t-1294-joiner-north-02-ownership', sha: SHA, labels: [],
  state: 'blocked', headAgeMin: 600,
  gate: { status: 'completed', conclusion: 'failure',
          steps: ['Does this change carry a changelog entry?'] },
  ...over,
});

/* 12b. The shape itself. */
{
  const r = run({ prs: [redGated()] });
  check('a blocked PR with a failed gate and a finished run is reported',
        /#1616 {2}STUCK/.test(r.out), (r.out.match(/^#1616.*$/m) || ['nothing said'])[0]);
  check('…labelled `stuck`', /^label 1616 stuck$/m.test(r.acted), r.acted.trim() || 'no label');
  check('…and counted apart from the deadlock, which has a different remedy',
        /red-gate=1/.test(r.out) && /deadlocked=0/.test(r.out));
  check('…NAMING THE FAILING STEP, so the reader is not sent back to the logs',
        /Does this change carry a changelog entry\?/.test(r.acted),
        'the step name is most of what the reporter is for');
  check('…and saying why nothing is coming for it',
        /merges only what GitHub calls `clean`/.test(r.acted) && /does NOT gate/.test(r.acted));
  check('…and it still merges, pushes and resolves nothing',
        r.acted.split('\n').filter(Boolean)
          .every((l) => /^(ensure-label|label \d+ |comment \d+ |unlabel \d+ )/.test(l)),
        r.acted.split('\n').filter((l) => l && !/^(ensure-label|label|comment|unlabel)/.test(l)).join(' | '));
}

/* 12b-ii. …AND WHEN THE FAILING STEP IS ONE `preflight.sh` ALREADY ASKS, it says so.
 *         The changelog-entry question is asked only on the `pull_request` event,
 *         where a base ref exists, and is out of tools/check.sh on purpose — the
 *         bake regenerates data/ and correctly ships no entry (T-0409). So a run
 *         that runs the gate alone CANNOT find it, which is why #1049 sat red for
 *         2h19m and six more PRs did on 2026-09-21. Naming the rehearsal is the
 *         only enforcement a reporter that writes nothing can offer. */
{
  const r = run({ prs: [redGated()] });
  check('a changelog-entry failure names the rehearsal that would have caught it',
        /preflight\.sh/.test(r.acted), 'the run could have found this in seconds');
  check('…and says why running the gate alone could not',
        /out of `check\.sh` on\\npurpose/.test(r.acted) || /bake regenerates/.test(r.acted));
}

/* 12b-iii. …and it does NOT say it for a failure preflight does not ask about.
 *          A rehearsal named for every red is advice that stops being read. */
{
  const r = run({ prs: [redGated({ gate: { status: 'completed', conclusion: 'failure',
                                           steps: ['Run the gate'] } })] });
  check('a failure preflight does not rehearse is not told to run preflight',
        !/preflight\.sh/.test(r.acted), 'advice given for everything is advice for nothing');
  check('…and the step is still named', /Run the gate/.test(r.acted));
}

/* 12c. A GATE STILL RUNNING IS NOT A RED ONE. `blocked` is what a PR reads while
 *      its gate runs, and that is the gate's business — reporting it would shout
 *      at every PR in the queue within a minute of every push. */
{
  const r = run({ prs: [redGated({ gate: { status: 'in_progress', conclusion: null } })] });
  check('a gate still in progress is not a red gate',
        !/STUCK/.test(r.out) && /something can move this/.test(r.out),
        (r.out.match(/^#1616.*$/m) || [''])[0]);
  check('…and nothing was written to it', !/^label 1616/m.test(r.acted), r.acted.trim());
}

/* 12d. A RED GATE UNDER A LIVE RUN IS THE RUN'S TO FIX, and it commonly does —
 *      that is the whole of #1499 reached from the other side. The liveness test
 *      guards both shapes for exactly this reason. */
{
  const r = run({ prs: [redGated({ branch: 'steward/t-1343-something' })],
                  claims: { 't-1343': { runStatus: 'in_progress', ageHours: 1 } } });
  check('a red gate under a run that is still going is left alone',
        !/STUCK/.test(r.out), (r.out.match(/^#1616.*$/m) || [''])[0]);
  check('…and the log names the run, so the judgement can be checked',
        /still in_progress/.test(r.out));
  check('…and says what it saw, not merely that it skipped',
        /blocked with a red gate/.test(r.out));
}

/* 12e. …and a freshly-red head is not one either. A run that pushes a fix within
 *      the minute is the normal way this clears; MIN_AGE is what keeps the
 *      reporter from being the noise it was built to replace. */
{
  const r = run({ prs: [redGated({ headAgeMin: 4 })] });
  check('a freshly-red head is left for the run that owns it',
        !/STUCK/.test(r.out) && /too-young=1/.test(r.out),
        (r.out.match(/^#1616.*$/m) || [''])[0]);
}

/* 12f. AND THE LABEL COMES BACK OFF when the gate goes green, exactly as it does
 *      when a dirty PR comes clean. A label that outlives its reason is worse
 *      than no label, and a red-gate label is the easiest kind to strand. */
{
  const r = run({ prs: [redGated({ labels: ['stuck'],
                                   gate: { status: 'completed', conclusion: 'success' } })] });
  check('a PR whose gate went green loses the label',
        /^unlabel 1616 stuck$/m.test(r.acted), r.acted.trim() || 'nothing');
  check('…and the summary counts it', /unlabelled=1/.test(r.out));
}

/* 12g. A head with NO gate at all is not red. It is a PR the gate has not reached
 *      — or shape A, which the `dirty` branch above has already claimed. */
{
  const r = run({ prs: [redGated({ gate: null })] });
  check('a head carrying no gate is not called red', !/STUCK/.test(r.out));
}

/* 16. T-1520 — THE THIRD SHAPE. #1617 on 2026-09-21: gate success, generate success,
 *     `report` CANCELLED by the next push's sweep, mergeable_state `unstable`. Nothing
 *     re-runs a completed check and merge-ready merges only `clean`, so a PR whose gate
 *     had PASSED sat until a person re-ran one check. Before this the reporter called
 *     it `something can move this`, the same wrong answer T-1510 removed for a red gate. */
const SHA2 = '1111111122222222333333334444444455555555';
const unstable = (over = {}) => ({
  n: 1617, branch: 'steward/t-1400-whatever', sha: SHA2, labels: [],
  state: 'unstable', headAgeMin: 600,
  gate: { status: 'completed', conclusion: 'success' },
  odd: [{ name: 'report', status: 'completed', conclusion: 'cancelled', run: 37095687592 }],
  ...over,
});

/* 16a. The shape itself, under a finished run and on an old head. */
{
  const r = run({ prs: [unstable()], claims: { 't-1400': { runStatus: 'completed', ageHours: 5 } } });
  check('an unstable PR with a cancelled check, a green gate and a finished run is reported',
        /#1617 {2}STUCK — unstable on report cancelled/.test(r.out),
        (r.out.match(/^#1617.*$/m) || ['nothing said'])[0]);
  check('…labelled `stuck`', /^label 1617 stuck$/m.test(r.acted), r.acted.trim() || 'no label');
  check('…and counted as its own shape', /unstable=1/.test(r.out) && /red-gate=0/.test(r.out)
        && /deadlocked=0/.test(r.out));
  check('…the comment NAMES the check that did not pass, and how it ended',
        /`report` — \*\*cancelled\*\*/.test(r.acted), 'the check name is the whole remedy');
  check('…and says plainly the gate may be green and the PR still cannot merge',
        /gate may well be green/.test(r.acted) && /merges only what GitHub calls `clean`/.test(r.acted));
  check('…naming the remedy: re-run THAT run, by its id',
        /gh api -X POST repos\/kevinrhaas\/chicago\/actions\/runs\/37095687592\/rerun/.test(r.acted));
  check('…and NOT an empty commit, which is refused everywhere else here',
        !/commit --allow-empty/.test(r.acted) && /Do NOT push an empty commit/.test(r.acted));
  check('…and it still merges, pushes and resolves nothing',
        r.acted.split('\n').filter(Boolean)
          .every((l) => /^(ensure-label|label \d+ |comment \d+ |unlabel \d+ )/.test(l)));
}

/* 16b. NEAR-MISS: the same PR under a LIVE run. A run that pushes again clears it
 *      itself — the push re-gates and the reporter's own fresh sweep passes. */
{
  const r = run({ prs: [unstable()], claims: { 't-1400': { runStatus: 'in_progress', ageHours: 1 } } });
  check('unstable under a live run is left alone',
        !/STUCK/.test(r.out) && /still in_progress/.test(r.out), (r.out.match(/^#1617.*$/m) || [''])[0]);
  check('…and nothing was written to it', r.acted.replace(/ensure-label\n/g, '') === '', r.acted.trim());
}

/* 16c. NEAR-MISS: a head too young. Clearing a PR is normally two pushes a minute
 *      apart, and the sweep of the second has not had its turn. */
{
  const r = run({ prs: [unstable({ headAgeMin: 5 })] });
  check('unstable on a head younger than MIN_AGE is left alone',
        !/STUCK/.test(r.out) && /too-young=1/.test(r.out), (r.out.match(/^#1617.*$/m) || [''])[0]);
}

/* 16d. NEAR-MISS: `clean` now, with a cancelled check on an OLDER head of the same
 *      branch. The check that matters is the one on the current head — and the
 *      reporter must not go asking about the older one at all. */
{
  const OLD = '9999999988888888777777776666666655555555';
  const r = run({ prs: [unstable({ state: 'clean', odd: [], olderHeads: { [OLD]: [
    { name: 'report', status: 'completed', conclusion: 'cancelled' }] } })] });
  check('a clean PR with a cancelled check on an older head is not reported',
        !/STUCK/.test(r.out) && /clean — something can move this/.test(r.out),
        (r.out.match(/^#1617.*$/m) || [''])[0]);
  check('…and the older head is never asked about', !r.asked.includes(OLD), r.asked.trim());
}

/* 16e. NEAR-MISS: unstable while a check is STILL RUNNING. That is a moving PR. */
{
  const r = run({ prs: [unstable({ odd: [
    { name: 'report', status: 'completed', conclusion: 'cancelled' },
    { name: 'report', status: 'in_progress', conclusion: null }] })] });
  check('unstable with a check still running is not called stuck',
        !/STUCK/.test(r.out) && /unstable — something can move this/.test(r.out),
        (r.out.match(/^#1617.*$/m) || [''])[0]);
}

/* 16f. NEAR-MISS: unstable with every check on the head passed — GitHub's state
 *      catching up, not a check anybody has to re-run. Nothing to name, nothing said. */
{
  const r = run({ prs: [unstable({ odd: [] })] });
  check('unstable with no failing check on the head is not reported', !/STUCK/.test(r.out));
}

/* 16g. A RED GATE IS STILL SHAPE B, not C, even on an `unstable` PR: its remedy is
 *      a fix, not a re-run, and re-running a red gate is the wrong advice. */
{
  const r = run({ prs: [unstable({ gate: { status: 'completed', conclusion: 'failure', steps: ['Run the gate'] } })] });
  check('a red gate on an unstable PR is reported as a red gate',
        /red-gate=1/.test(r.out) && /unstable=0/.test(r.out), (r.out.match(/^#1617.*$/m) || [''])[0]);
}

/* 16h. AND THE LABEL COMES BACK OFF once the check is re-run and the PR is clean. */
{
  const r = run({ prs: [unstable({ state: 'clean', odd: [], labels: ['stuck'] })] });
  check('a re-run that turns the PR clean takes the label off',
        /^unlabel 1617 stuck$/m.test(r.acted), r.acted.trim() || 'nothing');
}

/* 13. DRIFT GUARDS on the lines that carry the judgement. */
{
  const src = readFileSync(SH, 'utf8')
    .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  check('drafts are filtered out of the list',
        /select\(\.draft==false\)/.test(src));
  check('`hold` is NOT filtered out of the list — it has to be SEEN to be left alone',
        !/index\("hold"\) \| not/.test(src));
  // The comment body it writes CONTAINS `git push` and a merge recipe, on
  // purpose — that is the hand-resolution path rule 5 of the ticket keeps
  // available. So the guard is on the calls, not on the prose: no merge endpoint,
  // and no git invoked at all.
  const calls = src.split('\n').filter((l) => /\bgh api\b|^\s*git\b/.test(l)).join('\n');
  check('nothing here merges or pushes',
        !/\/merge\b/.test(calls) && !/\bgit\b/.test(calls), calls.match(/.*(merge|git).*/)?.[0]);
  check('no GraphQL-backed `gh pr|issue` verb is used — the budget that fails',
        /\bgh (pr|issue) (comment|create|merge|view|list|edit|close)\b/.exec(src) === null);
}

/* 14. AND THE TRIGGER, which is the half a script cannot hold. `schedule` fires
 *     only from the default branch (`main`), and this file lives on `dev`; a
 *     reporter hung on a push to `dev` goes quiet exactly when the queue stops,
 *     which is when it is needed. The steward-branch push is the loop's own
 *     heartbeat and is what makes this fire during a jam. */
{
  const wf = path.resolve(import.meta.dirname,
                          '..', '..', '..', '.github', 'workflows', 'chicago-4d-pr-stuck.yml');
  const y = readFileSync(wf, 'utf8');
  check('the sweep runs on a steward-branch push, not only on a push to dev',
        /'steward\/\*\*'/.test(y), 'the trigger that survives a jammed queue');
  check('…and it is not `schedule`, which never fires from a non-default branch',
        !/^\s*schedule:/m.test(y));
  check('…and it can be dispatched at a single PR', /STUCK_ONLY/.test(y));
  // T-2069: one global group let a push to one branch cancel the sweep another
  // branch's push started, leaving `report` cancelled on that PR's live head —
  // which pr-automerge reads as red. Newest-wins must hold per branch only.
  const group = (y.match(/^concurrency:\s*\n\s+group:\s*(.+)$/m) || [])[1] || '';
  check('…and its concurrency group is scoped per ref, so one branch never cancels another\'s report',
        group.includes('${{ github.ref }}'), group || 'no concurrency group found');
}

/* 15. T-1288 IS NOT UNDONE. Its measurement — one commit must never get two
 *     `gate` runs, and a PR must never wait on the slower of a pair — is why
 *     chicago-4d-check.yml filters its push trigger to dev and main. The fix for
 *     T-1368 must not reach for that filter, and this is the guard that says so.
 */
{
  const gate = path.resolve(import.meta.dirname,
                            '..', '..', '..', '.github', 'workflows', 'chicago-4d-check.yml');
  const y = readFileSync(gate, 'utf8');
  check('the gate still triggers on pushes to dev and main only (T-1288)',
        /push:\s*\n\s*branches: \[dev, main\]/.test(y),
        'an unfiltered push trigger double-gates every open PR');
  // 2026-11-12: a superseded run must not hold runners a live PR head needs. PR
  // runs cancel per PR number; dev/main runs only drop their stale pending ones.
  const cc = (y.match(/^concurrency:\s*\n\s+group:\s*(.+)\n\s+cancel-in-progress:\s*(.+)$/m) || []);
  check('…and its concurrency group is per PR number, else per ref',
        /pull_request\.number/.test(cc[1] || '') && /github\.ref/.test(cc[1] || ''),
        cc[1] || 'no concurrency group found');
  check('…cancelling in progress only for pull requests, so dev always gets a verdict',
        (cc[2] || '').trim() === "${{ github.event_name == 'pull_request' }}", cc[2] || 'none');
}

/* 15b. WHICH PULL REQUESTS GET THE FULL GATE (owner, 2026-12-25: "check batches,
 *      not every PR"). A draft or a held pull request gets one short `quick check`
 *      job; the nine start when it is marked ready or `hold` comes off; a batch
 *      always gets the nine. The rule lives in `if:` expressions on the jobs of
 *      three workflows and in their concurrency groups, and an expression that is
 *      wrong there is wrong silently: it skips a gate, or it cancels one.
 *
 *      So the expressions are not restated here. They are READ out of the
 *      workflows and EVALUATED, each against the event GitHub would send, and the
 *      table below is what must come out. Three questions in particular were asked
 *      when this was built, and each has its rows:
 *        - does marking a PR ready START the full gate;
 *        - does a PR on `hold` stay parked when it is merely ready;
 *        - can any label event cancel a gate that is running.
 */
{
  const wf = (name) => readFileSync(path.resolve(import.meta.dirname,
    '..', '..', '..', '.github', 'workflows', name), 'utf8');
  // One job's body, comments dropped (a job ends at the next key at its indent).
  const job = (y, id) => {
    const lines = y.split('\n').filter((l) => !l.trimStart().startsWith('#'));
    const at = lines.indexOf(`  ${id}:`);
    if (at < 0) return '';
    const rest = lines.slice(at + 1);
    const end = rest.findIndex((l) => /^  [a-z][a-z0-9-]*:\s*$/.test(l));
    return (end < 0 ? rest : rest.slice(0, end)).join('\n');
  };
  const jobIf = (y, id) => (job(y, id).match(/^    if:\s*(.+)$/m) || [])[1] || '';
  const group = (y) => (y.match(/^concurrency:\s*\n\s+group:\s*(.+)$/m) || [])[1] || '';

  // GitHub's expression language, as far as these expressions use it. A property of
  // nothing is null there and not an error, hence `?.`; `&&` and `||` hand back an
  // operand as they do here; and comparing strings ignores case.
  const same = (a, b) => (typeof a === 'string' && typeof b === 'string'
    ? a.toLowerCase() === b.toLowerCase() : a === b);
  const fns = {
    always: () => true,
    cancelled: () => false,
    startsWith: (a, b) => String(a ?? '').toLowerCase().startsWith(String(b).toLowerCase()),
    contains: (list, x) => (list || []).some((v) => same(v, x)),
    format: (f, ...a) => f.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)] ?? '')),
    eq: same,
  };
  const evaluate = (expr, github) => {
    const js = expr
      .replace(/github\.event\.pull_request\.labels\.\*\.name/g, 'LABELS')
      .replace(/\b(github(?:\.[a-z_]+)+)\s*(==|!=)\s*('[^']*')/g,
               (_, lhs, op, rhs) => `${op === '!=' ? '!' : ''}eq(${lhs}, ${rhs})`)
      .replace(/\bgithub(?:\.[a-z_]+)+/g, (m) => m.replace(/\./g, '?.'));
    if (/[=!]=/.test(js)) throw new Error(`a comparison this reader does not know: ${expr}`);
    const labels = (github.event?.pull_request?.labels || []).map((l) => l.name);
    return new Function('github', 'LABELS', ...Object.keys(fns), `return (${js});`)(
      github, labels, ...Object.values(fns));
  };
  // An `if:` is one expression, bare or wrapped; a group is text with expressions in it.
  const cond = (text, github) => Boolean(evaluate(text.replace(/^\$\{\{\s*|\s*\}\}$/g, ''), github));
  const fill = (text, github) => text.replace(/\$\{\{\s*(.+?)\s*\}\}/g, (_, e) => String(evaluate(e, github) ?? ''));

  const pr = (action, over = {}, label = null) => ({
    event_name: 'pull_request', ref: 'refs/pull/3301/merge', run_id: 777001,
    event: {
      action, ...(label ? { label: { name: label } } : {}),
      pull_request: {
        number: 3301, draft: false, title: 'T-4601: one house', labels: [],
        head: { ref: 'steward/t-4601-one-house' }, ...over,
        ...(over.labels ? { labels: over.labels.map((name) => ({ name })) } : {}),
      },
    },
  });
  const held = { labels: ['hold'] }, draft = { draft: true };
  const batchByBranch = { head: { ref: 'steward/batch-2026-12-25-a' }, title: 'Batch of nine' };
  // #3257's own shape on 2026-12-25: built by hand on a thread's branch, held, not a draft.
  const batchByTitle = { head: { ref: 'claude/project-thread-iapsh5' }, title: 'Batch: furniture and people', labels: ['hold'] };

  // [what, the event, 'full' | 'quick' | 'none', does it share the PR's own group]
  const table = [
    ['a push to dev',                              { event_name: 'push', ref: 'refs/heads/dev', run_id: 1, event: {} }, 'full', null],
    ['a manual dispatch on a branch',              { event_name: 'workflow_dispatch', ref: 'refs/heads/steward/x', run_id: 2, event: {} }, 'full', null],
    ['a DRAFT, opened',                            pr('opened', draft), 'quick', true],
    ['a DRAFT, pushed to',                         pr('synchronize', draft), 'quick', true],
    ['a draft that is also held, pushed to',       pr('synchronize', { ...draft, ...held }), 'quick', true],
    ['a draft MARKED READY — this starts its gate', pr('ready_for_review'), 'full', true],
    ['a ready PR, pushed to',                      pr('synchronize'), 'full', true],
    ['a ready PR, opened ready',                   pr('opened'), 'full', true],
    ['a ready PR, reopened',                       pr('reopened'), 'full', true],
    ['a ready PR on HOLD, pushed to',              pr('synchronize', held), 'quick', true],
    ['a held draft marked ready — still parked',   pr('ready_for_review', held), 'quick', true],
    ['`hold` TAKEN OFF a ready PR — this starts its gate', pr('unlabeled', {}, 'hold'), 'full', true],
    ['`Hold`, however it is cased, taken off',     pr('unlabeled', {}, 'Hold'), 'full', true],
    ['`hold` taken off a draft',                   pr('unlabeled', draft, 'hold'), 'none', false],
    ['another label taken off a ready PR',         pr('unlabeled', {}, 'stuck'), 'none', false],
    ['another label taken off a held PR',          pr('unlabeled', held, 'resume'), 'none', false],
    ['another label taken off a draft',            pr('unlabeled', draft, 'stuck'), 'none', false],
    ['a BATCH by its branch, pushed to',           pr('synchronize', batchByBranch), 'full', true],
    ['a batch by its branch, still a draft',       pr('opened', { ...batchByBranch, ...draft }), 'full', true],
    ['a batch by its title, held (#3257)',         pr('synchronize', batchByTitle), 'full', true],
    ['a batch by its title, held and a draft',     pr('synchronize', { ...batchByTitle, ...draft }), 'full', true],
    ['a batch marked ready',                       pr('ready_for_review', batchByTitle), 'full', true],
    ['`hold` taken off a batch — its gate is already running', pr('unlabeled', { ...batchByTitle, labels: [] }, 'hold'), 'none', false],
    ['another label taken off a batch',            pr('unlabeled', batchByBranch, 'stuck'), 'none', false],
    ['a title that merely mentions a batch',       pr('synchronize', { ...draft, title: 'T-4602: Batch: notes' }), 'quick', true],
  ];

  const gateY = wf('chicago-4d-check.yml');
  const FULL = jobIf(gateY, 'check-part');
  const types = (y) => (y.match(/^  pull_request:\s*\n(?:\s*#.*\n)*\s+types:\s*\[([^\]]+)\]/m) || [])[1] || '';
  for (const [name, file] of [['the gate', 'chicago-4d-check.yml'],
                              ['moving frames', 'chicago-4d-moving-frames.yml'],
                              ['portable humans', 'chicago-4d-humans.yml']]) {
    const t = types(wf(file)).split(',').map((x) => x.trim()).sort().join(' ');
    check(`${name} hears a PR marked ready and a label coming off, besides every push`,
          t === 'opened ready_for_review reopened synchronize unlabeled', t || 'no types found');
  }
  check('…and never a label going ON, which starts nothing',
        !/\blabeled\b/.test(types(gateY).replace(/unlabeled/g, '')), types(gateY));
  check('the eight parts, the browser room and `gate` carry ONE condition',
        FULL.length > 100 && jobIf(gateY, 'browser-room') === FULL
          && jobIf(gateY, 'gate') === `\${{ !cancelled() && (${FULL}) }}`);
  check('…and `gate` still does not need the quick check',
        /^    needs: \[check-part, browser-room\]$/m.test(job(gateY, 'gate')));

  const wrong = [];
  for (const [what, github, want, ownGroup] of table) {
    const got = {
      parts: cond(jobIf(gateY, 'check-part'), github),
      room: cond(jobIf(gateY, 'browser-room'), github),
      gate: cond(jobIf(gateY, 'gate'), github),
      quick: cond(jobIf(gateY, 'quick'), github),
    };
    const kind = got.parts && got.room && got.gate && !got.quick ? 'full'
      : !got.parts && !got.room && !got.gate && got.quick ? 'quick'
      : !got.parts && !got.room && !got.gate && !got.quick ? 'none' : `MIXED ${JSON.stringify(got)}`;
    if (kind !== want) wrong.push(`${what}: wanted ${want}, got ${kind}`);
    if (ownGroup !== null) {
      const g = fill(group(gateY), github);
      const shares = g === 'chicago-4d-gate-pr-3301';
      if (shares !== ownGroup) wrong.push(`${what}: concurrency group is ${g}`);
      if (!shares && !/^chicago-4d-gate-pr-3301-label-777001$/.test(g)) wrong.push(`${what}: odd group ${g}`);
    }
  }
  check(`the gate answers all ${table.length} kinds of event as the rule says`,
        wrong.length === 0, wrong.join(' · '));
  check('…a push to dev keeps its own group, by ref',
        fill(group(gateY), table[0][1]) === 'chicago-4d-gate-refs/heads/dev',
        fill(group(gateY), table[0][1]));
  // THE ONE THAT MATTERS MOST: a run that starts no job must not share a group with
  // a run that has jobs, or taking `stuck` off a PR cancels the gate it waited on.
  const cancels = table.filter(([, g, want, own]) => own !== null && want === 'none'
    && fill(group(gateY), g) === 'chicago-4d-gate-pr-3301').map(([w]) => w);
  check('…and no event that starts nothing can cancel the gate that is running',
        cancels.length === 0, cancels.join(' · '));
  check('…while every event that starts a job DOES supersede the run before it',
        table.every(([, g, want, own]) => own === null || want === 'none'
          || fill(group(gateY), g) === 'chicago-4d-gate-pr-3301'));

  // The two heavy browser workflows follow the gate, by the gate's own condition.
  const mfY = wf('chicago-4d-moving-frames.yml'), huY = wf('chicago-4d-humans.yml');
  check('moving frames runs where the gate runs: both jobs carry the gate\'s condition',
        jobIf(mfY, 'moving-frames') === FULL && jobIf(mfY, 'upload-release-part') === FULL
          && jobIf(mfY, 'upload-release') === `\${{ !cancelled() && (${FULL}) }}`);
  check('portable humans runs where the gate runs, and keeps its own dispatch rule',
        jobIf(huY, 'humans').startsWith(`(${FULL}) && (github.event_name != 'workflow_dispatch' || `),
        jobIf(huY, 'humans').slice(0, 80));
  const other = [];
  for (const [file, y, base] of [['moving frames', mfY, 'chicago-4d-moving-frames-refs/pull/3301/merge'],
                                 ['portable humans', huY, 'chicago-4d-humans-refs/pull/3301/merge']]) {
    for (const [what, github, want, own] of table) {
      if (own === null) continue;
      const g = fill(group(y), github);
      if ((g === base) !== (want !== 'none')) other.push(`${file}, ${what}: ${g}`);
      if (g !== base && g !== `${base}-label-777001`) other.push(`${file}, ${what}: odd group ${g}`);
    }
  }
  check('…and in neither can a label event that starts nothing cancel a running job',
        other.length === 0, other.slice(0, 4).join(' · '));

  // The reader itself, broken on purpose: a table that passes whatever the workflow
  // says would be worth nothing.
  const flipped = (text) => table.filter(([, github, want]) => {
    const full = cond(text, github);
    return full !== (want === 'full');
  }).length;
  check('this table refuses a condition that lets a draft through',
        flipped(FULL) === 0 && flipped(FULL.replace('!github.event.pull_request.draft && ', '')) > 0);
  check('…one that forgets `hold`',
        flipped(FULL.replace(" && !contains(github.event.pull_request.labels.*.name, 'hold')", '')) > 0);
  check('…one that gates a batch like any other PR',
        flipped(FULL.replace("startsWith(github.event.pull_request.title, 'Batch:')", "startsWith(github.event.pull_request.title, 'No such:')")) > 0);
  check('…and one that starts the nine for every label taken off',
        flipped(FULL.replace(" && (github.event.action != 'unlabeled' || github.event.label.name == 'hold')", '')) > 0);

  // A RUN THAT WAS NEVER ASKED LEAVES A `gate` CHECK THAT SAYS `skipped`, on top of
  // whatever verdict the head already had. Both readers of "the newest gate" — this
  // reporter's and the lap's — must look past it, or a label coming off a red PR
  // hides its red. Their own jq is run here, on the check runs GitHub would list.
  const verdictOf = (file, fn, runs) => {
    const src = readFileSync(path.resolve(import.meta.dirname, '..', '..', '..', '.github', 'steward', file), 'utf8');
    const jqf = (src.match(new RegExp(`\\n${fn}\\(\\) \\{[\\s\\S]*?--jq '([^']+)'`)) || [])[1];
    if (!jqf) return 'NO FILTER FOUND';
    const r = spawnSync('jq', ['-r', jqf], { input: JSON.stringify({ check_runs: runs }), encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim().split('\t')[0] : `jq failed: ${r.stderr.trim()}`;
  };
  const g = (conclusion, at, status = 'completed') => ({ name: 'gate', status, conclusion, started_at: `2026-12-25T${at}:00Z` });
  for (const [file, fn] of [['pr-stuck.sh', 'gate_verdict'], ['pr-lap.sh', 'lap_gate_verdict']]) {
    const read = (runs) => verdictOf(file, fn, runs);
    const got = [
      read([g('failure', '10:00'), g('skipped', '11:00')]),
      read([g('skipped', '11:00'), g('failure', '10:00')]),
      read([g('success', '10:00'), g('skipped', '11:00')]),
      read([g('skipped', '09:00'), g(null, '10:00', 'in_progress')]),
      read([g('skipped', '09:00')]),
      read([g('failure', '09:00'), g('success', '10:00')]),
      read([{ ...g('failure', '12:00'), name: 'quick check' }, g('success', '10:00')]),
    ].join(' | ');
    check(`${file} reads the newest gate that was ASKED, never a skipped one over it`,
          got === 'completed:failure | completed:failure | completed:success | in_progress:none |  | completed:success | completed:success',
          got);
    // A CANCELLED RUN'S `gate` NO LONGER RUNS (it waited for a runner only to say so,
    // and held the next head's run behind it). GitHub leaves it `cancelled`, or
    // `skipped`; neither may read as a gate that passed, to either reader.
    const cut = [
      read([g('cancelled', '10:00')]),
      read([g('success', '09:00'), g('cancelled', '10:00')]),
      read([g('skipped', '10:00')]),
    ].join(' | ');
    check(`…and ${file} never reads a cancelled run's gate as green`,
          cut === 'completed:cancelled | completed:cancelled | ', cut);
  }

  // Every job that closes a run — one that `needs` the others and reports on them —
  // must let a CANCELLED run end without it. Under always() it wanted a runner first,
  // and one group holds one run: batch #3296's new head waited 98 minutes on
  // 2026-12-25 for the old head's `gate` to reach a runner and say "cancelled".
  const closers = [];
  for (const [file, y] of [['chicago-4d-check.yml', gateY], ['chicago-4d-moving-frames.yml', mfY],
                           ['chicago-4d-humans.yml', huY]]) {
    if (!/^\s+cancel-in-progress:/m.test(y)) continue;
    const ids = y.split('\n').filter((l) => /^  [a-z][a-z0-9-]*:\s*$/.test(l)).map((l) => l.trim().slice(0, -1));
    for (const id of ids) {
      const body = job(y, id);
      if (/^    needs:/m.test(body) && /\balways\(\)/.test(jobIf(y, id))) closers.push(`${file}: ${id}`);
    }
  }
  check('no job of a superseded run waits for a runner under always()',
        closers.length === 0, closers.join(' · '));
  check('…and `gate` still answers when a part FAILS: !cancelled(), not the default',
        /^\$\{\{ !cancelled\(\) && /.test(jobIf(gateY, 'gate'))
          && /^\$\{\{ !cancelled\(\) && /.test(jobIf(mfY, 'upload-release')));

  // THE STILL-FRAME AND MEMORY READINGS START ON DEV ONLY. On a push to any branch,
  // a branch that merged dev in carried dev's change to a ceilings file with it and
  // started all 23 jobs: on 2026-12-25 six such runs held 14 of the account's 20
  // places while three batches' gates waited. Nothing merges on that workflow.
  const ftY = wf('chicago-4d-frame-time.yml').split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
  const push = (ftY.match(/^  push:\n((?:    .*\n|      .*\n)+)/m) || [])[1] || '';
  check('the still-frame ceiling starts on a push to dev and on no other branch',
        /^    branches: \[dev\]$/m.test(push) && /^    paths:$/m.test(push)
          && !/branches-ignore|tags/.test(push), push.split('\n').slice(0, 3).join(' / '));
  check('…never on a pull request, and still nightly and by hand',
        !/^  pull_request(_target)?:/m.test(ftY) && /^  schedule:$/m.test(ftY) && /^  workflow_dispatch:\s*$/m.test(ftY));

  // The quick check's third question is a tool of its own, and this is where it is run.
  const st = spawnSync('node', [path.resolve(import.meta.dirname, 'parse_changed.mjs'), '--self-test'],
                       { encoding: 'utf8' });
  check('the quick check\'s parse-what-changed tool passes its own self-test',
        st.status === 0, (st.stdout + st.stderr).trim().split('\n').slice(-2).join(' | '));
  const q = job(gateY, 'quick');
  check('…and the quick check asks its three questions, with a base to ask them against',
        /check-changelog-entry\.mjs/.test(q) && /changelog-entries\.mjs --check/.test(q)
          && /parse_changed\.mjs/.test(q) && /fetch-depth: 0/.test(q) && /filter: blob:none/.test(q));
}

/* ------------------------------------------------------------------ T-1573
 * THE OTHER LABEL. `resume` is a RUN'S unfinished handoff, and until T-1573 it
 * did not exist: a run that could not finish applied `hold`, which every pass in
 * this repository skips on purpose, so work needing nobody's decision had nothing
 * coming for it either. Measured on the three PRs open at 17:35Z on 2026-09-25 —
 * #39, #41 and #42 — none of which needed a ruling and all three of which needed
 * a machine to lap, re-gate and merge them.
 *
 * This reporter's part is small and is the part the owner asked for: a resumable
 * PR is NOT stuck (the next run is coming for it) and must not be labelled — but
 * its reason must be SAID, because "the reason lived only in the PR body and I
 * never saw it" is the whole complaint. A held PR stays the only silent one.
 */
const resumable = (over = {}) => ({
  n: 41, branch: 'steward/t-1521-lap-publish-before-rebuild', sha: SHA,
  labels: ['resume'], state: 'dirty', headAgeMin: 600, checks: 0, ...over,
});

/* 16. The shape: said, with its reason, and never labelled. */
{
  const r = run({ prs: [resumable()],
                  comments: { 41: ["resume: dev's gate is red on T-1567 · waits on: T-1567\n\nbody"] } });
  check('a `resume` PR is not called stuck — something is coming for it',
        !/STUCK/.test(r.out), (r.out.match(/^#41.*$/m) || [''])[0]);
  check('…and nothing at all was written to it',
        r.acted.replace(/ensure-label\n/g, '') === '', r.acted.trim());
  check('…and it is COUNTED, not merely absent', /resumable=1/.test(r.out));
  check('…and its REASON is in the log, which is the whole of what the owner asked for',
        /the loop owes this work: dev's gate is red on T-1567/.test(r.out),
        (r.out.match(/^#41.*$/m) || ['nothing said'])[0]);
  check('…including what it waits on, so a later run knows to skip or to take it',
        /waits on: T-1567/.test(r.out));
}

/* 17. …and a `resume` label with no `resume:` line is itself worth saying. A
 *     label applied by hand carries no reason, which is the fault wearing the new
 *     label instead of the old one. */
{
  const r = run({ prs: [resumable({ n: 39 })], comments: {} });
  check('a resumable PR with no reason line is still not called stuck',
        !/STUCK/.test(r.out) && /resumable=1/.test(r.out));
  check('…and the missing reason is reported rather than passed over',
        /NO `resume:` line says why/.test(r.out));
  check('…naming the one call that writes one', /pr-rest\.sh resume/.test(r.out));
}

/* 18. A `stuck` label that outlived its reason. This branch `continue`s before
 *     the general unlabel path, so without its own the label would stick for ever
 *     on a PR the loop has since taken back. */
{
  const r = run({ prs: [resumable({ labels: ['stuck', 'resume'] })],
                  comments: { 41: ['resume: the run ran out of clock · waits on: nothing'] } });
  check('a resumable PR loses a stale `stuck` label',
        /^unlabel 41 stuck$/m.test(r.acted), r.acted.trim() || 'nothing');
  check('…and the summary counts it', /unlabelled=1/.test(r.out));
  check('…and it is still never labelled stuck again',
        !/^label 41 stuck$/m.test(r.acted));
}

/* 19. `hold` AND `resume` ARE NOT INTERCHANGEABLE, and the order matters: `hold`
 *     is read first, so a PR carrying both is the owner's. A run should never
 *     leave both on (`pr-rest.sh resume` removes `hold`), but a hand can. */
{
  const r = run({ prs: [resumable({ labels: ['resume', 'hold'] })] });
  check('a PR carrying both is treated as the owner’s park, not as the loop’s',
        /#41 {2}held/.test(r.out) && /held=1/.test(r.out) && /resumable=0/.test(r.out));
  check('…and stays silent, because that silence is the owner’s to break',
        r.acted.replace(/ensure-label\n/g, '') === '', r.acted.trim());
}

/* 20. DRIFT GUARD: this reporter must never WRITE `resume`. It is the run's word
 *     about its own work; a reporter that applied it would be declaring somebody
 *     else's PR unfinished on no evidence. */
{
  const src = readFileSync(SH, 'utf8')
    .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  check('pr-stuck.sh reads `resume` and never applies it',
        !/labels\[\]=resume|labels\[\]=\$RESUME_LABEL/.test(src),
        'the reporter reports; the run hands off');
}

/* 21. WHICH REPOSITORY IT ACTS ON — NAMED, NEVER AMBIENT (T-1656).
 *
 * `pr-stuck.sh` read its repository out of `$GITHUB_REPOSITORY` with a
 * `:-kevinrhaas/chicago` default, and that default reads as a safety net without
 * being one: in an Actions job the variable is always SET, so it never fires and the
 * value is whatever repository owns the JOB. `pr-rest.sh` carried the identical line
 * and was driven from the wrong side for real on 2026-09-27 (T-1652) — a steward run
 * works inside a chicago clone in a **polecat-platform** job, so its `resume`
 * commented a handoff reason on, and applied the label to, polecat-platform#104, an
 * unrelated pull request. Both repositories had a #104 open that day.
 *
 * So the REFUSAL is what needs proving, not the happy path above: run the script with
 * no `--repo`, from a checkout that cannot name itself, with the environment naming a
 * stranger as loudly as it can. It must refuse — and it must refuse BEFORE it reaches
 * `gh`, because the fault this closes is a call that LANDS somewhere else, not one
 * that fails.
 */
{
  const box = mkdtempSync(path.join(tmpdir(), 'repo-name-'));
  const bin = path.join(box, 'bin');
  mkdirSync(bin, { recursive: true });
  const log = path.join(box, 'gh.log');
  writeFileSync(log, '');
  // A checkout that is a git repository with NO origin: `--show-toplevel` answers and
  // `remote get-url origin` does not, so there is no name to default to — and still no
  // excuse to reach for the environment's.
  spawnSync('git', ['init', '--quiet', box]);
  const copy = path.join(box, 'pr-stuck.sh');
  writeFileSync(copy, readFileSync(SH, 'utf8'));
  writeFileSync(path.join(bin, 'gh'),
                `#!/usr/bin/env bash\nprintf '%s\\n' "$*" >> ${log}\nexit 0\n`);
  chmodSync(path.join(bin, 'gh'), 0o755);
  const r = spawnSync('bash', [copy], {
    cwd: box,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_TOKEN: 'fake',
           GITHUB_REPOSITORY: 'kevinrhaas/polecat-platform' },
  });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const calls = readFileSync(log, 'utf8');
  rmSync(box, { recursive: true, force: true });
  check('a script that cannot name its repository refuses', r.status === 2, `exit ${r.status}`);
  check('…naming `--repo owner/name` as the way to say which',
        /--repo owner\/name/.test(out), out.trim().slice(0, 140) || 'said nothing');
  check('…and disowning $GITHUB_REPOSITORY by name, so the reason is readable',
        /GITHUB_REPOSITORY/.test(out));
  check('…and it never reached the repository the environment named',
        !/polecat-platform/.test(calls), calls.trim() || 'no gh call at all');
}

/* 22. …AND NO READ OF THE AMBIENT NAME SURVIVES IN THE SOURCE. tools/check_gh_rest.mjs
 * holds this line across all four steward scripts at once; this is the same line held
 * locally, beside the script's own tests, so a relapse fails here too. An escaped
 * `\$GITHUB_REPOSITORY` inside the refusal message is prose that disowns the
 * variable, not a read of it. */
{
  const src = readFileSync(SH, 'utf8')
    .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  check('nothing outside a comment reads $GITHUB_REPOSITORY',
        !/(^|[^\\])\$\{?GITHUB_REPOSITORY\b/.test(src),
        (src.match(/^.*GITHUB_REPOSITORY.*$/m) || [''])[0].trim());
  check('…and `--repo` is how a caller names it instead', /--repo/.test(src));
}

/* 23. …AND THE DEFAULT IS THE ORIGIN OF THE CHECKOUT THIS FILE IS IN, which is the
 * half the workflow leans on: ``.github/workflows/chicago-4d-pr-stuck.yml`` passes no `--repo`, and its
 * actions/checkout sets the origin that answers for it. Proved in the shape the fault
 * was made in — the environment names polecat-platform as loudly as it can, the
 * checkout names chicago, and every REST path the script builds has to say chicago.
 */
{
  const box = mkdtempSync(path.join(tmpdir(), 'repo-default-'));
  const bin = path.join(box, 'bin');
  mkdirSync(bin, { recursive: true });
  const log = path.join(box, 'gh.log');
  writeFileSync(log, '');
  spawnSync('git', ['init', '--quiet', box]);
  // The remote is never contacted: this script runs no networked git, and `gh` below
  // is a fake. Only the NAME is read.
  spawnSync('git', ['-C', box, 'remote', 'add', 'origin',
                    'https://github.com/kevinrhaas/chicago.git']);
  const copy = path.join(box, 'pr-stuck.sh');
  writeFileSync(copy, readFileSync(SH, 'utf8'));
  writeFileSync(path.join(bin, 'gh'),
                `#!/usr/bin/env bash\nprintf '%s\\n' "$*" >> ${log}\nexit 0\n`);
  chmodSync(path.join(bin, 'gh'), 0o755);
  const r = spawnSync('bash', [copy], {
    cwd: box,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_TOKEN: 'fake',
           STUCK_RETRY_SLEEP: '0',
           GITHUB_REPOSITORY: 'kevinrhaas/polecat-platform' },
  });
  const calls = readFileSync(log, 'utf8');
  rmSync(box, { recursive: true, force: true });
  check('with no --repo, the repository is the checkout’s own origin remote',
        /repos\/kevinrhaas\/chicago\//.test(calls),
        calls.split('\n')[0] || 'no gh call at all');
  check('…and not one call names the repository the environment named',
        !/polecat-platform/.test(calls), (calls.match(/^.*polecat-platform.*$/m) || [''])[0]);
  check('…and the script runs on to its own summary', r.status === 0, `exit ${r.status}`);
}

console.log(failures ? `\n${failures} failure(s)` : '\nall good');
process.exit(failures ? 1 : 0);
