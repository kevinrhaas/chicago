/**
 * A common set of finishes for the Century of Progress. The existing geometry,
 * paint colours and atlas say where the surfaces are. Grain, joints, relief,
 * reflectance and changes of tone at grade are visual estimates. One shared
 * texture array and two bytes per vertex keep the picking and draw ranges intact.
 */
import * as THREE from 'three';
import { pigmentKey, pigments } from './fair-pigments.js';
import {fairLight,fairGain,fountainPhase,illuminations,lampUniforms,lampField} from './fair-lighting-1933.js';

const PLASTER=0, PANEL=1, STONE=2, WOOD=3, ROCK=4, ROOF=5, GLASS=6, METAL=7, SHINGLE=8, MURAL=9, GRANITE=10;
// T-4451. Painted board, canvas, brick, board-formed concrete and porcelain
// enamel on steel. Sixteen is the most the finish byte can name.
const BOARD=11, CANVAS=12, BRICK=13, CONCRETE=14, ENAMEL=15;
const metres=[2.,2.44,3.,2.,2.8,3.2,3,1.5,1.52,.68,4.25,1.2,1.6,1.333,2.4,2.44];
const px=128, count=px*px;
const mix=(a,b,t)=>a+t*(b-a);
const smooth=t=>t*t*(3-2*t);
const clamp=t=>Math.min(1,Math.max(0,t));
const byte=v=>Math.round(255*clamp(v));

// A periodic field with independent grain lengths across and along the face.
function field(nx,ny,random) {
  const tile=Float32Array.from({length:nx*ny},random);
  const result=new Float32Array(count);
  for (let j=0;j<px;j++) {
    const v=j*ny/px, l=Math.floor(v), y=smooth(v-l);
    const a=l*nx, b=(l+1)%ny*nx;
    for (let i=0;i<px;i++) {
      const u=i*nx/px, s=Math.floor(u), t=(s+1)%nx, x=smooth(u-s);
      result[j*px+i]=mix(mix(tile[a+s],tile[a+t],x),mix(tile[b+s],tile[b+t],x),y);
    }
  }
  return result;
}

function courses(x,period,width) {
  const d=x-period*Math.round(x/period);
  return Math.max(0,1-Math.abs(d)/width);
}

// R is linear-light gain centred at .5, GB encode the two components of
// the surface slope. A is roughness. Adjacent layers can never bleed into
// one another through the mip chain, even along a thin projecting cornice.
function makeTexture() {
  let seed=1933;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  const cloud=field(4,4,random), coarse=field(16,16,random);
  const medium=field(48,48,random), fine=field(96,96,random);
  const fibres=field(9,105,random), streak=field(64,5,random);
  const chip=Float32Array.from({length:count},random);
  const data=new Uint8Array(count*4*metres.length);
  const relief=new Float32Array(count);
  function paint(layer,slope,finish) {
    let offset=layer*count*4;
    for (let y=0;y<px;y++) for (let x=0;x<px;x++) {
      const k=y*px+x;
      const [gain,height,rough]=finish(k,x,y);
      relief[k]=height;
      data[offset++]=byte(gain*.5);
      offset+=2;
      data[offset++]=byte(rough);
    }
    offset=layer*count*4;
    for (let y=0;y<px;y++) for (let x=0;x<px;x++) {
      const dx=relief[y*px+(x+px-1)%px]-relief[y*px+(x+1)%px];
      const dy=relief[((y+px-1)%px)*px+x]-relief[((y+1)%px)*px+x];
      data[offset+1]=byte(.5+slope*dx);
      data[offset+2]=byte(.5+slope*dy);
      offset+=4;
    }
  }

  // Fine aggregate and trowel marks. Reserve the narrow straight joints
  // for painted sheets, away from the rendered plaster and sculpted work.
  paint(PLASTER,.12,i=>{
    const grit=.48*chip[i]+.48*fine[i]+.29*medium[i];
    const nap=.5*coarse[i]+.5*cloud[i];
    return [1+.17*grit+.12*nap,.54*grit+.15*nap,.89+.055*fine[i]];
  });
  paint(PANEL,.105,i=>{
    const tooth=.47*chip[i]+.36*fine[i]+.34*streak[i];
    return [1+.091*tooth+.052*coarse[i],.21*tooth,.68+.07*fine[i]];
  });
  const beds=Float32Array.from({length:32},random);
  paint(STONE,.2,(i,x,y)=>{
    const row=Math.floor(y/16), u=x+16*(row%2);
    const joint=Math.max(courses(u,32,.84),courses(y,16,.92));
    const block=beds[row*4+Math.floor(u/32)%4];
    const pits=.32*chip[i]+.41*fine[i]+.32*medium[i]+.55*coarse[i];
    return [1-.25*joint+.09*block+.18*pits,.22*pits-.85*joint,.85+.07*block];
  });
  paint(WOOD,.125,(i,x,y)=>{
    // Growth rings bend across fibres with a longer wavelength along the log.
    const grain=Math.sin(y*2*Math.PI*33/px+5*cloud[i]+.51*coarse[i]);
    const line=.47*grain+.72*fibres[i]+.19*chip[i];
    return [1+.33*line+.14*cloud[i]+.12*coarse[i],line*.48,.81+.075*grain];
  });
  paint(ROCK,.22,(i,x,y)=>{
    const bed=6*Math.sin(y*Math.PI/8+cloud[i]*2)+4*coarse[i]+2*medium[i];
    const fissure=courses(y+.52*bed,16,1.31);
    const chips=.48*medium[i]+.33*fine[i]+.29*chip[i]+.52*coarse[i];
    return [1+.37*chips+.17*cloud[i]-.28*fissure,.62*chips-.39*fissure,.92];
  });
  paint(ROOF,.13,(i,x,y)=>{
    const lap=courses(y,32,.9), grit=.59*chip[i]+.33*fine[i]+.38*medium[i];
    return [1+.2*grit+.13*coarse[i]-.23*lap,.33*grit-lap,.87+.07*grit];
  });
  paint(GLASS,.035,i=>{
    const wipe=.62*streak[i]+.33*cloud[i]+.18*fine[i];
    return [1+.13*wipe,.14*wipe,.32+.047*wipe];
  });
  paint(METAL,.036,i=>{
    const brush=.42*fibres[i]+.2*chip[i]+.48*cloud[i];
    return [1+.12*brush,.22*brush,.55+.064*brush];
  });

  paint(SHINGLE,.14,(i,x,y)=>{
    const row=Math.floor(y/16);
    const joint=courses(x+(row%2)*8,16,.85);
    const lap=courses(y,16,1.11);
    const cut=streak[i]*.62+chip[i]*.26+coarse[i]*.41;
    return [1-.21*joint-.33*lap+.24*cut,.23*cut-.58*joint-.91*lap,.84];
  });

  // Estimated hand lettering and scenic paint. Broken bristle tracks
  // catch raking light in the last few metres. The coat has no panel
  // seams through the artwork and only a broad, matte highlight.
  paint(MURAL,.15,(i,x,y)=>{
    const theta=y*2*Math.PI*29/px+coarse[i]*1.5+cloud[i]*4;
    const bristles=.48*fibres[i]+.26*streak[i]+.18*Math.sin(theta);
    const stroke=.66*bristles+.23*medium[i]+.11*chip[i];
    return [1+.18*stroke+.045*coarse[i],stroke*.65,.91+.055*bristles];
  });

  // Adler’s polished rainbow granite. The veins sweep across the
  // blocks, with finer crystalline flecks and much less relief than stone.
  paint(GRANITE,.047,(i,x,y)=>{
    const phase=2*Math.PI*(x+3*y)/px+3.1*cloud[i]+.86*coarse[i];
    const vein=Math.pow(.5+.5*Math.cos(phase),9);
    const grain=.66*chip[i]+.34*fine[i]+.23*medium[i];
    return [1.034-.21*vein+.21*grain+.14*cloud[i],.18*grain,.43+.09*grain];
  });

  // T-4451. The five later finishes draw after the eleven above, so the
  // earlier layers keep their exact noise.
  const tones=Float32Array.from({length:160},random);
  // Painted shiplap, eight 150 mm boards to the tile. The grain shows
  // faintly through the paint and each board keeps its own tone.
  paint(BOARD,.16,(i,x,y)=>{
    const row=Math.floor(y/16), t=(y-16*row)/16;
    const seam=courses(y,16,1.1);
    const butt=courses(x+40*(row%3),128,.8)*(row%4===1 ? 1 : 0);
    const grain=.55*fibres[i]+.22*chip[i]+.18*fine[i];
    const lap=t>.8 ? (t-.8)*5 : 0;
    return [1-.4*seam-.25*butt+.07*tones[row%8]+.11*grain-.1*lap,
      .28*grain-1.1*seam-.6*butt-.35*lap,.8+.05*grain];
  });
  // Cotton duck: slubs in the weave, sewn widths about 0.8 m apart and the
  // soft sag between the frame's bars.
  paint(CANVAS,.09,(i,x,y)=>{
    const slub=.45*streak[i]+.35*chip[i]+.25*fine[i];
    const seam=courses(x,64,.9);
    const sag=.55*cloud[i]+.35*coarse[i];
    return [1+.07*slub+.09*sag-.16*seam,.22*slub+.45*sag-.55*seam,.94];
  });
  // Common brick: twenty courses and six stretchers a row, each brick its own
  // fired tone, the mortar raked back a little.
  paint(BRICK,.22,(i,x,y)=>{
    const ch=128/20, bw=128/6;
    const row=Math.floor(y/ch), u=x+(row%2)*bw/2;
    const joint=Math.max(courses(y,ch,.85),courses(u,bw,.85));
    const brick=tones[(row*6+Math.floor(u/bw)%6)%120];
    const pits=.3*chip[i]+.3*fine[i]+.22*medium[i];
    return [1+.17*brick+.12*pits+.22*joint,.25*pits-.9*joint,.88+.05*brick];
  });
  // Concrete cast against 300 mm form boards: the board edges and grain print
  // into the face, with fine aggregate and a few blowholes.
  paint(CONCRETE,.14,(i,x,y)=>{
    const row=Math.floor(y/16);
    const line=courses(y,16,.8);
    const imprint=.5*fibres[i]+.3*streak[i];
    const hole=Math.max(0,chip[i]-.93)*14;
    const agg=.38*fine[i]+.34*medium[i]+.28*chip[i];
    return [1+.09*agg+.05*imprint+.06*tones[120+row%8]-.17*line-.3*hole,
      .3*agg+.12*imprint-.55*line-.8*hole,.9];
  });
  // Vitreous enamel on pressed steel, 0.61 by 1.22 m panels. A faint orange
  // peel and a glossy coat; the joints are cut again in the shader.
  paint(ENAMEL,.03,(i,x,y)=>{
    const peel=.5*fine[i]+.3*medium[i];
    const joint=Math.max(courses(x,32,.8),courses(y,64,.8));
    return [1+.03*peel+.035*cloud[i]-.35*joint,.12*peel-.8*joint,.2+.04*peel+.45*joint];
  });

  return data;
}

