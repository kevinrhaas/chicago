// Measured and representative dwellings and corner stores outside Jackson Park. Adapted from
// data/context/1871/kit-recipe.json, city-fronts.js and the 1904 context
// profiles. All finishes and individual street fronts are reconstructed.
// Footprints include stairs, bays, eaves and awnings. Local +Z faces the walk.
// The first three frame tones, all four masonry tones and roof tones come
// from PALETTE in tools/build_context_1904.py (frame, brick and roof).
const FRAME = ['#e3ddcc','#a8a79a','#d6caa5','#bfb9ae'];
const BRICK = ['#9c5b47','#a8674b','#7d4436','#c4ad86'];
const TRIM = ['#efe1be','#dad8c5','#d5c29b','#e2cfad'];
const PAINT = ['#364e45','#603e32','#414552','#5f4832'];
const GLASS = ['#374346','#49565b','#303839','#536061'];
const SLATE = ['#55595d','#6b5a4a','#45484c','#5d4f45'];
const BASE = '#817669', SHADE = '#40352e', IRON = '#333536';
const BOTH = [-1,1];

// Positive u goes right along the face seen from outside. Keep secondary
// facades and angled sides of bays in the same coordinates as street fronts.
function face(g, [x,z], [endX,endZ]) {
  const length = Math.hypot(endX-x,endZ-z);
  const c=(endX-x)/length, s=(z-endZ)/length;
  const p=(u,y,out=0)=>[x+u*c+out*s,y,z-u*s+out*c];
  function panel(u,y,w,h,out,color) {
    g.quad(p(u,y,out),p(u+w,y,out),p(u+w,y+h,out),p(u,y+h,out),color);
  }
  // Return the top, bottom and optional end faces of projecting trim.
  function course(u,y,w,h,out,color,ends=false) {
    panel(u,y,w,h,out,color);
    g.quad(p(u,y),p(u+w,y),p(u+w,y,out),p(u,y,out),color);
    g.quad(p(u,y+h,out),p(u+w,y+h,out),p(u+w,y+h),p(u,y+h),color);
    if (ends) for (const edge of [u,u+w]) {
      const [a,b]=edge===u?[0,out]:[out,0];
      g.quad(p(edge,y,a),p(edge,y,b),p(edge,y+h,b),p(edge,y+h,a),color);
    }
  }
  return {g,p,panel,course,length};
}

function cap(g,plan,y,color) {
  const at=([x,z])=>[x,y,z];
  for (let i=1;i<plan.length-1;i++) g.tri(at(plan[0]),at(plan[i]),at(plan[i+1]),color);
}

function sash(wall,x,y,w,h,style,detail,seed) {
  const {panel,course,p,g}=wall;
  const {trim,paint,wood}=style;
  const a=x-w/2, top=y+h;
  panel(a-.07,y-.07,w+.14,h+.14,.022,wood?trim:SHADE);
  panel(a,y,w,h,.043,GLASS[seed%4]);
  if (detail===0) return;
  panel(a,y+h*.49,w,.061,.066,wood?paint:trim);
  if (detail===1) {
    panel(a-.1,y-.105,w+.2,.106,.078,trim);
    if (!wood) panel(a-.1,top,w+.2,.186,.064,trim);
    return;
  }
  // Return both jambs in front of the glass, letting the frame mask the
  // pane at an oblique angle. Use the same solid sill as the Prairie houses.
  for (const u of [a-.064,a+w]) {
    panel(u,y,.064,h,.107,trim);
    const v=u<a?u+.064:u;
    g.quad(p(v,y,.022),p(v,y,.107),p(v,top,.107),p(v,top,.022),SHADE);
  }
  // Meeting rail, sash bars, occasional half-drawn roller shade.
  panel(x-.021,y,.042,h,.075,trim);
  if (seed%3!==0) panel(a+.018,top-h*.12*(seed%3),w-.036,h*.12*(seed%3),.057,'#928978');
  course(a-.106,y-.116,w+.212,.115,.156,trim,true);
  if (wood) {
    course(a-.11,top+.043,w+.22,.102,.129,trim,true);
  } else {
    // A shallow segmental hood of cut stone, with a central key.
    for (const d of BOTH) {
      const edge=x+d*(w*.5+.104);
      const [l,r]=d<0?[edge,x]:[x,edge];
      g.quad(p(l,top+.042,.108),p(r,top+.042,.108),
        p(r,top+(r===x ? .289 : .189),.108),p(l,top+(l===x ? .289 : .189),.108),trim);
    }
    g.quad(p(x-.064,top,.13),p(x+.064,top,.13),
      p(x+.096,top+.31,.13),p(x-.096,top+.31,.13),'#e0cfae');
  }
}

