// Surviving skyline sites checked against the Historic Resources Survey.
// Building ID, local east/north, estimated crown height, core width/depth
// and optional setback, pyramid, opera block, temple or cupola profile.
// MIDCITY.md lists the paired survey and landmark records.
export const midcity=[
  [369520,1093,-1903,30,36,22],
  [814972,1087,-1783,40,45,14],
  [367873,946,-1741,65,47,35],
  [870406,783,-1564,31,28,54],
  [814942,698,-1552,46,18,36],
  [814933,742,-1527,36,21,68],
  [814916,1025,-1451,36,49,34],
  [814911,568,-1435,40,27,35],
  [364630,1082,-1393,49,48,22],
  [814896,693,-1334,53,19,26],
  [814894,738,-1320,50,19,22],
  [814892,693,-1312,42,19,14],
  [814856,373,-1147,40,27,14],
  [814852,319,-1137,36,28,17],
  [362038,736,-1127,65,23,43],
  [868404,529,-1123,66,28,28],
  [814824,736,-1062,78,20,43],
  [360441,690,-1026,66,22,111],
  [360459,652,-1014,26,28,8],
  [814809,735,-1009,37,21,52],
  [815090,652,-988,77,28,41],
  [360610,256,-984,44,43,28],
  [358653,944,-931,72,31,17],
  [814761,882,-920,73,40,35],
  [258603,1078,-907,69,48,50],
  [814750,935,-877,38,47,22],
  [358774,503,-852,55,47,50],
  [358766,556,-852,145,35,49,'S'],
  [358801,403,-851,78,88,46],
  [358735,813,-828,57,27,12],
  [358356,183,-782,44,41,52],
  [814688,395,-780,77,25,49],
  [814680,627,-778,76,49,58],
  [358289,676,-776,63,40,52],
  [357799,1075,-765,81,49,55],
  [814667,910,-717,91,85,69],
  [881849,1084,-711,54,31,21],
  [814621,1017,-642,50,49,20],
  [814619,1073,-642,63,45,20],
  [814597,1075,-592,47,42,16],
  [815036,930,-572,38,51,22],
  [868399,488,-563,138,27,37,'S'],
  [355637,35,-464,166,53,109,'O'],
  [355670,-101,-464,99,59,109],
  [355586,607,-435,173,23,50,'T'],
  [355584,540,-434,83,54,50],
  [355588,487,-433,138,25,49,'S'],
  [355623,152,-431,63,40,50],
  [868623,933,-430,88,42,40],
  [355497,1074,-423,76,44,26],
  [814516,803,-416,62,21,14],
  [354383,903,-325,60,94,106],
  [837879,518,-323,66,87,100],
  [814415,359,-216,141,22,38,'P'],
  [814395,755,-214,80,36,50],
  [352770,991,-80,86,17,38],
  [352805,357,-77,105,22,40,'S'],
  [352495,495,-27,156,40,41,'S'],
  [352271,1039,28,56,14,26],
  [352220,1143,32,85,19,37],
  [868606,1141,110,121,19,55,'S'],
  [351612,1070,131,89,39,34,'C'],
  [339927,1186,932,110,39,30,'S'],
  [880975,1113,755,34,21,32],
  ['Old St Mary',1016.786,-1820.022,30.8,36.58,25.6,'M']
];

// These distant shells never take part in walking, terrain or picking
// individual buildings. Contiguous vertical bays have no overlaid glazing.
export function silhouette([id,,,h,w,d,form],block,quad,pos,light) {
  const slate=0x434446, stone=0xada191;
  if(form==='M') {
    // Registered 1871 nave and transept. Keep the twin spires visible
    // in both the 1899 and 1955 views after rededication.
    const gable=(x,width,y,depth,z,flip)=>{
      const p=(a,b,c)=>flip?pos(x-b,y+a,c):pos(x+a,y+b,c);
      for(const s of [-1,1]) {
        const a=p(-s*width/2,s*depth/2,12.7),b=p(s*width/2,s*depth/2,12.7);
        const c=p(s*width/2,0,z),e=p(-s*width/2,0,z);
        quad(b,a,e,c,slate);
        quad(p(s*width/2,-s*depth/2,12.7),b,c,c,stone);
      }
    };
    block(-5.29,0,-3,26,21.3,15.7,stone);
    block(13,0,-3,10.58,25.6,15.7,stone);
    gable(-5.29,26,0,21.3,24.7,false);
    gable(13,25.6,0,10.58,23.2,true);
    for(const y of [-5.7,5.7]) {
      block(-17.79,y,-3,2.4,2.4,20.7,stone);
      block(-17.79,y,17.7,2.2,2.2,3.6,0x84796d);
      block(-17.79,y,21.3,2.5,2.5,9.5,slate,.018);
    }
    return;
  }
  const face=[0x685d55,0x777368,0x806d60,0x73655e,0x887f71,0x62605b][id%6];
  const trim=[0x837868,0x928573,0x978671,0x8c8376][id%4];
  const base=h*(!form?1:form==='C'?.81:form==='O'?.49:form==='T'?.53:.60);
  // Model the cornice against the wall, leaving adjoining facades clear.
  const wx=w/2,dy=d/2;
  for(const s of [-1,1]) {
    const steps=light?3:5;
    for(let j=0;j<steps;j++) {
      const a=s*(j/steps-.5),b=s*((j+1)/steps-.5);
      const color=j%2?face:trim;
      quad(pos(s*wx,a*d,-4),pos(s*wx,b*d,-4),pos(s*wx,b*d,base-1),pos(s*wx,a*d,base-1),color);
      quad(pos(-a*w,s*dy,-4),pos(-b*w,s*dy,-4),pos(-b*w,s*dy,base-1),pos(-a*w,s*dy,base-1),color);
    }
  }
  block(0,0,base-1,w+.38,d+.38,1,trim);
  if(!form)return;
  const rise=h-base;
  if(form==='O') {
    block(0,0,base,w*.84,d*.41,rise*.92,face);
    block(0,0,h-.08*rise,w*.78,d*.38,rise*.08,trim);
  } else if(form==='C') {
    block(0,0,base,14,14,.64*rise,trim);
    block(0,0,base+.64*rise,14,14,.36*rise,face,.34);
  } else {
    const spire=form==='T', peak=form==='P';
    const b=spire?.29:peak?.66:.86;
    block(0,0,base,.73*w,.7*d,rise*b,face);
    if(spire)block(0,0,base+rise*b,12,12,rise*(1-b),slate,.03);
    else block(0,0,base+rise*b,.57*w,.52*d,rise*(1-b),trim,peak?.12:.93);
  }
}
