import { ShapeUtils, Vector2 } from 'three';

// Guide p. 51, View Book p. 39 and the night advertisement in the
// alternate guide. First number is the run width, then individual letter
// widths in the same units. Zero marks a word space. Lay these widths out
// on the building plane so that perspective is applied only by the camera.
const widths = {
  GM: [98,43,51],
  GENERAL: [193,30,23,26,24,24,24,23],
  MOTORS: [186,36,32,25,29,27,22],
  BUICK: [171,22,21,6,24,22],
  FRIGIDAIRE: [230,16,24,6,26,5,26,27,5,23,17],
  OLDSMOBILE: [225,25,16,23,19,29,25,20,5,17,17],
  CHEVROLET: [237,25,22,18,25,22,26,17,18,22],
  'WINTON ENGINES': [302,31,6,22,20,24,22,0,17,22,23,6,22,17,19],
  TRUCKS: [142,19,20,21,22,21,19],
  CADILLAC: [205,22,22,21,6,17,17,22,22],
  // Keystone view up the drive (GM.md). Letter widths follow the other names.
  PONTIAC: [173,20,29,24,20,5,27,25],
  'LA SALLE': [172,17,22,0,19,22,17,17,17],
  'BODY BY FISHER': [282,20,24,21,22,0,20,22,0,17,6,19,21,17,20]
};

// Coordinates are percentages of each letter box, upward from the baseline.
// The tower has splayed legs on the M. The entrance has much heavier strokes
// and smaller counters than the bands over the showroom windows.
const arc = (x,y,rx,ry,a,b,n) => Array.from({length:n+1},(_,i)=>{
  const t=(a+i*(b-a)/n)*Math.PI/180;
  return [x+rx*Math.cos(t),y+ry*Math.sin(t)];
}).flat();
const oval = (rx,ry) => arc(50,50,rx,ry,0,345,23);
const tower = {
  G:[[...arc(49,50,49,50,42,360,21),100,57,53,57,53,39,76,39,...arc(49,50,27,29,-23,-315,20)]],
  M:[[0,0,17,100,35,100,50,49,67,100,85,100,100,0,78,0,71,51,56,0,44,0,30,51,22,0]]
};
const entrance = {
  G:[[...arc(50,50,50,50,44,360,19),100,54,64,54,64,36,...arc(50,50,23,29,-34,-312,16)]],
  E:[[0,0,0,100,100,100,100,79,37,79,37,60,81,60,81,39,37,39,37,20,100,20,100,0]],
  N:[[0,0,0,100,30,100,68,50,68,100,100,100,100,0,71,0,32,50,32,0]],
  R:[[0,0,0,100,...arc(55,69,43,31,90,-62,9),100,0,63,0,35,35,35,0],
     [35,58,35,80,...arc(52,69,13,11,90,-90,6)]],
  A:[[0,0,31,100,68,100,100,0,65,0,61,15,38,15,33,0],[43,34,50,62,57,34]],
  L:[[0,0,0,100,40,100,40,21,100,21,100,0]],
  M:[[0,0,9,100,33,100,50,50,68,100,91,100,100,0,74,0,72,45,57,0,43,0,28,45,26,0]],
  O:[oval(50,50),oval(22,30)],
  T:[[0,100,100,100,100,79,68,79,68,0,32,0,32,79,0,79]],
  S:[[98,99,39,100,18,95,5,82,4,66,14,53,55,32,59,26,54,20,8,20,0,0,59,0,83,6,97,19,100,34,91,49,49,70,47,76,52,80,85,80]]
};
const windows = {
  A:[[0,0,46,100,55,100,100,0,80,0,70,21,31,21,21,0],[38,35,50,63,63,35]],
  B:[[0,0,0,100,...arc(50,75,39,25,90,-60,8),...arc(53,27,47,27,60,-90,9)],
     [23,60,23,86,...arc(47,73,20,13,90,-90,6)],
     [23,14,23,46,...arc(49,30,27,16,90,-90,6)]],
  C:[[...arc(57,50,57,50,40,320,18),...arc(57,50,37,35,-41,-319,18)]],
  D:[[0,0,0,100,...arc(40,50,60,50,90,-90,14)],[19,13,19,87,...arc(39,50,42,37,90,-90,12)]],
  E:[[0,0,0,100,100,100,100,85,27,85,27,60,90,60,90,46,27,46,27,15,100,15,100,0]],
  F:[[0,0,0,100,100,100,100,85,29,85,29,59,87,59,87,44,29,44,29,0]],
  G:[[...arc(51,50,51,50,40,360,22),100,52,82,52,...arc(51,50,31,35,0,-320,21)]],
  H:[[0,0,0,100,22,100,22,60,78,60,78,100,100,100,100,0,78,0,78,45,22,45,22,0]],
  I:[[0,0,0,100,100,100,100,0]],
  K:[[0,0,0,100,22,100,22,59,72,100,98,100,43,54,100,0,71,0,22,46,22,0]],
  L:[[0,0,0,100,28,100,28,14,100,14,100,0]],
  M:[[0,0,9,100,17,100,50,33,82,100,91,100,100,0,83,0,78,58,52,0,46,0,21,58,16,0]],
  O:[oval(50,50),oval(31,36)],
  P:[[0,0,0,100,...arc(52,71,48,29,90,-90,10),21,42,21,0],
     [21,56,21,86,...arc(50,71,27,15,90,-90,8)]],
  R:[[0,0,0,100,...arc(49,71,41,29,90,-73,10),100,0,75,0,38,41,21,41,21,0],
     [21,56,21,86,...arc(47,71,22,15,90,-90,8)]],
  S:[[98,92,75,100,38,100,17,94,5,83,4,69,11,59,66,34,74,25,69,17,58,14,37,14,12,22,0,9,26,0,65,0,87,7,99,20,98,33,85,46,33,68,28,76,34,84,50,87,66,86,87,80]],
  T:[[0,100,100,100,100,85,61,85,61,0,39,0,39,85,0,85]],
  U:[[0,100,...arc(50,32,50,32,180,360,12),100,100,77,100,...arc(50,32,27,18,0,-180,10),23,100]],
  N:[[0,0,0,100,10,100,81,33,81,100,100,100,100,0,90,0,19,67,19,0]],
  W:[[0,100,16,100,30,39,46,100,54,100,71,39,84,100,100,100,77,0,68,0,50,60,33,0,24,0]],
  Y:[[0,100,23,100,50,59,77,100,100,100,61,43,61,0,39,0,39,43]],
  V:[[0,100,21,100,50,37,80,100,100,100,54,0,46,0]]
};

