// SPDX-License-Identifier: GPL-3.0-or-later
// Fair-season water transport. The 1893 deck arrangement precedes the
// additional passenger deck later built on Christopher Columbus.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { drawBoat } from './marine-landing-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const white='#f5ecd8',salt='#e4d9c3',block='#52483e',black='#24282c';
const hull='#372e28',gold='#ce9a48',oak='#905637',rope='#88765c',deck='#ba946c',wood='#6d5139';
const pane='#35495a',red='#a93731',blue='#263d62',jade='#42645c';
const pi=Math.PI,signs=[-1,1],source_ids=['flinn_1893_official_guide'];
function vessel(id,label,note,[e,n]) {
  return {id,label,note,e,n,confidence:'reconstructed',source_ids};
}

// Each cross section proceeds from one gunwale around the bottom to
// the other. The sheer, taper of the ends and flare can vary separately.
function skin(s,sections,colors,cap) {
  for(let i=1;i<sections.length;i++) {
    const p=sections[i-1],q=sections[i];
    for(let j=1;j<p.length;j++) s.quad(p[j-1],p[j],q[j],q[j-1],colors[j-1]);
    if(cap) s.quad(p[0],q[0],q.at(-1),p.at(-1),cap);
  }
  for(const end of [sections[0],sections.at(-1)]) {
    for(let j=2;j<end.length;j++) s.tri(end[0],end[j-1],end[j],colors[0]);
  }
}
function broadside(s,side,x,z,l,y,h,color) {
  const p=(u,v)=>[side*u,v,z*side];
  s.quad(p(side*x-l/2,y),p(side*x+l/2,y),p(side*x+l/2,h),p(side*x-l/2,h),color);
}
function ladder(s,x,y,z,w,h,up,light) {
  const steps=light?4:8;
  for(let k=0;k<=steps;k++) s.box([x,y+h*k/steps,z+up*k/steps],[w,.078,Math.abs(up/steps)+.04],deck);
  for(const t of signs) {
    const a=x+t*w/2;
    s.rod([a,y+.91,z],[a,y+h+.94,z+up],.059,.059,block,4,false);
    for(const r of [0,1]) s.rod([a,y+h*r,z+up*r],[a,y+h*r+.98,z+up*r],.046,.046,white,4,false);
  }
}

