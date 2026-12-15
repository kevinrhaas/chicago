// SPDX-License-Identifier: GPL-3.0-or-later
// 57th Street and Stony Island Avenue. The compiled insurance plan fixes the
// thirteen lots. The surviving woodwork is described in HABS IL-1062, pp. 5–6.
// +Z faces the street. Z=0 is the glass line and Y=0 is the boardwalk.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';

const BOTH=[-1,1], CREAM='#e7d2a6', DARK='#42362c', BASE='#6f5a47', ROOF='#554d43';
const PAINT=['#385448','#743f32','#394652','#564331'];
const TONE=['#b3ad95','#c4b891','#aaa38e','#c4b59e'];
const SKIRT=.3556, INSET=.9144, LIFT=.14, WALK=2.18, HEAD=3.23, PEAK=5.64;
// Generic wares along Stony Island, described in the Tribune of Nov 20, 1893.
// The individual tenants, exact wording and placement are unknown.
const BOARDS=['LUNCH','','CANDY','JEWELRY','','MEALS 25¢','PEANUTS','','SOUVENIRS',
  'LUNCH','','CANDY','MEALS 25¢'];

const pixel=15.24/295; // 50-foot bar on Sanborn volume 16, sheet 10.
const addressAt=i=>i<9?218-i*2:5702+(i-9)*2;

function crest(g,r,paint,light,far) {
  const y=4.17, h=PEAK-y, a=r*.91;
  const p=(s,t,z)=>[s*(.085+(a-.085)*(1-t)**1.52),y+h*t,z];
  for (const s of BOTH) {
    const steps=far?2:light?4:7;
    for(let j=0;j<steps;j++) {
      const u=j/steps,v=(j+1)/steps, q=p(s,u,.029), w=p(s,v,.029);
      g.quad([0,q[1],.029],q,w,[0,w[1],.029],paint);
      if (!far) {
        g.quad(p(s,u,-.059),p(s,v,-.059),w,q,BASE);
        g.quad(q,w,[w[0],w[1]-.074,.064],[q[0],q[1]-.074,.064],CREAM);
      }
    }
    if (far) continue;
    // Cutout scrolls follow the centre volute into the low wings.
    function curl(cx,cy,rx,ry,turns,phase) {
      const n=light?8:15;
      function point(i,width) {
        const t=i/n, b=turns*t+phase, f=1-.83*t;
        return [s*(cx+Math.cos(b)*(rx*f+width)),cy+Math.sin(b)*(ry*f+width),.052];
      }
      for(let i=0;i<n;i++) g.quad(point(i,0),point(i,.037),point(i+1,.037),point(i+1,0),CREAM);
    }
    curl(.406,4.536,.356,.282,8.7,-1.62);
    curl(1.033,4.379,.282,.147,-8.25,1.63);
    if (!light) {
      curl(.191,5.107,.156,.163,8.39,-1.58);
      curl(.117,5.374,.109,.097,-7.49,1.42);
      curl(.718,4.704,.18,.19,-7.52,1.35);
      curl(1.422,4.343,.18,.104,-7.04,1.62);
      curl(.748,4.342,.116,.107,7.93,1.42);
    }
    // Sawn leaves tie each volute into the central stem.
    function leaf(x,y,u,v,bow) {
      const m=(x+u)/2, n=(y+v)/2;
      g.quad([s*x,y,.058],[s*(m-.033),n+bow,.058],
        [s*u,v,.058],[s*(m+.033),n-bow,.058],CREAM);
    }
    leaf(.016,4.188,.034,5.404,.014);
    leaf(.022,4.221,.279,4.584,-.065);
    leaf(.018,4.429,.288,4.709,-.076);
    leaf(.016,4.771,.387,4.972,-.039);
    leaf(.432,4.238,.972,4.576,-.039);
    leaf(.789,4.258,1.444,4.572,-.046);
    if (!light) {
      leaf(.026,5.005,.232,5.236,-.042);
      leaf(.033,4.661,.464,4.865,-.046);
      leaf(.476,4.193,.858,4.389,-.033);
      leaf(.883,4.668,1.319,4.359,.049);
      leaf(1.263,4.313,1.776,4.23,.035);
    }
    // Open balustrade between the gable edges and party piers.
    g.box([s*r/2,4.898,.096],[r,.079,.11],paint);
    for (let j=0;j<6;j++) {
      const x=s*(.964+(r-1.077)*(j+.5)/6);
      const b=4.17+Math.max(0,1-((Math.abs(x)-.085)/(a-.085))**(1/1.52))*h;
      g.quad([x-.032,b,-.033],[x+.032,b,-.033],[x+.032,4.906,-.033],[x-.032,4.906,-.033],paint);
      if (!light) {
        const mid=(4.9+b)/2;
        g.quad([x,b,-.031],[x+.068,mid,-.031],[x,4.92,-.031],[x-.068,mid,-.031],paint);
      }
    }
    g.box([s*(r-.065),4.587,.039],[.12,1.03,.24],paint);
    if (!light) g.box([s*(r-.071),4.61,.163],[.069,.814,.045],CREAM);
    g.box([s*(r-.073),5.127,.039],[.146,.065,.277],CREAM);
  }
  if (!far) g.box([0,PEAK,-.012],[.232,.056,.158],paint);
}

