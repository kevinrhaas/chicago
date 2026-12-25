// SPDX-License-Identifier: GPL-3.0-or-later
// Seven state houses. Elevations from Shepp, plates 413–445, checked
// against Cameron's descriptions. Local x follows the facade, z goes in.
import { lettering } from './fair-signs-1893.js';
import { pavilionShop } from './american-pavilions-1893.js';
import { turned } from './state-turned-1893.js';

const pale='#fff2d9', staff='#efdfc1', shade='#b59c7d', grey='#b9b4a5';
const slate='#535964', brown='#815441', dark='#394747', brass='#b08943';
const sides=[-1,1], pi=Math.PI;
const row=(n,w)=>Array.from({length:n},(_,i)=>w*((i+.5)/n-.5));
const box=(xy,l,r,z,d)=>[xy(l,z),xy(r,z),xy(r,d),xy(l,d)];
const oval=(xy,x,z,r,d,n)=>row(n,2*pi).map(a=>xy(x+r*Math.sin(a),z-d*Math.cos(a)));

function house(args,i) {
  const shop=pavilionShop(...args);
  const {frame,walls,base,light,loft,flag,finial}=shop;
  const front=frame(i);
  // A single set of nosings feeds the visible stair and the walker.
  // The last tread continues through the open porch to the closed door.
  function steps(f,r,n,end,h=.155) {
    const treads=[];
    for(let j=0;j<n;j++) {
      const z=.32*(j+1-n), y=(j+1)*h;
      walls(box(f.xy,-r,r,z,j===n-1?end:z+.32),base,y,shade,pale);
      treads.push([z,y]);
    }
    args[3].stair?.(f.xy,{left:-r,right:r,end,treads});
  }
  function mast(p,y,w) {
    flag(p,y,w,['#ac342e',pale],{bands:13,canton:'#29416a'});
  }
  function post(f,x,z,y,h,r,c=pale) {
    const loop=oval(f.xy,x,z,r,r,light?6:14);   // T-4576: was 5 and 8
    if(light) loft(loop,[1.12,y],[.89,h-.21,c],[1.29,h,staff]);
    else loft(loop,[1.28,y],[1.28,y+.19,staff],[1,y+.29,shade],[.81,h-.41,c],
      [1.23,h-.24,staff],[1.4,h,pale]);
  }
  function rail(t,l,r,y,z,h=.64) {
    t.panel(l,r,z,y,y+.11,pale);
    t.panel(l,r,z,y+h-.11,y+h,staff);
    for(const u of row(Math.ceil((r-l)/(light?.68:.31)),r-l)) {
      const x=(l+r)/2+u;
      t.face(pale,[x-.081,y+.08,z],[x+.081,y+.08,z],
        [x+.047,y+h-.08,z],[x-.047,y+h-.08,z]);
    }
  }
  function parapet(p,y,urns=false) {
    for(let j=0;j<p.length;j++) {
      const t=frame(j,p);
      rail(t,-t.w/2,t.w/2,y,.11);
      t.cornice(y-.31,.31);
      if(urns) {
        const x=t.w/2-.14;
        walls(box(t.xy,x-.17,x+.17,0,.36),y,y+.76,staff,pale);
        loft(oval(t.xy,x,.19,.21,.21,light?5:10),...turned(.21,light?1:2,   // T-4576
          [[.52,y+.76],[1,y+.99,shade],[.64,y+1.12,pale],[0,y+1.29,brass]],true));
      }
    }
  }
  function sash(t,x,y,h,w) {
    t.pane(x,w,y,h,'rect');
    t.panel(x-w/2,x+w/2,-.094,h-.49,h-.42,pale);
  }
  function lining(t,y,h,n,c) {
    if(light) return;
    for(let j=1;j<n;j++) {
      const d=y+j*(h-y)/n;
      t.panel(-t.w/2,t.w/2,-.024,d,d+.036,c);
    }
  }
  // Shadow under open colonnades. Convex loops only.
  function porch(loop,y,h,c,roof) {
    walls(loop,y,h,c,roof);
    for(let i=1;i<loop.length-1;i++)
      for(const p of [loop[0],loop[i+1],loop[i]]) shop.vertex(p,shop.datum+y,shade);
  }
  return {...shop,front,post,steps,rail,mast,parapet,porch,sash,lining};
}

// Put actual letter strokes on the curved frieze.
function inscription(shop,text,r,d,z,w,y,h,c) {
  lettering((color,...points)=>{
    const curve=([x,t],k)=>[(r+k)*Math.sin(x/r),t,z-(d+k)*Math.cos(x/r)];
    const p=points.map(a=>curve(a,.064));
    const {face}=shop.front;
    face(color,...p);
    if(!shop.light) for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(shade,p[j],p[i],curve(points[i],-.14),curve(points[j],-.14));
    }
  },text,0,y,0,w,h,c);
}

