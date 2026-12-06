import { importApprovals } from './places-invitations.js';
/**
 * T-3797: the launch page's side of launch access (the data and rules are
 * ../js/launch-rights.js and docs/SIGN-IN.md). Loaded by launch.js after a sign-in:
 *
 *   myRights({ account, config })   → { rights, admin, waiting, cloudReady }
 *   joinWaitlist({ account, config, year, check })  a player without cloud play asks for it
 *   startCloud({ year, account, config, progress })  → { ok, link } once a cloud machine is
 *                                     ready (T-3794's starter), or { ok: false, title, message }
 *                                     for the check's verdict line.
 *   mountAdmin({ account, config, body })  the Admin sheet: cloud play's state, the waitlist
 *                                     (let in, or remove), and people by email with their rights
 *   refreshAdmin()                  reread the list when the sheet opens
 *   mountTeach({ account, config, host })  the Account sheet's Ask to teach (T-3934): a
 *                                     signed-in educator asks; the owner approves on the Admin sheet
 *
 * T-3850: with the mail function live (config.mail.function), a grant can email the person an
 * invitation ("Email them an invitation", on by default) and Let in always does; the sheet reads
 * back whether it went.
 *
 * The rules are the gate; this page only shows what they allow.
 */
import { RIGHT_WORD, emailOk, emailId, myRights as readRights, cloudState, listPeople, grant, revoke, joinWaitlist as join, listWaitlist, letIn, leaveWaitlist, inviteStatus,
  listTeachAsks, approveTeacher, dropTeachAsk, myTeaching, askToTeach, TEACH_LIMITS } from '../js/launch-rights.js';
import { askPreview as ask, listBuilds, latestBuilds, downloadLink, deviceWords, platformOf } from '../js/preview-data.js';

const projectOf = (config) => config?.firebase?.projectId || '';
let last = { cloudReady: false, note: '' };

export async function myRights({ account, config }) {
  const projectId = projectOf(config);
  if (!projectId) return { rights: [], admin: false, cloudReady: false };
  const [r, cloud] = await Promise.all([readRights({ projectId, account }), cloudState({ projectId, account })]);
  last = { cloudReady: !!cloud.ready, note: cloud.note || '' };
  return { rights: r.ok ? r.rights : [], admin: !!r.admin, waiting: !!r.waiting, previewWaiting: !!r.previewWaiting, cloudReady: last.cloudReady };
}

// ---- T-3956: the Mac and PC preview ----------------------------------------------------
const nav = () => globalThis.navigator || {};
const siteOf = () => (/^dev\./.test(globalThis.location?.hostname || '') ? 'dev' : 'live');
/** A signed-in player asks for the preview (for this computer's kind, or both). */
export async function askPreview({ account, config }) {
  return ask({ projectId: projectOf(config), account, platform: platformOf(nav()) || 'both', device: deviceWords(nav()), site: siteOf() });
}
/** Someone with the preview: the newest build for each platform → { ok, latest: { mac, pc } }. */
export async function previewBuilds({ account, config }) {
  const r = await listBuilds({ projectId: projectOf(config), account });
  return r.ok ? { ok: true, latest: latestBuilds(r.builds) } : r;
}
/** An hour-long link to the newest build for a platform, from the download function. */
export async function previewLink({ account, config, platform }) {
  return downloadLink({ fn: config?.preview?.function || '', account, platform });
}

export async function joinWaitlist({ account, config, year = '', check = '' }) {
  return join({ projectId: projectOf(config), account, year, check });
}

/**
 * T-3794: ask the starter (config.streamStarter, tools/stream/starter) for a cloud machine at
 * this year, then wait for it to be ready. `progress(seconds, status, answer)` is told how it
 * goes. On a page, the wait is shown as the machine's start-up (cloud-boot.js: a meter and every
 * step the starter and the machine report, over a tunnel); `screen: false` leaves it out.
 * → { ok: true, link } or { ok: false, title, message }
 */
