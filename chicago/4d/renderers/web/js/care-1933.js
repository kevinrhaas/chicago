import { facadeFrame } from './exhibition-facades-1933.js';

// Sanborn supplies the ward heights. The old roof and window silhouettes
// follow the views of Mercy in 1870 and 1967 and the City's 35th St photo.
export function drawCareBuildings(record,datum,bottom,api) {
  if(record.id==='calumet_factory_1933'||record.id==='cullerton_block_1933')
    return drawFactory(record,datum,bottom,api);
  const frame=facadeFrame(datum,api), {strip,slab,vertex,peak,light}=api;
  const home=record.id==='soldiers_home_1933', stone='#d5c4aa', iron='#403737', glass='#42616d';
  const point=(p,y,tint)=>vertex(p,datum+y,tint);
  function arch(xy,x,y,r) {
    let last,outer;
    for(let j=0;j<=6;j++) {
      const t=j*Math.PI/6, dx=Math.cos(t), dy=Math.sin(t);
      const inside=[xy(x+r*dx,.06),y+r*dy], edge=[xy(x+(r+.13)*dx,.06),y+(r+.13)*dy];
      if(j) {
        point(xy(x,.06),y,glass); point(...last,glass); point(...inside,glass);
        point(...last,stone); point(...outer,stone); point(...edge,stone);
        point(...last,stone); point(...edge,stone); point(...inside,stone);
      }
      last=inside; outer=edge;
    }
  }
  function gable(f,x,width,y,rise,tint) {
    const {xy}=f;
    for(const d of [.07,-2.1]) {
      const l=xy(x-width/2,d), r=xy(x+width/2,d);
      point(d>0?l:r,y,tint); point(d>0?r:l,y,tint); point(xy(x,d),y+rise,tint);
    }
    for(const sign of [-1,1]) {
      const foot=x+sign*width/2, a=sign<0?-2.1:.07, b=sign<0?.07:-2.1;
      strip(xy(foot,a),xy(foot,b),datum+y,datum+y+rise,iron,xy(x,b),xy(x,a));
    }
  }
  for(const [i,p] of record.parts.entries()) {
    const {pts,height_m:h,wall,roof}=p;
    const old=!home && i<=3, mansard=old && !i;
    const stories=home?[4,3,3,3,3,2][i]:Math.max(1,Math.round((h-1)/4));
    const pitch=(h-1.7)/stories;
    for(const [side,a] of pts.entries()) {
      const b=pts[(side+1)%4], f=frame(a,b), {w,xy,panel,ledge}=f;
      strip(a,b,bottom,datum+h,wall);
      panel(0,w,.01,1.2,'#988673',.033);
      ledge(0,w,h-.39,h,stone,.29,iron);
      if(w<3) continue;
      const principal=home && side===3 && [0,1,3].includes(i);
      const bays=principal?(i===1?2:3):Math.max(1,Math.round(w/(home?3.5:2.86)));
      if(mansard && side===1) {
        for(const x of [3.5,w-3.5]) gable(f,x,6.75,h,4.65,wall);
      }
      if(principal && i===3) {
        gable(f,w/2,3.8,h,1.45,wall);
        ledge(w/2-.065,w/2+.065,h+1.31,h+2.6,iron,.18);
        ledge(w/2-.39,w/2+.39,h+2.16,h+2.29,iron,.18);
      }
      for(let floor=0;floor<stories;floor++) {
        const level=1.4+floor*pitch;
        if(floor && (old || principal || floor===stories-1))
          panel(0,w,level-.24,level-.075,stone,.044);
        for(let bay=0;bay<bays;bay++) {
          const x=(bay+.5)*w/bays, r=Math.min(.64,w/bays*.25);
          const low=level+.42, curve=(old||principal)&&!light;
          const hi=level+pitch-.51-(curve?r:0);
          panel(x-r,x+r,low,hi,glass,.06);
          if(curve) arch(xy,x,hi,r);
          if(!light) {
            panel(x-r-.09,x+r+.09,low-.15,low,stone,.10);
            panel(x-.04,x+.04,low,hi,iron,.10);
            const mid=low+(hi-low)*.61;
            panel(x-r,x+r,mid,mid+.085,iron,.10);
          }
        }
      }
    }
    if(home && i<2) {
      const center=pts.reduce(([e,n],[x,y])=>[e+x/4,n+y/4],[0,0]);
      peak(pts,datum+h,center,datum+h+1.3,roof);
    } else if(mansard) {
      const ring=pts.map(([x,y],k)=>[(x*8+pts[(k+2)%4][0])/9,(y*8+pts[(k+2)%4][1])/9]);
      for(const [k,a] of pts.entries()) {
        const j=(k+1)%4;
        strip(a,pts[j],datum+h,datum+h+3.05,roof,ring[j],ring[k]);
      }
      slab(ring,datum+h+3.05,roof);
    } else slab(pts,datum+h,roof);
  }
}

