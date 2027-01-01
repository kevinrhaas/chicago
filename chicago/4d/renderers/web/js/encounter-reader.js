// SPDX-License-Identifier: GPL-3.0-or-later
// Opt-in, same-origin local walk only. Never send the player's question, ID or record.
export async function readLocally({ profile, text, delivery, emotion, signal }) {
  if (globalThis.location?.hostname !== '127.0.0.1' || signal.aborted || !text || text.length > 240) return null;
  const cancel = new AbortController();
  const abort = () => cancel.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 14000);
  try {
    const response = await fetch('/encounter-speech', {
      method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error', signal: cancel.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile, text, delivery, emotion }),
    });
    const seconds = Number(response.headers.get('X-Duration'));
    if (!response.ok || !(seconds > 0 && seconds <= 30) || response.headers.get('Content-Type') !== 'audio/wav') return null;
    let alignment = null;
    try { alignment = JSON.parse(response.headers.get('X-Lip-Timing')); } catch { /* Use loudness. */ }
    const blob = await response.blob();
    return signal.aborted ? null : { url: URL.createObjectURL(blob), seconds, alignment };
  } finally {
    signal.removeEventListener('abort', abort);
    clearTimeout(timeout);
  }
}

// Saved voices may start from local files. Only the visitor can authorize downloads.
const key = 'chicago4d.naturalVoices';
let enabled = false, savedCheck;
try { enabled = localStorage.getItem(key) === 'yes'; } catch { /* session only */ }

export function naturalVoiceEnabled() { return enabled; }

export function useNaturalVoice(value) {
  savedCheck = null;
  enabled = !!value;
  try {
    if (enabled) localStorage.setItem(key, 'yes');
    else localStorage.removeItem(key);
  } catch { /* session only */ }
}

// Browser storage can lose cached files while leaving the preference intact.
// Choose the cast once, before any line plays. A visit ending or an explicit
// change of voice owns the choice even if an earlier cache read finishes late.
export async function checkSavedVoices() {
  if (!enabled) return;
  if (!savedCheck) {
    const check = import('./encounter-neural.js').then(engine => engine.neuralOption())
      .catch(() => 'unavailable').then(mode => {
        if (savedCheck === check && mode !== 'cached' && mode !== 'ready') useNaturalVoice(false);
      });
    savedCheck = check;
  }
  await savedCheck;
}

let loaded;
export function clearNaturalReplay() {
  savedCheck = null;
  loaded?.clearNeuralReplay?.();
}

export async function naturalVoice(options) {
  if (!enabled || options.signal?.aborted || !/^[fmc][12]$/.test(options.profile)) return null;
  try {
    const engine = loaded ??= await import('./encounter-neural.js');
    if (!enabled || options.signal?.aborted) return null;
    const result = await engine.renderNeural(options);
    if (enabled && !options.signal?.aborted) return result;
    if (result?.url) URL.revokeObjectURL(result.url);
  } catch { /* A missing take leaves the caption and retry control. */ }
  return null;
}
