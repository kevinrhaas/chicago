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
 * In a dense crowd (the 1871 fire route, where nearly every page of a library has someone within
 * nine metres) the capable cache churned: 112 uploads in three minutes on a Mac, 91 of them pages
 * it had already held. In the model of that walk (tools/test_photo_face_crowd.mjs) most came from
 * prefetch: with fewer than four pages drawn sharp, the spare slot went to whichever page had
 * someone 6-9 m away, that changed with every step, and each change uploaded a page and let the
 * last one go. The rest came from the ranking: a wearer stepping out to 6.1 m dropped their page
 * behind every newcomer, a head out of view for a few frames made its page the first to go, and
 * the fourth and fifth nearest pages traded places. So, on the capable cache only (`hold` below):
 *  - a prefetch fills free room only; it never costs a page that is here;
 *  - a page drawn sharp keeps its slot until a newcomer is `holdMarginM` nearer (after the
 *    resident weight), and a wearer up to `edgeM` past the sharp range keeps their page's rank;
 *  - a page drawn sharp within the last `graceMs` keeps that rank while its wearers are out of view.
 * A page nobody has drawn sharp for longer than that is let go as before, so walking on still
 * brings the next faces in at once. The limited device's one page is unchanged.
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
  prefetchM: 9, speakerWeight: .25, residentWeight: .85, retryMs: 30_000,
  // Dense-crowd hold (capable cache only, see the header): the margin a newcomer must win by, how far
  // past the sharp range a wearer keeps their page's rank, how long a page drawn sharp keeps it.
  holdMarginM: .75, edgeM: 1, graceMs: 500 });
/** Prefetch (beyond the sharp range) ranks this far behind every sharp face. */
const TIER = 1000;

/**
 * T-4292: a face changing pictures (its crowd sheet and its sharp page, or one page for another)
 * fades over `seconds` instead of popping, on the capable cache only (human-skin.js compiles the
 * second picture into the skin only there: phones keep their samplers and their one page).
 *
 * `state` is kept per skin material, as human-skin.js keeps every other face uniform: a material
 * is one look, and a look's wearers near each other share their face. The first draw of a frame
 * (opaque draws go nearest first) chooses the picture; later draws of that material in the same
 * frame take its fade, so two wearers either side of the sharp range cannot restart it every draw.
 * A picture let go mid-fade (its image released) ends the fade at once: a released page is never
 * bound again. Returns { picture, at, from, fromAt, mix }: draw `from` under `picture` at `mix`
 * (1, or no `from`, is `picture` alone).
 */
export const PHOTO_FACE_BLEND = Object.freeze({ seconds: .25 });
let stills = 0;
/**
 * T-4292: draw `paint` (it may be async) as a still: every face shows its picture outright, with no
 * fade under way (person-portrait.js paints its figure once a page arrives, and that one paint is
 * all anyone sees). Live frames drawn meanwhile snap as they did before fades.
 */
export async function photoFaceStill(paint) {
  stills++;
  try { return await paint(); } finally { stills--; }
}
export function faceBlend(state, picture, at, frame, now) {
  if (state.frame !== frame) {
    state.frame = frame;
    if (picture !== state.picture) {
      const ms = PHOTO_FACE_BLEND.seconds * 1000, m = state.from ? state.mix : 1;
      if (picture === state.from && state.from.image) {
        // Turned back mid-fade: the fade runs back from where it is, with no jump.
        [state.from, state.fromAt] = [state.picture, state.at];
        state.start = now - (1 - m) * ms;
      } else {
        // A new picture fades in over whichever of the two shows more now.
        [state.from, state.fromAt] = m < .5 && state.from?.image ? [state.from, state.fromAt]
          : state.picture?.image ? [state.picture, state.at] : [null, null];
        state.start = now;
      }
      state.picture = picture; state.at = at;
    }
  }
  if (stills > 0 || (state.from && !state.from.image)) state.from = state.fromAt = null;
  if (!state.picture?.image) state.from = state.fromAt = null;
  state.mix = state.from ? Math.min(1, Math.max(0, (now - state.start) / (PHOTO_FACE_BLEND.seconds * 1000))) : 1;
  if (state.mix >= 1) state.from = state.fromAt = null;
  return state;
}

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
      + (distance > PHOTO_FACE_BUDGET.nearM ? TIER : 0) : distance;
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
    const t = this.now();
    for (const r of requests) {
      const held = this.resident.get(r.key);
      if (!held) continue;
      held.seen = this.flushes; held.last = r.distance;
      if (r.distance < TIER) held.usedAt = t;   // drawn sharp this frame, not only prefetched
    }
    if (this.limits.capable) {
      // T-4292: a page drawn sharp holds its slot (see the header). One drawn sharp within the
      // grace whose wearers are out of view this frame stays a candidate at the rank it last had.
      for (const r of requests) r.score = this.hold(r.key, r.distance, t);
      const asked = new Set(requests.map(r => r.key));
      for (const [key, held] of this.resident) {
        if (!asked.has(key) && this.inGrace(held, t))
          requests.push({ key, page: held.page, unseen: true, score: this.hold(key, held.last, t) });
      }
    } else {
      // The limited device's one page, exactly as before: nearest wins with a little hysteresis.
      for (const r of requests) r.score = r.distance * (this.resident.has(r.key) ? .85 : 1);
    }
    requests.sort((a, b) => a.score - b.score || (!!a.unseen - !!b.unseen) || a.key.localeCompare(b.key));
    this.ranks = new Map(requests.map(r => [r.key, r.score]));
    this.wanted = requests.slice(0, this.limits.pages).map(r => r.page);
    this.pump();
  }
  /** T-4292: drawn sharp within the last `graceMs` (this frame included). */
  inGrace(held, t) { return held.usedAt != null && t - held.usedAt < PHOTO_FACE_CACHE.graceMs; }
  /**
   * T-4292: a capable cache's rank for a page, lower kept first. A newcomer ranks by its weighted
   * distance (a talker's is a quarter of it; prefetch is a TIER behind). A resident page takes the
   * resident weight, a wearer up to `edgeM` past the sharp range keeps a sharp rank, and a page
   * drawn sharp within the grace is `holdMarginM` further ahead.
   */
  hold(key, distance, t) {
    const C = PHOTO_FACE_CACHE, held = this.resident.get(key);
    if (!held) return distance;
    const d = distance >= TIER && distance - TIER <= PHOTO_FACE_BUDGET.nearM + C.edgeM ? distance - TIER : distance;
    return d * C.residentWeight - (d < TIER && this.inGrace(held, t) ? C.holdMarginM : 0);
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
    // T-4292: a prefetch fills free room only; it never costs a page that is here.
    if (L.capable && this.resident.size >= L.pages && (this.ranks.get(key) ?? 0) >= TIER) return;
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
    // usedAt: when it was last drawn sharp (T-4292's grace starts there, not at its arrival).
    this.resident.set(key, { page, texture, seen: this.flushes, last: this.ranks.get(key) ?? 0, usedAt: null });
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
