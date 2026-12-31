#!/usr/bin/env node
/**
 * Does the site ship what the repository says it ships?
 *
 * WHY THIS EXISTS. R-BUG3c-b (#145) cost three parcels on one owner report, and
 * the sentence it ended on was: *do not measure the file you built, measure the
 * file you ship*. `generators/terrain_gen.py` refuses to export a ground more
 * than 30 mm from the heightfield and holds its master to 2.5 mm — and the file
 * a browser loaded was 85 mm rms out, because a `gltf-transform optimize` step
 * quantised POSITION to 14 bits AFTERWARDS. Every gate in the project passed,
 * because every gate compared a render to another render, and a quantised
 * ground looks perfectly correct.
 *
 * That fault is fixed. THIS is the generalisation #145 explicitly left open:
 * "Nothing else in this project measures a published artefact against its own
 * source, and nobody has looked for the next instance of it."
 *
 * WHAT IT ASSERTS, and why the assertion is this shape. `tools/publish.sh` is
 * almost entirely `cp` — the mirror is meant to be the repository, rearranged.
 * So the invariant is simple and total: **every published file is byte-identical
 * to its source, unless it is on the declared list below.** A transform that
 * appears where a copy was assumed is exactly the class of fault that hid the
 * terrain quantiser, and it now fails here rather than in a screenshot.
 *
 * The declared list is deliberately awkward to add to. Each entry has to say
 * WHAT transforms the bytes and WHY that is legitimate, and each is a standing
 * invitation to ask whether the gate downstream of it measures the shipped form
 * or the source form. That question is what nobody asked about the terrain.
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { spawnSync } from 'node:child_process';
import { checkSheets } from './share_glb_sheets.mjs';
import { checkAudio } from './audio_hosting.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SITE = path.resolve(REPO, '../../site/4d');

/**
 * Published path prefix -> where its source lives. Mirrors publish.sh's own
 * `cp` calls; if publish.sh grows a new copy, this needs the matching row and
 * the unmapped-file check below will say so.
 */
const COPIES = [
  // The owner-requested atlas browser is copied verbatim into the dev preview.
  ['prairie-1904/', '../prairie_1904_v1/'],
  ['pre-fire/', '../pre_fire_v1/'],
  ['walk/', 'renderers/web/'],
  ['js/changelog.js', 'renderers/web/js/changelog.js'],
  ['tickets.json', 'tickets/tickets.json'],
  ['data/scenes/', 'data/scenes/'],
  ['data/datum.json', 'data/datum.json'],
  // T-3993: Go to's places drawn by layers (tools/build_goto_places.mjs).
  ['data/goto/', 'data/goto/'],
  // T-2741: today's streets, for the compass readout and the maps in every year.
  ['data/modern/', 'data/modern/'],
  // T-3674: the on-site tour, fetched when Window mode starts in 1904.
  ['data/onsite/', 'data/onsite/'],
  ['data/lips/', 'data/lips/'], // T-4301
  ['data/comparisons/glessner/', 'data/comparisons/glessner/'],
  ['data/liberties.json', 'data/liberties.json'],
  // Written into the tree by tools/compile_pictures.py just before the copy (T-2389).
  ['data/pictures/', 'data/pictures/'],
  // Written into the tree by tools/compile_reader_text.py just before the copy (T-2825):
  // the reader's overlay, derived and ignored like data/pictures/, copied byte for byte (T-2924).
  ['data/reader/', 'data/reader/'],
  // Written into the tree by tools/compile_summaries.py just before the copy (T-2635).
  ['data/inspect/', 'data/inspect/'],
  ['data/town_census.json', 'data/town_census.json'],
  ['data/render/town_completion_1835.json', 'data/render/town_completion_1835.json'],
  ['data/reconstruction/1835_hay_limits.json', 'data/reconstruction/1835_hay_limits.json'],
  ['data/reconstruction/1835_agencies.json', 'data/reconstruction/1835_agencies.json'],
  ['data/reconstruction/1835_population_profile.json', 'data/reconstruction/1835_population_profile.json'],
  ['data/reconstruction/1835_reconstruction_order_book.json', 'data/reconstruction/1835_reconstruction_order_book.json'],
  ['data/reconstruction/1835_address_book.json', 'data/reconstruction/1835_address_book.json'],
  ['data/terrain/', 'data/terrain/'],
  ['data/sidecars/', 'data/sidecars/'],
  ['data/loading/statuses.json', 'data/loading/statuses.json'],
  // The arrival's time-stream decks (T-2611); js/time-stream.js fetches them on arrival.
  ['data/timestream/', 'data/timestream/'],
  // The Guide's glossary and questions (T-2662), copied verbatim; tools/check_guide.py gates
  // the source, and the Guide reads faq.json the first time it opens.
  ['data/guide/', 'data/guide/'],
  ['data/residents/', 'data/residents/'],
  // T-3265: a later scene's own household cards, which a person's card in Inspect › People reads;
  // copied by publish.sh's loop over data/residents_<scene>/ and compacted below.
  ['data/residents_1812/', 'data/residents_1812/'],
  ['data/residents_1904/', 'data/residents_1904/'],
  ['data/residents_1871/', 'data/residents_1871/'],
  ['data/enclosures/', 'data/enclosures/'],
  // T-3332: a scene's night lights (lit windows by the hour, the lamps outside); night-lights.js reads them.
  ['data/night_lights/', 'data/night_lights/'],
  // T-4032: the naked-eye stars; night-sky.js reads them.
  ['data/sky/bright_stars.json', 'data/sky/bright_stars.json'],
  // T-4162: the Milky Way's light; night-sky.js reads it.
  ['data/sky/milky_way.png', 'data/sky/milky_way.png'],
  // T-3737: a scene's house numbers; house-numbers.js reads them.
  ['data/house_numbers/', 'data/house_numbers/'],
  ['data/tales/', 'data/tales/'],
  // T-4033: a scene's readable documents and their pictures; readables.js and readable-card.js read them.
  ['data/readables/', 'data/readables/'],
  // T-3812: a scene's street talk (street-talk.js); its clips are on the media host.
  ['data/street/', 'data/narration/street/'],
  ['data/reading/', 'data/reading/'], // T-3645: the cards' words at other ages
  ['data/signage/', 'data/signage/'],
  ['data/yard/', 'data/yard/'],
  ['data/transport/horse-coats.json', 'data/transport/horse-coats.json'],
  ['data/transport/parked/', 'data/transport/parked/'],
  ['data/transport/driven/', 'data/transport/driven/'],
  // T-3560: the saddle horses a visitor may ride (riding.js).
  ['data/transport/riding/', 'data/transport/riding/'],
  // T-3806: the 1871 horse railways' tracks and runs (horse-railway-1871.js).
  ['data/transport/horse_railways_1871.json', 'data/transport/horse_railways_1871.json'],
  // T-3945: the 1871 trains (trains-1871.js).
  ['data/transport/trains_1871.json', 'data/transport/trains_1871.json'],
  ['data/wharves/', 'data/wharves/'],
  ['data/boats/', 'data/boats/'],
  ['data/wells/', 'data/wells/'],
  ['data/street_grid/', 'data/street_grid/'],
  ['data/context/', 'data/context/'],
  // T-3687: the Great Fire's district and hours, read by city-fire.js once a fire time is set.
  ['data/fire/', 'data/fire/'],
  // T-3859: the context cities' placed landmarks (research.json, their authored list, stays home).
  ['data/landmarks/1871.json', 'data/landmarks/1871.json'],
  ['data/landmarks/1904.json', 'data/landmarks/1904.json'],
  // T-3887: the 1871 river tunnels, the Lake Tunnel and the crib (tunnels-1871.js).
  ['data/tunnels/1871.json', 'data/tunnels/1871.json'],
  // T-4123: the treks (treks-host.js).
  ['data/treks/', 'data/treks/'],
  ['data/street_surfaces/', 'data/street_surfaces/'],
  ['data/street_section/', 'data/street_section/'],
  ['data/street_trees/', 'data/street_trees/'],
  ['data/street_furniture/', 'data/street_furniture/'],
  ['data/lots/', 'data/lots/'],
  ['data/front_yards/', 'data/front_yards/'],
  ['data/back_yards/', 'data/back_yards/'],
  ['data/gardens/', 'data/gardens/'],
  ['data/railway/', 'data/railway/'],
  ['data/frontage/', 'data/frontage/'],
  ['data/flora/', 'data/flora/'],
  ['data/props/', 'assets/props/'],
  ['data/humans/web/', 'assets/humans/web/'],
  ['data/humans/', 'data/humans/'],
  ['data/fauna/', 'data/fauna/'],
  ['data/businesses/', 'data/businesses/'],
  // The two roof coverings' relief maps (T-1488). The mirror's asset base is
  // data/ where the dev tree's is assets/, which is the whole of the rename;
  // the files themselves are the vendored library's, byte for byte, so this
  // is a verbatim copy under a different prefix and belongs here rather than
  // in TRANSFORMED.
  ['data/textures/', 'assets/textures/'],
  // T-4124: the walkable 1871 interiors (on by default since 2026-12-11), beside data/ as the page finds them.
  ['interiors/', 'interiors/'],
];

