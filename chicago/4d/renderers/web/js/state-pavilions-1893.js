// SPDX-License-Identifier: GPL-3.0-or-later
// Dated reconstructions and conflicting measurements in STATE-PAVILIONS.md.
import { elevation, white, stone, shade, slate, dark, glass, bronze, leaf, signs, ft } from './state-elevation-1893.js';

const {sin,cos,PI}=Math;

// Official Views 64 and Handy pp. 93–94. A clerestory rises above the
// garden, with a square, open-looking belvedere at either end.
function newYork({block,panel,turn,round,hip,col,arc,sash,rail,steps,pediment,wall,base,light,face}) {
  const cornice=57*ft;
  block(0,0,42.56,19.2,base,2.05,wall);
  block(0,0,160*ft,15.24,base,2.05,wall);
  block(0,0,160*ft,19.2,2.05,cornice-.34,wall);
  for(const y of [2.05,9.1,14.82,cornice-.34])
    block(0,0,49.5,19.79,y,y+.34,white);
  for(const s of signs) {
    turn(s===1?0:PI,()=>{
      for(const x of [-21,-15,-10,10,15,21]) {
        sash(x,9.6,2.05,3.14,7.46);
        sash(x,9.6,1.94,10.5,13.28);
        pediment(x,9.89,2.95,13.68,.79);
        sash(x,9.6,1.17,15.49,16.68);
        if(!light)for(const b of [4.73,11.74])for(let i=-2;i<=2;i++) {
          const l=x+i*.4-.2;
          face(i%2?white:'#516458',[l,10.71,b],[l+.4,10.71,b],[l+.4,9.72,b+1.36],[l,9.72,b+1.36]);
        }
      }
      rail(0,9.58,48.7,cornice);
      // Relief swags in the narrow frieze alternate with attic lights.
      if(!light) {
        for(let i=-32;i<=32;i++)block(i*.75,9.94,.29,.36,16.83,17.12,stone);
        for(const x of [-18,-12.5,-6,-2,2,6,12.5,18]) {
          const p=(t,k)=>[x+1.6*t,9.81,15.58+.83*t*t+k];
          for(let i=-5;i<5;i++)face(shade,p(i/5,0),p((i+1)/5,0),p((i+1)/5,.17),p(i/5,.17));
          arc(x,9.83,15.56,.24,white,shade,true);
        }
      }
      for(let j=-5;j<=5;j++) {
        const x=j*4.73;
        block(x,9.58,.92,.86,cornice,cornice+1.23,white);
        round(x,9.58,.26,cornice+1.23,cornice+2,shade,.55);
        round(x,9.58,.61,cornice+2,cornice+(j%2?3.6:3),leaf,j%2?0:.42);
      }
      // Open exedra beyond the short end.
      round(24.1,0,7.62,base,2.1,stone);
      for(let i=-3;i<=3;i++)col(24.1+7*cos(i*PI/6),7*sin(i*PI/6),2.1,8.95,.27);
      round(24.1,0,7.62,8.95,9.39,white);
      turn(PI/2,()=>{for(let j=-2;j<=2;j++)for(const y of [3.1,10.5])sash(3*j,24.39,1.8,y,y+2.76);});
    });
  }
  block(0,10.23,24.37,1.43,base,2.24,stone);
  // Fourteen risers above the paved apron. The projecting tip of the
  // survey outline is narrower than the broad flight in the Directory.
  steps(10.945,46*ft,2.24,14,.28,9.81,4.72,17.81);
  panel(0,9.98,5.36,2.24,9.1,dark);
  arc(0,9.98,9.1,2.68,dark,white);
  if(!light) {
    for(const s of signs) {
      sash(s*1.08,9.99,1.91,2.24,6.77,false,true);
      for(let i=0;i<8;i++)block(2.87*s,10.06,.4,.5,2.24+i*.85,3.05+i*.85,white);
    }
    for(let j=0;j<19;j++){
      const p=(i,r)=>[r*cos(i*PI/19),10.11,9.1+r*sin(i*PI/19)];
      face(j%2?stone:white,p(j,2.71),p(j,3.13),p(j+1,3.13),p(j+1,2.71));
    }
    block(0,10.06,.81,.51,11.89,12.89,stone);
  }
  for(const s of signs) {
    sash(s*4.62,9.6,2.25,2.24,7.91,false,true);
    arc(s*4.62,9.71,11.1,1.1,shade,white,true);
    for(const x of [2.97,6.55])col(x*s,10.18,2.24,8.91,.37,true);
    block(s*4.76,10.13,4.02,1.14,8.83,9.31,white);
    rail(s*9.57,10.75,4.91,2.24);
  }
  block(0,0,39,13,cornice,18.32,wall);
  hip(0,0,40,14,18.35,20.32,slate);
  block(0,0,35,10,19,20.71,wall);
  for(const s of signs) {
    rail(0,s*4.88,34.6,20.71);
    const x=s*9.83;
    block(x,0,5.85,6.3,20.71,28.35,wall);
    hip(x,0,6.85,7.23,28.35,29.56,slate);
    round(x,0,.12,29.53,30.6,bronze,.04);
    turn(s===1?0:PI,()=>{
      for(const u of signs) {
        sash(u*9.83,3.15,2.46,22.42,25.63,true);
        rail(u*9.83,3.77,3.14,21.88);
      }
      turn(PI/2,()=>sash(0,12.76,2.5,22.42,25.63,true));
    });
  }
}