function frontage(g,i,r,paint,light,panes) {
  const pale=TONE[i%4], gold='#f4d189', glass=['#334343','#38474b','#384041','#293a40'][i%4];
  function panel(x,y,z,w,h,color,top=color) {
    const a=x-w/2,b=x+w/2;
    const start=g.quad([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],color,top);
    if (color===glass) panes.push(start);
  }
  const face=(c,...pts)=>g.quad(...pts,c);
  // A high fascia under a projecting molded cornice.
  g.box([0,3.70,.028],[2*r,.94,.178],pale);
  for(const [y,h,z,w,c] of [[3.265,.091,.155,.113,paint],[4.02,.117,.144,.157,paint],
    [4.124,.096,.161,.273,CREAM]]) g.box([0,y,z],[2*r,h,w],c);
  panel(0,3.356,.13,2*r-.367,.575,paint);
  const title=BOARDS[i];
  if (title) {
    const span=Math.min(r*1.59,title.length*.49);
    if (!light) lettering(face,title,.021,3.426,.145,span,.398,'#241d17',i%2?'block':'roman');
    lettering(face,title,0,3.455,.16,span,.398,gold,i%2?'block':'roman');
  } else {
    for (const s of BOTH) panel(0,3.64+s*.203,.15,2*r-.58,.018,gold);
  }
  // Wood doors with one light and a pair of small raised panels.
  const z=-INSET;
  panel(0,0,z,1.34,HEAD,paint);
  panel(0,.73,z+.021,.97,1.581,glass,'#718280');
  panel(0,2.515,z+.021,1.03,.56,'#223032');
  g.box([0,2.423,z+.049],[1.274,.124,.102],pale);
  for (const s of BOTH) {
    panel(s*.257,.165,z+.018,.414,.395,DARK);
    panel(s*.257,.19,z+.028,.362,.345,paint);
  }
  if (!light) {
    g.box([.55,1.058,z+.037],[.081,.227,.032],'#a8824b');
    g.oval([.55,1.08,z+.112],[.058,.058,.068],gold,6,3);
  }
  g.quad([-.67,HEAD,z],[.67,HEAD,z],[1.028,HEAD,0],[-1.028,HEAD,0],BASE);
  // Paint the old street numbers in the transom. The fair's 9 rotates into a 6.
  const address=String(addressAt(i));
  [...address].forEach((digit,j)=>{
    const x=.185*(j-(address.length-1)/2), depth=z+.04;
    if (digit==='7') {
      panel(x,2.888,depth,.15,.04,gold);
      g.quad([x-.067,2.676,depth],[x-.027,2.676,depth],[x+.075,2.892,depth],[x+.035,2.892,depth],gold);
    } else if (digit==='8') {
      for (const b of [2.676,2.79]) lettering(face,'0',x,b,depth,.15,.133,gold);
    } else {
      const inverted=(c,...pts)=>face(c,...pts.map(([u,v,w])=>[2*x-u,5.604-v,w]));
      const six=digit==='6';
      lettering(six?inverted:face,six?'9':digit,x,2.676,depth,.15,.252,gold);
    }
  });
  for (const s of BOTH) {
    const width=r-1.12, center=s*(1.02+width/2);
    // Single lights with splayed returns. The upper glass catches the sky.
    panel(center,SKIRT,-.04,width,HEAD-SKIRT,glass,'#82979b');
    for (const [a,b,c,d] of [[0,SKIRT,paint,paint],[SKIRT,HEAD,glass,'#697475']]) {
      const start=g.quad([s*1.036,a,-.04],[s*.65,a,z],[s*.65,b,z],[s*1.036,b,-.04],c,d);
      if (c===glass) panes.push(start);
    }
    panel(center,-.082,0,width,SKIRT+.082,paint);
    panel(center,.056,.011,width-.21,.227,BASE);
    panel(center,.083,.022,width-.281,.171,paint);
    g.box([center,SKIRT,.022],[width+.053,.076,.166],CREAM);
    for (const x of [s*(r-.078),s*1.044]) {
      g.rod([x,0,0],[x,HEAD,0],.076,.061,paint,light?5:8,false);
      if (!light) {
        g.box([x,.254,0],[.149,.508,.16],paint);
        g.box([x,3.155,0],[.156,.15,.166],CREAM);
        g.rod([x,.51,0],[x,.613,0],.092,.069,CREAM,6,false);
      }
    }
    if (!light) {
      const x=center-width/2+.123;
      // Boxes on the inside ledge, seen through the darker lower glass.
      const pack=['#a28968','#7f4132','#976e48','#a99379'];
      for (let k=0;k<4;k++) {
        const n=(i*7+k*3+(s+1))%4, m=x+k*(width-.192)/4;
        if (title==='CANDY'||title==='PEANUTS') {
          panel(m+.112,.396,-.026,.18,.364,pack[n],'#b49372');
          g.quad([m+.023,.76,-.026],[m+.203,.76,-.026],[m+.171,.819,-.026],[m+.055,.819,-.026],'#a0a498');
          panel(m+.113,.816,-.026,.13,.033,gold);
          panel(m+.039,.437,-.012,.012,.294,CREAM);
        } else {
          panel(m+.106,.407,-.024,.217,.186+.068*n,pack[n]);
          panel(m+.106,.517+.067*n,-.016,.221,.031,'#c6ad84');
        }
      }
    }
  }
}

