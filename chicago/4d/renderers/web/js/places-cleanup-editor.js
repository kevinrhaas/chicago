/** Author source-bound Places drafts and preview their cleanup replay. */
import { normal } from './destinations.js';
import { LANG } from './strings/index.js';

const choices = ['keep', 'refine', 'remove'];
const moveLimit = 10;
const neutralTint = '#ffffff';
const copy = LANG === 'es' ? {
  cleanup: 'Editar lugar', find: 'Buscar objetos', findSurfaces: 'Buscar superficies',
  noMatch: 'No hay resultados para tu búsqueda.', objects: 'Objetos', surfaces: 'Superficies',
  room: 'Sala', allRooms: 'Todas las salas', back: 'Volver a la lista', treatment: 'Tratamiento',
  keep: 'Conservar escaneo', refine: 'Mejorar y conservar', remove: 'Retirar',
  position: 'Desplazamiento', east: 'Este (m)', north: 'Norte (m)', resetPosition: 'Restablecer posición',
  hide: 'Ocultar temporalmente', show: 'Mostrar objeto', hidden: 'Oculto temporalmente',
  tint: 'Tinte', texture: 'Textura fotográfica', originalTexture: 'Textura original',
  resetFinish: 'Restablecer acabado', finish: 'Acabado aplicado', editedFinish: 'Acabado editado',
  preview: 'Ver repetición', export: 'Exportar plan', film: 'Repetición de la revisión',
  original: 'Escaneo original', compare: 'Comparar con el escaneo',
  timeline: 'Línea de tiempo', complete: 'Repetición completa',
  start: 'Iniciar', pause: 'Pausar', resume: 'Continuar', restart: 'Volver a iniciar', close: 'Cerrar',
  loading: 'Cargando el escaneo original…', failed: 'El escaneo original no pudo abrirse.',
  retry: 'Reintentar', playFailed: 'La repetición no pudo iniciarse.',
} : {
  cleanup: 'Edit place', find: 'Find objects', findSurfaces: 'Find surfaces',
  noMatch: 'Nothing matches your search.', objects: 'Objects', surfaces: 'Surfaces',
  room: 'Room', allRooms: 'All rooms', back: 'Back to list', treatment: 'Treatment',
  keep: 'Keep scanned', refine: 'Refine and keep', remove: 'Remove',
  position: 'Position offset', east: 'East (m)', north: 'North (m)', resetPosition: 'Reset position',
  hide: 'Hide temporarily', show: 'Show object', hidden: 'Temporarily hidden',
  tint: 'Tint', texture: 'Photo texture', originalTexture: 'Original texture',
  resetFinish: 'Reset finish', finish: 'Finish applied', editedFinish: 'Edited finish',
  preview: 'Replay cleanup', export: 'Export plan', film: 'Cleanup replay',
  original: 'Original scan', compare: 'Compare with scan',
  timeline: 'Timeline', complete: 'Replay complete',
  start: 'Start', pause: 'Pause', resume: 'Resume', restart: 'Start again', close: 'Close',
  loading: 'Loading the original scan…', failed: 'The original scan could not open.',
  retry: 'Try again', playFailed: 'The replay could not start.',
};

