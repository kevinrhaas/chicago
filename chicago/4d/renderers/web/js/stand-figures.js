// SPDX-License-Identifier: GPL-3.0-or-later
// T-4568. One instanced cutout batch per grandstand. Only the close ring
// uses posed geometry, shared between all four venues. See bake_stand_audience.
import * as T from 'three';
import { ballStand, floridaStand, wingsStand, wildStand, journey, performanceAt } from './stand-audience.js';
import { bounceAt } from './ball-crowd-1871.js';

// Shoes, complexion, hair, hat, linen, lower garment, coat.
const colors = [
  '302624 d9a680 583828 aa8458 f6ebce 494352 334460',
  '291d18 935c40 201a19 554437 d5c6ad 373338 68423a',
  '302725 e7b992 66412a d6b882 bfc6c0 633545 88483e',
  '282426 c88765 31211d 413234 f0e1cf 424944 526051',
  '30271d b57950 372725 c6a76c cda497 403331 825835',
  '292525 e3ac8c 914f30 4b3430 c0c8d6 304855 42617b',
  '372925 844d35 271b17 e5c995 e4cdb8 493545 603852',
  '242220 d89b73 393337 373438 b9aea1 4c4a43 36383d',
  '32241f e5b895 67442b d6b778 c7c8b5 5c6357 8b927d',
  '31201f b67b59 2d2221 613933 beab90 52423e 704141',
  '322723 d59972 653e25 362d28 c7b8aa 48434a 9a8163',
  '312620 e7ba91 392c24 b8966c d3ddd4 4b5861 676476',
];
const frames=8, width=72, height=120, views=8;
const attribute=(n,size)=>new T.InstancedBufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage);
function texture(data,w,h,format=T.RGBAFormat) {
  const tex=new T.DataTexture(data,w,h,format);
  tex.needsUpdate=true;
  return tex;
}

// Yield between costumes and between banks during the initial scene load.
// A hidden tab may not receive another animation frame.
const pause=()=>globalThis.scheduler?.yield?.() ?? new Promise(done=>setTimeout(done,0));

export async function readPoses(buffer) {
  const bytes=new DataView(buffer);
  if(bytes.getUint32(0)!==0x53543034) throw Error('Expected ST04 stand poses');
  let offset=4;
  function word() { const x=bytes.getInt16(offset,true); offset+=2; return x; }
  const masks=new Uint8Array(width*height*frames*views*4);
  const poses=[];
  for(let d=0;d<4;d++) {
    await pause();
    const n=word(), count=word();
    const palm=()=>new T.Vector3(word()/1000,word()/1000,word()/1000);
    const lap=palm(), mouth=palm();
    const geom=new T.BufferGeometry(), coords=new Int32Array(n*3);
    let ptr=offset;
    let normal=offset+15*n*6;
    offset=normal+15*n*3;
    const index=new Uint16Array(count);
    for(let i=0;i<count;i++) index[i]=word();
    geom.setIndex(new T.BufferAttribute(index,1));
    const uv=new Float32Array(n*2);
    for(let i=0;i<n;i++) uv[i*2]=(bytes.getUint8(offset++)+.5)/8;
    geom.setAttribute('uv',new T.BufferAttribute(uv,2));
    const positions=[], normals=[];
    for(let f=0;f<15;f++) {
      const xyz=new Float32Array(n*3);
      for(let i=0;i<xyz.length;i++,ptr+=2) xyz[i]=(coords[i]+=bytes.getInt16(ptr,true))/1000;
      positions.push(new T.BufferAttribute(xyz,3));
      normals.push(new T.BufferAttribute(new Int8Array(buffer,normal,n*3),3,true));
      normal+=n*3;
    }
    geom.setAttribute('position',positions.shift());
    geom.setAttribute('normal',normals.shift());
    geom.morphAttributes={position:positions,normal:normals};
    poses.push({geom,lap,mouth});
    for(let f=0;f<frames;f++) for(let k=0;k<views;k++) {
      // Two dresses across, two down. Fits a 2048 texture.
      const row=(d>>1)*frames+f, column=(d%2)*views+k;
      for(let j=0;j<height;j++) {
        masks.set(new Uint8Array(buffer,offset,width),((row*height+j)*views*2+column)*width);
        offset+=width;
      }
    }
  }
  if(offset!==buffer.byteLength) throw Error('Unexpected stand pose size');
  const rgba=colors.flatMap(row=>(row+' 473429').split(' ').flatMap(c=>[parseInt(c.slice(0,2),16),parseInt(c.slice(2,4),16),parseInt(c.slice(4),16),255]));
  const palette=texture(new Uint8Array(rgba),8,colors.length);
  palette.colorSpace=T.SRGBColorSpace;
  return {poses,palette,atlas:texture(masks,2*views*width,2*frames*height,T.RedFormat)};
}