function finishMap(data,size) {
  // Cut the painted sheet joints at final resolution. Both edges meet
  // across the repeat. Scale the two opposing lips by texel coverage so
  // the estimated 10 mm reveal stays narrow on the smaller maps too.
  const lip=Math.min(1,.005*size/metres[PANEL]);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=x%(size/2);
    const dx=u===0 ? -1 : u===size/2-1 ? 1 : 0;
    const dy=y===0 ? -1 : y===size-1 ? 1 : 0;
    if (!(dx||dy)) continue;
    const i=4*(PANEL*size*size+y*size+x);
    data[i]=Math.round(data[i]*(1-.31*lip));
    data[i+1]=byte(data[i+1]/255+.105*dx*lip);
    data[i+2]=byte(data[i+2]/255+.105*dy*lip);
    data[i+3]=byte(data[i+3]/255+.095*lip);
  }
  const texture=new THREE.DataArrayTexture(data,size,size,metres.length);
  texture.name='Century of Progress finishes';
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}

// Reuse the CC0 Poly Haven white stucco scan and the photographed materials
// already shipped for 1871. The construction photographs establish the type
// of exterior. These present-day samples supply grain, never whole facades.
async function scannedFinish(original) {
  const {resolveBases}=await import('./scene-loader.js');
  const root=resolveBases().assetBase;
  const size=navigator.deviceMemory<=4 ? 256 : 512;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  function read(img,layer=0) {
    // The undercoat comes from a canvas. Using an undefined source size
    // silently leaves the last photograph in the readback buffer.
    const w=img.naturalWidth ?? img.width;
    ctx.drawImage(img,0,w*layer,w,w,0,0,size,size);
    return ctx.getImageData(0,0,size,size).data;
  }
  const plaster='interiors_cc0/masters/lime_plaster/lime_plaster_';
  async function scan(path) {
    const img=new Image();
    img.decoding='async';
    img.src=new URL('textures/'+path,root).href;
    await img.decode();
    return img;
  }
  const [paint,normal,strip,wood]=await Promise.all([
    scan(plaster+'basecolor.jpg'),scan(plaster+'normal_gl.jpg'),
    scan('photo_1871_cc0/detail/surfaces_strip.jpg'),
    // The crossing and cabins have individual boards or logs in the
    // geometry. Use continuous fibres instead of printing extra joints.
    scan('interiors_cc0/masters/grained_wood/grained_wood_basecolor.jpg').catch(()=>null)
  ]);
  const lime=read(paint), slopes=read(normal);
  // All samples are in linear gain around the building's own color.
  // The photographic material replaces the small-scale pattern, leaving
  // the original construction joints in place on painted sheet walls.
  const output=new Uint8ClampedArray(size*size*4*metres.length);
  const grain=new Float32Array(size*size);
  const samples=[
    // Strip index or image, contrast, relief, undercoat. The stone and
    // shingle scans already contain courses. Remove the fallback grid
    // from both light and relief when those photographs arrive.
    [lime,4.7,.44,1.1],[lime,3.1,.24,1.35],[1,.54,.21,0],wood ? [read(wood),1.52,.41,.64] : [lime,0,0,1],
    [7,.49,.23,.78],[8,.48,.14,.84],[lime,.86,.018,.88],[6,.18,.036,1.1],
    [4,.73,.18,0],[lime,.96,.11,1],[lime,1.12,.055,1],
    // T-4451. Board is the 1871 clapboard photograph under paint, brick the
    // 1871 wall, concrete the fine aggregate over its form lines.
    [2,.46,.3,0],[8,.2,.03,1],[0,.5,.24,0],[8,.42,.12,.85],[lime,.1,.008,1]
  ];
  // Interpolate the undercoat in canvas space before folding in the
  // scan. Treat packed values as opaque, so roughness stays independent.
  const source=document.createElement('canvas');
  source.width=source.height=px;
  const small=source.getContext('2d');
  const packed=small.createImageData(px,px);
  for (let k=0;k<samples.length;k++) {
    const [layer,gain,bump,depth]=samples[k];
    const photo=typeof layer==='number' ? read(strip,layer) : layer;
    packed.data.set(original.subarray(k*count*4,(k+1)*count*4));
    // Resize the roughness as its own signal. Alpha in a canvas would
    // premultiply the other three channels, so interpolating it there
    // would also disturb the colour and slope.
    for (let c=3;c<packed.data.length;c+=4) packed.data[c]=255;
    small.putImageData(packed,0,0);
    const under=read(source);
    let total=0;
    for (let i=0;i<grain.length;i++) {
      // Dark Wood runs along U. Its red channel carries the clearest grain.
      const value=photo[i*4+(k===WOOD ? 0 : 1)];
      total+=value;
      grain[i]=value;
    }
    const grey=total/grain.length;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
      const i=y*size+x;
      const u=x*px/size|0,v=y*px/size|0;
      const a=i*4, b=(k*size*size+i)*4;
      const delta=(grain[i]-grey)*gain;
      const dx=photo===lime ? slopes[i*4]-128 :
        grain[y*size+(x+size-1)%size]-grain[y*size+(x+1)%size];
      const dy=photo===lime ? 128-slopes[i*4+1] :
        grain[(i+size*size-size)%grain.length]-grain[(i+size)%grain.length];
      output[b]=Math.max(52,128+(under[a]-128)*depth+delta);
      output[b+1]=128+(under[a+1]-128)*depth+bump*dx;
      output[b+2]=128+(under[a+2]-128)*depth+bump*dy;
      const rough=depth ? original[((k*px+v)*px+u)*4+3] : 216;
      output[b+3]=rough-.34*delta;
    }
    // Yield between layers while the visitor continues the walk.
    if (k%2) await new Promise(resolve=>setTimeout(resolve,0));
  }
  return finishMap(new Uint8Array(output.buffer),size);
}

// Passenger benches and the two floor coverings take a dull grain.
// T-4605. The Sky Ride's landing slabs and leg piers: as bare metal they mirrored the blue sky.
const skySlab=pigments([0xbcb3a0,0xc5bdae,0xb9b3a4]);
const stadiumTimber=pigments([0x886744,0x816347,0x917351,0x846648,0x684932,0x654f3a,0x73583d]);
const stadiumTile=pigments([0x704337,0x8b533b]);
const stadiumTurf=pigments([0x687c43,0x63783e,0x687b40,0x63773d]);
const skyCabin=pigments([0x64382a,0x975038,0x84452d,0x655f56,0xb57656]);
const panes=pigments([
  0x456271,0x638698,0x39474b,0x26405a,0x506a75,0x3c5461,0x42616d,
  0x617c83,0x45616b,0x53626a,0x45606a,0x46606a,0x52717b,0x315264,
  0x597d8b,0x364c56,0x435966,0x567188,0x557377,0x86adbc,0x486276,
  0xa3cdd0,0xd5ded0,0xf9e1a9,0xc1d7ca,0xefe8c8, // Time and Fortune reading room
  0x54646b,0x5a7884,0x416277,0x638699,0x52616a,0x738e9c,
]);
const turnsWood=pigments([0xbfa589,0xd6bd99,0xf2dfbc,0xfff0d3,0x97755c,0x795037,0x704930,0x573b30]);
const wilsonPoles=pigments([0xa58456,0xcaa365,0xb48953,0xc69b63,0x98754c]);
const stack=pigments([0x9e896e,0xbda88c,0xcbb9a4]);
const clay=pigments([0x684434,0x86563d,0xa06c4b,0xb78664,0x95674d,
  0x573a2e,0x6a4636,0x7f5642,0x94674d,0xa5775a,0xb58869,0xc39a7b,0xcfaa8c]); // the eight tones, T-4604
const metal=pigments([0x81969e,0xbfc8c5,0xb7c6c7,0xd4d6d2,0xbfc6ba,0x719197,
  0x453a31,0xa38462,0x89674b,0x9a7353,0x89705a,0xb7924e,0xc89c4e,0xbf9952,0xebbb59,
  0x4c5657,0xc6c6bf,0xb48046,0x373e40,0xd2a65a,0x764432,0xd2d5ce,0x959f9d,0xa8a99a,0xd9c59d,
  0x34457f,0xc3d0da,0xb4b9b7,0x6b5a4a]); // the last four are the Travel and Transport dome's steel, T-4661
