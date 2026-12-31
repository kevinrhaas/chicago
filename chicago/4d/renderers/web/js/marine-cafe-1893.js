// SPDX-License-Identifier: GPL-3.0-or-later
// Café de la Marine, north bank of the lagoon. Official Views, plates
// 46 and 52 resolve the tall square roofs behind the round gallery bays.
// Plate 48 looks back from this terrace along the bridge approach.
import { roofFlag } from './roof-cloth-1893.js';

export function drawMarineCafe(record,datum,bottom,{light,strip,vertex,stair,decks,walkEdges}) {
  const part=record.parts[0], [,a,b,c]=part.pts;
  const base=bottom-datum, pi=Math.PI, signs=[-1,1];
  const plaster=part.wall, tile='#5d6766', dark='#322c26', oak='#63422f', timber='#774932';
  const gold='#dfb367', bone='#f6e5c5', shadow='#af8a60', brick='#93694a';
  const slate='#505962', flashing='#4e5248', ivory='#fff2d8', stripe='#99644c';
  const floor=.48, upper=3.53, eave=5.91, half=10.935, core=6.64, end=27.11;
  // x crosses the short bridge-facing elevation toward Fisheries.
  // z runs inland and follows both surveyed long sides of the polygon.
  let X=0,Z=0,C=1,S=0;
  function turn(angle=0,x=0,z=0) {
    X=x; Z=z; C=Math.cos(angle); S=Math.sin(angle);
  }
  function xy(x,z) {
    const u=.5+(X+C*x-S*z)/(2*half), v=(Z+S*x+C*z+11)/(11+end);
    return [a[0]+u*(b[0]-a[0])+v*(c[0]-b[0]),a[1]+u*(b[1]-a[1])+v*(c[1]-b[1])];
  }
  function wall(...pts) { walkEdges?.(part,pts.map(p=>xy(...p))); }
  function put([x,z,y],tint,u=.94,v=.5) { vertex(xy(x,z),datum+y,tint,u,v); }
  function face(tint,p,q,r,s) {
    put(p,tint); put(q,tint); put(r,tint);
    if(s) { put(p,tint); put(r,tint); put(s,tint); }
  }
  function panel(l,r,z,y,h,tint) { strip(xy(l,z),xy(r,z),datum+y,datum+h,tint); }
  function box(l,r,f,t,y,h,tint,soffit=false) {
    const pts=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for(let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+y,datum+h,tint);
    face(tint,[l,f,h],[r,f,h],[r,t,h],[l,t,h]);
    if(soffit) face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function ring(x,z,n,rows) {
    for(let i=0;i<n;i++) {
      const a=i*2*pi/n,c=Math.cos(a),s=Math.sin(a);
      const point=([h,r],sign)=>{
        const u=sign*r*Math.tan(pi/n);
        return [x+s*r+c*u,z-c*r+s*u,h];
      };
      for(let j=1;j<rows.length;j++) {
        const lo=rows[j-1],hi=rows[j];
        face(hi[2],point(lo,-1),point(lo,1),point(hi,1),hi[1]?point(hi,-1):null);
      }
    }
  }
  function pane(x,z,y,w,h,n=1,door=false) {
    const l=x-w/2,r=x+w/2, u=(door?113:1)/256, tint=door?'#9e603b':'#69767a';
    panel(l-.095,r+.095,z-.024,y-.081,y+h+.1,oak);
    for(let i=0;i<n;i++) {
      const p=(j,k)=>put([l+(i+j)*w/n+(j?-.03:.03),z-.051,y+k*h],tint,u+j*109/256,k);
      p(0,0); p(1,0); p(1,1); p(0,0); p(1,1); p(0,1);
    }
    if(!light&&!door) {
      panel(l,r,z-.076,y+.67*h,y+.67*h+.064,shadow);
      box(l-.14,r+.14,z-.18,z,y-.16,y-.062,plaster,true);
    }
  }
  // Unequal spans on the back range make a low hipped roof.
  function hip(l,r,f,t,y,h,run,color) {
    const x=(l+r)/2;
    for(const s of signs) {
      const u=s<0?l:r, v=s<0?r:l, z=s<0?t:f, b=s<0?f:t;
      const p=[u,z,y],q=[u,b,y],m=[x,z+s*run,h],n=[x,b-s*run,h];
      face(color,p,q,n,m);
      face(color,[v,z,y],p,m);
      panel(v,u,z,y-.17,y,dark);
      face(oak,[u,z,y-.17],[u,b,y-.17],q,p);
      if(!light) for(let i=1;i<12;i++) {
        const section=(at,end)=>[u+(x-u)*at,end?b-s*run*at:z+s*run*at,y+(h-y)*at+.02];
        const a=i/12,d=a+.011;
        face(flashing,section(a,false),section(a,true),section(d,true),section(d,false));
      }
    }
  }
  function finial(x,z,y) {
    ring(x,z,light?4:6,[[y,.094],[y+.88,.053,flashing],
      [y+1,.118,gold],[y+1.12,.046,gold],[y+1.42,0,dark]]);
  }
  // Slate courses wrap continuously around the changes in pitch.
  function spire(x,z,n,y,r,h,color) {
    const rows=[[y,r*.83],[y,r,oak],[y+.13,r*.966,color],
      [y+.57,r*.865,color],[y+1.31,r*.743,color]];
    if(!light) {
      // Break the highlight into subtle uneven courses, with a thin drip
      // line on every third course. A constant radius would make steps.
      const colors=n===4?['#585e63','#555b5e','#596167','#555d62']:
        ['#5d6665','#5b6362','#5f6967','#596364'];
      const t=h-y-1.31;
      const radius=d=>r*.743+(.064-r*.743)*d/t;
      for(let i=1;i*.25<t-.05;i++) {
        const d=i*.25;
        rows.push([y+1.31+d,radius(d),colors[i%4]]);
        if(i%3===0) rows.push([y+1.342+d,radius(d+.032),'#3f4545']);
      }
      if(n===4) for(const i of signs) for(const j of signs) {
        const p=(d,w)=>[x+i*radius(d)+w,z+j*radius(d)-w*i*j,y+1.31+d+.015];
        face('#756a56',p(0,-.032),p(0,.032),p(t,.032),p(t,-.032));
        face('#756a56',p(0,.032),p(0,-.032),p(t,-.032),p(t,.032));
      }
    }
    rows.push([h,.064,color],[h+.04,0,flashing]);
    ring(x,z,n,rows);
    finial(x,z,h-.05);
  }

  // Both public fronts open onto a single wooden terrace. Keeping its
  // decking out of the dining room keeps the visitor outside the gate.
  function deck(l,r,f,t,name) {
    const sides=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for(let j=0;j<4;j++) strip(sides[j],sides[(j+1)%4],bottom,datum+floor,timber);
    decks?.push({id:record.id+':'+name,pts:sides,y:datum+floor});
    const n=Math.ceil((t-f)/(light ? .57 : .236));
    for(let i=0;i<n;i++) {
      const z=f+i*(t-f)/n, top=f+(i+1)*(t-f)/n-.008;
      const tint=['#bc905e','#c09a69','#bc9060','#c49765','#c09764'][i%5];
      face(tint,[l,z,floor],[r,z,floor],[r,top,floor],[l,top,floor]);
      face('#947451',[l,top,floor],[r,top,floor],[r,top+.008,floor],[l,top+.008,floor]);
    }
  }
  const entry=1.37;
  function steps(front) {
    const treads=[];
    for(let i=0;i<3;i++) {
      const z=front+.34*(i-2), y=.16*(i+1);
      if(i<2) box(-entry,entry,z,z+.34,base,y,i?shadow:plaster);
      panel(-entry,entry,z-.014,y-.074,y-.008,ivory);
      treads.push([z,y]);
    }
    stair?.(xy,{left:-entry,right:entry,end:-core,treads});
    for(const s of signs) {
      const x=s*(entry+.072);
      box(x-.066,x+.066,front-.71,front,base,.52,shadow);
      wall([s*entry,front-.71],[s*entry,front]);
    }
  }
  deck(-half,half,-11,-core,'west');
  deck(core,half,-core,core,'south');
  deck(-half,-core,-core,core,'north');
  wall([-entry,-11],[-half,-11],[-half,end],[half,end],[half,entry]);
  wall([entry,-11],[half,-11],[half,-entry]);
  wall([-core,core],[-core,-core],[core,-core],[core,core]);
  wall([-half,core],[half,core]);
  steps(-11);
  turn(pi/2);
  steps(-half);
  turn();

  // Plain service range behind the gallery. Its hidden side and rear
  // openings are estimates. The chimney rises at left in plate 46.
  // Keep the back range solid except for the recessed kitchen pass.
  // Separate collection and return at the end table, clear of both
  // entrances. The arrangement is illustrative (MARINE-SERVICE.md).
  function serviceBay() {
    const l=7.16, r=10.55, sill=1.43, head=2.91, back=9.21;
    panel(-half,l,core,base,5.67,plaster);
    panel(r,half,core,base,5.67,plaster);
    panel(l,r,core,base,sill,plaster);
    panel(l,r,core,head,5.67,plaster);
    panel(half,-half,end,base,5.67,plaster);
    for(const s of signs) {
      const x=s*half;
      strip(xy(x,s<0?end:core),xy(x,s<0?core:end),bottom,datum+5.67,plaster);
    }
    face(plaster,[-half,core,5.67],[half,core,5.67],[half,end,5.67],[-half,end,5.67]);
    // The floor behind the counter is not a public deck.
    face(timber,[l,core,floor],[r,core,floor],[r,back,floor],[l,back,floor]);
    face(dark,[l,core,head],[l,back,head],[r,back,head],[r,core,head]);
    strip(xy(l,core),xy(l,back),datum+floor,datum+head,shadow);
    strip(xy(r,back),xy(r,core),datum+floor,datum+head,shadow);
    panel(l,r,back,floor,head,'#634b3d');
    for(const x of [l,8.99,r]) box(x-.061,x+.061,core-.032,core+.14,sill,head,oak);
    box(l-.09,r+.09,core-.048,core+.14,head,head+.105,timber,true);
    box(l-.08,r+.08,core-.045,core+.58,sill-.086,sill,bone,true);
    box(l,r,core+.04,core+.52,floor,sill-.086,oak);
    // Back worktop, shelf and folded cloths. Keep a standing aisle
    // between the back worktop and the handoff ledge.
    box(l,r,8.58,back,floor,1.34,timber);
    box(l,r,8.51,back,1.34,1.41,shadow,true);
    box(l,r,8.88,back,2.21,2.27,oak,true);
    if(!light) for(const x of [7.65,8.19,9.88]) for(let i=0;i<3;i++) {
      const a=x+.018*i;
      box(a-.22,a+.22,8.91,9.18,2.27+i*.068,2.338+i*.068,i%2?bone:ivory);
    }
    // Covered tray and a separate open box for crockery coming back.
    const metal='#8b918b',rim='#d3d4c6';
    box(8.2,8.74,6.69,7.05,sill,sill+.032,metal);
    ring(8.47,6.87,light?8:16,[[sill+.032,.165],[1.501,.165,rim],
      [1.57,.138,metal],[1.61,.044,rim],[1.61,.018,metal],
      [1.66,.026,dark],[1.67,0,oak]]);
    box(9.18,9.77,6.69,7.13,sill,1.46,timber);
    for(const x of [9.18,9.74]) box(x,x+.03,6.69,7.13,1.46,1.64,oak);
    for(const z of [6.69,7.1]) box(9.21,9.74,z,z+.03,1.46,1.64,shadow);
  }
  serviceBay();
  box(-half-.12,half+.12,core,end+.16,5.67,5.92,oak,true);
  hip(-half-.32,half+.32,core-.28,end+.33,5.92,8.09,6.26,slate);
  box(-10.72,-9.88,6.92,7.94,5.73,12.04,plaster);
  box(-10.88,-9.72,6.82,8.05,12.04,12.36,dark,true);
  // Two modest ventilators and their louver boards on the inland roof
  // are conjectural, as is the placement of the kitchen delivery door.
  for(const z of [14.76,19.06]) {
    box(-1.31,1.31,z-1.52,z+1.52,7.83,8.95,timber);
    for(const s of signs) for(let i=0;i<(light?2:5);i++) {
      const y=8.23+i*(light ? .32 : .14);
      panel(-1.2*s,1.2*s,z-s*1.54,y,y+.065,shadow);
      strip(xy(1.33*s,z-s*1.42),xy(1.33*s,z+s*1.42),datum+y,datum+y+.065,shadow);
    }
    hip(-1.55,1.55,z-1.8,z+1.8,8.96,9.75,1.19,tile);
  }
  for(let i=1;i<=3;i++) {
    turn(i*pi/2,[0,half,0,-half][i],[0,(core+end)/2,end,(core+end)/2][i]);
    const r=i===2?half:(end-core)/2;
    panel(-r,r,-.023,.27,.65,brick);
    panel(-r,r,-.023,3.35,3.54,oak);
    for(let j=0;j<7;j++) {
      const x=r*(2*j-6)/7;
      if(i===2&&j===3) {
        box(x-1.46,x+1.46,-.14,0,base,3.19,oak);
        pane(x,-.14,0,2.51,2.94,2,true);
        box(x-1.66,x+1.66,-.44,0,3.13,3.29,shadow,true);
      } else pane(x,0,1.01,1.6,1.97,2);
      pane(x,0,3.88,1.6,1.22,2);
      if(!light) {
        panel(x-.99,x+.99,-.048,3.11,3.23,shadow);
        panel(x-.99,x+.99,-.048,5.24,5.35,shadow);
        panel(x-r/7,x-r/7+.12,-.08,.65,5.67,timber);
      }
    }
  }

  // Rand McNally, p.167. Open the shutters facing the lagoon so the
  // stair opposite the south entrance and the upper balcony read from
  // the terrace. A timber gate keeps the same limit of public travel.
  function diningRoom() {
    turn(pi/2);
    box(-core,core,-core,core,base,floor,timber);
    box(-core,core,-core,core,eave,8.49,brick,true);
    const jamb=1.99, landing=3.91, stairWidth=1.44;
    panel(-core,-jamb,-core,floor,eave,brick);
    panel(jamb,core,-core,floor,eave,brick);
    for(const s of signs) {
      const x=s*jamb;
      box(x-.13,x+.13,-core-.17,-core+.25,floor,eave,oak);
      box(x-.19,x+.19,-core-.23,-core+.28,floor,.86,shadow);
      box(x-.19,x+.19,-core-.23,-core+.28,5.22,5.38,bone,true);
      strut(x,5.24,x-s*.74,5.71,-core-.11,.085,timber);
      rail(Math.min(x,0),Math.max(x,0),-core,floor,false);
    }
    box(-jamb,jamb,-core-.23,-core+.19,5.69,eave,oak,true);
    box(-.06,.06,-core-.069,-core+.069,floor,1.44,oak);
    box(-.16,.16,-core-.1,-core-.06,1.21,1.32,gold);
    if(!light) for(let j=1;j<46;j++) {
      const z=core*(2*j/46-1);
      face(oak,[-core,z,floor+.009],[core,z,floor+.009],
        [core,z+.009,floor+.009],[-core,z+.009,floor+.009]);
    }
    for(let i=1;i<=3;i++) {
      turn((1+i)*pi/2);
      panel(-core,core,-core,floor,eave,brick);
      panel(core,-core,-core,floor,eave,plaster);
      panel(core,-core,-core+.02,floor,1.4,timber);
      for(const u of [-4.5,-2.25,0,2.25,4.5]) {
        box(u-.072,u+.072,-core,-core+.14,floor,eave,oak);
        panel(u+.71,u-.71,-core+.16,3.97,5.45,dark);
        if(!light) {
          panel(u+.63,u-.63,-core+.18,4.06,5.35,'#61767a');
          panel(u+.029,u-.029,-core+.19,4.06,5.35,timber);
          panel(u+.63,u-.63,-core+.19,4.87,4.93,timber);
        }
      }
    }
    turn(pi/2);
    box(-core,core,landing,core,upper-.22,upper,timber,true);
    for(const s of signs) {
      const u=2.96*s;
      box(Math.min(s*core,u),Math.max(s*core,u),-core,landing,upper-.22,upper,timber,true);
      rail(Math.min(u,s*stairWidth),Math.max(u,s*stairWidth),landing,upper,true);
      for(let i=0;i<5;i++) {
        const z=landing-i*(landing+core)/5;
        box(u-.089,u+.089,z-.089,z+.089,floor,eave,oak);
        const next=z-(landing+core)/5;
        strip(xy(u,z),xy(u,next),datum+upper+.79,datum+upper+.9,timber);
        strip(xy(u,next),xy(u,z),datum+upper+.79,datum+upper+.9,timber);
      }
    }
    const rise=(upper-floor)/17, tread=.292, foot=landing-17*tread;
    for(let j=0;j<17;j++) {
      const z=foot+j*tread, y=floor+(j+1)*rise;
      box(-stairWidth,stairWidth,z,z+tread,floor,y,oak);
      panel(-stairWidth,stairWidth,z-.012,y-.045,y,bone);
      if(j%2===0) for(const s of signs) {
        const x=s*stairWidth;
        box(x-.055,x+.055,z-.05,z+.05,y-.14,y+.84,shadow);
      }
    }
    for(const s of signs) {
      const x=s*stairWidth;
      const a=[x,foot,floor+.89], b=[x,landing,upper+.89];
      const c=[x,landing,upper+1.02], d=[x,foot,floor+1.02];
      face(oak,a,b,c,d); face(oak,d,c,b,a);
      box(x-.095,x+.095,foot-.11,foot+.11,floor,1.56,timber);
      ring(x,foot,6,[[1.56,.067],[1.68,.133,gold],[1.81,0,gold]]);
    }
  }
  diningRoom();
  // Plate 52 shows pointed brackets against the pale tower faces,
  // with a deeper, banded block at the corner. The spacing and the
  // stepped profile below the fascia are estimates.
  const profile=[[8.1,-2.16],[8.18,-2.3,oak],[8.28,-2.28,shadow],
    [8.53,-2.39,oak],[8.61,-2.45,shadow],[8.83,-2.415,dark]];
  function bracket(x) {
    const l=x-.092,r=x+.092;
    const top=light?8.77:8.83;
    face(dark,[l,-2.415,top],[r,-2.415,top],[x,-2.415,9.13]);
    if(light) {
      face(oak,[l,-2.16,8.1],[r,-2.16,8.1],[r,-2.415,top],[l,-2.415,top]);
      return;
    }
    for(let i=1;i<profile.length;i++) {
      const [a,f]=profile[i-1],[b,t,tint]=profile[i];
      face(tint,[l,f,a],[r,f,a],[r,t,b],[l,t,b]);
      // Omit the hidden back and close the tapered foot with triangles.
      face(oak,[r,f,a],[r,-2.16,b],[r,t,b]);
      face(oak,[l,f,a],[l,t,b],[l,-2.16,b]);
      if(i>1) {
        face(oak,[r,f,a],[r,-2.16,a],[r,-2.16,b]);
        face(oak,[l,f,a],[l,-2.16,b],[l,-2.16,a]);
      }
    }
  }

  // The four square towers share a three-storey central block.
  turn();
  box(-core-.12,core+.12,-core-.12,core+.12,8.48,8.66,timber);
  hip(-5.98,5.98,-6.1,6.1,8.65,11.91,3.07,slate);
  const tower=4.48;
  for(const x of signs) for(const z of signs) {
    const u=x*tower,v=z*tower;
    ring(u,v,4,[[8.47,2.16],[8.72,2.39,oak],[8.88,2.39,timber],
      [10.27,2.39,plaster],[10.42,2.43,dark]]);
    spire(u,v,4,10.42,2.81,18.75,slate);
    const a=x*core,b=z*core,r=.124;
    face(oak,[a-r,b-r,8.04],[a-r,b+r,8.04],[a+r,b+r,8.04],[a+r,b-r,8.04]);
    ring(a,b,4,light
      ? [[8.04,r],[8.67,.29,oak],[8.83,.22,dark]]
      : [[8.04,r],[8.16,.182,oak],[8.23,.155,shadow],[8.55,.26,oak],
        [8.61,.29,shadow],[8.83,.22,dark]]);
    for(const s of signs) {
      turn(s===1?(x>0?pi/2:-pi/2):(z>0?pi:0),u,v);
      for(let i=-1;i<=1;i++) {
        const x=i*1.34;
        panel(x-.35,x+.35,-2.42,9.69,10.36,oak);
        panel(x-.269,x+.269,-2.45,9.76,10.33,bone);
      }
      for(let k=-4;k<=4;k++) bracket(k*.44);
    }
    turn();
  }
  for(let i=0;i<4;i++) {
    turn(i*pi/2);
    const y=-core;
    for(const u of [-5.63,-3.27,3.27,5.63]) {
      pane(u,y,1.33,1.32,1.62,2);
      pane(u,y,4.02,1.32,1.38);
      pane(u,y,6.91,1.17,1.01,2);
    }
    if(i===0) {
      pane(0,y,floor,2.35,2.54,2,true);
      box(-1.45,1.45,y-.39,y,3.05,3.19,plaster,true);
      for(const s of signs) {
        const x=s*1.29;
        box(x-.072,x+.072,y-.18,y,floor,3.05,timber);
        box(x-.105,x+.105,y-.23,y,2.61,2.76,shadow,true);
        strut(x,2.68,.88*s,3.07,y-.15,.055,timber);
        if(!light) {
          box(s*.125-.029,s*.125+.029,y-.149,y-.04,1.36,1.58,gold);
          panel(.56*s-.47,.56*s+.47,y-.07,floor+.044,floor+.168,shadow);
        }
      }
    } else if(i!==1) pane(0,y,1.25,2.26,1.79,3);
    if(i!==1) pane(0,y,4.02,2.26,1.38,3);
    panel(-core,core,y-.023,6.33,6.46,shadow);
  }
  turn();
  // The finials of the rear pair appear behind the nearer pair in the
  // view from the Woman's Building. Only one flag is visible above them.
  ring(1.81,4.16,5,[[10,.054],[17.65,.054,oak],[17.76,.115,gold],[17.92,0,gold]]);
  const [east,north]=xy(1.81,4.16);
  roofFlag(vertex,[east,north],[east,north+2.66],datum+17.58,1.37,light,
    {colors:['#ac352c','#fff3dd'],bands:13,canton:'#2f4267',stars:true});

  function strut(x,y,u,h,z,w,col) {
    const len=Math.hypot(u-x,h-y), c=(h-y)*w/len,s=(x-u)*w/len;
    const a=[x+c,z,y+s],b=[u+c,z,h+s],q=[u-c,z,h-s],p=[x-c,z,y-s];
    face(col,a,b,q,p);
    if(!light) face(col,p,q,b,a);
  }
  function rail(l,r,z,y,upperLevel) {
    function board(l,r,y,h,tint) {
      panel(l,r,z,y,h,tint); panel(r,l,z,y,h,tint);
    }
    board(l,r,y,y+.096,oak);
    board(l,r,y+.79,y+.9,upperLevel?oak:bone);
    if(upperLevel) {
      strut(l,y+.1,r,y+.8,z,.047,timber);
      strut(l,y+.8,r,y+.1,z-.027,.047,timber);
      // Small diamonds and occasional upright infill in the upper
      // gallery rail, best seen against the dark openings in plate 52.
      const mid=(l+r)/2;
      if(Math.abs(l-r)>1.18) box(mid-.03,mid+.03,z-.044,z+.026,y+.096,y+.79,oak);
      const t=z-.057;
      face(shadow,[mid-.118,t,y+.45],[mid,t,y+.302],[mid+.118,t,y+.45],[mid,t,y+.598]);
      if(!light) {
        const low=Math.min(l,r),high=Math.max(l,r);
        box(low,high,z-.076,z+.048,y+.9,y+.939,shadow,true);
      }
    } else {
      const count=Math.max(1,Math.round((r-l)/(light ? .32 : .167)));
      for(let i=0;i<count;i++) {
        const x=l+(r-l)*(i+.5)/count;
        if(light) board(x-.034,x+.034,y+.096,y+.79,bone);
        else {
          // Turned spindle shoulders, beneath the continuous handrail.
          board(x-.022,x+.022,y+.096,y+.79,bone);
          for(const s of signs) {
            const tint=s<0 ? shadow : bone;
            const a=[x+s*.021,z-.015,y+.28],b=[x+s*.049,z-.015,y+.495];
            const c=[x+s*.021,z-.015,y+.68];
            if(s>0) face(tint,a,b,c);
            else face(tint,c,b,a);
          }
        }
      }
    }
  }
  function pier(x,z,arcade=false) {
    box(x-.076,x+.076,z-.076,z+.076,floor,eave,timber);
    if(!light) box(x-.124,x+.124,z-.124,z+.124,floor,floor+.22,shadow);
    // The open return in plate 52 has curved knees below the balcony
    // and straight diagonal braces under the roof. Keep the steps clear.
    if(!light||arcade) for(const s of signs) {
      strut(x,eave-.8,x+s*.44,eave-.16,z,.066,oak);
      if(arcade) {
        // A quarter ellipse from the post into the underside of the beam.
        const point=(t,r)=>[x+s*(.49-r*Math.cos(t)),z,upper-.92+r*1.5*Math.sin(t)];
        const count=light?2:4;
        for(let i=0;i<count;i++) {
          const a=pi*i/(2*count),b=pi*(i+1)/(2*count);
          const p=point(a,.45),q=point(a,.53),r=point(b,.53),t=point(b,.45);
          if(s>0||!light) face(oak,p,t,r,q);
          if(s<0||!light) face(oak,q,r,t,p);
        }
      } else strut(x,upper-.8,x+s*.44,upper-.21,z,.066,oak);
    }
    wall([x-.09,z],[x+.09,z]);
  }
  function gatheredShade(w,z,y) {
    // One of the lower turret shades has been gathered back to the
    // posts. Follow the photograph's short valance and diagonal folds.
    for(let i=0;i<11;i++) {
      const l=w*(2*i/11-1),r=l+2*w/11;
      const color=i%2 ? stripe : ivory;
      face(color,[l,z-.18,y-.083],[r,z-.18,y-.083],[r,z,y],[l,z,y]);
      face(color,[l,z-.18,y-.083],[(l+r)/2,z-.18,y-.19],[r,z-.18,y-.083]);
    }
    for(const s of signs) for(let i=0;i<7;i++) {
      const row=k=>{
        const t=k/7, out=.16*Math.sin(t*pi);
        return [[s*(w-.035-out),z-.11-.047*t,y-.84+.74*t],
                [s*(w+.042),z-.165,y-.89+.74*t]];
      };
      const [a,b]=row(i),[c,d]=row(i+1);
      const tint=i%2?stripe:bone;
      if(s>0) face(tint,a,b,d,c);
      else face(tint,b,a,c,d);
    }
  }
  function awning(l,r,z,y,recess=0) {
    const width=r-l, n=Math.ceil(width/(light ? .33 : .093));
    const front=z-.88;
    for(let i=0;i<n;i++) {
      const p=(j,h)=>[l+width*j/n+h*(2*j/n-1)*recess,h?front:z,y-.61*h];
      const a=p(i,1), b=p(i+1,1), c=p(i+1,0), d=p(i,0);
      const tint=i%2?stripe:ivory;
      face(tint,a,b,c,d);
      const drop=[(a[0]+b[0])/2,front,y-.72];
      face(tint,a,drop,b);
      if(!light) face(tint,b,drop,a);
    }
    face(bone,[l,z,y],[r,z,y],[r+recess,front,y-.61],[l-recess,front,y-.61]);
  }
  // Faceted openwork below a pointed, vertically striped drum. The
  // framing on the underside follows the same radial bays as the shades.
  function turret(x,z,angle,side) {
    const n=light?10:16, r=1.89;
    turn(0,x,z);
    ring(0,0,n,[[eave-.18,1.87],[eave,1.91,oak],[7.36,1.91,plaster],[7.49,2.03,oak]]);
    spire(0,0,n,7.49,2.31,13.13,tile);
    const w=r*Math.tan(pi/n);
    for(let i=0;i<n;i++) {
      turn(2*pi*i/n,x,z);
      const count=light?1:2;
      for(let k=0;k<count;k++) {
        const l=w*(2*k/count-1), h=l+2*w/count;
        panel(l,l+.069,-1.94,eave,7.38,oak);
        face(timber,[l,-1.94,eave],[(l+h)/2,-1.94,eave],[l,-1.94,eave+.19]);
        face(timber,[(l+h)/2,-1.94,eave],[h,-1.94,eave],[h,-1.94,eave+.19]);
      }
    }
    const halfAngle=pi/6, span=r*Math.tan(halfAngle/2);
    const first=side<0?-6:0, last=first+6;
    for(let j=first;j<last;j++) {
      turn(angle+halfAngle*(j+.5),x,z);
      const v=-r;
      pier(-span,v);
      if(j===last-1) pier(span,v);
      rail(-span,span,v,upper,true);
      panel(-span,span,v,upper-.23,upper,timber);
      panel(-span,span,v,eave-.17,eave,oak);
      face(timber,[-span,v,upper],[span,v,upper],[0,0,upper]);
      face(oak,[span,v,upper-.23],[-span,v,upper-.23],[0,0,upper-.23]);
      face(oak,[span,v,eave-.17],[-span,v,eave-.17],[0,0,eave-.17]);
      const nearLagoon=angle===pi/2&&side<0;
      if(Math.abs(j+.5)<(angle===0||nearLagoon?2:1.1)) {
        awning(-span,span,v-.06,eave-.2,.235);
        if(nearLagoon && j===-1) gatheredShade(span,v-.06,upper-.19);
        else awning(-span,span,v-.06,upper-.19,.235);
      }
    }
  }
  // The gallery on the bridge face is shaded across both levels. Its
  // longer return toward Fisheries has an open bay above the steps.
  const bay=4.63, outer=8.99;
  for(let m=0;m<2;m++) {
    const angle=m*pi/2, z=m?-half:-11;
    turn(angle);
    box(-bay,bay,z,-core,upper-.23,upper,timber,true);
    box(-bay,bay,z,-core,eave-.17,eave,oak,true);
    const ridge=-core+.1;
    face(tile,[-bay,z,eave],[bay,z,eave],[bay,ridge,7.45],[-bay,ridge,7.45]);
    for(const s of signs) {
      const left=[s*bay,z,eave], right=[s*bay,ridge,eave], top=[s*bay,ridge,7.45];
      if(s>0) face(oak,left,right,top); else face(oak,right,left,top);
    }
    if(!light) for(let j=1;j<12;j++) {
      const z0=z+(ridge-z)*j/12,y=eave+(7.45-eave)*j/12+.017;
      face(flashing,[-bay,z0,y],[bay,z0,y],[bay,z0+.042,y+.015],[-bay,z0+.042,y+.015]);
    }
    if(!m) {
      // The tall middle dormer is visible between the turrets in plate 46.
      const a=[-2.3,z-.04,eave],b=[2.3,z-.04,eave],top=[0,-5.59,12.98];
      face(tile,a,b,top);
      face(slate,b,[2.3,-5,8.12],top);
      face(slate,[-2.3,-5,8.12],a,top);
      face(slate,[2.3,-5,8.12],[-2.3,-5,8.12],top);
      finial(0,-5.59,12.93);
    }
    const opening=bay-1.9;
    for(const s of signs) {
      const l=s<0?-core:entry, r=s<0?-entry:core;
      rail(l,r,z+.076,floor,false);
      const left=Math.min(s*opening,s*bay), right=Math.max(s*opening,s*bay);
      if(m) {
        const middle=(left+right)/2;
        pier(middle,z+.1,true);
        rail(left,middle,z+.067,upper,true);
        rail(middle,right,z+.067,upper,true);
      } else {
        rail(left,right,z+.067,upper,true);
        awning(left,right,z-.03,eave-.2);
        awning(left,right,z-.03,upper-.19);
      }
      for(let j=1;j<4;j++) {
        const x=l+(r-l)*j/4;
        if(!light) box(x-.042,x+.042,z+.02,z+.13,floor,floor+.98,oak);
      }
      pier(entry*s,z+.1,m===1);
      pier(opening*s,z+.1,m===1);
    }
    for(const [l,r] of [[-opening,-entry],[-entry,0],[0,entry],[entry,opening]]) {
      rail(l,r,z+.076,upper,true);
    }
    box(-.079,.079,z+.02,z+.18,upper,eave,oak);
    if(m) {
      for(const s of signs) strut(0,eave-.8,s*.44,eave-.16,z+.1,.066,oak);
      // The straight return has small suspended fittings between the
      // braces on both levels. No light or operating state is assumed.
      const side=(opening+entry)/2;
      // The post splits the upper opening into two bays.
      for(const [height,drop,centres] of [[upper-.23,.435,[0]],[eave-.17,.376,[-entry/2,entry/2]]]) {
        for(const x of [-side,...centres,side]) {
          const y=height-drop;
          ring(x,z+.17,light?4:6,[[y,.032],[y+.063,.076,bone],
            [y+.134,.056,ivory],[y+.18,.014,dark],[height,.014,oak]]);
        }
      }
    } else {
      awning(-opening,opening,z-.03,eave-.2);
      awning(-opening,opening,z-.03,upper-.19);
    }
    for(const s of signs) {
      const x=m?outer:s*bay, v=m?s*bay:-outer;
      turret(x,v,angle,s);
    }
  }
  turn();
  box(-half,-core,-core,core,upper-.23,upper,timber,true);
  box(-half,-core,-core,core,eave-.19,eave,oak,true);
  hip(-half-.16,-core,-core,core,eave,7.57,2.29,tile);
  // The service-side return is square and meets the chimney wall.
  for(let i=0;i<3;i++) {
    const x=-half+(half-core)*i/3;
    rail(x,x+(half-core)/3,-core,upper,true);
    if(i!==0) pier(x,-core);
  }
  // Close the ends of the veranda and join the timber handrails around
  // the open-air dining tables at the lagoon corners.
  for(const angle of [0,pi/2,-pi/2]) {
    turn(angle);
    const z=angle?-half:-11;
    for(const s of signs) {
      if(angle*s>0) continue;
      const a=s<0?(angle?-11:-half):core,r=s<0?-core:(angle?11:half);
      for(let j=0;j<3;j++) {
        const u=a+(r-a)*j/3;
        box(u-.058,u+.058,z,z+.12,floor,floor+.94,timber);
        rail(u,u+(r-a)/3,z+.06,floor,false);
      }
    }
    if(angle<0) for(let i=0;i<8;i++) {
      const x=-core+i*core/4;
      pier(x,z+.1);
      rail(x,x+core/4,z+.1,floor,false);
      rail(x,x+core/4,z+.1,upper,true);
    }
  }
  turn();

  // Tables, back rails and bentwood seats remain clear of both doors.
  // Their positions are estimates beneath the photographed sunshades.
  function setting(x,z,angle,{shade=false,inside=false}={}) {
    turn(0,x,z);
    const n=light?7:12;
    ring(0,0,n,[[floor,.23],[.56,.23,oak],[.65,.067,timber],[1.09,.067,oak],
      [1.14,.49,oak],[1.23,.51,bone],[1.23,0,ivory]]);
    for(const s of signs) {
      turn(angle+s*pi/2,x,z);
      ring(0,-.79,light?5:8,[[.89,.214],[.948,.214,oak],[.948,0,timber]]);
      for(const side of signs) {
        const u=.158*side;
        box(u-.021,u+.021,-.993,-.951,floor,1.39,oak);
        box(u-.021,u+.021,-.673,-.631,floor,.91,oak);
      }
      box(-.192,.192,-1.015,-.964,1.29,1.39,timber);
      if(!light) for(let k=-1;k<=1;k++) panel(k*.071-.014,k*.071+.014,-.982,.947,1.31,oak);
      if(!inside) wall([-.22,-1],[.22,-1],[.22,-.56],[-.22,-.56],[-.22,-1]);
    }
    turn(0,x,z);
    if(!inside) wall([-.46,-.29],[0,-.52],[.46,-.29],[.46,.29],[0,.52],[-.46,.29],[-.46,-.29]);
    if(!shade) return;
    // The lagoon corner in plate 52 has a canvas peak over the rail,
    // with a low scalloped valance and stripes meeting at the hips.
    if(x>0) {
      const width=1.83, count=light?12:44, apex=4.1;
      const hem=k=>[width*(2*k/count-1),-width,2.84-.21*Math.sin(pi*k/count)];
      const sag=([u,v,h])=>[u/2,v/2,(h+apex)/2-.1];
      for(let i=0;i<4;i++) {
        turn(i*pi/2,x,z);
        const post=width-.056;
        // Plate 52: the scallops sag between slim corner posts.
        // At the corner the pale rail rises into a capped square pier.
        box(post-.043,post+.043,-post-.043,-post+.043,floor,2.88,bone);
        box(post-.08,post+.08,-post-.08,-post+.08,floor,1.55,ivory);
        box(post-.094,post+.094,-post-.094,-post+.094,1.55,1.61,bone,true);
        ring(post,-post,4,[[1.61,.084],[1.705,.045,ivory]]);
        wall([post-.05,-post],[post+.05,-post]);
        for(let j=0;j<count;j++) {
          const a=hem(j), b=hem(j+1), tip=[0,0,apex];
          const tint=j%2?ivory:stripe;
          const drop=[(a[0]+b[0])/2,-width,(a[2]+b[2])/2-.105];
          const c=sag(b),d=sag(a);
          face(tint,a,b,c,d);
          face(tint,d,c,b,a);
          face(tint,d,c,tip);
          face(tint,c,d,tip);
          face(tint,a,drop,b);
          face(tint,b,drop,a);
        }
      }
      ring(0,0,6,[[apex-.05,.039],[apex+.05,.044,oak],[apex+.11,0,bone]]);
      return;
    }
    ring(0,0,6,[[1.23,.033],[3.68,.033,oak],[3.85,0,gold]]);
    // Wide scallops hang at the parasol ribs, each with narrower
    // alternating stripes. The hem drops between the ribs.
    const ribs=light?8:12, bands=light?3:7, panels=ribs*bands;
    for(let i=0;i<panels;i++) {
      const p=(j,y,r)=>[r*Math.sin(j*2*pi/panels),-r*Math.cos(j*2*pi/panels),y];
      const hem=j=>2.92-.15*Math.sin(pi*(j%bands)/bands);
      const a=p(i,hem(i),1.71),b=p(i+1,hem(i+1),1.71);
      const top=[0,0,3.58], tint=i%2?ivory:stripe;
      face(tint,a,b,top);
      face(bone,b,a,top);
      face(tint,a,p(i+.5,(hem(i)+hem(i+1))/2-.108,1.71),b);
      if(!light && i%bands===0) {
        const dx=.013*Math.cos(i*2*pi/panels),dz=.013*Math.sin(i*2*pi/panels);
        face(oak,[a[0]+dx,a[1]+dz,a[2]-.03],[a[0]-dx,a[1]-dz,a[2]-.03],[0,0,3.53]);
      }
    }
  }
  for(const s of signs) {
    setting(s*4.53,-8.93,0);
    setting(8.87,s*4.51,pi/2);
    // These tables are visible through the south entrance, beyond the
    // collision boundary of the terrace.
    setting(2.89,s*2.27,0,{inside:true});
    for(const x of [-3.16,.24,3.64]) setting(x,s*4.68,0,{inside:true});
  }
  // The pair under the last turret is set for service. Plain settings
  // only. The guides describe fish dinners but disagree about the menu.
  turn();
  for(const s of signs) {
    const x=8.87,z=4.51+s*.292;
    ring(x,z,light?8:14,[[1.23,.086],[1.255,.132,bone],[1.268,.129,ivory],
      [1.268,.109,bone],[1.248,.084,ivory],[1.248,0,ivory]]);
    const u=x-s*.203;
    box(u-.047,u+.047,z-.09,z+.09,1.23,1.248,'#eedac5');
    if(!light) box(u-.021,u+.021,z-.092,z+.092,1.248,1.254,ivory);
  }
  setting(-8.88,-8.91,0,{shade:true});
  setting(8.96,-8.87,pi/2,{shade:true});
}
