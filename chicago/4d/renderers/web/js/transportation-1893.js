// SPDX-License-Identifier: GPL-3.0-or-later
import { hallInterior } from './hall-interiors-1893.js';
import { roofFlag } from './roof-cloth-1893.js';
// Adler & Sullivan, Transportation Building. Official Views 39 and 41,
// Flinn's Official Guide pp. 109 and 115. All dimensions in metres.
import { lettering } from './fair-signs-1893.js';

export function drawTransportation(record, datum, bottom, { light, strip, vertex }) {
  const [hall, nave, lantern, door] = record.parts;
  const [a,b,c,d] = hall.pts;
  const span = Math.hypot(d[0]-c[0], d[1]-c[1]);
  const depth = Math.hypot(b[0]-c[0], b[1]-c[1]);
  const half = span/2, mid = depth/2, base = bottom-datum;
  const pi = Math.PI, {cos,sin} = Math;
  const gold='#e9b341', gilt='#ffdf81', highlight='#fff2b6', brass='#ad6b24';
  const rust='#a9442c', vermilion='#c55c35', umber='#773626', shade='#442e2b';
  const terra=hall.wall, brick='#ac5137', peach=nave.wall, buff='#eab47b';
  const ink='#231e20', shadow='#38252a', glass='#83999e', slate='#424c52';
  const teal='#356265', trim='#f9e9c7', stone='#c8b194', bronze='#634132';
  // x runs north along the lagoon facade. z goes in, toward the Annex.
  // Use the complete mapped quadrilateral, including its slight skew.
  function xy(x,z) {
    const u=.5+x/span,v=z/depth;
    const coord=i=>((1-u)*c[i]+u*d[i])*(1-v)+((1-u)*b[i]+u*a[i])*v;
    return [coord(0),coord(1)];
  }
  function point([x,y,z],color,u,v) { vertex(xy(x,z),datum+y,color,u,v); }
  function face(color,p,q,r,s) {
    point(p,color); point(q,color); point(r,color);
    if (s) {point(p,color); point(r,color); point(s,color);}
  }
  function panel(l,r,f,y,h,color) {
    strip(xy(l,f),xy(r,f),datum+y,datum+h,color);
  }
  function horizontal(l,r,f,t,y,color) {
    face(color,[l,y,f],[r,y,f],[r,y,t],[l,y,t]);
  }
  function block(l,r,f,t,y,h,color,cover=color) {
    panel(l,r,f,y,h,color);
    panel(r,l,t,y,h,color);
    strip(xy(l,t),xy(l,f),datum+y,datum+h,color);
    strip(xy(r,f),xy(r,t),datum+y,datum+h,color);
    horizontal(l,r,f,t,h,cover);
    if (y>0) horizontal(l,r,t,f,y,shade);
  }
  function post(x,z,r,y,h,color,n=6) {
    const at=i=>xy(x+r*sin(2*pi*i/n),z-r*cos(2*pi*i/n));
    for (let i=0;i<n;i++) strip(at(i),at(i+1),datum+y,datum+h,color);
  }
  function disc(x,y,z,r,color,n=8) {
    const at=i=>[x+r*cos(2*pi*i/n),y+r*sin(2*pi*i/n),z];
    for (let i=0;i<n;i++) face(color,[x,y,z],at(i),at(i+1));
  }
  function diamond(x,y,z,w,h,color) {
    face(color,[x-w,y,z],[x,y-h,z],[x+w,y,z],[x,y+h,z]);
  }
  // A flag extends over the roof and has a front and back in this
  // single-sided batch. Keep the stripes even in the distant silhouette.
  function flag(x,z,y,h,w,stars=false) {
    post(x,z,.067,y,h,bronze,4);
    roofFlag(vertex,xy(x,z),xy(x+w*.41,z+w),datum+h-.25,w*.64,light,
      {colors:['#af3c32',trim],bands:13,canton:'#2a4464',stars});
  }
  // A semicircle with a separate moulding face and a return into the
  // opening. Rotate with the wall by changing the local frame.
  function arch(at,x,y,r,R,z,back,color,inside,n,fill,outer=color) {
    function p(i,s,t) { return at(x-s*cos(pi*i/n),y+s*sin(pi*i/n),t); }
    for (let i=0;i<n;i++) {
      const a=p(i,r,z), b=p(i+1,r,z), c=p(i+1,R,z), d=p(i,R,z);
      point(a,color); point(b,color); point(c,outer);
      point(a,color); point(c,outer); point(d,outer);
      if (back!==z) face(inside,p(i,r,z),p(i,r,back),p(i+1,r,back),p(i+1,r,z));
      if (fill) face(fill,at(x,y,back),p(i+1,r,back),p(i,r,back));
    }
  }
  const front=(x,y,z)=>[x,y,z];

  // Main nave, clerestory and sloping aisle roofs. Plate 41 puts the upper
  // cornice above the café parapet. The survey's gable is a massing proxy.
  const aisle=7.82, wallY=hall.height_m, upper=11.98, cornice=29.65;
  const end=half-.82, topEnd=half-2.85;
  // Keep the front of the nave clear behind all three gates.
  panel(-end,-5.43,aisle,base,wallY-.64,terra);
  panel(5.43,end,aisle,base,wallY-.64,terra);
  panel(-5.43,5.43,aisle,3.24,wallY-.64,terra);
  panel(end,-end,depth-1.4,base,wallY-.64,terra);
  strip(xy(-end,depth-1.4),xy(-end,aisle),datum+base,datum+wallY-.64,terra);
  strip(xy(end,aisle),xy(end,depth-1.4),datum+base,datum+wallY-.64,terra);
  block(-half+.28,half-.28,aisle-.65,depth-.59,wallY-.64,wallY,bronze,hall.roof);
  block(-topEnd,topEnd,upper,depth-upper,wallY-.26,cornice-.5,vermilion);
  block(-topEnd-.46,topEnd+.46,upper-.53,depth-upper+.53,cornice-.5,cornice,bronze,nave.roof);
  for (const side of [-1,1]) {
    const start=mid+side*(mid-upper+.53),low=mid+side*(mid-aisle+.65);
    const l=side*(half-.28),r=-l;
    face(hall.roof,[l,wallY,low],[r,wallY,low],[r,20.96,start],[l,20.96,start]);
    const u=side*(topEnd+.46),v=-u;
    face(nave.roof,[u,cornice,start],[v,cornice,start],[v,34.32,mid],[u,34.32,mid]);
    for(const sign of [-1,1]) {
      const x=sign*topEnd;
      const edge=mid+side*(mid-upper);
      const p=[x,cornice-.04,edge],q=[x,cornice-.04,mid],t=[x,34.32,mid];
      if (sign===side) face(brick,q,p,t);
      else face(brick,p,q,t);
    }
    if(!light) for(let i=-44;i<=44;i++) {
      const x=i*3.16;
      face('#af7755',[x,cornice+.055,start],[x-side*.123,cornice+.055,start],
        [x-side*.123,34.375,mid],[x,34.375,mid]);
    }
  }

  function band(at,l,r,z,y,h,color) {
    face(color,at(l,y,z),at(r,y,z),at(r,h,z),at(l,h,z));
  }
  function pane(at,l,r,z,y,h,color) {
    const p=at(l,y,z),q=at(r,y,z),s=at(l,h,z),t=at(r,h,z);
    point(p,color,1/256,0); point(q,color,110/256,0); point(t,color,110/256,1);
    point(p,color,1/256,0); point(t,color,110/256,1); point(s,color,1/256,1);
  }
  // Plate 39, thirteen large arcades each side of the portal. The upper
  // register has a pair of windows under every smaller arch.
  function bayRow(at,l,r,count,up,decorated=false) {
    const pitch=(r-l)/count, rad=pitch*(up?.439:.433);
    const sill=up?21.05:3.11, spring=up?23.81:10.21;
    const cap=up?cornice-.52:wallY-.64;
    const n=light?5:8;
    band(at,l,r,.06,sill-.38,sill,umber);
    band(at,l,r,.09,cap-.53,cap-.17,buff);
    band(at,l,r,.16,cap-.16,cap,gold);
    for (let i=0;i<count;i++) {
      const x=l+(i+.5)*pitch,p=x-rad,q=x+rad;
      const tint=up?brick:i%2?rust:vermilion;
      band(at,p,q,.045,sill,spring,shadow);
      const archZ=up?.19:.39;
      arch(at,x,spring,rad,rad+(up?.19:.33),archZ,light?archZ:.05,
        up?umber:tint,umber,n,slate);
      if (up) {
        pane(at,p+.07,x-.09,.093,sill+.14,spring-.13,glass);
        pane(at,x+.09,q-.07,.093,sill+.14,spring-.13,glass);
        if(!light && decorated) {
          band(at,x-.08,x+.08,.14,sill,spring,peach);
          band(at,p,q,.14,spring-.14,spring+.04,buff);
        }
      } else {
        pane(at,p+.1,q-.1,.084,sill+.04,spring-1.71,glass);
        band(at,p,q,.14,spring-1.68,spring-.31,buff);
        for(const s of [-1,1]) {
          const a=x+s*rad/3;
          band(at,a-.13,a+.13,.17,sill,spring-1.68,stone);
          if (!light) {
            const m=x+s*rad;
            band(at,m-.19,m+.19,.23,sill-.46,spring,umber);
            band(at,m-.23,m+.23,.29,spring-1.35,spring-.12,gold);
            face(tint,at(m-.14*s,sill,.38),at(m+.12*s,sill,.045),
              at(m+.12*s,spring,.045),at(m-.14*s,spring,.38));
          }
        }
        if(!light && decorated) for(let k=-2;k<=2;k++) {
          const m=x+k*rad*.38;
          face(terra,at(m-.66,spring-1,.19),at(m,spring-1.59,.19),
            at(m+.66,spring-1,.19),at(m,spring-.41,.19));
        }
      }
      if (!light && decorated) {
        // Thin glazing bars in the fanlights.
        for (const s of [-.66,-.33,0,.33,.66]) {
          const m=x+s*rad;
          band(at,m-.035,m+.035,.11,spring,spring+rad*Math.sqrt(1-s*s),stone);
        }
        for(const s of [.27,.53,.78]) {
          const w=rad*Math.sqrt(1-s*s);
          band(at,x-w,x+w,.12,spring+s*rad-.035,spring+s*rad+.035,peach);
        }
      }
    }
  }
  const east=(x,y,t)=>[x,y,aisle-t], gallery=(x,y,t)=>[x,y,upper-t];
  const west=(x,y,t)=>[-x,y,depth-1.4+t];
  const rear=(x,y,t)=>[-x,y,depth-upper+t];
  const pitch=(end-16.65)/13;
  for (let side of [-1,1]) {
    const l=side<0?-end:16.65;
    bayRow(east,l,l+13*pitch,13,false,true);
    // Alternating circular medallions and winged silhouettes, as on plate 41.
    for (let i=1;i<=13;i++) {
      const x=side*(16.65+i*pitch-(i===13?.73:0));
      disc(x,14.49,aisle-.45,1.24,brass);
      if(!(i%2)) {
        disc(x,14.49,aisle-.48,1.04,trim);
        panel(x-.09,x+.09,aisle-.54,13.74,15.07,teal);
        panel(x-.56,x+.56,aisle-.54,14.91,15.07,teal);
      } else {
        const z=aisle-.51;
        disc(x,14.49,z,.77,trim);
        diamond(x,13.19,z,.64,2.39,trim);
        for(const s of [-1,1]) {
          const a=x+s*.48,b=x+s*(i===13?.84:2.29);
          const p=[a,13.8,z],q=[a,14.48,z],r=[b,15.76,z],t=[x+s*(i===13?.79:1.86),14.16,z];
          if (s<0) face(trim,p,q,r,t);
          else face(trim,t,r,q,p);
        }
      }
      if(!(i%2) && i<13) {
        // Bracket flagstaff and suspended lantern.
        post(x,aisle-1.05,.069,10.44,17.45,bronze,4);
        block(x-.92,x+.92,aisle-1.21,aisle-.93,14.8,15,bronze);
        if(!light) {
          for (const sign of [-1,1]) {
            disc(x+sign*.78,14.42,aisle-1.14,.23,highlight);
            panel(x+sign*.78-.18,x+sign*.78+.18,aisle-1.19,14.58,14.73,bronze);
          }
          flag(x,aisle-.99,17.35,22.73,2.26);
        }
      }
    }
    const returnFace=(x,y,t)=>[side*(end+t),y,mid+side*x];
    const l0=aisle-mid+.05, r0=mid-1.45;
    bayRow(returnFace,side<0?-r0:l0,side<0?-l0:r0,7,false);
    bayRow((x,y,t)=>[side*(topEnd+t),y,mid+side*x],upper-mid,mid-upper,7,true);
  }
  bayRow(gallery,-topEnd,topEnd,56,true,true);
  if (!light) {
    bayRow(rear,-topEnd,topEnd,56,true);
    bayRow(west,-end,end,32,false);
  } else {
    band(rear,-topEnd,topEnd,.05,20,23.82,slate);
    band(west,-end,end,.05,2,11,umber);
  }
  for (let i=-27;i<=27;i++) {
    const x=topEnd*i/28;
    if (light) diamond(x,25.83,upper-.3,.35,.43,gilt);
    else {
      disc(x,25.83,upper-.3,.44,trim);
      panel(x-.043,x+.043,upper-.35,25.52,26.14,teal);
      panel(x-.26,x+.26,upper-.35,26.06,26.14,teal);
    }
    if (!light) {
      panel(x-.048,x+.048,upper-.51,29.59,30.93,bronze);
      for(let j=-2;j<2;j++) {
        const l=x+j*.949;
        panel(l,l+.37,upper-.39,28.65,29.15,buff);
      }
    }
  }
  panel(-topEnd,topEnd,upper-.5,30.87,30.95,bronze);

  // The square frame of the Golden Door is solid beside and above
  // the opening. Five nested archivolts physically step into the shadow.
  const spring=4.82;
  const surround=16.65;
  const archR=[13.05,10.92,9.57,8.19,6.82,5.43];
  const zRing=[2,3.07,3.99,4.88,5.73,6.45];
  const segments=light?18:42;
  const polar=(t,r,z)=>[-r*cos(t),spring+r*sin(t),z];
  for(let i=0;i<5;i++) {
    const r=archR[i+1], R=archR[i], z=zRing[i];
    arch(front,0,spring,r,R,z,zRing[i+1],i?brass:gilt,shade,segments,null,i?shade:gold);
    arch(front,0,spring,r,r+.17,z-.032,z-.032,highlight,null,segments);
    for(let j=0;j<segments;j++) {
      const t=(j+.5)*pi/segments, w=pi/segments*.4;
      // Jackson's closer view shows barred, tapering crests in the
      // outer band. Inner leaves catch light beneath the preceding lip.
      const pt=(u,v,d)=>polar(t+u*w,r+v*(R-r),z-d);
      if (!i) {
        face(bronze,pt(-.75,.46,.072),pt(0,.105,.086),pt(.75,.46,.072));
        face(brass,pt(-.87,.51,.052),pt(.14,.45,.098),pt(.86,.97,.057));
        face(highlight,pt(-.87,.51,.052),pt(.86,.97,.057),pt(-.23,.83,.084));
        if (!light) {
          face(bronze,pt(-.27,.69,.135),pt(.28,.71,.132),pt(.81,.96,.119));
          for(const f of [.24,.335,.425]) {
            const d=(f-.1)*2.2;
            face(gilt,pt(-d,f,.11),pt(d,f,.11),pt(d,f+.037,.11),pt(-d,f+.037,.11));
          }
          face(gilt,pt(-.12,.13,.137),pt(.13,.13,.137),pt(0,.54,.133));
        }
      } else {
        face(i%2?gold:buff,pt(-1,.43,.058),pt(0,.14,.085),pt(1,.43,.058),pt(0,.77,.09));
        if (!light) {
          face(umber,pt(-.5,.41,.112),pt(0,.19,.112),pt(.5,.41,.112),pt(0,.58,.112));
          for (const s of [-1,1]) {
            const a=pt(.82*s,.25,.116), b=pt(.96*s,.57,.11);
            face(gilt,pt(0,.17,.135),s>0?a:b,s>0?b:a);
          }
        }
      }
    }
  }
  block(-surround,-13.05,2.05,aisle+.12,base,18.46,gilt);
  block(13.05,surround,2.05,aisle+.12,base,18.46,gilt);
  // Spandrels and the inscription strips above the outer arch.
  for(let i=0;i<segments;i++) {
    const p=polar(i*pi/segments,13.05,2.05),q=polar((i+1)*pi/segments,13.05,2.05);
    face(peach,p,q,[q[0],18.47,2.05],[p[0],18.47,2.05]);
  }
  // Jackson's 1893 Golden Door print, read from the lagoon. Each line
  // keeps its own strip width, lettering width and cap height in metres.
  // The two sides differ, especially the small seventh line at left.
  const bacon=[
    ['THERE BE THREE THINGS WHICH MAKE A NATION',7.96,7.53,.258],
    ['GREAT AND PROSPEROUS---',6.37,5.12,.277],
    ['A FERTILE SOIL',5.43,3.16,.298],
    ['BUSY WORK SHOPS.',4.46,3.4,.266],
    ['AND EASY CONVEYANCE',3.62,3.35,.244],
    ['FOR MEN AND GOODS',3.12,2.78,.222],
    ['FROM PLACE TO PLACE',2.48,2.17,.178],
    ['BACON',1.89,1.37,.302],
  ];
  const macaulay=[
    ['OF ALL INVENTIONS THE ALPHABET AND',7.93,7.17,.275],
    ['THE PRINTING PRESS ALONE EXCEPTED.',6.79,6.42,.276],
    ['THOSE INVENTIONS WHICH',5.72,5.13,.28],
    ['ABRIDGE DISTANCE',4.84,3.8,.281],
    ['HAVE DONE',3.91,2.39,.283],
    ['MOST FOR',3.19,1.95,.288],
    ['CIVILIZATION',2.61,2.24,.267],
    ['MACAULAY.',2.03,1.85,.281],
  ];
  for (const sign of [-1,1]) {
    const lines=sign<0?bacon:macaulay;
    const edge=sign*12.96;
    for(let j=0;j<lines.length;j++) {
      const [text,span,width,height]=lines[j];
      const y=17.41-j*.742, t=y+.46, end=edge-sign*span;
      const x=(edge+end)/2;
      if(j>0) {
        // Darker back of a folded ribbon joins the exposed faces.
        const a=[edge,y+.742,2.03], b=[end,y,2.03];
        const c=[end,t,2.03], d=[edge,t+.742,2.03];
        if(sign<0) face(buff,a,b,c,d);
        else face(buff,d,c,b,a);
      }
      if(j===0 || j===7) {
        const top=j===0;
        const u=top?end:edge, v=top?end+sign*2.54:edge-sign*.96;
        const h=top?t:y;
        const a=[u,h,2.03], b=[v,h,2.03], c=[v,h+(top ? .185 : -.33),2.03];
        if(sign<0) face(buff,b,a,c);
        else face(buff,a,b,c);
      }
      panel(Math.min(edge,end),Math.max(edge,end),1.995,y,t,highlight);
      if(light) continue;
      const baseline=(y+t-height)/2;
      lettering(face,text,x,baseline,1.954,width,height,shade);
      if(j===0 || j===6) {
        // Quotation marks sit above the cap shoulders.
        const mark=x+(j===0?-1:1)*(width/2+.044);
        if(sign>0 && j===6) panel(mark-.022,mark+.022,1.954,baseline,baseline+.045,shade);
        for(const d of [-.019,.019]) {
          panel(mark+d-.012,mark+d+.012,1.954,baseline+height*.76,baseline+height*1.04,shade);
        }
      }
    }
    block(sign*14.55-1.26,sign*14.55+1.26,1.91,2.08,4.54,18.46,gold);
    block(sign*13.32-.095,sign*13.32+.095,1.87,2.08,4.54,18.61,bronze);
  }
  block(-16.65,16.65,1.91,aisle+.12,18.46,21.1,gold);
  panel(-13.4,13.4,1.84,18.24,18.48,bronze);
  panel(-13.2,13.2,1.83,18.1,18.24,gilt);
  panel(-16.64,16.64,1.82,21,21.14,shade);
  block(-16.85,16.85,1.77,aisle+.03,21.1,21.34,brass);
  block(-19.55,19.55,.12,aisle+.17,21.34,21.77,bronze);
  block(-19.4,19.4,.18,aisle+.09,21.77,23.59,gold);
  block(-19.55,19.55,.12,aisle+.14,23.59,25,shade,hall.roof);
  for (let i=0;i<8;i++) {
    const x=(i-3.5)*5.35;
    diamond(x,24.65,.049,.47,.31,gilt);
    if(!light) block(x-.21,x+.21,.09,1.87,21.02,21.36,bronze);
  }
  function rosette(x,y,z,r) {
    const n=6;
    disc(x,y,z,r,brass,n);
    disc(x,y,z-.016,r*.84,gilt,n);
    if (!light) for(let i=0;i<n;i++) {
      const t=i*2*pi/n;
      const at=(a,b)=>[x+r*(a*cos(t)-b*sin(t)),y+r*(a*sin(t)+b*cos(t)),z-.05];
      face(brass,at(.17,0),at(.46,-.164),at(.8,0),at(.46,.164));
    }
    diamond(x,y,z-.063,r*.24,r*.24,highlight);
  }
  for(let i=-11;i<=11;i++) {
    const x=i*1.66;
    diamond(x,22.68,.136,.8,.8,brass);
    diamond(x,22.68,.111,.62,.62,gilt);
    if(!light) rosette(x,22.68,.097,.36);
  }
  // Twelve large roundels across the header in plate 41. The Field
  // Museum close-up shows curling, three-part tracery inside the circles.
  const scrollPitch=2.69;
  function scroll(x,y) {
    if(!light) disc(x,y,1.82,1.3,gilt,12);
    disc(x,y,1.79,1.21,brass,light?8:12);
    for(let i=0;i<3;i++) {
      const t=i*2*pi/3+pi/2;
      const p=(a,b,d=1.725)=>[x+a*cos(t)-b*sin(t),y+a*sin(t)+b*cos(t),d];
      if(light) {
        face(gilt,p(0,0),p(.75,-.48),p(1.18,-.08),p(.53,.22));
        face(gold,p(.13,.22),p(.98,.24),p(.48,.76));
      } else {
        function curl(j,w) {
          const a=pi*(.69-j*.288), r=.62-j*.059+w;
          return p(.595+r*cos(a),r*sin(a),1.73-w*.17);
        }
        for(let j=0;j<8;j++) {
          face(j<4?highlight:gilt,curl(j,.064),curl(j,-.064),curl(j+1,-.064),curl(j+1,.064));
        }
        face(highlight,p(.14,-.14,1.68),p(.76,-.4,1.68),p(.54,-.13,1.68));
        face(gilt,p(.23,.52),p(.7,.55),p(.58,.94));
      }
    }
    diamond(x,y,1.65,.25,.25,highlight);
  }
  function stud(x,y) {
    if (light) diamond(x,y,1.78,.17,.17,brass);
    else {
      disc(x,y,1.78,.206,brass,6);
      diamond(x,y,1.735,.13,.13,gilt);
    }
  }
  // Shallow silhouettes stand in for the historical reliefs. Jackson
  // and The Columbian Gallery show spoked vehicles among the figures.
  function procession(x,z,s,y,wide) {
    const axle=x-s*(wide?1.48:.86), cy=y+.78;
    if(wide || s<0) {
      const n=light?7:12;
      disc(axle,cy,z,.743,brass,n);
      disc(axle,cy,z-.035,.63,gilt,n);
      if(!light) {
        for(let i=0;i<10;i++) {
          const a=2*pi*i/10;
          face(buff,[axle,cy,z-.06],[axle+.65*cos(a-.102),cy+.65*sin(a-.102),z-.054],
            [axle+.65*cos(a+.102),cy+.65*sin(a+.102),z-.054]);
        }
        disc(axle,cy,z-.08,.12,brass,6);
      }
    }
    const offsets=wide?[-3.68,-2.58,-.47,.4,1.6,2.7,3.54]:
      s<0?[-1.83,.08,.97,1.83]:[-1.75,-.65,.28,1.58];
    for(const u of offsets) {
      const a=x+s*u, h=y+1.93+.187*sin(u*4+s);
      const v=a+.218*cos(u*2), f=h-.38, hem=y+.63+.19*cos(u*3);
      disc(v,h,z-.11,.187,brass,light?4:6);
      face(brass,[a-.29,hem,z-.09],[a+.29,hem,z-.09],[v+.175,h-.14,z-.09],[v-.184,h-.14,z-.09]);
      if(!light) {
        face(buff,[a-.2,hem+.065,z-.143],[a+.19,hem+.044,z-.143],[v+.12,h-.172,z-.143]);
        face(gold,[v-.08,h-.062,z-.16],[v+.165,h-.026,z-.16],[v-.06,h+.152,z-.16]);
      }
      for(const side of [-1,1]) {
        const end=a+side*(.19+.125*sin(u*3)), knee=a+.12*side;
        face(brass,[end-.069,y+.03,z-.082],[end+.078,y+.03,z-.082],
          [knee+.093,hem+.05,z-.082],[knee-.097,hem+.05,z-.082]);
        if(!light) {
          const l=v+side*.355, b=f-.253+.31*sin(u*2+side);
          face(brass,[v,f-.07*side,z-.164],[l,b-.066*side,z-.16],[l,b+.066*side,z-.16],[v,f+.07*side,z-.164]);
        }
      }
    }
  }
  for(let i=-5.5;i<6;i++) scroll(i*scrollPitch,19.81);
  for(let i=-5;i<=5;i++) for(const s of [-1,1]) stud(i*scrollPitch,19.81+s*.99);
  for(const s of [-1,1]) {
    const column=s*scrollPitch*5.5;
    for(let i=1;i<=5;i++) {
      scroll(column,19.81-i*scrollPitch);
      if (!light) for (const side of [-1,1]) stud(column+side*.99,19.81-(i-.5)*scrollPitch);
    }
    // Inset reliefs over the stepped courses of the portal base.
    const l=s>0?5.43:-11.06, r=s>0?11.06:-5.43;
    block(l,r,2.21,aisle+.05,base,spring,gold);
    panel(l,r,2.14,.48,1.1,brass);
    panel(l,r,2.06,.76,1.02,gilt);
    panel(l,r,2.1,4.59,4.77,bronze);
    panel(l+.18,r-.18,2.13,1.22,4.53,brass);
    panel(l+.39,r-.39,2.08,1.44,4.29,gilt);
    procession(s*8.24,1.99,s,1.62,false);
    flag(14.02*s,.45,25,40.7,3.35,true);
  }
  // Recessed tympanum, fan, lettering and three doorways.
  arch(front,0,spring,3.02,5.43,6.45,6.69,bronze,gold,segments,brass);
  arch(front,0,spring,2.92,3.14,6.38,6.38,gilt,null,segments);
  for(let i=0;i<19;i++) {
    const t=pi*(i+.5)/19;
    face(brass,polar(t-.077,4.2,6.39),polar(t,3.15,6.38),polar(t+.077,4.2,6.39),polar(t,5.26,6.38));
    if (!light) {
      face(gold,polar(t-.061,4.06,6.36),polar(t,3.18,6.33),polar(t+.061,4.06,6.36));
      face(bronze,polar(t-.041,4.05,6.27),polar(t,3.51,6.28),polar(t+.041,4.05,6.27),polar(t,4.76,6.33));
    }
  }
  // Tympanum relief, guided by G. W. Peters' Golden Doorway detail.
  // A winged figure rises against a radiating field above two horse heads.
  const relief=(u,v,z=6.53)=>[u,spring+v,z];
  for(let i=0;i<25;i++) {
    const t=pi*(i+.5)/25;
    face(i%2?gilt:gold,polar(t-.058,2.93,6.62),relief(0,.04,6.6),polar(t+.058,2.93,6.62));
  }
  for(const s of [-1,1]) {
    function figure(tint,...pts) {
      const shape=pts.map(([x,y,d])=>relief(s*x,y,d));
      face(tint,...(s>0?shape:shape.reverse()));
    }
    figure(brass,[.08,1.67],[.54,1.66],[1.21,2.21],[.29,2.07]);
    figure(highlight,[.06,1.79,6.46],[.69,1.92,6.46],[1.17,2.19,6.46]);
    figure(bronze,[.08,1.95,6.43],[.61,2.08,6.43],[.77,2.26,6.43],[.53,2.17,6.43]);
    figure(bronze,[.45,.12],[1.27,.19],[1.29,1.38],[.98,1.2]);
    figure(bronze,[1.08,1.08,6.5],[1.62,.74,6.5],[1.7,.87,6.5],[1.35,1.31,6.5]);
    figure(bronze,[1.32,1.22],[1.54,1.49],[1.21,1.29]);
    figure(gilt,[.61,.24,6.46],[1.12,.51,6.46],[1.19,1.27,6.46]);
    figure(highlight,[1.22,1.15,6.45],[1.63,.82,6.45],[1.35,1.21,6.45]);
    if(!light) {
      for(let i=0;i<4;i++) {
        const y=.67+.147*i;
        figure(brass,[.37,y-.26,6.5],[.83,y-.09,6.5],[1.09,y+.14,6.5]);
      }
      disc(1.35*s,spring+1.12,6.41,.061,shade,5);
      disc(1.98*s,spring+.94,6.43,.128,brass,6);
      figure(brass,[1.64,.12],[2.25,.14],[2.09,.71],[1.93,.85]);
      figure(highlight,[1.67,.32,6.41],[2.05,.49,6.41],[1.95,.79,6.41]);
    }
    for(let i=0;i<4;i++) {
      const x=i*.64+.04;
      figure(brass,[x,.05,6.39],[x+.65,.05,6.39],[x+.51,.29,6.4],[x+.33,.35,6.43]);
      figure(gilt,[x+.06,.085,6.34],[x+.48,.23,6.34],[x+.31,.28,6.34]);
    }
  }
  disc(0,spring+2.18,6.38,.145,bronze,8);
  diamond(0,spring+1.77,6.38,.228,.328,bronze);
  face(bronze,relief(-.17,1.62,6.36),relief(.09,.85,6.36),relief(.16,1.61,6.36));
  face(brass,relief(-.45,1.27,6.35),relief(.19,1.45,6.35),relief(.06,1.62,6.35));
  hallInterior('transportation',{vertex,light,xy,datum},0,.32,7.67,5.43,2.92);
  for(const x of [-1.78,1.78]) post(x,6.82,.32,.2,3.29,stone,8);
  block(-5.43,5.43,6.36,7.65,3.24,spring,bronze);
  panel(-4.71,4.71,6.28,3.52,4.45,gilt);
  for(const x of [-5.05,5.05]) {
    panel(x-.295,x+.295,6.28,3.59,4.37,gold);
    diamond(x,3.98,6.21,.19,.22,bronze);
  }
  for (let i=0;i<4;i++) block(-5.4,5.4,1.3+i*1.21,7.67,base,.08*(i+1),stone,trim);
  // Octagonal observation gallery, three openings per face on the lower
  // tier. The inset drum above carries a single stepped opening per face.
  function course(x,z,y,h,r,R,color,n=8) {
    const at=(i,s)=>xy(x+s*sin(2*pi*(i-.5)/n),z-s*cos(2*pi*(i-.5)/n));
    for(let i=0;i<n;i++) strip(at(i,r),at(i+1,r),datum+y,datum+h,color,at(i+1,R),at(i,R));
  }
  function dome(x,z,y,h,r,color,n,steps) {
    for(let i=0;i<steps;i++) {
      const a=i*pi*.5/(steps+1), b=(i+1)*pi*.5/(steps+1);
      course(x,z,y+h*sin(a),y+h*sin(b),r*cos(a),r*cos(b),color,n);
    }
    const a=steps*pi*.5/(steps+1);
    for(let i=0;i<n;i++) {
      const p=(i-.5)*2*pi/n,q=(i+.5)*2*pi/n;
      face(color,[x+r*cos(a)*sin(p),y+h*sin(a),z-r*cos(a)*cos(p)],
        [x+r*cos(a)*sin(q),y+h*sin(a),z-r*cos(a)*cos(q)],[x,y+h,z]);
    }
  }
  course(0,mid,29.7,34.58,8.93,8.93,terra);
  course(0,mid,34.58,34.89,8.93,9.25,brass);
  course(0,mid,34.89,35.22,9.25,9.25,gilt);
  course(0,mid,35.2,39.28,5.24,5.24,shadow);
  course(0,mid,38.94,39.24,8.8,10.196,bronze);
  course(0,mid,39.24,39.47,10.196,10.196,gold);
  course(0,mid,39.47,40.44,10.196,5.22,hall.roof);
  course(0,mid,40.3,45.98,5.11,5.11,peach);
  course(0,mid,45.98,46.33,5.11,4.03,brass);
  dome(0,mid,46.33,lantern.height_m-46.33,4.03,lantern.roof,light?12:24,light?3:6);
  for(let side=0;side<8;side++) {
    const a=side*pi/4;
    const at=(x,y,r)=>[x*cos(a)+r*sin(a),y,mid+x*sin(a)-r*cos(a)];
    const h=9.25*sin(pi/8), w=h/3;
    for(const i of [-2,0,2]) {
      const x=i*w,r=w-.13;
      const [u,,v]=at(x-w,0,8.42);
      post(u,v,.14,35.22,37.81,buff,5);
      arch(at,x,37.71,r,w,8.6,8.17,trim,umber,light?5:8);
      for(const s of [-1,1]) {
        const [l,q]=s<0?[x-w,x]:[x,x+w];
        const yy=s<0?[37.74,38.88]:[38.88,37.74];
        face(terra,at(l,yy[0],8.07),at(q,yy[1],8.07),at(q,39.06,8.07),at(l,39.06,8.07));
      }
    }
    band(at,-h,h,8.57,35.85,36.03,brass);
    if(!light) for(let i=-7;i<=7;i++) band(at,i*.44-.05,i*.44+.05,8.52,35.2,35.86,trim);
    band(at,-1.12,1.12,4.76,40.46,43.01,ink);
    arch(at,0,43,1.12,1.66,4.99,4.77,brass,umber,light?6:10,slate);
    if(!light) {
      arch(at,0,43,1.35,1.44,5.01,5.01,gilt,null,10);
      band(at,-1.13,1.13,4.83,42.48,42.71,gilt);
    }
    for(const s of [-1,1]) {
      band(at,1.39*s-.27,1.39*s+.27,4.97,40.46,43,gold);
      const p=at(0,45.14,4.77),q=at(1.97*s,45.62,4.77),u=at(1.97*s,45.74,4.77),v=at(0,45.26,4.77);
      if(s>0) face(brass,p,q,u,v);
      else face(brass,v,u,q,p);
    }
  }

  flag(0,mid,lantern.height_m-.22,58.14,3.1,true);
  // Werner, A Magnificent Bit of Decoration. The balcony turns a
  // diagonal corner over the relief, with a separate arched face above it.
  // Mirror the south stair on the north side indicated by Jackson.
  for(const side of [-1,1]) {
    const x=side*18.44, z=3.07;
    function solid(l,r,...args) {
      if(side<0) block(-r,-l,...args);
      else block(l,r,...args);
    }
    const l=side<0?-20.14:11.06, r=side<0?-11.06:20.14;
    solid(11.06,20.14,1.52,aisle+.06,base,4.82,gold);
    panel(l+.24,r-.24,1.41,1.04,4.39,brass);
    panel(l+.46,r-.46,1.35,1.26,4.2,gilt);
    panel(l,r,1.34,.46,.94,brass);
    panel(l,r,1.27,.74,.92,gilt);
    procession((l+r)/2,1.28,side,1.39,true);

    // Three decorated panels visible from the approach. Close the
    // underside as well since the balcony projects past its supports.
    const rim=[[13.41,.26],[19.49,.26],[21.55,2.32],[21.55,5.46],[13.41,5.46]];
    for(let i=0;i<rim.length;i++) {
      const a=rim[i],b=rim[(i+1)%rim.length];
      const w=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const dx=(b[0]-a[0])/w,dz=(b[1]-a[1])/w;
      function at(u,y,t) {
        const d=side<0?w-u:u;
        return [side*(a[0]+dx*d+dz*t),y,a[1]+dz*d-dx*t];
      }
      band(at,0,w,0,4.82,6.25,gilt);
      face(gilt,at(0,6.25,0),at(w,6.25,0),[x,6.25,z]);
      face(shade,at(w,4.82,0),at(0,4.82,0),[x,4.82,z]);
      if(i>=3) continue;
      band(at,.095,w-.095,.034,4.95,6.12,brass);
      band(at,.16,w-.16,.061,5.03,6.04,buff);
      if(!light) {
        const count=i===0?7:3,pitch=(w-.35)/count;
        for(let j=0;j<count;j++) {
          const u=.175+(j+.5)*pitch;
          // Approximate the curling ornament with pairs of leaves.
          for(const sign of [-1,1]) {
            const p=(a,b,t)=>at(u+sign*a*pitch,5.53+sign*b,t);
            face(brass,p(-.45,.07,.066),p(-.12,-.29,.083),
              p(.48,-.08,.07),p(.1,.13,.108));
            face(gilt,p(-.32,-.04,.116),p(-.08,-.2,.111),
              p(.38,-.09,.115),p(.07,.015,.13));
            face(gilt,p(.06,.004,.14),p(.37,.17,.111),p(.06,.39,.1));
          }
        }
      }
    }
    // Two brackets on the entrance front and one around the corner.
    for(const [offset,across] of [[14.66,false],[18.33,false],[3.04,true]]) {
      const p=(u,y,t)=>across ? [side*(20.14+t),y,offset+side*u] :
        [side*offset+u,y,1.52-t];
      for(const sign of [-1,1]) {
        const u=.15*sign;
        const points=[p(u,4.23,0),p(u,4.82,1.18),p(u,4.82,0)];
        face(brass,...(sign>0?points:points.reverse()));
      }
      face(gold,p(-.15,4.23,0),p(.15,4.23,0),p(.15,4.82,1.18),p(-.15,4.82,1.18));
    }

    // A row of separate arches on a polygonal drum. Keep the column
    // centres and springs on the same vertices, including the returns.
    block(x-1.48,x+1.48,3.86,5.44,6.25,8.86,shade);
    const d=1.65, w=d*Math.tan(pi/8), n=light?4:6;
    for(let i=-2;i<=2;i++) {
      const t=i*pi/4;
      const at=(u,y,r)=>[x+u*cos(t)+r*sin(t),y,z+u*sin(t)-r*cos(t)];
      for(const u of i===2 ? [-w,w] : [-w]) {
        const [a,,b]=at(u,0,d);
        post(a,b,.104,6.25,7.78,trim,light?4:6);
        course(a,b,7.56,7.8,.12,.232,brass,light?4:6);
      }
      arch(at,0,7.78,w-.107,w,d,light?d:d-.185,gilt,brass,n);
      const rim=j=>at(-w*cos(pi*j/n),7.78+w*sin(pi*j/n),d);
      for(let j=0;j<n;j++) {
        const a=rim(j),b=rim(j+1);
        face(gold,a,b,[b[0],8.86,b[2]],[a[0],8.86,a[2]]);
      }
    }
    block(x-2.42,x+2.42,.65,5.49,8.86,9.03,bronze);
    block(x-2.46,x+2.46,.61,5.53,9.03,9.17,gilt);
    dome(x,z,9.17,1.62,1.82,gold,light?8:16,light?2:4);
    if(!light) {
      // Anchor each rib to its two neighbouring dome facets.
      for(let i=0;i<16;i++) {
        function rib(j,s) {
          const a=j*pi/10,t=(i-.5)*pi/8,r=1.82*cos(a);
          const crest=s===0, h=9.17+1.62*sin(a)+(crest?.044*sin(a):0);
          const v=crest?r+.044*cos(a):r-.046*Math.tan(pi/16);
          return [x+v*sin(t)+s*.046*cos(t),h,z-v*cos(t)+s*.046*sin(t)];
        }
        for(let j=0;j<4;j++) for(const s of [-1,0])
          face(gilt,rib(j,s),rib(j,s+1),rib(j+1,s+1),rib(j+1,s));
      }
    }
    post(x,z,.096,10.72,11.25,brass);
    dome(x,z,11.2,.17,.17,gilt,6,1);

    // The oblique photographs show the decorated return behind the
    // canopy. Only the southern opening clearly resolves the cross bars.
    const jamb=(u,v,t)=>[side*(surround+t),v,5.8+side*u];
    band(jamb,-.71,.71,.05,10.93,12.47,brass);
    band(jamb,-.58,.58,.08,11.05,12.34,shadow);
    if(side<0) {
      band(jamb,-.043,.043,.109,11.05,12.34,gilt);
      band(jamb,-.58,.58,.109,11.65,11.74,gilt);
    }
    if(!light) {
      const returned=(u,v,t)=>[side*(surround+t),v,3.45+side*u];
      for(let j=0;j<3;j++) {
        const h=12.07+j*2.51;
        for(let i=0;i<12;i++) {
          const p=(a,r,t)=>returned(r*cos(a*pi/6),h+r*sin(a*pi/6),t);
          face(brass,p(i,.89,.055),p(i,1.16,.055),p(i+1,1.16,.055),p(i+1,.89,.055));
          face(gilt,p(i,.35,.076),p(i+.5,1.12,.11),p(i+1,.35,.076));
        }
      }
    }

    // Side flight and panelled screens. These meet the lower sill
    // inside the solid hall footprint. Collision stays on the public walk.
    const rise=3.11/16;
    for(let j=0;j<16;j++) {
      const u=1.11+j*.315,y=(j+1)*rise;
      panel(side*27.45-1.34,side*27.45+1.34,u,j?y-rise:base,y,stone);
      horizontal(side*27.45-1.34,side*27.45+1.34,light?u:u-.024,u+.315,y,trim);
      if(!light) panel(side*27.45-1.34,side*27.45+1.34,u-.024,y-.046,y,buff);
    }
    solid(20.14,29.19,6.15,aisle,base,3.11,buff);
    solid(20.14,25.71,2.29,6.15,base,4.23,gold);
    for(const u of [25.91,28.99]) {
      solid(u-.2,u+.2,1.06,6.15,base,4.23,gilt);
      solid(u-.234,u+.234,1,1.58,4.23,4.39,brass);
      solid(u-.25,u+.25,.97,1.61,4.39,4.48,trim);
      solid(u-.22,u+.22,1.59,6.15,4.23,4.31,gilt);
      // Continue the recessed strips down both faces of the stair cheek.
      if(!light) for(const s of [-1,1]) {
        const at=(z,y,t)=>[side*u+s*t,y,3.81+s*z];
        band(at,-2.27,2.27,.227,.61,4.11,brass);
        for(let j=-7;j<=7;j++) {
          const a=.296*j;
          band(at,a-.115,a+.115,.258,1.71,3.56,buff);
          face(gilt,at(a-.14,3.83,.26),at(a,3.61,.26),
            at(a+.14,3.83,.26),at(a,4.05,.26));
        }
      }
    }
    // The first bay above the landing has two substantial uprights
    // with spreading capitals under the frieze in the Werner photograph.
    for(const s of [-1,1]) {
      const u=16.65+pitch*(.5+s*.433/3);
      solid(u-.185,u+.185,aisle-.415,aisle-.058,3.11,8.19,stone);
      course(side*u,aisle-.25,8.13,8.5,.22,.429,brass,8);
    }
    // The bench is visible beside the south stair in Werner. Its cast
    // supports and timber slats are approximate. No matching north view.
    if(side<0) {
      for(const u of [23.08,24.69]) {
        for(const d of [1.62,1.96]) solid(u-.046,u+.046,d-.048,d+.048,base,.42,bronze);
        solid(u-.044,u+.044,1.99,2.08,.42,.94,bronze);
      }
      solid(22.85,24.92,1.53,2.06,.42,.48,umber);
      for(const h of [.54,.68,.82]) solid(22.85,24.92,1.91,2,h,h+.112,umber);
    }
    const m=side*22.925;
    panel(m-2.66,m+2.66,2.24,.61,4.11,brass);
    for(let j=-8;j<=8;j++) panel(m+j*.309-.114,m+j*.309+.114,2.19,1.71,3.56,buff);
    if(!light) for(let j=-4;j<=4;j++) {
      diamond(m+j*.58,1.16,2.19,.24,.4,gilt);
      diamond(m+j*.58,3.84,2.19,.24,.17,gilt);
    }
  }
  // The plate reads TRANSPORTATION EXHIBIT. Short strokes are cheaper
  // here than a separate texture or material for the one inscription.
  if(!light) {
    const strokes={
      T:['0616','1626','1610'],R:['0006','0616','1625','2524','2413','1303','1320'],
      A:['0016','1620','0222'],N:['0006','0620','2026'],S:['2606','0603','0323','2320','2000'],
      P:['0006','0616','1625','2524','2413','1303'],O:['0006','0626','2620','2000'],
      I:['0626','1610','0020'],E:['0006','0626','0313','0020'],X:['0026','0620'],
      H:['0006','0323','2620'],B:['0006','0616','1625','2524','2413','1303','1322','2221','2110','1000']
    };
    const line='TRANSPORTATION EXHIBIT';
    for(let i=0;i<line.length;i++) {
      const l=.407*(i-line.length/2)+.088;
      for(const seg of strokes[line[i]]??[]) {
        const [a,b,c,d]=[...seg].map(Number), dx=c-a, dy=d-b;
        const u=-.023*dy/Math.hypot(dx,dy), v=.023*dx/Math.hypot(dx,dy);
        const pt=(x,y,s)=>[l+x*.115+u*s,3.687+y*.101+v*s,6.247];
        face(shade,pt(a,b,-1),pt(c,d,-1),pt(c,d,1),pt(a,b,1));
      }
    }
  }
  // Flinn counts twelve inventor figures. The paired plinths and dark
  // bronze silhouettes follow the north wing in plate 39. No portraits
  // or particular identities are assigned to the reconstructed poses.
  for(const side of [-1,1]) for(const index of [2,3,6,7,10,11]) {
    const x=side*(16.65+index*pitch),z=4.11;
    const metal=index%2?'#564237':'#574a40';
    block(x-.91,x+.91,z-.86,z+.86,.01,.28,bronze);
    block(x-.68,x+.68,z-.61,z+.61,.28,1.86,umber);
    block(x-.81,x+.81,z-.72,z+.72,1.86,2.05,stone);
    function limb(x1,y1,z1,r,x2,y2,z2,t,color,n=5) {
      const at=(i,X,Y,R)=>xy(x+X+sin(i*2*pi/n)*R,z+Y-cos(i*2*pi/n)*R);
      for(let i=0;i<n;i++) strip(at(i,x1,z1,r),at(i+1,x1,z1,r),y1+datum,y2+datum,
        color,at(i+1,x2,z2,t),at(i,x2,z2,t));
    }
    for(const s of [-1,1]) {
      limb(s*.18,2.04,s*.08,.095,s*.1,2.95,0,.16,metal);
      limb(s*.34,3.1,.01,.09,s*.22,3.57,0,.129,metal);
      limb(s*.34,3.1,.01,.09,s*.18,3.2+(s===side?.32:0),-.3,.073,metal);
    }
    limb(0,2.72,0,.31,0,3.53,0,.277,metal,7);
    limb(0,3.53,0,.277,0,3.66,0,.11,metal,7);
    limb(0,3.62,0,.095,.046*side,3.81,-.05,.151,metal);
    limb(.046*side,3.81,-.05,.151,.034*side,3.94,-.05,.028,bronze);
    if(!light) {
      panel(x-.45,x+.45,z-.62,.5,1.57,brass);
      panel(x-.386,x+.386,z-.635,.56,1.51,bronze);
      block(x-.22,x+.22,z-.36,z-.28,3.14,3.24,stone);
    }
  }
}
