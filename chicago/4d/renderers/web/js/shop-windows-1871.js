/**
 * shop-windows-1871.js — T-4180: goods in the 1871 shop windows, by the shop's trade.
 *
 * The critic's mobile frames of State and Lake Streets (2026-12-13): "flat empty shop windows".
 * Before this, a shop's plate glass showed one of two things: a generic show of boxes and jars at
 * its sill (about half the shops), or a holland blind let down (the rest). Now a shop window is
 * dressed for its trade, as the period's stores dressed them: a dry goods house's bolts of cloth
 * stood on end with a length draped from the rod, a hatter's crowns on shelves, a hardware store's
 * kegs and pails with tools hung above, a bookseller's spines, a china shop's plates stood on
 * edge and its jugs, a grocer's tins and jars, a druggist's or a wine room's bottles under the
 * show globes, a boot and shoe store's boots in pairs. An office, a bank or an eating house keeps
 * its blind (kind 0).
 *
 * On the generic fronts the goods are drawn in the glass's own fragment shader
 * (city-weather-1871.js cwPaneContent), in front of the room fake-rooms-1871.js puts behind the
 * pane: the procedural "card" for each kind below. Which kind: a detail front's (city-fronts.js)
 * shop glass carries it in its colour's green (`showGreen`, SHOW_BINS bins, as the pane's blue
 * carries its room kind), from the trade its signs letter (city-signs-1871.js plans: the firm's
 * directory trade, else the street's trade); a front no plan reaches, and the kit stand-ins'
 * shops, take a kind from their own seed.
 *
 * What is ours (L-1871-city-weathering-4025, reconstruction): which goods stand in which window
 * and their colours. The trades are the directory's (L-1871-directory-signs); the period's
 * photographs show dressed windows of these kinds, not these windows.
 */

export const SHOP_WINDOWS_PATCH = 'shop-windows-4180';

/** The window shows, in the order the shader numbers them. 0: no show (an office's blind). */
export const SHOW_KINDS = ['none', 'general', 'dry_goods', 'hats', 'hardware', 'books', 'crockery', 'groceries', 'bottles', 'boots'];
/** A shop glass's green carries its show over this many bins (8-bit colour keeps them apart). */
export const SHOW_BINS = 16;

