// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The small keepsakes in encounter-repertoire.js. Reconstructed, including
 * all marks. Local +Y is the palm normal, +Z the fingers. One draw only
 * while an item is changing hands. No image, names or purported facsimile.
 */
export const OFFER_MARKS = Object.freeze(['wood', 'cord', 'stone', 'paper', 'ticket', 'card', 'guide', 'ribbon', 'swatch', 'chalk']);

function keepsake(T, mark) {
  // Work in millimetres. Bake the small coloured details together so each
  // one doesn't require a material, shadow draw and scene node of its own.
  const points = [], normals = [], colours = [];
  const add = (g, tint, x = 0, y = 0, z = 0) => {
    const c = new T.Color(tint);
    const { position, normal } = g.attributes;
    for (let i = 0; i < (g.index?.count ?? position.count); i++) {
      const n = g.index ? g.index.getX(i) : i;
      points.push(x + position.getX(n), y + position.getY(n), z + position.getZ(n));
      normals.push(normal.getX(n), normal.getY(n), normal.getZ(n));
      colours.push(c.r, c.g, c.b);
    }
    g.dispose();
  };
  const box = (w, h, d, tint, x, y, z, turn = 0) => add(new T.BoxGeometry(w, h, d).rotateY(turn), tint, x, y, z);
  const spot = (x, z, size, tint, y = 2) => add(new T.CylinderGeometry(size, size, .4, 12), tint, x, y, z);
  const cut = (shape, thickness = 1.6) => new T.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: false, curveSegments: 6,
  }).rotateX(-Math.PI / 2);
  const ink = 0x453224;
  if (mark === 'wood') {
    const edge = new T.Shape();
    edge.moveTo(-52, -5); edge.lineTo(-52, 5);
    for (const x of [-19, 0, 19]) {
      edge.lineTo(x - 3, 5); edge.lineTo(x, x ? 2 : -1); edge.lineTo(x + 3, 5);
    }
    edge.lineTo(52, 5); edge.lineTo(52, -5);
    add(cut(edge, 17).rotateX(Math.PI / 2), 0xbe8147, 0, 5, -8.5);
    for (const x of [-19, 0, 19]) box(1.4, 1, 17, 0x694320, x, x ? 7 : 4, 0);
  } else if (mark === 'stone') {
    add(new T.SphereGeometry(1, 24, 14).scale(26, 12, 19), 0x605e5a, 0, 12, 0);
    add(new T.TorusGeometry(1, .09, 6, 24).rotateY(Math.PI / 2).scale(19, 12, 19), 0xdedbc7, -2, 12, 0);
  } else if (mark === 'cord') {
    const path = [[-49, 6, 4], [-33, 5, -4], [-12, 4, -7], [6, 5, 0], [25, 5, 6], [48, 7, -1]];
    add(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p))), 24, 3.5, 8), 0xac8252);
    for (const [x, z, r] of [[-34, -4, 5], [30, 4, 6], [36, 3, 4]]) {
      add(new T.TorusGeometry(r, 3.2, 8, 12).rotateY(1.25).rotateZ(.5), 0xc19861, x, 8, z);
    }
  } else if (mark === 'ticket') {
    const s = new T.Shape();
    s.moveTo(-36, -17); s.lineTo(36, -17); s.lineTo(36, 17); s.lineTo(-36, 17);
    s.absarc(-36, 0, 5, Math.PI / 2, -Math.PI / 2, true);
    add(cut(s), 0xd49368);
    box(40, .5, 3, ink, -4, 1.7, -3);
    for (let i = -12; i <= 12; i += 6) box(1, .45, 3, ink, 23, 1.7, i);
  } else if (mark === 'ribbon') {
    box(96, 2, 23, 0x417caa, 0, 1, 0);
    box(45, 2, 23, 0x173e74, -24, 3.1, -3, -.1);
    box(93, .4, 1, 0x86acca, 0, 2.1, 10);
  } else if (mark === 'swatch') {
    const s = new T.Shape();
    s.moveTo(-37, -29); s.lineTo(37, -29); s.lineTo(37, 29); s.lineTo(-37, 29);
    for (let x = -30; x <= 30; x += 6) {
      const hole = new T.Path();
      hole.absarc(x, 24, 1.2, 0, Math.PI * 2, true);
      s.holes.push(hole);
    }
    add(cut(s), 0xa6563e);
    for (const z of [-19, -16, 16]) box(74, .35, 1.4, 0xe3b680, 0, 1.67, z);
  } else if (mark === 'chalk') {
    box(72, 4, 52, 0x50463c, 0, 2, 0);
    for (const z of [-7, 7]) {
      for (const [side, colour] of [[0, 0xeee7d3], [Math.PI, 0x837766]]) {
        add(new T.TorusGeometry(7, 1.65, 6, 12, Math.PI).rotateZ(side - Math.PI / 2).rotateX(-Math.PI / 2), colour, 0, 4, z);
      }
    }
  } else {
    box(88, 2, 58, 0xe8d8b8, 0, 1, 0);
    if (mark === 'card') {
      box(46, .4, 2.6, ink, 0, 2.1, -4);
      box(39, .4, .7, 0xb39779, 2, 2.1, 3);
    } else {
      box(1.4, .4, 58, 0xb59b79, 0, 2.1, 0);
      if (mark === 'paper') {
        spot(-19, 4, 5.2, 0x363442, 2.2); spot(19, 4, 5.2, 0x988b83, 2.2);
      } else {
        for (const z of [-15, -6, 3, 12]) box(76, .2, .85, 0xa59d8d, 0, 2.1, z);
        for (const x of [-26, -9, 9, 26]) box(1, .2, 48, 0xa59d8d, x, 2.1, 0);
        box(49, .2, 1, 0x796453, 0, 2.3, 0, -.46);
        for (const i of [-1, 1]) for (const d of [-1, 1]) box(11, .45, 2, 0x942f25, i * 21, 2.6, i * 10, d * .78);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .83, transparent: true }));
  mesh.name = 'offered-' + mark;
  mesh.raycast = () => {};
  return mesh;
}

