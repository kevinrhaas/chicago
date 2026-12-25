// T-4573. Street lamps on the South Side's main streets, July 1933: State, Michigan,
// Indiana, South Park, Cottage Grove, 31st, 35th and Cermak. By day a steel pole with an
// upswept bracket and a pendant globe over the roadway; from dusk each has a glow and a
// pool of light on the street, and lights the people who pass under it.
//
// No source for the lamp type on these streets in 1933 was found in this pass, so the
// fixture, its height, the spacing and every position are reconstructed
// (liberty L-1933-south-night-4573; docs/RESEARCH/worlds-fairs/1933/SOUTH-FABRIC.md).
// One instanced draw for the posts and globes near the eye (T-4609: a post is 17 cm wide, under a
// quarter of a pixel past their reach), one for all the light.
import * as T from 'three';
import { ReachField } from './reach-1933.js';

export const LAMP_STREETS = new Set(['South State Street', 'South Michigan Avenue', 'South Indiana Avenue',
  'South Park Avenue', 'South Cottage Grove Avenue', 'East 31st Street', 'East 35th Street',
  'Cermak Road (East 22nd Street)']);
export const SPACING_M = 44;      // along the street, alternating sides
const KERB_M = 5.5;               // from the centreline: just behind the kerb
const HEAD_M = 7.3, REACH_M = 1.7; // the globe's height and its reach over the roadway
const REACH = { light: 380, full: 620 }; // how far a post is drawn

export const record = {
  id: 'south_lamps_1933', label: 'South Side street lamps', confidence: 'reconstructed',
  liberty: 'L-1933-south-night-4573', source_ids: ['usgs_jackson_park_quadrangle_1929'],
  note: 'Electric street lamps on the main streets, lit from dusk. The streets are the survey’s; the lamp type, height, spacing and every position are reconstructed. No record of these streets’ lamps in 1933 was found.',
};

/** Where the lamps stand: [e, n, bearing toward the roadway in degrees]. */
export function lampSites(doc) {
  const rows = doc.batches?.find((b) => b.id === 'streets')?.rows ?? [];
  const others = (name) => rows.filter((r) => r[5] !== name);
  const near = (list, e, n, limit) => list.some(([a, b, c, d]) => {
    const L2 = (c - a) ** 2 + (d - b) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((e - a) * (c - a) + (n - b) * (d - b)) / L2));
    return Math.hypot(e - a - t * (c - a), n - b - t * (d - b)) < limit;
  });
  const sites = [];
  for (const name of LAMP_STREETS) {
    const cross = others(name);
    let k = 0, carry = SPACING_M / 2;
    for (const [e0, n0, e1, n1] of rows.filter((r) => r[5] === name)) {
      const L = Math.hypot(e1 - e0, n1 - n0);
      if (!(L > 1)) continue;
      const u = (e1 - e0) / L, v = (n1 - n0) / L;
      let s = carry;
      for (; s < L; s += SPACING_M, k++) {
        const side = k % 2 ? 1 : -1;
        const e = e0 + u * s + v * side * KERB_M, n = n0 + v * s - u * side * KERB_M;
        // Not in the mouth of a cross street.
        // ...nor inside a bend of its own street's roadway.
        if (near(cross, e, n, 9.5) || near(rows, e, n, KERB_M - .15)) continue;
        sites.push([+e.toFixed(2), +n.toFixed(2), Math.atan2(-v * side, u * side) * 180 / Math.PI]);
      }
      carry = s - L;
    }
  }
  return sites;
}

// A tube along a path of points, `sides` round; the last ring is capped by its neighbour part.
function tube(p, c, path, radii, sides, colour) {
  const ring = (i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const d = new T.Vector3().subVectors(b, a).normalize();
    const x = new T.Vector3(0, 0, 1), y = new T.Vector3().crossVectors(d, x).normalize();
    const out = [];
    for (let k = 0; k < sides; k++) {
      const t = k / sides * Math.PI * 2;
      out.push(new T.Vector3().copy(path[i]).addScaledVector(x, Math.cos(t) * radii[i]).addScaledVector(y, Math.sin(t) * radii[i]));
    }
    return out;
  };
  let prev = ring(0);
  for (let i = 1; i < path.length; i++) {
    const next = ring(i);
    for (let k = 0; k < sides; k++) {
      const a = prev[k], b = prev[(k + 1) % sides], d = next[k], e = next[(k + 1) % sides];
      for (const q of [a, b, e, a, e, d]) { p.push(q.x, q.y, q.z); c.push(...colour); }
    }
    prev = next;
  }
}

