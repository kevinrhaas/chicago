#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// From a server rooted at chicago/4d, or at site/ with /4d/ and --published:
// SMOKE_VIEWPORT=mobile FAIR_SHOTS=/tmp/homes node tools/test_fair_entrance_views.cjs http://localhost:8000/
// Omit FAIR_SHOTS to skip writing PNGs. Append --midways, --districts, --landmarks, --exhibits, --frontages, --galleries, --blocks, --terraces, --waterfront, --night, a year or building IDs to inspect a subset.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// T-4333 and T-4334. East, north in metres, then heading and pitch in degrees.
// The eleven exhibition homes and four adjacent displays in MODEL-HOMES.md.
// Move in from the comparison cameras to inspect the doors at visitor height.
const homes = [
  ['house_of_tomorrow', 2349, -4862.7, 53, 8],
  ['florida_tropical_house', 2339, -4810, 108, 5],
  ['home_planning_hall', 2334, -4791.9, 258.45, 10.49],
  ['owens_illinois_glass', 2324, -4776, 109, 12],
  ['johns_manville', 2259, -4709, 239, 7],
  ['sample_residence_a', 2304.08, -4674.94, 73.82, 8],
  ['sample_residence_b', 2313.05, -4707.53, 75.78, 9.8],
  ['sample_residence_c', 2325.56, -4737.04, 77.62, 8],
  ['common_brick_house', 2328.42, -4765.49, 75.78, 14.3],
  ['design_for_living', 2310.09, -4750.02, 255.78, 8],
  ['armco_ferro_house', 2313.77, -4765.75, 255.78, 8.4],
  ['general_houses', 2281.79, -4750.69, 253, .7],
  ['stransteel_house', 2286.93, -4771.84, 255.78, 9],
  ['home_planning_residence', 2328.31, -4870.92, 257.9, 1.9],
  ['sample_residence_d', 2212.59, -4691.94, 73.49, 6.9]
];

// Stand on the approach axis, looking up from the public walk.
const pavilions = [
  ['state_california', 4273.14, -10862.17, 269.53, 12],
  ['state_indiana', 4286.86, -10842.42, 109.89, 12],
  ['foreign_venezuela', 4644.5, -10951.89, 359.76, 12],
  ['foreign_brazil', 4540.48, -10921.18, 89.77, 12],
  ['foreign_guatemala', 4657.07, -10828.18, 179.75, 12]
];

// T-4340. Street, court and counter views on the two Midways.
const midways = {
  '1893': [
    ['midway_18', 3296.1, -11042.5, 180, 8],
    ['midway_25', 3791, -11091, 0, 5],
    ['midway_42', 3099, -11109, 18, 6],
    ['midway_20', 3485.2, -11148.85, 180, 7],
    ['midway_37', 3825.85, -11096, 0, 10],
  ['midway_26', 3814.39, -11110, 180, 12],
    ['midway_34', 4119, -11124, 180, 10]
  ],
  '1933': [
    ['streets_paris', 2187.55, -3855.72, 202, 1],
    ['carters_mystery_show', 2228.19, -4493.18, 249.78, 8],
    ['midway_show_fronts', 2240.3, -4526.07, 249.78, 9],
    ['midway_games', 2151.25, -4399.2, 337.8, 0],
    ['edwards_rancho', 2202.7, -4346.34, 68.8, 0],
    ['fishers_restaurant', 2282.4, -4385.8, 69.8, 0],
    ['oriental_village_1933', 2113, -4236, 117, 5]
  ],
};

// T-4350. Seven approaches plus the three Court side elevations in
// Jackson Park. A sixth field distinguishes views of the same building.
const districts = {
  '1893': [
    ['administration_building_1893',4755.85,-12026,246.16,17],
    ['agriculture_hall',5079.52,-11980.39,156.56,14],
    ['electricity_building',4747.95,-11935.44,337.8,14],
    ['manufactures_liberal_arts',4773.52,-11625.27,66.95,38],
    ['fisheries',4640.88,-10978.39,157.75,13],
    ['foreign_japan',4485.09,-11216.42,0,8],
    ['marine_cafe',4538.73,-11040.39,337.8,10],
    ['midway_30',4108.92,-11069.7,0,10],
    ['midway_11',2862.64,-11125.4,180,12],
    ['ferris_wheel',3202.36,-11084,180,17]
  ],
  '1933': [
    ['hall_of_science_1933',1970.9,-2884,180,10,'north'],
    ['hall_of_science_1933',1998.2,-2899,212,2,'terrace'],
    ['hall_of_science_1933',2014,-3033,257,13,'court'],
    ['flying_turns_entrance',2213.67,-4381.68,69.8,6],
    ['midway_funhouse',2154.50,-4350.97,257.8,9],
    ['lindy_loop_1933',2169.2,-4341.1,144.4,7.8],
    ['sky_ride_1933',1878,-2893,239,9,'west'],
    ['sky_ride_1933',2404,-2916,58,8,'east'],
    ['sky_ride_1933',2420,-2982,0,38,'boarding'],
    // Remain on the ground but use a narrow lens to resolve the distant crowns.
    ['loop_1933',2464,-2288,328.4,2.8,'carbide',3],
    ['loop_1933',2464,-2288,329.1,2.8,'mather',3]
  ]
};