/**
 * The transforms, each with the reason it is allowed to differ. A file matching
 * one of these is REPORTED, never silently skipped: the report is the point,
 * because it is the list of places where what ships is not what was checked.
 */
/**
 * The sidecars that seat a household, read from the SOURCE so the transform below
 * covers exactly them and every other sidecar is still compared byte for byte.
 */
const SEATED = new Set();
for (const scene of existsSync(path.join(REPO, 'data/sidecars')) ? readdirSync(path.join(REPO, 'data/sidecars')) : []) {
  const dir = path.join(REPO, 'data/sidecars', scene);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json') || !statSync(path.join(dir, f)).isFile()) continue;
    const rec = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    if (Array.isArray(rec?.residents) && rec.residents.length) SEATED.add(`data/sidecars/${scene}/${f}`);
  }
}

// The narrow mirror fixtures used by other gates carry only the inputs they check.
const packedHeightfields = existsSync(path.join(HERE, 'pack_heightfields.mjs'))
  ? await import('./pack_heightfields.mjs') : null;
const compactGeometry = existsSync(path.join(HERE, 'compact_published_geometry.mjs'))
  ? await import('./compact_published_geometry.mjs') : null;
const sourceDir = 'data/sidecars/1835/sources';
const sourceDetails = existsSync(path.join(REPO, sourceDir))
  ? await import('../renderers/web/js/sources.js') : null;
let photoFaceSheetProof;
const sha = (p) => createHash('sha1').update(readFileSync(p)).digest('hex');
let bakedRooms = null;   // T-4077: one fresh bake of the fake rooms, for both files
function verifyCompactRecord(rel) {
  const src = path.join(REPO, rel);
  if (!existsSync(src)) return rel + ': missing source for compact record';
  const record = JSON.parse(readFileSync(src, 'utf8'));
  const shipped = JSON.parse(readFileSync(path.join(SITE, rel), 'utf8'));
  return isDeepStrictEqual(record, shipped) ? null : rel + ': compact record differs from source';
}
const compactInteriors = /^(?:interiors\/(?:landmarks|library|furniture|shells)\/.+|data\/context\/1871\/(?:residents|occupancy))\.json$/;
const fairContext = 'data/context/1893.json';
const paving = existsSync(path.join(REPO, fairContext))
  ? await import('../renderers/web/js/paving-data.js') : null;
