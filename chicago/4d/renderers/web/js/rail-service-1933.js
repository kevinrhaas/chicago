/** Illinois Central suburban cars and station faces, July 1933.
 * Local X looks lakeward and Z south along the rails. See RAIL-SERVICE.md. */
import {identity,shop,trip} from './rail-kit-1933.js';
import {PACES,speedStep,runTo,controlWords} from './land-drive-1933.js';

const length=872*.0254, half=126*.0254/2, roof=156*.0254;
const floor=1.21, doorZ=9.68, collectorZ=6.31, sides=[-1,1];
const steel=0x413f3b, dark=0x292929, brass=0xbc985f, olive=0x494c38, sill=0x655749;
const enamel=0x18362f, milk=0xede2c4;
function coach(light,confidence,motor,head) {
  const {box,bar,quad,label,frontLabel,finish}=shop(light,confidence);
  const end=length/2-.26;
  box(0,floor-.105,0,half*2,.21,end*2,steel);
  box(0,floor+.008,0,3.08,.016,21.49,0x765338);
  box(0,.76,0,1.29,.48,20.78,dark);
  box(0,.56,0,2.47,.59,motor?7.65:4.37,steel);
  for(const s of sides){
    for(const z of [-7.56,7.56]){
      box(.96*s,.57,z,.21,.39,3.53,dark);
      box(1.06*s,.46,z,.09,.32,1.47,steel);
      for(const v of [-1.16,1.16]) {
        box(1.086*s,.44,z+v,.14,.26,.29,sill);
        const ring=(x,t)=>[x,.43+.43*Math.sin(t),z+v+.43*Math.cos(t)];
        const segments=light?8:16;
        for(let i=0;i<segments;i++) {
          const t=2*Math.PI*i/segments,u=2*Math.PI*(i+1)/segments;
          quad([s*.86,.43,z+v],ring(s*.86,t),ring(s*.86,u),[s*.86,.43,z+v],dark);
          quad(ring(s*.86,t),ring(s*.86,u),ring(s*.67,u),ring(s*.67,t),steel);
        }
      }
    }
    const x=s*(half-.052);
    box(x,1.584,0,.098,.75,18.3,olive);
    box(x,3.179,0,.099,.429,21.56,olive);
    box(x,1.973,0,.11,.053,18.36,brass);
    box(x,2.809,0,.103,.044,18.4,sill);
    for(let i=-9;i<=9;i++)box(x,2.48,i,.101,.97,.108,olive);
    for(let j=-8.5;j<9;j++) {
      box(x,2.91,j,.06,.151,.91,0x344345);
      if(!light){
        for(const v of [-.418,.418])box(x*.963,2.401,j+v,.037,.82,.037,sill);
        box(x*.964,2.755,j,.037,.032,.86,sill);
      }
    }
    label(s*half,3.081,2.76*s,s,'ILLINOIS CENTRAL',.19,5.52);
    for(const z of [-1,1]) {
      box(x,2.13,z*9.107,.102,1.85,.16,steel);
      box(x,2.11,z*10.531,.102,1.83,.49,olive);
      box(x,3.04,z*9.682,.103,.19,1.4,olive);
      if(s===-1||z===-1||!motor){
        box(x,1.687,z*doorZ,.098,.95,1.24,sill);
        for(const v of sides)box(x,2.577,z*doorZ+.539*v,.086,.832,.155,sill);
        box(x,2.887,z*doorZ,.086,.19,.957,0x384446);
      }
      bar([s*half,1.386,z*10.404],[s*half,2.59,z*10.404],.024,brass);
    }
    // 21 rows of paired seats either side of a centre aisle.
    for(let j=-10;j<=10;j++) {
      const z=j*.808;
      box(.897*s,1.649,z,1.054,.139,.456,0x71533d);
      box(.897*s,1.957,z+.213,1.064,.597,.095,0x5b422e);
      if(!light) {
        box(.899*s,2.25,z+.213,1.081,.052,.123,brass);
        box(.44*s,1.428,z,.076,.421,.279,steel);
      }
    }
    box(1.11*s,3.016,0,.744,.051,17.22,0x765637);
    for(let i=-4;i<=4;i++)bar([s*.755,3.04,i*2.066],[s*1.208,3.374,i*2.066],.021,brass);
    // One broad headlight, recessed passage, folding gate and twin cab windows.
    const z=s*end,front=s===(motor?1:-1);
    box(0,.805,z,.49,.388,.52,steel);
    box(0,.97,z,.794,.12,.267,sill);
    for(const i of sides) {
      box(i*1.058,1.763,z,.997,1.117,.086,olive);
      box(i*1.058,3.148,z,.997,.451,.086,olive);
      box(i*.604,2.628,z,.126,.852,.115,steel);
      box(i*.539,2.266,z,.067,2.1,.28,sill);
      box(i*1.507,2.698,z,.11,.852,.125,steel);
      if(!light) {
        box(i*1.077,2.318,z,.844,.076,.126,brass);
        for(let k=0;k<5;k++)box(i*1.155,1.469+k*.067,z+s*.059,.314,.041,.039,steel);
      }
    }
    box(0,3.282,z,1.12,.15,.276,sill);
    for(let j=0;j<=3;j++) {
      const u=-.47+.235*j;
      for(const d of sides)bar([u,1.632+d*.39,z],[u+.235,1.632-d*.39,z],.018,steel);
    }
    if(front) {
      // The end photographs of 1198 and 1380 show a destination register
      // below one window, visor, front grab irons and flared gangway trim.
      box(-s*.982,2.43,z+s*.091,.785,.239,.08,enamel);
      frontLabel(z+s*.132,s,'LOCAL',.133,.62);
      for(const side of sides) {
        const x=side*.528;
        bar([x,3.265,z+.132*s],[.366*side,3.45,z+.132*s],.079,sill);
        bar([.366*side,3.45,z+.132*s],[0,3.45,z+.132*s],.079,sill);
        box(side*1.561,2.27,z+.044*s,.049,2.154,.08,steel);
        box(side*1.526,1.914,z+.146*s,.027,1.352,.031,brass);
        box(side*1.074,3.105,z+.118*s,.863,.045,.225,sill);
        box(side*1.393,3.225,z+.062*s,.158,.141,.156,steel);
        box(side*1.393,3.225,z+.158*s,.089,.094,.046,0xce7c3d);
        if(!light) {
          for(const u of [1.256,2.569])box(side*1.526,u,z+.091*s,.031,.049,.129,brass);
          for(const u of [1.315,2.193,3.254]){
            box(side*1.077,u,z+.055*s,.841,.046,.03,sill);
            for(let j=-4;j<=4;j++)box(side*1.077+j*.099,u,z+.074*s,.022,.022,.016,0x887964);
          }
          for(const u of [1.577,1.91,2.221,2.542,2.818,3.104])box(side*1.56,u,z+.088*s,.032,.032,.019,0x938471);
        }
      }
      bar([s*1.321,2.351,z+.059*s],[s*1.237,2.941,z+.059*s],.016,steel);
      bar([s*1.428,2.551,z+.063*s],[s*1.237,2.941,z+.063*s],.018,dark);
      box(0,3.598,z,.195,.38,.136,steel);
      for(const [r,k,h] of [[.209,dark,.071],[.151,head,.091]]){
        const point=t=>[Math.sin(t)*r,3.847+Math.cos(t)*r,z+s*h];
        for(let j=0;j<14;j++)quad([0,3.847,z+s*h],point(j*Math.PI/7),point((j+1)*Math.PI/7),[0,3.847,z+s*h],k);
      }
      box(0,3.768,z,.3,.286,.105,steel);
      for(let j=0;j<3;j++)box(0,.236+.137*j,z,.987,.084,.128,steel);
    }
  }
  // Raised railway roof, with clerestory and rolled outer edge.
  box(0,3.403,0,3.19,.084,21.63,0x9c8871);
  const section=[[-1.599,3.411],[-1.338,3.56],[-.991,3.629],[-.942,3.828],[-.52,3.923],
    [0,roof],[.52,3.923],[.942,3.828],[.991,3.629],[1.338,3.56],[1.599,3.411]];
  for(let i=1;i<section.length;i++) {
    const [x,y]=section[i-1],[X,Y]=section[i];
    quad([x,y,-end],[X,Y,-end],[X,Y,end],[x,y,end],i===3||i===8?steel:0x716a5e);
    for(const s of sides)quad([x,3.402,s*end],[X,3.402,s*end],[X,Y,s*end],[x,y,s*end],olive);
  }
  if(!light)for(let j=-4;j<=4;j++){
    for(const s of sides){
      const z=j*2.223;
      bar([s*1.567,3.443,z],[s*.995,3.647,z],.013,steel);
      bar([s*.995,3.647,z],[s*.924,3.854,z],.014,steel);
      bar([s*.924,3.854,z],[0,roof+.009,z],.012,steel);
    }
  }
  for(let j=-5;j<=5;j++)box(0,3.354,j*1.631,.182,.063,.31,milk);
  if(motor) {
    const z=collectorZ;
    box(0,3.986,z,1.798,.126,2.862,steel);
    for(const s of sides) {
      for(const d of sides) {
        const p=[s*.618,4.059,z+.575*d],q=[s*.618,4.78,z+1.254*d],r=[s*.618,5.565,z+.206*d];
        bar(p,q,.051,dark);bar(q,r,.043,dark);
        bar([-.618,q[1],q[2]],[.618,q[1],q[2]],.029,steel);
      }
      bar([s*.587,4.136,z-.61],[s*.587,5.544,z+.199],.018,steel);
      box(0,5.562,z+s*.16,1.663,.067,.066,steel);
      bar([.813*s,5.563,z],[1.021*s,5.388,z],.037,steel);
    }
  }
  return finish(motor?'ic-motor':'ic-trailer');
}

