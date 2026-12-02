import {execFileSync} from 'node:child_process';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const globalRoot=execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim();
const {chromium}=await import(pathToFileURL(globalRoot+'/playwright/index.mjs'));
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const expected={"assets/web/crosbys_opera_house_1871__opera_house_1865_1871.glb": "d1b08e5a1d8d700e19922c8812d835011e5f3183f050e7bdb083d3a88c6caa54", "assets/web/mcvickers_theatre_1871__theatre_1857_1871.glb": "308d4ca5509a0abd918500820edb0484212a24818e073c2969fd7cecc5fc55c9", "assets/web/merchants_insurance_building_1871__office_1870_1871.glb": "fbc34f79c42d53b7857a26acec4e20889a69e8152981ff1c2b2036887ddf870e", "assets/web/tremont_house_1871__hotel_1850_1871.glb": "3e8d13d2254f170357f4ef1bf6b6bfe38d47ec66f0cddc962cc85e0e38e59c15", "renderers/web/js/flags.js": "014bc8fd17a9046164ce3a5c34d051791ee717d966a4fca2ff32c15f6c8ed380", "renderers/web/js/flag-anchors.js": "ac2c6f914f6550ee2b779c5b3d797d52fb44feba8779caf7664c8915f1f73b85", "renderers/web/js/confidence.js": "c9f382d362912461fe173f984b477ab14bf1efe3c2010a5ddbe57bda9e1f74e2", "renderers/web/vendor/three-0.185.1/three.module.js": "bbf5ed13fe4373f5bd38b14ea8e62e9f157327da5638edc6d3863e08b167c9c7", "renderers/web/vendor/three-0.185.1/three.core.js": "3718df126d69c125362a03340913204470d8c50238605150e57f808840fb7759"};
for(const [file,hash] of Object.entries(expected)){assert.equal(createHash('sha256').update(await fs.readFile(path.join(root,file))).digest('hex'),hash,'input differs from PR #2626: '+file);}
console.log('Inputs match PR #2626 source 5a2722266d5b5195214e7cf68cc2af1b22d1ebb0');
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1280,height:800},{width:390,height:780}]){
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());const rel=decodeURIComponent(url.pathname).replace(/^\//,'')||'tools/rooftop_flags.html';
   if(rel==='favicon.ico')return route.fulfill({status:204,body:''});
   const file=path.join(root,rel);if(!file.startsWith(root+path.sep))return route.abort();
   try{const body=await fs.readFile(file);const ext=path.extname(file);const mime={'.html':'text/html','.js':'application/javascript','.glb':'model/gltf-binary','.wasm':'application/wasm','.jpg':'image/jpeg','.json':'application/json'}[ext]||'application/octet-stream';await route.fulfill({body,contentType:mime});}catch{await route.fulfill({status:404,body:'missing'});}
  });
  await page.goto('http://flag-preview.test/');await page.waitForFunction(()=>window.flagCheck?.ready);
  for(let index=0;index<4;index++){
   await page.evaluate(i=>window.flagCheck.load(i),index);const state=await page.evaluate(()=>window.flagCheck.state);
   assert.equal(state.drawn.length,1);assert.equal(state.drawn[0].pattern,'us_flag_37_star');assert.equal(state.pattern.rows.reduce((a,b)=>a+b,0),37);assert.equal(state.pattern.stripes,13);
   const first=await page.locator('canvas').screenshot();await page.waitForTimeout(150);const held=await page.locator('canvas').screenshot();assert.deepEqual(first,held,'held cloth changed');
   await page.evaluate(()=>window.flagCheck.step(.6));const moving=await page.locator('canvas').screenshot();assert.notDeepEqual(first,moving,'cloth did not move');
   assert.equal((await page.evaluate(()=>window.flagCheck.state)).positionVersion,state.positionVersion,'CPU geometry uploaded');
   {await fs.mkdir(path.join(root,'evidence'),{recursive:true});await fs.writeFile(path.join(root,'evidence',`model-${index}-${viewport.width}-before.png`),first);await fs.writeFile(path.join(root,'evidence',`model-${index}-${viewport.width}-after.png`),moving);}
   console.log(`${viewport.width}×${viewport.height} model ${index}: moving cloth, stable hold, 37 stars / 13 stripes, no position uploads`);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
