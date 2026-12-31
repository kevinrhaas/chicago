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
    if(i===13) {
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
  paint(13); paint(14);
}

function panorama(record,datum,bottom,api) {
  const [drum,part]=record.parts, {vertex,strip,light,peak}=api;
  const {xy,face,panel,box,width,depth,flag}=frame(api,part,datum);
  const plaster=part.wall, stone='#b1a388', ledge='#8f7961';
  const low=bottom-datum,H=drum.height_m;
  // The guide calls out a polygonal enclosure. The photograph resolves
  // a curved front sign, not another run of pavilion windows.
  const center=[0,1].map(j=>drum.pts.reduce((sum,p)=>sum+p[j],0)/drum.pts.length);
  const ring=k=>drum.pts.map(p=>p.map((v,j)=>center[j]+k*(v-center[j])));
  const walls=ring(.985), eaves=drum.pts, skirting=ring(.994);
  for(let i=0;i<walls.length;i++) {
    const j=(i+1)%walls.length, a=walls[i], b=walls[j];
    strip(a,b,bottom,datum+H-2,plaster);
    strip(eaves[i],eaves[j],datum+H-2.04,datum+H-1.56,stone);
    const p=skirting[i], q=skirting[j];
    strip(p,q,bottom,datum+.94,stone);
    if(!light) {
      const t=[0,1].map(k=>p[k]+.026*(q[k]-p[k]));
      strip(p,t,datum+.94,datum+H-2,cream);
    }
  }
  peak(eaves,datum+H-1.56,center,datum+H,drum.roof);
  volcanoSigns(walls,vertex,datum,light);

  // Faceted corners in plan, finer than the survey polygon behind it.
  const radius=5.12, h=width/2, start=h-radius, y=11.52;
  const n=light?8:18;
  const outlines=[[-h,depth]];
  for(const s of [-1,1]) for(let j=0;j<=n;j++) {
    const a=(j/n-(s<0?1:0))*PI/2;
    outlines.push([s*start+radius*sin(a),radius*(1-cos(a))+.08]);
  }
  outlines.push([h,depth]);
  const pts=outlines.map(([x,z])=>xy(x,z));
  const outline=k=>outlines.map(([x,z])=>xy(x*(1-k),(1-k)*z+k*depth/2));
  for(const [k,l,u,t] of [[.01,low,y,plaster],[0,low,.83,stone],[.004,2.85,3.51,linen],
    [.004,3.54,3.68,ledge],[0,3.68,3.79,cream],[0,y-.35,y,stone]]) {
    const ring=outline(k);
    for(let i=0;i<ring.length;i++) strip(ring[i],ring[(i+1)%ring.length],datum+l,datum+u,t);
  }
  // A looping decorative course and the fine drip mould follow
  // the exposed curved face below the large lettering in plate 105.
  const band=outline(.001);
  for(let i=0;i<band.length-1;i++) {
    const a=band[i], b=band[i+1];
    strip(a,b,datum+3.39,datum+3.44,ledge);
    if(light) continue;
    const count=Math.max(1,Math.round(hypot(a[0]-b[0],a[1]-b[1])/1.2));
    const point=(j,u)=>a.map((v,k)=>v+(b[k]-v)*(j+u)/count);
    for(let j=0;j<count;j++) {
      for(let k=0;k<4;k++) {
        const at=(u,d)=>vertex(point(j,u),datum+3.31-.24*sin(PI*u)+d,ledge);
        const u=k/4, v=(k+1)/4;
        at(u,0); at(v,0); at(v,.044);
        at(u,0); at(v,.044); at(u,.044);
      }
    }
  }
  api.slab(pts,datum+y,slate);
  api.walkEdges?.(part,[...pts,pts[0]]);
  // Wrap the lettering from the west return around the southwest
  // corner. Each glyph is made from the same raised strokes as the
  // other signs on the street.
  function wrap(t,...letters) {
    face(t,...letters.map(([x,Y,d])=>{
      const a=Math.min(x/radius,0);
      return [-start+(radius+d)*sin(a)+Math.max(x,0),Y,.08+radius-(radius+d)*cos(a)];
    }));
  }
  for(const [word,Y,w,size] of [['HAWAII',8.68,5.26,1.08],['CRATER',7.66,3.34,.45],
     ['KILAUEA',5.96,6.14,1.07],['1000 FT. DEEP',5.16,4.66,.41]]) {
    if(size>1&&!light) lettering(wrap,word,-.77,Y-.07,.018,w,size,cream,'block');
    lettering(wrap,word,-.84,Y,.045,w,size,timber,size>1?'block':'sans');
  }
  for(const s of [-1,1]) {
    flag(s*9.4,4.18,y,y+3.42);
    for(let i=0;i<3;i++) {
      const x=s*(6.04+1.76*i);
      panel(x-.66,x+.66,.072,.83,2.56,ledge);
      panel(x-.54,x+.54,.048,.96,2.41,shade);
      panel(x-.49,x+.49,.04,1.21,2.31,glass);
      box(x-.71,x+.71,.015,.24,.84,.97,cream);
    }
  }
  panel(-4.36,4.36,.065,low,5.27,ledge);
  panel(-3.67,3.67,.045,low,4.77,shade);
  for(let i=-2;i<=2;i++) {
    const x=i*1.4;
    panel(x-.65,x+.65,.029,.28,3.27,timber);
    panel(x-.58,x+.58,.012,.69,3.22,glass);
    panel(x-.56,x+.56,.012,3.39,4.49,glass);
  }
  // Build a ragged crag up to the figure from uneven rings of staff.
  const rock=['#8b7864','#a89577','#bbab90','#93836a','#c5b698'];
  function crag(x,z,base,w,d,rise,seed) {
    const m=light?6:9;
    function point(i,k) {
      const a=i*2*PI/m, q=.91+.083*cos(i*41+seed+k);
      return [x+w*sin(a)*q*(1-.31*k),base+k*rise*(.89+.11*sin(i*7+seed)),z-d*cos(a)*q*(1-.31*k)];
    }
    for(let j=0;j<m;j++) {
      const p=point(j,1), q=point((j+1)%m,1);
      face(rock[(j+seed)%5],point(j,0),point((j+1)%m,0),q,p);
      face(rock[(j+seed+1)%5],p,q,[x,base+rise,z]);
    }
  }
  // Radiating masonry over the doorway. The exposed shoulder seen
  // obliquely on the west edge is interpreted as a bank of lava.
  const blocks=light?11:23;
  for(let i=0;i<blocks;i++) {
    function arch(k,r) {
      const a=-PI*k/blocks;
      return [-4.05*r*cos(a),5.13-4.09*r*sin(a),.023];
    }
    face(rock[i%5],arch(i,.99),arch(i+1,.99),arch(i+1,1.31),arch(i,1.31));
  }
  for(let i=0;i<11;i++) {
    const x=(i-5)*.92;
    const h=7.48+1.6*cos(.43*(i-5));
    face(rock[(i+2)%5],[x-.6,6.63,.039],[x+.6,6.63,.039],[x+.25,h+.44,.019],[x-.26,h,.022]);
    if(!light) face(rock[(i+1)%5],[x-.41,6.72,.032],[x+.28,6.72,.032],[x+.25,h-.39,.013]);
  }
  panel(-4,4,.033,5.15,6.62,stone);
  lettering(face,'KILAUEA',0,5.48,.014,6.74,.91,shade,'roman');
  for(const s of [-1,1]) {
    for(let i=0;i<6;i++) crag(s*(4.34-.56*i),1.76,10.51,2.05,1.68,1.37+i*.31,i);
  }
  for(let i=0;i<4;i++) {
    const x=6.84+i*1.15;
    box(x-.069,x+.069,.027,.134,3.81,y-.49,linen);
  }
  crag(0,1.95,11.13,1.72,1.43,2.24,4);
  pele(face,light,part.height_m);
}

