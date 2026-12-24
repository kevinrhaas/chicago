// SPDX-License-Identifier: GPL-3.0-or-later
import {lowerFloor, upperFloor} from './sky-service-1933.js';
// Lohr p. 173 describes outward-facing longitudinal seats on both decks.
// The groups and colours are illustrative. See SKY-SERVICE.md and VISITORS.md.
// Append the seated pose to the car once, in the shell's local metre frame.
export function skyPassengers(number,light,emit) {
  const linen=0xffefd3, dark=0x302320;
  // Widths and lengths are radii. Sweep oval sections up the body or
  // forward from the backrest for thighs and forearms.
  function passenger(x,side,upper,v) {
    const floor=upper?upperFloor:lowerFloor;
    const woman=v%2===1, suit=!woman && v%3!==0;
    const cloth=(woman ? [0x355079,0x9f5147,0x346661,0x7698b2] :
      [0xb4a17d,0x343951,0x827e71,0x484a50])[(v>>1)%4];
    const skin=[0xe3ac81,0xc98b64,0x935736,0xf2c8a1,0xdb9670,0xb87549,0xe5ab8d][v%7];
    const hair=[dark,0x714736,0x211a18,0x52321c,0x9b7247][v%5];
    const accent=v%3===0 ? 0x873630 : woman ? linen : 0x394659;
    const shirt=woman||suit ? cloth : v%4 ? linen : 0xbbd1db;
    const hat=v%5!==2, brim=v%4<2 ? 0xe6cda7 : woman ? cloth : 0x795d46;
    // T-4598: six-sided limbs and bodies on the phone too. Four made every rider a stack of
    // square posts, plain to see from the next seat.
    const count=light ? 6 : 8;
    let yaw=0, pivot=0;
    const vertex=([u,y,z],tint)=>{
      if(yaw) {
        const f=y-pivot;
        y=pivot+f*Math.cos(yaw)-u*Math.sin(yaw);
        u=u*Math.cos(yaw)+f*Math.sin(yaw);
      }
      emit(x+u*side,y*side,floor+z,tint);
    };
    function tri(a,b,c,tint) {
      vertex(a,tint);vertex(b,tint);vertex(c,tint);
    }
    function shape(tint,sections,forward=false,n=count) {
      let prev;
      for(const [a,b,h,r,d] of sections) {
        const ring=[];
        for(let j=0;j<n;j++) {
          const angle=(j+(n===4?.5:0))*2*Math.PI/n;
          const scale=n===4 ? 1.34 : 1;
          const u=a+r*scale*Math.cos(angle),offset=d*scale*Math.sin(angle);
          ring.push(forward ? [u,b,h-offset] : [u,b+offset,h]);
        }
        for(let j=0;prev&&j<n;j++) {
          const k=(j+1)%n;
          tri(prev[j],prev[k],ring[k],tint);
          tri(prev[j],ring[k],ring[j],tint);
        }
        if(!prev)for(let j=1;j<n-1;j++)tri(ring[0],ring[j+1],ring[j],tint);
        prev=ring;
      }
      for(let j=1;j<n-1;j++)tri(prev[0],prev[j],prev[j+1],tint);
    }
    // Keep the soles on the deck, hips on the 497.5 mm cushion and
    // shins just beyond its 600 mm front edge.
    const lean=.31+.021*(v%4), shoulder=woman ? .159 : .183;
    const neck=1.066+(woman ? 0 : .041)+.009*(v%3);
    shape(shirt,[[0,.29,.498,.15,.143],[0,.3,.738,.134,.111],
      [0,lean,neck-.127,shoulder,.132],[0,lean,neck-.06,shoulder,.104],
      [0,lean,neck,.063,.065]]);
    shape(skin,[[0,lean,neck-.05,.054,.053],[0,lean+.018,neck+.104,.049,.048]]);
    const bib=neck-.128;
    if(!woman) {
      tri([-.093,lean+.092,neck],[.093,lean+.092,neck],[0,lean+.149,bib-.081],linen);
      tri([-.028,lean+.122,neck-.023],[.028,lean+.122,neck-.023],[0,lean+.158,bib-.042],accent);
    } else {
      // A skirt over the lap falls well below both knees.
      shape(cloth,[[0,.715,.256,.16,.105],[0,.705,.57,.156,.114]]);
      shape(cloth,[[0,.24,.568,.15,.069],[0,.647,.561,.164,.094],[0,.813,.544,.14,.074]],true);
    }
    for(const s of [-1,1]) {
      const ankle=.72+.038*s*(v%2?1:-1), leg=s*(woman?.069:.101);
      shape(dark,[[leg,ankle+.056,0,.058,.125],[leg,ankle+.056,.049,.06,.135],
        [leg,ankle,.104,.05,.067]]);
      shape(woman?skin:cloth,[[leg,ankle,.074,.045,.055],[leg,.699,woman?.32:.565,.069,.084]]);
      if(!woman)shape(cloth,[[leg,.245,.577,.083,.079],[leg,.699,.55,.078,.091]],true);
      // Pale pointed collars above the jacket or dress.
      tri([s*.052,lean+.061,neck+.01],[s*.117,lean+.098,neck-.075],
        [s*.017,lean+.15,bib+(woman?.042:-.015)],linen);
      const elbow=s*(shoulder+.058), hand=s*(.058+.021*(v%3));
      shape(shirt,[[elbow,.422,.687,.056,.069],[elbow,.37,.82,.06,.076],
        [s*shoulder,lean,neck-.123,.072,.084],[s*shoulder,lean,neck-.057,.044,.055]]);
      shape(suit?cloth:skin,[[elbow,.4,.691,.055,.061],[hand+s*.025,.634,.69,.038,.03]],true);
      shape(skin,[[hand+s*.03,.607,.69,.034,.029],
        [hand,.676,.688,.043,.027],
        [hand,.746,.665,.029,.017]],true);
    }
    const chin=neck+.031, face=lean+.047;
    yaw=(v%5-2)*.19;
    pivot=face;
    shape(skin,[[0,face+.028,chin,.047,.054],[0,face,chin+.095,.082,.102],
      [0,face,chin+.167,.079,.102],[0,face,chin+.214,.047,.067]]);
    shape(hair,[[0,face-.06,chin+(woman?.011:.056),.062,.053],
      [0,face-.054,chin+.152,.086,.068],[0,face-.034,chin+.195,.074,.075]]);
    const feature=(u,h,d)=>[u,face+d-(light?0:3.5*u*u),chin+h];
    for(const s of [-1,1]){
      tri(feature(s*.016,.109,.109),feature(s*.05,.108,.109),feature(s*.031,.096,.109),dark);
      if(!light)tri(feature(s*.014,.122,.11),feature(s*.056,.119,.11),feature(s*.029,.131,.11),hair);
      tri(feature(0,.109,.108),feature(s*.014,.071,.098),feature(0,.07,.124),skin);
    }
    tri(feature(-.022,.046,.096),feature(.022,.046,.096),feature(0,.037,.097),0x833e32);
    const top=chin+.163;
    if(hat) {
      const radius=woman?.161:.144;
      shape(brim,[[0,face,top,.09,.109],[0,face,top+.003,radius,radius+.012],
        ...(light?[]:[[0,face,top+.016,radius,radius+.012]]),[0,face,top+.023,.098,.111],
        [0,face,top+.106,.074,.086]],false,light?6:12);
      shape(woman?accent:dark,[[0,face,top+.022,.1,.114],[0,face,top+.052,.094,.107]]);
    } else {
      shape(hair,[[0,face,top,.084,.107],[0,face-.011,top+.045,.077,.092],
        [0,face-.011,top+.068,.042,.057]]);
    }
  }
  // Reserve the whole forward outboard bench for the rider on either deck.
  passenger(-1.28,-1,false,number);
  passenger(2.29,1,true,number+3);
  if(number%3!==0)passenger(-2.36,-1,true,number+6);
  if(number%2===1)passenger(-2.45,1,false,number+8);
}
