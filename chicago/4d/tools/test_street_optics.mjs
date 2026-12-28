// SPDX-License-Identifier: GPL-3.0-or-later
// T-4696/4697. Exercise the placement path with the live renderer's record type.
import assert from 'node:assert/strict';
import * as T from '../renderers/web/vendor/three-0.185.1/three.module.js';
import { CityPlacement } from '../renderers/web/js/city-footprints-1871.js';
import { createStreetOptics, probeField } from '../renderers/web/js/street-optics.js';

const front = (face, north, material = face, bearing = 0) =>
  new CityPlacement({ face }, { material }, 0, north, 100, 6, 12, 0, bearing);
const city = (...rows) => ({ footprintsNear: () => rows, rowValue: r => r.face });
const sun = new T.Vector3(0,0.4,-1).normalize();
const brick = front('brick',-18), stone = front('stone',-18);
const centre = (c, dir = sun) => probeField(c, 0, 0, dir).slice((16*32+16)*4,(16*32+16)*4+2);
const red = centre(city(brick)), pale = centre(city(stone));
assert.ok(red[0] > 0 && red[0] === red[1]);
assert.ok(pale[0] === 0 && pale[1] === red[1], 'same geometry only changes color');
assert.equal(centre(city(brick,front('stone',-8)))[0],0,'intervening masonry blocks the brick');
assert.equal(centre(city(front('brick',-18,'timber')))[0],0,'frame buildings never acquire brick from a row override');
assert.equal(centre(city(brick),new T.Vector3(0,0.4,1))[0],0,'sun behind the wall');
assert.equal(centre(city(front('brick',0)))[1],0,'no light at an interior sample');
// T-4703. A diagonal sample can point toward the sun even when the wall
// it reaches is backlit. A dark wall still screens a sunlit one behind it.
const east = new T.Vector3(1, 0.25, 0).normalize();
const oblique = new T.Vector3(1, 0.25, 0.1).normalize();
const backlit = front('brick', -12);
assert.equal(centre(city(backlit),east)[1],0,'sun along the wall');
assert.equal(centre(city(backlit),oblique)[0],0,'oblique sun behind a broad wall');
const rotated = front('brick', -12, 'brick', 30);
assert.ok(centre(city(rotated),oblique)[0] > 0,'turning the facade into the light');
const behind = front('brick', -24, 'brick', 30);
assert.ok(centre(city(behind),oblique)[0] > 0,'rear facade receives sun');
assert.equal(centre(city(backlit,behind),oblique)[1],0,'dark wall blocks a sunlit facade');
const side = new CityPlacement({}, {material:'brick'}, -13,-8,8,22,12,0,0);
assert.ok(centre(city(side),oblique)[0] > 0,'sunlit side of a short building');
const block = city(brick,front('stone',8,'stone',21));
const cur = probeField(block,0,0,sun), shifted = probeField(block,8,0,sun);
for (let y=0; y<32; y++) for (let x=0; x<28; x++) {
  const i=4*(y*32+x);
  assert.deepEqual(cur.slice(i+16,i+20), shifted.slice(i,i+4),'shared probe is anchored to the town');
}

const camera = new T.PerspectiveCamera(), streetSun = new T.DirectionalLight();
streetSun.position.copy(sun);
const look = { block, streetSun, daylight:1, air:new T.FogExp2(0xcabbab, 0.001) };
for (const [brickBounce,sunHaze] of [[true,false],[false,true],[true,true]]) {
  const study = createStreetOptics(T, { brickBounce,sunHaze });
  const u = study.uniforms;
  const source = study.shader('uniform sampler2D tFrame; vec3 display = toSRGB(lin);');
  assert.equal(source.includes('uProbes'),brickBounce);
  assert.equal(source.includes('uAirDensity'),sunHaze);
  assert.equal(study.bytes,brickBounce ? 4096 : 0);
  camera.position.set(0,0,0); camera.updateMatrixWorld();
  study.update(camera,look);
  assert.equal(u.uDay.value,1);
  if (sunHaze) assert.equal(u.uAirDensity.value,look.air.density);
  if (brickBounce) {
    const map=u.uProbes.value;
    const version=map.version;
    assert.deepEqual(map.image.data,cur);
    study.update(camera,look);
    assert.equal(map.version,version);
    camera.position.x=8; camera.updateMatrixWorld(); study.update(camera,look);
    assert.deepEqual(map.image.data,shifted);
    study.release();
    study.update(camera,look);
    assert.equal(map.version,version+2,'release and resume reuploads the map');
  }
  study.update(camera,null);
  assert.equal(u.uDay.value,0,'confidence and baseline');
  study.update(camera,{ ...look, daylight:0 });
  assert.equal(u.uDay.value,0,'night');
  study.release();
}
console.log('street optics: face incidence, orientation, visibility, map stability, variants, night, release and reset passed');

// Plan-only check on the reconstructed block of Lake Street west of Clark.
// No runtime detail overrides, historic tint, or single-parcel claims here.
const { readFile } = await import('node:fs/promises');
const json = async name => JSON.parse(await readFile(new URL('../data/context/' + name + '.json', import.meta.url), 'utf8'));
const plan = await json('1871'), kit = await json('1871/kit');
const templates = new Map(kit.templates.map(t => [t.id, t]));
const local = plan.buildings.filter(r => Math.abs(r.e - 520) < 100 && Math.abs(r.n + 112) < 100)
  .map(r => new CityPlacement(r,templates.get(r.kit),r.e,r.n,r.width_m,r.depth_m,r.eave_m,r.base_m,r.bearing_deg,r.id));
const field = probeField({ footprintsNear: () => local, rowValue: (r,k) => r[k] },520,-112,new T.Vector3(0,0.6,0.8));
const warm = field.filter((x,i) => i % 4 === 0 && x > 0).length;
assert.ok(warm > 0 && warm < 1024);
console.log('Lake Street plan, 1871: ' + local.length + ' nearby buildings, ' + warm + '/1024 samples with brick tint');