const TRANSFORMED = [
  { re: /^data\/context\/1893\.json$/,
    what: 'T-4377: the 1893 fair ships with delta-encoded paving like 1933',
    gate: 'Decode with the walk reader and compare the full context, including vertex and triangle order',
    verify: rel => {
      if (!paving) return rel + ': missing source for packed fair context';
      const source = JSON.parse(readFileSync(path.join(REPO, rel), 'utf8'));
      const shipped = JSON.parse(readFileSync(path.join(SITE, rel), 'utf8'));
      for (const layer of shipped.fair_walks) {
        if ('en_cm' in layer || 'triangles' in layer ||
            typeof layer.delta_cm !== 'string' || typeof layer.delta_triangles !== 'string')
          return rel + ': expected only packed coordinates and indices for ' + layer.finish;
        const {coords, indices} = paving.pavingData(layer);
        layer.en_cm = coords.join(' ');
        layer.triangles = indices.join(' ');
        delete layer.delta_cm;
        delete layer.delta_triangles;
      }
      return isDeepStrictEqual(source, shipped) ? null : rel + ': decoded fair context differs from source';
    } },
  ...(compactGeometry ? [{ re: compactGeometry.COMPACT_GEOMETRY_FILES,
    what: 'publish.sh removes JSON whitespace inside the declared machine geometry values',
    gate: 'check_published compares all parsed values and checks the byte-exact compaction of only the declared value spans',
    verify: rel => compactGeometry.verifyCompactedGeometry(REPO, SITE, rel) }] : []),
  ...(packedHeightfields ? [{ re: packedHeightfields.PACKED_HEIGHTFIELD_FILES,
    what: 'tools/pack_heightfields.mjs stores the bounded fair heightfields as signed int16 runs',
    gate: 'verifyPackedHeightfields requires each published pair, compares its metadata and checks every decoded sample byte against the canonical field' }] : []),
  { re: compactInteriors,
    what: 'T-4088: publish interior plans, room types, furniture and 1871 occupancy and resident records without indentation',
    gate: 'Compare every parsed field and list in the published records to its source',
    verify: verifyCompactRecord },
  { re: /^interiors\/fake-rooms\/\d{4}\.(?:json|png)$/,
    what: 'tools/bake_fake_rooms.mjs (run by publish.sh, T-4076/T-4077) bakes the room kinds behind the 1871 town\'s windows into an atlas and each form\'s table of which kind stands behind which window, from the room library and its planner',
    gate: 'checked here: baked again into a temporary directory and compared byte for byte; tools/test_interiors_fake_rooms.mjs holds the table to the plans and the atlas to its budget',
    verify: rel => {
      bakedRooms ??= (() => {
        const scratch = mkdtempSync(path.join(tmpdir(), 'c4d-check-rooms-'));
        const run = spawnSync(process.execPath, [path.join(HERE, 'bake_fake_rooms.mjs'), '--out', scratch, '--year', '1871'], { cwd: REPO, encoding: 'utf8' });
        const files = run.status === 0 ? Object.fromEntries(readdirSync(scratch).map(f => [f, sha(path.join(scratch, f))])) : null;
        rmSync(scratch, { recursive: true, force: true });
        return files ?? { error: (run.stderr || run.stdout || '').trim().split('\n').pop() };
      })();
      if (bakedRooms.error != null) return `Could not bake the fake rooms again: ${bakedRooms.error}`;
      const f = path.basename(rel);
      return bakedRooms[f] === sha(path.join(SITE, rel)) ? null : `${rel} differs from a fresh tools/bake_fake_rooms.mjs bake (re-run publish.sh)`;
    } },
  { re: /^places\//,
    what: 'tools/write_places.mjs generates the Places catalogue and walkthrough doors, checks source permissions and assembles split desktop GLBs (T-3970)',
    gate: 'checked here: rebuild both Places routes in a temporary directory and verify the complete published file lists and bytes' },
  { re: /^data\/liberties\.json$/,
    what: 'publish.sh removes JSON indentation from the liberty index; every parsed field and entry is retained',
    gate: 'check_published.mjs compares the complete parsed source and published index, including every evidence note',
    verify: rel => isDeepStrictEqual(JSON.parse(readFileSync(path.join(REPO,rel),'utf8')),JSON.parse(readFileSync(path.join(SITE,rel),'utf8')))
      ? null : 'Published liberties differ from their source values' },
  { re: /^walk\/audio\/catalog\.json$/,
    what: 'audio_hosting.mjs rewrites media URLs to verified immutable R2 objects and minifies the catalogue; source audio stays outside the mirror',
    gate: 'checkAudio verifies the complete published catalogue against source hashes, host policy and the recorded upload verification, and refuses duplicate local media',
    verify: () => { try { checkAudio(SITE); } catch(e) { return e.message; } return null; } },
  { re: /^(?:\d{4}\/|console\/)?index\.html$/,
    what: 'the front doors — /4d/ (the launch page, T-3798), /4d/console/ (the classic console) and /4d/<year>/ on chicago.polecat.live. tools/write_entry_pages.mjs '
        + 'copies the temporal observatory to the root and writes small stamped year doors that load one shared renderer, adding a base into walk/ before parsing, so the address '
        + 'bar keeps the short path and every relative URL resolves from walk/',
    gate: 'write_entry_pages.mjs --self-test (check.sh) asserts the inserted <base>, exact root-template copying, small shared doors, build markers and the honest 1812 status; '
        + 'strip_page_comments.mjs --check holds every door to its canonical loader; the deploy URL smoke '
        + '(.github/chicago-4d-url-check.json) requests /4d/, /4d/1835/ and /4d/dev/1835/ live.' },
  { re: /^(?:prairie-1904|pre-fire)\/viewer\/root-served\.js$/,
    what: 'tools/serve_from_root.py (T-1828) names the asset directories it removed from the mirror because '
        + 'the site root ships them byte for byte, and the viewer reads those from /<app>/ instead',
    gate: 'serve_from_root.py --self-test (check.sh) proves a directory leaves only when every file in it is '
        + 'identical at the root; tools/check_published.mjs still compares every file that does ship' },
  { re: /^(?:sw\.js|packs\/[^/]+\.json|\d{4}\/app\.webmanifest)$/,
    what: 'tools/write_year_packs.mjs (T-2561) writes the per-year packs a visitor can keep on the device, '
        + 'each year\'s home-screen manifest, and sw.js — offline/sw.js, with its KILL line flipped '
        + 'when offline/sw-off exists',
    gate: 'write_year_packs.mjs --check (check.sh) asserts every file a pack lists ships at the hash and size '
        + 'it lists, each pack holds its own door, the index carries each pack\'s id, and sw.js is its source '
        + '(or the killed form exactly when the switch is thrown); --self-test holds which files go in which '
        + 'year\'s pack and the update diff the page downloads by.' },
  { re: /^data\/hosted-assets\.json$/,
    what: 'tools/hosted_assets.mjs --publish (T-4640, run by publish.sh) writes which published models the '
        + 'media host serves, each by its SHA-256 and size, from tools/hosted-assets.json and the mirror',
    gate: 'hosted_assets.mjs --check (check.sh) rebuilds the catalogue from the stamp and the mirror and '
        + 'compares it byte for byte, so a model is listed only when the mirror\'s bytes are the stamped ones '
        + 'and its fallback ships; chicago-4d-hosted-assets.yml reads each object back from the public address.' },
  { re: /^build\.json$/,
    what: 'publish.sh writes it each run from the same BUILD_VERSION and BUILD_CT as the visible stamp',
    gate: 'tools/test_dev_preview.mjs reads it. Until 2026-08-15 it was written ONCE by hand and never '
        + 'again — this gate found it two days stale, claiming a version the mirror beside it did not '
        + 'have. That is the exact fault class this file exists for, found on its first run.' },
  { re: /^walk\/js\/changelog\.js$/,
    what: 'a nine-line re-export of js/changelog.js, written by tools/stamp-changelog.mjs (which '
        + 'owns the shim text) and installed by publish.sh\'s `--write-mirrors` call',
    gate: 'T-0722. Both published paths carried the changelog verbatim until 2026-09-05, so the site '
        + 'shipped the same 1.31 MB twice — 4.1 % of its 32 MB budget on a byte-for-byte copy, growing '
        + 'at double the rate of the record, which is what put dev at 31.999 MB with no room for any '
        + 'PR to add a changelog entry. The shipped form is gated three ways: tools/validate.py refuses '
        + 'any two published files over 64 KB with identical bytes (so the duplicate cannot return the '
        + 'way it arrived); tools/test_changelog_mirror.mjs asserts the shim is what lands here and '
        + 'that it names the file it re-exports; and the smoke\'s What\'s-new leg loads the tab out of '
        + 'the published tree, which is the shim resolving or not.' },
  { re: /^data\/prebuilt\/(?:index\.json|\d{4}\/(?:(?:frontage|ground|base|yards)\.(?:json|bin\.gz)|streets\.(?:json|(?:light|full)\.bin\.gz)))$/,
    what: 'tools/prebuild_layers.mjs (run by publish.sh) writes the frontage layer\'s finished buffers, built '
        + 'in Node by the page\'s own createFrontage, with a hash of every file they were built from and the '
        + 'build id the page is stamped with, the buffer gzipped for the tree budget; the page inflates and '
        + 'uploads them instead of building them (T-2677); and the ground\'s tiles, cut into the page\'s 40 m '
        + 'pieces by terrain.js\'s and spatial-batch.js\'s own functions, uploaded in the ground GLB\'s place (T-2693); '
        + 'and the distant base, laid over frontage\'s crossing footprints and cut the same way, batched in place of '
        + 'the page\'s own grid and cut (T-2709); and the streets\' surfaces laid by streets.js\'s own '
        + 'streetLayoutOf, one buffer per layout, batched in place of laying the road (T-2710); '
        + 'and the yards\' five surfaces, laid by yards.js\'s own createFencedGround and cut the same way, uploaded '
        + 'in place of laying them (T-2711); and index.json, '
        + 'the list of every year and layer it wrote, which the page reads before asking for any of them '
        + '(js/prebuilt-index.js), so a year with no prebuild costs no 404',
    gate: 'this file refuses a prebuild whose inputs no longer hash to its index, or whose buffer is not the '
        + 'one its index hashed (prebuild_layers.mjs stale(), below); prebuild_layers.mjs --self-test '
        + '(check.sh) proves two builds byte-identical and the page\'s replay of one equal to its own build; '
        + '--parity reads the live page\'s buffers against it.' },
  { re: /^walk\/index\.html$/,
    what: 'publish.sh stamps the build commit and its Central-time date into the gate overlay and the '
        + 'release numbers into the c4d-releases meta, then tools/strip_page_comments.mjs takes the '
        + 'source\'s developer comments out (about 13 KB, shipped once per door; placeholders, conditional '
        + 'comments and every <script>/<style>/<textarea>/<pre> body pass through untouched)',
    gate: 'tools/strip_page_comments.mjs --check (check.sh) asserts the PUBLISHED page is the source with '
        + 'exactly those two transforms and nothing else, byte for byte, and that every year door is it plus '
        + 'its <base>; tools/test_dev_preview.mjs asserts the stamp the dev preview rewrites' },
  { re: /^data\/street\/[^/]+\.json$/,
    what: 'T-4371: the street narration tables ship without indentation',
    gate: 'Every voice, line and conversation must match the source in its original order',
    verify: rel => {
      const src = path.join(REPO, 'data/narration/street', path.basename(rel));
      if (!existsSync(src)) return rel + ': missing street narration source';
      return isDeepStrictEqual(JSON.parse(readFileSync(src, 'utf8')),
        JSON.parse(readFileSync(path.join(SITE, rel), 'utf8'))) ? null : rel + ': street narration differs from source';
    } },
  { re: /^data\/(?:residents_(?:1812|1871|1904)\/(?:households\/[^/]+|stories|own_words)|context\/(?:1893_downtown|1933)|(?:enclosures|reconstruction)\/[^/]+|yard\/town_(?:woodpiles|trade_goods)|(?:gardens|flora|businesses|reading|signage|street_grid|back_yards)\/.+)\.json$/,
    what: 'T-4189, T-4202, T-4175, T-4364: fair and downtown context, household cards, enclosures, reconstruction tables, gardens, flora, woodpiles, trade goods, businesses, reading, signage, street grids and back yards ship without indentation',
    gate: 'Every published field, including the order of each list, must equal its authored value',
    verify: verifyCompactRecord },
  { re: /^data\/residents\/letter_list\/[^/]+\.json$/,
    what: 'tools/pack_letter_list.py packs the letter-list cohort into a roster of the strings it '
        + 'repeats and a shard per initial, and takes those households\' own files out (T-0438)',
    gate: 'tools/check_published_residents.mjs unpacks every shipped record with the renderer\'s own '
        + 'unpackRecord and asserts it deep-equal to its source, the cohort exactly the index\'s '
        + 'letter_list_only households and none shipped twice; pack_letter_list.py --self-test '
        + '(check.sh) proves the round trip and refuses a record the packing would make ambiguous. '
        + 'The cohort had reached 9.30 MiB as one file per name, most of it the same paragraphs.' },
  { re: /^data\/residents\/.*\.json$/,
    what: 'publish.sh writes the residents layer minified — the same JSON value on one line',
    gate: 'tools/check_published_residents.mjs asserts the SHIPPED file parses to a value '
        + 'deep-equal to its source, file for file, with none missing and none extra. The '
        + 'transform exists because the layer is 1,380 hand-annotated household records whose '
        + 'notes run to paragraphs: at indent=1 it was 8.8 MB of the 32 MB budget, the tree '
        + 'measured 31.999 MB on 2026-09-05, and the next resident pass could not land. '
        + 'Whitespace is the one thing in it a visitor never reads — the renderer fetches '
        + 'these with response.json().' },
  { re: /^data\/sidecars\/[^/]+\/households\/[^/]+\.json$/,
    what: 'tools/defer_household_notes.mjs (run by publish.sh) writes each seated record\'s households, '
        + 'whole, beside it for the card to fetch when it opens (T-2151)',
    gate: 'defer_household_notes.mjs --check (check.sh) asserts each is its source record\'s `residents`, '
        + 'value for value, with none missing and none extra.' },
  { re: { test: (rel) => SEATED.has(rel) },
    what: 'the same tool ships every sidecar that seats a household with its households SLIM — no `why`, '
        + '`research_note` or person `note` — because those paragraphs were 0.87 MB of a first visit '
        + 'that was 0.65 MB over its 13 MB budget, and only an open card reads them (T-2151)',
    gate: 'defer_household_notes.mjs --check (check.sh) asserts each shipped record deep-equals its '
        + 'source with exactly those fields taken out, and that every source household carries the '
        + '`why` whose absence is how the card knows to fetch the rest.' },
  { re: /^data\/sidecars\/[^/]+\/boot\/[^/]+\.json$/,
    what: 'tools/pack_boot_sidecars.mjs (run by publish.sh) writes each scene\'s records packed against '
        + 'each other — every value three or more repeat shipped once in boot/shared.json — because a '
        + 'citation hundreds of records carry was paid for once per record on a first visit 1.51 MB over '
        + 'its 13 MB budget. scene-loader.js reads these and rehydrates; the records at their own URLs '
        + 'are untouched (T-2315)',
    gate: 'pack_boot_sidecars.mjs --check (check.sh) rehydrates every boot copy with the loader\'s own '
        + 'function and asserts it equals the shipped record key for key, with none missing and none extra.' },
  { re: /^data\/sidecars\/[^/]+\/index\.json$/,
    what: 'the same tool adds `boot: { shared, dir }` to each scene\'s sidecar index, which is how the '
        + 'loader knows the packed copies exist without probing for them (T-2315)',
    gate: 'pack_boot_sidecars.mjs --check (check.sh) asserts the shipped index is its source plus exactly '
        + 'that key.' },
  { re: /^data\/sidecars\/1835\/sources\/(?!index\.json$)[^/]+\.json$/,
    what: 'tools/pack_source_edges.mjs shares ordered field names and the citation ID across repeated source uses',
    gate: 'The Sources panel decoder must reproduce every detail, including all edges and their order',
    verify: rel => {
      try {
        const source = JSON.parse(readFileSync(path.join(REPO, rel), 'utf8'));
        const published = JSON.parse(readFileSync(path.join(SITE, rel), 'utf8'));
        return isDeepStrictEqual(source, sourceDetails.unpackSourceEdges(published))
          ? null : `${rel}: decoded source detail differs from source`;
      } catch (error) { return `${rel}: ${error.message}`; }
    } },
  { re: /^data\/sidecars\/[^/]+\/.+\.json$/,
    what: 'T-3548: remaining sidecars ship without JSON indentation; earlier transforms retain their own stronger checks',
    gate: 'Every parsed field is compared with its source; no field is omitted or rewritten',
    verify: rel => isDeepStrictEqual(JSON.parse(readFileSync(path.join(REPO, rel), 'utf8')),
      JSON.parse(readFileSync(path.join(SITE, rel), 'utf8'))) ? null : `${rel}: compact sidecar differs from source` },
  { re: /^data\/gltf\/.*\.glb$/,
    what: 'gltf-transform meshopt derivative built by bake.sh from assets/gltf masters',
    gate: 'R-BUG3c-b: check.sh asserts the committed master against the heightfield and REPORTS the '
        + 'derivative\'s FIT; the renderer conforms the ground to the field at load, so the drawn '
        + 'surface is the sampler by construction. Its POSITION BIT DEPTH is asserted rather than '
        + 'reported (T-0012): tools/measure_terrain_fit.mjs --gate recovers the depth from the shipped '
        + 'rungs and fails if it is coarser than tools/web_derivatives.sh asks for, because the '
        + 'derivative gate next door compares triangles, node identity, materials and a bounding box '
        + 'within four rungs and a bit-depth change moves none of them. This is the entry that cost '
        + 'three parcels — read #145 before adding another. T-3232: a GLB that shares a texture '
        + 'sheet is also rewritten by tools/share_glb_sheets.mjs, its sheet moved to an external '
        + 'buffer; that rewrite is gated below and by check.sh, view for view against assets/web.' },
  { re: /^data\/gltf\/sheets\/[0-9a-f]{16}\.(?:ktx2|png|jpg|webp)$/,
    what: 'tools/share_glb_sheets.mjs (run by publish.sh) writes each image two or more published GLBs '
        + 'embed once, named by its hash, and points those GLBs at it as an external buffer (T-3232)',
    gate: 'share_glb_sheets.mjs --check (here and in check.sh) reads every rewritten GLB back through its '
        + 'sheets and asserts its JSON, bufferViews and meshopt streams are its assets/web source\'s, each '
        + 'sheet is named by its own hash, and each is held by two or more GLBs.' },
  // T-3453: the people's web GLBs get the same treatment. Every figure embeds the same hair,
  // skin and eye pictures (about 50 MB of copies across eleven figures on 2026-11-07).
  { re: /^data\/humans\/web\/[^/]+\.lod[0-3]\.glb$/,
    what: 'a human web GLB whose pictures another figure also carries, rewritten by '
        + 'tools/share_glb_sheets.mjs --dir data/humans/web (run by publish.sh) to name them as external buffers; '
        + 'with --streams (T-3463) also its geometry and clip streams 2 KiB or more that another figure carries, '
        + 'and without the build\'s source records in its scene extras (BUILD_EXTRAS), which the renderer never reads',
    gate: 'share_glb_sheets.mjs --dir data/humans/web --source assets/humans/web --check (check.sh) reads '
        + 'every rewrite back through its sheets to its assets/humans/web source, view for view, its JSON its '
        + 'source\'s with BUILD_EXTRAS set aside (T-3453, T-3463).' },
  { re: /^data\/humans\/web\/sheets\/[0-9a-f]{16}\.(?:ktx2|png|jpg|webp|bin)$/,
    what: 'a picture or a stream (.bin, T-3463) two or more published human GLBs embed, written once by '
        + 'tools/share_glb_sheets.mjs (T-3453); a PNG re-deflated losslessly when that is smaller (T-3463)',
    gate: 'share_glb_sheets.mjs --dir data/humans/web --check: named by its own hash, held by two or more GLBs, '
        + 'and a re-deflated PNG draws its source\'s pixels with its source\'s other chunks (samePngPixels).' },
  { re: /^data\/humans\/web\/photo_faces\/[^/]+\/hair_shell_(?:full|light)\.glb$/,
    what: 'portable photo-face scalp geometry shares identical streams across libraries through '
        + 'tools/share_glb_sheets.mjs --dir data/humans/web --streams; source geometry remains embedded for portable review',
    gate: 'checkSheets here reads every published human and nested scalp back through its shared buffers, '
        + 'asserting source JSON and every bufferView byte, sheet hashes and reuse counts',
    verify: () => {
      photoFaceSheetProof ??= checkSheets(SITE, path.join(REPO, 'assets/humans/web'), 'data/humans/web');
      return photoFaceSheetProof.problems.length ? photoFaceSheetProof.problems.join('; ') : null;
    } },
  // T-3463: the browser fixture's readings and the dress recipes are not shipped (publish.sh).
  // T-4807: check the index, the grouped delivery and every independent
  // fallback file. No identity, source field or order may change in transit.
  { re: /^data\/humans\/instances\/1812\/(?:index\.json|boot-[a-f0-9]{16}\.bin)$/,
    what: 'publish.sh adds one content-addressed gzip of the 1812 records to their index',
    gate: 'compare the index and every inflated row with source, retain all original files',
    verify: (rel) => {
      const dir = path.dirname(rel);
      const read = (root, name) => JSON.parse(readFileSync(path.join(root, dir, name), 'utf8'));
      const { grouped, ...index } = read(SITE, 'index.json');
      if (!/^boot-[a-f0-9]{16}\.bin$/.test(grouped) || !isDeepStrictEqual(index, read(REPO, 'index.json')))
        return rel + ': index must contain exactly the source plus its group reference';
      if (rel.endsWith('.bin')) return path.basename(rel) === grouped ? null : rel + ': unlisted group';
      const file = path.join(SITE, dir, grouped);
      if (!existsSync(file)) return rel + ': missing instance group';
      const packed = readFileSync(file);
      const tag = createHash('sha256').update(packed).digest('hex').slice(0, 16);
      if (grouped !== `boot-${tag}.bin`) return rel + ': instance group filename differs from content';
      const rows = JSON.parse(gunzipSync(packed));
      if (!Array.isArray(rows) || rows.length !== index.instances.length) return rel + ': wrong group length';
      for (const [i, id] of index.instances.entries()) {
        if (!/^hi_[a-z0-9_]+$/.test(id) || rows[i]?.id !== id || rows[i].scene !== '1812'
            || !isDeepStrictEqual(rows[i], read(REPO, id + '.json'))
            || !existsSync(path.join(SITE, dir, id + '.json'))) return rel + ': missing or altered instance ' + id;
      }
      return null;
    } },
  { re: /^data\/humans\/.+\.json$/,
    what: 'T-3548: human runtime JSON ships without indentation; authoring-only variation inputs remain outside the mirror',
    gate: 'Every parsed field equals its source, including all portraits, ages, dress, identities and daily schedules',
    verify: rel => {
      const src = rel.startsWith('data/humans/web/') ? rel.replace('data/humans/web/', 'assets/humans/web/') : rel;
      if (!existsSync(path.join(REPO, src))) return `${rel}: no source for compact human record`;
      return isDeepStrictEqual(JSON.parse(readFileSync(path.join(REPO, src), 'utf8')),
        JSON.parse(readFileSync(path.join(SITE, rel), 'utf8'))) ? null : `${rel}: compact human record differs from source`;
    } },
  { re: /^data\/humans\/instances\/.+\.json$/,
    what: 'publish.sh writes the people\'s instance records minified — the same JSON value on one line (T-3463)',
    gate: 'checked here: the SHIPPED file parses to a value deep-equal to its source data/humans/instances '
        + 'record. The 1812 town\'s 158 records carried 0.86 MB of indentation; humans.js reads them with '
        + 'response.json().',
    verify: (rel) => {
      const src = path.join(REPO, rel);
      if (!existsSync(src)) return `${rel} is published but ${rel} does not exist in the repository`;
      const same = isDeepStrictEqual(JSON.parse(readFileSync(src, 'utf8')),
        JSON.parse(readFileSync(path.join(SITE, rel), 'utf8')));
      return same ? null : `${rel} does not parse to its source's value; publish.sh only minifies it`;
    } },
  // T-3750: the Architecture site. Its page is copied with the renderer (walk/); these are
  // what tools/architecture_site.py writes beside it, and the short door publish.sh writes.
  { re: /^walk\/architecture\/(?:data\.json\.gz|studies\/k\d\d\.(?:jpg|webp))$/,
    what: 'tools/architecture_site.py derives the Architecture site\'s data from the kit, structure and sidecar '
        + 'records, and writes each kit\'s study picture at 1600 px',
    gate: 'checked here: every kit is K01..K16, every specimen and study it names ships beside it, and every '
        + 'building model it names ships in data/gltf/; tools/architecture_site.py --check builds it afresh',
    verify: (rel) => {
      if (!rel.endsWith('data.json.gz')) return null;
      const d = JSON.parse(gunzipSync(readFileSync(path.join(SITE, rel))));
      const codes = (d.kits ?? []).map((k) => k.code).join(' ');
      if (codes !== Array.from({ length: 16 }, (_, i) => `K${String(i + 1).padStart(2, '0')}`).join(' '))
        return `${rel} does not hold the sixteen kits in order (${codes})`;
      for (const k of d.kits) for (const f of [k.specimen, k.study].filter(Boolean))
        if (!existsSync(path.join(SITE, 'walk/architecture', f))) return `${rel} names ${f}, which does not ship`;
      for (const h of d.houses ?? [])
        if (!existsSync(path.join(SITE, 'data', h.asset))) return `${rel} names ${h.asset} for ${h.id}, which does not ship`;
      return null;
    } },
  { re: /^walk\/architecture\/specimens\/[a-z0-9_]+\.glb$/,
    what: 'tools/architecture_site.py copies each kit\'s specimen GLB from its study folder under docs/RESEARCH/',
    gate: 'checked here: byte-identical to the specimen its kit record names',
    verify: (rel) => {
      const name = path.basename(rel);
      const dir = path.join(REPO, 'data/components/prairie_1904');
      for (const f of readdirSync(dir).filter((x) => /^k\d\d_.*\.json$/.test(x))) {
        const spec = JSON.parse(readFileSync(path.join(dir, f), 'utf8')).specimen;
        if (typeof spec === 'string' && path.basename(spec) === name)
          return sha(path.join(REPO, spec)) === sha(path.join(SITE, rel)) ? null : `${rel} differs from ${spec}`;
      }
      return `${rel} is no kit record's specimen`;
    } },
  { re: /^architecture\/index\.html$/,
    what: 'publish.sh writes /4d/architecture/, the Architecture site\'s short address, as a redirect to walk/architecture/',
    gate: 'checked here: it sends the visitor to walk/architecture/',
    verify: (rel) => (readFileSync(path.join(SITE, rel), 'utf8').includes("'../walk/architecture/'")
      ? null : `${rel} no longer points at walk/architecture/`) },
];

