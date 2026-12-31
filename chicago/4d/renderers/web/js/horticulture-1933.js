/** Horticultural Building, 1933. April Sanborn sheet 2, Guide pp. 80–81
 * and Official View Book leaf 52. Newberry COP1148 shows the walk.
 * See HORTICULTURE-VIEWS.md for the scale and limits of the evidence. */
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';

const chalk='#fff5dd', ash='#c7beab', ink='#20283e', blue='#263e63';
const brass='#e5c84f', orange='#da4624', rust='#a22d1f';
const laurel='#214332', moss='#5a7939', glass='#557377';
const trellisWidth=11.8, planterWidth=trellisWidth+.6;

// Freestanding elements are measured out from the local facade, so that
// each pair of trellises follows the slight turn in its wing.
function garden(face,datum,api) {
  const {strip,slab,vertex,light,topiary}=api;
  const {xy}=face;
  function box(l,r,back,front,lo,hi,tint,side=tint) {
    const a=xy(l,front), b=xy(r,front), c=xy(r,back), d=xy(l,back);
    const y=datum+lo, z=datum+hi;
    strip(a,b,y,z,tint); strip(b,c,y,z,side);
    strip(c,d,y,z,side); strip(d,a,y,z,side);
    slab([a,b,c,d],z,tint);
    if (lo>.1) {
      vertex(d,y,side); vertex(c,y,side); vertex(b,y,side);
      vertex(d,y,side); vertex(b,y,side); vertex(a,y,side);
    }
  }

  // Clipped mass in the permanent facade batch. Close foliage shares
  // the fair hedge atlas. Each run follows its own wing and planter datum.
  function shrub(x,out,w,depth,h,leaf) {
    const [e,n]=xy(x,out),[u,v]=xy(x+1,out);
    topiary?.push(['topiary',e,n,h-.46,Math.atan2(n-v,u-e)*180/Math.PI,leaf,w,depth,datum+.46]);
    const count=light?7:12;
    const ring=r=>Array.from({length:count},(_,i)=>{
      const a=i*2*Math.PI/count;
      const t=r*(.97+.04*Math.sin(x+a*5));
      return xy(x+w*t*Math.cos(a),out-depth*t*Math.sin(a));
    });
    let base=ring(.82),y=datum+.22,shade='#152f20';
    for(const [r,f,tint] of [[.90,.37,'#223e24'],[1,.66,leaf],[.92,.84,'#3c5d32'],[.56,1,moss]]) {
      const next=ring(r),z=datum+h*f;
      for(let i=0;i<count;i++) {
        const j=(i+1)%count;
        vertex(base[i],y,shade); vertex(base[j],y,shade); vertex(next[j],z,tint);
        vertex(base[i],y,shade); vertex(next[j],z,tint); vertex(next[i],z,tint);
      }
      base=next; shade=tint; y=z;
    }
    slab(base,y,moss);
  }

  function planted(kind,x,out,w,height,depth,colour,base) {
    const [e,n]=xy(x,out), [a,b]=xy(x+1,out);
    topiary?.push([kind,e,n,height,Math.atan2(n-b,a-e)*180/Math.PI,colour,w,depth,datum+base]);
  }

  // COP1148 looks along the promenade. The nearest light zigzags cross
  // the narrow end of the cage. The outer screen rises from a solid
  // waterside base on the other side of the walk.
  function trellis(x,waterside) {
    const l=x-trellisWidth/2, r=x+trellisWidth/2;
    const back=waterside?13:.43, front=waterside?17.05:1.68;
    const h=16.1, start=.51, mid=(front+back)/2;
    const pitch=(h-start)/3;
    const left=l-.3, right=r+.3, near=back-.2, far=front+.2;
    // The terrain drops below the promenade on the west. Continue the
    // footing below the lowest corner so the lake face meets the bank.
    const base=[xy(left,near),xy(right,near),xy(right,far),xy(left,far)];
    const toe=Math.min(0,...base.map(p=>api.ground(...p)-datum))-.14;
    box(left,right,near,far,toe,.41,waterside?ink:ash);
    box(left-.04,right+.04,near-.04,far+.04,.41,.49,chalk,ash);
    box(l-.17,r+.17,back-.08,front+.08,.49,start,'#503720');
    planted('vine',l,front,1,5.3+.77*Math.cos(x),1,'#c84a54',start);
    planted('vine',r,front,1,4.88+.91*Math.sin(x),1,'#e1ab93',start);
    for (let i=0;i<3;i++) {
      shrub(x+(i-1)*3.12,mid,1.36,waterside?1.36:.56,5.95-i*.32,laurel);
    }
    for(let j=0;j<=4;j++) {
      const u=l+trellisWidth*j/4;
      for(const v of [back,front]) box(u-.09,u+.09,v-.09,v+.09,start,h-.16,blue,ink);
      if(j===0||j===4) box(u-.065,u+.065,mid-.065,mid+.065,start,h-.015,blue);
    }
    // Three open tiers with a distinct girder at the top of each.
    for(let i=1;i<=3;i++) {
      const y=start+i*pitch;
      for(const d of [back,front]) {
        box(l-.09,r+.09,d-.103,d+.103,y-.16,y,blue,ink);
      }
      const crossbars=light?4:8;
      for(let j=0;j<=crossbars;j++) {
        const u=l+trellisWidth*j/crossbars;
        box(u-.058,u+.058,back+.103,front-.103,y-.13,y-.015,blue);
      }
    }
    // Alternate the light diagonals across each bay. The feet and heads
    // terminate in the dark uprights, including on both end elevations.
    function lace(a,b) {
      const n=light?6:12;
      for(let i=0;i<n;i++) {
        const y=datum+start+(h-start-.1)*i/n, z=y+(h-start-.1)/n;
        const [p,q]=i%2?[a,b]:[b,a];
        // A walker can look through either side of each thin strap.
        vertex(p,y,brass); vertex(q,z,brass); vertex(q,z+.1,brass);
        vertex(p,y,brass); vertex(q,z+.1,brass); vertex(p,y+.1,brass);
        vertex(q,z,brass); vertex(p,y,brass); vertex(p,y+.1,brass);
        vertex(q,z,brass); vertex(p,y+.1,brass); vertex(q,z+.1,brass);
      }
    }
    for(const u of [l,r]) {
      lace(xy(u,back),xy(u,mid));
      lace(xy(u,mid),xy(u,front));
    }
    for(let j=0;j<4;j++) {
      const u=l+trellisWidth*j/4;
      for(const v of [back,front]) lace(xy(u,v),xy(u+trellisWidth/4,v));
    }
    return [...base,base[0]];
  }
  return {box,shrub,trellis,planted};
}

