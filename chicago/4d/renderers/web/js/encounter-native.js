// SPDX-License-Identifier: GPL-3.0-or-later
// Chrome Prompt API https://developer.chrome.com/docs/ai/prompt-api
// Check the exact capabilities used for each turn. Calling create() in
// the "downloadable" state would ask Chrome to install a large model.
const text = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

async function availableModel() {
  try {
    const model = globalThis.LanguageModel;
    if (typeof model?.create === 'function' && await model.availability?.(text) === 'available') return model;
  } catch { /* The browser or the embedding page can deny access. */ }
  return null;
}

export async function nativeReady() {
  return (await availableModel()) !== null;
}

// One private session per reply. Only the caller's explicit history can
// carry over, even when another person starts speaking during cancellation.
export async function nativeReply(messages, { signal, onText } = {}) {
  signal?.throwIfAborted();
  const initialPrompts = messages.map(({ role, content }) => ({ role, content }));
  if (initialPrompts.at(-1)?.role !== 'user' || initialPrompts.some(m => typeof m.content !== 'string')) {
    throw new TypeError('Expected text messages ending in a user prompt.');
  }
  const last = initialPrompts.pop();
  const model = await availableModel();
  signal?.throwIfAborted();
  if (!model) throw new DOMException('No local language model is ready.', 'NotSupportedError');

  const session = await model.create({ ...text, initialPrompts, signal });
  try {
    signal?.throwIfAborted();
    let reply = '';
    for await (const delta of session.promptStreaming(last.content, { signal })) {
      signal?.throwIfAborted();
      if (typeof delta !== 'string') throw new TypeError('Expected streamed text.');
      if (!delta) continue;
      reply += delta;
      onText?.(delta);
      signal?.throwIfAborted();
    }
    signal?.throwIfAborted();
    if (!reply.trim()) throw new Error('The local language model returned no text.');
    return reply;
  } finally {
    session.destroy();
  }
}
