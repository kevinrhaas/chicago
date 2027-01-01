// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn, pp. 20, 81, 123 and 169. The two west-bank landings serve
// Horticulture and the Woman’s Building. Their launches are tied up.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';
import { drawLifeboat } from './lifeboat-1893.js';
import { drawBoat, launchBoardingOffset, waterGlints } from './marine-landing-1893.js';

const wood=0x976e46, oak=0x654933, stone=0xe3d6b9, cream=0xfff3d5, green=0x38514a;

function boardingPlace(g,site,level,out,light) {
  const {id,n,landing}=site;
  const a=landing.head_e,b=landing.slope_e,c=site.e-5.2,d=site.e-2.2;
  const high=level+landing.terrace_m, low=level+.72;
  const point=(x,y,z)=>[x,y,z-n];
  const box=(x,y,z,w,h,t,tint)=>g.box(point(x,y,z),[w,h,t],tint);
  const rect=(x,u,z,v)=>[[x,n-v],[u,n-v],[u,n-z],[x,n-z]];
  function floor(name,start,end,w,y,depth,color,heightAt) {
    const left=heightAt?.(start)??y,right=heightAt?.(end)??y;
    out.decks.push({id:id+':'+name,pts:rect(start,end,-w,w),y,heightAt});
    const top=[point(start,left,w),point(end,right,w),point(end,right,-w),point(start,left,-w)];
    const bottom=top.map(([x,h,z])=>[x,h-depth,z]);
    if(color===wood) {
      // T-4917. Cut the joints into the walk plane itself. Narrow boxes
      // above the boards flicker at the far end of a sloping gangway.
      const ramp=name==='ramp', count=ramp?36:12, gap=ramp?.009:.007;
      const grade=x=>heightAt?.(x)??y;
      const strip=(x,u,z,v,tint,far)=>g.quad(point(x,grade(x),z),point(u,grade(u),z),
        point(u,grade(u),v),point(x,grade(x),v),tint,far);
      const tones=[0xa57950,0x966b45,0xb58a5d,0xa87e57,0x976f4a,0x896443,0xb1875d];
      const joint=0x583c29;
      let edge=start;
      for(let i=0;i<count;i++) {
        const cut=start+(end-start)*(i+1)/count;
        const stop=i===count-1?end:cut-gap/2;
        // Stagger the board ends along the 18 m float. Weather the ends
        // by grading the colour along the grain, even on the light tier.
        const offset=(i%3-1)*1.3;
        let z=w;
        for(let j=0;j<(ramp||light?1:3);j++) {
          const v=ramp||light||j===2?-w:3-6*j+offset;
          const k=(i*4+j*3+Math.floor(i/4))%tones.length;
          strip(edge,stop,z,v,tones[k],tones[(k+2)%tones.length]);
          if(v>-w)strip(edge,stop,v,v-gap,joint);
          z=v-gap;
        }
        if(i<count-1)strip(stop,cut+gap/2,w,-w,joint);
        edge=cut+gap/2;
      }
    } else g.quad(...top,color);
    g.quad(...bottom.slice().reverse(),color===wood?oak:stone);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      g.quad(bottom[i],bottom[j],top[j],top[i],color===wood?oak:stone);
    }
  }
  function rail(name,x,u,z,y) {
    out.footprints.push({id:id+':'+name+':'+z,pts:rect(x,u,z-.08,z+.08),top:y});
  }
  const end=landing.steps?b-3:a;
  if(landing.steps) {
    // Keep the existing pair of quay lamps and flower tub clear of the
    // short climb from the east entrance to the six-foot terrace.
    floor('threshold',a,a+.5,1.27,high-.15,.38,stone);
    floor('approach',a+.5,end,1.27,high,.83,stone);
  }
  floor('terrace',end,b,5.4,high,1.76,stone);
  for(const side of [-1,1]) {
    const z=side*5.19;
    box((end+b)/2,high+.32,z,b-end,.64,.28,stone);
    box((end+b)/2,high+.71,z,b-end+.11,.14,.42,cream);
    rail('parapet',end,b,z,high+.78);
    for(const x of [end+.28,b-.28]) {
      box(x,high+.52,z,.54,1.04,.54,stone);
      g.oval(point(x,high+1.21,z),[.23,.23,.23],cream);
    }
  }
  // Official Views, plates 43 and 45, show no frame across either
  // landing: only the quay, its posts and, at the Woman's Building, two
  // white tents. So the tariff stands on a low painted board beside the
  // walk, lettered on both faces. The round trip fare is Flinn's; the
  // board, its place and its lettering are reconstructed.
  const x=b-1.28, side=4.1;
  for(const sign of [-1,1]) {
    box(x,high+1.2,side+sign*.93,.1,2.4,.1,green);
    rail('sign',x-.07,x+.07,side+sign*.93,high+2.4);
  }
  box(x,high+1.95,side,.06,.62,1.76,cream);
  box(x,high+2.29,side,.14,.06,1.96,green);
  for(const turn of [1,-1]) {
    const face=(color,...pts)=>g.quad(...pts.map(([u,y,z])=>point(x-turn*(.033+z),y,side+turn*(u-side))),color);
    lettering(face,'ELECTRIC BOATS',side,high+2.02,0,1.56,.118,green,'roman');
    lettering(face,'ROUND TRIP 50¢',side,high+1.8,0,1.05,.086,green);
  }

  const slope=u=>high+(low-high)*(u-b)/(c-b);
  const count=landing.steps?7:1;
  if(landing.steps) {
    const start=c-4.2;
    floor('head',b,start,3.18,high,.51,stone);
    for(let i=0;i<count;i++)
      floor('stair'+i,start+i*.6,start+(i+1)*.6,3.18,high+(low-high)*i/count,.51,stone);
  } else {
    floor('ramp',b,c,2,low,.32,wood,slope);
  }
  for(const sign of [-1,1]) {
    const z=sign*(landing.steps?3.08:1.9);
    rail('rail',b,c,z,high+.95);
    const rise=u=>landing.steps?high+(low-high)*Math.max(0,1-(c-u)/4.2):slope(u);
    for(let j=0;j<=8;j++) {
      const u=b+(c-b)*j/8,h=rise(u)+.93;
      box(u,(h-2)/2,z,.16,h+2,.16,oak);
    }
    // Longitudinal stringers and pile caps support the gangway and stair.
    for(let j=0;j<=4;j++) {
      const x=b+(c-b)*j/4;
      if(sign===1)box(x,rise(x)-.34,0,.21,.22,2*Math.abs(z)+.22,oak);
      if(!light&&j<4) {
        const u=x+(c-b)/4;
        g.rod(point(x,rise(x)-.41,z),point(u,level-.29,z),.08,.08,oak,5);
      }
    }
    const stops=landing.steps?[b,c-4.2,c]:[b,c];
    for(let j=1;j<stops.length;j++) {
      const beam=t=>point(t,rise(t)-.36,z*.72);
      g.rod(beam(stops[j-1]),beam(stops[j]),.145,.145,oak,6);
      const at=t=>point(t,rise(t)+.9,z);
      g.rod(at(stops[j-1]),at(stops[j]),.068,.068,green,7);
    }
  }
  floor('float',c,d,9,low,.43,wood);
  if(id==='womans_landing')out.decks.at(-1).moored=drawLifeboat(g,c,n,level,light);
  // The enclosed timber floats extend below the static waterline.
  for(const offset of [-.74,.74])
    box((c+d)/2+offset,level-.025,0,1.12,.72,17.8,oak);
  // With a launch alongside, span the gap from the edge of the float
  // to the opening between benches. The boat is scenery beyond the walk.
  const lip=site.e-site.width_m/2,board=(lip+d)/2;
  const centre=launchBoardingOffset(site.length_m);
  for(const x of [d-.09,lip+.09])
    box(x,(low+level+.87)/2,centre,.17,level+.87-low,1.2,oak);
  for(let j=-2;j<=2;j++)
    box(board,level+.9,centre+j*.236,lip-d+.46,.06,.229,wood);
  // The rubbing strip stands proud of the edge. Place paired fenders
  // between it and the narrowing sides of the launch.
  box(d+.055,low-.17,0,.12,.19,17.92,oak);
  for(const sign of [-1,1]) {
    const fender=sign*3.5;
    box(d+.3,level+.44,fender,.36,.59,.23,wood);
    if(!light) {
      for(const dz of [-.068,.068])
        g.rod(point(d-.08,low,fender+dz),point(d+.43,low+.025,fender+dz),.018,.018,oak,5);
      for(let j=0;j<=8;j++)
        g.rod(point(d+.11,low-.17,sign*(j+.5)),point(d+.14,low-.17,sign*(j+.5)),.034,.034,green,6);
    }
    for(const u of [c+.18,d-.18]) {
      for(const z of [7,8.73]) {
        const h=low+(z===7?.54:.81);
        box(u,(h+level-.92)/2,sign*z,.19,h-level+.92,.19,oak);
        g.rod(point(u,h,sign*z),point(u,h+.07,sign*z),.14,.14,cream,10);
      }
      if(u===d-.18)for(const dy of [-.04,0,.04])
        g.rod(point(u,level+1.03+dy,sign*7),point(u,level+1.07+dy,sign*7),.147,.147,wood,8,false);
    }
    rail('end',c,d,sign*8.8,low+.86);
    box((c+d)/2,low+.74,sign*8.73,d-c,.14,.14,oak);
    box((c+d)/2,low+.34,sign*8.73,d-c,.085,.085,oak);
  }
}

