// SPDX-License-Identifier: GPL-3.0-or-later
// State halls with a distinctive plan, tower sequence or regional material.
// Sources, measured and interpreted dimensions in STATE-PAVILIONS.md.
import { elevation, white, stone, shade, slate, dark, glass, bronze, signs, ft } from './state-elevation-1893.js';

const {PI}=Math, tile='#a54c37', cedar='#916445', log='#634430';
const sides=[0,PI/2,PI,-PI/2];

// The 144 × 435 ft whitewashed California hall has two pairs of corner
// belfries, a pair beside the central garden and a long raised clerestory.
function california({block,round,turn,at,sash,arc,pediment,hip,dome,garden,base,light,col}) {
  const half=72*ft, end=217.5*ft, eaves=50*ft, ridge=65*ft;
  block(0,0,half*2,end*2,8.27,eaves,white);
  block(.68,0,half*2-1.36,44,base,8.27,white);
  for(const s of signs)block(0,s*(end+22)/2,half*2,end-22,base,8.27,white);
  block(0,0,half*2+.45,end*2+.45,eaves-.38,eaves,stone);
  block(0,0,31,113,eaves,ridge,white);
  block(0,0,31.59,113.76,ridge-.36,ridge,shade);
  dome(0,0,14.8,ridge,80*ft,'#7e715f');
  function belfry(x,z) {
    at(x,z,()=>{
      block(0,0,8.43,8.43,base,19.8,white);
      block(0,0,7.34,7.34,19.79,22.25,white);
      for(const [b,w] of [[14,8.9],[18.66,8.95],[22.13,7.95]])block(0,0,w,w,b,b+.31,shade);
      for(const a of sides)turn(a,()=>{
        for(const dx of [-1.27,0,1.27])sash(dx,4.215,.61,8.54,11.58,true);
        for(const [z,b,h] of [[4.215,15,16.85],[3.67,19.88,20.72]]) {
          sash(0,z,1.91,b,h,true,true);
          // Suspended dark bell with a flaring lip.
          if(!light) {
            round(0,z+.09,.73,b+.34,h+.34,bronze,.33);
            round(0,z+.12,.16,b+.07,b+.51,dark);
          }
        }
      });
      dome(0,0,3.87,22.44,24,slate);
    });
  }
  for(const s of signs) {
    for(const p of signs)belfry(s*18.15,p*61.43);
    belfry(s>0?18.15:-16.34,0);
    turn(s===1?0:PI,()=>{
      pediment(0,end+.34,24.52,16.12,4.98);
      block(0,end-.33,23.68,2.75,14.77,16.11,stone);
      for(const j of [-1,0,1])sash(j*5.65,end,3.65,.27,8.24,true,true);
      for(const x of [-10,-8.3,8.3,10])col(x,end+.44,0,14.89,.52);
      for(const x of signs)arc(x*5.65,end+.22,12.31,.92,shade,white,true);
    });
    turn(s*PI/2,()=>{
      for(const k of signs) {
        for(let j=0;j<7;j++) {
          const x=k*(8.37+j*7.41);
          sash(x,s<0&&Math.abs(x)<22?half-1.36:half,4.57,.94,5.59,true);
          for(const d of signs)sash(x+d*.95,half,1.23,10,12.29);
          sash(x,15.5,1.18,16.51,18.13);
          garden(x,17.48,eaves,1.2+(j%3)*.46);
        }
      }
    });
  }
}

// The eastern entrance on Werner p. 251 has three round arches. The two
// slender lanterns rise far above the parapet of the low main building.
function colorado({block,round,turn,at,sash,arc,hip,rail,base,light}) {
  const eaves=26*ft,half=62.5*ft;
  block(0,-.84,half*2,12,base,eaves,white);
  hip(0,-.84,half*2+.86,13.21,eaves+.1,10.27,tile);
  block(0,6,12,3.41,base,4.33,stone);
  rail(0,7.57,7.33,4.33);
  for(let i=-1;i<=1;i++){
    sash(i*2.47,7.71,1.73,.09,2.77,true,true);
    sash(i*2.47,5.16,1.48,4.44,6.91);
  }
  for(const s of signs) {
    for(const x of [9.3,13.15,16.9])sash(s*x,5.16,1.9,1.37,4.41,true);
    turn(PI,()=>{for(const x of [1.9,5.58,9.3,13.15,16.9])sash(s*x,6.84,1.84,1.9,5.1,true);});
    turn(s*PI/2,()=>{for(const j of [-1,0,1])sash(j*3.31,half,1.97,1.78,4.35,true);});
    at(s*5.6,6.29,()=>{
      block(0,0,3.82,3.91,base,18.11,white);
      block(0,0,3.23,3.23,18,23.78,white);
      for(const y of [6.72,16.94,18.13,23.61])block(0,0,4.17,4.17,y,y+.28,stone);
      for(const a of sides)turn(a,()=>{
        for(const j of signs)sash(j*.54,1.96,.39,9.34,11.34,true);
        sash(0,1.62,1.6,19.21,21.47,true,true);
        if(!light)arc(0,1.98,14.51,.98,shade,stone,true);
      });
      round(0,0,2.33,23.88,29.34,tile,.14,8);
      round(0,0,.075,29.33,98*ft,bronze);
    });
  }
}

