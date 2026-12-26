/** Chicago Rapid Transit, South Side Elevated. Chart 752 crossing readings,
 * July equipment limits and estimated station arrangements in RAIL-SERVICE.md.
 * X is east. Z increases south, i.e. minus project northing. */
import {shop,trip} from './rail-kit-1933.js';
import {PACES,speedStep,runTo,controlWords} from './land-drive-1933.js';

const stations=[
  [923,2137,'12th','Roosevelt Road','ROOSEVELT ROAD'],
  [932,3199,'18th','18th Street','18TH ST'],
  [933,3743,'22nd','Cermak Road · 22nd Street','CERMAK ROAD'],
  [938,4569,'26th','26th Street','26TH ST'],
  [942,4977,'29th','29th Street','29TH ST'],
  [945,5382,'31st','31st Street','31ST ST'],
  [950,5791,'33rd','33rd Street','33RD ST'],
  [954,6183,'35th','35th Street','35TH ST'],
  [963,6997,'39th','Pershing Road · 39th Street','PERSHING ROAD']
];
const crossStreets=[2137,2334,2531,2948,3199,3457,3594,3743,3951,4162,4373,
  4569,4822,4977,5246,5382,5583,5791,5987,6183,6348,6442,6593,6692,6794,6997];
const sides=[-1,1], first=stations[0][1],last=stations.at(-1)[1];
const iron=0x3b403d, dark=0x252624, steel=0x656255, nickel=0xbeb8a6,
  brown=0x634639, maple=0xd49145, oak=0x8e6846, aged=0x84735c,
  enamel=0x233c43, ivory=0xefdbb3, brass=0xbb9756;
const pitch=3.63, rail=7.25, floor=1.09, platform=rail+floor;
const length=566*.0254,half=104*.0254/2,roof=152*.0254;
const gate=6.258,centre=22.75,door=centre+gate;

function axis(z){
  for(let j=1;j<stations.length;j++){
    const [e,a]=stations[j-1],[f,b]=stations[j];
    if(z<=a+55)return e;
    if(z<b-55)return e+(f-e)*(z-a-55)/(b-a-110);
  }
  return stations.at(-1)[0];
}

// Reversing pockets at the ends of the simulated district. Each train
// remains on the rails on its return leg. The centre road stays express.
function road(z,side) {
  const t=Math.max(0,Math.min(1,Math.max(first-z-42,z-last-56)/46));
  return axis(z)+pitch*side*(1-t*t*(3-2*t));
}

