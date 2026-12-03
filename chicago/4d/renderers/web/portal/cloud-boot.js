/**
 * cloud-boot.js — the wait for a cloud machine (Play from the cloud), shown as the machine's own
 * start-up: a phosphor terminal with a progress meter and one line per real step, over a tunnel
 * that keeps changing its walls (rings, checkers, a spiral, a wire grid, plasma).
 *
 * Every step is one the starter or the machine reports (tools/stream/starter/server.mjs GET
 * /status: Google's status for the machine, then the stage machine/session.sh writes in its guest
 * attribute chicago/stage). A starter too old to report stages folds those into one booting step.
 * The meter fills each step by how long it usually takes, never runs backwards and only reaches
 * 100 % when the machine is ready.
 *
 *   const screen = await openCloudBoot({ year: '1904' });
 *   screen.at({ phase: 'signed' } | startResponse | statusResponse)
 *   screen.ready('NVIDIA L4 GRAPHICS · FULL DETAIL')    stays up until the stream takes the page
 *   await screen.fail('Every cloud machine is in use')  shows it, then goes
 *
 * frontierOf(s) and meterOf(...) are pure, for tools/test_stream_starter.mjs.
 */

/** The machine's own stages, in order (the same list as starter/lib.mjs STAGES). */
export const STAGES = Object.freeze(['boot', 'gate', 'gpu', 'streamer', 'cert', 'browser', 'stream']);

/** The steps on screen: weight in the meter, and seconds each usually takes. */
export const STEPS = Object.freeze([
  { id: 'auth', text: 'CHECKING YOUR SIGN-IN', w: 2, e: 1.5 },
  { id: 'request', text: 'REQUESTING A MACHINE', w: 6, e: 6 },
  { id: 'allocate', text: 'RESERVING THE MACHINE', w: 10, e: 12 },
  { id: 'power', text: 'POWERING IT ON', w: 8, e: 10 },
  { id: 'boot', text: 'BOOTING THE MACHINE', w: 14, e: 22 },
  { id: 'gate', text: 'LOCKING THE STREAM TO YOU', w: 3, e: 2 },
  { id: 'gpu', text: 'WAKING THE GRAPHICS CARD', w: 5, e: 5 },
  { id: 'streamer', text: 'STARTING THE STREAMER', w: 8, e: 8 },
  { id: 'cert', text: 'SECURING THE LINK · HTTPS', w: 10, e: 12 },
  { id: 'browser', text: 'OPENING {YEAR} ON THE MACHINE', w: 8, e: 8 },
  { id: 'stream', text: 'WAITING FOR THE VIDEO ENCODER', w: 10, e: 10 },
  { id: 'handoff', text: 'HANDING YOU THE STREAM', w: 4, e: 1 },
]);
const BOOT = STEPS.findIndex((s) => s.id === 'boot');

/**
 * How many steps are done, from what was last heard: { phase: 'auth' | 'signed' } before the
 * starter, then its /start or /status answer.
 */
export function frontierOf(s = {}) {
  if (s.ready) return STEPS.length;
  if (s.phase === 'auth') return 0;
  if (s.phase === 'signed') return 1;
  const st = String(s.status || '').toUpperCase();
  if (st === 'RUNNING') {
    const k = STAGES.indexOf(s.stage);
    return k < 0 ? BOOT : BOOT + 1 + k;
  }
  if (st === 'STAGING') return BOOT - 1;
  return 2; // STARTING (just asked) or PROVISIONING
}

/**
 * The meter, 0..1: the done steps' weights, plus the step under way filled towards (never to) its
 * weight as its usual time passes. `folded`: the starter reports no stages, so booting carries
 * every machine step's weight and time.
 */
export function meterOf(frontier, secondsOnStep, { folded = false } = {}) {
  const total = STEPS.reduce((n, s) => n + s.w, 0);
  if (frontier >= STEPS.length) return 1;
  let done = 0;
  for (let i = 0; i < frontier; i++) done += STEPS[i].w;
  let { w, e } = STEPS[frontier];
  if (folded && frontier === BOOT) {
    for (let i = BOOT + 1; i < STEPS.length - 1; i++) { w += STEPS[i].w; e += STEPS[i].e; }
  }
  const part = w * 0.92 * (1 - Math.exp(-Math.max(0, secondsOnStep) / e));
  return Math.min(0.99, (done + part) / total);
}

const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const stamp = (sec) => `+${String(Math.floor(sec / 60)).padStart(2, '0')}:${(sec % 60).toFixed(1).padStart(4, '0')}`;