function entrance(light,confidence) {
  const {box,finish}=shop(light,confidence);
  box(1.538,1.682,doorZ,.089,.932,1.227,sill);
  for(const i of sides)box(1.537,2.546,doorZ+.563*i,.083,.872,.095,olive);
  box(1.54,2.901,doorZ,.035,.124,1.052,0x314149);
  box(1.588,2.012,doorZ+.438,.044,.453,.049,brass);
  return finish('ic-leaf');
}

// Read the same rail cross-sections as the sleeper and steel strips. The
// eastern rail pair has an unobstructed platform face on the lake side.
function suburbanTrack(main,spec) {
  const offset=-2.5*spec.pitch_m;
  const points=main.map(({point,distance})=>{
    const [e,y,z]=point(offset,spec.rail_m[1]);
    return {e,y,n:-z,distance};
  });
  const sample=s=>{
    const j=points.findIndex(p=>p.distance>=s);
    const a=points[j-1],b=points[j],t=(s-a.distance)/(b.distance-a.distance);
    return {e:a.e+(b.e-a.e)*t,n:a.n+(b.n-a.n)*t,y:a.y+(b.y-a.y)*t};
  };
  return function frame(s,base=7.56) {
    const a=sample(s-base),b=sample(s+base);
    const e=(a.e+b.e)/2,n=(a.n+b.n)/2,y=(a.y+b.y)/2;
    const theta=Math.atan2(b.e-a.e,a.n-b.n),cos=Math.cos(theta),sin=Math.sin(theta);
    return {e,n,y,theta,at:(x,h,z)=>[e+x*cos+z*sin,y+h,-n-x*sin+z*cos]};
  };
}

