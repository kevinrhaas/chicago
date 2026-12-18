// SPDX-License-Identifier: GPL-3.0-or-later
// July 1893 south of Congress. Rand McNally view 89 and the adjoining
// keys guide the Twelfth Street rooflines. See downtown/SOUTH-ADDRESSES.md.
// Missing side elevations and residential infill remain reconstructions.
import {createFrontTiles} from './downtown-fronts-1893.js';
import {lettering} from './fair-signs-1893.js';
import {havenSchool} from './haven-school-1893.js';

const brick=['#95533e','#a86146','#874931','#a67957','#954a32'];
const stone=['#ba9e83','#bcaa91','#ad9988','#b69972','#998571'];
const terra='#b77852', trim='#d7c2a7', slate='#525258', iron='#363639', wood='#61422e';
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

// Positive x follows the street front. Positive z goes into the lot.
// Share the corner positions even on the skewed streets near Congress.
function frame(pts,i,vertex) {
  const a=pts[i],b=pts[(i+1)%4],c=pts[(i+2)%4],d=pts[(i+3)%4];
  const w=length(a,b),depth=(length(a,d)+length(b,c))/2;
  const plan=(x,z)=>mix(mix(a,b,x/w),mix(d,c,x/w),z/depth);
  function point([x,y,z],tint,u,v) {
    vertex(plan(x,z),y,tint,u,v);
  }
  function face(tint,p,q,r,s) {
    point(p,tint);point(q,tint);point(r,tint);
    if(s) {point(p,tint);point(r,tint);point(s,tint);}
  }
  function panel(x,r,b,t,z,tint,slot) {
    if(slot===undefined) return face(tint,[x,b,z],[r,b,z],[r,t,z],[x,t,z]);
    const u=(64*slot+1)/256,v=(64*slot+63)/256;
    point([x,b,z],tint,u,0);point([r,b,z],tint,v,0);point([r,t,z],tint,v,1);
    point([x,b,z],tint,u,0);point([r,t,z],tint,v,1);point([x,t,z],tint,u,1);
  }
  // Open back for a projecting band or bay. Enclose a freestanding shaft.
  function box(l,r,b,t,z,end,tint,closed=false) {
    panel(l,r,b,t,z,tint);
    face(tint,[l,b,end],[l,b,z],[l,t,z],[l,t,end]);
    face(tint,[r,b,z],[r,b,end],[r,t,end],[r,t,z]);
    face(tint,[l,t,z],[r,t,z],[r,t,end],[l,t,end]);
    if(b>0)face(tint,[l,b,end],[r,b,end],[r,b,z],[l,b,z]);
    if(closed)panel(r,l,b,t,end,tint);
  }
  function arch(x,r,b,t,z,tint) {
    const y=t-r, n=10;
    panel(x-r,x+r,b,y,z,tint);
    for(let j=0;j<n;j++) {
      const at=(k,d,h)=>[x-d*Math.cos(k*Math.PI/n),y+d*Math.sin(k*Math.PI/n),h];
      face(tint,[x,y,z],at(j+1,r,z),at(j,r,z));
      face(trim,at(j,r,z),at(j+1,r,z),at(j+1,r+.15,z-.12),at(j,r+.15,z-.12));
    }
  }
  function dial(x,y,r,z) {
    for(let j=0;j<24;j++) {
      const at=(k,d)=>[x+d*Math.cos(k*Math.PI/12),y+d*Math.sin(k*Math.PI/12),z];
      face(trim,[x,y,z],at(j,r),at(j+1,r));
      face(iron,at(j,r),at(j,r+.115),at(j+1,r+.115),at(j+1,r));
    }
    for(let i=0;i<12;i++) {
      const at=(d,u)=>[x+d*Math.sin(i*Math.PI/6)+u*Math.cos(i*Math.PI/6),
        y+d*Math.cos(i*Math.PI/6)-u*Math.sin(i*Math.PI/6),z-.018];
      face(iron,at(.76*r,-.055),at(.76*r,.055),at(.94*r,.055),at(.94*r,-.055));
    }
    panel(x-.052,x+.052,y-.1,y+r*.72,z-.04,iron);
    panel(x-r*.54,x,y-.055,y+.055,z-.04,iron);
  }
  return {w,depth,face,panel,box,arch,dial,plan};
}

function signBand({w,face,panel},text,y,z) {
  const size=Math.min(w-.55,text.length*.52+1);
  panel((w-size)/2,(w+size)/2,y,y+.71,z,wood);
  lettering(face,text,w/2,y+.11,z-.024,size-.48,.49,'#f0d698','roman');
}