export async function openCloudBoot({ year = '', doc = globalThis.document } = {}) {
  if (!doc?.body) return null;
  await styles(doc);
  const reduce = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const n = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  const root = n('div', 'cboot');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', `Starting a cloud machine for ${year}`);
  const canvas = n('canvas', 'cboot-tunnel'); canvas.setAttribute('aria-hidden', 'true');
  const veil = n('div', 'cboot-veil'); veil.setAttribute('aria-hidden', 'true');
  const centre = n('div', 'cboot-centre');
  centre.append(n('p', 'cboot-eyebrow', 'TEMPORAL TRANSFER · CLOUD'), n('p', 'cboot-year', year));
  const term = n('section', 'cboot-term');
  const head = n('header', 'cboot-head');
  const title = n('span', 'cboot-title', 'CHICAGO-STREAM // CLOUD MACHINE');
  const clock = n('span', 'cboot-clock', '00:00');
  head.append(title, clock);
  const meter = n('div', 'cboot-meter');
  const bar = n('span', 'cboot-bar'); const fill = n('span', 'cboot-fill'); bar.append(fill);
  const pct = n('b', 'cboot-pct', '0%');
  meter.append(bar, pct);
  meter.setAttribute('role', 'progressbar'); meter.setAttribute('aria-valuemin', '0'); meter.setAttribute('aria-valuemax', '100');
  meter.setAttribute('aria-label', 'Cloud machine start-up');
  const list = n('ol', 'cboot-steps');
  const rows = STEPS.map((s) => {
    const li = n('li'); li.dataset.state = 'todo';
    const tag = n('span', 'cboot-tag', '[ .. ]');
    const words = n('span', 'cboot-words', s.text.replace('{YEAR}', year || 'THE TOWN'));
    const note = n('em', 'cboot-note');
    li.append(tag, words, note); list.append(li);
    return { li, tag, note };
  });
  const log = n('pre', 'cboot-log'); log.setAttribute('aria-hidden', 'true');
  const said = n('p', 'cboot-said'); said.setAttribute('role', 'status'); said.setAttribute('aria-live', 'polite');
  const foot = n('p', 'cboot-foot', 'USUALLY ABOUT A MINUTE');
  term.append(head, meter, list, log, foot, said);
  root.append(canvas, veil, centre, term);
  doc.body.append(root);

  const t0 = performance.now();
  const secs = () => (performance.now() - t0) / 1000;
  let frontier = 0, stepAt = 0, shown = 0, folded = false, runningAt = -1, last = {}, finished = false, failed = '';
  const tunnel = startTunnel(canvas, { reduce, doc });

  const logLines = [];
  const say = (line) => { logLines.push(`${stamp(secs())} ${line}`); if (logLines.length > 4) logLines.shift(); log.textContent = logLines.join('\n'); };
  say(`REQUEST ${year || ''} · CLOUD PLAY`.trim());

  const paintRows = () => rows.forEach((r, i) => {
    const state = failed && i === frontier ? 'fail' : i < frontier ? 'done' : i === frontier && !finished ? 'live' : 'todo';
    if (r.li.dataset.state !== state) {
      r.li.dataset.state = state;
      r.tag.textContent = { done: '[ OK ]', live: '[ >> ]', todo: '[ .. ]', fail: '[FAIL]' }[state];
    }
    // A starter without stages: the machine steps wait, unticked, under BOOTING.
    r.li.classList.toggle('is-folded', folded && i > BOOT && i < STEPS.length - 1 && i >= frontier);
  });
  const toFrontier = (f) => {
    if (f <= frontier) return;
    for (let i = frontier; i < f && i < STEPS.length; i++) say(`OK ${STEPS[i].id.toUpperCase()}`);
    frontier = f; stepAt = secs(); tunnel.pulse();
    const now = STEPS[Math.min(frontier, STEPS.length - 1)];
    said.textContent = frontier >= STEPS.length ? 'Cloud machine ready.' : now.text.replace('{YEAR}', year).toLowerCase();
    paintRows();
  };

  let raf = 0;
  const paintMeter = () => {
    const p = Math.round(shown * 100);
    fill.style.transform = `scaleX(${shown.toFixed(4)})`;
    pct.textContent = `${p}%`;
    meter.setAttribute('aria-valuenow', String(p));
  };
  const tick = () => {
    const s = secs();
    clock.textContent = fmt(s);
    // A RUNNING machine that names no stage for 8 s has a starter from before stages.
    if (!folded && runningAt >= 0 && frontier === BOOT && !last.stage && s - runningAt > 8) { folded = true; rows[BOOT].li.querySelector('.cboot-words').textContent = 'BOOTING · STARTING THE STREAM'; paintRows(); }
    const target = finished ? 1 : meterOf(frontier, s - stepAt, { folded });
    shown = Math.max(shown, shown + (target - shown) * 0.12);
    paintMeter();
    if (rows[frontier] && !finished && !failed) rows[frontier].tag.textContent = `[ ${'>-<-'[Math.floor(s * 4) % 4]}${'>-<-'[(Math.floor(s * 4) + 2) % 4]} ]`;
    raf = requestAnimationFrame(tick);
  };
  paintRows();
  raf = requestAnimationFrame(tick);

  const close = () => { cancelAnimationFrame(raf); tunnel.stop(); root.remove(); removeEventListener('pageshow', back); };
  // Back from the stream to a page kept in memory: the launch page again, not this.
  const back = (e) => { if (e.persisted) close(); };
  addEventListener('pageshow', back);

  return {
    el: root,
    /** What was last heard: { phase }, or the starter's /start or /status answer. */
    at(s = {}) {
      if (finished || failed) return;
      const st = String(s.status || '').toUpperCase();
      if (st && st !== String(last.status || '').toUpperCase()) {
        if (s.name && !last.name) say(`MACHINE ${s.name}${s.zone ? ` · ${s.zone}` : ''}${s.spot === false ? ' · ON DEMAND' : s.spot ? ' · SPOT' : ''}${s.already ? ' · ALREADY UP' : ''}`);
        say(`GCE ${st}`);
        if (st === 'RUNNING' && runningAt < 0) runningAt = secs();
      }
      if (s.stage && s.stage !== last.stage) say(`MACHINE: ${s.stage.toUpperCase()}`);
      if (s.name) { rows[1].note.textContent = s.already ? 'ALREADY UP' : [s.gpu ? String(s.gpu).toUpperCase() : '', s.spot === false ? 'ON DEMAND' : s.spot ? 'SPOT' : ''].filter(Boolean).join(' · '); }
      if (s.zone) rows[2].note.textContent = s.zone.toUpperCase();
      if (s.name) foot.textContent = `${s.name.toUpperCase()} · USUALLY ABOUT A MINUTE`;
      last = { ...last, ...s };
      toFrontier(frontierOf(s));
    },
    /** The machine is ready: every line ticked, and the tunnel runs to the stream. */
    ready(machine = '') {
      if (failed) return;
      toFrontier(STEPS.length);
      finished = true; paintRows();
      // The caller can open the stream immediately, before another frame is drawn.
      shown = 1;
      paintMeter();
      rows[STEPS.length - 1].note.textContent = machine.split(' · ')[0].replace(/ GRAPHICS$/, '');
      say(`READY · ${machine}`.replace(/ · $/, ''));
      title.textContent = 'CHICAGO-STREAM // READY';
      foot.textContent = `OPENING THE STREAM${machine ? ` · ${machine}` : ''}`;
      tunnel.warp();
      root.classList.add('is-ready');
    },
    /** It did not start: the line under way fails, then the screen goes. */
    async fail(why = 'Cloud play did not start') {
      if (finished) return;
      failed = why; paintRows();
      if (rows[frontier]) rows[frontier].note.textContent = why.toUpperCase();
      say(`FAIL · ${why.toUpperCase()}`);
      said.textContent = why;
      root.classList.add('is-failed');
      await new Promise((r) => setTimeout(r, 1600));
      close();
    },
    close,
  };
}

