import assert from 'node:assert/strict';
import { checkWalkSpeed } from './test_walk_speed.mjs';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from 'playwright';
import { serveRepositoryModels } from './published_models.mjs';

const captures = process.env.PLACES_SCREENSHOTS;
if (captures) await mkdir(captures,{recursive:true});
const output = await mkdtemp(path.join(tmpdir(),'places-view-export-'));
const root = fileURLToPath(new URL('../../../../site/', import.meta.url));
const types = {'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.webp':'image/webp'};
const server = createServer(async (req,res) => {
  try {
    let file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root)) throw new Error();
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    res.writeHead(200, {'content-type':types[path.extname(file)] ?? 'application/octet-stream'});
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const useFirefox = process.env.PLACES_BROWSER === 'firefox';
const browser = useFirefox
  ? await firefox.launch({ headless:false, firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.enable-webgl2':true} })
  : await chromium.launch({headless:process.env.PLACES_HEADED !== '1',executablePath:process.env.PW_EXECUTABLE,args:['--enable-unsafe-swiftshader']});
// Read the real rendered camera and meshes only to choose an exposed chair pixel.
// Every selection and transform below comes from a browser pointer event.
async function observeFrame(page) {
  await page.evaluate(() => {
    const renderer = window.__chicago4d.renderer;
    const render = renderer.render;
    renderer.render = function(scene,camera,...args) {
      window.placeTestFrame = {scene,camera};
      return render.call(this,scene,camera,...args);
    };
  });
}

async function exposedChair(page) {
  return page.evaluate(async () => {
    const {Box3,Vector3,Raycaster,Vector2} = await import('three');
    const {scene,camera} = window.placeTestFrame;
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    const meshes = [], chairs = [];
    scene.traverseVisible(node => {
      if (node.isMesh && !node.userData.placeContactShadow) meshes.push(node);
      if (node.userData.placeObject?.startsWith('furniture-')) chairs.push(node);
    });
    const ray = new Raycaster();
    for (const chair of chairs.reverse()) {
      const box = new Box3().setFromObject(chair);
      for (const y of [.6,.42,.76,.25,.86]) for (const x of [.5,.25,.72,.14,.88]) {
        for (const z of [.5,.3,.75]) {
          const ndc = new Vector3(x,y,z).multiply(box.getSize(new Vector3())).add(box.min).project(camera);
          if (Math.abs(ndc.x)>=.95 || Math.abs(ndc.y)>=.93 || ndc.z>=1) continue;
          const point = {x:(ndc.x+1)*innerWidth/2,y:(1-ndc.y)*innerHeight/2};
          if (document.elementFromPoint(point.x,point.y)?.id !== 'view') continue;
          ray.setFromCamera(new Vector2(ndc.x,ndc.y),camera);
          let node = ray.intersectObjects(meshes,false)[0]?.object;
          while (node && !node.userData.placeObject) node=node.parent;
          if (node?.userData.placeObject===chair.userData.placeObject)
            return {...point,id:chair.userData.placeObject};
        }
      }
    }
    return null;
  });
}

async function dragChair(page,ctx,phone,point) {
  const end = {x:point.x+(point.x>260?-24:24),y:point.y-6};
  if (phone) {
    await page.touchscreen.tap(point.x,point.y);
  } else {
    await page.mouse.click(point.x,point.y);
  }
  assert.equal(await page.evaluate(()=>document.pointerLockElement),null,'selecting a chair keeps the pointer free');
  await page.locator('.place-edit-inspector:visible').waitFor();
  await page.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
  if (phone) {
    const input = await ctx.newCDPSession(page);
    const touch = (type,points) => input.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await touch('touchStart',[{x:point.x,y:point.y}]);
    await touch('touchMove',[{x:(point.x+end.x)/2,y:(point.y+end.y)/2}]);
    await touch('touchMove',[end]);
    await touch('touchEnd',[]);
    await input.detach();
  } else {
    await page.mouse.move(point.x,point.y);
    await page.mouse.down();
    await page.mouse.move(end.x,end.y,{steps:6});
    await page.mouse.up();
  }
  assert.equal(await page.evaluate(()=>document.pointerLockElement),null,'dragging a chair keeps the pointer free');
}

try {
  for (const phone of (process.env.PLACES_VIEWPORT === 'phone' ? [true] : useFirefox || process.env.PLACES_VIEWPORT === 'desktop' ? [false] : [false,true])) {
    const viewport = phone ? {width:390,height:780} : {width:1280,height:800};
    const ctx = await browser.newContext({viewport,isMobile:phone,hasTouch:phone});
    if (!phone) {
      await ctx.addInitScript(() => {
        const pad = { index: 0, id: 'Navigator fixture controller', mapping: 'standard', connected: true,
          axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false,value:0})) };
        Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
        window.movePlacesPad = forward => { pad.axes[1] = -forward; };
        window.pressPlacesPad = (i,pressed) => { pad.buttons[i]={pressed,value:Number(pressed)}; };
        window.setNavigatorPadA = pressed => { pad.buttons[0] = {pressed,value:Number(pressed)}; };
      });
    }
    for (const [slug,title] of [['wine-store','Wine Store'],['aon-lobby','Aon Lobby']]) {
      const page = await ctx.newPage();
      const errors = [];
      let missingThumb = false;
      page.on('pageerror', e => { errors.push(e.message); console.error('Viewer error',e.stack); });
      await page.goto(origin+'/places/?signin=preview');
      const href = new URL(await page.getByRole('link',{name:new RegExp(title)}).evaluate(a => a.href));
      href.searchParams.set('signin','preview');
      await page.goto(href.href);
      await serveRepositoryModels(page,slug);
      await page.getByRole('button',{name:'Continue with Google'}).click();
      const enter = page.getByRole('button',{name:'Enter '+title});
      await enter.click({timeout:120000});
      const rail = page.getByRole('navigation',{name:'Place views'});
      const panel = page.locator('#nav-app-place-cleanup');
      const mode = name => rail.getByRole('button',{name,exact:true});
      await mode('Scanned').waitFor();
      assert.equal(await mode('Scanned').getAttribute('aria-pressed'),'true');
      if (!phone) {
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.pointerLockElement);
      }
      const press = async locator => phone ? locator.tap() : locator.click();
      await checkWalkSpeed(page,phone,slug);
      await observeFrame(page);
      await press(mode('Scanned'));
      await panel.locator('[data-source-credit]').waitFor();
      assert.match(await panel.locator('[data-source-credit]').innerText(), /Matterport/i);
      async function capture(label) {
        if (!captures) return;
        await page.evaluate(async()=>{await Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})));});
        await page.screenshot({path:path.join(captures,slug+'-'+label+'.jpg'),type:'jpeg',quality:87});
      }
      await capture(phone ? 'touch-scanned' : 'compact-scanned');
      const width = rail.locator('.place-width');
      const settle = () => panel.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
      if (!phone) {
        const before = await width.getAttribute('aria-expanded');
        await width.focus();
        await page.keyboard.press('Enter');
        assert.notEqual(await width.getAttribute('aria-expanded'), before);
        await page.evaluate(() => window.setNavigatorPadA(true));
        try {
          await page.waitForFunction(expected =>
            document.querySelector('.place-width')?.getAttribute('aria-expanded') === expected, before);
        } finally {
          await page.evaluate(() => window.setNavigatorPadA(false));
        }
        assert.equal(await page.evaluate(() => document.documentElement.dataset.input), 'gamepad');
        assert(await width.evaluate(button => button === document.activeElement));
        assert.equal(await page.evaluate(() => document.pointerLockElement), null);
        await settle();
        const point = await page.evaluate(() => {
          const x = innerWidth - 74, y = 160;
          return document.elementFromPoint(x,y)?.id === 'view' ? {x,y} : null;
        });
        assert(point, 'a strip of exposed room remains next to the Navigator');
        await page.mouse.click(point.x,point.y);
        await page.waitForFunction(() => document.pointerLockElement?.id === 'view',null,{timeout:4000});
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.pointerLockElement);
        console.log(title + ' room canvas recaptured pointer lock after Escape and sidebar use');
      }
      await press(mode('Tidied'));
      const level=panel.locator('[data-tidy-level] select');
      await level.selectOption('reviewed');
      await panel.getByRole('button',{name:'Undo',exact:true}).click();
      assert.equal(await level.inputValue(),'gentle');
      await press(mode('Emptied'));
      assert(!await panel.locator('.place-edit-main').isVisible());
      const button = name => panel.getByRole('button',{name,exact:true});
      const furnish = async choice => {
        await press(button('Furnish'));
        await press(button(choice));
        await settle();
        assert.equal(await mode('Restored').getAttribute('aria-pressed'),'true');
        assert.equal(await button('Furniture library').getAttribute('aria-pressed'),'true');
      };
      await furnish('Start empty');
      const catalog = await (await page.request.get(origin+'/4d/places/_furniture/catalog.json')).json();
      const bench = catalog.pieces.find(p => p.id === 'period-bench');
      let loads = 0;
      await page.route(bench.mediaUrl, async route => {
        loads++;
        await route.fulfill({path:fileURLToPath(new URL('../../interiors/furniture/generated/'+bench.provenance.file,import.meta.url)),
          contentType:'model/gltf-binary',headers:{'Access-Control-Allow-Origin':'*'}});
      });
      await press(button('Add Bench to room'));
      await settle();
      assert.equal(loads,1);
      const placements = () => page.evaluate(() => JSON.parse(localStorage.getItem(
        Object.keys(localStorage).find(k => k.startsWith('chicago4d.place-draft.v1.' + window.__chicago4d.record.slug + '.')))).placements ?? []);
      const placed = await placements();
      assert.equal(placed[0].catalogId,bench.id);
      const fit = await page.evaluate(async id => {
        const { Box3, Vector3 } = await import('three');
        let found;
        window.placeTestFrame.scene.traverseVisible(obj => {
          if (obj.userData.placeObject===id && obj.children.some(c=>c.userData.placeContactShadow)) found=obj;
        });
        const model = found.children.find(c=>!c.userData.placeContactShadow);
        const bounds = new Box3().setFromObject(model,true);
        return {size:bounds.getSize(new Vector3()).toArray(), floor:bounds.min.y-found.position.y};
      },placed[0].id);
      assert(Math.abs(fit.floor)<.001, 'historical piece rests on shell floor');
      const expected = [bench.footprint[0],bench.height,bench.footprint[1]];
      assert(fit.size.every((n,i)=>Math.abs(n-expected[i])<.001), 'turned model matches catalog bounds');
      await press(button('Edit placement · Bench'));
      await settle();
      await button('Remove furniture').waitFor();
      await press(mode('Emptied'));
      await furnish('Keep existing furniture');
      assert.deepEqual(await placements(),placed);
      await furnish('Start empty');
      assert.deepEqual(await placements(),[]);
      await press(button('Undo'));
      await settle();
      assert.deepEqual(await placements(),placed);
      await press(button('Undo'));
      await settle();
      assert.deepEqual(await placements(),[]);
      const tile=panel.locator('.place-gallery-item').filter({hasText:'Club armchair'});
      await tile.getByRole('button',{name:'Add Club armchair to room'}).waitFor();
      const last = panel.locator('.place-gallery-item:visible').last();
      await last.scrollIntoViewIfNeeded();
      if (phone) {
        for (const size of [{width:630,height:412},viewport]) {
          await page.setViewportSize(size);
          await page.evaluate(async () => {await Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})));});
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        }
        await press(width);
        await press(width);
        assert.equal(await page.evaluate(()=>document.pointerLockElement),null);
      }
      await tile.scrollIntoViewIfNeeded();
      await tile.locator('img').evaluate(img => img.decode());
      if (!phone && await width.getAttribute('aria-expanded')!=='true') await width.click();
      await page.locator('#navigator').evaluate(async nav => {
        await new Promise(r=>requestAnimationFrame(r));
        await Promise.all(nav.getAnimations().map(a=>a.finished.catch(()=>{})));
      });
      if (phone && await width.getAttribute('aria-expanded') !== 'true') {
        await press(width);
        await page.waitForFunction(()=>document.querySelector('#navigator').getBoundingClientRect().height > innerHeight*.63);
      }
      const panelBounds = await page.locator('#navigator').boundingBox();
      console.log('Gallery geometry',title,JSON.stringify(panelBounds),await page.locator('#navigator').evaluate(n=>[n.dataset.detent,n.hasAttribute('data-place-wide'),getComputedStyle(n).maxWidth]));
      assert(phone ? panelBounds.height < viewport.height*.85 : panelBounds.width > 610 && panelBounds.width < viewport.width*.64);
      assert.equal(await panel.locator('.place-gallery-item:visible').count(),17);
      await tile.getByRole('button',{name:'Add Club armchair to room'}).scrollIntoViewIfNeeded();
      await capture(phone ? 'touch-gallery' : 'wide-gallery');
      await press(tile.getByRole('button',{name:'Add Club armchair to room'}));
      await panel.getByText('Furniture added.',{exact:true}).waitFor();
      await press(tile.getByRole('button',{name:'Add Club armchair to room'}));
      await panel.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
      await panel.locator('[data-kind="objects"]').click();
      await panel.getByRole('searchbox').fill('armchair');
      await panel.locator('.place-edit-results li:visible button').last().click();
      await settle();
      if (!phone && await width.getAttribute('aria-expanded') === 'true') await width.click();
      if (phone && await width.getAttribute('aria-expanded') === 'true') await width.tap();
      const previousFile = await download(panel.getByRole('button',{name:'Download edit plan'}));
      const previous = JSON.parse(await readFile(await previousFile.path(),'utf8'));
      const chairPoint = await exposedChair(page);
      assert(chairPoint, 'a placed chair is visible on exposed canvas');
      await dragChair(page,ctx,phone,chairPoint);
      await settle();
      console.log('Placed chair received real pointer input in '+title);
      await panel.locator('[data-rotation]').fill('30');
      await panel.locator('[data-rotation]').press('Tab');
      await panel.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
      const floor = 'north-lounge-aisle-floor', donor = 'north-lounge-window-floor';
      if (slug === 'wine-store') {
        const back = panel.getByRole('button',{name:'Back to list'});
        if (await back.isVisible()) await back.click();
        await press(panel.locator('[data-kind="surfaces"]'));
        await panel.getByRole('searchbox').fill('North lounge aisle floor');
        await panel.getByRole('button',{name:'North lounge aisle floor',exact:true}).click();
        await panel.getByLabel('Photo texture').selectOption(donor);
        await panel.getByLabel('Tint').fill('#c9b28d');
        await settle();
      }
      async function download(button) {
        const [file] = await Promise.all([page.waitForEvent('download',{timeout:120000}),press(button)]);
        return file;
      }
      const planFile = await download(panel.getByRole('button',{name:'Download edit plan'}));
      const plan = JSON.parse(await readFile(await planFile.path(),'utf8'));
      assert.equal(plan.placements.length,2);
      const moved = plan.placements.find(p=>p.id===chairPoint.id);
      const initial = previous.placements.find(p=>p.id===chairPoint.id);
      assert.equal(moved.rotation,30);
      assert(Math.hypot(...moved.at.map((n,i)=>n-initial.at[i]))>.005,'the browser drag moves the chair in world space');
      console.log((phone?'touch-emulated':'mouse')+' chair dragged in '+title+' from '+initial.at+' to '+moved.at);
      const exported = await download(panel.getByRole('button',{name:'Export model',exact:true}));
      assert.equal(exported.suggestedFilename(),slug+'-edited.glb');
      const dst = path.join(output,slug+'.glb'), planPath=path.join(output,slug+'.json');
      await exported.saveAs(dst); await writeFile(planPath,JSON.stringify(plan));
      const glb = await readFile(dst);
      assert.equal(glb.toString('ascii',0,4),'glTF');
      const gltf = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
      assert(gltf.scenes[0].extras.credit && gltf.scenes[0].extras.license);
      assert(gltf.images.every(i=>i.bufferView!==undefined && !i.uri));
      if (slug === 'wine-store') {
        assert.deepEqual(plan.surfaceEdits[floor],{textureFrom:donor,tint:'#c9b28d'});
        function material(id) {
          const node = gltf.nodes.find(n=>n.name === 'place-surface-'+id || n.extras?.placeSurface === id);
          return gltf.materials[gltf.meshes[node.mesh].primitives[0].material].pbrMetallicRoughness;
        }
        const chosen = material(floor), reference = material(donor);
        assert.equal(chosen.baseColorTexture.index, reference.baseColorTexture.index);
        const linear = [0xc9,0xb2,0x8d].map(v=>((v/255+.055)/1.055)**2.4);
        assert(linear.every((v,i)=>Math.abs(v-chosen.baseColorFactor[i])<.001));
      }
      const report = execFileSync(process.env.BLENDER_BIN || 'blender',['-b','-t','2','--disable-autoexec','--python-exit-code','1','-P',fileURLToPath(new URL('test_edited_glb.py',import.meta.url)),'--',dst,planPath], {encoding:'utf8',timeout:120000});
      assert(report.includes('Blender round-trip passed'));
      console.log(report.split('\n').find(line=>line.includes('Blender round-trip passed')));

      await panel.locator('.place-edit-arrangements summary').click();
      await panel.locator('.place-edit-save input').fill('My room');
      await panel.locator('.place-edit-save button').click();
      await panel.getByText('Arrangement saved in this browser.',{exact:false}).waitFor({timeout:5000}).catch(async()=>{
        assert(await panel.locator('[data-arrangements] option').filter({hasText:'My room'}).count());
      });
      await press(mode('Scanned'));
      await press(mode('Restored'));
      assert(await panel.locator('[data-arrangements] option').filter({hasText:'My room'}).count());
      await page.route('**/stool.webp', async route => {
        missingThumb = true;
        await route.fulfill({status:404, body:''});
      });
      await page.goto('about:blank');
      await page.goto(href.href);
      const signInAgain = page.getByRole('button',{name:'Continue with Google'});
      await signInAgain.click();
      await enter.click({timeout:120000});
      if (!phone) {
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.pointerLockElement);
      }
      assert.equal(await mode('Scanned').getAttribute('aria-pressed'),'true');
      await press(mode('Restored'));
      await settle();
      if (!phone) {
        await press(panel.locator('[data-action="replay"]'));
        const replay = page.getByRole('dialog', {name:'Cleanup replay'});
        await replay.waitFor();
        const bounds = await replay.boundingBox();
        const outside = {x:viewport.width-16,y:16};
        assert(bounds && (outside.x > bounds.x+bounds.width || outside.y < bounds.y));
        await page.mouse.click(outside.x,outside.y);
        assert(await replay.isVisible());
        assert.equal(await page.evaluate(() => document.pointerLockElement), null);
        await replay.locator('[data-action="close"]').click();
        await settle();
      }
      const after = await download(panel.getByRole('button',{name:'Download edit plan'}));
      assert.deepEqual(JSON.parse(await readFile(await after.path(),'utf8')),plan,'the same edited layout survives reload');
      if (!phone && slug === 'wine-store') {
        let releaseImport;
        const wait = new Promise(resolve => {releaseImport = resolve;});
        await page.route('**/places-export.js', async route => {
          await wait;
          await route.fulfill({status:503,body:'unavailable'});
        });
        let downloads = 0;
        page.on('download', () => {downloads++;});
        const exportButton = panel.getByRole('button',{name:'Export model',exact:true});
        await press(exportButton);
        try {
          assert(await exportButton.isDisabled());
          assert.equal(await panel.locator('[data-export-status]').textContent(),'Preparing the textured room…');
        } finally { releaseImport(); }
        await panel.getByText('The model could not be exported.',{exact:false}).waitFor();
        assert.equal(downloads,0);
        assert(await exportButton.isEnabled());
      }
      await panel.locator('[data-kind="library"]').click();
      const missing = panel.locator('.place-gallery-item').filter({has:page.getByRole('button',{name:/Add .*stool to room/i})});
      await missing.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll('.place-gallery-item')).find(el => /stool/i.test(el.innerText))?.querySelector('img'));
      assert(missingThumb && await missing.getByRole('button',{name:/Add .*stool to room/i}).isVisible());
      if (!phone) {
        // Model an older saved arrangement whose furniture now obstructs the entry.
        // Only this browser fixture's draft changes. Drive the actual restore and canvas.
        await page.evaluate(() => {
          const {record} = window.__chicago4d;
          const key = Object.keys(localStorage).find(name => name.startsWith('chicago4d.place-draft.v1.'+record.slug+'.'));
          const draft = JSON.parse(localStorage.getItem(key));
          const chair = draft.placements[0];
          chair.at = [record.spawn.local_e,record.spawn.local_n];
          localStorage.setItem(key,JSON.stringify(draft));
        });
        await page.reload();
        await signInAgain.click();
        await enter.click({timeout:120000});
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.pointerLockElement);
        await press(mode('Restored'));
        await settle();
        await panel.getByText('The entry is blocked.',{exact:true}).waitFor();
        const exposed = {x:viewport.width-74,y:160};
        assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,exposed),'view');
        await page.mouse.click(exposed.x,exposed.y);
        assert.equal(await page.evaluate(() => document.pointerLockElement),null);
        assert.equal(await page.evaluate(() => document.body.hasAttribute('data-place-walking')),false);
      }
      assert.deepEqual(errors,[]);
      console.log((phone?'phone':'desktop')+' '+title+' four modes, reversible cleanup, library thumbnail and saved arrangement passed');
      await page.close();
    }
    await ctx.close();
  }
} finally { await rm(output,{recursive:true,force:true}); await browser.close(); await new Promise(resolve=>server.close(resolve)); }
