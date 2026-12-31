// SPDX-License-Identifier: GPL-3.0-or-later
// Reconstructed conversations. A staff line belongs to a post in the scene.
// Neither a name nor a job is taken from the clothes on an anonymous figure.
import { paidOn } from './fair-attendance-1893.js';
import { fairUshers1933 } from './fair-ushers-1933.js';
import { fairVendors1933 } from './fair-vendors-1933.js';

const posts = new Map([...fairUshers1933, ...fairVendors1933].map(p => [p.id, p.role]));
const jobs = {
  guard: {
    work: 'I’m with the Columbian Guard. You’ll know us by the light blue.',
    story: 'A man asked me to find his party. “A lady in a white dress,” he said. We looked out over the court together. He began to laugh.',
  },
  'chair-attendant': {
    work: 'I push a rolling chair and guide the passenger round the grounds. Which sights did you come to see?',
    story: 'One lady asked me to turn her chair round by the water. I was halfway through naming the buildings before I saw what she wanted. A minute to sit and watch the ripples.',
    ask: 'chair',
  },
  ticket: {
    work: 'I sell tickets. Have your money ready, please, so the next party can get through.',
    story: 'A little fellow counted out the change for his whole family. He had to start twice, but he got it right to the penny.',
  },
  usher: {
    work: 'I’m an usher. I try to keep a clear way for the people coming out.',
    story: 'I once called out “This way!” and a whole party turned round. One fellow walked backwards so he could finish looking at the Sky Ride.',
  },
  operator: {
    work: 'I work on one of the rides. Watch for the signal before you step up.',
    story: 'I like to watch the faces coming off a ride. The ones who looked the most doubtful at the start are often the first to ask for another turn.',
  },
  police: {
    work: 'I’m one of the fair police. If you get separated, it helps to have a meeting place picked out.',
    story: 'Three friends promised to meet at the Sky Ride. One waited on the mainland, the others on the island. Always say which tower!',
    ask: 'north',
  },
  guide: {
    work: 'I’m a guide. Pick a place you want to see first and we’ll find it on the plan.',
    story: 'I gave a visitor directions to the island. Before I finished, he had turned his map a full circle. We started over, facing the water.',
    ask: 'signs',
  },
  vendor: {
    work: 'I tend a stand here. I like to call out the change as I count it.',
    story: 'A customer laid down a nickel and a button. I asked which one I ought to put in the till. She laughed and showed me the hole in her pocket.',
  },
  waiter: {
    work: 'I wait on tables. You learn to keep one eye on the door and one on the coffee cups.',
    story: 'Two parties sat down at once and every last one of them wanted a glass of water. I could have used a third arm.',
    ask: 'water',
  },
};

// Local questions follow the sources already keyed in fair-roles.js and
// fair-cards-1893.js. The speaker gives only information available that day.
const visits = {
  // Flinn p. 21. Higinbotham pp. 88–91 and 384. The wheel begins carrying
  // passengers on June 21 in fair-calendar-1893.js.
  '1893': [
    { id: 'chair', terms: /\b(?:rolling chairs?|roller chairs?|hire a chair|chair hire)\b/,
      q: 'What does a rolling chair cost?',
      a: ['Seventy-five cents an hour with a guide to push you.'],
      more: [{ q: 'And without a guide?', a: ['Forty cents an hour if someone in your party does the pushing.'] }] },
    { id: 'wheel', from: '1893-06-21', terms: /\bferris wheel\b/,
      q: 'How long is a ride on the Ferris Wheel?',
      a: ['About twenty-five minutes. Fifty cents buys you two turns.'],
      more: [{ q: 'Where do I buy a ticket?', a: ['At the booth on the north side of the wheel. The south side is for coming out.'] }] },
    { id: 'hours', from: '1893-06-21', terms: /\b(?:after dark|closing time|what time (?:do|does) (?:the )?(?:gates|fair) close)\b/,
      q: 'May we stay after dark?',
      a: ['You may stay on the grounds until eleven tonight.'],
      more: [{ q: 'How early do the gates open?', a: ['At eight in the morning.'] }] },
  ],
  // Rand McNally pp. 44–45, 158–159 and 232–235.
  '1893_downtown': [
    { id: 'train', terms: /\b(?:elevated (?:train|railway)|train fare|fare to the fair)\b/,
      q: 'What’s the fare to the fair?',
      a: ['Five cents on the elevated. That takes you from Congress Street to Jackson Park.'],
      more: [{ q: 'What if I want a cable car?', a: ['One South Side line runs along both State Street and Wabash Avenue here in town.'] }] },
    { id: 'tugs', terms: /\b(?:tugs?|tugboats?|tug boats?)\b/,
      q: 'Where can I see the tugs at work?',
      a: ['Watch the mouth of the river. Look for the little tug first, then see what she’s towing.'] },
    { id: 'prairie', terms: /\b(?:prairie avenue|pullman house)\b/,
      q: 'What’s there to see on Prairie Avenue?',
      a: ['I’d take a look at the Pullman house. You can find it in the guidebook.'],
      more: [{ q: 'How far does the guide take you?', a: ['All the way to Twenty-second Street.'] }] },
  ],
  // Bartley pp. 8–9 and Official Guide pp. 43–44.
  '1933': [
    { id: 'water', terms: /\b(?:drinking fountains?|drink of water|drinking water|thirsty)\b/,
      q: 'Where can I get a drink of water?',
      a: ['Try inside one of the big buildings. Nearly all of them have drinking fountains.'] },
    { id: 'signs', terms: /\b(?:direction signs?|white signs?|signposts?|street signs?)\b/,
      q: 'Which signs should I follow?',
      a: ['Look for the white signs along the main streets. They’ll point you the right way.'],
      more: [{ q: 'What if I want Twelfth Street?', a: ['Look for Roosevelt Road. That’s what they call Twelfth Street now.'] }] },
    { id: 'north', terms: /\b(?:field museum|north entrance|shedd aquarium)\b/,
      q: 'How will I know the North Entrance?',
      a: ['The Field Museum is just west of it. The Shedd Aquarium is close by, too.'] },
  ],
};

export function fairVisit(scene, id, day, child) {
  const key = /^extra:[mf]:([^\s]+)$/.exec(id)?.[1];
  if (child || !key || !Object.hasOwn(visits, scene)) return null;
  let role;
  if (scene === '1893') {
    const attendance = paidOn(day);
    if (!attendance || attendance.closed) return null;
    role = /^fair1893-(guard|chair-attendant)-/.exec(key)?.[1];
  } else {
    if (day !== scene.slice(0, 4) + '-07-01') return null;
    if (scene === '1933' && key.startsWith('fair1933-')) role = posts.get(key.slice('fair1933-'.length));
  }
  const job = jobs[role];
  const asks = visits[scene].filter(q => !q.from || day >= q.from);
  return { role, job, asks };
}