// Keep the same silhouette and open counters in both detail levels.
function cutLetter([outline,...holes]) {
  function path(points,hole) {
    const ring=[];
    for(let i=0;i<points.length;i+=2) ring.push(new Vector2(points[i],points[i+1]));
    if (ShapeUtils.isClockWise(ring)!==hole) ring.reverse();
    return ring;
  }
  const outer=path(outline,false), inner=holes.map(p=>path(p,true));
  const triangles=ShapeUtils.triangulateShape(outer,inner);
  const xs=outer.map(p=>p.x), left=Math.min(...xs);
  return {rings:[outer,...inner],points:[outer,...inner].flat(),triangles,
    left, width:Math.max(...xs)-left};
}

export function motorSigns(datum,{vertex,light}) {
  const cache=new Map();
  return function label(face,text,y,h,span,colour) {
    const shapes=text==='GM' ? tower : text==='GENERAL'||text==='MOTORS' ? entrance : windows;
    const [run,...letters]=widths[text], unit=span/run;
    // Divide the available air between visible edges, including the
    // narrow I. Reserve an extra half cap for each word break.
    const spaces=letters.filter(w=>!w).length;
    const wordGap=h*.5;
    const gap=(span-unit*letters.reduce((a,b)=>a+b,0)-spaces*wordGap)/(text.length-spaces-1);
    let x=(face.w-span)/2;
    const front=shapes===tower ? .31 : .18;
    const ink=colour ?? (shapes===tower ? '#43494a' : '#292628');
    for(let i=0;i<text.length;i++) {
      if (text[i]===' ') { x+=wordGap; continue; }
      const template=shapes[text[i]];
      if (!cache.has(template)) cache.set(template,cutLetter(template));
      const {points,rings,triangles,left,width}=cache.get(template);
      const origin=x, w=letters[i]*unit;
      x+=w+gap;
      const add=(p,d,tint)=>vertex(face.xy(origin+w*(p.x-left)/width,d),datum+y+h*p.y/100,tint);
      for (const tri of triangles) for (const index of tri) add(points[index],front,ink);
      if (shapes!==windows) {
        for (const [a,b,c] of triangles) {
          add(points[a],0,ink); add(points[c],0,ink); add(points[b],0,ink);
        }
      }
      if (light) continue;
      for (const ring of rings) for(let j=0;j<ring.length;j++) {
        const a=ring[j],b=ring[(j+1)%ring.length],edge='#55483c';
        add(a,front,edge); add(a,0,edge); add(b,0,edge);
        add(a,front,edge); add(b,0,edge); add(b,front,edge);
      }
    }
  };
}
