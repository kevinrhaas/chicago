// SPDX-License-Identifier: GPL-3.0-or-later
// Rand McNally, Views of Chicago (1893), plates 23, 47, 55, 65, 125, 149 and 159.
// Each group is a run of lights between the main piers. Side elevations
// without a clear view retain the ordinary street-wall treatment.
const elevations={
  // Plate 23, Adams. The Owings turret is part of the roof mesh.
  owings: {2:[2,2,2],3:[2,2,2,2],arches:[9],belts:[3,8,12],rusticated:3},
  great_northern: {0:[2,2,2,2,2],3:[2,2,2,2,2,2,2,2],belts:[2,13],rusticated:2},
  // Plate 47, looking up Dearborn. The Fair has two deep tiers of
  // compound windows separated by a lower band of single-storey openings.
  fair_store: {0:[3,3,3,3,3,3,3],3:[3,3,3,3,3,3,3,3],belts:[2,5,6],orders:[[3,5],[7,9]]},
  stock_exchange: {0:[5,5,5],belts:[2,4,6],rusticated:2},
  first_national: {0:[2,2,3,2,2],belts:[2,4,5],orders:[[3,4]],rusticated:2},
  // Plate 55, Adams. The Leader has short, closely spaced round heads.
  leader: {0:[3,5,5,4],3:[4,5,5,5],arches:[2,3,4],belts:[2,3],crest:true},
  revell: {0:[3,4,3,4,3],3:[3,4,3],belts:[3,5],crest:true},
  // Plate 65, facing Michigan. Count the arcades, not the individual sashes.
  auditorium_extension: {1:[1,1,1,1,1,1,1,1],arches:[8,10],belts:[3,8,10],orders:[[4,8]],rusticated:2},
  studebaker: {1:[2,2,2,2,2],arches:[4,7],belts:[2,4,6],orders:[[3,4]],caps:[0,4]},
  chicago_club: {1:[1,1,1,1],arches:[2,3],belts:[2,3],gable:true},
  // Plate 125, State and Randolph. The hall and the older Field store
  // share a wall but break their rooflines and their upper stages differently.
  central_music: {3:[4,3,3,4],arches:[4,5],belts:[2,4],caps:[0,3]},
  field_state: {3:[3,3,3,3,3,3,3,3,3],0:[3,3,3,3,3,3,3,3,3],
    arches:[2,4,5],belts:[2,3,4],caps:[0,3,4,5,8]},
  field_wabash: {0:[1,2,2,2,1],1:[1,2,2,2,1],arches:[6],belts:[4,6,8],orders:[[5,6]]},
  // Plate 149, Lake facing south. The Tremont pavilions rise through
  // the sloping roof on both sides of the Dearborn corner.
  tremont: {2:[4,4,4,4,4],3:[4,4,4,4,4],belts:[2,4],caps:[0,2,4]},
  dickey: {2:[3,3,3],belts:[2,3,4]},
  bay_state: {2:[3],arches:[2,3,4,5],belts:[2,5]},
  unity: {3:[1,1,1,1,1,1,1,1],belts:[3,13,15],orders:[[4,13]]},
  // Plate 159, looking west into the river mouth. The two brick corners
  // have quite different proportions along the avenues.
  loyal: {1:[2,2,2],2:[4,4,4,4],belts:[2,5]},
  standard_oil: {1:[3,4,3,4,3],2:[2,2],belts:[2,4],rusticated:2},
};
const cream='#decbae', granite='#bba78f', slate='#454951', iron='#353538', gold='#c69b56';
const dark='#514033';

// Local x runs to the right, local z increases toward the interior.
// Draw a recessed fanlight with a projecting archivolt and a dark soffit.
function arch({face,light},x,y,rx,ry,z,depth,color) {
  const n=light?4:10, t=Math.min(rx*.22,.34);
  const at=(i,offset=0,d=0)=>{
    const a=Math.PI*i/n;
    return [x-(rx+offset)*Math.cos(a),y+(ry+offset)*Math.sin(a),z-d];
  };
  for(let j=0;j<n;j++) {
    const a=at(j),b=at(j+1),p=at(j,0,depth),q=at(j+1,0,depth);
    face(iron,[x,y,z],b,a);
    face(color,p,q,at(j+1,t,depth),at(j,t,depth));
    if(!light)face(dark,p,a,b,q);
  }
}