function columbus({light,attach,en,flag,text,axis,water}) {
  const s=sculpture(),cloth=[];
  const berth=en(202.62,-46.56);
  const owner=vessel('christopher_columbus','Christopher Columbus',
    'Chicago greeted this 362-foot passenger whaleback on May 19, 1893. Seven steel turrets carried the saloon above the curved hull. Plate 82 of Official Views shows the steamer alongside the pier. The berth and time are estimates.',berth);
  const n=light?6:12;
  function end(x) {
    return Math.sqrt(Math.max(.002,1-Math.pow(Math.max(0,Math.abs(x)-36)/19.166,2)));
  }
  const stations=[-55.16,-54,-51,-47,-41,-36,36,41,47,51,54,55.16];
  skin(s,stations.map(x=>{
    const w=end(x)*6.4;
    return [[x,2.51,-w*.46],[x,1.96,-w*.84],[x,.81,-w],[x,.14,-w],
      [x,-.85,-w*.91],[x,-.85,w*.91],[x,.14,w],[x,.81,w],[x,1.96,w*.84],[x,2.51,w*.46]];
  }),[salt,white,block,hull,hull,hull,block,white,salt],salt);
  // Seven elliptical steel supports with portholes under the saloon.
  for(const [x,a,b] of [[-45,2.9,1.98],[-31,3.96,2.74],[-18,3.96,2.74],
    [2,4.12,2.74],[18,4.12,2.74],[31,3.96,2.74],[44,3.96,2.74]]) {
    s.lathe([x,0,0],[[2.34,a,b],[4.73,a,b]],salt,n*2);
    for(const side of signs) for(let i=-1;i<=1;i++) {
      const t=i*.448,u=x+a*Math.sin(t),z=b*Math.cos(t)*side;
      s.rod([u,3.71,z],[u+.037*i,3.71,z+.125*side],.178,.178,black,n);
    }
  }
  // T-4407: the upper deck is cut open over each stern flight, so that the
  // stairs come up through it. The strips between two stations of the
  // outline are drawn across the deck, broken by whatever hole they meet.
  function openDeck(outline,y,c,holes) {
    const edge=x=>{
      for(let i=0;i<outline.length;i++) {
        const [u,v]=outline[i],[p,q]=outline[(i+1)%outline.length];
        if(v<0 || q<0 || Math.abs(p-u)<1e-6 || (x-u)*(x-p)>1e-9) continue;
        return v+(q-v)*(x-u)/(p-u);
      }
      return 0;
    };
    const xs=[...new Set([...outline.map(p=>p[0]),...holes.flatMap(o=>[o[0],o[1]])].map(x=>+x.toFixed(5)))].sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i++) {
      const a=xs[i-1],b=xs[i],u=edge(a),v=edge(b),mid=(a+b)/2;
      let from=[-u,-v];
      for(const [,,lo,hi] of holes.filter(o=>mid>o[0]&&mid<o[1]).sort((p,q)=>p[2]-q[2])) {
        s.quad([a,y,from[0]],[b,y,from[1]],[b,y,lo],[a,y,lo],c);
        from=[hi,hi];
      }
      s.quad([a,y,from[0]],[b,y,from[1]],[b,y,v],[a,y,u],c);
    }
  }
  // Rounded promenade, sheer stripe and swept bows.
  function promenade(a,w,r,y,h,railStart,holes=null) {
    const outline=[];
    for(const side of signs) for(let k=0;k<=n;k++) {
      const t=pi*k/n;
      outline.push([side*(a-r+r*Math.sin(t)),side*w*Math.cos(t)]);
    }
    if(holes) {
      openDeck(outline,h,deck,holes);
      openDeck(outline,y,salt,holes);
      for(const [a,b,c,d] of holes) {
        s.quad([a,y,c],[b,y,c],[b,h,c],[a,h,c],white);
        s.quad([a,y,d],[b,y,d],[b,h,d],[a,h,d],white);
        s.quad([a,y,c],[a,y,d],[a,h,d],[a,h,c],white);
        s.quad([b,y,c],[b,y,d],[b,h,d],[b,h,c],white);
      }
    }
    outline.forEach(([x,z],i)=>{
      const [u,v]=outline[(i+1)%outline.length];
      s.quad([x,y,z],[u,y,v],[u,h,v],[x,h,z],white);
      if(!holes) {
        s.tri([x,h,z],[u,h,v],[0,h,0],deck);
        s.tri([u,y,v],[x,y,z],[0,y,0],salt);
      }
      const span=Math.hypot(x-u,z-v),count=Math.ceil(span/(light?3.82:2.24));
      for(let k=0;k<count;k++) {
        const b=x+k*(u-x)/count,d=z+k*(v-z)/count;
        s.rod([b,h,d],[b,h+1.075,d],.046,.042,block,4,false);
      }
      for(const b of light?[1.06]:[.46,1.06]) {
        s.rod([x,h+b,z],[u,h+b,v],.047,.047,b>1?oak:rope,4,false);
      }
      if(railStart && Math.abs(x-u)<12) {
        s.quad([x,h,z],[u,h,v],[u,h+.99,v],[x,h+.99,z],white);
        for(const dh of [.06,.94]) s.quad([x,h+dh,z],[u,h+dh,v],[u,h+dh+.075,v],[x,h+dh+.075,z],block);
      }
    });
  }
  promenade(53.85,6.03,6,4.41,4.74,true);
  promenade(39.16,5.94,4.7,7.6,7.89,false,[[36.5,37.7,-4.2,-1.5],[36.5,37.7,1.5,4.2]]);
  for(const side of signs) {
    // The company name is visible all along the white bow in plate 82.
    broadside(s,side,-39.93,6.03,15.88,4.71,5.73,white);
    for(const h of [4.76,5.65]) broadside(s,side,-39.93,6.05,15.88,h,h+.074,block);
    text(s,'WORLDS FAIR STEAMSHIP CO.',-39.91,5.052,side*6.08,12.96,.383,side,black);
    for(let k=-45;k<=45;k+=3.6) {
      // T-4407: a post that would stand in a gangway's way is set just beside it.
      const near=COLUMBUS_GANGWAY.x.find(g=>Math.abs(g-k)<1.45), x=near===undefined?k:near+(k<near?-1.45:1.45);
      const z=5.81*side;
      s.rod([x,1.25,z-.19*side],[x,4.49,z],.119,.111,white,light?4:6,false);
      if(!light) s.rod([x,3.38,z-.09*side],[x+1.24,4.43,z],.05,.054,salt,4,false);
    }
    for(let i=0;i<28;i++) {
      const x=(i-13.5)*2.39;
      broadside(s,side,x,4.594,1.32,5.27,7.04,pane);
      if(!light) {
        broadside(s,side,x,4.62,.063,5.2,7.09,white);
        broadside(s,side,x,4.635,1.37,6.47,6.538,white);
      }
      s.rod([x,4.72,5.76*side],[x,7.64,5.76*side],.066,.057,white,4,false);
    }
    // Life boats on davits, two pairs either side.
    for(const x of [-18,-7,17,27]) {
      const z=4.38*side;
      s.oval([x,9.14,z],[3.35,.56,.93],white,light?6:10,light?3:5);
      s.oval([x,9.42,z],[3.18,.34,.79],salt,light?5:8,4);
      for(const d of signs) s.rod([x+d*2.1,7.86,z-.8*side],[x+d*2.1,10.18,z+.32*side],.078,.079,block,5,false);
    }
    // The stern flights rise outward from the promenade to the deck above
    // (ride-floors.js COLUMBUS_DECKS), each head railed on its other sides.
    ladder(s,37.1,4.72,.6*side,1.06,3.17,3.55*side,light);
    for(const [a,b] of [[[36.5,1.5],[36.5,4]],[[37.7,1.5],[37.7,4]],[[36.5,1.5],[37.7,1.5]]]) {
      const p=([x,z],h)=>[x,7.89+h,z*side];
      for(const h of light?[1.02]:[.5,1.02]) s.rod(p(a,h),p(b,h),.04,.04,h>1?oak:rope,4,false);
      for(const q of [a,b]) s.rod(p(q,0),p(q,1.04),.04,.036,block,4,false);
    }
  }
  s.box([0,6.17,0],[68.58,2.88,9.144],white);
  s.box([0,8.06,0],[42.06,.37,4.57],pane);
  for(let i=-10;i<=10;i++) s.box([i*2.06,8.26,0],[.109,.063,4.62],salt);

  // Wheelhouse with a semicircle of front windows and bridge wings.
  s.box([-28.4,9.08,0],[9.62,2.48,5.34],salt);
  s.box([-29.11,10.32,0],[8.63,.24,10.74],white);
  for(let i=0;i<n;i++) {
    const p=(t,h,r)=>[-33.17-r*Math.sin(pi*t/n),h,r*Math.cos(pi*t/n)];
    for(const [y,h,r,c] of [[7.89,8.92,2.68,white],[8.92,10.15,2.68,pane],[10.15,10.46,2.92,white]]) {
      s.quad(p(i,y,r),p(i+1,y,r),p(i+1,h,r),p(i,h,r),c);
    }
    s.rod(p(i,8.88,2.7),p(i,10.23,2.7),.078,.078,white,4,false);
    s.tri(p(i,10.46,2.92),p(i+1,10.46,2.92),[-33.17,10.46,0],salt);
  }
  for(let i=0;i<6;i++) for(const side of signs) {
    const x=-32.75+1.57*i;
    broadside(s,side,x,2.69,.87,8.93,10.07,pane);
    s.rod([x,10.4,5.14*side],[x,11.36,5.14*side],.039,.039,black,4,false);
  }
  for(const side of signs) {
    for(const x of [-33.34,-24.85]) {
      s.rod([x,10.37,5.14*side],[x,11.35,5.14*side],.053,.053,block,4,false);
      s.rod([x,11.35,5.14*side],[x,11.35,2.39*side],.046,.046,block,4,false);
    }
    s.rod([-33.3,11.35,5.14*side],[-24.86,11.35,5.14*side],.049,.049,block,4,false);
    s.rod([-33.3,10.38,5.14*side],[-33.3,7.89,5.14*side],.065,.065,white,4,false);
    s.rod([-24.86,10.38,5.14*side],[-24.86,7.89,5.14*side],.065,.065,white,4,false);
  }
  // Raised windlass turret, winch and the foredeck jackstaff.
  s.rod([-53,4.76,0],[-53,10.48,0],.067,.03,oak,7);
  s.oval([-53,10.5,0],[.087,.107,.087],gold,6,4);
  s.rod([-52.99,5.34,0],[-40.04,17.72,0],.024,.024,rope,4,false);
  s.rod([-48.9,5.18,-1],[-48.9,5.18,1],.38,.38,black,10);
  for(const side of signs) {
    s.rod([-48.9,4.78,side],[-48.9,5.22,side],.17,.17,block,6);
    if(!light) for(let i=0;i<3;i++) {
      const x=-29.35+i*3.1;
      s.rod([x,10.41,side*1.85],[x,12.48,side*1.85],.036,.036,salt,4,false);
    }
  }
  s.lathe([4.7,0,0],[[7.8,2.13],[9.45,2.13],[9.66,1.82],[18.35,1.82],[18.41,1.95],[18.56,1.95]],salt,2*n);
  s.lathe([4.7,0,0],[[18.5,1.97],[18.69,1.97],[18.69,0]],block,2*n);
  for(const y of [10.05,15.37]) s.lathe([4.7,0,0],[[y,1.86],[y+.064,1.86]],rope,n*2);
  for(const side of signs) {
    const x=side<0?-40:41,h=side<0?19.73:16.63;
    s.rod([x,4.54,0],[x,h,0],.14,.066,oak,7);
    s.oval([x,h,0],[.158,.16,.158],gold,7,4);
    for(const a of signs) {
      // (T-4407: the one that comes down over the upper deck is made fast at its rail, clear of the walk)
      const over=a!==side;
      s.rod([x,h-2,0],over?[x+7*a,7.95,5.9*a]:[x+8.82*a,5.47,3.9*a],.023,.023,rope,4,false);
      s.rod([4.7,17.3,0],[4.7+12.5*side,7.91,4.52*a],.023,.023,rope,4,false);
    }
    flag(s,cloth,x,0,h-.118,4.11,side<0?[blue,salt,red]:[red,white],side<0?3:13,
      side<0?{tip:.36}:{canton:blue});
    s.rod([x,4.53,4.52],[x+side*4.87,2.06,8.83],.08,.08,rope,5,false);
  }
  // The pedestal of the wheel on her port wing, where the captain stands (COLUMBUS_WHEEL).
  const wheel=COLUMBUS_WHEEL;
  s.rod([-wheel.x-.16,7.89,-wheel.z],[-wheel.x-.16,wheel.y-.02,-wheel.z],.1,.07,oak,light?5:8);
  s.rod([-wheel.x-.16,wheel.y,-wheel.z],[-wheel.x,wheel.y,-wheel.z],.05,.05,gold,light?5:8);
  attach(tagFairCloth(s.geometry(),cloth),owner,water,axis,berth);
  // T-4407: the wheel itself, turned with her helm (boat-crew.js), in her own frame: x across the rim's face.
  const rim=sculpture(),k=light?8:14,r=wheel.r;
  const at=(i,u=r)=>[0,u*Math.cos(2*pi*i/k),u*Math.sin(2*pi*i/k)];
  for(let i=0;i<k;i++) rim.rod(at(i),at(i+1),.024,.024,oak,light?4:6,false);
  for(let i=0;i<8;i++) rim.rod([0,0,0],at(i*k/8,r+.11),.013,.019,oak,light?3:5);
  attach(rim.geometry(),owner,water,axis,berth).userData.part='wheel';
  // Short boards meet the four openings under the promenade (plate 82). T-4407: they reach
  // the shelters' gates on the wharf while she lies there, and are drawn aboard when she
  // leaves (lake-craft-1893.js slides them along their own slope).
  const boards=sculpture(),{x:along,z:[z0,z1],y:[y0,y1]}=COLUMBUS_GANGWAY;
  for(const x of along) {
    for(const d of [0,.05]) boards.quad([x-1.06,y0-d,z0],[x+1.06,y0-d,z0],[x+1.06,y1-d,z1],[x-1.06,y1-d,z1],d?wood:deck);
    if(!light) for(let i=1;i<10;i++) {
      const t=i/10,z=z0+(z1-z0)*t,y=y0+(y1-y0)*t+.018;
      boards.box([x,y,z],[1.9,.03,.05],oak);
    }
    for(const side of signs) {
      const e=x+side;
      boards.rod([e,y0+1,z0],[e,y1+1,z1],.042,.042,white,5,false);
      for(const t of light?[0,1]:[0,.33,.66,1]) {
        const z=z0+(z1-z0)*t,y=y0+(y1-y0)*t;
        boards.rod([e,y,z],[e,y+1,z],.036,.036,white,4,false);
      }
    }
  }
  attach(boards.geometry(),owner,water,axis,berth).userData.part='gangways';
}
/** T-4407: her gangways in her drawn frame (bow on -x, the pier on +z): where along her, from the hull's
 *  deck (z0, y0) to the wharf (z1, y1, over the water), and her wheel on the port bridge wing (x ahead,
 *  z to starboard, y over the water). */