// T-4356. Keep dry walking positions at the photographed facades.
const landmarks = {
  '1893': [
    ['machinery_hall',4857.24,-12074.98,156.21,22.62],
    ['transportation_building',4438.85,-11805.13,285.66,17],
    ['palace_fine_arts',4540,-10773,4,19,'gallery'],
    ['palace_fine_arts',4564,-10772,349,25,'corner']
  ],
  '1933': [
    ['adler_planetarium',2532,-2278.9,89,11],
    ['travel_and_transport',2591.5,-5718.75,260.8,27],
    ['general_motors',2528,-5418,12,17]
  ]
};

// T-4364. The Glass Block Building also belongs to the home planning walk.
const exhibits = {
  '1893': [
    ['cold_storage_house',4246,-12036,180,30,'arcade'],
    ['cold_storage_house',4285,-12100,270,16,'entrance'],
    ['foreign_canada',4911.15,-10908.10,299.4,19,'front'],
    ['foreign_canada',4906.1,-10916.9,331,18,'return'],
    ['forestry_building',5529.15,-12282.95,141.99,14,'veranda'],
    ['forestry_building',5659.22,-12439.5,321.99,10,'gable']
  ],
  '1933': [
    ['states_building',2447,-2808,155,24,'terrace'],
    ['states_building',2394,-2800,178,21,'arch'],
    ['pageant_grandstand',2586,-5710,107,10,'promenade'],
    ['pageant_grandstand',2625,-5700,252,7,'seats'],
    ['pageant_stage',2625,-5700,72,-3],
    ['pageant_stage_north',2624,-5677,68,1],
    ['pageant_stage_south',2635,-5721,71,1],
    homes.find(([id])=>id==='owens_illinois_glass')
  ]
};

// T-4368, T-4369. Entry and return views for the six architectural studies.
const frontages = {
  '1893': [
    ['fisheries',4675,-11069,350.3,15,'south'],
    ['fisheries',4570.07,-11044.33,107,10,'arcade'],
    ['foreign_japan',4499.04,-11178.49,270,19,'east'],
    ['foreign_japan',4501.98,-11208.35,286,15,'wing'],
    ['illinois_building',4388.6,-11004,0,19,'south'],
    ['illinois_building',4469.08,-10922.47,302.2,28,'east']
  ],
  '1933': [
    ['hall_of_science_1933',1974.6,-2918,216,9,'balconies',null,'hall_of_science_1933:ring_6:landing'],
    ['hall_of_science_1933',2003,-3060,255,12,'relief'],
    ['horticultural_1933',2334,-3411,154,16,'show'],
    ['horticultural_1933',2322,-3479.2,98.3,23,'portal'],
    ['chrysler_motors',2461.35,-5568.28,340.79,16,'south',51],
    ['chrysler_motors',2422.9,-5430.25,168.4,13.8,'north',40],
    ['chrysler_motors',2363,-5312,159,6,'display',39]
  ]
};

// T-4384. The lagoon-side restaurant, loggias and exhibition entrances.
const galleries = {
  '1893': [
    ['manufactures_liberal_arts',4761.66,-11643.36,48.03,17,'arch'],
    ['manufactures_liberal_arts',4789.20,-11654.47,107.91,13,'arcade'],
    ['electricity_building',4650.83,-11707.57,157.8,18,'restaurant'],
    ['electricity_building',4625.97,-11719.83,157.8,20,'lagoon'],
    ['womans_building',4333,-11100,270,20,'portal'],
    ['womans_building',4336.6,-11140,252,25,'garden']
  ],
  '1933': [
    ['federal_building',2327,-2736,102.6,14,'portal'],
    ['federal_building',2310,-2745,85,24,'pylons'],
    ['general_exhibits',1966,-3191.7,235,12,'terrace'],
    ['general_exhibits',1973,-3211,253,10,'canopy'],
    ['general_exhibits',1965.01,-3233.58,326.56,28.55,'ribs'],
    ['electrical_court',2369,-3171,112,-8,'pool'],
    ['adler_planetarium',2326,-2281.93,89.22,-3,'esplanade']
  ]
};

