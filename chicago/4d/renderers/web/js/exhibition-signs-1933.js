// Letter centerlines in cap-height units. Sweeping short segments with a
// shared miter preserves the open counters without text or texture assets.
const arc = (x,y,rx,ry,start,end,n) => Array.from({length:n+1}, (_,i) => {
  const angle = (start + (end-start)*i/n) * Math.PI/180;
  return [x + rx*Math.cos(angle), y + ry*Math.sin(angle)];
});
const letters = {
  A:[[[.02,0],[.45,.98],[.88,0]],[[.19,.4],[.71,.4]]],
  B:[[[.09,.02],[.09,.97],...arc(.46,.74,.31,.23,90,-90,7),[.09,.51]],
     [[.09,.51],...arc(.48,.265,.34,.245,90,-90,7),[.09,.02]]],
  D:[[[.09,0],[.09,.96],...arc(.39,.49,.44,.47,90,-90,10),[.09,.02]]],
  F:[[[.09,0],[.09,.96],[.81,.96]],[[.09,.5],[.71,.5]]],
  G:[arc(.46,.5,.42,.47,40,360,15).concat([[.49,.5]])],
  I:[[[.45,0],[.45,1]]],
  K:[[[.08,0],[.08,1]],[[.82,.98],[.08,.38]],[[.31,.57],[.84,.01]]],
  N:[[[.08,0],[.08,.96],[.82,.04],[.82,1]]],
  U:[[[.08,1],...arc(.45,.37,.37,.35,180,360,9),[.82,1]]],
  V:[[[.02,1],[.45,.03],[.88,1]]],
  W:[[[.01,1],[.18,.03],[.45,.68],[.72,.03],[.89,1]]],
  J:[[[.15,.95],[.72,.95],[.72,.35],...arc(.39,.35,.33,.30,-5,-180,8)]],
  P:[[[.08,0],[.08,.95],...arc(.52,.72,.265,.23,90,-90,8),[.08,.49]]],
  ' ':[],
  '-':[[[.15,.45],[.75,.45]]],
  0:[arc(.45,.5,.36,.46,0,360,16)],
  1:[[[.22,.8],[.46,.96],[.46,.04]]],
  2:[arc(.44,.7,.34,.26,176,0,8).concat([[.69,.52],[.09,.04],[.84,.04]])],
  4:[[[.67,0],[.67,.96],[.05,.31],[.87,.31]]],
  6:[arc(.44,.33,.34,.3,170,530,14),arc(.46,.42,.36,.54,177,58,7)],
  8:[arc(.45,.73,.31,.23,0,360,12),arc(.45,.27,.34,.24,0,360,12)],
  C:[arc(.46,.5,.42,.47,41,319,14)],
  H:[[[.07,0],[.07,1]],[[.83,0],[.83,1]],[[.07,.51],[.83,.51]]],
  R:[[[.08,0],[.08,.95],...arc(.52,.72,.265,.23,90,-90,8),[.08,.49]],[[.43,.49],[.81,0]]],
  Y:[[[.03,.99],[.45,.49],[.88,.99]],[[.45,.49],[.45,0]]],
  S:[[[.78,.86],[.64,.95],[.46,.98],[.29,.96],[.16,.89],[.11,.79],
      [.11,.71],[.17,.62],[.29,.56],[.61,.46],[.73,.4],[.8,.31],
      [.8,.21],[.74,.11],[.61,.04],[.44,.02],[.23,.06],[.09,.17]]],
  L:[[[.1,1],[.1,.05],[.81,.05]]],
  E:[[[.8,.95],[.1,.95],[.1,.05],[.8,.05]],[[.1,.51],[.68,.51]]],
  M:[[[.04,0],[.04,.98],[.45,.4],[.86,.98],[.86,0]]],
  O:[arc(.45,.5,.425,.47,0,360,18)],
  T:[[[.02,.95],[.88,.95]],[[.45,.95],[.45,0]]]
};

