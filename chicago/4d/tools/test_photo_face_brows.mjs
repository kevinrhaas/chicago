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
const { PHOTO_BROWS, photoBrowPiece } = await import(new URL('renderers/web/js/human-hair.js', here));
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
assert(src.indexOf("facial:['photo_facial']") < src.indexOf("'photo_brows'], photo_brows: browPiece"), 'the brows are grown after the photographed whiskers');
assert.match(src, /facial: \[\], photo_brows: null/, 'a likeness sheet keeps its own brows');

console.log(`photo-face brows: one zone in the reader and the renderer, ${faces} faces' brows in runtime.json as read, ${grown} grow hairs; roots inside the band only, both brows apart, malformed and faint records turned away: PASS`);
