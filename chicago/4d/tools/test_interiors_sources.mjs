// T-4058: the source records behind the 1871 interiors. Each resolves in data/sources/ and in
// the compiled source index with a rights status from the schema, and none whose rights are
// unresolved (check_required) or known to bar copying (restricted) declares a use that derives
// an asset: those are cited in words only (asset_use text_only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));

// The interiors plan's evidence (ticket T-4058). Andreas vol. 2 and Sheahan and Upton were
// already registered; the rest were added by T-4058.
export const INTERIOR_SOURCES = [
  'leslies_1866_11_10_crosbys_opera_house_interior',
  'roberts_1869_unidentified',
  'andreas_1885_v2',
  'sheahan_upton_1871_great_conflagration',
  'beecher_stowe_1869_american_womans_home',
  'woodward_1869_national_architect',
  'cummings_miller_1865_street_fronts',
  'bicknell_1872_village_builder',
  'vaux_1857_villas_and_cottages',
  'commission_chicago_landmarks_clarke_house',
  'holy_family_parish_architectural_notes_fittings',
  'chicago_relief_aid_1874_report',
  'leslie_2020_chicago_grain_elevators',
];

const rights = read('data/source.schema.json').properties.rights_status.enum;
const indexed = new Set(read('data/sidecars/1835/sources/index.json').sources.map((s) => s.source_id));

test('every interior source resolves, in data/sources and in the compiled index, with a rights status', () => {
  for (const id of INTERIOR_SOURCES) {
    const rel = `data/sources/${id}.json`;
    assert.ok(existsSync(join(ROOT, rel)), `${rel} is missing`);
    const s = read(rel);
    assert.equal(s.id, id);
    assert.ok(rights.includes(s.rights_status), `${id}: rights_status '${s.rights_status}' is not in the schema`);
    assert.ok(indexed.has(id), `${id} is not in data/sidecars/1835/sources/index.json`);
  }
});

test('nothing unresolved or restricted feeds an asset', () => {
  for (const id of INTERIOR_SOURCES) {
    const s = read(`data/sources/${id}.json`);
    if (s.rights_status === 'check_required' || s.rights_status === 'restricted') {
      assert.equal(s.asset_use, 'text_only', `${id} is ${s.rights_status} but declares asset_use '${s.asset_use}'`);
    }
  }
});

test('a source not actually read is never marked verified', () => {
  const s = read('data/sources/roberts_1869_unidentified.json');
  assert.equal(s.verified, false);
  assert.equal(s.rights_status, 'check_required');
});
