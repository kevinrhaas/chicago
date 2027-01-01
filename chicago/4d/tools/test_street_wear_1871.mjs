// SPDX-License-Identifier: GPL-3.0-or-later
// T-4849. Exercise the actual old and new pine painters without a browser.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,next) {
  if (s === 'three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const { paintSurface, SURFACES } = await import('../renderers/web/js/street-surfaces-1871.js');

// Record the contours and splits sent to each of the two canvases.
function canvas() {
  let path;
  const blocks=[], splits=[], grit=[];
  const ctx={
    beginPath(){ path=[]; },
    moveTo(x,y){ path.push([x,y]); }, lineTo(x,y){ path.push([x,y]); },
    closePath(){}, clip(){}, save(){}, restore(){}, rect(){}, fillRect(){}, arc(){},
    ellipse(x,y,r,b){ if (Math.abs(b/r-.73)<1e-9) grit.push([x,y,r]); },
    fill(){ if(path.length) blocks.push(path); },
    stroke(){ if(path.length) splits.push(path); },
  };
  return {blocks,splits,grit,getContext:()=>ctx};
}
const doc = {createElement:canvas};
for(const px of [256,512]) {
  const {color,height}=paintSurface('woodblock',px,doc);
  const {blocks,splits,grit}=color;
  assert.equal(color.width,px);
  assert.equal(height.height,px);
  assert.deepEqual(height.blocks,blocks);
  assert.deepEqual(height.splits,splits);
  assert.deepEqual(height.grit,grit);
  assert(grit.length>300 && splits.length>30 && blocks.length>450);
  assert.deepEqual(paintSurface('woodblock',px,doc).color.blocks,blocks);

  const courses = new Set(), pitch = px / (SURFACES.woodblock.metres / .1);
  let wraps = 0;
  for(let i=0;i<blocks.length;i+=3){
    const edge=blocks[i], crown=blocks[i+2];
    const k=Math.floor(edge[0][0]/pitch);
    courses.add(k);
    // Outer edge, rubbed shoulder and top stay inside one three-inch block.
    // The two sides must never cross, even at the most worn corners.
    for(let j=0;j<edge.length/2;j++){
      const t=edge.length-1-j;
      assert(edge[j][0] >= (k+.12)*pitch-1e-6 && edge[t][0] <= (k+.88)*pitch+1e-6);
      assert(edge[j][0] < crown[j][0] && crown[j][0] < crown[t][0] && crown[t][0] < edge[t][0]);
    }
    if(edge[0][1]<0) {
      const other=blocks[i-3];
      assert(edge.every(([x,y],j)=>x===other[j][0] && Math.abs(y+px-other[j][1])<1e-6));
      wraps++;
    }
  }
  assert.equal(courses.size,20);
  assert(wraps>=16);
  const fresh=paintSurface('samuels',px,doc);
  assert.equal(fresh.color.blocks.length,0,'the square Samuels blocks keep their edges');
  assert.equal(fresh.height.splits.length,0,'no deep split in the newer work');
  console.log('PASS',px,'px,',courses.size,'courses,',wraps,'wrapped blocks,',splits.length,'splits');
}
