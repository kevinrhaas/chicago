// T-4274. Vol. 3, sheet 27. Parts run NW, SW, SE, NE. The map fixes
// the roof levels, construction and uses. Openings and colours are inferred.
import { facadeFrame } from './exhibition-facades-1933.js';
import { skylight } from './care-1933.js';

const limestone='#cfbea1', iron='#433d36', shade='#554439', plinth='#908170';
const glazing=['#88a2a4','#738d99','#6d8893','#879999'];
const levels={
  western_bank_note_1933:[5,1,3,4], indiana_lofts_1933:[3,4],
  e18th_flats_1933:[3,3,3], indiana_service_1933:[4],
};

export function drawIndiana(record,datum,bottom,api) {
  const {id,parts}=record, frame=facadeFrame(datum,api);
  const {strip,vertex,slab,light}=api;
  const bank=id==='western_bank_note_1933', flats=id==='e18th_flats_1933';
  const service=id==='indiana_service_1933', shops=id==='indiana_lofts_1933';
  // Industrial steel sash uses the atlas's divided lights. The narrower
  // apartment windows have two hung sashes and a projecting meeting rail.
  function glass(f,l,r,y,z,tint,out=.046) {
    const a=f.xy(l,out), b=f.xy(r,out);
    if(flats) f.panel(l,r,y,z,tint,.046);
    else {
      const u=1/256,v=110/256;
      vertex(a,datum+y,tint,u,0);vertex(b,datum+y,tint,v,0);vertex(b,datum+z,tint,v,1);
      vertex(a,datum+y,tint,u,0);vertex(b,datum+z,tint,v,1);vertex(a,datum+z,tint,u,1);
    }
    if(!light){
      const rail=y+(z-y)*(flats ? .51 : .72);
      f.panel(l,r,rail-.038,rail+.038,iron,.084);
      if(!flats)f.panel((l+r)/2-.044,(l+r)/2+.044,y,z,iron,.078);
    }
  }
  function front(f,h,wall,count,entrance,store,base) {
    const {w,ledge,panel}=f;
    const columns=Math.max(1,Math.round(w/(flats?2.45:service?5.2:bank?4.1:4.6)));
    const bay=w/columns, pitch=(h-.61)/count;
    const stone=flats?'#bda489':bank?'#c79975':limestone;
    const trim=light?panel:ledge;
    ledge(0,w,h-.2,h,limestone,.21,shade);
    panel(0,w,h-.48,h-.37,shade,.021);
    if(!base) panel(0,w,0,.47,plinth,.019);
    if(!flats) for(let j=0;j<=columns;j++){
      const x=j*bay;
      const a=Math.max(0,x-.24),b=Math.min(w,x+.24);
      trim(a,b,base,h-.2,bank?wall:stone,.18,shade);
      if(!base&&!light)panel(a,b,0,.48,plinth,.20);
    }
    for(let k=0;k<count;k++) {
      const y=k*pitch,top=y+pitch-.27;
      if(top<base+1.2)continue;
      if(k && y>base+.12 && !flats)panel(0,w,y-.06,y+.11,stone,.031);
      for(let j=0;j<columns;j++) {
        const x=(j+.5)*bay, r=flats?Math.min(.64,bay*.31):bay*.5-.42;
        const l=x-r, right=x+r;
        const tint=glazing[(j+3*k+columns)%4];
        if(!k && j===entrance){
          if(service){
            panel(l,right,0,top,iron,.037);
            panel(l+.12,right-.12,0,top-.13,'#746753',.055);
            for(let t=.58;t<top-.35;t+=.56)panel(l+.12,right-.12,t,t+.034,shade,.07);
            glass(f,l+.18,right-.18,1.7,2.18,tint,.071);
          }else{
            const radius=Math.min(.99,r);
            panel(l,right,0,top,shade,.04);
            panel(x-radius,x+radius,0,top-.4,'#664632',.065);
            for(const side of [-1,1]) {
              const c=x+side*radius*.48;
              panel(c-radius*.4,c+radius*.4,.76,top-.56,'#23434b',.09);
              if(!light)panel(c-.035,c+.035,.89,1.24,limestone,.105);
            }
            panel(x-radius,x+radius,top-.35,top-.06,'#39525a',.076);
            trim(l-.16,right+.16,top,top+.17,stone,.31,shade);
          }
          continue;
        }
        const sill=Math.max(y+(!k&&store ? .43 : flats ? .78 : .86),base+.19);
        if(sill>=top-.22)continue;
        panel(l-.07,right+.07,sill-.055,top+.044,shade,.032);
        glass(f,l,right,sill,top,tint);
        trim(l-.095,right+.095,sill-.13,sill,stone,.155,shade);
        if(flats)trim(l-.115,right+.115,top+.02,top+.19,limestone,.125,shade);
        if(store&&!k)ledge(l-.18,right+.18,top+.09,top+.32,iron,.47,shade);
      }
    }
  }
  for(const [i,part] of parts.entries()){
    const {pts,height_m:h,roof,wall}=part;
    slab(pts,datum+h,roof);
    for(const [side,a] of pts.entries()){
      const b=pts[(side+1)%4],f=frame(a,b);
      // Party walls and the three changes of roof level over the works.
      let base=0;
      if(bank&&side===1&&i>0)base=parts[i-1].height_m;
      if(bank&&side===3&&i<3)base=parts[i+1].height_m;
      if(flats&&side===0&&i>0)continue;
      if(flats&&side===2&&i<2){
        if(!i)strip(a,f.xy(4.2),bottom,datum+h,wall);
        continue;
      }
      if(base>=h)continue;
      if(shops&&i===1&&side===0)base=parts[0].height_m;
      const start=shops&&i===0&&side===2?6.5:0;
      const left=f.xy(start);
      strip(left,b,base?datum+base:bottom,datum+h,wall);
      // The paired directory entries locate the office on Cullerton.
      const door=bank&&i===0&&side===1?2:service&&side===0?1:
        shops&&!i&&side===0?3:flats&&side===3?0:-1;
      front(frame(left,b),h,wall,levels[id][i],door,shops&&!i&&(side===0||side===3),base);
    }
  }
  if(bank||service){
    const {pts,height_m:h,wall}=parts[bank?1:0];
    const {xy}=frame(pts[0],pts[3]);
    // A field of ridged wire glass between the high blocks, versus the
    // service building's single long light and projecting lift head.
    if(bank) {
      for(let row=0;row<5;row++)for(let col=0;col<3;col++)
        skylight(xy,8.9+col*15.1,3+row*4.65,13.4,3.54,datum+h,api);
    }else{
      skylight(xy,21,11.1,16.3,3.1,datum+h,api);
      const lift=[xy(7.1,1),xy(7.1,5.4),xy(12.6,5.4),xy(12.6,1)];
      lift.forEach((p,j)=>strip(p,lift[(j+1)%4],datum+h,datum+h+2.84,wall));
      slab(lift,datum+h+2.84,iron);
    }
  }
}