// The stored height is the eave. Steep roofs break the run of flat
// commercial parapets. Rear chimney positions are inferred.
function roof(f,h,style,tint,church) {
  const {w,depth:d,face,panel,box}=f;
  const gable=church||style==='gable';
  const rise=church?Math.min(w*.47,12):Math.min(w*.28,3.85);
  const z=gable?0:Math.min(d*.32,rise*1.15);
  const t=h+rise;
  if(style==='mansard'&&!church) {
    const a=Math.min(rise*.48,w/4,d/4);
    face(slate,[0,h,0],[w,h,0],[w-a,t,a],[a,t,a]);
    face(slate,[w,h,0],[w,h,d],[w-a,t,d-a],[w-a,t,a]);
    face(slate,[w,h,d],[0,h,d],[a,t,d-a],[w-a,t,d-a]);
    face(slate,[0,h,d],[0,h,0],[a,t,a],[a,t,d-a]);
    face(iron,[a,t,a],[w-a,t,a],[w-a,t,d-a],[a,t,d-a]);
    const count=Math.max(2,Math.floor(w/3.8));
    for(let i=0;i<count;i++) {
      const x=(i+.5)*w/count;
      box(x-.59,x+.59,h,h+rise*.72,.05,a,stone[0]);
      panel(x-.43,x+.43,h+rise*.16,h+rise*.65,.03,trim,0);
      box(x-.68,x+.68,h+rise*.71,h+rise*.76,-.07,a,iron);
    }
  } else if(gable||style==='hip') {
    const front=[w/2,t,z],rear=[w/2,t,d-z];
    face(gable?tint:slate,[0,h,0],[w,h,0],front);
    face(gable?tint:slate,[w,h,d],[0,h,d],rear);
    face(slate,[w,h,0],[w,h,d],rear,front);
    face(slate,[0,h,d],[0,h,0],front,rear);
    if(gable&&!church) {
      panel(w/2-.54,w/2+.54,h+rise*.18,h+rise*.62,-.05,stone[0]);
      panel(w/2-.44,w/2+.44,h+rise*.21,h+rise*.59,-.09,trim,0);
    }
  } else {
    face(slate,[0,h,0],[w,h,0],[w,h,d],[0,h,d]);
    return h;
  }
  if(!church) {
    const x=w*.72;
    box(x-.33,x+.33,h-.2,t+.35,d*.7,d*.7+.73,brick[2],true);
    box(x-.40,x+.40,t+.33,t+.52,d*.7-.07,d*.7+.8,terra,true);
  }
  return church?t:t+.52;
}

function stoop({box},x,r,b,light) {
  for(let i=0;i<4;i++)box(x-r,x+r,b,i*.16+.16,-1.44+i*.25,-1.19+i*.25,stone[1],true);
  box(x-r,x+r,b,.64,-.44,0,stone[1]);
  for(const u of [x-r,x+r]) {
    box(u-.065,u+.065,b,2.94,-.52,-.39,trim,true);
    if(!light)box(u-.11,u+.11,b,.93,-.56,-.33,wood,true);
  }
  box(x-r-.13,x+r+.13,2.9,3.11,-.88,0,wood);
}

// Atlas section 14 shows mirrored projecting bays on 6 and 4 Sixteenth.
// The angle is drawn in plan. The storey divisions and sash are inferred.
// On section 15 the bow at 1706 Indiana faces east at the north corner.
// At 1822 a three-sided bay projects south through the side garden instead.
function bayPlan(record,w,edge=0) {
  if(record.id===westBow&&edge===1) {
    return Array.from({length:7},(_,j)=>{
      const a=Math.PI*j/6;
      return [w-2.23-1.83*Math.cos(a),-1.83*Math.sin(a)];
    });
  }
  if(edge!==0)return null;
  if(record.id==='south_1893_indiana_west_1822')
    return [[w*.27,0],[w*.37,-1.36],[w*.56,-1.36],[w*.65,0]];
  const fraction=record.id==='south_1893_sixteenth_6'?1/3:record.id==='south_1893_sixteenth_4'?2/3:0;
  if(!fraction)return null;
  const c=w*fraction;
  return [[c-1.96,0],[c-.98,-1.3],[c+.98,-1.3],[c+1.96,0]];
}

function projectingBay({face,panel},record,base,tint,light,points) {
  const h=record.height_m,step=h/record.stories;
  const lid=points.map(([x,z])=>[x,h,z]);
  for(let i=2;i<lid.length;i++)face(slate,lid[0],lid[i-1],lid[i]);
  for(let j=0;j<points.length-1;j++) {
    const [l,z]=points[j],[r,t]=points[j+1];
    function strip(color,low,high,inset,offset) {
      const at=(x,y)=>[l+x*(r-l),y,z+x*(t-z)-offset];
      face(color,at(inset,low),at(1-inset,low),at(1-inset,high),at(inset,high));
    }
    strip(tint,base,h,0,0);
    strip(trim,h-.34,h,0,.05);
    for(let i=0;i<record.stories;i++) {
      const low=i*step+.94,high=i*step+2.98;
      if(z===t)panel(l+.16,r-.16,low,high,z-.04,'#95a2a1',0);
      else {
        strip(iron,low,high,.13,.03);
        if(!light)strip(trim,low+.9,low+.99,.13,.06);
      }
      if(!light)strip(trim,low-.13,low,.04,.09);
    }
  }
}

