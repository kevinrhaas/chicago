/**
 * window.js — Window mode (T-3577): stand where you are and look through the
 * screen into the year.
 *
 * The owner, 2026-11-13: *"Would this vr stuff work on a good iPad and then we could
 * geolocate and be on a corner and look around like it is a window"*. The headset
 * mode (xr.js) needs WebXR, which no iPad or iPhone offers; this needs only what every
 * phone and tablet browser has — its location and its motion sensors.
 *
 *  - WHERE: `navigator.geolocation` gives latitude and longitude; `toLocal` projects
 *    them to UTM zone 16N (the datum's EPSG:26916; WGS84 and NAD83 differ by about a
 *    metre here, far under GPS's own error) and subtracts data/datum.json's origin, so
 *    the fix lands in the scene's own East-North metres, the frame the "Today" street
 *    readout already reads. A fix outside the year's ground is said, never walked to.
 *    Each fix is smoothed into one estimate (`smoothFix`: a one-dimensional Kalman step
 *    per axis, weighted by the fix's reported accuracy, its uncertainty grown by a
 *    walker's pace between fixes), and the visitor WALKS to that estimate at a person's
 *    pace (`glideStep`), starting only once it lies more than `moveThreshold` away (half
 *    the accuracy, at least MOVE_MIN_M) and stopping within GLIDE_STOP_M, so GPS wander
 *    does not shuffle the view while you stand still and a real walk is walked, not
 *    jumped. The first fix, a jump past GLIDE_JUMP_M, or a glide held at a wall for
 *    GLIDE_STUCK_S sets the visitor straight down instead. Recenter (`recenter`) takes
 *    the line-up drag back to the compass and sets the visitor down on the estimate.
 *  - WHICH WAY: the device's orientation, with an absolute compass heading — iOS's
 *    `webkitCompassHeading` to align the motion frame on entry and Recenter,
 *    elsewhere `deviceorientationabsolute` — turns the view as the device turns.
 *    The heading is magnetic: Chicago's declination (DECLINATION_DEG)
 *    and the UTM grid's convergence (`gridConvergenceDeg`, the scene's north is grid
 *    north) are taken out. A compass still drifts a few degrees beside steel and cars,
 *    so a sideways drag on the view turns it to line up with the street (`offsetDeg`).
 *    Without the sensors — motion access refused on iOS, or a device that has none — the
 *    window still opens and the same drag is the turn itself (T-3674).
 *  - TOUCH: a quick tap on the view (under TAP_MS, moved under TAP_SLOP_PX) inspects
 *    what is under the finger, the touch backend's own tap: a person's card, a house's.
 *  - The walker keeps the last word on where you stand (a fix inside a building is
 *    pushed out to its wall, as any step is), and its yaw and pitch are only steered,
 *    through the intent, like any other backend. Roll is dropped: the horizon stays
 *    level in the window, as it does on foot.
 *
 * `?window-at=<lat>,<lon>` stands in for the GPS (to try a corner from home, or for
 * the harness). Pure helpers are exported for tools/check_window_mode.mjs; the session
 * half takes THREE from main.js so this file imports nothing.
 */

/** Magnetic declination at Chicago, degrees (west negative): about 3.3 W in 2026 (NOAA WMM). */
export const DECLINATION_DEG = -3.3;
/** The smallest move a fix makes before the visitor is set down again, metres. */
export const MOVE_MIN_M = 3;
/** Degrees of turn per CSS pixel of sideways drag, lining the view up. */
export const ALIGN_DEG_PER_PX = 0.15;
/** A tap, not a drag: shorter than this, ms, and moved less than TAP_SLOP_PX. */
export const TAP_MS = 300;
export const TAP_SLOP_PX = 12;
/** A glide ends within this of the estimate, metres. */
export const GLIDE_STOP_M = 0.8;
/** An estimate further than this is set down at, not walked to, metres. */
export const GLIDE_JUMP_M = 40;
/** A glide that makes no headway this long (held at a wall, or by someone in the way) sets the visitor down instead, seconds. */
export const GLIDE_STUCK_S = 2.5;
/** The headway a glide must make inside GLIDE_STUCK_S, metres. */
export const GLIDE_HEADWAY_M = 0.3;
/** The glide's top pace, m/s: a brisk walk, so the view never outruns the street. */
export const GLIDE_MAX_MPS = 2.2;
/** How far a person on foot may wander between fixes, as a variance rate, m²/s. */
export const WALK_VARIANCE_MPS = 2.5;

