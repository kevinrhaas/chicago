/** Free picnic grounds, B29. The Official Guide (pp. 136, 145) places
 * bring-your-own lunches here. Lohr p. 95 describes the fair-wide shade
 * construction. Sizes, cut of the canvas and basket are reconstructions,
 * see PICNIC.md. Local lengths are fractions of the furnishing's height. */
const enamel='#eee4ca', pipe='#787970', wire='#474941';

export function lawnShade({accent,light,pole,taper,ring,quad}) {
  // The same sixteen broad stripes in both tiers. Eight suspension points
  // and eight benches around a mast. Keep every stay above head height.
  const sides=16, div=light?1:3, count=sides*div;
  const rim=ring(0,.6,0,.92,.92,count,0);
  const collar=ring(0,.93,0,.023,.023,count,0);
  const belly=ring(0,.75,0,.45,.45,count,0);
  const hem=rim.map(([x,y,z],i)=>[x,y-.033-(i%div ? .022 : 0),z]);
  const tube=light?4:6;
  let last;
  for(let j=0;j<=tube;j++){
    const a=2*Math.PI*j/tube,r=.911+.008*Math.cos(a);
    const turn=ring(0,.592+.008*Math.sin(a),0,r,r,count,0);
    if(last)for(let i=0;i<count;i++){
      const k=(i+1)%count;
      quad(last[i],turn[i],turn[k],last[k],pipe);
    }
    last=turn;
  }
  pole(0,0,0,.975,.021,enamel,.75,light?6:10);
  pole(0,0,0,.043,.038,pipe,.81);
  pole(0,0,.92,.016,.031,pipe);
  pole(0,0,.974,.018,.028,enamel,.45);
  for(let i=0;i<count;i++){
    const j=(i+1)%count,color=Math.floor(i/div)%2?enamel:accent;
    if(light)quad(rim[i],collar[i],collar[j],rim[j],color);
    else {
      quad(rim[i],belly[i],belly[j],rim[j],color);
      quad(belly[i],collar[i],collar[j],belly[j],color);
    }
    quad(hem[i],rim[i],rim[j],hem[j],color);
    if(i%(2*div)===0){
      const [x,,z]=rim[i],dx=x*.99,dz=z*.99;
      taper(0,0,.958,.592-.958,.004,.004,1,wire,3,dx,dz,false);
      if(!light)taper(0,0,.487,.592-.487,.004,.004,1,wire,3,dx,dz,false);
    }
  }
  if(!light)pole(0,0,.478,.018,.026,pipe);
}

/** Six of the twelve occupied lunch tables already have a folded paper
 * sack. Leave a covered wicker carrier on the other diagonal, between
 * the two parcels and clear of their cups. */
export function lunchBasket({box,light,quad}){
  const reed='#bc894f',edge='#825531';
  box(0,1,0,.36,.22,.234,reed,1.12);
  box(0,1.22,0,.419,.018,.278,edge);
  box(0,1.238,0,.399,.018,.254,'#dbb878');
  if(!light){
    for(let j=0;j<6;j++) {
      const t=(j+.35)/6,s=1+.12*t;
      box(0,1+.22*t,0,.364*s,.013,.238*s,j%2?'#976134':'#a4723f');
    }
    for(const sign of [-1,1]){
      for(let k=-2;k<=2;k++)box(.065*k,1,.117*sign,.009,.22,.009,'#e2bd86',1,0,.014*sign);
      box(.176*sign,1,0,.012,.22,.041,edge,1,.022*sign);
    }
  }
  // Two cane half-hoops bent up over the lid.
  for(const side of [-1,1]){
    let prev;
    const steps=light?5:10;
    for(let i=0;i<=steps;i++){
      const a=Math.PI*i/steps,x=side*(.139-.05*Math.sin(a));
      const loop=[.135,.151].map(r=>[x,1.225+r*Math.sin(a),r*Math.cos(a)]);
      if(prev)quad(...prev,loop[1],loop[0],edge);
      prev=loop;
    }
  }
}
