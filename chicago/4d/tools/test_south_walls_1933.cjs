// Exercise the real context shader, with uniform test lighting and no network.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {background_massing:background}=JSON.parse(fs.readFileSync(path.join(root,'data/context/1933.json')));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
    args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>m.type()==='error'?errors.push(m.text()):console.log(m.text()));
    await page.route('http://side.test/**',route=>{
      const rel=new URL(route.request().url()).pathname;
      if(rel==='/')return route.fulfill({contentType:'text/html',body:
        '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>'});
      if(rel==='/context/1933.json')return route.fulfill({json:{kind:'fair_neighborhood',fields:[],batches:[],
        background_massing:background}});
      return route.fulfill({path:path.join(root,'renderers/web',rel)});
    });
    await page.goto('http://side.test/');
    try {
      const shots=await page.evaluate(async capture=>{
        const T=await import('three');
        const {createContext}=await import('/js/context.js');
        const {createConfidenceView}=await import('/js/confidence.js');
        const {createRoughSurfaceLighting}=await import('/js/rough-surface-lighting.js');
        const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true});
        const lighting=createRoughSurfaceLighting();
        const W=720,H=432,shots={};
        renderer.setSize(W,H);
        const check=(ok,label)=>{if(!ok)throw Error(label)};
        const gl=renderer.getContext();
        for(const detail of ['full','light']) {
          lighting.set(detail==='light');
          const confidence=createConfidenceView({prepareMaterial:m=>lighting.prepare(m)});
          const city=await createContext({dataBase:location.href,sceneId:'1933',terrain:{surfaceHeight:()=>0},confidence,detail});
          const blocks=city.group.getObjectByName('context:fair:background-massing');
          const masses=city.doc.background_massing.masses;
          check(blocks.count===masses.length && city.census.meshes===1,'Unexpected batch split');
          const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,W/H,.1,800);
          scene.background=new T.Color(0x91b6db);
          scene.add(blocks,new T.HemisphereLight(0xdce7ff,0xd6c9c1,1.9));
          const sun=new T.DirectionalLight(0xffefd6,2.8);
          sun.position.set(-5,6,10);scene.add(sun);
          // Isolate one instance for measurements. Use the same geometry,
          // instanced attributes and shader as the complete inland batch.
          blocks.count=1; blocks.frustumCulled=false;
          const style=blocks.geometry.getAttribute('aStyle');
          for(const [kind,color] of [[0,'#a8674b'],[1,'#b8ae95'],[2,'#874c3c'],[3,'#9c5b47']]) {
            const index=masses.findIndex(m=>m.style===kind && m.color===color);
            check(index>=0,'Missing representative wall');
            check(style.getY(index)===(kind===1?1:0),'Brick and stone palettes');
            style.setXYZW(0,style.getX(index),style.getY(index),.3481,style.getW(index));
            style.needsUpdate=true;
            const tone = new T.Color(); blocks.getColorAt(index,tone); blocks.setColorAt(0,tone);
            blocks.instanceColor.needsUpdate=true;
            // T-4596: a store's front is its own +x face, so that one is turned to the camera.
            blocks.setMatrixAt(0,kind===2
              ? new T.Matrix4().compose(new T.Vector3(0,0,-4.5),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI/2),new T.Vector3(9,10.4,15.2))
              : new T.Matrix4().makeScale(15.2,kind===3?15.85:10.4,9).setPosition(0,0,-4.5));
            blocks.instanceMatrix.needsUpdate=true;
            for(const [view,a,b,c,y] of [['wall',0,4.2,13,4.2],['side',9,1.68,6.5,3],['near',0,2,4,2.25],['far',0,1.7,610,3]]) {
              camera.position.set(a,b,c); camera.lookAt(0,y,0); camera.updateMatrixWorld();
              renderer.render(scene,camera);
              check(renderer.info.render.calls===1,'More than one draw call');
              const pixels=new Uint8Array(W*H*4);
              gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
              if (capture) shots[detail+kind+view]=renderer.domElement.toDataURL();
              const at=(x,y)=>pixels[4*(x+W*y)];
              const red=(x,y)=>{
                const p=new T.Vector3(x,y,0).project(camera);
                return at(Math.floor((p.x+1)*W/2),Math.floor((p.y+1)*H/2));
              };
              if (view==='wall') {
                if (kind<2) {
                  check(red(0,1.8)-red(1.1,1.8)>54,'Missing lower sash');
                  check(red(0,5.1)-red(1.1,5.1)>54,'Missing upper sash');
                  check(red(1.1,3.57)-red(1.1,2.95)>50,'Missing lintel');
                  if(kind===0)check(red(0,.24)-red(6.32,.24)>45,'Floating door');
                } else if(kind===2) {
                  check(red(1.1,2.95)-red(1.1,1.8)>22,'Missing transom');
                  check(red(0,1.8)-red(1.1,1.8)>36,'Lost pier between shop fronts');
                } else check(red(1.1,1.8)-red(2.88,1.8)>48,'Missing industrial lights');
              }
              if (view==='near' && kind<2) {
                const field=new Set();
                for(let x=340;x<380;x++)for(let y=90;y<342;y++)field.add(at(x,y));
                check(field.size>24,'No masonry variation');
              }
              if (view==='side') {
                // At the left reveal the eye ray hits brick before the
                // sash while the middle of the same opening still reads.
                if(kind===0)check(red(1.27-.49,1.91)-red(1.27,1.91)>12,'Missing reveal');
              }
              if (view==='far') {
                const field=new Set();
                for(let x=355;x<365;x++)for(let y=215;y<219;y++)field.add(at(x,y));
                check(field.size<=3,'Distant masonry or glass shimmer');
              }
            }
          }
          console.log(detail,blocks.material.customProgramCacheKey().slice(0,32),masses.length,'masses, 4 wall profiles, 16 views, one draw each');
          city.dispose();
        }
        renderer.dispose();
        return shots;
      },!!process.env.FAIR_SHOTS);
      for (const [key,data] of Object.entries(shots)) fs.writeFileSync(path.join(process.env.FAIR_SHOTS,key+'.png'),Buffer.from(data.split(',')[1],'base64'));
    } finally {
      if(errors.length)throw Error(errors.join('\n'));
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
