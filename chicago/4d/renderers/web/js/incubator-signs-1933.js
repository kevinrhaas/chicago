// T-4497. The entrance strip, fan of heavy letters beneath it and contrasting
// side lettering are three different hands. Trace each in 20-unit cap heights,
// measured from the baseline. Inner rings cut all the way through the metal.
import { ShapeUtils, Vector2 } from 'three';

const narrow = {
  I:[[0,0, 2,0, 2,20, 0,20]],
  N:[[0,0, 0,20, 4.5,16, 4.5,20, 6,20, 6,0, 4.5,0, 4.5,13, 1.5,16, 1.5,0]],
  F:[[0,0, 0,20, 6,20, 6,18, 1.6,18, 1.6,14, 6,14, 6,12, 1.6,12, 1.6,0]],
  A:[[0,0, 0,13, .5,16, 2,18, 4,19.5, 6,20, 6,0, 4.5,0, 4.5,12, 1.5,12, 1.5,0],
     [1.6,14, 4.5,14, 4.5,17.7, 3,17, 2,15.8]],
  T:[[0,18, 0,20, 6,20, 6,18, 4,18, 4,0, 2,0, 2,18]],
  '-':[[0,9, 8,9, 8,10, 0,10]],
  C:[[9,0, 5,1.6, 2,4, .5,6.5, 0,10, .5,13.5, 2,16, 5,18.4, 9,20,
      9,18, 5.5,16.5, 3,14.2, 1.7,11, 1.7,9, 3,5.8, 5.5,3.5, 9,2]],
  U:[[0,20, 1.6,20, 1.6,4, 2.4,2.6, 4.5,2, 4.5,20, 6,20, 6,0, 3,.3, 1,1.5, 0,4]],
  B:[[0,0, 0,20, 3.5,19.3, 5.5,17.5, 6,15, 5.5,12.5, 4,11, 5.8,9.5, 6.5,6, 6,3.8, 4.5,1.5, 2,.4],
     [1.6,12, 3.5,13, 4.3,15, 3.5,17, 1.6,18], [1.6,2, 4,3.5, 4.8,6, 4,9, 1.6,10]],
  O:[[5,0, 2,2.5, .5,5.5, 0,10, .5,14.5, 2,17.5, 5,20, 8,17.5, 9.5,14.5, 10,10, 9.5,5.5, 8,2.5],
     [5,2.3, 7.2,5, 8.3,8, 8.3,12, 7.2,15, 5,17.7, 2.8,15, 1.7,12, 1.7,8, 2.8,5]],
  R:[[0,0, 0,20, 3.5,19.3, 5.5,17.5, 6,15, 5.5,12.5, 4,11, 5.5,10, 6,8, 6,0,
      4.4,0, 4.4,7.5, 3.8,9, 1.6,10, 1.6,0], [1.6,12, 3.5,13, 4.3,15, 3.5,17, 1.6,18]],
  S:[[0,0, 0,2, 3.2,2.8, 5,5, 5,7, 4,8.5, 1,11, 0,13, 0,16, 1,18, 3.5,19.5, 7,20,
      7,18, 4,17.5, 2,16, 1.8,14.2, 2.6,12.2, 5.5,10, 7,7.5, 7,4.5, 5,1.5, 3,.5]],
};

// The swash at the end of BABIES recurs at the end of both side legends.
const swash = [[0,2, 2,3, 4,5, 8,15, 11,18.5, 14,20, 18,20, 21,18, 20,16,
  18,16, 16.5,14, 13,5, 10,1.5, 7,0, 3,0, 0,1]];
