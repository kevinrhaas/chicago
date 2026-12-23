// SPDX-License-Identifier: GPL-3.0-or-later
// T-4566. The benches use the same seat frame as the train's distant
// passengers. Close enough to see a face, keep an independent skeleton
// on the moving bench and let the street figures' seated life run on it.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CAB_SEAT_POSE, seatInCab } from './cab-passenger.js';
import { createHumanLife } from './human-life.js';
import { createHumanJoints } from './human-joints.js';
import { readyFigureSource, dressSkin } from './human-skin.js';
import { dressCloth, disposeLooks } from './human-looks.js';

// The shared seated origin fits the underside of each dress. On a
// .451 m high bench the longer skirts raise the hips. Lower the knees
// by turning the thighs (degrees), preserving the shins' world angle,
// and rest the palms just above the top of each garment (metres).
const fitOf = {
  glessner_john_j_1904: { drop:3, lift:.162 },
  glessner_frances_m_1904: { drop:13, lift:.176 },
  nelson_christine_1904_errand: { drop:13, lift:.176 },
  anonymous_working_driver_1904: { drop:0, lift:.123 },
};
const secondOutfit = { colours:{
  garment_outer__frock_coat_black:[.026,.042,.066],
  garment_outer__lady_jacket_black:[.102,.034,.038],
  garment_upper__errand_shirtwaist_white:[.52,.66,.72],
  garment_outer__waistcoat_wool:[.095,.055,.033],
} };

// The errand basket follows the standing hand. Seated it went straight
// through the skirt and stuck up between the knees.
function stowBasket(body) {
  body.traverse(o => { if (/market_basket|basket_cloth/.test(o.name)) o.visible=false; });
}

// Bending the legs pulls the walking skirt inward by up to six
// centimetres at the hips. Bridge to the fitted waist in the seat's
// frame, which holds the pelvis while the chest and shoulders move.
// Each section gives height, half width and back/front in metres.
// The end rings finish inside the dress, below the hand positions.
function seatedSkirt(body) {
  let cloth;
  body.traverse(o => { if (o.isMesh && /_(walking|gored)_skirt_lod/.test(o.name)) cloth=o.material; });
  if (!cloth) return null;
  const sections = [
    [.092,.16,.055,.44], [.118,.218,.02,.614], [.16,.212,.014,.59], [.195,.212,.016,.57],
    [.22,.197,.022,.528], [.25,.177,.030,.47], [.279,.162,.044,.37],
    [.301,.149,.056,.28], [.324,.122,.073,.238], [.34,.085,.10,.20],
  ];
  const points=[], uv=[], indices=[], count=32;
  const curve = x => Math.sign(x)*Math.pow(Math.abs(x),.57);
  for (const [y,r,back,front] of sections) {
    const start=points.length/3;
    for (let j=0;j<count;j++) {
      const a=2*Math.PI*j/count;
      points.push(r*curve(Math.cos(a)), y, (back+front+(front-back)*curve(Math.sin(a)))/2);
      uv.push(j/count, y/.34);
      if (!start) continue;
      const i=start+j,k=start+(j+1)%count;
      indices.push(i-count,i,k,k,k-count,i-count);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const panel=new THREE.Mesh(geometry,cloth);
  panel.name='intramural:skirt-yoke';
  return panel;
}

function passenger(gltf, clip, fit, dress, variant) {
  readyFigureSource(gltf.scene);
  const body = cloneSkinned(gltf.scene);
  const root = new THREE.Group();
  root.name = 'intramural:rider:' + dress + ':' + variant;
  body.position.set(0,0,0);
  body.rotation.set(0,0,0);
  body.scale.setScalar(1);
  body.updateMatrixWorld(true);
  stowBasket(body);
  const outfit=variant ? dressCloth(body,secondOutfit) : [];
  dressSkin(body, { year:1893 });
  const faces = [], skeletons = new Set();
  body.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (o.skeleton) skeletons.add(o.skeleton);
    const d = o.morphTargetDictionary;
    if (d?.eyeBlinkLeft != null && d.eyeBlinkRight != null) faces.push(o);
  });
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clip).play();
  mixer.setTime(0);
  // Hold the coachman's first pose. Nothing with the reins in it
  // plays again after placing the hands on the passenger's lap.
  body.updateMatrixWorld(true);
  const { drop,lift } = fitOf[dress];
  const bends = CAB_SEAT_POSE.bends.map(([name,angle]) => [name,
    name.startsWith('calf_') ? 60 - drop : name.startsWith('thigh_') ? angle + drop : angle]);
  const lap = { ...CAB_SEAT_POSE.lap, along: variant ? .59 : .66, lift, turn_in:variant ? .38 : .23 };
  seatInCab(body,{bends,lap,hide:null}).apply();
  createHumanJoints({scene:body}).apply();
  // Fingers follow the curve of the knee. Bend about the line across
  // the knuckles, a little more toward the outside of each hand.
  for (const side of ['l','r']) {
    const bone = name => body.getObjectByName(name + '_' + side);
    const across = bone('index_01').getWorldPosition(new THREE.Vector3())
      .sub(bone('pinky_01').getWorldPosition(new THREE.Vector3())).normalize();
    for (const [i,digit] of ['index','middle','ring','pinky'].entries()) {
      for (const [j,angle] of [.08,.16,.08].entries()) {
        const joint = bone(digit + '_0' + (j+1));
        const axis = across.clone().applyQuaternion(joint.getWorldQuaternion(new THREE.Quaternion()).invert());
        joint.rotateOnAxis(axis, (side==='l' ? -1 : 1) * angle * (1+i*.18));
      }
    }
  }
  body.position.set(-fit.x,-fit.y,-fit.z);
  const life = createHumanLife({id:root.name,scene:body});
  root.add(body);
  const yoke=seatedSkirt(body);
  if (yoke) root.add(yoke);
  return {
    root,
    pose(m,dt) {
      m.decompose(root.position,root.quaternion,root.scale);
      life.apply(dt,{state:'seated',root});
      const blink = Math.min(1,life.blink + Math.max(0,life.lidFollow));
      for (const o of faces) {
        o.morphTargetInfluences[o.morphTargetDictionary.eyeBlinkLeft] = blink;
        o.morphTargetInfluences[o.morphTargetDictionary.eyeBlinkRight] = blink;
      }
    },
    dispose() {
      root.removeFromParent();
      yoke?.geometry.dispose();
      disposeLooks(outfit);
      for (const skeleton of skeletons) skeleton.dispose();
    },
  };
}