function enclosure(g,i,r,d,skew,paint,light,far) {
  const wall=TONE[i%4], top=3.78, low=3.48;
  // No. 218 broadens toward the railroad. Keep the rear setbacks where the
  // Stony Island return meets the shorter last three 57th Street shops.
  const edge=(s,t,y)=>[s*r+(s>0?skew*t:0),y,-d*t];
  const roof=(s,t)=>edge(s,t,top+(low-top)*t);
  const n=far?1:light?5:14;
  for (let j=0;j<n;j++) {
    const a=j/n,b=(j+1)/n;
    g.quad(roof(-1,a),roof(1,a),roof(1,b),roof(-1,b),j%3===1?'#5c544c':ROOF);
  }
  for (const s of BOTH) {
    // Close party walls just inside their own lots. Unequal roof falls reveal
    // the tops of some walls around the inner corner.
    const exposed=(i===0&&s>0)||(i===8&&s<0)||(i===12&&s<0);
    const sheets=far||!exposed?1:light?10:26;
    for(let j=0;j<sheets;j++) {
      const a=j/sheets, b=(j+1)/sheets;
      const pt=(t,u)=>{
        const p=edge(s,t,(top+(low-top)*t+LIFT)*u-LIFT);
        p[0]+=s*(exposed&&u===a ? .022 : -.007);
        return p;
      };
      g.quad(pt(0,a),pt(1,a),pt(1,b),pt(0,b),j%2?wall:'#b5ae9a','#928773');
      if (!light&&sheets>1) {
        const lip=t=>{const p=pt(t,a);p[1]-=.014;p[0]-=s*.03;return p;};
        g.quad(pt(0,a),pt(1,a),lip(1),lip(0),BASE);
      }
    }
    if (!far&&exposed) {
      g.rod(roof(s,0),roof(s,1),.077,.077,paint,5,false);
      g.box([s*r,.5*top,-.052],[.094,top,.106],CREAM);
      g.box([s*r+skew,.5*low,-d+.066],[.108,low,.136],CREAM);
      g.rod(edge(s,0,.042),edge(s,1,.042),.094,.094,paint,5,false);
    }
  }
  const chimney=[1,3,5,7,10,12].includes(i);
  if (chimney) {
    const z=-.703*d;
    g.box([r,3.926,z],[.432,.82,.557],'#874833');
    if (!far) {
      g.box([r,4.336,z],[.519,.128,.638],'#a15d43');
      g.box([r,4.406,z],[.256,.021,.336],'#342b25');
    }
  }
  if (far) {
    g.quad([-r,-LIFT,0],[r,-LIFT,0],[r,4.17,0],[-r,4.17,0],paint);
    g.quad([-r+.1,.34,.02],[r-.1,.34,.02],[r-.1,HEAD,.02],[-r+.1,HEAD,.02],'#3a4442');
  }
  // The return abuts the backs of 202–206. Leave those three and the
  // enclosed west end of 5702 without invented exits into another shop.
  if (i>=6 && i<=9) {
    g.quad([r,-LIFT,.01-d],[-r,-LIFT,.01-d],[-r,low,.01-d],[r,low,.01-d],wall);
    return;
  }
  const bands=far?1:light?8:25;
  for(let j=0;j<bands;j++) {
    const bottom=(low+LIFT)*j/bands-LIFT, y=(low+LIFT)*(j+1)/bands-LIFT;
    const z=far?-d:-d-.024;
    g.quad([r+skew,bottom,z],[-r,bottom,z],[-r,y,-d],[r+skew,y,-d],wall,'#847c6f');
    if (!far&&!light) g.quad([r+skew,bottom,z],[-r,bottom,z],[-r,bottom-.013,-d],[r+skew,bottom-.013,-d],BASE);
  }
  if (!far) {
    const x=skew/2-.25;
    g.box([skew/2,3.45,-d-.023],[2*r+skew,.143,.134],paint);
    g.box([skew/2,.021,-d-.018],[2*r+skew,.224,.084],BASE);
    g.box([-r+.047,1.74,-d-.043],[.095,3.48,.077],CREAM);
    g.box([x,1.044,-d],[1.274,2.266,.117],CREAM);
    g.box([x,1.014,-d-.056],[1.063,2.08,.045],paint);
    for (const s of BOTH) for (const y of [.49,1.52]) {
      g.box([x+s*.23,y,-d-.084],[.36,.794,.021],DARK);
      if (!light) g.box([x+s*.23,y,-d-.096],[.307,.72,.016],paint);
    }
    if (i%3===1) {
      g.box([x+1.463,1.76,-d],[.88,1.21,.102],CREAM);
      for (const y of [1.482,2.038]) g.box([x+1.463,y,-d-.053],[.726,.506,.027],'#394442');
    }
  }
}

