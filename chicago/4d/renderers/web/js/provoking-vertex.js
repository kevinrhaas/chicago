/**
 * provoking-vertex.js: which corner of a triangle a `flat` varying is read from.
 *
 * WebGL takes it from the LAST corner and Metal from the first, so on every iPhone, iPad and Mac
 * the browser rewrites the index list of each draw whose shader has a `flat` varying, every frame,
 * into buffers of its own. On iPhones and iPads that has cost the page its graphics (WebKit bugs
 * 268071 and 246335), and one report of about 125 such draws a frame grew from 200 to 950 MB in
 * Safari. 1871 at the Water Tower on Light makes about 380 (T-4009: the tree pictures, the brick
 * and the lit windows).
 *
 * WEBGL_provoking_vertex asks for the first corner, and nothing is rewritten. It changes no pixel
 * as long as a `flat` value is the same at all three corners, which every one here is: an
 * instance's or a batch member's own. The one that differs, gpu-pick.js's vertex number, is read
 * as `floor(vertex / 3)` of a triangle soup, the same face from either corner. A new `flat`
 * varying has to keep to that (tools/test_crash_guard.mjs lists the files that may have one).
 */

/** Asks this context for the first corner. Answers 'first', or 'last' where it cannot be asked. */
export function useFirstVertex(gl) {
  const ext = gl?.getExtension?.('WEBGL_provoking_vertex');
  if (!ext) return 'last';
  ext.provokingVertexWEBGL(ext.FIRST_VERTEX_CONVENTION_WEBGL);
  return 'first';
}
