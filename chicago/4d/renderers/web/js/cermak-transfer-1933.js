/** The original Chicago Rapid Transit 1933 fair panel advertises this
 * transfer for 'L' passengers only. See CERMAK.md for the two endpoints
 * and the limits of the period vehicle comparison. */
import {shop} from './rail-kit-1933.js';
import {Vector2} from 'three';
import {PACES,speedStep,laneStep,laneHome,controlWords,standHere} from './land-drive-1933.js';

const red=0x983622, deep=0x571f18, cream=0xeddab4, ebony=0x262731,
  silver=0xbcb5a4, brass=0xb78744, seat=0x4c372c, rubber=0x18171b;
const length=374*.0254, tyre=.477, width=2.46, step=3.98;
const word='transfer bus', id='crt_motor_coach', name='Cermak Road · free bus for “L” passengers';

// Early 1930s city coach proportions. The 1932 Twin Coach Model 40 preserved
// at Union supplies the length, seat count and flat-front comparison.
function coach(light,confidence){
  const make=()=>shop(light,confidence,'crt_motor_');
  const {box,quad,bar,label,finish,frame}=make();
  const half=length/2;
  box(0,.614,0,2.27,.31,length-.19,deep);
  box(0,.793,0,2.33,.058,length-.15,seat);
  box(0,2.76,0,2.22,.12,length-.14,cream);
  // Rolled eaves, sun visors and the shallow arc of the roof.
  for(const s of [-1,1]){
    const roof=[[0,3],[.74,2.98],[1.066,2.91],[1.206,2.796],[1.232,2.63]];
    for(let j=1;j<roof.length;j++){
      const point=(k,d)=>[s*roof[k][0],roof[k][1],d*(half-.07)];
      quad(point(j,-1),point(j,1),point(j-1,1),point(j-1,-1),j<3?0x564d44:red);
    }
    const sidePanel=(x,y,w,h,d,c)=>{
      const from=s>0?-3.455:-d/2;
      box(x*s,y,(d/2+from)/2,w,h,d/2-from,c);
    };
    sidePanel(1.168,1.169,.073,.695,length-.298,red);
    box(1.045*s,.61,.12,.23,.45,4.15,deep);
    for(const [y,h,c] of [[1.464,.118,cream],[1.553,.038,silver],[2.244,.049,ebony],[2.635,.178,cream],[2.79,.085,deep]])
      if(h>.14||y>2.6)box(s*1.193,y,.03,.069,h,length-.211,c);
      else sidePanel(1.193,y,.069,h,length-.211,c);
    // Two narrow folding doors at the right front and a rear exit.
    for(const end of [-1,1]){
      const z=step*end;
      if(s>0){
        if(end>0)box(s*1.169,.65,z,.134,.57,1.085,red);
        box(s*1.118,.396,z,.219,.055,1.1,ebony);
        for(const d of end>0?[-.51,-.255,0,.255,.51]:[-.53,.53])
          box(s*1.211,1.55,z+d,.035,2.12,.042,deep);
        box(s*1.207,2.57,z,.05,.119,1.07,red);
      }
      box(s*1.168,1.69,end*(half-.15),.11,2.015,.16,red);
      box(s*1.188,1.987,end*3.414,.066,1.125,.074,ebony);
      for(const h of [.525,.818])box(1.14*s,h,end*3.9,.076,.129,1.33,red);
    }
    for(let j=-3;j<=3;j++){
      const z=j*.97;
      box(1.171*s,1.984,z,.083,1.035,.052,ebony);
      if(!light)box(1.216*s,1.943,z,.019,.982,.022,silver);
    }
    // The original transfer directions give the lettering. The panel
    // locations, punctuation and enamel colours are estimates.
    box(s*1.218,1.124,0,.04,.489,3.716,ebony);
    const message='FREE BUS FOR L PASSENGERS';
    label(1.242*s,1.022,1.68*s,s,message,.196,3.36);
    if(!light){
      box(s*1.238,1.318,0,.011,.016,3.57,brass);
      box(s*1.238,.926,0,.011,.016,3.57,brass);
      for(let j=-8;j<=8;j++)box(s*1.167,.637,j*.112,.019,.29,.051,red);
    }
    // Two rows of paired seats, with a view down the aisle.
    for(let row=0;row<10;row++){
      const z=-2.95+row*.707;
      box(s*.73,1.216,z,.82,.099,.425,seat);
      box(s*.73,1.416,z+.183,.824,.493,.066,seat);
      box(s*.73,1.673,z+.183,.85,.042,.084,brass);
      if(!light){
        box(s*.729,1.26,z,.018,.025,.362,deep);
        box(s*.48,.997,z,.054,.36,.18,ebony);
      }
    }
    box(s*.542,2.457,0,.03,.03,7.94,silver);
    for(const z of [-3.43,.02,3.73])box(s*.542,2.574,z,.031,.299,.031,silver);
    box(0,1.12,s*(half-.14),2.271,.822,.121,red);
    box(0,1.554,s*(half-.119),2.332,.088,.136,cream);
    box(0,2.635,s*(half-.154),2.337,.386,.168,red);
    box(0,2.471,s*(half-.083),2.4,.103,.155,cream);
    box(0,.532,s*(half-.051),2.36,.117,.097,ebony);
    for(const x of [-1.116,-.424,.424,1.116])box(x,1.984,s*(half-.147),.054,.963,.086,ebony);
    // Round recessed lamps with an outer bezel and a convex lens.
    const count=light?10:18;
    const profile=[[.133,.104],[.133,.046],[.115,.015],[.092,.021],[.069,.011],[0,.006]];
    for(let j=1;j<profile.length;j++){
      const point=(k,i)=>{
        const [r,z]=profile[k],a=i*Math.PI*2/count;
        return [s*.851+r*Math.cos(a),.973+r*Math.sin(a),-half+z];
      };
      for(let i=0;i<count;i++)
        quad(point(j-1,i),point(j,i),point(j,i+1),point(j-1,i+1),j<4?silver:0xffeeb5);
    }
    box(s*.936,.911,half-.067,.094,.073,.03,0xb5281f);
    if(!light)bar([s*.812,1.582,-half+.016],[s*.55,1.971,-half+.026],.014,ebony);
  }
  // A fixed front destination blind, copper-edged radiator and handwheel.
  box(0,.973,-half+.052,.674,.483,.062,ebony);
  for(let i=-6;i<=6;i++)box(i*.048,.973,-half+.013,.018,.448,.022,silver);
  box(0,2.68,-half+.057,1.391,.301,.049,ebony);
  bar([-.739,.855,-3.98],[-.739,1.549,-3.74],.041,ebony);
  for(let i=0;i<14;i++){
    const rim=j=>[-.74+.252*Math.cos(j*Math.PI/7),1.55,-3.74+.252*Math.sin(j*Math.PI/7)];
    bar(rim(i),rim(i+1),.021,ebony);
  }
  box(-.711,1.236,-3.467,.575,.133,.45,seat);
  box(-.711,1.445,-3.262,.575,.458,.086,seat);
  box(-.711,.984,-3.467,.187,.392,.186,ebony);
  // Seen from the street facing the nose (-Z), the reader's right
  // runs towards -X. Rotate the side sign into that plane.
  frame((x,y,z)=>[z,y,-x-half+.029]);
  label(0,2.585,.58,1,'FREE BUS',.173,1.16);
  const shell=finish(id);
  shell.name=id;
  const rim=make();
  for(const s of [-1,1]){
    const profile=[[0,.142,brass],[.123,.14,red],[.201,.116,red],[.273,.099,silver],[.407,.117,rubber],[tyre,.066,rubber],[tyre,0,rubber]];
    const count=light?16:28;
    for(let i=0;i<count;i++){
      const point=(j,n)=>{
        const [r,x]=profile[j],t=n*2*Math.PI/count;
        return [x*s,r*Math.cos(t),r*Math.sin(t)];
      };
      for(let j=1;j<profile.length;j++)
        rim.quad(point(j-1,i),point(j-1,i+1),point(j,i+1),point(j,i),profile[j][2]);
    }
    for(let i=0;i<8;i++)rim.box(s*.138,.147*Math.cos(i*Math.PI/4),.147*Math.sin(i*Math.PI/4),.025,.027,.027,silver);
  }
  const wheel=rim.finish('crt_motor_tyre');
  const door=make();
  door.box(0,.778,0,.042,.703,.259,red);
  door.box(0,2.388,0,.042,.228,.259,red);
  for(const s of [-1,1])door.box(0,1.685,s*.114,.042,1.29,.028,deep);
  const leaf=door.finish('crt_motor_door');
  return [shell,wheel,wheel.clone(),wheel.clone(),wheel.clone(),leaf,leaf.clone(),leaf.clone(),leaf.clone()];
}