export async function startCloud({ year, account, config, progress = () => {}, fetchFn = globalThis.fetch?.bind(globalThis), wait = (ms) => new Promise((r) => setTimeout(r, ms)), screen } = {}) {
  const base = String(config?.streamStarter || '').replace(/\/$/, '');
  if (!base) {
    return { ok: false, title: 'Cloud play is opening soon',
      message: last.note || 'Your account has cloud play. The cloud machines are being set up; this button starts one for you once they are ready.' };
  }
  const boot = await bootScreen(year, screen);
  const bad = async (out) => { await boot?.fail(out.title); return { ok: false, ...out }; };
  boot?.at({ phase: 'auth' });
  let token;
  try { token = await account.idToken(); } catch { return bad({ title: 'Sign in again', message: 'Your sign-in has run out. Sign in, then press the cloud button again.' }); }
  boot?.at({ phase: 'signed' });
  const call = async (path, init = {}) => {
    try {
      const r = await fetchFn(`${base}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      return { status: r.status, ...(await r.json().catch(() => ({}))) };
    } catch { return { ok: false, why: 'offline' }; }
  };
  const t0 = Date.now();
  const started = await call('/start', { method: 'POST', body: JSON.stringify({ year }) });
  if (!started.ok) return bad(CLOUD_WORDS(started));
  let s = started;
  boot?.at(s);
  for (let i = 0; i < 100 && !s.ready; i++) {
    progress(Math.round((Date.now() - t0) / 1000), s.status || 'STARTING', s);
    await wait(3000);
    const next = await call(`/status?name=${encodeURIComponent(started.name)}`);
    if (next.ok) { s = next; boot?.at(s); } else if (next.why === 'gone') return bad({ title: 'The cloud machine stopped', message: 'The cloud took the machine back before it was ready. Press the cloud button to try again.' });
  }
  if (!s.ready || !STREAM_LINK.test(s.link)) return bad({ title: 'The cloud machine is slow to start', message: 'It did not answer in five minutes. Press the cloud button again to reach it, or play here.' });
  const gpu = s.gpu || started.gpu || 'l4';
  const machine = MACHINE_WORDS[gpu] || MACHINE_WORDS.l4;
  boot?.ready(machine);
  return { ok: true, link: s.link, seconds: Math.round((Date.now() - t0) / 1000), gpu, machine };
}
/** The start-up screen, on a page only; without it the launch page's own line still tells. */
async function bootScreen(year, want) {
  if (want === false || typeof document === 'undefined') return null;
  try { return await (await import('./cloud-boot.js')).openCloudBoot({ year }); } catch { return null; }
}
/** The only links a player is sent to: a cloud machine's clean name under
 * play.chicago.polecat.live (the owner, 2026-11-28), or its sslip.io fallback. */
export const STREAM_LINK = /^https:\/\/(?:[0-9-]+\.sslip\.io|[0-9]{4}-[a-z0-9]{4}\.play\.chicago\.polecat\.live)\/\?k=[0-9a-f]+$/;
/** What the player was given, said plainly before the stream opens (the owner, 2026-11-27:
 * "let the user know what kind of machine they get and if it's any good"). Every machine has a
 * graphics card; the starter never hands out one without, and hands out the older T4 only when
 * its GPUS setting allows (tools/stream/README.md). */
export const MACHINE_WORDS = Object.freeze({
  l4: 'NVIDIA L4 GRAPHICS · FULL DETAIL',
  t4: 'NVIDIA T4 GRAPHICS · AN OLDER CARD · LESS SMOOTH THAN USUAL',
});
const CLOUD_WORDS = (r) => ({
  'no cloud play': { title: 'No cloud play on this account', message: 'Join the cloud waitlist, and an admin can let you in.' },
  blocked: { title: 'This account cannot use cloud play', message: 'If you think this is a mistake, use the contact page.' },
  closed: { title: 'Cloud play is not open yet', message: 'The machines are being tested. Your account is ready for when it opens.' },
  busy: { title: 'Every cloud machine is in use', message: r.message || 'Try again in a few minutes.' },
  budget: { title: 'Cloud play has stopped for this month', message: r.message || 'The spending limit was reached.' },
  hours: { title: 'Cloud play has stopped for this month', message: r.message || "This month's cloud hours are used." },
  quota: { title: 'Cloud play is opening soon', message: r.message || 'Google has not given us the graphics capacity yet.' },
  'no capacity': { title: 'No cloud machine free just now', message: r.message || 'Google has no free graphics machine in our region. Try again in a few minutes.' },
  'sign in': { title: 'Sign in again', message: 'Your sign-in has run out. Sign in, then press the cloud button again.' },
  offline: { title: 'Could not reach the cloud starter', message: 'You look to be offline, or the starter is down. Play here, or try again.' },
}[r.why] || { title: 'Cloud play did not start', message: `Something went wrong (${r.why || r.status || 'unknown'}). Try again in a moment.` });

// ---- Admin sheet -----------------------------------------------------------------------
const n = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const when = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); };
const rightsWords = (rights) => (rights.length ? rights.map((r) => RIGHT_WORD[r] || r).join(' · ') : 'no rights');
const why = (r) => (r.why === 'refused' ? 'Refused. Only the owner can give or take away admin.' : r.why === 'offline' ? 'You look to be offline. Try again.'
  : r.why === 'not an email' ? 'That is not an email address.' : `That did not save (${r.why}).`);

/** T-3850: the invitation's own line, once the mail function has answered (or not yet). */
export function inviteWords(r) {
  if (!r?.ok) return 'The invitation could not be checked; it may still arrive.';
  if (r.status === 'sent') return 'Invitation sent.';
  if (r.status === 'failed') return `The invitation did not go${r.error ? `: ${r.error}` : ''}.`;
  return 'The invitation is on its way.';
}
const siteHere = () => (/^dev\./.test(globalThis.location?.hostname || '') ? 'dev' : 'live');

let admin = null;
export function mountAdmin({ account, config, body }) {
  const projectId = projectOf(config);
  if (!projectId || !body) return;
  const mailOn = !!config?.mail?.function;
  // Say the grant at once, then the invitation's fate when the mail function has marked it.
  const followInvite = async (out, line, said) => {
    if (!out.invite) return;
    line.textContent = `${said} Emailing them…`;
    const st = await inviteStatus({ projectId, account, id: out.invite });
    if (line.textContent === `${said} Emailing them…`) line.textContent = `${said} ${inviteWords(st)}`;
  };
  body.querySelector('.admin')?.remove();
  const root = n('div', 'admin');

  const cloud = n('section', 'admin-section');
  cloud.append(n('h3', null, 'Cloud play'));
  const cloudLine = n('p', 'admin-line');
  cloud.append(cloudLine, n('p', 'admin-msg', 'Only people with cloud play can start a machine. Everyone else sees the cloud button as the waitlist.'));

  const waits = n('section', 'admin-section');
  waits.append(n('h3', null, 'Waitlist'));
  const waitList = n('ul', 'admin-people'); waitList.id = 'admin-waitlist';
  const waitMsg = n('p', 'admin-msg'); waitMsg.setAttribute('role', 'status');
  waits.append(n('p', 'admin-msg', 'People who asked for cloud play, oldest first, with the year they chose and what the system check said about their computer.'), waitList, waitMsg);

  // T-3934 (the owner, 2026-12-01: "Teachers you approve"): who asked to teach.
  const asks = n('section', 'admin-section');
  asks.append(n('h3', null, 'Teachers asking'));
  const askList = n('ul', 'admin-people'); askList.id = 'admin-teach-asks';
  const askMsg = n('p', 'admin-msg'); askMsg.setAttribute('role', 'status');
  asks.append(n('p', 'admin-msg', 'People who asked to make classes, oldest first, with their school and note. Approve gives them the teacher right; only teachers, admins and you can make a class.'), askList, askMsg);

  const people = n('section', 'admin-section');
  people.append(n('h3', null, 'People'));
  const form = n('form', 'admin-form');
  form.noValidate = true;
  const row1 = n('div', 'admin-row');
  const email = n('input'); email.type = 'email'; email.id = 'admin-email'; email.placeholder = 'name@example.com'; email.autocomplete = 'off'; email.setAttribute('aria-label', 'Email address');
  row1.append(email);
  const row2 = n('div', 'admin-row');
  const boxes = {};
  for (const r of ['cloud', 'teacher', 'admin']) {
    const l = n('label'); const b = n('input'); b.type = 'checkbox'; b.id = `admin-right-${r}`; b.checked = r === 'cloud';
    boxes[r] = b; l.append(b, document.createTextNode(r === 'cloud' ? 'Cloud play' : r === 'teacher' ? 'Teacher' : 'Admin'));
    row2.append(l);
  }
  const mailBox = n('input'); mailBox.type = 'checkbox'; mailBox.id = 'admin-invite'; mailBox.checked = true;
  if (mailOn) { const l = n('label', 'admin-invite'); l.append(mailBox, document.createTextNode('Email them an invitation')); row2.append(l); }
  const note = n('input'); note.type = 'text'; note.id = 'admin-note'; note.maxLength = 200; note.placeholder = 'Note (optional), e.g. tester or teacher'; note.setAttribute('aria-label', 'Note');
  const save = n('button', 'primary', 'Save'); save.type = 'submit'; save.id = 'admin-save';
  const row3 = n('div', 'admin-row'); row3.append(note, save);
  const msg = n('p', 'admin-msg'); msg.setAttribute('role', 'status');
  form.append(row1, row2, row3, msg);
  const list = n('ul', 'admin-people'); list.id = 'admin-people';
  people.append(n('p', 'admin-msg', 'Add someone by the address they sign in with. Their rights are waiting for them the first time they sign in.'), form, list);
  const imports = importApprovals(account, projectId);
  root.append(cloud, waits, imports.section, asks, people);
  body.append(root);

  // Console phase 2: rights this sheet does not show (support, viewer) are kept when a person is edited here.
  let kept = { email: '', rights: [] };
  const fill = (p) => { kept = { email: p.email, rights: p.rights.filter((r) => !(r in boxes)) }; email.value = p.email; for (const [r, b] of Object.entries(boxes)) b.checked = p.rights.includes(r); note.value = p.note; mailBox.checked = false; email.focus(); };
  async function paint() {
    void imports.refresh();
    cloudLine.classList.toggle('warn', !last.cloudReady);
    cloudLine.textContent = last.cloudReady ? '> OPEN · players with cloud play can start a machine'
      : '> WAITING · on Google\'s graphics capacity and the cloud starter; the button says "opening soon"';
    waitList.replaceChildren(n('li', 'none', 'Reading…'));
    void listWaitlist({ projectId, account }).then((w) => {
      waitList.replaceChildren();
      if (!w.ok) { waitList.append(n('li', 'none', why(w))); return; }
      if (!w.waiting.length) { waitList.append(n('li', 'none', 'Nobody is waiting.')); return; }
      for (const p of w.waiting) {
        const li = n('li'); li.dataset.email = p.email;
        const meta = n('span', 'meta', [p.name, p.year && `chose ${p.year}`, p.check, p.at && `asked ${when(p.at)}`].filter(Boolean).join(' · '));
        const acts = n('span', 'acts');
        const yes = n('button', 'quiet', 'Let in'); yes.type = 'button';
        yes.addEventListener('click', async () => {
          yes.disabled = true;
          const out = await letIn({ projectId, account, email: p.email, invite: mailOn ? { site: siteHere() } : null });
          waitMsg.textContent = out.ok ? `${p.email} has cloud play now.` : why(out);
          if (out.ok) { void followInvite(out, waitMsg, waitMsg.textContent); await paint(); } else yes.disabled = false;
        });
        const no = n('button', 'quiet danger', 'Remove'); no.type = 'button';
        no.addEventListener('click', async () => {
          if (no.dataset.armed !== '1') { no.dataset.armed = '1'; no.textContent = 'Confirm'; setTimeout(() => { no.dataset.armed = ''; no.textContent = 'Remove'; }, 4000); return; }
          const out = await leaveWaitlist({ projectId, account, email: p.email });
          waitMsg.textContent = out.ok ? `${p.email} is off the waitlist.` : why(out);
          if (out.ok) await paint();
        });
        acts.append(yes, no);
        li.append(n('span', 'who', p.email), meta, acts);
        waitList.append(li);
      }
    });
    askList.replaceChildren(n('li', 'none', 'Reading…'));
    void listTeachAsks({ projectId, account }).then((a) => {
      askList.replaceChildren();
      if (!a.ok) { askList.append(n('li', 'none', why(a))); return; }
      if (!a.asks.length) { askList.append(n('li', 'none', 'Nobody is asking.')); return; }
      for (const p of a.asks) {
        const li = n('li'); li.dataset.email = p.email;
        const meta = n('span', 'meta', [p.name, p.school, p.at && `asked ${when(p.at)}`].filter(Boolean).join(' · '));
        const acts = n('span', 'acts');
        const yes = n('button', 'quiet', 'Approve'); yes.type = 'button';
        yes.addEventListener('click', async () => {
          yes.disabled = true;
          // (No invitation email: the mail function's words are cloud play's and admin's.)
          const out = await approveTeacher({ projectId, account, email: p.email, note: (p.school ?? '').slice(0, 200) });
          askMsg.textContent = out.ok ? `${p.email} can make classes now. They see it the next time they open Your classes.` : why(out);
          if (out.ok) await paint(); else yes.disabled = false;
        });
        const no = n('button', 'quiet danger', 'Turn down'); no.type = 'button';
        no.addEventListener('click', async () => {
          if (no.dataset.armed !== '1') { no.dataset.armed = '1'; no.textContent = 'Confirm'; setTimeout(() => { no.dataset.armed = ''; no.textContent = 'Turn down'; }, 4000); return; }
          const out = await dropTeachAsk({ projectId, account, email: p.email });
          askMsg.textContent = out.ok ? `${p.email}'s request was turned down.` : why(out);
          if (out.ok) await paint();
        });
        acts.append(yes, no);
        li.append(n('span', 'who', p.email), meta);
        if (p.note) li.append(n('span', 'meta', p.note));
        li.append(acts);
        askList.append(li);
      }
    });
    list.replaceChildren(n('li', 'none', 'Reading…'));
    const r = await listPeople({ projectId, account });
    list.replaceChildren();
    if (!r.ok) { list.append(n('li', 'none', why(r))); return; }
    if (!r.people.length) { list.append(n('li', 'none', 'Nobody yet. You are an admin by your own sign-in.')); return; }
    for (const p of r.people) {
      const li = n('li'); li.dataset.email = p.email;
      const meta = n('span', 'meta');
      meta.append(n('span', 'rights', rightsWords(p.rights).toUpperCase()), document.createTextNode([p.note, p.at && `added ${when(p.at)}`, p.by && p.by !== emailId(account.email) && `by ${p.by}`].filter(Boolean).map((s) => ` · ${s}`).join('')));
      const acts = n('span', 'acts');
      const edit = n('button', 'quiet', 'Edit'); edit.type = 'button'; edit.addEventListener('click', () => fill(p));
      const drop = n('button', 'quiet danger', 'Remove'); drop.type = 'button';
      drop.addEventListener('click', async () => {
        if (drop.dataset.armed !== '1') { drop.dataset.armed = '1'; drop.textContent = 'Confirm'; setTimeout(() => { drop.dataset.armed = ''; drop.textContent = 'Remove'; }, 4000); return; }
        const out = await revoke({ projectId, account, email: p.email });
        msg.textContent = out.ok ? `${p.email} has no rights now.` : why(out);
        if (out.ok) await paint();
      });
      acts.append(edit, drop);
      li.append(n('span', 'who', p.email), meta, acts);
      list.append(li);
    }
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!emailOk(email.value)) { msg.textContent = 'That is not an email address.'; email.focus(); return; }
    const rights = [...Object.entries(boxes).filter(([, b]) => b.checked).map(([r]) => r), ...(emailId(email.value) === kept.email ? kept.rights : [])];
    save.disabled = true; msg.textContent = 'Saving…';
    // The invitation's words are cloud play's and admin's (the mail function), so a grant of teacher alone sends none.
    const invite = mailOn && mailBox.checked && (rights.includes('cloud') || rights.includes('admin')) ? { site: siteHere() } : null;
    const out = await grant({ projectId, account, email: email.value, rights, note: note.value, invite });
    save.disabled = false;
    msg.textContent = out.ok ? (rights.length ? `${emailId(email.value)}: ${rightsWords(rights)}.` : `${emailId(email.value)} has no rights now.`) : why(out);
    if (out.ok) { void followInvite(out, msg, msg.textContent); email.value = ''; note.value = ''; boxes.admin.checked = false; boxes.teacher.checked = false; boxes.cloud.checked = true; mailBox.checked = true; await paint(); }
  });
  admin = { paint };
  void paint();
}
export async function refreshAdmin() { await admin?.paint(); }