const DEG = Math.PI / 180;

/**
 * WGS84/GRS80 latitude and longitude to UTM easting and northing, metres
 * (Krüger series to n^3, millimetre-good across a zone).
 */
export function latLonToUtm(lat, lon, zone = 16) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996;
  const n = f / (2 - f);
  const A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const e = Math.sqrt(f * (2 - f));
  const phi = lat * DEG;
  const lam = (lon - (zone * 6 - 183)) * DEG;
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(lam));
  const eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let E = eta, N = xi;
  for (let j = 1; j <= 3; j++) {
    E += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
    N += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
  }
  return { e: 500000 + k0 * A * E, n: k0 * A * N };
}

/** The scene's local East-North metres for a latitude and longitude (data/datum.json). */
export function toLocal(lat, lon, datum) {
  const zone = Number(String(datum?.crs || '').match(/^EPSG:269(\d\d)$/)?.[1]) || 16;
  const u = latLonToUtm(lat, lon, zone);
  return { e: u.e - datum.origin_utm_e, n: u.n - datum.origin_utm_n };
}

/** Grid convergence, degrees: the angle from true north to the UTM grid's north (+ east). */
export function gridConvergenceDeg(lat, lon, zone = 16) {
  return Math.atan(Math.tan((lon - (zone * 6 - 183)) * DEG) * Math.sin(lat * DEG)) / DEG;
}

/** `?window-at=lat,lon`, or null. */
export function windowAt(search) {
  try {
    const v = new URLSearchParams(search || '').get('window-at');
    if (!v) return null;
    const [lat, lon] = v.split(',').map(Number);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  } catch { return null; }
}

/** How far a fix must move before the visitor is set down again. */
export function moveThreshold(accuracy) {
  return Math.max(MOVE_MIN_M, (Number(accuracy) || 0) / 2);
}

/**
 * One fix folded into the position estimate: a Kalman step on each axis with the fix's
 * own accuracy as its spread, the estimate's spread first grown by WALK_VARIANCE_MPS for
 * the seconds since the last fix. `est` is null before the first fix.
 * @returns {{ e:number, n:number, v:number, t:number }}
 */
export function smoothFix(est, at, accuracy, t) {
  const r = Math.max(1, Number(accuracy) || 0) ** 2;
  if (!est) return { e: at.e, n: at.n, v: r, t };
  const v = est.v + WALK_VARIANCE_MPS * Math.max(0, (t - est.t) / 1000);
  const k = v / (v + r);
  return { e: est.e + k * (at.e - est.e), n: est.n + k * (at.n - est.n), v: v * (1 - k), t };
}

/**
 * One frame of the walk to the estimate: { forward, strafe } for the intent, in the
 * walker's own frame (yaw + is left of north; forward at yaw 0 is north), scaled so the
 * walker's own pace `walkSpeed` makes `pace` m/s; zero within GLIDE_STOP_M. The pace eases
 * in over the last few metres and never passes GLIDE_MAX_MPS.
 */
export function glideStep(from, to, yaw, walkSpeed) {
  const de = to.e - from.e, dn = to.n - from.n;
  const dist = Math.hypot(de, dn);
  if (dist < GLIDE_STOP_M || !(walkSpeed > 0)) return { forward: 0, strafe: 0, dist, pace: 0 };
  const pace = Math.min(GLIDE_MAX_MPS, 0.5 + 0.6 * dist);
  const ue = de / dist, un = dn / dist;
  const f = ue * -Math.sin(yaw) + un * Math.cos(yaw);
  const s = ue * Math.cos(yaw) + un * Math.sin(yaw);
  const g = Math.min(1, pace / walkSpeed);
  return { forward: f * g, strafe: s * g, dist, pace };
}

