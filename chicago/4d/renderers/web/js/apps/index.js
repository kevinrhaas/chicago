/**
 * The Navigator's apps (T-2618), in one list so the device can register them all at boot.
 * Each app is its own file and its lane's to change; the list itself changes only when an
 * app is added or retired. The rail shows at most MAX_ICONS of them (nav-rail.js).
 */
import home from './home.js';
import jaunts from './jaunts.js';
import goto from './goto.js';
import roam from './roam.js';
import inspect from './inspect.js';
import people from './people.js';
import map from './map.js';
import logbook from './logbook.js';
import pack from './pack.js';
import { itemsOf } from '../pack-items.js';
import confidence from './confidence.js';
import move from './move.js';
import jump from './jump.js';
import guide from './guide.js';
import settings from './settings.js';

export const APPS = [home, jaunts, goto, roam, inspect, people, map, logbook, pack, confidence, move, jump, guide, settings];

// The arrival and in-town rails show the same choices, even before the visitor
// picks up anything. A spent fare still belongs on the fair’s Still to find list.
// These districts have conversation clues even though they have no catalogue sellers.
export const appsForScene = scene => (itemsOf(scene).length || ['1812', '1893_downtown', '1933'].includes(String(scene)))
  ? APPS : APPS.filter(app => app.id !== 'pack');
