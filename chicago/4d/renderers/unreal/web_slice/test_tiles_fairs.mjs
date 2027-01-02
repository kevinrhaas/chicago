#!/usr/bin/env node
/** Hold tile_capture_fairs.js to its rules, without a browser: node test_tiles_fairs.mjs (three seconds). */
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(HERE, '../../web');
registerHooks({ resolve: (s, c, next) => (/^\/(__tiles|renderers)\//.test(s) ? { url: pathToFileURL(path.join(...(s[1] === '_' ? [HERE, s.slice(9)] : [HERE, '../../..', s]))).href, shortCircuit: true } : s.startsWith('three/addons/') ? { url: pathToFileURL(path.join(WEB, 'vendor/three-0.185.1', s.slice(6))).href, shortCircuit: true } : s === 'three' ? { url: pathToFileURL(path.join(WEB, 'vendor/three-0.185.1/three.module.js')).href, shortCircuit: true } : next(s, c)) });
const THREE = await import('three'), F = await import('./tile_capture_fairs.js'), { nearRange } = await import(pathToFileURL(path.join(WEB, 'js/reach-1933.js')).href);
const bad = [], ok = (name, yes, more = '') => { console.log(`${yes ? 'ok   ' : 'FAIL '} ${name}${more !== '' ? `  (${more})` : ''}`); if (!yes) bad.push(name); };
const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };
const named = (o, name) => { o.name = name; return o; }, plain = () => new THREE.MeshStandardMaterial(), body = () => new THREE.CapsuleGeometry(0.25, 1.3, 8, 16);

/* who is a person */
const inst = (name, g = body(), m = plain(), n = 5) => named(new THREE.InstancedMesh(g, m, n), name);
ok('a rider the web names is left out by name', /fair-figures/.test(F.whoIs(inst('fair-figures:seated:someone'))));
ok('a chair attendant too', !!F.whoIs(inst('rolling-chair-attendants:bar:3')));
ok("a locomotive's drivers are wheels", F.whoIs(inst('context:fair:rail:ic-drivers')) === null);
ok('a skinned figure nobody has named stops it', throws(() => F.whoIs(named(new THREE.SkinnedMesh(body(), plain()), 'context:fair:new-show')), /nobody has named/));
const skin = plain(); skin.name = 'skin_f0870a'; ok('a mesh made of skin stops it, whatever its name', throws(() => F.whoIs(named(new THREE.Mesh(body(), skin), 'context:fair:furnishing:bench')), /made of skin/));
ok('an unknown mesh of upright, person-sized things stops it', throws(() => F.whoIs(inst('context:fair:zz')), /crowd-like/));
ok('a name that speaks of people stops it', throws(() => F.whoIs(inst('context:fair:train-passengers')), /speaks of people/));
ok('an urn of that size does not', F.whoIs(inst('context:fair:furnishing:urn')) === null);
ok('a statue does not', F.whoIs(inst('context:fair:peristyle-figures')) === null);

/* what a surface is made by */
const keyed = (key, more = {}) => Object.assign(plain(), { customProgramCacheKey: () => key }, more);
const street = F.recipeOf(keyed('chicago4d-confidence|over:fair-tread-1893:asphalt|rough-light|close')), hall = F.recipeOf(keyed('x|fair-finish-1893-4:FAIR_HALL|fair-cloth-1893|fair-photo-1893-3:1'));
ok('a coat goes by its kind, in the old key and in the new one', [hall, F.recipeOf(keyed('x|fair-finish-1893-4:atlas:FAIR_HALL'))].every((h) => h.record.coat === 'FAIR_HALL' && /_hall$/.test(h.name)));
ok('a street goes by its paving', street.name === 'fair_street' && street.record.paving === 'asphalt');
ok('a brick edging by the name of its walk', F.recipeOf(keyed('over:shader=>{\n    if (plank) {'), 'context:fair:walk:edging').record.paving === 'edging');
const boards = F.recipeOf(keyed('over:fair-plank-1893|rough-light'), 'context:fair:walk:plank_ew');
ok('a boardwalk by its own, with the way its boards lie', boards.name === 'fair_street' && boards.record.paving === 'plank_ew');
ok('a walk of the town that goes by a number is a path', F.recipeOf(keyed('over:shader=>{\n    if (plank) {'), 'context:south_state:walk:0').record.paving === 'path');
ok('a hall wears coat and photograph', hall.name === 'fair_coat_photo_hall' && hall.record.coat === 'FAIR_HALL' && hall.record.photo_relief === true, hall.name);
const { applySurface1933, CLAY, GRAVEL } = await import(pathToFileURL(path.join(WEB, 'js/ground-materials-1933.js')).href), over = (o) => Object.assign(plain(), { customProgramCacheKey: applySurface1933(plain(), o).customProgramCacheKey });
const clay = F.recipeOf(over({ layer: CLAY, wear: true, strength: .85 })), loose = F.recipeOf(over({ layer: GRAVEL, strength: .85 }));
ok("1933's ground material says what the web gave it", clay.record.surface.layer === CLAY && clay.record.surface.wear === true && clay.record.surface.strength === .85 && loose.record.surface.layer === GRAVEL && !loose.record.surface.wear, JSON.stringify(clay.record.surface));
ok('and two of them never share a name', clay.name !== loose.name && /^fair_surface33_[0-9a-f]{4}$/.test(clay.name), `${clay.name}, ${loose.name}`);
const court = F.recipeOf(keyed('x|fair-joints|1933-paving-3:paving|surface-1933-2:LAYER 2 GROUND WEAR STRENGTH 0.8500 |1933-night-lamps'), 'context:fair:walk:court'), road = F.recipeOf(keyed('x|1933-paving-3:road'), 'context:fair:streets');
ok('a walk of 1933 goes by its finish, a road by its kind', /^fair_walk33_surface33_court_/.test(court.name) && court.record.paving === 'court' && road.name === 'fair_walk33_road', `${court.name}, ${road.name}`);
ok('a hedge by its mass or its sprays, a flag by its cloth', F.recipeOf(keyed('fair-hedges-1933-0|leaf-light-3747-0-false')).name === 'fair_hedge33_mass' && F.recipeOf(keyed('fair-hedges-1933-1')).name === 'fair_hedge33_sprays' && F.recipeOf(keyed('fair-flags-1933')).name === 'fair_flag33');
const roadG = new THREE.PlaneGeometry(1, 1), codedG = new THREE.PlaneGeometry(1, 1), coded = F.recipeOf(over({ codes: true })); roadG.setAttribute('aAcross', new THREE.BufferAttribute(new Float32Array([-1, 1, -1, 1]), 1)); codedG.setAttribute('aSurface33', new THREE.BufferAttribute(new Float32Array([2, 2, 8, 0]), 1));
F.faceKinds(roadG, road.record); F.faceKinds(codedG, coded.record); F.faceKinds(codedG, coded.record);
ok('where a corner lies across a road goes along, and the code of its ground', [...roadG.attributes.uv1.array].join() === '-1,0,1,0,-1,0,1,0' && [...codedG.attributes.uv1.array].join() === '0,2,0,2,0,8,0,0');
const paintedG = F.painted(Object.assign(codedG.clone(), {}).setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)), new THREE.BufferAttribute(new Float32Array(4).fill(1), 1), [1, 0, 0]);
ok('and stays on a car that is given its paint', paintedG.attributes.uv1?.getY(2) === 8);
ok('a walk with neither number gets no second UV', (() => { const g = new THREE.PlaneGeometry(1, 1); F.faceKinds(g, court.record); return !g.attributes.uv1; })());
ok('a second UV of its own under such a surface stops it', throws(() => { const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('uv1', g.attributes.uv); F.faceKinds(g, coded.record); }, /no place/));
ok('a surface with no recipe is plain', F.recipeOf(plain()).name === 'fair_plain');

