// Official Guide pp. 143–144, 195. Local +x points toward the tractor,
// +y to the driver's left. Distances and paint are estimates from the plate.
import { busService } from './bus-service-1933.js';
import * as THREE from 'three';
import { signWriter } from './exhibition-signs-1933.js';

const navy='#183655', blue='#335b81', ivory='#fff3d5', silver='#c5c6bb',
  iron='#34373a', tyre='#1b1d20', glass='#183042', leather='#8d4937';

// Rigid parts on one skinned coach keep the fleet at one draw per bus.
// The two saloon axles roll together, the power unit steers at the hitch,
// and each steering wheel pivots about its own hub.
function coachMesh(geometry,material) {
  const mesh=new THREE.SkinnedMesh(geometry,material);
  const parts=Array.from({length:5},()=>new THREE.Bone());
  const [saloon,tractor,rear,near,far]=parts;
  mesh.add(saloon);
  saloon.add(tractor,rear);
  tractor.position.x=4.18;
  rear.position.set(-5.51,.383,0);
  tractor.add(near,far);
  near.position.set(2.20,.475,-1.118);
  far.position.set(2.20,.475,1.118);
  const axle=new THREE.Bone();
  parts.push(axle);
  saloon.add(axle);
  axle.position.set(3.44,.383,0);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(parts));
  geometry.addEventListener('dispose',()=>mesh.skeleton.dispose());
  // All steering angles fit inside the same conservative culling sphere.
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.34,0),8.2);
  mesh.roll=(metres,turn)=>{
    rear.rotation.z=axle.rotation.z=-metres/.383;
    tractor.rotation.y=turn;
    for(const hub of [near,far])hub.rotation.set(0,turn*.72,-metres/.475,'YXZ');
  };
  return mesh;
}

