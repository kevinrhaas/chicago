// T-4638. The lamps that the 1933 scene's own modules stand or hang (the villages'
// lanterns, the train sheds, the lakefront drives), so one place can light them.
// A module names its row and adds each lamp as it draws it; fair-lighting-1933.js
// (fairLampGlow) then draws every row's halo in the fair's one lamplight mesh and hands
// the row to figure-light.js, whose map lights the people and the lantern-lit surfaces.
// No imports: the modules that draw are also loaded without a browser.
const rows=new Map();

/** Start row `id` afresh (a scene drawn again lays its lamps again); returns `add(e, n, o)`.
 *  o.y the lamp's height in metres, absolute, or o.h over the ground; o.halo its glow's
 *  radius; o.pool the radius of the light it lays on ground that takes none from the map
 *  (0: none); o.s its strength beside a walk standard's; o.at a point of ground to stand on. */
export function lampRow(id) {
  const row=[];
  rows.set(id,row);
  return (e,n,{y=null,h=3,halo=.8,pool=0,s=.8,at=null}={})=>{ row.push({e,n,y,h,halo,pool,s,at}); };
}
export const laidLamps=()=>[...rows.values()].flat();