// Official Views 65. A projecting entrance, two deep verandas and brick
// clock base, followed by the light painted stages of the bell tower.
function pennsylvania({block,turn,round,hip,col,arc,sash,rail,steps,pediment,wall,base,face}) {
  block(0,-1.5,29.4,21.4,base,13,wall);
  block(0,-1.5,30.17,22.19,12.68,13.18,white);
  block(0,10.4,27.77,5.9,base,.83,stone);
  block(0,14.29,9.26,1.89,base,.83,stone);
  block(0,10.4,28,6,6.42,6.96,white);
  steps(15.235,7.1,.83,5,.38,9.33,6.37);
  for(const s of signs) {
    for(const x of [5.1,8.04,11.1,13.35])col(x*s,12.89,.83,6.48,.27);
    rail(9*s,12.99,8.64,6.96);
    for(const x of [6,9.24,12.55])for(const y of [1.69,7.94])sash(x*s,9.2,1.68,y,y+3.58);
    for(const x of [3.73,4.34])col(s*x,13.98,.83,6.89,.29,true);
    const u=11.07*s;
    block(u,-8,6.3,6.7,13,15.61,stone);
    hip(u,-8,7.08,7.52,15.6,18.94,slate);
    round(u,-8,.12,18.9,20.3,bronze,0);
    round(5.95*s,13.06,.14,.81,4.18,dark,.09);
    round(5.95*s,13.06,.16,4.18,4.98,white,.34);
    round(5.95*s,13.06,.41,4.98,5.45,dark,0);
    turn(s*PI/2,()=>{
      pediment(1.5,14.95,11.47,13.22,2.48);
      for(let i=-3;i<=3;i++)for(const y of [1.26,7.79])sash(1.5*s+2.84*i,14.7,1.58,y,y+3.38);
    });
  }
  turn(PI,()=>{for(let i=-4;i<=4;i++)for(const y of [1.26,7.79])sash(3.15*i,12.2,1.58,y,y+3.38);});
  sash(0,9.2,3.37,.83,4.04,true,true);
  block(0,12.1,9.68,4.96,6.87,7.88,white);
  pediment(0,14.55,9.86,7.83,2.28);
  block(0,5,8.61,9,12.94,20.3,wall);
  block(0,5,9.1,9.42,19.86,20.35,stone);
  block(0,5,7.32,7.32,20.35,27.91,stone);
  block(0,5,8.09,8.09,27.45,28.2,white);
  for(let i=0;i<4;i++)turn(i*PI/2,()=>{
    const x=-5*sin(i*PI/2),z=5*cos(i*PI/2);
    arc(x,z+3.7,24.05,1.91,slate,white,true);
    // The scene opens at 10:30 local time.
    for(const [angle,length] of [[PI,1.47],[-PI/4,1.08]]) {
      const u=x+length*sin(angle),v=24.05+length*cos(angle);
      const h=.082*cos(angle),d=-.082*sin(angle);
      face(white,[x-h,z+3.83,24.05-d],[x+h,z+3.83,24.05+d],[u+h,z+3.83,v+d],[u-h,z+3.83,v-d]);
    }
    for(let j=0;j<12;j++)block(x+1.63*sin(j*PI/6),z+3.8,.12,.06,23.88+1.63*cos(j*PI/6),24.22+1.63*cos(j*PI/6),white);
    rail(x,z+3.68,7.49,28.2);
    sash(x,z+4.52,1.61,15,18.06);
    col(x+1.96,z+1.96,31.78,37.12,.25);
  });
  block(0,5,5.37,5.37,28.19,31.8,white);
  round(0,5,3.41,31.78,32.21,white);
  round(0,5,1.38,32.2,36.92,dark);
  round(0,5,3.36,36.89,37.45,white);
  round(0,5,3.22,37.44,42.48,slate,1.39);
  round(0,5,1.42,42.47,48.87,white,.12);
  round(0,5,.19,48.87,165*ft,bronze,.07);
}