/* 1933's finishes, fence and rails: the web's own shapes, and the numbers the import reads */
const { applyFairFinish } = await import(pathToFileURL(path.join(WEB, 'js/fair-materials-1933.js')).href), { fair33Numbers, second33, unpaired } = await import('./tile_capture_fair33.js');
const clad = (m = plain(), g = new THREE.BoxGeometry(4, 6, 3).toNonIndexed()) => { m.vertexColors = true; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.5), 3)); g.translate(0, 3, 0); applyFairFinish(g, m, 'electrical_building'); return { g, r: F.recipeOf(m, 'context:fair:hall') }; };
const wall33 = clad(), sheet33 = clad(Object.assign(plain(), { map: new THREE.Texture() })), before33 = sheet33.g.attributes.uv; for (const w of [wall33, sheet33]) { F.faceKinds(w.g, w.r.record); F.faceKinds(w.g, w.r.record); }
const backs = ({ g }, at) => { const A = g.attributes; for (let i = 0; i < A.position.count; i++) { const [f, c, t] = unpaired(A[at].getX(i), A[at].getY(i)); if (f !== A.aFairFinish.getX(i) || c !== A.aFairFrame.getX(i) || t !== A.aFairFrame.getY(i) || A.aFairFamily.getX(i) !== A.aFairFinish.getY(i)) return false; } return true; };
const half = (a) => [...a.array].every((v) => Number.isInteger(v) && v >= -2047 && v <= 2048);
ok("1933's finish: four bytes a corner come back whole, in numbers of sixteen bits", backs(wall33, 'uv') && backs(sheet33, 'uv1') && half(wall33.g.attributes.uv) && half(sheet33.g.attributes.uv1));
ok('its windows keep their own coordinates, and only there is there a second pair', sheet33.g.attributes.uv === before33 && sheet33.r.record.sheet === true && second33(sheet33.r.record) && !wall33.g.attributes.uv1 && !second33(wall33.r.record));
ok('the height over the ground runs up the wall', Math.max(...wall33.g.attributes.aFairFamily.array) === 24 && Math.min(...wall33.g.attributes.aFairFamily.array) === 0);
ok('a finish without its numbers stops the export', throws(() => F.faceKinds(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), structuredClone(wall33.r.record)), /no aFairFinish/));
ok('and a face of two finishes', throws(() => { const w = clad(); w.g.attributes.aFairFinish.setX(1, 99); F.faceKinds(w.g, w.r.record); }, /two finishes/));
const fence = F.recipeOf(keyed('x|fair-fence-4624|surface-1933-2:LAYER 6 STRENGTH 0.8000'), 'context:fair:fence'), fenceG = new THREE.PlaneGeometry(1, 1); fenceG.setAttribute('aSheet', new THREE.BufferAttribute(new Float32Array([0, 2, 1, 7.5, 2, 1, 0, 0, 1, 7.5, 0, 0]), 3)); F.faceKinds(fenceG, fence.record);
ok('the steel fence goes by its own name, with its sheets', /^fair_fence33_surface33_/.test(fence.name) && [...fenceG.attributes.uv.array].join() === '0,2,7.5,2,0,0,7.5,0' && fenceG.attributes.uv1.getY(2) === 1 && fenceG.attributes.uv1.getY(3) === 0 && second33(fence.record), fence.name);
const rails = F.recipeOf(over({ project: 'uv', codes: true })), railG = new THREE.PlaneGeometry(1, 1).toNonIndexed(), along = Float32Array.from({ length: 12 }, (_, i) => (i % 2 ? 1.5 : 5700 + i)); railG.setAttribute('uv', new THREE.BufferAttribute(along.slice(), 2)); railG.setAttribute('aSurface33', new THREE.BufferAttribute(new Float32Array(6).fill(4), 1)); F.faceKinds(railG, rails.record);
ok('a track 5.7 km along is kept near nought, and how far it is goes with it', rails.record.surface.uv === true && [0, 1, 2, 3, 4, 5].every((i) => Math.abs(railG.attributes.uv.getX(i)) < 16 && railG.attributes.uv.getX(i) + 8 * railG.attributes.uv1.getX(i) === along[i * 2] && railG.attributes.uv1.getY(i) === 4));
ok('the drive by the lake goes by its own name', F.recipeOf(keyed('x|1933-paving-3:road'), 'context:fair:leif_eriksen').record.paving === 'drive');

const hallG = new THREE.BoxGeometry(1, 1, 1); hallG.setAttribute('aFairObject', new THREE.BufferAttribute(new Uint8Array(24).fill(29), 1)); F.faceKinds(hallG, hall.record);
ok('a pane of a crystal roof brings its kind, and each corner its place on the pane beside it (T-4675)', hallG.attributes.uv1.getX(3) === 5 && hallG.attributes.uv1.getY(3) === -1 && hallG.attributes.aFairFamily.getX(0) === 0);

/* the finishes of 1893 (tile_capture_1893.js) */
const C = await import('./tile_capture_1893.js');
const corners93 = (g, M = new THREE.Matrix4(), many = false) => { const n = g.attributes.position.count, order = [...Array(n).keys()]; return g.userData.corners(g, { I: new Uint32Array(g.index.array) }, order, M, many); };
const photo = F.recipeOf(keyed('x|fair-photo-1893-3:1')), paneG = new THREE.PlaneGeometry(0.8, 1.2); paneG.translate(3.1, 2.05, 0);
paneG.setAttribute('aFairPane', new THREE.BufferAttribute(new Int16Array([-400, 600, -800, 1200, 400, 600, -800, 1200, -400, -600, -800, 1200, 400, -600, -800, 1200]), 4)); F.faceKinds(paneG, photo.record);
const pane = corners93(paneG);
ok("a window brings its size, its blind's sign and the place on it", pane.UV1[0] === Math.fround(-0.8) && pane.UV1[1] === Math.fround(1.2) && pane.UV2[0] === Math.fround(-0.4) && pane.UV2[7] === Math.fround(-0.6) && /TEXCOORD_3/.test(photo.record.corners));
ok('and one number of its own at all four corners', [0, 1, 2, 3].every((i) => pane.UV3[i * 2] === 25 && pane.UV3[i * 2 + 1] === 16), [...pane.UV3].join());
const boxG = new THREE.BoxGeometry(1, 1, 1); F.faceKinds(boxG, photo.record);
ok('every corner brings the way its face looks in its own axes', (() => { const { UV2, UV3 } = corners93(boxG, new THREE.Matrix4().makeRotationY(0.5)), q = boxG.attributes.normal; return [...Array(q.count).keys()].every((i) => UV2[i * 2] === q.getX(i) && UV2[i * 2 + 1] === q.getZ(i) && UV3[i * 2] === q.getY(i)); })());
ok('a piece without windows brings how far it is turned, and no more', Math.abs(corners93(boxG, new THREE.Matrix4().makeRotationY(0.5)).UV1[1] - 0.5) < 1e-6 && corners93(boxG).UV1[1] === 0 && !corners93(boxG).UV1.some((v, i) => i % 2 === 0 && v));
ok('one that is set down many times says so', corners93(boxG, undefined, true).UV1[1] === C.MANY);
const stone = F.recipeOf(keyed('x|fair-finish-1893-4:FAIR_STONE')), pavedG = new THREE.PlaneGeometry(1, 1); pavedG.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.3, 0.4, 17.123, 1030.377, 0, 0, 0, 0]), 2)); F.faceKinds(pavedG, stone.record);
const laid = corners93(pavedG);
ok('the paving of the Peristyle lies to the millimetre', pavedG.attributes.uv1.getX(1) === 2 && pavedG.attributes.uv1.getX(0) === 0 && Math.abs(laid.UV2[2] + laid.UV3[2] - 17.123) < 1e-4 && Math.abs(laid.UV2[3] + laid.UV3[3] - 30.377) < 1e-4 && laid.UV2[2] * 4 % 1 === 0 && laid.UV[3] === 0);
const clothG = new THREE.BoxGeometry(1, 1, 1), cloth = new Float32Array(96); cloth[3] = 2; clothG.setAttribute('aFairCloth', new THREE.BufferAttribute(cloth, 4)); F.faceKinds(clothG, F.recipeOf(keyed('x|fair-finish-1893-4:FAIR_ADMIN')).record);
ok('a banner is told from the plaster', clothG.attributes.uv1.getY(0) === 1 && clothG.attributes.uv1.getY(1) === 0);
const standing = new THREE.Mesh(clothG, plain()), moved = new THREE.Mesh(clothG, plain()); moved.position.set(4, 0, 7); moved.updateMatrixWorld();
ok('a coat on a piece with a place of its own brings that place', C.coatRecord({ coat: 'FAIR_ADMIN' }, standing, plain()).frame === undefined && C.coatRecord({ coat: 'FAIR_ADMIN' }, moved, plain()).frame[14] === 7 && C.coatRecord({ coat: 'FAIR_FURNITURE' }, inst('b', clothG), plain()).frame === 'many');
const { finishFairSurfaces } = await import(pathToFileURL(path.join(WEB, 'js/fair-materials-1893.js')).href), glassG = new THREE.BufferGeometry();
glassG.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 9, 0, 6, 9, 0, 6, 13, -3, 0, 9, 0, 6, 13, -3, 0, 13, -3]), 3)); glassG.computeVertexNormals(); const glassC = new THREE.Color(0x9db4ac);
glassG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array(6).fill(glassC.toArray()).flat()), 3)); glassG.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12).fill(0.9), 2));
const glassM = named(new THREE.Mesh(glassG, Object.assign(plain(), { map: new THREE.Texture() })), 'context:fair:district:x'); finishFairSurfaces([glassM], null); const packedKinds = new Set(glassG.attributes.aFairObject.array);
F.faceKinds(glassG, hall.record); const kindsOf = glassG.attributes.uv1, glassOn = glassG.userData.corners(glassG, { I: new Uint32Array([0, 1, 2, 3, 4, 5]) }, [0, 1, 2, 3, 4, 5], new THREE.Matrix4(), false);
ok('the two triangles the web makes of a pane keep one kind, and their corners are its four', packedKinds.size === 4 && [0, 1, 2, 3, 4, 5].every((i) => kindsOf.getX(i) === 5) && [0, 1, 2, 3, 4, 5].map((i) => `${glassOn.UV3[i * 2 + 1]}${-kindsOf.getY(i)}`).join() === '00,10,11,00,11,01', [...kindsOf.array, ...glassOn.UV3].join());
const { finishPhotoSurfaces1893 } = await import(pathToFileURL(path.join(WEB, 'js/fair-photo-1893.js')).href), fairG = new THREE.Group(); fairG.add(glassM); finishPhotoSurfaces1893(fairG);
const today = F.recipeOf(glassM.material, glassM.name), worn = glassM.material.userData.fairPhoto1893 === true;
ok("a hall's name says whether the page's photographs are on it, and it keeps its coat either way (T-4675)", today.record.coat === 'FAIR_HALL' && /^fair_coat(_photo)?_hall/.test(today.name) && /^fair_coat_photo_/.test(today.name) === worn, `${today.name}: today the page puts ${worn ? 'them on' : 'none on'}`);
ok('a hall without its picture of openings stops the export', throws(() => C.coatRecord({ coat: 'FAIR_HALL' }, standing, plain()), /picture of openings/));
ok('the joints of a walk are told', F.recipeOf(keyed('over:shader=>{\n    if (plank) {|fair-joints'), 'context:fair:walk:edging').record.joints === true && !street.record.joints);

