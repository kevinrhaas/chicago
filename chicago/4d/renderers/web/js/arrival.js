import { t } from './strings/index.js';
import './strings/arrival.js';
import { createLoadingContent } from './loading-content.js';
import { arrivalTitles, scenePresentation } from './scene-presentation.js';
import { reducedMotion as reducedMotionNow } from './motion.js';
/** Arrival presentation over the real boot controller (T-1247). */
const clamp01 = n => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

export function easeInOut(t) {
  t = clamp01(t);
  return t * t * (3 - 2 * t);
}

/** Progress is made only from essential work. Optional people/census failures
 * never hold the door closed or move the year backwards. */
export function bootProgress(phases, expected = {}, nowMs = 0) {
  const essential = (phases || []).filter(p => p.essential !== false);
  const weight = p => Math.max(0.001, Number(expected[p.id]) || 1);
  const total = essential.reduce((sum, p) => sum + weight(p), 0) || 1;
  let done = 0;
  for (const p of essential) {
    const w = weight(p);
    if (p.endedAt != null && !p.error) {
      done += w;
      continue;
    }
    if (p.startedAt == null || p.error) continue;
    let fraction = 0;
    if (Number.isFinite(p.units) && p.units > 0) {
      fraction = Math.min(0.99, Math.max(0, (Number(p.unitsDone) || 0) / p.units));
    } else {
      const elapsed = Math.max(0, nowMs - p.startedAt) / 1000;
      fraction = Math.min(0.92, elapsed / w);
    }
    done += w * fraction;
  }
  return Math.min(0.999999, clamp01(done / total));
}

export function yearForProgress(progress, currentYear = new Date().getFullYear(), ready = false, targetYear = 1835) {
  const floor = Number(targetYear) + 1;
  const present = Math.max(floor, Math.trunc(currentYear) || floor);
  if (ready) return Number(targetYear);
  const y = present - (present - floor) * easeInOut(progress);
  return Math.max(floor, y);
}

export function settleDurationMs({ reducedMotion = false, bootDurationMs = Infinity } = {}) {
  return reducedMotion || bootDurationMs < 1500 ? 0 : 300;
}

/** Four pre-ready buckets plus the ready state = at most five year updates. */
export function reducedProgress(progress) {
  return Math.min(0.75, Math.floor(clamp01(progress) * 4) / 4);
}

function setDigits(host, year, animate) {
  if (!host) return;
  const text = String(Math.round(year)).padStart(4, '0').slice(-4);
  if (!host.children.length) {
    host.textContent = '';
    for (const char of text) {
      const digit = document.createElement('span');
      digit.className = 'arrival-digit';
      digit.innerHTML = '<span class="arrival-digit-half arrival-digit-top"><span></span></span>'
        + '<span class="arrival-digit-half arrival-digit-bottom"><span></span></span>'
        + '<span class="arrival-digit-half arrival-digit-flap"><span></span></span>';
      host.appendChild(digit);
    }
  }
  [...host.children].forEach((digit, i) => {
    const char = text[i];
    if (!animate) digit.classList.remove('is-flipping');
    if (digit.dataset.value === char) return;
    const old = digit.dataset.value ?? char;
    digit.dataset.value = char;
    digit.querySelectorAll('.arrival-digit-top span, .arrival-digit-bottom span').forEach(span => { span.textContent = char; });
    digit.querySelector('.arrival-digit-flap span').textContent = old;
    if (animate) {
      digit.classList.remove('is-flipping');
      void digit.offsetWidth;
      digit.classList.add('is-flipping');
    }
  });
  host.dataset.year = text;
}

/** T-2616: the failure sentence, at the year the ticker stalled on. */
export function stalledLine(year) {
  return t('arrival.stalled', { year: Math.round(year) });
}

const MB = 1e6;
/** Teen playtest, 2026-12-05 ("T-00:16"): the time left in plain words, rounded so it does not
 *  flicker — "About 7 min at this speed", "Under a minute", "Almost there". */
