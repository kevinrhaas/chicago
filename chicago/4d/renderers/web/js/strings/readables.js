import { register } from './index.js';
// T-4033: the reader card for a document set out in the town (readable-card.js).
export default register('readables', {
  'kind.newspaper': 'Newspaper',
  'kind.notice': 'Notice',
  'kind.statute': 'Printed law',
  'kind.advert': 'Advertisement',
  dated: 'Dated {date}',
  close: 'Close the document',
  read: 'Read',
  held: 'The text, as we hold it',
  source: 'Source',
  picture: 'Picture',
  'reading.transcription_mediated': 'Read in a transcription of a damaged page. Words in [square brackets] were filled in by its transcriber; […] marks words lost.',
  'reading.read_from_record': 'Copied word for word from our record of the source.',
  retold: 'At a younger reading age, the text is retold in plainer words: the retelling is ours, not the document\'s.',
  placed: 'Where it lies here is one of our liberties: nothing records it at this spot.',
  pictureNone: 'No picture of this is held.',
});