// Right-hand lanes following the reconstructed Cermak, Michigan, 23rd and
// State street lines. The short turning loop stays west of the railway.
function course(){
  const points=[[949,3745.2],[957,3745.2],[995.1,3746.74],[1052.15,3752.6],[1109.24,3758.46],
    [1145.14,3760],[1149.2,3920],[1259.3,3920],[1339.3,3920],[1427.3,3916],[1531.3,3912],
    [1648,3912],[1670,3912],[1670,3889],[1647,3889],[1631,3907.6],[1531.3,3907.6],
    [1427.3,3911.6],[1339.3,3915.6],[1259.3,3915.6],[1155.3,3915.6],[1115.64,3919.05],
    [1056.15,3932.2],[996.66,3945.35],[957,3948.8],[876.4,3948.8],[874.6,3745.2]];
  const path=[],stops=[];
  for(let j=0;j<points.length;j++){
    const target=new Vector2(...points[j]);
    if(j===0||j===11){stops.push(path.length);path.push(target);continue;}
    const edge=k=>{
      const other=new Vector2(...points[(points.length+j+k)%points.length]);
      return target.clone().lerp(other,Math.min(.49,10/target.distanceTo(other)));
    };
    const a=edge(-1),b=edge(1);
    for(let i=0;i<=12;i++){
      const t=i/12;
      path.push(a.clone().lerp(target,t).lerp(target.clone().lerp(b,t),t));
    }
  }
  path.push(path[0]);
  const ds=path.map((p,i)=>i?p.distanceTo(path[i-1]):0);
  const at=[0];
  for(let i=1;i<ds.length;i++)at.push(at[i-1]+ds[i]);
  const length=at.at(-1);
  function point(s){
    const t=(s+length)%length;
    let l=0,r=at.length-1;
    while(r-l>1){
      const k=(l+r)>>1;
      if(at[k]<=t)l=k;else r=k;
    }
    return path[l].clone().lerp(path[r],(t-at[l])/ds[r]);
  }
  const yaw=s=>point(s+2).sub(point(s-2)).angle()+Math.PI/2;
  return {point,yaw,length,stops:stops.map(i=>at[i])};
}

