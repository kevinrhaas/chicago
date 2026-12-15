// SPDX-License-Identifier: GPL-3.0-or-later
// Werner, Photographs of the World's Fair, state views on pp. 239–255.
// Paired plate numbers and limits of the elevation readings in STATE-PAVILIONS.md.
import { elevation, white, stone, shade, slate, glass, bronze, signs } from './state-elevation-1893.js';

const {PI,sin,cos}=Math;
const brick='#925748',shingle='#766151';

function clubhouse(e,n,bearing,front) {
  return elevation(e,n,bearing,g=>{
    const {at,turn,block,hip,pediment,round,rail,col,sash,base,wall,roof}=g;
    // Enclosed rooms, separate from their porches and towers. Each side
    // gets its own bay count to keep the corner openings behind the trim.
    function rooms(x,z,w,d,h,finish=wall,arched=false,entry=true) {
      at(x,z,()=>{
        block(0,0,w,d,base,h,finish);
        block(0,0,w+.28,d+.28,base,.61,shade);
        block(0,0,w+.27,d+.27,h*.5,h*.5+.17,stone);
        block(0,0,w+.52,d+.52,h-.33,h,white);
        for(let i=0;i<4;i++)turn(i*PI/2,()=>{
          const width=i%2?d:w,edge=(i%2?w:d)/2;
          const bays=Math.max(1,2*Math.floor(width/7.81)+1);
          const pitch=width/bays;
          for(let j=0;j<bays;j++) {
            const dx=pitch*(j+.5)-width/2;
            const door=entry&&i===0&&Math.abs(dx)<.01;
            const span=Math.min(pitch*.56,1.48);
            sash(dx,edge,span,door?.61:h*.14,h*.398,false,door);
            sash(dx,edge,span,h*.604,h*(arched?.78:.87),arched);
          }
        });
      });
    }
    function gallery(x,z,width,depth,h,bays,upper=false) {
      const edge=z+depth;
      block(x,z+depth/2,width,depth,base,.57,stone);
      block(x,z+depth/2,width+.28,depth+.27,h-.33,h,white);
      for(let i=0;i<=bays;i++) {
        const dx=x+(.5-i/bays)*(width-.54);
        col(dx,edge-.23,.56,h-.28,.155);
        if(upper)block(dx,edge-.23,.19,.19,h,h+3.47,white);
      }
      rail(x,edge-.23,width-.32,h);
      if(upper)block(x,z+depth/2,width+.43,depth+.56,h+3.42,h+3.69,stone);
    }
    function porch(x,z,w,d,h,bays) {
      block(x,z+d/2,w,d,base,.63,stone);
      block(x,z+d/2,w+.5,d+.21,h-.36,h,white);
      for(let i=0;i<=bays;i++)col(x+(.5-i/bays)*(w-.87),z+d-.44,.61,h-.3,.28,true);
      pediment(x,z+d+.12,w+.66,h+.14,w*.224);
    }
    function dormers(w,z,y,count=3) {
      for(let i=0;i<count;i++){
        const x=(i+.5-count/2)*w/count;
        block(x,z-1.1,1.61,2.54,y-.21,y+1.74,white);
        sash(x,z+.17,.86,y+.26,y+1.51);
        pediment(x,z+.23,1.98,y+1.78,.67);
      }
    }
    function cap(x,z,b,h,r,tint=roof) {
      round(x,z,r,b,b+.26,white,r,8);
      round(x,z,r*.74,b+.26,b+(h-b)*.45,glass,r*.74,8);
      for(let i=0;i<8;i++) {
        const a=i*PI/4;
        block(x+r*.8*sin(a),z+r*.8*cos(a),.134,.134,b+.26,b+(h-b)*.46,white);
      }
      round(x,z,r,b+(h-b)*.45,h-.29,tint,.069,8);
      round(x,z,.08,h-.29,h,bronze);
    }
    function chimney(x,z,b,h) {
      block(x,z,1,1.21,b,h,brick);
      block(x,z,1.17,1.35,h-.21,h+.07,shade);
    }
    function turret(x,z,r,b,h,tip) {
      round(x,z,r,b,h,wall,r,8);
      round(x,z,r+.24,h-.22,h,stone,r+.24,8);
      round(x,z,r+.3,h,tip,roof,0,8);
      at(x,z,()=>{
        for(const a of [0,PI/2,PI,-PI/2])turn(a,()=>sash(0,r,r*.69,h-2.41,h-.75));
      });
    }
    front({...g,rooms,gallery,porch,dormers,cap,chimney,turret});
  });
}

