// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716. Print the small flat details once in the unused rows and columns
// beside the district windows. Coordinates use the original 256 px UV unit.
// No browser font, downloaded image or second draw call.
import { lettering } from './fair-signs-1893.js';

const slots={
  'POST OFFICE':[5,260,246,54], 'MONEY ORDERS':[5,323,246,54],
  'REGISTRY':[5,386,246,54], 'STAMPS':[5,449,246,54],
  stamps:[264,6,304,244], envelopes:[578,6,184,144], sheet:[578,162,184,86],
  mail:[264,261,490,159], floor:[264,434,120,72],
};

export function printedPanel(vertex,datum,points,slot) {
  const [x,y,w,h]=slots[slot];
  const uv=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  for(const i of [0,1,2,0,2,3]){
    const [p,rise]=points[i], [u,v]=uv[i];
    vertex(p,datum+rise,'#ffffff',u/256,v/256);
  }
}

export function paintPostalAtlas(bytes,width) {
  const linear=Array.from({length:256},(_,i)=>{
    const s=i/255;
    return Math.round(255*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4));
  });
  function fill(x,y,w,h,color) {
    const c=parseInt(color.slice(1),16);
    const r=linear[c>>16], g=linear[(c>>8)&255], b=linear[c&255];
    for(let j=Math.round(y);j<Math.round(y+h);j++) {
      let off=4*(width*j+Math.round(x));
      for(let i=Math.round(x);i<Math.round(x+w);i++) {
        bytes[off++]=r;bytes[off++]=g;bytes[off++]=b;bytes[off++]=255;
      }
    }
  }
  // Scan each stroke of the same Roman lettering used on the outside signs.
  function stroke(color,...path) {
    const ys=path.map(p=>p[1]);
    for(let y=Math.round(Math.min(...ys));y<Math.round(Math.max(...ys));y++) {
      const cuts=[];
      for(let i=0;i<path.length;i++) {
        const [x0,y0]=path[i],[x1,y1]=path[(i+1)%path.length];
        if((y0>y+.5)!==(y1>y+.5)) cuts.push(x0+(x1-x0)*(y+.5-y0)/(y1-y0));
      }
      cuts.sort((a,b)=>a-b);
      for(let j=1;j<cuts.length;j+=2)fill(cuts[j-1],y,cuts[j]-cuts[j-1],1,color);
    }
  }
  const paper='#fcf2d2',oak='#b18d65',ink='#25221d';
  const colors=['#934343','#335d75','#807044','#5a375b','#31574a'];
  for(const [name,[x,y,w,h]] of Object.entries(slots)) {
    if(name==='floor'){
      fill(x-3,y-3,w+6,h+6,oak);
      for(let i=0;i<4;i++)fill(x,y+i*h/4,w,1,'#765037');
    } else if(name==='mail'){
      fill(x-3,y-3,w+6,h+6,ink);
      for(let j=0;j<10;j++) for(let k=0;k<6;k++) {
        if((3*j+k)%5===0)continue;
        const left=x+(j+.10)*w/10, base=y+(k+.04)*h/6;
        for(let l=0;l<=((k+2*j)%5);l++)fill(left,base+l*3,w*.073,2.6,paper);
      }
    } else if(['stamps','envelopes','sheet'].includes(name)){
      fill(x-3,y-3,w+6,h+6,paper);
      const [cols,rows]=name==='stamps'?[16,10]:name==='sheet'?[9,5]:[3,6];
      const dx=w/cols,dy=h/rows;
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        const u=x+i*dx,v=y+j*dy;
        const pigment=colors[(Math.min(i,cols-1-i)+Math.min(j,rows-1-j))%colors.length];
        if(name==='envelopes') {
          fill(u+2,v+2,dx-4,dy-4,oak);
          fill(u+3,v+3,dx-6,dy-6,'#e4d4b3');
          fill(u+dx-11,v+dy-10,6,5,pigment);
        } else {
          const dye=name==='sheet'?colors[0]:pigment;
          fill(u+2,v+2,dx-4,dy-4,dye);
          fill(u+4,v+4,dx-8,dy-8,paper);
          fill(u+5,v+5,dx-10,dy-10,dye);
          fill(u+7,v+7,dx-14,dy-14,'#e4d4b3');
        }
      }
    } else {
      fill(x-3,y-3,w+6,h+6,'#284641');
      for(const t of [y+2,y+h-4])fill(x,t,w,2,'#c8a356');
      lettering(stroke,name,x+w/2,y+.23*h,0,.86*w,.54*h,paper,'roman');
    }
  }
}