// The dark frame with a pattern of unequal rectangles stands beside
// the canopy in COP1148. The positions of the individual bars are inferred.
function grille({ledge},x) {
  ledge(x,x+2.9,0,4.94,ash,.91,ink);
  ledge(x-.11,x+3.01,4.94,5.13,ink,1.04);
  for(let i=0;i<=6;i++) {
    const u=x+.05+i*2.8/6;
    ledge(u-.045,u+.045,0,4.94,ink,.985);
    if(i===6) break;
    for(let j=0;j<5;j++) {
      const y=.31+j*.96+((i+j)%3)*.24;
      ledge(u+.045,u+2.8/6-.045,y,y+.09,ink,.98);
    }
  }
}

// In COP1148 the S sweeps diagonally and the W has a short centre stroke.
const showCaps={
  S:[[[.83,.96],[.64,.96],[.56,.91],[.51,.83],[.36,.18],[.29,.07],[.2,.04],[.03,.04]]],
  W:[[[.04,.99],[.29,.08],[.47,.66],[.65,.08],[.89,.99]]]
};

function wing(face,part,datum,api,north) {
  const {w,panel,ledge}=face;
  const {box,shrub,trellis,planted}=garden(face,datum,api);
  const h=part.height_m, sill=3.68;
  const screen=w*(north ? .57 : .43);
  panel(0,w,0,sill,ink,.04);
  // T-4601. South of the entrance leaf 51 shows navy blocks between yellow panels. The
  // glazed bays stay on the north front, where the postcard has them.
  if (!north) base(face,datum,api,{out:.36});
  else for (let i=0;i<8;i++) {
    const l=i*w/8, r=l+w/8;
    ledge(l,l+.54,.02,sill,brass,.32,ash);
    panel(l+.54,r,.38,sill-.18,glass,.08);
    if(!api.light) {
      ledge(l+.54,r,2.62,2.73,ink,.18);
      for(let j=1;j<4;j++) {
        const u=l+.54+(r-l-.54)*j/4;
        ledge(u-.034,u+.034,.36,sill-.18,blue,.16);
      }
    }
  }
  // Three raised beds on either side. Stop short of both the projecting
  // grille and the screen footings. Keep the flowers off the path.
  const end=screen-planterWidth/2, start=screen+planterWidth/2;
  for(const [from,to] of [[0,end-(north?3.22:.1)],[start+.1,w]]) {
    ledge(from,to,sill,sill+.23,chalk,1.49,ash);
    for(let i=0;i<3;i++) {
      const pitch=(to-from)/3;
      const a=from+pitch*i+.15,b=a+pitch-.3;
      box(a,b,.42,1.8,-.06,.41,chalk,ash);
      const width=Math.min(1.74,(b-a)*.45);
      shrub((a+b)/2,1.02,width,.49,1.65+i*.23,i%2 ? moss : laurel);
      box(a-.04,b+.04,.38,1.84,.41,.48,chalk,ash);
      planted('flowerbed',(a+b)/2,1.63,b-a-.16,.47,.31,
        ['#f4e2c0','#df7963','#e3b243'][i],.48);
    }
  }
  ledge(0,w,h-.21,h,chalk,.16,ash);
  if(north) {
    // The card crops the start of the headline. Use only the complete
    // legible words on the north wall, without completing an event title.
    signWriter(datum,api)(face,'FLOWER SHOW',1.45,h-1.86,1.36,ink,
      {width:end-2.37,gap:.3,space:.95,depth:.13,radius:.071,glyphs:showCaps});
    grille(face,end-3.11);
  }
  else shelfName(face,datum,api,'FLORICULTURE',w*.79,w*.36,1.5,1.15);
  const inner=trellis(screen,false);
  const outer=trellis(w*(north ? .38 : .62),true);
  api.walkEdges(part,[...part.pts,part.pts[0]],inner,outer);
}

