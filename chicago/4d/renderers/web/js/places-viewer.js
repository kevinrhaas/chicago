/** Walk a scanned interior through the shared Chicago 4D account, HUD and input shell. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { placeRecord, walkGrid } from './places.js';
import { inspectObjects } from './places-objects.js';
import { createCleanupEditor } from './places-cleanup-editor.js';
import { createCleanupView } from './places-cleanup-view.js';
import { signInGate, showAccount } from './sign-in.js';
import { SIGN_IN } from './sign-in-config.js';
import { showSavedData } from './student-data.js';
import { cloudSaveFor, startCloudSave, cloudSaveLine } from './cloud-save.js';
import { fieldNotebook } from './field-notebook.js';
import { metFound } from './met-found.js';
import { createHud } from './hud.js';
import { createDestinations } from './destinations.js';
import { createNavigator } from './navigator.js';
import { setPageTitle } from './a11y-announce.js';
import { createNavigation } from './navigation.js';
import { install as installDrawerHost, sectionScreen } from './apps/drawer-host.js';
import guideApp from './apps/guide.js';
import moveApp from './apps/move.js';
import settingsApp from './apps/settings.js';
import { createWalker, WALK } from './walker.js';
import { PACES, paceSpeed } from './travel-settings.js';
import { resolveAntialias } from './graphics-settings.js';
import { isSoftwareRenderer } from './device-profile.js';
import { initKTX2, registerKTX2 } from './ktx2.js';
import { createIntent, createBackendSwitch } from './controls/intent.js';
import { createPointerLockBackend, isTyping } from './controls/pointerlock.js';
import { createTouchBackend, prefersTouch } from './controls/touch.js';
import { createGamepadBackend } from './controls/gamepad.js';
import { controller } from './controls/controller-profile.js';
import { mountControllerSetup, mountControllerHud } from './controls/controller-ui.js';
import { LANG } from './strings/index.js';

const $ = (id) => document.getElementById(id);
const title = $('gate-title');
const status = $('gate-sub');
const gate = $('gate');
const enter = $('gate-btn');
const places = $('gate-observatory');
const canvas = $('view');
canvas.tabIndex = -1;
const params = new URLSearchParams(location.search);
const config = document.querySelector('meta[name="c4d-place"]');
const coarse = prefersTouch();
const api = window.__chicago4d = { ready: false };

const intent = createIntent();
const backends = createBackendSwitch(intent);
let started = false;
let time = performance.now();
let draw = () => {};
let panelOpen = () => false;
const gamepad = createGamepadBackend({
  intent, backends, lookSpeed: () => api.hud?.settings.lookSpeed,
  gateOpen: () => !started, menuOpen: () => panelOpen(),
  signature: () => [started, panelOpen(), api.navigator?.detent, api.navigator?.app, gate.dataset.signin].join('|'),
  say: (message) => api.hud?.say(message),
});
mountControllerSetup(document.querySelector('[data-controller-setup]'));
mountControllerHud(document);
requestAnimationFrame(function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - time) / 1000);
  time = now;
  gamepad.poll(dt);
  draw(dt);
});

function loading(message, fraction = null) {
  status.textContent = message;
  status.hidden = false;
  const bar = $('gate-bar');
  bar.hidden = fraction === null;
  if (fraction !== null) {
    const percent = Math.round(fraction * 100);
    bar.setAttribute('aria-valuenow', String(percent));
    bar.firstElementChild.style.width = percent + '%';
  }
}

async function account() {
  const signIn = await signInGate({ gate });
  const projectId = SIGN_IN.firebase?.projectId;
  const user = signIn.account;
  api.signIn = signIn;
  showAccount(document, user);
  showSavedData(document, user, {
    projectId,
    after: async () => { try { await user.signOut(); } catch { /* already signed out */ } setTimeout(() => location.reload(), 2500); },
  });
  if (!cloudSaveFor(user, SIGN_IN)) return;
  const line = $('s-cloud-save');
  api.cloudSave = startCloudSave({
    account: user, projectId, sources: [fieldNotebook, metFound],
    onStatus: (value) => { line.hidden = false; line.textContent = cloudSaveLine(value); },
  });
  await Promise.race([api.cloudSave.ready.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
}

async function loadReviewModel(loader, file, url, repositoryBase, parts) {
  if (!repositoryBase) return (await loader.loadAsync(new URL(file, url).href)).scene;
  const buffers = await Promise.all(Array.from({ length: parts.count }, async (_, i) => {
    const name = file + '.part-' + String(i).padStart(2, '0');
    const response = await fetch(new URL(name, repositoryBase));
    if (!response.ok) throw new Error('The original scan part could not be opened: ' + name);
    return new Uint8Array(await response.arrayBuffer());
  }));
  if (buffers.reduce((sum, buffer) => sum + buffer.byteLength, 0) !== parts.bytes) {
    throw new Error('Original scan parts do not match the review package length');
  }
  const model = new Uint8Array(parts.bytes);
  let offset = 0;
  for (const buffer of buffers) {
    model.set(buffer, offset);
    offset += buffer.byteLength;
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', model));
  const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== parts.sha256) throw new Error('Original scan parts do not match the review package checksum');
  return (await loader.parseAsync(model.buffer, repositoryBase)).scene;
}

async function boot() {
  await account();
  loading('Reading the place…');
  const url = new URL(config.content, document.baseURI);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Place record returned HTTP ' + response.status);
  const record = placeRecord(await response.json(), config.dataset.slug);
  const terrain = walkGrid(record.walk, { spawn: record.spawn });
  const scene = { id: record.title, layers: [],
    anchors: [{ id: 'entry', label: 'Entrance', ...record.spawn }] };
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 250);
  const walker = createWalker({ camera, terrain, spawn: record.spawn });
  const snapBack = () => { intent.clear(); walker.teleport(record.spawn); };
  const pose = () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg });
  const where = { at: () => ({ place: record.title }) };
  let renderer;
  let dirty = true;
  let software = false;
  let navigatorUi;
  let navigation;
  const qualityAuto = coarse ? 1 : 1.5;
  const resize = () => {
    if (!renderer) return;
    dirty = true;
    const size = Math.min(Number(hud.settings.quality) || qualityAuto, devicePixelRatio || 1, software ? 0.75 : Infinity);
    renderer.setPixelRatio(size);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };

  const applyPace = () => {
    const pace = PACES[hud.moveMode];
    WALK.speed = paceSpeed(pace, hud.settings);
    WALK.sprintSpeed = Math.min(WALK.speed * (pace.sprintFactor ?? 1), pace.maxSpeed);
    WALK.eyeHeight = Number(hud.settings.eyeHeight) || 1.68;
    walker.resettle();
  };
  const settingsChanged = (key, value) => {
    dirty = true;
    if (key === 'quality') resize();
    if (key === 'fov') { camera.fov = value; camera.updateProjectionMatrix(); }
    if (key === 'brightness') renderer.toneMappingExposure = 2 ** value;
    if (key === 'compass') navigation.setCompassVisible(value);
    if (key === 'overviewMap') navigation.setMapVisible(value);
    if (key === 'units') navigation.setUnits(value);
    if (key === 'speed' || key === 'runSpeed' || key === 'pace' || key === 'eyeHeight') applyPace();
    if (key === 'detail' || key === 'graphicsAuto') hud.say('Texture detail applies the next time you open this place.');
  };
  const hud = createHud({
    root: $('hud'), scene, destinations: createDestinations({ scene }), visitor: pose, isTouch: coarse, indoor: true,
    resolvedDetail: coarse ? 'light' : 'full', resolvedQuality: qualityAuto,
    onSetting: settingsChanged, onShowGuide: () => navigatorUi.select('guide'),
    onGoTo: snapBack,
  });
  $('s-detail').closest('label').querySelector('span').textContent = 'Texture detail';
  $('set-tab-research').hidden = true;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: resolveAntialias(hud.settings, true, params) });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.LinearToneMapping;
  renderer.setClearColor(0x16150f);
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  software = isSoftwareRenderer(gpu);
  const lowDetail = hud.settings.detail === 'light' || hud.settings.detail === 'balanced'
    || (coarse && hud.settings.detail !== 'full') || software
    || params.get('textures') === 'compatible';
  const compressed = record.browserCompression === 'ktx2' && !lowDetail && initKTX2(renderer);
  compressed?.setWorkerLimit?.(2);
  const floorPlan = record.walk.shell_mm ? { ...record.walk, floor_mm: record.walk.shell_mm } : record.walk;
  navigation = createNavigation({ root: $('hud'), floorPlan, where });
  navigation.setStreetVisible(false);
  for (const key of ['fov', 'brightness', 'units', 'compass', 'overviewMap']) settingsChanged(key, hud.settings[key]);
  addEventListener('resize', resize);
  resize();
  applyPace();
  snapBack();

  hud.omitTabs(['evidence', 'people', 'businesses']);
  const help = { ...guideApp, load: () => sectionScreen('guide') };
  const apps = [{ id: 'home', label: 'Home', code: 'HOME', order: 0, panel: 'nav-home' }, moveApp, help, settingsApp];
  navigatorUi = createNavigator({
    root: $('navigator'), scene, pose, where, move: () => ({ pace: hud.moveMode }),
    units: () => hud.settings.units, keysActive: () => started, escFree: () => !panelOpen(),
    apps,
    context: () => ({ api, scene, coarse, controls: backends.name }),
  });
  navigatorUi.onChange(({ app, level }) => {
    const screen = level ? apps.find((item) => item.id === app)?.label : '';
    setPageTitle({ year: record.title, screen });
  });
  installDrawerHost({ hud, navigator: navigatorUi, openGoTo: () => {
    if (navigatorUi.has('place-objects')) navigatorUi.select('place-objects', { focus: true });
    else snapBack();
  } });
  $('place-reset').addEventListener('click', () => { snapBack(); navigatorUi.dock(); });
  const allPlaces = $('place-all');
  const exit = $('place-exit');
  if (LANG === 'es') {
    $('place-exit-title').textContent = '¿Salir de este lugar?';
    $('place-exit-body').textContent = `Dejarás atrás tu posición en ${record.title}.`;
    $('place-exit-stay').textContent = 'Quedarme aquí';
    $('place-exit-go').textContent = 'Todos los lugares';
  } else {
    $('place-exit-body').textContent = `Your position in ${record.title} will be left behind.`;
  }
  allPlaces.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (exit.open) return;
    intent.clear();
    exit.returnValue = '';
    exit.showModal();
  });
  exit.addEventListener('close', () => {
    if (exit.returnValue === 'leave') location.assign(allPlaces.href);
  });
  $('year-badge').addEventListener('click', () => navigatorUi.select('home'));
  $('year-badge').setAttribute('aria-label', 'Open the Navigator');
  $('year-badge').setAttribute('aria-controls', 'navigator');
  panelOpen = () => exit.open || hud.panelOpen() || navigatorUi.level > 0 || navigation.fullOpen;
  Object.assign(api, { record, walker, intent, hud, navigator: navigatorUi, navigation, gamepad });

  const mouse = createPointerLockBackend({
    intent, domElement: canvas, dragLook: params.get('look') === 'drag',
    lookSpeed: () => hud.settings.lookSpeed, onLockChange: (locked) => hud.setLocked(locked),
  });
  const touch = createTouchBackend({
    intent, domElement: canvas, lookSpeed: () => hud.settings.lookSpeed,
    snapTurn: () => hud.settings.snapTurn, onViewport: resize,
    ui: { layer: $('touch-layer'), stick: $('stick'), knob: $('stick-knob') },
  });
  let inspection;
  let cleanup;
  let cleanupEditor;
  const appPanelOpen = panelOpen;
  panelOpen = () => !!inspection?.active || !!cleanup?.active || !!cleanupEditor?.active || appPanelOpen();
  canvas.addEventListener('pointerdown', (event) => {
    if (!started || panelOpen()) return;
    if (event.pointerType === 'touch') backends.activate(touch);
    else if (event.pointerType === 'mouse') backends.activate(mouse);
  }, { capture: true });
  canvas.addEventListener('click', (event) => {
    if (!started || panelOpen() || backends.active !== mouse || mouse.isLocked || mouse.dragged) return;
    const rect = canvas.getBoundingClientRect();
    const point = { x: (event.clientX - rect.left) * 2 / rect.width - 1,
      y: 1 - (event.clientY - rect.top) * 2 / rect.height };
    if (!inspection?.open(point)) mouse.lock();
  });
  canvas.addEventListener('webglcontextlost', () => {
    started = false;
    cleanup?.exit();
    backends.activate(null);
    hud.setPanel(false);
    $('hud').hidden = true;
    gate.hidden = false;
    title.textContent = 'The graphics connection was lost';
    loading('Try reopening with the smaller textures.');
    enter.textContent = 'Reopen';
    enter.disabled = false;
    enter.onclick = () => {
      const retry = new URL(location.href);
      retry.searchParams.set('textures', 'compatible');
      location.replace(retry.href);
    };
  });
  addEventListener('keydown', (event) => {
    if (started && event.code === 'KeyK' && !event.repeat && !event.altKey && !event.metaKey
        && !event.ctrlKey && !isTyping(event.target)) controller.set('help', !controller.prefs.help);
  });

  loading('Loading the scan…', 0);
  let modelFile = compressed ? record.model : record.mobileModel;
  const loader = new GLTFLoader();
  if (record.geometryCompression === 'meshopt') {
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  if (compressed) registerKTX2(loader);
  const load = (file) => loader.loadAsync(new URL(file, url).href, ({ loaded, total }) => {
    if (total > 0) loading('Loading the scan…', Math.min(1, loaded / total));
  });
  const gltf = await load(modelFile).catch((error) => {
    if (modelFile === record.mobileModel) throw error;
    console.warn('[Chicago 4D Places] Using the compatible texture package', error);
    modelFile = record.mobileModel;
    return load(modelFile);
  });
  if (gl.isContextLost()) return;
  world.add(gltf.scene);
  inspection = inspectObjects(record.objects, gltf.scene, camera, {
    slug: record.slug,
    prepare() {
      intent.clear();
      if (document.pointerLockElement) document.exitPointerLock();
    },
    inspected() { api.inspectCount = (api.inspectCount ?? 0) + 1; },
    applyVisibility(hiddenIds) {
      if (!terrain.applyObjectVisibility(hiddenIds, walker.enu)) return false;
      walker.resettle();
      dirty = true;
      return true;
    },
    goTo(entry, card) {
      const target = terrain.approachObject(entry, walker.enu, WALK.eyeHeight,
        (from, to) => inspection.canSee(entry.id, from, to));
      if (!target) return false;
      card.close();
      navigatorUi.dock();
      intent.clear();
      walker.teleport(target);
      canvas.focus({ preventScroll: true });
      hud.say(entry.name);
      return true;
    },
  });
  if (inspection) {
    apps.push(inspection.app);
    navigatorUi.register(inspection.app);
  }
  cleanup = createCleanupView({ record, refinedScene: gltf.scene, world,
    loadOriginal: (file) => loadReviewModel(loader, file, url, config.dataset.reviewBase, record.cleanupReview.parts),
    capturePose: () => ({ local_e: walker.state.e, local_n: walker.state.n,
      yaw_deg: walker.bearingDeg, pitch_deg: walker.state.pitch * 180 / Math.PI }),
    restorePose: (saved) => walker.teleport(saved),
    showEntry: snapBack,
    showObject(entry) {
      const target = terrain.approachObject(entry, walker.enu, WALK.eyeHeight);
      if (target) walker.teleport(target);
    },
    redraw() { dirty = true; },
  });
  if (cleanup) {
    cleanupEditor = createCleanupEditor({ record, replay: cleanup, prepare() {
      intent.clear();
      if (document.pointerLockElement) document.exitPointerLock();
    } });
    apps.push(cleanupEditor.app);
    navigatorUi.register(cleanupEditor.app);
    const ray = new THREE.Raycaster();
    const point = new THREE.Vector2();
    let click;
    canvas.addEventListener('pointerdown', (event) => {
      if (cleanup.active && event.isPrimary && event.button === 0) {
        click = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    });
    canvas.addEventListener('pointercancel', () => { click = null; });
    canvas.addEventListener('pointerup', (event) => {
      const down = click;
      click = null;
      if (!down || down.id !== event.pointerId || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return;
      const rect = canvas.getBoundingClientRect();
      point.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      camera.updateMatrixWorld();
      ray.setFromCamera(point, camera);
      const id = cleanup.pick((meshes) => ray.intersectObjects(meshes, false)[0]?.object);
      if (id) cleanupEditor.select(id);
    });
  }
  renderer.render(world, camera);
  if (gl.isContextLost()) return;
  api.ready = true;
  api.modelFile = modelFile;
  api.renderer = renderer;
  setPageTitle({ year: record.title });
  enter.disabled = false;
  enter.textContent = 'Enter ' + record.title;
  loading('Scan by ' + record.source.credit);
  enter.onclick = () => {
    gate.hidden = true;
    hud.show();
    started = true;
    backends.activate(coarse ? touch : mouse);
    canvas.focus({ preventScroll: true });
    if (!coarse && !mouse.dragLook) mouse.lock();
    if (coarse) hud.say('Drag to look. Use the stick to walk.');
  };
  const lastPosition = camera.position.clone();
  const lastRotation = camera.quaternion.clone();
  let elapsed = 0;
  draw = (dt) => {
    if (!started) return;
    elapsed += dt;
    cleanup?.advance(dt);
    backends.active?.update(dt);
    const inspect = intent.takeInteract();
    if (!panelOpen() && inspect) inspection?.open(inspect.point);
    if (!panelOpen()) walker.update(dt, intent);
    else intent.clearLook();
    navigation.update(pose());
    navigatorUi.update();
    if (software && elapsed < 1 / 24) return;
    if (!dirty && camera.position.equals(lastPosition) && camera.quaternion.equals(lastRotation)) return;
    lastPosition.copy(camera.position);
    lastRotation.copy(camera.quaternion);
    dirty = false;
    elapsed = 0;
    renderer.render(world, camera);
  };
}

boot().catch((error) => {
  console.error('[Chicago 4D Places]', error);
  title.textContent = 'This place could not open';
  loading('Reload to try the scan again, or return to Places.');
  enter.disabled = false;
  enter.textContent = 'Try again';
  enter.onclick = () => location.reload();
  places.hidden = false;
});
