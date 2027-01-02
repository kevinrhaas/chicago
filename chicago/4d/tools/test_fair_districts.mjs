#!/usr/bin/env node
/** Fairground map, movement and renderer checks in both published detail tiers. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { MASS_REACH_M } = await import('../renderers/web/js/streets-1893.js');

const dataBase = new URL('../data/', import.meta.url);
// `node tools/test_fair_districts.mjs 1933` checks one fair; without a year, both.
const only = process.argv[2];
assert.ok(!only || only==='1893' || only==='1933');
for (const [sceneId, jaunt] of [['1893','columbian-exposition-fairgrounds'], ['1933','century-of-progress-fairgrounds']]) {
  if (only && only!==sceneId) continue;
  const scene = JSON.parse(await readFile(new URL('scenes/'+sceneId+'.json',dataBase)));
  const tour = JSON.parse(await readFile(new URL('jaunts/'+jaunt+'.json',dataBase)));
  const field = await loadHeightfield(scene.terrain_epoch);
  const dry = (e,n) => field.contains(e,n) && field.sample(e,n) > field.meta.water_surface_m;
  const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e,n) => !dry(e,n) };
  let full;
  for (const detail of ['full','light']) {
    const original = globalThis.fetch;
    let city;
    try {
      globalThis.fetch = async url => {
        assert.equal(url.href, new URL('context/'+sceneId+'.json',dataBase).href);
        return new Response(await readFile(url),{headers:{'content-type':'application/json'}});
      };
      city = await createContext({sceneId, dataBase, terrain, detail});
    } finally { globalThis.fetch = original; }
    assert.equal(city.doc.fair_districts.length,3);
    const sites = city.doc.fair_districts.flatMap(d=>d.buildings);
    const count = sites.length + 1 + (city.doc.neighborhood ? city.doc.neighborhood.rows.length+city.doc.neighborhood.yards.length+6+5+2 : 0) + (city.doc.background_massing?.masses?.length ?? 0);
    // The parking tower and reused city exteriors are separate from the
    // traced district buildings. Count them once, including in Light.
    const earlier = city.doc.reused_structure_ids ?? [];
    const nash = sceneId === '1933' ? 1 : 0;
    assert.equal(city.census.buildings,count+earlier.length+nash);
    assert.ok(sites.length >= (sceneId==='1893'?200:110));
    const custom = sites.filter(b=>b.custom);
    assert.ok(custom.length >= (sceneId==='1893'?2:4));
    const footprints = city.routeFeatures({e0:-1e5,n0:-1e5,e1:1e5,n1:1e5}).footprints;
    assert.deepEqual(city.mapFootprints(),footprints.map(f=>f.pts));
    const ids = new Set(footprints.map(f=>f.id));
    assert.equal(ids.size,footprints.length);
    if (nash) assert.ok(ids.has('whiting_nash_1933'));
    for (const id of earlier) assert.ok(ids.has('prairie_'+id),id);
    for (const b of sites) {
      for (const [i,p] of b.parts.entries()) {
        if (!p.base_m) assert.ok(ids.has(b.id+':'+(i+1)));
      }
    }
    // Moving exhibits (the Buffalo Bill riders, the ships under way) hang in groups of their own
    // now, so everything with a geometry is looked for at any depth.
    const drawn = [];
    city.group.traverse(o => { if (o.geometry) drawn.push(o); });
    for (const mesh of drawn) {
      const positions = mesh.geometry.getAttribute('position');
      assert.ok(positions.array.every(Number.isFinite),mesh.name);
      if (mesh.name.startsWith('context:fair:district:')) {
        assert.equal(positions.count,mesh.geometry.getAttribute('_confidence').count);
        assert.equal(positions.count,mesh.geometry.getAttribute('color').count);
        if (sceneId==='1933') assert.equal(positions.count,mesh.geometry.getAttribute('aFairFinish').count);
        else assert.equal(mesh.geometry.getAttribute('aFairFinish'),undefined);
      }
    }
    // Count all furnishings before any camera move filters their instances.
    // The Lapland seats form a single static court mesh, independent of the
    // instanced rows in fair_furnishings. Neither group should include the other.
    const courts=city.group.children.filter(m=>m.name==='context:fair:lapland-court');
    assert.equal(courts.length,sceneId==='1893'?1:0);
    const details = city.group.children.filter(m=>m.name.startsWith('context:fair:furnishing:'));
    const instances=()=>details.reduce((sum,m)=>sum+m.count,0);
    const all=instances();
    city.group.updateMatrixWorld(true);
    if(sceneId==='1933') for(const mesh of city.group.children){
      if(mesh.name.startsWith('context:fair:district:')){
        assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),mesh.name);
      }
    }
    if (sceneId==='1893') {
      const {checkWheel}=await import('./check_ferris_wheel_1893.mjs');
      checkWheel(city,scene,terrain);
      const prefix='context:fair:basin:grand_basin_';
      const pieces=city.group.children.filter(m=>m.name.startsWith(prefix));
      assert.equal(pieces.length,8);
      assert.equal(footprints.filter(f=>f.id.startsWith('grand_basin_')).length,7);
      const eye=new THREE.PerspectiveCamera(65,1,.1,500);
      // Test the actual 1893 close and distant models as well as the
      // common fair prototypes exercised by the seasonal tests.
      for (const kind of ['urn','palm','flowerbed']) {
        const plants=details.filter(m=>m.name.startsWith('context:fair:furnishing:'+kind));
        assert.ok(plants.some(m=>m.name.endsWith(':near')));
        assert.ok(plants.some(m=>!m.name.endsWith(':near')));
        for (const mesh of plants) {
          const {fairPlant,gardenLeaf,position}=mesh.geometry.attributes;
          assert.equal(fairPlant.count,position.count);
          assert.equal(gardenLeaf.count,position.count);
          const tags=new Set(Array.from({length:position.count},(_,i)=>fairPlant.getX(i)));
          assert.ok(tags.has(0)&&tags.has(1),kind+' fixed support and living shoots');
          const paint={...THREE.ShaderLib.standard,uniforms:{}};
          mesh.material.onBeforeCompile(paint);
          assert.ok(paint.uniforms.fairSnow && paint.uniforms.uTownWind);
          if (mesh.castShadow) {
            assert.ok(mesh.customDepthMaterial && mesh.customDistanceMaterial);
            const depth={...THREE.ShaderLib.depth,uniforms:{}};
            mesh.customDepthMaterial.onBeforeCompile(depth);
            assert.equal(depth.uniforms.fairSnow,paint.uniforms.fairSnow);
            assert.equal(depth.uniforms.uTownWind,paint.uniforms.uTownWind);
          }
        }
      }
      // At the Court the street flags and flags on the buildings must
      // respond to the same gust. Non-cloth vertices have a zero span.
      const cloth=drawn.filter(m=>m.geometry.hasAttribute('aFairCloth'));
      assert.ok(cloth.some(m=>m.name.includes(':district:')));
      assert.ok(cloth.some(m=>m.name.includes(':administration-')));
      assert.equal(cloth.filter(m=>m.isInstancedMesh).reduce((n,m)=>n+m.count,0),95);
      const flag=cloth.find(m=>m.isInstancedMesh);
      const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,
        fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};
      flag.material.onBeforeCompile(shader);
      assert.match(shader.vertexShader,/chiFairFly\(fairFrame/);
      const {uFairBeat,uFairAir}=shader.uniforms;
      const start=uFairBeat.value;
      city.update(.05,eye,0);
      assert.equal(uFairBeat.value,start);
      assert.equal(uFairAir.value,0);
      city.update(.05,eye,6);
      assert.ok(uFairAir.value>0 && uFairBeat.value!==start);
      for(const {geometry} of cloth) {
        const attr=geometry.getAttribute('aFairCloth');
        assert.equal(attr.count,geometry.getAttribute('position').count);
        let pinned=0,free=0;
        for(let i=0;i<attr.count;i++) {
          if (!attr.getW(i)) continue;
          assert.ok(attr.getZ(i)>=0 && attr.getZ(i)<=Math.abs(attr.getW(i))+2);
          if (attr.getZ(i)) free++; else pinned++;
        }
        assert.ok(pinned && free);
      }
      const {sites,water_m}=city.doc.fair_basin;
      assert.equal(sites.length,5);
      for (const site of sites) {
        const body=pieces.find(m=>m.name==='context:fair:basin:'+site.id);
        assert.deepEqual(body.position.toArray(),[site.e,water_m,-site.n]);
        if (site.model==='obelisk') {
          const p=body.geometry.attributes.position;
          assert.ok(Math.abs(body.geometry.boundingBox.max.y-60*.3048)<.001);
          for (let i=0;i<p.count;i++) {
            assert.ok(Math.hypot(p.getX(i),p.getZ(i))<=site.radius_m+.001,'lion fountain footprint');
          }
          for (const [e,n] of footprints.find(f=>f.id===site.id).pts) assert.ok(!dry(e,n));
        }
        assert.ok(ids.has(site.id));
        eye.position.set(site.e,120,-site.n);
        eye.rotation.set(-Math.PI/2,0,0);
        eye.updateMatrixWorld();
        assert.equal(city.pickAt({x:0,y:0},eye)?.id,site.id);
      }
      const {neighborhood, fair_rail:rail}=city.doc;
      assert.ok(neighborhood.rows.length>500);
      assert.ok(neighborhood.trees>100);
      assert.equal(rail.lines.filter(l=>/^terminal_\d+$/.test(l.id)).length,35);
      assert.ok(city.group.children.some(m=>m.name.startsWith('context:fair:rail:')));
      const near = city.group.children.filter(m=>m.name.startsWith('context:fair:neighbors:'));
      const count = tier=>near.filter(m=>m.name.endsWith(tier)).reduce((sum,m)=>sum+m.count,0);
      for (const [e,n] of neighborhood.rows) {
        assert.ok(dry(e,n));
        assert.ok(ids.has('neighbor_1893_'+Math.round(e*100)+'_'+Math.round(-n*100)));
      }
      for (const [e,n,,,,,kind,sheet] of neighborhood.yards) {
        const id='yard_1893_'+Math.round(e*100)+'_'+Math.round(-n*100);
        assert.ok(dry(e,n) && ids.has(id));
        eye.position.set(e,55,-n);
        eye.updateMatrixWorld();
        const hit=city.pickAt({x:0,y:0},eye);
        assert.equal(hit?.id,id);
        const {name,research_note}=hit.record.sidecar;
        assert.ok(name.startsWith(kind==='shed'?'Outbuilding':kind==='brick'?'Brick stable':'Frame stable'));
        assert.ok(research_note.includes('sheet '+sheet+' shows'));
        assert.match(research_note,/July 1893 is uncertain/);
      }
      // The nine wooden shop fronts and four returns keep their own
      // geometry and pick records when neighboring houses change detail.
      const shops=city.doc.background_massing;
      assert.equal(shops.masses.length,13);
      for (const [i,{e,n}] of shops.masses.entries()) {
        const id=shops.id+':'+(i+1);
        assert.ok(ids.has(id) && dry(e,n));
        eye.position.set(e,55,-n);
        eye.updateMatrixWorld();
        const pick=city.pickAt({x:0,y:0},eye);
        assert.equal(pick?.id,id);
        assert.equal(pick.record.sidecar.name,i<9?(218-i*2)+' 57th Street':(5702+(i-9)*2)+' Stony Island Avenue');
      }
      for (const k of [1,2]) assert.ok(ids.has(shops.id+':shed'+k));
      // Two corners, a mid-block house and a documented address. Force
      // swaps between near and far instances, then check each pick again.
      const samples=[0,1,2,60,neighborhood.rows.length-1,0];
      for (const index of samples) {
        const [e,n]=neighborhood.rows[index];
        for (const height of [450,55]) {
          eye.position.set(e,height,-n);
          eye.updateMatrixWorld();
          city.update(.016,eye);
          // T-4620: the houses beyond the terrain box (`outskirts`) are drawn in the same batches.
          // On Light a far house is its walls and roof alone (`:mass`), and none is drawn past
          // MASS_REACH_M: every house well inside the reach is drawn, none wholly past it.
          const houses=[...neighborhood.rows,...(neighborhood.outskirts?.rows ?? [])];
          const shown=count(':front')+count(':far')+count(':mass');
          if (detail==='light') {
            const flat=([he,hn])=>Math.hypot(he-e,hn-n);
            assert.ok(shown>=houses.filter(h=>flat(h)+height+50<MASS_REACH_M).length,'light houses within reach');
            assert.ok(shown<=houses.filter(h=>flat(h)<=MASS_REACH_M).length,'light houses past reach');
          } else assert.equal(shown,houses.length);
          assert.equal(count(':front')>0,height<100);
          const found=city.pickAt({x:0,y:0},eye);
          assert.equal(found?.id,'neighbor_1893_'+Math.round(e*100)+'_'+Math.round(-n*100));
          const {name,research_note,placement:{position_sources}}=found.record.sidecar;
          if (!index) assert.match(name,/6403 Oglesby/);
          const address=neighborhood.rows[index][9];
          if (address) {
            assert.ok(name.includes(address));
            assert.ok(position_sources.includes('chicago_blue_book_1893'));
          } else if (index===2) {
            assert.match(name,/6407 Oglesby/);
            assert.match(research_note,/1892 Lakeside directory, PDF leaf/);
            assert.ok(position_sources.includes('lakeside_1892_woodlawn'));
          } else if (index===1) {
            assert.ok(!name.includes('6405'));
            assert.match(research_note,/1895 map gives 6405 Oglesby.*July 1893 is uncertain/);
            assert.ok(!position_sources.includes('chicago_blue_book_1893'));
          }
        }
      }
      const {checkWestGrounds}=await import('./check_west_grounds_1893.mjs');
      checkWestGrounds(city,footprints,eye,dry);
      const {epworth}=neighborhood;
      assert.ok(ids.has(epworth.id) && dry(epworth.e,epworth.n));
      eye.position.set(epworth.e,90,-epworth.n);
      eye.updateMatrixWorld();
      assert.equal(city.pickAt({x:0,y:0},eye)?.id,epworth.id);
      for (const h of [neighborhood.thomas,neighborhood.ingram,neighborhood.worlds_inn]) {
        assert.ok(ids.has(h.id) && dry(h.e,h.n));
        eye.position.set(h.e,90,-(h.n+h.d*.41));
        eye.updateMatrixWorld();
        assert.equal(city.pickAt({x:0,y:0},eye)?.id,h.id);
      }
      const facade=neighborhood.hotel.parts[0];
      eye.position.set(facade.e,90,-facade.n);
      eye.updateMatrixWorld();
      assert.equal(city.pickAt({x:0,y:0},eye)?.id,neighborhood.hotel.id);
      const {checkHotels}=await import('./check_hotels_1893.mjs');
      checkHotels(city,footprints,terrain);
      const spray=key=>pieces.find(m=>m.name===prefix+key+':spray');
      assert.equal(spray('north').geometry,spray('south').geometry);
      for (const [sun,time,on] of [[35,'10:30',false],[9,'18:00',false],[-17,'22:00',true],[-20,'04:00',false]]) {
        const offset=spray('columbia').material.map.offset;
        const before=offset.y;
        city.updateBasin(.016,sun,time);
        assert.notEqual(offset.y,before);
        assert.ok(spray('columbia').visible);
        for (const key of ['north','south']) assert.equal(spray(key).visible,on);
      }
    }
    const paving = city.group.children.filter(m=>m.name.startsWith('context:fair:walk:'));
    // T-4417 gave 1893 its plank sidewalks (laid two ways) and trodden earth beside the first four.
    assert.deepEqual(paving.map(m=>m.name.split(':').at(-1)).sort(),(sceneId==='1893'
      ? ['asphalt','edging','gravel','macadam','plank_ew','plank_ns','worn']
      : ['court','edging','path','promenade','terrace']));
    for (const {geometry,material} of paving) {
      const pos=geometry.getAttribute('position');
      assert.equal(pos.count,geometry.getAttribute('uv').count);
      assert.equal(pos.count,geometry.getAttribute('_confidence').count);
      assert.ok(geometry.index.array.every(i=>i<pos.count));
      assert.ok(material.map?.isDataTexture);
      assert.equal(material.map.image.width,detail==='light'?128:sceneId==='1933'?512:256);
      if (sceneId==='1893') {
        assert.equal(material.normalMap.image.width,material.map.image.width);
        assert.ok(material.normalMap.image.data.some((v,i)=>i%4===0 && v<120));
        assert.ok(material.map.image.data.some((v,i)=>i%4===0 && v!==material.map.image.data[i+2]));
      }
      for (let v=0;v<pos.count;v++) {
        const x=pos.getX(v), n=-pos.getZ(v);
        assert.ok(dry(x,n),'walk on dry ground');
      }
    }
    const surfaces=[...paving,...city.group.children.filter(m=>city.doc.batches.some(
      b=>b.map_street && m.name==='context:fair:'+b.id))];
    const camera = new THREE.PerspectiveCamera(65,1,.1,5000);
    const walker = createWalker({camera,terrain,spawn:scene.spawn,decks:city.decks ?? []});
    walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
    if (sceneId === "1893") {
      // T-4812. Follow the north aisle past the hall and the Persian
      // concession, stop in the street and turn toward Cairo.
      const { goalMet } = await import('../renderers/web/js/trek.js');
      const treks = JSON.parse(await readFile(new URL('treks/1893.json',dataBase)));
      const cairo = treks.treks.find(t => t.id === 'up-the-ferris-wheel').goals[2];
      const move = { forward:1, strafe:0, flying:false, yawDelta:0, pitchDelta:0, clearLook(){} };
      const walk = (e,n,yaw,steps) => {
        walker.teleport({local_e:e,local_n:n,yaw_deg:yaw,pitch_deg:0});
        for(let j=0;j<steps;j++) walker.update(.05,move);
        return walker.state;
      };
      const ramp = walk(3384,-11088,270,160);
      assert.ok(ramp.e > 3376.4 && ramp.e < 3378, 'view beside the viaduct: '+ramp.e);
      const back = ramp.e;
      for(let j=0;j<40;j++) walker.update(.05,{...move,forward:-1});
      assert.ok(ramp.e > back+1, 'can back away');
      const tower = walk(3261,-11102,0,130);
      assert.ok(tower.n < -11097 && tower.n > -11098, 'clear of the model tower: '+tower.n);
      const [e,n] = cairo.at;
      const at = walk(3302,n,270,0);
      for(let j=0;j<2000 && at.e > e+.1;j++) walker.update(.05,move);
      assert.ok(Math.hypot(at.e-e,at.n-n) < .2, 'open route to Cairo: '+[at.e,at.n]);
      assert.ok(!goalMet(cairo,{...at,bearingDeg:270}) && goalMet(cairo,{...at,bearingDeg:0}),
        'Goal 3 needs the turn north toward Cairo');
      const { checkFairPeople } = await import("./test_fair_people_1893.mjs");
      await checkFairPeople({walker,terrain,dry,detail,city});
    }
    if (sceneId==='1933') {
      for (const site of [city.doc.fair_landmark, city.doc.north_bridge, ...city.doc.lagoon_bridges, ...sites]) {
        const record=city.fairRecord(site.id);
        assert.ok(record.fairSite && record.sidecar.research_note===site.note,site.label);
        assert.deepEqual(record.sidecar.attributes.appearance.sources,site.source_ids);
      }
      assert.equal(city.fairRecord('missing'),null);
      // T-4673. Two accounts of emergency care, only one documented dispatch location.
      const {fairDoors1933}=await import('../renderers/web/js/fair-doors-1933.js');
      const {things}=fairDoors1933(city.doc,()=>walker.state);
      const look=id=>things.find(t=>t.structureId===id).actions.outside.find(a=>a.id==='look_in').said;
      assert.match(look('administration_1933'),/special permission.*main bank.*estimates/);
      assert.match(look('enchanted_island'),/LIBRARY.*location is an estimate/);
      assert.match(look('infant_incubators_1933'),/viewing rail.*care rooms stay closed/);
      assert.match(look('sears_roebuck'),/parcel checks/);
      assert.match(look('hall_of_science_1933'),/emergency hospital/);
      const science=city.fairRecord('hall_of_science_1933').sidecar;
      const sears=city.fairRecord('sears_roebuck').sidecar;
      assert.match(science.research_note,/emergency hospital.*three ambulances.*Midway.*Northerly Island/);
      assert.match(sears.research_note,/Official Guide.*emergency hospital.*Hall of Science/);
      const {places}=JSON.parse(await readFile(new URL('goto/1933.json',dataBase)));
      const care=places.filter(p=>p.keywords?.includes('emergency hospital'));
      assert.deepEqual(care.map(p=>p.id).sort(),['hall_of_science_1933','sears_roebuck']);
      for(const place of care){
        assert.equal(place.keywords.includes('ambulance'),place.id==='hall_of_science_1933');
        assert.ok(dry(place.e,place.n),place.id);
        walker.teleport({local_e:place.e,local_n:place.n,yaw_deg:place.yaw_deg,pitch_deg:place.pitch_deg});
        assert.ok(Math.hypot(walker.state.e-place.e,walker.state.n-place.n)<.1,place.id+' blocked');
      }
      const office=city.fairRecord('general_exhibits').sidecar;
      assert.match(office.research_note,/Lost and Found.*any information booth.*one copy.*two copies/);
      assert.doesNotMatch(city.fairRecord('general_exhibits_link').sidecar.research_note,/Lost and Found/);
      // Photos in a shared view open on both cards but yield one destination.
      const {createDestinations}=await import('../renderers/web/js/destinations.js');
      const menu=createDestinations({terrain,scene,registry:new Map(),router:null,people:null,index:{intersections:[]}});
      const pictures=JSON.parse(await readFile(new URL('pictures/1933.json',dataBase)));
      const plates=JSON.parse(await readFile(new URL('traces/fairgrounds/1933/photos.json',dataBase)));
      assert.equal(menu.addPhotos(pictures),plates.filter(p=>p.spot).length);
      for(const plate of plates) {
        for (const site of plate.sites) {
          assert.equal(pictures.names[site],city.fairRecord(site).sidecar.name);
          const row=pictures.by_structure[site].find(p=>p.id===plate.id);
          if (row.walk_view) {
            const {e,n,yaw,pitch}=row.walk_view;
            assert.ok(!row.spot && dry(e,n),site);
            walker.teleport({local_e:e,local_n:n,yaw_deg:yaw,pitch_deg:pitch});
            assert.ok(Math.hypot(walker.state.e-e,walker.state.n-n)<.1,site+' comparison blocked');
          }
          assert.ok(row.holder && row.url && row.held.f.endsWith('/'+plate.id+'.jpg'),plate.id);
        }
        const target=menu.byId('photo',plate.id);
        if (!plate.spot) { assert.equal(target,null); continue; }
        const {u,v,bearing,pitch}=plate.spot;
        assert.ok(dry(u,v),plate.id);
        assert.ok(Math.hypot(target.e-u,target.n-v,target.yaw_deg-bearing,target.pitch_deg-pitch)<1e-8,plate.id);
        walker.teleport(target);
        assert.ok(Math.hypot(walker.state.e-u,walker.state.n-v)<.1,plate.id+' blocked');
      }
    }
    if (sceneId==='1893') {
      // T-4641. Check the rendered surface, including the turf beside the
      // wheel and the planted island inside the German Village court.
      const worn = paving.find(m => m.name.endsWith(':worn'));
      const onEarth = (east,north) => new THREE.Raycaster(
        new THREE.Vector3(east,10,-north), new THREE.Vector3(0,-1,0)
      ).intersectObject(worn,false).length > 0;
      for (const point of [[2680,-11053],[2680,-11146],[2793,-11090],[2923,-11057],[3940,-11134]]) {
        assert.ok(onEarth(...point), 'lost Midway yard at '+point);
      }
      for (const point of [[3255,-11087],[3502,-11068]]) {
        assert.ok(!onEarth(...point), 'lost Midway grass at '+point);
      }
      // Walk under both grades on the mapped 63rd Street centreline.
      const [e,n,x,y]=city.doc.batches.find(b=>b.id==='streets').rows.find(
        r=>r[4]==='63rd_st' && r[0]<3853 && r[2]>3853);
      const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
      // Follow both sides of the Landing Pier from dry land to the lake end.
      // Pier-local z points toward the South Inlet. The journey stays on
      // the planks even where the underlying heightfield is deep water.
      {
        const angle=Math.atan2(.397,.9178),u=Math.cos(angle),v=Math.sin(angle);
        const at=(x,z)=>[5378.69+x*u+z*v,-11874.615+x*v-z*u];
        const lake=drawn.filter(m=>m.name.startsWith('context:fair:lake:'));
        for(const id of ['great_landing_pier','moving_sidewalk','christopher_columbus']) {
          assert.ok(lake.some(m=>m.name.endsWith(':'+id)));
          assert.ok(city.fairRecord(id)?.sidecar.research_note,id);
        }
        const deck=lake.find(m=>m.material.map);
        const down=new THREE.Vector3(0,-1,0);
        for(const z of [-30,30]) {
          const start=z<0?-99:-193.4;
          const [e,n]=at(start,z),[end]=at(592,z);
          assert.ok(dry(e,n),'pier does not start on land');
          walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(u,v)*180/Math.PI});
          const s=walker.state;
          let samples=0;
          for(let k=0;k<6000 && s.e<end;k++) {
            const prev=s.e;
            walker.update(.05,move);
            assert.ok(s.e>prev+.01,'pier blocked at '+s.e+','+s.n);
            assert.ok(Math.abs(s.n-n-(s.e-e)*v/u)<.15,'pier lateral drift');
            if(!dry(s.e,s.n) && k%120===0) {
              const ray=new THREE.Raycaster(new THREE.Vector3(s.e,4,-s.n),down);
              const [hit]=ray.intersectObject(deck,false);
              assert.ok(hit && Math.abs(hit.point.y-s.groundY)<.001,'pier height');
              samples++;
            }
          }
          assert.ok(s.e>=end && samples>15,'incomplete crossing');
        }
        // T-4407 put ten launches and gondolas on their own rounds (context:fair:boat:), four boats
        // stayed at their moorings, and the Viking joined the Columbus. All sixteen must float. (The Columbus's
        // wheel and gangways are drawn apart from her hull, `userData.part`, and are not craft.)
        const craft=drawn.filter(m=>!m.userData.part && /:(lagoon_|christopher_columbus$|viking_ship$)|^context:fair:boat:[^:]+$/.test(m.name));
        assert.equal(craft.length,16);
        for(const m of craft) {
          const p=m.geometry.getAttribute('position');
          const v=new THREE.Vector3();
          for(let k=0;k<p.count;k++) {
            v.fromBufferAttribute(p,k).applyMatrix4(m.matrixWorld);
            if(v.y<field.meta.water_surface_m+.17) {
              assert.ok(field.contains(v.x,-v.z) && !dry(v.x,-v.z),m.name+' aground');
            }
          }
        }
      }
      // From over the 62nd Street frontage both detail ranges pick the same hotel.
      {
        const vendome='vendome_club_hotel_1893';
        const hotel=footprints.find(f=>f.id===vendome);
        assert.equal(hotel.passages[0].kind,'stairs');
        assert.equal(city.decks.filter(d=>d.id.startsWith(vendome+':stairs:')).length,4);
        const model=city.group.children.find(m=>m.name==='context:fair:vendome_1893');
        assert.ok(model.material.map.isDataTexture);
        assert.equal(model.geometry.attributes.uv.count,model.geometry.attributes.position.count);
        assert.ok(model.geometry.attributes.uv.array.every(Number.isFinite));
        const lens=new THREE.PerspectiveCamera(65,1,.1,5000);
        lens.rotation.set(-Math.PI/2,0,0);
        for(const y of [470,65]) {
          lens.position.set(3618,y,11636);
          lens.updateMatrixWorld();
          city.update(.016,lens);
          assert.equal(city.pickAt({x:0,y:0},lens)?.id,vendome);
        }
      }
      // East 57th and the Stony Island return share a draw, but have 13
      // distinct plans, addresses and walkable recessed entrances.
      {
        const shops=city.doc.background_massing;
        const row=city.group.children.find(m=>m.name==='context:fair:shops_57th_1893');
        assert.equal(shops.masses.length,13);
        assert.equal(row.geometry.attributes.aFairObject.count,row.geometry.attributes.position.count);
        const shader={...THREE.ShaderLib.standard,uniforms:{}};
        row.material.onBeforeCompile(shader);
        assert.ok(shader.uniforms.uFairFinish);
        assert.match(shader.vertexShader,/#define FAIR_SHOPS/);
        const eye=new THREE.PerspectiveCamera(65,1,.1,5000);
        eye.rotation.set(-Math.PI/2,0,0);
        for(const [i,bay] of shops.masses.entries()) {
          const id=shops.id+':'+(i+1), number=i<9?218-i*2:5702+(i-9)*2;
          for(const height of [460,49]) {
            eye.position.set(bay.e,height,-bay.n);
            eye.updateMatrixWorld();
            city.update(.016,eye);
            assert.equal(row.geometry.drawRange.start===0,height<100);
            const found=city.pickAt({x:0,y:0},eye);
            assert.equal(found?.id,id);
            assert.ok(found.record.sidecar.name.startsWith(number+' '));
          }
          const [a,b,c,d]=footprints.find(f=>f.id===id).pts;
          const x=(c[0]+d[0])/2, z=(c[1]+d[1])/2;
          const angle=Math.atan2(b[0]-a[0],b[1]-a[1])-Math.PI/2;
          const u=Math.sin(angle),v=Math.cos(angle);
          walker.teleport({local_e:x-4*u,local_n:z-4*v,yaw_deg:angle*180/Math.PI});
          const s=walker.state;
          for(let j=0;j<49;j++) walker.update(.05,move);
          const gap=(x-s.e)*u+(z-s.n)*v;
          assert.ok(gap>=0 && gap<.61,id+' threshold '+gap);
          assert.ok(Math.abs(s.groundY-field.sample(x,z)-.14)<.01);
          for(let j=0;j<39;j++) walker.update(.05,{...move,forward:-1});
          assert.ok((x-s.e)*u+(z-s.n)*v>3.2,id+' return');
        }
      }
      walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(x-e,y-n)*180/Math.PI});
      while (walker.state.e<3925) {
        const before=walker.state.e;
        walker.update(.05,move);
        assert.ok(walker.state.e>before+.01 && dry(walker.state.e,walker.state.n),'63rd at '+before);
        assert.ok(Math.abs(walker.state.n-n-(walker.state.e-e)*(y-n)/(x-e))<.4);
      }
      const overhead=new THREE.Raycaster(new THREE.Vector3(3854,4,11810),new THREE.Vector3(0,1,0));
      const spans=overhead.intersectObjects(city.group.children.filter(
        m=>m.name.startsWith('context:fair:rail:')),false);
      assert.ok(spans.some(h=>h.point.y>5 && h.point.y<9),'Illinois Central deck');
      assert.ok(spans.some(h=>h.point.y>10),'Elevated deck');
      // Check the concession approaches in local metres. Collision alone
      // misses a closed facade drawn across a gap in the map polygons.
      const passage = [
        ['midway_8', 2979.55,-11104, 2979.49,-11082],
        ['midway_7', 3023.55,-11116, 3023.64,-11151],
        ['midway_21',3455.36,-11100, 3455.17,-11052],
        ['midway_24',3690.53,-11096, 3690.47,-11071],
        ['midway_24',3696.00,-11096, 3695.94,-11071],
        // These courts carry their own paving inside the registered lots.
        ['midway_30',4107.96,-11078,4107.93,-11052,true],
        ['midway_16',3142.22,-11084,3142.18,-11052.7,true],
        ['midway_37',3825.87,-11101,3825.74,-11061,true],
        ['midway_34',4141.08,-11117,4141.2,-11153.79,true],
        ['midway_26',3814.37,-11113,3814.39,-11128,true],
        ['midway_5',2900.17,-11116,2900.24,-11145,true],
        ['midway_11',2862.64,-11116,2862.74,-11147,true],
        ['midway_20',3420,-11113,3420.17,-11154,true],
      ];
      const tiles=city.group.children.filter(m=>m.name.startsWith('context:fair:district:'));
      for (const [id,e0,n0,e1,n1,insideLot] of passage) {
        const at=(e,n)=>new THREE.Vector3(e,field.sample(e,n)+1.65,-n);
        const from=at(e0,n0), to=at(e1,n1), span=from.distanceTo(to);
        const sight=new THREE.Raycaster(from,to.sub(from).normalize(),0,span);
        assert.equal(sight.intersectObjects(tiles,false).length,0,id+' clear at eye level');
        const ground=new THREE.Raycaster(at(e1,n1),new THREE.Vector3(0,-1,0),0,2.5);
        assert.ok(ground.intersectObjects(insideLot?tiles:paving,false).length,id+' paved court');
      }
      const walk = (path,label) => {
        walker.teleport({local_e:path[0][0],local_n:path[0][1]});
        const s=walker.state;
        let metres=0;
        for(const [east,north] of path.slice(1)) {
          walker.teleport({yaw_deg:Math.atan2(east-s.e,north-s.n)*180/Math.PI});
          const distance=()=>Math.hypot(east-s.e,north-s.n);
          while (distance()>.2) {
            const before=distance();
            walker.update(.05,move);
            const step=before-distance();
            assert.ok(step>.01 && !s.flying && dry(s.e,s.n),label+' blocked at '+s.e+', '+s.n);
            metres+=step;
          }
        }
        return metres;
      };
      // New courts have their own floor finishes inside the building tile.
      // Start on the public walk. The Irish gates lead to paths with turns.
      const courts = [
        ['Donegal', [[3824,-11100],[3824,-11086],[3825.8,-11082],[3825.81,-11068.92],[3831.51,-11068.88],[3825.81,-11068.92],[3825.74,-11053.02],[3837.36,-11052.94],[3837.4,-11063.24]]],
        ['Blarney', [[4141.1,-11103],[4141.23,-11159.79],[4141.27,-11168.79],[4118,-11168.95],[4117.94,-11154.95]]],
        ['Japanese Bazaar', [[3799.92,-11103.19],[3799.82,-11054]]],
        ['Turkish street', [[3484.72,-11116],[3484.72,-11151.42]]],
        ['Mosque approach', [[3453.75,-11121.55],[3453.75,-11144.47]]],
        ['Striped gateway', [[3498.72,-11121.55],[3498.72,-11154.72]]],
        ['Persian entrance', [[3281.91,-11103],[3281.91,-11096.26]]],
      ];
      for (const [label,line] of courts) {
        for (let i=1;i<line.length;i++) {
          const at=([e,n])=>new THREE.Vector3(e,field.sample(e,n)+1.65,-n);
          const from=at(line[i-1]), to=at(line[i]), span=from.distanceTo(to);
          const sight=new THREE.Raycaster(from,to.sub(from).normalize(),0,span);
          assert.equal(sight.intersectObjects(tiles,false).length,0,label+' clear at eye level, leg '+i);
        }
        walk([...line,...line.slice(0,-1).reverse()],label);
      }
      // Both bandstands have the same 17 treads. No jumping through
      // the lower window or over the fretwork on the other seven faces.
      for (const [,e,n,h,yaw] of city.doc.fair_furnishings.filter(r=>r[0]==='bandstand')) {
        const a=yaw*Math.PI/180;
        const start=[e+h*Math.sin(a),n+h*Math.cos(a)];
        walk([start,[e,n]],'bandstand up');
        assert.ok(Math.abs(walker.state.groundY-field.sample(e,n)-h*.278+.012)<.02);
        walker.teleport({yaw_deg:yaw+180});
        for(let j=0;j<60;j++)walker.update(.05,move);
        assert.ok(Math.hypot(walker.state.e-e,walker.state.n-n)<h*.46);
        walk([[e,n],start],'bandstand down');
        assert.ok(Math.abs(walker.state.groundY-field.sample(...start))<.02);
      }

      {
        // Three stairways share the elevated concourse above the Annex. Use
        // the surveyed final tangent, independently of the collision polygons.
        const [e0,n0,tipE,tipN]=city.doc.batches.find(b=>b.id==='south_side_elevated').rows.at(-1);
        const len=Math.hypot(tipE-e0,tipN-n0),de=(tipE-e0)/len,dn=(tipN-n0)/len;
        const station=(x,s)=>[tipE+dn*x+de*s,tipN-de*x+dn*s];
        const start=(x,s)=>{
          const [local_e,local_n]=station(x,s);
          walker.teleport({local_e,local_n,yaw_deg:Math.atan2(-de,-dn)*180/Math.PI});
        };
        const {state}=walker;
        const along=()=>de*(state.e-tipE)+dn*(state.n-tipN);
        const across=()=>dn*(state.e-tipE)-de*(state.n-tipN);
        const walk=(forward,strafe,until)=>{
          const intent={...move,forward,strafe};
          for(let i=0;i<300&&!until();i++) {
            const y=state.groundY;
            walker.update(.05,intent);
            assert.ok(Math.abs(state.groundY-y)<=.35,'station step');
          }
          assert.ok(until(),'blocked at '+[across(),along()]);
        };
        for(const [a,b] of [[-9,0],[0,9],[9,-9]]) {
          start(a,51);
          const grade=state.groundY;
          for(const [s,rise] of [[40.22,14.53/3],[30.485,29.06/3],[18,14.54]]) {
            walk(1,0,()=>along()<=s);
            assert.ok(Math.abs(state.groundY-grade-rise)<.02,'station landing at '+s);
            assert.ok(Math.abs(across()-a)<.1);
          }
          walk(0,Math.sign(a-b),()=>Math.abs(across()-b)<.15);
          walk(-1,0,()=>along()>=51);
          assert.ok(Math.abs(state.groundY-grade)<.02,'return to grade');
        }
        // Closed platform edge, stair rail, and ground next to the stair.
        for(const [x,s,forward,strafe] of [[0,2,1,0],[0,30.485,0,1],[3.5,30.485,0,1]]) {
          start(x,s);
          const y=state.groundY;
          for(let i=0;i<16;i++) walker.update(.05,{...move,forward,strafe});
          assert.ok(along()>.35 && Math.abs(across()-x)<2.1);
          assert.ok(Math.abs(state.groundY-y)<.02 && (x!==3.5||y<2));
        }
      }

      // Oglesby frame porch and two flats with opposite stair handedness,
      // plus a low cottage and a lodging house. Stop outside the closed door.
      {
        const visitor=createWalker({camera,terrain,decks:city.decks});
        visitor.setContextFootprints((e,n)=>city.footprintsNear(e,n));
        const walk={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
        for(const [east,north,bearing,doorE,doorN,rise,count] of [
          [3671.18921,-12036.88344,89.0936,3674.89529,-12036.82481,.47357,3],
          [3671.28927,-12043.24639,89.0936,3675.36236,-12043.18194,1.02,6],
          [3671.41674,-12051.28727,89.0936,3675.48983,-12051.22283,1.02,6],
          // T-4620 re-laid the cottage and the lodging house these two once named.
          [3636.17322,-12200.55737,269.0936,3629.46906,-12200.66344,.34,2],
          [4009.60775,-12012.03249,179.0236,4009.70606,-12017.80066,.51,3],
        ]) {
          visitor.teleport({local_e:east,local_n:north,yaw_deg:bearing});
          const state=visitor.state, base=state.groundY;
          const levels=new Set();
          walk.forward=1;
          for(let i=0;i<30;i++) {
            visitor.update(.05,walk);
            if(state.groundY>base+.1) levels.add(state.groundY);
          }
          assert.equal(levels.size,count,'treads at '+east);
          assert.ok(Math.abs(state.groundY-base-rise)<.01,'landing at '+east);
          assert.ok(Math.hypot(state.e-doorE,state.n-doorN)<.04,'door stop at '+east);
          walk.forward=-1;
          for(let i=0;i<20;i++)visitor.update(.05,walk);
          assert.ok(Math.abs(state.groundY-base)<.01,'back on the walk at '+east);
        }
      }

      // Walk all entrance bays in the full context, including adjacent solids.
      {
        // The first test point is 72 cm in front of a bay. Walk straight
        // into the doorway, then back out along the same line.
        let visits=0;
        const fps=20, decks=city.decks;
        const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2);
        for (const fp of footprints) for (const [index,lane] of (fp.passages??[]).entries()) {
          if (lane.kind!=='stairs') continue;
          const [a,b,c,d]=lane.pts, [x,y]=mid(a,b), [u,v]=mid(c,d);
          const length=Math.hypot(u-x,v-y), de=(u-x)/length, dn=(v-y)/length;
          const prefix=fp.id+':stairs:'+index+':';
          const treads=decks.filter(d=>d.id.startsWith(prefix));
          walker.teleport({local_e:x-.72*de,local_n:y-.72*dn,yaw_deg:Math.atan2(de,dn)*180/Math.PI});
          const s=walker.state;
          const progress=()=>(s.e-x)*de+(s.n-y)*dn;
          function walk(forward) {
            const intent={forward,strafe:0,pitchDelta:0,yawDelta:0,flying:false,sprint:false,clearLook(){}};
            for (let i=0;i<Math.ceil((length+1.72)*fps/4.47);i++) walker.update(1/fps,intent);
          }
          walk(1);
          assert.ok(Math.abs(s.groundY-treads.at(-1).y)<.002,prefix+' reach landing');
          assert.ok(Math.abs(progress()-length+.34)<.05,prefix+' stop before door');
          walk(-1);
          assert.ok(progress()<-.57 && Math.abs(s.groundY-terrain.walkHeight(s.e,s.n))<.002,prefix+' back at grade');
          visits++;
        }
        assert.equal(visits,142,'140 existing approaches and the two Merchant Tailors stairs');
        assert.equal(decks.filter(d=>d.id.startsWith('midway_18:2:stairs:')).length,4,
          'the temple apron and all three steps at the ticket office');
      }

      for (const [id,e0,n0,e1,n1] of passage) {
        const length=walk([[e0,n0],[e1,n1],[e0,n0]],id);
        assert.ok(length>2*Math.abs(n1-n0)-1,id+' through and back');
      }
      // Follow the measured south walk. A section of the oval is enough to
      // catch the stand growing over the path. Keep the arena off the route.
      const {features}=JSON.parse(await readFile(new URL('traces/fairgrounds/1893/midway-walks.json',dataBase)));
      const route=name=>features.find(f=>f.name===name);
      // Seven survey lines run to or just into a closed facade. Keep every
      // intermediate bend, stopping the walker about 0.8 m from the wall.
      const park=JSON.parse(await readFile(new URL('traces/fairgrounds/1893/north-walks.json',dataBase)));
      const inset=([e,n],[x,y],m)=>{
        const t=m/Math.hypot(x-e,y-n);
        return [e+(x-e)*t,n+(y-n)*t];
      };
      const bothWays=(path,label)=>{
        walk(path,label);
        walk([...path].reverse(),label+' return');
      };
      for(const [name,first,last] of [
        ['Gallery garden terrace',1.4,1.4], ['Colorado and Michigan',1.4,.8],
        ['New South Wales',0,2], ['Illinois east walk',2.05,0],
        ['Horticulture north court',.8,.8], ['Horticulture south court',.8,.8],
        ['Polish Café approach',0,1.63],
      ]) {
        const p=park.features.find(f=>f.name===name).line;
        bothWays([inset(p[0],p[1],first),...p.slice(1,-1),inset(p.at(-1),p.at(-2),last)],name);
      }
      // The original Elevated trace ends at a ticket booth and crosses
      // the station rail. Use the open west and south sides of the Annex.
      bothWays([[4215.803,-11808.142],[4216,-11994],[4370,-11976],[4389,-11970]],'Annex bypass');
      const subway=route('West subway entrance approach from 60th Street').line;
      bothWays(subway,'east of the 60th Street kiosks');
      bothWays(route('South entrance passage at Irish Industries').line,'west of Irish Industries booths');
      bothWays([[4086.5,-11005],[4086.5,-11064]],'north passage between Midway plots');
      bothWays(route('East entrance to Stony Island Avenue').line,'east gate');
      bothWays(route('Cottage Grove entrance to the Midway').line.slice(0,3),'west tents');
      for (const name of ['Java Village east entrance','Java Village twin entrances']) {
        bothWays(route(name).line,name);
      }
      const ring=route('Stock Pavilion oval').polygon;
      const stock=walk([...ring,ring[0]],'Stock Pavilion oval');
      const southWalk=walk([...route('Outdoor exhibits to Anthropology').line,
                            ...route('Dairy and ethnographic exhibits').line.slice(1)],'southern exhibits');
      assert.ok(stock>300 && southWalk>630);
      console.log('1893',detail,'Stock Pavilion',stock.toFixed(1),'m and south exhibits',southWalk.toFixed(1),'m');
      const fork=JSON.parse(await readFile(new URL('traces/fairgrounds/1893/midway-fork.json',dataBase)));
      const [north,south]=fork.map(f=>f.geometry.coordinates);
      // The fair's fence crosses the avenue's surveyed end between the Cottage Grove gate's booths,
      // so the walk starts a step inside it (the way in through the gate is walked above).
      const first=north.findIndex(([e])=>e>2573.5), [a,b]=[north[first-1],north[first]];
      const inside=[2573.5,a[1]+(b[1]-a[1])*(2573.5-a[0])/(b[0]-a[0])];
      const avenue=walk([inside,...north.slice(first)],'Midway promenade');
      const branch=walk(south,'south of the wheel');
      assert.ok(avenue>1600 && branch>125);
      console.log('1893',detail,'Midway',avenue.toFixed(1),'m and south fork',branch.toFixed(1),'m');
    }
    assert.equal(tour.stops.length,10);
    for (const stop of [scene.spawn,...tour.stops.map(s=>scene.anchors.find(a=>a.id===s.destination.id))]) {
      assert.ok(dry(stop.local_e,stop.local_n),stop.id);
      const down = new THREE.Raycaster(new THREE.Vector3(stop.local_e,100,-stop.local_n),
        new THREE.Vector3(0,-1,0));
      assert.ok(down.intersectObjects(stop===scene.spawn ? paving : surfaces,false).length,
        'visible walk or street at '+(stop.id??'arrival'));
      walker.teleport(stop);
      assert.ok(Math.hypot(walker.state.e-stop.local_e,walker.state.n-stop.local_n)<.1);
    }
    // These are reproducible viewpoints for comparing the exterior with a plate.
    const surveys = sceneId==='1893' ? ['honor','midway','north'] : ['burnham','lagoon','south'];
    for (const district of surveys) {
      const url = new URL('traces/fairgrounds/'+sceneId+'/'+district+'-details.json',dataBase);
      const {views, references} = JSON.parse(await readFile(url));
      assert.ok(views.length>=3);
      for (const {e,n,yaw,pitch,label,ref} of views) {
        assert.ok(references[ref]?.url && [e,n,yaw,pitch].every(Number.isFinite),label);
        assert.ok(dry(e,n),label);
        if (label === 'Chrysler Motors from the south approach') {
          // Guide p. 52. The path ahead of the camera reaches the showroom circuit.
          const heading = yaw * Math.PI / 180;
          for (let m=0; m<=26; m++) {
            const origin = new THREE.Vector3(e+m*Math.sin(heading),100,-n-m*Math.cos(heading));
            const ray = new THREE.Raycaster(origin, new THREE.Vector3(0,-1,0));
            assert.ok(ray.intersectObjects(paving,false).length, 'gap in Chrysler walk at '+m+' m');
          }
        }
        walker.teleport({local_e:e, local_n:n, yaw_deg:yaw, pitch_deg:pitch});
        assert.ok(Math.hypot(walker.state.e-e,walker.state.n-n)<.1,label);
      }
    }
    walker.teleport(scene.spawn);
    camera.updateMatrixWorld();
    // T-4405 moved 1933's arrival from the Hall of Science out to the North Entrance, where its booths
    // stand ahead (T-4442). A tap names those; the Hall is asked for from its own court.
    if (sceneId==='1933') {
      assert.equal(city.pickAt({x:0,y:.1},camera)?.id,'north_entrance_booths');
      walker.teleport(scene.anchors.find(a=>a.id==='jaunt_hall_of_science_court'));
      camera.updateMatrixWorld();
    }
    assert.equal(city.pickAt({x:0,y:.1},camera)?.id,city.doc.fair_landmark.id);
    assert.ok(details.length>5);
    assert.ok(city.treeStems().length>0);
    // Beds and climbers that come from a building's plan, not the records: 22 until T-4601 gave
    // Horticulture's terrace rail twenty more boxes. Halls gain some every round, so what is held
    // is that every one counted is drawn.
    const raised = city.census.raisedPlantings ?? 0;
    assert.ok(sceneId==='1933' ? raised>=42 : raised===0);
    // Two kinds are drawn as more than one instance a record: a border along a hall is one mass to
    // each 2.4 m of it (T-4608), and a Lido table has a tray to each guest (T-4506). Both are
    // counted from the records, so nothing else can be lost or doubled among them.
    const drawnAs = kind => details.filter(m=>m.name.split(':')[3]===kind).reduce((n,m)=>n+m.count,0);
    const borders = city.doc.fair_furnishings.filter(f=>f[0]==='border');
    const lengths = borders.reduce((n,f)=>n+Math.max(1,Math.round(f[6]/2.4)),0);
    const trays = drawnAs('lido_refreshment');
    assert.equal(drawnAs('border'),lengths);
    if (sceneId==='1933') assert.equal(raised,drawnAs('vine')+drawnAs('flowerbed')
      -city.doc.fair_furnishings.filter(f=>f[0]==='flowerbed').length);
    assert.ok(sceneId==='1933' ? borders.length>600 && trays>0 : !borders.length && !trays);
    // T-4576: on Full an 1893 balustrade up close is its rails and fifteen turned balusters.
    const turned = sceneId==='1893' && detail==='full'
      ? 15*city.doc.fair_furnishings.filter(f=>f[0]==='balustrade').length : 0;
    assert.equal(city.treeStems().length+all-lengths-trays-turned,city.doc.fair_furnishings.length-borders.length+raised);
    city.update(.016,camera);
    assert.ok(instances()>0 && instances()<all);
    for (const mesh of details) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    camera.position.set(1e6,10,1e6);
    city.update(.016,camera);
    assert.equal(instances(),0);
    // All 1933 shoots share one masked material. Moving from Horticulture
    // to the north beds must trade the architectural screens for low sprays.
    const shoots=details.filter(m=>m.name.endsWith(':shoots'));
    assert.equal(shoots.length,sceneId==='1933'?4:0); // (the fourth: T-4608's hall borders)
    if (sceneId==='1933') {
      for (const mesh of shoots) {
        assert.ok(mesh.isInstancedMesh && mesh.material.alphaTest>0);
        assert.equal(mesh.material,shoots[0].material);
      }
      const near=(e,n)=>{
        camera.position.set(e,field.sample(e,n)+1.65,-n);
        city.update(.016,camera);
        return shoots.filter(m=>m.count>0).map(m=>m.name.split(':').at(-2)).sort();
      };
      // T-4608's borders stand near the halls on Full's longer reach.
      assert.deepEqual(near(2340,-3438),detail==='full'?['border','topiary']:['topiary']);
      // The planted border and roof tubs at Sears share the topiary draw.
      assert.deepEqual(near(1938,-2523),['border','hedge','shrub','topiary']);
    }
    walker.teleport(scene.spawn);
    city.update(.016,camera);
    assert.ok(instances()>0);
    // A downward ray through one exposed roof per district must identify that building,
    // even when many other structures are carried in the same mesh.
    for (const district of city.doc.fair_districts) {
      const example = district.buildings.find(b=>!b.custom && b.parts[0].pts.length===4);
      const p=example.parts[0].pts;
      camera.position.set(p.reduce((s,q)=>s+q[0]/4,0),500,-p.reduce((s,q)=>s+q[1]/4,0));
      camera.rotation.set(-Math.PI/2,0,0);
      camera.updateMatrixWorld();
      assert.equal(city.pickAt({x:0,y:0},camera)?.id,example.id);
    }
    if (sceneId==='1893') {
      // Check the exhibition elevations without a neighbouring roof
      // catching the ray. Keep each mapped building in one pickable tile.
      const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
      const { halls } = await import('../renderers/web/js/exhibition-halls-1893.js');
      // Sight both halves of the short ends of a rectangular gable
      // and a hip. These simple roofs must remain visible from outside
      // even as the individual pavilions get their own elevations.
      for (const [style,run] of [['gable',0],['pavilion',.42*20]]) {
        const pts=[[40,20],[0,20],[0,0],[40,0]];
        const building={id:style,parts:[{style,pts,height_m:8}]};
        const ends=await createFairDistricts([{year:sceneId,buildings:[building]}],()=>0,null,detail);
        const [{pts:[a,b,c,d],top}]=ends.footprints;
        const rise=2.16, id=style;
        for (const [p,q,r] of [[a,d,b],[b,c,a]]) {
          const at=([e,n])=>new THREE.Vector3(e,top-rise*2/3,-n);
          const inward=at(r).sub(at(p)).normalize();
          for (const t of [1/3,2/3]) {
            const from=at(p).lerp(at(q),t).addScaledVector(inward,run/3-1);
            const [hit]=new THREE.Raycaster(from,inward,0,1.05).intersectObjects(ends.pieces.map(p=>p.piece),false);
            assert.ok(hit && hit.distance>.95 && hit.face.normal.dot(inward)<0,id+' roof end at '+p+' / '+t);
          }
        }
        for (const {piece} of ends.pieces) {
          piece.geometry.dispose();
          piece.material.dispose();
        }
      }
      const landmarks = [
        'manufactures_liberal_arts', 'electricity_building', 'agriculture_hall',
        'machinery_hall', 'mines_mining', 'transportation_building',
        'horticulture', 'palace_fine_arts', 'womans_building',
        'illinois_building', 'us_government', 'marine_cafe',
        ...sites.filter(s=>s.id.startsWith('foreign_')).map(s=>s.id),
      ];
      const down = new THREE.Vector3(0,-1,0);
      for (const id of landmarks) {
        assert.ok(halls.has(id),id);
        const b=sites.find(s=>s.id===id);
        const layer=await createFairDistricts([{year:sceneId,buildings:[b]}],()=>0,null,detail);
        assert.equal(layer.pieces.length,1,id);
        assert.deepEqual(layer.footprints.map(x=>x.pts),
          b.parts.filter(p=>!p.base_m && !p.walkable).map(p=>p.pts),id);
        const [{ piece, pick }]=layer.pieces;
        const g=piece.geometry;
        g.computeBoundingBox();
        const height=g.boundingBox.max.y;
        assert.ok(height >= .8*Math.max(...b.parts.map(p=>p.height_m)),id+' skyline '+height);
        const pts=b.parts[0].pts;
        const origin=new THREE.Vector3(
          pts.reduce((s,p)=>s+p[0],0)/pts.length,200,
          -pts.reduce((s,p)=>s+p[1],0)/pts.length);
        const [hit]=new THREE.Raycaster(origin,down).intersectObject(piece);
        assert.ok(hit && hit.point.y>1,id+' roof');
        assert.equal(pick(hit.faceIndex).id,id);
        if (id.startsWith('foreign_') || id==='marine_cafe') {
          // Check actual tread surfaces in both detail levels.
          if (id==='foreign_germany') assert.equal(layer.decks.length,21);
          if (!['foreign_nicaragua','foreign_japan'].includes(id)) assert.ok(layer.decks.length,id);
          for (const deck of layer.decks) {
            const e=deck.pts.reduce((s,p)=>s+p[0]/4,0);
            const n=deck.pts.reduce((s,p)=>s+p[1]/4,0);
            const [surface]=new THREE.Raycaster(new THREE.Vector3(e,deck.y+.5,-n),down).intersectObject(piece);
            assert.ok(surface && Math.abs(surface.point.y-deck.y)<.001,deck.id);
          }
        }
        g.dispose();
        piece.material.dispose();
      }
    }
    if (sceneId==='1933') {
      // T-4206. Raised canopies and scenic fronts share the exhibit pick.
      // The rock garden is solid, but the passages between booths stay open.
      const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
      const groups = {
        north_entrance_rest: 1,
        north_entrance_comfort_rooms: 2,
        north_entrance_booths: 6,
        sinclair_exhibit: 2,
        gate_23rd_1933: 5,
        time_fortune_1933: 4,
        oriental_village_1933: 26,
        midway_sheds_1933: 8,
        midway_drive_stands_1933: 8,
        pantheon_guerre_1933: 4,
        battle_gettysburg_1933: 3,
        midway_miniature_village: 7,
        dance_ship_1933: 1,
        midway_games: 3,
        ride_booths: 3,
        midway_washrooms: 1,
        lincoln_drive_booths: 5,
        midway_funhouse: 1,
        flying_turns_entrance: 2,
        lindy_loop_1933: 8,
        bozo_1933: 2,
        lincoln_group_cabins: 3,
        midway_show_fronts: 3,
        carters_mystery_show: 1,
        rutledge_tavern_1933: 1,
        national_poultry_council_1933: 2,
        wigwam_1933: 1,
        entrance_31st_north: 1,
        entrance_31st_south: 1,
        south_gate_services: 1,
        south_guard_room: 1,
        south_gate_stand: 1,
        south_entrance: 2,
      };
      for (const [id,count] of Object.entries(groups)) {
        const building=sites.find(b=>b.id===id);
        assert.equal(building.parts.length,count,id);
        const layer=await createFairDistricts([{year:sceneId,buildings:[building]}],()=>0,null,detail);
        assert.equal(layer.pieces.length,1,id);
        // The two cover boards are overhead. Only the clubhouse and its
        // spine have a footprint at grade, as the Panthéon's drum and hall do
        // under its marquee and pylon (T-4658).
        const solids=['time_fortune_1933','pantheon_guerre_1933'].includes(id) ? building.parts.slice(0,2)
          // T-4661: the village's gate heads and the stands' sign boards are overhead, and the ground under them stays open.
          : ['oriental_village_1933','midway_drive_stands_1933'].includes(id) ? building.parts.filter(p=>!p.base_m) : building.parts;
        assert.deepEqual(layer.footprints.map(f=>f.pts),solids.map(p=>p.pts),id);
        const [{piece,pick}]=layer.pieces;
        const geometry=piece.geometry;
        const position=geometry.getAttribute('position');
        assert.equal(position.count,geometry.getAttribute('_confidence').count,id);
        const faces=(geometry.index ?? position).count/3;
        assert.ok(faces>24*count,id+' missing facade');
        const normal=geometry.getAttribute('normal');
        for(let j=0;j<normal.count;j++) {
          assert.ok(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))>.99,id+' degenerate face '+Math.floor(j/3));
        }
        for (const index of [0,Math.floor(faces/2),faces-1]) assert.equal(pick(index).id,id);
        geometry.computeBoundingBox();
        const height=geometry.boundingBox.max.y;
        if(id==='national_poultry_council_1933') {
          assert.ok(height>=3.69&&height<3.82);
          assert.ok(building.source_ids.includes('newberry_rail_display_2791'));
          // Cast across each opening and its adjoining pier, in both sheds.
          piece.updateMatrixWorld();
          for(const {pts:[a,b]} of building.parts) {
            const dx=b[0]-a[0], dn=b[1]-a[1], w=Math.hypot(dx,dn);
            assert.ok(w>24 && w<25);
            const out=new THREE.Vector3(dn/w,0,dx/w);
            const depth=(t)=>{
              const origin=new THREE.Vector3(a[0]+dx*t,1.15,-a[1]-dn*t).add(out);
              const ray=new THREE.Raycaster(origin,out.clone().negate(),0,1.1);
              const hit=ray.intersectObject(piece,false)[0];
              assert.ok(hit,id+' open wall');
              return 1-hit.distance;
            };
            for(let bay=0;bay<10;bay++) {
              assert.ok(depth((bay+.5)/10)>.014,id+' missing opening '+bay);
              assert.ok(Math.abs(depth((bay+.09)/10))<.003,id+' missing pier '+bay);
            }
          }
        }
        if (id==='midway_show_fronts') {
          // Only the applied letters stand this far out from Wilson's
          // pole screen above the awning. Check each run in both tiers.
          const [a,,,b]=building.parts[1].pts;
          const along=new THREE.Vector2(b[0]-a[0],b[1]-a[1]).normalize();
          const runs=[[1.7,4.13,4.9],[4.2,6.2,4.9],[6.3,10.65,4.9],[1.9,4.2,3.92],[7.8,10.1,3.92]];
          const hits=runs.map(()=>0);
          for (let j=0;j<position.count;j++) {
            const x=position.getX(j)-a[0], n=-position.getZ(j)-a[1], y=position.getY(j);
            const offset=x*along.y-n*along.x;
            if (offset<.29 || offset>.33) continue;
            const u=x*along.x+n*along.y;
            runs.forEach(([lo,hi,base],k)=>{
              if (u>=lo && u<=hi && y>base && y<base+.82) hits[k]++;
            });
          }
          assert.ok(hits.every(n=>n>30),'missing Snake Show lettering '+hits);
        }
        if (id==='carters_mystery_show') assert.ok(Math.abs(height-9.77)<.01);
        if (id==='time_fortune_1933') {
          // Each of the four painted panels has two triangles, with its own
          // patch of the texture clear of the windows and Carter posters.
          const finish=geometry.getAttribute('aFairFinish'), uv=geometry.getAttribute('uv');
          const {image,repeat}=piece.material.map;
          const boxes=[];
          let vertices=0;
          for (let j=0;j<position.count;j++) {
            if ((finish.getX(j)&15)!==9) continue;
            assert.equal(finish.getX(j)>>4,4,'separate cover light');
            if (vertices++%6===0) boxes.push(new THREE.Box2());
            const u=uv.getX(j)*repeat.x, v=uv.getY(j)*repeat.y;
            assert.ok(u*image.width>397 && u<1 && v>0 && v<1);
            boxes.at(-1).expandByPoint(new THREE.Vector2(u,v));
            assert.equal(pick(Math.floor(j/3)).id,id);
          }
          assert.equal(vertices,24);
          for (const [i,box] of boxes.entries()) {
            const size=box.getSize(new THREE.Vector2());
            assert.ok(size.x>.25 && size.y>.45);
            assert.ok(boxes.slice(0,i).every(other=>!box.intersectsBox(other)));
          }
        }
        if (id==='flying_turns_entrance') {
          // Down through the trough at the three middle crossings of
          // Sanborn image 3. Both levels should still select the same ride.
          const [,,c,corner]=building.parts[0].pts;
          const dx=c[0]-corner[0], dn=c[1]-corner[1], w=Math.hypot(dx,dn);
          const finish=geometry.getAttribute('aFairFinish');
          const track=building.parts[1];
          assert.equal(track.height_m,12.192);
          for (const [x,z,upper] of [[12.4,18.55,7],[12.4,29.6,6.62],[12.2,42.45,6.18]]) {
            const from=new THREE.Vector3(corner[0]+(dx*x-dn*z)/w,15,-corner[1]-(dn*x+dx*z)/w);
            const ray=new THREE.Raycaster(from,new THREE.Vector3(0,-1,0));
            const hits=ray.intersectObject(piece);
            for (const [lo,hi] of [[upper-.15,upper+.15],[3.05,3.55]]) {
              const hit=hits.find(h=>h.point.y>lo && h.point.y<hi);
              assert.ok(hit,'missing Flying Turns trough at '+z);
              assert.equal(pick(hit.faceIndex).id,id);
              assert.equal(finish.getX(hit.face.a)&15,3,'wood trough');
            }
          }
        }
        if (id==='gate_23rd_1933') assert.ok(height>30);
        if (id==='sinclair_exhibit') {
          assert.ok(building.parts[1].pts.every(([e,n])=>dry(e,n)));
          assert.ok(building.source_ids.includes('kf_sinclair_1933'));
        }
        geometry.dispose();
        piece.material.dispose();
      }
      // Project the 934 x 557 Midway photograph back at the two neighboring
      // structures. Test the signs against the sky at the same pixel columns.
      const shows='midway_show_fronts', carter='carters_mystery_show';
      const buildings=sites.filter(b=>b.id===shows || b.id===carter);
      const street=await createFairDistricts([{year:sceneId,buildings}],()=>0,null,detail);
      const shot=new THREE.PerspectiveCamera(25.26,934/557,.1,150);
      shot.position.set(2243.23,2.026,4465.64);
      shot.rotation.set(THREE.MathUtils.degToRad(1.06),THREE.MathUtils.degToRad(-205.85),0,'YXZ');
      shot.updateMatrixWorld();
      const ray=new THREE.Raycaster();
      function hitAt(x,y) {
        ray.setFromCamera({x:2*x/934-1,y:1-2*y/557},shot);
        const [hit]=ray.intersectObjects(street.pieces.map(p=>p.piece));
        return hit && street.pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id;
      }
      // Ripley’s crest, rounded billboard, Carter’s head and outer figure.
      for (const [x,sky,sign,id] of [[121,30,94,shows],[436,93,146,shows],
                                    [696,20,60,carter],[875,22,149,carter]]) {
        assert.equal(hitAt(x,sky),undefined,id+' skyline');
        assert.equal(hitAt(x,sign),id,id+' sign');
      }
      for (const {piece} of street.pieces) {
        piece.geometry.dispose();
        piece.material.dispose();
      }
    }
    if (sceneId==='1893') {
      // The tower spans above the footpath. The original lot rectangle must
      // no longer stop the walker or fill the gap on the map.
      for (const id of ['midway_8:2','midway_21:3']) assert.ok(!ids.has(id),id);
      for (const id of ['midway_7:5','midway_7:6','midway_24:6','midway_24:7',
                        'midway_24:8','midway_8:3','midway_8:4','midway_21:5','midway_21:6']) {
        assert.ok(ids.has(id),id+' missing gate boundary');
      }
      // Pick the towers and roofs on the actual shared district tiles.
      for (const [id,e,n] of [
        ['midway_8',2973,-11093], ['midway_7',3023.6,-11139],
        ['midway_18',3206,-11057], ['midway_21',3455.31,-11084],
        ['midway_24',3693.2,-11078.2], ['midway_29',3873,-11060],
        ['stock_pavilion',5051,-12279], ['dairy_1893',5469,-12313],
        ['anthropology',5521,-12411],
      ]) {
        camera.position.set(e,80,-n);
        camera.lookAt(e,0,-n);
        camera.updateMatrixWorld();
        assert.equal(city.pickAt({x:0,y:0},camera)?.id,id);
      }
    }

    if (sceneId==='1893') {
      // After publish.sh, verify the actual Inspect document and every
      // camera position at walking height in both district detail levels.
      const { spotTarget } = await import('../renderers/web/js/photos-tab.js');
      const doc = JSON.parse(await readFile(new URL('pictures/1893.json', dataBase)));
      const all = [...sites, city.doc.fair_landmark, ...city.doc.fair_basin.sites];
      assert.equal(Object.keys(doc.exhibits).length, all.length);
      for (const site of all) {
        assert.equal(city.exhibitRecord(site.id)?.sidecar.name, site.label);
        const note = doc.exhibits[site.id];
        assert.ok(note.text && note.page && doc.exhibitSources[note.source].url, site.id);
      }
      const {createDestinations}=await import('../renderers/web/js/destinations.js');
      const menu=createDestinations({terrain,scene,registry:new Map(),router:null,people:null,
        index:{intersections:[]},exhibitRecord:id=>city.exhibitRecord(id)});
      assert.equal(menu.addPhotos(doc),23);
      assert.equal(menu.byId("photo","official-views-1893-72").of,"foreign_germany");
      const dome = menu.byId("photo","official-views-1893-23");
      assert.equal(dome.of,city.doc.fair_landmark.id);
      assert.ok(Math.hypot(dome.e-4922.06,dome.n+11872.99)<.01, 'Administration north bank view');
      // A centre-based record should take the visitor to the registered bank,
      // including after a model change. Check against the absolute survey points.
      const survey = JSON.parse(await readFile(new URL('traces/fairgrounds/1893/photos.json', dataBase)));
      const basinViews = survey.filter(row => row.sites[0].startsWith('grand_basin_'));
      assert.equal(basinViews.length,5);
      for (const row of basinViews) {
        const stop = menu.byId('photo',row.id);
        if (!row.spot) {
          assert.ok(!stop, row.id+' is above the public walk');
          continue;
        }
        assert.equal(stop.of,row.sites[0]);
        assert.ok(Math.hypot(stop.e-row.spot.u,stop.n-row.spot.v)<.01,row.id+' bank position');
      }
      const uniquePlates=new Set(),uniqueStands=new Set();
      const comparisons=[];
      const idle={forward:0,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
      let count = 0, stands = 0;
      for (const [id, pictures] of Object.entries(doc.by_structure)) {
        const record = city.exhibitRecord(id);
        for (const picture of pictures) {
          count++;
          uniquePlates.add(picture.id);
          assert.ok(picture.held.t && picture.held.f && picture.holder && picture.url);
          const pose = spotTarget(picture, record.sidecar.placement);
          if (!pose) { assert.ok(picture.view_note); continue; }
          stands++;
          assert.ok(!uniqueStands.has(picture.id),'duplicate destination '+picture.id);
          uniqueStands.add(picture.id);
          assert.equal(picture.kind, 'PHOTO');
          const {e,n,yaw,pitch} = pose;
          assert.ok(dry(e,n), picture.id);
          walker.teleport({local_e:e,local_n:n,yaw_deg:yaw,pitch_deg:pitch});
          // Teleport alone never resolves a collision. Let the walker
          // push out before measuring displacement or checking visibility.
          walker.update(.025,idle);
          assert.ok(Math.hypot(walker.state.e-e,walker.state.n-n)<.1, picture.id);
          camera.updateMatrixWorld();
          assert.ok([-.25,0,.1,.2,.3,.4,.5,.6,.7].some(y =>
            city.pickAt({x:0, y},camera)?.id === id), picture.id+' misses its exhibit');
          if (picture.spot.closer_m) {
            comparisons.push(picture.spot.closer_m);
            assert.ok(menu.byId('photo',picture.id).sub.includes(picture.spot.closer_m+' m closer'));
            for(const forward of [1,-1]) {
              for(let tick=0;tick<18;tick++) {
                walker.update(.025,{...idle,forward});
                assert.ok(!walker.state.flying && dry(walker.state.e,walker.state.n),picture.id);
              }
              const distance=Math.hypot(walker.state.e-e,walker.state.n-n);
              assert.ok(forward===1 ? distance>1.95 : distance<.1,picture.id+' approach');
            }
          }
        }
      }
      assert.deepEqual(comparisons.sort((a,b)=>a-b),[6,10,22,29]);
      assert.deepEqual([count,uniquePlates.size,stands],[42,39,23]);
      console.log('1893', detail, all.length, 'exhibit notes,', uniquePlates.size, 'pictures,', stands, 'standing views');
    }
    if (detail==='full') full=city.census.triangles;
    else assert.ok(city.census.triangles<full);
    console.log(sceneId,detail,sites.length,'district entries,',footprints.length,'map pieces,',city.census.meshes,'meshes,',city.census.triangles,'triangles');
    city.dispose();
  }
}
