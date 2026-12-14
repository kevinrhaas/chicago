// SPDX-License-Identifier: GPL-3.0-or-later
// Wah Mee Exposition Co., north side of the Midway. The Buel photograph
// shows six stepped galleries on each tower. Arnold shows the returns,
// the open upper rooms and the gallery behind the entrance.
export function drawChinese(record, datum, bottom, { light, vertex, strip, slab, peak }) {
  const [theatre, court] = record.parts;
  const plaster = '#b6cbd5', pale = '#e1e2cf', blue = '#638697', jade = '#46616b';
  const red = '#954132', dark = '#552f2d', wood = '#72382c', tile = '#63747a';
  const gold = '#e2bd76', brass = '#a37a47', shade = '#40292a', signs = [-1, 1];
  const floor = bottom - datum;

  // The two lot rectangles have different corner orderings. Use each
  // registered south edge as the frontage. Local metres run east and north.
  function plan(a, b, d) {
    const width = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const depth = Math.hypot(d[0]-a[0], d[1]-a[1]);
    const at = (u, v) => [
      a[0] + (b[0]-a[0])*(u/width+.5) + (d[0]-a[0])*v/depth,
      a[1] + (b[1]-a[1])*(u/width+.5) + (d[1]-a[1])*v/depth,
    ];
    return {at, width, depth};
  }
  const [a,b,,d] = court.pts;
  const [nw,sw,se] = theatre.pts;
  const gateway = plan(a,b,d), rear = plan(sw,se,nw);
  let at = gateway.at;
  function face(color, p, q, r, s) {
    const put = ([x,y,z]) => vertex(at(x,z), datum+y, color);
    put(p); put(q); put(r);
    if (s) { put(r); put(s); put(p); }
  }
  function walls(path, low, high, color, cap) {
    const pts = path.map(p => at(...p));
    for (let i=0;i<pts.length;i++) strip(pts[i],pts[(i+1)%pts.length],datum+low,datum+high,color);
    if (cap) slab(pts,datum+high,cap);
  }
  const rectangle = (l,r,f,b) => [[l,f],[r,f],[r,b],[l,b]];
  function box(l,r,f,b,y,h,c,cap=c) {
    walls(rectangle(l,r,f,b),y,h,c,cap);
  }
  function soffit(l,r,f,b,y,color) {
    face(color,[l,y,f],[l,y,b],[r,y,b],[r,y,f]);
  }
  function column(x,z,r,y,h,color) {
    box(x-r,x+r,z-r,z+r,y,h,color);
  }
  function mast(x,z,r,y,h,color) {
    const n = light ? 4 : 6;
    walls(Array.from({length:n},(_,i) => {
      const t = i*2*Math.PI/n;
      return [x+r*Math.cos(t),z+r*Math.sin(t)];
    }),y,h,color);
  }
  // Each face looks outward. Positive depth is into the wall.
  function front(x,z,dx=1,dz=0) {
    const uv = (u,t) => [x+u*dx-t*dz,z+u*dz+t*dx];
    const p = (u,h,t=0) => {
      const [e,n] = uv(u,t);
      return [e,h,n];
    };
    const panel = (l,r,y,h,c,t=0) => strip(at(...uv(l,t)),at(...uv(r,t)),datum+y,datum+h,c);
    function stroke(u,v,r,h,w,c,t=0) {
      const k=w/(2*Math.hypot(h-v,r-u)), a=k*(v-h), b=k*(r-u);
      face(c,p(u-a,v-b,t),p(r-a,h-b,t),p(r+a,h+b,t),p(u+a,v+b,t));
    }
    function window(l,r,y,h,t,door=false) {
      const q=at(...uv(l,t)), s=at(...uv(r,t));
      const a=(door?113:1)/256, b=a+109/256;
      const put=(pt,i,v) => vertex(pt,datum+(v?h:y),door?'#b67250':'#afc9c9',i,v);
      put(q,a,0); put(s,b,0); put(s,b,1);
      put(q,a,0); put(s,b,1); put(q,a,1);
    }
    return {uv,p,panel,stroke,window};
  }
  function sides(x,z,r) {
    return [front(x,z-r), front(x+r,z,0,1), front(x,z+r,-1,0), front(x-r,z,0,-1)];
  }
  function rail(f,l,r,y,h,n,crossed) {
    f.panel(l,r,y,y+.048,wood);
    f.panel(l,r,y+h-.055,y+h,dark);
    const w=(r-l)/n;
    for(let i=0;i<=n;i++) {
      const a=l+i*w;
      f.panel(a-.022,a+.022,y,y+h,red,-.014);
      if (crossed && i<n && !light) {
        f.stroke(a,y+.02,a+w,y+h-.03,.027,wood,-.023);
        f.stroke(a,y+h-.03,a+w,y+.02,.027,wood,-.027);
      }
    }
    // The balustrade is also visible from the opposite side of each opening.
    if (!light) f.panel(r,l,y+h-.05,y+h,wood);
  }

  // True open arches, including the depth of the jamb and curved soffit.
  function arcade(f,half,y,h,num) {
    const bay=2*half/num, r=Math.min(.38*bay,(h-y)*.62), spring=h-r-.14;
    const steps=light?4:8, depth=.108;
    for (let j=0;j<num;j++) {
      const x=-half+bay*(j+.5);
      for (const sign of signs) {
        const a=x+sign*r, b=x+sign*bay/2;
        const u=Math.min(a,b), v=Math.max(a,b);
        f.panel(u,v,y,h,plaster);
        f.panel(v,u,y,h,blue,depth);
        const p=f.p(a,y), q=f.p(a,spring), t=f.p(a,spring,depth), s=f.p(a,y,depth);
        if (sign>0) face(wood,p,q,t,s); else face(wood,s,t,q,p);
        if (!light) f.panel(a-.034,a+.034,y,spring,red,-.018);
      }
      const edge=(i,t=0,k=r) => {
        const a=i*Math.PI/steps;
        return f.p(x-k*Math.cos(a),spring+k*Math.sin(a),t);
      };
      const top=([a,,b])=>[a,h,b];
      for(let i=0;i<steps;i++) {
        const a=edge(i), b=edge(i+1), c=edge(i+1,depth), d=edge(i,depth);
        face(plaster,a,b,top(b),top(a));
        face(wood,a,d,c,b);
        if (!light) {
          face(blue,d,top(d),top(c),c);
          face(red,edge(i,-.016),edge(i+1,-.016),edge(i+1,-.016,r+.047),edge(i,-.016,r+.047));
        }
      }
    }
  }

  function bell(x,z,h,k) {
    const n=light?4:6;
    const ring=(i,r,drop) => {
      const t=i*2*Math.PI/n;
      return [x+Math.cos(t)*r*k,h-drop*k,z+Math.sin(t)*r*k];
    };
    for (let i=0;i<n;i++) {
      face(brass,ring(i,.145,.36),ring(i+1,.145,.36),ring(i+1,.071,.14),ring(i,.071,.14));
      if (!light) face(gold,ring(i,.17,.42),ring(i+1,.17,.42),ring(i+1,.145,.36),ring(i,.145,.36));
    }
    mast(x,z,.022,h-.17*k,h,wood);
    if (!light) mast(x,z,.041*k,h-.49*k,h-.34*k,dark);
  }
  function landing(x,z,y,half,tier) {
    const r=half+.28;
    const eaves=rectangle(x-r,x+r,z-r,z+r);
    walls(eaves,y-.115,y,red,wood);
    soffit(x-r,x+r,z-r,z+r,y-.115,dark);
    for (const f of sides(x,z,r)) {
      for(const s of signs) {
        const u=s*(r-.22), v=s*(r+.065);
        f.stroke(u,y-.07,v,y+.112,.071,wood,-.015);
      }
      if (tier>0) rail(f,-half-.05,half+.05,y+.012,.255,light?2:4,true);
    }
    if (tier>0) for (const i of signs) for (const j of signs) {
      bell(x+i*(r-.066),z+j*(r-.066),y-.101,1.02-.061*tier);
    }
  }
  function flag(x,z,y,top,striped) {
    mast(x,z,.032,y,top,wood);
    const point=(t,h)=>[x+2.37*t+h*.34,top-.16-1.28*t-.56*t*t-h,z+.34*Math.sin(t*5)];
    const cloth=(p,q,r,s,c)=>{
      face(c,p,q,r,s); face(c,s,r,q,p);
    };
    if (striped) {
      for(let i=0;i<13;i++) {
        const y=i*.098, h=y+.098;
        for (let j=0;j<3;j++) {
          const a=j/3, b=(j+1)/3;
          const c=(!j && i<7)?'#364c65':i%2?pale:red;
          cloth(point(a,h),point(b,h),point(b,y),point(a,y),c);
        }
      }
    } else {
      for (let j=0;j<3;j++) {
        const a=j/4,b=a+.25;
        cloth(point(a,1.62*(1-a)),point(b,1.62*(1-b)),point(b,0),point(a,0),j===1?red:wood);
      }
      const p=point(.75,.405), q=point(1,0), r=point(.75,0);
      face(red,p,q,r); face(red,r,q,p);
    }
  }

  function tower(x) {
    const z=3.19;
    const levels=[7.53,9.53,11.4,13.12,14.71,16.17,17.6];
    const widths=[2.10,1.71,1.35,1.12,.934,.756];
    // Lower casements, then an open loggia with balusters one storey up.
    box(x-2.1,x+2.1,z-2.1,z+2.1,floor,4.7,plaster,shade);
    for (const f of sides(x,z,2.1)) {
      f.panel(-2.1,2.1,.04,.19,jade,-.02);
      f.panel(-1.61,1.61,.87,3.22,dark,-.033);
      for (const s of signs) {
        const a=s*.8;
        f.window(a-.747,a+.747,.956,3.14,-.061);
        f.panel(a-.71,a+.71,2.03,2.08,wood,-.076);
        if (!light) f.panel(a-.023,a+.023,.93,3.16,red,-.081);
      }
      f.panel(-1.6,1.6,.895,.989,red,-.08);
      f.panel(-1.44,1.44,4.7,4.84,wood);
      f.panel(-1.44,1.44,6.47,6.57,red);
      f.panel(-1.432,-1.34,4.8,6.51,dark);
      f.panel(1.34,1.432,4.8,6.51,dark);
      rail(f,-1.36,1.36,4.77,.63,light?7:14,false);
    }
    for(const i of signs) for(const j of signs)
      column(x+i*1.76,z+j*1.76,.34,4.69,6.6,plaster);
    box(x-2.1,x+2.1,z-2.1,z+2.1,6.56,7.47,plaster);
    soffit(x-2.1,x+2.1,z-2.1,z+2.1,6.56,wood);
    landing(x,z,levels[0],2.1,0);
    for (let i=0;i<6;i++) {
      const r=widths[i], bottom=levels[i], top=levels[i+1];
      for (const f of sides(x,z,r)) arcade(f,r,bottom,top-.106,i<3?2:1);
      if (!light) {
        // Horizontal ties under the gallery floors can be seen through
        // both near and far arches, even in the frontal view.
        box(x-r+.075,x+r-.075,z-.043,z+.043,top-.24,top-.115,wood);
        box(x-.04,x+.04,z-r+.065,z+r-.065,top-.26,top-.115,dark);
      }
      landing(x,z,top,r,i+1);
    }
    const cap=rectangle(x-1.02,x+1.02,z-1.02,z+1.02).map(p=>at(...p));
    peak(cap,datum+17.6,at(x,z),datum+18.74,tile);
    flag(x,z,18.7,x<0?23.32:22.74,false);
  }

  // The English wording is legible above the entrance on both plates.
  // Strokes keep the lettering in the same atlas and pick range as the wall.
  function notice(f,line,height,width,size) {
    const glyphs = {
      A:'002640 1333', B:'0006364543330300304123', C:'4536160501103041',
      D:'00062645412000', E:'46060040 0323', G:'450605010030414323',
      H:'0006 0343 4046', I:'0040 2026 0646', J:'0646 36311001',
      L:'060040', M:'0006224640', N:'00064046', O:'010516364541301001',
      P:'00063645443303', R:'00063645443303 2340', S:'46160504133342413000',
      T:'0646 2620', U:'060110304146', V:'062046', W:'0610223046',
      X:'0640 0046', Z:'06460040', '.':'2021',
    };
    const step=width/line.length;
    for(let i=0;i<line.length;i++) {
      const glyph=glyphs[line[i]];
      if (!glyph) continue;
      const x=(i+.15)*step-width/2;
      for (const path of glyph.split(' ')) {
        for (let k=2;k<path.length;k+=2) {
          const u=t=>x+Number(path[t])*step*.174, v=t=>height+Number(path[t])*size/6;
          f.stroke(u(k-2),v(k-1),u(k),v(k+1),size*.107,pale,-.028);
        }
      }
    }
  }

  // Sloping tile courses and paired fish-shaped ornaments on the short ridge.
  function canopy() {
    const y=8.69, top=11.16, z=2.4;
    const path=rectangle(-2.6,2.6,.24,4.56), ridge=rectangle(-.95,.95,2.23,2.57);
    soffit(-2.6,2.6,.24,4.56,y,shade);
    for (const s of signs) {
      box(-2.45,2.45,2.38+s*1.58,2.54+s*1.58,y-.135,y+.008,wood);
      box(s*2.1-.097,s*2.1+.097,.43,4.53,y-.18,y+.008,dark);
    }
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      const point=(s,t)=> {
        const coord=k=>((1-s)*path[i][k]+s*path[j][k])*(1-t)+((1-s)*ridge[i][k]+s*ridge[j][k])*t;
        return [coord(0),y+(top-y)*t,coord(1)];
      };
      const count=light?1:i%2===0?26:12;
      for(let k=0;k<count;k++) {
        const l=k/count,r=(k+1)/count;
        const a=point(l,0), b=point(r,0), c=point(r,1), d=point(l,1);
        const m=point((l+r)/2,0), n=point((l+r)/2,1);
        m[1]+=.056; n[1]+=.031;
        face('#829493',a,m,n,d);
        face('#a6b5ab',m,b,c,n);
      }
      if (!light) for(let k=1;k<11;k++) {
        const t=k/11;
        const q=(s,t)=>{const p=point(s,t);p[1]+=.057;return p;};
        face(jade,q(0,t),q(1,t),q(1,t+.009),q(0,t+.009));
      }
    }
    box(-1.04,1.04,2.19,2.61,11.12,11.23,jade);
    const f=front(0,z-.26);
    for(const s of signs) {
      const pts=[[.39,.032],[.69,.17],[1,.17],[1.28,.38],[1.46,.72],[1.43,.42],[1.74,.29],[1.4,.31],[1.14,.03],[.87,-.064],[.59,.22]];
      for(let i=0;i<pts.length;i++) {
        const p=([a,b])=>f.p(s*a,top+b);
        const a=p([1,.124]), b=p(pts[i]), c=p(pts[(i+1)%pts.length]);
        face(brass,a,b,c); face(brass,c,b,a);
      }
      f.stroke(s*.69,top+.17,s*.41,top+.35,.05,wood,-.029);
      f.stroke(s*.79,top+.1,s*.44,top+.08,.065,wood,-.029);
    }
    const medallion=i=>f.p(.223*Math.cos(i*Math.PI/6),top+.267+.223*Math.sin(i*Math.PI/6));
    for(let i=0;i<12;i++) face(brass,f.p(0,top+.267),medallion(i),medallion(i+1));
    flag(0,z,11.2,16.13,true);
  }

  function entrance() {
    for (const s of signs) {
      const left=s<0?-4.25:2.1;
      box(left,left+2.15,1.16,1.48,floor,.94,plaster,pale);
      for(const z of [1.32,4.36]) {
        column(s*2.1,z,.089,floor,8.78,red);
        for (const h of [4.19,6.96,8.31]) {
          column(s*2.1,z,.174,h,h+.24,wood);
          if (!light) column(s*2.1,z,.201,h+.13,h+.18,gold);
        }
      }
      if (!light) for (const i of signs) {
        const f=front(s*2.1,1.22);
        for (const y of [4.46,7.08]) f.stroke(0,y-.53,.52*i,y,.116,wood);
      }
    }
    box(-4.26,4.26,1.14,5.36,4.44,4.67,wood);
    soffit(-4.26,4.26,1.14,5.36,4.44,shade);
    soffit(-4.28,4.28,.94,5.16,7,shade);
    soffit(-4.29,4.29,.72,5.92,7.32,wood);
    box(-4.25,4.25,1.03,1.31,4.65,5.68,'#803f36');
    box(-4.28,4.28,.94,5.16,7,7.27,wood);
    box(-4.29,4.29,.72,5.92,7.32,7.435,tile);
    const f=front(0,1.018);
    for (const h of [4.705,5.62,7.08]) f.panel(-4.21,4.21,h,h+.032,gold,-.036);
    for(const s of signs) {
      const x=s*3.72;
      f.panel(x-.33,x+.33,4.76,5.61,brass);
      f.panel(x-.292,x+.292,4.79,5.58,red,-.015);
      f.stroke(x-.14,5.14,x,5.47,.045,gold,-.03);
      f.stroke(x,5.47,x+.14,5.14,.045,gold,-.03);
      f.stroke(x+.14,5.14,x,4.9,.045,gold,-.03);
      f.stroke(x,4.9,x-.14,5.14,.045,gold,-.03);
    }
    notice(f,'WAH MEE EXPOSITION CO.',5.335,6.51,.245);
    if (!light) {
      notice(f,'CHINESE VILLAGE  CHINESE THEATRE',5.083,5.43,.142);
      notice(f,'JOSS HOUSE  BAZAAR  TEA GARDEN',4.82,5.925,.157);
      for (let i=0;i<27;i++) {
        const x=-4.16+i*.311;
        f.stroke(x,4.44,x+.143,4.23,.077,red,.111);
        f.stroke(x+.143,4.23,x+.312,4.44,.077,red,.111);
        f.panel(x+.085,x+.201,4.214,4.28,gold,.083);
        for (const s of signs) {
          const u=s*(1.43+.105*i);
          f.panel(u-.026,u+.026,6.51+(i%3)*.043,7.03,brass,.178);
        }
      }
      for (let i=-4;i<=4;i++) {
        const x=i*.247;
        f.stroke(x-.32,4.45,x+.271,3.58,.039,wood,1.13);
        f.stroke(x+.32,4.45,x-.271,3.58,.039,wood,1.19);
      }
    }
    canopy();
  }

  function wing(s) {
    const x=s*5.23;
    const end=gateway.depth-.08;
    // Under the balcony the shopfronts face the passage. Above it, a
    // continuous open veranda is visible behind the tower in Arnold.
    box(x-3.2,x+3.2,5.26,end,floor,4.18,plaster,wood);
    box(x-3.21,x+3.21,5.23,end+.02,4.01,4.25,wood,tile);
    for(const k of signs) {
      const edge=front(x+k*3.2,(5.26+end)/2,0,k);
      edge.panel(-4.08,4.08,.07,.41,blue,-.02);
      edge.panel(-4.08,4.08,3.53,3.87,red,-.02);
      for(let i=-1;i<=1;i++) {
        const u=i*2.68;
        edge.panel(u-1.09,u+1.09,.46,3.02,red,-.035);
        edge.window(u-1.01,u+1.01,.55,2.94,-.057);
        edge.panel(u-.047,u+.047,.52,3,wood,-.079);
        if (!light) edge.panel(u-1.07,u+1.07,2.29,2.37,wood,-.067);
      }
      rail(edge,-4.08,4.08,4.2,.9,light?8:25,false);
      for (let i=-1;i<=1;i++) column(x+k*3.06,9.39+i*3.96,.094,4.25,6.44,red);
    }
    const side=front(x,end,-1,0);
    side.window(-1.14,1.14,.12,3.32,-.036,true);
    for(const k of signs) side.window(k*2.16-.664,k*2.16+.664,.83,2.91,-.032);
    rail(side,-3.05,3.05,4.22,.88,light?6:22,false);
    const south=front(x,5.26);
    south.window(-s*2.08-.61,-s*2.08+.61,.4,2.91,-.06,true);
    box(x-3.25,x+3.25,5.25,end,6.36,6.61,red,tile);
    face(wood,[x-3.25,6.35,5.25],[x-3.25,6.35,end],[x+3.25,6.35,end],[x+3.25,6.35,5.25]);
    const a=[x-3.25,6.61,5.25], b=[x+3.25,6.61,5.25];
    const c=[x+3.25,6.61,end], d=[x-3.25,6.61,end];
    const e=[x,7.34,5.25], f=[x,7.34,end];
    face(tile,a,e,f,d); face(jade,e,b,c,f); face(blue,d,f,c); face(blue,a,b,e);
  }

  // The Heinze map gives a broad hall behind the narrow entrance wing.
  // Its hidden walls repeat the two storeys visible at the left of the plate.
  function playhouse() {
    const w=rear.width/2, depth=rear.depth, h=theatre.height_m;
    const r=w-.59;
    box(-r,r,.59,depth-.59,floor,6.69,plaster);
    box(-w+.1,w-.1,.1,depth-.1,6.5,6.77,red,jade);
    soffit(-w+.1,w-.1,.1,depth-.1,6.5,wood);
    function hallFace(f,half,count) {
      f.panel(-half,half,.13,.52,blue,-.024);
      f.panel(-half,half,3.39,3.57,red,-.036);
      f.panel(-half,half,6.12,6.26,wood,-.041);
      const pitch=2*half/count;
      for(let i=0;i<count;i++) {
        const x=-half+pitch*(i+.5);
        const entry=2*i===count-1;
        for (const y of [entry ? .05 : .96,4.16]) {
          const door=entry&&y<1, top=y<1?3.02:5.82, a=x-pitch*.337, b=x+pitch*.337;
          if (!light) {
            f.panel(a-.09,b+.09,y-.07,top+.093,wood,-.027);
            f.panel(a-.18,b+.18,top+.13,top+.212,red,-.052);
          }
          f.window(a,b,y,top,-.064,door);
          f.panel(x-.052,x+.052,y,top,red,-.081);
        }
        if (!light) f.panel(x-.49*pitch,x-.456*pitch,.18,6.51,jade,-.031);
      }
    }
    hallFace(front(0,.59),r,11);
    hallFace(front(0,depth-.59,-1,0),r,11);
    for(const s of signs) hallFace(front(s*r,depth/2,0,s),depth/2-.59,12);

    const eaves=rectangle(-w+.08,w-.08,.08,depth-.08);
    const top=rectangle(-w+8,w-8,9,depth-9);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      const pt=(path,t,y)=>{
        const k=n=>path[i][n]+(path[j][n]-path[i][n])*t;
        return [k(0),y,k(1)];
      };
      face(tile,pt(eaves,0,6.77),pt(eaves,1,6.77),pt(top,1,h),pt(top,0,h));
      const n=light?14:54;
      for(let k=0;k<n;k++) {
        const t=(k+.5)/n;
        face(jade,pt(eaves,t-.0013,6.816),pt(eaves,t+.0013,6.816),pt(top,t+.0013,h+.04),pt(top,t-.0013,h+.04));
      }
    }
    slab(top.map(p=>at(...p)),datum+h,tile);
    // Gilded cresting and standards above the ridge behind the entrance.
    for(const s of signs) {
      const x=s*(w-9.2);
      flag(x,9.32,h-.09,h+3.17,true);
      const f=front(x,9);
      for(let i=0;i<6;i++) {
        const a=-1.8+.57*i;
        f.stroke(a,h,a+.267,h+.381,.085,brass);
        f.stroke(a+.267,h+.381,a+.56,h,.085,brass);
      }
    }
    const f=front(0,.42);
    for (let j=-2;j<=2;j++) {
      column(j*1.7,.29,.099,floor,3.84,red);
      if (!light) column(j*1.7,.29,.165,3.1,3.52,gold);
    }
    box(-3.75,3.75,.05,.77,3.47,3.77,wood,tile);
    rail(f,-3.58,3.58,3.77,.79,light?10:34,false);
  }

  for (const s of signs) {
    tower(s*6.35);
    wing(s);
  }
  entrance();
  at=rear.at;
  playhouse();
}
