// T-4272. A street-height reading of the South Side massing. Match the
// palette families in context/1904.json used by fair_mainland_1933.py.
// Inferred lots, windows and store entrances are not property records.
import { onDaylight, minutesOf } from './time-of-day.js';
import { windowGlowFor } from './night-lights.js';

// T-4573. The South Side by night: a share of the flats' windows and of the shop
// fronts lit, through the scene's own clock (time-of-day.js) and the same fade the
// other years' windows use (night-lights.js windowGlowFor), brought on at dusk as the
// fair's lamps are (fair-lighting-1933.js fairDusk: the sun 3 degrees up to 4 under).
// Which window is lit is seeded from the wall; the shares by hour are reconstructed.
export const uniforms = {
  uSouthNight: { value: 0 },   // 0 by day, 1 once it is dark
  uSouthShare: { value: 0 },   // the share of house and flat windows lit at this hour
  uSouthShop: { value: 0 },    // the share of shop fronts lit
  uSouthGain: { value: 1 },    // lamps lifted while the twilight sky is still bright (south-lamps-1933.js)
};
/** [from minute, flats, shops]: evening at home, the late shops, the small hours, early risers. */
export const LIT_BY_HOUR = [[0, .06, .1], [300, .16, .06], [420, .1, .2], [1020, .46, .7], [1350, .24, .42], [1410, .12, .2]];
export function litAt(minute) {
  let row = LIT_BY_HOUR[0];
  for (const r of LIT_BY_HOUR) if (minute >= r[0]) row = r;
  return row;
}
onDaylight(({ grade, elevationDeg, sunTime }) => {
  const t = Number.isFinite(elevationDeg) ? Math.min(1, Math.max(0, (3 - elevationDeg) / 7)) : 0;
  const solar = windowGlowFor(grade), dusk = t * t * (3 - 2 * t);
  uniforms.uSouthNight.value = Math.max(solar, dusk);
  uniforms.uSouthGain.value = 1 + 2.5 * Math.max(0, dusk - solar);
  const [, flats, shops] = litAt(minutesOf(sunTime) ?? 0);
  uniforms.uSouthShare.value = flats;
  uniforms.uSouthShop.value = shops;
});

const stone = new Set(['#b8ae95','#8c7462','#a09a8a']);
const frame = new Set(['#e3ddcc','#d6caa5','#a8a79a','#8e8b68','#c9c3b0']);
export function finishCode(color) {
  return stone.has(color) ? 1 : frame.has(color) ? 2 : 0;
}

// Interpolate the direction to the eye in metres along, up and out from
// this wall, even on rotated Sanborn outlines. The fourth component runs
// down the projecting cornice in Full. Light has a flush parapet.
// T-4573: vSouthRoof carries the roof's own metres (x, z) and half its size.
// T-4596: vSouthFront is 1 on the front of the box: its +x face for a row or a store, its
// -z face for a house (tools/south_fabric_1933.py turns every box that way). A shop front
// is drawn there only, and a house's or row's door there stands at its stoop's height.
export const varying = 'varying vec4 vSouthEye;\nvarying vec4 vSouthRoof;\nvarying float vSouthFront;\n';
export const eye = `
  vec3 eyeVector = cameraPosition - (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
  vec3 axisX = instanceMatrix[0].xyz / fsc.x;
  vec3 axisZ = instanceMatrix[2].xyz / fsc.z;
  vSouthEye = vec4(dot(eyeVector, xFace ? axisZ : axisX), eyeVector.y,
                   abs(dot(eyeVector, xFace ? axisX : axisZ)), aCorn.w);
  vSouthRoof = vec4(position.x * fsc.x, position.z * fsc.z, .5 * fsc.x, .5 * fsc.z);
  vSouthFront = xFace ? step(.5, normal.x) : step(.5, -normal.z);
`;

