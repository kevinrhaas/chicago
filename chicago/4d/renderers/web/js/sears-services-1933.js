// SPDX-License-Identifier: GPL-3.0-or-later
// T-4665. Official Guide pp. 101, 141. The services are documented at Sears,
// the interior layout and fittings are illustrative. See SEARS-SERVICES.md.
export function searsServices({xy,panel},frame,word,datum,api,center,depth,dx) {
  const wood='#79513b', edge='#50372d', ink='#1f3753', paper='#fff1cd';
  const back=depth-1.32, left=center-1.34, right=center+1.34;
  // Short views through the two door lights. Close the reveals before the
  // tower shaft. Both leaves still stop the walker at the original threshold.
  panel(left,right,1.14,3.27,'#a9a18e',back);
  api.strip(xy(left,depth),xy(left,back),datum+1.14,datum+3.27,edge);
  api.strip(xy(right,back),xy(right,depth),datum+1.14,datum+3.27,edge);
  for (const y of [1.14,3.27]) {
    const [a,b]=y===1.14 ? [left,right] : [right,left];
    api.strip(xy(a,depth),xy(b,depth),datum+y,datum+y,wood,xy(b,back),xy(a,back));
  }
  const services=dx<0 ? ['PARCELS','WRAPS'] : dx>0 ? ['TELEPHONE','TELEGRAPH'] : ['ROOM','LISTING'];
  for (const [i,label] of services.entries()) {
    const x=center+(i ? .65 : -.65);
    const bay=frame(xy(x-.62,back),xy(x+.62,back));
    const box=(a,b,lo,hi,tint,d)=>bay.ledge(.62+a,.62+b,lo,hi,tint,d,edge);
    const board=(text,y,width)=>{
      box(-.61,.61,y-.05,y+.18,ink,.34);
      word(bay,text,.62-width/2,y,.125,paper,{width,gap:.022,depth:.35,inlay:true});
    };
    board(label,2.77,Math.min(1.06,label.length*.14));
    box(-.61,.61,1.14,1.72,wood,.67);
    box(-.62,.62,1.72,1.78,edge,.74);
    if (label==='TELEPHONE') {
      // A wall telephone with separate receiver, hook and speaking cup.
      box(-.39,.39,1.79,2.68,wood,.08);
      box(-.1,.2,1.86,2.49,'#20262c',.19);
      box(-.21,-.09,2.34,2.37,paper,.22);
      // Turn the speaking cup toward the visitor and the receiver downward.
      const steps=api.light ? 10 : 18;
      function turn(profile,receiver) {
        function pt(t,r,d) {
          const u=r*Math.cos(t), v=r*Math.sin(t);
          return receiver ? [xy(x-.21+u,back+.21+v),datum+d]
            : [xy(x+.05+u,back+d),datum+2.28+v];
        }
        for (let k=1;k<profile.length;k++) {
          const [r0,d0]=profile[k-1], [r1,d1,color]=profile[k];
          for (let j=0;j<steps;j++) {
            const a=2*Math.PI*j/steps, b=2*Math.PI*(j+1)/steps;
            const p=pt(a,r0,d0), q=pt(b,r0,d0), m=pt(a,r1,d1), n=pt(b,r1,d1);
            for (const point of [p,q,n,p,n,m]) api.vertex(...point,color);
          }
        }
      }
      const hard='#171e26', rim='#7a8381';
      turn([[.045,.18],[.043,.24,hard],[.087,.31,hard],[.086,.33,rim],
        [.071,.33,hard],[.03,.28,ink],[.001,.28,hard]],false);
      turn([[.001,2.42],[.035,2.40,hard],[.03,2.2,ink],[.066,2.12,hard],
        [.066,2.09,rim],[.001,2.09,hard]],true);
      box(-.23,-.19,2.34,2.37,paper,.18);
      if (!api.light) {
        for (let j=0;j<16;j++) {
          const point=t=>xy(x-.203+.16*t,back+.215);
          const y=t=>datum+2.1-.247*Math.sin(t*Math.PI);
          const a=j/16, b=(j+1)/16;
          const p=point(a), q=point(b), l=y(a), h=y(b);
          for (const [v,z] of [[p,l],[q,h],[q,h+.019],[p,l],[q,h+.019],[p,l+.019]]) api.vertex(v,z,hard);
        }
        box(-.065,.165,1.93,2.04,paper,.20);
      }
    } else if (dx<0) {
      // Ticketed packages on two tiers of the checking rack.
      for (const y of [1.86,2.27]) {
        box(-.58,.58,y,y+.04,edge,.41);
        for (const j of [-1,1]) {
          const u=.26*j, top=y+(i===0 ? .32 : .23);
          box(u-.21,u+.21,y+.04,top,j<0 ? '#b38a56' : '#84674f',.33);
          box(u-.012,u+.012,y+.04,top,paper,.34);
          if (!api.light) box(u+.05,u+.13,y+.1,y+.17,paper,.35);
        }
      }
    } else {
      // Listing sheets and telegram forms, each with a writing ledge.
      box(-.43,.43,1.89,2.58,edge,.07);
      for (const u of [-.19,.19]) {
        box(u-.16,u+.16,1.94,2.53,paper,.085);
        if (!api.light) for(let k=0;k<6;k++) {
          const z=2.45-.085*k;
          box(u-.13,u+.1,z,z+.012,ink,.096);
        }
      }
      bay.ledge(.24,.59,1.78,1.82,paper,.55,paper);
      if (label==='ROOM') {
        box(-.4,.4,1.36,1.6,ink,.68);
        word(bay,'FREE',.35,1.42,.115,paper,{width:.54,gap:.024,depth:.69,inlay:true});
      }
    }
  }
}
