/** Geometry and speed profiles shared by the two Chicago railways. */
import * as T from 'three';
import {signWriter} from './exhibition-signs-1933.js';
import {applyFairFinish} from './fair-materials-1933.js';

const milk=0xede2c4;
export const identity=(x,y,z)=>[x,y,z];

// Each rigid body uses one draw. The passenger can see straight through
// the framed openings, along the aisle and out the vestibule at a stop.
export function shop(light,confidence,prefix="ic_electric_"){
  const xyz=[],rgb=[],color=new T.Color();
  let transform=identity;
  const vertex=(p,c)=>{
    xyz.push(...transform(...p));
    color.set(c);
    rgb.push(color.r,color.g,color.b);
  };
  const quad=(a,b,c,d,k)=>{
    for(const p of [a,b,c,a,c,d])vertex(p,k);
  };
  const box=(x,y,z,w,h,d,k)=>{
    const ring=i=>[[x-w/2,y+i,z-d/2],[x-w/2,y+i,z+d/2],
      [x+w/2,y+i,z+d/2],[x+w/2,y+i,z-d/2]];
    const a=ring(-h/2),b=ring(h/2);
    for(let j=0;j<4;j++)quad(a[j],a[(j+1)%4],b[(j+1)%4],b[j],k);
    quad(...b,k);quad(...a.reverse(),k);
  };
  const bar=(p,q,r,k)=>{
    const axis=new T.Vector3(...q).sub(new T.Vector3(...p)).normalize();
    const normal=new T.Vector3(0,1,0);
    if(Math.abs(axis.y)>.95)normal.set(1,0,0);
    const a=normal.cross(axis).normalize(),b=new T.Vector3().crossVectors(axis,a);
    const point=(u,v,t)=>u.map((c,i)=>c+t*r*v.getComponent(i));
    for(const v of [a,b])quad(point(p,v,1),point(q,v,1),point(q,v,-1),point(p,v,-1),k);
  };
  const write=signWriter(0,{light:true,vertex:([x,n],y,k)=>vertex([x,y,-n],k)});
  const label=(x,y,z,s,str,h,w)=>{
    write({xy:(u,d)=>[x+s*d,-z+s*u]},str,0,y,h,milk,{depth:.006,gap:h*.22,width:w,
      glyphs:{
        5:[[[.78,.96],[.12,.96],[.08,.54],[.39,.63],[.69,.57],[.81,.32],[.72,.09],[.41,.03],[.08,.12]]],
        9:[[[.09,.11],[.4,.04],[.67,.18],[.78,.52],[.72,.84],[.48,.96],[.19,.9],[.08,.66],[.17,.47],[.46,.39],[.78,.52]]],
        3:[[[0,.91],[.35,1],[.68,.95],[.79,.77],[.72,.61],[.4,.5],[.7,.44],[.81,.25],[.69,.06],[.34,0],[0,.09]]] }});
  };
  const frontLabel=(z,s,str,h,w)=>{
    write({xy:(u,d)=>[s*(u-w/2)-s*.982,-z-s*d]},str,0,2.36,h,milk,{depth:.007,gap:h*.24,width:w});
  };
  function finish(name) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('_confidence',new T.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    g.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72});
    applyFairFinish(g,mat,prefix+name);
    confidence?.patch(mat);
    const mesh=new T.Mesh(g,mat);
    mesh.name='context:fair:railway:'+name;
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  return {box,bar,quad,label,frontLabel,finish,frame:f=>{transform=f;}};
}

// Symmetric acceleration and braking. Integrating from elapsed time keeps
// the two trucks in register with the rails, including while waiting fast.
export function trip(a,b,limit=16.5,acceleration=.86) {
  const distance=Math.abs(b-a),sign=Math.sign(b-a);
  const speed=Math.min(limit,Math.sqrt(acceleration*distance)),ramp=speed/acceleration;
  const duration=distance/speed+ramp;
  return {duration,at(t){
    const q=Math.min(t,duration-t,ramp),v=q*acceleration;
    const d=t<ramp ? .5*v*q : t<duration-ramp ? (t-.5*ramp)*speed : distance-.5*v*q;
    return [a+d*sign,v];
  }};
}
