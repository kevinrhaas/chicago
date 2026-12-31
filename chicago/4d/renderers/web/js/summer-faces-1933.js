// SPDX-License-Identifier: GPL-3.0-or-later
// Summer 1933. Anonymous, reconstructed faces. The lower edge of the
// Library of Congress Midway print (loc_chicago_midway_1933) shows a mix
// of hats and uncovered heads. Profiles, hair, colours and uniform details
// are interpretations. Nobody here is a portrait of a photographed visitor.
import * as T from 'three';

const pi=Math.PI, {sin,cos,abs,pow,sqrt}=Math;
const mix=(a,b,w)=>a+(b-a)*w;
const bell=(x,d)=>Math.exp(-(x*x)/(d*d));
const clip=x=>Math.min(1,Math.max(0,x));

// The hat a July 1933 figure wears, by role and outfit (also read by human-wear-1933.js and
// human-menswear.js, which dress the shared people in the same study).
export function capOf({role,sex,child,variant}){
  const f=sex==='f', v=variant;
  return role==='police'?'pith':role==='guide'?'shako':
    role==='vendor'?'white':role==='waiter'?'bare':
    role==='grounds'?'flat':role==='operator'||role==='usher'&&!f?'peak':
    role==='ticket'?(f?'bare':'peak'):child?(v%3===1?'bare':f?'straw':'flat'):
    f?['cloche','bare','straw','bare','cloche','bare','cloche','straw','bare','cloche','straw','bare'][v]:
    // T-4607: bare heads go with shirtsleeves (2, 4, 9, 11), as the one man in his on the Midway
    // photograph; a man in a jacket (0, 1, 3, 5, 6, 8, 10) has a hat, straws among the felts.
    ['soft','boater','bare','flat','bare','panama','boater','soft','soft','bare','soft','bare'][v];
}

