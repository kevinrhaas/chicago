// SPDX-License-Identifier: GPL-3.0-or-later
// T-4667. The same four counter fronts as stalls-1933.js. A local point
// runs right along the player's sill and out into the games lane.
export const gameBays1933 = width => Math.max(2, Math.round(width / 3.27));
export function gameStations1933(games) {
  if (games?.id !== 'midway_games') return [];
  const stations = [];
  for (const [part, edge] of [[0,0],[1,2],[1,0],[2,2]]) {
    const p = games.parts[part].pts;
    const [e,n] = p[edge+1], de = p[edge][0]-e, dn = p[edge][1]-n;
    const w = Math.hypot(de,dn), count = gameBays1933(w), step = w/count;
    const row = part + edge;
    const yaw = Math.atan2(dn,-de)*180/Math.PI;
    for (let bay=0; bay<count; bay++) {
      const mid = step*(bay+.5);
      const xy = (t=0,d=0) => [e + ((mid+t)*de + d*dn)/w, n + ((mid+t)*dn - d*de)/w];
      stations.push({id:'fair_midway_games_'+row+'_'+bay, row, bay, kind:(row+bay)%3, xy, step, yaw});
    }
  }
  return stations;
}

// Use the vendor call at 08:45 and the fair's midnight gate closing
// as a shared playable shift. No individual concession roster survives here.
export function gameOperatorsOpen1933(hour) {
  const minutes = Math.round((hour ?? 9.25)*60)%1440;
  return minutes >= 525;
}

// The site is a key, never modified by playing or reloading.
const desks = new WeakMap();
export function gameOperatorGesture1933(games, id) {
  if (!desks.has(games)) desks.set(games, new Map());
  let called = false, start = null;
  desks.get(games).set(id, () => { called = true; });
  // In the operator’s own animation time. Bring the hand out to show
  // the prizes, pause for a beat and lower it, then resume the idle cycle.
  return time => {
    if (called) { start = time; called = false; }
    if (start === null) return;
    const u = (time - start) / 2;
    if (u >= 0 && u < 1) return u;
    start = null;
  };
}
export function signalGameOperator1933(games, id) {
  desks.get(games)?.get(id)?.();
}
