/** The fairgrounds beyond the two arrival landmarks. Faces are grouped by
 * ground tile, with a range per building so a visitor can still pick one
 * pavilion. The same plan drives both detail levels and the walking map. */
import * as THREE from 'three';
import { FloatPages } from './compact-streams.js';
import { applyFairFinish } from './fair-materials-1933.js';
import { smoothRuns } from './smooth-normals.js';
import { STAFF_HALLS_1893 } from './staff-halls-1893.js';
import { drawTerminal } from './terminal-station-1893.js';
import { drawMoorish } from './moorish-palace-1893.js';
import { drawFisheries } from './fisheries-1893.js';
import { drawSears, drawFederal, drawMaya, drawGeneralMotors,
  drawHavoline, drawElectrical } from './exhibition-facades-1933.js';
import { drawAirShow } from './air-show-1933.js';
import { drawChrysler } from './chrysler-motors-1933.js';
import { drawChryslerPool } from './chrysler-pool-1933.js';
import { drawMuseum } from './museum-campus-1933.js';
import { drawIslandExhibit } from './island-exhibits-1933.js';
import { drawTemple } from './lagoon-temples-1933.js';
import { drawExhibitHall } from './exhibit-halls-1933.js';
import { drawModelHome, residenceIds } from './model-homes-1933.js';
import { drawConcession } from './concessions-1933.js';
import { drawHorticulture } from './horticulture-1933.js';
import { drawPageant } from './pageant-1933.js';
import { drawPoultryHouses } from './poultry-1933.js';
import { drawRailDisplay } from './rail-display-1933.js';
import { drawParis } from './paris-1933.js';
import { drawIncubators } from './incubators-1933.js';
import { drawInternational } from './international-pavilions-1933.js';

import { drawStalls } from './stalls-1933.js';
import { drawRides } from './rides-1933.js';
import { drawMidwayShop } from './midway-shops-1933.js';
import { drawMidwayRide } from './midway-rides-1933.js';
import { drawLincolnCabins } from './lincoln-cabins-1933.js';
import { drawShows } from './show-fronts-1933.js';
import { drawCarter } from './carter-1933.js';
import { comfortSigns, drawEntrance } from './entrances-1933.js';
import { drawOrientalVillage } from './oriental-village-1933.js';
import { drawCircleSwing, drawMidwayRing, drawMidwaySheds, drawMidwayStands, drawShowAnnex } from './midway-south-1933.js';
import { drawLincoln } from './lincoln-1933.js';
import { drawSinclair } from './sinclair-1933.js';
import { drawMiniature } from './miniature-1933.js';
import { drawDanceShip } from './dance-ship-1933.js';
import { drawCareBuildings } from './care-1933.js';
import { drawIndiana } from "./indiana-1933.js";
import { urbanColours } from './fair-colours-1933.js';
import { drawPabst } from './island-south-1933.js';
import { drawViennaGarden } from './vienna-garden-1933.js';
import { drawHollywoodStudios, drawPabstGarden, drawScoutCamp, drawHollywoodBeach, drawHollywoodShops } from './island-three-1933.js';
import { drawHeydey, drawRapids, drawSeminoleGrounds } from './midway-three-1933.js';
import { drawPergola } from './cactus-pergola-1933.js';
import { drawEgyptian, drawEdison } from './egypt-edison-1933.js';
import { drawSeminole } from './seminole-village-1933.js';
import { drawBelgian } from './belgian-village-1933.js';
import { drawMoroccan } from './moroccan-village-1933.js';
import { drawGettysburg, drawPantheon } from './midway-rotundas-1933.js';
import { drawLunchRoom } from './lunch-rooms-1933.js';
import { drawAdministrationFront } from './administration-1933.js';

