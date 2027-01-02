// SPDX-License-Identifier: GPL-3.0-or-later
// T-4894. Two probable contest houses on the Council lot. The ten dark
// bays on each pale front are legible in Newberry 2791. The framing,
// gable doors and shutter details are inferred. See POULTRY.md.
import { villageKit } from './village-kit-1933.js';

export function drawPoultryHouses(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api);
  const trim='#fff7dc', shadow='#302f29', sill='#b7a98a';
  for(const p of record.parts) {
    const eave=2.2, ridge=p.height_m;
    k.walls(p.pts,eave,p.wall);
    k.roof(p.pts,'s',eave,ridge,p.roof,{over:.27,verge:.09,soffit:sill});
    for(const i of [1,3]) {
      const end=k.frame(p.pts[i],p.pts[(i+1)%4]);
      const mid=end.w/2;
      k.tri(k.at3(end,0,eave),k.at3(end,end.w,eave),k.at3(end,mid,ridge),p.wall);
      k.door(end,mid,1.22,1.94,{kind:'flat',tint:p.accent,stone:trim});
      end.panel(mid-.44,mid+.44,2.46,2.88,shadow,.018);
      if(!k.light) {
        for(let y=2.52;y<2.88;y+=.1)end.ledge(mid-.47,mid+.47,y,y+.032,sill,.06);
        for(const y of [.38,1.59])end.panel(mid-.59,mid+.59,y,y+.08,sill,.058);
      }
    }
    const front=k.frame(p.pts[0],p.pts[1]);
    const back=k.frame(p.pts[2],p.pts[3]);
    for(const side of [front,back]) {
      side.ledge(0,side.w,eave-.18,eave-.11,trim,.28,sill);
      side.panel(0,side.w,k.low,.16,sill,.012);
    }
    for(let i=0;i<10;i++) {
      const x=front.w*(i+.5)/10;
      // Dark upper openings and low hatches separated by a pale rail.
      k.window(front,x,.86,.95,.91,{cols:1,rows:1,stone:trim,glass:shadow});
      front.panel(x-.39,x+.39,.23,.69,p.accent,.024);
      front.ledge(x-.47,x+.47,.19,.25,trim,.11,sill);
      if(!k.light) {
        front.ledge(x-.47,x+.47,1.29,1.33,sill,.066);
        for(const dx of [-.39,.33])front.panel(x+dx,x+dx+.06,.25,.67,sill,.04);
        const post=back.w*i/10;
        back.ledge(post,post+.075,.16,eave-.18,trim,.055);
      }
    }
  }
}
