/** T-4635. The Administration Building's entrance front, after the postcard
 * "Entrance Administration Building" (newberry_administration_1933): seven tall
 * windows sunk between splayed silver fins, a stepped lip and panelled band
 * over them, a blue wall each side with a tall light pylon, and three doors.
 * The bays are fitted to the card across the traced width. See BURNHAM.md. */
import { bankRoom } from './bank-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';

const white='#fff8e6', silver='#e3e7e2', ash='#a9b2b2', dark='#243849', shade='#383738', chrome='#bfc8c5';

// T-4717. Newberry NL11DE7G shows three nested bent pipes at each
// side light. Each short inner leg meets the landing independently.
function tubeGuard(x,xy,datum,{vertex,light}) {
  const n=light?4:6, steps=light?2:3;
  for(let j=0;j<3;j++) {
    const end=x+.18+j*.32, y=.48+j*.3, r=.092;
    const spine=[[x-.83,y,0]];
    for(let i=0;i<=steps;i++) {
      const a=Math.PI*i/(2*steps);
      spine.push([end-r+r*Math.sin(a),y-r+r*Math.cos(a),a]);
    }
    spine.push([end,.19,Math.PI/2]);
    function point([u,h,a],i) {
      const b=2*Math.PI*i/n;
      const rise=.027*Math.cos(b);
      vertex(xy(u+rise*Math.sin(a),.08+.027*Math.sin(b)),datum+h+rise*Math.cos(a),
        rise<0?ash:white);
    }
    for(let i=1;i<spine.length;i++) for(let k=0;k<n;k++) {
      const a=spine[i-1], b=spine[i];
      point(a,k); point(a,k+1); point(b,k+1);
      point(a,k); point(b,k+1); point(b,k);
    }
  }
}