function strokeEdges(path,radius) {
  const normal = (a,b) => {
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    return [(a[1]-b[1])/length,(b[0]-a[0])/length];
  };
  const closed=Math.hypot(path[0][0]-path.at(-1)[0],path[0][1]-path.at(-1)[1])<.001;
  const joints=path.map((p,i) => {
    const before=path[i-1] ?? (closed ? path[path.length-2] : null);
    const after=path[i+1] ?? (closed ? path[1] : null);
    const u=before ? normal(before,p) : normal(p,after);
    const v=after ? normal(p,after) : u;
    const k=radius/Math.max(.26, 1+u[0]*v[0]+u[1]*v[1]);
    const edge=sign => [p[0] + sign*(u[0]+v[0])*k,
                        p[1] + sign*(u[1]+v[1])*k];
    return [edge(-1),edge(1)];
  });
  return {closed,joints};
}

// Fit the outside edges of the metalwork between surveyed or estimated
// ends. Gaps are in metres. Reuse the outer radius when placing an inlay
// so that narrow strokes and their wider backing keep a common centre.
function layout(label,glyphs,{width,gap,space=3*gap},radius) {
  const bounds=new Map();
  for(const c of label) {
    if(c===' ' || bounds.has(c)) continue;
    let lo=Infinity,hi=-Infinity;
    for(const path of glyphs[c] ?? letters[c]) {
      for(const joint of strokeEdges(path,radius).joints) for(const [u] of joint) {
        lo=Math.min(lo,u);
        hi=Math.max(hi,u);
      }
    }
    bounds.set(c,{lo,w:hi-lo});
  }
  // Keep the fixed air gaps separate from the ink width. A word
  // break replaces a regular gap. It has no strokes of its own.
  const positions=[];
  let ink=0,blank=0;
  for(let i=0;i<label.length;i++) {
    if(label[i]===' ') continue;
    if(positions.length) blank+=label[i-1]===' ' ? space : gap;
    const {lo,w}=bounds.get(label[i]);
    positions.push({i,origin:ink-lo,blank});
    ink+=w;
  }
  const scale=(width-blank)/ink;
  const starts=[];
  for(const {i,origin,blank} of positions) starts[i]=scale*origin+blank;
  return {starts,scale};
}

export function signWriter(datum, {vertex,light}) {
  const at = dy => datum + dy;
  const bronze = '#443b36', enamel = '#253439';
  return function word(face, label, x, y, size, tint=enamel, style={}) {
    const {radius=.057, advance=1.07, glyphs={}, frontOffset=0, inlay=false, depth}=style;
    const {xy} = face;
    const fitted=style.width && layout(label,glyphs,style,style.outerRadius ?? radius);
    function stroke(path, offset, course) {
      const {closed,joints}=strokeEdges(path,radius);
      // Close the dark outline around the open ends of inset strokes.
      if(style.inset && !closed) {
        for(const [i,j] of [[0,1],[path.length-1,path.length-2]]) {
          const u=path[j][0]-path[i][0],v=path[j][1]-path[i][1];
          const k=Math.min(.45,style.inset/Math.hypot(u,v));
          for(const p of joints[i]) {p[0]+=k*u;p[1]+=k*v;}
        }
      }
      const start=fitted?.starts[offset] ?? size*offset*advance;
      const scale=fitted?.scale ?? size;
      function point([t,h],d,tint) { vertex(xy(x+start+scale*t,d),at(y+size*h),tint); }
      function quad(a,b,c,d,z1,z2,tint) {
        point(a,z1,tint); point(b,z1,tint); point(c,z2,tint);
        point(a,z1,tint); point(c,z2,tint); point(d,z2,tint);
      }
      const front=(depth ?? (light ? .12 : .17)) + frontOffset + course*.008;
      if (!light && !inlay && !closed) {
        const [a,b]=joints[0], [c,d]=joints[joints.length-1];
        quad(a,b,b,a,front,0,bronze);
        quad(d,c,c,d,front,0,bronze);
      }
      for (let i=1; i<joints.length; i++) {
        const [a,b]=joints[i-1], [c,d]=joints[i];
        quad(a,c,d,b,front,front,tint);
        if (!light && !inlay) {
          quad(c,a,a,c,front,0,bronze);
          quad(b,d,d,b,front,0,bronze);
        }
      }
    }
    for (let i=0; i<label.length; i++) (glyphs[label[i]] ?? letters[label[i]]).forEach((p,j) => stroke(p,i,j));
  };
}
