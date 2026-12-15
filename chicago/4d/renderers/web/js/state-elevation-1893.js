// SPDX-License-Identifier: GPL-3.0-or-later
// Coordinates in metres. Each front faces local +z, and each course is
// measured up from the district datum. See STATE-PAVILIONS.md.
const white='#fcf4de', stone='#e1d1b4', shade='#af9576', slate='#56646b';
const dark='#302d2b', glass='#47636c', bronze='#786045', leaf='#384f2f';
const signs=[-1,1], {sin,cos,PI}=Math, ft=.3048;

export function elevation(e,n,bearing,build) {
  return function draw(record,datum,bottom,{vertex,strip,light,slab,stair,draw:drawPart}) {
    let side=0, east=e, north=n;
    const {wall,roof}=record.parts[0];
    const turn=(angle,fn)=>{
      const prev=side;
      side+=angle;
      fn();
      side=prev;
    };
    function xy(x,z) {
      const a=side+bearing*PI/180;
      return [east+x*cos(a)+z*sin(a),north+x*sin(a)-z*cos(a)];
    }
    function at(x,z,fn) {
      const save=[east,north];
      [east,north]=xy(x,z);
      fn();
      [east,north]=save;
    }
    function face(t,...points) {
      const v=i=>{const [x,z,y]=points[i];vertex(xy(x,z),datum+y,t);};
      v(0);v(1);v(2);
      if(points.length===4){v(0);v(2);v(3);}
    }
    function panel(x,z,w,b,h,t) {
      strip(xy(x-w/2,z),xy(x+w/2,z),datum+b,datum+h,t);
    }
    function block(x,z,w,d,b,h,t) {
      const ring=[xy(x-w/2,z+d/2),xy(x+w/2,z+d/2),xy(x+w/2,z-d/2),xy(x-w/2,z-d/2)];
      for(let i=0;i<4;i++)strip(ring[i],ring[(i+1)%4],datum+b,datum+h,t);
      slab(ring,datum+h,t);
      if(b>0)face(t,[x-w/2,z-d/2,b],[x+w/2,z-d/2,b],[x+w/2,z+d/2,b],[x-w/2,z+d/2,b]);
    }
    function round(x,z,r,b,h,t,top=r,count=light?8:16) {
      const pts=[];
      for(let i=0;i<count;i++) {
        const p=(j,d,y)=>[x+d*sin(j*2*PI/count),z+d*cos(j*2*PI/count),y];
        const l=p(i,r,b),m=p(i+1,r,b),u=p(i+1,top,h);
        if(top)face(t,l,m,u,p(i,top,h));
        else face(t,l,m,u);
        pts.push(xy(u[0],u[1]));
      }
      if(top)slab(pts,datum+h,t);
    }
    function hip(x,z,w,d,b,h,t) {
      const a=w/2,k=d/2;
      for(const s of signs) {
        const l=[x-s*a,z+s*k,b],r=[x+s*a,z+s*k,b],p=[x+s*a,z-s*k,b];
        const u=[x+s*a*.5,z,h],v=[x-s*a*.5,z,h];
        face(t,l,r,u,v);face(t,r,p,u);
      }
      block(x,z,w,d,b-.23,b,bronze);
    }
    function col(x,z,b,h,r,ionic=false) {
      round(x,z,r,b+.19,h-.27,white,r*.83,light?6:10);
      block(x,z,r*2.6,r*2.6,b,b+.22,stone);
      block(x,z,r*2.6,r*2.6,h-.3,h,white);
      if(ionic)for(const s of signs)arc(x+s*r,z+r*1.37,h-.19,r*.55,shade,white,true);
    }
    function arc(x,z,y,r,fill,edge,whole=false) {
      const count=(light?6:12)*(whole?2:1);
      const pt=(i,d,u)=>[x+d*cos(i*(whole?2:1)*PI/count),z+u,y+d*sin(i*(whole?2:1)*PI/count)];
      for(let i=0;i<count;i++) {
        face(fill,[x,z,y],pt(i,r,0),pt(i+1,r,0));
        face(edge,pt(i,r,.03),pt(i,r*1.14,.03),pt(i+1,r*1.14,.03),pt(i+1,r,.03));
      }
    }
    function sash(x,z,w,b,h,arch=false,door=false) {
      const tint=door?dark:glass;
      panel(x,z+.025,w+.34,b-.14,h+.15,white);
      // Use the district's existing sash and panelled door atlas, with
      // just the projecting trim and transom added in relief.
      const u=(door?113:1)/256,v=u+109/256;
      const left=xy(x-w/2,z+.055),right=xy(x+w/2,z+.055);
      vertex(left,datum+b,tint,u,0);vertex(right,datum+b,tint,v,0);vertex(right,datum+h,tint,v,1);
      vertex(left,datum+b,tint,u,0);vertex(right,datum+h,tint,v,1);vertex(left,datum+h,tint,u,1);
      if(arch)arc(x,z+.066,h,w/2,tint,white);
      panel(x,z+.082,.083,b,h,stone);
      panel(x,z+.083,w,b+.64*(h-b),b+.64*(h-b)+.10,stone);
      if(!light) {
        block(x,z+.09,w+.56,.37,b-.22,b-.06,white);
        if(!arch)block(x,z+.10,w+.58,.42,h+.08,h+.26,stone);
        for(const s of signs)block(x+s*(w*.5+.083),z+.072,.156,.21,b-.05,h+.086,white);
      }
    }
    function rail(x,z,w,y,paint=white) {
      block(x,z,w,.39,y,y+.18,paint===white?stone:paint);
      block(x,z,w,.43,y+1,y+1.18,paint);
      const bays=Math.ceil(w/(light?.79:.37));
      for(let i=0;i<=bays;i++)block(x+w*(i/bays-.5),z,.16,.19,y+.18,y+1,paint);
    }
    function steps(z,w,h,count,run,end,lane,apron) {
      const treads=[];
      if(apron) {
        const start=z+run*count;
        block(0,(apron+start)/2,8.07,apron-start,bottom-datum,.025,stone);
        treads.push([-apron,.025]);
      }
      for(let i=0;i<count;i++) {
        const edge=z+run*(count-i),level=(i+1)*h/count;
        block(0,edge-run/2,w,run,bottom-datum,level,i%2?white:stone);
        treads.push([-edge,level]);
      }
      // The walk register measures distance inward, opposite local +z.
      if(lane)stair((x,d)=>xy(x,-d),{left:-lane/2,right:lane/2,end:-end,treads});
    }
    function dome(x,z,r,b,h,t,k=light?8:16) {
      let radius=r,low=b;
      for(const a of [PI/6,PI/3,PI*.433,PI/2]) {
        const high=b+(h-b)*sin(a),top=a===PI/2?0:r*cos(a);
        round(x,z,radius,low,high,t,top,k);
        low=high;
        radius=top;
      }
    }
    function garden(x,z,y,h) {
      round(x,z,.27,y,y+.5,shade,.47,6);
      round(x,z,.54,y+.49,y+h,leaf,.16,6);
    }
    function pediment(x,z,w,y,h) {
      face(white,[x-w/2,z,y],[x+w/2,z,y],[x,z,y+h]);
      face(shade,[x-w*.41,z+.03,y+.15],[x+w*.41,z+.03,y+.15],[x,z+.03,y+h*.82]);
      block(x,z,w,.48,y-.17,y,white);
    }
    build({face,block,panel,turn,at,round,hip,col,arc,sash,rail,steps,pediment,light,dome,garden,
      wall,roof,base:bottom-datum,record,annex:part=>drawPart(part,datum,bottom)});
  };
}


export { white, stone, shade, slate, dark, glass, bronze, leaf, signs, ft };
