// SPDX-License-Identifier: GPL-3.0-or-later
// T-4838. Short displacement waves and paddle rings for the river canoes.
// Spread, contrast and lifetimes are estimates (L-1812-crossing-boats-3510,
// L-vessels-3612). Positions remain on the water after the boat has turned.
import * as THREE from 'three';

const clamp = x => Math.max(0, Math.min(1, x));
const life = 4, ringLife = 1.85;
export function canoeWake(group, terrain, hull, paddle, tip, light) {
  const step = light ? .19 : .115, sectors = light ? 14 : 24;
  const capacity = Math.ceil(life / step) + 2;
  const trail = Array.from({length:capacity}, () => ({}));
  const rings = Array.from({length:4}, () => ({time:-Infinity}));
  const rows = 2 * capacity + rings.length * (sectors + 1);
  const pos = new THREE.BufferAttribute(new Float32Array(rows * 4 * 3), 3);
  const rgba = new THREE.BufferAttribute(new Float32Array(rows * 4 * 4), 4);
  const normal = new THREE.BufferAttribute(new Float32Array(rows * 4 * 3), 3);
  const idx = new THREE.BufferAttribute(new Uint16Array(rows * 18), 1);
  for (let i=0; i<normal.count; ++i) normal.setXYZ(i,0,1,0);
  for (const a of [pos,rgba,idx]) a.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',pos);
  geo.setAttribute('normal',normal);
  geo.setAttribute('color',rgba);
  geo.setIndex(idx);
  const mat = new THREE.MeshLambertMaterial({
    vertexColors:true, transparent:true, depthWrite:false,
    side:THREE.DoubleSide, forceSinglePass:true,
  });
  const mesh = new THREE.Mesh(geo,mat);
  mesh.name = 'canoe-wake';
  mesh.visible = false;
  mesh.frustumCulled = false; // distance culled below, vertices already in world space
  mesh.raycast = () => {};
  group.add(mesh);

  let vertices = 0, indices = 0;
  // A dark trough beside a narrow glint. Taper each end of the strip to
  // nothing. Test the shore as well as depth, including low exposed mud.
  function row(x,z,nx,nz,w,alpha,join) {
    const wet = terrain.isWater ? terrain.isWater(x,-z) : terrain.surfaceHeight(x,-z) < 0;
    const a = wet ? alpha : 0, i = vertices;
    pos.setXYZ(i,   x-w*nx,   .008,z-w*nz);
    pos.setXYZ(i+1, x-w*.2*nx,.008,z-w*.2*nz);
    pos.setXYZ(i+2, x+w*.2*nx,.008,z+w*.2*nz);
    pos.setXYZ(i+3, x+w*nx,   .008,z+w*nz);
    rgba.setXYZW(i,   .01,.03,.04,0);
    rgba.setXYZW(i+1, .01,.03,.04,a*.94);
    rgba.setXYZW(i+2, .59,.73,.77,a);
    rgba.setXYZW(i+3, .48,.58,.62,0);
    if (join) {
      // Wind both flanks upward, including when backing down.
      const flip=(x-pos.getX(i-4))*nz > (z-pos.getZ(i-4))*nx;
      for (let j=i; j<i+3; ++j) {
        idx.setXYZ(indices, j-4,flip?j+1:j,flip?j:j+1);
        idx.setXYZ(indices+3,j-4,flip?j-3:j+1,flip?j+1:j-3);
        indices+=6;
      }
    }
    vertices+=4;
  }
  const grip = new THREE.Vector3(), end = new THREE.Vector3();
  let clock = 0, previousX, previousZ, count = 0, head = 0, nextRing = 0;
  let dipped = false, last = -Infinity, direction = 0;
  function update(dt, camera, p, drive) {
    if (!(dt>0)) return;
    clock += dt;
    const x=p.e, z=-p.n;
    const dx=x-previousX, dz=z-previousZ;
    previousX=x; previousZ=z;
    const reach = light ? 55 : 95;
    const fade = clamp(3 * (1-Math.hypot(camera.position.x-x,camera.position.z-z,camera.position.y)/reach));
    if (!fade || !Number.isFinite(dx) || Math.hypot(dx,dz)>1.5 || dt>.5) {
      count=0; dipped=false; last=-Infinity;
      for (const r of rings) r.time=-Infinity;
      mesh.visible=false;
      return;
    }
    const angle=p.bearing*Math.PI/180, fx=Math.sin(angle), fz=-Math.cos(angle);
    const u=(dx*fx+dz*fz)/dt;
    const moving=Math.abs(u)>.09;
    if (moving && clock-last>=step) {
      const sign=Math.sign(u), q=trail[head];
      head=(head+1)%capacity;
      count=Math.min(count+1,capacity);
      q.x=x+sign*fx*hull.length_m*.38;
      q.z=z+sign*fz*hull.length_m*.38;
      q.nx=-fz; q.nz=fx; q.time=clock;
      q.strength=clamp((Math.abs(u)-.09)/1.4);
      q.join=clock-last<.45 && direction===sign;
      last=clock; direction=sign;
    }
    // Put the ring where the shaft actually meets the river. The hull's
    // pitch and roll and the side of the stroke are already in this frame.
    let inWater=false;
    if (drive && moving) {
      paddle.updateWorldMatrix(true,false);
      grip.setFromMatrixPosition(paddle.matrixWorld);
      end.copy(tip).applyMatrix4(paddle.matrixWorld);
      inWater=grip.y>0 && end.y<=0;
      if (inWater && !dipped) {
        grip.lerp(end,grip.y/(grip.y-end.y));
        const r=rings[nextRing];
        r.x=grip.x; r.z=grip.z; r.time=clock;
        nextRing=(nextRing+1)%rings.length;
      }
    }
    dipped=inWater;
    vertices=indices=0;
    while (count && clock-trail[(head+capacity-count)%capacity].time>=life) --count;
    for (let side=-1; side<=1; side+=2) {
      for (let i=count; i>0; --i) {
        const q=trail[(head+capacity-i)%capacity], age=clock-q.time;
        const spread=side*(hull.beam_m*.245 + .33*age + .033*Math.sin(age*6+q.time*1.4));
        const amplitude=.53*fade*q.strength*clamp(age/.34)*(1-age/life);
        row(q.x+q.nx*spread,q.z+q.nz*spread,side*q.nx,side*q.nz,.082+.025*age,
          amplitude*(.81+.19*Math.sin(8*age+q.time*2.4)),i<count && q.join);
      }
    }
    for (const r of rings) {
      const age=clock-r.time;
      if (age>=ringLife) continue;
      const radius=.06+.55*age, level=.52*fade*(1-age/ringLife);
      for(let i=0; i<=sectors; ++i) {
        const a=2*Math.PI*i/sectors, c=Math.cos(a), s=Math.sin(a);
        row(r.x+radius*c,r.z+radius*s,c,s,.055+.025*age,level*(.75+.25*Math.cos(3*a+age)),i>0);
      }
    }
    mesh.visible=indices>0;
    if (mesh.visible) {
      geo.setDrawRange(0,indices);
      pos.needsUpdate=rgba.needsUpdate=idx.needsUpdate=true;
    }
  }
  return {update, dispose() {mesh.removeFromParent(); geo.dispose(); mat.dispose();}};
}