export const COLUMBUS_GANGWAY=Object.freeze({x:Object.freeze([-39.54,-13.18,13.18,39.54]),z:Object.freeze([2.75,11.55]),y:Object.freeze([2.53,1.66])});
export const COLUMBUS_WHEEL=Object.freeze({x:31.5,y:8.86,z:4,r:.4});

// Plate 35. Two separate booms carry striped, quadrilateral sails.
// Bow and stern rise clear of the lagoon on the Venetian hulls.
function smallBoat(s,kind,light) {
  if(kind==='gondola' || kind==='launch') {
    const launch=kind==='launch';
    // Keep these shorter launches and the photographed gondolas in the
    // original -X bow convention of the pier study.
    drawBoat(s,([x,y,z])=>[z,y,-x],pi/2,0,light,
      {launch,length:launch?11.24:10.82,width:launch?2.46:1.44,doubleSided:true,working:!launch});
    return;
  }
  const venetian=kind==='sail',r=4.9,w=1.02;
  const m=light?14:24;
  const rows=[];
  for(let i=0;i<=m;i++) {
    const t=i*2/m-1,x=t*r,q=Math.abs(t);
    const v=w*(1-.94*Math.pow(q,2.53));
    const y=.49+.37*Math.pow(q,5);
    rows.push([[x,y,-v],[x,y-.053,-v],[x,.075,-v*.86],[x,-.29,-v*.43],
      [x,-.29,v*.43],[x,.075,v*.86],[x,y-.053,v],[x,y,v]]);
  }
  const color=kind==='japan'?jade:black;
  skin(s,rows,[deck,color,hull,hull,hull,color,deck]);
  for(let i=1;i<rows.length;i++) {
    const a=rows[i-1],b=rows[i];
    const floor=p=>[p[0],.18,p[2]*.9];
    const cap=i<m*.22 || i>m*.8;
    if(cap) s.quad(a[0],a[7],b[7],b[0],hull);
    else s.quad(floor(a[0]),floor(a[7]),floor(b[7]),floor(b[0]),oak);
    // Two pale undulating lines follow the flared sides of the
    // Japanese boat in plate 51. Interpolate on each hull plank.
    if(!venetian && i<=m*.71)for(const side of signs) {
      const j=side<0?1:6,k=side<0?2:5;
      const n=light?4:8;
      for(const stripe of [.32,.69]) {
        const paint=(step,edge)=>{
          const f=step/n;
          const x=a[j][0]+(b[j][0]-a[j][0])*f;
          const v=stripe+.084*Math.sin(2*pi*x/.36)+edge;
          const along=l=>a[l][2]+f*(b[l][2]-a[l][2]);
          const y=a[j][1]+f*(b[j][1]-a[j][1]);
          const p=[x,y+v*(.075-y),along(j)*(1-v)+along(k)*v+side*.006];
          return p;
        };
        for(let h=0;h<n;h++)s.quad(paint(h,0),paint(h+1,0),paint(h+1,.063),paint(h,.063),white);
      }
    }
    if(!light && venetian) for(const j of [0,7]) {
      const p=([x,y,z])=>[x,y-.148,z*1.012];
      const u=([x,y,z])=>[x,y-.109,z*1.012];
      s.quad(p(a[j]),p(b[j]),u(b[j]),u(a[j]),gold);
    }
  }
  function bench(x,v) {
    s.box([x,.49,0],[.29,.078,v],deck);
    s.box([x+.113,.68,0],[.057,.39,v],oak);
  }
  if(venetian) {
    for(let i=-2;i<=2;i++) bench(i*.82,w*(1.71-i*i*.032));
    for(const a of signs) {
      const x=a<0?-1.87:2.36,h=a<0?6.33:3.92;
      s.rod([x,.14,0],[x,h,0],.066,.041,oak,6);
      const p=(t,u)=>{
        const dx=(u*(t-.24)*3.34+(1-u)*(t-.28)*3.59)*(a<0?1:.71);
        const top=h-.65+dx*.454;
        return [x+dx,.87+u*(top-.87)+.187*t,.12+.61*Math.sin(t*pi)*(.36+.64*u)];
      };
      s.rod(p(0,1),p(1,1),.066,.056,oak,6);
      const n=light?8:16;
      for(let i=0;i<n;i++) {
        const t=i/n,u=(i+1)/n;
        const c=i<2 || i>=n-2 ? (i%2?oak:salt) : a<0?'#cf8b52':white;
        s.quad(p(t,0),p(u,0),p(u,1),p(t,1),c);
      }
      s.rod(p(1,1),[x+.21,.47,-.8],.014,.013,rope,4,false);
    }
    return;
  }
  // Plate 51. The striped canopy covers two long seats. The uprights
  // spring from the narrowing sides, with low rails between them.
  for(const side of signs) {
    s.box([0,.32,side*.61],[5.42,.3,.17],oak);
    s.box([0,.47,side*.61],[5.54,.07,.36],deck);
    const onRail=(i,y)=>{
      const u=i*.821,q=Math.abs(u)/r,base=.49+.37*Math.pow(q,5);
      const v=1-.94*Math.pow(q,2.53);
      y??=base;
      return [u,y,side*w*(v+(.87-v)*(y-base)/(2.045-base))];
    };
    for(let i=-4;i<=4;i++) {
      s.rod(onRail(i),onRail(i,2.045),.038,.032,oak,5);
      if(i<4 && i!==-1)for(const y of [.72,1.01])
        s.rod(onRail(i,y),onRail(i+1,y),.027,.027,block,5,false);
    }
    for(let i=0;i<24;i++) {
      const a=(i-12)*.314,b=a+.314,c=i%2?salt:'#aa7457';
      s.quad([a,2.02,w*side],[a,2.18,0],[b,2.18,0],[b,2.02,w*side],c);
      const middle=(a+b)/2;
      for(const x of [a,b])s.quad([x,1.96,w*side],[x,2.02,w*side],
        [middle,2.02,w*side],[middle,1.88,w*side],c);
    }
  }
  s.rod([-4.79,.55,0],[-5.01,1.46,0],.086,.144,deck,7);
  s.oval([-4.94,1.48,0],[.25,.19,.11],oak,9,4);
  s.oval([-5.14,1.43,0],[.174,.085,.11],gold,8,4);
  for(const a of signs) {
    s.oval([-5.036,1.53,a*.099],[.045,.044,.026],block,7,4);
    for(let i=0;i<4;i++)s.rod([-4.92,1.58,a*.061],[-4.68+.087*i,1.96-i*.111,a*.143],.051,.009,gold,5);
  }
}