// T-4389. Forecourts, upper walks and the Federal pylons after dusk.
const terraces = {
  '1893': [
    galleries['1893'][4],
    ['mines_mining',4527.57,-11765.13,192,18,'portal'],
    ['mines_mining',4494.10,-11783.56,157,19,'loggia'],
    ['horticulture',4392.6,-11383.4,270,21,'entrance'],
    ['horticulture',4368,-11313,270,10,'wing']
  ],
  '1933': [
    galleries['1933'][1],
    ['federal_building',2024,-2740,90.2,2.8,'across',30.4],
    ['hall_of_religion',1985,-3486,93,10,'drive'],
    ['hall_of_religion',1993,-3518,43,11,'arch'],
    ['hall_of_religion',2046,-3503,302,22,'east'],
    ['general_exhibits',1951,-3224.28,268.5,4,'incline'],
    ['general_exhibits',1910.45,-3225.29,92,-12,'landing',null,'general_exhibits:arcade'],
    ['general_exhibits',1924,-3263,110,-1,'upper',null,'general_exhibits:terrace:2'],
    galleries['1933'][6],
    ['adler_planetarium',2329.4,-2281.88,89.22,-9,'mosaic',45]
  ]
};

// T-4374–4376. A named pose uses its Go to destination and optional walk surface.
// The two Gibbs views exercise both faces of the corner independently.
const blocks = {
  '1893': [
    ...pavilions,
    ['state_california',4271,-10934,296.57,22,'corner'],
    ['state_indiana',4279.85,-10839.89,109.88,22,'west'],
    ['state_virginia','virginia_piazza'],
    ['east_57th_storefront_massing:9','gibbs_corner'],
    ['east_57th_storefront_massing:10',4182,-10627,270,6],
  ],
  '1893_downtown': [
    ['downtown_1893_front_2_6_n_2_0',1025,-806,156.72,16,'adams',55],
    ['downtown_1893_pettibone',752,-803.5,204.79,26,'adams',71],
    ['downtown_1893_front_0_7_e_9_0',827,-1061,331.42,20,'north',56],
    ['prairie_1893_earlier_1615',1399,-2996,69.93,12,'pair',43],
    ['prairie_1893_earlier_1702',1401,-3094,271.38,12,'west',48],
    ['downtown_1893_venetian','venetian_washington'],
    ['south_1893_haven_school','haven_school','south_wabash:walk:17:east'],
    ['south_1893_indiana_west_carleton','carleton_flats','prairie_indiana:walk:28:return:1'],
  ]
};

// T-4655–4657. The first upper gallery, the two garden flights, the
// view from the opposite bank and the four legible monthly pool designs.
const waterfront = {
  '1933': [
    terraces['1933'][1],
    terraces['1933'][9],
    ['adler_planetarium',2345.55,-2285.65,49,-13,'november',52],
    ['adler_planetarium',2358.5,-2285.4,42,-13,'october',52],
    ['adler_planetarium',2379,-2285.18,39,-14,'september',52],
    ['hall_of_religion',2030.73,-3503.57,315.43,10,'terrace'],
    ['hall_of_religion',2039.14,-3509.72,202.14,6,'steps'],
    ['general_exhibits',1927,-3181.7,268,8,'north-stair'],
    ['general_exhibits',1943,-3193,270,2,'north-terrace',null,'general_exhibits:terrace:1'],
    ['general_exhibits',1906.55,-3159,5,-8,'viaduct',null,'general_exhibits:north-apron'],
    ['general_exhibits',1916,-3139,282,18,'underpass']
  ]
};

