/**
 * MAIN.JS'S applyGovernor, LIFTED OUT ALONE, AND EVERY NAME IT NEEDS (T-4130).
 *
 * tools/test_shadow_tier_browser.mjs cannot boot the walkthrough just to pace one
 * shadow map, so it cuts `applyGovernor` out of renderers/web/js/main.js and
 * rebuilds it with `new Function`, handing in by name everything the body reads
 * from the closure it was cut from. When T-4106 (#2772) added a call to
 * `setHumanPixelScale`, the rebuilt function threw `ReferenceError:
 * setHumanPixelScale is not defined` on its first frame, and the dispatched full
 * smoke (chicago-4d-smoke.yml, its first step) was red before it started — on run
 * 48631594187, after the change had merged, because that browser test runs only
 * in the dispatched smoke and never in the dev gate.
 *
 * So the names the rebuilt body may use live HERE, once, beside the cut:
 *   - `GOVERNOR_CLOSURE` is what the browser test passes in (it builds its
 *     `new Function` parameter list from this table, so the two cannot drift);
 *   - `closureNames(source)` reads the free names the body actually uses.
 * tools/test_frame_governor.mjs — a no-browser step of tools/check.sh — asserts
 * that the second is covered by the first. The next call added to applyGovernor
 * therefore fails the ~1 s dev gate, naming the missing stub, instead of the
 * 25-minute smoke after it lands.
 */

/** The cut, exactly as tools/test_shadow_tier_browser.mjs has always made it. */
export function governorSource(mainText) {
  return mainText.match(/function applyGovernor\(\) \{[\s\S]*?\r?\n  \}/)?.[0] ?? null;
}

/**
 * Every name the rebuilt applyGovernor reads from main.js's closure, and what the
 * browser test hands in for it. `renderer` and `governor` are the test's own
 * objects; the functions are recorded so the test can say what they were called
 * with. A name added here needs a matching argument in the browser test (it
 * throws if one is missing).
 */
export const GOVERNOR_CLOSURE = Object.freeze([
  'applySharpness',       // T-2555: the governor's pixel ratio; the test draws at its own size
  'renderer',             // the test's WebGLRenderer
  'governor',             // the test's governor state ({ shadowFresh, fast, enabled, scale })
  'setHumanPixelScale',   // T-4106: humans.js poses people to the frame's pixels
]);

// Names a function body can read without a closure: language words and globals.
const GLOBAL = new Set([
  'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break',
  'continue', 'const', 'let', 'var', 'new', 'typeof', 'instanceof', 'in', 'of', 'void',
  'delete', 'true', 'false', 'null', 'undefined', 'this', 'try', 'catch', 'finally',
  'throw', 'await', 'async', 'Math', 'Number', 'String', 'Boolean', 'Object', 'Array',
  'JSON', 'Date', 'Infinity', 'NaN', 'isFinite', 'isNaN', 'performance', 'console',
  'window', 'document', 'globalThis',
]);

/**
 * The free names a function body reads: every identifier that is not a property
 * (after `.` or `?.`), an object key, a string's contents, a comment, a name the
 * body declares itself, or a language word or global. Deliberately simple — the
 * body it reads is a handful of lines — and conservative: a name it cannot place
 * is reported, so the check fails loud rather than quietly passing.
 */
export function closureNames(source) {
  const body = source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '""');
  const own = new Set([source.match(/function\s+([A-Za-z_$][\w$]*)/)?.[1]]);
  for (const m of body.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) own.add(m[1]);
  const names = new Set();
  for (const m of body.matchAll(/[A-Za-z_$][\w$]*/g)) {
    const before = body.slice(0, m.index).trimEnd();
    const after = body.slice(m.index + m[0].length).trimStart();
    if (before.endsWith('.')) continue;                         // a property, incl. ?.
    if (after.startsWith(':') && /[{,]$/.test(before)) continue; // an object key
    if (GLOBAL.has(m[0]) || own.has(m[0])) continue;
    names.add(m[0]);
  }
  return [...names].sort();
}
