// SPDX-License-Identifier: GPL-3.0-or-later
// The Dream City, "The Ceylon Building", IIT 00034052, left edge of the lawn.
// The smaller board overlaps the illustrated one in this view. Perspective,
// their distance apart and the sign painter's colours have to be inferred.
import { lettering } from './fair-signs-1893.js';

// Local +X toward the southwest portico, +Y up, +Z toward the promenade.
export function teaBoards({quad,tri,light}) {
  const ink='#252321', cream='#ffedc7', paper='#f6e4b8', gold='#c19145';
  const olive='#384332', rail='#463226', edge='#866139', dark='#202924';
  const tone='#945139', gilt='#dfbb72', umber='#573320';
  // The slim ground stakes sit behind the blind side. Stock, tongue lines,
  // raised beads and the two sets of legs remain distinct in silhouette.
  function stock(x,y,z,w,h,d,paint) {
    const p=(i,j,k)=>[x+w*i,y+h*j,z-d*k];
    const a=p(0,0,0),b=p(1,0,0),c=p(1,1,0),e=p(0,1,0);
    const f=p(0,0,1),g=p(1,0,1),k=p(1,1,1),l=p(0,1,1);
    quad(a,b,c,e,paint); quad(g,f,l,k,paint);
    quad(f,a,e,l,paint); quad(b,g,k,c,paint);
    quad(e,c,k,l,paint); quad(a,f,g,b,paint);
  }
  function board(x0,y0,z0,w,h) {
    const p=(x,y,z)=>[x0+x,y0+y,z0+z];
    const face=(c,a,b,d,e)=>quad(p(...a),p(...b),p(...d),p(...e),c);
    const rect=(x,y,d,b,z,color)=>face(color,[x,y,z],[d,y,z],[d,b,z],[x,b,z]);
    const point=(a,b,c,z,col)=>tri(p(...a,z),p(...b,z),p(...c,z),col);
    function stroke(xs,z,width,color) {
      for(let i=1;i<xs.length;i++) {
        const [a,b]=xs[i-1],[c,d]=xs[i],s=.5*width/Math.hypot(d-b,c-a);
        const dx=(b-d)*s,dy=(c-a)*s;
        face(color,[a-dx,b-dy,z],[c-dx,d-dy,z],[c+dx,d+dy,z],[a+dx,b+dy,z]);
      }
    }
    // A pair of interleaved profiles, read left to right.
    function ribbon(rows,z,color) {
      for(let i=1;i<rows.length;i++) {
        const [x,a,b]=rows[i-1],[u,c,d]=rows[i];
        face(color,[x,a,z],[u,c,z],[u,d,z],[x,b,z]);
      }
    }
    function oval(x,y,r,s,z,col,n=light?6:10) {
      const rim=i=>[x+r*Math.cos(i*Math.PI*2/n),y+s*Math.sin(i*Math.PI*2/n)];
      for(let i=2;i<n;i++) point(rim(0),rim(i-1),rim(i),z,col);
    }
    const text=(word,x,y,width,height,slant,style,col,shade)=>{
      // Rise individual words across the long fascia. Keep each upright vertical.
      function print(dx,dy,z,color) {
        lettering((c,a,b,d,e)=>{
          const tilt=([u,v,t])=>[u+dx,v+dy+(u-x)*slant,t];
          face(c,tilt(a),tilt(b),tilt(d),tilt(e));
        },word,x,y,z,width,height,color,style);
      }
      if(shade) print(.013,-.012,.021,shade);
      print(0,0,.025,col);
    };
    stock(x0,y0,z0,w,h,.044,edge);
    rect(.01,.01,w-.01,h-.01,.002,paper);
    if(!light) for(let i=1;i<h/.145;i++) {
      const y=y0+i*.145;
      quad([x0+w,y,z0-.045],[x0,y,z0-.045],[x0,y+.005,z0-.045],[x0+w,y+.005,z0-.045],rail);
    }
    for(const x of [0,w-.025]) stock(x0+x,y0,z0+.016,.025,h,.024,cream);
    for(const y of [0,h-.025]) stock(x0+.025,y0+y,z0+.016,w-.05,.025,.024,cream);
    for(const x of [.19,w-.19]) {
      stock(x0+x-.023,-.045,z0-.044,.046,y0+h+.025,.054,rail);
      stock(x0+x-.03,0,z0-.038,.06,.115,.066,dark);
      if(!light) {
        stock(x0+x-.026,y0-.071,z0-.04,.052,.041,.062,edge);
        for(const y of [.039,h-.039]) oval(x,y,.009,.009,.019,umber);
      }
    }
    // Preserve the shape and ink density of illegible captions without
    // inventing their wording. Groups are separated by one full space.
    function caption(x,y,h,lengths,col) {
      let i=0;
      for(const n of lengths) {
        const start=x;
        for(let j=0;j<n;j++,i++) {
          const w=h*[.27,.37,.36,.29,.19][i%5];
          rect(x,y,x+w,y+h*(i%3?.83:1),.015,col);
          x+=w+h*.17;
        }
        rect(start,y+h*.04,x-h*.17,y+h*.15,.015,col);
        rect(start,y+h*.71,x-h*.17,y+h*.79,.015,col);
        x+=h*.51;
      }
    }
    return {rect,point,stroke,ribbon,oval,text,caption};
  }

  // Scalloped dark cartouche, oversized C, T and 5, white ascending letters.
  {
    const {ribbon,oval,stroke,rect,text,caption}=board(-2.2,1.19,.14,2.27,.61);
    const outline=[
      [.037,.23,.38],[.071,.159,.462],[.152,.091,.522],[.26,.065,.548],
      [.414,.087,.536],[.54,.121,.55],[.658,.118,.545],[.79,.069,.52],
      [.904,.071,.525],[1.014,.108,.565],[1.148,.13,.549],[1.298,.106,.563],
      [1.414,.072,.56],[1.557,.055,.55],[1.69,.114,.514],[1.76,.204,.432],
      [1.78,.265,.382]
    ];
    ribbon(outline,.005,gold);
    ribbon(outline.map(([x,a,b])=>[x,a+.015,b-.016]),.008,dark);
    for(const s of [0,1]) {
      const curv=outline.map(([x,a,b])=>[x,s?b-.038:a+.035]);
      stroke(curv,.011,.009,olive);
    }
    text('PURE',.562,.411,.368,.088,.12,'block',cream,ink);
    text('C',.199,.191,.12,.199,.12,'sans',cream,ink);
    text('EYLON',.535,.239,.526,.139,.12,'block',cream,ink);
    text('T',.897,.174,.166,.287,.12,'block',cream,ink);
    text('EA',1.086,.271,.211,.148,.12,'block',cream,ink);
    text('5',1.312,.223,.161,.283,.12,'block',cream,ink);
    text('CTS',1.555,.368,.258,.096,.12,'block',cream,ink);
    text('CUP',1.535,.235,.232,.083,.12,'block',cream,ink);
    // Inked hand with buttoned cuff and three folded fingers. The index
    // points along the verge, towards the walk leading up to the pavilion.
    const hand=[
      [1.859,.347,.475],[1.91,.333,.502],[1.961,.337,.511],
      [2.006,.318,.504],[2.082,.335,.482],[2.103,.389,.47],
      [2.113,.415,.466],[2.186,.414,.46],[2.207,.426,.452]
    ];
    ribbon(hand,.006,ink);
    ribbon(hand.map(([x,a,b])=>[x,a+.009,b-.01]),.009,gilt);
    rect(1.805,.326,1.89,.491,.012,ink);
    rect(1.864,.335,1.899,.485,.014,cream);
    oval(1.839,.378,.012,.012,.015,gold);
    for(let i=0;i<3;i++) {
      const y=.34+i*.03,x=2.042+i*.013;
      stroke([[x-.056,y+.028],[x-.014,y],[x+.034,y+.006]],.012,.011,ink);
    }
    stroke([[1.919,.402],[1.964,.452],[2.033,.437],[2.056,.408],[2.025,.397],[1.975,.417]],.016,.012,ink);
    caption(1.837,.184,.052,[5,3,4],umber);
    caption(1.89,.111,.045,[4,5],olive);
  }

  // Dark diagonal painting on the right and a smaller scene below the
  // lettering. The tiny printed lines on the plate cannot be read reliably.
  {
    const {ribbon,stroke,point,oval,text,caption}=board(-.1,.74,-.044,2.3,1.21);
    const green='#54633b', pale='#c8ba7c';
    const scene=(x,y,w,h)=>{
      const landscape=(rows,z,c)=>ribbon(rows.map(([a,b,t])=>[x+w*a,y+h*b,y+h*t]),z,c);
      landscape([[0,0,.89],[.2,0,.72],[.52,0,.64],[.77,0,.41],[1,0,.23]],.005,pale);
      landscape([[0,0,.79],[.18,0,.63],[.32,0,.71],[.56,0,.49],[.85,0,.38],[1,0,.197]],.007,green);
      landscape([[0,0,.62],[.23,0,.57],[.58,0,.28],[.8,0,.317],[1,0,.13]],.009,olive);
      for(let i=0;i<7;i++) {
        const a=i/8;
        stroke([[x+w*a,y+.008],[x+w*(.445*a+.05),y+h*.19],[x+w*(.297*a+.145),y+h*.32]],.012,.009,gilt);
      }
    };
    scene(.064,.053,1.112,.423);
    point([1.002,1.162],[2.245,.302],[2.245,1.162],.005,olive);
    point([1.64,.728],[2.245,.302],[2.245,1.03],.008,dark);
    // Tea twig and paired leaves against the painted corner.
    stroke([[1.471,.906],[1.644,.94],[1.824,.947],[2.058,1.064],[2.2,1.13]],.01,.011,gilt);
    for(const [x,y,a,b] of [[1.52,.917,-.1,.191],[1.642,.938,-.045,.19],[1.75,.947,.103,-.238],
      [1.856,.966,.048,.173],[1.99,1.024,.173,-.164],[2.098,1.082,.104,-.04]]) {
      const low=[x,y],tip=[x+a,y+b],u=x+a*.55,v=y+b*.55;
      point(low,[u+b*.26,v-a*.26],tip,.011,green);
      point(low,tip,[u-b*.26,v+a*.26],.011,pale);
      stroke([low,tip],.014,.006,gilt);
    }
    oval(1.404,.988,.041,.043,.016,cream);
    oval(1.409,.99,.014,.016,.018,gold);
    text('THIS WAY',.606,.914,.898,.143,-.012,'block',ink,gilt);
    text('T',.218,.571,.129,.198,.01,'block',ink,gilt);
    text('EA',.371,.579,.157,.146,.01,'block',ink,gilt);
    text('PAVILION',.844,.584,.704,.149,.008,'block',ink,gilt);
    stroke([[.53,.813],[.618,.854],[.7,.851],[.764,.821]],.009,.014,tone);
    stroke([[.579,.796],[.634,.823],[.697,.803]],.009,.01,gold);
    const faint='#9d7e55';
    caption(.761,.451,.069,[6,4,5,4],edge);
    caption(.855,.376,.048,[5,7,4,3,6],faint);
    caption(.982,.299,.038,[7,6,4,6,3,8],faint);
    caption(1.115,.218,.043,[6,2,5,9,3,4],faint);
    caption(1.309,.143,.041,[7,4],faint);
  }
}
