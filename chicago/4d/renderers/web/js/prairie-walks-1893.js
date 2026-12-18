// SPDX-License-Identifier: GPL-3.0-or-later
// T-4271. The 1892 Picturesque Chicago plate faces south from Eighteenth.
// Its walk, grass strip with elm trunks near the curb, pale raised curb and
// occasional carriage walks are extrapolated along Prairie. All dimensions
// are estimates. The renderer grows the stems through street-trees.js.
import * as THREE from 'three';

const lerp = ([x,y],[u,v],t) => t === 1 ? [u,v] : [x+(u-x)*t, y+(v-y)*t];
const distance = ([x,y],[u,v]) => Math.hypot(x-u,y-v);
const palette = hexes => hexes.map(hex => new THREE.Color(hex));
const slabs = palette([0xbfb7a4, 0xc6bdab, 0xbfb9a9, 0xc3baa7, 0xc8c0b0]);
const turf = palette([0x788652, 0x7c8a55, 0x778450, 0x808957]);
const [curb, joint, edge] = palette([0xd1cabc, 0x948c7e, 0x918779]);
const reveal = .12;

export function addPrairieWalks(out, ground, confidence, meshes, detail) {
  const positions = [], colors = [], stems = [];
  const at = ([e,n], lift = reveal) => [e, ground(e,n)+lift, -n];
  const foot = ([x,y,z]) => [x, y-reveal-.02, z];
  function quad(a,b,c,d,tone) {
    for (const p of [a,b,c,a,c,d]) {
      positions.push(...p);
      colors.push(tone.r,tone.g,tone.b);
    }
  }

  // A run has four walk corners and two outer curb points, in local metres.
  // Fit a continuous section through the six points, mitering at block ends.
  const ends = new Map();
  function end(section, reverse = false) {
    const key = JSON.stringify([section[0],section[3]]);
    if (ends.has(key)) ends.delete(key);
    else ends.set(key,reverse ? section.slice().reverse() : section);
  }
  for (const face of out.doc.prairie_walks) {
    for (const [a,b,c,d,e,f] of face.runs) {
      const length = distance(e,f);
      const panels = Math.ceil(length / (detail === 'light' && face.street !== 'prairie' ? 2.8 : 1.52));
      const section = t => {
        const walk = lerp(d,c,t), street = lerp(e,f,t);
        return [at(lerp(a,b,t)), at(walk), at(lerp(walk,street,.88)), at(street)];
      };
      let start = section(0);
      end(start);
      const prairie = face.street === 'prairie';
      const phase = Math.abs(Math.round(a[0]*13+a[1]*3));
      // Derive carriage walks and trees from the same spacing. Keep the
      // stems off the paving and out of the sightline at each Prairie stop.
      const crossings = new Set();
      if (prairie) {
        let s = 7 + phase%4;
        for (let i=0; s < length-6; i++) {
          const t = s/length;
          const [x,y] = lerp(lerp(d,c,t), lerp(e,f,t), .69);
          if (Math.abs(y+3229)>2.5 && Math.abs(y+3629)>2.5) {
            stems.push({ e:x, n:y, y:ground(x,y), h:12.5+1.5*Math.sin(phase+i*2.4) });
          }
          s += 9.1+1.1*Math.sin(i*2+phase);
          if (i%3 === 1 && s<length-4) crossings.add(Math.floor((s-4.5)/length*panels));
        }
      }
      for (let i=0; i<panels; i++) {
        const stop = section((i+1)/panels);
        const k = phase + i*17 + Math.floor(i/3);
        const flag = slabs[k%slabs.length];
        // In full detail the narrow joint is part of the paving. No overlaid decals.
        if (detail !== 'light' && i>0) {
          const seam = section((i+.012)/panels);
          quad(start[0],start[1],seam[1],seam[0],joint);
          quad(seam[0],seam[1],stop[1],stop[0],flag);
        } else quad(start[0],start[1],stop[1],stop[0],flag);
        quad(start[1],start[2],stop[2],stop[1],crossings.has(i) ? flag : turf[k%turf.length]);
        quad(start[2],start[3],stop[3],stop[2],curb);
        quad(stop[3],start[3],foot(start[3]),foot(stop[3]),edge);
        quad(start[0],stop[0],foot(stop[0]),foot(start[0]),edge);
        start = stop;
      }
      end(start,true);
    }
  }
  // Only exposed district ends need a vertical cap. Internal corners share a seam.
  for (const section of ends.values()) {
    for (let i=1; i<section.length; i++) {
      const a=section[i-1], b=section[i];
      quad(b,a,foot(a),foot(b),edge);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
  confidence?.patch(mat);
  const mesh = new THREE.Mesh(geo,mat);
  mesh.name='context:fair:prairie-walks';
  mesh.receiveShadow=true;
  meshes.push(mesh);
  out.group.add(mesh);
  out.census.triangles+=positions.length/9;
  out.census.trees=stems.length;
  out.treeStems=()=>stems;
}