function timeText(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function draftFor(record, objects, surfaces) {
  const decisions = new Map(objects.map(({ id }) => [id, 'refine']));
  const moves = new Map();
  const finishes = new Map();
  const sourceSha256 = record.source.sha256;
  const key = `chicago4d.place-draft.v1.${record.slug}.${sourceSha256}.${record.cleanup?.sha256 ?? ''}`;
  const compatible = (id, donor) => donor !== id && surfaces.has(donor)
    && surfaces.get(id).plane === surfaces.get(donor).plane;

  function plan(includeRemoved = false) {
    const planMoves = [...moves].filter(([id]) => includeRemoved || decisions.get(id) !== 'remove');
    return {
      version: 1, sourceSha256, decisions: Object.fromEntries(decisions),
      ...(planMoves.length ? { moves: Object.fromEntries(planMoves) } : {}),
      ...(finishes.size ? { surfaceEdits: Object.fromEntries(finishes) } : {}),
    };
  }

  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(key));
    if (saved?.version === 1 && saved.sourceSha256 === sourceSha256) {
      for (const [id, choice] of Object.entries(saved.decisions ?? {})) {
        if (decisions.has(id) && choices.includes(choice)) decisions.set(id, choice);
      }
      for (const [id, offset] of Object.entries(saved.moves ?? {})) {
        if (decisions.has(id) && Array.isArray(offset) && offset.length === 2
            && offset.every((value) => Number.isFinite(value) && Math.abs(value) <= moveLimit)) moves.set(id, offset);
      }
      for (const [id, edit] of Object.entries(saved.surfaceEdits ?? {})) {
        if (!surfaces.has(id)) continue;
        const value = {};
        if (typeof edit?.tint === 'string' && /^#[0-9a-f]{6}$/.test(edit.tint)) value.tint = edit.tint;
        if (compatible(id, edit?.textureFrom)) value.textureFrom = edit.textureFrom;
        if (Object.keys(value).length) finishes.set(id, value);
      }
    }
  } catch { /* The editor still works when storage is unavailable. */ }

  return { decisions, moves, finishes, compatible, plan, save() {
    try { globalThis.localStorage.setItem(key, JSON.stringify(plan(true))); } catch { /* Draft stays in memory. */ }
  } };
}

