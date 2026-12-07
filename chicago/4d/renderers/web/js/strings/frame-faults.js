/** T-4052 — the town's frame loop keeps drawing past a fault (js/frame-faults.js). */
import { register } from './index.js';

export default register('frame-faults', {
  stuck: 'Something keeps stopping the town drawing. Reload the page to carry on.',
});
