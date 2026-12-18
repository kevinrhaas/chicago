#!/usr/bin/env node
// From chicago/4d with Playwright on NODE_PATH.
// OUT=/tmp/field node tools/review_flora_references.cjs
// MONTHS, TIERS, DISTANCES, HOURS and WEATHER pass through to the calendar.
// HISTORY=0 skips the historical pairs. FRAMES=0 reuses existing plant frames.
// HISTORY=all renders every available photo camera with planting enabled.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const species = require('./flora_references.json');
const root = path.resolve(__dirname,'..');
const out = path.resolve(process.env.OUT || '/tmp/chicago-field');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const run = (file,args=[],env={}) => execFileSync(process.execPath,['tools/'+file,...args],
  {cwd:root,env:{...process.env,...env},stdio:'inherit'});
const source = path.join(root,'data/reference_views');
const examples = new Set([
  'pullman_house_1729_prairie/chm_clark_1905.json',
  'pullman_house_1729_prairie/taylor_1445_album.json',
  'mayer_house_2009_prairie/chicagology_photo.json',
]);

function history() {
  const records=[];
  for (const dir of fs.readdirSync(source,{withFileTypes:true})) {
    if (!dir.isDirectory()) continue;
    for (const name of fs.readdirSync(path.join(source,dir.name))) {
      if (!name.endsWith('.json') || name.endsWith('.match.json')) continue;
      const id=dir.name+'/'+name;
      if (process.env.HISTORY!=='all' && !examples.has(id)) continue;
      const file=path.join(source,id), cam=read(file);
      if (!cam.flora) continue;
      // Work on a separate camera. photo_match writes a verdict beside
      // its input, so never point it at a curator's original record.
      const dest=path.join(out,'history',dir.name);
      fs.mkdirSync(dest,{recursive:true});
      const copy=path.join(dest,name);
      fs.writeFileSync(copy,JSON.stringify({...cam,photo:path.resolve(path.dirname(file),cam.photo)}));
      run('photo_match.mjs',[copy,'--out',dest]);
      const record=read(copy.replace(/\.json$/,'.match.json'));
      const image='history/'+id.replace(/\.json$/,'-side-by-side.jpg');
      assert(fs.statSync(path.join(out,image)).size>0 && record.flora_sha256);
      records.push({id,scene:cam.scene,season:cam.flora.season,source:cam.source_id,image});
    }
  }
  assert(records.length>=examples.size,'Missing historical cameras');
  return records;
}

function frames() {
  const rows=[];
  for (const file of fs.readdirSync(out).sort()) {
    if (!/^plant-\d{4}-[\w.-]+\.json$/.test(file)) continue;
    const row=read(path.join(out,file)), year=row.date.slice(0,4);
    assert.deepEqual(row.pose,species[year].pose,'Camera changed for '+file);
    const image=file.replace(/\.json$/,'.jpg');
    assert(fs.statSync(path.join(out,image)).size>0 && row.census.triangles>0);
    rows.push({image,year,label:[row.date,row.time,row.tier,row.weather,row.distance+'×'].join(' · ')});
  }
  if (rows.length) for (const year of Object.keys(species))
    assert(rows.some(x=>x.year===year),'Missing plant view for '+year);
  return rows;
}

function report(rows,photos) {
  // Only request an external image when the reviewer chooses to load it.
  const data=JSON.stringify({species,rows,photos}).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chicago 4D · Botanical references</title>
<style>
body{margin:3vw auto;padding:0 3vw;max-width:1500px;background:#f5f3ea;color:#17332b;font:17px/1.5 system-ui}
h1,h2{font:normal clamp(24px,3vw,46px) Georgia;margin:18px 0}
select,button{font:inherit;padding:8px;margin:4px;max-width:96%;background:white;border:1px solid #88a198;border-radius:5px}
a{color:#175b45}figure{margin:0}section{display:grid;grid-template-columns:1fr 1fr;gap:1em}
img{width:100%;max-height:75vh;object-fit:contain;background:#142923}#old{max-height:none}
@media(max-width:740px){section{grid-template-columns:1fr}}
</style>
<h1>Chicago 4D · Plant studies</h1>
<div id="plants"><select aria-label="Species" id="plant"></select><select aria-label="Viewing conditions" id="frame"></select>
<p id="prompt"></p><section>
<figure><img id="render" alt="Rendered specimen"><figcaption>Reconstructed planting</figcaption></figure>
<figure><img id="photo" hidden alt="Botanical comparison"><button id="show">Load botanical photograph</button>
<figcaption><a id="credit" target="_blank" rel="noopener"></a></figcaption></figure></section>
<p>Compare form and growth habit. The modern examples do not establish historical locations, dates or cultivars.</p></div>
<div id="archive"><h2>Historic Chicago</h2><select id="reference" aria-label="Photograph"></select>
<p id="source"></p><a id="open" target="_blank"><img id="old" alt="Historical photograph on left and matching camera render on right"></a>
<p>Check the height and spacing of trees relative to windows, fences and yards. These camera solves use a common grade plane and the recorded season. No review verdict is assigned.</p></div>
<script>
const {species,rows,photos}=${data};
const $=id=>document.getElementById(id);
const options=(id,items)=>$(id).replaceChildren(...items.map(([label,key])=>new Option(label,key)));
$('plants').hidden=!rows.length;
$('archive').hidden=!photos.length;
if(rows.length){
  options('plant',Object.entries(species).map(([y,s])=>[y+' · '+s.name,y]));
  $('frame').onchange=()=>{$('render').src=$('frame').value};
  $('plant').onchange=()=>{
    const y=$('plant').value,s=species[y];
    options('frame',rows.filter(r=>r.year===y).map(r=>[r.label,r.image]));
    $('frame').onchange();
    $('prompt').textContent=s.check;
    $('credit').textContent=s.source;
    $('credit').href=s.page;
    $('photo').hidden=true;
    $('show').hidden=false;
    $('show').onclick=()=>{$('photo').src=s.photo;$('photo').hidden=false;$('show').hidden=true};
  };
  $('plant').onchange();
}
if(photos.length){
  options('reference',photos.map((r,i)=>[r.id.split('/')[0].replaceAll('_',' ')+' · '+r.season,i]));
  $('reference').onchange=()=>{
    const r=photos[$('reference').value];
    $('open').href=$('old').src=r.image;
    $('source').textContent=r.source+' · '+r.scene+' model';
  };
  $('reference').onchange();
}
</script></html>`;
}
function main() {
  assert(!out.startsWith(source+path.sep) && out!==source);
  fs.mkdirSync(out,{recursive:true});
  if(process.env.FRAMES!=='0') run('review_botanical_calendar.cjs',[],
    {OUT:out,SPECIMENS:'1',MONTHS:process.env.MONTHS||'1,4,7,10'});
  const photos=process.env.HISTORY==='0' ? [] : history();
  const rows=frames();
  assert(rows.length || photos.length,'No review frames');
  fs.writeFileSync(path.join(out,'index.html'),report(rows,photos));
  console.log(rows.length+' plant frames and '+photos.length+' matched historical photos in '+out);
}
if(require.main===module) main();
module.exports={report};
