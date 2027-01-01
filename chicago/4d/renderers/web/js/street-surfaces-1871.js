/**
 * street-surfaces-1871.js — what the 1871 streets are made of, close up (T-3685, T-3807).
 *
 * The context city's streets.glb carries one material per surface, named by the
 * generator (generators/city_1871_emit.py `surface_plan`): `1871_woodblock`
 * (Nicholson end-grain block, where the Board of Public Works' 1871 report puts it
 * and on the principal thoroughfares up to its mileage), `1871_setts` (the boulder
 * pavement of the river streets), `1871_dirt` (every other street) and `1871_plank`
 * (the raised walks and the crossings). Their UVs run along the street (u) and
 * across it from the centreline (v), one unit to two metres, so ruts, block
 * courses and boards follow the street rather than the map grid.
 *
 * Each surface gets a small painted tile, colour plus a height for relief, drawn
 * once per page from a seeded generator. Mipmapping does the distance: within a
 * few metres the tile reads as the surface itself, and past about 150 m it
 * averages to the surface's own tone, which is the cheap far surface. A phone
 * (detail `light`) paints the same tiles at half the resolution.
 *
 * T-3807 (the owner, 2026-11-27: "photo match the best you can to the surrounding
 * street"): the wood block is drawn as the specification describes it (Andreas,
 * History of Chicago vol. 2 pp. 56-57: three-inch pine blocks six inches deep, set
 * on end in rows across the street on inch-board flooring, the inch-wide cells
 * between the rows filled with gravel and tar, the worn surface holding "a coating
 * of fine gravel"; the Board's 1871 report p. 22 for the "completely worn out"
 * Clark and Lake), not as the brick-shaped setts it read as. A second, larger
 * tile (the street's "grime": 24 m along by 8 m across, lanes either side of the
 * line) is multiplied over the roadways in the shader, so the wheel-polished
 * tracks, the dung and wet of the horse paths and the worn-out patches neither
 * repeat every two metres nor cost a full-size texture.
 *
 * Round the jaunt stops (data/context/1871/detail-rings.json) this module also
 * lays, from the floors the walker already stands on and at no cost to the
 * published files: stone-flag walks with stone kerbs in front of the fine stone
 * fronts the photographs show (STONE_FLAG_FRONTAGES), stone crosswalks over the
 * paved streets, a gutter along every kerb, and here and there a stretch of walk
 * standing a step or two above its neighbours with steps up and down between
 * them, Chicago's raised grade (gradeSteps; its floors are handed back so the
 * walker climbs them). Over the block interiors round the stops (YARD_GROUND: the
 * South Division's business blocks, the North Division's river blocks and the West
 * Division's round the O'Leary place) it lays trodden yard ground, so the backs of
 * lots read as built and used ground rather than lawn; the Court House square,
 * Washington Square and the old cemetery keep their grass. T-3845 lays the Samuels
 * blocks of Lake Street east of Clark (SAMUELS_BLOCKS) over the worn wood block, in
 * their own tile. T-3870 cuts the yard ground lot by lot round the buildings standing on
 * it, lays the Water Works' ground graded and bare as C. R. Clark's photograph of about
 * 1869 shows it, and draws Lake Street west of Clark still worn out (WORN_OUT_BLOCKS).
 *
 * The walks' kerb boards and end risers, and a step at each end of a plank
 * crossing, are built here from `walk_surfaces`. `light` keeps the kerb along the
 * street and the steps, and leaves out the lot-side boards and the end risers.
 *
 * The tones, the flags, the steps and the yard ground are reconstructions
 * (L-1871-street-surfaces, L-1871-street-dress-3807, L-1871-street-dress-3845), read against period
 * photographs (LOC stereographs 1s12325, 1s12371, 1s47902; NYPL Carbutt views of
 * Lake and Clark streets), not copied from them.
 */
import * as THREE from 'three';
import { onesAttribute } from './shared-ones.js';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { resolveBases } from './scene-loader.js';
import { splitLongEdges } from './split-long-edges.js';
import { holdCutState, HOLD_CUT_MAX, HOLD_GROUND_GLSL } from './city-weather-1871.js';
import { seasonUniforms } from './season.js';
import { puddleGround } from './rain-wet.js';
import { grimeTexture as wearTile } from './weathering.js';

const PUDDLE_KINDS = new Set(['dirt', 'samuels', 'yard', 'flags']);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
const rgb = (r, g, b, k = 1) => `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;
const grey = v => { const g = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${g},${g},${g})`; };

/**
 * The order the street layers draw in, as ground decals (Kevin, 2026-11-21: "any
 * intersections of sidewalks or streets is flashy and blinks when you cross it").
 * Where two streets meet, their roadway ribbons lie one on the other at the same
 * height, and so do two walks at a corner; drawn with depth writes, the two faces
 * fought for every pixel and the junction blinked as the eye moved. As 1904's
 * roadways do (street-grid.js ROAD_RENDER_ORDER, T-3389), they now draw after every
 * opaque thing at order 0 without writing depth: overlapping faces of one layer
 * resolve by draw order, the same every frame, and each layer lies over the one
 * below — roadways (dirt, then boulders, then wood block), the gutters, the plank
 * crossings, then the raised walks, the stone flags laid over them and the raised
 * stretches. Keep anything opaque that lies under the streets below 10 (the yard
 * ground is 0.1, see DRESS_ORDER).
 */
export const STREET_DECAL_ORDER = Object.freeze({ streets: 10, crossings: 10.2, walks: 10.3 });
/**
 * T-3951 (the owner, 2026-12-01: "this dirt road animates in front of you as you walk towards
 * it", "the tracks animate as i walk up to them"): the street layers write no depth and are
 * drawn after the ground, so a ground under them that writes depth with a polygon offset (the
 * landmarks' docks and yards, the lots: factor -1) is pulled toward the eye by its slope in
 * depth, which grows with distance at a walker's grazing look; past some 20 m it came out in
 * front of the roadway, and that line went with the walker. The street layers are pulled
 * harder than any ground (factor -2), so a street that lies over a ground stays over it at
 * every distance.
 */
export const DECAL_OFFSET = Object.freeze({ factor: -2, units: -8 });
const ROADWAY_RANK = Object.freeze({ dirt: 0, setts: 0.01, woodblock: 0.02 });
/**
 * `yard` draws first of all the dress, after the terrain (order 0) and BEFORE the landmarks'
 * working ground (landmarks.js GROUND_RENDER_ORDER, 0.2): the North Division box runs over the
 * docks' ground by the river, 3 mm under it, and drawn after it (it was 9.5) the yard's stronger
 * pull won past some 20 m and lost nearer, so the line between them walked with the walker and
 * the square flashed (the owner, 2026-12-04). Writing no depth, the yard is drawn over by any
 * ground laid after it, and still lies over the terrain it is laid on.
 */
const DRESS_ORDER = Object.freeze({ yard: 0.1, samuels: 10.05, worn: 10.06, gutters: 10.1, flags: 10.31, raised: 10.32, raisedFlags: 10.33 });

/**
 * How much of a winter's snow each 1871 ground layer keeps: season.js chiSeason's `kind`
 * (1 lawn and lot, about 0.5 an alley, 0.3 a travelled roadway, 0.15 a swept walk). T-3856:
 * the shared default gave every layer whose mesh name lacks "street" a lawn's full cover, so
 * in winter the plank walks, crossings and bridge decks drew as one flat untrodden white and
 * the boards went; the roadways took 0.3, whose trodden grey is the grey of the setts and the
 * wood block themselves, so the paved streets looked bare in the snow. Here the roadways and
 * the bridge decks keep packed snow and slush worn through in the ruts (0.5), the plank walks
 * and crossings a lighter trodden crust with the boards showing through it (0.6), and the
 * stone flags before the finer fronts are shovelled nearly clean (0.18). A viewing choice
 * under L-season-view-2481; no record of any one winter day stands behind it.
 */
export const SNOW_KIND = Object.freeze({
  streets: 0.5, gutters: 0.5, walks: 0.6, crossings: 0.6, raised_walks: 0.6, flags: 0.18,
  kerbstones: 0.18, bridges: 0.5, quays: 0.5, rail_bed: 0.6, saturday_fire_clearance: 0.6, yard_ground: 1,
});
/** The snow `kind` for one infrastructure mesh, by its layers (the least of them, since a
 *  material shared by two layers is patched once); null for a mesh that is not ground. */
export function snowKind(mesh) {
  const kinds = (mesh?.userData?.layers ?? []).map(l => SNOW_KIND[l]).filter(Number.isFinite);
  return kinds.length ? Math.min(...kinds) : null;
}

/** Metres one tile covers (square), its roughness and relief. */
export const SURFACES = Object.freeze({
  woodblock: { metres: 2, roughness: 0.9, bump: 0.03 },
  samuels: { metres: 2, roughness: 0.9, bump: 0.025 },
  dirt: { metres: 16, roughness: 1, bump: 0.05 },
  setts: { metres: 2, roughness: 0.88, bump: 0.07 },
  plank: { metres: 2.4, roughness: 0.94, bump: 0.025 },
  kerb: { metres: 2, roughness: 0.95, bump: 0.02 },
  flags: { metres: 2.4, roughness: 0.93, bump: 0.025 },
  yard: { metres: 8, roughness: 1, bump: 0.04 },
});

/** The grime tile multiplied over the roadways: metres along and across (centred on the line). */
export const GRIME = Object.freeze({ along: 24, across: 8 });

/**
 * The fine stone fronts the photographs show, whose walks were stone flags with a
 * stone kerb (every other walk round the stops stays plank, "nearly all of pine",
 * Andreas vol. 2 p. 58). Each names its street (the walk ids' prefix) and a box in
 * local east/north metres that holds the centre of the walk on the side meant.
 */
export const STONE_FLAG_FRONTAGES = Object.freeze([
  { id: 'lake_wells_to_state', street: 'lake_street', e: [333, 832], n: [-127, -99],
    basis: 'Lake Street business blocks, both sides: NYPL Carbutt no. 70 "Lake street, East from Clark" (nypl_carbutt_lake_street_east_from_clark_stereo) shows pale paved walks and a pale crosswalk before the stone fronts' },
  { id: 'washington_crosbys', street: 'washington_street', e: [703, 905], n: [-389, -382],
    basis: "Crosby's Opera House front, Washington Street north side: loc_stereo_1s47902_crosbys_opera_house shows a broad jointed stone walk with a stone kerb" },
  { id: 'randolph_sherman_house', street: 'randolph_street', e: [457, 581], n: [-246, -240],
    basis: 'The Sherman House, Randolph Street front: loc_stereo_1s12371_sherman_house' },
  { id: 'clark_sherman_house', street: 'clark_street', e: [565, 573], n: [-253, -113],
    basis: 'The Sherman House, Clark Street front: loc_stereo_1s12371_sherman_house' },
  { id: 'court_house_square_clark', street: 'clark_street', e: [565, 573], n: [-394, -253],
    basis: 'The Court House square walks: loc_stereo_1s12325_court_house shows a flagged walk, stone kerb and stone crosswalk at the corner' },
  { id: 'court_house_square_randolph', street: 'randolph_street', e: [457, 581], n: [-266, -260], basis: 'as court_house_square_clark' },
  { id: 'court_house_square_washington', street: 'washington_street', e: [457, 581], n: [-389, -382], basis: 'as court_house_square_clark' },
  { id: 'court_house_square_lasalle', street: 'lasalle_street', e: [462, 468], n: [-394, -253], basis: 'as court_house_square_clark' },
  { id: 'chamber_of_commerce', street: 'washington_street', e: [457, 520], n: [-405, -399],
    basis: 'The Chamber of Commerce, Washington Street front: nypl_carbutt_140_chamber_of_commerce' },
  { id: 'chamber_of_commerce_lasalle', street: 'lasalle_street', e: [462, 468], n: [-464, -394], basis: 'as chamber_of_commerce' },
  { id: 'state_randolph_to_madison', street: 'state_street', e: [818, 846], n: [-530, -253],
    basis: "State Street's marble fronts, Field, Leiter & Co. at Washington: andreas_1885_v2 (the Field and Leiter plate, p. 563) and nypl_carbutt_booksellers_row_state_street_stereo" },
  { id: 'madison_tribune', street: 'madison_street', e: [703, 832], n: [-543, -537],
    basis: 'The Tribune building, Madison Street front: andreas_1885_v2 (the Tribune plate, p. 492) draws a broad stone walk and crossing' },
  { id: 'dearborn_tribune', street: 'dearborn_street', e: [710, 717], n: [-610, -530], basis: 'as madison_tribune' },
]);

/**
 * The block interiors round the stops where the backs of lots were yards and sheds,
 * not lawn: boxes in local east/north metres, each kept clear of the river, less the
 * lawns that were lawns. T-3807 laid the South Division's business blocks; T-3845
 * carries the ground west to the river and south past Parmelee's stables, over the
 * North Division's river blocks round the Clark and State Street bridges and up State
 * to Kinzie, and over the West Division's working blocks round the O'Leary place and
 * St. Paul's. The Court House square keeps its grass; Washington Square (before the
 * Ogden house) and the old cemetery lie outside every box and keep theirs. T-3870 cuts
 * the boxes lot by lot (YARD_LOT_CELL_M) and lays the Water Works' ground bare (WORKS_GROUND).
 */
/** The longest yard-ground edge, metres: see the yard below (Kevin 2026-12-10). */
export const YARD_EDGE_MAX_M = 64;
export const YARD_GROUND = Object.freeze([
  { id: 'south_division', e: [100, 1108], n: [-1100, -14],
    basis: "the business blocks from the South Branch to Michigan Avenue, the river to Van Buren: the cupola view of about 1858 (from-court-house-cupola-c1858, a visual reference only) shows the backs of lots as bare yards and sheds" },
  // T-4627: the owner's walk (2026-12-24, finding 71-07) stood inside a block on Wabash Avenue south
  // of Van Buren and found mown lawn: the district's stores run on to about Harrison Street, and the
  // box stopped at Van Buren. The same ground carried south to the district's edge, short of the
  // avenue houses' gardens east of Wabash's east side.
  { id: 'south_of_van_buren', e: [100, 1000], n: [-1300, -1100],
    basis: "the business blocks from Van Buren Street south to the district's edge about Harrison Street, as south_division: the Sanborn sheets of 1868-9 (sanborn_1868_9_chicago_insurance_map, sheets 15 and 17 as traced in data/traces/sanborn_1868_9) draw 298 outbuildings under 40 m2 behind these blocks' fronts, and no garden ground" },
  { id: 'north_river_blocks', e: [370, 845], n: [120, 420], basis: 'the North Division river blocks, Kinzie Street and the warehouses: reconstructed from the South Division ground' },
  { id: 'north_east_of_state', e: [845, 1000], n: [250, 420], basis: 'as north_river_blocks, clear of the river bend' },
  { id: 'west_division', e: [-520, -80], n: [-2170, -1360],
    basis: "the West Division's working blocks round the O'Leary place and St. Paul's: \"thickly studded with one-story frame dwellings, cow-stables, pig-sties, corn-cribs, sheds innumerable\" (colbert_chamberlin_1871_chicago_great_conflagration pp. 226-227)" },
]);
/** Lawns inside a yard box that keep their grass. */
export const YARD_KEEP = Object.freeze([
  { id: 'court_house_square', e: [467, 567], n: [-384, -265], basis: "the square's lawn inside its four walks (loc_stereo_1s12325_court_house)" },
  { id: 'dearborn_park', e: [1047, 1108], n: [-383, -267],
    basis: 'T-3984: the public square on Michigan Avenue between Randolph and Washington, "Dearborn Park, bet. Randolph and Washington, Michigan av. and Dearborn pl." (edwards_chicago_directory_1871); open ground on Ruger\'s view of 1868 (ruger_1868_chicago_panorama)' },
]);