// Statue over the entrance. The standing pose and raised hands follow
// the handbook engraving (p. 233). Scale and folds are interpretive.
function pele(face,light,high) {
  const ivory='#e9dac1', cloth='#c4b39f', lava='#956347';
  function form(rows,tint,fold=0) {
    const count=light?6:12;
    function point([x,y,r,d,z],i) {
      const a=i*2*PI/count, scale=1+fold*sin(a*5+y);
      return [x+r*scale*sin(a),high+y,z-d*scale*cos(a)];
    }
    for(let k=1;k<rows.length;k++) for(let i=0;i<count;i++)
      face(tint,point(rows[k-1],i),point(rows[k-1],i+1),point(rows[k],i+1),point(rows[k],i));
  }
  form([[.05,-3.78,.52,.39,1.84],[.12,-3.49,.48,.29,1.96],
    [.1,-2.54,.4,.3,1.99],[-.08,-1.97,.36,.26,2],[-.07,-1.64,.23,.21,2]],cloth,.13);
  form([[-.07,-1.8,.24,.2,2],[0,-1.34,.38,.28,2],[0,-1.21,.42,.22,2],
    [0,-1.12,.14,.16,2],[0,-.99,.12,.13,2]],ivory);
  form([[.05,-1.1,.085,.14,1.86],[0,-.93,.21,.23,1.94],[0,-.73,.19,.22,1.99],
    [0,-.68,.02,.03,1.99]],ivory);
  form([[0,-.81,.2,.21,2.01],[-.08,-.5,.22,.16,2.13],[.01,-.19,.12,.14,2.35],
    [.17,0,.02,.03,2.29]],cloth);
  for(const s of [-1,1]) {
    form([[s*.32,-1.32,.14,.12,2],[s*.41,-1.13,.124,.12,2],
      [s*.56,-.8,.083,.085,2.02],[s*.69,-.4,.063,.065,1.89],
      [s*.79,-.26,.041,.055,1.86]],ivory);
    if(!light) form([[s*.72,-.34,.06,.06,1.84],[s*.76,-.23,.122,.13,1.86],
      [s*.82,-.085,.012,.013,1.89]],lava);
  }
}

export const westForkMidway=[['midway_41',cafe],['midway_10',panorama]];
