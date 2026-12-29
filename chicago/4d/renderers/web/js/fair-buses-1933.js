// Official Guide pp. 143–144, 195. Local +x points toward the tractor,
// +y to the driver's left. Distances and paint are estimates from the plate.
import { busService } from './bus-service-1933.js';
import { smoothRuns } from './smooth-normals.js';
import * as THREE from 'three';
import {nearRange} from './reach-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { BUS_HITCH, BUS_WHEEL, busRim, busSteer } from './bus-wheel-1933.js';
import { applySurface1933, surfaceCodes, ENAMEL, RUBBER, METAL, GLASS, FABRIC, PLAIN, ASPHALT } from './ground-materials-1933.js';

const navy='#183655', blue='#335b81', ivory='#fff3d5', silver='#c5c6bb',
  iron='#34373a', tyre='#1b1d20', leather='#8d4937';
const BUS_SURFACES=new Map([[navy,ENAMEL],[blue,ENAMEL],[ivory,ENAMEL],[iron,ENAMEL],
  [tyre,RUBBER],[silver,METAL],['#ffebaf',GLASS],[leather,FABRIC]].map(([hex,code])=>[parseInt(hex.slice(1),16),code]));

// Rigid parts on one skinned coach keep the fleet at one draw per bus.
// The two saloon axles roll together, the power unit steers at the hitch,
// and each steering wheel pivots about its own hub.
function coachMesh(geometry,material) {
  const mesh=new THREE.SkinnedMesh(geometry,material);
  const parts=Array.from({length:5},()=>new THREE.Bone());
  const wheel=new THREE.Bone();
  const [saloon,tractor,rear,near,far]=parts;
  mesh.add(saloon);
  saloon.add(tractor,rear);
  tractor.position.x=BUS_HITCH;
  rear.position.set(-5.51,.383,0);
  tractor.add(near,far);
  near.position.set(2.20,.475,-1.118);
  far.position.set(2.20,.475,1.118);
  const axle=new THREE.Bone();
  parts.push(axle);
  saloon.add(axle);
  axle.position.set(3.44,.383,0);
  // T-4390: the driver's wheel, turning on its column in the tractor's cab.
  const [wx,wy,wz]=BUS_WHEEL.hub, column=new THREE.Vector3(BUS_WHEEL.axis[0],BUS_WHEEL.axis[2],-BUS_WHEEL.axis[1]);
  parts.push(wheel);
  tractor.add(wheel);
  wheel.position.set(wx-BUS_HITCH,wz,-wy);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(parts));
  geometry.addEventListener('dispose',()=>mesh.skeleton.dispose());
  // All steering angles fit inside the same conservative culling sphere.
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.34,0),8.2);
  mesh.roll=(metres,turn)=>{
    rear.rotation.z=axle.rotation.z=-metres/.383;
    tractor.rotation.y=turn;
    wheel.quaternion.setFromAxisAngle(column,busSteer(turn));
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
  function hull(rows,tint,edge,tip=tint,base=tint) {
    for(let r=0;r<rows.length;r++) {
      const a=rows[r],b=rows[r+1];
      for(let i=0;i<a.length;i++) {
        const j=(i+1)%a.length;
        const color=b && (edge?.(r,i) ?? tint);
        if(b && color!==false) quad(a[i],a[j],b[j],b[i],color);
        if(i>0 && j && (!r || !b) && (b?base:tip)) tri(a[0],a[b?j:i],a[b?i:j],b?base:tip);
      }
    }
  }
  function box(x,y,z,l,w,h,c) {
    hull([-1,1].map(k=>[[-1,1],[-1,-1],[1,-1],[1,1]].map(([u,v])=>
      [x+k*l/2,y+u*w/2,z+v*h/2])),c);
  }
  // T-4447: each top corner is a quarter round (four steps, two on Light), not a bevel.
  // T-4589: three steps on Light. Two turned 45 degrees a step, past the 32 the smoothing
  // joins, so a phone showed two flat chamfers along every roof edge.
  function body(c,rows,edge) {
    const n=light?3:4,arc=a0=>Array.from({length:n+1},(_,i)=>a0+Math.PI/2*i/n);
    hull(rows.map(([x,w,z,h,r])=>[
      ...arc(Math.PI/2).map(a=>[-w+r+r*Math.cos(a),h-r+r*Math.sin(a)]),
      [-w,z],[w,z],
      ...arc(0).map(a=>[w-r+r*Math.cos(a),h-r+r*Math.sin(a)])].map(([u,v])=>[x,u,v])),c,edge);
  }
  // Side vents use both caps. A lamp's back cap is embedded in the
  // bonnet, bezel or tail plate. Omit those hidden faces on all 14 buses.
  function disc(x,y,z,r,d,c,face=0) {
    const steps=12;   // T-4589: 8 and 10 sides turned 45 and 36 degrees a side and showed their flats
    const ring=offset=>Array.from({length:steps},(_,i)=>{
      const t=i*2*Math.PI/steps, u=r*Math.sin(t), v=r*Math.cos(t);
      return face ? [x+offset,y-u,z+v] : [x+u,y+offset,z+v];
    });
    hull([ring(-d/2),ring(d/2)],c,null,face<0?null:c,face>0?null:c);
  }
  // T-4792. The lamp shell starts just inside the bonnet. Roll the
  // plated lip back to the glass and crown the lens inside that rim.
  function headlamp(y) {
    const rings=[[7.415,.136,silver]];
    if(!light) rings.push([7.46,.136,silver]);
    rings.push([7.488,.118,iron],[7.474,.102]);
    if(!light) rings.push([7.492,.076]);
    const at=(i,j)=>{
      const [x,r]=rings[i], angle=j*Math.PI/6;
      return [x,y-r*Math.sin(angle),.86+r*Math.cos(angle)];
    };
    for(let j=0;j<12;j++) {
      const next=(j+1)%12, last=rings.length-1;
      for(let i=0;i<last;i++)
        quad(at(i,j),at(i,next),at(i+1,next),at(i+1,j),rings[i][2] ?? '#c9af7b');
      tri(at(last,j),at(last,next),[7.4975,y,.86],'#ffebaf');
    }
  }
  // Revolve a single profile from the inner tyre wall into the raised hub.
  // Sharing the boundaries removes hidden caps beneath the wheel trim.
  function wheel(x,k,r) {
    const profile=[[.993,1,tyre],[1.243,1,tyre],[1.26,.58,silver],[1.287,.35,navy]];
    if(!light) profile.push([1.308,.23,silver]);
    const n=light?12:16;   // T-4589: 12 on Light; a 10-sided wheel showed as a decagon on a phone
    const rings=profile.map(([y,d])=>Array.from({length:n},(_,i)=>{
      const a=k*i*2*Math.PI/n;
      return [x+r*d*Math.sin(a),k*y,r*(1+d*Math.cos(a))];
    }));
    hull(rings,tyre,i=>profile[i][2],profile.at(-1)[2]);
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,dx=Math.cos(angle),dz=Math.sin(angle);
      // Follow the slope between the navy recess and the hub.
      const mark=(a,b)=>{
        const y=1.291+(light?0:(.35-a)*(.021/.12));
        return [x+r*(a*dx-b*dz),k*y,r+r*(a*dz+b*dx)];
      };
      quad(mark(.235,.03*k),mark(.325,.03*k),mark(.325,-.03*k),mark(.235,-.03*k),silver);
    }
  }
  // T-4390: the driver is a person of the shared layer (fair-riders-1933.js), seated at BUS_WHEEL.seat
  // with both hands on this rim. The wheel turns on its own bone about its column; the controls and
  // the driving position are interpretations at the scale of the cab.
  function helm() {
    const [x,y,z]=BUS_WHEEL.hub;
    hull([0,.33].map(d=>[[-1,1],[-1,-1],[1,-1],[1,1]].map(([u,v])=>{
      const [a,,c]=BUS_WHEEL.axis; return [x+a*d-c*v*.018,y+u*.018,z+c*d+a*v*.018];})),iron);
    bone=6;
    box(x,y,z-.005,.027,.37,.024,silver);
    // Closed rim tilted up from the steering column.
    const steps=light?14:24;
    const rim=Array.from({length:steps},(_,i)=>{
      const a=i*2*Math.PI/steps;
      return [[-.014,0],[.012,-.012],[.012,.012]].map(([r,d])=>busRim(a,BUS_WHEEL.r+r).map((v,k)=>v+d*BUS_WHEEL.axis[k]));
    });
    for(let i=0;i<steps;i++)for(let j=0;j<3;j++){
      const a=rim[i],b=rim[(i+1)%steps],k=(j+1)%3;
      quad(a[j],b[j],b[k],a[k],iron);
    }
    bone=1;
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
      for(let j=1;j<=5;j++){
        const y=k*(.39+j*.15), joint=(x,d)=>[x,y+d,.603];
        quad(joint(-6.935,-.005),joint(3.935,-.005),joint(3.935,.005),joint(-6.935,.005),'#725234');
      }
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
      disc(-7.284,k*.98,.91,.069,.048,'#a2392d',-1);
      box(-1.5,.96*k,2.23,10.9,.045,.055,silver);
      for(const x of [-3.49,.49]) {
        box(x,1.08*k,.32,1.32,.48,.105,iron);
        box(x,1.08*k,.388,1.33,.5,.03,silver);
      }
    }
    // Keep all 16 blue stripes at the original pitch. The unstriped
    // ivory at either end needs only its two boundary rings.
    const roof=[0,...Array.from({length:32},(_,i)=>i+3),36];
    // T-4447: the rolled edges in finer steps (six on Full, three on Light).
    const m=light?3:6,roll=Array.from({length:m+1},(_,i)=>{
      const a=Math.PI/2*(1+i/m),c=Math.cos(a),q=Math.sin(a);
      return [-1+.3*Math.sign(c)*Math.abs(c)**.85,2.33+.35*q**.85];
    });
    hull(roof.map(station=>[...roll,...roll.map(([u,v])=>[-u,v]).reverse()].map(([u,v])=>[-7.28+11.56*station/36,u,v])),
      ivory,(i,j)=>j===m||j===2*m+1 ? false : roof[i]%2 ? blue : ivory);
    // Only the rolled edges are striped. Span the flat, solid-colour
    // middle and underside in one piece each.
    quad([-7.28,-1,2.68],[4.28,-1,2.68],[4.28,1,2.68],[-7.28,1,2.68],ivory);
    quad([-7.28,1.3,2.33],[4.28,1.3,2.33],[4.28,-1.3,2.33],[-7.28,-1.3,2.33],'#c9b591');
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
    body(blue,[[4.45,.72,.29,.87,.14],[4.55,.93,.27,1.1,.17],[4.77,1.09,.24,1.27,.20],
      [5.47,1.15,.23,1.41,.15],[5.72,1.129,.228,1.387,.156],[6.79,1.04,.22,1.29,.18],[7.1,.95,.24,1.26,.19],[7.3,.84,.27,1.23,.19],[7.42,.72,.31,1.2,.19]],
      (r,i)=>i===2*(light?3:4)+3 && r>1 && r<4 ? false : blue);
    // The guide shows daylight through the split screen and arched side
    // lights. Model the framing around open apertures in both detail tiers.
    body(ivory,[[4.47,.82,1.06,1.47,.08],[4.7,.93,1.19,1.47,.04],
      [5.42,.92,1.32,1.47,.04],[5.72,.908,1.32,1.47,.04],[6.15,.89,1.32,1.47,.04]],
      (r,i)=>i===2*(light?3:4)+3 && (r===1 || r===2) ? false : ivory);
    body(ivory,[[4.47,.82,1.45,1.74,.16],[4.71,.93,1.45,1.99,.13]]);
    body(ivory,[[4.7,.93,1.84,1.99,.11],[4.91,.94,1.94,2.04,.09],
      [5.42,.92,1.99,2.07,.07]]);
    for(const k of [-1,1]){
      const arc=[[4.7,1.48,1.875],[4.74,1.69,1.89],[4.8,1.80,1.92],
        [4.91,1.91,1.96],[5.125,1.964,1.99],[5.42,1.985,2.012]];
      for(let j=1;j<arc.length;j++){
        const [a,b,c]=arc[j-1],[d,e,f]=arc[j];
        const lip=(x,z)=>[x,k*(.942-(x-4.7)*.027),z];
        const rim=[lip(a,b),lip(d,e),lip(d,f),lip(a,c)];
        quad(...(k<0?rim:rim.reverse()),ivory);
      }
      box(5.32,k*.937,1.458,1.32,.049,.062,ivory);
    }
    for(const j of [-1,0,1]) {
      hull([[5.385,.882,2.021],[6.13,.855,1.455]].map(([x,w,h])=>
        [[-1,1],[-1,-1],[1,-1],[1,1]].map(([u,v])=>[x,w*j+u*.036,h+v*.051])),j?ivory:silver);
    }
    // T-4390: the cab is open inside its coaming, so the driver sits in it whole: walls and floor
    // seen from within, a bench across it, and the dash his steering column goes down into.
    hull([[4.7,.89],[5.42,.88],[5.72,.868]].map(([x,w])=>
      [[x,w,1.47],[x,w,.6],[x,-w,.6],[x,-w,1.47]]),iron,(r,i)=>i===3?false:iron);
    box(4.97,0,.965,.5,1.62,.25,leather);
    box(4.76,0,1.27,.1,1.62,.42,leather);
    helm();
    box(4.38,0,.48,.72,1.06,.25,iron);
    box(7.43,0,.79,.071,.72,.83,silver);
    box(7.475,0,.79,.04,.65,.77,tyre);
    // The folded grille bars reach both rails. Only the backs are
    // buried in the dark radiator, so cap the exposed tips.
    for(let i=-4;i<=4;i++) {
      const y=i*.066;
      const edge=(u,h)=>[u?7.494:7.512,y+.016*u,h];
      for(const u of [-1,0])
        quad(edge(u,.405),edge(u+1,.405),edge(u+1,1.175),edge(u,1.175),silver);
      tri(edge(1,.405),edge(0,.405),edge(-1,.405),silver);
      tri(edge(-1,1.175),edge(0,1.175),edge(1,1.175),silver);
    }
    box(7.48,0,.34,.14,1.82,.09,silver);
    for(const k of [-1,1]) {
      bone=1;
      headlamp(k*.57);
      if (!light) for(let i=0;i<3;i++) disc(6.02+i*.294,k*(1.116-i*.024),1.023,.08,.072,tyre);
      for(const x of [-5.51,3.44,6.38]) {
        bone=x<0?2:x<6?5:k>0?3:4;
        const r=x===6.38?.475:.383;
        wheel(x,k,r);
      }
    }
  }
  function loading(label,y) {
    // The destination boards are interpretive. Both faces are readable.
    const x=-5.8;
    box(x,y,1.75,.105,.105,1.23,navy);
    box(x,y,2.54,.14,2.42,.79,ivory);
    box(x,y,2.54,.154,2.34,.71,navy);
    for(const k of [-1,1]) for(const [line,z,h,w] of [[label,2.56,.24,2.08],['BUS 10C',2.29,.17,1.14]])
      word({xy:(u,d)=>[x+k*(.078+d),y+k*u]},line,-w/2,z,h,ivory,{inlay:true,depth:.012,width:w,gap:.038});
    // T-4685. A dime turnstile (Bartley, June p. 9). Estimated coin
    // receiver on the approach side, above the sweep of the four arms.
    box(x,y,.075,.41,.38,.15,iron);
    box(x,y,.59,.31,.27,1.00,blue);
    box(x,y,.94,.37,.33,.16,navy);
    for(const k of [-1,1]) {
      box(x+.35*k,y,.94,.70,.047,.052,silver);
      box(x,y+.35*k,.94,.053,.70,.048,silver);
    }
    box(x,y,1.095,.35,.31,.066,silver);
    box(x,y-.145,1.234,.30,.25,.25,navy);
    box(x,y-.145,1.364,.32,.27,.03,silver);
    box(x,y-.203,1.38,.048,.009,.003,tyre);
    box(x,y-.276,1.246,.23,.018,.144,ivory);
    word({xy:(u,d)=>[x+u,y-.285-d]},'10C',-.094,1.204,.081,navy,
      {inlay:true,depth:.003,width:.188,gap:.012});
    if(!light) {
      box(x,y-.145,.51,.236,.028,.53,navy);
      box(x+.073,y-.171,.646,.043,.027,.07,silver);
      box(x+.073,y-.186,.647,.009,.005,.034,iron);
    }
    // The guide p. 143 shows slim dark posts, broad feet and a
    // shallow droop between rope attachments beside the open coach.
    for(let i=0;i<=4;i++) {
      const t=-3.2+i*2;
      box(t,y,.022,.3,.3,.044,iron);
      box(t,y,.543,.046,.046,1.01,iron);
      box(t,y,1.048,.072,.072,.066,iron);
      if(!light) {
        box(t,y,.069,.105,.105,.05,iron);
        box(t,y,1.008,.065,.065,.028,silver);
      }
      if(!i)continue;
      const steps=light?2:6;
      hull(Array.from({length:steps+1},(_,j)=>{
        const d=2*j/steps-1,u=t-1+d,v=.905+.102*d*d;
        return [[u,y-.013,v+.013],[u,y-.013,v-.013],[u,y+.013,v-.013],[u,y+.013,v+.013]];
      }),iron);
    }
  }
  function fence(length,sharedPost=false) {
    const m=Math.ceil(length/3);
    for(let i=sharedPost?1:0;i<=m;i++) box((i/m-.5)*length,0,.54,.085,.085,1.08,iron);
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
    smoothRuns(g,[[0,xyz.length/3,32]]); // T-4447: noses and roofs shade round
    // T-4451: the coats glossy, the tyres rubber, the brightwork plated, the seats leather.
    return surfaceCodes(g,BUS_SURFACES,PLAIN);
  }
  return {coach,loading,fence,finish,quad};
}

