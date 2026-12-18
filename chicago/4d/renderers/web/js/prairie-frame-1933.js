import { bearingToYaw } from './angles.js';

// Match the building batches' 1933 sidecar placements. In the local
// drawing plane u is east and v north. A GLB vertex has v = -z.
const placements={
  glessner_house:[1338.69,-3240.42,-.669],
  keith_house_1808_prairie:[1353.261,-3250.67,-.669],
  shortall_gregory_house_1638_prairie_front:[1379.347,-3077.663,-.815]
};

export function houseFrame(id,ground) {
  const [e,n,degrees]=placements[id],theta=bearingToYaw(degrees);
  const c=Math.cos(theta),s=Math.sin(theta),base=ground(e,n);
  const xy=(u,v)=>[e+u*c-v*s,n+u*s+v*c];
  const at=(u,v,h)=>{
    const [x,y]=xy(u,v);
    return [x,base+h,-y];
  };
  return {e,n,base,theta,xy,at};
}