export function etaWords(eta) {
  if (!Number.isFinite(eta) || eta < 0) return t('arrival.eta.unknown');
  if (eta < 10) return t('arrival.eta.soon');
  if (eta < 60) return t('arrival.eta.seconds');
  if (eta < 90) return t('arrival.eta.minute');
  return t('arrival.eta.minutes', { n: Math.round(eta / 60) });
}
/** The readout's figures: fixed-width, so the device never reflows as they change. */
export function formatReadout({ bytes = 0, total = 0, kept = 0, rate = null, eta = null, mobile = false } = {}, ready = false) {
  const mb = n => (n / MB).toFixed(n >= 100 * MB ? 0 : 1);
  // T-4165 (A1): what this device already held is not a download. "Download" counts the wire
  // alone, and "From this device" what came off the device's own copy (cache hits and 304s).
  const held = Math.max(0, Math.min(kept, bytes));
  const net = bytes - held;
  return {
    bytes: mobile ? `${mb(net)} MB` : `${mb(net)} / ${mb(Math.max(net, total - held))} MB`,
    kept: `${mb(held)} MB`,
    rate: rate == null ? '— MB/s' : `${(rate / MB).toFixed(rate >= 10 * MB ? 0 : 1)} MB/s`,
    eta: ready ? t('arrival.readout.locked') : etaWords(eta),
  };
}

function setBar(bar, progress) {
  if (!bar) return;
  const pct = progress >= 1 ? 100 : Math.min(99, Math.round(clamp01(progress) * 100));
  bar.setAttribute('aria-valuenow', String(pct));
  const fill = bar.firstElementChild;
  if (fill) fill.style.width = `${pct}%`;
}

