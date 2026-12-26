// SPDX-License-Identifier: GPL-3.0-or-later
// Reconstructed outings on surveyed walks and courts. See VISITORS.md.
// Each axis gives a location and two turn centres in metres east and north.
// The clearance test checks both sides of the loop against the rendered fair.
// T-4403: fair-crowd-1933.js adds generated circuits for a July Saturday.
import {saturdayAxes1933,saturdayWatchers1933,saturdayDrive1933,saturdayKnots1933,saturdayStands1933,placeLoops1933,placeStands1933} from './fair-crowd-1933.js';
import {enchantedPlay1933 as play} from './enchanted-play-1933.js';
const axes = [
  ["Shedd Aquarium entrance terrace",1919.26,-2092.35,1941.16,-2079.74],
  ["Shedd Aquarium entrance terrace",1889.5,-2136.22,1889.5,-2111.2],
  ["Inner Drive stadium walk",1466.25,-2167.21,1485.25,-2229.76],
  ["Roosevelt Road museum walk",1541,-2150,1610,-2150],
  ["Field Museum north promenade",1635.92,-2150.18,1661.3,-2154.38],
  ["Roosevelt Road museum walk",1666.06,-2154.55,1692.22,-2158.36],
  ["Field Museum west approach",1637.29,-2155.09,1647.17,-2174.88],
  ["North Entrance approach",1890.91,-2160,1904.72,-2190.61],
  ["Roosevelt Road museum walk",1803.4,-2166,1841.3,-2203.65],
  ["Field Museum north promenade",1740.62,-2174.96,1782.83,-2173.96],
  ["Field Museum north promenade",1686,-2176.25,1735.6,-2175.08],
  ["Field Museum north promenade",1794.7,-2177.46,1867.21,-2246.81],
  ["Field Museum north portico",1725.73,-2180.16,1726.07,-2206.8],
  ["Field Museum east return",1749.89,-2181.65,1749.63,-2209.17],
  ["North Entrance approach",1906.97,-2194.82,1932.48,-2225.27],
  ["North Entrance approach",1935.18,-2229.24,1953.08,-2257.57],
  ["Field Museum perimeter terrace",1606.17,-2231.09,1672.46,-2229.74],
  ["North Entrance court",2000.17,-2235.96,1961,-2288.26],
  ["North Entrance court",2007.35,-2243.05,1994.73,-2259.9],
  ["Museum west grounds",1593.51,-2250.05,1496.48,-2250.22],
  ["Roosevelt terminal link",1922.54,-2253.91,1893.4,-2245.56],
  ["Adler circle",2628.16,-2265.88,2629.22,-2286.77],
  ["Planetarium esplanade",2413.6,-2274.36,2493.6,-2273.28],
  ["Adler approach court",2525.94,-2277.1,2514.31,-2253.87],
  ["Adler approach court",2538.25,-2279.35,2522.02,-2246.94],
  ["Field Museum perimeter terrace",1836.28,-2290.09,1836.77,-2349.26],
  ["Administration lagoon promenade",2083.37,-2301.08,2072.19,-2318.3],
  ["North Entrance court",1963.41,-2301.72,1949.04,-2320.92],
  ["Adler approach court",2553.1,-2309.02,2542.15,-2287.14],
  ["Avenue of Flags",1967.46,-2310.85,1967.75,-2344.78],
  ["Inner Drive stadium walk",1511.17,-2315.08,1535.69,-2395.81],
  ["Adler approach court",2545.76,-2316.7,2532.93,-2291.07],
  ["Adler approach court",2535.01,-2317.57,2521.92,-2291.41],
  ["Field Museum north promenade",1871.74,-2333.22,1873.42,-2413.38],
  ["Avenue of Flags",1967.79,-2349.8,1968.16,-2393.01],
  ["Dressing rooms approach",2487.4,-2349.85,2501.95,-2392.55],
  ["Field Museum perimeter terrace",1832.17,-2350.51,1750.65,-2351.36],
  ["Field Museum perimeter terrace",1604.62,-2353.85,1603.13,-2294.31],
  ["Administration side walk",2033.11,-2355.15,2002.14,-2356.14],
  ["Field Museum perimeter terrace",1748.24,-2368.11,1695.76,-2369.47],
  ["Field Museum south portico",1744.58,-2375,1702.69,-2374.93],
  ["Administration entrance terrace",1984.01,-2393.6,1984.12,-2453.75],
  ["Fourteenth Street museum return",1683.59,-2403.3,1610.98,-2403.82],
  ["Fourteenth Street museum return",1866.75,-2403.85,1775.43,-2404.5],
  ["Agricultural Building beach approach",2452.07,-2410.73,2477.98,-2415.76],
  ["Island beach promenade",2482.26,-2417.78,2487.6,-2505.56],
  ["Fourteenth Street promenade",1742.6,-2422.91,1636.54,-2422.89],
  ["Stadium north approach",1584.1,-2445.94,1534.08,-2447.72],
  ["Stadium north approach",1812.16,-2446.65,1732.44,-2447.62],
  ["Sears side walk",1947.67,-2447.36,1893.5,-2460.35],
  ["Stadium north approach",1645.5,-2448.47,1588.92,-2445.87],
  ["South portico to Soldier Field",1724.93,-2452.56,1729.13,-2502.45],
  ["Agriculture north lawn walk",2319.46,-2457.48,2381.7,-2455.29],
  ["Soldier Field assembly court",1787.36,-2463.2,1731.02,-2467.05],
  ["Soldier Field assembly court",1716.65,-2468.03,1671.02,-2471.14],
  ["Soldier Field assembly court",1788.36,-2477.17,1732.19,-2481],
  ["Soldier Field assembly court",1789.07,-2487.14,1733.03,-2490.97],
  ["Soldier Field assembly court",1718.66,-2491.95,1672.66,-2495.09],
  ["Soldier Field outer galleries",1841.24,-2496.34,1837.72,-2451.18],
  ["Soldier Field assembly court",1789.77,-2497.12,1733.87,-2500.93],
  ["Soldier Field assembly court",1719.5,-2501.91,1673.34,-2505.06],
  ["Stadium west entrance",1620.47,-2519.54,1555.07,-2524.76],
  ["Soldier Field outer galleries",1624.27,-2523.57,1628.73,-2608.89],
  ["Inner Drive stadium walk",1551.82,-2532.3,1569.5,-2609.87],
  ["Lagoon ticket booth frontage",1988.1,-2549.08,1983.21,-2602.23],
  ["Inner Drive stadium walk",1570.66,-2614.54,1598.54,-2702.37],
  ["Lake walk to States Building",2500.78,-2619.02,2504.41,-2653.7],
  ["Beach comfort station walk",2403.6,-2635.32,2439.7,-2633.36],
  ["Northern states entrance",2423.98,-2639.37,2453.63,-2641.01],
  ["Soldier Field outer galleries",1853.14,-2648.65,1847.84,-2580.88],
  ["Northern states entrance",2478.72,-2653.46,2492.76,-2672.3],
  ["Illinois reception forecourt",1943.01,-2670.42,1942.71,-2608.7],
  ["Illinois reception forecourt",1933.01,-2670.5,1932.71,-2608.54],
  ["Illinois reception forecourt",1923.01,-2670.59,1922.71,-2608.39],
  ["Lake walk to States Building",2510.57,-2685.02,2544.28,-2732.8],
  ["Soldier Field outer galleries",1633.45,-2699,1637.91,-2784.32],
  ["Lagoon steps south",2012.36,-2714.44,1992.1,-2717.06],
  ["Swedish Pavilion forecourt",1915.84,-2724.27,1947.63,-2723.18],
  ["Czechoslovakian Pavilion terrace",1935.4,-2776.11,1897.27,-2779.74],
  ["Soldier Field outer galleries",1858.29,-2786.02,1855.87,-2720.95],
  ["Soldier Field outer galleries",1639.21,-2788.92,1656.06,-2835.04],
  ["Inner Drive stadium walk",1627.86,-2794.77,1655.74,-2882.6],
  ["States central crosswalk",2424.27,-2818.71,2425.35,-2862.4],
  ["Italian Pavilion court",2001.6,-2827.08,1995.68,-2746.16],
  ["Administration lagoon promenade",2040.72,-2830.43,1998.97,-2837.35],
  ["Avenue at the Sky Ride",1948.13,-2836.98,1914.98,-2878.93],
  ["Soldier Field outer galleries",1658.68,-2839.04,1670.89,-2854.88],
  ["Flags approach to Science Bridge",1990.45,-2840.52,2045.83,-2905.23],
  ["Soldier Field outer galleries",1674.02,-2858.5,1694.95,-2875.57],
  ["States group to Sky Ride",2457.3,-2873.79,2427.11,-2870.81],
  ["Avenue at the Sky Ride",1912.26,-2882.91,1890.8,-2916.24],
  ["Inner Drive stadium walk",1659.28,-2885.81,1696.54,-2910.04],
  ["Soldier Field outer galleries",1719.79,-2887.47,1743.76,-2892.27],
  ["Mainland Science Bridge approach",2051.1,-2910.47,2085.9,-2925.33],
  ["Sixteenth Street entrance",1700.31,-2912.97,1723.18,-2942.69],
  ["Picnic grounds lakeshore circuit",2560.3,-2914.74,2554.87,-2950.67],
  ["Hall of Science west forecourt",1924.14,-2935.27,1925.67,-2955.73],
  ["Hall of Science west forecourt",1914.98,-2946.82,1916.82,-2971.47],
  ["Avenue at the Sky Ride",1889.57,-2952.57,1889.77,-2980.23],
  ["Golden Pavilion forecourt",1858.9,-2964.88,1858.46,-2950.2],
  ["Hall of Science west forecourt",1893.5,-2981.43,1895.98,-3014.57],
  ["Radio and Communication exhibition walk",2389.51,-2989.82,2366.19,-2990.03],
  ["Japanese Pavilion rear walk",1802.58,-3003.9,1762.8,-3003.53],
  ["Edison Memorial terrace",2284.33,-3018.7,2283.65,-3053.29],
  ["Hall of Science west forecourt",1896.54,-3022.08,1903.31,-3112.51],
  ["Hall of Social Science pylon court",2393.88,-3069.45,2391.64,-3030.85],
  ["Hall of Social Science pylon court",2347.04,-3090.98,2345.45,-3063.52],
  ["Electrical frontage from the lake",2399.87,-3103.34,2380.05,-3097.38],
  ["Radio and Communication exhibition walk",2355,-3111.38,2374.98,-3112.29],
  ["Avenue at the Sky Ride",1891.58,-3114.16,1944.32,-3163.01],
  ["Publishers and firehouse path",1864.33,-3124.53,1858.67,-3144.02],
  ["South gate and general exhibits approach",1921.53,-3129.32,1995.56,-3123.51],
  ["South gate and general exhibits approach",1946.03,-3137.43,2008.73,-3132.5],
  ["Hall of Science south entrance",2031.82,-3155.87,2014.37,-3164.93],
  ["Hall of Science south entrance",1997.8,-3168.64,1963.43,-3168.87],
  ["Electrical fountain court",2349.13,-3208.06,2324.53,-3209.07],
  ["Electrical Group lagoon promenade",2323.97,-3226.67,2341.35,-3279.8],
  ["Electrical court lakeside exit",2361.22,-3260.13,2342.69,-3268.31],
  ["General Exhibits western gallery",1879.3,-3269.77,1881.31,-3344.54],
  ["Walk from the Hall of Science to Religion",2022.32,-3280.32,2022.38,-3309.63],
  ["Monitor pavilion approach",2019.56,-3324.72,1990.11,-3325.62],
  ["Electrical Group lagoon promenade",2346.93,-3390.67,2339.38,-3458.09],
  ["Horticulture south facade",2439.1,-3439.07,2385.39,-3442.88],
  ["Lake promenade at the Hollywood parcel",2417.91,-3445.78,2435.1,-3460.52],
  ["Horticulture south facade",2375.99,-3464.29,2372.75,-3504.73],
  ["Garden of Comfort link",1962.8,-3491.03,1895.2,-3492.97],
  ["Horticulture south facade",2372.28,-3509.53,2365.04,-3557.18],
  ["Hall of Religion south garden walk",2061.52,-3563.18,2003.2,-3552.26],
  ["General Exhibits boulevard",1982.27,-3565,1983.69,-3620.12],
  ["Sinclair exhibit circuit",1973.36,-3590.22,1943.98,-3591.25],
  ["Sinclair exhibit circuit",1942.66,-3595.86,1942,-3620.97],
  ["Sinclair exhibit circuit",1942.89,-3625.66,1969.97,-3643.54],
  ["Diorama approach",2011.62,-3631.86,2033.94,-3670.13],
  ["Walgreen concourse",2014.59,-3652.58,2026.42,-3673.95],
  ["Diorama approach",2036.86,-3673.92,2054.4,-3692.97],
  ["Walgreen concourse",2087.64,-3749.25,2108.9,-3779.6],
  ["Havoline and restaurant crosswalk",2126.7,-3750.84,2138.04,-3767.33],
  ["Havoline tower square",2142.63,-3766.01,2161.21,-3754.49],
  ["Diorama and restaurant walk",2163.82,-3770.87,2179.18,-3787.13],
  ["Venetian Bridge mainland landing walk",2131.54,-3776.6,2161.84,-3783.29],
  ["Twenty-third Street main gate",2106.06,-3790.74,2078.41,-3812.61],
  ["Midway gate northern link",2171.99,-3829.15,2152.85,-3841.83],
  ["Midway gate southern link",2110.91,-3830.32,2125.49,-3850.4],
  ["Streets of Paris south passage",2153.65,-3905.4,2174.77,-3915.51],
  ["Western Midway boundary walk",2058.06,-4039.54,2071.23,-4094.35],
  ["Village restaurant walk",2184.64,-4219.91,2184.94,-4250.44],
  ["Village central passage",2166.3,-4265.59,2188.41,-4258.99],
  ["Village restaurant walk",2198.78,-4272.42,2219.77,-4290.69],
  ["Flying Turns and Lindy Loop bypass",2175.01,-4321.41,2194.72,-4322.24],
  ["Midway apron opposite Flying Turns",2192.65,-4349.75,2203.79,-4377.36],
  // T-4434: stops short of the small building the April map draws on the Scenic Railway lot.
  ["Midway washrooms approach",2160.36,-4375.29,2153.20,-4375.03],
  ["Fisher’s restaurant approach",2278.35,-4376.81,2243.37,-4394.86],
  ["Midway apron opposite Flying Turns",2208.72,-4389.61,2229.1,-4440.14],
  ["Ride arcade to the fort",2190.28,-4422.57,2211.54,-4449.59],
  ["Midway games arcade",2197.98,-4446.71,2207.21,-4476.79],
  ["Dance Ship entrance",2244.71,-4492.67,2236.69,-4471.67],
  ["Wigwam and Lincoln Group approach",2322.29,-4580.73,2325.94,-4607.37],
  ["Sample houses western sidewalk",2279.42,-4660.83,2304.04,-4742.67],
  ["Sample residence lane",2274.72,-4661.81,2234.05,-4669.39],
  ["Vienna Garden Cafe terrace walk",2259.59,-4703.37,2268.91,-4730.92],
  ["Johns-Manville entrance terrace walk",2279.67,-4745.75,2287.74,-4778.19],
  ["Home Planning Hall entrance court",2318.7,-4811.46,2323.68,-4835.55],
  ["Hall court to rear terrace",2307.5,-4850.69,2285.37,-4854.9],
  ["Garden walk to the sample residence",2294.03,-4865.06,2299.65,-4887.22],
  ["Pueblo lot crossing",2320.2,-4890.49,2274.71,-4901.09],
  ["Comfort station inland connection",2298.36,-5071.23,2300.3,-5105.43],
  ["Lake garden south entrance",2420.82,-5129,2449.77,-5124.17],
  ["Model homes lake garden walk",2486.16,-5207.43,2494.84,-5228.08],
  ["Maya Temple to bus station",2378.9,-5268.53,2387.01,-5192.29],
  ["31st Street arrival walk",2317.44,-5321.64,2382.62,-5320.88],
  ["Chrysler viewing terrace steps",2372.9,-5401.36,2393.33,-5466.02],
  // T-4634: stops at the east side of Chrysler's pool, which lies across the old line.
  ["South passage to the bus loop",2449.27,-5419.66,2429.5,-5427.82],
  ["Bus station return loop",2460.84,-5422.09,2477.75,-5443.16],
  ["Chrysler rotunda circuit",2485.29,-5509.9,2476.16,-5530.51],
  ["Travel and Transport gallery terrace",2423.4,-5557.6,2443.92,-5621.2],
  ["Grandstand to southern concessions",2625.53,-5737.93,2624.3,-5758.15],
  ["Grandstand to southern concessions",2624.26,-5762.94,2628.2,-5788.97],
  ["North side of track displays",2585.57,-5906.37,2606.47,-5979.82],
  ["Domestic Animals garden terrace",2723.76,-6184.12,2741,-6221.9],
  ["South Entrance guard and stand court",2854.65,-6405.38,2867.26,-6425.42],
  ["Court of Honor",2027,-3003,2035,-2983],
  ["Court of Honor",2066,-3042,2040,-3042],
  ["Court of Honor",2007,-3034,2027,-3024],
  ["Court of Honor",2057,-3014,2049,-2992],
  ["Court of Honor",2043,-3051,2011,-3041],
  ["Court of Honor",2012,-2999,2028,-2985],
  ["Court of Honor",2030,-3013,1998,-3013],
  ["Court of Honor",2011,-3063,1993,-3033],
  ["Court of Honor",2008,-3021,1986,-3021],
  ["Court of Honor",2075,-3036,2045,-3032],
  ["Court of Honor",2044,-3010,2044,-2996],
  ["Court of Honor south",2046,-3075,2024,-3059],
  ["Court of Honor south",2003,-3072,1995,-3050],
  ["Court of Honor south",2062,-3088,2044,-3058],
  ["Court of Honor south",2061,-3098,2037,-3086],
  ["Court of Honor south",1998,-3084,2032,-3080],
  ["Court of Honor south",2057,-3062,2061,-3050],
  ["Court of Honor south",2020,-3034,2036,-3028],
  ["Sky Ride west",1902,-2930,1928,-2928],
  ["Sky Ride west",1866,-2954,1872,-2922],
  ["Sky Ride west",1884,-2920,1880,-2892],
  ["Sky Ride west",1896,-2969,1894,-2941],
  ["Sky Ride west",1848,-2955,1848,-2931],
  ["Sky Ride west",1913,-2963,1901,-2959],
  ["Midway",2175,-4392,2161,-4368],
  ["Midway",2163,-4351,2163,-4325],
  ["Midway",2205,-4371,2199,-4345],
  ["Midway",2185,-4371,2173,-4367],
  ["Midway",2157,-4350,2155,-4334],
  ["Midway",2219,-4400,2215,-4384],
  ["Midway",2194,-4369,2190,-4353],
  ["Model homes",2303,-4845,2317,-4843],
  ["Model homes",2347,-4919,2339,-4897],
  ["Model homes",2359,-4892,2353,-4872],
  ["Travel and Transport",2550,-5774,2568,-5744],
  ["Travel and Transport",2569,-5730,2563,-5702],
  ["Travel and Transport",2575,-5754,2575,-5742],
  ["Travel and Transport",2597,-5730,2595,-5716],
  ["Travel and Transport",2580,-5764,2566,-5760],
  ["Federal Building",2401,-2712,2413,-2680],
  ["Federal Building",2394,-2714,2400,-2690],
  ["Federal Building",2406,-2728,2420,-2700],
  ["Federal Building",2402,-2735,2392,-2725],
  ["Electrical Building",2379,-3021,2349,-3017],
  ["Electrical Building",2383,-3071,2359,-3059],
  ["Electrical Building",2387,-3011,2357,-3011],
  ["Electrical Building",2352,-3076,2354,-3040],
  ["Electrical Building",2391,-3066,2377,-3060],
  ["Sky Ride east",2413,-2883,2437,-2883],
  ["Sky Ride east",2431,-2937,2445,-2919],
  ["Sky Ride east",2407,-2920,2393,-2894],
  ["Sky Ride east",2403,-2899,2405,-2877],
  ["Sky Ride east",2438,-2877,2418,-2871],
  ["Sky Ride east",2368,-2888,2382,-2882],
];

