/** Walk a scanned interior through the shared Chicago 4D account, HUD and input shell. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { placeRecord, walkGrid } from './places.js';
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

function placesTour({ record, walker, navigatorUi, say }) {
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
    start() { navigatorUi.dock(); canvas.focus({ preventScroll: true }); show(0); },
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

function inspectObjects(entries, model, camera, intent) {
  if (!entries?.length) return null;
  const objects = new Map(entries.map((entry) => [entry.id, entry]));
  const nodes = new Set();
  model.traverse((node) => { if (node.userData.placeObject) nodes.add(node.userData.placeObject); });
  for (const id of objects.keys()) if (!nodes.has(id)) throw new Error('Missing place object ' + id);

  const dialog = document.createElement('dialog');
  dialog.id = 'place-object-card';
  dialog.className = 'recall-card';
  dialog.setAttribute('aria-labelledby', 'place-object-name');
  dialog.setAttribute('aria-describedby', 'place-object-description');
  dialog.innerHTML = `<h2 class="recall-title" id="place-object-name"></h2>
    <p class="recall-body" id="place-object-description"></p>
    <form method="dialog" class="recall-actions"><button class="recall-cancel" autofocus>Close</button></form>`;
  document.body.append(dialog);
  const name = $('place-object-name');
  const description = $('place-object-description');
  const ray = new THREE.Raycaster();
  ray.far = 4.5;
  const center = new THREE.Vector2();

  function open(point) {
    camera.updateMatrixWorld();
    ray.setFromCamera(point || center, camera);
    const [hit] = ray.intersectObject(model, true);
    let entry;
    for (let node = hit?.object; node && !entry; node = node.parent) entry = objects.get(node.userData.placeObject);
    if (!entry) return false;
    intent.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    name.textContent = entry.name;
    description.textContent = entry.description;
    dialog.showModal();
    api.inspectCount = (api.inspectCount ?? 0) + 1;
    return true;
  }

  return { open, get active() { return dialog.open; } };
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

async function boot() {
  await account();
  loading('Reading the place…');
  const url = new URL(config.content, document.baseURI);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Place record returned HTTP ' + response.status);
  const record = placeRecord(await response.json(), config.dataset.slug);
  const terrain = walkGrid(record.walk);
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
  navigation = createNavigation({ root: $('hud'), floorPlan: record.walk, where });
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
  installDrawerHost({ hud, navigator: navigatorUi, openGoTo: snapBack });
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
  const normalControls = () => started ? (coarse ? touch : mouse) : null;
  const tour = placesTour({ record, walker, navigatorUi, say: (line) => hud.say(line) });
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
  const appPanelOpen = panelOpen;
  panelOpen = () => !!inspection?.active || appPanelOpen();
  canvas.addEventListener('pointerdown', (event) => {
    if (!started || panelOpen() || xrMode?.presenting || windowMode.on) return;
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
    windowMode.stop();
    void xrMode?.exit();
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
  inspection = inspectObjects(record.objects, gltf.scene, camera, intent);
  renderer.render(world, camera);
  if (gl.isContextLost()) return;
  api.ready = true;
  api.modelFile = modelFile;
  api.renderer = renderer;
  setPageTitle({ year: record.title });
  enter.disabled = false;
  enter.textContent = 'Enter ' + record.title;
  loading('Scan by ' + record.source.credit);
  const offer = document.createElement('button');
  offer.type = 'button';
  offer.id = 'place-tour-offer';
  offer.className = 'gate-btn gate-btn-secondary';
  offer.textContent = 'First time? Take the tour';
  const tourKey = `chicago4d.place-tour-offer.${record.slug}`;
  try { offer.hidden = !!localStorage.getItem(tourKey); } catch { /* offer the tour for this visit */ }
  enter.after(offer);
  function explore(withTour) {
    try { localStorage.setItem(tourKey, 'seen'); } catch { /* this visit still works */ }
    offer.hidden = true;
    gate.hidden = true;
    hud.show();
    started = true;
    backends.activate(coarse ? touch : mouse);
    canvas.focus({ preventScroll: true });
    if (withTour) tour.start();
    if (!coarse && !mouse.dragLook && backends.active === mouse) mouse.lock();
    if (coarse) hud.say('Drag to look. Use the stick to walk.');
  }
  enter.onclick = () => explore(false);
  offer.onclick = () => explore(true);
  const lastPosition = camera.position.clone();
  const lastRotation = camera.quaternion.clone();
  let elapsed = 0;
  draw = (dt) => {
    if (!started) return;
    elapsed += dt;
    backends.active?.update(dt);
    const inspect = intent.takeInteract();
    if (!panelOpen() && inspect) inspection?.open(inspect.point);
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