// The southeast entrance faces the diagonal between two avenues. A
// 70-foot lantern and two octagonal cupolas are described in Handy p. 89.
function missouri({block,turn,at,round,dome,sash,rail,col,arc,hip,base}) {
  const plaster='#ead9bd', sandstone='#a37355', metal='#5b7068';
  // Preserve the recess on the north wall of the Union News outline.
  block(-4,2.12,16.49,19.58,base,10.84,plaster);
  block(6,-2.14,12.94,11.05,base,10.84,plaster);
  block(-9,-9.71,6.49,4.09,base,10.84,plaster);
  block(8.57,-9.71,7.8,4.09,base,10.84,plaster);
  at(5.27,4.78,()=>turn(PI/4,()=>{
    block(0,0,12.04,8.2,base,12.04,sandstone);
    block(0,0,12.63,8.74,5.57,6.2,stone);
    block(0,0,12.45,8.62,11.89,12.45,white);
    sash(0,4.1,4.08,.1,3.17,true,true);
    sash(0,4.1,3.11,7.05,9.09,true);
    for(const s of signs) {
      for(const x of [2.62,4.82])col(s*x,4.62,.1,5.69,.36);
      sash(s*3.61,4.1,1.45,7.01,9.12,true);
      at(s*5.25,0,()=>{
        round(0,0,2.07,12.39,13.21,white,2.07,8);
        dome(0,0,2.08,13.21,48*ft,metal,8);
      });
    }
    rail(0,4.64,11.65,6.2);
    round(0,0,4.58,12.44,15.21,stone,4.58,16);
    for(let i=0;i<16;i++)turn(i*PI/8,()=>sash(0,4.52,.69,12.93,14.22,true));
    dome(0,0,4.84,15.18,20.74,metal);
    round(0,0,.39,20.61,70*ft,bronze,.19);
  }));
  for(const a of [0,PI/2])turn(a,()=>{
    const s=a===0?-1:1,z=a===0?11.91:12.47;
    for(const q of [1.17,4.18,7.21,10.22]) {
      sash(s*q,z,2.19,.68,3.32,true);
      sash(s*q,z,1.72,6.62,8.67);
      arc(s*q,z+.16,9.87,.4,shade,white,true);
    }
    block(s*5.16,z,13.6,.87,10.7,11.21,white);
  });
  for(const a of [PI,-PI/2])turn(a,()=>{
    for(let j=-3;j<=3;j++)for(const b of [1,6.54]) {
      const z=a===PI?(Math.abs(j)<2?7.67:11.76):12.25;
      sash(j*3.3,z,1.57,b,b+2.76);
    }
  });
  // The photograph shows a square end pavilion with a staff.
  block(-8.77,8.19,6.26,6.16,10.74,12.81,stone);
  hip(-8.77,8.19,6.73,6.65,12.92,14.51,metal);
  round(-8.77,8.19,.066,14.51,17.59,bronze);
}