const heavy = {
  W:[[0,20, 8,20, 11,13, 15,20, 20,13, 23,20, 26,20, 17,0, 13,7, 9,0]],
  I:[[0,0, 9,0, 9,20, 0,20]],
  T:[[0,20, 18,20, 18,16, 13,16, 13,0, 5,0, 5,16, 0,16]],
  H:[[0,0, 0,20, 9,20, 9,9, 14,9, 14,20, 17,20, 17,0, 14,0, 14,6, 9,6, 9,0]],
  L:[[0,20, 9,20, 9,3, 15,3, 15,0, 0,0]],
  V:[[0,20, 9,20, 14,11, 18,20, 21,20, 11,0]],
  N:[[0,0, 0,20, 14,11, 14,20, 17,20, 17,0, 3,9, 3,0]],
  G:[[19,16, 16,17, 12,17, 10,16, 10,3, 12,3, 12,9, 20,9, 20,4, 17,1, 12,0,
      7,.5, 3,3, 1,6, 0,10, 1,14, 4,17.5, 9,20, 16,20, 20,18]],
  B:[[0,0, 0,20, 10,20, 14,19, 16,16, 16,13, 14,10.5, 16,8, 16,4, 14,1, 11,0],
     [9,12, 12,13, 13,15.5, 12,17, 9,18], [9,3, 12,4, 13,6, 12,8, 9,9]],
  A:[[0,0, 10,20, 20,0, 11,0, 10,2, 4,2, 3,0], [5.5,5, 9,5, 7.5,9]],
  E:[[0,0, 0,20, 14,20, 14,16, 9,16, 9,10, 14,10, 14,7, 9,7, 9,4, 14,4, 14,0]],
  S:swash,
};

const sideFace = {
  W:[[0,20, 6,20, 11,11, 15,20, 20,11, 23,20, 26,20, 17,0, 13,9, 9,0]],
  H:[[0,0, 0,20, 6,20, 6,10, 14,10, 14,20, 17,20, 17,0, 14,0, 14,7, 6,7, 6,0]],
  L:[[0,20, 6,20, 6,3, 15,3, 15,0, 0,0]],
  V:[[0,20, 6,20, 13,8, 18,20, 21,20, 11,0]],
  G:[[19,15, 15,17, 10,17, 7,16, 7,4, 10,3, 15,3, 16,7, 11,7, 11,9, 20,9, 20,4, 17,1,
      12,0, 7,.5, 3,3, 1,6, 0,10, 1,14, 4,17.5, 9,20, 16,20, 20,18]],
  E:[[0,0, 0,20, 14,20, 14,17, 6,17, 6,10, 14,10, 14,7, 6,7, 6,3, 14,3, 14,0]],
  S:swash,
  B:[[0,0, 0,20, 11,20, 15,19, 17,16, 17,13, 15,10.5, 17,9, 18,6, 17,3, 15,1, 12,0],
     [7,11.5, 11,11.5, 14,12.5, 15,15, 14,17, 11,18, 7,18],
     [7,2, 12,2, 15,3.5, 16,6, 15,8, 12,9.5, 7,9.5]],
  A:[[0,0, 10,20, 20,0, 13,0, 11,4, 4,4, 2,0], [5,6, 10,6, 7.5,11]],
  Y:[[0,20, 8,20, 13,11, 18,20, 20,20, 13,8, 13,0, 6,0, 6,8]],
  '-':[[0,8, 2,12, 10,12, 8,8]],
  I:[[0,0, 6,0, 6,20, 0,20]],
  N:[[0,0, 0,20, 15,11, 15,20, 17,20, 17,0, 2,9, 2,0]],
  C:[[18,3, 15,1, 10,0, 5,1, 1,5, 0,10, 1,15, 5,19, 10,20, 15,19, 18,17,
      18,14, 14,17, 10,18, 7,17, 7,3, 10,2, 14,3, 18,6]],
  U:[[0,20, 7,20, 7,3, 10,2, 14,3, 16,6, 16,20, 18,20, 18,6, 16,2.5, 13,.5,
      9,0, 5,.5, 2,2.5, 0,6]],
  T:[[0,20, 16,20, 16,18, 11,18, 11,0, 5,0, 5,18, 0,18]],
  O:[[10,0, 5,1, 1,5, 0,10, 1,15, 5,19, 10,20, 15,19, 19,15, 20,10, 19,5, 15,1],
     [7,3, 10,2, 14,3, 17,6, 18,10, 17,14, 14,17, 10,18, 7,17]],
  R:[[0,0, 0,20, 11,20, 15,19, 18,16, 18,12, 15,9, 10,8, 17,0, 14,0, 7,8, 7,0],
     [7,10, 11,10, 15,11, 16,14, 15,17, 11,18, 7,18]],
  '♦':[[0,10, 5,15, 10,10, 5,5]],
};