// Attraction queues, in metres east and north and degrees clockwise from north.
const queues = [
  ["Sky Ride west",1874.495,-2913.79,249.9],
  ["Sky Ride west",1873.311,-2914.078,295.2],
  ["Sky Ride west",1860.489,-2931.752,-12.3],
  ["Sky Ride west",1860.959,-2930.448,30],
  ["Sky Ride west",1872.071,-2913.576,257.3],
  ["Sky Ride west",1860.64,-2929.111,-13.7],
  ["Sky Ride west",1860.971,-2927.935,13.1],
  ["Sky Ride west",1870.73,-2913.74,272],
  ["Sky Ride west",1861.305,-2926.809,14.4],
  ["Sky Ride west",1860.974,-2925.576,-14.4],
  ["Sky Ride west",1861.432,-2924.334,29.9],
  ["Sky Ride east",2402.125,-2906.797,91.4],
  ["Sky Ride east",2403.465,-2907.256,74.3],
  ["Bozo",2196.801,-4368.598,194.4],
  ["Bozo",2197.194,-4369.783,159.6],
  ["Bozo",2196.922,-4371.151,169.3],
  ["Bozo",2197.423,-4372.438,188.7],
  ["Bozo",2197.688,-4373.698,148.2],
  ["Flying Turns",2209.808,-4372.731,54.3],
  ["Bozo",2197.439,-4374.939,192.9],
  ["Flying Turns",2208.97,-4373.651,58.2],
  ["Flying Turns",2207.779,-4373.986,82.8],
  ["Flying Turns",2206.516,-4374.381,40],
  ["Flying Turns",2205.506,-4375.38,83.1],
  ["Flying Turns",2212.121,-4381.283,92.6],
  ["Flying Turns",2213.372,-4381.314,47.1],
  ["Flying Turns",2211.139,-4381.996,57.2],
  ["Flying Turns",2208.605,-4382.551,86.4],
  ["Flying Turns",2209.992,-4382.481,67.8],
  ["Flying Turns",2207.489,-4383.402,46.3],
  ["Flying Turns",2206.268,-4383.758,91.1],
  ["Midway games",2166.761,-4394.039,267.9],
  ["Midway games",2168.091,-4393.915,251.6],
  ["Midway games",2165.522,-4394.445,281],
  ["House of Tomorrow",2357.044,-4846.301,119.9],
  ["House of Tomorrow",2358.332,-4846.666,78],
];

