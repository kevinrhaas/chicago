/**
 * trek-beacon.js — T-4123, the trek's goal light: a tall soft column of warm light standing on the
 * goal, so a visitor can see where they are going over the roofs, and a mark at the screen's edge
 * pointing the way when the goal is out of sight. It is a game marker, not a thing of 1871: it
 * lights only during a trek, and Settings' Goal light switch turns the column off.
 *
 * Up close it thins to a glimmer. One additive cylinder with no lighting, no shadow and no depth write: one draw call, a few
 * dozen triangles, nothing every frame but its place and a gentle pulse.
 */
import * as THREE from 'three';
import { FLAG } from './trek-view.js';

const ARROW = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5"/><path d="M6 11l6-6 6 6"/></svg>';

export function createTrekBeacon({ scene, groundAt = () => 0, doc = globalThis.document } = {}) {
  const height = 120;
  const geo = new THREE.CylinderGeometry(1.2, 1.7, height, 20, 1, true);
  geo.translate(0, height / 2, 0);
  // Brighter at the foot, fading out up the column.
  const fade = new Float32Array(geo.attributes.position.count);
  for (let i = 0; i < fade.length; i++) fade[i] = 1 - geo.attributes.position.getY(i) / height;
  geo.setAttribute('fade', new THREE.BufferAttribute(fade, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xe0a847) }, uPulse: { value: 1 }, uNear: { value: 1 } },
    vertexShader: 'attribute float fade; varying float vFade; void main(){ vFade = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uPulse; uniform float uNear; varying float vFade; void main(){ float a = pow(vFade, 1.6) * 0.6 * uPulse * uNear; gl_FragColor = vec4(uColor * a, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'trek_goal_light';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  mesh.raycast = () => {};
  scene?.add(mesh);

  let edge = null, showingFlag = false;
  if (doc?.createElement) {
    edge = doc.createElement('div');
    edge.className = 'trek-edge';
    edge.hidden = true;
    edge.innerHTML = `<i>${ARROW}</i>`;
    doc.body?.append(edge);
  }
  let at = null, lightOn = true, time = 0;
  const v = new THREE.Vector3();
  // T-4814. The map's keys orbit outside its own box. Keep the entire
  // heading row clear, including the safe area above it. The street
  // readout hangs below the row and changes size independently.
  const quick = doc?.getElementById?.('quick-column');
  let headerBottom = 0, controls = [], sizes = null;
  if (quick) {
    const header = quick.parentElement.querySelector('.hud-top');
    const keys = [quick, doc.getElementById('instrument-below'), doc.getElementById('trek-banner'),
      doc.getElementById('hud-bottom')].filter(Boolean);
    // Only measure layout on a resize, never in the frame loop.
    sizes = new ResizeObserver(() => {
      headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      controls = keys.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height).sort((a, b) => a.top - b.top);
    });
    for (const el of [...keys, header, quick.parentElement]) if (el) sizes.observe(el);
  }

  return {
    mesh,
    /** Stand the light on [e, n] (null: nowhere). */
    set(point) {
      at = point ? [point[0], point[1]] : null;
      if (at) mesh.position.set(at[0], groundAt(at[0], at[1]) ?? 0, -at[1]);
      mesh.visible = !!at && lightOn;
      if (!at && edge) edge.hidden = true;
    },
    setLight(on) { lightOn = !!on; mesh.visible = !!at && lightOn; },
    get light() { return lightOn; },
    /** Each frame: the pulse, and the edge mark when the goal is off the screen. */
    update(dt, camera, { width = globalThis.innerWidth, height: h = globalThis.innerHeight, hideEdge = false, routed = false } = {}) {
      if (!at) return;
      time += dt;
      mat.uniforms.uPulse.value = 0.85 + 0.15 * Math.sin(time * 2.4);
      if (!camera) return;
      // Up close the light thins away, so it never stands as a slab across the view.
      const near = Math.hypot(camera.position.x - at[0], -camera.position.z - at[1]);
      mat.uniforms.uNear.value = Math.min(1, Math.max(0.12, (near - 6) / 60));
      if (!edge) return;
      v.set(at[0], mesh.position.y + 2, -at[1]).project(camera);
      const behind = v.z > 1;
      const onScreen = !behind && Math.abs(v.x) <= 0.92 && Math.abs(v.y) <= 0.88;
      if (onScreen || hideEdge) { edge.hidden = true; return; }
      let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
      if (behind && Math.abs(x) < 0.01 && Math.abs(y) < 0.01) y = -1;
      const k = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.82, 1e-6);
      x *= k; y *= k;
      const radius = 17; // half the marker in trek.css
      const px = Math.max(radius, Math.min(width - radius, (x + 1) / 2 * width));
      const gap = radius + 7;
      // The ring's 26 px keys have 44 px touch targets.
      let minY = headerBottom ? headerBottom + radius + 12 : gap;
      let py = Math.max(minY, (1 - y) / 2 * h);
      // Stay just above Interact when possible. If the compass or a
      // readout already occupies that space, try the next clear gap.
      for (const box of controls) {
        if (px <= box.left - gap || px >= box.right + gap) continue;
        const above = box.top - gap;
        if (py <= above) break;
        if (py < box.bottom + gap && above >= minY) { py = above; break; }
        minY = Math.max(minY, box.bottom + gap);
        py = Math.max(minY, py);
      }
      if (py > h - gap) { edge.hidden = true; return; }
      edge.style.left = `${px.toFixed(0)}px`;
      edge.style.top = `${py.toFixed(0)}px`;
      // T-4825. The next turn can lead away from the goal. Keep the
      // destination marked, leaving the route arrow on the card.
      if (showingFlag !== routed) {
        edge.innerHTML = routed ? FLAG : `<i>${ARROW}</i>`;
        showingFlag = routed;
      }
      if (!routed) edge.style.setProperty('--turn', `${(Math.atan2(x, y) * 180 / Math.PI).toFixed(0)}deg`);
      edge.hidden = false;
    },
    dispose() { sizes?.disconnect(); scene?.remove(mesh); geo.dispose(); mat.dispose(); edge?.remove(); },
  };
}