function viaduct(ground,base,make,light,footprints){
  const meshes=[];
  const cuts=[first-148,last+137,first-42,first-88,last+56,last+102,...stations.flatMap(([,z])=>[z-55,z+55])];
  const crossings=[...crossStreets];
  const columns=[cuts[0],cuts[1]];
  for(const z of crossings) columns.push(z-11,z+11);
  columns.sort((a,b)=>a-b);
  const supports=[];
  for(let i=0;i<columns.length-1;i++){
    const a=columns[i],b=columns[i+1],count=b-a===22?1:Math.ceil((b-a)/16);
    for(let j=0;j<count;j++)supports.push(a+(b-a)*j/count);
  }
  supports.push(columns.at(-1));
  const divisions=[...new Set([...cuts,...supports])].sort((a,b)=>a-b);
  // Short sections let frustum and shadow culling discard distant steelwork.
  for(let start=0;start<divisions.length-1;start+=24){
    const {bar,box,frame,quad,finish}=make();
    for(let i=start;i<Math.min(start+24,divisions.length-1);i++) {
      const z=divisions[i],end=divisions[i+1],len=end-z,e=axis(z);
      frame((x,h,t)=>[axis(z+t)+x,base+h,z+t]);
      if(supports.includes(z)) {
        box(0,rail-.99,0,11.1,.62,.39,iron);
        box(0,rail-1.32,0,11.16,.07,.49,steel);
        for(const s of sides){
          const x=4.54*s,y=ground(e+x,-z)-base,h=rail-1.3-y;
          box(x,h/2+y,0,.34,h,.38,iron);
          box(x,.37+y,0,.64,.74,.68,steel);
          box(x,.8+y,0,.49,.14,.48,iron);
          bar([x,rail-2.94,0],[x-s*1.67,rail-1.27,0],.12,iron);
          if(!light){
            for(const t of sides)box(x+t*.185,h/2+y,0,.057,h,.45,steel);
            box(x,rail-1.57,0,.54,.47,.54,steel);
          }
          const a=e+x;
          footprints.push({id:'crt_bent_'+i+'_'+s,clearAbove:true,top:base+rail-1.22,
            pts:[[a-.32,-z-.34],[a-.32,-z+.34],[a+.32,-z+.34],[a+.32,-z-.34]]});
        }
      }
      for(const s of sides) {
        box(5.13*s,rail-.475,len/2,.205,.65,len,iron);
        box(5.13*s,rail-.803,len/2,.43,.064,len,steel);
        box(1.791*s,rail-.51,len/2,.255,.64,len,iron);
        if(!light)bar([s*5,rail-.77,0],[s*1.8,rail-.77,len],.078,steel);
      }
      // Timber cross ties run below six rails and their adjacent third rails.
      const count=Math.ceil(len/(light?1.42:.77));
      for(let k=0;k<count;k++){
        const t=len*(k+.5)/count;
        quad([-5.28,rail-.14,t-.124],[-5.28,rail-.14,t+.124],
          [5.28,rail-.14,t+.124],[5.28,rail-.14,t-.124],k%3?aged:brown);
        if(!light)quad([-5.28,rail-.14,t-.124],[-5.28,rail-.296,t-.124],
          [5.28,rail-.296,t-.124],[5.28,rail-.14,t-.124],brown);
      }
      for(const shift of [0,-pitch,pitch]){
        const terminal=z<first-42||end>last+56;
        if(shift===0&&terminal)continue;
        const segments=terminal?Math.ceil(len/3.3):1;
        for(let j=0;j<segments;j++){
          const a=j*len/segments,b=(j+1)*len/segments;
          const x=t=>road(z+t,Math.sign(shift))-axis(z+t);
          if(shift<0&&x(a)===0&&x(b)===0)continue;
          for(const s of sides){
            const p=x(a)+s*.7175,q=x(b)+s*.7175;
            quad([p-.043,rail,a],[q-.043,rail,b],[q+.043,rail,b],[p+.043,rail,a],nickel);
            quad([p,rail,a],[p,rail-.148,a],[q,rail-.148,b],[q,rail,b],steel);
          }
          if(!terminal)box(shift+(shift>0?-1.13:1.13),rail+.043,(a+b)/2,.118,.146,b-a,steel);
        }
      }
    }
    meshes.push(finish('crt-viaduct-'+start));
  }
  return meshes;
}