// T-4434: what each boat's man holds, in her own frame (x ahead, y up from the
// water, z to starboard): where he stands and his heading off her bow, the
// launch's wheel (hub and rim radius), an oar's pivot, its shaft's way per unit
// and the handle's measure, the stroke's swing (rad at full way). boat-crew.js
// puts his hands on them. The gondolier and the oar keep the 1933 gondola's
// geometry from her after oar rest; the Japanese boat's sweep is worked the
// same way from a thole on her quarter; the sailing boat's man stands on her
// stern deck with no helm to hold (a tiller lies below a standing man's knees).
// All reconstructed (L-1893-boatmen-hands-4434).
const shaft=[1.41,-.9,1.69];
export const GEAR_1893=Object.freeze({
  launch:{station:{x:-4.4,y:.2,z:0,heading:0,scale:1},wheel:{x:-4.19,y:1.05,z:0,r:.22}},
  gondola:{station:{x:-4.08,y:.37,z:-.1,heading:-45,scale:1},
    oar:{pivot:[-3.14,.85,.52],dir:shaft,handle:-.57},stroke:.31,max_speed_m_s:1.4},
  japan:{station:{x:-4.3,y:.68,z:-.1,heading:-45,scale:1},
    oar:{pivot:[-3.36,1.16,.51],dir:[1.41,-1.2,1.69],handle:-.57},stroke:.25,max_speed_m_s:1.5},
  sail:{station:{x:-4,y:.63,z:0,heading:0,scale:1}},
});
// The gear as meshes on her own mesh: a group turned to her frame (her bow is
// the mesh's -x), the wheel's rim and the oar each a mesh to be worked.
function helmGear(boat,kind,light) {
  const spec=GEAR_1893[kind];
  if(!spec||(!spec.wheel&&!spec.oar)) return {spec};
  const frame=new THREE.Group();
  frame.rotation.y=pi;
  boat.add(frame);
  const fixed=sculpture(), n=light?4:6;
  const part=(s,[x,y,z])=>{
    const mesh=new THREE.Mesh(s.geometry(),boat.material);
    mesh.position.set(x,y,z);
    frame.add(mesh);
    return mesh;
  };
  const out={spec,wheel:null,oar:null};
  if(spec.wheel) {
    const {x,y,z,r}=spec.wheel, rim=sculpture(), k=light?8:12;
    fixed.rod([x+.19,.16,z],[x+.19,y,z],.07,.05,oak,n);
    fixed.rod([x+.19,y,z],[x,y,z],.026,.026,gold,n);
    const at=(i,u=r)=>[0,u*Math.cos(2*pi*i/k),u*Math.sin(2*pi*i/k)];
    for(let i=0;i<k;i++) {
      rim.rod(at(i),at(i+1),.022,.022,oak,n,false);
      if(i%(k/4)===0) rim.rod([0,0,0],at(i,r+.07),.016,.02,oak,n);
    }
    out.wheel=part(rim,[x,y,z]);
  }
  if(spec.oar) {
    const {pivot:[x,y,z],dir}=spec.oar, oar=sculpture();
    const blade=(t,w)=>[dir[0]*t+.77*w,dir[1]*t,dir[2]*t-.64*w];
    if(kind==='gondola') fixed.box([-4.15,.33,0],[.8,.06,.5],deck);
    else {
      // A thole post with a crutch on her quarter rail.
      fixed.rod([x,y-.62,z],[x,y,z],.05,.04,oak,n);
      for(const t of signs) fixed.rod([x,y-.06,z],[x+t*.1,y+.12,z],.025,.02,oak,n);
    }
    oar.rod(blade(spec.oar.handle,0),blade(.88,0),.03,.034,oak,n);
    oar.rod(blade(spec.oar.handle,0),blade(spec.oar.handle+.14,0),.036,.036,hull,n);
    for(const [a,b,u,v] of [[.86,.96,.03,.105],[.96,1.084,.105,.081]]) {
      oar.quad(blade(a,-u),blade(a,u),blade(b,v),blade(b,-v),oak);
      oar.quad(blade(a,-u),blade(b,-v),blade(b,v),blade(a,u),oak);
    }
    out.oar=part(oar,[x,y,z]);
  }
  part(fixed,[0,0,0]);
  return out;
}

