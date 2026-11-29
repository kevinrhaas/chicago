/* 4D Chicago public site: the Extend page's building viewer (Technicians).
   Reads the same published files the town reads: a year's sidecar index, one structure's sidecar,
   and its web .glb. The card and the footprint plan come from the sidecar alone; the 3D mesh loads
   only when asked, through the town's own vendored three.js (the import map on the page). */

const BASES = ['../4d/data/', 'https://chicago.polecat.live/4d/data/'];
const DEFAULT = { 1835: 'sauganash_hotel', 1904: 'armour_corwith_house_1945_prairie', 1812: 'first_fort_dearborn_blockhouse_se', 1871: 'chicago_water_tower_1871' };
const GRADE = { attested: '#8CF5A8', inferred: '#E8C547', reconstructed: '#E58B7E', documented: '#8CF5A8', conjectural: '#E58B7E' };
const root = document.getElementById('viewer');
if (root) init(root);

function init(el) {
  const $ = s => el.querySelector(s);
  const yearSel = $('#vw-year'), bSel = $('#vw-b'), stage = $('.vw-stage'), plan = $('.vw-plan'), card = $('.vw-card'), src = $('#vw-src');
  const load3d = $('#vw-3d'), confBtn = $('#vw-conf'), note = $('.vw-note');
  let base = null, side = null, three = null, view = null, want3d = false, conf = false, seq = 0;

  async function get(path, kind = 'json') {
    for (const b of base ? [base] : BASES) {
      try { const r = await fetch(b + path, { cache: 'force-cache' }); if (r.ok) { base = b; return kind === 'json' ? r.json() : r; } } catch { /* try the next */ }
    }
    throw new Error('not reachable: ' + path);
  }
  const clean = s => String(s || '').replace(/\s*\((?:[^()]*\bT-\d{3,}[^()]*)\)/g, '').replace(/\s*\(K\d+[^()]*\)/g, '').trim();
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const kb = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  async function pickYear(y, id) {
    const my = ++seq; bSel.disabled = true; bSel.innerHTML = '<option>Loading…</option>';
    try {
      const idx = await get(`sidecars/${y}/index.json`); if (my !== seq) return;
      const list = idx.structures.slice().sort((a, b) => clean(a.name).localeCompare(clean(b.name)));
      bSel.innerHTML = list.map(s => `<option value="${esc(s.id)}" data-sidecar="${esc(s.sidecar)}">${esc(clean(s.name))}</option>`).join('');
      const want = id && list.find(s => s.id === id) ? id : (list.find(s => s.id === DEFAULT[y]) || list[0]).id;
      bSel.value = want; bSel.disabled = false;
      note.textContent = `${list.length} structures in ${y}, from ${base.startsWith('http') ? 'chicago.polecat.live' : 'this site'}`;
      await pickBuilding();
    } catch (e) { note.textContent = 'The published town could not be reached from here. The files are at chicago.polecat.live/4d/data/.'; bSel.innerHTML = ''; }
  }

  async function pickBuilding() {
    const opt = bSel.selectedOptions[0]; if (!opt) return; const my = ++seq;
    card.classList.add('busy');
    try {
      side = await get(opt.dataset.sidecar); if (my !== seq) return;
      renderCard(side); renderSrc(side); drawPlan(side);
      load3d.textContent = 'Load the mesh'; load3d.disabled = false;
      fetch(base + side.asset, { method: 'HEAD' }).then(r => { const n = +r.headers.get('content-length'); if (n && my === seq) { load3d.textContent = `Load the mesh · ${kb(n)}`; load3d.dataset.bytes = n; if (want3d && n < 4e6) show3d(); else if (want3d) showPlan(); } }).catch(() => {});
    } catch (e) { card.innerHTML = '<p class="vw-err">That record could not be read.</p>'; }
    card.classList.remove('busy');
  }

  function renderCard(s) {
    const p = s.placement || {}, r = s.documented_range || {}, g = s.grade || {};
    const tally = {}; Object.values(s.attributes || {}).forEach(a => { const c = a && a.confidence; if (c) tally[c] = (tally[c] || 0) + 1; });
    const chips = Object.entries(tally).map(([c, n]) => `<span class="vw-chip" style="--c:${GRADE[c] || '#A7B4C8'}">${n} ${esc(c)}</span>`).join('');
    const cites = (s.citations || []).slice(0, 3).map(c => `<li><b>${esc(c.tier_label || ('tier ' + c.tier))}</b>${esc(String(c.citation || c.source_id).slice(0, 150))}${String(c.citation || '').length > 150 ? '…' : ''}</li>`).join('');
    const more = (s.citations || []).length > 3 ? `<li class="more">and ${s.citations.length - 3} more in the town's card</li>` : '';
    const year = s.scene || yearSel.value;
    card.innerHTML = `
      <span class="label">${esc(s.archetype || 'structure')} · ${esc(s.phase)}</span>
      <h4>${esc(clean(s.name))}</h4>
      <dl>
        <div><dt>Grade</dt><dd><span class="vw-chip" style="--c:${GRADE[g.value] || '#A7B4C8'}">${esc(g.value || '—')}</span> ${esc(String(g.why || '').slice(0, 90))}</dd></div>
        <div><dt>Stands</dt><dd>${esc(r.from || '?')} to ${esc(r.to || 'after the scene')} <span class="vw-chip" style="--c:${GRADE[r.confidence] || '#A7B4C8'}">${esc(r.confidence || '')}</span></dd></div>
        <div><dt>Placed</dt><dd><code>e ${p.local_e} · n ${p.local_n} · ${p.rotation_deg}°</code> ± ${p.uncertainty_m ?? '?'} m</dd></div>
        <div><dt>Values</dt><dd class="chips">${chips || '—'}</dd></div>
      </dl>
      <ul class="vw-cites">${cites}${more}</ul>
      <a class="btn ghost" href="../4d/${esc(year)}/?nav=inspect:${encodeURIComponent(s.id)}">Open it in ${esc(year)} <svg class="ic" viewBox="0 0 24 24"><path d="M7 17L17 7M8 7h9v9"/></svg></a>`;
  }

  function renderSrc(s) {
    const p = s.placement || {}, at = Object.entries(s.attributes || {}).slice(0, 3);
    const fp = (s.footprint && s.footprint.polygon) || [];
    const lines = [
      `<i>// ${esc((base || BASES[1]).replace(/^\.\.\//, '/'))}${esc(s.asset ? bSel.selectedOptions[0].dataset.sidecar : '')}</i>`,
      '{',
      `  "id": "${esc(s.id)}", "phase": "${esc(s.phase)}",`,
      `  "asset": "<b>${esc(s.asset)}</b>",`,
      `  "placement": { "local_e": <b>${p.local_e}</b>, "local_n": <b>${p.local_n}</b>, "rotation_deg": <b>${p.rotation_deg}</b>, "uncertainty_m": ${p.uncertainty_m} },`,
      `  "footprint": { "polygon": [${fp.slice(0, 4).map(q => `[${q.join(', ')}]`).join(', ')}${fp.length > 4 ? `, … ${fp.length - 4} more` : ''}], "confidence": "${esc(s.footprint && s.footprint.confidence)}" },`,
      '  "attributes": {',
      ...at.map(([k, a], i) => `    "${esc(k)}": { "value": ${esc(JSON.stringify(a && a.value)).slice(0, 60)}, <b>"confidence": "${esc(a && a.confidence)}"</b> }${i < at.length - 1 ? ',' : ''}`),
      `    <i>… ${Math.max(0, Object.keys(s.attributes || {}).length - 3)} more</i> },`,
      `  "citations": [ <i>${(s.citations || []).length} sources, each with its tier and what it does and does not supply</i> ]`,
      '}',
    ];
    src.innerHTML = lines.join('\n');
  }

  // The footprint, in the record's own (u, v) metres: u east, v north, (0, 0) the point `position` names.
  function drawPlan(s) {
    showPlan();
    const cv = plan, W = stage.clientWidth, H = stage.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const poly = (s.footprint && s.footprint.polygon) || []; if (!poly.length) return;
    const us = poly.map(q => q[0]).concat(0), vs = poly.map(q => q[1]).concat(0), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    const k = Math.min((W - 90) / (u1 - u0 || 1), (H - 90) / (v1 - v0 || 1)), ox = (W - (u1 - u0) * k) / 2 - u0 * k, oy = (H + (v1 - v0) * k) / 2 + v0 * k;
    const P = ([u, v]) => [ox + u * k, oy - v * k];
    // a metre grid
    const step = k > 24 ? 1 : k > 8 ? 5 : 10; g.strokeStyle = 'rgba(42,63,99,.45)'; g.lineWidth = 1;
    for (let u = Math.floor(u0 / step) * step; u <= u1; u += step) { const [x] = P([u, 0]); g.beginPath(); g.moveTo(x, 24); g.lineTo(x, H - 24); g.stroke(); }
    for (let v = Math.floor(v0 / step) * step; v <= v1; v += step) { const [, y] = P([0, v]); g.beginPath(); g.moveTo(24, y); g.lineTo(W - 24, y); g.stroke(); }
    g.beginPath(); poly.map(P).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = 'rgba(23,52,90,.9)'; g.fill(); g.strokeStyle = GRADE[s.footprint.confidence] || '#8CF5A8'; g.lineWidth = 1.5; g.stroke();
    const [ox0, oy0] = P([0, 0]); g.fillStyle = '#F3A43B'; g.beginPath(); g.arc(ox0, oy0, 4.5, 0, 7); g.fill();
    g.font = "500 10px 'IBM Plex Mono',monospace"; g.fillStyle = '#F3A43B'; g.fillText('(0, 0)', ox0 + 8, oy0 + 14);
    g.fillStyle = '#A7B4C8'; g.fillText(`${(u1 - u0).toFixed(2)} m`, ox + ((u0 + u1) / 2) * k - 20, oy - v1 * k - 10);
    g.fillStyle = '#6C7C96'; g.fillText(`FOOTPRINT · ${poly.length} POINTS · ${String(s.footprint.confidence || '').toUpperCase()} · GRID ${step} M`, 14, H - 12);
    g.fillText('+v = NORTH ↑   +u = EAST →', 14, 18);
  }

  function showPlan() { plan.hidden = false; if (view) view.cv.hidden = true; confBtn.hidden = true; el.classList.remove('is3d'); }

  async function show3d() {
    if (!side) return; want3d = true; load3d.disabled = true; const label = load3d.textContent; load3d.textContent = 'Loading…'; const my = seq;
    try {
      if (!three) {
        const [T, { GLTFLoader }, { MeshoptDecoder }, { KTX2Loader }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/loaders/KTX2Loader.js')]);
        await MeshoptDecoder.ready; three = { T, KTX2Loader, loader: new GLTFLoader().setMeshoptDecoder(MeshoptDecoder) };
      }
      if (!view) view = makeView(three.T);
      if (!three.ktx) { // the 1904 houses carry their pictures as KTX2 (Basis), as in the town
        three.ktx = new three.KTX2Loader().setTranscoderPath(new URL('../4d/walk/vendor/three-0.185.1/addons/libs/basis/', location.href).href).detectSupport(view.r);
        three.loader.setKTX2Loader(three.ktx);
      }
      let gltf; try { gltf = await three.loader.loadAsync(base + side.asset); } catch (e) { if (base === BASES[1]) throw e; gltf = await three.loader.loadAsync(BASES[1] + side.asset); }
      if (my !== seq) return;
      view.set(gltf.scene); applyConf();
      plan.hidden = true; view.cv.hidden = false; confBtn.hidden = false; el.classList.add('is3d');
      load3d.textContent = 'Back to the plan'; load3d.dataset.mode = 'plan';
    } catch (e) { load3d.textContent = label; note.textContent = 'The 3D view needs the published town’s three.js; the card and plan above come from the sidecar alone.'; }
    load3d.disabled = false;
  }

  function makeView(T) {
    const cv = document.createElement('canvas'); cv.className = 'vw-3d'; cv.setAttribute('aria-label', 'The structure’s mesh, as the town loads it. Drag to turn it.'); stage.append(cv);
    const r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputColorSpace = T.SRGBColorSpace;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, .1, 5000);
    scene.add(new T.HemisphereLight(0xdfe8ff, 0x3a3028, 1.7)); const sun = new T.DirectionalLight(0xfff1dc, 2.4); sun.position.set(-30, 50, 40); scene.add(sun);
    const grid = new T.GridHelper(200, 100, 0x2a3f63, 0x1a2a44); scene.add(grid);
    let obj = null, az = .7, el2 = .38, dist = 30, tgt = new T.Vector3(), auto = true, raf = 0, vis = false;
    const place = () => { cam.position.set(tgt.x + dist * Math.cos(el2) * Math.sin(az), tgt.y + dist * Math.sin(el2), tgt.z + dist * Math.cos(el2) * Math.cos(az)); cam.lookAt(tgt); };
    const size = () => { const W = stage.clientWidth, H = stage.clientHeight; r.setSize(W, H, false); cv.style.width = W + 'px'; cv.style.height = H + 'px'; cam.aspect = W / H; cam.updateProjectionMatrix(); };
    const frame = () => { raf = 0; if (!vis || cv.hidden) return; if (auto) az += .0035; place(); r.render(scene, cam); raf = requestAnimationFrame(frame); };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    new ResizeObserver(() => { size(); kick(); }).observe(stage);
    new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis) kick(); }).observe(stage);
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; auto = false; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; az -= (e.clientX - drag[0]) * .008; el2 = Math.max(.05, Math.min(1.4, el2 + (e.clientY - drag[1]) * .006)); drag = [e.clientX, e.clientY]; kick(); });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(3, Math.min(900, dist * (1 + Math.sign(e.deltaY) * .1))); kick(); }, { passive: false });
    size();
    return {
      cv, T, r, get obj() { return obj; },
      set(o) {
        if (obj) { scene.remove(obj); obj.traverse(m => { if (m.isMesh) { m.geometry.dispose(); [].concat(m.material).forEach(x => x.dispose()); } }); }
        obj = o; scene.add(o); const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
        tgt.copy(c); dist = Math.max(s.x, s.y, s.z) * 1.9 + 4; grid.position.set(c.x, b.min.y, c.z); auto = true; kick();
      },
      redraw: kick,
    };
  }

  // Colour by the mesh's own _CONFIDENCE: 0 attested, 0.5 inferred, 1 reconstructed (docs/GLB-CONTRACT.md).
  function applyConf() {
    if (!view || !view.obj) return; const T = view.T;
    view.obj.traverse(m => {
      if (!m.isMesh) return;
      if (!m.userData.orig) m.userData.orig = m.material;
      if (!conf) { m.material = m.userData.orig; return; }
      const has = !!m.geometry.attributes._confidence;
      const mat = new T.MeshStandardMaterial({ color: 0x6c7c96, roughness: .8 });
      if (has) mat.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _confidence;\nvarying float vConf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvConf = _confidence;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vConf;').replace('vec4 diffuseColor = vec4( diffuse, opacity );',
          'vec3 cc = vConf < .25 ? vec3(.26,.91,.39) : (vConf < .75 ? vec3(.81,.69,.18) : vec3(.78,.27,.2)); vec4 diffuseColor = vec4( cc, opacity );');
      };
      m.material = mat;
    });
    view.redraw();
  }

  yearSel.addEventListener('change', () => pickYear(yearSel.value));
  bSel.addEventListener('change', pickBuilding);
  load3d.addEventListener('click', () => { if (load3d.dataset.mode === 'plan') { want3d = false; load3d.dataset.mode = ''; showPlan(); drawPlan(side); const n = +load3d.dataset.bytes; load3d.textContent = n ? `Load the mesh · ${kb(n)}` : 'Load the mesh'; } else show3d(); });
  confBtn.addEventListener('click', () => { conf = !conf; confBtn.setAttribute('aria-pressed', String(conf)); el.querySelector('.vw-legend').hidden = !conf; applyConf(); });
  new ResizeObserver(() => { if (side && !plan.hidden) drawPlan(side); }).observe(stage);
  // start when the viewer comes near the screen
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); pickYear(yearSel.value); } }, { rootMargin: '400px 0px' });
  io.observe(el);
}
