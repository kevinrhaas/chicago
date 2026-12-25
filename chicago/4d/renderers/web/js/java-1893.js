// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
// Midway Plaisance, 1893. The bamboo entrance follows the photograph
// "Entrance to the Java Village". Official Views 96 shows the Samoan fale.
import { lettering } from './fair-signs-1893.js';

export function drawJava(record,datum,bottom,{light,vertex}) {
  const {sin,cos,PI,hypot,abs}=Math;
  const pale='#eed9a3',cane='#ba8548',wood='#7e4f2c',dark='#52321e';
  const mat='#c69e63',rush='#986734',straw='#b48750',dry='#dcbb79';
  const ink='#272624',cream='#fff2d1',iron='#353534',shade='#35291f',rope='#775835';
  const base=bottom-datum;
  const parts=record.parts.slice(0,5);
  // Frontage fraction from the detailed Midway plan (Java crop 1,280 px).
  // Put the arch in the open forecourt, aligned with the concession edge.
  const left=parts[0].pts[1],right=parts[2].pts[1];
  function entrance(x,z) {
    const at=k=>left[k]+(right[k]-left[k])*(679-80)/(1218-80);
    return [at(0)+x-.00432*z,at(1)+z+.00684*x];
  }
  let project=entrance;
  const point=([x,y,z],tint)=>vertex(project(x,z),datum+y,tint);
  function face(tint,p,q,r,s) {
    point(p,tint);point(q,tint);point(r,tint);
    if(s){point(r,tint);point(s,tint);point(p,tint);}
  }
  const panel=(l,r,z,y,h,tint)=>face(tint,[l,y,z],[r,y,z],[r,h,z],[l,h,z]);
  function box(l,r,f,t,y,h,tint,cover=tint) {
    panel(l,r,f,y,h,tint);panel(r,l,t,y,h,tint);
    face(tint,[r,y,f],[r,y,t],[r,h,t],[r,h,f]);
    face(tint,[l,y,t],[l,y,f],[l,h,f],[l,h,t]);
    face(cover,[l,h,f],[r,h,f],[r,h,t],[l,h,t]);
  }
  // Bamboo laid between arbitrary knots. Open ends are hidden by lashings.
  function rod(a,b,r,tint,n=light?3:4) {
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const len=hypot(dx,dy,dz),rad=hypot(dx,dz);
    const u=rad?[dz/rad,0,-dx/rad]:[1,0,0];
    const v=[dy*u[2]/len,rad/len,-dy*u[0]/len];
    const ring=(p,i)=>p.map((x,k)=>x+r*(u[k]*cos(2*PI*i/n)+v[k]*sin(2*PI*i/n)));
    for(let i=0;i<n;i++) face(tint,ring(a,i),ring(b,i),ring(b,i+1),ring(a,i+1));
  }
  // Flat strokes for fine openwork.
  function stroke(p,q,w,tint,back=false) {
    const dx=q[0]-p[0],dy=q[1]-p[1],k=w/hypot(dx,dy);
    const offset=(a,s)=>[a[0]-dy*k*s,a[1]+dx*k*s,a[2]];
    const a=offset(p,-1),b=offset(q,-1),c=offset(q,1),d=offset(p,1);
    face(tint,a,b,c,d);
    if(back)face(tint,d,c,b,a);
  }
  function spindle(x,z,profile,tint,n=light?5:8) {
    const at=([y,r],j)=>[x+r*sin(2*PI*j/n),y,z-r*cos(2*PI*j/n)];
    for(let i=1;i<profile.length;i++) {
      const a=profile[i-1],b=profile[i];
      for(let j=0;j<n;j++) face(tint,at(a,j),at(a,j+1),at(b,j+1),at(b,j));
    }
  }
  function loop(x,y,z,rx,ry,w,n,lobes=0,tint=iron) {
    function at(i) {
      const t=2*PI*i/n,r=lobes ? .72+.28*cos(lobes*t):1;
      return [x+rx*r*cos(t),y+ry*r*sin(t),z];
    }
    for(let i=0;i<n;i++)stroke(at(i),at(i+1),w,tint);
  }

  // Both price boards in the entrance photograph advertise the theatre,
  // coffee by the cup or package, and 20-cent admission. Reproduce the
  // sign painter's bowed lines while keeping each stroke on the board.
  function priceBoard(x) {
    box(x-.796,x+.796,2.584,2.796,base,2.05,dark);
    panel(x-.76,x+.76,2.566,.043,2.004,'#dfcfac');
    const line=(text,y,w,h,lift=0,style='sans')=>{
      const bend=([u,v,z])=>[u,v+lift*(1-(2*(u-x)/w)**2),z];
      lettering((t,...p)=>face(t,...p.map(bend)),text,x,y,2.55,w,h,ink,style);
    };
    line('JAVA',1.734,1.21,.206,0,'block');
    line('•VILLAGE•',1.565,1.389,.119,0,'block');
    line('JAVANESE THEATRE',1.329,1.412,.124,.088);
    line('AND',1.286,.193,.043);
    line('DANCING GIRLS.',1.106,1.406,.134);
    // Light omits the two smallest lines of sales copy.
    if(light) {
      line('JAVA COFFEE',.772,1.402,.165,.119);
      line('& TEA',.676,.61,.132);
    } else {
      line('JAVA COFFEE',.834,1.402,.146,.113);
      line('& TEA',.813,.485,.093);
      line('SOLD IN CUPS & PACKAGES',.666,1.416,.103);
      line('DIRECT FROM THE PLANTERS.',.526,1.418,.094);
    }
    line('ADMITTANCE.',.348,.819,.077,.073);
    lettering(face,'20',x-.177,.115,2.55,.519,.233,ink,'roman');
    lettering(face,'CTS.',x+.307,.127,2.55,.386,.143,ink);
    if(!light) {
      for(const u of [x-.731,x+.731]) {
        spindle(u,2.688,[[2.025,.046],[2.118,.103],[2.201,.031]],ink,5);
      }
      panel(x-.805,x+.805,2.542,2.007,2.04,mat);
      panel(x-.801,x+.801,2.542,.032,.064,mat);
    }
  }
  // Distinct numbering systems on the two fence placards. The number
  // on the left belongs to the village, the one on the right to a guide.
  function placards() {
    const sign=(x,y,w,h)=>panel(x-w/2,x+w/2,2.55,y,y+h,cream);
    const paint=(text,x,y,w,h)=>lettering(face,text,x,y,2.536,w,h,ink);
    sign(-7.532,1.39,.531,.515);
    sign(7.639,1.258,.722,.417);
    paint('13',-7.532,1.425,.175,.132);
    paint('NO. 9',7.639,1.503,.313,.132);
    paint('VILLAGE',-7.532,1.767,.47,.091);
    paint('NUMBER',-7.532,1.607,.448,.099);
    for(const s of [-1,1]) {
      const x=-7.532+s*.181;
      panel(x-.056,x+.056,2.535,1.477,1.486,ink);
    }
    paint('OFFICIAL GUIDE BOOK',7.639,1.374,.649,.084);
    paint('MIDWAY PLAISANCE',7.639,1.294,.549,.051);
  }

  // Tapered four-pole towers, crossed ties and lobed ironwork inserts.
  for(const s of [-1,1]) {
    const tower=(i,y,j)=>{
      const u=y/10;
      return [s*((4.35+1.18*i)*(1-u)+(4.53+.51*i)*u),y,(2.65+1.18*j)*(1-u)+(2.85+.51*j)*u];
    };
    for(const i of [0,1])for(const j of [0,1]) {
      const top=tower(i,10,j);
      rod(tower(i,base+.006,j),top,.054,j?wood:cane,light?4:6);
      spindle(top[0],top[2],[[9.924,.034],[10,.077],[10.071,.031]],iron,5);
    }
    for(const y of [2.65,3.78,4.83,5.91,6.99,8.06,8.92,9.8]) {
      for(const i of [0,1]) {
        rod(tower(i,y,0),tower(i,y,1),.023,dark,3);
        rod(tower(0,y,i),tower(1,y,i),.023,dark,3);
      }
    }
    // The ornament on the front of each pier turns onto the side.
    // Above the three lobed panels a ring fills the space below the finials.
    for(const y of [3.22,5.37,7.52,9.39]) {
      const [x,,z]=tower(.5,y,0), top=y>9;
      const rx=top?.247:.54-.028*y,ry=top?.33:.425;
      // Carry each pierced panel between the horizontal rails.
      function ornament(x,z) {
        loop(x,y,z-.034,rx,ry,light?.022:.018,light?(top?12:16):20,top?0:4);
        if(!light||top)loop(x,y,z-.032,.154,top?.205:.14,.014,12);
        for(const k of [-1,1]) {
          stroke([x,y+k*ry,z-.034],[x,y+k*(top?.425:.548),z],.019,iron);
          if(!light)stroke([x+k*rx,y,z-.034],[x+k*.152,y,z-.032],.016,iron);
        }
      }
      ornament(x,z);
      if(!light) {
        // The outside of each tower carries a matching panel.
        const [bx,,bz]=tower(1,y,.5);
        project=(u,v)=>entrance(bx+s*(bz-v),bz+s*(u-bx));
        ornament(bx,bz);
        project=entrance;
      }
    }
    const l=s<0?-5.54:4.36,r=s<0?-4.36:5.54;
    box(l,r,2.66,3.81,base,1.53,wood,mat);
    for(let i=0;i<(light?8:19);i++) {
      const x=l+(r-l)*(i+.5)/(light?8:19);
      rod([x,1.44,2.635],[x,2.58+.045*sin(6*i),2.69],light ? .069:.031,i%3?mat:cane,3);
    }
    if(!light)for(let i=0;i<6;i++)for(let j=0;j<7;j++) {
      const x=l+.1+.192*i,y=.15+j*.188;
      face(pale,[x-.084,y,2.65],[x,y-.08,2.65],[x+.084,y,2.65],[x,y+.08,2.65]);
    }
    // Narrow slatted leaves stay folded back beside the passages.
    const x=s*4.36,f=s<0?2.55:.15,t=f+2.5;
    for(const z of [f+.064,t-.078]) rod([x,base,z],[x,2.35,z],.067,dark);
    for(let i=0;i<11;i++) {
      const y=.12+i*.205;
      face(wood,[x,y,f],[x,y,t],[x,y+.104,t],[x,y+.104,f]);
      face(wood,[x,y,t],[x,y,f],[x,y+.104,f],[x,y+.104,t]);
    }
    rod([x,.06,f+.064],[x,2.27,t-.078],.056,dark);
    // The entrance boards in the photograph give a 20-cent admission.
    const X=s*6.44;
    if(s>0) project=(x,z)=>entrance(6.13+.603*(x-X),z);
    priceBoard(X);
    project=entrance;
  }
  if(!light) placards();
  // Woven fence panels end short of the neighboring lots, keeping
  // both alternate approaches clear.
  for(const [a,b] of [[-16,-7.25],[7.25,14.4]]) {
    for(let x=a+.09;x<b-.05;x+=1.09) rod([x,base,2.695],[x,1.77,2.695],.05,wood);
    for(let i=0;i<5;i++) {
      const y=.146+i*.355;
      rod([a+.015,y,2.593],[b-.015,y,2.593],.038,cane,3);
    }
    const n=Math.ceil((b-a)/(light ? .28:.103));
    for(let i=0;i<n;i++) {
      const x=a+(b-a)*i/n,k=(b-a)/n;
      const h=1.684+.086*sin(i*2.373);
      const l=x+k*.10,r=x+k*.89;
      const tint=i%3===0?dry:mat;
      panel(l,r,2.679,base,h,tint);
      panel(r,l,2.68,base,h,tint);
    }
  }
  // The tall lamp just beyond the eastern admission board in the plate.
  const post=profile=>spindle(7.026,2.675,profile,iron);
  post([[base,.142],[1.41,.14],[1.54,.116],[5.58,.092],[5.64,.289],[5.72,.286],[5.746,.048]]);
  if(!light) {
    spindle(7.026,2.675,[[1.876,.108],[1.94,.186],[2.034,.192],[2.11,.081]],'#545046');
    spindle(7.026,2.675,[[5.34,.086],[5.37,.188],[5.415,.175],[5.426,.092]],iron);
    spindle(7.026,2.675,[[6.817,.43],[6.869,.435],[6.96,.472],[7.046,.473]],'#70604c');
    for(let i=0;i<12;i++) {
      const a=i*PI/6;
      spindle(7.026+.383*sin(a),2.675+.383*cos(a),[[7.001,.04],[7.068,.049],[7.116,.018]],iron,4);
    }
  }
  post([[6.62,.19],[6.683,.21],[6.701,.40],[7.07,.427],[7.178,.309],[7.27,.081],[7.691,.045],[7.78,.017]]);
  // The street lamp has a round globe with a long neck, suspended
  // from the cap between bowed uprights. Keep the air gap at its foot.
  post([[6.434,.119],[6.469,.143],[6.526,.121],[6.645,.126]]);
  spindle(7.026,2.675,[[5.785,.039],[5.826,.136],[5.956,.233],[6.087,.244],
    [6.206,.184],[6.291,.087],[6.44,.082]],cream,light?6:10);
  for(const s of [-1,1]) {
    const bow=(r,h)=>[7.026+r*s,h,2.675];
    const profile=[[.18,5.68],[.336,5.821],[.388,6.03],[.374,6.193],[.301,6.345],[.301,6.76]];
    for(let i=1;i<profile.length;i++)rod(bow(...profile[i-1]),bow(...profile[i]),.033,iron);
    if(!light) {
      loop(7.026+s*.378,6.667,2.632,.063,.056,.017,10);
      loop(7.026+s*.258,5.809,2.631,.057,.054,.015,9);
      spindle(7.026+s*.301,2.675,[[6.312,.022],[6.365,.059],[6.392,.032]],iron,5);
    }
  }
  // Open arch. The lattice stops on the extrados above the two doorways.
  const segments=light?18:32;
  for(const s of [-1,1]) {
    const bend=(t,r)=>[s*r*sin(t*PI/2),4.43+r*cos(t*PI/2),2.846];
    for(let i=0;i<segments/2;i++) {
      const t=2*i/segments,u=t+2/segments;
      rod(bend(t,4.33),bend(u,4.33),.047,wood);
      rod(bend(t,4.495),bend(u,4.495),.042,cane);
      rod(bend(t,4.33),bend(u,4.495),.021,iron,3);
    }
    for(let i=0;i<3;i++) {
      const p=bend(i/3,4.64),q=bend((i+1)/3,4.64);
      rod(p,q,.044,pale);
      rod(p,bend(i/3,4.33),.029,wood);
    }
    rod([0,10.38,2.85],[s*5.21,9.12,2.85],.045,cane);
    rod([0,8.92,2.85],[s*1.72,9.65,2.85],.035,wood);
    rod([0,11.95,2.85],[s*1.72,9.65,2.85],.017,iron,3);
    // The net is tied on the diagonal. Larger knots and wider spacing
    // retain its triangular silhouette at a distance in Light.
    const columns=light?10:20, spacing=4.28/columns;
    for(let i=1;i<=columns;i++) {
      const x=i*spacing, y=4.43+Math.sqrt(4.5*4.5-x*x);
      const X=s*x, r=spacing*.21;
      if(y<8.91)stroke([X,y,2.86],[X,8.93,2.86],light?.009:.006,rope);
      for(let h=8.83-i%2*spacing*.5;h>y+.08;h-=spacing) {
        face(iron,[X-r,h,2.84],[X,h-r,2.84],[X+r,h,2.84],[X,h+r,2.84]);
      }
    }
    if(!light) {
      for(let k=0;k<8;k++) {
        const a=bend((k+.5)/8,4.403);
        loop(a[0],a[1],2.79,.106,.106,.013,7);
      }
      for(let i=0;i<9;i++) {
        const t=i/9,u=(i+1)/9;
        const cable=p=>[s*4.4*p,5.35+.23*p-.57*sin(PI*p),2.864];
        stroke(cable(t),cable(u),.005,iron);
      }
    }
    // In the entrance photograph paired scrolls and feathered arrow
    // ornaments follow the pitch of the roof, pointing at the rosette.
    const line=(x,y=0,z=2.813)=>[s*x,9.952-.169*x+y,z];
    stroke(line(.79),line(3.94),.023,iron,true);
    for(const side of [-1,1]) {
      stroke(line(.79),line(1.044,side*.105),.02,iron,true);
      const n=light?4:8;
      for(let i=0;i<n;i++) {
        const x=3.08+.75*i/(n-1),h=side*(.31-.196*i/(n-1));
        stroke(line(x-.116),line(x,h,2.821),.013,iron);
      }
      // Two opposed curves with their small ends turned back inward.
      const count=light?9:16, rise=side<0?.43:.245;
      let p=line(2.87);
      for(let j=1;j<=count;j++) {
        const t=j/count, a=PI*1.91*t;
        const u=1.61+(1.26-1.17*t)*cos(a);
        const v=side*rise*(.33*t+(1-t)*sin(a));
        const q=line(u,v,2.813+.018*sin(a));
        stroke(p,q,.021,iron);
        p=q;
      }
      if(!light) {
        loop(s*1.94,9.624+side*.113,2.801,.192,.092,.016,10);
        loop(s*2.77,9.485+side*.085,2.802,.096,.077,.014,8);
      }
    }
  }
  rod([-5.78,8.92,2.84],[5.78,8.92,2.84],.05,mat);
  rod([-5.64,9.09,2.84],[5.64,9.09,2.84],.035,wood);
  rod([0,8.81,2.85],[0,11.95,2.85],.036,cane);
  loop(0,9.595,2.774,.48,.483,.035,light?12:24);
  loop(0,9.595,2.766,.38,.38,.032,light?16:32,8);
  loop(0,11.115,2.84,.675,.665,.039,light?12:24,0,'#455331');
  // Uneven sprigs break the outline of the wreath above the apex.
  const sprigs=light?14:26;
  for(let i=0;i<sprigs;i++) {
    const t=2*PI*i/sprigs;
    const leaf=(a,r,z)=>[r*cos(t+a),11.115+r*sin(t+a),2.82+z];
    for(const k of [-1,1]) {
      const b=leaf(0,.673,0), r=.666+k*(.123+.046*cos(5.2*i));
      const tip=leaf(.19,r,.058*sin(i*3.75));
      const u=leaf(.024,r*.5+.336,.03),v=leaf(.166,r*.5+.336,-.045);
      face(k>0?'#526235':'#3c4b2c',b,u,tip,v);
      face('#455331',b,v,tip,u);
    }
  }
  if(!light) {
    loop(0,9.595,2.758,.25,.25,.037,14);
    loop(0,9.595,2.755,.14,.14,.046,12,4);
  }
  rod([0,5.56,2.85],[0,8.81,2.85],.01,iron,3);
  // Flanged dark socket and pear-shaped glass at the end of the cable.
  spindle(0,2.85,[[5.352,.089],[5.48,.076],[5.492,.132],[5.54,.12],[5.58,.04]],iron);
  spindle(0,2.85,[[4.966,.023],[5.058,.107],[5.183,.173],[5.295,.154],[5.353,.089]],cream);

  // A woven screen. On the larger buildings the shaded band beneath
  // the roof is vented through a diagonal bamboo grille.
  function weave(l,r,f,y,h,size,tint) {
    const d=h-y;
    for(let i=0;i<(r-l+d)/size;i++) {
      const a=l-d+i*size,lo=Math.max(l,a),hi=Math.min(r,a+d);
      if(hi-lo<.01)continue;
      stroke([lo,y+lo-a,f],[hi,y+hi-a,f],size*.045,tint);
      stroke([lo,h-lo+a,f],[hi,h-hi+a,f],size*.045,tint);
    }
  }
  // The same thatching is visible on the taller hall behind the gate.
  // Narrow bundles along the ridge, uneven skirts, crossed end spars.
  function thatch(w,d,y,h,booth=false) {
    const n=light?5:Math.min(18,Math.ceil(d*4)),rows=light?1:4;
    const drop=booth ? .104:.23;
    const up=(i,t,s,dy=0)=>[w*t*s,h+(y-h)*t+dy,(2*i/n-1)*d];
    for(const s of [-1,1]) {
      const near=s>0?0:n,far=n-near;
      for(let i=0;i<rows;i++) {
        const t=i/rows,u=(i+1)/rows;
        const p=up(near,t,s),q=up(near,u,s),r=up(far,u,s),a=up(far,t,s);
        face(i%2?straw:rush,p,q,r,a);
        if(!light&&i) {
          rod([p[0],p[1]+.018,p[2]],[a[0],a[1]+.018,a[2]],drop*.193,wood,3);
        }
      }
      face(dark,up(near,1,s,-drop),up(far,1,s,-drop),up(far,1,s),up(near,1,s));
      face(shade,up(near,1,s,-drop),up(near,0,s,-drop),up(far,0,s,-drop),up(far,1,s,-drop));
      if(!light)for(let j=0;j<n;j++) {
        const i=s>0?j:n-j,u=i+s;
        const depth=-drop*(1.17+.74*sin(6.8*j)**2);
        const p=up(i,1,s,-drop),q=up(u,1,s,-drop),r=up(i+.44*s,1.014,s,depth);
        face(j%3?straw:dry,p,r,q);
        const t=.16+.45*sin(i*3.91)**2;
        const accent=j%4?'#bf904f':'#8e5a2e';
        face(accent,up(i,t,s,.027),up(i,1,s,.027),up(i+s*.222,1,s,.027),up(i+s*.141,t,s,.027));
      }
      // Timber gable behind the thick bargeboard.
      const at=(x,t,z=.12)=>[s*x,t,s*(-d+z)];
      face(dark,at(-w,y),at(w,y),at(0,h));
      face(dark,at(-w,y-drop),at(w,y-drop),at(w,y),at(-w,y));
      for(const k of [-1,1]) {
        const p=at(k*w,y,0),q=at(0,h,0),a=at(k*w,y-drop,0),b=at(0,h-drop,0);
        const color=booth?cream:wood;
        if(k>0)face(color,q,b,a,p); else face(color,b,q,p,a);
        if(booth&&!light&&s>0)for(let i=0;i<11;i++) {
          const x=i/11,u=(i+1)/11;
          const band=(t,dy=0)=>at(k*w*t,h+(y-h)*t-drop+dy,-.004);
          const l=band(x),r=band(u),m=band((x+u)/2,-.049);
          if(k>0)face(cream,l,m,r); else face(cream,r,m,l);
        }
        if(!booth&&(!light||s>0)) {
          const size=Math.min(1,w*.24);
          rod(at(-k*size*.56,h-size*.66,.19),at(k*size*.72,h+size,.19),.047,dark);
        }
      }
    }
    rod([0,h,-d],[0,h,d],drop*.57,wood,light?4:6);
  }

  // Offset a feature in the current concession plane. A quarter turn
  // puts the front gable on the east, as in the background of the photo.
  function local(x,z,turn,draw) {
    const outer=project;
    project=(u,v)=>turn?outer(x-v,z+u):outer(x+u,z+v);
    draw();
    project=outer;
  }
  local(.04,3.315,false,()=>thatch(1.318,2.185,2.128,3.08,true));
  for(const x of [-1.06,1.14]) for(const z of [1.33,3.4,5.33]) {
    rod([x,base,z],[x,2.41,z],.063,cane);
    if(!light)for(const y of [.97,1.96]) rod([x,y,z],[x,y+.053,z],.068,dark);
  }
  box(-1.04,1.12,1.44,5.31,base,.94,wood,cane);
  box(-.53,.61,1.52,5.21,.94,2.39,shade);
  panel(-1.05,1.12,1.43,.97,2.26,shade);
  panel(-.37,.45,1.4,.98,2.34,mat);
  panel(-.25,.33,1.37,1.36,1.96,ink);
  if(!light) {
    weave(-1.01,1.10,1.423,.04,.92,.187,mat);
    weave(-1.01,-.43,1.42,1.05,2.17,.095,mat);
    weave(.51,1.09,1.42,1.05,2.17,.095,mat);
    for(const x of [-.719,.769]) {
      const y=x<0?1.306:1.18;
      panel(x-.269,x+.269,1.398,y,y+.195,cream);
      lettering(face,'ADMISSION 20C',x,y+.053,1.383,.506,.082,ink);
    }
  }
  for(const x of [-1.06,1.14])rod([x,.97,1.33],[x,.97,5.33],.035,cane);
  rod([-1.06,.97,1.33],[1.14,.97,1.33],.035,cane);
  box(-.684,.764,1.039,1.137,2.206,2.634,wood);
  panel(-.656,.736,1.029,2.229,2.612,cream);
  panel(-.624,.704,1.019,2.255,2.584,ink);
  lettering(face,'JAVA VILLAGE',.04,2.324,1.006,1.264,.18,cream);
  // Short thatched hood and looped swags over the ticket window.
  face(rush,[-1.138,2.075,.165],[1.204,2.075,.165],[1.204,2.255,1.143],[-1.138,2.255,1.143]);
  panel(-1.138,1.204,.165,1.994,2.075,wood);
  for(let i=0;i<=10;i++) {
    const x=-1.138+.2342*i;
    rod([x,2.086,.165],[x,2.265,1.143],.019,i%2?wood:dry,3);
  }
  for(let i=0;i<3;i++) {
    const at=t=>[-1.138+2.342*(i+t)/3,2.006-.122*sin(t*PI),.123];
    for(let j=0;j<6;j++)stroke(at(j/6),at((j+1)/6),.025,pale,true);
  }

  // Each quadrilateral bounds one group of buildings. Work in metres
  // along its edges so the group follows the original slight map skew.
  function district(index,draw) {
    const p=parts[index].pts;
    const [a,b,c,d]=index===0?[p[1],p[2],p[3],p[0]]:p;
    const width=hypot(b[0]-a[0],b[1]-a[1]),depth=hypot(d[0]-a[0],d[1]-a[1]);
    project=(x,z)=>{
      const u=.5+x/width,v=.5+z/depth;
      const at=k=>(a[k]*(1-u)+b[k]*u)*(1-v)+(d[k]*(1-u)+c[k]*u)*v;
      return [at(0),at(1)];
    };
    if(index>=3) {
      const fromNorth=project;
      project=(x,z)=>fromNorth(-x,-z);
    }
    draw(width/2,depth/2);
  }

  function house(x,z,w,d,y,h,side=false,hall=false) {
    local(x,z,side,()=>{
      thatch(w,d,y,h);
      const l=w-.84,r=d-.84;
      const sill=hall ? .07:.63;
      box(-l-.23,l+.23,-r-.24,r+.24,base,sill,dark,mat);
      box(-l,l,-r,r,sill,y-.09,wood);
      const vent=hall?y-1.55:y-.68;
      // Screens under the gables.
      for(const s of [-1,1]) {
        const v=-s*(r+.013);
        panel(-s*l,s*l,v,vent,y-.15,shade);
        const bay=hall?1.94:l*.336;
        panel(-s*bay,s*bay,v,sill,y*.724,shade);
        if(!light&&s===1) {
          weave(-l,l,v-.014,vent,y-.19,hall ? .57:.55,dry);
          panel(-l,l,v-.018,vent-.085,vent+.012,cane);
          for(const i of [-1,1]) {
            const u=i*(l+bay)*.5;
            panel(u-bay*.57,u+bay*.57,v-.017,sill+.49,vent-.18,dark);
            panel(u-bay*.44,u+bay*.44,v-.029,sill+.6,vent-.23,mat);
          }
        }
        for(const i of [-1,1]) {
          const u=i*l;
          rod([u,base,v],[u,y,v],.081,cane);
        }
        // Long elevations, dark bamboo lattice and alternating bays.
        const at=(u,t,F=l+.014)=>[s*F,t,s*u];
        face(shade,at(-r,vent),at(r,vent),at(r,y-.16),at(-r,y-.16));
        const count=Math.max(2,Math.ceil(r/(light?4.6:2.75)));
        for(let i=0;i<count;i++) {
          const a=r*(2*i/count-1),b=a+2*r/count;
          face(i%2?mat:straw,at(a,sill+.14),at(b,sill+.14),at(b,vent-.041),at(a,vent-.041));
          if(!light)rod(at(a,base),at(a,y),.07,dark);
          if(!light) {
            face(shade,at(a+.44,sill+.46,l+.038),at(b-.44,sill+.46,l+.038),at(b-.44,vent-.23,l+.038),at(a+.44,vent-.23,l+.038));
            const cells=hall?6:2;
            for(let j=0;j<cells;j++) {
              const A=a+j*(b-a)/cells,B=A+(b-a)/cells;
              for(const k of [-1,1]) {
                const y1=k<0?vent:y-.21,y2=k>0?vent:y-.21;
                const u=at(A,y1,l+.029),v=at(A+.042,y1,l+.029),p=at(B,y2,l+.029),q=at(B-.042,y2,l+.029);
                if(k<0) face(dry,u,v,p,q); else face(dry,q,p,v,u);
              }
            }
          }
        }
        if(!light)rod(at(-r,vent),at(r,vent),.05,cane);
      }
      if(!hall&&!light)for(let i=0;i<3;i++) box(-1,1,-r-.83+.19*i,-r-.64+.19*i,base,sill*(i+1)/3,wood,cane);
    });
  }

  function screen(X,Z,n) {
    // Section of woven perimeter fence, just inside the lot boundary.
    const count=Math.ceil(2*X/(light?5.6:3.4));
    box(-X,X,Z,Z+.09,base,1.44,mat,dry);
    for(let i=0;i<=count;i++) {
      const u=X*(2*i/count-1);
      rod([u,base,Z-.037],[u,1.63,Z-.037],.058,wood);
    }
    for(const h of [.25,.98,1.375]) panel(-X,X,Z-.052,h,h+.049,wood);
    if(!light)for(let i=0;i<n;i++) {
      const a=X*(2*i/n-1);
      stroke([a,.04,Z-.067],[a+.25,1.55+.082*sin(i),Z-.067],.027,cane);
    }
  }
  district(0,(w,d)=>{
    // Hall and a lower parallel range on the west of the open court.
    house(0,9.62,10.08,w-1,6.15,9.79,true,true);
    for(const x of [-16.8,16.8]) {
      rod([x,8.9,9.62],[x,11.31,9.62],.034,dark);
      roofFlag(vertex,project(x,9.62),project(x-2.08,9.86),datum+11.26,.87,light,
        {colors:['#a84b3b'],tip:.62});
    }
    house(-8,-7.58,5.8,14.79,3.18,6.05,true);
    house(15,-8.18,6.38,6.75,3.05,6.08);
    for(const x of [-16,-1,14]) house(x,-20.4,6.69,5,2.62,4.72);
    screen(w-.36,-d+.36,96);
  });
  district(1,(w,d)=>{
    for(let i=0;i<5;i++) {
      const x=(i-2)*14.66;
      house(x,0,i===2?8.3:6.53,i===2?6.54:8,3.11,i===2?6.92:5.54,i===2);
    }
    screen(w-.36,-d+.37,106);
  });
  district(2,(w,d)=>{
    house(-13.72,0,8.69,7.71,3.35,6.3,true);
    house(.84,0,5.64,8.13,3.06,5.82);
    house(14.45,0,6.55,7.46,3.59,6.27);
    screen(w-.36,-d+.35,96);
  });
  district(3,(w,d)=>{
    // Java Lunch Room on the south, across the Midway.
    house(0,2.4,9.79,17.98,3.85,6.84,true);
    box(-17.27,17.27,-d+.66,-6.45,.12,.46,wood,mat);
    for(let i=-5;i<=5;i++) {
      rod([i*3.32,base,-d+1.12],[i*3.32,2.91,-d+1.12],.108,wood);
      if(!light)for(const s of [-1,1])rod([i*3.32,2.21,-d+1.12],[i*3.32+.52*s,2.81,-d+1.12],.051,cane);
    }
    panel(-17.3,17.3,-d+.84,2.76,3.04,dark);
    face(straw,[-17.3,3.04,-d+.84],[17.3,3.04,-d+.84],[17.3,3.68,-6.07],[-17.3,3.68,-6.07]);
    box(-5.4,5.4,-d+.68,-d+.97,2.59,3.78,wood,dark);
    lettering(face,'JAVA COFFEE',0,2.79,-d+.65,9.96,.77,cream);
  });

  // Official Views plate 96: low post ring on the oval edge, short raised
  // ridge and a deeply overhanging thatched roof with a ragged skirt.
  // T-4576: the roof and floor follow the oval on twice as many sides
  // (sixteen showed corners at the eave); the post ring keeps its count,
  // and the skirt and tufts are spread over the finer sides.
  function fale(x,z,w,h) {
    const n=light?12:32, every=light?1:2;
    const at=(i,t,y=1.61+t*(h-1.61),r=1)=>{
      const a=(i+.5)*2*PI/n;
      const f=(1-t)*r;
      return [x+w*((.985-.041*t)*f*sin(a)+.19*t*Math.sign(sin(a))),y,z-.836*w*f*cos(a)];
    };
    const layers=light?[0,.48,.976]:[0,.138,.344,.586,.802,.976];
    for(let i=0;i<n;i++) {
      for(let j=1;j<layers.length;j++) {
        const a=layers[j-1],b=layers[j];
        const tint=(i+3*j)%7===1?'#a47646':j%2?'#9e7447':'#b28954';
        face(tint,at(i,a),at(i+1,a),at(i+1,b),at(i,b));
      }
      face(wood,at(i,0,1.39),at(i+1,0,1.39),at(i+1,0),at(i,0));
      face(straw,at(i,.976),at(i+1,.976),[x,h,z]);
      face(rope,at(i,0,1.39),[x,h-.22,z],at(i+1,0,1.39));
      if(!light)for(let j=0;j<2;j++) {
        const u=i+j/2;
        face((i+j)%2?straw:rush,at(u,0,1.56),at(u+.27,0,1.25+.079*sin(3*i+j),1.018),at(u+.5,0,1.56));
      }
      if(!light)for(let j=0;j<3;j++) {
        const u=i+.12+j*.33,t=.268+.16*cos(i*3.27+j*1.58);
        const tuft=(a,b)=>at(a,b,1.61+b*(h-1.61),1.021);
        face(j%3?'#b79161':'#987246',tuft(u,t),tuft(u+.128,t),tuft(u-.064,t+.22));
        face(j%3?'#9e754e':'#b48c56',tuft(u,t+.436),tuft(u+.112,t+.436),tuft(u+.24,t+.547));
      }
      if(i%every===0)rod(at(i,0,base,.827),at(i,0,1.83,.827),.081,wood);
      face(mat,at(i,0,1.17,.834),at(i+1,0,1.17,.834),at(i+1,0,1.58,.834),at(i,0,1.58,.834));
      face(ash,at(i,0,.04,.932),at(i+1,0,.04,.932),[x,.04,z]);
      face(rope,at(i,0,base,.932),at(i+1,0,base,.932),at(i+1,0,.04,.932),at(i,0,.04,.932));
    }
    rod([x-.2*w,h-.066,z],[x+.2*w,h-.066,z],.09,straw);
    for(const s of [-1,1])rod([x+s*.19*w,base,z],[x+s*.19*w,h-.1,z],.115,dark);
  }
  const ash='#c2b092';
  district(4,(w,d)=>{
    // Timber-framed hall behind the thatched roofs, drawn from the
    // partial gable visible at the left of the photograph.
    const plaster='#ebdcb9', slate='#817971', timber='#533729';
    const l=.87*w,f=.1,t=d-.73;
    box(-l,l,f,t,base,5.26,plaster);
    panel(l,-l,t+.023,3.54,3.71,timber);
    for(let i=-7;i<=7;i++) {
      const u=l*i/7;
      panel(u+.085,u-.085,t+.032,base,5.26,timber);
      if(!light&&i<7)panel(u+2.86,u+.44,t+.023,3.93,4.85,'#818887');
    }
    for(const s of [-1,1]) {
      const a=[s*(-l-.42),5.32,6.75-6.98*s],b=[s*(l+.42),5.32,6.75-6.98*s];
      face(slate,a,b,[b[0],7.94,6.75],[a[0],7.94,6.75]);
      face(plaster,[s*l,5.26,6.75-s*6.98],[s*l,5.26,6.75+s*6.98],[s*l,7.94,6.75]);
      for(const u of [-1,1])rod([s*l,5.26,6.75-u*6.98],[s*l,7.94,6.75],.131,timber);
      rod([s*l,base,6.75],[s*l,7.94,6.75],.105,timber);
      for(const j of [-2,-1,1,2]) {
        const z=6.75+j*2.39;
        rod([s*l,base,z],[s*l,5.26,z],.084,timber);
      }
      rod(a,b,.096,timber);
    }
    for(let i=-7;i<=7;i++) {
      rod([l*i/7,base,f],[l*i/7,5.29,f],.112,timber);
      if(i===7)continue;
      const x=l*(i+.5)/7;
      panel(x-1.11,x+1.11,f-.027,.28,3.64,shade);
      panel(x-1.11,x+1.11,f-.026,3.88,4.76,'#697274');
    }
    for(const y of [3.69,4.78,5.09])panel(-l,l,f-.071,y,y+.145,timber);
    for(let i=0;i<4;i++) fale((i-1.5)*12.37,-6.8,i%2?4.89:4.41,i%2?5.9:5.57);
  });
}