// Matched in order against the trade as its board letters it (city-signs-1871.js tradeWords).
const SHOW_OF = [
  ['none', /\b(BANK|BANKING|BANKERS|INSURANCE|REAL ESTATE|OFFICE|LAW(?!\s+BOOKS)|ATTORNEY|DENTIST|PHYSICIAN|BARBER|RESTAURANT|EATING|HOTEL|MEALS|DINING|BILLIARD|OYSTER HOUSE|EXCHANGE|COMMISSION|TELEGRAPH|EXPRESS|AGENC|LAUNDRY|BATHS|CONSTABLE|JUSTICE|COAL|WOOD YARD|LUMBER|PAINTERS?\b|LIVERY|UNDERTAK|AGENTS?|BROKERS?|STABLES?|BOARDING|ROOF\w*|AUCTION\w*)/],
  ['hats', /\b(HATS?|HATTERS?|CAPS?|FURS?|FURRIERS?|BONNETS?|MILLINER\w*|STRAW|UMBRELLAS?)\b/],
  ['boots', /\b(BOOTS?|SHOES?|LEATHER|SADDL\w*|HARNESS|TRUNKS?|GLOVES?|FINDINGS)\b/],
  ['books', /\b(BOOKS?|BOOKSELLERS?|STATIONERY|STATIONERS?|PAPER|MUSIC\w*|PIANOS?|ORGANS?|PRINTS?|PRINTERS?|ENGRAV\w*|PHOTOGRAPH\w*|NEWS\w*|PICTURES?|LOOKING GLASSES|FRAMES|ART|MAPS?)\b/],
  ['crockery', /\b(CROCKERY|CHINA|GLASS(?:WARE)?|LAMPS?|KEROSENE|POTTERY|EARTHEN\w*|FANCY|TOYS?|VARIETY|JEWEL\w*|WATCH\w*|CLOCKS?|SILVER\w*|PLATED)\b/],
  ['bottles', /\b(DRUGS?|DRUGGISTS?|CHEMISTS?|APOTHECAR\w*|MEDICINES?|LIQUORS?|WINES?|SALOONS?|SAMPLE ROOM|LAGER|BEER|ALES?|SPIRITS|CIGARS?|SEGARS?|TOBACCO\w*|PERFUM\w*)\b/],
  ['groceries', /\b(GROCER\w*|PROVISIONS?|TEAS?|COFFEES?|SPICES?|CONFECTION\w*|CANDY|FRUITS?|BUTTER|CHEESE|SEEDS?|FLOUR|BAKER\w*|MEATS?|BUTCHERS?|OYSTERS?|FISH)\b/],
  ['dry_goods', /\b(DRY GOODS|CLOTH\w*|TAILORS?|GENTS'? FURNISHING|CARPETS?|TRIMMINGS?|LACES?|SILKS?|WOOLL?ENS?|NOTIONS|HOSIERY|SHIRTS?|DRESS\w*|UPHOLSTER\w*|BEDDING|FEATHERS|YANKEE|LINENS?|SHAWLS?|CLOAKS?|CURTAINS?|SHADES)\b/],
  ['hardware', /\b(HARDWARE|TOOLS?|STOVES?|TIN\w*|IRON|CUTLERY|NAILS?|PLUMB\w*|GAS FITT\w*|SAFES?|SEWING MACHINES?|AGRICULTURAL|GUNS?|LOCKS?|BRASS|COPPER|WIRE|MACHIN\w*|SCALES?|PAINTS?|OILS?|HOUSE FURNISHING|FIXTURES|INSTRUMENTS)\b/],
];

/** The show a trade's window is dressed with (an index into SHOW_KINDS); 'general' where no word answers. */
export function showOfTrade(trade) {
  const t = String(trade ?? '').toUpperCase();
  if (!t.trim()) return -1;
  for (const [kind, re] of SHOW_OF) if (re.test(t)) return SHOW_KINDS.indexOf(kind);
  return SHOW_KINDS.indexOf('general');
}

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** A front's show: its trade's, else one of the goods kinds by its id (never 'none': a shop without a board still shows its goods). */
export function showOf(trade, id) {
  const k = showOfTrade(trade);
  if (k >= 0) return k;
  return 1 + (hash(`${id}:show`) % (SHOW_KINDS.length - 1));
}

/** A shop glass's colour green for show `kind`, `u` (0..1) a seed kept inside the bin. */
export const showGreen = (kind, u = 0.5) => 0.5 + 0.5 * ((Math.max(0, Math.min(SHOW_BINS - 1, kind)) + 0.2 + 0.6 * u) / SHOW_BINS);
/** What the shader reads back from a green (as city-weather-1871.js decodes s1). */
export const showOfGreen = (g) => Math.floor(Math.min(1, Math.max(0, (g - 0.5) * 2)) * SHOW_BINS);

// The generic fronts and Booksellers' Row use the same leather, cloth, gilt and prints.
const SW_TOOLS = /* glsl */`
float swH(vec2 g) { return fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453); }
/** a box from lo to hi in a cell's own 0..1 frame (soft by a few hundredths) */
float swBox(vec2 f, vec2 lo, vec2 hi) { vec2 a = step(lo, f) * step(f, hi); return a.x * a.y; }
void swBooks(vec2 l, float z, float s2, out vec3 col, out float cov, out float shelf) {
    // a bookseller's: shelves of spines, leather and cloth, gilt lines across them; prints at the sill
    float rows = 4.0;
    float ry = z * rows, row = floor(ry);
    float n = 26.0 + 8.0 * fract(row * 0.61 + s2);
    vec2 g = vec2(floor(l.x * n), row);
    vec2 f = vec2(fract(l.x * n), fract(ry));
    float h = swH(g + s2 * 19.0);
    vec3 spine = h < 0.25 ? vec3(0.15, 0.06, 0.03) : h < 0.42 ? vec3(0.17, 0.04, 0.04) : h < 0.58 ? vec3(0.04, 0.08, 0.05)
      : h < 0.72 ? vec3(0.025) : h < 0.86 ? vec3(0.22, 0.17, 0.1) : vec3(0.05, 0.06, 0.13);
    float tall = 0.15 + 0.25 * fract(h * 3.7);
    float gilt = (step(abs(f.y - (tall + 0.12)), 0.025) + step(abs(f.y - 0.8), 0.02)) * step(0.4, fract(h * 9.1));
    col = mix(spine, vec3(0.34, 0.25, 0.08), gilt);
    cov = step(tall, f.y) * step(0.1, f.x) * step(row, 2.5);
    // the sill's prints and cards stood up against the glass
    float print = swBox(vec2(fract(l.x * 4.0 + s2), z), vec2(0.15, 0.78), vec2(0.85, 1.0)) * step(2.5, row);
    float ph = swH(vec2(floor(l.x * 4.0 + s2), 9.0));
    col = mix(col, mix(vec3(0.42, 0.4, 0.34), vec3(0.06), step(0.45, fract(l.x * 60.0 * ph + z * 17.0)) * 0.35), print);
    cov = max(cov, print);
    shelf = step(0.94, f.y) * step(row, 2.5);
}
`;

// T-4893. The 1871 directory places Keen & Cooke, S. C. Griggs and Western News at
// 113–123 State (booksellers_row_1871). Andreas II p. 484 gives the plate glass, not
// its contents. As in L-1871-city-weathering-4025, the display and colours are ours.
// Leave the middle two lights of each six-bay shop clear for its entry. The GLB's
// opaque backs sit 40 cm behind the glass, giving the shelves real parallax.
export function bookWindowCoordinates(sidecar, positions) {
  const block = sidecar.attributes.composition.value.blocks[0];
  const shop = block.faces.W.storeys[0];
  const bays = shop.bays.at;
  // _dark_panel in landmark_1871.py extends a panel 35 cm past the jambs.
  const half = shop.w / 2 + 0.35;
  const bytes = new Uint8Array(positions.count * 4);
  for (let i = 0; i < positions.count; i++) {
    const height = positions.getY(i) - shop.sill;
    if (height < -0.01 || height >= block.storeys[0]) continue;
    const along = block.box[3] + positions.getZ(i);
    const bay = bays.findIndex(at => Math.abs(along - at) <= half + 0.01);
    if (bay < 0 || bay % 6 === 2 || bay % 6 === 3) continue;
    bytes[4 * i] = along < bays[bay] ? 0 : 255;
    bytes[4 * i + 1] = Math.round(255 * height / block.storeys[0]);
    bytes[4 * i + 2] = bay + 1;
  }
  return bytes;
}

export const BOOK_WINDOW_GLSL = /* glsl */`
${SW_TOOLS}
varying vec3 vBookWindow;
vec3 swBookWindow(vec3 room) {
  float bay = floor(vBookWindow.z * 255.0 + 0.5);
  float s2 = fract(bay * 0.618034);
  // Keep the books at eye height. Fade small spines to their mean before they shimmer.
  vec2 l = vec2((vBookWindow.x - 0.5) * 1.36 + 0.5, vBookWindow.y);
  float z = (0.36 + 0.045 * s2 - l.y) / 0.26;
  float detail = 1.0 - smoothstep(0.007, 0.025, fwidth(l.x));
  if (bay < 0.5 || z < -0.03 || l.x < -0.025 || l.x > 1.025) return room;
  // A walnut case with a raised lip and solid plinth below the prints.
  vec3 timber = vec3(0.125, 0.060, 0.026);
  if (z < 0.0 || abs(l.x - 0.5) > 0.5 || z >= 1.0) {
    float bevel = step(z, -0.022) + step(abs(z - 1.008), 0.008);
    return timber * (0.83 + 0.8 * bevel);
  }
  vec3 average = mix(vec3(0.082, 0.054, 0.035), vec3(0.22, 0.20, 0.17), step(0.78, z));
  if (detail <= 0.0) return average;
  vec3 col;
  float cov, shelf;
  swBooks(l, z, s2, col, cov, shelf);
  vec3 books = mix(room, col * 1.25, cov);
  return mix(average, mix(books, timber, shelf), detail);
}
`;

/**
 * The shader. swShow: a shop window's goods for show `kind` at `l` (0..1 across the pane, 0 at its
 * head to 1 at its sill), seeded by `s2`, over `room` (the room behind, linear); `keep` how much
 * of the room (and its lamplight) still shows. The goods stand in the show's lower part (from
 * `from` down) on a stand and shelves; some kinds also hang goods from the rod at the head.
 */
export const SW_FRAG = /* glsl */`
${SW_TOOLS}
vec3 swShow(vec2 l, float kind, float s2, float grain, vec3 room, float lamp, out float keep, out vec3 spill) {
  // T-4855. The display stays in front of the room seen in parallax. Only a lit
  // window borrows light, and the glass and china catch it as the eye moves.
  spill = vec3(0.0);
  float relief = 1.0, shine = 0.0;
  // Let the distant forms keep their original mean window glow.
  float nearLamp = lamp * (1.0 - smoothstep(8.0, 22.0, length(vViewPosition)));
  float eye = 0.0;
  if (nearLamp > 0.0 && (kind == 6.0 || kind == 8.0)) {
    vec3 V = cameraPosition - vCwP;
    eye = dot(V.xz, vec2(vCwN.z, -vCwN.x)) / max(length(V), 0.01);
  }
  float from = uFrOn > 0.5 ? 0.42 : 0.18;
  float z = (l.y - from) / (1.0 - from);           // 0 at the show's top, 1 at the sill
  float inShow = step(0.0, z);
  vec3 col = vec3(0.0);
  float cov = 0.0;
  float shelf = 0.0;
  if (kind < 1.5) {
    // general: shelves of bolts, boxes and jars (T-4144's show)
    float rows = 3.0 + floor(s2 * 2.0);
    float ry = z * rows, row = floor(ry);
    float n = 12.0 + 6.0 * fract(row * 0.37 + s2);
    vec2 g = vec2(floor(l.x * n), row);
    float h = swH(g + s2 * 17.0);
    col = h < 0.2 ? vec3(0.11, 0.04, 0.03) : h < 0.36 ? vec3(0.04, 0.05, 0.08) : h < 0.55 ? vec3(0.12, 0.1, 0.07)
      : h < 0.66 ? vec3(0.05, 0.07, 0.04) : h < 0.78 ? vec3(0.16, 0.15, 0.13) : vec3(0.02);
    cov = step(1.0 - (0.45 + 0.5 * fract(h * 7.3)), fract(ry)) * step(0.06, fract(l.x * n)) * step(0.2, h);
    shelf = step(0.93, fract(ry));
  } else if (kind < 2.5) {
    // dry goods: bolts of cloth stood on end in two tiers, a length draped from the rod at the head
    float tier = step(0.5, z);
    float n = 7.0 + floor(s2 * 4.0) + tier * 2.0;
    float x = l.x * n + tier * 0.5;
    vec2 g = vec2(floor(x), tier);
    float h = swH(g + s2 * 31.0);
    vec3 cloth = h < 0.18 ? vec3(0.05, 0.06, 0.16) : h < 0.32 ? vec3(0.22, 0.05, 0.04) : h < 0.46 ? vec3(0.13, 0.09, 0.06)
      : h < 0.6 ? vec3(0.2, 0.18, 0.13) : h < 0.72 ? vec3(0.06, 0.1, 0.06) : h < 0.86 ? vec3(0.3, 0.28, 0.24) : vec3(0.025);
    float fx = fract(x), top = mix(0.06, 0.5, tier) + 0.12 * fract(h * 5.1);
    col = cloth * (0.75 + 0.3 * sin(fx * 3.1416));
    cov = step(0.08, fx) * step(fx, 0.92) * step(top, z) * step(z, tier > 0.5 ? 1.0 : 0.56);
    shelf = step(0.95, z);
    // the drape: a swag of one cloth from the rod across the window's head
    float sw = fract(l.x * 2.0 + s2);
    float hang = 0.05 + 0.13 * (1.0 - (2.0 * sw - 1.0) * (2.0 * sw - 1.0));
    float dh = swH(vec2(floor(l.x * 2.0 + s2), 7.0) + s2);
    vec3 drape = (dh < 0.5 ? vec3(0.24, 0.05, 0.05) : vec3(0.06, 0.07, 0.17)) * (0.8 + 0.25 * sin(l.x * 40.0));
    float onDrape = step(l.y, hang) * step(0.02, l.y);
    col = mix(col * inShow, drape, onDrape);
    cov = max(cov * inShow, onDrape);
    inShow = 1.0;
  } else if (kind < 3.5) {
    // a hatter's: rows of crowns on their shelves, each with its brim and band
    float rows = 3.0;
    float ry = z * rows, row = floor(ry);
    float n = 5.0 + floor(s2 * 2.0);
    vec2 g = vec2(floor(l.x * n + row * 0.5), row);
    vec2 f = vec2(fract(l.x * n + row * 0.5), fract(ry));
    float h = swH(g + s2 * 13.0);
    vec3 felt = h < 0.4 ? vec3(0.018) : h < 0.6 ? vec3(0.12, 0.08, 0.05) : h < 0.78 ? vec3(0.17, 0.15, 0.12) : h < 0.9 ? vec3(0.09, 0.09, 0.09) : vec3(0.36, 0.3, 0.17);
    float tall = h < 0.4 ? 0.22 : 0.42;   // a silk hat's tall crown, a felt's low one
    float crown = swBox(f, vec2(0.3, tall), vec2(0.7, 0.86));
    float brim = swBox(f, vec2(0.14, 0.82), vec2(0.86, 0.9));
    float band = swBox(f, vec2(0.3, 0.72), vec2(0.7, 0.78));
    col = felt * (0.8 + 0.5 * smoothstep(0.3, 0.5, f.x) * (1.0 - smoothstep(0.5, 0.7, f.x))) * (1.0 - 0.5 * band);
    cov = max(crown, brim) * step(0.12, h);
    shelf = step(0.94, f.y);
  } else if (kind < 4.5) {
    // hardware: kegs of nails and tin pails on the floor of the show, tools hung from the rod above
    float n = 5.0 + floor(s2 * 2.0);
    vec2 g = vec2(floor(l.x * n), 0.0);
    vec2 f = vec2(fract(l.x * n), z);
    float h = swH(g + s2 * 23.0);
    if (h < 0.5) {
      float keg = swBox(f, vec2(0.12, 0.45), vec2(0.88, 1.0));
      float hoop = step(0.08, abs(fract(f.y * 3.3) - 0.5) * 2.0 - 0.84);
      col = vec3(0.12, 0.08, 0.045) * (0.75 + 0.35 * sin(f.x * 3.1416)) * (1.0 - 0.6 * hoop);
      cov = keg;
    } else {
      float w = 0.2 + 0.14 * (f.y - 0.55) / 0.45;
      float pail = step(0.55, f.y) * step(abs(f.x - 0.5), w);
      col = vec3(0.2, 0.2, 0.21) * (0.7 + 0.5 * smoothstep(0.3, 0.5, f.x));
      cov = pail;
    }
    // stacked boxes behind
    float back = swBox(vec2(fract(l.x * n * 0.5 + 0.3), z), vec2(0.05, 0.22), vec2(0.95, 0.5)) * step(0.4, swH(vec2(floor(l.x * n * 0.5 + 0.3), 3.0) + s2));
    col = mix(vec3(0.1, 0.075, 0.05), col, cov);
    cov = max(cov, back);
    col *= inShow;
    cov *= inShow;
    // tools hung from the rod: saws, shovels, scythes' snaths, as dark strokes of their own lengths
    float tn = 14.0;
    float tx = fract(l.x * tn), th = swH(vec2(floor(l.x * tn), 5.0) + s2);
    float len = 0.12 + 0.2 * th;
    float tool = step(0.04, l.y) * step(l.y, len + 0.04) * step(abs(tx - 0.5), th < 0.5 ? 0.06 : 0.14 + 0.1 * (l.y - 0.04) / len) * step(0.25, th);
    vec3 steel = th < 0.6 ? vec3(0.17, 0.17, 0.18) : vec3(0.1, 0.06, 0.035);
    col = mix(col, steel, tool);
    cov = max(cov, tool);
    inShow = 1.0;
  } else if (kind < 5.5) {
    swBooks(l, z, s2, col, cov, shelf);
  } else if (kind < 6.5) {
    // china and crockery: plates stood on edge on their shelves, jugs and pitchers between
    float rows = 3.0;
    float ry = z * rows, row = floor(ry);
    float n = 6.0 + floor(s2 * 2.0);
    vec2 g = vec2(floor(l.x * n + row * 0.5), row);
    vec2 f = vec2(fract(l.x * n + row * 0.5), fract(ry));
    float h = swH(g + s2 * 29.0);
    vec3 ware = h < 0.45 ? vec3(0.42, 0.41, 0.37) : h < 0.65 ? vec3(0.36, 0.33, 0.24) : h < 0.82 ? vec3(0.2, 0.23, 0.32) : vec3(0.16, 0.09, 0.05);
    if (h < 0.6) {
      vec2 d = (f - vec2(0.5, 0.5)) * vec2(1.0, 1.25);
      float r = length(d);
      cov = step(r, 0.42);
      if (nearLamp > 0.0) {
        // The lip faces the high light. The shallow well tips away below it.
        relief = 0.84 - 0.68 * d.y + smoothstep(0.25, 0.33, r) * d.y * 1.5;
        shine = 0.2 * (1.0 - smoothstep(0.015, 0.075, abs(r - 0.32)))
          * (1.0 - smoothstep(0.12, 0.32, length(d - vec2(-0.16 + 0.15 * eye, -0.26))));
      }
      // a plate's rim in blue, and its well
      col = ware * (1.0 - 0.45 * step(0.34, r) * step(0.3, h)) * (0.9 + 0.15 * step(r, 0.24));
      col = mix(col, vec3(0.05, 0.07, 0.17), step(0.35, r) * step(h, 0.3));
    } else {
      float body = step(length((f - vec2(0.5, 0.68)) * vec2(1.0, 1.3)), 0.32);
      float neck = swBox(f, vec2(0.38, 0.22), vec2(0.62, 0.5));
      float lip = swBox(f, vec2(0.33, 0.2), vec2(0.7, 0.26));
      cov = max(body, max(neck, lip));
      if (nearLamp > 0.0) {
        relief = 0.52 + 0.62 * (1.0 - smoothstep(0.04, 0.34, abs(f.x - 0.4)));
        shine = 0.16 * (1.0 - smoothstep(0.03, 0.12, length(f - vec2(0.39 + 0.11 * eye, 0.56))));
      }
      col = ware * (0.7 + 0.5 * smoothstep(0.25, 0.5, f.x) * (1.0 - smoothstep(0.5, 0.8, f.x)));
    }
    shelf = step(0.94, f.y);
  } else if (kind < 7.5) {
    // groceries: tins with their labels and jars on the shelves, chests of tea on the floor
    float rows = 3.0;
    float ry = z * rows, row = floor(ry);
    float n = 9.0 + floor(s2 * 4.0);
    vec2 g = vec2(floor(l.x * n), row);
    vec2 f = vec2(fract(l.x * n), fract(ry));
    float h = swH(g + s2 * 11.0);
    if (row > 1.5) {
      // tea chests and a barrel, their stencilled fronts
      vec2 cf = vec2(fract(l.x * 3.0 + s2), f.y);
      float ch = swH(vec2(floor(l.x * 3.0 + s2), 4.0));
      cov = swBox(cf, vec2(0.06, 0.12), vec2(0.94, 1.0));
      col = (ch < 0.5 ? vec3(0.16, 0.11, 0.06) : vec3(0.11, 0.07, 0.04)) * (1.0 + 0.8 * swBox(cf, vec2(0.25, 0.4), vec2(0.75, 0.6)));
    } else {
      float jar = step(0.5, h);
      float top = jar > 0.5 ? 0.3 : 0.42;
      cov = swBox(f, vec2(0.14, top), vec2(0.86, 0.95));
      vec3 tin = h < 0.15 ? vec3(0.2, 0.04, 0.03) : h < 0.3 ? vec3(0.28, 0.22, 0.06) : h < 0.5 ? vec3(0.05, 0.07, 0.15)
        : vec3(0.14, 0.11, 0.05);
      float label = swBox(f, vec2(0.14, top + 0.15), vec2(0.86, top + 0.4));
      float lid = swBox(f, vec2(0.18, top - 0.06), vec2(0.82, top + 0.02)) * jar;
      col = mix(tin, vec3(0.38, 0.35, 0.28), label * 0.85);
      col = mix(col, vec3(0.16, 0.16, 0.17), lid);
      cov = max(cov, lid);
      col *= 0.8 + 0.4 * smoothstep(0.1, 0.4, f.x) * (1.0 - smoothstep(0.5, 0.9, f.x));
    }
    shelf = step(0.94, f.y) * step(row, 1.5);
  } else if (kind < 8.5) {
    // bottles on the shelves (the druggist's, the wine room's), two show globes of coloured water above
    float rows = 3.0;
    float ry = z * rows, row = floor(ry);
    float n = 14.0 + floor(s2 * 6.0);
    vec2 g = vec2(floor(l.x * n), row);
    vec2 f = vec2(fract(l.x * n), fract(ry));
    float h = swH(g + s2 * 7.0);
    float body = swBox(f, vec2(0.22, 0.42), vec2(0.78, 0.96));
    float neck = swBox(f, vec2(0.4, 0.12), vec2(0.6, 0.44));
    float label = swBox(f, vec2(0.22, 0.58), vec2(0.78, 0.8)) * step(0.3, h);
    vec3 glass = h < 0.35 ? vec3(0.1, 0.05, 0.015) : h < 0.6 ? vec3(0.03, 0.08, 0.04) : h < 0.8 ? vec3(0.015) : vec3(0.12, 0.13, 0.12);
    col = mix(glass * (0.7 + 0.9 * step(abs(f.x - 0.34), 0.05)), vec3(0.36, 0.33, 0.26), label);
    cov = max(body, neck) * step(0.1, h);
    shelf = step(0.94, f.y) * inShow;
    col *= inShow; cov *= inShow;
    // the show globes: carboys of red and green water hung in the head of the window
    vec2 q = vec2(fract(l.x * 2.0) - 0.5, (l.y - 0.2) * 2.2);
    float globe = step(length(q), 0.2) * (1.0 - inShow);
    vec3 water = floor(l.x * 2.0) < 0.5 ? vec3(0.35, 0.03, 0.03) : vec3(0.03, 0.22, 0.08);
    col = mix(col, water * (0.7 + 0.8 * step(length(q - vec2(-0.06, -0.07)), 0.05)), globe);
    if (nearLamp > 0.0) {
      relief = mix(0.68 + 0.4 * label, 1.5 - 24.0 * dot(q, q), globe);
      shine = mix(0.10 * body * (1.0 - label) * (1.0 - smoothstep(0.02, 0.14, abs(f.x - 0.36 - eye * 0.12))),
        0.28 * (1.0 - smoothstep(0.016, 0.06, length(q - vec2(-0.055 + 0.07 * eye, -0.07)))), globe);
    }
    cov = max(cov, globe);
    inShow = 1.0;
  } else {
    // boots and shoes in pairs on their shelves: a boot's leg, its foot toward the glass
    float rows = 3.0;
    float ry = z * rows, row = floor(ry);
    float n = 8.0 + floor(s2 * 3.0);
    vec2 g = vec2(floor(l.x * n * 0.5), row);
    vec2 f = vec2(fract(l.x * n), fract(ry));
    float h = swH(g + s2 * 41.0);
    float flip = step(0.5, fract(l.x * n * 0.5));
    f.x = mix(f.x, 1.0 - f.x, flip);
    float shoe = step(0.45, h);
    float leg = swBox(f, vec2(0.2, shoe > 0.5 ? 0.6 : 0.18), vec2(0.5, 0.9));
    float foot = swBox(f, vec2(0.2, 0.72), vec2(0.88, 0.92));
    vec3 hide = h < 0.55 ? vec3(0.018) : h < 0.8 ? vec3(0.1, 0.055, 0.03) : vec3(0.18, 0.12, 0.07);
    col = hide * (0.8 + 1.6 * step(abs(f.x - 0.3), 0.03) * step(f.y, 0.85));
    cov = max(leg, foot) * step(0.08, h);
    shelf = step(0.94, f.y);
  }
  vec3 lit = col * (0.6 + 0.5 * l.y) * (0.8 + 0.4 * grain);
  cov *= inShow * 0.95;
  shelf *= inShow;
  vec3 c = mix(room, lit, cov);
  c = mix(c, vec3(0.05, 0.035, 0.022), shelf);
  // the stand's dark baize below the goods, along the sill
  float baize = step(0.97, l.y);
  c = mix(c, vec3(0.06, 0.04, 0.03), baize);
  keep = (1.0 - cov) * (1.0 - shelf) * (1.0 - baize);
  if (nearLamp > 0.0) {
    // A high, off-centre pool over the stand, falling away at the jambs and
    // under the shelves. Use the existing goods, pigment and occupancy.
    vec2 offset = (l - vec2(0.30 + 0.40 * s2, 0.40)) * vec2(1.8, 1.6);
    float pool = 0.11 + 0.89 / (1.0 + 3.0 * dot(offset, offset));
    vec3 show = (lit * (0.17 * relief) + shine) * cov;
    show = mix(show, vec3(0.007, 0.004, 0.002), shelf);
    spill = show * uFrLamp * (nearLamp * pool * (1.0 - baize));
  }
  return c;
}
`;
