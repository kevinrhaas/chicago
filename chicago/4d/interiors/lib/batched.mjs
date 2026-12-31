// T-4066: an assembled interior (assemble.mjs) as three.js objects: ONE BatchedMesh PER
// MATERIAL CLASS, whose geometries are the class's parts, one per level. A class is one
// draw call (three submits a BatchedMesh as one multi-draw); a part is one entry of it,
// which `showLevels` hides whole, so a visitor on the first floor is not drawn the attic.
//
// three is handed in rather than imported, so this module needs no import map and the
// tests can give it the vendored build (renderers/web/vendor/three-0.185.1).

import { REPEAT_M } from './crosby-patterns.mjs';

const plainRepeat = 'diffuseColor.rgb *= texture(uRepeat, vRepeat).rgb;';
const tint = rgb => new Float32Array(rgb.map(x => x / 255));

// A slab is about 30 cm wide and the grout only a few mm. Compute coverage
// in joint coordinates so the edge stays smooth on oblique and distant floors.
function marbleFloor(shader, marble) {
  shader.uniforms.uStoneDark = { value: tint(marble.tile) };
  shader.uniforms.uStoneLight = { value: tint(marble.ivory) };
  shader.fragmentShader = 'uniform vec3 uStoneDark, uStoneLight;\n' + shader.fragmentShader;
  const diagonal = marble.cuts === 2;
  // T-4837. The china shares this plaster batch. Keep the sampled print
  // for lit.mjs when the glaze replaces the plaster grain with its mean.
  return `
  #define IP_PLASTER_PRINT
  vec3 ipPrint;
  {
    vec2 p = vRepeat.xy;
    vec2 grid = ${diagonal ? '2.0 * vec2(p.x + p.y, p.x - p.y)' : '4.0 * p'};
    vec2 cell = floor(grid);
    vec2 edge = abs(fract(grid + 0.5) - 0.5);
    vec2 width = max(fwidth(grid), vec2(0.001));
    float joint = min(edge.x, edge.y);
    float blur = 0.5 * max(width.x, width.y);
    ${marble.lozenge ? `
    float cut = edge.x + edge.y - 0.24;
    if (cut < 0.0) cell = floor(grid + 0.5);
    joint = cut < 0.0 ? -cut : min(joint, cut);
    float dark = 1.0 - smoothstep(-blur, blur, cut);` : `
    vec2 inside = smoothstep(vec2(0.0), width * 0.5, edge);
    float dark = mix(0.5, mod(cell.x + cell.y, 2.0), inside.x * inside.y);`}
    // Across each joint choose a new stone cut. Carry the unshifted
    // gradients through the reflection so adjacent slabs never smear.
    vec2 offset = fract(mat2(0.321, 0.731, 0.618, 0.437) * cell);
    vec2 flip = step(vec2(0.5), offset) * 2.0 - 1.0;
    bool slabFace = abs(vRepeat.z - ${marble.layer}.0) < 0.5;
    if (!slabFace) { flip = vec2(1.0); offset = vec2(0.0); }
    vec3 print = textureGrad(uRepeat, vec3(p * flip + offset, vRepeat.z), dFdx(p)*flip, dFdy(p)*flip).rgb;
    if (slabFace) {
      float density = 1.0 - print.r;
      float grout = 1.0 - smoothstep(0.0, 0.009 + blur, joint);
      vec3 slab = mix(uStoneLight * (1.0 - 0.34 * density), uStoneDark + 0.12 * density, dark);
      print = mix(slab, vec3(0.29, 0.25, 0.21), grout * 0.009 / (0.009 + blur));
      ipPolish = 0.36 + 0.35 * grout;
    }
    ipPrint = print;
    diffuseColor.rgb *= ipPrint;
  }`;
}

