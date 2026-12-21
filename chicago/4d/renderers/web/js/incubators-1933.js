// SPDX-License-Identifier: GPL-3.0-or-later
// T-4497. No. 67 on Twenty-third Street Plaza. See INCUBATORS.md for
// the two elevations, the map seam and the limits of this reconstruction.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { drawIncubatorCanopy } from './incubator-canopy-1933.js';
import { drawIncubatorFlags } from './incubator-flags-1933.js';
import { incubatorSigns } from './incubator-signs-1933.js';
import { drawIncubatorDirections } from './fair-directions-1933.js';

const cream='#f7e7d5', ivory='#fff5e8', rose='#ebcecd', blue='#44566c';
const gold='#bf9952', dark='#342e32', glass='#39474b', shadow='#af9284';

const priceGlyphs={'¢':[[[.8,.7],[.64,.81],[.29,.81],[.09,.64],[.09,.31],[.29,.13],[.64,.13],[.8,.25]],[[.45,0],[.45,1]]],
  5:[[[.82,.96],[.15,.96],[.09,.55],[.51,.57],[.75,.49],[.81,.27],[.7,.09],[.42,.03],[.12,.12]]]};

export function drawIncubators(record,datum,bottom,api) {
  const [portal,wing]=record.parts;
  const frame=facadeFrame(datum,api);
  const face=frame(portal.pts[0],portal.pts[1]), side=frame(wing.pts[0],wing.pts[1]);
  const {w,xy,ledge,panel}=face;
  const roof=portal.height_m, low=wing.height_m;
  const signs=incubatorSigns(datum,api), write=signWriter(datum,api);
  // The wings share a party wall. Leave the lower seam open inside.
  for(const [part,skip,h] of [[portal,1,.92*roof],[wing,3,low]]) {
    part.pts.forEach((p,i)=>{
      if(i===skip && part===wing) return;
      api.strip(p,part.pts[(i+1)%part.pts.length],i===skip ? datum+low : bottom,
        datum+h,i===0 && part===portal ? dark : part.wall);
    });
    api.slab(part.pts,datum+h,part.roof);
  }
  // Raised central parapet. The two small light ornaments sit above
  // the outer corners. Only their rounded outlines read in both prints.
  const crown=frame(xy(.14*w,-.18),xy(.76*w,-.18));
  crown.ledge(0,crown.w,.92*roof,roof,rose,.22);
  crown.ledge(-.035,crown.w+.035,roof,roof+.045,ivory,.25);
  for(const x of [.11*w,.81*w]) {
    for(const [dx,y,r] of [[0,.926,.043],[.043,.953,.022],[-.037,.94,.019]]) {
      const sign=x<w*.5 ? 1 : -1;
      const cx=x+sign*dx*w, cy=y*w;
      oval(api,face,datum,cx,cy-.02,r*w,.022*w,.10,shadow);
      oval(api,face,datum,cx,cy,r*w,.021*w,.12,ivory);
    }
  }
  // Pink-and-blue stepped returns around a tall, pale central field.
  ledge(0,.15*w,0,.92*w,blue,.035);
  ledge(.15*w,.285*w,.42*w,.82*w,rose,.037);
  ledge(.285*w,.66*w,.42*w,.82*w,'#fff0ed',.045);
  ledge(.66*w,.76*w,.42*w,.82*w,rose,.037);
  ledge(.76*w,.86*w,.42*w,.92*w,blue,.035);
  ledge(.86*w,w,0,.92*w,cream,.035);
  panel(0,.15*w,.72*w,.82*w,rose,.047);
  panel(.76*w,.86*w,.72*w,.82*w,rose,.047);
  panel(0,.15*w,.82*w,.92*w,'#8791a4',.05);
  ledge(.15*w,.76*w,.82*w,.92*w,'#f5dad9',.05);
  panel(.76*w,.86*w,.82*w,.92*w,blue,.05);
  signs.front(face,.15*w,.76*w,.82*w,.92*w,.05);
  signs.words(face,.305*w,.643*w,.555*w,.79*w,.045);
  // The shaded doors, poster board and two small glazed booths beneath
  // the awning are visible above the crowd. The fine print is illegible.
  for(const x of [.16*w,.57*w]) {
    ledge(x,x+.27*w,.025,2.82,'#211e21',.04);
    for(const dx of [0,.135*w,.27*w]) ledge(x+dx,x+dx+.044,0,2.82,shadow,.078);
    ledge(x,x+.27*w,2.26,2.32,shadow,.08);
  }
  // Set the guide's company name and price on the board in the shadow.
  // This is a reconstruction of the content, not a transcript.
  ledge(.29*w,.57*w,.44,2.94,'#674c3b',.095);
  panel(.30*w,.56*w,.51,2.87,'#c4a98b',.107);
  if(!api.light) {
    for(const [label,y,width] of [['INFANT',2.55,1.12],['INCUBATOR',2.25,1.69],
        ['COMPANY',1.95,1.32],['CHICAGO',1.65,1.22],['ADMISSION',1.13,1.64],['25 CENTS',.83,1.34]]) {
      write(face,label,.43*w-width/2,y,.156,dark,{width,gap:.032,depth:.12,inlay:true,
        glyphs:priceGlyphs});
    }
    panel(.325*w,.535*w,1.475,1.49,dark,.121);
  }
  for(const x of [.09*w,.56*w]) {
    ledge(x,x+1.12,0,1.04,blue,.76,dark);
    ledge(x+.015,x+1.105,1.06,2.01,glass,.71);
    panel(x+.06,x+1.06,1.12,1.72,'#292631',.724);
    ledge(x+.06,x+1.06,1.72,1.75,shadow,.728);
    ledge(x+.045,x+1.075,.10,.145,gold,.775);
    ledge(x-.04,x+1.16,1.04,1.06,gold,.84);
    ledge(x-.05,x+1.17,2.01,2.145,cream,.82,shadow);
    for(const offset of [0,1.075]) ledge(x+.008+offset,x+offset+.037,.04,2.01,gold,.77);
    panel(x+.08,x+1.04,.18,.88,rose,.78);
    if(!api.light) write(face,'25¢',x+.225,.405,.25,blue,{width:.67,gap:.047,depth:.8,inlay:true,
      glyphs:priceGlyphs});
  }
  drawIncubatorCanopy(datum,api,face,w,.42*w);
  // Roof bases land on different levels, one behind the stepped parapet.
  drawIncubatorFlags(datum,api,face,w,.92*roof,low);
  clerestory(side,low,signs,api,datum,write);
  // Foreground posts on the broad west verge of Leif Eriksen Drive.
  drawIncubatorDirections(datum,api,[2127.42,-3806.50],[2129.46,-3812.00]);
}

