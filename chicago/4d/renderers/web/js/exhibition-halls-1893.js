// SPDX-License-Identifier: GPL-3.0-or-later
// Only the 1893 district requests these elevations. Keep their faces in the
// existing ground tiles so that picking and shadows use the same geometry.
import { drawManufactures } from './manufactures-1893.js';
import { drawElectricity } from './electricity-1893.js';
import { drawAgriculture } from './agriculture-1893.js';
import { drawMachinery } from './machinery-1893.js';
import { drawMines } from './mines-1893.js';
import { drawTransportation } from './transportation-1893.js';
import { drawHorticulture } from './horticulture-1893.js';
import { drawArts } from './arts-1893.js';
import { drawWoman } from './woman-1893.js';
import { drawIllinois } from './illinois-1893.js';
import { drawGovernment } from './government-1893.js';
import { drawJapan } from './japan-1893.js';

export const halls = new Map([
  ['manufactures_liberal_arts', drawManufactures],
  ['electricity_building', drawElectricity],
  ['agriculture_hall', drawAgriculture],
  ['machinery_hall', drawMachinery],
  ['mines_mining', drawMines],
  ['transportation_building', drawTransportation],
  ['horticulture', drawHorticulture],
  ['palace_fine_arts', drawArts],
  ['womans_building', drawWoman],
  ['illinois_building', drawIllinois],
  ['us_government', drawGovernment],
  ['foreign_japan', drawJapan],
]);
