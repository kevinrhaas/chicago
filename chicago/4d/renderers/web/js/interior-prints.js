/**
 * interior-prints.js — a year's printed notices, almanac and cards, set in type on the page.
 *
 * interiors/lib/prints.mjs holds the words and the setting; this loads the period faces the shop
 * signs already use and paints each sheet on one small canvas, a sheet a turn, keeping only how
 * much ink lies at each texel: one byte. The canvas is one sheet's size and is let go at the end,
 * so a phone never holds the whole picture in colour. Asked for only when a room with a printed
 * paper is first furnished (interiors/lib/furniture-draw.mjs).
 */
import { noteReleasedPicture } from './upload-release.js';

const FACES = [
  ['Old Standard TT', 'sign-old-standard-700.woff2', '700'],
  ['Abril Fatface', 'sign-abril-fatface-400.woff2', '400'],
  ['Alfa Slab One', 'sign-alfa-slab-one-400.woff2', '400'],
  ['Anton', 'sign-anton-400.woff2', '400'],
];

/** The faces a year's papers are set in; a face that will not load is set in the page's own serif. */
async function loadFaces(year) {
  if (typeof FontFace !== 'function' || !document.fonts) return;
  const want = new Set(['Old Standard TT', 'Abril Fatface', year < 1900 ? 'Alfa Slab One' : 'Anton']);
  const load = Promise.all(FACES.filter(([family]) => want.has(family)).map(async ([family, file, weight]) => {
    const face = new FontFace(family, `url(${new URL(`../fonts/${file}`, import.meta.url)})`, { weight });
    await face.load();
    document.fonts.add(face);
  })).catch(() => {});
  let timer;
  await Promise.race([load, new Promise((done) => { timer = setTimeout(done, 8000); })]);
  clearTimeout(timer);
}

/**
 * Paint a year's sheets at `scale` of their full size: { w, h, data (one byte a texel, the first
 * row the top), heads (how far down each cell's heading runs, 0..1) }, or null where there is no
 * canvas or the year has none. `P` is interiors/lib/prints.mjs.
 */
export async function paintPrints(P, year, scale = 1) {
  if (typeof document === 'undefined') return null;
  const laid = P.printLayout(year);
  if (!laid.cells.length) return null;
  await loadFaces(year);
  const w = Math.ceil(laid.w * scale), h = Math.ceil(laid.h * scale), data = new Uint8Array(w * h), heads = [];
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(Math.max(...laid.cells.map((c) => c.w)) * scale);
  canvas.height = Math.ceil(Math.max(...laid.cells.map((c) => c.h)) * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  for (const c of laid.cells) {
    const x0 = Math.round(c.x * scale), y0 = Math.round(c.y * scale);
    const cw = Math.min(w, Math.round((c.x + c.w) * scale)) - x0, ch = Math.min(h, Math.round((c.y + c.h) * scale)) - y0;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    heads.push(P.paintPrint(ctx, c.print, year, cw, ch));
    const px = ctx.getImageData(0, 0, cw, ch).data;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) data[(y0 + j) * w + x0 + i] = px[(j * cw + i) * 4];
    await new Promise((next) => { setTimeout(next, 0); });   // a sheet a turn: no long task while walking
  }
  canvas.width = canvas.height = 1;
  return { w, h, data, heads };
}

/** On a memory-saving device: let the page's copy go once the GPU has it (canvas-release.js's rule). */
export function releaseAfterUpload(texture) {
  texture.onUpdate = () => {
    const bytes = texture.image?.data?.length;
    if (!bytes || bytes <= 1) return;
    texture.image.data = null;
    noteReleasedPicture(bytes);
  };
}
