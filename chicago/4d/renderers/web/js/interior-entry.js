/**
 * interior-entry.js — the door transition from street to room (T-4068).
 *
 * The ticket: "Prefetch at about 40 m; Interact swings the door on its hinges (house-doors.js
 * pattern); the visitor walks through while exposure and grade ease from street to room over
 * about a second. No fade, no loading screen." Its acceptance: no frame over the frame-governor
 * limit during the crossing on the phone profile. The owner, 2026-12-08: every building can be
 * walked into, and nothing lower than a person stands is walkable.
 *
 * On by default on the 1871 town (Kevin 2026-12-11: "Yes turn interiors on by default"; it was
 * behind `?interiors=1` until then). `?interiors=0` turns it off, and then nothing here is loaded
 * and the page is what it was.
 *
 * HOW IT GOES, a frame at a time (update):
 *   - PREFETCH. Four times a second the context town's buildings round the visitor are read
 *     (city-context.js footprintsNear); the nearest one with a planner whose front door is
 *     within PREFETCH_M (40 m) is prepared on a worker (interiors/lib/entry-job.mjs: its plan,
 *     its walk, its mesh and its stoop, door.mjs prepareEntry). One job at a time; at most two
 *     entries held (the one the visitor is in or near, and the next), and a third prepared only
 *     to take the place of a held one SWAP_M farther off (roomFor); one the visitor is not
 *     in is let go past RELEASE_M. When a job lands, its rooms are built (batched.mjs, one
 *     BatchedMesh per material class) and put in the scene inside the shell, the leaves hung,
 *     its walk given to the walker, its doors given to Interact, and its footprint taken out of
 *     the walker's push-out, so its own walls (0.2 m clear, walk.mjs) and its shut doors hold
 *     the visitor instead. All of it 40 m out, none of it at the door: no job is started and
 *     nothing is built while the visitor is at a prepared door, on its stoop or inside (busy()).
 *     A four-bay villa's front door is drawn off its stoop (docs/INTERIORS.md); its back door serves.
 *   - THE STOOP. A raised floor's door (a mansard's at 1.2-1.3 m) is reached up the steps the
 *     town draws (door.mjs stoopOf, a port of the generator's entrance()), walked as treads.
 *   - THE DOOR. The town paints its doors on the front. At each street door of a prepared
 *     building a leaf is hung on one jamb, and the opening is cut through the paint for the eye:
 *     a mask the door's size, 10 cm proud of the wall (past a shopfront's door), drawn before everything
 *     else that is opaque and only into the depth buffer, after the rooms and the leaf; so from
 *     the street the painted door gives way to the leaf, and the open leaf to the room behind
 *     it. The opening is cut only while the leaf is off its frame: shut, the painted door stands,
 *     so preparing a building, or letting it go, never changes how its front looks from the
 *     street (Kevin, 2026-12-11). From inside the mask faces away and is not drawn, and the street is seen through the
 *     doorway as through any opening. Interact (R) offers Open door and Close door within
 *     REACH_M; the leaf turns inward through 90 degrees in 1.6 s, house-doors.js's swing. A
 *     door will not close on a visitor standing in its sweep. Shut, its opening is a wall.
 *   - THE CROSSING. Stepping off the threshold into a room, the ease runs to 1 over EASE_S (a
 *     second): world.js setIndoor raises the exposure and lowers the sky's fill; stepping out,
 *     it runs back. Two uniforms a frame. No fade, no loading screen.
 *   - THE ROOMS IN VIEW (T-4069). Every frame each prepared building is drawn only the room the
 *     eye is in and the rooms seen from it through open portals (interiors/lib/cells.mjs; its
 *     mesh is one part per room, assemble.mjs `cells`). From the street that is the rooms seen
 *     through a street door whose leaf is off its frame, and none while every leaf is shut.
 *
 *   - THE STREET THROUGH OPENINGS (T-4070). Inside, the street is drawn only where the eye can see
 *     it through the windows, hoist doors and open street doors of the rooms in view
 *     (interiors/lib/outlook.mjs; street-through.js hides the rest just before the frame is drawn
 *     and shows it again just after), and the exterior's pictures that nothing seen from within a
 *     step or two of the eye draws are let go and brought back as the view opens (street-through.js
 *     createExteriorRelease; texture-residency.js setOutlook for the landmarks' pictures).
 *
 * What a frame of the crossing costs here is one walker step against a 0.05 m grid and the ease:
 * tools/test_interiors_door.mjs drives the crossing frame by frame and holds that work, at the
 * phone stand-in's 4x CPU throttle, far under the governor's 18.3 ms budget, and holds every
 * job and every mesh build to before the visitor is within reach of the door.
 */

import { createInteriorPeople } from './interior-people.js';   // T-4094, T-4095: the people indoors, and the door answered
import { layFigure } from './figure-contact.js';
import { createRoomFigures } from './room-figures.js';

/** The doorway mark's thickness (m), for the outline only: a box this deep in front of the mask. */
export const DOOR_MARK_M = 0.02;
/** A street doorway wider than this (m) is hung as a pair of leaves (Kevin, 2026-12-17). */
export const PAIR_M = 1.4;

/** The page's switch: on unless `?interiors=0` (Kevin 2026-12-11: on by default). */
export function interiorsWanted(search = globalThis.location?.search ?? '') {
  try { return new URLSearchParams(search).get('interiors') !== '0'; } catch { return true; }
}

/**
 * The building record the planner reads, from a context town's placed row (city-context.js
 * footprintsNear). T-4075: the published town packs its rows as columns, so a row's `row`
 * ('attached', 'end', 'detached') is read through the town's own reader (city-context.js
 * rowValue); without it a packed row lost it and an attached building was planned detached,
 * windows in its party walls.
 */
export function recordOfRow(r, rowValue = null) {
  const read = (key) => (rowValue ? rowValue(r.row, key, undefined) : r.row && !Array.isArray(r.row) ? r.row[key] : undefined);
  const row = read('row');
  // T-4083: and the storeys a Sanborn sheet reads for it (T-4113 `sheet_storeys`), so a building the
  // town draws with its sheet's one storey is planned with one, not the kit's two inside it
  const sheet = read('sheet_storeys');
  return { id: r.id, kit: r.t?.id, e: r.e, n: r.n, width_m: r.w, depth_m: r.d, eave_m: r.h,
    bearing_deg: r.bearing, base_m: r.base, row: row ?? undefined, ...(sheet != null ? { sheet_storeys: sheet } : {}) };
}

/** How often the town round the visitor is read for a door to prepare (seconds), and how far they move between reads. */
export const SCAN_S = 0.25;
export const SCAN_M = 2;
/** At most this many buildings prepared at once: the one being walked and the next. */
export const HELD = 2;
/** T-4075: how far inside a held building's walls the field is cut out under its ground floor. 5 cm
 *  left the field's sunlit edge showing as a white line along the shop's skirting (critic round 1,
 *  2026-12-14), and at 1 cm still showed: 2 mm, the outline itself under the walls. */
export const GROUND_CUT_INSET_M = 0.002;
/** A building takes a held one's place only if it is this much nearer the visitor (m). */
export const SWAP_M = 2;
/** T-4440: a passage's leaf this near a prepared street door's middle (m) is that door. 1904's leaves
 *  hang 0.1 m to 2.8 m behind the front's face (data/humans/doors_1904.json; Kimball's in its porch). */
export const PASSAGE_M = 3.5;

// T-4115: every class is drawn from the materials library (interiors/lib/surfaces.mjs: the KTX2
// arrays, or the image fallback, base colour, normal and roughness by the class's layer), and the
// window glass is a period glass (a slight tint, a waviness and the room's reflection probe in
// it). These flat colours are the library's measured means (manifest.json `mean_linear_rgb`, as
// sRGB; `textile` is linen, the manifest's `classes`): what light.mjs bakes the rooms' bounce
// with (FINISH_SRGB, held equal by tools/test_interiors_light.mjs), and what the page draws where
// neither the arrays nor the masters arrive.
const FINISH = {
  pine_boards: 0xaa7c54, lime_plaster: 0xd8d3d0, wallpaper_ground: 0x9e8c78, grained_wood: 0x67301b,
  brick: 0x8b6957, cast_iron: 0xd5d5d5, brass: 0xdec68f, textile: 0xc5b79c,
};
/** The rooms and the leaves are drawn first, then the door masks, then the town (see the header). */
export const ROOM_ORDER = -20;
export const MASK_ORDER = -19;
/** The mask stands this far proud of the wall's face: past the detailed shopfront's door, drawn
 *  6 cm out (city-fronts.js), short of its piers, cornice and boards (16 cm and more). */
const MASK_PROUD_M = 0.1;
/** The printed papers' picture on a phone or the light tier, against its full size. */
const PRINT_SCALE_LIGHT = 0.7;

/**
 * Load the interiors' code and data (dev tree: chicago/4d/interiors/ beside data/).
 * @returns {Promise<{door, job, batched, kit, library, ...}>}
 */
export async function loadInteriorLibs({ interiorsBase, dataBase, kitPath = 'context/1871/kit.json', year = 1871,
  textures = null, THREE = null, problems = [] }) {
  const at = (p) => new URL(p, interiorsBase).href;
  const json = async (url) => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw Error(`${r.status} ${url}`); return r.json(); };
  // T-4807: avoid serial round trips for independent room libraries.
  // Keep surface decoding behind the required modules and retain each
  // optional module's fallback. Shop data still depends on the kits.
  const [door, job, batched, kit, library, cells, light, lit, daylight, lamps,
    lampDraw, outlook, inspecting, occupants, furnishing] = await Promise.all([
    import(at('lib/door.mjs')), import(at('lib/entry-job.mjs')), import(at('lib/batched.mjs')),
    // T-4440: a year whose context town is not entered (1904: only its Prairie Avenue houses are) loads no kit
    kitPath ? json(new URL(kitPath, dataBase).href) : { templates: [] }, json(at(`library/rooms-${year}.json`)),
    import(at('lib/cells.mjs')),   // T-4069: portal culling
    import(at('lib/light.mjs')), import(at('lib/lit.mjs')), import(at('lib/daylight.mjs')), json(at('light/lamps.json')),
    import(at('lib/lamp-draw.mjs')).catch(() => null),
    import(at('lib/outlook.mjs')).catch(() => null),
    Promise.all([import(at('lib/inspect.mjs')), json(at('furniture/sources.json'))]).catch(() => null),
    import(at('lib/occupants.mjs')).catch(() => null),
    Promise.all([import(at('lib/furniture-draw.mjs')), json(at('furniture/period-kit.json')),
      json(at('furniture/dressing-kit.json')), json(at('furniture/models.json'))]).catch(() => null),
  ]);
  // T-4115: the rooms' surfaces from the materials library, loaded before a door is prepared (the
  // kit is resident before a door opens: no loading screen). `textures` is the page's: the
  // library's directory and ktx2.js's loader; without it (or THREE) the rooms keep flat finishes.
  let surfaces = null;
  if (textures?.base && THREE) {
    const S = await import(at('lib/surfaces.mjs'));
    surfaces = await S.loadSurfaces({ THREE, ...textures, problems }).catch((error) => {
      problems.push(`interior surfaces: ${error.message}`);
      return null;
    });
  }
  // T-4116: the furniture and dressing, and the models they are drawn with (optional: without them the rooms stand empty)
  const furniture = furnishing?.[0] ?? null;
  const kits = furnishing ? { period: furnishing[1], dressing: furnishing[2], models: furnishing[3] } : null;
  // T-4083: the business placer, its trades table and the shop blocks' trades (optional: without
  // them a shop keeps its rooms' own furnishing, whatever its trade). T-4440: a year whose context
  // town is not entered (no kit) has no shops and publishes no trades table, so none is asked for.
  const trading = kits && kitPath ? await Promise.all([import(at('lib/business.mjs')), json(at(`library/trades-${year}.json`)),
    json(at(`library/shops-${year}.json`))]).catch(() => null) : null;
  if (trading) kits.trades = trading[1];
  const business = trading ? { lib: trading[0], shops: trading[2] } : null;
  // T-4096: what a visitor can inspect inside, and the records its cards cite (optional: without them nothing inside answers a pick)
  const inspect = inspecting ? { lib: inspecting[0], sources: inspecting[1]?.sources ?? {} } : null;
  return { door, job, batched, kit, library, cells, light, lit, daylight, lamps, lampDraw, outlook, surfaces, furniture, kits, inspect, occupants, business };
}

