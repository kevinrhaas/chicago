/** North Bridge. Local x runs east along the deck, z toward the lagoon. */
import * as THREE from 'three';

export function northBridge(spec, ground, confidence, detail) {
  const [[e,n],[endE,endN]] = spec.axis;
  const length = Math.hypot(endE-e,endN-n);
  const c = (endE-e)/length, s = (endN-n)/length;
  const point = (x,z) => [e+c*x+s*z,n+s*x-c*z];
  const x0 = -spec.apron_m[0], x1 = length+spec.apron_m[1];
  const span = x1-x0, mid = (x0+x1)/2, half = spec.width_m/2;
  const ring = (a,b) => [point(x0,a),point(x1,a),point(x1,b),point(x0,b)];
  const ends = [point(x0,0),point(x1,0)];
  const y = Math.max(...ends.map(p=>ground(...p))) + .13;
  const deck = {id:spec.id, kind:'bridge', y, pts:ring(-half,half)};
  const rails = [];
  const full = detail !== 'light';
  const positions = [], colors = [];
  const unit = new THREE.BoxGeometry().toNonIndexed();
  const v = new THREE.Vector3(), color = new THREE.Color();
  function timber(x,h,z,w,t,d,tint,angle=0) {
    color.set(tint);
    const a = Math.cos(angle), b = Math.sin(angle);
    const pos = unit.getAttribute('position');
    for (let i=0;i<pos.count;i++) {
      v.fromBufferAttribute(pos,i);
      const u = x + v.x*w, r = z + v.z*d*a + v.y*t*b;
      positions.push(e+c*u+s*r, y+h+v.y*t*a-v.z*d*b, -n-s*u+c*r);
      colors.push(color.r,color.g,color.b);
    }
  }

  // A solid underside, with longitudinal stringers carried on braced pile bents.
  timber(mid,-.19,0,span,.22,half*2,0x76533c);
  for (const z of [-1,-.5,0,.5,1]) {
    timber(mid,-.47,z*(half-.23),span,.34,.32,0x604631);
  }
  for (let i=0;i<=spec.bays;i++) {
    const x = length*i/spec.bays;
    timber(x,-.79,0,.46,.3,half*2,0x856246);
    for (const k of [-1,-.5,0,.5,1]) timber(x,-3.6,k*(half-.45),.35,5.4,.35,0x644c39);
    if (full) for (const sign of [-1,1]) {
      timber(x+sign*.26,-2.05,0,.14,.2,Math.hypot(half*2-.9,2.3),0x927253,
        sign*Math.atan2(2.3,half*2-.9));
    }
  }
  // Transverse boarding with staggered butt joints and subtle tone changes.
  // Keep a board (not a joint) on the centre of the span.
  const count = 2 * Math.ceil(span / (full ? .46 : .92)) + 1;
  const pitch = span/count, tones = [0xb69a78,0xc1a785,0xbfa181,0xbba07c,0xc5ab8c];
  for (let i=0;i<count;i++) {
    const split = full ? ((i*7)%5-2)*.82+.25 : half;
    const cuts = full ? [-half,split,half] : [-half,half];
    for (let j=1;j<cuts.length;j++) {
      const lo=cuts[j-1], hi=cuts[j];
      timber(x0+(i+.5)*pitch,-.04,(hi+lo)/2,pitch-.009,.08,hi-lo-.008,
        tones[(i*13+Math.floor(i/7)+j*3)%tones.length]);
    }
  }

  const top = spec.rail_height_m;
  for (const side of [-1,1]) {
    const z = side*(half-.16);
    rails.push({id:spec.id+':rail:'+side,pts:ring(z-.15,z+.15),top:y+top});
    timber(mid,.105,z,span,.21,.29,0x957654);
    timber(mid,top-.06,z,span,.12,.22,0xf4edd9);
    for (const h of [.42,.74]) timber(mid,h,z,span,.105,.09,0xdacfb7);
    const posts = Math.ceil(span/2.65);
    for (let i=0;i<=posts;i++) {
      const x = x0+.1+(span-.2)*i/posts;
      timber(x,top/2,z,.18,top,.18,0xe2d8c2);
      if (full) {
        timber(x,top+.028,z,.235,.056,.235,0xf4edd9);
        for (const h of [.42,.74]) timber(x,h,z-side*.096,.044,.044,.014,0x625646);
      }
    }
  }
  unit.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91});
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'context:fair:north-bridge';
  mesh.receiveShadow = mesh.castShadow = true;
  return {mesh,deck,rails,street:{a:ends[0],b:ends[1],width_m:spec.width_m,name:spec.label}};
}
