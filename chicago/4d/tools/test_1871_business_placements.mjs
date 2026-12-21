// Historical numbers are address anchors. Inspect may annotate the generated
// front, but this crosswalk does not provide new coordinates or walking pins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = url => JSON.parse(readFileSync(url, 'utf8'));
const base = new URL('../data/context/1871/', import.meta.url);
const config = read(new URL('detail-rings.json', base));
const directory = read(new URL(config.directory_fronts, base));
const { grades, placements } = read(new URL(config.business_placements, base));
const firms = new Map(directory.firms.map(firm => [firm.id, firm]));
const directorySource = 'edwards_chicago_directory_1871';
const photoSource = 'nypl_carbutt_lake_street_east_from_clark_stereo';
const surveySource = 'sanborn_1868_9_chicago_insurance_map';
const mapSource = 'mitchell_1870_chicago_map';
const stateEngraving = 'andreas_1885_v2_buildings';

assert.deepEqual(Object.keys(grades).sort(), [
  'attested_address', 'corroborated_block', 'corroborated_corner', 'inferred_interval', 'solved_lot'
]);

for (const [id, evidence] of Object.entries(placements)) {
  assert.ok(firms.has(id), `unknown directory frontage: ${id}`);
  assert.ok(Object.hasOwn(grades, evidence.grade), `unknown placement grade: ${id}`);
  assert.deepEqual(Object.keys(evidence).sort(), ['grade', 'label', 'note', 'sources'],
    `evidence records cannot override geometry: ${id}`);
  assert.ok(evidence.label.trim() && evidence.note.trim(), id);
  assert.ok(evidence.sources.includes(directorySource), id);
  for (const source of evidence.sources) {
    assert.match(source, /^[a-z][a-z0-9_]*$/);
    assert.equal(read(new URL(`../../sources/${source}.json`, base)).id, source);
  }
}

// Original generated coordinates. T-4481 independently corroborates the block
// at 120 on sheet 3. No tenant door or generated coordinates are implied.
const pilot = [
  ['bassett_hammond_124_lake', 'corroborated_block', 'lake_n_dearborn_clark', 0.971, [photoSource, mapSource, surveySource]],
  ['cogswell_co_120_lake', 'corroborated_block', 'lake_n_dearborn_clark', 0.857, [photoSource, surveySource]],
  ['b_f_norris_co_123_lake', 'corroborated_corner', 'lake_s_dearborn_clark', 0.943, [mapSource]],
  ['b_f_norris_co_35_clark', 'corroborated_corner', 'clark_e_lake_randolph', 0.026, [mapSource]],
  ['e_brown_co_123_lake', 'corroborated_corner', 'lake_s_dearborn_clark', 0.943, [mapSource]],
  ['gilbert_sampson_113_state', 'inferred_interval', 'state_e_washington_madison', 0.176, [stateEngraving, mapSource]],
  ['l_j_walter_129_state', 'attested_address', 'state_e_washington_madison', 0.618, [mapSource]],
];
for (const [id, grade, face, along, sources] of pilot) {
  assert.equal(placements[id]?.grade, grade, id);
  for (const source of sources) assert.ok(placements[id].sources.includes(source), id);
  const firm = firms.get(id);
  assert.deepEqual([firm.face, firm.along], [face, along], id);
}

// Signed residuals in old street numbers. No conversion to metres is justified.
const streetNumbers = directory.numbering.streets;
for (const [id, street, corner, residual] of [
  ['bassett_hammond_124_lake', 'Lake', 'Clark Street', 1],
  ['b_f_norris_co_123_lake', 'Lake', 'Clark Street', 2],
  ['l_j_walter_129_state', 'State Street', 'Madison Street', 13],
]) {
  assert.equal(streetNumbers[street].at[corner] - firms.get(id).numbers[0], residual, id);
}
console.log(`PASS 1871 business placement evidence, source IDs, original frontages and historical-number residuals (${pilot.length} pilot listings)`);