const planks=pigments([0xba966b,0xb59065]); // Dance Ship
// Painted Owens-Illinois glass bricks scatter reflections. Keep their
// mortar and clear doorway glazing separate. Role 15 preserves their
// unlit night surface without taking a new texture layer or attribute.
const bricks=pigments([0x6c9896,0xb9cfb9,0xc2cc8d,0x467477,0x608885,0xf5ba50,0xe2a13f]);
// The translucent panes above Shedd's drum diffuse the sky as well.
const sheddSkylight=pigments([0x314449,0x35494d]);
const DIFFUSE_GLASS=15;
const canvas=pigments([0xf8bb30,0x201e23,0xdfb252]);
const masonry=new Set(['prairie_1801','prairie_1900','adler_planetarium','field_museum_natural_history','john_g_shedd_aquarium',
  'maya_temple','sample_residence_b','victory_monument_1933']);
// T-4451. The fair's small stands, booths, sheds and service buildings take
// painted boards rather than sheet board (L-1933-fair-finishes-4451).
const boarded=new Set(['midway_games','ride_booths','carlsons_kiosk','carlsons_amenities','midway_washrooms',
  'scenic_railway_lot_1933','midway_belgium_stand','midway_morocco_stand','paris_adjacent_stand',
  'lincoln_drive_booths','radio_booths','avenue_of_flags_booths','south_gate_stand','palwaukee_kiosk',
  'south_road_kiosk','south_guard_room','fire_house_store','exhibits_carpenter_electric_shop',
  'domestic_animals','edwards_rancho','seminole_grounds_1933','fort_pageant','pageant_toilets_north',
  'pageant_toilets_south','sky_ride_office','radiator_booths','firestone_arcade','chair']);
const brick=new Set(['common_brick_house']);
const concrete=new Set(['soldier_field','urn','drinking','south_access_1933']);
// T-4598. The lagoon's bank wall and its coping (shore-1933.js) are cast concrete.
concrete.add('lagoon_shore_1933');
// T-4605. Jantzen's Beach (lake-shore-1933.js): canvas umbrellas, timber decks, painted board.
boarded.add('jantzen_beach_1933');
const beachDeck=pigments([0xa98d66,0xb59a72,0x9c825d,0xae9169,0x6f5b44]);
const beachCanvas=pigments([0xcf3b2c,0xf3ead2,0x1f6f8c,0xe0a526,0xf6efdc,0x2f7d4c,0xd8632a,0xf2dfae]);
const enamel=new Set(['armco_ferro_house','general_houses']);
const canvasIds=new Set(['scout_camp_1933','umbrella','parasol','awning']);
// T-4462. The reflective water, concrete coping and granular sand within
// the stands have their own finishes. Horizontal water gets no window light.
const floridaWater=pigments([0x4f6f6a]), floridaCurb=pigments([0xb7ad98]), floridaSand=pigments([0xc9b48a]);
// The cypress poles and palmetto thatch of the Seminole camp: grain runs
// down each pole and down the slope of each roof.
const thatched=new Set(['seminole_village_1933','seminole_grounds_1933']);
// T-4571. The railways' own kit (rail-kit-1933.js: the Illinois Central
// electrics, the elevated's viaducts, stations and cars, the Cermak motor
// coach) and the south approach bridge fell to painted wallboard, sheet
// joints and all. Their builders name the paints: steel and enamelled steel,
// with timber decks, seats and sashes; concrete and cut stone on the bridge.
const steelwork=/^(elevated_|crt_motor_|ic_electric_)/;
const railTimber=pigments([0x634639,0xd49145,0x8e6846,0x84735c,0x655749,0x4c372c]);
const railRubber=pigments([0x18171b]);
const accessStone=pigments([0xe0dacf]);
// T-4571. The village's front screens are palmetto thatch hung on a frame:
// narrow fronds running down the screen, not one board along it.
const thatchScreen=pigments([0xa98a55]);
// Its painted banners are scenic paint on cloth, not a plank.
const villageBanner=pigments([0x7a3a24,0x2f5a3a]);
// Fair furniture: the bench ends, kiosk bands and planter hoops are steel;
// the kiosk counters are painted board under a canvas top.
const furnitureSteel=pigments([0x313938]);
const walnutPaint=pigments([0x75513a]);
const kioskCanvas=pigments([0xfaedcf]);
const kioskBoard=pigments([0xddd3ba]);
// T-4600. The Belgian and Moroccan villages: brick, coursed stone, limewash,
// tiles, setts and carpentry, each named by its paint.
const villages=new Set(['belgian_village_1933','moroccan_village_1933']);
const villageFinish=[
  [BRICK,pigments([0x96634b,0x8a6552,0x7d5b4b,0x8f5f4a,0x9a5d47,0x74584a,0x98664c,0xa5563f,0xa5917c])],
  [STONE,pigments([0xa89a80,0xcbb893,0xc3b18e,0xbfae8d,0xcfc2a4,0xb0a184,0xb99b78,0x8f8571,0xd2c5a8,0xb9a88a])],
  [SHINGLE,pigments([0x5d5a5c,0x6d5f58,0x6b5a50,0x5b636d,0x8a4534,0x6b4a40,0x4f4643,0x7c3f33,0x4f5a68,0x7c4a3b,0x8c8069])],
  [WOOD,pigments([0x4d3a2b,0x54402f,0x3f5b46,0x7a3a2c,0x39506b,0x5d4634,0x6b4d35,0x8a6a4a,0x6d4a31,0x7b5638,0x3b2c22])],
  [CANVAS,pigments([0x9c3b2e,0xc08a35,0x38566f,0x6f7f4a,0x7a2f3b,0xd9c9a0,0xeadfc4,0x262225,0xd8a92f,0xa5332b])],
];
const villageLayer=paint=>villageFinish.find(([,set])=>set.has(paint))?.[0] ?? PLASTER;
// The Oriental Village's show tent and the sheet metal of its domes.
const showCanvas=pigments([0xddcfa8,0xc2a673]), domeMetal=pigments([0xc39337,0x8a6431]);
const lagoonBridges=new Set(['north_bridge_1933','science_bridge_1933','venetian_bridge_1933','lagoon_landing_1933']);
const timber=new Set(['bench','lido','lido_floor','kiosk','lincoln_group_cabins','rutledge_tavern_1933','fort_dearborn_1933',
  'pageant_stage','pageant_grandstand','wigwam_1933','receiving_shed',
  'sample_residence_c','sample_residence_d','table','planter','seminole_village_1933']);
const plaster=new Set(['florida_tropical_house','streets_paris','infant_incubators_1933','oriental_village_1933',
  'hall_of_religion','christian_science_pavilion','italian_pavilion',
  'design_for_living','home_planning_residence',
  'midway_miniature_village','heidelberg_1933','sinclair_exhibit',
  'edwards_rancho','fishers_restaurant','glessner_walk_1933','pantheon_guerre_1933','battle_gettysburg_1933',
  'midway_sheds_1933','midway_ring_1933','midway_show_annex_1933','circle_swing_1933','midway_drive_stands_1933']);

// Use the existing paint assignments so the lamp covers, illuminated
// letters and translucent inserts light independently of the structure.
const midwayBulb=pigments([0xfaedcf]);
const villageStone=pigments([0xb49d86,0xcbbb9f,0xd0c0a6,0xbaa586,0xc3b393,0xbda786,0xc5b08e,0xbaa78f]);
// Assign the track bed, ties and painted ironwork separately. The
// pale platform and stair treads keep the fine aggregate finish.
const railBed=pigments([0x746f62]), ties=pigments([0x655442]);
const platform=pigments([0xa49781,0xbdb5a6,0xd7d0b9,0xbcb8ab]);
// T-4603. The rooms seen through the exhibited cars' windows: wood lining, seat
// plush and blinds, a painted ceiling; and the coal in the tenders.
const carWood=pigments([0xa87850,0x8e7a68,0x8a7a5e]), carCloth=pigments([0x86a07b,0xb0615a,0xd9c79b,0xece2c8]);
const carCeiling=pigments([0xf6eed8]), tenderCoal=pigments([0x2b2e30,0x474c4e]);
const bridgeIron=pigments([0x20232b]);
// T-4592. Enchanted Island's miniature railroad (island-railway-1933.js):
// stone ballast, timber sleepers, the coaches' wooden seats and painted steel.
const islandBallast=pigments([0x8c8171,0x8a8072]);
const islandTimber=pigments([0x573c2a,0x6b4c34,0x644630,0x984c2f,0xb26634]);
const islandSteel=pigments([0x463b38,0x524541,0xa6a4a0,0x292d32,0xd5a04d,0xa72d21,0x145449,
  0xa6a9a7,0x3b4344,0xadaba1,0xffefb6,0x214358,0xbd4030,0x17485b]);
// T-4592. Hollywood (island-three-1933.js): the Sound Stage's glazed base and
// doors are glass; the outdoor sets' backs are canvas flats on timber frames.
const hollywoodGlass=pigments([0x26323f,0x2d3a48,0x1d2731]);
const hollywoodTimber=pigments([0xa98558,0x8a6c47]), hollywoodCanvas=pigments([0xcfbf9c]);
// T-4604. The history group's log walls (log-walls-1933.js): lime chinking and
// earth, rubble stone, and the shakes. Only a named shake paint is shingled
// there, or the round tops of the upper logs would be.
const logBuilt=new Set(['fort_dearborn_1933','lincoln_group_cabins','rutledge_tavern_1933']);
const logChink=pigments([0xe2d8c3,0xd8caae,0xc9b48f,0x4b4a30]);
const logStone=pigments([0xefe6d4,0xe2d7c2,0xf4ecdc,0xd6c9b2,0xd9cfbb,0xcdc1aa,0xe2d9c6,0xc3b69f,0xa99d87,0xb7ab95]);
const logShakes=pigments([0x6d5a48,0x62503f,0x776250,0x5a4a3b,0x6b5540,0x955d34,0x865d40,0xa37a54,0x816047,0x98714d,
  0xa36236,0xac6a39,0x88532e,0x945734,0x8a6a4c,0x7b5d42,0x99775a,0x725640]);
