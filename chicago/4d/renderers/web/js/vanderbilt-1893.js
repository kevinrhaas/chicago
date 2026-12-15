// SPDX-License-Identifier: GPL-3.0-or-later
// Outdoor Vanderbilt display, south of the Transportation Annex.
// Werner, Famous Railroad Types, p. 133. Official Directory, p. 782.
import { sculpture } from './basin-mesh.js';
import { flagPanels } from './roof-cloth-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const white='#f7efdd', cream='#e6d6ba', stone='#c7b797', glass='#3d484c';
const iron='#27262a', copper='#965e33', oak='#674331', rim='#b5a382', brass='#e0b667';
const sides=[-1,1];

export function vanderbilt(line,lift,{pt,roadbed,footprint,ground,light}){
  const g=sculpture(),p=line.at(0);
  const grade=ground(p.e,p.n),yaw=Math.atan2(p.x,p.z),rail=lift+.1318;
  // x runs east along the exhibit siding. The arch faces the open court
  // on the south. The passenger department flanks the open central bay.
  const at=(x,y,z)=>pt(line.at(x),z,grade+y);
  const box=(x,y,z,w,h,d,c)=>g.box(at(x,y,z),[w,h,d],c,yaw);
  const rod=(a,b,r,c,s=light?5:9,R=r)=>g.rod(at(...a),at(...b),r,R,c,s,false);
  const solid=(label,l,r,a,b,h)=>footprint('vanderbilt-'+label,
    [[l,a],[l,b],[r,b],[r,a]].map(([x,z])=>at(x,0,z)),grade+h);
  const arch=60,depth=9.1,post=4.28;
  for(const dir of sides){
    const x=arch+dir*9.1;
    box(x,3.1,depth,8.25,6.25,6.38,cream);
    box(x,.34,depth,8.53,.73,6.52,stone);
    box(x,1.91,depth,8.39,.2,6.57,white);
    box(x,5.08,depth,8.43,.21,6.6,white);
    box(x,6.31,depth,8.51,.59,6.65,white);
    box(x,6.71,depth,8.87,.26,6.99,stone);
    box(x,6.96,depth,9,.26,7.08,white);
    for(const v of sides){
      box(x+v*1.87,3.48,depth+3.21,1.83,2.67,.13,glass);
      box(x+dir*4.14,3.48,depth+v*1.23,.09,2.67,1.21,glass);
      box(x+v*1.87,3.48,depth+3.31,.09,2.67,.11,rim);
      box(x+v*1.87,4.19,depth+3.31,1.83,.09,.11,rim);
    }
    for(const dx of [-3.51,0,3.51]){
      box(x+dx,3.51,depth+3.27,.48,3,.19,white);
      box(x+dx,4.86,depth+3.34,.67,.31,.27,stone);
    }
    if(!light) for(let i=-7;i<=7;i++)
      box(x+i*.56,6.47,depth+3.44,.21,.24,.28,cream);
    const u=arch+dir*post;
    box(u,2.56,depth,2.16,5.29,7.52,cream);
    box(u,.54,depth,2.3,1.13,7.75,stone);
    box(u,5.05,depth,2.46,.37,7.93,white);
    for(const dx of [-.68,.68])box(u+dx,2.99,depth+3.84,.24,3.76,.22,white);
    solid('wing',Math.min(arch+dir*3.2,arch+dir*13.24),Math.max(arch+dir*3.2,arch+dir*13.24),
      depth-3.38,depth+3.38,7.1);
  }
  const radial=(i,r,z)=>at(arch+Math.cos(Math.PI*i/24)*r,5.16+Math.sin(Math.PI*i/24)*r,depth+z);
  for(let i=0;i<24;i++){
    g.quad(radial(i,3.2,-3.75),radial(i,3.2,3.75),radial(i+1,3.2,3.75),radial(i+1,3.2,-3.75),stone);
    for(const dir of sides){
      const ring=(r,z)=>radial(i,r,z*dir), next=(r,z)=>radial(i+1,r,z*dir);
      const cap=j=>at(arch+3.2*Math.cos(Math.PI*j/24),10.46,depth+3.75*dir);
      g.quad(ring(3.2,3.75),next(3.2,3.75),cap(i+1),cap(i),cream);
      for(const r of [3.23,3.62,4.04]) {
        const z=3.84+(r-3.2)*.12;
        g.quad(ring(r,z),next(r,z),next(r+.16,z),ring(r+.16,z),white);
        g.quad(ring(r,z),next(r,z),next(r,3.75),ring(r,3.75),stone);
      }
    }
  }
  for(const dir of sides){
    const x=arch+dir*5.36;
    g.quad(at(x,5.16,depth-3.75),at(x,5.16,depth+3.75),at(x,10.46,depth+3.75),at(x,10.46,depth-3.75),cream);
    for(const side of sides) {
      const z=depth+side*3.75,u=arch+3.2*dir;
      g.quad(at(x,5.16,z),at(u,5.16,z),at(u,10.46,z),at(x,10.46,z),cream);
      box(x-dir*.28,7.79,z+side*.08,.25,5.22,.21,white);
      if(!light) {
        const pos=arch+dir*3.91;
        g.oval(at(pos,8.99,z+side*.07),[.63,.63,.115],stone,12,6,[0,yaw,0]);
        g.oval(at(pos,8.99,z+side*.153),[.46,.46,.124],white,12,6,[0,yaw,0]);
      }
    }
  }
  box(arch,10.52,depth,10.92,.22,7.82,stone);
  box(arch,10.87,depth,11.11,.56,7.98,white);
  box(arch,11.32,depth,11.71,.35,8.59,white);
  if(!light)for(let i=-9;i<=9;i++)box(arch+i*.59,11.05,depth+4.11,.32,.26,.39,stone);

  // A tented roof with gathered valances behind the smaller train.
  const canopy=x=>at(x,5.68,0);
  for(let i=0;i<=6;i++){
    const x=.72+i*3.95;
    for(const v of sides){
      const z=v*2.16;
      box(x,2.49,z,.112,5.02,.112,oak);
      if(i===6)continue;
      const e=x+3.95;
      rod([x,4.04,z],[x+.63,4.94,z],.05,oak);
      g.quad(canopy(x),canopy(e),at(e,4.96,z),at(x,4.96,z),white);
      for(let j=0;j<6;j++) {
        const q=j/6,r=(j+1)/6;
        const y=t=>4.87-.26*Math.sin(t*Math.PI);
        g.quad(at(x+q*3.95,4.96,z),at(x+r*3.95,4.96,z),
          at(x+r*3.95,y(r),z),at(x+q*3.95,y(q),z),j%2?cream:white);
      }
    }
  }

  function wheels(x,z,r,spokes,simple=false) {
    const h=rail+r;
    const radial=(v,a,size)=>[x+size*Math.cos(a),h+size*Math.sin(a),z+v*.752];
    rod([x,h,z-.9],[x,h,z+.9],r*.161,iron);
    for(const sign of sides) {
      const count=light?12:20;
      for(let j=0;j<count;j++){
        const a=j*2*Math.PI/count,b=(j+1)*2*Math.PI/count;
        const p=radial(sign,a,r),q=radial(sign,b,r);
        const out=([u,y,w])=>at(u,y,w+sign*.07);
        g.quad(at(...p),at(...q),out(q),out(p),rim);
        g.quad(out(p),out(q),out(radial(sign,b,r*.86)),out(radial(sign,a,r*.86)),iron);
      }
      for(let j=0;j<(light?6:spokes);j++) {
        const a=j*2*Math.PI/(light?6:spokes);
        rod([x,h,z+sign*.774],radial(sign,a,r*.91),simple ? .036 : .061,iron,4);
      }
    }
  }

  // Parked express locomotive and tender ahead of the existing coaches.
  box(6.39,rail+1.23,0,10.82,.39,2.24,iron);
  for(const x of [2.08,3.51,12.61,13.64,15.76,16.79])wheels(x,0,.455,10);
  for(const x of [5.94,8.34])wheels(x,0,1.074,16);
  for(const v of sides) {
    rod([5.54,rail+.74,v*.902],[7.94,rail+.74,v*.902],.066,rim);
    rod([3.96,rail+.94,v*.934],[5.54,rail+.74,v*.934],.069,rim);
    box(4.09,rail+1.11,v*.94,1.17,.48,.53,iron);
    box(6.35,rail+2,v*1.15,7.77,.112,.31,iron);
  }
  rod([1.89,rail+2.46,0],[9.99,rail+2.46,0],.875,iron,light?9:16,.993);
  g.oval(at(1.87,rail+2.46,0),[.124,.88,.88],iron,12,6,[0,yaw,0]);
  for(const x of [2.09,3.89,6.04,8.34]){
    const r=.895+.116*(x-1.89)/8.1;
    rod([x,rail+2.46,0],[x+.064,rail+2.46,0],r,brass,light?9:16);
  }
  for(const x of [4.67,7.43])g.lathe(at(x,rail,0),[[3.13,.36],[3.72,.36],[3.84,.21],[3.88,0]],iron,10);
  g.lathe(at(2.75,rail,0),[[3,.26],[4.02,.28],[4.17,.38],[4.35,.38]],iron,11);
  box(1.98,rail+3.53,0,.47,.42,.43,brass);
  box(10.53,rail+2.61,0,2.43,2.56,2.79,oak);
  for(const sign of sides) for(const x of [10.05,11.02])
    box(x,rail+3.07,sign*1.403,.77,1.08,.055,glass);
  box(10.53,rail+3.99,0,2.87,.22,3.02,iron);
  for(let j=-6;j<=6;j++)rod([1.74,rail+.99,j*.2],[.16+Math.abs(j)*.14,rail+.13,j*.23],.045,iron,4);
  box(14.72,rail+1.78,0,5.39,1.94,2.61,iron);
  box(14.72,rail+2.8,0,5.33,.13,2.65,brass);
  box(13.82,rail+3.05,0,2.61,.58,2.46,iron);
  solid('express',.12,17.45,-1.49,1.49,4.63);

  // The smaller DeWitt Clinton display occupies a separate short track.
  const historic=4.63;
  const seat=s=>(x,h)=>at(s,lift+h,x);
  roadbed(seat(13),seat(31),historic,historic,13,31);
  for(const x of [14.69,17.19,19.07,20.48,22.37,24.66,26.58,28.87])wheels(x,historic,.598,12,true);
  box(16,rail+.87,historic,4.28,.22,1.57,iron);
  rod([14.24,rail+1.37,historic],[17.65,rail+1.37,historic],.49,iron,11);
  g.oval(at(14.21,rail+1.37,historic),[.14,.49,.49],iron,9,5,[0,yaw,0]);
  g.lathe(at(14.67,rail,historic),[[1.75,.123],[3.32,.15],[3.46,.24],[3.64,.24]],iron,10);
  g.lathe(at(17.27,rail,historic),[[1.61,.32],[2.22,.32],[2.36,.26],[2.49,0]],copper,10);
  box(19.76,rail+1.25,historic,2.37,.89,1.62,oak);
  for(const x of [23.52,27.73]) {
    box(x,rail+.86,historic,4.08,.24,1.56,iron);
    box(x,rail+1.48,historic,2.54,1.19,1.64,oak);
    box(x,rail+2.22,historic,2.83,.91,1.71,glass);
    box(x,rail+2.75,historic,3.08,.21,1.95,iron);
    for(const v of sides) {
      box(x,rail+2.81,historic+v*.87,3.21,.08,.091,brass);
      for(const u of [-1.33,-.44,.44,1.33])
        box(x+u,rail+2.21,historic+v*.862,.071,1.08,.092,copper);
    }
  }
  for(const z of [6.14,2.99]){
    for(let x=13;x<=31;x+=3) {
      box(x,.47,z,.065,.95,.065,iron);
      if(x<31)rod([x,.85,z],[x+3,.85,z],.023,rim,4);
    }
  }
  solid('clinton',12.96,31.04,2.94,6.19,3.97);

  // Low roped lawn between the display and the approach in Werner.
  const lawn=(i,h)=>[39+6.35*Math.cos(i*Math.PI/8),h,9.1+1.89*Math.sin(i*Math.PI/8)];
  const border=[];
  for(let i=0;i<16;i++){
    g.tri(at(39,.083,9.1),at(...lawn(i,.083)),at(...lawn(i+1,.083)),'#7a814a');
    rod(lawn(i,0),lawn(i,.56),.034,iron,4);
    rod(lawn(i,.52),lawn(i+1,.52),.018,rim,4);
    border.push(at(...lawn(i,0)));
  }
  footprint('vanderbilt-border',border,grade+.56);

  const cloth=[];
  function face(c,...points) {
    const index=g.quad(...points.map(p=>p.xyz),c);
    for(const [i,p] of points.entries())cloth[index+i]=p.wind;
  }
  for(const k of [-1,0,1]) {
    const x=arch+4*k,h=k?14.8:17.1;
    box(x,(11.35+h)/2,depth,.089,h-11.35,.089,white);
    const [e,,z]=at(x,0,depth);
    const flag=k?{colors:['#e9dfc7','#926951'],tip:.44}:{colors:['#9a3836',white],bands:13,canton:'#263454',stars:true};
    flagPanels(face,[e,z],[e-4.2,z],grade+h,k ? .84 : 2.1,light,{...flag,reverse:false});
  }
  return tagFairCloth(g.geometry(),cloth);
}
