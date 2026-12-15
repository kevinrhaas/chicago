/** Home and Industrial Arts, 1933. Exterior readings and limits are in
 * docs/RESEARCH/worlds-fairs/1933/MODEL-HOMES.md. All four exteriors use the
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
  const left=3.22, right=7.56, sill=.24, head=cap-.98, inset=.29;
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
      const deep=frame(reveal[3],reveal[2]), pitch=deep.w/3;
      for (let j=0;j<3;j++) {
        const l=j*pitch, r=l+pitch;
        deep.panel(l,r,sill,head,j===1 ? '#364c56' : '#26405a');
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
      ledge(left-.06,right+.06,.16,sill,cream,.093,stone);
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
  slab([...p.slice(0,5),front.xy(left),front.xy(left,-inset),front.xy(right,-inset),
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
    const pitch=light ? 1.28 : .29;
    const n=Math.max(1,Math.round(w/pitch));
    for (let j=0;j<n;j++) {
      const x=j*w/n;
      panel(x,x+(light ? .045 : .017),y0,y1-.08,sill,.032);
      if (!light && j%4===0) panel(x+.02,x+.047,y0,y1-.08,'#b8d5cd',.033);
    }
    if (!light) for (let y=y0+.146;y<y1-.09;y+=.146) {
      panel(0,w,y,y+.012,sill,.037);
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
  const orange='#e26230', vermilion='#bc3824';
  sides(frame,tower.pts,(f,i)=>{
    const {panel,ledge,w}=f;
    const y=i===2 ? bottom-datum : h;
    panel(0,w,y,top,orange);
    panel(.12,w-.12,y,top-.25,gold,.02);
    panel(0,w,y,y+.19,vermilion,.03);
    if (!light) for (let x=.29;x<w-.12;x+=.29) {
      panel(x,x+.012,y,top-.25,'#ce8135',.04);
    }
    if (!light) for (let row=y+.16;row<top-.25;row+=.16) {
      panel(0,w,row,row+.012,'#c87833',.045);
    }
    for (const x of [.12,w-.47]) ledge(x,x+.35,y,top,vermilion,.16,orange);
    if (i!==2) return;
    for (const k of [-1,1]) {
      const x=w/2+k*1.44;
      ledge(x-.34,x+.34,0,top-.14,orange,.39,vermilion);
    }
    ledge(w/2-.88,w/2+.88,2.91,top,'#9a3121',.46,vermilion);
    ledge(w/2-.23,w/2+.23,2.91,top,'#474967',.58,'#72342e');
    glazing(f,w/2-1.03,w/2+1.03,.04,2.69,2,light,.08);
    ledge(w/2-1.38,w/2+1.38,2.69,2.91,vermilion,.89,shadow);
    for (let i=0;i<3;i++) panel(w/2-.51,w/2+.51,2.33+i*.1,2.38+i*.1,cream,.15);
  });
  slab(tower.pts,datum+top,tower.roof);
}

// East entrance facing the model houses. On p. 67 the canopy occupies
// roughly 31% of the width of the end wall and the stair occupies 55%.
function planningHall(record,datum,bottom,api) {
  const {light,slab,strip,decks}=api, frame=facadeFrame(datum,api);
  const word=signWriter(datum,api);
  for (const [j,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    sides(frame,pts,(f,i)=>{
      const {panel,ledge,xy,w}=f;
      panel(0,w,bottom-datum,h,cream);
      panel(0,w,h-.115,h,'#916b4c',.035);
      if (j!==0 || i!==1) {
        // The south face belongs to the Gas Industry wing. Keep both
        // galleries plain and place service doors only on their outer walls.
        if ((j===1 && i===3) || (j===0 && i===7)) {
          glazing(f,w/2-2.4,w/2+2.4,.03,3.4,4,light);
          ledge(w/2-3,w/2+3,3.4,3.6,stone,.74,shadow);
        }
        return;
      }
      const mid=w/2, opening=w*.157;
      panel(mid-opening,mid+opening,.4,3.59,'#201f25',.015);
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
        pairedDoors(f,x-.954,x+.954,.5,3.02,light);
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
    const {panel,w}=f;
    panel(0,w,bottom-datum,h,white);
    panel(0,w,h-.17,h,red,.034);
    if (i===15) return;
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
  signWriter(datum,api)(arc,label,-label.length*size*.535,h-1.83,size,red);
  for (const side of [-1,1]) {
    const start=side<0 ? -4 : 0;
    const f=frame(arc.xy(start,1.04),arc.xy(start+4,1.04));
    const {panel,ledge,w}=f;
    panel(0,w,bottom-datum,7.94,cream);
    ledge(.22,w-.22,2.55,2.75,red,.39,shadow);
    panel(.33,w-.33,.02,2.56,'#26415d',.05);
    for (const x of [.26,.515]) {
      panel(w*x,w*(x+.225),.13,2.46,metal,.067);
      panel(w*(x+.03),w*(x+.195),.55,2.24,'#899a9e',.082);
      panel(w*(x+.03),w*(x+.195),1.96,2.24,'#657e85',.093);
    }
    if (!light) for (const x of [w/2-.17,w/2+.17]) {
      panel(x-.024,x+.024,.92,1.59,cream,.12);
    }
    panel(.37,w-.37,2.8,7.8,'#823b2b',.05);
    glazing(f,.49,w-.49,2.9,7.69,4,light,.08);
    for (let i=1;i<=5;i++) panel(.44,w-.44,2.89+i*.8,2.94+i*.8,cream,.14);
    for (let i=1;i<4;i++) {
      const x=.49+(w-.98)*i/4;
      panel(x-.051,x+.051,2.91,7.69,white,.15);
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
        if (w>6) glazing(f,.4*w,.6*w,0,2.68,2,light);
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

const homes={
  florida_tropical_house: florida,
  owens_illinois_glass: glassBlock,
  home_planning_hall: planningHall,
  johns_manville: johnsManville,
};

export function drawModelHome(record,datum,bottom,api) {
  homes[record.id](record,datum,bottom,api);
}
