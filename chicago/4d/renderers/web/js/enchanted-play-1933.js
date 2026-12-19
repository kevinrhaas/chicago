// SPDX-License-Identifier: GPL-3.0-or-later
// T-4435. Enchanted Island's play pieces, shared by the drawing
// (concessions-1933.js) and the children who use them (fair-circuits-1933.js).
// Official Guide p. 122: "playgrounds with all sorts of devices", a slide
// down the mountain side, and "a huge push-wagon ... fifteen feet high ...
// and underneath it is a shop where wagons are made". The guide gives no
// plan: the kinds of device, their sizes, colours and places on the lawn
// west of the arcades are reconstructed (L-1933-enchanted-play-4435).
// Metres east and north; yaw is a bearing clockwise from north.
export const enchantedPlay1933 = {
  // A whirl (hand-pushed roundabout), its centre and deck radius.
  whirl: { e: 2366.2, n: -3298.6, r: 1.25 },
  // A two-seat swing frame; the beam runs along the bearing.
  swings: { e: 2370.6, n: -3299.8, yaw: 90, beam: 3.0, height: 2.5 },
  // A see-saw at rest, its plank along the bearing.
  seesaw: { e: 2370.2, n: -3294.6, yaw: 90, plank: 3.4 },
  // A playground slide: ladder at the first end, run-out at the second.
  slide: { from: [2365.2, -3302.6], to: [2369.4, -3303.4], height: 1.9 },
  // The push-wagon over its shop, its bed along the bearing.
  wagon: { e: 2379.0, n: -3320.9, yaw: 125, length: 5.6, width: 2.8, height: 4.57 },
  // The chute down Magic Mountain's west flank: top and foot, each with a height over grade.
  chute: { top: [2386.4, -3354.1, 6.2], foot: [2383.1, -3351.8, .45], width: .9 },
};