function station(row,base,make,light,stops,decks,footprints){
  const [e,z,key,name,lettering]=row;
  const {box,bar,label,quad,frame,finish}=make();
  frame((x,h,t)=>[e+x,base+h,z+t]);
  const plan=(x,t,w,d)=>[[x-w/2,t-d/2],[x+w/2,t-d/2],[x+w/2,t+d/2],[x-w/2,t+d/2]]
    .map(([u,v])=>[e+u,-z-v]);
  const deck=(id,x,t,w,d,h,thickness,color,kind='platform')=>{
    box(x,h-thickness/2,t,w,thickness,d,color);
    const surface={id:id+':'+decks.length,kind,y:base+h,pts:plan(x,t,w,d),noFall:true,allowUnder:true};
    decks.push(surface);
    return surface;
  };
  const mezz=3.72, middle=17.04, upper=19.65, top=28.61;
  deck('crt_'+key+'_mezz',0,(middle+upper)/2,20.25,upper-middle,mezz,.23,aged);
  // The mezzanine below the tracks connects both directions. Align the
  // mouth of each stair with the south sidewalk at the crossing.
  for(const s of sides){
    const id='crt_'+key+(s<0?'_s_1933':'_n_1933');
    const x=9*s;
    const stop={id,name:name+(s<0?' · southbound':' · northbound'),
      e:e+s*5.94,n:-z-door,y:base+platform,yaw_deg:s<0?90:270,allowUnder:true};
    stops.push(stop);
    deck(id,x,8.2,2.42,3.6,.083,.108,0xa09480);
    for(const [a,h,b,y,count] of [[10,.083,middle,mezz,22],[upper,mezz,top,platform,28]]){
      const d=(b-a)/count;
      for(let i=0;i<count;i++) {
        const t=a+d*(i+.5),H=h+(y-h)*(i+1)/count;
        deck(id,x,t,2.22,d,H,.247,i%2?0x998068:0x8c7259,'step');
        if(!light)box(x,H-.025,t-d/2-.008,2.22,.049,.027,steel);
      }
      for(const u of sides) {
        const v=x+u*1.055;
        bar([v,h+.185,a],[v,y+.163,b],.114,iron);
        bar([v,h+1.056,a],[v,y+1.028,b],.043,brass);
        for(let k=0;k<=count;k+=light?4:2){
          const t=k/count;
          box(v,h+(y-h)*t+.577,a+(b-a)*t,.053,1.04,.052,iron);
        }
      }
    }
    // A deep enamel fascia at the street identifies the station below
    // the platform. Street-facing raised lettering follows the gate signs.
    box(x,3.24,10.04,2.626,.595,.12,enamel);
    for(const u of sides){
      box(x+u*1.185,1.61,10.04,.083,3.217,.096,iron);
      box(x,3.24+u*.27,10.04,2.607,.032,.132,ivory);
    }
    frame((a,h,b)=>[e+x-b,base+h,z+10.04+a]);
    const signWidth=Math.min(2.38,lettering.length*.178);
    label(-.064,3.119,-signWidth/2,-1,lettering,.234,signWidth);
    frame((a,h,b)=>[e+a,base+h,z+b]);
    // Ticket office faces the stair and fits beneath the outside girder.
    box(s*7.014,mezz+.616,16.348,1.41,1.231,1.365,brown);
    box(s*7.014,mezz+1.227,16.417,1.542,.095,1.456,oak);
    box(s*7.014,mezz+2.231,16.35,1.59,.153,1.61,iron);
    for(const u of sides)for(const v of sides)
      box(s*7.014+u*.641,mezz+1.69,16.348+v*.584,.094,1.01,.094,maple);
    for(let j=-2;j<=2;j++)box(s*7.014+j*.174,mezz+1.72,16.939,.028,.95,.025,brass);
    box(s*7.014,mezz-.101,16.337,1.55,.245,1.446,iron);
    for(const t of [16.921,19.704,31.24,48.68]){
      const a=(t<43?9.87:7.548)*s,h=t<20?mezz-.19:platform-.27;
      box(a,h/2,t,.218,h,.225,iron);
      box(a,.233,t,.413,.491,.414,steel);
      if(t>20)bar([a,h-1.68,t],[a-1.79*s,h,t],.09,steel);
      footprints.push({id:id+':pier:'+t,clearAbove:true,top:base+h,pts:plan(a,t,.421,.419)});
    }
    // Open timber platforms with projecting hipped canopies and enamel
    // station boards. The platform extends over the public street.
    const from=5.047,to=7.89,w=to-from,c=s*(from+to)/2;
    const surface=deck(id,c,25,w,58,platform,.27,aged);
    deck(id,9*s,(top+32.5)/2,2.22,32.5-top,platform,.27,aged);
    box(s*(from+.082),platform+.006,25,.161,.012,58,ivory);
    if(!light)for(let k=-3;k<54;k+=.545)box(c+s*.088,platform+.003,k,w-.18,.006,.017,brown);
    for(const [a,b] of [[-4,top],[32.5,54]]){
      const v=7.82*s;
      for(const h of [.197,.962])box(v,platform+h,(a+b)/2,.072,.071,b-a,iron);
      for(let t=a;t<b;t+=light?2.1:.702)box(v,platform+.507,t,.053,.996,.051,iron);
      footprints.push({id:id+':fence:'+a,guardDeck:surface,
        top:base+platform+.99,pts:plan(v,(a+b)/2,.096,b-a)});
    }
    for(const [a,b] of [[10.025*s,31.08],[7.81*s,52.33]]) {
      box(a,platform+.53,b,.077,1.044,.088,iron);
    }
    // A steel outrigger and knee braces carry the platform over the alley.
    for(const t of [-2,5,13,21,29,37,45,52]){
      box(c,platform-.381,t,w+.05,.214,.158,iron);
      bar([s*5.08,rail-.441,t],[s*7.61,platform-.402,t],.089,steel);
      bar([s*5.08,rail-.423,t],[s*5.31,platform-.373,t],.122,iron);
    }
    for(const t of [6,12,18,24,34,40,46]){
      const v=7.433*s;
      box(v,platform+1.52,t,.147,3.041,.159,iron);
      box(v,platform+.314,t,.233,.616,.242,steel);
      bar([v,platform+2.011,t],[c-.51*s,platform+2.91,t],.063,iron);
      box(c,platform+2.966,t,3.292,.128,.12,iron);
      box(c,platform+2.704,t,.21,.335,.223,ivory);
      box(c,platform+2.865,t,.368,.069,.372,iron);
      footprints.push({id:id+':cover:'+t,guardDeck:surface,
        top:base+platform+3.1,pts:plan(v,t,.221,.22)});
    }
    // Roosevelt's mid-1920s alterations introduced a gently arched
    // canopy. Elsewhere use the simple low pitch away from the tracks.
    const segments=key==='12th'?8:1;
    const section=(u,t)=>[c+s*1.71*u,platform+3.056+
      (key==='12th'?.417*(1-u*u):.16*(1-u)),t];
    for(let i=0;i<segments;i++){
      const u=2*i/segments-1,v=u+2/segments;
      quad(section(u,4),section(u,48),section(v,48),section(v,4),0x5c5c51);
      for(const t of [4,48])bar(section(u,t),section(v,t),.072,steel);
    }
    for(const u of sides){
      const [a,h]=section(u,4);
      box(a,h-.04,26,.092,.137,44.12,iron);
    }
    if(key==='12th')for(let i=0;i<44;i++){
      bar([s*7.832,platform+2.66,4+i],[s*7.832,platform+3.033,4.5+i],.026,steel);
      bar([s*7.832,platform+3.033,4.5+i],[s*7.832,platform+2.66,5+i],.026,steel);
    }
    for(const t of [15,37]){
      box(7.743*s,platform+1.976,t,.113,.699,4.46,enamel);
      for(const v of sides){
        box(7.743*s,platform+1.976+.31*v,t,.118,.034,4.342,ivory);
        box(7.743*s,platform+1.22,t+2.135*v,.109,2.42,.111,iron);
      }
      const width=Math.min(4.04,lettering.length*.307);
      label(7.683*s,platform+1.805,t-s*width/2,-s,lettering,.339,width);
    }
  }
  return finish('crt-station-'+key);
}

