/** T-3939 — the instrument's ring of keys round the map (js/instrument-ring.js) and its Settings group. */
import { register, t } from './index.js';

// Shared by the map ring and the camera menu. The ring can name the next
// view before the visitor asks to load the camera or their character.
export const cameraModes = Object.freeze(['first', 'shoulder', 'close', 'follow', 'high', 'orbit']);
export const cameraName = mode => t(`ring.camera.${mode}`);
export const nextCameraMode = mode => cameraModes[(cameraModes.indexOf(mode) + 1) % cameraModes.length];

export default register('ring', {
  'key.fly': 'Fly',
  'key.streets': 'Street names',
  'key.sound': 'Sound',
  'key.sound.off': 'Sound is off',
  'key.camera': 'Camera mode',
  'camera.label': 'Camera mode · {current}. Switch to {next} (J)',
  'camera.first': 'First person',
  'camera.shoulder': 'Shoulder',
  'camera.close': 'Close',
  'camera.follow': 'Follow',
  'camera.high': 'High',
  'camera.orbit': 'Orbit',
  'key.window': 'Window',
  'key.recenter': 'Recenter',
  'key.vr': 'VR headset',
  'key.bug': 'Report a bug',
  'key.music': 'Music',
  'key.music.off': 'Music is off',
  'key.jaunts': 'Jaunts',
  'key.people': 'People',
  'key.jump': 'Other years',
  'key.guide': 'Guide',
  'key.settings': 'Settings',
  // T-4118: Expert mode's own key, lit while it is on.
  'key.expert': 'Expert mode',
  'key.expert.on': 'Expert mode: on',
  'key.expert.off': 'Expert mode: off',
  'when.expert': 'In Expert mode',
  'when.touch': 'On a phone or tablet',
  'when.window': 'While Window is open',
  'when.headset': 'Where a headset is offered',
  idle: '{key}: {when}',
  'settings.title': 'Map ring',
  'settings.note': 'The round keys around the map. Pick which ones show and their order; the first sits by the heading. The ring holds about seven at once, and any past that wait for room.',
  'settings.up': 'Move {key} up the ring',
  'settings.down': 'Move {key} down the ring',
  'settings.idle': '{key} where it cannot be used',
  'settings.idle.hide': 'Hidden where it cannot be used',
  'settings.idle.dim': 'Dimmed where it cannot be used',
});
