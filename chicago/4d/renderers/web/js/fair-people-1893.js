// SPDX-License-Identifier: GPL-3.0-or-later
import { VISITOR_SHARE, chance } from './fair-parties.js';
import * as THREE from 'three';

// A lightly attended July 1 scene. See FAIR-PEOPLE.md.
// Cropped, offset stretches of the three 1893 walk registers. Each lane is
// in walking order, east/north metres. Keep the busy central axis clear.
const lanes = [
  // Transportation and Choral Hall junction
  [4379.9, -11663.56, 4430.96, -11785.2],
  [4578.16, -11746.27, 4494.32, -11772.73],
  [4584.06, -11736.91, 4670.41, -11694.32],
  // Transportation east frontage
  [4486.8, -11935.65, 4427.91, -11795.16],
  // Mines and Electricity avenue
  [4585.9, -11744.36, 4618.68, -11826.9],
  [4666.56, -11959.91, 4614.9, -11837.09],
  // Elevated approach to Terminal Station
  [4319.99, -11976.46, 4369.38, -11986.83],
  [4526.88, -12000.71, 4578.8, -12014.76],
  [4637.37, -12036.57, 4584.87, -12023.03],
  // Terminal to Electricity
  [4552.48, -12008.27, 4666.39, -11960.33],
  [4669.25, -11967.12, 4555.34, -12015.06],
  [4673.55, -11957.13, 4794.71, -11900],
  [4715.57, -11945.46, 4676.69, -11963.79],
  [4797.85, -11906.66, 4763.49, -11922.86],
  // Terminal to the rotunda
  [4597.77, -12095.6, 4676.04, -12058.57],
  // Basin and South Canal turn
  [4803.13, -11906.6, 4803.23, -11929.98],
  [4803.29, -11943.91, 4803.41, -11970.28],
  [4796.97, -11970.3, 4796.68, -11905.63],
  [4818.35, -12008.8, 4834.1, -12045.93],
  [4828.17, -12048.44, 4798.8, -11979.22],
  [4837.56, -12049.22, 4866.01, -12059.73],
  [4874.97, -12069.91, 4835.33, -12055.26],
  // Machinery Hall north promenade
  [4507.37, -12240.41, 4601.13, -12198.11],
  [4604.42, -12205.4, 4510.66, -12247.71],
  [4608.44, -12194.83, 4745.67, -12133.47],
  [4792.25, -12121.4, 4611.7, -12202.13],
  [4796.25, -12110.82, 4874.56, -12075.14],
  [4877.88, -12082.42, 4799.56, -12118.1],
  // Administration to Machinery Hall
  [4747.67, -12129.83, 4722.98, -12075.21],
  // Machinery to colonnade
  [4888.13, -12076.35, 4938.92, -12174.88],
  // Agriculture canal promenade
  [4959.59, -12047.22, 5000.27, -12159.92],
  // Portico to Stock Pavilion
  [5082.2, -12247.31, 5060.66, -12196.94],
  // Agricultural Implements south walk
  [5102.61, -12263.32, 5240.32, -12202.92],
  // Agriculture north frontage
  [5044.55, -12001.76, 5179.29, -11943.7],
  [5234.18, -11926.81, 5189.18, -11946.42],
  // Grand Basin south terrace
  [4958.88, -12014.02, 5174, -11907.33],
  [5177.47, -11914.34, 4962.35, -12021.02],
  // Manufactures south frontage
  [4871.82, -11870, 5002.42, -11812.6],
  [5135.19, -11761.48, 5012.32, -11815.29],
  // Grand Basin north terrace
  [4873.95, -11872.71, 4897.74, -11877.89],
  [4896.56, -11883.28, 4872.77, -11878.1],
  [4903.74, -11877.38, 5010.47, -11834.67],
  [5012.52, -11839.8, 4905.79, -11882.51],
  [5017.74, -11831.6, 5138.24, -11777.86],
  [5140.49, -11782.9, 5019.98, -11836.64],
  // Manufactures west promenade
  [4686.43, -11388.58, 4752.49, -11543.22],
  [4808.97, -11691.65, 4750.12, -11552.92],
  [4817.54, -11696.78, 4871.8, -11833.69],
  // Manufactures lakeside arcade
  [4932.99, -11313.88, 5009.97, -11495.47],
  [5089.1, -11693.21, 5008.04, -11504.99],
  // Lake promenade
  [4994.17, -11356.51, 4972.68, -11278.12],
  [5001.47, -11362.51, 5034.72, -11448.15],
  [5076.34, -11566.67, 5032.93, -11457.44],
  [5084.06, -11572.15, 5120.05, -11657.27],
  [5167.32, -11751.51, 5119.06, -11666.66],
  // Cottage Grove entrance to the Midway
  [2605.09, -11109.77, 2683.45, -11109.24],
  [2683.51, -11117.24, 2605.15, -11117.77],
  [2691.45, -11109.18, 2838.3, -11108.18],
  [2838.36, -11116.18, 2691.51, -11117.18],
  [2846.3, -11108.12, 3070.58, -11106.59],
  [3070.63, -11114.59, 2846.36, -11116.12],
  [3078.39, -11106.36, 3111.5, -11104.71],
  [3111.9, -11112.7, 3078.79, -11114.35],
  // Ferris Wheel north passage
  [3153.48, -11075.44, 3218.16, -11075],
  [3218.21, -11082.71, 3153.53, -11083.15],
  // Ferris Wheel south passage
  [3156.16, -11135.72, 3219.04, -11135.81],
  [3219.03, -11143.52, 3156.15, -11143.43],
  // Street in Cairo exhibit walk
  [3251.43, -11105.93, 3251.3, -11077.44],
  // Midway Plaisance to the Illinois Central crossing
  [3259.54, -11107.56, 3365.27, -11104.16],
  [3368.52, -11112.05, 3259.8, -11115.55],
  [3376.83, -11103.86, 3566.65, -11100.87],
  [3566.77, -11108.86, 3376.45, -11111.86],
  [3574.66, -11100.75, 3757.83, -11098.36],
  [3757.94, -11106.35, 3574.76, -11108.75],
  [3765.8, -11098.22, 3886.44, -11095.74],
  [3886.6, -11103.73, 3765.96, -11106.22],
  [3894.49, -11095.62, 3966.3, -11095.14],
  [3966.35, -11103.14, 3894.55, -11103.62],
  [3974.29, -11095.08, 4041.35, -11094.62],
  [4041.41, -11102.62, 3974.34, -11103.08],
  // German Village garden approach
  [3564.7, -11053.05, 3445.25, -11053.86],
  // German Village court link
  [3517.65, -11083.44, 3517.52, -11054.21],
  // Stock shed aisle 1
  [4672.78, -12575.53, 4672.36, -12479.55],
  // Central stock shed aisle
  [5057.63, -12406.62, 5058.43, -12587.67],
  // East stock grounds perimeter
  [5344.02, -12575.66, 5343.58, -12477.32],
  // Stony Island gate walk. Keep east of the 57th and 60th Street booths.
  [4197.29, -10409.19, 4194.92, -10486.3],
  [4193.21, -10596.72, 4194.97, -10494.23],
  [4193.63, -10999.05, 4191.6, -10796.15],
  [4197.60, -11218.22, 4195.97, -11102.17],
  [4201.57, -11564.14, 4200.56, -11499.28],
  // Fifty-seventh Street to the state buildings
  [4246.61, -10598.06, 4292.33, -10597.75],
  [4418.62, -10601.49, 4300.36, -10602.29],
  [4426.57, -10596.83, 4494.23, -10596.37],
  [4569.31, -10600.45, 4502.25, -10600.91],
  [4577.26, -10595.79, 4668.53, -10595.18],
  // State avenue
  [4294.84, -10664.24, 4296.04, -10708.83],
  [4481.75, -10468.09, 4432, -10467.97],
  [4489.85, -10463.69, 4568.85, -10467.44],
  // Central state walk
  [4424.1, -10469.63, 4424.66, -10595.15],
  // Eastern state walk
  [4571.2, -10594.13, 4570.67, -10473.94],
  // California walk
  [4276.14, -10842.18, 4284.7, -10790.93],
  [4279.11, -10850.91, 4268.6, -10897.55],
  // Western approach to Fine Arts
  [4339.71, -10833.3, 4312.84, -10882.06],
  // Lakeshore promenade
  [4732.76, -10588.82, 4759.73, -10641.16],
  [4798.17, -10709.81, 4759.4, -10650.61],
  [4806.8, -10713.68, 4851.36, -10780.22],
  [4912.2, -10848.86, 4861.23, -10799.83],
  [4921.42, -10851.01, 4950.12, -10881.84],
  // Foreign exhibition walk
  [4698.52, -10706.18, 4703.94, -10759.63],
  // Ceylon to Haiti
  [4726.5, -10686.16, 4759.88, -10716.68],
  // Inlet restaurant row
  [4888.15, -10929.18, 4809.79, -10929.18],
  // North Pond southern walk
  [4687.41, -10858.17, 4702.05, -10811.33],
  // Fifty-ninth Street entrance boulevard
  [4235.36, -11004.08, 4287.53, -11003.73],
  [4384.57, -11013.32, 4295.48, -11011.77],
  [4392.61, -11005.36, 4449.53, -11004.98],
  // West gate to the horticultural gardens
  [4244.91, -11093.77, 4245.61, -11048.38],
  [4248.53, -11101.78, 4248.83, -11168.83],
  [4245.36, -11217.89, 4245.17, -11176.83],
  [4248.98, -11225.89, 4248.16, -11271.08],
  [4244.08, -11324.22, 4244.38, -11279.02],
  [4247.74, -11332.21, 4248.01, -11391.55],
  [4243.45, -11442.35, 4244.26, -11399.52],
  [4247.06, -11450.37, 4247.46, -11539.25],
  // Horticulture west promenade
  [4280.73, -11270.81, 4280.52, -11225.62],
  [4284.43, -11278.78, 4284.74, -11345.22],
  [4281.4, -11424.4, 4281.08, -11353.24],
  [4285.1, -11432.38, 4285.34, -11485.82],
  [4281.89, -11539.02, 4281.68, -11493.83],
  // Horticulture east promenade
  [4378.53, -11224.97, 4378.74, -11268.37],
  [4374.9, -11337.52, 4374.62, -11276.38],
  [4394.56, -11350.11, 4394.86, -11415.36],
  [4376.17, -11494.65, 4375.89, -11432.35],
  // Horticulture lagoon terrace
  [4402.54, -11509.83, 4401.37, -11243.12],
  // Choral Hall lagoon walk
  [4372.17, -11573.17, 4372.46, -11639.43],
  // Fisheries lagoon walk
  [4669.4, -11061.55, 4726.24, -11037.63],
  // Government Plaza lakeside walk
  [4931.15, -11036.68, 4939.61, -10990.13],
  [4936.12, -11044.95, 4938.93, -11096.62],
  [4945.64, -11158.18, 4934.51, -11105.23],
  [4952.6, -11164.94, 4964.55, -11229.08],
  // Federal approach from the inlet
  [4930.23, -11044.67, 4880.62, -11063.51],
  [4823.69, -11080.26, 4871.52, -11062.04],
  [4818.01, -11087.53, 4780.03, -11103.97],
  // Government Plaza central promenade
  [4899.58, -11120.5, 4823.71, -11152.8],
  // Government Plaza south promenade
  [4782.71, -11308.66, 4847.85, -11281.68],
  [4920.05, -11259.09, 4857.33, -11283.8],
  // Government Building south terrace
  [4822.2, -11252.69, 4763.56, -11277.77],
  [4709.1, -11295.08, 4754.59, -11276.99],
  [4694.27, -11280.93, 4672.16, -11229.94],
  [4651.97, -11175.8, 4672.7, -11220.96],
  // Government Building north terrace
  [4761.98, -11115.26, 4700.35, -11142.08],
  // North Lagoon promenade
  [4667.75, -11286.88, 4638.32, -11216.5],
  // North Manufactures promenade
  [4729.76, -11338.2, 4775.22, -11320.63],
  [4837.97, -11306.58, 4784.91, -11324],
  [4843.19, -11297.75, 4907.77, -11270.26],
  // Island west garden walk
  [4481.5, -11417.21, 4478.36, -11377.93],
  [4484.17, -11424.97, 4488.42, -11457.57],
  // Island central loop
  [4593.14, -11488.65, 4579.2, -11467.96],
  // Wooded Island Jaunt path
  [4522.77, -11376.4, 4522.91, -11405.05],
  // Island meadow path
  [4595.73, -11496.75, 4565.58, -11486.87],
];