/**
 * T-3870: the yard ground lot by lot. The ground inside each YARD_GROUND box is cut
 * at runtime into cells of YARD_LOT_CELL_M (the light tier's coarser), the streets and
 * their walks masked out, and each cell given to the nearest building within
 * YARD_LOT_REACH_M of it within its block: each building's lot runs back from it to
 * its neighbours' and to the alley. A lot takes a tone and a ground of its own
 * (trodden earth, cinders and ash, sand and gravel, a weedy patch), and a board fence
 * line where it meets its neighbour's lot or the street. The lot lines are
 * reconstructed (L-1871-yard-lots-3870); Chicago's lots were fenced in board (the
 * cupola view of about 1858 and the LOC stereographs of the business streets).
 */
export const YARD_LOT_CELL_M = Object.freeze({ full: 2, balanced: 2, light: 3 });
export const YARD_LOT_REACH_M = 45;

/**
 * T-3870: the Water Works' ground. C. R. Clark's photograph of the works and the tower
 * from Chicago Avenue (Newberry Library, about 1869; newberry_clark_c1869_water_works)
 * shows the ground before them graded bare, not grassed: flat made ground behind a
 * stone kerb, dressed stone blocks lying at the kerb, steps up to the doors, a hydrant
 * and a few young trees; Greene's stereographs after the fire (loc_stereo_1s12374,
 * 1s12375) show the same bare yard inside the railing. The two grounds (the
 * landmark records water_tower_grounds_1871 and pumping_works_grounds_1871) are laid
 * as that graded ground, a flag walk from each gate to the doors, and the stone blocks
 * where the photograph shows them, at the corners by the kerb. The walks' lines and
 * the blocks' places are reconstructed (L-1871-water-works-ground-3870).
 */
export const WORKS_GROUND = Object.freeze({
  grounds: [
    { id: 'water_tower_grounds_1871', polygon: [[1096, 1115.6], [1137, 1115.6], [1138.9, 1129], [1144.3, 1185.6], [1096, 1185.6]] },
    { id: 'pumping_works_grounds_1871', polygon: [[1157.2, 1115.6], [1250, 1115.6], [1250, 1186.5], [1164.5, 1186.5], [1159.1, 1129]] },
  ],
  // T-4476. The photographs show approaches, not their courses. Keep the inferred
  // south run to the tower's south door. Take the west gate to its west steps
  // (7 × 0.32 m) and the works' shared path to the pavilion, using the 1871
  // sidecars' bearings. See docs/RESEARCH/grounds-1871/README.md.
  walks: [
    { width: 1.8, line: [[1116, 1116.1], [1116, 1127], [1132.8, 1139], [1132.88, 1148.36]] },
    { width: 1.5, line: [[1096.5, 1150.6], [1111, 1150.6], [1121, 1154.8], [1124.06, 1154.8]] },
    { width: 1.8, line: [[1197.6, 1116.1], [1197.6, 1124], [1181, 1140], [1181, 1165], [1189.1, 1164.85]] },
    { width: 1.5, line: [[1160.6, 1136.2], [1181, 1140]] },
    { width: 1.5, line: [[1163.4, 1161.2], [1181, 1161.2]] },
  ],
  // dressed blocks lying inside the kerb: [e, n, length, breadth, height, bearing°]
  stones: [
    [1135.2, 1117.4, 1.4, 0.7, 0.55, 0], [1133.4, 1118.6, 1.1, 0.6, 0.45, 12], [1099.2, 1117.6, 1.3, 0.7, 0.5, 90],
    [1160.8, 1118.2, 1.4, 0.7, 0.55, 80], [1162.6, 1117.3, 1.0, 0.6, 0.45, 0], [1212.4, 1117.4, 1.5, 0.75, 0.55, 0],
    [1214.6, 1118.0, 1.0, 0.6, 0.5, 30], [1246.4, 1118.1, 1.3, 0.7, 0.55, 90],
  ],
});

/**
 * The Samuels blocks: Lake Street from Clark Street to Wabash Avenue, laid 1870-71 by
 * "The Samuels Ironizing Process", the cells rammed with Joliet gravel and no tar
 * (chicago_public_works_1871 pp. 22-23; andreas_1885_v2 p. 58's record of street
 * improvements: "Lake Street — Clark Street to Wabash Avenue, wooden block pavement,
 * 1870"). The roadway ribbons of the street whose midpoints lie in the box are drawn
 * over with their own tile, a season's wear rather than nine years'.
 */
export const SAMUELS_BLOCKS = Object.freeze([
  { id: 'lake_clark_to_wabash', street: 'lake_street', e: [577.9, 967.7], n: [-125, -100] },
]);

/**
 * T-3870: Lake Street from Clark Street west to the river, still the worn-out block of
 * 1862 on 8 October 1871. Andreas (vol. 2 p. 58) records the stretch as laid "the
 * same, 1871", but the Board's report to 31 March 1871 (chicago_public_works_1871
 * p. 22) found it "completely worn out in many places" and asked that it "be renewed
 * at once", and the Board's estimates of April 1871 in the Council's proceedings
 * (chicago_common_council_proceedings_1870_71, the Board's list of improvements
 * "proposed by the Board ... but not yet submitted to Council") still carry
 * "Repaving Lake street, whole length not repaved"; no order or assessment for it
 * passed the Council before the fire, where Clark Street's repaving assessment was
 * confirmed on 4 September 1871. Round the stops its roadway is drawn holed where the
 * blocks have worn out, the holes filled with muck, and here and there a patch of new
 * blocks where the Board's men had mended it (the report's "usual amount of
 * repairing"). Where the holes and patches lie is reconstructed (L-1871-lake-worn-3870).
 */
export const WORN_OUT_BLOCKS = Object.freeze([
  { id: 'lake_river_to_clark', street: 'lake_street', e: [12.3, 577.9], n: [-125, -100], holes: 1 / 6, mends: 1 / 40 },
]);

const RISER_M = 0.17, TREAD_M = 0.32;

// T-4849. Each worn Nicholson block has two shoulders running back from
// a chipped edge to a flat crown. Use the same profile for colour and
// relief, including the wrapped copy of a block. Wear is reconstructed
// under L-1871-street-dress-3845. The newer Samuels work stays square.
function pineShoulder(R, w, length) {
  const left = [], right = [];
  const n = Math.max(1, Math.ceil(4 * length / w));
  const damage = 0.2 + 0.8 * R(), breadth = w * damage * 0.18;
  const losses = () => {
    const chip = R();
    return damage * w * (chip < 0.09 ? 0.06 + 0.10 * R() : R() * 0.05);
  };
  for (let j = 0; j <= n; j++) {
    const corner = j === 0 || j === n ? w * damage * 0.09 : 0;
    left.push(losses() + corner);
    right.push(losses() + corner);
  }
  return (ctx, x, y, inset) => {
    const b = inset * breadth;
    const step = (length - 2 * b) / n;
    ctx.beginPath();
    ctx.moveTo(x + left[0] + b, y + b);
    for (let i = 1; i <= n; ++i) ctx.lineTo(x + left[i] + b, y + b + i * step);
    for (let i = n; i >= 0; --i) ctx.lineTo(x + w - right[i] - b, y + b + i * step);
    ctx.closePath();
  };
}