// The small notch in Sanborn's west wall is about half the width of
// the high hall. The red, five-bay frame stands in front of this recess.
function portal(face,datum,api) {
  const {w,panel,ledge}=face;
  const {box,shrub}=garden(face,datum,api);
  const h=17.05, bay=w/5;
  panel(.08,w-.08,.02,3.65,blue,.05);
  for (let i=0;i<=5;i++) {
    const x=bay*i;
    for (const d of [.47,3.54]) {
      box(x-.21,x+.21,d-.2,d+.2,.01,h-.44,orange,rust);
    }
    box(x-.21,x+.21,.27,3.74,h-.44,h,orange,rust);
    if (i===5) continue;
    for (const d of [.47,3.54]) {
      box(x+.21,x+bay-.21,d-.2,d+.2,h-.44,h,orange,rust);
    }
    const mid=x+bay/2;
    ledge(mid-1.62,mid+1.62,0,3.56,ink,.08);
    for(const jamb of [mid-1.56,mid,mid+1.56]) {
      ledge(jamb-.07,jamb+.07,.03,2.84,'#89674b',.21);
    }
    ledge(mid-1.62,mid+1.62,2.63,2.81,'#a38462',.24);
    ledge(mid-1.62,mid+1.62,.01,.13,ash,.29);
    for (const side of [-1,1]) {
      const u=mid+.78*side;
      panel(u-.7,u+.7,.36,2.62,glass,.11);
      if (!api.light) ledge(mid+.2*side-.04,mid+.2*side+.04,1,1.5,brass,.28);
    }
    panel(mid-1.47,mid+1.47,2.81,3.38,glass,.11);
    // The window grid behind the five open frames is visible in
    // COP153 and UIC 1533. Divide each bay with two bronze muntins.
    const l=x+.22,r=x+bay-.22;
    const rows=8, bottom=4, top=13.89;
    const pitch=(top-bottom)/rows;
    for(let j=0;j<rows;j++) {
      const y=bottom+j*pitch;
      panel(l,r,y,y+pitch,j<3?'#364c56':j<6?'#435966':'#617c83',.045);
      ledge(l,r,y,y+.072,'#a38462',.126,ink);
    }
    for(const k of [1,2]) {
      const u=l+(r-l)*k/3;
      ledge(u-.045,u+.045,bottom,top,'#b7924e',.155,ink);
    }
    ledge(l,r,top-.075,top,'#89674b',.13);
  }
  ledge(.05,w-.05,3.64,3.97,chalk,1.67,ash);
  for (const x of [-4.65,w+4.65]) {
    box(x-2.66,x+2.66,2.25,4.42,0,.51,ash);
    shrub(x,3.31,2.25,1,6.73,laurel);
    shrub(x+1.47,3.35,1.19,.93,4.81,moss);
    shrub(x-1.47,3.35,1.19,.93,4.81,moss);
  }
}