// The stand identifies a post, never a historical employee. Heading is
// clockwise from north. Solid waist-high counters need a clear side.
const posts = [
  ['ferris-north', 'ticket', 3197.6, -11091.8, 15],
  ['java-ticket', 'ticket', 3691.52, -11080.53, 158],
  ['kiosk1540-front', 'ticket', 3915.285, -11153.26, 90],
  ['kiosk1551-front', 'ticket', 4166.275, -11125.52, 270],
  ['kiosk1676-front', 'ticket', 2608.955, -11098.723, 160],
  ['ferris-south', 'gate', 3207.12, -11129.87, 205],
  ['german-gate', 'gate', 3453.2, -11086.48, 155],
  ['libbey-door', 'gate', 3875.25, -11077.84, 202],
  ['moorish-door', 'gate', 3284.95, -11131.01, 26],
  ['wheel-service', 'service', 3225.94, -11110.87, 270],
  ['cider-press', 'refreshments', 3128.88, -11147.95, 23],
  ['awning1313-back', 'refreshments', 3152.551, -11106.47, 90],
  ['awning1438-back', 'refreshments', 3607.11, -11122.921, 0],
  ['awning472-back', 'refreshments', 4504.498, -11942.645, 250],
  ['swedish', 'refreshments', 4607.67, -10979.87, 193],
  ['polish', 'refreshments', 4737.3, -10961.29, 159],
  ['cleanup-north', 'grounds', 4598.91, -10981.75, 281],
  ['cleanup-wheel', 'grounds', 3181.19, -11108.8, 81],
  ['cleanup-court', 'grounds', 4828.31, -12087.94, 78],
  ['cleanup-midway', 'grounds', 3370.16, -11120.35, 14],
  // T-4503. At the lunch window and the open western bay in plate 38.
  ['comfort-lunch', 'refreshments', 4267.86, -10991.55, 179.6],
  ['popcorn', 'refreshments', 4525.126, -11979.446, 157],
];