// North Dakota. Shepp 413 resolves the terrace, paired heights of
// columns, crossed balustrade and ornate band over the masonry courses.
function northDakota(...args) {
  const {front:f,frame,base,walls,post,steps,porch,parapet,rail,sash,lining,light}=house(args,1);
  const {xy}=f, a=f.w/2, d=frame(2).w;
  const shell=box(xy,-a,a,2.46,d);
  walls(shell,base,8.56,staff,slate);
  parapet(shell,8.56);
  for(let i=0;i<4;i++) {
    const t=frame(i,shell);
    lining(t,.54,4.16,10,shade);
    t.cornice(4.14,.47);
    const n=5;
    for(const x of row(n,t.w-.74)) {
      if(i===0&&Math.abs(x)<.1) {
        t.pane(0,1.79,.465,3.05,'door');
        t.arch(0,3.05,.89,dark);
        t.pane(0,1.38,5.16,6.78);
        continue;
      }
      sash(t,x,1.07,3.61,1.54);
      t.pane(x,1.38,5.16,6.78);
      if(!light) t.rosette(x,4.38,.2,-.25);
    }
  }
  for(const s of sides) {
    const x=s*(a+1.65)/2;
    walls(box(xy,x-(a-1.65)/2,x+(a-1.65)/2,0,2.46),base,.465,shade,staff);
    rail(f,x-(a-1.65)/2,x+(a-1.65)/2,.465,.12);
    // Staff wheat bundles on the two sides of the portal.
    for(const k of row(7,.55)) {
      const z=2.32;
      f.face(shade,[1.31*s-.055,.6,z],[1.31*s+.055,.6,z],
        [1.31*s+k+.059,2.38-Math.abs(k),z],[1.31*s+k-.059,2.38-Math.abs(k),z]);
    }
    const t=frame(s<0?3:1,shell);
    const bay=oval(t.xy,0,.24,1.66,1.11,10);
    walls(bay,.04,4.21,staff,slate);
    for(const k of [3,4,5]) {
      const u=frame(k,bay);
      u.pane(0,u.w*.84,1.11,3.21,'rect');
      rail(u,-u.w/2,u.w/2,4.21,0);
    }
  }
  steps(f,1.65,3,2.46);
  const port=box(xy,-4.41,4.41,.15,2.81);
  porch(port,4.03,4.38,staff,slate);
  porch(port,8.07,8.86,staff,slate);
  parapet(port,8.86);
  for(const x of [-3.94,-1.99,1.99,3.94]) post(f,x,.64,.465,8.11,.244);
  for(const x of row(9,7.76)) {
    rail(f,x-.42,x+.42,4.38,.29);
    if(!light) for(const s of sides)
      f.face(pale,[x-s*.37-.049,4.46,.23],[x-s*.37+.049,4.46,.23],
        [x+s*.37+.049,4.97,.23],[x+s*.37-.049,4.97,.23]);
  }
}

// Reduced statue profiles. Keep the crest and clothing distinct at
// plaza scale without inventing identifiable portraits or inscriptions.
function figure(shop,t,x,z,y,h,c) {
  const loop=oval(t.xy,x,z,h*.137,h*.117,shop.light?6:12);   // T-4576: was 5 and 7
  shop.loft(loop,[1,y],[.61,y+.46*h,c],[1,y+.74*h,c],[.35,y+.8*h,c],
    [.44,y+.835*h,c],[.57,y+.894*h,c],[.48,y+.961*h,c],[0,y+h,c]);
  for(const s of sides) {
    const p=(a,b)=>[x+s*a*h,y+b*h,z-.06*h];
    const arm=[p(.098,.73),p(.132,.76),p(.19,.56),p(.143,.53)];
    t.face(c,...arm);
    t.face(c,...arm.reverse());
    const hand=[p(.143,.53),p(.19,.56),p(.084,.43),p(.069,.46)];
    t.face(c,...hand);
    t.face(c,...hand.reverse());
  }
}

// Shepp p.415. A broad divided window below a band of short upper
// sashes, set back from the wall. The photograph resolves the mullion,
// tall transom and projecting hood better than the number of upper bays.
function ohioWing(t,base,light) {
  const finish='#eee2ca', r=t.w/2, depth=.19;
  function course(y,h,centres,w) {
    let left=-r;
    for(const x of centres) {
      const a=x-w,b=x+w;
      t.panel(left,a,0,y,h,finish);
      left=b;
      for(const u of [a,b]) {
        const [l,k]=u===a?[0,depth]:[depth,0];
        t.face(shade,[u,y,l],[u,y,k],[u,h,k],[u,h,l]);
      }
      t.face(pale,[a,y,0],[b,y,0],[b,y,depth],[a,y,depth]);
      t.face(shade,[a,h,depth],[b,h,depth],[b,h,0],[a,h,0]);
      // A dark timber rebate around each pane.
      t.panel(a,b,depth,y,h,'#382920');
      for(const u of w>1?[-.5,.5]:[0]) {
        const half=w>1?w/2:w, c=x+w*u;
        t.pane(c,2*half-.13,y+.07,h-.07,'rect',depth+.034);
      }
      if(w>1) {
        t.panel(x-.07,x+.07,.07,y,h,'#382920');
        t.panel(a,b,.06,h-.91,h-.78,'#382920');
        t.ledge(a-.21,b+.21,-.12,h,h+.22,pale);
        if(!light) t.ledge(a-.36,b+.36,-.22,h+.22,h+.31,staff);
      }
    }
    t.panel(left,r,0,y,h,finish);
  }
  t.panel(-r,r,0,base,1.36,finish);
  course(1.36,3.96,[0],1.11);
  t.panel(-r,r,0,3.96,6.22,finish);
  course(6.22,7.93,[-1.74,0,1.74],.744);
  t.panel(-r,r,0,7.93,9.23,finish);
  t.ledge(-r,r,-.14,6.11,6.22,staff);
  t.ledge(-r,r,-.15,7.93,8.08,pale);
  for(const side of sides) t.pier(side*(r-.27),.17,.87,8.85);
}

