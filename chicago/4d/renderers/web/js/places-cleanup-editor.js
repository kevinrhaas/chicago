import { placeIcon } from './places-icons.js';
/** Author source-bound Places drafts and preview their cleanup replay. */
import { normal } from './destinations.js';
import { furniturePlacementLimit, furniturePlacements } from './places-furniture-data.js';
import { LANG } from './strings/index.js';

const choices = ['keep', 'refine', 'remove'];
const moveLimit = 10;
const neutralTint = '#ffffff';
const rotationLimit = 180;
const historyLimit = 50;
const nameLimit = 48;
const copy = LANG === 'es' ? {
  cleanup: 'Editar lugar', find: 'Buscar objetos', findSurfaces: 'Buscar superficies',
  noMatch: 'No hay resultados para tu búsqueda.', objects: 'Objetos', surfaces: 'Superficies',
  furniture: 'Muebles', findFurniture: 'Buscar muebles', category: 'Categoría',
  allCategories: 'Todas las categorías', otherPieces: 'Otras piezas',
  available: 'Disponible', inRoom: 'En la sala', addToRoom: 'Añadir a la sala',
  editPlacement: 'Editar ubicación',
  furnishPlace: 'Amueblar', startEmpty: 'Empezar sin muebles', keepExisting: 'Conservar los muebles',
  emptyHint: 'Empezar sin muebles retira los objetos editables de todo el lugar. Puedes deshacerlo.',
  sharedLibrary: 'Biblioteca compartida', findLibrary: 'Buscar muebles de la biblioteca',
  duplicate: 'Duplicar', removeFurniture: 'Retirar mueble', furniturePosition: 'Ubicación',
  furnished: 'Mueble añadido.', furnitureRemoved: 'Mueble retirado.',
  furnitureLimit: 'Retira un mueble de la biblioteca para añadir otro.',
  furnitureNoSpace: 'No hay espacio libre cerca. Acércate a una zona despejada e inténtalo de nuevo.',
  furniturePreviewFailed: 'No se pudo mostrar esta disposición. Inténtalo de nuevo o deshaz el último cambio.',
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
  views: 'Comparar vistas', tidied: 'Ordenado', empty: 'Vacío', undo: 'Deshacer',
  restored: 'Restaurado', refurnished: 'Amueblado',
  emptyRoom: 'Vaciar la sala', emptyingRoom: 'Vaciando la sala…',
  roomEmptied: 'Sala vaciada. Puedes deshacer este cambio.',
  emptyRoomFailed: 'No se pudo vaciar la sala. La disposición anterior sigue guardada.',
  rotation: 'Giro (°)', turnLeft: 'Girar 15° a la izquierda', turnRight: 'Girar 15° a la derecha',
  drag: 'Arrastra un objeto en la vista para moverlo.',
  snap: 'Ajustar a la cuadrícula', walk: 'Recorrer el lugar', stopWalking: 'Dejar de recorrer',
  walkUnavailable: 'Este lugar no tiene recorridos preparados.', entryBlocked: 'La entrada está bloqueada.',
  routesClear: 'Se puede llegar a todas las paradas del recorrido.',
  routesBlocked: 'Paradas bloqueadas', walkFailed: 'No se pudo iniciar el recorrido.',
  arrangements: 'Disposiciones guardadas', arrangementName: 'Nombre de la disposición',
  saveArrangement: 'Guardar disposición', savedArrangements: 'Disposiciones disponibles',
  chooseArrangement: 'Elegir disposición', loadArrangement: 'Cargar', deleteArrangement: 'Eliminar',
  arrangementSaved: 'Disposición guardada en este navegador.', arrangementLoaded: 'Disposición cargada.',
  arrangementDeleted: 'Disposición eliminada.', arrangementUnavailable: 'Este navegador no pudo guardar las disposiciones.',
  arrangementDuplicate: 'Ya existe una disposición con ese nombre.', mixedFinishes: 'Acabados variados',
  patchCount: (count) => `${count} ${count === 1 ? 'superficie' : 'superficies'}`,
} : {
  cleanup: 'Room views', find: 'Find objects', findSurfaces: 'Find surfaces',
  noMatch: 'Nothing matches your search.', objects: 'Objects', surfaces: 'Surfaces',
  furniture: 'Furniture', findFurniture: 'Find furniture', category: 'Category',
  allCategories: 'All categories', otherPieces: 'Other pieces',
  available: 'Available', inRoom: 'In room', addToRoom: 'Add to room',
  editPlacement: 'Edit placement',
  furnishPlace: 'Furnish', startEmpty: 'Start empty', keepExisting: 'Keep existing furniture',
  emptyHint: 'Starting empty clears editable objects across the whole Place. You can undo this.',
  sharedLibrary: 'Furniture library', findLibrary: 'Find library furniture',
  duplicate: 'Duplicate', removeFurniture: 'Remove furniture', furniturePosition: 'Position',
  furnished: 'Furniture added.', furnitureRemoved: 'Furniture removed.',
  furnitureLimit: 'Remove a library piece to add another.',
  furnitureNoSpace: 'No clear floor space nearby. Move to an open area and try again.',
  furniturePreviewFailed: 'This layout could not be shown. Try again or undo the last change.',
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
  views: 'Compare views', tidied: 'Tidied', empty: 'Empty', undo: 'Undo',
  restored: 'Restored', refurnished: 'Refurnished',
  emptyRoom: 'Empty the room', emptyingRoom: 'Emptying the room…',
  roomEmptied: 'Room emptied. You can undo this change.',
  emptyRoomFailed: 'The room could not be emptied. Your arrangement was kept.',
  rotation: 'Rotation (°)', turnLeft: 'Rotate counterclockwise 15°', turnRight: 'Rotate clockwise 15°',
  drag: 'Drag an object in the view to move it.',
  snap: 'Snap to grid', walk: 'Walk this layout', stopWalking: 'Stop walking',
  walkUnavailable: 'This place has no prepared walking routes.', entryBlocked: 'The entry is blocked.',
  routesClear: 'All walkthrough stops are reachable.',
  routesBlocked: 'Blocked stops', walkFailed: 'The walkthrough could not start.',
  arrangements: 'Saved arrangements', arrangementName: 'Arrangement name',
  saveArrangement: 'Save arrangement', savedArrangements: 'Available arrangements',
  chooseArrangement: 'Choose an arrangement', loadArrangement: 'Load', deleteArrangement: 'Delete',
  arrangementSaved: 'Arrangement saved in this browser.', arrangementLoaded: 'Arrangement loaded.',
  arrangementDeleted: 'Arrangement deleted.', arrangementUnavailable: 'This browser could not save arrangements.',
  arrangementDuplicate: 'An arrangement already uses that name.', mixedFinishes: 'Mixed finishes',
  patchCount: (count) => `${count} ${count === 1 ? 'surface' : 'surfaces'}`,
};

