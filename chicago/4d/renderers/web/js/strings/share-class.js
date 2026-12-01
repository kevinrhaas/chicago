/** Share with a class: Google Classroom, Microsoft Teams, or a link for Canvas or Schoology
 * (js/share-class.js). */
import { register } from './index.js';

export default register('share-class', {
  group: 'Share with your class',
  classroom: 'Google Classroom',
  teams: 'Microsoft Teams',
  copy: 'Copy for Canvas or Schoology',
  newTab: '(opens in a new tab)',
  classroomSaid: 'Google Classroom opened in a new tab. Choose the class and post it there.',
  teamsSaid: 'Microsoft Teams opened in a new tab. Choose the class and post it there.',
  copied: 'Title and link copied. Paste them into a Canvas, Schoology or other class page.',
  copyFallback: 'Copy this link by hand: {url}',
  jauntTitle: 'Share this jaunt with your class',
  jauntIntro: 'Students who open the link land in {year} with this jaunt ready to start.',
});
