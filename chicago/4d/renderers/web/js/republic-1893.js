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
  const gold='#d49331', glint='#ffe096', gilding='#eab351', ochre='#a96c24';
  const ivory='#ecd5ac', pale='#fae3bf', warm='#cdab7a', recess='#845133';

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

  // Square pier with a flared foot, recessed shaft, cornice and metal step.
  const courses=[
    [1424,200,'#9b886e'],[1408,200,'#bfaf95'],[1405,200,'#ddcdb1'],[1365,200,'#fbedd7'],
    [1363,196,'#bfa686'],[1363,178,'#e4d0b1'],[1338,178,'#fae8c9'],
    [1334,174,'#f7e6c8'],[1329,166,'#f2dfc1'],[1321,161,'#eedcc1'],
    [1308,158,'#f1e0c7'],[1123,141,'#ad9876'],[1119,145,'#ebdaba'],
    [1114,145,'#bfa681'],[1111,142,'#f4dfbd'],[1086,142,'#bca47f'],
    [1083,148,'#e7cc9a'],[1080,148,'#a99277'],[1080,152,'#eddebe'],
    [1077,152,'#d8c4a6'],[1074,159,'#b59870'],
    [1069,165,'#f2e1bf'],[1055,165,'#aa885c'],[1054,171,'#ebd9b9'],
    [1048,171,'#fff1d7'],[1046,168,'#ae712c'],[1046,148,'#90622e'],
    [1020,148,'#c28b3c'],[1018,144,'#895427'],[1017,140,'#c48938'],
    [1004,140,'#ecc064']
  ];
  const square=(v,r)=>[[-r,r],[r,r],[r,-r],[-r,-r]].map(([x,z])=>[218+x,v,z]);
  for(let i=1;i<courses.length;i++){
    const a=square(...courses[i-1]),b=square(...courses[i]);
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      quad(a[j],a[k],b[k],b[j],courses[i-1][2]);
    }
  }
  quad(...square(1004,140),'#c58a32');
  if (!light) {
    // Jackson's frontal view has a fine broken shadow below the projecting
    // cornice. Keep the broad tapered faces beneath it plain.
    for (let j=0;j<4;j++) {
      const a=j*pi/2;
      for (let i=-14;i<=14;i++) {
        const u=i*10.7;
        g.box(point([218+u*cos(a)+159*sin(a),1072,159*cos(a)-u*sin(a)]),
          [6.5*m,5*m,8*m],'#efdbb6',a);
      }
    }
  }

  // A finely pleated chiton and the broader outer folds of the mantle.
  // Pull out the central right knee and bunch the hem on the top step.
  const dress=[
    [448,218,1,46,31],[483,218,1,48,35],[513,218,1,47,37],
    [543,218,2,53,41],[586,218,1,63,47],[620,218,2,67,51],
    [672,218,1,65,51],[731,219,1,64,54],[790,220,0,67,50],
    [912,221,0,70,51],[963,219,0,76,57],[991,217,0,85,62],
    [1005,218,0,94,68]
  ];
  loft(dress,light?44:80,gilding,([x,v,z],a)=>{
    const u=(v-448)/557;
    const fold=cos((light?14:22)*a+u+1.3*sin(6*u+2*a));
    const ripple=fold*(2+u*3);
    const knee=Math.exp(-(((x-248)/19)**2+((v-746)/74)**2));
    return [x+sin(a)*ripple,v,z+cos(a)*(ripple+10*knee)];
  });
  loft([[478,218,0,49,39],[497,217,0,50,43],[534,215,2,54,46],
    [560,216,4,57,49],[577,216,5,61,51],[588,213,4,63,49],
    [594,216,3,58,42],[590,218,0,55,35]],light?32:66,gold,([x,v,z],a)=>{
    const u=(v-478)/116;
    const k=(3+2*u)*cos((light?11:18)*a+sin(5*u+3*a));
    return [x+k*sin(a),v+u*(16*cos(2*a+.72)+6*cos(5*a)),z+k*cos(a)];
  });
  // The back hangs from two pins. The horizontal folds sink deepest
  // between the shoulders, then straighten out well above the hem.
  const rows=[387,399,409,418,432,444,462,479,505,531,562,594,639,695,766,893,974,1005];
  let prev;
  const across=light?20:44;
  for(const [i,v] of rows.entries()){
    const row=[];
    const t=(v-390)/615;
    for(let j=0;j<=across;j++){
      const a=-2.44+4.88*j/across;
      const gather=Math.exp(-((a*a)/.45));
      const ripple=4*sin(7*a+t)+2*sin(13*a-2*t);
      const r=70+26*t+8*t*t+ripple-17*gather*(1-t);
      const depth=61+9*t+ripple+(i%2?11:-3)*gather*(1-t);
      // Tuck the first course under the collar and the shoulder clasps.
      const drop=(30+96*sin(pi*t))*gather+11*(1-cos(a));
      const tuck=i===0?.41:i===1?.84:1;
      row.push([218+r*tuck*sin(a),v+drop*(1-t),-depth*tuck*cos(a)]);
    }
    if(prev) for(let j=0;j<across;j++){
      const fold=Math.abs(j-across/2) < across/8 && i<12;
      quad(prev[j],prev[j+1],row[j+1],row[j],fold && i%2 ? gilding : gold);
    }
    prev=row;
  }
  // The trailing edges turn out and frame the inner gown. Swept hems
  // are deliberately asymmetrical, as in the view from the peristyle.
  for(const side of [-1,1]){
    const x=d=>218+side*d;
    loft([[412,x(59),8,15,19],[491,x(60),10,19,41],[550,x(64),9,24,49],
      [602,x(66),7,24,55],[647,x(65),1,24,56],[690,x(63),-2,23,58],
      [809,x(66),-5,24,59],[932,x(71),-6,22,63],[974,x(77),-4,26,68],
      [994,x(82),1,29,68],[1005,x(81),2,32,70]],light?14:28,gold,([u,v,z],a)=>{
        const t=(v-412)/593;
        const d=5*cos(a*4+3*t+side)+2*sin(7*a+5*t);
        return [u+side*5*sin(t*8)+sin(a)*d,v,z+cos(a)*d];
      });
    // The deep returns and rolled hems around the upper arms.
    loft([[386,x(103),53,9,13],[392,x(98),49,20,26],[406,x(92),33,35,51],
      [429,x(92),26,46,67],[458,x(92),18,50,72],[499,x(93),12,48,69],
      [534,x(94),12,43,63],[551,x(96),9,35,52],[566,x(90),8,20,33],
      [573,x(84),6,8,12]],light?18:36,gilding,([u,v,z],a)=>{
        const t=(v-386)/187;
        const d=9*cos(6*a+t+.37*side)+5*sin(10*a-t);
        return [u+d*sin(a),v+(5+9*t)*sin(a+.5)-side*7*t,z+(side<0?8:0)+d*cos(a)];
      });
    loft([[399,x(66),36,8,9],[417,x(63),48,13,10],[467,x(63),58,16,14],
      [521,x(67),64,21,16],[550,x(68),66,29,16],[558,x(65),58,26,11],
      [565,x(65),37,18,8]],light?12:24,gilding,([u,v,z],a)=>{
        const t=(v-399)/166;
        return [u+side*6*t,v+17*t*sin(a+side*2),z+7*cos(4*a+1.8*t)];
      });
    const edge=[[101,398,78],[108,416,86],[111,453,87],[110,506,81],[116,529,77],[113,540,71]];
    for(let i=1;i<edge.length;i++){
      const [a,b,c]=edge[i-1], [u,v,w]=edge[i];
      rod([x(a),b,c],[x(u),v,w],3,3,glint,6);
    }
    oval([x(67),409,8],[23,17,51],gold,0,10,6);
    oval([x(58),404,33],[9,11,9],glint,0,7,5);
    oval([x(84),392,50],[14,8,17],gilding,0,8,4);
    oval([x(100),389,55],[12,8,20],gold,0,8,4);
  }

  // Cast-in trim at the shoulder pins and the broad folds on the back.
  for(const s of [-1,1]) {
    const x=d=>218+s*d;
    const inner=[x(63),404,40], pin=[x(59),402,40];
    rod(inner,[x(51),413,31],4,4,glint);
    if(!light){
      oval(pin,[8,9,6],gilding);
      oval([x(59),402,45],[4.5,4.5,3],glint,0,7,4);
      oval([x(54),409,-39],[9,8,6],gilding,0,8,5);
    }
    for(const [j,v] of [463,503,551,602].entries()){
      const count=light?4:8;
      let previous;
      for(let k=0;k<=count;k++){
        const t=k/count;
        const p=[x((47-4*j)*t),v-(v-411-20*j)*t*t,-72+28*t*t];
        if(k)rod(previous,p,4*(1-.65*(t-1/count)),4*(1-.65*t),gilding,6);
        previous=p;
      }
    }
  }

  // Shoulders and upraised arms. The elbow on the globe side comes farther
  // forward. The opposite hand closes around the long, nearly vertical staff.
  loft([[360,217,2,16,14],[378,216,3,19,20],[392,216,2,21,24],
    [405,216,1,35,32],[419,216,2,63,38],[436,218,2,60,37]],light?12:24,ivory);
  for(const s of [-1,1]) {
    const x=d=>218+s*d;
    const reach=s<0?111:72;
    const h=s<0?393:399;
    rod([x(60),427,8],[x(100),405,39],22,22,ivory,14);
    rod([x(100),405,39],[x(124),h,reach],22,17,ivory,14);
    oval([x(124),h,reach],[17.1,17.4,17.4],ivory);
    const elbow=[h,x(124),reach,17.3,17];
    const wrist=s<0?[304,103,117,12,12]:[296,353,78,12,12];
    loft([[wrist[0]-16,wrist[1],wrist[2],10,10],wrist,[323,x(122),reach+4,13.5,14],
      [351,x(125),reach+2,16,17],[374,x(126),reach,18,19],elbow],light?10:18,ivory);
    oval([wrist[1],wrist[0]-3,wrist[2]],[12,14,12],ivory,0,8,4);
  }
  oval([109,288,118],[14,30,15],ivory,-.3);
  for(let i=0;i<4;i++) {
    const tip=[115+5*i,247-i*2,129-i*7];
    rod([110+i*3,285,130-i*8],tip,4.4,3.6,pale,7);
    oval(tip,[3.6,4.4,3.6],ivory,0,6,4);
  }
  rod([99,285,117],[100,247,122],6,4.6,ivory);
  oval([351,274,76],[15,29,16],ivory,.19);
  for(let i=0;i<4;i++) {
    const h=255+i*8.3;
    rod([352,h,85],[337,h+1,88],5.1,4.2,pale);
    oval([337,h+1,87],[5.4,4.7,5.4],ivory,0,7,4);
  }
  rod([357,265,85],[349,245,84],6.7,4.8,pale);
  rod([349,245,84],[340,237,78],4.9,4,pale);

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
    // Chased scales on either side of the central medallion.
    if(!light)for(let j=0;j<4;j++)for(let i=0;i<9;i++) {
      const a=.21+i*.118+(j%2)*.055;
      const v=450+6*j+7*sin(a);
      const z=3+(55-.41*(v-455))*cos(a)+6*sin(4*a)**2*cos(a);
      oval([x((61-.26*(v-455))*sin(a)),v,z],[3.5,4,2.4],gilding,0,5,3);
    }
    rod([217,478,53],[x(29),487,46],3,2.8,gilding);
    rod([x(29),487,46],[x(51),497,13],2.8,2.7,gold);
  }
  oval([217,452,61],[10,12,5],glint);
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
    ([x,v,z],a)=>[x,v+(v>40?4*sin(a):0),z+cos(4*a)*1.8]);
  oval([321,24,91],[8,10,8],gold,.56);
  rod([314,65,81],[319,85,81],7,3,gold,6);
  const ribbon=[[334,76,78],[334,121,84],[340,157,85],[351,182,79],[344,211,69],[337,233,72]];
  for(let i=1;i<ribbon.length;i++){
    const p=ribbon[i-1],q=ribbon[i];
    quad(p,q,[q[0]+6,q[1]-1,q[2]+7],[p[0]+6,p[1]-1,p[2]+7],i%2?gilding:gold);
  }

  // Globe, talons, eagle in the steep wing-up pose. Individual primaries
  // fan away from the wrist, with a lower course of shorter coverts.
  oval([114,227,116],[27,27,27],gold,0,light?15:22,light?10:13);
  for(const s of [-1,1]) {
    rod([119+s*4,184,115],[116+s*8,201,116],3.5,3,ochre,6);
    rod([116+s*8,201,116],[115+s*12,204,123],3,1,gilding,6);
    const x=d=>119+s*d;
    const shoulder=[x(7),172,118];
    const wrist=[x(23),139,115];
    tri(shoulder,[x(14),179,108],[x(34),131,99],gold);
    tri(shoulder,[x(34),131,99],wrist,gilding);
    rod(shoulder,wrist,6,6,gold,9);
    for(let i=0;i<8;i++){
      const p=[x(18+i*.9),152+i*.38,119-3*i];
      const q=[x(45-.8*i),103+i*4,117-4*i];
      rod(p,q,4.5,1.1,i%2?gold:gilding,6);
      if(!light)rod([x(11),166,122-2*i],[x(28+i),127+i*4,121-3*i],4,1.5,gilding,6);
    }
  }
  oval([119,171,115],[10,19,12],gilding,.1,10,6);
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
  for(let i=0;i<(light?7:11);i++){
    const a=i*2*pi/(light?7:11);
    oval([213+13*sin(a),318+17*cos(a),-40],[7,12,10],gilding,-a);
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
