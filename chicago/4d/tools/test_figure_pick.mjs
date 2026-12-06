// The teen playtest (2026-12-05): a click or tap NEAR a person picks them
// (renderers/web/js/figure-pick.js), and a person in front of the surface the click met wins it.
//
//   node tools/test_figure_pick.mjs
import assert from 'node:assert/strict';
import { nearestFigure, personWins, segmentDistance, toScreen, MIN_PX, TOUCH_MIN_PX, WINS_OVER_M }
  from '../renderers/web/js/figure-pick.js';

// A camera at the origin, 1.6 m up, looking north (-z), 60 degree vertical field, 1280 x 800.
const W = 1280, H = 800, f = 1 / Math.tan(Math.PI / 6), aspect = W / H, near = 0.1, far = 1000;
const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, -(2 * far * near) / (far - near), 0];
const eyeY = 1.6;
const camera = {
  matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, eyeY, 0, 1] },
  matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -eyeY, 0, 1] },
  projectionMatrix: { elements: proj },
};
/** A figure standing at east `x`, `z` metres in front, `tall` metres tall. */
const figure = (x, z, { tall = 1.75, moving = false, name = '' } = {}) => ({ name, moving,
  box: { matrixWorld: { elements: [1, 0, 0, 0, 0, tall, 0, 0, 0, 0, 1, 0, x, 0, -z, 1] } } });
const view = { width: W, height: H };
const ndcOf = (x, y, z) => {
  const s = toScreen([x, y, -z], camera.matrixWorldInverse.elements, proj, W, H);
  return { x: (s.x / W) * 2 - 1, y: 1 - (s.y / H) * 2 };
};

// The geometry under it.
assert.deepEqual(segmentDistance(0, 5, 0, 0, 0, 10), { d: 0, t: 0.5 });
assert.equal(segmentDistance(3, 20, 0, 0, 0, 10).t, 1);
assert.equal(toScreen([0, 0, 1], camera.matrixWorldInverse.elements, proj, W, H), null, 'behind the eye is nowhere');

// A click straight on the body picks it, and the answer is a point on its own axis.
const man = figure(0, 8, { name: 'man' });
const on = nearestFigure([man], ndcOf(0, 1.0, 8), camera, view);
assert.equal(on.figure, man);
assert.ok(on.px < 1, 'on the axis');
assert.ok(Math.abs(on.distance - Math.hypot(8, 0.6)) < 0.3, `eye distance ${on.distance}`);
assert.equal(on.foot, 0);

// A click half a metre to his side (past the 0.3 m box) still picks him, and the point given
// back is on him, so the layer's own ray through it meets the box.
const beside = nearestFigure([man], ndcOf(0.55, 1.0, 8), camera, view);
assert.equal(beside?.figure, man, 'a near miss picks the person');
const s = toScreen([0, 1.0, -8], camera.matrixWorldInverse.elements, proj, W, H);
assert.ok(Math.abs(((beside.ndc.x + 1) / 2) * W - s.x) < 1, 'snapped onto his axis');

// Two metres off is a miss for a standing man, but a runner's pad is wider.
assert.equal(nearestFigure([man], ndcOf(1.2, 1.0, 8), camera, view), null, 'far off the body is a miss');
const runner = figure(0, 8, { moving: true });
assert.equal(nearestFigure([runner], ndcOf(0.95, 1.0, 8), camera, view)?.figure, runner, 'a moving figure is easier to hit');
assert.equal(nearestFigure([man], ndcOf(0.95, 1.0, 8), camera, view), null);

// Far away, the radius never drops under a fingertip; a touch screen's is larger.
const far60 = figure(0, 60);
const at = toScreen([0, 1.0, -60], camera.matrixWorldInverse.elements, proj, W, H);
const click = (dx) => ({ x: ((at.x + dx) / W) * 2 - 1, y: 1 - (at.y / H) * 2 });
assert.equal(nearestFigure([far60], click(MIN_PX - 2), camera, view)?.figure, far60);
assert.equal(nearestFigure([far60], click(MIN_PX + 6), camera, view), null);
assert.equal(nearestFigure([far60], click(TOUCH_MIN_PX - 2), camera, { ...view, touch: true })?.figure, far60);
assert.equal(nearestFigure([figure(0, 90)], ndcOf(0, 1, 90), camera, view), null, 'past MAX_M nobody is picked');

// Of two, the one nearer the click; of two equally near on the screen, the one in front.
const left = figure(-1, 8, { name: 'left' }), right = figure(1, 8, { name: 'right' });
assert.equal(nearestFigure([left, right], ndcOf(0.7, 1, 8), camera, view).figure, right);
const back = figure(0, 20, { name: 'back' }), front = figure(0, 6, { name: 'front' });
assert.equal(nearestFigure([back, front], ndcOf(0, 1, 6), camera, view).figure, front);
assert.equal(nearestFigure([front, back], ndcOf(0, 1, 6), camera, view).figure, front);

// Nothing to ask is nothing found.
assert.equal(nearestFigure([], { x: 0, y: 0 }, camera, view), null);
assert.equal(nearestFigure([{ box: null }], { x: 0, y: 0 }, camera, view), null);

// Who wins the click: a person in front of the wall the click met, or just behind a barrel at
// the door; never one well behind a wall; always over bare ground at their feet.
const p = { distance: 8, foot: 0 };
assert.ok(personWins(p, null), 'nothing else met: the person');
assert.ok(personWins(p, 20), 'in front of the building behind');
assert.ok(personWins(p, 8 - WINS_OVER_M + 0.1), 'a barrel at the door does not hide him');
assert.ok(!personWins(p, 3), 'a wall between hides him');
assert.ok(personWins(p, 3, 0.1), 'the street at his feet does not');
assert.ok(!personWins(null, 3));

// Cost: a crowd of 200 figures answered well under a millisecond each click.
const crowd = Array.from({ length: 200 }, (_, i) => figure((i % 20) - 10, 5 + Math.floor(i / 20) * 4, { moving: i % 3 === 0 }));
const t0 = performance.now();
for (let i = 0; i < 1000; i++) nearestFigure(crowd, { x: (i % 7) / 10 - 0.3, y: 0 }, camera, view);
const per = (performance.now() - t0) / 1000;
assert.ok(per < 1, `200 figures took ${per.toFixed(3)} ms a click`);

console.log(`test_figure_pick: ok (200 figures, ${(per * 1000).toFixed(0)} µs a click)`);