// Keep these distinctive elevations in the same pickable tile as their neighbours.
const facades = new Map([
  ['soldiers_home_1933', drawCareBuildings],
  ['mercy_hospital_1933', drawCareBuildings],
  ['calumet_factory_1933', drawCareBuildings],
  ['cullerton_block_1933', drawCareBuildings],
  ['western_bank_note_1933', drawIndiana],
  ['indiana_service_1933', drawIndiana],
  ['indiana_lofts_1933', drawIndiana],
  ['e18th_flats_1933', drawIndiana],
  ['midway_games', drawStalls],
  ['ride_booths', drawStalls],
  ['midway_washrooms', drawStalls],
  ['lincoln_drive_booths', drawStalls],
  ['midway_funhouse', drawRides],
  ['flying_turns_entrance', drawRides],
  ['edwards_rancho', drawMidwayShop],
  ['fishers_restaurant', drawMidwayShop],
  ['bozo_1933', drawMidwayRide],
  ['lindy_loop_1933', drawMidwayRide],
  ['lincoln_group_cabins', drawLincolnCabins],
  ['midway_show_fronts', drawShows],
  ['carters_mystery_show', drawCarter],
  ['north_entrance_rest', drawEntrance],
  ['north_entrance_comfort_rooms', drawEntrance],
  ['north_entrance_booths', drawEntrance],
  ['gate_23rd_1933', drawEntrance],
  ['entrance_31st_north', drawEntrance],
  ['entrance_31st_south', drawEntrance],
  ['south_gate_services', drawEntrance],
  ['south_guard_room', drawEntrance],
  ['south_gate_stand', drawEntrance],
  ['south_entrance', drawEntrance],
  ['oriental_village_1933', drawOrientalVillage],
  ['midway_sheds_1933', drawMidwaySheds],
  ['midway_ring_1933', drawMidwayRing],
  ['midway_show_annex_1933', drawShowAnnex],
  ['circle_swing_1933', drawCircleSwing],
  ['midway_drive_stands_1933', drawMidwayStands],
  ['rutledge_tavern_1933', drawLincoln],
  ['wigwam_1933', drawLincoln],
  ['sinclair_exhibit', drawSinclair],
  ['midway_miniature_village', drawMiniature],
  ['dance_ship_1933', drawDanceShip],
  ['italian_pavilion', drawInternational],
  ['swedish_pavilion', drawInternational],
  ['czechoslovak_pavilion', drawInternational],
  ['field_museum_natural_history', drawMuseum],
  ['john_g_shedd_aquarium', drawMuseum],
  ['adler_planetarium', drawMuseum],
  ['foods_agriculture', drawIslandExhibit],
  ['dairy_exhibit', drawIslandExhibit],
  ['illinois_host_house', drawIslandExhibit],
  ['chinese_lama_temple', drawTemple],
  ['japanese_pavilion', drawTemple],
  ['hall_of_religion', drawTemple],
  ['christian_science_pavilion', drawTemple],
  ['general_exhibits', drawExhibitHall],
  ['states_building', drawExhibitHall],
  ['american_radiator', drawExhibitHall],
  ['radiator_booths', drawExhibitHall],
  ...residenceIds.map(id=>[id,drawModelHome]),
  ['home_planning_hall', drawModelHome],
  ['owens_illinois_glass', drawModelHome],
  ['florida_tropical_house', drawModelHome],
  ['johns_manville', drawModelHome],
  ['travel_rail_exhibit_1933', drawRailDisplay],
  ['national_poultry_council_1933', drawPoultryHouses],
  ['pageant_stage', drawPageant],
  ['pageant_stage_north', drawPageant],
  ['pageant_stage_south', drawPageant],
  ['pageant_grandstand', drawPageant],
  ['streets_paris', drawParis],
  ['infant_incubators_1933', drawIncubators],
  ['horticultural_1933', drawHorticulture],
  ['heidelberg_1933', drawConcession],
  ['time_fortune_1933', drawConcession],
  ['firestone_1933', drawConcession],
  ['enchanted_island', drawConcession],
  ['fort_dearborn_1933', drawConcession],
  ['fair_railway_terminal', drawTerminal],
  ['midway_19', drawMoorish],
  ['fisheries', drawFisheries],
  ['administration_1933', drawAdministrationFront],
  ['general_motors', drawGeneralMotors],
  ['havoline_thermometer', drawHavoline],
  ['electrical_radio', drawElectrical],
  ['electrical_court', drawElectrical],
  ['sears_roebuck', drawSears],
  ['federal_building', drawFederal],
  ['maya_temple', drawMaya],
  ['chrysler_motors', drawChrysler],
  ['chrysler_pool_1933', drawChryslerPool],
  ['air_show', drawAirShow],
  ['pabst_casino_1933', drawPabst],
  ['vienna_garden_cafe', drawViennaGarden],
  ['hollywood_1933', drawHollywoodStudios],
  ['hollywood_beach_1933', drawHollywoodBeach],
  ['hollywood_shops_1933', drawHollywoodShops],
  ['egyptian_temple_1933', drawEgyptian],
  ['edison_memorial', drawEdison],
  ['pabst_garden_1933', drawPabstGarden],
  ['scout_camp_1933', drawScoutCamp],
  ['leif_eriksen_concession', drawPergola],
  ['seminole_village_1933', drawSeminole],
  ['heydey_1933', drawHeydey],
  ['rapids_1933', drawRapids],
  ['seminole_grounds_1933', drawSeminoleGrounds],
  ['belgian_village_1933', drawBelgian],
  ['moroccan_village_1933', drawMoroccan],
  ['pantheon_guerre_1933', drawPantheon],
  ['battle_gettysburg_1933', drawGettysburg],
  ['walgreen_luncheonette', drawLunchRoom],
  ['lagoon_lunch_room', drawLunchRoom],
]);

const TILE = 300;
const V = THREE.Vector2;
const blend = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const area = pts => THREE.ShapeUtils.area(pts.map(([x, y]) => new V(x, y)));

// Distinct palettes for the White City and the polychrome 1933 exhibition.
const cream = '#eee5cf', limestone = '#c6bca5', gold = '#b38442';
const lowRoof = '#727a74', oxidized = '#557772', red = '#b6452c';
// Door paints (T-4436): bottle green, oxblood, a brown grained finish and a steel grey.
const DOOR_PAINT = ['#4b6a52', '#7a4233', '#7a5a3a', '#5e6460', '#41604b'];

// T-4436: the 1933 door leaf. Not the aluminium-and-plate-glass door it used to be (that
// reads as a 1990s strip office), but the painted wood or pressed-steel pair the fair's
// minor buildings show in the 1933 views: stiles and rails, two sunk panels below a lock
// rail and six small lights above it in each leaf. A value multiplies the door's paint,
// so the stiles carry it nearly whole and the lights go dark. Reconstructed (LIBERTIES).
function periodDoor(u,y,pane) {
  if (u<4 || u>=108 || y>=250) return 92;                // the frame
  if (Math.abs(u-56)<2) return 70;                        // the meeting stiles
  const leaf=u<56 ? u-4 : u-58, wide=50;                  // 0..50 across a leaf
  const stile=leaf<7 || leaf>=wide-7;
  if (stile || y<22 || (y>=98 && y<122) || y>=238) return 206;   // stiles and rails
  if (y<98) {                                             // two sunk panels
    const mid=leaf>=wide/2-3 && leaf<wide/2+3;
    if (mid) return 206;
    const l=leaf<wide/2 ? leaf-7 : leaf-wide/2-3, r=(wide/2-10)-l, b=y-22, t=97-y;
    const edge=Math.min(l,r,b,t);
    if (edge<3) return t<3||r<3 ? 156 : 228;              // the bevel: shade and light
    return 188;
  }
  // Six lights in three courses, a bar of paint between them.
  const col=(leaf-7)/(wide-14)*2, row=(y-122)/(238-122)*3;
  const bar=Math.abs(col-Math.round(col))*(wide-14)/2<1.6 || Math.abs(row-Math.round(row))*(238-122)/3<1.6;
  return bar ? 196 : Math.min(120,pane*.55+18);
}