// Page 239. New Hampshire's broad chalet, Vermont's low court, the
// layered lantern of Maine, and the much narrower Rhode Island lot.
function newHampshire({rooms,gallery,hip,roof,turn,pediment,block,sash}) {
  rooms(0,-1.41,18.9,10.48,8.41,'#b48a60');
  gallery(0,3.83,19.71,3.34,4.39,7,true);
  hip(0,-.17,21.09,15.28,8.41,12.24,roof);
  block(0,3.81,7.55,6.49,8.04,10.28,stone);
  pediment(0,7.12,8.45,10.39,3.51);
  for(const s of signs) {
    sash(s*1.52,7.06,1.29,8.2,9.89);
    turn(s*PI/2,()=>gallery(1.35*s,9.45,10.21,1.38,4.39,3,true));
  }
}
function vermont({block,col,pediment,arc,sash,round,base,wall}) {
  block(0,-.47,17.48,9.48,base,5.71,wall);
  block(0,-1,9.58,11.7,4.79,7.77,stone);
  pediment(0,4.9,10.34,7.89,1.66);
  arc(0,4.98,5.66,2.05,glass,white);
  sash(0,4.29,3.55,.12,4.76,false,true);
  block(0,6.41,11.19,4.36,5.05,5.69,white);
  for(const x of [-4.91,-2.07,2.07,4.91])col(x,8.22,base,5.08,.29);
  for(const s of signs) {
    const x=7.17*s;
    sash(x,4.28,2.11,1.19,3.28,true);
    block(x,9.36,1.15,1.17,base,8.59,stone);
    block(x,9.36,1.42,1.41,8.42,8.79,white);
    round(x,9.36,.47,8.78,10.93,bronze,.26);
    round(x,9.36,.28,10.9,11.25,bronze,.18);
  }
}
function maine({round,turn,sash,rail,col,base,wall,roof,cap,turret}) {
  // Align the windows with the flats of the octagon, clear of the posts.
  turn(PI/8,()=>{
    round(0,0,9.42,base,4.44,wall,9.42,8);
    round(0,0,6.21,4.44,9.24,wall,6.21,8);
    round(0,0,9.93,9.11,14.86,roof,1.53,8);
  });
  for(let j=0;j<8;j++)turn(j*PI/4,()=>{
    sash(0,9.42*cos(PI/8),2.53,j===0?.08:.94,2.53,true,j===0);
    sash(0,6.21*cos(PI/8),1.83,5.13,7.98,true);
    rail(0,8.56,6.76,4.44);
    for(const x of signs)col(x*2.54,8.69,4.44,9.31,.17);
    if(j%2===1)turret(0,8.04,1.83,4.4,11.04,16.03);
  });
  cap(0,0,14.03,21.4,2.04);
}
function rhodeIsland({rooms,porch,round,col,rail,turn,sash}) {
  rooms(-1.64,-1.54,9.16,12.37,9.34,white);
  porch(-1.64,4.64,9.35,3.14,9.29,3);
  round(2.48,-1.14,3.55,.03,9.33,white);
  turn(PI/2,()=>{
    for(const x of [-.89,1.14,3.17]) {
      const z=x===1.14?6.04:5.45;
      sash(x,z,1.33,.49,3.18,true);
      sash(x,z,1.04,6.46,8.06);
      col(x-.74,z,.23,9.33,.18,true);
    }
  });
  rail(-1.64,4.47,9.14,9.34);
}

