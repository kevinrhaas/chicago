// SPDX-License-Identifier: GPL-3.0-or-later
/** Nearby face pages, shared by every wearer. The crowd sheet always remains available.
 *
 * A limited device (every phone, a memory-saving or weak computer) keeps ONE page: loading and
 * decoded pages share the same slot, so walking through a crowd cannot queue an unbounded
 * collection of images or re-upload an evicted texture through an old material. The renderer
 * submits only visible heads; the nearest page wins with a little hysteresis.
 *
 * T-4292 (H06): a capable computer keeps up to FOUR pages under one byte cap that counts the
 * resident, pending and transition bytes together, so four people from four pages stand sharp
 * at once and swapping which of them is nearest uploads nothing again. One page's worth of the
 * cap is a transition reserve: the next page loads while the page it replaces still draws, and
 * the replaced page is let go only once the new one has arrived. A caller that says a person is
 * talking (`demand(page, d, { speaking: true })`) ranks them ahead of a nearer silent one; the
 * wearers in human-skin.js do not say so yet (a follow-up: that file is a pinned library
 * input). Pages just beyond the sharp range are prefetched into spare room, and the same page
 * asked for by two libraries is one request (its address is the key).
 * The device profile picks the capable path (main.js calls `setPhotoFaceCapacity` below); the
 * limited one is exactly the single page above.
 *
 * The seam lives here, not in human-skin.js: human-skin.js is a pinned input of the photo-face
 * review libraries (tools/photo_face_library.py), so its one cache is reached through the module
 * registry below. Every cache built here follows `setPhotoFaceCapacity` and the canvases named to
 * `watchPhotoContext`, and a THREE texture needs no hooks of its own to survive a lost context.
 */
export const PHOTO_FACE_BUDGET = Object.freeze({ faces: 512, crowdBytes: 5_600_000,
  pageBytes: 5_600_000, pageEdge: 1024, nearM: 6, residentPages: 1 });

/** T-4292: the capable computer's cache. 4 resident pages + 1 in transition, 28 MB in all. */
export const PHOTO_FACE_CACHE = Object.freeze({ pages: 4, transitionPages: 1, bytes: 28_000_000,
  prefetchM: 9, speakerWeight: .25, residentWeight: .85, retryMs: 30_000 });

const LIMITED = Object.freeze({ capable: false, pages: PHOTO_FACE_BUDGET.residentPages, transitionPages: 0,
  bytes: PHOTO_FACE_BUDGET.pageBytes, nearM: PHOTO_FACE_BUDGET.nearM });
const CAPABLE = Object.freeze({ capable: true, pages: PHOTO_FACE_CACHE.pages, transitionPages: PHOTO_FACE_CACHE.transitionPages,
  bytes: PHOTO_FACE_CACHE.bytes, nearM: PHOTO_FACE_CACHE.prefetchM });

/** One key per page however a library spelled its address (a fragment names no other bytes). */
export function photoPageKey(url) {
  if (typeof url !== 'string' || !url) return null;
  try { const u = new URL(url); u.hash = ''; return u.href; } catch { return url.split('#')[0] || null; }
}

/** A page's texture survives a lost context while it still holds its decoded image. */
const keepsImage = texture => !!texture?.image;
/** Mark a surviving texture to be uploaded again (THREE's `needsUpdate` bumps its version). */
const reupload = texture => { if (texture && typeof texture === 'object') texture.needsUpdate = true; };

/** Every live cache, so main.js can size them and hand them its canvas without reaching into a wearer. */
const caches = new Set();
let capableDefault = false;
const watched = new WeakSet();

/**
 * T-4292: four nearby face pages on a capable computer, one everywhere else. main.js decides from
 * the device profile it already has; there is no setting of its own. A cache built later starts
 * on the same choice. Returns how many live caches were sized.
 */
export function setPhotoFaceCapacity({ capable = false } = {}) {
  capableDefault = !!capable;
  for (const cache of caches) cache.setCapacity({ capable: capableDefault });
  return caches.size;
}

