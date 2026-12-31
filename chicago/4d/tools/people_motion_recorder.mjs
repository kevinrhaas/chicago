// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 / T-4329 (People H44). The IN-PAGE half of the browser motion audit
// (tools/qa_people_motion_t3553.mjs): a scripted clock, the app's own loop stopped, and a recorder
// that keeps each drawn person's last frame, writes an event when the next one breaks a rule, and
// records the classifier's trace. It lives in a module of its own so that the same code is run in
// Node by tools/test_people_motion_lockstep.mjs (against the real people layer) as is handed to
// the page by page.evaluate.
//
// `install` is SELF-CONTAINED: page.evaluate serialises it, so it reads only its arguments and
// `window` (window.__chicago4d, the app's harness; window.__qaLockstep, the lockstep kit that
// tools/people_motion_lockstep.mjs puts in the page). Arguments, in order: the thresholds (TH),
// the frame rate, whether to record the classifier's trace, how many near figures' bones to keep,
// whether to hold the page in lockstep, the seed, and how long a frame may wait for its work (ms).
// It resolves true and leaves `window.__chicago4d.__qaMotion`: reset(label), seed(text),
// frames(n, drawEvery) (async: in lockstep every frame waits for what it asked for), take(),
// takeTrace(), flush(), trace(keys), traced(), cuts, lockstep.

// Thresholds (tools/qa_people_motion_t3553.mjs's header names each). A run is 3.4 m/s in the fire night's crowd (crowd.js RUN_M_S);
// a frame of 1/30 s at 6 m/s is 0.2 m, so JUMP_M is well clear of any gait.
export const TH = Object.freeze({ JUMP_M: 0.45, RISE_M: 0.2, SPIN_DEG: 20, SPIN_NEAR_M: 60, POP_NEAR_M: 90, INSIDE_PROBE_M: 0.5, OVERLAP_M: 0.34,
  GLIDE_M_S: 0.45, GLIDE_FRAMES: 8, TREAD_M_S: 0.08, TREAD_FRAMES: 30 });