// The fanlight is behind the lintel. Keep the existing stair clear all
// the way to the threshold and place the door leaves inside the reveal.
function ohioDoor(t,light) {
  const shadow='#382920',wood='#654437',pane='#3d4548';
  const depth=.37,r=1.26;
  t.panel(-r,r,depth,.775,4.21,shadow);
  t.face(shade,[-r,4.21,0],[-r,4.21,depth],[r,4.21,depth],[r,4.21,0]);
  for(const side of sides) {
    const x=side*r,[l,k]=side<0?[0,depth]:[depth,0];
    t.face(shade,[x,.775,l],[x,.775,k],[x,4.21,k],[x,4.21,l]);
    const c=side*.59;
    t.panel(c-.576,c+.576,.33,.8,3.16,wood);
    t.panel(c-.463,c+.463,.31,1.62,3.04,pane);
    t.panel(c-.463,c+.463,.31,.91,1.51,shadow);
    if(!light) {
      t.panel(c-.404,c+.404,.293,.968,1.453,wood);
      t.ledge(.15*side-.027,.15*side+.027,.214,1.67,1.98,brass,.31);
    }
    t.pier(side*1.52,.19,.78,4.27);
    t.pane(side*2.5,1.15,.92,3.97,'rect');
  }
  t.face(staff,[-r,.775,0],[r,.775,0],[r,.775,depth],[-r,.775,depth]);
  const n=light?8:14,pt=(i,k,z)=>[1.14*k*Math.cos(i*pi/n),3.26+.8*k*Math.sin(i*pi/n),z];
  for(let i=0;i<n;i++) {
    t.face(pane,[0,3.26,.33],pt(i,1,.33),pt(i+1,1,.33));
    t.face(wood,pt(i,1,.28),pt(i,1.08,.28),pt(i+1,1.08,.28),pt(i+1,1,.28));
    if(i>0 && i%2===0) t.face(brass,[0,3.26,.306],pt(i-.085,1,.306),pt(i+.085,1,.306));
  }
  t.ledge(-r,r,.236,3.16,3.26,wood,.36);
  t.ledge(-1.89,1.89,-.31,4.21,4.43,staff);
  // The scalloped garland under the name runs across the lintel.
  if(!light) for(const x of row(5,3.7)) {
    const knot=(i,a,z)=>[x+i*.09,4.21+.16*(i/4)**2+a,z];
    for(let i=-4;i<4;i++) {
      t.face(pale,knot(i,0,-.39),knot(i+1,0,-.39),knot(i+1,.076,-.39),knot(i,.076,-.39));
      t.face(shade,knot(i,0,-.31),knot(i+1,0,-.31),knot(i+1,0,-.39),knot(i,0,-.39));
    }
  }
  t.pediment(0,2.27,4.57,1.06);
  t.relief('OHIO',0,4.69,-.36,1.36,.39);
}

// The six bronze men face out from the shaft. Plate 415 shows coat
// skirts, separate trouser legs, broad brims and three distinct poses.
// Repeat those poses on the unseen side without assigning identities.
function ohioBronzes({front:f,light},x,z) {
  const bronze='#394747',fold='#273738',edge='#59645e';
  function cast(angle,offset,y,h,pose) {
    const c=Math.cos(angle),s=Math.sin(angle);
    const map=(u,v,d)=>[x+c*u*h+s*(offset+d*h),y+v*h,z+s*u*h-c*(offset+d*h)];
    // Sections from feet to crown, in proportions of each figure.
    function profile(n,rows) {
      let ring;
      for(const [v,u,d,r,b=r,color=bronze] of rows) {
        const next=Array.from({length:n},(_,i)=>{
          const a=2*pi*i/n;
          return map(u+r*Math.sin(a),v,d+b*Math.cos(a));
        });
        if(ring) for(let i=0;i<n;i++) {
          const j=(i+1)%n;
          f.face(color,ring[i],ring[j],next[j],next[i]);
        }
        ring=next;
      }
      for(let i=1;i<n-1;i++) f.face(bronze,ring[0],ring[i],ring[i+1]);
    }
    const lady=pose===3;
    if(lady) {
      // Long folds, a gathered waist, one arm raised, one lowered.
      profile(light?6:10,[[0,-.012,0,.131,.108],[.28,.018,.018,.108,.114],
        [.54,.005,0,.096,.089],[.62,-.005,0,.069,.061,fold],
        [.72,0,.009,.098,.085],[.797,0,0,.113,.06],[.85,0,0,.04]]);
      if(!light) for(const i of row(7,2.4)) {
        const p=(r,v,a,d)=>map(r*Math.sin(i+a),v,r*Math.cos(i+a)+d);
        f.face(fold,p(.134,.01,-.04,-.014),p(.134,.01,.04,-.014),
          p(.091,.58,.035,.004),p(.091,.58,-.035,.004));
      }
    } else {
      for(const side of sides) {
        const u=.06*side,d=side===(pose===2?-1:1)?.042:0;
        const foot=[0,u,d+.031,.039,.071], knee=[.259,u,d,.047,.052];
        const hip=[.461,u*.7,0,.056,.062];
        if(light) profile(3,[foot,knee,hip]);
        else profile(5,[foot,[.058,u,d,.033,.046,fold],knee,hip]);
      }
      profile(light?4:6,[[.337,0,0,.123,.095],[.61,0,0,.092,.07,fold],
        [.783,0,0,.129,.083],[.837,0,0,.04]]);
    }
    const lean=lady?-.021:0;
    profile(light?4:6,[[.812,0,0,.042],[.866,lean,.016,.041,.054],
      [.931,lean,0,.065,.067],[.987,lean,-.014,.044,.046,fold]]);
    if(!lady && pose!==1) {
      const brim=[.93,0,0,.107,.092,fold],top=[.988,0,0,.058,.061,fold];
      if(light) profile(5,[brim,top]);
      else profile(7,[[.914,0,0,.091],brim,[.937,0,0,.061],top]);
    }
    for(const side of sides) {
      const [u,v,d]=lady?(side===1?[.259,.68,.138]:[.176,.398,.08]):
        pose===0?[.021,.465,.131]:pose===1?[.034,.612,.148]:
        side===1?[.036,.568,.127]:[.136,.401,.056];
      // Sleeves turn forward at the elbow. Raise the top of the hand
      // slightly on the two bent arms to leave a narrow cuff.
      const elbow=side*(lady?.175:.137);
      const ev=Math.max(.583,v+.022);
      const hand=[v-.03,side*u,d,.02,.024], joint=[ev,elbow,.042,.042,.051];
      const shoulder=[.761,side*.111,0,.044,.054];
      if(light) profile(3,[hand,joint,shoulder]);
      else profile(5,[hand,[v+.014,side*u,d,.031,.033,edge],joint,
        shoulder,[.793,side*.09,0,.037,.044]]);
    }
  }
  for(let i=0;i<6;i++) cast(i*pi/3,1.006,1.86,1.78,(i+1)%3);
  cast(-.29,0,5.08,2.27,3);
}

