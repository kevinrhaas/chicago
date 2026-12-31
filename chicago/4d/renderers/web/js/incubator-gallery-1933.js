// SPDX-License-Identifier: GPL-3.0-or-later
// T-4673. See INCUBATOR-GALLERY.md. The photograph fixes the row of
// cabinets and horizontal rails, but not the depth of the public gallery.
// x increases to the right seen from the plaza. Negative z goes inside.
export function incubatorGallery(record,datum,api,face,write,priceGlyphs) {
  const {xy,w,ledge,panel}=face;
  const {strip,slab,walkEdges,light}=api;
  const [portal,wing]=record.parts;
  const ink='#332e33', trim='#75685b', metal='#a09789', enamel='#e5dac6';
  const rail='#c0b59c', blue='#425467', shade='#554947', brass='#c2a562';
  const floor=.082, top=2.86;
  // A box with both faces, including the faces seen looking back at the plaza.
  function box(a,b,z,t,l,h,c) {
    const pts=[xy(a,t),xy(b,t),xy(b,z),xy(a,z)];
    for(let i=0;i<4;i++)strip(pts[i],pts[(i+1)%4],datum+l,datum+h,c);
    slab(pts,datum+h,c);
    strip(pts[0],pts[3],datum+l,datum+l,c,pts[2],pts[1]);
  }
  const left=1.19,right=6.42,back=-4.22,barrier=-2.98;
  // End the floor at the facade. The plaza already reaches the doors
  // and the guide stands 0.62 m from this line.
  const base=[xy(left,0),xy(right,0),xy(right,back),xy(left,back)];
  box(left,right,back,0,-.09,floor,'#ad9a88');
  api.decks.push({id:record.id+':gallery',kind:'terrace',noFall:true,pts:base,y:datum+floor});
  box(left,right,back,0,top,top+.06,'#b5a599');
  box(left,right,back-.04,back,floor,top,'#6d716c');
  box(left-.05,left,back,0,floor,top,'#cabaa9');
  box(right,right+.05,back,0,floor,top,'#cabaa9');
  // Three sections under the original header. Both doors are open.
  panel(0,left,0,top,ink,0);
  panel(2.2,5.37,0,top,ink,0);
  panel(right,w,0,top,ink,0);
  box(2.2,5.37,-.93,-.005,floor,top,shade);
  for(const [a,b,name] of [[left,2.2,'OUT'],[5.37,right,'IN']]){
    ledge(a,b,2.27,top,ink,.07);
    for(const x of [a,b])ledge(x-.022,x+.022,0,top,brass,.085);
    ledge(a,b,2.27,2.32,brass,.09);
    if(!light)write(face,name,(a+b)/2-.19,2.49,.146,enamel,{width:.38,gap:.028,depth:.085,inlay:true});
  }

  // The two small ticket windows under the canopy. Keep the shaded
  // opening and two slip trays recessed behind the front of each sill.
  for(const x of [.02,4.2]) {
    box(x,x+1.12,0,.74,0,1.04,blue);
    box(x-.025,x+1.145,0,.84,1.04,1.085,brass);
    box(x-.03,x+1.15,0,.82,2.01,2.145,enamel);
    box(x+.04,x+1.08,.07,.13,1.085,2.01,'#252731');
    for(const dx of [.01,1.065]){
      box(x+dx,x+dx+.044,.13,.748,1.085,2.01,trim);
      box(x+dx,x+dx+.044,.74,.77,.04,2.01,brass);
    }
    ledge(x+.08,x+1.04,.18,.88,'#ebcecd',.755);
    for(const y of [1.75,1.835,1.92])box(x+.055,x+1.065,.68,.735,y,y+.044,metal);
    box(x+.12,x+.41,.38,.66,1.085,1.155,'#bb855a');
    box(x+.145,x+.38,.41,.63,1.155,1.182,enamel);
    box(x+.61,x+.96,.49,.74,1.085,1.102,ink);
    if(light) continue;
    for(const dx of [.61,.935])box(x+dx,x+dx+.025,.49,.74,1.102,1.129,metal);
    for(let i=0;i<3;i++)box(x+.16+i*.069,x+.165+i*.069,.42,.62,1.182,1.186,trim);
    write(face,'25¢',x+.225,.405,.25,blue,{width:.67,gap:.047,depth:.77,inlay:true,glyphs:priceGlyphs});
  }

  // An illustrative service row behind a continuous visitor barrier.
  // Both case lights are opaque. There are no patients or accessible beds.
  const n=7, pitch=(right-left-.12)/n;
  for(let i=0;i<n;i++){
    const x=left+.06+(i+.5)*pitch;
    for(const dx of [-.208,.18])for(const z of [-4.02,-3.65])
      box(x+dx,x+dx+.028,z,z+.029,floor,.69,metal);
    box(x-.23,x+.23,-4.05,-3.59,.67,.93,metal);
    box(x-.208,x+.208,-4.03,-3.61,.93,1.51,'#9daead');
    for(const dx of [-.226,-.013,.20])box(x+dx,x+dx+.026,-3.65,-3.59,.93,1.51,ink);
    box(x-.24,x+.24,-4.07,-3.57,1.5,1.55,enamel);
    box(x-.137,x+.137,-4.01,-3.68,1.55,1.69,trim);
    box(x-.032,x+.032,-4.04,-3.97,1.68,top,enamel);
    if(!light){
      box(x-.12,x+.12,-4.054,-3.635,1.69,1.712,metal);
      for(const side of [-1,1]){
        const end=x+side*.21;
        box(end-.012,end+.012,-4.034,-4.007,1.09,1.502,ink);
        box(end-.014,end+.014,-4.034,-3.645,1.09,1.12,ink);
      }
      box(x-.21,x+.21,-3.618,-3.589,.932,.954,ink);
      box(x-.032,x+.032,-3.605,-3.555,1.163,1.212,metal);
      box(x-.089,x+.089,-3.591,-3.577,.793,.867,enamel);
      box(x-.206,x+.206,-3.64,-3.613,.36,.38,metal);
      // The photograph shows a slender cylinder beside each unit.
      const rim=(i,r)=>xy(x-.279+r*Math.cos(i*Math.PI/5),-3.45+r*Math.sin(i*Math.PI/5));
      for(let j=0;j<10;j++){
        strip(rim(j+1,.072),rim(j,.072),datum+floor,datum+.827,blue);
        strip(rim(j+1,.072),rim(j,.072),datum+.827,datum+.89,metal,rim(j,.023),rim(j+1,.023));
      }
      box(x-.296,x-.261,-3.47,-3.43,.89,.956,brass);
      box(x-.328,x-.23,-3.46,-3.44,.95,.97,metal);
      // A curved line connects the cylinder fitting to the cabinet.
      const tube=t=>[x-.279+.134*t-.075*Math.sin(t*Math.PI),-3.45-.17*t,.937+.113*t+.09*Math.sin(t*Math.PI)];
      for(let k=0;k<10;k++){
        const [u,v,y]=tube(k/10),[a,b,h]=tube((k+1)/10);
        for(const sign of [-1,1]){
          const p=xy(u-.009*sign,v),q=xy(u+.009*sign,v);
          strip(p,q,datum+y,datum+h,metal,xy(a+.009*sign,b),xy(a-.009*sign,b));
        }
      }
    }
  }
  box(left,right,-4.117,-4.06,.585,.65,enamel);
  for(const y of [.39,.742,1.094])box(left,right,barrier-.035,barrier,y,y+.031,rail);
  for(let i=0;i<=4;i++){
    const x=left+.033+(right-left-.066)*i/4;
    box(x-.021,x+.021,barrier-.075,barrier-.034,floor,1.126,trim);
  }

  // Map and picking keep both original polygons. Replace the diagonal
  // wall and shared seam with actual open paths, booth edges and rail.
  const [a,b,c,d]=portal.pts;
  walkEdges(portal,[c,d,a,xy(0,.84),xy(left,.84),xy(left,barrier),
    xy(right,barrier),xy(right,0),b],
    [xy(2.2,.1),xy(4.18,.1),xy(4.18,.84),xy(5.37,.84),xy(5.37,-.93),
      xy(2.2,-.93),xy(2.2,.1)]);
  walkEdges(wing,wing.pts);
}