// T-4601. View Book leaf 51 (scan) carries the front's dark base round the north end: navy
// blocks worked all over in a maze of low relief, set forward of yellow panels cut with the
// same lines, a navy shelf above and planting at their feet. The other outside walls had no
// picture and stood blank; they take the same base, by inference (L-1933-horticulture-ends-4601).
const navy='#2b3d7c', fret='#6d86c4', sun='#e2c13f', cut='#a98a22', sky='#7fb4bd';
function maze({panel},l,r,lo,hi,out,tint,light,seed) {
  // One stroke to a cell, upright or level, joined end to end into a broken fret.
  const pitch=light ? .8 : .44, t=light ? .09 : .05;
  const n=Math.max(1,Math.round((r-l)/pitch)), m=Math.max(1,Math.round((hi-lo)/pitch));
  const a=(r-l)/n, b=(hi-lo)/m;
  for (let i=0;i<n;i++) for (let j=0;j<m;j++) {
    const k=(i*7+j*13+i*j*5+seed*3)%5;
    const x=l+i*a, y=lo+j*b;
    if (k<2) panel(x+a/2-t/2,x+a/2+t/2,y,y+b,tint,out);
    else if (k<4) panel(x,x+a,y+b/2-t/2,y+b/2+t/2,tint,out);
  }
}
function base(face,datum,api,{x0=0,x1=face.w,doors=[],plant=false,beds=true,out=.7}={}) {
  const {panel,ledge}=face, {light}=api, sill=3.68;
  const {shrub,planted}=garden(face,datum,api);
  ledge(x0,x1,sill,sill+.22,navy,out+.22,'#141d3f');
  panel(x0,x1,-.2,sill,sun,.03);
  const n=Math.max(1,Math.round((x1-x0)/5.8)), pitch=(x1-x0)/n;
  for (let i=0;i<n;i++) {
    const a=x0+i*pitch, l=a+pitch*.15, r=a+pitch*.85;
    const door=doors.find(d=>d>=a && d<a+pitch);
    maze(face,a+.06,l-.06,.3,sill-.1,.045,cut,light,i);
    maze(face,r+.06,a+pitch-.06,.3,sill-.1,.045,cut,light,i+3);
    if (door===undefined) {
      ledge(l,r,-.2,sill,navy,out,'#121a38');
      maze(face,l+.08,r-.08,.2,sill-.12,out+.012,fret,light,i);
      if (plant) {
        const c=(l+r)/2;
        shrub(c-pitch*.17,1.06,.95,.38,1.5+.3*(i%3),i%2 ? moss : laurel);
        shrub(c+pitch*.17,1.06,.95,.38,1.3+.3*((i+1)%3),i%2 ? laurel : moss);
        if (beds) planted('flowerbed',c,1.62,pitch*.66,.4,.36,['#f4e2c0','#df7963','#e3b243'][i%3],.02);
      }
      continue;
    }
    // Two glazed pairs between navy piers, under the shelf.
    for (const m of [-1,1]) {
      const p=(m<0 ? l : r);
      ledge(p-.42,p+.42,-.2,sill,navy,.7,'#121a38');
      maze(face,p-.36,p+.36,.2,sill-.12,.712,fret,light,i+m);
    }
    const c=(l+r)/2, half=(r-l)/2-.42;
    panel(c-half,c+half,0,sill,'#18202f',.06);
    for (let k=0;k<4;k++) {
      const u=c-half+half*(k+.5)/2;
      panel(u-half*.225,u+half*.225,.06,2.4,'#d9d2bd',.09);
      panel(u-half*.16,u+half*.16,.66,2.22,'#35505a',.11);
      const g=u+(k%2 ? -1 : 1)*half*.19;
      panel(g-.025,g+.025,1,1.45,brass,.14);
      panel(u-half*.22,u+half*.22,2.56,sill-.18,'#35505a',.08);
    }
    ledge(c-half,c+half,2.42,2.54,brass,.2,ash);
    ledge(c-half-.2,c+half+.2,-.2,.05,ash,1.1);
  }
}
// The two drawings (leaf 51 and UIC 1533) stand pale blue capitals on the shelf, against the
// white wall. The 1933 postcard shows the north front lettered FLOWER SHOW instead, so
// FLORICULTURE goes only on the south front, where no photograph contradicts it.
function shelfName(face,datum,api,text,x,width,size=1.55,out=.3) {
  const at={xy:(u,d)=>face.xy(u,d+out)};
  signWriter(datum,api)(at,text,x-width/2,3.92,size,sky,{width,gap:.26,radius:.105,depth:.12});
}