export function addCermakTransfer(result,ground,confidence,detail){
  const light=detail==='light',pieces=coach(light,confidence);
  const site={id,label:name,confidence:'reconstructed',
    source_ids:['crt_worlds_fair_service_1933','irm_twin_coach_1932','us_lake_survey_chicago_harbor_july_1933'],
    note:'Chicago Rapid Transit advertised a free transfer for elevated passengers from Cermak Road to the west end of the 23rd Street bridge. On the return trip riders paid their train fare at the station. The precise streets, terminal turn, timing and livery are estimates. The coach uses the dimensions of a common 1932 type. The actual fleet is unidentified.'};
  const line=course(),metres=line.length;
  const stops=line.stops.map((s,i)=>{
    const p=line.point(s),e=p.x+step,n=-p.y-4;
    return {id:i?'crt_motor_23rd':'crt_motor_cermak',name:i?'23rd Street bridge → Cermak “L”':'Cermak “L” → 23rd Street bridge',
      e,n,y:ground(e,n),yaw_deg:0};
  });
  const car={id,word,name,body:{length},halfWidth:width/2,height:3,seated:true,
    stop:stops[0],nextStop:stops[1],speed:0};
  const footprint={id:id+':0',moving:true,pts:Array.from({length:4},()=>[0,0])};
  let s=0,travelled=0,next=1,dwell=15,held=false;
  // T-4413 land: the visitor at the wheel (`driven`), and where across the street it has taken her
  let driven=null,lane=null;
  const turn=t=>Math.asin(Math.sin(line.yaw(t+3)-line.yaw(t-3)));
  function pose(){
    const q=line.point(s),yaw=line.yaw(s)-(lane?.swing ?? 0)*Math.PI/180;
    const u=Math.sin(yaw),v=Math.cos(yaw),y0=Math.sin(line.yaw(s)),v0=Math.cos(line.yaw(s));
    // lane.lat: metres to the left of her own lane (T-4413 land)
    const p=lane?{x:q.x-lane.lat*v0,y:q.y-lane.lat*y0}:q,base=ground(p.x,-p.y)+.05;
    const at=(lateral,forward)=>[p.x+lateral*v+forward*u,-p.y-lateral*u+forward*v];
    const [bus]=pieces;
    bus.position.set(p.x,base,p.y);
    bus.rotation.y=-yaw;
    const steer=Math.max(-.48,Math.min(.48,turn(s+1)));
    pieces.slice(1,5).forEach((wheel,i)=>{
      const [e,n]=at(i%2?1.086:-1.086,i<2?2.84:-2.68);
      wheel.position.set(e,base+tyre,-n);
      wheel.rotation.set(-travelled/tyre,-yaw-(i<2?steer:0),0,'YXZ');
    });
    // Paired half-leaves fold inward at each end of the front step.
    const open=held?1:Math.max(0,Math.min(1,dwell/.72,(16-dwell)/.72));
    const angle=1.444*open;
    for(let i=0;i<4;i++){
      const side=i<2?-1:1;
      const [e,n]=at(1.185-.131*Math.sin(angle),step-side*(.524-(i%2+.5)*.262*Math.cos(angle)));
      const leaf=pieces[i+5];
      leaf.position.set(e,base,-n);
      leaf.rotation.y=-yaw+side*(i%2?-1:1)*angle;
    }
    [car.e,car.n]=driven?at(-.62,3.95):at(.815,2.95);
    car.y=base+(driven?.84:.823);
    car.body.e=p.x;car.body.n=-p.y;car.body.y=base;
    car.travel=car.heading=(yaw*180/Math.PI+360)%360;
    car.floor=driven?null:{plan:'coach',e:p.x,n:-p.y,y:car.y,heading:car.heading};
    footprint.top=base+3;
    for(let i=0;i<4;i++)footprint.pts[i]=at(i<2?-1.25:1.25,(i===1||i===2?1:-1)*length/2);
  }
  function tick(dt){
    if(driven)return;
    if(lane&&car.speed>.3&&laneHome(lane,dt))lane=null;
    if(dwell>0){dwell=Math.max(0,dwell-dt);return;}
    const left=(line.stops[next]-s+metres)%metres;
    const bend=Math.max(Math.abs(turn(s)),Math.abs(turn(s+6)),Math.abs(turn(s+12)));
    const target=Math.min(7.1,Math.sqrt(2.5*left),Math.sqrt(8/(.02+bend)));
    car.speed=Math.max(car.speed-1.65*dt,Math.min(target,car.speed+1.12*dt));
    const run=Math.min(left,dt*car.speed);
    s=(s+run)%metres;
    travelled+=run;car.stop=null;
    if(left-run<.001){
      s=line.stops[next];car.stop=stops[next];next=1-next;
      car.nextStop=stops[next];car.speed=0;dwell=16;
    }
  }
  const segments=Math.ceil(metres/8);
  const pts=Array.from({length:segments+1},(_,i)=>{
    const p=line.point(metres*i/segments);return [p.x,-p.y];
  });
  // T-4413 land: the wheel of the transfer coach, along her streets and across them; handed
  // back, her driver takes her on to her next stop and her shuttle goes on from there.
  const ahead=t=>(t-s+metres)%metres;
  const nextOf=()=>ahead(line.stops[0])>.5&&(ahead(line.stops[0])<ahead(line.stops[1])||ahead(line.stops[1])<=.5)?0:1;
  const driver={
    controls:key=>key===id?controlWords('wheel'):null,
    take(key){
      if(key!==id)return false;
      driven={speed:car.speed,back:0};lane??={lat:0,swing:0};held=false;dwell=0;
      pose();
      return true;
    },
    drive(key,ctl,dt){
      if(key!==id||!driven)return null;
      const ds=speedStep(driven,ctl,PACES.coach,dt);
      const held=laneStep(lane,ctl?.steer,ds,dt,-.9,3.1);
      s=(s+ds+metres)%metres;travelled+=ds;
      next=nextOf();car.nextStop=stops[next];
      car.speed=Math.abs(driven.speed);car.stop=null;
      if(car.speed<.05){
        const i=[0,1].find(k=>Math.min(ahead(line.stops[k]),metres-ahead(line.stops[k]))<4);
        if(i!==undefined)car.stop=stops[i];
        else{const p=line.point(s+step),yaw=line.yaw(s);car.stop=standHere(id,p.x+(1.9-lane.lat)*Math.cos(yaw),-p.y-(1.9-lane.lat)*Math.sin(yaw));}
      }
      pose();
      return {speed:driven.speed,held,over:driven.over};
    },
    give(key){
      if(key!==id||!driven)return;
      car.speed=Math.max(0,driven.speed);driven=null;
      next=nextOf();car.nextStop=stops[next];car.stop=null;dwell=0;
      pose();
    },
  };
  pieces[0].fairService={stops,routes:[{name,word,pts}],cars:()=>[car],driver,
    hold(key,on){if(key===id){held=!!(on&&car.stop&&!driven);pose();}},
    update(dt){
      if(held||!Number.isFinite(dt)||dt<=0)return;
      while(dt>0){const t=Math.min(.1,dt);tick(t);dt-=t;}
      pose();
    }};
  pose();
  result.footprints.push(footprint);
  // Keep the small reconstructed turning apron clear of the street trees.
  const apron=shop(light,confidence,'crt_motor_');
  const y=ground(1650,-3900)+.038;
  for(let j=0;j<40;j++){
    const point=(t,r)=>[1648+Math.cos(t*Math.PI/20)*r,y,3900+Math.sin(t*Math.PI/20)*r*.613];
    apron.quad(point(j,0),point(j,29),point(j+1,29),point(j+1,0),0x887d6f);
    apron.quad(point(j,29),point(j,29.6),point(j+1,29.6),point(j+1,29),0xaca392);
  }
  const paving=apron.finish('crt_motor_turnaround');
  paving.castShadow=false;
  for(const piece of [...pieces,paving])result.pieces.push({piece,pick:()=>site});
  return [site];
}
