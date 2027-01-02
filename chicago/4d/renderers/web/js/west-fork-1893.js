// SPDX-License-Identifier: GPL-3.0-or-later
// Midway lots 41 and 10, seen together looking east in Official Views 105.
// See WEST-FORK.md for the photographed faces and the conjectural returns.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const timber='#643b27', shade='#342728', trim='#d09a59', cream='#faebc9';
const glass='#3d484c', slate='#544d44', linen='#e7d4ac';
const {sin,cos,PI,hypot}=Math;

// x runs along the street face and z into the lot. Use both traced end
// depths so the roof and the steps stay within the original plan.
function frame({vertex,strip,light},part,datum) {
  const [a,b,c,d]=part.pts;
  const dist=(p,q)=>hypot(p[0]-q[0],p[1]-q[1]);
  const width=dist(a,b), depth=(dist(a,d)+dist(b,c))/2;
  function xy(x,z) {
    const u=x/width+.5, v=z/depth;
    return [0,1].map(i=>(1-v)*(a[i]+u*(b[i]-a[i]))+v*(d[i]+u*(c[i]-d[i])));
  }
  const at=([x,y,z],t)=>vertex(xy(x,z),datum+y,t);
  function face(t,p,q,r,s) {
    at(p,t); at(q,t); at(r,t);
    if(s){ at(p,t); at(r,t); at(s,t); }
  }
  function panel(l,r,z,y,h,t) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,t);
  }
  function box(l,r,f,b,y,h,t) {
    const pts=[xy(l,f),xy(r,f),xy(r,b),xy(l,b)];
    for(let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+y,datum+h,t);
    face(t,[l,h,f],[r,h,f],[r,h,b],[l,h,b]);
    if(y>0) face(t,[l,y,b],[r,y,b],[r,y,f],[l,y,f]);
  }
  // Reverse one reflected side, retaining the exposed face after a flip.
  function side(sign,t,...points) {
    if(sign<0) points.reverse();
    face(t,...points);
  }
  function beam(x,y,u,v,z,w,t) {
    const k=w*.5/hypot(v-y,u-x),dx=k*(v-y),dy=k*(x-u);
    face(t,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z]);
  }
  function flag(x,z,y,h,us=false) {
    box(x-.042,x+.042,z-.042,z+.042,y,h,timber);
    box(x-.07,x+.07,z-.07,z+.07,h,h+.14,trim);
    roofFlag(vertex,xy(x,z),xy(x+2.1,z),datum+h-.09,1.08,light,us?{colors:['#a03e35',cream],bands:13,canton:'#294062',stars:true}:{colors:[cream]});
  }
  return {xy,face,panel,box,beam,side,width,depth,flag};
}

