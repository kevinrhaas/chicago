#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// test_photo_face_brows.mjs — T-4302 (H16): a photographic face's eyebrow hairs root on its own brows.
//
// Holds that the renderer (human-hair.js PHOTO_BROWS, photoBrowPiece) and the reader
// (tools/photo_face_brows.py) mean one zone of the face's tile; that every library face's
// brows reach the walk's runtime.json as read; that a piece takes roots inside its band and
// nowhere else, on both brows, and turns away a malformed or brow-less record; and that the
// dress asks for the piece only on a near photographic face that kept the picture's colours.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c)) });
const { PHOTO_BROWS, PHOTO_FACIAL, photoBrowPiece, photoLook, photoWhiskers } = await import(new URL('renderers/web/js/human-hair.js', here));
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, here), 'utf8'));

const Z = PHOTO_BROWS.zone, M = PHOTO_BROWS.face_mask, N = Z.places;
let faces = 0, grown = 0;
for (const lib of ['pilot', 'children', 'historical']) {
  const dir = `assets/humans/web/photo_faces/${lib}`, brows = read(`${dir}/brows.json`), runtime = read(`${dir}/runtime.json`);
  assert.deepEqual(brows.zone, JSON.parse(JSON.stringify(Z)), `${lib}: the reader and the renderer mean one zone`);
  assert.deepEqual(brows.face_mask, JSON.parse(JSON.stringify(M)), `${lib}: …on one face mask`);
  assert.deepEqual({ centre: runtime.face_mask.centre, half: runtime.face_mask.half }, brows.face_mask, `${lib}: …which is the library's own`);
  assert.deepEqual(runtime.faces.map((f) => f.id), Object.keys(brows.faces), `${lib}: brows for every face, in the library's order`);
  for (const f of runtime.faces) {
    assert.equal(f.brows, brows.faces[f.id], `${lib}: ${f.id}'s brows reach runtime.json as read`);
    faces++;
    const piece = photoBrowPiece(f.brows);
    if (!piece) continue;
    grown++;
    assert(piece.colour.every((v) => v >= 0 && v <= 1) && piece.ink >= PHOTO_BROWS.min_ink && piece.ink <= 1, `${f.id}: a colour and an ink`);
    assert(piece.length_cm >= PHOTO_BROWS.length_cm[0] && piece.length_cm <= PHOTO_BROWS.length_cm[2], `${f.id}: a brow hair's length`);
    assert(piece.cover <= PHOTO_BROWS.cover[0] + PHOTO_BROWS.cover[1], `${f.id}: no denser than a full brow`);
  }
}
assert(grown >= faces * .95, `nearly every face has brows to grow over (${grown} of ${faces})`);

// A made record: one brow, a band from level 4 to 9 at places 5..14 of the first side.
const bytes = new Uint8Array(4 + 2 * N).fill(0xF0);
bytes.set([40, 30, 20, 128]);
for (let k = 5; k <= 14; k++) bytes[4 + k] = 4 << 4 | 8;
const b64 = (b) => Buffer.from(b).toString('base64');
const piece = photoBrowPiece(b64(bytes));
assert(piece, 'a well-formed record makes a piece');
const u0 = M.centre[0] - M.half[0], v0 = M.centre[1] - M.half[1];
const at = (level, place, side = 0) => ({
  x: u0 + (Z.across[0] + (Z.across[1] - Z.across[0]) * level / Z.levels) * 2 * M.half[0],
  y: v0 + (Z.sides[side][0] + (Z.sides[side][1] - Z.sides[side][0]) * (place + .5) / N) * 2 * M.half[1] });