const frontageVariant=record=>Math.abs(Math.round(record.e*5+record.n*3))%5;
const houseBays=width=>Math.max(3,Math.round(width/2.64));
const westBow='south_1893_indiana_west_1706';

// The garden walks and the eastern stoops must use the same door: the
// bow at 1706 takes the north end, so the door goes at the south end.
function houseDoorIndex(record,count) {
  if(record.id===westBow||record.id==='south_1893_sixteenth_4')return 0;
  if(record.id==='south_1893_sixteenth_6')return count-1;
  return frontageVariant(record)%2 ? 0 : count-1;
}

export function indianaDoor(record) {
  const i=record.faces[0],p=record.pts[i],q=record.pts[(i+1)%4];
  if(record.kind==='flats')return mix(p,q,.5);
  const count=houseBays(length(p,q));
  return mix(p,q,(houseDoorIndex(record,count)+.5)/count);
}

function streetWall(f,record,isFront,light,tint,base,variant) {
  const {w,panel,box,face,arch}=f;
  const {stories,kind,height_m:h,sign}=record;
  const house=kind==='house',school=kind==='school',hotel=kind==='hotel';
  const store=!house&&!school;
  const kimball=record.id==='south_1893_kimball'&&isFront;
  const count=kimball?5:house?houseBays(w):Math.max(3,Math.round(w/(school?2.77:kind==='industry'?4.6:3.17)));
  const bow=record.id===westBow;
  const projection=bayPlan(record,w,record.faces[0]);
  const span=w/count;
  const door=house?houseDoorIndex(record,count):Math.floor(count/2);
  if(projection)projectingBay(f,record,base,tint,light,projection);
  const sill=house?.64:.09;
  const first=Math.min(h-.18,h/stories*(house?1.04:1.18));
  const step=(h-first)/Math.max(stories-1,1);
  const ledge=(l,r,b,t,z,color)=>light?panel(l,r,b,t,-.08,color):box(l,r,b,t,z,0,color);
  ledge(.02,w-.02,base,house?.6:.33,-.105,stone[2]);
  ledge(.02,w-.02,h-.32,h,-.28,trim);
  if(stories>1)ledge(.02,w-.02,first-.17,first-.04,-.23,school?terra:trim);
  if(!light) {
    ledge(.04,w-.04,h-.54,h-.41,-.18,terra);
    for(let j=1;j<count;j++)panel(j*span-.16,j*span+.16,h-.78,h-.32,-.10,trim);
    if((hotel||school)&&stories>3)ledge(.04,w-.04,h-step-.1,h-step+.11,-.17,stone[0]);
  }
  for(let j=0;j<count;j++) {
    const x=(j+.5)*span;
    const entry=j===door&&isFront;
    if(projection&&!entry&&(!bow||x+span/2>projection[0][0]))continue;
    const endBay=kimball&&(j===0||j===count-1);
    const houseBay=house&&!entry&&j===(door===0?count-2:1)&&variant!==0;
    const hotelBay=hotel&&(j===1||j===count-2)&&count>=5;
    const bay=endBay||houseBay||hotelBay;
    const r=span*(entry?.306:store?.41:.233);
    const low=entry?sill:house?1.03:school?.92:.47;
    const top=house?Math.min(first-.39,2.91):first-(sign&&isFront?1.05:.56);
    if(house&&entry)stoop(f,x,r,base,light);
    if(!house&&entry&&!kimball)box(x-r-.2,x+r+.2,top-.16,top,-1.2,0,wood);
    if(kimball&&!endBay) {
      arch(x,r,low,top,-.05,iron);
      panel(x-r,x+r,low,top-r,-.08,stone[0],entry?2:1);
    }
    else panel(x-r,x+r,low,top,-.055,entry?'#af8b6d':'#9badb1',entry?2:store?1:0);
    if(!light) {
      if(!entry)ledge(x-r-.09,x+r+.09,low-.12,low,-.18,trim);
      if(store&&j)ledge(j*span-.16,j*span+.16,.33,first-.18,-.15,stone[1]);
      if(store&&j&&stories>2&&(variant===2||kimball||hotel)&&j%2) {
        ledge(j*span-.105,j*span+.105,first,h-.32,-.14,kimball?terra:stone[2]);
      }
      if(store&&!entry&&!kimball&&kind!=='industry'&&(variant+j)%3===0) {
        face('#6e5d43',[x-r,top-.36,-1.11],[x+r,top-.36,-1.11],[x+r,top,-.08],[x-r,top,-.08]);
        panel(x-r,x+r,top-.52,top-.36,-1.11,trim);
      }
    }
    if(stories<2)continue;
    // A projecting bay includes its cheeks, head and underside.
    const z=bay?-.59:-.06;
    if(bay)box(x-span*.355,x+span*.355,first,h-.39,z+.045,0,endBay?terra:tint);
    for(let k=1;k<stories;k++) {
      const bottom=first+(k-1)*step;
      const b=bottom+.18*step,t=bottom+.80*step;
      const u=span*(endBay?.30:kimball?.46:kind==='industry'?.36:bay?.274:.225);
      const glass=(j+k+variant)%4===1?'#bea88f':'#8fa5aa';
      if(endBay&&k===stories-1) {
        arch(x,u,b,t,z,iron);
        panel(x-u,x+u,b,t-u,z-.01,glass,0);
      } else if(kimball||hotelBay) {
        const panes=kimball?3:2;
        for(let i=0;i<panes;i++)panel(x-u+i*2*u/panes,x-u+(i+1)*2*u/panes,b,t,z,glass,kimball?1:0);
      } else panel(x-u,x+u,b,t,z,glass,0);
      if(!light) {
        panel(x-u-.07,x+u+.07,b-.1,b,z-.03,trim);
        if(!endBay||k<stories-1)panel(x-u-.12,x+u+.12,t,t+.16,z-.04,school?terra:trim);
      }
    }
  }
  if(sign&&isFront)signBand(f,sign,first-.98,-.25);
}