function cafe(record,datum,bottom,api) {
  const part=record.parts[0],{light,walkEdges,decks}=api;
  const {xy,face,panel,box,beam,side,width,depth,flag}=frame(api,part,datum);
  const h=width/2,low=bottom-datum, sides=[-1,1];
  // T-4618: the recorded tan laid courses of ashlar on a timber chalet. This brown is
  // dark enough for the fair's surfaces to lay boards on the end and rear walls.
  const boards='#9a8260';
  const floor=3.84, front=1.1, gallery=3.32, back=5.8, land=1.86;
  const count=24, rise=floor/count, run=.282, foot=land+run*count;
  function rect(l,r,z,b) { return [xy(l,z),xy(r,z),xy(r,b),xy(l,b)]; }
  function wall(...points) { walkEdges?.(part,points.map(([x,z])=>xy(x,z))); }
  function deck(id,l,r,z,b,y) {
    decks?.push({id:record.id+':'+id,kind:'step',pts:rect(l,r,z,b),y:datum+y});
  }
  // Paired stairs face one another along the west front. Their upper
  // landing opens to the full width of the gallery behind both flights.
  deck('landing',-land,land,front,gallery,floor);
  deck('gallery',-h,h,gallery,back,floor);
  wall([-foot,front],[foot,front]);
  wall([-h,gallery],[-h,depth],[h,depth],[h,gallery]);
  wall([-h,back],[h,back]);
  box(-land,land,front,gallery,low,floor,timber);
  box(-h+.06,h-.06,gallery,back,low,floor,boards);
  box(-h+.06,h-.06,back,depth-.065,low,8.14,boards);
  const between=(a,b)=>[Math.min(a,b),Math.max(a,b)];
  for(const s of sides) {
    wall([s*land,gallery],[s*h,gallery]);
    for(let i=0;i<count;i++) {
      const a=s*(foot-i*run), b=s*(foot-(i+1)*run), y=(i+1)*rise;
      const edges=between(a,b);
      deck('flight:'+s+':'+i,...edges,front,gallery,y);
      box(...edges,front,gallery,low,y,timber);
      if(!light) box(...between(a,a-.05*s),front-.02,gallery,y-.035,y,trim);
      if(i%(light?4:2)===0) {
        for(const z of [front,gallery]) box(a-.046,a+.046,z-.046,z+.046,y,y+1.02,timber);
      }
    }
    for(const z of [front,gallery]) {
      beam(s*foot,rise+1,s*land,floor+1,z-.055,.125,cream);
      beam(s*foot,rise,s*land,floor,z-.06,.23,linen);
      if(!light) beam(s*foot,rise+.65,s*land,floor+.65,z-.06,.064,trim);
    }
    // The sides of the flights screen the small shop windows below
    // the gallery. A band of woodwork carries the diagonal stringer.
    for(let j=0;j<4;j++) {
      const x=s*(land+.72+1.44*j),t=floor-(j+1)*.815;
      panel(x-.62,x+.62,front-.012,.08,t,trim);
      panel(x-.57,x+.57,front-.023,.16,t-.08,glass);
      if(!light) panel(x-.033,x+.033,front-.031,.14,t-.07,cream);
    }
    for(const x of [s*land,s*foot]) {
      const y=Math.abs(x)===foot?rise:floor;
      box(x-.112,x+.112,front-.11,front+.11,y,y+1.12,timber);
      box(x-.145,x+.145,front-.145,front+.145,y+1.12,y+1.23,trim);
    }
  }
  function balustrade(l,r,z) {
    box(l,r,z-.09,z+.09,floor+.95,floor+1.05,timber);
    box(l,r,z-.08,z+.08,floor+.10,floor+.22,trim);
    const n=Math.ceil((r-l)/(light ? .55 : .22));
    for(let i=0;i<n;i++) {
      const x=l+(i+.5)*(r-l)/n;
      panel(x-.05,x+.05,z,floor+.22,floor+.95,timber);
    }
  }
  balustrade(-land,land,front);
  for(const s of sides) {
    const x=s*(h-.07);
    for(const y of [floor+.14,floor+.96]) box(x-.06,x+.06,gallery,back,y,y+.1,timber);
    for(let j=0;j<=8;j++) box(x-.04,x+.04,gallery+j*.30,gallery+j*.30+.08,floor,floor+1,trim);
  }
  balustrade(-h,-land,gallery);
  balustrade(land,h,gallery);

  // Shaded dining room, glazed outer doors and continuous timber fascia.
  const bay=width/12;
  for(let j=0;j<12;j++) {
    const x=(j-5.5)*bay,l=x-bay/2,r=x+bay/2;
    const door=Math.abs(x)<bay;
    for(const [z,y] of [[back,floor],[gallery,0]]) {
      const sill=y+(door ? .03 : .79),top=y+3.24;
      panel(l+.035,r-.035,z-.028,sill-.034,top+.13,timber);
      panel(l+.148,r-.148,z-.045,sill+.09,top,glass);
      if(!light) {
        panel(l+.15,r-.15,z-.06,y+2.53,y+2.59,trim);
        box(x-.045,x+.045,z-.11,z-.04,sill,top,timber);
        if(door) panel(l+.12,r-.12,z-.056,sill,sill+.68,timber);
        else box(l+.04,r-.04,z-.21,z-.04,sill-.06,sill+.08,cream);
      }
    }
    if(j%2===0) {
      box(l,l+.17,gallery-.10,gallery+.1,floor,8.19,timber);
      beam(l+.09,7.07,l+1.06,8.10,gallery-.135,.14,trim);
      if(j>0) beam(l,7.07,l-1.06,8.10,gallery-.135,.14,trim);
    }
  }
  box(h-.17,h,gallery-.1,gallery+.1,floor,8.19,timber);
  box(-h,h,gallery-.15,gallery,floor-.4,floor,timber);
  box(-h,h,gallery-.17,gallery,floor-.29,floor-.23,trim);
  // End windows and rear wall. The axis follows the survey rather than
  // the centre of the wheel behind the cafe.
  for(const s of sides) {
    const x=s*(h-.042);
    for(const y of [.7,floor,7.86]) {
      const [l,r]=between(s*h,s*(h-.15));
      box(l,r,back,depth,y-.14,y,timber);
    }
    for(const y of [1,5.3]) for(let i=0;i<4;i++) {
      const z=back+.4+i*2.15;
      side(-s,glass,[x,y,z],[x,y+2.25,z],[x,y+2.25,z+1.4],[x,y,z+1.4]);
      // A painted frame round each end window, with a hood.
      const v=x+s*.02;
      for(const k of [-.1,1.4]) side(-s,cream,[v,y,z+k],[v,y+2.25,z+k],[v,y+2.25,z+k+.1],[v,y,z+k+.1]);
      side(-s,cream,[v,y+2.25,z-.16],[v,y+2.4,z-.16],[v,y+2.4,z+1.56],[v,y+2.25,z+1.56]);
      if(!light) {
        const u=x+s*.022;
        side(-s,cream,[u,y,z],[u,y,z+1.4],[u,y-.11,z+1.4],[u,y-.11,z]);
        side(-s,trim,[u,y,z+.66],[u,y+2.25,z+.66],[u,y+2.25,z+.73],[u,y,z+.73]);
        side(-s,trim,[u,y+1.67,z],[u,y+1.74,z],[u,y+1.74,z+1.4],[u,y+1.67,z+1.4]);
      }
    }
  }
  for(let i=0;i<12;i++) {
    const x=(i-5.5)*bay;
    for(const y of [1,5.3]) {
      panel(x+.65,x-.65,depth-.044,y,y+2.17,glass);
      panel(x+.78,x-.78,depth-.03,y+2.17,y+2.31,cream);
      panel(x+.78,x-.78,depth-.03,y-.12,y,cream);
      for(const k of [-.7,.7]) panel(x+k+.05,x+k-.05,depth-.03,y,y+2.17,cream);
      if(!light) panel(x+.035,x-.035,depth-.03,y,y+2.17,trim);
    }
  }

  // The front gable crosses a lower roof running along both wings.
  const ridge=8.48, eave=8.15;
  face(slate,[-h,eave,2.37],[h,eave,2.37],[h,10.6,ridge],[-h,10.6,ridge]);
  face(slate,[-h,10.6,ridge],[h,10.6,ridge],[h,eave,depth],[-h,eave,depth]);
  box(-h,h,2.37,back,8.01,eave,timber);
  for(const s of sides) {
    const x=s*h;
    side(s,timber,[x,eave,2.37],[x,eave,depth],[x,10.6,ridge]);
    side(s,slate,[s*6.9,eave,.58],[s*6.9,eave,5.8],[0,11.45,9],[0,11.45,.58]);
    // Fill the exposed cheek under the cross gable and return the roof
    // into the main ridge. Both cheeks need an underside from street level.
    side(s,timber,[s*6.9,eave,5.8],[0,11.45,9],[0,10.1,9],[s*6.9,7.98,5.8]);
    side(-s,timber,[s*6.9,eave-.08,.58],[s*6.9,eave-.08,5.8],[0,11.37,9],[0,11.37,.58]);
    side(s,boards,[s*6.7,eave,.77],[s*6.7,eave,2.95],[s*6.7,eave+.10,.77]);
    beam(0,11.45,s*6.9,eave,.54,.235,cream);
    beam(0,11.18,s*6.64,7.98,.52,.134,timber);
    if(!light) {
      for(let j=1;j<=6;j++) {
        const u=j/7,z=8.99-3.19*u;
        side(s,'#73685c',[s*u*6.9,11.49-3.3*u,.61],[s*(u+.008)*6.9,11.49-3.3*(u+.008),.61],
          [s*(u+.008)*6.9,11.49-3.3*(u+.008),z],[s*u*6.9,11.49-3.3*u,z]);
      }
    }
  }
  face(boards,[-6.9,eave,.76],[6.9,eave,.76],[0,11.45,.76]);
  for(let i=-5;i<=5;i++) panel(i-.072,i+.072,.72,eave,11.39-Math.abs(i)*.536,timber);
  box(-6.9,6.9,.6,3.1,7.92,8.19,timber);
  for(const s of sides) {
    box(s*6.54-.115,s*6.54+.115,gallery-.15,gallery+.15,floor,8.13,timber);
    box(s*6.54-.11,s*6.54+.11,.65,gallery,7.8,7.98,trim);
  }

  // One bank of stretched cloths with a scalloped valance.
  function awning(l,r,z,b,top,drop,t) {
    const y=top-drop;
    face(t,[l,y,z],[r,y,z],[r,top,b],[l,top,b]);
    panel(l,r,z,y-.17,y,linen);
    if(!light) {
      const n=Math.ceil((r-l)/.36);
      for(let i=0;i<n;i++) {
        const a=l+i*(r-l)/n, w=(r-l)/n;
        face(linen,[a,y-.16,z-.008],[a+.26*w,y-.28,z-.008],
          [a+.74*w,y-.28,z-.008],[a+w,y-.16,z-.008]);
      }
    }
  }
  for(let j=-1;j<=1;j++) awning(j*3.94-1.95,j*3.94+1.95,.22,2.18,7.96,1.44,j?cream:linen);
  for(const s of sides) {
    awning(...between(s*6.45,s*13.5),2.04,3.16,7.56,1.03,linen);
    awning(...between(s*9.16,s*13.48),1.82,3.15,3.63,.55,cream);
  }

  // Five pierced panels under the painted names and turned barge trim.
  const panelY=8.15, signZ=.54;
  for(const s of sides) {
    for(let i=0;i<9;i++) {
      const x=s*(2.03+.418*i);
      panel(x-.145,x+.145,.65,panelY+.13,panelY+.38,cream);
      if(!light) {
        beam(x-.15,8.5,x+.15,8.62,.59,.044,timber);
        beam(x-.15,8.62,x+.15,8.5,.59,.044,timber);
      }
    }
    if(!light) for(let i=0;i<46;i++) {
      const x=s*(i+.5)*.147, y=11.37-Math.abs(x)*3.3/6.9;
      panel(x-.041,x+.041,.52,y-.31,y-.02,trim);
    }
  }
  panel(-1.96,1.96,.62,8.17,10.31,linen);
  for(let i=-2;i<=2;i++) {
    const x=i*.74;
    for(let j=0;j<10;j++) {
      const p=a=>[x+.277*cos(a*PI/5),8.38+.135*sin(a*PI/5),.59];
      face(shade,[x,8.38,.59],p(j),p(j+1));
    }
  }
  // Shallow arc under the roof, then the concessionaires on one line.
  function arc(t,...points) {
    face(t,...points.map(([x,y,z])=>[x,y-.084*x*x,z]));
  }
  lettering(arc,'VIENNA CAFE',0,9.74,signZ,2.93,.48,shade,'roman');
  lettering(face,'KOENIG & GREISSER',0,9.02,signZ,3.56,.44,timber,'roman');
  if(!light) for(const s of sides) {
    const x=s*2.66;
    panel(x-.48,x+.48,.68,8.79,9.67,timber);
    panel(x-.37,x+.37,.64,8.89,9.58,glass);
    panel(x-.035,x+.035,.60,8.89,9.58,trim);
    panel(x-.37,x+.37,.60,9.14,9.21,trim);
  }
  // Shaded street door and scalloped drapery along the lower shop windows.
  panel(-1.47,1.47,front-.028,.07,floor-.12,shade);
  for(const s of sides) {
    for(const dx of [.33,1]) {
      const x=dx*s;
      panel(x-.28,x+.28,front-.062,.28,2.57,timber);
      panel(x-.21,x+.21,front-.095,.82,2.38,glass);
    }
    box(s*1.46-.105,s*1.46+.105,front-.26,front,0,floor,timber);
    beam(s*1.46,2.68,0,3.38,front-.29,.14,cream);
    box(s*1.46-.19,s*1.46+.19,front-.35,front,0,.4,trim);
    if(!light) for(let i=0;i<4;i++) {
      const x=s*(2.06+2.83*i);
      for(let k=0;k<8;k++) {
        const p=(j,d)=>[x+2.78*j/8,3.39-.38*sin(PI*j/8)+d,gallery-.24];
        face(linen,p(k,0),p(k+1,0),p(k+1,.105),p(k,.105));
      }
    }
    flag(s*5.97,3.92,8.18,12.44,s>0);
  }

  // The photograph shows the right belvedere. A Week at the Fair,
  // p. 234 shows its mate and the clipped corners of both lanterns.
  for(const s of sides) {
    const tx=s*(h-2.31),tz=4.97;
    const point=(i,r,y)=>[tx+r*cos((i+.5)*PI/4),y,tz+r*sin((i+.5)*PI/4)];
    for(let i=0;i<8;i++) {
      const band=(r,y,H,t)=>face(t,point(i,r,y),point(i+1,r,y),point(i+1,r,H),point(i,r,H));
      band(1.88,8.13,9.73,boards);
      band(1.9,9.06,9.17,timber);
      band(1.96,9.67,9.85,trim);
      band(1.79,9.85,11.31,glass);
      band(2.22,11.31,11.48,trim);
      face(slate,point(i,2.22,11.48),point(i+1,2.22,11.48),point(0,0,13.04));
      const [x,,z]=point(i,1.9,0);
      box(x-.09,x+.09,z-.09,z+.09,9.06,11.45,timber);
      if(!light) band(1.84,10.81,10.87,timber);
    }
    flag(tx,tz,12.92,part.height_m-.14);
  }
}