function ohio(...args) {
  const shop=house(args,7);
  const {pts,frame,front:f,light,walls,loft,base,porch,post,parapet,sash,steps}=shop;
  const {xy}=f;
  // Cut back the entrance within the east wall. Keep the traced three
  // sides of the rear court. Cameron describes eight columns in front.
  const shell=[...pts,xy(-7,0),xy(-7,4.49),xy(7,4.49),xy(7,0)];
  shop.floor(shell,9.23,slate);
  parapet(shell,9.23);
  for(let i=0;i<shell.length;i++) {
    const t=frame(i,shell), n=Math.max(1,Math.floor(t.w/3.23));
    if(i!==9) t.cornice(.58,.32);
    if(i===7 || i===11) {
      ohioWing(t,base,light);
      continue;
    }
    if(i===9) {
      t.panel(-7,7,0,base,.775,staff);
      t.panel(-7,7,0,4.21,9.23,staff);
      for(const side of sides) {
        const [l,r]=side<0?[-7,-1.26]:[1.26,7];
        t.panel(l,r,0,.775,4.21,staff);
        sash(t,side*4.72,1.35,3.39,1.39);
      }
      t.panel(-6.86,6.86,-.026,5.11,8.17,dark);
      t.ledge(-6.96,6.96,-.24,4.84,5.11,pale);
      shop.rail(t,-6.84,6.84,5.11,-.156,.82);
      ohioDoor(t,light);
      continue;
    }
    t.panel(-t.w/2,t.w/2,0,base,9.23,'#dcc59f');
    for(const x of row(n,t.w-.74)) {
      sash(t,x,1.54,3.82,1.64);
      sash(t,x,6.18,7.61,1.89);
    }
    for(const s of sides) t.pier(s*(t.w/2-.27),.17,.87,8.85);
  }
  // A covered gallery shades the assembly hall's rear windows.
  const back=frame(3);
  porch(box(back.xy,-4.74,4.74,-1.41,.1),4.44,4.75,staff,slate);
  shop.rail(back,-4.64,4.64,4.75,-1.34);
  for(const x of [-4.49,-1.95,1.95,4.49]) post(back,x,-1.26,base,4.5,.132);
  const arc=a=>[6.96*Math.sin(a),4.55-4.43*Math.cos(a)];
  const canopy=Array.from({length:15},(_,j)=>xy(...arc((j-7)*pi/14)));
  porch(canopy,8.58,9.5,staff,slate);
  parapet(canopy,9.5);
  for(const s of sides) {
    // Paired shafts and square plinths, urns above the curved rail.
    for(const a of [.535,.681,1.09,1.31]) {
      const [x,z]=arc(a*s);
      const c=.92*x,t=z+.31;
      walls(box(xy,c-.395,c+.395,t-.395,t+.395),.775,1.28,staff,pale);
      post(f,c,t,1.28,8.66,.325);
    }
    for(const a of [pi/7,3*pi/7]) {
      const [x,z]=arc(a*s);
      walls(box(xy,x-.24,x+.24,z,z+.48),9.5,10.2,staff,pale);
      const urn=oval(xy,x,z+.24,.236,.236,light?4:8);
      if(light) loft(urn,[.52,10.2],[1,10.55,shade],[.85,10.82,pale],[0,11.05,staff]);
      else loft(urn,[.52,10.2],[.45,10.31,pale],[1,10.55,shade],
        [.82,10.76,staff],[1,10.82,pale],[.48,10.91,shade],[0,11.05,staff]);
    }
    walls(box(xy,s*4.92-2.05,s*4.92+2.05,.32,4.49),base,.775,shade,pale);
    const x=s*9.3;
    const stack=box(xy,x-.49,x+.49,5.5,7.14);
    if(light) loft(stack,[1,9.1],[1,11.35,brown],[1.1,11.59,shade]);
    else loft(stack,[1,9.1],[1,10.43,brown],[1.08,10.5,brown],
      [1.08,10.6,shade],[1,10.61,brown],[1,11.18,brown],[1.1,11.26,shade],[1.1,11.59,brown]);
  }
  steps(f,2.87,5,4.49);

  // The monument is off the stair axis in plate 415.
  const x=8,z=-5.15;
  const pedestal=box(xy,x-1.62,x+1.62,z-1.62,z+1.62);
  loft(pedestal,[1,base],[1,.28,grey],[.88,.29,pale],[.88,.71,grey],
    [.73,.72,pale],[.73,1.13,grey],[.63,1.4,staff]);
  const shaft=oval(xy,x,z,.81,.81,light?8:14);
  loft(shaft,[1.55,1.31],[1.64,1.87,staff],[1,1.94,shade],[1,3.76,grey],
    [1.09,3.81,staff],[1,3.87,shade],[1,4.14,grey],[1.12,4.19,staff],
    [1.12,4.38,grey],[1.26,4.45,staff],[.88,4.68,grey],[.52,5.09,staff]);
  // Oval plaque on the lowest course below the figures.
  if(!light) {
    const edge=(i,r,k)=>[x+.152*r*Math.cos(i*pi/8),1.035+.203*r*Math.sin(i*pi/8),z+k];
    for(let i=0;i<16;i++) {
      f.face(shade,edge(i,1,-1.14),edge(i+1,1,-1.14),edge(i+1,1,-1.246),edge(i,1,-1.246));
      f.face(staff,edge(i,.81,-1.246),edge(i,1,-1.246),edge(i+1,1,-1.246),edge(i+1,.81,-1.246));
      f.face(grey,[x,1.035,z-1.267],edge(i,.81,-1.246),edge(i+1,.81,-1.246));
    }
  }
  ohioBronzes(shop,x,z);
  args[3].walkEdges?.(shop.parts[0],[...shell,shell[0]],[...pedestal,pedestal[0]]);
}