async function capture({pose, save, night}) {
  if (typeof pose[1] === 'string') {
    const stop = window.__chicago4d.scene.anchors.find(s => s.id === pose[1]);
    if (!stop) throw Error('Missing arrival ' + pose[1]);
    pose = [pose[0], stop.local_e, stop.local_n, stop.yaw_deg, stop.pitch_deg, null, null, pose[2]];
  }
  const [id, local_e, local_n, yaw_deg, pitch_deg] = pose;
  const { walker, camera, renderer, scene3d, contextCity, terrain } = window.__chicago4d;
  const { WALK } = await import('./js/walker.js');
  walker.teleport({local_e, local_n, yaw_deg, pitch_deg});
  walker.update(.05, {forward:0, strafe:0, flying:false, yawDelta:0, pitchDelta:0, clearLook(){}});
  const {e, n, groundY, flying} = walker.state;
  // The north landing and south sidewalks stand above bare terrain. Require the named walk
  // surface to contain the camera and the walker to stand on its top.
  let footing=terrain.surfaceHeight(e,n);
  const deckId=pose[7];
  if (deckId) {
    const {insideDeck,deckHeightAt}=await import('./js/deck-surface.js');
    const deck=contextCity.decks.find(d=>d.id===deckId);
    if (!deck || !insideDeck(e,n,deck.pts)) throw Error('Outside walk surface ' + deckId);
    footing=deckHeightAt(deck,e,n);
    if (!Number.isFinite(footing)) throw Error('Missing walk surface height at ' + deckId);
  }
  if (flying || terrain.isWater(e,n) || Math.hypot(e-local_e, n-local_n) > .01 ||
      Math.abs(camera.position.y-groundY-WALK.eyeHeight) > .01 ||
      Math.abs(footing-groundY) > .01) throw Error('Invalid camera footing at ' + id);

  const originalFov=camera.fov;
  if (pose[6]) {
    camera.fov=pose[6];
    camera.updateProjectionMatrix();
  }
  renderer.setRenderTarget(null);
  const gl = renderer.getContext();
  const { drawingBufferWidth:w, drawingBufferHeight:h } = gl;
  function draw() {
    renderer.render(scene3d, camera);
    const bytes = new Uint8Array(w*h*4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL error at ' + id);
    return bytes;
  }
  const before = draw();
  const png = save && renderer.domElement.toDataURL('image/png').split(',')[1];

  // Isolate the inward faces of the Federal pylons. A red tower above
  // white glints must not pass. WebGL row zero is the bottom of the view.
  if (night && id==='federal_building' && pose[5]==='across') {
    const lights=scene3d.getObjectByName('context:fair:lagoon_shore_1933:lights');
    const face=lights.geometry.attributes.aRedFace;
    const original=face.array.slice();
    let pale;
    try {
      face.array.fill(0);
      face.needsUpdate=true;
      pale=draw();
    } finally {
      face.array.set(original);
      face.needsUpdate=true;
    }
    let red=0;
    for (let i=0;i<4*w*Math.floor(.4*h);i+=4) {
      const excess=before[i]-before[i+1];
      if (excess>18 && excess-(pale[i]-pale[i+1])>18) red++;
    }
    if (red<w*h*.0001) throw Error('Missing red Federal reflections at night, changed pixels '+red);
  }

  // Several buildings share each mesh. Only compare samples that the
  // actual visitor picker assigns to the requested building.
  const furnishing=pose[5]==='pool' && id==='electrical_court' ? 'hedge:court'
    : ['mosaic','november','october','september'].includes(pose[5]) && id==='adler_planetarium' ? 'pool'
    : pose[5]==='esplanade' && id==='adler_planetarium' ? 'hedge' : null;
  const samples = [];
  if (!furnishing) for (const x of [-.14, 0, .14]) for (const y of [-.1, 0, .1]) {
    const hit = contextCity.pickAt({x,y}, camera);
    if (hit?.id === id) samples.push(4*(Math.floor((1+y)*h/2)*w + Math.floor((1+x)*w/2)));
  }
  const building = {
    administration_building_1893:'administration-building-1893',
    hall_of_science_1933:'hall-of-science-1933',
    ferris_wheel:'ferris-wheel-1893',
    sky_ride_1933:'sky-ride-1933'
  }[id] ?? id;
  const prefix = 'context:fair:' + (furnishing ? 'furnishing:'+furnishing : building);
  const meshes = contextCity.group.children.filter(m => {
    if (!m.visible) return false;
    if (id.startsWith('south_1893_')) return m.name.startsWith('context:south-1893:');
    if (id.startsWith('prairie_1893_')) return m.name === 'prairie-1893:' + id;
    if (id.startsWith('downtown_1893_')) return m.name.startsWith('context:downtown-1893:');
    if (id.startsWith('east_57th_storefront_massing:')) return m.name === 'context:fair:shops_57th_1893';
    return (!furnishing && m.name.startsWith('context:fair:district:')) || m.name === prefix ||
      m.name.startsWith(prefix + ':');
  });
  const auto = renderer.shadowMap.autoUpdate;
  let after;
  try {
    renderer.shadowMap.autoUpdate = false;
    for (const mesh of meshes) mesh.visible = false;
    after = draw();
  } finally {
    for (const mesh of meshes) mesh.visible = true;
    renderer.shadowMap.autoUpdate = auto;
    camera.fov=originalFov;
    camera.updateProjectionMatrix();
  }
  // Furnishings do not participate in picking. Require a visible change
  // across the frame when only the target instances are removed.
  if (furnishing) {
    let pixels=0;
    for (let i=0;i<before.length;i+=4) {
      if (Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+
          Math.abs(before[i+2]-after[i+2])>48) pixels++;
    }
    if (pixels<w*h*.001) throw Error('No visible furnishing at '+id+' ('+pixels+' pixels)');
    return {png,pixels};
  }
  const changed = samples.filter(i => Math.abs(before[i]-after[i]) +
    Math.abs(before[i+1]-after[i+1]) + Math.abs(before[i+2]-after[i+2]) > 48);
  return {png, hits:samples.length, visible:changed.length};
}

async function run() {
  const [, , root, ...args] = process.argv;
  const night = args.includes('--night');
  const groups = {'--midways':midways,'--districts':districts,'--landmarks':landmarks,'--exhibits':exhibits,'--frontages':frontages,'--galleries':galleries,'--blocks':blocks,'--terraces':terraces,'--waterfront':waterfront};
  const filters = args.filter(arg => !['--published','--night'].includes(arg) && !Object.hasOwn(groups,arg));
  const group = args.find(arg=>Object.hasOwn(groups,arg));
  const sites = group ? groups[group] : Object.fromEntries(['1893','1933','1893_downtown'].map(year=>{
    const initial = year==='1893' ? pavilions : year==='1933' ? homes : [];
    // Reused camera records should only run once during a full sweep.
    return [year,[...new Set([...initial,...Object.values(groups).flatMap(g=>g[year] ?? [])])]];
  }));
  for (const key of filters) {
    assert.ok(Object.hasOwn(sites,key) || Object.values(sites).flat().some(p=>p[0]===key), 'Unknown site ' + key);
  }
  const base = new URL(args.includes('--published') ? 'walk/' : 'renderers/web/', root.replace(/\/?$/, '/'));
  const profile = process.env.SMOKE_VIEWPORT || 'desktop';
  assert.ok(['mobile', 'desktop'].includes(profile));
  const mobile = profile === 'mobile';
  const viewport = mobile ? {width:390, height:780} : {width:1280, height:800};
  const out = process.env.FAIR_SHOTS;
  if (out) fs.mkdirSync(out, {recursive:true});
  const browser = await chromium.launch({
    executablePath: process.env.PW_EXECUTABLE || process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage']
  });
  const blocked = [];
  try {
    for (const [year,group] of Object.entries(sites)) {
      const poses = group.filter(([id])=>!filters.length || filters.includes(year) || filters.includes(id));
      if (!poses.length) continue;
      const page = await browser.newPage({viewport, hasTouch:mobile});
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        if (m.type() === 'error' && /WebGL|shader|THREE\./i.test(m.text())) errors.push(m.text());
      });
      page.on('response', r => {
        if (r.request().method() === 'GET' && r.status() >= 400 && new URL(r.url()).origin === base.origin)
          errors.push(r.status() + ' ' + r.url());
      });
      await page.goto(base + '?year=' + year + '&detail=' + (mobile ? 'light' : 'full'), {waitUntil:'commit'});
      await page.waitForFunction(() => window.__chicago4d?.ready, null, {timeout:600000, polling:1000});
      assert.equal(await page.evaluate(() => {
        window.__chicago4d.setAnimationHold(true);
        return window.__chicago4d.scene.id;
      }), year);
      if (night) assert.equal(await page.evaluate(async () => {
        const clock = window.__chicago4d.timeOfDay;
        await clock.set('21:30', {transient:true});
        return clock.current.hhmm;
      }), '21:30');
      for (const pose of poses) {
        const name = [year,profile,pose[0],pose[5],night && 'night'].filter(Boolean).join('-');
        const {png, hits, visible, pixels} = await page.evaluate(capture, {pose, save:!!out, night});
        if (out) fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(png, 'base64'));
        if (pixels) console.log(name, pixels, 'visible furnishing pixels');
        else console.log(name, hits, 'picked and', visible, 'visible of 9');
        if (visible < 3) blocked.push(name);
      }
      await page.close();
      assert.deepEqual(errors, []);
    }
    assert.deepEqual(blocked, [], 'Insufficient visible samples at ' + blocked.join(', '));
  } finally {
    await browser.close();
  }
}
run().catch(e => {console.error(e); process.exitCode = 1;});