// Werner p. 255. The guide's 250 ft axis would cross adjacent parcels.
// Set out the central assembly room from Handy's measured 56 ft square.
function texas({block,turn,round,hip,col,arc,sash,rail,steps,wall,roof,base}) {
  const span=56*ft;
  // Keep the 56-foot span. Step in the lower vestibules at the map's
  // four re-entrant corners and carry the full square above the galleries.
  block(0,0,span,span,6.13,13,wall);
  block(0,.125,span,9.25,base,6.13,wall);
  block(0,.75,10.86,13.7,base,6.13,wall);
  block(0,-8.68,8.43,5.16,base,6.13,wall);
  hip(0,-9.88,9.18,3.81,6.32,7.62,roof);
  hip(0,0,span+1.2,span+1.2,13,15.34,roof);
  block(0,9.05,10.93,3.1,base,12.33,wall);
  hip(0,9,12.34,5.64,12.44,13.61,roof);
  block(0,11,7.41,1,base,1.25,stone);
  steps(11.5,4.22,1.25,7,.43,10.74,3.87);
  sash(0,10.6,2.28,1.25,4.35,false,true);
  arc(0,10.67,4.72,1.67,shade,white);
  arc(0,10.74,4.72,1.39,stone,white);
  for(const s of signs)arc(s*3.66,10.7,4.2,.53,dark,white,true);
  block(0,10.93,10.95,1.84,6.53,6.89,stone);
  rail(0,11.67,9.45,6.89);
  for(let j=-3;j<=3;j++)sash(1.36*j,10.6,1.1,7.02,10.24,true);
  for(let j=-3.5;j<4;j++)col(1.36*j,10.9,6.91,10.18,.14);
  for(const s of signs)turn(s*PI/2,()=>{
    block(0,10.07,9.8,3.52,base,1.16,stone);
    block(0,10.07,10.2,3.86,6.04,6.42,white);
    rail(0,11.54,9.51,1.16);
    for(let j=-2;j<=2;j++)col(j*2.28,11.49,1.16,6.08,.21);
    for(let j=-2;j<=2;j++)sash(j*3.1,span/2,1.44,7.91,10.56,true);
    for(let j=-1;j<=1;j++)sash(j*3.1,span/2,1.44,1.74,4.39,true);
  });
  turn(PI,()=>{
    for(let j=-2;j<=2;j++)sash(j*3.1,span/2,1.44,7.91,10.56,true);
    for(let j=-1;j<=1;j++)sash(j*3,11.26,1.44,1.74,4.39,true);
  });
  block(5.34,5.34,5.44,5.44,12.97,18.36,wall);
  for(let i=0;i<4;i++)turn(i*PI/2,()=>{
    const a=i*PI/2,x=5.34*(cos(a)-sin(a)),z=5.34*(cos(a)+sin(a));
    for(const j of [-1,0,1])sash(x+j*1.23,z+2.72,.92,15.09,16.79,true);
  });
  hip(5.34,5.34,6.52,6.52,18.37,19.62,roof);
  round(5.34,5.34,.09,19.61,70*ft,bronze,.05);
}

