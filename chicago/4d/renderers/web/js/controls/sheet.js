/**
 * The controls, as the Guide's controls sheet lists them (T-2661, NAV-803).
 *
 * Three sheets, one per control scheme (intent.js § controlScheme): touch, where the left
 * thumb walks and the right side of the screen looks, keyboard and mouse, and (T-3749) a
 * game controller. Each row
 * is `[keys, what it does]`; a keyboard row's keys are shown as keys. These are the
 * bindings the page actually has — js/controls/pointerlock.js, hud.js's key handler and
 * navigator.js's (N, 1–9, T-2622) — and tools/test_nav_guide.mjs holds the keyboard
 * sheet to every key the drawer's own list names. T-3445: people, the Interact key (R,
 * js/interact.js) and Go to's photos.
 */
import { controlRows } from './controller-profile.js';

export const CONTROL_SHEETS = {
  touch: {
    title: 'Touch',
    intro: 'Your left thumb walks; the right side of the screen looks.',
    rows: [
      [['Left thumb'], 'walk: touch the lower left and push the way you want to go'],
      [['Push it all the way'], 'run'],
      [['Drag the right side'], 'look around'],
      [['Tap a building'], 'its card: Overview, People, Photos, Sources'],
      [['Tap a person'], 'their card; Follow walks you alongside them'],
      [['Interact'], 'tap to choose a nearby action, such as Open gate or Close door'],
      [['Fly'], 'in Expert mode: rise above the town; ▲ and ▼ appear on the right to climb and descend'],
      [['Go to'], 'a viewpoint, a building or a photo; pick one to go there'],
      [['Tap the small map'], 'the whole field'],
      [['The Navigator'], 'tap the pill at the bottom, or swipe it up, to open it; swipe down to drop it a level'],
    ],
  },
  keyboard: {
    title: 'Keyboard',
    intro: 'Click the scene once and the mouse looks around; Esc gives the cursor back.',
    rows: [
      [['W', 'A', 'S', 'D'], 'walk (the arrow keys work too)'],
      [['Shift'], 'hurry: a run on foot, a gallop on a horse'],
      [['Mouse'], 'look around'],
      [['Z', 'X'], 'turn left and right, without the mouse'],
      [['Click', 'E'], 'inspect a building or a person: its card'],
      [['R'], 'choose a nearby action, such as Open gate or Close door'],
      [['F'], 'fly, or back to walking (in Expert mode)'],
      [['V'], 'the view while driving or riding: from the seat, from behind, from above'],
      [['Space', 'Q'], 'climb and descend, while flying'],
      [['C'], 'the Confidence view'],
      [['G'], 'go to a viewpoint, a building, a corner or a photo'],
      [['M'], 'the whole map'],
      [['T'], 'the time: set the hour, run the clock faster or slower'],
      [['P'], 'change your pace'],
      [['N'], 'open or close the Navigator'],
      [['K'], 'show or hide controller help'],
      [['1–9'], 'open a Navigator app, in the order of its rail'],
      [['H'], 'the menu'],
      [['Esc'], 'give the cursor back, or close what is open'],
    ],
  },
  controller: {
    title: 'Controller',
    intro: 'Controller and keyboard shortcuts work side by side. Change buttons in Settings.',
    get rows() { return controlRows().map(([button, key, action]) => [[button, ...(key ? [key] : [])], action]); },
  },
};

/** The schemes, in the order the sheet offers them. */
export const SCHEMES = ['touch', 'keyboard', 'controller'];
