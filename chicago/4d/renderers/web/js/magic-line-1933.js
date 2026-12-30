// SPDX-License-Identifier: GPL-3.0-or-later
// T-4755. The 1933 Official Guide, pp. 215–216, takes visitors through the
// semicircular Electrical hall past Westinghouse, GE and its House of Magic,
// then to the red stair hall. Lohr, Fair Management, pp. 135 and 196, reports
// almost continuous shows with long waits and a ten o'clock building close.
// Reconstructed spillover at the first canopy door south of the court axis
// (electrical_court part 6). The actual auditorium door and the extent of
// outdoor waiting are unknown. The line uses the scene's visitor hours.
export const magicLine1933 = {
  booth: 'ge_magic',
  site: 'GE House of Magic',
  window: [2405.09, -3185.73],
  leave: [2404.20, -3185.63],
  slots: [
    [2402.99, -3185.28], [2402.70, -3184.40],
    [2402.62, -3183.50], [2402.71, -3182.51],
    [2403.02, -3181.68], [2402.99, -3180.72],
    [2402.97, -3179.80], [2402.85, -3178.89],
  ],
  near: [2402.37, -3178.09],
  come: [2401.42, -3177.76],
  open: minutes => minutes >= 540 && minutes < 1320,
  dy: .082,
};
