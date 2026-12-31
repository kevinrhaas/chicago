// T-4600. Building parts shared by the Belgian and Moroccan villages. A plan is
// always [p0,p1,p2,p3] with s0,t0 first and s running to p1, so its faces are
// W (p0-p1), S (p1-p2), E (p2-p3) and N (p3-p0), each read left to right from
// outside. Heights are metres above the datum. Every size is an estimate; see
// docs/RESEARCH/worlds-fairs/1933/VILLAGES.md for what the pictures show.
import { facadeFrame } from './exhibition-facades-1933.js';
import { meshKit } from './island-south-1933.js';

export const pane='#39474b', oak='#4d3a2b';

export function villageKit(datum,bottom,api) {
  const {light}=api, m=meshKit(datum,api), frame=facadeFrame(datum,api), low=bottom-datum;
  const lerp=(p,q,f)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];
  const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  const {tri,quad}=m;
  const face=(pts,side)=>{
    const i={W:0,S:1,E:2,N:3}[side];
    return frame(pts[i],pts[(i+1)%4]);
  };
  // A point in a plan: x metres along s from p0, y metres along t.
  const inside=pts=>{
    const L=len(pts[0],pts[1]), D=len(pts[1],pts[2]);
    const u=[(pts[1][0]-pts[0][0])/L,(pts[1][1]-pts[0][1])/L], v=[(pts[2][0]-pts[1][0])/D,(pts[2][1]-pts[1][1])/D];
    return {L,D,at:(x,y)=>[pts[0][0]+u[0]*x+v[0]*y,pts[0][1]+u[1]*x+v[1]*y],
      rect(x0,x1,y0,y1) { return [this.at(x0,y0),this.at(x1,y0),this.at(x1,y1),this.at(x0,y1)]; }};
  };
  const walls=(pts,h,tint,from=low)=>m.ring(pts,from,h,tint);

  // A gabled roof. axis 's' puts the gables on N and S, 't' on W and E.
  function roof(pts,axis,eave,ridge,tint,{over=.28,verge=0,soffit=oak}={}) {
    const g=inside(pts), wide=axis==='s' ? g.D : g.L, long=axis==='s' ? g.L : g.D;
    const P=axis==='s' ? (x,y,h)=>[...g.at(x,y),h] : (x,y,h)=>[...g.at(y,x),h];
    const flip=axis!=='s', drop=over*(ridge-eave)/(wide/2), a=-verge, b=long+verge;
    const sheet=(p,q,r,s,t)=>flip ? quad(s,r,q,p,t) : quad(p,q,r,s,t);
    sheet(P(a,-over,eave-drop),P(b,-over,eave-drop),P(b,wide/2,ridge),P(a,wide/2,ridge),tint);
    sheet(P(b,wide+over,eave-drop),P(a,wide+over,eave-drop),P(a,wide/2,ridge),P(b,wide/2,ridge),tint);
    // The boarded underside of the eaves, which a visitor looks up at.
    sheet(P(b,-over,eave-drop),P(a,-over,eave-drop),P(a,.02,eave-.03),P(b,.02,eave-.03),soffit);
    sheet(P(a,wide+over,eave-drop),P(b,wide+over,eave-drop),P(b,wide-.02,eave-.03),P(a,wide-.02,eave-.03),soffit);
    if (!light) {
      const cap=.13, low=ridge-cap*(ridge-eave)/(wide/2)+.012;  // laid on the slope, no gap under it
      sheet(P(a,wide/2-cap,low),P(b,wide/2-cap,low),P(b,wide/2,ridge+.1),P(a,wide/2,ridge+.1),tint);
      sheet(P(b,wide/2+cap,low),P(a,wide/2+cap,low),P(a,wide/2,ridge+.1),P(b,wide/2,ridge+.1),tint);
    }
  }
  const at3=(f,x,y,d=0)=>[...f.xy(x,d),y];
  function gable(f,eave,ridge,kind,tint,trim) {
    const {w}=f, thick=.36;
    if (kind==='plain') {
      tri(at3(f,0,eave),at3(f,w,eave),at3(f,w/2,ridge),tint);
      // A stone verge stands over the tiles and runs down both slopes.
      for (const side of [0,1]) {
        const a=side ? w : 0, rise=.24;
        const lo=at3(f,a,eave-.05,.05), hi=at3(f,w/2,ridge+.02,.05), up=p=>[p[0],p[1],p[2]+rise];
        const lb=at3(f,a,eave-.05,-thick), hb=at3(f,w/2,ridge+.02,-thick);
        const q=side ? (p,q2,r,s,t)=>quad(q2,p,s,r,t) : quad;
        q(lo,hi,up(hi),up(lo),trim);
        q(up(lo),up(hi),up(hb),up(lb),trim);
        if (!light) q(hb,lb,up(lb),up(hb),trim);
      }
      return;
    }
    if (kind==='step') {
      const n=Math.max(4,Math.round((ridge-eave)/(light ? 1.15 : .72)));
      const dx=w/(2*n+1), dy=(ridge-eave)/n;
      for (let i=0;i<2*n+1;i++) {
        const j=Math.min(i,2*n-i), x0=i*dx, x1=x0+dx, y=eave+(j+1)*dy*.98+(j===n ? .1 : 0);
        f.panel(x0,x1,eave,y,tint,0);
        quad(at3(f,x1,eave,-thick),at3(f,x0,eave,-thick),at3(f,x0,y,-thick),at3(f,x1,y,-thick),tint);
        // Risers facing outwards on both flights, then the coping of each step.
        if (i<=n) quad(at3(f,x0,y-dy,-thick),at3(f,x0,y-dy),at3(f,x0,y),at3(f,x0,y,-thick),tint);
        if (i>=n) quad(at3(f,x1,y-dy),at3(f,x1,y-dy,-thick),at3(f,x1,y,-thick),at3(f,x1,y),tint);
        const o=light ? 0 : .06;
        if (light) quad(at3(f,x0,y),at3(f,x1,y),at3(f,x1,y,-thick),at3(f,x0,y,-thick),trim);
        else {
          f.panel(x0-o,x1+o,y,y+.1,trim,o);
          quad(at3(f,x0-o,y+.1,o),at3(f,x1+o,y+.1,o),at3(f,x1+o,y+.1,-thick),at3(f,x0-o,y+.1,-thick),trim);
          quad(at3(f,x1+o,y,o),at3(f,x1+o,y,-thick),at3(f,x1+o,y+.1,-thick),at3(f,x1+o,y+.1,o),trim);
          quad(at3(f,x0-o,y,-thick),at3(f,x0-o,y,o),at3(f,x0-o,y+.1,o),at3(f,x0-o,y+.1,-thick),trim);
        }
      }
      return;
    }
    // A scrolled Renaissance gable: concave shoulders, a waist and a round head.
    const half=[[0,0],[.02,.13],[.09,.2],[.17,.24],[.2,.34],[.215,.5],[.26,.6],[.33,.66],[.355,.78],[.4,.9],[.45,.97],[.5,1]];
    const use=light ? half.filter((_,i)=>i%2===0 || i===11) : half;
    const line=[...use,...use.slice(0,-1).reverse().map(([x,y])=>[1-x,y])].map(([x,y])=>[x*w,eave+y*(ridge-eave)]);
    for (let i=1;i<line.length;i++) {
      const [x0,y0]=line[i-1], [x1,y1]=line[i];
      quad(at3(f,x0,eave),at3(f,x1,eave),at3(f,x1,y1),at3(f,x0,y0),tint);
      quad(at3(f,x1,eave,-thick),at3(f,x0,eave,-thick),at3(f,x0,y0,-thick),at3(f,x1,y1,-thick),tint);
      quad(at3(f,x0,y0,.09),at3(f,x1,y1,.09),at3(f,x1,y1,-thick),at3(f,x0,y0,-thick),trim);
      quad(at3(f,x0,y0-.2,.09),at3(f,x1,y1-.2,.09),at3(f,x1,y1,.09),at3(f,x0,y0,.09),trim);
    }
  }

  // A stone-framed casement. cols by rows counts its lights.
  function window(f,x,y,w,h,{cols=2,rows=2,stone='#d9cfb8',glass=pane,bar=stone,shutter}={}) {
    const l=x-w/2, r=x+w/2, t=y+h;
    if (light) {
      f.panel(l-.11,r+.11,y-.13,t+.13,stone,.03);
      f.panel(l,r,y,t,glass,.05);
      for (let i=1;i<cols;i++) { const c=l+i*w/cols; f.panel(c-.04,c+.04,y,t,bar,.07); }
      if (rows>1) f.panel(l,r,y+h*.62-.04,y+h*.62+.04,bar,.07);
    } else {
      f.panel(l,r,y,t,glass,.02);
      f.ledge(l-.13,l,y-.02,t,stone,.1);
      f.ledge(r,r+.13,y-.02,t,stone,.1);
      f.ledge(l-.13,r+.13,t,t+.16,stone,.12);
      f.ledge(l-.18,r+.18,y-.15,y-.02,stone,.17);
      for (let i=1;i<cols;i++) { const c=l+i*w/cols; f.ledge(c-.045,c+.045,y-.02,t,bar,.075); }
      for (let i=1;i<rows;i++) { const c=rows===2 ? y+h*.62 : y+i*h/rows; f.ledge(l,r,c-.04,c+.04,bar,.07); }
    }
    if (shutter) for (const [a,b] of [[l-.16-w*.42,l-.16],[r+.16,r+.16+w*.42]]) {
      f.panel(a,b,y-.02,t,shutter,.08);
      if (!light) for (const q of [.25,.75]) f.panel(a+.03,b-.03,y+h*q-.04,y+h*q+.04,oak,.1);
    }
  }
  // Points of an arch over [l,r], springing at y. 'round', 'point' or 'shoe'.
  function arch(l,r,y,kind,steps) {
    const c=(l+r)/2, h=(r-l)/2, out=[];
    if (kind==='point') {
      for (let i=0;i<=steps;i++) {
        const u=2*i/steps-1, a=Math.abs(u), R=1.32, k=Math.sqrt(R*R-(R-1+a)**2);
        out.push([c+u*h,y+h*k]);
      }
    } else if (kind==='shoe') {
      const R=h*1.12, lift=Math.sqrt(R*R-h*h);
      const a0=-Math.asin(lift/R);
      for (let i=0;i<=steps;i++) { const a=Math.PI-a0-(Math.PI-2*a0)*i/steps; out.push([c+R*Math.cos(a),y+lift+R*Math.sin(a)]); }
    } else for (let i=0;i<=steps;i++) {
      const a=Math.PI*(1-i/steps); out.push([c+h*Math.cos(a),y+h*Math.sin(a)]);
    }
    return out;
  }
  // A filled opening with an arched head and a moulded band round it.
  function lancet(f,x,y,w,spring,kind,fill,stone,{band=.14,out=.02,base=false}={}) {
    const l=x-w/2, r=x+w/2, steps=light ? 8 : 12;
    const a=arch(l,r,spring,kind,steps), b=arch(l-band,r+band,spring,kind,steps);
    f.panel(l,r,y,spring,fill,out);
    for (let i=0;i<steps;i++) {
      tri(at3(f,x,spring,out),at3(f,...a[i+1],out),at3(f,...a[i],out),fill);
      quad(at3(f,...a[i],.1),at3(f,...a[i+1],.1),at3(f,...b[i+1],.1),at3(f,...b[i],.1),stone);
      if (!light) quad(at3(f,...a[i],out),at3(f,...a[i+1],out),at3(f,...a[i+1],.1),at3(f,...a[i],.1),stone);
    }
    if (light) { f.panel(l-band,l,y,spring,stone,.1); f.panel(r,r+band,y,spring,stone,.1); }
    else { f.ledge(l-band,l,y,spring,stone,.1); f.ledge(r,r+band,y,spring,stone,.1); }
    if (!base) f.ledge(l-band-.05,r+band+.05,y-.14,y,stone,.16);
  }
  function door(f,x,w,h,{kind='round',tint=oak,stone='#d9cfb8'}={}) {
    const spring=kind==='flat' ? h : h-w/2;
    if (kind==='flat') {
      f.panel(x-w/2,x+w/2,.05,h,tint,.04);
      f.ledge(x-w/2-.14,x-w/2,.05,h,stone,.1); f.ledge(x+w/2,x+w/2+.14,.05,h,stone,.1);
      f.ledge(x-w/2-.14,x+w/2+.14,h,h+.16,stone,.13);
    } else lancet(f,x,.05,w,spring,kind,tint,stone,{band:.17,out:.04,base:true});
    if (light) return;
    // Two leaves, strap hinges and a stone step.
    f.panel(x-.02,x+.02,.06,spring,'#241c17',.055);
    for (const y of [h*.22,h*.56]) for (const s of [-1,1]) {
      const a=x+s*w*.47, b=x+s*w*.1;
      f.panel(Math.min(a,b),Math.max(a,b),y-.03,y+.03,'#2c2a29',.056);
    }
    f.ledge(x-w/2-.25,x+w/2+.25,.0,.13,stone,.42);
  }
  // The head of a passage cut through a block: both faces, the soffit between
  // and the wall over the arch. ends names the two faces it opens on.
  function passage(pts,ends,spring,top,kind,tint,trim,{band=.3,both=true,soffit=tint}={}) {
    const f=face(pts,ends[0]), b=face(pts,ends[1]), {w}=f, steps=light ? 14 : 18;
    const inset=kind==='shoe' ? .24 : 0;
    const curve=arch(inset,w-inset,spring,kind,steps), depth=ends[0]==='W'||ends[0]==='E' ? inside(pts).D : inside(pts).L;
    for (const g of both ? [f,b] : [f]) {
      for (let i=0;i<steps;i++) {
        const [x0,y0]=curve[i],[x1,y1]=curve[i+1];
        if (x1-x0>1e-4) quad(at3(g,x0,y0),at3(g,x1,y1),at3(g,x1,top),at3(g,x0,top),tint);
      }
      const outer=arch(inset-band,w-inset+band,spring,kind,steps);
      for (let i=0;i<steps;i++) quad(at3(g,...curve[i],.08),at3(g,...curve[i+1],.08),at3(g,...outer[i+1],.08),at3(g,...outer[i],.08),trim);
      if (kind==='shoe') {
        // The turned-in feet of a horseshoe arch and the wall beside them.
        for (const [a,c] of [[0,inset],[w-inset,w]]) g.panel(a,c,spring-.02,top,tint,0);
      }
    }
    for (let i=0;i<steps;i++) quad(at3(f,...curve[i]),at3(f,...curve[i],-depth),at3(f,...curve[i+1],-depth),at3(f,...curve[i+1]),soffit);
    if (inset) for (const x of [0,w-inset]) {
      quad(at3(f,x,spring),at3(f,x,spring,-depth),at3(f,x+inset,spring,-depth),at3(f,x+inset,spring),trim);
    }
    return curve;
  }
  function chimney(c,y0,y1,tint,r=.42) {
    const q=[[c[0]-r,c[1]-r],[c[0]+r,c[1]-r],[c[0]+r,c[1]+r],[c[0]-r,c[1]+r]];
    m.box(q,y0,y1,tint);
    const o=q.map(p=>lerp(c,p,1.2));
    m.box(o,y1-.32,y1-.12,'#d9cfb8');
    if (!light) m.cap(q.map(p=>lerp(c,p,.6)),y1+.01,'#2c2a29');
  }
  // A small dormer on the slope over a face: x along the face, sill height y.
  function dormer(f,x,y,w,h,slope,tint,tile) {
    const run=(h+.35)/slope, d=-(y-f.eave)/slope;
    const A=(u,v,k)=>at3(f,x+u,v,d+k);
    quad(A(-w/2,y,0),A(w/2,y,0),A(w/2,y+h,0),A(-w/2,y+h,0),tint);
    tri(A(-w/2,y+h,0),A(w/2,y+h,0),A(0,y+h+w*.5,0),tint);
    tri(A(-w/2,y+h,0),A(-w/2,y+h,-h/slope),A(-w/2,y,0),tint);
    tri(A(w/2,y,0),A(w/2,y+h,-h/slope),A(w/2,y+h,0),tint);
    const back=-(h+w*.5)/slope;
    quad(A(-w/2-.12,y+h-.1,.1),A(0,y+h+w*.5+.03,.1),A(0,y+h+w*.5+.03,back),A(-w/2-.12,y+h-.1,-run),tile);
    quad(A(0,y+h+w*.5+.03,.1),A(w/2+.12,y+h-.1,.1),A(w/2+.12,y+h-.1,-run),A(0,y+h+w*.5+.03,back),tile);
    quad(A(-w*.3,y+.12,.02),A(w*.3,y+.12,.02),A(w*.3,y+h-.05,.02),A(-w*.3,y+h-.05,.02),pane);
  }
  // Turned work, bottom to top: [radius, height, tint]. Drawn as one round surface.
  function turned(c,n,profile) {
    api.round(()=>{
      let last;
      for (const [r,y,tint] of profile) {
        if (last) {
          const a=m.circle(c,last[0],n), b=r>0 ? m.circle(c,r,n) : null;
          for (let i=0;i<n;i++) {
            const k=(i+1)%n;
            if (b) quad([...a[i],last[1]],[...a[k],last[1]],[...b[k],y],[...b[i],y],tint);
            else tri([...a[i],last[1]],[...a[k],last[1]],[...c,y],tint);
          }
        }
        last=[r,y];
      }
    });
  }
  return {...m,light,low,frame,face,inside,walls,roof,gable,window,arch,lancet,door,passage,chimney,dormer,turned,at3,lerp,len};
}