// Rhode Island. The short end porticoes have four columns each.
// Cameron puts the round front on the west. The map also has a smaller
// projection on the east, treated here as the rear entrance.
function rhodeIsland(...args) {
  const shop=house(args,1);
  const {front:f,pts,frame,walls,base,parapet,porch,post,mast,steps,lining}=shop;
  const {xy}=f, a=f.w/2-2.16, d=frame(0).w;
  const shell=[xy(-a,0),xy(-3.61,0),xy(-3.61,2.91),xy(3.61,2.91),
    xy(3.61,0),xy(a,0),xy(a,d),xy(-a,d)];
  walls(shell,base,8.11,staff,slate);
  const roof=box(xy,-f.w/2,f.w/2,0,d);
  porch(roof,7.31,8.28,staff,slate);
  parapet(roof,8.28,true);
  for(const [i,j] of [[0,7],[2,5]]) {
    const t=frame(i), u=frame(j,shell);
    steps(t,t.w/2,4,2.16);
    u.pane(0,1.73,.62,3.74,'door');
    u.arch(0,3.74,.84,dark);
    for(const x of row(4,t.w*1.14)) post(t,x,.48,.62,7.49,.297);
    for(const s of sides) for(const y of [1.23,4.91]) u.pane(s*2.46,1.21,y,y+1.68,'rect');
  }
  for(const i of [0,4,6]) {
    const t=frame(i,shell);
    lining(t,.68,7.27,16,grey);
    for(const x of row(i===6?5:1,t.w-.52))
      for(const y of [1.51,5.05]) t.pane(x,.98,y,y+1.65,'rect');
  }
  const rear=pts.slice(4);
  walls(rear,base,7.56,staff,slate);
  for(const i of [0,2]) {
    const t=frame(i,rear);
    lining(t,.57,7.13,14,grey);
    t.pane(0,1.15,1.23,3.04,'rect');
    t.pane(0,1.15,4.39,6.32,'rect');
    t.cornice(7.23,.34);
  }
  const r=frame(1,rear);
  r.pane(0,1.91,.09,3.21,'door');
  for(const x of [-2.52,-1.35,1.35,2.52]) r.pier(x,.17,.18,7.32);
  for(const x of [-1.91,0,1.91]) r.pane(x,1.04,4.39,6.32,'rect');
  r.cornice(7.23,.34);
  const arc=Array.from({length:8},(_,j)=>{
    const t=pi*(j/7-.5);
    return xy(3.57*Math.sin(t),2.95-4.01*Math.cos(t));
  });
  porch(arc,3.84,8.39,staff,slate);
  parapet(arc,8.39,true);
  const entry=frame(2,shell);
  for(const x of [-2.13,0,2.13]) {
    entry.pane(x,1.38,.62,3.03,'door');
    entry.arch(x,3.03,.69,dark);
  }
  for(let j=0;j<7;j++) {
    const t=frame(j,arc);
    t.pane(0,t.w*.56,4.77,6.62,'rect');
    post(t,-t.w*.5,.08,.62,7.39,.153);
    if(j===6) post(t,t.w*.5,.08,.62,7.39,.153);
    t.cornice(7.07,.25);
  }
  for(const s of sides) {
    const floor=[xy(s*.75,-1.11),xy(s*2.31,-.6),xy(s*3.44,.97),
      xy(s*3.61,2.91),xy(s*.75,2.91)];
    walls(s<0?floor.reverse():floor,base,.62,shade,pale);
  }
  steps(f,.76,4,2.91);
  inscription(shop,'RHODE ISLAND',3.57,4.01,2.95,4.36,7.39,.41,shade);
  mast(xy(0,1.87),8.35,3.29);
}

