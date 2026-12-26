// Carter's scenic front faces Leif Eriksen Drive. The Midway plate shows
// the sign rising above the long auditorium. See MIDWAY.md for the limits.
import { facadeFrame } from './exhibition-facades-1933.js';
import { showEntrance, ticketWindow, dressBack } from './show-fronts-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#ffedca', ochre='#c88b4b', blue='#253c52', ink='#201f24';
const bronze='#845338', gold='#e1b46e', green='#3a746d', red='#963824';
// The upper fascia has square, hollow capitals. The lower stencil
// interrupts even the spines of E and the cross strokes on T.
const fascia={
  C:[[[.79,.71],[.79,.9],[.1,.9],[.1,.1],[.79,.1],[.79,.29]]],
  A:[[[.08,.03],[.4,.89],[.5,.89],[.82,.03]],[[.19,.33],[.71,.33]]],
  R:[[[.11,0],[.11,.9],[.76,.9],[.76,.48],[.11,.48]],[[.45,.48],[.81,.04]]],
  T:[[[0,.9],[.89,.9]],[[.445,.9],[.445,0]]],
  E:[[[.8,.9],[.11,.9],[.11,.1],[.8,.1]],[[.11,.51],[.7,.51]]],
  H:[[[.12,0],[.12,1]],[[.78,0],[.78,1]],[[.12,.49],[.78,.49]]],
  G:[[[.78,.7],[.78,.9],[.11,.9],[.11,.1],[.78,.1],[.78,.48],[.43,.48]]]
};
const stencil={
  E:[[[.16,0],[.16,1]],...[.14,.51,.86].map(y=>[[.4,y],[.82,y]])],
  F:[[[.16,0],[.16,1]],[[.4,.86],[.82,.86]],[[.4,.51],[.78,.51]]],
  T:[[[0,.86],[.23,.86]],[[.45,0],[.45,1]],[[.67,.86],[.9,.86]]],
  M:[[[.15,0],[.15,1]],[[.3,.94],[.48,.43],[.66,.94]],[[.81,0],[.81,1]]],
  P:[[[.15,0],[.15,1]],[[.39,.86],[.69,.86],[.77,.77],[.77,.6],[.69,.5],[.39,.5]]],
  R:[[[.15,0],[.15,1]],[[.39,.86],[.7,.86],[.77,.76],[.77,.6],[.68,.5],[.39,.5]],[[.48,.49],[.8,.06]]],
  L:[[[.16,1],[.16,.14],[.45,.14]],[[.54,.14],[.87,.14]]],
  O:[[[.39,.86],[.23,.86],[.15,.73],[.15,.27],[.23,.14],[.39,.14]],
     [[.51,.86],[.67,.86],[.75,.73],[.75,.27],[.67,.14],[.51,.14]]],
  S:[[[.4,.86],[.2,.86],[.14,.7],[.21,.57],[.68,.43],[.76,.3],[.69,.14],[.51,.14]],
     [[.5,.86],[.76,.86]],[[.14,.14],[.4,.14]]]
};

