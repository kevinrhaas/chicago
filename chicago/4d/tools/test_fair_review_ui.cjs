#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Serve chicago/4d after compiling pictures. Pass the source root URL.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function run() {
  const browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE || process.env.CHROMIUM,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  try {
    for(const [year,book,gap,stored] of [
      ['1893','marine_cafe/source-1893-52','grand_basin_south/overview','grand_basin_republic'],
      ['1933','house_of_tomorrow/source-1933-81','pageant_toilets_north/overview','hall_of_science_1933']
    ]) {
      const page=await browser.newPage({viewport:{width:year==='1893'?1280:390,height:800}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(new URL('tools/fair_photo_review.html?year='+year+'&view='+book,process.argv[2]).href,{waitUntil:'commit'});
      const loaded=()=>page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith(location.search.slice(6,10)+' · '),null,{timeout:240000});
      await loaded();
      assert.equal(await page.inputValue('#views'),book);
      assert.match(await page.getAttribute('#source','href'),/^https:\/\/(www.gutenberg.org|archive.org)\//);
      assert.equal(await page.isVisible('#reference'),true);
      assert.equal(await page.isEnabled('#mix'),false);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('summary');
      await page.selectOption('#assessment','Partially verified');
      await page.fill('#checks textarea:first-of-type >> nth=0','Review the eaves');
      const [dated,years,linked]=year==='1893'
        ? ['forestry_building/source-1893-forestry-roof','1894','state_virginia/source-1893-shepp-435']
        : ['pageant_grandstand/source-1933-keystone-pageant','1930–1940','science_bridge_1933/source-1933-keystone-science'];
      await page.selectOption('#views',dated);
      assert.ok((await page.textContent('#reference')).startsWith('Source dated '+years));
      await page.selectOption('#views',linked);
      assert.equal(await page.isVisible('#source'),true);
      assert.equal((await page.textContent('#reference')).startsWith('Source dated '),false);
      const [view,link] = year==='1893'
        ? ['grand_basin_north/source-1893-shepp-035','/page/35.jpg']
        : ['horticultural_1933/source-1933-teich-416852','/nby_teich/id/416852'];
      await page.selectOption('#views',view);
      assert.ok((await page.getAttribute('#source','href')).endsWith(link));
      if (year==='1933') {
        await page.selectOption('#views','hall_of_science_1933/source-1933-uic-1131');
        assert.ok((await page.textContent('#reference')).startsWith('Source dated 1932.'));
      }
      await page.selectOption('#filter','gap');
      await page.selectOption('#views',gap);
      assert.equal(await page.isVisible('#source'),false);
      assert.equal(await page.inputValue('#assessment'),'Unreviewed');
      await page.selectOption('#side','West');
      assert.ok(await page.evaluate(()=>document.querySelector('canvas').width>0));
      await page.fill('#search','no exact site by this name');
      assert.equal(await page.isVisible('#comparison'),false);
      await page.fill('#search','');
      await page.selectOption('#filter','plate');
      const match=await page.locator('#views option').evaluateAll((oo,id)=>oo.find(o=>o.value.startsWith(id+'/'))?.value,stored);
      assert.ok(match);
      await page.selectOption('#views',match);
      await loaded();
      assert.ok(await page.isVisible('#plate'));
      await page.selectOption('#filter','all');
      await page.selectOption('#views',book);
      assert.equal(await page.inputValue('#assessment'),'Partially verified');
      const [download]=await Promise.all([page.waitForEvent('download'),page.click('#save')]);
      const notes=JSON.parse(require('node:fs').readFileSync(await download.path()));
      assert.equal(notes.length,1);
      assert.equal(notes[0].observations.Height,'Review the eaves');
      assert.equal(notes[0].site,book.split('/')[0]);
      assert.deepEqual(errors,[]);
      console.log(year,await page.textContent('#scope'),'book, overview, plate and export pass');
      await page.close();
    }
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
