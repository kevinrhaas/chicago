// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * sky-passengers-1933.js: who rides each Sky Ride car, and where (T-4390).
 *
 * Lohr, Fair Management, p. 173, describes outward-facing longitudinal seats on both decks. The
 * riders used to be drawn from oval sections into the coachwork itself; they are now people of the
 * shared layer (fair-riders-1933.js), with its faces, 1933 dress and seated movement, and this file
 * only says which seats are taken. The parties and their seats are reconstructed (SKY-SERVICE.md,
 * VISITORS.md; liberty L-1933-vehicle-people-4390).
 *
 * Seats are in the car's own frame, metres: `x` along its travel, `y` to its left, `side` the way
 * the rider faces out (+1 left, -1 right). The whole forward outboard bench is kept for the
 * visitor on either deck (sky-service-1933.js car.e, car.n).
 */
/** The cushion over its deck, and where a rider's hips are on it from the car's middle (m). */
export const SKY_CUSHION = 0.4975, SKY_HIP = 0.3;

export function skySeats(number) {
  const seats = [
    { x: -1.28, side: -1, upper: false, v: number },
    { x: 2.29, side: 1, upper: true, v: number + 3 },
  ];
  if (number % 3 !== 0) seats.push({ x: -2.36, side: -1, upper: true, v: number + 6 });
  if (number % 2 === 1) seats.push({ x: -2.45, side: 1, upper: false, v: number + 8 });
  return seats.map((s) => ({ ...s, y: s.side * SKY_HIP, sex: s.v % 2 ? 'f' : 'm' }));
}