function lampGeometry(light) {
  const p = [], c = [];
  const iron = [.052, .066, .058], glass = [.86, .83, .72], cap = [.04, .045, .042];
  const round = light ? 5 : 8;
  // The pole: a wider base, then a slender taper.
  if (light) tube(p, c, [new T.Vector3(0, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, HEAD_M - .2, 0)], [.14, .085, .06], round, iron);
  else tube(p, c, [new T.Vector3(0, 0, 0), new T.Vector3(0, .9, 0), new T.Vector3(0, 1.05, 0), new T.Vector3(0, HEAD_M - .2, 0)],
    [.15, .13, .085, .06], round, iron);
  // The bracket: an upswept arc out over the roadway (+x), then down to the lamp.
  const arc = [];
  const steps = light ? 3 : 4;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps * Math.PI / 2;
    arc.push(new T.Vector3(REACH_M * Math.sin(t), HEAD_M - .9 + 1.25 * Math.sin(t), 0));
  }
  tube(p, c, arc, arc.map(() => .032), light ? 3 : 4, iron);
  // The hood and the globe under it: a lathe about the vertical through the arm's end.
  const top = HEAD_M + .35, profile = light
    ? [[.0, .0], [.2, -.12], [.21, -.34], [.0, -.52]]
    : [[.0, .0], [.21, -.12], [.23, -.22], [.19, -.37], [.1, -.48], [.0, -.52]];
  const lathe = light ? 6 : 10;
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
    const colour = y0 > -.13 ? cap : glass;
    for (let k = 0; k < lathe; k++) {
      const a = k / lathe * Math.PI * 2, b = (k + 1) / lathe * Math.PI * 2;
      const at = (r, y, t) => [REACH_M + r * Math.cos(t), top + y, r * Math.sin(t)];
      const A = at(r0, y0, a), B = at(r0, y0, b), D = at(r1, y1, a), E = at(r1, y1, b);
      if (r0 > 0) { p.push(...A, ...B, ...E); c.push(...colour, ...colour, ...colour); }
      if (r1 > 0) { p.push(...A, ...E, ...D); c.push(...colour, ...colour, ...colour); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setAttribute('_confidence', new T.Float32BufferAttribute(new Float32Array(p.length / 3).fill(1), 1));
  g.computeVertexNormals();
  return g;
}

function glow(sites, ground, light, night) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
    -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  geo.setAttribute('_confidence', new T.Float32BufferAttribute(new Float32Array(8).fill(1), 1));
  // The same halo-and-pool the fair's walk lamps use (fair-lighting-1933.js fairLampGlow):
  // the halo faces the eye, the pool lies on the street, both hidden by walls and by day.
  const material = new T.ShaderMaterial({
    uniforms: { uNight: night.uSouthNight, uGain: night.uSouthGain, uReach: { value: light ? 420 : 900 } },
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    vertexShader: `
      uniform float uReach;
      varying vec4 vGlow;
      void main(){
        #include <begin_vertex>
        vec4 centre=instanceMatrix[3];
        float distanceM=length(cameraPosition-centre.xyz);
        float fade=1.-smoothstep(.7*uReach,uReach,distanceM);
        if(position.z<.5) {
          centre.xz+=position.xy*instanceMatrix[0].x;
          centre.y+=.11;
        } else centre.y+=instanceMatrix[1].y;
        vec4 view=modelViewMatrix*centre;
        if(position.z>.5) {
          // Before the globe, and no smaller than a point of light from far off.
          view.xy+=position.xy*instanceMatrix[2].z*(1.+.006*distanceM);
          view.z+=.5;
        }
        gl_Position=projectionMatrix*view;
        vGlow=vec4(position.xy,position.z,fade);
      }`,
    fragmentShader: `
      uniform float uNight,uGain;
      varying vec4 vGlow;
      void main(){
        #include <clipping_planes_fragment>
        float r=dot(vGlow.xy,vGlow.xy);
        if(r>1.) discard;
        float amount=vGlow.z>.5 ? .26*exp(-4.*r)+.9*exp(-40.*r) : .46*pow(1.-r,2.);
        gl_FragColor=vec4(1.,.78,.45,min(1.,amount*vGlow.w*uNight*uGain));
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new T.InstancedMesh(geo, material, sites.length);
  mesh.name = 'context:fair:south-lamps:light';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.visible = false;
  const m = new T.Matrix4();
  sites.forEach(([e, n, bearing], i) => {
    const t = bearing * Math.PI / 180, he = e + Math.sin(t) * REACH_M, hn = n + Math.cos(t) * REACH_M;
    m.makeScale(13, HEAD_M - .1, 2.6);
    m.setPosition(he, ground(he, hn), -hn);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

export function southLamps(doc, ground, confidence, detail, field = new ReachField('context:fair:south-lamps:reach')) {
  const sites = lampSites(doc);
  const pieces = [];
  if (!sites.length) return { pieces, sites };
  const light = detail === 'light';
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .1 });
  confidence?.patch(material);
  const geo = lampGeometry(light);
  const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pos = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  const matrices = new Float32Array(sites.length * 16);
  sites.forEach(([e, n, bearing], i) => {
    // The unit lamp's arm runs along +x; turn it to the roadway.
    q.setFromAxisAngle(up, (90 - bearing) * Math.PI / 180);
    m.compose(pos.set(e, ground(e, n) - .03, -n), q, one).toArray(matrices, i * 16);
  });
  const posts = field.add(geo, material, matrices, null, sites.map(() => light ? REACH.light : REACH.full));
  posts.name = 'context:fair:south-lamps:posts';
  pieces.push({ mesh: posts, record });
  // The light itself needs the scene's clock, which a headless check does not have.
  if (typeof document !== 'undefined') {
    const night = { uSouthNight: { value: 0 }, uSouthGain: { value: 1 } };
    const lit = glow(sites, ground, light, night);
    confidence?.patch(lit.material);
    pieces.push({ mesh: lit, record });
    Promise.all([import('./south-walls-1933.js'), import('./time-of-day.js'), import('./figure-light.js')])
      .then(([walls, { onDaylight }, { addFigureLamps }]) => {
        lit.material.uniforms.uNight = walls.uniforms.uSouthNight;
        lit.material.uniforms.uGain = walls.uniforms.uSouthGain;
        const off = onDaylight(() => { lit.visible = walls.uniforms.uSouthNight.value > 0; });
        lit.visible = walls.uniforms.uSouthNight.value > 0;
        const unlamp = addFigureLamps(sites.map(([e, n, bearing]) => {
          const t = bearing * Math.PI / 180;
          return { x: e + Math.sin(t) * REACH_M, z: -(n + Math.cos(t) * REACH_M), colour: [1, .78, .45], s: 1.25 };
        }));
        lit.material.addEventListener('dispose', () => { off(); unlamp(); });
      }).catch((error) => console.warn('south lamps: the night hook did not load', error));
  }
  return { pieces, sites };
}