function infrastructure(light,confidence,track,ground,spec) {
  const {box,bar,label,finish,frame}=shop(light,confidence);
  const stops=[],decks=[],footprints=[],pitch=spec.pitch_m;
  // The middle stop uses the 9.9 m gap between the two roofs on the low
  // approach. Its own raised boarding face and both stair mouths stay clear
  // of the iron posts. Only the facing door on the motor opens here.
  function platform(number,name,s,betweenShelters=false) {
    const id='ic_'+number.split(' ')[0].toLowerCase()+'_1933';
    const car=track(s),at=(x,h,z)=>car.at(x,h,z+doorZ);
    frame(at);
    const en=(x,z)=>{const [e,,mz]=at(x,0,z);return [e,-mz];};
    const plan=(x,z,X,Z)=>[en(x,z),en(x,Z),en(X,Z),en(X,z)];
    const top=car.y+floor;
    const [e,n]=en(2.59,0);
    const bounds=betweenShelters?[-1.84,1.84]:[-44.5,6.5];
    const w=betweenShelters?2.673:3.91,start=1.694,middle=start+w/2;
    const [a,b]=bounds,old=betweenShelters ? .22 : 0;
    const base=ground(e,n)+old-car.y;
    const slab=(z,Z,h,tint,level=false)=>{
      const y=car.y+h;
      box(middle,(base+h)*.5,(z+Z)/2,w,h-base,Z-z,tint);
      const pts=plan(start,z,start+w,Z);
      decks.push({id:id+':'+decks.length,kind:level?'platform':'step',pts,y,noFall:true});
    };
    slab(a,b,floor,0x857968,true);
    box(start+.113,floor+.005,(a+b)/2,.223,.01,b-a,milk);
    for(let x=a+1.24;x<b;x+=1.24)box(middle+.114,floor+.004,x,w-.235,.007,.016,0x544d44);
    const steps=betweenShelters?7:8,tread=.323;
    for(const side of sides) {
      const end=side<0?a:b;
      for(let j=1;j<=steps;j++){
        const z=end+side*(j-1)*tread, Z=z+side*tread;
        const y=base+(floor-base)*(1-j/(steps+1));
        slab(Math.min(z,Z),Math.max(z,Z),y,j%2?0xac9e8e:0xb8ab95);
      }
      const x=start+w-.092;
      const startRail=[x,floor+.88,end],bottomRail=[x,base+1.04,end+side*(steps-.4)*tread];
      bar(startRail,bottomRail,.039,steel);
      for(const [u,y,z] of [startRail,bottomRail])box(u,y-.427,z,.078,.887,.078,steel);
    }
    const far=start+w-.126;
    if(!betweenShelters) {
      // Low pitch canopies above the platform, away from the pantograph.
      box(middle,4.648,-19.5,w+.45,.19,46.9,steel);
      box(middle,4.544,-19.5,w+.32,.024,46.4,0xbdad8e);
      for(let j=-40;j<4;j+=6) {
        box(far-.21,2.87,j,.18,3.375,.18,steel);
        box(far-.21,1.596,j,.292,.776,.292,sill);
        box(middle,4.432,j,w+.31,.198,.13,steel);
        bar([far-.21,3.366,j],[middle-.56,4.412,j],.089,steel);
        box(middle,4.189,j,.326,.238,.327,milk);
        footprints.push({id:id+':post:'+j,pts:plan(far-.36,j-.15,far-.06,j+.15),top:car.y+4.52});
      }
    }
    const board=betweenShelters?3.11:3.74;
    box(far,3.354,0,.098,.585,board,enamel);
    for(const side of sides) {
      box(far,2.384,side*board*.383,.075,2.351,.075,steel);
      box(far,3.354+side*.278,0,.111,.027,board,milk);
      label(far+.052*side,3.206,side*(board-.35)*.5,side,number,.285,board-.35);
    }
    footprints.push({id:id+':sign',pts:plan(far-.056,-board*.4,far+.056,board*.4),top:car.y+3.649});
    stops.push({id,name,e,n,y:top,chainage:s,yaw_deg:270-car.theta*180/Math.PI});
  }
  platform('12TH STREET','12th Street · Roosevelt Road',256);
  platform('18TH STREET','18th Street',1354,true);
  platform('23RD STREET','23rd Street',2085);
  frame(identity);
  // Support the contact over the boarding road from the east ends of
  // the portals, then continue on single masts through the throat.
  const spans=[];
  function run(start,end,portal){
    const count=Math.ceil((end-start)/58);
    for(let j=0;j<=count;j++) {
      if(j===0&&spans.length)continue;
      const s=start+(end-start)*j/count;
      const f=track(s,.1),x=-pitch/2;
      if(!portal&&s!==238&&s!==1304)bar(f.at(x,-.22,0),f.at(x,7.788,0),.099,steel);
      bar(f.at(x,7.317,0),f.at(.61,7.317,0),.07,steel);
      bar(f.at(x,6.246,0),f.at(-.215,7.318,0),.058,steel);
      bar(f.at(0,6.882,0),f.at(0,7.318,0),.042,steel);
      spans.push(s);
    }
  }
  run(194,238,false);
  run(238,1230,true);
  run(1230,1304,false);
  run(1304,1420,true);
  run(1420,2136,false);
  const contact=5.73-spec.rail_m[1];
  for(let j=1;j<spans.length;j++) {
    const a=spans[j-1],b=spans[j],split=light?4:8;
    let prev=null;
    for(let k=0;k<=split;k++){
      const t=k/split,{at}=track(a+(b-a)*t,.1);
      const shoe=at(0,contact,0),messenger=at(0,6.882-1.9*t*(1-t),0);
      if(k%2===0)bar(shoe,messenger,.01,dark);
      if(prev){
        bar(prev.shoe,shoe,.016,dark);
        bar(prev.messenger,messenger,.014,dark);
      }
      prev={shoe,messenger};
    }
  }
  return {stops,decks,footprints,mesh:finish('ic-platforms')};
}

