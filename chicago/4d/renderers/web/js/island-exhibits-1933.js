/** Official Guide, 1933, pp. 73–77, 90–91 and 208. Official View Book,
 * leaves 12, 64–65. The April Sanborn plan
 * supplies the counterclockwise outlines, their setbacks and roof heights.
 * Face indices refer to that survey order. See ISLAND-EXHIBITS.md. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { hostWall, hostClerestory, hostPier, hostCheeks } from './host-house-1933.js';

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

// Guide p. 74. Stations give the two edges of each cut-out in the 430 x
// 510 detail, with the y axis down. The frame supplies the inferred scale.
// Bridge successive stations with a face, a back and the two exposed edges.
function relief(api,datum,face,h) {
  const {w,ledge,xy}=face, x=w/2, y=h+1.15;
  const u=t=>x+.34+(t-260)*.01, v=t=>y+(230-t)*.01;
  function band(rows,tint,front,back,edge=pewter) {
    const quad=(a,b,c,d,color)=>{
      const add=([p,q,z])=>api.vertex(xy(u(p),z),datum+v(q),color);
      add(a); add(b); add(c); add(a); add(c); add(d);
    };
    // Trim the bends in the broad sweeps. Leave the crest teeth sharp.
    if (!api.light && rows.length>=5 && rows.length<=8) {
      const between=(p,q)=>p.map((n,i)=>.74*n+.26*q[i]);
      rows=rows.flatMap((row,i)=>i && i+1<rows.length
        ? [between(row,rows[i-1]),between(row,rows[i+1])] : [row]);
    }
    let last;
    for (const [a,b,c,d] of rows) {
      const row=[[a,b,front],[c,d,front],[c,d,back],[a,b,back]];
      if (!last) quad(...row,edge);
      else for (let j=0;j<4;j++) {
        const k=(j+1)%4;
        quad(last[j],row[j],row[k],last[k],j===0?tint:edge);
      }
      last=row;
    }
    quad(...last.reverse(),edge);
  }
  const arc=(r,s,depth,back,tint)=>{
    const steps=api.light?12:32;
    const rows=Array.from({length:steps+1},(_,i)=>{
      const a=Math.PI*(i/steps-.5), c=Math.cos(a), t=Math.sin(a);
      return [260-r*c,230+r*t,260-s*c,230+s*t];
    });
    band([[511,230-r,511,230-s],...rows,[511,230+r,511,230+s]],
      tint,depth,back,'#833822');
  };
  arc(230,209,.39,.12,scarlet);
  if (!api.light) arc(224,221,.417,.388,warm);
  for (const shift of [1.25,1.96]) {
    const t=x+shift;
    ledge(t-.065,t+.065,y-2.24,12.45,pewter,.32,dark);
    if (!api.light) {
      ledge(t-.099,t+.099,y-2.12,y-1.99,silver,.38,pewter);
      ledge(t-.085,t+.085,12.38,12.51,warm,.34,ochre);
    }
    pennant(api,datum,xy,t,12.32);
  }
  band([[100,380,118,368],[166,413,174,396],[229,440,238,420],
    [296,446,294,432]],silver,.427,.29);
  band([[258,433,274,435],[258,391,274,390]],milk,.42,.286);
  // The poll is to the left. The muzzle dips to the right below three
  // open sweeps and a serrated crest, with a separate curved piece below.
  band([[159,230,168,215],[168,262,182,239],[190,300,212,279],
    [219,322,230,282],[252,334,268,281],[284,328,291,291],
    [310,314,307,308]],silver,.45,.31);
  band([[167,225,175,194],[180,245,196,190],[203,260,225,205],
    [229,270,236,245],[250,276,263,259],[262,273,268,266]],warm,.56,.417);
  band([[173,211,169,199],[181,206,185,175],[191,202,193,194]],milk,.59,.52);
  band([[181,216,196,192],[221,203,220,175],[254,202,256,172],
    [285,209,294,181],[310,227,323,195],[346,221,354,208]],silver,.471,.306);
  band([[267,279,274,251],[287,286,294,227],[291,265,320,214],
    [310,256,354,212],[351,252,355,240]],warm,.49,.3);
  band([[115,373,123,361],[159,385,168,371],[263,396,262,379],
    [355,399,355,384]],milk,.46,.27);
  band([[122,364,141,376],[207,293,215,309]],silver,.483,.36);
  band([[211,378,233,381],[231,343,249,362],[254,335,274,354],
    [281,337,307,366],[323,361,344,347]],silver,.421,.292);
  if (api.light) return;
  for (let i=0;i<3;i++) {
    const r=10*i;
    band([[143+r,371,151+r,372],[208+r*.4,302+i*5,211+r*.4,307+i*5]],
      warm,.506,.411);
    const t=i*12;
    band([[218,218+t,224,209+t],[253,212+t,257,204+t],
      [275,217+t,280,210+t],[296-6*i,229+t,306-6*i,221+t]],milk,.44,.341);
  }
  band([[190,206,197,184],[219,189,216,168],[250,182,249,155],
    [294,182,295,153],[328,197,334,169],[354,212,356,185]],pewter,.394,.298);
  for (let i=0;i<6;i++) {
    const a=189+25*i,b=186-29*Math.sin(i*.52);
    band([[a,b+11,a+10,b-12],[a+18,b+10,a+29,b-15],[a+29,b+15,a+34,b+8]],
      silver,.424,.314);
  }
  band([[192,244,195,240],[218,260,217,253],[241,270,241,267]],ochre,.574,.556);
  band([[222,309,227,296],[251,317,253,306],[290,315,291,311]],pewter,.481,.449);
  // Raised cheek, small eye and nostril against the longer muzzle.
  roundel(api,datum,face,u(210),v(231),.236,silver,.569);
  roundel(api,datum,face,u(210),v(231),.209,warm,.576);
  band([[172,212,177,203],[187,217,190,213],[192,223,196,220]],silver,.589,.551);
  roundel(api,datum,face,u(190),v(225),.022,pewter,.59);
  band([[248,267,251,262],[257,268,258,264],[261,272,263,271]],pewter,.58,.554);
}

function pennant({strip,flags},datum,xy,x,top,row=false) {
  if(flags) return flags.fly(row?xy(x+.04,.045):xy(x,.16),datum+top,2.04,.67,saffron);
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
    // T-4402. Guide p. 208: "east side, blue, black, red, white". Faces 37
    // onward look east. Keep the blue wall, with a black base, a red line
    // and a white band under the coping. The band heights are estimates.
    const east=i>=37;
    if (i>=30 && !east) panel(0,w,0,h,warm,.024);
    if (east) {
      panel(0,w,0,.55,'#232528',.026);
      panel(0,w,h-.78,h-.64,scarlet,.03);
      panel(0,w,h-.64,h-.1,milk,.03);
    }
    if (gallery) {
      const bays=Math.max(2,Math.round(w/4.1));
      panel(.08,w-.08,.19,2.22,dark,.04);
      for (let j=0;j<bays;j++) {
        const x=j*w/bays;
        panel(x+.16,x+w/bays-.16,.31,2.14,glazing,.075);
        if (i<30) {
          const post=frame(face.xy(x,.58),face.xy(x+.13,.58));
          post.ledge(0,.13,0,2.23,pewter,.16,dark);
          if (!api.light) {
            post.ledge(-.023,.153,.04,.16,silver,.181,pewter);
            post.ledge(-.04,.17,2.11,2.23,silver,.203,pewter);
          }
        }
        if (!api.light) {
          panel(x+.08,x+.18,.09,2.34,silver,.11);
          const center=x+w/bays/2;
          panel(center-.024,center+.024,.31,1.69,pewter,.104);
          panel(x+.11,x+w/bays-.09,1.67,1.77,pewter,.095);
        }
      }
      ledge(0,w,2.23,h,i<30?scarlet:warm,i<30 ? .85 : .42,silver);
      if (i<30) {
        ledge(0,w,2.23,2.31,ochre,.91,pewter);
        if (!api.light) {
          panel(0,w,2.38,2.416,warm,.866);
          for (let x=.23;x<w;x+=2.68) panel(x,x+.017,2.41,h,'#9e3625',.868);
        }
      }
    } else if (!api.light) {
      for (const y of [1.06,2.05,3.04]) panel(0,w,y,y+.04,pewter,.028);
      for (let x=.25;x<w;x+=3.8) panel(x,x+.04,.02,h,pewter,.03);
    }
    if (i>=7 && i<12 && !api.light) {
      for (let x=.82;x<w-.52;x+=1.92) {
        panel(x-.37,x+.37,3.17,3.48,dark,.05);
        ledge(x-.42,x+.42,3.12,3.17,silver,.114,pewter);
      }
    }
    if (i>13 && i<30 && !gallery) panel(0,w,2.23,h,scarlet,.045);
    if ([7,11,18,22,24].includes(i)) doors(face,w/2,Math.min(4,w*.55),2.21);
    if (i===18 || i===22) relief(api,datum,face,h);
    panel(0,w,h-.1,h,i>=13&&i<30?scarlet:milk,gallery ? (i<30 ? .87 : .47) : .095);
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
    if (!api.light) {
      for (let x=42.3;x<w;x+=3.24) panel(x,x+.041,h,top-.85,'#19475f',.045);
      for (let y=h+.83;y<top-.85;y+=.88) panel(42,w,y,y+.035,'#19475f',.042);
    }
    // Curved return over the north entry, terminating in a quarter arch.
    const span=42, steps=api.light?6:18;
    const edge=(j)=>{
      const angle=j*Math.PI/2/steps;
      return [7.65*Math.sin(angle),top-.85-(top-.85-h)*(1-Math.cos(angle))];
    };
    for (let j=0;j<steps;j++) {
      const [d0,y0]=edge(j),[d1,y1]=edge(j+1);
      // Curve the six-metre north return back onto the corner of the
      // surveyed plinth, avoiding a floating square overhang at the entry.
      const bends=api.light?4:12;
      const point=(k,d)=>{
        const a=k*Math.PI/2/bends;
        return face.xy(6*(1-Math.cos(a)),d*Math.sin(a));
      };
      for (let k=0;k<bends;k++) {
        api.strip(point(k,d1),point(k+1,d1),datum+y1,datum+y0,k%2?silver:milk,
          point(k+1,d0),point(k,d0));
      }
      api.strip(face.xy(6,d1),face.xy(span,d1),datum+y1,datum+y0,silver,
        face.xy(span,d0),face.xy(6,d0));
      if (!api.light) for (let k=2;k<11;k++) {
        const x=k*3.88;
        const a=face.xy(x,d1+.052),b=face.xy(x+.104,d1+.052);
        const c=face.xy(x,d0+.052),d=face.xy(x+.104,d0+.052);
        api.strip(a,b,datum+y1+.05,datum+y0+.05,warm,d,c);
        // The two sides of a standing seam have sloping edges. All four
        // vertices take different heights along the arch.
        const side=(left,right)=>{
          for (const v of [left[0],right[0],right[1],left[0],right[1],left[1]]) {
            api.vertex(v[0],datum+v[1],pewter);
          }
        };
        side([[face.xy(x,d1),y1],[face.xy(x,d0),y0]],[[a,y1+.05],[c,y0+.05]]);
        side([[b,y1+.05],[d,y0+.05]],[[face.xy(x+.104,d1),y1],[face.xy(x+.104,d0),y0]]);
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
      height_m:top-.74,wall:saffron,roof:warm},datum+h,(p,q)=>{
        const f=frame(p,q);
        f.panel(0,f.w,top-.84,top-.74,warm,.042);
        if (api.light) return;
        for (let y=h+.84;y<top-.91;y+=.86) f.panel(0,f.w,y,y+.025,ochre,.022);
        f.panel(0,.022,h+.05,top-.84,ochre,.026);
      });
    for (let j=0;j<5;j++) {
      const x=1+j*2.75;
      ledge(x,x+.08,top,top+3.7,pewter,.09);
      pennant(api,datum,face.xy,x,top+3.7,true);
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
        if (i!==1) return;
        const {w,panel,ledge}=frame(p,q);
        ledge(0,w,top-.38,top,warm,1.25,ochre);
        if (!api.light) {
          panel(0,w,top-.37,top-.31,scarlet,1.27);
          for (let x=.26;x<w;x+=2.7) panel(x,x+.028,top-.31,top,silver,1.28);
        }
        if (j!==2) return;
        panel(0,w,h+.16,top-.52,glazing,.045);
        if (!api.light) for (let x=.24;x<w;x+=3.1) {
          panel(x,x+.13,h,top-.38,silver,.09);
        }
      });
    }
  }
}

// Keep the surveyed chords and round the junctions between them on the
// upper drum. Preserve the distinct east corner in the p. 76 view.
function soften(pts,steps,corner=-1) {
  return pts.flatMap((p,i)=>{
    if (i===corner) return [p];
    const a=mix(p,pts[(i+pts.length-1)%pts.length],.46);
    const b=mix(p,pts[(i+1)%pts.length],.46);
    return Array.from({length:steps+1},(_,j)=>{
      const t=j/steps;
      return mix(mix(a,p,t),mix(p,b,t),t);
    });
  });
}

// Official Guide pp. 76 and 208. The photograph fits the later guide's
// 76-foot blade and 48-foot upper wall better than the April 50/35-foot
// labels. Leave the survey points and height records untouched.
function dairyTower(api,datum,tower,h,frame) {
  const {pts,roof}=tower, top=76*.3048, lower=top-3.4;
  const {xy,w,panel,ledge}=frame(pts[2],pts[3]);
  // The leading corner curves into a flat blade. Three dark slots pass
  // around the curve. The right-hand pier ends below them.
  const count=api.light?4:9;
  const corner=Array.from({length:count+1},(_,i)=>{
    const t=Math.PI*i/(2*count);
    return xy(1.37*(1-Math.cos(t)),1.37*(Math.sin(t)-1));
  });
  const end=xy(3.08), back=mix(pts[1],pts[0],3.08/w);
  const high=[...corner,end,back,pts[1]];
  shell(api,datum,{pts:high,wall:milk,height_m:top-.48,roof},datum+h,(a,b,i)=>{
    if (i>count) return;
    const f=frame(a,b);
    for (let j=0;j<3;j++) {
      const y=top-1.29-.215*j;
      if (i>=Math.ceil(count*.55)) {
        // Fine silver lips turn with the three openings on the curved face.
        const end=i===count?f.w-.55:f.w;
        f.panel(0,end,y,y+.109,dark,.024);
        if (!api.light) f.ledge(0,end,y-.029,y,silver,.055,pewter);
      }
      if (!api.light) f.panel(0,f.w,top-3.02-j*1.17,top-2.99-j*1.17,silver,.017);
    }
  });
  shell(api,datum,{pts:[end,pts[3],pts[0],back],wall:silver,height_m:lower,roof},datum+h,(a,b,i)=>{
    if (i!==1 || api.light) return;
    const edge=frame(a,b);
    for (let y=9.44;y<lower;y+=1.24) edge.panel(0,edge.w,y,y+.022,'#aab4b1',.027);
  });
  // The full-depth fin is visible edge-on in front and in profile from the east.
  shell(api,datum,{pts:[xy(3.04,.49),xy(3.2,.49),mix(pts[1],pts[0],3.2/w),back],
    wall:silver,height_m:top,roof:silver},datum+top-1.12);
  ledge(3.04,3.2,h,top-1.12,milk,.49,pewter);
  const edge=mix(pts[1],pts[0],4.09/w);
  shell(api,datum,{pts:[end,xy(4.09),edge,back],wall:pewter,height_m:top-1.12,
    roof:silver},datum+lower);
  ledge(3.2,4.09,h,top-1.12,dark,.18);
  for (let i=0;i<3;i++) ledge(3.2,4.12,top-1.34-.24*i,top-1.23-.24*i,pewter,.41);
  // The lower blade in the Guide, p. 76. Its two narrow zigzags
  // run in parallel down the inset. The relief depth is inferred.
  const left=4.38, right=w-.39, half=(right-left)/2;
  ledge(4.09,left,h,lower,milk,.31,silver);
  ledge(right,w,h,lower,milk,.31,silver);
  panel(left,right,h,lower-.44,'#aab4b1',.06);
  for (let i=0;i<3;i++) ledge(left-.02,right+.01,lower-.43+.16*i,
    lower-.34+.16*i,silver,.26,pewter);
  const pitch=(lower-.56-h)/28;
  for (let col=0;col<2;col++) {
    const x=left+half*col;
    for (let j=0;j<28;j++) {
      const y=h+j*pitch, u=x+.032, v=x+half-.032;
      const ribbon=(near,far,base,cap,tint)=>{
        const a=xy(u,near), b=xy(v,near), c=xy(u,far), d=xy(v,far);
        const l=datum+y+(j%2?pitch:0), r=datum+y+(j%2?0:pitch);
        api.vertex(a,l+base,tint); api.vertex(b,r+base,tint); api.vertex(d,r+cap,tint);
        api.vertex(a,l+base,tint); api.vertex(d,r+cap,tint); api.vertex(c,l+cap,tint);
      };
      if (api.light) ribbon(.094,.094,0,.066,pewter);
      else {
        ribbon(.06,.117,0,.055,'#718380');
        ribbon(.117,.06,.055,.103,silver);
      }
    }
  }
  // The pre-exposition photograph shows a small, tiered terminal.
  const pole=frame(xy(.67,-1.07),xy(.75,-1.07));
  const tip=top+6.53;
  pole.ledge(0,pole.w,top-.48,tip,pewter,.08);
  for (let j=0;j<3;j++) {
    const y=tip-.32+.12*j;
    pole.ledge(-.085,.165,y,y+.07,pewter,.17,silver);
  }
}

// The construction view on p. 47 of the pre-exposition book shows the
// flight approaching the gallery from the south. Its rise and run follow
// the photographed gallery level and available space beside the wall.
function dairyStair(api,datum,bottom,face) {
  const {xy,ledge,panel}=face;
  const steps=16, rise=.17, run=.29, width=1.29;
  for (let i=0;i<steps;i++) {
    const x=.86+i*run, next=x+(i===steps-1?1.68:run);
    const pts=[xy(x,width),xy(next,width),xy(next),xy(x)];
    const y=datum+rise*(i+1);
    api.strip(pts[3],pts[0],i?y-rise:bottom,y,milk);
    api.strip(pts[0],pts[1],bottom,y,silver);
    if (i===steps-1) api.strip(pts[1],pts[2],bottom,y,silver);
    api.slab(pts,y,pewter);
    if (!api.light) api.strip(xy(x-.012),xy(x-.012,width),y-.042,y,silver);
    api.decks.push({id:'dairy_exhibit:stair:'+i,kind:'step',pts,y});
  }
  // A bright edge follows the rise in both views. Keep it outside
  // the walking surface. The slab already carries all sixteen treads.
  const toe=.86, head=toe+(steps-1)*run;
  const stringer=(x0,x1,y0,y1)=>{
    const p=xy(x0,width),q=xy(x0,width+.07);
    const r=xy(x1,width),s=xy(x1,width+.07);
    for (const [point,z] of [[q,y0-.14],[s,y1-.14],[s,y1],[q,y0-.14],[s,y1],[q,y0]]) {
      api.vertex(point,datum+z,silver);
    }
    api.strip(p,q,datum+y0,datum+y1,milk,s,r);
    api.strip(q,p,datum+y0-.14,datum+y1-.14,pewter,r,s);
    if (x0===toe) api.strip(p,q,datum+y0-.14,datum+y0,silver);
    if (x0===head) api.strip(s,r,datum+y1-.14,datum+y1,silver);
  };
  stringer(toe,head,rise,steps*rise);
  stringer(head,head+1.68,steps*rise,steps*rise);
  const landing=steps*rise;
  ledge(5.29,6.71,landing,5.1,pewter,.065);
  panel(5.4,6.61,landing,4.99,dark,.09);
  ledge(5.29,6.71,5.1,5.22,milk,.51,silver);
  // A shallow hood turns over the stair in the guide's south view.
  ledge(3.39,9.52,5.78,5.98,pewter,1.46,dark);
  if (!api.light) {
    panel(5.48,6.53,3.16,4.91,glazing,.11);
    panel(5.57,5.62,3.71,4.1,silver,.14);
  }
}

// The pre-exposition book, p. 47, shows a high ribbon of glazing
// under the projecting east cornice, with a narrow shelf below the
// lights. Stop the run short of the blind bay beside the return.
function dairyEast({w,ledge,panel},light) {
  const start=w*.33, end=w*.87, bay=(end-start)/9;
  ledge(start,w,5.98,8.81,milk,.37,silver);
  ledge(end,w,0,5.98,dark,.052);
  panel(start,end,5.27,5.98,dark,.048);
  ledge(start,end,5.19,5.27,silver,.53,pewter);
  for (let i=0;i<9;i++) {
    const x=start+i*bay;
    panel(x+.045,x+bay-.045,5.32,5.94,'#364c56',.082);
    if (!light) {
      ledge(x-.025,x+.025,5.27,5.98,pewter,.146,silver);
      panel(x,x+.019,.03,5.19,silver,.026);
    }
  }
  if (!light) {
    ledge(start,end,.06,.21,pewter,.08,silver);
    for (let y=1.45;y<5;y+=1.25) panel(start,end,y,y+.019,silver,.023);
    for (let i=0;i<3;i++) panel(.05,start,4.91+1.32*i,4.94+1.32*i,silver,.035);
  }
}

function dairy({parts},datum,bottom,api) {
  const [hall,drum,tower]=parts;
  const frame=facadeFrame(datum,api);
  const h=hall.height_m;
  shell(api,datum,hall,bottom,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    if (i===8 || i===12 || i===13) {
      const x=w*(i===8 ? .34 : i===13 ? .93 : .535);
      if (i===8) panel(0,w,.05,4.95,dark,.035);
      if (i===12) {
        // The square inset beside the foot of the tower is visible
        // even before the cladding was finished. Its use is uncertain.
        ledge(2.13,2.94,1.49,2.3,pewter,.052);
        panel(2.18,2.89,1.54,2.25,'#aab4b1',.077);
      }
      if (i===13) dairyEast(face,api.light);
      ledge(x-.55,x+.55,0,2.22,silver,.075);
      panel(x-.47,x+.47,0,2.15,'#192327',.086);
      if (!api.light) {
        ledge(x-.6,x+.6,2.19,2.24,milk,.159,pewter);
        panel(x-.412,x+.412,.19,2.05,dark,.096);
        panel(x+.34,x+.393,1,1.36,silver,.11);
        for (const t of [-.435,.385]) panel(x+t,x+t+.05,.09,2.13,pewter,.117);
      }
      return;
    }
    if (i===10) {
      // Free-standing piers below the fascia. The balcony rail sits
      // clear of the upper windows and wraps round to the stair side.
      panel(0,w,.04,h-.17,'#172327',.035);
      ledge(-.05,w+.24,2.21,4.35,milk,.52,silver);
      panel(-.05,w+.24,4.28,4.35,silver,.545);
      ledge(w*.66,w,.02,2.24,milk,.49,silver);
      panel(w*.705,w*.765,.02,2.28,dark,.51);
      const posts=frame(face.xy(0,.26),face.xy(w,.26));
      const rail=frame(face.xy(0,.457),face.xy(w,.457));
      for (let j=0;j<3;j++) {
        const x=.34+3.41*j;
        posts.ledge(x,x+.18,0,2.21,milk,.19,silver);
        if (!api.light) {
          posts.ledge(x-.018,x+.198,.03,.14,pewter,.208,silver);
          posts.ledge(x-.035,x+.215,2.12,2.21,silver,.221,pewter);
        }
      }
      for (let j=0;j<=10;j++) {
        const x=.05+j*(w+.09)/10;
        rail.ledge(x,x+.06,4.35,4.61,milk,.062,silver);
        if (!api.light && j<10) {
          panel(x,x+.05,4.35,h-.19,'#52605f',.053);
          panel(x+.075,Math.min(w,x+(w+.09)/10-.038),4.44,5.8,'#39474b',.046);
          if (x<w*.66) panel(x,x+.05,0,2.21,'#37474a',.055);
        }
      }
      rail.ledge(0,w+.25,4.61,4.68,milk,.088,silver);
      ledge(-.4,w+.35,5.84,6.02,milk,.96,silver);
      ledge(-.14,w-.11,6.02,h,milk,.65,pewter);
      if (!api.light) {
        ledge(-.46,w+.39,5.924,5.963,silver,1.026,pewter);
        ledge(-.11,w+.24,2.21,2.28,silver,.54,pewter);
        ledge(w*.705,w*.765,2.28,2.35,pewter,.64,silver);
        panel(w*.716,w*.753,.23,2.14,glazing,.532);
        panel(w*.752,w*.758,.94,1.32,milk,.552);
      }
      return;
    }
    if (i===11) {
      panel(0,w*.53,4.35,5.86,dark,.032);
      if (!api.light) {
        for (let j=0;j<3;j++) {
          const x=j*1.66;
          panel(x+.04,x+1.60,4.44,5.71,'#39474b',.047);
          panel(x,x+.037,4.35,5.78,pewter,.078);
        }
      }
      ledge(0,w,5.98,6.06,milk,.35,silver);
      ledge(0,3.41,2.21,4.35,milk,.24,silver);
      panel(-.52,3.41,4.28,4.35,silver,.26);
      const rail=frame(face.xy(0,.179),face.xy(w,.179));
      rail.ledge(-.47,3.41,4.61,4.68,milk,.088,silver);
      for (let j=0;j<3;j++) rail.ledge(.04+1.63*j,.1+1.63*j,4.35,4.61,milk,.062,silver);
      dairyStair(api,datum,bottom,face);
      return;
    }
    if (i<=5 || i===9) {
      const entry=i<2;
      const bays=Math.ceil(w/3.7);
      const soffit=entry?2.61:2.21;
      panel(0,w,.07,soffit,entry?dark:glazing,.035);
      panel(0,w,4.35,h-.27,dark,.052);
      ledge(0,w,soffit,4.35,milk,entry?1.21:.53,silver);
      ledge(0,w,h-.23,h,milk,.98,pewter);
      panel(0,w,4.61,4.68,milk,.58);
      for (let j=0;j<bays;j++) {
        const x=j*w/bays;
        if (!entry || j===0) ledge(x,x+.15,0,soffit,silver,.22);
        panel(x,x+.11,4.35,h-.24,silver,.07);
        if (!api.light) {
          ledge(x,x+.065,4.35,4.65,silver,.55);
          ledge(x+w/bays*.5,x+w/bays*.5+.05,4.35,4.65,silver,.55);
        }
      }
      if (entry) doors(face,w/2,3.8,2.39);
      return;
    }
    ledge(0,w,h-.2,h,hall.wall,.2,silver);
  });
  // Stepped south parapet and the taller return behind the gallery.
  const pts=hall.pts;
  const south=frame(pts[10],pts[11]);
  const section=(x0,x1,y0,y1,z,wall)=>shell(api,datum,{
    pts:[south.xy(x0,-y0),south.xy(x1,-y0),south.xy(x1,-y1),south.xy(x0,-y1)],
    height_m:z,wall,roof:hall.roof},datum+h);
  section(.36,6.52,1.12,7.5,7.28,milk);
  section(6.52,south.w,1.12,7.5,8.33,milk);
  section(1.21,south.w,7.5,13.1,8.81,milk);
  const pier=mix(pts[12],pts[13],.443);
  const wing=[pts[12],pier,pts[13],pts[14],pts[15]];
  shell(api,datum,{...hall,pts:wing,height_m:8.81},datum+h,(a,b,i)=>{
    if (i===1) {
      const f=frame(a,b);
      f.panel(0,f.w,.04,8.77,dark,.046);
      f.ledge(-.06,.035,0,8.81,milk,.38,silver);
      if (!api.light) {
        f.ledge(0,f.w,8.7,8.81,pewter,.176,silver);
        f.ledge(f.w-.67,f.w-.55,8.81,9.24,pewter,.06);
      }
    }
  });
  // Guide p. 76 puts the right cornice below the level predicted by
  // a flat roof at the guide's 48 feet. Carry the roof up to that peak
  // behind the cornice so the silhouette falls away on both sides.
  const roof=48*.3048, rim=13.3;
  const outline=soften(drum.pts,api.light?1:3,6);
  shell(api,datum,{...drum,pts:outline,height_m:rim,wall:milk},datum+h,(a,b)=>{
    const {w,panel}=frame(a,b);
    panel(0,w,rim-.085,rim,pewter,.022);
    if (!api.light && w>1.8) panel(0,.027,h,rim-.085,silver,.016);
  });
  // The southeast view also shows a single dark, door-sized opening
  // above the roofline on the flat east chord. Preserve that chord.
  const east=frame(drum.pts[6],drum.pts[7]);
  const x=east.w*.45;
  east.ledge(x-.51,x+.51,8.81,10.91,pewter,.057);
  east.panel(x-.45,x+.45,8.81,10.85,dark,.076);
  if (!api.light) {
    east.ledge(x-.55,x+.55,10.91,10.98,silver,.162,pewter);
    east.panel(x+.32,x+.36,9.74,10.1,silver,.094);
    for (let y=10.17;y<rim-.16;y+=1.22) east.panel(0,east.w*.54,y,y+.02,silver,.014);
  }
  const center=outline.reduce(([u,v],[x,y])=>[u+x/outline.length,v+y/outline.length],[0,0]);
  api.peak(outline,datum+rim,center,datum+roof,drum.roof);
  dairyTower(api,datum,tower,h,frame);
}

// The lantern has flat decorated panels below two overhanging rounded
// saucers. Preserve the shaft's twelve surveyed faces and round the rims.
function crown(api,datum,drum,shaft) {
  const h=shaft.height_m, {pts}=shaft;
  const center=pts.reduce(([u,v],[x,y])=>[u+x/pts.length,v+y/pts.length],[0,0]);
  const rings=[
    [drum.height_m,1,shaft.wall],[h-5.32,1,silver],[h-5.07,.84,pewter],
    [h-4.41,.84,milk],[h-4.31,.87,silver],[h-4.23,.87,pewter],
    [h-4.16,.38,milk],[h-3.75,.38,silver],[h-3.56,.42,milk],
    [h-3.32,.68,pewter],[h-3.21,.68,silver],[h-3.14,.30,milk],
    [h-3.03,.27,pewter],[h-2.51,.29,milk],[h-2.35,.47,pewter],
    [h-2.24,.47,milk],[h-2.13,.12,silver],[h-2.04,.025,milk],[h,.008,silver],
  ];
  const smooth=soften(pts,api.light?1:2);
  let prev=null,level;
  for (const [y,r,tint] of rings) {
    const row=(r<1?smooth:pts).map(p=>mix(center,p,r));
    if (prev) {
      if (prev.length!==row.length) {
        api.slab(prev,datum+level,silver);
        prev=smooth;
      }
      for (const [i,p] of row.entries()) {
        const k=(i+1)%row.length;
        api.strip(prev[i],prev[k],datum+level,datum+y,tint,row[k],p);
      }
    }
    prev=row;
    level=y;
  }
  api.peak(prev,datum+level,center,datum+level,silver);
  const frame=facadeFrame(datum,api);
  const sill=drum.height_m+.36, head=h-5.92;
  pts.forEach((p,i)=>{
    const face=frame(p,pts[(i+1)%pts.length]), {w,panel,ledge}=face;
    ledge(0,.12,drum.height_m,h-5.33,milk,.14,silver);
    // Paired relief panels below the circular heads on the lantern.
    const x=w/2;
    panel(x-.37,x+.37,sill,head-.35,pewter,.045);
    roundel(api,datum,face,x,head-.24,.36,silver,.06);
    if (api.light) return;
    roundel(api,datum,face,x,head-.24,.31,warm,.085,.25);
    ledge(x-.038,x+.038,sill,head-.52,milk,.082,silver);
    for (let j=0;j<3;j++) {
      const y=sill+.74*j;
      for (const sign of [-1,1]) {
        const a=face.xy(x+sign*.022,.092),b=face.xy(x+sign*.36,.092);
        const v=(p,t)=>api.vertex(p,datum+y+t,silver);
        if (sign>0) {
          v(a,.34); v(b,0); v(b,.31);
          v(b,.31); v(a,.65); v(a,.34);
        } else {
          v(b,0); v(a,.34); v(b,.31);
          v(a,.34); v(a,.65); v(b,.31);
        }
      }
    }
  });
}

function host({parts},datum,bottom,api) {
  const [base,north,south,drum,shaft]=parts;
  const frame=facadeFrame(datum,api);
  const word=signWriter(datum,api);
  // T-4602: the low walls and the tower's piers are drawn in host-house-1933.js.
  api.slab(base.pts,datum+base.height_m,base.roof);
  base.pts.forEach((a,i)=>{
    if (i===12 || i===13) return; // inside the south wing
    const b=base.pts[(i+1)%base.pts.length];
    const face=frame(a,b), {w,ledge}=face;
    hostWall(face,datum,bottom,base.height_m,api,i===8 ? {windows:[2.5,w-2.5],door:w/2} :
      {windows:i===3 ? [w*.18,w*.5,w*.82] : [0,5,10].includes(i) && w>4.6 ? [w/2] :
        i===15 ? [2.4,w-2.4] : i===19 ? [3,w-3] : []});
    if (i===15 || i===19) {
      hostCheeks(face,api.light);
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
    api.slab(part.pts,datum+part.height_m,part.roof);
    part.pts.forEach((a,i)=>{
      const face=frame(a,part.pts[(i+1)%4]), {w,panel,ledge}=face;
      const h=part.height_m;
      // T-4602: windows and battens on the sides without a portico.
      // The north wing's west wall stands behind the lower one up to its roof.
      if (i<2) hostWall(face,datum,part===north && i===1 ? datum+3.3 : bottom,h,api,{lo:h-1.65,hi:h-.8,
        windows:part===south && i===0 ? [] : i===1 ? [w*.18,w*.5,w*.82] : [w*.25,w*.75]});
      else {
        api.strip(a,part.pts[(i+1)%4],bottom,datum+h,silver);
        hostClerestory(face,datum,h,api,i===3 || part===south ? [w*.2,w*.5,w*.8] : []);
      }
      const bays=Math.round(w/4.3);
      if (i===3 || i===2) {
        // The deep portico casts shade across the transoms. Three closely
        // spaced ribs articulate the outside of each intermediate pier.
        panel(.03,w-.03,.56,3.36,dark,.05);
        for (let j=0;j<bays;j++) {
          const x=j*w/bays, right=(j+1)*w/bays;
          ledge(x,x+.62,.05,3.43,silver,1.06,pewter);
          panel(x+.66,right-.05,.67,2.84,'#354a53',.085);
          if (!api.light) {
            for (let k=0;k<3;k++) {
              const rib=x+.025+k*.195;
              ledge(rib,rib+.139,.1,3.37,milk,1.15,silver);
            }
            for (let k=1;k<4;k++) {
              const bar=x+.62+(right-x-.62)*k/4;
              panel(bar,bar+.041,.65,2.91,pewter,.11);
            }
            for (let k=0;k<4;k++) {
              const y=2.84+k*.125;
              ledge(x+.62,right,y,y+.039,pewter,.24,dark);
            }
          }
        }
        ledge(i===3?-1.28:0,w,3.37,3.73,milk,1.28,silver);
        ledge(i===3?-1.23:0,w,3.73,3.78,pewter,1.23,silver);
        ledge(i===3?-1.04:0,w,.11,.56,milk,1.04,silver);
        ledge(i===3?-1.09:0,w,.56,.64,silver,1.09,pewter);
        if (!api.light) {
          for (let x=.23;x<w;x+=.42) panel(x,x+.017,3.37,3.73,silver,1.29);
        }
      }
      // The battens run on over the canopy, one to each side of every window.
      if (i>1) for (let x=.14;x<w;x+=api.light ? 2.8 : 1.4) panel(x,x+.045,3.68,h-1.5,pewter,.052);
    });
  }
  // Gold panels, rectangular metal-framed glazing and rooftop letters
  // on the faces that look towards the Avenue and the southern approach.
  shell(api,datum,drum,bottom,(a,b,i)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    const h=drum.height_m, u=w/2;
    if (i===1 || i===3) return hostPier(face,3.69,h,api.light);
    for (let j=0;j<=6;j++) {
      const x=j*(w-.12)/6;
      ledge(x,x+.12,3.69,h,silver,.13);
    }
    ledge(0,.31,3.69,h+1.1,milk,.35,silver);
    ledge(w-.31,w,3.69,h+1.1,milk,.35,silver);
    const signed=i===4 || i===5 || i===0;
    if (signed) {
      // Stepped fins silhouette against the lantern on either side.
      for (const sign of [-1,1]) {
        const start=sign===1 ? .31 : w-.31;
        ledge(start-.09,start+.09,h,h+2.02,silver,.22,pewter);
        for (let j=0;j<7;j++) {
          const y=h+.13+j*.26, end=start+sign*(.64-j*.082);
          ledge(Math.min(start,end),Math.max(start,end),y,y+.066,pewter,.126,dark);
        }
      }
    }
    // Narrow sidelights flank a broad central pane. Leave the middle of
    // the round plaque blank as the Guide cannot resolve an inscription.
    ledge(u-1.26,u+1.26,4.08,h-1.46,milk,.23,silver);
    panel(u-1.06,u+1.06,4.31,h-1.69,'#172329',.25);
    for (const dx of [-.69,.69]) ledge(u+dx-.04,u+dx+.04,4.31,h-1.69,silver,.294,pewter);
    for (const y of [6.31,8.44]) ledge(u-1.06,u+1.06,y,y+.088,silver,.308,pewter);
    ledge(u-1.31,u+1.31,4.06,4.18,silver,.43,pewter);
    const cy=h-.74;
    roundel(api,datum,face,u,cy,.655,pewter,.18);
    roundel(api,datum,face,u,cy,.553,warm,.254);
    if (!api.light) {
      const ring=(i,r,d)=>{
        const a=i*Math.PI/16;
        return [face.xy(u+Math.cos(a)*r,d),datum+cy+Math.sin(a)*r];
      };
      for (let j=0;j<32;j++) {
        for (const [r0,d0,r1,d1,tint] of [[.655,.18,.601,.289,silver],[.601,.289,.542,.254,pewter]]) {
          const a=ring(j,r0,d0),b=ring(j+1,r0,d0),c=ring(j+1,r1,d1),d=ring(j,r1,d1);
          for (const p of [a,b,c,a,c,d]) api.vertex(...p,tint);
        }
      }
      roundel(api,datum,face,u,cy,.49,silver,.259,.461);
    }
    ledge(0,w,h-.08,h,silver,.19);
    if (signed) {
      // Space narrow I's separately and seat the letters on a common rail.
      const size=Math.min(.58,(w-2.01)/6.8);
      const letters={xy:(x,out)=>face.xy(x,out+.055)};
      const label='ILLINOIS', advances=[.43,.96,.96,.43,1.12,1.19,.43,1.01];
      let left=u-size*advances.reduce((a,b)=>a+b,0)/2;
      ledge(left-.14,w-left+.14,h,h+.066,dark,.24,pewter);
      for (const [j,width] of advances.entries()) {
        word(letters,label[j],left+size*(width*.5-.45),h+.072,size,dark,{radius:.077,depth:.119});
        left+=size*width;
      }
    }
  });
  crown(api,datum,drum,shaft);
}

export function drawIslandExhibit(record,datum,bottom,api) {
  if (record.id==='foods_agriculture') return agriculture(record,datum,bottom,api);
  if (record.id==='dairy_exhibit') return dairy(record,datum,bottom,api);
  if (record.id==='illinois_host_house') return host(record,datum,bottom,api);
}
