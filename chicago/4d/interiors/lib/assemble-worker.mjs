// T-4066: the module worker that assembles an interior off the main thread. It speaks the
// street renderer's job protocol (renderers/web/js/jobs/worker.js): { id, kind, payload } in,
// { id, result } or { id, error } out, and every array of the result goes home by transfer,
// so nothing is copied on the way back. It imports nothing but assemble.mjs, which imports
// no bare specifier, so it needs no import map. In node (the tests) it runs as a
// worker_threads worker and answers on its parent port.

import { assembleInterior, transferablesOf } from './assemble.mjs';

export const KERNELS = { assembleInterior };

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
  answer({ id, result }, [...transferablesOf(result)]);
}

if (port) port.on('message', onJob);
else if (typeof self !== 'undefined') self.onmessage = ({ data }) => onJob(data);
