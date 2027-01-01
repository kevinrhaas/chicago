// SPDX-License-Identifier: GPL-3.0-or-later
// Keep the speaker beside the card, or above it on a portrait phone.
// Change the projection only. The walk still owns the eye and the near plane.
export function createEncounterCamera(camera, viewport = window) {
  let amount = 0, distance = 0;
  return {
    get active() { return amount > 0; },
    // A missing distance means the card closed. Keep the last distance
    // during the return, including a resize or rotation of the phone.
    update(dt, metres, reduced, xr) {
      const open = metres != null;
      if (!amount && (!open || xr)) return;
      if (open) distance = metres;
      const change = Math.min(1, dt * 2.4);
      // Reduce uses the same layout immediately at normal magnification.
      amount = xr ? 0 : reduced ? Number(open)
        : Math.max(0, Math.min(1, amount + (open ? change : -change)));
      if (!amount) {
        camera.zoom = 1;
        camera.clearViewOffset();
        return;
      }
      const { innerWidth, innerHeight } = viewport;
      const narrow = innerWidth < 760 && innerHeight >= innerWidth;
      const blend = amount * amount * (3 - 2 * amount);
      const target = distance * Math.tan(camera.fov * Math.PI / 360) * (narrow ? .65 : 1.28);
      const zoom = reduced ? 1 : 1 + blend * (Math.max(1, Math.min(4.2, target)) - 1);
      const width = camera.aspect * innerHeight;
      const left = narrow ? 0 : blend * Math.min(195, width * .18);
      const top = narrow ? blend * innerHeight * .24 : 0;
      // A direct change of speaker can change only the zoom. Three needs
      // the projection matrix refreshed even if the offset is unchanged.
      const v = camera.view;
      if (camera.zoom === zoom && v?.enabled && v.width === width && v.height === innerHeight &&
          v.offsetX === left && v.offsetY === top) return;
      camera.zoom = zoom;
      camera.setViewOffset(width, innerHeight, left, top, width, innerHeight);
    },
  };
}
