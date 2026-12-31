/**
 * The job pool: procedural geometry built on worker threads (T-2599, the first piece
 * of T-2556).
 *
 * Every layer of the town used to be built on the main thread, so a phone with six
 * to eight cores spent one of them building and the frame waited on it. This is a
 * small pool of module workers, sized `min(hardwareConcurrency − 1, 4)` and started
 * on the first job, with a promise per job. A job is a named kernel from kernels.js:
 * typed arrays and numbers in, typed arrays out, and the result's arrays come back by
 * TRANSFER, so the way home copies nothing. What a caller sends is its own business —
 * spatial-batch.js copies its inputs and transfers the copies, because the geometry
 * it reads may share a buffer with another one.
 *
 * **It degrades to the main thread, never to a missing layer.** With no `Worker`
 * (a tool harness in node), with `?jobs=0` (the kill switch, and the way to read the
 * before), or once a worker has failed to start, `runJob` runs the same kernel
 * synchronously and resolves with the same arrays. A job a failing worker drops is
 * REJECTED rather than re-run here, because its inputs went over by transfer; the
 * caller still holds its own source and re-runs from that (spatial-batch.js does).
 *
 * `jobsState` is what the page found, for `__chicago4d.jobs`.
 */
import { KERNELS } from './kernels.js';

export const jobsState = { mode: 'not started', reason: '', workers: 0,
  ran: { worker: 0, sync: 0 }, rested: 0, failed: [] };

let pool = null;
/**
 * T-4132 (Bill Tyre's PC, 2026-12-10): how many workers the pool may start, set by main.js
 * before the first job on a memory-saving device. Each worker is a whole script engine of
 * its own inside the tab, so a tab with little room (a 32-bit browser's renderer, a Chrome
 * that allows scripts about 1 GB) starts fewer. Unset: one fewer than the cores, at most 4.
 */
let workerLimit = Infinity;
export function limitJobWorkers(n) {
  if (Number.isFinite(n) && n >= 1) workerLimit = Math.floor(n);
}
/**
 * T-4009: how long a worker with nothing to do is kept, set by main.js on a memory-saving
 * device. A script engine frees what its last jobs left only while more jobs come, so an idle
 * worker sits on it for the visit (measured in Safari's engine, 1871 on a phone: about 200 MB
 * over four idle workers). Past this it is ended, and the next job starts it again. A worker
 * holding ground (`holdOnWorker`) is kept. Unset: every worker is kept.
 */
let restAfterMs = Infinity;
export function restJobWorkers(ms) {
  if (ms > 0) restAfterMs = ms;
}
function restWhenIdle(slot) {
  if (slot.timer) { clearTimeout(slot.timer); slot.timer = 0; }
  if (!Number.isFinite(restAfterMs) || !slot.worker || slot.pending.size || slot.held.size) return;
  slot.timer = setTimeout(() => {
    slot.timer = 0;
    if (!slot.worker || slot.pending.size || slot.held.size) return;
    slot.worker.terminate();
    slot.worker = null;
    jobsState.rested++;
  }, restAfterMs);
}
let nextId = 1;

function killSwitch() {
  try { return new URLSearchParams(globalThis.location?.search ?? '').get('jobs') === '0'; } catch { return false; }
}

function synchronous(reason) {
  pool = false;
  jobsState.mode = 'main thread';
  jobsState.reason = reason;
  jobsState.workers = 0;
}

/** Stop using workers; every job still pending on one is rejected. */
function fail(reason) {
  const pending = pool ? pool.workers.flatMap((w) => [...w.pending.values()]) : [];
  if (pool) endAll();
  synchronous(reason);
  jobsState.failed.push(reason);
  for (const job of pending) job.reject(new Error(reason));
}

// A completed jump will never ask the workers holding this town's
// ground for another job. Do not wait for their idle timers in a cached tab.
export function retireJobWorkers() {
  if (pool) endAll();
}

function endAll() {
  for (const slot of pool.workers) { clearTimeout(slot.timer); slot.worker?.terminate(); slot.worker = null; }
}

