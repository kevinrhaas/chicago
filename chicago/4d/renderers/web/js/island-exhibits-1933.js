/** Official Guide, 1933, pp. 73–77 and 90–91. Official View Book,
 * leaves 12, 64–65. The April Sanborn plan
 * supplies the counterclockwise outlines, their setbacks and roof heights.
 * Face indices refer to that survey order. See ISLAND-EXHIBITS.md. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const milk='#faf6e8', silver='#d2d5ce', pewter='#959f9d', ochre='#ba8a3b';
const scarlet='#c7472e', lagoon='#215b77', saffron='#edc84e';
const dark='#26343b', glazing='#45606a', warm='#f5ebd3';

const mix=(p,q,t)=>[p[0]+t*(q[0]-p[0]), p[1]+t*(q[1]-p[1])];
// A circular emblem on an upright surface. Ring width is in metres.
function roundel({vertex,light},datum,face,x,y,r,tint,depth,hole=0) {
  const n=light?16:32;
  const at=(i,radius)=>{
    const angle=i*2*Math.PI/n;
    vertex(face.xy(x+radius*Math.cos(angle),depth),datum+y+radius*Math.sin(angle),tint);
  };
  for (let i=0;i<n;i++) {
    at(i,r); at(i+1,r); at(i,hole);
    if (hole) { at(i+1,r); at(i+1,hole); at(i,hole); }
  }
}

function shell({strip,slab},datum,part,lo,decorate) {
  const {pts,height_m:h,wall,roof}=part;
  for (const [i,a] of pts.entries()) {
    const b=pts[(i+1)%pts.length];
    strip(a,b,lo,datum+h,wall);
    decorate?.(a,b,i);
  }
  slab(pts,datum+h,roof);
}

function doors(face,x,w,h) {
  const {panel,ledge}=face;
  panel(x-w/2,x+w/2,0,h,dark,.05);
  for (const side of [-1,1]) {
    const center=x+side*w/4;
    panel(center-w*.22,center+w*.22,.35,h-.1,glazing,.09);
    panel(center-.03,center+.03,1.02,1.44,silver,.12);
  }
  ledge(x-w/2-.1,x+w/2+.1,h,h+.1,silver,.34,pewter);
}

// The horse's head and streaming mane within the agricultural relief on
// p. 74. Only the visible half of the motif can be read from the plate.
function relief(api,datum,face,h) {
  const {w,panel,ledge,xy}=face, x=w/2;
  const y=h+2.26;
  // The colour plate on View Book leaf 65 resolves the D-shaped frame,
  // its point of attachment above the fascia and the two upright staffs.
  const steps=api.light?12:24;
  for (let i=0;i<steps;i++) {
    const point=(i,r)=>{
      const angle=Math.PI*(.5+i/steps);
      api.vertex(xy(x+.34+r*Math.cos(angle),.36),datum+y+r*Math.sin(angle),scarlet);
    };
    point(i,2.3); point(i+1,2.3); point(i,2.09);
    point(i+1,2.3); point(i+1,2.09); point(i,2.09);
  }
  for (const high of [y-2.09,y+2.3]) {
    panel(x+.33,x+2.9,high-.21,high,scarlet,.36);
  }
  for (const shift of [1.25,1.96]) {
    const u=x+shift;
    ledge(u-.065,u+.065,h,12.45,pewter,.32,dark);
    pennant(api,datum,xy,u,12.32);
  }
  // Swept metal ribbons and head in profile. Coordinates in the plane of
  // the disc are offsets from its centre.
  const ribbon=(pts,tint,d)=>{
    const v=([u,t])=>api.vertex(xy(x+u,d),datum+y+t,tint);
    for (let i=2;i<pts.length;i+=2) {
      v(pts[i-2]); v(pts[i]); v(pts[i+1]);
      v(pts[i-2]); v(pts[i+1]); v(pts[i-1]);
    }
  };
  ribbon([[-1.58,-.66],[-1.51,.01],[-.92,-.69],[-1.14,.64],
    [-.49,-.28],[-.69,1.02],[.16,-.5],[.11,1.32],[.95,-1.5],[.8,1.15],
    [1.96,-1.32],[1.8,.61]],warm,.43);
  ribbon([[-1.03,.61],[-1.14,1.3],[-.63,.76],[-.48,1.18]],silver,.45);
  ribbon([[-1.45,-.62],[-1.34,-.48],[-.81,-.56],[-.87,-.45],
    [-.16,-.1],[-.34,.04]],ochre,.47);
  roundel(api,datum,face,x-.9,y+.35,.11,dark,.5);
  if (!api.light) {
    for (let i=0;i<3;i++) {
      const v=.92-.28*i;
      ribbon([[-.56,v],[-.53,v+.09],[.19,v+.08],[.19,v+.19],
        [.71,v-.08],[.77,v+.03],[1.48,v-.49],[1.59,v-.41]],pewter,.48);
    }
    for (const shift of [0,.22,.44]) {
      ribbon([[-2+shift,-1.38],[-1.89+shift,-1.42],[-.89,-.62],[-.8,-.62]],silver,.48);
    }
  }
  // The lower sweep rises from the frame towards the neck.
  ribbon([[-1.09,-1.84],[-1.04,-1.64],[-.45,-1.97],[-.51,-1.78],
    [.31,-1.26],[.19,-.94],[.89,-.88],[.94,-.58]],milk,.47);
  ribbon([[.22,-1.8],[.11,-1.51],[.68,-1.42],[.66,-1.22],
    [1.53,-1.39],[1.52,-1.2]],warm,.44);
  panel(x-1.08,x+2.7,h+.19,h+.48,milk,.37);
}

function pennant({strip},datum,xy,x,top) {
  // Folded cloth. The gold is taken from View Book leaf 65.
  const pts=[[0,.32],[.77,.64],[1.48,.45],[2.04,.58]].map(([s,t])=>xy(x+s,t));
  for (let i=1;i<pts.length;i++) {
    const a=pts[i-1], b=pts[i], h=datum+top;
    for (const [l,r] of [[a,b],[b,a]]) {
      strip(l,r,h-.67,h,i===2?ochre:saffron);
    }
  }
}

// Guide p. 75, looking down the west front. The long terrace fascia
// continues round the returns above the dark, subdivided openings.
function agriculture({parts},datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  const [plinth,shoulder,spine,...wings]=parts;
  const h=plinth.height_m;
  shell(api,datum,{...plinth,wall:lagoon},bottom,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    const gallery=[13,16,20,26,30,36,37,39,43,47,51].includes(i);
    if (i>=30) panel(0,w,0,h,warm,.024);
    if (gallery) {
      const bays=Math.max(2,Math.round(w/4.1));
      panel(.08,w-.08,.19,2.22,dark,.04);
      for (let j=0;j<bays;j++) {
        const x=j*w/bays;
        panel(x+.16,x+w/bays-.16,.31,2.14,glazing,.075);
        if (!api.light) {
          panel(x+.08,x+.18,.09,2.34,silver,.11);
          panel(x+.11,x+w/bays-.09,1.67,1.77,pewter,.095);
        }
      }
      ledge(0,w,2.23,h,i<30?scarlet:warm,.42,silver);
    } else if (!api.light) {
      for (const y of [1.06,2.05,3.04]) panel(0,w,y,y+.04,pewter,.028);
      for (let x=.25;x<w;x+=3.8) panel(x,x+.04,.02,h,pewter,.03);
    }
    if (i>13 && i<30 && !gallery) panel(0,w,2.23,h,scarlet,.045);
    if ([7,11,18,22,24].includes(i)) doors(face,w/2,Math.min(4,w*.55),2.21);
    if (i===18 || i===22) relief(api,datum,face,h);
    panel(0,w,h-.1,h,i>=13&&i<30?scarlet:milk,gallery ? .47 : .095);
    if (!api.light && i>=11 && i<=29) {
      panel(0,w,h+.5,h+.565,scarlet,.05);
      for (let x=.1;x<w;x+=2.3) panel(x,x+.05,h,h+.52,pewter,.05);
    }
  });
  shell(api,datum,shoulder,bottom);
  // The continuous shallow roof is split into transverse glazing strips.
  // Give the western and eastern fascias equal setbacks from the crest.
  const [ne,nw,sw,heel,se]=spine.pts;
  const crest=spine.height_m;
  const rise=.42;
  const steps=api.light?6:12;
  for (let k=0;k<steps;k++) {
    const t=k/steps,u=(k+1)/steps;
    const arc=v=>datum+crest-rise+rise*Math.sin(Math.PI*v);
    const a=mix(nw,ne,t),b=mix(nw,ne,u),c=mix(sw,se,t),d=mix(sw,se,u);
    api.strip(a,c,arc(t),arc(u),silver,d,b);
    if (k>0) {
      api.vertex(a,arc(t),pewter);
      api.vertex(b,arc(u),pewter);
      api.vertex(nw,arc(0),pewter);
    }
    api.vertex(d,arc(u),pewter);
    api.vertex(c,arc(t),pewter);
    api.vertex(heel,arc(0),pewter);
    if (!api.light) for (let j=1;j<31;j++) {
      const s=j/31;
      api.strip(mix(a,c,s),mix(a,c,s+.00058),arc(t)+.045,arc(u)+.045,
        pewter,mix(b,d,s+.00058),mix(b,d,s));
    }
  }
  shell(api,datum,{...spine,height_m:crest-rise,wall:lagoon,roof:silver},bottom,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    const top=crest-rise;
    for (let j=0;j<3;j++) panel(0,w,top-.31*j-.19,top-.31*j,silver,.12);
    if (i===0) {
      roundel(api,datum,face,w-.67,top-.41,1.02,silver,.24);
      roundel(api,datum,face,w-.67,top-.41,.7,dark,.26,.38);
      for (let j=0;j<(api.light?5:10);j++) {
        const w1=w/(api.light?5:10);
        panel(j*w1,(j+1)*w1,h,top-.85,silver,.035);
        if (!api.light) panel(j*w1,j*w1+.055,h,top-.85,pewter,.065);
      }
      return;
    }
    if (i!==1) return;
    // Curved return over the north entry, terminating in a quarter arch.
    const span=42, steps=api.light?5:12;
    const edge=(j)=>{
      const angle=j*Math.PI/2/steps;
      return [7.65*Math.sin(angle),top-.85-(top-.85-h)*(1-Math.cos(angle))];
    };
    for (let j=0;j<steps;j++) {
      const [d0,y0]=edge(j),[d1,y1]=edge(j+1);
      // Curve the six-metre north return back onto the corner of the
      // surveyed plinth, avoiding a floating square overhang at the entry.
      const bends=api.light?4:8;
      const point=(k,d)=>{
        const a=k*Math.PI/2/bends;
        return face.xy(6*(1-Math.cos(a)),d*Math.sin(a));
      };
      for (let k=0;k<bends;k++) {
        api.strip(point(k,d1),point(k+1,d1),datum+y1,datum+y0,silver,
          point(k+1,d0),point(k,d0));
      }
      api.strip(face.xy(6,d1),face.xy(span,d1),datum+y1,datum+y0,silver,
        face.xy(span,d0),face.xy(6,d0));
      if (!api.light) for (let k=2;k<11;k++) {
        const x=k*3.88;
        api.strip(face.xy(x,d1+.018),face.xy(x+.06,d1+.018),datum+y1+.025,
          datum+y0+.025,pewter,face.xy(x+.06,d0+.018),face.xy(x,d0+.018));
      }
      api.vertex(face.xy(span),datum+h,dark);
      api.vertex(face.xy(span,d0),datum+y0,dark);
      api.vertex(face.xy(span,d1),datum+y1,dark);
    }
    // Yellow rounded stair enclosure interrupting the ribbed roof.
    const segments=api.light?6:14;
    const bow=Array.from({length:segments+1},(_,k)=>{
      const v=k*Math.PI/segments;
      return face.xy(31-2.88*Math.cos(v),8.8+2.88*Math.sin(v));
    });
    shell(api,datum,{pts:[face.xy(28.12),...bow,face.xy(33.88)],
      height_m:top-.74,wall:saffron,roof:warm},datum+h);
    for (let j=0;j<5;j++) {
      const x=1+j*2.75;
      ledge(x,x+.08,top,top+3.7,pewter,.09);
      pennant(api,datum,face.xy,x,top+3.7);
    }
  });
  // The three stepped hoods run along, rather than across, the
  // lagoon front. The aerial drawing on View Book leaf 64 resolves them.
  for (const wing of wings) {
    const [a,b,c,d]=wing.pts;
    for (let j=0;j<3;j++) {
      const u=j/3,v=(j+1)/3;
      const pts=[mix(a,b,u),mix(a,b,v),mix(d,c,v),mix(d,c,u)];
      const top=wing.height_m-j*.76;
      shell(api,datum,{pts,height_m:top,wall:dark,roof:warm},datum+h,(p,q,i)=>{
        if (i!==1 || j!==2) return;
        const {w,panel,ledge}=frame(p,q);
        panel(0,w,h+.16,top-.52,glazing,.045);
        ledge(0,w,top-.38,top,warm,1.25,ochre);
        if (!api.light) for (let x=.24;x<w;x+=3.1) {
          panel(x,x+.13,h,top-.38,silver,.09);
        }
      });
    }
  }
}

// Keep the surveyed chords and round the junctions between them on the
// upper drum. Only the shell above the main roof uses these points.
function soften(pts,steps) {
  return pts.flatMap((p,i)=>{
    const a=mix(p,pts[(i+pts.length-1)%pts.length],.46);
    const b=mix(p,pts[(i+1)%pts.length],.46);
    return Array.from({length:steps+1},(_,j)=>{
      const t=j/steps;
      return mix(mix(a,p,t),mix(p,b,t),t);
    });
  });
}

function dairy({parts},datum,bottom,api) {
  const [hall,drum,tower]=parts;
  const frame=facadeFrame(datum,api);
  const h=hall.height_m;
  // The restaurant faces the lagoon. The open gallery turns the corner
  // beneath the dark canopy in the south view, Guide p. 76.
  shell(api,datum,hall,bottom,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    if (i===8 || i===12 || i===13) {
      panel(.1,w-.1,.18,i===8?3.91:h-.28,dark,.03);
      doors(face,w*.4,1.84,2.21);
      return;
    }
    if (i<=5 || i===9 || i===10) {
      const entry=i<2;
      const bays=Math.ceil(w/3.7);
      const soffit=entry?2.61:1.92;
      panel(0,w,.07,soffit,entry?dark:glazing,.035);
      panel(0,w,3.64,h-.27,dark,.052);
      ledge(0,w,soffit,3.67,milk,entry?1.21:.53,silver);
      ledge(0,w,h-.3,h,milk,1.05,pewter);
      panel(0,w,h-.32,h-.22,ochre,1.07);
      panel(0,w,3.94,4.02,milk,.58);
      if (i===10) {
        // The solid return meets the base of the staff in the Guide view.
        ledge(w*.72,w,.03,3.86,milk,.55,silver);
        ledge(w*.97,w,3.86,h-.28,milk,.24,silver);
      }
      for (let j=0;j<bays;j++) {
        const x=j*w/bays;
        if (!entry || j===0) ledge(x,x+.15,0,soffit,silver,.22);
        panel(x,x+.11,3.66,h-.24,silver,.07);
        if (!api.light) {
          ledge(x,x+.065,3.65,3.99,silver,.55);
          ledge(x+w/bays*.5,x+w/bays*.5+.05,3.65,3.99,silver,.55);
        }
      }
      if (entry) doors(face,w/2,3.8,2.39);
      return;
    }
    ledge(0,w,h-.2,h,hall.wall,.2,silver);
  });
  const roof=drum.height_m;
  shell(api,datum,{...drum,pts:soften(drum.pts,api.light?2:6),wall:milk},datum+h,(a,b)=>{
    const {w,panel}=frame(a,b);
    panel(0,w,roof-.15,roof,pewter,.03);
  });
  // A narrow rectangular blade is silhouetted against the rotunda. Its
  // top stays at Sanborn's 50 feet. Only the staff continues above it.
  shell(api,datum,{...tower,wall:milk},datum+h,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    const top=tower.height_m;
    if (i===2) {
      ledge(w*.28,w*.44,h-1,top,dark,.66,pewter);
      ledge(w*.24,w*.29,h-1,top,milk,.73,silver);
      ledge(w*.44,w*.51,h-1,top,milk,.73,silver);
      ledge(w*.52,w*.60,h-1,top-1,pewter,.21,silver);
      ledge(w*.61,w*.66,h-1,top-1.28,silver,.25,milk);
      ledge(w*.92,w*.97,h-1,top-1.28,silver,.25,milk);
      panel(w*.62,w,top-.92,top,milk,.27);
      panel(w*.64,w-.18,top-1.34,top-1.14,dark,.09);
      for (let j=0;j<3;j++) {
        panel(-.12,w*.25,top-.8-.19*j,top-.74-.19*j,dark,.82);
      }
      ledge(.17,.25,top-.92,top+2.58,pewter,.08);
      pennant(api,datum,face.xy,.22,top+2.58);
    } else {
      panel(0,w,top-1.28,top-1.12,pewter,.04);
      ledge(.12,.28,roof,top,pewter,.12,silver);
    }
  });
}

// Stacked saucers and a needle from the Illinois Host House photograph
// on p. 90. The first ring rests inside the registered 40-foot outline.
function crown(api,datum,drum,shaft) {
  const h=shaft.height_m;
  const {pts}=shaft;
  const center=pts.reduce(([u,v],[x,y])=>[u+x/pts.length,v+y/pts.length],[0,0]);
  const rings=[
    [drum.height_m,1,shaft.wall],[h-5.32,1,silver],[h-5.07,.84,pewter],
    [h-4.34,.84,milk],[h-4.16,.4,pewter],[h-3.71,.4,silver],
    [h-3.47,.79,pewter],[h-3.26,.79,milk],[h-3.06,.29,silver],
    [h-2.53,.29,milk],[h-2.38,.56,pewter],[h-2.22,.56,milk],
    [h-2.1,.13,pewter],[h,.03,dark],
  ];
  let prev=null,level;
  for (const [y,r,tint] of rings) {
    const row=pts.map(p=>mix(center,p,r));
    if (prev) {
      for (const [i,p] of row.entries()) {
        const k=(i+1)%row.length;
        api.strip(prev[i],prev[k],datum+level,datum+y,tint,row[k],p);
      }
    }
    prev=row;
    level=y;
  }
  api.slab(prev,datum+level,dark);
  const frame=facadeFrame(datum,api);
  pts.forEach((p,i)=>{
    const {w,panel,ledge}=frame(p,pts[(i+1)%pts.length]);
    ledge(0,.12,drum.height_m,h-5.33,milk,.14,silver);
    panel(.22,w-.1,drum.height_m+.7,h-5.74,pewter,.045);
    if (!api.light) for (let y=drum.height_m+.86;y<h-5.85;y+=.41) {
      panel(.22,w-.1,y,y+.12,milk,.072);
    }
  });
}

function host({parts},datum,bottom,api) {
  const [base,north,south,drum,shaft]=parts;
  const frame=facadeFrame(datum,api);
  const word=signWriter(datum,api);
  shell(api,datum,{...base,wall:silver},bottom,(a,b,i)=>{
    const face=frame(a,b), {w,ledge}=face;
    if (i===15 || i===19) {
      doors(face,w/2,3,2.61);
      ledge(0,w,2.62,2.98,warm,1.53,pewter);
      for (const k of [-1,1]) {
        const x=w/2+k*1.72;
        ledge(x-.14,x+.14,.06,2.62,milk,.88,silver);
        face.panel(x-.08,x+.08,.46,2.37,ochre,.91);
      }
      if (!api.light) for (let i=0;i<w;i+=.42) {
        face.panel(i,i+.035,2.62,2.98,pewter,1.56);
      }
    }
  });
  for (const part of [north,south]) {
    shell(api,datum,{...part,wall:silver},bottom,(a,b,i)=>{
      const {w,panel,ledge}=frame(a,b);
      const h=part.height_m;
      const bays=Math.round(w/4.3);
      if (i===3 || i===2) {
        panel(.03,w-.03,.62,3.36,dark,.05);
        for (let j=0;j<bays;j++) {
          const x=j*w/bays;
          ledge(x,x+.46,.05,3.43,milk,.6,silver);
          panel(x+.6,x+w/bays-.12,.73,3.16,glazing,.085);
          if (!api.light) {
            panel(x+w/bays*.55,x+w/bays*.55+.06,.65,3.31,silver,.11);
            panel(x+.47,x+w/bays,2.79,2.86,pewter,.11);
          }
        }
        ledge(0,w,3.37,3.68,milk,1.28,silver);
        ledge(0,w,.11,.56,milk,.29,silver);
      }
      panel(0,w,h-.12,h,pewter,.03);
      if (!api.light) {
        for (let x=.14;x<w;x+=1.4) panel(x,x+.045,3.68,h,pewter,.052);
      }
    });
  }
  // Gold panels, rectangular metal-framed glazing and rooftop letters
  // on the faces that look towards the Avenue and the southern approach.
  shell(api,datum,drum,bottom,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    const h=drum.height_m, u=w/2;
    if (i===1 || i===3) return;
    for (let j=0;j<=6;j++) {
      const x=j*(w-.12)/6;
      ledge(x,x+.12,3.69,h,silver,.13);
    }
    ledge(0,.31,3.69,h+1.1,milk,.35,silver);
    ledge(w-.31,w,3.69,h+1.1,milk,.35,silver);
    if (i===4 || i===5 || i===0) {
      // Paired stepped fins flank the lighter lantern.
      for (let j=0;j<6;j++) {
        const x=.21+j*.19, y=h+.18+j*.4;
        ledge(x,x+.19,h,y,silver,.12,pewter);
        panel(x,x+.19,y-.12,y,pewter,.14);
      }
    }
    ledge(u-1.26,u+1.26,4.08,h-1.46,milk,.23,silver);
    panel(u-1.06,u+1.06,4.31,h-1.69,dark,.25);
    panel(u-.07,u+.07,4.31,h-1.69,pewter,.28);
    for (const y of [6.31,8.44]) panel(u-1.06,u+1.06,y,y+.12,silver,.29);
    roundel(api,datum,face,u,h-.74,.62,pewter,.23);
    roundel(api,datum,face,u,h-.74,.51,warm,.26);
    ledge(0,w,h-.08,h,silver,.19);
    if (i===4 || i===5 || i===0) {
      const size=Math.min(.74,(w-.54)/8.56);
      const letters={xy:(x,out)=>face.xy(x,out+.16)};
      word(letters,'ILLINOIS',u-4.22*size,h,size);
    }
  });
  crown(api,datum,drum,shaft);
}

export function drawIslandExhibit(record,datum,bottom,api) {
  if (record.id==='foods_agriculture') return agriculture(record,datum,bottom,api);
  if (record.id==='dairy_exhibit') return dairy(record,datum,bottom,api);
  if (record.id==='illinois_host_house') return host(record,datum,bottom,api);
}
