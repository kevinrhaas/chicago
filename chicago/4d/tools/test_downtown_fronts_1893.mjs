// SPDX-License-Identifier: GPL-3.0-or-later
// T-4262. Exercise the generated tile boundaries and actual triangle ownership.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createDowntownFronts,LANDMARKS_1893}=await import('../renderers/web/js/downtown-fronts-1893.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const {downtown_fronts:fronts}=await read('context/1893_downtown');
assert.equal(fronts.length,470);
const keyed=fronts.filter(r=>r.confidence==='reconstructed');
assert.equal(keyed.length,69);
assert.equal(fronts.filter(s=>!s.id.startsWith('downtown_1893_front_')).length,281);
assert.equal(new Set(fronts.map(s=>s.id)).size,fronts.length);
const byId=id=>fronts.find(r=>r.id==='downtown_1893_'+id);
const surveyed=fronts.filter(r=>r.profile);
assert.equal(surveyed.length,189);
assert.deepEqual([...new Set(surveyed.map(r=>r.profile))].sort(),
  ['arcade','hotel','loft','office','produce','shop','works']);
assert.ok(fronts.every(r=>!r.label.endsWith('commercial frontage')));
assert.ok(surveyed.every(r=>r.confidence==='conjectural' && r.faces.length && r.note.includes('Atlas section')));
assert.equal(surveyed.filter(r=>r.source_ids.includes('industrial_chicago_1891_rebuilding')).length,48);
// Each of the 93 second readings must carry its own sheet reference.
// A later replacement only belongs in the note, never in the July scene.
const reviewed=surveyed.filter(r=>r.source_ids.includes('sanborn_1906_chicago_v1s_downtown'));
assert.equal(reviewed.length,93);
assert.equal(reviewed.filter(r=>r.source_ids.includes('marquis_business_directory_1886_87_downtown')).length,64);
for(const r of reviewed) {
  assert.match(r.note,/Sanborn, 1906, sheet [0-9]+S:/);
  assert.equal(new Set(r.source_ids).size,r.source_ids.length);
}
assert.match(byId('front_0_3_s_3_1').note,/from plans/);
assert.equal(byId('front_0_6_e_3_0').label,'220 State · Quincy corner');
assert.ok(!fronts.some(r=>r.label.includes('Fisher Building')));
assert.equal(byId('front_0_7_w_5_1').stories,1);
assert.deepEqual(['front_2_5_e_0_0','front_2_5_n_2_1'].map(key=>byId(key).stories),[2,2]);
for(const [key,address,evidence] of [
  ['front_1_7_s_1_1','53 Van Buren',/Margaret Veall/],
  ['front_2_0_e_6_1','63 Michigan',/Tolman/],
  ['front_2_0_n_1_1','45 South Water',/Knight/],
  ['front_2_3_s_3_1','5 Madison',/John Hoyle, bicycle repairer/]
]) {
  const row=byId(key);
  assert.ok(reviewed.includes(row) && row.label.includes(address),address);
  assert.match(row.note,evidence);
  assert.ok(row.source_ids.includes('lakeside_1892_downtown'));
  assert.ok(row.source_ids.some(s=>s.startsWith('robinson_chicago_1886_')),address);
}
// Separate selections on one building must meet along the entire shared
// edge without losing a street face or doubling an interior wall.
for(const [left,i,right,j] of [
  ['beach',1,'front_2_0_n_1_1',3],
  ['mccormick_lake',2,'front_2_0_e_6_1',0],
  ['front_2_3_s_2_1',1,'front_2_3_s_3_1',3],
  ['front_2_3_s_3_1',1,'front_2_3_e_7_0',3]
]) {
  const a=byId(left),b=byId(right);
  for(const field of ['height_m','style','stories'])assert.equal(a[field],b[field],left);
  assert.deepEqual(a.pts[i],b.pts[(j+1)%4]);
  assert.deepEqual(a.pts[(i+1)%4],b.pts[j]);
  for(const [row,index] of [[a,i],[b,j]])assert.ok(row.partitions.includes(index)&&!row.faces.includes(index));
}
assert.equal(byId('front_1_7_s_1_1').profile,'hotel');
assert.equal(byId('front_1_7_s_4_1').stories,1);
assert.equal(byId('front_2_3_e_6_0').stories,2);
assert.equal(byId('front_2_3_e_7_0').stories,6);
assert.ok(!fronts.some(r=>r.label.includes('American Copper')));
const fisk=reviewed.filter(r=>r.label.startsWith('D. B. Fisk'));
assert.equal(fisk.length,5);
assert.ok(fisk.every(r=>r.stories===5 && r.style==='stone'));
assert.equal(surveyed.filter(r=>r.label.startsWith('Central House')).length,4);
assert.match(byId('front_0_6_e_6_0').note,/Grand Hotel and National Hotel/);
assert.equal(byId('front_1_3_n_2_2'),undefined);
assert.equal(byId('front_2_0_n_5_1').stories,1);
const adams=[byId('wabash_200'),byId('stevens'),byId('front_2_6_n_2_0')];
assert.deepEqual(adams.map(r=>r.stories),[4,7,4]);
assert.equal(adams[2].label,'Hotel Cortland');
assert.ok(adams[0].e<adams[1].e && adams[1].e<adams[2].e);
assert.equal(byId('pettibone').height_m,42.672);
assert.equal(byId('masonic').height_m,92.659);
assert.equal(byId('central_music').stories,6);
assert.equal(byId('palmer').stories,9);
assert.equal(byId('leiter').stories,8);
assert.equal(byId('great_northern').stories,16);
assert.equal(byId('cyclorama').style,'cyclorama');
assert.equal(byId('monadnock').stories,16);
assert.equal(byId('hartford').stories,14);
assert.ok(byId('auditorium_extension').n<-1235);
assert.ok(byId('auditorium_wing').n<byId('auditorium_extension').n);
assert.ok(fronts.every(r=>r.pts.every(([e])=>e>650)));
assert.ok(byId('mandel').source_ids.includes('chicago_telephone_1892_downtown'));
assert.ok(byId('reeves').source_ids.includes('blue_book_1893_downtown_addresses'));
assert.deepEqual(byId('leiter').faces,[0,2,3]);
const telephone='chicago_telephone_1892_downtown', blueBook='blue_book_1893_downtown_addresses';
assert.equal(fronts.filter(r=>r.source_ids.some(s=>s===telephone||s===blueBook)).length,284);
for(const [key,floors,feet] of [['loyal',6,85],['standard_oil',5,65]]) {
  const record=byId(key);
  assert.equal(record.confidence,'reconstructed');
  assert.deepEqual(record.faces,[1,2]);
  assert.equal(record.stories,floors);
  assert.ok(Math.abs(record.height_m-feet*.3048)<.001);
  assert.equal(record.guide_pages,'159–160');
}
assert.ok(byId('standard_oil').source_ids.includes(telephone));
// Guide pages 30 and 150 give the full frontage, depth and height in feet.
// The registered grid is skewed. Allow for its local scale and the seams.
const edge=(row,side)=>{
  const a=row.pts[side],b=row.pts[(side+1)%4];
  return Math.hypot(b[0]-a[0],b[1]-a[1]);
};
for(const r of [byId('rose'),byId('front_-1_2_e_1_0')]) {
  assert.equal(r.stories,7);
  assert.equal(r.height_m,19.812);
  assert.ok(Math.abs(edge(r,0)+.22-20.1*.3048)<.1);
}
for(const [key,side,width,depth,height,floors,pages] of [
  ['venetian',2,50,110,181,12,'149–150 and 153'],
  ['organ',1,80,125,95,7,'30–31'],
  ['casino',1,54,70,90,5,'30–31']]) {
  const row=byId(key);
  assert.deepEqual(row.faces,[side]);
  assert.equal(row.guide_pages,pages);
  assert.equal(row.confidence,'reconstructed');
  assert.equal(row.stories,floors);
  assert.ok(Math.abs(row.height_m-height*.3048)<.001);
  for(const [i,feet] of [[side,width],[side+1,depth]])
    assert.ok(Math.abs((edge(row,i)+.22)/(feet*.3048)-1)<.04,key);
}
assert.ok(byId('venetian').source_ids.includes(blueBook));
assert.ok(byId('organ').source_ids.includes(blueBook));
assert.ok(byId('venetian').e>byId('columbus').e);
assert.equal(byId('bank_note').stories,8);
assert.equal(byId('bank_note').guide_pages,'54 and 153');
for(const key of ['chapin','gunther'])assert.equal(byId(key).guide_pages,'76');
assert.match(byId('chapin').note,/73 Monroe/);
assert.match(byId('cobb').note,/132 Wabash/);
for(const row of [['surety','waters','bayless'],['stanton','haskell','gross','st_mary_madison','jordan','bank_note'],
  ['ingram_print','kelly','otis','national_library'],['spies','porter','george','love','reid_murdoch','cheese','davis','inderrieden','ingram','webber','felix','standard_oil','beach','mauran','dennehy','udell','loyal'],
  ['magee','boynton','kieckhefer','howe_scale','tansill','burley','seeberger','hibbard','hsb_block','stamping','mccormick_lake'],
  ['dietz','raynolds','woodrough','wilkins','morton','mcneil'],['monheimer','ruprecht','central_restaurant','dyche','gould']]) {
  for(let i=1;i<row.length;i++)assert.ok(byId(row[i-1]).e<byId(row[i]).e,row[i]);
}
for(const [key,side,source] of [['errico',1,blueBook],['clemens',3,blueBook],['gunther',1,telephone],
  ['chapin',0,telephone],['spiegel',3,telephone],['thurber',3,blueBook],['gross',2,telephone],
  ['boston',1,telephone],['thayer',3,blueBook],['sewing',1,blueBook],
  ['spies',2,telephone],['bliss',2,telephone],['stamping',0,telephone],['quan',1,telephone],
  ['koelling',3,telephone],['manufacturers',3,telephone],['coble',1,telephone],['heroy',1,telephone]]) {
  const r=byId(key);
  assert.equal(r.confidence,'conjectural',key);
  assert.ok(r.faces.includes(side)&&r.source_ids.includes(source),key);
  assert.match(r.note,/July occupancy is uncertain/);
}
assert.equal(byId('engine_house').stories,3);
for(const row of [['reading','truax','peninsula','bohner','booksellers','drapery','schomacher','errico'],
  ['crandall','sears','slack','continental','cobb','waterbury','parlor','carpets','mueller','thurber'],
  ['holbrook','organ','casino','saddle'],['whitfield','wine','clark_cafe','bidwell','rattan','office_specialty','clemens'],
  ['morse','gossage','fish','boston','dairy_kitchen'],
  ['meriden','rawson','freund','gloves','alaska'],['loyal','quan','sherman','mccormick_lake','coble','morrill','dearborn_block']]) {
  for(let i=1;i<row.length;i++)assert.ok(byId(row[i-1]).n>byId(row[i]).n,row[i]);
}
for(const id of new Set(fronts.flatMap(s=>s.source_ids))) {
  const source=await read('sources/'+id);
  assert.ok(source.verified&&source.asset_use==='geometry',id);
}
const down=new THREE.Vector3(0,-1,0);
let full;
for(const detail of ['full','light']) {
  const {pieces,footprints,buildings}=createDowntownFronts(fronts,()=>3,null,detail);
  assert.equal(buildings,fronts.length);
  assert.deepEqual(footprints.map(fp=>fp.pts),fronts.map(b=>b.pts));
  assert.ok(pieces.length<fronts.length/2);
  // Three landmarks, and three neighbours seen in the same photographs, have modules of their own. They share nothing
  // with the tiles, so each keeps its own budget and the tiles keep theirs.
  const own=Object.keys(LANDMARKS_1893), spent=Object.fromEntries(own.map(id=>[id,0]));
  assert.deepEqual(own,['monadnock','masonic','palmer','central_music','shields','leader'].map(k=>'downtown_1893_'+k));
  const near=new Set(own.slice(3));
  let total=0;
  for(const {piece} of pieces) {
    const attributes=piece.geometry.attributes;
    for(const attr of Object.values(attributes)) {
      assert.equal(attr.count,attributes.position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(attributes._confidence.array.every(g=>g===1));
    const landmark=own.find(id=>piece.name.startsWith('context:downtown-1893:'+id.slice(14)));
    if(landmark) {
      // Both counts matter here: the faces drawn, and the shared corners they are drawn from.
      spent[landmark]+=piece.geometry.index.count/3;
      const {array}=piece.geometry.index;
      let highest=0;for(const i of array)highest=Math.max(highest,i);
      assert.ok(highest<attributes.position.count,landmark);
      continue;
    }
    total+=attributes.position.count/3;
  }
  const meshes=pieces.map(({piece})=>piece);
  const pick=(e,n)=>new THREE.Raycaster(new THREE.Vector3(e,150,-n),down).intersectObjects(meshes,false)[0];
  for(const record of fronts) {
    const hit=pick(record.e,record.n);
    assert.ok(hit,record.label);
    const tile=pieces.find(({piece})=>piece===hit.object);
    assert.equal(tile.pick(hit.faceIndex).id,record.id);
    const measured=LANDMARKS_1893[record.id];
    if(measured) {
      // The photographs set these heights, and the map's own entry must agree with them.
      const entry=footprints.find(fp=>fp.id===record.id);
      assert.ok(Math.abs(entry.top-3-measured.top)<1e-6,record.label);
      assert.ok(hit.point.y-3<=measured.top+.01&&hit.point.y-3>measured.top-3,record.label);
    } else assert.ok(Math.abs(hit.point.y-record.height_m-3)<.01,record.label);
  }
  const corner=byId('mccormick_lake'),[sw,se,,nw]=corner.pts;
  const [mx,my]=sw.map((v,k)=>v+.40*(se[k]-v)+.68*(nw[k]-v));
  assert.ok(Math.abs(pick(mx,my).point.y-3-corner.height_m-.88)<.01);
  // Approach along an outward normal. The position of a shop display
  // and the back of a recessed entrance must still pick their own lot.
  function frontage(key,side,t,h) {
    const r=byId(key),a=r.pts[side],b=r.pts[(side+1)%4];
    const dx=b[0]-a[0],dn=b[1]-a[1];
    const inward=new THREE.Vector3(-dn,0,-dx).normalize();
    const origin=new THREE.Vector3(a[0]+dx*t,3+h,-a[1]-dn*t).addScaledVector(inward,-2.5);
    const hit=new THREE.Raycaster(origin,inward,0,2.55).intersectObjects(meshes,false)[0];
    assert.ok(hit,key);
    const tile=pieces.find(({piece})=>piece===hit.object);
    assert.equal(tile.pick(hit.faceIndex).id,r.id);
    return 2.5-hit.distance;
  }
  // Trace both Page Building pediments above the roof and the ledges below.
  for(const [key,side] of [['front_1_3_n_5_2',2],['front_1_3_e_1_0',1]]) {
    const h=byId(key).height_m;
    assert.ok(frontage(key,side,.5,h+1.2)>.2);
    assert.ok(frontage(key,side,.5,h-.1)>.55);
  }
  if(detail==='full') {
    const shop='front_2_3_s_3_1';
    const rim=frontage(shop,0,1/6+.51/edge(byId(shop),0),1.92);
    assert.ok(Math.abs(rim-.316)<.001,'wheel rim on Hoyle’s glass');
    // Full detail has projecting cases on both cross streets and avenues.
    for(const [key,side] of [['chapin',0],['gunther',1],['spiegel',3],['bidwell',3],['thurber',3]]) {
      assert.ok(frontage(key,side,1/6,1.1)>.3,key);
      assert.ok(frontage(key,side,.5,1.1)<.2,key);
    }
    assert.ok(frontage('cheese',2,.114,.8)>.6);
    assert.ok(frontage('davis',2,1/6,3.7)>1.3);
  }
  for(const front of surveyed) {
    for(const side of front.faces)frontage(front.id.slice('downtown_1893_'.length),side,.5,1.65);
  }
  assert.ok(!pick(883,-404),'alley east of the Venetian');
  const venetian=byId('venetian'), span=edge(venetian,2);
  assert.ok(frontage('venetian',2,.5+1.285/span,1.83)>.47); // spiral shaft
  assert.ok(frontage('venetian',2,.5,5.15)>.55); // pointed arch
  assert.ok(frontage('venetian',2,.5,venetian.height_m-1)<.03); // north gable
  assert.ok(frontage('organ',1,3.5/12,11.4)>.58); // projecting bay
  assert.ok(frontage('casino',1,1/3,12)>.29);
  assert.ok(frontage('loyal',1,1/3,12)>.29);
  assert.ok(frontage('standard_oil',2,.5,11)>.29);
  assert.ok(frontage('tremont',2,.5,27)>.26);
  for(const y of [11,28])assert.ok(frontage('fair_store',0,.442,y)>.4);
  const books=frontage('thayer',3,1/6,1.21);
  const door=frontage('thayer',3,1/2,1.21);
  if(detail==='full')assert.ok(books-door>.2);
  assert.ok(frontage('adams_express',3,.5,6.42)>.21);
  assert.ok(frontage('studebaker',1,.2,13)>.27);
  assert.ok(frontage('chicago_club',1,.36,byId('chicago_club').height_m+2.7)>.24);
  assert.ok(frontage('field_state',3,.5,byId('field_state').height_m-2)>(detail==='full'?.38:.06));
  assert.ok(frontage('engine_house',3,.5,1.7)>.23);
  for(const [key,side] of [['koelling',3],['manufacturers',3],['morrill',1]])frontage(key,side,.5,1.66);
  assert.ok(total<(detail==='full'?400000:85000),'downtown front triangle budget');
  for(const [id,count] of Object.entries(spent))
    assert.ok(count>0&&count<(near.has(id)?(detail==='full'?45000:1000):detail==='full'?175000:5000),id+' triangle budget '+count);
  console.log('1893 landmarks',detail,JSON.stringify(spent));
  // Preserve the Alley Elevated approach, State/Randolph and State/Monroe.
  for(const [e,n] of [[874.88,-1235.04],[903,-1212],[821,-255],[826,-668]])assert.ok(!pick(e,n));
  // Preserve the Dearborn library reserve and the public alleys each side of State.
  for(const [e,n] of [[1091,-351],[777,-47],[901,-48]])assert.ok(!pick(e,n),'closed open space at '+[e,n]);
  if(detail==='full') full=total;
  else assert.ok(total<full);
  console.log('1893 downtown',detail,buildings,'buildings',pieces.length,'tiles',total,'triangles');
}
