// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';

// J. F. Jarvis, Electrical Building, Library of Congress 2022654065.
// The whole board lists to the right in the stereo pair's foreground.
// Unit height, face toward +Z. The concealed fastening is inferred.
export function lawnSign({quad,light}) {
  const angle=22*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
  const half=.475, rise=.25, center=1-half*s-rise*c;
  const board=(x,y,z)=>[x*c-y*s,center+x*s+y*c,z];
  const pale='#e5dbc1', heart='#9e815f', edge='#b9a987', ink='#382e27';
  function panel(point,x,y,w,h,z,d,front,back,side) {
    function corners(t) {
      return [point(x,y,t),point(x+w,y,t),point(x+w,y+h,t),point(x,y+h,t)];
    }
    const a=corners(z), b=corners(z+d);
    quad(a[3],a[2],a[1],a[0],back);
    quad(...b,front);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(a[i],a[j],b[j],b[i],side);
    }
  }
  panel((x,y,z)=>[x,y,z],-.032,0,.064,center+.19,-.078,.06,'#6a5540','#806546',heart);
  panel(board,-half,-rise,2*half,2*rise,-.018,.036,pale,edge,heart);

  // The heading arches above a narrow line. The large final word has
  // wider tracking and ends in a clearly visible full stop.
  function paint(color,a,b,c,d) {
    quad(board(...a),board(...b),board(...c),board(...d),color);
  }
  const z=.022;
  [...'PLEASE'].forEach((letter,i)=>{
    const x=(i-2.5)*.108, y=.118-.48*x*x, tilt=-.96*x;
    function curve([u,v,t]) {
      return [x+u*Math.cos(tilt)-v*Math.sin(tilt),y+v*Math.cos(tilt)+u*Math.sin(tilt),t];
    }
    lettering((color,...pts)=>paint(color,...pts.map(curve)),letter,0,0,z,.069,.082,ink);
  });
  lettering(paint,'KEEP',-.268,-.036,z,.283,.094,ink);
  lettering(paint,'OFF',.029,-.036,z,.204,.094,ink);
  lettering(paint,'THE',.307,-.036,z,.209,.094,ink);
  [...'GRASS'].forEach((letter,i)=>lettering(paint,letter,-.35+i*.157,-.19,z,.107,.115,ink));
  lettering(paint,'.',.379,-.19,z,.024,.115,ink);
  if(!light) for(const y of [-.06,.08]) {
    panel(board,y*s/c-.006,y-.006,.012,.012,.018,.006,'#aa977a',edge,heart);
  }
}