function clerestory(face,h,signs,api,datum,write) {
  const {w,ledge,xy}=face;
  const start=.075*w, end=.85*w, sill=.594*h, top=.827*h;
  ledge(0,w,top,h-.045,ivory,.065);
  ledge(0,w,h-.045,h,cream,.10);
  ledge(0,start*.6,.74*h,top,rose,.07);
  ledge(0,start*.35,.67*h,.74*h,rose,.07);
  signs.side(face,start,w-.29,top+.132,h-.195,.065);
  ledge(start,end,sill,top,glass,.045);
  ledge(start-.04,end+.04,sill-.067,sill,ivory,.113,shadow);
  // Two parallel folded ribbons meet alternating vertical glazing bars.
  const pitch=(end-start)/28;
  for(let i=0;i<=28;i++) {
    const x=start+i*pitch;
    ledge(x-.018,x+.018,sill,top,ivory,.086);
    if(i===28) break;
    for(const y of [.35,.74]) {
      const dy=(i%2 ? 1 : -1)*.11;
      const a=xy(x,.082), b=xy(x+pitch,.082);
      const l=datum+sill+(y+dy)*(top-sill), r=l-2*dy*(top-sill);
      api.vertex(a,l,ivory); api.vertex(b,r,ivory); api.vertex(b,r+.044,ivory);
      api.vertex(a,l,ivory); api.vertex(b,r+.044,ivory); api.vertex(a,l+.044,ivory);
    }
  }
  for(const x of [.255*w,.72*w]) {
    oval(api,face,datum,x,1.93,.96,.96,.069,blue);
    oval(api,face,datum,x,1.93,.908,.908,.08,gold);
    oval(api,face,datum,x,1.93,.875,.875,.09,ivory);
    if(!api.light) for(const [label,y,width] of [['SEE',2.42,.45],['THE BABIES',2.1,1.38],
        ['IN',1.84,.20],['INCUBATORS',1.51,1.32]]) {
      write(face,label,x-width/2,y-.08,.165,blue,{width,gap:.03,depth:.102,inlay:true});
    }
  }
}

// Small applied ornaments and painted roundels, in the wall plane.
function oval(api,face,datum,x,y,rx,ry,d,tint) {
  const count=api.light?16:36;
  for(let i=0;i<count;i++) {
    api.vertex(face.xy(x,d),datum+y,tint);
    for(const index of [i,i+1]) {
      const a=index*2*Math.PI/count;
      api.vertex(face.xy(x+rx*Math.cos(a),d),datum+y+ry*Math.sin(a),tint);
    }
  }
}
