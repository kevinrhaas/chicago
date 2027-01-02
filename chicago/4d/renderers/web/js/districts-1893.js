// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * districts-1893.js — the scenes of July 1893 that lie outside the fairgrounds (T-4935).
 *
 * The fair keeps the plain id '1893'. Downtown came first and has Jaunts, riders, sources and
 * classes of its own, so code that means downtown still says '1893_downtown'. The city
 * districts are smaller: a street corner, a boulevard, the stock yards and a court house, each its own scene
 * because they stand miles apart. Anything true of every 1893 scene asks these lists.
 *
 * `name` is the key used in strings (arrival `place.<name>`, `intro.<name>`, `moment.<name>`,
 * `notebook.<name>`); `anchor` is where a visitor coming from another district is set down;
 * `next` lists the districts offered on the Jump screen, the nearest way back to the fair first.
 */
const row = (name, anchor, next) => Object.freeze({ name, anchor, next: Object.freeze(next) });
export const SCENES_1893 = Object.freeze({
  '1893': row('fair', 'south_side_elevated_fair_approach', ['1893_downtown', '1893_englewood', '1893_stock_yards', '1893_ashland', '1893_north_side']),
  '1893_downtown': row('downtown', 'congress_alley_elevated_approach', ['1893', '1893_north_side', '1893_ashland', '1893_stock_yards', '1893_englewood']),
  '1893_englewood': row('englewood', 'holmes_63rd_wallace', ['1893', '1893_downtown', '1893_stock_yards', '1893_ashland', '1893_north_side']),
  '1893_ashland': row('ashland', 'harrison_house', ['1893', '1893_downtown', '1893_stock_yards', '1893_englewood', '1893_north_side']),
  '1893_stock_yards': row('yards', 'stock_yards_gate', ['1893', '1893_downtown', '1893_englewood', '1893_ashland', '1893_north_side']),
  '1893_north_side': row('north', 'criminal_court', ['1893', '1893_downtown', '1893_ashland', '1893_stock_yards', '1893_englewood']),
});
/** The small districts of the city, without downtown or the fair. */
export const CITY_1893 = Object.freeze(['1893_englewood', '1893_ashland', '1893_stock_yards', '1893_north_side']);
/** Every 1893 scene that is not the fair. */
export const DISTRICTS_1893 = Object.freeze(['1893_downtown', ...CITY_1893]);

export const is1893 = (id) => Object.hasOwn(SCENES_1893, String(id));
export const isDistrict1893 = (id) => DISTRICTS_1893.includes(String(id));
export const isCity1893 = (id) => CITY_1893.includes(String(id));
export const districtName1893 = (id) => SCENES_1893[String(id)]?.name ?? null;

/** What a scene is called on a card's top line: "Englewood · 1893", or the plain year. */
const TITLES = Object.freeze({
  '1893_downtown': 'Downtown · 1893', '1893_englewood': 'Englewood · 1893',
  '1893_ashland': 'Ashland Boulevard · 1893', '1893_stock_yards': 'Union Stock Yards · 1893',
  '1893_north_side': 'North Side · 1893',
});
export const sceneTitle = (id) => TITLES[String(id)] ?? String(id);