// Four 3-inch strips fill a 1-foot square. The source pine scan holds
// thirteen horizontal boards in two metres. Pick a strip inside one of
// them and turn the scan itself (colour, normal and roughness) with it.
function parquetFloor(shader, layer) {
  shader.fragmentShader = shader.fragmentShader.replace('vIMUv / uIMTile', 'ipBoardUV');
  return `
    vec2 ipBoardUV = vIMUv / uIMTile;
    vec3 ipWood = texture(uRepeat, vRepeat).rgb;
    if (abs(vRepeat.z - ${layer}.0) < 0.5) {
      vec2 block = floor(4.0 * vRepeat.xy);
      vec2 st = mod(block.x + block.y, 2.0) < 0.5 ? vRepeat.yx : vRepeat.xy;
      vec2 board = st * vec2(4.0, 16.0);
      vec2 pick = fract(mat2(0.413, 0.718, 0.739, 0.278) * floor(board));
      ipBoardUV = vec2(pick.x + 0.21 * fract(board.x),
                       (floor(pick.y * 13.0) + 0.65 * (fract(board.y) - 0.5)) / 13.0);
      ipWood *= 0.87 + 0.26 * pick.y;
      ipPolish = 0.68;
    }
    diffuseColor.rgb *= ipWood;`;
}

// The carpet's metre UVs are its position in plan. Draw a dark guard,
// a diamond braid and two gold lines at a fixed distance from the wall.
function fittedCarpet(shader, carpet) {
  const n = carpet.heights.length;
  shader.uniforms.uCarpetBounds = { value: new Float32Array(carpet.boxes) };
  shader.uniforms.uCarpetHeight = { value: new Float32Array(carpet.heights) };
  shader.uniforms.uCarpetDye = { value: tint(carpet.ground) };
  shader.uniforms.uCarpetGold = { value: tint(carpet.ochre) };
  shader.vertexShader = 'varying float vFloorY;\n' + shader.vertexShader
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n vFloorY = position.y;');
  shader.fragmentShader = `varying float vFloorY;
    uniform vec4 uCarpetBounds[${n}];
    uniform float uCarpetHeight[${n}];
    uniform vec3 uCarpetDye, uCarpetGold;
    ` + shader.fragmentShader;
  return `{
    vec3 pile = texture(uRepeat, vRepeat).rgb;
    vec2 p = vRepeat.xy * ${REPEAT_M};
    float aa = clamp(0.5 * length(fwidth(p)), 0.001, 0.08);
    if (abs(vRepeat.z - ${carpet.layer}.0) < 0.5) {
      for (int i = 0; i < ${n}; ++i) {
        vec4 b = uCarpetBounds[i];
        vec2 edge = min(p - b.xy, b.zw - p);
        float d = min(edge.x, edge.y);
        if (abs(vFloorY - uCarpetHeight[i]) > 0.02 || d < -0.001 || d > 0.32 + aa) continue;
        float along = max(edge.x, edge.y);
        float diamond = abs(fract(along / 0.17) - 0.5) * 0.17 + abs(d - 0.17);
        float lines = min(abs(abs(d - 0.17) - 0.102), abs(diamond - 0.056));
        float braid = 1.0 - smoothstep(0.006 - aa, 0.006 + aa, lines);
        vec3 border = mix(0.58 * uCarpetDye, uCarpetGold, braid);
        pile = mix(border, pile, smoothstep(0.30 - aa, 0.30 + aa, d));
        break;
      }
    }
    diffuseColor.rgb *= pile;
  }`;
}

/** A single repeat array for the building, shared across the tinted batches.
 * Compose with the scan patch so lit.mjs keeps both when it clones a material.
 * Only the building owns the variants. The shared material kit stays plain. */
