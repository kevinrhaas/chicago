// SPDX-License-Identifier: GPL-3.0-or-later
// T-4505. The dark, single sagging lines across the lawns in Official
// Views 38 and 94. Draw each line as a tube, so it also reads end-on.
export function lawnCord1893(length) {
  return ({quad,light})=>{
    const stain='#4e4031', iron='#353734', line='#695437';
    const half=length/2, radius=.031;
    for(const x of [-half,0,half]) {
      const ring=(y,r)=>[[x-r,y,r],[x+r,y,r],[x+r,y,-r],[x-r,y,-r]];
      let last=ring(0,radius);
      for(const [y,r,tint] of [[.45,radius,stain],[.49,radius+.005,iron],
          [.524,radius,stain],[.54,.016,iron]]) {
        const next=ring(y,r);
        for(let i=0;i<4;i++) {
          const j=(i+1)%4;
          quad(last[i],last[j],next[j],next[i],tint);
        }
        last=next;
      }
      quad(...last,iron);
    }
    const cuts=light?5:10;
    for(const start of [-half,0]){
      let last;
      for(let i=0;i<=cuts;i++){
        const t=i/cuts, x=start+half*t, y=.47-.72*t*(1-t);
        const next=[[x,y+.013,0],[x,y,.013],[x,y-.013,0],[x,y,-.013]];
        if(last) for(let j=0;j<4;j++){
          const k=(j+1)%4;
          quad(last[j],last[k],next[k],next[j],line);
        }
        last=next;
      }
    }
  };
}