function timeText(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function readStorage(key) {
  try { return JSON.parse(globalThis.localStorage.getItem(key)); } catch { return null; }
}

function writeStorage(key, value) {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function isRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function validMove(value) {
  return Array.isArray(value) && value.length === 2
    && [value[0], value[1]].every((amount) => Number.isFinite(amount) && Math.abs(amount) <= moveLimit);
}

function validRotation(value) {
  return Number.isFinite(value) && Math.abs(value) <= rotationLimit;
}

function draftFor(record, objects, surfaces, { pieces, items, validAnchor }) {
  const decisions = new Map();
  const moves = new Map();
  const rotations = new Map();
  const finishes = new Map();
  const placements = new Map();
  const sourceSha256 = record.source.sha256;
  const recipeSha256 = record.cleanup?.sha256 ?? '';
  const identity = `${record.slug}.${sourceSha256}.${recipeSha256}`;
  const key = `chicago4d.place-draft.v1.${identity}`;
  const arrangementsKey = `chicago4d.place-arrangements.v1.${identity}`;
  const canSaveArrangements = /^[a-f0-9]{64}$/.test(recipeSha256);
  const compatible = (id, donor) => donor !== id && surfaces.has(donor)
    && surfaces.get(id).plane === surfaces.get(donor).plane;

  function basePlan(treatments) {
    return {
      version: 1, sourceSha256, decisions: Object.fromEntries(treatments),
      ...(canSaveArrangements ? { recipeSha256 } : {}),
    };
  }

  function plan(includeRemoved = false, treatments = decisions, furniture = placements.values()) {
    const included = ([id]) => includeRemoved || treatments.get(id) !== 'remove';
    const planMoves = [...moves].filter(included);
    const planRotations = [...rotations].filter(included);
    const placed = [...furniture];
    return {
      ...basePlan(treatments),
      ...(planMoves.length ? { moves: Object.fromEntries(planMoves) } : {}),
      ...(planRotations.length ? { rotations: Object.fromEntries(planRotations) } : {}),
      ...(finishes.size ? { surfaceEdits: Object.fromEntries(finishes) } : {}),
      ...(placed.length ? { placements: placed } : {}),
    };
  }

  function matches(saved) {
    return saved?.version === 1 && saved.sourceSha256 === sourceSha256 && isRecord(saved.decisions)
      && (saved.recipeSha256 === undefined || saved.recipeSha256 === recipeSha256);
  }

  function restore(saved) {
    decisions.clear();
    moves.clear();
    rotations.clear();
    finishes.clear();
    placements.clear();
    const usable = matches(saved);
    for (const { id } of objects) {
      const choice = usable && Object.hasOwn(saved.decisions, id) ? saved.decisions[id] : null;
      decisions.set(id, choices.includes(choice) ? choice : 'refine');
    }
    if (!usable) return;
    for (const [id, offset] of Object.entries(saved.moves ?? {})) {
      if (decisions.has(id) && validMove(offset) && offset.some(Boolean)) moves.set(id, [...offset]);
    }
    for (const [id, degrees] of Object.entries(saved.rotations ?? {})) {
      if (decisions.has(id) && validRotation(degrees) && degrees) rotations.set(id, degrees);
    }
    for (const [id, edit] of Object.entries(saved.surfaceEdits ?? {})) {
      if (!surfaces.has(id)) continue;
      const value = {};
      if (typeof edit?.tint === 'string' && /^#[0-9a-f]{6}$/i.test(edit.tint)) value.tint = edit.tint.toLowerCase();
      if (compatible(id, edit?.textureFrom)) value.textureFrom = edit.textureFrom;
      if (Object.keys(value).length) finishes.set(id, value);
    }
    if (!Array.isArray(saved.placements)) return;
    for (const raw of saved.placements.slice(0, furniturePlacementLimit)) {
      try {
        const [placed] = furniturePlacements([raw], pieces);
        if (items.has(placed.id) || placements.has(placed.id) || !validAnchor(placed.catalogId, placed.at)) continue;
        placements.set(placed.id, placed);
      } catch {
        // One stale or invalid library piece leaves the rest of the saved arrangement usable.
      }
    }
  }

  function transformFor(id) {
    const placed = placements.get(id);
    if (placed) return { move: [...placed.at], rotation: placed.rotation };
    return { move: [...(moves.get(id) ?? [0, 0])], rotation: rotations.get(id) ?? 0 };
  }

  function setTransform(id, { move, rotation }) {
    const placed = placements.get(id);
    if (placed) {
      placements.set(id, { ...placed, at: [...move], rotation });
      return;
    }
    if (move.some(Boolean)) moves.set(id, [...move]);
    else moves.delete(id);
    if (rotation) rotations.set(id, rotation);
    else rotations.delete(id);
  }

  function arrangements() {
    const saved = canSaveArrangements ? readStorage(arrangementsKey) : null;
    if (saved?.version !== 1 || saved.sourceSha256 !== sourceSha256
        || saved.recipeSha256 !== recipeSha256 || !Array.isArray(saved.arrangements)) return new Map();
    return new Map(saved.arrangements
      .filter((entry) => isRecord(entry))
      .filter(({ name, plan }) => typeof name === 'string' && name.trim() === name
        && name.length > 0 && name.length <= nameLimit && matches(plan))
      .map(({ name, plan }) => [name, plan]));
  }

  function saveArrangements(items) {
    return canSaveArrangements && writeStorage(arrangementsKey, {
      version: 1, sourceSha256, recipeSha256,
      arrangements: [...items].map(([name, plan]) => ({ name, plan })),
    });
  }

  restore(readStorage(key));
  return {
    decisions, finishes, placements, compatible, basePlan, plan, matches, restore, transformFor, setTransform,
    arrangements, saveArrangements, canSaveArrangements,
    save: () => writeStorage(key, plan(true)),
  };
}

export function createCleanupEditor({
  record, replay, furnitureCatalog = replay.furnitureCatalog ?? [], furnishedPlan,
  prepare = () => {}, prepareWalk = () => {}, capturePose = () => null, restorePose = () => {}, catalogURL, onMode = () => {}, onLibrary = () => {},
}) {
  if (!record.cleanupReview?.objects?.length) return null;
  const catalog = new Map(record.objects.map((entry) => [entry.id, entry]));
  const objects = record.cleanupReview.objects.map((id) => catalog.get(id));
  const surfaces = new Map((record.cleanupReview.surfaces ?? []).map((entry) => [entry.id, entry]));
  const items = new Map([...objects, ...surfaces.values()].map((entry) => [entry.id, entry]));
  const surfaceGroups = new Map();
  const groups = Array.isArray(record.cleanupReview.surfaceGroups) ? record.cleanupReview.surfaceGroups : [];
  for (const group of groups) {
    if (typeof group?.id !== 'string' || !group.id || items.has(group.id) || typeof group.name !== 'string'
        || !Array.isArray(group.patches)) continue;
    const patches = [...new Set(group.patches)].filter((id) => surfaces.has(id));
    if (!patches.length) continue;
    surfaceGroups.set(group.id, patches);
    items.set(group.id, group);
  }
  const isSurface = (id) => surfaces.has(id) || surfaceGroups.has(id);
  const patchesFor = (id) => surfaceGroups.get(id) ?? (surfaces.has(id) ? [id] : []);
  const pieces = new Map(furnitureCatalog.map((piece) => [piece.id, piece]));
  const library = new Map(furnitureCatalog.map((piece) => ['library:' + piece.id, piece]));
  const { east, north, cell, columns, rows } = record.walk;
  const bounds = [[east, east + columns * cell], [north, north + rows * cell]];
  const offsetsLimit = [[-moveLimit, moveLimit], [-moveLimit, moveLimit]];
  const validAnchor = (catalogId, at) => Array.isArray(at) && at.length === 2
    && at.every((value, axis) => Number.isFinite(value) && value >= bounds[axis][0] && value < bounds[axis][1])
    && (replay.canPlaceFurniture?.(catalogId, at) ?? true);
  const draft = draftFor(record, objects, surfaces, { pieces, items, validAnchor });
  const restoredPlan = draft.basePlan(new Map(objects.map(({ id }) => [id, 'refine'])));
  const demo = restoredPlan.recipeSha256 && furnishedPlan?.recipeSha256 === restoredPlan.recipeSha256
    && draft.matches(furnishedPlan) ? furnishedPlan : null;
  const itemFor = (id) => items.get(id) ?? library.get(id) ?? pieces.get(draft.placements.get(id)?.catalogId);
  const validPosition = (id, at) => draft.placements.has(id)
    ? validAnchor(draft.placements.get(id).catalogId, at) : validMove(at);
  const hidden = new Set();
  const availableToFurnish = (id) => draft.decisions.get(id) === 'remove' || hidden.has(id);
  const history = [];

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
  let entryPose;
  let kind = 'objects';
  let ready = false;
  let started = false;
  let pending = false;
  let failed = false;
  let emptying = false;
  let editFeedback = '';
  let view = 'original';
  let tidyLevel = 'gentle';
  const tidyDecisions = new Map();
  const tidyHistory = [];
  const tidyChoice = id => tidyDecisions.get(id) ?? (tidyLevel === 'reviewed' ? 'refine' : 'keep');
  const tidyPlan = () => draft.basePlan(new Map(objects.map(({ id }) => [id, tidyChoice(id)])));
  let updateModeControls = () => {};
  let exporting = false;
  function rememberTidy() {
    tidyHistory.push([tidyLevel, new Map(tidyDecisions)]);
    if (tidyHistory.length > historyLimit) tidyHistory.shift();
  }
  let selectedId = null;
  let operation = 0;
  let walking = false;
  let walkFailed = false;
  let snapping = true;
  let transform = null;
  let transformFrame = null;
  let paintPanel = () => {};
  let paintInspector = () => {};
  let paintTransform = () => {};
  let paintArrangements = () => {};
  let chooseItem = () => {};

  const snapshot = () => ({ plan: draft.plan(true), hidden: [...hidden].sort() });
  const signature = (saved) => JSON.stringify(saved, (_, value) => isRecord(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
    : value);

  function restore(saved) {
    draft.restore(saved.plan);
    hidden.clear();
    for (const id of saved.hidden) hidden.add(id);
  }

  function remember(before, persist) {
    if (signature(before) === signature(snapshot())) return false;
    history.push(before);
    if (history.length > historyLimit) history.shift();
    if (persist) draft.save();
    return true;
  }

  function setWalking(next) {
    if (next === walking) return;
    walking = next;
    document.body.toggleAttribute('data-place-walking', next);
    if (!next) prepare();
  }

  function undo() {
    if (!reviewOpen || !ready || film.open || transform || emptying) return false;
    if (view === 'tidied') {
      const prior = tidyHistory.pop();
      if (!prior) return false;
      tidyLevel = prior[0];
      tidyDecisions.clear();
      for (const [id, value] of prior[1]) tidyDecisions.set(id, value);
      paintInspector(); void present(); return true;
    }
    if (view !== 'restored' || !history.length) return false;
    restore(history.pop());
    draft.save();
    editFeedback = '';
    walkFailed = false;
    setWalking(false);
    view = 'restored';
    paintInspector();
    void present();
    return true;
  }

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

  async function present({
    focus = false, filmPreview = false, start = false, checkRoutes = true,
    plan = draft.plan(), previewView = view, previewHidden = hidden,
  } = {}) {
    const displayed = filmPreview || start || previewView === 'restored' ? plan
      : previewView === 'tidied' ? tidyPlan() : restoredPlan;
    const request = ++operation;
    const report = checkRoutes || !ready;
    if (report) {
      pending = true;
      failed = false;
      paintPanel();
      paintFilm();
    }
    try {
      const result = start ? await replay.start(plan) : await replay.review(displayed, {
        selectedId: filmPreview || !['restored','tidied'].includes(previewView) ? null : selectedId,
        hiddenIds: filmPreview || previewView !== 'restored' ? [] : [...previewHidden],
        original: filmPreview || previewView === 'original',
        empty: !filmPreview && previewView === 'empty',
        walking: !filmPreview && walking,
        checkRoutes,
        focus: focus && ['restored','tidied'].includes(previewView),
      });
      if (request !== operation) return false;
      if (result === false) throw new Error('Cleanup preview unavailable');
      ready = true;
      started = start;
      return true;
    } catch {
      if (request === operation) {
        failed = true;
        editFeedback = displayed?.placements?.length ? copy.furniturePreviewFailed : '';
        setWalking(false);
      }
      return false;
    } finally {
      if (request === operation && (report || failed)) {
        pending = false;
        paintPanel();
        paintFilm();
      }
    }
  }

  function edited(change, { persist = true, repaint = true, focus = false, message = '' } = {}) {
    if (!reviewOpen || view !== 'restored' || exporting || transform || emptying) return;
    const before = snapshot();
    change();
    if (!remember(before, persist)) return;
    editFeedback = message;
    view = 'restored';
    walkFailed = false;
    setWalking(false);
    if (repaint) paintInspector();
    void present({ focus });
  }

  function chooseView(next) {
    if (view === next || transform || emptying || exporting || film.open) return;
    view = next;
    selectedId = null;
    onMode(view);
    updateModeControls();
    editFeedback = '';
    walkFailed = false;
    setWalking(false);
    void present();
  }

  async function emptyRoom() {
    if (!reviewOpen || !ready || !draft.canSaveArrangements || pending || transform || film.open || emptying) return;
    const before = snapshot();
    const removals = new Map([...draft.decisions.keys()].map((id) => [id, 'remove']));
    emptying = true;
    editFeedback = '';
    setWalking(false);
    const request = operation + 1;
    const shown = await present({ plan: draft.plan(false, removals, []), previewView: 'restored', previewHidden: [] });
    emptying = false;
    if (request !== operation || !reviewOpen) return;
    if (!shown) {
      editFeedback = copy.emptyRoomFailed;
      paintPanel();
      return;
    }
    restore({ plan: draft.plan(true, removals, []), hidden: [] });
    remember(before, true);
    view = 'restored';
    walkFailed = false;
    selectedId = null;
    onMode(view);
    editFeedback = copy.roomEmptied;
    paintInspector();
    paintPanel();
    return true;
  }

  function addFurniture(catalogId, { near, rotation = 0, browse = false } = {}) {
    if (!reviewOpen || !ready || pending || walking || transform || emptying || film.open
        || view !== 'restored' || !pieces.has(catalogId)) return;
    if (draft.placements.size >= furniturePlacementLimit) {
      editFeedback = copy.furnitureLimit;
      paintPanel();
      return;
    }
    const at = replay.suggestFurniture?.(catalogId, draft.plan(), { near, rotation, hiddenIds: [...hidden] });
    if (!validAnchor(catalogId, at)) {
      editFeedback = copy.furnitureNoSpace;
      paintPanel();
      return;
    }
    const id = 'furniture-' + crypto.randomUUID();
    edited(() => {
      draft.placements.set(id, { id, catalogId, at: [...at], rotation });
      if (!browse) chooseItem(id, true, { preview: false });
    }, { focus: !near && !browse, message: copy.furnished });
  }

  async function toggleWalk() {
    const route = replay.routeStatus;
    if (pending || !ready || transform || emptying || (!walking && (!route?.available || !route.entryOpen))) return;
    walkFailed = false;
    setWalking(!walking);
    if (await present()) {
      if (walking && replay.routeStatus?.entryOpen) prepareWalk();
      else if (walking) {
        setWalking(false);
        walkFailed = true;
        void present();
      }
    }
  }

  function clearTransform(cancel) {
    if (!transform) return false;
    if (transformFrame !== null) cancelAnimationFrame(transformFrame);
    transformFrame = null;
    const { before, id, initial } = transform;
    transform = null;
    document.body.removeAttribute('data-place-transforming');
    const current = draft.transformFor(id);
    if (cancel || (initial.rotation === current.rotation
        && initial.move.every((value, index) => value === current.move[index]))) restore(before);
    else remember(before, true);
    return true;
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
      entryPose = capturePose();
      prepare();
      setWalking(false);
      reviewOpen = true;
      document.body.setAttribute('data-place-editing', '');
      paintArrangements();
      void present();
    },
    hidden() {
      if (!reviewOpen) return;
      reviewOpen = false;
      clearTransform(true);
      if (entryPose && !walking) restorePose(entryPose);
      entryPose = null;
      document.body.removeAttribute('data-place-editing');
      if (film.open) film.close();
      paintPanel();
    },
    mount(panel) {
      panel.innerHTML = `<div class="place-edit-workspace" aria-busy="false">
        <div class="place-edit-actions place-edit-views" role="group">
          <button type="button" class="recall-cancel" data-action="compare" data-copy="compare" aria-pressed="false"></button>
          <button type="button" class="recall-cancel" data-action="tidied" data-copy="tidied" aria-pressed="true"></button>
          <button type="button" class="recall-cancel" data-action="restored" data-copy="restored" aria-pressed="false"></button>
          <button type="button" class="recall-cancel" data-action="empty" data-copy="empty" aria-pressed="false"></button>
        </div>
        <button type="button" class="nav-key nav-primary" data-action="furnish-place" data-copy="furnishPlace"
          aria-expanded="false" aria-controls="place-furnish-options"></button>
        <div id="place-furnish-options" hidden>
          <div class="place-edit-actions">
            <button type="button" class="recall-cancel" data-action="keep-existing" data-copy="keepExisting"></button>
            <button type="button" class="recall-cancel" data-action="start-empty" data-copy="startEmpty" aria-describedby="place-empty-hint"></button>
          </div>
          <p id="place-empty-hint" class="place-object-status" data-copy="emptyHint"></p>
        </div>
        <div data-source-credit><strong data-credit-name></strong><details><summary>Source permissions</summary><p data-license></p></details></div>
        <p data-shell-info>The clean shell shows the room without movable furnishings. Your saved arrangement stays available in Restored.</p>
        <label data-tidy-level>Cleanup level <select><option value="gentle">Preserve scanned pieces</option><option value="reviewed">Preview reviewed refinements</option></select></label>
        <div class="place-edit-actions" data-presets>
          <button type="button" class="recall-cancel" data-action="originals">Recreated originals</button>
          <button type="button" class="recall-cancel" data-action="refurnished">Furnished preset</button>
        </div>
        <div class="place-edit-actions">
          <button type="button" class="recall-cancel" data-action="walk" aria-pressed="false" aria-describedby="place-edit-route"></button>
          <button type="button" class="recall-cancel" data-action="empty-room"></button>
          <button type="button" class="recall-cancel" data-action="undo" data-copy="undo"></button>
          <button type="button" class="nav-key nav-primary" data-action="replay"></button>
        </div>
        <p class="place-object-status" data-preview-status role="status"></p>
        <p class="place-object-status" id="place-edit-route" role="status"></p>
        <details class="place-edit-arrangements">
          <summary data-copy="arrangements"></summary>
          <div class="place-edit-arrangement-fields">
            <form class="place-edit-save">
              <label><span data-copy="arrangementName"></span><input type="text" maxlength="${nameLimit}" autocomplete="off" required></label>
              <button class="recall-cancel" type="submit" data-copy="saveArrangement"></button>
            </form>
            <label><span data-copy="savedArrangements"></span><select data-arrangements></select></label>
            <div class="place-edit-actions">
              <button type="button" class="recall-cancel" data-action="load-arrangement" data-copy="loadArrangement"></button>
              <button type="button" class="recall-cancel" data-action="delete-arrangement" data-copy="deleteArrangement"></button>
            </div>
            <p class="place-object-status" data-arrangement-status role="status"></p>
          </div>
        </details>
        <div class="place-edit-main">
          <section class="place-edit-picker">
            <div class="place-edit-kinds">
              <button type="button" class="recall-cancel" data-kind="objects" data-copy="objects" aria-pressed="true"></button>
              <button type="button" class="recall-cancel" data-kind="furniture" data-copy="furniture" aria-pressed="false"></button>
              <button type="button" class="recall-cancel" data-kind="library" data-copy="sharedLibrary" aria-pressed="false"></button>
              <button type="button" class="recall-cancel" data-kind="surfaces" data-copy="surfaces" aria-pressed="false"></button>
            </div>
            <label class="place-object-find"><span></span><input type="search" autocomplete="off"></label>
            <label class="place-edit-room">
              <span id="place-edit-filter-name" data-copy="room"></span>
              <select aria-labelledby="place-edit-filter-name"></select>
            </label>
            <p class="place-object-status" data-no-match data-copy="noMatch" hidden></p>
            <ul class="place-object-results place-edit-results" role="list"></ul>
          </section>
          <section class="place-edit-inspector" aria-labelledby="place-edit-item" hidden>
            <button type="button" class="recall-cancel place-edit-back" data-action="back" data-copy="back"></button>
            <h3 id="place-edit-item" class="nav-place" tabindex="-1"></h3>
            <div class="place-edit-properties" data-properties="furniture" hidden>
              <p class="place-object-status" data-furniture-description></p>
              <button type="button" class="nav-key nav-primary" data-action="furnish" aria-describedby="place-edit-route"></button>
            </div>
            <div class="place-edit-properties" data-properties="object">
              <label data-object-treatment><span data-copy="treatment"></span><select data-treatment></select></label>
              <div class="place-edit-actions" data-placement-actions hidden>
                <button type="button" class="recall-cancel" data-action="duplicate" data-copy="duplicate"></button>
                <button type="button" class="recall-cancel" data-action="remove-furniture" data-copy="removeFurniture"></button>
              </div>
              <fieldset data-position>
                <legend data-copy="position"></legend>
                <p class="place-object-status" data-copy="drag"></p>
                <div class="place-edit-actions">
                  <button type="button" class="recall-cancel" data-action="turn-left">↶ +15°</button>
                  <button type="button" class="recall-cancel" data-action="turn-right">↷ −15°</button>
                </div>
                <label class="place-edit-snap"><input type="checkbox" data-snap checked><span data-copy="snap"></span></label>
                <div class="place-edit-axes">
                  <label><span data-copy="east"></span><input data-offset="east" type="number" step=".01" min="-${moveLimit}" max="${moveLimit}"></label>
                  <label><span data-copy="north"></span><input data-offset="north" type="number" step=".01" min="-${moveLimit}" max="${moveLimit}"></label>
                </div>
                <label><span data-copy="rotation"></span><input data-rotation type="number" step="1" min="-${rotationLimit}" max="${rotationLimit}"></label>
                <button type="button" class="recall-cancel" data-action="reset-position" data-copy="resetPosition"></button>
              </fieldset>
              <button type="button" class="recall-cancel" data-action="hide"></button>
            </div>
            <div class="place-edit-properties" data-properties="surface" hidden>
              <p class="place-object-status" data-surface-summary></p>
              <label><span data-copy="tint"></span><input type="color" value="${neutralTint}"></label>
              <label><span data-copy="texture"></span><select data-texture></select></label>
              <button type="button" class="recall-cancel" data-action="reset-finish" data-copy="resetFinish"></button>
            </div>
          </section>
        </div>
        <div data-model-export>
          <small>Textured GLB · current arrangement</small>
          <div class="place-export-actions">
            <button class="nav-key nav-primary" type="button" data-action="export-model">Export model</button>
            <button class="recall-cancel" type="button" data-action="export">Download edit plan</button>
          </div>
          <p role="status" data-export-status></p>
        </div>
      </div>`;

      const get = (selector) => panel.querySelector(selector);
      const action = (id) => get(`[data-action="${id}"]`);
      const workspace = get('.place-edit-workspace');
      action('export-model').prepend(placeIcon('export'));
      const views = get('.place-edit-views');
      const compare = action('compare');
      const tidied = action('tidied');
      const restored = action('restored');
      const empty = action('empty');
      const refurnished = action('refurnished');
      refurnished.hidden = !demo;
      get('[data-credit-name]').textContent = record.source.credit;
      get('[data-license]').textContent = record.source.license;
      compare.textContent = 'Scanned'; empty.textContent = 'Emptied';
      const level = get('[data-tidy-level] select');
      level.onchange = () => { rememberTidy(); tidyLevel = level.value; void present(); };
      action('originals').onclick = () => edited(() => restore({plan: restoredPlan, hidden: []}));
      action('empty-room').textContent = 'Blank arrangement';
      action('export').textContent = 'Download edit plan';
      const emptyRoomButton = action('empty-room');
      const furnishPlace = action('furnish-place');
      const options = get('#place-furnish-options');
      const keepExisting = action('keep-existing');
      const startEmpty = action('start-empty');
      furnishPlace.hidden = !pieces.size || !draft.canSaveArrangements;
      function showOptions(open) {
        options.hidden = !open;
        furnishPlace.setAttribute('aria-expanded', String(open));
      }
      furnishPlace.onclick = () => showOptions(options.hidden);
      const walk = action('walk');
      const undoButton = action('undo');
      const play = action('replay');
      const search = get('input[type="search"]');
      const searchName = get('.place-object-find span');
      const roomField = get('.place-edit-room');
      const filterName = roomField.querySelector('span');
      const room = roomField.querySelector('select');
      const kinds = get('.place-edit-kinds');
      if (!surfaces.size) get('[data-kind="surfaces"]').remove();
      if (!pieces.size) get('[data-kind="library"]').remove();
      const kindButtons = [...kinds.querySelectorAll('button')];
      const main = get('.place-edit-main');
      const list = get('.place-edit-results');
      const feedback = get('[data-preview-status]');
      const routeFeedback = get('#place-edit-route');
      const noMatch = get('[data-no-match]');
      const inspector = get('.place-edit-inspector');
      const title = get('#place-edit-item');
      const furnishButton = action('furnish');
      const description = get('[data-furniture-description]');
      const treatment = get('[data-treatment]');
      const treatmentField = get('[data-object-treatment]');
      const placementActions = get('[data-placement-actions]');
      const duplicate = action('duplicate');
      const removeFurniture = action('remove-furniture');
      const position = get('[data-position]');
      const positionLabel = position.querySelector('legend');
      const offsets = [...position.querySelectorAll('[data-offset]')];
      const rotation = get('[data-rotation]');
      const snap = get('[data-snap]');
      snap.checked = snapping;
      const turnLeft = action('turn-left');
      const turnRight = action('turn-right');
      const resetPosition = action('reset-position');
      const hide = action('hide');
      const tint = get('input[type="color"]');
      const texture = get('[data-texture]');
      const resetFinish = action('reset-finish');
      const surfaceSummary = get('[data-surface-summary]');
      const arrangements = get('[data-arrangements]');
      const saveForm = get('.place-edit-save');
      const arrangementName = saveForm.querySelector('input');
      const arrangementFeedback = get('[data-arrangement-status]');
      const loadArrangement = action('load-arrangement');
      const deleteArrangement = action('delete-arrangement');

      for (const node of panel.querySelectorAll('[data-copy]')) node.textContent = copy[node.dataset.copy];
      for (const choice of choices) treatment.add(new Option(copy[choice], choice));
      views.setAttribute('aria-label', copy.views);
      turnLeft.setAttribute('aria-label', copy.turnLeft);
      turnRight.setAttribute('aria-label', copy.turnRight);
      get('.place-edit-arrangements').hidden = !draft.canSaveArrangements;
      emptyRoomButton.hidden = !draft.canSaveArrangements;
      function makeRow(id, entry, rowKind, group = '', catalogId) {
        const category = entry.category || copy.otherPieces;
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'nav-choice';
        const name = document.createElement('strong');
        name.textContent = entry.name;
        const badge = document.createElement('span');
        button.append(name, badge);
        button.addEventListener('click', () => {
          if (!transform) chooseItem(id, true, { browseFurniture: kind === 'furniture' });
        });
        let editPlacement;
        if (rowKind === 'library') {
          row.classList.add('place-gallery-item');
          if (entry.thumbnail && catalogURL) {
            const img = document.createElement('img');
            img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = 144; img.height = 124;
            img.addEventListener('error', () => img.remove(), {once: true});
            img.src = new URL(entry.thumbnail, catalogURL);
            button.prepend(img);
          }
          const meta = document.createElement('small');
          meta.textContent = entry.category;
          const dimensions = document.createElement('small');
          dimensions.textContent = entry.footprint.map(n => n.toFixed(2)).join(' × ') + ' m';
          button.append(meta, dimensions);
          const add = document.createElement('button');
          add.type = 'button'; add.className = 'nav-key'; add.append(placeIcon('add'), document.createTextNode(copy.addToRoom));
          add.setAttribute('aria-label', LANG === 'es' ? 'Añadir ' + entry.name + ' a la sala' : 'Add ' + entry.name + ' to room');
          add.onclick = () => addFurniture(entry.id, {browse: true});
          editPlacement = document.createElement('button');
          editPlacement.type = 'button';
          editPlacement.className = 'recall-cancel';
          editPlacement.textContent = copy.editPlacement;
          editPlacement.setAttribute('aria-label', copy.editPlacement + ' · ' + entry.name);
          editPlacement.onclick = () => chooseItem(editPlacement.dataset.instance, true);
          row.append(button, add, editPlacement);
        } else row.append(button);
        list.append(row);
        const terms = [entry.name, entry.id, entry.category, entry.archetype, group, ...(entry.tags ?? [])];
        const index = normal(terms.filter((term) => typeof term === 'string').join(' '));
        return { id, kind: rowKind, row, button, badge, index, group, category, catalogId, editPlacement };
      }

      const rows = [...items.values()].sort((a, b) => a.name.localeCompare(b.name))
        .map((entry) => makeRow(entry.id, entry, isSurface(entry.id) ? 'surfaces' : 'objects',
          replay.groupFor?.(entry.id) ?? ''));
      for (const [id, entry] of library) rows.push(makeRow(id, entry, 'library'));
      const placedRows = new Map();

      function allRows() {
        for (const [id, current] of placedRows) {
          if (draft.placements.get(id)?.catalogId === current.catalogId) continue;
          current.row.remove();
          placedRows.delete(id);
        }
        for (const [id, { catalogId }] of draft.placements) {
          if (!placedRows.has(id)) {
            placedRows.set(id, makeRow(id, pieces.get(catalogId), 'objects', replay.groupFor?.(id) ?? '', catalogId));
          }
        }
        return [...rows, ...placedRows.values()];
      }

      function inKind(item) {
        return kind === 'furniture' ? item.kind === 'objects' && !item.catalogId : kind === item.kind;
      }

      function paintList() {
        const terms = normal(search.value).trim().split(/\s+/);
        const browseCatalog = kind === 'furniture' || kind === 'library';
        // A nearby drop can be outside the current view. Jump straight to
        // the last visible copy, keeping Add available for repeated pieces.
        const latest = new Map();
        if (kind === 'library') {
          for (const [id, placed] of draft.placements) {
            if (!hidden.has(id)) latest.set(placed.catalogId, id);
          }
        }
        let found = false;
        for (const item of allRows()) {
          const { id, row, group, category, button, badge, index } = item;
          row.hidden = !inKind(item) || (!!room.value && (browseCatalog ? category : group) !== room.value)
            || !terms.every((term) => index.includes(term));
          if (id === selectedId) button.setAttribute('aria-current', 'true');
          else button.removeAttribute('aria-current');
          if (item.editPlacement) {
            const instance = latest.get(library.get(id).id);
            item.editPlacement.hidden = !instance;
            item.editPlacement.disabled = pending || walking || !!transform || emptying;
            item.editPlacement.dataset.instance = instance ?? '';
          }
          const decision = draft.decisions.get(id);
          const placed = draft.placements.get(id);
          if (placed && !hidden.has(id)) {
            badge.textContent = placed.at.map((value) => value.toFixed(2)).join(', ') + ' m';
          } else {
            badge.textContent = kind === 'furniture' ? (availableToFurnish(id) ? copy.available : copy.inRoom)
              : decision === 'remove' ? copy.remove : hidden.has(id) ? copy.hidden
              : decision === 'keep' ? copy.keep : patchesFor(id).some((patch) => draft.finishes.has(patch)) ? copy.editedFinish : '';
          }
          badge.hidden = !badge.textContent;
          found ||= !row.hidden;
        }
        noMatch.hidden = found;
      }

      paintTransform = () => {
        const { move, rotation: degrees } = draft.transformFor(selectedId);
        const limits = draft.placements.has(selectedId) ? bounds : offsetsLimit;
        for (const [i, input] of offsets.entries()) {
          input.min = String(limits[i][0]);
          input.max = String(limits[i][1]);
          input.value = String(move[i]);
        }
        rotation.value = String(degrees);
      };

      function paintFinish() {
        const patches = patchesFor(selectedId);
        if (!patches.length) return;
        const values = (field) => new Set(patches.map((id) => draft.finishes.get(id)?.[field]));
        const tints = values('tint');
        const photos = values('textureFrom');
        const [firstTint] = tints;
        const [firstPhoto] = photos;
        tint.value = tints.size === 1 ? firstTint ?? neutralTint : neutralTint;
        texture.replaceChildren(new Option(copy.originalTexture, ''));
        let mixedOption;
        if (photos.size > 1) {
          mixedOption = new Option(copy.mixedFinishes);
          mixedOption.disabled = true;
          texture.add(mixedOption);
        }
        for (const donor of surfaces.values()) {
          const count = patches.filter((id) => draft.compatible(id, donor.id)).length;
          if (count) texture.add(new Option(count === patches.length ? donor.name
            : `${donor.name} · ${count}/${patches.length}`, donor.id));
        }
        if (mixedOption) mixedOption.selected = true;
        else texture.value = firstPhoto ?? '';
        surfaceSummary.textContent = surfaceGroups.has(selectedId)
          ? [copy.patchCount(patches.length), tints.size > 1 || photos.size > 1 ? copy.mixedFinishes : ''].filter(Boolean).join(' · ')
          : '';
      }

      paintInspector = () => {
        const entry = itemFor(selectedId);
        inspector.hidden = !entry;
        main.classList.toggle('has-selection', !!entry);
        if (!entry) return;
        title.textContent = entry.name;
        const surface = isSurface(selectedId);
        const browseCatalog = kind === 'furniture' || kind === 'library';
        get('[data-properties="object"]').hidden = surface || browseCatalog;
        get('[data-properties="surface"]').hidden = !surface;
        get('[data-properties="furniture"]').hidden = !browseCatalog;
        if (browseCatalog) {
          description.textContent = [entry.description, entry.provenance?.credit].filter(Boolean).join(' · ');
          furnishButton.textContent = kind === 'library' || availableToFurnish(selectedId) ? copy.addToRoom : copy.editPlacement;
        } else if (surface) paintFinish();
        else {
          const placed = draft.placements.has(selectedId);
          treatmentField.hidden = resetPosition.hidden = placed;
          placementActions.hidden = !placed;
          positionLabel.textContent = placed ? copy.furniturePosition : copy.position;
          if (!placed) treatment.value = draft.decisions.get(selectedId);
          paintTransform();
        }
      };

      function paintKind() {
        for (const button of kindButtons) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
        const browseCatalog = kind === 'furniture' || kind === 'library';
        const groupKey = browseCatalog ? 'category' : 'group';
        searchName.textContent = {
          objects: copy.find, surfaces: copy.findSurfaces, furniture: copy.findFurniture, library: copy.findLibrary,
        }[kind];
        filterName.textContent = browseCatalog ? copy.category : copy.room;
        const groups = [...new Set(allRows().filter((row) => inKind(row) && row[groupKey])
          .map((row) => row[groupKey]))].sort((a, b) => a.localeCompare(b));
        room.replaceChildren(new Option(browseCatalog ? copy.allCategories : copy.allRooms, ''));
        for (const group of groups) room.add(new Option(group, group));
        roomField.hidden = groups.length < 2;
      }

      function paintArrangementActions() {
        loadArrangement.disabled = !ready || !!transform || emptying || !arrangements.value;
        deleteArrangement.disabled = !!transform || emptying || !arrangements.value;
        saveForm.querySelector('button').disabled = !ready || view !== 'restored' || !!transform || emptying;
      }

      paintArrangements = (selection = arrangements.value) => {
        const names = [...draft.arrangements().keys()].sort((a, b) => a.localeCompare(b));
        arrangements.replaceChildren(new Option(copy.chooseArrangement, ''));
        for (const name of names) arrangements.add(new Option(name, name));
        arrangements.value = names.includes(selection) ? selection : '';
        paintArrangementActions();
      };

      paintPanel = () => {
        workspace.setAttribute('aria-busy', String(pending || exporting));
        // Freeze the exported arrangement while materials are being encoded.
        for (const child of workspace.children) {
          if (!child.hasAttribute('data-model-export')) child.inert = exporting;
        }
        workspace.dataset.mode = view;
        workspace.dataset.kind = kind;
        level.value = tidyLevel;
        updateModeControls();
        compare.textContent = 'Scanned'; empty.textContent = 'Emptied';
        action('export').textContent = 'Download edit plan'; emptyRoomButton.textContent = 'Blank arrangement';
        for (const [button, state] of [[compare, 'original'], [tidied, 'tidied'], [restored, 'restored'],
          [empty, 'empty'], [refurnished, 'refurnished']]) {
          button.setAttribute('aria-pressed', String(view === state));
          button.disabled = !ready || !!transform || emptying;
        }
        const alreadyEmpty = view === 'restored' && !hidden.size && !draft.placements.size
          && [...draft.decisions.values()].every((choice) => choice === 'remove');
        furnishPlace.disabled = keepExisting.disabled = startEmpty.disabled = !ready || pending || !!transform || emptying;
        emptyRoomButton.disabled = !ready || pending || !!transform || emptying || (alreadyEmpty && !failed);
        play.textContent = failed ? copy.retry : copy.preview;
        play.disabled = pending || !!transform || emptying || (!ready && !failed);
        action('export').disabled = view !== 'restored' || !!transform || emptying;
        undoButton.disabled = !ready || !!transform || emptying || !(view === 'tidied' ? tidyHistory : history).length;
        hide.textContent = hidden.has(selectedId) ? copy.show : copy.hide;

        const editable = ready && view === 'restored' && !walking && !transform && !emptying;
        furnishButton.disabled = duplicate.disabled = removeFurniture.disabled = !editable || pending || film.open;
        const { move, rotation: degrees } = draft.transformFor(selectedId);
        const removed = draft.decisions.get(selectedId) === 'remove';
        tint.disabled = texture.disabled = !editable;
        treatment.disabled = !(editable || (ready && view === 'tidied' && !pending));
        if (view === 'tidied' && selectedId) treatment.value = tidyChoice(selectedId);
        position.disabled = hide.disabled = !editable || removed;
        resetPosition.disabled = !editable || !(move.some(Boolean) || degrees);
        resetFinish.disabled = !editable || !patchesFor(selectedId).some((id) => draft.finishes.has(id));
        paintArrangementActions();

        const message = emptying ? copy.emptyingRoom : pending && !ready ? copy.loading
          : failed ? editFeedback || copy.failed : view === 'original' ? copy.original : editFeedback;
        if (feedback.textContent !== message) feedback.textContent = message;
        const route = replay.routeStatus;
        const blocked = route?.blocked ?? [];
        walk.textContent = walking ? copy.stopWalking : copy.walk;
        walk.setAttribute('aria-pressed', String(walking));
        walk.disabled = !ready || !!transform || pending || emptying || (!walking && (!route?.available || !route.entryOpen));
        const routeMessage = !ready || failed || emptying ? '' : walkFailed ? copy.walkFailed
          : !route?.available ? copy.walkUnavailable : !route.entryOpen ? copy.entryBlocked
          : blocked.length ? `${copy.routesBlocked} · ${blocked.join(', ')}` : copy.routesClear;
        if (routeFeedback.textContent !== routeMessage) routeFeedback.textContent = routeMessage;
        paintList();
      };
      updateModeControls = () => {
        if (view === 'tidied' && kind !== 'objects') { kind = 'objects'; paintKind(); }
        get('[data-source-credit]').hidden = view !== 'original';
        get('[data-shell-info]').hidden = view !== 'empty';
        walk.hidden = get('#place-edit-route').hidden = view === 'original';
        feedback.hidden = view === 'original' && !failed && !pending;
        get('[data-tidy-level]').hidden = view !== 'tidied';
        get('[data-presets]').hidden = get('[data-model-export]').hidden = view !== 'restored';
        action('export-model').disabled = !ready || pending || exporting || failed || !!transform || emptying;
        get('.place-edit-main').hidden = !['restored','tidied'].includes(view);
        get('.place-edit-arrangements').hidden = view !== 'restored';
        kinds.hidden = view !== 'restored';
        for (const control of [emptyRoomButton, action('export')]) control.hidden = view !== 'restored';
        undoButton.hidden = !['restored','tidied'].includes(view);
        play.hidden = !['restored','tidied'].includes(view);
        paintInspector();
      };
      chooseItem = (id, focus, { preview = true, browseFurniture = false } = {}) => {
        if (emptying) return;
        const nextKind = library.has(id) ? 'library' : browseFurniture ? 'furniture' : isSurface(id) ? 'surfaces' : 'objects';
        if (nextKind !== kind) {
          kind = nextKind;
          search.value = '';
          paintKind();
        }
        if (focus) setWalking(false);
        selectedId = id;
        paintInspector();
        if (draft.placements.has(id) || library.has(id)) inspector.scrollIntoView({ block: 'start' });
        else panel.scrollTop = 0;
        if (focus) title.focus({ preventScroll: true });
        if (preview) void present({ focus: focus && !browseFurniture && !library.has(id) });
      };

      function browse(next) {
        kind = next;
        if (kind === 'library') onLibrary();
        selectedId = null;
        search.value = '';
        paintKind();
        paintInspector();
      }

      kinds.addEventListener('click', (event) => {
        const next = event.target.closest('button[data-kind]')?.dataset.kind;
        if (!next || next === kind || transform || emptying) return;
        browse(next);
        void present();
      });
      async function furnish(clear) {
        if (clear && !await emptyRoom()) return;
        showOptions(false);
        setWalking(false);
        // The library belongs to the editable arrangement, even from the Emptied preview.
        if (view !== 'restored') {
          view = 'restored';
          onMode(view);
        }
        if (!clear) editFeedback = '';
        walkFailed = false;
        browse('library');
        if (clear) paintPanel();
        else void present();
        get('[data-kind="library"]').focus();
        search.scrollIntoView({ block: 'center' });
      }
      keepExisting.onclick = () => furnish(false);
      startEmpty.onclick = () => furnish(true);
      search.addEventListener('input', paintList);
      room.addEventListener('change', paintList);
      furnishButton.addEventListener('click', () => {
        const id = selectedId;
        if (furnishButton.disabled) return;
        const piece = library.get(id);
        if (piece) {
          addFurniture(piece.id);
          return;
        }
        if (kind !== 'furniture' || !draft.decisions.has(id)) return;
        if (!availableToFurnish(id)) {
          chooseItem(id, true);
          return;
        }
        edited(() => {
          draft.decisions.set(id, 'refine');
          hidden.delete(id);
        }, { focus: true });
      });
      duplicate.addEventListener('click', () => {
        const placed = draft.placements.get(selectedId);
        if (!duplicate.disabled && placed) addFurniture(placed.catalogId, { near: placed.at, rotation: placed.rotation });
      });
      removeFurniture.addEventListener('click', () => {
        if (removeFurniture.disabled || !draft.placements.has(selectedId)) return;
        edited(() => {
          draft.placements.delete(selectedId);
          hidden.delete(selectedId);
          selectedId = null;
        }, { message: copy.furnitureRemoved });
        get('[data-kind="objects"]').focus({ preventScroll: true });
      });
      action('back').addEventListener('click', () => {
        if (transform || emptying) return;
        const row = allRows().find(({ id }) => id === selectedId);
        selectedId = null;
        paintInspector();
        void present();
        if (row && !row.row.hidden) row.button.focus();
        else search.focus();
      });

      treatment.addEventListener('change', () => {
        if (view === 'tidied' && draft.decisions.has(selectedId)) {
          rememberTidy(); tidyDecisions.set(selectedId, treatment.value); void present();
        } else edited(() => draft.decisions.set(selectedId, treatment.value));
      });
      snap.addEventListener('change', () => { snapping = snap.checked; });
      const numeric = [...offsets, rotation];
      for (const input of numeric) {
        input.addEventListener('input', () => {
          const move = offsets.map(({ valueAsNumber }) => valueAsNumber);
          const degrees = rotation.valueAsNumber;
          if (!validPosition(selectedId, move) || !validRotation(degrees)) return;
          edited(() => draft.setTransform(selectedId, { move, rotation: degrees }), { repaint: false });
        });
        input.addEventListener('change', () => {
          const move = offsets.map(({ valueAsNumber }) => valueAsNumber);
          if (!validPosition(selectedId, move) || !validRotation(rotation.valueAsNumber)) paintTransform();
        });
      }
      function turnBy(delta) {
        const { move, rotation: degrees } = draft.transformFor(selectedId);
        const next = (degrees + delta + 540) % 360 - 180;
        edited(() => draft.setTransform(selectedId, { move, rotation: next }));
      }
      turnLeft.addEventListener('click', () => turnBy(15));
      turnRight.addEventListener('click', () => turnBy(-15));
      resetPosition.addEventListener('click', () => edited(() => draft.setTransform(selectedId, { move: [0, 0], rotation: 0 })));
      hide.addEventListener('click', () => edited(() => {
        if (hidden.has(selectedId)) hidden.delete(selectedId);
        else hidden.add(selectedId);
      }, { persist: false }));

      function editFinish(field, value) {
        edited(() => {
          for (const id of patchesFor(selectedId)) {
            if (field === 'textureFrom' && value && !draft.compatible(id, value)) continue;
            const finish = { ...draft.finishes.get(id) };
            if (value) finish[field] = value;
            else delete finish[field];
            if (Object.keys(finish).length) draft.finishes.set(id, finish);
            else draft.finishes.delete(id);
          }
        }, { repaint: field !== 'tint' });
        if (field === 'tint') {
          const patches = patchesFor(selectedId);
          if (surfaceGroups.has(selectedId)) {
            const photos = new Set(patches.map((id) => draft.finishes.get(id)?.textureFrom));
            surfaceSummary.textContent = [copy.patchCount(patches.length), photos.size > 1 ? copy.mixedFinishes : '']
              .filter(Boolean).join(' · ');
          }
        }
      }
      tint.addEventListener('input', () => editFinish('tint', tint.value === neutralTint ? '' : tint.value));
      texture.addEventListener('change', () => editFinish('textureFrom', texture.value));
      resetFinish.addEventListener('click', () => edited(() => {
        for (const id of patchesFor(selectedId)) draft.finishes.delete(id);
      }));

      arrangements.addEventListener('change', paintArrangementActions);
      saveForm.addEventListener('submit', (event) => {
        event.preventDefault();
        if (transform || emptying || !ready || view !== 'restored') return;
        const name = arrangementName.value.trim();
        if (!name || name.length > nameLimit) return;
        const saved = draft.arrangements();
        if ([...saved.keys()].some((current) => normal(current) === normal(name))) {
          arrangementFeedback.textContent = copy.arrangementDuplicate;
          return;
        }
        saved.set(name, draft.plan(true));
        if (!draft.saveArrangements(saved)) {
          arrangementFeedback.textContent = copy.arrangementUnavailable;
          return;
        }
        arrangementName.value = '';
        paintArrangements(name);
        arrangementFeedback.textContent = copy.arrangementSaved;
      });
      loadArrangement.addEventListener('click', () => {
        const saved = draft.arrangements().get(arrangements.value);
        if (!saved) {
          paintArrangements();
          return;
        }
        edited(() => restore({ plan: saved, hidden: [] }));
        chooseView('restored');
        arrangementFeedback.textContent = copy.arrangementLoaded;
      });
      deleteArrangement.addEventListener('click', () => {
        const saved = draft.arrangements();
        if (!saved.delete(arrangements.value)) {
          paintArrangements();
          return;
        }
        if (!draft.saveArrangements(saved)) {
          arrangementFeedback.textContent = copy.arrangementUnavailable;
          return;
        }
        paintArrangements();
        arrangementFeedback.textContent = copy.arrangementDeleted;
      });

      compare.addEventListener('click', () => chooseView('original'));
      tidied.addEventListener('click', () => chooseView('tidied'));
      restored.addEventListener('click', () => chooseView('restored'));
      empty.addEventListener('click', () => chooseView('empty'));
      refurnished.addEventListener('click', () => { if (demo) edited(() => restore({plan: demo, hidden: []})); });
      emptyRoomButton.addEventListener('click', () => { void emptyRoom(); });
      walk.addEventListener('click', () => { void toggleWalk(); });
      undoButton.addEventListener('click', undo);
      panel.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'z'
            && !event.target.closest('input, select, textarea, [contenteditable]') && undo()) event.preventDefault();
      });
      play.addEventListener('click', () => {
        if (failed) { editFeedback = ''; void present(); return; }
        setWalking(false);
        prepare();
        started = false;
        film.showModal();
        void present({ filmPreview: true });
      });
      action('export-model').addEventListener('click', async () => {
        if (view !== 'restored' || !ready || pending || exporting || failed || transform || emptying) return;
        exporting = true;
        const status = get('[data-export-status]');
        status.textContent = 'Preparing the textured room…';
        paintPanel();
        let url;
        try {
          const blob = await replay.exportModel(draft.plan());
          url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url; link.download = record.slug + '-edited.glb';
          document.body.append(link); link.click(); link.remove();
          status.textContent = 'GLB download started.';
        } catch {
          status.textContent = 'The model could not be exported. Reopen the room preview and try again.';
        } finally {
          if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
          exporting = false; paintPanel();
        }
      });
      action('export').addEventListener('click', () => {
        if (view !== 'restored' || transform || emptying) return;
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
      paintArrangements();
      paintPanel();
    },
  };

  return {
    app, chooseView,
    baseline() { return present(); },
    get view() { return view; },
    resumeWalk() {
      if (!ready || pending || exporting || transform || emptying || film.open) return false;
      if (view !== 'original' && (!replay.routeStatus?.entryOpen || replay.routeStatus.blocked?.length)) return false;
      setWalking(true); prepareWalk(); void present(); return true;
    },
    get active() { return film.open; },
    get editing() { return reviewOpen; },
    canSelectOnCanvas(id) { return !isSurface(id) || kind === 'surfaces'; },
    get snapping() { return snapping; },
    get walking() { return walking && !film.open; },
    undo,
    select(id) {
      if (!reviewOpen || film.open || walking || transform || emptying || !itemFor(id)) return false;
      chooseItem(id, false);
      return true;
    },
    beginTransform(id) {
      const absolute = draft.placements.has(id);
      const scanned = draft.decisions.has(id) && draft.decisions.get(id) !== 'remove';
      if (!reviewOpen || !ready || pending || exporting || film.open || transform || emptying || walking || view !== 'restored'
          || (!absolute && !scanned) || hidden.has(id)) return null;
      const initial = draft.transformFor(id);
      transform = { id, before: snapshot(), initial };
      document.body.setAttribute('data-place-transforming', '');
      chooseItem(id, false, { preview: false });
      paintPanel();
      return { ...initial, ...(absolute ? { absolute: true, limits: bounds } : {}) };
    },
    updateTransform(id, { move, rotation }) {
      if (!transform || transform.id !== id || (move !== undefined && !validPosition(id, move))
          || (rotation !== undefined && !validRotation(rotation))) return false;
      const current = draft.transformFor(id);
      if ((!move || move.every((value, index) => value === current.move[index]))
          && (rotation === undefined || rotation === current.rotation)) return true;
      draft.setTransform(id, { move: move ?? current.move, rotation: rotation ?? current.rotation });
      paintTransform();
      if (transformFrame === null) {
        transformFrame = requestAnimationFrame(() => {
          transformFrame = null;
          if (transform) void present({ checkRoutes: false });
        });
      }
      return true;
    },
    endTransform({ cancel = false } = {}) {
      if (!clearTransform(cancel)) return false;
      paintInspector();
      void present();
      return true;
    },
  };
}
