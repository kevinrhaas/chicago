// SPDX-License-Identifier: GPL-3.0-or-later
// fair_walks.py lays one 42 cm border around the *union* of all finishes.
// Turn down its exposed lip to meet grade, without drawing across entrances
// or changing the surveyed top. The depth, soil tint and wear are estimates.
export function closeWalkEdge(layers, { coords, indices, positions, normals, uv, flags }) {
  const count = coords.length / 2;
  const inner = new Set();
  const key = (a,i) => a[i]+','+a[i+1];
  for (const layer of layers) {
    if (layer.finish === 'edging') continue;
    for (let i=0; i<layer.coords.length; i+=2) inner.add(key(layer.coords,i));
  }

  // Cancel reversed edges of neighbouring triangles. Keep the original
  // counter-clockwise winding in east/north, including around holes.
  const sides = new Set();
  function edge(i,j) {
    if (i !== j && !sides.delete(j*count+i)) sides.add(i*count+j);
  }
  for (let t=0; t<indices.length; t+=3) {
    const i=indices[t], j=indices[t+1], k=indices[t+2];
    edge(i,j);
    edge(j,k);
    edge(k,i);
  }

  const colors = [], outside = new Uint8Array(count);
  for (let i=0; i<count; i++) {
    if (inner.has(key(coords,2*i))) {
      colors.push(1,1,1);
    } else {
      outside[i]=1;
      // Earth carried onto the edge varies slowly along the perimeter.
      const soil=.14+.045*Math.sin(positions[3*i]*.74+positions[3*i+2]*.81);
      colors.push(1-soil,1-soil*1.22,1-soil*1.5);
    }
  }

  for (const side of sides) {
    const i=Math.floor(side/count), j=side%count;
    if (!outside[i] && !outside[j]) continue;
    const de=positions[3*j]-positions[3*i], dn=positions[3*i+2]-positions[3*j+2];
    const length=Math.hypot(de,dn);
    if (!length) continue;
    // Fold the existing UVs over the lip. Duplicate rim vertices so the
    // vertical face shades independently of the level walking surface.
    const drop=.105; // surface is 82 mm above grade, bury the last 23 mm
    const du=(uv[2*j+1]-uv[2*i+1])*drop/length;
    const dv=(uv[2*i]-uv[2*j])*drop/length;
    const start=flags.length;
    for (const v of [i,j]) {
      for (let lower=0; lower<=1; lower++) {
        positions.push(positions[3*v],positions[3*v+1]-lower*drop,positions[3*v+2]);
        normals.push(dn/length,0,de/length);
        uv.push(uv[2*v]+lower*du,uv[2*v+1]+lower*dv);
        flags.push(1);
        const shade=lower?.34:.92;
        colors.push(shade,shade,shade);
      }
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
  return colors;
}