// The ordinary summer silhouettes in the shared wardrobe. A dress key
// borrows clothes only. No resident's name or story travels with them.
const suit = 'glessner_john_j_1904', day = 'glessner_frances_m_1904';
const blouse = 'nelson_christine_1904_errand', worker = 'anonymous_working_driver_1904';
const outing = [
  [suit,'corwith_charles_r'], [day,'bellas_emeline_c'],
  [blouse,'rothschild_mrs_m_m_c1900_may_dick'], [suit,'jones_fernando'],
  [worker], [day,'bellas_mrs_t_h'], [suit,'mcbean_a_j_f'],
  [blouse,'shortall_john_l_c1900_ellen_downey'], [suit,'meyer_carl'],
  [day,'armour_mrs_philip_d'], [suit,'bellas_t_h'], [suit,'borland_bruce']
];
const aprons = [
  ['ryan_kate_1904_cook','mcbirney_hugh_j_c1900_mary_cainey'],
  ['reynolds_mary_1904_maid','buckingham_e_c1900_anna_anderson']
];
const children = [['child_boy_1904','field_henry'],['child_girl_1904','glessner_elizabeth']];
/** The same clothes on the walks of the city's 1893 districts (city-people-1893.js). */
export const CITY_DRESS = Object.freeze({ outing, worker, children });