// A shared strip of sash, glazing bars and paneled doors. The module spacing
// and colours are reconstructions, not a measured schedule for each facade.
async function openingAtlas(modern,portrait,covers,light,postal) {
  const dim=covers ? (light ? 1024 : 2048) : 256;
  const w=postal ? 768 : covers ? dim : portrait ? 512 : 256, h=postal ? 512 : dim, bytes=new Uint8Array(w*h*4);
  const put=(x,y,v)=>{
    const k=(y*w+x)*4;
    bytes[k]=bytes[k+1]=bytes[k+2]=Math.max(0,Math.min(255,Math.floor(v)));
    bytes[k+3]=255;
  };
  for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
    const u=x%112, glass=x<112;
    if(x>=224) { put(x,y,255); continue; }
    const frame = u<4 || u>=108 || y<5 || y>=250;
    const cols=glass ? (modern ? 4:3) : 2;
    const col=u*cols/112;
    const bar=Math.abs(col-Math.round(col))*112/cols;
    const row=modern?64:40, course=y%row;
    const muntin=bar<1.5 || course<2;
    const panel=!glass&&y<62;
    const pane=38+y*.46+12*Math.sin(13*Math.floor(col)+.04*y)+Math.sin(u*.24)*3;
    const v=frame?92:panel?(bar<4||y>56||y<10)?62:101:muntin?modern?53:186:pane;
    put(x,y,!glass&&modern?periodDoor(u,y,pane):v);
  }
  // The original windows and doors occupy the lower left 256 x 256.
  // Keep their UVs stable. Pack painted scenery beside them with padding
  // at the mip boundaries. No additional material, draw call or pick mesh.
  if (portrait || covers) {
    const linear=Array.from({length:256},(_,q)=>Math.round(255*new THREE.Color(q/255,0,0)
      .convertSRGBToLinear().r));
    async function paint(file,slots) {
      if (typeof Image==='undefined') return;
      const image=new Image();
      image.src=new URL(file,import.meta.url).href;
      try {
        await image.decode();
        const canvas=document.createElement('canvas');
        const ctx=canvas.getContext('2d');
        for (const [x0,y0,width,height,part=0] of slots) {
          canvas.width=width;
          canvas.height=height;
          // Fortune's two original illustrations share a single file.
          const sw=image.width/slots.length;
          ctx.drawImage(image,part*sw,0,sw,image.height,0,0,width,height);
          const rgba=ctx.getImageData(0,0,width,height).data;
          for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
            const from=(y*width+x)*4, to=((y0+height-1-y)*w+x0+x)*4;
            for (let c=0;c<3;c++) bytes[to+c]=linear[rgba[from+c]];
            bytes[to+3]=255;
          }
        }
      } catch {
        // A missing picture must leave a readable, opaque framed sign.
        for (const [x0,y0,width,height] of slots) {
          for(let y=y0;y<y0+height;y++) for(let x=x0;x<x0+width;x++) put(x,y,65);
        }
      }
    }
    const jobs=[];
    if(portrait) jobs.push(paint('./carter-poster-1933.webp',[[269,0,128,256]]));
    if(covers) {
      const slots=coverSlots(light);
      jobs.push(paint('./time-roosevelt-1933.webp',[slots[0]]),
        paint('./time-hirohito-1932.webp',[slots[2]]),
        paint('./fortune-scenes-1933.webp',[slots[1],[...slots[3],1]]));
    }
    await Promise.all(jobs);
  }
  if(postal) (await import('./postal-atlas-1893.js')).paintPostalAtlas(bytes,w);
  const texture=new THREE.DataTexture(bytes,w,h);
  texture.repeat.set(256/w,256/h);
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Each side reads TIME on the viewer’s left. The lagoon photograph
// reverses the emperor’s portrait relative to the print, but not its type.
function coverSlots(light) {
  if (light) return [[410,6,286,500],[706,6,312,500],[410,518,286,500],[706,518,312,500]];
  return [[452,8,748,1008],[1216,8,824,1008],[452,1032,748,1008],[1216,1032,824,1008]];
}

