// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4162 — the Expert cloud controls the owner asked for with T-3959 (2026-12-01): how much
 * of the sky the clouds cover, how much of them is thin and wispy, and how strongly the
 * water mirrors them. Three rows under Settings › Show › Weather's "Clouds in the sky",
 * Expert only, each remembered. Cover and wisps start at Auto (the season's sky, or the
 * weather's cover when it is set by hand); the water's share starts at 100 %, the diffused
 * half T-3959 shipped. Built here, not in index.html, for the 64 KiB door floor
 * (validate.py SITE_DUPE_FLOOR), like the other Expert rows in hud.js.
 *
 * Settings: `cloudCover` and `cloudWisps` (null for Auto, else 0..1), `cloudReflect` (0..2).
 */
import { t as str, register } from './strings/index.js';

register('clouds', {
  cover: 'Cloud cover',
  wisps: 'Wispy clouds',
  reflect: 'Clouds in the water',
  auto: 'Auto',
  'auto.value': 'Auto · {value}',
  'auto.button': 'Auto',
  'auto.title': 'Back to the season\'s and the weather\'s own sky',
  'reflect.reset': 'Reset',
  note: 'Cover and wisps start at Auto, the season\'s sky or the weather you set. A new cover redraws the clouds.',
});

/** The values in force, read from the HUD's settings. */
export function cloudExpert(settings = {}) {
  const frac = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(1, Math.max(0, Number(v))));
  const r = Number(settings.cloudReflect);
  return {
    cover: frac(settings.cloudCover),
    wisp: frac(settings.cloudWisps),
    reflect: Number.isFinite(r) ? Math.min(2, Math.max(0, r)) : 1,
  };
}

/** Apply the settings to the clouds (sky-clouds.js), if there are any. */
export function applyCloudExpert(clouds, settings) {
  if (!clouds) return;
  const x = cloudExpert(settings);
  clouds.setExpert?.({ cover: x.cover, wisp: x.wisp });
  clouds.setReflection?.(x.reflect);
}

export const CLOUD_SETTING_KEYS = Object.freeze(['cloudCover', 'cloudWisps', 'cloudReflect']);

/**
 * @param {object} o
 * @param {Document} o.doc
 * @param {Element} o.after  the row these follow (Clouds in the sky's note)
 * @param {object} o.settings
 * @param {Function} o.save
 * @param {Function} [o.onSetting]
 * @returns {{ bind(clouds): void, paint(): void } | null}
 */
export function cloudExpertRows({ doc, after, settings, save, onSetting }) {
  if (!after || doc.getElementById('s-cloud-cover')) return null;
  let clouds = null;
  const el = (tag, props = {}, ...kids) => { const e = doc.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
  const pct = (v) => `${Math.round(v * 100)}%`;
  const rows = [];
  const make = (id, key, label, max, button) => {
    const value = el('b', { id: `v-${id}` });
    const input = el('input', { type: 'range', id: `s-${id}`, min: '0', max: String(max), step: '0.05' });
    const reset = el('button', { type: 'button', className: 'chip', id: `s-${id}-auto`, textContent: button });
    if (key !== 'cloudReflect') reset.title = str('clouds.auto.title');
    const head = el('span', {}, el('span', { textContent: label }), ' ', value, ' ', reset);
    const row = el('label', { className: 'field', id: `row-${id}` }, head, input);
    row.dataset.expert = '';
    rows.push({ row, key, value, input, reset });
    return rows[rows.length - 1];
  };
  const cover = make('cloud-cover', 'cloudCover', str('clouds.cover'), 1, str('clouds.auto.button'));
  const wisps = make('cloud-wisps', 'cloudWisps', str('clouds.wisps'), 1, str('clouds.auto.button'));
  const reflect = make('cloud-reflect', 'cloudReflect', str('clouds.reflect'), 2, str('clouds.reflect.reset'));
  const note = el('p', { className: 'legend-note', id: 's-cloud-expert-note', textContent: str('clouds.note') });
  note.dataset.expert = '';
  after.after(...rows.map((r) => r.row), note);

  const paint = () => {
    const x = cloudExpert(settings);
    const look = clouds?.look;
    const auto = { cloudCover: look?.cover, cloudWisps: look?.wisp };
    for (const r of [cover, wisps]) {
      const mine = r.key === 'cloudCover' ? x.cover : x.wisp;
      const shown = mine ?? auto[r.key];
      if (Number.isFinite(shown)) r.input.value = String(Math.round(shown * 20) / 20);
      r.value.textContent = mine === null
        ? (Number.isFinite(auto[r.key]) ? str('clouds.auto.value', { value: pct(auto[r.key]) }) : str('clouds.auto'))
        : pct(mine);
      r.reset.hidden = mine === null;
    }
    reflect.input.value = String(x.reflect);
    reflect.value.textContent = pct(x.reflect);
    reflect.reset.hidden = x.reflect === 1;
  };
  const choose = (key, v) => {
    settings[key] = v;
    save();
    onSetting?.(key, v);
    paint();
  };
  for (const r of rows) {
    r.input.addEventListener('input', () => { r.value.textContent = pct(Number(r.input.value)); });
    // A new cover or wisp share is a whole new march: it moves where the drag lets go.
    r.input.addEventListener('change', () => choose(r.key, Number(r.input.value)));
    r.reset.addEventListener('click', (e) => { e.preventDefault(); choose(r.key, r.key === 'cloudReflect' ? 1 : null); });
  }
  paint();
  return {
    /** The live clouds, so Auto can show what the season's sky is. */
    bind(c) { clouds = c; paint(); },
    paint,
  };
}
