import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyQuayAccess } from '../renderers/web/js/quay-access-1871.js';
const data = path => JSON.parse(readFileSync(new URL(`../data/context/${path}`, import.meta.url)));
const doc=data('1871.json');
const access=data('1871/quay_access.json');
const terrain={ isWater:()=>false, surfaceHeight:()=>3.32 };
const {doc:result,corrections}=applyQuayAccess(doc,access,terrain);
assert.ok(corrections.size>0);
assert.equal(corrections.size,access.routes.length);
for(const [index,before] of doc.walk_decks.entries()) {
  const after=result.walk_decks[index];
  if(corrections.has(before.id)) assert.deepEqual(after,{...before,access_path:corrections.get(before.id)});
  else assert.equal(after,before);
}
const invalid=(fn, terrainOverride=terrain)=>{
  const bad=structuredClone(access);fn(bad.routes);
  assert.throws(()=>applyQuayAccess(doc,bad,terrainOverride),/invalid quay access/);
};
invalid(rows=>rows.push(rows[0]));
invalid(rows=>rows[0].original[0][0]+=5);
invalid(rows=>rows[0].revised.at(-1)[0]+=999);
invalid(rows=>rows[0].revised[0].push(0));
invalid(()=>{}, {...terrain,isWater:()=>true});
console.log(`Quay access: ${corrections.size} routes; all ${doc.walk_decks.length} deck records preserve geometry and heights.`);
