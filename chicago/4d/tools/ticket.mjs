#!/usr/bin/env node
/**
 * The ticket queue's one tool: create, claim, close, block, list, board, check.
 *
 * WHY THIS EXISTS. On 2026-08-17 the owner reported that his own requests were
 * untraceable — "i asked for a whole list of items … it's hard to find that
 * list anywhere in your files" — while the loop researched what it preferred.
 * The operational state ("what next, what's in flight, what's blocked on whom")
 * lived inside an 11,407-line ROADMAP.md and a 6,838-line STATUS.md, which no
 * owner can reorder and no agent can hold in context. Tickets pull the STATE
 * out; the prose stays where it is, as archive.
 *
 * DESIGN RULES, each bought by a documented failure in this repo:
 *  - One file per ticket. Two branches that edit one shared list corrupt it —
 *    the changelog's union-merge history is seven repairs long.
 *  - State lives ONLY in front matter. No state directories: a file's location
 *    and its `state:` field would be two copies of one fact, and this project's
 *    recurring fault is exactly two copies of one fact disagreeing.
 *  - BOARD.md and tickets.json are GENERATED, and since T-0937 they are also
 *    UNTRACKED (.gitignore). `board` (and every mutating command) WRITES them;
 *    `check` only compares, and fails a stale pair rather than mending it (T-1341 —
 *    a check that repairs hides the drift it exists to show). Untracked, they
 *    cannot conflict, which is the whole point — a run's first act is
 *    `claim`, so these three files were rewritten by every branch before it had
 *    done any work, and GitHub's merge runs no driver to reconcile them (T-0857).
 *  - IDs are assigned here, not guessed by authors — two branches that each
 *    guess "top + 1" both get it wrong (the v93/v98 collisions). `nextIdNum`
 *    counts merged tickets AND every branch still in flight on the remote, over
 *    ALL origin refs — narrowing that scan to `steward/*` is what let T-0672 be
 *    minted twice on 2026-09-04, from a `claude/*` branch it could not see. Two
 *    branches created in the same instant can still collide; `check` catches it
 *    at merge and `restamp` is the remedy.
 *  - QUEUE.md order belongs to the owner. This tool APPENDS on `new`, REMOVES
 *    on `done`/`block`/`withdraw`, and never reorders. `check` asserts the
 *    queue is exactly the workable-open set, so it cannot silently drift from
 *    the tickets, but the ORDER of its lines is never touched by machinery.
 *
 * The front-matter parser is deliberately not YAML: flat `key: value` lines
 * between two `---` fences, values read as string | null | true | false. What
 * tickets/README.md documents is exactly what parses; nothing else does.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, renameSync, mkdirSync, realpathSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';   // T-1548 reads the .json.gz ledgers when scanning for tripwires

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
/**
 * THE TICKETS LIVE IN THEIR OWN REPOSITORY (2026-09-23) — kevinrhaas/chicago-tickets,
 * cloned at `chicago/4d/tickets/` (gitignored in the code repo; `tools/tickets.sh`
 * clones or pulls it). The owner's reasoning was the one this file's history argues on
 * every page: a ticket or queue edit riding a code PR made that PR conflict on every
 * lap, and GitHub's merge runs none of our drivers. Out of the code repo, the files
 * cannot be on the PR surface at all.
 *
 * TWO MODES, told apart by looking rather than by a flag:
 *   REPO MODE      DIR is the top of its own git repository (the clone). Every
 *                  command that changes a ticket COMMITS AND PUSHES to its `main`
 *                  directly, pulling and retrying when main has moved; new tickets
 *                  land in folders of 250 by number (T-1500-1749/). A claim is a
 *                  pushed commit, so it is visible to every run the moment it
 *                  lands, and two runs racing for one ticket cannot both push it.
 *                  `done` sets `review`; `settle` (the tickets repo's workflow)
 *                  makes it `done` when the PR merges.
 *   EMBEDDED MODE  DIR is an ordinary folder inside the code repo — the layout
 *                  before the move, and the one every test_ticket_*.mjs sandbox
 *                  builds. Behaviour there is exactly what it was.
 * `CHICAGO_TICKETS_DIR` points the tool at a clone somewhere else (the tickets repo's
 * own workflows run it that way).
 */
const DIR = process.env.CHICAGO_TICKETS_DIR ? path.resolve(process.env.CHICAGO_TICKETS_DIR) : path.join(ROOT, 'tickets');
const TICKETS_REMOTE = 'https://github.com/kevinrhaas/chicago-tickets.git';
const CHUNK = 250;
let repoMode = null;
function inRepoMode() {
  if (repoMode !== null) return repoMode;
  try {
    const top = execFileSync('git', ['-C', DIR, 'rev-parse', '--show-toplevel'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 }).trim();
    repoMode = realpathSync(top) === realpathSync(DIR);
  } catch { repoMode = false; }
  return repoMode;
}
/** The folder a ticket number belongs in: T-1519 → T-1500-1749. */
export function chunkOf(id) {
  const n = Number(String(id).replace(/^T-/, ''));
  const lo = Math.floor(n / CHUNK) * CHUNK;
  const pad = (x) => String(x).padStart(4, '0');
  return `T-${pad(lo)}-${pad(lo + CHUNK - 1)}`;
}
/** Where a ticket file goes: its chunk folder in repo mode, flat as before otherwise. */
function ticketPath(id, title) {
  const name = `${id}-${slugOf(title)}.md`;
  if (!inRepoMode()) return path.join(DIR, name);
  const dir = path.join(DIR, chunkOf(id));
  mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}
const tgit = (args, opts = {}) => spawnSync('git', ['-C', DIR, ...args],
  { encoding: 'utf8', timeout: 60_000, ...opts });
/** Bring the clone up to its remote's main before reading. Best-effort: offline, the
 *  local copy is read and the push below is where it will be caught. */
function pullTickets() {
  if (!inRepoMode()) return;
  const r = tgit(['pull', '--rebase', '--quiet', 'origin', 'main']);
  if (r.status !== 0) {
    console.error(`  note: could not pull ${TICKETS_REMOTE} (${(r.stderr || '').trim().split('\n').pop() || 'no network'}) — reading the local copy`);
  }
}
/**
 * Commit everything in the clone and push it to main. On a rejected push, pull
 * --rebase and push again (up to five times). A rebase that CONFLICTS means another
 * writer changed the same lines — the same ticket, or the same queue line — and
 * nothing here may guess which of the two is right: the local commit is dropped, the
 * clone is reset to the remote, and the caller is told so it can say what to re-run.
 * `afterRebase` runs on each successful rebase (new tickets use it to renumber an id
 * another writer took in the meantime).
 */
function pushTickets(message, { afterRebase = null } = {}) {
  if (!inRepoMode()) return { ok: true, skipped: true };
  tgit(['add', '-A']);
  if (tgit(['diff', '--cached', '--quiet']).status === 0) return { ok: true, nothing: true };
  const who = process.env.GITHUB_ACTIONS ? ['-c', 'user.name=chicago-steward', '-c', 'user.email=steward@polecat.live'] : [];
  const c = spawnSync('git', ['-C', DIR, ...who, 'commit', '-q', '-m', message], { encoding: 'utf8' });
  if (c.status !== 0) return { ok: false, why: (c.stderr || c.stdout || 'commit failed').trim() };
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const p = tgit(['push', '-q', 'origin', 'HEAD:main']);
    if (p.status === 0) return { ok: true };
    const err = `${p.stderr || ''}`;
    if (!/rejected|non-fast-forward|fetch first|stale info/i.test(err)) {
      return { ok: false, local: true, why: err.trim().split('\n').pop() || 'push failed' };
    }
    const r = tgit(['pull', '--rebase', '-q', 'origin', 'main']);
    if (r.status !== 0) {
      tgit(['rebase', '--abort']);
      tgit(['reset', '-q', '--hard', 'origin/main']);
      return { ok: false, conflict: true, why: 'another writer changed the same ticket or queue line' };
    }
    if (afterRebase) {
      afterRebase();
      tgit(['add', '-A']);
      if (tgit(['diff', '--cached', '--quiet']).status !== 0) {
        spawnSync('git', ['-C', DIR, ...who, 'commit', '-q', '--amend', '--no-edit'], { encoding: 'utf8' });
      }
    }
    spawnSync('sleep', [String(attempt)]);
  }
  return { ok: false, local: true, why: 'main kept moving; five pushes were rejected' };
}
/** Push after a command, and say plainly what happened when it did not work. */
function publishChange(message, opts) {
  const r = pushTickets(message, opts);
  if (r.skipped || r.nothing) return true;
  if (r.ok) { console.log(`   pushed to ${TICKETS_REMOTE.replace(/\.git$/, '')} main — ${message}`); return true; }
  if (r.conflict) {
    console.error(`ticket.mjs: NOT SAVED — ${r.why}. The tickets clone was reset to the remote;\n`
      + '  read the ticket again (`node tools/ticket.mjs list`) and re-run the command if it still applies.');
    process.exit(1);
  }
  console.error(`ticket.mjs: committed in the tickets clone but NOT PUSHED (${r.why}).\n`
    + '  Nobody else can see this change until it is pushed: `bash tools/tickets.sh --push`.');
  process.exitCode = 1;
  return false;
}
/**
 * A COMMAND COMMITS ONLY WHAT IT WAS ASKED TO CHANGE (T-2280). `pushTickets` stages
 * with `git add -A`, so whatever else sat edited in the clone rode along under the
 * command's own message, and nothing said so. On 2026-10-03 the T-1205 run restored
 * T-1171's pre-split file in its own clone to derive against — "in my local tickets
 * copy only; nothing was pushed" — then ran `done T-1205`. The commit "T-1205: review —
 * PR #336" (b679d90) carried T-1171 too and put a split parent back to `claimed`, where
 * `list --workable` offered it as a TAKEABLE dead claim for seven days. The same dirty
 * tree had also made that command's pull fail, so it read a stale clone.
 *
 * So a mutating command other than `sync` (publishing hand edits is sync's job) looks
 * first, before it pulls, reads or writes: a local edit to a file it was not asked to
 * change refuses it, naming each file and both ways out. Nothing is published that was
 * not meant, and nothing is discarded — guessing which the author wanted is the one
 * thing this may not do. An edit to a ticket the command NAMES (a finding added to
 * T-NNNN, then `done T-NNNN`) still rides that command, as it always has.
 */
function refuseStrayEdits(cmd, named) {
  const st = tgit(['status', '--porcelain', '-z', '--untracked-files=all']);
  if (st.status !== 0) return;
  const entries = st.stdout.split('\0');
  const dirty = [];
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (e.length < 4) continue;
    dirty.push(e.slice(3));
    if (/^[RC]/.test(e)) i += 1;   // a rename's second field is its old name
  }
  const own = (p) => named.some((id) => path.basename(p).startsWith(`${id}-`) && p.endsWith('.md'));
  const stray = dirty.filter((p) => !own(p));
  if (!stray.length) return;
  console.error(`ticket.mjs ${cmd}: REFUSED — the tickets clone holds local edits this command was not asked to make:`);
  for (const p of stray) console.error(`    ${p}`);
  console.error(`  \`${cmd}\` would publish them under its own message (T-2280). Either publish them for what they are:\n`
    + '    node tools/ticket.mjs sync -m "<what they are>"\n'
    + '  or set them aside, and re-run:\n'
    + `    git -C ${path.relative(process.cwd(), DIR) || '.'} stash --include-untracked   # or: checkout -- <file>`);
  process.exit(1);
}
const QUEUE = path.join(DIR, 'QUEUE.md');
const BOARD = path.join(DIR, 'BOARD.md');
const JSON_OUT = path.join(DIR, 'tickets.json');

/**
 * THE PUBLISHED MIRROR OF tickets.json — T-0154, and it is here because the two
 * rules that govern a closing PR could not both be obeyed in the order AGENTS.md
 * states them.
 *
 *   1. do the work, run `tools/publish.sh` — "PUBLISH IN THE SAME COMMIT";
 *   2. push, open the PR — the PR NUMBER does not exist until this moment;
 *   3. `ticket.mjs done T-NNNN --pr N` — "close it in the merging PR";
 *   4. …which rewrites tickets.json, and `check_published.mjs` compares that file
 *      to this mirror byte for byte. The gate is now red, on every close.
 *
 * Step 3 needs a number that only step 2 can produce, so no ordering of the
 * documented steps ends green. What actually happened instead was a REMEMBERED
 * extra `publish.sh` after the close — the unwritten step that goes wrong at 3am,
 * and did on T-0153/PR #318.
 *
 * So the writer of the file maintains its mirror. Deliberately narrow:
 *  - it copies when this tool actually rewrote tickets.json, OR when the mirror is
 *    ABSENT. Not on every invocation: a mirror that somebody else made stale must
 *    still fail the gate — the acceptance clause says so in as many words — and a
 *    blanket refresh would quietly launder exactly that. The absent case is T-0937
 *    and it does not weaken anything, because an absent file is not a stale one:
 *    both this file and its mirror are untracked now, so a fresh clone starts with
 *    NEITHER, and "only on a rewrite" would leave the mirror missing on any clone
 *    that happened to rebuild the source first.
 *  - it never creates the mirror directory. An unpublished checkout stays
 *    unpublished; `publish.sh` is what decides the mirror exists.
 *  - `check` pins the copy line in publish.sh, below, so the destination cannot
 *    drift into two disagreeing copies of one fact.
 */
const MIRROR = path.resolve(ROOT, '../../site/4d/tickets.json');
/** The line in publish.sh this mirror is the twin of. `check` asserts it survives. */
const PUBLISH_SH = path.join(ROOT, 'tools/publish.sh');
const PUBLISH_PIN = 'cp -f tickets/tickets.json "$SITE/tickets.json"';

/** The day the ledger began stamping the finishing instant. Tickets closed on or
 *  after it must carry `closed_at`; everything older is left as it was recorded. */
const CLOSED_AT_SINCE = '2026-09-04';

/** This repository on GitHub — the board links its PRs, and `inflight` its pulls page. */
const REPO = 'kevinrhaas/chicago';
const REPO_URL = `https://github.com/${REPO}`;
// THE PROJECT MOVED REPOSITORIES ON 2026-09-23 (it was a tenant of kevinrhaas/custom).
// Every `pr:` a ticket recorded before then is a kevinrhaas/custom pull request, and
// the numbers restart here — so a pre-move ticket's receipt must keep pointing at the
// repository that actually holds it, or #1630 would link to some unrelated new PR.
const LEGACY_REPO_URL = 'https://github.com/kevinrhaas/custom';
const MOVED_AT = '2026-09-23T00:00:00Z';
export function prUrl(t) {
  const legacy = t.closed_at ? t.closed_at < MOVED_AT : (t.closed ? t.closed < MOVED_AT.slice(0, 10) : false);
  return `${legacy ? LEGACY_REPO_URL : REPO_URL}/pull/${t.pr}`;
}

const STATES = ['open', 'claimed', 'review', 'done', 'blocked-owner', 'blocked-tech',
  'withdrawn', 'split'];
/**
 * EFFORT IS MEASURED IN RUNS, NOT IN POINTS.
 *
 * The owner asked on 2026-08-17 whether tickets should carry work points and be
 * split past a threshold. Points are a proxy; the thing they proxy for here is
 * concrete and already binding — **can ONE run take this from claim to a merged,
 * gated, visibly-changed dev?** A run has hard edges in this project: a ~150-min
 * budget, a 10-minute per-command ceiling that the desktop smoke does not fit
 * inside, and the bake boundary (no Blender on the improve runner). So the unit
 * is the run, and the test is the acceptance clause: **if a ticket needs more
 * than one demonstration to be done, it is more than one ticket.**
 *
 * The evidence it was needed: on its first run under this queue the loop took
 * T-0001 (walkable bridges), shipped only the walker-deck half, titled the PR
 * "T-0001(1/2)" and left the ticket `claimed` — it had to invent a notation
 * because the system could not say "this is two runs".
 */
const EFFORT = {
  XS: 'part of a run',
  S: 'one run',
  M: 'one run, tight — or one run plus a bake',
  L: 'MORE THAN ONE RUN — must be split before it can be claimed',
};
// PAPERS: the newspaper-corpus epic — extraction from the 1833-1835 Democrat
// and American transcriptions, and the documented businesses/residents seeded
// from them. Registered 2026-08-28 with the epic's nine founding tickets
// (T-0256..T-0264), on the owner's instruction.
const EPICS = ['RENDERING', 'TOWN', 'GROUND', 'FLORA', 'PIPELINE', 'META', 'PAPERS', 'SOUTH_TIME'];
const BY = ['owner', 'loop', 'steward'];
// Workable = an agent may take it off the queue. `claimed`/`review` stay in the
// queue so a crashed run's ticket is still visible in priority order rather
// than vanishing into a state nobody lists.
const WORKABLE = ['open', 'claimed', 'review'];

/* ---------------------------------------------------------------- parsing */

function parseTicket(file) {
  const src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(src);
  if (!m) return { file, error: 'no front-matter fence' };
  const t = { file, body: src.slice(m[0].length) };
  for (const line of m[1].split('\n')) {
    if (!line.trim()) continue;
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!kv) return { file, error: `unparseable front-matter line: "${line}"` };
    const v = kv[2].trim();
    t[kv[1]] = v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v;
  }
  return t;
}

/** Every ticket file: flat in DIR (the embedded layout) and in the folders of 250
 *  (`T-0000-0249/`, … — the tickets repo's layout). Both are read, so a clone
 *  mid-migration still sees everything. */
