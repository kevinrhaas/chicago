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
import { drawLifeStation, drawLighthouse } from './north-inlet-1893.js';
import { drawJapan } from './japan-1893.js';
import { drawCairo } from './cairo-1893.js';
import { drawMarineCafe } from './marine-cafe-1893.js';
import { drawJava } from './java-1893.js';
import { midwayFronts } from './midway-fronts-1893.js';
import { drawVienna } from './vienna-1893.js';
import { drawGerman } from './german-1893.js';
import { drawGermanyPavilion } from './germany-pavilion-1893.js';
import { drawSpain } from './spain-1893.js';
import { islandPavilions } from './island-pavilions-1893.js';
import { europeanPavilions } from './european-pavilions-1893.js';
import { commonwealth } from './commonwealth-1893.js';
import { americanPavilions } from './american-pavilions-1893.js';
import { drawChinese } from './chinese-1893.js';
import { drawLibbey } from './libbey-1893.js';
import { drawDairy } from './dairy-1893.js';
import { drawAnthropology } from './anthropology-1893.js';
import { drawStock } from './stock-1893.js';
import { yardFacades } from './stock-yards-1893.js';
import { drawColdStorage } from './cold-storage-1893.js';
import { stateFacades } from './state-pavilions-1893.js';
import { stateHalls } from './state-halls-1893.js';
import { stateClubhouses } from './state-clubhouses-1893.js';

export { tagFairCloth } from './fair-wind-1893.js';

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
  ['life_saving', drawLifeStation],
  ['lighthouse', drawLighthouse],
  ['foreign_japan', drawJapan],
  ['foreign_germany', drawGermanyPavilion],
  ['foreign_spain', drawSpain],
  ...islandPavilions,
  ...europeanPavilions,
  ...commonwealth,
  ...americanPavilions,
  ['midway_18', drawCairo],
  ['marine_cafe', drawMarineCafe],
  ['midway_24', drawJava],
  ...midwayFronts,
  ['midway_7', drawVienna],
  ['midway_21', drawGerman],
  ['midway_8', drawChinese],
  ['midway_29', drawLibbey],
  ['dairy_1893', drawDairy],
  ['anthropology', drawAnthropology],
  ['stock_pavilion', drawStock],
  ...yardFacades,
  ...stateFacades,
  ...stateHalls,
  ...stateClubhouses,
  ['cold_storage_house', drawColdStorage],
]);
