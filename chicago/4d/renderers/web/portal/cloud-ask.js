/**
 * T-3884: cloud play asks first (the owner, 2026-11-29). Pressing Play from the cloud on a
 * year tile opens a short check before any machine is requested:
 *
 *   1. COST    cloud play is not free: the machine is rented by the hour and the Polecat team
 *              pays for it, which makes them a little sad unless there is a good reason. The
 *              same sheet shows this computer's own reading (the launch page's System check:
 *              the town's device profile and its short draw test) and offers Play here.
 *   2. AGAIN   only when that reading says this computer runs the town well (the check's
 *              'ready' verdict): it says so plainly and asks once more.
 *
 * The answer is 'cloud', 'here' or '' (closed). The words come in English and Spanish
 * (the town's language choice: ?lang=, chicago.lang, else the browser's language).
 *
 * The same reading also writes the note under every tile's Play here (hereNote), in place of
 * the old "smoothness varies": the player sees the recommendation before choosing.
 *
 * Pure parts (hereNote, askModel, langHere) are held by tools/test_launch_page.mjs.
 */

export const ASK_WORDS = Object.freeze({
  en: Object.freeze({
    title: 'Cloud play · check',
    cost: 'Cost · not free',
    costText: 'A cloud machine is rented by the hour, and the Polecat team pays for it. That makes them a little sad, unless there is a good reason.',
    reasons: 'Good reasons: a slow or older computer, a phone or tablet, a class or a demo.',
    device: 'This computer',
    checking: 'checking…',
    notRead: 'not measured',
    hereBtn: 'Play here',
    cloudBtn: 'Start a cloud machine',
    cloudNote: 'Billed to the Polecat team',
    againTitle: 'Cloud play · confirm',
    good: 'This computer is good',
    goodText: 'Good news: it runs the town well here, at {detail} detail. Playing here is free, and often smoother.',
    again: 'Still want the cloud?',
    yesBtn: 'Yes, use the cloud',
    yesNote: 'Billed to the Polecat team',
    hereFree: 'Free · {note}',
    hereHome: 'Free · on this computer',
    close: 'Close',
    grade: {},
    detail: { full: 'Full', balanced: 'Balanced', light: 'Light' },
    note: {
      checking: 'On your computer · checking…',
      unknown: 'On your computer · not measured',
      peak: 'Runs at its best here · {detail} detail',
      ready: 'Runs well here · {detail} detail',
      lower: 'Playable here · {detail} detail',
      struggle: 'Will struggle here · {detail} detail',
      blocked: 'This browser cannot draw the town',
    },
  }),
  es: Object.freeze({
    title: 'Juego en la nube · revisión',
    cost: 'Costo · no es gratis',
    costText: 'Una máquina en la nube se alquila por hora, y la paga el equipo de Polecat. Eso los pone un poco tristes, a menos que haya una buena razón.',
    reasons: 'Buenas razones: una computadora lenta o vieja, un teléfono o tableta, una clase o una demostración.',
    device: 'Esta computadora',
    checking: 'revisando…',
    notRead: 'sin medir',
    hereBtn: 'Jugar aquí',
    cloudBtn: 'Iniciar una máquina en la nube',
    cloudNote: 'Lo paga el equipo de Polecat',
    againTitle: 'Juego en la nube · confirmar',
    good: 'Esta computadora es buena',
    goodText: 'Buenas noticias: aquí el pueblo funciona bien, con detalle {detail}. Jugar aquí es gratis, y a menudo más fluido.',
    again: '¿Todavía quieres la nube?',
    yesBtn: 'Sí, usar la nube',
    yesNote: 'Lo paga el equipo de Polecat',
    hereFree: 'Gratis · {note}',
    hereHome: 'Gratis · en esta computadora',
    close: 'Cerrar',
    grade: { Poor: 'Pobre', Low: 'Bajo', Fair: 'Regular', Good: 'Bueno', Peak: 'Máximo' },
    detail: { full: 'Completo', balanced: 'Equilibrado', light: 'Ligero' },
    note: {
      checking: 'En tu computadora · revisando…',
      unknown: 'En tu computadora · sin medir',
      peak: 'Funciona al máximo aquí · detalle {detail}',
      ready: 'Funciona bien aquí · detalle {detail}',
      lower: 'Se puede jugar aquí · detalle {detail}',
      struggle: 'Le costará aquí · detalle {detail}',
      blocked: 'Este navegador no puede dibujar el pueblo',
    },
  }),
});

/** The town's language rule (js/strings/index.js readLang), read without loading the town's tables. */
export function langHere(g = globalThis) {
  let code = '';
  try {
    code = new URLSearchParams(g.location?.search || '').get('lang') || g.localStorage?.getItem('chicago.lang') || '';
  } catch { /* private mode */ }
  if (!ASK_WORDS[code]) code = /^es\b/i.test(g.navigator?.language || '') ? 'es' : 'en';
  return code;
}
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/**
 * The note under Play here, from the System check's verdict (launch-check.js verdictFor) and
 * its reading. `verdict` null = not read yet; `failed` = the check could not read this computer.
 */