const lampGlass=pigments([0xf7edd2,0xfaedcf]);
const readingRoom=pigments([0xa3cdd0,0xd5ded0,0xf9e1a9,0xc1d7ca,0xefe8c8]);
const hallRibs=pigments([0xfff8ec,0x356185,0x719197]);
const spray=pigments([0xc8ece7,0xd6f2ef,0xe3fffa]);
const grass=pigments([0x697442]);
const scale=pigments([0xaf4034,0x605243]);
const neonNumbers=pigments([0x253439]);
const letter=pigments([0xfff1cb]),board=pigments([0xe7d5b2]);
const gmNeon=pigments([0x43494a,0x292628]);
const ripleySign=pigments([0xfff2d6]);
// T-4593: ODDITORIUM, under the row of ten hooded fittings in the street photograph.
const odditorium=pigments([0xfff3d7]);
const posters=pigments([0xfff9ea]);
const slots=pigments([0xfff3c9]), flutes=pigments([0x6c5b76,0x584b66]);
const electricJet=pigments([0xcbebeb,0x87b6be,0x365762,0x679597]);
const mirror=pigments([0x4d878d,0xd5dcda,0xa4b9bd]);
const tread=pigments([0xcac6b9]);
const gateWall=pigments([0xaf4034,0x558177]);
// T-4444. The Midway's show fronts, rides and restaurants take the same
// clear wash as the gates (Guide p. 29, the fair's general practice) and
// every lamp-paint bulb on them lights. So do the Pabst Casino's front and
// its glass. Which faces and how strongly are estimates (NIGHT.md).
const midway=new Set(['streets_paris','infant_incubators_1933','paris_adjacent_stand','midway_morocco_stand','heidelberg_1933',
  'carlsons_restaurant','oriental_village_1933','midway_funhouse','edwards_rancho','flying_turns_entrance',
  'lindy_loop_1933','bozo_1933','midway_games','ride_booths','fishers_restaurant','midway_miniature_village',
  'dance_ship_1933','carters_mystery_show','midway_show_fronts','heydey_1933','rapids_1933','seminole_village_1933',
  'belgian_village_1933','moroccan_village_1933','pantheon_guerre_1933','battle_gettysburg_1933',
  'midway_sheds_1933','midway_ring_1933','midway_show_annex_1933','circle_swing_1933','midway_drive_stands_1933']);
// T-4635. The Walgreen store and the restaurant by the diorama, their letters as lamps.
for(const id of ['walgreen_luncheonette','lagoon_lunch_room'])midway.add(id);
// T-4624. Egypt's temple, the Edison Memorial and the Cactus Pergola take the same evening wash.
const smallLit=['egyptian_temple_1933','edison_memorial','leif_eriksen_concession'];
// Both museums are faced in smooth white marble: veins and fine sawn joints, no rough courses.
const marble=new Set(['field_museum_natural_history','john_g_shedd_aquarium']);
const pabstGlass=pigments([0x3d4a57]);
// The shop windows on Time–Fortune's two ends open on the lit reading room.
const fortuneEnds=pigments([0x263739,0x2d4245]);
const towers=new Set(['gate_23rd_1933','north_entrance_booths','general_motors','hall_of_religion','electrical_court',
  'electrical_radio','federal_building','states_building','sears_roebuck','illinois_host_house']);
const floodlit=new Set([...towers,'hall_of_science_1933','time_fortune_1933',
  'firestone_1933','havoline_thermometer','general_exhibits','adler_planetarium',
  'field_museum_natural_history','john_g_shedd_aquarium','chinese_lama_temple',
  'administration_1933','italian_pavilion','swedish_pavilion','foods_agriculture',
  'dairy_exhibit','carters_mystery_show','midway_show_fronts','streets_paris',
  'horticultural_1933','travel_and_transport','chrysler_motors','pabst_casino_1933',...midway,...smallLit]);
// T-4446. The motor showrooms behind their glass: the ceiling lamps light as
// lamps; what faces them (the floor, the daises, roofs and bonnets) takes the
// strong even light (4) and the walls and the cars' sides the softer wash (10),
// so the cars keep their form. Depth, finish and lamps are reconstructed.
const showroomLamp=pigments([0xfff4dc]), showroomFloor=pigments([0x6e5f4f]);
const carMetal=pigments([0xbdb8ad,0x6b665c]);
// T-4638. Places lit by their own lanterns after dark (L-1933-villages-lamplight-4638 and
// its fellows): the villages, the log-built history group, the exhibited trains and the
// Air Show. Their floors and walls take the lamps near them (role 12 below 50 m), their
// windows and open shops are lamplit rooms (11), and what is inside a car's windows is
// lit as a room (4).
const lanternLit=new Set(['belgian_village_1933','moroccan_village_1933','fort_dearborn_1933','lincoln_group_cabins',
  'rutledge_tavern_1933','wigwam_1933','travel_rail_exhibit_1933','air_show']);
const lamplitRoom=pigments([0x5a3214,0x3a2010]);
const airLetters=pigments([0xfff8e6]);
// The Brown Derby and its shops take the fair's clear exterior wash (Guide pp. 28-29), its name and
// its windows light; they stood as black boxes in Hollywood's lit street.
const derby=new Set(['hollywood_1933','hollywood_beach_1933','hollywood_shops_1933']);
const derbyLetters=pigments([0xf3e4bd]), derbyGlass=pigments([0x2f3a40]);
function lanterns(id,paint,layer,up,low) {
  if(lampGlass.has(paint))return 7;
  if(id==='travel_rail_exhibit_1933'&&(carWood.has(paint)||carCloth.has(paint)||carCeiling.has(paint)))return 4;
  if(id==='air_show'&&airLetters.has(paint)&&low>4.6)return Math.abs(up)>.65&&low<4.8?12:11;
  if(lamplitRoom.has(paint)||(layer===GLASS&&Math.abs(up)<.65))return 11;
  return up>.3&&low>2.6?0:12; // no light on the roofs
}
function lighting(id,paint,layer,up,low,lit,edge) {
  if(lanternLit.has(id))return lanterns(id,paint,layer,up,low);
  if(derby.has(id)) {
    if(id==='hollywood_beach_1933'&&derbyLetters.has(paint)&&Math.abs(up)<.65&&low>2.6)return 11;
    if(derbyGlass.has(paint)&&Math.abs(up)<.65)return 9;
    lit=true;
  }
  if(id==='motor_showroom_1933')return showroomLamp.has(paint)?11:up>.5?4:10;
  if(midway.has(id) && midwayBulb.has(paint))return 7;
  if(id==='pabst_casino_1933' && pabstGlass.has(paint) && Math.abs(up)<.65)return 9;
  if(lampGlass.has(paint)&&lagoonBridges.has(id))return 7;
  if(id==='standard'||id==='globe')return lampGlass.has(paint)?7:0;
  if(id==='whiting_nash_1933') {
    if(scale.has(paint)&&low>22)return 6;
    if(readingRoom.has(paint))return 3;
    return low>3.9?4:2;
  }
  if(id==='time_fortune_1933'){
    if(readingRoom.has(paint))return 3;
    if(fortuneEnds.has(paint) && Math.abs(up)<.65)return 9;
    if(layer===MURAL||low>7.32)return 4;
    if(low>=4.95)return 0;
  }
  if(id==='havoline_thermometer' && low>=5.9){
    if(scale.has(paint))return 6;
    if(neonNumbers.has(paint))return 11;
  }
  if(id==='havoline_thermometer'&&low>=4.8&&Math.abs(up)<.65)return 10;
  if(id==='hall_of_religion'&&(low>19.7||(layer===GLASS&&low>6.8)))return 0;
  if(id==='electrical_court'){
    if(slots.has(paint))return 4;
    if(flutes.has(paint))return 10;
    if(electricJet.has(paint)||mirror.has(paint))return 15;
    if(low<.1&&up>.9&&tread.has(paint))return 15;
  }
  if((id==='electrical_court'||id==='electrical_radio')&&gateWall.has(paint)&&Math.abs(up)<.65)return 10;
  if(id==='firestone_1933'){
    if(spray.has(paint))return 8;
    if(letter.has(paint))return 13;
    if(board.has(paint))return 14;
  }
  if(id==='midway_show_fronts'||id==='carters_mystery_show'){
    if(lampGlass.has(paint))return 7;
    if(id==='midway_show_fronts' && low>10.9 && ripleySign.has(paint))return 11;
    if(id==='midway_show_fronts' && odditorium.has(paint))return 4;
    if(id==='carters_mystery_show' && posters.has(paint))return 4;
  }
  if(id==='general_motors' && low>=14.46-.01 && gmNeon.has(paint))return 11;
  // T-4444: only the towers' broad shaft and deck faces are washed. The
  // ropes, stays, lattice and every member under 2 m across stay dark steel.
  if(id==='sky_ride_1933')return layer===GLASS?9:low>55&&edge>=2&&Math.abs(up)<.65?12:0;
  if(Math.abs(up)>.65)return 0;
  if(layer===GLASS)return 9;
  if(!lit)return 0;
  if(id==='hall_of_science_1933' && hallRibs.has(paint))return 5;
  if(towers.has(id) && low>5)return 10;
  return 2;
}