// The Dream City, "The Volcano of Kilauea", IIT 00034041. The two
// advertisements occupy successive facets to the right of the statue.
// Use the drum itself as the ground for the sign painter's strokes.
function volcanoSigns(walls,vertex,datum,light) {
  const ink='#44302b', outline='#ffefc6';
  function paint(i) {
    const [e,n]=walls[i],dx=walls[i+1][0]-e,dn=walls[i+1][1]-n;
    const w=hypot(dx,dn);
    // Horizontal positions are fractions of one face. Offsets follow
    // the normal rather than the drum radius, even across the wide words.
    const face=(color,a,b,c,d)=>{
      function put([u,y,z]) {
        vertex([e+u*dx+z*dn/w,n+u*dn-z*dx/w],datum+y,color);
      }
      put(a); put(b); put(c);
      if(d) { put(a); put(c); put(d); }
    };
    function line(word,l,r,y,h) {
      lettering(face,word,(l+r)/2,y,.037,r-l,h,ink);
    }
    // Narrow triangular A, long initial H and P, bent L and flared K
    // in the display lettering. Each word has a different silhouette.
    function title(word,x,y,w,h) {
      const advance={H:12,A:12,W:15,I:5,K:11,L:9,U:11,E:10,P:10};
      const scale=w/([...word].reduce((s,c)=>s+advance[c]+1,0)-1);
      function glyph(c,x,y,z,color) {
        const p=(u,v)=>[x+u*scale,y+h*v/10,z];
        function bar(l,r,b,t) { face(color,p(l,b),p(r,b),p(r,t),p(l,t)); }
        switch(c) {
          case 'H':
            face(color,p(0,-3),p(3.4,-2.6),p(3.4,12.7),p(.8,12));
            bar(8.5,12,-1.6,12); bar(2.5,9.5,6.4,8.9);
            break;
          case 'A':
            face(color,p(0,0),p(3,0),p(7.5,10),p(4.3,10));
            face(color,p(8.7,0),p(12,0),p(8.1,10),p(5,10));
            bar(2,10,1.6,3.6);
            break;
          case 'K':
            bar(.3,3.5,0,10);
            face(color,p(1.2,4),p(10,9),p(7.7,10.7),p(1.2,7));
            face(color,p(7.8,0),p(11,0),p(7,8),p(4.1,7));
            break;
          case 'I': bar(.5,4.5,0,10); break;
          case 'L':
            bar(0,3.2,0,10); bar(1,8.8,0,2);
            face(color,p(6.6,2),p(8.8,1),p(8.7,3.5));
            break;
          case 'E':
            bar(0,3.2,0,10); bar(1,9.5,7.9,10);
            bar(1,8,4.6,6.3); bar(1,9.7,0,2.2);
            break;
          case 'P':
            bar(.1,2.74,-2.6,8.7);
            lettering(face,c,x+5*scale,y,z,10*scale,h,color);
            break;
          default: lettering(face,c,x+advance[c]*scale/2,y,z,advance[c]*scale,h,color);
        }
      }
      for(const c of word) {
        if(!light) glyph(c,x-.01,y-.105,.022,outline);
        glyph(c,x,y,.042,ink);
        x+=scale*(advance[c]+1);
      }
    }
    function smallCaps(word,l,r,y,h) {
      const split=l+(r-l)*1.21/(word.length+.21);
      line(word[0],l,split,y,h);
      line(word.slice(1),split+.005,r,y,h*.72);
    }
    // The f in both 'of' groups descends below the running line.
    function of(l,y,h) {
      line('O',l,l+.049,y,h);
      const p=(u,v)=>[l+.01*u,y+v*h,.037];
      face(ink,p(6.6,-.33),p(7.7,-.47),p(7.7,1.25),p(6.6,1.23));
      face(ink,p(6.6,1.18),p(7.7,1.14),p(8.65,1.55),p(7.7,1.74));
      face(ink,p(5.39,.84),p(8.56,.84),p(8.56,1.06),p(5.39,1.06));
    }
    function dimensions(y) {
      line('9',.131,.172,y,.355);
      smallCaps('MILES',.191,.344,y,.429);
      smallCaps('AROUND.',.363,.544,y,.417);
      line('1000',.579,.69,y,.328);
      smallCaps('FT.',.705,.775,y,.424);
      smallCaps('DEEP.',.787,.929,y,.41);
    }
    // Plate 105, the two faces nearest the photographer. The word before CRATER is cut by the
    // plate's edge, and so are the first letters of HAWAII and KILAUEA.
    if(i===10) {
      title('HAWAII',.2,12.35,.5,1.5);
      smallCaps('BURNING',.14,.5,10.95,.72); smallCaps('CRATER',.53,.84,10.95,.72);
      title('KILAUEA',.16,8.66,.74,1.4);
      smallCaps('AROUND',.2,.5,7.28,.44); line('1000',.58,.69,7.28,.42); smallCaps('FT.',.705,.775,7.28,.44); smallCaps('DEEP.',.787,.9,7.28,.44);
    } else if(i===11) {
      title('PELE',.1,13.95,.24,1.05); smallCaps('GODDESS',.37,.57,14.1,.6); of(.585,14.1,.4);
      smallCaps('FIRE',.68,.92,13.85,1.25);
    } else if(i===13) {
      title('HAWAII',.145,12.97,.553,1.155);
      title('KILAUEA',.293,11.022,.573,1.139);
      smallCaps('GREATEST',.11,.351,9.79,.47);
      smallCaps('VOLCANO',.373,.641,9.79,.56);
      line('ON',.661,.713,9.79,.215);
      smallCaps('EARTH.',.74,.925,9.79,.44);
      line('IN',.21,.286,8.571,.389);
      line('ACTION.',.304,.872,8.383,.743);
      dimensions(7.291);
    } else {
      title('HAWAII',.163,12.68,.527,1.208);
      smallCaps('PALACE',.122,.402,11.226,.818);
      of(.423,11.207,.378);
      title('PELE',.526,10.843,.353,1.09);
      smallCaps('BURNING',.175,.512,9.675,.637);
      smallCaps('LAKES',.539,.782,9.675,.639);
      of(.17,8.11,.471);
      title('KILAUEA',.28,7.87,.613,1.124);
      dimensions(6.828);
    }
  }
  for(const i of [10,11,13,14]) paint(i);
}

