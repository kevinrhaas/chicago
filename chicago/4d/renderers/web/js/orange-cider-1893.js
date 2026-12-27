// SPDX-License-Identifier: GPL-3.0-or-later
// T-4659. Serving kiosk from the visitor-supplied photograph attributed to Atlas Obscura.
// Two adjacent signs and the flared roof are visible. Eight sides, the rear
// opening, dimensions, colors and the construction of the dark case are inferred.
import { lettering } from './fair-signs-1893.js';

export function orangeCiderStand({quad,tri,light}) {
  const pale='#eee5cf', cream='#ded4bd', white='#fff5df', inset='#bcae99';
  const trim='#988672', shadow='#574939', black='#302b29', slate='#455051';
  const tangent=Math.tan(Math.PI/8), wall=1.42, corner=wall*tangent;
  // The apothem is the distance to a face. Courses meet at the mitres.
  function edge(r,y,u) { return [r*tangent*u,y,r]; }
  for(let side=0;side<8;side++) {
    const s=Math.sin(side*Math.PI/4), c=Math.cos(side*Math.PI/4);
    const turn=([x,y,z])=>[c*x+s*z,y,c*z-s*x];
    const face=(color,...p)=>quad(...p.map(turn),color);
    const triangle=(color,...p)=>tri(...p.map(turn),color);
    function panel(l,r,b,t,z,color) {
      face(color,[l,b,z],[r,b,z],[r,t,z],[l,t,z]);
    }
    function courses(rows) {
      for(let i=1;i<rows.length;i++) {
        const [y,r]=rows[i-1], [h,a,color]=rows[i];
        face(color,edge(r,y,-1),edge(r,y,1),edge(a,h,1),edge(a,h,-1));
      }
    }
    if(side!==4) {
      courses([[-.04,1.46],[.106,1.46,inset],[.153,wall,pale],[.844,wall,cream],
        [.879,1.48,inset],[.903,1.56,trim],[.95,1.56,white],[.95,1.16,pale],
        [.89,1.16,inset],[.89,1.32,shadow],[.03,1.32,trim]]);
      if(side===0 || side===1 || !light) {
        // Recessed signboard with two narrow runs of surrounding moulding.
        panel(-.499,.499,.201,.803,1.425,trim);
        panel(-.486,.486,.215,.79,1.431,white);
        panel(-.455,.455,.249,.755,1.437,inset);
        panel(-.444,.444,.263,.742,1.443,pale);
      }
      if(side===0) {
        lettering(face,'ORANGE',0,.574,1.45,.385,.087,black);
        lettering(face,'CIDER',0,.324,1.45,.642,.211,black);
      }
      if(side===1) {
        lettering(face,'L',-.36,.365,1.45,.106,.276,black);
        lettering(face,'EMONADE',.057,.421,1.45,.705,.201,black);
        // Long foot on the leading capital.
        face(black,[-.36,.365,1.451],[-.103,.38,1.451],[-.08,.405,1.451],[-.36,.39,1.451]);
      }
    } else {
      // Short returns of the counter on either side of the staff opening.
      for(const sign of [-1,1])
        face(inset,...[[1.16,.89],[1.56,.903],[1.56,.95],[1.16,.95]].map(([r,y])=>edge(r,y,sign)));
    }

    // One turned corner post per bay. Leave the service opening clear.
    const rings=light?[[-.04,.083],[.97,.083,cream],[1.928,.065,pale],[2.46,.092,cream]]:
      [[-.04,.09],[.17,.09,cream],[.20,.077,white],[.855,.075,pale],[.902,.099,inset],
       [.986,.099,white],[1.03,.064,cream],[1.902,.064,pale],[1.938,.09,cream],
       [2.01,.09,white],[2.062,.116,inset],[2.138,.116,pale],[2.16,.09,cream],[2.46,.09,pale]];
    const count=light?4:8;
    function vertex(i,j) {
      const [y,r]=rings[i],angle=(j+.5)*2*Math.PI/count;
      return [corner+r*Math.cos(angle),y,wall+r*Math.sin(angle)];
    }
    for(let i=1;i<rings.length;i++)for(let j=0;j<count;j++)
      face(rings[i][2],vertex(i-1,j),vertex(i,j),vertex(i,j+1),vertex(i-1,j+1));

    courses([[2.028,1.34],[2.028,1.481,shadow],[2.103,1.481,pale],
      [2.128,1.434,cream],[2.395,1.434,slate],[2.418,1.477,pale],[2.48,1.477,cream]]);
    panel(-corner,corner,2.245,2.274,1.463,cream);
    for(let i=-3;i<=3;i++) {
      const x=i*.132;
      panel(x-.012,x+.012,2.127,2.397,1.459,pale);
    }
    // Stepped, open-sided knee brackets beneath the transom.
    if(!light)for(const sign of [-1,1]) {
      const x=sign*corner;
      const p=(dx,y)=>[x-sign*dx,y,1.448];
      face(cream,p(.058,1.875),p(.17,1.96),p(.137,1.997),p(.051,1.948));
      face(pale,p(.14,1.95),p(.248,2.028),p(.14,2.028),p(.114,1.997));
    }

    // Raised hips curve up at the corners. Model the dark soffit separately
    // from the light fascia and folded cap visible against the sky.
    const steps=light?4:12;
    function roof(i) {
      const u=2*i/steps-1, lift=.102*Math.pow(Math.abs(u),5);
      return [edge(1.45,2.47,u),edge(2.485,2.48+lift,u),edge(2.49,2.517+lift,u),
        edge(2.432,2.626+lift,u),edge(2.443,2.655+lift,u),edge(2.32,2.659+lift,u)];
    }
    for(let i=0;i<steps;i++) {
      const a=roof(i),b=roof(i+1);
      const colors=[shadow,trim,cream,white,pale];
      for(let j=0;j<colors.length;j++)face(colors[j],a[j],b[j],b[j+1],a[j+1]);
      triangle(side%2?slate:'#545b5b',a[5],b[5],[0,2.88,0]);
    }
    triangle(shadow,edge(1.45,2.47,1),edge(1.45,2.47,-1),[0,2.47,0]);
    courses([[2.837,.23],[2.967,.166,black],[3.048,.105,slate],[3.132,.182,black],
      [3.178,.182,slate],[3.225,.098,black],[3.306,.098,slate],[3.362,.059,black],
      [3.563,.055,slate],[3.676,.091,black],[3.746,.056,slate]]);
    triangle(black,edge(.056,3.746,-1),edge(.056,3.746,1),[0,4.1,0]);
  }

  // Framed case seen behind the two serving bays. Leave its contents and
  // function unspecified, with daylight visible through the upper section.
  function box(x,y,z,w,h,d,color) {
    const bottom=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>[x+a*w/2,y,z+b*d/2]);
    const top=bottom.map(([u,,v])=>[u,y+h,v]);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(bottom[i],bottom[j],top[j],top[i],color);
    }
    quad(...top,color);
    quad(...bottom.reverse(),color);
  }
  box(.19,.03,.74,.927,.964,.51,shadow);
  box(.19,.994,.74,.99,.064,.56,black);
  box(.19,1.058,.74,.884,.24,.458,slate);
  for(const x of [-.27,.65])for(const z of [.496,.984])
    box(x,1.058,z,.041,.675,.042,black);
  box(.19,1.733,.74,1.0,.076,.56,black);
  if(!light) {
    box(.19,1.286,.74,.97,.027,.54,trim);
    box(.19,1.698,.74,.965,.035,.53,shadow);
  }
}
