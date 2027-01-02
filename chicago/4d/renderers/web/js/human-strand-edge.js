/**
 * T-4324 (People H39): how a hair card's filtered strand coverage reaches the multisampled page.
 *
 * The strand shader (human-hair.js STRAND_COLOR) already filters each strand's coverage to the
 * pixel: an antialiased step `rate` wide where strands resolve, their mean where they do not. The
 * card material then uses three's alpha-to-coverage chunk, which SHARPENS that alpha again,
 * `smoothstep(alphaTest, alphaTest + fwidth(a), a)`, before the hardware turns it into samples.
 * For a mean coverage (strands under a pixel, tapering tips) fwidth(a) is tiny, so the sharpened
 * alpha is a hard 0.5 cut: the tip contour pops pixel by pixel as the camera pans.
 *
 * `?hairedge=filtered` sends the shader's own coverage to alpha-to-coverage unsharpened where the
 * strands resolve, on the page's multisampled canvas only; strands under a pixel keep today's edge. A non-multisampled draw (antialiasing off, a crowd or carriage
 * card atlas, a portrait target) keeps three's chunk exactly, so weak computers and every atlas are
 * drawn as before. tools/measure_strand_edge_flicker.mjs is the deterministic model of both paths.
 *
 * ON BY DEFAULT since the rendered pans (T-4324 round 3, tools/pan_edge_flicker.mjs): drawn through
 * the real renderer on a 4x canvas, the filtered edge took 8 to 10 % off the hair's excess flicker
 * at 1440p, 4K and on a phone and made no pan or still worse. `?hairedge=sharpened` draws today's
 * edge, for comparison.
 *
 * No temporal history is kept: a frame never reads the previous one, so it cannot double an image.
 */
import * as THREE from 'three';

export const STRAND_EDGE_MODES = Object.freeze(['sharpened', 'filtered']);
export const STRAND_EDGE_KEY = 'strand-edge-h39-v1';

let chosen = null;

/** The mode a page asks for: `sharpened` only by `?hairedge=sharpened`, otherwise `filtered`. */
export function resolveStrandEdgeMode(search) {
  try {
    const params = search instanceof URLSearchParams ? search : new URLSearchParams(search ?? '');
    return params.get('hairedge') === 'sharpened' ? 'sharpened' : 'filtered';
  } catch { return 'filtered'; }
}

/** The page's mode, read once from its address. */
export function strandEdgeMode() {
  if (chosen === null) chosen = resolveStrandEdgeMode(globalThis.location?.search ?? '');
  return chosen;
}

/** For tests and harnesses: set the mode before hair is built (null reads the address again). */
export function setStrandEdgeMode(mode) {
  if (mode !== null && !STRAND_EDGE_MODES.includes(mode)) throw new Error(`unknown strand edge mode ${mode}`);
  chosen = mode;
}

/**
 * Multisampled canvas: where strands resolve (the shader's `rate` under 0.75 strands a pixel) the
 * shader's filtered coverage goes to the samples as it is, and below half a sample nothing; from
 * 0.75 to 1 it blends into three's sharpened alpha, and from 1 on (strands under a pixel, drawn as
 * their mean) it IS three's sharpened alpha with three's discard, as today. Anything else: three's
 * own chunk, byte for byte (the deterministic 0.5 cut without samples). `chiStrandSamples` is
 * uniform across a draw, so the derivatives in either branch stay defined; `chiStrandRate` is read
 * before the strand shader's non-uniform discard at the hat brim, as STRAND_COLOR reads its own.
 */
export const STRAND_RATE_DECLARE = `
  float chiStrandRate = fwidth( vChiCard.x * chiCards.x );`;
export const STRAND_ALPHATEST_FILTERED = `
#ifdef USE_ALPHATEST
  if ( chiStrandSamples > 1.5 ) {
    float chiStrandSharp = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
    float chiStrandMean = smoothstep( 0.75, 1.0, chiStrandRate );
    diffuseColor.a = mix( diffuseColor.a, chiStrandSharp, chiStrandMean );
    if ( diffuseColor.a <= mix( 0.5 / chiStrandSamples, 0.0, chiStrandMean ) ) discard;
  } else {
    #include <alphatest_fragment>
  }
#endif`;

const canvasSamples = new WeakMap();

/** Samples of the page's own canvas (0 without multisampling), read once a renderer. */
export function canvasSampleCount(renderer) {
  if (canvasSamples.has(renderer)) return canvasSamples.get(renderer);
  let n = 0;
  try {
    const gl = renderer.getContext();
    if (gl?.getContextAttributes?.()?.antialias) n = Number(gl.getParameter(gl.SAMPLES)) || 0;
  } catch { n = 0; }
  canvasSamples.set(renderer, n);
  return n;
}

/** The samples a draw into `target` resolves with: the canvas's, never a target's. */
export function strandSamplesFor(renderer) {
  return renderer.getRenderTarget?.() == null ? canvasSampleCount(renderer) : 0;
}

/**
 * Give one strand-card material the filtered edge. Call after its shader patch (chainPatch); a
 * material whose shader lacks the alphatest include is left drawing as it was.
 */
export function applyFilteredStrandEdge(material) {
  if (!material || material.userData?.chiStrandEdge) return material?.userData?.chiStrandEdge ?? null;
  const uniform = { value: 0 };
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    const at = '#include <alphatest_fragment>', colour = '#include <color_fragment>';
    // Only a shader the strand patch reached (its card varying and uniform declared).
    if (!shader.fragmentShader.includes(at) || !shader.fragmentShader.includes(colour)
      || !/varying vec4 vChiCard;/.test(shader.fragmentShader) || !/uniform vec3 chiCards;/.test(shader.fragmentShader)) return;
    shader.uniforms.chiStrandSamples = uniform;
    shader.fragmentShader = 'uniform float chiStrandSamples;\n' + shader.fragmentShader
      .replace(colour, `${STRAND_RATE_DECLARE}\n  ${colour}`)
      .replace(at, STRAND_ALPHATEST_FILTERED);
  };
  material.customProgramCacheKey = () => `${priorKey}|${STRAND_EDGE_KEY}`;
  const priorRender = material.onBeforeRender;
  material.onBeforeRender = function (renderer, ...rest) {
    uniform.value = strandSamplesFor(renderer);
    if (typeof priorRender === 'function') priorRender.call(this, renderer, ...rest);
  };
  material.userData.chiStrandEdge = uniform;
  material.needsUpdate = true;
  return uniform;
}

/**
 * T-4799: hair cut by coverage leaves the picture opaque. With alphaToCoverage a strand's alpha says
 * how many of a pixel's samples it covers, and the renderer also stored that alpha in the canvas, so
 * the page behind the canvas showed through at every strand's edge: the pale dots along John's
 * sideburn, in the brows and at strand ends. The colour is written as before and the stored alpha is
 * the greater of the two, so an opaque canvas stays opaque and a clear atlas still gets the strand.
 * Returns the material.
 */
export function keepCanvasOpaque(material) {
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendSrc = THREE.OneFactor; material.blendDst = THREE.ZeroFactor;
  material.blendEquationAlpha = THREE.MaxEquation;
  return material;
}
