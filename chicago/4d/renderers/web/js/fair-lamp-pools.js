// SPDX-License-Identifier: GPL-3.0-or-later
// T-4804. The instanced quads already encode pool radius and lamp height
// in metres. Carry their squared ratio, so the fragment only needs one
// multiply to get squared distance along the ground in lamp heights.
export const poolVertex = /* glsl */`
varying float vFairPoolScale;
float fairPoolScale() {
  float ratio = instanceMatrix[0].x / max(.1, instanceMatrix[1].y);
  return ratio * ratio;
}
`;

// A horizontal surface receives cos(theta) for incidence and cos²(theta)
// for distance, relative to the light directly underneath. Retain a diffuse
// share and the existing edge fade. The fixture masks the foot of its post
// with a soft transition out to .19 lamp heights. All strengths and
// penumbra widths are estimates (L-1893-night-glass-4622, L-1933-night-light-4444).
export const poolFragment = /* glsl */`
varying float vFairPoolScale;
float fairPostLight(float radiusSquared) {
  if (vFairPoolScale <= 0.) return 1.; // a separate lantern or drive light
  float d2 = radiusSquared * vFairPoolScale;
  float cosine = inversesqrt(1. + d2);
  float shade = max(0., 1. - 28. * d2);
  float post = 1. - .78 * shade * shade * shade;
  return post * (.44 + 1.42 * cosine * cosine * cosine);
}
`;