// The other inland craft. Their own frame has the bow on -X.
const placements=[
  ['sail',4509,-11731,23,'Venetian sailing boat',
    'Two angled yards carried sails of different sizes. Plate 35 shows the boat opposite the north entrance of Mines and Mining. The position is estimated.'],
  ['japan',4503,-11075,161,'Japanese boat',
    'The slim roof and carved head at the prow appear in plate 51 of Official Views. Its position in the lagoon is approximate.'],
  ['gondola',4432,-11346,87,'Gondola at Horticulture',
    'A low canopy sheltered riders under the dome of Horticulture in the view recorded on plate 43. Gondolas could also be hired by the hour.'],
  // T-4407: moved from the North Pond channel (4495, -10911), where it blocked the launches' way to
  // the pond, to the pond's southern bay off the Illinois Building.
  ['gondola',4405,-10856,103,'Gondola near Illinois',
    'A period stereograph shows a gondola on the lagoon by the Illinois Building. Its precise berth is uncertain.'],
  // T-4407: the study's two lagoon launches (4638, -11312 and 4421, -11101) were taken out: the five
  // launches of the fair_boats register now run the circuit (launch-circuit-1893.js), and two more
  // standing still mid-lagoon would be the parked boats the service replaced.
];

/** T-4407: where they lie, for the launches to keep clear of (launch-circuit-1893.js). */
export const INLAND_CRAFT_1893 = Object.freeze(placements.map(([kind,e,n,bearing]) => Object.freeze({
  id:'lagoon_'+kind+'_'+e, e, n, bearing, length:kind==='sail'||kind==='japan'?11:9, beam:kind==='sail'||kind==='japan'?2.6:2.2 })));