/* what only a shader opens */
const openG = new THREE.PlaneGeometry(2, 1, 4, 2), shut = openG.clone(); for (let i = 0; i < shut.attributes.position.count; i++) shut.attributes.position.setX(i, 0);
const slivers = openG.clone(); slivers.setIndex([...openG.index.array].map((v, i) => (i < 18 ? 0 : v)));
ok('a cloth folded on its staff has no triangle with an area', F.folded(shut).flat === 16 && F.folded(openG).flat === 0 && F.folded(openG).all === 16);
ok('and stops the export unless its shader is run', throws(() => F.refuseFolded(shut, 'x:flags'), /x:flags: 16 of its 16 triangles have no area/) && !throws(() => F.refuseFolded(openG, 'x')));
ok('a few slivers do not', F.folded(slivers).flat === 6 && !throws(() => F.refuseFolded(slivers, 'x')));
ok('a leaf of two millimetres is no sliver', F.folded(openG.clone().scale(0.001, 0.001, 1)).flat === 0);
const flagM = plain(), flag = new THREE.Mesh(shut, flagM); ok('a shader that moves nothing is not taken for one that does', throws(() => F.openedByShader(flag, null, {}), /leaves every corner/));
flagM.onBeforeCompile = (s) => { s.uniforms.uPhase = { value: 3 }; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += 1.;'); };
ok('nor one whose clock goes by another name', throws(() => F.openedByShader(flag, null, { uFairPhase: 0 }), /no clock named uFairPhase/));
const box = new THREE.BoxGeometry(1, 1, 1), town = new THREE.InstancedMesh(box, plain(), 2); town.setMatrixAt(0, new THREE.Matrix4().makeScale(8, 10, 20)); town.setMatrixAt(1, new THREE.Matrix4().makeTranslation(50, 0, 0)); town.setColorAt(0, new THREE.Color(1, 0.5, 0.25)); town.setColorAt(1, new THREE.Color(1, 1, 1));
box.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array([1, 2, 0.5, 7.6, 3, 0, 0.1, 0]), 4)); const written = F.writtenOut(town);
ok('houses drawn as one shape are written out one by one, each with its size, its style and its colour', written.attributes.position.count === 72 && written.attributes.instanceMatrix.array[5] === 10 && written.attributes.instanceMatrix.array[36 * 16 + 12] === 50
  && [...written.attributes.aStyle.array.slice(35 * 4, 37 * 4)].map((v) => Math.round(v * 100) / 100).join() === '1,2,0.5,7.6,3,0,0.1,0' && written.attributes.color.getY(0) === 0.5 && written.attributes.color.getY(36) === 1);
const whole = (seed) => { const [a, b, c] = F.houseNumbers(seed, 0); return ((a - 1) * 65536 + b * 256 + c) / 16777216; };
ok("a house's seed goes over as three whole numbers under 257 and comes back", [0, 0.5, 0.123456789, 1 - 2 ** -24].every((s) => Math.abs(whole(s) - s) < 2 ** -24 && F.houseNumbers(s, 0).slice(0, 3).every((v) => Number.isInteger(v) && v >= 0 && v <= 256)) && F.houseNumbers(0, 6.5).join() === '1,0,0,6.5');
const shade = (o) => new THREE.MeshBasicMaterial({ map: new THREE.Texture(), transparent: true, depthWrite: false, ...o });
ok('a soft shade is seen through, a lamp glow, a cut leaf and a fading wall are not taken for one', F.softShade(shade()) && !F.softShade(shade({ blending: THREE.AdditiveBlending })) && !F.softShade(shade({ alphaTest: 0.4 })) && !F.softShade(shade({ depthWrite: true })) && !F.softShade(shade({ map: null })));

/* what is dealt round the eye */
const packed = inst('context:fair:furnishing:bench', new THREE.BoxGeometry(2, 0.5, 0.6), plain(), 200), rows = Array.from({ length: 200 }, (_, i) => [i * 20, 0]);
const deal = (x) => { let n = 0; const M = new THREE.Matrix4(); for (const [px, pz] of rows) if (Math.abs(px - x) < 90) packed.setMatrixAt(n++, M.makeTranslation(px, 0, pz)); packed.count = n; packed.instanceMatrix.needsUpdate = true; };
const D = new F.Dealt(packed); deal(0); D.look({ x: 0, z: 0 }, 100); const one = D.seen.size;
for (let x = 50; x <= 4000; x += 50) { deal(x); D.look({ x, z: 0 }, 100); }
ok('every bench is met, once each', D.seen.size === 200 && one === 5, `${one} from one place, ${D.seen.size} from all`);
ok('and each stands where its row says', rows.every(([x]) => D.seen.has(`${x * 100},0,0,100,0,100`)));
const train = inst('x:train:grip', new THREE.BoxGeometry(2, 3, 8), plain(), 3); train.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); const T = new F.Dealt(train); T.look();
ok('a train out of sight is not placed', T.hidden === 1 && T.seen.size === 1);

/* a strip drawn by bands */
const strip = new THREE.PlaneGeometry(4, 4000, 1, 400).rotateX(-Math.PI / 2), rail = nearRange(named(new THREE.Mesh(strip, plain()), 'context:fair:csl-rails'), 300);
const eye = new THREE.PerspectiveCamera(); eye.position.set(0, 1.7, 0); eye.updateMatrixWorld(true); rail.onBeforeRender(null, null, eye);
const w = F.stripWhole(rail, [[0, 0]]), w2 = F.stripWhole(rail, Array.from({ length: 41 }, (_, i) => [0, -2000 + i * 100]));
ok('one eye is given a part of a strip, and the whole list has it all', w.all === 800 && w.beside < 200 && w2.beside === 800, `${w.beside} of ${w.all}`);

