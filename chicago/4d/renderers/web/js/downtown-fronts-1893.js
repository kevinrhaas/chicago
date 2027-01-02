// SPDX-License-Identifier: GPL-3.0-or-later
// The corner register and Rand McNally plate keys are in downtown/FRONTAGES.md.
// One opaque material, one batch per block-sized tile. The faces that turn
// a corner share a plan with the map, collision index and selection rays.
import * as THREE from 'three';
import { archedEntry, pedimentRise, shopHeight, shopDoor, shopWindow, upperFront } from './downtown-elevations-1893.js';
import { lettering } from './fair-signs-1893.js';
import { drawMonadnock, MONADNOCK_TOP } from './monadnock-1893.js';
import { drawMasonicTemple, MASONIC_ROOF } from './masonic-temple-1893.js';
import { drawPalmerHouse, PALMER_ROOF } from './palmer-house-1893.js';
import { drawCentralMusicHall, drawLeader, drawShields, LEADER_TOP, MUSIC_HALL_TOP, SHIELDS_TOP } from './downtown-neighbours-1893.js';

// Drawn each in its own module from contemporary photographs. `top` is the measured height that
// the map and the collision index use, in place of the record's estimate.
export const LANDMARKS_1893={
  downtown_1893_monadnock:{draw:drawMonadnock,top:MONADNOCK_TOP},
  downtown_1893_masonic:{draw:drawMasonicTemple,top:MASONIC_ROOF},
  downtown_1893_palmer:{draw:drawPalmerHouse,top:PALMER_ROOF},
  // Neighbours in the same photographs.
  downtown_1893_central_music:{draw:drawCentralMusicHall,top:MUSIC_HALL_TOP},
  downtown_1893_shields:{draw:drawShields,top:SHIELDS_TOP},
  downtown_1893_leader:{draw:drawLeader,top:LEADER_TOP},
};

