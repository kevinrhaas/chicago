/**
 * critic_looks.mjs — WHAT BUILD THE CRITIC'S FRAMES WERE SHOT OF, AND WHETHER ITS LOOKS ARE IN IT.
 *
 * T-4180 (visible). The 2026-12-14 rescore of the 1871 streets shot the phone's frames after four
 * PRs had changed how those streets look (#2904 soot, #2907 street trees, #2909 coal smoke and
 * light, #2911 shop windows) and found them pixel-identical to the frames before: the same blue
 * sky, the same diamond bark, the same windows. Nothing in the app was gated off on phones. The
 * commit it shot (cdf2e6b89) had merged a STALE `origin/dev`: the shared clone's remote fetches
 * only `main` into a tracking ref, so `git fetch origin dev` moved FETCH_HEAD and left
 * `origin/dev` an hour behind, at ce8ab220e, before any of the three merges. The frames were
 * honest pictures of a build without the features, and nothing in the run said so.
 *
 * So the harness now says, at every station, what the page it shot is drawing, read from the live
 * app rather than the checkout: the coal smoke round the eye, the city weather patch the walls
 * compiled with, the fronts' blocking courses, the street trees' habit. A build that lacks one
 * reads 'absent', and a run where every station reads it absent is a problem, named with its
 * ticket. With `--published` it also refuses a mirror built from another commit than the
 * checkout (`build.json` against `git rev-parse HEAD`), unless `--stale-ok` says that is meant.
 *
 * `looksOf` runs IN THE PAGE (critic_shots.mjs evaluates its source against
 * `window.__chicago4d`), so it is self-contained: no imports, no closures. Each marker is a
 * value, `null` (the layer is not up, so nothing was read) or the string 'absent' (the layer is
 * up and the build does not carry the look).
 */

export const ABSENT = 'absent';

/** The looks a station's frame was drawn with (in the page; `api` is window.__chicago4d). */
export function looksOf(api) {
  if (!api) return null;
  const ABSENT = 'absent';
  const num = (v, d = 3) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)) : null);
  const out = { coalSmoke: null, cityWeather: null, blockingCourses: null, treeHabit: null, fogDensity: null };
  // T-4180 light: the coal smoke round the eye (world.js setCoalSmoke)
  const world = api.world;
  if (world && typeof world === 'object') {
    if ('coalSmoke' in world) {
      const s = world.coalSmoke;
      out.coalSmoke = s ? { k: num(s.k, 2), veil: num(s.veil), shadow: num(s.shadow), sun: num(s.sun) } : null;
    } else out.coalSmoke = ABSENT;
  }
  out.fogDensity = num(api.scene3d?.fog?.density, 6);
  // T-4179/T-4180: the patch the 1871 walls compiled with (city-weather-1871.js customProgramCacheKey)
  const scene = api.scene3d;
  if (scene && typeof scene.traverse === 'function') {
    let key = null;
    scene.traverse((o) => {
      if (key) return;
      for (const m of [].concat(o.material ?? [])) {
        if (!m?.userData?.cityWeather || typeof m.customProgramCacheKey !== 'function') continue;
        try { key = String(m.customProgramCacheKey()); } catch { key = ''; }
        break;
      }
    });
    if (key !== null) out.cityWeather = (key.match(/chicago4d-city-weather-([0-9-]+)/) || [])[1] ?? ABSENT;
  }
  // T-4180 shop fronts: the blocking courses over the near fronts' cornices (city-fronts.js census)
  const detail = api.contextCity?.census?.detail;
  if (detail && typeof detail === 'object') out.blockingCourses = 'blockingCourses' in detail ? detail.blockingCourses : ABSENT;
  // T-4179 trees: the habit the 1871 street trees are drawn with (street-trees.js stats.habit)
  const stats = api.streetTrees?.stats;
  if (stats && typeof stats === 'object') {
    const h = stats.habit;
    out.treeHabit = !('habit' in stats) ? ABSENT
      : h ? { woodK: num(h.woodK, 2), barkRun: num(h.barkRun, 2), mottle: num(h.mottle, 2) } : null;
  }
  return out;
}

/** The looks each 1871 street change should leave in a frame, by its marker. */
export const LOOKS_1871 = Object.freeze([
  { marker: 'coalSmoke', ticket: 'T-4180', what: 'coal-smoke haze, paler sky and softer shadows (#2909)',
    absent: (v) => v === ABSENT },
  { marker: 'cityWeather', ticket: 'T-4180', what: 'contact darkening, the street in the glass, goods in the shop windows (#2909, #2911)',
    absent: (v) => v === ABSENT || (typeof v === 'string' && !v.split('-').includes('4180')) },
  { marker: 'blockingCourses', ticket: 'T-4180', what: 'blocking courses and trim paint beside twins (#2911)',
    absent: (v) => v === ABSENT },
  { marker: 'treeHabit', ticket: 'T-4179', what: 'slimmer street-tree wood, long bark, mottled crowns (#2907)',
    absent: (v) => v === ABSENT || (v && typeof v === 'object' && !(v.woodK < 1)) },
]);

/**
 * The 1871 looks a run's frames do not carry: a look every station that could read it read as
 * absent. A look no station could read (its layer never came up) is listed apart, as unread.
 */
export function missingLooks(looksList, year = '1871') {
  const missing = [], unread = [];
  if (String(year) !== '1871') return { missing, unread };
  const list = (looksList ?? []).filter(Boolean);
  for (const look of LOOKS_1871) {
    const read = list.map((l) => l[look.marker]).filter((v) => v !== null && v !== undefined);
    if (!read.length) unread.push(look);
    else if (read.every((v) => look.absent(v))) missing.push(look);
  }
  return { missing, unread };
}

/** One short line of a station's looks, for the run's log. */
export function looksLine(l) {
  if (!l) return 'looks -';
  const s = l.coalSmoke, t = l.treeHabit;
  const smoke = s === ABSENT ? 'smoke ABSENT' : s ? `smoke ${s.k}` : 'smoke -';
  const weather = l.cityWeather === null ? 'walls -' : `walls ${l.cityWeather}`;
  const block = l.blockingCourses === ABSENT ? 'blocking ABSENT' : `blocking ${l.blockingCourses ?? '-'}`;
  const trees = t === ABSENT ? 'trees ABSENT' : t ? `trees wood ${t.woodK} bark ${t.barkRun}` : 'trees -';
  return `${smoke} · ${weather} · ${block} · ${trees}`;
}

/**
 * Which build a run shoots: the published mirror's build.json version, else the checkout's HEAD.
 * `stale` is true when a mirror was built from another commit than the checkout it is shot from.
 */
export function buildStamp({ published, mirrorVersion = null, head = null }) {
  const version = published ? (mirrorVersion || null) : head;
  const stale = !!(published && mirrorVersion && head && mirrorVersion !== 'unknown'
    && !head.startsWith(mirrorVersion));
  return { target: published ? 'published' : 'source', version, head, stale };
}