export function patternMaterials(THREE, { size, depth, data, marble, parquet, carpet }, materialFor) {
  const texture = new THREE.DataArrayTexture(data, size, size, depth);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (marble) texture.anisotropy = 4; // oblique hotel floors, as for the underlying scans
  texture.needsUpdate = true;
  const variants = [];
  return {
    get(id, tinted) {
      const base = materialFor(id);
      if (!tinted) return base;
      const m = base.clone(), scan = base.interiorSurface;
      const stone = marble && id === 'lime_plaster';
      const wood = parquet && scan && id === 'pine_boards';
      const rug = carpet?.heights.length && id === 'textile';
      const finish = stone ? 'stone-' + marble.cuts + (marble.lozenge ? '-cut' : '')
        : wood ? 'wood' : rug ? 'rug-' + carpet.heights.length : '';
      const key = (scan?.key ?? '') + '+t4086-repeat' + (finish ? '+hotel-' + finish : '');
      const patch = shader => {
        scan?.patch(shader);
        // a printed face (parquet strips, a carpet, a stencil) keeps its boards whole: the lengths
        // a plain floor's boards are cut to (surfaces.mjs LENGTHS) would cross the print
        shader.fragmentShader = shader.fragmentShader.replace('if ( vIMLaid > 0.9 )', 'if ( vIMLaid > 0.9 && vRepeat.z < 0.5 )');
        const dye = stone ? marbleFloor(shader, marble) : wood ? parquetFloor(shader, parquet)
          : rug ? fittedCarpet(shader, carpet) : plainRepeat;
        if (wood || stone) {
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <map_fragment>', 'float ipPolish = 1.0;\n#include <map_fragment>')
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= ipPolish;');
        }
        shader.uniforms.uRepeat = { value: texture };
        shader.vertexShader = 'attribute float pattern; varying vec3 vRepeat;\n' + shader.vertexShader
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n vRepeat = vec3(uv / ' + REPEAT_M + ', pattern);');
        shader.fragmentShader = 'uniform highp sampler2DArray uRepeat; varying vec3 vRepeat;\n' + shader.fragmentShader
          .replace('#include <map_fragment>', '#include <map_fragment>\n' + dye);
      };
      m.interiorSurface = { ...scan, key, patch, scan };
      m.onBeforeCompile = patch;
      m.customProgramCacheKey = () => key;
      variants.push(m);
      return m;
    },
    dispose() { texture.dispose(); for (const m of variants) m.dispose(); },
  };
}

/**
 * @param {object} THREE      the three.js namespace
 * @param {object} mesh       assembleInterior's result
 * @param {(id: string, tinted: boolean) => object} materialFor  the material for a class id
 * @returns {object[]} the BatchedMeshes, in the mesh's class order
 */
export function toBatchedMeshes(THREE, mesh, materialFor) {
  return mesh.classes.map((c) => {
    const n = c.parts.length / 5;
    const batch = new THREE.BatchedMesh(n, c.position.length / 3, c.index.length, materialFor(c.material, !!c.color));
    if (c.color) batch.material.vertexColors = true;
    batch.name = `interior:${mesh.building}:${c.material}`;
    const levels = [];
    // addGeometry copies the current attributes and indices immediately.
    // Only the views change between parts. Reuse one upload geometry per
    // class, never a geometry the renderer will retain.
    const geo = new THREE.BufferGeometry();
    const view = (array, size, normalized = false) => new THREE.BufferAttribute(array, size, normalized);
    if (c.color) geo.setAttribute('color', view(c.color, 3, true));
    if (c.pattern) geo.setAttribute('pattern', view(c.pattern, 1));
    if (c.finish) geo.setAttribute('ipFinish', view(c.finish, 1));   // A4 (finish.mjs), read by lit.mjs
    geo.setAttribute('position', view(c.position, 3));
    geo.setAttribute('normal', view(c.normal, 3));
    geo.setAttribute('uv', view(c.uv, 2));
    geo.setIndex(view(c.index, 1));
    for (let k = 0; k < n; k++) {
      const offset = k * 5, level = c.parts[offset], vs = c.parts[offset + 1], vc = c.parts[offset + 2];
      const is = c.parts[offset + 3], ic = c.parts[offset + 4];
      for (const name in geo.attributes) {
        const attr = geo.attributes[name];
        attr.array = (name === 'ipFinish' ? c.finish : c[name]).subarray(vs * attr.itemSize, (vs + vc) * attr.itemSize);
        attr.count = vc;
      }
      geo.index.array = c.index.subarray(is, is + ic);
      geo.index.count = ic;
      const id = batch.addGeometry(geo);
      // T-4069: a by-room mesh (assemble.mjs `cells`) names each part's room, which showRooms reads
      levels.push({ level, instance: batch.addInstance(id), room: c.cells ? c.cells[k] : -1 });
    }
    geo.dispose();
    batch.userData.interior = { building: mesh.building, material: c.material, levels };
    return batch;
  });
}