/**
 * @param {object} o
 * @param {object} o.THREE        the three.js namespace
 * @param {object} o.scene        what the rooms are added to
 * @param {object} o.walker       walker.js: its subsurface and context footprints are set here
 * @param {object|function} o.contextCity  city-context.js (footprintsNear(e, n)), or a getter for
 *                                the one in force (a Settings change rebuilds it)
 * @param {object} [o.interactions] interact.js: each street door is added to it
 * @param {object} [o.world]      world.js: setIndoor(mix)
 * @param {object} [o.prior]      the subsurface already there (the tunnels'), asked after the rooms
 * @param {object} o.libs         loadInteriorLibs()'s answer (the tests hand theirs in)
 * @param {(e,n,refY)=>number|null} [o.ground]  the town's own floor (a raised plank walk)
 * @param {(cuts)=>void} [o.groundCut]  T-4075: the field cut out under the held buildings' ground
 *                                floors, each { id, pts: four [e, n] corners, floor_y }, [] for none
 *                                (main.js hands it to terrain.setPassageGround with its own pieces)
 * @param {string[]} [o.problems]
 * @param {(payload)=>Promise} [o.prepare]  the job runner (default: entry-job.mjs prepareOffThread)
 * @param {object} [o.street]     T-4070: { cull, release, sphere, residency } (street-through.js
 *                                createStreetCull, createExteriorRelease, worldSphere, and a getter for
 *                                texture residency); without it the street is drawn whole
 * @param {object|function} [o.fire]  T-4097: city-fire's page face (main.js api.fire: stateAt(e, n)),
 *                                or a getter for it; without it no fire reaches a room
 * @param {()=>object[]} [o.figures] the town's own figures (humans.js `actors`): whoever stands in a
 *                                prepared room is drawn in its light (room-figures.js)
 * @param {object[]} [o.landmarks] T-4086: the landmarks a visitor walks into, each { id, record
 *                                (landmark.mjs landmarkRecord), plan: a URL or the plan itself }; their
 *                                authored rooms are prepared and entered as a generated building's
 * @param {(cuts)=>void} [o.shellCut] T-4086: the held landmarks' shells cut round a visitor inside
 *                                (buildings.js setShellCut), each { e, n, axis, hw, hd, y0, y1 }
 * @param {boolean} [o.contextRows] T-4440: whether the context town's own buildings are entered (1871);
 *                                false where only the landmark rows are (1904's Prairie Avenue houses)
 * @param {()=>object[]} [o.passages] T-4440: the doors the house-doors layer already hangs and swings
 *                                (house-doors.js `passages`). A prepared building's street door that
 *                                stands at one of its own is that door: its photo-matched leaf, its
 *                                Interact and the people who use it are the house-doors layer's, and the
 *                                rooms open when it opens. No leaf or mask is hung here for it.
 * @param {(id, shown)=>boolean} [o.vestibule] T-4440: hide or show such a door's dark vestibule (house-doors.js
 *                                setVestibule; true where it has one): the house's own hall stands behind it while
 *                                it is held. A door with none (a back door drawn on an uncut wall) takes a mask.
 * @param {object} [o.generated]  the period-furniture collection (2026-12-18): { base, load(url), on() }
 *                                (furniture-draw.mjs createModelKit); without it every piece is procedural
 * @param {number} [o.clothSize]  T-4581: the cloth patterns' texture side (cloth-patterns.mjs CLOTH_SIZE; half on a
 *                                phone); 0 draws the cloth in flat colours
 */