// ACF wood-bodied gate cars. Separate, uncovered side entrances are
// integral to the open end platforms. See the museum's 1808 and 1268.
function carBody(make,motor,light){
  const {bar,box,quad,finish}=make();
  const end=length/2-.172;
  box(0,floor-.092,0,half*2,.184,end*2,iron);
  box(0,floor+.008,0,2.584,.016,end*2,oak);
  box(0,.703,0,.906,.531,13.421,iron);
  box(0,.607,0,1.945,motor?.559:.331,4.345,dark);
  for(const s of sides){
    // Four wheelsets per car, sprung end beams and journal housings.
    for(const z of [-4.743,4.743]){
      box(s*.87,.45,z,.111,.223,2.762,dark);
      box(s*.975,.445,z,.113,.394,.71,iron);
      for(const t of [-.89,.89]){
        const wheel=(r,a,x)=>[s*x,.375+r*Math.sin(a),z+t+r*Math.cos(a)];
        for(let j=0;j<12;j++) {
          const a=j*Math.PI/6,b=(j+1)*Math.PI/6;
          quad(wheel(.375,a,.793),wheel(.375,b,.793),wheel(.375,b,.651),wheel(.375,a,.651),steel);
          quad(wheel(.375,a,.793),wheel(.375,b,.793),wheel(.096,b,.793),wheel(.096,a,.793),dark);
        }
        box(s*.96,.362,z+t,.207,.225,.242,steel);
      }
    }
    const x=s*(half-.054);
    box(x,1.552,0,.097,.903,11.35,brown);
    box(x,2.07,0,.113,.079,11.379,maple);
    box(x,3.071,0,.101,.25,11.393,maple);
    for(let j=-6;j<=6;j++)box(x,2.57,j*.932,.095,1.072,.105,maple);
    for(let j=-5.5;j<6;j++){
      const t=j*.932;
      box(x,2.857,t,.056,.172,.837,0x36403c);
      box(x,2.771,t,.105,.038,.89,oak);
      box(s*.763,1.501,t,.916,.126,.521,0x69523a);
      box(s*.763,1.787,t+.236,.928,.557,.097,0x6a503b);
      if(!light){
        box(s*.763,2.064,t+.236,.94,.055,.118,brass);
        box(s*.933,1.316,t,.145,.325,.294,iron);
        for(let i=-3;i<=3;i++)box(s*1.322,1.557,t+i*.128,.014,.836,.014,0x452a23);
      }
    }
    box(s*.648,3.053,0,.043,.053,10.862,brass);
    for(let i=-5;i<=5;i++){
      bar([s*.652,3.05,i],[s*.652,3.232,i],.017,steel);
      if(!light)for(const t of [-1,1]){
        bar([s*.652,3.037,i],[s*.652,2.79,i+.084*t],.013,ivory);
        bar([s*.652,2.79,i+.084*t],[s*.652,2.77,i],.017,ivory);
      }
    }
    // Cab screens at the outer end of each vestibule, with a gangway
    // opening, safety chains and a suspended coupler.
    const z=end*s;
    box(0,.733,z,.368,.237,.396,dark);
    box(0,.809,z,.877,.083,.269,iron);
    for(const u of sides){
      const a=.817*u;
      box(a,1.624,z,.923,1.044,.114,brown);
      box(a,3.094,z,.919,.25,.115,maple);
      box(a,2.165,z,.946,.055,.154,maple);
      box(a,3.001,z+.078*s,.872,.059,.193,oak);
      for(const t of sides){
        box(a+.408*t,2.584,z,.117,.802,.109,maple);
        box(a+.409*t,2.13,5.62*s,.115,2.048,.099,brown);
      }
      box(a,1.486,5.62*s,.87,.798,.085,brown);
      box(a,2.981,5.62*s,.872,.424,.082,maple);
      for(const t of [5.66,6.901])bar([u*1.284,1.192,t*s],[u*1.284,2.744,t*s],.021,iron);
      box(u*1.182,3.028,z+.087*s,.123,.157,.074,ivory);
    }
    for(const y of [1.418,1.724,2.017]){
      bar([-.378,y,z],[0,y-.142,z],.014,nickel);
      bar([0,y-.142,z],[.378,y,z],.014,nickel);
    }
    box(s*.799,1.872,z+s*.081,.572,.311,.052,enamel);
    box(s*.799,1.87,z+s*.116,.476,.233,.022,ivory);
    for(let j=0;j<2;j++)box(s*.799,1.836+j*.069,z+s*.134,.369,.032,.009,dark);
    // End platform gates slide as a separate object on the lead car.
    if(s<0||!motor)for(const u of sides)gateLeaf({box,bar},u,s);
  }
  box(0,3.194,0,2.639,.079,end*2,0x927253);
  const crown=[[-half,3.216],[-1.06,3.335],[-.87,3.364],[-.814,3.654],[-.488,3.815],
    [0,roof],[.488,3.815],[.814,3.654],[.87,3.364],[1.06,3.335],[half,3.216]];
  for(let i=1;i<crown.length;i++) {
    const [x,y]=crown[i-1],[u,v]=crown[i];
    quad([x,y,-end],[u,v,-end],[u,v,end],[x,y,end],i===3||i===8?dark:0x797568);
    for(const s of sides)quad([x,3.194,s*end],[u,3.194,s*end],[u,v,s*end],[x,y,s*end],0x857e71);
  }
  for(let i=-6;i<=6;i++){
    box(0,3.143,i*.898,.178,.072,.276,ivory);
    for(const s of sides)bar([s*.861,3.367,i],[s*.832,3.661,i],.035,aged);
  }
  return finish('crt-'+(motor?'motor':'trailer'));
}

