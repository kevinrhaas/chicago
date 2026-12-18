// AI 3D pilot (owner, 2026-12-17, "Both pilots"): one image -> one GLB through fal's queue,
// TRELLIS.2 and Tripo P2 side by side. Pilot tooling only; nothing it makes ships in the town.
//   FAL_KEY=… node tools/ai3d_pilot/fal_ai3d.mjs tools/ai3d_pilot/make.json <outdir>
// Refuses a request whose list price would pass make.json's max_usd.
import fs from 'node:fs';
import path from 'node:path';
const [reqFile, out] = process.argv.slice(2);
const req = JSON.parse(fs.readFileSync(reqFile, 'utf8'));
const dir = path.dirname(reqFile);
// "prompts": a file of {template, pieces: {name: what}} drawn as reference pictures (text to image).
if (req.prompts) {
  const P = JSON.parse(fs.readFileSync(path.join(dir, req.prompts.file), 'utf8'));
  for (const [name, what] of Object.entries(P.pieces)) {
    if (req.prompts.only && !req.prompts.only.includes(name)) continue;
    req.jobs.push({name, model: req.prompts.model, prompt: P.template.replace('{what}', what), input: {seed: req.prompts.seed ?? 1}});
  }
}
// fal list prices, 2026-12 (fal model pages): TRELLIS.2 $0.25 / $0.30 / $0.35 at 512 / 1024 / 1536;
// Tripo P2 with standard textures $1.10.
const TRELLIS_USD = {'512': 0.25, '1024': 0.30, '1536': 0.35};
const price = j => j.model === 'fal-ai/trellis-2' ? TRELLIS_USD[String({...INPUT[j.model], ...(j.input || {})}.resolution)]
  : j.model === 'tripo3d/p2/image-to-3d' ? 1.10
  // Hunyuan3D 2.1: fal's page gives no figure; its 2.0 page says $0.16 white mesh, textured 3x.
  : j.model === 'fal-ai/hunyuan3d-v21' ? 0.48
  // Hunyuan 3D v3.6 (fal page 2026-12): $1.40 textured from one image.
  : j.model === 'hunyuan-3d/v3.6/image-to-3d' ? 1.40
  // FLUX.1 [dev] text to image (fal page 2026-12): $0.025 a megapixel, rounded up; square_hd is 1 MP.
  : j.model === 'fal-ai/flux/dev' ? 0.025 : undefined;
const INPUT = {
  'fal-ai/trellis-2': {resolution: '1024', texture_size: '2048', decimation_target: 60000},
  'tripo3d/p2/image-to-3d': {texture: true, pbr: true, texture_quality: 'standard', face_limit: 25000},
  'fal-ai/hunyuan3d-v21': {textured_mesh: true},
  'fal-ai/flux/dev': {image_size: 'square_hd', num_inference_steps: 28, guidance_scale: 3.5, num_images: 1, output_format: 'jpeg', enable_safety_checker: true},
  'hunyuan-3d/v3.6/image-to-3d': {generate_type: 'Normal', enable_pbr: true, face_count: 60000, texture_resolution: '2k'},
};
const IMAGE_FIELD = {'fal-ai/hunyuan3d-v21': 'input_image_url'};
const cost = req.jobs.reduce((s, j) => s + (price(j) ?? Infinity), 0);
console.log(`jobs ${req.jobs.length}, list price $${cost.toFixed(2)}, cap $${req.max_usd}`);
if (!(cost <= req.max_usd)) { console.error('over the cap; nothing made'); process.exit(2); }
const key = process.env.FAL_KEY;
if (!key) { console.error('FAL_KEY is not set'); process.exit(2); }
fs.mkdirSync(out, {recursive: true});
const H = {Authorization: `Key ${key}`, 'Content-Type': 'application/json'};
const receipt = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run(job) {
  const body = {...INPUT[job.model], ...(job.input || {})};
  if (job.prompt) body.prompt = job.prompt;
  else {
    const img = fs.readFileSync(path.join(dir, job.image));
    body[IMAGE_FIELD[job.model] || 'image_url'] = (job.image.endsWith('.png') ? 'data:image/png;base64,' : 'data:image/jpeg;base64,') + img.toString('base64');
  }
  const t0 = Date.now();
  const sub = await (await fetch(`https://queue.fal.run/${job.model}`, {method: 'POST', headers: H, body: JSON.stringify(body)})).json();
  if (!sub.request_id) throw Error(`${job.name}: submit failed ${JSON.stringify(sub).slice(0, 400)}`);
  for (;;) {
    await sleep(5000);
    const st = await (await fetch(sub.status_url, {headers: H})).json();
    if (st.status === 'COMPLETED') break;
    if (Date.now() - t0 > 15 * 60e3) throw Error(`${job.name}: timed out`);
  }
  const res = await (await fetch(sub.response_url, {headers: H})).json();
  if (job.prompt) {
    const im = res.images?.[0];
    if (!im?.url) throw Error(`${job.name}: no image in ${JSON.stringify(res).slice(0, 400)}`);
    if (res.has_nsfw_concepts?.[0]) throw Error(`${job.name}: blanked by the safety checker`);
    const b = Buffer.from(await (await fetch(im.url)).arrayBuffer());
    fs.writeFileSync(path.join(out, job.name + '.jpg'), b);
    receipt.push({name: job.name, model: job.model, request_id: sub.request_id, seed: body.seed, prompt: job.prompt, seconds: Math.round((Date.now() - t0) / 1000), bytes: b.length, list_usd: price(job)});
    console.log(`${job.name}: picture ${b.length} bytes`);
    return;
  }
  const file = res.model_glb || res.model_mesh || res.model_urls?.glb;
  if (!file?.url) throw Error(`${job.name}: no model in ${JSON.stringify(res).slice(0, 400)}`);
  const glb = Buffer.from(await (await fetch(file.url)).arrayBuffer());
  fs.writeFileSync(path.join(out, job.name + '.glb'), glb);
  if (res.rendered_image?.url) fs.writeFileSync(path.join(out, job.name + '-preview.webp'), Buffer.from(await (await fetch(res.rendered_image.url)).arrayBuffer()));
  receipt.push({name: job.name, model: job.model, request_id: sub.request_id, seconds: Math.round((Date.now() - t0) / 1000), bytes: glb.length, list_usd: price(job)});
  console.log(`${job.name}: ${glb.length} bytes in ${Math.round((Date.now() - t0) / 1000)} s`);
}
// At most 8 requests in flight (a prompts file can hold dozens).
const results = new Array(req.jobs.length);
let next = 0;
await Promise.all(Array.from({length: Math.min(8, req.jobs.length)}, async () => {
  while (next < req.jobs.length) { const i = next++; results[i] = await run(req.jobs[i]).then(() => ({status: 'fulfilled'}), (reason) => ({status: 'rejected', reason})); }
}));
results.forEach((r, i) => { if (r.status === 'rejected') { console.error(String(r.reason)); receipt.push({name: req.jobs[i].name, error: String(r.reason).slice(0, 300)}); } });
fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