export function createInteriorEntry({ THREE, scene, walker, contextCity, interactions = null, world = null, prior = null,
  libs, ground = null, groundCut = null, problems = [], prepare = null, street = null, fire = null, landmarks = [], shellCut = null,
  drawsInside = null, figures: townsfolk = null, contextRows = true, passages = null, vestibule = null, generated = null, clothSize = 256 }) {
  const { door: D, batched: B, kit, library } = libs;
  const C = libs.cells ?? null;        // T-4069: portal culling (cells.mjs); without it every room is drawn
  const city = typeof contextCity === 'function' ? contextCity : () => contextCity;
  const run = prepare ?? libs.job.prepareOffThread;
  const templates = new Map(kit.templates.map((t) => [t.id, t]));
  const entries = new Map();           // building id -> entry
  const failed = new Set();            // building ids whose plan would not prepare
  let disposed = false;
  let pending = null;                  // { id, promise }
  let ready = null;                    // a job landed while the visitor was at a door: { r, res }
  let sinceScan = Infinity, scanAt = null;
  const crossing = D.createCrossing();
  let lastMix = 0;
  const census = { jobs: 0, installed: 0, released: 0, failed: 0, dropped: 0, jobMs: [], installMs: [], scans: 0,
    jobsInReach: 0, installsInReach: 0,
    // T-4069: the most entries (one per room and class; a GL without multi-draw issues one draw each) drawn in a frame
    drawnMax: 0, cullMsMax: 0,
    // T-4116: the most furniture draws a building made in a frame, and the most it left out to keep under the ceiling
    furnitureMax: 0, furnitureDroppedMax: 0 };
  // T-4116: the shared model kit (built a model at a time as buildings need them), when the libs carry the kits
  const FD = libs.furniture && libs.kits ? libs.furniture : null;
  let modelKit = null;
  const landmarkDetail = (r, res) => !!r.landmark && res.plan.year === 1871;
  let detailedEntries = 0;
  // A4 (interiors/lib/finish.mjs): glass, metal and glaze answer the eye in 1871's rooms only
  const finishes = library?.year === 1871;
  let letGo = null;   // a phone lets the painted papers go once the GPU has them
  const modelKitOf = () => (modelKit ??= FD.createModelKit(THREE, libs.kits.models, generated ? { problems, ...generated } : null, { finishes, year: library?.year ?? null,
    // the notices', almanacs' and cards' words, set in type when a room first hangs one (interior-prints.js)
    paintPrints: clothSize > 0 && FD.PRINTS ? async (year) => {
      const page = await import('./interior-prints.js');
      if (clothSize < 256) letGo = page.releaseAfterUpload;
      return page.paintPrints(FD.PRINTS, year, clothSize < 256 ? PRINT_SCALE_LIGHT : 1);
    } : null,
    releasePrints: (texture) => letGo?.(texture) }));
  // T-4581: the cloth's patterns, drawn once on the entry worker while the visitor is still in the street;
  // a building installed before they arrive draws its cloth in flat colours, as before
  const clothReady = FD && clothSize > 0 && libs.job?.clothOffThread
    ? libs.job.clothOffThread(clothSize)
      .then((p) => { if (!disposed) modelKitOf().setCloth?.(p); })
      .catch((error) => { problems.push(`interiors: cloth patterns: ${error?.message ?? error}`); })
    : Promise.resolve();
  // T-4094: the people of the building the visitor is in or at (usePeople, once main.js has the town's days)
  let people = null;
  const eyeAt = THREE?.Vector3 ? new THREE.Vector3() : null;
  const up = new THREE.Vector3(0, 1, 0);
  const materials = new Map();
  const surfaces = libs.surfaces ?? null;   // T-4115: the materials library's layers (surfaces.mjs)
  census.surfaces = surfaces ? { kind: surfaces.kind, bytes: surfaces.bytes, layers: surfaces.manifest.layers.length } : null;
  const materialFor = (id) => {
    if (!materials.has(id)) {
      const m = id === 'glass'
        ? new THREE.MeshStandardMaterial({ color: 0xcfe2dc, roughness: 0.1, transparent: true, opacity: 0.22, depthWrite: false })
        : new THREE.MeshStandardMaterial({ color: FINISH[id] ?? 0xb0aaa0, roughness: 0.85 });
      m.name = `interior_${id}`;
      m.defines = { ...(m.defines ?? {}), CHI_DRY: '' };   // T-4161: the rain never wets a room (rain-wet.js keepDry)
      // A4: the brass of a hotel's gas fittings (lamp-draw.mjs draws them in this material) is polished metal
      // (userData: three's clone() keeps it and drops a material's defines; lit.mjs turns it into the define)
      if (finishes && id === 'brass' && libs.lit?.FINISH) m.userData.ipFinish = libs.lit.FINISH.metal;
      surfaces?.apply(m, id);
      materials.set(id, m);
    }
    return materials.get(id);
  };
  // The leaf is the rooms' own grained wood, lit by them (lightUp): a plain standard material
  // took the street's light at the rooms' exposure and read as a cream slab (critic 3, 2026-12-12).
  const leafMaterial = () => materialFor('grained_wood');
  const maskMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, name: 'interior_door_mask' });
  // Kevin 2026-12-11 (a glow on the doors you can open, use-outline.js createDoorGlow): the doorway's
  // mark for the line. The mask hides the leaf from the street, and the line drawn on the leaf with
  // it, so the line is drawn on a thin box the opening's size just in front of the mask instead;
  // the box itself is never drawn (`outlineOnly`, hidden).
  const markMaterial = new THREE.MeshBasicMaterial({ name: 'interior_door_mark' });

  const visitor = () => walker.state;
  const recordOf = (r) => r.landmark ?? recordOfRow(r, city()?.rowValue);
  // T-4086: the landmarks' rows: their records stand for a context row's (centre, size, bearing, base)
  const landmarkRows = (Array.isArray(landmarks) ? landmarks : []).filter((L) => L?.id && L.record && (L.plan || L.mansion?.shell || L.early?.ex)).map((L) => ({
    id: L.id, landmark: L.record, e: L.record.e, n: L.record.n, w: L.record.width_m, d: L.record.depth_m,
    h: L.record.eave_m, plan: typeof L.plan === 'object' ? L.plan : null, planUrl: typeof L.plan === 'string' ? L.plan : null,
    // T-4440: a 1904 house: its shell (interiors/shells/1904.json) and census, planned on the worker
    mansion: L.mansion?.shell ? L.mansion : null,
    // T-4579: an 1835 (or 1812) building: its record in interiors/exteriors/<year>.json, planned on the worker
    early: L.early?.ex ? L.early : null }));
  async function planOf(r) {
    if (!r.plan) {
      const res = await fetch(r.planUrl, { cache: 'no-cache' });
      if (!res.ok) throw Error(`${res.status} ${r.planUrl}`);
      r.plan = await res.json();
    }
    return r.plan;
  }
  /** A context row's front door, roughly: the middle of its front wall, half a metre out. */
  const frontOf = (r) => D.toWorld(D.contextFrame(recordOf(r)), 0, -r.d / 2 - 0.5);

  // --- the walker's view: the rooms first, then whatever was there (the tunnels) -------------
  const live = () => [...entries.values()];
  const subsurface = {
    // T-4752: a prepared stoop is supplied as a floor, outside the
    // walker's static deck index. Give its raised edges the same guard.
    noFallAt(e, n, y) {
      for (const x of entries.values()) {
        if (!x.res.stoop?.length) continue;
        const t = x.walk.treadAt(...D.toPlan(x.frame, e, n));
        if (t !== null && x.frame.y + t === y) return true;
      }
      return false;
    },
    floorAt(e, n, refY) {
      for (const x of live()) {
        if (!x.walk.near(e, n)) continue;
        const y = x.walk.floorAt(e, n, refY);
        if (Number.isFinite(y)) return y;
      }
      return prior?.floorAt ? prior.floorAt(e, n, refY) : null;
    },
    clamp(e, n, refY, radius, e0, n0) {
      for (const x of live()) {
        if (!x.walk.near(e, n, 1) && !x.walk.near(e0, n0, 1)) continue;
        const held = x.walk.clamp(e, n, refY, radius, e0, n0);
        if (held) return held;
      }
      return prior?.clamp ? prior.clamp(e, n, refY, radius, e0, n0) : null;
    },
    arrive(e, n) { return prior?.arrive ? prior.arrive(e, n) : null; },
    eyeCap(e, n, refY) { return prior?.eyeCap ? prior.eyeCap(e, n, refY) : null; },
  };
  walker.setSubsurface(subsurface);
  /** The walker's push-out round the town less the buildings prepared here, whose walls hold instead. */
  const footprints = (list) => {
    if (!entries.size || !list?.length) return list;
    return list.filter((r) => !entries.has(r.id));
  };
  const near = (e, n) => city()?.footprintsNear?.(e, n) ?? [];
  walker.setContextFootprints((e, n) => footprints(near(e, n)));
  // T-4086: a held landmark is walked by its rooms' walls, not its outline
  if (landmarkRows.length) walker.setFootprintSkip?.((id, e, n) => {
    const x = entries.get(id);
    return !!x?.r.landmark && x.walk.withinShell(e, n);
  });

  // --- choosing the next door ----------------------------------------------------------------
  function candidates(e, n) {
    const seen = new Set(), out = [];
    if (contextRows) for (const de of [-D.PREFETCH_M, 0, D.PREFETCH_M]) for (const dn of [-D.PREFETCH_M, 0, D.PREFETCH_M]) {
      for (const r of near(e + de, n + dn)) {
        if (seen.has(r) || r.isTree || !r.t || !r.id) continue;
        seen.add(r);
        out.push(r);
      }
    }
    for (const r of landmarkRows) {
      if (Math.hypot(r.e - e, r.n - n) <= D.PREFETCH_M + Math.max(r.w, r.d) / 2) out.push(r);
    }
    return out;
  }
  function scan() {
    if (disposed) return;
    census.scans++;
    const s = visitor();
    let best = null, bd = D.PREFETCH_M;
    for (const r of candidates(s.e, s.n)) {
      if (entries.has(r.id) || failed.has(r.id) || pending?.id === r.id) continue;
      if (!r.landmark && !D.enterable(templates.get(r.t.id))) continue;
      const [fe, fn] = frontOf(r), d = Math.hypot(fe - s.e, fn - s.n);
      if (d < bd) { bd = d; best = r; }
    }
    if (best && !pending && !ready && !busy() && roomFor(best)) start(best);
  }
  /**
   * Kevin, 2026-12-11 (riding the N. Clark St horse car past Kinzie: the door fronts "flashed on
   * and off as we passed"): with HELD buildings prepared, the next one is prepared only to take the
   * place of one farther from the visitor than it is, by SWAP_M. Before, it was always prepared
   * and the farthest of those already held let go for it, though that one was nearer: the next
   * scan wanted it back, and the two traded places every frame or two (a worker's job and a build
   * each time), their doorways cut and uncut with them.
   */
  function roomFor(r) {
    if (entries.size < HELD) return true;
    const far = farthestFree();
    if (!far) return false;
    const s = visitor(), [fe, fn] = frontOf(r), [xe, xn] = frontOf(far.r);
    return Math.hypot(fe - s.e, fn - s.n) + SWAP_M < Math.hypot(xe - s.e, xn - s.n);
  }
  /**
   * T-4083: the trade a shop keeps, as its card gives it: its sign's firm (city-context.js
   * signOf, the fronts' sign plans), the directory's listing at it, its sign's trade, the estimate
   * (the shop index, interiors/library/shops-<year>.json). Null without the business placer.
   */
  function businessFor(r) {
    const BZ = libs.business;
    if (!BZ || !libs.kits?.trades) return null;
    const sign = city()?.signOf?.(r.id) ?? null, shop = BZ.lib.shopTrade(BZ.shops, r.id);
    return BZ.lib.businessOf(BZ.lib.factsOf({ sign, shop }), libs.kits.trades);
  }
  function start(r) {
    const building = recordOf(r), template = r.landmark ? null : templates.get(r.t.id);
    census.jobs++;
    if (inReachOf(r)) census.jobsInReach++;
    const t0 = now();
    const promise = Promise.resolve().then(async () => {
      const payload = r.mansion ? { mansion: r.mansion } : r.early ? { early: r.early }
        : r.landmark ? { authored: await planOf(r) } : { business: businessFor(r) };
      if (disposed) return;
      const lighting = lightOn && DL ? { lamps: libs.lamps, day: daylightNow() } : null;
      // T-4599: a visit that draws the period-furniture collection takes an authored fitting's drawn piece for its blocks
      const drawn = !!(FD && generated && (typeof generated.on !== 'function' || generated.on()));
      const res = await run({ building, template, library, kits: FD ? libs.kits : null, lighting, drawn, ...payload });
      if (disposed) return;
      // the generated pieces its rooms hold, fetched before it is installed (they fall back to the
      // procedural models on their own: this never fails the building)
      // and its drawn lamps (T-4569: lamp-draw.mjs lampBodyModels; without them the lamps keep their rods)
      const lampBodies = res?.ok && FD && generated && libs.lampDraw?.lampBodyModels ? libs.lampDraw.lampBodyModels(res.plan, libs.kits.models) : [];
      if (res?.ok && FD && generated && (res.furniture?.models?.length || lampBodies.length)) {
        await modelKitOf().preload([...(res.furniture?.models ?? []), ...lampBodies], landmarkDetail(r, res));
      }
      return res;
    });
    pending = { id: r.id, promise };
    promise.then((res) => {
      if (disposed) return;
      if (pending?.id === r.id) pending = null;
      census.jobMs.push(now() - t0);
      // T-4075: whatever came of it, the next frame looks round again (on a page whose clock is held,
      // dt 0, no quarter-second rescan would come, and a visitor who walked on would wait for ever)
      sinceScan = SCAN_S;
      if (!res?.ok) { failed.add(r.id); census.failed++; problems.push(`interior ${r.id}: ${(res?.errors ?? []).join('; ')}`); return; }
      const s = visitor(), [fe, fn] = frontOf(r);
      if (Math.hypot(fe - s.e, fn - s.n) > D.RELEASE_M || (!entries.has(r.id) && !roomFor(r))) { census.dropped++; return; }
      // never built while the visitor is crossing a door: it waits for them to step off
      if (busy()) ready = { r, res };
      else install(r, res);
    }, (err) => {
      if (disposed) return;
      sinceScan = SCAN_S;
      if (pending?.id === r.id) pending = null;
      failed.add(r.id); census.failed++;
      problems.push(`interior ${r.id}: ${err?.message ?? err}`);
    });
  }
  function inReachOf(r) {
    const s = visitor(), [fe, fn] = frontOf(r);
    return Math.hypot(fe - s.e, fn - s.n) <= D.REACH_M + 1;
  }

  // --- a prepared building, put in the town ---------------------------------------------------
  function install(r, res) {
    const t0 = now();
    if (inReachOf(r)) census.installsInReach++;
    while (entries.size >= HELD) {
      const far = farthestFree();
      if (!far) break;
      release(far);
    }
    const building = recordOf(r);
    const frame = D.contextFrame(building);
    const group = new THREE.Group();
    group.name = `interior:${r.id}`;
    group.userData.streetKeep = true;    // T-4070: drawn by its own cull, never the street's
    group.position.set(frame.e, frame.y, -frame.n);
    group.quaternion.setFromAxisAngle(up, -(building.bearing_deg ?? 0) * Math.PI / 180);
    const patterns = res.mesh.patterns && B.patternMaterials(THREE, res.mesh.patterns, materialFor);
    const batches = B.toBatchedMeshes(THREE, res.mesh, patterns?.get ?? materialFor);
    for (const b of batches) { b.renderOrder = ROOM_ORDER; b.castShadow = false; b.receiveShadow = true; group.add(b); }
    // T-4114: the batches hold their own copy of every vertex; the prepared copy is let go (each
    // class keeps its parts and rooms, which the cull and the census read, and the daylight's panes)
    for (const c of res.mesh.classes) {
      c.position = c.normal = c.uv = c.index = null;
      if (c.color) c.color = null;
      if (c.pattern) c.pattern = null;
      if (c.finish) c.finish = null;
    }
    const entry = { id: r.id, r, res, frame, group, batches, patterns, doors: new Map(), things: [] };
    // T-4069: the rooms as cells, and the portals between them; shown nothing until the first cull
    if (C && res.mesh.classes.some((c) => c.cells)) {
      entry.graph = C.cellGraph(res.plan);
      for (const b of batches) B.drawRuns(b);   // neighbouring rooms in view drawn as one range
      B.showRooms(batches, new Set());
    }
    // T-4116: its furniture and dressing, instanced from the shared kit (none drawn until the first cull, as the rooms)
    if (FD && res.furniture?.draws?.length) {
      entry.furniture = FD.furnitureOf(THREE, modelKitOf(), res.furniture, materialFor, ROOM_ORDER, landmarkDetail(r, res));
      for (const m of entry.furniture.meshes) group.add(m);
      if (entry.furniture.contact) group.add(entry.furniture.contact);   // T-4075: the patches under what stands on the floor
      if (entry.graph) entry.furniture.show(new Set());
    }
    entry.walk = D.entryWalk(res, frame, { isOpen: (id) => entry.doors.get(id)?.isOpen() ?? false, ground });
    for (const d of res.bake.doors) {
      const p = passageFor(entry, d);
      if (p) bind(entry, d, p); else hang(entry, d);
    }
    group.updateMatrixWorld(true);
    scene.add(group);
    lightUp(entry);   // T-4072: use the worker’s bake or finish it a slice a frame
    entries.set(r.id, entry);
    if (entry.furniture?.detail) detailedEntries++;
    cutGround();
    cutShells();
    census.installed++;
    census.installMs.push(now() - t0);
    return entry;
  }
  /** A leaf's stiles, rails and panels as one geometry, its origin at the hinge and the foot (door.mjs leafMesh). */
  function leafGeometry(w, h) {
    const m = D.leafMesh(w, h), geo = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) geo.setAttribute(k, new THREE.BufferAttribute(m[k], n));
    geo.setIndex(new THREE.BufferAttribute(m.index, 1));
    return geo;
  }
  /**
   * T-4440: the house-doors layer's own door at a street door of a prepared building (the same
   * structure's passage whose leaf hangs within PASSAGE_M of the doorway's middle), or null.
   * A 1904 house's front door is its photo-matched leaf, swung by Interact and by the people who
   * come and go through it (house-doors.js); the rooms behind it open when it does.
   */
  function passageFor(entry, d) {
    const list = typeof passages === 'function' ? passages() : passages;
    if (!Array.isArray(list) || !list.length) return null;
    const p = entry.res.plan.portals.find((q) => q.id === d.portal);
    if (!p?.edge) return null;
    const [me, mn] = D.toWorld(entry.frame, (p.edge[0][0] + p.edge[1][0]) / 2, (p.edge[0][1] + p.edge[1][1]) / 2);
    let best = null, bd = PASSAGE_M;
    for (const q of list) {
      if (q?.structureId !== entry.id || q.leafless || typeof q.isOpen !== 'function') continue;
      const at = q.way?.()?.leaf;
      if (!at) continue;
      const dd = Math.hypot(at.e - me, at.n - mn);
      if (dd < bd) { bd = dd; best = q; }
    }
    return best;
  }
  function bind(entry, d, passage) {
    const p = entry.res.plan.portals.find((q) => q.id === d.portal);
    const [me, mn] = D.toWorld(entry.frame, (p.edge[0][0] + p.edge[1][0]) / 2, (p.edge[0][1] + p.edge[1][1]) / 2);
    const thing = { id: passage.id, structureId: entry.id, kind: 'door', at: [me, mn], passage: true,
      get swing() { return passage.swing ?? 0; }, get state() { return passage.isOpen() ? 'open' : 'closed'; } };
    // A front door the house's model cuts through its wall (house-doors.js hangs it with a dark
    // vestibule behind) opens straight on the hall once the vestibule is hidden. A back door the back
    // yards draw on a wall with no hole in it (a casing and a dark plate) is given the doorway's mask, as a
    // hung door's, so the rooms show through it while it stands open.
    let real = false;
    try { real = vestibule?.(passage.id, false) === true; } catch (error) { problems.push(`interiors: vestibule: ${error.message}`); }
    const mask = real ? null : maskOf(entry, d, D.leafOf(entry.res.plan, d));
    // the house's own leaf drawn with the rooms, before the mask, so it stays seen as it swings in
    const leafMeshes = [];
    for (const pv of [].concat(passage.outline?.() ?? [])) pv?.traverse?.((o) => { if (o.isMesh) leafMeshes.push([o, o.renderOrder]); });
    for (const [o] of leafMeshes) o.renderOrder = ROOM_ORDER;
    entry.unbind = (entry.unbind ?? []).concat(() => { for (const [o, r] of leafMeshes) o.renderOrder = r; });
    entry.doors.set(d.portal, { thing, passage, isOpen: () => passage.isOpen(),
      setSwing() {}, within() {}, sync() { if (mask) mask.visible = (passage.swing ?? 0) > 0; }, leaf: null, pivot: null, mask });
    if (real) (entry.bound ??= []).push(passage.id);
  }
  /** The doorway's depth mask (see the header), MASK_PROUD_M before the wall's face, shown while its leaf is off its frame. */
  function maskOf(entry, d, leaf) {
    const [a, b] = leaf.edge, n = d.normal, p = MASK_PROUD_M;
    const v = [[a[0] + n[0] * p, leaf.foot, a[1] + n[1] * p], [b[0] + n[0] * p, leaf.foot, b[1] + n[1] * p],
      [b[0] + n[0] * p, leaf.head, b[1] + n[1] * p], [a[0] + n[0] * p, leaf.head, a[1] + n[1] * p]];
    // wound to face out of the building (its front face is the street's side)
    const L = [b[0] - a[0], b[1] - a[1]], faceOut = (-L[1] * n[0] + L[0] * n[1]) > 0;
    const order = faceOut ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const maskGeo = new THREE.BufferGeometry();
    maskGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v.flat()), 3));
    maskGeo.setIndex(order);
    const mask = new THREE.Mesh(maskGeo, maskMaterial);
    mask.renderOrder = MASK_ORDER;
    mask.name = `interior_door_mask:${entry.id}:${d.portal}`;
    mask.castShadow = false; mask.receiveShadow = false;
    mask.visible = false;
    entry.group.add(mask);
    return mask;
  }
  /**
   * Whether a doorway's mark could show its line to the eye now (the sphere `r` about world e, y, n).
   * From the street, always. From within the door's own building (`within`: the eye for which its
   * shut leaf is drawn, leaves()), never: the mark stands outside the wall, before the mask, and from
   * the rooms the leaf and the wall cover it. From the rooms of another building, where their
   * openings look out on it (the outlook, T-4070). The line is depth-tested, so a mark behind a wall
   * showed nothing and was still a draw: from a stair hall that saw none of them, the nearest doors'
   * lines were five of a phone's 60 draws inside (the interior-memory gate, 2026-12-25).
   */
  function markSeen(entry, within, e, y, n, r) {
    if (within) return false;
    if (!look.at || look.at === entry || !look.draw) return true;
    return !!look.draw(e, y, -n, r);
  }
  function hang(entry, d) {
    const leaf = D.leafOf(entry.res.plan, d);
    const h = leaf.head - leaf.foot;
    // Kevin, 2026-12-17 (the Palmer House's State Street door): one leaf as wide as a hotel's
    // doorway swung most of its width into the lobby and stood in the way. A doorway wider than
    // PAIR_M is hung as a pair, a leaf on each jamb, each half its width, opening apart.
    const pair = leaf.width > PAIR_M, w = pair ? leaf.width / 2 : leaf.width;
    const hangLeaf = (at, suffix) => {
      const mesh = new THREE.Mesh(leafGeometry(w, h), leafMaterial());
      mesh.renderOrder = ROOM_ORDER;
      mesh.name = `interior_leaf:${entry.id}:${d.portal}${suffix}`;
      const p = new THREE.Object3D();
      p.position.set(at[0], leaf.foot, at[1]);
      p.add(mesh);
      entry.group.add(p);
      return p;
    };
    const pivot = hangLeaf(leaf.hinge, '');
    const [ea, eb] = leaf.edge;
    const pivot2 = pair ? hangLeaf([eb[0] + leaf.inward[0] * D.LEAF_INSET_M, eb[1] + leaf.inward[1] * D.LEAF_INSET_M], ':pair') : null;
    // the opening, cut through the painted door for the eye (see the header)
    const [a, b] = leaf.edge, n = d.normal, p = MASK_PROUD_M;
    const mask = maskOf(entry, d, leaf);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), out = p + DOOR_MARK_M / 2 + 0.005;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(len, h, DOOR_MARK_M), markMaterial);
    mark.position.set((a[0] + b[0]) / 2 + n[0] * out, (leaf.foot + leaf.head) / 2, (a[1] + b[1]) / 2 + n[1] * out);
    mark.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    mark.visible = false;
    mark.userData.outlineOnly = true;
    mark.name = `interior_door_mark:${entry.id}:${d.portal}`;
    entry.group.add(mark);
    const portal = entry.res.plan.portals.find((q) => q.id === d.portal);
    const side = portal?.exterior?.side;
    const [me, mn] = D.toWorld(entry.frame, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    const thing = {
      // T-4097: the building's own door, so the walls (sound-walls.js) hear the street through it as it opens
      id: `interior:${entry.id}:${d.portal}`, structureId: entry.id, kind: 'door', name: side === 0 || side === 'front' ? 'Front door' : side === 1 || side === 'back' ? 'Back door' : 'Door',
      states: ['closed', 'open'], state: 'closed', at: [me, mn], reach: D.REACH_M, swing: 0,
      // the doorway, in front of the mask (use-outline.js); Kevin 2026-12-11. Only where the eye could see it (markSeen)
      outline: () => (markSeen(entry, seenFrom, me, entry.frame.y + (leaf.foot + leaf.head) / 2, mn, Math.hypot(len, h) / 2) ? mark : null),
      actions: {
        closed: [{ id: 'open', label: 'Open door', to: 'open',
          steps: [{ label: 'Opening', seconds: D.SWING_S, run: (t) => setSwing(t) }] }],
        open: [{ id: 'close', label: 'Close door', to: 'closed',
          refuse: () => (inSweep() ? 'Step out of the doorway first' : null),
          steps: [{ label: 'Closing', seconds: D.SWING_S, run: (t) => setSwing(1 - t) }] }],
      },
    };
    function setSwing(t) {
      thing.swing = t;
      const [dx, dz] = leaf.pose(D.eased(t));
      pivot.rotation.y = Math.atan2(-dz, dx);
      pivot.updateMatrixWorld(true);
      if (pivot2) {
        // the second leaf: from its jamb back along the opening, turned inward the same way
        const th = (D.OPEN_DEG * Math.PI / 180) * Math.max(0, Math.min(1, D.eased(t)));
        const bx = -leaf.along[0] * Math.cos(th) + leaf.inward[0] * Math.sin(th);
        const bz = -leaf.along[1] * Math.cos(th) + leaf.inward[1] * Math.sin(th);
        pivot2.rotation.y = Math.atan2(-bz, bx);
        pivot2.updateMatrixWorld(true);
      }
      // Kevin, 2026-12-11 (N. Clark St at Kinzie, riding the horse car): "the door fronts ...
      // flashed on and off as we passed". Shut, the opening is not cut: the street's own painted
      // door stands. Only a leaf off its frame needs the opening, so a building prepared or let go
      // 40 m out never changes how its front looks (and see leaves() for the leaf itself).
      mask.visible = t > 0;
      pivot.visible = t > 0 || seenFrom;
      if (pivot2) pivot2.visible = pivot.visible;
    }
    let seenFrom = false;
    /** Whether the eye is within the building (leaves()): a shut leaf is drawn only for it. */
    function within(v) {
      if (seenFrom === v) return;
      seenFrom = v;
      pivot.visible = thing.swing > 0 || v;
      if (pivot2) pivot2.visible = pivot.visible;
    }
    /** The visitor within the leaf's sweep, on the room's side of the door. */
    function inSweep() {
      const s = visitor(), [x, z] = D.toPlan(entry.frame, s.e, s.n);
      const dx = x - leaf.hinge[0], dz = z - leaf.hinge[1];
      return Math.hypot(dx, dz) < leaf.width + 0.35 && dx * leaf.inward[0] + dz * leaf.inward[1] > -0.35;   // a pair's sweep lies inside the single leaf's
    }
    setSwing(0);
    const isOpen = () => thing.state === 'open' && !thing.running;
    entry.doors.set(d.portal, { thing, isOpen, setSwing, within, leaf, pivot, pivot2, mask });
    if (interactions) { interactions.add(thing); entry.things.push(thing.id); }
  }
  /** Whether the visitor is on a prepared building's floors (its rooms, its threshold) or its stoop. */
  function holds(x) {
    const s = visitor();
    return !!x.walk.standAt(s.e, s.n, s.groundY) || x.walk.treadAt(...D.toPlan(x.frame, s.e, s.n)) !== null;
  }
  /**
   * Whether the visitor is at a prepared building's door, on its stoop or inside it: no job is
   * started and nothing is built then, so the crossing's frames carry nothing but the walk.
   */
  function busy() {
    const s = visitor();
    for (const x of live()) {
      if (holds(x)) return true;
      for (const d of x.doors.values()) if (Math.hypot(d.thing.at[0] - s.e, d.thing.at[1] - s.n) < D.REACH_M + 2) return true;
    }
    return false;
  }
  function farthestFree() {
    const s = visitor();
    let best = null, bd = -1;
    for (const x of live()) {
      if (holds(x)) continue;
      const [fe, fn] = frontOf(x.r), d = Math.hypot(fe - s.e, fn - s.n);
      if (d > bd) { bd = d; best = x; }
    }
    return best;
  }
  /**
   * T-4075: the town's field lies level with a ground floor laid at the base, and drew over the
   * boards (the slice's sales floor read as paving). Each held building's footprint, a few
   * centimetres inside its walls, is cut out of the field while its rooms are held.
   */
  function cutGround() {
    if (!groundCut) return;
    const cuts = [];
    for (const x of entries.values()) {
      const fp = x.res?.plan?.footprint, lv = x.res?.plan?.levels?.[0];
      if (!fp?.width_m || !fp?.depth_m || !lv) continue;
      // T-4579: an early building of several parts is cut by each part's own box, at that part's ground floor
      const parts = partsOf(x.res.plan);
      if (parts) {
        for (const q of parts) {
          const g = GROUND_CUT_INSET_M, y = x.frame.y + (q.levels?.[0]?.floor_m ?? lv.floor_m);
          cuts.push({ id: `${x.id}:${q.id}`, floor_y: y,
            pts: [[q.x0 + g, q.z0 + g], [q.x1 - g, q.z0 + g], [q.x1 - g, q.z1 - g], [q.x0 + g, q.z1 - g]].map(([px, pz]) => D.toWorld(x.frame, px, pz)) });
        }
        continue;
      }
      // T-4632: and how high another building's pieces are cut out of it: to its eave (the storeys' own heights where a plan names none)
      const storeys = x.res.plan.levels.filter((l) => !l.roof), last = storeys[storeys.length - 1] ?? lv;
      const eave = Number.isFinite(fp.eave_m) ? fp.eave_m : last.floor_m + (last.height_m ?? 0);
      const hw = fp.width_m / 2, hd = fp.depth_m / 2, g = GROUND_CUT_INSET_M;
      const boxes = separateFootings(fp) ?? [{ x0: -hw, x1: hw, z0: -hd, z1: hd }];
      for (const q of boxes) {
        cuts.push({ id: q.id ? `${x.id}:${q.id}` : x.id, floor_y: x.frame.y + lv.floor_m, top_y: x.frame.y + eave,
          pts: [[q.x0 + g, q.z0 + g], [q.x1 - g, q.z0 + g], [q.x1 - g, q.z1 - g], [q.x0 + g, q.z1 - g]]
            .map(([px, pz]) => D.toWorld(x.frame, px, pz)) });
      }
    }
    try { groundCut(cuts); } catch (error) { problems.push(`interiors: ground cut: ${error.message}`); }
  }
  // The two DeKoven cottages share a plan. Cutting the whole enclosing
  // rectangle exposed water along the narrower front cottage. Use separate
  // cuts only for two disjoint, axis-aligned ground rectangles. Joined wings
  // retain their shared cut, and two boxes per held plan fit HOLD_CUT_MAX.
  function separateFootings(fp) {
    if (!Array.isArray(fp.parts) || fp.parts.length !== 2) return null;
    for (const { polygon: p, levels } of fp.parts) {
      if (levels && !levels.includes(0)) return null;
      if (p?.length !== 4 || !p.every(([x, z], i) => {
        const [u, v] = p[(i + 1) % 4];
        return (x === u) !== (z === v);
      })) return null;
    }
    const [a, b] = partsOf(fp);
    return a.x1 < b.x0 || b.x1 < a.x0 || a.z1 < b.z0 || b.z1 < a.z0 ? [a, b] : null;
  }
  /** T-4579: the parts of an early building of several parts (compound.mjs `plan.parts`), each with its
   *  bounds in the plan's frame and its own levels; null for a building of one rectangle. */
  function partsOf(plan) {
    if (!Array.isArray(plan?.parts) || plan.parts.length < 2) return null;
    return plan.parts.filter((q) => Array.isArray(q.polygon) && q.polygon.length >= 3).map((q) => {
      const xs = q.polygon.map((p) => p[0]), zs = q.polygon.map((p) => p[1]);
      return { id: q.id, levels: q.levels, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    });
  }
  /** T-4086: the held landmarks' shells, cut round a visitor inside their rooms (buildings.js setShellCut). */
  function cutShells() {
    if (!shellCut) return;
    const cuts = [];
    for (const x of entries.values()) {
      const fp = x.res?.plan?.footprint, lvs = x.res?.plan?.levels;
      if (!x.r.landmark || !fp?.width_m || !lvs?.length) continue;
      const [e0, n0] = D.toWorld(x.frame, 0, 0), [e1, n1] = D.toWorld(x.frame, 1, 0);
      const sunk = Math.max(0, ...(x.res.plan.rooms ?? []).map((r) => (r.level === 0 ? r.sunk_m ?? 0 : 0)));
      const top = lvs[lvs.length - 1];
      const y0 = x.frame.y + lvs[0].floor_m - sunk - 0.3, y1 = x.frame.y + top.floor_m + top.height_m;
      // T-4579: an early building of several parts (compound.mjs) is cut by each part's own box
      const parts = partsOf(x.res.plan);
      if (parts) {
        for (const q of parts) {
          const [ce, cn] = D.toWorld(x.frame, (q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2);
          const qt = q.levels?.length ? q.levels[q.levels.length - 1] : top;
          cuts.push({ id: `${x.id}:${q.id}`, e: ce, n: cn, axis: [e1 - e0, n1 - n0], hw: (q.x1 - q.x0) / 2, hd: (q.z1 - q.z0) / 2,
            y0, y1: Math.max(y1, x.frame.y + qt.floor_m + qt.height_m) });
        }
        continue;
      }
      // T-4583: an authored landmark's parts give way together (the Glessner hall's bow seen from the
      // hall); a 1904 Prairie house's do not, its rooms filling its walls to their outer face
      const group = x.r.house1904 ? null : x.id;
      // T-4583: rooms drawn inside a thick wall (the Glessner House's granite) leave the exterior's own
      // sashes and panes standing between their windows and the street: the cut reaches out to its face
      const out = x.r.landmark.cut_m > 0 ? x.r.landmark.cut_m : 0;
      cuts.push({ id: x.id, e: e0, n: n0, axis: [e1 - e0, n1 - n0], hw: fp.width_m / 2 + out, hd: fp.depth_m / 2 + out, y0, y1, group });
      // T-4440: and each part standing out of the main body (a 1904 house's rear wings), by its bounds
      for (const q of fp.parts ?? []) {
        if (!Array.isArray(q.polygon) || q.polygon.length < 3) continue;
        const xs = q.polygon.map((p) => p[0]), zs = q.polygon.map((p) => p[1]);
        const qx0 = Math.min(...xs), qx1 = Math.max(...xs), qz0 = Math.min(...zs), qz1 = Math.max(...zs);
        if (qx0 >= -fp.width_m / 2 - 1e-6 && qx1 <= fp.width_m / 2 + 1e-6 && qz0 >= -fp.depth_m / 2 - 1e-6 && qz1 <= fp.depth_m / 2 + 1e-6) continue;
        const [ce, cn] = D.toWorld(x.frame, (qx0 + qx1) / 2, (qz0 + qz1) / 2);
        cuts.push({ id: `${x.id}:${q.id}`, e: ce, n: cn, axis: [e1 - e0, n1 - n0], hw: (qx1 - qx0) / 2 + out, hd: (qz1 - qz0) / 2 + out, y0, y1, group });
      }
    }
    try { shellCut(cuts); } catch (error) { problems.push(`interiors: shell cut: ${error.message}`); }
  }
  function release(x) {
    entries.delete(x.id);
    if (x.furniture?.detail) detailedEntries--;
    for (const id of x.bound ?? []) { try { vestibule?.(id, true); } catch { /* the layer is gone */ } }   // T-4440
    for (const f of x.unbind ?? []) f();
    cutGround();
    cutShells();
    scene.remove(x.group);
    // T-4116: the shared model kit's geometry is no building's to dispose
    x.group.traverse((o) => { if (o.geometry && !o.geometry.userData?.sharedKit) o.geometry.dispose?.(); if (o.isBatchedMesh) o.dispose?.(); });
    x.furniture?.dispose();
    x.lampFix?.dispose();   // T-4075
    for (const id of x.things) interactions?.remove(id);
    if (lampThing?.x === x) { interactions?.remove(lampThing.thing.id); lampThing = null; }   // T-4096
    if (x.light) figures.release(x.light.draw);
    x.light?.dispose();   // T-4072
    x.patterns?.dispose();
    people?.release(x);   // T-4094
    census.released++;
  }

  const now = () => (globalThis.performance?.now ? performance.now() : Date.now());

  // --- people who came in from the street (the owner, 2026-12-25: "he looks pretty white inside") ---
  const figures = createRoomFigures({ lightAt(e, n, y) {
    for (const x of live()) if (x.light?.draw?.lit && x.walk.near(e, n) && D.inRoom(x.res, x.frame, e, n, y)) return x.light.draw;
    return null;
  } });
  function figuresNow() {
    const lit = live().filter((x) => x.light?.draw?.lit);
    if (lit.length && townsfolk) figures.update(townsfolk(), (e, n) => lit.some((x) => x.walk.near(e, n)));
  }

  // --- T-4069: the rooms in view --------------------------------------------------------------
  // How far the view stands from the visitor's own eye (a Camera modes view behind them), as
  // seenFrom() last had it; [0, 0, 0] in the ordinary walk.
  const away = [0, 0, 0];
  let culledAt = null;
  let roomDraws = 0, drawCeiling = 0;
  /** The visitor's eye where walker.js apply() puts the camera (its bob and step ease included). */
  function ownEye() {
    const s = visitor();
    return { e: s.e, n: s.n, y: (s.eyeY ?? s.groundY) + (s.bob ?? 0) + (s.flying ? 0 : (s.stepEase ?? 0)) };
  }
  /** The eye the frame is seen from. */
  function eyeOf() {
    const s = ownEye();
    return { e: s.e + away[0], n: s.n + away[1], y: s.y + away[2] };
  }
  /** The room (plan.rooms index) the visitor's own eye is in, or undefined: the view may be in the next one. */
  function standsIn(x) {
    if (!Array.isArray(x.view?.start) || !x.view.start.length) return undefined;
    if (!away[0] && !away[1] && !away[2]) return x.view.start[0];
    const s = ownEye(), [px, pz] = D.toPlan(x.frame, s.e, s.n);
    return C.roomsAt(x.graph, px, s.y - x.frame.y, pz)[0];
  }
  /**
   * The rooms that are one space with the eye's: the room it stands in and those joined to it by an
   * open bay or a double-height void (a hall and its circles, a lobby and its open shops). Their
   * furniture is kept before what lies beyond (models.mjs drawsInView), so the opera house's
   * parquet chairs stay drawn from the dress circle (Kevin, 2026-12-17). Null outside.
   */
  function focusRooms(x) {
    if (!Array.isArray(x.view?.start) || !x.view.start.length) return null;
    const out = new Set(x.view.start);
    for (const i of x.view.start) for (const l of x.graph.adj?.[i] ?? []) {
      if (l.kind === 'open' || l.kind === 'void') out.add(l.to);
    }
    return out;
  }
  /** Draw each prepared building's rooms in view from the eye, and no other. */
  function cull() {
    if (!C) return;
    const t0 = now(), eye = eyeOf();
    culledAt = eye;
    let drawn = 0;
    const inView = [];
    for (const x of live()) {
      if (!x.graph) continue;
      const [px, pz] = D.toPlan(x.frame, eye.e, eye.n);
      // a street door's leaf, drawn shut, closes it; every other portal is an opening
      const shut = (id) => { const d = x.doors.get(id); return !!d && !(d.thing.swing > 0); };
      x.view = C.visibleRooms(x.graph, { x: px, y: eye.y - x.frame.y, z: pz }, { shut });
      const rooms = B.showRooms(x.batches, x.view.rooms);
      drawn += rooms;
      // T-4075: the lamps of the rooms in view (two draws at most)
      const lamps = x.lampFix ? x.lampFix.show(x.view.rooms) : 0;
      drawn += lamps;
      // T-4075: the sun's patches on the levels in view, and each street door's leaf and mask while
      // its rooms are in view, are draws of the interior's too (the phone's ceiling counts them)
      const levels = new Set();
      for (const i of x.view.rooms) { const r = x.res.plan.rooms[i]; if (r) levels.add(r.level); }
      x.sunLevels = levels;
      const sun = x.light?.draw?.lit ? x.light.draw.showSun(x.view.rooms.size > 0, levels) : 0;
      const doors = x.view.rooms.size > 0 ? 2 * (x.doors?.size ?? 0) : 0;
      drawn += sun + doors;
      if (x.furniture) inView.push([x, px, pz]);
    }
    // T-4094: the people in the rooms in view, before the furniture, within the same allowance
    // (a figure is several draws; the furniture is given what the people leave)
    // the interior's draw ceiling by the device's detail (models.mjs DRAWS_INSIDE_BY_TIER; the phone's 60 without one)
    const ceiling = (typeof drawsInside === 'function' ? drawsInside() : drawsInside) ?? FD?.DRAWS_INSIDE ?? Infinity;
    if (people) for (const x of live()) if (x.view) drawn += people.show(x, eye, Math.max(0, ceiling - drawn));
    // T-4116: the furniture of the rooms in view, within what the rooms, lamps, sun and doors of
    // every building leave of the interior's draws (the ceiling is the frame's, not a building's)
    for (const [x, px, pz] of inView) {
      const focus = focusRooms(x);
      const made = x.furniture.show(x.view.rooms, [px, eye.y - x.frame.y, pz], Math.max(0, ceiling - drawn), focus);
      drawn += made;
      census.furnitureMax = Math.max(census.furnitureMax, made);
      census.furnitureDroppedMax = Math.max(census.furnitureDroppedMax, x.furniture.dropped.length);
    }
    roomDraws = drawn;
    drawCeiling = ceiling;
    census.drawnMax = Math.max(census.drawnMax, drawn);
    census.cullMsMax = Math.max(census.cullMsMax, now() - t0);
  }

  /**
   * Kevin, 2026-12-11: a shut street door's leaf is drawn only for an eye within its building (on its
   * floors or inside its walls). It hangs a few centimetres inside the wall's face, and a shop's
   * painted doorway is set back in its front (half a metre to most of a metre on the frame shops),
   * so from the street a shut leaf stood in front of the doorway, a flat brown slab, there while
   * the building was prepared and gone when it was let go. Off its frame it is always drawn.
   */
  function leaves() {
    const s = visitor();
    for (const x of live()) {
      // the rooms in view (cull) say it where they are drawn; else the visitor's own footing
      const v = x.view ? x.view.all || (Array.isArray(x.view.start) && x.view.start.length > 0)
        : holds(x) || D.inRoom(x.res, x.frame, s.e, s.n, s.groundY);
      for (const d of x.doors.values()) { d.within(!!v); d.sync?.(); }
    }
  }

  // --- T-4072: the rooms' own light -------------------------------------------------------------
  // The entry worker returns the probe transfer and first hour with the mesh.
  // With no worker we bake a slice a frame. A change of hour or lamp reuses
  // the transfer and recomposes the grid, reflections and sunlight in slices.
  // The eye's room is metered every frame and the exposure eased over ADAPT_S.
  // Without the libraries (a test's own libs) nothing here runs and the rooms keep the street's light.
  const LI = libs.light ?? null, LT = libs.lit ?? null, DL = libs.daylight ?? null;
  const lightOn = !!(LI && LT && libs.lamps);
  const lightFinishes = lightOn ? LI.finishesOf(library) : null;
  census.light = { bakes: 0, baked: 0, bakeMs: [], bakeSlices: [], relights: 0, relightMs: [], relightSlices: [],
    sliceMsMax: 0, sliceMs: [], meterMsMax: 0, probes: 0, gpuBytes: 0, stops: null };
  let stopsNow = null;
  const balanceNow = [1, 1, 1];   // T-4529: the eye's white balance, eased with its stops
  function lightUp(entry) {
    if (!lightOn) return;
    const plan = entry.res.plan, panes = entry.res.mesh.daylight?.panes ?? [];
    const bake = LI.createLightBake({ plan, panes, kit: libs.lamps, finishes: lightFinishes, prepared: entry.res.transfer });
    if (entry.res.transfer) {
      entry.res.transfer = null;
      census.light.baked++;
      census.light.bakeMs.push(bake.ms);
      census.light.bakeSlices.push(bake.slices);
    }
    // T-4075: the lamps seen, their fittings lit by the rooms as the furniture is
    if (libs.lampDraw && bake.lamps.length) {
      try {
        const metal = plan.rooms.some(r => r.kind?.startsWith('hotel_')) ? 'brass' : 'cast_iron';
        const bodies = FD && generated && modelKit ? { models: libs.kits.models, of: (id) => modelKit.generatedOf(id) } : null;
        entry.lampFix = libs.lampDraw.lampFixturesOf(THREE, bake.lamps, plan, libs.lamps, materialFor(metal), ROOM_ORDER, bodies);
        for (const m of entry.lampFix.meshes) entry.group.add(m);
        if (entry.graph) entry.lampFix.show(new Set());
      } catch (error) { problems.push(`interiors: lamps drawn: ${error.message}`); entry.lampFix = null; }
    }
    const draw = LT.createEntryLight({ THREE, group: entry.group,
      batches: [...entry.batches, ...(entry.furniture?.meshes ?? []), ...(entry.lampFix?.meshes ?? []),
        ...[...(entry.doors?.values() ?? [])].flatMap((d) => [d.pivot?.children[0], d.pivot2?.children[0]]).filter(Boolean)], glassT: LI.GLASS_T });
    entry.light = { bake, draw, job: null, sig: null, value: null, panes, dispose() { draw.dispose(); } };
    census.light.bakes++;
    census.light.probes = Math.max(census.light.probes, bake.layout.count);
  }
  /** The street's light now, and a signature that moves when it moves enough to relight. */
  function daylightNow() {
    const d = world?.interiorDaylight?.();
    if (!d) return null;
    const q = (v, s) => Math.round(v / s);
    const sig = [...d.keyDir.map((v) => q(v, 0.01)), q(Math.log2(1e-6 + LI.luminance(d.key)), 0.05),
      q(Math.log2(1e-6 + LI.luminance(d.fillUp)), 0.05), q(d.sunK, 0.02)].join(',');
    return { d, sig };
  }
  function* relightWork(x, day) {
    // The clock or a lamp may have changed while the entry was in flight.
    // Reuse the transfer either way, but never install a stale hour.
    const first = x.res.initialLight;
    x.res.initialLight = null;
    const ready = first?.sig === day.sig && !x.light.bake.lampsSet.size;
    const d = ready ? first.d : day.d;
    const keyPlan = LI.toPlanDir(x.frame, d.keyDir);
    const daylight = x.res.mesh.daylight;
    let patches = [], value;
    if (ready) value = first.value;
    else {
      if (DL && d.sunK > 0 && daylight) patches = yield* DL.projectingSun(daylight, keyPlan.map(v => -v));
      yield;
      value = yield* LI.relighting(x.light.bake, x.res.plan, { daylight: { ...d, keyPlan }, patches, finishes: lightFinishes, panes: x.light.panes });
    }
    // the hour's light on the page, a piece a frame: the textures and materials, then the sun's
    // patches built hidden a class and level a frame, then shown in the last hour's place
    yield;
    const L = x.light;
    yield* L.draw.applying(value, L.bake.layout);
    L.value = { ...value, sh: null };   // the coefficients are packed: the meter is all the page keeps
    x.lampFix?.glow(value, LI.asDaylight(d).lampScale);   // T-4075: the globes burn with the rooms' lamps
    if (ready) {
      for (const g of first.buffers) { yield; L.draw.stageSun(g, keyPlan, d.key); }
    }
    const levels = [...new Set(patches.map(p => p.level))];
    for (const level of levels) {
      yield;
      for (const g of DL.patchBuffers(patches.filter((p) => p.level === level))) { yield; L.draw.stageSun(g, keyPlan, d.key); }
    }
    // the air the sun crosses on its way in, a level at a time, shown with the patches
    if (DL?.projectingShafts && d.sunK > 0 && daylight && L.draw.stageShaft) {
      const shafts = yield* DL.projectingShafts(daylight, keyPlan.map(v => -v), x.res.plan);
      for (const g of shafts) { yield; L.draw.stageShaft(g, d.key, d.sunK); }
    }
    yield;
    L.draw.commitSun();
    return value;
  }
  function relight(dt) {
    if (!lightOn) return;
    const t0 = now();
    const day = daylightNow();
    // the nearest building's work first, all of them within one budget
    const s = visitor();
    const order = live().filter((x) => x.light).sort((a, b) => {
      const [ae, an] = frontOf(a.r), [be, bn] = frontOf(b.r);
      return Math.hypot(ae - s.e, an - s.n) - Math.hypot(be - s.e, bn - s.n);
    });
    let worked = false;
    for (const x of order) {
      const left = LI.SLICE_MS - (now() - t0);
      if (left <= 0) break;
      const L = x.light;
      if (!L.bake.done) {
        worked = true;
        if (L.bake.step(left)) { census.light.baked++; census.light.bakeMs.push(L.bake.ms); census.light.bakeSlices.push(L.bake.slices); }
        continue;
      }
      if (!L.job && day && day.sig !== L.sig) { L.job = LI.job(relightWork(x, day), now); L.sig = day.sig; }
      if (L.job) worked = true;
      if (L.job && L.job.step(left)) {
        L.job = null;
        census.light.relights++;
        census.light.gpuBytes = Math.max(census.light.gpuBytes, L.draw.bytes);
      }
      if (L.draw.lit) L.draw.showSun(!!x.view && (x.view.rooms?.size ?? 0) > 0, x.sunLevels ?? null);
    }
    const t1 = now();
    census.light.sliceMsMax = Math.max(census.light.sliceMsMax, t1 - t0);
    if (worked && census.light.sliceMs.length < 4096) census.light.sliceMs.push(t1 - t0);   // the frames that baked or relit
    meter(dt, day?.d);
    census.light.meterMsMax = Math.max(census.light.meterMsMax, now() - t1);
  }
  // --- T-4097: the fire, when its clock reaches a building with someone inside ---------------
  // Nothing moves the visitor or shuts the building: the rooms take the fire's light, flickering,
  // and char as the street's shell does (city-fire stateAt at the building, read four times a
  // second); the roar comes through the walls as any sound does (sound-walls.js).
  const FIRE_S = 0.25;
  const FIRE_RGB = [3.2, 1.25, 0.32];   // the fire's light in a room at full heat (the probes' irradiance units)
  const fireFace = () => (typeof fire === 'function' ? fire() : fire);
  census.fire = { burning: 0, burningMax: 0, glowMax: 0, charMax: 0 };
  let fireSince = FIRE_S, fireT = 0;
  function fireNow(dt) {
    fireT += Math.max(0, dt);
    fireSince += Math.max(0, dt);
    const read = fireSince >= FIRE_S;
    if (read) fireSince = 0;
    const F = fireFace();
    let burning = 0;
    for (const x of live()) {
      if (read || !x.fire) {
        let st = null;
        try { st = F?.stateAt?.(x.r.e, x.r.n) ?? null; } catch { st = null; }
        const on = !!st && (st.phase === 'burning' || st.phase === 'burnt');
        x.fire = { phase: st?.phase ?? 'none', heat: on ? +st.heat || 0 : 0, char: on ? +st.char || 0 : 0,
          embers: on ? +st.embers || 0 : 0, smoke: on ? +st.smoke || 0 : 0, glow: 0 };
      }
      const f = x.fire, hot = Math.max(f.heat, 0.35 * f.embers);
      const flick = hot > 0 ? 0.78 + 0.14 * Math.sin(fireT * 11.3) + 0.08 * Math.sin(fireT * 23.7 + 1.3) : 0;
      f.glow = hot * flick;
      x.light?.draw?.setFire?.(FIRE_RGB.map((c) => c * f.glow), f.char);
      if (f.heat > 0.05) burning++;
      census.fire.glowMax = Math.max(census.fire.glowMax, f.glow);
      census.fire.charMax = Math.max(census.fire.charMax, f.char);
    }
    census.fire.burning = burning;
    census.fire.burningMax = Math.max(census.fire.burningMax, burning);
  }

  /** The eye's room metered, and the exposure eased toward it (eye adaptation). */
  function meter(dt, d) {
    if (!world?.setIndoorStops || !d) return;
    const s = visitor();
    let target = null, hue = null;
    for (const x of live()) {
      const v = x.light?.value;
      if (!v || s.flying || !D.inRoom(x.res, x.frame, s.e, s.n, s.groundY)) continue;
      const start = Array.isArray(x.view?.start) ? x.view.start : null;
      const own = start?.length ? standsIn(x) ?? start[0] : null;
      const reading = own !== null ? LI.meterView(v.meter, own, x.view.rooms ?? [own]) : null;
      if (reading) { target = LI.meterStops(reading, d.exposure); hue = reading.hue ?? null; }
      break;
    }
    const ease = 1 - Math.exp(-Math.max(0, dt) / LI.ADAPT_S);
    // T-4529: the eye's white balance follows its room as its stops do, and lets go on the street
    if (LI.balanceOf) {
      const want = target === null ? [1, 1, 1] : LI.balanceOf(hue);
      for (let c = 0; c < 3; c++) {
        const next = balanceNow[c] + (want[c] - balanceNow[c]) * ease;
        balanceNow[c] = Math.abs(want[c] - next) < 1e-3 ? want[c] : next;
      }
      for (const x of live()) x.light?.draw?.setBalance?.(balanceNow);
      census.light.balance = balanceNow.map((v) => Math.round(v * 1000) / 1000);
    }
    if (target === null) return;
    stopsNow = stopsNow === null ? target : stopsNow + (target - stopsNow) * ease;
    census.light.stops = stopsNow;
    world.setIndoorStops(Math.round(stopsNow * 100) / 100);
  }

  // --- T-4070: the street through openings, and the exterior's pictures let go inside ---------
  const O = libs.outlook ?? null;
  const ST = O && street ? street : null;
  // now: the street as the eye sees it this frame; near: as it is seen from within a step or two
  // (outlook.mjs nearOutlook), which decides the pictures kept; both in the building's frame
  const look = { at: null, now: null, near: null, draw: null, keep: null, nearAt: null, since: Infinity, key: '' };
  census.street = { insideFrames: 0, some: 0, none: 0, outlookMsMax: 0, nearMsMax: 0, refreshes: 0 };
  const spheres = new WeakMap();
  const sphereOf = (o) => {
    let s = spheres.get(o);
    if (s === undefined) { s = ST.sphere(o); spheres.set(o, s); }
    return s;
  };
  const keepWorld = (x, y, z, r) => (look.keep ? look.keep(x, y, z, r) : true);
  const residency = () => (typeof ST?.residency === 'function' ? ST.residency() : ST?.residency ?? null);
  function outside() {
    if (!look.at) return;
    look.at = look.now = look.near = look.draw = look.keep = look.nowAt = look.drawn = look.kept = null;
    look.key = ''; look.since = Infinity;
    residency()?.setOutlook?.(null);
  }
  /** What of the street the eye sees, and what it would see a step or two on. */
  function outlookNow(dt) {
    if (!ST) return;
    let at = null;
    for (const x of live()) if (x.graph && x.view && !x.view.all && Array.isArray(x.view.start) && x.view.start.length) { at = x; break; }
    if (!at) { outside(); return; }
    const eye = eyeOf(), [px, pz] = D.toPlan(at.frame, eye.e, eye.n), p = { x: px, y: eye.y - at.frame.y, z: pz };
    const shut = (id) => { const d = at.doors.get(id); return !!d && !(d.thing.swing > 0); };
    let doorKey = '';
    for (const d of at.doors.values()) doorKey += d.thing.swing > 0 ? '1' : '0';
    const t0 = now();
    // the same eye (within a centimetre), the same doors: the same street, and what each mesh showed
    if (look.at !== at || look.doorKey !== doorKey || !look.nowAt || Math.hypot(p.x - look.nowAt.x, p.y - look.nowAt.y, p.z - look.nowAt.z) > 0.01) {
      look.now = O.outlook(at.graph, p, { shut, view: at.view });
      look.draw = look.now.street === 'all' ? null : O.worldTest(look.now, at.frame);
      look.drawn = new WeakMap(); look.nowAt = p; look.doorKey = doorKey;
    }
    const t1 = now();
    census.street.outlookMsMax = Math.max(census.street.outlookMsMax, t1 - t0);
    census.street.insideFrames++;
    if (look.now.street === 'some') census.street.some++; else if (look.now.street === 'none') census.street.none++;
    look.since += Math.max(0, dt);
    const moved = !look.nearAt || Math.hypot(p.x - look.nearAt.x, p.y - look.nearAt.y, p.z - look.nearAt.z) > 0.25;
    if (look.at !== at || moved || look.since >= SCAN_S) {
      look.near = O.nearOutlook(at.graph, p, { shut });
      look.keep = look.near.street === 'all' ? null : O.worldTest(look.near, at.frame);
      look.kept = new WeakMap();
      look.nearAt = p; look.since = 0;
      census.street.nearMsMax = Math.max(census.street.nearMsMax, now() - t1);
      const key = `${at.id}|${O.openingsOf(look.near)}|${Math.round(p.x * 2)},${Math.round(p.z * 2)},${Math.round(p.y)}`;
      const first = look.at !== at;
      look.at = at;
      // the landmarks' pictures (texture residency) are decided again when what is seen changes
      if (first || key !== look.key) { look.key = key; census.street.refreshes++; residency()?.setOutlook?.(keepWorld); }
    }
  }
  /** One frame of the exterior's pictures: what nothing seen draws goes, what is wanted comes back. */
  function releaseNow(dt) {
    if (!ST?.release) return;
    ST.release.update(dt, look.at ? (mesh) => {
      let k = look.kept?.get(mesh);
      if (k === undefined) {
        const s = sphereOf(mesh);
        k = !s || keepWorld(s[0], s[1], s[2], s[3]);
        look.kept?.set(mesh, k);
      }
      return k;
    } : null);
  }

  // --- T-4096: inspecting what a room holds, and its lamps ------------------------------------
  const IN = libs.inspect?.lib ?? null;
  const PICK_M = 12;          // how far into a room a look or a tap reaches
  const LAMP_REACH_M = 6;     // the lamps are worked from anywhere near one of them
  const pickRay = new THREE.Raycaster(), toLocal = new THREE.Matrix4(), po = new THREE.Vector3(), pd = new THREE.Vector3();
  const ndc0 = new THREE.Vector2(0, 0);
  /** The nearest piece or fitting in a room in view along the camera's ray: { id, record, point, distance } or null. */
  function pickAt(ndc, camera) {
    if (!IN || !libs.kits || !camera) return null;
    pickRay.setFromCamera(ndc ?? ndc0, camera);
    let best = null;
    for (const x of live()) {
      const pack = x.res.inspect;
      if (!pack?.n || (x.graph && !(x.view?.rooms?.size > 0))) continue;
      toLocal.copy(x.group.matrixWorld).invert();
      po.copy(pickRay.ray.origin).applyMatrix4(toLocal);
      pd.copy(pickRay.ray.direction).transformDirection(toLocal);
      const o = [po.x, po.y, po.z], d = [pd.x, pd.y, pd.z], rooms = x.graph ? x.view.rooms : null;
      const h = IN.pickPacked(pack, o, d, { far: best?.distance ?? PICK_M, rooms });
      if (!h || IN.blocksInspection(x.res.plan, x.graph, rooms, o, d, h.t, id => x.doors.get(id)?.thing.swing === 0)) continue;
      // A swinging leaf covers only part of its doorway. Test the leaf itself,
      // never the depth mask or the invisible mark for the interaction outline.
      pickRay.far = h.t;
      let blocked = false;
      for (const door of x.doors.values()) {
        if (!(door.thing.swing > 0)) continue;
        if ((door.pivot && pickRay.intersectObject(door.pivot).length)
          || (door.pivot2 && pickRay.intersectObject(door.pivot2).length)) { blocked = true; break; }
      }
      if (!blocked) best = { x, i: h.i, distance: h.t };
    }
    if (!best) return null;
    const { x, i } = best, plan = x.res.plan;
    const thing = IN.thingOf(x.res.inspect, i, { kits: libs.kits, plan });
    const record = IN.cardOf(thing, thing.set, { kits: libs.kits, sources: libs.inspect.sources, plan, id: `interior:${x.id}:${i}` });
    return { id: record.id, record, point: pickRay.ray.at(best.distance, new THREE.Vector3()), distance: best.distance };
  }
  let lampThing = null;       // { x, room, thing }
  /** The room the visitor stands in gets its lamps as a thing to light or put out (light.mjs lampsSet). */
  function lampsNow() {
    if (!lightOn || !interactions || !IN) return;
    const s = visitor();
    let here = null;
    if (!s.flying) for (const x of live()) {
      if (!x.light || !Array.isArray(x.view?.start) || !x.view.start.length) continue;
      if (!D.inRoom(x.res, x.frame, s.e, s.n, s.groundY)) continue;
      const ri = standsIn(x), room = x.res.plan.rooms[ri];
      if (room) here = { x, room, ri };
      break;
    }
    const id = here ? `interior:${here.x.id}:lamps:${here.room.id}` : null;
    if (lampThing && lampThing.thing.id !== id) { interactions.remove(lampThing.thing.id); lampThing = null; }
    if (!here) return;
    const L = here.x.light;
    const litNow = () => L.bake.lampsSet.get(here.room.id) ?? !!L.value?.lit?.[here.ri];
    if (lampThing) {
      const t = lampThing.thing;
      if (!t.running) t.state = litNow() ? 'lit' : 'out';
      return;
    }
    here.x.lamps ??= LI.lampsOf(here.x.res.plan, libs.lamps);
    const lamps = here.x.lamps.filter((l) => l.room === here.room.id);
    if (!lamps.length) return;
    const world = (l) => D.toWorld(here.x.frame, l.at[0], l.at[l.at.length - 1]);
    const set = (on) => { L.bake.lampsSet.set(here.room.id, on); L.sig = null; };
    const thing = {
      id, name: lamps.length === 1 ? `The ${lamps[0].kind.replace(/_/g, ' ')}` : 'The lamps', kind: 'lamp', states: ['out', 'lit'], state: litNow() ? 'lit' : 'out',
      at: world(lamps[0]), spots: lamps.map(world), reach: LAMP_REACH_M,
      actions: {
        out: [{ id: 'light', label: lamps.length === 1 ? 'Light the lamp' : 'Light the lamps', to: 'lit', steps: [{ label: 'Lighting', seconds: 0.6, run: (t) => { if (t >= 1) set(true); } }] }],
        lit: [{ id: 'put_out', label: lamps.length === 1 ? 'Put out the lamp' : 'Put out the lamps', to: 'out', steps: [{ label: 'Putting out', seconds: 0.4, run: (t) => { if (t >= 1) set(false); } }] }],
      },
    };
    interactions.add(thing);
    lampThing = { x: here.x, room: here.room, thing };
  }

  return {
    census, entries, crossing, subsurface, footprints, landmarks: landmarkRows,
    /** T-4115: the material a class is drawn in (the library's layer where the surfaces loaded). */
    materialFor,
    get pending() { return pending?.promise ?? null; },
    /** T-4581: settles once the cloth's patterns are drawn (or will not be). */
    clothReady,
    /** The printed notices and almanacs being painted or done (a promise), or null while no room hangs one. */
    get printsReady() { return modelKit?.printsAsked ?? null; },
    /** T-4069: draw the rooms in view now (update() does it every frame). */
    cull,
    /**
     * T-4094, T-4095: draw the people of the building the visitor is in or at, and let a knock at
     * its street door bring one of them (interior-people.js). `o`: { humans, inside (the town's
     * people and routines, data/humans/inside_1871.json), hour, date, tier }. Without
     * libs.occupants or a people layer it does nothing. Answers the people.
     */
    usePeople(o) {
      if (people || !libs.occupants || !o?.humans?.createActor) return people;
      const O = libs.occupants;
      people = createInteriorPeople({ ...o, lib: O, D, parent: scene, interactions, problems,
        routines: o.routines ?? o.inside?.routines ?? {}, pool: o.pool ?? (o.inside ? O.dressPool(o.inside) : null),
        entryOf: (id) => entries.get(id) ?? null, ground: layFigure });
      return people;
    },
    get people() { return people; },
    /** Read the town round the visitor now (the tests; update() does it on its own clock). */
    scan,
    /** One frame: choose and prepare, let go, and ease the crossing. */
    update(dt) {
      if (disposed) return 0;
      const s = visitor();
      sinceScan += Math.max(0, dt);
      if (sinceScan >= SCAN_S || !scanAt || Math.hypot(s.e - scanAt[0], s.n - scanAt[1]) >= SCAN_M) {
        sinceScan = 0; scanAt = [s.e, s.n];
        if (ready && !busy()) {
          const { r, res } = ready, [fe, fn] = frontOf(r);
          ready = null;
          if (Math.hypot(fe - s.e, fn - s.n) <= D.RELEASE_M && !entries.has(r.id) && roomFor(r)) install(r, res);
        }
        scan();
        for (const x of live()) {
          if (holds(x)) continue;
          const [fe, fn] = frontOf(x.r);
          if (Math.hypot(fe - s.e, fn - s.n) > D.RELEASE_M) release(x);
        }
      }
      let inside = false;
      if (!s.flying) for (const x of live()) if (D.inRoom(x.res, x.frame, s.e, s.n, s.groundY)) { inside = true; break; }
      const mix = crossing.update(dt, inside);
      if (mix !== lastMix) { lastMix = mix; world?.setIndoor?.(mix); }
      if (people) {   // T-4094
        const eye = eyeOf();
        eyeAt?.set(eye.e, eye.y, -eye.n);
        people.update(dt, live(), s, eyeAt ?? { distanceTo: () => 0 }, (x) => !s.flying && !!D.inRoom(x.res, x.frame, s.e, s.n, s.groundY));
      }
      cull();
      leaves();
      outlookNow(dt);    // T-4070
      releaseNow(dt);
      relight(dt);   // T-4072
      fireNow(dt);   // T-4097
      lampsNow();    // T-4096
      figuresNow();
      return mix;
    },
    /**
     * The view this frame is drawn from, once every camera has had its say (three's axes), or null for
     * the visitor's own eye. update() runs before a Camera modes view is placed, so it reads the rooms
     * from where the view stood last; where the view has moved since, they are read again.
     */
    seenFrom(at) {
      if (disposed || !entries.size) { away[0] = away[1] = away[2] = 0; return; }
      const s = ownEye(), off = at ? [at.x - s.e, -at.z - s.n, at.y - s.y] : [0, 0, 0];
      // the ordinary walk's camera is the visitor's eye, less than its bob away
      const apart = Math.hypot(...off) > 0.1;
      for (let i = 0; i < 3; i++) away[i] = apart ? off[i] : 0;
      const eye = eyeOf();
      if (!culledAt || Math.hypot(eye.e - culledAt.e, eye.n - culledAt.n, eye.y - culledAt.y) < 0.01) return;
      cull();
      leaves();
      outlookNow(0);
    },
    /** The figures drawn in a room's light though they came in from the street (room-figures.js). */
    figures,
    /**
     * T-4070: just before the frame is drawn, hide what of the street the eye cannot see through
     * the openings (and anything whose picture is on its way back); afterRender() shows it again.
     * Returns how many were hidden.
     */
    beforeRender(camera = null) {
      // T-4912: a turn or a zoom changes which furniture is in frame even
      // when the eye stays in the same room. Both held buildings share the
      // draws left after the last room cull. A null camera restores the room view.
      if (detailedEntries) {
        const balanced = drawCeiling === FD.DRAWS_INSIDE_BY_TIER?.balanced;
        const extra = FD.fitLandmarkView(THREE, camera, live(), Math.max(0, drawCeiling - roomDraws), balanced ? 300000 : undefined);
        census.drawnMax = Math.max(census.drawnMax, roomDraws + extra);
      }
      if (!ST?.cull) return 0;
      const draw = look.at ? look.draw : null, rel = ST.release ?? null;
      const pending = !!rel && rel.census.released > 0;
      if (!draw && !pending) return 0;
      const memo = look.drawn;
      const drawn = (o, x, y, z, r) => {
        let k = memo?.get(o);
        if (k === undefined) { k = draw(x, y, z, r); memo?.set(o, k); }
        return k;
      };
      return ST.cull.hide((o, x, y, z, r) => !(pending && rel.pending(o)) && (!draw || drawn(o, x, y, z, r)));
    },
    afterRender() { ST?.cull?.restore(); },
    /** T-4070: the street as the eye sees it now (outlook.mjs), or null on the street. */
    get outlook() { return look.at ? look.now : null; },
    /** T-4097: the fire in a prepared building: { phase, heat, char, embers, smoke, glow } (or null). */
    fireOf(id) { return entries.get(id)?.fire ?? null; },
    /** T-4096: the piece of furniture or the fitting a ray from the camera through ndc meets, with its card. */
    pickAt,
    pickAtBox: pickAt,
    pickAtAsync: (ndc, camera) => Promise.resolve(pickAt(ndc, camera)),
    /**
     * T-4172 (L16): the room the visitor stands in, { building, id, kind, fire } (the plan's room and
     * its kind, rooms-<year>.json's `kinds`), or null out of doors; its sound is its own (room-tone.js).
     */
    get room() {
      const s = visitor();
      if (s.flying) return null;
      for (const x of live()) {
        if (!Array.isArray(x.view?.start) || !x.view.start.length) continue;
        if (!D.inRoom(x.res, x.frame, s.e, s.n, s.groundY)) continue;
        const r = x.res.plan.rooms[standsIn(x)];
        return r ? { building: x.id, id: r.id, kind: r.kind ?? null, fire: x.fire ?? null } : null;
      }
      return null;
    },
    /** T-4096: the lamps of the room the visitor stands in, as an interact thing (or null). */
    get lamps() { return lampThing?.thing ?? null; },
    /** The street doors of the prepared buildings: { id (interact), building, portal, state, swing }. */
    doors() {
      const out = [];
      for (const x of live()) for (const [portal, d] of x.doors) out.push({ id: d.thing.id, building: x.id, portal, state: d.thing.state, swing: d.thing.swing });
      return out;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      pending = ready = null;
      if (landmarkRows.length) walker.setFootprintSkip?.(null);
      ST?.cull?.restore(); outside(); ST?.release?.dispose?.();   // T-4070
      for (const x of live()) release(x);
      modelKit?.dispose(); modelKit = null;
      people?.dispose(); people = null;   // T-4094
      figures.dispose();
      walker.setSubsurface(prior);
      walker.setContextFootprints((e, n) => near(e, n));
      world?.setIndoor?.(0);
      world?.setIndoorStops?.(null);   // T-4072
    },
  };
}
