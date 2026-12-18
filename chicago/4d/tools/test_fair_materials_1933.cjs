/** A photographic layer must never leak into the next finish. Exercise
 * both raster sizes with the same assets used by the published walk. */
const {chromium}=require('playwright');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const buildings=require('../data/context/1933.json').fair_districts.flatMap(d=>d.buildings)
  .filter(r=>['time_fortune_1933','firestone_1933'].includes(r.id));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
   args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try {
  for(const memory of [4,8]) {
   const page=await browser.newPage();
   const errors=[];
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('http://fair.test/**',route=>{
    const rel=new URL(route.request().url()).pathname;
    if (rel==='/') return route.fulfill({contentType:'text/html',body:
     '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>'});
    const file=rel.startsWith('/data/textures/') ? path.join(root,'assets',rel.slice(6)) :
      path.join(root,'renderers/web',rel);
    return route.fulfill({path:file});
   });
   await page.goto('http://fair.test/');
   console.log(await page.evaluate(async({memory,buildings})=>{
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
    if(width!==(memory===4?256:512)||height!==width||depth!==11)throw Error('missing surface scans');
    // The two components of a periodic height gradient should average zero.
    // A stale canvas read returned the previous photo in the slope channels.
    const n=width*height;
    for(let k=0;k<depth;k++) {
     const mean=[0,0,0];
     for(let i=k*n;i<(k+1)*n;i++)for(let c=0;c<3;c++)mean[c]+=data[4*i+c]/n;
     if (mean.some(x=>Math.abs(x-128)>6))throw Error('biased layer '+k+': '+mean);
    }
    // A faint second set of masonry joints used to run through the
    // scanned stone at eighth-tile intervals. Measure the opposing
    // vertical slopes on those lines, excluding the actual tile seam.
    function average(layer,channel,line,column=false) {
      let total=0;
      for(let i=0;i<width;i++) {
        const sample=column ? i*width+line : line*width+i;
        total+=data[4*(layer*n+sample)+channel];
      }
      return total/width;
    }
    const spacing=width/128;
    for(let y=width/8;y<width;y+=width/8) {
      if(Math.abs(average(2,2,y-spacing)-average(2,2,y+spacing))>10)
        throw Error('second masonry joint at '+y);
    }
    // The two sloping edges of a panel surround one 1.22 m boundary.
    for(const x of [0,width/2]) {
      const left=average(1,1,(x+width-1)%width,true);
      const right=average(1,1,x,true);
      if(left<=136||right>=120)throw Error('panel edges at '+x);
    }
    // A continuous wood sample has no full-width cracks between boards.
    for(let y=0;y<width;y++)
      if(Math.abs(average(3,0,y)-average(3,0,(y+1)%width))>40)
        throw Error('board seam embedded in the wood grain');
    // Hold the direct light fixed so the only changes in the frame come
    // from the fair lights. Read pixels in both directions across dusk.
    const {createConfidenceView}=await import('/js/confidence.js');
    const confidence=createConfidenceView({});
    const {createFairDistricts}=await import('/js/fair-districts.js');
    const {fairLampGlow,fairSearchlights,fairSpray,stepFountain}=await import('/js/fair-lighting-1933.js');
    const {setMotionChoice}=await import('/js/motion.js');
    const {gradeAt,publishDaylight}=await import('/js/time-of-day.js');
    const detail=memory===4?'light':'full',ground=()=>0;
    const renderer=new T.WebGLRenderer();
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1.6,.2,200);
    renderer.setSize(320,200);
    const gl=renderer.getContext();
    const pack=await createFairDistricts([{year:'1933',buildings}],ground,confidence,detail);
    for(const {piece} of pack.pieces)scene.add(piece);
    const beams=fairSearchlights(buildings,ground,confidence);
    const spray=fairSpray(buildings,ground,detail,confidence);
    const halo=fairLampGlow([['standard',1998,-3215,5]],ground,detail,confidence);
    scene.add(beams,spray,halo,new T.HemisphereLight(0xcbddea,0xab8364,.12));
    function frame(elevation){
      publishDaylight({grade:gradeAt(elevation)});
      renderer.render(scene,camera);
      const pixels=new Uint8Array(320*200*4);
      gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error');
      return pixels;
    }
    function changed(a,b){
      let n=0;
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>6)n++;
      return n;
    }
    camera.position.set(1977,1.65,3208);
    camera.lookAt(2010,7,3208);
    const day=frame(60),night=frame(-18);
    if(changed(day,night)<3000||changed(day,frame(60)))throw Error('window relighting');
    confidence.setHidden('reconstructed',true);
    if(changed(frame(60),frame(-18)))throw Error('light still visible over hidden buildings');
    confidence.setHidden('reconstructed',false);
    scene.remove(halo);
    if(changed(night,frame(-18))<20)throw Error('lamp halo');
    scene.add(halo);scene.remove(beams);
    if(changed(night,frame(-18))<50)throw Error('searchlight fan');
    camera.position.set(1981,2,3673);
    camera.lookAt(1991,5,3706);
    const play=frame(-18);
    setMotionChoice('reduce');stepFountain(.1);
    if(changed(play,frame(-18)))throw Error('water moved with reduced motion');
    setMotionChoice('full');
    for(let i=0;i<15;i++)stepFountain(.1);
    if(changed(play,frame(-18))<100)throw Error('fountain stopped');
    scene.remove(spray);
    const dry=frame(-18);
    scene.add(spray);
    if(changed(dry,frame(-18))<60)throw Error('missing spray');
    renderer.dispose();
    geometry.dispose();material.dispose();
    return {width,height,depth};
   },{memory,buildings}));
   if(errors.length)throw Error(errors.join('\n'));
   await page.close();
  }
 } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