assert(piece.contains(at(6.5, 9)), 'a root in the band');
assert(piece.contains(at(4.2, 5)) && piece.contains(at(8.8, 14)), '…to its edges and ends');
assert(!piece.contains(at(3.5, 9)) && !piece.contains(at(9.5, 9)), 'none on the forehead or the lid beside it');
assert(!piece.contains(at(6.5, 3)) && !piece.contains(at(6.5, 16.2)), 'none past its ends');
assert(!piece.contains(at(6.5, 9, 1)), 'none on the other brow, which the record leaves bare');
assert(!piece.contains({ x: u0 - .01, y: v0 }) && !piece.contains(null), 'none off the face');
const [bx0, by0, bx1, by1] = piece.uv_box, p = at(6.5, 9);
assert(p.x > bx0 && p.x < bx1 && p.y > by0 && p.y < by1, 'the band lies in the piece\'s own box');
assert.equal(piece.exact, true); assert.equal(piece.facing, 'front');
assert(Math.abs(piece.colour[0] - 40 / 255) < 1e-9 && Math.abs(piece.ink - 128 / 255) < 1e-9, 'its colour and ink are the record\'s');

// Turned away: nothing to grow over, too faint to tell, or not a record.
assert.equal(photoBrowPiece(b64(new Uint8Array(4 + 2 * N).fill(0xF0).fill(60, 0, 4))), null, 'no band, no piece');
const faint = bytes.slice(); faint[3] = Math.floor(PHOTO_BROWS.min_ink * 255) - 1;
assert.equal(photoBrowPiece(b64(faint)), null, 'a brow too faint to read grows nothing');
for (const bad of [null, undefined, 7, '', 'x'.repeat(60), b64(bytes).slice(0, 56), b64(new Uint8Array(45))]) assert.equal(photoBrowPiece(bad), null, `not a record: ${String(bad).slice(0, 12)}`);

// The dress: after the whiskers (whose roots the seed has already placed), near levels only,
// and never over a visitor's own colours or a likeness sheet that carries its own brows.
const src = fs.readFileSync(new URL('renderers/web/js/human-hair.js', here), 'utf8');
assert.match(src, /const browPiece = lod <= 1 && !photo\?\.customize_colour && photoBrowPiece\(photo\?\.brows\);/);
assert.match(src, /facial: \[\.\.\.style\.facial, 'photo_brows'\], photo_brows: browPiece/);
assert(src.indexOf('facial: whiskers.map(') > 0 && src.indexOf('facial: whiskers.map(') < src.indexOf("'photo_brows'], photo_brows: browPiece"), 'the brows are grown after the photographed whiskers');
assert.match(src, /facial: \[\], photo_brows: null/, 'a likeness sheet keeps its own brows');

