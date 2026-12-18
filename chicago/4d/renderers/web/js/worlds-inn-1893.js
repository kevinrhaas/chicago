// SPDX-License-Identifier: GPL-3.0-or-later
// World's Inn. Compare the illustrated ad in A Week at the Fair, p. 10,
// with the Tribune's 300 ft frontage and eight open-ended 240 ft wings.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

export function worldsInn(site,ground,material,light) {
  const {e,n,w,d,id}=site;
  const g=sculpture(), datum=ground(e,n);
  const tile='#d3bd9e', terracotta='#aa7351', cream='#f1e2c2', stone='#887961';
  const iron='#494644', slate='#686465', oak='#72492d';
  const lights=['#53616a','#383e47','#615e57','#45463e','#455360'];
  const box=(x,y,z,a,b,c,tint)=>g.box([x,y,z],[a,b,c],tint);
  const front=d-240*.3048, wing=25*.3048, spacing=(w-wing)/7;
  const xy=(x,z)=>[e-w/2+x,n+d/2-z];
  const pts=[xy(w,0),xy(0,0),xy(0,d)];
  const roof=7.73;

  // Each repeated range contributes its actual outline to the collision
  // polygon. Leave the seven courts accessible from the south.
  for(let i=0;i<8;i++) {
    const x=i*spacing, mid=x+wing/2, z=(d+front)/2;
    if(i) pts.push(xy(x,front),xy(x,d));
    pts.push(xy(x+wing,d));
    if(i<7) pts.push(xy(x+wing,front));
    box(mid,(roof-.66)/2,z,wing,roof+.66,d-front,tile);
    box(mid,roof+.07,z,wing,.14,d-front,slate);
    box(mid,.11,z,wing+.02,.61,d-front,stone);
    box(mid,4,z,wing+.09,.15,d-front,cream);
    box(mid,roof-.12,z,wing+.16,.22,d-front,cream);
    for(const side of [-1,1]) {
      const outside=(side<0?i===0:i===7);
      for(let j=0;j<23;j++) for(let k=0;k<2;k++) {
        const u=front+(j+.5)*(d-front)/23, y=.94+3.72*k;
        const panel=(offset,half,b,h,c)=>{
          const p=mid+side*(wing/2+offset);
          g.quad([p,b,u-half],[p,b+h,u-half],[p,b+h,u+half],[p,b,u+half],c);
        };
        panel(.022,.56,y,2.2,lights[(j+3*i+k)%lights.length]);
        if(!light || outside) {
          panel(.042,.56,y+1.08,.078,cream);
          panel(.051,.69,y-.14,.13,terracotta);
        }
      }
    }
    for(const dx of [-2.26,0,2.26]) {
      for(let k=dx===0?1:0;k<2;k++) box(mid+dx,2.04+3.72*k,d-.023,1.12,2.2,.096,lights[i%5]);
    }
    box(mid,1.35,d-.026,1.12,2.86,.12,oak);
    box(mid,2.88,d-.055,1.56,.2,.29,cream);
    box(mid,1.93,d+.045,.81,1.11,.046,lights[1]);
    for(const s of [-1,1]) box(mid+s*(wing+1.12)/4,.15,d-.061,(wing-1.12)/2,.44,.143,stone);
    if(!light) for(const dx of [-3.43,3.43]) box(mid+dx,3.92,d-.041,.4,7.64,.16,cream);
  }

  // Two tiers of dark openings, a projecting centre and taller corner
  // accents are visible in the oblique illustration. The trim is inferred.
  const wall=1.43;
  box(w/2,(roof-.66)/2,(front+wall)/2,w,roof+.66,front-wall,tile);
  box(w/2,roof+.075,(front+wall)/2,w,.15,front-wall,slate);
  for(const [y,h,r,c] of [[.12,.61,.24,stone],[4,.25,.26,cream],[7.46,.28,.41,cream],[7.76,.16,.59,terracotta]])
    box(w/2,y,wall,w,h,r,c);
  const pane=(x,y,z,b,h,c)=>g.quad([x-b/2,y,z],[x-b/2,y+h,z],[x+b/2,y+h,z],[x+b/2,y,z],c);
  for(const sign of [-1,1]) {
    for(let i=0;i<13;i++) {
      const x=w/2+sign*(6.27+i*2.885);
      for(let k=0;k<2;k++) {
        const y=.94+k*3.72;
        pane(x,y-.05,wall-.02,1.79,2.35,oak);
        pane(x,y,wall-.04,1.52,2.17,lights[(i+k)%5]);
        pane(x,y+1.03,wall-.067,1.52,.08,cream);
        box(x,y-.09,wall-.13,2,.14,.33,cream);
        if(!light) {
          box(x,y+2.35,wall-.095,1.93,.17,.24,terracotta);
          for(const s of [-1,1]) box(x+s*.91,y+1.09,wall-.12,.16,2.34,.27,cream);
        }
      }
      box(x-sign*1.44,3.94,wall-.16,.23,7.26,.34,terracotta);
    }
  }
  for(const x of [2.1,w/2,w-2.1]) {
    const centre=x===w/2, width=centre?9.2:4.05, h=centre?9.5:8.58;
    box(x,(h-.66)/2,2.23,width,h+.66,3.46,terracotta);
    box(x,h,2.23,width+.11,.26,3.95,cream);
    box(x,4,2.23,width,.26,3.86,cream);
    for(const s of [-1,1]) {
      box(x+s*(width/2-.29),h/2,.34,.4,h,.4,cream);
      if(centre) {
        box(x+s*2.86,1.98,.29,.58,4,.52,cream);
        pane(x+s*1.075,.04,.42,2.11,3.7,oak);
        pane(x+s*1.075,.87,.39,1.65,2.42,lights[1]);
      }
    }
    if(centre) {
      box(x,3.78,.37,6.62,.17,.71,iron);
      box(x,3.54,.3,4.47,.12,.26,cream);
      for(const sign of [-1,1]) {
        box(x+sign*.24,1.17,.34,.066,.38,.12,cream);
        pane(x+sign*1.08,2.62,.36,1.69,.1,oak);
        if(!light) {
          box(x+sign*2.86,3.48,.34,.82,.28,.65,cream);
          box(x+sign*2.86,.23,.34,.72,.63,.65,stone);
        }
      }
    } else {
      pane(x,.81,.46,2.2,2.52,lights[1]);
      pane(x,.81,.42,.092,2.52,cream);
      pane(x,2.28,.4,2.2,.079,cream);
    }
    box(x,7.56,.43,width-.48,.17,.31,cream);
    if(!light) {
      const bays=centre?11:4, pitch=(width-1.07)/bays;
      for(let j=0;j<bays;j++) {
        const offset=(j+.5-bays/2)*pitch;
        box(x+offset,h-.35,.41,.22,.54,.29,cream);
      }
    }
    for(const offset of centre?[-2.46,0,2.46]:[0]) {
      pane(x+offset,4.61,.44,1.86,2.73,lights[2]);
      pane(x+offset,5.83,.41,1.86,.096,cream);
      pane(x+offset,4.61,.4,.11,2.73,cream);
    }
    g.lathe([x,0,2.23],[[h,1.86],[h+1.07,.31],[h+1.28,0]],slate,8);
    g.rod([x,h+1,2.23],[x,h+4.02,2.23],.082,.055,iron);
    g.oval([x,h+4.05,2.23],[.13,.2,.13],cream,6,4);
  }
  const mesh=new THREE.Mesh(g.geometry(),material);
  mesh.name='context:fair:'+id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.position.set(e-w/2,datum,-d/2-n);
  mesh.geometry.computeBoundingBox();
  return {piece:{mesh,owner:site},footprint:{id,pts,top:datum+mesh.geometry.boundingBox.max.y}};
}