// T-4451. A sheet drawn twice, once from each side (awnings, canopies and
// tent cloths), has two coplanar faces looking opposite ways. Group the faces
// by plane and mark those that overlap a face of the other side.
function twoSided(p) {
  const count=p.length/9, planes=new Map(), sheet=new Uint8Array(count), box=new Float32Array(count*6);
  for (let t=0;t<count;t++) {
    const o=9*t;
    const ux=p[o+3]-p[o], uy=p[o+4]-p[o+1], uz=p[o+5]-p[o+2];
    const vx=p[o+6]-p[o], vy=p[o+7]-p[o+1], vz=p[o+8]-p[o+2];
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    const n=Math.hypot(nx,ny,nz);
    if (n<1e-6) continue;
    nx/=n; ny/=n; nz/=n;
    // Only sloping sheets are hung cloth. Skip walls and flat roofs early.
    if (Math.abs(ny)<=.12 || Math.abs(ny)>=.985) continue;
    // One orientation for both sides of the plane; the sign says which.
    const flip=nx<-1e-3 || (Math.abs(nx)<=1e-3 && (ny<-1e-3 || (Math.abs(ny)<=1e-3 && nz<0)));
    const side=flip ? -1 : 1;
    const d=side*(nx*p[o]+ny*p[o+1]+nz*p[o+2]);
    const dir=((Math.round(side*nx*50)+50)*101+Math.round(side*ny*50)+50)*101+Math.round(side*nz*50)+50;
    const key=dir*2147483648+Math.round(d*200)+1073741824;
    let plane=planes.get(key);
    if (!plane) planes.set(key,plane={pos:[],neg:[]});
    (flip ? plane.neg : plane.pos).push(t);
    for (let a=0;a<3;a++) {
      box[6*t+a]=Math.min(p[o+a],p[o+3+a],p[o+6+a])-.01;
      box[6*t+3+a]=Math.max(p[o+a],p[o+3+a],p[o+6+a])+.01;
    }
  }
  const meet=(a,b)=>box[6*a]<=box[6*b+3] && box[6*b]<=box[6*a+3] && box[6*a+1]<=box[6*b+4] &&
    box[6*b+1]<=box[6*a+4] && box[6*a+2]<=box[6*b+5] && box[6*b+2]<=box[6*a+5];
  for (const {pos,neg} of planes.values()) {
    if (!pos.length || !neg.length || pos.length*neg.length>40000) continue;
    for (const a of pos) for (const b of neg) if (meet(a,b)) sheet[a]=sheet[b]=1;
  }
  return sheet;
}

// The facing and tilt of one triangle, from its corners. Level faces (and
// slivers with no area) take the plan; every other face takes the compass
// step nearest its facing. Faces within a sixteenth of a step of one already
// seen take that one's step, so the triangles of one wall never fall either
// side of a rounding edge and their grain meets across the diagonal.
function faceFrame(p,k,seen) {
  const ux=p[k+3]-p[k], uy=p[k+4]-p[k+1], uz=p[k+5]-p[k+2];
  const vx=p[k+6]-p[k], vy=p[k+7]-p[k+1], vz=p[k+8]-p[k+2];
  const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  const length=Math.hypot(nx,ny,nz);
  if (!(length>0)) return [0,126];
  const s=ny/length;
  if (Math.abs(s)>.98) return [0,s>0 ? 126 : 0];
  const turn=(Math.atan2(nx,nz)/(2*Math.PI)+1)%1*256;
  const slot=Math.floor(turn*16)%4096;
  let step=seen[slot];
  if (step<0) step=seen[(slot+1)%4096];
  if (step<0) step=seen[(slot+4095)%4096];
  if (step<0) step=seen[slot]=Math.round(turn)%256;
  return [step,Math.min(125,Math.max(1,Math.round(63+63*s)))];
}

