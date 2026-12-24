// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-cloth-pool.js — the page's workers for cloth work (T-3553; human-cloth-worker.js).
 *
 * `createHumanAssets` works up to `size` sources at once through these, each in its own
 * worker, nearest first as before; one comes back as a delta laid onto the page's own parse
 * (human-cloth-delta.js). A worker that cannot start, or a source it cannot carry, returns
 * false and the page works that source itself, as it always did; a pool whose workers do not
 * start at all says size 1 from then on, so the page's own work is never run more than one at
 * a time. Workers idle for IDLE_S are let go (a phone's memory); the next source starts one.
 */
import { applyCloth } from './human-cloth-delta.js';
import { bitnessNow, heapLimitMB, shortOfRoom } from './browser-room.js';

/**
 * Workers at most, by scene detail (and never more than the machine's cores less one). The
 * `light` tier (a phone's) has none: its levels are the cheap ones (0.15-0.45 s of work), and a
 * worker's own copy of three.js and the passes is memory a phone's ceiling does not have.
 */
export const CLOTH_WORKERS = Object.freeze({ full: 3, balanced: 2, light: 0 });

/**
 * A browser short of room (browser-room.js: the 32-bit edition of Chrome, or a small script
 * allowance) starts no cloth workers either, whatever its tier. Each worker is its own script
 * engine with its own three.js, passes and a source's bytes, none of it inside the page's own
 * heap: on the 32-bit check (measure_browser_room.mjs, 1871 on Bill's browser) the two a
 * Balanced computer starts on entering the town added 150-250 MB committed and made the
 * tab's highest reading of all, against a ceiling it has a few hundred MB under. The page
 * works each source itself, nearest first, as a phone does (T-4163 follow-up, 2026-12-13).
 * `?cloth-workers=N` sets the count by hand (the harness's before is `?cloth-workers=2`).
 */
export function clothWorkersFor(tier, { room = liveRoom(), query = pageQuery() } = {}) {
  const asked = query?.get?.('cloth-workers');
  if (asked != null && asked !== '' && Number.isFinite(Number(asked))) return Math.max(0, Math.floor(Number(asked)));
  if (shortOfRoom(room)) return 0;
  return CLOTH_WORKERS[tier] ?? 0;
}
function liveRoom() { return { bitness: bitnessNow()?.bitness ?? '', heapLimitMB: heapLimitMB() }; }
function pageQuery() {
  try { return new URLSearchParams(globalThis.location?.search ?? ''); } catch { return null; }
}
export const IDLE_S = 30;

/** Where 'three' and 'three/addons/' resolve on this page (its import map). */
function threeMap() {
  const resolveSpec = (spec) => {
    try { if (typeof import.meta.resolve === 'function') return import.meta.resolve(spec); } catch { /* below */ }
    try {
      const el = globalThis.document?.querySelector?.('script[type="importmap"]');
      const imports = JSON.parse(el?.textContent ?? '{}').imports ?? {};
      if (imports[spec]) return new URL(imports[spec], globalThis.document.baseURI).href;
    } catch { /* none */ }
    return null;
  };
  const three = resolveSpec('three'), addons = resolveSpec('three/addons/');
  return three && addons ? { three, addons } : null;
}

export function createClothPool({ tier = 'full', workerUrl = new URL('./human-cloth-worker.js', import.meta.url), Worker: W = globalThis.Worker, room } = {}) {
  const cores = Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1);
  const want = Math.min(clothWorkersFor(tier, room === undefined ? undefined : { room }), cores);
  const map = typeof W === 'function' ? threeMap() : null;
  if (!map || !(want >= 1)) return null;
  const idle = [], all = new Set(), calls = new Map();
  let broken = false, seq = 0;
  const stats = { sent: 0, carried: 0, fellBack: 0, ms: 0 };
  function retire(w) {
    all.delete(w); const i = idle.indexOf(w); if (i >= 0) idle.splice(i, 1);
    clearTimeout(w.idleTimer);
    try { w.terminate(); } catch { /* gone */ }
  }
  function start() {
    const w = new W(workerUrl, { type: 'module', name: 'cloth' });
    w.onmessage = ({ data }) => { const c = calls.get(data.id); if (c) { calls.delete(data.id); c(data); } };
    // A worker that fails to start (no module workers, a file missing) breaks the pool:
    // every source it held, and every one after, is worked by the page.
    w.onerror = (e) => {
      e?.preventDefault?.();
      broken = true;
      for (const [id, c] of calls) if (c.worker === w) { calls.delete(id); c({ id, ok: false, error: 'worker failed' }); }
      retire(w);
    };
    all.add(w);
    return w;
  }
  return {
    get size() { return broken ? 1 : want; },
    get stats() { return { ...stats, workers: all.size }; },
    /**
     * Work `bytes` (the source's GLB, handed over: the caller keeps its own copy) and lay the
     * result onto `gltf`, the page's parse of the same bytes. True when it did; false when
     * the page must work the source itself (nothing on `gltf` has changed then).
     */
    async run(bytes, gltf, { base = '', sceneId = null, bake = null } = {}) {
      if (broken) return false;
      let w = idle.pop() ?? null;
      if (w) clearTimeout(w.idleTimer);
      else { try { w = start(); } catch { broken = true; return false; } }
      const id = ++seq;
      stats.sent++;
      const reply = await new Promise((resolve) => {
        const c = (data) => resolve(data);
        c.worker = w;
        calls.set(id, c);
        try { w.postMessage({ id, bytes, base, sceneId, map, crowdRun: bake?.run, crowdSeat: bake?.seat === true }, [bytes]); } catch (err) { calls.delete(id); resolve({ id, ok: false, error: String(err) }); }
      });
      if (all.has(w)) { idle.push(w); w.idleTimer = setTimeout(() => retire(w), IDLE_S * 1000); }
      if (reply.ok) {
        try {
          applyCloth(gltf, reply.delta);
          if (bake && reply.baked) {
            if (reply.baked.error) stats.lastBakeError = reply.baked.error;
            else Object.assign(bake, reply.baked);
          }
          stats.carried++; stats.ms += reply.ms ?? 0;
          return true;
        } catch (err) { reply.error = String(err?.message ?? err); }
      }
      stats.fellBack++;
      stats.lastError = reply.error ?? null;
      return false;
    },
    dispose() { broken = true; for (const w of [...all]) retire(w); },
  };
}
