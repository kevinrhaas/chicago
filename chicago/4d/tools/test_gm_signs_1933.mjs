#!/usr/bin/env node
// Check the actual raised lettering on each 1933 GM showroom bay.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {drawGeneralMotors,GM_BAYS}=await import('../renderers/web/js/exhibition-facades-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const gm=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='general_motors');
const hall=gm.parts[0].pts;
const signs=[
  [12,'WINTON ENGINES'], [13,'TRUCKS'], [14,'CADILLAC'], [14,'LA SALLE'],
  [14,'PONTIAC'], [16,'CHEVROLET'], [16,'OLDSMOBILE'], [17,'BUICK'], [18,'FRIGIDAIRE']
];
// T-4634: chords that carry more than one name, as [start, end] of the clear panel.
const shared=w=>{
  const [p,q]=GM_BAYS.north, [s,m]=GM_BAYS.south;
  return {CADILLAC:[.97,p-.45],'LA SALLE':[p+.45,q-.45],PONTIAC:[q+.45,w],CHEVROLET:[s,m-.45],OLDSMOBILE:[m+.45,w]};
};
const eps=1e-6;

// Each triangle on the sign face covers an interval along its own chord.
// Merge touching intervals to measure the ink, including the narrow I.
function lettering(vertices,j) {
  const [e,n]=hall[j], [endE,endN]=hall[j+1];
  const de=endE-e, dn=endN-n, w=Math.hypot(de,dn);
  const spans=[];
  for(let i=0;i<vertices.length;i+=3) {
    const tri=vertices.slice(i,i+3);
    if(!tri.every(([x,y])=>Math.abs(((x-e)*dn-(y-n)*de)/w-.18)<eps)) continue;
    const xs=tri.map(([x,y])=>((x-e)*de+(y-n)*dn)/w);
    spans.push([Math.min(...xs),Math.max(...xs)]);
  }
  const boxes=[];
  for(const [left,right] of spans.sort((a,b)=>a[0]-b[0])) {
    const last=boxes.at(-1);
    if(last && left<=last[1]+eps) last[1]=Math.max(last[1],right);
    else boxes.push([left,right]);
  }
  return {boxes,w};
}

for(const light of [false,true]) {
  const vertices=[];
  drawGeneralMotors(gm,0,-1,{
    light,strip(){},slab(){},
    vertex(p,h,tint) { if(tint==='#292628' && h>=7 && h<9) vertices.push(p); }
  });
  assert.equal(vertices.length%3,0);
  for(const [j,name] of signs) {
    const {boxes,w}=lettering(vertices,j);
    const [start,end]=shared(w)[name] ?? [.97,w];
    const glyphs=boxes.filter(([a,b])=>a>=start && b<=end);
    const indices=[...name.matchAll(/\S/g)].map(m=>m.index);
    assert.equal(glyphs.length,indices.length,name+' visible letters');
    const margin=glyphs[0][0]-start;
    assert(Math.abs(end-glyphs.at(-1)[1]-margin)<eps,name+' centred between piers');
    const gap=glyphs[1][0]-glyphs[0][1];
    for(let k=1;k<glyphs.length;k++) {
      const space=indices[k]-indices[k-1]>1 ? 1.51/2 : 0;
      const actual=glyphs[k][0]-glyphs[k-1][1];
      assert(Math.abs(actual-gap-space)<eps,name+' gap before '+name[indices[k]]);
    }
  }
}
console.log('1933 GM showroom: all nine names centred and evenly spaced in full and light detail.');