function cut(rings) {
  const paths = rings.map((coords, index) => {
    const path = [];
    for (let i=0; i<coords.length; i+=2) path.push(new Vector2(coords[i], coords[i+1]));
    if (ShapeUtils.isClockWise(path) !== (index > 0)) path.reverse();
    return path;
  });
  return {width:Math.max(...paths[0].map(p=>p.x)), paths, points:paths.flat(),
    triangles:ShapeUtils.triangulateShape(paths[0], paths.slice(1))};
}

export function incubatorSigns(datum, {vertex, light}) {
  const cache = new Map();
  function line(face, font, text, x0, x1, lo, hi, out, gap, rise=[]) {
    const glyphs = [...text].map(ch => {
      if (ch===' ') return null;
      const outline = font[ch];
      if (!cache.has(outline)) cache.set(outline, cut(outline));
      return cache.get(outline);
    });
    // Fit visible edges, with a common air gap even beside an I.
    const width = glyphs.reduce((sum,g) => sum + (g ? g.width+gap : 8), -gap);
    const sx = (x1-x0)/width, sy = (hi-lo)/20;
    const relief = Math.min(.055, .9*sy);
    let x = x0;
    glyphs.forEach((g, i) => {
      if (!g) { x+=8*sx; return; }
      // Keep the stems upright while the edges of LIVING sweep up to the right.
      const y = datum+lo+(rise[i] ?? 0)*sy;
      const slope = rise.length ? (rise[i+1]-rise[i])/(g.width+gap) : 0;
      function stamp(dy) {
        const add = (p,d,c) => vertex(face.xy(x+p.x*sx, out+d), y+(dy+p.y+p.x*slope)*sy, c);
        for (const tri of g.triangles) for (const idx of tri) add(g.points[idx],relief,'#191922');
        if (light) return;
        const edge = '#443942';
        for (const ring of g.paths) for (let j=0; j<ring.length; j++) {
          const a=ring[j], b=ring[(j+1)%ring.length];
          add(a,relief,edge); add(a,0,edge); add(b,0,edge);
          add(a,relief,edge); add(b,0,edge); add(b,relief,edge);
        }
      }
      if (font===narrow && text[i]==='-') {
        stamp(-3); stamp(4);
      } else stamp(0);
      x+=sx*(g.width+gap);
    });
  }
  return {
    front(face,x0,x1,lo,hi,out=0) {
      line(face,narrow,'INFANT-INCUBATORS',x0,x1,lo,hi,out,1);
    },
    words(face,x0,x1,lo,hi,out=0) {
      const h=hi-lo;
      line(face,heavy,'WITH',x0,x0+.59*(x1-x0),lo+.76*h,hi,out,1.6);
      line(face,heavy,'LIVING',x0,x1,lo+.335*h,lo+.605*h,out,2.4,[0,.5,2,6,10,15,16]);
      line(face,heavy,'BABIES',x0,x1,lo,lo+.27*h,out,2);
    },
    side(face,x0,x1,lo,hi,out=0) {
      const w=x1-x0, h=hi-lo;
      line(face,sideFace,'BABY-INCUBATORS',x0,x0+.58*w,lo,hi,out,2);
      line(face,sideFace,'♦',x0+.59*w,x0+.607*w,lo,hi,out,0);
      line(face,sideFace,'WITH LIVING BABIES',x0+.62*w,x1,lo+.21*h,hi-.21*h,out,2.8);
    },
  };
}
