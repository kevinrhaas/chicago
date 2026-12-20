// SPDX-License-Identifier: GPL-3.0-or-later
// Through the portico, July 1893. Sources and limits: HALL-INTERIORS.md.
// An inset view in the existing district mesh. Distances run right, up
// and inward from the sill. The stair and collision plan end at the door.
// T-4430: each door's view as drawn, for its visitors (hall-visitors-1893.js): the
// door's middle on the sill, the inset's right and inward directions, its size.
const views = [];
/** The door views drawn since the last call, taken (and forgotten here). */
export function takeDoorViews() { return views.splice(0); }

export function hallInterior(kind, {vertex, light, xy, datum}, x, sill, z, radius, height) {
  const fair = kind === 'manufactures', art = kind === 'arts';
  const width = fair ? 10.2 : 5.8, length = fair ? 25 : 14;
  {
    const o = xy(x, z), r = xy(x + 1, z), i = xy(x, z + 1);
    const span = fair ? 7.62 : kind === 'transportation' ? 5.17 : 3.18;
    if (views.length < 64) views.push({ kind, e: o[0], n: o[1], y: datum + sill, right: [r[0] - o[0], r[1] - o[1]],
      inward: [i[0] - o[0], i[1] - o[1]], width, length, doors: [-span * .64, span * .64] });
  }
  const brass='#c19351', timber='#724530', iron='#353837', chalk='#ded3b7',
    edge='#8b7659', umber='#483933', shade='#292a2b', cream='#ebd49f';
  function face(color,a,b,c,d) {
    const put=([u,v,w])=>vertex(xy(x+u,z+w),datum+sill+v,color);
    put(a); put(b); put(c);
    if (d) {put(a);put(c);put(d);}
  }
  function panel(l,r,d,b,h,color) {
    face(color,[l,b,d],[r,b,d],[r,h,d],[l,h,d]);
  }
  function horizontal(l,r,f,t,y,color) {
    face(color,[l,y,f],[r,y,f],[r,y,t],[l,y,t]);
  }
  function end(u,f,t,b,h,color) {
    face(color,[u,b,f],[u,b,t],[u,h,t],[u,h,f]);
  }
  // These solids are viewed only from outside the entrance.
  function box(l,r,f,t,b,h,color,cap=color) {
    panel(l,r,f,b,h,color);
    end(l,t,f,b,h,color);
    end(r,f,t,b,h,color);
    horizontal(l,r,f,t,h,cap);
    if(b>0) horizontal(l,r,t,f,b,umber);
  }
  function strut(a,b,c,d,w,z,color) {
    const k=w/Math.hypot(c-a,d-b), u=(b-d)*k, v=(c-a)*k;
    face(color,[a-u,b-v,z],[c-u,d-v,z],[c+u,d+v,z],[a+u,b+v,z]);
  }
  function wheel(u,v,d,r,n,color) {
    const steps=light?12:24;
    const spoke=(i,k)=>[u+k*r*Math.cos(i*2*Math.PI/steps),v+k*r*Math.sin(i*2*Math.PI/steps),d];
    for(let i=0;i<steps;i++) {
      const a=spoke(i,1), b=spoke(i+1,1);
      face(color,spoke(i,.89),a,b,spoke(i+1,.89));
      if(!light) face(edge,a,[a[0],a[1],d+.095],[b[0],b[1],d+.095],b);
    }
    for(let i=0;i<n;i++) {
      const [a,b]=spoke(i*steps/n,.91);
      strut(u,v,a,b,r*.031,d+.01,color);
    }
    box(u-r*.14,u+r*.14,d-.04,d+.12,v-r*.14,v+r*.14,brass);
  }
  function shadow(u,z,w,l) {
    horizontal(u-w,u+w,z-l,z+l,.027,'#695644');
  }
  // Door reveal, reflected light on the floor and enclosing shell.
  end(-radius,0,.44,0,height,timber);
  end(radius,.44,0,0,height,timber);
  horizontal(-radius,radius,.44,0,height,umber);
  horizontal(-width,width,0,length,0,'#958066');
  end(-width,.44,length,0,10,umber);
  end(width,length,.44,0,10,umber);
  panel(-width,width,length,0,10,shade);
  horizontal(-width,width,length,.44,10,iron);
  const span=fair?7.62:kind==='transportation'?5.17:3.18;
  if(!light) {
    for(let i=1;i<length;i++) horizontal(-width,width,i,i+.017,.008,'#77604b');
    for(let u=-Math.floor(width);u<width;u++)
      horizontal(u,u+.017,.04,length,.009,'#77604b');
  }
  for (const s of [-1,1]) {
    const u=span*s;
    horizontal(u-.08,u+.08,.48,length,.014,umber);
    // Paired jambs and hardware leave the door itself clear.
    box(s*radius-.077,s*radius+.077,-.08,.46,0,height,timber);
    if(!light) box(s*radius-.058,s*radius+.058,-.13,-.074,.89,1.32,brass);
    if(!art) {
      const l=s<0?-width:u, r=s<0?u:width;
      box(l,r,1.1,length,4.78,5.12,edge,chalk);
      end(u,1.12,length,6,6.09,brass);
      end(u,length,1.12,6,6.09,brass);
      for(let i=0;i< (light?5:13);i++) {
        const d=1.16+i*(length-1.5)/(light?5:13);
        box(u-.04,u+.04,d,d+.075,5.12,6,iron);
      }
    }
  }
  // Clerestory and repeated roof ties. The oblique sightlines need a
  // closed ceiling, including on Light where the small braces are omitted.
  for (let i=-3;i<=3;i++) {
    const u=i*width/3.7, r=width/8.3;
    panel(u-r,u+r,length-.04,6.29,9.47,'#aca995');
    panel(u-.055,u+.055,length-.08,6.29,9.47,iron);
  }
  for(let i=0;i<3;i++) {
    const d=1.36+i*(length-2)/3;
    for(const s of [-1,1]) {
      const u=s*span;
      box(u-.16,u+.16,d,d+.28,0,8.02,art?chalk:edge);
      box(u-.27,u+.27,d-.09,d+.37,0,.54,umber,edge);
      if(!light) strut(u,6.23,u*.68,7.83,.064,d+.12,iron);
      strut(u,7.89,0,9.89,.128,d,iron);
      horizontal(Math.min(0,u)+.16,Math.max(0,u)-.16,d+2.87,d+.31,9.97,'#c3c1a9');
    }
    box(-span,span,d,d+.28,7.71,7.96,iron);
  }
  // Receding openings suggest the continuation beyond the inset view.
  for(const s of [-1,1]) {
    const u=s*span*.64;
    panel(u-.79,u+.79,length-.11,.02,4.41,'#736450');
    panel(u-.66,u+.66,length-.17,.02,4.25,'#9b9584');
    if(!light) {
      panel(u-.04,u+.04,length-.22,.02,4.25,umber);
      for(const h of [1.89,3.25])panel(u-.66,u+.66,length-.22,h,h+.09,umber);
      panel(u-.98,u+.98,length-.23,4.45,4.58,edge);
    }
  }
  if(fair) {
    // Flinn pp. 92, 94. Keep Columbia Avenue clear at its full 50 ft.
    for(const s of [-1,1]) for(const d of [3,10,17]) {
      const u=s*8.63, left=u-.76,right=u+.76;
      shadow(u,d+2.5,.94,2.73);
      box(left,right,d,d+5,0,.78,timber,brass);
      box(left+.12,right-.12,d+.21,d+4.79,.78,2.54,'#456465');
      box(left-.06,right+.06,d-.04,d+5.04,2.54,2.76,brass);
      for(const v of [d+.08,d+2.5,d+4.92])
        for(const t of [left+.06,right-.06]) box(t-.044,t+.044,v-.067,v+.067,.78,2.54,brass);
      // Shelf outlines and wares against a dark, opaque case backing.
      for(const h of [.85,1.67]) {
        box(left,right,d,d+5,h,h+.061,brass);
        if(!light) for(let j=0;j<5;j++) {
          const t=j+d+.52, l=u-.72*s;
          end(l,t+.24*s,t-.24*s,h+.061,h+.23,cream);
          end(l,t+.13*s,t-.13*s,h+.23,h+.56,cream);
          end(l,t+.08*s,t-.08*s,h+.56,h+.63,cream);
        }
      }
    }
    // Reaching the crossing in the distance: clock face on its tower.
    panel(-1.46,1.46,length-.24,0,8.04,timber);
    panel(-1.65,1.65,length-.29,6.94,7.21,brass);
    panel(-1.11,1.11,length-.32,2.8,6.3,edge);
    const p=i=>[.9*Math.cos(i*Math.PI/8),5.1+.9*Math.sin(i*Math.PI/8),length-.41];
    for(let i=0;i<16;i++)face(cream,[0,5.1,length-.41],p(i),p(i+1));
    strut(0,5.1,.38,5.42,.051,length-.46,iron);
    strut(0,5.1,-.36,5.78,.038,length-.47,iron);
  } else if(art) {
    // North and south sculpture courts, Flinn p. 61. Interpretive urns
    // on stone plinths flank the long central line of sight.
    for(const s of [-1,1]) for(const d of [3,9]) {
      const u=s*1.86;
      shadow(u,d,.81,.82);
      box(u-.65,u+.65,d-.65,d+.65,0,.27,edge,chalk);
      box(u-.46,u+.46,d-.46,d+.46,.27,1.31,'#b8a88c');
      box(u-.56,u+.56,d-.56,d+.56,1.31,1.43,chalk);
      const n=light?6:12;
      const ring=(i,h,r)=>[u+r*Math.cos(i*2*Math.PI/n),h,d+r*Math.sin(i*2*Math.PI/n)];
      let prev=[1.43,.37];
      for(const row of [[1.71,.16],[2.24,.57],[2.49,.53],[2.75,.33],[2.83,.42],[2.83,.31]]) {
        for(let i=0;i<n;i++)face(chalk,ring(i,...prev),ring(i+1,...prev),ring(i+1,...row),ring(i,...row));
        prev=row;
      }
    }
  } else if(kind==='machinery') {
    // Steam drive and transmission shaft, Flinn pp. 84–86.
    shadow(0,4.55,2.36,1.37);
    box(-2.16,2.15,3.47,5.8,0,.32,edge,chalk);
    box(-1.5,1.52,4.55,5.55,.32,1.86,'#435c53');
    box(-.65,-.19,4.18,4.81,1.65,2.03,iron);
    box(1.26,1.51,4.15,4.7,1.36,1.56,iron);
    wheel(-.42,1.83,4.12,1.48,8,iron);
    wheel(1.38,1.47,4.06,.79,6,brass);
    box(-span,span,4.22,4.38,4.34,4.49,iron);
    strut(1.96,1.92,2.34,4.43,.064,4.08,timber);
    strut(.73,1.9,1.82,4.43,.064,4.08,timber);
    wheel(2.08,4.42,4.05,.29,4,iron);
  } else if(kind==='transportation') {
    // Flinn p. 111. Carriages on the right, then ship models beyond.
    const u=3.47;
    shadow(u,4.49,1.92,1.16);
    box(u-1.4,u+1.33,3.85,5.33,.74,1.12,timber);
    box(u-.87,u+.77,3.91,5.22,1.12,1.46,'#91452e');
    for(const s of [-1,1])box(u+s*.72-.05,u+s*.72+.05,3.97,4.08,1.46,2.31,timber);
    box(u-.93,u+.98,3.71,5.51,2.31,2.46,iron);
    for(const x of [u-1.04,u+.98]) {
      const y=x<u?.67:.52;
      box(x-.06,x+.06,3.76,5.39,y-.06,y+.06,iron);
      box(x-.09,x+.09,4.15,5.11,y,.76,iron);
    }
    for(const d of [3.76,5.39]) {
      wheel(u-1.04,.67,d,.67,10,iron);
      wheel(u+.98,.52,d,.52,10,iron);
    }
    box(.58,4.88,9.41,10.59,0,1.17,timber,brass);
    face(iron,[1.24,1.17,9.85],[4,1.17,9.85],[4.78,1.81,9.85],[.7,1.81,9.85]);
    box(1.61,3.75,9.88,10.22,1.81,2.24,chalk);
    for(const t of [2.24,3.05])box(t-.14,t+.14,9.96,10.16,2.24,2.98,umber);
  } else if(kind==='electricity') {
    // Lamp and cable displays, Flinn pp. 69–71, Official Views 30–31.
    for(const s of [-1,1]) {
      shadow(s*1.58,4.32,1.1,1.52);
      box(1.58*s-.94,1.58*s+.94,2.97,5.67,0,.87,timber,brass);
      box(1.57*s-.62,1.57*s+.62,3.47,3.63,.87,3.37,'#384948');
      for(const y of [1.52,2.65])wheel(s*1.57,y,3.34,.55,8,'#b87947');
    }
    shadow(0,9.55,1.6,1.58);
    box(-1.35,1.35,8.21,10.86,0,.82,edge,brass);
    box(-.89,.89,8.63,10.41,.82,5.93,'#455452');
    for(let j=-2;j<=2;j++) {
      const u=j*.36;
      panel(u-.064,u+.064,8.59,.98,5.76,brass);
      for(let i=0;i<(light?4:11);i++) {
        const y=1.12+i*(light?1.39:.434);
        panel(u-.105,u+.105,8.54,y,y+.21,'#ffebb2');
      }
    }
    box(-1.16,1.16,8.34,10.67,5.93,6.23,brass);
  }
}