// Round each end with six short chords. The two streams pass 1.8 m
// apart. Start and finish at exactly the same point on a straight.
function circuit(e,n,x,y) {
  return loop1933(e,n,x,y,.9);
}
// T-4597: the same loop with its two lanes `r` m either side of the axis.
export function loop1933(e,n,x,y,r=.9) {
  const h = Math.atan2(y-n,x-e);
  const path = [];
  function bend(a,b,angle) {
    for (let i=0; i<=6; i++) {
      const t = angle + i*Math.PI/6;
      path.push([a + r*Math.cos(t), b + r*Math.sin(t)]);
    }
  }
  bend(x,y,h-Math.PI/2);
  bend(e,n,h+Math.PI/2);
  const start = [(path[0][0]+path.at(-1)[0])/2,(path[0][1]+path.at(-1)[1])/2];
  path.unshift(start);
  path.push(start);
  return path;
}
// T-4597: a pushed roller chair's loop (tools/fair_crowd_1933.mjs, roller-chairs-1933.js):
// its lanes lie `radius` m either side of the axis, and it is indexed `wider` m
// broader than a walker's path.
export const CHAIR_TOUR_1933=Object.freeze({radius:1.5,wider:.2});

export function fairCircuits1933({saturday=true}={}){
  const people=[];
  const all=saturday?axes.concat(saturdayAxes1933):axes;
  for(const [i,[site,e,n,x,y]] of all.entries()){
    const path=circuit(e,n,x,y);
    // Keep a common pace on each circuit so nobody can catch the
    // person in front, even during a stop to admire an exhibit.
    const length=Math.hypot(x-e,y-n);
    // T-4403, a July Saturday: one walker every 7 to 11 m of the loop
    // (VISITORS.md, "A July Saturday"). The survey-only reading keeps the
    // original spacing of one per 20 m of axis, at most five.
    const gap=7+4*((i*.618034)%1);
    const count=saturday?Math.min(14,Math.max(1,Math.round((2*length+5.65)/gap))):Math.min(5,1+Math.floor(length/20));
    for(let j=0;j<count;j++){
      const phase=((i*.618034+.15)%1+j)/count;
      people.push({
        id:'circuit_1933_'+i+'_'+j, site, role:'visitor', action:'walk', circuit:true,
        centerE:(e+x)/2, centerN:(n+y)/2, radius:length/2+.9,
        sex:(i+j)%2?'m':'f', dy:.082, path, phase, speed:.94+(i*7%13)*.03,
        e:path[0][0], n:path[0][1], yaw:Math.atan2(x-e,y-n)*180/Math.PI
      });
    }
  }
  for(const [i,[site,e,n,yaw]] of queues.entries()){
    people.push({id:'queue_1933_'+i, site, role:'visitor', action:'idle',
      sex:i%2?'f':'m', dy:.082, e,n,yaw});
  }
  // T-4435: onlookers before the Midway's shows (tools/fair_crowd_1933.mjs).
  if(saturday)for(const [i,[site,e,n,yaw]] of saturdayWatchers1933.entries()){
    people.push({id:'watch_1933_'+i, site, role:'visitor', action:'idle',
      sex:i%3?'m':'f', dy:.082, e,n,yaw});
  }
  // T-4575: strollers on the outer strips of Leif Eriksen Drive, one every
  // 9 to 13 m of each loop. `drive` marks the asphalt, 60 mm above grade.
  if(saturday)for(const [i,[site,e,n,x,y]] of saturdayDrive1933.entries()){
    const path=circuit(e,n,x,y), length=Math.hypot(x-e,y-n);
    const count=Math.max(2,Math.round((2*length+5.65)/(9+4*((i*.618034)%1))));
    for(let j=0;j<count;j++)people.push({
      id:'drive_1933_'+i+'_'+j, site, role:'visitor', action:'walk', circuit:true, drive:true,
      centerE:(e+x)/2, centerN:(n+y)/2, radius:length/2+.9,
      sex:(i+j)%2?'f':'m', dy:DRIVE_1933.lift, path, phase:((i*.618034+.4)%1+j)/count, speed:.9+(i*5%11)*.03,
      e:path[0][0], n:path[0][1], yaw:Math.atan2(x-e,y-n)*180/Math.PI
    });
  }
  // T-4575: knots of two to four standing together on the walks and the drive.
  if(saturday)for(const [i,[site,kind,members]] of saturdayKnots1933.entries()){
    if(kind==='lawn')continue; // fairExtras1933
    for(const [k,[e,n,yaw]] of members.entries())people.push({
      id:'knot_1933_'+i+'_'+k, site, role:'visitor', action:'idle', knot:i,
      sex:(i+k)%2?'m':'f', dy:kind==='drive'?DRIVE_1933.lift:.082, ...(kind==='drive'?{drive:true}:{}), e,n,yaw});
  }
  // T-4597: single standing people: the crowd before the Midway's show fronts as
  // the street photograph has it, and onlookers where a visitor lands. About two
  // in five are women.
  if(saturday)for(const [i,[site,kind,e,n,yaw]] of saturdayStands1933.entries())people.push({
    id:'stand_1933_'+i, site, role:'visitor', action:'idle', sex:(i*7+3)%5<2?'f':'m',
    dy:kind==='drive'?DRIVE_1933.lift:.082, ...(kind==='drive'?{drive:true}:{}), e,n,yaw});
  return people;
}