export const declarations = varying + `
uniform float uSouthNight, uSouthShare, uSouthShop;
// Stable per stone, brick, or pane. No image fetches or time dependence.
float southHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float southBox(vec2 p, vec2 halfSize, vec2 aa) {
  return fBox(p.x, halfSize.x, aa.x) * fBox(p.y, halfSize.y, aa.y);
}
vec3 southMasonry(vec3 tint, vec2 p, vec2 aa, float seed, float kind) {
  bool stone = kind > .5;
  vec2 size = stone ? vec2(.79,.34) : vec2(.216,.069);
  vec2 grid = p / size;
  grid.x += .5 * mod(floor(grid.y),2.) + seed * 7.;
  vec2 d = (fract(grid)-.5)*size;
  float close = 1.-smoothstep(.23,.65,max(aa.x/size.x,aa.y/size.y));
  if (close <= 0.) return tint;
  float pattern = southHash(floor(grid)+seed);
  float tooth = southHash(floor(p * 180.))-.5;
  float joint = stone ? .004 : .005;
  float fill = southBox(d, .5*size-joint, aa);
  vec3 face = tint * mix(vec3(.78,.73,.66),vec3(1.19,1.25,1.29),pattern);
  // Overlapping changes in tone across each stone and its neighbours.
  vec2 cell = fract(p*vec2(11.,17.));
  vec2 pos = floor(p*vec2(11.,17.));
  cell = cell*cell*(3.-2.*cell);
  float fleck = mix(mix(southHash(pos),southHash(pos+vec2(1.,0.)),cell.x),
                    mix(southHash(pos+vec2(0.,1.)),southHash(pos+1.),cell.x),cell.y);
  face *= 1.+(fleck-.5)*.23*(1.-smoothstep(.014,.055,max(aa.x,aa.y)));
  face *= 1. + tooth * .23 * (1.-smoothstep(.004,.013,max(aa.x,aa.y)));
  vec3 mortar = mix(tint,stone ? vec3(.059,.051,.044) : vec3(.43,.396,.343), .39);
  float lip = fBox(d.y-.5*size.y+joint+.003,.003,aa.y)
            - fBox(d.y+.5*size.y-joint-.003,.003,aa.y);
  return mix(tint,mix(mortar,face*(1.+.22*lip),fill),close);
}
`;