// South Dakota. Deeply coursed imitation stone and red polished
// arches below the iron roof. The projecting porch faces east.
function southDakota(...args) {
  const shop=house(args,3);
  const {front:f,frame,walls,loft,base,lining,porch,light,steps,post,sash}=shop;
  const {xy}=f, a=f.w/2, d=frame(0).w;
  const stone='#aaa194', iron='#615f5d', zinc='#888b89', jasper='#915648';
  const shell=[xy(-a,.64),xy(-7,.64),xy(-7,4.26),xy(7,4.26),
    xy(7,.64),xy(a,.64),xy(a,d),xy(-a,d)];
  walls(shell,base,8.91,stone,iron);
  loft(box(xy,-a-.36,a+.36,.18,d+.31),[1,8.68],[1,9.04,iron],[.32,10.54,zinc]);
  const drum=oval(xy,0,d*.48,5.46,5.46,light?8:16);
  loft(drum,[1,9.79],[1,11.48,stone],[1.11,11.73,iron],[.83,12.1,zinc],[0,12.31,zinc]);
  for(let j=0;j<drum.length;j++) {
    const t=frame(j,drum);
    t.panel(-t.w*.39,t.w*.39,-.04,10.55,11.36,dark);
  }
  for(let i=0;i<8;i++) {
    const t=frame(i,shell), n=Math.max(1,Math.floor(t.w/4.8));
    t.cornice(4.87,.21);
    t.cornice(8.42,.22);
    lining(t,0,4.92,10,staff);
    for(const x of row(n,t.w-.62)) {
      if(i===2) continue;
      for(const s of sides) {
        sash(t,x+s*.554,.89,3.14,.96);
        sash(t,x+s*.554,5.82,7.97,.96);
      }
      t.arch(x,3.23,1.21,jasper,-.081);
      t.arch(x,3.23,.91,shade,-.157);
      t.rosette(x,3.65,.37,-.19);
    }
  }
  const door=frame(2,shell);
  door.pane(0,2.51,.465,3.11,'door');
  door.arch(0,3.11,1.23,jasper);
  for(const x of [-4,0,4]) {
    if(x) sash(door,x,.9,3.43,1.47);
    sash(door,x,5.06,8.12,1.73);
  }
  steps(f,2.54,3,4.26);
  for(const s of sides) {
    const x=4.77*s;
    walls(box(xy,x-2.23,x+2.23,.31,4.26),base,.465,shade,staff);
    for(const v of [3,5.03,6.61]) post(f,s*v,1.11,.465,4.12,.196,jasper);
  }
  porch(box(xy,-7,7,.72,4.31),4,5.14,stone,slate);
  const curve=oval(xy,0,2.56,4.74,3.21,16);
  porch(curve,4.02,5.18,iron,slate);
  inscription(shop,'SOUTH DAKOTA',4.74,3.21,2.56,7.3,4.37,.43,pale);
  for(const a of [-1.32,-.56,.56,1.32])
    post(f,4.48*Math.sin(a),2.48-2.86*Math.cos(a),5.14,8.97,.18,stone);
  loft(curve,[1.16,8.84],[1.19,9.11,iron],[.29,10.22,zinc],[0,10.41,slate]);
  walls(box(xy,-.043,.043,2.51,2.59),10.29,13.64,dark,brass);
}