// Pages 241 and 243. Individually roofed state residences and Maryland's
// long portico. Frontages follow the axes of the traced blocks.
function massachusetts({rooms,hip,dormers,cap,chimney,roof,porch}) {
  rooms(0,5.8,21.71,11.78,8.01,'#b8a58e');
  rooms(-3.9,-6.18,14.39,12.29,7.81);
  hip(0,5.8,22.31,12.66,8.17,12.29,roof);
  hip(-3.9,-6.18,15.03,12.64,7.92,11.8,roof);
  dormers(18,9.72,8.89,5);
  cap(0,5.8,12,16.8,1.29);
  for(const s of signs)chimney(7.57*s,5.23,8.16,13.12);
  porch(0,11.67,4.72,1.49,4.79,1);
}
function newJersey({rooms,gallery,hip,dormers,chimney,roof}) {
  rooms(0,-1.25,22.56,8.98,6.72,'#e5c99a');
  gallery(0,3.24,22.5,2.63,3.46,7);
  hip(0,-1.25,23.15,10.02,6.85,11.17,roof);
  dormers(19,2.4,7.31,4);
  for(const s of signs)chimney(s*8.47,-1.25,7.62,12.43);
}
function delaware({rooms,gallery,hip,dormers,pediment,roof,block}) {
  rooms(0,-1.38,19.45,12.31,8.54,'#b68963');
  gallery(0,4.77,20.76,3.14,4.48,7,true);
  gallery(-.87,7.87,5.34,3.38,4.11,3);
  pediment(-.87,11.34,5.75,4.25,1.99);
  hip(0,-1.38,20.71,13.85,8.64,13.64,roof);
  block(0,2.31,8.42,8.2,8.05,11.43,stone);
  pediment(0,6.46,9.39,11.51,3.89);
  dormers(6.67,6.43,8.9,2);
}
function maryland({rooms,rail,block,porch,pediment,wall,sash}) {
  rooms(0,-.71,37.78,6.32,9.18,wall,true);
  block(0,-.14,10.5,6.68,9.1,12.69,wall);
  porch(0,2.44,9.86,1.65,10.22,3);
  for(const s of signs) {
    const x=s*14.68;
    rail(x,2.24,8.29,9.16);
    pediment(x,2.58,7.57,9.41,1.38);
    sash(s*3.18,3.21,1.33,10.7,12.16);
  }
  rail(0,3.02,10.37,12.53);
}

// Page 245. The two curving parts of Ohio's entrance nest between the
// rectangular wings. Michigan's square tower rises above a veranda.
function ohio({rooms,turn,at,col,round,rail,base,sash,chimney}) {
  for(const s of signs)rooms(s*9.77,0,8.57,20.67,10.18,white);
  rooms(0,6.65,11.42,7.37,10.12,white);
  at(0,3.17,()=>turn(PI,()=>{
    round(0,0,5.34,base,.73,stone);
    round(0,0,6.99,9.77,10.38,white);
    round(0,0,6.42,10.36,11.02,stone);
    for(const a of [-1.17,-.42,.42,1.17])for(const d of signs)
      col(5.07*sin(a+d*.084),5.07*cos(a+d*.084),.72,9.87,.29,true);
    sash(0,.29,3.32,.72,5.17,true,true);
  }));
  rail(0,10.3,11.34,10.12);
  for(const s of signs)chimney(s*10.91,2.71,10,13.83);
}
function michigan({rooms,gallery,block,hip,cap,dormers,sash,pediment,roof}) {
  rooms(0,-2.17,37.48,21.5,9.61,'#c8ab82');
  gallery(0,8.55,38.68,5.33,4.49,13);
  hip(0,-2.17,38.57,22.94,9.78,16.42,roof);
  dormers(33,6.51,10.71,7);
  for(const s of signs)pediment(s*13.63,8.92,7.51,9.83,5.07);
  block(0,5.74,7.47,7.35,8.38,20.27,stone);
  gallery(0,9.38,9.53,2.48,17.6,5);
  for(let i=-1;i<=1;i++)sash(i*2.04,9.42,1.2,12.96,16.97,true);
  cap(0,5.74,20.2,27.1,4.39,slate);
}
function westVirginia({rooms,gallery,hip,roof,porch,rail}) {
  rooms(0,-1.51,28.43,12.7,8.12,brick,true);
  gallery(0,4.84,29.64,3.25,4.35,9);
  porch(0,4.84,8.11,3.64,8.29,3);
  rail(0,8.31,7.83,4.36);
  hip(0,-1.51,29.34,13.43,8.24,12.4,roof);
}

