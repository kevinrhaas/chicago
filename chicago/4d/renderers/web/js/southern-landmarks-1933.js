import { applyFairFinish } from './fair-materials-1933.js';
/** Southern fair exteriors. All coordinates use the registered Sanborn parts.
 * The guide shows the steel masts over the Travel and Transport drum on
 * printed p. 45 and the House of Tomorrow's terrace and solarium on p. 72.
 * One opaque mesh per building, including glass and suspension lines. */
import * as THREE from 'three';

const stone = 0xf2e3c2, cream = 0xffefd3, metal = 0x81969e, trim = 0x425965;
const glass = 0x315264, sky = 0x597d8b, ochre = 0xd88d46, red = 0xb64534;

export function createCustom(building, ground, confidence, detail, access) {
  const parts = building.parts;
  const light = detail === 'light';
  const positions = [], colors = [], color = new THREE.Color();
  const base = Math.min(...parts.flatMap(part => part.pts.map(([e, n]) => ground(e, n))));
  const [main] = parts;
  const center = main.pts.reduce(([x, y], [e, n]) =>
    [x + e / main.pts.length, y + n / main.pts.length], [0, 0]);
  function vertex([e, n], y, tint) {
    positions.push(e, base + y, -n);
    color.setHex(tint).toArray(colors, colors.length);
  }
  function prism(points, bottom, top, wall, roof = wall) {
    const path = points.map(([x, y]) => new THREE.Vector2(x, y));
    const pts = THREE.ShapeUtils.isClockWise(path) ? points.slice().reverse() : points;
    const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), []);
    for (const tri of tris) for (const i of tri) vertex(pts[i], top, roof);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      vertex(a, bottom, wall); vertex(b, bottom, wall); vertex(b, top, wall);
      vertex(a, bottom, wall); vertex(b, top, wall); vertex(a, top, wall);
    }
  }
  function scale(p, r) {
    return [center[0] + (p[0] - center[0]) * r, center[1] + (p[1] - center[1]) * r];
  }
  // A narrow box parallel to a facade. Positive offset faces the street.
  function sides(pts, draw) {
    for (let i = 0; i < pts.length; i++) {
      const [e, n] = pts[i], [x, y] = pts[(i + 1) % pts.length];
      const length = Math.hypot(x - e, y - n), u = (x - e) / length, v = (y - n) / length;
      const xy = (t, d) => [e + t * u + d * v, n + t * v - d * u];
      const band = (t0, t1, offset, depth, low, high, tint) => prism([
        xy(t0, offset), xy(t1, offset), xy(t1, offset + depth), xy(t0, offset + depth)
      ], low, high, tint);
      draw(length, band, i, xy);
    }
  }
  if (building.id === 'house_of_tomorrow') {
    const [, solarium, hangar] = parts;
    const a = hangar.height_m, b = main.height_m, c = solarium.height_m;
    prism(hangar.pts, -.6, a, stone, metal);
    sides(hangar.pts, (w, band) => {
      if (w < 3) return;
      band(.3, w - .3, 0, .04, .2, a - .38, trim);
      if (!light) for (let t = 1; t < w - .4; t += 1) band(t, t + .04, .03, .04, .2, a - .38, metal);
    });
    // The p. 72 view has a dark base pierced by ribbon windows and a deep,
    // shaded, braced bay. Keep the recess opaque behind the columns.
    const inset = p => scale(p, .81);
    const charcoal = 0x25343b, shadow = 0x15242b, sill = 0xa1c9c9;
    prism(main.pts.map(inset), -.5, a, shadow);
    sides(main.pts, (w, band, i, xy) => {
      const p = xy(0, 0), q = xy(w, 0);
      if (i === 11 || i === 0) {
        prism([p, q, inset(q), inset(p)], -.5, .07, metal, metal);
        prism([p, q, inset(q), inset(p)], a - .43, a, charcoal);
        band(-.05, .09, -.24, .34, 0, a, metal);
        if (i === 0) {
          band(w - .14, w, -.2, .23, 0, a, metal);
          band(w / 2 - .04, w / 2 + .04, -.51, .1, 0, a, stone);
        } else {
          // The fine cross braces sit against the dark rear of the bay.
          for (const [start, end] of [[.18, a - .49], [a - .49, .18]]) {
            const l = xy(.4, -.91), r = xy(w - .4, -.91);
            vertex(l, start, metal); vertex(r, end, metal); vertex(r, end + .11, metal);
            vertex(l, start, metal); vertex(r, end + .11, metal); vertex(l, start + .11, metal);
          }
        }
      } else {
        prism([p, q, inset(q), inset(p)], -.5, a, charcoal);
        band(.28, w - .28, 0, .045, 1.24, 2.04, sill);
      }
      if (i === 7) {
        // An exterior flight at the left of the photograph reaches the
        // hangar roof. Tread count and the depth of the return are estimates.
        const steps = 16, run = 4.32 / steps;
        const deck = (id, pts, y, kind='step') => access?.decks.push({
          id:building.id+':'+id, kind, pts, y:base+y, noFall:true
        });
        for (let j = 0; j < steps; j++) {
          const t = 5.25 - j * run;
          const top = a * (j + 1) / steps;
          band(t - run, t, .12, 1.48, -.24, top - .065, trim);
          band(t - run, t + .04, .09, 1.54, top - .065, top, cream);
          // The nosing overlaps the preceding tread by four centimetres.
          deck('stair:'+j,[xy(t+.04,.09),xy(t+.04,1.63),xy(t-run,1.63),xy(t-run,.09)],top);
        }
        // The landing returns along the side and overlaps the low wing roof.
        band(-6.6, .93, -1.45, 3.08, -.24, a - .03, trim);
        deck('return',[xy(-6.6,-1.45),xy(-6.6,1.63),xy(.93,1.63),xy(.93,-1.45)],a-.03);
        deck('hangar',hangar.pts,a,'terrace');
        // At the two intersections of the landing with the hangar, stop
        // each parapet so the passage across the join remains open.
        const h = hangar.pts;
        function joint(p, q, r, s) {
          const side = ([x,y]) => (x-r[0])*(s[1]-r[1])-(y-r[1])*(s[0]-r[0]);
          const t = side(p)/(side(p)-side(q));
          return p.map((x,i)=>x+t*(q[i]-x));
        }
        access?.walkEdges(hangar,
          [xy(5.29,1.63),xy(-6.6,1.63),joint(h[1],h[2],xy(-6.6,1.63),xy(-6.6,-1.45)),
            h[1],h[0],h[7],h[6],h[5],h[4],h[3],joint(h[2],h[3],xy(-6.6,-1.45),xy(.93,-1.45)),
            xy(.93,-1.45),xy(.93,.09),xy(5.29,.09)]);
      }
    });
    for (const [pts, bottom, top] of [[main.pts, a, b], [solarium.pts, b, c]]) {
      prism(pts, bottom, top, sky, metal);
      prism(pts.map(p => scale(p, 1.034)), top - .28, top + .04, charcoal, metal);
      sides(pts, (w, band, i) => {
        const shade = bottom === a && (i < 2 || i >= 7);
        if (shade) {
          // Continuous drawn shades across the front, with exposed corners.
          band(.025, w - .025, .01, .038, bottom, top - .28, cream);
          // The guide describes roller shades and Venetian blinds. A
          // narrow bottom bar and shallow slat shadows soften the drawn
          // shades. Leave the upper solarium transparent in appearance.
          band(.028,w-.028,.05,.024,bottom+.045,bottom+.099,metal);
          if(!light)for(let j=1;j<20;j++) {
            const y=bottom+.115+j*.128;
            band(.032,w-.032,.048,.009,y,y+.009,0xd8cfb9);
          }
        } else {
          band(0, w, -.015, .055, bottom, bottom + .38, stone);
          band(.02, w - .02, 0, .025, bottom + .38, top - .28, i % 2 ? glass : sky);
          if(bottom===b) {
            for(const pos of [.25,.75])band(pos*w-.017,pos*w+.017,.03,.035,bottom+.38,top-.28,cream);
            band(.02,w-.02,.025,.04,top-.74,top-.69,cream);
          }
          if (!light) {
            band(w / 2 - .024, w / 2 + .024, .02, .04, bottom + .08, top - .27, metal);
            for (const h of [.9, 1.65]) band(0, w, .02, .04, bottom + h, bottom + h + .045, cream);
          }
        }
        band(-.04, .05, -.05, .13, bottom, top - .28, shade ? metal : cream);
      });
    }
    // The two horizontal rails and open posts sit back from the dark fascia.
    sides(main.pts, (w, band) => {
      band(0, w, -.11, .06, b + .89, b + .95, metal);
      band(0, .055, -.11, .06, b, b + .94, trim);
      band(0, w, -.11, .05, b + .45, b + .5, metal);
    });
  } else if (building.id === 'travel_and_transport') {
    const [drum, north, south, high, link] = parts;
    for (const wing of [north, south]) {
      const h = wing.height_m;
      prism(wing.pts, -1, h, stone, metal);
      sides(wing.pts, (w, band) => {
        if (w < 49) return;
        for (const level of [0, h * .5]) {
          band(.1, w - .1, 0, .05, level + .35, level + 4.5, glass);
          band(.1, w - .1, -.05, .65, level + 4.3, level + 4.8, cream);
          if (!light) band(.1, w - .1, .57, .12, level + 4.43, level + 4.56, red);
        }
        const count = Math.ceil(w / (light ? 13 : 7));
        for (let i = 0; i <= count; i++) {
          const t = w * i / count;
          band(t - .24, t + .24, -.1, .62, -.55, h, cream);
        }
      });
    }
    prism(high.pts, -1, high.height_m * 2 / 3, stone, metal);
    prism(link.pts, -.6, link.height_m, cream, metal);
    const [a, b, c, d] = high.pts;
    const mid = (p, q) => [(p[0] + q[0]) * .5, (p[1] + q[1]) * .5];
    const ridge = [mid(a, d), mid(b, c)];
    const top = high.height_m, eaves = top * 2 / 3;
    for (const [u, v, r, s] of [[a, b, ...ridge], [c, d, ridge[1], ridge[0]]]) {
      vertex(u, eaves, metal); vertex(v, eaves, metal); vertex(s, top, metal);
      vertex(u, eaves, metal); vertex(s, top, metal); vertex(r, top, metal);
    }
    for (const [u, v, r] of [[b, c, ridge[1]], [d, a, ridge[0]]]) {
      vertex(u, eaves, stone); vertex(v, eaves, stone); vertex(r, top, stone);
    }
    // Twelve double-fin supports and cables frame the suspended, shallow roof.
    const h = drum.height_m;
    const ring = r => drum.pts.map(p => scale(p, r));
    prism(drum.pts, -1, h * .15, cream, metal);
    prism(ring(.93), h * .14, h * .82, stone, metal);
    prism(ring(.92), h * .81, h * .87, glass, metal);
    prism(ring(.91), h * .865, h * .89, stone, metal);
    for (let i = 0; i < drum.pts.length; i++) {
      vertex(scale(drum.pts[i], .91), h * .89, metal);
      vertex(scale(drum.pts[(i + 1) % drum.pts.length], .91), h * .89, metal);
      vertex(center, h, metal);
    }
    function cable(p, y, q, z, radius=.13, tint=trim) {
      const start = new THREE.Vector3(p[0], y, -p[1]), end = new THREE.Vector3(q[0], z, -q[1]);
      const direction = end.clone().sub(start).normalize();
      const u = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
      const v = new THREE.Vector3().crossVectors(direction, u);
      const offsets = [u, v, u.clone().negate(), v.clone().negate()];
      function endpoint(point, i) {
        const s = point.clone().addScaledVector(offsets[i % 4], radius);
        vertex([s.x, -s.z], s.y, tint);
      }
      for (let i = 0; i < 4; i++) {
        endpoint(start, i); endpoint(start, i + 1); endpoint(end, i + 1);
        endpoint(start, i); endpoint(end, i + 1); endpoint(end, i);
      }
    }
    sides(drum.pts, (w, band, i, xy) => {
      if (i % 3 !== 0) {
        band(.2, w - .2, 0, .08, .15, 4.9, glass);
        band(0, w, -.05, .45, 4.9, 5.12, red);
        const bays = light ? 3 : 5;
        for (let j = 0; j < bays; j++) {
          const t = .24 + j * (w - .3) / bays;
          band(t - .07, t + .07, .07, .12, 0, 4.9, metal);
        }
        band(.08, w - .08, .04, .17, 3.18, 3.38, stone);
        if (i % 9 === 7 || i % 9 === 8 || i % 9 === 1 || i % 9 === 2) {
          band(-.03, w + .03, -.02, 1.24, 4.1, 4.47, cream);
          band(-.03, w + .03, 1.15, .08, 4.21, 4.32, ochre);
          band(.02, w - .02, -4.65, 3.96, 5.51, 8.22, trim);
          band(.02, w - .02, -4.48, 4.4, 8.22, 8.63, stone);
        }
        return;
      }
      const entry = i % 9 === 0 && i !== 27;
      band(.5, w - .5, -5, 4.7, h * .12, h * .79, entry ? trim : metal);
      if (entry) {
        // Fan of light and individual rods, Keystone-Mast KU views of
        // the dome. Terminate on the sill beneath the upper lights.
        const ray=(x,y,z,tint)=>vertex(xy(x,z),y,tint);
        const bottom=10.1, top=h*.717;
        for (let k=-5;k<=5;k++) {
          const a=w/2+k*.106, b=w/2+k*.478;
          for(const side of [-1,1]){
            const tint=side<0 ? cream : ochre;
            const v=side*.176;
            ray(a,bottom,-.135,tint);
            ray(side<0 ? b : b+v,top,side<0 ? -.135 : -.254,tint);
            ray(side<0 ? b+v : b,top,side<0 ? -.254 : -.135,tint);
          }
        }
        band(1.21,w-1.21,1.18,.16,4.07,4.53,ochre);
        band(1.21,w-1.21,1.33,.06,4.34,4.47,metal);
        if(!light){
          for(let k=1;k<12;k++){
            const x=1.4+k*(w-2.8)/12;
            band(x-.028,x+.028,-.23,.13,5.52,8.41,metal);
            band(x-.036,x+.036,-.20,.15,h*.72,h*.775,metal);
          }
          for (let k=0;k<6;k++) {
            const x=w/2+(k-2.5)*.76;
            band(x-.047,x+.047,.12,1.05,3.94,4.09,trim);
          }
        }
        band(1.39, w - 1.39, 0, .08, .08, 5.52, glass);
        band(1.39, w - 1.39, -.09, 1.33, 4.08, 4.49, cream);
        band(1.43, w - 1.43, -.44, .22, 5.49, 8.5, glass);
        for (let k = 1; k < 4; k++) {
          const t = 1.39 + k * (w - 2.78) / 4;
          band(t - .075, t + .075, .04, .13, .1, 4.14, ochre);
        }
        band(1.43, w - 1.43, -.47, .4, 8.41, 10.1, cream);
        band(1.43, w - 1.43, -.4, .21, h * .72, h * .775, glass);
      }
      for (const t of [1, w - 1]) {
        band(t - .56, t + .56, -5.2, 5.2, .02, h * .83, cream);
        if (!light) band(t - .18, t + .18, -.01, .14, 1, h * .82, ochre);
      }
      const here = mid(drum.pts[i], drum.pts[i + 1]);
      const apex = scale(here, .964);
      // The silhouette has open, tapered frames at the twelve saddles.
      // The top chord meets the suspension lines at one shared node.
      const base=h*.79, top=h*1.16;
      for(const side of [-1,1]){
        const foot=xy(w/2+side*(w/2-.98),-1.76);
        cable(foot,base,apex,top,.235);
        if(!light){
          const knee=mid(foot,apex);
          cable(knee,(base+top)/2,xy(w/2,-1.76),base,.116,metal);
          cable(knee,(base+top)/2,scale(here,.964),(base+top)/2,.103);
        }
      }
      band(w/2-.22,w/2+.22,-1.94,.38,base,top,trim);
      band(w/2-.36,w/2+.36,-2.09,.68,top-.41,top+.14,metal);
      for (const t of [i - 1, i + 2]) {
        cable(apex, h * 1.16, scale(drum.pts[(t + drum.pts.length) % drum.pts.length], .91), h * .88);
      }
      for (const t of (light?[.5]:[.1,.5,.9])) {
        const tie=scale(xy(t*w,0),.52);
        cable(apex,h*1.16,tie,h*.937,.094);
      }
    });
  } else throw new Error('Unexpected southern fair building ' + building.id);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  applyFairFinish(geometry, material, building.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:' + building.id;
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
