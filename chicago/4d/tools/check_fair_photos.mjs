#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { fairSites, register as reviewRows, planParts, keyFor } from './fair_review_register.mjs';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
// T-4228. Run after compile_pictures.py. --json writes the complete site and camera inventory.
const { photosTab, spotTarget } = await import('../renderers/web/js/photos-tab.js');
const { createDestinations } = await import('../renderers/web/js/destinations.js');
const { huntRounds, huntLink, parseHuntLink, createHuntSession } = await import('../renderers/web/js/photo-hunt.js');
const { inside } = await import('../renderers/web/js/show-me.js');
const dataBase = new URL('../data/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name + '.json', dataBase)));
const report = {};
const issues = [];

// The 1893 survey records an off-axis crop, three ENU basis vectors, and
// control errors rounded to hundredths of an original scan pixel.
function residuals(view) {
  const {origin_en:[e0,n0], principal_px:[cx,cy]} = view;
  return view.measured.map(([e,n,z,x,y],i) => {
    const ray = [(e-e0)*view.scale,(n-n0)*view.scale,z*view.scale].map((v,j)=>v-view.eye[j]);
    const [u,v,d] = view.basis_right_up_forward.map(([a,b,c])=>a*ray[0]+b*ray[1]+c*ray[2]);
    assert(d>0,view.structure_id);
    const error = Math.hypot(cx+u*view.focal_px/d-x,cy-v*view.focal_px/d-y);
    assert(Math.abs(error-view.residual_px[i])<=.00501,view.structure_id+' control '+i);
    return error;
  });
}

for (const sceneId of ['1893','1933']) {
  const scene = await read('scenes/' + sceneId);
  const field = await loadHeightfield(scene.terrain_epoch);
  const dry = (e,n) => field.contains(e,n) && field.sample(e,n) > field.meta.water_surface_m;
  const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e,n) => !dry(e,n) };
  const original = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/'+sceneId+'.json',dataBase).href);
      return new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    };
    city = await createContext({sceneId, dataBase, terrain, detail:'full'});
  } finally { globalThis.fetch = original; }
  city.group.updateMatrixWorld(true);
  const pictures = await read('pictures/'+sceneId);
  const sites = fairSites(city.doc);
  const records = new Map(sites.map(s => [s.id, {label:s.label, views:[], references:[]}]));
  // Every site must remain accessible, including point landmarks, the
  // three bridge axes and sites still lacking a comparable picture.
  const rows=reviewRows(city.doc,pictures);
  assert.equal(new Set(rows.map(keyFor)).size,rows.length);
  assert.equal(new Set(rows.map(r=>r.site.id)).size,sites.length);
  for (const site of sites) {
    const pts=planParts(site).flatMap(p=>p.pts);
    assert.ok(pts.length>=2 && pts.every(p=>p.length===2 && p.every(Number.isFinite)),site.id);
  }
  for(const [sid,refs] of Object.entries(pictures.fairReferences)) {
    const tab=photosTab(pictures,sid,sceneId);
    assert.ok(records.has(sid) && refs.length,sid);
    for(const ref of refs) {
      assert.ok(tab.links.includes(ref) && !ref.spot && !ref.held,ref.id);
      const link=new URL(ref.url);
      assert.equal(link.protocol,'https:');
      assert.ok(['www.loc.gov','www.gutenberg.org','archive.org','collections.carli.illinois.edu',
        'upload.wikimedia.org','chicagology.com','calisphere.org','neonatology.net','www.nps.gov'].includes(link.hostname));
      if (link.hostname==='collections.carli.illinois.edu') {
        const year = /\/(416852|417065|417028|417071|415152)$/.test(link.pathname) ? [1933,1933] :
          /\/(1131|1133)$/.test(link.pathname) ? [1932,1932] : [1933,1934];
        assert.deepEqual(ref.years,year,ref.id);
      }
      records.get(sid).references.push({id:ref.id,source:ref.url,title:ref.title,compare:ref.caption});
    }
  }
  if (sceneId==='1893') {
    // Each state and territorial pavilion has its own exterior in Shepp.
    const pages=new Set();
    for(const [id,site] of records) {
      if (!id.startsWith('state_') && id!=='illinois_building') continue;
      const page=site.references.find(ref=>ref.id.startsWith('source-1893-shepp-'));
      assert.ok(page,id+' missing Shepp exterior');
      assert.ok(!pages.has(page.source),id+' duplicates a state exterior');
      pages.add(page.source);
    }
    assert.equal(pages.size,37);
    assert.deepEqual(pictures.fairReferences.forestry_building.find(x=>x.id.endsWith('forestry-roof')).years,[1894,1894]);
  } else {
    for(const id of ['north_bridge_1933','science_bridge_1933','venetian_bridge_1933'])
      assert.ok(records.get(id).references.length,id+' has no linked view');
    assert.deepEqual(pictures.fairReferences.pageant_grandstand.find(x=>x.id.endsWith('keystone-pageant')).years,[1930,1940]);
    assert.deepEqual(pictures.fairReferences.soldier_field.find(x=>x.id.endsWith('nps-soldier')).years,[1932,1932]);
  }
  const gapCount=rows.filter(r=>r.kind==='gap').length;
  const linkCount=rows.filter(r=>r.kind==='external').length;
  const minima=sceneId==='1893' ? [185,108] : [95,79];
  assert.ok(linkCount>=minima[0] && sites.length-gapCount>=minima[1],sceneId+' lost reference coverage');
  console.error(sceneId,linkCount,'external references,',gapCount,'sites without gallery plates or external references');
  const cameras = new Map();
  const controls = sceneId === '1893' ? await read('traces/fairgrounds/1893/sightlines') : {};
  const links = [
    ...Object.entries(controls).map(([key,c]) => ({id:'fair-1893-'+key.replaceAll('_','-'),sites:[c.structure_id],control:c})),
    ...await read('traces/fairgrounds/'+sceneId+'/photos')
  ];
  const ground = (e,n) => ({
    e,n, dry:dry(e,n), grade_m:field.sample(e,n),
    occupied:city.footprintsNear(e,n).filter(f=>!f.ground && !f.walls && inside([e,n],f.pts)).map(f=>f.id)
  });
  // Exercise the same photo ownership and coordinates the game uses, in each built fair.
  const directory = createDestinations({scene, registry:new Map(), exhibitRecord: city.exhibitRecord});
  directory.addPhotos(pictures);
  const day = '2026-11-18';
  const rounds = huntRounds(pictures, directory, day, sceneId);
  assert.equal(rounds.length, 3, sceneId+' fair hunt requires three eligible photographs');
  assert.equal(new Set(rounds.map(r=>r.structure)).size, 3);
  const link = new URL(huntLink(day, 'https://example.test/walk/', sceneId));
  assert.deepEqual(parseHuntLink(link.search), {year:sceneId, version:1, day});
  const session = createHuntSession({day, rounds, year:sceneId, storage:null});
  for (const round of rounds) {
    const {dry,occupied} = ground(round.target.e, round.target.n);
    assert.ok(dry && !occupied.length && !round.afloat, round.id+' needs open, dry ground');
    assert.ok(session.guess(round.target) && session.next(), round.id);
  }
  assert.ok(session.state.complete && session.state.score === 3000);
  let destinations = 0;
  for (const {id,sites:subjects,control,spot,walk_views} of links) {
    const info = {subjects};
    assert(!cameras.has(id),id);
    cameras.set(id,info);
    if (control) {
      const [x,y,h] = control.eye.map(v=>v/control.scale);
      const rms = Math.hypot(...residuals(control))/Math.sqrt(control.measured.length);
      assert.equal(control.measured.length,control.residual_px.length);
      assert(Number.isFinite(rms),id);
      info.fit = {...ground(control.origin_en[0]+x,control.origin_en[1]+y),
        h, control_count:control.measured.length, rms_px:rms};
    }
    for (const sid of subjects) {
      const record = city.fairRecord(sid);
      assert(record && records.has(sid),sid);
      const picture = pictures.by_structure[sid]?.find(p=>p.id===id);
      assert(picture?.held?.f && picture.held.t && picture.url && picture.holder,id);
      records.get(sid).views.push(id);
      info.source = picture.url;
      info.kind = picture.kind;
      const historical = spotTarget(picture, record.sidecar.placement);
      assert.deepEqual(picture.walk_view,walk_views?.[sid],id+' / '+sid);
      if (picture.walk_view) {
        assert(!historical && !picture.spot && picture.view_note,id);
        const {e,n} = picture.walk_view;
        const stand = {...picture.walk_view,...ground(e,n)};
        (info.comparisons ??= {})[sid] = stand;
        if (!stand.dry || stand.occupied.length) issues.push([id,sid,stand]);
      }
      const pose = historical ?? picture.walk_view;
      if (!picture.spot && !picture.walk_view) {
        assert(!spot || sid !== subjects[0],id);
        continue;
      }
      // Some cards link a neighbouring subject's photograph. E.g. the
      // Travel and Transport card includes the view of the two trains.
      // Check the named primary subject once per unique camera.
      if (sid !== subjects[0] && !picture.walk_view) continue;
      assert(pose,id);
      if (historical) {
        destinations++;
        info.stand = {...pose,...ground(pose.e,pose.n)};
        if (spot) {
          assert.equal(picture.spot.fov,spot.fov,id+' estimated vertical field of view');
          assert(Math.hypot(pose.e-spot.u,pose.n-spot.v)<.001,id+' estimate moved');
        }
        if (info.fit) {
          const advance=picture.spot.closer_m ?? 0;
          const yaw=pose.yaw*Math.PI/180;
          assert(Math.hypot(pose.e-info.fit.e-advance*Math.sin(yaw),
            pose.n-info.fit.n-advance*Math.cos(yaw))<.001,id+' comparison offset');
          if (advance) info.stand.closer_m=advance;
        }
        if (!info.stand.dry || info.stand.occupied.length) issues.push([id,info.stand]);
      }
      const camera = new THREE.PerspectiveCamera(65,1,.1,5000);
      camera.position.set(pose.e,field.sample(pose.e,pose.n)+1.65,-pose.n);
      camera.rotation.set(pose.pitch*Math.PI/180,-pose.yaw*Math.PI/180,0,'YXZ');
      camera.updateMatrixWorld();
      const hits = new Set();
      const seen = [0,.25,-.25,.6,-.6,.9,-.9].some(x =>
        [0,.1,.25,-.25,.55,-.55,.85].some(y => {
          const hit = city.pickAt({x,y},camera)?.id;
          if (hit) hits.add(hit);
          return hit===sid;
        }));
      if (!seen) issues.push([id,sid,[...hits]]);
    }
  }
  const additional = {};
  for (const [id,pics] of Object.entries(pictures.by_structure)) {
    const row = records.get(id);
    if (!row) additional[id] = pics.map(p=>p.id);
    else assert.deepEqual([...row.views].sort(),pics.map(p=>p.id).sort(),id);
  }
  const covered = [...records.values()].filter(r=>r.views.length);
  const baseline = sceneId==='1893' ? [38,39,23] : [44,53,36];
  [covered.length,cameras.size,destinations].forEach((n,i)=>assert(n>=baseline[i],sceneId+' lost photo coverage'));
  report[sceneId] = {sites:Object.fromEntries(records),cameras:Object.fromEntries(cameras),additional};
  console.error(sceneId,covered.length+'/'+records.size,'fair sites with pictures,',
    covered.filter(r=>r.views.length>1).length,'with multiple views,', cameras.size,'originals,',destinations,'standing views');
}
if (process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
assert.deepEqual(issues,[]);