/** Paint one surface: { color, height } canvases of px × px, covering SURFACES[kind].metres. */
export function paintSurface(kind, px = 512, doc = globalThis.document) {
  const color = doc.createElement('canvas'), height = doc.createElement('canvas');
  color.width = color.height = height.width = height.height = px;
  const c = color.getContext('2d'), h = height.getContext('2d');
  const R = rng(kind.length * 7919 + kind.charCodeAt(0) * 31);
  const s = px / SURFACES[kind].metres; // pixels per metre
  const area = (px / 512) ** 2;          // counts scale with the tile's pixels
  const blots = (ctx, n, size, tone, alpha) => {
    for (let i = 0; i < n; i++) {
      const x = R() * px, y = R() * px, r = size * (0.4 + R());
      ctx.fillStyle = typeof tone === 'function' ? tone() : tone; ctx.globalAlpha = alpha * (0.4 + R() * 0.6);
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.5 + R()), R() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  h.fillStyle = grey(128); h.fillRect(0, 0, px, px);
  // Every mark that crosses an edge is drawn again on the far side, so the tile repeats without a seam.
  const wrapped = (x, y, r, draw) => {
    for (const dx of [0, -px, px]) for (const dy of [0, -px, px]) {
      if (x + dx + r < 0 || x + dx - r > px || y + dy + r < 0 || y + dy - r > px) continue;
      draw(x + dx, y + dy);
    }
  };
  const blotsWrapped = (ctx, n, size, tone, alpha, stretch = 1) => {
    for (let i = 0; i < n; i++) {
      const x = R() * px, y = R() * px, r = size * (0.4 + R()), t = typeof tone === 'function' ? tone() : tone;
      const a = alpha * (0.4 + R() * 0.6), ry = r * (0.5 + R() * 0.5) / stretch, rot = (R() - 0.5) * 0.4;
      wrapped(x, y, r, (X, Y) => { ctx.fillStyle = t; ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(X, Y, r, ry, rot, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.globalAlpha = 1;
  };
  if (kind === 'woodblock' || kind === 'samuels') {
    // Nicholson pavement: rows of three-inch pine blocks set on end ACROSS the street
    // (x runs along it), each row a course 0.1 m wide of which the inch-wide cell
    // between rows is filled (Andreas vol. 2 pp. 56-57); the blocks in a row 6 to 12
    // inches long, butted close. T-3845: drawn so it reads as wood and not as stone
    // setts in shade at mid-distance, as the Court House stereograph (1s12325) shows
    // it: flat tops in long straight rows across the street, a continuous dark joint
    // between every row, warm brown end grain with its rings. `samuels` is Lake Street
    // east of Clark, laid 1870-71 by the Samuels process (the Board's 1871 report p. 22:
    // the cells "filled and well rammed with Joliet gravel. No tar ... is used"): one
    // season's wear, square arrises, and the joints the pale buff of the limestone gravel.
    const fresh = kind === 'samuels';
    const wear = rng(4849); // Independent of the course layout and colour draws.
    // The old blocks' cells: Andreas's gravel and tar, worn down with the street's dust and grit
    // trodden into them. A near-black here (66, 57, 47) ruled Lake Street with even dark lines
    // from kerb to kerb (Kevin's pictures of 2026-12-25).
    const joint = fresh ? [136, 126, 104] : [92, 78, 61];
    c.fillStyle = rgb(...joint); c.fillRect(0, 0, px, px);
    h.fillStyle = grey(fresh ? 120 : 40); h.fillRect(0, 0, px, px);
    if (fresh) blotsWrapped(c, Math.round(7000 * area), 0.007 * s, () => R() < 0.5 ? rgb(170, 158, 130) : rgb(112, 102, 84), 0.5); // the rammed gravel
    else blotsWrapped(c, Math.round(4000 * area), 0.006 * s, () => R() < 0.45 ? rgb(132, 122, 104) : rgb(30, 26, 21), 0.5); // gravel in the tar
    const courses = Math.round(SURFACES.woodblock.metres / 0.1), course = px / courses, cell = course * (fresh ? 0.2 : 0.24);
    // weathered pine end grain, warm brown; the Samuels blocks a season old and more even
    const pine = fresh ? [[174, 132, 88], [168, 128, 86], [180, 138, 92], [162, 124, 84]]
      : [[172, 126, 82], [164, 120, 78], [178, 132, 86], [156, 116, 78], [168, 128, 86], [150, 110, 72]];
    const spread = fresh ? 0.08 : 0.14;
    for (let k = 0; k < courses; k++) {
      const x = k * course + cell / 2, w = course - cell, lens = [];
      let total = 0;
      while (total < px) { const l = (0.15 + R() * 0.15) * s; lens.push(l); total += l; }
      const scale = px / total; let y = R() * 0.3 * s; // blocks fill the course exactly, then wrap
      const rowTone = 1 - spread / 2 + R() * spread * 0.5; // a row was laid from one lot of blocks
      for (const l0 of lens) {
        const l = l0 * scale, [pr, pg, pb] = pine[Math.floor(R() * pine.length)], tone = rowTone * (1 - spread / 4 + R() * spread / 2);
        const butt = Math.max(1, px / 420);
        // the pith of the log the block was cut from: mostly off the block, so the rings cross it as arcs
        const ringX = x + w * (R() * 2.4 - 0.7), ringY = y + l * (R() * 1.6 - 0.3), pitch = Math.max(2.2, (0.006 + R() * 0.004) * s);
        const hi = fresh ? 200 : 170 + R() * 30, crack = R() < (fresh ? 0.12 : 0.4);
        // decided once per block, so its copy drawn across the tile's edge matches it
        const top = y + butt, bot = y + l;
        const near = Math.hypot(Math.max(x - ringX, 0, ringX - x - w), Math.max(top - ringY, 0, ringY - bot));
        const reach = Math.hypot(Math.max(Math.abs(ringX - x), Math.abs(ringX - x - w)), Math.max(Math.abs(ringY - top), Math.abs(ringY - bot)));
        const rings = [];
        for (let r = near + pitch * R(); r < reach; r += pitch * (0.8 + R() * 0.4)) if (r >= 0.5) rings.push([r, 0.34 + R() * 0.14]);
        const check = crack ? [x + w * (0.3 + R() * 0.4), butt + (l - butt) * (0.3 + R() * 0.4), x + w * R(), R() < 0.5 ? butt : l] : null;
        const shoulder = fresh ? null : pineShoulder(wear, w, l - butt);
        for (const Y of [y, y - px]) {
          if (Y + l < 0 || Y >= px) continue;
          c.save();
          if (fresh) {
            c.fillStyle = rgb(pr, pg, pb, tone); c.fillRect(x, Y, w, l);
            c.fillStyle = rgb(96, 74, 52); c.globalAlpha = 0.5; c.fillRect(x, Y, w, butt);
            c.beginPath(); c.rect(x, Y + butt, w, l - butt); c.clip();
            h.fillStyle = grey(hi - 10); h.fillRect(x, Y + butt, w, l - butt);
            h.fillStyle = grey(hi); h.fillRect(x + w * 0.06, Y + butt + l * 0.06, w * 0.88, (l - butt) * 0.88);
          } else {
            // Dark crushed edges, pale rubbed shoulders and an exposed end-grain face.
            shoulder(c, x, Y + butt, 0);
            c.fillStyle = rgb(121, 97, 74, tone); c.fill(); c.clip();
            shoulder(h, x, Y + butt, 0); h.fillStyle = grey(hi - 69); h.fill(); h.save(); h.clip();
            shoulder(c, x, Y + butt, 0.46); c.fillStyle = rgb(pr - 7, pg + 5, pb + 12, tone); c.fill();
            shoulder(h, x, Y + butt, 0.46); h.fillStyle = grey(hi - 26); h.fill();
            shoulder(c, x, Y + butt, 1); c.fillStyle = rgb(pr + 9, pg + 16, pb + 22, tone); c.fill();
            shoulder(h, x, Y + butt, 1); h.fillStyle = grey(hi); h.fill();
          }
          // the annual rings, only those that cross the block: latewood darker, a couple of millimetres apart
          c.strokeStyle = rgb(pr - 46, pg - 40, pb - 30, tone); c.lineWidth = Math.max(1, pitch * 0.4);
          const ry = ringY + (Y - y);
          for (const [r, a] of rings) { c.globalAlpha = fresh ? a : 1.44 * a; c.beginPath(); c.arc(ringX, ry, r, 0, Math.PI * 2); c.stroke(); }
          if (check) { // a check opened along the rays, from the pith outward
            // The split in the weathered piece shows as a groove in the end grain.
            const sx = check[0], sy = Y + check[1], ex = check[2], ey = Y + check[3];
            const mx = (sx + ex) / 2 + w * 0.058, my = (sy + ey) / 2;
            c.globalAlpha = fresh ? 0.4 : 0.64; c.strokeStyle = rgb(40, 30, 22);
            c.lineWidth = fresh ? Math.max(1, px / 700) : Math.max(1, w * 0.064);
            c.beginPath(); c.moveTo(sx, sy);
            if (!fresh) c.lineTo(mx, my);
            c.lineTo(ex, ey); c.stroke();
            if (!fresh) {
              h.strokeStyle = grey(78); h.lineWidth = c.lineWidth; h.beginPath();
              h.moveTo(sx, sy); h.lineTo(mx, my); h.lineTo(ex, ey); h.stroke();
            }
          }
          c.restore();
          if (!fresh) h.restore();
        }
        y += l;
      }
    }
    if (fresh) {
      blotsWrapped(c, Math.round(1400 * area), 0.008 * s, rgb(176, 164, 136), 0.3); // gravel dust swept over the new blocks
    } else {
      // the cells silted up with dust and grit in lengths, level with the worn tops, so no joint
      // runs unbroken down the tile; each length is drawn twice, for the tile's edge
      for (let k = 0; k < courses; k++) {
        for (let y = R() * 0.3 * s; y < px;) {
          const l = (0.12 + R() * 0.5) * s, a = 0.3 + R() * 0.45, tone = 0.88 + R() * 0.2;
          for (const Y of [y, y - px]) {
            c.fillStyle = rgb(140, 116, 86, tone); c.globalAlpha = a; c.fillRect(k * course - cell / 2, Y, cell, l);
            if (k === 0) c.fillRect(px - cell / 2, Y, cell, l);
            h.fillStyle = grey(120); h.globalAlpha = a; h.fillRect(k * course - cell / 2, Y, cell, l);
            if (k === 0) h.fillRect(px - cell / 2, Y, cell, l);
          }
          y += l + R() * 0.35 * s;
        }
      }
      // Grit embeds in the fibres. Dark and pale grains share the relief.
      for (let i = 0; i < 1550 * area; ++i) {
        const x = wear() * px, y = wear() * px, r = (0.002 + 0.005 * wear()) * s;
        c.fillStyle = wear() < 0.42 ? rgb(68, 57, 46) : rgb(196, 179, 144);
        h.fillStyle = grey(202);
        wrapped(x, y, r, (X, Y) => {
          for (const ctx of [c, h]) {
            ctx.globalAlpha = 0.46; ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.73, x / s, 0, Math.PI * 2); ctx.fill();
          }
        });
      }
      c.globalAlpha = h.globalAlpha = 1;
    }
  } else if (kind === 'dirt') {
    // Packed earth; across (y) the tile spans 16 m centred on the street's line.
    // T-4138 (the owner's 1871 walk, 2026-12-11: Dearborn, LaSalle and Van Buren "read as a
    // smooth grey road surface with soft, paired ruts like car tyres"): the earth is the yellow
    // clay and sand of a dry October (the summer of 1871 was a drought, T-4117), warm enough
    // that it still reads brown in a building's blue shade, where the old tone (118, 98, 70)
    // came out a cool grey; the ruts are iron tyres, narrow and many, a bundle of grooves a few
    // centimetres wide down each wheel line rather than two soft curving bands; the middle of
    // each lane, where the horses walk, is churned by hooves and dunged; dried puddle stains and
    // pale dust towards the kerbs. ICHi-050225 (Dearborn north from Madison) is the target look.
    c.fillStyle = rgb(204, 146, 94); c.fillRect(0, 0, px, px);
    blotsWrapped(c, Math.round(5000 * area), 0.05 * s, () => rgb(188 + R() * 40, 132 + R() * 32, 84 + R() * 26), 0.3); // the earth's grain
    blotsWrapped(c, 30, 1.4 * s, () => R() < 0.5 ? rgb(212, 178, 128) : rgb(170, 128, 84), 0.16, 3); // dust and darker clay, long with the street
    blotsWrapped(c, 14, 0.9 * s, rgb(138, 102, 66), 0.16, 2.4); // dried puddle stains, smooth and dark
    const mid = px / 2;
    // Pale dust drifts along the kerbs, where nothing wheels: 5.8 m out and beyond.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 70; i++) {
        const x = R() * px, y = mid + side * (5.8 + R() * 2.2) * s, r = (0.3 + R() * 0.9) * s;
        wrapped(x, y, r * 2.5, (X, Y) => { c.globalAlpha = 0.14; c.fillStyle = rgb(218, 188, 140); c.beginPath(); c.ellipse(X, Y, r * 2.5, r * 0.6, 0, 0, Math.PI * 2); c.fill(); });
      }
      c.globalAlpha = 1;
    }
    // Two lanes each way, a wagon's wheels 1.52 m apart (a five-foot track) about each lane's line.
    const lanes = [-4.4, -1.55, 1.55, 4.4];
    for (const lane of lanes) {
      // The lane's middle: hoof-churned, darker and broken, pocked with the prints of shod hooves.
      for (let i = 0; i < Math.round(700 * Math.sqrt(area)); i++) {
        const x = R() * px, y = mid + (lane + (R() - 0.5) * 0.95) * s, r = (0.04 + R() * 0.07) * s;
        const dark = R() < 0.6;
        wrapped(x, y, r, (X, Y) => {
          c.globalAlpha = dark ? 0.3 : 0.22; c.fillStyle = dark ? rgb(122, 90, 58) : rgb(206, 170, 120);
          c.beginPath(); c.ellipse(X, Y, r, r * 0.75, R() * Math.PI, 0, Math.PI * 2); c.fill();
          h.globalAlpha = 0.6; h.fillStyle = dark ? grey(84) : grey(160);
          h.beginPath(); h.ellipse(X, Y, r, r * 0.75, 0, 0, Math.PI * 2); h.fill(); h.globalAlpha = 1;
        });
      }
      c.globalAlpha = 1;
      // Iron tyres: each wheel line a bundle of narrow grooves, nearly straight, a few cm apart.
      for (const wheel of [-0.76, 0.76]) {
        const grooves = 5 + Math.floor(R() * 4);
        for (let g = 0; g < grooves; g++) {
          const y0 = mid + (lane + wheel + (R() - 0.5) * 0.3) * s, phase = R() * Math.PI * 2, amp = (0.015 + R() * 0.04) * s;
          const w = Math.max(1, (0.025 + R() * 0.03) * s), a0 = 0.14 + R() * 0.2, deep = R() < 0.4;
          const k1 = 2 + Math.floor(R() * 3), k2 = 5 + Math.floor(R() * 4), p1 = R() * 6.3, p2 = R() * 6.3;
          for (let x = 0; x < px; x += 2) {
            const u = (x / px) * Math.PI * 2;
            const wob = Math.sin(u + phase) * amp + Math.sin(u * 3 + p2) * amp * 0.3; // whole waves: seamless along
            // a groove comes and goes: wheels wander, and the next one fills what the last cut
            const a = a0 * Math.max(0, Math.min(1, 0.45 + 0.7 * Math.sin(u * k1 + p1) * Math.sin(u * k2 + p2) + 0.25 * Math.sin(u * 11 + phase)));
            if (a < 0.02) continue;
            c.globalAlpha = a; c.fillStyle = deep ? rgb(104, 76, 48) : rgb(132, 100, 66); c.fillRect(x, y0 + wob - w / 2, 2, w);
            c.globalAlpha = a * 0.6; c.fillStyle = rgb(214, 182, 134); c.fillRect(x, y0 + wob + w / 2, 2, Math.max(1, w * 0.5)); // the polished lip
            h.fillStyle = grey(deep ? 64 : 96); h.fillRect(x, y0 + wob - w / 2, 2, w);
          }
        }
      }
      c.globalAlpha = 1;
    }
    blotsWrapped(h, Math.round(1600 * area), 0.06 * s, () => grey(100 + R() * 70), 0.5);
    // T-3807: dung down the middle of each lane and wet where it lay; T-4138 droppings in clusters
    // of balls, some fresh and dark, most dried pale and broken by wheels.
    for (const lane of lanes) {
      for (let i = 0; i < 26; i++) {
        const x = R() * px, y = mid + (lane + (R() - 0.5) * 0.8) * s, fresh = R() < 0.35, n = 3 + Math.floor(R() * 5);
        wrapped(x, y, 0.5 * s, (X, Y) => {
          c.globalAlpha = 0.18; c.fillStyle = rgb(110, 84, 50); // the stain under it
          c.beginPath(); c.ellipse(X, Y, 0.28 * s, 0.18 * s, R(), 0, Math.PI * 2); c.fill();
          for (let k = 0; k < n; k++) {
            const bx = X + (R() - 0.5) * 0.3 * s, by = Y + (R() - 0.5) * 0.2 * s, r = (0.025 + R() * 0.02) * s;
            c.globalAlpha = fresh ? 0.75 : 0.5; c.fillStyle = fresh ? rgb(70, 54, 28) : rgb(124, 104, 66);
            c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.fill();
            h.fillStyle = grey(190); h.beginPath(); h.arc(bx, by, r, 0, Math.PI * 2); h.fill();
          }
        });
      }
      c.globalAlpha = 1;
    }
  } else if (kind === 'setts') {
    // Boulder pavement: rounded field stones of mixed sizes and colours set close in
    // sand, the joints full of dirt and muck rather than open ("soft and marly
    // stone" among them, Andreas vol. 2 p. 56).
    c.fillStyle = rgb(84, 72, 56); c.fillRect(0, 0, px, px);
    h.fillStyle = grey(50); h.fillRect(0, 0, px, px);
    const stones = [[118, 114, 106], [132, 122, 104], [104, 100, 96], [126, 110, 92], [140, 134, 122], [98, 92, 84]];
    const n = Math.round(SURFACES[kind].metres / 0.16), step = px / n;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const x = (col + (row % 2) * 0.5 + (R() - 0.5) * 0.35) * step, y = (row + (R() - 0.5) * 0.35) * step;
        const r = step * (0.36 + R() * 0.2), k = 0.78 + R() * 0.35, [sr, sg, sb] = stones[Math.floor(R() * stones.length)];
        const rx = r * (0.8 + R() * 0.3), ry = r * (0.75 + R() * 0.3), rot = R() * Math.PI;
        wrapped(x, y, r * 1.3, (X, Y) => {
          c.fillStyle = rgb(sr, sg, sb, k); c.beginPath(); c.ellipse(X, Y, rx, ry, rot, 0, Math.PI * 2); c.fill();
          c.fillStyle = rgb(sr + 34, sg + 32, sb + 30, k); c.globalAlpha = 0.35; // the worn top
          c.beginPath(); c.ellipse(X - rx * 0.15, Y - ry * 0.15, rx * 0.5, ry * 0.45, rot, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
          const g = h.createRadialGradient(X, Y, 0, X, Y, r);
          g.addColorStop(0, grey(225)); g.addColorStop(0.7, grey(165)); g.addColorStop(1, grey(60));
          h.fillStyle = g; h.beginPath(); h.ellipse(X, Y, rx, ry, rot, 0, Math.PI * 2); h.fill();
        });
      }
    }
    blotsWrapped(c, Math.round(400 * area), 0.05 * s, rgb(88, 74, 54), 0.3); // sand and muck over the stones
  } else if (kind === 'plank') {
    // Boards laid across the walk: their long side runs across (y), joints along (x).
    const board = 0.24 * s;
    for (let x = 0; x < px; x += board) {
      const k = 0.78 + R() * 0.35;
      c.fillStyle = rgb(132, 110, 82, k); c.fillRect(x, 0, board, px);
      c.strokeStyle = rgb(88, 74, 58, k); c.globalAlpha = 0.25; c.lineWidth = 1;
      for (let g = 0; g < 7; g++) {
        const gx = x + R() * board;
        c.beginPath(); c.moveTo(gx, 0); c.bezierCurveTo(gx + 2, px / 3, gx - 2, px * 2 / 3, gx + 1, px); c.stroke();
      }
      c.globalAlpha = 1;
      c.fillStyle = rgb(40, 33, 26); c.fillRect(x, 0, Math.max(1, px / 340), px); // the gap between boards
      h.fillStyle = grey(40); h.fillRect(x, 0, Math.max(1, px / 300), px);
      c.fillStyle = rgb(50, 44, 38);
      for (const ny of [0.15, 0.85]) { c.fillRect(x + board * 0.3, px * ny, 2, 2); c.fillRect(x + board * 0.7, px * ny, 2, 2); }
    }
    blots(c, 300, 0.05 * s, rgb(96, 84, 66), 0.2);
  } else if (kind === 'flags') {
    // Stone flags of the buff-grey Lemont and Joliet limestone the fronts are built of, laid in
    // courses along the walk (x). T-4179 (the critic, 2026-12-12: "flagstone sidewalks too large
    // and too clean"): a course is 0.55 to 1.0 m along and cut across into slabs of 0.5 to 1.1 m, so
    // a walk is many stones, not a few slabs; each stone its own tone, a little hollowed and
    // polished where the feet go, its arrises chipped and dark; the joints wide with dirt; the
    // whole trodden with the street's mud, spat tobacco and the wet a sweeping leaves.
    c.fillStyle = rgb(62, 56, 46); c.fillRect(0, 0, px, px);
    h.fillStyle = grey(40); h.fillRect(0, 0, px, px);
    // Recessed, dirt-filled joints catch a few flat seedlings. Use an
    // independent stream so the flag sizes and chips never move.
    const seams = [], pioneer = rng(187142);
    const joint = Math.max(1.5, 0.014 * s);
    let x = 0; const lens = []; let total = 0;
    while (total < px) { const l = (0.55 + R() * 0.45) * s; lens.push(l); total += l; }
    const scale = px / total;
    for (const l0 of lens) {
      const l = l0 * scale, cuts = [0];
      while (cuts[cuts.length - 1] < px - 0.5 * s) cuts.push(cuts[cuts.length - 1] + (0.5 + R() * 0.6) * s);
      cuts[cuts.length - 1] = px; // the last stone takes what is left of the course
      const shift = R() * px;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const k = 0.74 + R() * 0.3, warm = (R() - 0.4) * 18, y0 = cuts[i] + shift, y1 = cuts[i + 1] + shift;
        const tilt = (R() - 0.5) * 30; // a stone set a little high or low: its relief, and the dirt in its low side
        const chips = [];
        for (let q = 0, n = Math.floor(R() * 4); q < n; q++) chips.push([R(), R() < 0.5 ? 0 : 1, (0.012 + R() * 0.025) * s]);
        for (const off of [0, -px]) {
          const Y0 = y0 + off + joint / 2, Y1 = y1 + off - joint / 2, X0 = x + joint / 2, X1 = x + l - joint / 2;
          c.fillStyle = rgb(176 + warm, 162 + warm * 0.6, 136, k); c.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
          // the hollow the feet wore: paler and smoother in the stone's middle
          c.fillStyle = rgb(196 + warm, 184 + warm * 0.6, 158, k); c.globalAlpha = 0.22;
          c.beginPath(); c.ellipse((X0 + X1) / 2, (Y0 + Y1) / 2, (X1 - X0) * 0.34, (Y1 - Y0) * 0.34, 0, 0, Math.PI * 2); c.fill();
          // the arrises worn, dirty and dark
          c.fillStyle = rgb(70, 62, 50); c.globalAlpha = 0.32;
          const e = 0.035 * s;
          c.fillRect(X0, Y0, X1 - X0, e); c.fillRect(X0, Y1 - e, X1 - X0, e); c.fillRect(X0, Y0, e, Y1 - Y0); c.fillRect(X1 - e, Y0, e, Y1 - Y0);
          c.globalAlpha = 1;
          for (const [t, side, r] of chips) { // a chipped arris, filled with dirt
            const cx = X0 + (X1 - X0) * t, cy = side ? Y1 : Y0;
            c.fillStyle = rgb(92, 80, 64); c.globalAlpha = 0.7; c.beginPath(); c.ellipse(cx, cy, r * 1.6, r, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
            h.fillStyle = grey(125); h.beginPath(); h.ellipse(cx, cy, r * 1.6, r, 0, 0, Math.PI * 2); h.fill();
          }
          const g = h.createLinearGradient(X0, 0, X1, 0);
          g.addColorStop(0, grey(160 + tilt)); g.addColorStop(0.5, grey(178)); g.addColorStop(1, grey(160 - tilt));
          h.fillStyle = g; h.fillRect(X0 + e, Y0 + e, X1 - X0 - 2 * e, Y1 - Y0 - 2 * e);
          h.fillStyle = grey(150); h.globalAlpha = 0.5;
          h.beginPath(); h.ellipse((X0 + X1) / 2, (Y0 + Y1) / 2, (X1 - X0) * 0.3, (Y1 - Y0) * 0.3, 0, 0, Math.PI * 2); h.fill(); h.globalAlpha = 1;
        }
        if (pioneer() < .27) seams.push([x + l*(.12 + pioneer()*.76), y0 % px]);
        if (R() < 0.22) { // a cracked stone
          const cy = y0 + (y1 - y0) * (0.2 + R() * 0.6);
          c.strokeStyle = rgb(60, 54, 46); c.globalAlpha = 0.75; c.lineWidth = Math.max(1, px / 500);
          for (const off of [0, -px]) { c.beginPath(); c.moveTo(x + l * 0.1, cy + off); c.lineTo(x + l * 0.5, cy + off + (R() - 0.5) * 0.15 * s); c.lineTo(x + l * 0.9, cy + off + (R() - 0.5) * 0.2 * s); c.stroke(); }
          c.globalAlpha = 1;
        }
      }
      x += l;
    }
    blotsWrapped(c, Math.round(3000 * area), 0.01 * s, () => R() < 0.5 ? rgb(190, 182, 164) : rgb(118, 110, 96), 0.25); // the stone's grain
    blotsWrapped(c, 60, 0.22 * s, () => R() < 0.6 ? rgb(104, 88, 66) : rgb(86, 80, 70), 0.2, 1.5); // trodden mud and wet
    blotsWrapped(c, 22, 0.05 * s, rgb(64, 54, 42), 0.3);                                         // spat tobacco and spills
    blotsWrapped(c, Math.round(900 * area), 0.008 * s, rgb(84, 72, 56), 0.4);                       // grit and straw dust
    for (const [cx, cy] of seams) for (let i = 0; i < 6; i++) {
      const a = i*2.4 + pioneer()*.55, r = s*(.009 + pioneer()*.015);
      for (const offset of [-px, 0, px]) {
        const y = cy + offset;
        if (y < -2*r || y > px + 2*r) continue;
        for (const pen of [c, h]) {
          pen.fillStyle = pen === h ? grey(174) : i%2 ? rgb(91,102,47) : rgb(76,88,38);
          pen.beginPath();
          pen.ellipse(cx + Math.cos(a)*r*.81, y + Math.sin(a)*r*.81, r, r*.34, a, 0, Math.PI*2);
          pen.fill();
        }
      }
    }
  } else if (kind === 'yard') {
    // Trodden yard ground behind the fronts: earth, cinders and ash, wood chips and
    // straw, worn bare; a little grass only along the fences, which no tile knows.
    // T-3870: warmed (it read cool grey-green in shade): a brown loam, not a grey one
    c.fillStyle = rgb(122, 100, 72); c.fillRect(0, 0, px, px);
    blotsWrapped(c, 26, 0.9 * s, () => R() < 0.5 ? rgb(102, 84, 62) : rgb(140, 116, 84), 0.25, 1.3);
    blotsWrapped(c, Math.round(5000 * area), 0.03 * s, () => rgb(100 + R() * 40, 82 + R() * 32, 60 + R() * 22), 0.35);
    blotsWrapped(c, Math.round(900 * area), 0.025 * s, () => R() < 0.6 ? rgb(52, 50, 48) : rgb(150, 146, 140), 0.45); // cinders and ash
    blotsWrapped(c, Math.round(160 * area), 0.04 * s, rgb(156, 132, 92), 0.5, 3); // chips and straw
    blotsWrapped(c, Math.round(40 * area), 0.08 * s, rgb(104, 100, 60), 0.3);      // a weed, dry by October
    blotsWrapped(h, Math.round(1400 * area), 0.05 * s, () => grey(90 + R() * 80), 0.5);
  } else { // kerb: a weathered edge board, its grain along (x)
    c.fillStyle = rgb(92, 76, 56); c.fillRect(0, 0, px, px);
    c.strokeStyle = rgb(64, 52, 38); c.globalAlpha = 0.3; c.lineWidth = 1;
    for (let g = 0; g < 40; g++) { const gy = R() * px; c.beginPath(); c.moveTo(0, gy); c.bezierCurveTo(px / 3, gy + 3, px * 2 / 3, gy - 3, px, gy); c.stroke(); }
    c.globalAlpha = 1;
    blots(c, 200, 0.05 * s, rgb(60, 48, 34), 0.3);
  }
  return { color, height };
}

/**
 * The street's grime, a colour multiplier (mid-grey is 1): W = 3 × px along (24 m),
 * H = px across (8 m, the street's line at its middle), so a lane runs 2 m either
 * side of the line and again 6 m out. Wheel tracks polished pale, the horse path
 * down each lane stained with dung and wet, straw, a few worn-out patches mended
 * with muck (the Board, 1871: Clark and Lake "completely worn out in many places").
 */
export function paintGrime(px = 256, doc = globalThis.document) {
  const W = px * 3, H = px, s = px / GRIME.across;
  const canvas = doc.createElement('canvas'); canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d'), R = rng(3807);
  const area = (px / 256) ** 2;
  c.fillStyle = grey(128); c.fillRect(0, 0, W, H);
  const wrapped = (x, y, r, draw) => {
    for (const dx of [0, -W, W]) for (const dy of [0, -H, H]) {
      if (x + dx + r < 0 || x + dx - r > W || y + dy + r < 0 || y + dy - r > H) continue;
      draw(x + dx, y + dy);
    }
  };
  const blot = (x, y, rx, ry, tone, alpha, rot = 0) => wrapped(x, y, Math.max(rx, ry), (X, Y) => {
    c.globalAlpha = alpha; c.fillStyle = tone; c.beginPath(); c.ellipse(X, Y, rx, ry, rot, 0, Math.PI * 2); c.fill();
  });
  for (let i = 0; i < 90 * area; i++) blot(R() * W, R() * H, (1 + R() * 2) * s, (0.5 + R()) * s, grey(108 + R() * 30), 0.3);
  // T-4179: the street's mud lies along the gutters (the tile's edges, 4 m out from the line, are a kerb
  // on a two-lane street) and in broad smears where wheels have carried it
  for (let i = 0; i < 60 * area; i++) {
    const y = (R() < 0.5 ? R() * 0.9 : GRIME.across - R() * 0.9) * s;
    blot(R() * W, y, (0.6 + R() * 1.6) * s, (0.2 + R() * 0.4) * s, rgb(84, 70, 52), 0.3 + R() * 0.25);
  }
  for (let i = 0; i < 26 * area; i++) blot(R() * W, R() * H, (0.8 + R() * 2.2) * s, (0.3 + R() * 0.6) * s, rgb(92, 78, 58), 0.22, (R() - 0.5) * 0.3);
  const lanes = [2, 6]; // across, in metres from the tile's edge (the line is at 4)
  for (const lane of lanes) {
    for (const side of [-0.78, 0.78]) { // the wheel tracks: polished, with grit at their lips
      const y0 = (lane + side) * s, phase = R() * Math.PI * 2;
      for (let x = 0; x < W; x += 2) {
        const wob = Math.sin((x / W) * Math.PI * 6 + phase) * 0.1 * s;
        c.globalAlpha = 0.3; c.fillStyle = rgb(158, 154, 146); c.fillRect(x, y0 + wob - 0.12 * s, 2, 0.24 * s);
        // T-4179: the track's hollow holds a line of mud and wet, its lips the grit thrown up
        c.globalAlpha = 0.28; c.fillStyle = rgb(78, 64, 46); c.fillRect(x, y0 + wob - 0.035 * s, 2, 0.07 * s);
        c.globalAlpha = 0.2; c.fillStyle = rgb(100, 86, 64); c.fillRect(x, y0 + wob + 0.12 * s, 2, 0.06 * s); c.fillRect(x, y0 + wob - 0.18 * s, 2, 0.06 * s);
      }
    }
    for (let i = 0; i < 40 * area; i++) { // T-4179: the horse path's long brown stain, under the dung
      blot(R() * W, (lane + (R() - 0.5) * 0.5) * s, (1.2 + R() * 2.5) * s, (0.25 + R() * 0.25) * s, rgb(96, 78, 50), 0.22);
    }
    for (let i = 0; i < 130 * area; i++) { // dung and wet down the horse path
      const x = R() * W, y = (lane + (R() - 0.5) * 0.9) * s;
      blot(x, y, (0.12 + R() * 0.35) * s, (0.08 + R() * 0.15) * s, R() < 0.65 ? rgb(96, 74, 42) : rgb(94, 90, 82), 0.4 + R() * 0.3, (R() - 0.5) * 0.5);
    }
    for (let i = 0; i < 48 * area; i++) { // droppings, in little heaps
      const x = R() * W, y = (lane + (R() - 0.5) * 0.6) * s;
      for (let j = 0; j < 3 + R() * 5; j++) blot(x + (R() - 0.5) * 0.18 * s, y + (R() - 0.5) * 0.14 * s, 0.035 * s, 0.03 * s, rgb(58, 46, 28), 0.85);
    }
  }
  for (let i = 0; i < 120 * area; i++) { // straw
    const x = R() * W, y = R() * H, a = R() * Math.PI, l = (0.08 + R() * 0.16) * s;
    wrapped(x, y, l, (X, Y) => { c.globalAlpha = 0.55; c.strokeStyle = rgb(196, 174, 112); c.lineWidth = Math.max(1, s * 0.012);
      c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); c.stroke(); });
  }
  for (let i = 0; i < 9; i++) { // worn-out patches mended with muck
    const x = R() * W, y = R() * H;
    for (let j = 0; j < 7; j++) blot(x + (R() - 0.5) * 0.9 * s, y + (R() - 0.5) * 0.6 * s, (0.2 + R() * 0.3) * s, (0.15 + R() * 0.2) * s, rgb(86, 70, 50), 0.6);
  }
  c.globalAlpha = 1;
  return canvas;
}