function assign(geometry,records) {
  const {position,color,normal,uv}=geometry.attributes;
  const rgb=color.array, p=position.array;
  const finish=new Uint8Array(position.count*2);
  // T-4571. Each face's own flat frame for the grain: the facing (256 steps
  // round the compass) and the tilt of its true normal, not the smoothed
  // vertex normal. A rounded wall's corners carry different normals, and a
  // frame built from them at each corner stretched the grain into streaks.
  const frame=new Uint8Array(position.count*2), facings=new Int16Array(4096).fill(-1);
  const sheets=twoSided(p);
  let first=0;
  for (const {record,datum,end,region} of records) {
    const id=region ?? record.id, lit=floodlit.has(id);
    const bridge=lagoonBridges.has(id);
    const wall=bridge || timber.has(id) ? WOOD : masonry.has(id) ? STONE :
      plaster.has(id) ? PLASTER : ['sky_ride_1933','standard','speaker','lantern','cluster','globe','balustrade'].includes(id) ? METAL :
      id==='crt_motor_turnaround' ? CONCRETE : steelwork.test(id) ? METAL :
      boarded.has(id) ? BOARD : brick.has(id) ? BRICK : concrete.has(id) ? CONCRETE :
      enamel.has(id) ? ENAMEL : canvasIds.has(id) ? CANVAS : PANEL;
    // Painted sheet, plaster and board walls stand on a concrete base, and
    // their canvas awnings are hung as single sheets.
    const based=wall===PANEL || wall===PLASTER || wall===BOARD, footed=wall===PANEL || wall===PLASTER;
    const thatch=thatched.has(id);
    for (let i=first;i<end*3;i+=3) {
      const k=i*3, r=rgb[k], g=rgb[k+1], b=rgb[k+2];
      const paint=pigmentKey(r,g,b);
      const up=normal.array[k+1];
      const low=Math.min(p[k+1],p[k+4],p[k+7])-datum;
      const top=Math.max(p[k+1],p[k+4],p[k+7])-datum;
      const atlas=uv && uv.array[i*2]<.88;
      let layer=wall, screen=false;
      if (region) layer=showroomFloor.has(paint) && up>.9 ? STONE : carMetal.has(paint) ? METAL : PANEL;
      else if (id==='time_fortune_1933' && uv && uv.array[i*2]>1.69) layer=MURAL;
      // The matte bristle layer also gives the painted parasols their
      // short fibres. Keep chair slats and poles in the wood finish.
      else if (id==='lido' && canvas.has(paint)) layer=MURAL;
      else if (id==='soldier_field' && stadiumTimber.has(paint)) layer=WOOD;
      else if (id==='soldier_field' && stadiumTile.has(paint)) layer=SHINGLE;
      else if (id==='soldier_field' && stadiumTurf.has(paint)) layer=MURAL;
      else if (id==='sky_ride_1933' && skyCabin.has(paint)) layer=WOOD;
      else if (id==='sky_ride_1933' && skySlab.has(paint)) layer=CONCRETE;
      else if (atlas) layer=uv.array[i*2]<.44 ? GLASS : WOOD;
      else if (panes.has(paint) || (bridge && lampGlass.has(paint))) layer=GLASS;
      // T-4571. The Casino's windows and Time-Fortune's end shop windows were
      // lit as glass by night and painted board by day.
      else if ((id==='pabst_casino_1933' && pabstGlass.has(paint)) ||
               (id==='time_fortune_1933' && fortuneEnds.has(paint))) layer=GLASS;
      else if ((id==='owens_illinois_glass' && bricks.has(paint)) ||
               (id==='john_g_shedd_aquarium' && sheddSkylight.has(paint))) layer=GLASS+16*DIFFUSE_GLASS;
      else if (id==='seminole_village_1933' && floridaWater.has(paint)) layer=GLASS;
      else if (id==='seminole_village_1933' && floridaCurb.has(paint)) layer=CONCRETE;
      else if (id==='seminole_village_1933' && floridaSand.has(paint)) layer=PLASTER;
      else if (id==='dance_ship_1933' && planks.has(paint)) layer=WOOD;
      else if (id==='jantzen_beach_1933' && beachDeck.has(paint)) layer=WOOD;
      else if (id==='jantzen_beach_1933' && beachCanvas.has(paint)) layer=CANVAS;
      else if (id==='travel_rail_exhibit_1933') {
        if (railBed.has(paint)) layer=ROCK;
        else if (ties.has(paint)) layer=WOOD;
        else if (platform.has(paint) || carCeiling.has(paint)) layer=PLASTER;
        else if (carWood.has(paint)) layer=WOOD;
        else if (carCloth.has(paint)) layer=CANVAS;
        else if (tenderCoal.has(paint)) layer=ROCK;
        else layer=METAL;
      }
      else if (wall===METAL && steelwork.test(id) && railTimber.has(paint)) {
        // Planks and sashes take the grain along their longer side.
        const h=top-low;
        const dx=Math.max(p[k],p[k+3],p[k+6])-Math.min(p[k],p[k+3],p[k+6]);
        const dz=Math.max(p[k+2],p[k+5],p[k+8])-Math.min(p[k+2],p[k+5],p[k+8]);
        layer=h*h>2*(dx*dx+dz*dz) ? WOOD+16 : WOOD;
      }
      else if (wall===METAL && steelwork.test(id) && railRubber.has(paint)) layer=PLASTER;
      else if (id==='south_access_1933' && accessStone.has(paint)) layer=STONE;
      else if (id==='enchanted_island' && islandBallast.has(paint)) layer=ROCK;
      else if (id==='enchanted_island' && islandTimber.has(paint)) layer=WOOD;
      else if (id==='enchanted_island' && islandSteel.has(paint)) layer=METAL;
      else if (id==='hollywood_1933' && hollywoodGlass.has(paint)) layer=GLASS;
      else if (id==='hollywood_1933' && hollywoodTimber.has(paint)) layer=top-low>1 && Math.abs(up)<.5 ? WOOD+16 : WOOD;
      else if (id==='hollywood_1933' && hollywoodCanvas.has(paint)) layer=CANVAS;
      else if (id==='oriental_village_1933' && showCanvas.has(paint)) layer=CANVAS;
      else if (id==='oriental_village_1933' && domeMetal.has(paint)) layer=METAL;
      else if (villages.has(id)) {
        // Boards stand upright on posts, doors and framing; tiles only slope.
        const named=villageLayer(paint), h=top-low;
        const dx=Math.max(p[k],p[k+3],p[k+6])-Math.min(p[k],p[k+3],p[k+6]);
        const dz=Math.max(p[k+2],p[k+5],p[k+8])-Math.min(p[k+2],p[k+5],p[k+8]);
        if (metal.has(paint)) layer=METAL;
        else if (named===WOOD) layer=h*h>dx*dx+dz*dz ? WOOD+16 : WOOD;
        else layer=named===SHINGLE && Math.abs(up)<.2 ? PLASTER : named;
      }
      else if (metal.has(paint)||(id==='dance_ship_1933' && bridgeIron.has(paint))) layer=METAL;
      else if (id==='armco_ferro_house'||id==='general_houses')layer=ENAMEL;
      else if (id==='stransteel_house')layer=METAL;
      else if (id==='adler_planetarium') layer=GRANITE;
      else if (id==='midway_miniature_village' && villageStone.has(paint)) layer=STONE;
      else if (id==='midway_show_fronts' && wilsonPoles.has(paint)) layer=WOOD+16;
      else if (id==='sinclair_exhibit' && clay.has(paint)) layer=ROCK;
      // T-4604. The animals' backs above 2.1 m were taking roofing felt.
      else if (id==='sinclair_exhibit' && low>.5) layer=PLASTER;
      else if (id==='fort_dearborn_1933' && grass.has(paint)) layer=PLASTER;
      else if (furnitureSteel.has(paint)) layer=METAL;
      else if (id==='umbrella' || id==='parasol') layer=low>.5 ? CANVAS : id==='parasol' ? WOOD+16 : METAL;
      else if (id==='kiosk' || id==='awning') {
        if (walnutPaint.has(paint)) layer=Math.abs(up)<.5 && top-low>.2 ? WOOD+16 : WOOD;
        else if (low>.6) layer=CANVAS;
        else layer=kioskBoard.has(paint) || id==='awning' ? BOARD : WOOD;
      }
      else if (based && sheets[i/3] && Math.abs(up)>.12 && Math.abs(up)<.985 && low>1.5) layer=CANVAS;
      else if (footed && low<.12 && top<.9 && Math.abs(up)<.3) layer=CONCRETE;
      else if (footed && up>.9 && top<.7) layer=CONCRETE;
      else if (wall===WOOD || (id==='flying_turns_entrance' && turnsWood.has(paint))) {
        if (thatch && up>.2 && up<.99 && low>1.2) layer=WOOD+16;
        else if (thatch && Math.abs(up)<.3 && thatchScreen.has(paint)) { layer=BOARD; screen=true; }
        else if (thatch && Math.abs(up)<.3 && villageBanner.has(paint)) layer=MURAL;
        else if (stack.has(paint) || (logBuilt.has(id) && logStone.has(paint))) layer=STONE;
        else if (logBuilt.has(id) && logChink.has(paint)) layer=PLASTER;
        else if (Math.max(r,g,b)<.035) layer=PLASTER;
        else if (wall===WOOD && !bridge && up>.52 && up<.99 && low>1.9 && (!logBuilt.has(id) || logShakes.has(paint))) layer=SHINGLE;
        else {
          // A tall board or porch post takes grain along the post. The
          // flag rotates the tangent frame, including the two normal slopes.
          const h=Math.max(p[k+1],p[k+4],p[k+7])-Math.min(p[k+1],p[k+4],p[k+7]);
          const dx=Math.max(p[k],p[k+3],p[k+6])-Math.min(p[k],p[k+3],p[k+6]);
          const dz=Math.max(p[k+2],p[k+5],p[k+8])-Math.min(p[k+2],p[k+5],p[k+8]);
          // Decking runs across the bridge, handrails along it. Follow
          // the longer axis of each horizontal board through the bend.
          layer=(bridge && up>.99 ? dz>dx : h*h>2*(dx*dx+dz*dz)) ? WOOD+16 : WOOD;
        }
      }
      else if (wall!==METAL && wall!==STONE && wall!==CONCRETE && wall!==CANVAS && up>.62 && low>2.1) layer=ROOF;
      else if (marble.has(id) && r>.3 && r>=b) layer=GRANITE;
      else if (wall===STONE && (r<b || g<r*.51 || r<.16)) layer=PLASTER;
      // Stone sills, white trim and frames on the brick house.
      else if (wall===BRICK && r>.4 && g>r*.7) layer=PLASTER;
      else if (wall===PANEL && r>.44 && g>r*.78 && b>r*.56) layer=PLASTER;
      // Only drawFederal's fluted returns and pale outer faces run from
      // the roof to the crown in one strip. Leave the dome and caps alone.
      if(id==='federal_building' && layer<=PANEL &&
         Math.max(p[k+1],p[k+4],p[k+7])-datum-low>35)layer+=16;
      else if(layer<16){
        let edge=Infinity;
        if(id==='sky_ride_1933') for(let a=0;a<3;a++){
          const u=k+3*a, v=k+3*((a+1)%3);
          edge=Math.min(edge,Math.hypot(p[u]-p[v],p[u+1]-p[v+1],p[u+2]-p[v+2]));
        }
        layer+=16*lighting(id,paint,layer,up,low,lit,edge);
      }
      const [facing,tilt]=faceFrame(p,k,facings);
      // The turned grain of a post, a pale or a hanging frond rides in the
      // frame, so the lighting half of the finish byte stays free.
      const turned=layer===WOOD+16 || screen;
      // T-4638. The turned grain rides in the frame, so lantern-lit posts and doors can take light.
      if(turned && !screen && lanternLit.has(id))layer=WOOD+16*lanterns(id,paint,WOOD,up,low);
      for (let j=i;j<i+3;j++) {
        finish[2*j]=layer;
        finish[2*j+1]=Math.min(255,Math.max(0,Math.round((p[j*3+1]-datum)*4)));
        frame[2*j]=facing;
        frame[2*j+1]=tilt+(turned ? 128 : 0);
      }
    }
    first=end*3;
  }
  geometry.setAttribute('aFairFinish',new THREE.BufferAttribute(finish,2));
  geometry.setAttribute('aFairFrame',new THREE.BufferAttribute(frame,2));
}

