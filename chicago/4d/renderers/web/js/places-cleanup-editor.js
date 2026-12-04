/** Review prepared source and modeled furnishings without altering the visitor's walkthrough. */
import { normal } from './destinations.js';
import { LANG } from './strings/index.js';

const choices = ['keep', 'refine', 'remove'];
const copy = LANG === 'es' ? {
  cleanup: 'Editar lugar', find: 'Buscar objetos', noMatch: 'No hay objetos que coincidan con tu búsqueda.',
  keep: 'Conservar escaneo', refine: 'Mejorar y conservar', remove: 'Retirar',
  preview: 'Ver repetición', export: 'Exportar plan', film: 'Repetición de la revisión',
  original: 'Escaneo original', timeline: 'Línea de tiempo', complete: 'Repetición completa',
  start: 'Iniciar', pause: 'Pausar', resume: 'Continuar', restart: 'Volver a iniciar', close: 'Cerrar',
  loading: 'Cargando el escaneo original…', failed: 'El escaneo original no pudo abrirse.',
  retry: 'Reintentar', playFailed: 'La repetición no pudo iniciarse.',
} : {
  cleanup: 'Edit place', find: 'Find objects', noMatch: 'No objects match your search.',
  keep: 'Keep scanned', refine: 'Refine and keep', remove: 'Remove',
  preview: 'Replay cleanup', export: 'Export plan', film: 'Cleanup replay',
  original: 'Original scan', timeline: 'Timeline', complete: 'Replay complete',
  start: 'Start', pause: 'Pause', resume: 'Resume', restart: 'Start again', close: 'Close',
  loading: 'Loading the original scan…', failed: 'The original scan could not open.',
  retry: 'Try again', playFailed: 'The replay could not start.',
};

