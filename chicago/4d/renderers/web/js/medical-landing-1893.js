// SPDX-License-Identifier: GPL-3.0-or-later
// T-4711. Official Directory pp. 175–176, Official Views 38, 39 and 45.
// The medical launch’s principal landing, between the north end of
// Transportation and the Service Building. See MEDICAL-LANDING.md.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const oak=0x694129, ash=0xb78552, pine=0xb59468, linen=0xe5d7b9;
const iron=0x443d38, brass=0xb08a50, leather=0x703e2b, tire=0x302c27;
const sides=[-1,1];

// Keep the equipment out of the carrying lane. All dimensions are estimates.
// The litter's cloth dips between the poles and turns back under the hems.
function handLitter(g, light) {
  for (const s of sides) {
    const z=.284*s;
    g.rod([-1.18,.307,z],[1.18,.307,z],.023,.023,ash,8);
    for (const end of sides) {
      const x=end*.69;
      g.rod([x,.303,z],[x,.033,z],.024,.02,iron,6);
      g.box([x,.021,z],[.13,.042,.058],iron);
      g.rod([x,.074,z],[x-.19*end,.30,z],.01,.01,iron,5,false);
      g.rod([end*.98,.307,z],[end*1.012,.307,z],.028,.028,brass,8,false);
    }
    g.rod([s*.69,.207,z],[s*.69,.207,-z],.016,.016,iron,6);
    g.rod([-.93,.307,z],[.93,.307,z],.029,.029,linen,8,false);
  }
  const sheets=light?4:10;
  for(let i=1;i<=sheets;i++) {
    const edge=(x,j)=>{const t=2*j/sheets-1;return [x,.253+.063*t*t,t*.284];};
    const pts=[edge(-.93,i),edge(.93,i),edge(.93,i-1),edge(-.93,i-1)];
    g.quad(...pts,linen);
    g.quad(...pts.reverse(),0xcaaf87);
  }
  g.rod([.76,.343,.294],[.76,.343,-.294],.074,.074,0xf5ead5,9);
  for(const x of [-.57,.39]) {
    for(const s of sides) g.rod([x,.311,s*.305],[x,.246,s*.31],.012,.012,leather,5);
    g.box([x,.241,0],[.044,.012,.624],leather);
  }
}

function invalidChair(g, light) {
  const rim=light?12:24;
  for(const s of sides) {
    for(const [x,r] of [[-.19,.337],[.351,.108]]) {
      const z=s*(r>.2?.337:.243), hub=[x,r,z];
      const pt=i=>[x+(r-.014)*Math.sin(2*Math.PI*i/rim),r+(r-.014)*Math.cos(2*Math.PI*i/rim),z];
      for(let i=0;i<rim;i++) {
        g.rod(pt(i),pt(i+1),.014,.014,tire,6,false);
        if(!light||i%2===0)g.rod(hub,pt(i),.004,.004,iron,4,false);
      }
      g.rod([x,r,z-s*.1],[x,r,z+s*.034],.024,.024,brass,7);
      g.rod([x,r,z-s*.059],[x,.443,s*.222],.024,.024,oak,6);
    }
    const z=s*.257;
    g.rod([-.37,1.06,z],[-.22,.359,z],.026,.022,ash,8);
    g.rod([-.37,1.06,z],[-.558,1.083,z],.022,.022,oak,7);
    g.box([-.026,.699,z],[.568,.044,.061],oak);
    g.rod([.17,.44,z],[.17,.697,z],.024,.024,ash,7);
    g.rod([.19,.442,z],[.52,.153,z],.022,.022,oak,6);
    g.box([.501,.152,z],[.237,.046,.04],oak);
    if(!light)for(let i=0;i<5;i++)g.rod([-.205+i*.071,.468,z],[-.205+i*.071,.681,z],.013,.013,ash,6);
  }
  g.rod([-.19,.337,-.33],[-.19,.337,.33],.023,.023,iron);
  g.box([0,.45,0],[.464,.068,.524],oak);
  g.oval([.012,.503,0],[.248,.043,.24],leather,12,5);
  g.rod([-.364,1.024,-.253],[-.364,1.024,.253],.034,.034,oak);
  for(let k=-4;k<=4;k++) {
    const z=k*.05;
    g.rod([-.225,.454,z],[-.357,1.015,z],.014,.014,ash,6);
    g.box([.501,.161,z],[.23,.029,.036],ash);
  }
  if(!light)for(let k=0;k<8;k++) {
    const x=-.256-k*.013,y=.565+k*.058;
    g.rod([x,y,-.252],[x,y,.252],.008,.008,pine,5,false);
  }
}

