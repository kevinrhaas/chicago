// SPDX-License-Identifier: GPL-3.0-or-later
// Only the 1893 district requests these elevations. Keep their faces in the
// existing ground tiles so that picking and shadows use the same geometry.
import { westForkMidway } from './west-fork-1893.js';
import { forkSouth } from './fork-south-1893.js';
import { drawLowney } from './lowney-1893.js';
import { drawChoralHall } from './choral-hall-1893.js';
import { drawMusicHall } from './music-hall-1893.js';
import { drawMerchantTailors } from './merchant-tailors-1893.js';
import { irishMidway } from './irish-midway-1893.js';
import { bazaarsMidway } from './bazaars-midway-1893.js';
import { showsMidway, hallStall } from './shows-midway-1893.js';
import { turkishMidway } from './turkish-midway-1893.js';
import { villageMidway } from './village-midway-1893.js';
import { stateHousesOne } from './state-houses-one-1893.js';
import { stateHousesTwo } from './state-houses-two-1893.js';
import { stateHousesThree } from './state-houses-three-1893.js';
import { stateHousesFour } from './state-houses-four-1893.js';
import { stateHousesFive } from './state-houses-five-1893.js';
import { stateHousesSix } from './state-houses-six-1893.js';
import { drawManufactures, manufacturesPedestals } from './manufactures-1893.js';
import { drawElectricity } from './electricity-1893.js';
import { drawAgriculture } from './agriculture-1893.js';
import { drawColonnade } from './court-colonnade-1893.js';
import { drawMachinery, machineryPorch } from './machinery-1893.js';
import { drawMines } from './mines-1893.js';
import { drawTransportation } from './transportation-1893.js';
import { drawHorticulture } from './horticulture-1893.js';
import { drawArts } from './arts-1893.js';
import { drawTeaGarden } from './japanese-tea-1893.js';
import { drawPuck } from './puck-1893.js';
import { drawChildrens } from './childrens-building-1893.js';
import { drawVeniceMurano } from './venice-murano-1893.js';
import { drawWoman } from './woman-1893.js';
import { drawIllinois } from './illinois-1893.js';
import { drawGovernment } from './government-1893.js';
import { drawLifeStation, drawLighthouse } from './north-inlet-1893.js';
import { drawJapan } from './japan-1893.js';
import { drawCairo } from './cairo-1893.js';
import { drawComfortStation } from './comfort-station-1893.js';
import { drawMarineCafe } from './marine-cafe-1893.js';
import { drawPolishCafe } from './polish-cafe-1893.js';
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
import { drawForestry } from './forestry-1893.js';
import { iceRailway, captiveBalloon } from './midway-rides-1893.js';
import { midwayCanvas } from './midway-canvas-1893.js';
import { drawRabida } from './la-rabida-1893.js';
import { drawKrupp } from './krupp-1893.js';
import { drawLeather } from './leather-1893.js';
import { drawCliffDwellers } from './cliff-dwellers-1893.js';
import { drawYucatan } from './yucatan-ruins-1893.js';
import { drawTransportAnnex } from './transport-annex-1893.js';

export { tagFairCloth } from './fair-wind-1893.js';

// Parts of a hall that stand out from its surveyed outline at the ground.
export const outworks = new Map([['manufactures_liberal_arts', manufacturesPedestals], ['machinery_hall', machineryPorch], ['midway_38', hallStall]]);
export const halls = new Map([
  ['manufactures_liberal_arts', drawManufactures],
  ['electricity_building', drawElectricity],
  ['agriculture_hall', drawAgriculture],
  ['machinery_hall', drawMachinery],
  ['agricultural_colonnade', drawColonnade],
  ['mines_mining', drawMines],
  ['transportation_building', drawTransportation],
  ['horticulture', drawHorticulture],
  ['palace_fine_arts', drawArts],
  ['japanese_tea_house', drawTeaGarden],
  ['puck', drawPuck],
  ['childrens', drawChildrens],
  ['midway_28', drawVeniceMurano],
  ['womans_building', drawWoman],
  ['illinois_building', drawIllinois],
  ['us_government', drawGovernment],
  ...stateHousesOne,
  ...stateHousesTwo,
  ...stateHousesThree,
  ...stateHousesFour,
  ...stateHousesFive,
  ...stateHousesSix,
  ...westForkMidway,
  ...forkSouth,
  ['lowney_pavilion', drawLowney],
  ['menier_pavilion', drawLowney],
  ['choral_hall', drawChoralHall],
  ['exposition_music_hall', drawMusicHall],
  ['exposition_casino', drawMusicHall],
  ['merchant_tailors', drawMerchantTailors],
  ...irishMidway,
  ...bazaarsMidway,
  ...showsMidway,
  ...turkishMidway,
  ...villageMidway,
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
  ['comfort_bicycle', drawComfortStation],
  ['marine_cafe', drawMarineCafe],
  ['polish_cafe', drawPolishCafe],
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
  ['cold_storage_house', drawColdStorage],
  ['forestry_building', drawForestry],
  // T-4616: the south grounds, each from its 1893 photograph
  ['la_rabida_convent', drawRabida],
  ['krupp_exhibit', drawKrupp],
  ['leather_exhibit', drawLeather],
  ['cliff_dwellers', drawCliffDwellers],
  ['ruins_of_yucatan', drawYucatan],
  ['transportation_annex', drawTransportAnnex],
]);

// T-4412: the Midway's two rides stand in the lots behind and beside these
// concessions (Rand McNally's handbook: the Ice Railway entered south past
// St. Peter's model, the balloon park on the north side next to the Chinese
// Village). Each is drawn after its neighbour, and runs as a fair service.
for (const [id, ride] of [['midway_35', iceRailway], ['midway_8', captiveBalloon]]) {
  const before = halls.get(id);
  halls.set(id, (record, datum, bottom, api) => {
    if (before) before(record, datum, bottom, api);
    else for (const part of record.parts) api.draw(part, datum, bottom);
    ride(record, datum, api);
  });
}

// The two marquees and the kiosk Official Views plate 91 shows before the Persian concession.
{
  const palace = halls.get('midway_39');
  halls.set('midway_39', (record, datum, bottom, api) => { palace(record, datum, bottom, api); midwayCanvas(record, datum, bottom, api); });
}
