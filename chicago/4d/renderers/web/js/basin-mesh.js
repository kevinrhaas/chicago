// Local, metre-scale shapes for the sculpture groups. Keep repeated small solids
// in one indexed mesh per group, with vertex colours and smooth curved normals.
import * as THREE from 'three';

export function sculpture() {
  const xyz = [], normals = [], colors = [], indices = [], jets = [];
  const palette = new Map(), samples = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), euler = new THREE.Euler();

  function point(x, y, z, normal, tint) {
    let rgb = palette.get(tint);
    if (!rgb) {
      rgb = new THREE.Color(tint);
      palette.set(tint, rgb);
    }
    xyz.push(x, y, z);
    normals.push(normal.x, normal.y, normal.z);
    colors.push(rgb.r, rgb.g, rgb.b);
    return xyz.length / 3 - 1;
  }
  function face(p, r, s, color, t, opposite=color) {
    a.fromArray(r).sub(v.fromArray(p));
    b.fromArray(s).sub(v);
    n.crossVectors(a, b);
    if (n.lengthSq() < 1e-18) return;
    n.normalize();
    const i = point(...p, n, color);
    point(...r, n, color);
    point(...s, n, opposite);
    indices.push(i, i+1, i+2);
    if (t) {
      point(...t, n, opposite);
      indices.push(i, i+2, i+3);
    }
    return i;
  }
  function tri(p, r, s, color) { face(p, r, s, color); }
  function quad(p, r, s, t, color, opposite) { return face(p, r, s, color, t, opposite); }

  function box([x,y,z], [sx,sy,sz], color, yaw=0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const base = [[-1,1],[1,1],[1,-1],[-1,-1]].map(([u,w]) =>
      [x+(u*sx*c+w*sz*s)/2, y-sy/2, z+(w*sz*c-u*sx*s)/2]);
    const top = base.map(([u,h,w])=>[u,h+sy,w]);
    quad(...top, color);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(base[i],base[j],top[j],top[i],color);
    }
    quad(...base.reverse(),color);
  }

  // Unit circle starting at the front. The positive tangent points to the right.
  function ring(sides) {
    if (!samples.has(sides)) samples.set(sides, Array.from({length:sides}, (_,i)=>{
      const theta = i*2*Math.PI/sides;
      return [Math.sin(theta),Math.cos(theta)];
    }));
    return samples.get(sides);
  }
  function join(i, sides, lower, upper) {
    for (let k=0;k<sides;k++) {
      const j=i+k, l=i+(k+1)%sides;
      if (lower) indices.push(j,l,l+sides);
      if (upper) indices.push(j,l+sides,j+sides);
    }
  }
  // Rings follow the surface, e.g. from the shoulder to the wrist. Share
  // each vertex across its neighbours so the bend has no faceted seams.
  function loft(rows,color) {
    const sides = rows[0].length;
    for (let j=0; j<rows.length; j++) {
      const row=rows[j], lo=rows[j-1] ?? row, hi=rows[j+1] ?? row;
      const start=xyz.length/3;
      for (let i=0; i<sides; i++) {
        a.fromArray(row[(i+1)%sides]).sub(v.fromArray(row[(i+sides-1)%sides]));
        b.fromArray(hi[i]).sub(v.fromArray(lo[i]));
        n.crossVectors(a,b).normalize();
        point(...row[i],n,color);
      }
      if (j) join(start-sides,sides,true,true);
    }
  }

  function profile([x,y,z], rows, color, sides, rot) {
    sides = sides ?? 16;
    for (let k=1;k<rows.length;k++) {
      const [lo,r0,w0=r0] = rows[k-1], [hi,r1,w1=r1] = rows[k];
      const start = xyz.length/3;
      for (const [dy,r,w=r] of [rows[k-1],rows[k]]) {
        for (const [s,c] of ring(sides)) {
          v.set(s*r,dy,c*w);
          const u = r || r0 || r1, t = w || w0 || w1;
          n.set(t*s*(hi-lo),t*s*s*(r0-r1)+u*c*c*(w0-w1),u*c*(hi-lo)).normalize();
          if (rot) { v.applyQuaternion(rot); n.applyQuaternion(rot); }
          point(x+v.x,y+v.y,z+v.z,n,color);
        }
      }
      join(start,sides,r0>0,r1>0);
    }
  }
  function rod(p, end, r0, r1, color, sides=8, caps=true) {
    a.fromArray(end).sub(v.fromArray(p));
    const len = a.length();
    if (len<1e-7) return;
    q.setFromUnitVectors(b.set(0,1,0),a.normalize());
    const rows=[[0,r0],[len,r1]];
    if (caps && r0) rows.unshift([0,0]);
    if (caps && r1) rows.push([len,0]);
    profile(p,rows,color,sides,q);
  }
  function oval([x,y,z], [rx,ry,rz], color, sides=10, stacks=6, rotation) {
    if (rotation) q.setFromEuler(euler.fromArray(rotation));
    for (let j=0;j<=stacks;j++) {
      const angle=Math.PI*(j/stacks-.5);
      const h=Math.sin(angle),r=(j===0||j===stacks)?0:Math.cos(angle);
      const start=xyz.length/3;
      for (const [s,c] of ring(sides)) {
        v.set(rx*r*s,ry*h,rz*r*c);
        n.set(r*s/rx,h/ry,r*c/rz).normalize();
        if (rotation) { v.applyQuaternion(q); n.applyQuaternion(q); }
        point(x+v.x,y+v.y,z+v.z,n,color);
      }
      if (j) join(start-sides,sides,j>1,j<stacks);
    }
  }
  function geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    geo.setIndex(indices);
    return geo;
  }
  return {tri,quad,box,rod,oval,loft,lathe:profile,geometry,jets,count:()=>xyz.length/3,
    jet:(start,end,height,radius,bank)=>jets.push({start,end,height,radius,bank})};
}