function walk(g,i,r,d,point,id,y,decks,light) {
  function planks(x,z,w,b,turn,label) {
    const p=(u,v,h=0)=>turn?[x-v,h,z+u]:[x+u,h,z+v];
    decks.push({id:id+label,kind:'step',y,pts:[[0,0],[w,0],[w,b],[0,b]].map(([u,v])=>{
      const [a,,c]=p(u,v);
      return point(a,c);
    })});
    const n=Math.ceil(w/(light ? .292 : .156));
    const wood=['#997856','#b09069','#b69b79','#a98766','#bea17a'];
    for (let j=0;j<n;j++) {
      const l=w*j/n,h=w*(j+1)/n;
      g.quad(p(l,b),p(h,b),p(h,0),p(l,0),wood[(j*7+i)%5]);
      if (!light) g.quad(p(l,b,.002),p(l+.012,b,.002),p(l+.012,0,.002),p(l,0,.002),BASE);
    }
    g.quad(p(0,b,-LIFT),p(w,b,-LIFT),p(w,b),p(0,b),BASE);
    for (const u of [0,w]) g.quad(p(u,0,-LIFT),p(u,b,-LIFT),p(u,b),p(u,0),DARK);
  }
  // Turn the corner outside 202, then continue past its east clapboard wall.
  // The plan steps four pixels north at 206. Align the outer plank edges.
  planks(-r-(i===8?WALK:0),0,2*r+(i===8?WALK:0),WALK+(i<6?4*pixel:0),false,':walk');
  planks(-1.04,-INSET,2.08,INSET,false,':threshold');
  if (i===8) planks(-r,-d,d,WALK,true,':return');
}

