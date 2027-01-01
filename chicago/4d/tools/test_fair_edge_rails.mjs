#!/usr/bin/env node
// T-4870. Look through actual geometry at the rails and at the spaces
// between them. A solid sheet, a floating bar or a street-side post fails.
import assert from 'node:assert/strict';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,PerspectiveCamera,Vector3}=await import('three');
const {edges1893}=await import('../renderers/web/js/edges-1893.js');
const {EDGES_1893:plan}=await import('../renderers/web/js/edges-1893-data.js');
const {edges1933}=await import('../renderers/web/js/edges-1933.js');
const ray=new Raycaster();
function hit(mesh,from,to) {
  const delta=to.clone().sub(from);
  ray.far=delta.length();
  ray.set(from,delta.normalize());
  return ray.intersectObject(mesh,false).length>0;
}
function check(mesh,budget) {
  const {position,_confidence}=mesh.geometry.attributes;
  assert.ok(position.count/3<=budget,mesh.name+' triangle budget');
  assert.equal(_confidence.count,position.count);
  assert.ok(position.array.every(Number.isFinite));
  assert.ok(_confidence.array.every(v=>v===1));
  return position.count/3;
}

for(const detail of ['light','full']) {
  const light=detail==='light';
  // A ridge in the first north-side bays must split a straight rail.
  const ground=(e,n)=>3+.018*(e-4200)+.012*(n+11000)
    +(n>-10450 ? Math.max(0,.2-.08*Math.abs(e-4193.6)) : 0);
  const fence=await edges1893(ground,null,detail);
  const parts=fence.pieces.filter(p=>p.mesh.name.endsWith(':fence-posts'));
  assert.equal(parts.length,1);
  const frame=parts[0].mesh, skin=fence.pieces.find(p=>p.mesh.name.endsWith(':fence')).mesh;
  const tris=check(frame,light?22000:38000);
  const uv=skin.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)assert.ok([0,1].includes(uv.getY(i)),'one board height without a repeat');
  // Use the gate facing, independently of which way each fence was traced.
  const eye=new PerspectiveCamera();
  for(const run of Object.keys(plan.runs)) {
    const [oe,on]=run==='s67' ? [0,-1] : plan.gates.find(g=>g.run===run).o;
    const [[e,n],[e1,n1]]=plan.fence.find(({run:r,pts:[a,b]})=>r===run&&Math.hypot(b[0]-a[0],b[1]-a[1])>12).pts;
    const bays=Math.round(Math.hypot(e1-e,n1-n)/2.4);
    const point=(bay,d,h)=>{
      const x=e+(e1-e)*bay/bays-oe*d,y=n+(n1-n)*bay/bays-on*d;
      return new Vector3(x,ground(x,y)+h,-y);
    };
    eye.position.copy(point(2,1.6,1.6)); eye.updateMatrixWorld();
    frame.onBeforeRender(null,null,eye);
    assert.ok(frame.geometry.drawRange.count>0 && frame.geometry.drawRange.count<tris*3,run+' local framing');
    for(const z of [.35,2.41]) {
      assert.ok(hit(frame,point(1.5,.2,z),point(1.5,.01,z)),run+' rail follows the grade');
      assert.ok(!hit(frame,point(1.5,-.2,z),point(1.5,-.01,z)),run+' street side clear');
    }
    assert.ok(!hit(frame,point(1.5,.2,1.4),point(1.5,.01,1.4)),run+' open between rails');
    for(const offset of [-.02,.02])assert.ok(hit(frame,point(2+offset,.2,1.4),point(2+offset,.14,1.4)),run+' broad post face');
  }
  eye.position.set(0,0,0); eye.updateMatrixWorld();
  frame.onBeforeRender(null,null,eye);
  assert.equal(frame.geometry.drawRange.count,0,'distant framing culled');
  assert.equal(skin.geometry.drawRange.count,Infinity,'whole fence remains visible');

  const bridge=await edges1933((e,n)=>2+.001*(e-1700),null,detail);
  const stairs=bridge.pieces.filter(p=>p.mesh.name.endsWith(':18th-stair'));
  assert.equal(stairs.length,3);
  let stairTris=0;
  for(const [j,label] of ['west','east','platform'].entries()) {
    const flight=bridge.decks.filter(d=>d.kind==='step'&&d.id.includes(':'+label+':'));
    const m=stairs[j].mesh;
    stairTris+=check(m,light?1800:3100);
    for(const side of [-1,1]) {
      const posts=[];
      flight.forEach(({pts,y},i)=>{
        const mid=k=>new Vector3((pts[k][0]+pts[k+1][0])/2,y,-(pts[k][1]+pts[k+1][1])/2);
        const a=mid(0),b=mid(2),centre=a.clone().lerp(b,.5),edge=side<0?a:b;
        const across=edge.clone().sub(centre).normalize();
        const point=(d,h)=>edge.clone().addScaledVector(across,d).setY(y+h);
        const crosses=h=>hit(m,point(-.13,h),point(.13,h));
        const vertical=(hi,lo)=>hit(m,point(0,hi),point(0,lo));
        assert.ok(vertical(1.2,.94)&&vertical(.7,.44),label+' hand and mid rail');
        assert.ok(!hit(m,centre.clone().setY(y+.17),centre.clone().setY(y+1.3)),label+' centre clear');
        if(crosses(.32)) {
          posts.push(i);
          assert.ok(crosses(.91)&&crosses(.14),label+' from tread to grip');
          assert.ok(hit(m,point(-.1,.12),point(-.04,.12)),label+' wider shoe');
        } else assert.ok(!crosses(.8),label+' open bay');
      });
      assert.equal(posts[0],0);
      assert.equal(posts.at(-1),flight.length-1);
      assert.ok(posts.length<flight.length/2 && posts.every((p,k)=>!k||p-posts[k-1]<=6),label+' supported spans');
    }
  }
  console.log(detail,'1893 framing',tris,'triangles, 1933 three stair flights',stairTris,'triangles');
}
