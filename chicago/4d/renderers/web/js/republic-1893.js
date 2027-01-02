// Daniel Chester French’s 1893 Republic, facing west along the Grand Basin.
// The elevation follows Jackson’s photograph. Depth and the gathered mantle
// follow the Library of Congress oblique view and Official Views, plate 17.
// See docs/RESEARCH/worlds-fairs/1893 for the scale and finish evidence.
export function drawRepublic(g, light) {
  // Coordinates on the working elevation, x right, v down and z toward us.
  // The 65-foot figure runs from the wreath to the hem, above the stonework.
  const m = 65 * .3048 / 722;
  const point = ([x,v,z]) => [(x-218)*m,(1414-v)*m,z*m];
  const pi = Math.PI, {sin,cos} = Math;
  const oval = (p,r,tint,angle=0,n=8,k=5) =>
    g.oval(point(p),r.map(a=>a*m),tint,light?Math.max(5,n-3):n,light?Math.max(3,k-2):k,[0,0,angle]);
  const rod = (a,b,r,s,tint,n=8) =>
    g.rod(point(a),point(b),r*m,s*m,tint,light?Math.max(4,n-3):n,false);
  const quad = (a,b,c,d,tint) => g.quad(point(a),point(b),point(c),point(d),tint);
  const tri = (a,b,c,tint) => g.tri(point(a),point(b),point(c),tint);
  const gold='#b98a40', glint='#f0d898', gilding='#cfa557', ochre='#86602f';
  // Flinn, pp. 40-41: old ivory for the face, neck and arms, bronze and gilt for the drapery.
  const ivory='#dbc497', pale='#ead6ab', warm='#bd9c69', recess='#845133';
  // The gilt catches the light on the crown of a fold and the bronze shows in the trough, as plate 17 has it.
  const shades=['#4b3315','#6b4a20','#8d6530','#b0843d','#cfa557','#ecd08c'];
  const sheen=t=>shades[Math.max(0,Math.min(5,Math.round(t*5)))];

  // Sections run from top to bottom. Each row gives elevation, centre x,z,
  // then half width and half depth. Deform at corresponding meridians to
  // carry the same folds through successive courses of cloth.
  function loft(rows,n,tint,deform) {
    let last;
    for (const [v,x,z,w,d] of rows) {
      const ring=Array.from({length:n},(_,i)=>{
        const a=2*pi*i/n;
        const p=[x+w*sin(a),v,z+d*cos(a)];
        return deform ? deform(p,a,v) : p;
      });
      if (last) for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        quad(last[i],ring[i],ring[j],last[j],tint);
      }
      last=ring;
    }
  }

  // The pier, from plates 15 and 17: smooth white walls that lean in very little, a spreading foot on
  // one deep step, a narrow cornice, and a dark bronze plinth of two steps under the figure.
  const courses=[
    [1424,182,'#a79a84'],[1410,182,'#d9cdb6'],[1372,182,'#fdf6e8'],[1369,179,'#f4ead8'],
    [1362,176,'#f7eedd'],[1352,171,'#f9f1e1'],[1338,166.5,'#fbf4e6'],[1322,163.5,'#fcf5e8'],
    [1306,162,'#fdf7eb'],[1123,152.5,'#d8ccb4'],
    [1121,155.5,'#fbf3e4'],[1112,155.5,'#d8ccb4'],[1110,152.5,'#fbf3e4'],
    [1079,152,'#a79a84'],
    [1075,152,'#f4ead8'],[1075,157,'#cfc2a8'],[1073,157,'#fbf3e4'],
    [1070,160,'#e9dec8'],[1066,163.5,'#fdf6e8'],[1052,163.5,'#fff9ee'],
    [1048,161,'#fff9ee'],[1047,144,'#4b3a22'],
    [1022,144,'#6d5531'],[1020,141,'#574325'],[1019,135.5,'#4b3a22'],
    [1006,135.5,'#6d5531'],[1004,134,'#5d4829']
  ];
  const square=(v,r)=>[[-r,r],[r,r],[r,-r],[-r,-r]].map(([x,z])=>[218+x,v,z]);
  for(let i=1;i<courses.length;i++){
    const a=square(...courses[i-1]),b=square(...courses[i]);
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      quad(a[j],a[k],b[k],b[j],courses[i-1][2]);
    }
  }
  quad(...square(1004,134),'#5d4829');
  if (!light) {
    // Jackson's photograph resolves a pitch of about 7.4 pixels over
    // 576 pixels. Three exposed faces per dentil under the projecting lip.
    const pitch=300/78;
    for (let j=0;j<4;j++) {
      const a=j*pi/2;
      const p=(u,v,r)=>[218+u*cos(a)+r*sin(a),v,r*cos(a)-u*sin(a)];
      for (let i=0;i<78;i++) {
        const l=(i-38.8)*pitch, r=l+.6*pitch;
        const ll=p(l,1079,156.5),lr=p(r,1079,156.5);
        const ul=p(l,1075,156.5),ur=p(r,1075,156.5);
        quad(ll,lr,ur,ul,'#fbf3e4');
        quad(p(l,1079,152),ll,ul,p(l,1075,152),'#d8ccb4');
        quad(lr,p(r,1079,152),p(r,1075,152),ur,'#d8ccb4');
      }
    }
  }

  // Plates 15 and 17: the pier is smooth plaster, without masonry courses.
  g.carvedFrom=0;
  g.carvedTo=g.count();

  // A finely pleated chiton and the broader outer folds of the mantle.
  // Pull out the central right knee and bunch the hem on the top step.
  const dress=[
    [448,218,1,46,31],[483,218,1,48,35],[513,218,1,47,37],
    [543,218,2,53,41],[586,218,1,63,47],[620,218,2,67,51],
    [672,218,1,65,51],[731,219,1,64,54],[790,220,0,67,50],
    [912,221,0,70,51],[963,219,0,76,57],[991,217,0,85,62],
    [1005,218,0,94,68]
  ];
  loft(dress,light?40:80,gilding,([x,v,z],a)=>{
    const u=(v-448)/557;
    const fold=cos((light?14:22)*a+u+1.3*sin(6*u+2*a));
    const ripple=fold*(2+u*3);
    const knee=Math.exp(-(((x-248)/19)**2+((v-746)/74)**2));
    return [x+sin(a)*ripple,v,z+cos(a)*(ripple+10*knee)];
  });
  loft([[478,218,0,49,39],[497,217,0,50,43],[534,215,2,54,46],
    [560,216,4,57,49],[577,216,5,61,51],[588,213,4,63,49],
    [594,216,3,58,42],[590,218,0,55,35]],light?28:66,gold,([x,v,z],a)=>{
    const u=(v-478)/116;
    const k=(3+2*u)*cos((light?11:18)*a+sin(5*u+3*a));
    return [x+k*sin(a),v+u*(16*cos(2*a+.72)+6*cos(5*a)),z+k*cos(a)];
  });
  // The back of the robe under the cape: a broad, nearly plain vertical fall (plates 15 and 17).
  const mantle=[
    [401,391,26],[423,401,48],[448,407,56],[495,422,60],
    [568,456,62],[636,542,63],[682,651,64],[712,710,65],[792,785,66],[920,920,68],
    [969,969,71],[992,991,78],[1005,1005,76]
  ];
  let prev;
  const across=light?20:40;
  for(const [i,[mid,side,depth]] of mantle.entries()){
    const row=[];
    const t=(side-391)/614;
    for(let j=0;j<=across;j++){
      const a=3.6*(j/across-.5);
      const gather=Math.max(0,1-(a/.89)**2);
      const w=gather*gather;
      const ripple=(5*sin(7*a+t)+3*sin(13*a-2*t))*(1-w)+(light?0:4.5)*cos(8.4*a+.6*sin(2*t))*w*Math.min(1,Math.max(0,(side-470)/160));
      const r=74+13*t+24*t**12+ripple;
      const d=61+7*t+ripple+(depth-61-7*t)*w;
      const v=side+(mid-side)*w+sin(5*a)*w*(mid-side)*.073;
      const tuck=i===0?.55:i===1?.84:1;
      const hem=(4.6*cos(8.6*a+.5)+2.4*cos(15*a-1.2))*w*Math.min(1,Math.max(0,(v-690)/110));
      const flare=4*sin(9*a-3*t)*Math.max(0,1-2*t)*(1-w);
      row.push([218+(r+flare)*tuck*sin(a),v,-(d+flare+hem)*tuck*cos(a)]);
      row.at(-1).tone=.56+.045*(ripple+flare+hem);
    }
    if(prev) for(let j=0;j<across;j++){
      quad(prev[j],prev[j+1],row[j+1],row[j],sheen((prev[j].tone+row[j+1].tone)/2));
    }
    prev=row;
  }
  // The cape (plate 17). The cloth is caught up at two points behind the shoulders. Between
  // them it hangs in narrow nested loops; from each point a sheaf of fine folds falls nearly
  // straight; outside them the sleeves drape over the upper arms.
  const ridges=[385,423,448,477,519,568,618,650.5,682,716], hollows=[405,436,462.5,495,542,592,636,667,700];
  const swag=v=>{
    for(let i=0;i<hollows.length;i++) if(v<=ridges[i+1]){
      const t=v<hollows[i] ? (v-ridges[i])/(hollows[i]-ridges[i]) : (ridges[i+1]-v)/(ridges[i+1]-hollows[i]);
      return 1-sin(Math.min(1,Math.max(0,t))*pi/2)**.8;
    }
    return 0;
  };
  const smooth=(a,b,x)=>{ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
  // Distance down the cape, then its half width and its depth behind the spine.
  const spread=[[0,58,34],[8,80,46],[20,101,57],[40,117,64],[75,122,68],[115,117,70],[155,104,71],[197,88,71]];
  const sample=p=>{
    let i=1; while(i<spread.length-1&&spread[i][0]<p) i++;
    const a=spread[i-1],b=spread[i],t=(p-a[0])/(b[0]-a[0]);
    return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  };
  // Over the shoulders the folds crowd together, then the cape drops to the elbow.
  const side=p=>p<60?392+.3*p:p<120?410+.7*(p-60):p<160?452+1.8*(p-120):524+1.9*(p-160);
  // Light keeps one row to each ridge and each hollow.
  const levels=light ? [...ridges,...hollows].sort((a,b)=>a-b).map(v=>(v-385)/1.68)
    : Array.from({length:89},(_,i)=>197*i/88);
  const wide=light?18:140, down=levels.length-1, knot=.44;
  let course;
  for(let i=0;i<=down+1;i++){
    const row=[], p=levels[Math.min(i,down)], [w,d]=sample(p);
    for(let j=0;j<=wide;j++){
      const a=3.5*(j/wide-.5), u=a-.02, hang=Math.max(0,1-Math.abs(u/1.4)**1.35);
      // Loops between the knots, and wider ones from each knot to the arm. The rows of the
      // mesh follow them, so each fold runs cleanly along its own curve.
      const x=Math.abs(u), t=u/knot, loop=Math.max(0,1-t*t), far=Math.min(1,Math.max(0,(x-knot)/.95));
      const sag=x<knot ? .5+.5*loop**.7 : .5+.5*sin(pi*Math.min(.62,far))**.8;
      const v=(385+p*1.68*sag)*hang+side(p)*(1-hang)+(1-hang)*4*sin(6*a+p*.03);
      const held=smooth(0,.34,loop), inner=385+p*1.68;
      const loops=(light?8:13)*(inner<=716?swag(inner):0)*held*Math.min(1,p/12);
      // The sheaf: folds fan from the knot, close together at the top and opening as they fall.
      const fan=(x-knot)/(.15+.0016*p), rise=Math.min(1,p/7);
      const sheaf=(light?5:12)*Math.exp(-((fan/2)**2))*(1-.85*held)*(.5+.5*cos(4.6*fan+.5*sin(p*.05)))*rise*(1-.3*p/197);
      const arm=smooth(.62,.95,x);
      const sleeve=arm*((light?4:10)*(.5+.5*cos(2*pi*p/29))*(1-.5*smooth(1.1,1.5,x))+2*sin(9*a+1.2*sin(p*.04)))*Math.min(1,p/16);
      const pinch=6*Math.exp(-(((x-knot)/.12)**2)-((p/7)**2));
      // The lowest folds sink back into the gown, so no hem shows across the back.
      const out=i>down ? -14 : (loops+sheaf+sleeve-pinch)*Math.min(1,(206-p)/24)-10*smooth(182,197,p)*hang;
      row.push([218+(w+out*.8)*sin(a),v+(i>down?-5:0),-(d+out)*cos(a)*(Math.abs(a)>pi/2?1.6:1)+4]);
      // How far up its own fold this point stands: a loop, the sheaf or the sleeve, whichever rules here.
      const crest=[[swag(Math.min(716,inner)),held],[.5+.5*cos(4.6*fan+.5*sin(p*.05)),Math.exp(-((fan/2)**2))*(1-.85*held)],[.5+.5*cos(2*pi*p/29),arm*.7]];
      let sum=.25,tone=.25*.62; for(const [h,k] of crest){ sum+=k; tone+=h*k; }
      row.at(-1).tone=i>down?0:tone/sum;
    }
    if(course)for(let j=0;j<wide;j++) quad(course[j],course[j+1],row[j+1],row[j],i>down?ochre:sheen((course[j].tone+course[j+1].tone+row[j+1].tone+row[j].tone)/4));
    course=row;
  }
  // The trailing edges turn out and frame the inner gown. Swept hems
  // are deliberately asymmetrical, as in the view from the peristyle.
  for(const side of [-1,1]){
    const x=d=>218+side*d;
    const drop=side<0 ? 96 : 0;
    // Broad outer robe pools at the foot on either side of the narrow
    // pleats. The diagonal return falls much lower on the globe side.
    loft([[412,x(59),8,15,19],[491,x(60),10,19,41],[550,x(64),9,24,49],
      [602,x(66),7,24,55],[647,x(65),1,24,56],[690,x(63),-2,23,58],
      [809,x(66),-5,24,59],[932,x(71),-6,22,63],[960,x(73),-2,25,65],
      [982,x(76),0,29,68],[995,x(78),2,31,69],[1005,x(76),2,30,68]],light?12:24,gold,([u,v,z],a)=>{
        const t=(v-412)/593;
        const d=6*cos(a*4+3*t+side)+3*sin(7*a+5*t)+t**9*6*sin(a+v*.065);
        return [u+side*5*sin(t*8)+sin(a)*d,v,z+cos(a)*(d+8*t**15)];
      });
    // Folded edge over the vertical drapery, with a dark underside.
    const layers=[
      [439,43,63,63],[531,48,82,78],[568,36,91,81],
      [584+drop*.46,38,88,72],[605+drop,33,90,66],[610+drop,36,86,57]
    ];
    // Turn each edge of the cut fabric back into the supporting mass.
    function drape(rows,lip) {
      const n=light?6:14;
      let last;
      for(const [v,l,r,z] of rows) {
        const next=[];
        const t=lip ? (v-393)/164 : Math.min(1,(v-439)/(166+drop));
        for(let i=0;i<=n;i++) {
          const u=i/n;
          const h=lip ? v+t*(16-37*u+4*sin(9*u)) : v-(28*u+6*sin(4*u))*t;
          const depth=lip ? z-17*(1-u)**2+8*cos(4*pi*u+.68*t) : z+7*cos(10*u+1)-18*u*u;
          next.push([x(l+(r-l)*u),h,depth]);
        }
        next.unshift([x(l+12),next[0][1],z*.47]);
        next.push([x(r-14),next.at(-1)[1],z*.34]);
        if(last)for(let i=1;i<next.length;i++){
          const lining=i===1 || i===n+2 || v===rows.at(-1)[0];
          const tint=lining ? ochre : !lip ? gold : i===n+1 ? glint : gilding;
          quad(last[i-1],next[i-1],next[i],last[i],tint);
        }
        last=next;
      }
    }
    drape(layers,false);
    // The raised upper arms pull the sleeve into a high rolled lip.
    // A second, angular lip doubles back from the cuff below the elbow.
    loft([[386,x(103),49,10,14],[392,x(101),46,19,28],[407,x(95),32,34,53],
      [429,x(96),26,42,67],[458,x(96),18,49,72],[477,x(94),16,47,71],
      [499,x(94),12,47,69],
      [523,x(93),11,44,71],[536,x(92),12,44,74],
      [545,x(91),10,42,62],[552,x(86),6,31,48],
      [570,x(77),6,21,25]],light?14:36,gold,([u,v,z],a)=>{
        const t=(v-386)/184;
        const d=7*cos(5*a+t+.37*side)+4*sin(9*a+2*t)+3*cos(a*12+t*4);
        const puff=.55*sin(pi*t)*cos(4*pi*t+2*a);
        return [218+side*Math.min(side*(u-218)+side*(d+6*puff)*sin(a),119),v+(5+8*t)*sin(a+.5)-side*5*t,
          ((q)=>q<-6?-6+(q+6)*.25:q)(z+(side<0?8:0)+(d+9*puff)*cos(a))];
      });
    const cuff=[
      [393,61,110,42],[414,58,118,81],[470,53,113,94],
      [515,45,115,87],[543,37,116,85],[555,32,93,85],[557,35,87,68]
    ];
    drape(cuff,true);
    oval([x(67),409,8],[23,17,51],gold,0,10,6);
    oval([x(58),404,33],[9,11,9],glint,0,7,5);
    oval([x(84),392,50],[14,8,17],gilding,0,8,4);
    oval([x(100),389,55],[12,8,20],gold,0,8,4);
  }

  // Cast-in trim at the shoulder pins.
  for(const s of [-1,1]) {
    const x=d=>218+s*d;
    const inner=[x(63),404,40], pin=[x(59),402,40];
    rod(inner,[x(51),413,31],4,4,glint);
    if(!light){
      oval(pin,[8,9,6],gilding);
      oval([x(59),402,45],[4.5,4.5,3],glint,0,7,4);
      oval([x(54),409,-39],[9,8,6],gilding,0,8,5);
    }
  }

  const flesh=g.count();
  // Shoulders and upraised arms. The elbow on the globe side comes farther
  // forward. The opposite hand closes around the long, nearly vertical staff.
  loft([[360,217,2,16,14],[378,216,3,19,20],[392,216,2,21,24],
    [405,216,1,35,32],[419,216,2,63,38],[436,218,2,60,37]],light?12:24,ivory);
  for(const s of [-1,1]) {
    const x=d=>218+s*d;
    // In Jackson's view the shaft passes in front of the left elbow.
    const reach=s<0?111:55;
    const h=s<0?393:399;
    rod([x(60),427,8],[x(100),405,39],22,22,ivory,14);
    rod([x(100),405,39],[x(124),h,reach],22,17,ivory,14);
    oval([x(124),h,reach],[17.1,17.4,17.4],ivory);
    const elbow=[h,x(124),reach,17.3,17];
    const wrist=s<0?[304,101,117,12,12]:[296,355,78,12,12];
    loft([[wrist[0]-16,wrist[1],wrist[2],10,10],wrist,[323,x(s<0?120:139),reach+(s<0?4:11),13.5,14],
      [351,x(s<0?124:138),reach+(s<0?2:4),16,17],[374,x(s<0?126:134),reach,18,19],elbow],light?10:18,ivory);
    oval([wrist[1],wrist[0]-3,wrist[2]],[12,14,12],ivory,0,8,4);
  }
  loft([[265,108,117,10,11],[273,107,117,16,15],[283,105,118,16,16],
    [291,103,118,14,14],[300,101,117,12,12]],light?7:12,ivory);
  for(let i=0;i<4;i++) {
    // The open spaces under the ball separate the curled fingertips.
    const tip=[117+4*i,248-i*2,127-i*7];
    const bend=[109+4*i,269-i*2,127-i*7];
    rod([104+i*3,284,129-i*8],bend,4.6,4.1,ivory,6);
    rod(bend,tip,4.2,3.6,pale,6);
    if(!light)oval(bend,[4.2,4.3,4.2],ivory,0,6,3);
    oval(tip,[3.6,4.4,3.6],ivory,0,6,4);
  }
  rod([96,282,117],[97,263,120],6,5.4,ivory);
  rod([97,263,120],[101,247,122],5.45,4.4,ivory);
  oval([97,263,120],[5.6,5.4,5.4],ivory,0,6,3);
  oval([351,274,76],[15,29,16],ivory,.28);
  for(let i=0;i<4;i++) {
    const h=255+i*8.3;
    rod([352,h+6,85],[337,h+1,88],5.1,4.2,pale);
    oval([337,h+1,87],[5.4,4.7,5.4],ivory,0,7,4);
  }
  rod([357,265,85],[349,245,84],6.7,4.8,pale);
  oval([349,245,84],[4.9,5,5.6],ivory,0,7,3);
  rod([349,245,84],[340,237,78],4.9,4,pale);

  // Bare skin is smooth too, without the joints of the staff.
  g.carvedAlso=[flesh,g.count()];
  // Cuirass. Model the central eagle in relief above the arched girdle.
  loft([[404,217,0,26,17],[411,217,0,58,27],[415,217,0,63,40],[435,217,1,62,46],
    [455,217,3,61,55],[473,217,3,57,49],[492,217,1,52,39],
    [497,217,0,49,36]],light?16:32,ochre,([x,v,z],a)=>
      [x,v-17*Math.exp(-((a>pi?a-2*pi:a)**2)/.25)*Math.max(0,(v-455)/42),
       z+6*sin(4*a)**2*Math.max(0,cos(a))]);
  for(const s of [-1,1]){
    const x=d=>217+s*d;
    for(let i=0;i<4;i++){
      const p=[x(5),440+3*i,61];
      const q=[x(31),434+i*4,54];
      const r=[x(55),419+i*6,33];
      tri(p,q,[x(30),443+i*4,54],gold);
      tri(q,r,[x(30),443+i*4,54],gilding);
      rod(p,q,2.5,1.8,glint,5);
      rod(q,r,1.8,.5,glint,5);
    }
    // Overlapping shields follow the curved breastplate. The highlight
    // at the centre of each scale falls on the rounded lower edge.
    if(!light)for(let j=0;j<4;j++)for(let i=0;i<11;i++) {
      const a=.17+i*.094+(j%2)*.047;
      const v=448+6*j+6*sin(a);
      const p=(u,t,d)=>{
        const b=a+u, h=v+t;
        const z=3+(55-.41*(h-455))*cos(b)+6*sin(4*b)**2*cos(b);
        return [x((61-.26*(h-455))*sin(b)),h,z+d];
      };
      const ridge=p(0,5,3.8), point=p(0,9,2.2);
      const left=p(-.048,0,1), right=p(.048,0,1);
      const l=p(-.043,6,2), r=p(.043,6,2);
      tri(left,l,ridge,gilding);tri(l,point,ridge,glint);
      tri(right,ridge,r,gold);tri(r,ridge,point,gilding);
      tri(left,ridge,right,gold);
    }
    rod([217,478,53],[x(29),487,46],3,2.8,gilding);
    rod([x(29),487,46],[x(51),497,13],2.8,2.7,gold);
  }
  loft([[442,217,60,7,3],[446,217,61,10,5],[455,217,62,9,5],
    [461,217,62,6,4],[465,217,61,1,1]],light?8:14,glint);
  rod([217,446,59],[215,433,53],5,3,gilding);
  oval([214,433,54],[5,4.3,5],glint);
  tri([215,431,59],[208,434,59],[214,435,59],ochre);

  // The Phrygian cap and tied ribbon in the 1893 photograph.
  rod([347,1005,69],[333,64,78],4.4,3.7,ochre,12);
  rod([345,996,72],[331,65,81],1.2,1.1,gilding,6);
  oval([347,998,69],[6,9,6],gold,0,7,4);
  loft([[15,322,82,1,2],[18,324,82,9,8],[24,326,79,13,12],
    [37,333,77,12,16],[51,332,76,19,19],[62,330,77,25,23],
    [76,329,78,26,22],[80,329,78,23,19],[79,330,78,2,2]],light?10:18,gilding,
    ([x,v,z],a)=>[327+(x-327)*.84,v+(v>40?4*sin(a):0),z+cos(4*a)*1.8]);
  oval([321,24,91],[8,10,8],gold,.56);
  rod([314,65,81],[319,85,81],7,3,gold,6);
  // The ribbon is wider in plate 17. Let one twist open next to the pole.
  const ribbon=[[334,76,78,4],[331,121,83,6],[335,157,85,7],
    [346,182,79,7],[346,198,77,4],[339,224,78,2],[337,233,72,6]];
  for(let i=1;i<ribbon.length;i++){
    const edge=([x,v,z,w],s)=>[x+s*w*.61,v,z+s*(5+5*sin(v*.04))];
    const p=ribbon[i-1],q=ribbon[i];
    quad(edge(p,-1),edge(q,-1),edge(q,1),edge(p,1),i%2?gilding:gold);
  }

  // Globe, talons and eagle in the steep wing-up pose.
  oval([114,227,116],[27,27,27],gold,0,light?15:22,light?10:13);
  for(const s of [-1,1]) {
    rod([119+s*4,184,115],[116+s*8,201,116],3.5,3,ochre,6);
    rod([116+s*8,201,116],[115+s*12,204,123],3,1,gilding,6);
    const x=d=>119+s*d;
    const high=s<0?105:111;
    // The tip on the viewer's left rises higher. The primaries overlap.
    loft([[high,x(s<0?38:43),109,1,2],[high+4,x(s<0?37:41),108,4,6],
      [high+13,x(s<0?33:35),108,6,10],
      [133,x(27),109,7,15],[148,x(21),109,8,15],
      [162,x(15),112,9,13],[177,x(8),114,7,8],[182,x(7),114,2,5]],
      light?7:12,gilding,([u,v,z],a)=>[u,v-2*sin(a)*s,z]);
    if(!light)for(let i=0;i<6;i++){
      const q=[x((s<0?39:43)-i*1.35),high+3+i*3,114-i*3];
      rod([x(21+i*.25),146+i*1.1,122-3*i],q,2.85,.74,i%2?gold:gilding,5);
    }
  }
  oval([119,171,115],[10,19,12],gilding,.1,10,6);
  if(!light)for(const s of [-1,1]) {
    oval([120+5*s,152,126],[1.2,1.1,1.2],recess,0,5,3);
    // The feet bridge the narrow gap below the body.
    for(let i=-1;i<=1;i++)
      rod([116+s*8,200,116],[116+s*(10+3*i),205,127-i],1.1,.55,gold,5);
  }
  oval([120,153,122],[6.8,8.3,8.5],glint);
  rod([120,153,127],[126,156,135],4,1,ochre);
  rod([118,181,111],[124,197,94],5,7,ochre);

  // Greek profile. Change the cheek and jaw sections separately so that
  // the brows cast a shadow above the shallow eye sockets in side light.
  loft([[292,213,0,14,15],[299,213,1,25,26],[307,213,2,31,31],
    [317,213,3,31,33],[326,213,4,30,34],[330,213,4,30,34],
    [334,213,3,30,33],[339,213,3,29,34],[345,213,4,28,34],
    [351,213,5,26,33],[358,213,6,24,32],[365,213,8,22,29],
    [371,213,14,18,24],[376,213,19,13,20],[380,213,22,8,13],
    [381,213,20,2,6]],light?16:34,ivory,([x,v,z],a)=>{
      const f=Math.max(0,cos(a));
      const hollow=Math.exp(-(((Math.abs(x-213)-12)/7)**2+((v-334)/4)**2));
      return [x,v,z+(5.5*sin(a)**2-3.5*hollow)*f];
    });
  for(const s of [-1,1]){
    const x=d=>213+s*d;
    oval([x(29),339,3],[4.8,10,6],warm,0,8,5);
    oval([x(13),329,33],[10,2,3],ivory,.1*s);
    oval([x(13),333,32],[8.5,3.2,4],recess,.095*s);
    oval([x(13),335,33],[7.6,2.6,4],pale,.075*s);
    if(!light){
      oval([x(12.3),335,36.6],[1.9,1.95,.88],recess);
      rod([x(5),335,36.4],[x(12),332,37],.7,1.15,warm,6);
      rod([x(12),332,37],[x(21),333,33],1.15,.5,warm,6);
    }
    rod([x(5),335,36.4],[x(12),337.1,36.6],.5,1,pale,6);
    rod([x(12),337.1,36.6],[x(21),333,33],1,.5,ivory,6);
    oval([x(4.55),350,38.6],[2.85,3,3.6],ivory,.24*s);
    if(!light)oval([x(4.1),351.6,40.7],[1.6,.82,.76],recess);
    oval([x(4.0),358.9,37.6],[6.1,1.68,3],warm,-s*.11);
    rod([213,360.3,40.5],[x(9.8),359.7,38],.58,.42,recess,6);
  }
  loft([[324,213,36,2,1],[330,213,36,2.9,4],[342,213,37,3.1,7.1],
    [348,213,39,4,7.2],[350,213,39,4.5,6],[353,213,39,2,2]],light?8:12,pale);
  oval([213,361.7,37.8],[8.6,2.4,3],ivory);

  // Hair parted at the forehead, bound into a knot and crowned with laurel.
  oval([213,316,-9],[35,33,32],ochre,0,16,9);
  oval([213,298,-5],[27,16,32],gilding,0,12,7);
  oval([213,319,-32],[20,23,20],gold,0,14,8);
  // Plate 17: loose short locks all over the back of the head, inside the laurel.
  const locks=light?11:58;
  for(let i=0;i<locks;i++){
    const t=(i+.5)/locks, r=Math.sqrt(t), a=i*2.39996;
    const u=31*r*sin(a), v=27*r*cos(a), z=-8-36*Math.sqrt(Math.max(0,1-.86*r*r));
    oval([213+u,317+v,z],light?[11,10,7]:[4.3+1.6*((i*7)%3),5.8,5],[gold,gilding,ochre,gold,glint][(i*3)%5],a+.9*(i%2?1:-1),light?8:7,light?5:4);
  }
  for(const s of [-1,1]){
    const x=d=>213+s*d;
    oval([x(29),323,16],[8.5,16,12],gold,.22*s,9,6);
    for(let j=0;j<5;j++){
      const u=14+j*3.4;
      oval([x(u),304+j*5,31-j*2.4],[17-j,6.8,7],j%2?gilding:gold,-s*.55,10,5);
      oval([x(30),310+j*6,1-j],[7,11,23],gold,-s*.23);
    }
    oval([x(17),293,10],[15,9,23],gold,s*.2);
    for(let j=0;j<6;j++){
      const z=12-6*j, v=320-4.5*j;
      oval([x(36-j*.8),v,z],[4.5,11,4.8],j%2?gilding:glint,s*(.6-.15*j),7,4);
    }
    oval([x(30),294,6],[3.8,11,3.3],gilding,s*.31);
    oval([x(24),292,12],[3.3,10,3.3],glint,-s*.21);
  }
  // Diadem in front of the parted hair. Fold each leaf away from the
  // band so the two ranks read edge-on as well as from the water.
  const arc=(i,h=0,r=0)=>[213+(35+r)*sin(i),296+6*sin(i)**2+h,2+(35+r)*cos(i)];
  let p=arc(-pi);
  for(let j=1;j<=24;j++){
    const q=arc(pi*(j/12-1));
    rod(p,q,3,3,gilding);
    if(j>6&&j<18){
      const a=pi*(j/12-1);
      const s=a<0?-1:1;
      for (const d of [-1,1]) {
        const root=arc(a,0,1), tip=arc(a+.21*s,d*10,5);
        const left=arc(a+.03*s,d*6,4), right=arc(a+.18*s,d*4,4);
        const ridge=arc(a+.105*s,d*5,6.5);
        quad(root,left,tip,ridge,gilding);
        quad(root,ridge,tip,right,glint);
      }
      if(!light) {
        rod(arc(a,0,1),arc(a,0,5),2.6,2.2,ochre);
        oval(arc(a,0,5),[1.8,1.8,1.8],pale,0,7,4);
      }
    }
    p=q;
  }
}