// Plate 105 shows the drum from the west: smooth, dark and unbroken, its name painted straight on
// the plaster, over a low base with a garlanded band and a looped moulding along its top. A great
// figure of Pele crouches on lava rock against the south side, one arm down and the other raised.
// The south face of the rock, the doors under it and the figure's far side are ours.
function panorama(record,datum,bottom,api) {
  const [drum,part]=record.parts, {strip,light,peak}=api;
  const {xy,face,panel,box,width,depth}=frame(api,part,datum);
  const plaster='#a59a84', pale='#e6d8bd', stone='#cdb08a', ledge='#6a5e50';
  const low=bottom-datum,H=drum.height_m,base=part.height_m-12.1;
  const center=[0,1].map(j=>drum.pts.reduce((sum,p)=>sum+p[j],0)/drum.pts.length);
  const ring=k=>drum.pts.map(p=>p.map((v,j)=>center[j]+k*(v-center[j])));
  const walls=ring(.985), eaves=drum.pts, skirting=ring(.9925), crest=ring(.992);
  const swags=(a,b,y,out)=>garland((u,v,d)=>[a[0]+u*(b[0]-a[0])+d*out[0],datum+y+v,a[1]+u*(b[1]-a[1])+d*out[1]],hypot(b[0]-a[0],b[1]-a[1]));
  // One bay of the base's ornament: two festoons and a rosette below, and along the top the looped
  // moulding, rising to a shell over every other loop. `at(u,y,d)` is a point on that stretch of wall.
  function garland(at,length) {
    const put=(t,p,q,r,s)=>{ for(const v of [p,q,r,p,r,s]) api.vertex([v[0],v[2]],v[1],t); };
    const bays=Math.max(1,Math.round(length/(light?3.4:1.7))), n=light?4:10;
    for(let i=0;i<bays;i++) {
      const u=t=>(i+t)/bays;
      for(let k=0;k<n;k++) {
        const a=k/n,b=(k+1)/n, loop=t=>.34+.26*Math.abs(sin(PI*2*t))+(Math.abs(t-.5)<.13?.14:0), dip=t=>-.42-.5*sin(PI*t);
        put(pale,at(u(a),0,.01),at(u(b),0,.01),at(u(b),loop(b),.01),at(u(a),loop(a),.01));
        put(ledge,at(u(a),loop(a)-.1,.05),at(u(b),loop(b)-.1,.05),at(u(b),loop(b),.05),at(u(a),loop(a),.05));
        if(light) continue;
        put(stone,at(u(a),loop(a),.05),at(u(b),loop(b),.05),at(u(b),loop(b),-.05),at(u(a),loop(a),-.05));
        put(ledge,at(u(a),dip(a),.04),at(u(b),dip(b),.04),at(u(b),dip(b)+.13,.03),at(u(a),dip(a)+.13,.03));
      }
      if(light) continue;
      for(let k=0;k<9;k++) {
        const a=2*PI*k/9,b=2*PI*(k+1)/9, c=at(u(.5),-.55,.07), r=.19, w=length;
        const p=q=>at(u(.5)+r*cos(q)/w,-.55+r*sin(q),.02);
        for(const v of [c,p(a),p(b)]) api.vertex([v[0],v[2]],v[1],k%2?ledge:stone);
      }
    }
  }
  for(let i=0;i<walls.length;i++) {
    const j=(i+1)%walls.length, a=walls[i], b=walls[j], p=skirting[i], q=skirting[j];
    strip(a,b,bottom,datum+H-1.5,plaster);
    // the plain board under the roof's edge leans out like a shallow cove
    const w=(t,u,v,y,Y)=>{ for(const [s,h] of [[u[0],y],[u[1],y],[v[1],Y],[u[0],y],[v[1],Y],[v[0],Y]]) api.vertex(s,datum+h,t); };
    w(ledge,[a,b],[eaves[i],eaves[j]],H-1.5,H-.95);
    strip(eaves[i],eaves[j],datum+H-.95,datum+H-.72,pale);
    strip(p,q,bottom,datum+base,plaster);
    for(const [y,Y] of [[base-.12,base],[base-1.5,base-1.4]]) strip(crest[i],crest[j],datum+y,datum+Y,ledge);
    const out=[(q[1]-p[1]),-(q[0]-p[0])], L=hypot(...out);
    swags(p,q,base,out.map(v=>v/L));
  }
  peak(eaves,datum+H-.72,center,datum+H,drum.roof);
  volcanoSigns(walls,api.vertex,datum,light);

  // The pedestal carries the base's mouldings round under the rock.
  const h=width/2, back=depth-.02;
  box(-h+.05,h-.05,.1,back,low,base,plaster);
  for(const [l,r,f,b] of [[-h+.02,h-.02,.05,back]]) for(const [y,Y] of [[base-.12,base],[base-1.5,base-1.4],[low,.34]]) box(l,r,f,b,y,Y,y>0?ledge:stone);
  const south=[xy(-h+.05,.1),xy(h-.05,.1)], west=[xy(-h+.05,back),xy(-h+.05,.1)], east=[xy(h-.05,.1),xy(h-.05,back)];
  swags(...south,base,[0,-1].map((v,k)=>k?-.05:0)); swags(...west,base,[-.05,0]); swags(...east,base,[.05,0]);
  api.walkEdges?.(part,[...part.pts,part.pts[0]]);
  // doors under the figure, windows either side
  for(const x of [-9.1,-7.2,-5.3,5.3,7.2,9.1]) {
    panel(x-.62,x+.62,.085,.34,base-1.56,ledge); panel(x-.54,x+.54,.07,.4,base-1.62,glass);
    if(!light) { panel(x-.03,x+.03,.06,.4,base-1.62,pale); box(x-.68,x+.68,.02,.1,.3,.38,pale); }
  }
  panel(-3.4,3.4,.06,.02,base-.2,shade);
  for(const x of [-3.5,-1.75,0,1.75,3.5]) box(x-.14,x+.14,.01,.16,0,base-.2,pale);
  panel(-3.6,3.6,.03,base-.66,base-.14,timber);
  lettering(face,'KILAUEA',0,base-.58,.012,4.6,.36,cream,'roman');

  // Lava rock: a cragged heap across the pedestal, steep in front and highest against the drum.
  const rocks=['#a59a84','#a59a84','#8b7e6d','#a59a84','#a59a84'], X=8.6, nx=light?14:60, nz=light?4:15;
  const noise=(x,z)=>.5*sin(x*1.7+z*2.3)+.33*sin(x*3.9-z*3.1+1.4)+.21*sin(x*7.3+z*5.7+.6);
  const seat=part.height_m-7.9;
  function rock(i,j) {
    const x=-X+2*X*i/nx, z=.1+(back-.1)*(j/nz), k=Math.max(0,1-Math.pow(Math.abs(x)/X,2.2)), g=Math.min(1,.3+.8*(j/nz)/.45);
    if(!j||!i||i===nx) return [x,base,z];
    return [x+.16*noise(z*3,x),base+(seat-base)*k*g+.3*noise(x,z)*Math.min(1,k*2),Math.min(back,Math.max(.06,z+(j<nz?.12*noise(x*2,z+4):0)))];
  }
  for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) {
    const a=rock(i,j),b=rock(i+1,j),c=rock(i+1,j+1),d=rock(i,j+1), t=rocks[Math.floor(2.5+2.4*sin(i*.7+j*1.3)*cos(i*.31-j*.8))];
    const good=(p,q,r)=>hypot((q[1]-p[1])*(r[2]-p[2])-(q[2]-p[2])*(r[1]-p[1]),(q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2]),(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))>1e-4;
    if(good(a,b,c)) face(t,a,b,c);
    if(good(a,c,d)) face(t,a,c,d);
  }
  pele(face,light,part.height_m,back);
}

