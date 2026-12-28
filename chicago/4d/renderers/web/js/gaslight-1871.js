// T-4679. Optional 1871 Ultra experiment (?gaslight=1). A fixed world grid of
// lamp lists, not one Three light per lamp. Only the city's detailed solid
// fronts receive this spill. Existing ground pools and figure lighting remain.
// Radius, intensity and falloff are presentation choices, not measured gas output.
import * as THREE from 'three';

const CELL = 8, SIDE = 16, REACH = 9, LIMIT = 6;
const STRIDE = LIMIT * 4;

// A light belongs to EVERY cell intersecting its disc. The camera follows the
// grid in whole cells, so a static facade never changes its list as we walk.
// Six is the measured maximum overlap in street_furniture/1871.json.
export function fillGasCells(data, positions, x0, z0) {
  data.fill(0);
  for (let k = 0; k < positions.length; k += 3) {
    const x = positions[k], y = positions[k + 1], z = positions[k + 2];
    if (y < -1000) continue; // street-furniture.js hides a burnt lamp's halo
    const a = x - x0, b = z - z0;
    if (a < -REACH || a > SIDE * CELL + REACH || b < -REACH || b > SIDE * CELL + REACH) continue;
    const endX = Math.min(SIDE - 1, Math.floor((a + REACH) / CELL));
    const endZ = Math.min(SIDE - 1, Math.floor((b + REACH) / CELL));
    for (let j = Math.max(0, Math.floor((b - REACH) / CELL)); j <= endZ; ++j) {
      for (let i = Math.max(0, Math.floor((a - REACH) / CELL)); i <= endX; ++i) {
        const dx = Math.max(0, i * CELL - a, a - (i + 1) * CELL);
        const dz = Math.max(0, j * CELL - b, b - (j + 1) * CELL);
        if (dx * dx + dz * dz >= REACH * REACH) continue;
        const start = (j * SIDE + i) * STRIDE;
        for (let n = start; n < start + STRIDE; n += 4) {
          if (data[n + 3]) continue;
          data[n] = x; data[n + 1] = y; data[n + 2] = z; data[n + 3] = 1;
          break;
        }
      }
    }
  }
}

const GAS = `
uniform highp sampler2D uGasCells;
uniform vec2 uGasOrigin;
uniform vec3 uGasFlux;
vec3 gasIrradiance(vec3 p, vec3 n) {
  float fade = 1.0 - smoothstep(40.0, 52.0, distance(p.xz, cameraPosition.xz));
  if (uGasFlux.r <= 0.0 || fade <= 0.0) return vec3(0.0);
  ivec2 cell = ivec2(floor((p.xz - uGasOrigin) / ${CELL}.0));
  if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, ivec2(${SIDE})))) return vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < ${LIMIT}; ++i) {
    vec4 lamp = texelFetch(uGasCells, ivec2(cell.x * ${LIMIT} + i, cell.y), 0);
    if (lamp.w < 0.5) break;
    vec3 d = lamp.xyz - p;
    float d2 = max(dot(d,d), 0.001);
    float fall = max(0.0, 1.0 - d2 / ${REACH * REACH}.0);
    sum += max(0.0, dot(n, d) * inversesqrt(d2)) * fall * fall / (1.0 + d2);
  }
  return uGasFlux * (sum * fade);
}`;

export function createGaslight() {
  // 24 KiB, one sampler. Only upload on movement across a cell or a fire change.
  const data = new Float32Array(SIDE * SIDE * STRIDE);
  const cells = new THREE.DataTexture(data, SIDE * LIMIT, SIDE, THREE.RGBAFormat, THREE.FloatType);
  const origin = new THREE.Vector2(), flux = new THREE.Vector3();
  const uniforms = { uGasOrigin: { value: origin }, uGasFlux: { value: flux }, uGasCells: { value: cells } };
  const patched = new WeakSet();
  let previous = null, revision = -1;
  function prepare(group) {
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!m?.isMeshStandardMaterial || m.transparent || patched.has(m) ||
            !/^(parts|front:)/.test(m.userData.cityWeather)) continue;
        patched.add(m);
        const prior = m.onBeforeCompile, key = m.customProgramCacheKey();
        m.onBeforeCompile = function (shader, renderer) {
          prior.call(this, shader, renderer);
          if (!shader.fragmentShader.includes('float cwGlass =')) return;
          Object.assign(shader.uniforms, uniforms);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\n' + GAS)
            .replace('#include <aomap_fragment>', `
              #include <aomap_fragment>
              #ifndef CHICAGO_GHOST_PASS
                reflectedLight.directDiffuse += (1.0 - cwGlass) * BRDF_Lambert(diffuseColor.rgb)
                  * gasIrradiance(vCwP, inverseTransformDirection(normal, viewMatrix));
              #endif`);
        };
        m.customProgramCacheKey = () => key + '|gaslight-1871-v1';
        m.needsUpdate = true;
      }
    });
  }
  function update(furniture, eye, active) {
    const source = furniture.gasSource;
    if (!active || !source || !furniture.group.visible || !furniture.stats.nightLit) {
      flux.setScalar(0);
      return;
    }
    flux.fromArray(source.colour).multiplyScalar(4 * furniture.stats.nightLit);
    const x = (Math.floor(eye.x / CELL) - SIDE / 2) * CELL;
    const z = (Math.floor(eye.z / CELL) - SIDE / 2) * CELL;
    if (previous === source && revision === source.revision && x === origin.x && z === origin.y) return;
    origin.set(x, z);
    fillGasCells(data, source.positions, x, z);
    cells.needsUpdate = true;
    previous = source;
    revision = source.revision;
  }
  return { prepare, update, dispose: () => cells.dispose() };
}