function timeText(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function createCleanupEditor({ record, replay, prepare = () => {} }) {
  if (!record.cleanupReview?.objects?.length) return null;
  const catalog = new Map(record.objects.map((entry) => [entry.id, entry]));
  const eligible = record.cleanupReview.objects.map((id) => catalog.get(id));
  const decisions = new Map(eligible.map(({ id }) => [id, 'refine']));
  const plan = () => ({ version: 1, sourceSha256: record.source.sha256, decisions: Object.fromEntries(decisions) });

  const film = document.createElement('dialog');
  film.id = 'place-cleanup-replay';
  film.className = 'recall-card';
  film.setAttribute('aria-labelledby', 'place-cleanup-replay-title');
  film.innerHTML = `<h2 class="recall-title" id="place-cleanup-replay-title"></h2>
    <p class="place-object-status" role="status"></p>
    <label class="place-cleanup-timeline"><span></span><span aria-hidden="true"></span>
      <input type="range" min="0" step="any" disabled>
    </label>
    <form method="dialog" class="recall-actions">
      <button type="button" class="recall-go" data-action="playback" autofocus></button>
      <button class="recall-cancel" data-action="close"></button>
    </form>`;
  document.body.append(film);

  const status = film.querySelector('[role="status"]');
  const timeline = film.querySelector('input');
  const clock = film.querySelector('[aria-hidden="true"]');
  const playback = film.querySelector('[data-action="playback"]');
  film.querySelector('h2').textContent = copy.film;
  film.querySelector('label span:first-child').textContent = copy.timeline;
  timeline.setAttribute('aria-label', copy.timeline);
  film.querySelector('[data-action="close"]').textContent = copy.close;

  let reviewOpen = false;
  let ready = false;
  let started = false;
  let pending = false;
  let failed = false;
  let operation = 0;
  let updatePanel = () => {};

  function paint(frame = replay.state) {
    if (!film.open) return;
    const { status: mode, time = 0, duration = 0, focus, phase, decision } = frame ?? {};
    const label = !started ? copy.start : mode === 'playing' ? copy.pause : mode === 'complete' ? copy.restart : copy.resume;
    if (playback.textContent !== label) playback.textContent = label;
    playback.setAttribute('aria-disabled', String(pending));
    timeline.disabled = !started || !duration;
    timeline.max = String(duration);
    timeline.value = String(time);
    const times = `${timeText(time)} / ${timeText(duration)}`;
    if (times !== clock.textContent) {
      clock.textContent = times;
      timeline.setAttribute('aria-valuetext', times);
    }
    let caption = copy.original;
    if (pending) caption = copy.loading;
    else if (failed) caption = copy.playFailed;
    else if (started && mode === 'complete') caption = copy.complete;
    else if (started && focus) caption = `${focus.name} · ${phase === 'after' ? copy[decision] : copy.original}`;
    if (caption !== status.textContent) status.textContent = caption;
  }

  async function load(action) {
    const request = ++operation;
    pending = true;
    failed = false;
    updatePanel();
    paint();
    try {
      if (await replay[action](plan()) === false) throw new Error('Cleanup ' + action + ' unavailable');
      if (request === operation) {
        ready = true;
        started = action === 'start';
      }
    } catch {
      if (request === operation) failed = true;
    } finally {
      if (request === operation) {
        pending = false;
        updatePanel();
        paint();
      }
    }
  }

  function showOriginal() {
    ready = false;
    started = false;
    void load('preview');
  }

  function leaveReview() {
    if (!reviewOpen) return;
    reviewOpen = false;
    operation++;
    pending = false;
    if (film.open) film.close();
    replay.exit();
  }

  replay.subscribe(paint);
  playback.addEventListener('click', () => {
    if (pending) return;
    if (!started) void load('start');
    else if (replay.state.status === 'playing') replay.pause();
    else if (replay.state.status === 'complete') replay.restart();
    else replay.resume();
  });
  timeline.addEventListener('input', () => replay.seek(Number(timeline.value)));
  film.addEventListener('close', () => {
    if (!reviewOpen) return;
    showOriginal();
  });

  const app = {
    id: 'place-cleanup', label: copy.cleanup, code: copy.cleanup, order: 20,
    icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h5L21 8l-5-5L4 15zM13 6l5 5M4 15l5 5"/></svg>',
    shown() {
      if (reviewOpen) return;
      prepare();
      reviewOpen = true;
      showOriginal();
    },
    hidden: leaveReview,
    mount(panel) {
      panel.innerHTML = `<label class="place-object-find"><span></span><input type="search" autocomplete="off"></label>
        <div class="recall-actions place-object-bulk">
          <button type="button" class="recall-cancel" data-action="replay"></button>
          <button type="button" class="recall-cancel" data-action="export"></button>
        </div>
        <p class="place-object-status" role="status"></p>
        <ul class="place-object-results" role="list"></ul>`;
      panel.querySelector('label span').textContent = copy.find;
      const search = panel.querySelector('input');
      const play = panel.querySelector('[data-action="replay"]');
      const save = panel.querySelector('[data-action="export"]');
      const feedback = panel.querySelector('[role="status"]');
      const list = panel.querySelector('ul');
      save.textContent = copy.export;

      const rows = [...eligible].sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
        const row = document.createElement('li');
        const field = document.createElement('label');
        field.className = 'nav-choice place-cleanup-choice';
        const name = document.createElement('strong');
        name.textContent = entry.name;
        const select = document.createElement('select');
        for (const value of choices) select.add(new Option(copy[value], value));
        select.value = decisions.get(entry.id);
        select.addEventListener('change', () => decisions.set(entry.id, select.value));
        field.append(name, select);
        row.append(field);
        list.append(row);
        const tags = Array.isArray(entry.tags) ? entry.tags : [];
        const terms = [entry.name, entry.id, entry.category, entry.archetype, ...tags];
        const index = normal(terms.filter((term) => typeof term === 'string').join(' '));
        return { row, index };
      });

      updatePanel = () => {
        const terms = normal(search.value).trim().split(/\s+/);
        let found = false;
        for (const { row, index } of rows) {
          row.hidden = !terms.every((term) => index.includes(term));
          found ||= !row.hidden;
        }
        const retry = failed && !ready;
        play.textContent = retry ? copy.retry : copy.preview;
        play.setAttribute('aria-disabled', String(pending || (!ready && !retry)));
        const message = pending ? copy.loading : retry ? copy.failed : found ? copy.original : copy.noMatch;
        if (feedback.textContent !== message) feedback.textContent = message;
      };
      search.addEventListener('input', updatePanel);
      play.addEventListener('click', () => {
        if (pending) return;
        if (!ready) { showOriginal(); return; }
        prepare();
        film.showModal();
        paint();
      });
      save.addEventListener('click', () => {
        const data = new Blob([JSON.stringify(plan(), null, 2) + '\n'], { type: 'application/json' });
        const url = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${record.slug}-cleanup-plan.json`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      updatePanel();
    },
  };

  return { app, get active() { return film.open; } };
}
