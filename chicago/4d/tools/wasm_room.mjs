/**
 * T-4151 — what a WebAssembly module and a thread cost a 32-bit browser's tab in address
 * space, priced from the owner's test PC (32-bit Chrome 159 on 64-bit Windows, 2026-12-11).
 *
 * Bill Tyre's PC died loading 1904 because three's Basis transcoder declares a 2 GB ceiling
 * for its heap, and a 32-bit browser sets aside room for that ceiling when the module starts,
 * though the module holds 16 MB. A 64-bit browser (every cloud runner, the owner's own
 * computers) sets aside the same room for nothing, so no reading of memory in use ever saw
 * it. The room is in the module's own bytes, though: its memory section (or its imported
 * memory) says the most it may grow to. This file reads that, and prices it the way the test
 * PC measured it (release-check-2026-12-10/basis-vm*-experiment.txt):
 *
 *   an empty worker thread ................................... +11 MB of address space
 *   a thread with a 16 MB memory and no maximum .............. +13 MB
 *   a thread with a 16 MB memory, maximum 2 GB ............... +1,029 MB  (the first; ~530 for a second)
 *   a Basis transcoder thread capped at 256 MB (ktx2.js) ..... +257-276 MB
 *
 * So a memory with a maximum costs its maximum, up to 1 GB; one without costs what it starts
 * with. Pure: used by tools/measure_browser_room.mjs (in the page, as a string) and
 * tools/check_browser_room.mjs (in node).
 */

/** MB of address space one worker thread takes before it runs anything. */
export const THREAD_MB = 11;
/** The most room a 32-bit Chrome set aside for one growable memory on the test PC. */
export const RESERVE_CAP_MB = 1024;
/** The ceiling ktx2.js gives the transcoder (TRANSCODER_HEAP_MAX_MB), and so every module's. */
export const MODULE_MAX_MB = 256;

/**
 * The memory limits a WebAssembly binary declares, or null when it is not one or has no
 * memory: `{ initialMB, maxMB (null = none), imported }`. Reads the memory section (5)
 * and, failing that, a memory import (section 2, kind 2).
 */
export function wasmMemoryLimits(binary) {
  let bytes;
  if (binary instanceof Uint8Array) bytes = binary;
  else if (ArrayBuffer.isView(binary)) bytes = new Uint8Array(binary.buffer, binary.byteOffset, binary.byteLength);
  else if (binary instanceof ArrayBuffer || Object.prototype.toString.call(binary) === '[object ArrayBuffer]') bytes = new Uint8Array(binary);
  else return null;
  if (bytes.length < 8 || bytes[0] !== 0 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) return null;
  const leb = (at) => {
    let value = 0; let shift = 0; let i = at;
    for (;;) {
      if (i >= bytes.length || shift > 35) return null;
      const b = bytes[i++];
      value += (b & 0x7f) * 2 ** shift;
      shift += 7;
      if (!(b & 0x80)) return { value, end: i };
    }
  };
  const limits = (at) => {
    const flags = bytes[at];
    const initial = leb(at + 1);
    if (!initial) return null;
    const max = (flags & 1) ? leb(initial.end) : null;
    return { initialMB: initial.value / 16, maxMB: max ? max.value / 16 : null, end: max ? max.end : initial.end };
  };
  let at = 8;
  let imported = null;
  while (at < bytes.length) {
    const id = bytes[at];
    const size = leb(at + 1);
    if (!size) return null;
    const body = size.end;
    if (id === 5) {
      const count = leb(body);
      if (!count || count.value < 1) return imported;
      const l = limits(count.end);
      return l ? { initialMB: l.initialMB, maxMB: l.maxMB, imported: false } : imported;
    }
    if (id === 2) {
      const count = leb(body);
      let p = count?.end;
      for (let k = 0; count && k < count.value && p < body + size.value; k += 1) {
        const mod = leb(p); if (!mod) break; p = mod.end + mod.value;
        const field = leb(p); if (!field) break; p = field.end + field.value;
        const kind = bytes[p]; p += 1;
        if (kind === 0) { const t = leb(p); p = t ? t.end : p; }                        // function: type index
        else if (kind === 1) { p += 1; const l = limits(p); p = l ? l.end : p; }       // table: elem type + limits
        else if (kind === 2) { const l = limits(p); if (l) imported = { initialMB: l.initialMB, maxMB: l.maxMB, imported: true }; p = l ? l.end : p; }
        else if (kind === 3) p += 2;                                                       // global: type + mutability
        else break;
      }
    }
    at = body + size.value;
  }
  return imported;
}

/** Address space (MB) a 32-bit tab sets aside for one memory with these limits. */
export function reservedMB(lim) {
  if (!lim) return 0;
  if (lim.maxMB == null) return lim.initialMB;
  return Math.min(Math.max(lim.maxMB, lim.initialMB), RESERVE_CAP_MB);
}

/** The same, for a thread holding that memory (or none). */
export function threadReservedMB(lim) {
  return THREAD_MB + reservedMB(lim);
}
