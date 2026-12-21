// SPDX-License-Identifier: GPL-3.0-or-later
// T-4503. Flinn p. 17 describes the directing signs. The single upright
// and pointing hand follow the Jarvis Midway notice. The painted rules,
// mouldings and lettering of these additional boards are reconstructions.
import { lettering } from './fair-signs-1893.js';
import { pointingHand } from './toilet-1893.js';

// Front faces +Z. Side is the direction on that face, or zero for a
// location notice. The cap and iron shoe set the half extents (.80, .06).
export function visitorBoard({quad, light}, title, sub, side) {
  const paint = '#f1e8d1', edge = '#d1bf99', ink = '#282725';
  const rule = '#803f2f', iron = '#48443d', post = '#e0d2b5';
  // A square post, a flared lower rail, the field and a sloped rain cap.
  // Join adjacent cross sections without any coincident internal faces.
  function ring(w,y,d) {
    return [[-w,y,d],[w,y,d],[w,y,-d],[-w,y,-d]];
  }
  let base = ring(.06,0,.06);
  quad(...base.slice().reverse(),iron);
  function course(w,y,d,tint) {
    const top = ring(w,y,d);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(base[i],base[j],top[j],top[i],i%2 && tint!==iron ? edge : tint);
    }
    base=top;
  }
  course(.06,.132,.06,iron);
  course(.045,.151,.045,iron);
  course(.045,1.248,.045,post);
  if (!light) {
    course(.057,1.264,.057,edge);
    course(.057,1.28,.057,post);
  }
  course(.061,1.30,.045,post);
  course(.765,1.30,.05,edge);
  course(.795,1.317,.05,edge);
  course(.795,1.334,.05,post);
  course(.78,1.348,.027,edge);
  course(.78,1.775,.027,paint);
  course(.80,1.787,.052,edge);
  course(.80,1.802,.052,post);
  course(.785,1.82,.034,paint);
  quad(...base,edge);

  for (const face of [1,-1]) {
    // A half-turn, never mirrored writing. Reverse the hand in the
    // reader's frame so both fingers point to the same place on the path.
    const dir = side*face, center = -.16*dir;
    const at = ([x,y]) => [face*x,y,face*.031];
    const stroke = (color,...pts) => quad(...pts.map(at),color);
    function stripe(x,y,w,h) {
      stroke(rule,[x,y],[x+w,y],[x+w,y+h],[x,y+h]);
    }
    stripe(-.751,1.373,1.502,.009);
    stripe(-.751,1.741,1.502,.009);
    for (const x of [-.751,.742]) stripe(x,1.382,.009,.359);
    if (dir) pointingHand(stroke,ink,dir,.414,1.469,.003);
    const span = dir ? 1.085 : 1.402;
    const line = (text,y,width,h,style) => lettering(stroke,text.replaceAll("'",'’'),
      center,y,0,Math.min(span,width*text.length),h,ink,style);
    line(title,sub ? 1.58 : 1.498,.096,.126,'roman');
    if (sub) {
      line(sub,1.417,.064,.078,'sans');
      if (!light) {
        // A lozenge between two tapered hairlines.
        const y=1.537;
        stroke(rule,[center-.025,y],[center,y-.012],[center+.025,y],[center,y+.012]);
        for (const s of [-1,1]) {
          const x=center+s*.035, t=center+s*span*.32;
          const pts=[[x,y-.004],[t,y-.001],[t,y+.001],[x,y+.004]];
          stroke(rule,...(s>0 ? pts : pts.reverse()));
        }
      }
    }
  }
}
