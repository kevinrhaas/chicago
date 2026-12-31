/**
 * T-4821. Three r185 reads .precision during construction, before the
 * renderer can watch for recovery. Check the same canvas and the same
 * highp → mediump path. A real zero is a supported answer, null isn't.
 */
export function precisionAvailable(gl) {
  if (gl.isContextLost()) return false;
  for (const level of [gl.HIGH_FLOAT, gl.MEDIUM_FLOAT]) {
    const vertex = gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, level);
    if (!vertex) return false;
    if (vertex.precision <= 0) continue;
    const fragment = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, level);
    if (!fragment) return false;
    if (fragment.precision > 0) break;
  }
  return !gl.isContextLost();
}

// Give this context two seconds to recover before retiring it. A failed
// context must not keep resources from the next attempt.
export async function rendererStartup({ canvas, antialias, powerPreference, stencil },
  wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const allowRestore = event => event.preventDefault();
  canvas.addEventListener('webglcontextlost', allowRestore);
  try {
    // Match Three's attributes (including alpha:true). Let Three obtain this
    // same context via canvas.getContext: passing context changes its alpha mode.
    const gl = canvas.getContext('webgl2', { alpha: true, antialias, powerPreference, stencil });
    if (!gl) return 'unavailable';
    for (let attempt = 0; attempt < 8; attempt++) {
      if (precisionAvailable(gl)) return 'ready';
      await wait(250);
    }
    if (precisionAvailable(gl)) return 'ready';
    try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* already lost */ }
    return 'precision';
  } finally {
    canvas.removeEventListener('webglcontextlost', allowRestore);
  }
}

// The browser returns the same context for every request on one canvas.
// Only after a persistent precision failure, try a fresh, lighter context
// once. No visit reload or invented precision. Install the replacement
// before the renderer, input handlers or animation loop are attached.
export async function prepareRenderer(options, wait) {
  const status = await rendererStartup(options, wait);
  if (status !== 'precision') return { status, options };
  const canvas = options.canvas.cloneNode(false);
  const fallback = { ...options, canvas, antialias: false, powerPreference: 'default' };
  if (await rendererStartup(fallback, wait) !== 'ready') return { status, options };
  options.canvas.replaceWith(canvas);
  return { status: 'ready', options: fallback };
}
