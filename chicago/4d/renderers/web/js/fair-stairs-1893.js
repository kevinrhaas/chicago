// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * One exposed flight, bounded by its cheeks or the columns of its bay.
 * xy(x,z) follows the builder's own survey transform. Positive z leads
 * indoors. Each [z, height] is the nosing actually drawn, above datum.
 * The last tread continues across the landing to the closed door.
 */
export function exteriorStairs(decks, footprint, datum, xy, {left,right,end,treads}) {
  const rect = (a,b) => [xy(left,a),xy(right,a),xy(right,b),xy(left,b)];
  const lanes = footprint.passages ??= [];
  const id = footprint.id + ':stairs:' + lanes.length;
  // The walker and route planner agree on the one open edge. Keep the
  // original footprint intact on the map. The other three edges are walls.
  const start = treads[0][0], pts = rect(start,end);
  // Let the capsule approach from the street before it meets the survey
  // outline. Start the cheek walls at the first riser so they never snag
  // someone crossing in front of the entrance.
  lanes.push({
    kind:'stairs', clear:2.1, floor:datum, pts, lane:rect(start-1,end),
    walls:[[pts[1],pts[2]],[pts[2],pts[3]],[pts[3],pts[0]]],
    centre:xy((left+right)/2,(start+end)/2),
  });
  for (let i=0;i<treads.length;i++) {
    const [z,h]=treads[i], back=treads[i+1]?.[0] ?? end;
    decks.push({id:id+':'+i,kind:'step',pts:rect(z,back),y:datum+h});
  }
}