/**
 * Multiply the grime tile over a dressed material's colour in its fragment shader,
 * at its own scale: the grime's UV is the map's UV (in map tiles) scaled to grime
 * tiles. Chains whatever hook the material already carries (the confidence view).
 */
function addGrime(material, grime, scale, offset, strength = 1) {
  const prior = material.onBeforeCompile;
  const uniforms = { uGrimeMap: { value: grime }, uGrimeScale: { value: new THREE.Vector2(...scale) },
    uGrimeOffset: { value: new THREE.Vector2(...offset) }, uGrimeStrength: { value: strength } };
  material.onBeforeCompile = function streetGrime(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform sampler2D uGrimeMap;\nuniform vec2 uGrimeScale;\nuniform vec2 uGrimeOffset;\nuniform float uGrimeStrength;\n'
      + shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n#ifdef USE_MAP\n\tdiffuseColor.rgb *= mix( vec3( 1.0 ), texture2D( uGrimeMap, vMapUv * uGrimeScale + uGrimeOffset ).rgb * 2.0, uGrimeStrength );\n#endif');
  };
  material.userData.streetGrime = true;
  material.needsUpdate = true;
}

/**
 * T-4179 (the critic, 2026-12-12: paving "too clean"): mud and dung laid in the ground's own plane,
 * at the city's scale, over what the tiles already draw. The painted tiles repeat every 2 to 24 m;
 * this reads the page's one wear tile (weathering.js grimeTexture: R blotches, G grain, A spots) at
 * the world's east and north, twice, so a patch of mud tracked over the blocks, a crossing's planks
 * trodden brown from the roadway, a stone walk's dirt and a dropping here and there never line up
 * with a tile's edge. No texture, no attribute: two taps of a tile the page already holds.
 * `mud` is the share of ground the mud may reach at its heaviest, `dung` the droppings', `dark`
 * how dark and wet the mud is (0 dry dust, 1 black muck). Reconstructed (L-1871-street-dress-3807).
 */