function entry(wall,x,floor,h,style,detail) {
  const {panel,course}=wall;
  const {paint,trim}=style;
  panel(x-.64,floor,1.28,h+.11,.026,trim);
  panel(x-.55,floor,1.1,h,.049,paint);
  panel(x-.463,floor+.823,.926,h-1.268,.071,GLASS[0]);
  panel(x-.46,floor+h-.318,.92,.23,.071,GLASS[3]);
  if (detail) {
    course(x-.705,floor+h+.102,1.41,.113,.169,trim,true);
    panel(x-.026,floor+.82,.052,h-1.26,.097,trim);
    for (const i of [-.46,.049]) {
      panel(x+i,floor+.109,.41,.59,.071,SHADE);
      panel(x+i+.041,floor+.152,.33,.51,.094,paint);
    }
    // Divided transom and the brass backplate, shank and grip.
    panel(x-.027,floor+h-.319,.054,.23,.098,paint);
    panel(x+.421,floor+.701,.082,.202,.106,'#96734b');
    const {g,p}=wall;
    g.rod(p(x+.46,floor+.812,.049),p(x+.46,floor+.812,.158),.026,.046,'#c19d5c',5);
  }
}

function chimney(g,x,z,base,top,light) {
  const brick='#875442';
  g.box([x,(base+top)*.5,z],[.58,top-base,.76],brick);
  if (light==='far') return;
  g.box([x,top-.078,z],[.702,.156,.882],'#704638');
  if (!light) {
    g.box([x,top-.287,z],[.648,.085,.829],brick);
    g.box([x,top+.009,z],[.361,.021,.547],'#352e27');
  }
}

function houseRoof(g,light,style,front,rear,left,right,h,type,variant) {
  const far=light==='far';
  const {trim,roof,wall}=style;
  const x=(right-left)*.5, width=x*2, z0=rear-.243, z1=front+.243;
  const hip=type==='house' && (variant===1 || variant===3);
  const steep=type==='cottage' && (variant===0 || variant===2);
  const rise=width*(hip?2.6/9:steep?3.9/7.2:type==='house'?2.8/7.5:2.6/7.2);
  const overhang=style.attached ? 0 : .243;
  const reach=x+overhang, peak=h+rise, foot=h-rise*overhang/x;
  const hipRun=hip?Math.min(reach,(z1-z0)*.405):0;
  const a=[0,peak,z1-hipRun], b=[0,peak,z0+hipRun];
  for (const sign of BOTH) {
    const r=sign*reach;
    const e=[r,foot,z1], f=[r,foot,z0];
    if (sign>0) g.quad(a,e,f,b,roof);
    else g.quad(e,a,b,f,roof);
    if (!far) g.box([r-sign*.048,foot-.051,(z1+z0)*.5],[.097,.162,z1-z0],trim);
    if (!light) {
      // Narrow shadow courses running with the shingles.
      for (let i=1;i<=7;i++) {
        const t=i/8;
        const at=(t,z,d)=>[r*t,peak+(foot-peak)*t+.012,z+d*(1-t)*hipRun];
        const p=at(t,z1,-1), q=at(t+.012,z1,-1), u=at(t+.012,z0,1), v=at(t,z0,1);
        if (sign>0) g.quad(p,q,u,v,SHADE);
        else g.quad(v,u,q,p,SHADE);
      }
    }
  }
  if (hip && variant===1 && !far) {
    // A low, gabled dormer. Its back meets the sloping roof beneath it.
    const z=z1-hipRun*.18, y=foot+(peak-foot)*.18;
    const height=(peak-foot)*.46, run=hipRun*.46;
    const dormer=face(g,[-.746,z],[.746,z]);
    dormer.panel(0,y,1.492,height,0,wall);
    g.tri([-.746,y+height,z],[.746,y+height,z],[0,y+height+.43,z],trim);
    for (const sign of BOTH) {
      const edge=sign*.746;
      g.tri([edge,y,z],[edge,y+height,z],[edge,y+height,z-run],wall);
      g.quad([0,y+height+.43,z+.09],[edge,y+height,z+.09],
        [edge,y+height,z-run],[0,y+height+.43,z-run-hipRun*.43/(peak-foot)],roof);
    }
    sash(dormer,.746,y+.096,.804,height-.36,style,light?0:1,variant);
  }
  if (hip) {
    g.tri([-reach,foot,z1],[reach,foot,z1],a,roof);
    g.tri([reach,foot,z0],[-reach,foot,z0],b,roof);
    if (!far) for (const z of [z0,z1]) g.box([0,foot-.046,z],[reach*2,.173,.085],trim);
  } else {
    for (const s of BOTH) {
      const z=s===1?front:rear, end=s===1?z1:z0;
      g.tri([-s*x,h,z],[s*x,h,z],[0,peak,z],wall);
      if (far) continue;
      for (const d of BOTH) {
        const ex=d*reach;
        const [lx,ly,rx,ry]=d*s>0?[0,peak,ex,foot]:[ex,foot,0,peak];
        g.quad([lx,ly-.157,end],[rx,ry-.157,end],[rx,ry+.012,end],[lx,ly+.012,end],trim);
        g.quad([lx,ly-.157,z],[rx,ry-.157,z],[rx,ry-.157,end],[lx,ly-.157,end],BASE);
      }
      const gable=face(g,[-s*x,z],[s*x,z]);
      if (steep || type==='house') {
        sash(gable,x,h+.491,.717,Math.min(1.36,rise*.41),style,light?1:2,3);
      } else {
        gable.panel(x-.359,h+.541,.718,.598,.027,trim);
        gable.panel(x-.304,h+.594,.608,.493,.052,SHADE);
        if (!light) for (let j=0;j<5;j++) gable.panel(x-.307,h+.64+.092*j,.614,.029,.079,trim);
      }
      if (!light) {
        gable.course(0,h-.109,width,.109,.151,trim);
        if (s===1 && style.wood) {
          for (let dy=.155;dy<rise-.25;dy+=.2) {
            const run=x*(1-(dy+.045)/rise);
            gable.panel(x-run,h+dy,2*run,.012,.012,'#958a75');
          }
        }
        if (s===1 && variant===2) {
          // A pierced timber truss tucked beneath the front bargeboards.
          const base=peak-.811;
          gable.course(x-.832,base,1.664,.103,.225,trim,true);
          for (let j=-3;j<=3;j++) {
            const top=peak-.104-rise*.19*Math.abs(j)/x;
            gable.panel(x+.19*j-.033,base,.066,top-base,.202,trim);
          }
          gable.panel(x-.047,base-.192,.094,.23,.206,trim);
        }
      }
    }
  }
  chimney(g,(variant%2?-.18:.18)*width,rear+(front-rear)*.373,h-.15,peak+.511,light);
}

