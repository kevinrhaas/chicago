/** T-2735 — the way home: the recall prompt and the reverse ring.
 * Machine lore (the eyebrow, the ring's lines, the lamps) is written in sentence case here;
 * the stylesheet sets it in mono caps. */
import { register } from './index.js';

export default register('recall', {
  eyebrow: 'Temporal recall',
  code: '{year} › Observatory',
  'code.plain': 'Observatory',
  // The teen playtest, 2026-12-05: plain words for where Return goes.
  title: 'Leave Chicago, {year}?',
  'title.plain': 'Leave this place?',
  body: "You'll go back to the year picker.",
  'body.plain': "You'll go back to the year picker.",
  // …and, when a jaunt is under way, that it ends.
  jaunt: 'Your jaunt, {title}, ends.',
  'jaunt.district': 'Open Jaunts when you return to continue your saved outing.',
  'jaunt.plain': 'Your jaunt ends.',
  cancel: 'Cancel',
  confirm: 'Return',
  'ring.release': 'Releasing field lock',
  'ring.rewind': 'Time mesh rewinding',
  'ring.home': 'Recall confirmed · Observatory',
  'lamp.arrive': 'Arrive',
  'lamp.lock': 'Lock',
  'lamp.scan': 'Scan',
  abort: 'Abort',
  // T-3390: the same prompt before the Navigator's Jump leaves for another year.
  'jump.eyebrow': 'Temporal jump',
  'jump.code': '{from} › {to}',
  'jump.code.plain': '› {to}',
  'jump.title': 'Depart {from} for {to}?',
  'jump.title.plain': 'Depart for {to}?',
  'jump.body': "You'll arrive in Chicago on {when}.",
  'jump.body.plain': "You'll arrive on {when}.",
  'jump.confirm': 'Depart',
  // The owner, 2026-11-27: the same prompt before End leaves a jaunt.
  'end.eyebrow': 'Outing control',
  'end.code': 'End jaunt',
  'end.title': 'End this jaunt?',
  'end.body': '{title} closes. Jaunts pauses it instead.',
  'end.body.plain': 'The outing closes. Jaunts pauses it instead.',
  'end.body.closing': '{title} closes before its last look ends.',
  'end.body.closing.plain': 'The outing closes before its last look ends.',
  'end.confirm': 'End',
});