// T-4302 (Kevin 2026-12-25): the person's own look says how full their photographed whiskers
// are worn. A look's beard is grown as a worn one over the whole reviewed outline, wherever on
// the face it lies, and on along the jaw beside it; a look's full moustache across the lip, no
// wider than the outline and no lower. Only a named person's own portrait takes the additions,
// and a face with no look keeps the fine hairs it had.
assert.deepEqual(photoLook(['beard_short', 'brows_full']), { beard: true, moustache_full: false });
assert.deepEqual(photoLook(['moustache_full']), { beard: false, moustache_full: true });
assert.deepEqual(photoLook(['moustache_heavy_1904']), { beard: false, moustache_full: true });
assert.deepEqual(photoLook(['moustache', 'brows_full']), { beard: false, moustache_full: false });
assert.deepEqual(photoLook(null), { beard: false, moustache_full: false });
const historical = read('assets/humans/web/photo_faces/historical/runtime.json').faces, pilot = read('assets/humans/web/photo_faces/pilot/runtime.json').faces;
const faceOf = id => historical.find(f => f.historical?.person_id === id), looksOf = id => read(`data/humans/variation/looks/${id}.json`).hair;
const names = w => w.map(([name]) => name), uvAt = (u, v) => ({ x: u, y: v });
for (const id of ['pa1904_buckingham_e', 'pa1904_otis_f_r']) {
  const f = faceOf(id), w = photoWhiskers(f, photoLook(looksOf(id).facial)), [u0, v0, u1, v1] = f.facial_hair.uv_box;
  assert.deepEqual(names(w), ['photo_facial', 'photo_beard_sides'], `${id}: the outline's beard and its run along the jaw`);
  const [, beard] = w[0], [, sides] = w[1];
  assert.equal(beard.facing, 'outline', `${id}: rooted wherever the reviewed outline lies`);
  assert(beard.length_cm >= 2.5 && beard.width_mm === PHOTO_FACIAL.beard_full.width_mm && beard.max_cards[0] > PHOTO_FACIAL.beard.max_cards[0] * 3, `${id}: locks of a worn beard`);
  assert.equal(sides.facing, 'side');
  assert.deepEqual(sides.colour, f.facial_hair.colour_linear, `${id}: one colour`);
  assert(!sides.contains(uvAt((u0 + u1) / 2, (v0 + v1) / 2)) && !sides.contains(uvAt(u0 + 1e-4, v1 - 1e-4)), `${id}: no jaw hair where the reviewed outline decides`);
  assert(sides.contains(uvAt((u0 + u1) / 2, v1 + .01)) && sides.contains(uvAt((u0 + u1) / 2, v0 - .01)) && sides.contains(uvAt(u1 + .01, (v0 + v1) / 2)), `${id}: beside it and below it`);
  assert.deepEqual(names(photoWhiskers(f, null)), ['photo_facial'], `${id}: no look, no additions`);
  assert.equal(photoWhiskers(f, null)[0][1].width_mm, PHOTO_FACIAL.beard.width_mm, `${id}: …and the fine ribbons as before`);
  assert.deepEqual(names(photoWhiskers({ ...f, historical: null }, { beard: true })), ['photo_facial'], `${id}: only a named person's own portrait runs on along the jaw`);
}
{
  const id = 'pa1904_kimball_william_w', f = faceOf(id), hair = looksOf(id), w = photoWhiskers(f, photoLook(hair.facial)), [u0, v0, u1, v1] = f.facial_hair.uv_box;
  assert.deepEqual(names(w), ['photo_facial', 'photo_lip'], `${id}: the outline's moustache and the lip between its tufts`);
  const lip = w[1][1], mid = (v0 + v1) / 2;
  const L = PHOTO_FACIAL.lip;
  assert(lip.contains(uvAt(L.nose_foot_u + 1e-4, L.mid_v)) && lip.contains(uvAt(u0 + 1e-4, v0 + 1e-4)), `${id}: from under the nose, out to the outline's ends`);
  assert(!lip.contains(uvAt(L.nose_foot_u - 1e-3, L.mid_v)) && !lip.contains(uvAt(u0 - 1e-3, v0 + 1e-4)), `${id}: never on the nose or the cheek`);
  assert(!lip.contains(uvAt(u1 + 1e-4, mid)) && !lip.contains(uvAt(u0, v0 - 1e-3)) && !lip.contains(uvAt(u0, v1 + 1e-3)), `${id}: no lower and no wider than the outline`);
  assert.equal(w[0][1].length_cm, PHOTO_FACIAL.moustache_full.length_cm);
  // His hair and moustache were re-read grey from the 1896 halftone (portraits.json).
  assert.equal(hair.drawn, 'white_grey', `${id}: re-read grey`);
  assert(f.facial_hair.colour_linear.every(v => v > .3), `${id}: and the library's whiskers with it`);
}
{
  const bearded = pilot.find(f => f.facial_hair?.kind === 'beard'), moustached = pilot.find(f => f.facial_hair?.kind === 'moustache');
  for (const f of [bearded, moustached]) if (f) assert.deepEqual(names(photoWhiskers(f, { beard: true, moustache_full: true })), ['photo_facial'], `${f.id}: a street face keeps its outline alone`);
  assert.deepEqual(photoWhiskers(null, { beard: true }), []);
  assert.deepEqual(photoWhiskers({ historical: {} }, { beard: true }), []);
}

console.log(`photo-face brows: one zone in the reader and the renderer, ${faces} faces' brows in runtime.json as read, ${grown} grow hairs; roots inside the band only, both brows apart, malformed and faint records turned away; looks' full beards and moustaches grown from the outline: PASS`);