const vertex=/* glsl */`
#ifdef FAIR_PAIR // both in one, on a phone (compact-city-1933.js)
attribute vec4 aFairPair;
#define aFairFinish aFairPair.xy
#define aFairFrame aFairPair.zw
#else
attribute vec2 aFairFinish;
attribute vec2 aFairFrame;
#endif
uniform float uFountain;
varying vec4 vFairUv;
varying vec4 vFairT;
#ifdef USE_MAP
  varying vec2 vFairOpening;
#endif
const float fairMetres[${metres.length}]=float[${metres.length}](${metres.map(n=>n.toFixed(3))});
`;
const project=/* glsl */`
  #ifdef USE_MAP
    // Time and Fortune and the Carter poster enlarge the shared atlas.
    // Work in original openingAtlas pixels before its repeat transform.
    vFairOpening=uv*256.;
  #endif
  // T-4571. The grain's frame is the face's own (aFairFrame), the same at
  // all three corners, whatever the smoothed normal does. A level face
  // takes the plan; a wall's second axis is exactly plumb.
  float fairTilt=aFairFrame.y, fairTurned=step(127.5,fairTilt);
  fairTilt-=128.*fairTurned;
  float fairRise=(fairTilt-63.)/63., fairRun=sqrt(max(0.,1.-fairRise*fairRise));
  float fairFacing=aFairFrame.x*${(Math.PI/128).toFixed(8)};
  vec2 fairDir=vec2(sin(fairFacing),cos(fairFacing));
  bool fairLevel=fairTilt<.5 || fairTilt>125.5;
  vec3 fairT=fairLevel ? vec3(1.,0.,0.) : vec3(fairDir.y,0.,-fairDir.x);
  vec3 fairB=fairLevel ? vec3(0.,0.,fairTilt<.5 ? 1. : -1.) : vec3(-fairRise*fairDir.x,fairRun,-fairRise*fairDir.y);
  float fairRole=floor(aFairFinish.x/16.);
  if (fairRole==8.) {
    // Anchor each dome at pool level. Preserve the 20-foot maximum.
    transformed.y-=max(aFairFinish.y*.25-.25,0.)*.086*(1.-cos(5.*uFountain));
  }
  if (aFairFinish.x==${WOOD+16}.) fairRole=0.; // On wood this byte only turns the grain.
  if (fairTurned>.5) {
    vec3 fairWas=fairT;
    fairT=fairB;
    fairB=-fairWas;
  }
  vec3 fairPos=position;
  #ifdef USE_INSTANCING
    // Furnishings use a scaled local model. Resolve it in metres first.
    fairPos*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  #endif
  vec2 fairUv=vec2(dot(fairPos,fairT),dot(fairPos,fairB));
  float fairLayer=mod(aFairFinish.x,16.);
  vFairUv=vec4(fairUv/fairMetres[int(fairLayer)],fairLayer,aFairFinish.y*.25);
  #ifdef USE_INSTANCING
    fairT=normalize(mat3(instanceMatrix)*fairT);
  #endif
  // T-4571. Lit glass (role 9) is drawn by this module's own glazing step
  // below; 25 is a role the shared lighting chain does not answer.
  vFairT=vec4(normalMatrix*fairT,fairRole==9. ? 25. : fairRole);
`;
const fragment=/* glsl */`
precision highp sampler2DArray;
const float fairMetres[${metres.length}]=float[${metres.length}](${metres.map(n=>n.toFixed(3))});
uniform sampler2DArray uFairSurfaces;
uniform float uFairLight;
uniform float uFairGain;
uniform float uFountain;
${lampField}
varying vec4 vFairUv;
varying vec4 vFairT;
#ifdef USE_MAP
  varying vec2 vFairOpening;
#endif
`;
const finish=/* glsl */`
  // Break up the repeated plaster grain across broad walls and pale steps.
  // Two oblique, eased triangle waves shift the scan continuously in
  // surface metres. A single coordinate keeps colour, slope and gloss in
  // register. Neither the camera nor the size of the triangles enters it.
  vec2 fairDetail=vFairUv.xy;
  if (abs(vFairUv.z-${GRANITE}.)<.5) {
    vec2 vein=fract(mat2(.27,-.19,.11,.38)*fairDetail);
    vec2 curl=2.*abs(2.*vein-1.)-1.;
    fairDetail+=vec2(.24,.19)*curl*(1.5-.5*curl*curl);
  } else if (vFairUv.z<${PANEL}.5) {
    vec2 phase=fract(mat2(.237,-.14,.153,.289)*fairDetail);
    vec2 wave=2.*abs(2.*phase-1.)-1.;
    wave*=1.5-.5*wave*wave;
    vec2 reach=vec2(.148,.124);
    if (vFairUv.z>${PLASTER}.5) {
      // Two sheets across and one high. Lock each axis independently
      // near its joints so the panel seams remain straight and continuous.
      vec2 gap=.5-abs(fract(fairDetail*vec2(2.,1.))-.5);
      reach=vec2(.04,.062)*smoothstep(vec2(.045,.023),vec2(.455,.445),gap);
    }
    fairDetail+=reach*wave;
  }
  vec4 fairTexel=texture(uFairSurfaces,vec3(fairDetail,vFairUv.z));
  // T-4451. Cut the sheet joints analytically so they stay crisp up close
  // and fade by coverage, not by mip, with distance. Painted wallboard is
  // 1.22 by 2.44 m; the enamel panels 0.61 by 1.22 m. Each sheet keeps its
  // own slight difference of tone.
  // Derivatives stay outside the branch: neighbouring pixels may differ.
  float fairPanel=1.-step(.5,abs(vFairUv.z-${PANEL}.));
  float fairEnamel=1.-step(.5,abs(vFairUv.z-${ENAMEL}.));
  vec2 fairSize=mix(vec2(1.22,2.44),vec2(.61,1.22),fairEnamel);
  vec2 fairCells=vFairUv.xy*2.44/fairSize;
  vec2 fairPitch=max(fwidth(vFairUv.xy)*2.44,vec2(1e-4));
  float fairSheet=1.;
  if (fairPanel+fairEnamel>.5) {
    vec2 run=abs(fract(fairCells+.5)-.5)*fairSize;
    float width=mix(.005,.006,fairEnamel);
    vec2 cut=(1.-smoothstep(vec2(width)-.5*fairPitch,vec2(width)+.5*fairPitch,run))*min(vec2(1.),2.*width/fairPitch);
    float tone=fract(dot(floor(fairCells),vec2(.06711056,.00583715))*52.9829189)-.5;
    fairSheet=(1.-.58*max(cut.x,cut.y))*(1.+mix(.09,.025,fairEnamel)*tone);
  }
  // A second, slower change of tone spreads across several panels.
  float fairWash=texture(uFairSurfaces,vec3(vFairUv.xy*vec2(.29,.13),0.)).r-.5;
  float fairGlass=1.-step(.5,abs(vFairUv.z-${GLASS}.));
  vec3 fairEye=normalize(vViewPosition);
  #ifdef FLAT_SHADED
    vec3 fairFace=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  #else
    vec3 fairFace=normalize(vNormal);
  #endif
  vec3 fairReflection=reflect(-fairEye,fairFace);
  float fairAngle=dot(fairReflection,viewMatrix[1].xyz)+.22*fairWash;
  float fairSky=smoothstep(-.07,.23,fairAngle);
  float fairGrazing=1.-abs(dot(fairEye,fairFace));
  vec3 fairGlint=mix(vec3(.64,.67,.68),vec3(2.06,2.35,2.64),fairSky);
  // A low bright horizon in the tall ribbon windows. The return
  // moves with the eye and diffuses in the painted glass bricks.
  float fairHaze=1.-smoothstep(.015,.16,abs(fairAngle-.12));
  fairGlint+=.66*fairGrazing*fairGrazing+fairHaze*(1.-uFairLight)*vec3(.55,.48,.34);
  float fairBrick=1.-step(.5,abs(vFairT.w-${DIFFUSE_GLASS}.));
  fairGlass*=1.-.74*fairBrick;
  fairTexel.a+=.19*fairBrick;
  float fairMetal=1.-step(.5,abs(vFairUv.z-${METAL}.));
  float fairBase=1.-smoothstep(0.,.84,vFairUv.w);
  #ifdef USE_MAP
    vec2 fairPixel=fwidth(vFairOpening);
    // The grain lives kilometres from the origin. Use eye-space
    // derivatives for millimetre-scale fittings to avoid quantisation.
    vec3 fairUp=viewMatrix[1].xyz;
    vec2 fairStep=fwidth(vec2(dot(vViewPosition,cross(fairUp,fairFace)),dot(vViewPosition,fairUp)));
    if(vFairOpening.x<224.) {
      // T-4776, T-4777. The paired doors use periodDoor's *six*
      // lights per leaf above the lock rail, not the ribbon window grid.
      // Sample the reveal behind the bars slightly off-axis at a slant.
      bool door=vFairOpening.x>=112.;
      vec2 at=vFairOpening-vec2(door?112.:0.,0.);
      float pixel=max(.7,max(fairPixel.x,fairPixel.y));
      float nearView=1.-smoothstep(4.,17.,pixel);
      // T-4783. Leave unresolved painted lights to the mip chain.
      if(nearView==0.) {
        fairGlass=door?.25:1.;
        fairTexel.a=mix(.55,.22,fairGlass);
      } else {
        float leaf=at.x-(at.x<56.?4.:58.);
        vec2 local=door?vec2(leaf-7.,at.y-122.):at-vec2(0.,1.);
        vec2 pitch=door?vec2(18.,116./3.):vec2(28.,64.);
        vec2 bar=door?vec2(1.6):vec2(1.5,1.);
        vec2 grid=local/pitch;
        vec2 border=door?min(local,vec2(36.,116.)-local):min(at-vec2(4.,5.),vec2(108.,250.)-at);
        vec2 cell=(fract(grid+.5)-.5)*pitch;
        vec2 light=min(abs(cell)-bar,border);
        float pane=smoothstep(-.52*pixel,.52*pixel,min(light.x,light.y));
        vec2 eye=vec2(dot(fairEye,vFairT.xyz),dot(fairEye,viewMatrix[1].xyz));
        vec2 inner=min(abs(cell)-bar-sign(cell)*eye*2.,border);
        float shade=1.-smoothstep(0.,4.,min(inner.x,inner.y));
        float roll=fract(dot(floor(grid),vec2(.417,.673)))-.5;
        fairGlint*=1.+nearView*(roll*.26-.55*shade*pane);
        fairGlass=mix(door?.25:1.,pane,nearView);
        // Cool return along the top of the glass. The glazing bars
        // and inner faces stay in shade as the observer moves.
        float glint=nearView*pane*(1.-shade)*(.13+.06*roll);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.37,.50),glint);
        fairTexel.a=mix(.55,.22+.049*roll*nearView,fairGlass);
        // T-4782. On the light model this is the only grip. In the
        // full model its feet stand on the same bronze backplate.
        if (door) {
          vec2 scale=fairStep/max(fairPixel,vec2(.0001));
          vec2 hand=abs(vec2(abs(at.x-55.5)*scale.x-.13,at.y*scale.y-1.075));
          float aa=max(.0001,max(fairStep.x,fairStep.y));
          float plate=1.-smoothstep(-aa,aa,max(hand.x-.047,hand.y-.239));
          float pull=1.-smoothstep(-aa,aa,max(hand.x-.019,hand.y-.205));
          float visible=nearView*(1.-smoothstep(.012,.052,aa));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.135,.09,.046),visible*plate);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.63,.22),visible*pull);
          // A gentle bevel on the two panel fields. Keep the middle
          // divider clear, and the kick board and lock rail solid.
          vec2 d=vec2(7.5,38.)-abs(vec2(leaf-(leaf<25.?14.5:35.5),at.y-60.));
          float lip=min(d.x,d.y);
          float bevel=1.-smoothstep(.7,2.1+pixel,abs(lip));
          float lit=step(d.y,d.x)*step(at.y,60.);
          diffuseColor.rgb*=1.+nearView*bevel*(lit*.7-.3);
        }
      }
    }
  #endif
  if (abs(vFairUv.z-${MURAL}.)<.5) {
    // Treat the cover pigments as opaque scenic paint in linear light.
    // A warm ground lifts the shadows. Blend subtle value steps in the
    // midtones to retain the eyes, small folds and highlights at distance.
    vec3 tone=sqrt(max(diffuseColor.rgb,vec3(0.)));
    vec3 paint=floor(24.*tone+.5)/24.;
    tone=mix(tone,paint,.34);
    diffuseColor.rgb=tone*tone*vec3(.90,.87,.83)+vec3(.018,.016,.013);
  }
  // Keep the broad wash above. On mineral walls and painted sheets use
  // the third sample for fine surface tooth, independent of any seams.
  // A rotated tile roughly a quarter as wide puts detail at walking
  // distance. The regular mip chain averages it away across the court.
  float fairL=vFairUv.z;
  float fairGranite=1.-step(.5,abs(fairL-${GRANITE}.));
  float fairCourse=1.-step(.5,abs(fairL-${BRICK}.));
  float fairHard=1.-step(2.5,fairL)+fairGranite+fairCourse+1.-step(.5,abs(fairL-${CONCRETE}.));
  mat2 fairTurn=mat2(.8,-.6,.6,.8);
  vec2 fairExtra=mix(vFairUv.xy*vec2(.124,.08)+.32,4.17*fairTurn*vFairUv.xy,fairHard);
  vec4 fairFine=texture(uFairSurfaces,vec3(fairExtra,0.));
  float fairBloom=fairFine.r-.5;
  // Return the fine slopes to the same tangent frame as the first coat.
  // The polished granite takes less relief than plaster or sawn stone.
  float fairTooth=fairHard*(.65-.48*fairGranite-.3*fairCourse);
  fairTexel.gb+=fairTooth*((fairFine.gb-.5)*fairTurn);
  fairTexel.a=clamp(fairTexel.a-.32*fairTooth*fairBloom,.13,1.);
  float fairGrime=clamp(fairBase*(.28+fairWash*.7),0.,.48);
  float fairWeather=abs(fairL-${MURAL}.)<.5 || fairGranite>.5 ? .23 : fairEnamel>.5 ? .3 : 1.;
  // T-4451. A first summer's rain: faint vertical streaks down the walls,
  // stretched along the fall line. Glass, metal, enamel, signs and granite
  // stay clean. Wall height and the streaks are estimates.
  float fairUpright=1.-smoothstep(.3,.6,abs(dot(fairFace,viewMatrix[1].xyz)));
  float fairStreaks=fairUpright*(1.-fairGlass)*(1.-fairMetal)*(1.-fairEnamel)*(1.-fairGranite)*
    step(.5,abs(fairL-${MURAL}.));
  vec2 fairMetresAt=vFairUv.xy*fairMetres[int(fairL+.5)];
  float fairRain=clamp(12.*(texture(uFairSurfaces,vec3(fairMetresAt.x*.083+.13,fairMetresAt.y*.11,${GLASS}.)).r-.5),-1.,1.);
  diffuseColor.rgb*=1.-fairStreaks*.11*max(0.,fairRain);
  diffuseColor.rgb*=fairSheet;
  if (abs(vFairUv.z-${GRANITE}.)<.5) {
    // Cooler, dark green streaks in the rose granite.
    float vein=1.-smoothstep(.35,.49,fairTexel.r);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.76,.93,.87),vein);
  }
  vec3 fairCast=vec3(1.12,1.,.72)*fairWash+mix(vec3(.39,.63,.85),vec3(1.24),fairHard)*fairBloom;
  diffuseColor.rgb*=2.*fairTexel.r*(1.+fairWeather*fairCast-vec3(.87,1.,1.18)*fairGrime);
  #ifdef USE_COLOR
    // Pale colored glass diffuses the reflection from the sky.
    fairGlass*=1.-.75*smoothstep(.32,.46,vColor.g);
  #endif
  diffuseColor.rgb*=mix(vec3(1.),fairGlint,fairGlass);
  // T-4571. The sky in the glass by day: pale toward the horizon, bluer
  // overhead, the ground's tone where the pane looks down, and more of it
  // the flatter the view. A slow field stands for the clouds and the fronts
  // across the way. It goes with the daylight, and after dark an unlit pane
  // is dark, not moonlit blue. The strengths are estimates.
  float fairDay=1.-uFairLight;
  vec3 fairMirror=fairAngle>0. ? mix(vec3(.60,.68,.76),vec3(.27,.43,.70),smoothstep(0.,.75,fairAngle))
                               : mix(vec3(.60,.68,.76),vec3(.36,.36,.33),smoothstep(0.,.3,-fairAngle));
  fairMirror*=1.+.8*fairWash;
  float fairSheen=fairGlass*fairDay*(.22+.6*fairGrazing*fairGrazing*fairGrazing);
  // Half of it rides on the pane's own lighting; the other half is added
  // below as the sky's own light, so a window in shade still holds the sky.
  diffuseColor.rgb=mix(diffuseColor.rgb,fairMirror,.5*fairSheen);
  diffuseColor.rgb*=1.-.55*uFairLight*fairGlass;
  // Narrow metal returns catch a cool highlight above the horizon.
  // Modulate reflected daylight, keeping the night scene unlit here.
  diffuseColor.rgb*=1.+fairMetal*(1.-uFairLight)*(vec3(.17,.21,.24)*fairSky+.16*fairGrazing-.105);

`;
// T-4571. Lit rooms behind the glass (Guide pp. 28-29; NIGHT.md). The glow
// follows the wall's own metres: it eases from bay to bay along the front,
// gathers under each storey's ceiling and round the lamps hung there, and
// takes a little of each pane's own tint, so the glazing bars and panes the
// builders drew read through it. No pane is switched on or off by a square
// of the plan. Storey height, lamp spacing and strengths are estimates.
const glazing=/* glsl */`
totalEmissiveRadiance+=.5*fairSheen*fairMirror;
if(uFairLight>0. && abs(vFairT.w-25.)<.5) {
  float fairStorey=floor(vFairUv.w/3.6), fairUp=vFairUv.w-3.6*fairStorey;
  float fairAlong=fairMetresAt.x/5.2+7.31*fairStorey;
  float fairBay=floor(fairAlong), fairEase=fract(fairAlong);
  fairEase*=fairEase*(3.-2.*fairEase);
  vec2 fairRoll=fract(sin(vec2(fairBay,fairBay+1.)*12.9898)*43758.5453);
  float fairRoom=.5+.5*mix(fairRoll.x,fairRoll.y,fairEase);
  float fairCeiling=.74+.26*smoothstep(.2,3.,fairUp)*(1.-smoothstep(2.9,3.6,fairUp));
  vec2 fairHung=vec2(fract(fairMetresAt.x/2.6)-.5,fairUp-2.9);
  float fairLamp=exp(-9.*fairHung.x*fairHung.x-.8*fairHung.y*fairHung.y);
  float fairPane=clamp(.72+1.5*dot(diffuseColor.rgb,vec3(.3,.5,.2)),.72,1.25);
  vec3 fairWarm=mix(vec3(1.,.76,.5),vec3(1.,.88,.7),fairRoom);
  totalEmissiveRadiance+=uFairLight*uFairGain*(fairWarm*fairPane*fairRoom*(.006+.066*fairCeiling+.085*fairLamp)
    +diffuseColor.rgb*(.03+.05*fairRoom));
}
`;
const surface=/* glsl */`
  vec2 fairSlope=fairTexel.gb*2.-1.;
  normal=normalize(normal+vFairT.xyz*fairSlope.x+cross(normal,vFairT.xyz)*fairSlope.y);
  roughnessFactor=mix(fairTexel.a,fairTexel.a*.71,fairMetal);
  #ifndef CHI_ROUGH_LIGHT_3748
    metalnessFactor=mix(metalnessFactor,.25,fairMetal);
  #endif
`;