// The gable and narrow twin spires at St Mary's continue the known
// Plymouth composition. Omit the former congregation's inscription.
function churchWall(f,record,front,base,tint) {
  const {w,arch,panel,box,face}=f;
  const h=record.height_m, twin=record.id==='south_1893_st_marys';
  const bays=twin?6:Math.max(4,Math.round(w/4.5));
  if(!front) {
    for(let j=0;j<bays;j++) {
      const x=(j+.5)*w/bays,r=Math.min(.83,w/bays*.22);
      arch(x,r,h*.32,h*.85,-.055,iron);
      arch(x,r*.84,h*.085,h*.22,-.055,wood);
      if(j)box(x-w/bays-.13,x-w/bays+.13,base,h*.84,-.3,0,tint);
    }
    return;
  }
  const w2=w/2,r=Math.min(1.7,w*.084);
  const spire=twin?30.8:h+Math.min(14,w*.56);
  for(let j=0;j<3;j++)box(w2-r-.4,w2+r+.4,base,.17*(j+1),-1.26+j*.28,-.98+j*.28,stone[0],true);
  box(w2-r-.4,w2+r+.4,base,h*.36,-.42,0,tint);
  arch(w2,r,.51,h*.35,-.45,wood);
  panel(w2-r,w2+r,.51,h*.35-r,-.47,terra,2);
  for(const i of [-1.5,-.5,.5,1.5]) {
    const x=w2+i*w*.097;
    arch(x,w*.021,h*.44,h*.91,-.07,iron);
    panel(x-.033,x+.033,h*.44,h*.87,-.10,stone[1]);
  }
  // Circular light in the west gable, stepped stone jambs and belfry.
  const rise=Math.min(w*.47,12);
  for(const side of [-1,1]) {
    const edge=w2+side*w*.477;
    box(edge-.24,edge+.24,base,h,-.31,0,tint);
    box(edge-.32,edge+.32,h-.24,h+.05,-.39,0,trim);
    const start=side===1?w2:0,end=start+w2;
    const y1=side===1?h+rise:h,y2=side===1?h:h+rise;
    face(trim,[start,y1-.28,-.09],[end,y2-.28,-.09],[end,y2,-.09],[start,y1,-.09]);
  }
  const at=(j,r)=>[w2+r*Math.cos(j*Math.PI/10),h+.27*rise+r*Math.sin(j*Math.PI/10),-.08];
  for(let j=0;j<20;j++) {
    face(iron,[w2,h+.27*rise,-.08],at(j,r*.65),at(j+1,r*.65));
    face(trim,at(j,r*.65),at(j,r*.81),at(j+1,r*.81),at(j+1,r*.65));
  }
  for(const side of twin?[-1,1]:[-1]) {
    const x=w2+side*w*(twin?.256:.346),u=w*(twin?.041:.088);
    const z=u*2-.64, y=h+rise*.26, t=y+(spire-y)*.44;
    box(x-u,x+u,base,y,-.64,z,tint,true);
    box(x-u-.15,x+u+.15,y-.32,y,-.76,z+.1,trim,true);
    box(x-u*.86,x+u*.86,y,t,-.5,z-.14,stone[1],true);
    arch(x,u*.41,y+.44,t-.3,-.55,iron);
    arch(x,u*.27,h*.41,h*.68,-.68,wood);
    const tip=[x,spire,(z-.64)/2];
    const square=[[x-u,t,-.62],[x+u,t,-.62],[x+u,t,z],[x-u,t,z]];
    face(iron,...square.slice().reverse());
    for(let j=0;j<4;j++)face(slate,square[j],square[(j+1)%4],tip);
    if(twin)arch(w2+side*w*.392,.75,.18,h*.246,-.06,wood);
  }
  return spire;
}

// Rand McNally, pp. 88–90. The clock dial is on the north corner above
// the two round-headed end bays. The guide gives 115 ft and 140 ft.
function carriageClock({w,box,dial},side,h) {
  const t=140*.3048;
  const s=Math.min(5.8,w*.245),x=w-s-.18;
  box(x,w-.18,h-.02,t-.22,-.09,s,brick[0],true);
  box(x-.09,w-.09,t-.47,t,-.19,s+.1,trim,true);
  dial(x+s/2,(t+h)/2,s*.338,-.12);
  side.dial(s/2,(t+h)/2,s*.338,.15);
  return t;
}

