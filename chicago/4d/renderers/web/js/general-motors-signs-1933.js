import { ShapeUtils, Vector2 } from 'three';

// Guide p. 51 (PDF 59). These are outlines specific to this photograph.
// Each pair below gives a letter's left and right edges in the scan, measured
// from a crop starting at (98, 1972) on a 2059 x 3136 page. Rectifying each
// line separately retains Buick's generous spacing and the close-set I's in
// Frigidaire. The two bays left of Buick also appear in View Book PDF 39.
const spans = {
  GM:         [252,295, 299,350],
  GENERAL:    [910,940, 944,967, 972,998, 1002,1026, 1029,1053, 1054,1078, 1080,1103],
  MOTORS:     [912,948, 952,984, 987,1012, 1014,1043, 1046,1073, 1076,1098],
  BUICK:      [155,177, 184,205, 227,233, 253,277, 304,326],
  FRIGIDAIRE: [431,447, 449,473, 479,485, 494,520, 528,533, 541,567, 571,598, 606,611, 618,641, 644,661],
  // Only part of OLDSMOBILE survives the left crop. These spacings are estimates.
  OLDSMOBILE: [0,25, 28,44, 47,70, 73,92, 95,124, 127,152, 155,175, 179,184, 188,205, 208,225],
  CHEVROLET:  [0,25, 31,53, 59,77, 81,106, 111,133, 138,164, 170,187, 193,211, 215,237]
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
  R:[[0,0,0,100,...arc(49,71,41,29,90,-73,10),100,0,75,0,38,41,21,41,21,0],
     [21,56,21,86,...arc(47,71,22,15,90,-90,8)]],
  S:[[98,92,75,100,38,100,17,94,5,83,4,69,11,59,66,34,74,25,69,17,58,14,37,14,12,22,0,9,26,0,65,0,87,7,99,20,98,33,85,46,33,68,28,76,34,84,50,87,66,86,87,80]],
  T:[[0,100,100,100,100,85,61,85,61,0,39,0,39,85,0,85]],
  U:[[0,100,...arc(50,32,50,32,180,360,12),100,100,77,100,...arc(50,32,27,18,0,-180,10),23,100]],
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
  return {rings:[outer,...inner],points:[outer,...inner].flat(),triangles};
}

export function motorSigns(datum,{vertex,light}) {
  const cache=new Map();
  return function label(face,text,y,h,span) {
    const shapes=text==='GM' ? tower : text==='GENERAL'||text==='MOTORS' ? entrance : windows;
    const limits=spans[text], unit=span/(limits.at(-1)-limits[0]);
    const start=(face.w-span)/2;
    const front=shapes===windows ? .18 : .31;
    const ink=shapes===tower ? '#43494a' : '#292628';
    for(let i=0;i<text.length;i++) {
      const template=shapes[text[i]];
      if (!cache.has(template)) cache.set(template,cutLetter(template));
      const {points,rings,triangles}=cache.get(template);
      const x=start+(limits[2*i]-limits[0])*unit, w=(limits[2*i+1]-limits[2*i])*unit;
      const add=(p,d,tint)=>vertex(face.xy(x+w*p.x/100,d),datum+y+h*p.y/100,tint);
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
