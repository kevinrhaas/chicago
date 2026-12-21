// SPDX-License-Identifier: GPL-3.0-or-later
// Jarvis, The East Indian Palace and The Western Section of Midway
// Plaisance, 1893. The two faces have opposite hands, not reversed text.
import { lettering } from './fair-signs-1893.js';

export function toiletSign({quad,light}) {
  const paint='#eee5cd', end='#d8cdb3', ink='#302b28';
  function timber(w,y,h,d) {
    const corner=[[-w,d],[w,d],[w,-d],[-w,-d]];
    const rim=v=>corner.map(([x,z])=>[x,v,z]);
    const foot=rim(y),top=rim(h);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(foot[i],foot[j],top[j],top[i],i%2?end:paint);
    }
    quad(...top,end);
    if(y>0)quad(...foot.reverse(),end);
  }
  timber(.025,0,1.2,.025);
  timber(.54,1.2,1.5,.015);
  for(const side of [1,-1]){
    // Rotate the lettering with the field. Keep the hand at the
    // same physical end, pointing south as seen from both approaches.
    const at=([x,y],z)=>[side*x,y,side*z];
    function stroke(c,...points){
      const front=points.map(p=>at(p,.017));
      quad(...front,c);
      if(light)return;
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        quad(at(points[i],.015),at(points[j],.015),front[j],front[i],c);
      }
    }
    const west=side===1;
    lettering(stroke,'TOILET FOR MEN & WOMEN',west?-.144:.116,1.409,0,.733,.061,ink);
    const left=west?-.51:-.175;
    lettering(stroke,'MANNER & FRAUEN',left+.294,1.32,0,.588,.061,ink);
    lettering(stroke,'HOMMES & FEMMES.',left+.307,1.232,0,.614,.061,ink);
    for(const x of [left+.064,left+.082]){
      stroke(ink,[x,1.389],[x+.01,1.389],[x+.01,1.4],[x,1.4]);
    }
    pointingHand(stroke,ink,side,.262,1.276,.0023);
  }
}

export function pointingHand(stroke,ink,side,offset,bottom,scale) {
  // Printer's hand. Trace the cuff, extended index and folded
  // fingers as dark outlines with the board paint showing through.
  function pen(w,...line){
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1],[u,v]=line[i];
      const k=w/(2*Math.hypot(u-x,v-y)),dx=(u-x)*k,dy=(v-y)*k;
      const p=(a,b)=>[side*(offset+scale*a),bottom+scale*b];
      const band=[p(x-dx+dy,y-dy-dx),p(u+dx+dy,v+dy-dx),
                  p(u+dx-dy,v+dy+dx),p(x-dx-dy,y-dy+dx)];
      stroke(ink,...side>0?band:band.reverse());
    }
  }
  pen(3,[4,6],[14,32],[23,29],[13,3],[4,6]);
  pen(2,[21,27],[29,30],[39,40],[55,46],[92,55],[98,54],[99,51],
    [94,48],[62,38],[66,34],[64,29],[66,26],[64,21],[60,20],
    [61,16],[57,12],[52,12],[50,8],[40,7],[24,13],[17,12]);
  pen(3,[7,7],[15,29]);
  pen(2,[64,29],[51,29],[48,32],[46,27],[39,24]);
  pen(2,[60,20],[49,21],[45,25],[47,29]);
  pen(2,[52,12],[45,15],[43,19],[48,21]);
  pen(2,[46,39],[54,37],[51,30]);
}