const colors = {
  monadnock:'#744533', brick:'#9a6045', cyclorama:'#b87951', stone:'#c2ab89', steel:'#ab8972', mansard:'#b68869',
  pavilions:'#d5c3a8', palmer:'#c8b696', temple:'#c7a367', music:'#977f6c',
  soot:'#6b4d41', memorial:'#d4ae85', leiter:'#c2b8a1', pullman:'#99553f',
};
const signs = {
  // Trades in the 1892 directory. Exact wording and lettering inferred.
  front_1_7_s_1_1:'FURNISHED ROOMS', front_2_3_s_3_1:'BICYCLE REPAIRS',
  // The Fair had separate signs on State and its newer Dearborn building.
  front_1_3_e_1_0:'D. B. FISK & CO.', front_0_5_e_8_0:'THE FAIR',
  front_0_2_n_7_1:'HOTEL HENRICI', front_2_6_n_2_0:'HOTEL CORTLAND',
  front_0_7_e_2_0:'HOTEL FARGO', front_0_7_e_4_0:'CENTRAL HOUSE',
  front_0_7_e_8_0:'ALBEMARLE HOUSE', front_0_7_e_9_0:'CHOATE HOUSE',
  front_1_0_s_1_1:'PITKIN & BROOKS', front_1_1_n_7_1:'P. HAYDEN',
  front_0_3_s_2_1:'GORMULLY & JEFFERY', front_2_1_e_2_0:'JOHN DAVIS CO.',
  casino:'CASINO', chapin:'CHAPIN & GORE', gunther:'GUNTHER',
  spiegel:'SPIEGEL & CO.', bidwell:'GEO. R. BIDWELL',
  reid_murdoch:'REID MURDOCH & CO.', quan:'W. J. QUAN & CO.',
  loyal:'LOYAL HOTEL', standard_oil:'STANDARD OIL', stock_exchange:'STOCK EXCHANGE',
  porter:'PORTER BROS.', cheese:'CHICAGO CHEESE CO.', davis:'DAVIS BROS.',
  ingram:'W. W. INGRAM', magee:'MAGEE FURNACE CO.', western_news:'WESTERN NEWS CO.',
  boston:'BOSTON STORE', frank:'FRANK BROTHERS', gossage:'CHARLES GOSSAGE & CO.',
  berry:'BERRY’S BAZAAR', fish:'JOSEPH FISH & CO.', alaska:'ALASKA FUR CO.',
  thayer:'THAYER & JACKSON', optical:'MCINTOSH BATTERY & OPTICAL CO.',
  wine:'TO-KALON WINE CO.', shoninger:'B. SHONINGER CO.', rintelman:'A. H. RINTELMAN & CO.',
  manufacturers:'MANUFACTURERS PIANO CO.', sewing:'STANDARD SEWING MACHINE CO.',
  meriden:'MERIDEN BRITANNIA CO.', koelling:'KOELLING & KLAPPENBACH',
  commercial_hotel:'COMMERCIAL HOTEL', inter_ocean:'INTER OCEAN', first_national:'FIRST NATIONAL BANK',
  honore:'MARQUETTE HOTEL', auditorium_extension:'AUDITORIUM', hartford:'HARTFORD',
  owings:'OWINGS', great_northern:'GREAT NORTHERN HOTEL', adams_express:'ADAMS EXPRESS',
  mcvickers:'MCVICKERS THEATER', wellington:'HOTEL WELLINGTON',
  windsor:'WINDSOR HOTEL', saratoga:'SARATOGA HOTEL', athletic:'CHICAGO ATHLETIC ASSOCIATION',
  cyclorama:'CHICAGO FIRE CYCLORAMA', kimball:'KIMBALL HALL', studebaker:'STUDEBAKER',
  mcclurg:'A. C. MCCLURG', spaulding:'SPAULDING & CO.', mandel:'MANDEL BROTHERS',
  organ:'CHICAGO COTTAGE ORGAN CO.', chickering:'CHICKERING HALL', piano:'NEW ENGLAND PIANO CO.',
  reeves:'REEVES & BEEBE', lyon_potter:'LYON POTTER & CO.', sears:'HENRY SEARS CO.',
  root:'E. T. ROOT & SONS', new_haven:'NEW HAVEN CLOCK CO.', saddle:'WHITMAN SADDLE CO.',
  palmer:'PALMER HOUSE', central_music:'CENTRAL MUSIC HALL', field_state:'MARSHALL FIELD & CO.',
  leiter:'SIEGEL COOPER & CO.', schlesinger:'SCHLESINGER & MAYER', fair_store:'THE FAIR',
  clifton:'CLIFTON HOUSE', victoria:'VICTORIA HOTEL', leland:'LELAND HOTEL',
  dairy_kitchen:'DAIRY KITCHEN', lyon_healy:'LYON & HEALY', hub:'THE HUB', tremont:'TREMONT HOUSE', tribune:'TRIBUNE', richardson:'RICHARDSON',
  walker:'JAMES H. WALKER', richelieu:'RICHELIEU', brunswick:'HOTEL BRUNSWICK',
};
const stone='#ccb897', bronze='#594733', trim='#e3d3b7', iron='#343637', slate='#505458';
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// Two lights of sash, broad plate windows and doors. Use a neutral white
// fourth strip for the rest of the masonry, including the projecting sills.
function openingAtlas() {
  const pixels=new Uint8Array(256*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<256;x++) {
    const slot=x>>6, u=x%64;
    const bar=u<3||u>60||y<5||y>122||Math.abs(u-32)<2||
      (slot===0?Math.abs(y-62)<2:Math.abs(y-95)<3);
    let value=slot===3?255:bar?26:Math.round(38+y*.82+12*Math.sin(u*.21+y*.14));
    if(slot===2&&y<34&&!bar)value=60;
    const k=(y*256+x)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=value;
    pixels[k+3]=255;
  }
  const map=new THREE.DataTexture(pixels,256,128);
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipMapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function roofRise({id,style,height_m}) {
  if(id==='downtown_1893_venetian')return 5.5;
  if(!['mansard','pavilions','palmer','temple','music','memorial'].includes(style))return 0;
  return Math.min(height_m*.16,style==='temple'?8:style==='memorial'?9:4);
}

// The compiler leaves a narrow seam between lots. Where two service
// walls coincide across that seam, omit the lights hidden by the neighbor.
// Compare both ends so that a short return can't blank out a long wall.
function serviceWalls(fronts) {
  const ends=new Map();
  for(const record of fronts) {
    record.pts.forEach((p,i)=>{
      if(record.faces.includes(i))return;
      const x=Math.floor(p[0]);
      if(!ends.has(x))ends.set(x,[]);
      ends.get(x).push({a:p,b:record.pts[(i+1)%4],record});
    });
  }
  return (a,b)=>{
    const x=Math.floor(b[0]);
    for(let j=x-1;j<=x+1;j++)for(const wall of ends.get(j)??[]) {
      if(length(b,wall.a)<.35&&length(a,wall.b)<.35)return wall.record.height_m-roofRise(wall.record);
    }
    return 0;
  };
}

// An unbranded spoked wheel on the repair shop glass. The rim and
// spokes are separate metal strips so the window still shows through.
function wheelEmblem(face,x,y) {
  const rim=(i,r,z)=>[x+r*Math.cos(i*Math.PI/16),y+r*Math.sin(i*Math.PI/16),z];
  for(let i=0;i<32;i++) {
    face('#d9b56e',rim(i,.54,-.316),rim(i+1,.54,-.316),rim(i+1,.49,-.316),rim(i,.49,-.316));
    if(i%2===0)face(trim,rim(i-.12,.49,-.312),rim(i+.12,.49,-.312),
      rim(i+.94,.065,-.312),rim(i-.94,.065,-.312));
    if(i%4===0)face('#d9b56e',[x,y,-.312],rim(i-2,.065,-.312),
      rim(i,.065,-.312),rim(i+2,.065,-.312));
  }
}

// Street-facing reconstruction for the numbered lots in survey.csv.
// A narrow party-wall shop may have just a shop window and a side door.
// Keep the same entrances and fenestration in the two detail settings.
function surveyedFront(ctx,shade) {
  const {profile,w,shops,step,eave,height,floors,wall,light,face,panel,ledge}=ctx;
  const custom=upperFront(ctx);
  const fisk=custom?.fisk;
  const hotel=profile==='hotel', office=profile==='office';
  const arcade=profile==='arcade', produce=profile==='produce';
  const goods=produce||profile==='works', loft=profile==='loft';
  const pitch=hotel?2.58:office?3.06:arcade?4.63:goods?4.9:loft?4.37:3.67;
  const count=Math.max(2,Math.round(w/(fisk?3.22:pitch))), span=w/count;
  const entrance=goods?0:Math.floor((count-1)/2);
  const trimColor=fisk?'#463a2f':arcade?'#485047':hotel?'#713e30':goods?iron:bronze;
  const cornice=hotel||office?.47:goods?.22:.35;
  if(!fisk)ledge(.03,w-.03,-cornice,eave-.37,eave,shade);
  panel(.04,w-.04,-.13,shops-.82,shops-.19,trimColor);
  if(!light) {
    ledge(.04,w-.04,-.29,shops-.19,shops+.02,shade);
    panel(.04,w-.04,-.15,eave-.64,eave-.52,trimColor);
    if(goods)ledge(span+.04,w-.08,-.78,.02,.49,'#896443');
    if(!custom&&(office||arcade))ledge(.04,w-.04,-.21,shops+step-.11,shops+step+.06,shade);
  }
  for(let i=0;i<count;i++) {
    const x=(i+.5)*span, door=i===entrance;
    // Seven-foot plate glass at Fisk. Keep a masonry reveal at each end.
    const half=fisk&&!door ? Math.min(3.5*.3048,span*.44)
      : Math.min(door&&!goods?1.42:2.55,span*(arcade?.44:.395));
    const l=x-half,r=x+half;
    if(door&&!light&&!goods)shopDoor({shops,panel,ledge,face},l,r);
    else {
      const z=light?-.065:goods?-.10:-.27;
      panel(l,r,z,door?.06:.48,shops-.94,goods?'#aa9475':'#b7c9c4',door?2:1);
      if(!light) {
        if(goods) {
          for(let k=1;k<5;k++) {
            const u=l+2*half*k/5;
            panel(u-.033,u+.033,z-.025,door?.06:.48,shops-1,trimColor);
          }
        } else {
          for(const u of [l,r])face(trimColor,[u,.48,z],[u,.48,0],[u,shops-.94,0],[u,shops-.94,z]);
          ledge(l-.055,r+.055,z-.056,.08,.48,trimColor);
          if(!fisk)panel(l,r,z-.012,shops-1.54,shops-1.44,trimColor);
        }
      }
    }
    if(!light) {
      if(ctx.key==='front_2_3_s_3_1'&&i===0)wheelEmblem(face,x,1.92);
      if(i>0) {
        const u=i*span;
        ledge(u-.095,u+.095,-.34,.05,shops-.82,trimColor);
        if(!custom&&(arcade||loft))ledge(u-.145,u+.145,-.12,shops+.05,eave-.38,shade);
      }
      if(!custom&&(office||hotel))ledge(x-.13,x+.13,-.29,eave-.81,eave-.37,shade);
      const canvas=(hotel&&door)||produce||(!door&&(profile==='shop'||arcade));
      if(canvas&&!fisk) {
        // The South Water plate shows both steeply stretched canvas and
        // bundles tied up over the loading doors on the same row.
        const furled=produce&&door;
        const y=shops-1.12, reach=furled?.38:hotel?1.84:produce?1.67:1.16;
        const cloth=hotel?'#4b5949':produce?'#ab916b':arcade?'#546960':'#864e39';
        const drop=furled?.13:produce?.72:.42;
        face(cloth,[l,y-drop,-reach],[r,y-drop,-reach],[r,y,-.04],[l,y,-.04]);
        if(!produce)panel(l,r,-reach,y-drop-.19,y-drop,cloth);
        if(produce) {
          for(let k=0;k<6;k++) {
            const fold=t=>[l+(r-l)*t,y-drop-.19-.18*Math.sin(Math.PI*t),-reach];
            const a=fold(k/6),b=fold((k+1)/6);
            face(cloth,a,b,[b[0],y-drop,-reach],[a[0],y-drop,-reach]);
          }
        }
        for(const u of [l+.08,r-.08])
          face(iron,[u-.032,y-drop,-reach],[u+.032,y-drop,-reach],[u+.032,y+.26,-.14],[u-.032,y+.26,-.14]);
      }
    }
    if(custom)continue;
    for(let j=1;j<floors;j++) {
      const y=shops+(j-1)*step, sill=y+step*.18, top=y+step*.82;
      const rx=span*(arcade?.39:loft?.36:goods?.31:.255);
      const glass=(i+j)%5===0?'#b4a389':'#92a4a7';
      panel(x-rx,x+rx,-.041,sill,top,glass,loft||arcade?1:0);
      if(!light) {
        panel(x-rx-.08,x+rx+.08,-.096,sill-.11,sill+.015,shade);
        if(arcade||loft) {
          for(const u of [x-rx*.5,x+rx*.5])panel(u-.045,u+.045,-.079,sill,top,trimColor);
        } else if(hotel||office) {
          face(shade,[x-rx-.1,top,-.1],[x+rx+.1,top,-.1],[x,top+.26,-.1]);
          panel(x-rx-.11,x+rx+.11,-.09,top-.07,top+.04,trimColor);
        } else panel(x-rx-.08,x+rx+.08,-.09,top,top+.16,shade);
      }
    }
    if(height>eave&&i%2===0) {
      const u=Math.min(.89,span*.38), y=eave+(height-eave)*.57;
      panel(x-u,x+u,-.06,eave,y,wall);
      panel(x-u*.78,x+u*.78,-.09,eave+.14,y-.12,'#95a3a4',0);
      face(shade,[x-u,y,-.06],[x+u,y,-.06],[x,y+.48,-.06]);
    }
  }
}

function elevation(record, index, base, light, vertex, eave, adjacent) {
  // Contiguous parts of one roof share an internal boundary only.
  if(record.partitions?.includes(index))return;
  const {pts,style,height_m:height,stories}=record;
  const key=record.id.slice('downtown_1893_'.length);
  const a=pts[index], b=pts[(index+1)%4], w=length(a,b);
  const ux=(b[0]-a[0])/w, uy=(b[1]-a[1])/w;
  // Local x along a facade, y up and z into the building.
  function point([x,y,z],color,u,v) {
    vertex([a[0]+ux*x-uy*z,a[1]+uy*x+ux*z],y,color,u,v);
  }
  function face(tint,p,q,r,s) {
    point(p,tint);point(q,tint);point(r,tint);
    if(s) {point(p,tint);point(r,tint);point(s,tint);}
  }
  function panel(l,r,z,b,t,color,slot) {
    if(slot===undefined) return face(color,[l,b,z],[r,b,z],[r,t,z],[l,t,z]);
    const u=(64*slot+1)/256, v=(64*slot+63)/256;
    point([l,b,z],color,u,0);point([r,b,z],color,v,0);point([r,t,z],color,v,1);
    point([l,b,z],color,u,0);point([r,t,z],color,v,1);point([l,t,z],color,u,1);
  }
  function ledge(l,r,z,b,t,color) {
    panel(l,r,z,b,t,color);
    face(color,[l,t,z],[r,t,z],[r,t,0],[l,t,0]);
    // The plinth starts below the lowest terrain sample on the lot.
    if(b>base)face(bronze,[l,b,0],[r,b,0],[r,b,z],[l,b,z]);
    if(!light) {
      face(color,[l,b,0],[l,b,z],[l,t,z],[l,t,0]);
      face(color,[r,b,z],[r,b,0],[r,t,0],[r,t,z]);
    }
  }
  const monadnock=style==='monadnock';
  const temple=style==='temple', memorial=style==='memorial', retail=style==='leiter';
  // The atlas marks stone on Lake and brick along Michigan.
  const rise=height-eave, wall=key==='mccormick_lake'&&index===0?stone:colors[style];
  const shade=style==='brick'||style==='pullman'?stone:style==='steel'?bronze:trim;
  panel(0,w,0,base,eave,wall);
  const publicSide=record.faces.includes(index);
  const floors=style==='cyclorama'?1:stories-(rise&&key!=='venetian'?1:0);
  const shops=shopHeight(key,Math.min(eave*.83,5.43,eave/floors*1.37));
  const step=(eave-shops-.45)/Math.max(1,floors-1);
  if(!publicSide) {
    // Fire walls and small rear lights, rather than repeated shopfronts.
    if(light)return;
    const hidden=adjacent(a,b);
    for(let x=3.1;x<w-1.6;x+=5.7) for(let j=1;j<floors;j++) {
      const y=shops+step*(j-1);
      if(y+step*.78<=hidden)continue;
      panel(x-.65,x+.65,-.027,y+.42,y+step*.78,'#85949a',0);
    }
    return;
  }
  if(record.profile) {
    surveyedFront({key,index,profile:record.profile,w,shops,step,eave,height,floors,wall,light,face,panel,ledge},shade);
    const text=signs[key];
    if(text&&index===(key==='front_0_5_e_8_0'?1:record.faces[0]))
      lettering(face,text,w/2,shops-.74,-.164,Math.min(w-.52,text.length*.47),.46,'#ffe2a2',light?'sans':'roman');
    return;
  }
  const spacing=retail?5.2:temple?4.6:style==='palmer'?3.12:style==='brick'?3.54:3.94;
  const n=Math.max(3,2*Math.round((w/spacing-1)/2)+1);
  const pitch=w/n, middle=(n-1)/2;
  const entrance=temple&&index===3;
  const wide=retail||style==='steel';
  const accent=memorial?bronze:shade;
  ledge(.04,w-.04,-.32,eave-.41,eave+.07,shade);
  ledge(.06,w-.06,-.21,shops-.21,shops+.04,accent);
  if(monadnock) {
    // The wall broadens toward its base and rolls out again below the parapet.
    for(let j=1;j<=5;j++) {
      ledge(.04,w-.04,-.11*j,eave-1.57+.23*j,eave-1.32+.23*j,wall);
      ledge(.04,w-.04,-.12*j,1.14-.24*j,1.39-.24*j,wall);
    }
  }
  if(!light) {
    ledge(.06,w-.06,-.16,eave-.78,eave-.62,accent);
    ledge(.04,w-.04,-.16,base,.31,accent);
  }
  const ctx={key,index,w,shops,step,eave,height,floors,wall,light,face,panel,ledge};
  const custom=upperFront(ctx);
  const archDoor=key==='adams_express'||key==='engine_house'||key==='venetian';
  if(archDoor)archedEntry(ctx);
  for(let i=0;i<n;i++) {
    const x=(i+.5)*pitch;
    const central=entrance&&Math.abs(i-middle)<=1;
    const display=(wide?.39:.365)*pitch;
    const door=i===middle||(!entrance&&n>12&&(i===2||i===n-3));
    const pierColor=memorial?bronze:style==='brick'?wall:shade;
    if(!central&&!(archDoor&&i===middle)) {
      const left=x-display,right=x+display;
      const inset=door&&!light&&!!signs[key]&&!temple;
      const displayCase=!door&&shopWindow(ctx,i,left,right);
      if(inset)shopDoor(ctx,left,right);
      else if(!displayCase)
        panel(left,right,-.056,door?.06:.47,shops-1,'#afc3c7',door?2:1);
      if(!light) {
        ledge(left-.055,right+.055,-.24,shops-1.12,shops-.97,accent);
        if(!door)ledge(left-.08,right+.08,-.22,.32,.51,stone);
        ledge(i*pitch+.035,i*pitch+pitch*.117,-.19,.26,shops-.21,pierColor);
      }
      if(!door&&!(index===2&&displayCase)&&n>=5&&(style==='palmer'||style==='pavilions'||style==='stone'||style==='mansard')) {
        // Rolled and lowered canvas break up the continuous glass.
        const y=shops-1.04;
        const cloth=style==='pavilions'?'#9e6440':style==='palmer'?'#425d50':'#816347';
        const divisions=light?1:7;
        const deep=light?-.97:(i%4===0?-.37:-1.19);
        for(let j=0;j<divisions;j++) {
          const u=left+(right-left)*j/divisions, v=left+(right-left)*(j+1)/divisions;
          const textile=j%2?trim:cloth;
          face(textile,[u,y+deep*.42,deep],[v,y+deep*.42,deep],[v,y,-.25],[u,y,-.25]);
          panel(u,v,deep,y+deep*.42-.12,y+deep*.42,textile);
        }
      }
      if(door&&!light&&key!=='mcvickers'&&!inset) {
        const y=shops-1.17;
        for(const sign of [-1,1]) {
          const u=x+sign*display;
          face(iron,[u-.05,y-.22,-1.34],[u+.05,y-.22,-1.34],[u+.05,y+.79,-.1],[u-.05,y+.79,-.1]);
        }
        face('#5e493b',[left-.16,y-.22,-1.44],[right+.16,y-.22,-1.44],
          [right+.16,y,-.08],[left-.16,y,-.08]);
        panel(left-.16,right+.16,-1.44,y-.41,y-.22,'#5b4937');
      }
    }
    if(custom)continue;
    const bay=(memorial&&i%3===1)||(monadnock&&i>0&&i<n-1&&i%3!==1);
    const z=bay?(monadnock?-.74:-.51):-.052;
    if(bay)ledge(x-pitch*.375,x+pitch*.375,z+.05,shops,eave-.49,wall);
    for(let j=1;j<floors;j++) {
      if((central&&j<=2)||(key==='adams_express'&&i===middle&&j===1))continue;
      const y=shops+(j-1)*step, r=pitch*(wide?.375:temple?.318:bay?.29:.247);
      const sill=y+.19*step, top=y+.86*step;
      const tint=(i*5+j)%7===0?'#928675':'#8ca2a5';
      panel(x-r,x+r,z,sill,top,tint,wide?1:0);
      const arch=temple?j===floors-3:(style==='music'||style==='palmer'||style==='pavilions')&&j===floors-1;
      if(arch) {
        const cy=top-r*.63, segments=light?4:8;
        const at=(k,scale)=>[x-Math.cos(k*Math.PI/segments)*r*scale,cy+Math.sin(k*Math.PI/segments)*r*.63*scale,-.12];
        for(let k=0;k<segments;k++) {
          const a=at(k,1), b=at(k+1,1);
          face(wall,a,b,[b[0],top+.18,-.12],[a[0],top+.18,-.12]);
          face(shade,at(k,.84),at(k+1,.84),b,a);
        }
      }
      if(!light) {
        panel(x-r-.077,x+r+.077,z-.021,sill-.105,sill+.021,shade);
        panel(x-r-.11,x+r+.11,z-.026,top,top+.164,accent);
        if(j===1||j===floors-1)ledge(x-r-.13,x+r+.13,z-.115,sill-.117,sill-.017,accent);
      }
    }
    if((wide||temple||style==='music'||(style==='palmer'&&i%3===0))&&i>0&&(!central||i===middle-1))
      ledge(i*pitch-.14,i*pitch+.14,-.15,shops+.04,eave-.41,accent);
    if(rise&&style!=='cyclorama'&&i>0&&i<n-1&&(i%2||temple)) {
      const u=Math.min(1,pitch*.24), y=eave+rise*.54;
      face(stone,[x-u,eave,-.06],[x+u,eave,-.06],[x+u,y,-.06],[x-u,y,-.06]);
      panel(x-.69*u,x+.69*u,-.087,eave+.22,y-.2,'#91a2a2',0);
      face(accent,[x-u,y,-.06],[x+u,y,-.06],[x,y+.24*rise,-.06]);
    }
  }
  if(!entrance&&signs[key]&&(index===3||index===1||!record.faces.some(i=>i%2))) {
    const text=signs[key], span=archDoor?4.76:Math.min(w-.88,text.length*.55+1);
    const y=archDoor?shops+.48:shops;
    panel((w-span)/2,(w+span)/2,archDoor?-.36:-.288,y-.98,y-.19,bronze);
    lettering(face,text,w/2,y-.875,archDoor?-.38:-.302,span-.52,.55,'#ffe2a2','roman');
  }
  if(key==='mcvickers'&&index===2) {
    // The 1893 guide mentions a light canopy over the broad Madison entrance.
    const left=w*.21,right=w*.79;
    face('#4d5d50',[left,3.17,-2.7],[right,3.17,-2.7],[right,3.55,-.07],[left,3.55,-.07]);
    panel(left,right,-2.7,2.94,3.17,bronze);
    for(const x of [left,right]) {
      face(iron,[x-.05,3.18,-2.65],[x+.05,3.18,-2.65],[x+.05,4.52,-.06],[x-.05,4.52,-.06]);
    }
  }
  if(entrance) {
    // The guide calls this a forty-foot arch. Model that as the span.
    const r=6.096, h=6.04, mid=w/2;
    panel(mid-r,mid+r,-.36,.01,h,iron);
    for(let i=0;i<18;i++) {
      const at=(j,k,z)=>[mid-k*Math.cos(Math.PI*j/18),h+k*Math.sin(Math.PI*j/18),z];
      face(iron,[mid,h,-.36],at(i+1,r,-.36),at(i,r,-.36));
      face(stone,at(i,r,-.74),at(i+1,r,-.74),at(i+1,r+.62,-.74),at(i,r+.62,-.74));
      face(bronze,at(i,r,-.74),at(i,r,-.36),at(i+1,r,-.36),at(i+1,r,-.74));
    }
    for(const s of [-1,1]) {
      const u=mid+s*(r+.31);
      ledge(u-.31,u+.31,-.74,0,h,stone);
      ledge(u-.43,u+.43,-.81,h-.31,h,shade);
    }
    for(let j=-2;j<=2;j++)
      panel(mid+j*2.24-1.03,mid+j*2.24+1.03,-.42,.12,4.54,'#b49b74',2);
    lettering(face,'MASONIC TEMPLE',mid,5.16,-.44,9.54,.67,'#f6da8a','roman');
  }
  if(!custom&&(temple||style==='music'||style==='pavilions'||memorial||style==='palmer')) {
    if(temple) {
      for(const level of [3,17]) {
        const y=shops+(level-1)*step;
        ledge(.06,w-.06,-.39,y-.11,y+.32,shade);
      }
    }
    const ends=temple||memorial?[.12,.88]:[.14,.5,.86];
    for(const t of ends) {
      const x=t*w, r=Math.min(w*.108,4.76);
      face(wall,[x-r,eave,-.13],[x+r,eave,-.13],[x,height,-.13]);
      face(slate,[x-r,eave,-.13],[x,height,-.13],[x,height,rise*.48]);
      face(slate,[x,height,-.13],[x+r,eave,-.13],[x,height,rise*.48]);
      panel(x-.24*r,x+.24*r,-.15,eave+.23*rise,eave+.66*rise,'#8e928d',0);
      if(!light) {
        face(accent,[x-r,eave,-.17],[x-r+.36,eave,-.17],[x,height-.37,-.17],[x,height,-.17]);
        face(accent,[x+r-.36,eave,-.17],[x+r,eave,-.17],[x,height,-.17],[x,height-.37,-.17]);
      }
    }
  }
}

// Cupolas and the cyclorama's polygonal drum. Rows give height, radius,
// and the finish of the band running up to that row, in local metres.
function roundRoof(vertex,[e,n],rows,segments) {
  for(let k=1;k<rows.length;k++) {
    const [lo,r]=rows[k-1], [hi,s,color,alternate]=rows[k];
    const at=(i,h,d)=>{
      const t=i*2*Math.PI/segments;
      return [[e+d*Math.sin(t),n-d*Math.cos(t)],h];
    };
    for(let j=0;j<segments;j++) {
      const a=at(j,lo,r),b=at(j+1,lo,r),c=at(j+1,hi,s),d=at(j,hi,s);
      for(const [point,y] of s?[a,b,c,a,c,d]:[a,b,c])
        vertex(point,y,j%2&&alternate?alternate:color);
    }
  }
}

export function createDowntownFronts(fronts, ground, confidence, detail) {
  const adjacent=detail==='light'?null:serviceWalls(fronts);
  const own=[];
  const result=createFrontTiles(fronts, ground, confidence, detail, 'downtown', (record,base,light,vertex,lid)=>{
    const landmark=LANDMARKS_1893[record.id];
    if(landmark) {
      const lift=Math.max(...record.pts.map(p=>ground(...p))), kit=landmark.draw(record,base,{light,lift});
      for(const piece of kit.build('context:downtown-1893:'+record.id.slice(14),{confidence,detail})) {
        own.push({piece,pick:()=>record});
      }
      return landmark.top;
    }
    const {pts,e,n,height_m:height}=record;
    const style=record.style;
    const rise=roofRise(record);
    const eave=style==='cyclorama'?5.6:height-rise;
    // Plate 149, no. 10. A steep gable above the Venetian’s attic arcade.
    if(record.id==='downtown_1893_venetian') {
      for(let i=0;i<4;i++)elevation(record,i,base,light,vertex,eave,adjacent);
      const midpoint=(a,b)=>a.map((u,i)=>(u+b[i])/2);
      const south=midpoint(pts[0],pts[1]), north=midpoint(pts[2],pts[3]);
      for(const [i,ridge,other] of [[0,south,north],[2,north,south]]) {
        const a=pts[i],b=pts[i+1],c=pts[(i+2)%4];
        vertex(a,eave,colors.brick);vertex(b,eave,colors.brick);vertex(ridge,height,colors.brick);
        for(const [p,y] of [[b,eave],[c,eave],[other,height],[b,eave],[other,height],[ridge,height]])
          vertex(p,y,slate);
      }
      return height;
    }
    // Share roof corners even where the block is slightly skewed.
    const rim=pts.map((p,i)=>{
      const next=pts[(i+1)%4], prev=pts[(i+3)%4];
      return p.map((r,j)=>r+rise*.47*((next[j]-r)/length(next,p)+(prev[j]-r)/length(prev,p)));
    });
    for(let i=0;i<4;i++) {
      elevation(record,i,base,light,vertex,eave,adjacent);
      const j=(i+1)%4;
      if(rise)for(const [p,h] of [[pts[i],eave],[pts[j],eave],[rim[j],height],
        [pts[i],eave],[rim[j],height],[rim[i],height]])vertex(p,h,slate);
    }
    lid(rim,style==='cyclorama'?eave:height,slate);
    let top=height+pedimentRise(record.id.slice('downtown_1893_'.length));
    if(record.id==='downtown_1893_chicago_club')top+=4.81;
    if(record.id==='downtown_1893_studebaker')top+=3.1;
    if(record.id==='downtown_1893_leader'||record.id==='downtown_1893_revell')top+=.84;
    if(style==='cyclorama') {
      // Plate 55 shows a radial roof with a small lantern above the circular hall on atlas section 9.
      const radius=length(pts[0],pts[3])*.48;
      roundRoof(vertex,[e,n],[
        [eave,radius],[12.8,radius,colors.cyclorama,'#b0714b'],[13.03,radius+.3,stone],
        [14.37,radius+.3,'#73848a',iron],[14.59,radius+.57,trim],
        [height-2,radius*.13,slate,'#686961'],[height-1,radius*.13,iron,'#969f9b'],[height,0,bronze]
      ],light?16:32);
    }
    if(record.id==='downtown_1893_mccormick_lake') {
      // View 125, no. 10. Low monitor and two short stacks along the
      // inner edge. Keep the positions relative to the skewed street.
      const [sw,se,,nw]=pts;
      const at=(u,v)=>sw.map((a,i)=>a+u*(se[i]-a)+v*(nw[i]-a));
      const box=(l,r,s,n,h,color)=>{
        const corners=[at(l,s),at(r,s),at(r,n),at(l,n)];
        corners.forEach((a,i)=>{
          const b=corners[(i+1)%4];
          for(const [p,y] of [[a,height],[b,height],[b,h],[a,height],[b,h],[a,h]])vertex(p,y,color);
        });
        lid(corners,h,iron);
      };
      box(.27,.54,.62,.74,height+.88,'#829398');
      top=height+1.48;
      for(const v of [.17,.78])box(.06,.104,v,v+.024,top,colors.brick);
    }
    if(record.id==='downtown_1893_owings') {
      // The northwest turret at Adams and Dearborn follows the silhouette in view 23.
      const [x,y]=pts[3];
      top=height+6;
      roundRoof(vertex,[x+1.47,y-1.54],[
        [height-12,1.92],[height-.38,1.92,colors.brick,bronze],[height+.04,2.12,stone],
        [height+1.31,2.12,iron,trim],[height+1.55,2.27,bronze],[top,0,slate]
      ],16);
    }
    if(record.style==='pullman') {
      // The northwest tower rises above the main 125-foot block.
      top=162*.3048;
      const [,,ne,nw]=pts, sw=pts[0];
      const at=(x,z)=>[0,1].map(i=>nw[i]+(ne[i]-nw[i])*x+(sw[i]-nw[i])*z);
      const tower=[at(.02,.27),at(.19,.27),at(.19,.02),at(.02,.02)];
      for(let i=0;i<4;i++) {
        const p=tower[i],q=tower[(i+1)%4];
        for(const [a,b,c] of [[height,top-3.1,colors.pullman],[top-3.1,top,slate]]) {
          for(const [v,y] of [[p,a],[q,a],[q,b],[p,a],[q,b],[p,b]])vertex(v,y,c);
        }
      }
      lid(tower,top,slate);
    }
    return top;
  });
  result.pieces.push(...own);
  return result;
}

// The southward extension uses the same opening atlas, triangle picking,
// ground datum and confidence grades as the commercial blocks to the north.
export function createFrontTiles(fronts, ground, confidence, detail, district, draw) {
  const light=detail==='light', map=openingAtlas();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,map,roughness:.84});
  material.addEventListener('dispose',()=>map.dispose());
  confidence?.patch(material);
  const tiles=new Map(), pieces=[], footprints=[], palette=new Map();
  for(const record of fronts) {
    const {pts,e,n}=record;
    const k=Math.floor(e/180)+':'+Math.floor(n/180);
    if(!tiles.has(k))tiles.set(k,{positions:[],colors:[],uv:[],grades:[],ranges:[]});
    const tile=tiles.get(k);
    const grades=pts.map(p=>ground(...p)), datum=Math.max(...grades);
    function vertex([u,v],y,color,s=.875,t=.5) {
      tile.positions.push(u,datum+y,-v);
      if(!palette.has(color)) palette.set(color,new THREE.Color(color).toArray());
      tile.colors.push(...palette.get(color));
      tile.uv.push(s,t);
      tile.grades.push(1); // Neither an approximate footprint nor a facade is attested.
    }
    function lid(path,y,tint) {
      for(const i of [0,1,2,0,2,3])vertex(path[i],y,tint);
    }
    const top=draw(record, Math.min(...grades)-datum-.36, light, vertex, lid);
    footprints.push({id:record.id,pts,top:datum+top});
    tile.ranges.push({record,end:tile.positions.length/9});
  }
  for(const [key,tile] of tiles) {
    const geometry=new THREE.BufferGeometry();
    for(const [k,data,size] of [['position',tile.positions,3],['color',tile.colors,3],['uv',tile.uv,2],['_confidence',tile.grades,1]])
      geometry.setAttribute(k,new THREE.Float32BufferAttribute(data,size));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const piece=new THREE.Mesh(geometry,material);
    piece.name='context:'+district+'-1893:'+key;
    piece.receiveShadow=true;
    piece.castShadow=true;
    const ranges=tile.ranges;
    pieces.push({piece,pick:index=>ranges.find(r=>index<r.end)?.record});
  }
  return {pieces,footprints,buildings:fronts.length,decks:[]};
}