export function drawCarter(record,datum,bottom,api) {
  const {strip,vertex,slab,light}=api;
  const [{pts:p,height_m:roof}]=record.parts;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const f=frame(p[0],p[3]), {xy,w,panel,ledge}=f, mid=w/2;
  // Point toward the visitor for the head, the two jamb figures and the
  // ticket window. Each horizontal section has its own width and depth.
  function relief(x,profiles,tints,segments=light?6:12) {
    const rows=profiles.map(([h,r,depth,z,off=0])=>Array.from({length:segments},(_,k)=>{
      const a=2*Math.PI*k/segments;
      return xy(x+off+r*Math.cos(a),z-depth*Math.sin(a));
    }));
    for(let j=1;j<rows.length;j++){
      const a=rows[j-1],b=rows[j];
      for(let k=0;k<segments;k++){
        const l=(k+1)%segments;
        strip(a[k],a[l],datum+profiles[j-1][0],datum+profiles[j][0],tints[j-1]??gold,b[l],b[k]);
      }
    }
    slab(rows.at(-1),datum+profiles.at(-1)[0],tints.at(-1));
  }
  // A narrow chin, long nose, strongly rimmed eyes and exposed ears are
  // visible in the street photograph. Use the same face at reduced scale
  // on the standing figures. Stations give height above chin, half-width,
  // projection at center, and rise of the nose above the cheek.
  function face(cx,base,scale,back,large) {
    const sections=[
      [0,.119,.37,0],[.056,.255,.53,0],[.14,.339,.605,0],[.24,.398,.61,0],
      [.33,.45,.575,0],[.47,.504,.61,0],[.59,.548,.594,.025],
      [.651,.57,.576,.137],[.71,.596,.57,.233],[.78,.618,.558,.241],
      [.879,.646,.547,.181],[1.02,.689,.542,.125],[1.136,.714,.517,.102],
      [1.229,.724,.532,.083],[1.319,.732,.577,.041],[1.44,.752,.592,0],
      [1.59,.746,.582,0],[1.745,.716,.539,0],[1.846,.597,.45,0],
      [1.917,.396,.31,0],[1.956,.189,.189,0]
    ];
    const depth=(x,[h,r,d,n])=>{
      const q=Math.abs(x), side=Math.sqrt(Math.max(0,1-(q/r)**2));
      const brow=Math.exp(-(((q-.329)/.241)**2));
      const socket=.075*Math.exp(-(((h-1.14)/.116)**2));
      const cheek=.062*Math.exp(-(((h-.929)/.146)**2));
      const nose=n*Math.exp(-((q/(h<.82 ? .138 : .092))**2));
      return d*side+brow*(cheek-socket)+nose;
    };
    const xyAt=(x,z)=>xy(cx+x*scale,back+z*scale);
    const y=h=>datum+base+scale*h;
    const count=large?(light?14:26):(light?10:16);
    let previous;
    for(const section of sections) {
      const [h,r]=section;
      // A continuous surface runs from the ears over both cheekbones
      // and the bridge. Return the sides to the headcloth.
      const row=Array.from({length:count+1},(_,i)=>{
        const x=r*Math.sin(Math.PI*(i/count-.5));
        return xyAt(x,depth(x,section));
      });
      row.unshift(xyAt(-r*.84,-.24));
      row.push(xyAt(r*.84,-.24));
      if(previous) {
        for(let i=1;i<row.length;i++) strip(previous.row[i-1],previous.row[i],y(previous.h),y(h),
          gold,row[i],row[i-1]);
      } else {
        for(let i=2;i<row.length;i++) {
          for(const p of [row[0],row[i],row[i-1]]) vertex(p,y(h),ochre);
        }
      }
      previous={row,h};
    }
    slab(previous.row,y(previous.h),gold);
    // Sweep a tapered strip over the face. Interpolate on the same
    // profiles as the cheeks so the lids and lips follow the curvature.
    const stroke=(sign,points,tint)=>{
      let prev;
      for(const [u,h,t,lift] of points) {
        const x=sign*u;
        const edge=(height,extra)=>{
          const j=sections.findIndex(p=>p[0]>=height),a=sections[j-1],b=sections[j];
          const z=depth(x,a)+(depth(x,b)-depth(x,a))*(height-a[0])/(b[0]-a[0]);
          return [xyAt(x,z+extra),y(height)];
        };
        const row=[edge(h-t,lift),edge(h+t,lift)];
        if(prev) {
          const [a,b]=prev,[c,d]=row;
          for(const p of sign===1?[a,c,d,a,d,b]:[c,a,b,c,b,d]) vertex(...p,tint);
        }
        prev=row;
      }
    };
    for(const side of [-1,1]) {
      stroke(side,[[.115,1.31,.023,.025],[.193,1.347,.055,.038],[.33,1.381,.058,.042],
        [.465,1.388,.046,.038],[.598,1.37,.008,.019]],bronze);
      stroke(side,[[.117,1.15,.012,.021],[.23,1.157,.052,.036],[.325,1.173,.067,.047],
        [.448,1.185,.042,.035],[.566,1.21,.011,.02]],ink);
      if(!light || large) {
        stroke(side,[[.16,1.148,.008,.042],[.253,1.154,.031,.057],[.35,1.169,.037,.059],
          [.446,1.182,.022,.047],[.495,1.194,.006,.035]],ivory);
        stroke(side,[[.257,1.156,.015,.069],[.298,1.165,.042,.079],
          [.344,1.171,.035,.08],[.371,1.176,.009,.063]],ink);
        stroke(side,[[.08,.644,.008,.034],[.137,.669,.027,.047],[.208,.682,.011,.029]],bronze);
      }
      relief(cx+scale*side*.717,[[.809,.035,.054],[.904,.086,.086],[1.141,.112,.115],
        [1.278,.082,.079],[1.317,.032,.046]].map(([h,r,d])=>[base+h*scale,r*scale,d*scale,back+.089*scale]),
        [ochre,gold,gold,gold],light?6:10);
      stroke(side,[[0,.408,.039,.037],[.083,.426,.05,.054],[.18,.412,.04,.035],[.304,.387,.009,.022]],bronze);
      stroke(side,[[0,.343,.04,.041],[.112,.349,.039,.047],[.23,.37,.013,.026]],ochre);
    }
  }
  const tri=(a,b,c,color,d)=>{for(const [x,h] of [a,b,c])vertex(xy(x,d),datum+h,color);};
  const rounded=(fn,crease=50)=>api.round ? api.round(fn,crease) : fn();
  // The plan marks an 18 ft front and 24 ft rear. The abutment of the
  // two roofs and the depth behind the front display are inferred.
  const left=frame(p[1],p[0]),right=frame(p[3],p[2]),bay=6.2,low=5.486;
  for(const [side,x] of [[left,left.w-bay],[right,bay]]) {
    side.panel(0,side.w,bottom-datum,low,'#baa385');
    side.panel(side===left?0:x,side===left?x:side.w,low,roof,'#ceb897');
    side.panel(0,side.w,.12,.41,bronze,.035);
    for(let i=0;i<12;i++){
      const t=side.w*(i+.5)/12;
      side.panel(t-.07,t+.07,.41,low,'#ad977a',.04);
    }
  }
  // Newberry 417520, looking south. The scenic parapet turns the
  // corner over the north wall of the 18-foot bay. Its sign is about
  // 70 by 13 pixels in the card. The return depth is inferred.
  const span=5.48;
  const returnWall=frame(right.xy(0,-.16),right.xy(span,-.16));
  returnWall.ledge(.012,span,low,8.94,'#ceb897',.16,'#a27a55');
  strip(right.xy(span,-.16),right.xy(0,-.16),datum+low,datum+8.94,'#a27a55');
  right.ledge(0,span,7.88,8.83,ink,.085,bronze);
  right.ledge(0,span,8.83,8.94,ochre,.104,bronze);
  // The pale solid capitals are narrower than the marquee stencil.
  // A smaller pair of letters sits at mid-height between the two words.
  const sideCaps={
    E:[[[.807,.918],[.11,.918],[.11,.082],[.807,.082]],[[.11,.52],[.716,.52]]],
    M:[[[.096,0],[.096,.91],[.174,.91],[.45,.41],[.726,.91],[.804,.91],[.804,0]]],
    T:[[[.019,.918],[.881,.918]],[[.45,.918],[.45,0]]],
    L:[[[.11,1],[.11,.082],[.82,.082]]],
    Y:[[[.036,.982],[.45,.503],[.864,.982]],[[.45,.503],[.45,0]]]
  };
  function sideWord(label,start,width,height) {
    const face={xy:(x,d)=>right.xy(x,d+.083)};
    word(face,label,start,8.355-height/2,height,ivory,
      {glyphs:sideCaps,width,gap:height*.081,radius:.092,depth:.054});
  }
  sideWord('TEMPLE',.117,2.166,.583);
  sideWord('OF',2.369,.458,.384);
  sideWord('MYSTERY',2.919,2.449,.583);
  const a=left.xy(left.w-bay),b=right.xy(bay);
  strip(p[2],p[1],bottom,datum+roof,'#bba17f');
  // T-4436: the back of the auditorium, toward the west walk: the stage door and vents.
  // T-4624: painted as the Koss panorama prints the sheds beside the drive, with a
  // dressing-room shed and packing cases against it, and the two long sides carried round.
  {
    const g=frame(p[2],p[1]),shed=[1.2,6.1],goods=g.w*.62+2.2;
    dressBack(g,datum,api,roof,'#bba17f',{door:g.w*.62,vents:3,bottom,paint:'#e6dabd',leanTo:shed,goods});
    api.walkEdges(record.parts[0],[g.xy(shed[0]),g.xy(shed[0],1.5),g.xy(shed[1],1.5),g.xy(shed[1])],
      [g.xy(goods-.6),g.xy(goods-.6,1),g.xy(goods+2.9,1),g.xy(goods+2.9)]);
    for(const [from,to] of [[right.xy(bay+.2),p[2]],[p[1],left.xy(left.w-bay-.2)]]) {
      const s=frame(from,to);
      dressBack(s,datum,api,roof,'#bba17f',{vents:3,bottom,paint:'#bfa679',windows:[.16,.24,.6,.68].map(t=>t*s.w)});
    }
  }
  strip(a,b,datum+low,datum+roof,ochre);
  slab([p[1],a,b,p[2]],datum+roof,'#665950');
  slab([a,p[0],p[3],b],datum+low,'#736456');
  showEntrance(f,datum,bottom,api,8.94,ivory,mid-3.2,mid+3.2,4.39,1.21,'#a08a71');
  strip(p[3],p[0],datum+low,datum+8.94,'#a27a55');
  ledge(0,w,8.59,8.94,ochre,.26);
  const stripes=light?39:70;
  for(let i=0;i<stripes;i++) panel(i*w/stripes,i*w/stripes+.045,7.48,8.59,green,.04);
  panel(0,w,7.46,7.54,blue,.055);
  ledge(mid-3.35,mid+3.35,4.39,5.38,ink,.043);
  ledge(mid-3.3,mid+3.3,4.39,5.31,ivory,.07,bronze);
  ledge(mid-3.47,mid+3.47,5.99,6.17,blue,.41);
  for(let i=0;i<33;i++) panel(mid-3.3+.2*i,mid-3.24+.2*i,5.33,5.99,ochre,.046);
  // Two rows of the photographed sign with a sawtooth valance.
  function textAt(str,x,y,size,tint) {
    let pos=x-(str.length*1.07-.17)*size/2;
    for(const s of str.split(' ')) {
      word(f,s,pos,y,size,tint);
      pos+=(s.length+1)*1.07*size;
    }
  }
  // Keep the small stencil breaks and the outlined upper row. The
  // wider break after THE separates the two groups beside the head.
  function marquee(label,center,y,width,height,glyphs,outlined) {
    const style={glyphs,width,gap:outlined ? .065 : .051,space:.25,
      depth:outlined ? .083 : .093,radius:outlined ? .1 : .115};
    word(f,label,center-width/2,y,height,ink,style);
    if(outlined) word(f,label,center-width/2,y,height,ivory,
      {...style,outerRadius:style.radius,radius:.045,frontOffset:.022,inlay:true,inset:.051});
  }
  marquee('CARTER',mid-3.58,6.36,3.35,.79,fascia,true);
  marquee('THE GREAT',mid+3.55,6.36,3.94,.79,fascia,true);
  marquee('TEMPLE',mid-2.11,4.53,2.1,.65,stencil,false);
  marquee('OF',mid-.61,4.61,.63,.49,stencil,false);
  marquee('MYSTERY',mid+1.51,4.53,3.26,.65,stencil,false);
  for(let k=0;k<29;k++) {
    const x=mid-3.35+k*6.7/29;
    const left=[x,4.42],tip=[x+.115,4.17],right=[x+.23,4.42];
    tri(left,tip,right,k%2?gold:red,.11);
    if(!light) {
      tri(left,right,tip,bronze,.026);
      // Narrow dark returns under the alternating points, seen from
      // ticket height. The bases tuck into the raised sign fascia.
      for(const [a,b] of [[left,tip],[tip,right]]) {
        for(const [[u,v],d] of [[a,.026],[b,.026],[b,.11],[a,.026],[b,.11],[a,.11]]) {
          vertex(xy(u,d),datum+v,bronze);
        }
      }
    }
  }
  // At the fitted camera the dark board starts above the ticket window,
  // well right of the centre of the marquee. No copy can be made out.
  const board=frame(xy(0,-.18),xy(w,-.18));
  const start=mid+.53, end=mid+2.72;
  board.ledge(start,end,2.46,4.39,bronze,.245,ink);
  board.panel(end,start,2.46,4.39,ink,0);
  panel(start+.11,end-.11,2.58,4.26,'#262830',.076);
  ledge(start-.002,end+.002,2.44,2.546,gold,.162,bronze);
  for(const side of [-1,1]) {
    const post=mid+side*3.206;
    ledge(post-.11,post+.11,0,4.391,ochre,.194,bronze);
    ledge(post-.146,post+.146,0,.224,bronze,.238,blue);
    if(!light) for(let i=0;i<17;i++) {
      const h=.265+.225*i;
      const a=[post-.124,h],b=[post+.124,h],c=[post,h+.21];
      tri(a,b,c,i%2?blue:bronze,.208);
    }
  }
  if(!light) {
    for(let i=0;i<12;i++) {
      const x=start+.009+.181*i;
      tri([x,2.46],[x+.09,2.257],[x+.181,2.46],gold,.129);
    }
    for(let i=0;i<9;i++) {
      const h=2.472+i*.195;
      tri([start+.012,h],[start+.012,h+.195],[start-.131,h+.097],gold,.127);
    }
  }
  // Keep the chamfered glass bay astride the left edge of the board.
  const counter=mid+.85;
  const ticket=[[-.86,0],[-.86,.327],[-.536,.676],[.536,.676],[.86,.327],[.86,0]]
    .map(([x,d])=>xy(counter+x,d));
  // Leave elbow room behind the cashier opposite the tray.
  const back=[xy(counter-.86,-.113),xy(counter+.86,-.113)];
  strip(back[0],ticket[0],bottom,datum+1.998,bronze);
  strip(ticket.at(-1),back[1],bottom,datum+1.998,bronze);
  strip(back[1],back[0],bottom,datum+1.998,bronze);
  strip(back[0],back[1],bottom,datum+1.998,ink);
  for(let i=0;i<ticket.length-1;i++) {
    const g=frame(ticket[i],ticket[i+1]),{w,ledge,panel}=g;
    ledge(0,w,0,.979,ochre,.021,bronze);
    ledge(0,w,.066,.177,bronze,.034,ink);
    ledge(-.016,w+.016,.979,1.049,gold,.074,bronze);
    if(i===2)ticketWindow(g,datum,api,1.854,gold,true);
    else ledge(0,w,1.049,1.854,'#435966',.015,ink);
    for(const x of [.022,w-.022]) ledge(x-.022,x+.022,1.049,1.881,ivory,.052,bronze);
    if(i===2) {
      for(const x of [.34,w-.34]) ledge(x-.03,x+.03,1.049,1.863,ivory,.047,bronze);
      ledge(.37,w-.37,1.284,1.32,ivory,.047,bronze);
    }
    if(!light) {
      panel(.053,w-.053,.235,.882,bronze,.043);
      panel(.084,w-.084,.27,.849,red,.051);
      panel(.049,w-.049,1.755,1.799,green,.026);
    }
    ledge(-.019,w+.019,1.854,1.941,ivory,.092,ochre);
    ledge(-.028,w+.028,1.941,1.998,blue,.116,bronze);
  }
  slab([back[0],...ticket,back[1]],datum+.018,bronze);
  slab([back[0],...ticket,back[1]],datum+1.998,bronze);
  // A single white globe on the standard beside the booth.
  const post=mid+2.96;
  // The lamp and the angled ticket booth stand proud of the building.
  // Do not block the stretches of pavement to either side of them.
  const base=Array.from({length:9},(_,j)=>xy(post+.12*Math.cos(j*Math.PI/4),.478+.12*Math.sin(j*Math.PI/4)));
  api.walkEdges(record.parts[0],[...p,p[0]],ticket,base);
  relief(post,[[0,.12,.12,.478],[.21,.112,.112,.478],[.32,.059,.059,.478],
    [3.588,.052,.052,.478],[3.674,.104,.104,.478]],[blue,bronze,ivory,bronze],8);
  // Seat the opal globe in a flared socket. Close the top of the bulb
  // above the final latitude so it stays solid from an elevated view.
  if(!light) {
    relief(post,[[3.584,.061,.061,.478],[3.609,.101,.101,.478],
      [3.644,.098,.098,.478],[3.685,.145,.145,.478],[3.720,.145,.145,.478]],
      ['#81969e',bronze,gold,'#bfc8c5'],12);
  }
  // T-4593: enough sides for a round outline on a phone, shaded as one
  // curved surface (the owner: round things must not look blocky).
  const steps=light?8:12;
  const globe=Array.from({length:steps+1},(_,i)=>{
    const t=2.82*(i/steps-.5),r=.256*Math.cos(t);
    return [3.892+.256*Math.sin(t),r,r,.478];
  });
  rounded(()=>relief(post,globe,globe.map(()=> '#faedcf'),light?14:20));
  for(const dir of [-1,1]) {
    const x=mid+dir*4.08;
    panel(x-.59,x+.59,1.53,4.19,blue,.067);
    panel(x-.48,x+.48,1.64,4.07,red,.081);
    // Painted portrait inside the frame. The separate header and jambs
    // remain relief. UVs above 1 select the 1933 extension of openingAtlas.
    for (const [dx,h,u,v] of [[-.45,1.7,1.07,.02],[.45,1.7,1.53,.02],[.45,3.59,1.53,.98],
        [-.45,1.7,1.07,.02],[.45,3.59,1.53,.98],[-.45,3.59,1.07,.98]]) {
      vertex(xy(x+dx,.102),datum+h,'#fff9ea',u,v);
    }
    if(!light) {
      textAt('CARTER',x,3.67,.137,ivory);
      ledge(x-.607,x+.607,1.505,1.595,ochre,.174,bronze);
    }
    for(let i=0;i<16;i++){
      const t=mid+dir*(3.36+i*.226);
      panel(t-.044,t+.044,.14,1.05,green,.055);
      tri([t-.099,1.02],[t+.099,1.02],[t,1.38],bronze,.067);
    }
    // T-4593. The street photograph shows no relief above the poster cases:
    // a dark winged emblem is painted flat on the pale wall just over each
    // case, and a loose line drawing fills the panel under the lettering.
    // The wings, the upright body and the disc follow the print; the line
    // drawing is too soft to read, so its strokes keep the places of the
    // dark curves without claiming a subject. Colours are estimates.
    ledge(x-.59,x+.59,4.19,4.27,bronze,.19);
    const fill=(pts,tint,d=.018)=>{
      // Fan from the first point; wind every piece to face the street.
      let area=0;
      pts.forEach(([u,h],k)=>{const [v,g]=pts[(k+1)%pts.length]; area+=u*g-v*h;});
      const q=area>0?pts:pts.slice().reverse();
      for(let k=1;k<q.length-1;k++) tri(q[0],q[k],q[k+1],tint,d);
    };
    const at=(u,h)=>[x+dir*u,h];
    const line=(path,tint,radius,d=.02)=>word(f,'P',0,0,1,tint,
      {glyphs:{P:[path.map(([u,h])=>at(u,h))]},radius,depth:d,inlay:true});
    for(const side of [-1,1]) {
      const wing=pts=>pts.map(([u,h])=>at(side*u,h));
      // Long upper wing, swept up a little at the tip; shorter lower wing.
      const upper=wing([[.07,4.93],[.3,5.01],[.52,5.08],[.67,5.1],[.6,4.98],[.42,4.9],[.2,4.84],[.07,4.83]]);
      const lower=wing([[.07,4.8],[.26,4.8],[.47,4.72],[.36,4.7],[.16,4.71],[.07,4.73]]);
      fill(upper,blue);
      fill(lower,'#3d5266');
      if(!light) {
        line([[side*.12,4.9],[side*.34,4.95],[side*.56,5.03]],'#8fa3ac',.008,.024);
        line([[side*.12,4.76],[side*.3,4.75],[side*.42,4.73]],'#8fa3ac',.007,.024);
      }
      const j=x+.529*side;
      ledge(j-.029,j+.029,1.591,4.082,ochre,.128,bronze);
    }
    // Upright body between the wings, the disc over it and the short tail.
    fill([at(-.07,4.72),at(.07,4.72),at(.085,4.92),at(.05,5.02),at(-.05,5.02),at(-.085,4.92)],ink,.022);
    const sides=light?8:12;
    fill(Array.from({length:sides},(_,k)=>{
      const t=k*2*Math.PI/sides; return [x+.085*Math.cos(t),5.13+.085*Math.sin(t)];
    }),red,.022);
    line([[0,4.72],[0,4.52]],ink,.022);
    line([[-.12,4.6],[0,4.66],[.12,4.6]],ink,.014);
    // The line drawing: an upright with two short bars, a ring and two
    // long curls, in the positions of the dark strokes on the print.
    const pen='#4b3a31';
    line([[-.34,5.36],[-.34,5.9]],pen,.016);
    for(const h of [5.72,5.84]) line([[-.45,h],[-.23,h]],pen,.013);
    const turns=light?6:12;
    const ring=Array.from({length:turns+1},(_,k)=>{
      const t=k*2*Math.PI/turns; return [-.27+.13*Math.cos(t),5.5+.13*Math.sin(t)];
    });
    line(ring,pen,.014);
    line([[-.12,5.74],[.08,5.82],[.3,5.78],[.44,5.64],[.46,5.48],[.36,5.38],[.2,5.4],[.14,5.5],[.22,5.57]],pen,.015);
    line([[-.3,5.3],[-.1,5.25],[.12,5.3],[.34,5.27]],pen,.013);
    const s=mid+dir*5.97;
    ledge(s-.84,s+.84,1.05,1.36,bronze,.22);
    // Paired Egyptian Revival figures stand on low plinths.
    for(const leg of [-1,1]) relief(s+leg*.19,[
      [1.36,.158,.135,.18],[1.58,.115,.12,.18],[1.985,.14,.13,.175],
      [2.233,.17,.158,.172],[2.397,.165,.155,.183],[2.51,.15,.159,.19],[3.23,.188,.165,.167]
    ],[bronze,ochre,ochre,gold,ochre,gold],light?6:10);
    relief(s,[[2.95,.54,.2,.18],[3.38,.52,.24,.19],[4.08,.35,.24,.21],
      [4.26,.37,.23,.21],[4.48,.41,.257,.21],[4.987,.511,.271,.186],
      [5.385,.658,.298,.202],[5.57,.68,.28,.2],[5.736,.595,.258,.21],
      [5.867,.317,.21,.213],[5.98,.185,.18,.22],[6.38,.22,.18,.23]],
      [ivory,ivory,green,gold,gold,gold,gold,ochre,ochre,blue,gold]);
    relief(s,[[5.913,.276,.172,.203],[6.462,.398,.216,.201],
      [6.77,.345,.214,.213],[6.94,.162,.17,.206]],[blue,blue,blue],light?8:14);
    face(s,5.919,.484,.287,false);
    // Broad collar and the short pendant visible below the chin.
    relief(s,[[5.455,.218,.062,.456],[5.653,.602,.088,.407],
      [5.811,.484,.111,.351],[5.941,.23,.093,.326]],[ochre,green,gold],light?8:14);
    ledge(s-.055,s+.055,5.38,5.746,gold,.546,bronze);
    if(!light) {
      for(const sign of [-1,1]) {
        const foot=s+.19*sign;
        relief(foot,[[1.361,.162,.227,.23],[1.442,.164,.234,.236],
          [1.557,.119,.135,.184]],[bronze,ochre],10);
        // Crossed bands of the kilt taper in towards the belt.
        const point=(x,h,d)=>[xy(s+sign*x,d),datum+h];
        const a=point(-.447,3.14,.385),b=point(-.399,3.052,.406);
        const c=point(.283,3.939,.531),d=point(.239,4.017,.532);
        for(const p of sign===1?[a,b,c,a,c,d]:[b,a,c,c,a,d]) vertex(...p,gold);
      }
    }
    for(const arm of [-1,1]) {
      const reach=arm===dir?.76:1.14;
      const hand=arm===dir?3.53:4.21;
      relief(s,[[hand,.055,.071,.32,arm*reach],[hand+.071,.101,.108,.354,arm*reach],
        [hand+.172,.121,.132,.36,arm*reach],[hand+.264,.087,.098,.347,arm*(reach-.035)],
        [hand+.30,.109,.119,.343,arm*(reach-.053)],[hand+.397,.112,.125,.325,arm*(reach-.09)],
        [4.823,.13,.152,.28,arm*(arm===dir ? .74 : .855)],[5.003,.132,.159,.266,arm*.747],
        [5.317,.169,.191,.226,arm*.666],[5.558,.153,.178,.207,arm*.582],[5.71,.083,.11,.21,arm*.517]],
        [ochre,gold,gold,bronze,blue,ochre,gold,gold,gold,ochre],light?6:10);
    }
  }
  // Thin horizontal stripes on the hanging sides turn into vertical
  // ribs across the forehead. Keep the crown at the fitted 9.77 metres.
  const hood=[],bands=[];
  const ribs=light?14:17;
  for(let i=0;i<=ribs;i++) {
    const h=6.17+3.6*i/ribs;
    const add=(y,tint)=>{
      const r=1.67-.105*(y-6.17)-Math.max(0,y-8.8)**2*.8;
      hood.push([y,r,.45,.24]);
      bands.push(tint);
    };
    add(h,gold);
    if(i<ribs) add(h+2.7/ribs,blue);
  }
  relief(mid,hood,bands,light?12:24);
  // Inset below the jaw and a raised lower border around the beard.
  relief(mid,[[6.19,.28,.13,.64],[6.45,.582,.143,.64],
    [7.26,.731,.148,.636],[8.3,.834,.145,.62]],[blue,ink,ink],light?10:18);
  for(const side of [-1,1]) {
    relief(mid,[[6.259,.043,.041,.86,.141*side],[6.331,.14,.066,.854,.27*side],
      [6.478,.117,.063,.835,.454*side],[6.707,.084,.062,.787,.57*side],
      [7.036,.059,.057,.745,.644*side],[7.67,.05,.038,.723,.7*side]],
      [ochre,gold,gold,gold,ochre],light?6:10);
  }
  relief(mid,[[6.295,.16,.103,.875],[6.37,.203,.168,.897],[6.93,.16,.16,.969],
    [7.151,.181,.167,.944]],[bronze,ochre,gold],light?8:14);
  if(!light) for(let i=0;i<7;i++) {
    const h=6.398+i*.079;
    relief(mid,[[h,.198-.005*i,.17,.909+.009*i],
      [h+.024,.199-.005*i,.172,.91+.009*i]],[bronze],12);
  }
  face(mid,6.973,1.029,.764,true);
  const cap=[[8.78,.778,.646],[8.88,.811,.652],[9.19,.923,.574],
    [9.435,.963,.432],[9.616,.747,.322],[9.737,.514,.208],[9.77,.46,.159]];
  for(let i=1;i<cap.length;i++) {
    const [h,r,d]=cap[i-1],[j,s,e]=cap[i];
    const edge=(t,radius,depth)=>xy(mid+radius*Math.sin(t),.736+depth*Math.cos(t));
    for(const side of [-1,1]) {
      const pair=width=>[xy(mid+side*width,.736),xy(mid+side*width*.931,.39)];
      const bottom=pair(r),upper=pair(s);
      if(side<0) { bottom.reverse(); upper.reverse(); }
      strip(...bottom,datum+h,datum+j,bronze,upper[1],upper[0]);
    }
    for(let k=-7;k<7;k++) {
      const a=Math.PI*k/14;
      for(const [start,end,tint] of [[0,.21,blue],[.21,1,gold]]) {
        const t=a+start*Math.PI/14,u=a+end*Math.PI/14;
        strip(edge(t,r,d),edge(u,r,d),datum+h,datum+j,i===1?bronze:tint,edge(u,s,e),edge(t,s,e));
      }
    }
  }
  const top=Array.from({length:17},(_,i)=>{
    const t=Math.PI*(i/16-.5);
    return xy(mid+.46*Math.sin(t),.736+.159*Math.cos(t));
  });
  top.push(xy(mid+.46*.931,.39),xy(mid-.46*.931,.39));
  slab(top,datum+9.77,gold);
  // Central crest on the brow. The detail of the emblem is indistinct.
  relief(mid,[[8.89,.112,.041,1.381],[8.97,.146,.061,1.371],[9.07,.063,.076,1.351],
    [9.23,.079,.075,1.295],[9.32,.119,.086,1.248],[9.435,.061,.046,1.225]],
    [bronze,ochre,bronze,ochre,gold],light?6:12);
  // T-4593. Two framed boards stand out on the drive, toward visitors
  // coming down from the north, at the right of the street photograph
  // (934 x 557: x 817-859 and 905-934, y 335-417). Their feet fall about
  // 41 px under the foot of the wall, which at the fitted camera puts
  // them some 11 m out from the building line and 3 to 4.5 m beyond its
  // north end. The nearer one is a head-and-shoulders portrait of a bald
  // man in dark clothes; the other is cut by the edge of the print and
  // keeps only its pale ground and dark masses. Sizes follow the print;
  // the trestle behind, the lean and every colour are estimates.
  function placard(along,out,width,height,art) {
    // Face the photographer: local s runs to his right, b away from him.
    const nx=.458,no=.889, lean=.17, foot=.1;
    const P=(s,h,b=0)=>[xy(along+no*s-nx*(h*lean+b),out-nx*s-no*(h*lean+b)),datum+foot+h];
    const quad=(a,b,c,d,tint)=>{for(const q of [a,b,c,a,c,d])vertex(...q,tint);};
    const half=width/2, rim=.045, wood='#2c2622';
    // Frame, sheet, back and the two edges a walker passes.
    quad(P(-half,0,-.03),P(half,0,-.03),P(half,height,-.03),P(-half,height,-.03),wood);
    quad(P(half,0,.03),P(-half,0,.03),P(-half,height,.03),P(half,height,.03),'#5b4a3a');
    for(const e of [-half,half]) {
      const [a,b]=e<0?[.03,-.03]:[-.03,.03];
      quad(P(e,0,a),P(e,0,b),P(e,height,b),P(e,height,a),wood);
    }
    quad(P(-half,height,-.03),P(half,height,-.03),P(half,height,.03),P(-half,height,.03),wood);
    const inner=(u,v,b=-.04)=>P(u*(half-rim)*2,rim+v*(height-2*rim),b);
    const shape=(pts,tint,b=-.04)=>{
      let area=0;
      pts.forEach(([u,v],k)=>{const [g,h]=pts[(k+1)%pts.length]; area+=u*h-g*v;});
      const q=area>0?pts:pts.slice().reverse();
      for(let k=1;k<q.length-1;k++) for(const [u,v] of [q[0],q[k],q[k+1]]) vertex(...inner(u,v,b),tint);
    };
    const oval=(cu,cv,ru,rv,n=light?10:16)=>Array.from({length:n},(_,k)=>{
      const t=k*2*Math.PI/n; return [cu+ru*Math.cos(t),cv+rv*Math.sin(t)];
    });
    art(shape,oval);
    // Trestle legs: the two front feet and one prop behind.
    const leg=(s,h0,h1,b0,b1)=>{
      const a=P(s-.02,h0,b0),b=P(s+.02,h0,b0),c=P(s+.02,h1,b1),d=P(s-.02,h1,b1);
      quad(a,b,c,d,wood); quad(b,a,d,c,wood);
    };
    for(const e of [-half+.05,half-.05]) leg(e,-foot,0,0,0);
    const prop=height*.82;
    leg(0,-foot,prop,.6,.03);
  }
  placard(17.29,11.42,.76,1.44,(shape,oval)=>{
    // A studio portrait: grey ground darker at the top corners, black
    // coat, white collar, a bald head lit from the right, a moustache.
    shape([[-.5,0],[.5,0],[.5,1],[-.5,1]],'#756d61');
    for(const e of [-1,1]) shape([[e*.5,1],[e*.5,.62],[e*.14,1]],'#4d473f',-.042);
    shape([[-.5,0],[.5,0],[.5,.33],[.3,.43],[.1,.47],[-.1,.47],[-.3,.43],[-.5,.33]],'#1b1a1f',-.043);
    for(const e of [-1,1]) shape([[e*.1,.47],[e*.2,.45],[e*.07,.2],[e*.03,.2]],'#2c2a31',-.045);
    shape([[-.1,.47],[.1,.47],[0,.29]],'#ebe2ce',-.046);
    shape([[-.025,.44],[.025,.44],[.02,.31],[0,.29],[-.02,.31]],'#2a2328',-.049);
    shape(oval(0,.5,.1,.06),'#c9a985',-.046);
    for(const e of [-1,1]) shape(oval(e*.212,.655,.032,.058,8),'#c7a37f',-.046);
    shape(oval(0,.68,.208,.235),'#c5a17c',-.049);
    shape(oval(.035,.69,.165,.215),'#d9ba96',-.052);
    shape(oval(.07,.76,.1,.1),'#e2c6a3',-.054);
    shape([[-.02,.69],[.012,.69],[.03,.61],[-.03,.61]],'#bd9872',-.055);
    shape([[-.1,.585],[-.03,.6],[.03,.6],[.1,.585],[.085,.553],[0,.572],[-.085,.553]],'#4a3f3a',-.056);
    for(const e of [-1,1]) {
      shape(oval(e*.078,.682,.024,.01,6),'#3a302c',-.056);
      shape([[e*.04,.712],[e*.12,.72],[e*.12,.71],[e*.04,.703]],'#6b594b',-.056);
    }
  });
  placard(18.65,11.17,.76,1.44,(shape,oval)=>{
    // Cut by the edge of the print: a pale ground, a dark standing
    // figure and a dark low mass beside it. No subject is claimed.
    shape([[-.5,0],[.5,0],[.5,1],[-.5,1]],'#ddd3bc');
    shape(oval(-.2,.74,.07,.058,8),'#4a4340',-.046);
    shape([[-.3,.16],[-.1,.16],[-.12,.64],[-.2,.69],[-.28,.64]],'#4a4340',-.046);
    shape([[-.02,.4],[.44,.4],[.44,.5],[-.02,.5]],'#5a524d',-.046);
    for(const u of [.03,.37]) shape([[u,.16],[u+.04,.16],[u+.04,.4],[u,.4]],'#5a524d',-.046);
  });
}
