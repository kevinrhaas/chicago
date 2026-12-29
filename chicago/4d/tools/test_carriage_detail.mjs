// SPDX-License-Identifier: GPL-3.0-or-later
// T-4791. Measure the loaded iron at both detail levels. A single rear
// radius once put the wear band outside the whole front wheel.
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { applyCoachwork } = await import('../renderers/web/js/coachwork.js');
const read = path => readFile(new URL('../' + path, import.meta.url));
const { rows } = JSON.parse(await read('data/transport/driven/loops.json'));
const coaches = rows.filter(row => row.scene === '1904' && row.vehicle_finish);
assert(coaches.length >= 4);
assert.match(String(await read('renderers/web/js/driven-assembly-loader.js')), /wheelRadii_m:\s*row\.wheel_radii_m\s*,/);

const wheels = ['rear_left', 'rear_right', 'front_left', 'front_right'];
for (const light of [false,true]) {
  const file = light ? 'vehicle_file_light' : 'vehicle_file';
  const bytes = await read('renderers/web/' + coaches[0][file]);
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const original = new Map();
  scene.traverse(node => { if (node.isMesh) original.set(node, [node.geometry,node.material]); });
  for (const row of coaches) {
    assert.equal(row[file],coaches[0][file]);
    const work = applyCoachwork(scene, row.vehicle_finish, {
      wheelRadii_m: row.wheel_radii_m, weatherClearcoat: !light,
    });
    for (const [i,name] of wheels.entries()) {
      const wheel = scene.getObjectByName('vehicle_wheel_' + name);
      let tyres = 0;
      wheel.traverse(node => {
        if (!node.isMesh) return;
        const shader = { uniforms: {}, ...pickShader() };
        node.material.onBeforeCompile(shader);
        const { chiCoachFrame, chiCoachDust, chiCoachSeed } = shader.uniforms;
        const iron = node.material.name === 'blackened_iron';
        assert.equal(chiCoachDust.value.w, Number(iron));
        assert.equal(chiCoachSeed.value.w, row.wheel_radii_m[i]);
        if (!iron) return;
        tyres++;
        const pos = node.geometry.attributes.position;
        const p = new THREE.Vector3();
        let radius = 0, shoulder = 0;
        for (let v = 0; v < pos.count; v++) {
          p.fromBufferAttribute(pos,v).applyMatrix4(chiCoachFrame.value);
          radius = Math.max(radius,Math.hypot(p.y,p.z));
          shoulder = Math.max(shoulder,Math.abs(p.x));
        }
        assert(Math.abs(radius - chiCoachSeed.value.w) < .00001, name + ' wear reaches its own tyre');
        assert(Math.abs(shoulder - .0205) < .00001);
        assert(shader.fragmentShader.includes('abs( vChiCoachP.x )'));
      });
      assert.equal(tyres,1);
    }
    work.dispose();
    for (const [node,[geometry,material]] of original) {
      assert.equal(node.geometry,geometry);
      assert.equal(node.material,material);
    }
  }
  console.log(coaches.length,light ? 'mid' : 'near','coaches, each of four tyre radii and widths verified');
}

function pickShader() {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  return { vertexShader, fragmentShader };
}