/* the whole layer, on a small made-up fair */
const top = named(new THREE.Group(), 'context'), scene = new THREE.Scene(); scene.add(top); top.add(packed, rail, inst('fair-figures:walk1:x'), named(new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), plain()), 'context:fair:district:1:1'));
const hiddenBuilding = named(new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), plain()), 'context:fair:shut'); hiddenBuilding.visible = false; top.add(hiddenBuilding);
// A thing drawn only within 3 m of it, in a cell where the eye stands by something else.
const shy = named(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), plain()), 'context:fair:shy'); shy.position.set(1031, 0, 0); shy.visible = false; top.add(shy);
const told = { web: 0, less: 0 }, tell = { web: (l, n) => { told.web += n; }, less: (l, w, n) => { told.less += n; }, more() {}, part: (l, name, work) => work() }, drawn = (o) => (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
const placed = [], omitted = {}, notes = {}, meshed = [];
await F.fairLayer('context', top, { scene, day: '1933-07-01', notes, eyes: rows.map(([x, z]) => [x, -z]), keyAt: () => 'e0_n0', tell, drawn, uvNeeds: () => false,
  a: { camera: eye, terrain: { groundHeight: () => 0 }, contextCity: { group: top, update: (dt, e) => { if (dt !== 0) throw new Error('the clock ran'); deal(e.position.x); shy.visible = Math.hypot(e.position.x - 1031, e.position.z) < 3; } } },
  port: async () => ({ id: 'm', channels: new Set() }), prototype: async (kind) => kind, place: (l, id, M) => placed.push([id, M.elements[12]]), readDraw: () => ({ I: [0, 1, 2] }), omit: (k, n = 1) => { omitted[k] = (omitted[k] || 0) + n; },
  meshLayer: async (l, t, part) => { for (const o of part) meshed.push([o.name, o.geometry.drawRange.count]); } });
ok('the layer places all 200 benches', placed.length === 200, notes.fair.dealt['context:fair:furnishing:bench']?.one_eye + ' from its first place');
ok('it reads the strip whole and says what an eye was given', meshed.some(([n, c]) => n === 'context:fair:csl-rails' && c === Infinity) && notes.fair.strips['context:fair:csl-rails'].whole === 800 && notes.fair.strips['context:fair:csl-rails'].beside < 200, JSON.stringify(notes.fair.strips['context:fair:csl-rails']));
ok('a small thing between two places is met by standing in its middle', meshed.some(([n]) => n === 'context:fair:shy') && !notes.fair.undrawn['context:fair:shy']);
ok('what is never drawn is named with the five places stood at', notes.fair.undrawn['context:fair:shut']?.[0].stood.length === 5 && notes.fair.undrawn['context:fair:shut'][0].triangles === 12 && !meshed.some(([n]) => n === 'context:fair:shut'));
ok('it counts the people it left out', Object.values(notes.fair.people).reduce((n, r) => n + r.figures, 0) === 5);
ok('and tells the account of them, and of every bench', told.less === 5 * drawn(new THREE.Mesh(body())) + 12 && told.web === told.less + 200 * 12, `${told.web} drawn, ${told.less} people`);
ok('it says what was never drawn', Object.keys(omitted).some((k) => /shut.*not drawn with the eye beside it/.test(k)) && !meshed.some(([n]) => n === 'context:fair:shut'));
/* a garden's pieces, each once and close */
{
  const M = new THREE.Matrix4(), G = 'context:fair:furnishing:', spots = [[0, 0, 0], [300, 9, 0]], flowers = spots.flatMap(([x, y, z]) => Array.from({ length: 30 }, (_, i) => [x + i, y, z, i < 15 ? 'annual' : 'rose']));
  const make = (name, n) => { const m = inst(G + name, new THREE.BoxGeometry(1, 1, 1), plain(), n); m.count = 0; return m; }, far = make('flowerbed', 2), soil = make('flowerbed:soil', 2), middle = make('plants:middle', 60), annual = make('plants:annual', 30), rose = make('plants:rose', 30), meshes = [far, soil, middle, annual, rose];
  const deal = (blind) => { const all = new Map(meshes.map((m) => [m, new F.Dealt(m)])); return [all, (x, z, y) => {
    for (const m of meshes) m.count = 0; const put = (m, p) => m.setMatrixAt(m.count++, M.makeTranslation(...p)), off = ([a, b, c]) => Math.hypot(a - x, b - (y ?? 0), c - z);
    for (const p of spots) { const near = off(p) < 40; put(near ? soil : far, p); if (near) for (const f of flowers.filter((q) => Math.abs(q[0] - p[0]) < 30)) put(off(f) < 6 && f !== blind ? (f[3] === 'rose' ? rose : annual) : middle, f.slice(0, 3)); }
    for (const [m, d] of all) { m.instanceMatrix.needsUpdate = true; d.look({ x, z }, 400); } }]; };
  const [all, stand] = deal(); stand(9000, 0); const done = F.gardens(() => all, stand);
  ok('a bed and its flowers are met in their close shapes, one of them high on a roof', all.get(soil).seen.size === 2 && all.get(annual).seen.size === 30 && all.get(rose).seen.size === 30, `${all.get(soil).seen.size}, ${all.get(annual).seen.size}, ${all.get(rose).seen.size}`);
  ok('and their far shapes are named as not needed', done.size === 2 && done.get(far) === 2 && done.get(middle) === 60);
  const [some, look] = deal(flowers[7]); look(9000, 0); ok('a flower that never comes close stops it', throws(() => F.gardens(() => some, look), /plants:middle: 60 pieces, 59 met in a close shape, 0 in two, 1 in none/));
  const pot = () => { const m = make('planter', 1); m.count = 1; m.setMatrixAt(0, M.makeTranslation(3, 0, 0)); return new Map([[m, new F.Dealt(m)]]); };
  ok('a planter of a scene without the close flowers keeps its one shape', F.gardens(pot, () => {}, () => false).size === 0);
  ok('where the page holds a close shape that was never met, it stops', throws(() => F.gardens(pot, () => {}, (is) => [G + 'planter', G + 'planter:clay'].some(is)), /planter: its close shape was never met/));
}

/* a colour that reaches only a part of its piece */
{
  const pot = inst('context:fair:furnishing:planter:clay', new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), plain(), 1), share = [0, 0, 0, 0, 0, 0, 0, 0, 0.56, 0.92, 0.97, 1]; pot.setColorAt(0, new THREE.Color(1, 0.5, 0));
  ok('a shape without the mask is not cut', F.cutByMask(pot) === null);
  pot.geometry.setAttribute('garden', new THREE.BufferAttribute(new Float32Array(share.flatMap((v) => [v, 0, 0, 0, v, 0, 0, 0, v, 0, 0, 0])), 4)); const cuts = F.cutByMask(pot);
  ok('a pot is cut into itself and its petals, near shares together', cuts.map((q) => `${q.mask}:${q.triangles}:${q.geometry.index.count}`).join() === '0:8:24,0.56:1:3,0.96:3:9', JSON.stringify(cuts.map((q) => [q.mask, q.triangles])));
  pot.geometry.userData.numbers33 = true; ok('a cut keeps what is noted on its shape', F.cutByMask(pot).every((q) => q.geometry.userData.numbers33));
  ok('the pot takes nothing of the colour, a petal its share', F.mixed([1, 0.5, 0], 0) === null && F.mixed([1, 0.5, 0], 0.56).map((v) => Math.round(v * 100)).join() === '100,72,44');
  pot.geometry.attributes.garden.setX(1, 1); ok('a colour that ends within a triangle stops it', throws(() => F.cutByMask(pot), /ends within a triangle/));
}

/* two shapes of one thing, and the lists the page packs as it draws */
{
  const { ReachField } = await import(pathToFileURL(path.join(WEB, 'js/reach-1933.js')).href), box = (h) => new THREE.BoxGeometry(1, h, 1), M = new THREE.Matrix4();
  const at = Array.from({ length: 60 }, (_, i) => [i * 25, 0]), T = named(new THREE.Group(), 'context'), S = new THREE.Scene(); S.add(T);
  const make = (name, h, g = T) => { const m = inst(name, box(h), plain(), at.length); m.count = 0; m.visible = false; g.add(m); return m; };
  const near = make('context:fair:furnishing:urn:near', 2), far = make('context:fair:furnishing:urn', 1), front = make('context:fair:neighbors:h:front', 9), shell = make('context:fair:neighbors:h:far', 8);
  const fill = (m, yes) => { let n = 0; for (const [x, z] of at) if (yes(x, z)) m.setMatrixAt(n++, M.makeTranslation(x, 0, z)); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; };
  const field = new ReachField('context:fair:lamps:reach'), Q = new Float32Array(300 * 16); for (let i = 0; i < 300; i++) M.makeTranslation(700, 0, i * 40).toArray(Q, i * 16);
  const poles = named(field.add(box(7), plain(), Q, null, Array(300).fill(100)), 'context:fair:lamps'); T.add(field, poles);
  // A shop whose far shape follows its close one in the same buffer: 12 triangles near, 4 far.
  const shop = named(new THREE.Mesh(new THREE.BoxGeometry(6, 6, 6), plain()), 'context:fair:shops_57th'); shop.geometry = shop.geometry.toNonIndexed(); shop.position.x = 600; shop.geometry.setDrawRange(0, 24); T.add(shop);
  const lot = new THREE.LOD(), paint = (g) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(n).map((_, i) => i % 2), 1)); return g; };
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true }), car = named(new THREE.InstancedMesh(paint(box(1.5)), vc, 2), 'context:fair:edges:cars:full'), tile = named(new THREE.InstancedMesh(paint(box(1.4)), vc, 9), 'context:fair:edges:cars:lot:0:far');
  lot.name = 'context:fair:edges:cars:near'; lot.cars = Array.from({ length: 9 }, (_, i) => ({ m: new THREE.Matrix4().makeTranslation(i * 3, 0, 0).elements, c: i % 3 ? [1, 0, 0] : [0, 0, 1] })); lot.tiers = [{ mesh: car, glass: null, reach: 110 }]; lot.reach = 110; lot.tiles = [tile]; lot.position.set(50, 0, 0); lot.add(car); T.add(lot, tile);
  const got = {}, protos = [], count = {}, notes2 = {}, read = [];
  await F.fairLayer('context', T, { scene: S, day: '1933-07-01', notes: notes2, eyes: [], keyAt: () => 'e0_n0', tell, drawn, uvNeeds: () => false, omit: () => {},
    a: { camera: eye, terrain: { groundHeight: () => 0 }, contextCity: { group: T, update: (dt, e) => { const d = (x, z) => Math.hypot(x - e.position.x, z - e.position.z);
      fill(near, (x, z) => d(x, z) < 26); fill(far, (x, z) => d(x, z) >= 26 && d(x, z) < 300); fill(front, (x, z) => d(x, z) < 330); fill(shell, (x, z) => d(x, z) >= 330); shop.geometry.setDrawRange(...(d(600, 0) > 60 ? [24, 12] : [0, 24])); } } },
    port: async () => ({ id: 'm', channels: new Set() }), prototype: async (kind, levels) => { protos.push([kind, levels.map((l) => l.distance_m), levels.map((l) => l.parts[0].d.h)]); return protos.length - 1; },
    place: (l, id, X) => { count[id] = (count[id] ?? 0) + 1; got[id] ??= X.elements[12]; }, readDraw: (o) => { o.geometry.computeBoundingBox(); return { I: [0, 1, 2], h: o.geometry.boundingBox.max.y * 2, c: o.geometry.attributes.color?.array }; },
    meshLayer: async (l, t, part) => { for (const o of part) read.push([o.name, o.geometry.drawRange.start, o.geometry.drawRange.count]); } });
  const p = (re) => protos.map((q, i) => [...q, count[i]]).filter(([k]) => re.test(k));
  const urn = p(/urn/), house = p(/neighbors/), lamp = p(/lamps/), cars = p(/edges:cars/);
  ok('an urn and its close shape are one thing with two levels, once a spot', urn.length === 1 && urn[0][3] === 60 && urn[0][2].join() === '2,1' && Math.abs(urn[0][1][1] - 26) < 4, JSON.stringify(urn));
  ok('so are a house and its shell, changed where the web changes them', house.length === 1 && house[0][3] === 60 && house[0][2].join() === '9,8' && Math.abs(house[0][1][1] - 330) < 4, JSON.stringify(house));
  ok('a field of lamps is read from its whole list', lamp.length === 1 && lamp[0][3] === 300, JSON.stringify(lamp));
  ok('every parked car stands once, in its paint, with its far shape', cars.length === 2 && cars.reduce((n, c) => n + c[3], 0) === 9 && cars.every((c) => c[1].join() === '0,110'), JSON.stringify(cars));
  ok('a shop is read in its close shape', read.some(([n, a, b]) => /shops/.test(n) && a === 0 && b === 24), JSON.stringify(read));
  const tyre = F.painted(car.geometry, car.geometry.attributes.paint, [1, 0, 0]).attributes.color.array; ok('paint is on the body and not on the tyres', tyre.slice(0, 6).join() === '1,1,1,1,0,0', tyre.slice(0, 6).join());
}

