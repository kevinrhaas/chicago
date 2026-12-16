// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
// S. S. Beman's Mines and Mining Building. The two lagoon plates give the
// front proportions and Jackson's south entrance shows the carved surround.
export function drawMines(record, datum, bottom, {light, strip, vertex, stair}) {
  const [hall, nave, corner, , , , portal] = record.parts;
  const [a,b,c,d] = hall.pts;
  const len = (p,q) => Math.hypot(q[0]-p[0],q[1]-p[1]);
  const width = len(d,a), length = len(a,b);
  const {sin,cos,PI} = Math;
  const wall = hall.wall, white = '#fff7e5', stone = '#d9cbb4', shadow = '#a7957b';
  const recess = '#615345', dark = '#302c2a', sash = '#809098', gold = '#ae8b51';
  const bronze = '#514334', copper = '#73493f', patina = '#67625b', seam = '#a08c74';
  const base = bottom-datum, eave = hall.height_m;
  // Four rotations of one frame. x increases to the right of an observer
  // outside, z runs into the building. Preserve the survey's slight skew.
  let xy;
  function orient(p,q,r,s) {
    const w = len(p,q), depth = len(q,r);
    xy = (x,z) => {
      const u = .5+x/w, v = z/depth;
      const at = i => (p[i]*(1-u)+q[i]*u)*(1-v)+(s[i]*(1-u)+r[i]*u)*v;
      return [at(0),at(1)];
    };
    return w/2;
  }
  function point([x,y,z],tint) { vertex(xy(x,z),datum+y,tint); }
  function face(tint,p,q,r,s) {
    point(p,tint); point(q,tint); point(r,tint);
    if (s) { point(p,tint); point(r,tint); point(s,tint); }
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function cover(l,r,f,t,y,tint) {
    face(tint,[l,y,f],[r,y,f],[r,y,t],[l,y,t]);
  }
  function block(l,r,f,t,y,h,tint,top=tint) {
    panel(l,r,f,y,h,tint);
    panel(r,l,t,y,h,tint);
    strip(xy(r,f),xy(r,t),datum+y,datum+h,tint);
    strip(xy(l,t),xy(l,f),datum+y,datum+h,tint);
    cover(l,r,f,t,h,top);
    if (y>.02) cover(r,l,f,t,y,tint);
  }
  // A projecting string course with a visible soffit, returned at both ends.
  function course(l,r,f,t,y,h,tint) {
    panel(l,r,f,y,h,tint);
    cover(l,r,f,t,h,tint);
    cover(r,l,f,t,y,shadow);
    strip(xy(r,f),xy(r,t),datum+y,datum+h,tint);
    strip(xy(l,t),xy(l,f),datum+y,datum+h,tint);
  }
  function windowPane(l,r,z,y,h,door=false,tint=sash) {
    const u=(door?113:1)/256, v=u+109/256, lo=datum+y, hi=datum+h;
    const left=xy(l,z), right=xy(r,z);
    vertex(left,lo,tint,u,0); vertex(right,lo,tint,v,0); vertex(right,hi,tint,v,1);
    vertex(left,lo,tint,u,0); vertex(right,hi,tint,v,1); vertex(left,hi,tint,u,1);
  }
  // Profiles run around the y axis, beginning on the near meridian.
  function turn(x,z,n,rows) {
    const at = (i,r) => xy(x+r*sin(i*2*PI/n),z-r*cos(i*2*PI/n));
    for (let j=1;j<rows.length;j++) {
      const [lo,a]=rows[j-1], [hi,b,tint]=rows[j];
      for (let i=0;i<n;i++) {
        if (b===0) {
          vertex(at(i,a),datum+lo,tint); vertex(at(i+1,a),datum+lo,tint);
          vertex(xy(x,z),datum+hi,tint);
        } else strip(at(i,a),at(i+1,a),datum+lo,datum+hi,tint,at(i+1,b),at(i,b));
      }
    }
  }
  function stroke(x,y,u,v,w,z,tint) {
    const k=w*.5/Math.hypot(u-x,v-y), dx=(v-y)*k, dy=(x-u)*k;
    face(tint,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z]);
  }
  function boss(x,y,z,w,h,tint,n=8) {
    const at = i => [x+w*cos(2*PI*i/n),y+h*sin(2*PI*i/n),z];
    for (let i=0;i<n;i++) face(tint,at(i),at(i+1),[x,y,z-.09]);
  }
  function inscription(z) {
    const letters = {
      M: [[0,0],[0,1],[.5,.33],[1,1],[1,0]], I:[[.5,0],[.5,1]],
      N: [[0,0],[0,1],[1,0],[1,1]],
      G: [[1,.83],[.75,1],[.24,.97],[0,.71],[0,.29],[.24,.03],[.75,0],[1,.18],[1,.43],[.61,.43]]
    };
    for (const [i,letter] of [...'MINING'].entries()) {
      let last;
      for (const [u,v] of letters[letter]) {
        const p=[(i-2.5)*1.44+(u-.5)*1.22,20.76+v*1.83];
        if (last) stroke(...last,...p,.095,z,shadow);
        last=p;
      }
    }
  }
  // A coffered barrel vault. The opening is real, with a separate shadow
  // plane and glazed doors farther inside the loggia.
  function vault(x,r,spring,top,front,back,principal=false) {
    const steps=light?8:16, rim=principal?.94:.55;
    const at=(a,w,d) => [x-w*cos(a),spring+w*sin(a),d];
    for (let j=0;j<steps;j++) {
      const a=j*PI/steps, b=(j+1)*PI/steps;
      const p=at(a,r,front), q=at(b,r,front);
      const l=at(a,r+rim,front), h=at(b,r+rim,front);
      face(white,p,q,h,l);
      face(wall,l,h,[h[0],top,front],[l[0],top,front]);
      face(stone,p,at(a,r,back),at(b,r,back),q);
      if (principal) {
        const f=(front+back)/2-.25, t=f+.5;
        face(white,at(a,r-.21,f),at(b,r-.21,f),at(b,r,f),at(a,r,f));
        face(stone,at(a,r-.21,f),at(a,r-.21,t),at(b,r-.21,t),at(b,r-.21,f));
        face(wall,at(a,r,t),at(b,r,t),at(b,r-.21,t),at(a,r-.21,t));
      }
      if (!light) {
        face(shadow,at(a,r+.19,front-.03),at(b,r+.19,front-.03),
          at(b,r+.27,front-.03),at(a,r+.27,front-.03));
        const t=a+(b-a)*.10, u=b-(b-a)*.10;
        // Three files across the loggia soffit in plate 35. A transverse
        // arch interrupts the longer vault over the principal entrance.
        const count=principal?4:back-front>3?3:2;
        for (let k=0;k<count;k++) {
          const f=front+(back-front)*(k+.10)/count, d=front+(back-front)*(k+.9)/count;
          face(shadow,at(t,r-.047,f),at(t,r-.047,d),at(u,r-.047,d),at(u,r-.047,f));
          if (back-front>3) {
            const l=t+(u-t)*.23, h=u-(u-t)*.23, inset=(d-f)*.24;
            face(stone,at(l,r-.095,f+inset),at(l,r-.095,d-inset),
              at(h,r-.095,d-inset),at(h,r-.095,f+inset));
          }
        }
      }
    }
    face(stone,[x-.23,spring+r-.19,front-.09],[x+.23,spring+r-.19,front-.09],
      [x+.45,top,front-.09],[x-.45,top,front-.09]);
    for (const s of [-1,1]) {
      const p=x+s*(r+rim*.5);
      if (principal) {
        const center=x+s*(r-.08);
        block(center-.2,center+.2,front+.1,back,spring-.18,spring+.16,white);
      }
      course(p-rim*.8,p+rim*.8,front-.14,front+.1,spring-.18,spring+.16,white);
      if (!light) {
        const offset=x+s*(r-.48);
        boss(offset,top-.8,front-.08,.53,.55,stone);
        boss(offset,top-.8,front-.22,.33,.34,white);
      }
    }
  }
  // Plate 35 resolves the pierced stonework into square panels. Four
  // wheels sit either side of a projecting post over each single shaft.
  function piercedRail(x,y,z,w) {
    course(x-w,x+w,z-.06,z+.15,y,y+.16,stone);
    course(x-w,x+w,z-.08,z+.15,y+.86,y+1.04,white);
    const dx=(w-.38)/4;
    for (const s of [-1,1]) {
      const start=x+(s<0?-w+.19:.19);
      panel(start,start+4*dx,z,y+.47,y+.55,white);
      for (let i=0;i<4;i++) {
        const l=start+i*dx, r=l+dx;
        if (i) panel(l-.05,l+.05,z-.01,y+.16,y+.86,stone);
        stroke(l,y+.16,r,y+.86,.094,z-.02,white);
        stroke(l,y+.86,r,y+.16,.094,z-.03,white);
        if (!light) panel(l+dx*.5-.045,l+dx*.5+.045,z-.04,y+.16,y+.86,white);
      }
    }
    for (const p of [x-w,x,x+w]) {
      course(p-.19,p+.19,z-.13,z+.18,y-.05,y+1.09,wall);
      if (!light) course(p-.24,p+.24,z-.18,z+.2,y+1.01,y+1.15,white);
    }
  }

  const jambFields=[[1.87,1.24,3],[6.02,1.4,4]];
  // Cut the carved panels into the masonry. Their deepest folds must
  // stay behind the edge of the traversable stair and landing.
  function jambReturn(s,r,spring) {
    const x=s*r;
    const point=(z,y,d)=>[x+s*(.21-d),y,z];
    function surface(tint,a,b,c,d) {
      if (s<0) face(tint,a,b,c,d);
      else face(tint,c,b,a,d);
    }
    function field(l,h,y,t,d,tint) {
      surface(tint,point(l,y,d),point(h,y,d),point(h,t,d),point(l,t,d));
    }
    // Two solid responds frame a recessed panel on the front half.
    for (const [z,depth] of [[.99,1.38],[4.03,7.5]]) {
      block(Math.min(x,x+s*.23),Math.max(x,x+s*.23),z,depth,base,spring,wall);
    }
    field(1.38,4.03,base,spring,0,stone);
    field(1.54,3.87,1.49,spring-.64,.02,shadow);
    field(1.61,3.8,1.58,spring-.74,.044,wall);
    field(1.38,4.03,5.72,5.92,.17,stone);
    if (light) return;
    const center=2.705;
    field(center-.07,center+.07,1.78,11.65,.066,stone);
    for (const [start,step,count] of jambFields) {
      // Folded leaves pick up light from the opening on one edge.
      for (let i=0;i<count;i++) {
        const y=start+i*step;
        for (const u of [-1,1]) {
          const a=point(center+u*.035,y,.075), b=point(center+u*1.02,y+step*.83,.075);
          const ridge=point(center+u*.59,y+step*.46,.17);
          const l=point(center+u*.47,y+step*.14,.075), h=point(center+u*.35,y+step*.73,.075);
          for (const [p,q] of [[a,l],[l,b],[b,h],[h,a]])
            if (u>0) surface(stone,p,q,ridge);
            else surface(white,q,p,ridge);
        }
      }
    }
  }

  function portalDoors(r,z,side) {
    const pitch=2*r/3;
    for (let i=-1;i<=1;i++) {
      const x=i*pitch;
      windowPane(x-pitch*.46,x+pitch*.46,z,.68,5.95,true,'#6e6456');
      windowPane(x-pitch*.46,x+pitch*.46,z,6.18,7.31);
      panel(x-pitch*.5,x+pitch*.5,z-.04,5.95,6.18,stone);
      panel(x-pitch*.54,x-pitch*.46,z-.06,.6,7.34,wall);
    }
    // Plate 35 shows the pierced gallery returning inside the main vault.
    const lip=z-(side?.45:1.1);
    course(-r,r,lip,z+.05,7.34,7.84,stone);
    if (!side) piercedRail(0,7.84,lip,r);
    // From the north the door pediment interrupts the gallery rail
    // (plate 34). Bring its cornice forward of the pierced screen.
    const front=lip-.32;
    course(-2.24,2.24,front,lip+.08,7.46,7.94,white);
    face(white,[-2.1,7.94,front],[2.1,7.94,front],[0,9.12,front]);
    face(shadow,[-1.58,8.03,front-.04],[1.58,8.03,front-.04],[0,8.91,front-.04]);
    boss(0,8.47,front-.06,.28,.32,stone);
    for (const u of [-1,1]) {
      const x=u*2.1;
      const l=u<0?lip+.08:front, h=u<0?front:lip+.08;
      strip(xy(x,l),xy(x,h),datum+7.94,datum+9.12,stone,xy(0,h),xy(0,l));
    }
    for (const u of [-1,1]) {
      const x=u*1.92;
      turn(x,z-.34,light?4:8,[[.69,.28],[6.93,.24,wall],[7.14,.36,white],[7.34,.36,stone]]);
    }
  }
  // Official Views, pl. 34. The fan breaks the skyline over two curled
  // shoulders. Return the projecting rake into the roof behind its lip.
  function pediment(h) {
    const span=11.1, rise=h-.55-24.55;
    face(stone,[-span,24.55,.88],[span,24.55,.88],[0,h-.55,.88]);
    face(wall,[span,24.55,7.75],[-span,24.55,7.75],[0,h-.55,7.75]);
    for (const s of [-1,1]) {
      const edge=(x,y,z)=>[x*s,24.55+rise*(1-x/span)+y,z];
      face(hall.roof,edge(0,0,.88),edge(span,0,.88),edge(span,0,7.75),edge(0,0,7.75));
      face(white,edge(0,0,.48),edge(span,0,.48),edge(span,.48,.48),edge(0,.48,.48));
      face(wall,edge(0,.48,.48),edge(span,.48,.48),edge(span,0,.92),edge(0,0,.92));
      face(shadow,edge(0,0,.48),edge(span,0,.48),edge(span,0,.88),edge(0,0,.88));
      if (!light) {
        face(shadow,edge(0,-.44,.82),edge(9,-.44,.82),edge(9,-.30,.82),edge(0,-.30,.82));
        // Paired scrolls below the crest, and sprays flanking the shield.
        boss(s*1.13,h-.43,.72,1.13,.73,wall,10);
        boss(s*1.55,h-.45,.60,.42,.38,shadow);
        boss(s*1.55,h-.45,.49,.23,.22,white);
        for (let k=0;k<5;k++) {
          const x=1.22+k*.94, y=25.04+.16*k;
          stroke((x-.67)*s,y,x*s,y+1.21-.13*k,.27,.65,white);
          stroke(x*s,y,(x+.72)*s,y+.23,.24,.62,wall);
        }
        stroke(s*.33,24.57,s*2.55,25.35,.38,.53,wall);
        stroke(s*2.55,25.35,s*3.3,26.31,.38,.53,wall);
        stroke(s*1.23,27.93,s*2.04,27.42,.38,.56,white);
      }
    }
    // The shell is pleated front and back so it reads from overhead too.
    const n=light?6:16;
    function lip(i) {
      const a=PI*i/n;
      return [1.08*cos(a),h-.45+1.77*sin(a),i%2?.48:.71];
    }
    for (let i=0;i<n;i++) {
      face(i%2?stone:white,lip(i),lip(i+1),[0,h-.66,.37]);
      face(wall,lip(i+1),lip(i),[0,h-.66,1.19]);
    }
    // Return the shield into the tympanum along its outer oval.
    const count=light?8:12, da=2*PI/count;
    const ring=(i,w,v,z)=>[w*cos(i*da),26.62+v*sin(i*da),z];
    for (let i=0;i<count;i++) {
      const a=ring(i,1.27,1.82,.73), b=ring(i+1,1.27,1.82,.73);
      face(shadow,ring(i,1.42,1.97,.91),ring(i+1,1.42,1.97,.91),b,a);
      face(white,a,b,ring(i+1,.91,1.31,.58),ring(i,.91,1.31,.58));
    }
    boss(0,26.62,.58,.91,1.31,stone,count);
    if (!light) {
      for (const s of [-1,1]) {
        boss(s*.57,h-.57,.36,.58,.48,wall);
        boss(s*.57,h-.57,.24,.28,.24,shadow);
        boss(s*.57,h-.57,.12,.15,.12,white,6);
        boss(s*1.21,28.13,.43,.49,.51,wall);
        stroke(0,28.86,s*1.38,28.2,.44,.33,white);
      }
      boss(0,26.73,.45,.59,.84,wall);
    }
  }
  function portalArch(side) {
    const width=side?10.6:12.88, r=4.54, spring=12.55, top=19.78;
    const z=1, back=7.2;
    panel(-r-.08,r+.08,back,base,top,dark);
    panel(-r,r,back-.09,7.88,spring+r,'#3f4341');
    // Plate 34 shows three main lights. Two pale mullions flank a
    // broad central pane with much darker glazing bars.
    for (const u of [-1,1]) {
      const x=u*1.78;
      panel(x-.16,x+.16,back-.18,7.88,spring+Math.sqrt(r*r-x*x),stone);
    }
    if (!light) {
      for (const x of [-3.2,0,3.2])
        panel(x-.055,x+.055,back-.14,7.88,spring+Math.sqrt(r*r-x*x),dark);
      for (const y of [10.94,14.16]) panel(-r,r,back-.15,y,y+.11,dark);
    }
    panel(-r,r,back-.19,spring-.14,spring+.16,stone);
    portalDoors(r,back-.23,side);
    vault(0,r,spring,top,z,back,true);
    for (const s of [-1,1]) {
      const inner=side?r:r+.23;
      const l=s<0?-width:inner, h=s<0?-inner:width, x=s*(width-2.64);
      block(l,h,.99,7.5,base,top,wall);
      if (!side) jambReturn(s,r,spring);
      const u=s*5.77;
      panel(u-1.07,u+1.07,.95,1.31,11.98,stone);
      panel(u-.86,u+.86,.92,1.48,11.83,wall);
      block(x-2.63,x+2.63,.61,1.09,base,22.29,wall);
      if (!light) {
        for (let t=1.04;t<18;t+=1.04) panel(x-2.62,x+2.62,.59,t,t+.048,shadow);
        // Paired sprigs wrap the jamb, with a crossband between fields.
        panel(u-.88,u+.88,.83,5.72,5.92,stone);
        for (const [start,step,count] of jambFields) {
          for (let i=0;i<count;i++) {
            const t=start+step*i;
            boss(u,t+.38,.88,.29,.46,stone,6);
            boss(u,t+.38,.77,.14,.28,white,6);
            for (const f of [-1,1]) {
              stroke(u,t,u+f*.55,t+.48,.13,.81,shadow);
              stroke(u+f*.55,t+.48,u+f*.68,t+.97,.18,.8,stone);
              stroke(u+f*.55,t+.48,u+f*.37,t+.91,.13,.79,white);
            }
          }
        }
      }
    }
    block(-width,width,.88,7.8,top,23.71,wall);
    course(-width,width,.49,1.09,19.83,20.31,white);
    inscription(.82);
    for (const s of [-1,1]) {
      const x=s*(width-2.64);
      boss(x,18.42,.45,1.33,2.15,shadow,12);
      boss(x,18.42,.32,1.11,1.88,white,12);
      boss(x,18.42,.19,.87,1.54,stone,10);
      for (const f of [-1,1]) {
        stroke(x,15.42,x+f*1.65,18.81,.32,.42,white);
        stroke(x+f*1.65,18.81,x+f*1.03,20.99,.33,.42,white);
        if (!light) for (let j=0;j<6;j++) {
          const y=16.36+.79*j;
          const a=x+f*(j<2?.74+.4*j:1.48);
          stroke(a,y,a+f*.71,y+.54,.26,.31,stone);
        }
      }
      boss(x,20.74,.20,.59,.64,white);
    }
    const end=width+1.77;
    course(-end,end,.02,8,23.4,24.55,white);
    panel(-end,end,.01,23.73,23.9,shadow);
    if (!light) for (let i=-16;i<=16;i++) {
      const x=i*(width+.5)/16, l=x-.18, r=x+.18;
      // Only the two end dentils overhang the wall. Spend the buried
      // top and back faces of the rest on the skyline ornaments.
      if (Math.abs(i)===16) block(l,r,.22,1.18,22.92,23.46,stone);
      else {
        panel(l,r,.22,22.92,23.46,stone);
        strip(xy(r,.22),xy(r,.91),datum+22.92,datum+23.46,stone);
        strip(xy(l,.91),xy(l,.22),datum+22.92,datum+23.46,stone);
        cover(r,l,.22,.91,22.92,stone);
      }
    }
    // Flag bases and the low pediment behind the main cornice.
    if (!side) {
      pediment(portal.height_m);
      for (const s of [-1,1]) lantern(s*9.02,1.99,24.55,true);
    }
    if (side) {
      // The flanking entrances stop below the two large pediments.
      turn(0,5.94,light?8:16,[[24.55,5.59],[26.73,4.2,patina],[27.93,1.6,copper],
        [28.62,1.2,wall],[29.52,0,patina]]);
      for (const s of [-1,1]) lantern(s*9,2.05,24.55,false);
    }
    // Steps are inside the protected footprint.
    const treads=Array.from({length:4},(_,i)=>[.12+.27*i,.18*(i+1)]);
    for (const [z,h] of treads) course(-r,r,z,back,base,h,stone);
    // The two posts ahead of the doors project to z=6.35.
    stair?.(xy,{left:-r,right:r,end:6.35,treads});
  }
  function loggia(x) {
    const r=3.73, front=2.90, back=6.15, spring=10.67, top=16.16;
    panel(x-r-.06,x+r+.06,back,base,top,dark);
    windowPane(x-r,x+r,back-.09,8.61,14.49,false,'#576367');
    for (const s of [-1,1]) {
      const u=x+s*r/2;
      windowPane(u-1.41,u+1.41,back-.10,.66,5.54,true,'#786855');
      // A round light over each doorway is visible behind the column.
      const n=light?5:9;
      const at=(i,r,d=.26)=>[u-r*cos(PI*i/n),5.74+r*sin(PI*i/n),back-d];
      for (let i=0;i<n;i++) {
        const l=at(i,1.24), h=at(i+1,1.24);
        const a=at(i,1.24,.1), b=at(i+1,1.24,.1);
        face('#475252',b,a,[u,5.74,back-.1]);
        face(shadow,l,a,b,h);
        face(stone,l,h,at(i+1,1.42),at(i,1.42));
        face(wall,at(i,1.42),at(i+1,1.42),at(i+1,1.42,0),at(i,1.42,0));
      }
      panel(u-1.41,u+1.41,back-.14,2.21,2.39,stone);
      if (!light) {
        panel(u-.05,u+.05,back-.14,2.39,5.54,wall);
        panel(u-1.41,u+1.41,back-.19,4.82,4.95,wall);
      }
      panel(u-1.84,u-1.53,back-.15,.69,7.26,stone);
      panel(u-1.53,u+1.5,back-.15,5.54,5.74,stone);
    }
    course(x-r,x+r,front-.12,back,7.14,7.83,wall);
    piercedRail(x,7.8,front-.14,r);
    course(x-r,x+r,front-.25,front,7.13,7.29,white);
    turn(x,front+.35,light?5:9,[[1,.45],[1.17,.35,stone],[6.62,.31,white],
      [6.73,.4,stone],[6.91,.43,white]]);
    for (const y of [.63,6.8]) block(x-.48,x+.48,front-.13,front+.86,y,y+.38,stone);
    vault(x,r,spring,top,front,back);
    const treads=Array.from({length:4},(_,i)=>[.3+.6*i,.18*(i+1)]);
    for (const [z,h] of treads) course(x-r,x+r,z,back,base,h,stone);
    // A pedestal splits the loggia into two independent doorways.
    for (const s of [-1,1]) {
      const left=x+(s<0?-r:.48),right=x+(s<0?-.48:r);
      stair?.(xy,{left,right,end:back-.15,treads});
    }
  }
  function cornerBay(x) {
    const r=4.18, y=10.64, front=1.14, back=1.87;
    for (const t of [-1,1]) {
      const extent=Math.sign(x)===t?9.67:10.27;
      const l=t<0?x-extent:x+r, h=t<0?x-r:x+extent;
      block(l,h,front,7.88,base,16.18,wall);
      if (!light) {
        const u=x+t*4.96;
        panel(u-.57,u+.57,front-.07,2.77,10.43,stone);
        for (let j=0;j<6;j++) boss(u,3.55+j*1.12,front-.12,.27,.4,white,5);
        for (let j=1;j<=15;j++) panel(l,h,front-.02,j,j+.042,shadow);
      }
    }
    block(x-r,x+r,front,back+.25,base,3.6,wall);
    panel(x-r,x+r,back,3.6,16.18,dark);
    vault(x,r,y,16.18,front,back);
    windowPane(x-r,x+r,back-.03,3.6,y);
    for (const s of [-1,1]) {
      const p=x+s*1.64;
      panel(p-.15,p+.15,back-.12,3.6,y+Math.sqrt(r*r-1.64**2),stone);
    }
    for (const h of [3.57,8.1,y]) panel(x-r,x+r,back-.14,h-.17,h+.17,wall);
    if (!light) {
      for (let i=-5;i<=5;i++) {
        const dx=i*.73;
        panel(x+dx-.044,x+dx+.044,back-.04,y,y+Math.sqrt(r*r-dx*dx),seam);
      }
    }

  }
  function sideLights(x,pitch) {
    const front=2.42;
    const r=1.64, spring=12.54;
    for (const sign of [-1,0,1]) {
      const p=x+sign*pitch*.247;
      windowPane(p-r,p+r,front,3.57,8.65);
      windowPane(p-r,p+r,front,10.06,spring);
      if (!light) {
        course(p-r-.18,p+r+.18,front-.19,front+.03,3.34,3.57,stone);
        panel(p-r,p+r,front-.03,8.65,8.92,white);
        panel(p-.074,p+.074,front-.04,3.57,8.65,stone);
      }
      const n=light?4:8;
      const at=(i,b) => [p-b*cos(i*PI/n),spring+b*sin(i*PI/n),front];
      for (let i=0;i<n;i++) {
        face(dark,at(i+1,r),at(i,r),[p,spring,front]);
        if (!light) face(white,at(i,r),at(i+1,r),at(i+1,r+.22),at(i,r+.22));
      }
    }
  }
  function facade(half,side) {
    const width=side?10.6:12.88;
    const edge=half-21.08, top=16.16;
    portalArch(side);
    for (const s of [-1,1]) {
      const x=s*(half-10.81);
      cornerBay(x);
      const l=s<0?-half:width, r=s<0?-width:half;
      const lf=s<0?-half:edge, rf=s<0?-edge:half;
      const inside=s<0?-edge:width, outside=s<0?-width:edge;
      block(lf+.03,rf-.03,.95,8,top,eave-.22,wall);
      block(inside,outside,2.27,8,top,eave-.22,wall);
      panel(lf,rf,.93,16.55,17.94,stone);
      panel(inside,outside,2.24,16.55,17.94,stone);
      course(l,r,.05,8,18.59,eave,white);
      panel(l,r,.04,18.63,18.79,shadow);
      if (!light) {
        const count=side?38:20;
        const d=(r-l)/count;
        for (let j=0;j<count;j++) {
          const u=l+d*(j+.5), dep=Math.abs(u)>edge?.85:2.14;
          boss(u,17.24,dep,.52,.56,wall,6);
          for (const k of [-1,1]) {
            stroke(u,16.88,u+k*d*.42,17.7,.18,dep,white);
            panel(u+k*d*.23-.16,u+k*d*.23+.16,.39,18.15,18.6,stone);
          }
        }
      }
      if (side) {
        block(inside,outside,2.52,8,base,top,wall);
        const pitch=(edge-width)/4;
        for (let i=0;i<4;i++) {
          const u=s*(width+(i+.5)*pitch);
          sideLights(u,pitch);
          if (i) {
            const p=s*(width+i*pitch);
            block(p-1.19,p+1.19,1.96,2.58,base,18.6,wall);
            lantern(p,2.07,eave,false);
          }
        }
      } else {
        const r=3.73;
        for (const [a,b] of [[width,17.37-r],[17.37+r,29.12-r],[29.12+r,edge]]) {
          const p=s*(a+b)/2, l=p-(b-a)/2, h=p+(b-a)/2;
          block(l,h,2.885,7.82,base,top,wall);
          if (!light) for (let i=1;i<16;i++) panel(l,h,2.864,i,i+.05,stone);
        }
        loggia(s*17.37); loggia(s*29.12);
        lantern(s*23.26,1.98,eave,false);
        // Two ovoid ornaments over each loggia in the north view.
        for (const u of [15.4,18.6,28.26,31.21]) finial(s*u,1.98,eave,1.66);
      }
    }
  }
  // Striped standards and smaller pennants seen from the gallery.
  function flag(x,z,lo,h,stars,sign) {
    turn(x,z,light?4:6,[[lo,.117],[h,.061,bronze],[h+.15,0,gold]]);
    roofFlag(vertex,xy(x,z),xy(x+sign*(stars?5.47:3.7),z),datum+h-.31,2.87,light,stars
      ? {colors:['#9b443d',white],bands:13,canton:'#354667'}
      : {colors:['#343d55',gold,'#953832']});
  }
  function lantern(x,z,y,standard,bare=true) {
    const w=standard?1.78:1.39, h=standard?3.93:2.36;
    block(x-w,x+w,z-w,z+w,y,y+h,wall);
    const t=y+h;
    course(x-w-.11,x+w+.11,z-w-.09,z+w,t-.24,t,white);
    turn(x,z,light?4:8,[[t,w*.68],[t+.74,.67,stone],[t+1.3,.72,wall],[t+2.23,.12,stone]]);
    if (!light) {
      for (const s of [-1,1]) {
        stroke(x,y+.43,x+s*w*.68,t-.78,.25,z-w-.01,shadow);
        stroke(x+s*w*.57,y+.93,x+s*w*.43,t-.77,.13,z-w-.024,white);
      }
    }
    if (standard) flag(x,z,t+1.94,t+14.8,true,-1);
    else if (bare) turn(x,z,4,[[t+1.96,.086],[t+7.1,.05,bronze],[t+7.2,0,gold]]);
  }
  function finial(x,z,y,h) {
    const rows=[[y,h*.25],[y+h*.54,h*.34,wall]];
    if (!light) rows.push([y+h*.84,h*.22,wall]);
    rows.push([y+h,0,stone]);
    turn(x,z,4,rows);
  }
  function dome(x,z) {
    const h=corner.height_m;
    block(x-9.47,x+9.47,z-9.47,z+9.47,eave,h-6.25,stone,patina);
    const n=light?12:24;
    turn(x,z,n,[[h-6.25,8.69],[h-4.69,8.13,copper],[h-3.4,5.95,copper],[h-2.44,2.7,copper],
      [h-1.17,2.56,wall],[h-.86,2.27,white],[h+.03,1.94,patina],[h+.78,1.03,patina],[h+.95,0,bronze]]);
    if (!light) for (let i=0;i<12;i++) {
      const at=(r,y,a) => [x+r*sin(a),h+y,z-r*cos(a)];
      const a=i*PI/6-.013,b=a+.026;
      const rows=[[-6.25,8.74],[-4.69,8.2],[-3.4,6.04],[-2.43,2.8]];
      for (let j=1;j<rows.length;j++) {
        const [p,r]=rows[j-1],[q,t]=rows[j];
        face(seam,at(r,p,a),at(r,p,b),at(t,q,b),at(t,q,a));
      }
    }
    flag(x,z,h+.8,h+11.1,true,-1);
    if (!light) {
      for (let j=-2;j<=2;j++) for (const s of [-1,1]) {
        finial(x+j*2.91,z+s*8.93,h-6.25,1.29);
        finial(x+s*8.93,z+j*2.91,h-6.25,1.29);
      }
    }
    for (const u of [-1,1]) for (const v of [-1,1]) {
      const a=x+u*8.03,b=z+v*8.03;
      lantern(a,b,eave,false,v>0);
      if (v<0) flag(a,b,eave+4.51,eave+11.6,false,-u);
    }
  }
  function roof() {
    const span=len(nave.pts[0],nave.pts[3])/2;
    const inset=(length-len(nave.pts[0],nave.pts[1]))/2;
    const y=nave.height_m, spring=y-3.95;
    block(-width/2+7.6,width/2-7.6,7.6,length-7.6,base,eave-.35,wall,hall.roof);
    block(-span,span,inset,length-inset,eave-.4,spring,stone);
    for (const s of [-1,1]) {
      const f=s<0?-span:0,r=s<0?0:span;
      const slope=(x,z) => [x,y-Math.abs(x)*(y-spring)/span,z];
      face(nave.roof,slope(f,inset),slope(r,inset),slope(r,length-inset),slope(f,length-inset));
      for (let i=0;i<26;i++) {
        const z=inset+i*(length-2*inset)/26;
        strip(xy((span+.02)*s,z+3.14-s*2.64),xy((span+.02)*s,z+3.14+s*2.64),
          datum+eave+.42,datum+spring-.37,dark);
        const a=slope(f,z),b=slope(r,z);
        for (const t of [a,b]) t[1]+=.045;
        face(patina,a,b,[b[0],b[1],z+.28],[a[0],a[1],z+.28]);
      }
    }
    for (const z of [inset,length-inset]) {
      const s=z===inset?1:-1;
      face(stone,[-span*s,spring,z],[span*s,spring,z],[0,y,z]);
      for (let i=-5;i<=5;i++) {
        const x=i*span/6;
        panel(x-2.65*s,x+2.65*s,z-s*.045,eave+.46,spring-.37,dark);
      }
    }
  }
  const front=orient(d,a,b,c);
  roof();
  facade(front,false);
  for (const s of [-1,1]) dome(s*(front-10.81),10.72);
  facade(orient(a,b,c,d),true);
  const back=orient(b,c,d,a);
  facade(back,false);
  for (const s of [-1,1]) dome(s*(back-10.81),10.72);
  facade(orient(c,d,a,b),true);
}