async function loadPoses() {
  const response=await fetch(new URL('./stand-poses.bin',import.meta.url));
  if(!response.ok) throw Error('Stand poses HTTP '+response.status);
  const data=await response.arrayBuffer();
  if(new Uint8Array(data)[0]!==31) return readPoses(data);
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return readPoses(await new Response(stream).arrayBuffer());
}

// A card and a body use opposite halves of the same screen-door test.
// Both have depth writes, fog and scene lighting. No transparency sorting.
function material(pack,card) {
  const mat=new T.MeshLambertMaterial({map:card?pack.atlas:pack.palette});
  mat.customProgramCacheKey=()=>card?'stand-cutout':'stand-body';
  const time={value:0}, cheer={value:new T.Vector2(-1,0)};
  mat.userData.time=time;
  mat.userData.cheer=cheer;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=time;
    shader.uniforms.cheer=cheer;
    shader.uniforms.clothes={value:pack.palette};
    shader.vertexShader=(card?'attribute vec3 party; uniform float elapsed; uniform vec2 cheer;\n':'')
      +'attribute vec4 audience; varying vec2 vSeat;\n'+shader.vertexShader
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        vSeat = audience.xy;
        ${card?`
        vec3 delta = cameraPosition - instanceMatrix[3].xyz;
        vSeat.x = max(vSeat.x, smoothstep(970.,1170.,length(delta)));
        float angle = atan(delta.x,delta.z);
        float viewIndex = mod(floor((angle-audience.z)*1.27323954+.5),8.);
        float row = mod(audience.w, 8.);
        float outfit = floor(audience.w / 8.);
        // Shared turns and reactions extend all the way to the back row.
        float beat = mod(elapsed + party.x * 23., 23.);
        float bob = 0.;
        if (row < .5) {
          if (party.y != 0. && beat > 3.6 && beat < 8.4) row = party.y < 0. ? 6. : 7.;
          float t = cheer.x - .60 * (party.z-.30)/.70;
          if (party.z >= .3 && t>0. && t<cheer.y)
            bob=.075*(.70+.30*party.z)*abs(sin(5.3407*t))*(1.-t/cheer.y);
        }
        vMapUv = (uv+vec2(viewIndex+8.*mod(outfit,2.),row+8.*floor(outfit/2.)))/16.;
        float sn = sin(angle), cs = cos(angle);
        mat3 facing = mat3(cs,0.,-sn, 0.,1.,0., sn,0.,cs);
        `:'vMapUv.y = audience.y;'}`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        ${card?'transformed = facing * transformed; transformed.y += bob;':''}`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        ${card?'objectNormal = facing * objectNormal;':''}`);
    shader.fragmentShader='varying vec2 vSeat; uniform sampler2D clothes;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float dotNoise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if (dotNoise ${card?'<':'>='} vSeat.x) discard;
        ${card?`
          float mask = floor(texture2D(map,vMapUv).r * 255. + .5);
          if (mask < .5) discard;
          diffuseColor.rgb *= texture2D(clothes,vec2((floor(mask/16.)+.5)/8.,vSeat.y)).rgb
                             * (.28+mod(mask,16.)*.08);
        `:'diffuseColor *= texture2D(map,vMapUv);'}`);
  };
  return mat;
}

const clamp=x=>Math.min(1,Math.max(0,x));
const matrix=new T.Matrix4(), hand=new T.Vector3();
const paletteOf=p=>(p.palette+.5)/colors.length;
function batch(group,geometry,mat,count) {
  const mesh=new T.InstancedMesh(geometry,mat,count);
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.geometry.setAttribute('audience',attribute(count,4));
  group.add(mesh);
  return mesh;
}
function upload(mesh) {
  mesh.visible=mesh.count>0;
  if(!mesh.visible) return;
  mesh.instanceMatrix.needsUpdate=true;
  mesh.geometry.attributes.audience.needsUpdate=true;
  if(mesh.morphTexture) mesh.morphTexture.needsUpdate=true;
}