// Werner p. 251. The Eagle Gate spans the path in front of a bowed
// portico. Four piers carry curved beams beneath the spread wings.
function utah({block,turn,round,hip,col,arc,sash,rail,steps,wall,base,face}) {
  block(0,0,22,13.45,base,10.4,wall);
  block(0,0,22.35,13.77,base,1.26,shade);
  block(0,0,22.8,13.94,9.67,10.19,white);
  hip(0,0,11,8,10.57,11.45,glass);
  round(0,-6.11,3.88,base,9.88,wall);
  round(0,-6.11,4,9.88,10.21,white);
  for(const s of signs) {
    for(const x of [5.39,8.79]) {
      sash(s*x,6.725,2.12,2,4.85,true);
      arc(s*x,6.83,7.76,.67,glass,white,true);
    }
    for(const x of [3.78,7.09,10.54])block(s*x,6.84,.42,.4,1.22,9.69,stone);
    turn(s*PI/2,()=>{for(let j=-1;j<=1;j++)for(const y of [2.12,6.38])sash(3.58*j,11,1.65,y,y+2.08);});
    turn(PI,()=>{for(const x of [5.39,8.79])for(const y of [2.12,6.38])sash(s*x,6.725,1.65,y,y+2.08);});
  }
  sash(0,6.72,2.87,1.28,5.64,true,true);
  for(let i=-2.5;i<3;i++)col(3.5*sin(i*.52),6.13+3.5*cos(i*.52),1.28,8.34,.27,true);
  round(0,6.13,3.94,base,1.28,stone);
  round(0,6.13,3.95,8.31,8.94,white);
  steps(9.22,4.89,1.28,7,.32,6.88,2.92);
  for(const s of signs) {
    rail(s*5.17,7.4,4.36,1.26);
    block(s*5.17,7.15,4.38,1.01,base,1.27,stone);
    for(const z of [9.07,10.44]) {
      block(s*2.75,z,.53,.52,base,3.37,white);
      block(s*2.75,z,.72,.75,3.25,3.54,stone);
      for(let i=0;i<6;i++) {
        const a=i/6,b=(i+1)/6;
        const pt=(t,h,k)=>[s*2.75*t,z+k*.24,3.41+1.33*(1-t)**2+h];
        for(const k of signs) {
          const [p,q]=k===s?[a,b]:[b,a];
          face(white,pt(p,0,k),pt(q,0,k),pt(q,.34,k),pt(p,.34,k));
          const h=k>0?.34:0;
          face(stone,pt(p,h,1),pt(q,h,1),pt(q,h,-1),pt(p,h,-1));
        }
      }
    }
    block(s*2.75,9.73,.43,1.73,3.23,3.55,stone);
    for(let j=0;j<4;j++){
      const z=10.61+s*j*.06;
      face(bronze,[0,z,5.21],[s*1.36,z,5.82-j*.095],[0,z,5.54]);
      face(bronze,[0,z,5.54],[s*1.36,z,5.82-j*.095],[0,z,5.21]);
    }
  }
  block(0,9.73,.47,1.77,4.67,5.21,stone);
  round(0,10.44,.22,5.12,5.74,bronze,.084);
}

