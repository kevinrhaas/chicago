// SPDX-License-Identifier: GPL-3.0-or-later
import * as THREE from 'three';

// The facade modules give their windows, metalwork and scenery distinct
// pigments. Match those values in the same working colour space as the mesh.
// This keeps blue enamel lettering and dark door recesses out of the glass.
export function pigmentKey(r,g,b) {
  return Math.round(r*1023)*1048576+Math.round(g*1023)*1024+Math.round(b*1023);
}
export function pigments(list) {
  return new Set(list.map(hex=>{
    const {r,g,b}=new THREE.Color(hex);
    return pigmentKey(r,g,b);
  }));
}
