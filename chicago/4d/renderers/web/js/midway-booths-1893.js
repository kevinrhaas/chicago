// SPDX-License-Identifier: GPL-3.0-or-later
// The 1893 register has paired tents at Cottage Grove (reference 11)
// and four groups of booths by the east railway approaches (12).
// Select those two areas only. The south service yards retain the
// independent generic stands. All use the same survey clearance.
export function midwayGate(e,n) {
  if(e>2580 && e<2620 && n>-11145 && n<-11080) return 'cottage';
  if(e>3900 && e<4180 && n>-11190 && n<-11020) return 'rail';
  return null;
}

export function drawMidwayBooth(gate,accent,light,{box,pole,taper,tri}) {
  const cream='#f2e5c9',timber='#795b42',dark='#353e40',canvas='#fff6dc';
  if(gate==='cottage') {
    // The two roofs have a concave profile and a scalloped canvas edge.
    box(0,0,0,.98,.05,.66,timber);
    box(0,.05,0,.93,.19,.61,accent);
    box(0,.24,0,1,.025,.68,timber);
    const n=light?10:20;
    // T-4928. The posts used to stand outside the canvas they hold. Keep
    // them on the counter, a little inside the hem, and end each against
    // the underside of the lower roof. The roof is a polygon, so measure
    // to the nearest flat. `reach` is the post's outer edge as a share of
    // the way from the middle to the hem.
    const post=.013, head=.023, angle=Math.PI/4;
    const facet=Math.PI/n, off=((angle%(2*facet))+2*facet)%(2*facet)-facet;
    const flat=Math.cos(facet)/Math.cos(off);
    const top=u=>.55+.105*(1-u/flat)/.32;
    const reach=.86, slack=head/.425;
    for(const s of [-1,1]) for(const t of [-1,1]) {
      const u=s*reach*.575*Math.cos(angle), v=t*reach*.425*Math.sin(angle);
      const y=top(reach+slack);
      pole(u,v,.25,y-.25,post,timber);
      pole(u,v,y-.03,.03,head*.6,cream,1/.6);
    }
    taper(0,0,.55,.105,.575,.425,.68,canvas,n);
    taper(0,0,.655,.125,.391,.289,.53,canvas,n);
    taper(0,0,.78,.166,.20723,.15317,0,canvas,n);
    pole(0,0,.921,.079,.012,timber,.34);
    const hem=(i,y)=>[.575*Math.cos((2*i+1)*Math.PI/n),y,.425*Math.sin((2*i+1)*Math.PI/n)];
    for(let i=0;i<n;i++) tri(hem(i,.55),hem(i+1,.55),hem(i+.5,.512),accent);
    return;
  }

  // Newberry 8739. The long face has three dark openings and the
  // return has one between two closed panels. The dark inner lining
  // stands well behind the posts. Leave the counter ledge visible.
  box(0,0,0,.991,.052,.69,cream);
  box(0,.048,0,.98,.307,.68,cream);
  box(0,.34,0,1,.038,.7,timber);
  box(0,.376,0,.812,.318,.498,dark);
  for(const sign of [-1,1]) {
    for(const x of [-.465,-.154,.154,.465]) {
      box(x,.373,sign*.31,.032,.323,.042,canvas);
      if(!light) {
        box(x,.374,sign*.31,.058,.044,.054,cream,.67);
        box(x,.644,sign*.31,.038,.043,.044,cream,1.43);
      }
    }
    for(const side of [-1,1]) {
      const z=side*.215;
      box(sign*.436,.377,z,.066,.321,.193,cream);
      box(sign*.477,.404,z,.022,.253,.13,'#cbb899');
      box(sign*.461,.373,side*.11,.038,.317,.029,canvas);
    }
    for(const x of [-.31,0,.31]) {
      box(x,.076,sign*.339,.261,.237,.012,'#a48c71');
      box(x,.088,sign*.345,.24,.214,.013,'#cdbb9c');
      if(!light) box(x,.408,sign*.287,.268,.022,.094,timber);
    }
    for(const z of [-.218,0,.218]) box(sign*.491,.076,z,.012,.233,.174,'#c9b795');
  }
  box(0,.669,0,1.014,.029,.733,cream);
  box(0,.691,0,1.08,.029,.78,timber);
  box(0,.717,0,1.15,.138,.85,cream,.27);
  box(0,.851,0,.304,.065,.222,dark);
  for(const x of [-.143,0,.143]) for(const z of [-.11,.11])
    box(x,.851,z,.014,.068,.014,canvas);
  box(0,.916,0,.369,.084,.28,cream,.09);
}