// Move only while crossing the fingertips. The object lifts away before
// leaving, and touches down only after clearing the fingers on receipt.
const glide = x => (x = Math.max(0, Math.min(1, x)), x * x * (3 - 2 * x));

export function offerProp(mark, kind = 'collect') {
  if (!OFFER_MARKS.includes(mark) || !['collect', 'show', 'witness'].includes(kind)) return null;
  let mesh, height;
  return {
    kind,
    hide() { if (mesh) mesh.visible = false; },
    place(T, bone, axes, length, palm, phase) {
      if (phase <= 0 || phase >= 1) return;
      mesh ??= keepsake(T, mark);
      if (mesh.parent !== bone) {
        bone.add(mesh);
        const x = axes.palm.clone().cross(axes.along).normalize();
        mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, axes.palm, axes.along));
        mesh.scale.setScalar(.001 * Math.min(1.12, length / .18));
        // The palm isn't flat. Fit the base to its skin and any glove
        // under this particular piece rather than a fixed wrist offset.
        mesh.geometry.computeBoundingBox();
        const half = mesh.geometry.boundingBox.max;
        height = length * .09;
        for (const v of palm) {
          if (Math.abs(v.dot(x)) > half.x * mesh.scale.x ||
              Math.abs(v.dot(axes.along) - length * .46) > half.z * mesh.scale.z) continue;
          height = Math.max(height, v.dot(axes.palm) + .0006);
        }
      }
      // A clue stays with its owner. The witness receives the visitor's
      // piece, looks it over and hands the *same* piece back.
      const incoming = kind === 'witness' ? glide(1 - phase / .19) : 0;
      const outgoing = kind === 'show' ? 0 : glide((phase - .81) / .19);
      const distance = incoming + outgoing;
      mesh.visible = true;
      mesh.material.opacity = Math.min(1, phase * 8, (1 - phase) * 8, (1 - distance) * 2);
      mesh.position.copy(axes.along).multiplyScalar(length * (.46 + .85 * distance * distance))
        .addScaledVector(axes.palm, height + length * distance * .28);
    },
    dispose() {
      if (!mesh) return;
      mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); mesh = null;
    },
  };
}