function batch(light, modern, material, decks, halls, flags, walkEdges, topiary, tagFairCloth, services, glazing) {
  const vertices = new FloatPages(), colors = new FloatPages(), uv = new FloatPages();
  const ranges = [], cloth = [];
  // T-4446: a facade may mark a run of its triangles as a finish region (a lit
  // showroom); picking still answers with the record.
  let region = null;
  const palette = new Map();
  function vertex(p, y, tint, u=.94, v=.5, wind) {
    if (tagFairCloth && wind) cloth[vertices.length / 3] = wind;
    uv.push(u,v);
    vertices.push(p[0], y, -p[1]);
    if (!palette.has(tint)) palette.set(tint, new THREE.Color(tint).toArray());
    colors.push(...palette.get(tint));
  }
  function strip(a, b, bottom, top, tint, c = b, d = a) {
    vertex(a, bottom, tint); vertex(b, bottom, tint); vertex(c, top, tint);
    vertex(a, bottom, tint); vertex(c, top, tint); vertex(d, top, tint);
  }
  // T-4447: shade the triangles fn draws as one curved surface
  // (smooth-normals.js); creases sharper than `crease` degrees stay sharp.
  const rounds = [];
  function round(fn, crease = 40, swing = crease) {
    const start = vertices.length / 3;
    fn();
    rounds.push([start, vertices.length / 3, crease, swing]);
  }
  function slab(pts, y, tint) {
    for (const tri of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new V(x, z)), [])) {
      for (const i of tri) vertex(pts[i], y, tint);
    }
  }
  function peak(pts, y, center, high, tint) {
    for (let i = 0; i < pts.length; i++) {
      vertex(pts[i], y, tint); vertex(pts[(i + 1) % pts.length], y, tint); vertex(center, high, tint);
    }
  }
  function topOf(pts, y, high, roof, wall, kind) {
    if (high === y) return slab(pts, y, roof);
    const center = pts.reduce(([x,z], p) => [x+p[0]/pts.length,z+p[1]/pts.length], [0,0]);
    if (kind === 'dome' || kind === 'rotunda') {
      const courses = modern ? (light ? 5 : 8) : light ? 3 : 6; // T-4447: rounder 1933 domes
      let row = pts, level = y, arc = pts;
      if (modern && pts.length >= 8) {
        // T-4447: halve each traced side above the eave. The first row keeps
        // the midpoints on the wall's own chords; the rows above swing them
        // out onto the circle, so the dome's outline loses its corners.
        const reach = q => Math.hypot(q[0] - center[0], q[1] - center[1]);
        row = pts.flatMap((p, i) => [p, blend(p, pts[(i + 1) % pts.length], .5)]);
        arc = row.map((q, i) => i % 2 ? blend(center, q,
          (reach(row[i - 1]) + reach(row[(i + 1) % row.length])) / (2 * reach(q))) : q);
      }
      for (let j = 1; j < courses; j++) {
        const theta = j * Math.PI / (2 * courses);
        const ring = arc.map(p => blend(center, p, Math.cos(theta)));
        const h = y + (high - y) * Math.sin(theta);
        row.forEach((p,i) => {
          const k = (i + 1) % row.length;
          strip(p, row[k], level, h, roof, ring[k], ring[i]);
        });
        row = ring; level = h;
      }
      peak(row, level, center, high, roof);
    } else if (pts.length === 4 && ['glass','gable','pavilion'].includes(kind)) {
      const [a,b,c,d] = pts;
      const steps = kind === 'glass' && !light ? 8 : 2;
      const inset = kind === 'pavilion' ? Math.min(.45, .42 * distance(a,d)/distance(a,b)) : 0;
      let l=a, r=b, h=y;
      for (let i=1; i<=steps; i++) {
        const t = Math.PI * i / steps;
        const u = (1 - Math.cos(t)) / 2;
        const rise = i === steps ? 0 : Math.sin(t);
        const newH = y + (high-y) * rise;
        const p = blend(a,d,u), q = blend(b,c,u);
        const left = blend(p,q,inset * rise), right = blend(q,p,inset * rise);
        vertex(l,h,roof); vertex(r,h,roof); vertex(right,newH,roof);
        vertex(l,h,roof); vertex(right,newH,roof); vertex(left,newH,roof);
        const endColor = inset ? roof : wall;
        const endFan = (s,t,lo,hi,mid) => {
          // The 1893 end must traverse its shared roof edge opposite
          // the slope so the front face points out. Keep the 1933 order.
          if (modern) {
            vertex(s,lo,endColor); vertex(t,hi,endColor); vertex(mid,y,endColor);
          } else {
            vertex(t,hi,endColor); vertex(s,lo,endColor); vertex(mid,y,endColor);
          }
        };
        endFan(r,right,h,newH,blend(b,c,.5));
        endFan(left,l,newH,h,blend(a,d,.5));
        l=left; r=right; h=newH;
      }
    } else peak(pts,y,center,high,roof);
  }
  // T-4402. The guide calls the 1933 halls windowless, lit and ventilated
  // by machinery (Official Guide p. 23; Sears "has a circulating air
  // plant", p. 101). Their flat roofs carry ventilator hoods and a fan
  // housing. Form, count and placement are reconstructed (a liberty).
  function inside(p, ring) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }
  function clearance(p, ring) {
    let best = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
      best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
    }
    return best;
  }
  const galvanised = '#bfc8c5', housing = '#9da3a0', louvre = '#4c5657';
  function ring(c, r, sides) {
    return Array.from({length: sides}, (_, i) => {
      const a = i * 2 * Math.PI / sides;
      return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    });
  }
  function ventilator(c, y) {
    const sides = 8, stem = ring(c, .3, sides), hood = ring(c, .58, sides), top = ring(c, .16, sides);
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      strip(stem[i], stem[k], y, y + .78, galvanised);
      strip(hood[i], hood[k], y + .78, y + .9, galvanised);
      strip(hood[i], hood[k], y + .9, y + 1.16, galvanised, top[k], top[i]);
    }
    slab(top, y + 1.16, galvanised);
    // Close the underside of the hood so it reads from the street below.
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      vertex(stem[i], y + .78, louvre); vertex(hood[k], y + .78, louvre); vertex(stem[k], y + .78, louvre);
      vertex(stem[i], y + .78, louvre); vertex(hood[i], y + .78, louvre); vertex(hood[k], y + .78, louvre);
    }
  }
  function fanHouse(c, angle, y) {
    const [u, v] = [Math.cos(angle), Math.sin(angle)];
    const at = (x, d) => [c[0] + x * u - d * v, c[1] + x * v + d * u];
    const box = [at(-1.7, -1.15), at(1.7, -1.15), at(1.7, 1.15), at(-1.7, 1.15)];
    for (let i = 0; i < 4; i++) strip(box[i], box[(i + 1) % 4], y, y + 1.9, housing);
    slab(box, y + 1.9, housing);
    // Louvred intakes on the two long sides.
    for (const d of [-1.16, 1.16]) {
      const a = at(d < 0 ? -1.3 : 1.3, d), b = at(d < 0 ? 1.3 : -1.3, d);
      strip(a, b, y + .45, y + 1.5, louvre);
    }
  }
  function roofKit(pts, y) {
    const size = Math.abs(area(pts));
    if (size < 320) return;
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const [e, n] of pts) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
    const pitch = size > 4000 ? 19 : 15;
    // The longest wall sets the grid's direction so rows follow the hall.
    let angle = 0, longest = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], l = distance(a, b);
      if (l > longest) { longest = l; angle = Math.atan2(b[1] - a[1], b[0] - a[0]); }
    }
    const c = pts.reduce(([x, z], p) => [x + p[0] / pts.length, z + p[1] / pts.length], [0, 0]);
    const [u, v] = [Math.cos(angle), Math.sin(angle)];
    const reach = Math.hypot(e1 - e0, n1 - n0) / 2 + pitch;
    const seed = Math.abs(Math.round(pts[0][0] * 7 + pts[0][1] * 13)) % 97 / 97;
    let placed = 0;
    const house = size > 1500 && inside(c, pts) && clearance(c, pts) > 3.2;
    if (house) fanHouse(c, angle, y);
    for (let x = -reach + seed * pitch; x < reach && placed < 16; x += pitch) {
      for (let d = -reach + pitch / 2; d < reach && placed < 16; d += pitch * .8) {
        const p = [c[0] + x * u - d * v, c[1] + x * v + d * u];
        if (!inside(p, pts) || clearance(p, pts) < 2.4) continue;
        if (house && distance(p, c) < 4.5) continue;
        ventilator(p, y);
        placed++;
      }
    }
  }
  // T-4447: a traced drum (eight or more sides, every turn under 50 degrees,
  // all one way) or a part styled round is shaded as a curved wall.
  function rounded(part) {
    if (['cylinder','rotunda','dome'].includes(part.style)) return true;
    const pts = part.pts, n = pts.length;
    if (n < 8) return false;
    let sign = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
      const turn = Math.atan2((b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0]),
        (b[0]-a[0])*(c[0]-b[0]) + (b[1]-a[1])*(c[1]-b[1]));
      if (Math.abs(turn) > 50 * Math.PI / 180) return false;
      if (Math.abs(turn) < 1e-3) continue;
      if (sign && Math.sign(turn) !== sign) return false;
      sign = Math.sign(turn);
    }
    return true;
  }
  function draw(part, groundY, bottom) {
    if (rounded(part)) return round(() => drawPart(part, groundY, bottom));
    drawPart(part, groundY, bottom);
  }
  function drawPart(part, groundY, bottom) {
    const kind = part.style;
    const wall = part.wall ?? (modern ? '#f2dfbc' : cream);
    const roof = part.roof ?? (kind === 'glass' ? '#839eaa' : modern ? lowRoof : oxidized);
    const pts = area(part.pts) > 0 ? part.pts.slice() : part.pts.slice().reverse();
    if (pts.length === 4 && distance(pts[0],pts[1]) < distance(pts[1],pts[2])) pts.push(pts.shift());
    const high = groundY + part.height_m;
    const base = groundY + (part.base_m ?? 0);
    const height = high - base;
    const pitched = !['flat','hall','artdeco','cylinder'].includes(kind);
    const rise = ['dome','rotunda','tent'].includes(kind) ? .53 : kind === 'tower' ? .13 : .27;
    const eave = high - (pitched ? height * rise : 0);
    const sill = Math.max(0.1, (eave-base) * .10);
    const band = Math.min(.8, (eave-base) * .09);
    const foot = part.base_m ? base : bottom;
    const classical = !modern && ['pavilion','hall','tower','glass'].includes(kind);
    const modernBands = modern && kind !== 'tower' && kind !== 'pavilion';
    const accent = modern ? (part.accent ?? (kind==='artdeco' ? red : roof)) : limestone;
    const frame = modern ? '#81969e' : '#fff5de';
    const trim = modern ? '#bfc8c5' : limestone;
    // T-4436: each building's doors in one of the period's door paints, its hardware bronze.
    const doorPaint = DOOR_PAINT[Math.abs(Math.round(pts[0][0]*7+pts[0][1]*3))%DOOR_PAINT.length];
    for (let j=0; j<pts.length; j++) {
      const a=pts[j], b=pts[(j+1)%pts.length], len=distance(a,b);
      if (len < 3.5 || eave - base < 2.3 || kind === 'tent') {
        strip(a,b,foot,eave,wall);
        continue;
      }
      // x follows the counterclockwise wall. Negative d goes into the
      // room. Cut the wall around the sash so even a grazing view sees
      // the returns, and a shadow can reach the glass behind the opening.
      const xy = (x, d) => [a[0] + ((b[0]-a[0])*x + (b[1]-a[1])*d)/len,
                             a[1] + ((b[1]-a[1])*x - (b[0]-a[0])*d)/len];
      const panel = (x0,x1,y0,y1,tint,d=0) => strip(xy(x0,d),xy(x1,d),y0,y1,tint);
      const ledge = (l,r,y,front,back,tint) =>
        strip(xy(l,front),xy(r,front),y,y,tint,xy(r,back),xy(l,back));
      const rib = (l,r,lo,hi,back,front,tint) => {
        strip(xy(l,back),xy(l,front),lo,hi,tint);
        panel(l,r,lo,hi,tint,front);
        strip(xy(r,front),xy(r,back),lo,hi,tint);
      };
      const plinth = (l,r) => {
        const stone = modern ? lowRoof : limestone;
        // T-4778, T-4779. The apron takes the dust off the walk. Let the
        // colour return to the clean stone by its coping. Keep a contact
        // gradient even in Light on the existing faces below the windows.
        const toe = modern ? '#49493f' : '#897a65';
        const a=xy(l,.045), b=xy(r,.045), top=base+sill;
        strip(xy(l,0),a,base,top,stone);
        vertex(a,base,toe); vertex(b,base,toe); vertex(b,top,stone);
        vertex(a,base,toe); vertex(b,top,stone); vertex(a,top,stone);
        strip(b,xy(r,0),base,top,stone);
        ledge(l,r,top,.045,0,stone);
      };
      const bays = Math.min(light ? 9 : 32, Math.max(1, Math.round(len/(kind==='hall' ? 6 : 4.5))));
      const bay = len/bays;
      const cornice = eave - band;
      const windowTop = eave - 1.55 * band;
      // Privacy glazing at the 1933 comfort stations. The high sill is
      // inferred from use, like the louvers at the Midway washrooms.
      const windowBase = part.washroom ? windowTop-.59 : base + Math.max(sill,(eave-base)*.22);
      const entry = Math.floor(bays / 2);
      const door = !part.base_m && len > 6 && kind !== 'tower';
      if (light) panel(0,len,cornice,eave,accent);
      else {
        rib(0,len,cornice,eave,0,.08,accent);
        ledge(0,len,eave,.08,0,accent);
        ledge(0,len,cornice,0,.08,trim);
      }
      let pier = 0;
      for (let i=0; i<bays; i++) {
        const open = door && i===entry;
        const x = (i+.5)*bay, w=part.washroom && open ? Math.min(1.02,bay*.41) :
          bay*(modernBands ? .445 : open ? .37 : .295);
        const l=x-w, r=x+w;
        const y = open ? base+.035 : windowBase; // Keep the threshold clear of the terrain.
        const arch = classical && !light;
        const allowance = open ? Math.max(0,windowTop-base-2.1) : w;
        const rise = arch ? Math.min(w,(windowTop-y)*.26,allowance) : 0;
        const upper = windowTop-rise;
        // Relief and joinery are estimates for the shared styles. The
        // building-specific elevations keep their own measured profiles.
        const back = open ? -.27 : modern ? -.12 : -.2;
        const left=xy(l,back), right=xy(r,back);
        panel(pier,l,foot,cornice,wall);
        if (light && !open && !part.base_m && y-base<2) {
          // No extruded plinth on Light, reuse the spandrel's two triangles.
          const a=xy(l,0), b=xy(r,0), toe=modern?'#a39b86':'#aea087';
          vertex(a,foot,toe); vertex(b,foot,toe); vertex(b,y,wall);
          vertex(a,foot,toe); vertex(b,y,wall); vertex(a,y,wall);
        } else panel(l,r,foot,y,wall);
        pier=r;
        strip(xy(l,0),left,y,upper,wall);
        strip(right,xy(r,0),y,upper,wall);
        const nose = light || open ? 0 : modern ? .055 : .105;
        ledge(l,r,y,nose,back,trim);
        if (nose && part.simpleFittings) {
          const low=y-.045;
          strip(xy(l,0),xy(r,0),low,y,trim,xy(r,nose),xy(l,nose));
          vertex(xy(l,0),low,trim); vertex(xy(l,nose),y,trim); vertex(xy(l,0),y,trim);
          vertex(xy(r,0),low,trim); vertex(xy(r,0),y,trim); vertex(xy(r,nose),y,trim);
        } else if (nose) {
          // T-4776. A vertical lip beyond the sloping bed casts a fine
          // line beneath the sill. Fold its ends back into the jamb.
          const low=y-(modern ? .045 : .105), edge=y-(modern ? .025 : .052);
          strip(xy(l,0),xy(r,0),low,edge,trim,xy(r,nose),xy(l,nose));
          panel(l,r,edge,y,frame,nose);
          const end=(x,reverse)=>{
            const a=xy(x,0), b=xy(x,nose);
            const side=[[a,low],[b,edge],[b,y],[a,y]];
            if (reverse) side.reverse();
            for(const k of [0,1,2,0,2,3]) vertex(...side[k],trim);
          };
          end(l,false); end(r,true);
        }

        // Preserve the original door and glass atlas slots. A tall opening
        // gets a separate transom instead of stretching the door hardware.
        const leaf = open && upper-base>2.85 ? base+2.45 : upper;
        const transom = leaf < upper;
        const pane = modern ? '#638698' : '#789198';
        const fill = (left,right,lo,hi,isDoor,v) => {
          const tint=isDoor ? (modern ? doorPaint : '#574b38') : pane;
          const u0=(isDoor?113:1)/256, u1=u0+109/256;
          vertex(left,lo,tint,u0,0); vertex(right,lo,tint,u1,0); vertex(right,hi,tint,u1,v);
          vertex(left,lo,tint,u0,0); vertex(right,hi,tint,u1,v); vertex(left,hi,tint,u0,v);
        };
        const v=(upper-(transom ? leaf : y))/(windowTop-(transom ? leaf : y));
        const sidelights=open && !light && w>1.4;
        if (sidelights) {
          const a=xy(x-1.1,back), b=xy(x+1.1,back);
          fill(left,a,y,leaf,false,1);
          fill(a,b,y,leaf,true,1);
          fill(b,right,y,leaf,false,1);
          for (const post of [x-1.1,x+1.1]) rib(post-.05,post+.05,y,leaf,back,back+.04,frame);
        } else fill(left,right,y,leaf,open,open ? 1 : v);
        if (transom) fill(left,right,leaf,upper,false,v);
        if (rise) {
          // Each segment closes three surfaces along the same curve:
          // fanlight, soffit, and the wall between arch and cornice.
          const center=xy(x,back);
          const steps=8;
          const fan = angle => {
            const c=Math.cos(angle), s=Math.sin(angle);
            const u=x+w*c, h=upper+(windowTop-upper)*s;
            return {outer:xy(u,0), inner:xy(u,back), h, u:(1+54.5*(1+c))/256};
          };
          let p=fan(0);
          const spring = open && !transom ? 0 : v;
          const glass = p => vertex(p.inner,p.h,pane,p.u,spring+(1-spring)*(p.h-upper)/rise);
          for (let k=1; k<=steps; k++) {
            const q=fan(k*Math.PI/steps);
            vertex(center,upper,pane,55.5/256,spring);
            glass(p); glass(q);
            vertex(p.outer,p.h,wall); vertex(q.outer,q.h,wall); vertex(q.inner,q.h,wall);
            vertex(p.outer,p.h,wall); vertex(q.inner,q.h,wall); vertex(p.inner,p.h,wall);
            vertex(q.outer,q.h,wall); vertex(p.outer,p.h,wall);
            vertex(xy(k<=steps/2 ? r : l,0),cornice,wall);
            p=q;
          }
          vertex(xy(x,0),windowTop,wall); vertex(xy(r,0),cornice,wall); vertex(xy(l,0),cornice,wall);
        } else {
          panel(l,r,upper,cornice,wall);
          ledge(l,r,upper,back,0,wall);
        }
        if (light) continue;
        if (open) {
          const metal = modern ? '#8a6b3f' : gold;
          panel(l,r,leaf-.115,leaf,modern ? doorPaint : metal,back+.05);
          rib(x-.035,x+.035,y,leaf-.115,back,back+.035,modern ? doorPaint : frame);
          if (transom) {
            panel(l,r,upper-.075,upper,frame,back+.045);
            panel(x-.025,x+.025,leaf,upper-.075,frame,back+.035);
          }
          // T-4782. A grip stands off the wood on two short returns.
          // One folded strap, no change to the picked opening or threshold.
          for (const hand of [x-.13,x+.13]) {
            const lo=y+(modern ? .87 : .96), hi=y+(modern ? 1.28 : 1.17);
            if (part.simpleFittings) {
              rib(hand-.022,hand+.022,lo,hi,back,back+.085,metal);
              ledge(hand-.022,hand+.022,hi,back+.085,back,metal);
              ledge(hand-.022,hand+.022,lo,back,back+.085,metal);
              continue;
            }
            const a=hand-.019, b=hand+.019, tip=back+.085, inside=tip-.033;
            // A narrow highlight on a triangular grip profile. Three
            // faces rather than four save twelve triangles per doorway.
            const fold=(outer,inner,f,g)=>[
              [xy(a,outer),f], [xy(b,outer),f], [xy(hand,inner),g],
            ];
            const section=[fold(back,back,lo,lo+.033), fold(tip,inside,lo,lo+.033),
              fold(tip,inside,hi,hi-.033), fold(back,back,hi,hi-.033)];
            for (let k=1;k<section.length;k++) {
              const start=section[k-1], end=section[k];
              for (let j=0;j<3;j++) {
                const next=(j+1)%3;
                for(const p of [start[j],start[next],end[next],start[j],end[next],end[j]]) vertex(...p,metal);
              }
            }
          }
          // Stop the base course at the jambs, leaving the threshold free.
          plinth(0,l); plinth(r,len);
        } else {
          // Raised bars line up with the three- and four-light atlas.
          const bars=modern ? [x] : [x-w/3,x+w/3];
          for (const m of bars) {
            // A peaked profile catches the side light on a thin glazing bar.
            strip(xy(m-.035,back),xy(m,back+.035),y,upper,frame);
            strip(xy(m,back+.035),xy(m+.035,back),y,upper,frame);
          }
          panel(l,r,upper-.075,upper,frame,back+.045);
        }
        if (classical) rib(i*bay,i*bay+Math.min(.45,.09*bay),base+sill,cornice,0,.12,frame);
        if (kind==='artdeco' && i>0) rib(i*bay-.09,i*bay+.09,base+sill,eave,0,.10,accent);
      }
      panel(pier,len,foot,cornice,wall);
      if (!door && !light) plinth(0,len);
    }
    topOf(pts,eave,high,roof,wall,kind);
    if (modern && !light && !pitched && kind !== 'cylinder' && part.walkable !== true && part.height_m >= 4.5) {
      roofKit(pts, high);
    }
  }
  return {
    add(record, datum, bottom, stair, ground) {
      const facade = halls?.get(record.id) ?? facades.get(record.id);
      const cut = () => ranges.push({ end: vertices.length / 9, record, datum, region });
      region = null;
      if (facade) facade(record, datum, bottom, {light, draw, strip, vertex, slab, peak, round, decks, flags, walkEdges, topiary, stair, ground,
        addService: (service, meshes) => services.push({service, meshes, record}),
        // T-4616: a piece that is no building (the Cliff Dwellers' rock) is its own mesh, picked as the record.
        piece: mesh => services.push({service: null, meshes: [mesh], record}),
        glazing: glazing?.writer(record), region(id) { cut(); region = id ?? null; }});
      else for (const part of record.parts) {
        draw(modern && record.comfort_front!=null ? {...part,washroom:true} : part,datum,bottom);
      }
      if (modern && record.comfort_front!=null) comfortSigns(record,datum,{light,strip,vertex,slab});
      cut();
      region = null;
    },
    finish(key) {
      const geo = new THREE.BufferGeometry();
      const count = vertices.length / 3;
      geo.setAttribute('position',new THREE.BufferAttribute(vertices.take(),3));
      geo.setAttribute('color',new THREE.BufferAttribute(colors.take(),3));
      geo.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(count).fill(1),1));
      geo.setAttribute('uv',new THREE.BufferAttribute(uv.take(),2));
      geo.computeVertexNormals();
      // T-4447: every twelve-sided or finer surface in the tile shades round;
      // the parts marked round() turn up to forty degrees a facet.
      if (modern) smoothRuns(geo, [[0, count, 32], ...rounds]);
      if (modern) applyFairFinish(geo,material,ranges);
      if (modern && ranges.some(r=>r.record.id==='time_fortune_1933')) {
        const slots=coverSlots(light), coords=geo.getAttribute('uv');
        for(let i=0;i<coords.count;i++) {
          const u=coords.getX(i);
          if (u<1.69) continue;
          const index=Math.floor((u-1.69)/.85);
          const [x,y,w,h]=slots[index];
          const t=(u-1.7-index*.85)/.75;
          coords.setXY(i,(x+2+(index===2 ? 1-t : t)*(w-4))/256,
            (y+2+coords.getY(i)*(h-4))/256);
        }
      }
      geo.computeBoundingSphere();
      // T-4615: which triangles belong to a hall faced in staff (fair-materials-1893.js).
      if (halls) {
        const runs = [];
        let start = 0;
        for (const r of ranges) {
          if (STAFF_HALLS_1893.has(r.record.id) && r.end > start) runs.push([start, r.end]);
          start = r.end;
        }
        if (runs.length) geo.userData.staffRuns1893 = runs;
      }
      if (cloth.length) tagFairCloth(geo, cloth);
      const piece = new THREE.Mesh(geo,material);
      piece.name = 'context:fair:district:' + key;
      piece.castShadow = !light;
      piece.receiveShadow = true;
      return { piece, pick: face => ranges.find(r => face < r.end).record };
    }
  };
}

