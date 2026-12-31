import { bias } from './paving-depth-1933.js';
import {prairieVerges} from './prairie-verges-1933.js';
import { smoothRuns } from './smooth-normals.js';
// Only the July fair. Registered 1904 drawing frames supply three surviving
// house cores. Reserve their approaches in fair_mainland_1933.py as well.
import * as THREE from 'three';
import {nearRange} from './reach-1933.js';
import {applyFairFinish} from './fair-materials-1933.js';
import {paveLinks} from './prairie-links-1933.js';
import {houseFrame} from './prairie-frame-1933.js';
import {parkedCar} from './approaches-1933.js';
import {signWriter} from './exhibition-signs-1933.js';

const houses=[
  ['glessner_house','Glessner House',()=>import('./glessner-1933.js')],
  ['keith_house_1808_prairie','Osborn R. Keith House',()=>import('./keith-1933.js')],
  ['shortall_gregory_house_1638_prairie_front','Shortall–Gregory House',()=>import('./shortall-1933.js')]
];
const news='glessner_prairie_avenue_in_the_news_1933',sheet='sanborn_1911_chicago_v3_sheet_28';

export async function prairie1933(doc,ground,confidence,detail) {
  const light=detail==='light',pieces=[],footprints=[],decks=[];
  for(const [id,label,load] of houses) {
    const frame=houseFrame(id,ground);
    const result=await (await load()).house1933({ground,detail,confidence,frame,id});
    const record={id,label,note:result.note,source_ids:result.source_ids,confidence:'reconstructed'};
    for(const mesh of result.pieces)pieces.push({mesh,record});
    for(const [i,f] of (result.footprints??[]).entries()) {
      footprints.push({...f,id:'prairie_'+(f.id??id+':'+i)});
    }
    decks.push(...(result.decks??[]));
  }

  const xyz=[],rgb=[],color=new THREE.Color();
  const stone=0xc7b59a, dark=0x383531, slate=0x454950, glass=0x203340;
  let pos,id;
  function frame(e,n,b=0) {
    const angle=-b*Math.PI/180,a=Math.cos(angle),s=Math.sin(angle),base=ground(e,n);
    pos=(u,v,h)=>[e+a*u-s*v,base+h,-n-s*u-a*v];
  }
  function quad(a,b,c,d,tint) {
    color.set(tint);
    for(const v of [a,b,c,c,d,a]) {
      xyz.push(...v);
      rgb.push(color.r,color.g,color.b);
    }
  }
  function ring(x,y,z,w,d) {
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>pos(x+i*w/2,y+j*d/2,z));
  }
  function block(x,y,z,w,d,h,c,k=1) {
    const l=ring(x,y,z,w,d),r=ring(x,y,z+h,w*k,d*k);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(l[i],l[j],r[j],r[i],c);
    }
    quad(...r,c);
    if(z>.05)quad(...l.reverse(),c);
  }
  const plan=(x,y,w,d)=>ring(x,y,0,w,d).map(([e,,z])=>[e,-z]);
  function solid(x,y,w,d,h) {
    footprints.push({id:id+':'+footprints.length,pts:plan(x,y,w,d),top:pos(x,y,h)[1]});
  }
  function finish(label,note,...source_ids) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    g.computeVertexNormals();
    smoothRuns(g,[[0,xyz.length/3,32]]); // T-4447: the cars shade round
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84});
    // The parking surface covers the edge of the rail yard cinders.
    if(id==='prairie_1729') Object.assign(mat,bias(-.2));
    applyFairFinish(g,mat,id);
    confidence?.patch(mat);
    const mesh=new THREE.Mesh(g,mat);
    mesh.name='context:fair:'+id;
    mesh.castShadow=mesh.receiveShadow=true;
    if(id==='prairie_1729') nearRange(mesh,light?800:1500);   // T-4609: 59 modelled cars, a pixel tall past this
    pieces.push({mesh,record:{id,label,note,source_ids,confidence:'reconstructed'}});
    xyz.length=rgb.length=0;
  }
  // The 1729 parcel became a parking lot. Leave aisles, the 18th
  // Street sidewalk and the roadway to Calumet clear.
  id='prairie_1729';
  frame(1413,-3195,-.56);
  block(38,20,0,76,40,.046,0x8b8070);
  for(const [r,y] of [4,9.4,29,34.4].entries()) {
    for(let j=0;j<19;j++) {
      if((j*11+r*3)%17<3)continue;
      parkedCar({block,solid,pos,quad,tri:(a,b,c,tint)=>{color.set(tint);for(const v of [a,b,c]){xyz.push(...v);rgb.push(color.r,color.g,color.b);}},light},10+3.34*j,y,r%2?-1:1,
        [0x483834,0x3d444d,0x242623,0x34423b,0x5a453c][(j+r*2)%5]);
    }
  }
  block(4,14,.045,2.35,2.12,2.55,0x936947);
  block(4,14,2.59,2.84,2.65,.17,dark);
  block(2.808,14,1.06,.08,1.77,1.04,glass);
  block(4,15.072,1.06,1.98,.08,1.04,glass);
  block(4,15.22,.98,2.4,.38,.12,stone);
  block(2.79,14,2.15,.16,2.32,.52,0x204937);
  const word=signWriter(0,{light,vertex:([u,v],h,tint)=>{
    const p=pos(u,v,h);
    color.set(tint);
    xyz.push(...p);
    rgb.push(color.r,color.g,color.b);
  }});
  word({xy:(u,d)=>[2.71-d,14-u]},'PARKING',-1,2.25,.31,'#fae9c5',{width:2,gap:.047,inlay:true,depth:.017});
  solid(4,14,2.48,2.27,2.76);
  finish('Parking on the former Pullman estate','By the 1933 fair, visitors could park here at 1729 Prairie. The Tribune showed the mansion coming down in 1922. A resident recalled fair parking on the avenue. The station, sign, surface and parked cars illustrate one possible arrangement.',
    news,'chicago_tribune_1922_07_06_pullman_wrecked','sanborn_1911_chicago_v3_sheet_20');

  // SW drawing origin for 1900, NE for the two east-side houses.
  // Heights and openings follow the earlier elevations only where they
  // describe the surviving exterior. The rear wings remain unresolved.
  for(const [number,label,e,n,b,w,d,floor,rise,roof,door,bays,dormers,stacks,sources] of [
    [1801,'W. W. Kimball House',1440.086,-3217.467,179.454,20.5,11,1.45,3.55,5.76,1.6,[4.1,5.65,8.35,9.85],[3,5.1],
      [[14.45,10.8,17.3],[3.2,10.7,18.5],[1.8,1,16]],['taylor_c1895_kimball_residence_1801','habs_kimball_house_il_1077']],
    [1900,'Elbridge G. Keith House',1364.765,-3353.943,-.616,19.9,12.3,2.2,3.8,3.6,5.7,[2.3,8.2,10.4],[5.9,9.3],
      [[3,1.2,15.8],[3,11.1,15.8]],['glessner_blog_2014_11_elbridge_keith_house']],
    [1919,'Marshall Field Jr. House',1440.132,-3404.084,179.445,18.4,9.9,1.7,4.1,5.8,8.65,[2.1,4.2,6.3],[4.2,8.2],
      [[14.8,.75,16.9],[2.6,.75,16.9],[14.5,7.5,16.9]],['gatlin_programme_1919_field_jr_plate',news]]
  ]) {
    const name={1801:'kimball',1900:'elbridge_keith',1919:'marshall_field_jr'}[number];
    if(doc.reused_structure_ids?.includes(name+'_house_'+number+'_prairie'))continue;
    frame(e,n,b);
    id='prairie_'+number;
    const kim=number===1801,field=number===1919;
    const wall=field?0x88493a:kim?0xc2b59e:0xa79a82;
    const cornice=field?9.5:kim?9.4:11.3;
    block(w/2,d/2,0,w,d,floor,0x796e61);
    block(w/2,d/2,floor,w,d,cornice-floor,wall);
    for(const z of [floor,floor+rise,cornice-.27])block(w/2,d/2,z-.18,w+.25,d+.25,.26,stone);
    solid(w/2,d/2,w,d,cornice+roof);
    block(w/2,d/2,cornice-.2,w+.55,d+.56,.26,dark);
    block(w/2,d/2,cornice+.06,w,d,roof,slate,field?.22:kim?.57:.83);
    for(const [x,y,top] of stacks) {
      block(x,y,cornice,1.05,.81,top-cornice,wall);
      block(x,y,top-.28,1.25,1.05,.3,stone);
      block(x,y,top,.92,.67,.045,dark);
    }
    function windowBay(x,y,z,h) {
      block(x,y,z-.08,.2,1.35,h+.24,stone);
      block(x+.105,y,z,.08,1.1,h,glass);
      block(x+.14,y,z+h*.47,.071,1.13,.087,dark);
      if(!light)block(x+.15,y,z,.063,.052,h,0x918367);
      block(x+.1,y,z-.1,.29,1.46,.14,0xab9a7e);
    }
    for(const y of dormers) {
      const count=field&&y===4.2?3:1,dx=field?1.8:1.15;
      block(w-dx,y,cornice+.04,2*dx-.2,1.55*count,1.93,wall);
      block(w-dx,y,cornice+1.94,2*dx-.08,1.55*count+.25,count===3?1.55:.77,slate,.12);
      for(let k=1-count;k<count;k+=2)windowBay(w-.1,y+.76*k,cornice+.3,1.42);
    }
    const center=kim?8.73:field?4.2:2.3;
    const depth=kim?4.58:field?6:3.84;
    const top=kim?13.2:cornice;
    block(w+.35,center,0,.9,depth,top,wall);
    block(w+.35,center,top,.98,depth+.18,.22,stone);
    solid(w+.4,center,.8,depth,top);
    for(const y of bays) {
      const x=w+(Math.abs(y-center)<depth/2?.84:.04);
      windowBay(x,y,floor+.6,2.37);
      windowBay(x,y,floor+rise+.65,2.19);
    }
    windowBay(w+.04,door,floor+rise+.57,2.27);
    for(const k of [-1,1])for(let x=2;x<w-1;x+=3.3)for(const z of [floor+.74,floor+rise+.68]) {
      const y=k<0?-.06:d+.06;
      block(x,y,z-.12,1.26,.14,2.27,stone);
      block(x,y+k*.086,z,1.04,.07,2,glass);
      block(x,y+k*.12,z+.95,1.06,.06,.075,dark);
    }
    block(w,door,floor,.22,1.67,2.95,0x503326);
    block(w+.13,door,floor+2.07,.09,1.4,.65,glass);
    const width=kim?2.3:field?1.8:2.6;
    block(w+.76,door,floor+3,1.72,width+.54,.3,stone);
    for(const k of [-1,1]) {
      const y=door+k*(width/2+.1);
      block(w+1.15,y,0,.3,.26,floor+3,wall);
      block(w+1.15,y,floor+2.78,.45,.39,.22,stone);
      solid(w+1.15,y,.3,.26,floor+3);
    }
    if(kim) {
      for(let i=0;i<16;i++) {
        const arch=(j,r)=>pos(w+1.31,door+r*Math.cos(j*Math.PI/16),floor+1.95+r*Math.sin(j*Math.PI/16));
        quad(arch(i,1),arch(i,1.21),arch(i+1,1.21),arch(i+1,1),stone);
      }
      block(w+.34,center,top+.22,1.06,depth,1.87,slate,.08);
    }
    const steps=Math.ceil(floor/.18);
    for(let j=0;j<steps;j++) {
      const run=j? .3:1.36,x=w+(j?1.36+(j-.5)*run:.68),h=(steps-j)*floor/steps;
      block(x,door,0,run,width,h,j%2?stone:0xb8a993);
      decks.push({id:id+':'+j,kind:'step',y:pos(x,door,h)[1],pts:plan(x,door,run,width),noFall:true});
    }
    const setback=kim?7.66:field?7.78:8.55;
    block(w+setback/2,door,0,setback,width,.048,0x948777);
    for(const [a,z] of [[0,door-width/2-.14],[door+width/2+.14,d]])if(z>a+.1) {
      block(w+setback,(a+z)/2,0,.28,z-a,.38,0x938774);
      solid(w+setback,(a+z)/2,.28,z-a,.38);
    }
    finish(number+' Prairie · '+label,
      'The house survived into the fair years. Its principal block follows the 1911 Sanborn registration. Earlier views guide the windows, roof and entrance. The front projection, finish and steps are estimates. Rear additions and 1933 alterations remain uncertain.',
      sheet,...sources);
  }
  id='prairie_curbs';
  paveLinks(doc,ground,quad);
  const street=doc.batches.find(b=>b.id==='streets');
  for(const [e,n,u,v,key] of street.rows) {
    if(!key.startsWith('prairie_grid_prairie_'))continue;
    const l=Math.hypot(u-e,v-n);
    frame(e,n,-Math.atan2(v-n,u-e)*180/Math.PI);
    for(const k of [-1,1])for(let a=20;a<l-21;a+=2.13) {
      const y=k*(street.width_m/2+.09),x=a+1;
      if(Math.abs(pos(x,y,0)[2]-3607)<9 || (k>0 && Math.abs(pos(x,y,0)[2]-3175)<6))continue;
      block(x,y,0,2.11,.17,.116,((a*3)|0)%4?0x90887c:0x807970);
    }
  }
  finish('South Prairie Avenue','The street alignment follows Sanborn. The curb, joints and paths from the private flagstones to the public sidewalk are estimates.','sanborn_1911_chicago_v3_sheet_20',sheet,'sanborn_1911_chicago_v3_sheet_35');
  pieces.push({mesh:prairieVerges(doc,ground,confidence,detail),record:{
    id:'prairie_verges',label:'Prairie Avenue and Calumet street plantings',
    note:'Early views show trees lining the avenue. Later photographs show open streets and isolated crowns. The gaps, grass, heights and individual survivors in July 1933 are estimates.',
    source_ids:['picturesque_chicago_1892_prairie_avenue','chicagology_donnelley_aerial_1935',
      'aic_reed_prairie_1820_1941','chicagology_2115_armour_photo','chicagology_field_school_prairie'],
    confidence:'reconstructed',
  }});
  return {pieces,footprints,decks};
}
