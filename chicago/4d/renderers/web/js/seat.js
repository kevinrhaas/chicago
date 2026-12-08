/**
 * seat.js — the address book's seat, said in words and offered as a destination.
 *
 * WHY THIS EXISTS. T-1491 wrote `data/reconstruction/1835_address_book.json`:
 * one row per household and per firm, seated at the rung its evidence reaches —
 * a named roof, a lot the plat holds, a block face of the street the paper
 * names, a division band, or nothing at all. The person card printed that row
 * in words from the day it landed. Nothing could GO there.
 *
 * That asymmetry had a measurable cost, and it fell on exactly the rows the
 * address book was built for. A firm the paper reaches to a street and no
 * further is housed by the street-face adoption on a block-face roof — 40 of
 * them on 21 September 2026 — and its card said "South Water Street", said the
 * housing was substitutable, and stopped. The visitor read where the house
 * stood and had no way to stand there. Meanwhile the 45 firms with a roof of
 * their own had a button, because a roof is what the button keyed on. So the
 * town was walkable exactly where the evidence was strongest and unwalkable
 * everywhere else, which inverts what this project is for: the weaker rungs are
 * the ones a visitor most needs shown, because they are the ones a reader will
 * otherwise assume are absences in the TOWN rather than in the RECORD.
 *
 * WHAT IT REFUSES. The button is offered for a seat and never for a reach. A
 * row that reaches a division and is not seated has nowhere to send anybody,
 * and this module says so rather than dealing a plausible roof: that is the
 * `owed` rung, and its seat is another ticket's to write. A seat this scene has
 * not loaded gets no button either — the caller passes `goable`, which it
 * decides against the structure registry, so a seat naming a roof the build has
 * not raised reads as words alone instead of a dead control.
 *
 * AND IT NEVER RE-GRADES. The verb changes with the rung — "the lot", "the
 * block face", "the seat the policy dealt it" — precisely so that arriving
 * somewhere cannot be mistaken for the record having put the house there. The
 * words under the button are `row.words`, written where the seat was dealt, and
 * the line under those is what would move it up the ladder.
 *
 * T-1493 (piece 3 of T-1198). Both the person card and the business card read
 * this, which is why it is a module and not a function in either of them.
 */

import { escapeHtml } from './citations.js';

/** The rung, as a card's heading says it. Derived here rather than carried in
 *  the file, because it is a LABEL and not a reading — the reading is
 *  `row.words`, written where the seat was dealt. */
const RUNG_LABEL = {
  structure: () => 'Seated at a named roof',
  lot: () => 'Placed on a lot the plat holds',
  face: (row) => `Housed on a face of ${row.reach_value || 'its street'}`,
  // T-1512. The division is the record's; the band inside it is the placement
  // policy's, and the label says which of the two a reader is looking at.
  division_band: (row) => (row.seat && row.seat.clause
    ? `Banded in the ${row.reach_value} division, on the policy's ground for its trade`
    : `Banded in the ${row.reach_value} division, and no class dealt`),
  // T-1522. The weakest seat this ladder makes, and the label must not let it
  // pass for the rung above. There the division is the household's own record
  // and only the ground inside it is drawn; here BOTH halves are dealt, off the
  // order book's household shape and the town model's employment distribution.
  policy_only: (row) => (row.seat && row.seat.division
    ? `Dealt a place in the ${row.seat.division} division, on nothing its record says`
    : 'Dealt a place, on nothing its record says'),
  unplaceable: () => 'Not seated in this town',
};

/**
 * The seat said plainly, for a visitor outside Expert (the teen playtest, 2026-12-05: "Seated at
 * a named roof — the strongest rung this ladder has" read as lab talk). The ladder's own words
 * stay, marked for Expert; this says the same claim in a sentence, never a stronger one: a roof
 * seated at `inferred` is where the records point, not what we know, and a dealt roof is ours.
 */