export function createArrival({
  boot,
  yearEl,
  phaseEl,
  cardEl,
  barEl,
  buttonEl,
  contentOptions = {},
  targetYear = 1835,
  titleEl,
  onWelcome = () => {},
  // T-2611: told each year the ticker shows, as it shows it (the time-stream captions).
  onYear = () => {},
  currentYear = new Date().getFullYear(),
  reducedMotion = reducedMotionNow(), // T-3671: Settings › Look › Motion (js/motion.js)
  now = () => performance.now(),
  reload = () => location.reload(),
  requestFrame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null,
  cancelFrame = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : () => {},
  // T-2164: the portable machine. All optional; without a forecast the clock runs on
  // the CPU weights alone, exactly as before.
  forecast = null,
  headlineEl = null,
  logEl = null,
  lampsEl = null,
  readoutEl = null,
  // T-2616: the failure state's way home and its folded detail. Optional, like the rest.
  observatoryEl = null,
  detailsEl = null,
  detailEl = null,
  // T-2613: the landing. `journey` hears landing › landed; the device turns over to its
  // Home (onWelcome) halfway through the flip. All optional: without a device the Home
  // opens at once, as before.
  journey = null,
  deviceEl = null,
  destinationEl = null,
  announceEl = null,
  targetDate = () => null,
  wait = (fn, ms) => setTimeout(fn, ms),
  vibrate = () => { try { globalThis.navigator?.vibrate?.(30); } catch { /* optional */ } },
} = {}) {
  if (!boot) throw new Error('createArrival requires api.boot');
  const targetScene = targetYear; // The ticker needs a number. Landing also needs the district.
  const presentation = scenePresentation(targetScene);
  targetYear = presentation.year;
  const titles = arrivalTitles(targetYear);
  let titleIndex = 0, titleAt = now();
  if (titleEl) titleEl.textContent = titles[0];
  if (headlineEl) headlineEl.textContent = titles[0];
  // The status log: a fixed number of rows made once, so a long line is clipped on
  // its row and the device's box never grows or shrinks as statuses cycle.
  const logRows = logEl ? [...logEl.children] : [];
  let previousEntry = null;
  const pushLog = entry => {
    if (previousEntry && logRows.length && entry?.phase !== 'land') {
      for (let i = 0; i < logRows.length - 1; i++) {
        logRows[i].textContent = logRows[i + 1].textContent;
        logRows[i].className = logRows[i + 1].className;
      }
      const last = logRows.at(-1);
      last.textContent = previousEntry.text;
      last.className = 'ok fresh';
    }
    previousEntry = entry;
  };
  const content = cardEl ? createLoadingContent({ boot, cardEl, now,
    entries: presentation.entries, arrivalLine: presentation.arrivalLine, onPaint: pushLog,
    ...contentOptions }) : null;
  const lamp = id => lampsEl?.querySelector(`[data-phase="${id}"]`);
  const setLamp = (id, state) => { const el = lamp(id); if (el) el.dataset.state = state; };
  let readoutAt = -Infinity;
  const readoutFields = readoutEl ? Object.fromEntries([...readoutEl.querySelectorAll('[data-read]')]
    .map(el => [el.dataset.read, el])) : {};
  function paintReadout(at, done = false) {
    if (!readoutEl || !forecast || (!done && at - readoutAt < 250)) return;
    readoutAt = at;
    const reading = forecast.readout(at);
    const text = formatReadout(reading, done);
    // Keep the actual work visible in the compact readout, even while
    // the byte count is quiet. The forecast still drives the year ticker.
    if (reading.mobile && readoutFields.rate) {
      const stage = { scene: 'readout.scene', terrain: 'readout.terrain',
        buildings: 'lamp.buildings', ground: 'lamp.streets', flora: 'lamp.trees',
        interaction: 'readout.view' }[reading.phase] ?? 'readout.view';
      const work = readoutFields.rate.previousElementSibling;
      if (work && work.dataset.str !== 'arrival.readout.stage') {
        work.dataset.str = 'arrival.readout.stage';
        work.textContent = t('arrival.readout.stage');
      }
      text.rate = done ? t('arrival.readout.locked') : t('arrival.' + stage);
    }
    const label = readoutFields.eta?.previousElementSibling;
    if (label) {
      const key = reading.uncertain && !done ? 'arrival.readout.elapsed' : 'arrival.readout.eta';
      if (label.dataset.str !== key) { label.dataset.str = key; label.textContent = t(key); }
    }
    if (reading.uncertain && !done) {
      const s = Math.floor(at / 1000);
      text.eta = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    for (const [key, el] of Object.entries(readoutFields)) if (el.textContent !== text[key]) el.textContent = text[key];
    // T-4165: the "From this device" row shows once a megabyte has come off the device's copy.
    const keptRow = readoutFields.kept?.parentElement;
    if (keptRow) keptRow.hidden = !(reading.kept >= MB);
  }
  let forecastProgress = 0;
  let failed = false;
  let ready = false;
  let settleRaf = null;
  let lastShown = null;
  let progress = 0;
  let displayedYear = Math.max(targetYear + 1, currentYear);
  let tickerRaf = null;
  let lastFrame = now();

  if (phaseEl) phaseEl.setAttribute('aria-live', 'polite');
  if (yearEl) yearEl.setAttribute('aria-hidden', 'true');
  if (cardEl && !cardEl.textContent.trim()) {
    cardEl.textContent = t('arrival.card.default');
  }

  const firstStartedAt = () => {
    const starts = boot.phases.map(p => p.startedAt).filter(Number.isFinite);
    return starts.length ? Math.min(...starts) : now();
  };

  function showYear(value, animate = true) {
    const rounded = Math.round(value);
    // T-2610: the ticker is the year you are passing; once rolling it never climbs back
    // towards the present, whatever the forecast or a late event says.
    if (rounded === lastShown || (lastShown != null && rounded > lastShown)) return;
    lastShown = rounded;
    setDigits(yearEl, rounded, animate && !reducedMotion);
    try { onYear(rounded); } catch { /* optional presentation never stops the ticker */ }
  }

  function sync(event) {
    if (failed || ready) return;
    // Optional work cannot replace the essential phase's announcement.
    const label = event?.phase?.essential !== false && event?.phase?.label;
    if (label && phaseEl && phaseEl.textContent !== label) phaseEl.textContent = label;
    progress = Math.max(progress, bootProgress(boot.phases,
      forecast ? forecast.durations(now()) : boot.expected, now()));
    setBar(barEl, progress);
    if (reducedMotion) showYear(yearForProgress(reducedProgress(progress), currentYear, false, targetYear), false);
    else if (!requestFrame) showYear(yearForProgress(progress, currentYear, false, targetYear), false);
  }

  function tick() {
    if (failed || ready) return;
    const at = now();
    if (titleEl && !reducedMotion && at - titleAt >= 3000) {
      titleIndex = (titleIndex + 1) % titles.length; titleAt = at;
      titleEl.textContent = titles[titleIndex];
      if (headlineEl) headlineEl.textContent = titles[titleIndex];
    }
    if (forecast) {
      // T-2164. Move at the forecast's pace rather than waiting on events: each frame
      // covers its share of what is left, so the year lands as the forecast does, and
      // a forecast that grows only slows the roll — it never stops or reverses it.
      const dt = Math.max(0, at - lastFrame) / 1000;
      const left = Math.max(0.25, forecast.remaining(at));
      forecastProgress = Math.max(forecastProgress, progress);
      forecastProgress = Math.min(0.985, forecastProgress + (1 - forecastProgress) * Math.min(1, dt / left));
      progress = Math.max(progress, forecastProgress);
      paintReadout(at);
    }
    sync();
    const target = yearForProgress(progress, currentYear, false, targetYear);
    // Smooth discrete work events without running ahead of completed/estimated work.
    // A resumed tab reads the current clock once; it never replays queued ticks.
    const alpha = 1 - Math.exp(-Math.max(0, at - lastFrame) / 90);
    displayedYear = Math.min(displayedYear, displayedYear + (target - displayedYear) * alpha);
    lastFrame = at;
    if (!reducedMotion) showYear(displayedYear);
    tickerRaf = requestFrame(tick);
  }

  function stopTicker() {
    if (tickerRaf != null) cancelFrame(tickerRaf);
    tickerRaf = null;
  }

  /** T-2616: a stall reads as a stall, at the year the ticker stopped on. What failed to
   * load (a file name, an error) is for an adult, so it sits in the folded details;
   * `headline` replaces the stall sentence when the failure is not one (an unbuilt year). */
  function fail(error, { message, headline } = {}) {
    if (ready) return;
    failed = true;
    if (phaseEl) phaseEl.hidden = false;
    if (cardEl) cardEl.hidden = true;
    content?.stop(true);
    stopTicker();
    if (settleRaf != null) cancelFrame(settleRaf);
    const detail = message || (error ? t('arrival.fail.detail', { error: String(error.message || error) })
      : t('arrival.fail.plain'));
    if (phaseEl) phaseEl.textContent = headline || stalledLine(lastShown ?? displayedYear);
    if (headlineEl) headlineEl.textContent = t('arrival.stalled.title');
    if (titleEl) titleEl.textContent = t('arrival.stalled.title');
    if (detailEl) detailEl.textContent = detail;
    if (detailsEl) { detailsEl.open = false; detailsEl.hidden = false; }
    if (observatoryEl) observatoryEl.hidden = false;
    lampsEl?.querySelectorAll('[data-state="active"]').forEach(el => { el.dataset.state = 'fault'; });
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.textContent = t('arrival.retry');
      buttonEl.dataset.arrivalRetry = 'true';
    }
  }

  function settle(event) {
    if (failed || ready) return;
    ready = true;
    content?.stop();
    stopTicker();
    const duration = settleDurationMs({
      reducedMotion,
      bootDurationMs: Math.max(0, (event?.at ?? now()) - firstStartedAt()),
    });
    const from = Math.max(targetYear + 1, lastShown ?? Math.round(yearForProgress(
      bootProgress(boot.phases, boot.expected, event?.at ?? now()), currentYear, false, targetYear)));
    const finish = () => {
      // T-2613: the last digit drops into place (a flap and a buzz, no Tap to enter).
      showYear(targetYear, true);
      vibrate();
      content?.land();
      setBar(barEl, 1);
      barEl?.classList.add('done');
      paintReadout(now(), true);
      if (phaseEl) phaseEl.textContent = content ? t('arrival.ready')
        : presentation.arrivalLine;
      land();
    };
    if (!duration || !requestFrame) {
      finish();
      return;
    }
    const started = now();
    const frame = () => {
      const t = clamp01((now() - started) / duration);
      const y = from - (from - targetYear) * easeInOut(t);
      if (t < 1) {
        showYear(Math.max(targetYear + 1, y), true);
        settleRaf = requestFrame(frame);
      } else finish();
    };
    settleRaf = requestFrame(frame);
  }

  /** T-2613 (§05 "Landing, not Tap to enter"): the ARRIVED stamp and phosphor flash
   * (180 ms), then the device turns over (520 ms, rotateY; a crossfade with reduced
   * motion) and its back face is Home. Home takes taps from the flip's midpoint, so
   * the scene is interactive well inside 900 ms of ready. */
  const LANDING_MS = { flash: 180, half: 260, fade: 120 };
  function land() {
    const arrived = scenePresentation(targetScene, targetDate?.());
    if (destinationEl) destinationEl.textContent = arrived.stamp;
    yearEl?.classList?.add('is-arrived');
    if (announceEl) announceEl.textContent = arrived.announce;
    journey?.land();
    const done = () => { if (deviceEl) delete deviceEl.dataset.landing; journey?.landed(); };
    if (!deviceEl) { onWelcome(); done(); return; }
    const half = reducedMotion ? LANDING_MS.fade : LANDING_MS.half;
    const turn = () => {
      deviceEl.dataset.landing = reducedMotion ? 'fade-out' : 'flip-out';
      wait(() => {
        onWelcome();
        deviceEl.dataset.landing = reducedMotion ? 'fade-in' : 'flip-in';
        wait(done, half);
      }, half);
    };
    if (reducedMotion) { turn(); return; }
    deviceEl.dataset.landing = 'flash';
    wait(turn, LANDING_MS.flash);
  }

  for (const type of ['phasestart', 'phaseprogress', 'phaseend']) boot.on(type, sync);
  boot.on('phasestart', ({ phase }) => { if (phase?.essential) setLamp(phase.id, 'active'); });
  boot.on('phaseend', ({ phase }) => { if (phase?.essential) setLamp(phase.id, phase.error ? 'fault' : 'done'); });
  boot.on('error', event => {
    if (event.phase?.essential !== false) fail(event.phase?.error || 'Boot failed',
      { message: t('arrival.fail.phase', { phase: event.phase?.label || 'Reconstruction', error: event.phase?.error || 'unknown error' }) });
  });
  boot.on('ready', settle);
  // On a short phone, expanding the summary can put the entire message
  // below the fold. Reveal its start, leaving a long message scrollable.
  detailsEl?.addEventListener?.('toggle', () => {
    if (detailsEl.open) detailsEl.scrollIntoView({ block: 'nearest' });
  });

  if (buttonEl) {
    buttonEl.addEventListener('click', event => {
      if (buttonEl.dataset.arrivalRetry !== 'true') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      reload();
    }, true);
  }

  showYear(displayedYear, false);
  setBar(barEl, 0);
  if (cardEl) cardEl.textContent = cardEl.textContent.trim()
    || t('arrival.card.default');

  if (requestFrame) tickerRaf = requestFrame(tick);

  return {
    sync,
    content,
    fail,
    settle,
    get state() { return { failed, ready, year: lastShown }; },
  };
}