// Wabash entertainment halls. Retain the ticket frontage under the
// lantern and drum and reserve the full mapped site in the walking map.
function panorama(f,h,light) {
  const {w,depth,face}=f;
  const r=Math.min(w,depth)*.486,n=light?16:32;
  const at=(i,y,k)=>[w/2+r*k*Math.cos(i*2*Math.PI/n),y,depth/2+r*k*Math.sin(i*2*Math.PI/n)];
  for(let j=0;j<n;j++) {
    const ring=(bottom,top,a,b,color)=>face(color,at(j,bottom,a),at(j+1,bottom,a),at(j+1,top,b),at(j,top,b));
    ring(4,h*.74,1,1,j%2?brick[0]:brick[2]);
    ring(h*.74,h*.74,1,1.02,stone[4]);
    ring(h*.74,h*.76,1.02,1.02,trim);
    ring(h*.76,h*.93,1.02,.23,slate);
    ring(h*.93,h*.989,.23,.23,j%2?'#7f9398':trim);
    face(iron,at(j,h*.989,.23),at(j+1,h*.989,.23),[w/2,h,depth/2]);
  }
}

function ticketFront({w,box,panel},base) {
  const c=w/2;
  box(.06,w-.06,3.74,4,-.32,0,trim);
  box(.06,w-.06,base,.37,-.12,0,stone[2]);
  box(c-5.6,c+5.6,2.91,3.04,-.82,0,wood);
  for(const side of [-1,1]) {
    const x=c+side*3.84;
    panel(x-.77,x+.77,1.09,2.38,-.11,stone[2],0);
    box(x-.94,x+.94,.94,1.09,-.36,0,stone[0]);
    for(const d of [2.48,5.18,c-.44]) {
      const y=c+side*d;
      box(y-.18,y+.18,base,3.74,-.31,0,terra);
      box(y-.29,y+.29,3.53,3.74,-.4,0,trim);
    }
    for(let d=8.2;d<c-1.4;d+=4.2) {
      const y=c+side*d;
      panel(y-.71,y+.71,.83,2.71,-.05,stone[2],0);
      box(y-.81,y+.81,.7,.83,-.25,0,stone[0]);
    }
  }
}

function libbyWall({w,box,arch},base) {
  const count=Math.round(w/1.48);
  box(.02,w-.02,base,5.5,-.92,0,stone[2]);
  for(let j=0;j<count;j++) {
    const x=(j+.5)*w/count;
    box(x-.36,x+.36,5.5,6.27,-.92,-.25,stone[2],true);
  }
  for(const x of [w*.14,w*.86])box(x-.88,x+.88,base,7.3,-1.12,.14,stone[4],true);
  arch(w/2,Math.min(1.84,w*.156),.08,4.75,-1.02,iron);
}

// Private alley north of Sixteenth. Keep a carriage opening in each bay
// and use the recorded storey count to decide whether it has a loft.
function alleyFront({w,panel,box},record,light) {
  const count=Math.max(1,Math.round(w/6.9));
  for(let i=0;i<count;i++) {
    const c=w*(i+.5)/count;
    box(c-1.8,c+1.8,3.05,3.27,-.28,0,trim);
    panel(c-1.64,c+1.64,0,3.05,-.04,wood);
    for(const sign of [-1,1]) {
      const x=c+sign*1.7;
      box(x-.08,x+.08,0,3.05,-.17,0,trim);
      if(record.stories===2) {
        const u=c+sign*1.23;
        panel(u-.46,u+.46,4.53,6.55,-.075,'#a19077',0);
      }
      if(!light)for(const y of [.34,2.63])
        panel(x-.87*sign-.42,x-.87*sign+.42,y,y+.10,-.09,iron);
    }
    if(!light)for(let j=-4;j<=4;j++)
      panel(c+j*.32-.016,c+j*.32+.016,0,3.05,-.067,'#392d24');
  }
}

// The two hip roofs, glazed ridges and tall stack near Fourteenth in
// Rand McNally view 89. The station key on page 90 describes the walls.
function pumpingRoofs({w,depth,face,box,panel},h,light) {
  const pitch=depth/2, l=6.1, r=w-l;
  for(const z of [pitch/2,1.5*pitch]) {
    const a=z-pitch/2,b=z+pitch/2, y=h+4.35;
    face(slate,[0,h,a],[w,h,a],[r,y,z-1.24],[l,y,z-1.24]);
    face(slate,[w,h,a],[w,h,b],[r,y,z+1.24],[r,y,z-1.24]);
    face(slate,[w,h,b],[0,h,b],[l,y,z+1.24],[r,y,z+1.24]);
    face(slate,[0,h,b],[0,h,a],[l,y,z-1.24],[l,y,z+1.24]);
    box(l,r,y,y+1.45,z-1.24,z+1.24,wood,true);
    for(let j=0;j<23;j++) {
      const x=l+(r-l)*(j+.5)/23;
      panel(x-.49,x+.49,y+.2,y+1.34,z-1.26,iron);
      panel(x+.49,x-.49,y+.2,y+1.34,z+1.26,iron);
      if(!light)box(x-.12,x+.12,y+1.13,y+1.47,z-1.49,z-1.23,trim);
    }
    box(l-.23,r+.23,y+1.44,y+1.74,z-1.55,z+1.55,iron,true);
  }
  const chimney=h+21, x=w*.14, z=pitch*.89;
  box(x-1.22,x+1.22,h-.12,chimney,z-1.22,z+1.22,brick[0],true);
  for(const dh of [0,1.38])box(x-1.39,x+1.39,chimney-dh-.45,chimney-dh,z-1.39,z+1.39,terra,true);
  return chimney;
}