export function plainSeat(row) {
  const firm = row?.kind === 'business';
  const where = (s) => String(s ?? '').trim();
  switch (row?.rung) {
    case 'structure':
      if (row.tier === 'attested') return firm ? 'We know which building it was in.' : 'We know which house they lived in.';
      if (row.tier === 'inferred') return firm ? 'The records point to the building it was in.' : 'The records point to the house they lived in.';
      return firm ? 'Our best guess at the building it was in.' : 'Our best guess at the house they lived in.';
    case 'lot': return firm ? 'We know which lot it stood on, not the building.' : 'We know which lot they lived on, not the house.';
    case 'face': return where(row.reach_value) ? `It was on ${where(row.reach_value)}. We don't know which building.` : 'We know the street, not the building.';
    case 'owed': return 'The records name a building we have not built yet.';
    case 'division_band':
    case 'policy_only': {
      const part = where(row.reach_value || (row.rung === 'division_band' ? row.division : ''));
      const first = row.rung === 'division_band' && part
        ? `The records only say the ${part} part of town.` : 'No record says where they lived.';
      return row.dealt_roof ? `${first} We placed them in a likely house.` : first;
    }
    case 'unplaceable':
      return firm ? "The records don't say where it was." : 'The records put them outside the town.';
    default: return firm ? "The records don't say where it was." : "The records don't say where they lived.";
  }
}

/** The way to the seat, plainly (Expert keeps `seatVerb` / `dealtVerb`). */
export function plainVerb(row, dealt = false) {
  const firm = row?.kind === 'business';
  if (dealt) return 'Go to the house we placed them in';
  if (row?.rung === 'face') return 'Go to a building on that street';
  return firm ? 'Go to the building' : 'Go to their house';
}

export function rungLabel(row) {
  const known = RUNG_LABEL[row.rung];
  if (known) return known(row);
  if (row.reach === 'division') return `Reaches the ${row.reach_value} division, and no nearer`;
  if (row.reach === 'face') return `Reaches ${row.reach_value}, and no nearer`;
  if (row.reach === 'structure_owed') return 'Reaches a roof this town has not built';
  return 'No source places this household';
}

/** What the button promises, which is the RUNG and never the evidence. Going to
 *  a block face must not read like going to an address. */
const GO_VERB = {
  structure: 'Go to the roof it is seated at',
  lot: 'Go to the lot it is seated on',
  face: 'Go to the block face it is housed on',
  division_band: 'Go to where the policy seats it',
  policy_only: 'Go to where the policy seats it',
};

export function seatVerb(row) {
  return GO_VERB[row?.rung] || 'Go to the seat';
}

/** The seat a row can be carried to, or null. `works_seat` is the fallback so a
 *  firm or a household seated only at its workplace still has somewhere to go. */
export function seatTarget(row) {
  const seat = row?.seat || row?.works_seat || null;
  // Only a seat naming a structure is somewhere to stand today. A lot or a band
  // seat is a rung T-1492 introduces; when it does, the walk has to learn to
  // frame one before this offers it, and until then words are the honest answer.
  if (!seat || seat.kind !== 'structure' || !seat.id) return null;
  return seat;
}

/**
 * The roof the PLACEMENT POLICY dealt this row, or null (T-1618).
 *
 * This is not a rung and it is not the ladder's seat. `data/reconstruction/
 * 1835_platted_seats.json` and its off-plat sibling deal every reconstructed
 * household onto the ground, and the address book carries that deal on the row
 * as `dealt_roof`. 172 of those deals adopt a roof this scene already raises;
 * six request one the programme has not built, and a request is nowhere to
 * stand, so this returns null for them and the words below say who owes it.
 */
export function dealtTarget(row) {
  const deal = row?.dealt_roof;
  if (!deal || !deal.structure_id) return null;
  return { kind: 'structure', id: deal.structure_id };
}

/**
 * What a card can actually offer to take a visitor to: the ladder's own seat
 * first, and where the evidence reaches no seat at all, the roof the policy
 * dealt. `from` says WHICH, because the two must never read alike — the first
 * is where a record puts the household and the second is where this project
 * put them.
 */
export function goTarget(row) {
  const seat = seatTarget(row);
  if (seat) return { ...seat, from: 'seat' };
  const dealt = dealtTarget(row);
  return dealt ? { ...dealt, from: 'dealt' } : null;
}

