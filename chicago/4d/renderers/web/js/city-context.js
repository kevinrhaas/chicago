/**
 * The whole-city 1871 context: portable kit GLB + deterministic placement JSON.
 * Every building is reconstructed. Templates carry no historical identities.
 * Distance changes only the GLB tier, keeping every district and roof silhouette.
 */
import * as THREE from 'three';
import { fixedStreetMatrices, StreetMesh, StreetInstances } from './fixed-street-matrices.js';
import { surfaceIndex } from './surface-index-1871.js';
import { CityPlacement, mapFootprints } from './city-footprints-1871.js';
import { onesAttribute } from './shared-ones.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { compactStreams } from './compact-streams.js';
const { compactNormals, compactUnitUvs } = compactStreams(THREE);
/** T-4001: the street layers that are a few centimetres of edge, and how far `light` draws them. */
const LIGHT_EDGE_LAYERS=new Set(['walk_edges','crossings','kerbstones','gutters']);
const LIGHT_EDGE_REACH_M=400;
/** T-4001: past this (a far tile's centre from the eye) `light` leaves out a tile's one-storey far forms. */
const FAR_MINOR_M=900;
/** T-4014: past this `light` also leaves out a far tile's two-storey dwellings. */
const FAR_HOUSE_M=1500;
/** The detail ring's radius at Light, metres (see the rings' load below). */
const LIGHT_RING_M = 60;
import { dressStreetSurfaces, STREET_DECAL_ORDER, snowKind, STONE_FLAG_FRONTAGES } from './street-surfaces-1871.js';
/** The viaduct draws after every street decal (their orders run to 10.33), so none shows through its deck. */
const VIADUCT_ORDER=10.5;
/** T-4154: the infrastructure's plank floors (quays, bridge decks, tenders' floors) are drawn from
 * both sides, so a dock or a bridge is solid seen from under it (tools/test_decks_solid_below.mjs). */
export const PLANK_FLOOR_SIDE=THREE.DoubleSide;
/** A shop's walk apron draws just before the walk it meets (STREET_DECAL_ORDER.walks), never in turn with it. */
const APRON_BEFORE_WALK=0.005;
import { neighbourhoodFronts } from './neighbourhood-fronts-1871.js';
import { buildFrontsAsync, houseBlindOverrides, shopWindows, shopFrames, farShopFrames, farWallAds, kerbFinder, facadeOf, facadeTint, jitterOf, levelFronts, FAMILY_ROW, FACADE_ROW, FRAME_PAINT, ringedShop } from './city-fronts.js';
import { planSigns, paintSigns, matchFronts, joinStorefrontNames, matchBlocks, planFasciae, paintFasciae, buildFasciae, FAR_SHOW_M, FAR_CELL_M, FAR_DISTRICTS } from './city-signs-1871.js';
import { createSignCloseups } from './sign-closeups-1871.js';
import { buildViaducts } from './viaduct-1871.js';
import { bridgeHouses, collectHouseFrames } from './bridge-houses-1871.js';
import { roundPivotPiers, PIER_SIDES } from './bridge-piers-1871.js';
import { takeBridgeCurves, bridgeCurveMesh } from './bridge-curves-1871.js';
import { swingBridgeRows } from './swing-bridges-1871.js';
import { bridgeAprons, apronGeometry, apronHeight } from './bridge-aprons-1871.js';
import { buildRiverFront } from './river-front-1871.js';
import { weatherCity, weatherParts, setHoldCut, setSootField } from './city-weather-1871.js';
import { loadFakeRooms } from './fake-rooms-1871.js';
import { createCheckpoint } from './boot-phases.js';
import { patchFireGround, groundKind, KIND as GROUND_KIND } from './fire-ground.js';

/** T-4025: the colour a placement wears for a tone (city-context.js place): its facade's tint, a
 * frame house's paint, else the plain tone (rounded, as a key). */
function lookOf(r,value,tone) {
  const facade=value(r.row,'facade',null);
  if (facade) { const t=facadeTint(facadeOf(facade,r.t.material),tone,.5,[1,1,1]); return t.map(v=>v.toFixed(2)).join(); }
  if (r.t.material==='timber') return FRAME_PAINT[tone%FRAME_PAINT.length].join();
  return `t${tone%15}`;
}
/** T-4025: retone a generic row that repeats its side neighbour's form and colour. */
export function retoneNeighbours(rows,value,columns={}) {
  const cellM=40, grid=new Map();
  const key=(i,j)=>`${i},${j}`;
  for (const r of rows) {
    const k=key(Math.floor(r.e/cellM),Math.floor(r.n/cellM));
    if (!grid.has(k)) grid.set(k,[]);
    grid.get(k).push(r);
  }
  const sideOf=r=>{
    const out=[];
    const i=Math.floor(r.e/cellM), j=Math.floor(r.n/cellM);
    for (let di=-1;di<=1;di++) for (let dj=-1;dj<=1;dj++) for (const o of grid.get(key(i+di,j+dj)) ?? []) {
      if (o===r || Math.abs(((o.bearing-r.bearing)%360+540)%360-180)>3) continue;
      // along the front (the placement's local x) and across it
      const de=o.e-r.e, dn=o.n-r.n;
      const along=Math.abs(r.cos*de+r.sin*dn), across=Math.abs(-r.sin*de+r.cos*dn);
      if (across<4 && along<(r.w+o.w)/2+1.5) out.push(o);
    }
    return out;
  };
  const toneOf=r=>Number(value(r.row,'tone',0)) || 0;
  const setTone=(r,tone)=>{
    if (Array.isArray(r.row)) { if (columns.tone!=null) r.row[columns.tone]=tone; }
    else r.row.tone=tone;
  };
  let changed=0;
  const order=[...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  for (const r of order) {
    if (r.isTree || r.wall || !r.t || r.t.vegetation) continue;
    const sides=sideOf(r).filter(o=>o.t?.id===r.t.id);
    if (!sides.length) continue;
    const tone=toneOf(r), mine=lookOf(r,value,tone);
    const theirs=new Set(sides.map(o=>lookOf(o,value,toneOf(o))));
    if (!theirs.has(mine)) continue;
    for (let k=1;k<24;k++) {
      if (theirs.has(lookOf(r,value,tone+k))) continue;
      setTone(r,tone+k); changed++; break;
    }
  }
  return changed;
}

async function json(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw Error(`${response.status} ${url}`);
  return response.json();
}

const inside = (x, y, polygon) => {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) result = !result;
  }
  return result;
};

/** T-3843: a merged mesh's triangles by `cellM` cell of their centroids, each cell its own
 * compact geometry (only the vertices it uses, every attribute copied), so its bounds stay its
 * own whoever recomputes them. Null when it is small, lies in one cell, or has groups. */
