/** T-3929: Ask your own question (js/own-question.js), on a person's card and the ask card. */
import { register } from './index.js';

export default register('own-question', {
  title: 'Ask your own question',
  how: 'Answered only from their record, in its own words. Your question stays on this device.',
  label: 'Your question',
  placeholder: 'When were they born? What was their work?',
  ask: 'Ask',
  try: 'Try',
  youAsked: 'You asked: {q}',
  said: 'What the record says',
  none: 'The record doesn’t say.',
  can: 'It can tell you {list}.',
  empty: 'Type a question first.',
  long: 'Keep the question under {n} letters.',
  sourceOne: 'From the record’s source:',
  sources: 'From the record’s {n} sources:',
  noRecord: 'No record names this person, so there is nothing to answer your own question from.',
  'suggest.work': 'What was their work?',
  'suggest.born': 'When were they born?',
  'suggest.from': 'Where did they come from?',
  'suggest.home': 'Where did they live?',
  'suggest.family': 'Who was in their family?',
  'suggest.death': 'When did they die?',
  'suggest.known': 'How do we know about them?',
});
