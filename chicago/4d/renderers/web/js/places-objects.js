/** The visible, searchable furnishings in a single Places visit. */
import * as THREE from 'three';
import { normal } from './destinations.js';
import { LANG } from './strings/index.js';

const INSPECTION_DISTANCE_M = 4.5;

const copy = LANG === 'es' ? {
  goTo: 'Ir a', find: 'Buscar objetos', empty: 'Ocultar todos los objetos', restoreAll: 'Restaurar todo',
  allHidden: 'Todos los objetos del catálogo están ocultos.',
  noMatch: 'No hay objetos que coincidan con tu búsqueda.', shown: 'Visible', hidden: 'Oculto', removed: 'Retirado',
  hide: 'Ocultar', show: 'Mostrar', remove: 'Retirar', restore: 'Restaurar', close: 'Cerrar',
  blocked: 'Aléjate de los muebles o vuelve a la entrada e inténtalo de nuevo.',
  unreachable: 'No hay un punto accesible cerca de este objeto.',
} : {
  goTo: 'Go To', find: 'Find objects', empty: 'Hide all objects', restoreAll: 'Restore all',
  allHidden: 'All cataloged objects are hidden.',
  noMatch: 'No objects match your search.', shown: 'Shown', hidden: 'Hidden', removed: 'Removed',
  hide: 'Hide', show: 'Show', remove: 'Remove', restore: 'Restore', close: 'Close',
  blocked: 'Move clear of the furnishings or return to the entry, then try again.',
  unreachable: 'No reachable spot near this object.',
};