// The tall entrance spire and lower towers follow Werner p. 247. The
// map's long axis is oblique to the other buildings opposite California.
function indiana({block,round,hip,rail,sash,at,turn,panel,face,base,light}) {
  const plaster='#c7c5b8',red='#9a493a';
  function pointed(x,z,w,b,h) {
    panel(x,z+.035,w,b,h,glass);
    face(glass,[x-w/2,z+.035,h],[x+w/2,z+.035,h],[x,z+.035,h+w*.66]);
    panel(x,z+.08,.09,b,h+w*.58,white);
    for(const s of signs) {
      const u=x+s*w/2;
      panel(u,z+.08,.14,b,h,stone);
      const edge=[[u,z+.08,h-.1],[u+s*.14,z+.08,h],[x,z+.08,h+w*.66+.21],[x,z+.08,h+w*.66]];
      face(white,...(s>0?edge:edge.reverse()));
    }
  }
  block(0,-1.12,30.24,9.69,base,13.25,plaster);
  hip(0,-1.12,31.34,10.14,13.4,16.7,slate);
  for(const s of signs)turn(s===1?0:PI,()=>{
    const z=s>0?3.725:5.965;
    block(0,4.96,32,4.13,base,.56,stone);
    block(0,4.96,32.27,4.63,5.24,5.62,plaster);
    rail(0,6.98,31.58,5.62);
    for(let i=-5;i<=5;i++) {
      const x=i*2.88;
      block(x,6.93,.23,.26,.56,5.31,white);
      sash(x,z,1.46,.79,3.21,true);
      pointed(x,z,1.58,7.02,10.42);
      if(!light)panel(x,6.94,.55,4.83,5.24,stone);
    }
  });
  for(const s of signs)turn(s*PI/2,()=>{
    for(const j of [-1,0,1])pointed(j*2.65+s,15.13,1.43,7.54,10.11);
  });
  for(const [x,z,w,h] of [[-11.64,-.47,5.27,26.2],[12.6,-.55,5.27,25.6],[1.82,3.47,6.2,150*ft]])at(x,z,()=>{
    const ledge=h*.64,r=w/2;
    block(0,0,w,w,base,ledge,red);
    block(0,0,w+.72,w+.72,ledge-.68,ledge,stone);
    for(const a of sides)turn(a,()=>{
      pointed(0,r,1.29,ledge*.57,ledge*.77);
      if(a===0 && h>30) {
        block(0,r+.23,w+.34,.54,base,7.27,plaster);
        pointed(0,r+.51,3.39,.18,4.16);
      }
      pointed(0,r,w*.37,ledge-3.91,ledge-2.45);
      for(let j=-2;j<=2;j++)block(j*w/5,r+.17,.22,.28,ledge-1.31,ledge-.64,white);
      round(r,r,.49,ledge-.05,ledge+3.1,slate,0,6);
    });
    round(0,0,r*1.37,ledge,h-1.1,slate,.19,8);
    round(0,0,.119,h-1.13,h,bronze);
  });
}

// White clapboards, projecting entrance pediment and five dormers.
// The turn matches the diagonal north of the Maryland building.
function connecticut({block,round,hip,rail,sash,turn,col,pediment,arc,base,light,panel}) {
  const shell='#efe9dc', green='#354f43';
  block(0,-.69,18.31,9.42,base,8.12,shell);
  hip(0,-.69,18.92,10.01,8.24,11.61,slate);
  block(0,5.44,18.87,3.18,base,.59,stone);
  block(0,5.44,18.94,3.45,4.46,4.77,white);
  block(0,5.42,7.31,3.77,8.07,8.62,white);
  pediment(0,7.27,7.94,8.66,2.49);
  arc(0,7.39,9.48,.46,glass,white,true);
  round(0,-4.29,3.19,base,.59,stone);
  round(0,-4.29,3.19,4.4,4.79,white);
  for(let i=-2;i<=2;i++)col(2.83*Math.sin(i*.61),-4.29-2.83*Math.cos(i*.61),.59,4.45,.14);
  for(const s of signs) {
    for(const x of [2.39,3.12])col(x*s,6.87,.59,8.12,.24,true);
    for(const x of [5.58,8.91])col(x*s,6.79,.59,4.49,.148);
    rail(5.95*s,6.93,6.22,.59);
    rail(5.95*s,6.93,6.22,4.76);
    block(s*5.92,-.46,1.11,1.13,9.7,13.6,'#95634d');
    turn(s*PI/2,()=>{
      for(const j of [-1,0,1])for(const y of [1.34,5.14])sash(j*3.06+.69*s,9.155,1.15,y,y+2.17);
      arc(0,9.3,7.89,.45,glass,white,true);
    });
    turn(s===1?0:PI,()=>{
      const z=s>0?4.02:5.4;
      for(let i=-3;i<=3;i++) {
        const x=i*2.49;
        for(const y of [1.26,5.34]) {
          const door=!i && y<2;
          sash(x,z,1.11,door?.59:y,y+2.03,false,door);
          if(!light && !door) {
            for(const k of signs) {
              panel(x+k*.91,z+.076,.35,y,y+2.12,green);
              panel(x+k*.19,z+.101,.035,y,y+2.03,white);
            }
            for(let j=1;j<6;j++)panel(x,z+.105,1.11,y+j*.335,y+j*.335+.03,white);
          }
        }
      }
    });
  }
  for(let j=-2;j<=2;j++) {
    const x=j*2.83;
    block(x,-3.03,1.62,2.81,8.55,10.56,shell);
    turn(PI,()=>{
      sash(-x,4.44,.93,9.11,10.29);
      pediment(-x,4.46,1.96,10.59,.67);
    });
  }
}