// 1871 K07 landings and risers. Shape the lateral cheeks as faces instead
// of stacked intersecting boxes, preserving the silhouette in Light.
function stoop(g,light,x,z,width,depth,floor,style,porch) {
  const {trim,paint}=style;
  const paintStep=porch?'#94836d':'#a09581';
  const n=Math.round(floor/.17), tread=.30, h=floor/n, half=width*.5;
  g.box([x,(floor-.124)/2,z+depth/2],[width,floor+.124,depth],paintStep);
  const span=porch ? .65 : .75;
  const walk={x,z,half,depth,porch,n,tread,h,span};
  const steps=face(g,[x-span,z+depth],[x+span,z+depth]);
  for (let i=1;i<n;i++) {
    const top=floor-i*h;
    const a=(i-1)*tread, b=i*tread;
    steps.panel(0,-.105,span*2,top+.105,b,paintStep);
    g.quad(steps.p(0,top,b),steps.p(span*2,top,b),steps.p(span*2,top,a),steps.p(0,top,a),trim);
    for (const s of BOTH) {
      const l=s<0?a:b, r=s<0?b:a, u=s<0?0:span*2;
      g.quad(steps.p(u,-.105,l),steps.p(u,-.105,r),steps.p(u,top,r),steps.p(u,top,l),BASE);
    }
  }
  if (!porch) {
    if (n>=4) for (const s of BOTH) {
      const u=x+s*.7;
      g.box([u,floor+.395,z+depth-.062],[.079,.79,.079],IRON);
      g.box([u,.494,z+depth+.3*(n-1)],[.077,.988,.077],IRON);
      g.rod([u,floor+.79,z+depth-.062],[u,.989,z+depth+.3*(n-1)],.046,.046,IRON,4,false);
    }
    return walk;
  }
  const y=floor+2.5;
  if (style.pediment) {
    // A shallow pediment over the actual entrance, below the upper sills.
    const at=z+depth+.196, low=y+.151, high=low+.515;
    g.tri([x-1.117,low,at],[x+1.117,low,at],[x,high,at],trim);
    if (!light) g.tri([x-.781,low+.071,at+.009],[x+.781,low+.071,at+.009],[x,high-.093,at+.009],paint);
    for (const d of BOTH) {
      const e=x+d*1.117;
      g.quad([x,high+.01,at+.046],[e,low+.01,at+.046],[e,low+.01,z],[x,high+.01,z],style.roof);
    }
  }
  g.box([x,y+.079,z+depth*.5+.091],[width+.36,.158,depth+.182],style.roof);
  g.box([x,y-.039,z+depth+.067],[width+.259,.155,.138],trim);
  const rail=face(g,[x-half,z+depth],[x+half,z+depth]);
  for (const s of BOTH) {
    const u=x+s*(half-.2), v=z+depth-.2;
    g.box([u,floor+1.25,v],[.16,2.5,.16],trim);
    if (!light) {
      for (const top of [floor+.175,y-.212]) g.box([u,top,v],[.222,.354,.222],trim);
      g.box([u,y-.367,v],[.267,.073,.267],paint);
      g.tri([u,y-.586,v+.079],[u,y,v+.079],[u-.494*s,y,v+.079],paint);
    }
    const edge=s>0?half+.723:.19, length=half-.913;
    g.box([u,floor+.83,z+depth*.45],[.092,.096,depth*.902],trim);
    g.box([x-half+edge+length*.5,floor+.83,v],[length,.096,.091],trim);
    if (!light) {
      g.box([x+s*.731,floor+.429,v],[.118,.872,.118],paint);
      for (let i=0;i<5;i++) {
        rail.panel(edge+length*(i+.5)/5-.029,floor,.058,.825,-.2,trim);
        const next=z+(i+.5)*.327;
        g.quad([u,floor,next],[u,floor,next+.066],[u,floor+.83,next+.066],[u,floor+.83,next],trim);
      }
    }
  }
  return walk;
}