export const GROUND_WEAR = Object.freeze({
  woodblock: { mud: 0.75, dung: 0.8, dark: 0.6 },
  samuels: { mud: 0.5, dung: 0.6, dark: 0.45 },
  setts: { mud: 0.75, dung: 0.8, dark: 0.7 },
  crossing: { mud: 0.95, dung: 0.45, dark: 0.65 },
  plank: { mud: 0.6, dung: 0.12, dark: 0.5 },
  flags: { mud: 0.55, dung: 0.1, dark: 0.42 },
  kerb: { mud: 0.6, dung: 0, dark: 0.55 },
});
const glf = x => (Number.isInteger(x) ? `${x}.0` : String(x));
export function addGroundWear(material, name) {
  const w = GROUND_WEAR[name];
  if (!w || !material || material.userData.groundWear) return material;
  material.userData.groundWear = name;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : String(prior);
  const tile = { value: wearTile() };
  material.onBeforeCompile = function groundWear(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    if (!shader.fragmentShader.includes('#include <map_fragment>') || !shader.vertexShader.includes('#include <project_vertex>')) return;
    shader.uniforms.uGwTile = tile;
    shader.vertexShader = 'varying vec2 vGwP;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n\tvGwP = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = 'uniform sampler2D uGwTile;\nvarying vec2 vGwP;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
	{
		vec4 gwB = texture2D( uGwTile, vGwP * 0.043 );
		vec4 gwF = texture2D( uGwTile, vGwP * 0.29 + 0.53 );
		float gwMud = smoothstep( 0.44, 0.68, gwB.r * 0.62 + gwF.r * 0.38 ) * ${glf(w.mud)};
		vec3 gwDry = vec3( 0.2, 0.15, 0.095 ), gwWet = vec3( 0.06, 0.045, 0.028 );
		vec3 gwMudC = mix( gwDry, gwWet, clamp( ${glf(w.dark)} * ( 0.55 + 0.9 * ( gwF.g - 0.5 ) ) + 0.3 * ( gwB.g - 0.5 ), 0.0, 1.0 ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, gwMudC * ( 0.85 + 0.3 * gwF.b ), gwMud * ( 0.6 + 0.4 * gwF.g ) );
		// a film of the street's dirt over all of it, thicker in broad patches
		diffuseColor.rgb *= 1.0 - ${glf(w.dark)} * 0.32 * smoothstep( 0.3, 0.72, gwB.g );
		float gwDung = smoothstep( 0.74, 0.84, gwF.a ) * smoothstep( 0.35, 0.65, gwB.b ) * ${glf(w.dung)};
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.05, 0.038, 0.02 ), gwDung );
	}`);
  };
  material.customProgramCacheKey = () => `${priorKey}|ground-wear-4179:${name}`;
  material.needsUpdate = true;
  return material;
}

/**
 * T-3845: the yard ground over many blocks would otherwise read as one brown carpet
 * from above. A value noise of the ground's own position (the yard map's UV is in
 * 8 m tiles) lightens the trodden ways, darkens damp and ash, and lets a little
 * grass and weed through in patches, at no texture cost.
 */
function addYardPatches(material, lots = null) {
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? material.customProgramCacheKey() : String(prior ?? '');
  material.onBeforeCompile = function yardPatches(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    // T-4075: the yard laid over the town's ground runs under the business blocks too, 12 mm up and
    // pulled to the eye, so it drew over a held shop's ground-floor boards (the cream floor). While a
    // building is held (city-weather-1871.js setHoldCut), the yard inside its walls is dropped.
    shader.uniforms.uYdHold = holdCutState.quads; shader.uniforms.uYdHoldY = holdCutState.floors; shader.uniforms.uYdHoldN = holdCutState.count;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vYdW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvYdW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        `uniform vec4 uYdHold[${HOLD_CUT_MAX * 2}]; uniform float uYdHoldY[${HOLD_CUT_MAX}]; uniform float uYdHoldN;`,
        'varying vec3 vYdW;',
        HOLD_GROUND_GLSL,
      ].join('\n'))
      .replace('#include <clipping_planes_fragment>', [
        '#include <clipping_planes_fragment>',
        'if ( uYdHoldN > 0.5 ) {',
        `  for ( int i = 0; i < ${HOLD_CUT_MAX}; i ++ ) {`,
        '    if ( float( i ) >= uYdHoldN ) break;',
        '    if ( abs( vYdW.y - uYdHoldY[ i ] ) > 1.0 ) continue;',
        '    if ( chiInHeld( uYdHold[ 2 * i ], uYdHold[ 2 * i + 1 ], vYdW.xz ) ) discard;',
        '  }',
        '}',
      ].join('\n'));
    if (lots) {
      Object.assign(shader.uniforms, lots);
      shader.vertexShader = shader.vertexShader
        .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute vec2 lotuv;\nvarying vec2 vLotUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLotUv = lotuv;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <uv_pars_fragment>', [
        '#include <uv_pars_fragment>',
        'uniform sampler2D yardLots; uniform vec2 yardLotSize; uniform float yardLotOn; uniform float yardLotCell;',
        'varying vec2 vLotUv;',
      ].join('\n'));
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', [
      '#include <map_fragment>',
      '#ifdef USE_MAP',
      '{',
      '  vec2 yp = vMapUv * 8.0;',
      '  #define YH(q) fract( sin( dot( q, vec2( 127.1, 311.7 ) ) ) * 43758.5453 )',
      '  #define YN(q) mix( mix( YH( floor( q ) ), YH( floor( q ) + vec2( 1.0, 0.0 ) ), smoothstep( 0.0, 1.0, fract( q ).x ) ), mix( YH( floor( q ) + vec2( 0.0, 1.0 ) ), YH( floor( q ) + vec2( 1.0, 1.0 ) ), smoothstep( 0.0, 1.0, fract( q ).x ) ), smoothstep( 0.0, 1.0, fract( q ).y ) )',
      '  float yBig = YN( yp / 23.0 ) * 0.65 + YN( yp / 7.0 ) * 0.35;',
      '  float yGrass = smoothstep( 0.62, 0.8, YN( yp / 11.0 + 17.0 ) );',
      '  float yGrassAmount = 0.32;',
      '  diffuseColor.rgb *= 0.8 + 0.4 * yBig;',
      ...(lots ? [
        // T-3870: the lot map. Each lot its own tone and ground. The board fences it once painted flat along
        // the edges are the standing ones of lots-1871.js now (T-4643).
        '  if ( vLotUv.x < 0.0 ) {',
        '    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.3, 0.22, 0.135 ) * ( 0.9 + 0.2 * yBig ), 0.5 );', // graded made ground, sand and clay (linear)
        '    yGrassAmount = 0.12;',
        '  } else if ( yardLotOn > 0.5 ) {',
        '    vec2 lc = vLotUv * yardLotSize;',
        '    float lpx = max( fwidth( lc.x ), fwidth( lc.y ) );',
        // T-4643: no lot ends on a ruled line underfoot. The place the map is read at is pushed about by
        // up to a metre and a half, so one lot's ground runs raggedly into the next.
        '    vec2 lw = lc + ( vec2( YN( yp * 0.55 ), YN( yp * 0.55 + 41.0 ) ) - 0.5 ) * 2.4 / yardLotCell + ( vec2( YN( yp * 2.6 + 9.0 ), YN( yp * 2.6 + 57.0 ) ) - 0.5 ) * 1.1 / yardLotCell;',
        '    vec4 own = texture2D( yardLots, ( floor( lc ) + 0.5 ) / yardLotSize ), lot = texture2D( yardLots, ( floor( lw ) + 0.5 ) / yardLotSize );',
        '    if ( lot.a < 0.5 ) lot = own;',
        '    float lfade = 1.0 - smoothstep( 0.4, 0.9, lpx );',
        '    if ( lot.a > 0.5 ) {',
        '      float ground = floor( lot.b * 3.0 + 0.5 ), tone = lot.r;',
        '      vec3 lotTint = vec3( 0.91 + 0.17 * tone, 0.91 + 0.16 * tone, 0.91 + 0.13 * tone );',
        '      if ( ground > 1.5 && ground < 2.5 ) lotTint *= vec3( 0.76, 0.75, 0.75 );', // cinders and ash
        '      if ( ground > 2.5 ) lotTint *= vec3( 1.12, 1.07, 0.96 );', // sand and gravel
        '      diffuseColor.rgb *= mix( vec3( 1.0 ), lotTint, lfade );',
        '      if ( tone > 0.82 && ground < 1.5 ) yGrassAmount = mix( yGrassAmount, 0.7, lfade );', // a weedy lot
        '      float sides = floor( own.g*255.0+.5 );',
        '      vec2 f = fract( lc );',
        // A broken fringe of low leaves where feet seldom pass. The
        // footprint sample is coarse, so keep the boundary irregular.
        '      float walls = mod(sides,16.);',
        '      if (walls>.5 && ground<1.5 && lfade>0.) {',
        '        vec4 wall = mod(floor(walls / vec4(1.,2.,4.,8.)),2.);',
        '        vec4 gaps = vec4(1.-f.x,f.x,1.-f.y,f.y)*yardLotCell;',
        '        float edge = dot(wall,1.-smoothstep(vec4(.03),vec4(.42),gaps));',
        '        float sprig = smoothstep(.41,.81,YN(yp*3.5))*smoothstep(.36,.67,yBig);',
        '        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.076,.113,.032),min(1.,edge)*sprig*lfade);',
        '      }',
        '    }',
        '  }',
      ] : []),
      '  float yLum = dot( diffuseColor.rgb, vec3( 0.3, 0.55, 0.15 ) );',
      // T-3870: dry, yellowed weed rather than green, and the earth itself warmed (it read grey-green in shade)
      '  diffuseColor.rgb = mix( diffuseColor.rgb, yLum * vec3( 1.02, 1.0, 0.56 ), yGrass * yGrassAmount );',
      '  diffuseColor.rgb *= vec3( 1.05, 1.0, 0.88 );',
      '  #undef YN',
      '  #undef YH',
      '}',
      '#endif',
    ].join('\n'));
  };
  material.customProgramCacheKey = () => `yard-4643-hold-4529:${lots ? 'lots' : 'plain'}|${priorKey}`;
  material.needsUpdate = true;
}

/** The painted tile for one surface, as map + bump textures (cached per call site). */
function tileTextures(kind, px, anisotropy, made, textures) {
  if (made.has(kind)) return made.get(kind);
  const { color, height } = paintSurface(kind, px);
  const map = paintedOnce(new THREE.CanvasTexture(color)), bump = paintedOnce(new THREE.CanvasTexture(height));
  const repeat = 2 / SURFACES[kind].metres; // UVs: one unit to two metres
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy;
    t.repeat.set(repeat, repeat);
    // across-street v is centred on the line: the dirt tile's ruts sit either side of it
    if (kind === 'dirt') t.offset.set(0, 0.5);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  textures.push(map, bump);
  made.set(kind, { map, bump });
  return made.get(kind);
}

function dress(material, kind, tile) {
  material.map = tile.map; material.bumpMap = tile.bump; material.bumpScale = SURFACES[kind].bump;
  material.color?.setRGB(1, 1, 1);
  if ('roughness' in material) material.roughness = SURFACES[kind].roughness;
  addPhotoDetail(material, kind);
  material.needsUpdate = true;
}

/**
 * T-3951 (the owner, 2026-12-01: "Like better surfaces on everything"): the painted tiles
 * keep the streets' researched layout (the Nicholson rows, the ruts, the boards across the
 * walk), but a 512 px tile over 2 to 16 m is soft at a walker's feet. Over it, in the shader,
 * goes a photographed grey detail at its own real size (assets/textures/photo_1871_cc0/
 * detail/, high-passed from CC0 scans by tools/photo_1871_textures.py): dry trodden dirt and
 * its grit over the dirt, the yards, the flags and the block tops, weathered board grain
 * over the planks and the kerb boards. One texture fetch; until the tile arrives it is the
 * identity. A reconstruction of finish, not evidence (L-1871-photo-surfaces-3951).
 */
// T-4138: the dirt's photographed grit at 0.5 (was 0.85), so the painted earth's ochre, hoof marks and
// iron-tyre grooves read through it instead of a grey gravel close up.
export const PHOTO_DETAIL = Object.freeze({
  woodblock: ['dirt', 0.3], samuels: ['dirt', 0.25], dirt: ['dirt', 0.5], setts: ['dirt', 0.35],
  plank: ['wood', 0.55], kerb: ['wood', 0.45, true], flags: ['dirt', 0.3], yard: ['dirt', 0.75],
});
const DETAIL_M = { dirt: 1.3, wood: 2.0 };
const detailTextures = new Map();
/** The photographed grain by name, held once however many grounds wear it (the lots' worn ways too, T-4643). */
export function detailTexture(name) {
  if (detailTextures.has(name)) return detailTextures.get(name);
  const on = { value: 0 };
  let texture = null;
  try {
    const url = new URL(`textures/photo_1871_cc0/detail/${name}_detail.jpg`, resolveBases().assetBase).href;
    texture = new THREE.TextureLoader().load(url, () => { on.value = 1; }, undefined, () => { on.value = 0; });
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
    texture.colorSpace = THREE.NoColorSpace;
  } catch { texture = null; }
  const entry = { texture, on };
  detailTextures.set(name, entry);
  return entry;
}
function addPhotoDetail(material, kind) {
  const spec = PHOTO_DETAIL[kind];
  if (!spec || material.userData.photoDetail || typeof document === 'undefined') return;
  const [name, strength, across] = spec;
  const { texture, on } = detailTexture(name);
  if (!texture) return;
  material.userData.photoDetail = true;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : String(prior);
  const uniforms = { uPhotoDetail: { value: texture }, uPhotoDetailOn: on,
    uPhotoDetailScale: { value: SURFACES[kind].metres / DETAIL_M[name] }, uPhotoDetailStrength: { value: strength } };
  material.onBeforeCompile = function streetPhoto(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform sampler2D uPhotoDetail;\nuniform float uPhotoDetailOn;\nuniform float uPhotoDetailScale;\nuniform float uPhotoDetailStrength;\n'
      + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
	if ( uPhotoDetailOn > 0.5 ) {
		vec2 photoUv = vMapUv${across ? '.yx' : ''} * uPhotoDetailScale;
		float photoD = texture2D( uPhotoDetail, photoUv ).r;
		diffuseColor.rgb *= clamp( 1.0 + ( photoD - 0.5 ) * 2.0 * uPhotoDetailStrength, 0.4, 1.6 );
	}
#endif`);
  };
  material.customProgramCacheKey = () => `${priorKey}|street-photo-3951:${kind}`;
}

/** The grime's UV transform for a roadway tile: the map's UV is in map tiles, its v centred as the map's offset says. */
function grimeTransform(kind) {
  const m = SURFACES[kind].metres, sx = m / GRIME.along, sy = m / GRIME.across;
  const mapOffsetV = kind === 'dirt' ? 0.5 : 0; // the wood block's and the Samuels blocks' v are centred on the line
  return [[sx, sy], [0, 0.5 - mapOffsetV * sy]];
}

/** Distance from (e, n) to the nearest detail ring's point or line. */
function ringDistance(rings, e, n) {
  let best = Infinity;
  for (const ring of rings ?? []) {
    const p = ring.points ?? [];
    if (p.length === 1) best = Math.min(best, Math.hypot(e - p[0][0], n - p[0][1]));
    for (let i = 0; i + 1 < p.length; i++) best = Math.min(best, segmentDistance([e, n], p[i], p[i + 1]));
  }
  return best;
}
function segmentDistance(q, a, b) {
  const de = b[0] - a[0], dn = b[1] - a[1], L2 = de * de + dn * dn;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * de + (q[1] - a[1]) * dn) / L2)) : 0;
  return Math.hypot(q[0] - a[0] - t * de, q[1] - a[1] - t * dn);
}
const streetOf = id => /^(.*?)__/.exec(id ?? '')?.[1] ?? '';
const midpoint = w => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];

/**
 * T-3951: a walk piece's ends carried on over its joints with the pieces before and after it in
 * the same run (`flagNext`: the generator's pieces overlap or part a little), each by the half-width times the tangent of
 * half the bend, so the run's outside corners are covered. Unjoined ends stay where they are.
 */
export const JOIN_M = 1.5;
/** Whether piece v runs on from piece w's end b: its start near w's end, on w's line, not behind it. */
export function flagNext(w, v) {
  if (v === w || Math.hypot(v.a[0] - w.b[0], v.a[1] - w.b[1]) >= JOIN_M) return false;
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  if (!(L > 0)) return false;
  const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, de = v.a[0] - w.b[0], dn = v.a[1] - w.b[1];
  return de * ue + dn * un > -0.5 && Math.abs(-de * un + dn * ue) < w.width_m / 4;
}
export function flagJoined(w, run) {
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  if (!(L > 0)) return [w.a, w.b];
  const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, half = w.width_m / 2;
  const reach = (v, at, sign) => {
    const M = Math.hypot(v.b[0] - v.a[0], v.b[1] - v.a[1]);
    if (!(M > 0)) return 0;
    const ve = (v.b[0] - v.a[0]) / M, vn = (v.b[1] - v.a[1]) / M;
    const cos = Math.max(-1, Math.min(1, ue * ve + un * vn));
    if (cos < 0.5) return 0;                      // a corner, not a bend in one run
    const t = Math.tan(Math.acos(cos) / 2);
    return Math.min(half * t + 0.02, half) * sign;
  };
  let e0 = 0, e1 = 0;
  for (const v of run) {
    if (v === w) continue;
    // and on over a short gap between the two pieces
    if (flagNext(v, w)) {
      const gap = Math.max(0, (w.a[0] - v.b[0]) * ue + (w.a[1] - v.b[1]) * un);
      e0 = Math.max(e0, Math.abs(reach(v, 'a', 1)) + gap + (gap > 0 ? 0.02 : 0));
    }
    if (flagNext(w, v)) {
      const gap = Math.max(0, (v.a[0] - w.b[0]) * ue + (v.a[1] - w.b[1]) * un);
      e1 = Math.max(e1, Math.abs(reach(v, 'b', 1)) + gap + (gap > 0 ? 0.02 : 0));
    }
  }
  return [[w.a[0] - ue * e0, w.a[1] - un * e0], [w.b[0] + ue * e1, w.b[1] + un * e1]];
}

/**
 * Which walks and crossings round the stops are stone and which plank, and the stone crosswalks
 * laid across the paved cross streets (T-3951 pulled this out of dressStreetSurfaces, so that
 * tools/test_ground_layers_1871.mjs checks the same surfaces the city draws).
 */