/** Draw only the levels in `visible` (a Set of level indices). */
export function showLevels(batches, visible) {
  for (const b of batches) for (const { level, instance } of b.userData.interior.levels) b.setVisibleAt(instance, visible.has(level));
}

/**
 * T-4069: draw only the rooms in `visible` (a Set of room indices, cells.mjs visibleRooms) of a
 * by-room mesh; a part with no room (a by-level mesh) is drawn. Answers the entries drawn.
 */
export function showRooms(batches, visible) {
  let drawn = 0;
  for (const b of batches) {
    let any = false, was = false;
    // T-4086: a batch drawn by runs (drawRuns) costs a draw for each run of neighbouring parts in
    // view, not one a part: an opera house's twenty rooms seen from its parquet are a few runs
    const runs = !!b.userData.drawsRuns;
    for (const { room, instance } of b.userData.interior.levels) {
      const on = room < 0 || visible.has(room);
      if (b.getVisibleAt(instance) !== on) b.setVisibleAt(instance, on);
      if (on && (!runs || !was)) drawn++;
      if (on) any = true;
      was = on;
    }
    b.visible = any;
  }
  return drawn;
}

/**
 * T-4069: draw a by-room BatchedMesh's rooms in view as few draws as it can. Its parts lie one
 * after another in its index buffer, a level's rooms together (assemble.mjs), so the parts in
 * view that are neighbours in the buffer are drawn as one range: on a GL without multi-draw that
 * is one draw call for each run of neighbouring rooms in view rather than one for each room. Every
 * part's matrix is the identity, so a run drawn under its first part's id is drawn the same. The
 * order is the buffer's (no sort) and the rooms out of view are portal culling's (cells.mjs), so
 * three's per-part frustum test, which would break the runs, is off; the batch as a whole is still
 * frustum-culled. Reads three's own multi-draw lists (vendored three-0.185.1; a three without
 * them is left as it is, and tools/test_interiors_cells.mjs fails).
 */
export function drawRuns(batch) {
  const original = batch.onBeforeRender;
  batch.sortObjects = false;
  batch.perObjectFrustumCulled = false;
  batch.userData.drawsRuns = true;
  batch.onBeforeRender = function onBeforeRender(renderer, scene, camera, geometry, material, group) {
    original.call(this, renderer, scene, camera, geometry, material, group);
    coalesce(this, geometry);
  };
  return batch;
}
function coalesce(b, geometry) {
  const starts = b._multiDrawStarts, counts = b._multiDrawCounts, ids = b._indirectTexture?.image?.data;
  if (!starts || !counts || !ids || !Number.isInteger(b._multiDrawCount)) return;
  const bpe = geometry.getIndex()?.array.BYTES_PER_ELEMENT ?? 1;
  let k = 0;
  for (let i = 0; i < b._multiDrawCount; i++) {
    if (k > 0 && starts[k - 1] + counts[k - 1] * bpe === starts[i]) { counts[k - 1] += counts[i]; continue; }
    starts[k] = starts[i]; counts[k] = counts[i]; ids[k] = ids[i]; k++;
  }
  b._multiDrawCount = k;
}