export function hereNote(verdict, reading = {}, lang = 'en', { failed = false } = {}) {
  const w = ASK_WORDS[lang] || ASK_WORDS.en;
  if (failed) return w.note.unknown;
  if (!verdict) return w.note.checking;
  if (verdict.kind === 'blocked') return w.note.blocked;
  const detail = w.detail[verdict.detail] || w.detail.full;
  if (verdict.kind === 'ready') return fill(reading.grade === 'peak' ? w.note.peak : w.note.ready, { detail });
  const struggle = verdict.kind === 'cloud' || reading.software || reading.grade === 'poor' || (reading.score ?? 100) < 20;
  return fill(struggle ? w.note.struggle : w.note.lower, { detail });
}

/** This computer runs the town well enough that the sheet asks once more. */
export const capable = (verdict) => verdict?.kind === 'ready';

/**
 * What the sheet says at a step. `step` 'cost' | 'again'; `device` = { score, grade (label),
 * gpu, verdict, reading } or null while the check runs, or { failed: true }.
 */
export function askModel({ step = 'cost', device = null, lang = 'en' } = {}) {
  const w = ASK_WORDS[lang] || ASK_WORDS.en;
  const v = device?.verdict || null;
  const note = hereNote(v, device?.reading || {}, lang, { failed: !!device?.failed });
  const reading = !device ? w.checking : device.failed ? w.notRead
    : [Number.isFinite(device.score) ? `${device.score}/100` : '', w.grade[device.grade] || device.grade, device.gpu].filter(Boolean).join(' · ');
  if (step === 'again') {
    const detail = w.detail[v?.detail] || w.detail.full;
    return { title: w.againTitle, status: w.good, statusKind: 'good', text: fill(w.goodText, { detail }),
      sub: w.again, device: `${w.device} · ${reading}`, deviceNote: note, here: [w.hereBtn, w.hereHome], cloud: [w.yesBtn, w.yesNote], lead: 'here' };
  }
  return { title: w.title, status: w.cost, statusKind: 'warn', text: w.costText, sub: w.reasons,
    device: `${w.device} · ${reading}`, deviceNote: v || device?.failed ? note : '', here: [w.hereBtn, w.hereHome], cloud: [w.cloudBtn, w.cloudNote],
    lead: capable(v) ? 'here' : 'cloud' };
}

/**
 * Open the sheet in `dialog` (index.html #cloud-ask) and resolve with 'cloud', 'here' or ''.
 *   device()  → the reading now (null while the check runs)
 *   settled   → a promise that resolves once the check has finished (or failed)
 */
export function askCloud({ dialog, year = '', device = () => null, settled = Promise.resolve(), lang = langHere() } = {}) {
  const q = (s) => dialog.querySelector(s);
  return new Promise((resolve) => {
    let step = 'cost', done = false;
    const paint = () => {
      const m = askModel({ step, device: device(), lang });
      dialog.dataset.step = step;
      q('#cloud-ask-title').textContent = year ? `${m.title} · ${year}` : m.title;
      const st = q('#cloud-ask-status'); st.lastElementChild.textContent = m.status; st.dataset.kind = m.statusKind;
      q('#cloud-ask-text').textContent = m.text;
      q('#cloud-ask-sub').textContent = m.sub;
      const dev = q('#cloud-ask-device'); dev.hidden = !m.device;
      dev.querySelector('b').textContent = m.device; dev.querySelector('small').textContent = m.deviceNote || '';
      dev.dataset.kind = device()?.verdict?.kind || (device()?.failed ? 'unknown' : 'checking');
      const [hb, hs] = m.here, [cb, cs] = m.cloud;
      q('#cloud-ask-here b').textContent = hb; q('#cloud-ask-here small').textContent = hs;
      q('#cloud-ask-go b').textContent = cb; q('#cloud-ask-go small').textContent = cs;
      q('#cloud-ask-here').classList.toggle('is-lead', m.lead === 'here');
      q('#cloud-ask-go').classList.toggle('is-lead', m.lead === 'cloud');
      q('.sheet-close').setAttribute('aria-label', (ASK_WORDS[lang] || ASK_WORDS.en).close);
    };
    const finish = (answer) => {
      if (done) return;
      done = true;
      q('#cloud-ask-here').onclick = q('#cloud-ask-go').onclick = null;
      dialog.removeEventListener('close', onClose);
      if (dialog.open) dialog.close();
      resolve(answer);
    };
    const onClose = () => finish('');
    q('#cloud-ask-here').onclick = () => finish('here');
    q('#cloud-ask-go').onclick = async () => {
      if (step === 'again') { finish('cloud'); return; }
      // The second question depends on the reading, so a press during the check waits for it.
      const btn = q('#cloud-ask-go');
      if (!device()) { btn.disabled = true; await settled; btn.disabled = false; if (done) return; }
      if (capable(device()?.verdict)) { step = 'again'; paint(); q('#cloud-ask-here').focus(); return; }
      finish('cloud');
    };
    dialog.addEventListener('close', onClose);
    paint();
    // The reading may land while the sheet is open.
    void settled.then(() => { if (!done) paint(); });
    dialog.showModal();
    q(capable(device()?.verdict) ? '#cloud-ask-here' : '#cloud-ask-go').focus();
  });
}
