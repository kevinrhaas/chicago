// Sanborn image 3, games and stalls from the bus station to the Lincoln
// Group. See STALLS.md for the Florida Show and stockade kiosk comparisons.
import { gameBays1933 } from './game-stations-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#ffebc2', blue='#286372', red='#bf4936', gold='#e8aa40';
const wood='#865038', dark='#443331', shadow='#24252a', sill='#854632';
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));

export function drawStalls(record,datum,bottom,api) {
  const {light,vertex,strip,slab,peak}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const y=h=>datum+h;
  // All twelve traces run clockwise. The display sides face the drive
  // except where the paired buildings turn in towards the game lanes.
  const walls=(p,draw)=>p.forEach((b,i)=>draw(frame(p[(i+1)%4],b),i));
  const course=(p,lo,hi,col)=>walls(p,f=>f.panel(0,f.w,lo,hi,col,0));
  const atGrade=bottom-datum;
  // T-4928. A strut in the plane of a post, `half` either side of x, from
  // [out, height] on the frame to [out, height] under the awning.
  function strut({xy},x,half,[a,lo],[b,hi],thick) {
    const l=Math.hypot(b-a,hi-lo), da=(hi-lo)/l*thick, dh=-(b-a)/l*thick;
    const face=(...q)=>{for(const i of [0,1,2,0,2,3]) vertex(xy(q[i][0],q[i][1]),y(q[i][2]),dark);};
    const at=(u,far,under)=>[u,(far?b:a)+under*da,(far?hi:lo)+under*dh];
    const L=x-half,R=x+half;
    face(at(L,0,0),at(L,1,0),at(R,1,0),at(R,0,0));
    face(at(L,0,1),at(R,0,1),at(R,1,1),at(L,1,1));
    face(at(R,0,0),at(R,1,0),at(R,1,1),at(R,0,1));
    face(at(L,0,1),at(L,1,1),at(L,1,0),at(L,0,0));
  }

  // A small blue-grey pyramid beside the log gateway on NBY 417270.
  function stockade(p) {
    const c=mix(p[0],p[2],.5);
    walls(p,({w,panel,ledge},j)=>{
      panel(0,w,atGrade,2.7,wood,0);
      const n=light?12:34;
      for(let i=0;i<n;i++)
        panel(w*i/n,w*(i+.95)/n,0,2.68,i%4?'#a8764c':'#bc895e',.024);
      if (j===0 || j===3) {
        panel(.7,w-.7,1,2.19,shadow,.047);
        panel(w/2-.06,w/2+.06,1,2.23,wood,.056);
        ledge(.52,w-.52,.91,1,dark,.08);
      }
    });
    const eaves=p.map(a=>mix(a,c,-.045));
    course(eaves,2.58,2.7,dark);
    peak([...eaves].reverse(),y(2.7),c,y(4.15),'#718d92');
  }

  // Front of the Florida Show. The ridge length and the little canopies
  // are estimates from a single photograph printed on two cards.
  function florida(p) {
    const {w,xy,panel,ledge}=frame(p[1],p[0]);
    const c=w/2, thatch='#926333', straw='#d9b277';
    const shake=i=>Math.sin(2.47*i+1.07*Math.sin(i*.81));
    const reed=i=>['#a77a40',thatch,'#b78c4f','#bf9152','#a77538'][Math.round(2+2*shake(i))];
    const left=c-5.38, right=c+2.67, rail=c-2.15;
    // Ruled surfaces for the two kinds of palm thatch. Adjacent bundles
    // share a ridge. Each has its own ragged cutoff below the fold.
    const mat=(a,b,c,d,tint)=>{
      for(const [u,v,z] of [a,b,c,a,c,d]) vertex(xy(u,v),y(z),tint);
    };
    course(p,atGrade,2.65,'#64422d');
    panel(.28,w-.28,.04,2.58,'#282321',.04);
    for(const [u,v] of [[left,rail-1.81],[rail-1.81,rail+1.81],[right,w-.42]])
      panel(u,v,.02,2.1,'#201d1a',.054);
    for (const x of [.42,left,rail-1.81,rail+1.81,right,w-.42])
      ledge(x-.075,x+.075,.03,2.61,wood,.17);
    const mid=mix(p[0],p[2],.5);
    const base=p.map(v=>mix(v,mid,-.085));
    const ridge=[xy(c+1.58,-2.36),xy(c-1.58,-2.36)];
    const h=t=>y(2.65+3.16*t);
    for (let j=0;j<4;j++) {
      const a=base[(j+1)%4], b=base[j];
      const L=ridge[j===0||j===1?1:0], R=ridge[j===1||j===2?1:0];
      const edge=frame(a,b);
      const n=Math.ceil(edge.w/(light ? .52 : .121));
      for(let i=0;i<n;i++) {
        const u=i/n,v=(i+1)/n,col=reed(i);
        const l=mix(a,b,u),r=mix(a,b,v);
        if (L===R) {
          vertex(l,h(0),col);vertex(r,h(0),col);vertex(L,h(1),col);
        } else strip(l,r,h(0),h(1),col,mix(L,R,v),mix(L,R,u));
        const lo=2.31+.08*shake(i+3);
        edge.panel(u*edge.w,v*edge.w,lo,2.65,col,0);
        if(j===0&&!light) {
          const start=u*edge.w, end=v*edge.w;
          vertex(edge.xy(start,.017),y(2.69),reed(i+8));
          vertex(edge.xy(end+.045*shake(i),.044),y(lo-.083),reed(i+8));
          vertex(edge.xy(end,.017),y(2.69),reed(i+8));
        }
      }
      // Three bindings sag across the face of the roof.
      for(const level of [.21,.425,.644]) {
        const count=j===0?12:1;
        const rise=t=>level-.019*Math.sin(Math.PI*t)+.006*Math.sin(11*t);
        const pt=(t,u)=>mix(mix(a,L,u),mix(b,R,u),t);
        for(let i=0;i<count;i++) {
          const l=i/count,r=(i+1)/count,t=rise(l),u=rise(r);
          const point=(x,k)=>vertex(pt(x,k),h(k)+.049,straw);
          point(l,t);point(r,u);point(r,u+.018);
          point(l,t);point(r,u+.018);point(l,t+.018);
        }
      }
    }
    // NBY 417576. Two palms stand against the wall. The wind carries
    // the fronds to the left, nearly parallel with the flag.
    const leaf=(a,b,c,d,col)=>{
      mat(a,b,c,d,col);
      mat(d,c,b,a,col);
    };
    for (const s of [-1,1]) {
      const height=s>0?4.26:4.58;
      const trunk=t=>s>0?w-1.36-.78*t+.09*Math.sin(t*3.14):.165-1.33*t*t;
      const sides=light?8:10, rings=light?14:28;   // T-4572: was 6 and 9 sides
      const stem=(t,j,lip)=>{
        const a=j*2*Math.PI/sides;
        const r=.124-.048*t+.035*(1-t)**12+.041*t**8+lip;
        return [trunk(t)+r*Math.cos(a),.21+.24*t+r*Math.sin(a),height*t];
      };
      // Raised collars around the trunk mark the fallen leaf bases.
      const bark=['#967553','#94704e','#8b7055','#ad8960','#765c45'];
      for(let j=0;j<rings;j++) {
        const a=j/rings,b=(j+1)/rings,step=light?b:b-.16/rings,lip=light?0:.012;
        for(let k=0;k<sides;k++) {
          mat(stem(a,k+1,0),stem(a,k,0),stem(step,k,lip),stem(step,k+1,lip),bark[(k*3+j*7)%5]);
          if(!light) mat(stem(step,k+1,lip),stem(step,k,lip),stem(b,k,0),stem(b,k+1,0),dark);
        }
      }
      const greens=['#31522b','#65813a','#526b32','#8a964a','#425d29'];
      const count=light?10:16, parts=light?6:13;
      for(let j=0;j<count;j++) {
        const rank=j/count, a=j*2.4+s*.48, cs=Math.cos(a),sn=Math.sin(a);
        const reach=.51+rank*.94;
        const rise=2.1-3.43*rank+.24*shake(j+s);
        const wind=s>0?1.13:.23;
        // Each curved rib carries two rows of tapered, drooping leaflets.
        const rib=(t,d=0,drop=0)=>[
          trunk(1)+(reach*cs-wind*(.42+.58*t))*t-sn*d,
          .45+.81*reach*sn*t+cs*d,
          height+rise*t+(1.94+rank*1.62)*t*(1-t)-drop,
        ];
        const n=light?4:7;
        for(let k=0;k<n;k++) {
          const a=k/n,b=(k+1)/n,w=.011+.026*(1-a);
          leaf(rib(a,-w),rib(a,w),rib(b,w),rib(b,-w),greens[(j+1)%5]);
        }
        for(let k=0;k<parts;k++) for (const side of [-1,1]) {
          const t=.094+.812*(k+.16*side)/parts;
          const spread=(.13+.23*Math.sin(3.2*t)+.055*shake(k+j))*side;
          const dip=.09+.2*t+.123*rank+.054*shake(2*k+s);
          const width=light?.127:.062, reach=.18-.09*t;
          const joint=rib(t),l=rib(t+reach*.4,.58*spread,.19*dip);
          const r=rib(t+reach*.4+width,.58*spread,.25*dip);
          const tip=rib(t+reach,spread,dip);
          leaf(joint,l,tip,r,greens[(k+(side+1)+j*3)%5]);
        }
        if (!light) {
          const d=.14*cs;
          leaf([trunk(.96)-.06,.44,height-.25],[trunk(1)+d,.45+.14*sn,height+.18],
            rib(.17,.06),[trunk(.96)+.06,.46,height-.22],j%3?wood:thatch);
        }
      }
    }
    // Small palm-thatched shelters sit asymmetrically beneath the eaves.
    for(const x of [left,right]) {
      const lip=[xy(x-1.17,.74),xy(x+1.17,.74),xy(x+1.17,-1),xy(x-1.17,-1)];
      peak(lip,y(2.07),xy(x,.32),y(2.66),thatch);
      course([...lip].reverse(),1.94,2.07,thatch);
      ledge(x-.91,x+.91,.02,.92,'#645331',.32,wood);
      const n=light?11:32;
      for(let k=0;k<n;k++) {
        const a=2*k/n-1,b=2*(k+1)/n-1;
        const ridge=t=>[x+.22*t,.36,2.712-.082*t*t];
        const fold=t=>[x+1.19*t,.83,2.36-.19*t*t];
        const tip=t=>[x+1.27*t,.84,1.92-.09*t*t+.09*shake(k)];
        mat(fold(a),fold(b),ridge(b),ridge(a),reed(k+1));
        mat(tip(a),tip(b),fold(b),fold(a),reed(k));
        if(!light) {
          const d=x-.92+k*1.84/n;
          panel(d,d+.046,.07,.96+.08*shake(k),reed(k+6),.34);
          const [u,,z]=tip(a),[r,,h]=fold(a);
          mat([u-.058*shake(k),.871,z-.09],[u+.041,.871,z+.022],
            [r+.027,.858,h],[r-.008,.858,h],reed(k+4));
        }
      }
      ledge(x-.068,x+.068,.06,2.09,wood,.27);
    }
    for(const z of [.09,.787]) ledge(rail-1.8,rail+1.8,z,z+.081,straw,.29);
    for(const x of [rail-1.8,rail,rail+1.8])
      panel(x-.034,x+.034,.02,.89,straw,.31);
    if(!light) for(let i=1;i<32;i++) {
      const x=rail-1.8+i*.1125;
      panel(x,x+.018,.17,.79,'#816e4f',.282);
    }
    // Low fans visible in the shade, behind the rail and to the right.
    for(const x of [rail-.85,right-1.29,right+.92,c+4.47]) {
      const count=light?8:18;
      for(let k=0;k<count;k++) {
        const a=k*2.4,dx=.67*Math.sin(a),d=.19+.057*Math.cos(a);
        const tint=['#52603a','#596337','#748047'][k%3];
        const peak=1.39-.46*Math.abs(dx)+.21*shake(k+x);
        const l=[x+dx*.58-.063,d,.79*peak], r=[l[0]+.126,d,l[2]];
        const base=[x+.086*Math.sin(3*a),d-.009,.03];
        const tip=[x+dx,d+.032,peak-.29*Math.abs(dx)];
        mat(base,r,tip,l,tint);
        if(!light) {
          const m=x+dx*.75,high=.875*peak;
          mat([x,d-.009,.06],[m+.049,d+.013,high],
            [x+dx*1.23,d+.037,high-.18],[m-.049,d+.013,high],tint);
        }
      }
    }
    // NBY 415681 and 417576. Character centres on a rectified 800-unit
    // sign. Condense the hand-painted capitals with a narrow I and broad W.
    const sign=frame(xy(c-1.88,-1.25),xy(c+1.88,-1.25));
    sign.ledge(0,3.76,4.71,5.74,'#503d33',.097);
    sign.panel(.028,3.732,4.746,5.707,'#544738',.103);
    const glyphs={
      A:[[[.04,0],[.38,.94],[.51,.94],[.87,0]],[[.21,.3],[.7,.3]]],
      W:[[[.02,1],[.18,.08],[.24,.08],[.45,.69],[.66,.08],[.72,.08],[.88,1]]],
      N:[[[.1,0],[.1,.98]],[[.09,.95],[.81,.05]],[[.8,.02],[.8,1]]],
      F:[[[.11,0],[.11,.93],[.81,.93]],[[.12,.54],[.67,.54]]],
      L:[[[.11,1],[.11,.08],[.8,.08]]]
    };
    const line=(text,centres,z,h,scale)=>[...text].forEach((ch,i)=>{
      const centre=centres[i]*.0047;
      const width=scale*(ch==='W'?1.24:ch==='L'||ch==='F'?.91:1);
      const face={xy:(u,d)=>sign.xy(centre+width*(u/h-.45),d)};
      word(face,ch,0,z,h,ivory,{inlay:true,radius:.103,depth:.123,glyphs});
    });
    line('FLORIDASHOW',[46,113,185,258,308,360,428,518,595,669,743],5.19,.385,.247);
    line('ALLIGATORWRESTLING',[34,77,120,151,186,229,267,307,349,411,460,502,
      546,585,632,667,703,748],4.84,.247,.163);
    // The cap of thatch overhangs the board and hangs below its corners.
    const n=light?22:60;
    const ridgeTop=t=>[c+1.61*t,-2.38,6.47-.38*t*t+.063*Math.sin(35*t)];
    const brow=t=>[c+2.31*t,-1.04,6.236-.73*Math.pow(t,6)+.067*Math.sin(31*t)];
    for(let i=0;i<n;i++) {
      const a=2*i/n-1,b=2*(i+1)/n-1;
      const tip=t=>[c+2.54*t,-.948,5.697-.079*shake(i)-1.175*Math.pow(t,10)];
      mat(brow(a),brow(b),ridgeTop(b),ridgeTop(a),reed(i+5));
      mat(tip(a),tip(b),brow(b),brow(a),reed(i));
      if(!light) {
        const [u,d,z]=tip(a),[r,,h]=brow(a);
        mat([u-.064*shake(i+1),d+.028,z-.089],[u+.037,d+.026,z+.031],
          [r+.034,-1.021,h],[r-.004,-1.021,h],reed(i+3));
      }
    }
    // Close the cap against the pitched rear roof and the sign backing.
    const skirt=t=>[c+2.39*t,-1.69,4.31];
    for(let i=0;i<n;i++) {
      const a=2*i/n-1,b=2*(i+1)/n-1;
      mat(skirt(a),skirt(b),brow(b),brow(a),'#6f4729');
      if(Math.abs(a)>.812) {
        const fringe=t=>[c+2.44*t,-.991,4.65+.17*shake(i)];
        mat(fringe(a),fringe(b),brow(b),brow(a),i%2?thatch:'#795330');
      }
      mat(ridgeTop(a),ridgeTop(b),[c+1.61*b,-2.38,5.69],[c+1.61*a,-2.38,5.69],thatch);
    }
    for(const t of [-1,1]) mat(skirt(t),brow(t),ridgeTop(t),[c+1.61*t,-2.38,5.69],thatch);
    const staff=frame(xy(c-.029,-2.36),xy(c+.029,-2.36));
    staff.ledge(0,.058,5.78,8.86,dark,.061);
    if(api.flags) return api.flags.fly(xy(c,-2.33),y(8.75),1.17,.58,blue,{tip:.22});
    const flag=[xy(c-1.16,-2.41),xy(c-.63,-2.24),xy(c,-2.32)];
    const pt=(i,t)=>vertex(flag[i],y(7.93+.12*i+t*(.13+.225*i)),blue);
    for(let i=0;i<2;i++) for(const dir of [0,1]) {
      const l=i+dir,r=i+1-dir;
      pt(l,0);pt(r,0);pt(r,1);pt(l,0);pt(r,1);pt(l,1);
    }

  }

  function comfort({w,panel,ledge,...face},h,front) {
    panel(0,w,.02,.39,blue,.045);
    ledge(0,w,h-.17,h,ivory,.15,blue);
    const n=Math.floor(w/2.43);
    for(let i=0;i<n;i++) {
      const x=w*(i+.5)/n;
      if(front&&(i===1||i===n-2)) {
        panel(x-.93,x+.93,.01,2.43,blue,.08);
        panel(x-.76,x+.76,.03,2.24,shadow,.101);
        ledge(x-1.16,x+1.16,2.43,2.55,ivory,.61,blue);
      } else {
        panel(x-.78,x+.78,1.81,2.36,blue,.052);
        for(let k=0;k<(light?1:3);k++) {
          const z=1.85+k*.16;
          panel(x-.73,x+.73,z,z+.08,ivory,.069);
        }
      }
    }
    if(front) word(face,'TOILETS',w/2-1.62,2.74,.44,blue);
  }

  // Three game types in the 1933 guide. The rotation, equipment and
  // stock are illustrative. No tenant has been identified for a lane.
  function gameDisplay(f,mid,step,kind,offset) {
    const {xy,panel}=f;
    const shelfL=mid-step*.414,shelfR=mid+step*.414;
    // Narrow the playing surfaces between the posts. Leave at least
    // 33 cm to the left for a 29 by 20 cm package on the counter.
    const left=mid-step*.37,right=mid+step*.37;
    function block(a,b,front,back,lo,hi,tint,top=tint) {
      panel(a,b,lo,hi,tint,front);
      strip(xy(a,back),xy(a,front),y(lo),y(hi),wood);
      strip(xy(b,front),xy(b,back),y(lo),y(hi),wood);
      slab([xy(a,front),xy(b,front),xy(b,back),xy(a,back)],y(hi),top);
    }
    function hoop(x,z,r,color) {
      // Once the wall recedes, each ring needs a strap to the header.
      block(x-.014,x+.014,-.36,-.382,z+r-.028,2.62,wood);
      const n=light?8:14;
      const point=(j,size)=>{
        const a=2*Math.PI*j/n;
        vertex(xy(x+size*Math.cos(a),-.36),y(z+size*Math.sin(a)),color);
      };
      for(let j=0;j<n;j++) {
        point(j,r); point(j+1,r); point(j,r-.042);
        point(j,r-.042); point(j+1,r); point(j+1,r-.042);
      }
    }
    // T-4665. A rear stock shelf, reachable across the aisle. Hang the
    // display shelf from the header so the seller can reach it from behind.
    block(shelfL,shelfR,-1.425,-1.68,1.2,1.26,wood,sill);
    for (let i=0;i<4;i++) {
      const x=shelfL+.21+i*.50;
      block(x-.17,x+.17,-1.475,-1.66,1.26,i===offset%4?1.53:1.44,
        i%2 ? '#bf9565':'#c4a77c',ivory);
    }
    // T-4667. Leave a clear hatch between the two suspended prize
    // shelves so a player can see the operator and the operator can see out.
    const hatchL=mid-1.06, hatchR=mid-.09;
    for (const x of [shelfL+.05,hatchL-.025,hatchR+.025,shelfR-.05])
      block(x-.018,x+.018,-.334,-.37,1.63,2.62,wood);

    // Keep the outer sill clear for handing out a prize.
    // Opposite it, a small lipped change tray. No price is documented.
    const c=right+.22;
    block(c-.091,c+.091,.158,-.078,1,1.018,wood,dark);
    for (const x of [c-.086,c+.086])
      block(x-.005,x+.005,.158,-.078,1.018,1.039,gold);
    if(!light) {
      for(const d of [.158,-.068])block(c-.081,c+.081,d,d-.01,1.018,1.039,gold);
      // A single plain coin, without a denomination.
      const disk=Array.from({length:10},(_,j)=>{
        const a=j*Math.PI/5;
        return xy(c+.014*Math.cos(a),.043+.014*Math.sin(a));
      });
      slab(disk,y(1.021),'#e0dfcc');
    }
    // A high shelf for prizes behind the counter. Split the bundles
    // into individual parcels with a contrasting paper band.
    block(shelfL,hatchL,-.21,-.48,1.57,1.63,wood,ivory);
    block(hatchR,shelfR,-.21,-.48,1.57,1.63,wood,ivory);
    for(const i of [0,3,4,5]) {
      const x=i===0 ? (shelfL+hatchL)/2 : mid+(i-2.5)*.416;
      const col=[red,blue,gold,'#779061'][(offset+i)%4];
      const h=1.76+((offset+i)%3)*.049;
      block(x-.145,x+.145,-.245,-.443,1.63,h,col,ivory);
      if(!light) panel(x-.026,x+.026,1.63,h,ivory,-.233);
    }
    if(kind===0) {
      // Hanging hoops above a row of pegs on a raised board.
      block(left,right,-.035,-.43,1,1.09,sill,ivory);
      for(let i=-2;i<=2;i++) {
        const x=mid+.51*i;
        const col=[gold,red,ivory,blue,gold][i+2];
        block(x-.048,x+.048,-.166,-.262,1.09,1.34,col,ivory);
        hoop(x,2.088,.192,col);
      }
    } else if(kind===1) {
      // Rollaball. Shallow sloping alleys with end pockets and rails.
      const ramp=(a,b,l,h,tint)=>
        strip(xy(a,.134),xy(b,.134),y(l),y(h),tint,xy(b,-.461),xy(a,-.461));
      const pitch=(right-left)/3;
      for(let i=0;i<3;i++) {
        const a=left+pitch*i,b=a+pitch;
        ramp(a,b,1.044,1.38,i===1?'#ce995d':'#e2b577');
        panel(a,b,1,1.044,wood,.134);
        strip(xy(a+.17,-.31),xy(b-.17,-.31),y(1.305),y(1.367),dark,
          xy(b-.17,-.42),xy(a+.17,-.42));
        for(let k=0;k<(i===2?2:1);k++) {
          const x=k?b-.042:a;
          ramp(x,x+.042,1.101,1.437,red);
          strip(xy(x,.134),xy(x+.042,.134),y(1.044),y(1.101),wood);
          for(const u of [x,x+.042]) {
            const p=xy(u,.134),q=xy(u,-.461);
            const side=[[p,1.044],[q,1.38],[q,1.437],[p,1.044],[q,1.437],[p,1.101]];
            if(u===x) side.reverse();
            for(const [pt,z] of side) vertex(pt,y(z),wood);
          }
        }
        const c=(a+b)/2;
        hoop(c,2.081,.188,[red,gold,blue][i]);
      }
    } else {
      // Shallow tank with painted floats and stems.
      block(left,right,.079,-.447,1,1.154,blue,'#50868b');
      panel(left,right,1.105,1.154,ivory,.087);
      for(let i=0;i<7;i++) {
        const x=mid+(i-3)*.36, z=i%2?-.052:-.282;
        const r=.085;
        const points=[[x-r,z],[x,z+r],[x+r,z],[x,z-r]].map(p=>xy(...p));
        peak(points,y(1.154),xy(x,z),y(1.287),i%2?gold:red);
        if(!light) panel(x-.011,x+.011,1.27,1.398,ivory,z);
      }
    }
  }

  // The stripes, open counters and trim follow the small stands visible
  // in the southward street view. They do not identify individual tenants.
  function counter(f,h,tint,games,row) {
    const {w,xy,ledge,panel}=f;
    const n=gameBays1933(w), step=w/n;
    const head=h-.74;
    panel(0,w,atGrade,1,tint,0);
    // Leave a standing aisle between the back wall and the counter.
    // The game boards end 48 cm inside. Leave 94.5 cm behind them to
    // the stock ledge. These recesses fit both sides of the middle row.
    const back=games ? -1.68 : -1.16, lip=games ? -.48 : -.145;
    panel(0,w,1,head,shadow,back);
    if(games) {
      panel(0,w,atGrade,1,wood,back);
      strip(xy(0,back),xy(0,lip),y(atGrade),y(1),wood);
      strip(xy(w,lip),xy(w,back),y(atGrade),y(1),wood);
      strip(xy(0,lip),xy(w,lip),y(atGrade),y(1),wood);
      slab([xy(0,lip),xy(w,lip),xy(w,back),xy(0,back)],y(.025),dark);
    } else {
      // T-4928. Close the stall below the counter: its back, both ends and
      // the inner side of the counter. The seller stands on the ground.
      panel(0,w,atGrade,1,wood,back);
      strip(xy(0,back),xy(0,lip),y(atGrade),y(1),wood);
      strip(xy(w,lip),xy(w,back),y(atGrade),y(1),wood);
      strip(xy(w,lip),xy(0,lip),y(atGrade),y(1),wood);
    }
    panel(0,w,head,h,ivory,0);
    strip(xy(0),xy(0,back),y(1),y(head),wood);
    strip(xy(w,back),xy(w),y(1),y(head),wood);
    slab([xy(0),xy(w),xy(w,lip),xy(0,lip)],y(1),dark);
    strip(xy(w),xy(0),y(head),y(head),dark,xy(0,back),xy(w,back));
    ledge(0,w,.9,1,ivory,.22,sill);
    ledge(0,w,h-.12,h,tint,.14,dark);
    for(let i=0;i<n;i++) {
      const x=i*step;
      ledge(x,x+.105,.02,head,tint,.062);
      // T-4928. The raised panels return to the counter front.
      ledge(x+.18,x+step-.18,.15,.79,ivory,.05);
      ledge(x+.23,x+step-.23,.2,.74,tint,.069);
      // The awning rests on an iron strut from each post.
      strut(f,x+.0525,.014,[.05,head-.6],[.665,head-.112],.03);
      const bands=light ? 2 : 6;
      for(let k=0;k<bands;k++) {
        const a=x+step*k/bands, b=x+step*(k+1)/bands;
        const c=k%2?ivory:tint;
        strip(xy(a,.68),xy(b,.68),y(head-.12),y(head+.31),c,xy(b),xy(a));
        strip(xy(b,.68),xy(a,.68),y(head-.12),y(head+.31),c,xy(a),xy(b));
        if(games && !light) {
          // The southward view shows a scalloped valance under the stripes.
          // Two shallow scallops to the width of each stripe.
          for(let t=0;t<2;t++) {
            const u=a+(b-a)*t/2,d=(b-a)/2;
            panel(u,u+d,head-.20,head-.12,c,.68);
            const point=(j)=>vertex(xy(u+d*j/6,.68),y(head-.20-.069*Math.sin(j*Math.PI/6)),c);
            for(let j=1;j<6;j++){point(0);point(j);point(j+1);}
          }
        } else panel(a,b,head-.27,head-.12,c,.68);
      }
      if (games) {
        gameDisplay(f,x+step/2,step,(i+row)%3,i+row);
        continue;
      }
      // T-4928. The fittings on the back wall lie against it.
      panel(x+.2,x+step-.19,1.41,head-.16,'#435762',back+.014);
      if(light) continue;
      for(const t of [.27,.5,.73]) {
        const u=x+step*t;
        panel(u-.023,u+.023,1.4,head-.14,ivory,back+.026);
      }
      panel(x+.19,x+step-.18,head-.49,head-.44,ivory,back+.038);
      panel(x+.29,x+.92,1.6,2.19,ivory,back+.05);
      for(let k=0;k<4;k++)
        panel(x+.36,x+.85,1.68+k*.12,1.72+k*.12,tint,back+.062);
    }
    ledge(w-.105,w,.02,head,tint,.062);
    strut(f,w-.0525,.014,[.05,head-.6],[.665,head-.112],.03);
  }

  // NBY 417520. The banded corner and the striped counter valance
  // project onto the third ride stand. Keep the mapped footprint and
  // leave the closer, low striped shelter in the print unplaced.
  function driveStand(p,h) {
    const teal='#337262', bronze='#a38462', frameColor='#174b49';
    const {w,xy}=frame(p[1],p[0]), depth=frame(p[0],p[3]).w;
    const counterTop=1.01, eave=2.684;
    walls(p,({w,xy,panel,ledge},j)=>{
      if(j===1||j===2) {
        panel(0,w,atGrade,eave,ivory,0);
        ledge(0,w,.065,.245,teal,.027);
        if(j===2) {
          ledge(w/2-.54,w/2+.54,0,2.18,frameColor,.03);
          panel(w/2-.46,w/2+.46,.06,2.11,teal,.042);
          ledge(w/2+.31,w/2+.41,.91,.98,bronze,.07);
        }
        return;
      }
      const n=j===0?2:1;
      panel(0,w,atGrade,counterTop,teal,0);
      panel(0,w,counterTop,eave,shadow,-.21);
      strip(xy(0),xy(0,-.21),y(counterTop),y(eave),frameColor);
      strip(xy(w,-.21),xy(w),y(counterTop),y(eave),frameColor);
      slab([xy(0),xy(w),xy(w,-.21),xy(0,-.21)],y(counterTop),wood);
      ledge(0,w,.05,.19,frameColor,.03);
      ledge(0,w,.92,counterTop,ivory,.16,wood);
      for(let k=0;k<=n;k++) {
        const a=w*k/n,b=a+w/n;
        const edge=Math.min(w-.08,Math.max(.08,a));
        ledge(edge-.08,edge+.08,counterTop,eave,ivory,.042);
        ledge(edge-.09,edge+.09,2.5,eave,teal,.059);
        ledge(edge-.095,edge+.095,counterTop,1.105,bronze,.058);
        if(k===n)break;
        ledge(a+.12,b-.12,.24,.83,ivory,.037);
        panel(a+.158,b-.158,.278,.792,teal,.048);
        if(!light)for(let q=1;q<12;q++) {
          const t=a+.15+(b-a-.3)*q/12;
          panel(t-.008,t+.008,.278,.792,frameColor,.056);
        }
        panel(a+.11,b-.11,1.32,2.66,'#3c5461',-.167);
        panel(a+.11,b-.11,2.23,2.28,bronze,-.128);
        for(let s=1;s<4;s++) {
          const u=a+(b-a)*s/4;
          panel(u-.021,u+.021,1.32,2.66,bronze,-.12);
        }
        if(!light) {
          if(j===3||k===1)continue;
          panel(a+.29,a+.83,1.58,2.13,ivory,-.09);
          for(let t=0;t<4;t++)panel(a+.36,a+.76,1.68+t*.11,1.71+t*.11,teal,-.078);
        }
      }
    });

    // T-4928. Two knee braces carry the deep corner of the roof screen.
    // They rise from the end post and the middle one, clear of heads.
    const front=frame(p[1],p[0]);
    for(const u of [.08,w/2]) {
      const out=1.92-2.05*(u+.12)/(w+.24);
      strut(front,u,.03,[.03,1.98],[out*.74,eave],.07);
    }

    // The counter turns the corner. The roof screen above it tapers
    // down the end and carries narrow horizontal shadow lines.
    const ledgeLine=[xy(-.12,1.92),xy(w+.12,-.13),xy(w+.12,-depth-.09),xy(-.12,-depth-.09)];
    const lip=[xy(-.19,2.16),xy(w+.43,.19),xy(w+.43,-depth-.09)];
    const high=[5.7,6.16,4.6,4.6];
    for(let j=0;j<4;j++) {
      const k=(j+1)%4, a=ledgeLine[j], b=ledgeLine[k];
      const f=frame(a,b);
      if(j<2) {
        const count=j===0?36:28;
        for(let q=0;q<count;q++) {
          const u=q/count,v=(q+1)/count;
          const l=mix(lip[j],lip[k],u),r=mix(lip[j],lip[k],v);
          const c=mix(a,b,v),d=mix(a,b,u),col=q%2?ivory:teal;
          strip(l,r,y(2.52),y(eave),col,c,d);
          strip(r,l,y(2.52),y(eave),col,d,c);
          strip(l,r,y(2.354),y(2.52),col);
          strip(r,l,y(2.354),y(2.52),col);
        }
      }
      f.panel(0,f.w,eave,4.49,'#e7d6ae',0);
      f.ledge(0,f.w,2.79,2.876,bronze,.042);
      if(j===0) {
        // The dark band projects below a stepped fascia.
        f.ledge(0,f.w,h-.29,h+.29,frameColor,.88);
        f.ledge(0,f.w,h+.29,h+.39,teal,.93);
        f.ledge(0,f.w,h+.39,h+.83,ivory,.74);
        f.ledge(0,f.w,h-.86,h-.29,ivory,.81);
        f.ledge(0,f.w,h-.91,h-.86,bronze,.86);
        f.panel(f.w-.69,f.w-.46,h-.24,h+.22,'#faedcf',.89);
      }
      f.ledge(0,f.w,4.39,4.49,teal,j===0?.76:.083);
      // Course heights interpolate between measured silhouette corners.
      const ruled=(lo,hi,col,offset=0)=>{
        const l=f.xy(0,offset),r=f.xy(f.w,offset);
        for(const [pt,z] of [[l,lo[0]],[r,lo[1]],[r,hi[1]],[l,lo[0]],[r,hi[1]],[l,hi[0]]])
          vertex(pt,y(z),col);
      };
      const level=t=>[4.49+(high[j]-4.49)*t,4.49+(high[k]-4.49)*t];
      ruled(level(0),level(1),ivory);
      ruled(level(.936),level(1),teal,.024);
      if(j===0) {
        ruled(level(.19),level(.49),frameColor,.025);
        ruled(level(.648),level(.705),bronze,.025);
        const m=f.w*.49;
        f.ledge(m-.84,m+.84,4.97,5.927,frameColor,.112);
        f.panel(m-.551,m+.551,5.03,5.56,ivory,.133);
        f.panel(m-.38,m+.38,5.075,5.49,teal,.152);
        f.ledge(m-.89,m+.89,5.90,5.971,bronze,.14);
        f.ledge(.48,.771,4.166,4.291,bronze,.773);
        f.panel(.537,.722,4.178,4.277,'#faedcf',.781);
        f.ledge(m-1.5,m+1.5,4.59,4.674,frameColor,.48);
        if(!light)for(let q=1;q<17;q++) {
          const t=q/17,x=t*f.w;
          const dy=(1-t)*level(1)[0]+t*level(1)[1]-4.49;
          f.panel(x-.025,x+.025,4.49+.19*dy,4.49+.49*dy,teal,.03);
        }
      }
      if(j===1) {
        for(let i=0;i<4;i++) {
          const v=4.53+.367*i,end=f.w*(high[1]-v-.067)/(high[1]-high[2]);
          f.ledge(0,end,v,v+.067,teal,.031);
        }
        for(let i=0;i<4;i++)f.ledge(0,f.w,2.91+i*.379,2.966+i*.379,teal,.067);
      }
    }
    for(const j of [0,2,1,0,3,2])vertex(ledgeLine[j],y(eave),frameColor);
    for(const j of [0,1,2,0,2,3])vertex(ledgeLine[j],y(high[j]),'#797d72');
  }

  const games=record.id==='midway_games', lincoln=record.id==='lincoln_drive_booths';
  const wash=record.id==='midway_washrooms';
  for (const [i,{pts:p,height_m:h,wall,roof}] of record.parts.entries()) {
    if(record.id==='ride_booths'&&i===2) { driveStand(p,h); continue; }
    if(lincoln&&i===4) { stockade(p); continue; }
    // T-4411: the stands, arena, tank and alligators behind the front.
    if(lincoln&&i===0) { florida(p); continue; }
    const tint=(games?[red,blue,'#9d3a33']:[blue,red,'#337262',red])[i];
    slab(p,y(h),roof);
    walls(p,(f,j)=>{
      const {w,panel,ledge}=f;
      const display=games ? (j===0&&i!==2)||(j===2&&i!==0) : j===(lincoln&&i===3?2:0);
      if (!wash&&display) {
        counter(f,h,tint,games,i+j);
        return;
      }
      panel(0,w,atGrade,h,wall,0);
      if(wash) { comfort(f,h,j===0); return; }
      ledge(0,w,h-.12,h,tint,.14,dark);
      panel(0,w,.04,.32,tint,.046);
      if (games&&j===3) {
        const n=Math.floor(w/1.57);
        for (let k=0;k<n;k++) {
          const x=w*(k+.5)/n;
          ledge(x-.57,x+.57,.48,h-1.26,tint,.065);
          panel(x-.52,x+.52,.53,h-1.31,ivory,.082);
          panel(x-.41,x+.41,.68,h-1.46,k%2?blue:red,.098);
          panel(x-.32,x+.32,.92,h-1.7,gold,.112);
        }
        ledge(.17,w-.17,h-1.13,h-.18,tint,.087);
        if (i!==1) word(f,'GAMES',w/2-1.49,h-.94,.58,ivory);
        if(i===1) panel(.53,w-.53,h-.69,h-.56,ivory,.115);
      } else if (w>4) {
        ledge(w/2-.52,w/2+.52,.03,2.09,sill,.047);
        panel(w/2-.405,w/2+.405,.16,1.95,tint,.063);
      }
    });
  }
}