export function createBenchRiders({parent, dresses, light, visitorSeat}) {
  const perDress = light ? 1 : 2, lod = light ? 1 : 0;
  const templates = new Map(), held = new Map();
  function release() {
    for (const [dress,entry] of held) {
      for (const rig of entry.rigs) rig.dispose();
      entry.store.release(dress,lod);
    }
    held.clear();
  }
  function load(dress) {
    const template = templates.get(dress);
    if (!template || held.has(dress)) return;
    const entry = {...template,rigs:[]};
    held.set(dress,entry);
    entry.store.acquire(dress,lod,()=>1).then(gltf=>{
      if (held.get(dress)===entry) entry.gltf=gltf;
    },()=>{ if (held.get(dress)===entry) entry.failed=true; });
  }
  let away=0;
  return {
    stowBasket,
    register(dress,store,clip,fit) { templates.set(dress,{store,clip,fit}); },
    place(list,camera,dt=0) {
      // Trains move before transitRide.hold lifts the eye to the new
      // seat. The walker can still be at street level under the tracks
      // here. Follow the train's own floor, including at the controller.
      const seat = visitorSeat?.();
      const eye = seat ? {x:seat.e, y:seat.y + (seat.seated ? 1.2 : 1.65), z:-seat.n} : camera?.position;
      const near = [], far = [];
      let approaching = false;
      for (const entry of held.values()) for (const rig of entry.rigs) rig.root.visible=false;
      for (const item of list) {
        const p = item.m.elements;
        const d2 = eye ? (p[12]-eye.x)**2 + (p[13]-eye.y)**2 + (p[14]-eye.z)**2 : Infinity;
        if (d2 < 20*20) {
          approaching=true;
          const dress = dresses[Math.abs(item.i | 0) % dresses.length];
          load(dress);
          if (d2 < 5*5) { near.push({item,dress,d2}); continue; }
        }
        far.push(item);
      }
      away = approaching ? 0 : away + dt;
      if (away > 15 && held.size) release();
      // Keep a rider on their own bench through bends and changes of
      // occupancy. Bound both the number of rigs and builds per frame.
      near.sort((a,b)=>a.d2-b.d2);
      let built = false;
      for (const {item,dress,d2} of near) {
        const entry = held.get(dress);
        const rigs = entry?.rigs;
        let rig = rigs?.find(r=>!r.root.visible && r.who===item.i)
          ?? rigs?.find(r=>!r.root.visible);
        if (!rig && !built && entry?.gltf && rigs.length<perDress) {
          built=true;
          rig=passenger(entry.gltf,entry.clip,entry.fit,dress,rigs.length);
          parent.add(rig.root);
          rigs.push(rig);
        }
        if (!rig) {
          // Leave a close bench clear while its figure streams, rather
          // than filling the rider's view with the distance proxy.
          if (d2 >= 3.5*3.5 || entry?.failed) far.push(item);
          continue;
        }
        rig.who=item.i;
        rig.root.visible=true;
        rig.pose(item.m,dt);
      }
      return far;
    },
    dispose() { release(); templates.clear(); },
  };
}