// Vermont. A low gateway between the two tall pedestals opens a view
// through to Rutland marble, the court fountain and a curved back hall.
function vermont(...args) {
  const shop=house(args,1);
  const {front:f,frame,base,steps,loft,porch,post,walls,light,finial}=shop;
  const {xy}=f, a=f.w/2;
  const marble='#e5e3d7', carving='#ccc7b7';
  steps(f,5.18,4,5.14);
  walls(box(xy,-7,7,5.14,14.4),base,.62,shade,marble);
  for(const s of sides) {
    const x=5.95*s, l=Math.min(x,s*a),r=Math.max(x,s*a);
    const wing=box(xy,l,r,0,14.64);
    walls(wing,base,5.26,marble,grey);
    for(let i=0;i<4;i++) {
      const t=frame(i,wing);
      t.cornice(4.82,.28);
      for(const u of row(i%2?4:1,t.w-.26)) {
        t.pane(u,1.42,1.71,3.79,'rect');
        if(!light) t.rosette(u,1.3,.22,-.09);
      }
    }
    const shaft=box(xy,x-.74,x+.74,.04,1.56);
    loft(shaft,[1.17,base],[1.17,1.94,carving],[1,2.12,staff],
      [1,7.79,marble],[1.14,8.08,carving],[1.08,8.24,pale]);
    figure(shop,f,x,.8,8.24,1.89,carving);
    post(f,s*3.89,1.17,.62,4.42,.19,marble);
    post(f,s*1.26,1.17,.62,4.42,.19,marble);
  }
  porch(box(xy,-5.5,5.5,.47,2.24),4.23,5.39,carving,grey);
  f.ledge(-5.44,5.44,.24,5.14,5.4,pale,2.24);

  const hall=oval(xy,0,15.78,7.12,6.42,light?12:20);
  loft(hall,[1,base],[1,6.71,marble],[1.04,6.96,staff],[.42,7.67,slate]);
  for(let i=0;i<hall.length;i++) {
    const t=frame(i,hall);
    t.pane(0,1.04,1.87,4.32,'rect');
  }
  const rear=box(xy,-4.27,4.27,8.58,13.67);
  const t=frame(0,rear);
  walls(rear,.61,7.07,marble,slate);
  t.pane(0,2.84,.62,4.45,'door');
  t.arch(0,4.64,2.1,dark);
  t.pediment(0,4.32,7.05,1.78);
  for(const x of [-3.1,-1.81,1.81,3.1]) {
    const p=box(xy,x-.39,x+.39,7.46,8.43);
    walls(p,.62,1.56,carving,pale);
    figure(shop,f,x,7.91,1.56,2.93,marble);
  }
  porch(box(xy,-4,4,7.33,8.68),4.37,4.61,pale,grey);
  const z=6.2;
  loft(oval(xy,0,z,1.06,1.06,light?8:14),[1,.62],[.92,1.15,carving],
    [1.09,1.26,marble],[.86,1.27,'#77a2a8']);
  loft(oval(xy,0,z,.34,.34,8),[1,1.27],[.45,1.86,marble],[1.32,2.06,pale]);
  finial(xy(0,z),2.06,.17);
}

// West Virginia. White weatherboards, deep return verandas, a small
// upper loggia and the gate with state arms resolve in Shepp 443.
function westVirginia(...args) {
  const shop=house(args,0);
  const {front:f,frame,base,steps,loft,porch,post,walls,light,parapet,rail,lining,sash,mast}=shop;
  const {xy}=f, d=frame(1).w;
  const paint='#f3e9d2';
  const core=box(xy,-10.69,10.69,3.84,d-.81);
  walls(core,base,8.53,paint,slate);
  loft(core,[1.04,8.36],[1.05,8.64,staff],[.73,10.72,slate]);
  for(let i=0;i<4;i++) {
    const t=frame(i,core);
    lining(t,.83,8.41,24,grey);
    t.cornice(8.23,.23);
    for(const x of row(i%2?4:7,t.w-1.28)) {
      if(i===0&&Math.abs(x)<6) continue;
      sash(t,x,1.27,3.68,1.49);
      sash(t,x,5.1,7.7,1.49);
    }
  }
  const hall=box(xy,-5.81,5.81,2.73,11.6);
  walls(hall,base,9.36,paint);
  loft(hall,[1.09,9.28],[1.1,9.57,pale],[.56,12.13,slate]);
  parapet(hall.map(([e,n])=>{
    const [x,z]=xy(0,7.16);
    return [x+.56*(e-x),z+.56*(n-z)];
  }),12.13);
  mast(xy(0,7.16),12.12,3.8);
  steps(f,2.39,5,2.73);
  const t=frame(0,hall);
  t.pane(0,2.32,.775,3.06,'door');
  t.arch(0,3.06,1.13,dark);
  t.pediment(0,4.13,9.48,1.69);
  t.relief('WEST VIRGINIA',0,9.59,-.39,4.09,.36);
  t.rosette(0,10.46,.38,-.4);
  t.ledge(-2.69,2.69,-.36,4.29,4.59,staff);
  rail(t,-2.67,2.67,4.59,-.4,.71);
  t.panel(-2.32,2.32,-.066,5.28,8.59,dark);
  for(const x of row(4,5.78)) post(t,x,-.18,5.17,8.77,.124);
  for(const s of sides) {
    t.pier(s*1.57,.17,.79,4.36);
    t.pier(s*5.46,.18,.76,9.16);
    for(const y of [1.67,5.78]) sash(t,s*4.03,y,y+2.02,1.62);
    const x=s*9.3;
    walls(box(xy,s<0?-10.3:2.39,s<0?-2.39:10.3,0,3.84),base,.775,grey,staff);
    rail(f,s<0?-10.3:2.39,s<0?-2.39:10.3,.775,.07);
    const wing=oval(xy,x,8.29,5.49,8.21,light?10:16);
    walls(wing,base,.77,grey,staff);
    porch(wing,4.18,4.55,staff,slate);
    for(let j=0;j<wing.length;j++) {
      const u=frame(j,wing);
      if(j%2===0) post(u,-u.w/2,.22,.77,4.3,.14);
      rail(u,-u.w/2,u.w/2,.77,.05);
      rail(u,-u.w/2,u.w/2,4.55,.05);
    }
    loft(box(xy,x-.36,x+.36,9.31,10.51),[1,8.83],[1,11.61,brown],[1.13,11.79,shade]);
  }
}