// Page 247. Indiana is on the same plate, in state-halls-1893.js.
function kentucky({rooms,gallery,porch,round,base,at,turn,sash,rail,block,chimney}) {
  rooms(5.21,-1.36,22.46,13.25,9.43,stone,true);
  rooms(-11.16,-3.69,10.27,6.07,7.87);
  gallery(-6.14,-.64,9.23,6.23,4.59,5);
  block(4.43,6.2,12.04,2.12,9.2,10.13,stone);
  porch(4.43,5.26,12.39,4.07,10.42,3);
  round(13.77,4.79,3.43,base,4.7,white);
  round(13.77,4.79,2.93,4.7,9.93,stone);
  at(13.77,4.79,()=>{
    for(let j=-1;j<=2;j++)turn(j*PI/4,()=>{
      sash(0,3.45,1.32,1.24,3.22,true);
      sash(0,2.95,1.33,5.84,7.84,true);
      rail(0,2.77,2.21,9.91);
    });
  });
  chimney(-2.43,-.97,9.4,14.13);
}
function wisconsin({rooms,block,gallery,hip,roof,dormers,turret,chimney,pediment,sash}) {
  rooms(0,-1.41,30.16,10.04,8.97,shingle);
  block(0,-1.41,30.25,10.09,.51,4.49,brick);
  for(let j=-4;j<=4;j++)sash(j*3.28,3.64,1.66,j?1.25:.61,3.69,false,!j);
  gallery(0,3.62,31.22,3.69,4.56,9);
  hip(0,-1.41,31.34,11.32,9.1,15.21,roof);
  dormers(28,2.67,10.14,6);
  for(const s of signs)turret(5.83*s,2.23,1.65,8.84,13.25,17.6);
  chimney(9.22,-1.41,10,15.24);
  pediment(0,7.44,6.96,4.61,1.81);
}
function minnesota({rooms,rail,porch,block,col,sash}) {
  rooms(0,-.26,20.29,24.03,10.36,white,true);
  for(const s of signs)rooms(12.5*s,-1.22,4.95,14.23,9.25,stone,true);
  porch(0,11.75,7.52,3.62,5.09,3);
  block(0,13.11,8.86,3.24,10.29,10.78,white);
  rail(0,14.52,8.39,5.07);
  rail(0,14.52,8.39,10.78);
  for(let j=-1;j<=1;j++)block(j*4.11,14.52,.44,.51,10.78,12.95,stone);
  for(const s of signs) {
    col(s*3.76,14.34,5.07,10.35,.23);
    sash(s*1.58,11.84,1.32,6.28,8.16,true);
  }
}

// Page 249. Iowa reused the shelter. The roof breaks at each end of
// its long central arcade. Kansas centres the porch below a square cap.
function iowa({rooms,gallery,hip,roof,pediment,cap,block,sash,base}) {
  rooms(0,-1.56,54.36,18.34,9.61);
  gallery(0,7.62,54.72,4.91,4.75,15);
  hip(0,-2,55.72,20.47,9.65,13.05,roof);
  for(const s of signs) {
    const x=s*20.79;
    block(x,7.24,11.1,6.46,4.75,11.69,stone);
    pediment(x,10.61,11.86,11.83,3.86);
    for(let j=-1;j<=1;j++)sash(x+j*3.14,10.49,1.94,6.04,8.85,true);
    block(x,11.11,11.34,1.61,base,1.02,shade);
  }
  cap(0,-2,12.73,17,2.42);
}
function kansas({block,rail,rooms,sash,cap,hip,base,arc,wall}) {
  rooms(0,-1.54,30.31,17.61,9.33,stone,true);
  rooms(0,-.42,14.32,28.64,10.66,wall,true);
  block(0,10.64,13.17,7.3,base,11.41,wall);
  hip(0,10.64,14.32,8.51,11.47,12.61,slate);
  cap(0,10.64,12.54,16.9,2.17,slate);
  sash(0,14.29,4.03,.07,3.23,true,true);
  for(const s of signs)arc(s*4.57,14.36,7.71,1.13,shade,stone,true);
  rail(0,-14.37,14.36,10.66);
}

// Page 251. South Dakota has a rounded balcony. North Dakota has
// straight, stacked verandas, on a diagonal lot in the state group.
function southDakota({rooms,round,gallery,base,col,hip,roof}) {
  rooms(0,-2.77,32.89,17.75,10.21,'#bda480',true);
  gallery(0,6.1,33.2,2.67,4.88,11);
  for(const y of [.49,4.8,9.43])round(0,6.82,5.38,y-.45,y,stone);
  for(const a of [-1.29,-.75,-.23,.23,.75,1.29]) {
    const x=4.91*sin(a),z=6.82+4.91*cos(a);
    col(x,z,base,4.37,.22);
    col(x,z,4.8,9.01,.21);
  }
  hip(0,-2.77,34.07,18.92,10.32,12.4,roof);
}
function northDakota({rooms,gallery,rail,turn,block,wall}) {
  rooms(0,-1.58,17.86,10.26,8.77,wall,true);
  gallery(0,3.52,10.29,3.01,4.76,5,true);
  block(0,5.01,10.54,3.24,8.35,8.98,white);
  rail(0,6.33,10.28,8.98);
  for(const s of signs)turn(s*PI/2,()=>rail(1.58*s,8.64,9.94,8.77));
}