/* 1933's South Side: what its shaders read at a corner, and the small pieces written out one by one */
{
  const [H, C, B, D] = await Promise.all(['south-halls', 'south-churches', 'south-hospitals', 'south-landmarks'].map((f) => import(pathToFileURL(path.join(WEB, `js/${f}-1933.js`)).href)));
  ok('the four files of the South Side are read', [H, C, B, D].every((f) => Object.keys(f).length));
  const hall33 = F.recipeOf(keyed('x|over:south-halls-1|close')), church33 = F.recipeOf(keyed('x|over:south-church-1933|close')), steps33 = F.recipeOf(keyed('x|surface-1933-2: LAYER 1|south-steps-1|close'));
  ok('each goes by its own name first', hall33.name === 'fair_hall33' && church33.name === 'fair_church33' && steps33.name.startsWith('fair_steps33_surface33_'), steps33.name);
  const box = () => new THREE.BoxGeometry(1, 1, 1), set = (g, k, size, f) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(24 * size).map((_, i) => f(Math.floor(i / size), i % size)), size));
  const g = set(set(box(), 'aHall', 4, (i, c) => (c ? i + c / 10 : 5)), 'aCell', 3, (i, c) => 100 + i + c / 10); F.southNumbers(g, plain(), hall33.record);
  const at = (k, i) => [g.attributes[k].getX(i), g.attributes[k].getY(i)].map((v) => Math.round(v * 10) / 10).join();
  ok("a hall's corner keeps its seven numbers", g.attributes.aFairFamily.getX(7) === 5 && at('uv', 7) === '107,107.1' && at('uv1', 7) === '7.1,7.2' && at('uv2', 7) === '7.3,107.2', hall33.record.numbers);
  ok('a hall without them stops it', throws(() => F.southNumbers(box(), plain(), F.recipeOf(keyed('south-halls-1')).record), /carry no aHall, aCell/));
  const c = () => { const q = box(); for (const k of ['uv', 'uv1']) q.deleteAttribute(k); return set(set(q, 'aSurf', 4, () => 2), 'aWin', 4, () => 1); };
  ok('and so does a church whose course is no longer said', throws(() => F.southNumbers(c(), plain(), church33.record), /its shader has no uCourse/));
  const m = named(new THREE.InstancedMesh(box(), plain(), 2)), rows = [[3, 0.6, 1, 10, 0, 5], [2, 1.2, 1, 40, 0, 5]].map(([x, y, z, e, u, n]) => ({ M: new THREE.Matrix4().makeTranslation(e, u, n).scale(new THREE.Vector3(x, y, z)).elements, tint: [0.5, 1, 1] }));
  m.geometry.translate(0, 0.5, 0); const w = F.pieceByPiece(m, rows, 'fair_steps33'), W = w.attributes; w.computeBoundingBox();
  ok('steps are written out where they stand, with the metres up the flight', W.position.count === 72 && Math.max(...[...W.uv.array].filter((_, i) => i % 2 === 0)).toFixed(2) === '1.20' && w.boundingBox.min.x === 8.5 && w.boundingBox.max.x === 41 && W.color.getX(3) === 0.5, JSON.stringify(w.boundingBox));
}