// Only open the stair and the clear part of the landing. Keep the lot's
// other edges, the projecting bay, the posts, rails and closed door solid.
// The instance can be scaled differently in all three dimensions.
export function neighborStairs(decks,footprint,matrix,walk,lotFront) {
  const {x,z,half,depth,porch,n,tread,h,span}=walk;
  const m=matrix.elements;
  const pt=(u,v)=>[m[12]+m[0]*(x+u)+m[8]*(z+v),-m[14]-m[2]*(x+u)-m[10]*(z+v)];
  const gap=n>=4 ? .66 : span;
  const opening=half-(porch ? .311 : 0);
  const turn=depth-(porch ? .311 : n>=4 ? .102 : 0);
  // corners() starts at the street edge, from local -X to +X.
  footprint.pts.splice(1,0,
    pt(-gap,lotFront-z),pt(-gap,turn),pt(-opening,turn),pt(-opening,.11),
    pt(opening,.11),pt(opening,turn),pt(gap,turn),pt(gap,lotFront-z));
  for(let i=0;i<n;i++) {
    const a=i===0?0:depth+(i-1)*tread, b=depth+i*tread;
    const w=i===0?half:span;
    decks.push({id:footprint.id+':stoop:'+(n-i),kind:'step',y:m[13]+m[5]*(n-i)*h,
      pts:[pt(-w,b),pt(w,b),pt(w,a),pt(-w,a)]});
  }
}

function bay(g,light,x,z,width,floor,h,n,style) {
  const r=width*.5, wing=width*.257, reach=.984;
  const points=[[x-r,z],[x-r+wing,z+reach],[x+r-wing,z+reach],[x+r,z]];
  const spring=h-.48;
  cap(g,points,spring,style.roof);
  for (let i=0;i<3;i++) {
    const wall=face(g,points[i],points[i+1]);
    const {panel,course,length}=wall;
    panel(0,-.65,length,floor+.65,0,BASE);
    if (i===1) {
      panel(.23,.384,length-.46,.452,.021,SHADE);
      panel(.293,.431,length-.586,.371,.043,GLASS[0]);
      panel(length*.5-.026,.422,.052,.404,.062,style.trim);
    }
    panel(0,floor,length,spring-floor,0,style.wall);
    course(0,spring-.138,length,.138,.155,style.trim);
    for (let j=0;j<n;j++) {
      const at=floor+(spring-floor)*j/n, band=(spring-floor)/n;
      const w=Math.min(i===1?1.287:.824,length-.307);
      sash(wall,length*.5,at+.589,w,Math.min(1.913,band-1.021),style,light?1:2,i+3*j);
      if (!light) {
        course(0,at+.101,length,.109,.117,style.trim);
        panel(.057,at+.222,.073,band-.415,.039,style.trim);
      }
    }
  }
}

// The cast-iron shop front wraps into the cross street. A narrow opening at
// the splayed corner leads into the store. Omit named trades and directory signs.
function shopfront(g,wall,from,length,h,style,light,variant,side=false) {
  const {panel,p,course}=wall;
  const {trim,paint}=style;
  const bays=Math.min(3,Math.max(1,Math.round(length/3.06)));
  const span=length/bays, top=h-.719;
  panel(from,.116,length,h-.116,.018,paint);
  course(from,h-.128,length,.128,.136,trim);
  for (let i=0;i<bays;i++) {
    const left=from+span*i;
    panel(left+.121,.534,span-.242,top-.535,.048,GLASS[(variant+i)%3]);
    panel(left+.116,top-.497,span-.232,.073,.066,paint);
    panel(left+.152,top+.11,span-.304,.326,.048,SHADE);
    if (light) panel(left,.146,.176,top-.04,.123,IRON);
    if (!light) {
      course(left,.193,.176,top-.172,.121,paint,true);
      course(left+.087,.449,span-.151,.108,.151,trim);
      panel(left+.177,.674,span-.354,.36,.066,'#5e5241');
      for (let j=1;j<4;j++) {
        panel(left+j*span/4-.022,top-.436,.044,.443,.093,trim);
        if (j===2) panel(left+j*span/4-.027,.557,.054,top-1.019,.093,paint);
      }
    }
    if (side) { course(left+.133,top-.141,span-.266,.132,.195,trim); continue; }
    if (variant===2 && i===bays-1) continue;
    const stripes=light?1:variant%2?8:5;
    const width=(span-.21)/stripes;
    for (let j=0;j<stripes;j++) {
      const color=j%2?(variant%2?paint:'#b6a88d'):'#dbceb5';
      const start=left+.111+width*j, end=start+width;
      const at=top-.692;
      g.quad(p(start,at,1.13),p(end,at,1.13),p(end,top,.11),p(start,top,.11),color);
      panel(start,at-.151,width,.152,1.13,color);
    }
    if (!light) for (const end of [left+.11,left+span-.10]) {
      g.rod(p(end,top-1.038,.12),p(end,top-.692,1.13),.021,.021,IRON,4,false);
    }
  }
  panel(from+length-.138,.153,.138,top,.131,paint);
}