export function createCleanupEditor({ record, replay, prepare = () => {} }) {
  if (!record.cleanupReview?.objects?.length) return null;
  const catalog = new Map(record.objects.map((entry) => [entry.id, entry]));
  const objects = record.cleanupReview.objects.map((id) => catalog.get(id));
  const surfaces = new Map((record.cleanupReview.surfaces ?? []).map((entry) => [entry.id, entry]));
  const items = new Map([...objects, ...surfaces.values()].map((entry) => [entry.id, entry]));
  const draft = draftFor(record, objects, surfaces);
  const hidden = new Set();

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
  const caption = film.querySelector('[role="status"]');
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
  let original = false;
  let selectedId = null;
  let operation = 0;
  let paintPanel = () => {};
  let chooseItem = () => {};

  function paintFilm(frame = replay.state) {
    if (!film.open) return;
    const { status: mode, time = 0, duration = 0, focus, phase, decision } = frame ?? {};
    const label = !started ? copy.start : mode === 'playing' ? copy.pause : mode === 'complete' ? copy.restart : copy.resume;
    if (playback.textContent !== label) playback.textContent = label;
    playback.disabled = pending;
    timeline.disabled = !started || !duration;
    timeline.max = String(duration);
    timeline.value = String(time);
    const times = `${timeText(time)} / ${timeText(duration)}`;
    if (times !== clock.textContent) {
      clock.textContent = times;
      timeline.setAttribute('aria-valuetext', times);
    }
    let message = copy.original;
    if (pending) message = copy.loading;
    else if (failed) message = copy.playFailed;
    else if (started && mode === 'complete') message = copy.complete;
    else if (started && focus) message = `${focus.name} · ${phase === 'after' ? copy[decision] ?? copy.finish : copy.original}`;
    if (caption.textContent !== message) caption.textContent = message;
  }

  async function present({ focus = false, filmPreview = false, start = false } = {}) {
    const request = ++operation;
    pending = true;
    failed = false;
    paintPanel();
    paintFilm();
    try {
      const plan = draft.plan();
      const result = start ? await replay.start(plan) : await replay.review(plan, {
        selectedId: filmPreview ? null : selectedId,
        hiddenIds: filmPreview || original ? [] : [...hidden],
        original: filmPreview || original, focus,
      });
      if (result === false) throw new Error('Cleanup preview unavailable');
      if (request === operation) {
        ready = true;
        started = start;
      }
    } catch {
      if (request === operation) failed = true;
    } finally {
      if (request === operation) {
        pending = false;
        paintPanel();
        paintFilm();
      }
    }
  }

  function edited({ persist = true } = {}) {
    if (persist) draft.save();
    original = false;
    void present();
  }

  replay.subscribe(paintFilm);
  playback.addEventListener('click', () => {
    if (pending) return;
    if (!started) void present({ start: true });
    else if (replay.state.status === 'playing') replay.pause();
    else if (replay.state.status === 'complete') replay.restart();
    else replay.resume();
  });
  timeline.addEventListener('input', () => replay.seek(Number(timeline.value)));
  film.addEventListener('close', () => {
    if (reviewOpen) void present();
  });

  const app = {
    id: 'place-cleanup', label: copy.cleanup, code: copy.cleanup, order: 20,
    icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h5L21 8l-5-5L4 15zM13 6l5 5M4 15l5 5"/></svg>',
    shown() {
      if (reviewOpen) return;
      prepare();
      reviewOpen = true;
      document.body.setAttribute('data-place-editing', '');
      void present();
    },
    hidden() {
      if (!reviewOpen) return;
      reviewOpen = ready = started = pending = failed = original = false;
      hidden.clear();
      operation++;
      document.body.removeAttribute('data-place-editing');
      if (film.open) film.close();
      replay.exit();
      paintPanel();
    },
    mount(panel) {
      panel.innerHTML = `<div class="place-edit-workspace">
        <div class="place-edit-actions">
          <button type="button" class="recall-cancel" data-action="compare" data-copy="compare" aria-pressed="false"></button>
          <button type="button" class="recall-cancel" data-action="export" data-copy="export"></button>
          <button type="button" class="nav-key nav-primary" data-action="replay"></button>
        </div>
        <p class="place-object-status" role="status"></p>
        <div class="place-edit-main">
          <section class="place-edit-picker">
            <div class="place-edit-kinds">
              <button type="button" class="recall-cancel" data-kind="objects" data-copy="objects" aria-pressed="true"></button>
              <button type="button" class="recall-cancel" data-kind="surfaces" data-copy="surfaces" aria-pressed="false"></button>
            </div>
            <label class="place-object-find"><span></span><input type="search" autocomplete="off"></label>
            <label class="place-edit-room"><span data-copy="room"></span><select></select></label>
            <p class="place-object-status" data-no-match data-copy="noMatch" hidden></p>
            <ul class="place-object-results place-edit-results" role="list"></ul>
          </section>
          <section class="place-edit-inspector" aria-labelledby="place-edit-item" hidden>
            <button type="button" class="recall-cancel place-edit-back" data-action="back" data-copy="back"></button>
            <h3 id="place-edit-item" class="nav-place" tabindex="-1"></h3>
            <div class="place-edit-properties" data-properties="object">
              <label><span data-copy="treatment"></span><select data-treatment></select></label>
              <fieldset data-position>
                <legend data-copy="position"></legend>
                <div class="place-edit-axes">
                  <label><span data-copy="east"></span><input data-offset="east" type="number" step=".01" min="-${moveLimit}" max="${moveLimit}"></label>
                  <label><span data-copy="north"></span><input data-offset="north" type="number" step=".01" min="-${moveLimit}" max="${moveLimit}"></label>
                </div>
                <button type="button" class="recall-cancel" data-action="reset-position" data-copy="resetPosition"></button>
              </fieldset>
              <button type="button" class="recall-cancel" data-action="hide"></button>
            </div>
            <div class="place-edit-properties" data-properties="surface" hidden>
              <label><span data-copy="tint"></span><input type="color" value="${neutralTint}"></label>
              <label><span data-copy="texture"></span><select data-texture></select></label>
              <button type="button" class="recall-cancel" data-action="reset-finish" data-copy="resetFinish"></button>
            </div>
          </section>
        </div>
      </div>`;

      const get = (selector) => panel.querySelector(selector);
      const action = (id) => get(`[data-action="${id}"]`);
      const compare = action('compare');
      const play = action('replay');
      const search = get('input[type="search"]');
      const searchName = get('.place-object-find span');
      const roomField = get('.place-edit-room');
      const room = roomField.querySelector('select');
      const kinds = get('.place-edit-kinds');
      const kindButtons = [...kinds.querySelectorAll('button')];
      const main = get('.place-edit-main');
      const list = get('.place-edit-results');
      const feedback = get('[role="status"]');
      const noMatch = get('[data-no-match]');
      const inspector = get('.place-edit-inspector');
      const title = get('#place-edit-item');
      const treatment = get('[data-treatment]');
      const position = get('[data-position]');
      const offsets = [...position.querySelectorAll('input')];
      const resetPosition = action('reset-position');
      const hide = action('hide');
      const tint = get('input[type="color"]');
      const texture = get('[data-texture]');
      const resetFinish = action('reset-finish');
      let kind = 'objects';

      for (const node of panel.querySelectorAll('[data-copy]')) node.textContent = copy[node.dataset.copy];
      for (const choice of choices) treatment.add(new Option(copy[choice], choice));
      kinds.hidden = !surfaces.size;

      const rows = [...items.values()].sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
        const isSurface = surfaces.has(entry.id);
        const group = replay.groupFor?.(entry.id) ?? '';
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'nav-choice';
        const name = document.createElement('strong');
        name.textContent = entry.name;
        const badge = document.createElement('span');
        button.append(name, badge);
        button.addEventListener('click', () => chooseItem(entry.id, true));
        row.append(button);
        list.append(row);
        const terms = [entry.name, entry.id, entry.category, entry.archetype, group, ...(entry.tags ?? [])];
        const index = normal(terms.filter((term) => typeof term === 'string').join(' '));
        return { id: entry.id, kind: isSurface ? 'surfaces' : 'objects', row, button, badge, index, group };
      });

      function paintList() {
        const terms = normal(search.value).trim().split(/\s+/);
        let found = false;
        for (const { id, kind: rowKind, row, group, button, badge, index } of rows) {
          row.hidden = rowKind !== kind || (!!room.value && group !== room.value)
            || !terms.every((term) => index.includes(term));
          if (id === selectedId) button.setAttribute('aria-current', 'true');
          else button.removeAttribute('aria-current');
          const decision = draft.decisions.get(id);
          badge.textContent = decision === 'remove' ? copy.remove : hidden.has(id) ? copy.hidden
            : decision === 'keep' ? copy.keep : draft.finishes.has(id) ? copy.editedFinish : '';
          badge.hidden = !badge.textContent;
          found ||= !row.hidden;
        }
        noMatch.hidden = found;
      }

      function paintOffsets() {
        const offset = draft.moves.get(selectedId) ?? [0, 0];
        for (const [i, input] of offsets.entries()) input.value = String(offset[i]);
        resetPosition.disabled = !draft.moves.has(selectedId);
      }

      function paintInspector() {
        const entry = items.get(selectedId);
        inspector.hidden = !entry;
        main.classList.toggle('has-selection', !!entry);
        if (!entry) return;
        title.textContent = entry.name;
        const surface = surfaces.has(selectedId);
        get('[data-properties="object"]').hidden = surface;
        get('[data-properties="surface"]').hidden = !surface;
        if (surface) {
          const finish = draft.finishes.get(selectedId);
          tint.value = finish?.tint ?? neutralTint;
          texture.replaceChildren(new Option(copy.originalTexture, ''));
          for (const donor of surfaces.values()) {
            if (draft.compatible(selectedId, donor.id)) texture.add(new Option(donor.name, donor.id));
          }
          texture.value = finish?.textureFrom ?? '';
          resetFinish.disabled = !finish;
        } else {
          const decision = draft.decisions.get(selectedId);
          treatment.value = decision;
          position.disabled = hide.disabled = decision === 'remove';
          paintOffsets();
        }
      }

      function paintKind() {
        for (const button of kindButtons) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
        searchName.textContent = kind === 'objects' ? copy.find : copy.findSurfaces;
        const groups = [...new Set(rows.filter((row) => row.kind === kind && row.group).map((row) => row.group))].sort();
        room.replaceChildren(new Option(copy.allRooms, ''));
        for (const group of groups) room.add(new Option(group, group));
        roomField.hidden = groups.length < 2;
      }

      paintPanel = () => {
        compare.setAttribute('aria-pressed', String(original));
        play.textContent = failed ? copy.retry : copy.preview;
        play.disabled = pending || (!ready && !failed);
        hide.textContent = hidden.has(selectedId) ? copy.show : copy.hide;
        const message = pending && !ready ? copy.loading : failed ? copy.failed : original ? copy.original : '';
        if (feedback.textContent !== message) feedback.textContent = message;
        paintList();
      };
      chooseItem = (id, focus) => {
        const nextKind = surfaces.has(id) ? 'surfaces' : 'objects';
        if (nextKind !== kind) {
          kind = nextKind;
          search.value = '';
          paintKind();
        }
        selectedId = id;
        paintInspector();
        panel.scrollTop = 0;
        if (focus) title.focus({ preventScroll: true });
        void present({ focus });
      };

      kinds.addEventListener('click', (event) => {
        const next = event.target.closest('button[data-kind]')?.dataset.kind;
        if (!next || next === kind) return;
        kind = next;
        selectedId = null;
        search.value = '';
        paintKind();
        paintInspector();
        void present();
      });
      search.addEventListener('input', paintList);
      room.addEventListener('change', paintList);
      action('back').addEventListener('click', () => {
        const row = rows.find(({ id }) => id === selectedId);
        selectedId = null;
        paintInspector();
        void present();
        if (row && !row.row.hidden) row.button.focus();
        else search.focus();
      });

      treatment.addEventListener('change', () => {
        draft.decisions.set(selectedId, treatment.value);
        paintInspector();
        edited();
      });
      for (const input of offsets) input.addEventListener('input', () => {
        const values = offsets.map(({ valueAsNumber }) => valueAsNumber);
        if (!values.every((value) => Number.isFinite(value) && Math.abs(value) <= moveLimit)) return;
        if (values.some(Boolean)) draft.moves.set(selectedId, values);
        else draft.moves.delete(selectedId);
        resetPosition.disabled = !draft.moves.has(selectedId);
        edited();
      });
      for (const input of offsets) input.addEventListener('change', () => {
        if (!Number.isFinite(input.valueAsNumber) || Math.abs(input.valueAsNumber) > moveLimit) paintOffsets();
      });
      resetPosition.addEventListener('click', () => {
        draft.moves.delete(selectedId);
        paintOffsets();
        edited();
      });
      hide.addEventListener('click', () => {
        if (hidden.has(selectedId)) hidden.delete(selectedId);
        else hidden.add(selectedId);
        edited({ persist: false });
      });

      function editFinish() {
        const finish = {};
        if (tint.value !== neutralTint) finish.tint = tint.value;
        if (texture.value) finish.textureFrom = texture.value;
        const changed = Object.keys(finish).length > 0;
        if (changed) draft.finishes.set(selectedId, finish);
        else draft.finishes.delete(selectedId);
        resetFinish.disabled = !changed;
        edited();
      }
      tint.addEventListener('input', editFinish);
      texture.addEventListener('change', editFinish);
      resetFinish.addEventListener('click', () => {
        tint.value = neutralTint;
        texture.value = '';
        editFinish();
      });

      compare.addEventListener('click', () => {
        original = !original;
        void present();
      });
      play.addEventListener('click', () => {
        if (failed) { void present(); return; }
        prepare();
        started = false;
        film.showModal();
        void present({ filmPreview: true });
      });
      action('export').addEventListener('click', () => {
        const data = new Blob([JSON.stringify(draft.plan(), null, 2) + '\n'], { type: 'application/json' });
        const url = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${record.slug}-cleanup-plan.json`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      paintKind();
      paintInspector();
      paintPanel();
    },
  };

  return { app, get active() { return film.open; }, select(id) {
    if (!reviewOpen || film.open || !items.has(id)) return false;
    chooseItem(id, false);
    return true;
  } };
}
