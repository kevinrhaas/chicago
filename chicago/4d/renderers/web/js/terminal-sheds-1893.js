// SPDX-License-Identifier: GPL-3.0-or-later
// The Official Directory, pp. 204–5, distinguishes 26 terminating tracks
// under 13 umbrella sheds from nine passing tracks in the 35-line fan.
import { sculpture } from './basin-mesh.js';

// One-based left member of each pair. Maximise the narrowest platform
// over its full length, leaving the tightest gaps to the passing tracks.
const pairs=[1,4,6,9,11,13,15,18,21,24,27,30,33];
const sides=[-1,1], length=500*.3048;
const iron='#484740', cream='#f2e6cf', slate='#697473', timber='#866249';

export function terminalSheds(rail,{path,pt,span,footprint,footprints,decks,ground,light}){
  const tracks=rail.lines.filter(l=>/^terminal_\d+$/.test(l.id)).map(l=>path(l.points));
  const g=sculpture(),measures=[];
  const supports=footprints.filter(f=>f.id.startsWith('rail:intramural-post:'))
    .map(({pts:[a,,b]})=>[(a[0]+b[0])/2,(a[1]+b[1])/2]);
  for(const first of pairs) {
    const left=tracks[first-1],right=tracks[first];
    const base=ground(left.at(0).e,left.at(0).n);
    const centre=s=>{
      const a=left.at(s),b=right.at(s);
      return [(a.e+b.e)/2,(a.n+b.n)/2];
    };
    // Extend through the stop blocks to meet the long face of the perron.
    const zero=centre(0),ten=centre(10);
    const points=[zero.map((v,i)=>v-.376*(ten[i]-v)),zero];
    for(let j=5;j<=length+5;j+=5)points.push(centre(j));
    const line=path(points);
    const section=s=>(x,h)=>pt(line.at(s),x,base+h);
    const bays=20;
    const gap=s=>{
      const a=left.at(Math.max(0,s-3.6)),b=right.at(Math.max(0,s-3.6));
      return Math.min(1.67,Math.max(.46,Math.hypot(a.e-b.e,a.n-b.n)/2-1.71));
    };
    const rect=(a,b,w)=>[a(-w,0),a(w,0),b(w,0),b(-w,0)];
    const id='rail:terminal-platform:'+first;
    const floor=base+.295;
    const edge=sign=>Array.from({length:bays+1},(_,j)=>{
      const s=j*length/bays,[e,,z]=section(s)(sign*gap(s),0);
      return [e,-z];
    });
    decks.push({id,pts:[...edge(1),...edge(-1).reverse()],y:floor});
    measures.push({first,start:section(0)(0,0),end:section(length)(0,0)});
    for(let j=0;j<=bays;j++){
      const s=j*length/bays,t=(j+1)*length/bays;
      const a=section(s),b=section(t);
      const p=line.at(s),yaw=Math.atan2(-p.z,p.x);
      const w=gap(s),v=gap(t);
      // The perron carries the first crossbeam. A bent of the
      // Intramural can support a crossing bay directly.
      if(j && !supports.some(([e,n])=>Math.hypot(e-p.e,n-p.n)<.85)){
        g.box(a(0,2.66),[.22,5.03,.22],iron,yaw);
        g.box(a(0,.48),[.46,.54,.46],timber,yaw);
        footprint('umbrella-post',rect(section(s-.23),section(Math.min(length,s+.23)),.23),base+5.2);
      }
      g.box(a(0,4.93),[4.73,.19,.19],iron,yaw);
      for(const dir of sides) {
        if(j)g.rod(a(0,3.51),a(dir*1.73,4.88),.082,.082,iron,4,false);
        if(j===bays)continue;
        const e=dir*2.38;
        g.quad(a(0,5.08),a(e,5.46),b(e,5.46),b(0,5.08),slate);
        span(g,a,b,e-.064,e+.064,5.26,5.48,cream);
        const u=dir*w,q=dir*v;
        g.quad(a(u,.295),b(q,.295),b(q,-.02),a(u,-.02),'#93846e');
        if(!light) {
          g.quad(a(u,.30),b(q,.30),b(q*.81,.30),a(u*.81,.30),cream);
          g.rod(a(e,5.46),a(0,5.08),.035,.035,'#a3aaa0',4,false);
        }
      }
      if(j===bays)continue;
      g.quad(a(-w,.295),a(w,.295),b(v,.295),b(-v,.295),j%2?'#bba88c':'#b5a289');
      span(g,a,b,-.12,.12,4.84,5.12,iron);
    }
    // The shed abuts the perron. The platforms have a low step, with
    // a barrier only across the end of each terminating rail.
    const last=section(length);
    g.quad(last(-gap(length),0),last(gap(length),0),last(gap(length),.295),last(-gap(length),.295),timber);
    for(const track of [left,right]) {
      const a=track.at(.45),yaw=Math.atan2(-a.z,a.x);
      g.box(pt(a,0,base+1.01),[2.15,.31,.32],timber,yaw);
      for(const dir of sides) {
        g.rod(pt(track.at(1.86),dir*.75,base+.25),pt(a,dir*.75,base+.94),.112,.112,iron,4);
        g.box(pt(a,dir*.75,base+.57),[.14,.76,.14],iron,yaw);
      }
      footprint('stop-block',rect(x=>pt(track.at(.28),x,0),x=>pt(track.at(1.85),x,0),1.07),base+1.15);
    }
  }
  return {geometry:g.geometry(),measures};
}
