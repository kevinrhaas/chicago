// SPDX-License-Identifier: GPL-3.0-or-later
// T-4497. The head-on print shows two unequal staffs, a dipping line
// between them and two steep guys carrying little triangular signals.
// The colours of the signals are estimates. Ratios use the portal width.
export function drawIncubatorFlags(datum,api,frame,width,roof,wingRoof=.68*width) {
  const {flags,light,strip,vertex}=api;
  const steel='#524943', gold='#cb9a47', line='#796752';
  const palette=['#b33228','#f8e7c8','#233962','#e1a43b'];
  const xy=(x,d=0)=>frame.xy(x*width,(d-.32)*width);
  const at=h=>datum+roof+h*width;
  const wing=(wingRoof-roof)/width;
  function staff(x,base,top,length) {
    const n=light?5:9;
    const pt=(i,r)=>xy(x+r*Math.cos(i*2*Math.PI/n),-r*Math.sin(i*2*Math.PI/n));
    function shaft(lo,hi,r,s,paint) {
      for(let i=0;i<n;i++) strip(pt(i,r),pt(i+1,r),at(lo),at(hi),paint,pt(i+1,s),pt(i,s));
    }
    shaft(base,top,.008,.004,steel);
    if(!light) shaft(base,base+.036,.019,.008,steel);
    shaft(top-.012,top,.004,.01,gold);
    for(let i=0;i<n;i++) {
      vertex(pt(i,.01),at(top),gold);
      vertex(pt(i+1,.01),at(top),gold);
      vertex(xy(x),at(top+.012),gold);
    }
    // Sheet 1 is the fair's 48-star bunting, with the moving free edge.
    flags?.fly(xy(x),at(top-.018),length*width,length*width/1.9,'#ffffff',{sheet:1});
  }
  staff(.48,0,.74,.137);
  staff(1.19,wing,1.16,.188);

  function string(x0,h0,x1,h1,count,sag=0) {
    const x=t=>x0+(x1-x0)*t;
    const h=t=>h0+(h1-h0)*t-4*sag*t*(1-t);
    // The two guys are straight. Only the central loop needs subdivision.
    const steps=sag?count:1;
    for(let i=0;i<steps;i++) {
      const t=i/steps, u=(i+1)/steps;
      const rise=h(u)-h(t), run=x(u)-x(t);
      const r=.0013/Math.hypot(rise,run);
      const p=(f,s,d)=>[xy(x(f)-s*rise*r,d*.0013),at(h(f)+s*run*r)];
      const edge=f=>[p(f,-1,1),p(f,1,1),p(f,1,-1),p(f,-1,-1)];
      const left=edge(t),right=edge(u);
      for(let j=0;j<4;j++) {
        const k=(j+1)%4;
        for(const pt of [left[j],right[j],right[k],left[j],right[k],left[k]]) vertex(...pt,line);
      }
    }
    // Each little pennant has a short sewn edge fixed to a line segment.
    for(let i=0;i<count;i++) {
      const t=i/count, u=(i+1)/count;
      const dx=x(u)-x(t), dh=h(u)-h(t);
      const half=.009/Math.hypot(dx,dh);
      const a=xy(x(t)+dx*(.5-half)), b=xy(x(t)+dx*(.5+half));
      const start=at(h(t)+dh*(.5-half)), end=at(h(t)+dh*(.5+half));
      const tint=palette[i%palette.length];
      if(sag) flags?.hang(a,start,b,end,.04*width,.003*width,tint);
      else flags?.fly(a,start,.044*width,start-end,tint,{foot:b,tip:.04});
    }
  }
  string(.48,.53,.352,0,9);
  string(.48,.53,1.19,.83,16,.18);
  string(1.19,.83,1.34,wing,12);
}