export function splitByCell(geometry,cellM,minTriangles=3000) {
  const pos=geometry.attributes.position, index=geometry.index;
  if (!pos || geometry.groups.length || Object.keys(geometry.morphAttributes).length) return null;
  const count=index ? index.count : pos.count;
  if (count<minTriangles*3) return null;
  for (const attribute of Object.values(geometry.attributes)) if (attribute.isInterleavedBufferAttribute) return null;
  const cells=new Map();
  for (let k=0;k+2<count;k+=3) {
    const a=index ? index.getX(k) : k, b=index ? index.getX(k+1) : k+1, c=index ? index.getX(k+2) : k+2;
    const x=(pos.getX(a)+pos.getX(b)+pos.getX(c))/3, z=(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3;
    const key=`${Math.floor(x/cellM)},${Math.floor(z/cellM)}`;
    let list=cells.get(key);
    if (!list) cells.set(key,list=[]);
    list.push(a,b,c);
  }
  if (cells.size<2) return null;
  return [...cells].map(([key,list])=>{
    const remap=new Map(), order=[];
    const local=list.map(i=>{ let j=remap.get(i); if (j===undefined) { j=order.length; remap.set(i,j); order.push(i); } return j; });
    const g=new THREE.BufferGeometry();
    for (const [name,attribute] of Object.entries(geometry.attributes)) {
      const size=attribute.itemSize, src=attribute.array, out=new src.constructor(order.length*size);
      for (let j=0;j<order.length;j++) for (let q=0;q<size;q++) out[j*size+q]=src[order[j]*size+q];
      g.setAttribute(name,new THREE.BufferAttribute(out,size,attribute.normalized));
    }
    g.setIndex(order.length>65535 ? new THREE.Uint32BufferAttribute(local,1) : new THREE.Uint16BufferAttribute(local,1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return {geometry:g,key,triangles:list.length/3};
  });
}

/** Index the exact flat ribbons emitted with the city's road and walk meshes.
 * Walk offsets and heights are generator data, never reconstructed in the viewer.
 * A lookup examines only the local cell; it never scans the city's street list. */
export function createContextFloorIndex(surfaces = [], cellM = 64) {
  return surfaceIndex(surfaces, cellM);
}

/** A generated instance's card, distinct from a compiled structure sidecar.
 * The scene's declared liberty is runtime record metadata, like its instance id;
 * it does not add a field that the structure-sidecar compiler never emits. */
// T-3803: the sign forms in a visitor's words.
const SIGN_WORDS={fascia:'a signboard over the shop',band:'a board on the wall above the shop',frieze:'lettering in the cornice frieze',
  hanging:'a sign hung from an iron bracket',pier:'boards on the door piers',glass:'gilt letters on the window',valance:'lettering on the awning',
  upper:'an upstairs office\u2019s board between the windows',block:'the block\u2019s name across its front'};

/** Resolve a hit on a real batched sign, not a separate invisible proxy. */
export function cityContextSignHit(hit) {
  const v=hit?.face?.a;
  if (!Number.isInteger(v)) return null;
  return hit.object?.userData?.signRanges?.find(range=>!range.burnt && v>=range.v0 && v<=range.v1) ?? null;
}

/** A planned sign is not necessarily drawn (atlas capacity, a house front,
 * upstairs clearance). Only use actual rendered signs to identify its business. */
export function cityContextRenderedPlan(plan, kinds) {
  if (!plan || !kinds?.size) return null;
  const signs=plan.signs.filter(s=>kinds.has(s.kind));
  if (!signs.length) return null;
  const street=signs.some(s=>!s.landmark && s.kind!=='upper' && s.kind!=='wall');
  return {...plan,signs,firm:street ? plan.firm : null,trade:street ? plan.trade : null,
    upper:signs.some(s=>s.kind==='upper') ? plan.upper : null,
    advertiser:signs.some(s=>s.kind==='wall') ? plan.advertiser : null,
    block:signs.some(s=>s.kind==='block') ? plan.block ?? null : null};
}
/**
 * T-4007: a filler's occupancy (data/context/1871/occupancy.json, tools/build_1871_occupancy.py),
 * read off the loaded document: the business Edwards' 1871 directory lists at this building, or
 * the trade estimated for it. Null when the building has none (a dwelling, a stable).
 */
export function occupancyOf(occ, id) {
  const row = occ?.byId?.get(id);
  if (!row) return null;
  const [, trade, kind, main, up, workers] = row;
  const tk = occ.tradeKeys[trade];
  const listing = (i) => {
    const l = occ.doc.listings[i];
    const [name, t, h, st, n1, n2, q, x, page, line, placement] = l;
    const street = occ.doc.street_names?.[st] ?? st;
    const address = x ? `${street}, ${q ? q + '. ' : ''}cor. ${occ.doc.street_names?.[x] ?? x}`
      : `${n1 === n2 ? n1 : `${n1} and ${n2}`} ${street}`;
    // T-4196: a reviewed line of the alphabetical list carries its printed text, page image and place.
    const alpha = placement === 'alphabetical' ? occ.doc.alphabetical?.[String(i)] ?? null : null;
    return { name, trade: occ.tradeKeys[t] ? occ.doc.trades[occ.tradeKeys[t]][0] : null,
      heading: occ.doc.headings?.[h] ?? '', address, page, line, placement, alpha };
  };
  return { trade: occ.doc.trades[tk]?.[0] ?? tk, tradeClass: occ.doc.trades[tk]?.[1] ?? null, kind,
    listings: (main ?? []).map(listing), upstairs: (up ?? []).map(listing), workers,
    placements: occ.doc.placements ?? {} };
}

/**
 * T-4193: the named rooms Edwards' 1871 directory prints in this building: a college kept upstairs,
 * a dispensary, a library, baths, a bank's or a telegraph company's office (occupancy.json `rooms`,
 * tools/build_1871_occupancy.py ROOMS). An empty list when it has none.
 */
export function roomsOf(occ, id) {
  return occ?.roomsById?.get(id) ?? [];
}

const ROOM_GRADE = { attested: 0, inferred: 1, reconstructed: 2 };
/** The liberties a building's named rooms rest on (round 3's list, and round 4's offices and hotels). */
export function roomLiberties(rooms) {
  return [...new Set((rooms ?? []).map(x => x.liberty ?? 'L-1871-rooms-4193'))];
}
/** The card rows for a building's named rooms: the printed lines (attested), the building (inferred).
 * T-4192 round 4: a hotel the directory names as the whole building (`whole`) takes its own `hotel`
 * rows; the other rooms stay under "rooms and offices". */
export function roomsAttrs(rooms) {
  if (!rooms?.length) return {};
  const rows = (list, key) => {
    if (!list.length) return {};
    const worst = list.map(x => x.grade).sort((a, b) => (ROOM_GRADE[b] ?? 2) - (ROOM_GRADE[a] ?? 2))[0];
    return {
      [key]: { value: list.map(x => `${x.name} — ${x.what} (${x.address})`).join('; '), confidence: 'attested',
        sources: [OCC_SOURCE],
        note: `Listed in ${list.map(x => `Edwards' 1871 directory, ${x.heading}, p. ${x.page} (OCR line ${x.line}), which prints "${x.printed}" (read on the page image, ${x.image})`).join('; ')}. The directory prints the address, not the floor.` },
      [`${key}_place`]: { value: `${[...new Set(list.map(x => x.address))].join('; ')} — this building`,
        confidence: worst ?? 'inferred', sources: [...new Set(list.flatMap(x => x.place_sources ?? [OCC_SOURCE]))],
        note: `${[...new Set(list.map(x => x.place_note))].join(' ')} The listing is attested; which generated building it was is not (${roomLiberties(list).join(', ')}).` },
    };
  };
  return { ...rows(rooms.filter(x => x.whole), 'hotel'), ...rows(rooms.filter(x => !x.whole), 'rooms_and_offices') };
}

const OCC_SOURCE = 'edwards_chicago_directory_1871';
const SANBORN_SOURCE = 'sanborn_1868_9_chicago_insurance_map';
const SANBORN_SKIP = new Set(['co','son','sons','bro','bros','house','block','hall','mill','mills','works','elevator','the','and',
  'planing','carriage','factory','distillery','pork','boiler','shop','millstone','rope','moulding','manuf','company']);
/** T-4183: the proper words of a firm's name, lower case (tools/check_1871_sanborn_names.py words()). */
export function sanbornWords(name) {
  return new Set((String(name ?? '').match(/[A-Z][a-z]+/g) ?? []).map(w=>w.toLowerCase()).filter(w=>w.length>2 && !SANBORN_SKIP.has(w)));
}
/** T-4014: the household's source, so the card names it by its title (data/sources/ipums_usa_full_count_1870.json). */
const HOUSEHOLD_CITATION = { source_id: 'ipums_usa_full_count_1870', tier: 1,
  citation: 'IPUMS Ancestry Full Count Data, Version 4.0: the 1870 census of population, counts of Chicago households (Minneapolis, MN: IPUMS, 2024)',
  url: 'https://doi.org/10.18128/D014.V4.0' };
const PLACE_GRADE = { anchors: 'inferred', anchor_origin: 'inferred', corner: 'inferred', rate: 'reconstructed' };

function occupancyAttrs(o, r) {
  const attrs = {};
  const dwelling = /cottage|house|hip|rowhouse|mansard|villa/i.test(r.t.name ?? '');
  if (o.kind === 'L') {
    const first = o.listings[0] ?? o.upstairs[0];
    const said = (l) => `${l.name}${l.trade ? ' — ' + l.trade.toLowerCase() : ''} (${l.address})`;
    const cite = (l) => l.alpha
      ? `Edwards' 1871 alphabetical directory, p. ${l.page} (OCR line ${l.line}), which prints "${l.alpha.printed}" (read on the page image, ${l.alpha.image}); pre-1909 address`
      : `Edwards' 1871 classified directory, under "${l.heading}", p. ${l.page} (OCR line ${l.line}); pre-1909 address`;
    if (o.listings.length) {
      attrs.occupant = { value: o.listings.map(said).join('; '), confidence: 'attested', sources: [OCC_SOURCE],
        note: `Listed in ${o.listings.map(cite).join('; ')}.${first.alpha ? '' : ' The name is as the OCR reads it.'}` };
      attrs.occupant_place = first.alpha
        ? { value: `${first.alpha.place} — this building`, confidence: 'reconstructed',
          sources: [OCC_SOURCE, ...(first.alpha.place_sources ?? [])],
          note: `${first.alpha.place_note} The listing is attested; which generated building on the block it was is not (L-1871-vice-4196).` }
        : { value: `${first.address} — this building, by the street's numbers`,
          confidence: PLACE_GRADE[first.placement] ?? 'reconstructed', sources: [OCC_SOURCE],
          note: `${o.placements[first.placement] ?? ''}. The listing is attested; which generated building on the block it was is not (L-1871-occupancy-4007).` };
    }
    // T-4196: what a later source says of the same house, cited and graded, never shown as 1871.
    if (first?.alpha?.later) attrs.in_later_years = { ...first.alpha.later };
    if (o.upstairs.length) {
      attrs.upstairs_offices = { value: o.upstairs.map(said).join('; '), confidence: 'attested', sources: [OCC_SOURCE],
        note: `Offices listed with a room number at this address: ${o.upstairs.map(cite).join('; ')}. Put upstairs in the nearest business block on the block face (inferred).` };
    }
    attrs.use = { value: `${o.trade}${dwelling ? ', kept in a dwelling' : ''}`, confidence: 'inferred', sources: [OCC_SOURCE],
      note: 'The use of the listing placed here.' };
  } else {
    attrs.use = { value: `${o.trade} (estimated)`, confidence: 'reconstructed', sources: [OCC_SOURCE],
      note: `No business is listed at this building. An estimated trade, drawn from the trades Edwards' 1871 directory lists ${o.kind === 'E' ? 'on this street' : 'in this district'} (L-1871-occupancy-4007).` };
  }
  attrs.workers = { value: `about ${o.workers}`, confidence: 'reconstructed', sources: [],
    note: 'Hands working here, proprietor included: a reconstructed rule by trade and building size, not a census (L-1871-occupancy-4007).' };
  return attrs;
}

/**
 * T-4014: the people Edwards' 1871 alphabetical directory prints at this house (data/context/1871/
 * residents.json, tools/build_1871_residents.py), read off the loaded document. Null when none.
 */
export function residentsOf(res, id) {
  const idx = res?.byId?.get(id) ?? [];
  const shapes = res?.homes?.get(id);
  const staff = res?.workers?.get(id) ?? [];
  if (!idx.length && !shapes?.length && !staff.length) return null;
  const d = res.doc;
  const workOf = (k) => {
    const w = d.works?.[k];
    return w ? { building: (d.id_prefix ?? '') + w[0], firm: w[1], address: w[2], grade: w[3],
      confidence: w[3] === 'a' ? 'inferred' : 'reconstructed' } : null;
  };
  const people = idx.map((k) => {
    const [name, calling, st, num, rear, page, line, grade] = d.people[k];
    const street = d.street_names[st] ?? '';
    // A residence the book prints without a number keeps its printed form ('ws. Halsted, bet. 12th and 14th').
    const printed = d.printed?.[k];
    return { name, calling, address: printed ?? `${rear ? 'rear ' : ''}${num} ${street}`, page, line, grade, work: workOf(k),
      confidence: d.grades?.[grade]?.confidence ?? 'reconstructed', placement: d.grades?.[grade]?.placement ?? '' };
  });
  const fields = d.households?.shape_fields ?? [];
  // T-4014 step 3: the people the directory puts at work in this building.
  people.staff = staff.map((k) => { const [name, calling] = d.people[k]; return { name, calling, work: workOf(k) }; });
  people.households = (shapes ?? []).map((i) => Object.fromEntries(fields.map((f, j) => [f, d.households.shapes[i][j]])));
  if (d.name_pool && people.households.length) {
    // T-4014 step 4: everyone in the house named. The first family keeps the first named resident's
    // surname (and is headed by them when the drawn head's sex fits their given name).
    const [surname, given] = String(people[0]?.name ?? '').split(' ');
    const fem = given && d.name_pool.female.includes(given);
    const known = given && (fem || d.name_pool.male.includes(given));
    const keep = surname && /^[A-Z][A-Za-z']+$/.test(surname) ? surname : null;
    people.households.forEach((h, k) => {
      h.names = householdNames(d.name_pool, `${id}|${k}`, h, k === 0 ? keep : null);
      if (k === 0 && keep && known && !!h.head_sex === !fem) h.names[0] = { role: 'head', name: personDisplayName(people[0].name), named: true };
    });
  }
  return people;
}

/** T-4014 step 4: a stable seeded number in [0, 1) from a string (FNV-1a, then a mix). */
export function seeded(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

function weightedPick(list, weights, u) {
  let total = 0;
  for (const w of weights) total += w;
  let x = u * total;
  for (let i = 0; i < list.length; i++) { x -= weights[i]; if (x < 0) return list[i]; }
  return list[list.length - 1];
}

/**
 * T-4014 step 4: reconstructed names for one 1870 household shape (residents.json `name_pool`, the
 * directory's own names): a surname weighted by how often the book prints it, the men's given names
 * those printed with that surname, the women's from its widows' and Misses' lines. Stable per house.
 */
export function householdNames(pool, seed, h, surname = null) {
  const u = (k) => seeded(`${seed}|${k}`);
  pool.surname_weights ??= pool.surnames.map((s) => s[1]);
  const row = surname ? pool.surnames.find((s) => s[0] === surname) : weightedPick(pool.surnames, pool.surname_weights, u('surname'));
  const family = surname ?? row[0];
  const man = (k) => {
    const own = row?.[2] ?? [];
    return own.length && u(`${k}.own`) < 0.8 ? pool.male[own[Math.floor(u(k) * own.length)]]
      : weightedPick(pool.male, pool.male_weights, u(k));
  };
  const woman = (k) => weightedPick(pool.female, pool.female_weights, u(k));
  const out = [{ role: 'head', name: `${h.head_sex ? man('head') : woman('head')} ${family}` }];
  if (h.spouse) out.push({ role: h.head_sex ? 'wife' : 'husband', name: `${h.head_sex ? woman('spouse') : man('spouse')} ${family}` });
  const kids = h.children_under_15 + h.children_15_up;
  for (let k = 0; k < kids; k++) {
    const girl = u(`child${k}.sex`) < 0.49;
    out.push({ role: k < h.children_under_15 ? 'child' : 'grown child', name: `${girl ? woman(`child${k}`) : man(`child${k}`)} ${family}` });
  }
  for (let k = 0; k < h.boarders; k++) {
    const sw = u(`boarder${k}.sex`) < 0.3;
    const other = weightedPick(pool.surnames, pool.surname_weights, u(`boarder${k}.surname`));
    out.push({ role: 'boarder', name: `${sw ? woman(`boarder${k}`) : weightedPick(pool.male, pool.male_weights, u(`boarder${k}`))} ${other[0]}` });
  }
  for (let k = 0; k < h.servants; k++) {
    const other = weightedPick(pool.surnames, pool.surname_weights, u(`servant${k}.surname`));
    out.push({ role: 'servant', name: `${woman(`servant${k}`)} ${other[0]}` });
  }
  return out;
}

/** 'Michael Burke; Mary Burke, his wife; Thomas and Annie Burke, children' (the drawn names in words). */
export function householdNamesWords(names) {
  const by = new Map();
  for (const p of names) { if (!by.has(p.role)) by.set(p.role, []); by.get(p.role).push(p.name); }
  const label = { wife: 'wife', husband: 'husband', child: 'children under 15', 'grown child': 'grown children', boarder: 'boarders', servant: 'servants' };
  const one = { 'children under 15': 'child under 15', 'grown children': 'grown child', boarders: 'boarder', servants: 'servant' };
  const parts = [];
  for (const [role, list] of by) {
    if (role === 'head') { parts.push(list.join(', ')); continue; }
    const l = label[role] ?? role;
    parts.push(`${list.join(', ')} (${list.length === 1 ? (one[l] ?? l) : l})`);
  }
  return parts.join('; ');
}

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const nWord = (n, one, many) => `${COUNT_WORDS[n] ?? n} ${n === 1 ? one : many}`;

/** One 1870 household shape in words: 'a man, his wife, two children under 15 and a boarder (5 people)'. */
export function householdWords(h) {
  const head = h.head_sex ? 'a man' : 'a woman';
  const parts = [h.spouse ? `${head} and ${h.head_sex ? 'his wife' : 'her husband'}` : head];
  if (h.children_under_15) parts.push(nWord(h.children_under_15, 'child under 15', 'children under 15'));
  if (h.children_15_up) parts.push(nWord(h.children_15_up, 'grown child', 'grown children'));
  if (h.other_relatives) parts.push(nWord(h.other_relatives, 'other relative', 'other relatives'));
  if (h.boarders) parts.push(nWord(h.boarders, 'boarder', 'boarders'));
  if (h.servants) parts.push(nWord(h.servants, 'servant', 'servants'));
  if (h.others) parts.push(nWord(h.others, 'visitor', 'visitors'));
  const n = 1 + (h.spouse ? 1 : 0) + h.children_under_15 + h.children_15_up + h.other_relatives + h.boarders + h.servants + h.others;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `${list} (${n} ${n === 1 ? 'person' : 'people'})`;
}

/** 'Cole George W.' (the book's order) -> 'George W. Cole'. */
export function personDisplayName(bookName) {
  const [surname, ...given] = String(bookName ?? '').split(' ');
  return given.length ? `${given.join(' ')} ${surname}` : surname;
}

const RESIDENTS_SHOWN = 8;
const GRADE_RANK = { attested: 0, inferred: 1, reconstructed: 2 };

function householdAttrs(households) {
  if (!households?.length) return {};
  const value = households.length === 1 ? householdWords(households[0])
    : `${households.length} families: ${households.map(householdWords).join('; ')}`;
  const out = { household: { value, confidence: 'reconstructed', sources: ['ipums_usa_full_count_1870'],
    note: 'Drawn for this house from the shapes of the 57,927 Chicago households in the June 1870 census (the IPUMS full count, read as counts only), as many families as its form holds. Nobody recorded who lived in which house (L-1871-residents-4014).' } };
  if (households.every((h) => h.names?.length)) {
    out.household_names = { value: households.map((h) => householdNamesWords(h.names)).join(' · '), confidence: 'reconstructed',
      sources: [OCC_SOURCE],
      note: 'Names given to the household above, drawn from the names Edwards\' 1871 directory prints (a surname weighted by how often it prints it, given names it prints with that surname), never a record of who lived here. A head the directory prints at this address keeps their own name (L-1871-residents-4014).' };
  }
  return out;
}

function workAttrs(people) {
  const out = {};
  const working = people.filter((p) => p.work);
  if (working.length) {
    const at = (p) => `${personDisplayName(p.name)} at ${p.work.firm ? `${p.work.firm}, ` : ''}${p.work.address}`;
    out.residents_work = { value: working.slice(0, RESIDENTS_SHOWN).map(at).join('; ') + (working.length > RESIDENTS_SHOWN ? ` and ${working.length - RESIDENTS_SHOWN} more` : ''),
      confidence: working.every((p) => p.work.confidence === 'inferred') ? 'inferred' : 'reconstructed', sources: [OCC_SOURCE],
      note: 'Where the directory puts them at work: the address its line prints after the calling, or the firm it names, found at the address the firm\'s own line prints; then the building at that number, by the street\'s numbers. Which building on the block is not printed (L-1871-residents-4014).' };
  }
  const staff = people.staff ?? [];
  if (staff.length) {
    const said = (p) => `${personDisplayName(p.name)}${p.calling ? ', ' + p.calling.split(/[,.]/)[0] : ''}`;
    out.workers_named = { value: staff.slice(0, RESIDENTS_SHOWN).map(said).join('; ') + (staff.length > RESIDENTS_SHOWN ? `; and ${staff.length - RESIDENTS_SHOWN} more` : ''),
      confidence: staff.every((p) => p.work.confidence === 'inferred') ? 'inferred' : 'reconstructed', sources: [OCC_SOURCE],
      note: `Working here by Edwards' 1871 alphabetical directory: ${[...new Set(staff.map((p) => p.work.firm ? `${p.work.firm}, ${p.work.address}` : p.work.address))].slice(0, 3).join('; ')}. The address is printed (or the firm's own line prints it); which building at the number is not (L-1871-residents-4014).` };
  }
  return out;
}

function residentsAttrs(people) {
  if (!people.length) return { ...householdAttrs(people.households), ...workAttrs(people) };
  const shown = people.slice(0, RESIDENTS_SHOWN);
  const more = people.length - shown.length;
  const said = (p) => `${personDisplayName(p.name)}${p.calling ? ', ' + p.calling : ''}`;
  const cite = (p) => `${p.address}, p. ${p.page} (OCR line ${p.line})`;
  const loosest = people.reduce((a, p) => (GRADE_RANK[p.confidence] > GRADE_RANK[a.confidence] ? p : a), people[0]);
  const addresses = [...new Set(people.map((p) => p.address))];
  return {
    residents: { value: `${shown.map(said).join('; ')}${more > 0 ? `; and ${more} more` : ''}`, confidence: 'attested',
      sources: [OCC_SOURCE],
      note: `Living here by Edwards' 1871 alphabetical directory, which prints every grown person in work, lodgers and grown sons included: ${shown.map(cite).join('; ')}${more > 0 ? `; and ${more} more` : ''}. Names as the OCR reads them; pre-1909 addresses.` },
    residents_place: { value: `${addresses.slice(0, 3).join(', ')}${addresses.length > 3 ? ' …' : ''} — this house`,
      confidence: loosest.confidence, sources: [OCC_SOURCE],
      note: `${loosest.placement}. The addresses are printed; which drawn house on the block they were is not (L-1871-residents-4014).` },
    ...householdAttrs(people.households),
    ...workAttrs(people),
  };
}

export function cityContextCard(r, doc, definition, sign = null, selectedKind = null, occ = null, res = null, rooms = null) {
  // Navigator caches its selected record by ID. A wall advertisement or upstairs
  // tenant on the same facade must not reuse the street-level dossier.
  const role=selectedKind==='upper' && sign?.upper ? ':upper'
    : selectedKind==='wall' && sign?.advertiser ? ':advertiser'
    : selectedKind==='landmark' ? ':landmark' : '';
  const id=`context:1871:${r.id}${role}`;
  const libertyIds=typeof doc.liberty==='string' && doc.liberty ? [doc.liberty] : [];
  if (r.isTree) {
    return {id,libertyIds:[...libertyIds,'L-1871-grown-context-3760'],sidecar:{name:'Reconstructed deciduous tree',phase:null,
      change_note:definition.vegetation_note,
      placement:{symbolic_location:'City context planting',position_confidence:'reconstructed',position_sources:doc.sources ?? [],position_note:'Sparse district planting chosen for the context city; no individual historical tree is identified.'},
      attributes:{height:{value:`${r.h.toFixed(1)} m`,confidence:'reconstructed',sources:[],note:'A context dimension, not a measured historical tree.'}},
      citations:doc.citations ?? definition.citations ?? [],research_note:'Generic deciduous form, recorded among the city baseline liberties. Its seasonal appearance is a viewing choice; no individual species is identified.'}};
  }
  const district=doc.districts?.[r.district] ?? {};
  const sources=[...new Set([...(definition.sources ?? []),...(district.sources ?? [])])];
  // T-3968: distinguish the historical listing from the generated location and sign.
  const firmAttrs={};
  const source='edwards_chicago_directory_1871';
  const listed=(f, role)=>({
    value:`${f.name}${f.trade || f.heading ? ' — '+(f.trade ?? f.heading) : ''} (${f.address})`,
    confidence:'attested',sources:[source],
    note:`${role} in Edwards' 1871 Chicago City Directory. ${(f.listings ?? []).map(l=>`${l.section} directory p. ${l.page} (OCR line ${l.line}): "${l.text}"`).join('; ')}. Original pre-1909 address. ${f.name_note ?? 'Transcription and page may need verification.'}`
  });
  const position=(f)=>({
    value:`${f.address} — ${f.placementEvidence?.label ?? 'approximate location on this block face'}`,
    confidence:'inferred',sources:f.placementEvidence?.sources ?? [source],
    note:f.placementEvidence?.note ?? 'The block and side are inferred from historical street numbering; the position within the block is estimated and matched to a generated storefront, not a surveyed parcel.'
  });
  // T-4175: the researched notes on a listed firm (its business, its office, the fire), cited
  const researched=(f,prefix)=>{
    for (const [k,v] of Object.entries(f?.research?.attributes ?? {})) if (k!=='modeled_premises') firmAttrs[prefix+k]=v;
  };
  const firmCitations=[...(sign?.firm?.research?.citations ?? []),...(sign?.upper && sign.signs?.some(s=>s.kind==='upper') ? sign.upper.research?.citations ?? [] : [])];
  if (sign?.firm) {
    firmAttrs.firm=listed(sign.firm,'Business listed');
    firmAttrs.firm_place=position(sign.firm);
    researched(sign.firm,'firm_');
  } else if (sign?.trade) {
    firmAttrs.trade={value:sign.trade,confidence:'reconstructed',sources:[source],
      note:'A period trade selected from the classified directory. No particular proprietor, business address or occupancy is established for this storefront.'};
  }
  if (sign?.upper && sign.signs.some(s=>s.kind==='upper')) {
    firmAttrs.upstairs=listed(sign.upper,'Upstairs business listed');
    firmAttrs.upstairs_place=position(sign.upper);
    researched(sign.upper,'upstairs_');
  }
  if (sign?.advertiser && sign.signs.some(s=>s.kind==='wall')) {
    firmAttrs.advertiser=listed(sign.advertiser,'Business named in reconstructed wall advertisement');
    firmAttrs.advertisement_place={value:'Reconstructed advertisement',confidence:'reconstructed',sources:[source],
      note:'The advertisement may name a nearby business. It does not establish that this business occupied this building.'};
  }
  // T-4192: the block's name lettered across its front (data/context/1871/block_names.json).
  if (sign?.block && sign.signs?.some(s=>s.kind==='block')) {
    const b=sign.block, said=b.listing ? `Edwards 1871: “${b.listing.read_as ?? b.listing.text}”` : (b.locator ?? '');
    firmAttrs.block_name={value:b.name,confidence:'attested',sources:[b.source_id],
      note:`${said}. Which front of the block face it was is ${b.placed_by==='photograph'?'the photograph’s':'inferred'} (by its ${b.placed_by}); the lettering’s form is reconstructed (L-1871-block-names).`};
  }
  if (sign?.signs?.length) {
    firmAttrs.signs={value:sign.signs.map(x=>SIGN_WORDS[x.kind] ?? x.kind).join('; '),confidence:'reconstructed',sources:[],
      note:'Sign forms, colours, lettering and wording beyond the listing are reconstructed from period street views (L-1871-directory-signs).'};
  }
  // T-3804: a named building of 1871 (street_walls.json), or a front restyled to its street.
  const wallAttrs={}, wb=r.wall?.building, wp=r.wall?.profile ? doc.__wallProfiles?.[r.wall.profile] : null;
  if (wb) {
    wallAttrs.building={value:wb.name,confidence:wb.grade==='attested'?'attested':wb.grade==='inferred'?'inferred':'reconstructed',sources:wb.sources,note:wb.identity};
    wallAttrs.building_place={value:wb.place,confidence:'reconstructed',sources:wb.sources,note:'Where the sources put the building, set over the generated lots that stand there.'};
    wallAttrs.building_form={value:wb.form,confidence:'reconstructed',sources:wb.sources,note:'Built to the picture named, at the reconstructed tier (L-1871-street-walls).'};
  } else if (r.wall) {
    wallAttrs.street_wall={value:r.wall.profile ? `${wp?.label ?? r.wall.profile}: ${r.t.storeys} storeys, ${({round:'round-headed',segmental:'segmental-headed',hood:'corniced'})[r.wall.heads] ?? ''} windows${r.wall.mansard ? ', a mansard' : ''}` : 'restyled to its street',
      confidence:'reconstructed',sources:wp?.sources ?? [],note:`${wp?.note ?? ''} A generated front given its street's storeys and style${r.row?.added ? ', added where the block face had only side walls and gaps' : ''} (L-1871-street-walls).`.trim()};
  }
  // T-4183: a building drawn to its traced outline on the 1868-9 Sanborn atlas, and the name
  // the sheet prints on it, set against the directory's listings at this building.
  const sbAttrs={}, cols=Object.fromEntries((doc.fields?.buildings ?? []).map((k,i)=>[k,i]));
  const rowOf=k=>Array.isArray(r.row) ? (cols[k]==null ? null : r.row[cols[k]]) : r.row?.[k] ?? null;
  const outline=rowOf('sanborn');
  if (typeof outline==='string') {
    const sheet=/^s(\d+)_/.exec(outline)?.[1] ?? '?', storeys=rowOf('sheet_storeys');
    sbAttrs.sanborn_sheet={value:`Drawn to its outline on the 1868-9 Sanborn insurance atlas, sheet ${sheet}${storeys!=null ? `, which marks ${storeys} ${storeys===1 ? 'storey' : 'storeys'}` : ''}`,
      confidence:'inferred',sources:[SANBORN_SOURCE],
      note:`The sheet was surveyed two to three years before October 1871, so its footprint${storeys!=null ? ' and storeys are' : ' is'} inferred for the scene, fitted onto the block the drawn streets leave (L-1871-sanborn-drawn-4183; outline ${outline}).`};
    const printed=rowOf('sanborn_name');
    if (printed) {
      const want=sanbornWords(printed);
      const listed=[...(occ?.listings ?? []),...(occ?.upstairs ?? [])];
      const same=want.size ? listed.find(l=>[...want].every(w=>sanbornWords(l.name).has(w))) : null;
      sbAttrs.sanborn_name={value:printed,confidence:'attested',sources:[SANBORN_SOURCE],
        note:same ? `Printed on the sheet. Edwards' 1871 directory lists ${same.name} at this building (${same.address}, p. ${same.page}), which agrees.`
          : `Printed on the sheet, two to three years before the scene. ${listed.length ? `The directory listing placed on this building is ${listed[0].name}; ` : ''}where Edwards' 1871 directory lists the name, data/traces/sanborn_1868_9/names_1871.json gives its address. Neither source overwrites the other.`};
    }
  }
  // T-4007: the building's occupancy. A front the directory signs letter with a firm keeps its
  // firm alone (T-3803); a front with only a sign's generic trade takes a listing, never an estimate.
  // T-4192 round 4: a hotel the directory names as the whole building takes no estimated trade.
  const wholeRoom=rooms?.find(x=>x.whole) ?? null;
  const occAttrs=(!sign?.firm && occ && !(sign?.trade && occ.kind!=='L') && !(wholeRoom && occ.kind!=='L')) ? occupancyAttrs(occ,r) : {};
  const libs00=Object.keys(firmAttrs).length ? [...libertyIds,'L-1871-directory-signs'] : libertyIds;
  const libs0=Object.keys(occAttrs).length ? [...libs00,'L-1871-occupancy-4007',
    ...(occAttrs.occupant && occ.listings.some(l=>l.alpha) ? ['L-1871-vice-4196'] : [])] : libs00;
  // T-4014: the house's people, by the directory.
  const resAttrs=res ? residentsAttrs(res) : {};
  const libs1=Object.keys(resAttrs).length ? [...libs0,'L-1871-residents-4014'] : libs0;
  // T-4193: the named rooms the directory prints in it.
  const roomAttrs=roomsAttrs(rooms);
  const libs2=rooms?.length ? [...libs1,...roomLiberties(rooms)] : libs1;
  const libs3=r.wall ? [...libs2,'L-1871-street-walls','L-1871-side-walls-3843'] : libs2;
  const libs=Object.keys(sbAttrs).length ? [...libs3,'L-1871-sanborn-drawn-4183'] : libs3;
  // T-4196: an alphabetical line's other sources, so the card names them by their titles.
  const occCitations=occAttrs.occupant ? occ.listings.flatMap(l=>l.alpha?.citations ?? []) : [];
  const occTitle=occAttrs.occupant ? (occ.listings[0]?.name ?? null) : occAttrs.upstairs_offices ? occ.upstairs[0]?.name
    : occAttrs.use ? `${occ.trade} — estimated` : null;
  // a building whose only name is a room's takes it before a sign's generic trade or an estimate
  const listedTitle=occAttrs.occupant || occAttrs.upstairs_offices ? occTitle : null;
  const businessTitle=sign?.firm ? sign.firm.name : wholeRoom?.name || listedTitle || (rooms?.length ? rooms[0].name : null) || sign?.trade || occTitle || null;
  const name=selectedKind==='wall' && sign?.advertiser ? `${sign.advertiser.name} — wall advertisement`
    : selectedKind==='upper' && sign?.upper ? `${sign.upper.name} — upstairs business`
    : selectedKind && selectedKind!=='landmark' && businessTitle ? businessTitle
    : wb?.name ?? businessTitle ?? sbAttrs.sanborn_name?.value ?? (res?.length ? `Home of ${personDisplayName(res[0].name)}${res.length > 1 ? ` and ${res.length - 1} ${res.length > 2 ? 'others' : 'other'}` : ''}` : r.t.name);
  return {id,libertyIds:libs,sidecar:{name,phase:null,
    change_note:`A reconstructed ${r.t.name.toLowerCase()} in ${district.name ?? r.district}. Its footprint, height, facade and exact position are context choices, not an identified historical parcel.`,
    placement:{symbolic_location:district.name ?? r.district,position_confidence:'reconstructed',position_sources:district.sources ?? [],position_note:district.note ?? doc.source_limit ?? 'District-scale reconstruction from the pre-fire city evidence.'},
    attributes:{...wallAttrs,...sbAttrs,...firmAttrs,...occAttrs,...roomAttrs,...resAttrs,form:{value:`${r.t.storeys} storeys; ${r.t.roof} roof; ${r.t.material}`,confidence:'reconstructed',sources,note:definition.source_limit},dimensions:{value:`${r.w.toFixed(1)} × ${r.d.toFixed(1)} m; ${r.h.toFixed(1)} m to eaves`,confidence:'reconstructed',sources:[],note:'Bounded dimensions chosen for this context building; no parcel survey is claimed.'}},
    citations:[...(doc.citations ?? definition.citations ?? []),...(resAttrs.household ? [HOUSEHOLD_CITATION] : []),...firmCitations,...occCitations,...(rooms ?? []).flatMap(x=>x.citations ?? [])],research_note:'The whole-city context is a liberty recorded in the project’s liberties register. Named, documented structures can replace these forms as research and modelling continue.'}};
}

/**
 * Doc columns are declared in fields.buildings, enums.kit names kit templates.
 * Width/depth/eave scale the template's physical reference dimensions. Front is
 * local -Z; bearing is clockwise from north. Optional base_m is a terrain sample.
 * Infrastructure arrives in world ENU (x=e,y=datum,z=-n), never transformed here.
 */
/** The context's own rail layers (rail.glb), given way to by railway.js (T-3944). */
const RAIL_STANDIN_LAYERS=new Set(['rail_bed','rails','sleepers','rail_trestles']);

/** Draw each of a GLB's textures wider or taller than `max` px down to it (a canvas), once. */
function capKitTextures(root, max) {
  if (typeof document === 'undefined') return;
  const seen = new Set();
  root?.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      for (const t of Object.values(m)) {
        if (!t?.isTexture || seen.has(t)) continue;
        seen.add(t);
        const img = t.image; const w = img?.width ?? 0, h = img?.height ?? 0;
        if (!(Math.max(w, h) > max)) continue;
        try {
          const k = max / Math.max(w, h);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          img.close?.();
          t.image = canvas; t.needsUpdate = true;
        } catch { /* keep the sheet as it came */ }
      }
    }
  });
}

/** T-4070: mark every texture of a parsed GLB with the GLB's url and its image's index (`userData.glbPicture`). */
function markGlbPictures(gltf, url, cap) {
  const parser = gltf?.parser, json = parser?.json;
  if (!json?.textures || !parser.associations) return;
  const imageOf = new Map();
  for (const [object, ref] of parser.associations) {
    if (!object?.isTexture || !Number.isInteger(ref?.textures)) continue;
    const def = json.textures[ref.textures];
    const image = def?.source ?? def?.extensions?.EXT_texture_webp?.source ?? def?.extensions?.KHR_texture_basisu?.source;
    if (Number.isInteger(image) && object.source) imageOf.set(object.source, image);
  }
  gltf.scene.traverse((o) => {
    for (const m of [o.material].flat()) {
      for (const v of Object.values(m ?? {})) {
        if (!v?.isTexture || !imageOf.has(v.source) || v.userData.glbPicture) continue;
        // its size as drawn (capped), kept for when a phone swaps the page's copy for one texel
        const d = v.source.data, size = d?.width > 1 ? [d.width, d.height] : null;
        v.userData.glbPicture = { url, image: imageOf.get(v.source), cap, size };
      }
    }
  });
}

/** A kit node by the name kit.json gives it. GLTFLoader strips `[ ] . : /` from every node's
 * name (three's PropertyBinding.sanitizeNodeName), so a size variant's `brick_rowhouse.two__near`
 * loads as `brick_rowhousetwo__near`: look a name up as written, then as three renamed it. */
export function kitNode(root, name) {
  if (typeof name !== 'string' || !name) return undefined;
  return root.getObjectByName(name) ?? root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
}

// T-4102: where a building's id falls in [0, 1), for a kit variant drawn on a share of its
// buildings (interiors/lib/exterior.mjs idShare: FNV-1a over 'share:' and the id).
function idShare(id){
  if (typeof id!=='string') return 1;
  const s=`share:${id}`;
  let h=0x811c9dc5;
  for (let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193); }
  return (h>>>0)/4294967296;
}

// T-4325. In the 1871 city, Three visits thousands of building meshes for
// the eye and again for the sun. Give it a shorter list in the same order.
// Do this after matrix updates, using the projection Three is about to use.
// A shadow can fall into view from behind the eye. Keep every caster (also
// VSM receivers) and every parent, including those carrying sign overlays.
function cityDrawList(group) {
  const frustum = new THREE.Frustum(), projection = new THREE.Matrix4();
  // Borrow the group's layers and ordering, never reparent a mesh. The
  // complete children stay on the group for transforms, picking and edits.
  const branch = Object.create(group), list = [];
  branch.children = list;
  let target = null;
  function restore() {
    if (!target) return;
    const children = target.children, i = children.indexOf(branch);
    if (i !== -1) children[i] = group;
    if (target.onBeforeRender === select) target.onBeforeRender = THREE.Object3D.prototype.onBeforeRender;
    target = null;
  }
  function finish() { restore(); list.length = 0; }
  // A nested render, if any, must see the complete group from the start.
  branch.updateMatrixWorld = force => { restore(); group.updateMatrixWorld(force); };
  function select(renderer, scene, camera) {
    const i = scene.children.indexOf(group);
    if (i < 0 || camera.isArrayCamera || renderer.xr?.isPresenting) { restore(); return; }
    const vsm = renderer.shadowMap?.type === THREE.VSMShadowMap;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      THREE.WebGLCoordinateSystem, camera.reversedDepth);
    const children = group.children;
    for (let j = 0; j < children.length; j++) {
      const child = children[j];
      if (child.visible === false) continue;
      if (!child.castShadow && !(vsm && child.receiveShadow) && child.frustumCulled &&
          !child.children.length && (child instanceof StreetMesh || child instanceof StreetInstances) &&
          child.layers.test(camera.layers) && !frustum.intersectsObject(child)) continue;
      list.push(child);
    }
    scene.children[i] = branch;
  }
  return scene => {
    // Leave other scene hooks and alternate passes alone.
    if (!group.visible || group.parent !== scene || target ||
        scene.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    target = scene;
    scene.onBeforeRender = select;
    return finish;
  };
}

export async function createCityContext({ doc, dataBase, terrain, confidence = null,
  detail = 'full', footprints = [], problems = [], trackLaid = false, splitNearTiles = true, quayRoutes = new Map() } = {}) {
  const group = new THREE.Group(); group.name = 'context:1871';
  const out = {
    group, doc, decks: doc.walk_decks ?? [], quayAccessIds: [...quayRoutes.keys()],
    census: { buildings: 0, dropped: 0, trees: 0, triangles: 0, meshes: 0, visibleTriangles: 0, visibleMeshes: 0,
      visibleBuildings: 0, visibleTrees: 0, nearTiles: 0, farTiles: 0, styleCounts: {}, districtCounts: {} },
    pickAt: () => null, treeStems: () => [], setSeason: () => {}, update: () => {}, dispose: () => {},
  };
  const loader = new GLTFLoader();
  const infrastructure = doc.infrastructure_glbs ?? (doc.infrastructure_glb ? [doc.infrastructure_glb] : []);
  let definition, kit, streets;
  try {
    [definition, kit, ...streets] = await Promise.all([
      json(new URL(doc.kit_definition ?? 'context/1871/kit.json', dataBase)),
      loader.loadAsync(new URL(doc.kit_glb ?? 'context/1871/kit.glb', dataBase).href),
      ...infrastructure.map(path => loader.loadAsync(new URL(path, dataBase).href)),
    ]);
  } catch (error) {
    problems.push(`1871 context: ${error.message}`);
    return out;
  }
  // The owner, 2026-12-01: 1871 "crashing repeatedly" on his phone after the T-3950/T-3951
  // round, whose kit facade sheets went from 1024 to 2048 px (two 21 MB textures where there
  // had been 5 MB ones). Light detail (a phone's boot) draws them at 1024, as before that
  // round: the same picture, softer close up; Balanced and Full keep the 2048 sheets.
  if (detail === 'light') capKitTextures(kit.scene, 1024);
  // T-4077: the rooms behind the windows (fake-rooms-1871.js), loaded while the town is laid out;
  // without the published atlas every pane keeps its dark room.
  const roomsLoading=loadFakeRooms({dataBase,year:'1871',problems}).catch(error=>{ problems.push(`1871 fake rooms: ${error.message}`); return null; });
  // T-4070: each kit picture marked with its GLB and image (and the cap it was drawn at), so
  // street-through.js can let it go inside a building and bring it back from the file.
  markGlbPictures(kit, new URL(doc.kit_glb ?? 'context/1871/kit.glb', dataBase).href, detail === 'light' ? 1024 : null);
  kit.parser = null;   // T-4009: its scene is all that is used from here; the parser holds the whole file (5 MB)
  // And the streets', bridges' and docks' (T-4009, the iPhone log of 2026-12-27): Safari's snapshot found
  // their three files, every view cut from them and their JSON held for the visit, 43 MB in all.
  for (const asset of streets) asset.parser = null;
  // T-3686: the jaunt stops' detail rings. Optional: without them every front
  // keeps its instanced stand-in.
  let rings=null;
  if (doc.detail_rings && definition.fronts) {
    try { rings=await json(new URL(doc.detail_rings,dataBase)); }
    catch (error) { problems.push(`1871 context detail rings: ${error.message}`); }
    // 2026-12-01 (1871 losing its graphics context on the owner's phone after the T-3944..T-3953
    // round): Light (a phone) models the fronts within 60 m of a stop, not the ring file's 100 m;
    // beyond, a front keeps its instanced stand-in, the same silhouette and colour. 203 -> 160 MB.
    if (rings?.radius_m) rings={...rings,radius_m:{...rings.radius_m,light:Math.min(rings.radius_m.light ?? 100,LIGHT_RING_M)}};
  }
  // T-4807: the walls, river lots and viaducts are independent after
  // the rings arrive. A missing optional table must not drop its siblings.
  const optionalTable = async (name, label) => {
    if (!name) return null;
    try { return await json(new URL(name, new URL(doc.detail_rings, dataBase))); }
    catch (error) { problems.push(`1871 ${label}: ${error.message}`); return null; }
  };
  const [walls, riverDoc, viaducts] = await Promise.all([
    optionalTable(rings?.street_walls, 'street walls'),
    optionalTable(doc.detail_rings && doc.scene === '1871' && 'river_front_1871.json', 'river front data'),
    optionalTable(rings?.viaducts, 'viaducts'),
  ]);
  const geometries = new Set(), materials = new Set(), textures = new Set();
  // T-4107 (the low-end PC, 2026-12-11): building the city stood the page still twice for 5-8 s
  // (the streets' surfaces and the rows, then the fronts, the river front and the signs). The
  // same work, with the page let paint between its steps and every few hundred rows.
  const breathe = createCheckpoint({ budgetMs: 150 });
  const pause = async () => { const p = breathe(); if (p) await p; };
  // Confidence must discard/dither the sun's depth pass as well as the colour
  // pass. Keep one depth owner per colour material, as buildings.js does: a
  // global shared owner can retain another caster's cached map uniforms.
  const depthMaterials = new Map();
  const depthFor = material => {
    let depth = depthMaterials.get(material);
    if (!depth) {
      depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      confidence?.patch(depth);
      Object.assign(depth, {
        visible: material.visible, wireframe: material.wireframe,
        // Native getDepthMaterial still chooses PCF/VSM shadow sidedness.
        side: material.shadowSide !== null ? material.shadowSide : material.side,
        map: material.map, alphaMap: material.alphaMap,
        alphaTest: material.alphaToCoverage === true ? 0.5 : material.alphaTest,
        clipShadows: material.clipShadows, clippingPlanes: material.clippingPlanes,
        clipIntersection: material.clipIntersection,
        displacementMap: material.displacementMap,
        displacementScale: material.displacementScale, displacementBias: material.displacementBias,
        wireframeLinewidth: material.wireframeLinewidth, linewidth: material.linewidth,
      });
      depthMaterials.set(material, depth);
      materials.add(depth);
    }
    return depth;
  };
  const remember = root => root.traverse(object => {
    if (!object.isMesh) return;
    if (!object.geometry.getAttribute('_confidence')) throw Error(`1871 context mesh ${object.name} lacks confidence`);
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (materials.has(material)) continue;
      materials.add(material); confidence?.patch(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  // T-4025: the kit's walls and roofs weathered building by building (city-weather-1871.js),
  // before the confidence patch keys itself over them.
  const groundY=+(doc.surface_heights_m?.ground ?? 3.2);
  // the walls' photographed relief close to (wall-close-1871.js); Light keeps the photograph without it
  const closeRelief=detail!=='light';
  kit.scene.traverse(object=>{
    if (!object.isMesh) return;
    for (const m of [object.material].flat()) {
      if (m?.name==='city_context_1871_atlas') weatherCity(m,{atlas:true,groundY,bump:closeRelief});
      // T-4144: a detail front's age from its own tint (its wall colour over its family's match)
      else if (/^fronts_(brick|stone|clapboard|painted)$/.test(m?.name ?? '')) weatherCity(m,{atlas:false,family:m.name.slice(7),groundY,bump:closeRelief,match:definition.fronts?.materials?.[m.name.slice(7)]?.match ?? null});
      // T-4144: the fronts' parts: glazing furnished and polished, iron, trim and canvas worn
      else if (m?.name==='fronts_parts') weatherParts(m,{groundY});
    }
  });
  remember(kit.scene);
  // T-4075: the held interiors' ground floors, cut out of the buildings' stone bases
  out.holdCut=(cuts)=>setHoldCut(cuts);
  out.census.walkSurfaces=doc.walk_surfaces?.length ?? 0;
  const infrastructureMeshes=[], houseFrames=[];
  const PLANK_FLOOR=new Map();
  let walkMaterial=null;
  out.census.infrastructureSourceMeshes=0;
  const pivots=doc.scene==='1871' ? (doc.bridges ?? []).map(b=>b.center).filter(c=>Array.isArray(c) && c.length>=2) : [];
  out.census.pivotPiers=0; out.census.pivotPierTriangles=0;
  const swingRows=doc.scene==='1871' ? swingBridgeRows(doc) : [], bridgeCurves=[];
  // Kevin, 2026-12-25, a strip of green across Clark Street where the paving met the bridge: the planks
  // that slope from each deck's edge to the street, drawn with the plank crossings (bridge-aprons-1871.js)
  const aprons=doc.scene==='1871' ? bridgeAprons(doc) : [];
  let apronsDrawn=false;
  out.apronHeight=(e,n)=>apronHeight(aprons,e,n);
  out.census.bridgeAprons=aprons.length;
  out.census.infrastructureTriangles=0;
  for (const asset of streets) {
    remember(asset.scene);
    asset.scene.updateMatrixWorld(true);
    const batches=new Map(), sourceGeometries=new Set();
    asset.scene.traverse(object => {
      if (!object.isMesh) return;
      if (Array.isArray(object.material)) throw Error('1871 infrastructure: portable primitives must each have one material');
      const layer=object.userData.layer ?? object.parent?.userData.layer ?? 'infrastructure';
      // T-3944: where the scene lays its railways track by track (railway.js), the plan's
      // stand-in strips of ballast, iron and sleepers and its trestle boxes are not drawn
      if (trackLaid && RAIL_STANDIN_LAYERS.has(layer)) return;
      if (layer==='walks' && !walkMaterial) walkMaterial=object.material;
      const castShadow=layer==='bridges';
      // One atlas/material per portable primitive. Group by attribute layout as
      // well as material and shadow behaviour, retaining every authored channel.
      const layout=Object.entries(object.geometry.attributes).sort(([a],[b])=>a.localeCompare(b))
        .map(([name,a])=>`${name}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`).join('|');
      // T-3685 follow-up: the street layers (roadways, walks, crossings) draw as ground
      // decals in a fixed order (street-surfaces-1871.js STREET_DECAL_ORDER), so the
      // walks and the crossings, which share the plank material, each get their own batch.
      const decal=STREET_DECAL_ORDER[layer]!=null ? `:${layer}` : '';
      const key=`${object.material.uuid}:${castShadow}:${!!object.geometry.index}:${layout}${decal}`;
      if (!batches.has(key)) batches.set(key,{material:object.material,castShadow,parts:[],layers:new Set(),sources:new Set()});
      const batch=batches.get(key);
      // A GLB node transform is part of the asset. Bake it into this assembled
      // draw buffer once; position, normal, tangent and all other attributes keep
      // their meanings, including the custom confidence and original UVs.
      const part=object.geometry.clone().applyMatrix4(object.matrixWorld);
      batch.parts.push(part);
      if (doc.scene==='1871' && layer==='bridge_tender' && object.material.name==='1871_iron') collectHouseFrames(part,houseFrames);
      batch.layers.add(layer);
      for (const source of object.userData.sources ?? object.parent?.userData.sources ?? []) batch.sources.add(source);
      sourceGeometries.add(object.geometry);
      out.census.infrastructureSourceMeshes++;
    });
    for (const batch of batches.values()) {
      const decal=[...batch.layers].some((l)=>STREET_DECAL_ORDER[l]!=null);
      if (!apronsDrawn && aprons.length && batch.layers.has('crossings') && batch.material.name==='1871_plank') {
        batch.parts.push(apronGeometry(THREE,aprons,batch.parts[0]));
        apronsDrawn=true;
      }
      let geometry=mergeGeometries(batch.parts,false);
      for (const part of batch.parts) part.dispose();
      if (!geometry) throw Error('1871 infrastructure: incompatible portable geometry attributes');
      // the swing bridges' round stone pivot piers, turned round and shaded as a curve (bridge-piers-1871.js)
      if (pivots.length && batch.layers.has('bridge_piers') && batch.material.name==='1871_stone') {
        const round=roundPivotPiers(geometry,pivots,PIER_SIDES[detail] ?? PIER_SIDES.full);
        if (round) { geometry.dispose(); geometry=round.geometry; out.census.pivotPiers+=round.piers; out.census.pivotPierTriangles+=round.triangles; }
      }
      // their bowed chords, round rods and lamp posts, drawn as curves in meshes of their own (bridge-curves-1871.js)
      const curved=swingRows.length && batch.layers.has('bridge_trusses') ? /^1871_(timber|iron)$/.exec(batch.material.name ?? '')?.[1] : null;
      if (curved) {
        const took=takeBridgeCurves(geometry,swingRows,curved);
        if (took) { geometry.dispose(); geometry=took.geometry; bridgeCurves.push(bridgeCurveMesh(took.taken,curved,batch.material,detail)); }
      }
      geometry.computeBoundingBox(); geometry.computeBoundingSphere(); geometries.add(geometry);
      // Kevin, 2026-12-06, on the State Street bridge: "some pixely surfaces show ... they flash and
      // flicker". Each bridge's edge stringers (city_1871_emit.py draw_bridge) lie with their tops
      // in its deck's plane, a 0.6 m band along each footway by the railing, and the quays' and
      // tenders' plank floors meet the same timbers: two floors in one plane, each won by the
      // other a pixel at a time as the eye moves. The plank floors that write depth (not the
      // walks and crossings, which are decals) are pulled toward the eye a little, as the docks'
      // ground is (landmarks.js, factor -1), so the boards always lie over the timbers.
      // Kevin, 2026-12-11, at the end of LaSalle Street on the north bank: "when walking under
      // past this dock area i could see through it but over it it looks solid". The quays',
      // bridges' and tenders' plank floors are one face each, wound to face up, so from the bank
      // or a deck below them, or a boat under a bridge, the boards were culled and the eye saw
      // the sky and the town through the dock. They are drawn from both sides (PLANK_FLOOR_SIDE):
      // the boards' underside over the framing, lit from below, at no added triangle or byte.
      let material=batch.material;
      if (!decal && material.depthWrite!==false && /_plank$/.test(material.name ?? '')) {
        material=PLANK_FLOOR.get(material) ?? PLANK_FLOOR.set(material,material.clone()).get(material);
        material.polygonOffset=true; material.polygonOffsetFactor=-1; material.polygonOffsetUnits=-1;
        material.side=PLANK_FLOOR_SIDE;
        materials.add(material);
      }
      const mesh=new StreetMesh(geometry,material);
      mesh.name=`context:1871:infrastructure:${[...batch.layers].join('+')}:${batch.material.name}`;
      mesh.receiveShadow=true; mesh.castShadow=batch.castShadow;
      if (mesh.castShadow) mesh.customDepthMaterial=depthFor(batch.material);
      mesh.userData={layer:'infrastructure',layers:[...batch.layers],sources:[...batch.sources],confidence:'reconstructed',
        sourceMeshes:batch.parts.length,triangles:(geometry.index?.count ?? geometry.attributes.position.count)/3};
      infrastructureMeshes.push(mesh); group.add(mesh);
      out.census.infrastructureTriangles+=mesh.userData.triangles;
    }
    // The original draw objects are no longer used. Only the merged buffers
    // remain resident; shared materials/textures are released with the layer.
    for (const geometry of sourceGeometries) { geometry.dispose(); geometries.delete(geometry); }
  }
  await pause();
  // T-3685: the streets' painted surfaces (wood block, boulders, dirt, planks)
  // and the raised walks' kerb boards and crossing steps, from the floors.
  const surfacing=dressStreetSurfaces(infrastructureMeshes,{walkSurfaces:doc.walk_surfaces ?? [],
    heights:doc.surface_heights_m ?? {},detail,confidence,rings:rings?.rings ? rings : null,streets:doc.streets ?? []});
  for (const texture of surfacing.textures) textures.add(texture);
  for (const material of surfacing.materials) materials.add(material);
  for (const mesh of surfacing.meshes) {
    geometries.add(mesh.geometry); infrastructureMeshes.push(mesh); group.add(mesh);
    out.census.infrastructureTriangles+=mesh.userData.triangles;
  }
  out.census.streetSurfaces=surfacing.census;
  out.raisedFloors=surfacing.floors ?? [];   // the walks' raised stretches, for the earth trodden onto them (landmarks.js treadOn)
  const houses=bridgeHouses(houseFrames,detail==='light');
  if (houses) {
    remember(houses);
    infrastructureMeshes.push(houses); group.add(houses);
    out.census.bridgeHouses=houses.count;
    out.census.infrastructureTriangles+=houses.userData.triangles;
  }
  for (const mesh of bridgeCurves) {
    remember(mesh);
    infrastructureMeshes.push(mesh); group.add(mesh);
    out.census.infrastructureTriangles+=mesh.userData.triangles;
  }
  out.census.bridgeCurves=bridgeCurves.map(m=>m.userData.bridges);
  // Kevin 2026-12-11: the burnt district's walks, crossings, kerbs and roadways burn with it
  // (fire-ground.js): plank charred and gone to ash, stone smoked, the dirt strewn with brick.
  if (doc.scene==='1871') {
    const burns={};
    for (const mesh of infrastructureMeshes) {
      const kind=groundKind(mesh.userData?.layers ?? [],mesh.material?.name);
      if (kind!==null && patchFireGround(mesh.material,kind)) burns[mesh.material.name]=kind;
    }
    // T-4631 (the walkthrough of 2026-12-24: "the burnt district is clean dark ground with neat
    // rectangles"): the bare ground between the burnt buildings, where no yard is laid over it (the
    // lumber district, the open lots), lay pale and swept. It burns as the backs of the lots do:
    // cinders and ash, strewn, by the fire's own minute at each place. The ground's materials are
    // the ones that carry its picture (terrain.js groundMaterial); the water is not one.
    let bare=0;
    terrain?.group?.traverse?.((o)=>{
      for (const m of [].concat(o.material ?? [])) if (m?.userData?.groundTex && patchFireGround(m,GROUND_KIND.yard)) bare++;
    });
    if (bare) burns['terrain']=GROUND_KIND.yard;
    out.census.fireGround=burns;
  }
  await pause();
  const collisions = new Map();
  const collisionCellM = 64;
  function indexCollision(r) {
    for (let i=Math.floor((r.e-r.radius)/collisionCellM);i<=Math.floor((r.e+r.radius)/collisionCellM);i++) {
      for (let j=Math.floor((r.n-r.radius)/collisionCellM);j<=Math.floor((r.n+r.radius)/collisionCellM);j++) {
        const cell=`${i},${j}`;
        if (!collisions.has(cell)) collisions.set(cell,[]);
        collisions.get(cell).push(r);
      }
    }
  }
  // T-3869: the viaduct's deck is a floor (sloped ribbons), so the walker, the figures and the
  // teams go up over it; its track clears the generic rows it runs through (below).
  let viaductBuilt=null;
  out.viaductHeight=()=>null;
  if (viaducts) {
    try {
      viaductBuilt=buildViaducts(viaducts,{roadY:+(doc.surface_heights_m?.road ?? 3.23),map:walkMaterial?.map ?? null,lite:detail==='light',trackLaid});
      for (const material of viaductBuilt.materials) { confidence?.patch(material); materials.add(material); }
      for (const mesh of viaductBuilt.meshes) {
        if (mesh.castShadow) mesh.customDepthMaterial=depthFor(mesh.material);
        // Kevin, 2026-12-06, the north end of the State Street bridge flickering: the viaduct's
        // first deck strips lie a centimetre or less over the roadway, and the street's surfaces
        // (decals pulled toward the eye, STREET_DECAL_ORDER) came through them in patches. Drawn
        // after the street decals, the viaduct's timber is laid over whatever they painted.
        mesh.renderOrder=Math.max(mesh.renderOrder,VIADUCT_ORDER);
        geometries.add(mesh.geometry); infrastructureMeshes.push(mesh); group.add(mesh);
        out.census.infrastructureTriangles+=mesh.userData.triangles;
      }
      out.viaductHeight=viaductBuilt.heightAt;
      // T-3944: the posts of the bents a walker can pass under are solid
      for (const p of viaductBuilt.posts ?? []) {
        const h=p.half, pts=[[p.e-h,p.n-h],[p.e+h,p.n-h],[p.e+h,p.n+h],[p.e-h,p.n+h]];
        indexCollision({id:'viaduct-post',pts,e:p.e,n:p.n,w:2*h,d:2*h,
          radius:Math.SQRT2*h,cos:1,sin:0,viaductPost:true});
      }
      out.census.viaducts=viaductBuilt.census;
    } catch (error) { problems.push(`1871 viaducts: ${error.message}`); viaductBuilt=null; }
  }
  // Build once, after raised walks, steps and the viaduct have supplied their floors.
  const floors=createContextFloorIndex([...(doc.walk_surfaces ?? []),...(surfacing.floors ?? []),...(viaductBuilt?.floors ?? []),...aprons]);
  out.floorHeight=floors.heightAt;
  out.flagFrontages=STONE_FLAG_FRONTAGES;   // T-4956: which of those walks are stone, for the sound of a step
  out.census.floorCells=floors.cells;
  // T-3843: the street meshes are merged city-wide, one per surface and layer, so every view
  // drew every street of the city (some 315,000 triangles on the light tier at each stop),
  // whatever lay behind the camera. Each large one is cut into squares of two context tiles
  // (a kilometre), so the frustum leaves out what is behind the view at a few more draws.
  // Nothing is added, moved or redrawn differently: the same triangles, fewer of them sent.
  const infraCellM=2*(doc.tile_m ?? 500);
  for (let i=infrastructureMeshes.length-1;i>=0;i--) {
    if (infrastructureMeshes[i].selectBridges) continue;   // it sends the bridges in view only, itself
    const mesh=infrastructureMeshes[i], pieces=splitByCell(mesh.geometry,infraCellM,6000);
    if (!pieces) continue;
    group.remove(mesh); geometries.delete(mesh.geometry); mesh.geometry.dispose();
    // T-4009: the uncut sheet's arrays too (8 MB in 1871): a material's own hooks can keep its mesh
    for (const key of Object.keys(mesh.geometry.attributes)) mesh.geometry.deleteAttribute(key);
    mesh.geometry.setIndex(null);
    const made=pieces.map(({geometry,key,triangles})=>{
      const piece=new StreetMesh(geometry,mesh.material);
      piece.name=`${mesh.name}:${key}`; piece.renderOrder=mesh.renderOrder;
      piece.receiveShadow=mesh.receiveShadow; piece.castShadow=mesh.castShadow;
      if (mesh.customDepthMaterial) piece.customDepthMaterial=mesh.customDepthMaterial;
      piece.userData={...mesh.userData,triangles,piece:key};
      geometries.add(geometry); group.add(piece);
      return piece;
    });
    infrastructureMeshes.splice(i,1,...made);
  }
  out.census.infrastructureMeshes=infrastructureMeshes.length;
  // The owner's iPhone, 2026-12-08 (1871 over the phone's memory): the streets, walks, kerbs,
  // crossings, bridges and viaduct are drawn and walked by their data (floors, decks), never read
  // back: no pick raycasts them and the fire burns none of them (city-fire.js reads the near, far
  // and detail tiers only). A phone lets their page copies go once uploaded, as it does the
  // rest of a layer's (upload-release.js); the bounds it culls by are kept.
  for (const m of infrastructureMeshes) m.geometry.userData.releaseKeep=[];
  // 2026-12-09 (the owner's phone, 1871): the kerbs, bridges, walks and crossings a phone has not
  // drawn yet keep their page arrays, about 18 MB on arrival, their normals and 1s in floats.
  // Normals go to Int8 x 4 as the far tiles' do, and a channel of 1s to the shared buffer:
  // the same surfaces, read by the shaders as before.
  for (const m of infrastructureMeshes) {
    const g=m.geometry, nrm=g.attributes.normal, conf=g.attributes._confidence;
    if (nrm?.array instanceof Float32Array && nrm.itemSize===3 && !nrm.isInterleavedBufferAttribute) g.setAttribute('normal',compactNormals(nrm.array));
    if (conf?.array instanceof Float32Array && conf.itemSize===1 && !conf.isInterleavedBufferAttribute
      && conf.array.length>=conf.count && conf.array.every(v=>v===1)) g.setAttribute('_confidence',onesAttribute(conf.count));
  }
  // T-4001: the thin edges `light` draws only near the eye (update, below)
  const edgeMeshes=infrastructureMeshes.filter(m=>(m.userData.layers ?? []).length && m.userData.layers.every(l=>LIGHT_EDGE_LAYERS.has(l)));
  for (const m of edgeMeshes) if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  const templates = new Map(definition.templates.map(t => [t.id, t]));
  // T-4102: a template's size variants (a low stable, a narrow shed, a two-storey town house)
  // are templates of their own, each set under `<id>.<variant>`.
  for (const t of definition.templates) for (const v of t.variants ?? []) templates.set(`${t.id}.${v.variant}`, v);
  const columns = Object.fromEntries((doc.fields?.buildings ?? []).map((key, index) => [key, index]));
  const value = (row, key, fallback) => Array.isArray(row) ? (columns[key] == null ? fallback : row[columns[key]]) : (row[key] ?? fallback);
  const enumValue = (kind, v) => typeof v === 'number' ? doc.enums?.[kind]?.[v] : v;
  const tileM = doc.tile_m ?? 640;
  const tiles = new Map();
  const placed = [...footprints,...(viaductBuilt?.clears ?? [])].filter(f => f.pts?.length >= 3).map(f => ({ ...f,
    e0: Math.min(...f.pts.map(p => p[0])), e1: Math.max(...f.pts.map(p => p[0])),
    n0: Math.min(...f.pts.map(p => p[1])), n1: Math.max(...f.pts.map(p => p[1])),
  }));
  // A generic lot whose middle falls just outside a structure's footprint can still stand
  // metres inside it: the filler front on Randolph Street inside the Court House square, the two
  // beside the Chamber of Commerce sunk into its walls (Kevin, 2026-12-04). So a lot is dropped
  // too when a corner, taken REACH_M in from its own walls, lies inside the footprint; a lot that
  // only touches a structure's line keeps its place, and so does a row a named building of
  // street_walls.json is built on (the St. James Hotel's back wall meets Crosby's).
  const REACH_M = 0.5;   // 57 lots in 1871 reach a structure this far (35 structures)
  const innerCorners = r => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sz]) => {
    const x=sx*Math.max(r.w/2-REACH_M,0), z=sz*Math.max(r.d/2-REACH_M,0);
    return [r.e+r.cos*x+r.sin*z, r.n+r.sin*x-r.cos*z];
  });
  // T-4107: the structures are looked up in a 64 m grid of their bounds, not scanned whole for each
  // of the ~38,500 rows (1.5-2 s of the low-end PC's 1871 load). The same structures pass the same
  // test, in the same order, so the same rows drop.
  const PLACED_CELL_M = 64, placedCells = new Map();
  placed.forEach((f, i) => {
    for (let ce = Math.floor(f.e0/PLACED_CELL_M); ce <= Math.floor(f.e1/PLACED_CELL_M); ce++)
      for (let cn = Math.floor(f.n0/PLACED_CELL_M); cn <= Math.floor(f.n1/PLACED_CELL_M); cn++) {
        const key = `${ce},${cn}`;
        if (!placedCells.has(key)) placedCells.set(key, []);
        placedCells.get(key).push(i);
      }
  });
  const placedNear = r => {
    const seen = new Set();
    for (let ce = Math.floor((r.e-r.radius)/PLACED_CELL_M); ce <= Math.floor((r.e+r.radius)/PLACED_CELL_M); ce++)
      for (let cn = Math.floor((r.n-r.radius)/PLACED_CELL_M); cn <= Math.floor((r.n+r.radius)/PLACED_CELL_M); cn++)
        for (const i of placedCells.get(`${ce},${cn}`) ?? []) seen.add(i);
    return [...seen].sort((a, b) => a - b).map(i => placed[i]);
  };
  const droppedByStructure = r => placedNear(r).some(f => r.e+r.radius >= f.e0 && r.e-r.radius <= f.e1
    && r.n+r.radius >= f.n0 && r.n-r.radius <= f.n1 && (inside(r.e,r.n,f.pts)
      || f.pts.some(([e,n]) => contains(r,e,n,0))
      || !r.wall?.building && innerCorners(r).some(([e,n]) => inside(e,n,f.pts)) && (out.census.reaching = (out.census.reaching ?? 0) + 1)));
  function contains(r,e,n,pad=.25) {
    const dx=e-r.e, dz=-(n-r.n);
    const x=r.cos*dx-r.sin*dz, z=r.sin*dx+r.cos*dz;
    return Math.abs(x)<r.w/2+pad && Math.abs(z)<r.d/2+pad;
  }
  // A restyled row keeps its id, place and footprint; its kit (storeys), height, front and
  // tone are its street's (street_walls.json `rows`). An added front is a row of its own.
  if (walls?.profiles) Object.defineProperty(doc,'__wallProfiles',{value:walls.profiles,enumerable:false,configurable:true});
  const wallBuildings=new Map((walls?.buildings ?? []).map(b=>[b.id,b]));
  const wallOf=(style,owner)=>({...style,profile:walls.profiles?.[owner] ? owner : null,building:wallBuildings.get(owner) ?? null});
  const wallRows=[];
  for (const row of doc.buildings ?? []) {
    const over=walls && !Array.isArray(row) ? walls.rows?.[row.id] : null;
    if (!over) { wallRows.push(row); continue; }
    const [kit,eave_m,facade,tone,style,owner]=over;
    wallRows.push({...row,kit,eave_m,facade,tone,row:'attached',wall:wallOf(style,owner)});
  }
  for (const [id,e,n,width_m,depth_m,eave_m,bearing_deg,kit,tone,facade,style,owner,base_m] of walls?.fill ?? []) {
    wallRows.push({id,e,n,width_m,depth_m,eave_m,bearing_deg,kit,tone,facade,district:'central_business',base_m,row:'attached',walk_gap_m:.06,
      wall:wallOf(style,owner),added:true});
  }
  out.census.wallFronts=walls?.fill?.length ?? 0;
  // T-3947: the river lots are kit rows like any other (the same templates, burning with the city).
  for (const b of riverDoc?.buildings ?? []) wallRows.push({...b});
  out.census.riverLots=riverDoc?.buildings?.length ?? 0;
  // T-3553: the docks' goods and drays, for the people to keep out of (town-1871.js standingThings1871).
  out.riverProps=riverDoc?.props ?? null;
  const lotFootprints=[];
  for (const row of wallRows) {
    { const p = breathe(); if (p) await p; }
    const name = enumValue('kit', value(row, 'kit'));
    const kitT = templates.get(name);
    if (!kitT) throw Error(`1871 context: unknown kit ${name}`);
    const e=+value(row,'e'), n=+value(row,'n'), w=+value(row,'width_m'), d=+value(row,'depth_m'), h=+value(row,'eave_m');
    // T-4102: the size variant the town draws it with: the first whose bounds it is under
    // (interiors/lib/exterior.mjs formOf chooses the same way, so its rooms answer this outside).
    // A variant drawn on a share of a kit's buildings (`share_by_id`, a cottage of one and a half
    // storeys) takes the buildings whose id falls under the share (exterior.mjs idShare).
    const rowId=value(row,'id',null);
    const sized={eave_below_m:h,width_below_m:w,share_by_id:idShare(rowId)};
    // T-4113: a form drawn for a building the 1868-9 Sanborn sheet reads at its storeys
    // (`sheet_storeys`) is met by that reading exactly, and by no other building.
    const sheet=value(row,'sheet_storeys',null);
    const t=(kitT.variants ?? []).find(v=>Object.entries(v.when ?? {}).every(([k,x])=>k==='sheet_storeys' ? sheet===x : sized[k]<x)) ?? kitT;
    const bearing=+value(row,'bearing_deg',0);
    if (![e,n,w,d,h,bearing].every(Number.isFinite) || Math.min(w,d,h)<=0) throw Error('1871 context: invalid placement dimensions');
    const base=+value(row,'base_m',terrain.surfaceHeight(e,n));
    const r=new CityPlacement(row,t,e,n,w,d,h,base,bearing,
      value(row,'id',`${e},${n}`),enumValue('district',value(row,'district','city')));
    if (droppedByStructure(r)) { out.census.dropped++; continue; }
    const key=`${Math.floor(e/tileM)},${Math.floor(n/tileM)}`;
    if (!tiles.has(key)) tiles.set(key,{e:(Math.floor(e/tileM)+.5)*tileM,n:(Math.floor(n/tileM)+.5)*tileM,sets:new Map(),pairs:[]});
    const tile=tiles.get(key);
    // T-3947-fronts: a shop front the rings build in detail stands on the kit's `ring` form, whose
    // storefront and cornice keep inside the detail's (city_context_emit.py build_mesh ring=True).
    let setName=t.variant ? `${name}.${t.variant}` : name;
    r.frKey=setName;   // T-4077: the form whose rooms stand behind its windows (fake-rooms-1871.js)
    if (t.nodes.ring && rings && definition.fronts && ringedShop(r,rings,detail,value)) {
      // The form's own, not the kit's: under the kit's name alone every shop of a kit in a ring stood
      // in the body of whichever of its forms was laid first, and a floor of windows rose over the
      // one-storey front of J. Kennedy's saloon, 29 North State (Kevin's picture, 2026-12-25).
      setName=`${setName}#ring`;
      if (!templates.has(setName)) templates.set(setName,{...t,nodes:{...t.nodes,near:t.nodes.ring},triangles:{...t.triangles,near:t.triangles.ring ?? t.triangles.near}});
    }
    if (!tile.sets.has(setName)) tile.sets.set(setName,[]);
    tile.sets.get(setName).push(r);
    // One spatial index serves future walker collision; no per-frame city scan.
    indexCollision(r);
    out.census.buildings++;
    out.census.styleCounts[name]=(out.census.styleCounts[name] ?? 0)+1;
    out.census.districtCounts[r.district]=(out.census.districtCounts[r.district] ?? 0)+1;
    lotFootprints.push(r);
  }
  // T-4025: no two neighbours on a block face the same form in the same paint (the owner's
  // survey, 2026-12-06: one white frame shop after another up North Clark Street). A generic row
  // whose side neighbour has its form and its colour takes the next tone of its palette that
  // differs from both neighbours. Rows a street's own views restyled (street_walls.json) keep theirs.
  await pause();
  out.census.retoned=retoneNeighbours(lotFootprints,value,columns);
  await pause();
  // T-4179: the walls' coal soot by district (city-weather-1871.js), from the placements' own districts
  const sootField=setSootField(lotFootprints,doc.extent);
  if (sootField) textures.add(sootField);
  // T-3870: the yard ground round the stops, cut lot by lot round the buildings (and the landmarks) standing on it.
  if (surfacing.layYardLots) {
    const lotMap=surfacing.layYardLots([...lotFootprints,...placed]);
    if (lotMap) textures.add(lotMap);
  }
  out.containsBuilding = (e,n,pad=.25) => (collisions.get(`${Math.floor(e/collisionCellM)},${Math.floor(n/collisionCellM)}`) ?? []).some(r=>contains(r,e,n,pad));
  // T-3734: what a flight must clear, each building's outline and its roof's top (the kit's
  // eave-to-ridge rise scaled as the building is, and a metre for its chimneys).
  out.skyline = () => {
    const list = [];
    for (const tile of tiles.values()) for (const rows of tile.sets.values()) for (const r of rows) {
      if (r.isTree || !r.pts) continue;
      list.push({ pts:r.pts, top:r.base + r.h * (1 + (Number(r.t?.rise_m) || 0) / Math.max(Number(r.t?.eave_m) || r.h, 0.1)) + 1 });
    }
    return list;
  };
  // T-3896: every house's outline, for the minimap and the Map app.
  out.mapFootprints = options => mapFootprints(tiles, options?.compact, out.census.buildings);
  // T-4075: a placed row's own field, packed (columns) or not, for the interiors' planner
  out.rowValue = (row,key,fallback=null) => {
    if (row == null) return fallback;
    const v = value(row,key,fallback);
    return typeof v === 'number' && doc.enums?.[key] ? enumValue(key,v) : v;
  };
  out.footprintsNear = (e,n) => collisions.get(`${Math.floor(e/collisionCellM)},${Math.floor(n/collisionCellM)}`) ?? [];
  // T-3691 (the owner, 2026-11-21, on The Last Sunday: "we ran into a wall ... the default walk
  // should follow sidewalks etc"): the route planner is handed what the walker meets here, the
  // buildings, and what a walk keeps to, the streets with their plank walks and crossings, for
  // the box it plans over. Without them a route crossed the city's blocks straight, through
  // the buildings the walker then stopped against.
  let routeWalks = null;
  const ROUTE_WALK = 6;
  /**
   * T-4009: once the town's people have their doors on them, only a planned route still reads the
   * 43,000 walk records (8 MB of a phone's page). The walks and crossings it asks for are kept as
   * plain numbers, a_e, a_n, b_e, b_n, width and whether a crossing, and the records let go.
   */
  out.packWalks = () => {
    const kept = (doc.walk_surfaces ?? []).filter(w => (w.kind==='walk' || w.kind==='crossing') && Array.isArray(w.a) && Array.isArray(w.b));
    if (!kept.length) return;
    routeWalks = new Float64Array(kept.length*ROUTE_WALK);
    kept.forEach((w,i) => routeWalks.set([w.a[0],w.a[1],w.b[0],w.b[1],w.width_m,w.kind==='crossing' ? 1 : 0],i*ROUTE_WALK));
    doc.walk_surfaces = [];
  };
  /**
   * T-4957: the board crossings touching the 64 m square (x, y), each { a, b, width_m }, for the
   * dust off the streets (street-earth.js). Filed once, on the first ask, as plain numbers.
   */
  let crossingSquares = null, crossingRows = null;
  out.crossingsIn = (x,y) => {
    if (!crossingSquares) {
      crossingSquares = new Map();
      const rows = [];
      const q = (v) => Math.floor(v/64);
      const file = (ae,an,be,bn,width_m) => {
        const row = rows.length/5;
        rows.push(ae,an,be,bn,width_m);
        for (let i=q(Math.min(ae,be)-2);i<=q(Math.max(ae,be)+2);i++) for (let j=q(Math.min(an,bn)-2);j<=q(Math.max(an,bn)+2);j++) {
          const k = (i+32768)*65536+j+32768, list = crossingSquares.get(k);
          if (list) list.push(row); else crossingSquares.set(k,[row]);
        }
      };
      for (const w of doc.walk_surfaces ?? []) if (w.kind==='crossing' && Array.isArray(w.a) && Array.isArray(w.b)) file(w.a[0],w.a[1],w.b[0],w.b[1],w.width_m);
      if (routeWalks) for (let i=0;i<routeWalks.length;i+=ROUTE_WALK) if (routeWalks[i+5]===1) file(...routeWalks.subarray(i,i+5));
      crossingRows = Float32Array.from(rows);
    }
    return (crossingSquares.get((x+32768)*65536+y+32768) ?? []).map(i => {
      const [ae,an,be,bn,width_m] = crossingRows.subarray(i*5,i*5+5);
      return { a:[ae,an], b:[be,bn], width_m };
    });
  };
  out.routeFeatures = (box) => {
    const hit = (e0,e1,n0,n1) => e1>=box.e0 && e0<=box.e1 && n1>=box.n0 && n0<=box.n1;
    const seen = new Set(), footprints = [];
    for (let i=Math.floor(box.e0/collisionCellM);i<=Math.floor(box.e1/collisionCellM);i++) {
      for (let j=Math.floor(box.n0/collisionCellM);j<=Math.floor(box.n1/collisionCellM);j++) {
        for (const r of collisions.get(`${i},${j}`) ?? []) {
          if (seen.has(r)) continue;
          seen.add(r);
          if (hit(r.e-r.radius,r.e+r.radius,r.n-r.radius,r.n+r.radius)) footprints.push({ id:r.id, pts:r.pts });
        }
      }
    }
    const line = (a,b) => Array.isArray(a) && Array.isArray(b)
      && hit(Math.min(a[0],b[0]),Math.max(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[1],b[1]));
    const streets = [];
    for (const r of doc.streets ?? []) {
      if (Array.isArray(r) || !line(r.a,r.b) || !(r.width_m>0)) continue;
      streets.push({ id:r.street_id, path:[r.a,r.b], track_width_m:r.width_m, corridor_width_m:r.width_m+2*(r.walk_m ?? 0) });
    }
    const walks = [];
    const walk = (a,b,width_m,crossing) => walks.push({ centreline_local_enu_m:[a,b], width_m, kind:crossing ? 'board_crossing' : 'walk' });
    for (const w of doc.walk_surfaces ?? []) {
      if ((w.kind!=='walk' && w.kind!=='crossing') || !line(w.a,w.b)) continue;
      walk(w.a,w.b,w.width_m,w.kind==='crossing');
    }
    if (routeWalks) for (let i=0;i<routeWalks.length;i+=ROUTE_WALK) {
      const [ae,an,be,bn,width_m,crossing]=routeWalks.subarray(i,i+ROUTE_WALK);
      if (hit(Math.min(ae,be),Math.max(ae,be),Math.min(an,bn),Math.max(an,bn))) walk([ae,an],[be,bn],width_m,crossing===1);
    }
    // T-4019: prefer the measured clear approaches in the route planner.
    // These are a preference only: the planner still rejects a blocked cell
    // and the walker still uses the unchanged capsule and deck heights.
    for (const path of quayRoutes.values()) for (let i=1;i<path.length;i++) {
      if (line(path[i-1],path[i])) walks.push({ centreline_local_enu_m:[path[i-1],path[i]], width_m:.8, kind:'walk' });
    }
    return { footprints, streets, walks };
  };
  out.streetLines = () => {
    const fields=Object.fromEntries((doc.fields?.streets ?? []).map((key,index)=>[key,index]));
    return (doc.street_lines ?? doc.streets ?? []).map(row=>{
      if (!Array.isArray(row)) return { ...row, e0:row.e0 ?? row.a?.[0], n0:row.n0 ?? row.a?.[1],
        e1:row.e1 ?? row.b?.[0], n1:row.n1 ?? row.b?.[1] };
      const get=key=>row[fields[key]];
      return {name:enumValue('street',get('name')) ?? get('name'),e0:get('e0'),n0:get('n0'),e1:get('e1'),n1:get('n1')};
    }).filter(r=>[r.e0,r.n0,r.e1,r.n1].every(Number.isFinite));
  };
  // T-3816: the streets as drawn, with their roadway and walk widths (the fire night's crowd keeps to them).
  out.streetRows = () => (doc.streets ?? []).filter(r=>!Array.isArray(r) && Array.isArray(r.a) && Array.isArray(r.b) && r.width_m>0);
  // T-3830: the street bridges' decks, end to end (`axis_endpoints`), with their widths: where the
  // fire night's engines go to draft from the river once the Water Works has burned.
  out.bridgeDecks = () => {
    const rows = new Map((doc.bridges ?? []).map(b=>[b.id,b]));
    return (doc.walk_decks ?? []).filter(d=>d.kind==='bridge' && Array.isArray(d.axis_endpoints) && d.axis_endpoints.length===2 && rows.get(d.id)?.use!=='rail')
      .map(d=>({ id:d.id, ends:d.axis_endpoints, y:d.y, width_m:rows.get(d.id)?.width_m ?? 12, roadway_m:rows.get(d.id)?.roadway_m ?? 9 }));
  };
  // T-3684: where two named 1871 streets meet, `[e, n, name, name]`, for the
  // where card's "State and Madison streets".
  out.junctions = () => (doc.junctions ?? []).filter(j=>Array.isArray(j) && j.length>=4 && Number.isFinite(j[0]) && Number.isFinite(j[1]));
  // T-3760: retain the city's own planting records, but hand their stems to the
  // shared seasonal renderer. No portable blob crown is drawn over it here.
  const treeStems=[];
  const treeFields=Object.fromEntries((doc.fields?.trees ?? []).map((key,index)=>[key,index]));
  for (const [index,row] of (doc.trees ?? []).entries()) {
    const read=(key,fallback)=>Array.isArray(row)?(treeFields[key]==null?fallback:row[treeFields[key]]):(row[key] ?? fallback);
    const e=+read('e'),n=+read('n'),h=+read('height_m'),radius=+read('crown_m',h*.32);
    if (![e,n,h,radius].every(Number.isFinite) || h<=0 || radius<=0) throw Error('1871 context: invalid tree dimensions');
    const r={row,e,n,w:radius*2,d:radius*2,h,base:+read('base_m',terrain.surfaceHeight(e,n)),
      id:read('id',`tree_${index}`),isTree:true};
    treeStems.push({id:`context:1871:${r.id}`,e,n,y:r.base,h,crownW:radius*2,
      card:()=>cityContextCard(r,doc,definition)});
    out.census.trees++;
  }
  const matrix=new THREE.Matrix4(), quaternion=new THREE.Quaternion(), up=new THREE.Vector3(0,1,0);
  const position=new THREE.Vector3(), scale=new THREE.Vector3(), color=new THREE.Color();
  const transformed=new THREE.Vector3(), normalMatrix=new THREE.Matrix3();
  const meshes=[];
  const tint=[1,1,1];
  const farMaterial=kitNode(kit.scene,definition.templates[0].nodes.far).material.clone();
  farMaterial.vertexColors=true; weatherCity(farMaterial,{atlas:true,groundY,bump:closeRelief}); confidence?.patch(farMaterial); materials.add(farMaterial);
  const place=(r,t=r.t)=>{
    position.set(r.e,r.base,-r.n); quaternion.setFromAxisAngle(up,-r.bearing*Math.PI/180);
    scale.set(r.w/t.width_m,r.h/t.eave_m,r.d/t.depth_m);
    matrix.compose(position,quaternion,scale); normalMatrix.getNormalMatrix(matrix);
    const tone=Number(value(r.row,'tone',0));
    const jitter=jitterOf(r.e,r.n);
    color.setRGB(.84+.14*jitter,.84+.12*jitter+.012*(tone%3),.80+.14*jitter+.018*(tone%5));
    // T-3683: a frame house wears its own paint over the pale weatherboard:
    // mostly white, some buff, grey or drab, a few unpainted or barn red.
    // Reconstructed colours (L-1871-city-baseline), not a recorded house.
    if (r.t.material==='timber') { const [pr,pg,pb]=FRAME_PAINT[tone%FRAME_PAINT.length]; color.setRGB(pr*(.95+.05*jitter),pg*(.95+.05*jitter),pb*(.95+.05*jitter)); }
    // T-3686: a row front wears its facade's tint (brick, cream stone, painted
    // brick or painted weatherboard), the same tint its detail wears in a ring.
    const facade=r.isTree?null:value(r.row,'facade',null);
    if (facade) { facadeTint(facadeOf(facade,r.t.material),tone,jitter,tint); color.setRGB(tint[0],tint[1],tint[2]); }
    if (r.isTree) color.setRGB(.83+.17*jitter,.82+.15*jitter,.72+.16*jitter);
  };
  // T-3686: a front whose facade is not its template's family wears the
  // facade's atlas row: the near form moves its wall cells' UVs by whole rows
  // per instance (aFacade = from, to), the far form takes the composite of a
  // shop form of that family with the nearest storey count.
  const facadeRows=r=>{
    const facade=r.isTree?null:value(r.row,'facade',null);
    if (!facade) return null;
    const from=FAMILY_ROW[r.t.material], to=FACADE_ROW[facadeOf(facade,r.t.material)];
    return from==null||to==null||from===to?null:[from,to];
  };
  const shopForms=[...templates.values()].filter(t=>t.shop&&!t.vegetation);
  const farTemplate=r=>{
    const rows=facadeRows(r);
    if (!rows) return r.t;
    const family=rows[1]===FAMILY_ROW.stone?'stone':rows[1]===FAMILY_ROW.brick?'brick':rows[1]===FAMILY_ROW.timber?'timber':null;
    let best=r.t, gap=Infinity;
    for (const t of shopForms) if (t.material===family && Math.abs((t.storeys??1)-(r.t.storeys??1))<gap) { best=t; gap=Math.abs((t.storeys??1)-(r.t.storeys??1)); }
    return best;
  };
  const facadeMaterials=new Map();
  const facadeMaterial=source=>{
    let material=facadeMaterials.get(source);
    if (material) return material;
    material=source.clone();
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 aFacade;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
  float facadeShift=abs(floor(uv.y*8.0)-aFacade.x)<0.5?(aFacade.y-aFacade.x)*0.125:0.0;
  #ifdef USE_MAP
  vMapUv.y+=facadeShift;
  #endif
  #ifdef USE_NORMALMAP
  vNormalMapUv.y+=facadeShift;
  #endif
  #ifdef USE_AOMAP
  vAoMapUv.y+=facadeShift;
  #endif
  #ifdef USE_METALNESSMAP
  vMetalnessMapUv.y+=facadeShift;
  #endif
  #ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv.y+=facadeShift;
  #endif`);
    };
    material.customProgramCacheKey=()=>'chicago4d-1871-facade-rows';
    weatherCity(material,{atlas:true,groundY,bump:closeRelief});
    confidence?.patch(material); materials.add(material); facadeMaterials.set(source,material);
    return material;
  };
  await pause();
  const rooms=await roomsLoading;
  out.census.fakeRooms=rooms?.census ?? { on:false };
  /**
   * One group of a tile's houses in the kit's near form. T-4009 (the owner's phone, 2026-12-25): the
   * city has some 3,300 of these groups, 25 MB of a phone's page memory before any is drawn, and
   * `light` only ever draws those of the tiles round the eye. So at `light` a group waits in
   * `tile.nearWaiting` and is made the first time its tile comes near (update), and stays after that.
   */
  const makeNear=(tile,name,rows)=>{
    const t=templates.get(name), source=kitNode(kit.scene,t.nodes.near);
    if (!source?.isMesh) throw Error(`1871 context: missing portable mesh ${t.nodes.near}`);
    if (!source.geometry.boundingBox) source.geometry.computeBoundingBox();
    if (!source.geometry.boundingSphere) source.geometry.computeBoundingSphere();
    const shifts=t.vegetation?null:rows.map(facadeRows);
    let geometry=source.geometry, material=source.material;
    // T-4077: each instance's form, one byte, so its windows show the rooms its form's plans put there
    const roomForms=!t.vegetation && rooms?.on ? rows.map(r=>rooms.formIndex(r.frKey ?? name)) : null;
    if (shifts?.some(Boolean) || roomForms?.some(Boolean)) {
      // Share the kit's buffers; only the per-instance rows are this tile's.
      geometry=new THREE.BufferGeometry();
      for (const [key,attribute] of Object.entries(source.geometry.attributes)) geometry.setAttribute(key,attribute);
      geometry.setIndex(source.geometry.index);
      geometry.boundingBox=source.geometry.boundingBox; geometry.boundingSphere=source.geometry.boundingSphere;
      if (shifts?.some(Boolean)) {
        const facadeAttr=new Float32Array(rows.length*2);
        shifts.forEach((shift,index)=>{ if (shift) facadeAttr.set(shift,index*2); });
        geometry.setAttribute('aFacade',new THREE.InstancedBufferAttribute(facadeAttr,2));
        material=facadeMaterial(source.material);
      }
      if (roomForms?.some(Boolean)) geometry.setAttribute('aFrForm',new THREE.InstancedBufferAttribute(Uint8Array.from(roomForms),1));
      geometries.add(geometry);
    }
    const mesh=new StreetInstances(geometry,material,rows.length);
    mesh.name=`context:1871:${name}:near`;
    rows.forEach((r,index)=>{
      place(r); mesh.setMatrixAt(index,matrix); mesh.setColorAt(index,color);
    });
    mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere(); mesh.computeBoundingBox();
    mesh.receiveShadow=true; mesh.castShadow=false; mesh.visible=false;
    mesh.customDepthMaterial=depthFor(source.material);
    mesh.userData.rows=rows; mesh.userData.contextTier='near';
    mesh.userData.triangles=t.triangles.near*rows.length;
    mesh.userData.buildingCount=t.vegetation?0:rows.length;
    mesh.userData.treeCount=t.vegetation?rows.length:0;
    tile.nearMeshes.push(mesh); meshes.push(mesh); group.add(mesh);
  };
  const makeWaiting=(tile,most=Infinity)=>{
    for (let made=0; made<most && tile.nearWaiting.length; made++) {
      const [name,rows]=tile.nearWaiting.pop();
      makeNear(tile,name,rows);
      const triangles=templates.get(name).triangles.near*rows.length;
      waitingMeshes--; waitingTriangles-=triangles;
    }
  };
  const NEAR_AHEAD_M=90;   // how far before its near reach a waiting tile starts to be made
  // The first group of each kit form is made with the city, so its materials are there for the
  // program warm-up and the season, and the kit's bounds are read before its arrays can go.
  const madeForms=new Set();
  let waitingMeshes=0, waitingTriangles=0;
  for (const tile of tiles.values()) {
    await pause();
    tile.nearMeshes=[]; tile.nearWaiting=[];
    const farParts=[];
    for (const [name,tileRows] of tile.sets) {
      const t=templates.get(name);
      // Smaller groups let the normal frustum test reject off-screen buildings
      // without changing the near/far boundary, geometry, material or pick rows.
      let nearGroups = [tileRows];
      if (splitNearTiles && detail === 'light' && tileRows.length >= 8) {
        const cells = new Map();
        for (const row of tileRows) {
          const key = `${Math.floor(row.e / 75)},${Math.floor(row.n / 75)}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(row);
        }
        nearGroups = cells.values();
      }
      for (const rows of nearGroups) {
        const form=`${name}|${!t.vegetation && rows.some(facadeRows)}`;
        if (detail!=='light' || !madeForms.has(form)) { madeForms.add(form); makeNear(tile,name,rows); continue; }
        tile.nearWaiting.push([name,rows]);
        waitingMeshes++; waitingTriangles+=t.triangles.near*rows.length;
      }
      const source=kitNode(kit.scene,t.nodes.far);
      if (!source?.isMesh) throw Error(`1871 context: missing portable mesh ${t.nodes.far}`);
      for (const row of tileRows) {
        const form=t.vegetation?t:farTemplate(row);
        const geometry=form===t?source.geometry:kitNode(kit.scene,form.nodes.far)?.geometry ?? source.geometry;
        farParts.push({geometry,row,form});
      }
    }
    // T-4001: the one-storey forms (cottages, stables, sheds) go last, so a `light` eye far off
    // can draw the tile without them (update: FAR_MINOR_M); the same triangles, reordered.
    const minor=p=>!p.form.vegetation && (p.row.t?.storeys ?? p.form.storeys ?? 2)<=1;
    // T-4014: and before them the two-storey dwellings, so a `light` eye further off still
    // (FAR_HOUSE_M) draws only the blocks, works, churches and the rest that stand above them.
    const house=p=>!p.form.vegetation && !minor(p) && (p.row.t?.storeys ?? p.form.storeys ?? 2)<=2
      && /cottage|house|hip|rowhouse|mansard|villa/i.test(p.row.t?.name ?? p.form.name ?? '');
    const band=p=>minor(p)?2:house(p)?1:0;
    farParts.sort((a,b)=>band(a)-band(b));
    const majorIndexCount=farParts.filter(p=>!minor(p)).reduce((sum,p)=>sum+p.geometry.index.count,0);
    const tallIndexCount=farParts.filter(p=>band(p)===0).reduce((sum,p)=>sum+p.geometry.index.count,0);
    // All far forms share one atlas, so assemble the portable geometry into ONE
    // draw per tile. Keep every source normal/UV/confidence and a pick range.
    const vertexCount=farParts.reduce((sum,p)=>sum+p.geometry.attributes.position.count,0);
    const indexCount=farParts.reduce((sum,p)=>sum+p.geometry.index.count,0);
    const pbuf=new Float32Array(vertexCount*3), nbuf=new Float32Array(vertexCount*3);
    const uvbuf=new Float32Array(vertexCount*2), cbuf=new Uint8Array(vertexCount*3);
    // T-4009: a tile holds well under 65,536 corners (19,500 at the most), so its index is
    // Uint16, as three's own geometries choose: the same triangles at half the bytes, kept
    // on a phone too (the fire and the pick read them).
    const conf=new Float32Array(vertexCount), ranges=[];
    const indices=vertexCount>65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
    let vertex=0,index=0;
    for (const part of farParts) {
      place(part.row,part.form);
      // The owner, 2026-11-26 ("distance ones should not look so bad"): a tint over 1 (the
      // pale stone and painted fronts run to 1.08) wrapped round in this byte buffer, so a
      // cream front far off drew cyan or blue. Clamp to the byte, as the near tier's float
      // colour saturates to white.
      const cr=Math.min(255,Math.round(color.r*255)), cg=Math.min(255,Math.round(color.g*255)), cb=Math.min(255,Math.round(color.b*255));
      const g=part.geometry, a=g.attributes;
      ranges.push({first:index/3,count:g.index.count/3,row:part.row});
      for (let i=0;i<a.position.count;i++) {
        transformed.fromBufferAttribute(a.position,i).applyMatrix4(matrix).toArray(pbuf,(vertex+i)*3);
        transformed.fromBufferAttribute(a.normal,i).applyMatrix3(normalMatrix).normalize().toArray(nbuf,(vertex+i)*3);
        uvbuf[(vertex+i)*2]=a.uv.getX(i); uvbuf[(vertex+i)*2+1]=a.uv.getY(i);
        cbuf[(vertex+i)*3]=cr; cbuf[(vertex+i)*3+1]=cg; cbuf[(vertex+i)*3+2]=cb;
        conf[vertex+i]=a._confidence.getX(i);
      }
      for (let i=0;i<g.index.count;i++) indices[index+i]=g.index.getX(i)+vertex;
      vertex+=a.position.count; index+=g.index.count;
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(pbuf,3));
    geometry.setAttribute('normal',compactNormals(nbuf)); // 2026-12-01: Int8 x 4, 4 bytes a vertex for 12
    geometry.setAttribute('uv',compactUnitUvs(uvbuf)); // T-4009: the atlas's own [0,1], Uint16 x 2 (each step a 65,535th of the sheet)
    geometry.setAttribute('color',new THREE.BufferAttribute(cbuf,3,true));
    // 2026-12-09 (the owner's phone): a tile whose every corner is reconstructed (1) shares the one
    // buffer of 1s (shared-ones.js); the tiles not drawn yet hold their page arrays on a phone.
    geometry.setAttribute('_confidence',conf.every(v=>v===1) ? onesAttribute(vertexCount) : new THREE.BufferAttribute(conf,1));
    geometry.setIndex(new THREE.BufferAttribute(indices,1)); geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    geometries.add(geometry);
    const mesh=new StreetMesh(geometry,farMaterial);
    mesh.name=`context:1871:tile:${tile.e},${tile.n}:far`; mesh.receiveShadow=true;
    mesh.userData.contextTier='far'; mesh.userData.ranges=ranges; mesh.userData.majorIndexCount=majorIndexCount;
    mesh.userData.tallIndexCount=tallIndexCount;
    mesh.userData.rows=farParts.map(p=>p.row); mesh.userData.triangles=indexCount/3;
    mesh.userData.buildingCount=farParts.filter(p=>!p.row.isTree).length;
    mesh.userData.treeCount=farParts.length-mesh.userData.buildingCount;
    tile.farMesh=mesh; meshes.push(mesh); group.add(mesh);
  }
  await pause();
  // T-3686: a row front stands back of its street's walk by the corridor's
  // margin; that strip is paved in the walk's own planking, front to walk,
  // so the business streets read as built up, not as lawns before shops.
  const apronMeshes=[];
  // T-3685 raises the walks on planks: the apron meets the walk at its own
  // height (just under it, so the two never fight), not a step below it.
  const apronWalkY=+(doc.surface_heights_m?.walk);
  if (walkMaterial) {
    for (const tile of tiles.values()) {
      const p=[], nrm=[], uv=[], idx=[];
      for (const rows of tile.sets.values()) for (const r of rows) {
        const gap=r.isTree?0:+value(r.row,'walk_gap_m',0);
        if (!(gap>.05)) continue;
        const reach=gap+.35, y=Number.isFinite(apronWalkY)?apronWalkY-.005:r.base+.1, base=p.length/3;
        for (const [x,z] of [[-r.w/2,-r.d/2],[r.w/2,-r.d/2],[r.w/2,-r.d/2-reach],[-r.w/2,-r.d/2-reach]]) {
          const e=r.e+r.cos*x+r.sin*z, n=r.n+r.sin*x-r.cos*z;
          p.push(e,y,-n); nrm.push(0,1,0); uv.push(e/2,-n/2);
        }
        // Wind the quad to face up, whichever way the front's bearing turns it.
        const ax=p[base*3+3]-p[base*3], az=p[base*3+5]-p[base*3+2];
        const bx=p[base*3+6]-p[base*3], bz=p[base*3+8]-p[base*3+2];
        if (az*bx-ax*bz>0) idx.push(base,base+1,base+2,base,base+2,base+3);
        else idx.push(base,base+2,base+1,base,base+3,base+2);
      }
      if (!idx.length) continue;
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(nrm,3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geometry.setAttribute('_confidence',onesAttribute(p.length/3));
      geometry.setIndex(idx); geometry.computeBoundingSphere(); geometry.computeBoundingBox();
      geometries.add(geometry);
      const mesh=new StreetMesh(geometry,walkMaterial);
      mesh.name=`context:1871:tile:${tile.e},${tile.n}:aprons`; mesh.receiveShadow=true;
      // The walk's planking draws as a ground decal after everything opaque; its apron with it,
      // just before it: at one order the two swapped places as the eye moved (Kevin, 2026-12-06,
      // "pixely surfaces ... flash and flicker"), the apron's boards and the walk's lying
      // differently, so where they overlap the walk's own boards always show.
      mesh.renderOrder=STREET_DECAL_ORDER.walks-APRON_BEFORE_WALK;
      mesh.userData={layer:'infrastructure',confidence:'reconstructed',triangles:idx.length/3};
      geometry.userData.releaseKeep=[];   // drawn, never read back (see the streets' note above)
      apronMeshes.push(mesh); group.add(mesh);
    }
  }
  out.census.apronMeshes=apronMeshes.length;
  out.census.apronTriangles=apronMeshes.reduce((sum,m)=>sum+m.userData.triangles,0);
  // T-3686: full detail within the jaunt stops' rings (city-fronts.js).
  let fronts=null, neighbourhood=null, fireActive=false;
  let closeups=null;
  // T-3885: the downtown fronts' own name boards outside the rings (city-signs-1871.js).
  let farSigns=null;
  let directoryFrames=[];
  const frontNode=definition.fronts && kitNode(kit.scene,definition.fronts.node);
  if (rings && frontNode) {
    const byName=new Map();
    frontNode.traverse(object=>{ if (object.isMesh) for (const m of [object.material].flat()) byName.set(m.name,m); });
    const frontMaterials=new Map();
    for (const [key,entry] of Object.entries(definition.fronts.materials)) {
      const material=byName.get(entry.material);
      if (!material) continue;
      material.vertexColors=true; material.needsUpdate=true;
      frontMaterials.set(key,material);
    }
    const rows=[];
    // the awnings reach no further than each front's walk (city-fronts.js awningForm)
    const kerbAt=kerbFinder(doc.streets);
    for (const tile of tiles.values()) for (const set of tile.sets.values()) for (const r of set) if (!r.isTree) rows.push(r);
    // T-3803: the firms of 1871 on the shops round the stops, lettered at runtime.
    let signs=null;
    if (rings.directory_fronts) {
      try {
        const ringsBase=new URL(doc.detail_rings,dataBase);
        const [directory,crosswalk,catalog,blockNames,storefrontNames]=await Promise.all([
          json(new URL(rings.directory_fronts,ringsBase)),
          rings.business_placements ? json(new URL(rings.business_placements,ringsBase)).catch(error=>{
            problems.push(`1871 business placement evidence: ${error.message}`);
            return null;
          }) : null,
          rings.business_catalog ? json(new URL(rings.business_catalog,ringsBase)).catch(error=>{
            problems.push(`1871 business catalog: ${error.message}`);
            return null;
          }) : null,
          // Kevin 2026-12-07: the named blocks' names across their fronts (block_names.json)
          rings.block_names ? json(new URL(rings.block_names,ringsBase)).catch(error=>{
            problems.push(`1871 block names: ${error.message}`);
            return null;
          }) : null,
          // T-4120: the classified list's proprietors for fronts the directory_fronts firms leave unnamed
          rings.storefront_names ? json(new URL(rings.storefront_names,ringsBase)).catch(error=>{
            problems.push(`1871 storefront names: ${error.message}`);
            return null;
          }) : null
        ]);
        out.census.storefrontFaceFirms=joinStorefrontNames(directory,storefrontNames);
        out.businessCatalog=catalog;
        out.businessPlacements=crosswalk;
        const annotations=new Map((catalog?.firms ?? []).filter(f=>f.name_note || f.research?.modeled_structure_id || f.research?.attributes).map(f=>[f.id,f]));
        for (const firm of directory.firms ?? []) {
          const correction=annotations.get(firm.id);
          if (correction?.name_note) {
            firm.name=correction.name;
            firm.name_note=correction.name_note;
            firm.listings=correction.listings;
          }
          const evidence=crosswalk?.placements?.[firm.id];
          if (evidence) firm.placementEvidence=evidence;
          // T-4175: what the firm was and how it came through the fire, researched beyond the listing
          if (correction?.research?.attributes) firm.research=correction.research;
          const premises=correction?.research?.attributes?.modeled_premises;
          if (premises) firm.placementEvidence={label:'documented address on this block face',
            sources:premises.sources,note:`This generated sign represents the directory listing. ${premises.note}`};
        }
        // where.js reads its 1871 numbers off the faces the directory lists a firm on (the Court
        // House square's sides list none: its frontage had no numbers).
        const listed=new Set((directory.firms ?? []).map(f=>f.face));
        out.directoryFaces=()=>(directory.faces ?? []).filter(f=>listed.has(f.id));
        const frames=shopFrames({rows,rings,detail,value,blockers:placed});
        const cellOf=new Map(frames.map(f=>[f.r.id,f.cell]));
        // T-3885: the downtown fronts outside the rings, matched with the rings' in one pass.
        const far=farShopFrames({rows,rings,detail,value,cellM:FAR_CELL_M,districts:FAR_DISTRICTS[detail] ?? FAR_DISTRICTS.full,kerb:kerbAt});
        // T-4025: the tall far fronts' bare party walls lettered (not on a phone's Light)
        if (detail!=='light') out.census.farWallAds=farWallAds(far,rows,placed);
        out.businessDirectory=directory;
        directoryFrames=[...frames,...far];
        matchFronts(directory,directoryFrames);
        out.census.blockNames=matchBlocks(blockNames?.blocks ?? [],frames,blockNames?.faces ?? []);
        const planned=planSigns(directory,frames,detail,{matched:true});
        try {
          const farPlanned=planFasciae(far);
          const farCell=new Map(far.map(f=>[f.r.id,f.cell]));
          const painted=await paintFasciae(farPlanned.plans,id=>farCell.get(id),detail,problems);
          if (painted.textures.length) {
            const material=new THREE.MeshStandardMaterial({map:painted.textures[0],alphaTest:.5,roughness:.85,metalness:0,name:'context-1871-far-signs'});
            confidence?.patch(material); materials.add(material); textures.add(painted.textures[0]);
            farSigns=buildFasciae(far,farPlanned.plans,material,painted.awnings);
            farSigns.plans=farPlanned.plans;
            for (const mesh of farSigns.meshes) { geometries.add(mesh.geometry); mesh.visible=false; group.add(mesh); }
            out.census.farSigns={...farPlanned.census,cells:farSigns.cells.length,density:painted.density,textureMiB:+(painted.bytes/1048576).toFixed(1)};
          }
        } catch (error) { problems.push(`1871 far signs: ${error.message}`); }
        const painted=await paintSigns(planned.plans,id=>cellOf.get(id),detail,problems);
        (painted.textures ?? []).forEach((map,k)=>{
          const material=new THREE.MeshStandardMaterial({map,alphaTest:.5,roughness:.85,metalness:0,name:`context-1871-signs-${k}`});
          confidence?.patch(material); materials.add(material); textures.add(map);
          frontMaterials.set(`sign${k}`,material);
        });
        signs={plans:planned.plans};
        out.census.signs={...planned.census,pages:painted.pages,density:painted.density,textureMiB:+((painted.bytes ?? 0)/1048576).toFixed(1)};
      } catch (error) { problems.push(`1871 shop signs: ${error.message}`); }
    }
    await pause();
    const frontKit = {...definition.fronts, blindOverrides:houseBlindOverrides(rows, value)};
    fronts=await buildFrontsAsync({rows,rings,fronts:frontKit,materials:frontMaterials,detail,value,signs,blockers:placed,kerb:kerbAt,rooms},breathe);
    for (const mesh of fronts.meshes) { geometries.add(mesh.geometry); group.add(mesh); }
    // T-4120: the boards nearest the eye lettered again at the screen's own density (sign-closeups-1871.js)
    if (signs && (typeof location==='undefined' || new URLSearchParams(location.search).get('signCloseups')!=='0')) {
      try {
        const signMeshes=[...fronts.meshes.filter(m=>m.userData.signRanges?.length),...(farSigns?.meshes ?? [])];
        closeups=createSignCloseups({detail,sources:()=>signMeshes,makeMaterial:map=>{
          const material=new THREE.MeshStandardMaterial({map,alphaTest:.5,roughness:.85,metalness:0,name:'context-1871-sign-closeups'});
          confidence?.patch(material); return material;
        }});
        group.add(closeups.uploader);
        out.census.signCloseups=closeups.census;
      } catch (error) { problems.push(`1871 sign close-ups: ${error.message}`); closeups=null; }
    }
    const businessFronts=new Map();
    for (const frame of directoryFrames) {
      const id=frame.r.id, near=fronts.signPlans?.get(id), far=farSigns?.plans?.get(id);
      const kinds=near ? fronts.renderedKinds?.get(id) : new Set((far?.signs ?? []).filter(s=>s.uv).map(s=>s.kind));
      const shown=cityContextRenderedPlan(near ?? far,kinds);
      for (const [firm,suffix] of [[shown?.firm,''],[shown?.upper,':upper']]) {
        if (firm) businessFronts.set(firm.id,{roleId:'context:1871:'+id+suffix,
          e:frame.centre[0]+frame.out[0]*3,n:frame.centre[1]+frame.out[1]*3});
      }
    }
    out.businessFronts=businessFronts;
    out.shopWindows=shopWindows(directoryFrames);
    directoryFrames=[];
    out.census.detail={...fronts.census,showM:fronts.showM};
    if (doc.scene==='1871') {
      neighbourhood=neighbourhoodFronts({group,collisions,collisionCellM,rings,detail,value,fronts:frontKit,materials:frontMaterials,rooms});
      out.census.neighbourhood=neighbourhood.census;
    }
  }
  await pause();
  // T-3947: the docks' cribs and posts, and the goods and gear on them (river-front-1871.js).
  let riverFront=null;
  if (doc.scene==='1871') try {
    riverFront=buildRiverFront({terrain,decks:doc.walk_decks ?? [],props:riverDoc?.props ?? null,detail,confidence});
    for (const material of riverFront.materials) materials.add(material);
    for (const mesh of riverFront.meshes) { geometries.add(mesh.geometry); group.add(mesh); }
    out.census.riverFront=riverFront.census;
  } catch (error) { problems.push(`1871 river front: ${error.message}`); }
  await pause();
  // (the whole city's, the near groups still waiting included)
  out.census.meshes=meshes.length+waitingMeshes;
  out.census.triangles=meshes.reduce((sum,m)=>sum+m.userData.triangles,waitingTriangles);
  /** T-4009: every near group there is, for the fire, which burns the whole city's houses. */
  out.makeNearGroups=()=>{ for (const tile of tiles.values()) makeWaiting(tile); };
  out.nearGroupsWaiting=()=>waitingMeshes;
  out.census.kitBytes=definition.asset_bytes;
  out.census.templates=definition.templates.length;
  out.census.treeTemplates=0;
  out.census.treeRepresentation='shared-grown-seasonal';
  out.census.handedOffTrees=treeStems.length;
  out.census.tiles=tiles.size;
  const frustum=new THREE.Frustum(), viewProjection=new THREE.Matrix4();
  out.setDetail=level=>{ if (['full','balanced','light'].includes(level)) detail=level; };
  // T-3863: `fn(cell)` true hides that cell's detailed fronts (the burnt district after the fire),
  // read once a cell until it is set again; null shows them all as before.
  let detailHide=null;
  out.hideDetail=fn=>{
    detailHide=typeof fn==='function'?fn:null;
    if (detailHide) neighbourhood?.clear();
    for (const cell of fronts?.cells??[]) cell.burnt=undefined;
  };
  out.update=(_dt,camera)=>{
    if (!camera) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    // T-4001 (the owner's phone, 2026-12-04): `light` takes a tile's near forms only round the
    // eye's own tile and its nearest neighbours (a tile centre within 260 + 175 m), not out to
    // 430 + 175, where the far forms already stand in at every other tier's distance; on foot
    // downtown its near commercial blocks were about 180,000 of the phone's triangles.
    const nearReach=detail==='light'?260:detail==='balanced'?650:850;
    let activeTriangles=0, activeMeshes=0, activeBuildings=0, activeTrees=0, nearTiles=0, farTiles=0;
    let early=true;
    for (const tile of tiles.values()) {
      const distance=Math.hypot(tile.e-camera.position.x,-tile.n-camera.position.z,camera.position.y);
      const near=distance<nearReach+tileM*.35;
      let inView=false;
      // One group a frame while the tile is still ahead, so arriving at it makes little or nothing.
      if (near) makeWaiting(tile);
      else if (early && tile.nearWaiting.length && distance<nearReach+tileM*.35+NEAR_AHEAD_M) { makeWaiting(tile,1); early=false; }
      tile.farMesh.visible=!near;
      // T-4001: past FAR_MINOR_M at `light` a far tile draws without its one-storey forms
      // (a cottage there is two or three pixels high, mostly behind the rows before it)
      // T-4014: and past FAR_HOUSE_M without its two-storey houses too (the city on its 25 ft lots
      // put half again as many houses in every far tile; a house there is a pixel or two).
      const range=detail!=='light' ? Infinity : distance>FAR_HOUSE_M ? tile.farMesh.userData.tallIndexCount
        : distance>FAR_MINOR_M ? tile.farMesh.userData.majorIndexCount : Infinity;
      if (tile.farMesh.geometry.drawRange.count!==range) tile.farMesh.geometry.setDrawRange(0,range);
      for (const mesh of tile.nearMeshes) {
        mesh.visible=near; mesh.castShadow=near && detail!=='light' && distance<580;
      }
      for (const active of near?tile.nearMeshes:[tile.farMesh]) {
        if (frustum.intersectsObject(active)) {
          inView=true; activeTriangles+=active.userData.triangles; activeMeshes++;
          activeBuildings+=active.userData.buildingCount; activeTrees+=active.userData.treeCount;
        }
      }
      if (inView) { if (near) nearTiles++; else farTiles++; }
    }
    let detailTriangles=0, detailMeshes=0;
    if (fronts) {
      levelFronts(fronts.cells,camera,detail);
      for (const cell of fronts.cells) {
        // T-3863: a cell the fire has burnt keeps no whole fronts (the stand-ins below take its char).
        if (detailHide && cell.burnt===undefined) { try { cell.burnt=!!detailHide(cell); } catch { cell.burnt=false; } }
        const show=Math.hypot(cell.e-camera.position.x,-cell.n-camera.position.z)<fronts.showM && camera.position.y<fronts.showM && !(detailHide && cell.burnt);
        for (const mesh of cell.meshes) {
          mesh.visible=show;
          if (show && frustum.intersectsObject(mesh)) { detailTriangles+=mesh.userData.triangles; detailMeshes++; }
        }
      }
      if (neighbourhood && !fireActive && !detailHide) {
        const extra=neighbourhood.update(camera,detail,frustum);
        detailTriangles+=extra.triangles; detailMeshes+=extra.draws;
      }
      activeTriangles+=detailTriangles; activeMeshes+=detailMeshes;
    }
    houses?.selectHouses(frustum,camera.position,nearReach+tileM*.35);
    for (const mesh of bridgeCurves) mesh.selectBridges(frustum,camera.position);
    if (riverFront) { const seen=riverFront.update(camera,frustum,fireActive); activeTriangles+=seen.triangles; activeMeshes+=seen.draws; }
    // T-4001: at `light` the walks' kerb boards, crossing planks, kerbstones and gutters, a few
    // centimetres each, draw only in the kilometre cells within LIGHT_EDGE_REACH_M of the eye.
    {
      const reach=detail==='light'?LIGHT_EDGE_REACH_M+Math.max(0,camera.position.y-20)*4:Infinity;
      for (const mesh of edgeMeshes) {
        const b=mesh.geometry.boundingBox;
        const dx=Math.max(b.min.x-camera.position.x,0,camera.position.x-b.max.x), dz=Math.max(b.min.z-camera.position.z,0,camera.position.z-b.max.z);
        mesh.visible=dx*dx+dz*dz<reach*reach;
      }
    }
    // T-3885: the far boards near the eye, and none from the air.
    if (farSigns) {
      const showM=FAR_SHOW_M[detail] ?? FAR_SHOW_M.full;
      let boards=0;
      for (const cell of farSigns.cells) {
        const show=Math.hypot(cell.e-camera.position.x,-cell.n-camera.position.z)<showM+FAR_CELL_M*.71 && camera.position.y<showM;
        cell.mesh.visible=show;
        if (show && frustum.intersectsObject(cell.mesh)) { activeTriangles+=cell.mesh.userData.triangles; activeMeshes++; boards+=cell.mesh.userData.boards; }
      }
      if (out.census.farSigns) out.census.farSigns.visible=boards;
    }
    if (closeups) { try { closeups.update(camera); } catch (error) { problems.push(`1871 sign close-ups: ${error.message}`); closeups.dispose(); closeups=null; } }
    out.census.detailVisibleTriangles=detailTriangles; out.census.detailVisibleMeshes=detailMeshes;
    out.census.visibleTriangles=activeTriangles; out.census.visibleMeshes=activeMeshes;
    out.census.visibleBuildings=activeBuildings; out.census.nearTiles=nearTiles; out.census.farTiles=farTiles;
    out.census.visibleTrees=activeTrees;
  };
  out.treeStems=()=>treeStems;
  /** T-3885: the far boards the fire has been through are gone (`test(e, n)`; null: all up). */
  out.setSignsBurnt=test=>{
    fireActive=typeof test==='function';
    if (fireActive) neighbourhood?.clear();
    const gone=farSigns?.setBurnt(fireActive?test:null) ?? 0;
    if (out.census.farSigns) out.census.farSigns.burnt=gone;
    return gone;
  };
  // T-3856: the winter snow each street, walk and deck keeps (street-surfaces-1871.js SNOW_KIND).
  out.snowKind=mesh=>snowKind(mesh);
  // T-4007: who occupied each shop, block and works (data/context/1871/occupancy.json).
  const occupancy={doc:null,byId:null,tradeKeys:[],loading:null};
  const occupancyUrl=doc.detail_rings ? new URL('occupancy.json',new URL(doc.detail_rings,dataBase)) : new URL('context/1871/occupancy.json',dataBase);
  // T-4014: and who lived in each house (data/context/1871/residents.json), fetched with it.
  const residents={doc:null,byId:null};
  const residentsUrl=new URL('residents.json',occupancyUrl);
  out.loadOccupancy=()=>occupancy.loading ??= Promise.all([json(occupancyUrl),
    json(residentsUrl).catch(error=>{ problems.push(`1871 residents: ${error.message}`); return null; })]).then(([d,people])=>{
    occupancy.byId=new Map(d.fillers.map(row=>[row[0],row]));
    occupancy.tradeKeys=Object.keys(d.trades ?? {});
    if (people) {
      const pre=people.id_prefix ?? '';
      residents.byId=new Map(people.houses.map(([id,idx])=>[pre+id,idx]));
      residents.homes=new Map((people.households?.homes ?? []).map(([id,...shapes])=>[pre+id,shapes]));
      residents.workers=new Map();
      for (const [k,w] of Object.entries(people.works ?? {})) {
        const id=pre+w[0];
        if (!residents.workers.has(id)) residents.workers.set(id,[]);
        residents.workers.get(id).push(Number(k));
      }
      residents.doc=people;
      out.census.residents={houses:people.houses.length,people:people.people.length};
    }
    // T-4193: the named rooms, by building.
    occupancy.roomsById=new Map();
    for (const room of d.rooms?.placed ?? []) {
      if (!occupancy.roomsById.has(room.building)) occupancy.roomsById.set(room.building,[]);
      occupancy.roomsById.get(room.building).push(room);
    }
    occupancy.doc=d;
    out.census.occupancy={fillers:d.fillers.length,listed:d.stats?.fillers_listed ?? 0};
    return d;
  }).catch(error=>{ problems.push(`1871 occupancy: ${error.message}`); occupancy.loading=null; return null; });
  /** Fill a card drawn before the occupancy landed; resolves true when the record changed. */
  out.occupancyFor=async(record)=>{
    const redo=record?.__occupancyRedo;
    if (!redo) return false;
    const d=await out.loadOccupancy();
    if (!d || !record.__occupancyRedo) return false;
    delete record.__occupancyRedo;
    const next=redo();
    const before=JSON.stringify(record.sidecar.attributes);
    record.libertyIds=next.libertyIds;
    Object.assign(record.sidecar,next.sidecar);
    return JSON.stringify(record.sidecar.attributes)!==before;
  };
  out.occupancyOf=id=>occupancy.doc ? occupancyOf(occupancy,id) : null;
  out.roomsOf=id=>occupancy.doc ? roomsOf(occupancy,id) : [];
  // T-4083: the sign plan a front letters (its firm and trade), for the business placer inside.
  out.signOf=id=>fronts?.signPlans?.get(id) ?? farSigns?.plans?.get(id) ?? null;
  out.residentsOf=id=>residents.doc ? residentsOf(residents,id) : null;
  const raycaster=new THREE.Raycaster();
  out.pickAt=(ndc,camera)=>{
    if (!camera || !group.visible || confidence?.hidden?.reconstructed) return null;
    raycaster.setFromCamera(ndc ?? new THREE.Vector2(),camera);
    raycaster.far=Math.max(600,camera.position.y*5);
    // Include the visible, already-batched sign quads in the same nearest-hit
    // test as the buildings. This catches projecting signs that miss the hull.
    const signMeshes=[...(fronts?.meshes ?? []),...(farSigns?.meshes ?? [])].filter(m=>m.visible && m.userData.signRanges);
    const hits=raycaster.intersectObjects([...meshes.filter(m=>m.visible),...signMeshes],false);
    for (const hit of hits) {
      const signHit=cityContextSignHit(hit);
      if (hit.object.userData.signRanges && !signHit) continue;
      const r=signHit?.row ?? (hit.instanceId!=null?hit.object.userData.rows?.[hit.instanceId]
        :hit.object.userData.ranges?.find(range=>hit.faceIndex>=range.first&&hit.faceIndex<range.first+range.count)?.row);
      if (!r) continue;
      const near=fronts?.signPlans?.get(r.id), far=farSigns?.plans?.get(r.id);
      const kinds=fronts?.renderedKinds?.get(r.id);
      const plan=near ? cityContextRenderedPlan(near,kinds)
        : cityContextRenderedPlan(far,new Set((far?.signs ?? []).filter(s=>s.uv).map(s=>s.kind)));
      // T-4007: the occupancy loads on the first pick (never at boot: phones are tight on memory);
      // a card drawn before it lands is filled in place when it does (occupancyFor).
      const occ=occupancy.doc ? occupancyOf(occupancy,r.id) : null;
      const record=cityContextCard(r,doc,definition,plan,signHit?.kind,occ,residents.doc ? residentsOf(residents,r.id) : null,
        occupancy.doc ? roomsOf(occupancy,r.id) : null);
      if (!occupancy.doc) {
        void out.loadOccupancy();
        Object.defineProperty(record,'__occupancyRedo',{value:()=>cityContextCard(r,doc,definition,plan,signHit?.kind,occupancyOf(occupancy,r.id),residentsOf(residents,r.id),roomsOf(occupancy,r.id)),configurable:true});
      }
      return {id:record.id,record,point:hit.point.clone(),distance:hit.distance,signKind:signHit?.kind ?? null};
    }
    return null;
  };
  // The yard map and detailed fronts have finished with their construction
  // outlines. All public users of a row will share its next outline.
  if (detail==='light') for (const r of lotFootprints) r.releaseBuildOutline();
  let disposed=false;
  out.dispose=()=>{
    if (disposed) return; disposed=true;
    houses?.dispose();
    neighbourhood?.dispose();
    closeups?.dispose(); closeups=null;
    roomsLoading.then(rooms=>rooms?.dispose());
    for (const mesh of meshes) mesh.dispose?.();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) { texture.dispose(); texture.source?.data?.close?.(); }
    depthMaterials.clear(); collisions.clear(); tiles.clear(); floors.clear(); treeStems.length=0;
    // Not group.clear(): Object3D.remove splices each child off the front of the list, so clearing
    // the city's thousands of meshes was quadratic, about 1.2 s of a detail switch on a low-power PC
    // (2026-12-07). The children are let go in one pass instead.
    const children=group.children; group.children=[];
    for (const child of children) { child.parent=null; child.dispatchEvent({ type:'removed' }); }
  };
  fixedStreetMatrices(group);
  out.prepareDraw=cityDrawList(group);
  return out;
}