export function gesture(p,clock) {
  const beat=(clock+p.phase*23)%23;
  const chat=p.side && beat>3 && beat<9 ? Math.min(1,beat-3,9-beat) : 0;
  const reply=.85+.12*Math.sin(beat*3+(p.id-p.party)*Math.PI);
  const turn=chat*reply;
  const sip=(clock+p.seed*34)%34;
  const lift=p.snack<.23?clamp(Math.min(sip-13,17-sip))*(1-chat):0;
  return {turn,lift};
}

function bodies(group,pack,limit) {
  const mat=material(pack,false);
  const weights=new Float32Array(14), actor={morphTargetInfluences:weights};
  const figures=pack.poses.map(({geom})=>{
    const mesh=batch(group,geom,mat,limit);
    mesh.setMorphAt(0,actor); // Allocate the full texture before resetting count.
    return mesh;
  });
  const cup=batch(group,new T.CylinderGeometry(.045,.035,.11,9),new T.MeshLambertMaterial({color:0xded3ad}),limit);
  const bun=batch(group,new T.SphereGeometry(.057,8,6),new T.MeshLambertMaterial({color:0xc98b46}),limit);
  const all=[...figures,cup,bun];
  function draw(p,moving,amount,clock,bounce,attention=0,look=0) {
    const mesh=figures[p.dress], index=mesh.count++;
    const {yaw,pos}=moving??p;
    const {turn,lift:sip}=gesture(p,clock);
    const lift=sip*(1-attention);
    weights.fill(0);
    if(moving) {
      const r=moving.rise*3, f=Math.floor(r), frac=r-f;
      if(f) weights[2+f]=(1-frac)*(1-moving.walk);
      if(f<3) weights[3+f]=frac*(1-moving.walk);
      const w=((moving.cycle%1+1)%1)*8, j=Math.floor(w);
      weights[6+j]=moving.walk*(1-(w-j));
      weights[6+(j+1)%8]=moving.walk*(w-j);
    } else {
      weights[p.side>0?1:0]=turn*(1-attention);
      weights[look>0?1:0]+=Math.abs(look)*attention;
      weights[2]=lift;
    }
    mesh.setMorphAt(index,actor);
    const sway=moving?0:.013*Math.sin(clock*1.6+p.seed*53);
    matrix.makeRotationY(yaw+sway).multiplyScalar(p.scale);
    matrix.elements[15]=1;
    matrix.setPosition(pos[0],pos[1]+bounce,pos[2]);
    mesh.setMatrixAt(index,matrix);
    mesh.geometry.attributes.audience.setXYZW(index,amount,paletteOf(p),0,0);
    if(!moving && p.snack<.23 && amount>.65) {
      const {lap,mouth}=pack.poses[p.dress], prop=p.snack<.14?cup:bun;
      hand.lerpVectors(lap,mouth,lift).applyMatrix4(matrix);
      matrix.makeRotationY(yaw).multiply(tilt.makeRotationX(-lift*.58)).setPosition(hand);
      prop.setMatrixAt(prop.count++,matrix);
    }
  }
  const tilt=new T.Matrix4();
  return {draw,begin(){for(const m of all)m.count=0;},end(){all.forEach(upload);}};
}

function cards(group,pack,stand) {
  const mesh=batch(group,new T.PlaneGeometry(48/36,80/36),material(pack,true),stand.seats.length);
  const attr=mesh.geometry.attributes.audience;
  function place(p,m) {
    const {pos:[x,y,z],yaw}=m??p;
    const frame=!m?0:m.walk>.45?2+Math.floor(((m.cycle%1+1)%1)*4):m.rise>.32?1:0;
    const depth=.23*p.scale;
    matrix.makeScale(p.scale,p.scale,p.scale);
    matrix.setPosition(x+Math.sin(yaw)*depth,y+21/36*p.scale,z+Math.cos(yaw)*depth);
    mesh.setMatrixAt(p.slot,matrix);
    attr.setXYZW(p.slot,1-(m?.opacity??1),paletteOf(p),yaw,p.dress*frames+frame);
  }
  const parties=attribute(stand.seats.length,3);
  mesh.geometry.setAttribute('party',parties);
  stand.seats.forEach((p,i)=>{
    p.slot=i;
    parties.setXYZ(i,p.phase,p.side,p.seed);
    place(p);
  });
  return {mesh,place,attr};
}