function pumpingWall({w,box,arch,panel},h,light) {
  const bays=Math.round(w/3.85);
  box(0,w,.03,.86,-.13,0,stone[2]);
  box(0,w,5.83,6.11,-.23,0,trim);
  box(0,w,h-.44,h,-.37,0,stone[0]);
  for(let i=0;i<bays;i++) {
    const x=(i+.5)*w/bays;
    for(const bottom of [1.05,6.61]) {
      arch(x,1.08,bottom,bottom+3.86,-.052,iron);
      panel(x-.89,x+.89,bottom+.06,bottom+2.79,-.08,'#7f8d89',0);
      if(!light) {
        box(x-1.22,x+1.22,bottom-.16,bottom,-.22,0,trim);
        box(x-.055,x+.055,bottom,bottom+3.84,-.105,0,stone[4]);
      }
    }
    if(i&&!light)box(x-w/bays/2-.23,x-w/bays/2+.23,.86,h-.44,-.14,0,brick[0]);
  }
}

// Paired ward windows on the exposed walls. The narrower main entrance
// and ashlar trim are estimates for the replacement hospital of 1885.
function hospitalWall(f,record,entry,light) {
  const {w,panel,box,arch}=f, h=record.height_m, step=h/record.stories;
  const bays=entry?11:Math.max(3,Math.round(w/4.25));
  const span=w/bays;
  box(.04,w-.04,.02,.76,-.14,0,stone[1]);
  box(.04,w-.04,h-.45,h,-.4,0,trim);
  for(let i=0;i<bays;i++) {
    const x=(i+.5)*span;
    if(i)box(x-span/2-.19,x-span/2+.19,.76,h-.45,-.19,0,brick[0]);
    for(let j=0;j<record.stories;j++) {
      if(entry&&i===5&&j<2)continue;
      const t=j*step+.98;
      for(const s of [-1,1]) {
        const c=x+s*span*.175,u=span*.132;
        if(j===record.stories-1)arch(c,u,t,t+1.96+u,-.04,iron);
        panel(c-u,c+u,t,t+1.96,-.072,'#97a2a3',0);
        if(!light)box(c-u-.05,c+u+.05,t+1.98,t+2.11,-.13,0,terra);
      }
      if(!light)box(x-span*.35,x+span*.35,t-.13,t,-.27,0,stone[3]);
    }
  }
  if(!entry)return;
  const x=w/2;
  box(x-2.58,x+2.58,0,7.32,-.52,0,brick[0]);
  arch(x,1.55,.05,4.74,-.59,iron);
  for(const s of [-1,1]) {
    const u=x+1.94*s;
    box(u-.25,u+.25,.04,4.03,-.97,-.52,stone[2]);
    box(u-.37,u+.37,3.87,4.12,-1.1,-.52,trim);
    const c=x+s*.63;
    panel(c-.6,c+.6,.11,3,-.69,'#795537',2);
  }
  box(x-2.71,x+2.71,5.02,5.24,-1.32,-.52,trim);
  box(x-2.71,x+2.71,6.63,6.85,-.78,-.52,trim);
  lettering(f.face,'ST LUKES HOSPITAL',x,5.68,-.56,4.65,.5,trim,'roman');
}

// Main 638 in the 1892 directory. Infer wagon doors and paired sash
// from the paper trade, leaving the occupant and signage open for July.
function paperFront({w,panel,box,arch},h,light) {
  const span=w/5;
  for(let i=0;i<5;i++) {
    const x=(i+.5)*span;
    if(i)box(x-span/2-.19,x-span/2+.19,0,h-.42,-.14,0,brick[2]);
    if(i===2) {
      arch(x,.99,.04,3.65,-.09,iron);
      panel(x-.9,x+.9,.06,2.68,-.12,wood,2);
    } else {
      box(x-1.5,x+1.5,3.41,3.71,-.37,0,stone[4]);
      for(const s of [-1,1]) {
        const c=x+s*.655;
        panel(c-.637,c+.637,.12,3.43,-.085,wood);
        if(!light)for(const y of [.52,2.98])panel(c-.56,c+.56,y,y+.08,-.108,iron);
      }
    }
    for(let k=1;k<4;k++) {
      const y=h*k/4+.91;
      for(const s of [-1,1]) {
        const c=x+s*.61;
        panel(c-.51,c+.51,y,y+1.95,-.06,'#8f9796',0);
      }
      if(!light)box(x-1.22,x+1.22,y-.13,y,-.21,0,stone[3]);
    }
  }
  box(.04,w-.04,h-.48,h,-.25,0,terra);
  box(w*.42,w*.58,h-.49,h,-.84,-.25,wood);
  if(!light)box(w*.49,w*.51,h-1.04,h-.48,-.73,-.65,iron,true);
}

