import { PLACES_WALK } from './travel-settings.js';
/** Walk a scanned interior through the shared Chicago 4D account, HUD and input shell. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { placeRecord, walkGrid } from './places.js';
import { inspectObjects } from './places-objects.js';
import { placeModes } from './places-modes.js';
import { createCleanupEditor } from './places-cleanup-editor.js';
import { createCleanupView } from './places-cleanup-view.js';
import { installPlaceDrag } from './places-drag.js';
import { createPlaceFurniture } from './places-furniture.js';
import { readFurnishedPlan, readFurnitureCatalog } from './places-furniture-data.js';
import { signInGate, showAccount, recordSignedInVisitor } from './sign-in.js';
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
import { BUTTON, controller } from './controls/controller-profile.js';
import { mountControllerSetup, mountControllerHud } from './controls/controller-ui.js';
import { createWindowMode } from './controls/window.js';
import { isStandaloneHeadset, vrScale } from './controls/xr-detect.js';
import { createTourOverlay } from './tour-overlay.js';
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
const headset = isStandaloneHeadset(navigator.userAgent);
const api = window.__chicago4d = { ready: false };

const intent = createIntent();
const backends = createBackendSwitch(intent);
let started = false;
let time = performance.now();
let draw = () => {};
let panelOpen = () => false;
let windowMode;
let xrMode;
const gamepad = createGamepadBackend({
  intent, backends, lookSpeed: () => api.hud?.settings.lookSpeed,
  gateOpen: () => !started, menuOpen: () => panelOpen(),
  paused: () => !!(windowMode?.on || xrMode?.presenting),
  signature: () => [started, panelOpen(), api.navigator?.detent, api.navigator?.app, gate.dataset.signin].join('|'),
  say: (message) => api.hud?.say(message),
});
mountControllerSetup(document.querySelector('[data-controller-setup]'));
mountControllerHud(document);
function frame(now) {
  const dt = Math.min(0.05, (now - time) / 1000);
  time = now;
  gamepad.poll(dt);
  draw(dt);
}
let flatFrame = requestAnimationFrame(function tick(now) {
  flatFrame = requestAnimationFrame(tick);
  frame(now);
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

function placesTour({ record, walker, navigatorUi, prepareWalk, say }) {
  const overlay = createTourOverlay({ onSkip: finish });
  const point = () => ({ ...walker.enu, yaw: walker.bearingDeg });
  const gamepad = () => backends.name === 'gamepad';
  const steps = [
    { task: 'Look around', say: () => gamepad() ? 'Turn with the right stick.'
      : coarse ? 'Drag the right side of the screen to look around.' : 'Click the scene and move your mouse to look around.',
    done: (start, here) => Math.abs((here.yaw - start.yaw + 540) % 360 - 180) >= 12 },
    { task: 'Walk', say: () => gamepad() ? 'Use the left stick to walk a short way.'
      : coarse ? 'Use the left thumb stick to take a few steps.' : 'Take a few steps with W, A, S, or D.',
    done: (start, here) => Math.hypot(here.e - start.e, here.n - start.n) >= 0.35 },
    ...(record.objects?.length ? [{ task: 'Inspect an object',
      say: () => gamepad() ? `Aim at a nearby object and press ${controller.label(BUTTON.A)}.`
        : coarse ? 'Tap a nearby object to read about it.' : 'Click a nearby object, or look at it and press E.',
      done: (start) => (api.inspectCount || 0) > start.inspectCount }] : []),
    { task: 'Open the Navigator', target: '#year-badge',
      say: () => gamepad() ? `Press ${controller.label(BUTTON.MENU)} for the Navigator.`
        : coarse ? 'Tap the place name to open the Navigator.' : 'Click the place name or press N for the Navigator.',
      done: () => navigatorUi.level > 0 },
  ];
  let step = -1;
  let start;
  let copy;
  function show(index) {
    step = index;
    start = { ...point(), inspectCount: api.inspectCount || 0 };
    paint();
  }
  function paint() {
    const lesson = steps[step];
    copy = lesson.say();
    overlay.paint({ step, n: step + 1, of: steps.length, task: lesson.task, bubble: copy,
      target: lesson.target, waiting: true });
  }
  function finish() { step = -1; overlay.paint(null); }
  return {
    start() {
      if (!prepareWalk()) return;
      navigatorUi.dock(); canvas.focus({ preventScroll: true }); show(0);
    },
    escape() { if (step >= 0) finish(); },
    tick() {
      if (step < 0) return;
      const lesson = steps[step];
      if (lesson.done(start, point())) {
        if (step + 1 < steps.length) show(step + 1);
        else { finish(); say('Tour complete. Explore the place at your own pace.'); }
      } else if (lesson.say() !== copy) paint();
      else if (lesson.target) overlay.place();
    },
  };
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

async function optionalPlaceJSON(url, validate) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    return response.ok ? await validate(await response.json()) : null;
  } catch (error) {
    console.warn('[Chicago 4D Places] Could not read', url.pathname, error);
    return null;
  }
}

async function sha256Hex(buffer) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function loadFurnitureModel(loader, piece, catalogURL) {
  const response = await fetch(piece.mediaUrl ?? new URL(piece.model, catalogURL));
  if (!response.ok) throw new Error('Furniture model could not be opened: ' + piece.id);
  const model = await response.arrayBuffer();
  if (model.byteLength !== piece.bytes || await sha256Hex(model) !== piece.sha256) {
    throw new Error('Furniture model does not match its catalog entry: ' + piece.id);
  }
  const scene = (await loader.parseAsync(model, new URL('.', catalogURL).href)).scene;
  if (piece.turn !== undefined) {
    // The shared period kit uses its own axes and units. Center the actual
    // footprint on the grab point and put the lowest point on the floor.
    scene.rotation.y = piece.turn * Math.PI / 180;
    const box = new THREE.Box3().setFromObject(scene, true);
    const scale = piece.height / (box.max.y - box.min.y);
    scene.scale.setScalar(scale);
    box.getCenter(scene.position);
    scene.position.y = box.min.y;
    scene.position.multiplyScalar(-scale);
  }
  return scene;
}

async function loadPlaceModel(loader, file, placeURL, repositoryBase, integrity, onProgress) {
  if (!repositoryBase) return loader.loadAsync(new URL(file, placeURL).href, onProgress);
  if (!integrity) throw new Error('Missing repository model integrity for ' + file);
  const { count = 1, bytes, sha256 } = integrity;
  const files = new THREE.FileLoader(loader.manager).setResponseType('arraybuffer');
  const progress = new Array(count).fill(0);
  const report = (index, loaded) => {
    if (!onProgress || progress[index] === loaded) return;
    progress[index] = loaded;
    onProgress({ loaded: progress.reduce((sum, value) => sum + value, 0), total: bytes });
  };
  const buffers = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const name = count === 1 ? file : file + '.part-' + String(i).padStart(2, '0');
    const buffer = await files.loadAsync(new URL(name, repositoryBase).href, ({ loaded }) => report(i, loaded));
    report(i, buffer.byteLength);
    return buffer;
  })).catch((error) => {
    files.abort();
    throw error;
  });
  if (buffers.reduce((sum, buffer) => sum + buffer.byteLength, 0) !== bytes) {
    throw new Error('Repository model does not match its recorded length: ' + file);
  }
  let [model] = buffers;
  if (count > 1) {
    const combined = new Uint8Array(bytes);
    let offset = 0;
    for (const buffer of buffers) {
      combined.set(new Uint8Array(buffer), offset);
      offset += buffer.byteLength;
    }
    model = combined.buffer;
  }
  if (await sha256Hex(model) !== sha256) throw new Error('Repository model does not match its recorded checksum: ' + file);
  return loader.parseAsync(model, repositoryBase);
}

async function boot() {
  await account();
  loading('Reading the place…');
  const url = new URL(config.content, document.baseURI);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Place record returned HTTP ' + response.status);
  const record = placeRecord(await response.json(), config.dataset.slug);
  const repositoryModels = record.assetDelivery === 'repository';
  const modelBase = repositoryModels ? config.dataset.modelBase : null;
  if (repositoryModels && !modelBase) throw new Error('Place model repository is not configured');
  const terrain = walkGrid(record.walk, { spawn: record.spawn });
  const catalogURL = record.cleanupReview && record.walk.shell_mm && config.dataset.furnitureCatalog
    ? new URL(config.dataset.furnitureCatalog, document.baseURI) : null;
  const catalogRequest = optionalPlaceJSON(catalogURL, readFurnitureCatalog);
  const furnishedRequest = catalogURL && config.dataset.furnishedPlan === 'furnished-plan.json'
    ? optionalPlaceJSON(new URL(config.dataset.furnishedPlan, url), async (plan) => {
      const catalog = await catalogRequest;
      return catalog && readFurnishedPlan(plan, record, catalog);
    }) : null;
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

  const applyPace = (immersive = xrMode?.presenting) => {
    const indoorWalk = hud.moveMode === 'walk' && !immersive;
    const pace = indoorWalk ? PLACES_WALK : PACES[hud.moveMode];
    WALK.speed = indoorWalk ? hud.indoorWalkSpeed : paceSpeed(pace, hud.settings);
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
    if (key === 'placesWalkSpeed' || key === 'speed' || key === 'runSpeed' || key === 'pace' || key === 'eyeHeight') applyPace();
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
  cancelAnimationFrame(flatFrame);
  renderer.setAnimationLoop(frame);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.LinearToneMapping;
  renderer.setClearColor(0x16150f);
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  software = isSoftwareRenderer(gpu);
  const lowDetail = hud.settings.detail === 'light' || hud.settings.detail === 'balanced'
    || (coarse && hud.settings.detail !== 'full') || headset || software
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
  const apps = [{ id: 'home', label: 'Home', code: 'HOME', order: 0, panel: 'nav-home' }, { ...moveApp, inRail: true }, help, settingsApp];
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
  const otherPanelOpen = () => exit.open || hud.panelOpen() || navigation.fullOpen;
  panelOpen = () => otherPanelOpen() || navigatorUi.level > 0;
  Object.assign(api, { record, terrain, walker, intent, hud, navigator: navigatorUi, navigation, gamepad });

  const mouse = createPointerLockBackend({
    intent, domElement: canvas, dragLook: params.get('look') === 'drag',
    lookSpeed: () => hud.settings.lookSpeed, onLockChange: (locked) => hud.setLocked(locked),
  });
  const touch = createTouchBackend({
    intent, domElement: canvas, lookSpeed: () => hud.settings.lookSpeed,
    snapTurn: () => hud.settings.snapTurn, onViewport: resize,
    ui: { layer: $('touch-layer'), stick: $('stick'), knob: $('stick-knob') },
  });
  const normalControls = () => started ? (coarse ? touch : mouse) : null;
  const tour = placesTour({ record, walker, navigatorUi, prepareWalk: () => !cleanupEditor || cleanupEditor.resumeWalk(), say: (line) => hud.say(line) });
  $('guide-tour-title').textContent = 'Explore a place';
  $('guide-tour').querySelector('.nav-sub').textContent = 'Try the controls one step at a time. Skip whenever you like.';
  $('tour-start').addEventListener('click', () => { hud.setPanel(false); tour.start(); });
  const windowKey = $('btn-window');
  const recenterKey = $('btn-window-recenter');
  const vrKey = $('btn-vr');
  windowMode = createWindowMode({
    THREE, walker, intent, backends, surface: canvas, atCurrentPosition: true,
    fallback: normalControls, say: (line) => hud.say(line),
    onChange: (on) => {
      if (on) {
        navigatorUi.dock();
        if (document.pointerLockElement) document.exitPointerLock();
      }
      windowKey.setAttribute('aria-pressed', String(on));
      windowKey.setAttribute('aria-label', on ? 'Close Window view' : 'Open Window view');
      recenterKey.hidden = !on;
    },
  });
  windowKey.hidden = !coarse || !windowMode.supported();
  windowKey.setAttribute('aria-label', 'Open Window view');
  windowKey.addEventListener('click', async () => {
    if (!started || xrMode?.presenting) return;
    if (windowMode.on) { windowMode.stop(); return; }
    windowKey.disabled = vrKey.disabled = true;
    try {
      await windowMode.start();
      if (!started) windowMode.stop();
    }
    finally { windowKey.disabled = vrKey.disabled = false; }
  });
  recenterKey.title = 'Recenter at your current view';
  recenterKey.addEventListener('click', () => windowMode.recenter());
  api.window = windowMode;

  async function offerVR() {
    try {
      if (!await navigator.xr?.isSessionSupported('immersive-vr')) return;
      const { createXRMode } = await import('./controls/xr.js');
      xrMode = createXRMode({
        THREE, renderer, walker, intent, backends, fallback: normalControls,
        setFly: () => {}, scale: vrScale({ headset, search: location.search }),
        onChange: (on) => {
          applyPace(on);
          time = performance.now();
          vrKey.setAttribute('aria-pressed', String(on));
          vrKey.setAttribute('aria-label', on ? 'Exit VR' : 'Enter VR');
          vrKey.textContent = on ? 'Exit VR' : 'VR';
          if (!on) { resize(); canvas.focus({ preventScroll: true }); }
        },
      });
      api.xr = xrMode;
      vrKey.hidden = false;
    } catch { /* The walkthrough remains available without WebXR. */ }
  }
  vrKey.addEventListener('click', () => {
    if (!started || !xrMode) return;
    if (xrMode.presenting) { void xrMode.exit(); return; }
    windowMode.stop();
    navigatorUi.dock();
    void xrMode.enter().then((ok) => { if (!ok) hud.say('The headset could not start VR here'); });
  });
  void offerVR();
  let inspection;
  let cleanup;
  let cleanupEditor, modes;
  let pointerType = '', objectGesture = false;
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.pointerLockElement === canvas) document.exitPointerLock();
  }, { capture: true });
  const appPanelOpen = panelOpen;
  panelOpen = () => !!inspection?.active || !!cleanupEditor?.active || (cleanupEditor?.walking
    ? otherPanelOpen() : !!cleanup?.active || appPanelOpen());
  canvas.addEventListener('pointerdown', (event) => {
    pointerType = event.pointerType; objectGesture = false;
    if (!started || panelOpen() || xrMode?.presenting || windowMode.on) return;
    if (event.pointerType === 'touch') backends.activate(touch);
    else if (event.pointerType === 'mouse') backends.activate(mouse);
  }, { capture: true });
  canvas.addEventListener('click', (event) => {
    if (!started || pointerType !== 'mouse' || event.button !== 0 || event.defaultPrevented || objectGesture
        || windowMode.on || xrMode?.presenting || otherPanelOpen() || document.querySelector('dialog[open]')
        || mouse.isLocked || mouse.dragged) return;
    if (navigatorUi.level || cleanup?.active && !cleanupEditor?.walking) {
      if (!cleanupEditor?.resumeWalk()) return;
      navigatorUi.dock(); backends.activate(mouse); mouse.lock(); return;
    }
    if (panelOpen() || backends.active !== mouse) return;
    const rect = canvas.getBoundingClientRect();
    const point = { x: (event.clientX - rect.left) * 2 / rect.width - 1,
      y: 1 - (event.clientY - rect.top) * 2 / rect.height };
    if ((cleanupEditor?.walking && cleanupEditor.view !== 'original') || !inspection?.open(point)) mouse.lock();
  });
  canvas.addEventListener('webglcontextlost', () => {
    started = false;
    windowMode.stop();
    void xrMode?.exit();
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
    if (event.key === 'Escape' && !panelOpen()) tour.escape();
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
  const load = (file) => loadPlaceModel(loader, file, url, modelBase,
    (file === record.model ? record.desktopParts : null) ?? record.modelIntegrity?.[file],
    ({ loaded, total }) => {
      if (file === modelFile && total > 0 && !gl.isContextLost()) loading('Loading the scan…', Math.min(1, loaded / total));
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
  const furnitureCatalog = await catalogRequest ?? [];
  const catalogUnavailable = catalogURL && !furnitureCatalog.length;
  const furnishedPlan = await furnishedRequest;
  if (gl.isContextLost()) return;
  const furniture = furnitureCatalog.length ? createPlaceFurniture({
    world, catalog: furnitureCatalog, shellHeight: terrain.shellHeight,
    loadModel: (piece) => loadFurnitureModel(loader, piece, catalogURL),
  }) : null;
  const capturePose = () => ({ local_e: walker.state.e, local_n: walker.state.n,
    yaw_deg: walker.bearingDeg, pitch_deg: walker.state.pitch * 180 / Math.PI });
  const restorePose = pose => walker.teleport(pose);
  cleanup = createCleanupView({ record, refinedScene: gltf.scene, world,
    onSourceReady: scene => inspection?.useScannedModel(scene),
    scannedHidden: () => inspection?.hiddenIds || [],
    loadOriginal: async (file) => (await loadPlaceModel(loader, file, url, config.dataset.reviewBase,
      record.cleanupReview.parts ?? record.modelIntegrity?.[file])).scene,
    capturePose, restorePose,
    showEntry: snapBack,
    furniture, furnitureCatalog,
    shellHeight: terrain.shellHeight,
    suggestFurniture: terrain.suggestFurniture,
    previewLayout: terrain.previewLayout,
    useDraftFloor(layout) {
      terrain.setDraftFloor(layout);
      if (!layout) return;
      const { e, n } = walker.state;
      if (!Number.isFinite(terrain.walkHeight(e, n))) snapBack();
      else walker.resettle();
    },
    showObject(entry) {
      const target = terrain.approachObject(entry, walker.enu, WALK.eyeHeight);
      if (target) walker.teleport(target);
    },
    redraw() { dirty = true; },
  });
  // Editor draft restoration needs the declared catalog to preserve saved placements.
  if (cleanup && !catalogUnavailable) {
    cleanupEditor = createCleanupEditor({
      record, replay: cleanup, furnitureCatalog, furnishedPlan, catalogURL, capturePose, restorePose,
      onMode: mode => modes?.select(mode), onLibrary: () => modes?.library(), prepare() {
        intent.clear();
        if (document.pointerLockElement) document.exitPointerLock();
      },
      prepareWalk() {
        windowMode.stop();
        intent.clear();
        if (!xrMode?.presenting) backends.activate(normalControls());
        canvas.focus({ preventScroll: true });
      },
    });
    apps.push(cleanupEditor.app);
    navigatorUi.register(cleanupEditor.app);
    modes = placeModes({ root: $('navigator'), navigatorUi, editor: cleanupEditor, record, spanish: LANG === 'es' });
    installPlaceDrag({ canvas, camera, cleanup, editor: cleanupEditor, cell: record.walk.cell,
      canEdit: () => !windowMode.on && !xrMode?.presenting && !otherPanelOpen() && !document.querySelector('dialog[open]'),
      consume: () => { objectGesture = true; } });
    if (!await cleanupEditor.baseline()) throw new Error('The scanned source could not be opened.');
  }
  renderer.render(world, camera);
  if (gl.isContextLost()) return;
  api.ready = true;
  api.modelFile = modelFile;
  api.renderer = renderer;
  setPageTitle({ year: record.title });
  enter.disabled = false;
  enter.textContent = 'Enter ' + record.title;
  const editStatus = catalogUnavailable ? (LANG === 'es'
    ? 'La biblioteca de muebles no está disponible. Recarga la página para editar este lugar.'
    : 'The furniture library is unavailable. Reload the page to edit this place.') : '';
  loading('Scan by ' + record.source.credit + (editStatus ? ' · ' + editStatus : ''));
  const offer = document.createElement('button');
  offer.type = 'button';
  offer.id = 'place-tour-offer';
  offer.className = 'gate-btn gate-btn-secondary';
  offer.textContent = 'First time? Take the tour';
  const tourKey = `chicago4d.place-tour-offer.${record.slug}`;
  try { offer.hidden = !!localStorage.getItem(tourKey); } catch { /* offer the tour for this visit */ }
  enter.after(offer);
  let counted = false;
  function explore(withTour) {
    if (started) return;
    if (!counted && api.signIn?.account?.uid) {
      counted = true;
      void recordSignedInVisitor(api.signIn.account, { projectId: SIGN_IN.firebase?.projectId, place: record.slug });
    }
    try { localStorage.setItem(tourKey, 'seen'); } catch { /* this visit still works */ }
    offer.hidden = true;
    gate.hidden = true;
    hud.show();
    started = true;
    backends.activate(coarse ? touch : mouse);
    canvas.focus({ preventScroll: true });
    if (cleanupEditor && !withTour) cleanupEditor.resumeWalk();
    if (withTour) tour.start();
    if (!coarse && !mouse.dragLook && backends.active === mouse) mouse.lock();
    if (editStatus) hud.say(editStatus, 7000);
    else if (coarse) hud.say('Drag to look. Use the stick to walk.');
  }
  enter.onclick = () => explore(false);
  offer.onclick = () => explore(true);
  const lastPosition = camera.position.clone();
  const lastRotation = camera.quaternion.clone();
  let elapsed = 0;
  draw = (dt) => {
    if (!started) return;
    elapsed += dt;
    cleanup?.advance(dt);
    backends.active?.update(dt);
    const inspect = intent.takeInteract();
    if ((!cleanup?.active || cleanupEditor?.view === 'original') && !panelOpen() && inspect) inspection?.open(inspect.point);
    if (!panelOpen()) walker.update(dt, intent);
    else intent.clearLook();
    navigation.update(pose());
    navigatorUi.update();
    tour.tick();
    if (xrMode?.presenting) xrMode.sync();
    else if ((software && elapsed < 1 / 24)
        || (!dirty && camera.position.equals(lastPosition) && camera.quaternion.equals(lastRotation))) return;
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
