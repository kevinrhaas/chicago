// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise both material hooks on the published elevations. The small
// generated finish also runs offline. test_fair_materials_1933.cjs covers
// replacement by the two scanned texture sizes.
const fs=require('node:fs'), path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
function district(year,...ids) {
  const doc=JSON.parse(fs.readFileSync(path.join(root,'data/context',year+'.json')));
  return {year,buildings:doc.fair_districts.flatMap(d=>d.buildings).filter(b=>ids.includes(b.id))};
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
    args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>m.type()==='error'?errors.push(m.text()):console.log(m.text()));
    await page.route('http://fair.test/**',route=>{
      const rel=new URL(route.request().url()).pathname;
      if(rel==='/')return route.fulfill({contentType:'text/html',body:
        '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>'});
      return route.fulfill({path:path.join(root,'renderers/web',rel)});
    });
    await page.goto('http://fair.test/');
    try {
      await page.evaluate(async districts=>{
        const T=await import('three');
        const {createFairDistricts}=await import('/js/fair-districts.js');
        const {finishFairSurfaces}=await import('/js/fair-materials-1893.js');
        const {createRoughSurfaceLighting}=await import('/js/rough-surface-lighting.js');
        const renderer=new T.WebGLRenderer(), lighting=createRoughSurfaceLighting();
        const target=new T.WebGLRenderTarget(192,128);
        renderer.setRenderTarget(target);
        window.Image=undefined;
        const check=(ok,label)=>{if(!ok)throw Error(label)};
        for(const {year,buildings} of districts) for(const tier of ['full','light']) {
          const early=year==='1893';
          const {pieces}=await createFairDistricts([{year,buildings}],()=>1.72,null,tier);
          const meshes=pieces.map(p=>p.piece);
          const scene=new T.Scene(), count=new Uint32Array(64);
          if(early) finishFairSurfaces(meshes);
          const material=meshes[0].material;
          lighting.set(tier==='light');
          lighting.prepare(material);
          let corners=0, bricks=0, litGlass=0;
          for(const mesh of meshes) {
            const a=mesh.geometry.attributes;
            const tags=early?a.aFairObject:a.aFairFinish;
            check(tags.count===a.position.count,'finish lost a face');
            check(mesh.material===material,'unexpected draw split');
            for(let i=0;i<tags.count;i++) {
              const value=tags.getX(i);
              if(early && a.uv.getX(i)<.875) check(value===0,'reclassified opening');
              if(early && value%8>=5) {
                check((value>>3)===[0,1,3,0,3,2][corners++%6],'misaligned glass');
              }
              count[early?value%8:value&15]++;
              if(!early && (value&15)===6) {
                if((value>>4)===15) bricks++;
                if((value>>4)===9) litGlass++;
              }
            }
            scene.add(mesh);
          }
          if(early) {
            check(count[1] && count[2] && count[3] && count[4],'metal, beam or post missing');
            // Each of 24 ribs bounds six glazed courses in Light or seven
            // in Full. The solid zinc shoulder above them has no glass.
            // T-4576 curved each Full bay into four quads between ribs.
            const quadsPerBay=tier==='light'?1:4;
            check(count[5]===24*(tier==='light'?6:7)*quadsPerBay*6,'dome lights: '+count[5]);
            check(count[6]>0,'greenhouse wings');
          } else {
            check(count[6]>0 && count[7]>0,'glass or metal missing');
            check(bricks>0,'painted glass blocks lost their finish');
            check(litGlass>0,'clear panes lost their window lighting');
          }
          const focus=buildings.find(b=>b.id===(early?'horticulture':'florida_tropical_house'));
          const ring=focus.parts[early?7:0].pts;
          const center=new T.Vector3(0,early?19:3,0);
          for(const [x,z] of ring) {center.x+=x/ring.length;center.z-=z/ring.length}
          const camera=new T.PerspectiveCamera(35,1.5,.3,600);
          camera.position.copy(center).add(new T.Vector3(early?105:28,early?6:3,0));
          camera.lookAt(center);
          scene.add(new T.HemisphereLight(0xffffff,0x998877,2.4));
          renderer.render(scene,camera);
          const pixels=new Uint8Array(target.width*target.height*4);
          renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
          let visible=0;
          for(let i=0;i<pixels.length;i+=4) if(pixels[i+1]>5)visible++;
          check(visible>500,year+' '+tier+' produced an empty render');
          console.log(year,tier,visible,'lit pixels');
          for(const mesh of meshes)mesh.geometry.dispose();
          material.dispose();
        }
        target.dispose();renderer.dispose();
      },[district('1893','horticulture','foreign_japan','foreign_germany'),
        district('1933','florida_tropical_house','fire_house_store','owens_illinois_glass','general_exhibits')]);
    } finally {
      if(errors.length)throw Error(errors.join('\n'));
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
