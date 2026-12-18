// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';

// Anthropological Building. The upper sash groups, projecting pole
// supports and raised corner blocks follow exterior photograph 2160.
// Interior 2161 supplies the louvred daylight openings and glazed pitches.
export function drawAnthropology(record, datum, bottom, {light, strip, slab, vertex}) {
  const [hall]=record.parts;
  const [east,north,west,south]=hall.pts;
  const distance=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
  const W=(distance(east,south)+distance(north,west))/2;
  const D=(distance(north,east)+distance(west,south))/2;
  const wall=hall.wall, white='#fff6dd', stone='#d2c6ad', shade='#ac9f88';
  const iron='#4c5250', sash='#7f8986', dark='#282625', ink='#796854';
  const roof=hall.roof, steel='#566469', glass='#9fb7be', red='#643f32';
  const signs=[-1,1],pi=Math.PI, setback=1.42;

  // Facing the short end from Dairy, local x runs toward the west
  // corner. Bilinear mapping follows all four recorded edges.
  let side=0;
  function xy(x,z) {
    const u=(side===0?x:side===1?W-z:side===2?W-x:z)/W;
    const v=(side===0?z:side===1?x:side===2?D-z:D-x)/D;
    const lerp=i=>(1-v)*(north[i]*(1-u)+west[i]*u)+v*(east[i]*(1-u)+south[i]*u);
    return [lerp(0),lerp(1)];
  }
  function put([x,z,y],tint) { vertex(xy(x,z),datum+y,tint); }
  function face(tint,p,q,r,s) {
    put(p,tint);put(q,tint);put(r,tint);
    if(s){put(p,tint);put(r,tint);put(s,tint);}
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function block(l,r,f,t,y,h,tint,cap=tint) {
    const row=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for(let i=0;i<4;i++)strip(row[i],row[(i+1)%4],datum+y,datum+h,tint);
    slab(row,datum+h,cap);
    if(y>0)face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function pane(l,r,z,y,h,tint,door=false) {
    const u=(door?113:1)/256,v=u+109/256;
    const p=xy(l,z), q=xy(r,z);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+y,tint,v,0);vertex(q,datum+h,tint,v,1);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+h,tint,v,1);vertex(p,datum+h,tint,u,1);
  }

  // Photograph 2160 shows a dark opening behind each projecting sash.
  // Use two neighbouring lights of one course of the shared glass atlas.
  // The narrow openings on the piers have only one light across.
  function lights(x,w,z,y,h,narrow,foot=z) {
    const a=xy(x-w,foot), b=xy(x+w,foot), c=xy(x+w,z), d=xy(x-w,z);
    const l=1/256,r=(narrow?37:74)/256;
    vertex(a,datum+y,sash,l,161/256);vertex(b,datum+y,sash,r,161/256);
    vertex(c,datum+h,sash,r,199/256);vertex(a,datum+y,sash,l,161/256);
    vertex(c,datum+h,sash,r,199/256);vertex(d,datum+h,sash,l,199/256);
  }

  // Three windows appear above the two end doors, four above the
  // central door. The single holes in the flagstaff piers have no light
  // above them. Several of the upper lights pivot out in the photograph.
  function windowBay(x,upper,narrow,tilt) {
    const y=upper?(narrow?9.47:7.85):(narrow?3.36:2.54);
    const h=upper?(narrow?12.36:11.28):(narrow?5.78:6.05);
    const w=narrow?.373:.62, f=setback;
    if(upper) {
      const z=f-.078, level=narrow?10.76:9.72;
      if(!narrow)lights(x,w,z,11.67,12.82,false);
      if(tilt) {
        // Two estimated opening angles, both turning the same sash
        // around its top rail. The reveal stays the same height.
        const angle=narrow||Math.cos(2*x)<0?1.12:.83;
        const hinge=level+.21, back=f-.145, base=hinge-.74;
        const lip=hinge-.74*Math.cos(angle),foot=back-.74*Math.sin(angle);
        lights(x,w,z,y,base,narrow);
        lights(x,w,z,hinge,h,narrow);
        panel(x-w,x+w,f-.012,base-.085,hinge+.085,dark);
        panel(x-w,x+w,f-.13,base-.047,base+.012,iron);
        lights(x,w,back,lip,hinge,narrow,foot);
        if(!light)face(iron,[x-w,back,hinge],[x-w,z,hinge],
          [x+w,z,hinge],[x+w,back,hinge]);
        face(iron,[x-w,back,hinge],[x+w,back,hinge],[x+w,foot,lip],[x-w,foot,lip]);
        panel(x-w,x+w,foot-.012,lip-.042,lip+.021,iron);
        if(!light) {
          // Stiles turn with the sash. The fine central bar stays clear
          // of the glass so it also reads from the walk below.
          for(const offset of (narrow?[-w,w]:[-w,0,w])) {
            const u=x+offset;
            face(steel,[u-.021,back,hinge-.025],[u+.021,back,hinge-.025],
              [u+.021,foot,lip-.025],[u-.021,foot,lip-.025]);
          }
        }
      } else {
        lights(x,w,z,y,level,narrow);
        lights(x,w,z,level,h,narrow);
        panel(x-w,x+w,f-.133,level-.043,level+.053,iron);
      }
    } else pane(x-w,x+w,f-.078,y,h,sash);
    const highest=upper&&!narrow?12.82:h;
    const sill=f-(upper?.239:.17);
    panel(x-w-.08,x+w+.08,sill,y-.114,y+.046,white);
    if(!light) {
      if(upper) {
        const l=x-w-.08, r=x+w+.08;
        face(shade,[l,sill,y-.114],[l,f,y-.114],[r,f,y-.114],[r,sill,y-.114]);
        face(white,[l,sill,y+.046],[r,sill,y+.046],[r,f,y+.046],[l,f,y+.046]);
      }
      panel(x-w-.073,x+w+.073,f-.134,highest-.064,highest+.06,shade);
      for(const s of signs) {
        const edge=x+s*w;
        panel(edge-.061,edge+.061,f-.167,y,highest,s<0?shade:white);
        strip(xy(edge,s<0?f-.165:f-.079),xy(edge,s<0?f-.079:f-.165),datum+y,datum+highest,stone);
      }
      if(upper&&!narrow)panel(x-w-.04,x+w+.04,f-.164,11.31,11.61,wall);
      if(!upper)panel(x-.022,x+.022,f-.115,y,h,iron);
    }
  }

  function pole(x,corner) {
    const f=setback;
    // Raised parapet blocks and triangular brackets. The staffs are bare
    // in the street-level photograph.
    const width=corner?2:1.79;
    block(x-width,x+width,f-.031,f+.83,15.24,16.61,wall);
    block(x-width-.083,x+width+.083,f-.158,f+.94,16.59,16.78,white);
    panel(x-width,x+width,f-.055,16.38,16.48,shade);
    const u=x+(corner?.41:0),z=f-.87;
    for (const h of [12.99,16.32]) {
      // The upper bracket spreads to both sides of the bare staff.
      // Leave daylight between the arms, as in the near corner of 2160.
      if(h>15) {
        for(const s of signs) {
          const outer=[u+s*.81,f-.08,h],inner=[u+s*.65,f-.08,h];
          const tip=[u+s*.05,z-.06,h-.07],heel=[u,z+.04,h-.07];
          face(iron,outer,tip,heel,inner);face(iron,inner,heel,tip,outer);
        }
      } else {
        const left=[u-.16,f-.08,h],right=[u+.16,f-.08,h];
        const tip=[u,z-.06,h-.07];
        face(iron,left,tip,right);face(shade,right,tip,left);
      }
      // Light shows through the triangular iron knees below the staffs.
      const a=[u,z,h],b=[u,f-.11,h-.6],c=[u,f-.11,h];
      const d=[u,z+.21,h],e=[u,f-.19,h-.365],g=[u,f-.19,h];
      face(iron,a,b,e,d);face(iron,d,e,b,a);
      face(iron,b,c,g,e);face(iron,e,g,c,b);
      if(!light) {
        block(u-.72,u+.72,f-.161,f,h-.076,h+.062,iron);
        block(u-.069,u+.069,z-.11,f-.09,h-.069,h+.067,iron);
      }
    }
    block(u-.046,u+.046,z-.044,z+.044,12.99,23.46,iron);
    if(!light)block(u-.073,u+.073,z-.073,z+.073,23.45,23.62,shade);
  }

  // Photograph 2160 shows the outer capitals continuing down the
  // straight jambs. Use distance along the middle of the painted band
  // so the spacing stays even where the arch meets the uprights.
  function signsOverDoor(x,spring,radius,outer,main) {
    // Light retains the large arch signs on the two photographed sides.
    if(light&&side>1)return;
    const f=setback, middle=(radius+outer)/2, half=pi*middle/2;
    const height=main ? .346 : .491;
    const letter=([u,v])=>{
      const arc=Math.max(-half,Math.min(half,u));
      const r=middle+v-height/2, a=arc/middle;
      return [x+r*Math.sin(a),f-.194,spring+r*Math.cos(a)-Math.abs(u-arc)];
    };
    const curved=(c,a,b,p,q)=>face(c,letter(a),letter(b),letter(p),letter(q));
    lettering(curved,main?'ANTHROPOLOGY':'ARCHÆOLOGY ETHNOLOGY',
      0,0,0,main?6.31:2*half+1.21,height,ink,light?'sans':'roman');
    if(light)return;
    const flat=([u,v])=>[x+u,f+.096,3.99+v];
    const plaque=(c,a,b,p,q)=>face(c,flat(a),flat(b),flat(p),flat(q));
    const h=main ? .301 : .36;
    lettering(plaque,main?'MAN AND HIS WORKS':'ANTHROPOLOGY',0,-h/2,0,1.81,h,ink,'roman');
  }

  function entrance(x,main,radius) {
    const f=setback, t=f+.56, spring=4.54;
    const outer=2.44;
    const n=light?10:20;
    // The projecting arch encloses a deep, glazed fanlight and a flat
    // name panel. The doorway stays on the existing walking boundary.
    const pt=(i,r,z)=>[x+r*Math.cos(pi*i/n),z,spring+r*Math.sin(pi*i/n)];
    const l=x-radius,r=x+radius;
    panel(l,r,t,.58,spring,dark);
    for(let i=0;i<n;i++){
      const a=pt(i,radius,f),b=pt(i+1,radius,f);
      face(wall,b,a,[a[0],f,7.33],[b[0],f,7.33]);
      face(dark,[x,t,spring],pt(i,radius,t),pt(i+1,radius,t));
      face(shade,pt(i,radius,f-.13),pt(i+1,radius,f-.13),pt(i+1,radius,t),pt(i,radius,t));
      face(white,pt(i+1,radius,f-.13),pt(i,radius,f-.13),pt(i,outer,f-.13),pt(i+1,outer,f-.13));
      if(!light) {
        face(stone,pt(i+1,outer,f-.126),pt(i,outer,f-.126),pt(i,outer+.12,f-.04),pt(i+1,outer+.12,f-.04));
        face(shade,pt(i+1,radius,f-.16),pt(i,radius,f-.16),pt(i,radius+.053,f-.16),pt(i+1,radius+.053,f-.16));
      }
    }
    for(const s of signs) {
      const u=x+s*radius,v=x+s*outer;
      strip(xy(u,s<0?f:t),xy(u,s<0?t:f),datum+.57,datum+spring,stone);
      panel(Math.min(u,v),Math.max(u,v),f-.13,3.57,spring,white);
      const a=x+s*.796;
      panel(a-.071,a+.071,t-.18,.61,spring+Math.sqrt(radius*radius-.634),wall);
      panel(a-.093,a+.093,t-.24,.62,3.38,white);
      pane(x+s*.382-.354,x+s*.382+.354,t-.054,.6,3.38,red,true);
      const b=x+s*(.84+radius)/2;
      pane(b-.264,b+.264,t-.072,1.04,3.34,sash);
      if (!light) {
        const k=x+s*(outer-.096);
        const rim=i=>[k+.106*Math.cos(i*pi/4),f-.158,3.635+.106*Math.sin(i*pi/4)];
        for(let i=0;i<8;i++)face(i<4?stone:shade,[k,f-.25,3.635],rim(i),rim(i+1));
        panel(Math.min(u,v),Math.max(u,v),f-.165,3.565,3.621,stone);
        block(u-.073,u+.073,f-.07,f+.24,.55,3.62,white);
      }
    }
    panel(l,r,t-.25,3.35,3.63,stone);
    panel(l,r,t-.28,4.31,4.45,wall);
    block(x-1.04,x+1.04,f+.14,t-.08,3.59,4.39,white);
    if(!light) {
      panel(x-1.02,x+1.02,f+.118,3.646,3.711,shade);
      panel(x-1.02,x+1.02,f+.118,4.277,4.342,stone);
      for(const s of signs) {
        const u=x+s*.976;
        panel(u-.036,u+.036,f+.113,3.664,4.32,stone);
      }
    }
    // Flinn p. 52 records the main entrance inscription. Repeat that
    // on the short ends, and the photographed wording on the long side.
    signsOverDoor(x,spring,radius,outer,main);
    for(let i=0;i<4;i++){
      const w=outer+.17-i*.116;
      block(x-w,x+w,.044+i*.339,t+.075,.026+i*.145,.174+i*.145,iron,steel);
    }
  }

  // All sides are registered to the same paved sill, with a north and
  // a south three-door end. The longer flanks extend the middle groups.
  const inset=2.29, f=setback;
  slab(hall.pts,datum+.032,stone);
  for(let i=0;i<4;i++)strip(hall.pts[i],hall.pts[(i+1)%4],bottom,datum+.032,shade);
  block(inset,W-inset,inset,D-inset,.026,14.62,stone,roof);
  block(f-.16,W-f+.16,f-.16,D-f+.16,14.62,15.19,wall,stone);
  block(f-.34,W-f+.34,f-.34,D-f+.34,15.14,15.3,white);
  for (side of [0,1,2,3]) {
    const width=side%2===0?W:D;
    const facade=(l,r)=>{
      panel(l,r,f,.026,14.66,wall);
      panel(l,r,f-.048,.031,1.024,stone);
      panel(l,r,f-.105,1.01,1.118,white);
    };
    let prior=f;
    for(const x of [f+7.06,width/2,width-f-7.06]) {
      const main=x===width/2&&side%2===0,w=main?1.94:1.61;
      facade(prior,x-w);
      panel(x-w,x+w,f,7.314,14.66,wall);
      entrance(x,main,w);
      prior=x+w;
    }
    facade(prior,width-f);
    const line=(x)=>{
      panel(x-.081,x+.081,f-.048,1.08,14.52,stone);
      if(!light) panel(x-.039,x+.039,f-.093,1.12,14.51,shade);
    };
    const group=(left,right,n,doors,bay)=>{
      const step=(right-left-.61)/n;
      for(let i=0;i<n;i++) {
        const x=left+.305+(i+.5)*step;
        if(!doors)windowBay(x,false,false,false);
        windowBay(x,true,false,doors?i>0:(i+bay)%3===1);
      }
    };
    for(const s of signs) {
      const at=d=>s<0?f+d:width-f-d;
      for(const offset of [2,12.12]) {
        const x=at(offset);
        windowBay(x,true,true,offset===2);
        windowBay(x,false,true,false);
        pole(x,offset===2);
      }
      for(const dx of [4,10.12,14.12])line(at(dx));
      const x=at(7.06);
      group(x-3.06,x+3.06,3,true,0);
      const count=side%2===0?2:5;
      const step=(width/2-4.8-f-14.12)/count;
      for(let i=0;i<count;i++) {
        const l=at(14.12+i*step),r=at(14.12+(i+1)*step);
        group(Math.min(l,r),Math.max(l,r),4,false,i);
        line(r);
      }
    }
    group(width/2-4.8,width/2+4.8,4,true,0);
    panel(f,width-f,f-.089,13.33,13.418,shade);
    panel(f,width-f,f-.143,13.41,13.52,white);
    panel(f,width-f,f-.067,14.31,14.48,stone);
    panel(f,width-f,f-.167,14.57,14.7,shade);
    if(!light)for(let x=f+.17;x<width-f;x+=.532)panel(x-.129,x+.129,f-.132,14.4,14.61,white);
  }

  // The gallery roof is lit from above. The photographs show timber
  // triangles, louvres and intermittent roof glass but give no plan of
  // the lighting bays. Keep them low behind the street cornice.
  side=0;
  const rows=4,cols=5;
  const pitch=(W-9.6)/cols,span=(D-10.56)/rows;
  for(let col=0;col<cols;col++)for(let row=0;row<rows;row++) {
    const x=4.8+(col+.5)*pitch, w=pitch/2-.92;
    const front=5.28+row*span+.68, rear=front+span-1.36;
    block(x-w,x+w,front,rear,14.58,15.34,steel,roof);
    for(const s of signs){
      const edge=x+s*w, start=s>0?front:rear, end=s>0?rear:front;
      for(const h of [14.89,15.16]){
        const u=edge+s*.03;
        strip(xy(u,start),xy(u,end),datum+h,datum+h+.086,roof);
      }
      face(roof,[edge,start,15.33],[edge,end,15.33],[x,end,17.28],[x,start,17.28]);
      const f=s>0?rear:front;
      face(steel,[x+s*w,f,15.33],[x-s*w,f,15.33],[x,f,17.28]);
      for(let i=0;i<4;i++) {
        const z0=start+(end-start)*(i+.09)/4;
        const z1=start+(end-start)*(i+.91)/4;
        const sky=(t,z,h=.045)=>[edge-s*t*w,z,15.33+t*1.95+h];
        face(glass,sky(.22,z0),sky(.22,z1),sky(.84,z1),sky(.84,z0));
        if(!light)for(let j=1;j<3;j++){
          const u=z0+(z1-z0)*j/3;
          face(steel,sky(.22,u,.083),sky(.22,u+s*.085,.083),
            sky(.84,u+s*.085,.083),sky(.84,u,.083));
        }
      }
    }
  }
}
