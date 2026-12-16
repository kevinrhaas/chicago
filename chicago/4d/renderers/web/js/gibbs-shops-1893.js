// SPDX-License-Identifier: GPL-3.0-or-later
// 57th Street and Stony Island Avenue. The compiled insurance plan fixes the
// thirteen lots. The surviving woodwork is described in HABS IL-1062, pp. 5–6.
// +Z faces the street. Z=0 is the glass line and Y=0 is the boardwalk.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';

const BOTH=[-1,1], CREAM='#e7d2a6', DARK='#42362c', BASE='#6f5a47', ROOF='#554d43';
// Tenant paint and the contents of the windows are interpretations. The
// joinery repeats along both ranges in the HABS photograph.
const PAINT=['#385448','#743f32','#394652','#564331','#475859','#653f32',
  '#47432f','#37535a','#375142','#6e4534','#44564c','#704539','#3c4956'];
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
    if (!light) g.box([s*r/2,4.94,.095],[r,.035,.144],TONE[2]);
    for (let j=0;j<6;j++) {
      const x=s*(.964+(r-1.077)*(j+.5)/6);
      const b=4.17+Math.max(0,1-((Math.abs(x)-.085)/(a-.085))**(1/1.52))*h;
      // The turned posts sit under the projecting rail. Widen each
      // spindle near its foot and neck as in the nearest surviving bay.
      if (b>=4.86) continue;
      const profile=light ? [[0,.046],[.32,.067],[.73,.029],[1,.051]]
        : [[0,.052],[.12,.052],[.17,.034],[.29,.067],[.57,.032],[.69,.039],[.86,.026],[1,.055]];
      const edge=(j,sign,back=0)=>[x+sign*profile[j][1],b-.024+(4.884-b)*profile[j][0],.049-back];
      for(let k=1;k<profile.length;k++) {
        g.quad(edge(k-1,-1),edge(k-1,1),edge(k,1),edge(k,-1),paint);
        if (!light) for(const sign of BOTH)
          g.quad(edge(k-1,sign),edge(k,sign),edge(k,sign,.063),edge(k-1,sign,.063),paint,DARK);
      }
    }
    g.box([s*(r-.065),4.587,.039],[.12,1.03,.24],paint);
    if (!light) g.box([s*(r-.071),4.61,.163],[.069,.814,.045],CREAM);
    g.box([s*(r-.073),5.127,.039],[.146,.065,.277],CREAM);
  }
  if (!far) g.box([0,PEAK,-.012],[.232,.056,.158],paint);
}

// HABS IL-1062, photograph 1. Nearest the camera the paired shafts
// change to square stiles and fluted brackets under the cornice.
function post(g,x,outside,paint,light) {
  g.box([x,.213,.026],[.144,.426,.17],paint);
  g.rod([x,.426,.026],[x,2.016,.026],.067,.049,paint,light?5:8,false);
  g.box([x,2.635,.036],[.141,1.268,.162],paint);
  if (!light) {
    g.rod([x,.424,.026],[x,.521,.026],.076,.057,BASE,7,false);
    g.rod([x,1.932,.026],[x,2.012,.026],.057,.081,CREAM,7,false);
    if (outside) g.box([x,2.58,.124],[.066,1.019,.026],BASE);
  }
  if (!outside) return;
  const path=[[3.13,.139],[3.257,.148],[3.656,.244],[4.061,.253]];
  g.box([x,3.141,.108],[.154,.059,.097],CREAM);
  for (let j=1;j<path.length;j++) {
    const [y,z]=path[j-1],[h,w]=path[j];
    const strip=(a,b,d,tint)=>g.quad([x+a,y,z+d],[x+b,y,z+d],[x+b,h,w+d],[x+a,h,w+d],tint);
    strip(-.075,.075,0,paint);
    for (const s of BOTH) {
      const u=x+s*.075;
      g.quad([u,y,.117],[u,h,.117],[u,h,w],[u,y,z],BASE);
      if (!light) strip(s*.019,s*.044,.005,TONE[0]);
    }
  }
}