/**
 * T-3934 (the owner, 2026-12-01: "can educators request access as an educator on the marketing
 * home page?"): the Account sheet's Ask to teach. A teacher is told where classes are made; anyone
 * else asks with their school and a note, and sees the request waiting until the owner approves it
 * on the Admin sheet (the same `teaching/<email>` the app's Guide › Your classes writes).
 */
export async function mountTeach({ account, config, host, focus = false }) {
  const projectId = projectOf(config);
  if (!host) return;
  host.replaceChildren();
  host.hidden = !account || !projectId;
  if (host.hidden) return;
  const net = { projectId, account };
  const head = n('h3', null, 'Teach with 4D Chicago');
  const msg = n('p', 'admin-msg'); msg.setAttribute('role', 'status');
  const t = await myTeaching(net);
  if (!t.ok) { host.append(head, n('p', 'admin-msg', 'Your teacher access could not be read. Try again in a moment.')); return; }
  const day = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); };
  if (t.teacher) {
    host.append(head, n('p', 'admin-line', '> TEACHER · you can make classes'), n('p', 'admin-msg', 'In any year, open Guide › For teachers › Your classes to make a class and give your students its code.'));
    return;
  }
  if (t.asked) {
    const when = day(t.asked.at);
    const back = n('button', 'quiet', 'Take the request back'); back.type = 'button'; back.id = 'account-teach-withdraw';
    back.addEventListener('click', async () => {
      back.disabled = true;
      const r = await dropTeachAsk(net);
      back.disabled = false;
      if (!r.ok) { msg.textContent = 'That did not go through. Try again.'; return; }
      await mountTeach({ account, config, host, focus: true });
      host.querySelector('[role=status]').textContent = 'Your request was taken back.';
    });
    host.append(head, n('p', 'admin-line', '> ASKED · waiting for approval'),
      n('p', 'admin-msg', `You asked to teach at ${t.asked.school}${when ? ` on ${when}` : ''}. Once you are approved, you can make classes in Guide › Your classes.`), back, msg);
    if (focus) back.focus();
    return;
  }
  const form = n('form', 'admin-form'); form.noValidate = true; form.id = 'account-teach-form';
  const school = n('input'); school.type = 'text'; school.id = 'account-teach-school'; school.maxLength = TEACH_LIMITS.school; school.autocomplete = 'organization';
  school.placeholder = 'Your school'; school.setAttribute('aria-label', 'Your school');
  const note = n('input'); note.type = 'text'; note.id = 'account-teach-note'; note.maxLength = TEACH_LIMITS.note;
  note.placeholder = 'A note for us (optional), e.g. grade and subject'; note.setAttribute('aria-label', 'A note for us');
  const ask = n('button', 'primary', 'Ask to teach'); ask.type = 'submit'; ask.id = 'account-teach-ask';
  const r1 = n('div', 'admin-row'); r1.append(school);
  const r2 = n('div', 'admin-row'); r2.append(note, ask);
  form.append(r1, r2);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!school.value.trim()) { msg.textContent = 'Name your school first.'; school.focus(); return; }
    ask.disabled = true;
    const r = await askToTeach({ ...net, school: school.value, note: note.value });
    ask.disabled = false;
    if (!r.ok) { msg.textContent = r.why === 'sign in' ? 'Sign in with Google or Microsoft to ask.' : 'That did not go through. Try again.'; return; }
    await mountTeach({ account, config, host, focus: true });
    host.querySelector('[role=status]').textContent = 'Asked.';
  });
  host.append(head, n('p', 'admin-msg', 'Classes are for teachers we approve. Tell us your school, and once you are approved you can make classes, assign routes and see what your students hand in.'), form, msg);
  if (focus) school.focus();
}
