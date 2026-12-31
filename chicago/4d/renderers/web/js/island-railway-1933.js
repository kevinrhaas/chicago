// The 1933 guide places a miniature railroad in Enchanted Island.
// The oval, train and station are illustrative. See ISLAND-RAILWAY.md.
import * as THREE from 'three';
import { rideBatch, rideCycle } from './midway-service-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { PACES, speedStep, controlWords, standHere } from './land-drive-1933.js';

const tau=2*Math.PI, radius=6, straight=10, half=straight+Math.PI*radius;
const origin=(x,z)=>[2360+.8*x+.6*z,-3277+.6*x-.8*z];
const gauge=.45, axle=.59, railTop=.115, wheel=2*half/(60*tau), floor=.46;

// Distance from the platform centre. Offset right for the outer rail.
// The curves share tangents with both straights, including at the seam.
function track(s,out=0) {
  s=((s+straight/2)%(2*half)+2*half)%(2*half);
  const direction=s<half?1:-1;
  s%=half;
  const angle=Math.max(0,s-straight)/radius;
  const x=Math.min(straight,s)-straight/2+(radius+out)*Math.sin(angle);
  return origin(direction*x,direction*(radius+out)*Math.cos(angle));
}

function railway(y,api) {
  const {slab,strip,light}=api;
  function block(pts,lo,hi,side,cap=side) {
    for(let i=0;i<4;i++)strip(pts[i],pts[(i+1)%4],y+lo,y+hi,side);
    slab(pts,y+hi,cap);
  }
  const section=(a,b,z,Z)=>[track(a,Z),track(b,Z),track(b,z),track(a,z)];
  const count=light?96:144;
  for(let i=0;i<count;i++) {
    const s=2*half*i/count,t=2*half*(i+1)/count;
    slab(section(s,t,-.54,.54),y+.019,i%3?'#8c8171':'#8a8072');
    block(section(s-.058,s+.058,-.4,.4),.017,.067,'#573c2a',i%3?'#6b4c34':'#644630');
    for(const z of [-gauge/2,gauge/2]) {
      const [a,b,c,d]=section(s,t,z-.019,z+.019);
      strip(a,b,y+.065,y+railTop,'#463b38');
      strip(c,d,y+.065,y+railTop,'#524541');
      slab([a,b,c,d],y+railTop,'#a6a4a0');
    }
  }
  // Low boarding apron with a free central opening onto the promenade.
  const face=(x,d=0)=>origin(x,radius+d);
  const plaza=(a,b,z,Z)=>[face(a,Z),face(b,Z),face(b,z),face(a,z)];
  const pts=plaza(-4.2,2.6,.62,2.57);
  block(pts,0,.065,'#887b67','#cdb899');
  api.decks.push({id:'enchanted_train_platform',kind:'step',pts,y:y+.065});
  for(const x of [-1.86,1.86]) {
    block(plaza(x-.105,x+.105,.75,.96),.065,.24,'#214358');
    block(plaza(x-.051,x+.051,.80,.91),.24,2.34,'#bd4030');
    block(plaza(x-.078,x+.078,.78,.93),2.08,2.14,'#efc35a');
  }
  block(plaza(-2.05,2.05,.78,.93),2.21,2.69,'#17485b');
  block(plaza(-2.1,2.1,.74,.97),2.69,2.735,'#efc35a');
  signWriter(y,api)({xy:(x,d)=>face(x,.93+d)},'MINIATURE RAILROAD',-1.89,2.307,.28,'#fff2c7',
    {width:3.78,gap:.054,space:.14,depth:.022});
}

const iron=0x292d32, gold=0xd5a04d, red=0xa72d21, green=0x145449, wood=0x984c2f;
function coach({box},light) {
  box(-.9,.9,floor-.08,floor,-.406,.406,red,wood);
  for(const x of [-.84,.033]) {
    box(x,x+.39,floor,floor+.29,-.38,.38,green,wood);
    box(x,x+.078,floor+.29,floor+.62,-.4,.4,wood,gold);
    if(!light)for(let i=0;i<4;i++) {
      const y=floor+.32+i*.077;
      box(x-.007,x+.084,y,y+.063,-.379,.379,0xb26634);
    }
    for(const d of [-.379,.379]){
      box(x,x+.41,floor+.43,floor+.473,d-.027,d+.027,green,gold);
      box(x+.353,x+.39,floor+.27,floor+.43,d-.02,d+.02,green);
    }
  }
  box(.83,.9,floor,floor+.35,-.4,.4,green,gold);
  for(const d of [-.411,.411]) {
    box(-.88,.88,floor-.067,floor-.044,d-.01,d+.01,gold);
    box(-.79,.82,floor-.157,floor-.116,d-.045,d+.045,wood);
  }
}