export function planWalkSurfaces({ walkSurfaces = [], rings = null, streets = [], road = 3.23 } = {}) {
  const radius = Number(rings?.radius_m?.full) || 200;
  const ringList = rings?.rings ?? [];
  const nearStop = (e, n) => ringList.length > 0 && ringDistance(ringList, e, n) <= radius;

  // Which crossings cross a paved street round the stops: those are stone.
  const paved = (streets ?? []).filter(r => !Array.isArray(r) && (r.surface === 'woodblock' || r.surface === 'setts')
    && Array.isArray(r.a) && Array.isArray(r.b) && ringList.length
    && Math.min(ringDistance(ringList, ...r.a), ringDistance(ringList, ...r.b), ringDistance(ringList, (r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2)) <= radius + 150);
  const crossesPaved = w => {
    const m = midpoint(w), own = streetOf(w.id);
    return paved.some(r => r.street_id !== own && segmentDistance(m, r.a, r.b) <= r.width_m / 2 + 0.5);
  };

  const stoneSurfaces = [], plankSurfaces = [], flagWalks = [], stoneCrossings = [], ringWalks = [];
  for (const w of walkSurfaces) {
    if (w.kind !== 'walk' && w.kind !== 'crossing') continue;
    const [e, n] = midpoint(w);
    const near = nearStop(e, n);
    if (w.kind === 'walk') {
      if (near) ringWalks.push(w);
      if (near && flagFrontage(w)) { flagWalks.push(w); stoneSurfaces.push(w); continue; }
    } else if (near && crossesPaved(w)) { stoneCrossings.push(w); stoneSurfaces.push(w); continue; }
    plankSurfaces.push(w);
  }
  // The generator lays crossings only over the dirt streets. Over a paved street round the
  // stops, where a walk stops at the cross street and the same side's walk picks up beyond
  // it, a stone crosswalk is laid on the walk's line, a little proud of the blocks.
  const floors = [];
  const sideOf = w => /_walk_(-?1)(?:_\d+)?$/.exec(w.id ?? '')?.[1];
  const bySide = new Map();
  for (const w of walkSurfaces) {
    if (w.kind !== 'walk' || !sideOf(w)) continue;
    const key = `${streetOf(w.id)}:${sideOf(w)}`;
    if (!bySide.has(key)) bySide.set(key, []);
    bySide.get(key).push(w);
  }
  const crossingY = road + 0.05;
  for (const w of ringWalks) {
    const best = walkBeyond(w, bySide.get(`${streetOf(w.id)}:${sideOf(w)}`) ?? []);
    if (!best) continue;
    const x = { id: `${w.id}__stone_x`, kind: 'crossing', a: w.b, b: best.v.a, width_m: 2.4, y: +crossingY.toFixed(3) };
    if (!crossesPaved(x)) continue;
    const clear = clearOfWalks(x, walkSurfaces); if (!clear) continue;
    [x.a, x.b] = clear;
    stoneCrossings.push(x); stoneSurfaces.push(x);
    floors.push({ a: x.a, b: x.b, width_m: x.width_m, y: x.y });
  }
  return { radius, ringList, nearStop, stoneSurfaces, plankSurfaces, flagWalks, stoneCrossings, ringWalks, floors };
}

/**
 * T-3951 (the owner, 2026-12-01, State and Kinzie: "more sidewalk issues sharp lines"): a stone
 * crossing laid from a walk's last piece began inside the walk it left, often slant across it,
 * and its flags, drawn over the walks, lay over the planks in jagged wedges. It is cut to its
 * longest stretch whose whole width is clear of every walk (to 5 cm), so a walk is one surface
 * and the crossing starts at its kerb. Returns [a, b], or null if nothing is left.
 */
/** The same side's walk picking up 6 to 34 m beyond walk w's end across a cross street, as { v, d }, or null. */
export function walkBeyond(w, side) {
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 1)) return null;
  const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L;
  let best = null;
  for (const v of side) {
    if (v === w) continue;
    const de = v.a[0] - w.b[0], dn = v.a[1] - w.b[1], d = Math.hypot(de, dn);
    if (d < 6 || d > 34 || (de * ue + dn * un) / d < 0.97) continue;
    if (!best || d < best.d) best = { v, d };
  }
  return best;
}
export function walkCovers(walks, p, pad = 0) {
  for (const w of walks) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 0)) continue;
    const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, de = p[0] - w.a[0], dn = p[1] - w.a[1];
    const along = de * ue + dn * un, across = -de * un + dn * ue;
    if (along > -pad && along < L + pad && Math.abs(across) < w.width_m / 2 + pad) return true;
  }
  return false;
}
/** The walks that could reach over the strip x. */
export function walksNear(x, walks) {
  const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), mx = (x.a[0] + x.b[0]) / 2, mn = (x.a[1] + x.b[1]) / 2;
  return walks.filter(w => w !== x && w.kind === 'walk'
    && Math.abs(w.a[0] - mx) < L + 60 && Math.abs(w.a[1] - mn) < L + 60
    && segmentDistance([mx, mn], w.a, w.b) < L / 2 + x.width_m / 2 + w.width_m);
}
export function clearOfWalks(x, walks, step = 0.05) {
  const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]); if (!(L > 0)) return null;
  const ue = (x.b[0] - x.a[0]) / L, un = (x.b[1] - x.a[1]) / L, h = x.width_m / 2;
  const near = walksNear(x, walks);
  const at = t => [x.a[0] + ue * t, x.a[1] + un * t];
  const inWalk = t => { const c = at(t); return [0, h, -h].some(k => walkCovers(near, [c[0] - un * k, c[1] + ue * k])); };
  // the longest stretch clear of the walks (a crossing over a cross street's walk keeps the roadway's side)
  let best = null, from = null;
  const n = Math.ceil(L / step);
  for (let i = 0; i <= n + 1; i++) {
    const t = Math.min(i * step, L), clear = i <= n && !inWalk(t);
    if (clear && from === null) from = t;
    if (!clear && from !== null) {
      const to = Math.max(from, Math.min(L, (i - 1) * step));
      if (!best || to - from > best[1] - best[0]) best = [from, to];
      from = null;
    }
  }
  return best && best[1] - best[0] > 0.5 ? [at(best[0]), at(best[1])] : null;
}

/** The stone-flag frontage a walk lies in, or null. */
export function flagFrontage(w) {
  if (w.kind !== 'walk') return null;
  const [e, n] = midpoint(w), street = streetOf(w.id);
  return STONE_FLAG_FRONTAGES.find(f => street.startsWith(f.street) && e >= f.e[0] && e <= f.e[1] && n >= f.n[0] && n <= f.n[1]) ?? null;
}