function worksWall({w,panel,box,arch},h,ice,light) {
  const bays=Math.round(w/(ice?11:5.4)), span=w/bays;
  if(ice&&!light)for(let x=.23;x<w;x+=.46)panel(x-.018,x+.018,.1,h-.26,-.025,stone[4]);
  for(let i=0;i<bays;i++) {
    const c=(i+.5)*span;
    const door=ice||i%4===1;
    if(!ice)arch(c,1.78,door?.09:1.32,5.99,-.07,iron);
    if(door) {
      box(c-2,c+2,4.28,4.49,-.47,0,wood);
      for(const side of [-1,1]) {
        const x=c+side*.83;
        panel(x-.81,x+.81,.09,4.28,-.095,ice?wood:'#535c51');
        for(const y of [.56,3.82])panel(x-.76,x+.76,y,y+.115,-.13,iron);
      }
    } else {
      for(const s of [-1,1])panel(c+.74*s-.68,c+.74*s+.68,1.39,4.21,-.1,'#82969b',0);
    }
    if(ice)box(c-.61,c+.61,h-1.78,h-1.07,-.13,0,iron);
    else if(i)box(c-span/2-.29,c-span/2+.29,.06,h,-.25,0,brick[0]);
  }
  box(.01,w-.01,h-.43,h,-.31,0,ice?wood:stone[3]);
}

// Carleton Flats. The survey establishes the five storeys and the
// Eighteenth Street frontage. The bays, sash, stone entrance and name
// panel are reconstructed. Keep glazing on the two exposed returns.
function carleton(f,h,front,light) {
  const {w,panel,box,arch}=f;
  const count=front?7:Math.floor(w/3.2);
  const pitch=w/count;
  const step=h/5;
  box(.01,w-.01,.04,.65,-.13,0,stone[2]);
  box(.01,w-.01,h-.55,h,-.38,0,stone[1]);
  for(const k of [1,4])box(.03,w-.03,k*step-.23,k*step,-.17,0,trim);
  for(let i=0;i<count;i++) {
    const x=(i+.5)*pitch;
    const entry=front&&i===3;
    const bay=front&&(i===1||i===5);
    if(entry) {
      arch(x,1.25,.04,3.35,-.24,iron);
      panel(x-.91,x+.91,.05,2.63,-.29,wood,2);
      for(const side of [-1,1]) {
        const u=x+side*1.28;
        box(u-.19,u+.19,.01,2.03,-.39,0,stone[2]);
        box(u-.25,u+.25,1.93,2.08,-.44,0,trim);
      }
      signBand(f,'CARLETON',3.2,-.31);
    }
    if(bay)box(x-1.27,x+1.27,.08,step*4,-.78,0,brick[2]);
    for(let k=entry?1:0;k<5;k++) {
      const z=bay&&k<4?-.84:-.08;
      const base=step*k+.76,top=step*(k+1)-.61;
      if(k===4&&front)arch(x,.89,base,top,z+.02,iron);
      const sashTop=top-(k===4&&front?.76:0);
      for(const side of [-1,1]) {
        const u=x+.434*side;
        panel(u-.38,u+.38,base,sashTop,z,'#93a2aa',0);
        if(!light)panel(u-.38,u+.38,base+.92,base+1.01,z-.03,trim);
      }
      box(x-1,x+1,base-.13,base,z-.15,z+.06,stone[0]);
      if(k<4&&!light)box(x-.96,x+.96,top,top+.13,z-.12,z+.06,trim);
    }
    if(!light&&front)for(const dx of [-.85,0,.85])
      box(x+dx-.09,x+dx+.09,h-.82,h-.55,-.31,0,terra);
  }
}