/** The compass's magnetic heading, from a deviceorientation event, or null. */
export function magneticHeading(event) {
  if (event && 'webkitCompassHeading' in event) {
    const h = event.webkitCompassHeading, accuracy = event.webkitCompassAccuracy;
    // Safari can send null or a negative accuracy while locating north.
    // Don't take an invalid fix as due north for the whole session.
    // Reject an uncertainty wider than half a quadrant when aligning.
    if (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 45)) return null;
    return Number.isFinite(h) && h >= 0 && h < 360 ? h : null;
  }
  if (event?.absolute && Number.isFinite(event.alpha)) return (360 - event.alpha) % 360;
  return null;
}

/** The smallest signed difference a - b in degrees, -180..180. */
export function degDiff(a, b) {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/**
 * Where a device held at (alpha, beta, gamma) looks, with alpha already turned so
 * 0 is the scene's north: { yaw, pitch } in the walker's convention (radians, yaw +
 * is left of north, pitch + is up). The W3C device frame through three's
 * DeviceOrientationControls: a camera looking out of the back of the screen.
 */
export function deviceLook(THREE, alphaDeg, betaDeg, gammaDeg, screenDeg = 0) {
  const euler = new THREE.Euler(betaDeg * DEG, alphaDeg * DEG, -gammaDeg * DEG, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(euler);
  q.multiply(new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -screenDeg * DEG));
  const out = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  return { yaw: out.y, pitch: out.x };
}

/**
 * Window mode and its backend.
 * @param {object} o
 * @param {object} o.THREE
 * @param {object} o.walker    walker.js
 * @param {object} o.intent    the shared intent
 * @param {object} o.backends  intent.js's switch
 * @param {Function} o.fallback the backend to hand back to
 * @param {object} o.datum     data/datum.json
 * @param {Function} o.inBounds (e, n) => whether the year's ground is there
 * @param {Function} o.say      a terse line to the visitor
 * @param {Function} [o.onChange]
 * @param {HTMLElement} [o.surface] the view, for the line-up drag
 * @param {string} [o.search]  location.search, for ?window-at=
 * @param {Function} [o.walkSpeed] () => the walker's walk pace, m/s, for the glide
 * @param {boolean} [o.atCurrentPosition] use relative motion sensors in an indoor scan
 * @param {Function} [o.now]   () => ms, the fixes' clock
 */
export function createWindowMode({ THREE, walker, intent, backends, fallback, datum, inBounds, say,
  onChange = () => {}, surface = null, search = '', win = globalThis.window, nav = globalThis.navigator,
  walkSpeed = () => 4.47, now = () => Date.now(), atCurrentPosition = false }) {
  let on = false;
  let watchId = null;
  let look = null;               // { yaw, pitch } wanted, from the sensors
  let dragYaw = null;            // T-3674: the yaw a drag turned to, while no sensor reads
  let motion = true;             // whether motion access was given (iOS asks)
  let alphaOffset = null;        // rotation from the iOS motion frame to grid north
  let offsetDeg = 0;             // the visitor's line-up
  let placed = null;             // the estimate the visitor was last set down at
  let est = null;                // the smoothed position, { e, n, v, t } (smoothFix)
  let gliding = false;           // walking to the estimate
  let anchor = null;             // where the glide last made headway, { e, n, t }
  let lastFix = null;
  let outsideSaid = false;
  let drag = null;
  let relative = null;
  const pinned = atCurrentPosition ? null : windowAt(search);
  // T-3674: who else hears every fix (the on-site tour), and may ask to hold the visitor.
  const fixWatchers = new Set();

  function gridCorrection() {
    const lat = lastFix?.lat ?? datum?.origin_lat ?? 41.88;
    const lon = lastFix?.lon ?? datum?.origin_lon ?? -87.63;
    return DECLINATION_DEG - gridConvergenceDeg(lat, lon);
  }

  let sawAbsolute = false;
  function onOrientation(event) {
    if (!on || !Number.isFinite(event?.beta) || !Number.isFinite(event?.gamma)) return;
    // Where the absolute event exists (Chrome on Android), the plain one's alpha is from
    // an arbitrary start and would fight it; iOS has only the plain one, with its compass.
    if (!Number.isFinite(event.alpha)) return;
    if (event.type === 'deviceorientationabsolute') sawAbsolute = true;
    else if (sawAbsolute) return;
    const alpha = event.alpha;
    const screen = Number(win?.screen?.orientation?.angle ?? win?.orientation ?? 0) || 0;
    const ios = !sawAbsolute && 'webkitCompassHeading' in event;
    const aligning = ios && alphaOffset === null;
    const mag = aligning ? magneticHeading(event) : null;
    // While Safari is still finding north, keep the current bearing as
    // the reference and let the visitor turn, just as in an indoor scan.
    if (atCurrentPosition || (aligning && mag === null)) {
      const sensor = deviceLook(THREE, alpha, event.beta, event.gamma, screen);
      relative ??= { sensor, yaw: walker.state.yaw, pitch: walker.state.pitch };
      look = { yaw: relative.yaw + sensor.yaw - relative.sensor.yaw - offsetDeg * DEG,
        pitch: relative.pitch + sensor.pitch - relative.sensor.pitch };
      return;
    }
    if (aligning) {
      // T-4751. A slight tilt through level in landscape can exchange
      // (90, 0, -89) for (270, 180, 89) in a two-degree tilt. The
      // quaternion handles that seam. Re-aligning alpha alone on every
      // event would instead steer the view through half a turn.
      relative = null;
      // In landscape the phone's top edge projects along -alpha when
      // beta is near zero, and the opposite way near +/-180.
      const inverted = Math.abs(event.gamma) > 45 && Math.abs(event.beta) > 90;
      alphaOffset = degDiff((inverted ? 180 : 0) - mag - gridCorrection(), alpha);
    } else if (sawAbsolute || (!ios && event.absolute)) {
      // Absolute alpha already follows magnetic north, including across
      // the Euler seam. Only the magnetic-to-grid correction is needed.
      alphaOffset = -gridCorrection();
    }
    look = deviceLook(THREE, alpha + (alphaOffset ?? 0) - offsetDeg, event.beta, event.gamma, screen);
  }

  function place(fix) {
    if (atCurrentPosition) return false;
    lastFix = fix;
    const at = toLocal(fix.lat, fix.lon, datum);
    // A watcher that answers true holds the visitor where they are: the on-site tour does
    // for a fix off its own ground, and says so on its card (T-3674).
    let held = false;
    for (const watch of [...fixWatchers]) if (watch(fix, at) === true) held = true;
    if (held) return false;
    if (!inBounds(at.e, at.n)) {
      if (!outsideSaid) {
        say(`Window: you are ${Math.round(Math.hypot(at.e, at.n) / 100) / 10} km from the river forks, outside this year's town`);
        outsideSaid = true;
      }
      return false;
    }
    outsideSaid = false;
    const first = !placed;
    est = smoothFix(first ? null : est, at, fix.accuracy, now());
    if (first || Math.hypot(est.e - walker.state.e, est.n - walker.state.n) > GLIDE_JUMP_M) {
      setDown();
      if (first) say(`Window: placed by ${pinned ? 'the address' : `GPS, ±${Math.round(fix.accuracy || 0)} m`} · ${motion ? 'turn to look · walk to move · tap to meet' : 'drag sideways to turn · walk to move'}`);
      return true;
    }
    // The walk starts once the estimate is clear of the GPS's own wander (update() walks it).
    if (!gliding && Math.hypot(est.e - walker.state.e, est.n - walker.state.n) >= moveThreshold(fix.accuracy)) {
      gliding = true;
      anchor = null;
      return true;
    }
    return false;
  }

  /** The visitor set straight down on the estimate (the walker pushes a fix inside a wall out). */
  function setDown() {
    if (!est) return;
    placed = { e: est.e, n: est.n };
    gliding = false;
    anchor = null;
    walker.teleport({ local_e: est.e, local_n: est.n, yaw_deg: walker.bearingDeg, pitch_deg: walker.state.pitch / DEG });
  }

  // The event's own time, not the handler's: a slow frame between the touch and the lift
  // must not turn a tap into a long press.
  const stamp = (e) => (Number.isFinite(e?.timeStamp) && e.timeStamp > 0 ? e.timeStamp : now());
  const onDown = (e) => {
    if (on) drag = { id: e.pointerId, x: e.clientX, x0: e.clientX, y0: e.clientY ?? 0, t0: stamp(e), moved: 0 };
  };
  const onMove = (e) => {
    if (!on || !drag || e.pointerId !== drag.id) return;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, (e.clientY ?? drag.y0) - drag.y0));
    const deg = (e.clientX - drag.x) * ALIGN_DEG_PER_PX;
    // With the sensors reading, a drag lines their view up; with none (motion access
    // refused, or a device without them), the drag is the turn itself, the same way round
    // (T-3674: the on-site tour has to work without motion access).
    if (look) {
      offsetDeg += deg;
      look.yaw -= deg * DEG;
    }
    else dragYaw = (dragYaw ?? walker.state.yaw) - deg * DEG;
    drag.x = e.clientX;
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!on || d.moved >= TAP_SLOP_PX || stamp(e) - d.t0 >= TAP_MS || e.target?.closest?.('button, a, input, [role="dialog"]')) return;
    // A tap: inspect what is under the finger, as the touch backend's own tap does.
    const r = surface?.getBoundingClientRect?.();
    if (!r || !r.width || !r.height) return;
    intent.interactPoint = { x: ((d.x0 - r.left) / r.width) * 2 - 1, y: -((d.y0 - r.top) / r.height) * 2 + 1 };
    intent.interactSource = 'point';
    intent.interact = true;
  };

  const backend = {
    name: 'window',
    enable() {},
    disable() { intent.clear(); },
    update() {
      if (!on) return;
      walk();
      if (!look && dragYaw === null) return;
      let d = ((look ? look.yaw : dragYaw) - walker.state.yaw) % (2 * Math.PI);
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      intent.yawDelta = d;
      if (look) intent.pitchDelta = look.pitch - walker.state.pitch;
    },
  };

  /** One frame of the walk to the estimate. */
  function walk() {
    intent.forward = 0;
    intent.strafe = 0;
    if (!gliding || !est) return;
    const step = glideStep(walker.state, est, walker.state.yaw, walkSpeed());
    if (step.pace === 0) { gliding = false; placed = { e: walker.state.e, n: walker.state.n }; return; }
    // Headway: a walker that has not got GLIDE_HEADWAY_M from where it last did, for
    // GLIDE_STUCK_S, is held (a wall, a fence, someone standing in the way) and is set down.
    const t = now();
    if (!anchor || Math.hypot(walker.state.e - anchor.e, walker.state.n - anchor.n) > GLIDE_HEADWAY_M) anchor = { e: walker.state.e, n: walker.state.n, t };
    if (t - anchor.t > GLIDE_STUCK_S * 1000 || step.dist > GLIDE_JUMP_M) { setDown(); return; }
    intent.forward = step.forward;
    intent.strafe = step.strafe;
  }

  function stop() {
    if (!on) return;
    on = false;
    win?.removeEventListener?.('deviceorientationabsolute', onOrientation);
    win?.removeEventListener?.('deviceorientation', onOrientation);
    surface?.removeEventListener('pointerdown', onDown);
    surface?.removeEventListener('pointermove', onMove);
    win?.removeEventListener?.('pointerup', onUp);
    if (watchId !== null) nav?.geolocation?.clearWatch?.(watchId);
    watchId = null;
    look = null;
    relative = null;
    dragYaw = null;
    drag = null;
    gliding = false;
    est = null;
    if (backends.active === backend) backends.activate(fallback());
    onChange(false);
  }

  return {
    backend,
    get on() { return on; },
    get offsetDeg() { return offsetDeg; },
    get placed() { return placed; },
    /** The smoothed position `{ e, n, v, t }` (v its variance, m²), or null. */
    get estimate() { return est; },
    /** Whether the visitor is walking to the estimate. */
    get gliding() { return gliding; },

    /**
     * Recenter: the line-up drag given back to the compass (the compass read afresh) and
     * the visitor set down on the GPS estimate at once. Without motion access the drag's
     * own turn is kept, as it is the only turn there is.
     */
    recenter() {
      if (!on) return false;
      offsetDeg = 0;
      relative = null;
      if (atCurrentPosition) {
        look = null;
        dragYaw = null;
        say('Window recentered here');
        return true;
      }
      alphaOffset = null;
      if (est) setDown();
      const acc = lastFix ? Math.round(lastFix.accuracy || 0) : null;
      say(`Window: recentered${motion ? ' on the compass' : ''}${est ? (pinned ? ' and the address' : ` and GPS ±${acc} m`) : ' · still finding where you are'}`);
      return true;
    },
    /** Whether the motion sensors may turn the view (false: motion access refused; drag turns it). */
    get motion() { return motion; },
    /** The last fix given, `{ lat, lon, accuracy }` (accuracy 0 for ?window-at=), or null. */
    get lastFix() { return lastFix; },
    /** Whether ?window-at= stands in for the GPS. */
    get pinned() { return !!pinned; },

    /**
     * T-3674: hear every fix, `fn(fix, at)` with `at` in the scene's metres; answering true
     * holds the visitor where they are for that fix. Returns the way to stop hearing.
     */
    watchFix(fn) {
      fixWatchers.add(fn);
      return () => fixWatchers.delete(fn);
    },

    /** Whether this device can be a window: motion sensors, and a location or ?window-at=. */
    supported() {
      return !!win && 'DeviceOrientationEvent' in win && (atCurrentPosition || !!nav?.geolocation || !!pinned);
    },

    /**
     * Start. Call it from the tap itself: iOS asks for motion permission only inside
     * a user gesture, so that request is the first thing done.
     */
    async start() {
      if (on) return true;
      const ask = win?.DeviceOrientationEvent?.requestPermission;
      if (typeof ask === 'function') {
        let answer = 'denied';
        try { answer = await ask.call(win.DeviceOrientationEvent); } catch { answer = 'denied'; }
        // T-3674: refused, the window still opens: the location sets the visitor down and a
        // sideways drag turns the view, so a walk on the street needs no motion access.
        motion = answer === 'granted';
      } else motion = true;
      on = true;
      if (atCurrentPosition) offsetDeg = 0;
      dragYaw = null;
      alphaOffset = null;
      sawAbsolute = false;
      placed = null;
      est = null;
      gliding = false;
      anchor = null;
      lastFix = null;
      outsideSaid = false;
      if (motion) {
        win.addEventListener('deviceorientationabsolute', onOrientation);
        win.addEventListener('deviceorientation', onOrientation);
      }
      surface?.addEventListener('pointerdown', onDown);
      surface?.addEventListener('pointermove', onMove);
      win.addEventListener('pointerup', onUp);
      backends.activate(backend);
      onChange(true);
      if (!motion) say('Window: no motion access · drag sideways to turn the view');
      if (atCurrentPosition) {
        if (motion) say('Window: turn your device to look around');
      } else if (pinned) place({ ...pinned, accuracy: 0 });
      else {
        say('Window: finding where you are…');
        watchId = nav.geolocation.watchPosition(
          (p) => place({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
          (err) => say(err?.code === 1 ? 'Window needs your location: allow it when the browser asks' : 'Window: no location yet'),
          { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
      }
      return true;
    },

    stop,
    /** For the harness: feed one orientation reading or one fix as the device would. */
    feedOrientation: (event) => onOrientation(event),
    feedFix: (fix) => place(fix),
  };
}