export function inspectObjects(entries, model, camera, { slug, prepare, inspected, applyVisibility, goTo }) {
  if (!entries?.length) return null;
  const objects = new Map(entries.map((entry) => [entry.id, { entry, nodes: [] }]));
  const storageKey = `chicago4d.places.objects.v1.${slug}`;
  function indexModel(root) {
    model = root;
    for (const object of objects.values()) object.nodes = [];
    model.traverse((node) => {
      objects.get(node.userData.placeObject)?.nodes.push({ node, visible: node.visible });
    });
    for (const [id, object] of objects) if (!object.nodes.length) throw new Error('Missing place object ' + id);
  }
  indexModel(model);

  const dialog = document.createElement('dialog');
  dialog.id = 'place-object-card';
  dialog.className = 'recall-card';
  dialog.setAttribute('aria-labelledby', 'place-object-name');
  dialog.setAttribute('aria-describedby', 'place-object-description');
  dialog.innerHTML = `<h2 class="recall-title" id="place-object-name"></h2>
    <p class="recall-body" id="place-object-description"></p>
    <p class="place-object-status" role="status"></p>
    <form method="dialog" class="recall-actions">
      <button type="button" class="recall-cancel" data-action="go-to"></button>
      <button type="button" class="recall-cancel" data-action="visibility"></button>
      <button type="button" class="recall-cancel" data-action="remove"></button>
      <button class="recall-cancel" data-action="close" autofocus></button>
    </form>`;
  document.body.append(dialog);
  const name = dialog.querySelector('#place-object-name');
  const description = dialog.querySelector('#place-object-description');
  const status = dialog.querySelector('[role="status"]');
  const action = (key) => dialog.querySelector(`[data-action="${key}"]`);
  const position = action('go-to');
  const visibility = action('visibility');
  const remove = action('remove');
  position.textContent = copy.goTo;
  remove.textContent = copy.remove;
  action('close').textContent = copy.close;

  const ray = new THREE.Raycaster();
  const center = new THREE.Vector2();
  const origin = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const meshes = [];
  const visibleByObject = new Map();

  function entryAt(node) {
    for (; node; node = node.parent) {
      const entry = objects.get(node.userData.placeObject)?.entry;
      if (entry) return entry;
    }
    return null;
  }

  const refreshRayTargets = () => {
    meshes.length = 0;
    visibleByObject.clear();
    model.traverseVisible((node) => {
      if (!node.isMesh) return;
      meshes.push(node);
      const entry = entryAt(node);
      if (!entry) return;
      if (!visibleByObject.has(entry.id)) visibleByObject.set(entry.id, []);
      visibleByObject.get(entry.id).push(node);
    });
  };
  refreshRayTargets();

  let overrides = new Map();
  let selected;
  let refreshList = () => {};
  const stateOf = (id) => overrides.get(id) ?? 'shown';
  const paintCard = () => {
    const state = stateOf(selected.id);
    status.textContent = copy[state];
    visibility.textContent = { shown: copy.hide, hidden: copy.show, removed: copy.restore }[state];
    remove.disabled = state === 'removed';
  };

  function setOverrides(next) {
    if (!applyVisibility(next.keys())) return false;
    overrides = next;
    for (const [id, { nodes }] of objects) {
      for (const { node, visible } of nodes) node.visible = visible && !next.has(id);
    }
    refreshRayTargets();
    refreshList();
    try {
      if (next.size) localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(next)));
      else localStorage.removeItem(storageKey);
    } catch { /* The current visit can still be edited with storage unavailable. */ }
    return true;
  }

  let saved = [];
  try { saved = Object.entries(JSON.parse(localStorage.getItem(storageKey)) ?? {}); } catch { /* Start furnished. */ }
  const fromStorage = new Map(saved.filter(([id, state]) => objects.has(id) && (state === 'hidden' || state === 'removed')));
  if (fromStorage.size) setOverrides(fromStorage);

  function changeSelected(state) {
    const next = new Map(overrides);
    if (state === 'shown') next.delete(selected.id);
    else next.set(selected.id, state);
    if (setOverrides(next)) paintCard();
    else status.textContent = `${copy[stateOf(selected.id)]}. ${copy.blocked}`;
  }

  visibility.addEventListener('click', () => changeSelected(overrides.has(selected.id) ? 'shown' : 'hidden'));
  remove.addEventListener('click', () => {
    changeSelected('removed');
    if (remove.disabled) visibility.focus();
  });
  position.addEventListener('click', () => {
    if (goTo(selected, dialog)) return;
    status.textContent = `${copy[stateOf(selected.id)]}. ${copy.unreachable}`;
  });

  function show(entry) {
    prepare();
    selected = entry;
    name.textContent = entry.name;
    description.textContent = entry.description;
    paintCard();
    dialog.showModal();
    inspected();
  }

  function open(point) {
    refreshRayTargets();
    camera.updateMatrixWorld();
    ray.far = INSPECTION_DISTANCE_M;
    ray.setFromCamera(point || center, camera);
    const [hit] = ray.intersectObjects(meshes, false);
    const entry = entryAt(hit?.object);
    if (!entry) return false;
    show(entry);
    return true;
  }

  function canSee(id, from, to) {
    const target = visibleByObject.get(id);
    if (!target?.length) return false;
    origin.set(from[0], from[2], -from[1]);
    direction.set(to[0], to[2], -to[1]).sub(origin).normalize();
    ray.set(origin, direction);
    ray.far = INSPECTION_DISTANCE_M;
    const [surface] = ray.intersectObjects(target, false);
    if (!surface) return false;
    // Only geometry in front of the visible target surface can occlude it.
    ray.far = surface.distance + 0.0001;
    const [first] = ray.intersectObjects(meshes, false);
    return entryAt(first?.object)?.id === id;
  }

  const app = {
    id: 'place-objects', label: copy.goTo, code: copy.goTo, order: 10, shown: prepare,
    icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>',
    mount(panel) {
      panel.innerHTML = `<label class="place-object-find"><span></span><input type="search" autocomplete="off"></label>
        <div class="place-object-bulk recall-actions"><button type="button" class="recall-cancel" data-action="empty"></button>
          <button type="button" class="recall-cancel" data-action="restore-all"></button></div>
        <p class="place-object-status" role="status"></p>
        <ul class="place-object-results" role="list"></ul>`;
      const search = panel.querySelector('input');
      panel.querySelector('label span').textContent = copy.find;
      const bulkEmpty = panel.querySelector('[data-action="empty"]');
      bulkEmpty.textContent = copy.empty;
      const bulkRestore = panel.querySelector('[data-action="restore-all"]');
      bulkRestore.textContent = copy.restoreAll;
      const feedback = panel.querySelector('[role="status"]');
      const list = panel.querySelector('ul');
      const rows = [...entries].sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
        const row = document.createElement('li');
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'nav-choice';
        const title = document.createElement('strong');
        title.textContent = entry.name;
        const detail = document.createElement('span');
        item.setAttribute('aria-label', entry.name);
        detail.id = `place-object-state-${entry.id}`;
        item.setAttribute('aria-describedby', detail.id);
        item.append(title, detail);
        item.addEventListener('click', () => show(entry));
        row.append(item);
        list.append(row);
        const tags = Array.isArray(entry.tags) ? entry.tags : [];
        const terms = [entry.name, entry.id, entry.category, entry.archetype, ...tags];
        const index = normal(terms.filter((term) => typeof term === 'string').join(' '));
        return { entry, row, detail, index };
      });

      refreshList = () => {
        const terms = normal(search.value).trim().split(/\s+/);
        let found = false;
        for (const { entry, row, detail, index } of rows) {
          row.hidden = !terms.every((term) => index.includes(term));
          found ||= !row.hidden;
          detail.textContent = copy[stateOf(entry.id)];
        }
        feedback.textContent = !found ? copy.noMatch : overrides.size === entries.length ? copy.allHidden : '';
        bulkEmpty.setAttribute('aria-disabled', String(overrides.size === entries.length));
        bulkRestore.setAttribute('aria-disabled', String(!overrides.size));
      };
      search.addEventListener('input', refreshList);
      bulkEmpty.addEventListener('click', () => {
        if (overrides.size === entries.length) return;
        const next = new Map(entries.map(({ id }) => [id, overrides.get(id) ?? 'hidden']));
        if (!setOverrides(next)) feedback.textContent = copy.blocked;
      });
      bulkRestore.addEventListener('click', () => {
        if (overrides.size && !setOverrides(new Map())) feedback.textContent = copy.blocked;
      });
      refreshList();
    },
  };

  return { app, open, canSee,
    useScannedModel(root) {
      if (root !== model) indexModel(root);
      refreshRayTargets();
    },
    get hiddenIds() { return [...overrides.keys()]; },
    get active() { return dialog.open; } };
}