const walk = (dir, base = '') => {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of readdirSync(dir)) {
    const abs = path.join(dir, e);
    const rel = base ? `${base}/${e}` : e;
    if (statSync(abs).isDirectory()) out.push(...walk(abs, rel));
    else out.push(rel);
  }
  return out;
};


const problems = packedHeightfields?.verifyPackedHeightfields(REPO, SITE) ?? [];
if (paving && !existsSync(path.join(SITE, fairContext)))
  problems.push(fairContext + ': packed fair context is missing');

// T-4377: the ordinary mirror comparison below also checks the contents of
// each retained catalogue. Check membership here to catch an over-broad prune.
if (existsSync(path.join(REPO, 'assets/humans/web/photo_faces'))) {
  for (const library of ['pilot', 'children', 'historical']) {
    for (const file of ['runtime.json', 'review.json', 'recipe.json']) {
      const rel = 'data/humans/web/photo_faces/' + library + '/' + file;
      const required = file === 'runtime.json' || (library === 'historical' && file === 'review.json');
      if (existsSync(path.join(SITE, rel)) !== required)
        problems.push(rel + (required ? ': missing visitor catalogue' : ': authoring file in published mirror'));
    }
    // T-4296: the pictures follow the same rule. A page the runtime table names, the crowd sheet,
    // the creator's thumbnails, a stand-in's reference and a close-up are what a visitor's page
    // asks for; a source portrait, a half-size face page and an isolated hair page are the bake's
    // own and stay in the repository (publish.sh). Membership is checked both ways, so neither
    // an over-broad prune nor a returning workshop picture passes.
    const from = path.join(REPO, 'assets/humans/web/photo_faces', library);
    const to = path.join(SITE, 'data/humans/web/photo_faces', library);
    const runtimeFile = path.join(from, 'runtime.json');
    const runtime = existsSync(runtimeFile) ? JSON.parse(readFileSync(runtimeFile, 'utf8')) : null;
    const asked = new Set([runtime?.textures?.light?.file,
      ...(runtime?.pages ?? []).flatMap((page) => Object.values(page.textures ?? {}).map((t) => t.file))].filter(Boolean));
    const workshop = /_source\.jpg$|^page_\d+_face_light\.jpg$|^page_\d+_hair_(?:full|light)\.png$/;
    for (const file of existsSync(from) ? readdirSync(from) : []) {
      const rel = 'data/humans/web/photo_faces/' + library + '/' + file;
      const there = existsSync(path.join(to, file));
      if (asked.has(file) || file === 'thumbs.jpg' || /_reference\.jpg$/.test(file)) {
        if (!there) problems.push(rel + ': a picture the walk asks for is missing from the published mirror');
      } else if (workshop.test(file) && there) problems.push(rel + ': workshop picture in published mirror');
    }
    for (const file of asked) if (workshop.test(file))
      problems.push('data/humans/web/photo_faces/' + library + '/' + file + ': the runtime table names a picture publish.sh leaves out');
  }
}
if (existsSync(path.join(REPO,'tools/audio-hosting.json')) && !existsSync(path.join(SITE,'walk/audio/catalog.json')))
  problems.push('Published audio catalogue is missing');

