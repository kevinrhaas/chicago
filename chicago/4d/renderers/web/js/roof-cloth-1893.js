// SPDX-License-Identifier: GPL-3.0-or-later
// All cloth is cut flat. The shader supplies the direction, sag and folds.
// Every stripe, canton and reverse side shares the same stations along the
// fabric. Floating decals would separate or flicker as these flags turn.
export function flagPanels(face, pole, fly, top, height, light, options) {
  const {
    colors, bands=colors.length, canton, split=.4, stars=false,
    tip=1, edges, vertical=false, reverse=true,
  }=options;
  const dx=fly[0]-pole[0], dz=fly[1]-pole[1];
  const span=Math.hypot(dx,dz);
  const starField=canton && stars && !light;
  const panels=light ? 4 : 8;
  const hoist=starField ? 8 : Math.round(panels*split);
  const n=starField ? hoist+6 : panels;
  const blueRows=Math.ceil(bands/2);
  const u=i=>canton ? (i<=hoist ? split*i/hoist : split+(1-split)*(i-hoist)/(n-hoist)) : i/n;
  const v=j=>edges ? edges[j] : j/bands;
  function at(t,h) {
    const drop=.5+(h-.5)*(1+(tip-1)*t);
    return {
      xyz:[pole[0]+dx*t,top-height*drop,pole[1]+dz*t],
      wind:[pole[0],pole[1],span*t,span],
    };
  }
  function panel(color,a,b,c,d) {
    face(color,a,b,c,d);
    if(reverse) face(color,a,d,c,b);
  }
  // Street and Libbey standards have 44 pale flecks in six rows. Cut each one
  // directly into the blue field so the join follows the same fabric.
  function field(i,left,right) {
    for(let row=0;row<6;row++) {
      const p=(x,y)=>at(left+x*(right-left),(row+y)*v(blueRows)/6);
      const a=p(0,1), b=p(1,1), c=p(1,0), d=p(0,0);
      if(row>0 && row<5 && i===(row%2 ? 7 : 0)) {
        panel(canton,a,b,c,d);
        continue;
      }
      const f=p(.5,.71), g=p(.71,.5), h=p(.5,.29), k=p(.29,.5);
      panel(canton,a,b,g,f);
      panel(canton,b,c,h,g);
      panel(canton,c,d,k,h);
      panel(canton,d,a,f,k);
      panel(colors[1],f,g,h,k);
    }
  }
  for(let i=0;i<n;i++) {
    const l=u(i), r=u(i+1);
    const blue=canton && i<hoist;
    if(blue) {
      if(starField) field(i,l,r);
      else panel(canton,at(l,v(blueRows)),at(r,v(blueRows)),at(r,0),at(l,0));
    }
    for(let j=blue ? blueRows : 0;j<bands;j++) {
      const color=vertical ? colors[Math.floor(i*colors.length/n)] : colors[j%colors.length];
      const a=at(l,v(j+1)), b=at(r,v(j+1)), d=at(l,v(j));
      if(tip===0 && i===n-1) {
        face(color,a,b,d);
        if(reverse) face(color,a,d,b);
      } else {
        panel(color,a,b,at(r,v(j)),d);
      }
    }
  }
}

// District vertices take [east,north] and an absolute height. The three
// indexed specialist meshes instead pass local [x,z] directly to flagPanels.
export function roofFlag(vertex, [e,n], [u,v], top, height, light, options) {
  function face(color,...points) {
    const put=({xyz:[x,y,z],wind})=>vertex([x,-z],y,color,.94,.5,wind);
    put(points[0]); put(points[1]); put(points[2]);
    if(points[3]) { put(points[0]); put(points[2]); put(points[3]); }
  }
  flagPanels(face,[e,-n],[u,-v],top,height,light,options);
}