export function medicalLanding(level, detail, confidence) {
  const id='medical_landing_1893', light=detail==='light';
  const site={id,label:'Medical Bureau landing',confidence:'reconstructed',
    source_ids:['official_directory_columbian_1893','official_views_columbian_1893'],
    note:'The Medical Bureau took patients ashore near the north end of Transportation. Attendants could move them by chair or hand litter to the Emergency Hospital in the Service Building. The exact landing, equipment and layout are estimates. The Directory calls the launch both electric and steam.'};
  // X points to the water. Leave the gap in the planting open for the ramp.
  const angle=23.5*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const en=(x,z)=>[4384+c*x-s*z,-11637-s*x-c*z];
  const rect=(a,b,l,r)=>[en(a,r),en(b,r),en(b,l),en(a,l)];
  const g=sculpture(), decks=[], footprints=[];
  const high=1.58, low=.72, shore=17, foot=28, end=32.5;
  const y=x=>high-(high-low)*Math.min(1,Math.max(0,(x-shore)/(foot-shore)));
  function barrier(name,a,b,l,r,top) {
    footprints.push({id:id+':'+name,pts:rect(a,b,l,r),top:level+top});
  }
  function floor(name,a,b,w,t,tint) {
    const pts=[[a,y(a),w],[b,y(b),w],[b,y(b),-w],[a,y(a),-w]];
    const underside=pts.map(([x,h,z])=>[x,h-t,z]);
    g.quad(...pts,tint);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      g.quad(underside[i],underside[j],pts[j],pts[i],tint);
    }
    g.quad(...underside.reverse(),tint);
    const deck={id:id+':'+name,pts:rect(a,b,-w,w),y:level+y(a)};
    if(a===shore)deck.heightAt=(e,n)=>level+y((e-4384)*c-(n+11637)*s);
    decks.push(deck);
  }
  floor('approach',0,10,1.53,.135,0xd5bf9d);
  floor('quay',10,shore,2.18,1.55,0xe1ceb0);
  floor('ramp',shore,foot,1.55,.23,pine);
  floor('float',foot,end,2.61,.83,0xa77c54);
  for(const side of sides) {
    const z=1.948*side;
    // Plate 39. Pale drum posts with round caps and two narrow rails.
    barrier('quay'+side,10,shore,z-.2,z+.2,high+1.04);
    g.box([13.5,high-.091,side*2.15],[7.06,.166,.163],linen);
    for(const x of [10.28,13.5,16.72]) {
      g.lathe([x,high,z],[[0,.199],[.127,.199],[.161,.16],[.821,.16],[.866,.195],[.92,.195],[1,.12],[1.034,0]],0xfff2da,light?8:14);
    }
    if(!light)for(const x of [11.89,15.11])for(let i=0;i<4;i++) {
      g.box([x,high-.362-i*.333,2.176*side],[i%2?.368:.625,.309,.092],0xe1ceb0);
    }
    for(const h of [.398,.826])g.rod([10.28,high+h,z],[16.72,high+h,z],.036,.036,iron,7);
    const edge=side*1.473;
    barrier('rail'+side,shore,foot,edge-.082,edge+.082,high+.97);
    for(let i=0;i<=5;i++) {
      const x=shore+(foot-shore)*i/5;
      g.rod([x,-1.55,edge],[x,y(x)+.966,edge],.086,.072,oak,8);
      if(!light)g.rod([x,y(x)+.916,edge],[x,y(x)+.946,edge],.078,.078,iron,8);
    }
    for(const h of [.392,.914])g.rod([shore,high+h,edge],[foot,low+h,edge],.039,.039,ash,7);
    // Low working face, clear at the middle for a horizontal transfer.
    const outer=2.363*side;
    barrier('end'+side,foot,end,outer-.144,outer+.144,low+.67);
    for(const x of [28.27,32.19]){
      g.rod([x,-1.97,outer],[x,low+.622,outer],.141,.126,oak,10);
      g.rod([x,low+.541,outer],[x,low+.62,outer],.14,.14,iron,10);
    }
    g.rod([28.27,low+.415,outer],[32.19,low+.415,outer],.033,.033,oak);
    g.box([(foot+end)/2,low-.124,2.604*side],[end-foot,.157,.11],oak);
    // A cleat at either end of the open boarding edge. Keep its horns
    // inside the toe board's footprint, clear of the litter approach.
    const u=outer*.729;
    g.box([end-.09,low+.117,u],[.1,.046,.27],iron);
    for(const d of [-.067,.067])g.rod([end-.09,low+.13,u+d],[end-.09,low+.214,u+d],.026,.019,iron,6);
    g.rod([end-.09,low+.214,u-.233],[end-.09,low+.214,u+.233],.026,.026,iron);
    g.box([end-.092,low+.047,outer*.731],[.117,.094,1.574],oak);
    barrier('sill'+side,end-.155,end,outer*.731-.787,outer*.731+.787,low+.24);
  }
  if(!light) {
    for(let i=1;i<34;i++)g.box([i*.5,high+.001,0],[.011,.002,i<20?3.04:4.31],0xbba88f);
    for(let i=1;i<62;i++){
      const x=shore+i*.25;
      g.box([x,y(x)+.001,0],[.01,.004,x<foot?3.08:5.18],oak);
    }
  }
  barrier('litter',28.965,31.335,-1.922,-1.276,low+.424);
  barrier('chair',29.593,30.772,1.215,1.965,low+1.113);
  function equipment(x,z) {
    const at=([u,h,v])=>[x+u,low+h,z+v];
    return {
      rod:(p,q,...rest)=>g.rod(at(p),at(q),...rest),
      box:(p,...rest)=>g.box(at(p),...rest),
      oval:(p,...rest)=>g.oval(at(p),...rest),
      quad:(a,b,c,d,color)=>g.quad(at(a),at(b),at(c),at(d),color),
    };
  }
  handLitter(equipment(30.15,-1.599),light);
  invalidChair(equipment(30.15,1.59),light);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.81});
  confidence?.patch(material);
  const mesh=new THREE.Mesh(g.geometry(), material);
  mesh.name='context:fair:'+id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.position.set(4384,level,11637);
  mesh.rotation.y=-angle;
  return {mesh,site,decks,footprints};
}
