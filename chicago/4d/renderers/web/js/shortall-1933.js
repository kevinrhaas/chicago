import * as T from 'three';
import {createHedges} from './hedges-1933.js';

// 1638 faces east. The earlier K16 mesh already has the gate, flagstones,
// porch and rear ells. The 1904 door file is absent in the fair scene.
export function house1933({frame,ground,detail,confidence}){
  const {xy,at,base}=frame, light=detail==='light';
  const decks=[],footprints=[],pieces=[];
  const rect=(l,r,s,n)=>[[l,s],[r,s],[r,n],[l,n]];
  const world=pts=>pts.map(p=>xy(...p));
  function block(pts,h){
    footprints.push({id:(footprints.length<4?'1638:':'1636:')+footprints.length,pts:world(pts),top:base+h});
  }
  function floor(l,r,s,n,h,kind='terrace'){
    decks.push({id:'prairie_shortall:'+decks.length,kind,noFall:true,
      pts:world(rect(l,r,s,n)),y:base+h});
  }
  for(const [s,n] of [[-4.34,-.18],[1.075,8.33]]) block(rect(10.22,10.8,s,n),1.15);
  for(const s of [5.425,7.405])block(rect(.03,5.02,s,s+.23),1.66);
  floor(5.02,8.57,5.93,7.13,.06);
  floor(8.57,9.77,-.13,7.13,.06);
  floor(9.77,10.8,-.13,1.025,.06);
  for(let i=0;i<10;i++){
    const u=5.02-i*.36;
    floor(i===9?0:u-.36,u,5.655,7.405,(i+1)*.155,'step');
  }

  const pos=[],rgb=[],uv=[],color=new T.Color();
  const stone=0xbfa98f,trim=0xd4c5ab,iron=0x443c33,glass=0x45535b;
  function face(a,b,c,d,tint,brick=false){
    color.set(tint);
    for(const p of [a,b,c,a,c,d]){
      pos.push(...at(...p));rgb.push(color.r,color.g,color.b);
      uv.push(brick?(p[0]+p[1])/.88:0,brick?p[2]/.64:0);
    }
  }
  function box(l,r,s,n,h,y,tint,brick=false){
    const a=rect(l,r,s,n).map(p=>[...p,h]), b=rect(l,r,s,n).map(p=>[...p,y]);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(a[i],a[j],b[j],b[i],tint,brick);
    }
    face(...b,tint);
  }
  // Complete the gateway connection to the public walk. The narrower
  // south path reaches a rear service drive via the alley, not the gate.
  function run(l,r,s,n,count,h,tint){
    box(l,r,s,n,-.04,h-.008,0x887d6a);
    for(let i=0;i<count;i++){
      const u=l+(r-l)*i/count;
      box(u+.007,u+(r-l)/count-.007,s,n,h-.008,h,tint+(i%3)*0x020202);
    }
    floor(l,r,s,n,h);
  }
  run(10.8,14.02,-.13,1.025,3,.06,0xb9ae99);
  run(-25.2,6.8,-4.2,-3.18,34,.037,0xa89983);
  run(5.92,6.8,-3.18,5.94,1,.037,0xac9c86);
  box(-44.57,-25.2,-4.2,-.8,-.04,.031,0x907b64);
  floor(-44.57,-25.2,-4.2,-.8,.031);
  floor(-46.4,-44.57,-10,18,.028);
  floor(-26.1,-23.42,-.8,4.52,.031);
  for(const v of [-3.31,-1.8])box(-44.57,-25.2,v-.21,v+.21,.031,.037,0xad9982);
  box(-46.4,-44.57,-10,18,-.05,.028,0x796c58);
  box(-26.1,-23.42,-.8,4.52,-.04,.031,0xaa9682);
  // Return the brick plinth visually around the exposed timber flanks.
  for(const [l,r,s] of [[-23.4,-12.9,0],[-12.9,-6.67,-3],[-6.67,0,0]]){
    box(l,r,s-.083,s,0,1.59,0x965b45,true);
    box(l-.025,r+.025,s-.12,s+.01,1.59,1.68,stone);
  }
  // The 1868 newspaper notice specifies a brick basement. Align its
  // upper course with the existing foundation, below the timber belt.
  for(const [u,s,n] of [[-23.4,0,4.96],[-24.64,4.96,7.75],[-12.9,-3,0]]){
    box(u-.083,u,s,n,0,1.59,0x965b45,true);
    box(u-.12,u+.01,s,n,1.59,1.68,stone);
  }
  // 1636. 1911 sheet 20's three-storey brick body, stone front and
  // narrower rear wing. Window spacing follows the earlier district draft.
  const west=-13.75, east=1.63, south=8.63, north=16.215;
  block(rect(west,east,south,north),12.3);
  block(rect(-22,west,11.38,north),11.3);
  box(west,east,south,north,0,12.3,0x955d49,true);
  box(-22,west,11.38,north,0,11.3,0x8b513f,true);
  box(east,east+.065,south,north,0,12.3,stone);
  for(const [x,r,v,h] of [[west,east,south,12.3],[-22,west,11.38,11.3]]){
    box(x-.1,r+.11,v-.1,north+.01,h,h+.19,iron);
    box(x-.16,r+.18,v-.16,north+.02,h+.19,h+.27,0x746963);
  }
  // Separate recessed sash fields, meeting rails, lintels and sills.
  function sash(u,v,h,z,normal){
    const panel=(a,b,l,r,d,t)=>normal===0?
      box(u+a,u+b,v-d,v,h+l,h+r,t):normal===1?
      box(u,u+d,v+a,v+b,h+l,h+r,t):box(u-d,u,v+a,v+b,h+l,h+r,t);
    panel(-.58,.58,0,z,.05,trim);
    panel(-.5,.5,.08,z-.08,.067,glass);
    panel(-.51,.51,z/2-.04,z/2+.04,.088,iron);
    if(!light)panel(-.023,.023,.07,z-.07,.089,trim);
    panel(-.66,.66,-.13,0,.18,stone);
    panel(-.62,.62,z,z+.17,.125,stone);
  }
  for(let j=0;j<3;j++){
    const h=[2.15,6.15,9.65][j],z=[2.3,2.1,1.7][j];
    for(const u of [2.85,7.65,12.45])sash(west+u,south,h,z,0);
    const rear=[2.15,5.75,8.95][j];
    for(const u of [2,6.2])sash(-22+u,11.38,rear,z-.2,0);
    sash(-22,13.96,rear,z-.2,-1);
    for(const v of [10.07,11.59,14.465])if(j||v<14)sash(1.695,v,h,z,1);
    box(1.695,1.81,south,north,h-.80,h-.63,trim);
  }
  box(1.7,1.95,south,north,11.98,12.31,trim);
  if(!light)for(let i=0;i<14;i++)box(1.69,1.92,8.82+i*.54,8.94+i*.54,11.74,11.98,iron);
  box(1.69,1.77,13.73,15.2,1.4,4.45,iron);
  box(1.77,1.79,13.81,15.12,2.35,4.25,glass);
  box(1.79,1.85,14.43,14.5,1.4,4.25,trim);
  box(1.79,1.85,13.81,15.12,3.75,3.84,trim);
  box(1.7,1.95,13.61,15.32,4.45,4.72,trim);
  for(let i=0;i<9;i++){
    const u=5.23-i*.3,l=i===8?1.63:u-.3,h=(i+1)*1.4/9;
    box(l,u,13.565,15.365,0,h,stone);
    for(const v of [13.43,15.365])box(l,u,v,v+.135,0,h+.135,trim);
    floor(l,u,13.565,15.365,h,'step');
  }
  for(const v of [13.43,15.365])block(rect(1.63,5.23,v,v+.135),1.535);
  run(5.23,14.02,13.865,15.065,11,.06,0xbdb099);

  // A four-by-eight running bond on the exposed service brick.
  const data=new Uint8Array(128*128*4);
  for(let i=0;i<128*128;i++){
    const j=i>>7,k=(i%128+(j&16))%128;
    const v=!(k%32)||!(j%16)?255:186+((k>>5)*17+(j>>4)*27)%54+(i*29%13);
    data.set([v,v,v,255],4*i);
  }
  const map=new T.DataTexture(data,128,128);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  const g=new T.BufferGeometry(),mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.89});
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(pos.length/3).fill(.5),1));
  g.computeVertexNormals();
  confidence?.patch(mat);
  mat.addEventListener('dispose',()=>map.dispose());
  const mesh=new T.Mesh(g,mat);
  mesh.receiveShadow=mesh.castShadow=true;
  mesh.name='context:fair:prairie:shortall';
  pieces.push(mesh);
  const shrubs=[[2.08,2.16,.93],[2.18,3.14,1.21],[2.35,4.11,.82],[7.96,-.38,.62],[7.72,.52,.78]];
  const rows=shrubs.map(([u,v,h])=>['shrub',...xy(u,v),h,0,null,0,0]);
  for(const m of createHedges(rows,ground,confidence,detail).meshes){
    m.count=rows.length;m.visible=true;
    m.name=mesh.name+':'+pieces.length;
    pieces.push(m);
  }
  return {pieces,footprints,decks,
    source_ids:['chicagology_1638_prairie_photo','sanborn_1911_chicago_v3_sheet_20',
      'hmdb_prairie_lost_houses_1600_1700','usgs_jackson_park_quadrangle_1929','glessner_prairie_avenue_in_the_news_1933'],
    note:'Addie Gregory still lived here during the fair. An early photograph shows the pointed gable, iron fence and narrow pedestrian gate. The rear service drive, planting and neighboring stone-front house at 1636 are reconstructions. The former alley stable is unconfirmed in 1933.'};
}