// Flat roofs have a dark soffit, fascia and projecting cap as in the
// 1904 boxGeometry profile. The front receives an extra row of consoles.
function cornice(g,wall,h,style,light,brackets) {
  const {panel,course,length}=wall;
  panel(0,h-.461,length,.457,.03,style.paint);
  course(0,h-.149,length,.149,.231,style.trim);
  if (light || !brackets) return;
  course(0,h-.521,length,.069,.087,style.trim);
  const n=Math.min(15,Math.ceil(length/.821));
  for (let i=0;i<n;i++) {
    const u=length*(i+.5)/n;
    panel(u-.071,h-.422,.142,.281,.147,style.trim);
    const {p}=wall;
    for (const s of BOTH) {
      const x=u+s*.071;
      const a=p(x,h-.422,.147), b=p(x,h-.149,.147), c=p(x,h-.422,.028), d=p(x,h-.149,.028);
      if (s>0) g.quad(a,c,d,b,style.trim);
      else g.quad(c,a,b,d,style.trim);
    }
  }
}

function store(g,front,h,style,light,variant) {
  const {length,panel,course}=front;
  const x=variant%2===0 ? length*.5 : variant===1 ? .886 : length-.886;
  const top=h-.717;
  panel(0,.104,length,top-.104,.017,style.paint);
  entry(front,x,.138,Math.min(2.431,top-.292),style,!light);
  for (const [start,end] of [[.114,x-.739],[x+.739,length-.114]]) {
    if (end-start<.54) continue;
    const w=end-start, panes=Math.ceil(w/1.431);
    panel(start,.623,w,top-.731,.043,GLASS[variant]);
    panel(start,top-.494,w,.057,.064,style.trim);
    for (let k=1;k<panes;k++) panel(start+k*w/panes-.031,.6,.062,top-.67,.084,style.trim);
    if (!light) {
      panel(start+.046,.217,w-.092,.316,.064,SHADE);
      panel(start+.094,.261,w-.188,.237,.081,style.paint);
      course(start,.538,w,.087,.146,style.trim,true);
      panel(start,top-.415,w,.269,.056,GLASS[3]);
      // A dark shelf and the silhouettes of goods behind the plate glass.
      panel(start,.784,w,.173,.059,'#62534a');
      const items=Math.floor(w/.372);
      for (let k=0;k<items;k++) {
        const pitch=w/items;
        const size=.114+.081*((k+variant)%3);
        panel(start+pitch*(k+.16),.957,pitch*.66,size,.062,k%2?'#8a7554':'#7b5847');
      }
    }
  }
  // A flush false front and rolled duck shade fit between the lot lines.
  if (style.attached) {
    // A brick parapet and paired party piers frame the timber displays.
    panel(0,top,length,h-top,.038,style.wall);
    for (const edge of [0,length-.144]) {
      course(edge,.067,.144,h-.067,.141,style.wall,true);
      course(edge,.063,.144,.242,.16,BASE,true);
      course(edge,top-.082,.144,.139,.158,style.trim,true);
    }
    course(0,top+.073,length,.368,.074,style.paint);
    course(0,h-.098,length,.098,.169,style.trim,true);
    if (!light) for(let k=0;k<18;k++) {
      course((k+.17)*length/18,h-.215,.66*length/18,.113,.119,style.wall,true);
    }
    return;
  }
  panel(0,top,length,h-top,.038,style.paint);
  panel(.124,top+.089,length-.248,.408,.049,SHADE);
  course(0,h-.146,length,.146,.18,style.trim,true);
  if (variant!==2) course(.117,top-.099,length-.234,.123,.158,'#cebda2',true);
  for (const x of [0,length-.111]) course(x,.115,.111,h-.261,.107,style.trim,true);
}

// Sheet 44 at Oglesby shows square and canted projections on the flanks.
// The offsets below index the projected window in the four-bay side wall.
// Front remains local +Z. On a west-facing lot, local -X is north.
function flankBay(g,wall,side,style,floor,band,floors,variant,light) {
  const square=variant===0 || variant===3;
  const length=wall.length;
  const at=variant===0 ? .32 : variant===1 && side<0 ? .59 : .47;
  const x=length*(side>0?at:1-at), reach=.78;
  const half=length*(square ? .19 : .121);
  const cut=square?0:.518;
  const plan=[[x-half,0],[x-half+cut,reach],[x+half-cut,reach],[x+half,0]]
    .map(([u,d])=>{const [a,,b]=wall.p(u,0,d); return [a,b];});
  const top=floor+band*floors-.37;
  cap(g,plan,top,style.roof);
  for (let i=0;i<3;i++) {
    const pane=face(g,plan[i],plan[i+1]), w=pane.length;
    pane.panel(0,-.65,w,floor+.65,0,BASE);
    pane.panel(0,floor,w,top-floor,0,style.wall);
    pane.course(0,top-.115,w,.115,.089,style.trim);
    for (let j=0;j<floors;j++) {
      const y=floor+band*j;
      const count=i===1 && square?2:1;
      for (let k=0;k<count;k++) {
        sash(pane,(k+.5)*w/count,y+.687,Math.min(1.09,w/count-.268),
          Math.min(1.821,band-1.41),style,light?0:1,k+j+variant);
      }
      if (!light) pane.panel(0,y+.076,w,.085,.049,style.trim);
    }
  }
  return {x,half};
}