function gateLeaf({box,bar},s,d){
  const x=s*1.296;
  for(let j=0;j<4;j++){
    const t=d*(5.704+j*.287);
    for(const u of sides)bar([x,1.616+u*.43,t],[x,1.616-u*.43,t+d*.287],.018,iron);
  }
  box(x,2.059,d*gate,.053,.052,1.194,brass);
  box(x,1.598,d*gate,.044,.887,.058,iron);
}

function runningStock(make,light){
  const motor=carBody(make,true,light),trailer=carBody(make,false,light);
  const gates=sides.map(s=>{
    const leaf=make();
    gateLeaf(leaf,s,1);
    return leaf.finish('crt-gate-'+s);
  });
  return [motor,trailer,...gates];
}

// The two locals share a clock, half a cycle apart. The end pockets beyond
// passenger platforms reverse the train without a teleport through the city.
function schedule(stops){
  let cycle=0;
  const legs=[];
  const calls=[
    ...stops.filter((_,i)=>i%2===0).map(stop=>({stop,z:-stop.n-gate,side:-1})),
    {z:last+123,side:1},
    ...stops.filter((_,i)=>i%2===1).reverse().map(stop=>({stop,z:-stop.n-gate,side:1})),
    {z:first-106,side:-1}
  ];
  for(const [i,call] of calls.entries()){
    const next=calls[(i+1)%calls.length],run=trip(call.z,next.z,14.2,.92);
    const dwell=call.stop?15:6;
    legs.push({...call,start:cycle,run,dwell,next:next.stop??calls[(i+2)%calls.length].stop});
    cycle+=run.duration+dwell;
  }
  return {legs,cycle};
}

