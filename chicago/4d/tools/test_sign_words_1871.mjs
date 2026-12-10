#!/usr/bin/env node
// Kevin 2026-12-10 ("that sign does not make much sense": S. D. Haskell & Co., 23 and 25 Randolph):
// the 1871 boards say whole, sensible words. A classified heading reads as the board's own words
// (DRY GOODS COMMISSION MERCHANTS, WHOLESALE TOBACCO), an entry's word that names no trade letters
// nothing, and a pier board carries whole words (DRY GOODS, never DRY GOODS COMMIS).
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { tradeWords, pierWords } = await import('../renderers/web/js/city-signs-1871.js');
const { readFileSync } = await import('node:fs');

const cases = {
  'Dry Goods Commission': 'DRY GOODS COMMISSION MERCHANTS',
  'produce commission merchants': 'PRODUCE COMMISSION MERCHANTS',
  'Auction and Commission': 'AUCTION & COMMISSION',
  'Tobacco, Wholesale': 'WHOLESALE TOBACCO',
  'fruit wholesale': 'WHOLESALE FRUIT',
  'Wines and Liquors (wholesale)': 'WHOLESALE WINES & LIQUORS',
  'Roofing, Tin, Slate, Etc': 'TIN & SLATE ROOFING',
  'pianos, organs etc': 'PIANOS & ORGANS',
  'Furnaces, Hot Air (manufacturers)': 'HOT AIR FURNACES',
  'Hardware, Builders': "BUILDERS' HARDWARE",
  'Mercantile Agencies': 'MERCANTILE AGENCY',
  ticketagt: 'TICKET AGENT',
  lawver: 'LAWYER',
  'hats, caps and furs': 'HATS, CAPS & FURS',
  capitalist: '',
  cash: '',
};
for (const [t, want] of Object.entries(cases)) assert.equal(tradeWords(t), want, t);

const piers = {
  'DRY GOODS COMMISSION MERCHANTS': 'DRY GOODS',
  'BOOTS & SHOES': 'BOOTS',
  'REAL ESTATE AGENTS': 'REAL ESTATE',
  'WHOLESALE WINES & LIQUORS': 'WINES',
  'HATS, CAPS & FURS': 'HATS',
  'COMMISSION MERCHANTS': 'COMMISSION',
};
for (const [t, want] of Object.entries(piers)) assert.equal(pierWords(t), want, t);

// Every heading the 1871 boards can letter: no word cut short on a pier, no bare "COMMISSION"
// tail, no "ETC", no heading back to front ("X, WHOLESALE").
const root = new URL('../data/context/1871/', import.meta.url);
const fronts = JSON.parse(readFileSync(new URL('directory_fronts.json', root)));
const names = JSON.parse(readFileSync(new URL('storefront_names.json', root)));
const ti = names.row_columns.indexOf('trade');
const trades = new Set([...fronts.firms, ...(names.face_firms ?? [])].map(f => f.trade).concat(names.row_firms.map(r => r[ti])).filter(Boolean));
let n = 0;
for (const t of trades) {
  const w = tradeWords(t);
  assert.ok(!/(^|[^&] )COMMISSION$/.test(w) || /AUCTION/.test(w), `${t} -> ${w}: a bare COMMISSION tail`);
  assert.ok(!/\bETC\b/.test(w), `${t} -> ${w}`);
  assert.ok(!/, ?WHOLESALE$/.test(w), `${t} -> ${w}`);
  const p = pierWords(w);
  if (w) {
    assert.ok(p.length > 0, t);
    for (const word of p.split(' ')) assert.ok(w.split(/[\s,&]+/).includes(word), `${t}: pier word ${word} is not one of ${w}`);
  }
  n++;
}
console.log(`test_sign_words_1871: ${Object.keys(cases).length} headings, ${Object.keys(piers).length} pier boards, ${n} listed headings read whole`);