/** What the dealt button promises. It names the POLICY, never an address: the
 *  household's own record reaches nothing, and arriving at this roof must not be
 *  mistakable for the record having put them there. */
export function dealtVerb(row) {
  const ground = row?.dealt_roof?.ground;
  if (ground === 'platted_lot') return 'Go to the roof the policy deals it, on the plat';
  if (ground === 'off_plat_parcel') return 'Go to the roof the policy deals it, off the plat';
  return 'Go to the roof the policy deals it';
}

/** The deal, said in words under the ladder's own. Printed whether or not there
 *  is a button — a requested slot has no roof to stand at and the visitor is owed
 *  the difference between "not dealt" and "dealt, and not built yet". */
export function dealtHtml(row) {
  const deal = row?.dealt_roof;
  if (!deal) return '';
  const owed = deal.owed_to
    ? ` <span class="people-seat-owed">The roof is owed to ${escapeHtml(deal.owed_to)}.</span>`
    : '';
  return `<span class="people-seat-dealt" data-how="${escapeHtml(deal.how)}"
      data-dealt-by="${escapeHtml(deal.dealt_by)}">${escapeHtml(deal.words)}${owed}</span>`;
}

/**
 * The seat block a card prints: the button where there is one, then the rung,
 * the words the seat was dealt in, and what would replace it.
 *
 * @param {object} row               the address-book row
 * @param {object} [o]
 * @param {string|null} [o.title]    the seat's own title, as the scene names it
 * @param {boolean} [o.goable]       whether the scene actually holds that seat
 * @param {string}  [o.extraClass]   a class the calling card styles it by
 */
export function seatHtml(row, { title = null, goable = false, extraClass = '' } = {}) {
  if (!row) return '';
  const target = goTarget(row);
  const dealt = target?.from === 'dealt';
  // A dealt roof is substitutable BY CONSTRUCTION — the generator asserts it — so it
  // always carries the sub-line. A ladder seat carries it only where the row says so.
  const substitutable = dealt || row.seat_is_substitutable;
  const button = target && goable
    ? `<button type="button" class="people-go biz-go seat-go${dealt ? ' seat-go-dealt' : ''}" data-go="seat"
        data-structure="${escapeHtml(target.id)}"
        title="${escapeHtml(row.replaceable_by ? `Would move it up the ladder: ${row.replaceable_by}` : '')}">
        <span class="people-go-verb" data-visitor-only>${escapeHtml(plainVerb(row, dealt))}</span>
        <span class="people-go-verb" data-researcher>${escapeHtml(dealt ? dealtVerb(row) : seatVerb(row))}</span>
        <span class="people-go-title">${escapeHtml(title || target.id)}</span>${
  substitutable
    ? `<span class="seat-go-sub" data-visitor-only>${dealt ? 'Our choice, not a record' : 'A stand-in, not the real address'}</span><span class="seat-go-sub" data-researcher>${dealt
      ? 'the policy\u2019s deal, not a reading \u2014 substitutable'
      : 'housing, not a reading \u2014 substitutable'}</span>`
    : ''}</button>`
    : '';
  const owed = row.owed_to
    ? `<span class="people-seat-owed">The seat is owed to ${escapeHtml(row.owed_to)}.</span>`
    : '';
  // The plain sentence for a visitor; the ladder's rung, words and next step for Expert
  // (researcher.js: both are in the page, one attribute shows one or the other).
  return `${button}<p class="people-seat${extraClass ? ` ${extraClass}` : ''}" data-rung="${escapeHtml(row.rung)}">
      <span class="people-seat-plain" data-visitor-only>${escapeHtml(plainSeat(row))}</span>
      <span class="people-seat-rung" data-researcher>${escapeHtml(rungLabel(row))}</span>
      <span class="people-seat-words" data-researcher>${escapeHtml(row.words)} ${owed}</span>
      <span class="people-seat-next" data-researcher>Would move it up the ladder: ${escapeHtml(row.replaceable_by)}.</span>${
  dealtHtml(row).replace('<span class="people-seat-dealt"', '<span class="people-seat-dealt" data-researcher')}</p>`;
}