// On the attached lots there is no break for a side yard. Carry a common
// party wall up to the roof change, then down the lower service wing.
function rowShell(g,light,style,half,front,rear,h,backHeight) {
  const split=rear+(front-rear)*.51;
  const capRoof=(z0,z1,y)=>cap(g,[[-half,z1],[half,z1],[half,z0],[-half,z0]],y,style.roof);
  capRoof(split,front,h);
  capRoof(rear,split,backHeight);
  const step=face(g,[half,split],[-half,split]);
  step.panel(0,backHeight,2*half,h-backHeight,0,style.wall);
  if (light!=='far') {
    step.course(0,h-.156,2*half,.156,.104,style.trim);
    for (const u of [.32,.68]) sash(step,2*half*u,backHeight+.63,1.01,1.61,style,light?0:1,1);
  }
  for (const d of BOTH) {
    const x=d*half;
    for (const [near,far,top] of [[front,split,h],[split,rear,backHeight]]) {
      const side=d>0 ? face(g,[x,near],[x,far]) : face(g,[x,far],[x,near]);
      const w=side.length;
      if (light) {
        side.panel(0,-.65,w,top+.65,0,style.wall);
        continue;
      }
      // Lay a dressed foundation and header courses on the exposed end
      // walls. Keep the relief within the six millimetres to the lot line.
      side.panel(0,-.65,w,1.67,0,BASE);
      side.panel(0,1.02,w,top-1.02,0,style.wall);
      for (const y of [.33,.67,1]) side.panel(0,y,w,.021,.004,SHADE);
      for (let i=0;i<3;i++) {
        for (let u=i%2 ? .45 : .9;u<w-.1;u+=.9) side.panel(u,i*.334,.017,.33,.003,SHADE);
      }
      for (let y=1.66;y<top-.25;y+=.637) side.panel(0,y,w,.024,.004,BASE);
      side.panel(0,top-.129,w,.129,.005,style.trim);
    }
  }
}

// An attic mark fixes the presence of a roof storey but does not describe
// its elevation. Use the paired dormers and inward rake of the 1871 mansard.
function atticRoof(g,light,style,plan,half,h) {
  const edge=style.attached ? 0 : 1.3;
  const rise=3;
  const upper=plan.map(([x,z])=>[x-Math.sign(x)*edge,z-Math.sign(z)*1.3]);
  cap(g,upper,h+rise,style.roof);
  const eaves=plan.map(([x,z])=>[x,h,z]);
  const ridge=upper.map(([x,z])=>[x,h+rise,z]);
  for (let i=0;i<4;i++) {
    const j=(i+1)%4;
    g.quad(eaves[i],eaves[j],ridge[j],ridge[i],style.attached && i%2 ? style.wall : style.roof);
  }
  if (light==='far') return;
  const z=plan[0][1]-.12;
  for (const x of [-half*.5,half*.5]) {
    g.box([x,h+1.167,z-.402],[1.172,1.531,.804],style.wall);
    g.box([x,h+1.968,z-.418],[1.321,.117,1.002],style.trim);
    const front=face(g,[x-.586,z],[x+.586,z]);
    sash(front,.586,h+.532,.824,1.076,style,light?0:1,1);
  }
}