// A slate pavilion projects slightly beyond the main roof. The two front
// corners rise together, then draw in to a narrow ridge with a stone cap.
function pavilion({face,panel,ledge,light},l,r,y,h) {
  const x=(l+r)/2, a=(r-l)*.35, z=-.42;
  const roof=(i,s,t)=>[x+i*a*s,y+t*h,z+t*.69];
  face(slate,roof(-1,1,0),roof(1,1,0),roof(1,.51,1),roof(-1,.51,1));
  for(const i of [-1,1]) {
    const p=roof(i,1,0), q=roof(i,.51,1), back=[q[0],q[1],2.1];
    if(i<0)face(slate,back,q,p,[p[0],y,2.1]);
    else face(slate,p,q,back,[p[0],y,2.1]);
  }
  face(granite,roof(-1,.51,1),roof(1,.51,1),[x+a*.51,y+h,2.1],[x-a*.51,y+h,2.1]);
  ledge(x-.55*a,x+.55*a,-.08,y+h-.22,y+h,cream);
  face(slate,[x+a,y,2.1],[x-a,y,2.1],[x-a*.51,y+h,2.1],[x+a*.51,y+h,2.1]);
  if(!light) {
    panel(x-.24*a,x+.24*a,z-.02,y,y+.56*h,cream);
    panel(x-.19*a,x+.19*a,z-.04,y+.07*h,y+.48*h,'#a1b2b4',0);
    face(cream,[x-.31*a,y+.56*h,z-.04],[x+.31*a,y+.56*h,z-.04],[x,y+.76*h,z-.04]);
  }
}

export function upperFront(ctx) {
  const {key,index,w,shops,eave,height,floors,step,wall,light,face,panel,ledge}=ctx;
  const row=elevations[key], groups=row?.[index];
  if(!groups)return false;
  const pitch=w/groups.reduce((a,b)=>a+b,0);
  const base=j=>shops+(j-2)*step;
  for(const j of row.belts) {
    const h=base(j+1);
    ledge(.08,w-.08,-.41,h-.11,h+.14,granite);
    if(!light)ledge(.09,w-.09,-.48,h+.13,h+.22,cream);
  }
  let l=0;
  for(const [i,count] of groups.entries()) {
    const r=l+count*pitch, mid=(l+r)/2;
    const cap=row.caps?.includes(i);
    const pier=cap?.54:.31;
    if(i>0)ledge(l-.19,l+.19,-pier,shops+.05,eave-.42,granite);
    if(row.rusticated&&!light) {
      for(let y=shops+.45;y<base(row.rusticated+1);y+=.64)
        for(const u of [l+.33,r-.33])panel(u-.19,u+.19,-.37,y,y+.1,dark);
    }
    for(let j=2;j<=floors;j++) {
      const y=base(j), sill=y+.14*step;
      const round=row.arches?.includes(j);
      const arcade=row.orders?.find(([a,b])=>j>=a&&j<=b);
      const z=cap?-.19:-.076;
      const radius=arcade?(r-l)*.39:Math.min(1.41,pitch*.35);
      const rise=round?Math.min(step*.34,radius*.91):0;
      const top=y+step*.86-rise;
      if(arcade&&j===arcade[0]) {
        const t=base(arcade[1])+.86*step-Math.min(step*.34,radius*.91);
        panel(mid-radius,mid+radius,z+.03,sill,t,dark);
        for(const k of [-1,1]) {
          const u=mid+k*(radius+.135);
          ledge(u-.14,u+.14,-.43,sill-.15,t,cream);
        }
      }
      if(arcade&&round)arch(ctx,mid,top,radius,rise,z,.35,cream);
      for(let k=0;k<count;k++) {
        const x=l+pitch*(k+.5), a=arcade?pitch*.34:radius;
        panel(x-a,x+a,z,sill,top,(i+j+k)%6===0?'#b39f80':'#9aa9b3',arcade?1:0);
        if(round&&!arcade)arch(ctx,x,top,a,rise,z,.16,cream);
        if(!light&&(!arcade||j===arcade[0]))
          panel(x-a-.09,x+a+.09,z-.06,sill-.16,sill+.02,cream);
      }
      if(!light&&(!arcade||j===arcade[0]))ledge(l+.24,r-.24,-.36,sill-.25,sill-.12,granite);
    }
    if(row.crest&&i%2===0) {
      face(granite,[mid-1.68,eave-.35,-.35],[mid+1.68,eave-.35,-.35],[mid,eave+.84,-.35]);
      panel(mid-.16,mid+.16,-.38,eave-.19,eave+.55,gold);
    }
    if(cap)pavilion(ctx,l,r,eave,Math.max(3.1,height-eave));
    l=r;
  }
  if(!light) {
    // Cast brackets under the projecting cornice.
    for(let u=.51;u<w-.25;u+=1.17)
      panel(u-.105,u+.105,-.28,eave-.83,eave-.41,cream);
  }
  if(row.gable) {
    face(wall,[.5,eave-.1,-.29],[w*.72,eave-.1,-.29],[w*.36,eave+4.28,-.29]);
    for(const s of [-1,1]) {
      const x=w*.36, p=x+s*(x-.13);
      const a=[p,eave-.3,-.39],b=[x,eave+4.3,-.39],c=[x,eave+4.81,-.39],d=[p,eave+.21,-.39];
      if(s===1)face(granite,b,a,d,c);else face(granite,a,b,c,d);
    }
    for(const t of [-1,0,1])panel(w*.36+t-.3,w*.36+t+.3,-.36,eave+.5,eave+2.2,iron);
  }
  return true;
}

