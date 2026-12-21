// A Century of Progress, 1933. Keep the poles in their existing batches.
// Only the cloth moves. Positions in the vertex buffer lie on the fixed
// edge, from the head (v=0) to the foot or far end of a crossbar (v=1).
import * as THREE from 'three';
import { paintFlag } from './flags.js';
import { paintedOnce } from './canvas-release.js';
import { GUST_GLSL, uTownWind, uGustClock } from './wind-gust.js';
import { reducedMotion } from './motion.js';

function atlas(light) {
  if(typeof document==='undefined') return null;
  const cv=document.createElement('canvas'), w=light?256:512;
  cv.width=w; cv.height=w*2;
  const ctx=cv.getContext('2d');
  // Share the fort's bunting, seams, canvas headings and seeded wear.
  for(const [i,id] of ['fair_plain_1933','us_flag_48_star','us_flag_15_star_15_stripe'].entries()) {
    const flag=paintFlag(id,{width:w,seed:1933+i});
    ctx.drawImage(flag,0,i*w/2,w,w/2);
  }
  // Pageant grandstand, View Book. The stripe order shifts by two at
  // each standard. Twenty rows accommodate all four fourteen-band cuts.
  const colors=['#f4c033','#f4ead4','#387d89','#f4ead4','#e1a634','#234955','#fff8e6','#4585a7'];
  for(let j=0;j<20;j++) {
    ctx.fillStyle=colors[j%8];
    ctx.fillRect(0,Math.floor(w*(1.5+j/40)),w,Math.ceil(w/40)+1);
  }
  // The Pageant uses only horizontal bands. Share that row with Italy
  // without adding another texture or changing the US flags above it.
  const cloth=paintFlag('fair_plain_1933',{width:w,seed:1936});
  ctx.save();
  ctx.translate(w/2,1.5*w);
  ctx.scale(w/2,w/2);
  ctx.drawImage(cloth,0,0,1,1);
  ctx.globalCompositeOperation='multiply';
  ctx.fillStyle='#198458';ctx.fillRect(0,0,.335,1);
  ctx.fillStyle='#c62d34';ctx.fillRect(.665,0,.335,1);
  ctx.globalCompositeOperation='source-over';
  // Period tricolour with the Savoy arms. The print shows a device
  // on the pale central panel, too small to distinguish any crown.
  ctx.beginPath();
  ctx.moveTo(.336,.246);ctx.lineTo(.664,.246);ctx.lineTo(.664,.54);
  ctx.quadraticCurveTo(.664,.706,.5,.776);
  ctx.quadraticCurveTo(.336,.706,.336,.54);ctx.closePath();
  ctx.fillStyle='#bc2331';ctx.fill();ctx.clip();
  ctx.fillStyle='#f5f1de';
  ctx.fillRect(.47,.24,.06,.55);ctx.fillRect(.33,.4,.34,.09);
  ctx.strokeStyle='#20487f';ctx.lineWidth=.034;ctx.stroke();
  ctx.restore();
  const map=paintedOnce(new THREE.CanvasTexture(cv));
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

// The same travelling-wave construction as flags.js. Added pressure from
// the shared gust front controls the lift of a free fly and the billow of
// cloth which hangs from a sloping staff. No per-frame geometry updates.
const wind=`
uniform float uFairPhase, uGustClock;
attribute vec3 staff;
attribute vec4 cut;
attribute vec2 rail;
${GUST_GLSL}
vec3 fairCloth(vec2 st,float pressure,float phase) {
  float u=st.x, v=st.y;
  float k=14.4513*u-phase;
  float wave=sin(k)+.35*sin(1.7*k+2.3*v)+.18*sin(3.1*k-4.*v);
  float fade=u*sqrt(max(u,0.));
  float lift=smoothstep(.03,1.24,pressure);
  vec2 downwind=uTownWind.xy;
  vec3 fixedEdge=staff*(v-cut.y);
  if(cut.w<0.) {
    float drop=mix(cut.z,-cut.w,v);
    vec2 side=normalize(vec2(staff.z,-staff.x));
    float across=dot(side,downwind);
    float fold=sin(7.*v-.4*phase+4.*u);
    // The long strips on the Avenue corkscrew as the gust reaches the foot.
    if(drop>5.) fold+=.42*sin(11.*u-.3*phase+2.*v);
    vec2 drift=(drop>5.?.15:.23)*lift*u*downwind
      +side*fade*((.019+.056*lift)*fold+.025*wave*across*lift);
    float fall=u*(1.-.046*lift)+.012*fade*wave*lift;
    return fixedEdge+drop*vec3(drift.x,-fall,drift.y);
  }
  // A banner on the face of the grandstand stays outside the wall.
  bool mounted=dot(rail,rail)>.1;
  vec2 dir=mounted?rail:downwind;
  vec2 side=vec2(-dir.y,dir.x);
  float extension=mounted ? .96 : mix(.17,.96,sqrt(lift));
  float ripple=(.018+.057*lift)*fade*wave;
  float pull=.029*fade*(1.-cos(k));
  float hang=mounted?-.35*u:(.89-.77*sqrt(lift))*u*u;
  vec2 reach=dir*(extension*u-pull)+side*ripple;
  float taper=(.5-v)*(1.-cut.w)*u;
  return fixedEdge+staff*taper+cut.z*vec3(reach.x,-hang+.015*wave*fade,reach.y);
}
`;

function materialFor(light,confidence,clock,phase) {
  const map=atlas(light);
  const mat=new THREE.MeshStandardMaterial({map,vertexColors:true,side:THREE.DoubleSide,
    roughness:.94,alphaTest:.38});
  mat.addEventListener('dispose',()=>map?.dispose());
  const moving=`
    vec3 head=position-staff*cut.y;
    float pressure=chiTownGust(head);
    float phase=uFairPhase+dot(head.xz,vec2(.714,-.479));
    phase+=.66*sin(.2*uFairPhase+dot(head.xz,vec2(.19,.27)));
    vec3 flutter=fairCloth(cut.xy,pressure,phase);
  `;
  const attach=(shader,shadow=false)=>{
    Object.assign(shader.uniforms,{uTownWind,uGustClock:clock,uFairPhase:phase});
    let src=wind+shader.vertexShader;
    if (!shadow) src=src.replace('#include <beginnormal_vertex>',moving+`
      vec3 du=fairCloth(cut.xy+vec2(.006,0.),pressure,phase)-flutter;
      vec3 dv=fairCloth(cut.xy+vec2(0.,.006),pressure,phase)-flutter;
      vec3 objectNormal=normalize(cross(du,dv));
    `);
    shader.vertexShader=src.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n'+(shadow?moving:'')+'transformed+=flutter;');
  };
  mat.onBeforeCompile=shader=>attach(shader);
  let depth;
  if(!light) {
    depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,
      side:THREE.DoubleSide,map,alphaTest:.38});
    depth.onBeforeCompile=shader=>attach(shader,true);
    depth.customProgramCacheKey=()=> 'fair-flags-shadow-1933';
    mat.addEventListener('dispose',()=>depth.dispose());
  }
  mat.customProgramCacheKey=()=> 'fair-flags-1933';
  confidence?.patch(mat);
  return {mat,depth};
}