// The long wall of 202 presents four windows to Stony Island. Its
// street number on sheet 10 does not require a fourteenth shop.
function cornerWindows(g,r,d,paint,panes,far) {
  if(!far) g.box([-r-.03,3.16,-d/2],[.092,.527,d],paint);
  for(let j=0;j<4;j++) {
    const z=-1.48-2.63*j;
    if(!far) g.box([-r-.052,1.56,z],[.116,2.47,2.21],TONE[j]);
    const x=-r-.122;
    panes.push(g.quad([x,.466,z-.995],[x,.466,z+.995],
      [x,2.646,z+.995],[x,2.646,z-.995],'#334343','#82979b'));
    if(!far) {
      g.box([x-.024,1.56,z],[.046,2.21,.062],paint);
      g.box([x-.008,.432,z],[.14,.12,2.27],CREAM);
    }
  }
}

// The two detached sheds have independent owners and collision polygons.
// Use the centre of the untrimmed 218 box to register both yard outlines.
function yardSheds(shops,y,footprints) {
  const {e:a,n:b,bearing_deg}=shops.masses[0];
  const turn=(180-bearing_deg)*Math.PI/180, c=Math.cos(turn),s=Math.sin(turn);
  return [
    [[3539,1017],[3800,1017],[3800,1076],[3528,1076]],
    [[3924,1014],[4037,1014],[4037,1076],[3924,1076]],
  ].map((pixels,k)=>{
    const outline=pixels.map(([x,z])=>[(x-3673)*pixel,(z-669)*pixel]);
    const pts=outline.map(([x,z])=>[a+c*x+s*z,b+s*x-c*z]);
    const id=shops.id+':shed'+(k+1);
    const record={...shops,id,label:'Rear shed on 57th Street',
      note:'The 1895 insurance map shows this shed in the yard behind the 57th Street shops. Its presence during the fair, roof and doors are inferred.'};
    footprints.push({id,pts,top:y-LIFT+2.79});
    return {outline,k,turn,a,b,record};
  });
}

function shed(g,outline,k,light,far) {
  const roof=outline.map(([x,z],j)=>[x,(j<2?2.79:2.42)-LIFT,z]);
  g.quad(...roof.slice().reverse(),ROOF);
  for(let j=0;j<4;j++) {
    const [x,,z]=roof[j], [u,,v]=roof[(j+1)%4];
    g.quad([x,-LIFT-.08,z],[u,-LIFT-.08,v],roof[(j+1)%4],roof[j],TONE[2]);
  }
  if(far) return;
  const [lo]=outline,length=outline[1][0]-lo[0], count=k?1:2;
  for(let j=0;j<count;j++) {
    const x=lo[0]+(j+.5)*length/count;
    g.box([x,1.07-LIFT,lo[1]],[2.24,2.2,.12],DARK);
    for(const s of BOTH) {
      g.box([x+s*.54,1.06-LIFT,lo[1]-.06],[1.047,2.09,.056],PAINT[k+1]);
      if(!light) g.rod([x+s,0,lo[1]-.1],[x,2.01-LIFT,lo[1]-.1],.05,.05,TONE[2],4,false);
    }
  }
}