function prefix(seats,rank) {
  let lo=0, hi=seats.length;
  while(lo<hi) {
    const mid=(lo+hi)>>>1;
    if(seats[mid].rank<rank) lo=mid+1;
    else hi=mid;
  }
  return lo;
}

function section(group,pack,stand) {
  const {mesh,attr,place}=cards(group,pack,stand);
  const {seats,travel}=stand;
  const center=new T.Vector3(...seats[Math.floor(seats.length/2)].pos);
  let previous=[],key='',elapsed=0,show=null;
  function update(eye,dt,date,hhmm,ball) {
    const next=date+' '+hhmm;
    if(next!==key || stand.name==='ball') {
      if(next!==key) elapsed=0;
      key=next;
      show=performanceAt(stand.name,date,hhmm,ball);
    }
    elapsed+=dt;
    mesh.visible=!!show && center.distanceToSquared(eye)<1400**2;
    if(!mesh.visible) return 0;
    // Time moves continuously even when the displayed local minute is
    // held. Stay within this entry/exit window until the clock is changed.
    const seconds=show.seconds+(show.exiting?-elapsed:elapsed);
    const span=(show.window-travel)/show.share;
    mesh.count=prefix(seats,Math.min(show.share,seconds/span));
    for(const p of previous) { place(p); p.moving=null; }
    previous=[];
    // Only the travelling tail can have changed. The thousands already
    // seated cost no per-frame animation work and no matrix uploads.
    const first=prefix(seats,(seconds-travel)/span);
    for(let i=first;i<mesh.count;i++) {
      const p=seats[i], age=seconds-p.rank*span-p.delay;
      if(age>=p.duration+1.5) continue;
      p.moving=journey(p,age,show.exiting);
      place(p,p.moving);
      previous.push(p);
    }
    if(first<mesh.count || mesh.instanceMatrix.version===0 || mesh.userData.wasMoving) {
      mesh.instanceMatrix.needsUpdate=true;
      attr.needsUpdate=true;
    }
    mesh.userData.wasMoving=first<mesh.count;
    return mesh.count;
  }
  return {stand,mesh,attr,update};
}

const limits={full:160,balanced:96,light:48};

