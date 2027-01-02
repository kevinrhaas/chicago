// SPDX-License-Identifier: GPL-3.0-or-later
// Painted Midway capitals, drawn directly in the fair's existing geometry.
// The baseline is y, the horizontal center is x. Pass the local face helper
// (color, bottom left, bottom right, top right, top left) of the facade.
// Roman uses strong upright strokes and fine crossbars as on the Wah Mee
// fascia. Block has square feet. The small sans letters have neither.
export function lettering(face,text,x,y,z,width,height,color,style='sans') {
  const roman=style==='roman', block=style==='block', serif=roman||block;
  const thick=block?2.28:roman?2.12:1.82, thin=roman ? .86 : 1.72;
  const widths={I:serif?5.3:2.6,M:11,W:12,'Æ':13,'1':5,' ':3.72,'.':2,',':2,'•':2.3,'-':5,'’':2.2};
  const size=c=>widths[c]??8.64;
  const gap=serif ? 1.13 : 1.51;
  const scale=width/([...text].reduce((sum,c)=>sum+size(c)+gap,0)-gap);
  let left=x-width/2;
  const p=(u,v)=>[left+scale*u,y+height*v/10,z];
  function rect(l,r,b,t) { face(color,p(l,b),p(r,b),p(r,t),p(l,t)); }
  function diagonal(l,r,b,t,w) {
    face(color,p(l,b),p(l+w,b),p(r+w,t),p(r,t));
  }
  function bar(l,r,b) { rect(l,r,b,b+thin); }
  const cap=block?1.51:.74;
  function stem(u,b=0,t=10,feet=serif,w=thick) {
    rect(u,u+w,b,t);
    if(feet) {
      rect(u-1.1,u+w+1.1,b,b+cap);
      rect(u-1.1,u+w+1.1,t-cap,t);
    }
  }
  // Ellipse bands can make a full counter, a half bowl or the open C.
  function arc(cx,cy,rx,ry,a,b,dx=thick,dy=thin) {
    const n=Math.ceil((b-a)*6);
    const at=(i,d)=>{
      const t=Math.PI*(a+(b-a)*i/n);
      return p(cx+(rx-d*dx)*Math.cos(t),cy+(ry-d*dy)*Math.sin(t));
    };
    for(let i=0;i<n;i++) face(color,at(i,0),at(i+1,0),at(i+1,1),at(i,1));
  }
  for (const c of text) {
    const w=size(c),m=w/2,l=serif?1.05:0,r=w-l-thick;
    const bowl=(b,t)=>{
      const a=serif ? .62 : 0;
      rect(a,m,b,b+thin);
      rect(a,m,t-thin,t);
      arc(m,(t+b)/2,m,(t-b)/2,-.5,.5);
    };
    switch(c) {
      case 'A':
      case 'Æ': {
        const joint=c==='A'?m:6.1;
        diagonal(.34,joint-(roman ? .52 : 1.12),0,10,roman?1.1:1.81);
        if(c==='A') diagonal(w-thick-.34,joint-.44,0,10,thick);
        else {
          stem(5.75); bar(6,w,0); bar(6,w,10-thin); bar(6,w-1,4.48);
        }
        bar(2,c==='A'?w-2:6.55,2.97);
        if(serif) { rect(0,3.22,0,cap); rect(w-4,w,0,cap); }
        break;
      }
      case 'B': case 'P': case 'R':
        stem(l); bowl(4.36,10);
        if(c==='B') bowl(0,5.53);
        if(c==='R') {
          diagonal(w-thick-.24,m-.83,0,5.15,thick);
          if(serif) rect(w-2.17,w,0,cap);
        }
        break;
      case 'C': case 'G': case '¢':
        if(block && c==='C') {
          // The cropped, square bowl of the Cairo wall capital.
          const outer=[[w,6.86],[w,10],[6.74,9.78],[1.58,9.78],[0,8.41],[0,1.49],[1.46,0],[7.02,0],[w,1.36],[w,2.99]];
          const inner=[[6.47,6.86],[6.47,7.19],[5.81,7.86],[2.82,7.86],[2.12,7.21],[2.12,2.61],[2.84,1.97],[5.8,1.97],[6.46,2.43],[6.46,3.83]];
          for(let i=1;i<outer.length;i++)
            face(color,p(...outer[i-1]),p(...outer[i]),p(...inner[i]),p(...inner[i-1]));
          break;
        }
        arc(m,5,m,5,.217,1.79);
        if(serif) rect(w-1.55,w-.71,7.2,9.95);
        if(c==='G') { bar(m+.1,w,4.04); rect(w-thick,w,1.26,4.27); }
        if(c==='¢') diagonal(m-1,m,-.7,10.7,.94);
        break;
      case 'D': stem(l); bowl(0,10); break;
      case 'E': case 'F':
        stem(l); bar(l,w,10-thin); bar(l,w-1,4.48);
        if(c==='E') bar(l,w,0);
        if(serif) {
          rect(w-.94,w,7.62,10); rect(w-1.43,w-.68,3.76,6.23);
          if(c==='E') rect(w-.94,w,0,2.36);
        }
        break;
      case 'H': stem(l); stem(r); bar(l,w-l,4.4); break;
      case 'I': stem(m-thick/2); break;
      case 'J':
        stem(r,3.79,10,false);
        arc(m,3.8,m-l,3.8,1,2);
        if(serif) rect(r-1.2,w,10-cap,10);
        break;
      case 'K':
        stem(l); diagonal(l,w-2,3.55,10,thin); diagonal(w-thick-1,l+.87,0,5.56,thick+.39);
        if(serif) { rect(w-3.1,w,10-cap,10); rect(w-3.5,w,0,cap); }
        break;
      case 'L':
        stem(l); bar(l,w,0);
        if(serif) rect(w-1,w,0,2.58);
        break;
      case 'M':
        stem(l,0,10,serif,thin); stem(r);
        diagonal(m-1.2,l,1.81,10,thick);
        diagonal(m-.55,w-l-thin,1.81,10,thin);
        break;
      case 'N':
        stem(l,0,10,serif,thin); stem(w-l-thin,0,10,serif,thin);
        diagonal(w-l-thick,l,0,10,thick);
        break;
      case 'O': case 'Q': case '0':
        arc(m,5,m,5,0,2);
        if(c==='Q') diagonal(w-1.61,m-.4,-.64,3.86,1.59);
        break;
      case 'S':
        arc(m,7.03,m,2.97,.06,1.5,1.94,1.94);
        arc(m,2.97,m,2.97,-.94,.5,1.94,1.94);
        break;
      case 'T':
        stem(m-thick/2); bar(0,w,10-thin);
        if(serif) { rect(0,.91,7.62,10); rect(w-.91,w,7.62,10); }
        break;
      case 'U':
        arc(m,3.62,m,3.62,1,2);
        stem(0,3.51,10,false); stem(w-thick,3.51,10,false);
        break;
      case 'V': case 'W':
        for(let i=0;i<w-1;i+=c==='V'?w:m) {
          const span=c==='V'?w:m;
          diagonal(i+span/2-.94,i,0,10,thick);
          diagonal(i+span/2-.36,i+span-thin,0,10,thin);
        }
        if(serif) { rect(0,3.34,10-cap,10); rect(w-3.1,w,10-cap,10); }
        break;
      case 'X': case 'Y':
        diagonal(c==='X'?w-thick-.27:m-thick/2,.29,c==='X'?0:4.01,10,thick);
        diagonal(c==='X' ? .29 : m-.46,w-.29-thin,c==='X'?0:4.01,10,thin);
        if(c==='Y') stem(m-thick/2,0,4.15,false);
        if(serif) {
          rect(0,3.25,10-cap,10); rect(w-3.25,w,10-cap,10);
          if(c==='X') { rect(0,3.25,0,cap); rect(w-3.25,w,0,cap); }
          else rect(m-2,m+2,0,cap);
        }
        break;
      case 'Z': bar(0,w,0); bar(0,w,10-thin); diagonal(0,w-thick-.61,0,10,thick+.61); break;
      case '1':
        stem(m-thick/2,0,10,false); bar(0,m,7.7); bar(0,w,0); break;
      case '2':
        arc(m,6.88,m,3.12,-.19,1);
        diagonal(0,w-2.97,0,5.57,2.66); bar(0,w,0); break;
      case '3':
        arc(m,7.16,m,2.84,-.5,.94);
        arc(m,2.84,m,2.84,-.94,.5);
        rect(m-1,m+.58,4.27,5.73); break;
      case '4':
        diagonal(0,4.9,3.1,10,1.69); bar(0,w,2.52); stem(5.01,0,10,false); break;
      case '5':
        bar(0,w,10-thin); stem(0,4.48,10,false);
        arc(m,3.25,m,3.25,-.94,.74); break;
      case '6':
        arc(m,3.32,m,3.32,0,2);
        arc(m,5.67,m,4.33,.15,1); stem(0,3.28,5.76,false); break;
      case '7':
        bar(0,w,10-thin); diagonal(1,w-thick,0,10-thin,thick); break;
      case '8':
        arc(m,7.42,m-.34,2.58,0,2);
        arc(m,2.72,m,2.72,0,2); break;
      case '9':
        arc(m,6.68,m,3.32,0,2);
        arc(m,4.33,m,4.33,-.85,0); stem(w-thick,4.24,6.72,false); break;
      case '&':
        arc(3.31,7.31,2.78,2.69,-.49,1.47,1.51,1.41);
        arc(3.23,3.03,3.23,3.03,.48,1.73,1.62,1.53);
        diagonal(w-2.1,2.16,0,5.92,2.04); diagonal(4.01,7,1.07,5.48,1.53);
        break;
      case '’': diagonal(.06,.59,6.94,10,1.5); break;
      case '.': rect(0,2,0,1.9); break;
      case ',': rect(0,1.9,0,1.9); diagonal(-.4,.9,-1.9,0,1); break;
      case '•': rect(0,2.3,4,6.32); break;
      case '-': bar(0,5,4.43); break;
      case ' ': break;
      default: throw new Error('Unrecorded sign character '+c);
    }
    left+=scale*(w+gap);
  }
}