/** T-4292: a lost drawing context keeps every page; its return re-uploads them (or re-fetches). */
export function watchPhotoContext(canvas) {
  if (!canvas?.addEventListener || watched.has(canvas)) return false;
  watched.add(canvas);
  canvas.addEventListener('webglcontextlost', () => { for (const cache of caches) cache.contextLost(); });
  canvas.addEventListener('webglcontextrestored', () => { for (const cache of caches) cache.contextRestored(); });
  return true;
}

export class PhotoFacePages {
  constructor({ load, dispose, schedule = fn => setTimeout(fn, 0), now = () => Date.now(),
    alive = keepsImage, revive = reupload, capable = capableDefault }) {
    this.load = load; this.release = dispose; this.schedule = schedule; this.now = now;
    this.alive = alive; this.revive = revive;
    this.requests = new Map(); this.retry = new Map();
    this.resident = new Map();          // key -> { page, texture, seen }
    this.pending = null;                // { key, page, promise }: one decode at a time on every device
    this.wanted = [];                   // pages in priority order, at most `limits.pages`
    this.ranks = new Map();             // key -> score at the last flush
    this.flushes = 0; this.generation = 0;
    this.admitted = new Set();          // keys uploaded since the last context restore
    this.counts = { uploads: 0, repeatUploads: 0, evictions: 0, failures: 0, restores: 0 };
    this.scheduled = false; this.closed = false; this.lost = false;
    this.limits = capable ? CAPABLE : LIMITED;
    caches.add(this);
  }
  /** The single page or the capable cache; shrinking lets go of the extra pages at once. */
  setCapacity({ capable = false } = {}) {
    const next = capable ? CAPABLE : LIMITED;
    if (next === this.limits || this.closed) return this.stats();
    this.limits = next;
    this.wanted = this.wanted.slice(0, next.pages);
    this.trim();
    this.pump();
    return this.stats();
  }
  /** The page the single-page path names (stats().page): the best wanted resident. */
  get current() {
    const top = this.wanted.find(p => this.resident.has(photoPageKey(p.url)));
    const key = top ? photoPageKey(top.url) : this.resident.keys().next().value;
    return key ? this.resident.get(key) : null;
  }
  demand(page, distance, { speaking = false } = {}) {
    const L = this.limits;
    if (this.closed || !page?.url || !Number.isFinite(distance) || distance < 0 || distance > L.nearM
        || !(page.bytes > 0 && page.bytes <= PHOTO_FACE_BUDGET.pageBytes)) return;
    const key = photoPageKey(page.url);
    // A capable cache weighs a talking person ahead of a nearer silent one; prefetch ranks last.
    const weighted = L.capable ? distance * (speaking ? PHOTO_FACE_CACHE.speakerWeight : 1)
      + (distance > PHOTO_FACE_BUDGET.nearM ? 1000 : 0) : distance;
    const previous = this.requests.get(key);
    if (!previous || weighted < previous.distance) this.requests.set(key, { page, distance: weighted, key });
    if (this.schedule && !this.scheduled) {
      this.scheduled = true;
      this.schedule(() => { this.scheduled = false; this.flush(); });
    }
  }
  flush() {
    if (this.closed) return;
    const requests = [...this.requests.values()]; this.requests.clear();
    this.flushes++;
    const weight = this.limits.capable ? PHOTO_FACE_CACHE.residentWeight : .85;
    for (const r of requests) r.score = r.distance * (this.resident.has(r.key) ? weight : 1);
    requests.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));
    this.ranks = new Map(requests.map(r => [r.key, r.score]));
    this.wanted = requests.slice(0, this.limits.pages).map(r => r.page);
    for (const r of requests) { const held = this.resident.get(r.key); if (held) held.seen = this.flushes; }
    this.pump();
  }
  /** Lowest priority first: not wanted now, then least recently seen, then farthest. */
  victims({ unwantedOnly = false } = {}) {
    const wanted = new Set(this.wanted.map(p => photoPageKey(p.url)));
    const rank = key => this.ranks.get(key) ?? Number.MAX_VALUE;
    return [...this.resident.entries()]
      .filter(([key]) => !unwantedOnly || !wanted.has(key))
      .sort(([ka, a], [kb, b]) => (wanted.has(ka) - wanted.has(kb)) || (a.seen - b.seen)
        || (rank(kb) - rank(ka)) || ka.localeCompare(kb));
  }
  evict(key) {
    const held = this.resident.get(key);
    if (!held) return;
    this.resident.delete(key); this.counts.evictions++; this.generation++;
    this.release(held.texture);
  }
  residentBytes() { let n = 0; for (const r of this.resident.values()) n += r.page.bytes; return n; }
  /** Bring the resident pages within the steady limits (they keep no transition room). */
  trim() {
    const L = this.limits;
    for (const [key] of this.victims()) {
      if (this.resident.size <= L.pages && this.residentBytes() <= L.bytes) break;
      this.evict(key);
    }
  }
  pump() {
    if (this.closed || this.pending) return;
    const L = this.limits;
    const page = this.wanted.find(p => {
      const key = photoPageKey(p.url);
      return !this.resident.has(key) && (this.retry.get(key) ?? 0) <= this.now();
    });
    if (!page) return;
    const key = photoPageKey(page.url);
    // Room for the incoming page: resident + pending entries and bytes, together. Only a page
    // nobody wants now is let go to make it. The limited path has no transition room, so its
    // one page goes before the next is fetched, exactly as before.
    const entries = L.pages + L.transitionPages;
    const fits = () => this.resident.size + 1 <= entries && this.residentBytes() + page.bytes <= L.bytes;
    for (const [victim] of this.victims({ unwantedOnly: true })) {
      if (fits()) break;
      this.evict(victim);
    }
    if (!fits()) return;
    const task = this.pending = { key, page, promise: null };
    task.promise = Promise.resolve().then(() => this.load(page)).then(texture => {
      this.pending = null;
      const wanted = this.wanted.some(p => photoPageKey(p.url) === key);
      if (this.closed || !wanted || this.resident.has(key)) this.release(texture);
      else this.admit(key, page, texture);
      this.pump();
    }, () => {
      this.pending = null; this.counts.failures++;
      this.retry.set(key, this.now() + PHOTO_FACE_CACHE.retryMs);
      this.pump();
    });
  }
  admit(key, page, texture) {
    if (this.admitted.has(key)) this.counts.repeatUploads++;
    this.admitted.add(key); this.counts.uploads++; this.generation++;
    this.resident.set(key, { page, texture, seen: this.flushes });
    this.retry.delete(key);
    this.trim();   // the transition is over: the page it replaced goes now
  }
  get(url) { return this.resident.get(photoPageKey(url))?.texture ?? null; }
  async ready() { while (this.pending) await this.pending.promise; }
  /** The drawing context was lost: every page is kept, and uploads wait for its return. */
  contextLost() { this.lost = true; }
  /**
   * The context is back and the renderer uploads what it draws again. A page whose image did
   * not survive is let go, and the next frame that needs it asks for it again; every other page
   * is marked to upload once more. Repeat uploads are counted afresh from here.
   */
  contextRestored() {
    if (this.closed) return;
    this.lost = false; this.counts.restores++; this.admitted.clear();
    for (const [key, held] of [...this.resident]) {
      if (this.alive(held.texture)) { this.revive(held.texture); this.admitted.add(key); }
      else this.evict(key);
    }
    this.generation++;
    this.pump();
  }
  stats() {
    const current = this.current;
    return { residentPages: this.resident.size, pendingPages: this.pending ? 1 : 0,
      residentBytes: this.residentBytes(), pendingBytes: this.pending?.page.bytes ?? 0,
      pageLimit: this.limits.pages, transitionPages: this.limits.transitionPages,
      byteLimit: this.limits.bytes, capable: this.limits.capable, lost: this.lost,
      page: current?.page.url ?? null, pages: [...this.resident.values()].map(r => r.page.url),
      generation: this.generation, ...this.counts };
  }
  dispose() {
    caches.delete(this);
    this.closed = true; this.wanted = []; this.requests.clear(); this.retry.clear();
    for (const held of this.resident.values()) this.release(held.texture);
    this.resident.clear();
  }
}
