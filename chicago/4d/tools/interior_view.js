// T-4079: one interior built, furnished and lit on its own, the way the page's door builds it
// (renderers/web/js/interior-entry.js createInteriorEntry, with the page's world.js light and the
// interiors' own light bake), for standalone pictures. tools/interior_room_shots.mjs drives it:
//
//   await window.view.load({ building })            a context building record ({ id, kit, e, n,
//                                                   width_m, depth_m, eave_m, bearing_deg, base_m })
//   await window.view.shoot({ x, z, level, yaw, pitch, fov })   a frame from a stand in the plan's frame
//   window.view.plan, window.view.census, window.view.business (the trade placed, if any)
//
// Nothing here is shipped to visitors; the page is served from chicago/4d by the shots tool.
import * as THREE from 'three';
import { createWorld } from '../renderers/web/js/world.js';
import { createInteriorEntry, loadInteriorLibs } from '../renderers/web/js/interior-entry.js';
import { initKTX2, loadCompressed, countSheet, ktx2State } from '../renderers/web/js/ktx2.js';

const ROOT = new URL('../', import.meta.url);
const json = async (p) => { const r = await fetch(new URL(p, ROOT)); if (!r.ok) throw Error(`${r.status} ${p}`); return r.json(); };
const problems = [];

const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 2000);

let world = null, entry = null, libs = null, record = null;
const state = { e: 0, n: 0, groundY: 0, eyeY: 1.6, flying: false };
const walker = { get state() { return state; }, setSubsurface() {}, setContextFootprints() {} };

async function boot({ hour = null } = {}) {
  const [sceneJson, datum] = await Promise.all([json('data/scenes/1871.json'), json('data/datum.json')]);
  if (hour) sceneJson.lighting = { ...(sceneJson.lighting ?? {}), local_time: hour };
  world = createWorld({ renderer, scene, sceneJson, datum, problems, dataBase: new URL('data/', ROOT) });
  initKTX2(renderer, { textures: 'full' });
  libs = await loadInteriorLibs({ interiorsBase: new URL('interiors/', ROOT), dataBase: new URL('data/', ROOT),
    THREE, problems, textures: { base: new URL('assets/textures/interiors_cc0/', ROOT), loadCompressed, countSheet,
      light: ktx2State.dropTopMip } });
}

function rowOf(b) {
  return { id: b.id, t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m,
    bearing: b.bearing_deg ?? 0, base: b.base_m ?? 0,
    // T-4587: the town's row facts as interior-entry.js recordOfRow reads them, so an attached
    // building is planned with its party walls (blank), as in the town, and not detached
    row: { row: b.row, sheet_storeys: b.sheet_storeys } };
}

const tick = (n = 1) => { for (let i = 0; i < n; i++) { entry.update(1 / 30); world.follow?.(camera.position); } };

async function load({ building, hour = null, prepare = null, plain = false, generated = true, cloth = true }) {
  if (!world) await boot({ hour });
  record = building;
  const row = rowOf(building);
  const contextCity = { footprintsNear: () => [row], floorHeight: () => null };
  entry = createInteriorEntry({ THREE, scene, walker, contextCity, world, libs, problems,
    // T-4581: the cloth's patterns (cloth: false, the flat colours: the "before")
    // (a number: that many texels a side, 128 as a phone draws them)
    clothSize: typeof cloth === 'number' ? cloth : cloth ? 256 : 0,
    // the period-furniture collection's GLBs, as main.js hands them in (generated: false, the procedural "before")
    generated: generated ? { base: new URL('../interiors/furniture/generated/', location.href).href, on: () => true,
      load: async (url) => { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return new GLTFLoader().loadAsync(url); } } : null,
    // plain: the room library's own furnishing, no business placed (a T-4083 "before")
    prepare: prepare ?? ((payload) => Promise.resolve(libs.door.prepareEntry(plain ? { ...payload, business: null } : payload))) });
  const f = libs.door.contextFrame(building);
  const [fe, fn] = libs.door.toWorld(f, 0, -building.depth_m / 2 - 4);
  Object.assign(state, { e: fe, n: fn, groundY: f.y, eyeY: f.y + 1.6 });
  await entry.clothReady;
  entry.scan();
  await entry.pending;
  for (let i = 0; i < 4000 && !(entry.census.light.relights >= 1); i++) tick();
  await entry.printsReady;
  return { plan: view.plan, census: summary() };
}

function summary() {
  const c = entry.census;
  return { installed: c.installed, failed: c.failed, light: { baked: c.light.baked, relights: c.light.relights },
    surfaces: c.surfaces, problems: [...problems] };
}

/** A frame from a stand in the plan's frame: x, z, the level's floor + 1.6 m, yaw (0 toward the front, 90 toward +X). */
async function shoot({ x, z, y = null, level = 0, eye = 1.6, yaw = 0, pitch = 0, fov = 70 }) {
  const D = libs.door, f = D.contextFrame(record);
  const plan = view.plan, lv = plan.levels[level] ?? plan.levels[0];
  const floor = y ?? (lv.floor_m ?? 0);
  const [e, n] = D.toWorld(f, x, z);
  const yawR = yaw * Math.PI / 180, pr = pitch * Math.PI / 180;
  const ax = x + Math.sin(yawR) * Math.cos(pr), az = z - Math.cos(yawR) * Math.cos(pr);
  const [le, ln] = D.toWorld(f, ax, az);
  Object.assign(state, { e, n, groundY: f.y + floor, eyeY: f.y + floor + eye });
  camera.fov = fov; camera.updateProjectionMatrix();
  camera.position.set(e, f.y + floor + eye, -n);
  camera.lookAt(le, f.y + floor + eye + Math.sin(pr), -ln);
  for (let i = 0; i < 90; i++) tick();
  entry.beforeRender?.(camera);
  renderer.render(scene, camera);
  entry.afterRender?.();
  return renderer.domElement.toDataURL('image/png');
}

const view = {
  load, shoot, problems,
  get plan() { const x = [...(entry?.entries?.values?.() ?? [])][0]; return x?.res?.plan ?? entry?.held?.()?.[0]?.res?.plan ?? null; },
  get census() { return entry ? summary() : null; },
  /** The stops the eye is opened by at the last shot (interior-entry.js meter), for a shot's report. */
  get stops() { return entry?.census?.light?.stops ?? null; },
  get business() { return view.plan?.business ?? null; },
  /** The prepared building's inspectable things: { piece, room (plan.rooms index), c [x, y, z], u [x, z], hw, hh, hd }. */
  get things() {
    const x = [...(entry?.entries?.values?.() ?? [])][0], k = x?.res?.inspect;
    if (!k) return [];
    const out = [];
    for (let i = 0; i < k.n; i++) {
      const b = k.box.subarray(i * 9, i * 9 + 9);
      out.push({ piece: k.names[k.piece[i]] ?? null, room: k.room[i], c: [b[0], b[1], b[2]], u: [b[3], b[4]], hw: b[5], hh: b[6], hd: b[7] });
    }
    return out;
  },
  get entry() { return entry; },
};
window.view = view;
window.viewReady = true;