// Page 253. Montana's single high hall and Arkansas's curved veranda.
function montana({block,pediment,col,round,sash,base,wall,turn}) {
  block(-3.03,0,21.74,14.43,base,7.68,wall);
  block(10.31,-.67,9.61,8,base,6.96,wall);
  for(const x of [-10.02,4.06]) {
    block(x,4.23,6.47,5.56,base,7.94,white);
    pediment(x,7.42,7.11,8.04,1.86);
    sash(x,7.25,3,1.04,4.27,true);
    for(const s of signs)col(x+s*2.57,7.39,.28,7.87,.34);
  }
  block(-1.94,6.22,8.62,1.98,base,8.24,white);
  sash(-1.94,7.23,4.93,.23,4.87,true,true);
  round(-1.94,5.74,1.96,8.23,11.41,shade,.65);
  round(-1.94,5.74,.65,11.41,13.2,bronze,.21);
  turn(PI,()=>{for(let j=-2;j<=2;j++)sash(3.13+j*4,7.22,1.87,1.18,4.35,true);});
  for(const j of [9.4,12.62])sash(j,3.34,1.76,1.13,4.31,true);
}
function arkansas({rooms,round,col,rail,base,block,at,turn}) {
  rooms(0,-1.61,23.56,9.12,10.45,stone,true);
  for(const s of signs) {
    rooms(s*9.33,.68,4.96,9.36,11.77,white,true);
    rail(s*9.33,5.16,4.87,11.77);
  }
  for(const h of [.52,5.17])round(0,1.34,5.19,h-.44,h,stone);
  for(let j=-3;j<=3;j++)col(4.74*sin(j*.45),1.34+4.74*cos(j*.45),base,4.79,.19);
  at(0,1.34,()=>{for(let j=-2;j<=2;j++)turn(j*.49,()=>rail(0,4.86,2.36,5.17));});
  block(0,2.18,8.16,1.99,10.42,11.06,white);
  rail(0,2.93,8.03,11.06);
}

// Page 255. Louisiana's dormers and full-length double gallery.
function louisiana({rooms,gallery,hip,dormers,roof,turn,sash,block,base}) {
  rooms(0,-.24,9.31,7.56,8.14,'#bb9771');
  gallery(0,3.52,9.59,2.79,4.28,5,true);
  hip(0,-.24,10.21,8.62,8.27,12.3,roof);
  dormers(8.1,2.99,8.76,2);
  block(0,-4.73,19.86,3.54,base,6.36,stone);
  for(const s of signs)for(const i of [6.21,8.61])sash(s*i,-2.94,1.36,1.37,4.26,true);
  turn(PI,()=>{for(let i=-3;i<=3;i++)sash(i*2.61,6.51,1.35,1.57,4.13);});
}

export const stateClubhouses=[
  ['state_new_hampshire',clubhouse(4645.7,-10540.91,38,newHampshire)],
  ['state_vermont',clubhouse(4632.44,-10571.16,.39,vermont)],
  ['state_maine',clubhouse(4658.94,-10573.9,.39,maine)],
  ['state_rhode_island',clubhouse(4596.8,-10530.62,.39,rhodeIsland)],
  ['state_massachusetts',clubhouse(4603.78,-10557.18,.39,massachusetts)],
  ['state_new_jersey',clubhouse(4602.05,-10501.04,39,newJersey)],
  ['state_maryland',clubhouse(4535.32,-10496.77,.39,maryland)],
  ['state_delaware',clubhouse(4534.86,-10528.98,.39,delaware)],
  ['state_ohio',clubhouse(4352.7,-10755.9,71.4,ohio)],
  ['state_michigan',clubhouse(4321.37,-10740.75,90.39,michigan)],
  ['state_west_virginia',clubhouse(4448.93,-10490.27,43,westVirginia)],
  ['state_kentucky',clubhouse(4392.38,-10495.04,.39,kentucky)],
  ['state_wisconsin',clubhouse(4324.59,-10797.74,72,wisconsin)],
  ['state_minnesota',clubhouse(4335.82,-10573.14,.39,minnesota)],
  ['state_iowa',clubhouse(4664.18,-10475.2,-28.6,iowa)],
  ['state_kansas',clubhouse(4319.6,-10474.64,39,kansas)],
  ['state_south_dakota',clubhouse(4260.43,-10627.44,.39,southDakota)],
  ['state_north_dakota',clubhouse(4285.87,-10520.93,55,northDakota)],
  ['state_montana',clubhouse(4487.43,-10436.55,90.39,montana)],
  ['state_arkansas',clubhouse(4344.88,-10530.57,-31,arkansas)],
  ['state_louisiana',clubhouse(4366.51,-10580.32,.39,louisiana)]
];
