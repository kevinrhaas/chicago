// T-4486. Run from chicago/4d after circuit.mjs. Only the ground cells enter this fixture.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
const {chromium} = createRequire(import.meta.url)('playwright');
const circuit = JSON.parse(readFileSync(new URL('circuit.json',import.meta.url)));
const city = JSON.parse(readFileSync('data/context/1871.json'));
const deck = city.walk_decks.find(x => x.id==='state_street_bridge');
if (city.target_date!==circuit.date || circuit.date!=='1871-10-08') throw Error('Wrong date');
const server = createServer((req,res) => {
  try {
    const url = new URL(req.url,'http://localhost').pathname.slice(1);
    if (!url) {
      res.setHeader('Content-Type','text/html');
      return res.end('<!doctype html><script type=importmap>{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>');
    }
    const filename = path.resolve(url);
    if (!filename.startsWith(process.cwd()+'/')) throw Error(url);
    const mime = {'.js':'text/javascript','.jpg':'image/jpeg','.json':'application/json'};
    res.setHeader('Content-Type',mime[path.extname(url)] ?? 'application/octet-stream');
    res.end(readFileSync(filename));
  } catch (err) { console.error(err.message); res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0,'127.0.0.1',done));
const browser = await chromium.launch({executablePath:process.env.PW_EXECUTABLE, timeout:120000,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
  const page=await browser.newPage();
  page.on('console',m => {if (m.type()!=='warning') console.log(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?assets=/assets/');
  const results=await page.evaluate(async ({circuit,deck})=>{
    const T=await import('three');
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
    const {dressStreetSurfaces,STREET_DECAL_ORDER}=await import('/renderers/web/js/street-surfaces-1871.js');
    const {solarPosition,sunDirection}=await import('/renderers/web/js/world.js');
    const gust=await import('/renderers/web/js/wind-gust.js');
    const {createFlags}=await import('/renderers/web/js/flags.js');
    const check=(condition,msg)=>{if(!condition)throw Error(msg);};
    const flag={head:[0,0,6],foot:[0,0,0],radius_m:.07,fly_m:2,hoist_m:1,pattern:'us_flag_37_star'};
    const registry=new Map([['probe',{id:'probe',node:{userData:{flags:[flag]}}}]]);
    const cloth=createFlags({registry,buildings:{matrixOf:()=>new T.Matrix4()}});
    const holder=cloth.group.children[0], shader={uniforms:{},vertexShader:''};
    holder.children[0].material.onBeforeCompile(shader);
    const loader=new GLTFLoader(), src=[];
    for (const file of ['bridges','streets']) {
      const obj=(await loader.loadAsync('/data/context/1871/'+file+'.glb')).scene;
      obj.updateMatrixWorld(true);
      obj.traverse(o=>{
        if(!o.isMesh)return;
        const layer=o.userData.layer ?? o.parent.userData.layer;
        if(layer!=='bridges' && !(layer in STREET_DECAL_ORDER))return;
        const box=new T.Box3().setFromObject(o);
        const sites=circuit.results.filter(r=>box.distanceToPoint(new T.Vector3(r.trace[4].x,3.27,-r.trace[4].y))<30);
        if(sites.length)src.push({layer,geo:o.geometry.clone().applyMatrix4(o.matrixWorld),mat:o.material,sites});
      });
    }
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.toneMapping=T.ACESFilmicToneMapping;
    const gl=renderer.getContext(), W=32,H=32,columns=16,rows=17;
    renderer.setSize(W*columns,H*rows);renderer.autoClear=false;
    const scene=new T.Scene(), sky=new T.HemisphereLight(0xdfe8f0,0x898370), sun=new T.DirectionalLight(0xffefcf);
    scene.add(sky,sun);
    const output={date:circuit.date,renderer:gl.getParameter(gl.VERSION),samples:gl.getParameter(gl.SAMPLES),
      patch:[W,H],anisotropy:renderer.capabilities.getMaxAnisotropy(),results:[]};
    const round=x=>Number(x.toFixed(3));
    T.DefaultLoadingManager.onError=url=>{throw Error(url);};
    for(const tier of ['full','light']){
      const loaded=new Promise(resolve=>{T.DefaultLoadingManager.onLoad=resolve;});
      const meshes=src.map(({layer,geo,mat})=>{
        const m=new T.Mesh(geo,mat.clone());
        m.userData.layers=[layer];
        // city-context.js clones depth-writing plank floors away from the street decals.
        if(layer==='bridges' && mat.name==='1871_plank'){
          Object.assign(m.material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.DoubleSide});
        }
        return m;
      });
      dressStreetSurfaces(meshes,{detail:tier});
      new T.FileLoader().load('/data/context/1871/detail-rings.json');
      await loaded;
      scene.add(...meshes);
      const plank=meshes.find(m=>m.userData.layers[0]==='bridges' && m.material.name==='1871_plank');
      const probe={uniforms:{},vertexShader:'',fragmentShader:'#include <map_fragment>'};
      plank.material.onBeforeCompile(probe,renderer);
      const {uPhotoDetailOn,uPhotoDetail,uPhotoDetailStrength}=probe.uniforms;
      check(uPhotoDetailOn.value===1 && uPhotoDetail.value.image.width>0,'Missing wood photograph');
      console.log(tier,'loaded',meshes.length,'meshes, bridge strength',uPhotoDetailStrength.value);
      const full=tier==='full', width=full?1280:390, height=full?720:844, fov=full?60:68;
      const camera=new T.PerspectiveCamera(fov,width/height,.1,750);
      const left=(width-W)/2,top=Math.floor(.80*height)-H/2;
      camera.setViewOffset(width,height,left,top,W,H);
      for(const row of circuit.results.filter(r=>r.tier===tier)){
        const bridge=row.site==='state-bridge', [a,b]=deck.axis_endpoints;
        const [hour,minute]=row.hhmm.split(':').map(Number);
        const lit=!!row.oneMetreShadowEN;
        sky.intensity=lit?1.9:.48;sun.intensity=lit?2.2:0;
        const weather={mps:row.mps,fromDeg:row.windFrom};
        gust.setTownWind(weather);gust.setGustClock(0);cloth.setWind(weather);
        const fly=new T.Vector3(1,0,0).applyQuaternion(holder.quaternion);
        const align=fly.x*row.windShader[0]+fly.z*row.windShader[1];
        check(align>.99999,'Cloth heading differs from town wind');
        const wave=shader.uniforms.uFlagTime, start=wave.value;
        const first=row.trace[0],last=row.trace.at(-1);
        const side=Math.hypot(deck.pts[0][0]-a[0],deck.pts[0][1]-a[1])-.3;
        let count=0;
        const shots=[],edges=[],fixed=[],anchors=[],types=new Set();
        const ray=new T.Raycaster();
        const draw=(f,offset=0,omit=false)=>{
          const u=offset?b[0]-a[0]:last.x-first.x,v=offset?b[1]-a[1]:last.y-first.y;
          const d=Math.hypot(u,v),de=u/d,dn=v/d;
          const x=first.x+de*1.45*f/15+dn*offset;
          const y=first.y+dn*1.45*f/15-de*offset;
          camera.position.set(x,first.surface+1.65,-y);camera.lookAt(x+de,camera.position.y,-y-dn);
          camera.updateMatrixWorld(true);
          meshes.forEach((m,i)=>{m.visible=src[i].sites.includes(row) &&
            (bridge ? src[i].layer==='bridges' : src[i].layer!=='bridges') &&
            (!omit || m.material.name!=='1871_timber');});
          if(f===0||f===60||f===120){
            ray.setFromCamera(new T.Vector2(0,0),camera);
            const hits=ray.intersectObjects(meshes.filter(m=>m.visible),false)
              .filter(h=>Math.abs(h.point.y-first.surface)<.001).map(h=>h.object.material.name);
            check(hits.length>0,'No floor at '+row.site);
            if(offset && !omit)check(hits.includes('1871_plank') && hits.includes('1871_timber'),'No overlapping beam');
            if(!offset)hits.forEach(name=>types.add(name));
          }
          check(count<columns*rows,'Atlas full');
          renderer.setViewport(W*(count%columns),H*Math.floor(count/columns),W,H);
          renderer.render(scene,camera);
          return count++;
        };
        renderer.clear();
        for(let f=0;f<=120;f++){
          if(f){gust.advanceGust(1/15);cloth.update(1/15);}
          const pos=solarPosition({lat:41.8867,lon:-87.638,date:circuit.date,localMeanTime:hour+':'+(minute+f/900)});
          sun.position.copy(sunDirection(pos.azimuthDeg,pos.elevationDeg));
          if(f%60===0)fixed.push(draw(60));
          shots.push({frame:f,slot:draw(f)});
          if(f%60<=4 || f%60>=56){
            // Also align original sensor pixel centres to three fixed world points
            // in each short window. Only the sensor crop shifts, not the eye,
            // field of view, lens or distance travelled.
            const tick=f-Math.round(f/60)*60, focal=.5*height/Math.tan(fov*Math.PI/360);
            const slots=[];
            for(const [sideways,depth] of [[-.15,3.8],[0,4.6],[.15,5.4]]){
              const z=depth-1.45*tick/15;
              camera.setViewOffset(width,height,left+.5+focal*sideways/z,
                height/2+.5-H/2+focal*1.65/z,W,H);
              slots.push(draw(f));
              ray.setFromCamera(new T.Vector2(-1/W,1/H),camera);
              const hit=ray.intersectObjects(meshes.filter(m=>m.visible),false)
                .find(h=>Math.abs(h.point.y-first.surface)<.001);
              check(hit,'Lost road surface under point sample');
              const step=Math.round(f/60)*60*1.45/15+depth;
              const nx=(last.x-first.x)/11.6, ny=(last.y-first.y)/11.6;
              check(Math.hypot(hit.point.x-first.x-nx*step-ny*sideways,
                -hit.point.z-first.y-ny*step+nx*sideways)<.0001,'Anchor moved');
            }
            anchors.push({f,slots});
            camera.setViewOffset(width,height,left,top,W,H);
            if(bridge){
              // Centre the second eye in the overlap band. The precise bridge axis
              // is slightly skewed relative to the due-north street circuit.
              const u=b[0]-a[0],v=b[1]-a[1];
              const offset=((first.x-a[0])*v-(first.y-a[1])*u)/Math.hypot(u,v);
              for(const sign of [-1,1]){
                const off=sign*side-offset;
                edges.push([draw(f,off),draw(f,off,true)]);
              }
            }
          }
        }
        const pixels=new Uint8Array(W*H*columns*rows*4);
        gl.readPixels(0,0,W*columns,H*rows,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        const index=(k,x,y)=>((Math.floor(k/columns)*H+H-1-y)*W*columns+(k%columns)*W+x)*4;
        const sample=(k,x,y)=>pixels[index(k,x,y)+1];
        const delta=(k,l,x,y)=>{
          const i=index(k,x,y),j=index(l,x,y);
          return Math.max(...[0,1,2].map(c=>Math.abs(pixels[i+c]-pixels[j+c])));
        };
        const tracked=[];
        for(let i=1;i<anchors.length;i++)if(anchors[i].f===anchors[i-1].f+1){
          anchors[i].slots.forEach((k,j)=>tracked.push(delta(k,anchors[i-1].slots[j],W/2-1,H/2-1)));
        }
        const residual=[],held=[],edge=[];
        let lo=255,hi=0;
        for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
          const v=sample(fixed[0],x,y);lo=Math.min(lo,v);hi=Math.max(hi,v);
          for(const other of fixed.slice(1))held.push(delta(fixed[0],other,x,y));
          if(x>=10&&x<22)for(const [k,l] of edges)edge.push(delta(k,l,x,y));
          const depth=1.65*(height/2)/Math.tan(fov*Math.PI/360)/(top+y+.5-height/2);
          const ratio=depth/(depth+1.45/15);
          const px=(x+.5-W/2)*ratio+W/2-.5,py=(top+y+.5-height/2)*ratio+height/2-top-.5;
          const i=Math.floor(px),j=Math.floor(py),tx=px-i,ty=py-j;
          if(i<0||j<0||i>=W-1||j>=H-1)continue;
          for(let t=1;t<shots.length;t++){
            if(shots[t].frame!==shots[t-1].frame+1)continue;
            const a=shots[t-1].slot;
            const mix=r=>sample(a,i,r)*(1-tx)+sample(a,i+1,r)*tx;
            residual.push(Math.abs(sample(shots[t].slot,x,y)-mix(j)*(1-ty)-mix(j+1)*ty));
          }
        }
        const stats=arr=>{arr.sort((a,b)=>a-b);return {samples:arr.length,p95:round(arr[Math.floor(arr.length*.95)]),max:round(arr.at(-1))};};
        check(hi>lo && residual.length>0,'Flat or missing colour samples');
        check(held.length && tracked.length===48 && shots.length===121,'Incomplete sampling');
        check(wave.value>start,'Flag clock did not advance');
        if(bridge)check(edge.every(value=>value===0),'Beam visible through deck');
        const record={site:row.site,tier,hhmm:row.hhmm,materials:[...types],range:[lo,hi],flagAdvance:round(wave.value-start),
          windAlignment:round(align),fixedRGB:stats(held),movingGreen:stats(residual),trackedRGB:stats(tracked),...(bridge?{beamRGB:stats(edge)}:{})};
        output.results.push(record);console.log(JSON.stringify(record));
      }
      scene.remove(...meshes);
    }
    return output;
  },{circuit,deck});
  writeFileSync(new URL('surface.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
}finally{await browser.close();server.close();}
