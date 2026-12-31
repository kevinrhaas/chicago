// SPDX-License-Identifier: GPL-3.0-or-later
// T-4563. The cards and the performances share local Chicago time.
// See wild-west-audience-1893.js and fireworks-1893.js for the historical evidence.
export const WILD_WEST_SHOWS = Object.freeze({
  season: Object.freeze(['1893-04-03', '1893-10-31']),
  // [first seated, show begins, show ends, last gone] in minutes. T-4633: the show's own 1893
  // advertisement gives "two performances daily, 3 and 8 P.M., rain or shine"
  // (wild_west_advertisement_1893); how long each ran is still an estimate.
  afternoon: Object.freeze([14 * 60 + 15, 15 * 60, 17 * 60 + 15, 17 * 60 + 45]),
  evening: Object.freeze([19 * 60 + 15, 20 * 60, 22 * 60, 22 * 60 + 30]),
});
export const FIREWORK_NIGHTS = Object.freeze({
  regular: Object.freeze({ from: '1893-07-01', to: '1893-10-30', weekdays: Object.freeze([2, 6]), start: '21:00', end: '22:00' }),
  named: Object.freeze({
    '1893-06-08': Object.freeze(['21:00', '21:30']),
    '1893-07-04': Object.freeze(['20:55', '22:00']),
    '1893-10-09': Object.freeze(['19:30', '20:30']),
  }),
});

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = date => months[Number(date.slice(5, 7)) - 1] + ' ' + Number(date.slice(8));
function clock(time) {
  const m = typeof time === 'number' ? time : +time.slice(0, 2) * 60 + +time.slice(3);
  return (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (m < 720 ? ' am' : ' pm');
}
const range = (start, end) => clock(start) + '–' + clock(end);
const { season, afternoon, evening } = WILD_WEST_SHOWS;
const wildWest = {
  title: 'Wild West · advertised showtimes, reconstructed lengths',
  lines: [
    'Daily, ' + day(season[0]) + '–' + day(season[1]) + ', 1893',
    'Afternoon · ' + range(afternoon[1], afternoon[2]),
    'Evening · ' + range(evening[1], evening[2]),
    'Set the clock to either show to watch the Grand Review, the race and the Salute.',
  ],
};
const { regular, named } = FIREWORK_NIGHTS;
const nights = regular.weekdays.map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]);
const fireworks = {
  title: 'Lake fireworks · reconstructed schedule',
  lines: [
    nights.join(' and ') + ', ' + day(regular.from) + '–' + day(regular.to) + ', 1893 · ' + range(regular.start, regular.end),
    'Special evenings in 1893',
    ...Object.entries(named).map(([date, times]) => day(date) + ' · ' + range(...times)),
  ],
};
// The music windows describe playback in audio/catalog.json, not advertised curtain times.
const bands = {
  title: 'Band concerts · reconstructed listening hours',
  lines: ['Daily, May 1–Oct 30, 1893 · 1:30 pm–4:30 pm', 'Also Jun 1–Oct 30 · 8:00 pm–10:00 pm'],
};
const midway = {
  title: 'Midway music · reconstructed listening hours',
  lines: ['Daily, May 1–Oct 30, 1893 · 9:00 am–11:00 pm'],
};
const fountains = {
  title: 'Electric fountains · reconstructed lighting',
  lines: ['Nightly, Jun 1–Oct 30, 1893 · dusk to 11:00 pm'],
};

// Show the whole season even when the clock is outside a performance.
export function showtimesFor1893(id) {
  if (id === 'wild_west_1893') return [wildWest];
  // The bills on the arena in Official Views give the frequency only.
  if (id === 'midway_26') return [{
    title: 'Hagenbeck’s show · 1893',
    lines: ['The sign advertises four performances daily. Exact times are unknown. The scene shows the arena exterior only.'],
  }];
  if (['grand_basin_north', 'grand_basin_south'].includes(id)) return [fountains, bands];
  if (['grand_basin_columbia', 'grand_basin_republic'].includes(id)) return [bands, fountains];
  if (id === 'lakefront_music_stand') return [bands, fireworks];
  if (['great_landing_pier', 'peristyle', 'exposition_music_hall', 'exposition_casino', 'manufactures_liberal_arts'].includes(id)) return [fireworks];
  if (['midway_16', 'midway_18', 'midway_24'].includes(id)) return [midway];
  return [];
}

export const FERRIS_TICKET_HOURS = Object.freeze([9, 18]);
export function sellingTickets(hour) {
  return hour >= FERRIS_TICKET_HOURS[0] && hour < FERRIS_TICKET_HOURS[1];
}
export function fireworkWindow(date) {
  const d = String(date ?? '').slice(0, 10);
  if (!/^1893-\d\d-\d\d$/.test(d)) return null;
  const { named, regular: r } = FIREWORK_NIGHTS;
  if (named[d]) return named[d];
  if (d < r.from || d > r.to || !r.weekdays.includes(new Date(d + 'T12:00:00Z').getUTCDay())) return null;
  return [r.start, r.end];
}
