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
    for(const u of [-.46,.46]) for(const v of [-.31,.31]) {
      pole(u,v,.25,.36,.013,timber);
      pole(u,v,.535,.048,.023,cream,.6);
    }
    const n=light?10:20;
    taper(0,0,.55,.105,.575,.425,.68,canvas,n);
    taper(0,0,.655,.125,.391,.289,.53,canvas,n);
    taper(0,0,.78,.166,.20723,.15317,0,canvas,n);
    pole(0,0,.921,.079,.012,timber,.34);
    const hem=(i,y)=>[.575*Math.cos((2*i+1)*Math.PI/n),y,.425*Math.sin((2*i+1)*Math.PI/n)];
    for(let i=0;i<n;i++) tri(hem(i,.55),hem(i+1,.55),hem(i+.5,.512),accent);
    return;
  }

  // Newberry 8739. Framed lower panels, corner lights, shaded ticket
  // windows and a little ventilated monitor above the shallow hip.
  box(0,0,0,.98,.355,.68,cream);
  box(0,.34,0,1,.038,.7,timber);
  box(0,.376,0,.92,.318,.62,dark);
  for(const sign of [-1,1]) {
    for(const x of [-.465,-.154,.154,.465]) box(x,.36,sign*.32,.032,.36,.036,canvas);
    for(const z of [-.11,.11]) box(sign*.46,.36,z,.032,.36,.032,canvas);
    if(!light) {
      for(const x of [-.31,0,.31]) {
        box(x,.062,sign*.341,.261,.237,.012,'#bfad8f');
        box(x,.081,sign*.347,.223,.198,.013,'#d9c9a9');
      }
      for(const z of [-.218,0,.218]) box(sign*.491,.064,z,.012,.233,.174,'#c9b795');
      box(0,.597,sign*.318,.92,.022,.029,cream);
      box(0,.344,sign*.373,.73,.024,.08,cream);
    }
  }
  box(0,.691,0,1.08,.029,.78,timber);
  box(0,.717,0,1.15,.138,.85,cream,.27);
  box(0,.851,0,.304,.065,.222,dark);
  for(const x of [-.143,0,.143]) for(const z of [-.11,.11])
    box(x,.851,z,.014,.068,.014,canvas);
  box(0,.916,0,.369,.084,.28,cream,.09);
}