export function drawNeighbor(g,light,type,w,d,h,variant=0,profile='') {
  const v=variant%4;
  const shop=type==='shop', flat=type==='flat', stall=type==='store', hotel=type==='hotel';
  const cottage=type==='cottage', dwelling=cottage || type==='house';
  const projected=dwelling && profile==='frame-bay';
  const attic=profile==='brick-attic' || profile==='brick-row-attic';
  const attached=profile==='frame-row' || profile==='brick-row' ||
    profile==='brick-row-step' || profile==='brick-row-attic';
  const wood=(stall && !attached) || (hotel && profile==='frame') ||
    (dwelling && (projected || profile==='frame' || profile==='frame-row' || (!profile && v!==3)));
  const porch=dwelling && wood;
  const pitched=dwelling && !attic && profile!=='brick-row';
  const style={
    wood, attached, pediment:wood && (v===0 || v===2),
    wall:wood?FRAME[v]:BRICK[v], paint:PAINT[v], trim:TRIM[v], roof:SLATE[v],
  };
  const floors=(stall || cottage) ? 1 : h>=12 ? 4 : h>=9 ? 3 : 2;
  const floor=(stall || shop) ? .136 : flat ? 1.02 : cottage && wood ? .34 : .51;
  const direction=v%2===0?1:-1;
  const landing=porch?1.9:1.1;
  const stairs=landing+(Math.round(floor/.17)-1)*.30;
  const front=d/2-(shop ? 1.187 : stall ? .18 : stairs+.094);
  const rear=-d/2+(stall ? .083 : .297);
  // Keep every projection, including its trim, inside the measured lot.
  const half=w/2-(attached ? .006 : stall ? .087 : projected ? .937 : .293), width=2*half;
  const cut=shop?1.443:0;
  const a=[-half,front], b=[half,front], c=[half,rear], e=[-half,rear];
  const plan=!shop?[a,b,c,e]:direction>0?
    [a,[half-cut,front],[half,front-cut],c,e]:
    [[-half+cut,front],b,c,e,[-half,front-cut]];
  const faces=plan.map((p,i)=>face(g,p,plan[(i+1)%plan.length]));
  const head=faces[0], corner=shop?(direction>0?1:4):-1;
  const side=shop?(direction>0?2:3):-1;
  const ground=shop?Math.min(4.12,h-(floors-1)*3.08):floor;
  const band=shop?(h-ground)/(floors-1):(h-floor)/floors;
  const stepped=flat && profile==='brick-row-step' && floors>=3;
  const rearH=stepped ? h-band : h;
  const chimneyX=width*(attic ? .252 : .311);
  const chimneyZ=stepped ? front-1.619 : rear+1.619;
  const chimneyBase=attic ? h+3 : h;
  if (attic) atticRoof(g,light,style,plan,half,h);
  else if (stepped) rowShell(g,light,style,half,front,rear,h,rearH);
  else if (!pitched) cap(g,plan,h,style.roof);
  if (light==='far') {
    // Keep the same roofline and chimney centres. Individual dark openings
    // avoid a continuous glass strip across a distant row of houses.
    if (pitched) houseRoof(g,light,style,front,rear,-half,half,h,type,v);
    else if (!stall) chimney(g,chimneyX,chimneyZ,chimneyBase-.18,chimneyBase+1.122,light);
    for (let i=0;i<faces.length;i++) {
      const {length,panel}=faces[i];
      const sideWall=attached && (i===1 || i===3);
      if (stepped && sideWall) continue;
      const top=stepped && i===2 ? rearH : h;
      panel(0,-.65,length,top+.65,0,style.wall);
      if (sideWall) continue;
      if (!pitched) panel(0,top-.312,length,.311,.028,style.trim);
      if (i===corner || i===(shop && direction>0?3:2)) continue;
      if ((shop || stall) && i===0) panel(.187,.427,length-.374,2.285,.059,GLASS[0]);
      for (let j=shop || stall?1:0;j<floors;j++) {
        const y=shop?ground+(j-1)*band:floor+j*band;
        const count=i===0 ? 3 : floors===4 && (j===1 || j===2) ? 1 : 2;
        for (let k=0;k<count;k++) {
          const x=length*(k+.5)/count;
          panel(x-.5,y+.698,1,1.65,.044,GLASS[(v+k)%4]);
        }
      }
    }
    return;
  }

  for (let i=0;i<faces.length;i++) {
    const wall=faces[i], {length,panel}=wall;
    const back=i===(shop && direction>0?3:2);
    const sideWall=attached && (i===1 || i===3);
    if (stepped && sideWall) continue;
    const top=back ? rearH : h;
    panel(0,-.65,length,floor+.65,0,BASE);
    panel(0,floor,length,top-floor,0,style.wall);
    if (sideWall) continue;
    if (!pitched && !stall) cornice(g,wall,top,style,light,i===0 || i===corner);
    if (i===0) continue;
    if (i===corner) {
      entry(wall,length*.5,floor,2.56,style,!light);
      wall.course(0,ground-.166,length,.166,.129,style.trim);
      wall.course(.281,.011,length-.562,.125,.188,BASE,true);
      for (let j=1;j<floors;j++) {
        sash(wall,length*.5,ground+(j-1)*band+.694,1.034,1.617,style,light?1:2,j+v);
      }
      continue;
    }
    const shopLength=i===side?Math.min(5.732,length*.391):0;
    const shopEnd=i===side && direction<0;
    if (shopLength) shopfront(g,wall,shopEnd?length-shopLength:0,shopLength,ground,style,light,v,true);
    const bays=back ? 3 : stall ? 2 : dwelling ? 4 : 5;
    const sideBay=projected && !back && (v===1 || (v===0 ? i===3 : i===1))
      ? flankBay(g,wall,i===1?1:-1,style,floor,band,floors,v,light) : null;
    const levels=stepped && back ? floors-1 : floors;
    for (let j=0;j<levels;j++) {
      const base=shop && j>0?ground+(j-1)*band:floor+j*band;
      const bh=shop && j===0?ground-floor:band;
      for (let k=0;k<bays;k++) {
        const x=(k+.5)*length/bays;
        if (sideBay && Math.abs(x-sideBay.x)<sideBay.half+.69) continue;
        if (!j && shopLength && (shopEnd?length-x:x)<shopLength+.742) continue;
        if (!j && back && k===1) {
          entry(wall,x,.098,2.336,style,false);
          wall.course(x-.587,-.071,1.174,.176,stall ? .051 : .197,BASE);
          continue;
        }
        const wh=Math.min(1.867,bh-1.381);
        sash(wall,x,base+.743,.931,wh,style,light || (back && floors===4) ? 0 : 1,k+j+i+v);
      }
    }
    if (!light && (dwelling || flat)) {
      // Corner leader down to the base, and a header strip at each floor.
      const x=back ? .26 : length-.214;
      wall.course(x-.044,.098,.088,top-.32,.081,IRON,true);
      for (let k=1;k<levels;k++) {
        wall.course(.079,floor+k*band-.08,length-.158,.08,.04,style.trim);
      }
      if (back) {
        wall.course(length/2-.815,2.553,1.63,.106,.26,style.roof,true);
        for (const u of [.218,.782]) {
          const x=length*u;
          panel(x-.347,.063,.694,.231,.027,SHADE);
          for (const j of [-1,0,1]) panel(x+j*.155-.018,.063,.036,.232,.052,IRON);
        }
      }
    }
    if (wood && !light) {
      panel(0,floor,.127,h-floor,.039,style.trim);
      panel(length-.127,floor,.127,h-floor,.039,style.trim);
    }
  }

  if (stall) {
    store(g,head,h,style,light,v);
    return;
  }
  if (pitched) {
    houseRoof(g,light,style,front,rear,-half,half,h,type,v);
    for (const u of [0,width-.131]) head.panel(u,floor,.131,h-floor,.048,style.trim);
    if (wood && !light) for (let y=floor+.149;y<h-.17;y+=.171) {
      head.panel(.134,y,width-.268,.015,.011,'#958a75');
    }
  } else {
    chimney(g,chimneyX,chimneyZ,chimneyBase-.18,chimneyBase+1.122,light);
    if (!light && !attic) {
      g.box([-.177*width,rearH+.363,rear+2.451],[1.678,.727,2.831],style.wall);
      g.box([-.177*width,rearH+.768,rear+2.451],[1.849,.128,3.013],style.roof);
    }
  }
  if (shop) {
    shopfront(g,head,0,head.length,ground,style,light,v);
    const bays=Math.min(5,Math.max(3,Math.round(head.length/2.548)));
    for (let j=1;j<floors;j++) {
      const y=ground+(j-1)*band;
      for (let k=0;k<bays;k++) {
        sash(head,(k+.5)*head.length/bays,y+.681,1.08,Math.min(1.893,band-1.479),style,light || (floors===4 && j===3) ? 1 : 2,k+v+j);
      }
    }
    return;
  }
  if (hotel) {
    // Centred entrance and a dressed ground floor on a wider lodging block.
    if (wood) {
      if (!light) for(let y=floor+.144;y<h-.52;y+=.181) {
        head.panel(0,y,width,.012,.008,'#867864');
      }
      for(const u of [0,width-.153]) head.course(u,floor,.153,h-floor-.48,.06,style.trim,true);
    } else head.panel(0,floor,width,band,.011,'#b8ae95');
    head.course(0,floor+band-.172,width,.172,.174,style.trim);
    const bays=width<10 ? 3 : width<16 ? 5 : 7;
    const span=width/bays;
    for (let j=0;j<floors;j++) {
      for (let k=0;k<bays;k++) {
        const middle=k===(bays-1)/2;
        if (!j && middle) continue;
        const detail=light ? 1 : j===0 || middle || bays===3 ? 2 : 1;
        const wh=Math.min(1.917,band-1.516);
        sash(head,(k+.5)*span,floor+j*band+.705,middle?1.25:1.037,wh,style,detail,k+v+j);
      }
    }
    const walk=stoop(g,light,0,front,2.126,landing,floor,style,false);
    entry(head,half,floor,2.453,style,!light);
    head.course(half-1.028,floor+2.675,2.056,.149,.449,style.trim,true);
    if (!light) {
      for (const s of BOTH) {
        for (const x of [half+s*.871,half+s*(half-.254)]) {
          head.course(x-.12,floor,.24,2.69,.173,style.trim,true);
          head.course(x-.169,floor+2.49,.338,.191,.239,style.trim,true);
        }
      }
    }
    return walk;
  }
  if (flat) {
    // Keep the centre of the stair fixed when the party walls extend.
    const x=direction*(w-.586)*.29;
    bay(g,light,-direction*.183*width,front,.51*width,floor,h,floors,style);
    entry(head,x+half,floor,2.347,style,!light);
    const walk=stoop(g,light,x,front,1.923,landing,floor,style,false);
    for (let j=1;j<floors;j++) {
      sash(head,x+half,floor+band*j+.619,1.018,Math.min(1.803,band-1.407),style,light?1:2,v+j);
    }
    return walk;
  }
  const porchWidth=projected && v<2 ? width : porch ? Math.min(width*.62,5.2) : 1.857;
  const walk=stoop(g,light,0,front,porchWidth,landing,floor,style,porch);
  entry(head,half,floor,Math.min(2.279,band-.389),style,!light);
  for (let j=0;j<floors;j++) for (let k=0;k<3;k++) {
    if (!j && k===1) continue;
    const x=width*(k+.5)/3, y=floor+band*j;
    sash(head,x,y+.75,Math.min(1,width*.15),Math.min(1.9,band-1.269),style,light?1:2,j+k+v);
  }
  return walk;
}