// A large apparatus door follows the atlas designation at Dearborn 19.
// The granite entrance arch for Adams Express is described in the guide.
export function archedEntry(ctx) {
  const {key,w,shops,step,panel,ledge}=ctx;
  const x=w/2, engine=key==='engine_house', r=engine?1.76:2.43;
  const h=engine?shops-1.36:shops+.12*step;
  arch(ctx,x,h,r,engine?1.08:2.2,-.23,.44,granite);
  panel(x-r,x+r,-.24,.04,h,engine?'#77392d':dark);
  for(const s of [-1,1]) {
    const u=x+s*(r+.17), v=x+s*r/2;
    ledge(u-.17,u+.17,-.67,0,h,granite);
    ledge(u-.26,u+.26,-.73,h-.24,h,cream);
    panel(v-r*.43,v+r*.43,-.28,.33,h-.2,engine?'#a15c42':'#bfab8a',engine?0:2);
    panel(x+s*.11-.04,x+s*.11+.04,-.32,1.02,1.34,gold);
  }
}

// Shop trades in the directories guide the merchandise. No catalog designs
// or exact placement of the fixtures are known. The outer case has splayed
// returns on either side of the entrance and a raised kick plate.
const displays={
  books:['koelling','thayer','mcclurg','cobb'],
  music:['lyon_healy','lyon_potter','organ','piano','shoninger','rintelman','root','manufacturers'],
  cloth:['mandel','gossage','fish','lloyd','frank','boston','curtains','alaska','schlesinger','leader','field_state','leiter'],
  clock:['new_haven','oriental'],
  bottle:['wine'],
};
const shopTrades=new Map(Object.entries(displays).flatMap(([type,keys])=>keys.map(k=>[k,type])));
const goods=['#8d4942','#c7a067','#435b54','#7c5e48','#526280','#a28869'];

export function shopDoor({shops,panel,ledge,face},left,right) {
  const mid=(left+right)/2, h=shops-1.13;
  ledge(left-.07,right+.07,-.39,.02,.13,granite);
  panel(left,right,-.083,.13,h,dark);
  for(const s of [-1,1]) {
    const edge=s<0?left:right, inset=edge-s*.14;
    const a=[edge,.13,-.35],b=[inset,.13,-.09],c=[inset,h,-.09],d=[edge,h,-.35];
    if(s===1)face(granite,b,a,d,c);else face(granite,a,b,c,d);
    const u=mid+(inset-mid)*.5, r=Math.abs(inset-mid)*.41;
    panel(u-r,u+r,-.104,.68,h-.16,'#b7c8c2',2);
    panel(u-r,u+r,-.108,.19,.55,'#7e5a39');
    panel(mid+s*.09-.022,mid+s*.09+.022,-.141,.96,1.29,gold);
  }
  ledge(left-.05,right+.05,-.38,h,h+.095,dark);
}