// T-4575. Where visitors keep on Leif Eriksen Drive, in metres from its
// centreline (data/context/1933.json batch leif_eriksen, 12 m wide): the
// service vehicles run 2.4 m either side of it, so a loop's axis lies 5 m out
// and its two lanes 4.1 and 5.9 m. `lift` is the asphalt above grade.
export const DRIVE_1933=Object.freeze({axis:5,inner:3.95,outer:6.05,lift:.06});
// Metres from a point to the nearest of a batch's rows ([e0,n0,e1,n1,...]).
export function rowDistance1933(rows,e,n){
  let best=Infinity;
  for(const [a,b,x,y] of rows){
    const u=x-a,v=y-b,t=Math.max(0,Math.min(1,((e-a)*u+(n-b)*v)/(u*u+v*v||1)));
    best=Math.min(best,Math.hypot(e-a-u*t,n-b-v*t));
  }
  return best;
}

// T-4435. People the walk survey cannot hold: visitors crossing and leaning
// on the lagoon bridges' plank decks, children at Enchanted Island's play
// pieces, and Boy Scouts in their camp. Reconstructed, like every outing
// here (L-1933-bridge-crowd-4435, L-1933-enchanted-play-4435, L-1933-scout-camp-4423). Each row is checked against the deck or the
// lawn it stands on by tools/test_fair_strollers_1933.mjs.

