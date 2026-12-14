const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),app=path.join(root,'renderers/web');
const patch=path.join(app,'js');
const doc=JSON.parse(fs.readFileSync(path.join(root,'data/context/1933.json')));
const rows=doc.fair_furnishings.filter(r=>['flag','us_flag','avenue_flag','banner'].includes(r[0]));
const homes=['bozo_1933','italian_pavilion','fort_dearborn_1933','heidelberg_1933','midway_games','ride_booths','midway_washrooms','lincoln_drive_booths','flying_turns_entrance','streets_paris','pageant_grandstand','states_building','foods_agriculture','dairy_exhibit','oriental_village_1933'];
const buildings=doc.fair_districts.flatMap(d=>d.buildings).filter(r=>homes.includes(r.id));
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
 const p=await browser.newPage();
 const errors=[];
 p.on('pageerror',x=>errors.push(x.message));
 p.on('console',m=>m.type()==='error'?errors.push(m.text()):console.log(m.text()));
 await p.route('http://flags.test/**',route=>{
  const rel=new URL(route.request().url()).pathname;
  if(rel==='/')return route.fulfill({body:'<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js"}}</script>',contentType:'text/html'});
  const file=path.join(patch,path.basename(rel));
  const code=fs.readFileSync(fs.existsSync(file)?file:app+rel,'utf8');
  return route.fulfill({body:code+(rel==='/js/fair-flags-1933.js'?'\nexport { wind };':''),contentType:'application/javascript'});
 });
 await p.goto('http://flags.test/');
 const result=await p.evaluate(async({rows,buildings})=>{
  const T=await import('three'), {createFairFlags,wind}=await import('/js/fair-flags-1933.js');
  const {setMotionChoice}=await import('/js/motion.js');
  const {setTownWind,advanceGust,syncGustUniform}=await import('/js/wind-gust.js');
  const {createConfidenceView}=await import('/js/confidence.js');
  const {furnishFair}=await import('/js/fair-furnishings.js');
  const {createFairDistricts}=await import('/js/fair-districts.js');
  const {PATTERNS}=await import('/js/flags.js');
  const verify=(ok,msg)=>{if(!ok)throw Error(msg)};
  verify(PATTERNS.us_flag_48_star.rows.join()==='8,8,8,8,8,8','48 stars');
  verify(PATTERNS.us_flag_15_star_15_stripe.stripes===15,'fort flag');
  const sink=[];
  const collector={street:(...a)=>sink.push(a)};
  furnishFair(rows,()=>0,null,'light','1893',collector);
  verify(!sink.length,'1893 retained existing cloth');
  const rend=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  rend.setSize(690,375); rend.setClearColor('#acd3e5');
  // Evaluate the production vertex function in a second, tiny feedback
  // context. This inspects positions on the GPU, including slanted hems.
  const gl=document.createElement('canvas').getContext('webgl2');
  function shader(kind,text) {
    const s=gl.createShader(kind);
    gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+text);
    gl.compileShader(s);verify(gl.getShaderParameter(s,gl.COMPILE_STATUS),gl.getShaderInfoLog(s));return s;
  }
  const prog=gl.createProgram();
  gl.attachShader(prog,shader(gl.VERTEX_SHADER,wind.replaceAll('attribute ','in ')+
    'in vec3 position;out vec3 result;void main(){result=position+fairCloth(cut.xy,chiTownGust(position),uFairPhase);gl_Position=vec4(result,1.);}'));
  gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,'out vec4 c;void main(){c=vec4(1.);}'));
  gl.transformFeedbackVaryings(prog,['result'],gl.SEPARATE_ATTRIBS);gl.linkProgram(prog);
  verify(gl.getProgramParameter(prog,gl.LINK_STATUS),gl.getProgramInfoLog(prog));
  function gpu(g,dir,t) {
    gl.useProgram(prog);
    for(const k of ['staff','cut','position','rail']){
      const attr=g.attributes[k], loc=gl.getAttribLocation(prog,k);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,attr.array,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,attr.itemSize,gl.FLOAT,false,0,0);
    }
    gl.uniform4f(gl.getUniformLocation(prog,'uTownWind'),dir,0,t?2:.15,1);
    gl.uniform1f(gl.getUniformLocation(prog,'uFairPhase'),t);
    gl.uniform1f(gl.getUniformLocation(prog,'uGustClock'),t);
    const read=new Float32Array(g.attributes.position.array.length);
    const buf=gl.createBuffer();
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,buf);
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,read.byteLength,gl.STREAM_READ);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buf);
    gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS,0,read.length/3);
    gl.endTransformFeedback();gl.disable(gl.RASTERIZER_DISCARD);
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,read);
    verify(gl.getError()===gl.NO_ERROR,'feedback');return read;
  }
  const data={};
  for(const tier of ['full','light']) {
   const confidence=createConfidenceView({});
   const flags=createFairFlags(confidence,tier);
   const selected=[['us_flag',-7,-3,10,0,null],['banner',-.8,-3,10,0,'#c73529'],['avenue_flag',6,-4,10,260,'#efb235']];
   const items=furnishFair(selected,()=>0,confidence,tier,'1933',flags);
   const cloth=flags.finish();
   verify(cloth.length===1,'one test tile');
   const geometry=cloth[0].geometry;
   const hi=gpu(geometry,1,7), low=gpu(geometry,1,0), reverse=gpu(geometry,-1,11);
   let anchored=0, tips=0;
   for(let i=0;i<hi.length;i+=3) {
    const u=geometry.attributes.cut.getX(i/3);
    if(!u) {
      for(let j=0;j<3;j++)verify(hi[i+j]===low[i+j]&&hi[i+j]===reverse[i+j]&&hi[i+j]===geometry.attributes.position.array[i+j],'fixed hoist');
      anchored++;
    }
    if(u===1&&Math.abs(hi[i]-low[i])+Math.abs(hi[i+1]-low[i+1])+Math.abs(hi[i+2]-low[i+2])>.01)tips++;
   }
   verify(tips===anchored&&anchored>10,'free hem motion');
   verify(hi[3*(tier==='full'?17:9)]>reverse[3*(tier==='full'?17:9)]+1,'reversed wind');
   const scene=new T.Scene();
   scene.add(...cloth,...items.meshes,new T.HemisphereLight('#ffffff','#fbf4e2',1.67));
   const light=new T.DirectionalLight('#fff0d7',2.1);light.position.set(-8,18,4);scene.add(light);
   const cam=new T.PerspectiveCamera(26,690/375,.1,100);cam.position.set(5,9,25);cam.lookAt(0,7,3);
   const draw=()=>{rend.render(scene,cam);return rend.domElement.toDataURL('image/png')};
   const tick=dt=>{advanceGust(dt);syncGustUniform();flags.update(dt)};
   setMotionChoice('full');setTownWind({mps:0,fromDeg:270});tick(.05);
   const calm=draw();setTownWind({mps:9,fromDeg:270});tick(.05);const windy=draw();
   verify(calm!==windy,'wind strength');
   tick(.05); const next=draw();verify(next!==windy,'travelling folds');
   tick(0);verify(draw()===next,'animation hold');
   setMotionChoice('reduce');tick(.05);verify(draw()===next,'reduced motion');
   setMotionChoice('full');tick(.05);verify(draw()!==next,'resumed');
   if(tier==='full')Object.assign(data,{calm,windy});
   const all=createFairFlags(null,tier);
   let count=0,street=0;
   const wrap={fly(...args){count++;all.fly(...args)},street(...args){street++;all.street(...args)}};
   furnishFair(rows,()=>0,null,tier,'1933',wrap);
   await createFairDistricts([{year:'1933',buildings}],()=>0,null,tier,wrap);
   const meshes=all.finish();
   // Sample the two regions that share the bottom quarter before upload.
   const atlas=meshes[0].material.map.image;
   const row=atlas.getContext('2d').getImageData(0,.875*atlas.height,atlas.width,1).data;
   const sample=x=>{const i=4*Math.floor(x*atlas.width);return row.subarray(i,i+4);};
   const [r,g]=sample(.58), [rr,gg]=sample(.93);
   verify(g>r*2&&rr>gg*2,'green hoist and red fly');
   verify(sample(.75)[1]>200&&sample(.715)[1]<80,'white cross on red shield');
   const stripe=sample(.42);
   verify(sample(.1).every((v,i)=>v===stripe[i]),'Pageant stripes clear of the tricolour');
   const triangles=meshes.reduce((n,m)=>n+m.geometry.index.count/3,0);
   verify(meshes.every(m=>m.geometry.attributes.position.array.every(Number.isFinite)),'finite batch');
   verify(count>12&&street===rows.length,'actual staff count');
   console.log(JSON.stringify({tier,anchored,tips,street,building:count,meshes:meshes.length,triangles}));
  }
  return data;
 },{rows,buildings});
 if(errors.length)throw Error(errors.join('\n'));
 if(process.env.OUTPUT_DIR)for(const [key,url] of Object.entries(result))fs.writeFileSync(path.join(process.env.OUTPUT_DIR,key+'.png'),Buffer.from(url.split(',')[1],'base64'));
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
