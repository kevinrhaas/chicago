/* 4D Chicago public site: the Systems page's live diagrams (Technicians).
   Every <figure data-dia="name"> gets a <canvas> drawn by DIAS[name]. A diagram runs only while it
   is on screen, holds one still frame under prefers-reduced-motion, and redraws on resize.
   The numbers drawn are the renderer's own constants (chicago/4d/renderers/web/js), named beside each. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = { ink: '#ECE6D8', dim: '#A7B4C8', faint: '#6C7C96', edge: '#2A3F63', edge2: '#3E5A86', acc: '#8CF5A8',
    lamp: '#F3A43B', sky: '#7EC8E3', sig: '#D6352B', haz: '#E8C547', scr: '#07130F', panel: '#12233F', page: '#0A1426' };
  const MONO = "'IBM Plex Mono',ui-monospace,Consolas,monospace", DISP = "'Barlow Semi Condensed',system-ui,sans-serif";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const fract = v => v - Math.floor(v);
  const A = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const noise = (t, s = 0) => (Math.sin(t * 2.1 + s) + Math.sin(t * 3.7 + s * 1.7) * .6 + Math.sin(t * 7.3 + s * 2.3) * .3) / 1.9;
  function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function T(g, s, x, y, o = {}) {
    const { c = C.dim, size = 11, w = 400, align = 'left', base = 'alphabetic', fam = MONO, ls = 0, max } = o;
    g.fillStyle = c; g.font = `${w} ${size}px ${fam}`; g.textAlign = align; g.textBaseline = base;
    if ('letterSpacing' in g) g.letterSpacing = ls + 'px';
    g.fillText(s, x, y, max);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
  }
  const U = (g, s, x, y, o = {}) => T(g, String(s).toUpperCase(), x, y, { ls: 1.2, size: 10, ...o });
  function box(g, x, y, w, h, r = 5) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function panel(g, x, y, w, h, { stroke = C.edge2, fill = A(C.panel, .7), r = 5, lw = 1 } = {}) {
    box(g, x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }
  function line(g, pts, c, lw = 1, dash) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); }
  function circ(g, x, y, r, fill, stroke, lw = 1) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } }
  function wires(g, x1, y1, x2, y2, c, t, lw = 1.4) { // a curved wire with signal flowing along it
    g.beginPath(); const mx = (x1 + x2) / 2; g.moveTo(x1, y1); g.bezierCurveTo(mx, y1, mx, y2, x2, y2);
    g.strokeStyle = A(c, .28); g.lineWidth = lw; g.stroke();
    g.setLineDash([3, 9]); g.lineDashOffset = -t * 34; g.strokeStyle = c; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  }
  // A little person, drawn at a size: whole (head, body, legs that walk), a silhouette, or a flat card.
  function person(g, x, y, h, { c = C.ink, phase = 0, kind = 'whole', a = 1 } = {}) {
    g.save(); g.globalAlpha = a;
    if (kind === 'card') { g.fillStyle = A(c, .55); g.fillRect(x - h * .16, y - h, h * .32, h); g.strokeStyle = c; g.lineWidth = 1; g.strokeRect(x - h * .16, y - h, h * .32, h); g.restore(); return; }
    const s = Math.sin(phase) * h * .12;
    if (kind === 'silhouette') { g.fillStyle = c; box(g, x - h * .1, y - h * .78, h * .2, h * .5, h * .08); g.fill(); circ(g, x, y - h * .88, h * .1, c); line(g, [[x - h * .05, y - h * .3], [x - h * .05 + s * .6, y]], c, Math.max(1.5, h * .08)); line(g, [[x + h * .05, y - h * .3], [x + h * .05 - s * .6, y]], c, Math.max(1.5, h * .08)); g.restore(); return; }
    const lw = Math.max(1.2, h * .07);
    circ(g, x, y - h * .9, h * .1, c);
    line(g, [[x, y - h * .78], [x, y - h * .38]], c, lw);
    line(g, [[x, y - h * .7], [x - s, y - h * .45]], c, lw); line(g, [[x, y - h * .7], [x + s, y - h * .45]], c, lw);
    line(g, [[x, y - h * .38], [x - s, y]], c, lw); line(g, [[x, y - h * .38], [x + s, y]], c, lw);
    g.restore();
  }
  function meterH(g, x, y, w, h, v, c) { g.fillStyle = A(C.edge, .55); box(g, x, y, w, h, 2); g.fill(); if (v > 0.002) { g.fillStyle = c; box(g, x, y, Math.max(2, w * clamp(v, 0, 1)), h, 2); g.fill(); } }
  function meterV(g, x, y, w, h, v, c) {
    const n = 12, gap = 2, bh = (h - gap * (n - 1)) / n, lit = Math.round(clamp(v, 0, 1) * n);
    for (let i = 0; i < n; i++) { g.fillStyle = i < lit ? (i > 9 ? C.lamp : c) : A(C.edge, .5); g.fillRect(x, y + h - (i + 1) * bh - i * gap, w, bh); }
  }

  // The first of several labels that fits a width, in a face and size.
  function fit(g, opts, width, size = 12, fam = DISP, w = 500) { g.font = `${w} ${size}px ${fam}`; return opts.find(o => g.measureText(o).width <= width) ?? ''; }
  const DIAS = {};

  /* ---- Hero: rings of detail around the visitor, sound rippling from a passing team ------------ */
  DIAS.hero = {
    fill: true, still: 6,
    init() { const r = seeded(1904); return { dots: Array.from({ length: 190 }, () => ({ a: r() * Math.PI * 2, d: Math.sqrt(r()) * 1.15, v: (r() - .5) * .02, p: r() * 6 })) }; },
    draw(g, w, h, t, st) {
      const narrow = w < 760, cx = narrow ? w * .62 : w * .72, cy = narrow ? h * .7 : h * .55, R = Math.max(w, h) * (narrow ? .55 : .42);
      const rings = [[.16, 'WHOLE FIGURE', C.acc], [.42, 'SHARED BODY', C.sky], [1, 'CARD', C.faint]];
      rings.forEach(([f, l, c]) => { circ(g, cx, cy, R * f, null, A(c, .35)); U(g, l, cx + R * f * .71 + 6, cy - R * f * .71, { c: A(c, .8), size: 9 }); });
      const sw = t * .5;
      if (g.createConicGradient) { const cg = g.createConicGradient(sw - .9, cx, cy); cg.addColorStop(0, 'rgba(140,245,168,0)'); cg.addColorStop(.14, 'rgba(140,245,168,.10)'); cg.addColorStop(.145, 'rgba(140,245,168,0)'); g.fillStyle = cg; circ(g, cx, cy, R, cg); }
      st.dots.forEach(p => {
        const a = p.a + t * p.v, x = cx + Math.cos(a) * p.d * R, y = cy + Math.sin(a) * p.d * R * .62;
        const dd = Math.hypot((x - cx) / R, (y - cy) / (R * .62));
        let diff = fract((Math.atan2(y - cy, x - cx) - (sw - .9 + .14 * Math.PI * 2)) / (Math.PI * 2)); const lit = Math.max(0, 1 - diff * 6);
        if (dd < .16) person(g, x, y, 15, { c: C.ink, phase: t * 6 + p.p, a: .9 });
        else if (dd < .42) person(g, x, y, 8, { c: C.sky, kind: 'silhouette', a: .55 + lit * .4 });
        else if (dd < 1) circ(g, x, y, 1.4, A(C.dim, .35 + lit * .5));
      });
      circ(g, cx, cy, 4, C.acc); circ(g, cx, cy, 9, null, A(C.acc, .6));
      const sx = cx - R * .6 + fract(t / 14) * R * 1.2, sy = cy + R * .2;
      for (let k = 0; k < 4; k++) { const ph = fract(t / 1.6 + k / 4); circ(g, sx, sy, 6 + ph * R * .3, null, A(C.lamp, .35 * (1 - ph))); }
      g.fillStyle = C.lamp; g.fillRect(sx - 7, sy - 3, 14, 6);
    },
  };

  /* ---- 01 Sound in space: the falloff every street sound shares --------------------------------
     hoof-contact-events.js TEAM_FALLOFF 1.5; reach 48 m (wheels) / 40 m (hooves); street-talk.js hear_m 22,
     level 0.6; the 1904 brougham's wheels 0.18, hooves 0.3 (docs/AUDIO.md, T-3587). */
  DIAS.falloff = {
    a: 16 / 9.2, am: .66, still: 3.2,
    draw(g, w, h, t) {
      const narrow = w < 560, M = narrow ? { x: 0, y: 0, w, h: w * .82 } : { x: 0, y: 0, w: h, h };
      const s = Math.min(M.w, M.h) / 2 / 54, ox = M.x + M.w / 2, oy = M.y + M.h / 2;
      const X = x => ox + x * s, Y = y => oy + y * s;
      g.save(); g.beginPath(); g.rect(M.x, M.y, M.w, M.h); g.clip();
      // ground: house fronts, the walk, the carriageway, elms at the kerb
      g.fillStyle = A(C.edge, .35); for (let x = -60; x < 60; x += 17) g.fillRect(X(x), Y(-42), 13 * s, 36 * s);
      g.fillStyle = A(C.edge2, .14); g.fillRect(X(-60), Y(5), 120 * s, 7 * s);
      line(g, [[X(-60), Y(5)], [X(60), Y(5)]], A(C.edge2, .8)); line(g, [[X(-60), Y(12)], [X(60), Y(12)]], A(C.edge2, .8));
      for (let x = -48; x < 60; x += 14) circ(g, X(x), Y(4.2), 3.2 * s, A(C.acc, .08), A(C.acc, .22));
      const lx = Math.sin(t / 20 * Math.PI * 2) * 24, ly = 2.6;
      const cxp = -80 + fract(t / 9) * 160, cyp = 8.5;
      const chat = [14, 1.2], robin = [-34, 4.2];
      // rings about the listener
      [[22, C.sky, 'TALK 22 M', null], [40, C.lamp, 'HOOVES 40 M', null], [48, C.lamp, 'WHEELS 48 M', [4, 5]]].forEach(([r, c, l, d]) => {
        g.beginPath(); g.arc(X(lx), Y(ly), r * s, 0, Math.PI * 2); g.setLineDash(d || []); g.strokeStyle = A(c, .45); g.lineWidth = 1; g.stroke(); g.setLineDash([]);
        U(g, l, X(lx), Y(ly) - r * s - 4, { c: A(c, .85), size: 9, align: 'center' });
      });
      const dist = (x, y) => Math.hypot(x - lx, y - ly);
      const dc = dist(cxp, cyp), dt = dist(...chat), dr = dist(...robin);
      const gain = (lv, d, reach) => (d >= reach ? 0 : lv * (1 - d / reach) ** 1.5);
      const gW = gain(.18, dc, 48), gH = gain(.3, dc, 40), gT = gain(.6, dt, 22);
      const phrase = fract(t / 7) < .3, gR = phrase ? .08 : 0;
      [[cxp, cyp, Math.max(gW, gH), C.lamp], [...chat, gT, C.sky], [...robin, gR * 3, C.acc]].forEach(([x, y, v, c]) => { if (v > .005) line(g, [[X(lx), Y(ly)], [X(x), Y(y)]], A(c, clamp(v * 2.2, .08, .9)), 1.2, [2, 4]); });
      // the brougham and pair
      g.fillStyle = C.lamp; g.fillRect(X(cxp) - 2.2 * s, Y(cyp) - 1 * s, 4.4 * s, 2 * s); g.fillStyle = A(C.lamp, .7); g.fillRect(X(cxp) + 2.8 * s, Y(cyp) - 1.1 * s, 3.6 * s, .9 * s); g.fillRect(X(cxp) + 2.8 * s, Y(cyp) + .2 * s, 3.6 * s, .9 * s);
      // the two talking, and the robin's elm
      circ(g, X(chat[0] - .6), Y(chat[1]), 3.2, C.sky); circ(g, X(chat[0] + .6), Y(chat[1]), 3.2, C.sky);
      if (gT > 0) for (let k = 0; k < 2; k++) { const ph = fract(t / 1.2 + k / 2); circ(g, X(chat[0]), Y(chat[1]), 4 + ph * 18, null, A(C.sky, .5 * (1 - ph))); }
      circ(g, X(robin[0]), Y(robin[1]), 3, phrase ? C.acc : A(C.acc, .4));
      if (phrase) for (let k = 0; k < 2; k++) { const ph = fract(t * 1.4 + k / 2); circ(g, X(robin[0]), Y(robin[1]), 3 + ph * 14, null, A(C.acc, .6 * (1 - ph))); }
      // the listener
      circ(g, X(lx), Y(ly), 5.5, C.ink); circ(g, X(lx), Y(ly), 10, null, A(C.ink, .5));
      U(g, 'YOU', X(lx), Y(ly) + 22, { c: C.ink, align: 'center', size: 9 });
      g.restore();
      line(g, narrow ? [[0, M.h], [w, M.h]] : [[M.w, 0], [M.w, h]], C.edge);
      // the meters
      const P = narrow ? { x: 16, y: M.h + 18, w: w - 32 } : { x: M.w + 22, y: 26, w: w - M.w - 40 };
      U(g, 'What you hear, this frame', P.x, P.y + 4, { c: C.acc });
      const rows = [['Hooves', `${dc.toFixed(1)} m`, gH, C.lamp], ['Wheels', `${dc.toFixed(1)} m`, gW, C.haz], ['Overheard chat', `${dt.toFixed(1)} m`, gT, C.sky], ['Robin, a placed call', phrase ? 'calling' : 'between calls', gR, C.acc]];
      const rh = narrow ? 34 : clamp((h - 150) / 4, 30, 40);
      rows.forEach(([n, d, v, c], i) => {
        const y = P.y + 22 + i * rh;
        T(g, n, P.x, y + 10, { c: C.ink, size: 13, fam: DISP, w: 500 }); T(g, d, P.x + P.w, y + 10, { c: C.faint, size: 10, align: 'right' });
        meterH(g, P.x, y + 16, P.w - 44, 7, v / .6, c); T(g, v.toFixed(2), P.x + P.w, y + 23, { c: C.dim, size: 10, align: 'right' });
      });
      // the curve
      const py = P.y + 26 + rows.length * rh, ph = narrow ? h - py - 34 : h - py - 40, pw = P.w;
      if (ph > 40) {
        line(g, [[P.x, py], [P.x, py + ph], [P.x + pw, py + ph]], C.edge2);
        const curve = (lv, reach, c) => { const pts = []; for (let d = 0; d <= 50; d += 1) pts.push([P.x + d / 50 * pw, py + ph - gain(lv, d, reach) / .6 * ph]); line(g, pts, A(c, .8), 1.5); };
        curve(.6, 22, C.sky); curve(.3, 40, C.lamp); curve(.18, 48, C.haz);
        circ(g, P.x + Math.min(dc, 50) / 50 * pw, py + ph - gH / .6 * ph, 3.5, C.lamp); circ(g, P.x + Math.min(dt, 50) / 50 * pw, py + ph - gT / .6 * ph, 3.5, C.sky);
        U(g, '0', P.x, py + ph + 13, { c: C.faint, size: 9 }); U(g, '50 m', P.x + pw, py + ph + 13, { c: C.faint, size: 9, align: 'right' });
        T(g, 'gain = level × (1 − d ⁄ reach)^1.5', P.x + pw, py + 2, { c: C.dim, size: 11, align: 'right' });
      }
    },
  };

  /* ---- 01 The buses: five sliders, and the voice that ducks the rest -------------------------- */
  DIAS.mixer = {
    a: 16 / 8.6, am: .78, still: 4.6,
    draw(g, w, h, t) {
      const narrow = w < 560;
      const buses = [
        ['Effects', 'hooves · wheels · harness · tools', C.lamp],
        ['Ambience', 'birds · insects · wind · river · lake', C.acc],
        ['Music', 'the era’s playlist, or the jaunt’s cue', C.sky],
        ['Narration', 'two narrators · street voices', C.ink],
      ];
      const cyc = fract(t / 10) * 10, speaking = cyc > 3 && cyc < 7.6;
      const duck = speaking ? clamp((cyc - 3) * 3, 0, 1) * clamp((7.6 - cyc) * 3, 0, 1) : 0;
      const lv = [.55 + .25 * noise(t * 1.7, 1), (.5 + .12 * noise(t, 2)) * (1 - .6 * duck), (.62 + .1 * noise(t * .7, 3)) * (1 - .6 * duck), speaking ? .62 + .25 * Math.abs(noise(t * 4, 4)) : 0];
      const top = 34, rowH = (h - top - 16) / 4;
      const srcW = narrow ? 0 : w * .3, bx = narrow ? 14 : srcW + 34, bw = narrow ? w * .5 : w * .25, mx = narrow ? w * .66 : w * .7, mw = narrow ? w * .18 : w * .12, mh = h * .5, my = top + (h - top - 16 - mh) / 2;
      U(g, narrow ? 'Buses' : 'Sources → buses → master', 14, 22, { c: C.acc });
      buses.forEach(([n, s, c], i) => {
        const y = top + i * rowH + 6, bh = rowH - 12;
        if (!narrow) { T(g, s, 14, y + bh / 2 + 4, { c: C.dim, size: 12, fam: DISP, max: srcW }); wires(g, srcW + 4, y + bh / 2, bx, y + bh / 2, c, t); }
        panel(g, bx, y, bw, bh, { stroke: i === 3 && speaking ? C.ink : C.edge2 });
        T(g, n, bx + 12, y + (narrow ? 18 : bh / 2 + 5), { c: C.ink, size: 15, fam: DISP, w: 500 });
        if (narrow) T(g, s, bx + 12, y + 32, { c: C.faint, size: 10, fam: DISP, max: bw - 40 });
        meterV(g, bx + bw - 20, y + 6, 8, bh - 12, lv[i], c);
        if ((i === 1 || i === 2) && duck > .1) { U(g, 'ducked', bx + bw - 30, y + 14, { c: A(C.lamp, duck), size: 9, align: 'right' }); }
        wires(g, bx + bw, y + bh / 2, mx, my + mh / 2, c, t);
      });
      panel(g, mx, my, mw, mh, { stroke: C.acc });
      T(g, 'Master', mx + mw / 2, my + 20, { c: C.ink, size: 15, fam: DISP, w: 500, align: 'center' });
      const mv = clamp((lv[0] + lv[1] + lv[2] + lv[3]) / 2.6, 0, 1);
      meterV(g, mx + mw / 2 - 10, my + 32, 8, mh - 44, mv, C.acc); meterV(g, mx + mw / 2 + 2, my + 32, 8, mh - 44, mv * .96, C.acc);
      const ox = mx + mw + (w - mx - mw) / 2, oy = my + mh / 2;
      line(g, [[mx + mw, oy], [ox - 14, oy]], A(C.acc, .5), 1.4);
      g.beginPath(); g.moveTo(ox - 12, oy - 6); g.lineTo(ox - 6, oy - 6); g.lineTo(ox + 2, oy - 13); g.lineTo(ox + 2, oy + 13); g.lineTo(ox - 6, oy + 6); g.lineTo(ox - 12, oy + 6); g.closePath(); g.fillStyle = C.ink; g.fill();
      for (let k = 0; k < 3; k++) { const ph = fract(t * 1.3 + k / 3); g.beginPath(); g.arc(ox + 4, oy, 6 + ph * 16, -.7, .7); g.strokeStyle = A(C.ink, .6 * (1 - ph)); g.lineWidth = 1.2; g.stroke(); }
      U(g, speaking ? 'A voice speaks: music and ambience dip under it' : 'Every bus has its own slider in Settings › Sound', w - 14, h - 10, { c: speaking ? C.lamp : C.faint, size: 9, align: 'right' });
    },
  };

  /* ---- 02 A jaunt's sound, stop by stop (narration.js, recorded-audio.js § scoreCueFor) -------- */
  DIAS.timeline = {
    a: 16 / 6.4, am: .78, still: 9.5,
    draw(g, w, h, t) {
      const narrow = w < 560, L = narrow ? 14 : 98, R = w - 14, total = 24, X = u => L + u / total * (R - L);
      const where = [[0, 4, 'Flight to stop 1'], [4, 9, 'Stop 1'], [9, 11, ''], [11, 16, 'Stop 2'], [16, 18, ''], [18, 21, 'Stop 3'], [21, 24, 'Closing scene']];
      const voice = [[.4, 3.8, 'Opening'], [4.2, 7.6, 'Stop 1'], [11.2, 14.8, 'Stop 2'], [18.2, 20.6, 'Stop 3'], [21.2, 23.4, 'Closing']];
      const music = [[0, 4, C.lamp, 'opening cue'], [4, 11, C.acc, 'bed, looping'], [11, 16, C.sky, 'the stop’s own cue'], [16, 21, C.acc, 'bed'], [21, 23.6, C.lamp, 'closing, once']];
      const u = reduced ? 12.4 : fract(t / 18) * total;
      const lanes = narrow ? [52, 128, 214] : [44, 108, 186], lh = narrow ? 30 : 34;
      const lab = (s, y) => (narrow ? U(g, s, L, y - 8, { c: C.faint, size: 9 }) : U(g, s, 14, y + lh / 2 + 4, { c: C.faint, size: 9 }));
      lab('Where', lanes[0]); lab('Narrator', lanes[1]); lab('Score', lanes[2]);
      where.forEach(([a, b, n]) => { const on = u >= a && u < b; panel(g, X(a) + 1, lanes[0], X(b) - X(a) - 2, lh, { fill: n ? A(on ? C.acc : C.panel, on ? .16 : .7) : 'transparent', stroke: n ? (on ? C.acc : C.edge2) : null, r: 4 }); if (n && X(b) - X(a) > 46) T(g, n, (X(a) + X(b)) / 2, lanes[0] + lh / 2 + 4, { c: on ? C.ink : C.dim, size: narrow ? 11 : 13, fam: DISP, w: 500, align: 'center', max: X(b) - X(a) - 6 }); if (!n) line(g, [[X(a) + 4, lanes[0] + lh / 2], [X(b) - 4, lanes[0] + lh / 2]], C.edge2, 1, [2, 3]); });
      voice.forEach(([a, b, n]) => { const on = u >= a && u < b; panel(g, X(a), lanes[1], X(b) - X(a), lh, { fill: on ? A(C.ink, .16) : A(C.panel, .8), stroke: on ? C.ink : C.edge2, r: 4 });
        const k = Math.floor((X(b) - X(a) - 12) / 4); for (let j = 0; j < k; j++) { const hh = (.25 + .6 * Math.abs(noise(j * .7, a))) * (lh - 12) * (on && j / k < (u - a) / (b - a) ? 1 : .45); g.fillStyle = on ? C.ink : C.faint; g.fillRect(X(a) + 6 + j * 4, lanes[1] + lh / 2 - hh / 2, 2, hh); }
        if (!narrow && X(b) - X(a) > 60) U(g, n, X(a) + 6, lanes[1] - 6, { c: on ? C.ink : C.faint, size: 9 }); });
      const ducked = v => voice.some(([a, b]) => v >= a && v < b);
      music.forEach(([a, b, c, n]) => { const pts = [], ptsB = []; for (let v = a; v <= b; v += .08) { const amp = (.55 + .3 * Math.abs(noise(v * 3, a))) * (ducked(v) ? .38 : 1) * (lh / 2 - 2); pts.push([X(v), lanes[2] + lh / 2 - amp]); ptsB.push([X(v), lanes[2] + lh / 2 + amp]); }
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); ptsB.reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = A(c, u >= a && u < b ? .55 : .22); g.fill();
        if (X(b) - X(a) > 70) U(g, n, X(a) + 4, lanes[2] + lh + 14, { c: u >= a && u < b ? c : C.faint, size: 9, max: X(b) - X(a) - 10 }); });
      U(g, 'rest', X(23.7), lanes[2] + lh / 2 + 3, { c: C.faint, size: 8, align: 'center' });
      line(g, [[X(u), lanes[0] - 12], [X(u), lanes[2] + lh + 4]], C.acc, 1.5); circ(g, X(u), lanes[0] - 12, 3, C.acc);
      const st = where.find(([a, b]) => u >= a && u < b), sp = ducked(u);
      U(g, `${st && st[2] ? st[2] : 'walking on'}${sp ? ' · narrator speaking · score ducked' : ''}`, w - 14, 22, { c: sp ? C.ink : C.dim, size: 9, align: 'right' });
    },
  };

  /* ---- 02 A clip is keyed by its words (narration.js textKey, street-talk.js streetKey) --------- */
  DIAS.hashkey = {
    a: 16 / 7.6, am: .86, still: 3.2,
    init() {
      const st = { lines: [['Good morning.', 'maid'], ['Good morning.', 'coachman'], ['Good morning, sir.', 'maid']], hex: {} };
      const all = ['Good morning.', 'Good morning, sir.', 'Mind the horses.', 'Fine day for it.'];
      if (crypto?.subtle && window.TextEncoder) all.forEach(s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(b => { st.hex[s] = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); st.redraw?.(); }).catch(() => {}));
      return st;
    },
    draw(g, w, h, t, st) {
      const narrow = w < 560, k = Math.floor(t / 4.5) % 3, p = fract(t / 4.5) * 4.5;
      const [words, voice] = st.lines[k], hx = s => (st.hex[s] || '…').slice(0, 12);
      const index = [['Good morning.', 'maid'], ['Good morning.', 'coachman'], ['Mind the horses.', 'coachman'], ['Fine day for it.', 'lady']];
      const hit = index.findIndex(([s, v]) => s === words && v === voice);
      const typed = words.slice(0, Math.floor(clamp(p / .9, 0, 1) * words.length));
      const cols = narrow ? null : [14, w * .27, w * .5, w * .79];
      const B = narrow
        ? { a: [14, 52, w - 28, 50], b: [14, 122, w - 28, 44], c: [14, 186, w - 28, 120], d: [14, 326, w - 28, Math.min(90, h - 340)] }
        : { a: [cols[0], 44, cols[1] - cols[0] - 22, h - 70], b: [cols[1], 44, cols[2] - cols[1] - 22, h - 70], c: [cols[2], 44, cols[3] - cols[2] - 22, h - 70], d: [cols[3], 44, w - cols[3] - 14, h - 70] };
      const head = (bx, s, c = C.faint) => U(g, s, bx[0], bx[1] - 8, { c, size: 9 });
      // the words and the voice
      panel(g, ...B.a); head(B.a, 'The words, the voice');
      T(g, `“${typed}${p < .9 ? '▍' : ''}”`, B.a[0] + 12, B.a[1] + (narrow ? 22 : B.a[3] / 2 - 4), { c: C.ink, size: narrow ? 15 : 17, fam: DISP, w: 500, max: B.a[2] - 20 });
      U(g, `voice · ${voice}`, B.a[0] + 12, B.a[1] + (narrow ? 40 : B.a[3] / 2 + 18), { c: C.sky, size: 9 });
      // the hash
      panel(g, ...B.b, { stroke: p > .9 && p < 1.8 ? C.acc : C.edge2 }); head(B.b, 'SHA-256 of the words');
      let shown = hx(words);
      if (p > .9 && p < 1.8) { const r = seeded(Math.floor(t * 20)); shown = shown.split('').map((ch, i) => (i / 12 < (p - .9) / .9 ? ch : '0123456789abcdef'[Math.floor(r() * 16)])).join(''); }
      if (p >= .9) T(g, shown + '…', B.b[0] + 12, B.b[1] + (narrow ? 27 : B.b[3] / 2 + 5), { c: C.acc, size: narrow ? 13 : 14 });
      // the index
      panel(g, ...B.c); head(B.c, 'The recordings’ index');
      const rh = (B.c[3] - 12) / index.length;
      index.forEach(([s, v], i) => {
        const y = B.c[1] + 6 + i * rh, scan = p > 1.8 && p < 2.6 && Math.floor((p - 1.8) / .8 * index.length) === i, found = p >= 2.6 && i === hit;
        if (scan || found) { g.fillStyle = A(found ? C.acc : C.sky, found ? .18 : .1); g.fillRect(B.c[0] + 4, y, B.c[2] - 8, rh - 2); }
        T(g, hx(s).slice(0, 8), B.c[0] + 12, y + rh / 2 + 4, { c: found ? C.acc : C.dim, size: 11 });
        U(g, v, B.c[0] + B.c[2] - 12, y + rh / 2 + 4, { c: found ? C.acc : C.faint, size: 9, align: 'right' });
      });
      // the clip
      panel(g, ...B.d, { stroke: p >= 2.6 ? (hit >= 0 ? C.acc : C.lamp) : C.edge2 }); head(B.d, 'What plays');
      if (p >= 2.6) {
        if (hit >= 0) {
          const n = Math.floor((B.d[2] - 24) / 4), cy = B.d[1] + B.d[3] / 2 + (narrow ? 0 : -8);
          for (let j = 0; j < n; j++) { const on = j / n < (p - 2.6) / 1.6; const hh = (.2 + .8 * Math.abs(noise(j * .5, k * 3 + (voice === 'maid' ? 0 : 9)))) * Math.min(34, B.d[3] * .4); g.fillStyle = on ? C.acc : A(C.acc, .3); g.fillRect(B.d[0] + 12 + j * 4, cy - hh / 2, 2, hh); }
          U(g, `the ${voice}’s recording`, B.d[0] + 12, B.d[1] + B.d[3] - 12, { c: C.acc, size: 9 });
        } else {
          T(g, 'Silent', B.d[0] + 12, B.d[1] + (narrow ? 30 : B.d[3] / 2 - 4), { c: C.lamp, size: 18, fam: DISP, w: 500 });
          T(g, 'until the new words are voiced', B.d[0] + 12, B.d[1] + (narrow ? 50 : B.d[3] / 2 + 16), { c: C.dim, size: 12, fam: DISP, max: B.d[2] - 20 });
        }
      }
      if (!narrow) for (let i = 0; i < 3; i++) { const x = [B.a, B.b, B.c][i]; const x1 = x[0] + x[2] + 3, x2 = x1 + 16, y = x[1] + x[3] / 2; line(g, [[x1, y], [x2, y]], A(C.acc, .6), 1.2); line(g, [[x2 - 5, y - 4], [x2, y], [x2 - 5, y + 4]], A(C.acc, .6), 1.2); }
      U(g, ['Same words, the maid’s voice: her clip', 'Same words, the coachman’s voice: his own clip', 'Changed words: a new key, so the old clip never plays'][k], 14, 22, { c: C.dim, size: 9, max: w - 28 });
    },
  };

  /* ---- 03 Which story, which questions (tales.js, asks.js) ------------------------------------ */
  DIAS.story = {
    a: 16 / 9.4, am: .58, still: 2.6,
    draw(g, w, h, t) {
      const narrow = w < 640, Lw = narrow ? w : w * .52, Ah = narrow ? 316 : h;
      const rungs = ['Their own story, not yet told to you', 'From their roles’ library, untold to you, leaning to their temper', 'One they haven’t told, heard longest ago from anyone', 'All told: the one they told you longest ago'];
      const cases = [['Frances Glessner', 0, 'Monday mornings'], ['A maid on the Avenue', 1, 'Thursday afternoon'], ['A maid you have talked to often', 2, 'Polishing the silver']];
      const k = Math.floor(t / 5.5) % cases.length, p = fract(t / 5.5) * 5.5, [who, stop, title] = cases[k];
      U(g, 'Tell me a story · ' + who, 14, 22, { c: C.acc, max: Lw - 28 });
      const top = 36, rh = Math.min(48, (Ah - top - 64) / 4), rw = Lw - 28;
      const at = clamp(Math.floor(p / .7), 0, stop);
      rungs.forEach((s, i) => {
        const y = top + i * (rh + 6), checked = p > (i + 1) * .7, ok = i === stop, on = i === at;
        panel(g, 14, y, rw, rh, { stroke: checked && ok ? C.acc : on ? C.ink : C.edge2, fill: checked && ok ? A(C.acc, .1) : A(C.panel, .7) });
        U(g, String(i + 1), 26, y + rh / 2 + 4, { c: C.faint, size: 10 });
        T(g, s, 44, y + rh / 2 + 4, { c: i <= at ? C.ink : C.dim, size: narrow ? 12 : 13, fam: DISP, max: rw - 70 });
        if (checked && i <= stop) T(g, ok ? '✓' : '×', 14 + rw - 14, y + rh / 2 + 5, { c: ok ? C.acc : C.faint, size: 14, align: 'right' });
      });
      const ty = top + at * (rh + 6) + rh / 2; circ(g, 14 + rw - 34, ty, 5, C.acc);
      if (p > (stop + 1) * .7 + .2) {
        const y = top + 4 * (rh + 6) + 4; panel(g, 14, y, rw, 34, { stroke: C.acc, fill: A(C.acc, .08) });
        T(g, `“${title}”`, 26, y + 22, { c: C.ink, size: 15, fam: DISP, w: 500 }); U(g, 'told, and remembered', 14 + rw - 12, y + 21, { c: C.acc, size: 9, align: 'right' });
      }
      // Ask a question: five, then follow-ups, then a name to find
      const ax = narrow ? 14 : Lw + 10, ay = narrow ? Ah + 12 : 0, aw = narrow ? w - 28 : w - Lw - 24;
      U(g, 'Ask a question · a maid, 1904', ax, ay + 22, { c: C.sky, max: aw });
      const qs = ['What time do you start in the morning?', 'Where are you from?', 'Is it hard to learn English?', 'What’s the house at the corner of Eighteenth like?', 'Does the house have a telephone?'];
      const q = fract(t / 7) * 7, qh = narrow ? 24 : Math.min(30, (h - 150) / 6);
      qs.forEach((s, i) => { const y = ay + 36 + i * (qh + 4), pick = i === 3 && q > 1; panel(g, ax, y, aw, qh, { stroke: pick ? C.sky : C.edge2, fill: pick ? A(C.sky, .12) : A(C.panel, .7), r: qh / 2 }); T(g, s, ax + 12, y + qh / 2 + 4, { c: pick ? C.ink : C.dim, size: 12, fam: DISP, max: aw - 24 }); });
      const by = ay + 36 + 5 * (qh + 4) + 6;
      if (q > 1.6) { for (let j = 0; j < 3; j++) { const ww = (aw - 20) * [.95, .8, .55][j] * clamp((q - 1.6 - j * .25) / .5, 0, 1); g.fillStyle = A(C.dim, .35); g.fillRect(ax + 10, by + j * 9, ww, 4); } }
      if (q > 3) { const y = by + 32; panel(g, ax, y, aw * .55, qh, { stroke: q > 4 ? C.sky : C.edge2, fill: A(C.panel, .8), r: qh / 2 }); T(g, 'Who works there?', ax + 12, y + qh / 2 + 4, { c: C.ink, size: 12, fam: DISP }); U(g, 'follow-up', ax + aw * .55 + 8, y + qh / 2 + 4, { c: C.faint, size: 9 }); }
      if (q > 4.6) { const y = by + 36 + qh + 4; panel(g, ax, y, aw, qh + 6, { stroke: C.acc, fill: A(C.acc, .1) }); T(g, 'Find Martha L. (Mattie) Williamson  →', ax + 12, y + qh / 2 + 7, { c: C.acc, size: 13, fam: DISP, w: 500, max: aw - 20 }); }
    },
  };

  /* ---- 03 A person's day: Christine Nelson of the Glessner household, 1904 -------------------
     data/humans/instances/1904/hi_pa1904_glessner_john_j_c1900_christine_nelson_1904.json,
     behaviour.day: the summer and winter variants, hour by hour. */
  DIAS.day = {
    a: 16 / 9, am: .64, still: 10.6,
    controls: [{ key: 'season', label: 'Day', opts: [['summer', 'June to August'], ['winter', 'December to February']] }],
    init() { return { season: 'summer' }; },
    draw(g, w, h, t, st) {
      const days = {
        summer: [[0, 10, 'in'], [10, 11.5, 'walk'], [11.5, 14.5, 'in'], [14.5, 15.5, 'work'], [15.5, 18.5, 'in'], [18.5, 19.5, 'walk'], [19.5, 24, 'in']],
        winter: [[0, 10, 'in'], [10, 10.5, 'walk'], [10.5, 14.5, 'in'], [14.5, 15, 'work'], [15, 18.5, 'in'], [18.5, 19, 'walk'], [19, 24, 'in']],
      };
      const spans = days[st.season], hr = reduced ? 10.6 : fract(t / 16) * 24, cur = spans.find(([a, b]) => hr >= a && hr < b);
      const narrow = w < 560, cx = narrow ? w / 2 : h * .55, cy = narrow ? w * .46 : h / 2, R = narrow ? w * .36 : h * .38;
      const col = { in: A(C.edge2, .55), walk: C.acc, work: C.lamp };
      const ang = v => (v / 24) * Math.PI * 2 - Math.PI / 2;
      spans.forEach(([a, b, k]) => { g.beginPath(); g.arc(cx, cy, R, ang(a) + .01, ang(b) - .01); g.strokeStyle = col[k]; g.lineWidth = k === 'in' ? 10 : 16; g.stroke(); });
      for (let i = 0; i < 24; i++) { const a = ang(i), r1 = R + 14, r2 = R + (i % 6 ? 18 : 22); line(g, [[cx + Math.cos(a) * r1, cy + Math.sin(a) * r1], [cx + Math.cos(a) * r2, cy + Math.sin(a) * r2]], i % 6 ? C.edge2 : C.dim); }
      [0, 6, 12, 18].forEach(i => { const a = ang(i); T(g, String(i).padStart(2, '0'), cx + Math.cos(a) * (R + 34), cy + Math.sin(a) * (R + 34) + 4, { c: C.faint, size: 10, align: 'center' }); });
      const a = ang(hr); line(g, [[cx, cy], [cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16)]], C.ink, 1.5); circ(g, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 5, C.ink);
      const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 6) * 10;
      T(g, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, cx, cy - 4, { c: C.ink, size: Math.min(34, R * .38), fam: DISP, w: 300, align: 'center' });
      U(g, cur[2] === 'in' ? 'indoors' : cur[2] === 'walk' ? 'out walking' : 'out at work', cx, cy + 18, { c: cur[2] === 'in' ? C.dim : col[cur[2]], align: 'center', size: 10 });
      // the house and its street
      const S = narrow ? { x: 14, y: w * .96, w: w - 28, h: h - w * .96 - 12 } : { x: h * 1.12, y: 30, w: w - h * 1.12 - 16, h: h - 50 };
      const gy = S.y + S.h * .78, hx = S.x + S.w * .12, hw = S.w * .48, hh2 = S.h * .62;
      panel(g, hx, gy - hh2, hw, hh2, { fill: A(C.edge, .45), stroke: C.edge2, r: 2 });
      g.fillStyle = A(C.lamp, hr > 18 || hr < 6 ? .35 : .08); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.fillRect(hx + 10 + i * (hw - 20) / 3, gy - hh2 + 12 + j * hh2 * .32, (hw - 40) / 3, hh2 * .18);
      const dx = hx + hw * .72, dw = hw * .16, dh = hh2 * .34, inside = cur[2] === 'in';
      g.fillStyle = inside ? A(C.acc, .3) : A(C.panel, .9); g.fillRect(dx, gy - dh, dw, dh); g.strokeStyle = inside ? C.acc : C.edge2; g.strokeRect(dx, gy - dh, dw, dh);
      line(g, [[S.x, gy], [S.x + S.w, gy]], C.edge2);
      if (inside) { const tw = Math.min(S.w - 8, 190); panel(g, Math.min(dx - 20, S.x + S.w - tw), gy - hh2 - 36, tw, 28, { stroke: C.acc, fill: A(C.page, .85), r: 14 }); T(g, 'Ask for Christine Nelson', Math.min(dx - 20, S.x + S.w - tw) + tw / 2, gy - hh2 - 18, { c: C.acc, size: 12, fam: DISP, w: 500, align: 'center' }); }
      else { const prog = (hr - cur[0]) / (cur[1] - cur[0]); const px = dx + dw / 2 + (prog < .5 ? prog * 2 : (1 - prog) * 2) * (S.x + S.w - dx - 20) * (cur[2] === 'work' ? .25 : 1); person(g, px, gy + S.h * .12, S.h * .26, { c: col[cur[2]], phase: t * 7 }); }
      U(g, 'Christine Nelson · Glessner household · 1904', S.x, S.y + S.h - 2, { c: C.faint, size: 9, max: S.w });
    },
  };

  /* ---- 04 People at every distance (humans.js DRAW_M 140, FACE_M 20, SHADOW_M 30; crowd.js MID, FAR) */
  DIAS.tiers = {
    a: 16 / 7.4, am: .86, still: 4,
    controls: [{ key: 'tier', label: 'Detail', opts: [['full', 'Full'], ['balanced', 'Balanced'], ['light', 'Light']] }],
    init() { return { tier: 'full', mid: 110, far: 600 }; },
    draw(g, w, h, t, st) {
      const MIDE = { full: 110, balanced: 90, light: 70 }, FARE = { full: 600, balanced: 450, light: 320 };
      st.mid = lerp(st.mid, MIDE[st.tier], reduced ? 1 : .08); st.far = lerp(st.far, FARE[st.tier], reduced ? 1 : .08);
      if (Math.abs(st.mid - MIDE[st.tier]) > .5 || Math.abs(st.far - FARE[st.tier]) > .5) st.redraw?.();
      const narrow = w < 560, L = 16, R = w - 16, X = d => L + Math.sqrt(d / 680) * (R - L);
      const yA = narrow ? 70 : 64, yB = narrow ? h * .58 : h * .62, bh = 26;
      // axis
      const ya = h - 22; line(g, [[L, ya], [R, ya]], C.edge2);
      [0, 20, 50, 100, 200, 400, 600].forEach(d => { line(g, [[X(d), ya - 4], [X(d), ya + 4]], C.edge2); if (!narrow || d !== 20) U(g, d + (d === 600 ? ' m' : ''), X(d), ya + 16, { c: C.faint, size: 9, align: d ? 'center' : 'left' }); });
      // row A: figures the day built near you
      U(g, 'People the day placed near you', L, yA - 12, { c: C.acc, size: 9 });
      panel(g, X(0), yA, X(140) - X(0), bh, { stroke: C.acc, fill: A(C.acc, .14), r: 3 });
      T(g, fit(g, ['Whole figure: skinned, dressed, haired, to 140 m', 'Whole figure, to 140 m', 'Whole figure'], X(140) - X(0) - 14), X(0) + 8, yA + 17, { c: C.ink, size: 12, fam: DISP, w: 500 });
      [[20, 'face holds still'], [30, 'no shadow']].forEach(([d, s], i) => { line(g, [[X(d), yA - 2], [X(d), yA + bh + 10 + i * 12]], A(C.ink, .5), 1, [2, 2]); T(g, s + ' ›', X(d) + 3, yA + bh + 12 + i * 12, { c: C.dim, size: 10 }); });
      // row B: everyone else out of doors
      U(g, 'Everyone else out of doors', L, yB - 12, { c: C.sky, size: 9 });
      line(g, [[X(0), yB + bh / 2], [X(28), yB + bh / 2]], C.edge2, 1, [2, 3]);
      panel(g, X(28), yB, X(st.mid) - X(28), bh, { stroke: C.sky, fill: A(C.sky, .14), r: 3 });
      panel(g, X(st.mid), yB, X(st.far) - X(st.mid), bh, { stroke: C.faint, fill: A(C.faint, .14), r: 3 });
      T(g, fit(g, ['One shared body per dress, walked on the GPU', 'Shared body, walked on the GPU', 'Shared body', 'Body'], X(st.mid) - X(28) - 12), X(28) + 6, yB + 17, { c: C.ink, size: 12, fam: DISP, w: 500 });
      T(g, fit(g, ['A card from one atlas, eight headings', 'A card from one atlas', 'Card'], X(st.far) - X(st.mid) - 12), X(st.mid) + 6, yB + 17, { c: C.ink, size: 12, fam: DISP, w: 500 });
      U(g, `${Math.round(st.mid)} m`, X(st.mid), yB + bh + 14, { c: C.sky, size: 9, align: 'center' }); U(g, `${Math.round(st.far)} m`, X(st.far), yB + bh + 14, { c: C.faint, size: 9, align: 'center' });
      // a walker heading out and back along row B, and one near you on row A
      const d = 30 + (1 - Math.cos(fract(t / 12) * Math.PI * 2)) / 2 * 640, x = X(d), py = yB - 6;
      const kind = d < st.mid ? 'silhouette' : d < st.far ? 'card' : null;
      if (kind) person(g, x, py, 24, { c: kind === 'card' ? C.dim : C.sky, kind, phase: t * 6 }); else { U(g, 'not drawn', x, py - 6, { c: C.faint, size: 9, align: 'center' }); }
      line(g, [[x, py + 4], [x, ya]], A(C.ink, .18), 1, [1, 3]);
      const dn = 6 + (1 - Math.cos(fract(t / 9) * Math.PI * 2)) / 2 * 120; person(g, X(dn), yA - 4, 30, { c: C.ink, phase: t * 6 });
      U(g, `${Math.round(d)} m`, x, ya - 8, { c: C.ink, size: 9, align: 'center' });
    },
  };

  /* ---- 04 The cloth queue: nearest first (humans.js createHumanAssets acquire(rank), PRs 2447/2458) */
  DIAS.cloth = {
    a: 16 / 9.6, am: .74, still: 3.6,
    controls: [{ key: 'order', label: 'Queue', opts: [['near', 'Nearest first'], ['fifo', 'First come']] }],
    init() { return { order: 'near', t0: 0 }; },
    changed(st, t) { st.t0 = t; },
    draw(g, w, h, t, st) {
      const jobs = [
        { n: 'Crowd body · coachman · far', d: 60, lod: 3 }, { n: 'Crowd body · gentleman · far', d: 90, lod: 3 },
        { n: 'Figure · lady · level 1', d: 40, lod: 1 }, { n: 'Crowd body · maid · far', d: 35, lod: 3, dress: 'maid' },
        { n: 'Figure · maid · level 0', d: 4, lod: 0, dress: 'maid', near: true }, { n: 'Crowd body · boy · far', d: 120, lod: 3 },
      ];
      const order = st.order === 'near' ? [...jobs].sort((a, b) => a.d - b.d) : jobs;
      const JOB = 1.1, run = Math.max(0, (t - (st.t0 || 0))) % (JOB * jobs.length + 2.4), doneN = Math.floor(run / JOB), cur = order[doneN];
      const done = new Set(order.slice(0, doneN));
      const narrow = w < 600;
      // the street, seen from the camera
      const S = { x: 14, y: 30, w: narrow ? w - 28 : w * .44, h: narrow ? h * .4 : h - 54 };
      panel(g, S.x, S.y, S.w, S.h, { fill: A(C.panel, .45) });
      U(g, 'From the camera', S.x, S.y - 10, { c: C.faint, size: 9 });
      const hz = S.y + S.h * .38; line(g, [[S.x, hz], [S.x + S.w, hz]], C.edge2);
      line(g, [[S.x + S.w * .5, hz], [S.x + 4, S.y + S.h - 4]], C.edge, 1); line(g, [[S.x + S.w * .5, hz], [S.x + S.w - 4, S.y + S.h - 4]], C.edge, 1);
      const far = [[.62, 90], [.42, 60], [.56, 40], [.33, 120]];
      far.forEach(([fx, d]) => { const sc = 1 / (d / 20), y = hz + S.h * .62 * sc * .5; person(g, S.x + S.w * fx, y, Math.max(5, S.h * .9 * sc * .4), { c: C.dim, kind: 'silhouette', phase: t * 5 }); });
      const maidDone = done.has(jobs[4]), interim = !maidDone && done.has(jobs[3]);
      const mx = S.x + S.w * .3, my = S.y + S.h - 10, mh = S.h * .56;
      if (maidDone) person(g, mx, my, mh, { c: C.acc, phase: t * 4 });
      else if (interim) { person(g, mx, my, mh, { c: A(C.sky, .8), kind: 'silhouette', phase: t * 4 }); U(g, 'a ready coarser level, for now', mx + mh * .25, my - mh * .6, { c: C.sky, size: 9, max: S.w * .6 }); }
      else { g.strokeStyle = A(C.lamp, .8); g.lineWidth = 1; const r = seeded(7); for (let i = 0; i < 14; i++) { const ax = mx + (r() - .5) * mh * .4, ay = my - r() * mh, bx = ax + (r() - .5) * mh * .3, by = ay + (r() - .5) * mh * .3; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(ax + (r() - .5) * 20, by - 10); g.closePath(); g.stroke(); } U(g, 'waiting: a box of triangles', mx + mh * .25, my - mh * .6, { c: C.lamp, size: 9, max: S.w * .6 }); }
      U(g, 'maid, 4 m', mx, my + 4, { c: C.ink, size: 9, align: 'center', base: 'top' });
      // the queue
      const Q = narrow ? { x: 14, y: S.y + S.h + 34, w: w - 28 } : { x: S.x + S.w + 24, y: 30, w: w - S.w - 52 };
      U(g, st.order === 'near' ? 'The cloth queue · nearest first' : 'The cloth queue · first come, first served', Q.x, Q.y - 10, { c: st.order === 'near' ? C.acc : C.lamp, size: 9, max: Q.w });
      const rh = narrow ? 26 : Math.min(32, (h - 110) / 6);
      order.forEach((j, i) => {
        const y = Q.y + i * (rh + 4), isCur = j === cur, isDone = done.has(j);
        panel(g, Q.x, y, Q.w, rh, { stroke: isCur ? C.ink : j.near ? A(C.acc, .7) : C.edge2, fill: isDone ? A(C.acc, .08) : A(C.panel, .7), r: 4 });
        if (isCur) { g.fillStyle = A(C.ink, .12); g.fillRect(Q.x + 1, y + 1, (Q.w - 2) * fract(run / JOB), rh - 2); }
        T(g, j.n, Q.x + 10, y + rh / 2 + 4, { c: isDone ? C.faint : j.near ? C.ink : C.dim, size: 12, fam: DISP, w: j.near ? 600 : 400, max: Q.w - 74 });
        U(g, isDone ? 'dressed' : `${j.d} m`, Q.x + Q.w - 10, y + rh / 2 + 4, { c: isDone ? C.acc : C.faint, size: 9, align: 'right' });
      });
      const py = Q.y + 6 * (rh + 4) + 8;
      if (cur) { const stage = ['ease', 'tension', 'edges', 'layers'][Math.min(3, Math.floor(fract(run / JOB) * 4))]; U(g, `working: ${stage}`, Q.x, py + 10, { c: C.ink, size: 9 }); }
      const at = order.indexOf(jobs[4]) + 1; U(g, `near maid dressed at ${(at * JOB).toFixed(1)} s`, Q.x + Q.w, py + 10, { c: st.order === 'near' ? C.acc : C.lamp, size: 9, align: 'right' });
    },
  };

  /* ---- 05 The device profile (device-profile.js read → measure → classify → decide) ---------- */
  DIAS.profile = {
    a: 16 / 8.2, am: .6, still: 4.5,
    controls: [{ key: 'dev', label: 'Example device', opts: [['phone', 'Phone'], ['tablet', 'Strong tablet'], ['office', 'Office PC'], ['desk', 'Desktop'], ['gamer', 'Gaming PC']] }],
    init() { return { dev: 'phone', auto: true, t0: 0 }; },
    changed(st, t) { st.auto = false; st.t0 = t; },
    draw(g, w, h, t, st) {
      const D = {
        phone: { touch: 1, cls: 'standard', sig: ['Apple GPU', '16384', 'ASTC · ETC2', '6 cores', '—', '390×844 ×3'] },
        tablet: { touch: 1, cls: 'strong', sig: ['Apple M-series GPU', '16384', 'ASTC · ETC2', '8 cores', '—', '1024×1366 ×2'] },
        office: { touch: 0, cls: 'weak', sig: ['Intel UHD Graphics 630', '16384', 'BC7', '6 cores', '8 GB', '1920×1080 ×1'] },
        desk: { touch: 0, cls: 'standard', sig: ['NVIDIA GeForce GTX', '32768', 'BC7', '8 cores', '8 GB', '2560×1440 ×1'] },
        gamer: { touch: 0, cls: 'strong', sig: ['NVIDIA GeForce RTX', '32768', 'BC7', '16 cores', '8 GB', '3840×2160 ×1.5'] },
      };
      const keys = Object.keys(D), CYC = 6.5;
      if (st.auto) { const k = keys[Math.floor(t / CYC) % keys.length]; if (k !== st.dev) { st.dev = k; st.sync?.(); } }
      const p = st.auto ? fract(t / CYC) * CYC : Math.min(CYC, t - st.t0), d = D[st.dev];
      const table = d.touch ? { weak: ['light', 1], standard: ['light', 1], strong: ['balanced', 1.5] } : { weak: ['balanced', 1], standard: ['full', 1.5], strong: ['full', 2] };
      const cores = parseInt(d.sig[3], 10), [detail, sharp] = table[d.cls], tex = d.touch || d.cls === 'weak' ? 'light' : 'full';
      const workers = d.cls === 'weak' ? 1 : Math.max(1, Math.min(d.cls === 'strong' ? 6 : 4, cores - 1)), diet = d.touch || d.cls === 'weak';
      const narrow = w < 600, cols = narrow ? 1 : 4, gap = 14, cw = narrow ? w - 28 : (w - 28 - gap * 3) / 4;
      const ch = narrow ? (h - 40 - gap * 3) / 4 : h - 60;
      const pos = i => (narrow ? [14, 30 + i * (ch + gap)] : [14 + i * (cw + gap), 36]);
      const heads = ['1 · Read', '2 · Measure', '3 · Class', '4 · Choose'], live = [p < 1.6, p >= 1.6 && p < 2.8, p >= 2.8 && p < 3.4, p >= 3.4];
      heads.forEach((s, i) => { const [x, y] = pos(i); panel(g, x, y, cw, ch, { stroke: live[i] ? C.acc : C.edge2 }); U(g, s, x + 10, y + 16, { c: live[i] ? C.acc : C.faint, size: 9 }); if (!narrow && i < 3) { const ax = x + cw + 2, ay = y + ch / 2; line(g, [[ax, ay], [ax + gap - 4, ay]], A(C.acc, .6)); } });
      // read
      { const [x, y] = pos(0), L = ['GPU', 'max texture', 'compressed', 'cores', 'memory hint', 'screen × dpr'], n = Math.floor(clamp(p / 1.4, 0, 1) * 6 + .001), lh = Math.min(18, (ch - 26) / 6);
        const two = cw < 240, rH = two ? Math.min(38, (ch - 30) / 6) : lh;
        L.forEach((s, i) => { if (i >= n) return; const yy = y + 30 + i * rH; if (two) { U(g, s, x + 10, yy + 8, { c: C.faint, size: 8 }); T(g, d.sig[i], x + 10, yy + 22, { c: C.ink, size: 11, max: cw - 20 }); } else { U(g, s, x + 10, yy + lh * .6, { c: C.faint, size: 8 }); T(g, d.sig[i], x + cw - 10, yy + lh * .6, { c: C.ink, size: 10.5, align: 'right', max: cw * .58 }); } }); }
      // measure
      { const [x, y] = pos(1), fp = clamp((p - 1.6) / .6, 0, 1), vp = clamp((p - 2.0) / .6, 0, 1), bw = cw - 20, by = y + (narrow ? 28 : ch * .3);
        U(g, 'fill pass', x + 10, by, { c: C.faint, size: 8 }); meterH(g, x + 10, by + 6, bw, 8, fp, C.acc);
        U(g, 'vertex pass', x + 10, by + 30, { c: C.faint, size: 8 }); meterH(g, x + 10, by + 36, bw, 8, vp, C.acc);
        if (!narrow) T(g, 'at most one second, off screen', x + 10, by + 70, { c: C.dim, size: 11, fam: DISP, max: bw }); }
      // class
      { const [x, y] = pos(2), on = p >= 2.8; ['weak', 'standard', 'strong'].forEach((c, i) => { const yy = narrow ? y + 30 + i * 20 : y + ch * .28 + i * 34, lit = on && c === d.cls;
        circ(g, x + 18, yy, 5, lit ? C.acc : A(C.edge2, .6)); if (lit) circ(g, x + 18, yy, 9, null, A(C.acc, .5)); U(g, c, x + 32, yy + 4, { c: lit ? C.ink : C.faint, size: 10 }); });
        if (on && !narrow) T(g, d.touch ? 'touch-first: a phone or tablet' : 'a computer', x + 10, y + ch - 14, { c: C.dim, size: 11, fam: DISP, max: cw - 20 }); }
      // choose
      { const [x, y] = pos(3), on = p >= 3.4, rows = [['detail', detail], ['sharpness', `${sharp}×`], ['textures', tex], ['workers', String(workers)], ['memory diet', diet ? 'on' : 'off']], lh = Math.min(22, (ch - 26) / 5);
        rows.forEach(([k, v], i) => { const yy = y + 28 + i * lh + lh * .6; U(g, k, x + 10, yy, { c: C.faint, size: 8 }); if (on) T(g, v, x + cw - 10, yy, { c: C.acc, size: 12, align: 'right', w: 500 }); }); }
      U(g, 'Example devices · the class and choices are the renderer’s own rules', w - 14, 22, { c: C.faint, size: 8.5, align: 'right', max: w - 28 });
    },
  };

  /* ---- 05 The frame governor (frame-governor.js: scale, pace, shadow; neutral after restFrames 3) */
  DIAS.governor = {
    a: 16 / 8, am: .9, still: 2.2,
    draw(g, w, h, t) {
      const narrow = w < 560, L = narrow ? 14 : 112, R = w - 14, pxs = narrow ? 120 : 170; // pixels per second
      const lab = (s, y, c) => (narrow ? U(g, s, L, y - 6, { c, size: 9 }) : U(g, s, 14, y + 12, { c, size: 9 }));
      const strip = (y, hh, durs, c) => { let x = R - fract(t * 1000 / durs.reduce((a, b) => a + b, 0)) * 0; let acc = 0, i = 0; const fp = pxs * 5, off = (t * fp) % (durs.reduce((a, b) => a + b, 0) / 1000 * fp);
        for (let xx = L - off; xx < R; i++) { const dms = durs[i % durs.length], ww = dms / 1000 * fp; if (xx + ww > L) { const bh = hh * (dms / 34); g.fillStyle = A(c, .7); g.fillRect(Math.max(L, xx + 1), y + hh - bh, Math.min(ww - 2, R - xx), bh); } xx += ww; acc++; } };
      const y1 = narrow ? 40 : 30, sh = narrow ? 30 : 34;
      lab('Uneven', y1, C.lamp); strip(y1, sh, [16.7, 33.3], C.lamp); T(g, '16 · 33 · 16 · 33 ms: reads as stutter', R, y1 - 4, { c: C.dim, size: 10, align: 'right' });
      const y2 = y1 + sh + (narrow ? 34 : 26);
      lab('Governed', y2, C.acc); strip(y2, sh, [33.3], C.acc); T(g, 'a steady 33 ms: reads as smooth', R, y2 - 4, { c: C.dim, size: 10, align: 'right' });
      // moving / resting, the scale, the shadow
      const y3 = y2 + sh + (narrow ? 46 : 40), y4 = h - 26, span = (R - L) / pxs, now = t;
      const moving = s => fract(s / 6) < .62;
      lab('Camera', y3, C.dim);
      for (let x = L; x < R; x += 2) { const s = now - (R - x) / pxs; g.fillStyle = moving(s) ? A(C.sky, .5) : A(C.edge2, .4); g.fillRect(x, y3, 2, 10); }
      U(g, 'moving', R - 4, y3 + 22, { c: C.sky, size: 8, align: 'right' });
      const sy = y3 + 30, shh = y4 - sy - 24;
      lab('Pixel scale', sy, C.dim);
      line(g, [[L, sy], [R, sy]], A(C.edge2, .5), 1, [2, 4]); line(g, [[L, sy + shh], [R, sy + shh]], A(C.edge2, .3), 1, [2, 4]); if (!narrow) { U(g, '× 1.0', L - 8, sy + 3, { c: C.faint, size: 8, align: 'right' }); U(g, '× 0.5', L - 8, sy + shh + 3, { c: C.faint, size: 8, align: 'right' }); }
      const pts = []; for (let x = L; x <= R; x += 3) { const s = now - (R - x) / pxs; let still = 0; if (!moving(s)) still = (s - Math.floor(s / 6) * 6 - 6 * .62) * 60; const sc = moving(s) ? .76 + .03 * Math.sin(s * 2.3) : (still >= 3 ? 1 : .76); pts.push([x, sy + (1 - sc) / .5 * shh]); }
      line(g, pts, C.acc, 2);
      lab('Sun shadow', y4, C.dim);
      const fpx = pxs / 30; let k = 0; for (let x = R - ((now * 30) % 1) * fpx; x > L; x -= fpx, k++) { const s = now - (R - x) / pxs, f = Math.floor(s * 30); const draw = !moving(s) || f % 2 === 0; g.fillStyle = draw ? C.haz : A(C.edge2, .5); g.fillRect(x, y4, Math.max(1.5, fpx - 2), 8); }
      T(g, narrow ? 'moving: shadow every 2nd frame' : 'moving: fewer pixels, the shadow every second frame · at rest: back to full in 3 frames', R, y4 + 22, { c: C.faint, size: 9.5, align: 'right', max: R - L });
    },
  };

  /* ---- 05 Texture residency (texture-residency.js RESIDENCY: enter/leave hysteresis, budget, paced uploads) */
  DIAS.residency = {
    a: 16 / 9, am: .8, still: 6,
    controls: [{ key: 'tier', label: 'Tier', opts: [['full', 'Full'], ['light', 'Light']] }],
    init() { const r = seeded(2598); const hs = []; for (let u = -420; u <= 420; u += 26) for (const v of [-16, 16]) hs.push({ u: u + (r() - .5) * 6, v: v + (r() - .5) * 2, mb: 14 + Math.round(r() * 14), res: false, up: 0 }); for (let u = -400; u <= 400; u += 40) for (const v of [-130, 130]) hs.push({ u: u + r() * 8, v: v + (r() - .5) * 6, mb: 10 + Math.round(r() * 10), res: false, up: 0 }); return { tier: 'full', hs }; },
    draw(g, w, h, t, st) {
      const RZ = { full: { enter: 160, leave: 200, budget: 512, perFrame: 16 }, light: { enter: 70, leave: 90, budget: 256, perFrame: 4 } }[st.tier];
      const narrow = w < 560, mapH = h - 58;
      const sc = narrow ? Math.min((w - 28) / 320, mapH / 900) : Math.min((w - 28) / 900, mapH / 320);
      const cx = w / 2, cy = 14 + mapH / 2, P = (u, v) => (narrow ? [cx + v * sc, cy + u * sc] : [cx + u * sc, cy + v * sc]);
      const cam = Math.sin(t / 22 * Math.PI * 2) * 360;
      // streets
      g.strokeStyle = A(C.edge2, .6); g.lineWidth = Math.max(4, 12 * sc); g.beginPath(); g.moveTo(...P(-450, 0)); g.lineTo(...P(450, 0)); g.stroke();
      g.lineWidth = Math.max(2, 6 * sc); for (const v of [-130, 130]) { g.beginPath(); g.moveTo(...P(-450, v - 20)); g.lineTo(...P(450, v - 20)); g.strokeStyle = A(C.edge, .6); g.stroke(); }
      for (let u = -400; u <= 400; u += 100) { g.beginPath(); g.moveTo(...P(u, -160)); g.lineTo(...P(u, 160)); g.strokeStyle = A(C.edge, .5); g.lineWidth = Math.max(2, 5 * sc); g.stroke(); }
      // decide: hysteresis, then the budget nearest first
      const dist = s => Math.hypot(s.u - cam, s.v);
      const want = st.hs.filter(s => { const d = dist(s); return s.res ? d < RZ.leave : d < RZ.enter; }).sort((a, b) => dist(a) - dist(b));
      let spent = 0; const keep = new Set(); for (const s of want) { if (spent + s.mb > RZ.budget) continue; spent += s.mb; keep.add(s); }
      let upload = RZ.perFrame; st.hs.forEach(s => { const k = keep.has(s); if (k && !s.res) { s.res = true; s.up = 0; } if (!k) { s.res = false; s.up = 0; } });
      want.forEach(s => { if (s.res && s.up < s.mb && upload > 0) { const a = Math.min(upload, s.mb - s.up); s.up += reduced ? s.mb : a * .25; upload -= a; } });
      const hw = 16 * sc + 3, hd = 12 * sc + 3;
      st.hs.forEach(s => { const [x, y] = P(s.u, s.v); const ww = narrow ? hd : hw, hh = narrow ? hw : hd; const full = s.res && s.up >= s.mb;
        g.fillStyle = full ? A(C.acc, .75) : s.res ? A(C.sky, .5) : A(C.panel, .9); g.fillRect(x - ww / 2, y - hh / 2, ww, hh);
        g.strokeStyle = full ? C.acc : s.res ? C.sky : A(C.faint, .7); g.lineWidth = 1; g.strokeRect(x - ww / 2, y - hh / 2, ww, hh); });
      const [kx, ky] = P(cam, 0);
      circ(g, kx, ky, RZ.enter * sc, A(C.acc, .04), A(C.acc, .7)); g.setLineDash([4, 5]); circ(g, kx, ky, RZ.leave * sc, null, A(C.sky, .6)); g.setLineDash([]);
      U(g, `in at ${RZ.enter} m`, kx, ky - RZ.enter * sc - 6, { c: C.acc, size: 9, align: 'center' }); U(g, `out past ${RZ.leave} m`, kx, ky - RZ.leave * sc - 6, { c: C.sky, size: 9, align: 'center' });
      circ(g, kx, ky, 5, C.ink); circ(g, kx, ky, 10, null, A(C.ink, .5));
      // the budget
      const by = h - 30, bw = w - 28; U(g, `GPU texture budget · ${Math.round(spent)} of ${RZ.budget} MiB · uploads ≤ ${RZ.perFrame} MiB a frame`, 14, by - 6, { c: C.dim, size: 9, max: bw });
      g.fillStyle = A(C.edge, .6); g.fillRect(14, by, bw, 8); g.fillStyle = C.acc; g.fillRect(14, by, bw * spent / RZ.budget, 8);
      U(g, 'resident', 14, by + 22, { c: C.acc, size: 9 }); U(g, 'uploading', w / 2, by + 22, { c: C.sky, size: 9, align: 'center' }); U(g, 'a 64-texel stand-in', w - 14, by + 22, { c: C.faint, size: 9, align: 'right' });
    },
  };

  /* ---- 05 Occlusion: one whole triangle or nothing (view-occlusion.js, T-2227) ---------------- */
  DIAS.occlusion = {
    a: 16 / 8.6, am: .74, still: 3.4,
    draw(g, w, h, t) {
      const narrow = w < 560, W = narrow ? w : w * .6, H = narrow ? h * .6 : h;
      // a building wall, projected: two triangles sharing the diagonal
      const q = [[W * .14, H * .2], [W * .86, H * .12], [W * .88, H * .86], [W * .12, H * .8]];
      g.beginPath(); g.moveTo(...q[0]); g.lineTo(...q[1]); g.lineTo(...q[2]); g.lineTo(...q[3]); g.closePath(); g.fillStyle = A(C.edge2, .35); g.fill();
      line(g, [q[0], q[1], q[2], q[3], q[0]], C.edge2, 1.2); line(g, [q[0], q[2]], A(C.dim, .7), 1, [4, 4]);
      U(g, 'A wall, as two projected triangles', 14, 22, { c: C.faint, size: 9 });
      const inTri = (p, a, b, c) => { const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]); const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
      const T1 = [q[0], q[1], q[2]], T2 = [q[0], q[2], q[3]];
      const boxes = [{ y: .3, s: .1, sp: 15, ph: 0 }, { y: .48, s: .13, sp: 11, ph: .5 }, { y: .64, s: .08, sp: 19, ph: .2 }];
      let culled = 0, drawn = 0;
      boxes.forEach((b, i) => {
        const bw = W * b.s, bh = bw * .7, x = -bw + fract(t / b.sp + b.ph) * (W + bw * 2), y = H * b.y;
        const cs = [[x + 2, y + 2], [x + bw - 2, y + 2], [x + bw - 2, y + bh - 2], [x + 2, y + bh - 2]];
        const inside = cs.every(p => inTri(p, ...T1)) || cs.every(p => inTri(p, ...T2));
        if (inside) culled++; else drawn++;
        g.setLineDash(inside ? [3, 3] : []); g.strokeStyle = inside ? A(C.faint, .8) : C.acc; g.lineWidth = 1.3; g.strokeRect(x, y, bw, bh); g.setLineDash([]);
        if (!inside) { g.fillStyle = A(C.acc, .12); g.fillRect(x, y, bw, bh); }
        U(g, inside ? 'rejected' : 'drawn', x + bw / 2, y - 5, { c: inside ? C.faint : C.acc, size: 8, align: 'center' });
      });
      T(g, 'Behind it and inside ONE triangle: rejected. Across the seam: drawn anyway.', 14, H - 10, { c: C.dim, size: 11.5, fam: DISP, max: W - 28 });
      // the cloud finding
      const P = narrow ? { x: 14, y: H + 22, w: w - 28, h: h - H - 30 } : { x: W + 10, y: 34, w: w - W - 24, h: h - 50 };
      panel(g, P.x, P.y, P.w, P.h);
      U(g, 'Measured on the cloud machine', P.x + 12, P.y + 18, { c: C.lamp, size: 9, max: P.w - 20 });
      const bx = P.x + 12, bw = P.w - 24, y0 = P.y + (narrow ? 34 : 40);
      U(g, 'main thread, turning', bx, y0 + 6, { c: C.faint, size: 8 });
      g.fillStyle = A(C.lamp, .8); g.fillRect(bx, y0 + 12, bw * .265, 10); g.fillStyle = A(C.dim, .35); g.fillRect(bx + bw * .265 + 2, y0 + 12, bw * .735 - 2, 10);
      T(g, '26.5 % in this one test', bx, y0 + 38, { c: C.ink, size: 12, fam: DISP, w: 500 });
      const fy = y0 + (narrow ? 54 : 70), fmax = 20;
      [['test on', 10.7, C.dim], ['test off', 17, C.acc]].forEach(([n, v, c], i) => { const yy = fy + i * 30; U(g, n, bx, yy, { c: C.faint, size: 8 }); g.fillStyle = c; g.fillRect(bx, yy + 6, bw * .78 * v / fmax, 10); T(g, `${v} fps`, bx + bw * .78 * v / fmax + 6, yy + 15, { c: C.ink, size: 11 }); });
      if (!narrow && P.h > 210) T(g, 'A CPU-bound machine pays more to test than it saves.', bx, P.y + P.h - 14, { c: C.dim, size: 11.5, fam: DISP, max: bw });
    },
  };

  /* ---- 06 Cloud play (chicago/4d/tools/stream: starter, Spot L4 machine, WebRTC stream) -------- */
  DIAS.cloud = {
    a: 16 / 7.6, am: .56, still: 2,
    draw(g, w, h, t) {
      const narrow = w < 600;
      const N = narrow
        ? { you: [14, 30, w - 28, 74], st: [14, h * .3, w * .56, 62], m: [14, h * .52, w - 28, h * .48 - 14] }
        : { you: [14, h * .3, w * .2, h * .44], st: [w * .37, 30, w * .26, 64], m: [w * .7, h * .22, w * .3 - 14, h * .62] };
      const ctr = b => [b[0] + b[2] / 2, b[1] + b[3] / 2];
      // the starter link, dashed
      const [yx, yy] = ctr(N.you), [sx, sy] = ctr(N.st), [mx, my] = ctr(N.m);
      if (narrow) { line(g, [[w * .25, N.you[1] + N.you[3]], [w * .25, N.st[1]]], A(C.sky, .6), 1.2, [3, 4]); line(g, [[w * .25, N.st[1] + N.st[3]], [w * .25, N.m[1]]], A(C.sky, .6), 1.2, [3, 4]); }
      else { line(g, [[yx, N.you[1]], [yx, sy], [N.st[0], sy]], A(C.sky, .6), 1.2, [3, 4]); line(g, [[N.st[0] + N.st[2], sy], [mx, sy], [mx, N.m[1]]], A(C.sky, .6), 1.2, [3, 4]); }
      // the stream: frames down, input up
      const a = narrow ? [w * .86, N.m[1]] : [N.m[0], my + 10], b = narrow ? [w * .86, N.you[1] + N.you[3]] : [N.you[0] + N.you[2], my + 10];
      const a2 = narrow ? [w * .72, N.you[1] + N.you[3]] : [N.you[0] + N.you[2], my - 16], b2 = narrow ? [w * .72, N.m[1]] : [N.m[0], my - 16];
      line(g, [a, b], A(C.acc, .3), 8); line(g, [a2, b2], A(C.lamp, .25), 2);
      for (let k = 0; k < 12; k++) { const f = fract(t * 1.2 + k / 12); const x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f); g.fillStyle = C.acc; g.fillRect(x - 5, y - 3.5, 10, 7); }
      for (let k = 0; k < 4; k++) { const f = fract(t * .8 + k / 4); circ(g, lerp(a2[0], b2[0], f), lerp(a2[1], b2[1], f), 3, C.lamp); }
      if (!narrow) U(g, 'video frames', narrow ? w * .7 + 10 : (a[0] + b[0]) / 2, narrow ? (a[1] + b[1]) / 2 : a[1] + 22, { c: C.acc, size: 9, align: narrow ? 'left' : 'center' });
      if (!narrow) U(g, 'keys · mouse · controller', narrow ? w * .55 - 10 : (a2[0] + b2[0]) / 2, narrow ? (a2[1] + b2[1]) / 2 : a2[1] - 10, { c: C.lamp, size: 9, align: narrow ? 'right' : 'center' });
      // nodes
      panel(g, ...N.you, { stroke: C.ink }); T(g, 'Your browser', N.you[0] + 12, N.you[1] + 24, { c: C.ink, size: 16, fam: DISP, w: 500 });
      T(g, 'any screen: no install, no GPU', N.you[0] + 12, N.you[1] + 44, { c: C.dim, size: 12, fam: DISP, max: N.you[2] - 20 });
      panel(g, ...N.st, { stroke: C.sky }); T(g, 'Starter', N.st[0] + 12, N.st[1] + 24, { c: C.ink, size: 16, fam: DISP, w: 500 });
      T(g, 'finds a free GPU, signs you in once', N.st[0] + 12, N.st[1] + 44, { c: C.dim, size: 12, fam: DISP, max: N.st[2] - 20 });
      panel(g, ...N.m, { stroke: C.acc }); T(g, 'GPU machine · NVIDIA L4', N.m[0] + 12, N.m[1] + 24, { c: C.ink, size: 16, fam: DISP, w: 500, max: N.m[2] - 20 });
      const steps = ['Chrome draws the town, full detail', 'the GPU encodes each frame', 'WebRTC streams it to you'];
      steps.forEach((s, i) => { const y = N.m[1] + 42 + i * 22; if (y > N.m[1] + N.m[3] - 26) return; circ(g, N.m[0] + 18, y - 4, 3, fract(t * .9 - i * .25) < .3 ? C.acc : A(C.acc, .35)); T(g, s, N.m[0] + 28, y, { c: C.dim, size: 12, fam: DISP, max: N.m[2] - 40 }); });
      if (narrow) { g.fillStyle = C.acc; g.fillRect(N.m[0] + 12, N.m[1] + N.m[3] - 50, 10, 7); U(g, 'video frames, down', N.m[0] + 28, N.m[1] + N.m[3] - 43, { c: C.acc, size: 8.5 }); circ(g, N.m[0] + 17, N.m[1] + N.m[3] - 30, 3, C.lamp); U(g, 'keys · mouse · controller, up', N.m[0] + 28, N.m[1] + N.m[3] - 27, { c: C.lamp, size: 8.5 }); }
      U(g, 'ends itself after 10 idle minutes', N.m[0] + 12, N.m[1] + N.m[3] - 12, { c: C.faint, size: 8.5, max: N.m[2] - 20 });
      if (!narrow) U(g, 'stream 60 fps · about 40 ms · 2–7 Mbit/s', 14, h - 12, { c: C.faint, size: 9 });
    },
  };

  /* ---- 07 Light: the sun on the date in force (time-of-day.js; season.js dates) ---------------- */
  DIAS.sun = {
    a: 16 / 8.4, am: .9, still: 0,
    controls: [{ key: 'season', label: 'Season', opts: [['spring', 'Spring'], ['summer', 'Summer'], ['fall', 'Fall'], ['winter', 'Winter']] }],
    init() { return { season: 'summer' }; },
    draw(g, w, h, t, st) {
      const DATES = { spring: [105, '15 Apr'], summer: [182, '1 Jul'], fall: [288, '15 Oct'], winter: [46, '15 Feb'] };
      const GROUND = { spring: '#5f8f52', summer: '#3f7a3c', fall: '#a7743a', winter: '#d7dde6' };
      const lat = 41.88 * Math.PI / 180;
      const elev = (N, hr) => { const dec = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + N) / 365), H = (hr - 12) * 15 * Math.PI / 180; return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)) * 180 / Math.PI; };
      const narrow = w < 560, L = 14, R = w - 14, hz = h * .74, X = hr => L + (hr - 3) / 18 * (R - L), Y = e => hz - e / 75 * (hz - 30);
      const [N, label] = DATES[st.season];
      const hr = reduced ? 10.5 : 3 + fract(t / 14) * 18, e = elev(N, hr);
      const day = clamp((e + 6) / 16, 0, 1), sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, `rgba(${lerp(8, 40, day) | 0},${lerp(14, 90, day) | 0},${lerp(30, 160, day) | 0},.9)`); sky.addColorStop(1, `rgba(${lerp(20, 150, day) | 0},${lerp(24, 170, day) | 0},${lerp(40, 190, day) | 0},.55)`);
      g.fillStyle = sky; g.fillRect(0, 0, w, hz);
      g.fillStyle = A(GROUND[st.season], .55); g.fillRect(0, hz, w, h - hz);
      [6, 9, 12, 15, 18, 21].forEach(v => { line(g, [[X(v), hz], [X(v), hz + 5]], C.dim); U(g, `${String(v).padStart(2, '0')}:00`, X(v), hz + 17, { c: C.dim, size: 9, align: 'center' }); });
      Object.entries(DATES).forEach(([k, [n]]) => { const pts = []; for (let v = 3; v <= 21; v += .1) { const ee = elev(n, v); if (ee > -2) pts.push([X(v), Y(ee)]); } line(g, pts, k === st.season ? A(C.haz, .9) : A(C.ink, .22), k === st.season ? 2 : 1, k === st.season ? null : [3, 4]); });
      // the named times, solved for this date
      const cross = (target, rising) => { let lo = rising ? 3 : 12, hi = rising ? 12 : 23; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; const above = elev(N, mid) > target; if (above === rising) hi = mid; else lo = mid; } return (lo + hi) / 2; };
      [['daybreak', cross(1, true)], ['sunset', cross(1, false)], ['dusk', cross(-6, false)]].forEach(([n, v]) => { line(g, [[X(v), hz - 10], [X(v), hz]], C.lamp, 1.5); U(g, n, X(v), hz - 14, { c: C.lamp, size: 8.5, align: n === 'dusk' ? 'left' : 'center' }); });
      line(g, [[0, hz], [w, hz]], A(C.ink, .5));
      if (e > -1) { circ(g, X(hr), Y(e), 9, C.haz); circ(g, X(hr), Y(e), 16, A(C.haz, .18)); }
      const sh = Math.floor(hr), sm = Math.floor((hr - sh) * 6) * 10;
      U(g, `${label} · ${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')} · sun ${e.toFixed(0)}°`, 14, 22, { c: C.ink, size: 10 });
      if (!narrow) U(g, 'local mean solar time · 10-minute steps', R, 22, { c: C.dim, size: 9, align: 'right' });
      U(g, `${st.season === 'summer' ? 'the scene’s own date' : 'a viewing choice: ground and leaves repainted by uniforms, no recompile'}`, 14, h - 10, { c: st.season === 'winter' ? C.page : C.ink, size: 8.5, max: w - 28 });
    },
  };

  /* ---- 07 The fire clock (fire-clock.js: span, RATES, MOMENTS) --------------------------------- */
  DIAS.fire = {
    a: 16 / 9.6, am: .66, still: 0,
    controls: [{ key: 'rate', label: 'Speed', opts: [['1', '1×'], ['10', '10×'], ['60', '60×'], ['300', '300×'], ['900', '900×']], def: '900' }],
    init() { return { rate: '900', min: 15, last: null }; },
    click(st, x, y) { const hit = (st.hits || []).find(hh => Math.abs(hh.y - y) < 11 && x > hh.x0); if (hit) { st.min = hit.m; st.redraw?.(); } },
    draw(g, w, h, t, st) {
      const S = 20 * 60 + 45, E = (24 + 28) * 60, span = E - S; // minutes from Oct 8 00:00: 20:45 Sun to 04:00 Tue
      const M = [['O’Leary barn', 21 * 60], ['St. Paul’s', 22 * 60 + 30], ['Parmelee stables', 23 * 60 + 30], ['Court House', 25 * 60 + 30], ['Sherman House', 26 * 60 + 5], ['Crosby’s', 26 * 60 + 20], ['North Side', 26 * 60 + 30], ['Water Works', 27 * 60 + 20], ['Tribune', 31 * 60 + 30], ['State Street', 32 * 60], ['Ogden House', 36 * 60], ['Old Cemetery', 42 * 60 + 30]];
      if (st.last != null && !reduced) st.min += (t - st.last) * Number(st.rate) / 60; st.last = t;
      if (st.min > span) st.min = 15; const now = S + st.min;
      const narrow = w < 560, tx = narrow ? 30 : w * .5, ty0 = narrow ? 76 : 30, ty1 = h - 24, Y = m => ty0 + (m - S) / span * (ty1 - ty0);
      line(g, [[tx, ty0], [tx, ty1]], C.edge2, 2);
      line(g, [[tx, ty0], [tx, Y(now)]], C.sig, 3);
      // labels with simple collision avoidance
      st.hits = []; let last = -99;
      M.forEach(([n, m]) => { const y0 = Y(m), y = Math.max(y0, last + 15); last = y; const past = now >= m; line(g, [[tx, y0], [tx + 10, y0], [tx + 18, y]], past ? A(C.sig, .8) : C.edge2); circ(g, tx, y0, 3, past ? C.sig : C.panel, past ? C.sig : C.edge2);
        const hh = Math.floor(m / 60) % 24, mm = m % 60; T(g, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, tx + 22, y + 4, { c: C.faint, size: 10 }); T(g, n, tx + 64, y + 4, { c: past ? C.ink : C.dim, size: 13, fam: DISP, w: past ? 500 : 400 }); st.hits.push({ y, m: m - S, x0: tx - 8 }); });
      // the front, marching
      const fy = Y(now); for (let k = 0; k < 3; k++) { const ph = fract(t * 1.5 + k / 3); circ(g, tx, fy, 4 + ph * 12, null, A(C.sig, .7 * (1 - ph))); } circ(g, tx, fy, 5, C.lamp);
      // the clock
      const day = Math.floor(now / 1440), hh = Math.floor(now / 60) % 24, mm = Math.floor(now % 60);
      const words = `${['Sunday', 'Monday', 'Tuesday'][day]} ${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
      const whole = span * 60 / Number(st.rate), wl = whole >= 3600 ? `${(whole / 3600).toFixed(1).replace('.0', '')} hours` : whole >= 120 ? `${Math.round(whole / 60)} minutes` : `${Math.round(whole)} seconds`;
      if (narrow) { T(g, words, 14, 36, { c: C.ink, size: 22, fam: DISP, w: 300 }); U(g, `${st.rate}× · whole fire in ${wl}`, 14, 54, { c: C.lamp, size: 8.5 }); }
      else { U(g, `October ${8 + day}, 1871`, 14, 40, { c: C.faint, size: 9 }); T(g, words, 14, 80, { c: C.ink, size: Math.min(44, w * .05), fam: DISP, w: 300, max: tx - 40 }); U(g, `at ${st.rate}×, the whole fire passes in ${wl}`, 14, 104, { c: C.lamp, size: 9, max: tx - 40 });
        T(g, 'Tap a stop to jump to it. The clock runs', 14, h - 58, { c: C.dim, size: 12, fam: DISP }); T(g, 'from a quarter hour before the barn', 14, h - 42, { c: C.dim, size: 12, fam: DISP }); T(g, 'catches to the last embers.', 14, h - 26, { c: C.dim, size: 12, fam: DISP }); }
    },
  };

  /* ---- Mounting --------------------------------------------------------------------------------- */
  function mount(fig) {
    const spec = DIAS[fig.dataset.dia]; if (!spec) return;
    const scr = fig.querySelector('.scr') || fig, cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true'); scr.append(cv);
    const g = cv.getContext('2d'); if (!g) return;
    const st = spec.init ? spec.init(fig) : {};
    let w = 0, h = 0, dpr = 1, raf = 0, vis = false, t0 = null, lastT = spec.still ?? 3;
    const draw = tt => { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); spec.draw(g, w, h, tt, st); };
    st.redraw = () => { if (reduced || !vis) draw(lastT); };
    function size() {
      const W = scr.clientWidth; if (!W) return;
      w = W; h = spec.fill ? scr.clientHeight : Math.round(W / (W < 560 ? (spec.am || spec.a) : spec.a));
      dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
      draw(lastT);
    }
    const frame = ts => { raf = 0; if (!vis) return; if (t0 == null) t0 = ts - lastT * 1000; lastT = (ts - t0) / 1000; draw(lastT); raf = requestAnimationFrame(frame); };
    // controls
    const ctl = fig.querySelector('.ctl');
    if (ctl && spec.controls) spec.controls.forEach(c => {
      const lab = document.createElement('span'); lab.className = 'ctl-l'; lab.textContent = c.label; ctl.append(lab);
      const btns = c.opts.map(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.dataset.v = v; b.addEventListener('click', () => { st[c.key] = v; spec.changed?.(st, lastT); sync(); st.redraw(); }); ctl.append(b); return b; });
      const sync = () => btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(st[c.key]))));
      st.sync = sync; sync();
    });
    if (spec.click) cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); spec.click(st, e.clientX - r.left, e.clientY - r.top); });
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(scr); else addEventListener('resize', size);
    size();
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis && !reduced && !raf) { t0 = null; raf = requestAnimationFrame(frame); } }, { rootMargin: '60px 0px' }).observe(fig);
    else { vis = true; if (!reduced) raf = requestAnimationFrame(frame); }
  }
  // Other pages' diagrams (js/extend.js) register here, with the same helpers, before the mount.
  window.Sys = { add: (name, spec) => { DIAS[name] = spec; },
    h: { C, MONO, DISP, clamp, lerp, ease, fract, A, noise, seeded, T, U, box, panel, line, circ, wires, person, meterH, fit } };
  const go = () => document.querySelectorAll('[data-dia]').forEach(mount);
  const domReady = new Promise(r => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', r, { once: true }) : r()));
  Promise.all([domReady, document.fonts ? document.fonts.ready : null]).then(go);
})();