// Make the attachment points follow the same instance transform as the staff.
function streetFlag(flags,kind,e,n,h,angle,y,tint) {
  const c=Math.cos(angle),s=Math.sin(angle);
  const xy=(x,z)=>[e+h*(c*x-s*z),n-h*(s*x+c*z)];
  const top=t=>y+h*t;
  if(kind==='avenue_flag') {
    // Guide p.17. Long streamers occupy the upper fifth of the pole.
    return flags.hang(xy(0,-.38*.756),top(.756),xy(0,-.38*.937),top(.937),
      .57*h,.75*h,tint,'#e8b83b');
  } else if(kind==='banner') {
    return flags.hang(xy(.012,0),top(.971),xy(.152,0),top(.971),
      .523*h,.523*h,tint,'#faedcf');
  } else {
    return flags.fly([e,n],top(.966),.288*h,.153*h,tint,{sheet:kind==='us_flag'?1:0});
  }
}

export function createFairFlags(confidence,detail) {
  const light=detail==='light', cells=new Map(), batches=[];
  const clock={value:uGustClock.value}, phase={value:0};
  function add(a,hi,b,lo,length,tint,{sheet=0,tip=1,hem,rail}={}) {
    const key=Math.floor(a[1]/400);
    if(!cells.has(key)) cells.set(key,{position:[],staff:[],cut:[],rail:[],uv:[],color:[],faces:[],reach:0,range:{visible:true}});
    const cell=cells.get(key), first=cell.position.length/3;
    const axis=[b[0]-a[0],lo-hi,a[1]-b[1]];
    const hanging=tip<0;
    cell.reach=Math.max(cell.reach,length,-tip);
    // T-4497. Hand-sized triangular signals use the same cloth and wind
    // as full flags but need far fewer folds. Retain every patterned row.
    const signal=!sheet && !hem && length<=.4 && Math.abs(tip)<=.05;
    const nu=signal?(light?3:5):(light?9:17);
    const italy=sheet===7, bands=sheet>=3&&!italy;
    const nv=signal?(light?1:2):bands?14:hanging?(light?5:10):(light?3:6);
    const cloth=new THREE.Color(sheet?'#ffffff':tint);
    const trim=hem && new THREE.Color(hem);
    const bound=rail ? [rail[0]-a[0],a[1]-rail[1]] : [0,0];
    // T-4435: a hemmed hanging ends in a sewn band, not a blend. Its last
    // two columns stand at the hem's top edge, one in the cloth and one in
    // the trim, so the colour changes at a line. The band's picture is taken
    // above the painted cloth's frayed fly edge, so the hem stays whole.
    const HEM=.955;
    for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++) {
      const u=hem ? (i<nu-1 ? i/(nu-2)*HEM : i===nu-1 ? HEM+.001 : 1) : i/nu, v=j/nv;
      cell.position.push(a[0]+axis[0]*v,hi+axis[1]*v,-a[1]+axis[2]*v);
      cell.staff.push(...axis);
      cell.cut.push(u,v,length,tip);
      cell.rail.push(...bound);
      const row=bands?3+(.5+2*(sheet-3)+13*v)/20:(italy?3:sheet)+.012+.976*v;
      const tu=hem ? Math.min(u,HEM-.02) : u;
      cell.uv.push(bands?tu*.48:italy ? .51+.49*tu : tu,1-row*.25);
      const color=trim && i>=(hem?nu-1:nu)?trim:cloth;
      cell.color.push(color.r,color.g,color.b);
      if(i && j) {
        const r=first+j*(nu+1)+i;
        cell.faces.push(r-nu-2,r-nu-1,r, r-nu-2,r,r-1);
      }
    }
    return cell.range;
  }
  function fly(a,top,length,h,tint,options={}) {
    return add(a,top,options.foot??a,top-h,length,tint,options);
  }
  function hang(a,hi,b,lo,near,far,tint,hem) {
    return add(a,hi,b,lo,near,tint,{tip:-far,hem});
  }
  function finish() {
    const meshes=[];
    if(!cells.size) return meshes;
    const {mat,depth}=materialFor(light,confidence,clock,phase);
    for(const [key,cell] of cells) {
      const g=new THREE.BufferGeometry();
      for(const [name,size] of Object.entries({position:3,staff:3,cut:4,rail:2,color:3,uv:2})) {
        g.setAttribute(name,new THREE.Float32BufferAttribute(cell[name],size));
      }
      g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(cell.position.length/3).fill(1),1));
      g.setIndex(cell.faces);
      g.computeBoundingSphere();
      g.boundingSphere.radius+=cell.reach*1.25;
      const mesh=new THREE.Mesh(g,mat);
      mesh.name='context:fair:flags:1933:'+key;
      if(!light) {
        mesh.castShadow=true;
        mesh.customDepthMaterial=depth;
      }
      meshes.push(mesh);
      batches.push({mesh,range:cell.range});
    }
    cells.clear();
    return meshes;
  }
  // The staff instances and their cloth share a distance gate. Use
  // the nearest edge of the expanded cloth bounds, not a tile center.
  function cull(e,n) {
    for(const {mesh,range} of batches) {
      const {center,radius}=mesh.geometry.boundingSphere;
      const reach=radius+(light?650:980);
      range.visible=mesh.visible=(center.x-e)**2+(center.z+n)**2<reach*reach;
    }
  }
  function update(dt) {
    if(!(dt>0) || reducedMotion()) return;
    clock.value=uGustClock.value;
    // Whole numbers of all three waves fit in ten revolutions.
    const speed=.13+.82*Math.sqrt(uTownWind.value.z);
    phase.value=(phase.value+Math.min(.1,dt)*speed*2*Math.PI)%(20*Math.PI);
  }
  const street=(...args)=>streetFlag({fly,hang},...args);
  return {fly,hang,street,finish,update,cull};
}
