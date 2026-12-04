import { Plane, Raycaster, Vector2, Vector3 } from 'three';

const DRAG_PIXELS = 6;
const MOVE_LIMIT = 10;

/** Move a tagged model in its local east/north plane, using the point the visitor grabbed. */
export function installPlaceDrag({ canvas, camera, cleanup, editor, cell, canEdit = () => true, consume = () => {} }) {
  const ray = new Raycaster();
  const point = new Vector2();
  const plane = new Plane(new Vector3(0, 1, 0));
  const target = new Vector3();
  let drag;

  function aim(event) {
    const box = canvas.getBoundingClientRect();
    point.set(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height);
    camera.updateMatrixWorld();
    ray.setFromCamera(point, camera);
  }

  function distance(event) {
    return Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
  }

  function move(event) {
    if (distance(event) < DRAG_PIXELS && !drag.initial) return;
    if (!drag.initial) {
      drag.initial = editor.beginTransform(drag.id);
      if (!drag.initial) return;
    }
    aim(event);
    if (!ray.ray.intersectPlane(plane, target)) return;
    const coordinates = [drag.initial.move[0] + target.x - drag.grab.x,
      drag.initial.move[1] + drag.grab.z - target.z];
    const offset = coordinates.map((value, i) => {
      const snapped = editor.snapping ? Math.round(value / cell) * cell : value;
      const [min, max] = drag.initial.absolute
        ? (drag.initial.limits?.[i] ?? [-Infinity, Infinity]) : [-MOVE_LIMIT, MOVE_LIMIT];
      return Math.round(Math.max(min, Math.min(max, snapped)) * 1000) / 1000;
    });
    editor.updateTransform(drag.id, { move: offset, rotation: drag.initial.rotation });
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!canEdit() || !cleanup.active || !editor.editing || editor.view !== 'restored' || editor.walking || editor.active || !event.isPrimary || event.button !== 0 || drag) return;
    aim(event);
    let hit;
    const id = cleanup.pick((meshes) => {
      hit = ray.intersectObjects(meshes, false)[0];
      return hit?.object;
    });
    if (!id || !editor.canSelectOnCanvas(id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    consume();
    drag = { pointer: event.pointerId, id, x: event.clientX, y: event.clientY, grab: hit.point.clone(), initial: null };
    plane.constant = -drag.grab.y;
    canvas.setPointerCapture(event.pointerId);
  }, {capture: true});
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    event.stopImmediatePropagation();
    move(event);
  }, {capture: true});
  canvas.addEventListener('pointerup', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    event.stopImmediatePropagation();
    if (drag.initial || distance(event) >= DRAG_PIXELS) {
      move(event);
      if (drag.initial) editor.endTransform();
    } else editor.select(drag.id);
    drag = null;
  }, {capture: true});
  const cancel = (event) => {
    if (drag?.pointer !== event.pointerId) return;
    if (drag.initial) editor.endTransform({ cancel: true });
    drag = null;
  };
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
}