// ---- Styles --------------------------------------------------------------------------------
function styles(doc) {
  if (doc.getElementById('cboot-css')) return Promise.resolve();
  const link = doc.createElement('link');
  link.id = 'cboot-css'; link.rel = 'stylesheet';
  link.href = new URL('./cloud-boot.css', import.meta.url).href;
  const loaded = new Promise((r) => { link.onload = r; link.onerror = r; setTimeout(r, 1500); });
  doc.head.append(link);
  return loaded;
}

// ---- The tunnel ----------------------------------------------------------------------------
// One full-screen quad. A point's angle round the centre and 1/distance from it become the
// tunnel's walls; five patterns are drawn on them and the walls cross-fade from one to the next.
const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision mediump float;
uniform vec2 R;uniform float T;uniform float V;uniform float P;uniform float Z;uniform vec3 C1;uniform vec3 C2;
vec3 hue(vec3 c,float h){const vec3 k=vec3(.57735);float ca=cos(h);return c*ca+cross(k,c)*sin(h)+k*dot(k,c)*(1.-ca);}
float wgt(float i){float d=abs(V-i);d=min(d,5.-d);return clamp(1.-d,0.,1.);}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);
  p+=.07*vec2(sin(T*.29),cos(T*.21));
  float r=max(length(p),.001);
  float a=atan(p.y,p.x)/6.2831853;
  float z=.32/r;
  float v=z+Z;
  float u=a+.06*sin(v*.8+T*.35)+v*.025;
  float rings=pow(abs(sin(v*6.2831853)),14.);
  float check=smoothstep(-.15,.15,sin(u*6.2831853*12.)*sin(v*6.2831853*1.5));
  float spiral=pow(abs(sin((u*10.+v*2.)*3.1415927)),7.);
  vec2 g=abs(fract(vec2(u*20.,v*2.))-.5);
  float grid=1.-smoothstep(0.,.07,min(g.x,g.y));
  float plasma=.5+.5*sin(u*6.2831853*5.+sin(v*1.7+T*.6)*3.+v*3.);
  float f=rings*wgt(0.)+check*.55*wgt(1.)+spiral*wgt(2.)+grid*wgt(3.)+plasma*.7*wgt(4.);
  float depth=smoothstep(.02,.45,r)*exp(-z*.06);
  vec3 col=mix(C1,C2,.5+.5*sin(v*.45+T*.4+a*6.2831853));
  col=max(hue(col,.85*sin(T*.23+v*.3)),0.);
  vec3 c=col*f*depth*(.75+.9*P);
  c+=C1*(.018/(r+.03))*(.6+.4*sin(T*1.7));
  c+=col*pow(max(0.,1.-r*1.25),3.)*.12;
  gl_FragColor=vec4(c,1.);
}`;

function rgbOf(doc, cssVar, fallback) {
  try {
    const v = getComputedStyle(doc.documentElement).getPropertyValue(cssVar).trim();
    const c = doc.createElement('canvas').getContext('2d');
    c.fillStyle = fallback; c.fillStyle = v || fallback;
    const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.fillStyle);
    if (hex) return hex.slice(1, 4).map((h) => parseInt(h, 16) / 255);
    const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c.fillStyle);
    if (rgb) return rgb.slice(1, 4).map((x) => Number(x) / 255);
  } catch { /* fall through */ }
  return [0.55, 0.96, 0.66];
}

function startTunnel(canvas, { reduce, doc }) {
  const none = { pulse() {}, warp() {}, stop() {} };
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch { gl = null; }
  if (!gl) { canvas.parentElement?.classList.add('cboot--flat'); return none; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.parentElement?.classList.add('cboot--flat'); return none; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['R', 'T', 'V', 'P', 'Z', 'C1', 'C2'].map((k) => [k, gl.getUniformLocation(prog, k)]));
  gl.uniform3fv(U.C1, rgbOf(doc, '--screen-ink', '#8cf5a8'));
  gl.uniform3fv(U.C2, rgbOf(doc, '--accent', '#5aa0ff'));

  // Drawn at under the screen's resolution: soft walls cost a weak graphics chip little.
  const size = () => {
    const k = Math.min(1, (globalThis.devicePixelRatio || 1)) * 0.6;
    const w = Math.max(160, Math.min(1100, Math.round(canvas.clientWidth * k)));
    const h = Math.max(160, Math.round(w * canvas.clientHeight / Math.max(1, canvas.clientWidth)));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  const speed = reduce ? 0.08 : 1;
  const start = performance.now();
  const first = Math.floor(Math.random() * 5);
  let travel = 0, lastT = 0, pulse = 0, warp = 0, raf = 0, stopped = false;
  const frame = (now) => {
    if (stopped) return;
    size();
    const t = (now - start) / 1000;
    const dt = Math.min(0.1, t - lastT); lastT = t;
    if (warp > 0) warp = Math.min(8, warp + dt * 5);
    travel += dt * speed * (0.55 + warp);
    pulse *= Math.pow(0.04, dt);
    // A new wall every 9 s, cross-fading over the last 3.
    const k = t / 9, within = k % 1;
    const v = (first + Math.floor(k) + Math.max(0, (within - 0.67) / 0.33)) % 5;
    gl.uniform2f(U.R, canvas.width, canvas.height);
    gl.uniform1f(U.T, t * speed);
    gl.uniform1f(U.V, v);
    gl.uniform1f(U.P, pulse + Math.min(1, warp * 0.15));
    gl.uniform1f(U.Z, travel);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return {
    pulse() { pulse = 1; },
    warp() { if (!reduce) warp = 0.01; pulse = 1; },
    stop() { stopped = true; cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