function builder(light) {
  const xyz=[], rgb=[], colors=new Map();
  let bone=0,rigged=false;
  const joints=[],weights=[];
  function point([x,y,z],c) {
    if (!colors.has(c)) colors.set(c,new THREE.Color(c));
    xyz.push(x,z,-y);
    if(rigged){
      joints.push(bone,0,0,0);
      weights.push(1,0,0,0);
    }
    colors.get(c).toArray(rgb,rgb.length);
  }
  function tri(a,b,c,tint) { for(const p of [a,b,c]) point(p,tint); }
  function quad(a,b,c,d,tint) { tri(a,b,c,tint); tri(c,d,a,tint); }
  const word=signWriter(0,{light,vertex:([x,y],z,c)=>point([x,y,z],c)});
  // Connect transverse sections. The middle two points on each side of
  // the coach roof turn the canvas down over the open passenger bays.
  function hull(rows,tint,edge) {
    for(let r=0;r<rows.length;r++) {
      const a=rows[r],b=rows[r+1];
      for(let i=0;i<a.length;i++) {
        const j=(i+1)%a.length;
        if(b) quad(a[i],a[j],b[j],b[i],edge?.(r,i) ?? tint);
        if(i>0 && j && (!r || !b)) tri(a[0],a[b?j:i],a[b?i:j],tint);
      }
    }
  }
  function box(x,y,z,l,w,h,c) {
    hull([-1,1].map(k=>[[-1,1],[-1,-1],[1,-1],[1,1]].map(([u,v])=>
      [x+k*l/2,y+u*w/2,z+v*h/2])),c);
  }
  function body(c,rows,edge) {
    hull(rows.map(([x,w,z,h,r])=>[[-w+r,h],[-w,h-r],[-w,z],[w,z],[w,h-r],[w-r,h]].map(([u,v])=>[x,u,v])),c,edge);
  }
  function disc(x,y,z,r,d,c,front=false) {
    const steps=r<.2 ? (light?8:10) : (light?10:16);
    const ring=offset=>Array.from({length:steps},(_,i)=>{
      const t=i*2*Math.PI/steps, u=r*Math.sin(t), v=r*Math.cos(t);
      return front ? [x+offset,y-u,z+v] : [x+u,y+offset,z+v];
    });
    hull([ring(-d/2),ring(d/2)],c);
  }
  function coach() {
    rigged=true;
    box(-1.5,0,.39,11.56,2.41,.29,navy);
    box(-1.5,0,.56,11.62,2.44,.08,'#ad8765');
    box(-1.5,0,1.15,10.82,.22,.85,leather);
    for(const k of [-1,1]) {
      box(-1.5,.33*k,.97,10.84,.48,.16,'#b26745');
      box(-1.5,.29*k,.76,10.63,.19,.27,iron);
    }
    box(-1.5,0,1.59,10.85,.25,.052,silver);
    box(-1.5,0,2.27,10.92,.09,.115,silver);
    if(!light) for(const x of [-5.3,-1.5,2.3]) box(x,0,1.92,.058,.058,.74,silver);
    // The open bays expose the seat seams, floor planks and canopy ribs.
    // Recess the timber joints below the top of the leather seat.
    if(!light){
      for(let i=1;i<19;i++){
        const x=-6.92+10.84*i/19;
        for(const k of [-1,1]){
          quad([x-.009*k,.1*k,1.052],[x+.009*k,.1*k,1.052],[x+.009*k,.569*k,1.052],[x-.009*k,.569*k,1.052],'#74331e');
          // The stitch belongs on the cushion surface. An inset box
          // disappears entirely behind the leather.
          const seam=(u,h)=>[x+u*k,.112*k,h];
          quad(seam(-.006,1.055),seam(-.006,1.555),seam(.006,1.555),seam(.006,1.055),'#693322');
        }
      }
      for(let i=0;i<9;i++)box(-6.8+i*1.325,0,2.318,.04,2.49,.03,'#967c5b');
    }
    for(const k of [-1,1]){
      box(-1.5,k*.553,1.018,10.81,.04,.024,'#d3936b');
      for(let j=1;j<=5;j++)box(-1.5,k*(.39+j*.15),.601,10.87,.009,.004,'#725234');
      box(-1.5,k*1.209,.463,11.54,.021,.027,silver);
    }
    // Tapered fairings at both ends shelter the first and last benches.
    for(const k of [-1,1]) {
      const x=-1.5+k*5.59;
      body(ivory,[[x-.14,1.24,.54,2.61,.26],[x+.14,1.24,.54,2.61,.26]]);
      box(x,0,1.24,.31,2.5,.068,navy);
      if (!light) box(x,0,.72,.32,2.5,.038,blue);
    }
    // Guide p. 143. Sweep the sheet metal from each end wall up
    // into the eaves, keeping the curved openings below it clear.
    for(const end of [-1,1]) for(const k of [-1,1]){
      const edge=(d,h,y)=>[-1.5+end*(5.47-d),k*y,h];
      const lip=[[0,1.49],[.058,1.82],[.218,2.08],[.45,2.24],[.76,2.33]];
      for(let j=1;j<lip.length;j++){
        const [a,b]=lip[j-1],[c,d]=lip[j];
        const outside=[edge(a,b,1.272),edge(c,d,1.272),edge(c,2.36,1.272),edge(a,2.36,1.272)];
        const inside=[edge(a,b,1.216),edge(c,d,1.216),edge(c,2.36,1.216),edge(a,2.36,1.216)];
        const rim=[outside[0],inside[0],inside[1],outside[1]];
        const visible=end===k;
        quad(...(visible?outside:outside.reverse()),ivory);
        quad(...(visible?inside.reverse():inside),'#d5c6ab');
        quad(...(visible?rim:rim.reverse()),silver);
      }
    }
    box(-7.24,0,.91,.065,2.46,.18,blue);
    for(const k of [-1,1]) {
      disc(-7.284,k*.98,.91,.069,.048,'#a2392d',true);
      box(-1.5,.96*k,2.23,10.9,.045,.055,silver);
      for(const x of [-3.49,.49]) {
        box(x,1.08*k,.32,1.32,.48,.105,iron);
        box(x,1.08*k,.388,1.33,.5,.03,silver);
      }
    }
    const roof=Array.from({length:37},(_,i)=>-7.28+11.56*i/36);
    hull(roof.map(x=>[[-1,2.68],[-1.18,2.64],[-1.28,2.53],[-1.3,2.33],
      [1.3,2.33],[1.28,2.53],[1.18,2.64],[1,2.68]].map(([u,v])=>[x,u,v])),
      ivory,(i,j)=>j===3?'#c9b591':i>1 && i<34 && i%2 && j!==7 ? blue : ivory);
    // Low saloon sides with open step wells and paired hounds.
    for(const k of [-1,1]) for(const x of [-5.48,-1.5,2.48]) {
      const y=1.19*k;
      box(x,y,.79,2.59,.096,.44,blue);
      box(x,y,1.22,2.59,.1,.43,ivory);
      box(x,y,1.45,2.65,.115,.05,navy);
      // The dark paint rises under the leading hound. The two
      // silhouettes run toward the tractor on the same sloping line.
      const band=(a,h)=>[x+a,1.243*k,h];
      const wave=[[-1.285,1.035],[-.97,1.025],[-.68,1.045],[-.35,1.095],
        [.03,1.165],[.34,1.195],[.61,1.182],[.94,1.13],[1.285,1.055]];
      for(let j=1;j<wave.length;j++){
        const a=wave[j-1],b=wave[j];
        const paint=[band(a[0],.973),band(b[0],.973),band(...b),band(...a)];
        quad(...(k<0?paint:paint.reverse()),blue);
      }
      for(const s of [-1,1]) {
        box(x+1.29*s,y,1.46,.055,.064,1.82,silver);
        const mark=(u,v)=>[x+.6*s+u,k*1.246,1.267+s*.065+v+u*.064];
        function flash(ax,az,bx,bz,cx,cz,dx,dz) {
          const p=[mark(ax,az),mark(bx,bz),mark(cx,cz),mark(dx,dz)];
          quad(...(k<0?p:p.reverse()),navy);
        }
        flash(-.23,-.032,.135,-.049,.235,.029,-.185,.074);
        flash(-.54,.047,-.45,.014,-.175,.026,-.185,.064);
        flash(.065,.003,.31,.03,.284,.089,.197,.057);
        flash(.267,.042,.427,.026,.434,.05,.285,.084);
        flash(-.51,-.087,-.37,-.085,-.119,.01,-.224,.047);
        flash(.094,-.04,.41,-.09,.456,-.067,.196,.002);
      }
    }
    // Front power unit. Split swept windscreen, round bonnet vents,
    // upright radiator and individual bezels on either side.
    bone=1;
    body(blue,[[4.45,.72,.29,.87,.14],[4.77,1.09,.24,1.27,.20],
      [5.47,1.15,.23,1.41,.15],[6.79,1.04,.22,1.29,.18],[7.42,.72,.31,1.2,.19]]);
    body(ivory,[[4.47,.82,1.06,1.74,.22],[4.7,.91,1.19,1.99,.18],
      [4.91,.94,1.22,2.04,.13],[5.42,.92,1.32,2.07,.09],[6.15,.89,1.32,1.43,.04]],
      (i,j)=>j!==2 && i===3 ? glass : ivory);
    // Curved quarter lights and the sill below the cab windows.
    for(const k of [-1,1]){
      const arc=[[4.71,.927,1.52],[4.736,.93,1.687],[4.8,.94,1.798],[4.91,.95,1.91],
        [5.125,.944,1.975],[5.4,.935,1.977],[5.995,.912,1.492]];
      for(let j=1;j<arc.length;j++){
        const [x1,w1,h1]=arc[j-1], [x2,w2,h2]=arc[j];
        const pane=[[x1,w1*k,1.475],[x2,w2*k,1.475],[x2,w2*k,h2],[x1,w1*k,h1]];
        quad(...(k<0?pane:pane.reverse()),glass);
      }
      box(5.32,k*.937,1.458,1.32,.049,.062,ivory);
    }
    for(const j of [-1,0,1]) {
      const y=.804*j;
      quad([6.16,y-.032,1.435],[6.16,y+.032,1.435],[5.41,y+.032,2.09],[5.41,y-.032,2.09],silver);
    }
    box(4.38,0,.48,.72,1.06,.25,iron);
    box(7.43,0,.79,.071,.72,.83,silver);
    box(7.475,0,.79,.04,.65,.77,tyre);
    if(!light) for(let i=-4;i<=4;i++) box(7.502,i*.066,.79,.02,.022,.73,silver);
    box(7.48,0,.34,.14,1.82,.09,silver);
    for(const k of [-1,1]) {
      bone=1;
      disc(7.405,k*.57,.86,.136,.125,silver,true);
      disc(7.48,k*.57,.86,.102,.035,'#ffebaf',true);
      if (!light) for(let i=0;i<3;i++) disc(6.02+i*.294,k*(1.116-i*.024),1.023,.08,.072,tyre);
      for(const x of [-5.51,3.44,6.38]) {
        bone=x<0?2:x<6?5:k>0?3:4;
        const r=x===6.38?.475:.383;
        disc(x,k*1.118,r,r,.25,tyre);
        disc(x,k*1.25,r,r*.58,.054,silver);
        disc(x,k*1.287,r,r*.35,.041,navy);
        if(!light) disc(x,k*1.316,r,r*.23,.035,silver);
        // Contrasting wheel studs travel with the disc in both tiers.
        for(let i=0;i<6;i++){
          const angle=i*Math.PI/3,dx=Math.cos(angle),dz=Math.sin(angle);
          const mark=(a,b)=>[x+r*(a*dx-b*dz),k*1.311,r+r*(a*dz+b*dx)];
          quad(mark(.235,.03*k),mark(.325,.03*k),mark(.325,-.03*k),mark(.235,-.03*k),silver);
        }
      }
    }
  }
  function loading(label,side) {
    const y=side*3.46;
    // The destination boards are interpretive. Both faces are readable.
    const x=-5.8;
    box(x,y,1.75,.105,.105,1.23,navy);
    box(x,y,2.54,.14,2.42,.79,ivory);
    box(x,y,2.54,.154,2.34,.71,navy);
    for(const k of [-1,1]) for(const [line,z,h,w] of [[label,2.56,.24,2.08],['BUS 10C',2.29,.17,1.14]])
      word({xy:(u,d)=>[x+k*(.078+d),y+k*u]},line,-w/2,z,h,ivory,{inlay:true,depth:.012,width:w,gap:.038});
    // Dime turnstile and rope queue. Leave both ends of the queue open.
    box(x,y,.57,.31,.27,1.14,blue);
    box(x,y,1.14,.33,.31,.08,silver);
    box(x,y,1.25,.16,.18,.18,iron);
    for(const k of [-1,1]) {
      box(x+.56*k,y,.94,1.12,.047,.052,silver);
      box(x,y+.56*k,.94,.053,1.12,.048,silver);
    }
    for(let i=0;i<=4;i++) {
      const t=-3.2+i*2;
      box(t,y,.035,.3,.3,.07,iron);
      box(t,y,.54,.058,.058,1.04,navy);
      box(t,y,1.09,.084,.084,.082,silver);
      if(i) for(const s of [-1,1]) {
        const a=t-1,b=a+s;
        hull([[a,.86],[b,1.04]].sort(([p],[q])=>p-q).map(([u,v])=>
          [[u,y-.021,v+.019],[u,y-.021,v-.019],[u,y+.021,v-.019],[u,y+.021,v+.019]]),iron);
      }
    }
  }
  function fence(length) {
    const m=Math.ceil(length/3);
    for(let i=0;i<=m;i++) box((i/m-.5)*length,0,.54,.085,.085,1.08,iron);
    for(const z of [.33,.66,1]) box(0,0,z,length,.06,.048,silver);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    if(rigged){
      g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
      g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    }
    g.computeVertexNormals();
    return g;
  }
  return {coach,loading,fence,finish,quad};
}