function draw(record,base,light,vertex) {
  const {pts,faces,id,kind,style,height_m:h}=record;
  const key=id.slice('south_1893_'.length);
  const primary=faces.find(i=>i%2)??faces[0];
  const front=frame(pts,primary,vertex);
  const variant=frontageVariant(record);
  const church=kind==='church',drum=key.startsWith('panorama_');
  const tint={
    indiana_pumps:brick[0],indiana_luke:brick[2],indiana_link:brick[2],indiana_ward:brick[2],
    manual_training:brick[0],kimball:brick[2],bordeaux:brick[1],martinette:'#663b2d',
    stamford:'#d1af89',imperial:'#b98a6b',grace_episcopal:stone[3],st_marys:stone[1],
    wabash_methodist:brick[0],libby_prison:brick[2],
  }[key]??(style==='frame'?'#d3ba95':(style==='stone'?stone:brick)[variant]);
  const wall=drum?4:h;
  let top=h;
  for(let i=0;i<4;i++) {
    const f=i===primary?front:frame(pts,i,vertex);
    const {w,panel,box}=f;
    panel(0,w,base,wall,0,key==='st_marys'&&!faces.includes(i)?brick[2]:tint);
    if(key==='indiana_west_carleton')carleton(f,h,i===primary,light);
    else if(key==='indiana_west_1822'&&i===0)
      projectingBay(f,record,base,tint,light,bayPlan(record,w,i));
    else if(key==='indiana_pumps')pumpingWall(f,h,light);
    else if(key==='indiana_paper'&&i===primary)paperFront(f,h,light);
    else if(kind==='hospital')hospitalWall(f,record,key==='indiana_luke'&&i===primary,light);
    else if((key==='indiana_shops'||key==='indiana_ice')&&i%2===1)worksWall(f,h,key==='indiana_ice',light);
    else if(church&&(faces.includes(i)||i%2!==primary%2)) {
      const spire=churchWall(f,record,i===primary,base,tint);
      if(spire)top=Math.max(top,spire);
    } else if(faces.includes(i)) {
      if(kind==='coach'||kind==='outbuilding')alleyFront(f,record,light);
      else if(drum||key==='brown_exhibit') {
        const u=Math.min(w*.14,2.1),y=drum?2.89:5.35;
        panel(w/2-u,w/2+u,.08,y,-.14,wood,2);
        if(record.sign&&i===primary)signBand(f,record.sign,y+.16,-.17);
        if(drum)ticketFront(f,base);
        else {
          box(.06,w-.06,h-.38,h,-.36,0,trim);
          for(let j=0;j<3;j++)f.arch((.24+.26*j)*w,w*.057,h*.52,h*.82,-.07,iron);
        }
      } else if(key==='libby_prison'&&i===primary) {
        for(let x=1.5;x<w-1;x+=3.2)for(let y=6.68;y<h-1.7;y+=3.3)
          panel(x-.66,x+.66,y,y+1.58,-.05,'#a48e6f',0);
        libbyWall(f,base);
        if(record.sign)signBand(f,record.sign,4.8,-1.07);
      } else streetWall(f,record,i===primary,light,tint,base,variant);
    } else if(key==='sixteenth_warehouse'||key==='indiana_paper') {
      const count=Math.round(w/3.45),pitch=w/count,step=h/record.stories;
      box(.04,w-.04,h-.34,h,-.22,0,terra);
      for(let j=0;j<count;j++) {
        const x=(j+.5)*pitch;
        if(!light&&j)box(x-pitch/2-.15,x-pitch/2+.15,base,h-.34,-.13,0,brick[2]);
        for(let k=0;k<record.stories;k++) {
          const y=k*step;
          panel(x-.83,x+.83,y+.87,y+step-.58,-.055,'#8d8c85',0);
          if(!light)box(x-.96,x+.96,y+.73,y+.87,-.21,0,stone[3]);
        }
      }
    } else if(!light&&i===(primary+2)%4&&!drum) {
      for(let x=2;x<w-1;x+=4.8)for(let y=1;y<h-2;y+=3.65)
        panel(x-.55,x+.55,y,y+1.52,-.044,'#887765',0);
    }
  }
  if(key==='indiana_pumps')top=pumpingRoofs(front,h,light);
  else if(drum) {
    const {w,depth:d,face}=front;
    face(slate,[0,4,0],[w,4,0],[w,4,d],[0,4,d]);
    panorama(front,h,light);
  } else {
    const profile=key==='indiana_ice'||key==='indiana_shops'?'hip':key==='manual_training'?'hip':key==='veterans'?'mansard':style==='frame'?'gable':style;
    top=Math.max(top,roof(front,h,profile,tint,church));
    if(key==='kimball')top=Math.max(top,carriageClock(front,frame(pts,(primary+1)%4,vertex),h));
  }
  return top;
}

export function createSouthFronts(fronts,ground,confidence,detail) {
  const decks=[];
  const result=createFrontTiles(fronts,ground,confidence,detail,'south',(record,base,light,vertex)=>{
    if(record.id!=='south_1893_haven_school')return draw(record,base,light,vertex);
    const walls=record.pts.map((_,i)=>frame(record.pts,i,vertex));
    const datum=Math.max(...record.pts.map(p=>ground(...p)));
    return havenSchool(walls,record,base,datum,light,decks);
  });
  result.decks.push(...decks);
  // Include the ground-floor projections in the walk boundary. Preserve
  // the four registered corners in the original source record for picking.
  for(const footprint of result.footprints) {
    const pts=footprint.pts;
    const edge=footprint.id===westBow?1:0;
    const bay=bayPlan(footprint,length(pts[edge],pts[edge+1]),edge);
    if(!bay)continue;
    const {plan}=frame(pts,edge);
    footprint.pts=[...pts.slice(0,edge+1),...bay.map(([x,z])=>plan(x,z)),...pts.slice(edge+1)];
  }
  return result;
}