// The four projecting corners of the Fort Marion replica follow the
// actual mapped perimeter. Narrow parapets surround a planted court.
function florida({face,round,block,record,garden,sash,arc,base,light}) {
  const shell='#d4bd98',sand='#b19572';
  const pts=record.parts[0].pts.map(([e,n])=>[e-4389.56,-n-10532.78]);
  for(let i=0;i<pts.length;i++){
    const [x,z]=pts[i],[u,v]=pts[(i+1)%pts.length];
    const p=(t,y,r=1)=>[(x+(u-x)*t)*r,(z+(v-z)*t)*r,y];
    // Sloping wall below a narrow coping and a level lower roof.
    face(shell,p(0,base),p(1,base),p(1,4.81,.96),p(0,4.81,.96));
    face(sand,p(0,4.81,.96),p(1,4.81,.96),p(1,5.21,.96),p(0,5.21,.96));
    face(stone,p(0,5.21,.96),p(1,5.21,.96),p(1,5.21,.92),p(0,5.21,.92));
    face(shell,p(1,4.37,.92),p(0,4.37,.92),p(0,5.21,.92),p(1,5.21,.92));
    face(shade,p(0,4.37,.92),p(1,4.37,.92),p(1,4.37,.53),p(0,4.37,.53));
    face(sand,p(1,0,.53),p(0,0,.53),p(0,4.37,.53),p(1,4.37,.53));
    if(!light)for(let j=1;j<=6;j++) {
      const y=j*.64;
      face(sand,p(0,y,1.002-y*.0083),p(1,y,1.002-y*.0083),p(1,y+.031,1.002-y*.0083),p(0,y+.031,1.002-y*.0083));
    }
    if(i%5===1) {
      const a=x*.914,b=z*.914;
      round(a,b,1.02,3.94,6.53,shell);
      round(a,b,1.21,6.51,6.82,sand);
      round(a,b,1.1,6.8,8.6,shell,0);
    }
    if(i%2===0)garden(x*.38,z*.38,0,5.28+(i%3)*.78);
  }
  block(0,9.56,5.78,1.75,base,5.64,shell);
  block(0,9.56,6.26,2.06,5.61,5.92,stone);
  sash(0,10.45,3.17,.05,2.77,true,true);
  arc(0,10.53,5.03,.36,bronze,stone,true);
}

// Flinn calls Idaho Colonial. The more detailed contemporary directory
// and the photograph agree on a log building with Swiss balconies.
function idaho({block,turn,hip,rail,sash,base,light}) {
  block(0,0,10.2,17.49,base,1.02,slate);
  block(0,0,9.94,17.31,1.02,10.87,cedar);
  if(!light)for(let j=0;j<29;j++)
    block(0,0,9.99,17.37,1.04+j*.33,1.11+j*.33,log);
  for(const s of signs) {
    turn(s===1?0:PI,()=>{
      for(const b of [3.98,7.47]) {
        block(0,9.59,12.14,2.67,b-.26,b,log);
        rail(0,10.71,11.89,b,cedar);
      }
      for(const x of [-5.63,-2.17,2.17,5.63])block(x,10.54,.2,.24,base,10.76,log);
      for(const j of [-1,0,1])for(const y of [4.69,8.27])sash(j*3.02,8.7,1.28,y,y+1.74);
      block(0,8.81,4.01,.78,base,3.91,shade);
      sash(0,9.2,2.47,.07,2.07,true,true);
    });
    turn(s*PI/2,()=>{
      block(0,5.46,17.7,1.68,3.69,3.98,log);
      rail(0,6.08,17.52,3.98,cedar);
      for(let j=-2;j<=2;j++){
        block(j*3.86,5.93,.22,.22,base,10.74,log);
        for(const y of [1.44,4.71,8.28])sash(j*3.46,5.02,1.21,y,y+1.72);
      }
    });
    block(2.24*s,4.23*s,.97,1.23,10.69,14.3,shade);
  }
  turn(PI/2,()=>hip(0,0,23.3,12.81,10.9,13.32,log));
}