export function addFairBuses(result,ground,confidence,detail,doc) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65});
  confidence?.patch(material);
  const cache=new Map(), sites=[], service=busService(ground);
  function place(id,label,note,e,n,b,shape,args,rects) {
    const key=[shape,...args].join(':');
    if(!cache.has(key)) {
      const draw=builder(detail==='light');
      draw[shape](...args);
      cache.set(key,draw.finish());
    }
    const piece=shape==='coach'?coachMesh(cache.get(key),material):new THREE.Mesh(cache.get(key),material);
    const a=b*Math.PI/180;
    const z=ground(e,n)+.082;
    piece.position.set(e,z,-n);
    piece.rotation.y=Math.PI/2-a;
    piece.castShadow=piece.receiveShadow=true;
    piece.name='greyhound_'+id;
    const site={id:piece.name,label,note,confidence:'reconstructed',
      source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress','century_progress_visitor_guide_june_1933']};
    sites.push(site);
    result.pieces.push({piece,pick:()=>site});
    rects.forEach(([x,y,w,d,h],i)=>{
      const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>{
        const t=x+p*w/2,u=y+q*d/2;
        return [e+t*Math.sin(a)-u*Math.cos(a), n+t*Math.cos(a)+u*Math.sin(a)];
      });
      result.footprints.push({id:site.id+':'+i,pts,top:z+h});
    });
    if(shape==='coach'){
      service.add(id,piece,result.footprints.at(-1));
      if(id==='terminal')piece.fairService=service;
    }
  }
  const fleet='The fair guide describes 60 specially built Greyhound auto-liners, each carrying up to 100 people. Passengers sat lengthwise facing out. The striped canopy and hounds follow the guide photograph. Paint colors, dimensions, stops and running times are estimates. The fare was ten cents.';
  const gate='In June the fair told visitors to use dime turnstiles. Southbound buses loaded to the right of the North Entrance. The island line departed to the east and ran by Adler Planetarium to the island end of Venetian Bridge. Signs, turnstile design and queue layout are interpretations.';
  for(const [id,route,side] of [
    ['terminal','SOUTH GATE',1],['loop','SOUTH GATE'],['bridge','ISLAND',-1],
    ['adler','ISLAND'],['venetian','NORTH GATE',-1],['stadium','SOUTH GATE'],
    ['transfer','SOUTH GATE',-1],['south','NORTH GATE',1]
  ]) {
    const {e,n,heading:b}=service.stops.find(stop=>stop.key===id).pose;
    place(id,'Greyhound auto-liner · '+route,fleet,e,n,b,'coach',[],[[0,0,15.1,2.68,2.68]]);
    if(side) place(id+'_stop','Greyhound boarding · '+route,gate,e,n,b,'loading',[route,side],
      [[-5.8,side*3.46,2.24,2.42,2.94],[.8,side*3.46,8.3,.3,1.14]]);
  }
  // Breaks at cross paths and beside existing lamps and benches.
  for(const [n,length] of [[-2552,19],[-2614,27],[-2676,31],[-2738,38]]) {
    const b=n<-2702?181:178.44;
    const center=1883.7+(n+2701.87)*(b===181?.0172:-.02726);
    for(const k of [-1,1]) place('rail_'+(-n)+'_'+k,'Greyhound through lane',
      'The guide describes a fenced speed lane with intermediate stops between the North and South entrances. These sections follow the rapid transit lane on the April map. The railing profile is estimated.',
      center+4.14*k,n,b,'fence',[length],[[0,0,length+.1,.1,1.08]]);
  }
  if(doc?.north_bridge){
    const lane=builder(detail==='light');
    service.pave(lane.quad);
    const piece=new THREE.Mesh(lane.finish(),material);
    piece.name='context:fair:auto-liner-lanes';
    piece.receiveShadow=true;
    const site={id:'greyhound_lane',label:'Greyhound bus routes',
      note:'The Guide marks two routes. Lane widths, the turnarounds and the precise path between buildings are reconstructed.',
      source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress'],confidence:'reconstructed'};
    sites.push(site);
    result.pieces.push({piece,pick:()=>site});
  }
  return sites;
}
