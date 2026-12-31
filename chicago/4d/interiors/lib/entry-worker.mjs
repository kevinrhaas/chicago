// T-4068: the module worker that prepares a building's entry off the main thread (door.mjs
// prepareEntry: plan, walk, mesh and stoop), so a visitor nearing a door never waits on it and
// the crossing draws no frame heavier for it. It speaks the street renderer's job protocol, as
// assemble-worker.mjs does: { id, kind, payload } in, { id, result } or { id, error } out, every
// array of the result sent home by transfer. It imports nothing with a bare specifier.

import { prepareEntry, transferablesOf, contextFrame } from './door.mjs';
import * as LI from './light.mjs';
import * as DL from './daylight.mjs';
import { clothPatterns } from './cloth-patterns.mjs';

// Compute the first hour alongside the walk and mesh. The synchronous
// fallback in entry-job.mjs calls door.mjs directly and stays sliced.
function prepareWithLight(payload) {
  const result = prepareEntry(payload);
  if (!result.ok || !payload.lighting) return result;
  const { lamps, day } = payload.lighting;
  const { plan, mesh } = result;
  const panes = mesh.daylight?.panes ?? [];
  const finishes = LI.finishesOf(payload.library);
  const bake = LI.createLightBake({ plan, panes, kit: lamps, finishes });
  bake.step();
  result.transfer = bake.transferData();
  if (day) {
    const { d, sig } = day;
    const keyPlan = LI.toPlanDir(contextFrame(payload.building), d.keyDir);
    const patches = d.sunK > 0 && mesh.daylight ? DL.sunPatches(mesh.daylight, keyPlan.map(v => -v)) : [];
    const value = LI.drain(LI.relighting(bake, plan, { daylight: { ...d, keyPlan }, patches, finishes, panes }));
    value.sh = null;   // already packed into the two textures
    result.initialLight = { sig, d, value, buffers: DL.patchBuffers(patches) };
  }
  return result;
}

// T-4581: the cloth's pattern array, drawn once a page (about half a second at full size)
export const KERNELS = { prepareEntry: prepareWithLight, clothPatterns: ({ size }) => clothPatterns(size) };

const port = typeof self !== 'undefined' && typeof self.postMessage === 'function'
  ? null : (await import('node:worker_threads')).parentPort;

function answer(message, transfer) {
  if (port) port.postMessage(message, transfer);
  else self.postMessage(message, transfer);
}

async function onJob({ id, kind, payload }) {
  let result;
  try {
    const kernel = KERNELS[kind];
    if (!kernel) throw new Error(`no job named ${kind}`);
    result = await kernel(payload);
  } catch (err) {
    answer({ id, error: String(err?.message ?? err) }, []);
    return;
  }
  try {
    answer({ id, result }, [...transferablesOf(result)]);
  } catch (err) {
    answer({ id, error: `the entry could not be sent home: ${err?.message ?? err}` }, []);
  }
}

if (port) port.on('message', onJob);
else if (typeof self !== 'undefined') self.onmessage = ({ data }) => onJob(data);