// The in-page half: a scripted clock, the loop stopped, and a recorder that keeps each drawn
// person's last frame and writes an event when the next one breaks a rule.
export const install = ([TH, FPS, CLASSIFY, POSE_N, LOCK, SEED, SETTLE_MS]) => {
  const a = window.__chicago4d;
  // T-4329: the face pages' own counter, from the very module the page loaded (same URL, same instance).
  // The page's resource list stops at its buffer (250 entries by default), so a module past it is
  // found beside main.js instead: main.js imports './humans.js', so that URL is the same instance.
  const loaded = performance.getEntriesByType('resource').map((x) => x.name);
  const mainSrc = typeof document !== 'undefined' ? document.querySelector('script[type="module"][src*="main.js"]')?.src ?? null : null;
  const moduleURL = (file) => loaded.find((n) => new RegExp(`/${file.replace('.', '\\.')}(\\?|$)`).test(n))
    ?? (mainSrc && /\/main\.js$/.test(new URL(mainSrc).pathname) ? new URL(file, mainSrc).href : null);
  const skinURL = moduleURL('human-skin.js');
  const skin = skinURL ? import(skinURL).catch(() => null) : Promise.resolve(null);
  // T-4329: and the build queue's (humans.js pendingBuilds), for the lockstep's wait.
  const humansURL = moduleURL('humans.js');
  const people = humansURL ? import(humansURL).catch(() => null) : Promise.resolve(null);
  return Promise.all([import('three'), skin, people]).then(([THREE, skinMod, humansMod]) => {
    const pageStats = skinMod?.photoFaceTextureStats ?? null;
    const C = THREE.Clock.prototype;
    if (!C.__qaPatched) {
      C.__qaPatched = true; C.__qaDt = 0;
      C.getDelta = function () { const d = C.__qaDt; C.__qaDt = 0; this.elapsedTime += d; return d; };
      C.getElapsedTime = function () { return this.elapsedTime; };
    }
    a.renderer.setAnimationLoop(null);
    // T-4329: LOCKSTEP (tools/people_motion_lockstep.mjs): the page's time, chance and animation
    // frames are the recorder's from here, and after every frame it steps it waits for what that
    // frame asked for. `busy` names the first thing still in flight, or null.
    const L = LOCK ? window.__qaLockstep : null;
    if (LOCK && !L) throw new Error('the lockstep kit is not in the page (addInitScript)');
    L?.hold({ fps: FPS, seed: SEED });
    const pendingBuilds = humansMod?.pendingBuilds ?? null;
    let facesDue = 0;
    const waitFaces = () => {
      // After a drawn frame: the face pages its heads asked for (onBeforeRender) and the skin sheets.
      facesDue++;
      Promise.all([skinMod?.photoFacePagesReady?.(), skinMod?.likenessSheetsReady?.()]).catch(() => null).finally(() => { facesDue--; });
    };
    const busy = () => {
      const queued = pendingBuilds ? pendingBuilds() : 0;
      if (queued) return `builds queued ${queued}`;
      for (const x of [...(a.humans?.actors ?? []), ...(a.jauntStage?.cast ?? [])]) {
        if (!x || x.disposed) continue;
        if (x.pending) return `level being made ${x.personId ?? x.id}`;
        if (x.prefetching?.size) return `level prefetched ${x.personId ?? x.id}`;
      }
      const routes = a.router?.pending ?? 0;
      if (routes) return `route jobs ${routes}`;
      if (facesDue) return 'face pages';
      return null;
    };
    const deg = (r) => (r * 180) / Math.PI;
    const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
    const blocked = (e, n) => !!a.router?.built && !!a.router.blockedAt(e, n);
    const deep = (e, n) => { const r = TH.INSIDE_PROBE_M; return blocked(e, n) && blocked(e + r, n) && blocked(e - r, n) && blocked(e, n + r) && blocked(e, n - r); };
    const water = (e, n) => { try { return !!a.terrain?.isWater?.(e, n); } catch { return false; } };
    const rec = { last: new Map(), seen: new Map(), pairs: new Map(), events: [], frame: 0, label: '', quiet: 0, hour: null, eye: null, cuts: 0, tr: [],
      lock: { frames: 0, unsettled: 0, loops: 0, why: null } };
    const r5 = (x) => (Number.isFinite(x) ? +x.toFixed(5) : null);
    // A cut (the hour set, the eye carried more than 40 m: crowd.js CUT_M / CUT_H) re-places the town
    // on purpose; motion and pops are not read for CUT_QUIET frames after one.
    const CUT_QUIET = 4;
    const ev = (kind, id, extra) => {
      if (!rec.recording) return;
      if (rec.quiet > 0 && kind !== 'inside' && kind !== 'water' && kind !== 'overlap') return;
      if (rec.events.length < 4000) rec.events.push({ kind, id, f: rec.frame, at: rec.label, ...extra });
    };
    a.__qaMotion = {
      // Only the frames a run plays are read (never the travel to a stop or the wait for its bodies),
      // and each run starts from the town as it stands then.
      reset(label) {
        rec.last.clear(); rec.seen.clear(); rec.pairs.clear(); rec.events.length = 0; rec.frame = 0; rec.label = label; rec.cuts = 0; rec.recording = true; rec.quiet = 0; rec.tr = [];
        rec.lock = { frames: 0, unsettled: 0, loops: 0, why: null };
        L?.seed(`run:${label}`);
      },
      /** T-4329: restart the seeded chance (before a stage is replayed). */
      seed(text) { L?.seed(text); },
      /** T-4329: what the lockstep did over the run: frames held, frames it could not settle and why. */
      get lockstep() { return L ? { ...rec.lock, errors: L.errors.slice(0, 5) } : null; },
      takeTrace() { return rec.tr.splice(0); },
      get cuts() { return rec.cuts; },
      take() { rec.recording = false; const e = rec.events.splice(0); return e; },
      trace(keys) { rec.trace = keys?.length ? keys : null; rec.traced = []; },
      traced() { return rec.traced.splice(0); },
      async frames(n, drawEvery) {
        const eye = () => ({ e: a.walker.state.e, n: a.walker.state.n });
        let drawn = 0, peak = 0;
        for (let i = 0; i < n; i++) {
          // T-4329: the virtual clock to this frame's start, and the animation frames due, as a display frame runs them.
          if (L) { L.frame(); L.deliver(); }
          C.__qaDt = 1 / FPS;
          const r = a.renderer, render = r.render;
          const draws = (rec.frame % drawEvery) === 0;
          if (!draws) r.render = () => {};
          try { a.step(); } finally { r.render = render; }
          rec.frame++;
          const v = eye();
          const hr = a.days?.when?.hour ?? null;
          if (rec.quiet > 0) rec.quiet--;
          if ((rec.hour != null && hr != null && Math.abs(hr - rec.hour) > 0.05) || (rec.eye && Math.hypot(v.e - rec.eye.e, v.n - rec.eye.n) > 40)) { rec.quiet = CUT_QUIET; rec.cuts++; }
          rec.hour = hr; rec.eye = v;
          // Whole figures: the town's (humans) and the stage's cast, by person.
          const now = new Map();
          const figs = [...(a.humans?.actors ?? []), ...(a.jauntStage?.cast ?? [])];
          for (const x of figs) {
            if (!x?.root || x.disposed) continue;
            const id = String(x.personId ?? x.id ?? x.instance?.id ?? '');
            if (!id) continue;
            const on = !!x.root.visible && !!x.root.parent && !x.indoors && !!x.body && x.inRange !== false;
            const p = x.root.getWorldPosition ? x.root.getWorldPosition(new THREE.Vector3()) : x.root.position;
            const e = p.x, nn = -p.z, y = p.y;
            const q = new THREE.Quaternion(); x.root.getWorldQuaternion?.(q);
            const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
            const hd = deg(Math.atan2(fwd.x, fwd.z));
            const d = Math.hypot(e - v.e, nn - v.n);
            const prev = now.get(id);
            if (prev && prev.on && !on) continue;
            now.set(id, { on, e, n: nn, y, hd, d, w: on ? 1 : 0, kind: 'figure', wade: !!x.wade || !!x.posture?.wade, seated: !!x.posture || !!x.seat, state: x.state ?? null,
              gait: x.gait?.bound ? x.gait.mode : null, carried: !!(x.seated || x.riding || x.mounted || x.ride || x.tow),
              tier: Number.isFinite(x.lod) && x.lod >= 0 ? `figure.lod${x.lod}` : 'figure', look: x.instance?.appearance?.asset_id ?? null,
              gp: x.gait?.bound ? { mode: x.gait.mode, phase: r5(x.gait.phase), weight: r5(x.gait.weight), run: r5(x.gait.run ?? 0) } : null, actor: x });
          }
          // The crowd's middle bodies and cards, by person (a built one is drawn by its figure).
          for (const c of (a.crowd?.sample?.(400) ?? [])) {
            const id = String(c.key), w = (c.wm ?? 0) + (c.wf ?? 0);
            const f = now.get(id);
            if (f?.on) continue;
            now.set(id, { on: w > 0.5, e: c.e, n: c.n, y: c.y ?? NaN, hd: NaN, d: c.d, w: Math.min(1, w), kind: 'crowd', going: c.going, tier: 'crowd' });
          }
          for (const [id, s] of now) {
            const p = rec.last.get(id);
            if (s.on) drawn++;
            if (p) {
              const step = Math.hypot(s.e - p.e, s.n - p.n);
              if (p.on && s.on && step > TH.JUMP_M) ev('jump', id, { m: +step.toFixed(2), from: [+p.e.toFixed(1), +p.n.toFixed(1)], to: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), tier: s.kind, was: p.kind });
              if (p.on && s.on && s.kind === 'figure' && p.kind === 'figure' && Math.abs(s.y - p.y) > TH.RISE_M) ev('rise', id, { m: +(s.y - p.y).toFixed(2), at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1) });
              if (p.on && s.on && s.kind === 'figure' && p.kind === 'figure' && s.d < TH.SPIN_NEAR_M) {
                const t = Math.abs(wrap(s.hd - p.hd));
                if (t > TH.SPIN_DEG) ev('spin', id, { deg: Math.round(t), at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state });
              }
              // Feet and ground disagree: gliding (moving with the idle's feet still) or
              // treading (the walk's legs going with the body still), for GLIDE_FRAMES running.
              if (p.on && s.on && s.kind === 'figure' && p.kind === 'figure' && s.gait && !s.carried && !s.seated && s.d < TH.SPIN_NEAR_M) {
                const vel = step * FPS;
                s.glide = s.gait === 'idle' && vel > TH.GLIDE_M_S ? (p.glide ?? 0) + 1 : 0;
                s.tread = s.gait === 'walk' && vel < TH.TREAD_M_S ? (p.tread ?? 0) + 1 : 0;
                if (s.glide === TH.GLIDE_FRAMES) ev('glide', id, { m_s: +vel.toFixed(2), at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state });
                if (s.tread === TH.TREAD_FRAMES) ev('tread', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state });
              }
              if (s.d < TH.POP_NEAR_M && ((p.w >= 0.8 && s.w <= 0.1) || (p.w <= 0.1 && s.w >= 0.8))) ev(s.w > p.w ? 'pop-in' : 'pop-out', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), tier: `${p.kind}>${s.kind}`, going: !!s.going });
            } else if (rec.frame > 1 && s.w >= 0.8 && s.d < TH.POP_NEAR_M) {
              ev('pop-in', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), tier: `none>${s.kind}`, fresh: true });
            }
            if (s.on && s.kind === 'figure' && (rec.frame % 5) === 0) {
              if (deep(s.e, s.n)) { const k = `in:${id}`; if (!rec.seen.has(k)) { rec.seen.set(k, 1); ev('inside', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state }); } }
              if (!s.wade && water(s.e, s.n)) { const k = `w:${id}`; if (!rec.seen.has(k)) { rec.seen.set(k, 1); ev('water', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1) }); } }
            }
          }
          // Vanished outright from every list while seen.
          for (const [id, p] of rec.last) if (!now.has(id) && p.w >= 0.8 && p.d < TH.POP_NEAR_M) ev('pop-out', id, { at_en: [+p.e.toFixed(1), +p.n.toFixed(1)], d: +p.d.toFixed(1), tier: `${p.kind}>none` });
          // Overlaps between drawn whole figures (each pair reported once per run of frames).
          const on = [...now].filter(([, s]) => s.on && s.kind === 'figure' && s.d < 60);
          const open = new Set();
          for (let i2 = 0; i2 < on.length; i2++) for (let j = i2 + 1; j < on.length; j++) {
            const [ia, sa] = on[i2], [ib, sb] = on[j];
            const g = Math.hypot(sa.e - sb.e, sa.n - sb.n);
            if (g < TH.OVERLAP_M && Math.abs(sa.y - sb.y) < 1) {
              const k = ia < ib ? `${ia}|${ib}` : `${ib}|${ia}`; open.add(k);
              const r = rec.pairs.get(k);
              if (!r) { rec.pairs.set(k, { from: rec.frame, n: 1, gap: g, at: [+sa.e.toFixed(1), +sa.n.toFixed(1)], states: [sa.state, sb.state], seated: sa.seated || sb.seated }); }
              else { r.n++; r.gap = Math.min(r.gap, g); }
            }
          }
          for (const [k, r] of rec.pairs) if (!open.has(k)) { if (r.n >= 3) ev('overlap', k, { frames: r.n, gap: +r.gap.toFixed(2), at_en: r.at, states: r.states, seated: r.seated }); rec.pairs.delete(k); }
          if (rec.trace) {
            const c = a.crowd?.census?.() ?? {};
            const row = { f: rec.frame, reads: c.reads, cuts: c.cuts ?? 0, kept: a.humans?.crowdKept?.length ?? null, area: a.humans?.crowdArea ?? null, hour: a.days?.when?.hour, date: a.days?.when?.date, eye: [+v.e.toFixed(1), +v.n.toFixed(1)] };
            for (const k of rec.trace) { const s = now.get(k); row[k] = s ? [+s.e.toFixed(2), +s.n.toFixed(2), +s.w.toFixed(2), s.kind] : null; }
            rec.traced.push(row);
          }
          if (CLASSIFY && rec.recording) {
            // T-4329: one trace frame for tools/people_motion_classify.mjs (actors are not kept).
            const people = [], contacts = [];
            for (const [id, s] of now) {
              // Crowd bodies and cards nearer 60 m (hundreds a frame otherwise); whole figures to POP_NEAR_M.
              if (!(s.w > 0) || !(s.d < (s.kind === 'crowd' ? 60 : TH.POP_NEAR_M))) continue;
              people.push({ id, on: s.on, w: r5(s.w), d: r5(s.d), e: r5(s.e), n: r5(s.n), tier: s.tier ?? s.kind, look: s.look ?? null, gait: s.gp ?? null, state: s.state ?? null });
            }
            const near = [...now].filter(([, s]) => s.on && s.kind === 'figure' && s.actor && s.d < 30).sort((p, q) => p[1].d - q[1].d).slice(0, POSE_N);
            for (const [id, s] of near) {
              try {
                const bones = s.actor.body?.meshes?.find?.((m) => m.skeleton?.bones?.length)?.skeleton.bones ?? [];
                const pose = {};
                for (const b of bones) if (b.name) pose[b.name] = [r5(b.quaternion.x), r5(b.quaternion.y), r5(b.quaternion.z), r5(b.quaternion.w)];
                const row = people.find((r) => r.id === id);
                if (row && bones.length) row.pose = pose;
              } catch { /* a body mid-swap: no pose this frame */ }
            }
            const figs = [...now].filter(([, s]) => s.on && s.kind === 'figure' && s.d < 60);
            for (let i2 = 0; i2 < figs.length; i2++) for (let j = i2 + 1; j < figs.length; j++) {
              const [ia, sa] = figs[i2], [ib, sb] = figs[j];
              const g = Math.hypot(sa.e - sb.e, sa.n - sb.n);
              if (g < 1 && Math.abs(sa.y - sb.y) < 1) contacts.push({ a: ia, b: ib, kind: 'body', gap_m: r5(g - TH.OVERLAP_M), allowed: !!(sa.seated || sb.seated) });
            }
            let page = null;
            try { page = pageStats ? pageStats().page ?? null : null; } catch { /* none */ }
            rec.tr.push({ f: rec.frame, t: r5(rec.frame / FPS), cut: rec.quiet > 0, page, people, contacts });
          }
          for (const s of now.values()) delete s.actor;
          rec.last = now;
          peak = Math.max(peak, now.size);
          // T-4329: everything this frame asked for is in before the next frame runs.
          if (L) {
            if (draws) waitFaces();
            const s = await L.settle(busy, { maxMs: SETTLE_MS });
            rec.lock.frames++; rec.lock.loops += s.loops;
            if (!s.ok) { rec.lock.unsettled++; rec.lock.why = s.why; }
          }
        }
        return { drawn: Math.round(drawn / Math.max(1, n)), tracked: peak };
      },
      flush() { for (const [k, r] of rec.pairs) if (r.n >= 3) ev('overlap', k, { frames: r.n, gap: +r.gap.toFixed(2), at_en: r.at, states: r.states, seated: r.seated, open: true }); rec.pairs.clear(); },
    };
    return true;
  });
};