export function summerFace({part,role,sex,child,variant,skin,cloth,accent,light,providedFace=false}){
  const head=part('head'), f=sex==='f', v=variant;
  const positions=[],indices=[],colors=[];
  const base=new T.Color(skin);
  const hair=new T.Color([0x261c17,0x5e3e28,0x211a18,0x9b7247,0x463830,0x37251e,
    0x6a4631,0x2f2721,0xb49061,0x312221,0x7a7166,0x58504b][child?v%8:v]);
  const brow=hair.clone().lerp(new T.Color(0x261a17),.35);
  const flesh=(brightness,red=0)=>base.clone().multiplyScalar(brightness).lerp(new T.Color(0xb14b3d),red);
  const tint=(c,w)=>c.clone().multiplyScalar(w);
  const size=providedFace?1:1+[-.04,.025,.04,-.01,0][v%5];
  const bob=f && !['police','guide','operator'].includes(role);
  const faceLength=providedFace?1:child?.89:(f?.95:1)+[.02,-.02,0][v%3];
  // Measurements are in millimetres, relative to eye height. Smooth
  // surfaces share vertices along the meridians and across the back seam.
  function point([x,y,z,c]){
    positions.push(.001*x,1.611+.001*y*(1+(faceLength-1)*clip(-y/104)),.001*z);
    colors.push(c.r,c.g,c.b);
    return positions.length/3-1;
  }
  function surface(rows,n,wrap,at,pole=false){
    let prev;
    for(let i=0;i<rows;i++){
      if(pole && i===rows-1){
        const top=point(at(i,0));
        for(let j=0;j<n;j++)indices.push(prev[j],prev[(j+1)%n],top);
        return;
      }
      const row=Array.from({length:n},(_,j)=>point(at(i,j)));
      if(i)for(let j=0;j<(wrap?n:n-1);j++){
        const k=(j+1)%n;
        indices.push(prev[j],prev[k],row[j],row[j],prev[k],row[k]);
      }
      prev=row;
    }
  }

  // Elevation, half breadth, front and back. The strongest changes in
  // cross-section occur at the mandibular angle and just above the eyes.
  const skull=[
    [-112, 4,66,59],[-108,25,77,23],[-101,37,81,6],
    [-91,47,79,-9],[-81,54,79,-24],[-66,61,81,-42],
    [-48,66,83,-67],[-28,71,83,-86],[-13,73,83,-96],
    [1,74,81,-101],[16,75,87,-102],[35,75,86,-100],
    [54,71,80,-94],[72,64,69,-85],[87,55,55,-72],
    [99,41,41,-57],[108,28,24,-40],[114,2,-7,-10]
  ];
  function section(y){
    let i=1;
    while(i<skull.length-1&&skull[i][0]<y)i++;
    const a=skull[i-1],b=skull[i],w=clip((y-a[0])/(b[0]-a[0]));
    const width=mix(a[1],b[1],w)*size;
    const jaw=(child?2:f?-3:1)+((v*5)%9-4);
    return [width+(providedFace?0:jaw*bell(y+72,29)),mix(a[2],b[2],w),mix(a[3],b[3],w)];
  }
  if(!providedFace){
    const eyeX=31.4+(v%4-1.5)*1.35;
    const nose=child?14:(f?20:23)+v%5;
    function relief(x,y){
      const u=abs(x);
      const bridge=bell(x,10.5)*(bell(y+16,26)*11+bell(y+34,10)*(nose-7));
      const ala=bell(u-10,6)*bell(y+39,6.5)*9;
      const cheek=bell(u-37,18)*bell(y+23,19)*(f?7:5);
      const orbit=bell(u-eyeX,16)*(-5*bell(y-3,10)+4*bell(y-14,8));
      const lids=bell(u-eyeX,11)*bell(y+1,6)*5;
      const philtrum=bell(x,5)*bell(y+52,7)*-1.3;
      const lips=bell(x,18)*(3.5*bell(y+60,4.5)+3.2*bell(y+68,4));
      return bridge+ala+cheek+orbit+lids+philtrum+lips;
    }
    function face(x,y){
      const [w,front,back]=section(y);
      const p=sqrt(Math.max(0,1-(x/w)**2));
      return back+(front-back)*(.5+.5*pow(p,.7))+relief(x,y);
    }
    const angles=light?[0,7,15,26,40,57,74,90,120,150]:
      [0,3,6,9,13,18,22,26,30,35,42,51,62,75,90,108,126,144,162];
    const around=angles.concat(180,angles.slice(1).reverse().map(a=>-a)).map(d=>d*pi/180);
    const heights=light?[-112,-104,-87,-72,-62,-52,-45,-35,-23,-10,1,16,39,60,83,103,114]:
      [-112,-108,-101,-91,-81,-74,-69,-64,-60,-56,-49,-44,-40,-34,-28,-22,-15,-9,-5,0,5,10,16,24,35,54,72,87,99,108,114];
    surface(heights.length,around.length,true,(i,j)=>{
      const y=heights[i],a=around[j], [w,F,B]=section(y);
      const x=w*sin(a), u=abs(x), side=cos(a);
      const z=side>=0?face(x,y):mix(B,F,.5+.5*side);
      const shadow=side>0?(bell(u-eyeX,19)*bell(y-5,9)*.34+
        bell(x,16)*bell(y+43,5)*.28+bell(x,19)*bell(y+75,5)*.12):0;
      const blush=side>0?bell(u-39,17)*bell(y+25,22)*.16:0;
      return [x,y,z,flesh(.96-shadow-.22*clip((-y-82)/26),blush)];
    });

    // The remaining details sit on the same facial relief. Each eye has
    // an upper lid and a shaded iris. Keep the whites subdued in full sun.
    function stroke(xs,y,h,c,d=1){
      surface(2,xs.length,false,(i,j)=>{
        const x=xs[j],yy=y(x)+(i-.5)*h(x);
        return [x,yy,face(x,yy)+d,c];
      });
    }
    for(const sign of [-1,1]){
      const samples=(x,w,n)=>Array.from({length:n},(_,i)=>x*sign+w*(2*i/(n-1)-1));
      const eye=samples(eyeX,14,light?5:9);
      const t=x=>(abs(x)-eyeX)/14;
      const line=x=>-.5+t(x)*[.3,1.15,-.8,.2][v%4];
      const opening=x=>Math.max(.4,(1-t(x)**2)*(child?7.8:6.8));
      stroke(eye,line,opening,flesh(.54).lerp(new T.Color(0xe4d7c6),.58),1.25);
      const iris=eyeX+sign*[-.7,.7,0,0][v%4];
      stroke(samples(iris,4.8,5),line,x=>6.3-3.2*((abs(x)-iris)/4.8)**4,tint(brow,.46),2.25);
      stroke(eye,x=>line(x)+opening(x)*.44,x=>1.75-.62*t(x)**2,tint(brow,.63),2.95);
      const arch=x=>14.5+(v%3-1)-(f?4.0:3.0)*(t(x)-.17)**2;
      stroke(samples(eyeX,18,7),arch,x=>(f?2.9:4.4)*clip(1.01-((t(x)+.29)/1.55)**2),brow,1.25);
      if(!light){
        stroke(eye,x=>line(x)+opening(x)*.7+2.1,()=>.9,flesh(.57),1.4);
        stroke(samples(eyeX-sign*1.6,1.1,3),x=>line(x)+1,()=>1.5,new T.Color(0xbcb1a1),3.15);
        stroke(samples(8.8,3.25,5),x=>-41.9+.16*(abs(x)-8),x=>2.4*bell(abs(x)-8.8,3),flesh(.25),1.5);
      }
      // Ear helix, concha and lobe, attached just behind the jaw.
      if(bob)continue;
      const contour=light?[[10,61,.9],[27,76,.94],[31,68,.8]]:
        [[2,74,.54],[12,79,.63],[18,78,.74],[23,83,.89],[28,84,.98],[32,77,.93],[29,66,.8]];
      const n=light?8:13;
      surface(contour.length,n,true,(i,j)=>{
        const [r,X,q]=contour[i],a=sign*j*2*pi/n;
        return [sign*(X*size+r*cos(a)*.072),-17+r*cos(a),-8+r*(sin(a)*.55-cos(a)*.2),flesh(q,.08)];
      });
    }
    const width=(f?22:24)+(v%5-2)*.9;
    const mouth=Array.from({length:light?9:17},(_,i)=>(i/(light?4:8)-1)*width);
    const separation=x=>-64+(.5+v%5)*(x/width)**2-.5*bell(x,5);
    const lipstick=f&&!child?.45:.17;
    stroke(mouth,x=>separation(x)+2.1,x=>.25+(4.6-2*bell(x,4))*clip(1-(x/width)**2),flesh(.64,lipstick),1.35);
    stroke(mouth,x=>separation(x)-2.2,x=>.2+5.2*clip(1-(x/width)**2),flesh(.8,lipstick),1.4);
    stroke(mouth,separation,()=>1.25,flesh(.29,.11),2.3);
    if(!child&&!f&&(v===5||v===11)){
      stroke(mouth,x=>separation(x)+5.6-bell(abs(x)-21,3),
        x=>4.5*bell(abs(x)-9,15),tint(brow,.78),2.7);
    }
    // Light wire spectacles, with temple arms hooked behind the ears.
    if(!child&&(v===10||v===8)&&!light){
      const metal=new T.Color(v===10?0x98744c:0x4b392d);
      for(const s of [-1,1]){
        surface(2,24,true,(i,j)=>{
          const a=j*pi/12,r=20.5-i*1.65;
          return [s*eyeX+sin(a)*r,-2+cos(a)*r*.91,98-4*sin(a)*s,metal];
        });
        surface(2,5,false,(i,j)=>[
          s*[eyeX+19,67,73,78,79][j],4-i*1.8+[0,1,2,1,-9][j],[94,89,62,-6,-14][j],metal]);
      }
      surface(2,7,false,(i,j)=>[(j-3)*4.25,6.5-abs(j-3)-i*1.7,106-1.45*abs(j-3),metal]);
    }
  }

  // A side part turns over the forehead. On the bob the last wave
  // curls under just at the jaw. Hair stays close beneath a crown.
  const cap=capOf({role,sex,child,variant});
  const covered=cap!=='bare';
  const phase=[.18,-.11,.25,-.31,.41][v%5],side=v%2?1:-1;
  const strands=light?18:48;
  const levels=light?6:12;
  surface(levels,strands,true,(i,j)=>{
    const a=2*pi*j/strands,A=cos(a),l=sin(a),q=side*l;
    const edge=clip((A-.32)/.43);
    const wave=sin(7*a+phase);
    const height=bob?mix(-67-7*(v%3),56,edge)+wave*6:mix(-52,62,clip((A+.47)/1.24))+wave*3;
    const t=clip((i-1)/(levels-2)), y=mix(height,114,sin(t*1.57));
    const [w,F,B]=section(y);
    const roll=sin(6*a-11*t+v);
    const parting=bell(q+.56,.068)*clip((A+.48)*3);
    const lift=(bob?8:5)+(covered?0:8)*(1+q*.6);
    const r=i===0?-11:(1-parting*.52)*(lift+(bob?2.8*roll:wave));
    const taper=1-Math.pow(t,6);
    const curl=bob&&A<.61?clip((6-y)/76)*(1-clip(-A-0.08)):0;
    const x=l*(w+curl*(13+4*roll)+r*taper)*(i===0?.87:1);
    const z=mix(B,F,.5)+A*((F-B)*.5+r*taper+curl*(59+8*wave));
    // Blend towards one common rounded crown at the pole.
    const dome=(covered?5:14)*t*t;
    const liftWave=r*taper*.57*t;
    const rise=i===0?3:dome+liftWave;
    const sheen=(.92+.1*wave+.19*roll-.43*parting)*(i===0?.46:1);
    return [i===levels-1?0:x,y+rise,z,tint(hair,sheen)];
  },true);

  if(cap!=='bare'){
    const straw=new T.Color(v%3===1?0xeedbb6:0xdebf86);
    const felt=new T.Color([0x3e3b37,0x87684e,0xb6a183,0x635951,0x93775e,0x373735][v%6]);
    const white=new T.Color(0xf5f1db),gilt=new T.Color(0xd1a451);
    const trim=new T.Color(0x242128),uniform=new T.Color(role==='usher'?0x535f67:cloth);
    const colour=new T.Color(accent);
    const bellHat=cap==='cloche';
    const body=cap==='soft'?felt:cap==='boater'||cap==='straw'||cap==='panama'?straw:
      cap==='pith'||cap==='white'?white:cap==='flat'?felt:
      cap==='peak'?uniform:cap==='shako'?trim:v%3?uniform:colour;
    const band=cap==='peak'||cap==='soft'||cap==='panama'?trim:
      cap==='pith'?new T.Color(0xd6c8a1):cap==='shako'?gilt:colour;
    // Milliners' sections go outward under the brim, up over the
    // binding and inward to the crown. The last column marks the band.
    const patterns={
      soft:[[41,83],[30,150],[34,151],[49,86],[52,87,1],[74,85,1],[76,83],[139,74],[145,52],[126,0]],
      boater:[[43,82],[41,144],[47,144],[49,87],[51,88,1],[76,88,1],[78,86],[129,85],[135,81],[135,0]],
      straw:[[38,89],[20,166],[25,167],[44,92],[46,94,1],[68,93,1],[70,90],[117,73],[133,51],[140,0]],
      cloche:[[29,88],[13,117],[18,118],[33,98],[35,98,1],[49,96,1],[51,95],[104,82],[132,55],[143,0]],
      flat:[[38,84],[21,86],[29,88],[34,87],[37,96],[67,103],[108,83],[126,46],[130,0]],
      white:[[39,87],[62,90],[119,82],[137,74],[142,0]],
      peak:[[38,85],[39,87,1],[65,88,1],[68,89],[81,104],[108,112],[117,107],[128,0]],
      shako:[[39,88],[47,89,1],[56,89,1],[59,88],[176,96],[179,98,1],[189,98,1],[192,97],[192,0]],
      pith:[[31,86],[6,142],[12,144],[36,94],[37,94,1],[56,92,1],[59,91],[113,73],[140,37],[150,14],[156,11],[158,0]]
    };
    patterns.panama=patterns.soft; // T-4607: the soft hat's line, in straw
    const rows=patterns[cap],count=light?14:36;
    const tilt=(cap==='straw'?.088:bellHat?.129:0)*side;
    const paint=(i,j)=>{
      const [h,r,stripe]=rows[i];
      const a=j*(2*pi/count),x=r*sin(a),c=cos(a);
      const z=r*1.21*c-6;
      const curve=cap==='soft'?11*sin(a)**2-7*c:
        bellHat?10*sin(a)*side+10*c:cap==='straw'?14*sin(2*a+v)+7*c:cap==='pith'?12*c:0;
      const brim=i<=2 && !['peak','shako','flat','white'].includes(cap);
      const y=h+(brim?curve:0)+tilt*x;
      const pinch=cap==='soft'?clip((c-.39)*3)*clip((h-80)/52):0;
      const bill=cap==='flat'?19*clip((c+.36)*1.4)*bell(h-56,33):0;
      const dye=stripe?band:body;
      return [x*(1-pinch*.23),y,z+bill,tint(dye,(i===0?.55:1)*(.98+.025*cos(a*11)))];
    };
    surface(rows.length,count,true,paint,true);
    if(cap==='flat'||cap==='peak'||cap==='shako'){
      const n=light?7:15;
      surface(3,n,false,(i,j)=>{
        const a=(j/(n-1)-.5)*2.39;
        const reach=Math.pow(cos(a*1.30),.8);
        return [86*sin(a),36-(i===1?19:i===2?15:0)*reach,
          99*cos(a)+(i===0?-9:57)*reach,cap==='flat'?body:trim];
      });
    }
    if(!light&&(cap==='peak'||cap==='shako'||bellHat||cap==='straw')){
      const gold=cap==='peak'||cap==='shako';
      const theta=gold?0:side*1.22,anchor=gold?(cap==='peak'?121:104):bellHat?96:94;
      const centre=gold?(cap==='peak'?90:105):bellHat?42:57;
      const count=gold?10:20;
      surface(2,count,true,(i,j)=>{
        const a=j*2*pi/count,rad=i?.2:gold?(j%2?9:15):17+6*sin(5*a);
        const x=rad*sin(a),z=anchor+(i?7:0);
        const u=x*cos(theta)+z*sin(theta);
        return [u,centre+rad*cos(a)+u*tilt,z*cos(theta)-x*sin(theta)+(gold?1:3),i||gold?gilt:band];
      });
    }
  }

  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide});
  head.add(new T.Mesh(g,mat));
}
