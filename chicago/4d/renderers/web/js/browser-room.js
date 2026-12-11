/**
 * browser-room.js — how much room this browser gives one page (T-4132).
 *
 * Bill Tyre's PC at the Glessner House (2026-12-10) is the owner's test PC's twin: Dell
 * Inspiron 3880, Intel UHD 630, 12 GB. 1904 died five times there while it loaded, at Light
 * as at Balanced, where the test PC never did. The one difference the crash reports carry is
 * what Chrome lets a page's scripts hold: 1,120 MB on Bill's (`performance.memory
 * .jsHeapSizeLimit`), against about 3,600 on a 64-bit Chrome with that much memory and 4,192
 * on the owner's Mac. A quarter of the usual allowance is what we expect of the 32-bit
 * edition of Chrome (organisations often install it), whose tab has only 2-4 GB of address
 * space in all; 1904's load reached about 2.1 GB in the tab at its peak (measured headless),
 * and a tab capped near 3 GB of writable memory died at that peak every time.
 *
 * So the page reads the browser's word size where Chromium tells it (User-Agent Client
 * Hints `bitness` and `wow64`; the User-Agent string says "Win64; x64" on every edition since the UA
 * was frozen) and the script allowance, and a computer short of room boots as a modest one
 * (device-profile.js), with the memory diet, and says why.
 */

/** A computer's browser that lets a page's scripts hold less than this is short of room. */
export const SMALL_HEAP_MB = 1600;

let asked = null;
let known = null;

/**
 * `{ bitness, architecture, wow64 }` from the browser, once (Chromium only; elsewhere every
 * field is ''). Never throws, never waits more than `timeoutMs`.
 */
export function readBitness(nav = globalThis.navigator, { timeoutMs = 400 } = {}) {
  if (asked) return asked;
  const blank = { bitness: '', architecture: '', wow64: false };
  const ua = nav?.userAgentData;
  if (!ua?.getHighEntropyValues) { known = blank; asked = Promise.resolve(blank); return asked; }
  const read = ua.getHighEntropyValues(['bitness', 'architecture', 'wow64'])
    .then((v) => ({ bitness: wordSize(v), architecture: String(v?.architecture ?? ''), wow64: !!v?.wow64 }))
    .catch(() => blank);
  asked = Promise.race([read, new Promise((r) => setTimeout(() => r(blank), timeoutMs))])
    .then((v) => { known = v; return v; });
  return asked;
}

/**
 * The browser's own word size from its Client Hints. The 32-bit edition of Chrome on 64-bit
 * Windows answers `bitness: "64"` (the system's) with `wow64: true` and `architecture: "x86"`
 * (seen on the owner's test PC, Chrome 159, 2026-12-11), so `wow64` is what says 32.
 */
export function wordSize(v) {
  if (v?.wow64 === true) return '32';
  return String(v?.bitness ?? '');
}

/** What `readBitness` found, if it has answered yet; null before. */
export function bitnessNow() { return known; }

/** The page's script allowance in MB (Chromium's `performance.memory`), or null. */
export function heapLimitMB(win = globalThis) {
  const v = win?.performance?.memory?.jsHeapSizeLimit;
  return Number.isFinite(v) && v > 0 ? Math.round(v / 1048576) : null;
}

/**
 * Why this browser is short of room for a computer's town, in words, or null. Pure:
 * `{ bitness, heapLimitMB }` as read above.
 */
export function shortOfRoom({ bitness = '', heapLimitMB: limit = null } = {}) {
  if (String(bitness) === '32') {
    return `a 32-bit browser (a page gets about 2 GB${Number.isFinite(limit) ? `, ${limit} MB for scripts` : ''})`;
  }
  if (Number.isFinite(limit) && limit < SMALL_HEAP_MB) return `a browser that gives a page's scripts ${limit} MB`;
  return null;
}

/** The line a crash card adds when the browser is the 32-bit edition, or ''. */
export function roomAdvice({ bitness = '' } = {}) {
  return String(bitness) === '32'
    ? 'This is the 32-bit edition of Chrome, which gives a page too little memory for this town; '
      + 'the 64-bit edition (from google.com/chrome) runs it.'
    : '';
}