// Long fir-log courses and a coursed, three-colour masonry arch distinguish
// the east entrance. Trees obscure much of the roof in Werner p. 253.
function washington({block,turn,hip,arc,sash,rail,face,base,light}) {
  const hall=36,wing=39;
  function frame(x,z,w,d,high) {
    block(x,z,w,d,base,high,cedar);
    for(let j=0;j<5;j++)block(x,z,w+.41,d+.41,j*.54,j*.54+.48,j%2?log:'#76513b');
    hip(x,z,w+1.07,d+.94,high+.19,high+3.11,log);
  }
  frame(0,0,hall,12,12.71);
  frame(0,0,18.41,wing,11.45);
  for(const s of signs) {
    const centre=s>0?24.98:-26.82;
    frame(centre,0,s>0?12.85:9.34,wing,10.33);
    // Link the wings to the central hall across the notches in the plan.
    block(s*20.11,0,4.44,11.71,base,11.93,cedar);
    for(const k of signs) {
      const x=6.21*s,z=15.83*k;
      block(x,z,5.75,5.76,8.63,17.31,stone);
      hip(x,z,6.56,6.56,17.43,20.8,log);
      for(let j=-2;j<=2;j++)block(x+j*1.24,z+k*2.92,.19,.16,11.43,17.38,log);
    }
    turn(s===1?0:PI,()=>{
      for(const k of signs) {
        for(let j=-1;j<=1;j++) {
          const x=(s*k>0?24.98:-26.82)*s+j*3.07;
          sash(x,19.5,1.85,3.46,6.31);
          sash(x,19.5,1.69,7.07,9.19);
          sash(x*.244,18.72,.55,13.7,15.78);
        }
        for(let i=0;i<3;i++)sash(k*(11.21+3*i),6,1.57,3.47,7.64);
      }
    });
    turn(s*PI/2,()=>{
      for(let j=-4;j<=4;j++)sash(j*3.9,31.43,1.91,3.66,7.47,true);
    });
  }
  block(0,19.33,7.35,1.36,base,10.13,slate);
  sash(0,20.02,5.1,.03,5.02,true,true);
  const stones=['#9e988c','#647782',white];
  for(let j=0;j<15;j++) {
    const p=(i,r)=>[r*Math.cos(i*PI/15),20.24,5.01+r*Math.sin(i*PI/15)];
    face(stones[j%3],p(j,2.56),p(j,3.41),p(j+1,3.41),p(j+1,2.56));
  }
  for(const s of signs)for(let j=0;j<10;j++)block(s*3,20.18,.86,.25,j*.5,j*.5+.49,stones[j%3]);
  rail(0,20,7.23,10.13,log);
  if(!light)for(const s of signs)for(let j=-5;j<=5;j++)
    block(s*31.48,j*3.49,.21,.16,2.7,10.43,log);
}

// Joint clubhouse of Arizona, New Mexico and Oklahoma. The East and West
// verandas follow the central arms of the map, with a garden behind the rail.
function territorial({block,col,rail,sash,turn,garden,base,round}) {
  const height=28*ft;
  block(0,0,9.44,27.43,base,height-.37,white);
  block(0,0,15.08,14.87,base,height-.37,white);
  for(const s of signs) {
    turn(s*PI/2,()=>{
      block(0,8.43,14.69,2.73,base,.62,stone);
      block(0,8.43,14.83,2.83,4.13,height-.28,white);
      for(let j=-3;j<=3;j++) {
        col(j*2.24,9.46,.62,4.18,.23);
        sash(j*2.24,7.54,1.23,.62,3.27,false,!j);
        sash(j*2.24,9.85,1.02,5.24,7.03);
      }
      rail(0,9.47,height*1.68,height-.29);
      for(const j of [-1,1]) {
        for(const x of [9.41,12.04])for(const y of [1.29,5.34])sash(j*x,4.72,1.3,y,y+1.69);
        garden(j*5.73,8,height-.28,1.59);
      }
    });
    turn(s===1?0:PI,()=>{
      for(let j=-1;j<=1;j++)for(const y of [1.27,5.13])sash(j*2.65,13.72,1.32,y,y+1.97);
      rail(0,13.52,9.54,height-.37);
      for(let i=-3;i<=3;i++)garden(i*1.19,12.8,height-.37,i%2?1.55:1.26);
      round(0,11.17,.063,height-.38,9.88,bronze);
    });
  }
}

export const stateHalls=[
  ['state_california',elevation(4228.89,-10860.13,.39,california)],
  ['state_colorado',elevation(4244.59,-10753.68,90.39,colorado)],
  ['state_missouri',elevation(4398.36,-10576.28,.39,missouri)],
  ['state_indiana',elevation(4307.55,-10849.85,69.4,indiana)],
  ['state_connecticut',elevation(4627.73,-10517.99,45.4,connecticut)],
  ['state_florida',elevation(4389.56,-10532.78,0,florida)],
  ['state_idaho',elevation(4524.97,-10443.67,-6.4,idaho)],
  ['state_washington',elevation(4259.76,-10680.92,90.39,washington)],
  ['state_joint_territorial',elevation(4447.89,-10525.14,.39,territorial)]
];