// Handy p. 90 gives the order and height, the six-column fronts and
// the five-foot seal. Werner p. 249 shows the wall behind the steps.
function nebraska({block,turn,col,arc,sash,steps,pediment,wall,roof,base,light}) {
  const width=60*ft,length=100*ft,front=width/2,top=1.02+25*ft;
  block(0,0,width,length,base,top+.75,wall);
  block(0,0,width+.4,length+.4,base,1.02,stone);
  block(0,0,width+.36,length+.36,4.93,5.24,white);
  block(0,0,width+.76,length+.76,top+.75,top+1.12,roof);
  for(const s of signs) {
    turn(s===1?0:PI,()=>{
      for(let j=-2;j<=2;j++)for(const b of [1.75,5.88])sash(j*3.42,length/2,1.51,b,b+2.34);
    });
    turn(s*PI/2,()=>{
      const port=s===1?14.02:12.97;
      block(0,(port+front)/2,11.54,port-front,base,1.02,stone);
      steps(port,10.74,1.02,6,.39,front+.14,9.34);
      block(0,(port+front)/2,11.91,port-front,top,top+.98,white);
      for(let i=-2.5;i<3;i++) {
        col(i*2.03,port-.62,1.02,top,.33);
        if(!light) {
          block(i*2.03,port-.62,.79,.79,top-.58,top-.31,stone);
          for(const d of signs)arc(i*2.03+d*.24,port-.21,top-.47,.12,shade,white,true);
        }
      }
      pediment(0,port,12.24,top+.97,2.38);
      arc(0,port+.072,top+2.01,2.5*ft,bronze,stone,true);
      for(let j=-1;j<=1;j++)sash(j*3.47,front,1.85,1.02,4.48,false,true);
      for(const x of [-13.2,-9.91,-6.71,6.71,9.91,13.2])
        for(const b of [1.75,5.88])sash(x,front,1.52,b,b+2.36);
    });
  }
}

// Werner p. 245. The map shows both dependencies and the centre of the
// octagonal cupola. Use the main-house axis for the colonnade and rail.
function virginia({block,turn,round,hip,col,sash,rail,wall,roof,base,record,annex,pediment,light}) {
  const width=26.78;
  for (const part of record.parts.slice(1,3))annex(part);
  block(0,-1.42,width,7.74,base,6.58,wall);
  block(0,3.89,width,2.87,base,.26,stone);
  block(0,3.89,width+.26,3.28,6.18,6.56,white);
  rail(0,5.24,width,6.56);
  for(let j=-3.5;j<4;j++) {
    const x=j*3.68;
    block(x,4.97,.43,.43,.26,6.21,white);
    block(x,4.97,.68,.68,5.93,6.22,stone);
  }
  for(let i=-4;i<=4;i++) {
    const x=i*2.83;
    sash(x,2.45,1.08,i?1.07:.26,2.92,false,!i);
    sash(x,2.45,.97,3.93,5.41);
    turn(PI,()=>{
      sash(x,5.29,1.07,1.03,2.89);
      sash(x,5.29,1,3.96,5.39);
    });
    if(!light && i)for(const s of signs)panelShutter(x+s*.84);
  }
  function panelShutter(x) {
    block(x,2.52,.46,.09,1.05,2.94,leaf);
    block(x,2.52,.46,.09,3.89,5.45,leaf);
  }
  hip(0,-1.4,width+.65,8.69,6.71,10.11,roof);
  for(const s of signs) {
    block(s*9.12,-1.44,1.41,.98,7.93,10.82,'#a05c48');
    block(s*9.12,-1.44,1.62,1.14,10.79,11.08,shade);
    for(const j of [1,2,3]) {
      const x=s*j*3.58;
      block(x,.23,1.35,2.38,7.32,9.01,wall);
      sash(x,1.42,.83,7.78,8.71);
      pediment(x,1.51,1.72,9.06,.56);
    }
    turn(s*PI/2,()=>{for(const x of [1.4*s-2,1.4*s+2])for(const b of [1.1,3.89])sash(x,width/2,1.2,b,b+1.45);});
  }
  round(0,-1,1.44,9.37,10.58,white,1.44,8);
  round(0,-1,.98,10.55,12.83,glass,.98,8);
  for(let j=0;j<8;j++)col(1.11*sin(j*PI/4),-1+1.11*cos(j*PI/4),10.57,12.71,.12);
  round(0,-1,1.46,12.68,14.37,roof,.24,8);
  round(0,-1,.09,14.34,50*ft,bronze,.055);
}

export const stateFacades=[
  ['state_nebraska',elevation(4265.81,-10568.6,.39,nebraska)],
  ['state_virginia',elevation(4563.7,-10451.68,-4.58,virginia)],
  ['state_new_york',elevation(4530.2,-10563,.39,newYork)],
  ['state_pennsylvania',elevation(4461.3,-10563,.39,pennsylvania)],
  ['state_texas',elevation(4372,-10443,29,texas)],
  ['state_utah',elevation(4457.55,-10434.97,.39,utah)]
];