// Wisconsin. Cameron specifies identical entrances on the east and
// west. Projected bays, twin turrets and the inset loggia follow p.445.
function wisconsin(...args) {
  const {front:f,frame,base,light,walls,loft,porch,post,steps,sash,rail,mast,finial,lining}=house(args,0);
  const brick='#984f3b', rock='#916951', shingles='#654e42', roof='#554f4a';
  const {xy}=f, a=f.w/2, d=frame(1).w;
  const core=box(xy,-a,a,2.91,d-2.91);
  walls(core,base,4.28,brick);
  walls(core,4.28,8.12,shingles);
  mast(xy(0,d/2),13.66,3.46);
  for(const i of [0,2]) {
    const t=frame(i), u=frame(i,core);
    const p=t.xy;
    t.face(roof,[-a,8.01,2.49],[a,8.01,2.49],[a,13.92,d/2],[-a,13.92,d/2]);
    const g=frame(i+1,core), r=g.w/2;
    g.face(shingles,[-r-.42,8.01,0],[r+.42,8.01,0],[0,13.92,0]);
    for(const x of row(6,g.w-1.64)) {
      sash(g,x,1.54,3.72,.95);
      sash(g,x,5.05,7.18,.95);
      if(Math.abs(x)<2.61) g.pane(x,.96,8.48,10,'rect');
    }
    const peak=box(p,-3.16,3.16,2.29,7.83);
    loft(peak,[1,7.21],[1,10.32,shingles],[.03,14.14,roof]);
    const loggia=frame(0,peak);
    loggia.pediment(0,1.96,10.35,2.37);
    loggia.rosette(0,11.13,.5,-.41);
    loggia.panel(-3.11,3.11,-.05,8.33,10.18,dark);
    for(const x of row(5,6.47)) loggia.pier(x,.084,8.27,10.29);
    rail(loggia,-3.04,3.04,8.29,-.25);
    u.pane(0,2.74,.62,3.56,'door');
    u.panel(-2.64,2.64,-.085,5.13,7.21,staff);
    u.rosette(0,6.18,.93,-.16);
    u.cornice(7.81,.26);
    for(const s of sides) {
      for(const x of [5.13,12.8,15.21]) {
        sash(u,x*s,1.41,3.63,1.29);
        sash(u,x*s,5.31,7.46,1.29);
      }
      const x=s*3.52, loop=oval(p,x,2.81,.997,.997,light?6:10);
      loft(loop,[1,3.56],[1,7.58,shingles],[1.14,7.8,staff],
        [1,8.09,rock],[1,11.78,shingles],[1.09,12.02,pale],[0,14.4,roof]);
      finial(p(x,2.81),14.3,.14);
      for(let j=0;j<loop.length;j++) {
        const v=frame(j,loop);
        if(j<loop.length*.2||j>loop.length*.8) continue;
        v.pane(0,v.w*.57,10.76,11.67,'rect');
        v.pane(0,v.w*.54,6,7.26,'rect');
      }
      const wing=oval(p,s*9.32,2.82,2.31,1.28,8);
      loft(wing,[1,3.71],[1,7.51,shingles],[1.04,7.79,staff],
        [.96,8,shingles],[.96,10.12,shingles],[1.1,10.31,staff],[0,11.7,roof]);
      for(const j of [2,3,4]) {
        const v=frame(j,wing);
        v.pane(0,v.w*.75,5.71,7.13,'rect');
        v.pane(0,v.w*.75,8.37,9.88,'rect');
      }
      const plinth=box(p,s<0?-a:3.02,s<0?-3.02:a,0,2.91);
      walls(plinth,base,1.39,rock,shade);
      lining(frame(0,plinth),0,1.37,6,grey);
      for(const k of [3.63,a-.43]) {
        const v=s*k;
        const pier=box(p,v-.4,v+.4,.03,.89);
        walls(pier,1.38,3.94,rock);
        lining(frame(0,pier),1.4,3.92,10,grey);
      }
      for(const k of [4.61,9.35,14.76]) post(t,k*s,.44,1.38,3.93,.147);
      if(i===0) walls(box(p,s*7-.67,s*7+.67,d/2-1.11,d/2+.14),12.21,15.22,brick,rock);
    }
    steps(t,3.02,4,2.91);
    porch(box(p,-a,a,-.19,2.94),3.81,4.07,staff,slate);
    t.face(roof,[-a,4.07,-.2],[a,4.07,-.2],[a,5.11,2.91],[-a,5.11,2.91]);
    for(const x of [-a,a]) t.face(rock,[x,4.07,-.2],[x,4.07,2.91],[x,5.11,2.91]);
    t.pediment(0,4.19,4.26,1.97);
    t.panel(-3.01,3.01,-.39,3.81,4.12,pale);
    t.relief('WISCONSIN',0,3.84,-.44,4.12,.24);
  }
}

export const stateHousesSix = [
  ['state_north_dakota',northDakota],
  ['state_ohio',ohio],
  ['state_rhode_island',rhodeIsland],
  ['state_south_dakota',southDakota],
  ['state_vermont',vermont],
  ['state_west_virginia',westVirginia],
  ['state_wisconsin',wisconsin],
];
