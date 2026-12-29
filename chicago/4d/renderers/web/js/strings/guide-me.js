/** T-4031 — Guide me: walking directions the visitor follows on foot (js/guide-me.js), its chip
 * over the hint, and the keys that start it on the Map and at a Jaunt stop. */
import { register } from './index.js';

export default register('guideme', {
  'listen.device': 'Listen · Device voice',
  'stop.device': 'Stop · Device voice',
  'listen.speed': 'Narration speed',
  'listen.retry': 'Tap Listen to retry device speech.',
  'listen.play': 'Listen',
  'listen.stop': 'Stop',
  'listen.stopTitle': 'Stop the narration',
  'listen.title': 'Read aloud in a synthetic voice',
  chip: 'Guide',
  place: 'the place',
  start: 'Guiding you to {place}. Follow the line on the map.',
  straight: 'No street way to {place}. Guiding by the straight line.',
  here: 'You are at {place}.',
  arrived: 'Arrived · {place}',
  replanned: 'Off the way. New route from here.',
  stopped: 'Guide me stopped',
  read: '{distance} · {dir}',
  'read.straight': '{distance} · {dir} · direct',
  aria: 'Guide me to {place}: {distance} to go, {dir}.',
  clear: 'Clear',
  'clear.label': 'Stop Guide me',
  'clear.title': 'Stop guiding (Esc)',
  'map.key': 'Guide me',
  'map.label': 'Guide me to {place}: you walk, the way is drawn',
  'jaunt.key': 'Guide me to {place}',
  'jaunt.note': 'You walk; the way is drawn on the map. Next stop picks up the story there.',
});