function engine({box,quad,tri},light) {
  // Small saddle-tank outline with brass boiler bands and a flared stack.
  const segments=light?12:24;
  function cylinder(axis,a,b,r,R,tint,cap=tint) {
    const rim=(t,h,w)=>axis(h,w*Math.cos(t),w*Math.sin(t));
    for(let i=0;i<segments;i++) {
      const t=i*tau/segments,u=(i+1)*tau/segments;
      const p=rim(t,b,R),q=rim(u,b,R);
      quad(rim(t,a,r),rim(u,a,r),q,p,tint);
      tri(p,q,axis(b,0,0),cap);
    }
  }
  const boiler=(x,u,v)=>[x,.829+u,v],stack=(y,u,v)=>[.677+u,y,-v];
  box(-1.04,1.04,.408,.52,-.432,.432,green);
  box(.995,1.07,.318,.455,-.45,.45,red);
  cylinder(boiler,-.45,.753,.281,.281,green);
  cylinder(boiler,.753,.93,.282,.282,iron);
  cylinder(boiler,.93,.948,.213,.213,gold,0x3b4344);
  cylinder(boiler,.948,.98,.059,.059,gold);
  for(const x of [-.275,.071,.428,.729])cylinder(boiler,x,x+.026,.287,.287,gold);
  cylinder(stack,1.08,1.305,.062,.081,iron);
  cylinder(stack,1.305,1.405,.081,.139,iron);
  cylinder(stack,1.405,1.441,.139,.139,gold,iron);
  cylinder((y,u,v)=>[.212+u,y,-v],1.074,1.241,.108,.087,gold);
  cylinder((x,u,v)=>[x,1.182+u,v],.8,.933,.078,.078,iron,0xffefb6);
  box(.81,.884,1.04,1.142,-.03,.03,iron);
  box(-1.04,-.405,.519,.91,-.4,.4,green,gold);
  for(const z of [-.37,.37]) {
    for(const x of [-1,-.43])box(x-.028,x+.028,.91,1.41,z-.025,z+.025,green);
    if(!light)box(-1.02,-.41,.608,.636,z*1.093-.007,z*1.093+.007,gold);
  }
  box(-1.091,-.342,1.4,1.446,-.445,.445,red);
}

function wheels({quad,tri,box},light) {
  const segments=light?10:18;
  box(-.025,.025,-.025,.025,-.23,.23,iron);
  for(const side of [-1,1]) {
    function rim(i,r,d) {
      const t=tau*i/segments;
      return [r*Math.cos(t),r*Math.sin(t),side*(gauge/2+d)];
    }
    for(let i=0;i<segments;i++) {
      const p=rim(i,wheel,.035),q=rim(i+1,wheel,.035);
      quad(p,q,rim(i+1,wheel,-.035),rim(i,wheel,-.035),iron);
      quad(p,q,rim(i+1,.128,.035),rim(i,.128,.035),0xadaba1);
      tri(rim(i,.128,.035),rim(i+1,.128,.035),rim(0,0,.037),red);
      if(!light&&i%3===0)tri(rim(i,.12,.038),rim(i+1,.12,.038),rim(0,0,.039),iron);
    }
    box(-.032,.032,-.032,.032,side*.266-.015,side*.266+.015,gold);
  }
}