/** The lanes' pull in the depth buffer (T-4719): stronger than the bands they are laid on, weaker
 *  than the inner drive and the walks laid over them. */
export const LANE_DEPTH_OFFSET=Object.freeze({factor:-1.1,units:-4});

export function addFairBuses(result,ground,confidence,detail,doc) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65});
  confidence?.patch(material);
  applySurface1933(material,{project:'object',codes:true,layer:ENAMEL,light:detail==='light',rough:1});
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
  const fleet='The fair guide describes 60 specially built Greyhound auto-liners, each carrying up to 100 people. Passengers sat lengthwise facing out. The striped canopy and hounds follow the guide photograph. The driver’s uniform, controls, paint colors, dimensions, stops and running times are estimates. The fare was ten cents.';
  const gate='In June the fair told visitors to use dime turnstiles. Southbound buses loaded to the right of the North Entrance. The island line departed to the east and ran by Adler Planetarium to the island end of Venetian Bridge. Signs, turnstile design and queue layout are interpretations.';
  const stadium='The Official Guide describes intermediate stops on the fenced mainland lane. A June account directs riders to dime turnstiles. The two boarding aprons beside Soldier Field, their exact locations, signs, gates and rail returns are reconstructed.';
  const pose=id=>service.stops.find(stop=>stop.key===id).pose;
  function boarding(id,route,queueY,advance=0,note=gate) {
    // Slide the North mainland queue along the coach to leave the
    // plaza circuit clear of the fare stand. Keep the step in place.
    const {e,n,heading:b}=pose(id), a=b*Math.PI/180;
    place(id+'_stop','Greyhound boarding · '+route,note,
      e+advance*Math.sin(a),n+advance*Math.cos(a),b,'loading',[route,queueY],
      [[-5.8,queueY,1.4,2.42,2.94],[.8,queueY,8.3,.3,1.14]]);
  }
  // Stops face the boarding opening on the right (local −y). At the
  // mainland termini keep the barrier outside the through promenade.
  for(const [id,route,queueY,advance=0] of [
    ['terminal','SOUTH GATE',-5.50,3],['loop','SOUTH GATE'],['bridge','ISLAND',-3.46],
    ['adler','ISLAND'],['venetian','NORTH GATE',-3.46],['stadium','SOUTH GATE'],
    ['transfer','SOUTH GATE',-3.46],['south','NORTH GATE',-5.35],
    // T-4575 (round-7 audit: "no Greyhound trailer buses"): six more of the guide's 60
    // coaches, starting at stops between the first eight (BUS-SERVICE.md).
    ['exhibits','SOUTH GATE'],['midway','SOUTH GATE'],['travel','SOUTH GATE'],
    ['motors','NORTH GATE'],['midway_back','NORTH GATE'],['enchanted','ISLAND']
  ]) {
    const {e,n,heading:b}=pose(id);
    place(id,'Greyhound auto-liner · '+route,fleet,e,n,b,'coach',[],[[0,0,15.1,2.68,2.68]]);
    if(queueY)boarding(id,route,queueY,advance);
  }
  // T-4755. Equip both directions, even though only the southbound
  // platform has a coach at the start. Use the existing boarding steps.
  const rope=3.46;
  boarding('stadium','SOUTH GATE',-rope,0,stadium);
  boarding('stadium_back','NORTH GATE',-rope,0,stadium);
  // Breaks at cross paths and beside existing lamps and benches.
  for(const [n,length] of [[-2552,19],[-2614,27],[-2676,31],[-2738,38]]) {
    const b=n<-2702?181:178.44;
    const center=1883.7+(n+2701.87)*(b===181?.0172:-.02726);
    for(const k of [-1,1]) {
      const stop=n===-2614 && k<0?'stadium':n===-2676 && k>0?'stadium_back':null;
      // End the east fence before the northbound dime turnstile.
      const cut=stop==='stadium_back'?8:0, run=length-cut;
      const a=b*Math.PI/180, u=Math.sin(a), v=Math.cos(a);
      const e=center+4.14*k+u*cut/2, north=n+v*cut/2;
      place('rail_'+(-n)+'_'+k,'Greyhound through lane',
        'The guide describes a fenced speed lane with intermediate stops between the North and South entrances. These sections follow the rapid transit lane on the April map. The railing profile is estimated.',
        e,north,b,'fence',[run],[[0,0,run+.1,.1,1.08]]);
      if(!stop)continue;
      // Turn from the northernmost post to the foot of the last
      // stanchion on the west, or just behind the fare arm on the east.
      const x=e-u*run/2, y=north-v*run/2;
      const p=pose(stop), along=k<0?4.96:-6.6;
      const de=p.e+p.u*along-p.v*rope-x, dn=p.n-p.v*along-p.u*rope-y;
      const span=Math.hypot(de,dn);
      place('rail_'+stop,'Greyhound boarding rail',stadium,
        x+de/2,y+dn/2,Math.atan2(de,dn)*180/Math.PI,'fence',[span,true],[[0,0,span+.1,.1,1.08]]);
    }
  }
  if(doc?.north_bridge){
    const lane=builder(detail==='light');
    service.pave(lane.quad);
    // T-4571: the lanes take the asphalt aggregate, not the coaches' plain paint.
    const laneGeo=lane.finish(); laneGeo.getAttribute('aSurface33').array.fill(ASPHALT+2);
    // T-4719: the lanes lie 9 mm over Leif Eriksen Drive's band (pulled toward the eye by a factor of 1)
    // and the parking fields (0.8), and under the inner drive and the walks (2, WALK_DEPTH_OFFSET).
    // Drawn in the coaches' unpulled paint they showed over the band only within some 12 m of the eye,
    // a grey striped wedge cut off at the band's triangle edges that moved as one walked. Pulled between
    // the layers under them and those over them, the order is the heights' at every distance.
    const laneMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,polygonOffset:true,
      polygonOffsetFactor:LANE_DEPTH_OFFSET.factor,polygonOffsetUnits:LANE_DEPTH_OFFSET.units});
    confidence?.patch(laneMaterial);
    applySurface1933(laneMaterial,{project:'object',codes:true,layer:ENAMEL,light:detail==='light',rough:1});
    const piece=new THREE.Mesh(laneGeo,laneMaterial);
    piece.name='context:fair:auto-liner-lanes';
    piece.receiveShadow=true;
    nearRange(piece,detail==='light'?400:700,{perAltitude:6});   // T-4609: paving 5 m wide, edge-on past this
    const site={id:'greyhound_lane',label:'Greyhound bus routes',
      note:'The Guide marks two routes. Lane widths, the turnarounds and the precise path between buildings are reconstructed.',
      source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress'],confidence:'reconstructed'};
    sites.push(site);
    result.pieces.push({piece,pick:()=>site});
  }
  return sites;
}
