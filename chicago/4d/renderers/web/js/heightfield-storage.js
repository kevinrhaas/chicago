// Each little-endian record stores an unsigned run length and a signed sample.
// Runs continue across row boundaries. The unpacked grid keeps the source stride.
export const HEIGHTFIELD_RUNS = 'int16-rle-le-v1';
const MAX_SAMPLES = 4 * 1024 * 1024; // Bound both the decoded bytes and the sampler allocation.

export function heightfieldRunSampleCount(meta) {
  const { cols, rows } = meta;
  const count = cols * rows;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 2 || count > MAX_SAMPLES) {
    throw new Error('heightfield: invalid dimensions for packed samples');
  }
  return count;
}

export function unpackHeightfield(meta, packed) {
  if (meta.bin_storage !== HEIGHTFIELD_RUNS) {
    throw new Error(`heightfield: unknown binary storage '${meta.bin_storage}'`);
  }
  if (meta.encoding !== 'int16' || meta.bounded_walk !== true) {
    throw new Error('heightfield: packed storage requires a bounded int16 field');
  }
  const count = heightfieldRunSampleCount(meta);
  const runs = new DataView(packed);
  if (!runs.byteLength || runs.byteLength % 4 || runs.byteLength > count * 4) {
    throw new Error('heightfield: invalid packed run stream length');
  }
  const samples = new DataView(new ArrayBuffer(count * 2));
  let at = 0;
  for (let i = 0; i < runs.byteLength; i += 4) {
    const length = runs.getUint16(i, true);
    const value = runs.getInt16(i + 2, true);
    const end = at + length;
    if (!length || end > count) throw new Error('heightfield: packed run exceeds the sample grid or is empty');
    for (; at < end; at++) samples.setInt16(at * 2, value, true);
  }
  if (at !== count) throw new Error('heightfield: packed runs do not fill the sample grid');
  return samples.buffer;
}