export function buildElevated1933(ground,confidence,detail){
  const light=detail==='light',make=()=>shop(light,confidence,'elevated_');
  const base=ground(stations[0][0],-first);
  const stops=[],decks=[],footprints=[];
  const meshes=viaduct(ground,base,make,light,footprints);
  for(const row of stations)meshes.push(station(row,base,make,light,stops,decks,footprints));
  const equipment=runningStock(make,light);
  const trains=[equipment,equipment.map(m=>m.clone())];
  meshes.push(...trains.flat());
  const {legs,cycle}=schedule(stops);
  const opening=1.125;
  let time=legs[2].start+opening,held=null,current=[];
  // T-4413 land: the visitor at one local's controller ({ i, leg, z, speed, back }), and how far
  // each local's place on the shared clock was moved when it was handed back
  let driven=null;
  const shift=[0,0];
  function place(mesh,z,s){
    const a=road(z-4.743,s),b=road(z+4.743,s);
    mesh.position.set((a+b)/2,base+rail,z);
    mesh.rotation.y=Math.atan2(b-a,9.486);
    mesh.updateMatrixWorld();
  }
  function pose([motor,trailer,...gates],i){
    const t=((time+i*cycle/2+shift[i])%cycle+cycle)%cycle;
    const mine=driven?.i===i;
    const leg=mine?driven.leg:legs.findLast(l=>t>=l.start);
    const {side:s,dwell}=leg;
    let {stop}=leg;
    const elapsed=t-leg.start;
    let [z,speed]=elapsed<=dwell?[leg.z,0]:leg.run.at(elapsed-dwell);
    let slide=stop?Math.max(0,Math.min(1,elapsed/opening,(dwell-elapsed)/opening)):0;
    if(mine){
      z=driven.z;speed=Math.abs(driven.speed);
      const at=speed<.05?[leg,driven.nextLeg].find(l=>l.stop&&Math.abs(l.z-z)<1.5):null;
      stop=at?.stop??null;slide=at?1:0;
    }
    place(motor,z,s);
    place(trailer,z-length,s);
    for(let j=0;j<gates.length;j++){
      const leaf=gates[j];
      const width=s===sides[j]?1-.94*slide*slide*(3-2*slide):1;
      leaf.scale.z=width;
      place(leaf,z,s);
      leaf.translateZ((gate-.564)*(1-width));
      leaf.updateMatrixWorld();
    }
    const angle=motor.rotation.y,c=Math.cos(angle),sine=Math.sin(angle);
    const x=motor.position.x,heading=180-angle*180/Math.PI;
    // Walk to the opposite side of the vestibule while turning back.
    const u=stop||mine?1:Math.min(1,elapsed/dwell);
    const lateral=.848*s*(2*u*u*(3-2*u)-1);
    if(mine){
      // the motorman's cab at the leading end: the motor car's going south, the trailer's north
      const south=driven.way>0,zc=south?z+length/2-1.2:z-1.5*length+1.2;
      const heading2=south?heading:(heading+180)%360;
      return {
        id:'crt_local_'+i,name:'South Side Elevated',word:'elevated train',speed,
        stop:slide===1?stop:null,nextStop:driven.nextLeg.stop??leg.next,halfWidth:half,seated:false,
        e:road(zc,s),n:-zc,y:base+platform,heading:heading2,travel:heading2,
        side:s,body:{e:(x+trailer.position.x)/2,n:-z+length/2,y:base+rail,length:length*2},height:roof-floor
      };
    }
    return {
      id:'crt_local_'+i,name:'South Side Elevated',word:'elevated train',speed,
      stop:slide===1?stop:null,nextStop:leg.next,halfWidth:half,seated:false,
      e:x+c*lateral+sine*gate,n:-z-c*gate+sine*lateral,y:base+platform,
      heading,travel:s<0?heading:(heading+180)%360,
      side:s,body:{e:(x+trailer.position.x)/2,n:-z+length/2,y:base+rail,length:length*2},height:roof-floor,
      floor:{plan:'crt',e:x,n:-z,y:base+platform,heading}
    };
  }
  function update(dt=0){
    if(dt>0&&Number.isFinite(dt)&&!held)time=(time+dt)%cycle;
    current=trains.map(pose);
  }
  // T-4413 land: the controller of a South Side local. She runs on the way her run is headed, to
  // the pocket at the line's end at most; standing at a station the doors open, and opened up again
  // she goes on into the next run (at the end pockets, back the other way). Handed back, her place on
  // the line's clock is moved to where she stands, so the time-table goes on from there.
  const nextOf=leg=>legs[(legs.indexOf(leg)+1)%legs.length];
  const wayOf=leg=>Math.sign(nextOf(leg).z-leg.z)||1;
  const driver={
    controls:id=>current.some(c=>c.id===id)?controlWords('controller'):null,
    take(id){
      const i=current.findIndex(c=>c.id===id);
      if(i<0)return false;
      const t=((time+i*cycle/2+shift[i])%cycle+cycle)%cycle;
      const leg=legs.findLast(l=>t>=l.start),el=t-leg.start;
      const z=el<=leg.dwell?leg.z:leg.run.at(el-leg.dwell)[0];
      driven={i,leg,nextLeg:nextOf(leg),way:wayOf(leg),z,speed:current[i].speed,back:0};
      if(held===id)held=null;
      update();
      return true;
    },
    drive(id,ctl,dt){
      if(!driven||current[driven.i]?.id!==id)return null;
      // Kevin, 2026-12-25 (five times the old top): the controller held open she runs through the
      // stations, to the pocket where the line turns back; let go, she stops at the next she can
      const other=current[1-driven.i],calls=[];
      for(let leg=driven.nextLeg;;leg=nextOf(leg)){
        calls.push((leg.z-driven.z)*driven.way);
        if(wayOf(leg)!==driven.way)break;
      }
      let room=calls[0];
      if(room<.05&&Math.abs(driven.speed)<.05&&ctl?.throttle>.12){
        // on into the next run (a reversal at the pockets)
        driven.leg=driven.nextLeg;driven.nextLeg=nextOf(driven.leg);driven.way=wayOf(driven.leg);driven.z=driven.leg.z;
        calls.length=0;
        for(let leg=driven.nextLeg;;leg=nextOf(leg)){calls.push((leg.z-driven.z)*driven.way);if(wayOf(leg)!==driven.way)break;}
      }
      room=runTo(calls,ctl,driven,PACES.electric);
      // never into the other local ahead on her track
      const gap=(length/2-other.body.n-driven.z)*driven.way-2*length-4;
      const behind=other.side===driven.leg.side&&gap>-2*length-4&&gap<room;
      if(behind)room=Math.max(0,gap);
      driven.z+=speedStep(driven,ctl,PACES.electric,dt,room,0)*driven.way;
      while((driven.nextLeg.z-driven.z)*driven.way<-.05&&wayOf(driven.nextLeg)===driven.way){
        driven.leg=driven.nextLeg;driven.nextLeg=nextOf(driven.leg);
      }
      update();
      const call=behind?'a train ahead':'the end of the line';
      return {speed:driven.speed,over:driven.over,held:ctl?.throttle>.12&&room<1?call:null};
    },
    give(id){
      if(!driven||current[driven.i]?.id!==id)return;
      const {i,z}=driven;
      let {leg}=driven;
      if(Math.abs(driven.nextLeg.z-z)<1.5)leg=driven.nextLeg;
      let t=leg.start+leg.dwell*(leg===driven.leg&&Math.abs(leg.z-z)<1.5?.5:1);
      if(Math.abs(leg.z-z)>=1.5){
        let lo=0,hi=leg.run.duration;
        const w=wayOf(leg);
        for(let k=0;k<40;k++){const m=(lo+hi)/2;if((leg.run.at(m)[0]-z)*w<0)lo=m;else hi=m;}
        t=leg.start+leg.dwell+(lo+hi)/2;
      } else t=leg.start+opening+.001;
      shift[i]=((t-time-i*cycle/2)%cycle+cycle)%cycle;
      driven=null;
      update();
    },
  };
  function waitFor(id){
    const leg=legs.find(l=>l.stop?.id===id);
    if(held||driven||!leg)return false;
    if(!current.some(c=>c.stop?.id===id)){
      const target=leg.start+opening+.001;
      // the local nearest to calling there (T-4413 land: each with its own place on the clock)
      const delta=Math.min(...[0,1].map(i=>((target-time-i*cycle/2-shift[i])%cycle+cycle)%cycle));
      time=(time+delta)%cycle;
      update();
    }
    return true;
  }
  const pts=[];
  for(let z=first+door;z<last+door;z+=29)pts.push([axis(z),-z]);
  pts.push([axis(last+door),-last-door]);
  const routes=[{word:'elevated train',name:'South Side Elevated',pts}];
  update();
  meshes[0].fairService={stops,decks,footprints,routes,cars:()=>current,update,waitFor,driver,
    hold(id,on){if(!on&&held===id)held=null;else if(on&&current.some(c=>c.id===id&&c.stop))held=id;}};
  return meshes;
}
