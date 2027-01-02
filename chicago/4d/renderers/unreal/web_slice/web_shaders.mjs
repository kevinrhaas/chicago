/**
 * web_shaders.mjs: which of the web's files change the shader of what is exported, and whether Unreal draws that (T-3910).
 *
 * A glTF holds a colour and pictures. What a web file adds in a shader (onBeforeCompile) is lost without a word: seventeen
 * buildings of 1933 came over as plain boxes that way, because their windows are drawn nowhere else. So every exported
 * material says which files changed it, web_shaders.json says of each file what became of it, and a file that is not in
 * the table, or a material it does not speak of, stops the export.
 *
 * A row of the table: { name, as } the materials whose names match `name` wear the surface `as` of tile_materials.py;
 * { name, by } it is carried another way: in the geometry, in a picture or in the material's own numbers, and how;
 * { name, gone } nothing of it shows by day in summer, and why; { name, gap } Unreal does not draw it, and what is
 * missing. The first row that matches counts. No `name`: every material.
 *
 * A surface's name alone says little: for a month leaf-light.js was called carried by `Crown`, which had nothing of its crown light. So a row
 * with `as` may say more: `carried`, what of the file the surface has; `without`, what it has not, counted as a gap; `read`, the mark of the
 * file's text those two were written for, remarks and spaces left out. When the web changes the text the mark no longer fits and the export
 * stops until somebody has looked. `hand`: nothing of the text is read, the surface was set by eye, and how.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';

/** Appended to the served three.core.js: from then on each material keeps the files that set its onBeforeCompile; the exporter's own pages (/__tiles/, a test's houses) are not the web's. */
export const RECORDER = `
;{ const was = Material.prototype.onBeforeCompile;
Object.defineProperty(Material.prototype, 'onBeforeCompile', { configurable: true, get() { return was; }, set(f) {
  let now = f; const by = [];
  const note = () => { const at = (new Error().stack || '').split('\\n').slice(2).find((l) => !/vendor\\/three/.test(l)) || 'nowhere', file = (/\\/js\\/([^?:)]+\\.js)/.exec(at) || [at, at.trim()])[1]; if (!/\\/__tiles\\//.test(at) && !by.includes(file)) by.push(file); };
  Object.defineProperty(this, 'patchedBy', { value: by, enumerable: false, configurable: true, writable: true });
  Object.defineProperty(this, 'onBeforeCompile', { configurable: true, enumerable: true, get() { return now; }, set(g) { now = g; note(); } }); note();
} }); }
`;
export const table = (file = new URL('./web_shaders.json', import.meta.url)) => JSON.parse(fs.readFileSync(file, 'utf8')).files;

const ofWeb = (f) => fs.readFileSync(new URL(`../../web/js/${f}`, import.meta.url), 'utf8');
/** The mark of a web file's text: what it says, without its remarks and spaces. */
export const mark = (text) => createHash('sha256').update(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1').replace(/\s+/g, '')).digest('hex').slice(0, 12);

/** `covered`: { material: { files, m2 } } of an export. { files, claims, gaps, unknown }: per web file what became of it with its area,
 *  per material the surface the table promises for it, in words what is missing, and what nobody has spoken about. */
export function judge(covered, rules, text = ofWeb) {
  const files = {}, claims = {}, gaps = {}, unknown = [], marks = {};
  for (const [id, { files: by, m2 }] of Object.entries(covered).sort(([p], [q]) => (p < q ? -1 : 1))) for (const f of by) {
    const row = rules[f]?.find((r) => !r.name || new RegExp(r.name).test(id));
    if (!row) { unknown.push(`${f} changes ${id} (${Math.round(m2)} m2)`); continue; }
    const how = row.as ? `as ${row.as}` : row.by ? 'carried' : row.gap ? 'gap' : 'gone', e = ((files[f] ??= {})[how] ??= { materials: 0, m2: 0 }); e.materials++; e.m2 += m2;
    if (row.as) { if (claims[id] && claims[id] !== row.as) unknown.push(`${id} is promised two surfaces, ${claims[id]} and ${row.as}`); claims[id] = row.as; }
    if (row.read && row.read !== (marks[f] ??= mark(text(f)))) { const s = `${f} reads otherwise than when its row was written (${row.read}, now ${marks[f]}): see what of it ${row.as} still has`; if (!unknown.includes(s)) unknown.push(s); }
    for (const w of row.without ?? []) { const g = (gaps[f] ??= {}); g[w] = (g[w] ?? 0) + m2; }
    if (row.gap) { const g = (gaps[f] ??= {}); g[row.gap] = (g[row.gap] ?? 0) + m2; }
  }
  for (const k of [files, gaps]) for (const e of Object.values(k)) for (const [h, v] of Object.entries(e)) if (typeof v === 'number') e[h] = Math.round(v); else v.m2 = Math.round(v.m2);
  return { files, claims, gaps, unknown };
}