const BACK=.414;
// A shallow display case behind each street opening. The opaque pane with
// the sky reflection closes the back, leaving a real sill and goods in relief.
// These are representative wares, not identifications of shop tenants.
function display(g,i,side,width,light,point,bay=0) {
  const y=SKIRT+.035, title=BOARDS[i];
  const gold='#d5ad65', linen='#e1d6b3', clay='#864f38', blue='#586d70';
  // Open-backed solids seen through the front of the case.
  function block(x,b,z,w,h,d,front,top=front) {
    const p=(s,t,u)=>point(x+s*w/2,b+t*h,z-u*d);
    g.quad(p(-1,0,0),p(1,0,0),p(1,1,0),p(-1,1,0),front);
    g.quad(p(-1,1,0),p(1,1,0),p(1,1,1),p(-1,1,1),top);
    for(const s of BOTH) g.quad(p(s,0,0),p(s,0,1),p(s,1,1),p(s,1,0),front);
  }
  function card(x,b,z,w,h,tint) {
    g.quad(point(x-w/2,b,z),point(x+w/2,b,z),point(x+w/2,b+h,z),point(x-w/2,b+h,z),tint);
  }
  const n=(i+(side>0?1:0))%3;
  if (title==='SOUVENIRS') {
    // Souvenir views. Mix silhouettes of a dome, tower and portico
    // with stacks of albums on the benches facing Stony Island.
    const motif=(bay+(side===1?1:0))%3;
    const w=width*[.58,.45,.72][motif],h=w*[.88,1.61,.667][motif];
    const lift=.114*((bay*2+n)%4);
    if (lift) block(0,y,-.096,width*.846,lift,.253,BASE,TONE[1]);
    const x=-side*(width-w)*.28,b=y+lift;
    block(x,b,-.201,w,h,.048,BASE,gold);
    card(x,b+.023,-.196,w-.046,h-.046,linen);
    card(x,b+.068,-.192,w-.093,h-.112,[blue,'#9a795c','#79765f'][motif]);
    const u=b+.086;
    card(x,u,-.186,w-.128,h*.21,CREAM);
    if (motif===0) {
      for(let j=0;j<8;j++) {
        const rim=k=>point(x+.26*w*Math.cos(Math.PI*k/8),u+h*(.21+.29*Math.sin(Math.PI*k/8)),-.183);
        g.tri(point(x,u+h*.21,-.183),rim(j),rim(j+1),CREAM);
      }
      card(x,u+h*.489,-.181,w*.109,h*.107,CREAM);
      card(x,u+h*.591,-.181,w*.019,h*.103,CREAM);
    } else if (motif===1) {
      card(x,u+h*.21,-.181,w*.277,h*.374,CREAM);
      card(x,u+h*.492,-.176,w*.143,h*.065,DARK);
      g.tri(point(x-w*.161,u+h*.584,-.181),point(x+w*.161,u+h*.584,-.181),
        point(x,u+h*.744,-.181),CREAM);
    } else {
      g.tri(point(x-w*.291,u+h*.21,-.181),point(x+w*.291,u+h*.21,-.181),
        point(x,u+h*.437,-.181),CREAM);
    }
    if (!light) for(const j of [-1,0,1]) card(x+j*w*.154,u,-.176,.025,h*.144,DARK);
    for (let j=0;j<=motif;j++)
      block(x+side*width*.293,b+j*.061,-.031,width*.323,.059,.133,j===1?blue:clay,linen);
  } else if (title==='CANDY'||title==='PEANUTS') {
    const count=title==='PEANUTS'?3:4, shelf=title==='CANDY'?.325+n*.094:.114*n;
    if (shelf) block(0,y,-.044,width-.057,shelf,.322,TONE[3],BASE);
    for(let j=0;j<count;j++) {
      const x=width*((j+.5)/count-.5), h=.231+.062*((j+n)%4);
      const tint=title==='PEANUTS'?gold:[clay,linen,'#9f3c2d','#74845b'][(n+j)%4];
      g.lathe(point(x,y+shelf,-.196),[[0,.091],[h,.091],[h+.044,.06]],tint,light?5:8);
      g.lathe(point(x,y+shelf,-.196),[[h+.044,.069],[h+.079,.069],[h+.104,0]],'#ada593',light?5:8);
      if(!light) card(x,y+shelf+.092,-.102,.102,.069,linen);
    }
  } else if (title==='JEWELRY') {
    for(const s of BOTH) {
      const x=s*width*.239;
      block(x,y,-.071,.361,.076,.209,BASE,gold);
      block(x,y+.076,-.159,.287,.38,.083,'#532e2b');
      for (const t of BOTH)
        g.rod(point(x+t*.123,y+.41,-.149),point(x,y+.208,-.149),.01,.01,gold,4,false);
      g.oval(point(x,y+.196,-.14),[.037,.061,.032],gold,5,3);
    }
  } else if (title) {
    // A counter with a stack of plates and drinking vessels.
    const x=side*width*.192;
    if (title==='MEALS 25¢' && side>0) {
      const b=1.93;
      for (const s of BOTH) g.rod(point(s*.316,b+.423,-.154),point(s*.316,HEAD,-.154),.009,.009,BASE,4,false);
      block(0,b,-.131,.827,.431,.036,clay,BASE);
      const face=(c,...pts)=>g.quad(...pts.map(args=>point(...args)),c);
      lettering(face,'25¢',0,b+.069,-.124,.62,.285,linen,'roman');
    }
    block(0,y,-.039,width-.048,.33,.361,BASE,TONE[3]);
    for(let j=0;j<3+n;j++)
      g.lathe(point(x,y+.33+j*.029,-.209),[[0,.094],[.025,.153],[.03,0]],linen,light?6:9);
    for (let j=0;j<2;j++)
      g.lathe(point(-x+.093-j*.186,y+.33,-.208),[[0,.061],[.153,.077],[.157,0]],j?linen:blue,light?5:7);
  } else {
    // Unlettered shop with mixed lengths of folded goods.
    for(let j=0;j<3;j++) {
      const x=(j-1)*width*.303;
      const h=.15+.093*((j+n)%3);
      block(x,y,-.082,width*.259,h,.214,[clay,blue,BASE][(i+j)%3],TONE[1]);
      card(x,y+h*.72,-.076,width*.259,.027,linen);
    }
  }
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
  if (!light) {
    g.box([0,3.972,.149],[2*r,.046,.122],BASE);
    g.box([0,4.178,.21],[2*r,.032,.232],pale);
    g.box([0,3.223,.117],[2*r,.037,.176],CREAM);
  }
  for(const [y,h,z,w,c] of [[3.265,.091,.155,.113,paint],[4.02,.117,.144,.157,paint],
    [4.124,.096,.161,.273,CREAM]]) g.box([0,y,z],[2*r,h,w],c);
  panel(0,3.356,.13,2*r-.367,.575,paint);
  const title=BOARDS[i];
  if (title) {
    const span=Math.min(r*1.59,title.length*.49);
    if (!light) lettering(face,title,.021,3.426,.145,span,.398,'#241d17',i%2?'block':'roman');
    lettering(face,title,0,3.455,.16,span,.398,gold,i%2?'block':'roman');
  } else {
    // The bare fascias in photograph 1 show two boards.
    g.box([0,3.64,.14],[2*r-.367,.027,.04],DARK);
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
  // Raised oak threshold across the three-foot recess and raised casings.
  g.box([0,.014,z+.062],[1.298,.028,.125],BASE);
  if (!light) {
    for (const s of BOTH)
      g.box([s*.582,HEAD/2,z+.042],[.078,HEAD,.068],paint);
    for (const h of [.695,2.338]) g.box([0,h,z+.031],[1.002,.052,.045],BASE);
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
    // A single plate each side of the doorway, at most 4 ft 6 in wide.
    // Retain the surveyed recess coordinates and absorb the small
    // differences in frontage width in the paired outer jambs.
    const inner=1.11, outer=Math.min(inner+1.3716,r-.183);
    const width=outer-inner, center=s*(inner+outer)/2;
    const x1=s*inner,x2=s*outer;
    panel(center,SKIRT,-BACK,width,HEAD-SKIRT,glass,'#c2d1cf');
    for (const x of [x1,x2]) {
      g.quad([x,SKIRT,-BACK],[x,SKIRT,0],[x,HEAD,0],[x,HEAD,-BACK],DARK,BASE);
    }
    g.quad([x1,HEAD,0],[x2,HEAD,0],[x2,HEAD,-BACK],[x1,HEAD,-BACK],BASE);
    for (const [a,b,c,d] of [[0,SKIRT,paint,paint],[SKIRT,HEAD,glass,'#879498']]) {
      const start=g.quad([s*1.036,a,-.04],[s*.65,a,z],[s*.65,b,z],[s*1.036,b,-.04],c,d);
      if (c===glass) panes.push(start);
    }
    if (!light) {
      // Beading on the inner edges of the case and a sloping side sill.
      for(const edge of [x1,x2]) g.box([edge,1.791,.013],[.054,2.871,.061],pale);
      g.rod([s*1.036,SKIRT,-.04],[s*.65,SKIRT,z],.044,.044,pale,5,false);
    }
    g.box([s*(outer+r)/2,HEAD/2,-.05],[r-outer,HEAD,.091],paint);
    g.box([s*1.065,HEAD/2,-.053],[.09,HEAD,.099],paint);
    panel(center,-.082,0,width,SKIRT+.082,paint);
    for (const side of BOTH) {
      const x=center+side*width/4;
      panel(x,.056,.011,width/2-.067,.227,DARK);
      panel(x,.083,.022,width/2-.122,.171,paint);
    }
    g.box([center,SKIRT,.052-BACK/2],[width+.053,.07,BACK+.104],pale);
    for (const outside of [true,false]) {
      const x=s*(outside?r-.076:1.044);
      post(g,x,outside,paint,light);
    }
    display(g,i,s,width,light,(x,y,z)=>[center+x,y,z]);
  }
}

// Four return openings shown as display cases in the reconstructed corner.
const RETURN_CENTRES=[1.71,4.34,6.97,9.60];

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
      function siding(t,u) {
        g.quad(pt(t,a),pt(u,a),pt(u,b),pt(t,b),j%2?wall:'#b5ae9a','#928773');
        if (!light&&sheets>1) {
          const lip=v=>{const p=pt(v,a);p[1]-=.014;p[0]-=s*.03;return p;};
          g.quad(pt(t,a),pt(u,a),lip(u),lip(t),BASE);
        }
      }
      if (!far&&i===8&&s<0) {
        // Leave clear apertures for the deeper Stony Island cases. The
        // uncut siding above and below meets their head and sill boards.
        let t=0;
        for (const m of RETURN_CENTRES) {
          const lo=(m-1.016)/d,hi=(m+1.016)/d;
          siding(t,lo);
          if (!j) {
            g.quad(edge(s,lo,-LIFT),edge(s,hi,-LIFT),edge(s,hi,.446),edge(s,lo,.446),wall);
            g.quad(edge(s,lo,2.698),edge(s,hi,2.698),roof(s,hi),roof(s,lo),wall);
          }
          t=hi;
        }
        siding(t,1);
      } else siding(0,1);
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
function cornerWindows(g,r,d,paint,panes,light,far) {
  const x=-r-.122;
  if (!far) {
    g.box([-r-.03,3.16,-d/2],[.092,.527,d],paint);
    for(const h of [2.896,3.424]) g.box([-r-.047,h,-d/2],[.164,.041,d],TONE[1]);
    const face=(c,...pts)=>g.quad(...pts.map(([u,v,w])=>[-r-w,v,u-d/2]),c);
    lettering(face,BOARDS[8],0,2.996,.084,3.86,.333,'#f4d189','roman');
  }
  for(const [j,offset] of RETURN_CENTRES.entries()) {
    const z=-offset;
    const back=far?x:x+BACK;
    panes.push(g.quad([back,.466,z-.995],[back,.466,z+.995],
      [back,2.646,z+.995],[back,2.646,z-.995],'#334343','#95a7ab'));
    if (!far) {
      for(const s of BOTH) {
        g.box([x+.048,1.56,z+s*1.05],[.18,2.47,.124],TONE[j]);
        g.box([x+BACK/2,1.56,z+s*.995],[BACK,2.247,.047],paint);
        display(g,8,s,.928,light,(u,v,w)=>[x-w,v+.12,z+s*.496+u],j+1);
      }
      g.box([x+BACK/2,1.56,z],[BACK,2.21,.062],paint);
      g.box([x+BACK/2-.033,.451,z],[BACK+.07,.12,2.27],CREAM);
      g.box([x+BACK/2-.033,2.717,z],[BACK+.07,.157,2.27],TONE[j]);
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
      const g=sculpture(), paint=PAINT[i], panes=[];
      if(outline) {
        shed(g,outline,k,light,far);
      } else {
        enclosure(g,i,r,depth,skew,paint,light,far);
        crest(g,r,paint,light,far);
        if(i===8) cornerWindows(g,r,depth,paint,panes,light,far);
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
