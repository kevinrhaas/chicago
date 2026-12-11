// T-4059: the D.A. Sanborn "Insurance map of Chicago, 1868-9" (Leventhal Map & Education
// Center) is registered with the facts the ticket asks for: a sheet count, which parts of the
// city it covers, and a rights status from the schema. It resolves in the compiled source index.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
const ID = 'sanborn_1868_9_chicago_insurance_map';

test('the 1868-9 Sanborn atlas has a record with sheets, coverage and rights', () => {
  const s = read(`data/sources/${ID}.json`);
  assert.equal(s.id, ID);
  assert.equal(s.type, 'map');
  assert.ok(read('data/source.schema.json').properties.rights_status.enum.includes(s.rights_status));
  assert.equal(s.rights_status, 'public_domain');
  assert.match(s.rights_note, /No known restrictions on use/);
  assert.match(s.citation, /30 numbered double-leaf sheets/);
  assert.match(s.access_notes, /30, that is 31, double leaves/);
  for (const place of ['South Division', 'North Division', 'West Division', 'Not covered'])
    assert.ok(s.note.includes(place), `coverage note names ${place}`);
  assert.equal(s.verified, true);
});

test('it resolves in the compiled source index', () => {
  const ids = new Set(read('data/sidecars/1835/sources/index.json').sources.map((x) => x.source_id));
  assert.ok(ids.has(ID));
});
