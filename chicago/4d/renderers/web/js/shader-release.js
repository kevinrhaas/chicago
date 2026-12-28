/**
 * shader-release.js — a built program lets go of the text it was built from (T-4009).
 *
 * three deletes a program's two shaders at its first use, but leaves them attached ("Crashes in
 * iOS9 and iOS10", three.js #18402), and an attached shader stays: its source in the page and its
 * translation in the graphics process, for as long as the program. 1871 on a phone holds about 190
 * programs of some 90 KB of source each. The program itself needs neither once it is linked. So a
 * phone empties the source, detaches the shader and then deletes it, where three deletes it: after
 * the link has been checked and any error read. No phone that draws this app runs iOS 10.
 */
export function releaseShadersOnDelete(gl) {
  const { attachShader, deleteShader } = gl;
  const programOf = new WeakMap(); // shader -> its program (three attaches a shader to one)
  const census = { shaders: 0 };
  gl.attachShader = (program, shader) => { programOf.set(shader, new WeakRef(program)); attachShader.call(gl, program, shader); };
  gl.deleteShader = (shader) => {
    const program = shader && programOf.get(shader)?.deref();
    if (program) {
      programOf.delete(shader);
      gl.shaderSource(shader, '');       // three's program keeps the shader's handle, and it the source
      gl.detachShader(program, shader);
      census.shaders += 1;
    }
    deleteShader.call(gl, shader);
  };
  return census;
}
