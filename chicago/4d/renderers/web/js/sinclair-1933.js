// Sinclair Prehistoric Exhibit. The artificial hill and the figures are one
// outdoor display. Model the fair's sculptures, including their trailing tails.
// See SINCLAIR.md for review cameras and the inferred limits.
import { signWriter } from './exhibition-signs-1933.js';
import { drawFairFingerpost } from './fair-directions-1933.js';

const tau = Math.PI*2;
const add = (a,b,t=1) => a.map((v,i)=>v+t*b[i]);
const unit = v => {
  const length=Math.hypot(...v);
  return v.map(n=>n/length);
};
const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
const clay=['#684434','#86563d','#a06c4b','#b78664','#95674d'];
// Eight steps of the same reddish stone, crevice to shoulder.
const rock=['#573a2e','#6a4636','#7f5642','#94674d','#a5775a','#b58869','#c39a7b','#cfaa8c'];
const horn='#e1c291', dark='#302920', sage='#777659';

export function drawSinclair(record,datum,bottom,api) {
  const [cliff,bed]=record.parts;
  const {light,vertex,slab}=api;
  // In this frame the entrance faces the lagoon. Positive x runs along
  // the ridge to the animal's head, positive z out toward the promenade.
  const en=(x,z)=>[1961.2-.8*x+.6*z,-3616.2+.6*x+.8*z];
  const local=([e,n])=>[-.8*(e-1961.2)+.6*(n+3616.2),.6*(e-1961.2)+.8*(n+3616.2)];
  const v=([x,h,z,paint],t)=>vertex(en(x,z),datum+h,paint??t);
  const tri=(a,b,c,t)=>{v(a,t);v(b,t);v(c,t);};
  const quad=(a,b,c,d,t)=>{tri(a,b,c,t);tri(c,d,a,t);};
  const word=signWriter(datum,api);
  const round=api.round ?? (fn=>fn());
  const cell=(x,y,z)=>{const n=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return n-Math.floor(n);};
  function noise(x,y,z) {
    const [i,j,k]=[x,y,z].map(Math.floor), f=[x-i,y-j,z-k].map(t=>t*t*(3-2*t));
    let sum=0;
    for (let c=0;c<8;c++) {
      const a=c&1,b=c>>1&1,d=c>>2;
      sum+=cell(i+a,j+b,k+d)*(a?f[0]:1-f[0])*(b?f[1]:1-f[1])*(d?f[2]:1-f[2]);
    }
    return sum;
  }
  // Each cross section is [x, height, depth, radius in profile, half breadth].
  // Optional fields set the crease shade and the local direction to the crest.
  // Keep shoulder, hock and jaw changes explicit even in the light mesh.
  function sweep(...args) {
    let sections;
    round(()=>{sections=tube(...args);},66,180);
    return sections;
  }
  function tube(rows,tint,sides=light?7:11,belly=tint,place=p=>p,finish) {
    const sections=finish==='back'?[]:null;
    // The hide on both photographs hangs in long folds and pits. Halve the
    // spacing of the rings so they can follow it; the marked rows keep their
    // own numbers for the eyes and the mouth.
    const marked=new Set(rows);
    if (finish && !light) rows=rows.flatMap((row,i)=>{
      if (!i) return [row];
      const p=rows[i-1], mid=Array.from({length:5},(_,k)=>((p[k]??p[3])+(row[k]??row[3]))/2);
      mid.push(0);
      if (p[6]&&row[6]) mid.push(unit(add(p[6],row[6])));
      return [mid,row];
    });
    let prev;
    const join=(a,b)=>a.forEach((p,i)=>{
      const k=(i+1)%sides;
      quad(p,a[k],b[k],b[i],i>=sides*.34&&i<sides*.66?belly:tint);
    });
    rows.forEach(([x,h,z,r,w=r,crease=0,rib],j)=>{
      const p=[x,h,z];
      const ahead=rows[Math.min(j+1,rows.length-1)].slice(0,3);
      const back=rows[Math.max(0,j-1)].slice(0,3);
      const axis=unit(add(ahead,back,-1));
      // When the muzzle turns past ninety degrees, keep the cross sections
      // upright. Limbs instead take their reference from the vertical plane.
      const spine=!!sections;
      const up=rib??(spine?cross(unit([-axis[2],0,axis[0]]),axis):unit([-axis[1],axis[0],0]));
      const side=rib?[0,0,1]:cross(axis,up);
      const surface=(a,d=0)=>add(add(p,up,(r+d)*Math.cos(a)),side,(w+d)*Math.sin(a));
      if (marked.has(rows[j])) sections?.push(surface);
      const ring=Array.from({length:sides},(_,i)=>{
        const a=tau*i/sides;
        let fold=0;
        if (finish) {
          const [u,y,v]=surface(a), size=Math.min(1,r/.8);
          // Folds run down the flanks and round the limbs, so the field is
          // stretched along the fall of the skin.
          fold=(1-Math.abs(2*noise(u*1.7+5,y*.75,v*1.7)-1))**5*.8+(1-Math.abs(2*noise(u*3.6,y*1.6+3,v*3.6)-1))**4*.5;
          fold*=size*(j&&j<rows.length-1 ? 1 : 0);
        }
        const q=place(surface(a,finish ? .022*Math.min(1,r)-.062*fold : 0));
        if (finish) {
          // Modulate paint at shared ring vertices to keep the folds continuous.
          const grain=6*Math.cos(a*4+j*2.1)+7*Math.sin(a*3-j*3.9);
          const shade=spine ? 33*Math.cos(a) : 9*Math.cos(a)+Math.min(0,(h-3.2)*31);
          const shadow=spine?Math.max(0,(4.28-q[1])*15):18*Math.max(0,1-Math.abs(q[2]));
          const tone=Math.max(-85,Math.round((grain+shade-shadow+crease-30*fold)/3)*3);
          q.push(0x77785e+tone*0x010101);
        }
        return q;
      });
      if (!prev) ring.forEach((a,i)=>tri(place(p),ring[(i+1)%sides],a,tint));
      else if (finish && !light && crease) {
        // Round over the skin just before each marked compression under
        // the throat and around the joints. Keep this in the same mesh.
        const fold=ring.map(([x1,y1,z1,color],i)=>{
          const a=tau*i/sides, f=.48+.19*Math.sin(2*a+j);
          const q=[x1,y1,z1];
          const lip=add(q,add(q,prev[i],-1),-f);
          const rise=.03*noise(x1*2.3,y1*2.3+j,z1*2.3);
          return [...add(lip,unit(add(q,p,-1)),rise),color+16*0x010101];
        });
        join(prev,fold);
        join(fold,ring);
      } else join(prev,ring);
      if (j===rows.length-1) ring.forEach((a,i)=>tri(place(p),a,ring[(i+1)%sides],tint));
      prev=ring;
    });
    return sections;
  }
  function oval(x,h,z,rx,ry,rz,t) {
    sweep([[-1,.1],[-.68,.77],[0,1],[.68,.77],[1,.1]].map(([a,b])=>
      [x+a*rx,h,z,b*ry,b*rz]),t,light?5:8);
  }
  // T-4604. The rock on both photographs is sprayed plaster over mesh: broad
  // rounded swells, creases where two lumps meet, overhung ledges and no flat
  // facet anywhere. Lay it as finely divided lumps, shaded as one surface.
  // The tones step from the damp crevices up to the sunlit shoulders.
  // How far a point is worn back into the rock, 0 to 1, in local metres.
  const wear=(x,y,z,seed)=>{
    const swell=noise(x*.55+seed,y*.7,z*.55), lump=noise(x*1.5,y*1.7+seed,z*1.5);
    const crease=Math.abs(2*noise(x*.95+9,y*1.15+4,z*.95+seed)-1);
    const shelf=Math.abs(((y+.5*swell)/.92%1+1)%1-.5)*2;    // a bed about every metre
    return Math.min(1,Math.max(0,.4*swell+.24*lump+.42*Math.max(0,1-crease*4)+.2*Math.max(0,1-shelf*4)));
  };
  // The walker's walls are the two outlines, so no lump may swell past them:
  // a point that would is laid back on the nearest edge.
  const outlines=[cliff,bed].map(p=>p.pts.map(local));
  const keep=q=>{
    const [x,,z]=q, pts=outlines[z<-15 ? 0 : 1];
    let within=false, best=Infinity, spot;
    pts.forEach(([a,b],i)=>{
      const [c,d]=pts[(i+1)%pts.length];
      if (b>z!==d>z && x<(c-a)*(z-b)/(d-b)+a) within=!within;
      const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)));
      const u=a+(c-a)*t, v=b+(d-b)*t, r=Math.hypot(x-u,z-v);
      if (r<best) {best=r;spot=[u,v];}
    });
    if (!within) [q[0],q[2]]=spot;
    return q;
  };
  const stoneAt=(x,y,z,w,up)=>{
    const band=noise(3,y*1.9+.3*noise(x*.4,0,z*.4),7);
    const t=.55+.32*up-.62*w+.42*(band-.5)+.3*(noise(x*1.9,y*2.3,z*1.9)-.5);
    return rock[Math.max(0,Math.min(rock.length-1,Math.floor(t*rock.length)))];
  };
  function crag(x,y,z,rx,ry,rz,seed) {
    const big=Math.max(rx,rz)*Math.sqrt(Math.max(1,ry/2));
    const high=z<-15;
    const count=high ? (light?9:16) : light ? big>1.9 ? 11 : 8 : big>1.9 ? 20 : 14;
    // T-4884. In the guide view the high ridge behind SINCLAIR breaks
    // into projecting shelves. Pair a darker recess with a rolled upper
    // lip. Each bump breaks at its own height. Profiles are inferred.
    const levels=high ? (light ?
      [[-.95,.85],[-.4,.76,-.6],[-.31,1,.7],[.24,.78,-.6],[.35,.97,.7],[.82,.62]] :
      [[-.95,.86],[-.66,.95],[-.44,.76,-.7],[-.35,1,-.3],[-.27,.96,.8],
        [.12,.9],[.23,.78,-.75],[.32,1,-.3],[.39,.95,.85],[.75,.73],[.91,.47]]) :
      [[-.95,.86],[-.7,.95],[-.35,.99],[0,1],[.32,.97],[.58,.88],[.78,.71],[.92,.47]];
    const rings=(light && !high ? levels.filter((_,i)=>i%2===0) : levels).map(([h,r,lip],l)=>
      Array.from({length:count},(_,i)=>{
        const u=(i+.5*(l%2))*tau/count+seed*.71;
        // Blocky in plan, as the lumps on the entrance view are.
        const box=1/Math.pow(Math.abs(Math.cos(u+seed))**3.2+Math.abs(Math.sin(u+seed))**3.2,1/3.2);
        const px=x+rx*r*Math.cos(u), py=y+ry*h, pz=z+rz*r*Math.sin(u);
        const w=wear(px,py,pz,seed);
        const lipStrength=high ? .08+.88*noise(px*.64,seed,pz*.64) : 1;
        const k=(lip==null ? r : .88+(r-.88)*lipStrength)*Math.min(1.04,.86+.14*box)*(.955-.27*w);
        const q=[x+rx*k*Math.cos(u),py+ry*.09*(noise(px*.8,seed,pz*.8)-.5),z+rz*k*Math.sin(u)];
        keep(q);
        q.push(stoneAt(...q,w,lip==null?h:h+(lip-h)*lipStrength));
        return q;
      }));
    const lift=noise(seed*1.7,1,2)-.5;
    const crown=[x+rx*.18*lift,y+ry,z-rz*.15*lift,rock[5]];
    round(()=>{
      for (let l=1;l<rings.length;l++) {
        const lo=rings[l-1], hi=rings[l], odd=(l-1)%2;
        for (let i=0;i<count;i++) {
          const j=(i+1)%count;
          // Alternate rings sit half a step round, so split each band into
          // even triangles in place of long diagonals.
          if (odd) {tri(lo[i],hi[(i+1)%count],lo[j]);tri(lo[i],hi[i],hi[(i+1)%count]);}
          else {tri(lo[i],hi[i],lo[j]);tri(lo[j],hi[i],hi[j]);}
        }
      }
      const top=rings.at(-1);
      top.forEach((p,i)=>tri(top[(i+1)%count],p,crown));
    },72,180);
  }
  // The rockwork follows both polygons to grade, including the bend in
  // Sanborn's timber frame. It only ever wears inward from the outline.
  function hill(part,center,levels) {
    const pts=part.pts.map(local), gap=light ? 1.9 : 1.05, rim=[];
    pts.forEach(([x,z],i)=>{
      const [u,v]=pts[(i+1)%pts.length], n=Math.max(1,Math.round(Math.hypot(u-x,v-z)/gap));
      for (let j=0;j<n;j++) rim.push([x+(u-x)*j/n,z+(v-z)*j/n]);
    });
    const tall=levels.at(-1)[0]>1;
    // Subdivide each course so the face can swell and overhang.
    const rows=[];
    levels.forEach((l,i)=>{
      if (!i) return rows.push(l);
      const p=levels[i-1], n=tall ? Math.max(1,Math.round((l[0]-p[0])/(light ? 1.6 : .85))) : 1;
      for (let j=1;j<=n;j++) rows.push(l.map((v,c)=>p[c]+(v-p[c])*j/n));
    });
    let prev;
    round(()=>rows.forEach(([height,k,rough],i)=>{
      const last=i===rows.length-1;
      const row=rim.map(([x,z],j)=>{
        const a=center[0]+(x-center[0])*k, b=center[1]+(z-center[1])*k;
        const w=i&&!last&&tall ? wear(a,height,b,3) : 0, s=1-.13*w;
        const h=last ? height : height+rough*(noise(x*.45,i*.6,z*.45)*2-1);
        const q=[center[0]+(a-center[0])*s,h,center[1]+(b-center[1])*s];
        keep(q);
        q.push(stoneAt(...q,tall ? w : .35,tall ? 0 : .2));
        return q;
      });
      if (prev) row.forEach((p,j)=>{
        const n=(j+1)%row.length;
        tri(prev[j],p,row[n]);tri(row[n],prev[n],prev[j]);
      });
      prev=row;
    }),72,180);
    // T-4637: only the corners; three points along one edge made a face of no area.
    const corners=prev.filter(([x,,z],i)=>{
      const [a,,b]=prev.at(i-1), [c,,d]=prev[(i+1)%prev.length];
      return Math.abs((x-a)*(d-b)-(z-b)*(c-a))>1e-6;
    });
    slab(corners.map(([x,,z])=>en(x,z)),datum+prev[0][1],rock[4]);
  }
  hill(cliff,[-7,-26],[[bottom-datum,1,0],[3.1,.96,1.1],[6.3,.76,1.4],
    [7.3,.62,.63],[8.29,.41,0]]);
  for (let i=0;i<10;i++) {
    const x=-14+1.68*i;
    crag(x,3.5+1.5*Math.cos(i*4),-25.3+.016*(x+8)**2+.4*Math.sin(i*2.3),
      2.55+.45*Math.sin(i*3.1),4.3+.55*Math.sin(i*5.7),1.85,i);
  }
  crag(-11.45,8.6,-26.85,3.41,cliff.height_m-8.6,2.25,3);
  crag(-8.65,8.31,-26.3,2.16,3.92,1.86,8);
  crag(-7.4,8.77,-26.21,1.64,2.74,1.29,4);
  crag(-6.39,7.27,-25.13,1.98,1.96,1.21,5);
  crag(-6.81,8.84,-26.46,2.52,2.45,1.94,6);
  crag(-5.16,7.41,-25.81,1.4,2.11,1.51,11);
  crag(-5.97,6.6,-25.15,2.24,1.97,1.61,4);
  // The high letters follow the falling line of the crest left of the rump.
  const high=(x,y,d=0)=>[-7.92+x,y-.19*x,-23.95-.153*x+d];
  quad(high(0,9.59),high(3.71,9.59),high(3.71,10.38),high(0,10.38),dark);
  for (const x of [.43,3.31]) {
    sweep([[...high(x,9.91,.009),.093],[...high(x,8.54,-1.94),.16]],dark,5);
  }
  const letters=signWriter(0,{light,vertex:([x,d],y,t)=>v(high(x,y,d),t)});
  // The pale outline of a long-necked dinosaur breaks both edges of
  // the board between C and L on the Kaufmann & Fabry view (n18).
  const enamel='#fff0ca';
  const mascot=[[1.45,10.8],[1.6,10.9],[1.78,10.88],[1.7,10.72],
    [1.71,10.56],[1.87,10.32],[2.03,10.11],[2.1,9.82],[2.27,9.61],
    [2.54,9.43],[2.8,9.36],[2.91,9.46],[2.87,9.34],[2.73,9.27],
    [2.51,9.29],[2.08,9.49],[2.1,9.31],[1.91,9.31],[1.92,9.6],
    [1.85,9.64],[1.8,9.31],[1.62,9.31],[1.7,9.48],[1.68,9.89],
    [1.73,10.16],[1.53,10.55],[1.55,10.74],[1.45,10.74],[1.45,10.8]];
  // Raised perimeter with a dark inset. The narrow tail curls back to
  // the right. The tiny feet and head are inferred from the silhouette.
  const symbol={xy:(x,d)=>[x,.012+.22*d]};
  letters(symbol,'D',0,0,1,enamel,{glyphs:{D:[mascot]},radius:.025});
  const logo={xy:(x,d)=>[.12+.682*x,.055+.46*d]};
  const bold={radius:.114,advance:1.035,glyphs:{
    A:[[[.07,.03],[.4,.89],[.5,.89],[.83,.03]],[[.22,.34],[.69,.34]]],
    L:[[[.13,1],[.13,.11],[.83,.11]]]
  }};
  letters(logo,'SINC',0,9.7,.568,enamel,bold);
  letters(logo,'LAIR',2.62,9.7,.568,enamel,bold);

  const plaque=(l,r,z,b,h,t)=>quad([l,b,z],[r,b,z],[r,h,z],[l,h,z],t);
  hill(bed,[-1,-4],[[bottom-datum,1,0],[.08,.99,.045],[.16,.94,0]]);
  const ledge=2.31;
  const terrace=[[-3.55,-1.62],[-1.7,-2.12],[1.18,-1.96],[2.92,-1.73],
    [2.47,1.58],[.7,1.95],[-1.63,1.91],[-3.42,1.85]];
  slab(terrace.map(q=>en(...q)),datum+ledge,clay[3]);
  terrace.forEach(([x,z],i)=>{
    const [a,b]=terrace[(i+1)%terrace.length];
    quad([x,.12,z],[x,ledge,z],[a,ledge,b],[a,.12,b],clay[2]);
  });
  // A low, much wider bank under the brontosaurus, with the dark cave
  // entrance immediately under its front feet. The cave is scenery only.
  for (let i=0;i<12;i++) {
    const x=-9.8+i*1.33;
    const top=ledge-.04-.035*Math.max(0,Math.abs(x)-2)**2;
    crag(x,(top+.05)/2,-.68-.032*x*x,2.53,top/2,2.53,3+i);
  }
  for(const side of [-1,1]) {
    crag(side*1.7,1.22,.59,1.75,1.16,1.54,7+side);
    crag(side*1.7,1.22,-1.18,1.75,1.16,1.78,5+side);
  }
  crag(-1.33,1.65,-1.99,.74,1.64,.97,7);
  crag(-.65,1.75,-1.82,1.36,1.72,1.08,3);
  crag(4.83,.64,.13,1.74,.67,2.33,16);
  // The guide shows the cave cutting under an irregular overhang and a
  // low dark return with a small display card beyond the entrance.
  plaque(1.12,3.04,2.19,.15,2.26,'#251b19');
  crag(1.02,1.11,2.18,.61,1.12,.67,11);
  crag(1.24,.66,2.13,.51,.78,.55,7);
  crag(2.93,1.02,2.15,.48,1.11,.6,12);
  const lipEdge=[[.94,1.85],[1.18,1.94],[1.51,2.08],[1.86,1.95],
    [2.19,2.09],[2.47,2.14],[2.73,2.21],[2.95,2.34]];
  for (let i=1;i<lipEdge.length;i++) {
    const [x,h]=lipEdge[i-1],[u,v]=lipEdge[i];
    const a=[x,h,2.44],b=[u,v,2.44];
    quad([x,h,2.1],[u,v,2.1],b,a,'#3d2a20');
    quad(a,b,[u,2.36,2.27],[x,2.36,2.27],clay[i%2]);
    quad([x,2.36,2.27],[u,2.36,2.27],[u,2.31,1.1],[x,2.31,1.1],clay[3]);
  }
  const wall=[[2.72,1.61,2.82],[3.3,1.46,3.04],[4.15,1.28,2.99],
    [4.3,1.17,2.95],[5.26,1.21,2.54],[6.17,1.28,1.77],[6.42,1.11,.88]];
  for (let i=1;i<wall.length;i++) {
    const a=wall[i-1],b=wall[i];
    const [x,,z]=a,[u,,v]=b;
    quad([x,.11,z],[u,.11,v],b,a,'#513a2b');
    quad(a,b,[u,1.1,.3],[x,1.1,.3],clay[1]);
    quad([u,.11,.3],[x,.11,.3],[x,1.1,.3],[u,1.1,.3],clay[0]);
    if (i===1) quad([x,.11,.3],[x,.11,z],a,[x,1.1,.3],clay[0]);
    if (i===wall.length-1) quad([u,.11,v],[u,.11,.3],[u,1.1,.3],b,clay[0]);
  }
  plaque(3.05,3.53,3.07,.61,1.05,'#e9dabc');
  if (!light) {
    plaque(3.105,3.475,3.074,.948,1.001,'#6c5a42');
    for (const h of [.69,.74,.79]) plaque(3.14,3.44,3.074,h,h+.013,'#8b7a5f');
  }
  // A weathered continuous face hides the straight edge of the plinth.
  // At the left it merges with the falling ledge below the tail.
  const shelf=[[-5.62,1.41,.92],[-5.15,1.66,1.27],[-4.52,1.94,1.5],
    [-4.24,2.11,1.92],[-3.94,2.16,2.04],[-3.48,2.34,2.23],[-3.25,2.39,2.39],
    [-2.97,2.28,2.2],[-2.45,2.36,2.33],[-2.04,2.29,2.51],[-1.65,2.32,2.68],
    [-1.49,2.2,2.52],[-1.19,2.32,2.7],[-.91,2.31,2.61],[-.53,2.24,2.59],
    [-.16,2.31,2.62],[.27,2.32,2.57],[.63,2.26,2.51],[.85,2.31,2.41],
    [1.09,2.18,2.62],[1.33,2.11,2.47],[1.49,1.92,2.32]];
  // In the low entrance photograph there is a bright shelf above a
  // deep shadow beside the cave. Two weaker edges die out towards the
  // tail. Carry each lip in the bank itself so it holds up at grazing
  // angles. Exact courses, relief and colours are estimates.
  const fine=shelf.flatMap((row,i)=>i ? (light ? [.5,1] : [1/3,2/3,1]).map(t=>
    row.map((v,c)=>shelf[i-1][c]+(v-shelf[i-1][c])*t)) : [row]);
  round(()=>{
    let prior;
    fine.forEach(([x,y,z])=>{
      const point=(h,r,up)=>{
        const w=wear(x*1.3,h*1.2,z,2);
        return [x,h,z+r-.23*w,stoneAt(x,h,z,w,up)];
      };
      const row=[[x,Math.min(2.31,y),.84,rock[5]], point(y,-.35,.92),point(y-.07,.04,.86)];
      const course=(level,depth)=>{
        const h=y*level;
        row.push(point(h+.1,.06,.1),point(h,.06+depth,3*depth),
          point(h-.07,.07+depth,.03),point(h-.125,.06-.5*depth,-3.6*depth));
      };
      const edge=(center,width)=>Math.max(0,1-Math.abs(x-center)/width);
      const sway=.04*Math.sin(3*x)+.024*Math.cos(5*x+1);
      // Leave room for the full return under each lip on the low end.
      const top=Math.min(.79+sway,1-.22/y), toe=.26+.032*Math.sin(4*x);
      const lip=.53+.074*Math.sin(2.55*x)+.032*Math.cos(7*x);
      course(top,.24*edge(-3.67,1.3)+.09*edge(-1.8,.55));
      course(Math.max(toe+.24/y,Math.min(lip,top-.24/y)),
        .34*edge(.57,1.06)+.1*edge(-2.75,.65)+.14*edge(-4.7,1.28));
      course(toe,.14*edge(-.02,.69)+.21*edge(-4.49,.98));
      row.push(point(.12,.22,-.28));
      if (prior) for (let k=1;k<row.length;k++) quad(prior[k-1],prior[k],row[k],row[k-1]);
      prior=row;
    });
  },62,180);
  plaque(-1.21,-.43,3.09,.78,1.31,'#fbe8c2');
  const face={xy:(x,d)=>en(-1.144+x*.754,3.09+d*.06)};
  for (const x of [-1.14,-.552]) plaque(x,x+.057,3.07,.12,.86,'#4a3c30');
  word(face,'ENTRANCE',.02,1.126,.098,dark);
  word(face,'S',-.019,.936,.149,dark,{radius:.09});
  word(face,'INCLAIR',.1,.951,.106,dark,{radius:.114});
  if(!light) word(face,'FREE ADMISSION',.061,.835,.051,'#735444',{inlay:true});

  // The guide shows short spotlights at the base of the display.
  if (!light) for (const [x,z,h] of [[-3.29,2.95,1.04],[-1.71,3.24,.53],[4.86,3.08,.54]]) {
    sweep([[x,.16,z,.043],[x,h,z,.043]],dark,6);
    sweep([[x-.05,h-.09,z+.1,.112],[x,h,z,.15],[x+.08,h+.14,z-.14,.194]],
      '#474136',9);
    sweep([[x+.08,h+.14,z-.14,.19],[x+.095,h+.16,z-.16,.181]],'#e8dabc',9);
  }

  // Fans of leaves from the guide's reconstructed prehistoric planting.
  function fan(x,z,height,seed) {
    const n=light?7:15;
    for (let i=0;i<n;i++) {
      const a=seed+i*2.4, r=height*(.22+.65*(i%4)/3);
      const h=height*(1-.135*(i%4)), w=.092*height;
      const pt=(d,y,l)=>[x+d*r*Math.cos(a)-l*w*Math.sin(a),.12+h*y,
        z+d*r*Math.sin(a)+l*w*Math.cos(a)];
      const l=pt(.43,.76,-1),b=pt(.43,.76,1), tip=pt(1,.94-.11*(i%3),0);
      const tint=['#545733','#656838','#848047'][i%3];
      if (light) tri(pt(0,0,0),b,tip,tint);
      else {
        const mid=pt(.45,.87,0);
        quad(pt(0,0,0),l,tip,mid,tint);
        quad(pt(0,0,0),mid,tip,b,'#686535');
      }
    }
  }
  for (const [x,z,h] of [[-2.39,2.85,.77],[-2.67,2.77,.58],[-4.21,2,.56],
    [5.78,2.31,.55],[6.42,1.24,.67],[7.4,-1.08,1.24],
    [-9.44,-.98,1.18],[-10.71,-2.57,.63],[-9.19,-9.64,1.16],[-8.34,-10,.85],
    [-7.84,-10.4,.53],[7.55,-6.34,1.47],[6.61,-8.46,.93]]) fan(x,z,h,x);

  // The guide frame catches two low branches over the information card.
  // The hidden trunk, species and exact extent of the foliage are inferred.
  const bark='#54422e';
  const trunk=[[8.1,.13,-.65,.16],[8.16,1.68,-.47,.13],[8.24,2.8,-.68,.091],
    [7.82,4.08,-.38,.067],[7.95,4.64,-.35,.028]];
  sweep(trunk,bark,6);
  const topLimb=[[8.22,2.59,-.58,.103],[7.1,3.56,.06,.085],[5.91,3.78,.81,.06],
    [5.47,3.93,1.07,.044],[4.98,4.21,1.12,.021],[4.54,4.24,1.24,.01]];
  sweep(topLimb,bark,6);
  const lowLimb=[[8.21,2.17,-.58,.108],[6.89,2.54,.12,.091],[5.41,2.78,.93,.071],
    [4.73,2.83,1.46,.062],[4.18,2.68,1.73,.046],[3.54,2.73,2.04,.029],
    [3.19,2.4,2.3,.015]];
  sweep(lowLimb,bark,6);
  const sprays=[[7.9,4.42,-.38],[7.1,3.68,.27],[6.43,4.05,.51],[5.79,4.04,1.13],
    [5.35,4.17,1.04],[4.87,4.28,1.23],[4.61,4.24,1.27],[5.79,3.76,1.12],
    [7.17,2.44,.06],[6.44,2.58,.44],[5.87,2.71,.67],[5.12,2.83,1.11],
    [4.67,2.84,1.42],[4.16,2.69,1.7],[3.62,2.64,2.06],[3.16,2.42,2.32]];
  // T-4884. Both arms show through the sprays, with a hanging fringe
  // off each in the guide view. Tie the foliage to twigs on those arms.
  // Model creased tufts with uneven tips, dark bases and paler outer
  // growth. The species cannot be identified from the reproduction.
  const leaves=['#313b28','#445232','#536038','#68723e','#818749'];
  const tuft=(base,tip,width,shade)=>{
    const axis=unit(add(tip,base,-1));
    const u=unit(cross(axis,Math.abs(axis[1])>.9 ? [1,0,0] : [0,1,0]));
    const v=cross(axis,u), mid=add(base,add(tip,base,-1),.56);
    const tipColor=leaves[shade+1], fold=add(mid,v,width*.64);
    const a=add(mid,u,-width), b=add(mid,u,width);
    quad([...base,leaves[0]],a,[...tip,tipColor],fold,leaves[shade]);
    quad([...base,leaves[0]],fold,[...tip,tipColor],b,leaves[shade-1]);
  };
  for (const [i,[x,h,z]] of sprays.entries()) {
    const arm=i<8 ? topLimb : lowLimb;
    const j=arm.findIndex(p=>p[0]<=x);
    // The last tuft extends past the limb tip. Keep its twig there.
    const root=i===0 ? trunk.at(-1).slice(0,3) : j<1 ? arm.at(-1).slice(0,3) :
      add(arm[j-1].slice(0,3),add(arm[j],arm[j-1],-1),(x-arm[j-1][0])/(arm[j][0]-arm[j-1][0]));
    const end=[x-.10,h,z];
    sweep([[...root,.034],[...end,.012]],bark,4);
    const count=light ? 13 : 38;
    for (let k=0;k<count;k++) {
      const d=k*2.4+i, r=.26+.32*cell(i,1,k);
      const dy=.59*Math.sin(1.61*k+i)+.17*Math.cos(i*3);
      const tip=[end[0]+r*Math.cos(d),h+dy*r+.048,end[2]+r*Math.sin(d)];
      tuft(end,tip,(light ? .175 : .13)*(.8+.42*cell(i,2,k)),dy>.28?3:dy>0?2:1);
    }
  }
  for (const i of [5,7,13,15]) {
    const [x,y,z]=sprays[i];
    let q=[x-.1,y,z];
    const n=light?7:13;
    for (let k=1;k<=n;k++) {
      const f=k/n, end=[x-.1+.084*Math.sin(f*6+i),y-(i===5?1.64:1.09)*f,z+.31*f];
      sweep([[...q,.017-.008*f],[...end,.015-.008*f]],bark,3);
      const dx=(k%2?1:-1)*(.07+.14*cell(i,3,k));
      tuft(q,add(end,[dx,-.13,.08*Math.cos(k*2)]),light ? .078 : .057,k%3+1);
      q=end;
    }
  }

  // Give the smaller figures individual axes within the lower display.
  function figure(x,y,z,angle,tint,belly) {
    const c=Math.cos(angle),s=Math.sin(angle);
    const at=([u,h,w,...r])=>[x+u*c-w*s,y+h,z+u*s+w*c,...r];
    const tube=(rows,color=tint,n=light?7:10,under=color)=>sweep(rows,color,n,under,at);
    const body=rows=>tube(rows,tint,light?10:18,belly);
    const dot=(p,r,color)=>oval(...at(p),r,r,r,color);
    function foot(u,w,r) {
      tube([[u,.42*r,w,r*.95,r],[u,.13*r,w,r*1.08,r],[u,.026,w,r*1.1,r*.98]]);
      if (!light) for (const k of [-1,0,1]) {
        const x0=u+r*(k?.65:.82);
        tube([[x0,.39*r,w+k*r*.51,r*.22],[x0+.32*r,.12*r,w+k*r*.56,.038]],horn,5);
      }
    }
    return {body,tube,dot,foot};
  }
  // Entrance view. The head swings forward toward the promenade. The feet
  // and the end of the tail stay on the long transverse shelf.
  const hide='#77785e', sole='#8f8060';
  const skin=(rows,leg=false)=>sweep(rows,hide,leg?(light?9:16):(light?12:24),
    hide,p=>p,leg?'leg':'back');
  // Across the deep trunk, the top of each rib runs from the rump to the
  // shoulder faster than the bottom. The angled sections keep the undercut
  // at the root of the tail and the dip under the breast.
  const rib=(a,crest,b,base,z,w,tone=0)=>{
    const d=Math.hypot(a-b,crest-base);
    return [(a+b)/2,(crest+base)/2,z,d/2,w,tone,[(a-b)/d,(crest-base)/d,0]];
  };
  const sections=skin([
    [-11.47,1.84,-2.7,.045],[-11.21,1.36,-2.44,.089],[-10.71,1.13,-2.31,.14],
    [-9.5,1.17,-2.19,.21],[-8,1.62,-1.84,.32],[-6.86,2.04,-1.57,.4],
    [-5.73,2.26,-1.43,.45],[-4.81,2.43,-1.14,.5],[-4,2.56,-.96,.53],
    [-3.34,2.69,-.82,.53],[-2.91,3.12,-.65,.51],
    rib(-2.94,3.92,-2.09,3.41,-.54,.56),rib(-2.85,4.7,-1.93,3.87,-.44,.68,-8),
    rib(-2.76,5.52,-1.79,3.98,-.32,.83),rib(-2.64,5.94,-1.68,3.85,-.2,.94,-7),
    rib(-2.45,6.32,-1.57,3.59,-.09,1.11),rib(-2.12,6.72,-1.43,3.44,-.03,1.27),
    rib(-1.68,6.99,-1.27,3.4,0,1.44),rib(-1.23,7.2,-1.11,3.38,0,1.56),
    rib(-.93,7.34,-.87,3.43,0,1.61),rib(-.67,7.39,-.58,3.59,0,1.61),
    rib(-.24,7.36,-.25,3.74,0,1.58),rib(.08,7.32,.08,3.66,0,1.53),
    rib(.49,7.17,.49,3.23,0,1.48),rib(.86,6.91,.86,3.06,0,1.41),
    rib(1.18,6.51,1.18,3.12,.01,1.32),rib(1.5,6.01,1.5,3.34,.03,1.15),
    rib(1.89,5.67,1.89,3.66,.11,.95),rib(2.27,5.29,2.27,3.72,.22,.82),
    rib(2.51,5.16,2.49,3.68,.31,.78,-11),rib(2.69,5.17,2.72,3.69,.42,.75),
    [3.02,4.47,.56,.76,.69],[3.25,4.59,.72,.72,.65,-8],
    [3.51,4.7,.95,.68,.61],[3.78,4.8,1.23,.61,.58,-6],
    [3.94,4.91,1.45,.59,.57],[4.02,5.04,1.69,.54,.56,-9],
    [4.05,5.19,1.93,.53,.51],[4.04,5.37,2.09,.51,.48,-7],
    [4,5.55,2.24,.48,.44],[3.95,5.72,2.38,.44,.42,-8],
    [3.87,5.86,2.56,.44,.41],[3.79,5.94,2.74,.51,.43],
    [3.68,5.91,2.94,.56,.45],[3.57,5.84,3.12,.51,.45],
    [3.45,5.74,3.3,.406,.4],[3.32,5.62,3.48,.335,.355],
    [3.24,5.55,3.6,.26,.332],[3.18,5.49,3.68,.18,.25],
    [3.15,5.47,3.72,.126,.218]
  ]);
  // Stagger the far limbs, leaving daylight between the front feet.
  skin([[-1.41,5.95,.72,.76,.72],[-1.66,5.49,1.03,.85,.79],
    [-1.77,5.01,1.13,.73,.7],[-1.81,4.64,1.18,.72,.68,-8],
    [-1.94,4.36,1.2,.67,.63],[-2.08,4.14,1.19,.63,.59,-9],
    [-2.32,3.83,1.17,.55,.53],[-2.41,3.56,1.15,.5,.51,-6],
    [-2.51,3.31,1.14,.52,.5],[-2.67,2.95,1.11,.51,.48],
    [-2.73,2.73,1.12,.56,.52,-11],[-2.73,2.47,1.15,.62,.54],
    [-2.72,2.29,1.16,.64,.55]],true);
  skin([[-1.65,5.88,-.73,.85,.73],[-1.66,5.08,-1.14,.81,.73],
    [-1.42,4.49,-1.18,.65,.61],[-1.23,3.64,-1.17,.53,.48],
    [-1.52,2.73,-1.16,.47],[-1.49,2.29,-1.12,.58,.52]],true);
  skin([[.63,6.13,.84,.53,.53],[.59,5.78,1.14,.64,.58],[.63,5.31,1.26,.66,.61],
    [.58,4.89,1.29,.61,.62],[.41,4.54,1.3,.59,.58,-7],
    [.13,4.28,1.28,.55,.5],[.013,4.07,1.27,.54,.51],
    [-.138,3.85,1.23,.53,.49,-5],[-.21,3.7,1.22,.54,.49],
    [-.19,3.59,1.22,.53,.48,-9],[-.15,3.47,1.21,.53,.48],
    [-.098,3.22,1.19,.48,.43],[-.046,2.94,1.18,.43,.44],
    [-.02,2.74,1.18,.42,.46],[-.037,2.64,1.19,.5,.48,-7],
    [.004,2.48,1.21,.57,.53],[.02,2.29,1.22,.63,.55]],true);
  skin([[1.38,5.11,-.48,.66,.61],[1.73,4.67,-.72,.6,.55],
    [1.97,4.26,-.91,.48,.44],[2.04,3.87,-.98,.44,.41],
    [2.08,3.56,-1,.39,.37],[2.11,3.04,-.98,.37,.35],
    [2.13,2.68,-.94,.38,.39],[2.15,2.29,-.94,.54,.5]],true);
  for(const [x,z] of [[-2.76,1.16],[-1.49,-1.23],[-.067,1.22],[1.99,-.94]]) {
    for (const i of [-1,0,1]) {
      const u=x+.079+i*.343, w=z+.465-i*.103-i*i*.069;
      sweep([[u,2.58,w-.26,.13],[u+.081,2.543,w-.11,.152],[u+.115,2.487,w,.167],
        [u+.19,2.389,w+.094,.168],[u+.22,2.309,w+.128,.153]],z<0?'#635a41':sole,light?5:9);
    }
  }
  // Attach the facial features to the actual skin cross sections. The turn
  // shifts the two eyes in depth and brings the lip round onto the snout.
  for (const s of [-1,1]) {
    const eye=sections.at(-5), nose=sections.at(-1);
    const side=angle=>s*angle*Math.PI/180;
    oval(...eye(side(59),-.034),.09,.084,.086,'#635d43');
    oval(...eye(side(59),.017),.061,.056,.06,'#251d15');
    oval(...nose(side(53),-.014),.035,.034,.038,'#352a23');
    const mouth=[[6,122],[5,120],[4,119],[3,116],[2,113],[1,110]].map(
      ([i,a])=>[...sections.at(-i)(side(a)),.021]);
    sweep(mouth,dark,5);
  }
  const lip=sections.at(-1);
  sweep([[...lip(110*Math.PI/180),.021],[...lip(-110*Math.PI/180),.021]],dark,5);

  // Kaufmann & Fabry show the Triceratops directly opposite the predator.
  // Its scalloped frill carries a border of dark circular marks.
  const golden=figure(4.36,.16,-6.17,-2.69,'#80705a','#a8946d');
  golden.body([[-3.92,1.16,1,.044],[-3.33,1.29,.6,.19],[-2.25,1.63,.16,.35],
    [-1.27,1.88,0,.82,.73],[-.52,1.83,0,1.03,1.02],[.61,1.69,0,.92,.95],
    [1.44,1.67,0,.66,.63],[1.83,1.48,0,.54,.54],[2.25,1.21,0,.47,.43],
    [2.87,.91,0,.23,.26],[3.03,.78,0,.11,.17]]);
  golden.tube([[1.31,2.14,0,.82,1.04],[1.56,2.04,0,1.03,1.23],
    [1.75,1.89,0,.87,1.04]],'#9c8b69',light?11:18);
  for (let i=0;i<11;i++) {
    const t=i*Math.PI/10-.08;
    golden.dot([1.68,2.02+.89*Math.sin(t),1.06*Math.cos(t)],.091,'#564a3c');
  }
  golden.tube([[2.62,1.21,0,.15],[2.77,1.48,0,.079],[2.83,1.60,0,.014]],horn);
  for(const s of [-1,1]) {
    golden.tube([[1.87,1.87,s*.38,.193],[2.22,2.04,s*.49,.135],
      [2.86,2.15,s*.62,.034],[3.06,2.21,s*.67,.01]],horn);
    golden.dot([2.13,1.46,s*.445],.082,dark);
    for(const k of [-1,1]) {
      const u=k*1.03+s*.12;
      golden.tube([[u,2.16,s*.56,.42],[u,1.63,s*.62,.49],
        [u-.13*k,.91,s*.77,.33],[u+.08,.21,s*.81,.28],[u+.07,.12,s*.81,.315]]);
      golden.foot(u+.07,s*.81,.32);
    }
  }
  const rex=figure(-2.39,.16,-9.68,.48,'#605e4c','#897e5d');
  rex.body([[-5.42,.33,.25,.032],[-4.75,.41,.16,.15],[-3.96,.58,.04,.27],
    [-2.5,1.19,0,.39],[-1.49,1.83,0,.6],[-.79,2.17,0,.89,.82],
    [.02,2.28,0,1.02,.85],[.87,2.43,0,.95,.74],[1.54,2.84,0,.71,.56],
    [1.83,3.36,0,.55,.46],[2.18,3.65,0,.55,.49],[2.56,3.65,0,.56,.51],
    [3.13,3.55,0,.4,.43],[3.66,3.46,0,.29,.34],[3.75,3.39,0,.166,.27]]);
  rex.tube([[2.22,3.25,0,.3,.45],[2.62,2.98,0,.24,.43],[3.07,2.78,0,.17,.33],
    [3.47,2.62,0,.11,.29]]);
  for (const s of [-1,1]) {
    rex.dot([2.65,3.81,s*.48],.088,dark);
    rex.dot([3.54,3.56,s*.34],.05,dark);
    const u=s*.41;
    rex.tube([[u-.45,2.72,s*.41,.54],[u-.19,2.09,s*.69,.59,.48],
      [u+.30,1.39,s*.82,.42],[u-.53,.68,s*.91,.205],
      [u-.31,.17,s*.95,.16]]);
    for (const k of [-1,0,1]) {
      rex.tube([[u-.39,.18,s*.95,.165],[u+.01,.13,s*.95+k*.11,.12],
        [u+(k?.23:.41),.034,s*.95+k*.27,.031]],sage,5);
    }
    rex.tube([[1.23,2.46,s*.6,.177],[1.42,1.98,s*.75,.108],
      [1.86,2.14,s*.78,.08],[2.06,2.04,s*.77,.021]]);
    for (let i=0;i<6;i++) {
      const a=i/5;
      rex.tube([[2.75+a*.79,3.32,s*(.31-.07*a),.068],[2.83+a*.79,3.04,s*(.31-.07*a),.009]],horn,4);
    }
  }

  // Only the plated back of the third animal is prominent in the photograph.
  const plates=figure(-8.02,.16,-6.74,-1.87,'#74724c','#a69968');
  plates.body([[-3.89,1.74,-.34,.035],[-3.27,1.68,-.15,.128],[-2.49,1.59,0,.25],
    [-1.68,1.71,0,.56],[-.82,1.88,0,.99,.83],[.12,1.71,0,1.03,.86],
    [.84,1.38,0,.85,.69],[1.49,1.14,0,.55,.48],[2.06,.84,0,.3],
    [2.58,.52,0,.21],[2.99,.49,0,.215,.17],[3.16,.41,0,.106]]);
  for (const s of [-1,1]) {
    for(const k of [-1,1]) {
      const x=.91*k+s*.17;
      plates.tube([[x,k===1?1.4:2.29,.38*s,.41],[x,.91,.51*s,.293],
        [x-.12,.36,.54*s,.212],[x,.07,.59*s,.218]]);
      plates.foot(x,.59*s,.232);
      plates.tube([[-3.16+k*.25,1.68,-.11,.084],[-3.5+k*.25,2.16,-.11+s*.51,.01]],horn,5);
    }
    plates.dot([2.84,.56,s*.167],.05,dark);
  }
  const scutes=[1.81,1.95,2.27,2.68,2.86,2.8,2.57,2.19,1.74,1.21,.95];
  scutes.forEach((h,i)=>{
    const x=-2.68+i*.48, w=i%2?.16:-.16, r=.29+.66*Math.sin(i*.314);
    plates.tube([[x,h-.17,w,.18,.119],[x-.07,h+.43*r,w,.43*r,.097],
      [x-.12,h+.93*r,w,.26*r,.063],[x-.05,h+r,w,.049,.024]],i%2?'#94543d':'#b06c45',5);
  });

  // The Kaufmann & Fabry rear view shows six arms in four tiers across
  // the promenade, just beyond the planted strip. The precise location
  // and all lettering are inferred from the route past Sinclair and
  // Firestone in the 1933 Official Guide (p. 207) and the district plan.
  drawFairFingerpost(datum,api,[1994.40,-3606.50],[
    {bearing:350,boards:[
      {label:'GENERAL EXHIBITS',below:'GROUP'},
      {label:'HALL OF SCIENCE'},
      null,
      {label:'SKY RIDE'},
    ]},
    {bearing:170,boards:[
      {label:'FIRESTONE'},
      {label:'WALGREEN DRUGS'},
      {label:'23 ST ENTRANCE'},
    ]},
  ]);
}
