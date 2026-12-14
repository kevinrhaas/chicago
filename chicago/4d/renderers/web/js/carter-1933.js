// Carter's scenic front faces Leif Eriksen Drive. The Midway plate shows
// the sign rising above the long auditorium. See MIDWAY.md for the limits.
import { facadeFrame } from './exhibition-facades-1933.js';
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
  const tri=(a,b,c,color,d)=>{for(const [x,h] of [a,b,c])vertex(xy(x,d),datum+h,color);};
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
  const a=left.xy(left.w-bay),b=right.xy(bay);
  strip(p[2],p[1],bottom,datum+roof,'#bba17f');
  strip(a,b,datum+low,datum+roof,ochre);
  slab([p[1],a,b,p[2]],datum+roof,'#665950');
  slab([a,p[0],p[3],b],datum+low,'#736456');
  strip(p[0],p[3],bottom,datum+8.94,ivory);
  strip(p[3],p[0],datum+low,datum+8.94,'#a27a55');
  ledge(0,w,8.59,8.94,ochre,.26);
  const stripes=light?39:70;
  for(let i=0;i<stripes;i++) panel(i*w/stripes,i*w/stripes+.045,7.48,8.59,green,.04);
  panel(0,w,7.46,7.54,blue,.055);
  panel(mid-3.35,mid+3.35,0,5.38,ink,.043);
  panel(mid-3.3,mid+3.3,4.39,5.31,ivory,.07);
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
  // Independent height and advance accommodate the narrow, tall letters.
  function marquee(label,center,y,width,height,glyphs,outlined) {
    const face={xy:(x,d)=>xy(center-width/2+x*width/(label.length-.1),d)};
    const style={advance:1,glyphs,depth:outlined ? .083 : .093,radius:outlined ? .1 : .115};
    const scaled={xy:(x,d)=>face.xy(x/height,d)};
    word(scaled,label,0,y,height,ink,style);
    if(outlined) word(scaled,label,0,y,height,ivory,
      {...style,radius:.045,frontOffset:.014,inlay:true});
  }
  marquee('CARTER',mid-3.58,6.36,3.35,.79,fascia,true);
  marquee('THE GREAT',mid+3.55,6.36,3.94,.79,fascia,true);
  marquee('TEMPLE',mid-2.11,4.53,2.1,.65,stencil,false);
  marquee('OF',mid-.61,4.61,.63,.49,stencil,false);
  marquee('MYSTERY',mid+1.51,4.53,3.26,.65,stencil,false);
  for(let k=0;k<29;k++) {
    const x=mid-3.35+k*6.7/29;
    tri([x,4.42],[x+.115,4.17],[x+.23,4.42],k%2?gold:red,.11);
  }
  // The pavilion is a solid building. The closed ticket booth projects
  // only as shallow relief within the entrance reveal.
  panel(mid+.05,mid+2.45,2.5,4.13,bronze,.065);
  panel(mid+.16,mid+2.34,2.62,4.02,'#262830',.076);
  ledge(mid-.48,mid+.52,0,1.12,ochre,.32);
  ledge(mid-.48,mid+.52,1.12,2.05,'#38454b',.3);
  for(const x of [-.46,0,.46]) ledge(mid+x-.025,mid+x+.025,1.09,2.1,gold,.317);
  ledge(mid-.58,mid+.62,2.05,2.16,ivory,.37);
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

    }
    for(let i=0;i<16;i++){
      const t=mid+dir*(3.36+i*.226);
      panel(t-.044,t+.044,.14,1.05,green,.055);
      tri([t-.099,1.02],[t+.099,1.02],[t,1.38],bronze,.067);
    }
    // Masks above the two posters sit to either side of the canopy.
    ledge(x-.59,x+.59,4.19,4.27,bronze,.19);
    relief(x,[[4.26,.14,.08,.21],[4.55,.46,.19,.22],[5.4,.58,.26,.24],
      [5.82,.43,.16,.19]],[ochre,ivory,gold],8);
    if(!light) {
      for(const side of [-1,1]) {
        const mark=(a,b,c,d)=>tri(a,side<0?b:c,side<0?c:b,bronze,d);
        mark([x+side*.045,5.02],[x+side*.4,5.16],[x+side*.22,4.97],.508);
        mark([x+side*.04,4.78],[x+side*.36,4.73],[x+side*.19,4.65],.456);
      }
      relief(x,[[4.9,.1,.08,.51],[5.27,.066,.04,.45]],[ochre],6);
    }
    const s=mid+dir*5.97;
    ledge(s-.84,s+.84,1.05,1.36,bronze,.22);
    // Paired Egyptian Revival figures stand on low plinths.
    for(const leg of [-1,1]) relief(s+leg*.19,[
      [1.36,.18,.13,.18],[1.58,.115,.12,.18],[2.42,.18,.155,.16],[3.23,.17,.16,.16]
    ],[bronze,ochre,gold],6);
    relief(s,[[2.95,.54,.2,.18],[3.38,.52,.24,.19],[4.08,.35,.24,.21],
      [4.26,.37,.23,.21],[5.57,.68,.28,.2],[5.8,.59,.25,.21],
      [5.98,.185,.18,.22],[6.38,.22,.18,.23]],[ivory,ivory,green,gold,ochre,blue,gold]);
    relief(s,[[5.87,.16,.16,.36],[6.28,.38,.22,.3],[6.71,.38,.24,.29],[6.94,.23,.16,.28]],
      [ochre,gold,blue],8);
    for(const arm of [-1,1]) {
      const reach=arm===dir?.76:1.14;
      const hand=arm===dir?3.53:4.21;
      relief(s,[[hand,.059,.075,.32,arm*reach],[hand+.18,.117,.132,.35,arm*reach],
        [hand+.31,.09,.099,.33,arm*(reach-.06)],[hand+.4,.115,.123,.32,arm*(reach-.09)],
        [5.03,.139,.16,.27,arm*.75],[5.54,.16,.18,.17,arm*.59]],
        [ochre,gold,blue,ochre,gold],6);
    }
    if(!light) {
      relief(s,[[6.23,.064,.05,.54],[6.45,.035,.044,.5]],[bronze],6);
      panel(s-.073,s+.073,6.13,6.16,bronze,.521);
      for(const sign of [-1,1]) {
        const eye=s+.145*sign;
        panel(eye-.09,eye+.09,6.43,6.47,ink,.542);
      }
    }
  }
  // Model the broad striped headcloth separately from the face.
  const hood=[];
  for(let k=0;k<=16;k++) {
    const y=6.17+k*.225;
    hood.push([y,1.67-.105*(y-6.17)-Math.max(0,y-8.8)**2*.8,.45,.24]);
  }
  relief(mid,hood,hood.map((_,i)=>i%2?blue:gold),light?8:16);
  relief(mid,[[6.42,.22,.12,.79],[6.96,.24,.15,.81],[7.16,.27,.23,.8],
    [7.27,.48,.32,.78],[7.92,.76,.42,.79],[8.76,.84,.39,.79],
    [9.09,.73,.34,.7],[9.44,.43,.26,.67]],[bronze,gold,ochre,gold,gold,ochre,gold],light?10:20);
  relief(mid,[[7.91,.19,.135,1.22],[8.04,.145,.18,1.24],[8.56,.083,.065,1.15]],[bronze,ochre],6);
  for(const s of [-1,1]) {
    const x=mid+s*.365;
    panel(x-.18,x+.18,8.27,8.36,ink,1.225);
    panel(x-.225,x+.225,8.48,8.55,bronze,1.235);
  }
  panel(mid-.22,mid+.22,7.64,7.7,bronze,1.21);
}