const specialists = {
  peristyle: () => import('./peristyle-1893.js'),
  ferris_wheel: () => import('./ferris-wheel-1893.js'),
  eiffel_model: () => import('./fair-attractions-1893.js'),
  siam_pavilion: () => import('./fair-attractions-1893.js'),
  squatters_hut: () => import('./fair-attractions-1893.js'),
  ferris_power_house: () => import('./fair-attractions-1893.js'),
  rolling_chair_office: () => import('./fair-attractions-1893.js'),
  soldier_field: () => import('./soldier-field-1933.js'),
  sky_ride: () => import('./sky-ride-1933.js'),
  southern_landmark: () => import('./southern-landmarks-1933.js'),
  south_side_landmark: () => import('./south-landmarks-1933.js'),
  south_side_hospital: () => import('./south-hospitals-1933.js'),
};

export async function createFairDistricts(districts, ground, confidence, detail, flags, topiary) {
  const chunks = new Map(), pieces = [], footprints = [], decks = [], services = [];
  let buildings = 0;
  const modern=districts[0].year==='1933';
  // Some fair exteriors include the stairs and open terrace in the traced
  // part. Keep that outline on the map, constrain the walker and route
  // planner to the actual walls, and leave the stair mouths open.
  const byPart = new Map();
  function walkEdges(part, ...paths) {
    const footprint = byPart.get(part);
    if (!footprint) throw new Error('No ground footprint for fair terrace');
    const walls = footprint.walls ??= [];
    for (const path of paths) {
      for (let i=1;i<path.length;i++) walls.push({a:path[i-1],b:path[i]});
    }
  }
  const { halls, tagFairCloth } = districts[0].year === '1893'
    ? await import('./exhibition-halls-1893.js') : {};
  const register = halls && (await import('./fair-stairs-1893.js')).exteriorStairs;
  const portrait=modern && districts.some(d=>d.buildings.some(b=>b.id==='carters_mystery_show'));
  const covers=modern && districts.some(d=>d.buildings.some(b=>b.id==='time_fortune_1933'));
  const postal=!modern && districts.some(d=>d.buildings.some(b=>b.id==='us_government'));
  const map=await openingAtlas(modern,portrait,covers,detail==='light',postal);
  // T-4445: the eye held off a tall 1933 front (fair-doors-1933.js).
  const {facadeStandoff:standoff,holdsOff}=await import('./fair-doors-1933.js');
  // T-4812: the two long halls along the aisle and the solid base of
  // the model tower opposite Cairo. Do not pad the wheel's boarding gates.
  const midwayFronts = new Set(['midway_38','midway_39','eiffel_model']);
  const material=new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.88});
  // T-4446: every showroom pane of the fair in one transparent mesh.
  const glazing=modern ? (await import('./showrooms-1933.js')).showroomGlazing() : null;
  material.addEventListener('dispose',()=>map.dispose());
  for (const district of districts) {
    for (const record of district.buildings) {
      if (modern) urbanColours(record);
      const pts = record.parts.flatMap(part => part.pts);
      const heights = pts.map(([e,n]) => ground(e,n));
      const datum = Math.max(...heights);
      const bottom = Math.min(...heights) - .15;
      for (const [i,part] of record.parts.entries()) {
        if (!part.base_m && part.walkable !== true) {
          const fp = {id: record.id + ':' + (i + 1), pts:part.pts, top:datum + part.height_m};
          if (modern ? holdsOff(record) : midwayFronts.has(record.id)) fp.standoff = standoff(part.height_m);
          footprints.push(fp);
          byPart.set(part,fp);
        }
      }
      const stair = register && ((xy,flight,part=0) =>
        register(decks,byPart.get(record.parts[part]),datum,xy,flight));
      if (record.custom) {
        const { createCustom } = await specialists[record.custom]();
        for (const piece of await createCustom(record,ground,confidence,detail,{decks,walkEdges,footprints})) {
          pieces.push({ piece, pick: () => record });
        }
      } else {
        const key = pts[0].map(value => Math.floor(value / TILE)).join(':');
        if (!chunks.has(key)) chunks.set(key, batch(detail === 'light',modern,material,decks,halls,modern ? flags : null,walkEdges,topiary,tagFairCloth,services,glazing));
        chunks.get(key).add(record, datum, bottom, stair, ground);
      }
      buildings++;
    }
  }
  for (const [key, chunk] of chunks) pieces.push(chunk.finish(key));
  const glass = glazing?.finish(confidence);
  if (glass) pieces.push(glass);
  // A detached enclosure (Jehol) can reach beyond the roof polygon.
  // The route planner indexes nearby walls by bbox for capsule checks.
  // Keep the traced outline for the map and include the walls in that index.
  if (modern) for (const fp of footprints) {
    // T-4810: the low, curved ticket windows are below the tall-wall
    // threshold but fill a phone screen on the Rocket Car approach.
    if (fp.id.startsWith('gate_23rd_1933:')) fp.standoff = 2;
    // The two pay phones occupy the last outward bay on the fourth
    // arc. Let callers reach the receivers, keeping normal wall collision
    // and the extra camera clearance on the ticket side of this same arc.
    if (fp.id === 'gate_23rd_1933:4') {
      const [[x,y],[u,v]] = fp.pts.slice(4,6);
      const dx=u-x, dy=v-y;
      fp.standoffAt = (e,n) => {
        const along=(e-x)*dx+(n-y)*dy;
        return along<0 || along>dx*dx+dy*dy || (e-x)*dy-(n-y)*dx>=0;
      };
    }
    if (!fp.walls?.length) continue;
    const pts = fp.pts.concat(fp.walls.flatMap(({a,b}) => [a,b]));
    const es = pts.map(p => p[0]), ns = pts.map(p => p[1]);
    fp.bbox = {e0:Math.min(...es), e1:Math.max(...es), n0:Math.min(...ns), n1:Math.max(...ns)};
  }
  confidence?.patch(material);
  for (const material of new Set(services.flatMap(({meshes})=>meshes.map(m=>m.material)))) confidence?.patch(material);
  return { pieces, footprints, buildings, decks, services };
}
