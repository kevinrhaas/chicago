// T-4066: assembling an interior off the main thread, and on it when it must.
//
// The same rule as the street renderer's job pool (renderers/web/js/jobs/pool.js): it
// DEGRADES TO THE MAIN THREAD, NEVER TO A MISSING INTERIOR. With no Worker (node, a tool
// harness), with `?jobs=0` (the pool's kill switch, so one switch reads the before for
// both), or once the worker has failed, the same kernel runs here and answers with the
// same bytes. A plan goes to the worker by copy, never by transfer, so a job the worker
// drops is simply run again here rather than lost.
//
// One worker, started on the first job: an interior is assembled when a visitor nears a
// door (one live and one prefetched, T-4056's proposal), not by the hundred, so a pool of
// them would be memory spent for nothing. `assemblyState` is what the page found.

import { assembleInterior } from './assemble.mjs';

export const assemblyState = { mode: 'not started', reason: '', ran: { worker: 0, sync: 0 }, failed: [] };

let worker = null;          // null: not started; false: the main thread; else a Worker
let nextId = 1;
const pending = new Map();

function killSwitch() {
  try { return new URLSearchParams(globalThis.location?.search ?? '').get('jobs') === '0'; } catch { return false; }
}

function synchronous(reason) {
  worker = false;
  assemblyState.mode = 'main thread';
  assemblyState.reason = reason;
}

function runSync(payload) {
  assemblyState.ran.sync++;
  return assembleInterior(payload);
}

/** Stop using the worker; every job still on it is run here instead. */
function fail(reason) {
  if (worker) worker.terminate?.();
  synchronous(reason);
  assemblyState.failed.push(reason);
  const jobs = [...pending.values()];
  pending.clear();
  for (const job of jobs) {
    try { job.resolve(runSync(job.payload)); } catch (err) { job.reject(err); }
  }
}

/**
 * Use `w` as the assembly worker: a Worker running assemble-worker.mjs, or anything with
 * its postMessage / onmessage / onerror / terminate (the tests wrap a node worker thread).
 * `null` (or false) puts assembly on the main thread. Without a call, the first job starts
 * a module worker if this page has Worker.
 */
export function useAssemblyWorker(w, reason = 'no worker given') {
  if (worker) worker.terminate?.();
  pending.clear();
  if (!w) { synchronous(reason); return; }
  worker = w;
  assemblyState.mode = 'worker';
  assemblyState.reason = '';
  w.onmessage = ({ data: { id, result, error } }) => {
    const job = pending.get(id);
    if (!job) return;
    pending.delete(id);
    if (error) job.reject(new Error(error));
    else { assemblyState.ran.worker++; job.resolve(result); }
  };
  // a module worker that cannot load (no module workers, a 404) reports here
  w.onerror = (event) => {
    event?.preventDefault?.();
    fail(`the assembly worker failed: ${event?.message || 'did not start'}`);
  };
}

function start() {
  if (worker !== null) return worker;
  if (typeof Worker === 'undefined') { synchronous('no Worker here'); return worker; }
  if (killSwitch()) { synchronous('?jobs=0'); return worker; }
  try {
    useAssemblyWorker(new Worker(new URL('./assemble-worker.mjs', import.meta.url), { type: 'module', name: 'chicago4d-interiors' }));
  } catch (err) {
    synchronous(`the assembly worker would not start: ${err?.message ?? err}`);
  }
  return worker;
}

/**
 * Assemble one interior (assemble.mjs `assembleInterior`'s payload) on the worker, or here
 * when there is none. Resolves with the kernel's result, its arrays owned by the caller.
 */
export function assembleOffThread(payload) {
  const w = start();
  if (!w) return new Promise((resolve) => resolve(runSync(payload)));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, payload });
    try {
      w.postMessage({ id, kind: 'assembleInterior', payload });
    } catch (err) {
      pending.delete(id);
      // a payload the worker cannot be sent is still assembled
      try { resolve(runSync(payload)); } catch (e) { reject(e); }
    }
  });
}
