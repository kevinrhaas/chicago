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