// The decks' centrelines (data/context/1933.json lagoon_bridges), from the
// mainland, and each loop's two lane offsets from it in metres. Right of the
// walking direction is positive, as in north-bridge-1933.js. The Venetian
// Bridge's shops stand 4.75 m out, so its lanes keep inside 3.2 m.
const bridgeWalks = [
  {id:'science_bridge_1933', site:'Science Bridge', lanes:[1.2,3.4,5.5], per:40, speed:1.02,
    axis:[[2114.5,-2933.16],[2238.2,-2931.53]], lean:[[8,-7.2],[9,-7.2],[14,7.2],[30,-7.2],[31,-7.2],[42,7.2],[58,7.2],[59,7.2],[72,-7.2],[86,-7.2],[104,7.2],[105,7.2],[116,-7.2]]},
  {id:'venetian_bridge_1933', site:'Venetian Bridge', lanes:[1.1,3.0], per:40, speed:.97,
    axis:[[2212.44,-3810.48],[2232.19,-3806.38],[2240.58,-3802.41],[2267.09,-3796.1],[2285.2,-3788.14],
      [2300.48,-3778.9],[2313.33,-3764.8],[2320.68,-3746.94],[2325.8,-3730.67],[2327.24,-3716.58],[2324.6,-3698]],
    lean:[[56,-7.2],[57,-7.2],[72,-7.2],[80,-7.2],[93,-7.2],[94,-7.2],[106,-7.2],[118,-7.2],[119,-7.2]]},
];

