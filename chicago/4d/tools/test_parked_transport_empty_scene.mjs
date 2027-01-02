// T-3311: a scene with no parked vehicles still boots. createParkedTransport()
// returns early for 1812 and 1880 (and when placements.json cannot be fetched),
// yet main.js boots it deferred (`loadWithin`), so its update() still calls
// load() on every frame. Until T-3311 that load() read `rows` from a `const`
// declared after the early return — a temporal-dead-zone ReferenceError that
// failed the 1812 boot ("Jump stalled") and timed out memory (1812, desktop).
// Usage: node tools/test_parked_transport_empty_scene.mjs --self-test
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
if (process.argv.slice(2).some((v) => v !== '--self-test')) throw Error('Only --self-test is supported');
const root = fileURLToPath(new URL('../', import.meta.url));
const vendor = pathToFileURL(`${root}renderers/web/vendor/three-0.185.1/`).href;
// The page's import map, as a resolve hook: 'three' and 'three/addons/…' to the vendored copy.
register(`data:text/javascript,${encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: ${JSON.stringify(`${vendor}three.module.js`)}, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: ${JSON.stringify(vendor)} + 'addons/' + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}`)}`);
const THREE = await import('three');
const { createParkedTransport } = await import(pathToFileURL(`${root}renderers/web/js/parked-transport.js`).href);

const camera = new THREE.PerspectiveCamera();
const terrain = { surfaceHeight: () => 0 };
let checks = 0;
const cases = [
  ['1812, a scene with no parked vehicles', { sceneId: '1812' }],
  ['1880, a scene with no parked vehicles', { sceneId: '1880' }],
  ['1835 when placements.json fails', { sceneId: '1835', fetchFails: true }],
];
const realFetch = globalThis.fetch;
for (const [label, { sceneId, fetchFails }] of cases) {
  globalThis.fetch = async () => { if (fetchFails) return { ok: false, status: 404 }; throw Error(`fetched for ${sceneId}`); };
  const problems = [];
  const out = await createParkedTransport({ dataBase: 'http://127.0.0.1/data/', sceneId, terrain,
    detail: 'full', problems, loadWithin: 60 });
  for (let frame = 0; frame < 3; frame += 1) assert.doesNotThrow(() => out.update(camera), label);
  await out.setTier('balanced');
  assert.equal(out.instances.length, 0, `${label}: nothing placed`);
  assert.equal(out.pending, 0, `${label}: nothing pending, so a scripted view does not wait`);
  assert.equal(out.records.length, 0, `${label}: no records`);
  if (fetchFails) assert.match(problems.join('\n'), /parked transport: Placements HTTP 404/, `${label}: the failure is reported`);
  out.dispose();
  checks += 4 + (fetchFails ? 1 : 0);
}
globalThis.fetch = realFetch;
console.log(`parked transport empty scenes: ${checks} checks pass — 1812, 1880 and a failed placements fetch update, retier and dispose without a TDZ error (T-3311)`);

// Actual town scene lifecycle: Light never imports/constructs assembly tools.
// Eligible loading crosses the real dynamic import boundary; sentinel factories
// stop before GLB/network work. This is startup/lifetime proof, not world contact.
{
  const { readFileSync } = await import('node:fs');
  globalThis.__townLazyTools = { imports: 0, loader: 0, hitch: 0, factory: 0 };
  const dynamicModules = {
    './driven-assembly-loader.js': `globalThis.__townLazyTools.imports++; export function createDrivenAssemblyLoader(){globalThis.__townLazyTools.factory++;throw Error('ELIGIBLE_LAZY_ASSEMBLY_SENTINEL');}`,
    './draft-hitch.js': `globalThis.__townLazyTools.imports++; export function createDraftHitchFactory(){globalThis.__townLazyTools.hitch++;return()=>{throw Error('Unexpected hitch assets');};}`,
    'three/addons/loaders/GLTFLoader.js': `export class GLTFLoader{constructor(){globalThis.__townLazyTools.loader++;}}`,
  };
  register(`data:text/javascript,${encodeURIComponent(`
    const modules=${JSON.stringify(dynamicModules)};
    export async function resolve(s,c,n){if(c.parentURL?.endsWith('/town-transport-scene.js')&&modules[s])return{url:'data:text/javascript,'+encodeURIComponent(modules[s]),shortCircuit:true};return n(s,c);}
  `)}`);
  const { mountTownTransport } = await import(new URL('../renderers/web/js/town-transport-scene.js', import.meta.url));
  const configRoot = new URL('../data/', import.meta.url);
  const previousFetch = globalThis.fetch; let directoryReads = 0, heightReads = 0, assetReads = 0, cardPreparations = 0;
  // T-3427: every drop to Light clears the roots and calls onActorsChanged([]).
  // Before 8057b7d6b that ran `group.add(...[])`, and Three logs (does not throw)
  // "THREE.Object3D.add: object not an instance of THREE.Object3D. undefined" —
  // the page error dev's 2026-11-04 content build failed stage 5 on. The smoke
  // counts console.error as a page error, so this test counts it too.
  const previousError = console.error, threeAddErrors = [];
  console.error = (...args) => { const text = args.map(String).join(' ');
    if (/Object3D\.add/.test(text)) threeAddErrors.push(text); else previousError(...args); };
  globalThis.fetch = async url => {
    const bytes = readFileSync(new URL(String(url)));
    return { ok: true, status: 200, json: async () => JSON.parse(bytes),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  try {
    const directory = JSON.parse(readFileSync(new URL('sidecars/1904/people.json', configRoot)));
    const localProblems = [];
    const town = await mountTownTransport({ sceneId: '1904', dataBase: configRoot,
      getPeople: async () => { directoryReads++; return directory; },
      preparePersonCard: () => { cardPreparations++; },
      humans: { get assets() { assetReads++; return {}; }, withhold() { throw Error('Unexpected adoption'); } },
      heightAt: () => { heightReads++; return 0; }, footprints: () => [], visitor: () => null,
      interactions: { add() { throw Error('Unexpected Light interaction'); } }, detail: 'light', problems: localProblems });
    // T-3542: Light keeps its teams (owner, 2026-11-10). Nothing opens at mount; the tools
    // open only once the visitor nears an eligible route, as Balanced's do.
    assert.deepEqual(globalThis.__townLazyTools, { imports: 0, loader: 0, hitch: 0, factory: 0 });
    assert.equal(directoryReads, 0); assert.equal(assetReads, 0); assert.equal(heightReads, 0);
    await town.ready(); town.ensureNear(new THREE.Vector3(1335, 5, 3340), true); await town.ready();
    // One factory call (and one card preparation) per 1904 carriage: Hans's and the two more (T-3555).
    // The Glessner brougham (T-3557) is on call: not made until it is asked for.
    const rows1904 = JSON.parse(readFileSync(new URL('transport/driven/loops.json', configRoot))).rows.filter(r => r.scene === '1904');
    assert.equal(rows1904.length, 4); assert.deepEqual(rows1904.filter(r => r.on_call).map(r => r.id), ['prairie_driven_brougham_glessner_1904']);
    const carriages1904 = rows1904.filter(r => !r.on_call).length;
    assert.equal(carriages1904, 3);
    assert.deepEqual(globalThis.__townLazyTools, { imports: 2, loader: 1, hitch: 1, factory: carriages1904 });
    // Each assembly asks the scene's own directory loader (main.js's caches it).
    assert.equal(directoryReads, carriages1904); assert(localProblems.some(s => s.includes('ELIGIBLE_LAZY_ASSEMBLY_SENTINEL')));
    assert.equal(cardPreparations, carriages1904, 'eligible near assembly prepares its existing person card at Light too');
    town.dispose();

    // Real supported-scene metadata with no eligible rows remains empty at every tier.
    const readActual = globalThis.fetch;
    globalThis.fetch = async url => {
      const response = await readActual(url);
      if (!String(url).endsWith('/transport/driven/loops.json')) return response;
      const config = await response.json();
      return { ...response, json: async () => ({ ...config, rows: [] }) };
    };
    const beforeEmpty = { ...globalThis.__townLazyTools, directoryReads, heightReads, assetReads, cardPreparations };
    const emptyProblems = [];
    const empty = await mountTownTransport({ sceneId: '1904', dataBase: configRoot,
      getPeople: async () => { directoryReads++; return directory; },
      preparePersonCard: () => { cardPreparations++; },
      humans: { get assets() { assetReads++; return {}; }, withhold() { throw Error('Unexpected empty-scene adoption'); } },
      heightAt: () => { heightReads++; return 0; }, footprints: () => [], visitor: () => null,
      interactions: { add() { throw Error('Unexpected empty-scene interaction'); } }, detail: 'balanced', problems: emptyProblems });
    for (const tier of ['balanced', 'full', 'light']) {
      await empty.setTier(tier);
      assert.equal(empty.ensureNear(new THREE.Vector3(1335, 5, 3340), true), false);
      await empty.ready();
      assert.equal(empty.actors.length, 0);
      assert.deepEqual({ ...globalThis.__townLazyTools, directoryReads, heightReads, assetReads, cardPreparations }, beforeEmpty,
        `${tier}: no eligible row imports tools, reads models or prepares a card`);
    }
    assert.deepEqual(emptyProblems, []); empty.dispose();
    assert.deepEqual(threeAddErrors, [], 'a drop to Light never hands Three an empty add (T-3427)');
  } finally { globalThis.fetch = previousFetch; console.error = previousError; delete globalThis.__townLazyTools; }
  console.log('actual Light town scene (T-3542): nothing opens at mount; an eligible route opens the deferred tools at Light as at Balanced; no empty Three add on a drop to Light (T-3427) PASS');
}

// Execute main's actual town boot block with only the dynamic import boundary
// replaced. Unsupported scenes must not import/compile town modules or fetch config.
{
  const { readFileSync } = await import('node:fs');
  const { supportsTownTransport } = await import('../renderers/web/js/transport-scenes.js');
  const { isCity1893 } = await import('../renderers/web/js/districts-1893.js');
  const legacy = await import('../renderers/web/js/transport-loop.js');
  assert.equal(legacy.supportsTownTransport, supportsTownTransport, 'old export is the same tiny guard');
  // T-3497: 1812 has its fort wagons.
  for (const value of ['1812', '1835', '1871', '1904', 1812, 1835, 1871, 1904, new String('1835'), { toString: () => '1904' }])
    assert.equal(supportsTownTransport(value), true);
  for (const value of ['1880', '1905', null, undefined, false, {}, Symbol('1835')])
    assert.equal(supportsTownTransport(value), false);
  const coercionError = new Error('coercion');
  assert.throws(() => supportsTownTransport({ toString() { throw coercionError; } }), (e) => e === coercionError);
  const main = readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
  assert(!/^import\s+.*(?:town-transport-scene|transport-loop)\.js/m.test(main), 'main has no eager town/loop import');
  assert(main.includes("import { supportsTownTransport } from './transport-scenes.js';"));
  const start = main.indexOf('  api.townTransport = null;\n  if (supportsTownTransport(YEAR)) {');
  assert(start >= 0, 'actual scene eligibility block found');
  const end = main.indexOf('\n\n  /** A structure', start);
  assert(end > start);
  const block = main.slice(start, end);
  assert.equal((block.match(/import\('\.\/town-transport-scene\.js'\)/g) ?? []).length, 1);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const boot = new AsyncFunction('YEAR', 'api', 'bases', 'people', 'peopleDirectory', 'confidence', 'streetGrid',
    'profiledGroundHeight', 'terrain', 'decks', 'footprints', 'walker', 'interactions', 'detailLevel', 'lowMem',
    'problems', 'scene3d', 'supportsTownTransport', 'importTown', 'draws', 'prepareSceneDirectoryPerson', 'importGround', 'paceGpu', 'prepareFigure', 'isCity1893', 'daysScene', 'contextCity',
    block.replace("import('./town-transport-scene.js')", 'importTown()').replace("import('./transport-ground.js')", 'importGround()'));
  const previousFetch = globalThis.fetch;
  let configFetches = 0;
  globalThis.fetch = async () => { configFetches++; throw Error('Unexpected town config fetch'); };
  try {
    for (const year of ['1812', '1880', '1835', '1904']) {
      for (const paceGpu of [false, true]) for (const failure of [null, 'import', 'mount', 'empty']) {
        const prepareFigure = async () => {};
        const api = { humans: {} }, people = {}, directory = {}, confidence = {}, terrain = { grid: {} }, decks = {},
          footprints = [], walker = { state: {} }, interactions = {}, bases = { dataBase: new URL('http://127.0.0.1/data/') };
        const problems = [], added = [], group = {}, calls = [];
        let imports = 0, directoryCalls = 0, cardPreparations = 0;
        const sceneLayers = new Set(supportsTownTransport(year)
          ? JSON.parse(readFileSync(new URL(`../data/scenes/${year}.json`, import.meta.url))).layers : []);
        const draws = layer => sceneLayers.has(layer);
        const prepareSceneDirectoryPerson = () => { cardPreparations++; };
        const streetGrid = { carriagewayHeight: (e, n) => ['road', e, n] };
        const ground = (t, d, e, n) => { assert.equal(t, terrain); assert.equal(d, decks); return ['ground', e, n]; };
        const mountTownTransport = async (options) => { calls.push(options); if (failure === 'mount') throw Error('mount failure'); return failure === 'empty' ? null : { group }; };
        await boot(year, api, bases, people, { load() { directoryCalls++; return directory; } }, confidence,
          streetGrid, ground, terrain, decks, footprints, walker, interactions, 'balanced', false, problems,
          { add: (g) => added.push(g) }, supportsTownTransport,
          async () => { imports++; if (failure === 'import') throw Error('import failure'); return { mountTownTransport }; },
          draws, prepareSceneDirectoryPerson,
          // T-3497: 1812's wheels and hooves read the same ground through its smoothing; T-3558: 1835's too.
          async () => ({ createSmoothedGround: ({ sample, grid }) => { assert.equal(grid, terrain.grid); return (e, n) => ['smooth', ...sample(e, n)]; } }),
          paceGpu, prepareFigure,
          // T-4935: the block's other half is the 1893 districts' own traffic; none of these years is one.
          isCity1893, year, null);
        const supported = supportsTownTransport(year);
        assert.equal(imports, supported ? 1 : 0);
        assert.equal(configFetches, 0, 'no imported/fetched town configuration on unsupported boot');
        assert.equal(directoryCalls, 0, 'mount receives an uncalled lazy directory callback');
        assert.equal(cardPreparations, 0, 'boot only passes optional card preparation; it does not call it');
        if (!supported) { assert.equal(api.townTransport, null); assert.deepEqual(calls, []); assert.deepEqual(added, []); assert.deepEqual(problems, []); continue; }
        if (failure === 'import' || failure === 'mount') {
          assert.equal(api.townTransport, null); assert.deepEqual(added, []);
          assert.deepEqual(problems, [`town transport: ${failure} failure`]);
        } else { assert.deepEqual(problems, []); assert.deepEqual(added, failure === 'empty' ? [] : [group]); }
        if (failure === 'import') continue;
        assert.equal(calls.length, 1); const options = calls[0];
        assert.deepEqual(Object.keys(options).sort(), ['sceneId', 'dataBase', 'people', 'getPeople', 'preparePersonCard', 'prepareFigure', 'humans', 'confidence',
          'heightAt', 'footprints', 'visitor', 'interactions', 'detail', 'coarse', 'problems',
          'blockedAt', 'placeVisitor',
          // T-3557: the ride's readers (where the eye is, the ground to get down to, the standing
          // eye, reduced motion, the reins' words) and the boarding hook (ends a Go to / follow).
          'visitorEye', 'groundAt', 'walkEye', 'reducedMotion', 'reinsHint', 'onBoard',
          // T-3560: the pace word said as the visitor urges a driven team on.
          'say',
          // T-3557: the Glessner ride's parked twin, coach house and off-road floor.
          'parked', 'coachHouse', 'pathHeightAt',
          // T-3560: the horses a team waits for (riding.js obstacles; none until riding mounts).
          'obstacles',
          // T-3644: the climb into a seat shows the visitor's own person.
          'visitorFigure',
          // T-3887: a team through the 1871 river tunnels reads their roadway.
          'rowHeightAt'].sort());
        assert.equal(options.rowHeightAt({ id: 'any' }), null, 'a row that keeps to the streets reads the scene\'s ground');
        assert.deepEqual(options.obstacles(), [], 'no horses yet: nothing for a team to wait for');
        assert.equal(options.parked, null, 'no parked layer in this boot: the ride has no stand-in');
        assert.equal(options.coachHouse(), undefined); assert.equal(typeof options.pathHeightAt, 'function');
        // T-3475: Step back reads the router's walkable grid (none yet: nothing blocks) and moves the walker.
        assert.equal(typeof options.placeVisitor, 'function'); assert.equal(options.blockedAt(0, 0), false);
        assert.equal(options.prepareFigure, paceGpu ? prepareFigure : null);
        assert.equal(options.preparePersonCard, year === '1835' ? null : prepareSceneDirectoryPerson,
          'the actual1835 resident layer keeps its existing cards;1904 gets optional preparation');
        assert.equal(options.sceneId, year); assert.equal(options.dataBase, bases.dataBase); assert.equal(options.people, people);
        assert.equal(options.humans, api.humans); assert.equal(options.confidence, confidence);
        assert.equal(options.interactions, interactions); assert.equal(options.detail, 'balanced'); assert.equal(options.coarse, false, 'T-3542: lighter teams follow the memory diet or Light, not the touch screen');
        assert.equal(options.problems, problems); assert.equal(options.footprints(), footprints); assert.equal(options.visitor(), walker.state);
        assert.equal(options.getPeople(), directory); assert.equal(directoryCalls, 1);
        assert.deepEqual(options.heightAt(2, 3), year === '1904' ? ['road', 2, 3] : ['1812', '1835'].includes(year) ? ['smooth', 'ground', 2, 3] : ['ground', 2, 3]);
      }
    }
  } finally { globalThis.fetch = previousFetch; }
  console.log('actual main town boot: unsupported zero imports/config/null; supported exact callbacks, group and errors; guard API retained PASS');
}