/** Start the thread of one slot: at the pool's start, and again for a slot that was rested. */
function wake(slot) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module', name: `chicago4d-jobs-${slot.index}` });
  slot.worker = worker;
  worker.onmessage = ({ data: { id, result, error } }) => {
    const job = slot.pending.get(id);
    if (!job) return;
    slot.pending.delete(id);
    restWhenIdle(slot);
    if (error) job.reject(new Error(error));
    else { jobsState.ran.worker++; job.resolve(result); }
  };
  // A module worker that cannot load (no module workers, a 404) reports here.
  worker.onerror = (event) => {
    event.preventDefault?.();
    fail(`worker ${slot.index} failed: ${event.message || 'did not start'}`);
  };
}

function start() {
  if (pool !== null) return pool;
  if (typeof Worker === 'undefined') { synchronous('no Worker here'); return pool; }
  if (killSwitch()) { synchronous('?jobs=0'); return pool; }
  const cores = Number(globalThis.navigator?.hardwareConcurrency) || 2;
  const size = Math.max(1, Math.min(cores - 1, 4, workerLimit));
  try {
    pool = { workers: [] };
    for (let index = 0; index < size; index++) {
      const slot = { index, worker: null, pending: new Map(), held: new Set(), timer: 0 };
      pool.workers.push(slot);
      wake(slot);
    }
  } catch (err) {
    if (pool) endAll();
    synchronous(`workers would not start: ${err?.message ?? err}`);
    return pool;
  }
  jobsState.mode = 'workers';
  jobsState.workers = size;
  return pool;
}

function runSync(kind, payload) {
  const kernel = KERNELS[kind];
  if (!kernel) throw new Error(`no job named ${kind}`);
  jobsState.ran.sync++;
  return kernel(payload);
}

/**
 * Run the kernel `kind` on `payload`, on the least-busy worker.
 * @param {string} kind a key of kernels.js `KERNELS`
 * @param {object} payload the kernel's argument; typed arrays and plain values
 * @param {{transfer?: Transferable[], worker?: number|null}} [o] buffers to hand
 *        over rather than copy — the caller must not read them afterwards — and
 *        the worker a `holdOnWorker` named, for a job that reads what it holds
 * @returns {Promise<object>} the kernel's result
 */
export function runJob(kind, payload, { transfer = [], worker = null } = {}) {
  const p = start();
  if (!p) return new Promise((resolve) => resolve(runSync(kind, payload)));
  const slot = (worker !== null && p.workers[worker])
    || p.workers.reduce((a, b) => (b.pending.size < a.pending.size ? b : a));
  return post(slot, kind, payload, transfer);
}

function post(slot, kind, payload, transfer = []) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    slot.pending.set(id, { resolve, reject });
    if (kind === 'dropGround') slot.held.delete(payload.key);
    try {
      if (!slot.worker) wake(slot);
      slot.worker.postMessage({ id, kind, payload }, transfer);
    } catch (err) {
      slot.pending.delete(id);
      reject(err);
    }
  });
}

/**
 * Run the kernel `kind` on ONE worker, for a kernel that keeps what it is sent
 * (zone-kernel.js `holdGround`, T-2695); the jobs that read it are then sent to
 * the same worker with `runJob`'s `worker` option. One worker and not every one,
 * because what is held is megabytes and every copy is a phone's memory. It is
 * the LAST worker, which the least-busy choice reaches last, so the pool's other
 * jobs go round it while it is answering. A worker takes its messages in order,
 * so a job sent after this finds it held. The payload is copied, never
 * transferred: the caller keeps reading it. On the main thread it runs here.
 * @returns {number|null} the worker, for `runJob`; null on the main thread
 */
export function holdOnWorker(kind, payload) {
  const p = start();
  if (!p) { runSync(kind, payload); return null; }
  const at = p.workers.length - 1;
  p.workers[at].held.add(payload.key);
  post(p.workers[at], kind, payload).catch(() => {});
  return at;
}

/** Whether jobs are going to workers — false before the first job, too. */
export function jobsOnWorkers() {
  return Boolean(start());
}
