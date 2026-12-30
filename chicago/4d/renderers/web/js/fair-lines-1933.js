// SPDX-License-Identifier: GPL-3.0-or-later
// T-4755. Positions, file lengths and how early visitors arrive are estimates.
// The admission cycle is the same one used by the 23rd Street cashiers.
import { queueVisitors1933, admissionLanes1933 } from './gate-arrivals-1933.js';
import { magicLine1933 } from './magic-line-1933.js';

// The Official Guide describes hourly admissions at Adler (p. 43) and Wings
// at 7, 8 and 9 p.m. (pp. 220–221). Allow the last few arrivals to file in.
const beforeShow = (first, last, lead) => minute => {
  const hour = Math.floor((minute + lead) / 60);
  return hour >= first && hour <= last && minute < hour * 60 + 3;
};
const adler = {
  site: 'Adler Planetarium', booth: 'adler_show', offset: 4, dy: .082,
  // Follow the north edge of the west forecourt. Keep the full stair clear.
  window: [2541,-2276.5], leave: [2539.76,-2276.25],
  slots: [[2539.05,-2275.44],[2538.88,-2274.49],[2538.79,-2273.6],
    [2538.58,-2272.69],[2538.25,-2271.74],[2537.99,-2270.89],[2537.69,-2270.03]],
  near: [2537.27,-2269.17], come: [2536.75,-2268.28],
  open: beforeShow(10,17,30),
};
const wings = {
  site: 'Wings of a Century', booth: 'wings_show', offset: 2, dy: .082,
  // Admissions at the north end of the promenade screen. The ticket price
  // is documented, but a separate box office here is not established.
  window: [2591.62,-5699.52], leave: [2591.26,-5697.69],
  slots: [[2591.02,-5698.82],[2590.35,-5699.56],[2589.72,-5700.25],
    [2589.39,-5701.14],[2589.17,-5702.03],[2589.33,-5702.97]],
  near: [2589.73,-5703.86], come: [2589.46,-5704.73],
  open: beforeShow(19,21,25),
};
export const stadiumLines1933 = [
  {site:'Soldier Field southbound', booth:'stadium', offset:1, dy:.082,
    window:[1875.24,-2585.34], slots:[[1874.50,-2586.94],[1874.34,-2588.10],[1874.18,-2589.21]],
    leave:[1876.45,-2586.88], near:[1874.18,-2590.36], come:[1874.22,-2591.35]},
  {site:'Soldier Field northbound', booth:'stadium_back', offset:5, dy:.082,
    window:[1887.97,-2664.51], slots:[[1888.71,-2662.92],[1888.87,-2661.76],[1889.03,-2660.65]],
    leave:[1886.76,-2662.98], near:[1889.03,-2659.50], come:[1889.12,-2658.48]},
];
export const showLines1933 = [adler, wings, {...magicLine1933,offset:3}];

export function fairLines1933() {
  const rows = [...showLines1933,...stadiumLines1933].flatMap(line =>
    queueVisitors1933(line).map(p => ({...p, open:line.open})));
  const [e,n] = wings.window;
  const [x,y] = wings.slots[0];
  rows.push({id:'wings_1933_usher', site:wings.site, sex:'m', role:'usher',
    action:'guide', e,n,dy:wings.dy,yaw:Math.atan2(x-e,y-n)*180/Math.PI,open:wings.open});
  return rows;
}

// Reserve the path through a line even outside show hours. The promenade
// circuits run all day and do not move out of the way when the line opens.
export function admissionPaths1933() {
  return [...admissionLanes1933(),...stadiumLines1933,...showLines1933].map(
    ({booth,slots,come,near,leave}) => ({booth, path:[...(booth===wings.booth?[wings.window]:[]),leave,...slots,near,come]}));
}