// The axis offset by d metres, with mitred corners as the deck is drawn.
function offsetLine(axis,d){
  const normals=axis.slice(1).map((p,i)=>{
    const de=p[0]-axis[i][0], dn=p[1]-axis[i][1], l=Math.hypot(de,dn);
    return [dn/l,-de/l];
  });
  return axis.map((p,i)=>{
    const [a,b]=normals[Math.max(i-1,0)], [c,e]=normals[Math.min(i,normals.length-1)];
    const k=1+a*c+b*e;
    return [p[0]+d*(a+c)/k, p[1]+d*(b+e)/k];
  });
}
// A point s metres along the axis and z metres to its right.
function along(axis,s,z){
  for(let i=1;i<axis.length;i++){
    const [e,n]=axis[i-1], de=axis[i][0]-e, dn=axis[i][1]-n, l=Math.hypot(de,dn);
    if(s<=l||i===axis.length-1){
      const t=s/l;
      return {e:e+de*t+z*dn/l, n:n+dn*t-z*de/l, yaw:(Math.atan2(de,dn)*180/Math.PI+360)%360};
    }
    s-=l;
  }
}
// Out on the right-hand lane and back on the left, round a half turn at each end.
function bridgeLoop(axis,d){
  const out=offsetLine(axis,d), back=offsetLine(axis,-d).reverse(), path=[];
  const turn=(end,from)=>{
    const de=end[0]-from[0], dn=end[1]-from[1], l=Math.hypot(de,dn), t=[de/l,dn/l], r=[dn/l,-de/l];
    for(let i=1;i<6;i++){
      const a=i*Math.PI/6;
      path.push([end[0]+d*(Math.cos(a)*r[0]+Math.sin(a)*t[0]),end[1]+d*(Math.cos(a)*r[1]+Math.sin(a)*t[1])]);
    }
  };
  path.push(...out); turn(axis.at(-1),axis.at(-2));
  path.push(...back); turn(axis[0],axis[1]);
  path.push(path[0]);
  return path.map(([e,n])=>[Math.round(e*100)/100,Math.round(n*100)/100]);
}
// A small closed ring of 8 chords about a point.
function ringPath(e,n,r,a0=0){
  const path=[];
  for(let i=0;i<=12;i++){const t=a0+i*Math.PI/6;path.push([Math.round((e+r*Math.cos(t))*100)/100,Math.round((n+r*Math.sin(t))*100)/100]);}
  return path;
}