// Breaks in the east division line on sheet 2. Locations and lengths
// are fractions of each wing, measured from its southern end.
const openings=[
  [[.262,.14],[.795,.142]],
  [[.295,.187],[.755,.089]],
  [[.211,.106],[.844,.035]]
];
function gardenDoors({panel,ledge,w},part,light) {
  for (const [center,width] of openings[part-1]) {
    const l=w*(center-width/2), r=w*(center+width/2);
    const n=Math.max(2,Math.round((r-l)/1.25)), pitch=(r-l)/n;
    panel(l,r,0,3.61,ink,.086);
    for (let i=0;i<n;i++) {
      const x=l+i*pitch;
      panel(x+.07,x+pitch-.07,.32,2.72,glass,.11);
      if (!light) {
        panel(x+.07,x+pitch-.07,2.88,3.48,glass,.11);
        panel(x+.14,x+.19,1.04,1.56,brass,.13);
      }
    }
    ledge(l-.15,r+.15,3.61,3.85,blue,.32,ash);
  }
}

// The thin 16-foot band in the April plan follows the east wall to
// the 24-foot return. Span the existing garden path without closing it.
function gardenSide(parts,frame,datum,api) {
  const [spur,north,,south]=parts;
  const face=frame(south.pts[0],north.pts[0]);
  const {xy,w}=face;
  const {box,planted}=garden(face,datum,api);
  const h=16*.3048;
  // Use the southern edge of the return to clip the eave.
  const [tip,heel]=spur.pts.slice(2);
  const end=heel.map((v,i)=>v+(tip[i]-v)*.05);
  const outline=[xy(0,6.08),end,heel,spur.pts[0],xy(w-.68,-.84),xy(0,-.84)];
  for (const [i,a] of outline.entries()) {
    api.strip(a,outline[(i+1)%outline.length],datum+h-.37,datum+h,chalk);
  }
  api.slab(outline,datum+h,'#a59984');
  // Split the soffit at the inside corner where the gallery narrows.
  const [a,b,c,d,e,f]=outline;
  for (const tri of [[a,c,b],[a,f,c],[c,f,e],[c,e,d]]) {
    for (const pt of tri) api.vertex(pt,datum+h-.37,ash);
  }
  const length=Math.hypot(end[0]-outline[0][0],end[1]-outline[0][1]);
  for (let j=0;j<21;j++) {
    const x=.64+(length-1.28)*j/20;
    box(x-.17,x+.17,5.31,5.65,0,h-.37,brass,ash);
    // Keep the full floor clear inside the garden gallery.
    box(x-.24,x+.24,5.23,5.73,0,.28,ash);
    box(x-.225,x+.225,5.25,5.71,h-.77,h-.55,blue);
    if (!api.light) {
      box(x-.105,x+.105,0,5.98,h-.55,h-.37,ash,blue);
      box(x-.26,x+.26,5.2,5.76,h-.83,h-.77,chalk);
    }
    if (j===1 || j===19)
      planted('vine',x,5.81,1,3.89,1,'#cd7972',0);
  }
}

