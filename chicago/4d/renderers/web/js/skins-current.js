/**
 * skins-current.js — every skinned and instanced body drawn where it is THIS frame, also on a frame
 * that does not redraw the sun's shadow map.
 *
 * Kevin, 2026-12-11, walking up behind a State Street horse car under way in 1871: "the guy on the
 * trolley's clothing was flashing some as i was approaching him and the train was moving". Filmed
 * frame by frame on his Mac (Balanced, M5 Max): on every second frame the conductor's shirt showed
 * through his coat at the shoulders, collar, elbows and cuffs, and a grey band crossed his trousers;
 * the frames between were clean, and Full never did it.
 *
 * Why. three.js (r185) poses a skinned mesh's bones (`skeleton.update()`) and uploads an instanced
 * mesh's matrices at most once per `renderer.info.render.frame`, the first time that frame's passes
 * reach it (WebGLObjects.update). `render()` reaches the scene first for the view (projectObject),
 * THEN adds one to the frame, THEN draws the sun's shadow map. So the shadow pass of one frame and
 * the view of the next share a frame number: a body the sun drew last frame is not posed again for
 * the view this frame. On a frame that draws the shadow too, the shadow pass poses it again before
 * the view is drawn, so nothing shows. But the frame governor redraws the shadow map only every
 * second moving frame on Balanced and Light (every fourth on a weak computer, frame-governor.js),
 * and on the frame after one that drew it, every skeleton a shadow caster rides on was drawn in the
 * view with the bones and place of the frame before: a frame's travel back (4.5 cm at a horse car's
 * 2.7 m/s), and a frame back in its walk. The conductor's hat casts a shadow and rides on his body's
 * skeleton (body, shirt, trousers); his frock coat and waistcoat ride on a skeleton of their own that
 * casts none, posed fresh. So the coat stood where he was now and the shirt a frame behind, through
 * it. Every dressed figure that moves (walkers, riders, teamsters, crews) did the same, less visibly.
 *
 * The fix: on a frame whose shadow map will not be drawn, the frame number is moved on by one before
 * the view is drawn, so the view's pass is the first to reach each body that frame and poses it.
 * A frame that draws the shadow is left as it was (its shadow pass poses every body before the view).
 * Nothing else reads the number for more than "has it changed" (gpu-pick.js keeps its own).
 */

/** Before the frame's main `renderer.render`: returns true when it moved the frame number on. */
export function keepSkinsCurrent(renderer) {
  const sm = renderer?.shadowMap, info = renderer?.info?.render;
  if (!sm || !info || !Number.isFinite(info.frame)) return false;
  if (sm.enabled && (sm.autoUpdate || sm.needsUpdate)) return false;
  info.frame += 1;
  return true;
}