if (existsSync(path.join(HERE, 'write_places.mjs'))) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'c4d-check-places-'));
  try {
    const expectedSite = path.join(scratch, path.basename(SITE));
    const template = 'walk/index.html';
    mkdirSync(path.join(expectedSite, 'walk'), { recursive: true });
    copyFileSync(path.join(SITE, template), path.join(expectedSite, template));
    const { writePlaces } = await import('./write_places.mjs');
    writePlaces(expectedSite);
    for (const scope of ['places', '../places']) {
      const expected = path.join(expectedSite, scope);
      const published = path.join(SITE, scope);
      const expectedFiles = walk(expected);
      const publishedFiles = new Set(walk(published));
      const describe = (rel) => path.relative(path.dirname(SITE), path.join(published, rel));
      for (const rel of expectedFiles) {
        if (!publishedFiles.delete(rel)) problems.push(`Places file missing: ${describe(rel)}`);
        else if (sha(path.join(expected, rel)) !== sha(path.join(published, rel))) {
          problems.push(`Places file differs from the generated package: ${describe(rel)}`);
        }
      }
      for (const rel of publishedFiles) problems.push(`Unexpected Places file: ${describe(rel)}`);
    }
  } catch (error) {
    problems.push('Could not verify Places publication: ' + error.message);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
const transformed = [];
let identical = 0;
const unmapped = [];

// T-2793: omit only declared source masters, never a live vehicle or public
// demo. Partial mirror fixtures have no transport manifest; a complete app
// must carry its policy and retain the authoring originals in the source tree.
const transportPolicyFile = path.join(REPO, 'tools/transport-source-only.json');
const transportManifestFiles = [
  'data/transport/parked/placements.json',
  'data/transport/parked/standing-horses.json',
];
if (!existsSync(transportPolicyFile) && transportManifestFiles.some((f) => existsSync(path.join(REPO, f)))) {
  problems.push('The transport source-only publication policy is missing.');
}
if (existsSync(transportPolicyFile)) {
  const policy = JSON.parse(readFileSync(transportPolicyFile, 'utf8'));
  const files = policy.files;
  if (policy.schema !== 1 || !policy.reason || !Array.isArray(files) || new Set(files).size !== files.length) {
    problems.push('The transport source-only publication policy is invalid.');
  } else {
    const strings = (value) => typeof value === 'string' ? [value]
      : Array.isArray(value) ? value.flatMap(strings)
      : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
    const liveModels = transportManifestFiles.filter((f) => existsSync(path.join(REPO, f)))
      .flatMap((f) => strings(JSON.parse(readFileSync(path.join(REPO, f), 'utf8')).models));
    const rendererSource = path.join(REPO, 'renderers/web');
    const scripts = walk(rendererSource).filter((f) => !f.startsWith('vendor/') && /\.(?:html|m?js)$/.test(f))
      .map((f) => [f, readFileSync(path.join(rendererSource, f), 'utf8')]);
    for (const file of files) {
      if (typeof file !== 'string' || !file.startsWith('transport/') || !file.endsWith('.glb')
          || file.split('/').some((part) => part === '..' || part === '.' || !part)) {
        problems.push(`Invalid transport source-only path: ${file}`);
        continue;
      }
      if (!existsSync(path.join(rendererSource, file))) problems.push(`Authoring source is missing: ${file}`);
      if (existsSync(path.join(SITE, 'walk', file))) problems.push(`Source-only master is still published: walk/${file}`);
      if (liveModels.includes(file)) problems.push(`Source-only master is a live transport model: ${file}`);
      for (const [script, text] of scripts) {
        // Demos in wagon/ and wagon-driver/ each have their OWN wagon-w01.glb.
        // Resolve relative literals; an identical basename is not the same URL.
        const relativeReferences = [...text.matchAll(/(['"`])([^'"`\r\n]*\.glb(?:[?#][^'"`\r\n]*)?)\1/g)]
          .map((match) => match[2].split(/[?#]/)[0])
          .filter((value) => !value.includes('${') && !/^(?:[a-z]+:|\/)/i.test(value))
          .map((value) => path.posix.normalize(path.posix.join(path.posix.dirname(script), value)));
        if (text.includes(file) || relativeReferences.includes(file)) {
          problems.push(`Source-only master is referenced by renderer ${script}: ${file}`);
        }
      }
    }
    console.log(`transport publication: ${files.length} declared source masters retained outside the mirror`);
  }
}

// The driven layer fetches these at runtime. Checking only existing mirror
// files would let an entirely omitted data family pass (and the app fetch 404).
const townIndex = 'data/humans/instances/1812/index.json';
if (existsSync(path.join(REPO, townIndex)) && !existsSync(path.join(SITE, townIndex)))
  problems.push(townIndex + ' is missing from the published mirror');
const workConfig = 'data/humans/work_1812.json';
if (existsSync(path.join(REPO, workConfig))) {
  const work = JSON.parse(readFileSync(path.join(REPO, workConfig), 'utf8'));
  if (typeof work.asset !== 'string' || !/^props\/[a-z0-9_-]+\.glb$/.test(work.asset)) {
    problems.push('The visible work kit must name a generated prop asset.');
  } else {
    for (const rel of [workConfig, `data/${work.asset}`]) {
      if (!existsSync(path.join(SITE, rel))) problems.push(`${rel} is missing from the published visible-work kit.`);
    }
    if (!existsSync(path.join(REPO, 'assets', work.asset))) problems.push('The visible work prop source is missing.');
  }
}
const coatRecipe = 'data/transport/horse-coats.json';
if (existsSync(path.join(REPO, coatRecipe)) && !existsSync(path.join(SITE, coatRecipe))) {
  problems.push(`${coatRecipe} is missing from the published mirror; publish.sh must copy the horse appearance recipe.`);
}
for (const rel of ['data/transport/driven/loops.json', 'data/transport/driven/hitch-bindings-v2.json',
  'data/transport/driven/current26-hoof-support-domain.json',
  'data/transport/driven/current26-walk-v2-hoof-domain.json', 'data/transport/riding/saddle_horses.json',
  'data/transport/horse_railways_1871.json', 'data/transport/trains_1871.json']) {
  if (existsSync(path.join(REPO, rel)) && !existsSync(path.join(SITE, rel))) {
    problems.push(`${rel} is missing from the published mirror; publish.sh must copy the driven runtime data.`);
  }
}

for (const rel of [...walk(path.join(REPO, 'interiors'), 'interiors'),
  'data/context/1871/residents.json', 'data/context/1871/occupancy.json']) {
  if (compactInteriors.test(rel) && existsSync(path.join(REPO, rel)) && !existsSync(path.join(SITE, rel))) {
    problems.push(rel + ' is missing from the published mirror');
  }
}

for (const rel of compactGeometry?.COMPACT_GEOMETRY_PATHS ?? []) {
  if (existsSync(path.join(REPO, rel)) && !existsSync(path.join(SITE, rel))) {
    problems.push(`${rel} is missing from the published mirror`);
  }
}

if (sourceDetails) {
  for (const rel of ['walk/js/sources.js', ...walk(path.join(REPO, sourceDir), sourceDir)]) {
    if (!existsSync(path.join(SITE, rel))) problems.push(`${rel} is missing from the published mirror`);
  }
}

for (const rel of walk(SITE)) {
  const t = TRANSFORMED.find((x) => x.re.test(rel));
  if (t) {
    const bad = t.verify?.(rel);
    if (bad) problems.push(bad);
    transformed.push({ rel, ...t });
    continue;
  }

  const row = COPIES.find(([pfx]) => rel === pfx || rel.startsWith(pfx));
  if (!row) { unmapped.push(rel); continue; }
  const [pfx, srcPfx] = row;
  const src = path.resolve(REPO, rel === pfx ? srcPfx : srcPfx + rel.slice(pfx.length));
  if (!existsSync(src)) {
    problems.push(`${rel} is published but ${path.relative(REPO, src)} does not exist — `
      + 'the mirror carries a file the repository does not');
    continue;
  }
  if (sha(src) === sha(path.join(SITE, rel))) { identical++; continue; }
  problems.push(`${rel} DIFFERS from its source ${path.relative(REPO, src)}. publish.sh copies this `
    + 'path verbatim, so either something transforms it — in which case it belongs in TRANSFORMED '
    + 'with the gate that measures its SHIPPED form named — or the mirror is stale and publish.sh '
    + 'was not re-run. This is the shape of the fault that hid the terrain quantiser for three '
    + 'parcels (#145).');
}

// Grouped by RULE, not per file: 294 identical paragraphs is noise, and noise is
// how a gate stops being read. What matters is the set of transforms and their
// count, so a new one is visible at a glance.
const byRule = new Map();
for (const t of transformed) {
  const k = t.what;
  if (!byRule.has(k)) byRule.set(k, { gate: t.gate, files: [] });
  byRule.get(k).files.push(t.rel);
}
console.log(`published mirror: ${identical} file(s) byte-identical to source, `
  + `${transformed.length} transformed under ${byRule.size} declared rule(s), `
  + `${unmapped.length} unmapped`);
for (const [what, v] of byRule) {
  console.log(`  ${v.files.length}x transformed — ${what}`);
  console.log(`      e.g. ${v.files[0]}`);
  console.log(`      gate: ${v.gate}`);
}
// Unmapped is NOT a pass. A published file this gate cannot trace to a source is
// a file nobody is checking, which is the whole failure mode being closed here.
if (unmapped.length) {
  problems.push(`${unmapped.length} published file(s) trace to no source and no declared transform, `
    + `so nothing checks what ships in them: ${unmapped.slice(0, 8).join(', ')}`
    + `${unmapped.length > 8 ? ` (+${unmapped.length - 8} more)` : ''}. Add the publish.sh copy rule `
    + 'to COPIES, or declare the transform and name the gate that measures its shipped form.');
}
// T-2677: a prebuilt layer ships only while it is current. Its index lists every
// file it was built from by hash; the copies above prove the published copies equal
// their sources, and this proves those sources are still what the buffers came from.
// A mirror with no data/prebuilt/ is not stale — the page builds its own timber —
// and the sandboxes that publish one file (test_ticket_mirror.mjs) have none.
if (existsSync(path.join(SITE, 'data/prebuilt'))) {
  const { stale, PREBUILT_LAYERS } = await import('./prebuild_layers.mjs');
  for (const why of PREBUILT_LAYERS.flatMap((layer) => stale(path.join(SITE, 'data/prebuilt'), layer, { publishedGeometry: !!compactGeometry }))) {
    problems.push(`data/prebuilt is stale — ${why}. publish.sh rebuilds it; a stale prebuild would hand `
      + 'the page timber built from other records or other code.');
  }
  // The page asks only for what index.json lists (js/prebuilt-index.js), so the list
  // must be exactly what is on disk: a layer it omits is never used, and one it names
  // that is missing is the 404 the list exists to prevent.
  const listFile = path.join(SITE, 'data/prebuilt/index.json');
  if (!existsSync(listFile)) {
    problems.push('data/prebuilt has no index.json, so the page cannot tell which years were prebuilt '
      + 'and would ask for, and 404 on, every year\'s layers.');
  } else {
    const list = JSON.parse(readFileSync(listFile, 'utf8'));
    const onDisk = {};
    for (const year of readdirSync(path.join(SITE, 'data/prebuilt'))) {
      if (!/^\d{4}$/.test(year)) continue;
      onDisk[year] = PREBUILT_LAYERS.filter((layer) => existsSync(path.join(SITE, 'data/prebuilt', year, `${layer}.json`))).sort();
    }
    const sorted = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([y, ls]) => [y, [...ls].sort()]).sort()));
    if (sorted(onDisk) !== sorted(list.layers ?? {})) {
      problems.push(`data/prebuilt/index.json lists ${sorted(list.layers ?? {})} and the mirror holds ${sorted(onDisk)}.`);
    }
  }
}
// T-3232: the GLBs above are declared transformed, so their sheet rewrite is read back
// here: each one, its shared sheets read in, must be its assets/web source view for view.
if (existsSync(path.join(SITE, 'data/gltf'))) {
  const shared = checkSheets(SITE);
  problems.push(...shared.problems);
  console.log(`shared sheets: ${shared.rewritten} GLB(s) read back to their sources through ${shared.sheets} sheet(s)`);
}
if (problems.length) {
  console.error('published mirror FAILED:');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