let shared=null, users=0;
function fairMap() {
  if (shared) return shared;
  const original=makeTexture();
  const canScan=typeof Image!=='undefined' && typeof document!=='undefined';
  // The fallback gets its own lips. Leave the scan's undercoat uncut.
  shared={value:finishMap(canScan ? original.slice() : original,px)};
  if (canScan) {
    const uniform=shared, base=shared.value;
    scannedFinish(original).then(texture=>{
      uniform.value=texture;
      base.dispose();
    }).catch(()=>{}); // The generated finish also works offline.
  }
  return shared;
}
const patched=new WeakSet();
function patch(material) {
  if (patched.has(material)) return;
  patched.add(material);
  const texture=fairMap();
  users++;
  const release=()=>{
    material.removeEventListener('dispose',release);
    // Keep the decoded layer data for a repeat visit.
    if (--users===0) texture.value.dispose();
  };
  material.addEventListener('dispose',release);
  const prior=material.onBeforeCompile, priorKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>priorKey+'|1933-finish-10';
  material.onBeforeCompile=function(shader,renderer) {
    prior.call(material,shader,renderer);
    shader.uniforms.uFairSurfaces=texture;
    shader.uniforms.uFairLight=fairLight;
    shader.uniforms.uFairGain=fairGain;
    shader.uniforms.uFountain=fountainPhase;
    Object.assign(shader.uniforms,lampUniforms);
    shader.vertexShader=vertex+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+project);
    // Finish before colour and confidence tint. Keep the original window and
    // door atlas, depth pass, discard paths and ghost alpha untouched.
    shader.fragmentShader=fragment+shader.fragmentShader
      .replace('#include <color_fragment>',finish+'#include <color_fragment>')
      .replace('#include <emissivemap_fragment>',illuminations+glazing)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+surface);
  };
}

// Fair meshes are non-indexed triangles with metre coordinates. Call after
// computeVertexNormals and before patching the shared confidence material.
export function applyFairFinish(geometry,material,building) {
  if (typeof building==='string') {
    geometry.computeBoundingBox();
    assign(geometry,[{record:{id:building},datum:geometry.boundingBox.min.y,end:geometry.attributes.position.count/3}]);
  } else assign(geometry,building);
  patch(material);
}