// T-4352. Sight lines from the Wheel passages and open Basin terraces.
// Centres from ferris_wheel and fair_basin in data/context/1893.json.
// Look up toward a passing car or a figure, without leaving the lane.
const wheel = { e: 3202.36, n: -11110.866, height: 25 };
const fountain = { e: 4836.317, n: -11993.331, height: 7 };
const republic = { e: 5187.147, n: -11846.803, height: 16 };
function fairSight({ e, n, heading }) {
  const h = heading * Math.PI / 180;
  for (const q of [wheel, fountain, republic]) {
    const de = q.e - e, dn = q.n - n;
    const d = Math.hypot(de, dn);
    if (d > (q === wheel ? 48 : 95)) continue;
    // Keep to the passages beside the Wheel and the water side of
    // Agriculture. Let a sight already behind a visitor pass.
    if (q === wheel && Math.abs(dn) < 22) continue;
    if (q === republic && n < -11922) continue;
    if (de * Math.sin(h) + dn * Math.cos(h) >= -0.12 * d) return q;
  }
  return null;
}

export function createFairPeople(hour, {survey=false}={}) {
  const people = [];
  function add(key, role, [asset_id, dress], at, detail = {}) {
    people.push({ person:'fair1893-'+key, asset_id, role, at, far:true, wholeNear:true,
      ...(dress ? { dress_of:'pa1904_'+dress } : {}), ...detail });
  }
  let cook = 0;
  posts.forEach(([key,role,e,n,heading_deg],i) => {
    const outfit = role==='refreshments' ? aprons[cook++%2]
      : role==='grounds' || role==='service' ? [worker] : outing[i%2 ? 10 : 11];
    const task = role==='grounds' ? 'sweep' : role==='gate' || role==='service' ? 'inspect' : null;
    const concession = role==='refreshments' || role==='gate' || key==='ferris-north' || key==='java-ticket';
    add(key,role,outfit,{e,n,heading_deg},{task,
      ...(concession ? { outfitPin: body => numberPin(body,outfit[0],i+1) } : {})});
  });
  // Companions pause off the moving lanes. Children stay with adults.
  const parties = [
    [4791,-11909,118], [4810,-11948,95], [4910,-11874,150],
    [5056,-11963,335], [3157,-11089,148], [3204,-11088,176],
    [3470,-11097,19], [3701,-11091,338], [3870,-11094,25]
  ];
  parties.forEach(([e,n,h],i) => {
    const a = h*Math.PI/180;
    add('party-'+i,'visitor',outing[(i*5+1)%outing.length],{e,n,heading_deg:h+9});
    add('companion-'+i,'visitor',i%3===0 ? outing[(i+3)%outing.length] : children[i%2],
      {e:e+1.12*Math.cos(a),n:n-1.12*Math.sin(a),heading_deg:h-13});
  });
  // The cropped ends are in the open. Give each visitor the same two
  // points in reverse for the walk back. Keep both paths stable on reread.
  lanes.forEach(([e,n,x,y],i) => {
    const length = Math.hypot(x-e,y-n);
    const parts = Math.ceil(length/85);
    for(let j=0;j<parts;j++){
      // Keep all posts and waiting families. Thin the additional solo
      // walks here, independently of the much larger day crowd.
      if (!survey && chance('lane:'+i+':'+j) >= VISITOR_SHARE) continue;
      const point = t => [e+(x-e)*t/parts,n+(y-n)*t/parts];
      const path = [point(j),point(j+1)];
      const [east,north] = path[0];
      const k = i*7+j*5;
      add('walk-'+i+'-'+j,'visitor',outing[k%outing.length],
        {e:east,n:north,heading_deg:Math.atan2(x-e,y-n)*180/Math.PI},
        {activity:'walk', kind:'stroll', sightAt:fairSight, path, returnPath:[path[1],path[0]], pace:.93+(k%9)*.048, north: n > -11000 || (n > -11600 && e > 4330)});
    }
  });
  return {
    people,
    assetIds:[...new Set(people.map(p=>p.asset_id))],
    outdoors(v, within, limit) {
      const h = hour() ?? 9.25;
      if (h < 7.5 || h >= 23) return [];
      const found = [];
      for (const p of people) {
        if ((h < 9 || h >= 18) && p.role !== "visitor" && p.role !== "ticket" && p.role !== "grounds") continue;
        if (h >= 18 && (p.north || p.asset_id.startsWith('child_') || p.person.startsWith('fair1893-party-') || p.person.startsWith('fair1893-companion-'))) continue;
        let e = p.at.e, n = p.at.n;
        if (p.path) {
          const [x,y] = p.path[1], dx=x-e, dy=y-n;
          const t=Math.max(0,Math.min(1,((v.e-e)*dx+(v.n-n)*dy)/(dx*dx+dy*dy)));
          e+=dx*t; n+=dy*t;
        }
        const d = Math.hypot(v.e-e,v.n-n);
        if (d<=within) found.push({...p, d, minute:h*60});
      }
      return found.sort((a,b)=>a.d-b.d).slice(0,limit);
    }
  };
}