/** Collects quads into one indexed geometry. */
function quadSink() {
  const pos = [], nrm = [], uv = [], tones = [];
  return {
    pos, nrm, uv, tones,
    // T-4774: near the stops, let the decking finish a little proud of the
    // kerb board. The overhang and wear are inferred; keep the walk's floor.
    plankEdge(a, b, y0, y1) {
      const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
      if (y1 - y0 < 0.08) return this.vertical(a, b, y0, y1);
      const nx = dn / L, nz = de / L;
      // Out from the board, elevation, brightness. A shaded seam under the
      // deck, a sawn face and a worn arris returning to the existing ribbon.
      const profile = [[0, y0, 80], [0, y1 - 0.055, 148], [0.034, y1 - 0.055, 115],
        [0.034, y1 - 0.012, 230], [0.022, y1, 255], [0, y1, 255]];
      const vertex = (p, [out, y, shade], x, ny, z, u, v) => {
        tones.push([pos.length, shade]);
        pos.push(p[0] + nx * out, y, -p[1] + nz * out);
        nrm.push(x, ny, z); uv.push(u / 2, v / 2);
      };
      let v = y0;
      for (let i = 1; i < profile.length; ++i) {
        const lo = profile[i - 1], hi = profile[i];
        const dy = hi[1] - lo[1], dr = hi[0] - lo[0], width = Math.hypot(dy, dr);
        const face = (p, r, u, t) => vertex(p, r, nx * dy / width, -dr / width, nz * dy / width, u, t);
        face(a, lo, 0, v); face(b, lo, L, v);
        face(b, hi, L, v + width); face(a, hi, 0, v + width);
        v += width;
      }
      // Cap both ends of the lip above the old risers.
      for (const [p, dir, order] of [[a, -1, [1, 2, 3, 5, 5, 3, 4, 4]], [b, 1, [1, 5, 3, 2, 5, 4, 3, 3]]]) {
        for (const j of order) vertex(p, profile[j], dir * de / L, 0, -dir * dn / L, profile[j][0], profile[j][1]);
      }
    },
    vertical(a, b, y0, y1, along = 0) { // a vertical face from a to b, facing its right-hand side
      const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
      if (L < 0.01 || y1 - y0 < 0.005) return;
      const nx = dn / L, nz = de / L; // right of a→b in map e/n is (dn, -de); glTF z = -n
      for (const [p, y] of [[a, y0], [b, y0], [b, y1], [a, y1]]) { pos.push(p[0], y, -p[1]); nrm.push(nx, 0, nz); }
      uv.push(along / 2, y0 / 2, (along + L) / 2, y0 / 2, (along + L) / 2, y1 / 2, along / 2, y1 / 2);
    },
    flat(a, b, width, y, u0 = 0, v0 = 0) { // a horizontal ribbon from a to b on its centreline, facing up
      const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
      if (L < 0.01) return;
      const ox = -dn / L * width / 2, on = de / L * width / 2;
      for (const p of [[a[0] + ox, a[1] + on], [a[0] - ox, a[1] - on], [b[0] - ox, b[1] - on], [b[0] + ox, b[1] + on]]) {
        pos.push(p[0], y, -p[1]); nrm.push(0, 1, 0);
      }
      uv.push(u0 / 2, (v0 - width / 2) / 2, u0 / 2, (v0 + width / 2) / 2, (u0 + L) / 2, (v0 + width / 2) / 2, (u0 + L) / 2, (v0 - width / 2) / 2);
    },
    rect(e0, e1, n0, n1, y) { // an axis box on the ground, facing up, UVs in map metres
      for (const [e, n] of [[e0, n0], [e1, n0], [e1, n1], [e0, n1]]) { pos.push(e, y, -n); nrm.push(0, 1, 0); uv.push(e / 2, n / 2); }
    },
    poly(points, y) { // a convex polygon on the ground, facing up, as a fan of quads (the last one folded to a triangle)
      for (let i = 1; i + 1 < points.length; i += 2) {
        const c = points[Math.min(i + 2, points.length - 1)];
        for (const [e, n] of [points[0], points[i], points[i + 1], c]) { pos.push(e, y, -n); nrm.push(0, 1, 0); uv.push(e / 2, n / 2); }
      }
    },
    get quads() { return pos.length / 12; },
  };
}
function sinkGeometry(sink, { upward = false } = {}) {
  if (!sink.pos.length) return null;
  const count = sink.pos.length / 3, index = new Uint32Array(count / 4 * 6);
  for (let q = 0, k = 0; q < count; q += 4) {
    // Upward faces wound to face +y whichever way their corners turn.
    let flip = false;
    if (upward) {
      const p = sink.pos, i = q * 3;
      const ax = p[i + 3] - p[i], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], bz = p[i + 8] - p[i + 2];
      flip = az * bx - ax * bz <= 0;
    }
    index.set(flip ? [q, q + 2, q + 1, q, q + 3, q + 2] : [q, q + 1, q + 2, q, q + 2, q + 3], k); k += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(sink.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(sink.nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(sink.uv, 2));
  if (sink.tones.length) {
    const colors = new Uint8Array(sink.pos.length).fill(255);
    for (const [i, shade] of sink.tones) colors.fill(shade, i, i + 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  }
  g.setAttribute('_confidence', onesAttribute(count));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/**
 * Dress the context city's street materials in place and build the walks' edges,
 * and round the jaunt stops (`rings`, detail-rings.json's list) the flags, stone
 * crossings, gutters, raised stretches and the business blocks' yard ground.
 * Returns { textures, materials, meshes, floors, census } for the caller to own and
 * dispose; `floors` are the raised stretches' and their steps' ribbons
 * ({ a, b, width_m, y }), for the floor index the walker stands on.
 */
export function dressStreetSurfaces(meshes, { walkSurfaces = [], heights = {}, detail = 'full',
  anisotropy = 4, confidence = null, rings = null, streets = [] } = {}) {
  const made = new Map(), textures = [], materials = [], out = [];
  const px = detail === 'light' ? 256 : 512;
  const dressed = new Set();
  let grime = null; // painted on first need, as the tiles are (no canvas before a paved street)
  const grimeTexture = () => {
    if (grime) return grime;
    grime = paintedOnce(new THREE.CanvasTexture(paintGrime(px / 2)));
    grime.wrapS = grime.wrapT = THREE.RepeatWrapping; grime.anisotropy = anisotropy;
    grime.colorSpace = THREE.NoColorSpace; // a multiplier, read as data
    textures.push(grime);
    return grime;
  };
  let decals = 0;
  const crossingMaterials = new Map();
  for (const mesh of meshes) {
    const material = mesh.material;
    let kind = String(material?.name ?? '').replace(/^1871_/, '');
    // T-4625: the ground the Saturday night fire cleared (the emitter's flat `charred`) is the
    // lots' own trodden earth, the yards' tile; what the fire left on it is fire-ground.js's
    // (KIND.cleared), on the fire's own clock, so a summer's day there is earth and not ash.
    if (kind === 'charred') kind = 'yard';
    if (!SURFACES[kind]) continue;
    const layers = mesh.userData?.layers ?? [];
    if (layers.length && layers.every(l => STREET_DECAL_ORDER[l] != null)) {
      // one layer a batch (city-context.js splits them); a roadway ranks by its surface
      mesh.renderOrder = Math.max(...layers.map(l => STREET_DECAL_ORDER[l])) + (layers.includes('streets') ? (ROADWAY_RANK[kind] ?? 0) : 0);
      material.depthWrite = false;
      material.polygonOffset = true; material.polygonOffsetFactor = DECAL_OFFSET.factor; material.polygonOffsetUnits = DECAL_OFFSET.units;
      decals++;
    }
    // T-4179: the plank crossings over the roadway are trodden brown with its mud, more than the walks
    // that share their material: a copy of it of their own, with the same hooks laid again
    if (kind === 'plank' && layers.includes('crossings') && !layers.includes('walks')) {
      if (!crossingMaterials.has(material)) {
        const copy = material.clone();
        confidence?.patch?.(copy);
        dress(copy, kind, tileTextures(kind, px, anisotropy, made, textures));
        addGroundWear(copy, 'crossing');
        materials.push(copy);
        crossingMaterials.set(material, copy);
      }
      mesh.material = crossingMaterials.get(material);
      continue;
    }
    if (dressed.has(material)) continue;
    dress(material, kind, tileTextures(kind, px, anisotropy, made, textures));
    if (kind === 'woodblock' || kind === 'setts') addGrime(material, grimeTexture(), ...grimeTransform(kind));
    addGroundWear(material, kind);
    dressed.add(material);
  }
  const road = heights.road ?? 3.23, ground = heights.ground ?? 3.2, walkY = heights.walk ?? 3.38;
  const light = detail === 'light';
  const { radius, ringList, nearStop, stoneSurfaces, plankSurfaces, flagWalks, stoneCrossings, ringWalks, floors }
    = planWalkSurfaces({ walkSurfaces, rings, streets, road });

  // tiles and materials are made only for what is laid (a city with no stops paints no canvas)
  const flagTile = () => tileTextures('flags', px, anisotropy, made, textures);
  const newMaterial = (name, kind, tile, tint = 1, roughness = null) => {
    const material = new THREE.MeshStandardMaterial({ name });
    dress(material, kind, tile);
    material.color.setRGB(tint, tint, tint);
    if (roughness != null) material.roughness = roughness;
    // T-4161: the street's dirt, paving and yards hold standing water in the rain; planks and kerbs shed it.
    if (PUDDLE_KINDS.has(kind)) puddleGround(material);
    addGroundWear(material, kind);
    if (kind === 'flags' && name !== '1871_kerbstone' || kind === 'yard') {
      const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
      material.onBeforeCompile = function growth(shader, renderer) {
        prior.call(this, shader, renderer);
        shader.uniforms.chiJointDry = seasonUniforms.uChiDry;
        shader.uniforms.chiJointStraw = seasonUniforms.uChiStraw;
        shader.fragmentShader = 'uniform float chiJointDry, chiJointStraw;\n'
          + shader.fragmentShader.replace('#include <color_fragment>', `
          float jointGreen = smoothstep(.004,.018,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.g*vec3(1.13,.88,.46),
            jointGreen*max(chiJointDry,chiJointStraw));
          #include <color_fragment>`);
      };
      material.customProgramCacheKey = () => key+'|joint-growth';
    }
    confidence?.patch?.(material);
    materials.push(material);
    return material;
  };
  const addMesh = (geometry, material, name, { order = null, layers, upward = false } = {}) => {
    if (!geometry) return 0;
    if (order != null) { material.depthWrite = false; material.polygonOffset = true; material.polygonOffsetFactor = DECAL_OFFSET.factor; material.polygonOffsetUnits = DECAL_OFFSET.units; }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `context:1871:infrastructure:${name}:${material.name}`;
    mesh.receiveShadow = true;
    if (order != null) mesh.renderOrder = order;
    // A quad is two triangles; a cut geometry (the yard's) counts by its index.
    const quads = geometry.index && geometry.index.count !== geometry.getAttribute('position').count * 1.5
      ? geometry.index.count / 6 : geometry.getAttribute('position').count / 4;
    mesh.userData = { layer: 'infrastructure', layers, confidence: 'reconstructed',
      liberty: layers.includes('walk_edges') ? 'L-1871-street-surfaces'
        : layers.includes('worn_holes') ? 'L-1871-lake-worn-3870' : layers.includes('yard_ground') ? 'L-1871-yard-lots-3870'
        : layers.includes('samuels_blocks') ? 'L-1871-street-dress-3845' : 'L-1871-street-dress-3807', triangles: quads * 2 };
    out.push(mesh);
    return quads;
  };

  // The plank walks' kerb boards and crossing steps, as T-3685 built them.
  let quads = 0;
  const plankEdges = walkEdgeGeometry(plankSurfaces, { road, ground, walk: walkY, light, decking: new Set(ringWalks) });
  if (plankEdges) {
    const material = newMaterial('1871_kerb', 'kerb', tileTextures('kerb', px, anisotropy, made, textures));
    material.vertexColors = plankEdges.hasAttribute('color');
    quads += addMesh(plankEdges, material, 'walk_edges', { layers: ['walk_edges'] });
  }
  // The stone walks' kerbstones and the stone crossings' steps.
  const stoneEdgeSink = quadSink();
  walkEdgeGeometry(stoneSurfaces, { road, ground, walk: walkY, light, sink: stoneEdgeSink });
  const plankEdgeSink = quadSink(); // the raised stretches' faces on plank walks
  // The flags laid over the plank walks and crossings they replace.
  const flagSink = quadSink();
  // T-3951 (the owner, 2026-12-01, State and Kinzie: "more sidewalk issues sharp lines"): a walk
  // is a run of short pieces that bend a little at each joint, and each piece's flags were laid as
  // their own rectangle, so a bend left a wedge of the planks showing on its outside and the
  // flags crossed on its inside. Each piece now runs on over a joint with the next one to the
  // mitre's reach, so the run is one strip of flags with no slivers.
  for (const w of flagWalks) {
    const [a, b] = flagJoined(w, flagWalks);
    flagSink.flat(a, b, w.width_m, w.y + 0.004);
  }
  for (const w of stoneCrossings) {
    // a recorded crossing's flags, too, stop at the walks' edges (T-3951; the laid ones are cut above)
    const ends = /__stone_x$/.test(w.id) ? [w.a, w.b] : clearOfWalks(w, walkSurfaces);
    if (!ends) continue;
    flagSink.flat(ends[0], ends[1], w.width_m, w.y + 0.004);
    if (!/__stone_x$/.test(w.id)) continue;
    // the laid crosswalk's two long edges, from the blocks up to its top
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, o = w.width_m / 2;
    const side = (p, k) => [p[0] - un * k, p[1] + ue * k];
    stoneEdgeSink.vertical(side(w.b, o), side(w.a, o), road - 0.02, w.y);
    stoneEdgeSink.vertical(side(w.a, -o), side(w.b, -o), road - 0.02, w.y);
  }
  // A gutter along every kerb round the stops, on the roadway's edge.
  const gutterSink = quadSink();
  for (const w of ringWalks) {
    const side = walkStreetSide(w); if (!side) continue;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 1)) continue;
    const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, o = side * (w.width_m / 2 + 0.3);
    const shift = p => [p[0] - un * o, p[1] + ue * o];
    gutterSink.flat(shift(w.a), shift(w.b), 0.6, road + 0.006, 0, 7.2);
  }
  // Chicago's raised grade: here and there a stretch of walk a step or two above its neighbours.
  const raisedSink = quadSink(), raisedFlagSink = quadSink();
  let pieces = 0;
  for (const w of ringWalks) {
    const flagged = flagWalks.includes(w);
    pieces += gradeSteps(w, { road, ground, top: flagged ? raisedFlagSink : raisedSink,
      faces: flagged ? stoneEdgeSink : plankEdgeSink, floors });
  }
  // T-3870: the Water Works' ground: flag walks from the gates to the doors, and dressed
  // blocks lying inside the kerb (WORKS_GROUND; the ground itself is laid with the yards).
  let worksWalks = 0, worksStones = 0;
  if (WORKS_GROUND.grounds.some(g => ringList.length && ringDistance(ringList, ...g.polygon[0]) <= radius + 100)) {
    const Yw = ground + 0.03;
    for (const { width, line } of WORKS_GROUND.walks) {
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const ue = (b[0] - a[0]) / L, un = (b[1] - a[1]) / L, h = i > 0 ? width / 2 : 0; // each leg runs back over the joint
        flagSink.flat([a[0] - ue * h, a[1] - un * h], b, width, Yw, 0, 0);
        worksWalks++;
      }
    }
    for (const [e, n, l, w, h, bearing] of WORKS_GROUND.stones) {
      const r = bearing * Math.PI / 180, ce = Math.cos(r), cn = Math.sin(r);
      const at = (x, y) => [e + ce * x - cn * y, n + cn * x + ce * y];
      const c = [at(-l / 2, -w / 2), at(l / 2, -w / 2), at(l / 2, w / 2), at(-l / 2, w / 2)]; // anticlockwise: each face looks out
      for (let i = 0; i < 4; i++) stoneEdgeSink.vertical(c[i], c[(i + 1) % 4], ground - 0.05, ground + h, i * l);
      stoneEdgeSink.flat(at(-l / 2, 0), at(l / 2, 0), w, ground + h);
      worksStones++;
    }
  }
  const flagQuads = flagSink.quads ? addMesh(sinkGeometry(flagSink, { upward: true }), newMaterial('1871_flags', 'flags', flagTile()),
    'flags', { order: DRESS_ORDER.flags, layers: ['flags'] }) : 0;
  const kerbstoneQuads = stoneEdgeSink.quads ? addMesh(sinkGeometry(stoneEdgeSink),
    newMaterial('1871_kerbstone', 'flags', flagTile(), 0.74, 0.88), 'kerbstones', { layers: ['kerbstones'] }) : 0;
  let raisedQuads = 0;
  if (plankEdgeSink.quads) {
    const material = newMaterial('1871_kerb_raised', 'kerb', tileTextures('kerb', px, anisotropy, made, textures));
    raisedQuads += addMesh(sinkGeometry(plankEdgeSink), material, 'raised_faces', { layers: ['raised_walks'] });
  }
  if (raisedSink.quads) {
    const material = newMaterial('1871_plank_raised', 'plank', tileTextures('plank', px, anisotropy, made, textures));
    raisedQuads += addMesh(sinkGeometry(raisedSink, { upward: true }), material, 'raised_walks', { order: DRESS_ORDER.raised, layers: ['raised_walks'] });
  }
  if (raisedFlagSink.quads) {
    const material = newMaterial('1871_flags_raised', 'flags', flagTile());
    raisedQuads += addMesh(sinkGeometry(raisedFlagSink, { upward: true }), material, 'raised_flags', { order: DRESS_ORDER.raisedFlags, layers: ['raised_walks'] });
  }
  // T-3845: the Samuels blocks, laid over their stretch of the wood-block roadway.
  const samuelsSink = quadSink();
  for (const w of walkSurfaces) {
    if (w.kind !== 'road') continue;
    const [e, n] = midpoint(w), street = streetOf(w.id);
    if (!SAMUELS_BLOCKS.some(b => street.startsWith(b.street) && e >= b.e[0] && e <= b.e[1] && n >= b.n[0] && n <= b.n[1])) continue;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 0.5)) continue;
    // rows run on from one ribbon to the next: u is the distance along the street from the map's origin
    samuelsSink.flat(w.a, w.b, w.width_m, (w.y ?? road) + 0.004, (w.a[0] * (w.b[0] - w.a[0]) + w.a[1] * (w.b[1] - w.a[1])) / L);
  }
  // T-3870: Lake Street west of Clark, worn out and not yet relaid: holes of muck in the
  // lanes (laid with the gutters, the same muck) and patches of new block (with the Samuels blocks).
  let wornHoles = 0, wornMends = 0;
  const wornSink = quadSink();
  for (const w of walkSurfaces) {
    if (w.kind !== 'road') continue;
    const [e, n] = midpoint(w), street = streetOf(w.id);
    const stretch = WORN_OUT_BLOCKS.find(b => street.startsWith(b.street) && e >= b.e[0] && e <= b.e[1] && n >= b.n[0] && n <= b.n[1]);
    if (!stretch) continue;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 2)) continue;
    const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, half = w.width_m / 2;
    const R = rng(hashString(w.id) ^ 0x3870), y = (w.y ?? road);
    const along0 = (w.a[0] * ue + w.a[1] * un);
    const lay = (rate, make) => {
      for (let s = R() / rate; s < L - 1; s += (0.4 + R() * 1.2) / rate) {
        const across = (R() < 0.5 ? -1 : 1) * (1 + R() * (half - 2.4)); // in the lanes, clear of the gutters
        const pe = w.a[0] + ue * s - un * across, pn = w.a[1] + un * s + ue * across;
        if (!nearStop(pe, pn)) continue;
        make(pe, pn, s, across);
      }
    };
    // a hole: two or three ragged pieces of muck, each a little turned, so it reads worn rather than cut
    lay(stretch.holes, (pe, pn) => {
      for (let p = 0, parts = 2 + (R() < 0.5 ? 1 : 0); p < parts; p++) {
        const turn = (R() - 0.5) * 0.9, ce = Math.cos(turn), cn = Math.sin(turn);
        const de = ue * ce - un * cn, dn = un * ce + ue * cn, len = 0.5 + R() * 1.6;
        const oe = pe + (R() - 0.5) * 1.2, on = pn + (R() - 0.5) * 0.8;
        wornSink.flat([oe - de * len / 2, on - dn * len / 2], [oe + de * len / 2, on + dn * len / 2], 0.35 + R() * 0.9, y + 0.006, oe, on);
      }
      wornHoles++;
    });
    // a patch of new block where the Board's men had mended it, cut square across a lane
    lay(stretch.mends, (pe, pn, s, across) => {
      const len = 2.5 + R() * 3;
      samuelsSink.flat([pe - ue * len / 2, pn - un * len / 2], [pe + ue * len / 2, pn + un * len / 2], 2 + R() * 1.4, y + 0.005, along0 + s - len / 2, across);
      wornMends++;
    });
  }
  const gutterQuads = gutterSink.quads ? addMesh(sinkGeometry(gutterSink, { upward: true }),
    newMaterial('1871_gutter', 'dirt', tileTextures('dirt', px, anisotropy, made, textures), 0.62, 0.55),
    'gutters', { order: DRESS_ORDER.gutters, layers: ['gutters'] }) : 0;
  // the muck in the holes: dark, wet and trodden in (its own material; laid only on the worn stretch round a stop)
  let wornQuads = 0;
  if (wornSink.quads) {
    const material = newMaterial('1871_worn_holes', 'dirt', tileTextures('dirt', px, anisotropy, made, textures), 1, 0.96);
    material.color.setRGB(0.56, 0.44, 0.31); material.envMapIntensity = 0.3; // muck and broken block, matt, no sky in it
    wornQuads = addMesh(sinkGeometry(wornSink, { upward: true }), material, 'worn_holes', { order: DRESS_ORDER.worn, layers: ['worn_holes'] });
  }
  let samuelsQuads = 0;
  if (samuelsSink.quads) {
    const material = newMaterial('1871_samuels', 'samuels', tileTextures('samuels', px, anisotropy, made, textures));
    addGrime(material, grimeTexture(), ...grimeTransform('samuels'), 0.55); // a season's traffic, not nine years'
    samuelsQuads = addMesh(sinkGeometry(samuelsSink, { upward: true }), material, 'samuels_blocks', { order: DRESS_ORDER.samuels, layers: ['samuels_blocks'] });
  }
  // The yard ground, under the streets, round the lawns that keep their grass; T-3870: lot by
  // lot (each vertex carries its place in the lot map, `lotuv`), and the Water Works' graded ground.
  let yardQuads = 0, layYardLots = null;
  if (ringList.length) {
    const yardSink = quadSink(), Y = ground + 0.012;
    const lots = yardLotMap(YARD_LOT_CELL_M[detail] ?? 2);
    for (const box of YARD_GROUND) {
      // each box less the lawns inside it: every lawn cuts each rectangle left into up to four round it
      let rects = [[box.e[0], box.e[1], box.n[0], box.n[1]]];
      for (const k of YARD_KEEP) {
        rects = rects.flatMap(([e0, e1, n0, n1]) => {
          const he0 = Math.max(e0, k.e[0]), he1 = Math.min(e1, k.e[1]), hn0 = Math.max(n0, k.n[0]), hn1 = Math.min(n1, k.n[1]);
          if (he0 >= he1 || hn0 >= hn1) return [[e0, e1, n0, n1]];
          return [[e0, e1, n0, hn0], [e0, e1, hn1, n1], [e0, he0, hn0, hn1], [he1, e1, hn0, hn1]]
            .filter(([a, b, c, d]) => b > a && d > c);
        });
      }
      for (const [e0, e1, n0, n1] of rects) yardSink.rect(e0, e1, n0, n1, Y);
    }
    for (const g of WORKS_GROUND.grounds) if (ringDistance(ringList, ...g.polygon[0]) <= radius + 100) yardSink.poly(g.polygon, Y);
    // Kevin 2026-12-10 ("walking around the train area north of the ballfields there is still
    // a lot of flashy terrain"): a box is two triangles up to a kilometre across, laid 12 mm over
    // the earth, and from corners that far off a GPU's depth wanders by more than that as the
    // visitor walks. Cut to 64 m (split-long-edges.js, crack-free), about 1,600 more triangles.
    const geometry = yardSink.quads ? splitLongEdges(sinkGeometry(yardSink, { upward: true }), () => YARD_EDGE_MAX_M).geometry : null;
    // all 1s still, on the shared page buffer (shared-ones.js)
    if (geometry) geometry.setAttribute('_confidence', onesAttribute(geometry.getAttribute('position').count));
    if (geometry) geometry.setAttribute('lotuv', new THREE.Float32BufferAttribute(lots.uvs(geometry.getAttribute('position').array), 2));
    const material = newMaterial('1871_yard', 'yard', tileTextures('yard', px, anisotropy, made, textures));
    addYardPatches(material, lots.uniforms);
    yardQuads = addMesh(geometry, material, 'yard_ground', { order: DRESS_ORDER.yard, layers: ['yard_ground'] });
    lots.mask(walkSurfaces);
    layYardLots = footprints => {
      const t0 = globalThis.performance?.now?.() ?? 0;
      const texture = lots.lay(footprints);
      if (texture) census.yardLots = { ...lots.census, ms: Math.round((globalThis.performance?.now?.() ?? 0) - t0) };
      return texture;
    };
  }
  const census = { detail, dressed: dressed.size, decals, edgeQuads: quads, tilePx: px,
    flagWalks: flagWalks.length, stoneCrossings: stoneCrossings.length, flagQuads, kerbstoneQuads, gutterQuads,
    raisedPieces: pieces, raisedQuads, floorRibbons: floors.length, yardQuads, samuelsQuads, ringWalks: ringWalks.length,
    wornHoles, wornMends, wornQuads, worksWalks, worksStones };
  return { textures, materials, meshes: out, floors, census, layYardLots };
}

/**
 * T-3870: the lot map over the YARD_GROUND boxes, one RGBA texel a cell, the boxes stacked
 * in one texture. `uvs(positions)` gives each yard vertex its place in it (the Water Works'
 * ground, in no box, gets -1: graded ground, no lots); `mask(walkSurfaces)` takes the streets
 * and their walks out; `lay(footprints)` gives each cell to its building and returns the
 * texture. R: the lot's tone; G: fence edges in the high nibble, adjacent foundations in the low (E 1, W 2, N 4, S 8); B: its ground
 * (0 common, 1 trodden earth, 2 cinders and ash, 3 sand and gravel) x 85; A: 255 in a lot.
 */
