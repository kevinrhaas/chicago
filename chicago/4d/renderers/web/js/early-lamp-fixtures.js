// SPDX-License-Identifier: GPL-3.0-or-later
// T-4854. The luminous centres of the first two towns' night lights.
// One small mesh per fitting. Sizes and the appearance of the metalwork
// are estimates (L-night-lights-3332, L-night-lights-3333).
import * as THREE from 'three';

const up = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const iron = [0.022, 0.014, 0.009], brass = [0.27, 0.093, 0.024], rim = [0.57, 0.25, 0.052];
const amber = [1.4, 0.27, 0.018], hot = [4.8, 2.3, 0.46];

/** A few turned profiles and rods in metres, all relative to the source.
 * Use the same cross-section for a lamp hood and a reflector facing out. */
export function earlyLampFixture(kind, centre, gate) {
  const points = [], colours = [], indices = [];
  // Each ring supplies its distance along the axis, radius and lit colour.
  function turn(origin, axis, profile, sides = 12) {
    const a = v(0, 0, 0).crossVectors(axis, Math.abs(axis.y) < .95 ? up : v(1, 0, 0)).normalize();
    const b = v(0, 0, 0).crossVectors(axis, a);
    const p = v(0, 0, 0);
    for (let j = 0; j < profile.length; j++) {
      const [t, radius, rgb] = profile[j];
      const base = points.length / 3;
      for (let i = 0; i < sides; i++) {
        const ang = i * 2 * Math.PI / sides;
        p.copy(origin).addScaledVector(axis, t).addScaledVector(a, radius * Math.cos(ang)).addScaledVector(b, radius * Math.sin(ang));
        points.push(p.x, p.y, p.z);
        const k = rgb === hot || rgb === amber ? 1 : .7 + .3 * Math.cos(ang - 1.1);
        colours.push(rgb[0] * k, rgb[1] * k, rgb[2] * k);
        if (j === 0) continue;
        const u = base + i, w = base + (i + 1) % sides;
        if (profile[j - 1][1]) indices.push(u - sides, w - sides, u);
        if (radius) indices.push(u, w - sides, w);
      }
    }
  }
  function bar(from, to, radius, colour = iron) {
    const d = to.clone().sub(from), len = d.length();
    turn(from, d.normalize(), [[0, radius, colour], [len, radius, colour]], 6);
  }
  const origin = v(0, 0, 0);
  if (kind === 'lantern') {
    // The nearest hinge stays on the post even with the gate swung in.
    // Without a frame to hang from, keep only the old light.
    let post;
    for (const pivot of gate?.outline?.() ?? []) {
      const p = pivot.getWorldPosition(v(0, 0, 0)).sub(centre);
      p.y = .343;
      if (!post || p.lengthSq() < post.lengthSq()) post = p;
    }
    if (!post) return null;
    // The baked jamb extends out from the hinge and 17 cm forward.
    // Seat the strap on its outer face, including the second fort's turn.
    const along = v(post.x + centre.x - gate.at[0], 0, post.z + centre.z + gate.at[1]).normalize();
    const outward = v(-along.z, 0, along.x);
    post.addScaledVector(along, .10).addScaledVector(outward, outward.dot(post) > 0 ? -.167 : .167);
    const hook = v(0, .343, 0);
    bar(post.clone().addScaledVector(up, -.267), post.clone().addScaledVector(up, .025), .021);
    bar(post, hook, .014);
    bar(post.clone().addScaledVector(up, -.24), post.clone().lerp(hook, .55), .011);
    bar(hook, v(0, .306, 0), .009);
    // Bail, hood, cage and base. Leave the front open to the glow.
    for (const side of [-1, 1]) {
      const elbow = v(.061 * side, .274, 0);
      bar(v(0, .315, 0), elbow, .006);
      bar(elbow, v(.029 * side, .196, 0), .006);
    }
    turn(origin, up, [[.119, 0, rim], [.118, .122, brass], [.133, .122, iron],
      [.181, .05, iron], [.19, .05, brass], [.191, .034, iron], [.212, .034, iron], [.212, 0, brass]]);
    turn(origin, up, [[-.152, 0, iron], [-.149, .091, iron], [-.132, .111, brass],
      [-.117, .111, rim], [-.116, 0, brass]]);
    for (let i = 0; i < 6; i++) {
      const x = .098 * Math.cos(i * Math.PI / 3), z = .098 * Math.sin(i * Math.PI / 3);
      bar(v(x, -.12, z), v(x, .124, z), .005, brass);
    }
    turn(origin, up, [[-.116, .058, iron], [-.086, .058, brass], [-.077, .021, rim],
      [-.041, .018, rim], [-.037, .006, iron], [-.029, .004, iron]]);
    turn(origin, up, [[-.03, 0, amber], [-.023, .012, hot], [-.006, .014, hot], [.022, .008, amber], [.06, 0, amber]]);
  } else if (kind === 'beacon') {
    // The 1832 tower already supplies the lantern room and gallery.
    // Follow the four 14-inch reflectors account in night_lights/1835.
    const radius = 14 * .0254 / 2;
    turn(origin, up, [[-1.04, .092, iron], [-.29, .057, iron], [-.24, .341, brass],
      [-.21, .341, iron], [-.2, .058, brass], [.065, .055, iron], [.065, 0, brass]]);
    for (const axis of [v(1, 0, 0), v(-1, 0, 0), v(0, 0, 1), v(0, 0, -1)]) {
      turn(origin, axis, [[.04, .035, iron], [.15, .127, brass], [.247, radius, iron],
        [.259, radius, rim], [.26, radius - .018, brass], [.215, .118, amber], [.193, .06, hot], [.18, 0, hot]], 16);
      const burner = axis.clone().multiplyScalar(.30);
      bar(burner.clone().addScaledVector(up, -.236), burner, .024, brass);
      turn(burner, up, [[-.026, 0, amber], [.01, .039, hot], [.112, 0, amber]], 8);
    }
  } else return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide,
    transparent: true, forceSinglePass: true });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(centre);
  mesh.renderOrder = -1;
  return mesh;
}
