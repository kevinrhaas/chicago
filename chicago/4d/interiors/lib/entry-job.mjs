// T-4068: preparing a building's entry off the main thread, and on it when it must.
//
// assemble-job.mjs's rule: it DEGRADES TO THE MAIN THREAD, NEVER TO A MISSING INTERIOR. With no
// Worker (node, a tool harness), with `?jobs=0` (the job pool's kill switch), or once the worker
// has failed, door.mjs prepareEntry runs here and answers the same. A payload goes to the worker
// by copy, so a job the worker drops is run again here rather than lost. One worker, started on
// the first job: entries are prepared one door at a time (one live, one prefetched).
// `entryJobState` is what the page found, and how many ran where.

import { prepareEntry } from './door.mjs';
import { clothPatterns } from './cloth-patterns.mjs';

export const entryJobState = { mode: 'not started', reason: '', ran: { worker: 0, sync: 0 }, rested: 0, failed: [] };

let worker = null;          // null: not started; false: the main thread; else a Worker
let nextId = 1;
const pending = new Map();

// T-4009: a memory-saving device ends the worker once it has had nothing to do this long (an
// idle engine never frees what its last jobs left), and the next door starts it again. Unset: kept.
let restAfterMs = Infinity;
let restTimer = 0;
export function restEntryWorker(ms) {
  if (ms > 0) restAfterMs = ms;
}
function restWhenIdle() {
  clearTimeout(restTimer);
  if (!Number.isFinite(restAfterMs) || !worker || pending.size) return;
  restTimer = setTimeout(() => {
    if (!worker || pending.size) return;
    worker.terminate?.();
    worker = null;
    entryJobState.rested++;
  }, restAfterMs);
}

function killSwitch() {
  try { return new URLSearchParams(globalThis.location?.search ?? '').get('jobs') === '0'; } catch { return false; }
}
function synchronous(reason) {
  worker = false;
  entryJobState.mode = 'main thread';
  entryJobState.reason = reason;
}
const RUN = { prepareEntry, clothPatterns: ({ size }) => clothPatterns(size) };
function runSync(payload, kind = 'prepareEntry') {
  entryJobState.ran.sync++;
  return RUN[kind](payload);
}
function fail(reason) {
  if (worker) worker.terminate?.();
  synchronous(reason);
  entryJobState.failed.push(reason);
  const jobs = [...pending.values()];
  pending.clear();
  for (const job of jobs) {
    try { job.resolve(runSync(job.payload, job.kind)); } catch (err) { job.reject(err); }
  }
}

/**
 * Use `w` as the entry worker (a Worker running entry-worker.mjs, or anything with its
 * postMessage / onmessage / onerror / terminate); null or false puts the jobs on the main thread.
 */
export function useEntryWorker(w, reason = 'no worker given') {
  if (worker) worker.terminate?.();
  pending.clear();
  if (!w) { synchronous(reason); return; }
  worker = w;
  entryJobState.mode = 'worker';
  entryJobState.reason = '';
  w.onmessage = ({ data: { id, result, error } }) => {
    const job = pending.get(id);
    if (!job) return;
    pending.delete(id);
    restWhenIdle();
    if (error) job.reject(new Error(error));
    else { entryJobState.ran.worker++; job.resolve(result); }
  };
  w.onerror = (event) => {
    event?.preventDefault?.();
    fail(`the entry worker failed: ${event?.message || 'did not start'}`);
  };
}

function start() {
  if (worker !== null) return worker;
  if (typeof Worker === 'undefined') { synchronous('no Worker here'); return worker; }
  if (killSwitch()) { synchronous('?jobs=0'); return worker; }
  try {
    useEntryWorker(new Worker(new URL('./entry-worker.mjs', import.meta.url), { type: 'module', name: 'chicago4d-entries' }));
  } catch (err) {
    synchronous(`the entry worker would not start: ${err?.message ?? err}`);
  }
  return worker;
}

/** Run one job of the entry worker's (`kind`, KERNELS in entry-worker.mjs) there, or here when there is none. */
function offThread(kind, payload) {
  const w = start();
  if (!w) return new Promise((resolve) => resolve(runSync(payload, kind)));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, payload, kind });
    try {
      w.postMessage({ id, kind, payload });
    } catch {
      pending.delete(id);
      try { resolve(runSync(payload, kind)); } catch (e) { reject(e); }
    }
  });
}

/** Prepare one entry (door.mjs prepareEntry's payload) on the worker, or here when there is none. */
export function prepareOffThread(payload) {
  return offThread('prepareEntry', payload);
}

/** T-4581: the cloth's pattern array (cloth-patterns.mjs clothPatterns) at `size` texels, drawn off the main thread. */
export function clothOffThread(size) {
  return offThread('clothPatterns', { size });
}