function ticketFiles() {
  if (!existsSync(DIR)) return [];
  const out = [];
  for (const e of readdirSync(DIR, { withFileTypes: true })) {
    if (e.isFile() && /^T-\d{4}.*\.md$/.test(e.name)) out.push(path.join(DIR, e.name));
    else if (e.isDirectory() && /^T-\d{4}-\d{4}$/.test(e.name)) {
      for (const f of readdirSync(path.join(DIR, e.name))) {
        if (/^T-\d{4}.*\.md$/.test(f)) out.push(path.join(DIR, e.name, f));
      }
    }
  }
  return out.sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

function loadAll() {
  return ticketFiles().map((f) => parseTicket(f));
}

function writeTicket(t) {
  const keys = ['id', 'title', 'state', 'epic', 'requested_by', 'seen', 'effort',
    'legacy_id', 'parent', 'opened', 'closed', 'pr', 'claimed_by', 'blocked_on', 'needs_bake',
    // Appended, never inserted: a ticket file written by an older checkout is
    // still valid, and these two are read as null when absent.
    'closed_at', 'claimed_run',
    // …and these for the tickets repository (2026-09-23): when a claim was taken (so a
    // dead run's claim can be stolen by age), and an owner decision the ticket is
    // waiting on (`ask`) — `pending` until answered, then the chosen option's key.
    'claimed_at', 'decision', 'decision_answer'];
  // OPTIONAL KEYS, written only when they carry a value, so a ticket that has never had
  // one is byte-for-byte what it was. `house` is read by `houseOf` (an explicit house
  // wins over the title) and was dropped by every rewrite until it was listed here;
  // `group` is the set of tickets one run claimed to ship in one PR (T-2938) — a reader
  // that has never heard of it simply ignores it.
  const optional = ['house', 'group'].filter((k) => t[k] !== null && t[k] !== undefined && t[k] !== '');
  const fm = [...keys, ...optional].map((k) => `${k}: ${t[k] ?? 'null'}`).join('\n');
  writeFileSync(t.file, `---\n${fm}\n---\n${t.body ?? ''}`);
}

function today() {
  // Central Time, the project's clock (AGENTS.md).
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
}

/** The instant, in UTC. `closed` is the Central Time DAY a ticket finished, which
 *  is what a person reads; `closed_at` is the instant, which is what an ordering
 *  needs. Two tickets closed on the same day were closed in an order, and before
 *  this existed the board had to fall back on ticket id — so the newest work
 *  read as if it had been done alphabetically. */
function nowIso() { return new Date().toISOString(); }

/** The project's clock, spelled the way the board and the changelog spell it. */
function ctFmt(d) {
  return new Date(d).toLocaleString('en-US', { timeZone: 'America/Chicago',
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** The Actions run that is executing this command, when there is one. A steward
 *  run's Bash calls inherit the step environment, so a claim made by the loop can
 *  say WHICH run holds the ticket — the thing `claimed_by`'s timestamp could never
 *  answer. A claim made by hand gets null, honestly. */
function runUrl() {
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: id } = process.env;
  return server && repo && id ? `${server}/${repo}/actions/runs/${id}` : null;
}

function slugOf(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
}

const git = (args) => execFileSync('git', args, {
  cwd: ROOT, encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'ignore'],
});

/** The branch this checkout is on, or '' when detached or there is no git. */
function currentBranch() {
  try { return git(['rev-parse', '--abbrev-ref', 'HEAD']).trim(); } catch { return ''; }
}

/**
 * Every branch head on the remote, read ONCE per process — `inflight` asks about
 * a hundred tickets and one `ls-remote` answers all of them. `main` and `dev` are
 * never work-in-progress, so they never appear.
 *
 * Failure returns [] on purpose: these callers stand between a run and its work,
 * and a network blip must never be able to stop one.
 */
let branchCache = null;
function remoteBranches() {
  if (branchCache) return branchCache;
  try {
    branchCache = git(['ls-remote', '--heads', 'origin'])
      .split('\n')
      .map((l) => {
        const [sha, ref] = l.split('\t');
        return { name: ref?.split('refs/heads/')[1]?.trim(), sha: sha?.trim() };
      })
      .filter((b) => b.name && b.name !== 'main' && b.name !== 'dev');
  } catch {
    branchCache = [];
  }
  return branchCache;
}

/**
 * THE HIGHEST TICKET NUMBER ANYWHERE — this tree, plus every ticket sitting on a
 * branch that has not merged yet.
 *
 * Ids used to be `max + 1` over the LOCAL tickets directory, which only ever holds
 * what has merged. Two branches opened the same afternoon therefore both computed
 * the same next number, and `check` refused the second one at the merge. That
 * happened THREE TIMES in two days (T-0084, T-0111, T-0116), and each time the
 * repair cost a rebase — and, until `restamp` was fixed alongside this, the
 * renumbered ticket also lost its place in the owner's queue.
 *
 * So look where the in-flight numbers actually are: the tickets directory of every
 * `steward/*` branch on the remote. One `ls-tree` per branch, no checkout, no
 * fetch of file contents — the FILENAMES carry the ids.
 *
 * Best-effort, like everything else here that touches the network: no git, no
 * remote, or a stale clone just means the old local-only answer, never a refusal
 * to create a ticket. It narrows the window; `check` still closes it.
 */
function remoteIdMax() {
  try {
    // Refresh the steward refs so a branch pushed minutes ago is visible. Cheap:
    // these branches are a few commits off dev and share nearly all their objects.
    try {
      git(['fetch', '--quiet', '--prune', 'origin', '+refs/heads/*:refs/remotes/origin/*']);
    } catch { /* offline, or no such refspec — fall through to whatever is cached */ }
    // EVERY origin ref, not just `steward/*`. This scanned `refs/remotes/origin/steward`
    // alone until 2026-09-04, which left two holes that both bit on the same day:
    //
    //   - `origin/dev` ITSELF was never read. A clone whose local tickets/ is behind dev
    //     — any branch cut before a merge landed — would take its own stale local max.
    //   - The fleet has more than one branch convention. Web sessions push `claude/*`;
    //     T-0672 was minted twice in one afternoon because PR #765 held it on
    //     `claude/research-output-data-updates-cst1d5`, which this scan could not see.
    //     `agent/*` exists too. A prefix allowlist is a bug waiting for the next prefix.
    //
    // Measured before widening it, because the whole point is that this runs on every
    // `new`: 410 refs scanned in 1.4 s, 499 in 1.6 s, and the incremental fetch is if
    // anything faster unfiltered. The old narrowness bought nothing.
    const refs = git(['for-each-ref', '--format=%(refname)', 'refs/remotes/origin'])
      .split('\n').map((s) => s.trim()).filter(Boolean);
    // `<ref>:<path>` resolves against the CWD, not the top of the tree — from
    // `chicago/4d` a path of `chicago/4d/tickets` silently reads as
    // `chicago/4d/chicago/4d/tickets` and returns EMPTY WITH EXIT 0, which is how
    // this scan first shipped finding nothing at all and quietly handing back the
    // old local-only answer. So ask git where the top is and read from there.
    const top = git(['rev-parse', '--show-toplevel']).trim();
    const dir = `${git(['rev-parse', '--show-prefix']).trim()}tickets`;
    let max = 0;
    for (const ref of refs) {
      let names = '';
      try {
        names = execFileSync('git', ['ls-tree', '--name-only', `${ref}:${dir}`], {
          cwd: top, encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'ignore'],
        });
      } catch { continue; }        // a branch from before the queue existed
      for (const m of names.matchAll(/^T-(\d{4})-/gm)) max = Math.max(max, Number(m[1]));
    }
    return max;
  } catch {
    return 0;
  }
}

/** The next free id, counting merged tickets AND every branch still in flight. */
function nextIdNum(tickets) {
  const local = Math.max(0, ...tickets.map((t) => Number(/^T-(\d{4})$/.exec(t.id ?? '')?.[1] ?? 0)));
  return Math.max(local, remoteIdMax()) + 1;
}

const idOf = (n) => `T-${String(n).padStart(4, '0')}`;

/**
 * How many hours since this branch was last pushed to, or null if unknowable.
 *
 * NOT ancestry. Everything here squash-merges, so a merged branch's head is never
 * an ancestor of `dev` and `merge-base --is-ancestor` answers "unmerged" for every
 * branch that ever landed — a confidently wrong signal, which is worse than none.
 * Age is the honest one: a steward run lasts under two hours, so a branch whose tip
 * is a day old is not a run at work, whatever its ticket says.
 *
 * Reads the commit only if it is already in this clone (it is, for anything fetched);
 * no network, and null when the object is absent.
 */
function branchAgeHours(sha) {
  if (!sha) return null;
  try {
    const ts = Number(git(['log', '-1', '--format=%ct', sha]).trim());
    return Number.isFinite(ts) ? (Date.now() / 1000 - ts) / 3600 : null;
  } catch {
    return null;
  }
}

/** A run lasts ~1 hour; nothing older than this is one, whatever else is true. */
const RUN_HOURS = 3;

/**
 * IS THIS MARKER A DEAD RUN'S? — the ONE definition, for a claim and a lap lock alike
 * (T-2929). A marker whose age is KNOWN and past RUN_HOURS is dead: `claim` and `lap`
 * steal it, `claims --sweep` deletes it, and nothing waits on it. A marker of UNKNOWN
 * age is NOT dead — `takeMarker` has never stolen one and `inflight` has always called
 * it held, because an age that could not be read is exactly the case that hid #442's
 * lap (T-1721). Four call sites spelled this out by hand before T-2929 brought the
 * server lap and merge-ready to read the same lock; a fifth copy, in bash, is how two
 * readers of one lock come to disagree about who holds it, so the steward scripts ask
 * `lap <N> --status` instead of re-deriving it.
 */
const markerDead = (ageHours) => ageHours !== null && ageHours > RUN_HOURS;

/**
 * IS SOMEBODY ON THIS BRANCH RIGHT NOW? — `live` / `held` / `cold` (T-0852).
 *
 * Branch AGE was the whole answer until now, and it has a blind spot the lane pays
 * for. A run claims, pushes its claim commit, and then READS for four hours; at the
 * three-hour mark its branch drops out of the hot list and `inflight` files it under
 * "finished tickets, or branches older than a run". Both halves of that heading are
 * false about it — it is neither finished nor litter — and it drops out at exactly
 * the moment duplicating it is most expensive. Cohort 14 (T-0509) was read twice on
 * 2026-09-05 by two runs that could not see each other; the two ledgers disagreed on
 * 36 of the 76 people and T-0816 had to adjudicate every one of them.
 *
 * So age is no longer the only witness. TWO others answer together, and it takes
 * both — the first draft of this took only the ticket file and was too loud to use:
 *
 *   - the ticket FILE says `claimed` or `review`. Necessary, not sufficient. T-0987
 *     is worked one stretch per run and is `claimed` on `dev` permanently by design,
 *     so the file alone reported all SEVEN of its long-merged branches as in flight.
 *   - a CLAIM LOCK for that ticket stands on the remote. `claim/t-nnnn` is taken in
 *     the same breath as the claim and released by `ticket.mjs done`, so it is alive
 *     for exactly as long as the run is — however many hours that run spends reading.
 *     It costs nothing to ask: `remoteBranches` already lists every head, this one
 *     included, in the one `ls-remote` this command was already making.
 *
 * `held` rather than `live`, and the distinction is the honest part. T-0802's blind
 * spot runs the other way: a run that dies between its merge and `ticket.mjs done`
 * leaves the ticket `claimed` behind a genuinely cold branch — T-0429 sat that way
 * for five days and cost a 116-file rebuild. If an old claim simply became `live`
 * this command would hide that one forever. `held` reports the branch as in flight,
 * prints its age, and says in one line that a claim outliving a run is either a long
 * read or a dead one and the PR list decides which. `cold` keeps exactly the meaning
 * it always had.
 *
 * Offline, and deliberately: `landed` is where the PR question is asked, and these
 * callers stand between a run and its work.
 */
/**
 * AND A FOURTH READING, `recoverable`, WHICH THIS FUNCTION DELIBERATELY CANNOT GIVE.
 *
 * T-1155, 2026-09-17. A steward run claimed the ticket, wrote the whole fix, pushed it,
 * and was CANCELLED at its timeout cap before it opened a pull request. Salvage pushed
 * the branch, so the work was on the remote and complete; nothing else knew. The claim
 * lock went stale at three hours, a second run stole it, and rebuilt the same 71-file
 * fix from scratch. Held against the three readings above, that branch is `cold` — an
 * unclaimed branch older than a run — which is the heading that says "finished, or
 * litter". It was neither, and it is the second time this exact sentence has had to be
 * written (see T-0429 above, whose branch really was litter).
 *
 * The two cases are IDENTICAL offline: unfinished ticket, old branch, no lock. What
 * separates them is whether the work already landed, and only the PR list knows that.
 * So `recoverable` is decided in the `inflight` command, where `collectLanded` has just
 * answered, and never here — this function stays offline, pure, and unable to stop a
 * run that has no network.
 */

// ---------------------------------------------------------------------------
// TRIPWIRES: committed files that record a ticket TOGETHER WITH its state (T-1548)
// ---------------------------------------------------------------------------
//
// Several tools embed the state of a ticket they point FORWARD at, deliberately, so
// that the day it lands the pointer goes red rather than quietly stale.
// data/research/spend_rulings.json says it in its own _doc: "a hand-off is not a
// spend: it names the open ticket whose field owns the finding, and that ticket
// closing turns this file red, which is the point."
//
// They work. What was missing is that nobody is told at the moment it matters.
// MEASURED — three times in the week to 2026-09-24, each turning `dev` red for
// whoever came next:
//
//   T-1507 closed as #7   -> spend_trade_premises.HANDED_TICKET still named it
//   T-1540 closed as #25  -> measure_west_grid_migration.OWNS_THE_MOVE still named it
//   T-1299 closed as #26  -> spend_rulings' dated-role handoff still named it
//
// Every one was found hours later by a different run, from a red gate, and cost a
// whole PR to re-point. The information needed to prevent it is present at
// `done` time and is simply not looked at.
//
// So it is looked at here. This is NOT a heuristic over prose: a ticket id merely
// MENTIONED in a note is ignored, and so is the `TICKET = "T-NNNN"` provenance
// constant every tool carries. The only thing reported is a committed file that
// records this ticket id ALONGSIDE A STATE which closing it would falsify — either
// as `{"T-NNNN": "open"}`, the shape the derived traces write, or as the `ticket`
// of a ruling whose disposition asserts the work is still live.
const LIVE_DISPOSITIONS = ['unresolved'];
const TICKET_KEYS = ['ticket', 'owning_ticket', 'unresolved_ticket'];

function _scanJsonForTicket(value, id, out, where) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => _scanJsonForTicket(v, id, out, `${where}[${i}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    // shape (a) — a ticket id used as a KEY, with its state as the value
    if (k === id && typeof v === 'string' && STATES.includes(v)) {
      out.push({ where: `${where}/${k}`, records: v, shape: 'state' });
    }
    // shape (b) — a ruling that names this ticket as the live owner of a finding
    if (TICKET_KEYS.includes(k) && v === id) {
      const disp = value.disposition;
      if (typeof disp === 'string' && LIVE_DISPOSITIONS.includes(disp)) {
        out.push({ where, records: `disposition: ${disp}`, shape: 'handoff' });
      }
    }
    _scanJsonForTicket(v, id, out, `${where}/${k}`);
  }
}

function tripwiresNaming(id) {
  const hits = [];
  const roots = ['data', 'docs'];
  const files = [];
  for (const r of roots) {
    const base = path.join(ROOT, r);
    if (!existsSync(base)) continue;
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) { walk(full); continue; }
        if (e.name.endsWith('.json') || e.name.endsWith('.json.gz')) files.push(full);
      }
    };
    try { walk(base); } catch { /* unreadable tree is not this check's business */ }
  }
  for (const f of files) {
    let text;
    try {
      text = f.endsWith('.gz')
        ? zlib.gunzipSync(readFileSync(f)).toString('utf8')
        : readFileSync(f, 'utf8');
    } catch { continue; }
    if (!text.includes(id)) continue;            // cheap reject before parsing
    let parsed;
    try { parsed = JSON.parse(text); } catch { continue; }
    const out = [];
    _scanJsonForTicket(parsed, id, out, '');
    for (const o of out) hits.push({ file: path.relative(ROOT, f), ...o });
  }
  return hits;
}

function tripwireSelfTest() {
  // The scanner is a gate, so it is proved by breaking it. Fixtures only — nothing
  // here reads the repository, so the assertions cannot drift with the data.
  let fired = 0;
  const check = (name, cond) => {
    if (!cond) { console.error(`  self-test | FAIL  ${name}`); process.exitCode = 1; }
    else { console.error(`  self-test | ok    ${name}`); fired += 1; }
  };
  const scan = (doc, id) => { const out = []; _scanJsonForTicket(doc, id, out, ''); return out; };

  // (a) the derived-trace shape: a ticket id as a KEY, its state as the value
  check('a trace recording {T-0001: open} is caught',
    scan({ precondition: { owns_it_now: { 'T-0001': 'open' } } }, 'T-0001').length === 1);

  // and the same file once the state agrees with where the ticket is going is NOT a
  // tripwire — that is the file already re-pointed, which must not block the close
  check('the same trace recording `done` does not fire when closing to done',
    scan({ a: { 'T-0001': 'done' } }, 'T-0001')
      .filter((h) => h.records !== 'done').length === 0);

  // (b) the handoff shape: a ruling naming this ticket while asserting live work
  check('a ruling with disposition unresolved naming the ticket is caught',
    scan({ rules: { r: { disposition: 'unresolved', ticket: 'T-0002' } } }, 'T-0002')
      .some((h) => h.shape === 'handoff'));
  check('the same ruling settled (disposition refused) is not caught',
    scan({ rules: { r: { disposition: 'refused', ticket: 'T-0002' } } }, 'T-0002')
      .some((h) => h.shape === 'handoff') === false);

  // THE TWO FALSE POSITIVES THIS MUST NEVER HAVE, because either one would make the
  // check noise and noise gets bypassed.
  check('a ticket merely NAMED in prose is ignored',
    scan({ note: 'carried here from T-0003, by tools/x.py' }, 'T-0003').length === 0);
  check('the TICKET = provenance constant shape is ignored',
    scan({ ticket: 'T-0004' }, 'T-0004').length === 0);   // no liveness disposition beside it

  // and a state word that is not a real state is not a state
  check('a value that is not a ticket state is ignored',
    scan({ a: { 'T-0005': 'sometime' } }, 'T-0005').length === 0);

  console.error(`  self-test | ${fired} assertion(s) fired`);
  return process.exitCode ? 1 : 0;
}

/**
 * THE IMAGE GATE (T-2368). Owner, 2026-10-11: a building with a photograph or a drawing of
 * it is built until it "look[s] exactly perfectly like the image or drawing", and "you don't
 * wrap the case until it matches the photo". A ticket whose body has an `## Image gate`
 * section naming structure ids does not close (`done`, which sets `review`) until each of
 * them matches every reference view committed for it — see tools/image_gate.mjs and
 * data/reference_views/README.md. Nothing else is refused: an edit never needs a photo.
 */
function refuseIfImageGateOpen(t, all = [], closing = [t]) {
  for (const g of [t, ...gatedAncestorsClosedBy(t, all, closing)]) refuseIfOneGateOpen(t, g);
}

/**
 * A SPLIT PARENT'S GATE IS CLOSED BY ITS LAST PIECE (owner, 2026-10-28). `split` closes the
 * parent without asking the gate, and the pieces it mints carry no `## Image gate` section,
 * so on 1729 Prairie T-1881 split into five pieces and T-1934 into seven, every piece
 * closed, and the house's three match records still said `differs`. The owner found it
 * "still way off from a photographic match". So the gate a split parent carries is asked
 * when its LAST live piece closes: every split ancestor with an `## Image gate` section,
 * none of whose other pieces is still open, claimed or blocked (a piece in `review` already
 * passed its own `done`). Earlier pieces close on their own slice, as before.
 */
function gatedAncestorsClosedBy(t, all, closing) {
  const closingIds = new Set(closing.map((c) => c.id));
  const LIVE = ['open', 'claimed', 'blocked-owner', 'blocked-tech'];
  const leavesUnder = (id) => all.filter((k) => k.parent === id)
    .flatMap((k) => (k.state === 'split' ? leavesUnder(k.id) : [k]));
  const out = [];
  const seen = new Set();
  for (let p = all.find((k) => k.id === t.parent); p && p.state === 'split' && !seen.has(p.id);
    p = all.find((k) => k.id === p.parent)) {
    seen.add(p.id);
    if (!/^## Image gate/m.test(p.body || '')) continue;
    const live = leavesUnder(p.id).filter((k) => !closingIds.has(k.id) && LIVE.includes(k.state));
    if (!live.length) out.push(p);
  }
  return out;
}

function refuseIfOneGateOpen(t, g) {
  if (!/^## Image gate/m.test(g.body || '')) return;
  // run, not imported: the self-tests copy this file alone into a sandbox
  const gate = path.join(HERE, 'image_gate.mjs');
  const r = existsSync(gate)
    ? spawnSync(process.execPath, [gate, '--ticket', g.file], { encoding: 'utf8' })
    : { status: 1, stdout: `${gate} is missing, so the image gate cannot be read\n` };
  if (r.status === 0) return;
  if (g !== t) {
    console.error(`\n${t.id} IS THE LAST OPEN PIECE OF ${g.id}, WHICH WAS SPLIT, AND ${g.id}'S BUILDING`
      + ` DOES NOT YET MATCH ITS PICTURES (the image gate, inherited).\n`);
  } else {
    console.error(`\n${t.id} IS NOT FINISHED: ITS BUILDING DOES NOT YET MATCH ITS PICTURES (the image gate).\n`);
  }
  for (const w of String(r.stdout || r.stderr || '').trim().split('\n')) console.error(`  ${w}`);
  console.error(`\nRender each view from its camera (node tools/photo_match.mjs data/reference_views/<id>/<view>.json),`);
  console.error(`fix what differs, and set the match record's verdict to "matches" with nothing open.`);
  console.error(`A picture that is wrong about the building is argued in the ticket and passed with:`);
  console.error(`      node tools/ticket.mjs done ${t.id} --pr N --anyway --why "<reason>"\n`);
  process.exit(1);
}

function refuseIfATripwireNamesIt(t, becoming) {
  const hits = tripwiresNaming(t.id);
  const live = hits.filter((h) => h.shape === 'handoff' || h.records !== becoming);
  if (!live.length) return;
  console.error(`\nA COMMITTED FILE STILL RECORDS ${t.id} AS LIVE WORK.`);
  console.error(`Closing it makes that file stale, and the gate goes red for whoever`);
  console.error(`merges next — this has happened three times (T-1507, T-1540, T-1299).\n`);
  for (const h of live) {
    console.error(`  ${h.file}`);
    console.error(`      ${h.where || '(root)'} records ${h.records}`);
  }
  console.error(`\nRe-point each of them at live work IN THIS PR, re-derive with the tool`);
  console.error(`that owns the file, and run this again. If the pointer is genuinely`);
  console.error(`finished with, say so:`);
  console.error(`      node tools/ticket.mjs done ${t.id} --pr N --anyway --why "<reason>"\n`);
  process.exit(1);
}

/**
 * AND THE OTHER HALF OF THE SAME QUESTION: WHAT THIS CLOSE STRANDS ABOVE IT (T-1581).
 *
 * `refuseIfATripwireNamesIt` matches the closing ticket's OWN id, and all three of the
 * closes that turned `dev` red on 2026-09-25 stranded an ANCESTOR instead: a pointer
 * named a `split` parent, which is live exactly while some descendant of it is, and
 * this close took the last one. #40 (T-1448) left twelve resident cohort units on
 * T-1189 two levels up and cost 2.5 hours of red; #43 (T-1560) ended the re-family
 * programme on T-1556 while T-1564 stood open under the split T-1559; #49 (T-1523)
 * would have left 272 landholding units on T-1198 had a person not read a NOTE.
 *
 * The walk and the scan are `tools/ticket_liveness.py` — the same relation the research
 * ledger's `split_live` and the order book's work-order gate read, which is the point
 * of putting it in one file. It is asked HERE, where the PR is open and the run is
 * still present, for the same reason T-1548's scanner is: after the merge the red is
 * dev's and no diff owns it.
 *
 * A CHECK THAT COULD NOT RUN IS NOT A CHECK THAT PASSED. No python3, no ledger, a
 * crash — each SAYS SO and lets the close through, because refusing every close on
 * this runner's package list is worse than the fault it guards. `--anyway --why` is
 * the deliberate override, as it is everywhere else here.
 */
// A GROUP IS ASKED AS ONE CLOSE (T-2938). Two pieces of one split, each closed alone,
// each leave the other live and strand nothing — closed together in one PR they can
// take the parent's last live descendant. So `done A B` passes every member at once,
// which ticket_liveness.py's repeatable --closing already reads as one close.
function refuseIfClosingStrandsAnAncestor(t) {
  const ts = Array.isArray(t) ? t : [t];
  const ids = ts.map((x) => x.id).join(' ');
  const tool = path.join(ROOT, 'tools', 'ticket_liveness.py');
  if (!existsSync(tool)) return;
  const r = spawnSync('python3', [tool, ...ts.flatMap((x) => ['--closing', x.id]), '--root', ROOT],
    { cwd: ROOT, encoding: 'utf8', env: { ...process.env, CHICAGO_TICKETS_DIR: DIR } });
  if (r.error || r.status === null) {
    console.error(`  note: the strand check did not run (${r.error?.message ?? 'no exit status'})`);
    console.error('        — NOT a pass; run it by hand before you merge:');
    console.error(`        python3 tools/ticket_liveness.py ${ts.map((x) => `--closing ${x.id}`).join(' ')}`);
    return;
  }
  if (r.status === 0) return;
  process.stderr.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  console.error(`If the ancestor is genuinely finished with, say so and it is written`);
  console.error(`into the ticket:`);
  console.error(`      node tools/ticket.mjs done ${ids} --pr N --anyway --why "<reason>"\n`);
  process.exit(1);
}

const HELD_STATES = ['claimed', 'review'];
function inflightState(state, ageHours, locked = false) {
  if (['done', 'withdrawn', 'split'].includes(state)) return 'cold';
  if (ageHours === null || ageHours <= RUN_HOURS) return 'live';
  return locked && HELD_STATES.includes(state) ? 'held' : 'cold';
}

/** Which tickets have a claim marker standing on the remote, out of one branch list. */
function lockedIds(branches) {
  const held = new Set();
  for (const b of branches) {
    if (!isClaimMarker(b.name)) continue;
    const n = /t-?0*(\d+)/i.exec(b.name)?.[1];
    if (n) held.add(idOf(Number(n)));
  }
  return held;
}

/** How old, in the words the reports use. */
const ageWords = (h) => (h === null ? '' : h < 1 ? `${Math.round(h * 60)}m ago` : `${Math.round(h)}h ago`);

/**
 * Does this branch name carry this ticket's number?
 *
 * Branch names are not standardised — the same ticket has been worked on
 * `steward/t62-more-docks` and `steward/t-0062-more-docks` — so match the NUMBER
 * with its padding and its separator optional, and refuse to match a longer one
 * (T-0062 must not fire on `t-0620`).
 */
function branchCarries(branch, id) {
  const n = /^T-(\d+)$/.exec(id)?.[1];
  if (!n) return false;
  return new RegExp(`(?:^|[^0-9a-z])t-?0*${Number(n)}(?![0-9])`, 'i').test(branch);
}

/** A claim marker is not a work branch — see the claim lock below. */
const isClaimMarker = (name) => /^claim\//.test(name);

/**
 * NEITHER IS AN ID-MINT LEASE, and that one cried wolf on every ticket in the
 * queue (T-1666). `idlock/t-NNNN` is pushed by `reserveIdNum` at the moment a
 * number is MINTED — a parentless empty-tree commit reserving the id until the
 * ticket reaches `dev`, with no merge base and no PR — so every ticket in the
 * repository has one standing on the remote from the day it was filed. Measured
 * 2026-09-27: `claim T-1657` was refused with `idlock/t-1657` as its evidence,
 * and `inflight` listed the mint leases for T-1650..T-1653 as "branches on
 * unfinished tickets" beside the two branches that were real work.
 *
 * The harm is not the noise. The rival scan is the residual-race catcher — two
 * slices reaching for one ticket must not both win — and `--force` is its escape
 * for a stale claim or your own branch. A check that fires on EVERY ticket makes
 * `--force` the normal way to claim, and then the one case the check exists for,
 * a live sibling genuinely on the ticket, is no longer distinguishable from the
 * lease that is always there.
 *
 * Excluded HERE and not in `remoteBranches`, for the same reason claim markers
 * are: `claims` reads the leases out of that list to sweep them, so the list has
 * to keep carrying them. What changes is who reads them as work.
 */
const isIdLock = (name) => /^idlock\//.test(name);

/** Branches that look like somebody ELSE is already working this ticket.
 *  Claim markers are deliberately NOT counted here: the lock is the authority on
 *  a live claim and says who holds it and since when, so letting them fall
 *  through to this scan would only replace a precise message with a vague one. */
function remoteBranchesFor(id, state = 'open') {
  const here = currentBranch();
  return remoteBranches()
    .filter((b) => b.name !== here && !isClaimMarker(b.name) && !isIdLock(b.name)
      && branchCarries(b.name, id))
    .map((b) => {
      const age = branchAgeHours(b.sha);
      // The same three-way reading `inflight` uses, so the two commands cannot
      // disagree about the same branch. Before T-0852 this said "likely litter"
      // about every branch past the window — including the one belonging to a run
      // still reading sources on a ticket the files themselves call `claimed`.
      switch (inflightState(state, age, lockedIds(remoteBranches()).has(id))) {
        case 'held':
          return `${b.name}  (last pushed ${ageWords(age)}, and ${id}'s claim still stands on the remote — a long read or a dead run; the PR list decides)`;
        case 'cold':
          return `${b.name}  (last pushed ${ageWords(age)} — older than a run, likely litter)`;
        default:
          return b.name;
      }
    });
}

/* --------------------------------------------- did its PR already merge? (T-0802)

 * THE BLIND SPOT `inflight` IS HONEST ABOUT. Everything here squash-merges, so a
 * merged branch never becomes an ancestor of `dev` and git cannot be asked whether
 * work landed. `inflight` therefore sorts on branch AGE, and a ticket whose run died
 * between the merge and `ticket.mjs done` stays `claimed` with a COLD branch — which
 * reads as litter, not as done, and `claimed` with no PR is exactly the shape of
 * available work.
 *
 * T-0429 is the instance and it is costed. Its PR #597 merged to `dev` on
 * 2026-09-01T00:40:50Z; the run died before closing the ticket; five days later it was
 * still the topmost queue line carrying no PR, and `steward/t-0429-south-water-lasalle`
 * rebuilt the whole block — 116 files, 5,827 insertions, baked — on records that
 * already existed on `dev` under the same ids. tickets/README.md costs a recurrence at
 * about seventy minutes of loop time.
 *
 * The question that settles it is cheap and it is the same evidence a person uses:
 * for each ticket not in a terminal state, does a MERGED pull request name its id?
 *
 * THREE RULES, AND EACH IS A REFUSAL TO OVERREACH.
 *
 *  1. IT REPORTS, IT NEVER FAILS. The id in a PR title is a convention, not a
 *     contract. A gate that hard-fails on a naming convention blocks a run that did
 *     nothing wrong, so `landed` exits 0 with findings and check.sh does not call the
 *     network at all — what the gate runs is the offline self-test.
 *  2. EVIDENCE ONE WAY ONLY. A merged PR naming T-NNNN is strong evidence the work
 *     landed. Its ABSENCE proves nothing — a PR whose title omits its id is invisible
 *     here — so silence is never reported as a clean bill of health.
 *  3. NO NETWORK DEGRADES TO SILENCE, NEVER TO A FALSE ACCUSATION. `remoteBranches`
 *     is the precedent: these callers stand between a run and its work, and a blip
 *     must not be able to stop one, nor to invent a finding out of an empty answer.
 */

/**
 * WHICH TICKETS ARE ASKED ABOUT, and it is WORKABLE — not simply "not terminal".
 *
 * The harm is precise: a finished ticket left in the states that OFFER it as work.
 * `open`/`claimed`/`review` are exactly those states (they are what QUEUE.md and
 * `list --workable` carry), and T-0429 sat in one of them for five days looking
 * like the next thing to do.
 *
 * `blocked-owner` and `blocked-tech` are deliberately excluded even though they are
 * not terminal. A run BLOCKS a ticket in the merging PR, the same way it closes one
 * — so every blocked ticket in the repository is named by a merged PR, by design.
 * Reporting those would be a permanent false-positive class, and rule 3 says the
 * check does not get to manufacture findings. They are not offered as work either,
 * which is the harm this exists to stop.
 */
const asksAbout = (t) => WORKABLE.includes(t.state);

/**
 * The ids a PR TITLE claims to be the work of — read from the title's LEADING id run
 * ONLY, and that anchoring is the whole precision of this check.
 *
 * The convention in this repo is `T-NNNN: sentence`, or `T-0867/T-0868: sentence` when
 * one PR closes two. Everything else a title does with an id is ABOUT the ticket
 * rather than the work of it, and the first draft of this function — which matched an
 * id anywhere in the title's first clause — reported all three kinds as landed:
 *
 *   "Rank T-0727 under the drain band, and restore the band the queue driver stripped"
 *   "Pull T-0802 up into the blocking band, on the evidence that caught it"
 *   "File T-0968: a green deploy is not proof the site is reachable"
 *
 * Three queue-keeping PRs, three tickets that had not been touched, three accusations.
 * Prose after the colon is the same trap in the other direction — "T-0995: the shared
 * roll lines T-0992's spend leaves unsaid" is not a claim about T-0992. So the id must
 * START the title, and only ids joined to it by a separator a multi-ticket title uses
 * come with it. That is rule 3 enforced in a regex: a check that must never accuse
 * falsely reads the one position the convention actually reserves.
 */
function prTicketIds(title) {
  const out = [];
  let rest = String(title ?? '').trim();
  for (;;) {
    const m = /^T-?0*(\d{1,4})\b/i.exec(rest);
    if (!m) break;
    out.push(idOf(Number(m[1])));
    rest = rest.slice(m[0].length);
    const sep = /^\s*(?:[/,&+]|and\b)\s*/i.exec(rest);
    if (!sep) break;
    rest = rest.slice(sep[0].length);
  }
  return [...new Set(out)];
}

/**
 * A pull request cut down to the fields the joins actually read — six pages of whole
 * PR objects is tens of megabytes held for no reason.
 *
 * IT IS A NAMED FUNCTION AND NOT AN INLINE `.map` BECAUSE THE FIXTURES MUST GO THROUGH
 * IT TOO (T-1427). The projection used to drop `head.ref`, and `inflight`'s
 * "a branch that ever HAD a pull request was never invisible" guard reads exactly that
 * field — so against the live API the guard was an empty set and could never fire,
 * while `test_ticket_inflight.mjs` supplied `head.ref` in its own fixture rows and the
 * gate went green. A check dead in production and green in the gate is worse than no
 * check, and the cure is that the fixture and the API arrive by one road.
 *
 * `labels` is flattened to names, which is how `inflight` says `hold` out loud.
 *
 * `body`, `updated_at` and `html_url` joined it for T-1576, which reads the reason a
 * pull request is parked out of the body the run wrote it in. They are here and not
 * behind an option for the reason the whole function is here: a field the fixture has
 * and production does not is the T-1427 fault, and an option is just a slower way of
 * arranging one. The cost is bounded — `recentPulls` holds at most six pages, and a
 * body is a few kilobytes against the tens of megabytes of nested user/head/base/links
 * objects this projection was written to drop.
 */
function normalizePull(p) {
  return {
    number: p?.number, title: p?.title,
    state: p?.state ?? null,
    merged_at: p?.merged_at ?? null, created_at: p?.created_at ?? null,
    updated_at: p?.updated_at ?? null,
    html_url: p?.html_url ?? null,
    body: typeof p?.body === 'string' ? p.body : null,
    labels: Array.isArray(p?.labels)
      ? p.labels.map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean) : [],
    head: { ref: p?.head?.ref ?? null },
  };
}

/** A REST GET of a JSON ARRAY, unprojected, or null — the transport half of
 *  `restGet`. Split out for T-1576, which reads a pull request's comments: those are
 *  not pull requests and must not go through `normalizePull`, but they want the same
 *  two transports, the same timeout and the same refusal to read a rate-limit object
 *  as a page of zero results. */
function restGetArray(pathAndQuery) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  const attempts = [
    ['gh', ['api', '-H', 'Accept: application/vnd.github+json', pathAndQuery]],
    ['curl', ['-sS', '--max-time', '25', '-H', 'Accept: application/vnd.github+json',
      ...(token ? ['-H', `Authorization: Bearer ${token}`] : []),
      `https://api.github.com/${pathAndQuery}`]],
  ];
  for (const [bin, argv] of attempts) {
    // maxBuffer is EXPLICIT and large because the default is 1 MB and a page of a
    // hundred pull requests is several: spawnSync answers ENOBUFS, which arrives
    // here indistinguishable from "no network" and made the very first run of this
    // check report a false silence.
    const r = spawnSync(bin, argv, { encoding: 'utf8', timeout: 30_000, maxBuffer: 64 * 1024 * 1024 });
    if (r.error || r.status !== 0 || !r.stdout) continue;
    try {
      const body = JSON.parse(r.stdout);
      // A rate-limit answer is a well-formed OBJECT, not the array we asked for.
      // Treating it as zero results would report "nothing landed" from a refusal.
      if (!Array.isArray(body)) continue;
      return body;
    } catch { /* not JSON — try the next transport */ }
  }
  return null;
}

/** A page of pull requests, projected — `gh api` if the runner has it authenticated,
 *  else plain `curl`. REST only: the GraphQL bucket is a separate hourly quota the
 *  fleet exhausts, and `gh pr`/`gh issue` spend it.
 *
 *  THE PROJECTION IS THE POINT and is why this wrapper exists rather than callers
 *  mapping for themselves — see `normalizePull` on T-1427. */
function restGet(pathAndQuery) {
  const body = restGetArray(pathAndQuery);
  return body === null ? null : body.map(normalizePull);
}

/**
 * Pull requests, OPEN AND CLOSED, newest-created first, far enough back to cover the
 * oldest ticket we are asking about.
 *
 * It asked for `state=closed` until T-1427, and the open half is the half that stops a
 * run from rebuilding work: PR #1533 was open on `steward/t-1191-north-corridors` and
 * deliberately labelled `hold`, and `inflight` — unable to see it — printed the branch
 * under "carrying work NOBODY CAN SEE ... no PR ever carried this branch". The reading
 * that exists to prevent a duplicate rebuild was inviting one, at the owner's own parked
 * work. `landedFindings` filters on `merged_at`, so the merged-PR reconciliation is
 * unchanged by the wider ask.
 *
 * Paging is bounded two ways: it stops once a page's oldest `created_at` predates
 * every ticket in question (no PR can name a ticket that did not exist yet), and it
 * stops at `maxPages` regardless. The horizon it reached is REPORTED, because a
 * ticket older than the horizon is one this check did not actually cover, and rule 2
 * says we do not get to call that clean.
 */
function recentPulls({ since = null, maxPages = 6, perPage = 100 } = {}) {
  const pulls = [];
  let pages = 0;
  let horizon = null;
  for (let page = 1; page <= maxPages; page += 1) {
    const batch = restGet(`repos/${REPO}/pulls?state=all&sort=created`
      + `&direction=desc&per_page=${perPage}&page=${page}`);
    if (batch === null) return { ok: pages > 0, pulls, pages, horizon, truncated: true };
    pages += 1;
    pulls.push(...batch);
    const oldest = batch.map((p) => p.created_at).filter(Boolean).sort()[0] ?? null;
    if (oldest && (!horizon || oldest < horizon)) horizon = oldest;
    if (batch.length < perPage) return { ok: true, pulls, pages, horizon, truncated: false };
    if (since && horizon && horizon < since) return { ok: true, pulls, pages, horizon, truncated: false };
  }
  return { ok: true, pulls, pages, horizon, truncated: true };
}

/**
 * The join, and it is a pure function of (tickets, pulls) so that the gate can run it
 * on a constructed case with no network — which is the only honest way to demonstrate
 * a check whose correct answer against today's `dev` is "nothing".
 */
function landedFindings(tickets, pulls) {
  const merged = (pulls ?? []).filter((p) => p && p.merged_at);
  const byId = new Map();
  for (const p of merged) {
    for (const id of prTicketIds(p.title)) {
      const prev = byId.get(id);
      // The EARLIEST merge is the one that landed the work; later ones are follow-ups.
      if (!prev || String(p.merged_at) < String(prev.merged_at)) byId.set(id, p);
    }
  }
  return tickets
    .filter((t) => t.id && asksAbout(t) && byId.has(t.id))
    .map((t) => ({ t, pr: byId.get(t.id) }))
    .sort((a, b) => String(a.pr.merged_at).localeCompare(String(b.pr.merged_at)));
}

/** How far back the read actually reached — a ticket opened before the horizon was
 *  NOT covered, and rule 2 forbids calling that clean. */
function coverage(fetched, since) {
  if (fetched.pages === 0) return 'Read from a fixture, not from the API.';
  const day = (s) => String(s ?? '').slice(0, 10);
  const reach = fetched.horizon
    ? `back to ${day(fetched.horizon)}` : 'over an unknown range';
  const gap = fetched.truncated && since && fetched.horizon && day(fetched.horizon) > day(since)
    ? ` — which does NOT reach the oldest workable ticket (opened ${day(since)}), so anything older than the horizon is simply unexamined`
    : '';
  return `Read ${fetched.pages} page(s) of pull requests (open and closed), ${reach}${gap}.`;
}

/** Prints the report. Returns nothing and throws nothing: every caller is a run on
 *  its way to work, and this is the last thing that should be able to stop one. */
/**
 * THE PR QUESTION, ASKED ONCE AND ANSWERED AS DATA (not printed).
 *
 * `inflight` needs this answer BEFORE it prints, because a branch whose ticket no
 * merged PR names is a different animal from one whose work is already on `dev` —
 * see `recoverable` below. `reportLanded` then prints from the same collection
 * rather than asking GitHub twice.
 *
 * `ok` is the load-bearing field and it is NOT the same as an empty `found`: rule 2
 * of this command is that an empty answer from the API is never evidence, so a caller
 * that cannot tell must say so rather than conclude anything.
 */
function collectLanded(tickets, { fixture = null, maxPages = 6 } = {}) {
  const asked = tickets.filter((t) => t.id && asksAbout(t));
  const since = asked.map((t) => t.opened).filter(Boolean).sort()[0] ?? null;
  const fetched = fixture
    ? { ok: true, pulls: fixture.map(normalizePull), pages: 0, horizon: null, truncated: false }
    : recentPulls({ since, maxPages });
  return {
    ok: fetched.ok,
    found: fetched.ok ? landedFindings(asked, fetched.pulls) : [],
    pulls: fetched.ok ? (fetched.pulls ?? []) : [],
    fetched, since, asked,
  };
}

function reportLanded(tickets, { quiet = false, fixture = null, maxPages = 6, collected = null } = {}) {
  const gathered = collected ?? collectLanded(tickets, { fixture, maxPages });
  const { found, fetched, since, asked } = gathered;

  if (!fetched.ok) {
    if (!quiet) {
      console.log('MERGED-PR RECONCILIATION — no answer from the API (offline, unauthenticated,');
      console.log('or rate-limited). Reporting nothing: an empty answer is not evidence that');
      console.log('every claimed ticket is still unfinished.\n');
    }
    return gathered;
  }

  if (!found.length) {
    if (!quiet) {
      console.log(`MERGED-PR RECONCILIATION — nothing. None of the ${asked.length} workable `
        + `ticket(s) is named by a merged PR.`);
      console.log('That is not a clean bill of health: a PR whose title omits its id is');
      console.log('invisible here, so absence is silence, not proof.');
      console.log(coverage(fetched, since) + '\n');
    }
    return gathered;
  }

  console.log(`MERGED-PR RECONCILIATION — ${found.length} unfinished ticket(s) named by a MERGED PR:\n`);
  for (const { t, pr } of found) {
    console.log(`  ${t.id}  ${String(t.state).padEnd(9)} ${t.requested_by === 'owner' ? 'OWNER ' : '      '}${t.title}`);
    console.log(`          ↳ PR #${pr.number} merged ${pr.merged_at} — ${JSON.stringify(String(pr.title).slice(0, 90))}`);
    console.log(`          if that work is on dev, close it: node tools/ticket.mjs done ${t.id} --pr ${pr.number}\n`);
  }
  console.log('This REPORTS and never fails a gate. The id in a PR title is a convention,');
  console.log('not a contract, so a naming coincidence must not be able to stop a run —');
  console.log('read the PR before you close the ticket on it.');
  console.log(coverage(fetched, since) + '\n');
  return gathered;
}

/* ------------------------------------------------------- the claim lock */

/**
 * THE CLAIM IS A LOCK ON THE REMOTE, AND IT IS TAKEN AT CLAIM TIME.
 *
 * WHY THIS EXISTS (owner, 2026-09-11, asking "can you prevent duplicate claiming
 * going forward?" after six open PRs turned out to be six runs working tickets
 * another run had already finished — T-0990, T-1008, T-0867/T-0868, T-1026,
 * T-0424, T-1011, every one of them closed on `dev` by somebody else).
 *
 * `claim` writes `state: claimed` into a ticket FILE, and that file reaches `dev`
 * only when the PR merges — so until then every other run reads the ticket as
 * `open`. `remoteBranchesFor` above is the mitigation and it is the right idea,
 * but it can only see a branch that has been PUSHED, and a run does not push for
 * about an hour after it claims. Measured on the two duplicates that cost most:
 *
 *   T-1026  winner claimed 03:46, loser claimed 04:10 — 24 minutes later — and
 *           the winner's branch was not pushed until 05:27. A 1h41m window with
 *           nothing on the remote to see.
 *   T-1008  the LOSER claimed FIRST, at 18:05. The run that won claimed at 19:08,
 *           read `dev`, and saw `open`, because the first claim was still local.
 *           Claiming earlier is no protection at all when claims are invisible.
 *
 * So a claim now takes a marker ref on the remote BEFORE any work, and the push
 * that takes it is a compare-and-swap the SERVER decides: `--force-with-lease=
 * <ref>:` with an empty expected value means "only if this ref does not exist".
 * Two runs claiming in the same second cannot both win. Verified against a real
 * remote before this was written, all four cases — create, reject, steal, and a
 * steal with the wrong expected sha.
 *
 * IT IS STILL NEVER A FALSE STOP, which is the property the branch scan already
 * promised. A REJECTION refuses the claim. Anything else — no network, no
 * credentials, no remote, a checkout with no push rights — warns and lets the run
 * through, exactly as a failed `ls-remote` does.
 *
 * A marker older than RUN_HOURS is a run that died, and is STOLEN automatically:
 * the steal leases on the sha the marker actually holds, so two runs racing to
 * steal one dead claim still produce exactly one winner. That is why a crashed
 * run cannot strand a ticket — the worst it costs is RUN_HOURS.
 *
 * The marker is a branch (`claim/t-1026`) rather than a ref under some private
 * namespace, for two reasons: GitHub accepts pushes to `refs/heads/*` without
 * argument, and `branchCarries` already matches it, so `inflight` and the rival
 * scan see claims for free. It is a PARENTLESS, EMPTY-TREE commit — it carries no
 * code, cannot be merged into anything by accident, and its commit date is the
 * honest age of the claim. The janitor sweeps `steward/*`, never `claim/*`.
 */
const claimBranch = (id) => `claim/${id.toLowerCase()}`;

/** git that REPORTS failure instead of throwing, and keeps stderr — the lock
 *  has to tell a rejection from an unreachable remote, and that is in stderr. */
function gitTry(args) {
  const r = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 30_000,
    // The identity is forced rather than assumed. `commit-tree` dies with
    // `fatal: empty ident name` on a runner that never configured one, and that
    // is not hypothetical — it is the bug that silently broke every PR lap until
    // 2026-09-10 (.github/steward/pr-lap.sh). A tool that only writes an orphan
    // marker should never be the thing that needs a configured git user.
    // `||`, NOT `??`, and the test holds it there: git refuses an EMPTY ident
    // (`fatal: empty ident name (for <>) not allowed`) exactly as it refuses an
    // absent one, and `??` passes an empty string straight through. Caught by
    // test_ticket_claim_lock case 7, which reported a claim that succeeded and
    // wrote no marker — the lock silently doing nothing, which is worse than
    // refusing, because the run believes it holds the ticket.
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME || 'polecat-steward',
      GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL || 'steward@polecat.live',
      GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME || 'polecat-steward',
      GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL || 'steward@polecat.live',
    },
  });
  return {
    ok: r.status === 0,
    out: (r.stdout ?? '').trim(),
    err: `${r.stderr ?? ''}${r.error ? ` ${r.error.message}` : ''}`.trim(),
  };
}

/**
 * Did this push fail because the remote ALREADY HOLDS the ref, or because we
 * could not reach the remote at all? Only the first is an answer about the
 * ticket; the second must never stop a run.
 */
const isRefRejection = (err) =>
  /\[rejected\]|stale info|non-fast-forward|fetch first|cannot lock ref|already exists/i.test(err);

