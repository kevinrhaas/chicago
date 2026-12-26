import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

// The Paris concession on sheet 3 was drawn "from plans". Keep the
// group outlines. Its scenic fronts appear in the 1933 photographs and
// the Official View Book, leaf 35. See PARIS.md for the placement limits.
const chalk='#fff4d9', slate='#515563', navy='#203447', shadow='#2e2b31';
const brass='#b7924e', glass='#39474b';
const fronts=['#e8c088','#ddc6ab','#c39978','#e4dac7','#d3b88f','#d39b84'];
const paint=['#256155','#953835','#34475c','#6c4037','#4b6467','#84413c'];

export function drawParis(record,datum,bottom,api) {
  const {light,strip,slab,vertex}=api;
  const frame=facadeFrame(datum,api);
  const word=signWriter(datum,api);
  const painted=signWriter(datum,{vertex,light:true});
  const at=y=>datum+y;
  // Blunt the acute joins on the large cut-out capitals and on the inked N.
  const glyphs={
    A:[[[.05,.02],[.41,.918],[.49,.918],[.85,.02]],[[.19,.388],[.71,.388]]],
    N:[[[.095,0],[.095,.908],[.164,.908],[.74,.092],[.805,.092],[.805,1]]],
    X:[[[.08,.02],[.82,.98]],[[.08,.98],[.82,.02]]],
  };

  function band(pts,y,high,tint,top=pts) {
    pts.forEach((a,i)=>{
      const j=(i+1)%pts.length;
      strip(a,pts[j],at(y),at(high),tint,top[j],top[i]);
    });
  }

  // Cut a shallow display or doorway back into a solid scenic front.
  // Close both reveals, the sill and the underside of the lintel.
  function recess({xy},a,b,lo,hi,depth,trim,back) {
    const l=xy(a), r=xy(b), p=xy(a,-depth), q=xy(b,-depth);
    strip(l,p,at(lo),at(hi),trim);
    strip(q,r,at(lo),at(hi),trim);
    strip(p,q,at(lo),at(hi),back);
    slab([l,r,q,p],at(lo),trim);
    for(const v of [l,p,q,l,q,r]) vertex(v,at(hi),trim);
    return frame(p,q);
  }

  // Kaufmann & Fabry's entry view. Dark hull, two white decks between
  // billboard wings, white-banded funnels and open letters against the sky.
  function liner(face,h) {
    const {w,xy,ledge,panel}=face;
    const mid=w*.5, left=mid-5.9, right=mid+5.9;
    const blue='#475973', paper='#fffbee';
    ledge(0,w,h,6.45,blue,.09);
    ledge(0,w,6.45,6.59,paper,.17);
    strip(xy(w),xy(0),at(h),at(6.59),blue);
    for (const x of [0,right]) {
      panel(x,x+left,0,h,blue,0);
      // The second line begins beneath the second M, on both
      // shoulders. Use the exposed letter edges to set the spaces.
      const type={glyphs,gap:.083,radius:.081,depth:.118};
      word(face,'MEET ME',x+.235,4.055,.724,paper,{...type,width:4.146,space:.38});
      word(face,'IN PARIS',x+2.93,3.204,.722,paper,{...type,width:left-3.096,space:.244});
      for (let j=0;j<4;j++) {
        const p=x+.52+j*1.61;
        panel(p,p+1.27,.61,2.56,paper,.074);
        panel(p+.06,p+1.21,.67,2.3,paint[j],.09);
        if (!light) {
          panel(p+.18,p+1.03,1.02,2.17,j%2 ? '#d18a54':'#adb7bc',.108);
          panel(p+.18,p+1.03,.77,.85,chalk,.108);
          if (x===right && j===1) {
            painted(face,'NICOLAS',p+.131,2.34,.133,shadow,{width:1.008,gap:.026,depth:.111});
            panel(p+.48,p+.79,1.09,1.78,shadow,.117);
            panel(p+.58,p+.69,1.78,2.08,shadow,.117);
            panel(p+.49,p+.78,1.22,1.54,chalk,.128);
          } else {
            const u=p+.53;
            vertex(xy(u-.37,.117),at(1.02),navy);
            vertex(xy(u+.49,.117),at(1.02),navy);
            vertex(xy(u+(j%2 ? -.25:.25),.117),at(1.94),navy);
            panel(p+.26,p+.96,1.05,1.14,chalk,.126);
          }
        }
      }
    }
    for (const [a,b] of [[left,mid-1.7],[mid+1.7,right]]) panel(a,b,0,2.72,navy,0);
    panel(mid-1.7,mid+1.7,2.5,2.72,navy,0);
    // The gangway leads to a small reception room (guide p. 217).
    // Terminate its shaded recess with glazed doors inside the solid.
    const entry=recess(face,mid-1.7,mid+1.7,.045,2.5,.86,shadow,navy);
    for(const x of [0,.64,1.7,2.76]) {
      const end=x===0 ? .64:Math.min(3.4,x+1.06);
      entry.panel(x+.064,end-.064,.58,2.03,glass,.022);
      if(!light) entry.ledge(x+.06,end-.06,.14,.46,blue,.049);
    }
    for(const x of [.64,1.7,2.76]) entry.ledge(x-.031,x+.031,.045,2.5,paper,.085);
    for(const x of [1.55,1.85]) entry.ledge(x-.022,x+.022,.91,1.25,brass,.13);
    entry.ledge(0,3.4,2.12,2.18,paper,.082);
    ledge(mid-1.7,mid+1.7,0,.045,slate,2.55);
    ledge(left,right,2.72,6.42,paper,.1);
    ledge(left,right,4.31,4.45,paper,.46);
    for (let j=0;j<=3;j++) {
      const x=left+j*(right-left)/3;
      ledge(x-.07,x+.07,2.72,4.34,paper,.41);
    }
    for (let j=0;j<10;j++) {
      const p=left+(j+.5)*1.18;
      panel(p-.17,p+.17,5.22,6.01,navy,.125);
      if (j!==3 && j!==6) panel(p-.19,p+.19,3.18,3.92,navy,.125);
      // The entrance print shows two rows of portholes flanking the gangway.
      if (Math.abs(p-mid)<2.1) continue;
      for(const y of [.82,2.1]) {
        const count=light ? 12 : 16;   // T-4572: was 8 and 14
        const ring=(r,z)=>Array.from({length:count},(_,i)=>{
          const a=i*2*Math.PI/count;
          return [xy(p+r*Math.cos(a),z),at(y+r*Math.sin(a))];
        });
        const rim=ring(.172,0), pane=ring(.125,.052);
        rim.forEach((a,i)=>{
          const k=(i+1)%count;
          for (const v of [a,rim[k],pane[i],pane[i],rim[k],pane[k]]) vertex(...v,chalk);
          vertex(...pane[i],glass); vertex(...pane[k],glass);
          vertex(xy(p,.024),at(y),glass);
        });
      }
    }
    if (!light) {
      for (const y of [4.64,4.91]) ledge(left,right,y,y+.043,slate,.39);
      for (let i=0;i<=8;i++) {
        const p=left+i*1.475;
        ledge(p-.019,p+.019,4.45,4.95,slate,.38);
      }
    }
    for (const x of [mid-1.9,mid+1.9]) ledge(x-.09,x+.09,0,2.54,paper,.42);
    ledge(mid-2.2,mid+2.2,2.5,2.65,paper,1.2);
    // Three light boat forms between the deck and the name.
    for (const x of [mid-3.94,mid,mid+3.94]) {
      const boat=r=>[xy(x-r,.63),xy(x+r,.63),xy(x+r,-.06),xy(x-r,-.06)];
      const [a,b,c,d]=boat(1.38);
      for (const p of [a,d,c,a,c,b]) vertex(p,at(6.56),paper);
      band(boat(1.38),6.56,6.95,'#dfdbca',boat(1.81));
      band(boat(1.81),6.95,7.17,paper,boat(1.67));
      slab(boat(1.67),at(7.17),paper);
    }
    ledge(mid-4.2,mid+4.2,7.17,7.23,navy,.085);
    word(face,'PARIS',mid-3.45,7.24,1.31,shadow,{glyphs,width:6.9,gap:.236,radius:.092,depth:.222});
    // A short gangway with open handrails. The traced hall remains solid.
    for (const x of [mid-1.39,mid+1.39]) {
      const rail=frame(xy(x,2.55),xy(x));
      rail.ledge(0,2.55,.82,.92,paper,.09);
      rail.ledge(0,2.55,.38,.43,paper,.072);
      for (let i=0;i<4;i++) rail.ledge(i*.81,i*.81+.09,0,.83,paper,.09);
    }
    // Splayed pennants on the frame to the left of the gangway.
    for (const x of [mid-4.71,mid-2.58]) {
      const rack=frame(xy(x-.8,2.29),xy(x+.8,2.29));
      rack.ledge(.74,.86,0,3.08,paper,.13);
      rack.ledge(0,1.6,2.62,2.75,paper,.16);
      for (const direction of [-1,0,1]) {
        const y=direction ? 3.94:4.3;
        const base=xy(x,2.3), head=xy(x+direction*.76,2.3);
        strip(base,xy(x+.036,2.3),at(2.71),at(y),paper,xy(x+direction*.76+.036,2.3),head);
        const p=xy(x+direction*.55,2.32), q=xy(x+direction*.76,2.32);
        const tip=xy(x+direction*.73-.44,2.52);
        const tint=direction<0 ? '#bd4134':direction ? navy:paper;
        if (api.flags) {
          const foot=xy(x+direction*.76*(1-.46/(y-2.71)),2.3);
          api.flags.fly(head,at(y),.5,.46,tint,{foot,tip:.04});
          continue;
        }
        vertex(p,at(y-.46),tint); vertex(q,at(y),tint); vertex(tip,at(y-.43),tint);
        vertex(tip,at(y-.43),tint); vertex(q,at(y),tint); vertex(p,at(y-.46),tint);
      }
    }
    for (const x of [mid-7.54,mid+7.54]) {
      // The chimneys are hollow scenery above the one-story building.
      const n=light ? 14:24;
      const oval=r=>Array.from({length:n},(_,i)=>{
        const a=i*2*Math.PI/n;
        return xy(x+2.18*r*Math.cos(a),-1.91-1.53*r*Math.sin(a));
      });
      const pts=oval(1);
      band(pts,h,7.21,navy);
      band(pts,7.21,7.73,chalk);
      band(pts,7.73,9.34,navy);
      band(pts,9.34,9.5,chalk);
      band(pts,9.5,9.5,chalk,oval(.94));
      band(oval(.94).reverse(),8.2,9.5,shadow);
      slab(pts,at(8.2),shadow);
    }
  }

  function awning(face,a,b,tint,cafeRow) {
    const {xy}=face;
    const n=light ? 11 : 2*Math.floor((b-a)/.51)+1;
    for (let k=0;k<n;k++) {
      const x=a+k*(b-a)/n, y=a+(k+1)*(b-a)/n;
      const col=k%2 ? chalk:tint;
      const p=xy(x,1.26), q=xy(y,1.26), s=xy(x), t=xy(y);
      strip(p,q,at(2.49),at(2.98),col,t,s);
      strip(q,p,at(2.49),at(2.98),col,s,t);
      // The dark hem is visible from both sides of the canopy.
      strip(p,q,at(2.294),at(2.49),col);
      strip(q,p,at(2.294),at(2.49),col);
      if (!light) {
        const hem=(u,v)=>[xy(x+(y-x)*u,1.26),at(v)];
        for(let i=0;i<4;i++){
          const h=t=>2.294-.048*Math.sin(t*Math.PI/4);
          for(const v of [hem(.5,2.294),hem(i/4,h(i)),hem((i+1)/4,h(i+1))])vertex(...v,col);
        }
      }
    }
    // In the night view the stripes continue down the triangular ends.
    // Keep a clear head height under the side curtains and their rails.
    if (cafeRow) for(const x of [a,b]) {
      const side=frame(xy(x,1.26),xy(x));
      const n=light ? 5:7;
      for(let i=0;i<n;i++) {
        const low=i/n, high=(i+1)/n;
        const p=side.xy(1.26*low), q=side.xy(1.26*high);
        const top=at(2.49+.49*low), end=at(2.49+.49*high);
        const color=i%2 ? chalk:tint;
        const triangle=(a,b,c)=>{
          for(const v of [a,b,c,c,b,a]) vertex(...v,color);
        };
        triangle([p,at(2.49)],[q,at(2.49)],[q,end]);
        if(i) triangle([p,at(2.49)],[q,end],[p,top]);
      }
      side.ledge(.02,1.26,2.459,2.49,'#4c5657',.032);
      strip(side.xy(1.26),side.xy(.02),at(2.459),at(2.49),'#4c5657');
    }
  }

  // The café photograph shows bottles on the service counter and smaller
  // groups on the round tables. Necks and paper labels read at eye level.
  function bottle({xy},x,z,y,tint) {
    const section=r=>Array.from({length:6},(_,j)=>{
      const a=j*Math.PI/3;
      return xy(x+r*Math.cos(a),z-r*Math.sin(a));
    });
    const body=section(.041), neck=section(.016);
    band(body,y,y+.06,tint);
    band(body,y+.06,y+.153,chalk);
    band(body,y+.153,y+.202,tint);
    band(body,y+.202,y+.243,tint,neck);
    band(neck,y+.243,y+.31,tint);
    slab(neck,at(y+.31),brass);
  }

  // The four café streets face the courts. The carved-out openings stop
  // well short of the opposite façade, even on the narrow central block.
  function cafe(face,a,b,head,i,trim,wall,door) {
    const {panel,ledge}=face;
    const l=i%2 ? door+1.46:a+.32, r=i%2 ? b-.32:door-.24;
    const tall=i%3===0, sill=tall ? .63:.98;
    panel(a,a+.12,0,head,wall,0);
    panel(b-.12,b,0,head,wall,0);
    panel(a+.12,b-.12,2.6,head,trim,0);
    const [first,second]=i%2 ? [[door,door+1.22],[l,r]]:[[l,r],[door,door+1.22]];
    panel(a+.12,first[0],0,2.6,trim,0);
    panel(first[1],second[0],0,2.6,trim,0);
    panel(second[1],b-.12,0,2.6,trim,0);

    const leaf=recess(face,door,door+1.22,.06,2.6,.285,shadow,trim);
    ledge(door,door+1.22,0,.06,slate,.18);
    for(const x of [door-.074,door+1.22]) ledge(x,x+.074,0,2.6,chalk,.07);
    leaf.panel(.095,1.125,.63,2.07,glass,.016);
    leaf.panel(.095,1.125,2.18,2.51,glass,.016);
    leaf.ledge(.18,.218,.92,1.24,brass,.108);
    if(!light) {
      leaf.ledge(.59,.63,.63,2.07,trim,.051);
      leaf.ledge(.095,1.125,.15,.51,shadow,.028);
      leaf.ledge(.13,1.09,.185,.475,trim,.046);
    }

    const width=r-l;
    panel(l,r,0,sill,trim,0);
    ledge(l-.06,r+.06,sill-.084,sill,chalk,.224);
    const room=recess(face,l,r,sill,2.6,.64,paint[3],i%2 ? glass:'#456271');
    room.ledge(0,width,1.56,1.615,paint[3],.23);
    for(const x of [l-.06,r]) ledge(x,x+.06,sill,2.6,trim,.108);
    const panes=Math.ceil(width/1.18);
    for(let k=1;k<panes;k++) {
      const x=width*k/panes;
      room.ledge(x-.034,x+.034,sill,2.6,shadow,.078);
      if(!light) {
        ledge(l+x-.025,l+x+.025,2.15,2.6,chalk,.062);
        if(tall) ledge(l+x-.025,l+x+.025,sill,2.095,trim,.062);
      }
    }
    ledge(l,r,2.095,2.15,trim,.09);
    if(light) return;
    for(let k=0;k<panes;k++) {
      const x=l+width*k/panes, y=l+width*(k+1)/panes;
      ledge(x+.042,y-.042,.1,sill-.14,shadow,.025);
      ledge(x+.081,y-.081,.14,sill-.18,trim,.046);
    }
    for(let k=0;k<5;k++) {
      const x=l+width*(i%2 ? .25:.75)+(k-2)*.117;
      bottle(face,x,-.18,sill,(i+k)%3 ? '#23453c':'#6c3824');
    }
    // Faceted wall lantern beside the door, under the striped canopy.
    const x=i%2 ? door-.215:door+1.435;
    ledge(x-.036,x+.036,1.87,1.935,brass,.206);
    const ring=r=>Array.from({length:6},(_,k)=>{
      const a=k*Math.PI/3;
      return face.xy(x+r*Math.cos(a),.166-r*Math.sin(a));
    });
    const base=ring(.065), rim=ring(.112);
    band(base,1.935,2.146,'#f9e1a9',rim);
    band(rim,2.146,2.21,brass,base);
    slab(base,at(2.21),brass);
  }

  // Shop bays and painted upper stories. The guide and night photograph
  // show shutters, divided windows, gables and striped café awnings.
  function shop(face,a,b,h,i,label,gable,cafeRow) {
    const {xy,panel,ledge}=face;
    const w=b-a, mid=(a+b)/2;
    const wall=fronts[i%6], trim=paint[(i*5+2)%6];
    const upper=h>4, head=upper ? 3.02:Math.min(h-.14,3.24);
    const door=i%2 ? a+.46:b-1.68;
    if(cafeRow) {
      panel(a,b,head,h,wall,0);
      cafe(face,a,b,head,i,trim,wall,door);
    } else {
      panel(a,b,0,h,wall,.016);
      panel(a+.12,b-.12,0,head,trim,.03);
      panel(a+.28,b-.28,.45,2.6,i%3 ? '#566666':'#916853',.047);
      panel(door,door+1.22,0,2.6,shadow,.064);
      panel(door+.09,door+1.13,.6,2.11,'#343e46',.08);
      for (const x of [door,door+1.17]) panel(x,x+.05,0,2.61,chalk,.093);
    }
    if (!light && !cafeRow) {
      const count=Math.round(w/1.13);
      for (let j=1;j<count;j++) {
        const x=a+w*j/count;
        if (x<door-.11 || x>door+1.33) panel(x,x+.072,.46,2.6,trim,.068);
      }
      panel(a+.27,b-.27,2.12,2.21,trim,.11);
      ledge(a+.14,door,.37,.47,trim,.144);
      ledge(door+1.22,b-.14,.37,.47,trim,.144);
    }
    if (label) {
      const size=Math.min(.29,(w-.7)/(label.length*1.07));
      const width=(label.length*1.07-.18)*size;
      ledge(a+.14,b-.14,2.605,head-.026,trim,.096);
      painted(face,label,mid-width/2,2.68,size,chalk,{glyphs,width,gap:.167*size,depth:.108});
    } else if (i%4!==1) awning(face,a+.15,b-.15,trim,cafeRow);

    if (light) panel(a,b,head,head+.12,chalk,.086);
    else ledge(a,b,head,head+.12,chalk,.19);
    if (!upper) return;
    const top=h-.23;
    const row=(lo,hi)=>{
      const n=Math.max(1,Math.floor(w/2.46)), r=Math.min(.51,(hi-lo)*.4);
      for (let j=0;j<n;j++) {
        const x=a+(j+.5)*w/n;
        panel(x-r,x+r,lo,hi,cafeRow ? glass:navy,.041);
        panel(x-.028,x+.028,lo,hi,chalk,.059);
        panel(x-r,x+r,hi-.35*(hi-lo),hi-.35*(hi-lo)+.041,chalk,.059);
        if (!light) {
          panel(x-r*1.78,x-r-.04,lo,hi,trim,.05);
          panel(x+r+.04,x+r*1.78,lo,hi,trim,.05);
          if(cafeRow) {
            ledge(x-r-.08,x+r+.08,lo-.06,lo,chalk,.152);
            if(hi-lo>1) panel(x-r,x+r,lo+.34,lo+.381,chalk,.059);
          } else panel(x-r-.08,x+r+.08,lo-.06,lo,chalk,.089);
        }
      }
    };
    if (h>6) {
      row(3.53,4.77);
      row(5.24,6.29);
    } else row(3.28,top);
    panel(a,b,h-.14,h,slate,.052);
    if (!gable) return;
    // Narrow scenic gable, with a pair of slate slopes behind it.
    const rise=Math.min(1.79,w*.32);
    const p=xy(a,.12), q=xy(b,.12), r=xy(mid,.12);
    vertex(p,at(h),wall); vertex(q,at(h),wall); vertex(r,at(h+rise),wall);
    const rearA=xy(a,-1.1), rearB=xy(b,-1.1), rear=xy(mid,-1.1);
    vertex(rearB,at(h),slate); vertex(rearA,at(h),slate); vertex(rear,at(h+rise),slate);
    strip(rearA,p,at(h),at(h+rise),slate,r,rear);
    strip(q,rearB,at(h),at(h+rise),slate,rear,r);
    panel(mid-.22,mid+.22,h+.1,h+.57*rise,navy,.132);
  }

  // T-4624. The three long outer walls: along the walk north of the concession, toward the
  // drive at the north-west and toward the lagoon. No picture shows them from outside. The
  // View Book plate (leaf 35) and the night photograph give the houses their steep slate
  // roofs, gables, stacks, shutters and timber framing. The same scenic houses are turned
  // outward here, shut up and without canopies, signs or tables, with the kitchens' and
  // shops' service doors at the ground (LIBERTIES).
  function backs(face,h,i) {
    const {w,xy,panel,ledge}=face, tall=h>4;
    const n=Math.max(1,Math.round(w/6.2)), widths=Array.from({length:n},(_,k)=>1+.17*Math.sin(2.4*k+i));
    const total=widths.reduce((a,b)=>a+b,0), timber='#5b4433', rear='#8d7c64';
    const tri=(p,q,r,color)=>{ for(const [v,y] of [p,q,r]) vertex(v,at(y),color); };
    function shutters(x,r,lo,hi,trim) {
      panel(x-r*2.02,x-r,lo-.03,hi+.03,trim,.05);
      panel(x+r,x+r*2.02,lo-.03,hi+.03,trim,.05);
      panel(x-r,x+r,lo,hi,glass,.036);
      panel(x-.03,x+.03,lo,hi,chalk,.052);
      panel(x-r,x+r,hi-.35*(hi-lo),hi-.35*(hi-lo)+.045,chalk,.052);
      ledge(x-r-.07,x+r+.07,lo-.09,lo,chalk,.12);
      if(!light) for(const s of [-1,1]) for(let y=lo+.12;y<hi-.05;y+=.17) {
        const m=x+s*r*1.51;
        panel(m-r*.38,m+r*.38,y,y+.028,shadow,.056);
      }
    }
    let a=0;
    for(let k=0;k<n;k++) {
      const b=k===n-1?w:a+w*widths[k]/total, m=(a+b)/2, u=b-a;
      const wall=fronts[(k*5+i)%6], trim=paint[(k*2+i)%6], framed=k%3===1, gable=k%3===(i?0:2);
      panel(a,b,0,h,wall,.014);
      panel(a,b,0,.58,'#a3947d',.03);
      ledge(a,b,h-.16,h,timber,.2,shadow);
      for(const x of [a,b-.16]) panel(x,x+.16,.58,h-.16,framed?timber:chalk,.034);
      // Ground floor: a service door to one side, one shut window beside it.
      const left=k%2, door=left?a+.55:b-1.75, win=left?b-1.55:a+1.55;
      panel(door-.1,door+1.3,0,2.36,timber,.04);
      panel(door,door+1.2,.1,2.26,trim,.052);
      ledge(door-.14,door+1.34,0,.1,'#a3947d',.42);
      if(!light) {
        panel(door+.58,door+.62,.1,2.26,shadow,.06);
        for(const [x,X] of [[.1,.5],[.7,1.1]]) panel(door+x,door+X,.3,1.02,shadow,.058);
        panel(door+.68,door+.72,1.08,1.24,brass,.07);
      }
      ledge(door-.2,door+1.4,2.42,2.5,timber,.5,shadow);
      shutters(win,.42,1.12,2.32,paint[(k+2*i+3)%6]);
      if(tall) {
        ledge(a,b,3.02,3.16,framed?timber:chalk,.1);
        const count=u>6?3:2;
        for(let j=0;j<count;j++) shutters(a+(j+.5)*u/count,.4,3.8,5.35,trim);
      }
      if(framed) {
        // Exposed framing: a sill, posts beside the openings and two raking struts.
        const lo=tall?3.16:2.62, hi=h-.16;
        if(!tall) panel(a,b,2.54,2.66,timber,.034);
        const struts=tall?[[a+.16,a+1.0],[b-.16,b-1.0]]:[[a+.2,a+.95],[m-.4,m+.35],[b-.2,b-.95]];
        for(const [p,q] of struts) {
          const s=q>p?.13:-.13;
          const v=[xy(p,.036),xy(p+s,.036),xy(q+s,.036),xy(q,.036)];
          if(s>0) strip(v[0],v[1],at(lo),at(hi),timber,v[2],v[3]);
          else strip(v[1],v[0],at(lo),at(hi),timber,v[3],v[2]);
        }
      }
      // Roofline: a steep slate slope, or a gable end with a loft window.
      if(gable) {
        const rise=Math.min(2.1,u*.34), p=xy(a,.05), q=xy(b,.05), r=xy(m,.05);
        const P=xy(a,-1.3), Q=xy(b,-1.3), R=xy(m,-1.3);
        tri([p,h],[q,h],[r,h+rise],wall); tri([Q,h],[P,h],[R,h+rise],rear);
        strip(P,p,at(h),at(h+rise),slate,r,R); strip(q,Q,at(h),at(h+rise),slate,R,r);
        panel(m-.3,m+.3,h+.24,h+.95,navy,.07);
        panel(m-.03,m+.03,h+.24,h+.95,chalk,.082);
        ledge(m-.36,m+.36,h+.17,h+.24,chalk,.1);
      } else {
        const rise=1.18+.22*((k*7+i)%3), d=-.95, p=xy(a,.16), q=xy(b,.16), P=xy(a,d), Q=xy(b,d);
        strip(p,q,at(h),at(h+rise),slate,Q,P);
        strip(Q,P,at(h),at(h+rise),rear);
        tri([P,h],[p,h],[P,h+rise],wall); tri([q,h],[Q,h],[Q,h+rise],wall);
        const x=k%2?a+.75:b-1.45, stack=frame(xy(x,-.62),xy(x+.72,-.62));
        const e=[stack.xy(0),stack.xy(.72),stack.xy(.72,-.5),stack.xy(0,-.5)], cap=h+rise+.85;
        e.forEach((v,j)=>strip(v,e[(j+1)%4],at(h+.3),at(cap),'#9a5b45'));
        slab(e,at(cap),shadow);
        if(!light) for(const t of [.2,.52]) stack.ledge(t-.09,t+.09,cap,cap+.3,'#b9724f',-.16);
      }
      a=b;
    }
  }

  // On the inner street a pale Dubonnet sheet occupies the broad
  // return of a gable. Its exact corner and the ink colors are inferred.
  function posterWall(f) {
    const {panel,ledge,xy,w}=f,m=w*.49;
    const paper='#f2dbad', ink='#2d2330',wine='#813630';
    ledge(m-1.22,m+1.22,1.31,5.864,slate,.069);
    panel(m-1.188,m+1.188,1.354,5.82,paper,.084);
    const patch=(color,z,...pts)=>{
      for(let i=2;i<pts.length;i++) {
        const [a,b,c]=[pts[0],pts[i-1],pts[i]];
        const flip=(b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0]);
        for(const [x,h] of flip?[a,c,b]:[a,b,c])vertex(xy(m+x,z),at(h),color);
      }
    };
    // Seat and legs, bent arm with raised glass, dark coat and hat.
    panel(m-.17,m+.58,2.744,2.853,ink,.094);
    for(const x of [-.095,.494])panel(m+x,m+x+.068,2.07,3.64,ink,.095);
    patch(wine,.098,[-.65,2.07],[-.38,2.97],[.46,3.29],[.46,2.77],[-.29,2.63],[-.42,2.07]);
    patch(ink,.102,[-.12,3.09],[-.16,4.56],[.54,4.36],[.65,3.06]);
    patch(wine,.104,[.44,4.38],[.85,4.25],[.85,3.62],[.45,3.73]);
    patch(ink,.106,[-.04,4.14],[-.76,3.87],[-.72,4.11],[.03,4.48]);
    patch(ink,.108,[-.76,3.87],[-.82,4.82],[-.7,4.82],[-.53,4.04]);
    panel(m-.779,m-.751,4.79,5.04,wine,.107);
    patch(wine,.108,[-.872,5.21],[-.65,5.21],[-.765,4.99]);
    patch(ink,.108,[-.21,4.97],[.26,5.24],[.37,4.83],[.21,4.36],[-.026,4.39],[-.09,4.71]);
    patch(ink,.111,[-.33,5.076],[.49,5.104],[.35,5.466],[.02,5.54]);
    panel(m-.35,m+.51,5.04,5.13,ink,.115);
    painted(f,'DUBONNET',m-1.07,1.728,.294,ink,{glyphs,width:2.14,gap:.031,depth:.112,radius:.108});
    // The small copy below the name is indistinct in the print.
    for(const y of [1.47,1.542])panel(m-.58,m+.58,y,y+.022,wine,.118);
  }

  // The night café photograph in PARIS.md shows octagonal parasols,
  // narrow stripes around both the crown and skirt, and a scalloped
  // valance. The colours and the arrangement of the glasses are inferred.
  function terrace(face,x,setting) {
    const {xy}=face, iron='#313938', outset=2.05;
    const ring=(offset,out,r,n=8)=>Array.from({length:n},(_,i)=>{
      const a=2*Math.PI*i/n;
      return xy(x+offset+r*Math.cos(a),out-r*Math.sin(a));
    });
    const post=ring(0,outset,.023);
    band(post,.76,2.455,iron);
    slab(post,at(2.455),brass);
    const edge=ring(0,outset,.87);
    let rim=edge, y=2.13;
    function stripe(r,h,color) {
      const top=ring(0,outset,r);
      band(rim,y,h,color,top);
      rim=top;
      y=h;
    }
    // The cap, crown band and outer band follow one continuous canvas.
    if (!light) stripe(.846,2.157,navy);
    stripe(.795,2.214,paint[1]);
    if (!light) stripe(.772,2.23,navy);
    stripe(.702,2.277,chalk);
    if (!light) stripe(.676,2.293,navy);
    stripe(.596,2.342,paint[1]);
    if (!light) stripe(.574,2.352,chalk);
    stripe(.215,2.427,paint[1]);
    if (!light) stripe(.161,2.438,navy);
    stripe(.098,2.443,chalk);
    stripe(.023,2.452,paint[1]);
    // Underside follows the two changes in slope. Keep the hems
    // double-sided so they also read from a seated visitor's height.
    const inner=ring(0,outset,.596).reverse();
    band(edge.slice().reverse(),2.13,2.336,shadow,inner);
    band(inner,2.336,2.447,shadow,rim.slice().reverse());
    const hem=light ? [2.058,1.971,2.058] :
      [2.058,1.978,1.987,1.966,1.984,1.966,1.987,1.978,2.058];
    edge.forEach((p,i)=>{
      const q=edge[(i+1)%8];
      let a=p;
      for(let j=1;j<hem.length;j++) {
        const b=p.map((v,k)=>v+(q[k]-v)*j/(hem.length-1));
        const hemPanel=[[a,hem[j-1]],[b,hem[j]],[b,2.13],[a,hem[j-1]],[b,2.13],[a,2.13]];
        for(const [pt,h] of hemPanel) vertex(pt,at(h),paint[1]);
        for(const [pt,h] of hemPanel.reverse()) vertex(pt,at(h),shadow);
        a=b;
      }
    });

    const top=ring(0,outset,.39,light ? 8:16);
    slab(top,at(.76),'#6d4b34');
    band(top,.704,.76,iron);
    if(!light) band(top,.696,.704,brass);
    if(!light) band(ring(0,outset,.05,16),.696,.696,shadow,top);
    const foot=ring(0,outset,.21);
    band(foot,0,.05,iron);
    band(foot,.05,.16,iron,ring(0,outset,.05));
    band(ring(0,outset,.05),.16,.704,iron);
    // The print includes both a single bottle and groups of bottles
    // beside the glasses. Keep them off the parasol pole and the rim.
    bottle(face,x+.115,outset+.043,.76,'#23453c');
    if(setting===1) {
      bottle(face,x-.089,outset+.124,.76,'#6c3824');
      bottle(face,x+.021,outset+.158,.76,'#23453c');
    }
    for (const side of [-1,1]) {
      const z=outset+(setting===2 && side<0 ? .087:-.079);
      const glassRing=r=>ring(side*.207,z,r,light ? 5:8);
      const lip=glassRing(.036);
      band(glassRing(.028),.76,.879,'#86adbc',lip);
      if(!light) {
        band(lip,.879,.884,'#d5ded0');
        band(lip.slice().reverse(),.858,.884,glass);
      }
      slab(lip,at(light ? .879:.858),glass);

      // Folding iron chairs have crossed legs and a narrow curved
      // backrest. The rear legs hinge at the seat's leading edge.
      const seat=ring(side*.58,outset,.203);
      slab(seat,at(.451),paint[3]);
      band(seat,.408,.451,iron);
      for (const q of [-1,1]) {
        const rail=(r,h)=>ring(side*r,outset+q*h,.016,4);
        band(rail(.74,.102),0,.411,iron,rail(.443,.102));
        band(rail(.42,.132),0,.411,iron,rail(.716,.132));
        band(rail(.716,.132),.411,.789,iron,rail(.748,.156));
      }
      // Three segments wrap behind the sitter. Both sides of the
      // chair are visible from the opposite café rows.
      const back=[-.175,-.089,.089,.175].map(u=>xy(x+side*(.79-1.4*u*u),outset+u));
      for(let j=1;j<back.length;j++) {
        const a=back[j-1],b=back[j];
        strip(a,b,at(.727),at(.826),paint[3]);
        strip(b,a,at(.727),at(.826),paint[3]);
        if(!light) {
          strip(a,b,at(.826),at(.841),iron);
          strip(b,a,at(.826),at(.841),iron);
        }
      }
    }
  }

  // Three long, rectangular traces can carry a continuous slate roof.
  // Pull the eaves down from their mapped ridge height.
  function pitched(pts,h,i) {
    const eave=h-(i===4 ? .81:1.04);
    const mid=(p,q)=>p.map((v,j)=>(v+q[j])*.5);
    const end=mid(pts[1],pts[2]), start=mid(pts[3],pts[0]);
    strip(pts[1],pts[0],at(eave),at(h),slate,start,end);
    strip(pts[3],pts[2],at(eave),at(h),slate,end,start);
    for (const j of [0,2]) {
      vertex(pts[j],at(eave),fronts[i%6]);
      vertex(pts[(j+3)%4],at(eave),fronts[i%6]);
      vertex(j===0 ? start:end,at(h),fronts[i%6]);
    }
    return eave;
  }

  function kiosk(pts,h) {
    const center=pts.reduce(([x,y],p)=>[x+p[0]/pts.length,y+p[1]/pts.length],[0,0]);
    const scale=t=>pts.map(p=>p.map((v,j)=>center[j]+(v-center[j])*t));
    const wall=scale(.81), ridge=scale(.25);
    band(wall,bottom-datum,.93,paint[1]);
    band(wall,.93,2.5,shadow);
    band(wall,2.5,2.73,chalk);
    pts.forEach((p,i)=>{
      const j=(i+1)%pts.length;
      const tint=i%3===0 ? '#dbad48':i%3===1 ? paint[1]:chalk;
      const {w,panel}=frame(wall[i],wall[j]);
      panel(0,.11,0,2.56,chalk,.026);
      panel(.19,w-.11,.11,.8,paint[3],.025);
      strip(p,pts[j],at(2.36),at(2.64),tint);
      strip(p,pts[j],at(2.64),at(3.94),tint,ridge[j],ridge[i]);
      vertex(ridge[i],at(3.94),tint); vertex(ridge[j],at(3.94),tint);
      vertex(center,at(h),tint);
    });
  }

  // Indices follow the Sanborn traces, including their mixed winding.
  // The named cafés are attested, their distribution here is inferred.
  const labels=new Map([['2/6','CAFE DE LA PAIX'],['4/0','LA ROTONDE'],
    ['4/2','LE SELECT'],['9/0','DU DOME']]);
  for (const [i,{pts,height_m:h}] of record.parts.entries()) {
    if (i===5) { kiosk(pts,h); continue; }
    const next=j=>pts[(j+1)%pts.length];
    const ccw=pts.reduce((v,p,j)=>v+p[0]*next(j)[1]-p[1]*next(j)[0],0)>0;
    const roof=i===4 || i===7 || i===9;
    const eave=roof ? pitched(pts,h,i):h;
    if (!roof) slab(pts,at(h),slate);
    pts.forEach((p,j)=>{
      const a=ccw ? p:next(j), b=ccw ? next(j):p;
      const face=frame(a,b), w=face.w;
      const label=labels.get(i+'/'+j), ship=i===3 && j===3;
      strip(a,b,bottom,ship || label ? datum:at(eave),fronts[i%6]);
      if (ship) return liner(face,h);
      if ((i===0 && j===5) || (i===8 && j===2) || (i===2 && j===0)) return backs(face,h,i);
      if (w<3.7) return;
      if(i===2 && j===5)return posterWall(face);
      const count=Math.max(1,Math.round(w/6.3));
      for (let k=0;k<count;k++) {
        const gable=!roof && (i+2*j+k)%3===0 && i!==2;
        shop(face,k*w/count,(k+1)*w/count,eave,i+2*j+k,k===1 ? label:null,gable,!!label);
        if (label && k!==1) terrace(face,(k+.5)*w/count,(i+j+k)%3);
      }
    });
  }
}