export function standRenderer(pack,stands,ball) {
  const group=new T.Group();
  group.name='Grandstand audiences';
  const body=bodies(group,pack,limits.full);
  const sections=stands.map(s=>section(group,pack,s));
  const near=new Map();
  let clock=0, refresh=0, lastCount=-1, lastLimit=0;
  const stats={occupied:0,bodies:0,walking:0};
  function update(eye,dt,date,hhmm,detail='full',shown=true,reduced=false) {
    group.visible=shown;
    if(!shown) return;
    if(reduced) dt=0;
    clock+=dt;
    refresh-=dt;
    let count=0;
    for(const s of sections) count+=s.update(eye,dt,date,hhmm,ball);
    stats.occupied=count;
    const limit=limits[detail]??limits.full;
    if(refresh<=0 || count!==lastCount || limit!==lastLimit || eye.distanceToSquared(lastEye)>1) {
      refresh=.25;
      lastEye.copy(eye);
      lastLimit=limit;
      lastCount=count;
      const candidates=[];
      for(const s of sections) if(s.mesh.visible) {
        for(let i=0;i<s.mesh.count;i++) {
          const p=s.stand.seats[i], [x,y,z]=(p.moving??p).pos;
          const d=(x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2;
          if(d<(p.moving?58:26)**2) candidates.push({s,p,d:d*(near.has(p)?.84:1)});
        }
      }
      candidates.sort((a,b)=>a.d-b.d);
      for(const record of near.values()) record.wanted=false;
      for(let i=0;i<Math.min(limit,candidates.length);i++) {
        const {s,p}=candidates[i], record=near.get(p);
        if(record) record.wanted=true;
        else if(near.size<limits.full) near.set(p,{s,p,wanted:true,amount:0});
      }
    }
    const cheer=!reduced?ball?.cheer():null;
    const since=cheer?performance.now()-cheer.at:0;
    for(const s of sections) {
      const {time,cheer:reaction}=s.mesh.material.userData;
      time.value=clock;
      reaction.value.set(since/1000,cheer?.s??0);
    }
    body.begin();
    stats.walking=0;
    for(const [p,r] of near) {
      const {s}=r, visible=s.mesh.visible && p.slot<s.mesh.count;
      const step=dt>0?Math.min(1,dt*3):1;
      r.amount=visible?clamp(r.amount+(r.wanted?step:-step)):0;
      const opacity=p.moving?.opacity??1;
      const mask=1-(1-r.amount)*opacity;
      if(s.attr.getX(p.slot)!==mask) {
        s.attr.setX(p.slot,mask);
        s.attr.needsUpdate=true;
      }
      if(!r.amount) {near.delete(p);continue;}
      if(p.moving) stats.walking++;
      // A chosen spectator stays seated. Blend the two baked turns in
      // place of chatting with a neighbor or lifting a cup to the mouth.
      const performance=r.actor?.conversation;
      if(performance || r.attention) {
        performance?.advance(dt);
        const listening=!reduced && !p.moving && performance?.active;
        const side=Math.cos(p.yaw)*(eye.x-p.pos[0])-Math.sin(p.yaw)*(eye.z-p.pos[2]);
        const gain=1-Math.exp(-7*dt);
        const head=Math.max(-.9,Math.min(.9,side*.85));
        r.look=(r.look??0)*(1-gain)+head*gain;
        r.attention=reduced?0:(r.attention??0)*(1-gain)+(listening?gain:0);
        if(!listening && r.attention<.002) r.attention=0;
      }
      const bounce=cheer && !p.moving ? bounceAt(p.seed,since,cheer.s) : 0;
      body.draw(p,p.moving,r.amount*opacity,clock,bounce,r.attention,r.look);
    }
    body.end();
    stats.bodies=near.size;
  }
  const lastEye=new T.Vector3(Infinity,0,0);
  // T-4836. Keep identity stable across menu refreshes. The close
  // ring owns the proxy, never a body or a pick target for every seat.
  function nearby(e,n,radius,eyeY,limit=Infinity) {
    const out=[];
    if(!group.visible) return out;
    for(const [p,r] of near) {
      const [x,y,z]=p.pos;
      const distance=Math.hypot(x-e,z+n,y+.75-eyeY);
      if(!(distance<=radius)) continue;
      const {s}=r;
      if(!s.mesh.visible || p.slot>=s.mesh.count || p.moving || r.amount<.5) continue;
      if(!r.actor) {
        const id='spectator:'+s.stand.name+':'+p.id;
        // Same four RIDER_DRESSES and order as bake_stand_audience.
        const sex=p.dress===1 || p.dress===2?'f':'m';
        r.actor={id,extraId:'extra:'+sex+':'+id,e:x,n:-z,headY:y+.75,seated:true,standSeat:true,
          root:{matrixWorld:new T.Matrix4().makeTranslation(x,y,z)},
          get disposed() {
            return !group.visible || near.get(p)!==r || !s.mesh.visible || p.slot>=s.mesh.count || !!p.moving || r.amount<.5;
          }};
      }
      out.push({actor:r.actor,distance});
      if(out.length>=limit) break;
    }
    return out.sort((a,b)=>a.distance-b.distance);
  }
  function dispose() {
    near.clear();
    group.removeFromParent();
    const materials=new Set();
    for(const mesh of group.children) {
      mesh.dispose();
      mesh.geometry.dispose();
      materials.add(mesh.material);
    }
    for(const mat of materials) mat.dispose();
    pack.atlas.dispose();
    pack.palette.dispose();
  }
  return {group,sections,stats,update,dispose,nearby};
}

export async function createStandAudience({city,ball,ground,scene}) {
  const pack=await loadPoses();
  const stands=[];
  if(city.wildWestAudience) stands.push(await wildStand(ground,pause));
  if(ball) stands.push(ballStand(ball.doc,ground));
  const service=city.fairTransit?.services.find(s=>s.showTime!=null);
  if(service) stands.push(floridaStand(service.showDatum));
  const wings=city.doc.fair_districts?.flatMap(d=>d.buildings).find(r=>r.id==='pageant_grandstand');
  if(wings) stands.push(wingsStand(wings,ground));
  await pause();
  const result=standRenderer(pack,stands,ball);
  scene.add(result.group);
  if(city.wildWestAudience) city.wildWestAudience.dedicated=true;
  return result;
}
