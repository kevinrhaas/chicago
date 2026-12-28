// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716 A63. A desk stand after the Bell No. 1 (1892). The apparatus
// and location in the Terminal are conjectural. See COMFORT-PHONE.md.
export function comfortPhone(x,origin,{light,box,front,face,obstacle}) {
  const oak='#714027',edge='#492d20',walnut='#965f3d',paper='#f1dfba';
  const black='#201e1d',bronze='#a68047',bright='#dab673',steel='#8d8a78';
  const y=1.255, z=3.72, cx=x+origin-.208;
  // The shallow writing ledge fits between two chairs. Leave knee room.
  box(x-.555,x+.555,3.5,4.10,y-.045,y,oak,walnut);
  front(x-.544,x+.544,3.498,y-.04,y-.03,edge);
  for(const u of [x-.466,x+.404]){
    box(u,u+.062,3.915,4.069,.12,y-.045,oak);
    box(u-.024,u+.086,3.76,4.07,.12,.20,edge,walnut);
    box(u-.015,u+.077,3.552,4.07,1.112,y-.045,edge);
    box(u,u+.062,3.7,3.916,1.02,1.112,walnut);
  }
  obstacle(x-.555,x+.555,3.5,4.10);

  // Local coordinates measured from the centre of the instrument's foot.
  const p=(a,b,c)=>[cx+a,y+b,z+c];
  const n=light?8:16, tau=2*Math.PI;
  // Turn a profile about the vertical or toward the viewer. For a
  // forward-facing drum the axial offset increases toward the room.
  function turn(cx,cy,cz,profile,forward=false,sides=n){
    const ring=(i,[h,r])=>{
      const a=tau*i/sides,u=cx+r*Math.cos(a),v=r*Math.sin(a);
      return forward?p(u,cy+v,cz-h):p(u,cy+h,cz+v);
    };
    for(let k=1;k<profile.length;k++){
      const a=profile[k-1],b=profile[k];
      for(let i=0;i<sides;i++){
        const t=ring(i,a),u=ring(i+1,a),v=ring(i+1,b),w=ring(i,b);
        if(b[1]===0)face(b[2],t,u,w);
        else face(b[2],t,u,v,w);
      }
    }
  }
  // The broad foot, swelling pedestal and two narrow collars are
  // distinct in both collection photographs.
  turn(0,0,0,[
    [0,.069],[.011,.070,bronze],[.015,.068,bright],[.024,.056,bronze],
    [.028,.038,bright],[.032,.037,bronze],[.038,.021,bronze],
    [.048,.016,steel],[.066,.021,bronze],[.085,.021,bright],
    [.090,.023,bronze],[.096,.020,bright],[.123,.011,bronze],
    [.132,.015,bright],[.142,.012,bronze],[.162,.009,steel],
    [.17,.016,bronze],[.183,.016,bright],[.187,.007,bronze],
    [.216,.007,steel],[.225,.016,bronze],[.234,.016,steel]
  ]);
  const a=x-.208;
  box(a-.058,a+.058,z-.024,z+.058,y+.233,y+.331,black);
  box(a-.052,a+.052,z+.058,z+.07,y+.246,y+.333,edge);
  turn(0,.281,-.024,[
    [0,.045],[.007,.046,steel],[.011,.044,bright],[.014,.026,bronze],
    [.018,.021,steel],[.023,.018,black],[.045,.028,black],[.048,.026,edge],
    [.047,.022,black],[.028,.012,'#383435'],[.027,0,'#100f0e']
  ],true);
  for(const s of [-1,1])turn(s*.020,.331,.02,[
    [0,.014],[.011,.015,black],[.018,.011,black],[.021,0,'#39332d']
  ],false,light?6:10);
  // Separate ear receiver on the left hook. No dial or coin slots.
  box(a-.087,a-.054,z+.019,z+.03,y+.232,y+.242,bronze);
  box(a-.087,a-.080,z+.019,z+.03,y+.209,y+.232,black);
  turn(-.084,.183,.028,[
    [0,.027],[.014,.030,edge],[.021,.030,black],[.027,.023,black],
    [.028,.007,'#332d29'],[.026,0,black]
  ],true);

  // Narrow braided leads hang from the earpiece, turn across the desk
  // and enter the rear eyelet. Four-sided sections keep depth at
  // a glancing view. The offsets preserve the gap between the leads.
  turn(-.158,0,.248,[
    [0,.024],[.004,.024,bronze],[.006,.017,bright],[.005,0,black]
  ],false,light?6:10);
  for(const offset of [0,.015]){
    const pts=[[-.09,.159],[-.109,.107],[-.121,.043],[-.138,.012],[-.161,.004]];
    const lead=pts.map(([u,h])=>p(u+offset,h,.015));
    lead.push(p(-.194+offset,.004,.092),p(-.165+offset,.006,.238),p(-.165+offset,.001,.249));
    const loop=(i,j)=>{
      const v=lead[i],angle=j*Math.PI/2;
      const h=.0036*Math.sin(angle),dx=.0036*Math.cos(angle);
      const axis=i<4||i===7?0:i===4||i===6?Math.PI/4:Math.PI/2;
      return [v[0]+dx,v[1]+h*Math.sin(axis),v[2]+h*Math.cos(axis)];
    };
    for(let i=1;i<lead.length;i++)for(let j=0;j<4;j++)
      face('#4a5431',loop(i-1,j),loop(i-1,j+1),loop(i,j+1),loop(i,j));
  }
  // A blank pad, a graphite pencil and a wood lip near the writing hand.
  box(x+.025,x+.36,3.554,3.866,y,y+.012,'#354b3f');
  box(x+.046,x+.339,3.566,3.848,y+.012,y+.021,paper);
  box(x+.048,x+.336,3.822,3.848,y+.021,y+.024,edge);
  box(x+.378,x+.39,3.578,3.755,y,y+.012,'#b5843a');
  box(x+.378,x+.39,3.748,3.76,y,y+.013,steel);
  face('#d7b483',p(.586,.012,-.142),p(.598,.012,-.142),p(.592,.006,-.157));
  box(x+.382,x+.386,3.56,3.566,y+.004,y+.008,black);
  box(x+.35,x+.435,3.553,3.562,y,y+.015,edge);
}
