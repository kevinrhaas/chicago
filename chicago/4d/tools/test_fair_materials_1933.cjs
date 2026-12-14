/** A photographic layer must never leak into the next finish. Exercise
 * both raster sizes with the same assets used by the published walk. */
const {chromium}=require('playwright');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
   args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
  for(const memory of [4,8]) {
   const page=await browser.newPage();
   await page.route('http://fair.test/**',route=>{
    const rel=new URL(route.request().url()).pathname;
    if (rel==='/') return route.fulfill({contentType:'text/html',body:
     '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>'});
    const file=rel.startsWith('/data/textures/') ? path.join(root,'assets',rel.slice(6)) :
      path.join(root,'renderers/web',rel);
    return route.fulfill({path:file});
   });
   await page.goto('http://fair.test/');
   console.log(await page.evaluate(async memory=>{
    Object.defineProperty(navigator,'deviceMemory',{value:memory});
    const T=await import('three');
    const {applyFairFinish}=await import('/js/fair-materials-1933.js');
    const material=new T.MeshStandardMaterial(),geometry=new T.PlaneGeometry().toNonIndexed();
    geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(18).fill(1),3));
    applyFairFinish(geometry,material,'lido');
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    material.onBeforeCompile(shader);
    const ref=shader.uniforms.uFairSurfaces, fallback=ref.value;
    if (fallback.image.width!==128) throw Error('missing generated fallback');
    for(let i=0;ref.value===fallback&&i<300;i++)await new Promise(r=>setTimeout(r,100));
    const {width,height,depth,data}=ref.value.image;
    if(width!==(memory===4?256:512)||height!==width||depth!==10)throw Error('missing surface scans');
    // The two components of a periodic height gradient should average zero.
    // A stale canvas read returned the previous photo in the slope channels.
    const n=width*height;
    for(let k=0;k<depth;k++) {
     const mean=[0,0,0];
     for(let i=k*n;i<(k+1)*n;i++)for(let c=0;c<3;c++)mean[c]+=data[4*i+c]/n;
     if (mean.some(x=>Math.abs(x-128)>6))throw Error('biased layer '+k+': '+mean);
    }
    geometry.dispose();material.dispose();
    return {width,height,depth};
   },memory));
   await page.close();
  }
 } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