export function drawAdministrationFront(record,datum,bottom,api) {
  const {strip,slab,vertex,light}=api, frame=facadeFrame(datum,api);
  const front=record.parts[4], h=front.height_m, blue=record.parts[0].wall;
  // Reserve the fine detail for the entrance, its lights and the bent guards.
  // The seven other wings retain the simpler sill and pull profiles.
  for(const part of record.parts) if(part!==front) api.draw({...part, simpleFittings:true},datum,bottom);
  const pts=front.pts;
  pts.forEach((a,j)=>{
    const b=pts[(j+1)%pts.length];
    if(j!==1) {
      strip(a,b,bottom,datum+h,front.wall);
      const f=frame(a,b);
      f.ledge(0,f.w,h-.22,h,white,.07,ash);
      return;
    }
    const f=frame(a,b), {w,xy,panel,ledge}=f;
    const l=w*.165, r=w-l, bays=7, pitch=(r-l)/bays, deep=1.25, lip=11.35, slot=.56;
    // Blue panels each side, their sheet joints covered by pale battens.
    for(const [u,v] of [[0,l],[r,w]]) {
      strip(xy(u),xy(v),bottom,datum+h,blue);
      for(let i=1;i<4;i++) panel(u+(v-u)*i/4-.025,u+(v-u)*i/4+.025,.3,h-.3,chrome,.02);
      panel(u,v,0,.32,shade,.03);
    }
    ledge(0,w,h-.24,h,white,.09,ash);
    // The band over the windows: a white strip above each, blue panels between.
    panel(l,r,lip,h-.24,blue,.0);
    strip(xy(r),xy(l),datum+lip,datum+lip,ash,xy(l,-deep),xy(r,-deep));
    for(let k=0;k<3;k++) ledge(l-.25,r+.25,lip+.13*k,lip+.13*k+.09,shade,.42-.08*k,dark);
    for(const [u,s] of [[l,1],[r,-1]])
      strip(s>0?xy(u,0):xy(u,-deep),s>0?xy(u,-deep):xy(u,0),bottom,datum+lip,silver);
    panel(l,r,bottom-datum,.02,ash,-.02);
    slab([xy(l),xy(r),xy(r,-deep),xy(l,-deep)],datum+.19,'#cac6b9');
    if(api.glazing) bankRoom(f,api,datum,l+.5*pitch,l+1.5*pitch);
    for(let i=0;i<bays;i++) {
      const x=l+pitch*(i+.5), door=i>1&&i<5;
      ledge(x-.26,x+.26,lip+.42,h-.25,white,.05,ash);
      for(const u of [-pitch/2+.1,-.42,.42,pitch/2-.1])
        if(!light || Math.abs(u)<1) ledge(x+u-.035,x+u+.035,lip+.42,h-.25,chrome,.04,ash);
      // The sash, deep between the fins, with its cross bars.
      panel(x-slot,x+slot,i<2&&api.glazing?2.45:.19,lip,'#22303a',-deep+.02);
      for(let y=2.45;y<lip-.4;y+=2.2) panel(x-slot,x+slot,y,y+.07,chrome,-deep+.05);
      if(!light) for(const u of [-slot+.04,slot-.04]) panel(x+u-.03,x+u+.03,.19,lip,chrome,-deep+.05);
      if(door) {
        // Glazed leaves in a white frame under a four-light transom.
        const face=frame(xy(x-.82,-.62),xy(x+.82,-.62)), d=face.w;
        face.panel(0,d,.19,2.45,shade,0);
        for(const u of [0,d/2-.05,d-.1]) face.ledge(u,u+.1,.19,2.45,white,.06,ash);
        for(const s of [0,1]) {
          const u=.12+s*(d/2-.05);
          face.panel(u,u+d/2-.19,.45,2.3,'#2c3940',.02);
          face.panel(u,u+d/2-.19,.19,.5,white,.04);
          for(const y of light ? [1.3] : [1.0,1.5,2.0]) face.panel(u,u+d/2-.19,y,y+.028,chrome,.04);
          face.panel(d/2+(s?.08:-.12),d/2+(s?.12:-.08),1.05,1.45,'#b7924e',.09);
        }
        // Newberry NL11DE7G. Four dark lights fill nearly the whole
        // projecting head. Its deep reveal casts a shadow onto the leaves.
        face.ledge(-.06,d+.06,2.45,3.28,chrome,.74,shade);
        for(let k=0;k<4;k++) {
          const u=(d+.1)*k/4-.05;
          face.panel(u+.022,u+(d+.1)/4-.022,2.49,3.25,dark,.747);
        }
        face.ledge(-.085,d+.085,3.28,3.32,silver,.78,ash);
        for(const [u,s] of [[0,-1],[d,1]]) strip(s<0?face.xy(u,-.6):face.xy(u,0),s<0?face.xy(u,0):face.xy(u,-.6),datum+.19,datum+3.2,silver);
      } else {
        // Bent tube guards across the foot of the other four openings.
        tubeGuard(x,xy,datum,api);
        ledge(x-.86,x-.8,.19,1.11,white,.11,ash);
        panel(x-.8,x+.8,.19,.42,shade,-.5);
      }
    }
    // Splayed fins: a broad smooth cheek to each window and a ribbed nose.
    const nose=.24;
    const fin=(x,left,right)=>{
      const q=[];
      if(left) q.push([x-pitch/2+slot,-deep]);
      q.push([x-(left?nose:0),-.03]);
      for(const u of light ? [0] : [-.12,0,.12]) if((u<=0||right)&&(u>=0||left)) q.push([x+u,u===0?.03:.0]);
      q.push([x+(right?nose:0),-.03]);
      if(right) q.push([x+pitch/2-slot,-deep]);
      for(let i=1;i<q.length;i++) strip(xy(...q[i-1]),xy(...q[i]),bottom,datum+lip,
        q.length>4 && i>1 && i<q.length-1 && i%2 ? ash : silver);
    };
    for(let i=0;i<=bays;i++) fin(l+pitch*i,i>0,i<bays);
    // A bead down each arris catches the light.
    for(let i=1;i<bays;i++) for(const u of [-nose,nose]) {
      const x=l+pitch*i+u;
      strip(xy(x-.03,-.02),xy(x+.03,-.02),datum+.3,datum+lip,white);
    }

    // The two light pylons, mirrored: a fluted shaft with a stepped crown,
    // and on its outer side a stepped foot, a disc and two bent ribs.
    for(const s of [-1,1]) {
      const x=s<0 ? l*.62 : w-l*.62, z=.95;
      const span=(u,v)=>s>0 ? [x+u,x+v] : [x-v,x-u];
      const block=(u,v,lo,hi,out,tint=white)=>{const [p,q]=span(u,v);ledge(p,q,lo,hi,tint,out,silver);};
      block(-.95,3.05,0,.34,z+.35,shade);
      block(-.85,2.95,.34,.95,z+.2);
      block(-.8,2.45,.95,1.4,z+.12);
      block(-.75,1.95,1.4,1.95,z);
      block(-.7,-.35,1.95,3.4,z-.15);
      block(-.62,-.35,3.4,3.9,z-.3);
      block(-.5,.55,1.95,8.6,z-.25);
      block(-.42,.47,8.6,9.35,z-.3);
      block(-.3,.35,9.35,9.9,z-.38);
      block(-.17,.22,9.9,10.4,z-.45);
      const flutes=light ? 3 : 5;
      for(let i=0;i<flutes;i++) {
        const u=-.5+1.05*(i+.5)/flutes, [p,q]=span(u-.045,u+.045);
        panel(p,q,2.3,8.4,ash,z-.235);
      }
      // Front disc and the ribs that spring from the shaft.
      const n=light ? 16 : 32, at=(cx,cy,rad,a,d)=>[xy(x+s*(cx+rad*Math.cos(a)),d),datum+cy+rad*Math.sin(a)];
      const tri=(p,q,t,tint)=>{ for(const [v,y] of s>0 ? [p,q,t] : [p,t,q]) vertex(v,y,tint); };
      const band=(cx,cy,r0,r1,a0,a1,d0,d1,tint)=>{
        const m=Math.max(4,Math.round(n*(a1-a0)/(2*Math.PI)));
        for(let i=0;i<m;i++) {
          const a=a0+(a1-a0)*i/m, b=a0+(a1-a0)*(i+1)/m;
          const [p,q,t,v]=[at(cx,cy,r0,a,d1),at(cx,cy,r1,a,d1),at(cx,cy,r1,b,d1),at(cx,cy,r0,b,d1)];
          tri(p,q,t,tint);if(r0)tri(p,t,v,tint);
          const [o,k]=[at(cx,cy,r1,a,d0),at(cx,cy,r1,b,d0)];
          tri(o,k,t,silver);tri(o,t,q,silver);
        }
      };
      band(.95,1.75,0,.98,0,Math.PI*2,.2,z+.24,white);
      band(.95,1.75,.62,.74,0,Math.PI*2,z+.24,z+.26,ash);
      band(.95,1.75,0,.3,0,Math.PI*2,z+.24,z+.33,silver);
      for(const [rad,t] of [[1.0,.24],[.55,.2]]) {
        band(.55,4.3,rad-t,rad,0,Math.PI/2,.1,.62,white);
        const [p,q]=span(.55+rad-t,.55+rad);
        ledge(p,q,1.9,4.3,white,.62,silver);
      }
    }
    const stoop=ledge(0,w,0,.19,'#cac6b9',.84);
    api.decks.push({id:record.id+':stoop',kind:'step',pts:stoop,y:datum+.19});
  });
  slab(pts,datum+h,front.roof);
}