export function electricService(main,spec,ground,confidence,detail) {
  const track=suburbanTrack(main,spec),light=detail==='light';
  const {stops,decks,footprints,mesh}=infrastructure(light,confidence,track,ground,spec);
  const motor=coach(light,confidence,true,0xffe9ac);
  const trailer=coach(light,confidence,false,0xf5d39a);
  const leaf=entrance(light,confidence);
  const id='ic_suburban_local',dwell=16,slide=1.12;
  let index,dir=1,time,held=false,leg,current;
  // T-4413 land: the visitor at the motorman's controller: { s, speed, back } along the track
  let driven=null;
  function reset(i){
    index=i;
    if(index===0)dir=1;
    if(index===stops.length-1)dir=-1;
    time=0;
    leg=trip(stops[index].chainage,stops[index+dir].chainage);
  }
  function place(mesh,p) {
    mesh.position.set(p.e,p.y,-p.n);
    mesh.rotation.y=p.theta;
    mesh.updateMatrixWorld();
  }
  const cycle=2*(trip(stops[0].chainage,stops[1].chainage).duration+
    trip(stops[1].chainage,stops[2].chainage).duration+2*dwell);
  function update(dt=0) {
    if(dt>0&&Number.isFinite(dt)&&!held&&!driven) {
      time+=dt%cycle;
      while(time>=dwell+leg.duration){
        const rest=time-(dwell+leg.duration);
        reset(index+dir);
        time=rest;
      }
    }
    let [s,speed]=time<=dwell?[stops[index].chainage,0]:leg.at(time-dwell);
    let open=Math.max(0,Math.min(time/slide,(dwell-time)/slide,1)),at=null;
    if(driven){
      s=driven.s;speed=Math.abs(driven.speed);
      at=speed<.05?stops.find(x=>Math.abs(x.chainage-s)<1.5):null;
      open=at?1:0;
    }
    const p=track(s);
    place(motor,p);
    const rear=track(s-length);
    place(trailer,rear);
    const [ex,,ez]=p.at(0,0,-1.24*open*open*(3-2*open));
    place(leaf,{...p,e:ex,n:-ez});
    let [e,y,mz]=p.at(1.066,floor,doorZ+.166);
    const middle=p.at(0,floor,0);
    const heading=(180-p.theta*180/Math.PI+360)%360,travel=dir>0?heading:(heading+180)%360;
    if(driven){
      // the motorman's place at the leading end's cab: the motor car's front going one way,
      // the trailer's far end coming back, beside the controller on the right
      const c=track(dir>0?s+length/2-1.3:s-1.5*length+1.3),r=travel*Math.PI/180;
      e=c.e+.55*Math.cos(r);mz=-(c.n-.55*Math.sin(r));y=c.y+floor;
    }
    current={id,name:'Illinois Central local',word:'electric train',e,n:-mz,y,
      heading:driven?travel:heading,travel,speed,halfWidth:half,seated:false,
      body:{e:(p.e+rear.e)/2,n:(p.n+rear.n)/2,y:p.y,length:2*length},height:roof-floor,
      floor:driven?null:{plan:'electric',e:middle[0],n:-middle[2],y:middle[1],heading},
      stop:driven?at??null:open===1?stops[index]:null,nextStop:stops[index+dir]};
  }
  // T-4413 land: the controller. Notched up she runs on the way she is headed, to the end of the
  // line at most; she stops where the motorman's brake stops her, and at a station's platform the
  // doors open. Handed back, she is put on her time-table where she stands: her run on to the next
  // station goes on from there, so the line keeps running for whoever waits.
  const ends=[stops[0].chainage,stops.at(-1).chainage];
  function rejoin(){
    const s=driven.s,ahead=dir>0?stops.findIndex(x=>x.chainage>s+1.5):stops.findLastIndex(x=>x.chainage<s-1.5);
    const at=stops.findIndex(x=>Math.abs(x.chainage-s)<=1.5);
    if(at>=0||ahead<0){reset(at>=0?at:dir>0?stops.length-1:0);time=slide;return;}
    reset(ahead-dir);
    let lo=0,hi=leg.duration;
    for(let k=0;k<40;k++){const m=(lo+hi)/2;if((leg.at(m)[0]-s)*dir<0)lo=m;else hi=m;}
    time=dwell+(lo+hi)/2;
  }
  const driver={
    controls:key=>key===id?controlWords('controller'):null,
    take(key){
      if(key!==id)return false;
      driven={s:time<=dwell?stops[index].chainage:leg.at(time-dwell)[0],speed:(current?.speed??0),back:0};
      held=false;update();
      return true;
    },
    drive(key,ctl,dt){
      if(key!==id||!driven)return null;
      // the controller held open, on through the stations to the end of the line; let go, she stops
      // at the next platform she can (the brake stops her anywhere)
      const calls=stops.map(x=>(x.chainage-driven.s)*dir).filter(d=>d>.05).sort((a,b)=>a-b);
      const end=Math.max(0,dir>0?ends[1]-driven.s:driven.s-ends[0]);
      const room=calls.length?runTo(calls,ctl,driven,PACES.electric):end;
      const ds=speedStep(driven,ctl,PACES.electric,dt,room,0);
      driven.s+=ds*dir;
      update();
      return {speed:driven.speed,over:driven.over,held:ctl?.throttle>.12&&room<1?'the end of the line':null};
    },
    give(key){
      if(key!==id||!driven)return;
      rejoin();driven=null;update();
    },
  };
  function waitFor(stopId) {
    const i=stops.findIndex(s=>s.id===stopId);
    if(held||driven||i<0)return false;
    if(current.stop?.id===stopId)return true;
    do reset(index+dir);while(index!==i);
    time=slide;
    update();
    return true;
  }
  reset(1);
  time=slide;
  update();
  const pts=[];
  for(let i=1;i<stops.length;i++){
    const from=stops[i-1].chainage,to=stops[i].chainage,count=Math.ceil((to-from)/30);
    for(let j=i===1?0:1;j<=count;j++){
      const {e,n}=track(from+(to-from)*j/count+doorZ,.1);
      pts.push([e,n]);
    }
  }
  const routes=[{word:'electric train',name:'Illinois Central',pts}];
  mesh.fairService={update,stops,routes,decks,footprints,waitFor,cars:()=>[current],driver,
    hold(key,value){if(key===id&&current.stop&&!driven)held=!!value;}};
  return [mesh,motor,trailer,leaf];
}