// Guide p. 81 describes concealed skylights. Only the elevated roof
// view reveals these low strips. Their count and spacing are inferred.
function roofLights(face,h,datum,{slab,light}) {
  const {xy,w}=face;
  const pane=(x,y,dx,dy,z,tint)=>slab(
    [xy(x,-y),xy(x+dx,-y),xy(x+dx,-y-dy),xy(x,-y-dy)],datum+h+z,tint);
  for (const y of [7,15]) {
    pane(3,y,w-6,3.6,-.12,ink);
    const count=light?5:15, pitch=(w-6.28)/count;
    for (let i=0;i<count;i++) {
      pane(3.14+i*pitch,y+.14,pitch-.09,3.32,-.05,'#a7bfc1');
    }
  }
}

export function drawHorticulture(record,datum,bottom,api) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api);
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    const roof=[];
    // All four source quadrilaterals run clockwise.
    for (let k=3;k>=0;k--) {
      const a=pts[(k+1)%4], b=pts[k];
      const face=frame(a,b), {w,xy,panel,ledge}=face;
      roof.push(a);
      if (k===2 && i===2) {
        const left=w*.237, right=w-left;
        const notch=[xy(left),xy(left,-1.77),xy(right,-1.77),xy(right)];
        roof.push(...notch);
        const wall=[a,...notch,b];
        for (let j=0;j<5;j++) strip(wall[j],wall[j+1],bottom,datum+h,chalk);
        for (const x of [0,right]) {
          const l=x===0?left-2.2:x;
          panel(x,x+left,h-2.7,h,brass,.04);
          ledge(l,l+2.2,0,h,ink,.12);
          ledge(x,x+left,h-2.87,h-2.69,blue,.19);
        }
        portal(frame(notch[1],notch[2]),datum,api);
        roofLights(face,h,datum,api);
      } else {
        strip(a,b,bottom,datum+h,chalk);
        if (k===2 && i>0) wing(face,part,datum,api,i===1);
        else if (i===0 || k===0 || (k===3 && i===1) || (k===1 && i===3)) {
          if (i>0 && k===0) gardenDoors(face,i,light);
          else if (i===0 && k===2) {
            // The long wall on the garden court: three ways in, the name over the last. No
            // flower beds: the promenade's visitors stand 1.5 m from it.
            base(face,datum,api,{doors:[w*.17,w*.46,w*.75],plant:true,beds:false});
            shelfName(face,datum,api,'HORTICULTURE',w*.745,15.5);
          } else if (!(i===0 && k===3)) base(face,datum,api,{doors:w>30 ? [w*.3,w*.7] : [w*.5],plant:true});
          panel(0,w,0,.52,ash,.02);
          ledge(0,w,h-.29,h-.1,ash,.22);
          if (!light) {
            for (let x=2;x<w-.04;x+=3.6) panel(x,x+.035,.52,h-.29,ash,.03);
          }
        }
      }
    }
    if (i===2) {
      slab(roof,datum+h-.18,'#90948c');
      for (const [j,a] of roof.entries()) {
        const b=roof[(j+1)%roof.length];
        api.strip(b,a,datum+h-.18,datum+h,ash);
      }
    } else slab(roof,datum+h,'#9d9382');
  }
  gardenSide(record.parts,frame,datum,api);
}