export const walls = `
if (vWall == 0.) {
  // Tarred roof and the recessed line under the lip of a sheet-metal cap.
  float down = vSouthEye.w;
  float seam = fBox(down-.29,.068,max(fwidth(down),.002));
  vec3 edge = mix(diffuseColor.rgb,vec3(.21,.19,.165),.47);
  if (down > .001) diffuseColor.rgb = edge*(.84+.23*seam-.36*down);
  else {
    // T-4573. A tar and gravel roof seen from above: the felt's laps, the gravel's
    // speckle, patched and ponded places, and the lighter coping of the parapet
    // round its edge. One roof in three is the paler gravel, the rest tar.
    vec2 r = vSouthRoof.xy;
    float inset = min(vSouthRoof.z-abs(r.x), vSouthRoof.w-abs(r.y));
    float seedR = vFacB.z;
    float rpx = max(max(fwidth(r.x), fwidth(r.y)), .0005);
    float close = 1.-smoothstep(.03,.16,rpx);
    vec2 rw = r + seedR*vec2(91.,57.);
    float grit = southHash(floor(rw*17.)) - .5;
    vec2 cellP = floor(rw*.42), cellF = fract(rw*.42);
    cellF = cellF*cellF*(3.-2.*cellF);
    float slow = mix(mix(southHash(cellP),southHash(cellP+vec2(1.,0.)),cellF.x),
                     mix(southHash(cellP+vec2(0.,1.)),southHash(cellP+1.),cellF.x),cellF.y);
    float gravel = step(.66, fract(seedR*7.31));
    vec3 tar = mix(vec3(.082,.079,.076), vec3(.215,.2,.176), gravel);
    tar = mix(tar, edge, .1) * (.82 + .36*slow);
    tar *= 1. + close*grit*mix(.34,.5,gravel);
    float lapW = max(rpx, .012);
    float lap = (1.-smoothstep(lapW, 2.*lapW, abs(fract(r.x/.914)-.5)*.914)) * (1.-smoothstep(.05,.3,rpx));
    tar *= 1. - .26*lap*(1.-gravel);
    tar *= 1. - .2*smoothstep(.62,.8,slow)*(1.-smoothstep(.4,1.6,rpx));
    float cope = 1.-smoothstep(.27-rpx, .27+rpx, inset);
    float gutter = (1.-smoothstep(.27, .27+max(.1,2.*rpx), inset)) - cope;
    vec3 coping = mix(edge, vec3(.4,.385,.35), .62);
    diffuseColor.rgb = mix(tar*(1.-.4*max(gutter,0.)), coping, cope);
  }
} else {
  float kind=vFacB.x, finish=vFacB.y, seed=vFacB.z;
  float x=vFacA.x+vFacA.z, y=vFacA.y, width=2.*vFacA.z, H=vFacA.w;
  vec2 aa=max(fwidth(vFacA.xy), vec2(.0001));
  float px=max(aa.x,aa.y);
  vec3 southGlow=vec3(0.);
  float visible=1.-smoothstep(.33,.86,px);
  vec3 original=diffuseColor.rgb;
  vec3 distant=mix(original, vec3(.23,.216,.20),.38) * .83;
  if (visible > 0.) {
    bool loft=kind>2.5;
    bool shop=kind>1.5 && !loft;
    bool terrace=kind>.5 && !shop && !loft;
    // Divide each face by its own length. Using the front lot pitch on a
    // short return used to leave a slice of glass wrapped over the corner.
    float lots=1.;
    if ((terrace || shop) && vWall>0.) lots=max(1.,floor(width/vFacB.w+.5));
    else if (shop) lots=max(1.,floor(width/7.6+.5));
    float pitch=width/lots;
    float lot=min(floor(x/pitch),lots-1.);
    float u=x-pitch*(lot+.5);
    float variant=southHash(vec2(seed,lot));
    float bays=max(1.,floor((pitch-.40)/(loft ? 3.1 : 2.34)+.5));
    float spacing=pitch/bays;
    float i=floor(u/spacing+.5*bays);
    float dx=u-(i+.5-.5*bays)*spacing;

    // Reverse the 3.25 and 3.80 m estimates used to compile these masses.
    float floors=max(1.,floor((H-.65)/(loft ? 3.80 : 3.25)+.5));
    float base=shop||loft ? .15 : min(.78,.1*H);
    float cap=clamp(.045*H,.45,1.6);
    float first=shop ? 3.50 : (H-cap-base)/floors;
    bool lower=y < base+first;
    float st=lower || floors==1. ? first : (H-cap-base-first)/max(1.,floors-1.);
    float level=lower ? 0. : 1.+floor((y-base-first)/st);
    float dy=y-base-(lower ? 0. : first+(level-1.)*st);
    vec3 tint=original*mix(vec3(.8,.77,.74),vec3(1.1,1.14,1.17),variant);
    vec3 trim=mix(tint,vec3(.57,.504,.407),.68);
    vec3 wall;
    bool plinth=y < base;
    if (finish>1.5 && !plinth) {
      float lap=fract(y/.142)*.142;
      wall=tint*(1.-.38*fBox(lap-.012,.011,aa.y));
    } else {
      wall=southMasonry(plinth ? trim*.67 : tint,vec2(x,y),aa,seed,plinth ? 1. : finish);
    }
    wall *= .55+.45*smoothstep(0.,.58,y);
    wall *= 1.-.29*(1.-smoothstep(0.,.36,H-cap-y));
    wall *= 1.-.28*fBox(abs(u)-.5*pitch,.064,aa.x);
    wall = mix(wall,trim*.75,fBox(y-base,.049,aa.y));

    bool front=vSouthFront>.5;
    bool display=shop && lower && vWall>0. && front;
    // The door is the last bay of each lot (the generator's doors() puts the stoop there);
    // a store has its own in the front and a plain one at the back.
    bool door=lower && (loft || (shop ? vWall>0. && !front : terrace ? vWall>0. : vWall<0.))
              && i==(loft ? floor(.5*bays) : bays-1.);
    // At the front, up the stoop: 1.3 m for a row, 1.1 m for a flat, 0.7 m for a frame
    // house, where the storey leaves a door's height (the generator's raised()).
    float sillY=terrace ? 1.3 : finish>1.5 ? .7 : 1.1;
    bool raised=door && !loft && !shop && front && (first-.32)-(sillY-base)>=1.9;
    // One shop front per lot. Paired sash in flats and larger industrial
    // lights share the reveal model. Front doors have a glazed overlight.
    float foot=raised ? sillY-base : door || display ? .085-base : min(.69,st*.235);
    float head=st-(display ? .37 : .32);
    vec2 ext=vec2(display ? .5*pitch-.36 : door ? .657 : min(.38*spacing,loft ? 1.21 : .57),
                  .5*(head-foot));
    vec2 p=vec2(display ? u : dx,dy-.5*(foot+head));
    if (level<floors && abs(p.x)<ext.x+.38+aa.x && (!plinth || door || display)) {
      float hood=fBox(p.x,ext.x+.135,aa.x)*fBox(dy-head-.11,.11,aa.y);
      float sill=fBox(p.x,ext.x+.087,aa.x)*fBox(dy-foot+.05,.05,aa.y);
      float sillShadow=fBox(p.x,ext.x+.105,aa.x)*fBox(dy-foot+.135,.058,aa.y);
      // Centre a scored panel over each display, without tenant lettering.
      if (display) {
        float band=southBox(vec2(u,dy-head-.17),vec2(ext.x+.075,.16),aa);
        float inset=southBox(vec2(u,dy-head-.17),vec2(ext.x+.045,.135),aa);
        wall=mix(wall,trim*(.51-.27*inset),band);
        hood=0.;
      }
      wall *= 1.-.31*sillShadow;
      wall = mix(wall,trim*(.92+.24*fBox(dy-head-.19,.018,aa.y)),max(hood,sill));
      float opening=southBox(p,ext,aa);
      if (opening>0.) {
        // Intersect the ray behind the brick face. At an oblique angle
        // the near reveal masks the sash, even on the unextruded Light box.
        vec2 slope=vSouthEye.xy/max(vSouthEye.z,.2);
        vec2 inner=p-clamp(slope,vec2(-20.),vec2(20.))*(display ? .25 : .154);
        vec2 margin=ext-abs(inner);
        float pane=southBox(inner,ext-.058,aa);
        float uid=southHash(vec2(i+11.*lot,level+seed));
        vec3 wood=display ? mix(vec3(.02,.032,.03),vec3(.148,.066,.03),variant)
                          : mix(vec3(.058,.035,.021),trim,step(.54,variant));
        vec3 reveal=tint*(p.y < -ext.y+.05 ? .82 : .48);
        // An analytic sky and low horizon response. Keep it under the
        // scene lights so the unoccupied glazing stays dark at night.
        float wave=(sin(inner.x*6.+uid*71.)+sin(inner.y*5.+uid*9.))*.013;
        float sky=clamp(.38-.78*slope.y+.054*inner.y+wave,.0,1.);
        vec3 glass=mix(vec3(.018,.023,.029),vec3(.105,.166,.231),sky*sky);
        float reflected = smoothstep(.37,.42,sky);
        glass *= (.67+.59*uid)*(.75+.36*reflected);
        float grain=1.-smoothstep(.02,.12,px);
        // Aged, slightly mismatched lights and the line of the blind.
        glass += grain * .046 * vec3(.42,.69,1.) * fBox(sky-.67,.03,.22);
        float brass=0.;
        float bar=fBox(inner.y,.038,aa.y);
        if (display || loft) {
          float module=display ? 1.4 : 1.;
          float span=2.*ext.x/max(1.,floor(2.*ext.x/module+.5));
          float rod=fract((inner.x+ext.x)/span+.5)-.5;
          bar=fBox(rod*span,.038,aa.x);
          bar=max(bar,fBox(inner.y-ext.y+.61,.048,aa.y));
          if (loft && !door) bar=max(bar,fBox(inner.y+.29,.03,aa.y));
          else {
            // Dark kick plate, timber entrance leaf and its rail.
            float leaf=fBox(inner.x+ext.x-.5*span,.5*span,aa.x);
            float height=inner.y+ext.y;
            bar=max(bar,max(leaf*fBox(height-.85,.048,aa.y),
                    1.-smoothstep(.48-aa.y,.48+aa.y,height)));
            brass=southBox(vec2(inner.x+ext.x-span+.14,height-.99),vec2(.028,.154),aa);
            wood *= .78+.31*southBox(vec2(rod*span,height-.24),vec2(span*.5-.08,.17),aa);
            float high=smoothstep(ext.y-.61-aa.y,ext.y-.61+aa.y,inner.y);
            bar=max(bar,high*fBox(abs(rod*span)-span*.25,.014,aa.x));
            glass += vec3(.083,.066,.032)*high;
          }
        } else if (door) {
          float height=inner.y+ext.y;
          float light=southBox(vec2(inner.x,height-1.51),vec2(.382,.46),aa);
          bar=1.-max(light,step(2.16,height));
          brass=southBox(vec2(inner.x-.43,height-.96),vec2(.036,.062),aa);
          wood *= .64+.47*southBox(vec2(abs(inner.x)-.195,height-.54),vec2(.155,.31),aa);
        } else {
          if (variant>.32) bar=max(bar,fBox(inner.x,.024,aa.x));
          float shade=(1.-smoothstep(.035,.12,px))*step(.61,uid)
                      *smoothstep(ext.y-.91*uid-aa.y,ext.y-.91*uid+aa.y,inner.y);
          glass=mix(glass,vec3(.319,.291,.235),shade*.74);
        }
        vec3 inside=mix(wood,mix(glass,wood,bar*(1.-smoothstep(.038,.14,px))),pane);
        inside=mix(inside,vec3(.64,.4,.126),brass*grain);
        inside *= .67+.33*smoothstep(.0,.26,min(margin.x,ext.y-inner.y));
        vec3 portal=mix(reveal,inside,southBox(inner,ext,aa));
        wall=mix(wall,portal,opening);
        // T-4573. By night a share of these are lit from within: the lamp behind a
        // drawn blind, a bare bulb in a hall, the shop's display. The frame and bars
        // stay dark against it. 0 by day, so the day frame is the one before.
        if (uSouthNight > 0.) {
          float pick=southHash(vec2((display ? .37 : uid)*37.+seed*13.,lot*5.+level*3.+1.));   // one shop, one switch
          float on=step(pick,display ? uSouthShop : door ? uSouthShare*.5 : uSouthShare);
          float warmth=southHash(vec2(pick*91.,uid));
          vec3 lamp=mix(vec3(1.,.46,.14),vec3(1.,.62,.28),warmth);
          float up=clamp(.5+.5*inner.y/ext.y,0.,1.);   // 0 at the sill, 1 at the head
          float fall;
          if (display) {
            // Lamps over the display: bright under the transom, falling to the goods,
            // which stand dark against the back of the window.
            float goods=southHash(vec2(floor(u*1.7+uid*7.),uid+3.));
            float stock=smoothstep(0.,.04,up-(.14+.27*goods));
            fall=(.11+.3*up*up)*(.4+.6*stock);
          } else {
            // A blind drawn part of the way: the blind glows evenly, the room under it more.
            float blind=.3+.6*southHash(vec2(pick*17.,level+uid));
            fall=(up>1.-blind ? .2 : .33)*(.72+.5*warmth)*(1.-.3*abs(inner.x)/max(ext.x,.01));
          }
          southGlow=lamp*on*fall*pane*(1.-.88*bar*(1.-smoothstep(.038,.14,px)))
                    *southBox(inner,ext,aa)*opening;
        }
      }
    }
    diffuseColor.rgb=mix(distant,wall,visible);
  } else diffuseColor.rgb=distant;
  // Past the reach of the drawn windows the wall keeps their mean glow.
  float farShare=kind>1.5 && kind<2.5 ? .5*(uSouthShare+uSouthShop) : kind>2.5 ? .35*uSouthShare : uSouthShare;
  totalEmissiveRadiance += uSouthNight*(southGlow*visible + (1.-visible)*vec3(1.,.62,.3)*.02*farShare);
}
`;