/**
 * The claim record itself: one parentless commit, empty tree, message = who.
 *
 * THE NONCE IS LOad-BEARING, and it is the whole lock. A commit object is a pure
 * function of its content, so two runs building a parentless empty-tree commit
 * with the same forced identity, the same message and the same SECOND produce
 * the SAME SHA — and git answers the second one `Everything up-to-date`, exit 0.
 * The loser is then told it won, which is precisely the simultaneous claim this
 * lock exists to decide. Found by test_ticket_claim_lock, whose two runs claim
 * inside one second; it is not exotic, because two slices of one workflow share
 * `runUrl()` as well as the clock.
 */
function claimCommit(id, by, run) { return markerCommit(`claim ${id}`, by, run); }

/** The same record for any marker — a claim on a ticket, a lap on a pull request. */
function markerCommit(subject, by, run) {
  const tree = gitTry(['hash-object', '-w', '-t', 'tree', '/dev/null']);
  if (!tree.ok || !tree.out) return null;
  const nonce = `${Date.now().toString(36)}${process.pid.toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const msg = `${subject} — ${by}${run ? `\n\nrun: ${run}` : ''}\nnonce: ${nonce}`;
  const c = gitTry(['commit-tree', tree.out, '-m', msg]);
  return c.ok && c.out ? c.out : null;
}

/** Who holds the marker for this ticket, and since when. */
function inspectClaim(id) { return inspectMarker(claimBranch(id)); }

/** Who holds this marker branch, and since when — a claim or a lap alike. */
function inspectMarker(branch) {
  const ref = `refs/heads/${branch}`;
  const ls = gitTry(['ls-remote', 'origin', ref]);
  const sha = ls.ok ? (ls.out.split('\t')[0] || '').trim() : '';
  // `unreadable` says the remote did not ANSWER, which is not the same as answering
  // "no such marker" (T-2929). Every caller before `lap --status` read both as free,
  // which is right for a run — never a false stop — and wrong for a server sweep that
  // would otherwise push over a live run's lap on a network blip. Additive: a caller
  // that ignores the field reads exactly what it always read.
  if (!sha) {
    return { sha: null, by: null, ageHours: null,
      ...(ls.ok ? {} : { unreadable: (ls.err.split('\n').find((l) => /fatal|error/i.test(l))
        || ls.err.split('\n').filter(Boolean).pop() || 'ls-remote failed').trim() }) };
  }
  // The object is one commit with an empty tree; fetching it is cheap, and it is
  // the only way to read a claim's AGE and its run URL without the web API.
  gitTry(['fetch', '--quiet', 'origin', ref]);
  const log = gitTry(['log', '-1', '--format=%ct%n%B', sha]);
  if (!log.ok) return { sha, by: null, ageHours: null };
  const [ts, ...rest] = log.out.split('\n');
  const ageHours = Number.isFinite(Number(ts)) ? (Date.now() / 1000 - Number(ts)) / 3600 : null;
  return { sha, ageHours, by: rest.join('\n').trim() || null };
}

const sinceWords = (h) =>
  h === null ? 'age unknown'
    : h < 1 ? `taken ${Math.max(1, Math.round(h * 60))}m ago`
      : `taken ${h.toFixed(1)}h ago`;

/**
 * Take the claim for `id`. Returns one of:
 *   { held: true }                      this run holds it
 *   { held: false, ... }                somebody else does — refuse
 *   { unknown: why }                    the remote could not answer — proceed
 */
function takeClaimLock(id, by, run, { steal = false } = {}) {
  return takeMarker(claimBranch(id), `claim ${id}`, by, run, { steal });
}

/** The compare-and-swap itself, for any marker branch — see takeClaimLock. */
function takeMarker(branch, subject, by, run, { steal = false } = {}) {
  const ref = `refs/heads/${branch}`;
  const commit = markerCommit(subject, by, run);
  if (!commit) return { unknown: 'could not write a claim commit' };

  const take = (expect) =>
    gitTry(['push', 'origin', `${commit}:${ref}`, `--force-with-lease=${ref}:${expect}`]);

  let push = take('');                       // '' — the ref must not exist
  // A push that changed NOTHING never took anything, whatever its exit status.
  // With the nonce above this is unreachable; it is kept because the failure it
  // guards is silent, and a silent lock is worse than no lock at all.
  if (push.ok && /Everything up-to-date/i.test(push.err)) {
    return { unknown: 'the claim push changed nothing' };
  }
  if (push.ok) return { held: true };
  if (!isRefRejection(push.err)) {
    return { unknown: (push.err.split('\n').filter(Boolean).pop() || 'push failed').trim() };
  }

  const holder = inspectMarker(branch);
  const dead = markerDead(holder.ageHours);
  if (!steal && !dead) return { held: false, ...holder };
  if (!holder.sha) return { held: false, ...holder };

  // Stealing leases on the sha the marker ACTUALLY holds, so two runs racing to
  // steal one dead claim still produce exactly one winner.
  push = take(holder.sha);
  return push.ok ? { held: true, stolen: holder } : { held: false, ...holder, raced: true };
}

/** Give the claim back. Best-effort by design: a marker nobody released is
 *  litter, never a block, because a stale one is stolen on the next claim.
 *
 *  Best-effort is not the same as SILENT, which is what this was. Every caller
 *  ignores the boolean, so a delete that failed looked exactly like one that
 *  worked — and three `done` tickets carried a marker for days with nothing
 *  anywhere saying so. A missing ref is the one failure that is not news: it
 *  means the marker was already gone, which is the state we wanted. */
function releaseClaimLock(id) {
  const r = gitTry(['push', 'origin', '--delete', claimBranch(id)]);
  const alreadyGone = /remote ref does not exist|unable to delete/i.test(r.err || '');
  if (!r.ok && !alreadyGone) {
    const why = (r.err || '').trim().split('\n').filter(Boolean).pop() || 'no reason given';
    console.warn(`  NOTE: the claim marker ${claimBranch(id)} was not released — ${why}\n`
      + `        That is litter, not a block: a marker older than ${RUN_HOURS}h is stolen by the\n`
      + `        next claim, and \`ticket.mjs claims --sweep\` clears it.`);
  }
  return r.ok;
}

/* ------------------------------------------------------- the lap lock */

/**
 * A `resume` PULL REQUEST IS A ROW A LIVE RUN CAN HOLD, AND THIS IS HOW IT IS HELD (T-1721).
 *
 * `claim` guards a ticket about to be WORKED. A `resume` PR's ticket is already in
 * `review`, so a run that takes the PR to lap it — merge the base in, re-derive, gate,
 * merge — claims nothing, and every other run reads the same true thing from `inflight`:
 * "PR #N OPEN · resume". The steward's rule says resumable work comes before new queue
 * work and carries no slice index, so under `slices > 1` every slice that looks takes it.
 * Measured twice: slices 1 and 4 both relapped #154 (T-1707) on 2026-09-28 to the same
 * eight conflict resolutions, and on 2026-10-05 slice 5 relapped #442 (T-2115) two
 * minutes after another run had pushed its own lap. Each loser found out at `git push`,
 * after its whole gate had run.
 *
 * So a lap takes a marker exactly as a claim does — `lap/pr-<N>` on the code repo, a
 * parentless empty-tree commit, created by a compare-and-swap the server decides, stolen
 * once it is older than RUN_HOURS — and `inflight` reads it beside the PR. Keyed on the
 * PULL REQUEST and not the ticket because the PR is the thing being lapped: a `resume`
 * PR on a `claude/*` branch carries no ticket number in its branch at all.
 *
 * Never a false stop, as the claim lock is not: an unreachable remote proceeds.
 */
const lapBranch = (n) => `lap/pr-${Number(n)}`;
const isLapMarker = (name) => /^lap\/pr-\d+$/.test(name);
const lapPrOf = (name) => Number(/^lap\/pr-(\d+)$/.exec(name)?.[1] ?? NaN);

/** A branch pushed this recently, with no lap marker on its PR, may still be a run
 *  lapping it that predates `lap` — said as a caution, never as a hold. */
const LAP_FRESH_HOURS = 1;

// ---------------------------------------------------------------------------
// T-1287. AN ID IS RESERVED ON THE REMOTE BEFORE IT IS USED, NOT SCANNED FOR.
//
// `nextIdNum` reads the highest id on every origin ref and adds one. That scan
// works — measured 2026-09-18, 1,066 refs in 8 s, and it correctly reports ids
// sitting on other runs' branches. It is still not enough, and the reason is not
// that it misses anything:
//
//   A MINTED ID IS INVISIBLE TO EVERY OTHER RUN UNTIL THE BRANCH IS PUSHED.
//
// Measured the same day. This session renumbered a ticket to T-1324 and pushed
// twenty minutes later; #1455 minted AND MERGED its own T-1324 inside that
// window. No scan could have seen the first — it existed only on one disk. Five
// collisions that day, and the fifth was created by a careful attempt to dodge
// the fourth by picking an id above everything visible. "Above everything
// visible" is read-then-write, and any run minting in between wins the race.
//
// So minting takes a lock, exactly as claiming a ticket does (T-1145's marker
// branches, which are a real compare-and-swap and have held since). Push an
// empty commit to `refs/heads/idlock/t-NNNN` with a lease saying THE REF MUST
// NOT EXIST; git rejects the loser atomically, and the loser tries the next
// number. Two runs minting in the same second get different ids, whatever either
// of them can see.
//
// OFFLINE STILL MINTS. A sandbox with no remote, and the test suite, must be able
// to file a ticket — so an unreachable origin falls back to the scan with a
// warning that says exactly what was given up. A REJECTION is different from an
// unreachable remote and is never treated as one.
const idLockBranch = (id) => `idlock/${id.toLowerCase()}`;

function reserveIdNum(startAt, count = 1) {
  const taken = [];
  let n = startAt;
  let attempts = 0;
  while (taken.length < count && attempts < 40) {
    attempts += 1;
    const id = idOf(n);
    const ref = `refs/heads/${idLockBranch(id)}`;
    const commit = claimCommit(id, 'mint', null);
    if (!commit) { return { ids: null, why: 'could not write a lock commit' }; }
    const push = gitTry(['push', 'origin', `${commit}:${ref}`, `--force-with-lease=${ref}:`]);
    // A PUSH THAT CHANGED NOTHING NEVER RESERVED ANYTHING, whatever its exit status —
    // the same guard `takeClaimLock` carries, and for a worse failure. Two runs that
    // build a parentless empty-tree commit with the same forced identity in the same
    // second produce the SAME SHA, and git answers the second `Everything up-to-date`,
    // exit 0. `claimCommit`'s nonce should make that unreachable; the guard stays
    // because if it ever is reached the loser is told it holds an id another run holds
    // too, which is exactly the collision this whole mechanism exists to stop.
    if (push.ok && /Everything up-to-date/i.test(push.err || '')) {
      return { ids: null, why: 'the reservation push changed nothing' };
    }
    if (push.ok) { taken.push(id); n += 1; continue; }
    if (isRefRejection(push.err)) { n += 1; continue; }   // somebody holds it — step past
    return { ids: null, why: (push.err || '').trim().split('\n').filter(Boolean).pop() || 'push failed' };
  }
  if (taken.length < count) return { ids: null, why: `no free id found in ${attempts} attempts` };
  return { ids: taken };
}

/**
 * `count` consecutive-ish ids, reserved on the remote where another run can see
 * them. Falls back to the local+remote scan when the remote cannot be reached,
 * and says so, because a mint that fails is worse than a mint that races.
 */
function mintIds(tickets, count = 1) {
  const start = nextIdNum(tickets);
  const got = reserveIdNum(start, count);
  if (got.ids) return got.ids;
  console.warn(`  NOTE: the id lock could not be taken — ${got.why}.`);
  console.warn('        Falling back to the highest id this clone can SEE, which is a race:');
  console.warn('        another run minting right now cannot see this id until the branch is');
  console.warn('        pushed, and may take it too (T-1287). Push early if you can.');
  return Array.from({ length: count }, (_, i) => idOf(start + i));
}

function find(tickets, id) {
  const t = tickets.find((x) => x.id === id);
  if (!t) { console.error(`no ticket ${id}`); process.exit(1); }
  return t;
}

function queueIds() {
  return queueLines().map(queueId).filter(Boolean);
}

function queueAppend(t) {
  const cur = existsSync(QUEUE) ? readFileSync(QUEUE, 'utf8').replace(/\n+$/, '\n') : queueHeader();
  writeFileSync(QUEUE, cur + `${t.id} — ${t.title}\n`);
}

// PLACE BESIDE THE WORK IT SERVES (owner, 2026-09-10). A run that files what it finds
// at the foot of the queue leaves it there: by 2026-09-10 the file had reached 195
// lines, and the bottom third was findings filed under the ticket that found them and
// never worked. `new --after T-NNNN` puts the new line directly under the ticket it
// grew out of, INSIDE that ticket's band, so the queue's shape survives a run.
//
// This is placement, not re-ranking: it inserts one line at a position an existing
// ticket already defines, and it never moves a line the owner placed. Returns false
// when the anchor is not in the queue (closed, blocked, or a typo), and the caller
// then appends and says so — a quiet fallback would put the line somewhere the run
// did not choose and the owner cannot see.
function queueInsertAfter(t, afterId) {
  const lines = queueLines();
  let at = lines.findIndex((l) => queueId(l) === afterId);
  if (at < 0) return false;
  while (at + 1 < lines.length && isDecisionComment(lines[at + 1], afterId)) at += 1;   // keep its question with it
  lines.splice(at + 1, 0, `${t.id} — ${t.title}`);
  writeFileSync(QUEUE, lines.join('\n').replace(/\n+$/, '\n'));
  return true;
}