// The goddess: a round, continuous figure of staff. Plate 105 gives her from the west, with a bare
// shoulder and hanging arm, hair blown back to the wall, and a raised hand holding up a flame of
// lava. `high` is the flame's tip.
function pele(face,light,high,back) {
  const skin='#e6d8bd', cloth='#e8d0ae', hair='#cba884', lava='#8b7e6d', folds='#cdb08a';
  const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=(a)=>{ const l=hypot(...a)||1; return a.map(v=>v/l); };
  // A limb: a smooth curve through [x, y, z, r, flat] points, y down from the flame, round in section
  // (`flat` squeezes it front to back). Both ends are closed.
  function limb(rows,tint,{n=12,step=3,ripple=0,wave=0}={}) {
    if(light) { n=5; step=1; }
    const R=rows.map(([x,y,z,r,f=1])=>[x,high+y,z,r,f]), path=[];
    for(let i=0;i<R.length-1;i++) for(let k=0;k<step;k++) {
      const [a,b,c,d]=[R[Math.max(0,i-1)],R[i],R[i+1],R[Math.min(R.length-1,i+2)]], t=k/step;
      path.push(b.map((v,j)=>.5*(2*v+(c[j]-a[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+(3*v-a[j]-3*c[j]+d[j])*t*t*t)));
    }
    path.push(R.at(-1));
    let side=[1,0,0];
    const rings=path.map((p,i)=>{
      const way=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]).slice(0,3));
      side=unit(sub(side,way.map(v=>v*dot(side,way))));
      const up=cross(way,side);
      return Array.from({length:n},(_,k)=>{
        const a=2*PI*k/n, r=Math.max(.012,p[3])*(1+ripple*sin(a*(wave||5)+i*.35)), c=cos(a)*r, s=sin(a)*r*p[4];
        const q=[0,1,2].map(j=>p[j]+side[j]*c+up[j]*s);
        q[2]=Math.min(back,Math.max(.06,q[2])); q[1]=Math.min(high,q[1]); return q;
      });
    });
    const put=(mid,...q)=>{
      const c=cross(sub(q[1],q[0]),sub(q[2],q[0]));
      if(hypot(...c)<2e-5) return;
      const m=q.reduce((s,v)=>s.map((u,j)=>u+v[j]/3),[0,0,0]);
      face(tint,...(dot(c,sub(m,mid))<0?q:[q[0],q[2],q[1]]));
    };
    for(let i=1;i<rings.length;i++) for(let k=0;k<n;k++) {
      const a=rings[i-1][k],b=rings[i-1][(k+1)%n],c=rings[i][(k+1)%n],d=rings[i][k], m=path[i-1].slice(0,3).map((v,j)=>(v+path[i][j])/2);
      put(m,a,b,c); put(m,a,c,d);
    }
    for(const [i,o] of [[0,1],[rings.length-1,rings.length-2]]) for(let k=1;k<n-1;k++) put(path[o].slice(0,3),rings[i][0],rings[i][k],rings[i][k+1]);
  }
  // trunk, from the hips up into the neck, arched back toward the wall
  limb([[0,-8.2,3.05,.9,.8],[0,-7.5,3.1,1.02,.8],[0,-6.7,3.15,.8,.8],[0,-6.1,3.1,.74,.78],[0,-5.3,2.95,.95,.74],[0,-4.7,2.85,.92,.66],[0,-4.3,2.75,.5,.7],[0,-4,2.65,.3,1],[0,-3.6,2.5,.27,1]],skin,{n:18});
  // a pleated bodice under one narrow strap
  limb([[0,-7,3.13,.9,.84],[0,-6.5,3.13,.84,.84],[0,-6.05,3.06,.82,.84],[0,-5.6,2.9,.97,.84],[0,-5.25,2.8,1.02,.8],[0,-4.95,2.82,.99,.72],[0,-4.9,2.85,.9,.6]],cloth,{n:34,ripple:.035,wave:16});
  limb([[-.55,-5.05,2.2,.05],[-.66,-4.62,2.45,.055],[-.7,-4.38,2.8,.055],[-.62,-4.7,3.3,.05]],folds,{n:6});
  // the head, lifted: skull, jaw, nose and brow
  limb([[0,-3.85,2.28,.1],[0,-3.72,2.26,.3],[0,-3.45,2.28,.43],[0,-3.1,2.38,.5],[0,-2.8,2.5,.4],[0,-2.66,2.56,.03]],skin,{n:14});
  limb([[0,-3.05,1.9,.03],[0,-3.25,1.83,.08],[0,-3.36,1.86,.06],[0,-3.4,1.95,.02]],skin,{n:7,step:2}); limb([[-.25,-3.02,1.98,.03],[0,-2.98,1.9,.06],[.25,-3.02,1.98,.03]],skin,{n:6,step:2});
  limb([[-.15,-3.55,1.93,.02],[0,-3.56,1.87,.05],[.15,-3.55,1.93,.02]],folds,{n:6,step:2});
  // hair streaming back to the wall
  for(const [x,y,w,lift] of [[-.34,-2.95,.21,.1],[-.2,-2.72,.24,.3],[0,-2.64,.26,.42],[.2,-2.72,.24,.26],[.34,-2.95,.21,.05],[-.4,-3.25,.18,-.3],[.4,-3.25,.18,-.25],[-.28,-3.5,.16,-.7],[.26,-3.5,.16,-.6]]) {
    limb([[x*.6,y-.02,2.12,.05],[x,y+.06,2.5,w],[x*1.3,y-.1+lift*.4,3.1,w*.95],[x*1.7,y-.42+lift,3.6,w*.8],[x*1.9,y-.36+lift*1.3,4,w*.5],[x*2.4,y-.7+lift*1.2,4.28,.03]],hair,{n:8,ripple:.16,wave:3});
  }
  // the arm that hangs by the wall and rests its hand on the rock
  limb([[-.62,-4.62,2.85,.2],[-.98,-4.72,2.9,.4],[-1.2,-5.25,3.15,.33],[-1.3,-6,3.42,.27],[-1.28,-6.5,3.3,.26],[-1.2,-7,2.95,.2],[-1.16,-7.3,2.7,.13],[-1.15,-7.45,2.5,.17,.6],[-1.15,-7.52,2.28,.12,.6]],skin);
  for(let k=0;k<4;k++) limb([[-1.28+k*.09,-7.5,2.36,.05],[-1.3+k*.1,-7.55,2.14,.055],[-1.3+k*.1,-7.68,1.99,.045],[-1.3+k*.1,-7.76,1.97,.015]],skin,{n:6,step:2});
  // the raised arm, and the flame in its hand
  limb([[.6,-4.65,2.8,.2],[.98,-4.6,2.7,.4],[1.1,-4.05,2.35,.31],[1.08,-3.4,1.98,.25],[.95,-2.8,1.72,.23],[.75,-2.25,1.6,.16],[.68,-2.02,1.55,.13],[.64,-1.84,1.5,.2,.7],[.6,-1.66,1.45,.17,.7]],skin);
  for(let k=0;k<4;k++) limb([[.46+k*.09,-1.72,1.42,.05],[.42+k*.11,-1.52,1.3,.055],[.44+k*.1,-1.36,1.36,.045],[.46+k*.1,-1.28,1.42,.012]],skin,{n:6,step:2});
  limb([[.6,-1.7,1.45,.12],[.62,-1.3,1.5,.27],[.55,-.85,1.55,.24],[.62,-.45,1.62,.14],[.5,0,1.7,.012]],lava,{n:9,ripple:.25,wave:4});
  limb([[.62,-1.4,1.3,.12],[.66,-1,1.1,.2],[.6,-.62,1,.13],[.66,-.2,.86,.02]],lava,{n:8,ripple:.25,wave:3}); limb([[.5,-1.3,1.7,.1],[.44,-.8,1.95,.16],[.5,-.3,2.1,.02]],lava,{n:8,ripple:.25,wave:3});
  // folded legs under a wet drapery, one knee forward
  limb([[-.42,-7.7,2.9,.5],[-.58,-7.35,2.1,.58],[-.66,-7,1.3,.47],[-.64,-7.05,.82,.38],[-.6,-7.7,.72,.33],[-.56,-8.5,.9,.25],[-.52,-9.2,.95,.17]],cloth,{n:14,ripple:.05,wave:7});
  limb([[.42,-7.8,2.9,.52],[.68,-7.75,2.1,.6],[.9,-7.6,1.4,.49],[1,-7.8,.95,.4],[1.05,-8.35,1.1,.33],[1.05,-8.9,1.35,.25]],cloth,{n:14,ripple:.05,wave:7});
  limb([[-.52,-9,1,.15],[-.52,-9.25,.8,.17,.7],[-.52,-9.35,.45,.13,.6],[-.52,-9.38,.2,.03]],skin);
  limb([[0,-6.9,3.1,.84,.82],[0,-7.4,2.85,1.12,.85],[.04,-7.85,2.4,1.2,.72],[.08,-8.3,1.9,1.18,.62],[.1,-8.9,1.7,1.25,.6],[.1,-9.4,1.7,1.35,.6]],folds,{n:30,ripple:.07,wave:9});
  // a loose end of drapery falling behind her
  limb([[-.5,-6.5,2.35,.1],[-.8,-6.6,2.8,.2],[-.82,-6.9,3.4,.24],[-.7,-7.6,3.9,.3],[-.8,-8.6,4,.24]],cloth,{n:10,ripple:.14,wave:4});
}

export const westForkMidway=[['midway_41',cafe],['midway_10',panorama]];
