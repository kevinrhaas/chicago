// SPDX-License-Identifier: GPL-3.0-or-later
// Union News records the individual sheds and the passages between them.
// The stalls and industrial fittings are reconstructed. See STOCK-YARDS.md.
// All elevations face out of the CCW plan and recede *into* the traced lot.
const length = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const timber='#725137', pine='#cbac7d', shade='#453932', iron='#393837', brick='#8b503c';

function drawYard(record, datum, bottom, { light, strip, vertex, slab }) {
  const dairy=record.id==='dairy_barns';
  const barn=dairy || record.id.startsWith('stock_sheds_');
  const coal=record.id==='coal_shed';
  const stack=['rail_power_house','south_pump_house','saw_mill'].includes(record.id);
  const workshop=record.id==='rail_power_house' || record.id==='car_shops';
  const y=h=>datum+h;
  const foot=bottom-datum;
  for(const [index,part] of record.parts.entries()) {
    const {pts, height_m:height, roof, wall}=part;
    const [a,b,c,d]=pts;
    const monitor=barn && (dairy || index%3===2);
    const ridge=stack ? height*.73 : monitor ? height-.55 : height;
    const eave=ridge*(barn ? .68 : .76);
    const west=mix(a,d,.5), east=mix(b,c,.5);
    strip(a,b,y(eave),y(ridge),roof,east,west);
    strip(c,d,y(eave),y(ridge),roof,west,east);
    for(const i of [1,3]) {
      vertex(pts[i],y(eave),wall);
      vertex(pts[(i+1)%4],y(eave),wall);
      vertex(i===1?east:west,y(ridge),wall);
    }

    // Roof ventilators sit across the ridge, with both sides returned
    // into the main roof rather than hovering over the sloping surface.
    if(monitor) {
      const corners=[mix(a,d,.45),mix(b,c,.45),mix(b,c,.55),mix(a,d,.55)]
        .map((p,i)=>mix(p,(i===0||i===3)?east:west,.018));
      corners.forEach((p,i)=>{
        strip(p,corners[(i+1)%4],y(ridge-.38),y(height-.14),shade);
        strip(p,corners[(i+1)%4],y(height-.14),y(height),timber);
      });
      slab(corners,y(height),roof);
    }

    // A tapering flue with an oversailing brick cap, sunk through the roof.
    if(stack) {
      const center=mix(west,east,.24);
      const ring=size=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,n])=>
        [center[0]+x*size,center[1]+n*size]);
      let lower=ring(.83), h=eave;
      for(const [size,top,color] of [[.6,height-.47,brick],[.72,height-.32,timber],[.72,height,brick]]) {
        const upper=ring(size);
        lower.forEach((p,j)=>strip(p,lower[(j+1)%4],y(h),y(top),color,upper[(j+1)%4],upper[j]));
        lower=upper; h=top;
      }
      slab(lower,y(height),iron);
    }

    for(let side=0;side<4;side++) {
      const p=pts[side], q=pts[(side+1)%4];
      const rear=pts[(side+3)%4], far=pts[(side+2)%4];
      const span=length(p,q), width=length(p,rear);
      const at=(x,z)=>mix(mix(p,q,x/span),mix(rear,far,x/span),z/width);
      const panel=(x,r,z,lo,hi,tint,to=z)=>
        strip(at(x,z),at(r,z),y(lo),y(hi),tint,at(r,to),at(x,to));
      const box=(x,r,z,back,lo,hi,color)=>{
        panel(x,r,z,lo,hi,color);
        strip(at(r,z),at(r,back),y(lo),y(hi),timber);
        strip(at(x,back),at(x,z),y(lo),y(hi),timber);
        panel(x,r,z,hi,hi,color,back);
      };
      const end=side%2===1;
      const mid=span/2;
      panel(0,span,0,eave-.24,eave,barn?timber:shade);
      const setback=barn ? (end ? .04 : .6) : .94;
      panel(span,0,0,eave-.24,eave-.24,timber,setback);
      // At the ends, brace a pair of gates across a deep entry. The closed
      // leaves stop the walking route exactly where the mapped shed begins.
      if(barn && end) {
        const half=dairy?1.6:2;
        const l=mid-half, r=mid+half;
        panel(0,l,.04,foot,eave-.24,wall);
        panel(r,span,.04,foot,eave-.24,wall);
        panel(l,r,1.25,foot,eave-.24,shade);
        panel(l,r,.04,.027,.027,'#a98a67',1.25);
        panel(l,r,.04,3.4,eave-.24,timber);
        panel(r,l,.04,3.4,3.4,shade,1.25);
        strip(at(l,.04),at(l,1.25),y(foot),y(3.4),timber);
        strip(at(r,1.25),at(r,.04),y(foot),y(3.4),timber);
        for(const x of [l,mid,r]) {
          if(light) panel(x-.09,x+.09,0,foot,2,pine);
          else box(x-.09,x+.09,0,.18,foot,2,pine);
        }
        if(!light) {
          for(const x of [l,r]) box(x-.13,x+.13,0,.04,2,3.44,timber);
          for(const x of [mid-.78,mid+.78]) panel(x-.06,x+.06,.17,.039,.039,timber,1.25);
          for(const x of [l*.5,span-l*.5]) {
            panel(x-.95,x+.95,.025,2.1,3.4,shade);
            for(let j=0;j<4;j++) panel(x-.95,x+.95,0,2.14+j*.31,2.26+j*.31,pine);
          }
        }
        for(const h of [.27,.86,1.45]) panel(l,r,.1,h,h+.16,pine);
        for(const x of [l,r]) {
          const from=x===l ? .25 : 1.35, to=x===l ? 1.35 : .25;
          const lean=(t,h)=>vertex(at(t,.05),y(h),timber);
          lean(Math.min(x,mid),from); lean(Math.max(x,mid),to); lean(Math.max(x,mid),to+.16);
          lean(Math.min(x,mid),from); lean(Math.max(x,mid),to+.16); lean(Math.min(x,mid),from+.16);
        }
        continue;
      }

      if(barn) {
        // Slatted openings above the kick boards. Continuous rails cost
        // two faces per course even along the longest low ranges.
        const bays=2*Math.floor(span/(dairy?7.4:8.4))+1;
        const boards=index%2?pine:wall;
        panel(0,span,.6,foot,eave-.24,shade);
        // Abutting sheds can share an edge. The reveals sit on the dry
        // side of each edge and leave no sky gap below the eaves.
        panel(0,span,.065,foot,.24,timber);
        if(light) panel(0,span,.11,foot,1.14,boards);
        else {
          panel(0,mid-1.4,.11,foot,1.14,boards);
          panel(mid+1.4,span,.11,foot,1.14,boards);
        }
        const courses=light?4:8;
        for(let j=0;j<courses;j++) {
          const pitch=(eave-1.38)/courses;
          panel(0,span,.1,1.14+j*pitch,1.14+(j+.52)*pitch,j%2?wall:boards);
        }
        for(let j=0;j<=bays;j++) {
          const x=(span-.16)*j/bays;
          panel(x,x+.16,.03,foot,eave-.24,timber);
          if(!light) {
            strip(at(x+.16,.03),at(x+.16,.59),y(foot),y(eave-.24),shade);
            strip(at(x,.59),at(x,.03),y(foot),y(eave-.24),timber);
          }
        }
        // Inset feed box between posts with a sloped front, iron rim and
        // empty interior. Keep even the near lip inside the footprint.
        if(!light) {
          const l=mid-1.4, r=mid+1.4;
          panel(l,r,.14,.18,.72,timber,0);
          panel(l,r,0,.72,.78,iron);
          panel(l,r,0,.78,.78,shade,.53);
          for(const x of [l,r-.1]) box(x,x+.1,0,.53,foot,.8,pine);
        }
        continue;
      }

      const bays=end?1:Math.max(2,Math.round(span/(coal?5:9)));
      const bay=span/bays;
      panel(0,span,.94,foot,eave-.24,wall);
      for(const x of [0,span-.3]) box(x,x+.3,0,.94,foot,eave-.24,timber);
      for(let j=0;j<bays;j++) {
        const x=j*bay, r=x+bay, center=x+bay/2;
        if(coal) {
          // Retaining planks, dark heaps under the eaves, structural bents.
          panel(x,r,.065,foot,eave-.24,'#28282a');
          const crest=1.6+.26*(j%3);
          vertex(at(x,.045),y(.65),iron); vertex(at(r,.045),y(.65),iron);
          vertex(at(center,.045),y(crest),iron);
          for(let k=0;k<3;k++) panel(x,r,.03,foot+k*.37,.18+k*.37,timber);
          if(j>0) panel(x,x+.2,0,foot,eave-.24,pine);
          continue;
        }
        const door=end || (!workshop && j%3===1);
        const dock=!light && door && !end;
        const depth=dock ? .88 : .23;
        panel(x,r,depth,foot,eave-.24,wall);
        const w=door?Math.min(2.1,bay*.39):bay*.33;
        const h=door?Math.min(4.25,eave-.6):eave-.68;
        const base=door?foot:eave*.38;
        panel(center-w,center+w,depth-.05,base,h,door?shade:'#46616a');
        panel(center-w-.1,center+w+.1,depth-.15,h,h+.14,timber);
        if(!light) {
          for(let k=-2;k<=2;k++) {
            const post=center+w*k/2;
            panel(post-.055,post+.055,depth-.11,base,h,door?timber:pine);
          }
          panel(center-w,center+w,depth-.16,(base+h)/2,(base+h)/2+.1,door?iron:pine);
          if(dock) {
            // Keep freight wholly on a recessed platform.
            strip(at(x,.23),at(x,depth),y(foot),y(eave-.24),timber);
            strip(at(r,depth),at(r,.23),y(foot),y(eave-.24),timber);
            panel(x,r,0,.035,.035,'#aa8966',depth);
            for(const u of [center-.76,center+.76]) panel(u-.062,u+.062,0,.048,.048,timber,depth-.05);
            box(x+.22,center-w-.2,0,.8,foot,.68,timber);
            box(x+.42,center-w-.42,.02,.73,.68,1.5,pine);
          }
        }
      }
    }
  }
}

export const yardFacades=[
  ...Array.from({length:8},(_,i)=>'stock_sheds_'+(i+1)),
  'dairy_barns','coal_shed','warehouse_b','warehouse_c','bonded_warehouse_a',
  'carpenter_shop','express_building','westinghouse_storehouse','saw_mill',
  'rail_power_house','car_shops','south_pump_house',
].map(id=>[id,drawYard]);
