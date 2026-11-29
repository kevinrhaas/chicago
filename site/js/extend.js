/* 4D Chicago public site: the Extend page's live diagrams (Technicians).
   Registered with js/systems.js (window.Sys), which mounts them: each runs only while on screen and
   holds one still frame under prefers-reduced-motion. Every number drawn is read from the dataset
   (chicago/4d/data) or the generators (chicago/4d/generators), named beside each diagram. */
(() => {
  'use strict';
  if (!window.Sys) return;
  const { C, MONO, DISP, clamp, lerp, ease, fract, A, T, U, panel, line, circ, box, fit } = Sys.h;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const add = Sys.add;
  const GRADE = { attested: C.acc, inferred: C.haz, reconstructed: '#E58B7E' };

  /* ---- A frame house in isometric, from the record's form (a sketch of what frame_dwelling reads) - */
  // x across the front, y from back (0) to front (D), z up. The viewer stands at +x +y +z.
  function house(p) {
    const { W, D, wall, pitch, stories, bays } = p, rise = (D / 2) * Math.tan(pitch * Math.PI / 180), ridge = wall + rise;
    const F = []; // faces: [kind, points]
    F.push(['roofB', [[0, 0, wall], [W, 0, wall], [W, D / 2, ridge], [0, D / 2, ridge]]]);
    F.push(['side', [[W, 0, 0], [W, D, 0], [W, D, wall], [W, D / 2, ridge], [W, 0, wall]]]);
    F.push(['front', [[0, D, 0], [W, D, 0], [W, D, wall], [0, D, wall]]]);
    // openings on the front: a door in the middle bay, windows in the rest
    const n = bays, mid = Math.floor(n / 2);
    for (let i = 0; i < n; i++) {
      const cx = W * (i + .5) / n, door = i === mid;
      const ww = door ? .9 : .78, z0 = door ? 0 : .85, z1 = door ? 2.05 : 2.05;
      F.push([door ? 'door' : 'win', [[cx - ww / 2, D, z0], [cx + ww / 2, D, z0], [cx + ww / 2, D, z1], [cx - ww / 2, D, z1]]]);
      if (stories === 2) F.push(['win', [[cx - .39, D, wall - 1.75], [cx + .39, D, wall - 1.75], [cx + .39, D, wall - .45], [cx - .39, D, wall - .45]]]);
    }
    [.3, .72].forEach(f => F.push(['win', [[W, D * f - .39, .85], [W, D * f + .39, .85], [W, D * f + .39, 2.05], [W, D * f - .39, 2.05]]]));
    if (stories === 1.5) F.push(['win', [[W, D / 2 - .32, wall + .25], [W, D / 2 + .32, wall + .25], [W, D / 2 + .32, wall + .95], [W, D / 2 - .32, wall + .95]]]);
    if (stories === 2) [.3, .72].forEach(f => F.push(['win', [[W, D * f - .39, wall - 1.75], [W, D * f + .39, wall - 1.75], [W, D * f + .39, wall - .45], [W, D * f - .39, wall - .45]]]));
    F.push(['roofF', [[0, D, wall], [W, D, wall], [W, D / 2, ridge], [0, D / 2, ridge]]]);
    // the chimney, on the ridge near the far end
    const cx0 = W * .18, cy0 = D / 2 - .3, cs = .6, top = ridge + .85;
    F.push(['chim', [[cx0 + cs, cy0, ridge - .3], [cx0 + cs, cy0 + cs, ridge - .3], [cx0 + cs, cy0 + cs, top], [cx0 + cs, cy0, top]]]);
    F.push(['chimF', [[cx0, cy0 + cs, ridge - .6], [cx0 + cs, cy0 + cs, ridge - .6], [cx0 + cs, cy0 + cs, top], [cx0, cy0 + cs, top]]]);
    F.push(['chimT', [[cx0, cy0, top], [cx0 + cs, cy0, top], [cx0 + cs, cy0 + cs, top], [cx0, cy0 + cs, top]]]);
    return { F, ridge };
  }
  function iso(ox, oy, k) { const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6); return ([x, y, z]) => [ox + (x - y) * k * c, oy + (x + y) * k * s - z * k]; }
  const FILL = { roofB: '#1B3557', side: '#11284A', front: '#17345A', roofF: '#24456E', win: '#0B1A2E', door: '#0B1A2E', chim: '#3A2A26', chimF: '#4A342E', chimT: '#5A4038' };
  function drawHouse(g, P, faces, { alpha = 1, edge = C.acc, edgeA = .85, refused = false, reveal = 1, fill = 1 } = {}) {
    const all = []; faces.forEach(([k, pts]) => { for (let i = 0; i < pts.length; i++) all.push([pts[i], pts[(i + 1) % pts.length], k]); });
    g.save(); g.globalAlpha = alpha;
    faces.forEach(([k, pts]) => {
      const q = pts.map(P); g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      if (fill > 0) { g.fillStyle = refused ? A(C.sig, .10) : A(FILL[k] || '#17345A', fill); g.fill(); }
      if (reveal >= 1) { g.strokeStyle = refused ? A(C.sig, .9) : A(k === 'win' || k === 'door' ? C.sky : edge, k === 'win' || k === 'door' ? .7 : edgeA); g.lineWidth = 1.1; g.setLineDash(refused ? [4, 3] : []); g.stroke(); g.setLineDash([]); }
    });
    if (reveal < 1) { // edges drawn in one by one, the newest glowing
      const n = Math.floor(all.length * reveal);
      for (let i = 0; i < n; i++) { const [a, b] = all[i], pa = P(a), pb = P(b); line(g, [pa, pb], A(edge, i > n - 4 ? 1 : edgeA), i > n - 4 ? 1.8 : 1.1); }
      if (n > 0) { const [, b] = all[n - 1], pb = P(b); circ(g, pb[0], pb[1], 3, C.acc); circ(g, pb[0], pb[1], 8, null, A(C.acc, .4)); }
    }
    g.restore();
  }
  // clapboard lines on the walls, shingle courses on the front slope
  function texture(g, P, p, refused) {
    if (refused) return; const { W, D, wall, ridge } = p;
    g.save(); g.globalAlpha = .55;
    for (let z = .3; z < wall - .05; z += .3) { line(g, [P([0, D, z]), P([W, D, z])], A(C.edge2, .55), .7); line(g, [P([W, 0, z]), P([W, D, z])], A(C.edge2, .45), .7); }
    for (let f = .14; f < 1; f += .14) { const y = lerp(D, D / 2, f), z = lerp(wall, ridge, f); line(g, [P([0, y, z]), P([W, y, z])], A(C.edge2, .7), .7); }
    g.restore();
  }

  /* ---- Hero: a record's lines, and the house they build drawing itself ------------------------ */
  const REC = ['"id": "heacock_house_monroe",', '"archetype": "frame_dwelling",', '"phases": [{', '  "id": "documented_1835",', '  "documented_range": {', '    "from": "1835-01-01",', '    "confidence": "attested",', '    "sources": ["andreas_1884_v1"] },', '  "position": {', '    "utm_e": 447587.397,', '    "utm_n": 4636712.834,', '    "rotation_deg": 0.0 },', '  "footprint": { "polygon":', '    [[0,0],[6.706,0],[6.706,9.144],[0,9.144]] },', '  "form": {', '    "stories": { "value": 1 },', '    "wall_height_m": { "value": 2.9 },', '    "roof_type": { "value": "gable" },', '    "roof_pitch_deg": { "value": 38.0 },', '    "plan": { "value": "hall_parlour" },', '    "bays": { "value": 3 },', '    "chimneys": { "value": 1 } } }]'];
  add('xhero', {
    fill: true, a: 2, still: 7,
    draw(g, w, h, t) {
      const narrow = w < 760, P = 11, ph = fract(t / P) * P;
      // the record, scrolling faintly on the right
      const lh = 17, x0 = narrow ? w * .08 : w * .5, top = 40 - (t * 9) % (REC.length * lh);
      g.save(); g.globalAlpha = narrow ? .5 : .55;
      for (let k = 0; k < 3; k++) REC.forEach((s, i) => { const y = top + (i + k * REC.length) * lh; if (y < -10 || y > h + 10) return; const hot = s.includes('"value"') || s.includes('polygon') || s.includes('archetype');
        T(g, s, x0, y, { c: hot ? A(C.acc, .65) : A(C.dim, .35), size: 11.5 }); });
      g.restore();
      // the house the record builds
      const k = Math.min(w * (narrow ? .045 : .024), h * .052), ox = narrow ? w * .62 : w * .79, oy = h * (narrow ? .66 : .62);
      const p = { W: 6.706, D: 9.144, wall: 2.9, pitch: 38, stories: 1, bays: 3 }, { F, ridge } = house(p); p.ridge = ridge;
      const Pj = iso(ox, oy, k), rv = reduced ? 1 : clamp(ph / 5.5, 0, 1), fl = reduced ? 1 : clamp((ph - 5.5) / 1.5, 0, 1), out = ph > 10.2 ? 1 - (ph - 10.2) / .8 : 1;
      // the ground grid and the footprint
      g.save(); g.globalAlpha = out;
      for (let i = -2; i <= 4; i++) { line(g, [Pj([i * 3, -4, 0]), Pj([i * 3, 14, 0])], A(C.edge2, .25)); line(g, [Pj([-6, i * 3 + 1, 0]), Pj([12, i * 3 + 1, 0])], A(C.edge2, .25)); }
      drawHouse(g, Pj, F, { reveal: rv, fill: fl * .95 }); if (fl > .5) texture(g, Pj, p);
      g.restore();
    },
  });

  /* ---- 01 The loop: sources → records → generators → mesh + sidecar → the gate → the town ------- */
  const STAGES = [['Sources', '791 source records', 'data/sources/'], ['Records', 'JSON, one per thing', 'data/'], ['Generators', 'Python + pinned Blender', 'generators/'], ['Mesh + sidecar', '.glb and its .json', 'assets/ · data/sidecars/'], ['The gate', 'on every commit', 'tools/check.sh'], ['The town', 'three.js in any browser', 'renderers/web/']];
  const PACKETS = [
    { c: C.acc, what: 'heacock_house_monroe', how: 'frame_dwelling → one node, 7 materials, a confidence on every vertex' },
    { c: C.sky, what: 'hi_adams_george_1812', how: 'a soldier’s day: his sentry hours on the gate, then the barracks' },
    { c: C.haz, what: 'south_water · 1835', how: 'a centreline path, an 80 ft corridor, a 10.5 m track of graded earth' },
    { c: C.sig, what: 'a house with no source', how: 'refused at the gate: an attested value needs a source that resolves', fail: true },
    { c: C.lamp, what: 'new-in-chicago', how: 'compile_jaunts.py → stops, choices and their citations' },
    { c: C.acc, what: 'gas lamps · 1904', how: 'laid by rule from the street grid, the photographed ones first' },
  ];
  add('loop', {
    a: 3.5, am: .6, still: 5.2,
    draw(g, w, h, t) {
      const narrow = w < 640, n = STAGES.length, CY = 1.6;
      const bw = narrow ? Math.min(228, w - 130) : Math.min(150, (w - 48) / n - 14), bh = narrow ? 38 : 64;
      const pos = i => narrow ? [14 + bw / 2 + 8, 30 + bh / 2 + i * ((h - 110 - bh) / (n - 1))] : [24 + (i + .5) * ((w - 48) / n), h * .36];
      const out = i => { const [x, y] = pos(i); return narrow ? [x, y + bh / 2] : [x + bw / 2, y]; };
      const inn = i => { const [x, y] = pos(i); return narrow ? [x, y - bh / 2] : [x - bw / 2, y]; };
      // the refusal path, from the gate back to the records: a cubic
      const [gx, gy] = pos(4), [rx, ry] = pos(1);
      const RP = narrow ? [[gx + bw / 2, gy], [gx + bw / 2 + 40, gy], [rx + bw / 2 + 40, ry], [rx + bw / 2, ry]] : [[gx, gy + bh / 2], [gx, gy + bh / 2 + 56], [rx, ry + bh / 2 + 56], [rx, ry + bh / 2]];
      const bez = q => { const u = 1 - q; return [0, 1].map(k => u * u * u * RP[0][k] + 3 * u * u * q * RP[1][k] + 3 * u * q * q * RP[2][k] + q * q * q * RP[3][k]); };
      g.beginPath(); g.moveTo(...RP[0]); g.bezierCurveTo(...RP[1], ...RP[2], ...RP[3]); g.strokeStyle = A(C.sig, .4); g.setLineDash([3, 5]); g.lineWidth = 1; g.stroke(); g.setLineDash([]);
      { const [mx, my] = bez(.5); if (narrow) { g.save(); g.translate(mx + 10, my); g.rotate(-Math.PI / 2); U(g, 'refused', 0, 0, { c: A(C.sig, .85), size: 8.5, align: 'center' }); g.restore(); } else U(g, 'refused', mx, my + 14, { c: A(C.sig, .85), size: 8.5, align: 'center' }); }
      for (let i = 0; i < n - 1; i++) line(g, [out(i), inn(i + 1)], A(C.edge2, .8));
      // where each packet is: moving along a wire, or being worked on inside a stage
      const hold = {}, moving = []; let ticker = null;
      const life = (n - 1) * CY + 1.6;
      PACKETS.forEach((pk, j) => {
        const tt = ((t - j * (life / PACKETS.length)) % life + life) % life, s = tt / CY, i = Math.floor(s), local = s - i;
        if (pk.fail && s >= 4) { const b = clamp((s - 4) / 1.2, 0, 1); if (b < 1) { moving.push([...bez(ease(b)), C.sig]); if (b < .7) ticker = pk; } return; }
        if (i >= n - 1) { if (local < .6) hold[n - 1] = [pk, local / .6]; return; }
        if (local < .5) { const f = ease(local / .5), a = out(i), b = inn(i + 1); moving.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f), pk.c]); }
        else hold[i + 1] = [pk, (local - .5) / .5];
        if (i >= 1 && (!ticker || pk.fail)) ticker = pk;
      });
      // the stages
      STAGES.forEach(([name, sub, path], i) => { const [x, y] = pos(i), gate = i === 4, hd = hold[i];
        const hc = hd ? (hd[0].fail && gate ? C.sig : hd[0].c) : null;
        panel(g, x - bw / 2, y - bh / 2, bw, bh, { stroke: hc ? A(hc, .95) : gate ? A(C.lamp, .8) : C.edge2, fill: A(C.panel, .92), lw: hc ? 1.6 : 1 });
        if (narrow) { T(g, name, x - bw / 2 + 12, y + 5, { c: C.ink, size: 15, fam: DISP, w: 500 }); if (name.length < 12) U(g, path, x + bw / 2 - 26, y + 4, { c: C.faint, size: 7.5, align: 'right', max: bw * .48 }); }
        else { U(g, String(i + 1).padStart(2, '0'), x - bw / 2 + 10, y - bh / 2 + 15, { c: gate ? C.lamp : C.acc, size: 8.5 }); T(g, name, x - bw / 2 + 10, y + 4, { c: C.ink, size: 16, fam: DISP, w: 500, max: bw - 18 });
          T(g, sub, x - bw / 2 + 10, y + 21, { c: C.dim, size: 11, fam: DISP, max: bw - 18 }); U(g, path, x, y - bh / 2 - 10, { c: C.faint, size: 8, align: 'center', max: bw + 10 }); }
        if (hd) { const cx = x + bw / 2 - 13, cy = narrow ? y : y - bh / 2 + 12, pr = .5 + .5 * Math.sin(hd[1] * Math.PI * 3);
          g.fillStyle = hc; box(g, cx - 4, cy - 4, 8, 8, 2); g.fill(); circ(g, cx, cy, 7 + pr * 3, null, A(hc, .45)); }
      });
      moving.forEach(([x, y, c]) => { g.fillStyle = c; box(g, x - 5, y - 5, 10, 10, 2); g.fill(); g.strokeStyle = A(c, .4); box(g, x - 9, y - 9, 18, 18, 4); g.stroke(); });
      // what is passing now
      if (ticker) { const y = h - (narrow ? 40 : 30); g.fillStyle = ticker.fail ? C.sig : ticker.c; box(g, 14, y - 9, 10, 10, 2); g.fill();
        T(g, ticker.what, 32, y, { c: C.ink, size: 12, w: 500, max: w - 46 }); T(g, ticker.how, 32, y + 17, { c: C.dim, size: 12.5, fam: DISP, max: w - 46 }); }
    },
  });
  /* ---- 02 The ground: ground-control points fit a scan to the earth (data/traces/gcp/*.json) ---- */
  const MAPS = {
    hathaway: { name: 'Hathaway 1834', rms: 17.7, k: { a: 0.6411040199704474, b: 0.048288221497382385, c: 446089.2296523779, d: -0.002896688369633773, e: -0.667825438914193, f: 4638784.223750403 },
      g: [['HA', 'Canal & Lake', 1122, 2218, 446913.03, 4637287.42, 12.6], ['HB', 'Canal & Kinzie', 1122, 1695, 446889.29, 4637660.73, 11.8], ['HC', 'State & Madison', 2622, 2860, 447910.33, 4636870.53, 4.4], ['HD', 'Cass & Ohio', 2868, 1112, 448007.33, 4638030.35, 25.9], ['HE', 'Rush & Ohio', 3118, 1112, 448117.87, 4638032.22, 24.0]] },
    wright: { name: 'Wright 1834', rms: 17.5, k: { a: 0.6982791158401785, b: 0.004304544711975522, c: 446067.7504505769, d: 0.014424894547793133, e: -0.7245629571406699, f: 4638688.114617579 },
      g: [['G1', 'State & Madison', 2607, 2572, 447910.33, 4636870.53, 13.9], ['G2', 'Wolcott & Ohio', 2620, 972, 447895.2, 4638028.79, 9.5], ['G3', 'LaSalle & Randolph', 2057, 2180, 447526.04, 4637146.61, 15.1], ['G4', 'Clark & Washington', 2292, 2347, 447652.09, 4637001.14, 32.7], ['G5', 'Canal & Lake', 1197, 1955, 446913.03, 4637287.42, 1.8], ['G6', 'Cass & Illinois', 2742, 1203, 448010.33, 4637852.37, 23.0], ['G7', 'Rush & Ohio', 2942, 950, 448117.87, 4638032.22, 13.0], ['G8', 'Wolcott & Kinzie', 2624, 1470, 447899.73, 4637671.53, 12.6]] },
  };
  const DATUM = [447072.7, 4637395.8];
  add('georef', {
    a: 1.85, am: .6, still: 7.5,
    controls: [{ key: 'map', label: 'Map', opts: [['hathaway', 'Hathaway 1834'], ['wright', 'Wright 1834']] }],
    init() { return { map: 'hathaway', t0: 0 }; },
    changed(st, t) { st.t0 = t; },
    draw(g, w, h, t, st) {
      const M = MAPS[st.map], K = M.k, narrow = w < 640, P = 9.5, ph = reduced ? 7.5 : fract((t - st.t0) / P) * P;
      const fitP = (px, py) => [K.a * px + K.b * py + K.c, K.d * px + K.e * py + K.f];
      const pad = 14, top = 34, gap = 16;
      const L = narrow ? [pad, top, w - pad * 2, (h - top - 70 - gap) / 2] : [pad, top, (w - pad * 2 - gap) * .44, h - top - 56];
      const R = narrow ? [pad, top + L[3] + gap + 14, w - pad * 2, L[3]] : [pad + L[2] + gap, top, w - pad * 2 - gap - L[2], h - top - 56];
      panel(g, ...L, { fill: A(C.panel, .5) }); panel(g, ...R, { fill: A(C.panel, .5) });
      U(g, `The scan · ${M.name} · pixels`, L[0] + 10, L[1] + 16, { c: C.faint, size: 8.5, max: L[2] - 20 });
      U(g, 'The ground · UTM 16N metres', R[0] + 10, R[1] + 16, { c: C.faint, size: 8.5, max: R[2] - 20 });
      // sheet frame
      const xs = M.g.map(q => q[2]), ys = M.g.map(q => q[3]), px0 = Math.min(...xs) - 260, px1 = Math.max(...xs) + 260, py0 = Math.min(...ys) - 260, py1 = Math.max(...ys) + 260;
      const sS = Math.min((L[2] - 24) / (px1 - px0), (L[3] - 40) / (py1 - py0)), sx = L[0] + (L[2] - (px1 - px0) * sS) / 2, sy = L[1] + 26 + (L[3] - 30 - (py1 - py0) * sS) / 2;
      const Sp = (px, py) => [sx + (px - px0) * sS, sy + (py - py0) * sS];
      // ground frame
      const es = M.g.map(q => q[4]).concat(DATUM[0]), ns = M.g.map(q => q[5]).concat(DATUM[1]), e0 = Math.min(...es) - 140, e1 = Math.max(...es) + 140, n0 = Math.min(...ns) - 140, n1 = Math.max(...ns) + 140;
      const gS = Math.min((R[2] - 24) / (e1 - e0), (R[3] - 40) / (n1 - n0)), gx = R[0] + (R[2] - (e1 - e0) * gS) / 2, gy = R[1] + 26 + (R[3] - 30 - (n1 - n0) * gS) / 2;
      const Gp = (e, n) => [gx + (e - e0) * gS, gy + (n1 - n) * gS];
      // the scan's own pixel grid, and the same grid carried onto the ground by the fit
      const step = 250, gridIn = clamp((ph - 3.2) / 1.2, 0, 1);
      g.save(); g.beginPath(); g.rect(L[0], L[1] + 24, L[2], L[3] - 24); g.clip();
      for (let x = Math.ceil(px0 / step) * step; x <= px1; x += step) line(g, [Sp(x, py0), Sp(x, py1)], A(C.edge2, .5), .7);
      for (let y = Math.ceil(py0 / step) * step; y <= py1; y += step) line(g, [Sp(px0, y), Sp(px1, y)], A(C.edge2, .5), .7);
      g.restore();
      g.save(); g.beginPath(); g.rect(R[0], R[1] + 24, R[2], R[3] - 24); g.clip();
      for (let e = Math.ceil(e0 / 200) * 200; e <= e1; e += 200) line(g, [Gp(e, n0), Gp(e, n1)], A(C.edge, .55), .7);
      for (let n = Math.ceil(n0 / 200) * 200; n <= n1; n += 200) line(g, [Gp(e0, n), Gp(e1, n)], A(C.edge, .55), .7);
      if (gridIn > 0) { g.globalAlpha = gridIn * .8;
        for (let x = Math.ceil(px0 / step) * step; x <= px1; x += step) line(g, [Gp(...fitP(x, py0 - 400)), Gp(...fitP(x, py1 + 400))], A(C.lamp, .45), .8);
        for (let y = Math.ceil(py0 / step) * step; y <= py1; y += step) line(g, [Gp(...fitP(px0 - 400, y)), Gp(...fitP(px1 + 400, y))], A(C.lamp, .45), .8); g.globalAlpha = 1; }
      // the datum
      { const [x, y] = Gp(...DATUM); g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = C.acc; g.fillRect(-4, -4, 8, 8); g.restore(); circ(g, x, y, 10, null, A(C.acc, .5));
        U(g, 'datum · the forks', x + 13, y + 4, { c: C.acc, size: 8.5 }); }
      g.restore();
      // the control points
      const X8 = 8; let sum = 0, cnt = 0;
      M.g.forEach(([id, name, px, py, E, N, res], i) => {
        const on = clamp((ph - i * .16) / .3, 0, 1); if (on <= 0) return;
        const a = Sp(px, py), fe = fitP(px, py), b = Gp(...fe), m = Gp(E, N), f = ease(clamp((ph - 1 - i * .12) / 1.6, 0, 1));
        // in the scan
        circ(g, a[0], a[1], 4 * on, f < 1 ? C.lamp : A(C.lamp, .5)); U(g, id, a[0] + 7, a[1] - 6, { c: A(C.ink, .8), size: 8.5 });
        // the modern crossing (OpenStreetMap nodes)
        line(g, [[m[0] - 6, m[1]], [m[0] + 6, m[1]]], C.sky, 1.2); line(g, [[m[0], m[1] - 6], [m[0], m[1] + 6]], C.sky, 1.2);
        // the flight across
        if (f > 0 && f < 1) { const mx = lerp(a[0], b[0], f), my = lerp(a[1], b[1], f) - Math.sin(f * Math.PI) * 30; line(g, [a, [mx, my]], A(C.lamp, .25), 1, [2, 4]); circ(g, mx, my, 4, C.lamp); }
        if (f >= 1) {
          const rr = clamp((ph - 4.2 - i * .15) / .8, 0, 1), ex = [b[0] + (m[0] - b[0]) * X8 * rr, b[1] + (m[1] - b[1]) * X8 * rr];
          circ(g, b[0], b[1], 4, C.lamp);
          if (rr > 0) { line(g, [b, ex], A(C.sig, .9), 1.4); circ(g, b[0], b[1], res * gS * X8 * rr, null, A(C.sig, .45)); sum += res * res; cnt++;
            if (!narrow || w > 380) U(g, `${id} ${res} m`, b[0] + 8, b[1] + 14, { c: C.dim, size: 8 }); }
          else U(g, id, b[0] + 7, b[1] - 6, { c: A(C.ink, .8), size: 8.5 });
        }
      });
      // the readout
      const y = h - 34, rms = cnt ? Math.sqrt(sum / cnt) : 0;
      T(g, `Affine, least squares · ${M.g.length} control points · RMS ${cnt === M.g.length ? M.rms : '…'} m`, 14, y, { c: C.ink, size: narrow ? 11 : 12, w: 500, max: w - 28 });
      T(g, narrow ? 'Lamp: the scan’s pixels, fitted. Blue: the crossing today. Red: residual, drawn 8×.' : 'Lamp: each pin and the scan’s own pixel grid, carried onto the ground by the fit. Blue: the same crossing today, from OpenStreetMap. Red: the residual, drawn 8× so it shows.', 14, y + 17, { c: C.dim, size: narrow ? 11 : 12, fam: DISP, max: w - 28 });
      void rms;
    },
  });

  /* ---- 03 A building: the record's form, the sketch it asks for, and the archetype's refusals ---- */
  // Bands from generators/archetypes/frame_dwelling_params.py: WALL_HEIGHT_M, the half storey's 2.1 m headroom
  // under the 0.95 m default knee wall, and a pitch of 25–55°.
  const BAND = { 1: [2.35, 3.4], 1.5: [3.051, 4.6], 2: [4.0, 6.2] };
  function refusal(p) {
    const b = BAND[p.stories];
    if (p.wall < b[0] || p.wall > b[1]) return [`wall_height_m ${p.wall} is outside the ${p.stories === 1.5 ? '1½' : p.stories}-storey band, ${p.stories === 1.5 ? '3.05' : b[0]}–${b[1]} m`, p.stories === 1.5 ? 'a half storey needs 2.1 m of headroom over its 0.95 m knee wall' : 'a storey is built up from the town’s one attested ceiling, 7½ ft'];
    if (p.pitch < 25 || p.pitch > 55) return [`roof_pitch_deg ${p.pitch} is outside 25–55°`, ''];
    return null;
  }
  add('recipe', {
    a: 1.78, am: .62, still: 3,
    controls: [{ key: 'stories', label: 'stories', opts: [['1', '1'], ['1.5', '1½'], ['2', '2']] }, { key: 'wall', label: 'wall_height_m', opts: [['2.9', '2.9'], ['3.6', '3.6'], ['5.5', '5.5']] },
      { key: 'bays', label: 'bays', opts: [['3', '3'], ['5', '5']] }, { key: 'pitch', label: 'roof_pitch_deg', opts: [['30', '30°'], ['38', '38°'], ['50', '50°']] }],
    init() { return { stories: '1', wall: '2.9', bays: '3', pitch: '38', cur: null, lt: 0, hot: {}, prev: {} }; },
    changed(st, t) { ['stories', 'wall', 'bays', 'pitch'].forEach(k => { if (st.prev[k] !== st[k]) st.hot[k] = t; st.prev[k] = st[k]; }); },
    draw(g, w, h, t, st) {
      if (!st.prev.stories) ['stories', 'wall', 'bays', 'pitch'].forEach(k => { st.prev[k] = st[k]; });
      const want = { stories: +st.stories, wall: +st.wall, bays: +st.bays, pitch: +st.pitch }, bad = refusal(want);
      if (!st.cur || reduced) st.cur = { wall: want.wall, pitch: want.pitch };
      const dt = clamp(t - st.lt, 0, .1); st.lt = t; const kf = 1 - Math.exp(-dt * 9);
      st.cur.wall = lerp(st.cur.wall, want.wall, kf); st.cur.pitch = lerp(st.cur.pitch, want.pitch, kf);
      const narrow = w < 640;
      // the record
      const RW = narrow ? w - 28 : w * .42, RH = narrow ? 154 : h - 28, rx = 14, ry = 14;
      panel(g, rx, ry, RW, RH, { fill: A('#07130F', .7) });
      U(g, 'data/structures/heacock_house_monroe.json', rx + 12, ry + 18, { c: C.faint, size: 8, max: RW - 24 });
      const rows = [['archetype', '"frame_dwelling"', null], ['stories', String(want.stories), 'stories'], ['wall_height_m', String(want.wall), 'wall'], ['roof_type', '"gable"', null], ['roof_pitch_deg', String(want.pitch), 'pitch'], ['plan', '"hall_parlour"', null], ['bays', String(want.bays), 'bays'], ['chimneys', '1', null]];
      const lh = narrow ? 15.5 : Math.min(26, (RH - 60) / rows.length), fs = narrow ? 10.5 : Math.min(12.5, RW / 32);
      rows.forEach(([k, v, key], i) => { const y = ry + 40 + i * lh, hot = key && st.hot[key] != null && t - st.hot[key] < 1.4;
        if (hot) { g.fillStyle = A(C.lamp, .16 * (1 - (t - st.hot[key]) / 1.4)); g.fillRect(rx + 6, y - fs - 2, RW - 12, lh); }
        const badKey = bad && (key === 'wall' || (key === 'stories' && bad[0].startsWith('wall'))) ;
        if (i > 0) circ(g, rx + 15, y - fs * .35, 3, GRADE.reconstructed);
        T(g, `"${k}"`, rx + 24, y, { c: C.dim, size: fs }); T(g, v, rx + 24 + RW * (narrow ? .44 : .48), y, { c: badKey ? C.sig : key ? C.acc : C.ink, size: fs, w: 500 }); });
      if (!narrow) { circ(g, rx + 15, ry + RH - 38, 3, GRADE.reconstructed); T(g, 'reconstructed, from Andreas (1884): every value', rx + 24, ry + RH - 34, { c: C.faint, size: 11.5, fam: DISP, max: RW - 36 }); T(g, 'carries its grade, its sources and a note.', rx + 24, ry + RH - 18, { c: C.faint, size: 11.5, fam: DISP, max: RW - 36 }); }
      // the sketch
      const SX = narrow ? 14 : rx + RW + 16, SY = narrow ? ry + RH + 12 : 14, SW = narrow ? w - 28 : w - SX - 14, SH = narrow ? h - SY - 14 : h - 28;
      panel(g, SX, SY, SW, SH, { fill: A(C.panel, .35), stroke: bad ? A(C.sig, .7) : C.edge2 });
      const p = { W: 6.706, D: 9.144, wall: st.cur.wall, pitch: st.cur.pitch, stories: want.stories, bays: want.bays };
      const { F, ridge } = house(p); p.ridge = ridge;
      const span = (p.W + p.D) * .866, k = Math.min((SW - 40) / span, (SH - 80) / (ridge + 1.2 + (p.W + p.D) * .5)) * .92;
      const ox = SX + SW / 2 - (p.W - p.D) * .866 * k / 2, oy = SY + SH - 46 - (p.W + p.D) * .5 * k;
      const Pj = iso(ox, oy, k);
      for (let i = -1; i <= 4; i++) { line(g, [Pj([i * 2.5, -2, 0]), Pj([i * 2.5, 11.5, 0])], A(C.edge2, .25)); line(g, [Pj([-2.5, i * 2.5, 0]), Pj([9.5, i * 2.5, 0])], A(C.edge2, .25)); }
      drawHouse(g, Pj, F, { refused: !!bad }); texture(g, Pj, p, !!bad);
      // dimensions
      if (!bad) { const a = Pj([p.W + .8, p.D, 0]), b = Pj([p.W + .8, p.D, p.wall]); line(g, [a, b], A(C.lamp, .8), 1); U(g, `${p.wall.toFixed(2)} m`, a[0] + 6, (a[1] + b[1]) / 2 + 3, { c: C.lamp, size: 8.5 });
        const r = Pj([p.W, p.D / 2, ridge]); U(g, `ridge ${ridge.toFixed(2)} m`, r[0] + 8, r[1] - 4, { c: C.lamp, size: 8.5 }); }
      if (bad) { const bx = SX + 12, by = SY + 14, bw = SW - 24;
        panel(g, bx, by, bw, narrow ? 54 : 58, { fill: A(C.sig, .16), stroke: A(C.sig, .8) });
        U(g, 'Refused · ParamError · nothing is built', bx + 10, by + 17, { c: C.sig, size: 8.5, max: bw - 20 });
        T(g, bad[0], bx + 10, by + 34, { c: C.ink, size: narrow ? 11 : 12, w: 500, max: bw - 20 }); T(g, bad[1], bx + 10, by + 49, { c: C.dim, size: narrow ? 10.5 : 11.5, fam: DISP, max: bw - 20 }); }
      U(g, 'Sketch of what the record asks for · the mesh is built in Blender', SX + SW / 2, SY + SH - 12, { c: C.faint, size: 8, align: 'center', max: SW - 20 });
    },
  });

  /* ---- 04 Over time: phases, and the one a scene's date resolves (data/structures/*.json) -------- */
  const SCENES = [['1812', 1812.62, '14 Aug 1812'], ['1835', 1835.5, '1 Jul 1835'], ['1871', 1871.77, '8 Oct 1871'], ['1904', 1904.5, '1 Jul 1904']];
  const LIVES = [
    { id: 'sauganash_hotel', name: 'The Sauganash', ph: [['log_1829', 1829, 1832, 'inferred', 'a log house · 1 storey'], ['frame_1831', 1831, 1851.17, 'attested', 'white frame · blue shutters · 2 storeys']] },
    { id: 'heacock_house_monroe', name: 'Heacock’s house', ph: [['documented_1835', 1835, 1836, 'attested', 'built in the street, rolled to its lot']] },
    { id: 'glessner_house', name: 'Glessner House', ph: [['as_built_1887', 1887.92, 1912, 'attested', 'granite, 1800 Prairie']] },
  ];
  add('phases', {
    a: 2.3, am: .78, still: 2,
    controls: [{ key: 'scene', label: 'Scene', opts: SCENES.map(s => [s[0], s[0]]) }],
    init() { return { scene: '1835', auto: true, t0: 0 }; },
    changed(st, t) { st.auto = false; st.t0 = t; },
    draw(g, w, h, t, st) {
      const CYC = 3.2; if (st.auto && !reduced) { const k = SCENES[Math.floor(t / CYC) % 4][0]; if (k !== st.scene) { st.scene = k; st.t0 = t; st.sync?.(); } }
      const narrow = w < 640, y0 = 1806, y1 = 1910, LX = narrow ? 14 : 150, RX = w - 16, X = y => LX + (y - y0) / (y1 - y0) * (RX - LX);
      const sc = SCENES.find(s => s[0] === st.scene), sx = X(sc[1]), since = t - st.t0, sweep = reduced ? 1 : ease(clamp(since / .6, 0, 1));
      // axis
      const ay = h - (narrow ? 112 : 64); line(g, [[LX, ay], [RX, ay]], C.edge2);
      for (let y = 1810; y <= 1910; y += 10) { const x = X(y); line(g, [[x, ay], [x, ay + 5]], C.edge2); if (!narrow || y % 20 === 10) U(g, String(y), x, ay + 18, { c: C.faint, size: 8, align: 'center' }); }
      SCENES.forEach(([id, yr]) => { const x = X(yr), on = id === st.scene; circ(g, x, ay, on ? 5 : 3, on ? C.acc : C.edge2); });
      // the lives
      const top = 30, rowH = narrow ? (ay - top - 10) / LIVES.length : Math.min(52, (ay - top - 16) / LIVES.length);
      const res = [];
      LIVES.forEach((L, i) => { const ry = top + i * rowH + rowH * .5;
        if (narrow) U(g, L.name, LX, ry - 13, { c: C.ink, size: 8.5 }); else T(g, L.name, 14, ry + 4, { c: C.ink, size: 14, fam: DISP, w: 500, max: LX - 24 });
        line(g, [[LX, ry], [RX, ry]], A(C.edge, .5), 1, [2, 4]);
        let hit = null;
        L.ph.forEach(([pid, a, b, conf, what]) => { const xa = X(a), xb = Math.max(X(b), xa + 4), on = sc[1] >= a && sc[1] < b;
          g.fillStyle = A(GRADE[conf], on ? .85 : .3); box(g, xa, ry - 7, xb - xa, 14, 3); g.fill(); if (on) { hit = [pid, what, conf]; g.strokeStyle = C.ink; box(g, xa, ry - 7, xb - xa, 14, 3); g.stroke(); } });
        res.push([L, hit]);
      });
      // the scene cursor
      if (st.last !== st.scene) { st.from = st.at ?? sx; st.last = st.scene; }
      const cx = lerp(st.from ?? sx, sx, sweep); st.at = cx; line(g, [[cx, top - 8], [cx, ay]], A(C.acc, .3 + .6 * sweep), 1.5); U(g, sc[2], cx + (cx > w * .7 ? -6 : 6), top - 12, { c: C.acc, size: 8.5, align: cx > w * .7 ? 'right' : 'left' });
      // what the scene resolves
      const ly = narrow ? ay + 36 : ay + 40;
      if (narrow) res.forEach(([L, hit], i) => { const yy = ly + i * 22; U(g, L.id, 14, yy, { c: hit ? C.ink : C.faint, size: 8, max: w * .5 }); T(g, hit ? `${hit[0]} → .glb` : 'no phase → not in this year', w - 14, yy, { c: hit ? GRADE[hit[2]] : C.faint, size: 10.5, align: 'right', max: w * .45 }); });
      else { const hits = res.filter(r => r[1]);
        T(g, hits.length ? `${st.scene} resolves ${hits.map(([L, h]) => `${L.id}__${h[0]}`).join(', ')}` : `${st.scene}: none of these has a phase covering ${sc[2]}, so none is built for this year`, 14, ly, { c: C.ink, size: 12, w: 500, max: w - 28 });
        T(g, hits.length ? hits.map(([L, h]) => `${L.name}: ${h[1]}`).join(' · ') : 'A record outside its dated range is simply absent: no stand-in, no placeholder.', 14, ly + 18, { c: C.dim, size: 12.5, fam: DISP, max: w - 28 }); }
    },
  });

  /* ---- 05 Things on the street: street furniture laid by rule (tools/lay_prairie_1904_street_furniture.py) */
  const FSTEPS = ['Photographed lamps first, where the photographs put them', 'A lamp at every corner, 1.5 ft inside both curbs', 'The rest of each face at about 160 ft, the two sides staggered', 'Each moved along the parkway, clear of an elm or a carriage walk', 'A stretch a photograph sees whole and empty stays empty', 'Hydrants: every other corner, and mid-block on a 150 m face', 'Poles every 34 m down the alley, sliding clear of coach houses'];
  add('furniture', {
    a: 1.85, am: 1.2, still: 17,
    draw(g, w, h, t) {
      const narrow = w < 640, STEP = 2.3, N = FSTEPS.length, P = N * STEP + 4, ph = reduced ? P - 1 : fract(t / P) * P, cur = Math.min(N - 1, Math.floor(ph / STEP));
      const sp = i => clamp((ph - i * STEP) / .9, 0, 1);
      // world: x 0..240 m, y -68..68 m (avenue along x)
      const top = narrow ? 58 : 40, bot = narrow ? 70 : 44, s = Math.min((w - 28) / 240, (h - top - bot) / 136), ox = (w - 240 * s) / 2, oy = top + (h - top - bot) / 2;
      const Wp = (x, y) => [ox + x * s, oy - y * s];
      const rect = (x0, y0, x1, y1, fill, stroke) => { const [a, b] = Wp(x0, y1), [c, d] = Wp(x1, y0); g.fillStyle = fill; g.fillRect(a, b, c - a, d - b); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.strokeRect(a, b, c - a, d - b); } };
      // ground: lots, walks, parkways, roads
      rect(0, -68, 240, 68, A('#0E2038', .9));
      rect(0, -6, 240, 6, A('#22324A', 1)); rect(6, -68, 20, 68, A('#22324A', 1)); rect(220, -68, 234, 68, A('#22324A', 1));
      [[6, 10], [-10, -6]].forEach(([a, b]) => rect(20, a, 220, b, A('#16402C', .55))); // parkways
      [[10, 12], [-12, -10]].forEach(([a, b]) => rect(20, a, 220, b, A('#3A4A60', .8))); // walks
      rect(20, 62, 220, 67, A('#1A2A40', 1)); rect(20, -67, 220, -62, A('#1A2A40', 1)); // alleys
      line(g, [Wp(20, 6), Wp(220, 6)], A(C.dim, .6)); line(g, [Wp(20, -6), Wp(220, -6)], A(C.dim, .6)); line(g, [Wp(20, -68), Wp(20, 68)], A(C.dim, .35)); line(g, [Wp(220, -68), Wp(220, 68)], A(C.dim, .35));
      // houses, coach houses and carriage walks
      const lots = [[28, 58], [62, 92], [96, 128], [134, 166], [172, 212]];
      lots.forEach(([a, b], i) => { [1, -1].forEach(sg => { rect(a + 2, sg > 0 ? 20 : -42, b - 4, sg > 0 ? 42 : -20, A(C.panel, 1), A(C.edge2, .9)); if ((i + (sg > 0 ? 0 : 1)) % 2 === 0) rect(b - 14, sg > 0 ? 52 : -61, b - 4, sg > 0 ? 61 : -52, A(C.panel, 1), A(C.edge2, .7)); }); });
      const CW = [[95, -1], [131, 1]]; CW.forEach(([x, sg]) => rect(x - 1.5, sg > 0 ? 6 : -20, x + 1.5, sg > 0 ? 20 : -6, A('#3A4A60', .9)));
      // elms on the parkways
      const ELMS = [[33, 1], [52, 1], [84, 1], [112, 1], [147, 1], [166.5, 1], [190, 1], [36, -1], [62, -1], [79, -1], [118, -1], [152, -1], [176, -1], [204, -1]];
      ELMS.forEach(([x, sg]) => { const [a, b] = Wp(x, sg * 8); circ(g, a, b, 3.4 * s, A('#2E6B45', .38), A('#4C9A68', .45)); circ(g, a, b, 1.4, '#4C9A68'); });
      // the lamps, each with the step that places it
      const LAMPS = [
        [120, 9.6, 0, 'pic'], [20.46, 6.46, 1], [219.54, 6.46, 1], [20.46, -6.46, 1], [219.54, -6.46, 1],
        [70, 9.6, 2], [168.5, 9.6, 2, 'elm', 163.6], [45, -9.6, 2], [95, -9.6, 2, 'cw', 99.6], [145, -9.6, 2, 'empty'], [195, -9.6, 2, 'empty'],
      ];
      const emptyOn = sp(4);
      if (emptyOn > 0) { rect(128, -12.4, 220, -6.3, A(C.sky, .14 * emptyOn), A(C.sky, .55 * emptyOn)); if (emptyOn > .5) { const [a, b] = Wp(174, -15.5); U(g, 'seen whole, no post', a, b + 9, { c: A(C.sky, .9), size: 8, align: 'center' }); } }
      LAMPS.forEach(([x, y, st0, tag, x2]) => { const on = sp(st0); if (on <= 0) return;
        let xx = x; if (tag === 'elm' || tag === 'cw') xx = lerp(x, x2, ease(sp(3)));
        let a = 1; if (tag === 'empty') a = 1 - sp(4) * .85;
        const [px, py] = Wp(xx, y), r = Math.max(2.4, 1.1 * s) * (tag === 'empty' && sp(4) > 0 ? 1 : on);
        g.save(); g.globalAlpha = a; circ(g, px, py, r, C.lamp); circ(g, px, py, r + 4 * (1 - on) + 3, null, A(C.lamp, .5)); g.restore();
        if (tag === 'pic') { const pulse = .5 + .5 * Math.sin(t * 4); circ(g, px, py, 9 + pulse * 2, null, A(C.acc, .7)); U(g, 'photographed', px, py - 14, { c: C.acc, size: 8, align: 'center' }); }
        if (tag === 'empty' && sp(4) > .4) { line(g, [[px - 5, py - 5], [px + 5, py + 5]], C.sig, 1.4); line(g, [[px + 5, py - 5], [px - 5, py + 5]], C.sig, 1.4); }
      });
      // hydrants
      [[23.5, 6.45], [120, -6.45]].forEach(([x, y], i) => { const on = sp(5) * (i ? clamp((ph - 5 * STEP - .5) / .6, 0, 1) : 1); if (on <= 0) return; const [px, py] = Wp(x, y); g.fillStyle = C.sig; box(g, px - 3 * on, py - 3 * on, 6 * on, 6 * on, 1.5); g.fill(); });
      // poles in the alleys, and their wires
      const pa = sp(6); if (pa > 0) {
        const poles = [20, 54, 88, 122, 156, 190, 220].map(x => [x, 64.5]); const moved = 3; // the one the rule puts into a coach house
        const P2 = poles.map(([x, y], i) => [x, i === moved ? lerp(y, 66.4, ease(clamp((pa - .6) / .4, 0, 1))) : y]);
        P2.forEach(([x, y], i) => { const on = clamp(pa * 8 - i, 0, 1); if (on <= 0) return; const [px, py] = Wp(x, y); circ(g, px, py, 2.4 * on, C.sky); if (i > 0 && on >= 1) { const [qx, qy] = Wp(...P2[i - 1]); line(g, [[qx, qy], [px, py]], A(C.sky, .7), 1, [3, 2]); } });
        // south alley too, plainly
        [20, 54, 88, 122, 156, 190, 220].forEach((x, i) => { const on = clamp(pa * 8 - i, 0, 1); if (on <= 0) return; const [px, py] = Wp(x, -64.5); circ(g, px, py, 2.4 * on, C.sky); if (i > 0 && on >= 1) { const [qx, qy] = Wp(x - 34, -64.5); line(g, [[qx, qy], [px, py]], A(C.sky, .7), 1, [3, 2]); } });
      }
      // the step strip
      U(g, `Rule ${cur + 1} of ${N}`, 14, 20, { c: C.lamp, size: 9 });
      T(g, FSTEPS[cur], narrow ? 14 : 92, narrow ? 40 : 21, { c: C.ink, size: narrow ? 13 : 14, fam: DISP, w: 500, max: w - (narrow ? 28 : 106) });
      // the district's tally, once the rules have all run
      const y = h - (narrow ? 44 : 18), done = ph > N * STEP;
      if (narrow) { T(g, done ? '1904 district: 101 gas lamps · 19 hydrants · 60 poles · 56 wires' : 'Gold: lamps · red: hydrants · blue: poles', 14, y, { c: done ? C.ink : C.dim, size: 11.5, fam: DISP, w: 500, max: w - 28 }); if (done) T(g, '16 attested · 2 inferred · 162 reconstructed', 14, y + 18, { c: C.dim, size: 11.5, fam: DISP, max: w - 28 }); }
      else T(g, done ? 'The 1904 district, all rules run: 101 gas lamps · 19 hydrants · 60 poles · 56 wires — 16 attested, 2 inferred, 162 reconstructed' : 'Gold: gas lamps · red: hydrants · blue: utility poles · green: elms. One block of the rule, drawn to scale.', 14, y, { c: done ? C.ink : C.dim, size: 12, fam: DISP, w: done ? 500 : 400, max: w - 28 });
    },
  });

  /* ---- 08 The contract: a .glb about its own origin, placed by its sidecar (docs/GLB-CONTRACT.md) */
  add('contract', {
    a: 2.1, am: .62, still: 5,
    draw(g, w, h, t) {
      const narrow = w < 640, P = 9, ph = reduced ? 6 : fract(t / P) * P, ROT = 179.435, E = 1439.442, Nn = -3446.041, FW = 15.75, FD = 13.25;
      const gap = 16, L = narrow ? [14, 14, w - 28, (h - 28 - gap - 56) / 2] : [14, 14, (w - 28 - gap) * .46, h - 28 - 50], R = narrow ? [14, 14 + L[3] + gap, w - 28, L[3]] : [14 + L[2] + gap, 14, w - 28 - gap - L[2], L[3]];
      panel(g, ...L, { fill: A(C.panel, .45) }); panel(g, ...R, { fill: A(C.panel, .45) });
      U(g, 'In the .glb · Y-up · metres', L[0] + 10, L[1] + 16, { c: C.faint, size: 8.5 }); U(g, 'In the town · east, north from the datum', R[0] + 10, R[1] + 16, { c: C.faint, size: 8.5, max: R[2] - 20 });
      // left: the mesh about its own origin
      { const hgt = 9, k = Math.min(L[2] / ((FW + FD + 14) * .866), (L[3] - (narrow ? 56 : 104)) / (hgt + 5 + (FD + 7) * .5 + (FW + 6) * .5));
        const Pj = iso(L[0] + 28, L[1] + 34 + Math.max((hgt + 5) * k, (FD + 7) * .5 * k), k), V = (u, v, z = 0) => Pj([u, -v, z]);
        // footprint polygon (u, v) on the ground; v (north) runs into the picture
        const bx = [V(0, 0), V(FW, 0), V(FW, FD), V(0, FD)];
        g.beginPath(); bx.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = A(C.acc, .08); g.fill(); g.strokeStyle = A(C.acc, .7); g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]);
        const up = clamp(ph / 1.4, 0, 1) * hgt;
        if (up > .1) [[V(FW, 0), V(FW, FD), V(FW, FD, up), V(FW, 0, up)], [V(0, 0), V(FW, 0), V(FW, 0, up), V(0, 0, up)], [V(0, 0, up), V(FW, 0, up), V(FW, FD, up), V(0, FD, up)]]
          .forEach(pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = A('#17345A', .9); g.fill(); g.strokeStyle = A(C.acc, .7); g.stroke(); });
        const o = V(0, 0);
        const ax = (p, c, lab, dash, al = 'left', dx = 6, dy = -5) => { line(g, [o, p], c, 1.6, dash); circ(g, p[0], p[1], 2.5, c); U(g, lab, p[0] + (al === 'left' ? dx : -dx), p[1] + dy, { c, size: 8.5, align: al }); };
        ax(V(0, FD + 6), C.sky, narrow ? '−Z = +v · north' : '−Z = +v, north', [4, 3]); ax(V(FW + 5, 0), C.sig, '+X = u', null, 'left', 4, 14); ax(V(0, 0, hgt + 4), C.acc, '+Y up');
        circ(g, o[0], o[1], 4, C.lamp); U(g, '(0, 0)', o[0] - 4, o[1] + 18, { c: C.lamp, size: 8 });
        if (!narrow) { T(g, 'origin  the footprint’s (0, 0), y = 0 at the wall foot', L[0] + 10, L[1] + L[3] - 46, { c: C.lamp, size: 10, max: L[2] - 20 }); T(g, 'node.name  armour_corwith_house_1945_prairie__as_mapped_1904', L[0] + 10, L[1] + L[3] - 30, { c: C.dim, size: 10, max: L[2] - 20 }); T(g, 'node.extras  { structure_id, phase_id }', L[0] + 10, L[1] + L[3] - 14, { c: C.dim, size: 10, max: L[2] - 20 }); }
      }
      // right: the sidecar's placement, north up
      { const cx = R[0] + R[2] * .5, cy = R[1] + R[3] * .56, k = Math.min(R[2], R[3]) / 70;
        const rot = ease(clamp((ph - 1.6) / 2, 0, 1)) * ROT, rr = rot * Math.PI / 180;
        // grid and north arrow
        for (let i = -4; i <= 4; i++) { line(g, [[cx + i * 10 * k, R[1] + 26], [cx + i * 10 * k, R[1] + R[3] - 6]], A(C.edge, .4), .6); line(g, [[R[0] + 6, cy + i * 10 * k], [R[0] + R[2] - 6, cy + i * 10 * k]], A(C.edge, .4), .6); }
        const nx = R[0] + R[2] - 22, ny = R[1] + 40; line(g, [[nx, ny + 16], [nx, ny - 4]], C.ink, 1.4); line(g, [[nx - 4, ny + 2], [nx, ny - 4], [nx + 4, ny + 2]], C.ink, 1.4); U(g, 'N', nx, ny - 9, { c: C.ink, size: 8.5, align: 'center' });
        // uncertainty_m: 20
        circ(g, cx, cy, 20 * k, A(C.lamp, .05), A(C.lamp, .5)); g.setLineDash([]);
        U(g, '± 20 m', cx + 20 * k * .72 + 4, cy + 20 * k * .72 + 10, { c: A(C.lamp, .9), size: 8 });
        // the footprint, turned clockwise from grid north about its own (0, 0)
        const pt = (u, v) => [cx + (u * Math.cos(rr) + v * Math.sin(rr)) * k, cy - (-u * Math.sin(rr) + v * Math.cos(rr)) * k];
        const q = [pt(0, 0), pt(FW, 0), pt(FW, FD), pt(0, FD)]; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = A('#17345A', .9); g.fill(); g.strokeStyle = C.acc; g.lineWidth = 1.2; g.stroke();
        const ua = pt(FW * .9, 0); line(g, [q[0], ua], C.sig, 1.6); circ(g, cx, cy, 4, C.lamp);
        if (rot > 1) { g.beginPath(); g.arc(cx, cy, 12 * k * .5 + 10, -Math.PI / 2, -Math.PI / 2 + rr); g.strokeStyle = A(C.lamp, .7); g.stroke(); }
        U(g, `rotation_deg ${rot.toFixed(1)}`, R[0] + 10, R[1] + 34, { c: C.lamp, size: 9 });
        // where the datum is: 3.73 km away, north-north-west
        const bd = Math.atan2(-E, -Nn), dx = Math.sin(bd), dy = -Math.cos(bd), ex = cx + dx * R[3] * .42, ey = cy + dy * R[3] * .42;
        line(g, [[cx + dx * 26 * k, cy + dy * 26 * k], [ex, ey]], A(C.acc, .6), 1, [3, 3]); circ(g, ex, ey, 3, C.acc); U(g, 'datum · 3.73 km', ex + 6, ey + 3, { c: C.acc, size: 8 });
      }
      // the two lines that place it
      const y = h - (narrow ? 34 : 30), sz = narrow ? 10.5 : 12;
      T(g, `node.position.set(local_e, 0, −local_n)   // ${E}, 0, ${-Nn}`, 14, y, { c: C.ink, size: sz, max: w - 28 });
      T(g, `node.rotation.y = −rotation_deg × π ⁄ 180   // ${(-ROT * Math.PI / 180).toFixed(4)}`, 14, y + 18, { c: C.ink, size: sz, max: w - 28 });
    },
  });
  void MONO; void DISP; void fit;
})();