// LOOP FOLLOW-UPS GO TO THE FOOT OF BAND 9 (owner, 2026-09-27: "move loop follow-ups to
// band 9", then "make the ticket tool enforce it"). Measured the same morning: the first
// district build, T-1200, filed about seven follow-ups `--after` itself — tooling, bake and
// deal refinements — and every one landed in 5C, between the owner and the next district.
// Structures slipped about a day and a half for work that blocked nothing. A filing that is
// not the owner's therefore lands at the foot of band 9 unless it says, with `--blocks`, why
// the build in hand cannot finish without it. Returns null when the queue has no band 9 (a
// fixture, a fresh repository), and the caller then places as it always did.
function band9() {
  const lines = queueLines();
  const head = lines.findIndex((l) => /^# --- 9\./.test(l));
  if (head < 0) return null;
  let end = lines.findIndex((l, i) => i > head && /^# --- (\d+)/.test(l) && !/^# --- 9\b/.test(l));
  if (end < 0) end = lines.length;
  let foot = head;
  for (let i = head; i < end; i += 1) if (queueId(lines[i])) foot = i;
  while (foot + 1 < end && isDecisionComment(lines[foot + 1], queueId(lines[foot]))) foot += 1;
  return { lines, head, end, foot };
}

function queueInsertAtBand9Foot(t) {
  const b = band9();
  if (!b) return false;
  b.lines.splice(b.foot + 1, 0, `${t.id} — ${t.title}`);
  writeFileSync(QUEUE, b.lines.join('\n').replace(/\n+$/, '\n'));
  return true;
}

/**
 * A FOLLOW-UP GOES TO THE BAND OF ITS KIND (T-2940). Owner, 2026-10-20, after GPU and
 * Glessner follow-ups kept landing in the loop band: performance work belongs with the
 * performance group, a building's work beside that building, and only the loop's own
 * operations at the foot of band 9. QUEUE.md's standing rules say the same; this is the
 * tool holding them. Three kinds:
 *
 *   perf      performance, GPU, memory, frame time  → the foot of band 1
 *   building  one building's work                   → directly under that building's last
 *                                                     queue line (band 2 or 7, wherever its
 *                                                     own tickets stand)
 *   ops       the loop's tooling, laps, claims, bake  → the foot of band 9 (2026-09-27)
 *             and rederive faults, measurement gaps
 *
 * `--kind` says it; without it the kind is INFERRED only where the title says so plainly:
 * a building when a house reads off it (`houseOf`'s own reading, or "<number> Prairie"
 * anywhere), perf when it uses a performance word (PERF_WORDS) — and perf wins a title
 * that has both, since a GPU follow-up on Glessner is GPU work. Anything else is ops,
 * which is where every follow-up went before. The epic is NOT read: measured on
 * 2026-10-20, 287 of the 340 RENDERING tickets carry no performance word at all (horses,
 * riders, cards), so "RENDERING means perf" would have sent them to band 1.
 */
const PERF_WORDS = /\b(?:GPU|WebGPU|fps|p50|p95|p99|frame[- ]?(?:time|pacing|rate)s?|pacing|draw[- ]?(?:calls?|budget)|memory|heap|ArrayBuffers?|VRAM|jank|jitter|stutter|performance|throttl\w*|\d+(?:-\d+)? ?ms)\b/i;
const KINDS = ['perf', 'building', 'ops'];
// The project's three years are also numbers a title may start with ("1904's flight",
// "1812's scene date"); one reads as a house only when the title says "<n> Prairie".
const SCENE_YEARS = new Set(['1812', '1835', '1904']);
function houseOfTitle(title) {
  const h = houseOf({ title, epic: 'SOUTH_TIME' });
  if (h && !(SCENE_YEARS.has(h) && !new RegExp(`\\b${h}\\s+Prairie\\b`).test(title))) return h;
  return /\b(1[0-9]\d\d|2[0-4]\d\d)(?:-\d+)?\s+Prairie\b/.exec(title)?.[1] ?? null;
}
function followUpKind(title, explicit) {
  const house = houseOfTitle(title);
  if (explicit) return { kind: explicit, house, said: true };
  if (PERF_WORDS.test(title)) return { kind: 'perf', house, said: false, why: `"${PERF_WORDS.exec(title)[0]}"` };
  if (house) return { kind: 'building', house, said: false, why: `house ${house}` };
  return { kind: 'ops', house: null, said: false, why: 'no performance word and no building in the title' };
}

/**
 * THE PHOTO-TICKET STOPPING RULE (owner, 2026-10-25, T-3153). *"you keep going on with
 * creating tickets in an almost never ending fashion ... you need to help me with not
 * creating more and more tickets when there are probably some seriously diminishing
 * returns"* — and he chose "Full rule, close 5 now". Measured that day: Glessner had taken
 * 115 tickets since the image gate opened on 2026-10-11, fixed 110 picture differences and
 * left 9 (most under a foot or a few pixels), and its sign-off had been re-filed five
 * times (T-2228, T-2761, T-2854, T-3028, T-3117, T-3140). 1811, 1812 and 1801 Prairie were
 * on the same curve. Each closer look found a smaller gap, and "found something new?
 * file it" plus `split` (whose pieces inherit `requested_by: owner`) made each a ticket.
 *
 * So, for anything that is not the owner's own filing:
 *   - a house with a reference view (data/reference_views/) is PHOTO-GATED, and a run files
 *     no ticket naming it: the gap goes into that view's match record instead, `open` if a
 *     street visitor would notice it, `within tolerance` if not (tools/image_gate.mjs);
 *   - any house past PHOTO_STOP_CAP tickets since the gate opened takes new ones only from
 *     the owner;
 *   - `split` refuses a sign-off, and a gated house past the cap, unless the owner asked
 *     (`--owner-asked "<his words>"`, written into every piece).
 * A performance follow-up (PERF_WORDS, or --kind perf) is not photo work and still files.
 */
const PHOTO_STOP_SINCE = '2026-10-11';   // the image gate (T-2368)
const PHOTO_STOP_CAP = 25;
function photoGatedHouses() {
  const out = new Set();
  let names = [];
  try {
    names = readdirSync(path.join(ROOT, 'data/reference_views'), { withFileTypes: true })
      .filter((e) => e.isDirectory()).map((e) => e.name);
  } catch { return out; }
  for (const n of names) {
    const num = /_(\d{4})_prairie(?:_|$)/.exec(n)?.[1];
    const fam = /^([a-z]+)_house$/.exec(n)?.[1];
    if (num) out.add(num);
    else if (fam && HOUSE_BY_NAME[fam]) out.add(HOUSE_BY_NAME[fam]);
  }
  return out;
}
function houseTicketCount(house, tickets) {
  return tickets.filter((t) => String(t.opened ?? '') >= PHOTO_STOP_SINCE && houseOfTitle(String(t.title ?? '')) === house).length;
}
/** Why a filing that is not the owner's may not name this house, or null. */
function photoStopForNew(title, explicitKind, tickets) {
  const k = followUpKind(title, explicitKind);
  if (k.kind === 'perf' || !k.house) return null;
  const n = houseTicketCount(k.house, tickets);
  if (photoGatedHouses().has(k.house)) return `house ${k.house} is photo-gated (it has reference views, ${n} tickets since ${PHOTO_STOP_SINCE})`;
  if (n >= PHOTO_STOP_CAP) return `house ${k.house} has had ${n} tickets since ${PHOTO_STOP_SINCE}, at or over the cap of ${PHOTO_STOP_CAP}`;
  return null;
}
/** Why this ticket may not be split without the owner, or null. */
function photoStopForSplit(t, tickets) {
  const title = String(t.title ?? '');
  if (/\bsign-?off\b/i.test(title)) return `${t.id} is a sign-off, and a sign-off finishes in its own run`;
  const house = houseOfTitle(title);
  if (!house || !photoGatedHouses().has(house)) return null;
  const n = houseTicketCount(house, tickets);
  return n >= PHOTO_STOP_CAP ? `house ${house} is photo-gated and has had ${n} tickets since ${PHOTO_STOP_SINCE}, at or over the cap of ${PHOTO_STOP_CAP}` : null;
}

/** A numbered band's span in QUEUE.md, found by its HEADER and never by its position:
 *  band 9 moved from under band 3 to under band 1 on 2026-10-20. */
function bandSpan(n) {
  const lines = queueLines();
  const head = lines.findIndex((l) => new RegExp(`^# --- ${n}\\.`).test(l));
  if (head < 0) return null;
  let end = lines.findIndex((l, i) => i > head && /^# --- \d+[A-Za-z]?\./.test(l));
  if (end < 0) end = lines.length;
  let foot = head;
  for (let i = head; i < end; i += 1) if (queueId(lines[i])) foot = i;
  while (foot + 1 < end && isDecisionComment(lines[foot + 1], queueId(lines[foot]))) foot += 1;
  return { lines, head, end, foot };
}
function queueInsertAtBandFoot(t, n) {
  const b = bandSpan(n);
  if (!b) return false;
  b.lines.splice(b.foot + 1, 0, `${t.id} — ${t.title}`);
  writeFileSync(QUEUE, b.lines.join('\n').replace(/\n+$/, '\n'));
  return true;
}
/** The last queue line of a house's own tickets, or null. */
function lastLineOfHouse(house, all) {
  const byId = new Map(all.map((t) => [t.id, t]));
  let last = null;
  for (const l of queueLines()) {
    const id = queueId(l);
    const t = id && byId.get(id);
    if (t && (houseOf(t) === house || houseOfTitle(String(t.title ?? '')) === house)) last = id;
  }
  return last;
}

// A CHAIN THAT LOST ITS LINE STILL MOVES ON NEAR THE TOP (owner, 2026-10-13: "at any given
// time there would be at least one Glessner ticket being claimed"). T-2212 was re-blocked by
// hand while a run was already working it, so its line went to 8b; the run's `done --pr`
// then dropped the 8b line and left it in review with no line at all. When #743 merged,
// settle had no line to hand T-2213 and appended it at the foot of the file, 170 lines
// down, where no lane reached it. A successor with no line to inherit now opens at the head
// of the first numbered band below band 9, where the owner's ranked programme starts.
// Returns false when the queue has no band 9 or nothing below it.
function queueInsertBelowBand9(t) {
  const b = band9();
  if (!b || b.end >= b.lines.length || /^# --- 8b\./.test(b.lines[b.end])) return false;
  // Past the band's heading, its continuation and its notes, to its first ticket line.
  let at = b.end + 1;
  while (at < b.lines.length && /^(#|\s*$)/.test(b.lines[at]) && !/^# --- \d/.test(b.lines[at])) at += 1;
  if (at < b.lines.length && /^# --- \d/.test(b.lines[at])) while (at > b.end + 1 && /^\s*$/.test(b.lines[at - 1])) at -= 1;
  b.lines.splice(at, 0, `${t.id} — ${t.title}`);
  writeFileSync(QUEUE, b.lines.join('\n').replace(/\n+$/, '\n'));
  return true;
}

function queueLines() {
  if (!existsSync(QUEUE)) return [];
  return readFileSync(QUEUE, 'utf8').split('\n');
}

/** The id a queue line carries, or null for a comment/blank/prose line. */
function queueId(line) {
  return /^(T-\d{4})\b/.exec(line.trim())?.[1] ?? null;
}

/** Each queue id's BAND — the `# --- 7.` / `# --- 8C.` header it sits under, or null. */
function queueBands() {
  const out = new Map();
  let band = null;
  for (const line of queueLines()) {
    const h = /^#\s*---\s+(\d+[A-Za-z]?)\.\s/.exec(line);
    if (h) { band = h[1].toUpperCase(); continue; }
    const id = queueId(line);
    if (id && !out.has(id)) out.set(id, band);
  }
  return out;
}

/**
 * GROUP-MATES FOR AN ANCHOR (T-2938) — `list --workable --group T-NNNN`.
 *
 * A HINT, NOT A RULE: it gives a run a concrete shortlist of the workable, unclaimed
 * tickets most likely to share its anchor's files, and the run still reads each one.
 * The heuristic is deliberately small and every point it awards is printed:
 *
 *   3  the same house (houseOf — the one-run-per-house rule's own reading)
 *   3  pieces of the same split parent (not a programme's: same one-in-ten cut as below)
 *   3  one ticket names the other's id in its title or body
 *   2  each file name (`ticket.mjs`, `navigator.js`), kit id (K01) or `backticked`
 *      identifier both mention — at most three counted — ignoring any token that more
 *      than one workable ticket in ten mentions (AGENTS.md is in everything)
 *   1  the same QUEUE.md band            1  the same epic
 *
 * Shown at 3 or more, so band and epic alone never make a mate: there must be a real
 * link. Candidates are what `claim` would take — open or a dead claim, no decision
 * pending, not an L, not in review, house not busy (the anchor's own house is exempt).
 */
function groupMatesFor(anchor, all, { limit = 8 } = {}) {
  const tokens = (t) => {
    const text = `${t.title ?? ''}\n${t.body ?? ''}`;
    const out = new Set();
    for (const m of text.matchAll(/\b[\w-]+\.(?:mjs|js|py|json|md|sh|css|html|glb|yml)\b/gi)) {
      if (!/^t-\d{4}-/i.test(m[0])) out.add(m[0].toLowerCase());   // a linked ticket file is a third ticket, not a file
    }
    for (const m of text.matchAll(/\bK\d{2}\b/g)) out.add(m[0]);
    for (const m of text.matchAll(/`([A-Za-z_][\w.:/-]{3,40})`/g)) {
      if (!/^T-\d{4}$/.test(m[1])) out.add(m[1].replace(/^.*\//, '').toLowerCase());
    }
    return out;
  };
  const takeable = (t) => (t.state === 'open' || claimIsDead(t)) && t.decision !== 'pending' && t.effort !== 'L';
  const pool = all.filter((t) => WORKABLE.includes(t.state));
  const df = new Map();
  const tokOf = new Map(pool.concat([anchor]).map((t) => [t.id, tokens(t)]));
  for (const t of pool) for (const k of tokOf.get(t.id)) df.set(k, (df.get(k) ?? 0) + 1);
  const common = Math.max(5, Math.ceil(pool.length / 10));
  // The same cut for a split parent: two pieces of a two-way split are close; two of a
  // programme's seventy children (T-1837's) are only in the same programme.
  const siblings = new Map();
  for (const t of pool) if (t.parent) siblings.set(t.parent, (siblings.get(t.parent) ?? 0) + 1);
  const bands = queueBands();
  const mine = tokOf.get(anchor.id);
  const names = (a, b) => new RegExp(`\\b${b.id}\\b`).test(`${a.title ?? ''}\n${a.body ?? ''}`);
  const rows = [];
  for (const c of pool) {
    if (c.id === anchor.id || !takeable(c)) continue;
    if (houseRivals(c, all, null, new Set([anchor.id])).rivals.length) continue;
    let score = 0; const why = [];
    const house = houseOf(c);
    if (house && house === houseOf(anchor)) { score += 3; why.push(`house ${house}`); }
    if (c.parent && c.parent === anchor.parent && (siblings.get(c.parent) ?? 0) <= common) {
      score += 3; why.push(`pieces of ${c.parent}`);
    }
    if (names(c, anchor) || names(anchor, c)) { score += 3; why.push('cross-referenced'); }
    const shared = [...tokOf.get(c.id)].filter((k) => mine.has(k) && (df.get(k) ?? 0) <= common).sort();
    if (shared.length) { score += 2 * Math.min(3, shared.length); why.push(`shares ${shared.slice(0, 4).join(', ')}`); }
    const band = bands.get(c.id) ?? null;
    if (band && band === bands.get(anchor.id)) { score += 1; why.push(`band ${band}`); }
    if (c.epic && c.epic === anchor.epic) { score += 1; why.push(`epic ${c.epic}`); }
    if (score >= 3) rows.push({ t: c, score, why, band });
  }
  const order = queueIds();
  const rank = (t) => order.indexOf(t.id) + 1 || 9999;
  rows.sort((a, b) => b.score - a.score || rank(a.t) - rank(b.t));
  return { rows: rows.slice(0, limit), more: Math.max(0, rows.length - limit), band: bands.get(anchor.id) ?? null };
}

/**
 * The LABEL half of a queue line — everything after the id, which QUEUE.md's own
 * header calls "a label, not data" and which is regenerated from the ticket's
 * `title:`. It is also the only thing that tells two lines carrying the SAME id
 * apart, which is what `queueIndexOf` below needs it for.
 */
function queueLabel(line) {
  return /^T-\d{4}\s*[—-]\s*(.*)$/.exec(line.trim())?.[1]?.trim() ?? '';
}

/**
 * THE LINE THAT BELONGS TO ONE PARTICULAR TICKET — by id AND by label (T-0217).
 *
 * Matching on the id alone is right in every state `check` allows, and wrong in
 * the one state `restamp` exists to repair: a duplicate id puts TWO lines in the
 * queue carrying it, and `indexOf` returns whichever the owner happened to rank
 * higher — a coin toss. On 2026-08-27 it came up tails during T-0215's merge and
 * silently overwrote a queue line the owner had ordered with another ticket's
 * title, leaving a stale line behind for good measure. `check` was green
 * throughout; it was caught by reading `tail QUEUE.md`.
 *
 * The title is the discriminator because the line was WRITTEN from it. When it
 * cannot discriminate — a hand-edited label, or genuinely identical titles — this
 * falls back to the first line carrying the id, i.e. the old behaviour, and the
 * caller says out loud that it guessed. A repair tool that refused to run would
 * leave the duplicate in place, which is worse.
 */
function queueIndexOf(id, title) {
  const lines = queueLines();
  const carries = (l) => queueId(l) === id;
  const exact = lines.findIndex((l) => carries(l) && queueLabel(l) === title);
  return { i: exact >= 0 ? exact : lines.findIndex(carries), byLabel: exact >= 0 };
}

function queueReplaceAt(i, rows) {
  // Children take the PARENT'S EXACT PLACE in the order. Appending them to the
  // bottom would silently demote work the owner had deliberately ranked — the
  // one thing this file's ordering rule exists to prevent. A split is a
  // clarification of what the work is, never a re-prioritisation of it.
  const lines = queueLines();
  if (i < 0) lines.push(...rows); else lines.splice(i, 1, ...rows);
  writeFileSync(QUEUE, lines.join('\n').replace(/\n+$/, '\n'));
}

function queueReplace(id, rows, title) {
  queueReplaceAt(queueIndexOf(id, title).i, rows);
}

function queueRemove(id) {
  if (!existsSync(QUEUE)) return;
  const kept = readFileSync(QUEUE, 'utf8').split('\n')
    .filter((l) => !l.trim().startsWith(id) && !isDecisionComment(l, id)).join('\n');
  writeFileSync(QUEUE, kept.replace(/\n+$/, '\n'));
}

/** `#   ? T-1157 DECISION: …` — the question an `ask` writes under its ticket's queue
 *  line. It is a comment, so the queue parser never reads it as an entry; it travels
 *  with the ticket (Manager's reorder keeps it attached) and goes when the ticket does. */
function isDecisionComment(line, id = null) {
  const m = String(line).match(/^#\s*\?\s*(T-\d{4})\b/);
  return !!m && (id === null || m[1] === id);
}
function decisionComment(id, question, options, rec) {
  const opts = options.map((o) => `(${o.key}) ${o.label}`).join('  ');
  return `#   ? ${id} DECISION: ${question} — ${opts}${rec ? ` — recommended: (${rec})` : ''}`;
}

function queueHeader() {
  return `# QUEUE — top is next. THE OWNER ORDERS THIS FILE; agents only append and remove.\n`
    + `# Reorder by moving lines. Everything after the ticket id on a line is a label, not data.\n\n`;
}

/* ------------------------------------------------- parked pull requests */

/**
 * THE TWO LABELS A PULL REQUEST CAN BE PARKED UNDER, and the board shows both
 * (T-1571, split to T-1574, split to T-1576).
 *
 *   `hold`   — the owner's park switch. His, and no run applies it.
 *   `resume` — a run could not finish: work the loop still owes, for a later run.
 *
 * WHY THE BOARD HAS TO CARRY THEM. Every automated pass in this repository skips a
 * parked PR on purpose — the lap, `merge-ready.sh` and `pr-stuck.sh` all read labels
 * before they read state — so a parked PR is, by design, the one kind nothing is
 * coming back for. Until now the only place its reason was written was the PR body,
 * and the owner's words on 2026-09-25, finding three of them at once, were *"that
 * seems like a bad move because i am not aware of why they are held"*. A park that
 * nobody can see is indistinguishable from work that was dropped.
 */
const PARK_LABELS = ['hold', 'resume'];

/** `2026-09-25T17:59:26Z` → `4h`, `35m`, `3d 4h` — HOW LONG AGO an instant was.
 *  (`ageWords` and `sinceWords` above are its elder twins and take a number of HOURS;
 *  this one takes the ISO timestamp GitHub actually hands back.) Null for anything it will not
 *  vouch for: an age printed from an unreadable date is the `to_epoch` fault
 *  `pr-stuck.sh` documents at length, arriving in a different file. */
export function elapsedWords(iso, now = Date.now()) {
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) return null;
  const mins = Math.max(0, Math.round((now - at) / 60_000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/**
 * The reason a pull request is parked, READ AND NEVER COMPOSED. Three roads, tried
 * in the order of how deliberately the reason was written, and a fourth answer that
 * says plainly there is none:
 *
 *   1. The structured line T-1573 asks a run to leave —
 *      `resume: <reason> · waits on: <ticket or "nothing">` — in a PR COMMENT.
 *      Newest wins: a PR re-parked on a second head has a second line, and the
 *      stale one is not the state of play.
 *   2. The same structured line in the PR BODY, for a run that wrote it there.
 *   3. The section a PR body already carries today — `### Why this is on `hold`,
 *      and what lifts it` (#41 on 2026-09-25, and #39 and #42 in the same shape).
 *      Its first paragraph, verbatim. This is the road that makes the board useful
 *      BEFORE any run has learned to write road 1.
 *   4. Nothing. Answered as null and printed as "no reason written on the PR",
 *      which is a true and useful statement about a parked PR and is the one thing
 *      that must never be papered over with a guess.
 *
 * `waits_on` comes only from road 1, where the run named it. A `T-NNNN` scraped out
 * of prose is an inference, and inferring what a park is blocked on is exactly the
 * kind of invention this project files under provenance.
 */
export function parkReasonOf(pr, comments = []) {
  const structured = (text) => {
    const m = /^[ \t>*_-]*(?:\*\*)?(hold|resume)(?:\*\*)?:[ \t]*(.+)$/im.exec(String(text ?? ''));
    if (!m) return null;
    const rest = m[2].trim().replace(/\s*[·|]\s*$/, '');
    const w = /^(.*?)\s*·\s*waits on:\s*(.+?)\s*$/i.exec(rest);
    return {
      reason: (w ? w[1] : rest).trim(),
      waits_on: w ? w[2].trim().replace(/^[`"']|[`"']$/g, '') : null,
    };
  };

  const byNewest = [...(comments ?? [])].sort((a, b) =>
    String(b?.created_at ?? '').localeCompare(String(a?.created_at ?? '')));
  for (const c of byNewest) {
    const hit = structured(c?.body);
    if (hit) return { ...hit, from: 'comment' };
  }
  const inBody = structured(pr?.body);
  if (inBody) return { ...inBody, from: 'body' };

  // Road 3. The heading has to MENTION one of the labels, so an unrelated `## Why`
  // in a long PR body cannot be mistaken for the park's reason.
  const body = String(pr?.body ?? '');
  const heading = new RegExp(`^#{2,4}[ \\t]*.*\\b(?:${PARK_LABELS.join('|')}|parked)\\b.*$`, 'im');
  const at = heading.exec(body);
  if (at) {
    // THE FIRST PARAGRAPH IS USUALLY THE REASON, AND SOMETIMES ONLY ITS FIRST HALF.
    // Measured on #42, 2026-09-25: its section opens "`./tools/check.sh` is red on
    // `dev` itself, for reasons this branch does not touch. Four steps:" and the list
    // that answers the colon is the next block. A reason that stops on a colon has
    // been cut off mid-thought, so paragraphs are taken while the text so far is
    // still plainly unfinished — and never past the next heading, which is a
    // different subject by definition.
    // A FENCED BLOCK ENDS THE PROSE as firmly as a heading does. #42's colon is
    // answered by a four-item code fence, and a fence flattened onto one board line
    // is unreadable where the two sentences before it were the whole point. So the
    // section stops at whichever comes first, and a reason left dangling on its colon
    // is marked `…` — the board links the PR, and that is where the list lives.
    const after = body.slice(at.index + at[0].length);
    const stop = /\n(?:#{1,6}[ \t]|```|~~~)/.exec(after);
    const section = stop ? after.slice(0, stop.index) : after;
    const paras = section.split(/\n[ \t]*\n/).map((x) => x.trim()).filter(Boolean);
    const unfinished = (x) => x === '' || /[:;,]$/.test(x) || x.length < 80;
    let reason = '';
    for (const para of paras) {
      if (reason && !unfinished(reason)) break;
      reason = `${reason}${reason ? ' ' : ''}${para}`;
      if (reason.length > 600) break;
    }
    reason = reason.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (reason.length > 600) reason = `${reason.slice(0, 600).replace(/\s+\S*$/, '')} …`;
    if (/[:;,]$/.test(reason)) reason = `${reason} …`;
    if (reason) return { reason, waits_on: null, from: 'body-section' };
  }
  return { reason: null, waits_on: null, from: null };
}

/**
 * Every OPEN pull request on the code repo carrying `hold` or `resume`, with the
 * reason it was parked for and how long it has been sitting there.
 *
 * IT REPORTS ITS OWN BLINDNESS. `{ ok: false, why }` when the list could not be
 * read, and the board prints that instead of the section — because a parked-PR
 * section that is empty because the call failed reads exactly like a queue with
 * nothing parked in it, and this whole reading exists to end a silence.
 *
 * `fixture` is the offline demonstration, the device `landed --pr-json` and
 * `inflight --branches-json` both use and for the same reason: the right answer
 * against the live repository changes by the hour, so the gate asserts the READING.
 * It goes through `normalizePull` like the API's own answer does (T-1427).
 */
export function collectParked({ fixture = null, now = Date.now() } = {}) {
  const UNREADABLE = { ok: false, why: 'the open pull-request list could not be read', rows: [] };
  let pulls;
  if (fixture) {
    // `{ pulls: null }` IS A FIXTURE AND NOT A MISSING KEY. It is how the gate reaches
    // the one branch below that has no other way in: `restGet` answers null on a rate
    // limit, a 404 or no network at all, and that answer must not read as an empty
    // queue. A fixture that could only ever produce `ok: true` would leave the reading
    // this ticket exists for as the single untested line in the file.
    const raw = Array.isArray(fixture) ? fixture : fixture.pulls;
    if (raw === null || raw === undefined) return UNREADABLE;
    pulls = raw.map(normalizePull);
  } else {
    pulls = restGet(`repos/${REPO}/pulls?state=open&per_page=100`);
    if (pulls === null) return UNREADABLE;
  }

  const commentsOf = (pr) => {
    if (fixture) {
      const byNumber = Array.isArray(fixture) ? {} : (fixture.comments ?? {});
      return byNumber[String(pr.number)] ?? byNumber[pr.number] ?? [];
    }
    // ONE CALL PER PARKED PR, and only for parked ones — four on 2026-09-25, and the
    // label filter is what keeps it four rather than one per open pull request.
    return restGetArray(`repos/${REPO}/issues/${pr.number}/comments?per_page=100`) ?? [];
  };

  const rows = pulls
    .filter((pr) => pr.state !== 'closed' && !pr.merged_at)
    .map((pr) => ({ pr, label: PARK_LABELS.find((l) => pr.labels.includes(l)) ?? null }))
    .filter((r) => r.label)
    .map(({ pr, label }) => {
      const { reason, waits_on, from } = parkReasonOf(pr, commentsOf(pr));
      return {
        number: pr.number,
        title: pr.title ?? null,
        url: pr.html_url ?? `${REPO_URL}/pull/${pr.number}`,
        branch: pr.head?.ref ?? null,
        // THE TITLE FIRST, and `prTicketIds` for it — the convention is `T-NNNN: …`
        // and that function is the one place this repo has agreed what an id in a
        // title means (see its header on the three false accusations). The branch is
        // the fallback, read the way `branchCarries` reads one.
        ticket: prTicketIds(pr.title)[0]
          ?? (/(?:^|[^0-9a-z])t-?0*(\d{1,4})(?![0-9])/i.exec(pr.head?.ref ?? '')
            ? idOf(Number(/(?:^|[^0-9a-z])t-?0*(\d{1,4})(?![0-9])/i.exec(pr.head.ref)[1])) : null),
        label,
        reason,
        reason_from: from,
        waits_on,
        opened_at: pr.created_at ?? null,
        updated_at: pr.updated_at ?? null,
        age: elapsedWords(pr.created_at, now),
        idle: elapsedWords(pr.updated_at, now),
      };
    })
    // Oldest first: the one that has been parked longest is the one the owner has
    // been unable to see for longest, and it goes at the top of his section.
    .sort((a, b) => String(a.opened_at ?? '').localeCompare(String(b.opened_at ?? '')));

  return { ok: true, why: null, rows };
}

/* ----------------------------------------------------------------- board */

/** The board's text with its timestamps taken out — what "the same board" means. */
const boardBare = (x) => x.replace(/generated_ct.*|generated by.*/g, '');

/**
 * …and with the parked-PR reading taken out too. That section is a NETWORK reading
 * `board --parked` adds and `check` never makes, so a board built with it is not stale
 * for having it: the comparison is over what the ticket files alone determine.
 */
const boardTicketsOnly = (file, text) => (file.endsWith('.json')
  ? JSON.stringify({ ...JSON.parse(text), generated_ct: null, parked: null })
  : boardBare(text).replace(/^## ⏸ Parked pull requests[\s\S]*?(?=^## |(?![\s\S]))/m, ''));

/**
 * Render BOARD.md and tickets.json from the ticket files and, unless `write` is false,
 * settle them onto disk. `write: false` is the PLAN — the two texts exactly as a write
 * would lay them down, with nothing touched — which is how `check` asks "is the board
 * current?" without becoming the thing that makes it so (T-1341).
 */
/** The other members of a ticket's group (T-2938), from its optional `group` field. */
function groupMates(t) {
  return String(t?.group ?? '').split(',').map((x) => x.trim()).filter((x) => x && x !== t.id);
}

function generateBoard(tickets, parked = null, { write = true } = {}) {
  const at = ctFmt(new Date());
  const order = queueIds();
  const rank = (t) => { const i = order.indexOf(t.id); return i < 0 ? 9999 : i; };
  const sec = (name, list, line) => list.length
    ? `## ${name} (${list.length})\n\n${list.map(line).join('\n')}\n\n` : '';
  const row = (t) => `- **${t.id}** ${t.title}`
    + `${t.requested_by === 'owner' ? ' · **OWNER**' : ''}`
    + `${t.seen === true ? ' · SEEN' : ''}${t.needs_bake === true ? ' · needs-bake' : ''}`
    + `${t.legacy_id ? ` · was ${t.legacy_id}` : ''}`
    + `${t.state === 'claimed' || t.state === 'review' ? ` · ${t.state}` : ''}`;
  const open = tickets.filter((t) => WORKABLE.includes(t.state)).sort((a, b) => rank(a) - rank(b));
  const owner = tickets.filter((t) => t.state === 'blocked-owner');
  const tech = tickets.filter((t) => t.state === 'blocked-tech');
  const split = tickets.filter((t) => t.state === 'split');
  const working = tickets.filter((t) => t.state === 'claimed' || t.state === 'review')
    .sort((a, b) => rank(a) - rank(b));

  // FINISH ORDER, and it has to survive two eras of ticket. `closed` is the
  // Central Time DAY, which every done ticket has; `closed_at` is the instant,
  // which only tickets closed since 2026-09-03 have. So: day first, then the
  // instant inside that day, then the PR number — which rises with time and is
  // the only ordering the 300-odd older tickets carry. The ticket id is the last
  // resort and never the first, because sorting finished work alphabetically is
  // exactly the thing this section exists to stop doing.
  const byFinish = (a, b) => String(b.closed ?? '').localeCompare(String(a.closed ?? ''))
    || String(b.closed_at ?? '').localeCompare(String(a.closed_at ?? ''))
    || (Number(b.pr) || 0) - (Number(a.pr) || 0)
    || String(b.id).localeCompare(String(a.id));
  const finished = tickets.filter((t) => t.state === 'done').sort(byFinish);
  const shown = finished.slice(0, 100);

  // PARKED PULL REQUESTS GO FIRST, above the queue, because they are the only rows
  // here that no automation is coming back for (T-1576). A section that is absent
  // when nothing asked for the list, a section that says so when the list could not
  // be read, and a section with the rows in it otherwise — the middle one is the
  // whole point: an empty section and a failed call print identically, and that
  // silence is the fault this reading exists to end.
  const parkedMd = parked === null ? ''
    : !parked.ok
      ? `## ⏸ Parked pull requests — NOT READ\n\n`
        + `- This board could not read the open pull requests (${parked.why}), so it cannot`
        + ` say whether anything is parked. **This is not "nothing is parked".**\n\n`
      : parked.rows.length === 0
        ? `## ⏸ Parked pull requests (0)\n\nNothing is parked: no open pull request on`
          + ` [${REPO}](${REPO_URL}/pulls) carries \`hold\` or \`resume\`.\n\n`
        : `## ⏸ Parked pull requests — nothing automated will move these (${parked.rows.length})\n\n`
          + parked.rows.map((r) => `- **[#${r.number}](${r.url})** \`${r.label}\``
            + `${r.ticket ? ` · ${r.ticket}` : ''}`
            + ` · open ${r.age ?? 'for an unreadable time'}`
            + `${r.idle ? `, last touched ${r.idle} ago` : ''}`
            + `${r.label === 'hold' ? ' · **the owner\u2019s own park**' : ' · work the loop still owes'}`
            + `\n  - ${r.title ?? '(untitled)'}`
            + `\n  - **why:** ${r.reason ?? '_no reason written on the PR_'}`
            + `${r.waits_on ? `\n  - **waits on:** ${r.waits_on}` : ''}`).join('\n')
          + '\n\n';

  const md = `# BOARD — generated by \`tools/ticket.mjs board\`, ${at} CT. Do not edit.\n\n`
    + parkedMd
    + sec('Claimed — being worked now', working, (t) => `${row(t)}`
      + `${t.claimed_by ? ` · ${t.claimed_by}` : ''}`
      + `${t.claimed_run ? ` · [the run](${t.claimed_run})` : ''}`
      + `${t.group ? ` · one PR with ${groupMates(t).join(', ')}` : ''}`)
    + sec('In the queue, in the owner’s order', open, row)
    + sec('⏸ Waiting on an owner decision', owner, (t) => `${row(t)}\n  - **the question:** ${t.blocked_on}`)
    + sec('Blocked on tooling or another ticket', tech, (t) => `${row(t)} — ${t.blocked_on}`)
    + sec('Split into pieces (the pieces are in the queue)', split, (t) => `${row(t)}`
      + ` — ${tickets.filter((c) => c.parent === t.id).map((c) => c.id).join(', ')}`)
    + sec(`Finished, newest first${finished.length > shown.length
      ? ` — ${shown.length} of ${finished.length}; the older ones are in the ticket files` : ''}`,
    shown, (t) => `${row(t)} · ${t.closed_at ? ctFmt(t.closed_at) : t.closed}`
      + `${t.pr ? ` · [PR #${t.pr}](${prUrl(t)})` : ''}`);
  // Idempotent on purpose: only touch the files when the CONTENT changed, so a
  // regenerated-but-identical board stays byte-stable and the published mirror
  // (check_published.mjs compares it verbatim) does not go stale merely because
  // `check` ran after `publish.sh`. The timestamp is excluded from the diff and
  // only rewritten alongside a real change.
  const settle = (file, next) => {
    const cur = existsSync(file) ? readFileSync(file, 'utf8') : '';
    if (boardBare(cur) === boardBare(next)) return false;
    writeFileSync(file, next);
    return true;
  };

  const strip = tickets.map(({ file, body, error, ...rest }) => ({
    ...rest, queue_rank: WORKABLE.includes(rest.state) ? rank(rest) : null,
    // Where the file is (relative to the tickets root — folders of 250 in the tickets
    // repo) and the PR's own URL (pre-move PRs are kevinrhaas/custom's), so a reader
    // such as Manager's board needs no directory listing and no repo arithmetic.
    path: file ? path.relative(DIR, file).split(path.sep).join('/') : null,
    pr_url: rest.pr ? prUrl(rest) : null,
    ...(rest.decision === 'pending' ? decisionOf(body) : {}),
  }));
  // `parked` is an ADDITIONAL top-level key and never replaces or reshapes `tickets`:
  // Manager's 4D Board reads this file and a reader that has not been taught about
  // parked pull requests must go on working unchanged. Absent when nothing asked for
  // the list, so the file's shape still says whether the question was even put.
  // Keep the timestamp on a separate line (boardBare), but omit the
  // indentation copied to the app on every publish. Newlines inside JSON
  // strings are escaped, so no space belonging to a ticket is removed.
  const json = JSON.stringify({ project: 'chicago-4d',
    generated_ct: at, tickets: strip,
    ...(parked === null ? {} : { parked: { ok: parked.ok, why: parked.why, pulls: parked.rows } }) },
  null, 2).replace(/^ +/gm, '') + '\n';
  if (!write) return { md, json };
  settle(BOARD, md);
  const wrote = settle(JSON_OUT, json);
  // T-0154: this tool is the WRITER of tickets.json, so it carries the file to
  // the one published path publish.sh copies it to. Only on a real rewrite —
  // see MIRROR's note on why a blanket refresh would weaken check_published.
  // `wrote` OR absent — see MIRROR's note. Untracked means a clone can hold a
  // freshly generated source beside no mirror at all, which is not staleness.
  if (wrote || !existsSync(MIRROR)) mirrorTickets();
}

/**
 * Carry tickets.json to `site/4d/tickets.json`, the verbatim copy
 * `tools/publish.sh` makes and `tools/check_published.mjs` compares byte for
 * byte. Returns true when it moved bytes, so the caller can say so.
 */
function mirrorTickets() {
  if (!existsSync(path.dirname(MIRROR))) return false;   // never published: leave it that way
  const src = readFileSync(JSON_OUT);
  if (existsSync(MIRROR) && readFileSync(MIRROR).equals(src)) return false;
  writeFileSync(MIRROR, src);
  console.log('   tickets.json mirrored to site/4d/ (T-0154)');
  return true;
}

/* ----------------------------------------------------------------- check */

/**
 * Every fault this queue can be in. Returned as objects rather than strings since
 * T-1593, because the CALLER has to be able to tell the two kinds apart:
 *
 *   scope 'tickets'  the fault is in kevinrhaas/chicago-tickets — a ticket's own
 *                    front-matter, or QUEUE.md's ranking of it. A code pull request
 *                    does not carry those files, so no change it makes can clear one.
 *   scope 'code'     the fault is in THIS repository, in the diff under review, and
 *                    is the pull request's own to fix.
 *
 * `problems` is the first kind and `codeProblems` the second; the split is here rather
 * than at the twenty push sites because all but one of them is about a ticket.
 */
function check(tickets) {
  const problems = [];
  const codeProblems = [];
  const seen = new Map();
  for (const t of tickets) {
    const at = path.basename(t.file);
    if (t.error) { problems.push(`${at}: ${t.error}`); continue; }
    if (!/^T-\d{4}$/.test(t.id ?? '')) problems.push(`${at}: bad id "${t.id}"`);
    if (seen.has(t.id)) {
      problems.push(`${at}: DUPLICATE id ${t.id} (also ${seen.get(t.id)}) — two branches each `
        + 'assigned it. `node tools/ticket.mjs restamp <file>` renumbers the younger one');
    }
    seen.set(t.id, at);
    if (!STATES.includes(t.state)) problems.push(`${at}: state "${t.state}" is not one of ${STATES.join('/')}`);
    if (!EPICS.includes(t.epic)) problems.push(`${at}: epic "${t.epic}" is not one of ${EPICS.join('/')}`);
    if (!BY.includes(t.requested_by)) problems.push(`${at}: requested_by "${t.requested_by}"`);
    if (!t.title) problems.push(`${at}: no title`);
    if (t.state === 'done' && !t.pr) problems.push(`${at}: done without a pr — the closing PR is the receipt`);
    if (t.state === 'done' && !t.closed) problems.push(`${at}: done without a closed date`);
    // The instant, not just the day (since 2026-09-04). `closed` alone cannot
    // order two tickets finished on the same day, which is how the board came to
    // fall back on ticket id. Only tickets closed AFTER this landed are held to
    // it: the 312 finished before it are honest history, not a hole, and a branch
    // cut before the tool changed must still close cleanly on merge day.
    if (t.closed_at && Number.isNaN(Date.parse(t.closed_at))) {
      problems.push(`${at}: closed_at "${t.closed_at}" is not a timestamp Date.parse can read`);
    }
    if (t.state === 'done' && !t.closed_at && String(t.closed ?? '') >= CLOSED_AT_SINCE) {
      problems.push(`${at}: done on ${t.closed} without closed_at — close with `
        + '`node tools/ticket.mjs done ' + `${t.id} --pr N\`, which stamps the instant; a `
        + 'hand-written close loses the finish order');
    }
    if (t.state?.startsWith('blocked') && !t.blocked_on) {
      problems.push(`${at}: ${t.state} without blocked_on — a block with no stated question is an abandonment`);
    }
    // …AND THE OTHER HALF: a `blocked_on` that names a ticket which has FINISHED.
    // T-0465, T-0466 and T-0467 all read `blocked_on: T-0464` on the day after
    // T-0464 closed (#1257), and they are the first three lines of SOUTH THROUGH
    // TIME. Nothing had to read the field for it to do damage: a run picking work
    // off this queue opens the top ticket, sees another ticket's id in
    // `blocked_on`, and steps over it — which is how the band's lead sat unclaimed
    // while the run below it was taken. The blocker's own state is the receipt, so
    // ask it here rather than trusting the field to be swept by hand.
    // SCOPED TO TICKETS STILL IN THE QUEUE, and the scope is the whole point.
    // 16 tickets on dev named a finished blocker and only THREE of them were
    // workable — the three above. The other 13 sit on tickets that are themselves
    // `done` or `withdrawn`, where the field is honest history nobody chooses
    // work from; failing the gate on those would be 13 lines of noise guarding
    // nothing, and the next person would weaken the whole check to shut it up.
    if (WORKABLE.includes(t.state) && t.blocked_on
        && /^T-\d+$/.test(String(t.blocked_on).trim())) {
      const on = tickets.find((x) => x.id === String(t.blocked_on).trim());
      if (on && !WORKABLE.includes(on.state)) {
        problems.push(`${at}: in the queue, blocked_on ${on.id}, which is ${on.state}`
          + `${on.pr ? ` (PR #${on.pr})` : ''} — the dependency is SATISFIED, so clear the `
          + 'field. A stale one reads as a live block to anything choosing work.');
      }
    }
    if (!t.body?.trim()) problems.push(`${at}: empty body — a ticket with no ask or acceptance is a title`);
    if (!Object.keys(EFFORT).includes(t.effort)) {
      problems.push(`${at}: effort "${t.effort}" is not one of ${Object.keys(EFFORT).join('/')} `
        + `(measured in RUNS: ${Object.entries(EFFORT).map(([k, v]) => `${k} = ${v}`).join('; ')})`);
    }
    // An L in the queue is a ticket that CANNOT be finished by whoever takes it,
    // so it would produce a half-done ticket and a self-invented "(1/2)" title.
    // Sizing is the author's job, not the claimant's.
    if (t.effort === 'L' && WORKABLE.includes(t.state)) {
      problems.push(`${at}: effort L is in the queue — ${EFFORT.L}. `
        + `Run \`node tools/ticket.mjs split ${t.id} "first piece" "second piece"\`; `
        + 'the children keep its place in the order.');
    }
    if (t.state === 'split' && WORKABLE.includes(t.state)) {
      problems.push(`${at}: a split parent must not sit in the queue — its children carry the work`);
    }
    if (t.parent && !tickets.some((x) => x.id === t.parent)) {
      problems.push(`${at}: parent ${t.parent} does not exist`);
    }
  }
  // The queue must be EXACTLY the workable set: an open ticket missing from the
  // queue is invisible work, and a queued closed ticket sends an agent to a
  // ghost. Order is not checked — order is the owner's.
  const q = queueIds();
  const wantIds = tickets.filter((t) => WORKABLE.includes(t.state)).map((t) => t.id);
  const ledger = new Map(tickets.filter((t) => t.id).map((t) => [t.id, t]));
  for (const id of q) {
    // NOT IN THE LEDGER AT ALL is its own answer, and it is the one T-0217 asked
    // for: a queue line pointing at an id no ticket file carries is a line the
    // owner ranked that now sends whoever reads it to nothing. The old single
    // message called that "not an open ticket", which reads like a ticket that
    // closed — a repair (delete the line) rather than a corruption (find out
    // what was lost).
    if (!ledger.has(id)) {
      problems.push(`QUEUE.md lists ${id}, which is not in the ledger — no ticket file carries `
        + 'that id. A queue line pointing at nothing is a lost ranking, not a stale one: find '
        + 'what the line used to name before deleting it');
    } else if (!wantIds.includes(id)) {
      problems.push(`QUEUE.md lists ${id}, which is not an open ticket (state ${ledger.get(id).state})`);
    }
  }
  for (const id of wantIds) {
    if (!q.includes(id)) problems.push(`open ticket ${id} is missing from QUEUE.md — append it, do not reorder`);
  }
  const dupQ = q.filter((id, i) => q.indexOf(id) !== i);
  for (const id of new Set(dupQ)) problems.push(`QUEUE.md lists ${id} twice`);

  // T-1518. A BLOCKED TICKET IS VISIBLE OR IT IS LOST, and for a month thirteen of
  // them were lost. `blocked-owner` and `blocked-tech` are deliberately outside
  // WORKABLE — they must not be offered as work — and the consequence was never
  // decided: QUEUE.md carries the workable states, so a block dropped the ticket out
  // of the file altogether. Measured on dev 2026-09-21: NINETEEN live tickets in no
  // band at all, thirteen of them waiting on an owner ruling, the oldest opened
  // 2026-08-21. The one class that most needs the owner's eyes was the one class the
  // owner could not see.
  //
  // Band 8b carries them as COMMENTED lines, the way band 8's HOLD list does, so they
  // are visible to a reader and still invisible to the parser. This asks both
  // directions, because either alone rots: a blocked ticket missing from the band is
  // the fault itself returning, and a band line for a ticket that has since unblocked
  // is the band describing a queue that no longer exists.
  // THE TEST IS "NAMED ANYWHERE IN THE FILE", not "carries my prefix". Band 8's HOLD
  // list already holds seven blocked-tech tickets and has since long before this, and
  // a first cut that demanded `# BLOCKED-TECH` reported every one of them as invisible
  // while they sat two screens up in plain sight. A gate that would force a migration
  // to satisfy itself is measuring its own convention rather than the thing it is for.
  const queueSrc = readFileSync(QUEUE, 'utf8');
  const named = new Set([...queueSrc.matchAll(/\bT-\d{3,5}\b/g)].map((m) => m[0]));
  for (const t of tickets) {
    if (!t.state?.startsWith('blocked')) continue;
    if (!named.has(t.id)) {
      problems.push(`${t.id} is ${t.state} and is named nowhere in QUEUE.md — add it to `
        + '`--- 8b. BLOCKED AND WAITING` as a commented `# BLOCKED-OWNER`/`# BLOCKED-TECH` '
        + 'line (or to band 8s HOLD list where it belongs there). A block nobody can see '
        + 'is an abandonment with a state on it.');
    }
  }
  // …AND THE OTHER DIRECTION, scoped to band 8b's own lines, because those are the ones
  // this file writes and is therefore answerable for. A line saying a ticket waits on
  // the owner, for a ticket that has since unblocked, is worse than no line: it is read
  // as current.
  // …AND ONCE (T-1541). Two branches that each wrote the same block left T-1532 and
  // T-1536 standing twice in the band; the queue's own duplicate check reads only
  // uncommented lines, so nothing saw it. A band line is a claim about one ticket, and
  // two of them disagree the moment either is edited.
  const bandIds = [...queueSrc.matchAll(/^#\s*BLOCKED-(?:OWNER|TECH)\s+(T-\d+)/gm)].map((m) => m[1]);
  for (const id of new Set(bandIds.filter((id, i) => bandIds.indexOf(id) !== i))) {
    problems.push(`QUEUE.md band 8b lists ${id} twice — keep one line; \`ticket.mjs block\` `
      + 'writes it, and re-blocking replaces it');
  }
  for (const m of queueSrc.matchAll(/^#\s*BLOCKED-(?:OWNER|TECH)\s+(T-\d+)/gm)) {
    const t = ledger.get(m[1]);
    if (!t) {
      problems.push(`QUEUE.md band 8b lists ${m[1]}, which no ticket file carries`);
    } else if (!t.state?.startsWith('blocked')) {
      problems.push(`QUEUE.md band 8b lists ${m[1]} as blocked, but it is ${t.state} — `
        + 'take the line out; a band that describes a queue which has moved on is read '
        + 'as current.');
    }
  }

  // THE LABEL HAS TO NAME THE TICKET (T-0217). Every gate above reads the id and
  // nothing else, so a line carrying one ticket's id and another's title passes
  // all of them: both ids are real, both are open, neither is duplicated. That is
  // exactly the residue `restamp`'s wrong-line bug left on 2026-08-27, and it is
  // what an agent reading QUEUE.md top-down goes and builds. The label is
  // regenerated from `title:`, so the ticket wins and the line is repairable by
  // hand in one edit — the message says which line and what it should read.
  queueLines().forEach((l, n) => {
    const id = queueId(l);
    const t = id && ledger.get(id);
    if (!t || !t.title) return;
    const label = queueLabel(l);
    if (label !== t.title) {
      problems.push(`QUEUE.md line ${n + 1} labels ${id} "${label || '(nothing)'}", but that `
        + `ticket is titled "${t.title}" — the ticket wins; rewrite the line as `
        + `\`${id} — ${t.title}\``);
    }
  });

  // THE PAIR IS COMPARED, NEVER WRITTEN (T-1341). This used to call generateBoard()
  // and so MATERIALISE the pair on its way past, on the T-0937 reasoning that the gate
  // is the one thing guaranteed to run everywhere. That made it a check that repairs —
  // T-0856 one tool over: on a tree whose board was stale it rewrote tickets.json, the
  // site mirror and BOARD.md and then reported clean, so the drift was gone before
  // anyone looked; and inside check.sh's job pool it was a write to shared state while
  // the steps beside it read the same tree. Both readers that need the pair build it
  // themselves now — publish.sh runs `board` before it copies, and settle.yml runs
  // `board --parked` — so `check` only asks.
  //
  // ABSENT IS NOT STALE, and that half of T-0937 still holds: a fresh clone that has
  // never built the pair has no copy to disagree with the tickets, and failing it would
  // fail every CI checkout for not having run a build step. Only a pair that EXISTS and
  // says something the ticket files no longer do is a finding. Scope 'code': both files
  // are gitignored build products of this working tree, so a stale one is this tree's
  // own state and no tickets-repo change clears it — `board` does.
  const plan = generateBoard(tickets, null, { write: false });
  for (const [file, next] of [[BOARD, plan.md], [JSON_OUT, plan.json]]) {
    if (!existsSync(file)) continue;
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    let same;
    try {
      same = boardTicketsOnly(file, readFileSync(file, 'utf8')) === boardTicketsOnly(file, next);
    } catch (e) {
      same = false;   // a tickets.json that does not parse is stale by any reading
    }
    if (!same) {
      codeProblems.push(`${rel} is STALE — it no longer says what the ticket files say. `
        + '`check` reports this and does not repair it (T-1341); regenerate with '
        + '`node tools/ticket.mjs board` (publish.sh runs it for you).');
    }
  }

  // THE MIRROR PIN (T-0154). `mirrorTickets` above hard-codes where publish.sh
  // puts this file, which is a second copy of one fact — the failure mode this
  // whole tool's design rules are written against. So the fact is pinned: if the
  // copy in publish.sh moves or goes away, this says so rather than letting the
  // two drift into silently mirroring different paths.
  if (existsSync(PUBLISH_SH) && !readFileSync(PUBLISH_SH, 'utf8').includes(PUBLISH_PIN)) {
    // …and this one is THIS repository's, in the diff under review: `tools/publish.sh`
    // and `tools/ticket.mjs` are both files a code pull request changes, so it is the
    // pull request's own to fix and fails its gate (T-1593).
    codeProblems.push(`tools/publish.sh no longer contains \`${PUBLISH_PIN}\`, which is the copy `
      + 'this tool mirrors on its behalf (T-0154). Reconcile them: change MIRROR in '
      + 'tools/ticket.mjs to publish.sh\'s new destination, or drop the mirroring if '
      + 'publish.sh has stopped carrying tickets.json at all.');
  }
  return [
    ...codeProblems.map((text) => ({ text, scope: 'code' })),
    ...problems.map((text) => ({ text, scope: 'tickets' })),
  ];
}

/**
 * Who filed the ticket a fault is about, read off the ticket and off the tickets
 * repository's own history — so a WARN about somebody else's filing names the filing
 * (T-1593). Best-effort and message-only: the verdict never depends on it, so an
 * unresolvable id or a clone with no history just omits the line.
 */
function filingOf(problem, tickets) {
  const id = (/\bT-\d{4}\b/.exec(problem.text) ?? [])[0];
  if (!id) return null;
  const t = tickets.find((x) => x.id === id);
  if (!t) return null;
  const who = [t.opened ? `filed ${t.opened}` : null, t.requested_by ? `by ${t.requested_by}` : null]
    .filter(Boolean).join(' ');
  let commit = null;
  if (inRepoMode() && t.file) {
    const r = tgit(['log', '-1', '--format=%h %s', '--', path.relative(DIR, t.file)]);
    if (r.status === 0) commit = (r.stdout || '').trim().split('\n')[0] || null;
  }
  return [who || null, commit ? `chicago-tickets ${commit}` : null].filter(Boolean).join(' · ') || null;
}

/* ----------------------------------------------- the tickets repository */

/** One PR by number, or null — the object-shaped twin of restGet. */
function restGetOne(pathAndQuery) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  const attempts = [
    ['gh', ['api', '-H', 'Accept: application/vnd.github+json', pathAndQuery]],
    ['curl', ['-sS', '--max-time', '25', '-H', 'Accept: application/vnd.github+json',
      ...(token ? ['-H', `Authorization: Bearer ${token}`] : []),
      `https://api.github.com/${pathAndQuery}`]],
  ];
  for (const [bin, argv] of attempts) {
    const r = spawnSync(bin, argv, { encoding: 'utf8', timeout: 30_000, maxBuffer: 16 * 1024 * 1024 });
    if (r.error || r.status !== 0 || !r.stdout) continue;
    try {
      const body = JSON.parse(r.stdout);
      if (body && typeof body === 'object' && !Array.isArray(body) && body.number) return normalizePull(body);
    } catch { /* not JSON — try the next transport */ }
  }
  return null;
}

/** How old a claim is, in hours, or null when nothing says. `claimed_at` is exact;
 *  a claim written before it existed carries only `claimed_by`'s Central-time text. */
function claimAgeHours(t) {
  let at = t.claimed_at ? Date.parse(t.claimed_at) : NaN;
  if (!Number.isFinite(at) && t.claimed_by) {
    const m = String(t.claimed_by).match(/(\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}(?::\d{2})? [AP]M)/);
    if (m) at = Date.parse(`${m[1]} GMT-0500`);   // CDT; an hour's error either way is inside RUN_HOURS' slack
  }
  return Number.isFinite(at) ? (Date.now() - at) / 3.6e6 : null;
}

/** Has this claim outlived its run, so that `claim` would take it? (T-1612.) The ONE
 *  place the rule lives: `claim` refuses below it and steals at or above it, and `list`
 *  prints the same verdict on the ticket's line. Before this, `list --workable` said
 *  `claimed` and nothing else, and the picking rule says skip a claimed ticket — so
 *  T-1444's dead claim parked a queue row for 131.8 hours that `claim` would have
 *  taken without argument. An unreadable age is a live claim: the benefit of the doubt
 *  `claim` gives it. */
function claimIsDead(t) {
  const age = claimAgeHours(t);
  return t.state === 'claimed' && age !== null && age >= RUN_HOURS;
}

/**
 * T-2138. THE OPEN PULL REQUESTS THAT CARRY A TICKET, BY TITLE OR BY BRANCH.
 *
 * A branch name is a convention and a PR title is another, and a session working by
 * hand keeps only the second: the owner's project-thread session opened #449 on
 * `claude/project-thread-gfksyy`, titled `T-2122: …`. Every instrument that read
 * branches saw nothing, T-2122's claim aged past RUN_HOURS, `claim` stole it, and a
 * slice rebuilt the whole fix — gated it green at both viewports — before finding #449
 * merged on top of it (2026-10-05, run 37307506107). So the open-PR question reads the
 * title (`prTicketIds`, the id in the one position the convention reserves) as well as
 * the branch, and `claim`, `split` and `inflight` all ask it here.
 *
 * OWN is a PR on the branch this checkout stands on — finishing your own PR is not a
 * rival to it. `open` null (the list was unreadable) answers nothing either way; the
 * caller says so rather than concluding anything from it.
 */
function openPullsCarrying(t, open, here = currentBranch()) {
  const rival = []; const own = [];
  for (const p of open ?? []) {
    if (!p || (p.state && p.state !== 'open')) continue;
    const ref = p.head?.ref ?? '';
    if (!prTicketIds(p.title).includes(t.id) && !branchCarries(ref, t.id)) continue;
    ((ref && ref === here) ? own : rival).push(p);
  }
  return { rival, own };
}

/** `--pr-json <file>`: a constructed PR list, `[pull]` or `{ pulls: [pull] }`, read
 *  through `normalizePull` exactly as the API's answer is (T-1427). Undefined when the
 *  flag is absent, so the caller asks GitHub; null when the file holds no list. */
function pullsFromFlag() {
  const prJson = flag('pr-json');
  if (typeof prJson !== 'string') return undefined;
  const raw = JSON.parse(readFileSync(prJson, 'utf8'));
  const list = Array.isArray(raw) ? raw : raw?.pulls;
  return Array.isArray(list) ? list.map(normalizePull) : null;
}

/**
 * T-1344. WHO IS ALREADY ON A TICKET THAT IS ABOUT TO BE SPLIT.
 *
 * The claim lock is per id, and a split mints NEW ids out of an old one. So a parent
 * somebody holds becomes children nobody does, and the queue offers them at once.
 * Measured 2026-09-18: T-1144 held `claim/t-1144` and an open PR when it was split into
 * T-1333/T-1334 (#1471). The in-flight run retargeted onto T-1333 and opened #1477; a
 * fresh run claimed T-1333 from the queue and opened #1480. Both built the same
 * acceptance (five overlapping files) and #1477 was closed as the duplicate. Both
 * claims were valid under the rules as they stood. The lock did its job; the split
 * was the gap, and only the splitter is in a position to see it.
 *
 * So the splitter asks, at the one moment it matters, the same questions `claim` and
 * `inflight` ask:
 *   - the CLAIM in the ticket's own front matter (local; in repo mode the authority),
 *     and in embedded mode the `claim/t-NNNN` marker on the remote as well;
 *   - an OPEN PULL REQUEST: a ticket in `review` names its PR locally, and the REST
 *     list of open PRs catches one whose title or branch carries the id. That second
 *     signal is not local, which is why `--pr-json` exists: the self-test asserts the
 *     reading, not today's GitHub. An unreadable list is a NOTE and never a refusal,
 *     because a network blip must not be able to stop a run.
 *
 * Each signal is sorted into OWN or RIVAL. Splitting your own claim mid-run is the
 * documented remedy (AGENTS.md), so it is never refused; what it gets instead is the
 * record on the children (see `split`). A dead claim (RUN_HOURS) is neither: `claim`
 * would steal it, so it does not hold the ticket.
 */
function liveWorkOn(t, { pulls = undefined, lockless = false } = {}) {
  const rival = []; const own = []; const notes = [];
  const here = currentBranch();
  const me = runUrl();
  if (t.state === 'claimed' && !claimIsDead(t)) {
    const line = `claim — ${sinceWords(claimAgeHours(t))}, ${t.claimed_by ?? 'holder unknown'}`
      + `${t.claimed_run ? ` (${t.claimed_run})` : ''}`;
    // Both null is a hand claim split by hand, which is one operator, not two.
    ((t.claimed_run ?? null) === me ? own : rival).push(line);
  }
  if (!inRepoMode() && !lockless) {
    const m = inspectClaim(t.id);
    if (m.sha && !markerDead(m.ageHours)) {
      const first = (m.by ?? '').split('\n')[0];
      // This checkout's own claim says so in its front matter; anyone else's does not.
      const mine = t.state === 'claimed' && !!t.claimed_by && first.includes(t.claimed_by);
      if (!mine) rival.push(`${claimBranch(t.id)} on the remote — ${sinceWords(m.ageHours)}, ${first || 'holder unknown'}`);
    }
  }
  if (t.state === 'review' && t.pr) rival.push(`PR #${t.pr} — the ticket is in review, so its PR is open`);
  const open = pulls !== undefined ? pulls : restGet(`repos/${REPO}/pulls?state=open&per_page=100`);
  if (open === null) notes.push('the open pull requests could not be read, so only the claim was checked');
  else {
    const carrying = openPullsCarrying(t, open, here);
    const line = (p) => `PR #${p.number} on ${p.head?.ref || 'an unknown branch'} — ${p.title}`;
    own.push(...carrying.own.map(line));
    // The review ticket's own PR was said above.
    rival.push(...carrying.rival.filter((p) => !(t.state === 'review' && String(p.number) === String(t.pr))).map(line));
  }
  const branches = remoteBranches()
    .filter((b) => b.name !== here && !isClaimMarker(b.name) && !isIdLock(b.name) && branchCarries(b.name, t.id))
    .map((b) => b.name);
  return { rival, own, notes, branches, here: here && branchCarries(here, t.id) ? here : null, me };
}

/**
 * ONE RUN PER HOUSE AT A TIME (owner, 2026-10-19: "serialize tickets per house").
 *
 * Every Prairie Avenue 1904 ticket that moves a house rebakes it, and a bake rewrites
 * that house's shared assets: the stone-occlusion atlas, both manifests, the K01
 * baseline, the recovery package. Two branches rebaking one house therefore conflict
 * in content no lap will hand-merge, and whichever merges second rebakes again. On
 * 2026-10-19 three slices held Glessner at once (#1090 T-2858, #1091 T-2868, #1094
 * T-2870). Each passed its own gate, each conflicted with the others' bakes, and their
 * full smoke runs queued behind one another for three hours and were cancelled.
 * So a house's tickets are worked one after another, like the Glessner finish chain
 * (owner, 2026-10-10: "one at a time").
 *
 * The house comes from the ticket: an explicit `house:` in its front matter wins.
 * Otherwise, for the 1904 programme (epic SOUTH_TIME) only, it is read from the head of
 * the title, which that programme writes as the house: "Glessner's …", "Keith's …",
 * "1637 Prairie's …", "1623's …", "Finish 1801 Kimball …". The three houses its
 * titles name by family are keyed to their numbers, so "Keith's" and "1808 Prairie's"
 * are one house. Anything else answers null and is never held back.
 */
const HOUSE_BY_NAME = { glessner: '1800', keith: '1808', kimball: '1801' };
function houseOf(t) {
  if (t?.house) return String(t.house).trim().toLowerCase();
  if (t?.epic !== 'SOUTH_TIME') return null;
  const title = String(t.title ?? '').trim();
  const num = /^(?:(?:Refine|Finish|Build|Verify)\s+)?(\d{4})\b/.exec(title);
  if (num) return num[1];
  const name = /^([A-Z][A-Za-z]+)(?:['\u2019]s\b|:)/.exec(title);
  if (name) return HOUSE_BY_NAME[name[1].toLowerCase()] ?? name[1].toLowerCase();
  return null;
}

/** The other work in flight on T's house: a live claim, a ticket in review (its PR is
 *  open), or an open PR whose title carries a ticket of the same house. `open` null or
 *  undefined reads the tickets alone, which is what `list` does to stay off the network.
 *  `exempt` names tickets the asking run itself holds (`claim … --with T-A`: the group it
 *  is growing), whose claims are not somebody else's work in flight; an open PR is never
 *  exempt. */
function houseRivals(t, tickets, open = null, exempt = null) {
  const house = houseOf(t);
  if (!house) return { house: null, rivals: [] };
  const rivals = new Map();
  for (const o of tickets) {
    if (o.id === t.id || houseOf(o) !== house) continue;
    // A ticket of the group THIS run is growing is not a rival to its next one (T-2938): a
    // group on one house is still one run on that house, which is all the rule asks.
    if (exempt?.has(o.id)) continue;
    if (o.state === 'claimed' && !claimIsDead(o)) rivals.set(o.id, `${o.id} claimed ${sinceWords(claimAgeHours(o))} — ${o.title}`);
    else if (o.state === 'review' && o.pr) rivals.set(o.id, `${o.id} in review, PR #${o.pr} open — ${o.title}`);
  }
  for (const p of open ?? []) {
    if (!p || (p.state && p.state !== 'open')) continue;
    for (const id of prTicketIds(p.title)) {
      const o = tickets.find((x) => x.id === id);
      if (o && o.id !== t.id && !rivals.has(o.id) && houseOf(o) === house) {
        rivals.set(o.id, `${o.id} — PR #${p.number} on ${p.head?.ref || 'an unknown branch'} is open — ${o.title}`);
      }
    }
  }
  return { house, rivals: [...rivals.values()] };
}

/** The owner question an `ask` wrote into a ticket body, read back for the board. */
export function decisionOf(body) {
  const sec = /\n## Decision needed\n([\s\S]*?)(?=\n## |$)/.exec(`\n${body ?? ''}`)?.[1] ?? '';
  const question = /\*\*Question:\*\*\s*(.+)/.exec(sec)?.[1]?.trim() ?? null;
  const decision_options = [...sec.matchAll(/^- \(([a-z])\)\s+(.+)$/gm)].map((m) => ({ key: m[1], label: m[2].trim() }));
  const decision_rec = /\*\*Recommendation:\*\*\s*(.+)/.exec(sec)?.[1]?.trim() ?? null;
  return { decision_question: question, decision_options, decision_rec };
}

/** Write (or rewrite) the `#   ? T-NNNN DECISION:` line directly under the ticket's
 *  queue line. Returns false when the ticket has no queue line to sit under. */
function queueSetDecisionComment(id, comment) {
  const lines = queueLines().filter((l) => !isDecisionComment(l, id));
  const at = lines.findIndex((l) => queueId(l) === id);
  if (at < 0) return false;
  if (comment) lines.splice(at + 1, 0, comment);
  writeFileSync(QUEUE, lines.join('\n').replace(/\n+$/, '\n'));
  return true;
}

/** Band 8b's commented `# BLOCKED-OWNER T-NNNN …` line and its indented continuation
 *  lines — taken out when the ticket is asked instead of blocked. */
function queueDropBlockedLines(id) {
  const lines = queueLines();
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^#\\s*BLOCKED-(?:OWNER|TECH)\\s+${id}\\b`).test(lines[i])) {
      while (i + 1 < lines.length && /^#\s{3,}\S/.test(lines[i + 1]) && !/^#\s*BLOCKED-/.test(lines[i + 1])) i += 1;
      continue;
    }
    out.push(lines[i]);
  }
  writeFileSync(QUEUE, out.join('\n').replace(/\n+$/, '\n'));
}

/** THE BAND 8b LINE IS THE TOOL'S TO WRITE (T-1541). `block` took a ticket out of the
 *  queue and wrote nothing in its place, so the line T-1518's gate demands was written
 *  by hand: T-1479 stood in no band at all until a run's gate caught it, and two
 *  branches that each hand-wrote the same block left T-1532 and T-1536 standing twice
 *  in the band. So `block` writes the line itself, dropping any line the ticket already
 *  has first (a re-block, owner to tech, replaces rather than adds), and every verb that
 *  takes a ticket out of `blocked-*` drops it again. Placed at the foot of band 8b's
 *  entries; a queue with no band 8b gets the heading, above band 9 where there is one. */
const BLOCKED_BAND = '# --- 8b. BLOCKED AND WAITING — every ticket that is not workable and not finished';
const BLOCKED_TITLE_MAX = 120;
function queueWriteBlockedLine(t) {
  queueDropBlockedLines(t.id);
  const title = t.title.length > BLOCKED_TITLE_MAX ? `${t.title.slice(0, BLOCKED_TITLE_MAX - 1)}…` : t.title;
  const kind = t.state === 'blocked-owner' ? 'OWNER' : 'TECH';
  const rows = [`# BLOCKED-${kind} ${t.id} (opened ${t.opened ?? '?'}, ${t.epic ?? '?'}) — ${title}`];
  if (t.blocked_on) rows.push(`#     waits: ${String(t.blocked_on).replace(/\s+/g, ' ').trim()}`);
  const lines = queueLines();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  let head = lines.findIndex((l) => /^# --- 8b\./.test(l));
  if (head < 0) {
    const nine = lines.findIndex((l) => /^# --- 9\./.test(l));
    head = nine < 0 ? lines.length : nine;
    lines.splice(head, 0, BLOCKED_BAND, ...(nine < 0 ? [] : ['#']));
  }
  let end = lines.findIndex((l, i) => i > head && /^# --- /.test(l));
  if (end < 0) end = lines.length;
  let at = end;
  while (at - 1 > head && /^#?\s*$/.test(lines[at - 1])) at -= 1;
  lines.splice(at, 0, ...rows);
  writeFileSync(QUEUE, `${lines.join('\n')}\n`);
}

/** A SUCCESSOR TAKES ITS PREDECESSOR'S PLACE (owner, 2026-10-10: "One at a time"). Five
 *  kit tickets that all rebuild the same house, 1808 Prairie, were open as five PRs at
 *  once; only one could land at a time and every merge sent the other four round again.
 *  So such work is chained: each waits as `blocked-tech` with `blocked_on: T-NNNN` (or
 *  `T-NNNN — why`), naming the one before it. When `settle` sees that ticket's PR merge,
 *  this reopens every ticket waiting on it in the merged ticket's own queue line, so the
 *  chain moves on its own and keeps the place the owner ranked. Anything longer than a
 *  bare id, such as "T-0252 shared export decision, T-1357 bundle", is a person's call
 *  and stays blocked. Call it before the merged ticket's line is removed. */
const SUCCESSOR_OF = /^(T-\d{4})(?:\s+—\s|\s*$)/;
function unblockSuccessors(done, tickets) {
  const next = tickets.filter((s) => s.state === 'blocked-tech'
    && SUCCESSOR_OF.exec(String(s.blocked_on ?? '').trim())?.[1] === done.id);
  for (const s of [...next].reverse()) {
    // The block's reason often carries findings (T-2317's held the plate it must
    // follow), and `blocked_on` is cleared here, so the note keeps it word for word.
    const why = String(s.blocked_on).trim();
    s.state = 'open'; s.blocked_on = null;
    s.body = `${String(s.body ?? '').replace(/\s*$/, '')}\n\n**Unblocked ${today()}:** ${done.id} merged (PR #${done.pr}); this took its place in the queue. The block read: ${why}\n`;
    writeTicket(s); queueDropBlockedLines(s.id);
    if (queueInsertAfter(s, done.id)) {
      console.log(`  ${s.id} unblocked — ${done.id} merged; it takes ${done.id}'s queue line`);
    } else if (queueInsertBelowBand9(s)) {
      console.log(`  ${s.id} unblocked — ${done.id} merged with no queue line; it opens at the head of the band below band 9`);
    } else {
      queueAppend(s);
      console.log(`  ${s.id} unblocked — ${done.id} merged with no queue line; appended to QUEUE bottom`);
    }
  }
  return next.length;
}

const DECISION_BAND = '# --- 0. WAITING ON THE OWNER — answer on Manager\'s 4D Board; runs skip these until answered';
/** A ticket with no place in the queue (it was blocked) goes into band 0, at the very
 *  top where the owner looks first. Its `decision: pending` keeps it out of the
 *  workable list, so being at the top never makes it the next run's work. */
function queueInsertDecisionBand(t) {
  const lines = queueLines();
  let at = lines.indexOf(DECISION_BAND);
  if (at < 0) {
    // Just above the first band heading, or the first ticket line if there is none.
    let first = lines.findIndex((l) => /^#\s*---/.test(l));
    if (first < 0) first = lines.findIndex((l) => queueId(l));
    if (first < 0) first = lines.length;
    lines.splice(first, 0, DECISION_BAND);
    at = first;
  }
  let end = at + 1;
  while (end < lines.length && (queueId(lines[end]) || isDecisionComment(lines[end]))) end += 1;
  lines.splice(end, 0, `${t.id} — ${t.title}`);
  writeFileSync(QUEUE, lines.join('\n').replace(/\n+$/, '\n'));
}

/** After a rebase, a ticket id this command minted may have been taken by another
 *  writer in the meantime (the files differ by slug, so git saw no conflict). Give
 *  ours the next free number, and carry its queue line with it. */
function renumberCollisions(mintedFiles) {
  for (const [i, file] of mintedFiles.entries()) {
    if (!existsSync(file)) continue;
    const mine = parseTicket(file);
    const all = loadAll();
    if (all.filter((t) => t.id === mine.id).length < 2) continue;
    const next = idOf(Math.max(...all.map((t) => Number(String(t.id).slice(2)) || 0)) + 1);
    const old = mine.id;
    mine.id = next;
    const dest = ticketPath(next, mine.title);
    writeTicket({ ...mine, file });
    renameSync(file, dest);
    const lines = queueLines().map((l) => (queueId(l) === old && queueLabel(l) === mine.title
      ? l.replace(old, next) : l));
    writeFileSync(QUEUE, lines.join('\n').replace(/\n+$/, '\n'));
    mintedFiles[i] = dest;
    console.log(`   ${old} was taken by another writer meanwhile — this ticket is ${next} now`);
  }
}

/* ------------------------------------------------------------------ main */

const [cmd, ...args] = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : (args[i + 1] ?? true); };
const has = (name) => args.includes(`--${name}`);
// The ticket ids a command was given, in order, once each — `claim A B C`, `done A B --pr N`
// (T-2938). An id that is a flag's VALUE (`list --group T-2938`) is not one of them.
const VALUE_FLAGS = new Set(['by', 'run', 'pr-json', 'pr', 'why', 'group', 'limit', 'state', 'on', 'with']);
const idArgs = () => [...new Set(args
  .filter((a, i) => /^T-\d{4}$/i.test(a) && !(i > 0 && VALUE_FLAGS.has(String(args[i - 1]).replace(/^--/, ''))))
  .map((a) => a.toUpperCase()))];
// Commands that change a ticket, and so must end on the tickets repo's main (repo mode).
const MUTATING = new Set(['new', 'claim', 'done', 'block', 'unblock', 'withdraw', 'restamp',
  'split', 'prune', 'ask', 'settle', 'sync', 'release']);
let commitMessage = null;     // a case may name its own commit; the default names the command
let mintedFiles = [];         // tickets this command created, for renumberCollisions
let published = false;        // a case that pushed for itself (claim) sets this
// Not before `sync`: its whole job is to publish edits already sitting in the clone, and
// a pull over them either fails (dirty tree) or, with --autostash, would lay them on top
// of someone else's change unseen. Its push rebases, and a conflict there is refused.
if (inRepoMode() && MUTATING.has(cmd) && cmd !== 'sync') {
  refuseStrayEdits(cmd, args.filter((a) => /^T-\d{4}$/i.test(a)).map((a) => a.toUpperCase()));
}
if (inRepoMode() && ((MUTATING.has(cmd) && cmd !== 'sync') || ['list', 'inflight'].includes(cmd))) pullTickets();
const tickets = loadAll();

// CLOSING THE LAST CHILD OF A SPLIT KILLS THE PARENT, AND NOTHING SAID SO.
//
// A split parent counts as live work only while a child is still open (`split_live`);
// close the last one and the parent is spent, and every research unit that defers to
// it by id is stranded exactly as it would be behind a done ticket (T-1237). The
// ledger refuses those units, so the re-derivation fails — but it fails on the
// MERGE, in a tool the closing PR never runs, long after the author has stopped
// looking. The author cannot see it on their own branch either: there the parent
// still has an open child, which is the one they are closing.
//
// Three times on 2026-09-18: #1452 closed T-1313 and stranded nine units on T-1170;
// #1454 closed T-1311 and stranded seven on T-1180. Each cost a full re-derive to
// discover and a merge round to repair.
//
// This does not refuse the close — the close is usually right, and what the stranded
// units need is a new owner, which is a judgement. It says so at the moment the
// author can still act on it, and names what to look for.
function warnIfThisClosedASplit(closed, all) {
  const parentId = closed.parent;
  if (!parentId) return;
  const parent = all.find((t) => t.id === parentId);
  if (!parent || parent.state !== 'split') return;
  const siblings = all.filter((t) => t.parent === parentId);
  const live = siblings.filter((t) => WORKABLE.includes(t.state));
  if (live.length) return;
  console.log('');
  console.log(`  NOTE: ${closed.id} was the last open child of ${parentId}, which is `
    + `\`split\`. A split parent whose children have all closed is SPENT WORK, and any`);
  console.log('  research unit that defers to it by id is now stranded (T-1237). That fails');
  console.log('  the re-derivation, in a tool this PR does not run — so check it here:');
  console.log('');
  console.log(`      grep -rn '"${parentId}"' chicago/4d/tools/*.py chicago/4d/data/research/spend_rulings.json`);
  console.log('');
  console.log('  Anything that hands units to it needs a LIVE owner before this merges.');
}

switch (cmd) {
  /**
   * THE BUDGET (T-1295). Filing is free and working is not, so an unbudgeted `new` is the
   * one lever every run can pull and none of them feels the cost of. Owner, 2026-09-17:
   * "we spent all night and all day working on the research spend and we still have the
   * same number of tickets we started with … I don't want too many tickets and not making
   * any progress."
   *
   * TWO CEILINGS, BOTH REFUSABLE IN WRITING. A branch may add at most NEW_PER_BRANCH
   * tickets, and nothing may be filed once the queue is at QUEUE_CEILING lines. Either
   * refusal is overridden by `--anyway --why "<reason>"`, and the reason is WRITTEN INTO
   * THE TICKET under its own heading — the same trade as `Changelog: none — <why>` and the
   * liberty ledger: a person had to decide and had to sign it.
   *
   * IT IS NOT A BAN ON FILING, it is a prompt to do the cheaper thing first, which the
   * queue's own header already asks for: "Add findings to an existing ticket first." A
   * finding appended to the ticket it was found in costs nothing to read and nothing to
   * schedule; the same finding as a new line costs a claim, a branch, a gate and a merge.
   *
   * SPLIT IS DELIBERATELY EXEMPT. Splitting is how an oversized ticket becomes workable,
   * the gate already REFUSES an effort-L ticket in the queue, and a split replaces its
   * parent rather than adding to the pile.
   */
  case 'new': {
    // Every flag's VALUE has to come out of the title too, or the reason a run gives for
    // filing over the budget ends up IN the ticket's name — caught by case 18 the day the
    // budget shipped, which produced `T-4141-filed-over-the-budget-it-blocks-a-merge-...`.
    const title = args.filter((a) => !a.startsWith('--')
      && a !== flag('epic') && a !== flag('by') && a !== flag('effort') && a !== flag('legacy')
      && a !== flag('after') && a !== flag('why') && a !== flag('base') && a !== flag('blocks')
      && a !== flag('kind')).join(' ');
    if (!title) { console.error('usage: ticket.mjs new "title" [--kind perf|building|ops] [--after T-NNNN [--blocks "<why>"]] [--epic E] [--by owner|loop|steward] [--seen] [--needs-bake] [--effort M] [--legacy OLD-ID] [--anyway --why "<reason>"]\n'
      + '  --kind K        where a follow-up that is not the owner\'s goes (T-2940): perf → the foot of\n'
      + '                  band 1; building → under that building\'s own last queue line; ops → the foot\n'
      + '                  of band 9. Default: inferred from the title (a performance word → perf, a\n'
      + '                  house → building), else ops\n'
      + '  --after T-NNNN  place the new line directly under that ticket, inside its band. For a\n'
      + '                  filing that is not the owner\'s, an anchor outside its kind\'s place is honoured\n'
      + '                  only with --blocks (ops: an anchor above band 9, as since 2026-09-27)\n'
      + '  --blocks "<why>" dev\'s gate is red, or the build being worked (or the next 5C/5D row)\n'
      + '                  cannot finish without this — the reason is written into the ticket'); process.exit(1); }
    // `flag` returns `true` for a flag written last and the NEXT flag for one written bare,
    // so only a real string counts as a reason.
    const blocksRaw = flag('blocks');
    const blocks = typeof blocksRaw === 'string' && !blocksRaw.startsWith('--') && blocksRaw.trim() ? blocksRaw : null;
    if (has('blocks') && !blocks) {
      console.error('`--blocks` was written with no reason after it.');
      console.error('Say what it blocks: dev\'s gate is red on it, or which build ticket cannot finish');
      console.error('without it. The reason is written into the ticket, where the owner will read it.');
      process.exit(1);
    }

    /**
     * THE FILING FAULT IS CAUGHT AT FILING (T-1593), because it is the only place one
     * person can fix it in one command.
     *
     * `check` refuses an effort-L ticket in the queue and is right to: an L is MORE THAN
     * ONE RUN, so whoever claims it cannot finish it, and saying so loudly is the point.
     * But the state that step reads lives in the TICKETS repository, which is not in any
     * code PR's diff — so the red belongs to every open pull request at once and to none
     * of them in particular. Measured 2026-09-25: T-1585 and T-1586 were filed as L at
     * 23:07Z, and the gate on #51 — a PR whose whole diff was AGENTS.md, a changelog entry
     * and three files under tools/ — came back red on `ticket queue` at 23:44Z. Nothing
     * #51 could do would clear it; it merged with GH_REST_MERGE_BLIND=1 and the reason
     * written on the PR, which is the escape hatch working and not a thing to need.
     *
     * So the queue rule is not weakened, it is MOVED FORWARD: an unsplit L never enters
     * QUEUE.md, and the person refused is the one who has the ticket in their head.
     * `--anyway` cannot reach this — it overrides the ticket BUDGET, a judgement about
     * whether a finding deserves a line, and there is no corresponding judgement here:
     * the gate refuses an L unconditionally, so filing one anyway would only choose whose
     * pull request goes red for it.
     */
    const kindRaw = flag('kind');
    if (has('kind') && !KINDS.includes(String(kindRaw))) {
      console.error(`ticket.mjs new: --kind must be one of ${KINDS.join('|')} (got ${kindRaw === true ? 'nothing' : `"${kindRaw}"`}).`);
      process.exit(1);
    }
    const effort = String(flag('effort') ?? 'M').toUpperCase();
    const anchorFor = (flag('after') ?? 'T-NNNN');
    if (!Object.keys(EFFORT).includes(effort)) {
      console.error(`ticket.mjs new: REFUSED — effort "${flag('effort')}" is not one of `
        + `${Object.keys(EFFORT).join('/')}.\n`);
      console.error('Effort is measured in RUNS, and the gate reads it:');
      for (const [k, v] of Object.entries(EFFORT)) console.error(`  ${k.padEnd(2)}  ${v}`);
      console.error('\nA value the gate cannot read is the same fault as an L: it is written here,');
      console.error('and reported hours later in the gate of a pull request that cannot fix it.');
      process.exit(1);
    }
    // The epic is read by the same gate, and filed the same way (T-3431). On 2026-11-03
    // `new --epic 1812` and `new --epic PRAIRIE` were written as asked, `check` refused all
    // three tickets they made, and that is the step the tickets repo's settle workflow runs
    // before it publishes the board: every settle run failed for three days, so BOARD.md
    // and tickets.json stopped moving and merged PRs read `review`. Refused here, before an
    // id is minted, where the person filing it can pick the right one in one command.
    const epic = String(flag('epic') ?? 'META').toUpperCase();
    if (!EPICS.includes(epic)) {
      console.error(`ticket.mjs new: REFUSED — epic "${flag('epic') === true ? '' : flag('epic')}" is not one of `
        + `${EPICS.join('/')}.\n`);
      console.error('`check` refuses a ticket whose epic is not on that list, and the tickets repo\'s settle');
      console.error('workflow runs `check` before it publishes the board — one such ticket stops the board');
      console.error('for everyone. A scene year is not an epic: 1812 and 1835 work is TOWN, the 1904');
      console.error('Prairie Avenue programme is SOUTH_TIME. A genuinely new epic is added to EPICS in');
      console.error('tools/ticket.mjs, in a code PR, before the first ticket carries it.');
      process.exit(1);
    }
    if (effort === 'L') {
      console.error(`ticket.mjs new: REFUSED — effort L is ${EFFORT.L}.\n`);
      console.error('A queue line is a promise that whoever takes it can finish it. Size it before');
      console.error('you file it: the pieces go in as their own tickets, beside the work they serve.\n');
      console.error(`  node tools/ticket.mjs new "first piece"  --effort M --after ${anchorFor}`);
      console.error(`  node tools/ticket.mjs new "second piece" --effort M --after ${anchorFor}\n`);
      console.error('An L ALREADY in the queue is cut instead — the children keep its place:\n');
      console.error('  node tools/ticket.mjs split T-NNNN "first piece" "second piece"\n');
      console.error('`--anyway` cannot take this. It overrides the ticket BUDGET; the queue gate');
      console.error('refuses an L unconditionally, and that state lives in the tickets repository —');
      console.error('so an L filed anyway turns `ticket queue` red for every open pull request at');
      console.error('once, and no code change in any of them can clear it (T-1593).');
      process.exit(1);
    }
    // THE PHOTO-TICKET STOPPING RULE (T-3153): only the owner opens new work on a
    // photo-gated house or one past the cap. `--anyway` cannot reach it — that is the
    // budget's override, and this is the owner's own limit. `--blocks` is: dev's gate red
    // on a house's derivative (T-3004) is a fault to fix, not a photo gap to chase.
    if ((flag('by') ?? 'steward') !== 'owner' && !blocks) {
      const stop = photoStopForNew(title, KINDS.includes(String(kindRaw)) ? String(kindRaw) : null, tickets);
      if (stop) {
        console.error(`ticket.mjs new: REFUSED — ${stop}.\n`);
        console.error('The owner, 2026-10-25: stop "creating more and more tickets when there are');
        console.error('probably some seriously diminishing returns" (T-3153). Write the gap into the');
        console.error('house\'s match record instead (data/reference_views/<id>/<view>.match.json):');
        console.error('`open` if a visitor on the street would notice it (over about 1 ft, missing,');
        console.error('the wrong shape or count, the wrong material or colour), `within tolerance`');
        console.error('if not. Or add it to the house\'s open ticket. Only the owner opens new work');
        console.error('on this house (`--by owner`, for something he actually asked).');
        process.exit(1);
      }
    }
    // The budget, measured against the base rather than guessed: the tickets THIS BRANCH
    // adds are the ones it is accountable for.
    const QUEUE_CEILING = 140;
    const NEW_PER_BRANCH = 3;
    const anyway = has('anyway');
    const why = flag('why');
    if (anyway && !String(why ?? '').trim()) {
      console.error('`--anyway` was written with no `--why "<reason>"` after it.');
      console.error('The reason is the whole point — say why this must be a ticket rather');
      console.error('than a paragraph on the ticket it was found in. It is written into the file.');
      process.exit(1);
    }
    let addedHere = 0;
    try {
      const base = flag('base') ?? 'origin/dev';
      addedHere = git(['diff', '--diff-filter=A', '--name-only', `${base}...HEAD`, '--', 'chicago/4d/tickets/'])
        .split('\n').filter((l) => /T-\d+-.*\.md$/.test(l.trim())).length;
    } catch { addedHere = 0; }   // no base to compare against is not an accusation
    const queueNow = queueLines().filter((l) => queueId(l)).length;
    const refusal = queueNow >= QUEUE_CEILING
      ? `the queue stands at ${queueNow} lines, at or over its ceiling of ${QUEUE_CEILING}`
      : addedHere >= NEW_PER_BRANCH
        ? `this branch already adds ${addedHere} ticket(s), its limit of ${NEW_PER_BRANCH}`
        : null;
    if (refusal && !anyway) {
      console.error(`ticket.mjs new: REFUSED — ${refusal}.\n`);
      console.error('The queue\'s own header asks for the cheaper thing first: "Add findings to an');
      console.error('existing ticket first." A paragraph on the ticket a finding was found in costs');
      console.error('nothing to read and nothing to schedule. A new line costs a claim, a branch, a');
      console.error('gate and a merge — and the pile is what stops the work being done.\n');
      console.error('If it genuinely has to be its own ticket, say why and it is taken on your word:\n');
      console.error('  node tools/ticket.mjs new "title" --after T-NNNN --anyway --why "<reason>"\n');
      console.error('The reason is written into the ticket. Folding something else out of the queue');
      console.error('also clears the ceiling, and `prune` drops any line whose work has finished.');
      process.exit(1);
    }
    const [id] = mintIds(tickets);
    const t = {
      file: ticketPath(id, title),
      id, title, state: 'open',
      epic,
      requested_by: flag('by') ?? 'steward',
      seen: has('seen'), effort,
      legacy_id: flag('legacy') ?? null,
      opened: today(), closed: null, closed_at: null, pr: null,
      claimed_by: null, claimed_run: null, blocked_on: null,
      needs_bake: has('needs-bake'),
      body: `\n${title}.\n${refusal && anyway
        ? `\n## FILED OVER THE BUDGET, AND HERE IS THE REASON\n\nThe ticket budget refused this: ${refusal}. It was filed anyway, on this reason:\n\n> ${String(why).trim()}\n`
        : ''}${blocks
        ? `\n## FILED ABOVE BAND 9, BECAUSE IT BLOCKS\n\nA follow-up goes to the foot of band 9 unless dev's gate is red on it or the build in hand cannot finish without it (owner, 2026-09-27). This one was placed above band 9 on this reason:\n\n> ${String(blocks).trim()}\n`
        : ''}\n**Acceptance:** (state it before working — the definition of done, never weakened to pass)\n`,
    };
    writeTicket(t);
    // Where the line goes. `--after` is the run's placement; a bare `new` is the owner's
    // own filing, or a run that found nothing to stand beside — and the message says
    // which happened, so a fallback is never mistaken for a choice.
    const afterRaw = flag('after');
    const after = afterRaw ? (/^\d+$/.test(afterRaw) ? idOf(+afterRaw) : afterRaw.toUpperCase()) : null;
    let where;
    // BY KIND (T-2940) — never for the owner's own filing, nor one placed with --blocks.
    const placing = !(t.requested_by === 'owner' || blocks);
    const k = placing ? followUpKind(title, KINDS.includes(String(kindRaw)) ? String(kindRaw) : null) : null;
    const kindNote = k ? ` [kind ${k.kind}${k.said ? '' : `, read from the title: ${k.why}`}]` : '';
    const b1 = k?.kind === 'perf' ? bandSpan(1) : null;
    const houseLast = k?.kind === 'building' && k.house ? lastLineOfHouse(k.house, tickets) : null;
    const anchorBand = (n) => {
      const b = bandSpan(n);
      const at = b && after ? b.lines.findIndex((l) => queueId(l) === after) : -1;
      return b && at > b.head && at < b.end;
    };
    // Ops — and a kind whose own place is missing (no band 1; a building with no queue
    // line yet) — keep the band-9 rule exactly as it stood.
    const fallback = k && (k.kind === 'ops' || (k.kind === 'perf' && !b1) || (k.kind === 'building' && !houseLast));
    const b9 = fallback ? band9() : null;
    const anchorAt = after && b9 ? b9.lines.findIndex((l) => queueId(l) === after) : -1;
    if (b1 && after && anchorBand(1) && queueInsertAfter(t, after)) {
      where = `placed directly under ${after}, in band 1 — performance work`;
    } else if (b1 && queueInsertAtBandFoot(t, 1)) {
      where = 'performance work goes to the FOOT OF BAND 1 (owner, 2026-10-20)'
        + (after ? ` — --after ${after} is not in band 1` : '');
    } else if (houseLast && after && houseOf(tickets.find((x) => x.id === after) ?? {}) === k.house
        && queueInsertAfter(t, after)) {
      where = `placed directly under ${after}, beside house ${k.house}'s own tickets`;
    } else if (houseLast && queueInsertAfter(t, houseLast)) {
      where = `a building's follow-up goes BESIDE ITS BUILDING (owner, 2026-10-20) — under ${houseLast}, house ${k.house}'s last line`;
    } else if (b9 && anchorAt < b9.head && queueInsertAtBand9Foot(t)) {
      where = (k.kind === 'building' ? `no queue line of house ${k.house ?? '(none read)'} to stand beside, so ` : '')
        + 'a follow-up that is not the owner\'s goes to the FOOT OF BAND 9 (owner, 2026-09-27)'
        + (after ? ` — --after ${after} ${anchorAt < 0 ? 'is not in QUEUE' : 'sits above band 9'};`
          + ' if dev\'s gate is red on this, or the build in hand cannot finish without it, re-file with --blocks "<why>"' : '');
    } else if (after && queueInsertAfter(t, after)) {
      where = `placed directly under ${after}, inside its band`;
    } else {
      queueAppend(t);
      where = after
        ? `${after} is not in QUEUE (closed, blocked, or mistyped) — appended to the bottom instead; move it or pick a live anchor`
        : 'appended to QUEUE bottom — the owner orders it; a run should pass --after T-NNNN';
    }
    generateBoard(loadAll());
    mintedFiles.push(t.file);
    commitMessage = `${id}: new — ${title.slice(0, 72)}`;
    console.log(`${id} created → ${path.relative(ROOT, t.file)} (${where})${kindNote}`);
    break;
  }
  /**
   * CLAIM ONE TICKET, OR A GROUP OF THEM IN ONE COMMAND (T-2938). Owner, 2026-10-20: "when
   * claiming a ticket, it can and should evaluate if it can claim multiple and handle them
   * as a group in a single PR that way we minimize PR churn … so maybe 3-5 tickets might
   * get picked up and merged together".
   *
   * `claim A B C` puts EVERY id through exactly the questions a single claim asks, in the
   * same order and in the same words (`vet` below): its state, an L, a rival branch, an
   * open pull request carrying it, a house already in flight, an owner decision pending,
   * and a live claim (a dead one is stolen). Each member that passes is claimed; each that
   * does not is reported with its reason and the rest carry on. The exit is non-zero only
   * when NONE was claimed, so a run can tell "the group shrank" from "nothing to do here".
   *
   * THE GROUP IS ONE COMMIT, so the claim is still the pushed compare-and-swap. When
   * another writer changed one of the same tickets first, the rebase conflicts and the
   * clone is reset to the remote (`pushTickets`); the group is then ASKED AGAIN from what
   * the remote now says — a member another run took reads as claimed and is reported as
   * taken, and the rest are claimed in a fresh commit (three rounds at most). A single id
   * keeps its old behaviour exactly: one conflict, one refusal, exit 1.
   *
   * Every member carries `group: T-A,T-B,T-C` (the members actually claimed) in its front
   * matter, so BOARD.md, tickets.json and `inflight` can show that they belong together.
   * The field is optional and additive: a ticket never grouped does not carry it.
   */
  case 'claim': {
    const ids = idArgs();
    if (!ids.length) {
      console.error('usage: ticket.mjs claim T-NNNN [T-NNNN …] [--with T-HELD] [--force] [--steal --why "…"] [--no-lock] [--by who] [--run url] [--pr-json file]');
      process.exit(1);
    }
    const grouped = ids.length > 1;
    const force = has('force');
    // `--force` and `--steal` ARE TWO DIFFERENT KEYS (T-3832). `--force` passes the
    // ADVISORY questions: a rival branch, an open PR carrying the ticket, a busy house,
    // a pending decision — evidence a run reads and may judge stale. It never takes a
    // LIVE claim, which is not evidence but the lock itself: on 2026-11-28 two slices
    // took T-1938 33 s apart (07:06:50Z, then `--force` at 07:07:23Z). The second was
    // forcing past a T-1938 branch it read as litter, and the same flag silently swept
    // the first slice's seconds-old claim away with it, so 2021 Prairie's stable was
    // built twice (#2426, #2428) and one of them had to be binned. AGENTS.md already
    // said "`--force` is not the way past it"; the code now agrees. Taking a live claim
    // is `--steal`, named for what it does, and it must say why (`--why`), which rides
    // the claim's commit on the tickets repo so the holder can find out who and why.
    const steal = has('steal');
    const stealWhy = typeof flag('why') === 'string' ? flag('why').trim() : '';
    if (steal && !stealWhy) {
      console.error('claim --steal takes a LIVE claim from the run holding it, so it must say why:\n'
        + `  node tools/ticket.mjs claim ${ids.join(' ')} --steal --why "that run was cancelled at 09:12Z"`);
      process.exit(1);
    }
    const claimedBy = `${flag('by') ?? 'run'} ${new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })} CT`;
    // WHICH run holds it. `claimed_by` says when; when five slices run at once
    // that is not enough to tell whose ticket this is, or to open the log of the
    // run that went quiet with it. `--run <url>` overrides for a hand claim.
    const claimedRun = flag('run') ?? runUrl();
    // `--with T-A`: these tickets JOIN the group of T-A, which this run already holds —
    // the flow for a run that locked its anchor alone first and found its mates after.
    // Said explicitly, never inferred from `claimed_run`: the slices of one workflow
    // share a run URL (see markerCommit's nonce), so "same run" would let slice 2 onto a
    // house slice 1 holds. The group's own members are not rivals on their own house.
    const withId = typeof flag('with') === 'string' ? flag('with').toUpperCase() : null;
    let held = [];
    if (withId) {
      const a = find(tickets, withId);
      if (a.state !== 'claimed' || claimIsDead(a)) {
        console.error(`--with ${a.id}: it is ${a.state}${claimIsDead(a) ? ' (a dead claim)' : ''} — --with names a ticket THIS run holds.\n`
          + `Claim the whole group in one command instead:  node tools/ticket.mjs claim ${a.id} ${ids.join(' ')}`);
        process.exit(1);
      }
      if (a.claimed_run && claimedRun && a.claimed_run !== claimedRun) {
        console.error(`--with ${a.id}: it is held by another run (${a.claimed_run}), not this one.`);
        process.exit(1);
      }
      held = a.group ? String(a.group).split(',').map((x) => x.trim()).filter(Boolean) : [a.id];
    }
    const ownClaims = () => new Set(held);

    // AN OPEN PULL REQUEST WHOSE TITLE CARRIES THE TICKET IS WORK IN FLIGHT, whatever
    // its branch is called and however old its claim (T-2138). The branch scan reads
    // branch names only, so #449 on `claude/project-thread-*` was invisible to it and
    // T-2122's dead claim was stolen and rebuilt in full. Read ONCE for a whole group.
    // Best-effort like the scan: an unreadable list is a note, never a stop.
    let open;
    if (!force) {
      const pulls = pullsFromFlag();
      open = pulls !== undefined ? pulls : restGet(`repos/${REPO}/pulls?state=open&per_page=100`);
    }

    /** Every question a single claim has always asked, in its order and its words.
     *  Returns the refusal as text, or null when the ticket may be claimed. */
    const vet = (t, all) => {
      const houseBusy = (tk, o) => {
        const { house, rivals } = houseRivals(tk, all, o, ownClaims(all));
        if (!rivals.length) return null;
        return `${tk.id} is work on house ${house}, and that house already has work in flight:\n`
          + rivals.map((r) => `  ${r}`).join('\n')
          + `\nOne run per house at a time (owner, 2026-10-19): two branches rebaking one house\n`
          + `collide on its baked assets, and whichever merges second must rebake. Take the next\n`
          + `workable ticket on another house:\n`
          + `  node tools/ticket.mjs list --workable\n`
          + `To work it alongside anyway:\n`
          + `  node tools/ticket.mjs claim ${tk.id} --force`;
      };
      if (!WORKABLE.includes(t.state)) return `${t.id} is ${t.state}, not claimable`;
      // An L ticket cannot be finished in the run that claims it, so claiming one
      // guarantees a half-done ticket and a PR that invents its own "(1/2)".
      if (t.effort === 'L') {
        return `${t.id} is effort L — ${EFFORT.L}.\n`
          + `Split it first, and the pieces keep this ticket's place in the queue:\n`
          + `  node tools/ticket.mjs split ${t.id} "first piece" "second piece"`;
      }
      // A LIVE CLAIM IS ASKED FIRST, AND ONLY `--steal` PASSES IT (T-3832). First, so
      // the precise answer ("claimed 33 s ago, by this run") is what a run reads, not
      // the branch scan's vaguer "looks like it is already being worked" — that vaguer
      // message is the one T-1938's second slice judged stale and forced past.
      // REPO MODE: the claim is the pushed commit, so its state and age are the lock.
      if (inRepoMode() && t.state === 'claimed' && !claimIsDead(t) && !steal) {
        return `${t.id} IS ALREADY CLAIMED — ${t.claimed_by ?? 'by another run'}`
          + ` (${sinceWords(claimAgeHours(t))})`
          + `${t.claimed_run ? `\n  ${t.claimed_run}` : ''}\n`
          + `Take the next workable ticket instead:  node tools/ticket.mjs list --workable\n`
          + `A claim older than ${RUN_HOURS}h is a dead run and is stolen automatically.`
          + `${force ? ' --force passes rival branches, open PRs and a busy house; it never takes a live claim (T-3832).' : ''}\n`
          + `If you KNOW that run is dead (its Actions run ended), take it now and say so:\n`
          + `  node tools/ticket.mjs claim ${t.id} --steal --why "…"`;
      }
      // A claim only reaches `dev` when its PR merges, so a run that opens a PR and
      // does not merge it leaves the ticket reading `open` to the NEXT run, which
      // then does the same work twice. That happened to T-0062 on 2026-08-19: run
      // 943 opened PR #258 green and deferred the merge on a smoke it could not
      // finish; run 944 read the queue, saw T-0062 open at the top, and rebuilt it
      // from scratch on its own branch. Two runs, one ticket, one of them binned.
      //
      // The remote branch list is the one piece of shared state a run CAN see
      // before it starts, so look there. Best-effort by construction: no network,
      // no git, or a detached checkout just means no warning — never a false stop.
      const rival = remoteBranchesFor(t.id, t.state);
      if (rival.length && !force) {
        return `${t.id} looks like it is already being worked:\n`
          + rival.map((b) => `  ${b}`).join('\n')
          + `\nCheck whether that branch has an open PR before starting. If it is stale,\n`
          + `or that branch is yours, claim it anyway:\n`
          + `  node tools/ticket.mjs claim ${t.id} --force`;
      }
      // Asked before any claim is stolen, so a dead claim whose work sits in a PR is
      // refused rather than taken (T-2138).
      if (!force) {
        if (open === null) {
          console.error(`  note: the open pull requests could not be read, so ${t.id} was checked against branches and its claim only`);
          const busy = houseBusy(t, null);
          if (busy) return busy;
        } else {
          const { rival: carrying } = openPullsCarrying(t, open);
          if (carrying.length) {
            return `${t.id} HAS AN OPEN PULL REQUEST already carrying it:\n`
              + carrying.map((p) => `  PR #${p.number} on ${p.head?.ref || 'an unknown branch'}`
                + `${(p.labels ?? []).length ? ` [${p.labels.join(', ')}]` : ''} — ${p.title}\n`
                + `    ${REPO_URL}/pull/${p.number}`).join('\n')
              + `\nRead it before you start. A \`resume\` PR is finished on its own branch, not rebuilt;\n`
              + `anything else is somebody's work in flight. Take the next workable ticket:\n`
              + `  node tools/ticket.mjs list --workable\n`
              + `If that PR is dead, or you are coordinating with it, claim anyway:\n`
              + `  node tools/ticket.mjs claim ${t.id} --force`;
          }
          const busy = houseBusy(t, open);
          if (busy) return busy;
        }
      }
      // A ticket waiting on the owner is not work yet: its question is on the board.
      if (t.decision === 'pending' && !force) {
        return `${t.id} is waiting on an owner decision — see its "## Decision needed" section.\n`
          + `Take the next workable ticket: node tools/ticket.mjs list --workable`;
      }
      // REPO MODE: a live claim was refused above unless `--steal` said otherwise; a
      // dead one (older than RUN_HOURS) is stolen, exactly as the marker branches were.
      // Either way the take is reported, never silent — with `--force` too, which used
      // to skip this line and so took a claim without a word.
      if (inRepoMode() && t.state === 'claimed') {
        console.log(claimIsDead(t)
          ? `  ${grouped ? `${t.id}: ` : ''}stealing a dead claim (${sinceWords(claimAgeHours(t))}) — ${t.claimed_by}`
          : `  ${grouped ? `${t.id}: ` : ''}STEALING A LIVE CLAIM (${sinceWords(claimAgeHours(t))}) — ${t.claimed_by} — because: ${stealWhy}`);
      }
      return null;
    };

    const refused = [];      // [id, why] — reported, never fatal, for a group
    const refuse = (id, why) => {
      if (!grouped) { console.error(why); process.exit(1); }
      refused.push([id, why]);
    };
    let pending = ids;
    let claimed = [];
    for (let round = 1; ; round += 1) {
      const all = loadAll();
      const passed = [];
      for (const id of pending) {
        const t = all.find((x) => x.id === id);
        if (!t) { refuse(id, `no ticket ${id}`); continue; }
        const why = vet(t, all);
        if (why) refuse(id, why); else passed.push(t);
      }

      // THE LOCK, taken before a line of work — see takeClaimLock above for why the
      // branch scan alone could never have caught the six duplicates of 2026-09-11.
      // `--no-lock` is for a checkout with no remote at all; it is not a way past a
      // live claim, which is what `--force` is for. (Embedded mode only: in repo mode
      // the pushed commit below IS the lock.)
      const taking = [];
      for (const t of passed) {
        if (has('no-lock') || inRepoMode()) { taking.push(t); continue; }
        const lock = takeClaimLock(t.id, claimedBy, claimedRun, { steal });
        if (lock.unknown) {
          console.error(`  note: claim lock not taken (${lock.unknown}) — proceeding, as the branch scan does`);
          taking.push(t);
        } else if (!lock.held) {
          refuse(t.id, `${t.id} IS ALREADY CLAIMED on the remote — another run holds it.\n`
            + `  ${claimBranch(t.id)}  ${lock.by ? `— ${lock.by.split('\n')[0]}` : ''}\n`
            + `  ${sinceWords(lock.ageHours)}${lock.raced ? ', and another run took it while this one looked' : ''}\n`
            + (lock.by?.includes('run: ') ? `  ${lock.by.split('\n').find((l) => l.startsWith('run: '))}\n` : '')
            + `\nThat run's claim will not reach \`dev\` until its PR merges, which is exactly\n`
            + `why this check does not read \`dev\`. Take the next workable ticket instead:\n`
            + `  node tools/ticket.mjs list --workable\n`
            + `A claim older than ${RUN_HOURS}h is a dead run and is stolen automatically.`
            + `${force ? ' --force never takes a live claim (T-3832).' : ''}\n`
            + `If you KNOW that run is dead (its Actions run ended), take it now and say so:\n`
            + `  node tools/ticket.mjs claim ${t.id} --steal --why "…"`);
        } else {
          if (lock.stolen) {
            console.log(`  stole a dead claim (${sinceWords(lock.stolen.ageHours)}) — ${lock.stolen.by?.split('\n')[0] ?? 'holder unknown'}`);
          }
          taking.push(t);
        }
      }
      if (!taking.length) break;

      // Read before the loop below rewrites them: which of these was a LIVE claim this
      // run is taking with `--steal`. The reason rides the commit (T-3832).
      const stoleLive = inRepoMode() ? taking.filter((t) => t.state === 'claimed' && !claimIsDead(t)).map((t) => t.id) : [];
      const members = [...held, ...taking.map((t) => t.id).filter((id) => !held.includes(id))];
      const group = members.length > 1 ? members.join(',') : null;
      // The tickets already held take the grown group too, so every member says the same.
      for (const t of all.filter((o) => held.includes(o.id))) { t.group = group; writeTicket(t); }
      for (const t of taking) {
        t.state = 'claimed';
        t.claimed_by = claimedBy;
        t.claimed_run = claimedRun;
        t.claimed_at = nowIso();
        t.group = group;
        writeTicket(t);
        if (t.decision === 'answered') queueSetDecisionComment(t.id, null);   // the question is settled
      }
      generateBoard(loadAll());
      if (inRepoMode()) {
        const names = taking.map((t) => t.id).join(', ');
        const r = pushTickets(`${names}: claim — ${claimedBy}${withId ? ` (joining ${withId}'s group)` : group ? ' (one group, one PR)' : ''}`
          + `${stoleLive.length ? ` — STOLE the live claim on ${stoleLive.join(', ')}: ${stealWhy}` : ''}`);
        published = true;
        if (r.conflict) {
          if (!grouped) {
            console.error(`${taking[0].id}: ANOTHER RUN CLAIMED IT WHILE THIS ONE LOOKED — its commit reached the\n`
              + `tickets repo first. Take the next workable ticket:  node tools/ticket.mjs list --workable`);
            process.exit(1);
          }
          // The clone is the remote's again; ask the same questions of what it says now.
          pending = taking.map((t) => t.id);
          if (round < 3) {
            console.error(`  another writer changed one of ${names} first — asking the group again (round ${round + 1})`);
            continue;
          }
          for (const id of pending) refuse(id, `${id}: another writer kept changing these tickets — not claimed after three rounds`);
          break;
        }
        if (!r.ok) {
          console.error(`${names}: claim NOT PUSHED (${r.why}) — no other run can see it. Push before working:\n`
            + '  bash tools/tickets.sh --push');
          process.exit(1);
        }
      }
      claimed = taking.map((t) => t.id);
      break;
    }

    if (!grouped) {
      console.log(`${claimed[0]} claimed`);
      if (withId) console.log(`  one group, one PR: ${[...held, ...claimed].join(', ')}`);
      break;
    }
    for (const [id, why] of refused) {
      console.error(`\n${id} NOT CLAIMED:`);
      console.error(why.split('\n').map((l) => `  ${l}`).join('\n'));
    }
    console.log(`\nclaimed ${claimed.length} of ${ids.length}${claimed.length ? `: ${claimed.join(', ')}` : ''}`
      + `${refused.length ? ` — refused: ${refused.map(([id]) => id).join(', ')}` : ''}`);
    const everyone = [...held, ...claimed.filter((id) => !held.includes(id))];
    if (claimed.length && everyone.length > 1) {
      const slug = everyone.map((id) => `t${id.slice(2)}`).join('-');
      console.log(`One group, one PR (AGENTS.md § A RUN MAY TAKE A GROUP): one branch named for every member\n`
        + `  (steward/${slug}-<topic>), one commit per ticket, one PR titled "${everyone.join(', ')}: …", then\n`
        + `  node tools/ticket.mjs done ${everyone.join(' ')} --pr N\n`
        + `A member this run cannot finish is given back, never shipped half-done:\n`
        + `  node tools/ticket.mjs release T-NNNN --why "…"`);
    } else if (claimed.length === 1 && !held.length) {
      console.log(`The group shrank to one ticket — work ${claimed[0]} as a single claim.`);
    }
    if (!claimed.length) process.exit(1);
    break;
  }
  /**
   * DONE — one ticket, or every member of a group on the PR that ships them (T-2938):
   * `done A B C --pr N`. Each member is held to the guards a single `done` has (the
   * image gate, the tripwires, the strand walk — asked of the whole group as ONE close),
   * and ALL of them are asked before ANY is written, so a refused member leaves the whole
   * group as it was: fix it in this PR, `release` it, or pass `--anyway --why`.
   */
  case 'done': {
    const ids = idArgs();
    if (!ids.length) { console.error('usage: ticket.mjs done T-NNNN [T-NNNN …] --pr N [--anyway --why "…"]'); process.exit(1); }
    const members = ids.map((id) => find(tickets, id));
    const group = members.length > 1 ? ids.join(',') : null;
    // REPO MODE: `done` is said when the PR is OPEN, and a ticket must never read done
    // for work that has not landed. So it goes to `review` with its PR, keeps its queue
    // line, and `settle` (the tickets repo's workflow, every few minutes) marks it done
    // when the PR merges — or reopens it if the PR is closed unmerged.
    if (inRepoMode()) {
      const pr = flag('pr');
      if (!pr || pr === true) { console.error('done needs --pr N — the closing PR is the receipt'); process.exit(1); }
      // T-1548. Checked HERE, while the PR is still open and the run is still present:
      // `review` is what settle turns into `done` on merge, and a tripwire this ticket
      // trips is fixable in this PR and nowhere cheaper.
      if (!flag('anyway')) {
        for (const t of members) { refuseIfImageGateOpen(t, tickets, members); refuseIfATripwireNamesIt(t, 'review'); }
        refuseIfClosingStrandsAnAncestor(members);
      }
      for (const t of members) {
        t.state = 'review'; t.pr = String(pr).replace(/^#/, '');
        if (group) t.group = group;
        writeTicket(t); queueDropBlockedLines(t.id);
      }
      generateBoard(loadAll());
      commitMessage = `${ids.join(', ')}: review — PR #${members[0].pr}`;
      for (const t of members) console.log(`${t.id} in review (PR #${t.pr}) — it becomes done when that PR merges (settle)`);
      break;
    }
    const pr = flag('pr');
    if (!pr) { console.error('done needs --pr N — the closing PR is the receipt'); process.exit(1); }
    for (const t of members) { t.state = 'done'; t.closed = today(); t.closed_at = nowIso(); t.pr = pr; if (group) t.group = group; }
    if (!flag('anyway')) {   // T-1548 / T-1581 / T-2368
      for (const t of members) { refuseIfImageGateOpen(t, tickets, members); refuseIfATripwireNamesIt(t, 'done'); }
      refuseIfClosingStrandsAnAncestor(members);
    }
    for (const t of members) { writeTicket(t); queueRemove(t.id); queueDropBlockedLines(t.id); }
    generateBoard(loadAll());
    // THE CLAIM IS KEPT, AND COLLECTED BY AGE (T-1351). This used to give the marker
    // back here. The reasoning left behind by T-1145 — which moved `split` off the
    // handback for the same fault — said why `done` was left alone: "`done` and
    // `withdraw` end a run: rule 7 has its PR merging minutes later, so the window
    // where `dev` disagrees is short."
    //
    // THE WINDOW IS NOT SHORT WHEN THE PR CANNOT MERGE, and on 2026-09-18 that cost
    // two runs on T-1333:
    //
    //   21:02:57  run 35389718070 claims T-1333, works it, runs `done --pr 1477`,
    //             and the release here deletes claim/t-1333 while #1477 is unmerged
    //   22:10     #1477 opens and cannot gate — it is `dirty`, and GitHub builds no
    //             merge commit for a conflicted PR, so no check ever runs
    //   22:45:27  run 35402702816 reads `dev`, where T-1333 is still `open` because
    //             #1477 has not landed, finds no lock, and claims the same ticket
    //   23:15     #1480 opens: a second, independent implementation of one acceptance
    //
    // Both claims were legitimate — 1h42m apart, well inside RUN_HOURS — and both runs
    // were correct by every rule as written. A run cannot know when its PR merges, so
    // any handback here is a bet on that interval, and it is lost exactly when the
    // queue is congested and a duplicate is most expensive.
    //
    // So the marker outlives the run and `claims --sweep` collects it by age, which is
    // what RUN_HOURS is for and where `split` has stood since T-1145. The cost is
    // stated rather than hidden: an abandoned PR holds its ticket for up to three
    // hours instead of being re-offered at once.
    for (const t of members) {
      console.log(`${t.id} done (PR #${t.pr}) — removed from QUEUE`);
      warnIfThisClosedASplit(t, loadAll());
    }
    break;
  }
  case 'block': {
    const t = find(tickets, args[0]);
    t.state = has('owner') ? 'blocked-owner' : 'blocked-tech';
    t.blocked_on = flag('on');
    if (!t.blocked_on) { console.error('block needs --on "the question or the missing thing"'); process.exit(1); }
    writeTicket(t); queueRemove(t.id); queueWriteBlockedLine(t); generateBoard(loadAll());
    // THE CLAIM IS KEPT, AND COLLECTED BY AGE (T-1351). This used to give the marker
    // back here. The reasoning left behind by T-1145 — which moved `split` off the
    // handback for the same fault — said why `done` was left alone: "`done` and
    // `withdraw` end a run: rule 7 has its PR merging minutes later, so the window
    // where `dev` disagrees is short."
    //
    // THE WINDOW IS NOT SHORT WHEN THE PR CANNOT MERGE, and on 2026-09-18 that cost
    // two runs on T-1333:
    //
    //   21:02:57  run 35389718070 claims T-1333, works it, runs `done --pr 1477`,
    //             and the release here deletes claim/t-1333 while #1477 is unmerged
    //   22:10     #1477 opens and cannot gate — it is `dirty`, and GitHub builds no
    //             merge commit for a conflicted PR, so no check ever runs
    //   22:45:27  run 35402702816 reads `dev`, where T-1333 is still `open` because
    //             #1477 has not landed, finds no lock, and claims the same ticket
    //   23:15     #1480 opens: a second, independent implementation of one acceptance
    //
    // Both claims were legitimate — 1h42m apart, well inside RUN_HOURS — and both runs
    // were correct by every rule as written. A run cannot know when its PR merges, so
    // any handback here is a bet on that interval, and it is lost exactly when the
    // queue is congested and a duplicate is most expensive.
    //
    // So the marker outlives the run and `claims --sweep` collects it by age, which is
    // what RUN_HOURS is for and where `split` has stood since T-1145. The cost is
    // stated rather than hidden: an abandoned PR holds its ticket for up to three
    // hours instead of being re-offered at once.
    console.log(`${t.id} → ${t.state}`);
    break;
  }
  case 'unblock': {
    const t = find(tickets, args[0]);
    t.state = 'open'; t.blocked_on = null;
    writeTicket(t); queueDropBlockedLines(t.id); queueAppend(t); generateBoard(loadAll());
    console.log(`${t.id} → open (appended to QUEUE bottom; the owner may move it up)`);
    break;
  }
  case 'withdraw': {
    const t = find(tickets, args[0]);
    t.state = 'withdrawn'; t.closed = today(); t.closed_at = nowIso(); t.blocked_on = flag('why') ?? t.blocked_on;
    writeTicket(t); queueRemove(t.id); queueDropBlockedLines(t.id); generateBoard(loadAll());
    // THE CLAIM IS KEPT, AND COLLECTED BY AGE (T-1351). This used to give the marker
    // back here. The reasoning left behind by T-1145 — which moved `split` off the
    // handback for the same fault — said why `done` was left alone: "`done` and
    // `withdraw` end a run: rule 7 has its PR merging minutes later, so the window
    // where `dev` disagrees is short."
    //
    // THE WINDOW IS NOT SHORT WHEN THE PR CANNOT MERGE, and on 2026-09-18 that cost
    // two runs on T-1333:
    //
    //   21:02:57  run 35389718070 claims T-1333, works it, runs `done --pr 1477`,
    //             and the release here deletes claim/t-1333 while #1477 is unmerged
    //   22:10     #1477 opens and cannot gate — it is `dirty`, and GitHub builds no
    //             merge commit for a conflicted PR, so no check ever runs
    //   22:45:27  run 35402702816 reads `dev`, where T-1333 is still `open` because
    //             #1477 has not landed, finds no lock, and claims the same ticket
    //   23:15     #1480 opens: a second, independent implementation of one acceptance
    //
    // Both claims were legitimate — 1h42m apart, well inside RUN_HOURS — and both runs
    // were correct by every rule as written. A run cannot know when its PR merges, so
    // any handback here is a bet on that interval, and it is lost exactly when the
    // queue is congested and a duplicate is most expensive.
    //
    // So the marker outlives the run and `claims --sweep` collects it by age, which is
    // what RUN_HOURS is for and where `split` has stood since T-1145. The cost is
    // stated rather than hidden: an abandoned PR holds its ticket for up to three
    // hours instead of being re-offered at once.
    console.log(`${t.id} withdrawn`);
    break;
  }
  /**
   * RELEASE — give back a claim this run will NOT finish (T-2938). A group member that
   * turned out too big, or blocked, or simply did not fit the run: the ticket goes back
   * to `open` in its own queue place, its claim fields are cleared, the reason is written
   * into its body, and it leaves its group (the other members' `group` drops it).
   *
   * THIS IS NOT `done` OR `withdraw`, AND THE CLAIM IS GIVEN BACK ON PURPOSE. Those keep
   * the claim (T-1351, the long note on `withdraw` below) because the run IS shipping, or
   * ending, that ticket, and handing the lock back while its PR is still unmerged let a
   * second run take T-1333 and build it twice. A release is the opposite case: no PR of
   * this run will carry the ticket, so holding the claim would only park a queue row
   * nobody is working for three hours. Freeing it at once is what is correct here. If
   * the run has a finished PIECE of it, `split` instead and keep that piece.
   *
   * Refused for a ticket that is not claimed — there is nothing to give back — and for a
   * live claim another Actions run holds (`--force` past it, e.g. by hand for a run that
   * died; a dead claim needs nothing, `claim` steals it).
   */
  case 'release': {
    const ids = idArgs();
    if (!ids.length) { console.error('usage: ticket.mjs release T-NNNN [T-NNNN …] [--why "what stopped it"]'); process.exit(1); }
    const members = ids.map((id) => find(tickets, id));
    const me = flag('run') ?? runUrl();
    for (const t of members) {
      if (t.state !== 'claimed') {
        console.error(`${t.id} is ${t.state}, not claimed — release gives back a claim, and there is none to give.`
          + `${t.state === 'review' ? `\n  It is in review on PR #${t.pr}: close that PR (settle reopens the ticket) or ship it.` : ''}`);
        process.exit(1);
      }
      if (t.claimed_run && me && t.claimed_run !== me && !claimIsDead(t) && !has('force')) {
        console.error(`${t.id} is claimed by ANOTHER run, live — ${t.claimed_by}\n  ${t.claimed_run}\n`
          + `Release only what this run holds. If that run is gone, release it anyway:\n`
          + `  node tools/ticket.mjs release ${t.id} --force --why "…"`);
        process.exit(1);
      }
    }
    const why = typeof flag('why') === 'string' ? flag('why').trim() : '';
    const gone = new Set(ids);
    for (const t of members) {
      const was = t.claimed_by;
      t.state = 'open'; t.claimed_by = null; t.claimed_run = null; t.claimed_at = null; t.group = null;
      t.body = `${String(t.body ?? '').replace(/\s*$/, '')}\n\n**Released ${today()}** (claim of ${was ?? 'an unknown run'}`
        + `${me ? `, by ${me}` : ''}): ${why || 'no reason given'}\n`;
      writeTicket(t);
      if (!queueIds().includes(t.id)) queueAppend(t);
      if (!inRepoMode() && !has('no-lock')) releaseClaimLock(t.id);
      console.log(`${t.id} released → open, in its queue place${why ? ` — ${why}` : ''}`);
    }
    // The rest of its group no longer counts it: a group of one is no group.
    for (const o of loadAll()) {
      if (gone.has(o.id) || !o.group) continue;
      const before = String(o.group).split(',').map((x) => x.trim()).filter(Boolean);
      if (!before.some((x) => gone.has(x))) continue;
      const rest = before.filter((x) => !gone.has(x));
      o.group = rest.length > 1 ? rest.join(',') : null;
      writeTicket(o);
    }
    generateBoard(loadAll());
    commitMessage = `${ids.join(', ')}: release — ${why || 'no reason given'}`.slice(0, 120);
    break;
  }
  case 'restamp': {
    // The duplicate-id remedy. Renumber ONE ticket (the younger of a colliding
    // pair) to the next free id, renaming its file with it.
    //
    // Takes a path as readily as a bare filename or an id: with two files sharing
    // an id, `find` by id cannot tell them apart, so the FILE is the only way to
    // say which one moves — and the first thing anyone reaches for is the path
    // `check` just printed.
    const arg = args[0] ?? '';
    const t = tickets.find((x) => x.file === path.resolve(arg))
      ?? tickets.find((x) => path.basename(x.file) === path.basename(arg))
      ?? find(tickets, arg);
    const old = t.id;
    // KEEP ITS PLACE IN THE QUEUE. This used to remove the old line and append
    // the new one at the BOTTOM, so renumbering a ticket silently re-prioritised
    // it — and the owner orders that file. A restamp changes a ticket's NUMBER
    // and nothing else about it.
    //
    // AND KEEP THE OTHER TICKET'S. The comment above says the FILE is the only
    // way to name which of a colliding pair moves; the queue edit then went back
    // to matching on the shared id, so it rewrote whichever of the two lines the
    // owner had ranked higher (T-0217). `queueIndexOf` resolves the line by id
    // AND label, so the line that moves is the one written from THIS file.
    const { i: line, byLabel } = queueIndexOf(old, t.title);
    [t.id] = mintIds(tickets);
    const dest = ticketPath(t.id, t.title);
    writeTicket(t); renameSync(t.file, dest); t.file = dest;
    if (line >= 0) queueReplaceAt(line, [`${t.id} — ${t.title}`]);
    else if (WORKABLE.includes(t.state)) queueAppend(t);
    // Say so when the label could not name the line. With a duplicate id in the
    // queue that means the wrong line may just have moved — the exact fault this
    // repair is for — and the reader is the only one who can tell.
    if (line >= 0 && !byLabel && queueIds().filter((x) => x === old).length) {
      console.log(`   NOTE: no queue line carried this ticket's title, so line ${line + 1} `
        + `was picked by id alone and another ${old} line remains. Check QUEUE.md.`);
    }
    generateBoard(loadAll());
    console.log(`${old} → ${t.id}${line >= 0 ? ' (queue place kept)' : ''}`);
    break;
  }
  case 'split': {
    // The remedy for an L ticket, and for any ticket a run discovers is bigger
    // than one demonstration. The parent becomes the grouping record (state
    // `split`, out of the queue) and the children take its place in the order.
    const t = find(tickets, args[0]);
    // `--why` and `--pr-json` carry a value, and a value is not a piece title.
    const titles = args.slice(1)
      .filter((a, i, all) => !a.startsWith('--') && !['--why', '--pr-json', '--owner-asked'].includes(all[i - 1]));
    if (titles.length < 2) {
      console.error(`usage: ticket.mjs split ${t.id} "first piece" "second piece" [...]`);
      process.exit(1);
    }

    // A SPLIT IS NOT REPEATABLE (T-1481, 2026-09-21). There was no guard on the
    // parent's own state, so a ticket that already carried children could be split
    // a SECOND time — and on 2026-09-20 T-1452 was, four hours apart:
    //
    //   13:48  run 35529393603 claims T-1452 and splits it into T-1480/T-1481/T-1482
    //   17:52  run 35542539851 reads T-1452, finds it splittable, and splits it AGAIN
    //          into T-1494/T-1495/T-1496 — the same twenty-six roofs, renumbered
    //
    // Six tickets and six queue rows for one parcel of work, in pairs that read as
    // unrelated rows: T-1481/T-1494 (the South parcel's eleven roofs), T-1495 against
    // T-1480's live child T-1484 (the North parcel's nine), T-1482/T-1496 (the three
    // platted blocks' six). T-1494 migrated the South eleven and merged as #1600; its
    // twin T-1481 was still `open` at the head of `list --workable` the next morning,
    // and two slices were working T-1482 while T-1496 waited below it for a third.
    //
    // THE CLAIM LOCK CANNOT CATCH THIS. Both runs claimed legitimately, hours apart,
    // and the duplicate is minted by the split itself — the lock guards the parent
    // for one run's lifetime, not for the life of the children it leaves behind.
    // The children ARE the ticket once the split lands, so a parent that is still
    // too big is split one level DOWN: that is what T-1480 -> T-1483/T-1484 did.
    if (t.state === 'split') {
      const kids = tickets.filter((k) => k.parent === t.id);
      console.error(`${t.id} is already split — splitting it again mints a duplicate of every piece.`);
      console.error(`Its children carry the work${kids.length ? ':' : '.'}`);
      for (const k of kids) console.error(`  ${k.id}  ${String(k.state).padEnd(10)} ${k.title}`);
      console.error(`Split one of THOSE if a piece is still more than one run's demonstration.`);
      process.exit(1);
    }
    if (['done', 'withdrawn'].includes(t.state)) {
      console.error(`${t.id} is ${t.state} — a finished ticket has no work left to split.`);
      console.error(`File what remains with \`ticket.mjs new\` instead.`);
      process.exit(1);
    }

    // THE PHOTO-TICKET STOPPING RULE (T-3153): a sign-off is never split, and neither is
    // a photo-gated house past the cap, unless the owner asked. Ship what fits and write
    // what is left into the match record or the discrepancy register; `release` the rest.
    const ownerAsked = typeof flag('owner-asked') === 'string' ? flag('owner-asked').trim() : '';
    const photoStop = photoStopForSplit(t, tickets);
    if (photoStop && !ownerAsked) {
      console.error(`ticket.mjs split: REFUSED — ${photoStop}.\n`);
      console.error('The owner, 2026-10-25, chose to stop photo tickets that keep splitting into more');
      console.error('(T-3153; Glessner\'s sign-off had been re-filed five times). Finish what fits in');
      console.error('this run, mark gaps a street visitor would not notice `within tolerance` in the');
      console.error('match record, write anything left into the discrepancy register, and if the');
      console.error(`ticket still cannot close: node tools/ticket.mjs release ${t.id} --why "…"\n`);
      console.error('Only the owner reopens it:');
      console.error(`  node tools/ticket.mjs split ${t.id} "piece" "piece" --owner-asked "<his words>"`);
      process.exit(1);
    }

    // A SPLIT MUST NOT PUT TWO RUNS ON ONE ACCEPTANCE (T-1344) — see `liveWorkOn`.
    // A rival claim or an open PR refuses, unless the splitter says why it knows better.
    const live = liveWorkOn(t, { pulls: pullsFromFlag(), lockless: has('no-lock') });
    for (const n of live.notes) console.error(`  note: ${n}`);
    const why = typeof flag('why') === 'string' ? flag('why').trim() : '';
    if (live.rival.length && !(has('anyway') && why)) {
      console.error(`${t.id} IS ALREADY BEING WORKED, so splitting it now mints pieces nobody holds`
        + ` out of a parent somebody does:`);
      for (const l of live.rival) console.error(`  ${l}`);
      for (const b of live.branches) console.error(`  branch ${b}`);
      console.error(`\nThat run would carry on onto one piece while the same piece goes into the queue`
        + ` for a fresh claim,\nand the two claims never meet: T-1144 was split under a live branch and`
        + ` #1477 and #1480 built\nthe same acceptance twice. Leave the split to the run that holds it,`
        + ` or take the next workable ticket:\n  node tools/ticket.mjs list --workable\n`
        + (has('anyway') ? `\n--anyway needs --why "…": the pieces carry that reason to whoever claims them next.\n` : '')
        + `If that work is dead, or you are coordinating with it, split anyway and say why:\n`
        + `  node tools/ticket.mjs split ${t.id} "first piece" "second piece" --anyway --why "what you know"`);
      process.exit(1);
    }
    // EVERY CHILD SAYS WHAT WAS ALREADY ON ITS PARENT, so the next run to claim one can
    // see it is walking into somebody's work rather than finding out at the merge.
    const onParent = [
      ...live.own.map((l) => `- ${l} — held by the run that split it`),
      ...(live.here ? [`- branch \`${live.here}\` — the splitter's own`] : []),
      ...live.rival.map((l) => `- ${l}`),
      ...live.branches.map((b) => `- branch \`${b}\``),
    ];
    const liveNote = !onParent.length ? '' : `## SPLIT WHILE WORK STOOD ON THE PARENT\n\n`
      + `When ${t.id} was split (${nowIso()}), this was already on it. Read it before you claim`
      + ` this piece, and check the PR list for a branch that has already taken it:\n\n${onParent.join('\n')}\n\n`
      + (live.own.length || live.here
        ? `The run that split it (${live.me ?? 'by hand'}) may be working one of the pieces now.\n\n` : '')
      + (live.rival.length ? `Split past that with --anyway: "${why}"\n\n` : '');
    const minted = mintIds(tickets, titles.length);
    const rows = [];
    titles.forEach((title, n) => {
      const id = minted[n];
      const child = {
        file: ticketPath(id, title),
        id, title, state: 'open', epic: t.epic, requested_by: t.requested_by,
        seen: t.seen, effort: 'S', legacy_id: t.legacy_id, parent: t.id,
        opened: today(), closed: null, closed_at: null, pr: null,
        claimed_by: null, claimed_run: null, blocked_on: null,
        needs_bake: false,
        body: `\n${title}.\n\nPiece ${n + 1} of ${titles.length} of **${t.id} — ${t.title}**, `
          + `split because the parent needed more than one run's demonstration to be done. `
          + `The parent keeps the full ask and its links; this ticket owns one slice of it.\n\n`
          + liveNote
          + (/^## Image gate/m.test(t.body || '')
            ? `## Image gate stays on ${t.id}\n\n${t.id} carries an \`## Image gate\` section. The last of these `
              + `pieces to close is refused (\`done\`) until every building it names matches every one of its `
              + `reference views, so a slice that leaves a difference open says so in the match record.\n\n`
            : '')
          + (photoStop ? `## SPLIT PAST THE PHOTO-TICKET STOPPING RULE, BECAUSE THE OWNER ASKED\n\n${photoStop}; split on the owner's words:\n\n> ${ownerAsked}\n\n` : '')
          + `**Acceptance:** (state it before working — one demonstration, never weakened to pass)\n`,
      };
      writeTicket(child);
      rows.push(`${id} — ${title}`);
      console.log(`  ${id}  ${title}`);
    });
    queueReplace(t.id, rows, t.title);
    t.state = 'split'; t.closed = today(); t.closed_at = nowIso();
    writeTicket(t); generateBoard(loadAll());
    // SPLIT KEEPS THE CLAIM. It used to give it back, "exactly as `done`, `block`
    // and `withdraw` do", because on 2026-09-14 thirteen of the nineteen markers
    // standing on the remote belonged to tickets in state `split`. That reasoning
    // was right about the litter and wrong about the lock, and T-1145 is what it
    // cost on 2026-09-17:
    //
    //   03:38:16  run 35200021551 claims T-1145, splits it, and the release here
    //             deletes claim/t-1145 while its own PR is still unopened.
    //   03:57:43  run 35202200830 reads `dev`, where the split has not landed and
    //             T-1145 is still `open` at the top of the queue, finds no lock,
    //             and claims the same ticket.
    //
    // Both runs then split T-1145 into DIFFERENT children — #1386 minted T-1224/
    // T-1225/T-1226, #1387 minted T-1223/T-1224/T-1229 — and built plural dated
    // roles twice, two ways, with colliding ids. Nineteen minutes apart, and the
    // lock that exists to stop exactly this had been handed back by the first run.
    //
    // A SPLIT IS NOT FINISHED WORK. `done` and `withdraw` end a run: rule 7 has
    // its PR merging minutes later, so the window where `dev` disagrees is short.
    // A split is the OPPOSITE — the run carries on for another hour working a
    // child, and for that whole hour `dev` still offers the parent. That is the
    // widest window any terminal state has, and it is the one that was opened.
    //
    // The litter is collected by age instead, which is what `RUN_HOURS` is for:
    // `ticket.mjs claims --sweep` deletes any marker older than three hours and
    // `.github/steward/pr-lap.sh` runs it on every lap. So a marker outlives the
    // run that took it by at most a sweep, and never outlives the merge that
    // makes the split visible.
    //
    // `tools/test_ticket_claim_split.mjs` holds both halves: the lock stands after
    // a split, and a second claim on the split parent is refused while it does.
    console.log(`${t.id} → split into ${titles.length}; children hold its place in QUEUE`);
    break;
  }
  case 'list': {
    // `--group T-NNNN` (T-2938): the shortlist of plausible group-mates for an anchor.
    if (typeof flag('group') === 'string') {
      const anchor = find(tickets, flag('group').toUpperCase());
      const limit = Number(flag('limit')) || 8;
      const { rows, more, band } = groupMatesFor(anchor, tickets, { limit });
      console.log(`Group-mates for ${anchor.id} (${anchor.effort ?? '?'}${anchor.needs_bake === true ? ', needs bake' : ''}`
        + `, band ${band ?? '—'}, ${anchor.epic}) — ${anchor.title.slice(0, 90)}`);
      console.log('A hint, not a rule (AGENTS.md § A RUN MAY TAKE A GROUP): read each one before you add it.\n');
      if (!rows.length) {
        console.log(`  No takeable ticket shares a house, a split parent, a cross-reference or a named file with ${anchor.id}.`);
        console.log('  Take it alone.');
        break;
      }
      for (const r of rows) {
        console.log(`  ${r.t.id}  ${String(r.t.effort ?? '?').padEnd(2)} ${r.t.needs_bake === true ? 'bake ' : '     '}`
          + `score ${String(r.score).padStart(2)}  ${r.t.title.slice(0, 80)}`);
        console.log(`          ${r.why.join(' · ')}${claimIsDead(r.t) ? ' · TAKEABLE dead claim' : ''}`);
      }
      if (more) console.log(`  …and ${more} more at score 3+ (--limit N shows them)`);
      console.log(`\n1-5 tickets in all, fitting ONE run: up to five S, or one M plus up to three S; never an L;`
        + `\na needs-bake member only if the run bakes anyway. Claim them together:`
        + `\n  node tools/ticket.mjs claim ${anchor.id} ${rows.slice(0, 2).map((r) => r.t.id).join(' ')} …`);
      break;
    }
    const want = flag('state');
    const shown = tickets.filter((t) => has('workable')
      ? WORKABLE.includes(t.state) && t.decision !== 'pending'
      : (!want || t.state === want));
    const order = queueIds();
    shown.sort((a, b) => (order.indexOf(a.id) + 1 || 9999) - (order.indexOf(b.id) + 1 || 9999));
    // A claim says HOW OLD it is, and a dead one says it is takeable (T-1612): the
    // state word alone sent every run past a claim `claim` would have stolen.
    const span = (h) => elapsedWords(new Date(Date.now() - h * 3.6e6).toISOString());
    const cell = (t) => {
      // A house with work in flight is not takeable (owner, 2026-10-19), and the list
      // says so on the line, so a slice counting rows skips it as `claim` will.
      if (has('workable') && t.state === 'open') {
        const { house, rivals } = houseRivals(t, tickets);
        if (rivals.length) return `HOUSE BUSY ${house} (${rivals[0].split(' ')[0]})`;
      }
      if (t.state !== 'claimed') return String(t.state);
      const age = claimAgeHours(t);
      if (claimIsDead(t)) return `TAKEABLE dead claim ${span(age)}`;
      return age === null ? 'claimed' : `claimed ${span(age)}`;
    };
    const width = Math.max(13, ...shown.map((t) => cell(t).length));
    for (const t of shown) {
      console.log(`${t.id}  ${cell(t).padEnd(width)} ${t.requested_by === 'owner' ? 'OWNER ' : '      '}${t.title}`);
    }
    const dead = shown.filter(claimIsDead);
    if (dead.length) {
      console.log(`\n${dead.length} claim(s) above are older than the ${RUN_HOURS}h run window — a run that died. `
        + 'They are WORKABLE, in their queue place: `claim` steals a dead claim without --force.');
    }
    if (has('workable')) {
      const waiting = tickets.filter((t) => WORKABLE.includes(t.state) && t.decision === 'pending');
      if (waiting.length) {
        console.log(`\n${waiting.length} more in the queue WAITING ON THE OWNER (decision: pending — not workable):`);
        for (const t of waiting) console.log(`${t.id}  ${t.title}`);
      }
    }
    break;
  }
  /**
   * PRUNE — drop every queue line whose ticket is no longer workable on THIS tree.
   *
   * WHY (2026-09-17). Three branches went red on the same day on `ticket.mjs check`
   * — #1387, #1389, #1392 — each of them listing a ticket that had finished on `dev`
   * while the branch was open. It is the commonest red the lap leaves behind, and it
   * is entirely mechanical: a branch's QUEUE.md is a snapshot, `dev` closes tickets
   * under it, and the two disagree until somebody deletes a line by hand.
   *
   * It is not untidiness. A done ticket at the top of the queue is the exact shape of
   * available work, and it is how T-0429 came to be rebuilt across 116 files.
   *
   * THE RULE IS THE GATE'S OWN, not a second opinion: `check` refuses a queue line
   * whose ticket is not open/claimed/review, so that is what this removes. It can
   * only DELETE a line, never add or reorder one, which is what makes it safe for an
   * automaton to run — the owner's ranking is untouched and a line that should stay
   * cannot be moved by it. `--dry-run` prints without writing.
   */
  case 'prune': {
    const workable = new Set(tickets.filter((t) => WORKABLE.includes(t.state)).map((t) => t.id));
    const state = new Map(tickets.map((t) => [t.id, t.state]));
    const lines = queueLines();
    const dropped = [];
    const kept = lines.filter((l) => {
      const id = queueId(l);
      if (!id || workable.has(id)) return true;
      dropped.push(`${id} (${state.get(id) ?? 'no such ticket'})`);
      return false;
    });
    if (!dropped.length) { console.log('queue prune: nothing to drop — every line is workable'); break; }
    if (has('dry-run')) {
      console.log(`queue prune: ${dropped.length} line(s) WOULD be dropped — ${dropped.join(', ')}`);
      break;
    }
    writeFileSync(QUEUE, kept.join('\n').replace(/\n+$/, '\n'));
    generateBoard(loadAll());
    console.log(`queue prune: dropped ${dropped.length} line(s) — ${dropped.join(', ')}`);
    break;
  }
  /**
   * THE OTHER HALF OF `prune`, AND THE ONE THE LAP COULD NOT DO (T-1285).
   *
   * `prune` DELETES a queue line whose ticket is finished. The fault that actually
   * held the pull-request queue shut runs the other way: a line the BASE added while
   * a branch was open, LOST by the merge. QUEUE.md is in pr-lap.sh's `GENERATED` set,
   * so a conflict there is cleared by taking a side and letting a tool rewrite the
   * file — and for this file the tool is `board`, which regenerates BOARD.md from the
   * queue and can only ever preserve what the side it took already said. Take the
   * branch's side and every line `dev` added is gone.
   *
   * It is not hypothetical and it is not rare. Measured 2026-09-17 on the two PRs the
   * lap had just pushed: #1400 was missing 28 of dev's queue lines and #1392 was
   * missing 27, both red on the single gate step `ticket queue`, one of 439 — and
   * `prune` ran on both, correctly, and could do nothing. Every line was one of the 27
   * reconstruction tickets dev took in #1402 plus T-1177's retitle.
   *
   * WHAT IT WILL NOT DO IS INVENT AN ORDER. The queue is the OWNER's ordering; that is
   * why `prune` only deletes and why `new` refuses to guess a position without
   * `--after`. So this does not append and it does not sort: it takes the base's queue
   * whole, then walks the branch's queue and puts back each line the base does not
   * carry AFTER THE SAME LINE IT FOLLOWED ON THE BRANCH. A line whose predecessor is
   * not in the base's queue either — the only case with no answer — goes to the foot,
   * which is where `new` puts a line it cannot place, and the report says so.
   *
   *   node tools/ticket.mjs reconcile [--base origin/dev] [--dry-run]
   */
  case 'reconcile': {
    // REPO MODE: there is nothing to reconcile. This existed because a code branch
    // carried a SNAPSHOT of QUEUE.md that `dev` moved under it; the tickets repo has no
    // branches to go stale — every write is rebased onto its main before it lands.
    if (inRepoMode()) { console.log('queue reconcile: the queue is its own repository — nothing to reconcile'); break; }
    const base = flag('base') ?? 'origin/dev';
    let baseLines;
    try {
      baseLines = git(['show', `${base}:chicago/4d/tickets/QUEUE.md`]).split('\n');
    } catch {
      console.error(`queue reconcile: cannot read ${base}:chicago/4d/tickets/QUEUE.md — `
        + 'fetch the base first, or pass --base <ref>.');
      process.exit(1);
    }
    // IT WORKS ON THE BRANCH'S FILE, NOT THE BASE'S, AND THE FIRST CUT HAD THAT BACKWARDS.
    //
    // Rebuilding on top of `baseLines` restored the ticket lines correctly and threw away
    // every NON-ticket line the branch had written — the band headers, the owner's ordering
    // notes, the preamble. It was caught the day it shipped: the owner's ruling of
    // 2026-09-17 renumbered the parked jaunts bands from 5F-5J to 6 and wrote the
    // fall-through rule into the header, the lap ran, and #1413 merged WITHOUT either,
    // because the lap's own reconcile had quietly taken dev's headers back. A tool that
    // silently reverts the thing a branch came to say is worse than the fault it fixes.
    //
    // So: start from the BRANCH's file, keep its prose exactly, and only ADD the ticket
    // lines the base carries and the branch has lost — each after the line it follows in
    // the BASE, which is the owner's ranking of it. Nothing here deletes a line; `prune`
    // owns deletion and applies the gate's own rule.
    const mine = queueLines();
    const mineIds = new Set(mine.map(queueId).filter(Boolean));
    const out = [...mine];
    const restored = [];
    const skipped = [];
    // …AND A LINE THE BRANCH CLOSED IS NOT A LINE THE BRANCH LOST.
    //
    // The base's queue is the base's view of what is open. A branch that CLOSES a
    // ticket removes its line, and to this reconcile that is indistinguishable from
    // the loss it exists to repair — so it put the line back, and `check` then failed
    // the branch for queueing a ticket the same branch had marked done. Measured on
    // #1454 (T-1311): reconcile restored two lines, one genuinely lost and one the PR
    // had just closed. The branch's own ticket files are the authority on state here,
    // exactly as they are for `check`, so a base line whose ticket is no longer
    // workable is reported and left out rather than restored.
    const workable = new Set(tickets.filter((t) => WORKABLE.includes(t.state)).map((t) => t.id));
    let prev = null;
    for (const line of baseLines) {
      const id = queueId(line);
      if (!id) continue;
      if (!mineIds.has(id) && !workable.has(id)) {
        const t = tickets.find((x) => x.id === id);
        skipped.push(`${id} (${t ? t.state : 'no ticket file'})`);
        prev = id;
        continue;
      }
      if (!mineIds.has(id)) {
        const at = prev === null ? -1 : out.findIndex((l) => queueId(l) === prev);
        if (at >= 0) { out.splice(at + 1, 0, line); restored.push(`${id} (after ${prev})`); }
        else {
          const top = out.findIndex((l) => queueId(l) !== null);
          if (top < 0) { out.push(line); restored.push(`${id} (to the foot — this queue has no lines)`); }
          else { out.splice(top, 0, line); restored.push(`${id} (to the top — it led the base's queue)`); }
        }
      }
      prev = id;
    }
    const lost = restored.length;
    if (skipped.length) {
      console.log(`queue reconcile: ${skipped.length} line(s) of the base were NOT restored — `
        + 'this branch closed them:');
      for (const row of skipped) console.log(`  ${row}`);
    }

    // AND THE LABEL FOLLOWS THE TICKET, because `check` already rules that it does:
    // "the ticket wins; rewrite the line as …". A title edited on the base while a branch
    // was open leaves the branch's line carrying the old words, and the gate refuses it —
    // #1417 went red on exactly that, one step of 441, after T-1276 was retitled on dev.
    // Rewriting a label can never lose the owner's intent the way reordering could: the
    // ORDER is untouched and the title is the ticket's own.
    const relabelled = [];
    const byId = new Map(tickets.map((t) => [t.id, t]));
    for (let i = 0; i < out.length; i += 1) {
      const id = queueId(out[i]);
      const t = id && byId.get(id);
      if (!t || !t.title) continue;
      const label = queueLabel(out[i]);
      if (label && label !== t.title) {
        out[i] = `${id} — ${t.title}`;
        relabelled.push(id);
      }
    }
    if (has('dry-run')) {
      console.log(`queue reconcile: ${lost} line(s) of ${base} WOULD come back, `
        + `${relabelled.length} label(s) WOULD follow their ticket; `
        + "this branch's own lines and its headers are untouched");
      for (const r of restored) console.log(`  ${r}`);
      break;
    }
    writeFileSync(QUEUE, out.join('\n').replace(/\n+$/, '\n'));
    generateBoard(loadAll());
    console.log(`queue reconcile: ${lost} line(s) of ${base} the merge had lost are back, `
      + `${relabelled.length} label(s) rewritten from their ticket`
      + `${relabelled.length ? ` (${relabelled.join(', ')})` : ''}; `
      + "this branch's own lines and its headers are untouched");
    for (const r of restored) console.log(`  ${r}`);
    break;
  }
  case 'board': {
    // THE PARKED-PR READ IS OPT-IN (`--parked`), and that is deliberate. `board` is
    // run by `publish.sh`, by `pr-lap.sh` and by the merge driver — all of them
    // offline-safe, all of them on the hot path of a gate — and a network call on
    // that path buys a slow, flaky publish for a section nobody reads there. The
    // `board` branch the settle workflow force-pushes is what Manager's 4D Board
    // and the owner actually read, and settle.yml asks for it there.
    //
    // `--pr-json <file>` is the offline demonstration, the same device
    // `landed --pr-json` and `inflight --branches-json` use, and for the same
    // reason: against the live repository the right answer changes by the hour, so
    // the gate asserts the READING. It never reaches the network.
    const prFixture = flag('pr-json');
    const parked = typeof prFixture === 'string'
      ? collectParked({ fixture: JSON.parse(readFileSync(prFixture, 'utf8')) })
      : has('parked') ? collectParked() : null;
    generateBoard(tickets, parked);
    console.log(`BOARD.md + tickets.json regenerated (${tickets.length} tickets)`);
    if (parked) {
      console.log(parked.ok
        ? `   parked pull requests: ${parked.rows.length}`
          + `${parked.rows.length ? ` — ${parked.rows.map((r) => `#${r.number} ${r.label}`).join(', ')}` : ''}`
        : `   parked pull requests: NOT READ — ${parked.why}`);
    }
    if (has('json')) console.log(JSON.stringify(parked, null, 2));
    break;
  }
  /**
   * WHAT IS BEING WORKED ON RIGHT NOW — the one question the files cannot answer.
   *
   * A ticket's state lives in its file, and the file only reaches `dev` when its PR
   * merges, so BOARD.md can show the queue and what has landed but never what is in
   * flight. The remote branch list can: a run pushes its branch in its first commit,
   * hours before anything merges. So read the branches and map them back to tickets.
   *
   * Three things fall out of that mapping, and each is worth seeing:
   *   - a branch on an OPEN ticket — that is the loop, working, right now;
   *   - a branch on a DONE ticket — a leftover, safe to delete;
   *   - a ticket the files call `claimed` with no branch — an abandoned claim.
   *
   * A FOURTH, since T-0852: a branch older than a run whose ticket the files still
   * call `claimed`. That used to be filed under "cold", which said it was finished
   * or litter when it was neither — see `inflightState` for the cohort that cost.
   */
  case 'inflight': {
    const here = currentBranch();
    // `--branches-json <file>` is the offline demonstration, the same device
    // `landed --pr-json` uses and for the same reason: the correct answer against
    // the real remote changes hourly, so the gate runs on a constructed branch list
    // ([{ name, age_hours }]) and asserts the READING rather than the day.
    const fixtureFile = flag('branches-json');
    // ID-MINT LEASES ARE NOT BRANCHES ON UNFINISHED TICKETS (T-1666). Every ticket
    // in the repository has an `idlock/t-NNNN` reservation standing on the remote
    // from the day it was filed, so counting them here reported the whole queue as
    // in flight. Filtered on the way in rather than at the print, so the fixture
    // mode is held to the same reading — and after the fixture is parsed, because
    // the gate constructs the list a real remote would hand over.
    const everyBranch = (typeof fixtureFile === 'string'
      ? JSON.parse(readFileSync(fixtureFile, 'utf8')).map((b) => ({
          name: b.name, age: b.age_hours === null || b.age_hours === undefined ? null : Number(b.age_hours),
        }))
      : remoteBranches().map((b) => ({ name: b.name, sha: b.sha, age: branchAgeHours(b.sha) }))
    ).filter((b) => !isIdLock(b.name));
    // LAP LOCKS ARE NOT WORK BRANCHES EITHER (T-1721): each says a run is lapping one
    // pull request, and is read beside that PR below. A marker is a parentless commit
    // this clone never fetched, so live mode asks the remote for its age and holder.
    const laps = new Map();
    for (const b of everyBranch.filter((x) => isLapMarker(x.name))) {
      const info = typeof fixtureFile === 'string' ? { ageHours: b.age, by: null } : inspectMarker(b.name);
      laps.set(lapPrOf(b.name), { age: info.ageHours, by: info.by?.split('\n')[0] ?? null });
    }
    const branches = everyBranch.filter((b) => !isLapMarker(b.name));
    const locked = lockedIds(branches);
    const rows = [];
    for (const b of branches) {
      const t = tickets.find((x) => branchCarries(b.name, x.id));
      if (t) rows.push({ b: b.name, t, age: b.age, how: inflightState(t.state, b.age, locked.has(t.id)) });
    }

    // THE PR LIST, ASKED BEFORE ANYTHING IS PRINTED (T-1155). `recoverable` is the one
    // reading that needs it: a cold branch on an unfinished ticket is either work whose
    // PR merged long ago — litter, T-0429's shape — or work that never got a PR at all
    // and is invisible to every other instrument here. Only this answer tells them apart,
    // so when it does not come, nothing is upgraded and the report says why.
    const prFixtureFile = flag('pr-json');
    // THE FIXTURE MODE REACHES NO NETWORK, EVER. `--branches-json` is the gate's
    // constructed branch list, and its whole value is that the reading it asserts is
    // the tool's and not today's GitHub. If that run were allowed to fall through to
    // the live PR list, `recoverable` would depend on the real repo's merge history
    // and the test would pass or fail by the hour. Supply `--pr-json` to exercise it.
    const offlineFixture = typeof fixtureFile === 'string' && typeof prFixtureFile !== 'string';
    const landed = (has('no-landed') || offlineFixture) ? null : (() => {
      try {
        return collectLanded(tickets, {
          fixture: typeof prFixtureFile === 'string'
            ? JSON.parse(readFileSync(prFixtureFile, 'utf8')) : null,
          maxPages: Math.max(1, Math.min(30, Number(flag('pages')) || 6)),
        });
      } catch { return null; }                       // rule 3: never stop a run
    })();
    // THE OPEN PULL REQUESTS, BY THE BRANCH THEY SIT ON (T-1427). An open PR is the
    // loudest statement there is that a branch's work is visible and somebody's, and
    // until now it was the one thing this report could not see: the fetch asked for
    // closed PRs only, and the projection dropped `head.ref` besides.
    const openPrByRef = new Map();
    for (const pr of (landed?.ok ? landed.pulls : null) ?? []) {
      const ref = pr?.head?.ref;
      if (!ref || pr.merged_at || pr.state !== 'open') continue;
      const prev = openPrByRef.get(ref);
      if (!prev || Number(pr.number) > Number(prev.number)) openPrByRef.set(ref, pr);
    }
    // WHO IS LAPPING EACH `resume` PULL REQUEST (T-1721). `held` is a lap lock younger
    // than a run; `recent` is no lock but a branch pushed inside LAP_FRESH_HOURS, which
    // is what #442's second lap looked like two minutes in; `free` is neither. A branch
    // tip this clone does not hold is fetched first — one ref per resume PR — because an
    // unknowable age is exactly the case that hid #442's lap.
    const lapOf = new Map();
    for (const [ref, pr] of openPrByRef) {
      if (!(pr.labels ?? []).includes('resume') || (pr.labels ?? []).includes('hold')) continue;
      const b = branches.find((x) => x.name === ref);
      if (b && b.age === null && b.sha) {
        gitTry(['fetch', '--quiet', 'origin', `refs/heads/${ref}`]);
        b.age = branchAgeHours(b.sha);
      }
      const lock = laps.get(Number(pr.number)) ?? null;
      const lockLive = !!lock && !markerDead(lock.age);
      const pushed = b?.age ?? null;
      lapOf.set(ref, {
        pr, ref, lock, pushed,
        reading: lockLive ? 'held' : pushed !== null && pushed <= LAP_FRESH_HOURS ? 'recent' : 'free',
      });
    }
    // …and a row whose age that fetch just learned is read again, by the same rule.
    for (const r of rows) {
      if (r.age !== null) continue;
      r.age = branches.find((x) => x.name === r.b)?.age ?? null;
      if (r.age !== null) r.how = inflightState(r.t.state, r.age, locked.has(r.t.id));
    }
    if (landed?.ok) {
      const landedIds = new Set(landed.found.map(({ t }) => t.id));
      // A branch that ever HAD a pull request was never invisible, whatever became of
      // it, so it is not what this reading is for.
      const hadPr = new Set((landed.pulls ?? [])
        .map((pr) => pr?.head?.ref).filter(Boolean));
      for (const r of rows) {
        if (r.how !== 'cold') continue;
        if (!WORKABLE.includes(r.t.state)) continue;
        if (isClaimMarker(r.b)) continue;            // a lock is not work
        // AN OPEN PULL REQUEST OUTRANKS EVERY AGE HEURISTIC HERE. The work is on the
        // remote and readable, so it is not lost; and the cold list's own advice —
        // `git push origin --delete` — would shut somebody's pull request. Neither
        // existing reading is true about it, so it gets its own.
        if (openPrByRef.has(r.b)) { r.how = 'open_pr'; continue; }
        if (landedIds.has(r.t.id) || hadPr.has(r.b)) continue;
        r.how = 'recoverable';
      }
      // AN OPEN PULL REQUEST WHOSE TITLE NAMES A TICKET ITS BRANCH DOES NOT (T-2138).
      // Every row above came from a branch name, so #449 — `T-2122: …` on
      // `claude/project-thread-gfksyy` — printed nothing under T-2122 while it sat open
      // with the whole fix. It is listed under its ticket by the title instead.
      for (const [ref, pr] of openPrByRef) {
        for (const id of prTicketIds(pr.title)) {
          const t = tickets.find((x) => x.id === id);
          if (!t || !WORKABLE.includes(t.state) || branchCarries(ref, id)) continue;
          if (rows.some((r) => r.b === ref && r.t.id === id)) continue;
          rows.push({ b: ref, t, age: branches.find((x) => x.name === ref)?.age ?? null, how: 'open_pr', byTitle: true });
        }
      }
    }

    // Live work first, then the claims that outlived the window, then work nobody can
    // see, then the cold.
    const RANK = { live: 0, held: 1, open_pr: 2, recoverable: 3, cold: 4 };
    rows.sort((a, b) => RANK[a.how] - RANK[b.how] || a.t.id.localeCompare(b.t.id));

    if (!branches.length) {
      console.log('no remote branches readable (no network, or no git) — nothing to report');
      break;
    }
    const live = rows.filter((r) => r.how === 'live');
    const held = rows.filter((r) => r.how === 'held');
    const openPr = rows.filter((r) => r.how === 'open_pr');
    const recoverable = rows.filter((r) => r.how === 'recoverable');
    const cold = rows.filter((r) => r.how === 'cold');
    const age = (r) => ageWords(r.age);
    // Said on every line that has one, not only in the section below: a run reading
    // this list wants the PR number at the branch, not two lists to cross-reference.
    const prNote = (branch) => {
      const pr = openPrByRef.get(branch);
      if (!pr) return '';
      const labels = (pr.labels ?? []).length ? ` · ${pr.labels.join(', ')}` : '';
      const lap = lapOf.get(branch);
      const lapping = lap?.reading === 'held' ? ` · BEING LAPPED (lap lock ${ageWords(lap.lock.age) || 'age unknown'})`
        : lap?.reading === 'recent' ? ` · pushed ${ageWords(lap.pushed)}, no lap lock` : '';
      return `   · PR #${pr.number} OPEN${labels}${lapping}`;
    };
    // A grouped ticket says so, so a reader sees one run on several rows (T-2938).
    const mates = (t) => (t.group && groupMates(t).length ? `   [one group, one PR, with ${groupMates(t).join(', ')}]` : '');
    const say = (r) => {
      console.log(`  ${r.t.id}  ${String(r.t.state).padEnd(9)} ${r.t.requested_by === 'owner' ? 'OWNER ' : '      '}${r.t.title}${mates(r.t)}`);
      console.log(`          ↳ ${r.b}${isClaimMarker(r.b) ? '   (claim lock — claimed, nothing pushed yet)' : ''}${r.b === here ? '   ← you are here' : ''}   ${age(r)}${prNote(r.b)}\n`);
    };

    if (has('json')) {
      console.log(JSON.stringify(rows.map((r) => ({
        id: r.t.id, state: r.t.state, branch: r.b, age_hours: r.age, reading: r.how,
        open_pr: openPrByRef.get(r.b)?.number ?? null,
        by_title: !!r.byTitle,
        lap: lapOf.get(r.b)?.reading ?? null,
        group: r.t.group ? String(r.t.group).split(',') : null,
      })), null, 2));
      break;
    }

    if (!live.length && !held.length) {
      console.log('IN FLIGHT — nothing. No branch carries an unfinished ticket number.');
    } else {
      console.log(`IN FLIGHT — ${live.length + held.length} branch(es) on unfinished tickets:\n`);
      for (const r of live) say(r);
      if (held.length) {
        console.log(`  …and ${held.length} whose branch is older than a run (${RUN_HOURS}h) but whose`);
        console.log('  claim still stands on the remote — a run reading sources for hours looks');
        console.log('  exactly like a run that died after its merge. Do not take one without reading');
        console.log('  its PR first; `ticket.mjs landed` names the ones whose PR already merged.\n');
        for (const r of held) say(r);
      }
    }
    console.log('Git cannot tell you whether a branch LANDED — everything here squash-merges,');
    console.log('so a merged branch never becomes an ancestor of dev. The PR list is the truth:');
    console.log(`  ${REPO_URL}/pulls\n`);

    if (openPr.length) {
      console.log(`OPEN PULL REQUESTS — ${openPr.length} branch(es) whose work is already up for review:\n`);
      for (const r of openPr) {
        const pr = openPrByRef.get(r.b);
        const labels = (pr.labels ?? []);
        console.log(`  ${r.t.id}  ${String(r.t.state).padEnd(9)} ${r.t.requested_by === 'owner' ? 'OWNER ' : '      '}${r.t.title}${mates(r.t)}`);
        console.log(`          ↳ ${r.b}   ${age(r)}${r.byTitle ? '   (the branch names no ticket — its PR title does)' : ''}`);
        console.log(`          PR #${pr.number} is OPEN${labels.length ? ` and labelled ${labels.join(', ')}` : ''}: ${REPO_URL}/pull/${pr.number}`);
        if (labels.includes('hold')) {
          console.log(`          \`hold\` means a run PARKED it for the owner on purpose. Do not rebuild it,`);
          console.log(`          do not take the ticket, and do not delete the branch.`);
        }
        console.log('');
      }
      console.log('The branch is older than a run, or names no ticket at all, so every branch reading');
      console.log('here calls it cold or misses it — but the work is visible, somebody put it up, and');
      console.log('deleting the branch would shut the pull request. Read the PR before you touch the ticket.\n');
    }

    if (lapOf.size) {
      console.log(`RESUME PULL REQUESTS — ${lapOf.size}, and who is lapping each (T-1721):\n`);
      for (const { pr, ref, lock, pushed, reading } of lapOf.values()) {
        console.log(`  PR #${pr.number}  ${ref}   ${REPO_URL}/pull/${pr.number}`);
        if (reading === 'held') {
          console.log(`          BEING LAPPED — ${lapBranch(pr.number)} ${sinceWords(lock.age)}${lock.by ? `, ${lock.by}` : ''}.`);
          console.log('          A live sibling\'s row: do not take it. Take your own row of the queue.');
        } else if (reading === 'recent') {
          console.log(`          its branch was pushed ${ageWords(pushed)} and nobody holds ${lapBranch(pr.number)} — a run`);
          console.log('          may be lapping it without the lock. Read its newest commit and comment first.');
        } else {
          console.log(`          FREE${lock ? ` — ${lapBranch(pr.number)} ${sinceWords(lock.age)}, a dead run's` : ''}. Take it before you merge a line:`);
          console.log(`            node tools/ticket.mjs lap ${pr.number}`);
        }
        console.log('');
      }
    }

    if (recoverable.length) {
      console.log(`RECOVERABLE — ${recoverable.length} branch(es) carrying work NOBODY CAN SEE:\n`);
      for (const r of recoverable) {
        console.log(`  ${r.t.id}  ${String(r.t.state).padEnd(9)} ${r.t.requested_by === 'owner' ? 'OWNER ' : '      '}${r.t.title}`);
        console.log(`          ↳ ${r.b}   ${age(r)}`);
        console.log(`          no merged PR names this ticket and no PR ever carried this branch.`);
        console.log(`          READ IT BEFORE YOU REBUILD IT:  ${REPO_URL}/compare/dev...${r.b}?expand=1\n`);
      }
      console.log('Each of these is an unfinished ticket with commits on the remote and no pull');
      console.log('request — the shape of a run cancelled before it could open one (T-1155). The');
      console.log('queue still offers the ticket, so the next run rebuilds the work unless somebody');
      console.log('reads the branch first. Open its PR, or take its reasoning into your own and');
      console.log('delete it. A branch with an OPEN pull request is not here — it is listed above.\n');
    }

    if (cold.length) {
      console.log(`Cold — finished tickets, or unclaimed branches older than a run whose work`);
      console.log(`       a merged PR accounts for (${cold.length}):`);
      for (const r of cold) {
        console.log(`  ${r.b}  (${r.t.id}, ${r.t.state}${age(r) ? ', ' + age(r) : ''})`);
      }
      console.log('  Most are leftovers whose PR merged; delete with `git push origin --delete <branch>`.\n');
    }

    // A claim with no branch behind it is the shape of an abandoned run.
    const orphans = tickets.filter((t) => ['claimed', 'review'].includes(t.state)
      && !rows.some((r) => r.t.id === t.id));
    if (orphans.length) {
      console.log(`Claimed in the merged files, with no branch on the remote (${orphans.length}) —`);
      console.log('a run that claimed and never pushed, or a branch already deleted:');
      for (const t of orphans) console.log(`  ${t.id}  ${t.title}${t.claimed_by ? `  [${t.claimed_by}]` : ''}${mates(t)}`);
      console.log('');
    }

    const unmatched = branches.length - rows.length;
    if (unmatched > 0) console.log(`${unmatched} other branch(es) carry no ticket number (bakes, chores) — not listed.`);

    // …and the question git cannot answer, asked here because THIS is the command a
    // run reads before it picks work, and its cold list is where a finished ticket
    // hides (T-0802). Best-effort: `--no-landed` skips it, and a failure is silence.
    if (!has('no-landed')) {
      console.log('');
      // The same collection the `recoverable` reading was decided on — asked once.
      try { reportLanded(tickets, { collected: landed ?? undefined }); } catch { /* rule 3 */ }
    }
    break;
  }
  case 'landed': {
    // T-0802. The one question git cannot answer: has this ticket's PR already
    // merged? Read the closed PRs, match the ids their titles LEAD with, and report
    // every unfinished ticket that one of them names. Exit 0 whatever it finds —
    // see reportLanded, and the rules above it.
    const fixtureFile = flag('pr-json');
    let fixture = null;
    if (typeof fixtureFile === 'string') {
      // The offline demonstration: a constructed PR list, so the gate can prove this
      // fires without a network call and without waiting for a live instance.
      fixture = JSON.parse(readFileSync(fixtureFile, 'utf8'));
    }
    // `--pages N` buys a deeper horizon when the report says it did not reach the
    // oldest workable ticket. The default six is ~600 closed PRs, about a fortnight
    // of this lane, which is the window the fault actually lives in.
    const maxPages = Math.max(1, Math.min(30, Number(flag('pages')) || 6));
    const { found } = reportLanded(tickets, { fixture, maxPages });
    if (has('json')) console.log(JSON.stringify(found.map(({ t, pr }) => ({
      id: t.id, state: t.state, pr: pr.number, merged_at: pr.merged_at, pr_title: pr.title,
    })), null, 2));
    break;
  }
  case 'tripwire-self-test': {          // T-1548
    process.exit(tripwireSelfTest());
  }
  case 'check': {
    // No QUEUE.md means no tickets were read at all — the tickets clone is missing, and
    // a gate that checks nothing must not read as a gate that passed.
    if (!existsSync(QUEUE)) {
      console.error(`ticket queue FAILED: no ${path.relative(ROOT, QUEUE)} — the tickets are not here.\n`
        + '  They live in kevinrhaas/chicago-tickets: `bash tools/tickets.sh` clones them into tickets/.');
      process.exit(1);
    }
    let dirty = '';
    let ahead = '';
    if (inRepoMode()) {
      dirty = tgit(['status', '--porcelain', '--untracked-files=all']).stdout?.trim() ?? '';
      ahead = tgit(['rev-list', '--count', '@{u}..HEAD']).stdout?.trim() ?? '';
      if (dirty) console.error(`  WARNING: the tickets clone has changes nobody else can see yet:\n${dirty.split('\n').map((l) => `    ${l}`).join('\n')}\n  push them: node tools/ticket.mjs sync -m "what changed"`);
      if (ahead && ahead !== '0') console.error(`  WARNING: the tickets clone is ${ahead} commit(s) ahead of its remote — push: bash tools/tickets.sh --push`);
    }
    const problems = check(tickets);
    /**
     * WHOSE RED IS IT? (T-1593.) `--inherited-warn` is how `tools/check.sh` asks, and it
     * is the whole difference between a gate that says "your change is wrong" and one
     * that says "the queue is wrong, here is who filed it and the one command that
     * clears it". Three conditions, and all three have to hold:
     *
     *   the flag         only the code repository's gate passes it. Run bare — by hand,
     *                    or by the tickets repository's own CI — `check` is strict, which
     *                    is what keeps the rule enforced SOMEWHERE.
     *   repo mode        in embedded mode the tickets sit inside this repo and ARE in the
     *                    diff, so every fault is the branch's own. (Every sandbox test
     *                    runs embedded, and is held to the old behaviour exactly.)
     *   a clean clone    if the tickets clone is dirty or ahead of its remote, THIS RUN
     *                    put it in that state, so whatever is wrong is this run's own and
     *                    still fails. That is the honest half of the distinction: what a
     *                    pull request cannot fix is what it did not cause.
     *
     * A fault of scope 'code' fails either way — it is in the diff under review.
     */
    const warnInherited = has('inherited-warn') && inRepoMode()
      && !dirty && (!ahead || ahead === '0');
    const fatal = problems.filter((x) => x.scope === 'code' || !warnInherited);
    const warned = problems.filter((x) => !fatal.includes(x));
    if (warned.length) {
      console.error(`  WARN: ${warned.length} queue fault(s) this pull request cannot fix — they are the`);
      console.error('  state of kevinrhaas/chicago-tickets, a different repository, which no code diff');
      console.error('  carries (T-1593). Reported, not charged to this branch:');
      for (const x of warned) {
        console.error('    - ' + x.text);
        const filing = filingOf(x, tickets);
        if (filing) console.error(`      ↳ ${filing}`);
      }
      console.error('  Whoever runs the command above clears it for EVERY open pull request at once:');
      console.error('  `bash tools/tickets.sh` for a clone, then run it there. If it is the owner\'s to');
      console.error('  answer, `node tools/ticket.mjs ask T-NNNN --question "…"` puts it on his board.');
    }
    if (fatal.length) {
      console.error('ticket queue FAILED:');
      for (const x of fatal) console.error('  - ' + x.text);
      process.exit(1);
    }
    const open = tickets.filter((t) => WORKABLE.includes(t.state)).length;
    // Waiting on the owner = parked as blocked-owner OR asked in the queue (`ask`).
    const blocked = tickets.filter((t) => t.state === 'blocked-owner' || t.decision === 'pending').length;
    console.log(`ticket queue OK — ${tickets.length} tickets, ${open} in the queue, ${blocked} waiting on the owner`
      + (warned.length ? ` — and ${warned.length} inherited fault(s) reported above as WARN, none of them this branch's` : ''));
    break;
  }
  /**
   * TAKE A `resume` PULL REQUEST BEFORE LAPPING IT (T-1721) — see "the lap lock" above.
   *
   *   ticket.mjs lap 466              take lap/pr-466, or be told who holds it (exit 1)
   *   ticket.mjs lap 466 --release    give it back: merged, handed on, or abandoned
   *   ticket.mjs lap 466 --force      take it from a live holder, deliberately
   *   ticket.mjs lap 466 --status     read it, take nothing: the server sweeps ask this (T-2929)
   *
   * A refusal is the whole point: the PR is a sibling's for this run, and the run takes
   * its own row of the queue instead. A marker older than RUN_HOURS is a dead run's and
   * is stolen without asking, so a crashed lap strands a PR for three hours at most.
   */
  case 'lap': {
    const n = Number(String(args[0] ?? '').replace(/^#/, ''));
    if (!Number.isInteger(n) || n <= 0) {
      console.error('usage: ticket.mjs lap <PR number> [--status] [--release] [--force] [--by who] [--run url]');
      process.exit(2);
    }
    const branch = lapBranch(n);
    /**
     * `--status`: READ the lock, take nothing (T-2929). The server lap and merge-ready
     * ask this before they touch PR #N, because neither did: #1132's lap/pr-1132 was
     * taken at 13:00Z on 2026-10-20, pr-lap.sh pushed df6ae544a over it at 13:19Z and
     * merge-ready merged that at 13:37Z, so the holding run's merge, its ten-minute
     * re-derive, check.sh and smoke were all thrown away. One line on stdout and an
     * EXIT CODE, which is the protocol (a stub that prints nothing and exits 0 is free):
     *   0  free     nobody holds it
     *   0  stale    a dead run's (markerDead) — never a hold; `claims --sweep` clears it
     *   3  held     a live run holds it (age unknown counts, as `lap` and `inflight` say)
     *   4  unknown  the remote did not answer — a caller must not read that as free
     */
    if (has('status')) {
      const info = inspectMarker(branch);
      const who = info.by ? ` — ${info.by.split('\n').filter((l) => !l.startsWith('nonce: ')).join(' | ')}` : '';
      if (info.unreadable) { console.log(`unknown ${branch} — the remote did not answer: ${info.unreadable}`); process.exit(4); }
      if (!info.sha) { console.log(`free ${branch} — nobody holds it`); break; }
      if (markerDead(info.ageHours)) {
        console.log(`stale ${branch} — ${sinceWords(info.ageHours)}, older than a run (${RUN_HOURS}h): a dead run's, not a hold${who}`);
        break;
      }
      console.log(`held ${branch} — ${sinceWords(info.ageHours)}${info.ageHours === null ? ' (read as held, as `lap` reads it)' : ''}${who}`);
      process.exit(3);
    }
    if (has('release')) {
      const r = gitTry(['push', 'origin', '--delete', branch]);
      const gone = /remote ref does not exist|unable to delete/i.test(r.err || '');
      console.log(r.ok ? `${branch} released` : gone ? `${branch} was not held — nothing to release`
        : `${branch} NOT released (${(r.err || '').split('\n').filter(Boolean).pop() || 'no reason given'})`
          + ` — litter, not a block: it is stolen once it is ${RUN_HOURS}h old`);
      break;
    }
    const by = `${flag('by') ?? 'run'} ${new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })} CT`;
    const lock = takeMarker(branch, `lap PR #${n}`, by, flag('run') ?? runUrl(), { steal: has('force') });
    if (lock.unknown) {
      console.error(`  note: lap lock not taken (${lock.unknown}) — proceeding; a remote that cannot`
        + ` answer is never a stop`);
      break;
    }
    if (!lock.held) {
      const run = lock.by?.split('\n').find((l) => l.startsWith('run: '));
      console.error(`PR #${n} IS BEING LAPPED by another run — ${branch} ${sinceWords(lock.ageHours)}`
        + `${lock.raced ? ', and another run took it while this one looked' : ''}\n`
        + `  ${lock.by ? lock.by.split('\n')[0] : 'holder unknown'}\n${run ? `  ${run}\n` : ''}`
        + `\nIt is a live sibling's row. Take your own row of the queue instead:\n`
        + `  node tools/ticket.mjs list --workable\n`
        + `A lap older than ${RUN_HOURS}h is a dead run's and is stolen automatically. To override now:\n`
        + `  node tools/ticket.mjs lap ${n} --force`);
      process.exit(1);
    }
    if (lock.stolen) console.log(`  stole a dead lap (${sinceWords(lock.stolen.ageHours)}) — ${lock.stolen.by?.split('\n')[0] ?? 'holder unknown'}`);
    console.log(`PR #${n}: ${branch} taken — this run laps it. Every other run's \`inflight\` now says so.\n`
      + `Give it back once the PR merges or is handed on:  node tools/ticket.mjs lap ${n} --release`);
    break;
  }
  case 'claims': {
    // The claim locks, and a broom for the ones nobody released. A stale marker
    // is never a BLOCK — the next claim steals it — so this is hygiene, and it
    // is a separate verb because deleting other runs' claims is not something
    // `check` should ever do on its way past.
    // Lap locks (T-1721) are leases on a pull request and age out by the same rule.
    const markers = remoteBranches().filter((b) => isClaimMarker(b.name) || isLapMarker(b.name));
    if (!markers.length) { console.log('no claim or lap locks held'); break; }
    console.log(`CLAIM AND LAP LOCKS — ${markers.length} held:\n`);
    const stale = [];
    for (const m of markers) {
      const id = tickets.find((t) => branchCarries(m.name, t.id))?.id;
      const info = isLapMarker(m.name) ? inspectMarker(m.name)
        : inspectClaim(id ?? m.name.replace(/^claim\//, '').toUpperCase());
      const dead = markerDead(info.ageHours);
      if (dead) stale.push(m.name);
      console.log(`  ${m.name.padEnd(18)} ${sinceWords(info.ageHours)}${dead ? '  ← older than a run' : ''}`);
      if (info.by) for (const line of info.by.split('\n').filter(Boolean)) console.log(`      ${line}`);
    }
    if (has('sweep')) {
      for (const name of stale) {
        const ok = gitTry(['push', 'origin', '--delete', name]).ok;
        console.log(`  ${ok ? 'deleted' : 'could not delete'} ${name}`);
      }
      if (!stale.length) console.log('\nnothing stale to sweep');
    } else if (stale.length) {
      console.log(`\n${stale.length} older than ${RUN_HOURS}h — \`ticket.mjs claims --sweep\` deletes those.`);
    }

    // T-1287's id locks are a different animal and are swept by a different rule.
    // A claim is a LEASE — it expires with the run, and age is what makes it stale.
    // An id reservation is not a lease: it says an id is spoken for, and it has to
    // hold from the minute a run mints until the ticket reaches `dev`, which may be
    // hours and several merges later. Age would delete it exactly when it is still
    // doing its job. So the rule is possession: once the ticket IS on the base, the
    // ticket file is the reservation and the marker is litter.
    const idLocks = remoteBranches().filter((b) => /^idlock\/t-\d{4}$/.test(b.name));
    if (idLocks.length) {
      // TWO WAYS A RESERVATION STOPS BEING ONE, and only the first was obvious.
      //
      //   landed    — the tree carries the ticket, so the ticket file IS the
      //               reservation and the marker is litter.
      //   abandoned — no tree anywhere carries it and the marker is older than a
      //               run. The mint never became a ticket: a run died between
      //               reserving and writing, or somebody probed the mechanism.
      //               Swept by AGE here because possession can never arrive —
      //               without this an abandoned lock is litter for ever, and it
      //               also burns the id, since the next mint steps past a held ref.
      const idOfLock = (b) => b.name.replace(/^idlock\//, '').toUpperCase();
      const landed = idLocks.filter((b) => tickets.some((t) => t.id === idOfLock(b)));
      const abandoned = idLocks.filter((b) => {
        if (tickets.some((t) => t.id === idOfLock(b))) return false;
        const age = branchAgeHours(b.sha);
        return age !== null && age > RUN_HOURS;
      });
      console.log(`\nID LOCKS — ${idLocks.length} held, ${landed.length} landed, ${abandoned.length} abandoned`);
      if (has('sweep')) {
        for (const b of [...landed, ...abandoned]) {
          const ok = gitTry(['push', 'origin', '--delete', b.name]).ok;
          console.log(`  ${ok ? 'deleted' : 'could not delete'} ${b.name}`);
        }
        if (!landed.length && !abandoned.length) {
          console.log('  nothing to sweep — every reservation is still in flight');
        }
      } else if (landed.length || abandoned.length) {
        console.log(`  \`ticket.mjs claims --sweep\` deletes the ${landed.length + abandoned.length} `
          + 'that are no longer reserving anything.');
      }
    }
    break;
  }
  /**
   * ASK — put a question to the owner WITHOUT taking the ticket out of the queue.
   *
   * Owner, 2026-09-23: decisions were piling up in PR bodies and chat, and he had to
   * prompt for each one. "Leave them in the queue and add a comment with the question
   * and options." So the ticket keeps its rank, gains `decision: pending` and a
   * `## Decision needed` section (question, lettered options, recommendation), and a
   * `#   ? T-NNNN DECISION:` comment line under its queue entry. `list --workable` and
   * `claim` step over it until it is answered — on Manager's board (one click), or by
   * editing the ticket to `decision: answered` + `decision_answer: <key>`.
   *
   *   ticket.mjs ask T-NNNN --question "…" --option a="…" --option b="…" [--rec a --why "…"]
   */
  case 'ask': {
    const t = find(tickets, args[0]);
    const question = flag('question');
    const options = [];
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] !== '--option') continue;
      const m = /^([a-z])\s*=\s*([\s\S]+)$/i.exec(String(args[i + 1] ?? ''));
      if (m) options.push({ key: m[1].toLowerCase(), label: m[2].trim().replace(/\s+/g, ' ') });
    }
    if (!question || question === true || options.length < 2) {
      console.error('usage: ticket.mjs ask T-NNNN --question "…" --option a="…" --option b="…" [--rec a --why "…"]\n'
        + '  A decision needs a question and at least two lettered options.');
      process.exit(1);
    }
    if (new Set(options.map((o) => o.key)).size !== options.length) { console.error('ask: two options share a letter'); process.exit(1); }
    const rec = flag('rec') ? String(flag('rec')).toLowerCase() : null;
    if (rec && !options.some((o) => o.key === rec)) { console.error(`ask: --rec ${rec} is not one of the options`); process.exit(1); }
    const why = flag('why') && flag('why') !== true ? String(flag('why')).trim() : '';
    const q = String(question).trim().replace(/\s+/g, ' ');
    const section = `## Decision needed\n\n**Question:** ${q}\n\n`
      + options.map((o) => `- (${o.key}) ${o.label}`).join('\n') + '\n'
      + (rec ? `\n**Recommendation:** (${rec}) ${options.find((o) => o.key === rec).label}${why ? ` — ${why}` : ''}\n` : '')
      + `\n**Asked:** ${today()}${runUrl() ? ` by ${runUrl()}` : ''}. Answer on Manager's 4D Board, or set `
      + '`decision: answered` and `decision_answer: <letter>` in this file.\n';
    const body = String(t.body ?? '').replace(/\n## Decision needed\n[\s\S]*?(?=\n## |$)/, '');
    t.body = `${body.replace(/\s*$/, '')}\n\n${section}`;
    t.decision = 'pending'; t.decision_answer = null;
    // A ticket parked as blocked-owner is brought BACK into the queue: the point is
    // that the question is visible where the work is ranked, not in a side band.
    if (t.state === 'blocked-owner') { t.state = 'open'; t.blocked_on = null; }
    writeTicket(t);
    queueDropBlockedLines(t.id);
    if (!queueIds().includes(t.id)) queueInsertDecisionBand(t);
    queueSetDecisionComment(t.id, decisionComment(t.id, q, options, rec));
    generateBoard(loadAll());
    commitMessage = `${t.id}: ask the owner — ${q.slice(0, 64)}`;
    console.log(`${t.id} is waiting on the owner (decision: pending) — it keeps its place in QUEUE`);
    break;
  }
  /**
   * SETTLE — the tickets repo's closer (repo mode). For every ticket in `review` with a
   * PR: merged → `done` (closed on the merge instant, queue line removed); closed
   * unmerged → back to `open` with a dated note. Anything else is left alone. Run by
   * the tickets repo's own workflow on a schedule, so a ticket's state follows its PR
   * without a single code PR touching a ticket file.
   */
  case 'settle': {
    let n = 0;
    for (const t of tickets.filter((x) => x.state === 'review' && x.pr)) {
      if (prUrl(t).startsWith(LEGACY_REPO_URL)) continue;   // a pre-move PR: a person settles those
      const pr = restGetOne(`repos/${REPO}/pulls/${String(t.pr).replace(/^#/, '')}`);
      if (!pr) { console.log(`  ${t.id}: PR #${t.pr} unreadable — left in review`); continue; }
      if (pr.merged_at) {
        t.state = 'done'; t.closed_at = pr.merged_at;
        t.closed = new Date(pr.merged_at).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
        writeTicket(t);
        n += unblockSuccessors(t, tickets);
        queueRemove(t.id); n += 1;
        console.log(`  ${t.id} done — PR #${t.pr} merged ${pr.merged_at}`);
        warnIfThisClosedASplit(t, loadAll());
      } else if (pr.state === 'closed') {
        const prNo = t.pr;
        t.state = 'open'; t.pr = null; t.claimed_by = null; t.claimed_run = null; t.claimed_at = null; t.group = null;
        t.body = `${String(t.body ?? '').replace(/\s*$/, '')}\n\n**Reopened ${today()}:** PR #${prNo} was closed without merging.\n`;
        writeTicket(t); n += 1;
        console.log(`  ${t.id} reopened — PR #${prNo} closed unmerged`);
      }
    }
    if (n) generateBoard(loadAll());
    commitMessage = `settle: ${n} ticket(s) follow their PRs`;
    console.log(`settle: ${n} ticket(s) changed`);
    break;
  }
  /** SYNC — push hand edits made in the tickets clone (a finding added to a ticket's
   *  body, say). Every other command pushes for itself. */
  case 'sync': {
    if (!inRepoMode()) { console.log('sync: the tickets are not a repository of their own here — nothing to push'); break; }
    const m = flag('m') ?? (args.includes('-m') ? args[args.indexOf('-m') + 1] : null);
    commitMessage = m && m !== true ? String(m) : 'tickets: hand edits';
    break;
  }
  default:
    console.log('usage: ticket.mjs new|claim|done|release|block|unblock|withdraw|restamp|split|list|ask|settle|sync|inflight|landed|lap|claims|prune|reconcile|board|check|tripwire-self-test');
    process.exit(cmd ? 1 : 0);
}

// REPO MODE: a change is only real once it is on the tickets repo's main.
if (inRepoMode() && MUTATING.has(cmd) && !published) {
  const id = args.find((a) => /^T-\d{4}$/i.test(a));
  publishChange(commitMessage ?? `${id ? `${id.toUpperCase()}: ` : ''}${cmd}`,
    { afterRebase: mintedFiles.length ? () => renumberCollisions(mintedFiles) : null });
}