// Sanborn 3/35 dates the concrete frames to 1920 and 1922.
// Bay widths, steel sash and brickwork are estimates for a daylight factory.
// No company signs or later tenant names are inferred from this map.
function drawFactory(record,datum,bottom,api) {
  const cullerton=record.id==='cullerton_block_1933';
  const [loft,range,core]=record.parts, {height_m:h,wall:brick}=loft;
  const [w,sw,se,e]=loft.pts;
  const frame=facadeFrame(datum,api), {slab,strip,vertex,light}=api;
  const sill='#c8b89f', shadow='#543e37', piers=cullerton?'#bc9166':'#a2684d', metal='#453a31';
  const glass=['#7996a2','#78939b','#809da5','#718b99'];
  // Two four-by-four steel lights in each bay, using the common sash atlas.
  function sash(xy,l,r,y,top,tint,out=.044) {
    const a=xy(l,out), b=xy(r,out), u=1/256, v=110/256;
    vertex(a,datum+y,tint,u,0); vertex(b,datum+y,tint,v,0); vertex(b,datum+top,tint,v,1);
    vertex(a,datum+y,tint,u,0); vertex(b,datum+top,tint,v,1); vertex(a,datum+top,tint,u,1);
  }
  function entry(f,x) {
    const {xy,panel,ledge}=f;
    panel(x-1.32,x+1.32,0,3.42,shadow,.048);
    for (const k of [-1,1]) {
      const c=x+k*.52;
      panel(c-.49,c+.49,0,2.6,metal,.07);
      sash(xy,c-.4,c+.4,.74,2.49,'#70939a',.08);
      if(!light) panel(c-.38,c+.38,.15,.65,'#705044',.082);
    }
    sash(xy,x-1.06,x+1.06,2.7,3.33,glass[0],.067);
    ledge(x-1.44,x+1.44,3.42,3.65,sill,.28,shadow);
  }
  // The first floor is deeper than the upper floors. On the north the
  // shed roof meets the second floor, interrupting the lower sashes.
  const first=4.62, pitch=(h-first-.69)/7;
  const dockRun=11.55;
  function facade(a,b,count,{alley=false,base=0,entrance=-1}={}) {
    const f=frame(a,b), {xy,w:span,panel,ledge}=f, bay=span/count;
    strip(a,b,datum+(base||first),datum+h,brick);
    if(!base) {
      const start=alley?dockRun:0;
      strip(xy(start),b,bottom,datum+first,brick);
      panel(start,span,0,.49,'#978878',.027);
    }
    ledge(0,span,h-.21,h,sill,.22,shadow);
    panel(0,span,h-.63,h-.42,shadow,.03);
    if(cullerton) {
      ledge(0,span,first-.07,first+.21,sill,.26,shadow);
      ledge(0,span,h-.78,h-.54,sill,.32,shadow);
    }
    for(let j=0;j<=count;j++) {
      const x=j*bay, l=Math.max(0,x-.36), r=Math.min(span,x+.36);
      const foot=alley && l<dockRun?first:base;
      if(light) panel(l,r,foot,h-.21,piers,.081);
      else {
        ledge(l,r,foot,h-.21,piers,.15,shadow);
        if(!foot) panel(l,r,0,.48,'#998e81',.168);
        if(cullerton) panel(l,r,h-1.39,h-.79,sill,.168);
      }
    }
    for(let k=base?1:0;k<8;k++) {
      const y=k?first+(k-1)*pitch:0, top=k?y+pitch:first;
      const bot=Math.max(y+(k ? .84 : 1.04),base+.26);
      if(k) panel(0,span,y+.19,y+.32,cullerton?'#8b614a':'#774b3d',.027);
      for(let j=0;j<count;j++) {
        if(!k && alley && j*bay<dockRun) continue;
        const x=(j+.5)*bay, l=j*bay+.45, r=(j+1)*bay-.45;
        if(!k && j===entrance) {entry(f,x);continue;}
        const tint=glass[(j*3+k*5+count)%4];
        if(light) sash(xy,l,r,bot,top-.43,tint);
        else {
          sash(xy,l,x-.045,bot,top-.43,tint);
          sash(xy,x+.045,r,bot,top-.43,tint);
          panel(x-.045,x+.045,bot,top-.43,metal,.065);
          const transom=bot+(top-.43-bot)*(cullerton ? .75 : .5);
          panel(l,r,transom-.036,transom+.036,metal,.077);
          panel(l,r,top-.43,top-.31,shadow,.065);
        }
        panel(l-.05,r+.05,bot-.14,bot,sill,.084);
      }
    }
  }
  slab(loft.pts,datum+h,loft.roof);
  if(cullerton) {
    facade(w,sw,6);
    facade(sw,se,9);
    facade(se,e,6);
    facade(e,w,9,{entrance:8});
    const {xy}=frame(w,e);
    for(const y of [16.1,20.95]) {
      skylight(xy,19.05,y,13.55,4.25,datum+h,api);
      skylight(xy,36.87,y,10.56,4.25,datum+h,api);
    }
    cullertonTank(xy,datum,h,brick,api);
    return;
  }
  const nw=range.pts[0], ne=range.pts.at(-1), [tail,lift,,head]=core.pts, low=range.height_m;
  facade(w,sw,5,{alley:true});
  facade(sw,se,9,{entrance:0});
  facade(se,e,5);
  facade(lift,w,8,{base:low});

  // On the alley the shipping dock occupies roughly 19% of the deep
  // dimension and 38% of the high block's width. Leave the ground open
  // and keep the upper floors over both loading bays.
  const alley=frame(w,sw), front=alley.xy(dockRun), back=alley.xy(dockRun,-7.1);
  const inside=alley.xy(0,-7.1), dock=frame(inside,back);
  const floor=[w,front,back,inside], level=datum+.025;
  slab(floor,level,'#8b8172');
  api.decks.push({id:record.id+':dock',kind:'dock',pts:floor,y:level,noFall:true});
  strip(front,w,datum+first,datum+first,shadow,inside,back);
  for(const [a,b] of [[w,inside],[inside,back],[back,front]]) strip(a,b,bottom,datum+first,shadow);
  api.walkEdges(loft,[w,inside,back,front,sw,se,e,w]);
  for(const x of [0,dockRun/2-.24]) {
    const post=[alley.xy(x),alley.xy(x+.48),alley.xy(x+.48,-.55),alley.xy(x,-.55)];
    for(let j=0;j<4;j++) strip(post[j],post[(j+1)%4],level,datum+first,piers);
    api.walkEdges(loft,[...post,post[0]]);
  }
  for(const x of [dockRun*.25,dockRun*.75]) {
    dock.panel(x-2.07,x+2.07,0,3.74,'#615d55',.025);
    if(!light) for(let j=1;j<15;j++) dock.panel(x-2.07,x+2.07,j*.24,j*.24+.03,metal,.05);
  }

  // The northeast stair and lift break into the skylit one-storey roof.
  for(const [a,b] of [[tail,lift],[head,tail],[e,head]]) {
    const f=frame(a,b);
    strip(a,b,a===e?bottom:datum+low,datum+h,brick);
    f.ledge(0,f.w,h-.21,h,sill,.2,shadow);
    if(a===e) entry(f,f.w/2);
    if(a!==tail) for(let k=1;k<8;k++) {
      const y=first+k*pitch-.52;
      sash(f.xy,f.w/2-.66,f.w/2+.66,y-1.6,y,glass[1]);
    }
  }
  slab(core.pts,datum+h,core.roof);
  for(const [a,b] of [[nw,w],[head,ne],[ne,nw]]) {
    const f=frame(a,b);
    strip(a,b,bottom,datum+low,range.wall);
    f.ledge(0,f.w,low-.17,low,sill,.18,shadow);
    if(a===head) entry(f,f.w/2);
  }
  slab(range.pts,datum+low,range.roof);

  const roof=frame(nw,ne);
  for(const t of [.164,.295,.427,.549,.681,.799])
    skylight(roof.xy,t*roof.w,3.82,3,1.82,datum+low,api);
}