export function shopFronts(shops,ground,material,light,pieces,footprints,decks) {
  if(shops.masses.length!==13) throw new Error('Check the two Gibbs ranges against sheet 10');
  const origin=shops.masses[8], y=ground(origin.e,origin.n)+LIFT;
  const layouts=shops.masses.map(({e,n,w,d,bearing_deg},i)=>{
    const side=i>=9, number=addressAt(i);
    const turn=((side?270:360)-bearing_deg)*Math.PI/180;
    const c=Math.cos(turn),s=Math.sin(turn);
    const depth=side?w:d;
    // Sheet 10 x=3627 at the front, x=3567 at the back. The registered
    // rectangle starts at 3618 and has a nominal width of 110 sheet pixels.
    const cut=i===0?w*9/110:0,skew=i===0?w*60/110:0;
    const r=((side?d:w)-cut)/2;
    const point=(x,z)=>[e+c*(x-cut/2)+s*(z+depth/2),n+s*(x-cut/2)-c*(z+depth/2)];
    const [a,b]=point(0,0);
    const id=shops.id+':'+(i+1), label=number+(side?' Stony Island Avenue':' 57th Street');
    const record={...shops,id,label,
      note:'One of the single-storey wooden shops built for fair traffic. The 1895 insurance map gives the plan and street number. A 1963 survey recorded the recessed door, paired wood columns and a gable with sawn scrollwork. The colours, displays, signs and plank walk are reconstructed.'};
    footprints.push({id,top:y+PEAK+.028,pts:[point(-r,0),point(-1.04,0),point(-.65,-INSET),
      point(.65,-INSET),point(1.04,0),point(r,0),point(r+skew,-depth),point(-r,-depth)]});
    return {r,depth,turn,skew,point,record,a,b};
  });
  layouts.push(...yardSheds(shops,y,footprints));
  // One indexed draw with near and far ranges. Both render and raycast
  // use the current range, so the distant wall never hides a recessed door.
  const ranges=[], geos=[];
  let count=0;
  for(const far of [false,true]) {
    layouts.forEach(({r,depth,turn,skew,point,record,a,b,outline,k},i)=>{
      const g=sculpture(), paint=PAINT[i%4], panes=[];
      if(outline) {
        shed(g,outline,k,light,far);
      } else {
        enclosure(g,i,r,depth,skew,paint,light,far);
        crest(g,r,paint,light,far);
        if(i===8) cornerWindows(g,r,depth,paint,panes,far);
        if(!far) {
          frontage(g,i,r,paint,light,panes);
          walk(g,i,r,depth,point,record.id,y,decks,light);
        }
      }
      const geo=g.geometry().rotateY(turn).translate(a-origin.e,0,origin.n-b);
      const tags=new Uint8Array(geo.attributes.position.count);
      for (const start of panes) tags.fill(1,start,start+4);
      geo.setAttribute('aFairObject',new THREE.BufferAttribute(tags,1));
      geos.push(geo);
      count+=geo.index.count;
      ranges.push({end:count,record});
    });
  }
  const geometry=mergeGeometries(geos), mesh=new THREE.Mesh(geometry,material);
  const split=ranges[layouts.length-1].end;
  mesh.position.set(origin.e,y,-origin.n);
  mesh.name='context:fair:shops_57th_1893';
  mesh.receiveShadow=true;
  mesh.castShadow=!light;
  pieces.push({mesh,owner:face=>ranges.find(r=>face*3<r.end).record});
  geometry.setDrawRange(0,split);
  return eye=>{
    const far=mesh.position.distanceToSquared(eye)>(light?205:355)**2;
    geometry.setDrawRange(far?split:0,far?count-split:split);
  };
}