function yardLotMap(cell) {
  const boxes = []; let W = 0, H = 0;
  for (const box of YARD_GROUND) {
    const w = Math.ceil((box.e[1] - box.e[0]) / cell), h = Math.ceil((box.n[1] - box.n[0]) / cell);
    boxes.push({ e0: box.e[0], n0: box.n[0], e1: box.e[1], n1: box.n[1], w, h, row: H });
    W = Math.max(W, w); H += h;
  }
  const street = new Uint8Array(W * H), valid = new Uint8Array(W * H);
  for (const b of boxes) for (let j = 0; j < b.h; j++) valid.fill(1, (b.row + j) * W, (b.row + j) * W + b.w);
  const inBox = c => valid[c] === 1;
  const uniforms = { yardLots: { value: null }, yardLotSize: { value: [W, H] }, yardLotOn: { value: 0 }, yardLotCell: { value: cell } };
  const census = { cell, w: W, h: H, lots: 0, cells: 0, streetCells: 0 };
  const boxAt = (e, n, pad = 0.01) => boxes.find(b => e >= b.e0 - pad && e <= b.e1 + pad && n >= b.n0 - pad && n <= b.n1 + pad);
  // every cell whose centre lies in a rectangle of `width` about a→b (pad widens it)
  const cellsOf = (a, b, width, visit) => {
    const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn); if (!(L > 0.01)) return;
    const ue = de / L, un = dn / L, hw = width / 2;
    const e0 = Math.min(a[0], b[0]) - hw, e1 = Math.max(a[0], b[0]) + hw, n0 = Math.min(a[1], b[1]) - hw, n1 = Math.max(a[1], b[1]) + hw;
    for (const bx of boxes) {
      if (e1 < bx.e0 || e0 > bx.e1 || n1 < bx.n0 || n0 > bx.n1) continue;
      const i0 = Math.max(0, Math.floor((e0 - bx.e0) / cell)), i1 = Math.min(bx.w - 1, Math.floor((e1 - bx.e0) / cell));
      const j0 = Math.max(0, Math.floor((n0 - bx.n0) / cell)), j1 = Math.min(bx.h - 1, Math.floor((n1 - bx.n0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const ce = bx.e0 + (i + 0.5) * cell - a[0], cn = bx.n0 + (j + 0.5) * cell - a[1];
        const t = ce * ue + cn * un, o = -ce * un + cn * ue;
        if (t >= -0.01 && t <= L + 0.01 && Math.abs(o) <= hw) visit((bx.row + j) * W + i);
      }
    }
  };
  return {
    uniforms, census,
    uvs(pos) { // per quad, by its centre's box (two boxes share an edge)
      const uv = new Float32Array(pos.length / 3 * 2);
      for (let q = 0; q < pos.length / 3; q += 4) {
        let ce = 0, cn = 0;
        for (let v = q; v < q + 4; v++) { ce += pos[v * 3] / 4; cn -= pos[v * 3 + 2] / 4; }
        const b = boxAt(ce, cn, 0);
        for (let v = q; v < q + 4; v++) {
          if (!b) { uv[v * 2] = -1; uv[v * 2 + 1] = -1; continue; }
          const e = Math.min(b.e1, Math.max(b.e0, pos[v * 3])), n = Math.min(b.n1, Math.max(b.n0, -pos[v * 3 + 2]));
          uv[v * 2] = (e - b.e0) / cell / W; uv[v * 2 + 1] = (b.row + (n - b.n0) / cell) / H;
        }
      }
      return uv;
    },
    mask(walkSurfaces) {
      for (const w of walkSurfaces) {
        if (w.kind !== 'road' && w.kind !== 'walk') continue;
        cellsOf(w.a, w.b, w.width_m + 0.2, k => { street[k] = 1; });
      }
      census.streetCells = street.reduce((s, v) => s + v, 0);
    },
    lay(footprints) {
      const owner = new Int32Array(W * H), dist = new Uint16Array(W * H).fill(65535), queue = new Int32Array(W * H);
      const ids = [];
      for (const f of footprints ?? []) {
        const pts = f?.pts; if (!pts || pts.length < 3) continue;
        const es = pts.map(p => p[0]), ns = pts.map(p => p[1]);
        const e0 = Math.min(...es), e1 = Math.max(...es), n0 = Math.min(...ns), n1 = Math.max(...ns);
        let k = 0;
        for (const bx of boxes) {
          if (e1 < bx.e0 || e0 > bx.e1 || n1 < bx.n0 || n0 > bx.n1) continue;
          if (!k) { ids.push(String(f.id ?? `${e0},${n0}`)); k = ids.length; }
          const i0 = Math.max(0, Math.floor((e0 - bx.e0) / cell)), i1 = Math.min(bx.w - 1, Math.floor((e1 - bx.e0) / cell));
          const j0 = Math.max(0, Math.floor((n0 - bx.n0) / cell)), j1 = Math.min(bx.h - 1, Math.floor((n1 - bx.n0) / cell));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const c = (bx.row + j) * W + i;
            if (owner[c] || !insidePolygon(bx.e0 + (i + 0.5) * cell, bx.n0 + (j + 0.5) * cell, pts)) continue;
            owner[c] = k;
          }
        }
      }
      if (!ids.length) return null;
      // Each building's lot runs straight back from it, its own width, to the street, the next
      // building or the lot running back to meet it (the nearer wins), both ways from a footprint
      // that does not say which way it faces. A rectangle's corners come width first (city-context.js).
      const reach = YARD_LOT_REACH_M, step = cell / 2, near = new Float32Array(W * H).fill(Infinity);
      const fp = owner.slice();
      const cellAt = (e, n) => {
        const bx = boxAt(e, n, 0); if (!bx) return -1;
        return (bx.row + Math.min(bx.h - 1, Math.floor((n - bx.n0) / cell))) * W + Math.min(bx.w - 1, Math.floor((e - bx.e0) / cell));
      };
      for (const f of footprints ?? []) {
        const pts = f?.pts; if (!pts || pts.length !== 4) continue;
        const c0 = cellAt((pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2), k = c0 >= 0 ? fp[c0] : 0;
        if (!k) continue;
        const w = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), d = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
        if (!(w > 1 && d > 1)) continue;
        const ux = [(pts[1][0] - pts[0][0]) / w, (pts[1][1] - pts[0][1]) / w], uz = [(pts[2][0] - pts[1][0]) / d, (pts[2][1] - pts[1][1]) / d];
        const ce = (pts[0][0] + pts[2][0]) / 2, cn = (pts[0][1] + pts[2][1]) / 2;
        for (let x = -w / 2 + step / 2; x < w / 2; x += step) for (const dir of [1, -1]) {
          // the free run to the street or the next building; a lot takes the near half of a long one
          const at = t => { const z = dir * (d / 2 + t); return cellAt(ce + ux[0] * x + uz[0] * z, cn + ux[1] * x + uz[1] * z); };
          let free = 0;
          for (; free <= 2 * reach; free += step) { const c = at(free); if (c < 0 || street[c] || (fp[c] && fp[c] !== k)) break; }
          const end = Math.min(reach, free > reach ? free / 2 : free);
          for (let t = 0; t < end; t += step) {
            const c = at(t);
            if (fp[c] || t >= near[c]) continue;
            near[c] = t; owner[c] = k;
          }
        }
      }
      // what no lot reaches (the gaps between buildings, the corners) goes to its nearest lot, a little way
      let head = 0, tail = 0;
      for (let c = 0; c < W * H; c++) if (owner[c]) { dist[c] = 0; queue[tail++] = c; }
      const spread = Math.ceil(12 / cell);
      while (head < tail) {
        const c = queue[head++], i = c % W, dd = dist[c] + 1;
        if (dd > spread) continue;
        for (const m of [i + 1 < W ? c + 1 : -1, i > 0 ? c - 1 : -1, c + W < W * H ? c + W : -1, c - W]) {
          if (m < 0 || owner[m] || street[m] || !inBox(m)) continue;
          owner[m] = owner[c]; dist[m] = dd; queue[tail++] = m;
        }
      }
      // a fence where a lot meets another lot or the street; a one-cell stretch of fence is a step
      // in a ragged line between two lots, not a fence anyone built, and is left out
      const other = (c, m) => m >= 0 && m < W * H && inBox(m) && (street[m] || (owner[m] && owner[m] !== owner[c]));
      const sideBits = c => {
        if (!owner[c] || street[c]) return 0;
        const i = c % W;
        return (i + 1 < W && other(c, c + 1) ? 1 : 0) | (i > 0 && other(c, c - 1) ? 2 : 0) | (other(c, c + W) ? 4 : 0) | (other(c, c - W) ? 8 : 0);
      };
      const raw = new Uint8Array(W * H);
      for (let c = 0; c < W * H; c++) raw[c] = sideBits(c);
      const edges = c => {
        const b = raw[c], i = c % W; let keep = 0;
        if (b & 1 && ((c + W < W * H && raw[c + W] & 1) || (c - W >= 0 && raw[c - W] & 1))) keep |= 1;
        if (b & 2 && ((c + W < W * H && raw[c + W] & 2) || (c - W >= 0 && raw[c - W] & 2))) keep |= 2;
        if (b & 4 && ((i + 1 < W && raw[c + 1] & 4) || (i > 0 && raw[c - 1] & 4))) keep |= 4;
        if (b & 8 && ((i + 1 < W && raw[c + 1] & 8) || (i > 0 && raw[c - 1] & 8))) keep |= 8;
        return keep * 16;
      };
      const data = new Uint8Array(W * H * 4), tone = ids.map(id => hashString(id));
      for (let c = 0; c < W * H; c++) {
        const k = owner[c]; if (!k || street[c]) continue;
        const h = tone[k - 1], pick = (h >>> 8) % 100;
        const ground = pick < 56 ? 1 : pick < 72 ? 2 : pick < 86 ? 3 : 1;
        // Carry the footprint boundary already sampled by this lot.
        // The same owner must occupy the adjacent footprint cell.
        const i = c % W;
        let wall = 0;
        if (!fp[c]) {
          if (i+1<W && fp[c+1]===k) wall |= 1;
          if (i>0 && fp[c-1]===k) wall |= 2;
          if (fp[c+W]===k) wall |= 4;
          if (fp[c-W]===k) wall |= 8;
        }
        data[c * 4 + 1] = edges(c) | wall;
        data[c * 4] = h & 255; data[c * 4 + 2] = ground * 85; data[c * 4 + 3] = 255;
        census.cells++;
      }
      census.lots = ids.length;
      const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      texture.magFilter = texture.minFilter = THREE.NearestFilter; texture.generateMipmaps = false;
      texture.colorSpace = THREE.NoColorSpace; texture.needsUpdate = true;
      uniforms.yardLots.value = texture; uniforms.yardLotOn.value = 1;
      return texture;
    },
  };
}
function insidePolygon(x, y, polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
}

/** Which side of a walk the street is on: 1 left of a→b, -1 right, from its id's `_walk_<side>`; null when unknown. */
function walkStreetSide(w) {
  const s = /_walk_(-?1)(?:_\d+)?$/.exec(w.id ?? '')?.[1];
  // The generator's side of the centreline (-1 right, 1 left of the street's run,
  // which runs the same way as the walk): a right-hand walk has the street on its left.
  return s === '-1' ? 1 : s === '1' ? -1 : null;
}

/**
 * Raise stretches of one walk a riser or two (0.17 m each) above the rest, with a
 * step at each end: the walk is cut into frontages 7 to 22 m long from a seed of its
 * id (its first and last 3 m always stay at the walk's own height, where it meets
 * the corner and the crossing), and about one frontage in four stands up, never two
 * side by side. Pushes the tops to `top`, the risers and side faces to `faces`, and
 * each level's floor ribbon to `floors`. Returns the number of raised stretches.
 */
export function gradeSteps(w, { road = 3.23, ground = 3.2, top, faces, floors }) {
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  if (!(L >= 20)) return 0;
  const side = walkStreetSide(w);
  if (!side) return 0;
  const R = rng(hashString(w.id ?? `${w.a}`));
  const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, half = w.width_m / 2;
  const at = (s, o = 0) => [w.a[0] + ue * s - un * o, w.a[1] + un * s + ue * o]; // o > 0: left of a→b
  let s = 3, raisedBefore = false, count = 0;
  while (s < L - 3) {
    let s1 = Math.min(s + 7 + R() * 15, L - 3);
    if (L - 3 - s1 < 5) s1 = L - 3;
    const raise = !raisedBefore && R() < 0.26 && s1 - s >= 5;
    const steps = R() < 0.7 ? 1 : 2;
    if (raise) {
      count++;
      for (let j = 1; j <= steps; j++) {
        const a = s + (j - 1) * TREAD_M, b = s1 - (j - 1) * TREAD_M, y0 = w.y + (j - 1) * RISER_M, y1 = w.y + j * RISER_M;
        floors?.push({ a: at(a), b: at(b), width_m: w.width_m, y: +y1.toFixed(3) });
        // its street face from the roadway (the first level) and its lot face from the ground, just proud of the kerb
        const streetO = side * (half + 0.012), lotO = -side * (half + 0.012);
        const base = j === 1;
        if (side > 0) { faces.vertical(at(b, streetO), at(a, streetO), base ? road - 0.02 : y0, y1, a); faces.vertical(at(a, lotO), at(b, lotO), base ? ground - 0.02 : y0, y1, a); }
        else { faces.vertical(at(a, streetO), at(b, streetO), base ? road - 0.02 : y0, y1, a); faces.vertical(at(b, lotO), at(a, lotO), base ? ground - 0.02 : y0, y1, a); }
        // the risers at both ends
        faces.vertical(at(a, half), at(a, -half), y0, y1, 0); faces.vertical(at(b, -half), at(b, half), y0, y1, 0);
        // the treads: the whole top on the highest level, else the two step treads
        if (j === steps) top.flat(at(a), at(b), w.width_m, y1 + 0.002, a);
        else { top.flat(at(a), at(a + TREAD_M), w.width_m, y1 + 0.002, a); top.flat(at(b - TREAD_M), at(b), w.width_m, y1 + 0.002, b - TREAD_M); }
      }
    }
    raisedBefore = raise;
    s = s1;
  }
  return count;
}

/**
 * The vertical faces of the raised walks and the steps at the crossings, from the
 * floor ribbons: a kerb board along each walk's street side (from the roadway up to
 * the walk), and — above `light` — its lot-side board (from the ground) and its end
 * risers; and at each end of a crossing, a step half way between the two. With a
 * `sink`, the faces are added to it and nothing is returned.
 */
export function walkEdgeGeometry(surfaces, { road = 3.23, ground = 3.2, walk = 3.38, light = false, sink = null, decking = null } = {}) {
  const S = sink ?? quadSink();
  for (const w of surfaces) {
    if (w.kind !== 'walk' && w.kind !== 'crossing') continue;
    const [a, b] = [w.a, w.b], de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
    if (!(L > 0.01)) continue;
    const ue = de / L, un = dn / L, half = w.width_m / 2;
    const side = (p, o) => [p[0] - un * o, p[1] + ue * o]; // o > 0: left of a→b
    if (w.kind === 'walk') {
      const la = side(a, half), lb = side(b, half), ra = side(a, -half), rb = side(b, -half);
      const streetLeft = walkStreetSide(w) === 1;
      // Kerb toward the street, from the roadway; lot side from the ground.
      const [start, end] = streetLeft ? [lb, la] : [ra, rb];
      if (decking?.has(w) && walkStreetSide(w)) S.plankEdge(start, end, road - 0.02, w.y);
      else S.vertical(start, end, road - 0.02, w.y);
      if (!light) {
        if (streetLeft) S.vertical(ra, rb, ground - 0.02, w.y); else S.vertical(lb, la, ground - 0.02, w.y);
        S.vertical(la, ra, road - 0.02, w.y); S.vertical(rb, lb, road - 0.02, w.y); // end risers
      }
    } else {
      // A step at each end, 0.35 m out from the walk and half way down.
      const yStep = (w.y + walk) / 2;
      const d = Math.min(0.35, L / 4);
      for (const [p, dir] of [[a, 1], [b, -1]]) {
        const q = [p[0] + ue * d * dir, p[1] + un * d * dir];
        S.flat(p, q, w.width_m, yStep);
        const l = side(q, half), r = side(q, -half);
        if (dir > 0) S.vertical(r, l, w.y - 0.01, yStep); else S.vertical(l, r, w.y - 0.01, yStep);
      }
    }
  }
  return sink ? null : sinkGeometry(S);
}