// Wire glass marked W.G. on both roofs. The curbs, pitch and glazing bars
// are inferred. The frame looks down from the north edge, so v runs south.
export function skylight(xy,x,v,width,depth,base,{strip,vertex,light}) {
  const metal='#453a31', y=base+.19, top=y+depth*.22;
  const edge=(i,j)=>xy(x+i*width/2,v+j*depth/2);
  const a=edge(-1,-1), b=edge(-1,0), c=edge(-1,1);
  const d=edge(1,-1), g=edge(1,0), f=edge(1,1);
  const curb=[c,f,d,a];
  for(let j=0;j<4;j++) strip(curb[j],curb[(j+1)%4],base,y,metal);
  strip(d,a,y,top,'#86adbc',b,g); strip(c,f,y,top,'#86adbc',g,b);
  for(const [u,r,z] of [[a,c,b],[f,d,g]]) {
    vertex(u,y,metal); vertex(r,y,metal); vertex(z,top,metal);
  }
  const n=Math.ceil(width/.68);
  if(!light) for(let j=1;j<n;j++) {
    const u=x+width*(j/n-.5);
    for(const s of [-1,1]) {
      const l=u-s*.026, r=u+s*.026, t=v+s*depth/2;
      strip(xy(l,t),xy(r,t),y+.02,top+.02,metal,xy(r,v),xy(l,v));
    }
  }
}

