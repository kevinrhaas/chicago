#!/usr/bin/env node
// T-4481. Match the two Lake Street faces east of Clark and the corrected block west of LaSalle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const F = await import('../renderers/web/js/city-fronts.js');
const S = await import('../renderers/web/js/city-signs-1871.js');
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const {formOf} = await import('../interiors/lib/exterior.mjs');
const get = name => read('data/context/1871/' + name + '.json');
const city = read('data/context/1871.json');
const kit = get('kit');
const templates = new Map(kit.templates.map(t=>[t.id,t]));
const rings=get('detail-rings'), walls=get('street_walls'), blocks=get('block_names');
rings.radius_m.light=Math.min(rings.radius_m.light,60);
const value=(r,k,f)=>r[k]??f;
const directory=get('directory_fronts'), names=get('storefront_names'), catalog=get('business_catalog');
S.joinStorefrontNames(directory, names);
for (const f of directory.firms) {
  const fix=catalog.firms.find(c=>c.id===f.id && c.name_note);
  if(fix)f.name=fix.name;
}
const wall = (style,owner) => ({...style,building:walls.buildings.find(b=>b.id===owner)});
const local = r=>r.e>305&&r.e<740&&r.n>-190&&r.n< -35;
const street=city.buildings.filter(local).map(r=>{
  if(!walls.rows[r.id])return r;
  const [kit,eave_m,facade,tone,style,owner]=walls.rows[r.id];
  return {...r,kit,eave_m,facade,tone,row:'attached',wall:wall(style,owner)};
});
for(const [id,e,n,width_m,depth_m,eave_m,bearing_deg,kit,tone,facade,style,owner,base_m] of walls.fill){
  if(local({e,n}))street.push({id,e,n,width_m,depth_m,eave_m,bearing_deg,kit,tone,facade,base_m,row:'attached',wall:wall(style,owner),district:'central_business'});
}
const rows=street.map(row=>{
  const { id,e,n,bearing_deg:bearing,width_m:w,depth_m:d,eave_m:h } = row;
  const a=-bearing*Math.PI/180;
  return {row,id,e,n,w,d,h,bearing,district:row.district,wall:row.wall,base:row.base_m??3.2,t:formOf(templates.get(row.kit),row),cos:Math.cos(a),sin:Math.sin(a)};
});
for (const detail of ['full','balanced','light']) {
  const options={rows,rings,detail,value,blockers:[]};
  const near=F.shopFrames(options);
  const far=F.farShopFrames({...options,cellM:S.FAR_CELL_M,districts:S.FAR_DISTRICTS[detail]});
  const frames=[...near,...far];
  S.matchFronts(directory,frames);
  S.matchBlocks(blocks.blocks,near,blocks.faces??[]);
  const {plans}=S.planSigns(directory,near,detail,{matched:true});
  const shops=frames.filter(f=>/^lake_(?:[ns]_dearborn_clark|s_lasalle_fifth)$/.test(f.face?.id)).sort((a,b)=>a.centre[0]-b.centre[0]);
  test(detail + ' compares both Lake faces and keeps the 124 door unresolved',()=>{
    const block = shops.filter(f => f.face.id.endsWith('dearborn_clark'));
    const side = s => block.filter(f=>f.face.side===s);
    assert.deepEqual(side('n').map(f=>f.firm.numbers[0]),[118,100,90]);
    assert.deepEqual(side('s').map(f=>f.firm.numbers[0]),[123,117,115,109,107,103]);
    assert.equal(side('s')[0].upper.numbers[0],123);
    assert.equal(side('s')[4].firm.name,'A. B. Van Cott & Co.');
    assert.equal(shops.filter(f=>f.firm?.name==='H. M. Wilmarth & Bro.').length,1);
    assert.ok(!shops.some(f=>/B[r]?onzes & Clocks/.test(f.firm?.name)));
    const farPlans = S.planFasciae(far).plans;
    let covered = 0;
    for (const f of block) {
      const {signs} = (f.far ? farPlans : plans).get(f.r.id);
      const fascia = signs.find(s=>s.kind==='fascia');
      if (f === side('s')[4]) {
        assert.ok(signs.some(s=>s.lines.some(l=>l.text.includes('VAN COTT'))));
      }
      if (!fascia || !f.awning || f.far) continue;
      covered++;
      const shade = F.awningForm(f.gf,0,null,fascia.hM);
      const gap = Math.min(f.gf-.05,f.h-.14) - fascia.hM - shade.top;
      assert.ok(gap >= .03 - 1e-6, f.r.id);
    }
    assert.ok(covered>0);
    console.log(detail, 'signs over near awnings', covered);
  });
}
test('the period directory and numbered blocks agree with the scan readings',()=>{
  assert.equal(city.target_date,'1871-10-08');
  const places=get('business_placements').placements;
  const {listings}=get('occupancy_listings');
  for (const line of [280615,285394]) {
    const i=listings.line.indexOf(line);
    assert.equal(listings.name[i],'Pierce F. A. & Co');
    assert.equal(listings.st[i],'|lake|');
    assert.equal(listings.n1[i],124);
    assert.equal(listings.n2[i],124);
  }
  const w=listings.line.indexOf(269453);
  assert.equal(listings.name[w],'Wilmarth H. M. & Bro');
  assert.deepEqual([listings.st[w],listings.n1[w],listings.n2[w]],['|lake|',167,169]);
  const firm=id=>directory.firms.find(f=>f.id===id);
  const number=directory.numbering.streets.Lake;
  assert.equal(number.at['Clark Street'],125);
  assert.equal(number.odd,'s');
  assert.match(number.evidence[0], /124.+118/);
  assert.equal(places.bassett_hammond_124_lake.grade,'corroborated_block');
  assert.equal(places.cogswell_co_120_lake.grade,'corroborated_block');
  assert.equal(firm('bassett_hammond_124_lake').name,'Bassett & Hammond');
  assert.equal(firm('bassett_hammond_124_lake').address,'124 Lake');
  for (const [id,address,scan] of [
    ['alonzo_burgess_101_lake','101 Lake',155],
    ['a_b_van_cott_co_107_lake','107 Lake',1110],
    ['h_m_wilmarth_bro_167_lake','167 and 169 Lake',1016]
  ]) {
    const f=firm(id);
    assert.equal(f.address,address);
    assert.equal(f.listings[0].scan_image,scan);
    assert.equal(f.face,scan===1016?'lake_s_lasalle_fifth':'lake_s_dearborn_clark');
    assert.equal(catalog.firms.find(c=>c.id===id).name,f.name);
  }
});

