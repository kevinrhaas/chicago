// SPDX-License-Identifier: GPL-3.0-or-later
// T-4689. Image-source reflections in two conjectural rectangular spaces.
// Reference: LCAV/pyroomacoustics (room simulation). Own implementation.
// Dimensions and wall losses are listening choices, not measured interiors.
// Source and ear are fixed in the model. The live source reaches the send
// through its own wall, distance, direction, envelope and speech duck first.
const rooms = {
  building: { metres: [6, 9, 3.6], reflect: .58, order: 6, level: .16 },
  tunnel:   { metres: [7, 22, 5], reflect: .78, order: 8, level: .24 },
};
export function roomImpulse(kind, rate) {
  const { metres, reflect, order } = rooms[kind];
  const ear = metres.map((m, i) => m * [.45, .37, .43][i]);
  const source = metres.map((m, i) => m * [.34, .21, .4][i]);
  const direct = Math.hypot(...ear.map((v, i) => v - source[i]));
  const ir = new Float32Array(Math.ceil(rate * (kind === 'building' ? .18 : .4)));
  // Every reflected room is a mirrored copy of the last. Omit the direct
  // arrival: the existing panner already plays the original sound once.
  for (let i = -order; i <= order; i++) for (let j = -order; j <= order; j++) {
    for (let k = -order; k <= order; k++) {
      const n = Math.abs(i) + Math.abs(j) + Math.abs(k);
      if (!n || n > order) continue;
      const d = Math.hypot(...[i, j, k].map((cell, a) => {
        const pos = cell % 2 ? metres[a] - source[a] : source[a];
        return cell * metres[a] + pos - ear[a];
      }));
      const sample = (d - direct) * rate / 343;
      const s = Math.floor(sample);
      if (s < 1 || s + 1 >= ir.length) continue;
      const g = reflect ** n / d;
      ir[s] += g * (1 - (sample - s));
      ir[s + 1] += g * (sample - s);
    }
  }
  // Limit gain independently of browser convolution normalization.
  const bound = ir.reduce((sum, v) => sum + Math.abs(v), 0);
  for (let i = 0; i < ir.length; i++) ir[i] /= Math.max(bound, 1e-6);
  return ir;
}

// One shared send. The 4 Hz wall reading already eases door transitions.
// Release after leaving, on mute, when changing year and on disposal.
export function createRoomReturn(ctx, output) {
  if (!ctx.createConvolver || !ctx.createBuffer || !(ctx.sampleRate > 0 && ctx.sampleRate <= 96000)) return null;
  const input = ctx.createGain();
  let current = null, failed = false;
  function clear() {
    if (!current) return;
    input.disconnect();
    current.convolver.disconnect();
    current.gain.disconnect();
    current = null;
  }
  return {
    input, clear,
    get bytes() { return current?.bytes ?? 0; },
    sync(walls) {
      if (failed) return;
      try {
        const state = (typeof walls === 'function' ? walls() : walls)?.state;
        const kind = state?.fading ? current?.kind : state?.place?.kind;
        if (!Object.hasOwn(rooms, kind) || !(state?.inside > 0)) return clear();
        if (current?.kind !== kind) {
          clear();
          const ir = roomImpulse(kind, ctx.sampleRate);
          const buffer = ctx.createBuffer(1, ir.length, ctx.sampleRate);
          buffer.getChannelData(0).set(ir);
          const convolver = ctx.createConvolver(), gain = ctx.createGain();
          convolver.normalize = false;
          convolver.buffer = buffer;
          gain.gain.value = 0;
          current = { kind, convolver, gain, bytes: ir.byteLength };
          input.connect(convolver);
          convolver.connect(gain);
          gain.connect(output);
        }
        current.gain.gain.setTargetAtTime(rooms[kind].level * Math.min(1, state.inside), ctx.currentTime, .06);
      } catch {
        // An unavailable optional effect cannot interrupt recorded transport.
        failed = true;
        clear();
      }
    },
  };
}