// A 112-foot ninth-floor stair and lift head at the west wall. The plate
// places a gravity tank 35 feet above the highest sprinkler heads. The
// shell size is estimated from its plan diameter and 25,000 gallon capacity.
function cullertonTank(xy,datum,h,brick,{strip,slab,peak,vertex,light}) {
  const iron='#453a31', roof=datum+h, block=datum+34.14, seat=roof+10.4;
  function box(x,v,w,d,y,z,tint) {
    const ring=[xy(x,v),xy(x,v+d),xy(x+w,v+d),xy(x+w,v)];
    ring.forEach((a,i)=>strip(a,ring[(i+1)%4],y,z,tint));
    slab(ring,z,tint);
  }
  box(0,12.45,5.17,18.4,roof,block,brick);
  box(5.17,24.8,1.39,6.05,roof,block,brick);
  const x=3.08,v=27.55;
  const legs=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b])=>{
    const u=x+1.39*a, y=v+1.39*b;
    box(u-.12,y-.12,.24,.24,block,seat,iron);
    return xy(u,y);
  });
  legs.forEach((a,i)=>{
    const b=legs[(i+1)%4], p=t=>a.map((c,j)=>c+(b[j]-c)*t);
    strip(a,p(.05),block,seat,iron,b,p(.95));
    strip(p(.95),b,block,seat,iron,p(.05),a);
  });
  const sides=light?10:18, top=seat+5.85;
  function cylinder(radius,y,z,tint) {
    const ring=Array.from({length:sides},(_,j)=>{
      const t=j*2*Math.PI/sides;
      return xy(x+radius*Math.cos(t),v-radius*Math.sin(t));
    });
    ring.forEach((a,j)=>strip(a,ring[(j+1)%sides],y,z,tint));
    return ring;
  }
  cylinder(2.26,seat,top,'#795948');
  const cap=cylinder(2.4,top,top+.11,iron);
  peak(cap,top+.11,xy(x,v),top+1.04,'#6b6f6a');
  const base=cylinder(2.31,seat-.22,seat,iron);
  base.forEach((a,j)=>{
    vertex(a,seat-.22,iron); vertex(xy(x,v),seat-.22,iron); vertex(base[(j+1)%sides],seat-.22,iron);
  });
  if(!light) for(const y of [.25,.94,1.77,2.85,4.14,5.55])
    cylinder(2.29,seat+y,seat+y+.065,iron);
}