// The directory requires a visible number on concession employees. The
// local post numbers and pin design are illustrative. Only near figures
// need these, and they leave with the body at a change of detail.
function numberPin(body,asset,number) {
  const bone = body?.scene?.getObjectByName('spine_03');
  if (!bone || typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c39b4c';
  ctx.fillRect(0,0,64,64);
  ctx.fillStyle = '#ffefc6';
  ctx.beginPath(); ctx.arc(32,32,27,0,2*Math.PI); ctx.fill();
  ctx.fillStyle = '#281e19'; ctx.textAlign='center'; ctx.font='bold 32px serif';
  ctx.fillText(String(number),32,43);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const pin = new THREE.Mesh(new THREE.CircleGeometry(.023,16),new THREE.MeshStandardMaterial({map}));
  pin.name = 'concession-number';
  const cook = asset===aprons[0][0];
  if (asset === suit) pin.position.set(.08,.15,.19);
  else pin.position.set(.065,cook ? .125 : .135,cook ? .209 : .201);
  pin.rotation.set(-.27,.20,0);
  bone.add(pin);
  return () => { pin.removeFromParent(); pin.geometry.dispose(); pin.material.dispose(); map.dispose(); };
}

// The path mesh sits above the heightfield. Read its real faces so shoes
// and brooms meet the paving without lifting visitors on bare ground.
// Index once per context, including when changing the detail setting.
const pavingByCity = new WeakMap();
function pavingIndex(city) {
  const cells = new Map();
  for (const {name,geometry} of city.group.children) {
    if (!name.startsWith('context:fair:walk:') && name!=='context:fair:midway' && name!=='context:fair:streets') continue;
    const p = geometry.attributes.position.array, index = geometry.index?.array;
    const count = index?.length ?? p.length/3;
    for (let i=0;i<count;i+=3) {
      const a=3*(index?.[i] ?? i), b=3*(index?.[i+1] ?? i+1), c=3*(index?.[i+2] ?? i+2);
      const x0=Math.floor(Math.min(p[a],p[b],p[c])/12), x1=Math.floor(Math.max(p[a],p[b],p[c])/12);
      const z0=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])/12), z1=Math.floor(Math.max(p[a+2],p[b+2],p[c+2])/12);
      for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) {
        const key=x*65536+z;
        if (!cells.has(key)) cells.set(key,[]);
        cells.get(key).push(p,a,b,c);
      }
    }
  }
  return cells;
}

export function fairFooting(city,e,n) {
  if (!city?.group) return null;
  if (!pavingByCity.has(city)) pavingByCity.set(city,pavingIndex(city));
  const faces = pavingByCity.get(city).get(Math.floor(e/12)*65536+Math.floor(-n/12));
  if (!faces) return null;
  let y = -Infinity;
  for (let i=0;i<faces.length;i+=4) {
    const p=faces[i], a=faces[i+1], b=faces[i+2], c=faces[i+3];
    const x=e-p[a], z=-n-p[a+2];
    const bx=p[b]-p[a], bz=p[b+2]-p[a+2], cx=p[c]-p[a], cz=p[c+2]-p[a+2];
    const det=bx*cz-bz*cx;
    if (Math.abs(det)<1e-9) continue;
    const u=(x*cz-z*cx)/det, v=(bx*z-bz*x)/det;
    if (u>=-1e-7 && v>=-1e-7 && u+v<=1.0000001) {
      y=Math.max(y,p[a+1]*(1-u-v)+p[b+1]*u+p[c+1]*v);
    }
  }
  return Number.isFinite(y) ? y : null;
}