export function addIslandRailway(api) {
  const y=api.ground(...origin(0,0));
  railway(y,api);
  const [e,n]=origin(0,radius+2.3);
  const stop={id:'enchanted_train_platform',name:'Enchanted Island miniature railroad platform',e,n,y:y+.065};
  const car={id:'enchanted_train_1933',name:'Enchanted Island miniature railroad',word:'miniature train',
    halfWidth:.45,seated:true,height:.62,body:{length:1.8},nextStop:stop};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.57,side:THREE.DoubleSide});
  function make(name,count,draw) {
    const mesh=rideBatch('enchanted_island',material,api.light,count,parts=>draw(parts,api.light));
    mesh.name='context:fair:enchanted_island:'+name;
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(2360,y+.83,3277),13);
    return mesh;
  }
  const loco=make('locomotive',1,engine), coaches=make('coaches',3,coach);
  // The locomotive's crank pins turn in phase on each side, a quarter
  // revolution apart across the frame. Local x is forward.
  const rods=make('coupling-rods',2,({box})=>{
    box(-axle,axle,-.022,.022,-.012,.012,0xa6a9a7);
    for(const x of [-axle,axle])box(x-.035,x+.035,-.032,.032,-.029,.029,gold);
  });
  const drawbars=make('drawbars',3,({box})=>box(0,1,.266,.301,-.045,.045,iron));
  const rims=make('wheelsets',8,wheels);
  const frame=make('chassis',4,({box})=>{
    box(-.878,.878,.255,.314,-.081,.081,iron);
    for(const z of [-.16,.16])box(-.78,.78,.28,.415,z-.029,z+.029,iron);
  });
  const meshes=[loco,coaches,rims,frame,rods,drawbars];
  const mat=new THREE.Matrix4(),base=new THREE.Matrix4(),spin=new THREE.Matrix4();
  const dwell=10, duration=29, period=dwell+duration;
  let time=0,held=false;
  // T-4413 land: the visitor on the engineer's seat at the back of the locomotive ({ d, speed })
  let driven=null;
  const lap=2*half;
  function pose() {
    const {angle,omega}=rideCycle(Math.max(0,time-dwell),duration,1);
    const distance=driven?driven.d:angle*2*half/tau;
    // Sixty complete wheel revolutions per lap, no snap on return.
    const phase=-distance/wheel;
    spin.makeRotationZ(phase);
    let lastE,lastN;
    for(let i=0;i<4;i++) {
      // Passenger is in the second open coach, facing the engine.
      const s=distance+(i===0?4.15:(2-i)*2);
      const [a,b]=track(s-axle),[c,d]=track(s+axle);
      const yaw=Math.atan2(d-b,c-a);
      const e=(a+c)/2,n=(b+d)/2;
      base.makeRotationY(yaw).setPosition(e,y,-n);
      if(!i) {
        loco.setMatrixAt(0,base);
        for(const j of [0,1]) {
          const t=phase+j*Math.PI/2;
          mat.makeTranslation(.081*Math.cos(t),railTop+wheel+.081*Math.sin(t),j?.285:-.285);
          rods.setMatrixAt(j,mat.premultiply(base));
        }
      } else {
        coaches.setMatrixAt(i-1,base);
        mat.makeRotationY(Math.atan2(lastN-n,lastE-e)).setPosition(e,y,-n);
        mat.elements[0]=lastE-e;
        mat.elements[2]=n-lastN;
        drawbars.setMatrixAt(i-1,mat);
      }
      lastE=e; lastN=n;
      frame.setMatrixAt(i,base);
      for(const j of [0,1]) {
        mat.makeTranslation(j?axle:-axle,railTop+wheel,0).multiply(spin).premultiply(base);
        rims.setMatrixAt(i*2+j,mat);
      }
      if(i===0 && driven) {
        // the engineer sits astride the tender's front, behind the cab, the controls under his hands
        car.e=e-.62*Math.cos(yaw); car.n=n-.62*Math.sin(yaw);
        car.y=y+floor+.05;
        car.heading=(450-yaw*360/tau)%360;
      }
      if(i===2) {
        car.body.e=e; car.body.n=n; car.body.y=y+floor;
        if(!driven) {
          car.e=e+.236*Math.cos(yaw); car.n=n+.236*Math.sin(yaw);
          car.y=y+floor;
          car.heading=(450-yaw*360/tau)%360;
        }
        car.speed=driven?Math.abs(driven.speed):omega*2*half/tau;
        const home=((distance%lap)+lap)%lap;
        car.stop=driven?(car.speed<.05?(Math.min(home,lap-home)<.8?stop:standHere(car.id,...track(s,1.5))):null):time<dwell?stop:null;
      }
    }
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  }
  pose();
  const cars=[car];
  // T-4413 land: the engineer's seat. Round the oval at a walk or a trot, backing too; handed back,
  // the engineer finishes the lap from where she stands and the next round leaves on time.
  const driver={
    controls:key=>key===car.id?controlWords('engine'):null,
    take(key) {
      if(key!==car.id)return false;
      const {angle}=rideCycle(Math.max(0,time-dwell),duration,1);
      driven={d:angle*lap/tau,speed:car.speed??0,back:0};
      held=false;pose();
      return true;
    },
    drive(key,ctl,dt) {
      if(key!==car.id||!driven)return null;
      driven.d+=speedStep(driven,ctl,PACES.miniature,dt);
      pose();
      return {speed:driven.speed,held:null,over:driven.over};
    },
    give(key) {
      if(key!==car.id||!driven)return;
      const d=((driven.d%lap)+lap)%lap;
      driven=null;
      if(Math.min(d,lap-d)<.8)time=0;
      else {
        let lo=0,hi=duration;
        for(let k=0;k<40;k++){const m=(lo+hi)/2;if(rideCycle(m,duration,1).angle*lap/tau<d)lo=m;else hi=m;}
        time=dwell+(lo+hi)/2;
      }
      pose();
    },
  };
  const service={
    stops:[stop],cars:()=>cars,driver,
    waitFor(key) {if(key===stop.id && !held && !driven && !car.stop){time=0;pose();}},
    hold(key,on) {if(key===car.id)held=!!on&&!!car.stop&&!driven;},
    update(dt) {
      if(held || driven || !Number.isFinite(dt) || dt<=0)return;
      const old=time;
      time=(time+dt)%period;
      if(old>=dwell || time>=dwell)pose();
    }
  };
  api.addService(service,meshes);
}