// South Water. A shaded loading opening, slatted packing cases and a
// boarded apron. The guide describes the market, not the individual goods.
const market=new Set(['spies','porter','george','love','cheese','davis','inderrieden','ingram','webber','felix']);
function marketWindow({shops,panel,face,ledge,key},i,l,r) {
  const h=shops-1.13, tint=goods[key.length%goods.length];
  panel(l,r,-.07,.47,h,'#372b20');
  panel(l,r,-.08,h-.67,h,'#a6b5ae',1);
  ledge(l-.09,r+.09,-.78,.34,.53,'#986e46');
  // Slatted shutters are stacked above the loading height.
  for(let k=0;k<2+(key.length+i)%5;k++) {
    const y=h-.78-k*.113;
    panel(l,r,-.11,y,y+.096,k%2?'#634730':'#735638');
  }
  for(const x of [l,r])ledge(x-.04,x+.04,-.31,.49,h-.65,dark);
  const pitch=(r-l)/2;
  for(let k=0;k<2;k++) {
    const a=l+k*pitch+.055,b=a+pitch-.11;
    const count=1+(key.length+i+k)%3;
    for(let j=0;j<count;j++) {
      const y=.53+j*.47,z=-.64+j*.06;
      ledge(a,b,z,y,y+.47,'#8d5a2f');
      for(const d of [.035,.187,.34])panel(a,b,z-.01,y+d,y+d+.113,'#cda372');
      for(const x of [a,b-.07])panel(x,x+.07,z-.022,y,y+.47,'#ad804f');
    }
  }
  for(let k=0;k<5;k++) {
    const a=l+k*(r-l)/5,b=a+(r-l)/5, cloth=k%2?cream:tint;
    face(cloth,[a,h-.49,-1.36],[b,h-.49,-1.36],[b,h,-.24],[a,h,-.24]);
    panel(a,b,-1.36,h-.68,h-.49,cloth);
  }
  return true;
}

export function shopWindow(ctx,i,left,right) {
  const {key,shops,face,panel,ledge,light,index}=ctx;
  if(!light&&index===2&&market.has(key))return marketWindow(ctx,i,left,right);
  const trade=shopTrades.get(key);
  if(!trade||index%2===0||light)return false;
  const x=(left+right)/2, u=(right-left)*.41, y=.62;
  // Keep the glazing and angled cheeks within the shop reservation.
  const z=-.314, ceiling=shops-1.15;
  for(const s of [-1,1]) {
    const a=x+u*s,b=s===1?right:left;
    const p=[a,.5,z],q=[b,.5,-.06],r=[b,ceiling,-.06],t=[a,ceiling,z];
    if(s===1)face('#52605b',p,q,r,t);else face('#52605b',q,p,t,r);
    ledge(a-.032,a+.032,z-.03,.49,ceiling,dark);
  }
  ledge(x-u-.06,x+u+.06,z-.04,.4,.62,dark);
  panel(x-u,x+u,z,.62,ceiling,'#b3c3c3',1);
  panel(x-u,x+u,z-.012,ceiling-.18,ceiling-.13,gold);
  // The display is silhouetted against a dark back, behind two reflected lights.
  const glass=z-.022;
  if(trade==='music') {
    panel(x-u*.86,x+u*.86,glass,y,y+1.23,'#512d23');
    panel(x-u*.72,x+u*.72,glass-.012,y+.84,y+1.15,'#80523c');
    ledge(x-u*.88,x+u*.88,glass-.048,y+.68,y+.76,cream);
    for(let j=-6;j<=6;j++) {
      const a=x+(j/8)*u;
      panel(a-.026,a+.026,glass-.06,y+.715,y+.765,iron);
    }
    panel(x-.15,x+.15,glass-.03,y+.86,y+1.1,cream);
  } else if(trade==='clock') {
    panel(x-.36,x+.36,glass,y,y+1.34,dark);
    panel(x-.29,x+.29,glass-.015,y+.72,y+1.29,cream);
    panel(x-.024,x+.024,glass-.03,y+.95,y+1.2,iron);
    panel(x,x+.18,glass-.03,y+.97,y+1.02,iron);
    panel(x-.017,x+.017,glass-.015,y+.16,y+.69,gold);
  } else {
    const n=trade==='books'?8:trade==='cloth'?4:5;
    const pitch=1.8*u/n;
    for(let j=0;j<n;j++) {
      const a=x-.9*u+j*pitch, b=a+pitch*.86, color=goods[(i+j)%goods.length];
      if(trade==='cloth') {
        const h=y+.87+((i+j)%3)*.18;
        face(color,[a,y,glass],[b,y,glass],[b+.09,h,glass],[a+.09,h,glass]);
        panel(a+.06,b+.035,glass-.01,y+.39,y+.46,cream);
      } else if(trade==='books') {
        for(const off of [0,.51]) {
          const h=y+off+.28+((i+j)%3)*.07;
          panel(a,b,glass,y+off,h,color);
          panel(a,b,glass-.013,h-.14,h-.105,gold);
        }
      } else {
        const m=(a+b)/2;
        panel(a,b,glass,y,y+.42,'#2c402c');
        panel(m-.04,m+.04,glass,y+.42,y+.62,'#333d24');
        panel(a,b,glass-.013,y+.08,y+.24,cream);
      }
    }
    if(trade==='books')panel(x-u,x+u,glass,y+.45,y+.51,dark);
  }
  panel(x-.023,x+.023,-.415,.61,ceiling,iron);
  return true;
}