// Register each placement with its own card and avoid a boat-sized solid
// wall in the map. Gentle rocking keeps a berth fixed clear of crossings.
export function lakeTraffic(api) {
  columbus(api);
  const {attach,water,light}=api;
  const boats=[],helm=[];
  for(const [kind,e,n,bearing,title,note] of placements) {
    const s=sculpture();
    smallBoat(s,kind,light);
    const owner=vessel('lagoon_'+kind+'_'+e,title,note,[e,n]);
    boats.push(attach(s.geometry(),owner,water,bearing*pi/180,[e,n]));
    // T-4413 boats: what fair-boats-helm-1893.js takes at the helm or rides; T-4434: her man's gear.
    helm.push({mesh:boats.at(-1),kind,title,id:owner.id,e,n,yaw:bearing,gear:helmGear(boats.at(-1),kind,light)});
  }
  let t=0;
  const update=dt=>{
    if(!(dt>0)) return;
    t+=Math.min(dt,.2);
    for(let i=0;i<boats.length;i++) {
      const mesh=boats[i],phase=t*1.31+i*2.617;
      mesh.position.y=water+.022*Math.sin(phase);
      mesh.rotation.order='YXZ';
      mesh.rotation.x=.013*Math.sin(phase+.8);
    }
  };
  update.boats=helm;
  return update;
}
