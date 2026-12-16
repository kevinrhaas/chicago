// Staff and occasional customers on the fair's July 1933 site.
// The guide and plans identify the concessions. Positions and gestures
// are reconstructions. See FAIR-VENDORS.md.
//
// Use local east, north and clockwise degrees from north. dy measures
// from the terrain to the soles. counter measures from soles to worktop.
// A public walk is 82 mm above grade. The two Lido terraces have their
// own floor levels.
function post(id,site,e,n,yaw,dy,role,sex,action='idle',counter) {
  return {id:'fair_'+id,site,e,n,yaw,dy,role,sex,action,counter};
}

export const fairVendors1933 = [
  post('edwards_rancho_0_0','Edwards’ Rancho',2205.262,-4337.704,248.78,0,'vendor','f','sell',1.01),
  post('edwards_rancho_0_0_buyer','Edwards’ Rancho',2203.954,-4338.341,64.05,0.082,'visitor','m'),
  post('edwards_rancho_0_3','Edwards’ Rancho',2208.358,-4345.679,248.78,0,'vendor','m','wipe',1.01),
  post('edwards_rancho_0_5','Edwards’ Rancho',2210.422,-4350.996,248.78,0,'vendor','m','sell',1.01),
  post('edwards_rancho_0_5_buyer','Edwards’ Rancho',2209.016,-4351.381,74.69,0.082,'visitor','f'),

  post('fishers_restaurant_0_2','Fisher’s Restaurant',2286.999,-4385.255,249.78,0,'vendor','m','sell',1.01),
  post('fishers_restaurant_0_2_buyer','Fisher’s Restaurant',2285.67,-4385.841,66.22,0.082,'visitor','f'),
  post('fishers_restaurant_0_3','Fisher’s Restaurant',2287.766,-4387.338,249.78,0,'vendor','f','wipe',1.01),

  post('ride_booths_0_1','Midway ride stands',2157.72,-4441.415,61.79,0,'vendor','f','idle',1),
  post('ride_booths_1_0','Midway ride stands',2191.516,-4444.117,53.78,0,'vendor','m','sell',1),
  post('ride_booths_1_0_buyer','Midway ride stands',2192.769,-4443.373,239.3,0.082,'visitor','f'),

  post('lincoln_drive_booths_1_1','Lincoln Group stands',2265.836,-4616.235,71.78,0,'vendor','m','wipe',1),
  post('lincoln_drive_booths_2_0','Lincoln Group stands',2277.408,-4656.558,71.77,0,'vendor','f','sell',1),
  post('lincoln_drive_booths_2_0_buyer','Lincoln Group stands',2278.735,-4655.953,245.48,0.082,'visitor','m'),
  post('lincoln_drive_booths_3_1','Lincoln Group stands',2302.164,-4649.84,251.78,0,'vendor','m','idle',1),

  post('paix','Café de la Paix',2189.746,-3843.437,197.83,0.082,'waiter','m','wipe',0.678),

  post('rotonde','La Rotonde',2189.023,-3862.505,327.9,0.082,'waiter','f','idle',0.678),
  post('rotonde_guest','La Rotonde',2188.121,-3861.068,141.78,0.082,'visitor','m'),

  post('select','Le Select',2185.891,-3870.345,201.78,0.082,'waiter','m','wipe',0.678),

  post('dome','Du Dôme',2175.527,-3885.167,326.91,0.082,'waiter','m','idle',0.678),
  post('dome_guest','Du Dôme',2174.601,-3883.746,140.78,0.082,'visitor','f'),

  post('stand_119','North Entrance',1992.655,-2264.653,228,0.082,'vendor','f','sell',0.991),
  post('stand_119_buyer','North Entrance',1991.696,-2265.748,41.21,0.082,'visitor','m'),
  post('stand_122','North Entrance',2000.182,-2303.018,290,0.082,'vendor','m','wipe',0.991),
  post('stand_126','North Entrance',1977.522,-2325.362,340,0.082,'vendor','m','sell',0.991),
  post('stand_126_buyer','North Entrance',1977.189,-2323.945,166.79,0.082,'visitor','f'),
  post('stand_129','North Entrance',1938.022,-2316.06,46,0.082,'vendor','f','idle',0.991),
  post('stand_133','North Entrance',1930.025,-2276.432,111,0.082,'vendor','f','idle',0.991),

  post('stand_162','North Bridge',2066.358,-2296.435,120,0.082,'vendor','m','idle',1.037),

  post('stand_533','Northerly Island',2472.523,-2409.604,270,0,'vendor','f','wipe',1.058),
  post('stand_535','Northerly Island',2417.523,-2626.67,270,0.082,'vendor','m','sell',0.976),
  post('stand_535_buyer','Northerly Island',2416.084,-2626.67,90.0,0.082,'visitor','m'),
  post('stand_993','Northerly Island',2434.51,-2905.198,270,0.082,'vendor','m','idle',0.991),
  post('stand_995','Northerly Island',2292.415,-2878.736,90,0.082,'vendor','f','sell',0.898),
  post('stand_995_buyer','Northerly Island',2293.824,-2878.564,263.04,0.082,'visitor','m'),

  post('stand_817','Sky Ride approach',1854.515,-2936.604,90,0.082,'vendor','m','idle',1.022),
  post('stand_820','Sky Ride approach',1911.934,-2942.548,0,0.082,'vendor','f','wipe',0.945),

  post('stand_909','West lagoon stands',1887.428,-2984.0,90,0.082,'vendor','f','idle',0.914),
  post('stand_913','West lagoon stands',1887.828,-3066.868,90,0.082,'vendor','m','sell',0.914),
  post('stand_913_buyer','West lagoon stands',1889.243,-3066.868,270.0,0.082,'visitor','f'),
  post('stand_915','West lagoon stands',1920.572,-3120.198,270,0.082,'vendor','m','wipe',0.914),
  post('stand_1211','West lagoon stands',1973.503,-3252.33,90,0.082,'vendor','f','idle',1.006),
  post('stand_1215','West lagoon stands',1972.503,-3390.198,90,0.082,'vendor','m','sell',1.006),
  post('stand_1215_buyer','West lagoon stands',1973.954,-3390.37,276.76,0.082,'visitor','f'),
  post('stand_1219','West lagoon stands',2007.497,-3465.934,270,0.082,'vendor','f','idle',1.006),

  post('stand_1070','Enchanted Island',2385.736,-3247.365,180,0,'vendor','f','sell',0.918),
  post('stand_1070_buyer','Enchanted Island',2385.908,-3248.75,352.92,0.082,'visitor','f'),
  post('stand_1076','Enchanted Island',2350.365,-3388.066,90,0.082,'vendor','f','idle',0.836),

  post('stand_1275','Midway',2058.224,-3702.63,40,0,'vendor','f','idle',0.996),
  post('stand_1277','Midway',2117.278,-3725.813,245,0.082,'vendor','m','wipe',1.037),
  post('stand_1278','Midway',2116.481,-3790.144,75,0.082,'vendor','f','sell',0.914),
  post('stand_1278_buyer','Midway',2117.892,-3789.944,261.93,0.082,'visitor','m'),
  post('stand_1282','Midway',2123.604,-3947.209,225,0.082,'vendor','m','idle',0.914),
  post('stand_1284','Midway',2122.528,-4239.066,90,0.082,'vendor','m','idle',1.037),
  post('stand_1287','Midway',2208.38,-4376.481,265,0.082,'vendor','f','idle',1.037),
  post('stand_1288','Midway',2223.432,-4444.009,100,0.082,'vendor','m','idle',0.914),

  post('stand_1440','South grounds',2325.306,-4840.025,75.78,0.082,'vendor','m','sell',0.882),
  post('stand_1440_buyer','South grounds',2326.708,-4839.847,262.77,0.082,'visitor','f'),
  post('stand_1578','South grounds',2346.852,-4931.239,75.78,0.082,'vendor','f','idle',0.882),
  post('stand_1582','South grounds',2402.459,-5183.731,75.78,0.082,'vendor','m','idle',0.882),
  post('stand_1649','South grounds',2372.543,-5309.667,75.78,0.082,'vendor','f','wipe',0.882),
  post('stand_1692','South grounds',2511.539,-5441.679,255.78,0,'vendor','m','idle',0.964),
  post('stand_1800','South grounds',2549.963,-5782.741,345.78,0.082,'vendor','m','sell',0.882),
  post('stand_1800_buyer','South grounds',2549.785,-5781.339,172.77,0.082,'visitor','m'),
  post('stand_1901','South grounds',2640.142,-5847.427,255.78,0.082,'vendor','f','idle',0.882),
  post('stand_1962','South grounds',2870.8,-6366.819,255.78,0.082,'vendor','m','idle',0.882),

  post('lido_upper','TIME and FORTUNE upper terrace',2032.015,-3213.799,138.61,0.76,'waiter','m'),

  post('lido_lower','TIME and FORTUNE lower terrace',2035.478,-3198.491,227.62,0.14,'waiter','f'),

  post('blue_ribbon_restaurant','Blue Ribbon Restaurant',1996.232,-3416.919,251.68,0.082,'waiter','m'),

  post('vienna_garden_cafe','Victor Vienna Garden Café',2272.564,-4709.494,230.41,0.082,'waiter','f'),

  post('carlsons_restaurant','Restaurant at Carlson’s Amusements',2092.374,-4192.262,59.65,0.082,'waiter','m'),
];
