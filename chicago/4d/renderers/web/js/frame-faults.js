/**
 * frame-faults.js — a frame that throws is dropped, never the frame loop (T-4052).
 *
 * The owner, 2026-12-07, twice on dev: Go to the Grey house in 1904 "totally froze", and an 1871
 * jaunt "stopped mid walk and is kind of frozen, i can access the r menu". main.js's frame loop
 * used to answer any throw after boot with `renderer.setAnimationLoop(null)`: the town stood
 * still for good behind menus that still worked, and since the page never ended, no crash card
 * came either. Now a throw costs that one frame. Each new fault (by message and where it was
 * thrown) is logged once and thrown once off the frame, so the black box, the console and the
 * smoke's page errors still see it; a frame that draws clears the run; a run of `stuckAfter`
 * faulty frames in a row says so once, so a town that cannot draw is not taken for a slow one.
 *
 * No DOM and no THREE: tools/test_frame_faults.mjs drives it.
 */
export const STUCK_AFTER = 90;
export const SEEN_MAX = 32;

/** The fault's key: its message and the first stack line that is not the message. */
export function faultKey(err) {
  const msg = String(err?.message ?? err ?? 'unknown').slice(0, 160);
  const at = String(err?.stack ?? '').split('\n').map((l) => l.trim()).find((l) => l.startsWith('at ') || l.includes('@')) ?? '';
  return `${msg} | ${at.slice(0, 160)}`;
}

/**
 * @param {object} o
 * @param {(entry: {msg: string, at: string, n: number}) => void} [o.log]  a new fault
 * @param {(err: unknown) => void} [o.rethrow]  throw it where the page's error handlers see it
 * @param {() => void} [o.stuck]  told once when `stuckAfter` frames in a row have failed
 * @param {number} [o.stuckAfter]
 */
export function createFrameFaults({ log = () => {}, rethrow = () => {}, stuck = () => {}, stuckAfter = STUCK_AFTER } = {}) {
  const seen = new Map();
  let run = 0, total = 0, told = false;
  return {
    fail(err) {
      run += 1; total += 1;
      const key = faultKey(err);
      if (!seen.has(key)) {
        if (seen.size >= SEEN_MAX) seen.delete(seen.keys().next().value);
        seen.set(key, 1);
        const [msg, at] = key.split(' | ');
        try { log({ msg, at, n: total }); } catch { /* the log must not cost the next frame */ }
        try { console.error('[4D Chicago] frame fault (the frame was dropped; drawing goes on)', err); } catch { /* no console */ }
        try { rethrow(err); } catch { /* no rethrow */ }
      } else seen.set(key, seen.get(key) + 1);
      if (run >= stuckAfter && !told) { told = true; try { stuck(); } catch { /* nothing to say it with */ } }
    },
    ok() { if (run) { run = 0; told = false; } },
    get state() { return { run, total, kinds: seen.size, faults: [...seen.entries()].map(([key, n]) => ({ key, n })) }; },
  };
}