/**
 * T-4407 (Kevin, 2026-12-18: "make sure we have and drive and ride the electric launches"): every
 * hull is drawn once in its own frame (bow on -z, x to starboard, y up from the datum) and placed
 * by its mesh's position and turn, so a launch can run the lagoon circuit, be ridden and be
 * driven (launch-circuit-1893.js). A launch alongside a landing wears its lines to the float and
 * the steps down from the gangboard (`moored`); under way she wears neither. The floats, piles
 * and fare boards stay where they are, a mesh of their own. One geometry per kind serves every
 * hull of it.
 */
export function inlandBoats(sites,level,detail,confidence) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82});
  confidence?.patch(material);
  const light=detail==='light';
  const out={pieces:[],footprints:[],decks:[],landings:[],hulls:{}};
  const local=([x,y,z])=>[x,y,z];
  const frame=(x,z)=>[x,-z];
  function hull(site,moored) {
    const key=site.kind+(moored?':moored':'');
    if(out.hulls[key]) return out.hulls[key];
    const g=sculpture();
    const boat={x:0,z:0,length:site.length_m,width:site.width_m,launch:site.kind==='launch'};
    if(moored) boat.moor={side:-1,x:-2.38,z:0,span:7,y:1.05};
    drawBoat(g,local,0,level,light,boat);
    return out.hulls[key]=g.geometry();
  }
  for(const site of sites) {
    const angle=site.heading*Math.PI/180;
    const launch=site.kind==='launch';
    const mesh=new THREE.Mesh(hull(site,!!site.landing),material);
    mesh.name='context:fair:boat:'+site.id;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.position.set(site.e,0,-site.n);
    mesh.rotation.y=-angle;
    const shape={x:0,z:0,length:site.length_m,width:site.width_m,moor:site.landing?{side:-1}:null};
    const glints=waterGlints(frame,[shape],level,light);
    glints.mesh.name=mesh.name+':ripples';
    // Short, broken diverging wakes behind a craft with way on.
    const wake=waterGlints(frame,[{...shape,moor:null,wake:true,ripples:false}],level,light);
    wake.mesh.name=mesh.name+':wake';
    for(const m of [glints.mesh,wake.mesh]) { m.position.copy(mesh.position); m.rotation.copy(mesh.rotation); }
    wake.mesh.visible=!site.landing;
    let landing=null;
    if(site.landing) {
      const g=sculpture();
      boardingPlace(g,site,level,out,light);
      landing=new THREE.Mesh(g.geometry(),material);
      landing.name='context:fair:landing:'+site.id;
      landing.castShadow=landing.receiveShadow=true;
      out.landings.push({mesh:landing,site});
    }
    out.pieces.push({mesh,site,glints,wake,landing,moves:true,
      geometry:launch?{free:hull(site,false),moored:hull(site,true)}:{free:mesh.geometry}});
  }
  return out;
}