test('Sanborn sheet 3 separates four north fronts east of Clark from their generated rows',()=>{
  const folder='data/traces/sanborn_1868_9/';
  const {buildings,rendering}=read(folder+'tracings/sheet_03.json');
  const {outcomes}=read(folder+'drawn_1871.json');
  const {fit}=read(folder+'registration.json').sheets.find(s=>s.sheet===3);
  // Full plate, region 360,3435,1160,1240 rotated 270 degrees, as linked in LAKE.md.
  // Along Lake towards Dearborn the region's horizontal coordinate is plate y minus 3435.
  // The address labels and the wall divisions below are read directly on the sheet.
  for (const [number,id,start,end] of [
    [126,'s3_t0384',604,714], [124,'s3_t0388',714,787],
    [122,'s3_t0387',787,864], [120,'s3_t0385',864,960]
  ]) {
    const poly=buildings.find(b=>b.id===id).pixel_polygon;
    const x=poly.map(([,y])=>y/rendering.to_fit_px-3435);
    assert.ok(Math.abs(Math.min(...x)-start)<3 && Math.abs(Math.max(...x)-end)<3,id);
    const row=city.buildings.find(r=>r.id===outcomes[id][1]);
    if (row) assert.equal(row.sanborn,id);
    console.log(number,id,Math.round(Math.min(...x)),Math.round(Math.max(...x)),
      row ? [row.id,row.bearing_deg,row.kit] : 'no matching row');
  }
  const local=[...fit.residuals,...fit.checks].find(x=>x.id==='s3_lk_clark');
  const width=73*rendering.to_fit_px*fit.scale_m_per_px;
  console.log('124 front width in fitted plan',width.toFixed(2),'m, Clark crossing residual',local.residual_m,'m');
  assert.ok(width>4.8 && width<5.3 && Number.isFinite(local.residual_m));
});
