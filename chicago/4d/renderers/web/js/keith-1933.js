// The registered Keith GLB carries the stonework, roof, yard and boundaries.
// Match its actual tread tops in the 1933 scene, including the turn north.
import * as THREE from 'three';

export function house1933({frame:{base,xy,at},detail,confidence,id}) {
  const footprints=[],decks=[],xyz=[],rgb=[],color=new THREE.Color();
  const light=detail==='light',stone=0xcabca7,slate=0x424447,glass=0x20323a;
  const brick=0x8c4634,buff=0xa17c5d,wood=0x49352c;
  function quad(a,b,c,d,tint) {
    color.set(tint);
    for(const p of [a,b,c,c,d,a]) {
      xyz.push(...p);
      rgb.push(color.r,color.g,color.b);
    }
  }
  const plan=(x,y,X,Y)=>[xy(x,y),xy(X,y),xy(X,Y),xy(x,Y)];
  function solid(x,y,X,Y,h) {
    footprints.push({pts:plan(x,y,X,Y),top:base+h});
  }
  function step(x,y,X,Y,h) {
    decks.push({id:id+':'+decks.length,kind:'step',pts:plan(x,y,X,Y),y:base+h,noFall:true});
  }
  function box(x,y,X,Y,h,H,tint,k=0) {
    const ring=(z,d)=>[at(x+d,y+d,z),at(X-d,y+d,z),at(X-d,Y-d,z),at(x+d,Y-d,z)];
    const a=ring(h,0),b=ring(H,k);
    for(let i=0;i<4;i++)quad(a[i],a[(i+1)%4],b[(i+1)%4],b[i],tint);
    quad(...b,tint);
    if(h>.06)quad(...a.reverse(),tint);
  }
  step(38.979,4.95,39.449,6.75,.06);
  for(let i=1;i<=11;i++)step(38.979-.28*i,4.95,38.979-.28*(i-1),6.75,i/6);
  step(34.699,4.95,35.899,6.75,2);
  step(34.699,6.75,37.399,10.4,2);
  solid(34.699,4.65,38.979,4.95,2.9);
  // Hold the shoulders to the masonry cores through the narrow elbow.
  solid(34.699,6.75,35.18,7.35,7.55);
  solid(36.03,6.75,38.979,7.05,2.85);
  solid(36.8,6.75,37.399,7.35,7.55);
  solid(37.05,7.35,37.399,9.6,2.95);
  solid(34.699,9.6,37.399,10.4,7.55);
  for(const [a,b] of [[0,4.75],[6.95,10.225]])solid(38.85,a,39.139,b,.52);
  solid(34.699,0,36.218,4.57,9.9);
  solid(-1.15,5.55,0,9.25,9);
  solid(-14.679,7.921,-14.249,10.085,2.8);

  // Sunken bedding along the stair cheeks and earth at the fence.
  for(const [v,V,u] of [[.15,4.54,36.36],[7.16,10.13,37.55]]) {
    box(u,v,38.78,V,.03,.051,0x64733d);
    for(let i=0;i<(light?42:170);i++) {
      const x=u+(38.72-u)*(i*.618034%1),y=v+(V-v-.1)*(i*.41231%1);
      const t=i%2?0x839044:0x505f32;
      quad(at(x,y,.05),at(x+.025,y,.05),at(x+.048,y+.015,.117),at(x+.04,y+.015,.11),t);
    }
  }
  box(35.99,4.56,38.88,4.66,.021,.052,0x564835);
  box(37.4,7.05,38.86,7.15,.02,.05,0x564835);
  box(-1.98,-1.056,0,4.94,-.01,.035,0x867663);
  // Keep the line of the passage and the unbroken brick party wall.
  box(-1.98,-1.15,38.8,-1.059,0,.63,0x87654d);
  box(-1.98,-1.16,38.8,-1.049,.63,.709,stone);
  solid(-1.98,-1.15,38.8,-1.059,.709);
  box(-.32,-9.45,6.03,-1.18,0,.033,0x875f47);

  function window(x,y,z,w,h,side=1) {
    const a=y-w/2,b=y+w/2;
    function trim(out,p,q,Z,H,tint) {
      const s=x+out*side;
      box(Math.min(x,s),p,Math.max(x,s),q,Z,H,tint);
    }
    trim(.06,a,b,z,z+h,glass);
    trim(.15,a-.08,b+.08,z-.12,z,stone);
    trim(.11,a-.06,b+.06,z+h,z+h+.14,stone);
    if(!light) {
      trim(.087,a,b,z+h*.52,z+h*.52+.05,stone);
      trim(.08,y-.035,y+.035,z,z+h,stone);
    }
  }
  function arch(x,y,z,w,r) {
    for(let i=0;i<12;i++) {
      function p(j,d,u) {
        const a=Math.PI*j/12;
        return at(x+u,y+(w+d)*Math.cos(a),z+(r+d)*Math.sin(a));
      }
      quad(p(i,0,.11),p(i,.16,.11),p(i+1,.16,.11),p(i+1,0,.11),i%3?stone:0xbbaa91);
      quad(p(i,0,0),p(i,0,.11),p(i+1,0,.11),p(i+1,0,0),0x948675);
      quad(p(i,.16,.11),p(i,.16,0),p(i+1,.16,0),p(i+1,.16,.11),stone);
      quad(at(x+.05,y+.002*Math.cos(Math.PI*i/12),z-.005),p(i,0,.05),p(i+1,0,.05),
        at(x+.05,y+.002*Math.cos(Math.PI*(i+1)/12),z-.005),glass);
    }
  }
  // Sheet 28. Both rear buildings carry '2 GARAGE'. Keep clear of the
  // extant return and the rear bay, leaving room for the service path.
  for(const [v,V,end] of [[-9.63,-1.16,-.32],[-1.06,9.97,-1.98]]) {
    const x=v< -2?-14.68:-14.13,m=(v+V)/2;
    box(x,v,end,V,0,6.22,buff);
    solid(x,v,end,V,6.22);
    box(x-.07,v-.03,end+.07,V+.03,6.22,6.42,stone);
    box(x+.2,v+.18,end-.2,V-.18,6.42,6.52,slate);
    for(const y of [m-2.68,m,m+2.68])window(x,y,4.04,1.15,1.52,-1);
    for(const sign of [-1,1]) {
      const y=m+sign*1.72;
      box(x-.09,y-1.65,x,y+1.65,0,3.07,wood);
      box(x-.18,y-1.73,x,y+1.73,3.07,3.3,stone);
      for(let j=-2;j<=2;j++) {
        const c=y+j*.6;
        box(x-.11,c-.25,x-.08,c+.25,2.07,2.76,glass);
        if(!light)box(x-.122,c-.025,x-.082,c+.025,.16,1.98,0x624e3a);
      }
    }
    window(end,m,4.14,1.41,1.44);
    box(end,m-.56,end+.1,m+.56,0,2.5,wood);
  }

  // Wheeler, next door. The 1884 model supplies the bay, mansard and
  // gable proportions. Keep its projection south of the service passage.
  const x=31.83,y=-9.64,Y=-1.14,c=y+2.525,door=y+6.15;
  solid(16.73,y,x,Y,15.1);
  solid(6.03,y+2.2,16.73,Y,12.45);
  solid(x,y,x+1.29,y+5.05,9.44);
  box(6.03,y+2.2,16.73,Y,0,12.34,buff);
  box(6,y+2.18,16.73,Y,12.34,12.5,slate);
  for(const z of [2,6,10])for(const v of [-5.88,-2.59])window(6.03,v,z,1.04,1.72,-1);
  box(16.73,y,x,Y,0,12.45,brick);
  box(16.67,y-.06,x+.06,Y+.06,12.45,14.45,slate,.65);
  box(17.32,y+.59,x-.59,Y-.59,14.45,15.09,slate,3.4);
  box(x,y,x+1.25,y+5.05,0,1.65,stone);
  box(x,y,x+1.25,y+5.05,1.65,9.32,brick);
  for(const z of [1.65,5.55,9.32])box(x,y-.03,x+1.38,y+5.08,z,z+.19,stone);
  for(const v of [c-.67,c+.67])window(x+1.25,v,6.36,1.04,1.68);
  window(x+1.25,c,2.36,1.6,2.21);
  window(x+1.25,c,.46,1.84,.65);
  arch(x+1.25,c,4.71,.89,.47);
  window(x,door,6.36,2.04,1.68);
  for(const v of [c,door])window(x,v,10,1.87,1.66);
  box(x,y-.04,x+.23,Y+.04,12.31,12.5,stone);
  for(let i=0;i<7;i++) {
    const v=y+4.25,w=4.23-i*.523,z=12.5+i*.65;
    box(x-.61,v-w,x+.16,v+w,z,z+.56,brick);
    box(x-.66,v-w-.07,x+.23,v+w+.07,z+.56,z+.65,stone);
  }
  for(let i=-1;i<=1;i++)window(x+.23,y+4.25+i*.6,13.33,.44,1.26);
  box(x-.58,y+3.62,x+.14,y+4.88,17.05,18.04,stone,.53);
  box(x,door-.88,x+.08,door+.88,1.65,4.82,wood);
  box(x+.08,door-.82,x+.14,door+.82,4.08,4.72,glass);
  arch(x,door,4.82,.92,.46);
  for(const s of [-1,1]) {
    const v=door+s*.99;
    box(x,v-.083,x+.18,v+.083,1.65,4.82,stone);
    for(const z of [1.65,3.91,4.66])box(x,v-.12,x+.25,v+.12,z,z+.16,stone);
  }
  if(!light) {
    for(let j=0;j<50;j++) {
      const v=y+((j*.721)%1)*4.65,z=1.98+(j*.618%1)*7.09;
      if(Math.abs(v-c)<1.7)continue;
      const u=x+1.268;
      quad(at(u,v,z),at(u,v+.28,z),at(u,v+.28,z+.08),at(u,v,z+.08),j%2?0x784332:0x9c5440);
    }
  }
  for(let j=0;j<10;j++) {
    const a=x+(j?1.37+(j-1)*.3:0),b=x+1.37+j*.3,h=(10-j)*.165;
    box(a,door-.88,b,door+.88,0,h,j%2?stone:0xbdaf99);
    step(a,door-.88,b,door+.88,h);
    for(const side of [-1,1]) {
      const m=door+side*.975;
      box(a,m-.095,b,m+.095,0,h+.61,stone);
    }
  }
  for(const sign of [-1,1]) {
    const m=door+sign*.975;
    solid(x,m-.095,x+4.07,m+.095,2.26);
  }
  box(x+4.07,door-.88,39.449,door+.88,0,.044,0x968674);
  for(const [a,b] of [[y,door-.99],[door+.99,Y]]) {
    box(x+1.25,a,38.79,b,0,.042,0x65733d);
    box(38.79,a,39.06,b,0,.34,stone);
    solid(38.79,a,39.06,b,.34);
  }

  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
  g.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89});
  confidence?.patch(mat);
  const mesh=new THREE.Mesh(g,mat);
  mesh.name='context:fair:'+id;
  mesh.castShadow=mesh.receiveShadow=true;
  return {pieces:[mesh],footprints,decks,
    source_ids:['inland_architect_1888_02_keith_plate','sanborn_1911_chicago_v3_sheet_28',
      'levy_1812_prairie_photo','chicagology_1812_wheeler_c1955_photo'],
    note:'Twelve steps lead to Keith’s loggia. Next south is the George H. Wheeler House at 1812, a simplified reconstruction from earlier and later photographs. Sanborn shows two brick garages in 1911. Their survival in July 1933, details of the yards and finishes are uncertain.'};
}