// Pass {saturday:false} for the hand-placed people alone (tools/fair_crowd_1933.mjs).
export function fairExtras1933({saturday=true}={}){
  const people=[];
  const walkers=(id,site,path,count,speed,extra={})=>{
    const es=path.map(p=>p[0]), ns=path.map(p=>p[1]);
    const centerE=(Math.min(...es)+Math.max(...es))/2, centerN=(Math.min(...ns)+Math.max(...ns))/2;
    const radius=Math.hypot(Math.max(...es)-centerE,Math.max(...ns)-centerN);
    for(let j=0;j<count;j++)people.push({id:id+'_'+j,site,role:'visitor',action:'walk',circuit:true,
      centerE,centerN,radius,sex:j%2?'m':'f',dy:.09,path,phase:((j+.37)/count)%1,speed,
      e:path[0][0],n:path[0][1],yaw:0,...(typeof extra==='function'?extra(j):extra)});
  };
  const stand=(id,site,e,n,yaw,more={})=>people.push({id,site,role:'visitor',action:'idle',sex:'f',
    e:Math.round(e*100)/100,n:Math.round(n*100)/100,yaw:Math.round(yaw),dy:.09,...more});
  for(const b of bridgeWalks){
    for(const [k,d] of b.lanes.entries())
      walkers('bridge_1933_'+b.id+'_'+k,b.site,bridgeLoop(b.axis,d),b.per,b.speed+.05*k,{deck:b.id});
    for(const [k,[s,z]] of b.lean.entries()){
      const p=along(b.axis,s,z);
      stand('bridge_1933_'+b.id+'_rail_'+k,b.site,p.e,p.n,(p.yaw+(z>0?90:270))%360,{deck:b.id,sex:k%2?'m':'f'});
    }
  }
  // T-4636: the village courts, Jantzen's Beach and the North Bridge's foot strips
  // (tools/fair_crowd_1933.mjs). `deck`, `court` or `lawn` names the ground they are
  // on; in a party the child stands with its grown-ups.
  if(saturday){
    const groundOf=g=>g==='north_bridge_1933'?{deck:g,dy:.09}:g==='jantzen_beach'?{lawn:g,dy:.06}:{court:g,dy:.1};
    for(const [i,[site,ground,e,n,x,y,r,count]] of placeLoops1933.entries())
      walkers('place_1933_'+i,site,loop1933(e,n,x,y,r),count,.78+(i*5%9)*.035,j=>({sex:(i+j)%2?'f':'m',...groundOf(ground)}));
    for(const [i,[site,ground,e,n,yaw,who,party]] of placeStands1933.entries())
      stand('place_1933_stand_'+i,site,e,n,yaw,{sex:who==='m'||who==='b'?'m':'f',...(who==='b'||who==='g'?{child:true}:{}),...(party?{party}:{}),...groundOf(ground)});
  }
  // Enchanted Island: three children round the whirl, the rest at the
  // swings, the see-saw and the slide, each within reach of a grown-up
  // (a mother, or one of the guide's "trained attendants").
  const lawn={lawn:'enchanted_island'};
  const kid=(j)=>({child:true,sex:j%2?'m':'f',...lawn});
  walkers('play_1933_whirl','Enchanted Island playground',ringPath(play.whirl.e,play.whirl.n,play.whirl.r+.75,Math.PI),3,.8,kid);
  const sw=play.swings, ss=play.seesaw;
  stand('play_1933_swing_0','Enchanted Island playground',sw.e-.75,sw.n+.95,180,{child:true,sex:'f',...lawn});
  stand('play_1933_swing_1','Enchanted Island playground',sw.e+.75,sw.n+.95,180,{child:true,sex:'m',...lawn});
  stand('play_1933_seesaw_0','Enchanted Island playground',ss.e-1.45,ss.n-.55,0,{child:true,sex:'m',...lawn});
  stand('play_1933_seesaw_1','Enchanted Island playground',ss.e+1.45,ss.n-.55,0,{child:true,sex:'f',...lawn});
  const [f0,f1]=[play.slide.from,play.slide.to], L=Math.hypot(f1[0]-f0[0],f1[1]-f0[1]);
  const u=[(f1[0]-f0[0])/L,(f1[1]-f0[1])/L], slideYaw=Math.atan2(u[0],u[1])*180/Math.PI;
  stand('play_1933_slide_0','Enchanted Island playground',f0[0]-1.1*u[0],f0[1]-1.1*u[1],slideYaw,{child:true,sex:'m',...lawn});
  stand('play_1933_slide_1','Enchanted Island playground',f1[0]+.8*u[0],f1[1]+.8*u[1],slideYaw+180,{child:true,sex:'f',...lawn});
  stand('play_1933_mother_0','Enchanted Island playground',2362.6,-3297.9,100,lawn);
  stand('play_1933_mother_1','Enchanted Island playground',2369.4,-3305.0,0,lawn);
  stand('play_1933_attendant_0','Enchanted Island playground',2370.6,-3297.4,180,lawn);
  stand('play_1933_attendant_1','Enchanted Island playground',2370.2,-3296.1,0,lawn);
  stand('play_1933_attendant_2','Enchanted Island playground',2363.4,-3304.0,20,lawn);
  stand('play_1933_wagon_0','Enchanted Island push-wagon',2375.0,-3317.6,130,lawn);
  stand('play_1933_wagon_1','Enchanted Island push-wagon',2375.9,-3316.9,135,{child:true,sex:'m',...lawn});
  stand('play_1933_wagon_2','Enchanted Island push-wagon',2374.2,-3318.5,125,{child:true,sex:'f',...lawn});
  // Boy Scouts: two pacing the parade ground, two at each tent row's door
  // line, two at the cook fire and one at the woodpile.
  const scout={role:'scout',sex:'m',lawn:'scout_camp_1933'};
  walkers('scout_1933_parade','Boy Scouts camp',circuit(2471.5,-2940.3,2481.5,-2940.3),2,.95,scout);
  walkers('scout_1933_parade_east','Boy Scouts camp',circuit(2491.5,-2940.3,2500.5,-2940.3),1,.9,scout);
  stand('scout_1933_door_0','Boy Scouts camp',2477.8,-2937.5,180,scout);
  stand('scout_1933_door_1','Boy Scouts camp',2494.6,-2937.4,170,scout);
  stand('scout_1933_door_2','Boy Scouts camp',2483.4,-2943.0,0,scout);
  stand('scout_1933_door_3','Boy Scouts camp',2499.9,-2943.1,350,scout);
  const fire=scoutFire1933;
  stand('scout_1933_fire_0','Boy Scouts camp',fire.e-1.5,fire.n+.4,105,scout);
  stand('scout_1933_fire_1','Boy Scouts camp',fire.e+.6,fire.n+1.5,200,scout);
  stand('scout_1933_wood','Boy Scouts camp',fire.wood[0]-1.1,fire.wood[1],90,scout);
  // T-4575: knots standing on the Field Museum's lawns (tools/fair_crowd_1933.mjs);
  // the fourth of a knot of four is a child with its grown-ups.
  if(saturday)for(const [i,[site,kind,members]] of saturdayKnots1933.entries()){
    if(kind!=='lawn')continue;
    for(const [k,[e,n,yaw]] of members.entries())
      stand('knot_1933_'+i+'_'+k,site,e,n,yaw,{lawn:'knot_'+i,dy:0,knot:i,sex:(i+k)%2?'m':'f',...(k===3?{child:true}:{})});
  }
  return people;
}

// The camp's cook fire and woodpile (drawScoutCamp, island-three-1933.js).
export const scoutFire1933={e:2508.6,n:-2940.2,wood:[2509.2,-2946.4]};
