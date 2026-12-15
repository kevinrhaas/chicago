/** Lagoon traffic, July 1933. Guide pp. 124, 144, 184, 195, 207.
 * Berths and cruising tracks are estimates. See WATER-TRANSPORT.md.
 * Local x follows the berth, z runs out from the bank, y above water. */
import * as T from 'three';
import { applyFairFinish } from './fair-materials-1933.js';
import { reducedMotion } from './motion.js';

const level=-.589, cream=0xf2e6c5, red=0xb7462b, iron=0x453a31, brass=0xb7924e;
const wood=0x8b5a38, oak=0xbd9261, dark=0x202c30, white=0xf9f5e6, teal=0x206066;
const sides=[-1,1], rad=Math.PI/180;
const sites=[
  ['north','North Entrance',2111.7,-2304,90],
  ['federal','Federal Building',2304,-2741,285],
  ['science','Hall of Science',2092,-3000,72],
  ['enchanted','Enchanted Island',2341.5,-3340,270],
  ['venetian','Venetian Bridge, west end',2203,-3770,54],
  // The guide separately describes the landing below the red pylons.
  ['gate','Electrical Building Water Gate',2302,-3125.7,270],
];

export function lagoonBoats(ground,confidence,detail,flags) {
  const full=detail!=='light', pieces=[], decks=[], rails=[];
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
  const unit=new T.BoxGeometry().toNonIndexed();
  const pipe=new T.CylinderGeometry(.5,.5,1,full?8:5).toNonIndexed();
  const vec=a=>new T.Vector3(...a), up=vec([0,1,0]), tint=new T.Color(), v=new T.Vector3();
  let positions=[],colors=[];
  function put(p,c) {
    positions.push(...p);
    tint.set(c);
    colors.push(tint.r,tint.g,tint.b);
  }
  function face(a,b,c,d,color) {
    for(const p of [a,b,c,a,c,d])put(p,color);
  }
  function solid(g,x,y,z,w,h,d,c,q) {
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).set(v.x*w,v.y*h,v.z*d);
      if(q)v.applyQuaternion(q);
      put([v.x+x,v.y+y,v.z+z],c);
    }
  }
  const box=(...a)=>solid(unit,...a);
  function spar(a,b,w,c,round=false){
    const dir=vec(b).sub(vec(a)), mid=vec(a).lerp(vec(b),.5);
    solid(round?pipe:unit,...mid,w,dir.length(),w,c,new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
  }
  function geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
    g.computeVertexNormals();
    applyFairFinish(g,material,'lagoon_landing_1933');
    positions=[]; colors=[];
    return g;
  }
  function place(id,label,note,e,n,a,g=geometry()){
    const mesh=new T.Mesh(g,material);
    mesh.name='context:fair:'+id;
    mesh.position.set(e,level,-n);
    mesh.rotation.y=Math.PI-a;
    mesh.castShadow=mesh.receiveShadow=true;
    const record={id,label,note,confidence:'reconstructed',
      source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress']};
    pieces.push({mesh,record});
    return mesh;
  }

  // Loft the waterline, flared sides and sheer together. The last
  // stations gather at the bow. A continuous rail follows the gunwale.
  function hull(z,l,w,h,c,deck,pointed=false){
    const rows=[[-1,pointed ? .04 : .6,1.18],[-.79,.92,1.02],[-.48,1,1],[.39,1,1],[.7,.83,1.06],[.91,.37,1.21],[1,.026,1.34]];
    const pt=([x,r,t],s,low)=>[x*l*(low ? .93 : 1),low?-.24:t*h,z+s*r*w*(low ? .73 : 1)];
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1], b=rows[i];
      const p=pt(a,-1),q=pt(a,1),r=pt(b,1),u=pt(b,-1);
      face(p,q,r,u,deck);
      for(const s of sides){
        const left=pt(a,s),right=pt(b,s);
        face(left,right,pt(b,s,1),pt(a,s,1),c);
        spar(left,right,.065*h+.025,wood);
      }
    }
    for(const a of [rows[0],rows.at(-1)])face(pt(a,-1),pt(a,1),pt(a,1,1),pt(a,-1,1),c);
  }
  function launch(z,c){
    hull(z,5.7,1.34,.6,c,oak);
    for(const s of sides){
      for(const t of sides){
        box(s*2.7,.85,z+t*.94,3.2,.1,.46,wood);
        box(s*2.7,1.07,z+t*1.17,3.2,.43,.083,c);
      }
      for(const x of [-4,-1.12,1.12,4])spar([x,.57,z+s*1.15],[x,2.76,z+s*1.15],.058,brass,full);
      box(0,2.66,z+s*1.3,8.81,.16,.074,c);
      for(let i=0;i<11;i++){
        const x=i*.8-4.4;
        face([x,2.92,z],[x,2.73,z+s*1.3],[x+.8,2.73,z+s*1.3],[x+.8,2.92,z],i%2?cream:c);
      }
    }
    box(3.75,1.02,z,.74,.81,1.19,wood);
    box(4,1.67,z,.06,.5,1.21,0x456271);
    box(4,1.94,z,.08,.055,1.23,brass);
    for(const x of [-3,3])for(const s of sides)solid(pipe,x,.49,z+s*1.35,.24,.66,.24,cream);
  }
  function gondola(z){
    hull(z,5.3,.73,.4,dark,wood,true);
    for(const s of sides){
      spar([s*5.2,.5,z],[s*5.45,1.18,z],.1,s>0?0x81969e:dark);
      box(s*1.62,.67,z,.52,.26,1.17,red);
      box(s*1.87,.92,z,.1,.66,1.18,dark);
    }
    spar([-3.6,1.05,z-.29],[-1.4,.07,z+2.4],.06,oak);
    for(let i=0;i<5;i++)box(5.48,.77+i*.083,z,.24,.034,.052,0x81969e);
  }
  function access(id,e,n,a,x0=0,start=-8,end=6.4,low=.58,sign=1){
    const co=Math.cos(a), si=Math.sin(a);
    const point=(x,z)=>[e-sign*x*co+z*si,n+sign*x*si+z*co];
    const ring=(x,u,z,w)=>[point(x,z),point(u,z),point(u,w),point(x,w)];
    const floor=(pts,h,heightAt)=>decks.push({id:id+':'+decks.length,kind:heightAt?'gangway':'float',noFall:true,pts,y:level+h,heightAt});
    function guard(x,u,z,w,h=1.6){
      rails.push({id:id+':rail:'+rails.length,pts:ring(x,u,z,w),top:level+h});
    }
    // Reconstructed Water Gate lower apron, 3 m above water less 2.24 m.
    const top=id==='lagoon_gate' ? .77 : Math.max(...sides.map(s=>ground(...point(x0+s*1.25,start))))-level+.105;
    const grade=z=>top+(low-top)*(z-start)/(end-start);
    floor(ring(x0-1.25,x0+1.25,start,end),top,(x,y)=>level+grade((x-e)*si+(y-n)*co));
    const boards=full?60:24;
    for(let j=0;j<boards;j++){
      const b=start+j*(end-start)/boards, d=b+(end-start)/boards;
      face([x0-1.25,grade(b),b],[x0-1.25,grade(d),d],[x0+1.25,grade(d),d],[x0+1.25,grade(b),b],j%3?oak:0xb28655);
    }
    for(const s of sides){
      const x=x0+s*1.2;
      guard(x-.06,x+.06,start,end,top+1);
      for(const h of [-.08,.54,1])spar([x,top+h,start],[x,low+h,end],.086,h<0?wood:cream);
      const steps=Math.ceil((end-start)/2.4);
      for(let j=0;j<=steps;j++){
        const z=start+j*(end-start)/steps;
        box(x,grade(z)+.47,z,.115,1.19,.115,cream);
      }
    }
    return {ring,guard,floor,point};
  }

  for(const [i,[key,name,e,n,deg]] of sites.entries()){
    const gate=key==='gate', id=gate?'lagoon_gate':'lagoon_landing_'+key, a=deg*rad;
    const {ring,guard,floor}=access(id,e,n,a,0,gate?-.04:-8);
    for(const s of sides){
      for(const z of [6.74,10.1]){
        solid(pipe,7*s,.37,z,.29,2.34,.29,wood);
        solid(pipe,7*s,1.47,z,.31,.21,.31,cream);
        solid(pipe,5*s,.74,z,.18,.34,.18,iron);
        solid(pipe,5*s,.91,z,.28,.07,.28,iron);
      }
      spar([5*s,.91,10.1],[4.7*s,.72,11.44],.042,iron);
      box(s*7.03,.68,8.4,.12,.2,3.96,cream);
      guard(s*7.03-.09,s*7.03+.09,6.4,10.4);
      box(7*s,1.39,8.4,.082,.086,3.48,cream);
      box(4.12*s,1.39,6.73,5.7,.086,.082,cream);
      guard(s*4.12-2.84,s*4.12+2.84,6.67,6.79);
      guard(s*2.8-1.8,s*2.8+1.8,10.96,13.4);
      for(const z of [6.63,10.21])guard(s*7-.22,s*7+.22,z-.28,z+.28);
    }
    // A locker for the mooring gear against the shoreward rail.
    box(-3,.92,7.14,2.13,.68,.74,teal);
    box(-3,1.26,7.14,2.21,.09,.8,cream);
    box(-3,1.12,7.53,.29,.09,.07,brass);
    guard(-4.08,-1.92,6.75,7.55);
    box(0,.22,8.4,14.36,.714,3.96,wood);
    const count=full?48:24;
    for(let j=0;j<count;j++)box(-7.2+(j+.5)*14.4/count,.53,8.4,14.4/count-.008,.1,4,j%4?oak:0xb08457);
    floor(ring(-7.2,7.2,6.4,10.4),.58);
    // Cross the short brow between the seats onto the moored launch.
    box(0,.64,10.83,1.72,.115,1.1,oak);
    floor(ring(-.86,.86,10.28,11.38),.6975);
    floor(ring(-1,1,11.3,13.42),.6);
    guard(-1,1,13.37,13.49);
    box(0,.91,13.43,2.15,.6,.084,cream);
    launch(12.11,[teal,red,0x274c67,0xb66928,teal,red][i]);
    if(gate){
      gondola(15.2);
      for(const x of [-3,3]){
        solid(pipe,x,.55,16.32,.26,2.1,.26,wood);
        spar([x,.49,15.82],[x,1.12,16.32],.044,iron);
      }
      place(id,name,'The guide describes motor launches and gondolas at the red pylons. Gondola hire cost $2 per person per hour, with a 50-cent minimum. The craft and berth are inferred.',e,n,a);
      continue;
    }
    place(id,name+' boat landing','The 1933 guide lists this shuttle stop at 15 cents per stop. The exact berth, covered motor launch and boarding float are estimates.',e,n,a);
  }

  // Guide p. 124. Three masts with bare yards, stays, a raised stern
  // house and a long bowsprit. Sanborn 2 places the bow towards Havoline.
  const byrd='lagoon_byrd_1933', ship=[2113.51,-3641.56,61.743*rad];
  const gangway=access(byrd,...ship,-2,-27.2,-4.28,2.82,-1);
  gangway.floor(gangway.ring(-5,1,-4.72,3),2.68);
  gangway.guard(-5,1,2.94,3.04,3.95);
  hull(0,23.25,4.72,2.68,cream,oak);
  box(-14,3.93,0,9,2.45,6,white);
  box(-14,5.18,0,9.4,.22,6.5,wood);
  box(5,3.38,0,7,1.45,4.6,cream);
  for(const s of sides){
    for(let i=0;i<7;i++)box(-17.77+i*1.25,4.18,s*3,.79,.82,.07,0x26405a);
    for(const x of [-17,-12,-6,4,10,15])spar([x,2.75,s*3],[x,3.97,s*3],.11,cream);
    const x=-2+s*3;
    gangway.guard(x-.05,x+.05,-4.66,3,3.95);
    spar([x,3.73,-4.66],[x,3.73,3],.08,cream);
    for(const z of [-4.66,-1,3])box(x,3.2,z,.11,1.14,.11,cream);
    spar([x,3.73,-4.66],[-2+s*1.25,3.73,-4.66],.08,cream);
    gangway.guard(x-s*.84-.87,x-s*.84+.87,-4.72,-4.6,3.95);
    const ends=s<0?[[-17,-5],[1,15]]:[[-17,15]];
    for(const [a,b] of ends)spar([a,3.73,s*3],[b,3.73,s*3],.09,wood);
  }
  spar([-13,8,0],[-19,11,0],.145,wood);
  flags?.fly(gangway.point(-19,0),level+11,2.48,1.32,white,{sheet:1});
  spar([17,3.38,0],[33,7.4,0],.39,wood);
  for(const [x,h] of [[-13,21],[2,29],[11,31]]){
    spar([x,2.5,0],[x,h,0],.36,wood,true);
    for(const s of sides)for(const dz of full?[0,1,...(x===2?[]:[-1])]:[0])
      spar([x+dz*2.1,2.78,s*3.5],[x,h*.78,0],.039,dark);
    // Guide plate, p. 124. Attach small signal flags to the after stays.
    const foot=x<0?-20:x-8.2;
    spar([foot,3,0],[x,h,0],.038,dark);
    for(let j=1;j<=5;j++){
      const u=j/6;
      flags?.fly(gangway.point(foot+u*(x-foot),0),level+3+(h-3)*u,1,.61,[red,teal,cream,brass][j%4]);
    }
    if(x>=0)for(const k of [.36,.56,.68,.85]){
      const w=10-6*k;
      spar([x,h*k,-w],[x,h*k,w],.21,wood,true);
    }
  }
  for(const [a,b] of [[[-13,21,0],[2,29,0]],[[2,29,0],[11,31,0]],[[11,31,0],[33,7.4,0]],[[11,21,0],[32,7.1,0]]])spar(a,b,.043,iron);
  for(const x of [-14,14]){
    spar([x,2.8,-4],[x,.66,-10],.095,iron);
    solid(pipe,x,.03,-10,.62,2.3,.62,wood);
  }
  place(byrd,'City of New York','Admiral Byrd’s Antarctic ship was exhibited on the west shore of the South Lagoon near the Venetian Bridge. The 1933 guide lists admission at 25 cents. The precise mooring and rig are inferred.',...ship).scale.x=-1;

  launch(0,teal);
  for(const s of sides)for(const j of [0,1]){
    const p=(x,w)=>[x,.04+.012*j,s*(1.2-(x+4)*(.23+j*.06)+w)];
    face(p(-4,0),p(-4,.12),p(-16,.24),p(-16,.2),j?0x8cb2ad:0xc6d6c7);
  }
  const moving=geometry();
  const traffic=[[-2580,2181,205,45],[-3350,2196,269,61]].map(([n,e,r,w],i)=>{
    const mesh=place('lagoon_launch_'+i,'Lagoon motor launch','In 1933 motorboats carried visitors between the island and the mainland. This excursion and its speed are illustrative.',e,n,0,moving);
    let t=i*3.11;
    return dt=>{
      t+=dt*2.7/Math.hypot(w*Math.cos(t),r*Math.sin(t));
      mesh.position.set(e+w*Math.sin(t),level,-n-r*Math.cos(t));
      mesh.rotation.y=Math.atan2(-r*Math.sin(t),w*Math.cos(t));
    };
  });
  unit.dispose(); pipe.dispose();
  confidence?.patch(material);
  const update=(dt=0)=>{if(!dt||!reducedMotion())for(const move of traffic)move(dt);};
  update(0);
  return {pieces,rails,decks,update};
}
