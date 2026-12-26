/** Home and Industrial Arts, 1933. Exterior readings and limits are in
 * docs/RESEARCH/worlds-fairs/1933/MODEL-HOMES.md. The exteriors use the
 * district tile's original picks, datum, roof heights and mapped plan. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const white='#fff4de', stone='#d3c5ac', shadow='#33353d', glass='#506a75';
const metal='#4c5657', cream='#f7e8ce', red='#b33428';

function sides(frame, pts, visit) {
  pts.forEach((a,i)=>visit(frame(a,pts[(i+1)%pts.length]),i));
}

// Metal frames and narrow bars. A separate reflection at the head lets the
// panes read as glass even when the small bars drop out in Light.
function glazing(face,x0,x1,y0,y1,bays,light,out=.045) {
  const {panel}=face;
  const pitch=(x1-x0)/bays;
  panel(x0,x1,y0,y1,shadow,out);
  for (let i=0;i<bays;i++) {
    const a=x0+i*pitch+.06, b=x0+(i+1)*pitch-.06;
    panel(a,b,y0+.09,y1-.08,i%2 ? '#435966' : glass,out+.012);
    panel(a,b,y1-(y1-y0)*.23,y1-.08,'#738e9c',out+.016);
    if (!light) {
      for (const k of [.27,.53,.77]) {
        const y=y0+(y1-y0)*k;
        panel(a,b,y-.018,y+.018,shadow,out+.026);
      }
    }
  }
}

// The shaded glass behind both entrances is in pairs of metal leaves.
// Recess the glass within the frames and extrude the door pulls.
function pairedDoors(f,x0,x1,y0,y1,light) {
  const {panel,ledge}=f;
  const mid=(x0+x1)/2, t=y1-.34, edge='#292b2e', trim='#675846';
  panel(x0,x1,y0,y1,'#24232a',.018);
  for (let j=0;j<2;j++) {
    const l=j ? mid : x0, r=j ? x1 : mid;
    panel(l+.058,r-.058,y0+.23,t,j ? '#26405a' : '#364c56',.027);
    panel(l+.058,r-.058,t+.048,y1-.08,'#39474b',.03);
    ledge(l,r,y0,y0+.23,trim,.054,edge);
    if (!light) {
      panel(l+.064,r-.064,y0+.04,y0+.195,edge,.061);
      ledge(l,r,y0+.8,y0+.842,trim,.062,edge);
    }
    const x=mid+(j ? .105 : -.105);
    ledge(x-.018,x+.018,y0+.75,y0+1.21,'#d9c59d',.137,trim);
  }
  for (const x of [x0,mid,x1]) {
    ledge(x-.048,x+.048,y0,y1,edge,.097,trim);
    if (!light) panel(x-.008,x+.008,y0,y1,trim,.105);
  }
  ledge(x0,x1,t,t+.048,trim,.07,edge);
  ledge(x0,x1,y1-.06,y1,edge,.09,trim);
}

// Cut a sightline through a bank of lights without introducing a second,
// transparent district batch. Reflections stay on the upper lights. The
// glazed lower openings look into shallow rooms closed on all five sides.
// Local metres along the reveal start at its left jamb.
function displayBay(api,datum,face,left,right,low,high,depth,paint) {
  const frame=facadeFrame(datum,api);
  const a=face.xy(left), b=face.xy(right);
  const c=face.xy(right,-depth), d=face.xy(left,-depth);
  const back=frame(d,c), front=frame(a,b);
  back.panel(0,back.w,low,high,paint);
  api.strip(a,d,datum+low,datum+high,'#665954');
  api.strip(c,b,datum+low,datum+high,'#504b47');
  api.slab([a,b,c,d],datum+low,'#8d7968');
  for(const v of [a,c,b,a,d,c]) api.vertex(v,datum+high,shadow);
  return {front,back};
}

// Where the gallery meets the main hall's south side, along that side.
function joint(hall,wing) {
  const [a,b]=hall, w=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const at=wing.map(p=>[((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/w,
    Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/w]);
  return Math.max(0,...at.filter(([,d])=>d<4).map(([x])=>x));
}

// The leaf frames, transom and latch line share the outer wall plane.
// Keeping the middle lights clear gives the displays real parallax.
function displayDoors(f,low,high,edge,light) {
  const {w,ledge,panel}=f, mid=w/2;
  ledge(0,w,low,low+.26,edge,.071,metal);
  ledge(0,w,high-.36,high-.304,edge,.072,metal);
  panel(0,w,high-.304,high,'#39474b',.025);
  ledge(0,w,high-.07,high,edge,.085,metal);
  for(const x of [.047,mid,w-.047]) {
    ledge(x-.047,x+.047,low,high,edge,.094,metal);
    if(!light) panel(x-.009,x+.009,low+.045,high-.06,'#81969e',.101);
  }
  for(const side of [-1,1]) {
    const l=side<0 ? .047 : mid, x=mid+side*.105;
    const r=side<0 ? mid : w-.047;
    panel(l,r,high-.57,high-.36,'#364c56',.019);
    ledge(l,r,low+.8,low+.855,edge,.072,metal);
    ledge(x-.019,x+.019,low+.75,low+1.21,'#d9c59d',.137,metal);
    if(!light) panel(l+.062,r-.062,low+.048,low+.197,metal,.079);
  }
}

function florida(record,datum,bottom,api) {
  const {light,slab,strip}=api, frame=facadeFrame(datum,api);
  const [low,high]=record.parts, {pts:p,height_m:h,wall}=low;
  const cap=high.height_m;
  // The deep shade at left in the guide, p. 72, lies under the northern
  // roof. Turn the glazing back into the footprint beneath the overhang.
  const recess=frame(p[2],p[3]);
  const corner=recess.xy(0,-2.73);
  const rear=frame(corner,p[4]);
  const north=frame(p[1],corner);
  // The top of the double-height window is set back into the tall
  // wall. Cut both storeys and the intervening roof to the same jambs.
  const front=frame(p[4],p[5]);
  shrubs(api,front,datum);
  const left=3.22, right=7.56, sill=.24, head=cap-.98, inset=.29;
  // Guide p. 70 describes this room as two storeys high, overlooked
  // by a balcony. Return the first roof to the balcony edge so that it
  // does not cut across the window at the junction between floors.
  const balcony=2.28, depth=3.43;
  const lowFace=(f,i)=>{
    const {w,panel,ledge,xy}=f;
    if (i===4) {
      panel(0,left,bottom-datum,h,high.wall);
      panel(right,8.08,bottom-datum,h,high.wall);
      panel(8.08,w,bottom-datum,h,wall);
      panel(left,right,bottom-datum,sill,high.wall);
      strip(xy(left),xy(left,-inset),datum+sill,datum+head,'#b07464');
      strip(xy(right,-inset),xy(right),datum+sill,datum+head,'#a26b58');
      const reveal=[xy(left),xy(right),xy(right,-inset),xy(left,-inset)];
      slab(reveal,datum+sill,stone);
      for (const j of [0,2,1,0,3,2]) api.vertex(reveal[j],datum+head,shadow);
      const {front:deep,back}=displayBay(api,datum,frame(reveal[3],reveal[2]),
        0,right-left,sill,head,depth,'#485559');
      const pitch=deep.w/3;
      const balustrade=frame(deep.xy(0,-balcony),deep.xy(deep.w,-balcony));
      // The balcony floor is part of the roof slab below. Box in its
      // underside, give the handrail a narrow highlight and space posts.
      back.ledge(0,deep.w,h-.19,h-.002,'#a78f73',depth-balcony,shadow);
      balustrade.ledge(0,deep.w,h-.023,h+.045,cream,.06,stone);
      for(const y of [.32,.61,.91]) balustrade.ledge(0,deep.w,h+y,h+y+.041,metal,.048);
      balustrade.ledge(0,deep.w,h+.951,h+.98,'#bfc8c5',.055);
      const count=light ? 4 : 8;
      for(let j=0;j<=count;j++) {
        const x=.031+j*(deep.w-.062)/count;
        balustrade.ledge(x-.024,x+.024,h,h+.935,metal,.043);
      }
      // The dark sill, light upholstery and framed high lights are
      // reconstructed furnishings. The guide does not locate them.
      back.ledge(.69,3.65,sill,sill+.21,'#43352e',1.1);
      back.ledge(.69,3.65,sill+.21,sill+.44,'#b28d68',1.1,'#735748');
      back.ledge(.69,3.65,sill+.44,sill+.86,'#8d735b',.49,'#b28d68');
      for(const x of [.69,3.38]) back.ledge(x,x+.27,sill+.44,sill+.66,'#ac8764',1.1);
      glazing(back,.36,deep.w-.36,h+.46,head-.27,3,light);
      for(const x of [.16,deep.w-.16]) {
        back.ledge(x-.14,x+.14,sill,h-.19,'#5e4e45',.67);
        if(!light) for(const k of [-.08,.02]) {
          back.ledge(x+k,x+k+.065,sill,h-.19,'#9c7b5d',.81,'#674c36');
        }
      }
      for (let j=0;j<3;j++) {
        const l=j*pitch, r=l+pitch;
        deep.panel(l,r,2.43,2.58,j===1 ? '#364c56' : '#26405a');
        deep.panel(l,r,head-1.18,head,'#39474b',.012);
        for (const y of [2.43,head-1.18]) {
          deep.ledge(l,r,y-.024,y+.024,metal,.058,shadow);
        }
      }
      for (let j=0;j<=3;j++) {
        const x=j*pitch;
        deep.ledge(x-.067,x+.067,sill,head,j%3 ? cream : metal,.21,stone);
        if (!light && j%3) deep.panel(x-.028,x+.028,sill,head,white,.22);
      }
      // Project a thin drip lip clear of the recessed three-light bay.
      ledge(left-.06,right+.06,.16,sill,cream,.093,stone);
      ledge(left-.09,right+.09,head,head+.085,cream,.182,stone);
      glazing(f,w-5.04,w-.8,.92,2.26,4,light);
      ledge(w-5.12,w-.72,2.26,2.39,cream,.45,stone);
    } else panel(0,w,bottom-datum,h,wall);
    panel(0,w,.01,.15,stone,.025);
    if (i===1 || i===5) {
      glazing(f,.15*w,.72*w,.86,2.32,3,light);
      ledge(.15*w-.1,.72*w+.1,.79,.86,cream,.12);
    }
    if (i===6) glazing(f,1.09,w-.28,.56,2.37,5,light);
    if (i===8) glazing(f,.18,w-.18,.11,2.78,6,light);
  };
  sides(frame,p,(f,i)=>{
    if (i===1) lowFace(north,i);
    if (i!==1 && i!==2 && i!==3) lowFace(f,i);
    if (i!==8 && i!==4) {
      f.ledge(0,f.w,h-.26,h,wall,.12,stone);
      if (!light) f.panel(0,f.w,h-.055,h,cream,.14);
    }
  });
  rear.panel(0,rear.w,bottom-datum,h,'#694940');
  pairedDoors(rear,rear.w/2-1.12,rear.w/2+1.12,.095,2.54,light);
  for (const side of [-1,1]) {
    const x=rear.w/2+side*2;
    rear.panel(x-.82,x+.82,.1,2.54,'#26405a',.028);
    rear.ledge(x-.82,x+.82,2.19,2.24,metal,.061,shadow);
    for (const d of [-.825,.825]) rear.ledge(x+d-.047,x+d+.047,.1,2.54,metal,.115,shadow);
  }
  const portico=[p[2],p[3],p[4],corner];
  // Keep the roof on the map, but turn the wall behind the covered
  // entrance back to the glazing. The open edges have a low sill.
  api.walkEdges(low,[p[0],p[1],corner,...p.slice(4),p[0]]);
  api.decks.push({id:record.id+':portico',kind:'step',pts:portico,y:datum+.09});
  slab(portico,datum+.09,stone);
  for (const [a,b] of [[corner,p[2]],[p[2],p[3]],[p[3],p[4]]]) {
    strip(a,b,bottom,datum+.09,stone);
  }
  // The district slab helper always makes an upward-facing surface.
  // Reverse the underside triangles to close the recess from street level.
  for (const i of [0,2,1,0,3,2]) api.vertex(portico[i],datum+h-.26,'#886859');
  strip(corner,p[2],datum+h-.26,datum+h,wall);
  slab([...p.slice(0,5),front.xy(left),front.xy(left,-inset-balcony),front.xy(right,-inset-balcony),
    front.xy(right),...p.slice(5)],datum+h,low.roof);

  // The low fascia turns the corner at the entrance. Keep the cap of
  // each rail continuous to the next post, including on the landward deck.
  function rail(f) {
    const {w,ledge,panel}=f;
    const n=Math.ceil(w/1.75), steel='#81969e';
    // Both faces are visible across the deck and through the other rails.
    const bar=(l,r,y,z,color,out)=>{
      ledge(l,r,h+y,h+z,color,out);
      panel(r,l,h+y,h+z,color);
    };
    bar(0,w,0,.24,wall,.058);
    bar(0,w,.24,.278,cream,.076);
    bar(0,w,.91,.957,steel,.051);
    for (const y of [.48,.69]) bar(0,w,y,y+.022,metal,.029);
    for (let j=0;j<=n;j++) {
      const x=.021+(w-.042)*j/n;
      bar(x-.021,x+.021,.278,.91,metal,.042);
      if (!light) bar(x-.037,x+.037,.278,.34,steel,.068);
    }
  }
  for (const i of [0,1,2,3,5,6]) rail(frame(p[i],p[i+1]));
  rail(frame(front.xy(8.08),p[5]));
  sides(frame,high.pts,(f,i)=>{
    const {w,panel,ledge}=f;
    if (i===2) {
      // The registered upper edge and the lower storey differ by millimetres.
      const offset=(x,y)=>strip(x,y,datum+h,datum+cap,high.wall);
      offset(high.pts[2],front.xy(left));
      offset(front.xy(right),high.pts[3]);
      front.panel(left,right,head,cap,high.wall);
    } else panel(0,w,h,cap,high.wall);
    ledge(0,w,cap-.12,cap,cream,.1,stone);
    if (i===0) glazing(f,.25,w-.26,h+.32,cap-.59,6,light);
    if (i===1 || i===3) {
      const l=w*.28, r=w*.71;
      glazing(f,l,r,h+.08,cap-.89,2,light);
      for (const x of [l,(l+r)/2,r]) ledge(x-.04,x+.04,h+.08,cap-.89,metal,.115,shadow);
      ledge(l-.1,r+.1,cap-.9,cap-.82,cream,.21,stone);
    }
  });
  slab(high.pts,datum+cap,high.roof);

  // Tile-paved waterside loggia between the two projecting wings, p. 70.
  const f=frame(p[8],p[9]), d=1.88;
  const floor=[p[7],p[0],p[9],p[8]];
  api.decks.push({id:record.id+':loggia',kind:'step',pts:floor,y:datum+.1});
  slab(floor,datum+.1,'#c08364');
  strip(p[7],p[0],bottom,datum+.1,stone);
  if (!light) {
    for (let x=.45;x<f.w-.15;x+=.45) {
      slab([f.xy(x,d),f.xy(x+.015,d),f.xy(x+.015),f.xy(x)],datum+.106,stone);
    }
    for (let y=.45;y<d;y+=.45) {
      slab([f.xy(0,y+.015),f.xy(f.w,y+.015),f.xy(f.w,y),f.xy(0,y)],datum+.107,stone);
    }
  }
  // Carry the roof and guard right to the two surveyed wing corners.
  slab(floor,datum+h,low.roof);
  strip(p[7],p[0],datum+h-.16,datum+h,cream);
  for (const i of [0,2,1,0,3,2]) api.vertex(floor[i],datum+h-.16,stone);
  rail(frame(p[7],p[0]));
  for (const x of [.19,f.w-.19]) {
    const post=frame(f.xy(x-.08,d-.16),f.xy(x+.08,d-.16));
    post.ledge(0,post.w,.1,h-.16,cream,.16,stone);
    const a=post.xy(0,0);
    api.walkEdges(low,[a,post.xy(post.w,0),post.xy(post.w,.16),post.xy(0,.16),a]);
  }
}

// The guide gives painted, colourless glass bricks. The View Book plate
// contrasts cool green wings, a yellow band and a red and orange shaft.
function glassBlock(record,datum,bottom,api) {
  const {light,slab}=api, frame=facadeFrame(datum,api);
  const [base,tower]=record.parts, p=base.pts, h=base.height_m, top=tower.height_m;
  const edge=10*.3048;
  // Sanborn scan 4’s broken line between the 10 and 16 foot roofs, expressed in
  // the shaft's own frame. The two roof rings share the same stepped joint.
  const [a,b,,d]=tower.pts;
  const onPlan=(x,y)=>a.map((v,i)=>v+(b[i]-v)*(152-x)/36+(d[i]-v)*(y-5896)/43);
  const seam=[[192,5884],[178,5884],[178,5870],[159,5870],
    [159,5856],[100,5856],[100,5870],[81,5870],[81,5884],[60,5884],[60,5905]]
    .map(([x,y])=>onPlan(x,y));
  const front=[...p.slice(2,8),...seam];
  const back=[...p.slice(7),p[0],p[1],p[2],...seam.slice().reverse()];
  const sill='#386771', cool='#6c9896', pale='#c2cc8d', gold='#f5ba50';
  function blocks(f,y0,y1,color,upper) {
    const {w,panel}=f;
    panel(0,w,y0,y1,color);
    panel(0,w,y1-.078,y1,sill,.018);
    const band=y1-Math.min(1.32,(y1-y0)*.45);
    panel(.02,w-.02,band,y1-.08,upper,.02);
    // The View Book shows pale upright returns at the ends of the
    // long blue-green panels. Keep the glass finish behind the joints.
    if(w>3) {
      const margin=Math.min(.57,w*.074);
      for(const x of [0,w-margin]) {
        panel(x,x+margin,y0,band,cool,.012);
        panel(x,x+margin,band,y1-.08,'#b9cfb9',.025);
      }
    }
    // T-4624. The guide calls the blocks colourless glass painted on the inside, each about
    // a paving brick. No two took the paint alike: a scatter of blocks a tone lighter or
    // deeper breaks up what read on a phone as one flat tinted sheet.
    const cw=light ? .58 : .29, ch=light ? .292 : .146, across=Math.max(1,Math.round(w/cw));
    const tones=color===cool ? ['#608885','#b9cfb9','#608885','#467477'] :
      color==='#467477' ? ['#608885','#6c9896','#608885','#b9cfb9'] : ['#467477','#6c9896','#6c9896','#b9cfb9'];
    const lifts=upper===gold ? ['#c2cc8d','#e2a13f'] : upper===pale ? ['#b9cfb9','#f5ba50'] : ['#c2cc8d','#6c9896'];
    const [ox,on]=f.xy(0);
    for(let row=0;y0+(row+1)*ch<y1-.08;row++) for(let j=0;j<across;j++) {
      const q=Math.sin((ox+j*7.13+row*31.7)*12.9898+on*78.233)*43758.5453, chance=q-Math.floor(q);
      if(chance>(light ? .36 : .30)) continue;
      const y=y0+row*ch, set=y>=band ? lifts : tones;
      if(y<band && y+ch>band) continue;
      panel(j*w/across,(j+1)*w/across,y,y+ch,set[Math.floor(chance*997)%set.length],y>=band ? .027 : .016);
    }
    // Retain the glass courses across each wall, even when the
    // hairline joints are grouped for the more distant view.
    const pitch=light ? .58 : .29;
    const n=Math.max(1,Math.round(w/pitch));
    for (let j=0;j<n;j++) {
      const x=j*w/n;
      panel(x,x+(light ? .028 : .017),y0,y1-.08,sill,.032);
      if (!light && j%4===0) panel(x+.02,x+.047,y0,y1-.08,'#b8d5cd',.033);
    }
    const course=light ? .292 : .146;
    for(let y=y0+course;y<y1-.09;y+=course) {
      panel(0,w,y,y+(light ? .02 : .012),sill,.037);
      if(!light && y>band)panel(0,w,y+.012,y+.023,'#e3e4c6',.039);
    }
  }
  // The outer ring descends towards the water. Omit its buried walls.
  sides(frame,back,(f,i)=>{
    if (i<back.length-seam.length-1) blocks(f,bottom-datum,edge,cool,'#b9cfb9');
  });
  slab(back,datum+edge,'#729691');
  sides(frame,front,(f,i)=>{
    if (i===2) return; // Continuous shaft down to the entrance.
    blocks(f,i<5 ? bottom-datum : edge,h,i%2 ? '#467477' : '#608885',i===1 || i===3 ? gold : pale);
  });
  slab(front,datum+h,base.roof);
  // Upper left of View Book leaf 47. The dark centre rises above
  // progressively lower red and orange shoulders. The guide's 50 feet
  // applies to the highest point. The intermediate drops are estimates.
  const orange='#e26230', vermilion='#bc3824', shoulder=top-.97;
  sides(frame,tower.pts,(f,i)=>{
    const {panel,ledge,w}=f, mid=w/2;
    const front=i===2, flank=i===1||i===3;
    const y=front ? 2.69 : h, baseY=front ? bottom-datum : h;
    panel(0,w,y,shoulder,orange);
    // The yellow field on the exposed return stops well below the
    // crown. A red border rises beside it and turns across its head.
    const field=flank ? top*.75 : shoulder-.26;
    const l=mid-1.03, r=mid+1.03;
    if(front) {
      panel(l,r,baseY,.04,stone);
      for(const [start,end] of [[0,l],[r,w]]) {
        panel(start,end,baseY,y,orange);
        panel(start,end,.1,y,gold,.02);
      }
    }
    const fieldLeft=i===3 ? w*.32 : .12;
    const fieldRight=i===1 ? w*.68 : w-.12;
    panel(fieldLeft,fieldRight,y,field,gold,.02);
    // The ledges show the edge of the field when seen along the path.
    if(flank) {
      const x=i===1 ? fieldRight : fieldLeft-.22;
      ledge(x,x+.22,h,field+.22,vermilion,.105);
      ledge(fieldLeft,fieldRight,field,field+.22,vermilion,.105);
      panel(.12,w-.12,shoulder-.57,shoulder-.2,gold,.02);
      ledge(.47,w-.47,shoulder-.2,shoulder,vermilion,.06);
    }
    for(const x of [.12,w-.47])ledge(x,x+.35,baseY,shoulder,vermilion,.16,orange);
    // A common paving-brick module continues up the painted shaft.
    // Keep the bed joints visible in Light and group three courses.
    const pitch=light ? .438 : .146;
    const joint=light ? .022 : .012;
    for(let j=1;j*pitch<shoulder-.09;j++) {
      const row=j*pitch;
      if(row>=y) panel(0,w,row,row+joint,'#c87833',.045);
      else if(front) {
        panel(0,l,row,row+joint,'#c87833',.045);
        panel(r,w,row,row+joint,'#c87833',.045);
      }
    }
    if(!light)for(let x=.29;x<w-.12;x+=.29) {
      panel(x,x+.012,front && (x<l-.012 || x>r) ? .1 : y,shoulder-.09,'#ce8135',.04);
    }
    if(!front)return;
    for(const sign of [-1,1]) {
      const x=mid+sign*1.44;
      ledge(x-.34,x+.34,0,shoulder-.14,orange,.39,vermilion);
      panel(x-.32,x-.20,.11,shoulder-.34,'#fa9855',.4);
      if(!light)for(let v=.146;v<shoulder-.16;v+=.146) {
        panel(x-.34,x+.34,v,v+.012,'#c54d28',.411);
      }
    }
    // Close the exposed back of each blade. Only the central one
    // reaches the guide height, so it also reads in silhouette.
    const crown=top-.45;
    ledge(mid-.88,mid+.88,2.91,crown,'#9a3121',.46,vermilion);
    panel(mid+.88,mid-.88,shoulder,crown,vermilion);
    ledge(mid-.28,mid+.28,2.91,top,'#474967',.62,'#72342e');
    panel(mid+.28,mid-.28,crown,top,'#72342e');
    panel(mid+.21,mid+.27,2.93,top-.03,'#828095',.63);
    // Guide p. 70 identifies the nursery exhibit. A row of flower
    // pots behind the glass and a short block sample wall suggest it.
    const {front:door,back:display}=displayBay(api,datum,f,l,r,.04,y,1.52,'#375053');
    displayDoors(door,.04,y,'#436768',light);
    display.ledge(.14,1.92,.04,.68,'#426066',.56);
    display.ledge(.1,1.96,.68,.75,pale,.63);
    for(let j=0;j<4;j++) {
      const x=.36+.445*j;
      display.ledge(x-.129,x+.129,.75,.96,'#985538',.4);
      display.ledge(x-.148,x+.148,.93,.98,'#bf7650',.43);
      const top=j%2 ? 1.26 : 1.41;
      display.ledge(x-.104,x+.104,.98,top,'#3a683b',.32);
      display.ledge(x-.058,x+.058,top-.09,top+.048,j%2 ? gold : red,.37);
    }
    for(let j=0;j<6;j++) {
      const x=.17+j*.29;
      display.panel(x,x+.277,1.73,1.87,[cool,pale,gold][j%3],.08);
    }
    // The three pale lines in the shaded transom have a dark surround.
    ledge(mid-1.38,mid+1.38,2.69,2.91,vermilion,.89,shadow);
    panel(mid-1.38,mid+1.38,2.73,2.81,shadow,.902);
    ledge(mid-.67,mid+.67,2.30,2.62,shadow,.13,metal);
    for(let j=0;j<3;j++) {
      ledge(mid-.58,mid+.58,2.33+j*.1,2.38+j*.1,cream,.16,stone);
    }
  });
  slab(tower.pts,datum+shoulder,tower.roof);
}

// East entrance facing the model houses. On p. 67 the canopy occupies
// roughly 31% of the width of the end wall and the stair occupies 55%.
// T-4603. The hall's plain sides and rear, which no picture on file shows, in
// the entrance's own terms: the guide's white and orange (p. 224), pilasters
// like its shoulders, and shallow orange slots between slim white fins. `from`
// and `to` limit the work to the length of wall a visitor can stand before.
function hallSide(f,frame,datum,foot,h,light,{from=0,to=f.w,doors=null}={}) {
  const {ledge,panel,xy}=f, orange='#cf6a30', wide=to-from;
  ledge(from,to,Math.max(foot,.001),.46,orange,.09,'#a9542a');
  ledge(from,to,h-.62,h-.3,orange,.07,'#a9542a');
  if (wide<5) return;
  const n=Math.max(1,Math.round(wide/6.2)), pitch=wide/n;
  const mid=doors==null ? -1 : Math.min(n-1,Math.max(0,Math.floor((doors-from)/pitch)));
  for (let i=0;i<=n;i++) {
    const x=Math.min(to-.34,Math.max(from+.34,from+i*pitch));
    ledge(x-.34,x+.34,.46,h-.02,white,.26,stone);
  }
  for (let i=0;i<n;i++) {
    const c=from+(i+.5)*pitch, half=pitch/2-.34, low=i===mid ? 3.35 : 1.5;
    // Slots of shadow between the fins, as over the entrance.
    panel(c-1.32,c+1.32,low,h-1.15,'#b9622c',.02);
    for (const u of [-1.32,-.44,.44,1.32]) ledge(c+u-.13,c+u+.13,low-.12,h-1.03,white,.24,stone);
    if (!light) for (const y of [2.6,4.9,7.2]) if (y<h-1.3) {
      for (const [a,b] of [[c-half,c-1.5],[c+1.5,c+half]]) panel(a,b,y,y+.035,stone,.012);
    }
    if (i===mid) {
      pairedDoors(f,c-1.9,c-.05,.03,2.72,light);
      pairedDoors(f,c+.05,c+1.9,.03,2.72,light);
      // A marquee with the bowed lip of the main one, over an exit.
      const steps=light?6:12, bow=u=>.95+.45*(1-(u/2.35)**2);
      for (let k=0;k<steps;k++) {
        const u=-2.35+4.7*k/steps, v=-2.35+4.7*(k+1)/steps;
        const lip=frame(xy(c+u,bow(u)),xy(c+v,bow(v)));
        lip.panel(0,lip.w,2.86,3.2,'#271f22',0);
        lip.panel(0,lip.w,2.82,2.87,orange,.004);
        f.canopy(c+u,c+v,bow(u),bow(v),2.86,3.2);
      }
      for (const e of [-1,1]) f.cheek(c+e*2.35,bow(2.35),2.86,3.2,e);
    } else if (!light) ledge(c-1.5,c+1.5,1.3,1.4,stone,.3,shadow);
  }
}

function planningHall(record,datum,bottom,api) {
  const {light,slab,strip,decks}=api, frame=facadeFrame(datum,api);
  const word=signWriter(datum,api);
  for (const [j,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    sides(frame,pts,(f,i)=>{
      const {panel,ledge,xy,w}=f;
      panel(0,w,h-.115,h,'#916b4c',.035);
      if (j!==0 || i!==1) {
        panel(0,w,bottom-datum,h,white);
        const wall={...f,
          canopy(a,b,d,e,lo,hi) {
            const [p,q,r,s]=[xy(a),xy(b),xy(b,e),xy(a,d)];
            slab([p,q,r,s],datum+hi,stone);
            for (const v of [p,r,s,p,q,r].reverse()) api.vertex(v,datum+lo,'#f0e2c4');
          },
          cheek(x,d,lo,hi,e) {
            if (e>0) strip(xy(x,d),xy(x),datum+lo,datum+hi,'#271f22');
            else strip(xy(x),xy(x,d),datum+lo,datum+hi,'#271f22');
          }};
        const foot=bottom-datum;
        // The west gallery covers the first half of the main hall's south side.
        if (j===0 && i===0) hallSide(wall,frame,datum,foot,h,light,{from:joint(pts,record.parts[1].pts),doors:w-9});
        else if (j===1 && i===0) hallSide(wall,frame,datum,foot,h,light,{to:w,doors:w*.42});
        else if (!(j===1 && i===1)) hallSide(wall,frame,datum,foot,h,light,{});
        // The south face belongs to the Gas Industry wing. Keep both
        // galleries plain and place service doors only on their outer walls.
        if ((j===1 && i===3) || (j===0 && i===7)) {
          glazing(f,w/2-2.4,w/2+2.4,.03,3.4,4,light);
          ledge(w/2-3,w/2+3,3.4,3.6,stone,.74,shadow);
        }
        return;
      }
      const mid=w/2, opening=w*.157;
      const jamb=3*2.38/2;
      panel(0,mid-jamb,bottom-datum,h,cream);
      panel(mid+jamb,w,bottom-datum,h,cream);
      panel(mid-jamb,mid+jamb,bottom-datum,.5,stone);
      panel(mid-jamb,mid+jamb,3.02,h,cream);
      const {back}=displayBay(api,datum,f,mid-jamb,mid+jamb,.5,3.02,2.1,'#353638');
      // Home equipment and building materials appear in the guide on
      // p. 67. The arrangement in the vestibule is a reconstruction.
      for(const side of [-1,0,1]) {
        const x=jamb+2.38*side;
        back.ledge(x-.88,x+.88,.5,.72,'#593d33',1.01);
        back.ledge(x-.9,x+.9,.72,.78,'#ac845e',1.04);
        if(side===0) {
          for(let k=-2;k<=2;k++) {
            const u=x+.28*k;
            back.ledge(u-.12,u+.12,.78,2.28,k%2 ? '#95775e' : '#7a6655',.36,shadow);
          }
        } else {
          back.ledge(x-.38,x+.38,.78,2.22,'#a1a08b',.83,metal);
          back.ledge(x-.335,x+.335,.98,2.17,'#c2b895',.86);
          back.ledge(x-.29,x-.105,1.68,1.733,metal,.926);
        }
      }
      // Low hedges flank the steps in the guide photograph.
      const [u,v]=xy(0),[r,t]=xy(1), angle=Math.atan2(v-t,r-u)*180/Math.PI;
      for(const side of [-1,1]) {
        for(let i=0;i<8;i++) {
          const x=mid+side*(w*.275+.36+i*.68);
          const [e,n]=xy(x,.53);
          api.topiary?.push(['topiary',e,n,.83+.047*(i%3),angle,'#34452d',.39,.32,api.ground(e,n)]);
        }
      }
      // On the landing the two projecting piers sit in front of the
      // door line. Follow their returns without changing the roof outline.
      const entry=[pts[0],pts[1]];
      for (const side of [-1,1]) {
        const x=mid+side*opening;
        ledge(x-.41,x+.41,.04,h,white,.42,stone);
        entry.push(xy(x-.41),xy(x-.41,.42),xy(x+.41,.42),xy(x+.41));
      }
      api.walkEdges(part,[...entry,...pts.slice(2),pts[0]]);
      for (const side of [-1,0,1]) {
        const x=mid+side*2.38;
        displayDoors(frame(xy(x-.997),xy(x+.997)),.5,3.02,'#302b28',light);
        for (const d of [-1.1,1.1]) {
          ledge(x+d-.107,x+d+.107,.5,3.14,'#342e2a',.22,'#302322');
        }
        ledge(x-1.2,x+1.2,3.02,3.14,'#382d26',.22,shadow);
      }
      // Secondary shoulders and the dark horizontal edge of the pale roof.
      for (const side of [-1,1]) {
        const x=mid+side*(opening+1.19);
        ledge(x-.78,x+.78,.02,h-.02,white,.225,stone);
        ledge(x-.78,x+.78,h-.11,h,stone,.252,shadow);
      }
      // Five fins above the doors. The guide shows a series of bright
      // faces and deep shadows. The View Book suggests ochre in the slots.
      panel(mid-opening,mid+opening,3.56,h,'#aa6524',.04);
      for (let n=-2;n<=2;n++) {
        const x=mid+n*1.12;
        ledge(x-.3,x+.3,3.56,h,white,1.02,'#aa6d28');
        if (!light) ledge(x-.265,x+.265,3.59,h-.03,cream,1.043,stone);
      }
      // Slightly bowed marquee, with the lettering following its lip.
      const bow=x=>1.06+.72*(1-((x-mid)/opening)**2);
      const lip={xy:(x,d)=>xy(x,bow(x)+d)};
      const steps=light ? 7 : 16;
      for (let k=0;k<steps;k++) {
        const x=mid-opening+2*opening*k/steps;
        const x2=mid-opening+2*opening*(k+1)/steps;
        const a=lip.xy(x,0), b=lip.xy(x2,0);
        const enamel='#271f22';
        strip(a,b,datum+3.14,datum+3.59,enamel);
        strip(a,b,datum+3.1,datum+3.14,'#805b3c');
        slab([a,b,xy(x2),xy(x)],datum+3.59,stone);
        if (!k) strip(xy(x),a,datum+3.1,datum+3.59,enamel);
        if (k===steps-1) strip(b,xy(x2),datum+3.1,datum+3.59,enamel);
        for (const v of [xy(x),xy(x2),b,xy(x),b,a]) api.vertex(v,datum+3.1,shadow);
      }
      // Guide, p. 67. Pale, broad caps read against a dark curved
      // surround. Vary advance to close the space around the narrow I.
      const label='HOME PLANNING HALL';
      const widths=Array.from(label,c=>c===' ' ? .59 : c==='I' ? .47 : 1.16);
      // Blunt mitres keep the heavy strokes within the dark band.
      const stems=[[[.095,0],[.095,1]],[[.805,0],[.805,1]]];
      const glyphs={
        H:[...stems,[[.095,.5],[.805,.5]]],
        M:[...stems,[[.08,.92],[.45,.47],[.82,.92]]],
        N:[...stems,[[.09,.91],[.81,.09]]],
        A:[[[.025,.052],[.354,.92],[.546,.92],[.875,.052]],[[.2,.29],[.7,.29]]],
        L:[[[.1,1],[.1,.124],[.81,.124]]],
        E:[[[.82,.876],[.1,.876],[.1,.124],[.82,.124]],[[.1,.5],[.69,.5]]],
      };
      const span=widths.reduce((a,b)=>a+b,0);
      const size=.363, stretch=opening*1.87/span;
      let pen=-span/2;
      for (let j=0;j<label.length;j++) {
        const x=pen+widths[j]/2;
        word({xy:(t,d)=>lip.xy(mid+stretch*(x+t/size-.45),d)},label[j],0,3.183,size,white,
          {depth:.072,radius:.13,glyphs});
        pen+=widths[j];
      }
      // Three pale downlights appear under the fascia.
      for (const side of [-1,0,1]) {
        const x=mid+side*2.21, y=bow(x)-.52;
        const lamp=frame(xy(x-.19,y),xy(x+.19,y));
        lamp.ledge(0,.38,3.03,3.1,metal,.29);
        lamp.ledge(.036,.344,2.982,3.03,'#f7edd2',.26);
      }
      for (let k=0;k<4;k++) {
        const run=2.5-.34*k;
        const half=w*.275, back=k===3 ? 0 : 2.5-.34*(k+1);
        const a=xy(mid-half,run), b=xy(mid+half,run);
        const c=xy(mid+half,back),d=xy(mid-half,back);
        const y=datum+.125*(k+1);
        strip(a,b,k ? y-.125 : bottom,y,stone);
        strip(b,c,bottom,y,stone);
        strip(d,a,bottom,y,stone);
        const pts=[a,b,c,d];
        slab(pts,y,white);
        decks.push({id:record.id+':approach:'+k,kind:'step',pts,y});
      }
      // The photograph shows four tall bare poles with stepped finials.
      for (const t of [.025,.19,.81,.975]) {
        const x=w*t;
        const post=frame(xy(x-.052,.13),xy(x+.052,.13));
        post.ledge(0,post.w,0,h+2.35,metal,.105);
        post.panel(post.w,0,0,h+2.35,metal);
        for (let k=0;k<3;k++) {
          const y=h+1.94+.19*k;
          post.ledge(-.081,post.w+.081,y,y+.068,metal,.17);
        }
      }
    });
    slab(pts,datum+h,part.roof);
  }
}

// The rounded east face and shallow side galleries are traced on Sanborn scan 3.
// The View Book shows a cream drum between two red-and-white checkerboards.
function johnsManville(record,datum,bottom,api) {
  const {light,slab}=api, frame=facadeFrame(datum,api);
  const [drum,...wings]=record.parts;
  const h=drum.height_m, p=drum.pts;
  // This group alone has clockwise plan rings in the fair trace.
  const curve=p.slice().reverse();
  // Use shared offsets at the gallery's outer edge. Simply projecting a
  // separate ledge on each chord leaves a wedge of sky at every joint.
  const rim=curve.map((a,i)=>{
    if (!i || i===curve.length-1) return a;
    const left=frame(curve[i-1],a);
    const right=frame(a,curve[i+1]);
    const u=left.xy(left.w,2.02),v=right.xy(0,2.02);
    return u.map((e,k)=>(e+v[k])/2);
  });
  sides(frame,curve,(f,i)=>{
    const {panel,ledge,w}=f;
    panel(0,w,bottom-datum,h,white);
    panel(0,w,h-.17,h,red,.034);
    if (i===15) {
      // T-4603. The flat back over the low gallery, which no picture shows:
      // the entrance's gridded lights and red frames, between white piers.
      const low=wings[2].height_m;
      ledge(0,w,h-.62,h-.4,red,.08,shadow);
      for (const x of [.3,w-.3]) ledge(x-.3,x+.3,0,h,cream,.22,stone);
      const n=3, span=(w-1.4)/n;
      for (let k=0;k<n;k++) {
        const l=.7+k*span+.42, r=.7+(k+1)*span-.42;
        glazing(f,l,r,low+.75,h-1.35,4,light);
        for (const x of [l-.08,r]) ledge(x,x+.08,low+.7,h-1.3,'#823b2b',.16,stone);
        for (const y of [low+.66,h-1.35]) ledge(l-.08,r+.08,y,y+.12,'#823b2b',.18,stone);
        for (let q=1;q<4;q++) {
          const y=low+.75+(h-2.1-low)*q/4;
          ledge(l,r,y-.03,y+.03,cream,.13,stone);
        }
        if (k) ledge(.7+k*span-.2,.7+k*span+.2,low,h-.62,white,.2,stone);
      }
      return;
    }
    if ((i>=1 && i<=5) || (i>=9 && i<=13)) {
      const a=curve[i], b=curve[i+1], c=rim[i], d=rim[i+1];
      const lo=datum+2.67, hi=datum+2.88;
      slab([c,d,b,a],hi,cream);
      for (const v of [a,b,d,a,d,c]) api.vertex(v,lo,'#956b51');
      api.strip(c,d,lo,hi,cream);
      if (i===1 || i===9) api.strip(a,c,lo,hi,stone);
      if (i===5 || i===13) api.strip(d,b,lo,hi,stone);
      const outer=frame(c,d);
      const post=frame(outer.xy(.04,-.23),outer.xy(.21,-.23));
      post.ledge(0,post.w,0,2.69,white,.17,stone);
    }
  });
  slab(p,datum+h,drum.roof);
  // Follow the chords with the lettering even in the low-detail scene.
  const arc={xy(x,d) {
    const u=x/3.06+7.5, i=Math.floor(u);
    const face=frame(p[15-i],p[14-i]);
    return face.xy(face.w*(u-i),d);
  }};
  const label='JOHNS-MANVILLE', size=1.15;
  signWriter(datum,api)(arc,label,-8.55,h-1.83,size,red,
    {width:17.1,gap:.207,depth:.164});
  for (const side of [-1,1]) {
    const start=side<0 ? -4 : 0;
    const f=frame(arc.xy(start,1.04),arc.xy(start+4,1.04));
    const {panel,ledge,w}=f;
    // Each paired entrance stands in front of the curved drum.
    // Fit two layers of returns within that available depth.
    panel(0,.37,bottom-datum,7.94,cream);
    panel(w-.37,w,bottom-datum,7.94,cream);
    panel(.37,w-.37,bottom-datum,.02,stone);
    panel(.37,w-.37,2.55,2.8,cream);
    panel(.37,w-.37,7.8,7.94,cream);
    ledge(.22,w-.22,2.55,2.75,red,.39,shadow);
    const blue='#26415d';
    const {front:doors,back:display}=displayBay(api,datum,f,.37,w-.37,.02,2.55,.64,'#413a33');
    // Materials exhibited on the ground floor, guide p. 71.
    display.ledge(.16,display.w-.16,.02,.71,'#7c6959',.38);
    for(let j=0;j<5;j++) {
      const x=display.w/2+(j-2)*.49;
      display.ledge(x-.221,x+.221,.78,1.93,
        ['#a69f90','#8d6351','#625b56','#726857','#a48872'][j],.15,shadow);
    }
    const jamb=doors.w*.205;
    for(const [l,r] of [[0,jamb],[doors.w-jamb,doors.w]]) {
      doors.panel(l,r,.02,2.55,blue,.026);
      doors.ledge(l+.042,r-.042,.24,2.3,'#294c6b',.051,blue);
    }
    displayDoors(frame(doors.xy(jamb),doors.xy(doors.w-jamb)),.02,2.55,blue,light);
    const {front:grid,back:lights}=displayBay(api,datum,f,.37,w-.37,2.8,7.8,.41,'#482823');
    // The projecting grille divides the lights in both detail tiers.
    // Leave the extra horizontal bars off the glazing at the rear.
    glazing(lights,.12,lights.w-.12,2.9,7.69,4,true,.028);
    for(const x of [0,grid.w-.08]) grid.ledge(x,x+.08,2.8,7.8,'#823b2b',.104,stone);
    for(const y of [2.8,7.66]) grid.ledge(0,grid.w,y,y+.14,'#823b2b',.12,stone);
    for(let j=1;j<=5;j++) {
      const y=2.89+j*.8;
      grid.ledge(.07,grid.w-.07,y,y+.055,cream,.083,stone);
    }
    for(let j=1;j<4;j++) {
      const x=.12+(grid.w-.24)*j/4;
      grid.ledge(x-.051,x+.051,2.91,7.69,white,.15,stone);
    }
    ledge(0,.29,0,7.94,cream,.29,stone);
    ledge(w-.29,w,0,7.94,cream,.29,stone);
    const left=f.xy(0),right=f.xy(w), back=arc.xy(start+4,-.15), sideBack=arc.xy(start,-.15);
    if (side<0) api.strip(sideBack,left,bottom,datum+7.94,stone);
    else api.strip(right,back,bottom,datum+7.94,stone);
    slab([left,right,back,sideBack],datum+7.94,cream);
  }
  for (const [i,wing] of wings.entries()) {
    const top=wing.height_m;
    sides(frame,wing.pts.slice().reverse(),f=>{
      const {panel,w}=f;
      panel(0,w,bottom-datum,top,white);
      if (i===2) {
        const {ledge}=f;
        ledge(0,w,top-.42,top-.2,red,.09,shadow);
        ledge(0,w,.001,.4,'#26415d',.07,shadow);
        if (w<6) return;
        // The blue doors of the front, under a thin red hood, and the
        // checkerboard of the side wings at either end of the wall.
        pairedDoors(f,w/2-1.9,w/2-.05,.02,2.6,light);
        pairedDoors(f,w/2+.05,w/2+1.9,.02,2.6,light);
        for (const x of [w/2-2.12,w/2+1.9]) ledge(x,x+.22,.02,2.7,'#26415d',.14,'#1c3047');
        ledge(w/2-2.3,w/2+2.3,2.7,2.86,red,.95,cream);
        for (const e of [0,1]) for (let row=0;row<3;row++) for (let col=0;col<3;col++) {
          if ((row+col)%2) continue;
          const x=e ? w-.12-3*1.15+col*1.15 : .12+col*1.15;
          panel(x,x+1.15,.45+row*1.17,.45+(row+1)*1.17,red,.012);
        }
        return;
      }
      const n=Math.max(1,Math.round(4*w/top));
      for (let row=0;row<4;row++) {
        for (let col=row%2;col<n;col+=2) {
          panel(col*w/n,(col+1)*w/n,row*top/4,(row+1)*top/4,red,.012);
        }
      }
    });
    slab(wing.pts,datum+top,wing.roof);
  }
}

// Home Planning Group, guide pages 67–72 and 225–226. Edge numbers use
// the registered rings in the traces. Heights above the first roof and
// the roof rooms are estimates. See MODEL-HOMES.md for the seam.
const houses={
  // entrance edge, lower eaves, number of complete storeys
  sample_residence_a:[3,3.77,1],
  sample_residence_b:[5,3.29,1],
  sample_residence_c:[4,3.39,1],
  sample_residence_d:[4,3.02,1],
  home_planning_residence:[16,3.962,1],
  common_brick_house:[4,9.42,3],
  armco_ferro_house:[0,6.26,2],
  general_houses:[0,3.53,1],
  design_for_living:[0,6.12,2],
  stransteel_house:[0,3.18,1],
};

// Small shrubs beneath the windows leave the entrance and walk clear.
function shrubs(api,face,datum,id) {
  const [u,v]=face.xy(0),[a,b]=face.xy(1);
  const yaw=Math.atan2(v-b,a-u)*180/Math.PI;
  function plant(x,out,h,w) {
    const [e,n]=face.xy(x,out);
    api.topiary?.push(['topiary',e,n,h,yaw,'#365729',w,.3,datum+.04]);
  }
  // Guide p. 72. A pair of borders runs out from the Common Brick
  // porch. Keep the taller end plants well to either side of the door.
  if(id==='common_brick_house') {
    for(const x of [.59,face.w-.59]) {
      for(let i=0;i<5;i++) plant(x,.42+i*.44,i===4 ? .74 : .39+.06*(i%2),.36);
    }
    return;
  }
  // Low groups at the wide windows and upright accents on the enamel
  // house. Vary the outlines without encroaching on the center walk.
  if(id==='design_for_living'||id==='stransteel_house'||id==='armco_ferro_house') {
    if(id==='armco_ferro_house'){
      // Flank the glazed garage without placing shrubs in the opening.
      for(const x of [.23,2.86,face.w-2.74,face.w-.09])plant(x,.52,1.35,.36);
      for(const x of [.74,1.21,1.68,2.15])plant(x,.42,.37,.38);
      return;
    }
    for(const side of [0,1]) {
      for(let i=0;i<5;i++) {
        const x=.55+i*.48;
        plant(side?face.w-x:x,.44+.07*((i+side)%2),.32+.09*((i+side)%3),.38);
      }
    }
    return;
  }
  for(const t of [.13,.87]) plant(face.w*t,.39,t<.5 ? .81 : .63,.27);
}

// The front windows in the guide plate (p. 72) run from narrow vertical
// pairs to a continuous bank around the Masonite dining doors. These
// settings describe one side of the entrance. Counts and offsets are
// estimates within the existing map edges, see GUIDE-HOME-DETAIL.md.
const frontWindows={
  // groups, fraction glazed per group, panes, rails, sill, trim
  sample_residence_a:       [1,.974,8,2,.46,cream],
  sample_residence_b:       [1,.89, 3,1,.63,metal],
  sample_residence_c:       [1,.82, 2,0,.49,'#805438'],
  sample_residence_d:       [2,.64, 2,3,.86,'#af845e'],
  home_planning_residence:  [2,.50, 1,2,.81,'#614b3e'],
  common_brick_house:       [1,.93, 2,3,.48,'#373b41'],
  armco_ferro_house:        [1,.61, 4,4,.80,'#f3eee0'],
  general_houses:           [2,.75, 3,1,.77,metal],
  design_for_living:        [1,.86, 4,0,.62,metal],
  stransteel_house:         [2,.56, 1,1,.68,'#574537'],
};

// Keep an opaque glass return behind each opening. The reveal lets the
// visitor see past the sash to the curtains and furniture at an angle
// without blending or adding another material to the district tile.
function guideFront(f,frame,api,datum,foot,top,id,wall) {
  const {w,xy,panel,ledge}=f, {light,strip}=api;
  const [groups,ratio,panes,rails,sill,trim]=frontWindows[id];
  const lodge=id==='sample_residence_d', lumber=id==='sample_residence_c';
  const french=id==='sample_residence_a', brick=id==='common_brick_house';
  const mid=w/2, l=mid-.82, r=mid+.82;
  const enamel=id==='armco_ferro_house';
  const head=french ? 2.63 : enamel ? 2.46 : 2.39;
  const jamb=lodge ? '#704a34' : brick ? '#9a694e' : stone;

  // Cut the ground storey into piers, sill bands and heads. Keep the log
  // courses and mortar joints out of the openings, including the door.
  function pier(a,b,y0,y1) {
    if(b<=a || y1<=y0)return;
    panel(a,b,y0,y1,lodge ? '#835636' : wall);
    if(lodge)for(let y=.12;y<y1;y+=.236) {
      if(y+.15>y0)ledge(a,b,Math.max(y,y0),Math.min(y+.15,y1),'#a57952',.067,jamb);
    }
    if(brick && !light)for(let y=.095;y+.009<y1;y+=.095)
      if(y>=y0)panel(a,b,y,y+.009,'#dec29b',.011);
  }
  function recess(a,b,y0,y1,back) {
    strip(xy(a),xy(a,back),datum+y0,datum+y1,jamb);
    strip(xy(b,back),xy(b),datum+y0,datum+y1,jamb);
    strip(xy(a),xy(b),datum+y0,datum+y0,stone,xy(b,back),xy(a,back));
    strip(xy(a,back),xy(b,back),datum+y1,datum+y1,shadow,xy(b),xy(a));
  }
  const pitch=(l-.27)/groups;
  for(const right of [false,true]) {
    if(right && enamel) {
      // The garage takes the rest of this side.
      pier(r,mid+1.32,foot,top);
      continue;
    }
    let start=right ? r : 0;
    for(let k=0;k<groups;k++) {
      const x=(right ? r+.11 : enamel ? -.09 : .16)+pitch*(k+.5);
      const a=x-ratio*pitch/2,b=x+ratio*pitch/2;
      pier(start,a,foot,top);
      pier(a,b,foot,sill);
      pier(a,b,head,top);
      start=b;
      const back=-Math.min(.92,.44+(b-a)*.16);
      recess(a,b,sill,head,back);
      panel(a,b,sill,head,glass,back);
      panel(a,b,head-.29,head,'#738e9c',back+.01);
      // Small glimpses of the displays described on pp. 68–71. Moore's
      // study faced the porch. Grunsfeld exhibited interior wood panels.
      const room=frame(xy(a,back+.04),xy(b,back+.04));
      if(lumber || lodge) {
        const count=lodge ? 7 : 4;
        for(let j=0;j<count;j++)room.panel(j*room.w/count,(j+1)*room.w/count-.014,
          sill,head-.33,j%2 ? '#805035' : '#945f3f',.01);
      } else {
        const fold=Math.min(.21,room.w*.17);
        for(const edge of [0,room.w-fold]) {
          room.panel(edge,edge+fold,sill,head,'#a49a86',.075);
          if(!light)room.panel(edge+fold*.29,edge+fold*.56,sill,head,'#756f67',.11);
        }
      }
      if(id==='design_for_living' && right) {
        for(let j=0;j<3;j++) {
          const y=.84+j*.36;
          room.ledge(.24,room.w-.24,y,y+.044,'#684b36',.21);
          if(!light)for(let t=0;t<12;t++) {
            const u=.29+t*.107;
            room.panel(u,u+.089,y+.044,y+.25+.026*(t%4),
              ['#8d4d35','#504637','#cab37e'][(t+j)%3],.17);
          }
        }
      } else if(french && right) {
        // Dining bay opposite the lamp. The chairs stand closer to the
        // window than the table, so their outline moves against its edge.
        const cx=room.w*.33;
        room.ledge(cx-1.04,cx+1.04,.72,.79,'#ac855c',.22);
        for(const u of [cx-.49,cx+.49]) {
          for(const side of [-.19,.19])
            room.panel(u+side-.02,u+side+.02,sill,1.04,'#6b4935',.30);
          room.ledge(u-.21,u+.21,.93,1.04,'#8b6544',.31);
        }
      } else if(k===0 && (right ? id==='general_houses' :
                 french || id==='armco_ferro_house' || id==='home_planning_residence')) {
        const cx=room.w*(right ? .61 : .39), d=Math.min(.36,room.w*.33);
        const y=Math.max(.77,sill+.115);
        room.ledge(cx-d,cx+d,y-.065,y,'#614539',.24);
        for(const u of [cx-d+.05,cx+d-.05])
          room.panel(u-.018,u+.018,sill,y-.065,'#614539',.19);
        room.panel(cx-.023,cx+.023,y,y+.39,'#bd986a',.132);
        strip(xy(a+cx-d*.64,back+.18),xy(a+cx+d*.64,back+.18),datum+y+.35,datum+y+.62,
          '#edce98',xy(a+cx+d*.39,back+.18),xy(a+cx-d*.39,back+.18));
      }
      // Window frame and crossing bars sit ahead of the room surface.
      const sash=frame(xy(a,-.15),xy(b,-.15));
      for(let j=0;j<=panes;j++) {
        const u=(b-a)*j/panes;
        sash.ledge(Math.max(0,u-.024),Math.min(b-a,u+.024),sill,head,trim,.068,shadow);
      }
      for(let j=0;j<=rails+1;j++) {
        const y=sill+j*(head-sill)/(rails+1);
        sash.panel(0,b-a,Math.max(sill,y-.019),Math.min(head,y+.019),trim,.075);
      }
      ledge(a-.045,b+.045,sill-.081,sill,cream,.146,stone);
    }
    pier(start,right ? w : l,foot,top);
  }
  pier(l,r,foot,.052);
  pier(l,r,head,top);
  if(!enamel){
    ledge(0,l,.01,.17,trim,.101);
    ledge(r,w,.01,.17,trim,.101);
  }
  ledge(l,r,.01,.052,stone,.21);
  recess(l,r,.052,head,-.25);
  const door=frame(xy(l,-.25),xy(r,-.25));
  const split=french||brick ? .82 : 1.04;
  const kick=lodge||lumber ? 1.08 : french ? .19 : .34;
  door.panel(0,door.w,.052,head,trim);
  for(const [a,b] of [[0,split],[split,door.w]]) {
    door.panel(a+.06,b-.06,kick,head-.105,'#26405a',.016);
    if(french||lodge||brick) {
      const n=french ? 5 : 3;
      for(let j=1;j<n;j++) {
        const y=kick+j*(head-.105-kick)/n;
        door.panel(a,b,y-.018,y+.018,trim,.043);
      }
    }
    if(!light && (lodge||lumber))
      for(let u=a+.13;u<b-.1;u+=.12)door.panel(u,u+.018,.1,kick-.05,'#54392e',.022);
  }
  for(const u of [0,split,door.w])
    door.ledge(Math.max(u-.047,0),Math.min(u+.047,door.w),.052,head,trim,.079,shadow);
  const pull=frame(xy(l,-.136),xy(r,-.136));
  for(const u of french||brick ? [split-.096,split+.096] : [split-.103]) {
    for(const y of [.86,1.08])door.ledge(u-.019,u+.019,y,y+.04,metal,.114);
    pull.ledge(u-.019,u+.019,.86,1.12,'#d9c59d',.038,metal);
  }
  if(!enamel && !brick && !lodge && !french && id!=='design_for_living' && id!=='general_houses')
    ledge(l-.21,r+.21,2.43,2.55,wall,.72,trim);
}

// Kaufmann & Fabry, Official Guide p. 72. Rebori's two porches share a
// footprint, but only the lower one has the broad continuous bank of sash.
// The closed diagonal walls either side have a round light on that level.
function brickPorches(faces,frame,api,datum,foot,wall) {
  const {vertex,light,strip,slab}=api;
  const front=faces[4],{w,xy}=front;
  const floor=3.14;
  const buff='#e6caa0',cap='#f6ecd6',iron='#373e40';
  const course=(f,a,b,lo,hi)=>{
    if(b<=a || hi<=lo)return;
    f.panel(a,b,lo,hi,wall);
    if(light)return;
    for(let row=Math.max(1,Math.ceil(lo/.095));row*.095+.008<hi;row++){
      const y=row*.095;
      f.panel(a,b,y,y+.008,'#dfbe94',.008);
      // A few distinct headers break up the sunlit courses.
      const x=a+.13*((row*7)%19);
      if(!(row%3) && x+.12<b && y-.087>=lo)
        f.panel(x,x+.12,y-.087,y,row%2 ? '#be8c67' : '#d1a47e',.007);
    }
  };
  function casement(f,a,b,lo,hi,count,pale=false) {
    const z=-.19,ink=pale ? cap : iron;
    const recess=frame(f.xy(a,z),f.xy(b,z));
    strip(f.xy(a),f.xy(a,z),datum+lo,datum+hi,buff);
    strip(f.xy(b,z),f.xy(b),datum+lo,datum+hi,buff);
    strip(f.xy(a),f.xy(b),datum+lo,datum+lo,stone,f.xy(b,z),f.xy(a,z));
    strip(f.xy(a,z),f.xy(b,z),datum+hi,datum+hi,shadow,f.xy(b),f.xy(a));
    recess.panel(0,b-a,lo,hi,ink);
    const pitch=(b-a)/count;
    for(let k=0;k<count;k++) {
      const x=k*pitch+.046;
      recess.panel(x,x+pitch-.092,lo+.056,hi-.056,k%2 ? '#435966' : '#26405a',.015);
      if(!light)recess.panel(x,x+pitch-.092,hi-.39,hi-.056,'#506a75',.024);
      if(k)recess.ledge(k*pitch-.031,k*pitch+.031,lo,hi,ink,.077);
    }
    if(pale)for(const t of [1/3,2/3]) {
      const y=lo+t*(hi-lo);
      recess.ledge(0,b-a,y-.042,y+.042,cap,.092);
    }
    f.ledge(a-.055,b+.055,lo-.072,lo,cap,.12,stone);
  }
  function lights(f,lo,hi,banks) {
    let left=0;
    for(const [a,b,sill,head,count,pale] of banks){
      course(f,left,a,lo,hi);
      course(f,a,b,lo,sill);
      course(f,a,b,head,hi);
      casement(f,a,b,sill,head,count,pale);
      left=b;
    }
    course(f,left,f.w,lo,hi);
  }
  lights(front,floor,2*floor,[[.56,w-.56,3.39,5.61,6]]);
  lights(front,2*floor,3*floor,[[.72,1.68,6.37,8.48,1],[w-1.68,w-.72,6.37,8.48,1]]);
  // The two side openings have a recessed pane, deep reveal and raised
  // circular rim. Join each arc to the outer square without a backing wall.
  for(const i of [3,5]){
    const f=faces[i],x=f.w*.5,y=4.64,r=.59;
    lights(f,foot,floor,[[x-.57,x-.16,1.29,1.96,1],[x+.16,x+.57,1.29,1.96,1]]);
    course(f,0,x-r,floor,2*floor);
    course(f,x+r,f.w,floor,2*floor);
    course(f,x-r,x+r,floor,y-r);
    course(f,x-r,x+r,y+r,2*floor);
    const steps=light ? 16 : 32;
    for(let k=0;k<steps;k++){
      const point=(j,radius,z,square=false)=>{
        const a=j*2*Math.PI/steps,u=Math.cos(a),v=Math.sin(a);
        const d=square ? radius/Math.max(Math.abs(u),Math.abs(v)) : radius;
        return [f.xy(x+u*d,z),datum+y+v*d];
      };
      const ring=(inner,back,outer,out,tint,square=false)=>{
        const a=point(k,inner,back),b=point(k,outer,out,square);
        const c=point(k+1,outer,out,square),d=point(k+1,inner,back);
        for(const p of [a,b,c,a,c,d]) vertex(...p,tint);
      };
      ring(.495,0,r,0,wall,true);
      ring(.495,.076,.495,0,stone);
      ring(.37,.076,.495,.076,cap);
      ring(.37,-.21,.37,.076,iron);
      vertex(f.xy(x,-.21),datum+y,'#26405a');
      vertex(...point(k,.37,-.21),'#26405a');
      vertex(...point(k+1,.37,-.21),'#26405a');
    }
    lights(f,2*floor,3*floor,[[x-.66,x+.66,7.06,8.46,2,true]]);
    f.ledge(0,f.w,.01,.17,iron,.101);
  }
  for(const y of [floor,2*floor]){
    // Canted ends turn back toward the diagonal walls.
    const rim=[xy(-1.02,-1.08),xy(-1.02,.56),xy(.03,1.4),xy(w-.03,1.4),xy(w+1.02,.56),xy(w+1.02,-1.08)];
    slab(rim,datum+y,buff);
    // Underside follows the same outline as the deck.
    for(let k=1;k<rim.length-1;k++)
      for(const p of [rim[0],rim[k],rim[k+1]])vertex(p,datum+y-.19,stone);
    for(let k=0;k<rim.length-1;k++) {
      const f=frame(rim[k],rim[k+1]);
      f.panel(0,f.w,y-.19,y,cap);
      f.ledge(0,f.w,y,y+.84,buff,.082);
      f.ledge(0,f.w,y+.84,y+.91,cap,.122,stone);
      if(k===0 || k===4) {
        for(const rise of [1,1.19])f.ledge(0,f.w,y+rise,y+rise+.04,iron,.043);
        for(const x of [0,f.w-.045])f.ledge(x,x+.045,y+.91,y+1.19,iron,.043);
      }
    }
  }
  const rail=frame(xy(0,1.21),xy(w,1.21));
  for(const x of [.15,w-.15])rail.ledge(x-.037,x+.037,4.05,6.09,iron,.074);
  // End piers and brow enclose the upper sleeping porch.
  for(const x of [0,w-.28])front.ledge(x,x+.28,7.18,9.19,buff,1.30);
  front.ledge(-.03,w+.03,9.19,9.42,buff,1.37,stone);
  front.ledge(-.06,w+.06,9.42,9.49,cap,1.42);
}

// T-4357. Armco-Ferro, first fair season. The NPS Historic Structures
// Report, pp. 15 and 20, distinguishes the garage and suspended canopy
// from the later study, grille parapet and asymmetrical porch.
function enamelHouse(faces,frame,api,datum,foot,wall,roof) {
  const {strip,slab,vertex,light}=api;
  const front=faces[0], {xy,w}=front, mid=w/2;
  const top=6.26,lo=top/2,green='#24574a',rim='#173d37',joint='#bfbcb2';
  const paint='#f3eee0', reveal='#b5afa3';
  // Porcelain cladding crosses the elevation in horizontal rows.
  function courses(f,a,b,y0,y1) {
    for(let j=1;j<16;j++){
      const y=.68+j*.404;
      if(y>=y0 && y+.012<=y1)
        f.panel(a,b,y,y+.012,j>=13 ? rim : joint,.009);
    }
  }
  // Window brows and the shallow segmental entrance canopy. Both faces
  // are visible, including from the roof of the house across the drive.
  function brow(f,x,span,y,out,bow) {
    const pts=[];
    const n=light ? 5 : 10;
    for(let j=0;j<=n;j++) {
      const t=j*2/n-1;
      pts.push(f.xy(x+t*span/2,out+bow*(1-t*t)));
    }
    pts.push(f.xy(x+span/2),f.xy(x-span/2));
    const upper=datum+y;
    slab(pts,upper,green);
    for(let j=1;j<pts.length-1;j++)
      for(const p of [pts[0],pts[j+1],pts[j]])vertex(p,upper-.073,reveal);
    for(let j=0;j<pts.length-1;j++){
      strip(pts[j],pts[j+1],upper-.073,upper-.03,paint);
      strip(pts[j],pts[j+1],upper-.03,upper,rim);
    }
  }
  function window(f,x,span,sill,head,n,rows) {
    const a=x-span/2,b=x+span/2;
    // Shadowed glass and steel divisions sit behind the enamel skin.
    const g=frame(f.xy(a,-.145),f.xy(b,-.145));
    strip(f.xy(a),f.xy(a,-.145),datum+sill,datum+head,reveal);
    strip(f.xy(b,-.145),f.xy(b),datum+sill,datum+head,reveal);
    strip(f.xy(a),f.xy(b),datum+sill,datum+sill,paint,f.xy(b,-.145),f.xy(a,-.145));
    strip(f.xy(a,-.145),f.xy(b,-.145),datum+head,datum+head,metal,f.xy(b),f.xy(a));
    g.panel(0,span,sill,head,'#435966');
    g.panel(.02,span-.02,head-.36,head-.02,'#738e9c',.012);
    for(let j=0;j<=n;j++){
      const u=j*span/n;
      g.ledge(Math.max(0,u-.019),Math.min(span,u+.019),sill,head,paint,.055,metal);
    }
    for(let j=0;j<=rows;j++){
      const y=sill+(head-sill)*j/rows;
      g.panel(0,span,Math.max(sill,y-.017),Math.min(head,y+.017),paint,.062);
    }
    f.ledge(a-.035,b+.035,sill-.037,sill,paint,.078,reveal);
    brow(f,x,span+.16,head+.083,.125,.068);
    return [a,b];
  }
  function field(f,a,b,y0,y1) {
    if(b<=a)return;
    f.panel(a,b,y0,y1,wall);
    courses(f,a,b,y0,y1);
  }
  function story(f,a,b,y0,y1,windows) {
    for(const [x,span,sill,head,n,rows] of windows) {
      const [l,r]=window(f,x,span,sill,head,n,rows);
      field(f,a,l,y0,y1);
      field(f,l,r,y0,sill);
      field(f,l,r,head,y1);
      a=r;
    }
    field(f,a,b,y0,y1);
  }
  function parapet(f) {
    const board=frame(f.xy(0,-.115),f.xy(f.w,-.115));
    board.panel(0,f.w,top,top+.59,green);
    board.ledge(0,f.w,top-.33,top+.59,green,.134);
    f.ledge(-.022,f.w+.022,top+.59,top+.665,rim,.057);
    f.panel(0,f.w,top+.115,top+.128,rim,.026);
  }
  const l=mid-1.32,r=mid+1.32;
  // Keep the door and walk at the registered entry. The upper center
  // bay stands forward over the deeply shaded steel-framed door.
  const bay=frame(xy(l,.68),xy(r,.68));
  for(const f of [frame(xy(l),xy(l,.68)),frame(xy(r,.68),xy(r))]){
    field(f,0,f.w,2.63,top-.33);
    parapet(f);
  }
  strip(xy(l,.68),xy(r,.68),datum+2.63,datum+2.63,reveal,xy(r),xy(l));
  const left=frame(xy(0),xy(l)),right=frame(xy(r),xy(w));
  for(const f of [left,right]){
    story(f,0,f.w,lo,top-.33,[[f.w/2,1.47,3.67,5.35,3,4]]);
    parapet(f);
  }
  story(bay,0,bay.w,2.63,top-.33,[[.78,.78,3.67,5.35,2,4],[1.86,.78,3.67,5.35,2,4]]);
  parapet(bay);
  slab([xy(l,.68),xy(r,.68),xy(r),xy(l)],datum+top,roof);
  brow(bay,1.32,2.19,2.83,.51,.46);
  for(const x of [.64,2]){
    const z=.51+.46*(1-((x-1.32)/1.095)**2);
    strip(bay.xy(x-.014,z),bay.xy(x+.014,z),datum+2.83,datum+3.45,
      metal,bay.xy(x+.014),bay.xy(x-.014));
  }
  for(const [a,b] of [[l,mid-.82],[mid+.82,r]]) {
    front.ledge(a,b,.68,2.63,wall,.17,reveal);
    front.ledge(a,b,.01,.68,green,.17);
    courses(frame(xy(a,.17),xy(b,.17)),0,b-a,.68,2.63);
  }
  // The 1933 garage was an enameling demonstration. Five glazed rows sit
  // above a solid kick panel. Its door remained in place for this season.
  const gate=frame(xy(r+.23,-.126),xy(w-.19,-.126));
  const hi=2.62;
  field(front,r+.23,w-.19,foot,.06);
  field(front,r+.23,w-.19,hi,lo);
  field(front,r,r+.23,foot,lo);
  field(front,w-.19,w,foot,lo);
  strip(xy(r+.23),gate.xy(0),datum+.06,datum+hi,reveal);
  strip(gate.xy(gate.w),xy(w-.19),datum+.06,datum+hi,reveal);
  strip(gate.xy(0),gate.xy(gate.w),datum+hi,datum+hi,metal,xy(w-.19),xy(r+.23));
  gate.panel(0,gate.w,.06,hi,paint);
  gate.ledge(0,gate.w,.01,.06,reveal,.16);
  gate.ledge(gate.w/2-.11,gate.w/2+.11,.43,.466,metal,.054);
  for(let j=0;j<5;j++){
    const y=.67+j*.38;
    for(let k=0;k<3;k++)gate.panel(k*gate.w/3+.034,(k+1)*gate.w/3-.034,y,y+.284,
      j===4 ? '#617c83' : (k+j)%2 ? '#364c56' : '#39474b',.013);
    if(!light)gate.panel(.015,gate.w-.015,y-.043,y-.034,reveal,.01);
  }
  courses(front,0,l,2.46,lo);
  courses(front,0,.49,.05,2.46);
  courses(front,2.36,l,.05,2.46);
  brow(front,1.423,2.03,2.54,.125,.068);
  for(const [a,b] of [[0,l],[r,r+.23],[w-.19,w]])front.ledge(a,b,.01,.68,green,.028);
  // Long flanks and rear. Casement proportions follow the 1933 types
  // catalogued on pp. 62–63. Side positions are estimates on this lot.
  for(const [i,f] of faces.entries())if(i){
    const rear=i===2,side=i===1;
    const group=rear ? [[1.23,1.11,1.04,2.31,2,3],[4.01,1.42,1.04,2.31,3,3],[6.94,1.1,1.04,2.31,2,3]]
      : side ? [[2.56,1.1,.86,2.39,2,4],[8.22,1.59,.77,2.39,3,5]]
      : [[2.56,1.1,.86,2.39,2,4],[8.22,1.1,.86,2.39,2,4]];
    story(f,0,f.w,foot,lo,group);
    story(f,0,f.w,lo,top-.33,[[f.w*.22,1.18,3.67,5.35,2,4],[f.w*.78,1.18,3.67,5.35,2,4]]);
    f.ledge(0,f.w,.01,.68,green,.028);
    parapet(f);
  }
  slab(faces.map(f=>f.xy(0)),datum+top,roof);
  // A small solarium over the stair, surrounded by a broad roof walk.
  // The 1933 photograph shows sunshades up here, above the green parapet.
  const room=[xy(mid-1.54,-2.28),xy(mid+1.54,-2.28),xy(mid+1.54,-5.42),xy(mid-1.54,-5.42)];
  sides(frame,room,(f,i)=>{
    f.panel(0,f.w,top,top+.88,wall);
    f.panel(0,f.w,top+.88,top+2.23,'#456271');
    if(i===2)f.panel(f.w/2-.42,f.w/2+.42,top+.02,top+2.18,green,.023);
    for(let j=0;j<=4;j++){
      const x=j*f.w/4;
      f.ledge(Math.max(0,x-.03),Math.min(f.w,x+.03),top+.88,top+2.23,paint,.058);
    }
    f.ledge(-.07,f.w+.07,top+2.23,top+2.38,green,.097);
    for(let j=0;j<4;j++){
      const a=j*f.w/4,b=a+f.w/4;
      strip(f.xy(a,.51),f.xy(b,.51),datum+top+1.91,datum+top+2.23,
        j%2 ? '#50615c' : '#4b6156',f.xy(b,.04),f.xy(a,.04));
    }
  });
  slab(room,datum+top+2.38,roof);
}

function residence(record,datum,bottom,api) {
  const {id}=record,{pts:p,height_m:h,roof,wall}=record.parts[0];
  const [entry,low,levels]=houses[id];
  const {light,vertex,slab}=api,frame=facadeFrame(datum,api);
  const mason=id==='sample_residence_a',stoneHouse=id==='sample_residence_b';
  const lumber=id==='sample_residence_c',log=id==='sample_residence_d';
  const brick=id==='common_brick_house',enamel=id==='armco_ferro_house';
  const terrace=id==='stransteel_house',moore=id==='design_for_living';
  const faces=p.map((a,i)=>{
    const b=p[(i+1)%p.length];
    return id==='home_planning_residence'?frame(a,b):frame(b,a);
  });
  const edge=log?'#664931':metal;
  const front=faces[entry];

  if(enamel) {
    guideFront(front,frame,api,datum,bottom-datum,low/levels,id,wall);
    enamelHouse(faces,frame,api,datum,bottom-datum,wall,roof);
    shrubs(api,front,datum,id);
    return;
  }
  if(brick)brickPorches(faces,frame,api,datum,bottom-datum,wall);
  for(const [i,f] of faces.entries()) {
    const {panel,ledge,w}=f;
    const main=i===entry;
    const base=main ? low/levels : bottom-datum;
    if(main)guideFront(f,frame,api,datum,bottom-datum,base,id,wall);
    if(brick && i>=3 && i<=5)continue;
    if(base<low)panel(0,w,base,low,log?'#835636':wall);
    // Horizontal courses in the Cypress lodge and staggered brick joints below the sill.
    if(log && !main) for(let y=.12;y<low;y+=.236)
      ledge(-.065,w+.065,y,y+.15,'#a57952',.067,edge);
    if(brick && !light) for(let k=1;k<low/.095;k++) {
      const y=k*.095;
      if(y<base)continue;
      panel(0,w,y,y+.009,'#dec29b',.011);
      if(y<.75)for(let x=k%2*.125;x<w-.02;x+=.25)
        panel(x,x+.009,y-.086,y,'#dec29b',.011);
    }
    if(!main)ledge(0,w,.01,.17,edge,.101);
    if(brick)ledge(0,w,low-.095,low,cream,.084,stone);
    else ledge(-.07,w+.07,low-.175,low,edge,.176,roof);
    if(w<1.78)continue;
    if(mason && i===2)panel(.04,w-.04,.36,2.67,shadow,.011);
    for(let j=main ? 1 : 0;j<levels;j++) {
      const y=low*j/levels,a=.23,b=w-.23;
      const n=Math.max(1,Math.round((b-a)/(stoneHouse||terrace?2.96:4.3)));
      if(b-a<.93)continue;
      for(let k=0;k<n;k++) {
        const pitch=(b-a)/n,x=a+pitch*(k+.5);
        const narrow=terrace || stoneHouse || id==='home_planning_residence';
        const width=pitch*(mason||moore||brick ? .92 : narrow ? .452 : .62);
        const sill=y+(mason ? .46 : .81);
        glazing(f,x-width/2,x+width/2,sill,y+(mason?2.63:2.38),
          Math.max(1,Math.round(width/.84)),light,log ? .092 : .04);
        ledge(x-width/2-.055,x+width/2+.055,sill-.083,sill,cream,.146,stone);
      }
    }
  }
  shrubs(api,front,datum,id);
  // On the Design for Living plate the upper corner reaches out over
  // the shaded porch. The All Steel house has a thin flat entrance roof.
  if(moore || id==='general_houses') {
    const l=front.w*(moore ? .33 : .42),r=front.w*(moore ? .97 : .735);
    const z=moore?1.55:1.24,top=moore?3.1:2.79;
    front.ledge(l,r,top-.19,top,wall,z,stone);
    const end=frame(front.xy(l,z-.12),front.xy(r,z-.12));
    for(const x of [.13,end.w-.13]) end.ledge(x-.064,x+.064,.03,top-.17,white,.11);
    if(moore) {
      end.ledge(0,end.w,top,top+.63,wall,.12);
      for(let j=0;j<=5;j++)end.ledge(j*end.w/5,j*end.w/5+.043,top+.63,top+1,metal,.044);
      end.ledge(0,end.w,top+.965,top+1.02,white,.067);
    }
  }

  // A pitched roof sets Grunsfeld's house apart from its flat-roofed
  // neighbors. The lodge has exposed gable framing and a shaded porch.
  if(lumber||log) {
    const run=log?front:faces[0];
    const {w,xy}=run;
    const [x,y]=xy(0),[a,b]=xy(0,-1);
    const depth=Math.max(...p.map(([u,v])=>(u-x)*(a-x)+(v-y)*(b-y)));
    const v=(u,t,z,tint)=>vertex(xy(u,-t),datum+z,tint);
    for(const s of [-1,1]) {
      const e=s<0?-.28:depth+.28,r=depth/2;
      const pts=[[-.31,e,low],[w+.31,e,low],[w+.31,r,h],[-.31,r,h]];
      if(s>0)pts.reverse();
      for(const k of [0,1,2,0,2,3])v(...pts[k],roof);
      for(const k of [0,2,1,0,3,2])v(...pts[k],edge);
      const u=s<0?0:w;
      const ends=[0,depth/2,depth];
      if(s>0)ends.reverse();
      for(const t of ends)v(u,t,t===depth/2?h:low,wall);
    }
    slab(p,datum+low,edge);
    if(log) {
      const m=w/2;
      front.ledge(m-2.6,m+2.6,2.62,2.79,edge,1.56);
      const porch=frame(xy(m-2.51,1.36),xy(m+2.51,1.36));
      for(const x of [.15,4.87])porch.ledge(x-.107,x+.107,0,2.66,'#a57952',.2);
      const gable=(u,t,z,tint)=>vertex(xy(m+u,t),datum+z,tint);
      for(const z of [2.81,3.32])porch.ledge(z<3?0:1.12,z<3?5.02:3.9,z,z+.094,edge,.21);
      porch.ledge(2.45,2.57,2.78,4.05,edge,.22);
      for(const s of [-1,1]) {
        const peak=[[s*2.72,1.62,2.78],[s*2.72,-1.48,2.78],[0,-1.48,4.15],[0,1.62,4.15]];
        if(s<0)peak.reverse();
        for(const k of [0,1,2,0,2,3])gable(...peak[k],roof);
        for(const k of [0,2,1,0,3,2])gable(...peak[k],edge);
        const fascia=[[s*2.72,1.63,2.65],[0,1.63,4.03],[0,1.63,4.15],[s*2.72,1.63,2.78]];
        if(s>0)fascia.reverse();
        for(const k of [0,1,2,0,2,3])gable(...fascia[k],edge);
      }
    }
    return;
  }
  slab(p,datum+low,roof);
  // Set back the roof rooms. A quarter of Rostone's deck was glass.
  if(stoneHouse||mason||terrace) {
    const f=stoneHouse?faces[1]:front;
    const [a,b,z,d]=stoneHouse?[4.2,10.9,1.35,7.6]:mason?[6,12.2,3.4,7.75]:[1.2,6.36,2.12,6.82];
    const room=[f.xy(a,-z),f.xy(b,-z),f.xy(b,-d),f.xy(a,-d)];
    sides(frame,room,g=>{
      g.panel(0,g.w,low,h,wall);
      const margin=stoneHouse ? .16 : .23*g.w;
      glazing(g,margin,g.w-margin,low+(stoneHouse ? .32 : .71),h-.31,
        Math.max(2,Math.round((g.w-2*margin)/.94)),light);
      g.ledge(-.1,g.w+.1,h-.17,h,edge,.22,roof);
    });
    slab(room,datum+h,roof);
  }
  if(stoneHouse||mason||terrace||moore)for(const f of faces) {
    if(terrace || mason) f.ledge(0,f.w,low,low+.57,wall,.072);
    for(const t of [.61,.93])f.ledge(0,f.w,low+t,low+t+.047,cream,.052);
    const n=Math.ceil(f.w/2.05);
    for(let j=0;j<n;j++) {
      const x=j*f.w/n;
      f.ledge(x,x+.045,low,low+.967,metal,.048);
    }
  }
}

export const residenceIds=Object.keys(houses);
const homes={
  florida_tropical_house: florida,
  owens_illinois_glass: glassBlock,
  home_planning_hall: planningHall,
  johns_manville: johnsManville,
};

export function drawModelHome(record,datum,bottom,api) {
  (homes[record.id] ?? residence)(record,datum,bottom,api);
}
