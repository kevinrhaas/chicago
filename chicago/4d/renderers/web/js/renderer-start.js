/**
 * T-4821. Three r185 reads .precision during construction, before the
 * renderer can watch for recovery. Check the same canvas and the same
 * highp → mediump path. A real zero is a supported answer, null isn't.
 */
function precisionAvailable(gl) {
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

// Wait only on an incomplete reply or loss. No new canvases, reloads or
// guessed precision. After two seconds leave retry to the arrival screen.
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
    return precisionAvailable(gl) ? 'ready' : 'precision';
  } finally {
    canvas.removeEventListener('webglcontextlost', allowRestore);
  }
}
