// The teen playtest (2026-12-05: "Seated at a named roof — the strongest rung this ladder has"):
// outside Expert a person's or a firm's seat is one plain sentence, never a stronger claim than
// the ladder's; the ladder's own words stay in the page for Expert (renderers/web/js/seat.js).
//
//   node tools/test_seat_plain.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { plainSeat, plainVerb, seatHtml } from '../renderers/web/js/seat.js';

const book = JSON.parse(fs.readFileSync(new URL('../data/reconstruction/1835_address_book.json', import.meta.url), 'utf8'));
const LAB = /rung|ladder|seated|policy|dealt|substitutable|reading|division\b/i;
const seen = new Set();
for (const row of book.rows) {
  const plain = plainSeat(row);
  assert.ok(plain && !LAB.test(plain), `${row.id}: "${plain}"`);
  seen.add(`${row.kind}/${row.rung}/${row.tier}`);
  // Never a stronger claim than the ladder's: "We know" only for an attested seat.
  if (/^We know which (house|building)/.test(plain)) assert.equal(row.tier, 'attested', row.id);
  if (row.dealt_roof) assert.match(plain, /We placed them in a likely house\./, row.id);
  const html = seatHtml(row, { goable: true, title: 'A house' });
  // The plain sentence for a visitor, the ladder's words for Expert, both in the page.
  assert.match(html, /class="people-seat-plain" data-visitor-only/);
  assert.match(html, /class="people-seat-rung" data-researcher/);
  assert.match(html, /class="people-seat-words" data-researcher/);
  assert.match(html, /class="people-seat-next" data-researcher/);
  if (/people-go-verb/.test(html)) {
    assert.match(html, /class="people-go-verb" data-visitor-only>/);
    assert.ok(!LAB.test(plainVerb(row, !!row.dealt_roof && !row.seat)), row.id);
  }
}
const john = book.rows.find((r) => r.kind === 'household' && r.rung === 'structure' && r.tier === 'attested');
assert.equal(plainSeat(john), 'We know which house they lived in.');
assert.equal(plainSeat({ kind: 'household', rung: 'structure', tier: 'inferred' }), 'The records point to the house they lived in.');
assert.equal(plainSeat({ kind: 'business', rung: 'face', reach_value: 'Lake Street' }), "It was on Lake Street. We don't know which building.");
assert.equal(plainSeat({ kind: 'household', rung: 'division_band', reach_value: 'south' }), 'The records only say the south part of town.');
assert.equal(plainSeat({ kind: 'household', rung: 'policy_only' }), 'No record says where they lived.');
console.log(`test_seat_plain: ok (${book.rows.length} rows, ${seen.size} kinds of seat)`);
