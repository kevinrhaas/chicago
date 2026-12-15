// SPDX-License-Identifier: GPL-3.0-or-later
// The canal arcade follows Official Views 18. Plates 46 and 53 show
// light open webs and raised approaches at the Café and Fisheries.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const ivory=0xf2e9d6, staff=0xe7d8bf, stone=0xb4a68f, iron=0x524b41, trim=0xfff8e3;

export function fairCrossings(links,ground,confidence,detail) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.81
  });
  confidence?.patch(material);
  return links.map(spec=>crossing(spec,ground,material,detail==='light'));
}

function crossing(spec,ground,material,light) {
  const [[e,n],[x,y]]=spec.axis;
  const length=Math.hypot(x-e,y-n), de=(x-e)/length, dn=(y-n)/length;
  // +X along the path, +Z to the right. The floor samples the same
  // straight chords as the rendered surface, including both aprons.
  const at=(u,v=0)=>[e+de*u+dn*v,n+dn*u-de*v];
  const half=spec.width_m/2, court=spec.style==='arcade';
  const apron=spec.apron_m, reach=length-2*apron;
  const start=ground(e,n)+.08, finish=ground(x,y)+.08;
  const rise=Math.min(court?1.85:1.55,.043*length);
  const count=24;
  const rows=Array.from({length:count+1},(_,i)=>{
    const t=i/count;
    return start+(finish-start)*t+4*rise*t*(1-t);
  });
  function paving(u) {
    const t=THREE.MathUtils.clamp(count*u/length,0,count);
    const i=Math.min(count-1,Math.floor(t));
    return rows[i]+(rows[i+1]-rows[i])*(t-i);
  }
  const quad=(a,b,l=0,r=length)=>[at(l,a),at(l,b),at(r,b),at(r,a)];
  const deck={id:spec.id,kind:'bridge',pts:quad(-half,half),y:paving(length/2),
    heightAt:(east,north)=>paving((east-e)*de+(north-n)*dn)};
  const g=sculpture(),rails=[],decks=[deck];
  // Sheared strips for the floor, soffits and coping. The vertical posts
  // share their stop elevations with these strips, even at a grade change.
  function band(a,b,z,r,lowA,lowB,hiA,hiB,color,ends=false) {
    const A=[a,lowA,z+r], B=[b,lowB,z+r], C=[b,hiB,z+r], D=[a,hiA,z+r];
    const E=[a,lowA,z-r], F=[b,lowB,z-r], G=[b,hiB,z-r], H=[a,hiA,z-r];
    g.quad(A,B,C,D,color);
    g.quad(F,E,H,G,color);
    g.quad(D,C,G,H,color);
    g.quad(E,F,B,A,color);
    if (ends) {g.quad(E,A,D,H,color);g.quad(B,F,G,C,color);}
  }
  for(let i=0;i<count;i++) {
    const a=i*length/count,b=(i+1)*length/count;
    const p=rows[i],q=rows[i+1];
    band(a,b,0,half,p-.29,q-.29,p,q,i%2?0xe2d3bc:0xe6d8c2,i===0||i===count-1);
    if (!light) {
      for (const side of [-1,1]) {
        band(a,b,side*half,.08,p-.31,q-.31,p-.045,q-.045,ivory);
        band(a,b,side*(half-.43),.26,p+.001,q+.001,p+.012,q+.012,stone);
      }
    }
  }
  // The broad Court channels have a large middle opening flanked by
  // smaller arches. Open lattice girders span the garden waterways.
  const ratios=court?[0,.27,.73,1]:reach>80?[0,1/3,2/3,1]:[0,1];
  const piers=ratios.map(t=>apron+t*reach);
  for (let i=0;i<piers.length;i++) {
    const u=piers[i], end=i===0||i===piers.length-1;
    const foot=end?(i===0?0:length):u-.75;
    const head=end?(i===0?u:length):u+.75;
    const top=paving(u)-.32;
    band(foot,head,0,half-.06,-1.5,-1.5,paving(foot)-.28,paving(head)-.28,stone,true);
    if(!end) {
      g.box([u,top-.17,0],[1.82,.31,spec.width_m+.28],ivory);
      for(const side of [-1,1]) g.box([u,top/2-.22,side*half],[1.15,top+.34,.48],staff);
    }
    if(i===0) continue;
    const from=piers[i-1], span=u-from;
    const sections=court?12:Math.max(12,Math.ceil(span/(light?3:1.7)));
    for(let j=0;j<sections;j++) {
      const a=from+j*span/sections,b=from+(j+1)*span/sections;
      const soffit=x=>paving(x)-.67-(court?1.18:.69)*(2*(x-from)/span-1)**2;
      if(court) {
        band(a,b,0,half-.085,soffit(a),soffit(b),paving(a)-.28,paving(b)-.28,j%2?staff:0xdecdb4);
        if(!light) for(const side of [-1,1]) {
          const A=soffit(a),B=soffit(b);
          band(a,b,side*(half-.07),.09,A-.045,B-.045,A+.20,B+.20,ivory);
        }
      } else for(const side of [-1,1]) {
        const z=side*(half-.12),A=soffit(a),B=soffit(b);
        band(a,b,z,.09,A-.11,B-.11,A+.075,B+.075,ivory);
        g.rod([a,A,z],[b,paving(b)-.24,z],.072,.072,staff,4,false);
        if(!light) g.rod([b,B,z],[a,paving(a)-.24,z],.068,.068,ivory,4,false);
      }
    }
  }

  // Four paths meet their abutment from the side. Run a flight of steps
  // down to the bank at each, leaving its full width clear of the lamp.
  const stair=spec.stair;
  const inset=Math.max(1,apron-3.5), rail=half-.22;
  for (const side of [-1,1]) {
    const z=side*rail;
    let start=inset,stop=length-inset;
    if (stair?.side===side) {
      const {range_m:[lo,hi],run_m:run,steps}=stair;
      const far=stair.end==='to';
      const a=far?length-hi:lo,b=far?length-lo:hi;
      if (far) stop=a-.4;
      else start=b+.4;
      const base=u=>ground(...at(u,side*(half+run)));
      const baseA=base(a),baseB=base(b);
      for(let j=0;j<steps;j++) {
        const left=side*(half+run*(1-j/steps)),right=left-side*run/steps;
        const t=(j+1)/(steps+1);
        const A=baseA+t*(paving(a)-baseA),B=baseB+t*(paving(b)-baseB);
        band(a,b,(left+right)/2,run/(2*steps),-1,-1,A,B,j%2?staff:ivory,true);
        decks.push({id:spec.id+':step:'+j,pts:quad(left,right,a,b),y:(A+B)/2,
          heightAt:(east,north)=>A+(B-A)*((east-e)*de+(north-n)*dn-a)/(b-a)});
      }
    }
    const bays=Math.ceil((stop-start)/(court?3.4:2.7));
    rails.push({id:spec.id+':rail:'+side,pts:quad(z-.22,z+.22,start,stop),top:deck.y+1.25});
    for(let j=0;j<=bays;j++) {
      const a=start+(stop-start)*j/bays,p=paving(a);
      const lamp=j===0||j===bays;
      const post=lamp ? .55 : court ? .36 : .17;
      g.box([a,p+.53,z],[post,1.17,post],ivory);
      if(!light||lamp) g.box([a,p+1.15,z],[post+.11,.12,post+.11],trim);
      if(lamp) {
        g.lathe([a,p,z],[[1.19,.16],[1.42,.16],[1.57,.085],[3.14,.055],[3.23,.2]],iron,light?5:8);
        g.oval([a,p+3.46,z],[.235,.3,.235],0xfff0c9,light?5:8,light?3:5);
        if(!light) g.lathe([a,p,z],[[3.67,.18],[3.79,.075],[3.93,0]],iron,6);
      }
      if(j===bays)continue;
      const b=start+(stop-start)*(j+1)/bays,q=paving(b);
      band(a,b,z,.13,p+.95,q+.95,p+1.10,q+1.10,staff);
      band(a,b,z,.12,p-.015,q-.015,p+.16,q+.16,ivory);
      if(light) {
        band(a,b,z,.044,p+.49,q+.49,p+.56,q+.56,staff);
      } else if(court) {
        for(let k=1;k<=5;k++) {
          const u=a+k*(b-a)/6;
          g.lathe([u,paving(u),z],[[.15,.12],[.34,.14],[.76,.054],[.97,.13]],ivory,4);
        }
      } else {
        for(let k=0;k<2;k++){
          const l=a+k*(b-a)/2,r=l+(b-a)/2;
          for(const sign of [-1,1]) {
            g.rod([l,paving(l)+.56+sign*.42,z],[r,paving(r)+.56-sign*.42,z],.044,.044,ivory,4,false);
          }
        }
      }
    }
  }
  const mesh=new THREE.Mesh(g.geometry(),material);
  mesh.position.set(e,0,-n);
  mesh.rotation.y=Math.atan2(dn,de);
  mesh.name='context:fair:'+spec.id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  return {mesh,decks,rails,line:{a:spec.axis[0],b:spec.axis[1],name:spec.label,width_m:spec.width_m}};
}
