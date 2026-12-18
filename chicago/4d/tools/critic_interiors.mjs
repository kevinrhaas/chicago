/**
 * critic_interiors.mjs — the indoor half of the critic harness (RENDERING G0; T-4061).
 *
 *   node tools/critic_interiors.mjs                 the anchors, their poses and readings
 *   node tools/critic_interiors.mjs --out DIR       …and write DIR/scores.blank.json
 *   node tools/critic_interiors.mjs --score FILE    hold a filled sheet to the protocol
 *
 * The anchors (interiors/critic/anchors-1871.json) are checked against the slice building's
 * generated plan and printed with the pose each takes in the town's frame (local_e, local_n,
 * a compass yaw and the eye above the building's base), the pose a capture stands the camera
 * at. The blank sheet lays out every anchor with all eight axes for an independent critic to
 * score against the reference set (interiors/critic/references-1871.json); --score refuses a
 * sheet that misses an axis, a justification, a fix under 8, a frame, or whose critic wrote
 * code under review, and prints the verdict. It writes nothing but the blank sheet, and only
 * where --out points (default: nowhere).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { generatePlan } from '../interiors/lib/generate.mjs';
import { asPlaced, checkAnchors, checkReferences, anchorPose, blankScoresheet, checkScoresheet, verdict, windowViews } from '../interiors/lib/critic.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';
import { finishesOf } from '../interiors/lib/assemble.mjs';

import { asRecorded, businessOf, factsOf, placeBusiness, shopTrade } from '../interiors/lib/business.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const argv = process.argv.slice(2);
const value = (name) => { const i = argv.indexOf(name); return i > -1 ? argv[i + 1] : null; };

const anchorsDoc = read('interiors/critic/anchors-1871.json');
const references = read('interiors/critic/references-1871.json');
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
// T-4075: as the town places it (a row its street restyles is planned as restyled)
const building = asPlaced((context.buildings ?? context).find((b) => b.id === anchorsDoc.building), read('data/context/1871/street_walls.json'));
const generated = generatePlan(building, kit.templates.find((t) => t.id === building.kit), library);
if (!generated.ok) { console.error(`the slice building does not plan: ${generated.errors.join('; ')}`); process.exit(1); }
// T-4083: put to the use the page puts it to. A scored sheet names the business the run's page placed
// (the page reads the sign's firm too); without one, the shop index's, as the page reads it unsigned.
const trades = read('interiors/library/trades-1871.json');
const scoredSheet = value('--score') ? JSON.parse(fs.readFileSync(value('--score'), 'utf8')) : null;
const business = scoredSheet?.business ? asRecorded(scoredSheet.business, trades)
  : businessOf(factsOf({ shop: shopTrade(read('interiors/library/shops-1871.json'), building.id) }), trades);
const plan = placeBusiness(generated.plan, business, trades, { kit: building.kit });
const planDigest = crypto.createHash('sha256').update(JSON.stringify(plan)).digest('hex');

const rights = read('data/source.schema.json').properties.rights_status.enum;
const indexed = new Set(read('data/sidecars/1835/sources/index.json').sources.map((s) => s.source_id));
const sources = new Map(references.references
  .filter((r) => fs.existsSync(path.join(ROOT, `data/sources/${r.source_id}.json`)))
  .map((r) => [r.source_id, read(`data/sources/${r.source_id}.json`)]));

const problems = [...checkReferences(references, { sources, indexed, rights }).errors];
// T-4071: every window from the street and from the room, and the anchors that see it
const views = windowViews(plan, formOf(kit.templates.find((t) => t.id === building.kit), building), finishesOf(library));
const anchors = checkAnchors(plan, anchorsDoc, references, { views });
problems.push(...anchors.errors);

console.log(`interior critic anchors — ${plan.building} (${plan.kit}, ${plan.year}), plan ${planDigest.slice(0, 12)}, `
  + `${(plan.slots ?? []).length ? 'furnished' : 'empty'}`);
for (const a of anchorsDoc.anchors) {
  const r = anchors.anchors.find((x) => x.id === a.id)?.readings;
  const p = r ? anchorPose(building, plan, a, anchorsDoc.eye_m) : null;
  console.log(`  ${a.id.padEnd(28)} ${p ? `e ${p.local_e} n ${p.local_n} yaw ${p.yaw_deg}° eye +${p.eye_m_above_base} m` : 'does not stand'}`
    + `${r ? `  sees ${r.sight.depth_m} m to a ${r.sight.ends} through ${r.sight.rooms.join(' > ')}` : ''}`
    + `${r?.seen_windows?.length ? `; windows ${r.seen_windows.map((w) => w.portal).join(' ')}` : ''}`);
}

const out = value('--out');
if (out && !problems.length) {
  fs.mkdirSync(out, { recursive: true });
  const sheet = blankScoresheet({ plan, building, anchorsDoc, references, readings: anchors.anchors, planDigest, harness: 'tools/critic_interiors.mjs' });
  fs.writeFileSync(path.join(out, 'scores.blank.json'), `${JSON.stringify(sheet, null, 2)}\n`);
  console.log(`blank sheet: ${path.join(out, 'scores.blank.json')}`);
}

const scored = value('--score');
if (scored) {
  const sheet = scoredSheet;
  if (sheet.plan_digest !== planDigest) problems.push(`scores: judged plan ${String(sheet.plan_digest).slice(0, 12)}, the slice plans as ${planDigest.slice(0, 12)} now`);
  const c = checkScoresheet(sheet, anchorsDoc);
  problems.push(...c.errors);
  if (c.ok) {
    const v = verdict(sheet);
    console.log(`\nmean ${v.mean} · lowest ${v.lowest_axis} ${v.axis_means[v.lowest_axis]} · ${v.pass ? 'PASS' : 'not a pass'}`);
    for (const [ax, m] of Object.entries(v.axis_means)) console.log(`  ${ax.padEnd(28)} ${m}`);
  }
}

if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