/* the numbers of a corner that only a shader reads */
{
  const { secondOf, readDraw } = await import('./tile_capture.js'), { patchHeapSurface, HEAP } = await import(pathToFileURL(path.join(WEB, 'js/heap-surfaces-1871.js')).href), at = new THREE.Matrix4();
  const coal = patchHeapSurface(plain()), road = keyed('chicago4d-street-grid-mapped-wear'), g = new THREE.PlaneGeometry(1, 1), lane = new THREE.PlaneGeometry(1, 1);
  g.setAttribute('aHeap', new THREE.BufferAttribute(new Float32Array([HEAP.coal, 0, HEAP.coal, .5, HEAP.spill, .25, HEAP.spill, 1]), 2)); lane.setAttribute('roadMM', new THREE.BufferAttribute(new Int16Array([-4000, 4000, -1500, 1500]), 1));
  const heaped = [...readDraw(new THREE.Mesh(g, coal), at, coal, { uv1: secondOf(coal) }).UV1].join(); ok("a heap's kind and the end of its spill travel as the second pair", heaped === '1,0,2,0.25,1,0.5,2,1', heaped);
  ok('so does the place across a roadway, in metres', Math.max(...readDraw(new THREE.Mesh(lane, road), at, road, { uv1: secondOf(road) }).UV1) === 4);
  ok('a photographed landmark has its heaps in the photograph\'s number, and plain ground has none', secondOf(keyed('chicago4d-photo-3951-runs:1:1:1|chicago4d-heap-4136:timber1:1:1:0')) === null && secondOf(keyed('chicago4d-street-grid-mapped')) === null && secondOf(plain()) === null);
}
/* a shop front's colour: brighter than 1, and the seed of its house */
{
  const { overOf, readDraw } = await import('./tile_capture.js'), js = (f) => import(pathToFileURL(path.join(WEB, `js/${f}.js`)).href), { weatherCity } = await js('city-weather-1871'), { facadeTint } = await js('city-fronts');
  const kit = (await import(pathToFileURL(path.join(WEB, '../../data/context/1871/kit.json')).href, { with: { type: 'json' } })).default.fronts.materials, at = new THREE.Matrix4(), notes = {}; let seeds = 0, off = 0, houses = 0;
  for (const [family, facade] of [['brick', 'brick'], ['stone', 'stone'], ['painted', 'painted'], ['clapboard', 'frame']]) {
    const m = weatherCity(Object.assign(plain(), { name: `fronts_${family}`, vertexColors: true }), { atlas: false, family, match: kit[family].match }), over = overOf(m), c = [];
    for (let tone = 0; tone < 12; tone++) for (let k = 0; k < 25; k++) { const t = facadeTint(facade, tone, k / 24); for (let q = 0; q < 3; q++) c.push(...t.map((v, i) => v * kit[family].match[i])); }
    const g = new THREE.BufferGeometry(), n = c.length / 3, colour = new Float32Array(c); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.map((_, i) => i % 7)), 3)); g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    const C = readDraw(new THREE.Mesh(g, m), at, m, { notes }).C;
    for (let i = 0; i < n; i++) { houses++; for (let k = 0; k < 3; k++) {
      const byte = Math.round(C[i * 4 + k] / 257), lift = Math.floor(Math.round(C[i * 4 + 3] / 257) / 6 ** k) % 6 * over.lift, was = colour[i * 3 + k], match = over.match[k];
      if (Math.floor(Math.min(1, was / match) * 255 + 0.5) !== byte) seeds++; off = Math.max(off, Math.abs((byte / 255 + lift) * match / was - 1));
    } }
  }
  ok("a shop front keeps the bytes its house's age and paint are drawn from, in the 8 bits Unreal keeps", houses === 3600 && seeds === 0, `${seeds} of ${houses}`);
  ok('and its colour, above 1 too, to one part in eighty', off < 1 / 80 && !notes.coloursClamped, off.toFixed(4));
  const m = weatherCity(Object.assign(plain(), { name: 'fronts_brick', vertexColors: true }), { atlas: false, family: 'brick', match: kit.brick.match }), g = new THREE.PlaneGeometry(1, 1); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(3), 3)); readDraw(new THREE.Mesh(g, m), at, m, { notes });
  ok('a wall brighter than that is counted, a wall with no match in its shader stops the export, and the parts of a front have neither', notes.coloursClamped === 4 && throws(() => overOf(Object.assign(plain(), { name: 'fronts_stone' })), /match/) && overOf({ name: 'fronts_parts' }) === null);
}
/* any other corner brighter than 1 */
{
  const { readDraw, brightOnes, timesOf } = await import('./tile_capture.js'), at = new THREE.Matrix4(), g = new THREE.BufferGeometry(), notes = {};
  const c = [[1.56, 1.2, 0.03], [0.9, 1.1, 0.4], [1, 1, 1], [0.021, 0.013, 0.008], [0.5, 0.4, 1], [1, 0.3, 0.2]], m = Object.assign(plain(), { vertexColors: true }), mat = { id: 'bark_0123456789ab', json: { name: 'bark_0123456789ab', doubleSided: true } };
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.flatMap((_, i) => [i, i % 2, i * i])), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c.flat()), 3)); g.setAttribute('aFairFamily', new THREE.BufferAttribute(new Uint8Array([7, 7, 7, 9, 9, 9]), 1));
  const d = readDraw(new THREE.Mesh(g, m), at, m, { notes }), parts = brightOnes(mat, d), back = parts.flatMap((p) => [0, 1, 2].map((i) => [0, 1, 2].map((k) => Math.round(p.d.C[i * 4 + k] / 257) / 255 * (p.mat.times ?? 1)))), want = [...c.slice(3), ...c.slice(0, 3)];
  ok('a corner above 1 keeps its colour: its face goes to a surface that counts it more than once, the dark one beside it keeps its own', parts.length === 2 && parts[0].mat === mat && parts[1].mat.times === 2 && back.every((v, i) => v.every((x, k) => Math.abs(x - want[i][k]) <= (i < 3 ? 0.5 : 1) / 255 + 1e-6)) && !notes.coloursClamped, JSON.stringify(back));
  ok('that surface has a name of its own and the rest of the first, and the fourth number stays', parts[1].mat.id === 'bark_012345678010' && parts[1].mat.json.name === parts[1].mat.id && parts[1].mat.json.doubleSided && mat.json.name === mat.id && parts[0].d.C[3] === 9 * 257 && parts[1].d.C[3] === 7 * 257 && parts.every((p) => p.d.times === undefined && p.d.coded));
  ok('a shape with no such corner stays as it was, and one above 4 is counted', timesOf(1) === 1 && timesOf(1.05) === 1 && timesOf(1.06) === 1.25 && timesOf(9) === 4 && brightOnes(mat, { C: d.C, I: d.I })[0].mat === mat && (g.attributes.color.setX(0, 5), readDraw(new THREE.Mesh(g, m), at, m, { notes }), notes.coloursClamped === 1));
}
/* a piece stretched where it is set down */
{
  const { leanOf, readDraw } = await import('./tile_capture.js'), read = (g) => readDraw(new THREE.Mesh(g, plain()), new THREE.Matrix4(), plain()), slopes = new THREE.BufferGeometry();
  slopes.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5, 0, 1, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5]), 3)); slopes.computeVertexNormals(); const roof = [read(slopes)], box = [read(new THREE.BoxGeometry(1, 1, 1))];
  const want = Math.atan2(2, 1) - Math.atan2(2 / 8, 1), got = leanOf(roof, [[8, 1, 12]]);
  ok('a gable drawn out to a low roof is found by how far its light would lie wrong', Math.abs(got - want * 180 / Math.PI) < 0.01, got.toFixed(2));
  ok('one only made larger is not, nor a box however it is drawn out', leanOf(roof, [[3, 3, 3]]) === 0 && leanOf(box, [[9, 1, 4]]) < 1e-4 && leanOf(roof, []) === 0);
}
/* a roof wound inside out */
{
  const { insideOut, withTurned, readDraw } = await import('./tile_capture.js'), at = new THREE.Matrix4(), read = (g) => readDraw(new THREE.Mesh(g, plain()), at, plain());
  const turned = (g) => { const i = g.index.array; for (let t = 0; t < i.length; t += 3) [i[t + 1], i[t + 2]] = [i[t + 2], i[t + 1]]; const n = g.attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] = -n[k]; return g; };
  const roof = () => new THREE.ConeGeometry(8, 3, 4, 1, true).translate(0, 6, 0), walls = read(new THREE.BoxGeometry(8, 4, 8).translate(0, 2, 0)), ground = read(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2)), good = read(roof()), bad = read(turned(roof()));
  const count = (...l) => insideOut(l.map((d) => ({ d, both: false, ground: d === ground }))).map((f) => f.length), faces = good.I.length / 3;
  ok('the slopes of a roof that looks down under the open sky are found, every one', count(walls, bad, ground).join() === `0,${faces},0`, count(walls, bad, ground).join());
  ok('a roof that looks up, a closed body and its underside over the air are left one-sided', count(walls, good, ground).join() === '0,0,0' && count(read(new THREE.BoxGeometry(4, 1, 4).translate(0, 9, 0))).join() === '0');
  ok('so is a ceiling with a roof over it, and what is drawn from both sides already', count(bad, read(roof().translate(0, 0.3, 0)))[0] === 0 && insideOut([{ d: bad, both: true }])[0].length === 0);
  const both = withTurned(bad, insideOut([{ d: bad }])[0]), half = bad.I.length, up = (t) => { const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(both.P, both.I[t + k] * 3)); return b.sub(a).cross(c.sub(a)).y > 0 && both.N[both.I[t] * 3 + 1] > 0; };
  ok('they are laid on once more, turned: the web\'s own faces first, then the ones seen from above', both.I.length === 2 * half && [...Array(half / 3).keys()].every((t) => !up(t * 3) && up(half + t * 3)));
}
/* what the exporter does with those corners, step by step */
{
  const src = (await import('node:fs')).readFileSync(path.join(HERE, 'tile_capture.js'), 'utf8'), X = await import('./tile_capture.js'), at = new THREE.Matrix4();
  // A step of capture() that needs no page is cut out of the file and run as it stands: what it calls, and in what order, is what is tested.
  const step = (head, given) => { const from = src.indexOf(head); if (from < 0 || src.indexOf(head, from + 1) >= 0) throw new Error(`tile_capture.js has "${head}" ${from < 0 ? 'no' : 'more than one'} time`);
    let depth = 0, i = src.indexOf(') {', from) + 2; do { depth += { '{': 1, '}': -1 }[src[i]] ?? 0; i++; } while (depth); return new Function(...Object.keys(given), `return (${src.slice(from, i)});`)(...Object.values(given)); };
  const js = (f) => import(pathToFileURL(path.join(WEB, `js/${f}.js`)).href), { weatherCity } = await js('city-weather-1871'), { facadeTint } = await js('city-fronts'), kit = (await import(pathToFileURL(path.join(WEB, '../../data/context/1871/kit.json')).href, { with: { type: 'json' } })).default.fronts.materials;
  const softened = [], partsOf = step('async function partsOf(', { runsOut: X.runsOut, notes: {}, slug: X.slug, subset: () => 'thin', port: async (m) => { softened.push(m.name); return { id: `${m.name}_softedge` }; } });
  const split = {}; for (const [family, facade] of [['brick', 'brick'], ['stone', 'stone'], ['painted', 'painted'], ['clapboard', 'frame']]) {
    const m = weatherCity(Object.assign(plain(), { name: `fronts_${family}`, vertexColors: true }), { atlas: false, family, match: kit[family].match }), c = [], g = new THREE.BufferGeometry();
    for (let tone = 0; tone < 12; tone++) for (let k = 0; k < 25; k++) { const t = facadeTint(facade, tone, k / 24); for (let q = 0; q < 3; q++) c.push(...t.map((v, i) => v * kit[family].match[i])); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.map((_, i) => i % 7)), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3));
    const mat = { id: m.name, json: {}, over: X.overOf(m) }, d = X.readDraw(new THREE.Mesh(g, m), at, m), got = await partsOf('context:1871', m, mat, d); split[family] = got.length === 1 && got[0].mat === mat && got[0].d === d && [...d.C].filter((_, i) => i % 4 === 3).every((v) => v < 65200);
  }
  ok("a shop front of 1871 stays one surface: its fourth number is the light above 1, not how much of it is there", Object.values(split).every(Boolean) && !softened.length, `${JSON.stringify(split)} ${softened}`);
  const strip = Object.assign(plain(), { name: 'verge', vertexColors: true, transparent: true }), sg = new THREE.PlaneGeometry(4, 2, 4, 1), a = new Float32Array(sg.attributes.position.count * 4).fill(1); for (let i = 0; i < a.length / 4; i++) if (Math.abs(sg.attributes.position.getX(i)) > 1.9) a[i * 4 + 3] = 0;
  sg.setAttribute('color', new THREE.BufferAttribute(a, 4)); const sd = X.readDraw(new THREE.Mesh(sg, strip), at, strip), cut = X.runsOut(strip, { json: {} }, sd);
  ok('a strip that runs out still gives its last faces a soft edge', cut.thin.length === 4 && cut.full.length === 4 && (await partsOf('railway', strip, { id: 'verge', json: {} }, sd)).map((p) => p.mat.id).join() === 'verge,verge_softedge');
  ok('and so does nothing whose fourth number is another thing', [[{ coded: true }, {}], [{}, { over: {} }], [{}, { json: { alphaMode: 'BLEND' } }]].every(([d, m]) => !X.runsOut(strip, { json: {}, ...m }, { ...sd, ...d }).thin.length));

  // brighter than 1: on its way into a tile, and into a shared shape
  const pale = Object.assign(plain(), { vertexColors: true }), pg = new THREE.PlaneGeometry(1, 1), mat = { id: 'bloom_0123456789ab', json: { name: 'bloom_0123456789ab' } }; pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1.9), 3));
  const filed = new Map(), file = step('function file(', { brightOnes: X.brightOnes, count: () => {}, wanted: () => true, originOf: () => [0, 0], tileOf: () => ({ draws: filed }), keyAt: () => 'e0_n0', cutToGrid: null, subset: null, clipBig: null, T: 200, only: true, rowOf: null });
  file('back-yards', mat, X.readDraw(new THREE.Mesh(pg, pale), at, pale)); const into = [...filed.values()];
  ok('a draw brighter than 1 is filed under a surface that counts it twice', into.length === 1 && into[0].mat.times === 2 && into[0].parts.every((p) => p.times === undefined && p.C[0] === Math.round(1.9 / 2 * 65535)), into.map((q) => q.mat.id).join());
  const shapes = new Map(), prototype = step('async function prototype(', { brightOnes: X.brightOnes, lookFolded: () => {}, settled: (k, m, d) => d, slug: X.slug, sha: X.sha, prototypes: shapes });
  await prototype('back-yards peony', [{ distance_m: 0, parts: [{ mat, d: X.readDraw(new THREE.Mesh(pg, pale), at, pale) }] }]); const shape = [...shapes.values()][0].levels[0].parts;
  ok('and so is a shape that is set down many times', shape.length === 1 && shape[0].mat.times === 2 && shape[0].d.times === undefined, shape.map((q) => q.mat.id).join());

  // set down drawn out, and wound inside out
  const gable = new THREE.BufferGeometry(); gable.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5, 0, 1, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5]), 3)); gable.computeVertexNormals(); const roof = [X.readDraw(new THREE.Mesh(gable, plain()), at, plain())];
  ok('a gable drawn out to a low roof has its light set right, one a little lower than it is wide has not', X.leans(roof, [[8, 1, 12]]) && !X.leans(roof, [[1.2, 1, 1.2]]) && /if \(leans\(p\.levels\[0\]\.parts/.test(src));
  const flip = (g) => { const i = g.index.array; for (let t = 0; t < i.length; t += 3) [i[t + 1], i[t + 2]] = [i[t + 2], i[t + 1]]; for (let k = 0, n = g.attributes.normal.array; k < n.length; k++) n[k] = -n[k]; return g; }, cone = () => X.readDraw(new THREE.Mesh(flip(new THREE.ConeGeometry(8, 3, 4, 1, true).translate(0, 6, 0)), plain()), at, plain());
  const heard = [], draws = [{ layer: 'context', mat: { id: 'roof', json: {} }, parts: [cone()] }, { layer: 'context', mat: { id: 'hall', json: {} }, parts: [{ ...cone(), UV2: new Float32Array(2) }] }], was = draws.map((g) => g.parts[0]); draws[1].parts[0].P = draws[1].parts[0].P.map((v, i) => (i % 3 ? v : v + 100));
  X.roofsTurned(draws, () => false, (g, kept, faces) => heard.push(`${g.mat.id} ${kept} ${faces}`));
  ok('the slopes of an inside-out roof are written both ways round, but for a shape whose corners look their own way, and both are counted', draws[0].parts[0].I.length === 2 * was[0].I.length && draws[1].parts[0] === was[1] && heard.join('; ') === 'roof turned 4; hall left_as_the_web_has_them 4', heard.join('; '));
  ok('every tile within the grid is asked for them', src.split("if (k !== 'outer') roofsTurned([...t.draws.values()]").length === 2);

  // the names on the corner lamps
  const { createConfidenceView } = await js('confidence'), sign = plain(); sign.customProgramCacheKey = () => 'street-names|16.0|73.0'; const bare = X.sheetOfNames(sign); createConfidenceView({}).patch(sign);
  ok('the sheet of street names is read from the key, whatever confidence.js writes before it', bare.join() === '16,73' && X.sheetOfNames(sign).join() === '16,73' && /over:/.test(sign.customProgramCacheKey()), sign.customProgramCacheKey());
  ok('a key that does not say it stops the export', throws(() => X.sheetOfNames(keyed('street-names|x|y')), /sheet of street names/) && throws(() => X.sheetOfNames(keyed('chicago4d-confidence')), /sheet of street names/));
  const lamps = [[0, 0], [30, 0], [60, 0]].map(([e, n], i) => ({ id: `lamp.${i}`, e, n })), fire = (e) => e > 50;
  ok('a name on a lamp whose glass broke in the fire is counted as left out, any other that is missing stops the export', X.namesBurnt('street-furniture', lamps, [[0, 0], [30, 0]], 3, fire) === 1 && X.namesBurnt('street-furniture', lamps, lamps.map((l) => [l.e, l.n]), 3, fire) === 0
    && throws(() => X.namesBurnt('street-furniture', lamps, [[0, 0], [60, 0]], 3, fire), /2 of 3 street names.*lamp\.1/) && throws(() => X.namesBurnt('street-furniture', lamps, [[0, 0], [30, 0]], 4, fire), /street names/));

  // one sheet on another
  const lay = (name, order = 0, mat = '') => X.laidOver({ name, renderOrder: order, userData: {} }, { name: mat });
  ok('the terrace round the Grand Basin lies a little over the lawn it runs out in, less than a walk does, and what stands on it is not moved', lay('context:fair:basin:quay') > 0.001 && lay('context:fair:basin:quay') < 0.01 && lay('context:fair:walk:3') === 0 && lay('context:fair:basin:quay-lamp') === 0 && lay('', 0.2, 'context-grounds') === 0.0015);

  // what stands at the foot of a tree is named, not called a far shape
  ok('the earth at the foot of near plants is left out by what it is', /bare earth/.test(X.leftByName('timber-root-shade')) && /far stand-in/.test(X.leftByName('railway-ties-far-3')) && X.leftByName('context:fair:walk:worn') === null);
}
/* a picture whose fourth channel is no opacity */
{
  const { encodePng, losesColour } = await import('./tile_capture.js'), { inflateSync } = await import('node:zlib'), w = 5, h = 4, px = Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 73 + (i >> 3) * 29) & 255); px[3] = 0; px[7] = 1; px[11] = 255;
  const read = (b) => { const dv = new DataView(b.buffer, b.byteOffset), out = new Uint8Array(w * h * 4); let at = 8, idat = [], ends = false; while (at < b.length) { const n = dv.getUint32(at), name = String.fromCharCode(...b.subarray(at + 4, at + 8)); if (name === 'IDAT') idat.push(...b.subarray(at + 8, at + 8 + n)); if (name === 'IEND') ends = at + 12 + n === b.length; at += 12 + n; }
    const raw = inflateSync(Uint8Array.from(idat)), n = w * 4; for (let y = 0; y < h; y++) for (let i = 0; i < n; i++) out[y * n + i] = raw[y * (n + 1) + 1 + i] + (raw[y * (n + 1)] === 2 ? (y ? out[(y - 1) * n + i] : 0) : i > 3 ? out[y * n + i - 4] : 0); return ends && out; };
  ok('every colour of it comes back as it was, under a fourth number of nought too', read(await encodePng({ w, h, px, opaque: false })).join() === px.join());
  ok('a picture that a canvas keeps whole goes the old way', losesColour(px) && !losesColour(px.map((v, i) => (i % 4 === 3 ? 255 : v))) && !losesColour(px.map((v, i) => (i % 8 < 4 ? 0 : i % 4 === 3 ? 255 : v))));
}
/* the floor of a boat, where the web hides the river with a lid nobody sees */
{
  const { boatFloor } = await import('./still_layers.js'), X = await import('./tile_capture.js'), { buildBoat } = await import(pathToFileURL(path.join(WEB, 'js/crossings.js')).href), doc = JSON.parse((await import('node:fs')).readFileSync(path.join(WEB, '../../data/boats/crossings_1812.json'), 'utf8'));
  const laid = (boat, lift, turn = 0.7, more = []) => {   // a boat of the record, turned and set down as the page does it
    const built = buildBoat(boat), m = new THREE.Matrix4().makeRotationY(turn).setPosition(40, lift, -7), move = (a) => { const o = new Float32Array(a.length), v = new THREE.Vector3(); for (let i = 0; i < a.length; i += 3) { v.fromArray(a, i).applyMatrix4(m); v.toArray(o, i); } return o; };
    const wood = { P: move(built.wood.pos), I: Uint32Array.from({ length: built.wood.pos.length / 3 }, (_, i) => i), C: Uint16Array.from({ length: built.wood.pos.length / 3 * 4 }, (_, i) => (i % 4 === 3 ? 65535 : Math.round(built.wood.col[Math.floor(i / 4) * 3 + i % 4] * 65535))) };
    const lid = move(built.mask); return { lid, wood, floor: boatFloor(lid, [wood, ...more], 0) };
  };
  const area = (d) => { let s = 0; for (let t = 0; t < d.I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(d.P, d.I[t + k] * 3)); s += b.sub(a).cross(c.sub(a)).y / 2; } return s; }, lidArea = (l) => Math.abs(area({ P: l, I: Uint32Array.from({ length: l.length / 3 }, (_, i) => i) }));
  const skiff = doc.boats.find((b) => b.kind === 'skiff') ?? doc.boats[0], low = -(skiff.hull.draft_m ?? 0.15), afloat = laid(skiff, low), f = afloat.floor;
  const ys = [...f.P].filter((_, i) => i % 3 === 1), red = [...f.C].filter((_, i) => i % 4 === 0), share = area(f) / lidArea(afloat.lid);
  ok('a boat that floats gets a floor a finger over the water, whole and seen from above', ys.every((y) => y > 0.005 && y < 0.03) && share > 0.5 && share < 1, `${share.toFixed(2)} of its lid`);
  ok('in the colour of its own wood, not white', Math.max(...red) < 0.6 * 65535 && red.every((v) => afloat.wood.C.includes(v)), Math.max(...red) / 65535);
  ok('one that lies dry has none, and neither has one that is under the water', laid(skiff, 1.5).floor === null && laid(skiff, -5).floor === null);
  const hit = new THREE.Raycaster(), hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.BufferAttribute(afloat.wood.P, 3)); const body = new THREE.Mesh(hull, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); body.updateMatrixWorld();
  const out = new THREE.Vector3(Math.sin(0.7), 0, Math.cos(0.7)), closed = [1, -1].every((s) => { let n = 0; for (let i = 0; i < f.P.length; i += 3) { const p = new THREE.Vector3().fromArray(f.P, i), edge = new THREE.Vector3(40, p.y, -7).sub(p).dot(out) * s < 0; if (!edge) continue; hit.set(p, out.clone().multiplyScalar(s)); if (!hit.intersectObject(body).length) n++; } return n === 0; });
  ok('its edges stay within the hull', closed);
  const two = (() => { const a = laid(doc.boats[0], low), b = laid(skiff, low, -0.4); const far = (q) => q.map((v, i) => (i % 3 ? v : v + 9)); const lid = new Float32Array([...a.lid, ...far(b.lid)]); return boatFloor(lid, [a.wood, { ...b.wood, P: far(b.wood.P) }], 0); })();
  ok('two boats under one lid get a floor each', two && new Set([...two.P].filter((_, i) => i % 3 === 0).map((x) => x > 44.5)).size === 2);
  const src = (await import('node:fs')).readFileSync(path.join(HERE, 'tile_capture.js'), 'utf8'), at = src.indexOf('if (mats.every((m) => m.colorWrite === false)) {');
  ok('nothing the web never shows is carried: it is asked before any mesh is read', at > 0 && at < src.indexOf('if (o.isBatchedMesh) {', at) && at < src.indexOf('const whole = drawn(o); tell.web(layer, whole);'));
  const web = (await import('node:fs')).readFileSync(path.join(WEB, 'js/vessel-model.js'), 'utf8') + (await import('node:fs')).readFileSync(path.join(WEB, 'js/crossings.js'), 'utf8');
  ok('the lids still go by their name', (web.match(/name = '(crossings-)?water-lid'/g) ?? []).length === 2);

  // a wood whose far trees are pictures
  const mat = { id: 'timber_leaves_0123456789ab', json: { name: 'timber_leaves_0123456789ab', doubleSided: true }, textures: [1] }, cards = { name: 'street-trees-cards', userData: { shapes: [{ fromM: 44 }] } }, own = await X.cardedLeaves(mat, cards);
  ok('the leaves of street trees have a surface of their own that says from where they are a picture', own.cardFrom === 44 && own.id !== mat.id && /^timber_leaves_[0-9a-f]{12}$/.test(own.id) && own.json.name === own.id && own.json.doubleSided && mat.cardFrom === undefined && (await X.cardedLeaves(mat, null)) === mat && (await X.cardedLeaves(mat, cards)).id === own.id);
  let stops = null; try { await X.cardedLeaves(mat, { name: 'x-cards', userData: {} }); } catch (e) { stops = e.message; } ok('a picture that does not say from where stops the export', /from where/.test(stops ?? ''));
  const { seasonUniforms } = await import(pathToFileURL(path.join(WEB, 'js/season.js')).href), was = seasonUniforms.uChiTurn.value; seasonUniforms.uChiTurn.value = 0.763; const day = await X.leavesNow(pathToFileURL(path.join(WEB, 'js')).href + '/'); seasonUniforms.uChiTurn.value = was;
  ok('the day of the leaves is read from season.js', day.turn === 0.763 && ['wilt', 'fresh', 'dry', 'snow', 'ice', 'dew', 'frost', 'rain'].every((k) => Number.isFinite(day[k])), JSON.stringify(day));
}
/* trodden ground that runs out into the grass */
{
  const { finish1893 } = await import(pathToFileURL(path.join(WEB, 'js/fair-paving-1893.js')).href), { secondOf, readDraw } = await import('./tile_capture.js'), worn = plain(), path93 = plain(); finish1893('worn', false, worn); finish1893('path', false, path93); const g = new THREE.PlaneGeometry(1, 1);
  g.setAttribute('fairEdge', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 0]), 1)); const second = secondOf(worn), d = readDraw(new THREE.Mesh(g, worn), new THREE.Matrix4(), worn, { uv1: second });
  ok('it has a surface of its own, and its corners say how near the rim they are', F.recipeOf(worn, 'context:fair:walk:3').name === 'fair_street_worn' && second?.of === 'fairEdge' && [...d.UV1].filter((_, i) => i % 2 === 0).sort().join() === '0,0,1,1');
  ok('another paving has neither', F.recipeOf(path93, 'context:fair:walk:3').name === 'fair_street' && secondOf(path93) === null);
}
/* what the web's shaders change is carried, or named as missing */
{
  const { judge, table } = await import('./web_shaders.mjs'), rules = { 'halls.js': [{ name: '^hall', as: 'Hall1933' }], 'soot.js': [{ gap: 'no soot' }], 'night.js': [{ gone: 'by day' }], 'both.js': [{ name: '^hall', as: 'Front1933' }] };
  const good = judge({ hall_1: { files: ['halls.js', 'night.js'], m2: 10.4 }, wall_2: { files: ['soot.js'], m2: 7 } }, rules);
  ok('a surface that is carried is promised, a gap has its area', !good.unknown.length && good.claims.hall_1 === 'Hall1933' && good.gaps['soot.js']['no soot'] === 7 && good.files['halls.js']['as Hall1933'].m2 === 10, JSON.stringify(good));
  ok('a web file nobody spoke of is unknown', /new\.js changes wall_2 \(7 m2\)/.test(judge({ wall_2: { files: ['new.js'], m2: 7 } }, rules).unknown.join()));
  ok('and so is a material its row leaves out', judge({ wall_2: { files: ['halls.js'], m2: 7 } }, rules).unknown.length === 1);
  { const said = judge({ water_surface_1: { files: ['terrain.js'], m2: 5 }, 'baked from above: terrain': { files: ['terrain.js'], m2: 9 }, 'baked from above: streets': { files: ['new.js'], m2: 3 } }, table());
    ok('a ground baked from above is asked too, and its far prairie is carried', !said.gaps['terrain.js'] && said.files['terrain.js'].carried.m2 === 9 && said.claims.water_surface_1 === 'Water' && said.unknown.length === 1, said); }
  { const fs = await import('node:fs'), dir = path.join(WEB, '../../data/scenes'), flora = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((s) => s.layers?.includes('flora')).map((s) => String(s.scene_id ?? s.id ?? s.year)).sort();
    const said = table()['terrain.js'].find((r) => /from above/.test(r.name)).by, lays = fs.readdirSync(path.join(WEB, 'js')).filter((f) => f.endsWith('.js') && /\.setFarSward\(/.test(fs.readFileSync(path.join(WEB, 'js', f), 'utf8')));
    ok('the years whose far prairie is called carried are those in which the web lays one', flora.length && flora.join() === (said.match(/\b1[89]\d\d\b/g) ?? []).join() && lays.join() === 'flora.js', `${flora} | ${lays}`); }
  ok('nor can one material be promised two surfaces', /promised two/.test(judge({ hall_1: { files: ['halls.js', 'both.js'], m2: 1 } }, rules).unknown.join()));
  const rows = Object.entries(table()).flatMap(([f, r]) => r.map((x) => [f, x])), odd = rows.filter(([, x]) => ['as', 'by', 'gone', 'gap'].filter((k) => x[k]).length !== 1 || Object.keys(x).some((k) => !['name', 'as', 'by', 'gone', 'gap', ...(x.as ? ['carried', 'without', 'read', 'hand'] : [])].includes(k) || (x.read && !x.carried?.length)));
  ok('a surface says what it has not of a file, and that is a gap', judge({ timber_leaves_1: { files: ['leaf-light.js'], m2: 6 } }, table()).gaps['leaf-light.js']["the pigment the sky's light takes up in a shaded spray"] === 6);
  { const row = table()['leaf-light.js'].find((x) => x.as === 'Crown'), claims = row.carried.join(' '), lit = (await import('node:fs')).readFileSync(path.join(HERE, 'web_leaves.py'), 'utf8');
    ok("the crown's fill is promised for the fixed share of the sky alone: the sky's light that Lumen brings is named as missing", /fixed share of the sky .*uLeafSky.*fill on it/.test(claims) && !/to the beam and to the fill/.test(claims) && row.without.some((w) => /sky's light itself: Lumen/.test(w)) && /Within = lerp\(Inner, Plain, Far\)/.test(lit)); }
  { const { mark } = await import('./web_shaders.mjs'), fs = await import('node:fs'), web = (f) => fs.readFileSync(path.join(WEB, 'js', f), 'utf8'), one = { timber_leaves_1: { files: ['leaf-light.js', 'leaf-soft.js'], m2: 6 } };
    ok('the leaves of the web read as when their rows were written', !judge(one, table()).unknown.length, judge(one, table()).unknown.join());
    const now = judge(one, table(), (f) => web(f).replace('vec3(1.94,1.49,.88)', 'vec3(1.94,1.49,.98)')).unknown;
    ok('one number changed in them stops the export, a remark does not', now.length === 1 && /^leaf-light\.js reads otherwise/.test(now[0]) && mark('a = 1; // one\n /* two */ b') === mark('a=1;b') && !judge(one, table(), (f) => `// new\n${web(f)}`).unknown.length, now.join()); }
  ok('every row of the table says one thing', rows.length > 0 && !odd.length, JSON.stringify(odd.slice(0, 3)));
}
console.log(bad.length ? `${bad.length} FAILED` : 'all passed'); process.exit(bad.length ? 1 : 0);
