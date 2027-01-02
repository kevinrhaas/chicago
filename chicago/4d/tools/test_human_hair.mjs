// SPDX-License-Identifier: GPL-3.0-or-later
// T-3414: strand-card hair, beards and whiskers (renderers/web/js/human-hair.js, the table in
// human-hair-styles.js) and the eyes' cornea (human-skin.js). It must: grow cards over a
// body's own cap, a few millimetres off it, skinned to the cap's bones so they move as it does,
// however the export is quantised; grow the same hair for the same person every time and
// another for another; grow none at the far levels; put facial hair where its region says;
// add no texture and splice its shader once at every anchor; cut strands above a hat put on
// later; read every person's row as sourced or reconstructed, for a person who exists; dome
// the iris and pupil; and be wired into humans.js's build.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
const hooks = registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const { dressHair, growHair, growHairSteps, CARDS, headFrame, keepsHair, fitPhotoHairline, fitChildHairCap, fitChildHairCapSteps, metricSurface, photoFacialPiece } = await import(new URL('renderers/web/js/human-hair.js', here));
const { dressSpectacles, fitSpectacles, PEOPLE_SPECTACLES, spectaclesFor } = await import(new URL('renderers/web/js/human-spectacles.js', here));
const { HAIR_CUTS, FACIAL_HAIR, HAIR_COLOURS, PEOPLE_HAIR, ERA_DEFAULT, hairFor } = await import(new URL('renderers/web/js/human-hair-styles.js', here));
const { dressSkin, domeCornea, SKIN } = await import(new URL('renderers/web/js/human-skin.js', here));

// A synthetic head on the contract's bones: a cap (the top of a sphere) and a skin (all of
// it), both quantised as the exports are, the unit folded into the inverse bind matrices.
const C = new THREE.Vector3(0, 1.66, .02), FACE = new THREE.Vector3(0, 1.62, .06), R_HEAD = .095, UNIT = .9, UNIT_DEFAULT = UNIT;
function figure(UNIT = UNIT_DEFAULT) {
  const root = new THREE.Group(); root.position.set(30, 1, -12);
  const names = ['root', 'head', 'jaw', 'eye_l', 'eye_r'];
  const at = { root: [0, 0, 0], head: [0, 1.6, .03], jaw: [0, 1.61, .045], eye_l: [.03, 1.64, .114], eye_r: [-.03, 1.64, .114] };
  const bones = names.map(n => Object.assign(new THREE.Bone(), { name: n }));
  for (const b of bones.slice(1)) bones[0].add(b);
  for (const b of bones) { b.position.fromArray(at[b.name]); if (b !== bones[0]) b.position.sub(bones[0].position); }
  root.add(bones[0]); root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld);
  // geometry space q -> metres: x = q * UNIT; bone i's inverse bind maps it into the bone's frame.
  const unit = new THREE.Matrix4().makeScale(UNIT, UNIT, UNIT);
  const inverses = bones.map(b => new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(toRoot).multiply(unit));
  const skeleton = new THREE.Skeleton(bones, inverses);
  const sphere = (keep, material, centre = C) => {
    const g = new THREE.SphereGeometry(R_HEAD, 48, 32);
    const pos = g.attributes.position, nor = g.attributes.normal, joints = [], weights = [], q = [];
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).add(centre);
      q.push(p.x / UNIT, p.y / UNIT, p.z / UNIT);
      joints.push(1, 0, 0, 0); weights.push(1, 0, 0, 0);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    g.setAttribute('normal', nor);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    if (keep) {   // the cap: triangles above the brow line only
      const idx = g.index.array, kept = [];
      for (let t = 0; t < idx.length; t += 3) {
        const ys = [idx[t], idx[t + 1], idx[t + 2]].map(i => pos.getY(i));
        if (Math.min(...ys) > .01) kept.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      g.setIndex(kept);
    }
    const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: material }));
    root.add(m);
    m.bind(skeleton, new THREE.Matrix4());
    return m;
  };
  const cap = sphere(true, 'hair__makehuman_short04');
  cap.material.alphaTest = .4;
  const skin = sphere(false, 'skin', FACE);   // the face sits forward of the cap's sphere
  root.updateMatrixWorld(true);
  return { root, cap, skin, skeleton };
}

// T-3864: coarse facial-hair density is paired on the actual surface;
// individual strand directions/lengths remain varied. No new far-level work.
for (const name of ['moustache','beard_short','side_whiskers_short']) {
  const {root,cap,skin}=figure();
  if(name.startsWith('side_')) {
    // Put the synthetic sphere's cheeks at the table's ear-side depth.
    skin.geometry.scale(.8,1,1);
  }
  const bytes=skin.geometry.attributes.position.array.slice();
  const style={cut:'short_part',no_scalp:true,facial:[name]};
  // Use a table cut supported by this renderer; only its facial region grows.
  style.cut=Object.keys(HAIR_CUTS)[0];
  const grown=growHair({hair:cap,skin,root,style,lod:0,seed:'paired-'+name});
  assert(grown?.cards,`${name}: facial geometry exists`);
  // T-4325: spacing and the mirrored root of a pair can span a build turn.
  // Their choices and every ribbon vertex stay in the same order.
  if (name === 'side_whiskers_short') {
    const steps = growHairSteps({ hair: cap, skin, root, style, lod: 0, seed: 'paired-' + name });
    let result = steps.next(), slices = 0;
    while (!result.done) { if (result.value === 0) slices++; result = steps.next(); }
    assert(slices > 2, 'a long facial piece is divisible within its build');
    for (const attr of ['position', 'normal', 'strand', 'card', 'index', 'skinIndex', 'skinWeight']) {
      assert.deepEqual(result.value[attr], grown[attr], `same facial ${attr} across slices`);
    }
  }
  const f=headFrame(cap,root),roots=grown.cards.map(c=>c.root);
  assert(roots.length>10,`${name}: enough roots to inspect`);
  let near=0,left=0;
  for(const p of roots){const x=p.clone().sub(f.o).dot(f.x);if(x>0)left++;
    const mirror=p.clone().addScaledVector(f.x,-2*x);
    if(roots.some(q=>q.distanceTo(mirror)<.0041))near++;
  }
  assert(Math.abs(left-(roots.length-left))<=Math.max(3,roots.length*.07),`${name}: halves have balanced density (${left}/${roots.length})`);
  assert(near/roots.length>.85,`${name}: paired roots hug both cheeks (${near}/${roots.length})`);
  assert.deepEqual(skin.geometry.attributes.position.array,bytes,'grooming never changes the shared face');
  assert.equal(growHair({hair:cap,skin,root,style,lod:3,seed:'paired-'+name}),null,'far levels allocate no hair');
  console.log(`T-3864 ${name}: ${roots.length} roots; ${near} matched within 4.1 mm; balanced density: PASS`);
}

// Photographic undercoat and near strands share one reviewed root envelope.
// The bit field stays on the CPU; Light and explicit visitor styles keep theirs.
{
 const record={kind:'beard',edge:48,uv_box:[0,0,1,1],roots:Buffer.alloc(288,255).toString('base64'),colour_linear:[.44,.41,.36]};
 const piece=photoFacialPiece(record);assert(piece);assert(piece.contains(new THREE.Vector2(.5,.5)));assert(!piece.contains(new THREE.Vector2(1.1,.5)));
 assert.equal(photoFacialPiece({...record,edge:1000000}),null,'unbounded root fields are refused');
 for(const lod of [0,1]){
  const {root}=figure();root.userData.chiPhotoFace={id:'reviewed-beard',facial_hair:record};
  const style={cut:Object.keys(HAIR_CUTS)[0],no_scalp:true,facial:[]};
  const result=dressHair(root,{lod,person:'reviewed-beard',style});assert(result?.face,'photo fibres have one own facial draw');
  assert(result.grown.facial.photo_facial>0&&result.grown.facial.photo_facial<=piece.max_cards[lod],'near photographic strand count is capped');
  const surface=metricSurface(result.face,root);let widest=0;
  for(let i=0;i<surface.count;i+=2)widest=Math.max(widest,new THREE.Vector3().fromArray(surface.P,3*i).distanceTo(new THREE.Vector3().fromArray(surface.P,3*(i+1))));
  assert(widest>.0001&&widest<.00036,`photographic near ribbon ${widest*1000}mm must remain finer than0.36mm instead of coarse bright blades`);
  console.log(`T-3864 photographic LOD${lod}: widest ribbon ${Math.round(widest*1e6)} micrometres within the original root/geometry allowance: PASS`);
  assert.equal(result.face.material.map,null,'root mask adds no GPU texture');
  assert.deepEqual(result.face.material.color.toArray(),record.colour_linear,'facial strands use the photograph’s hair palette');
  assert.equal(result.face.geometry.index.count/3,result.grown.facial.photo_facial*(lod===0?6:4),'all added facial triangles are countable');
  assert.equal(result.runtime.addedTriangles,result.face.geometry.index.count/3,'the complete photo layer is charged to shared crowd admission');
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  result.face.material.onBeforeCompile(shader,null);
  assert(shader.fragmentShader.includes('envMapIntensity * chiEnvironmentScale'),'r185 scene fill preserves the hair material intensity');
  result.face.onBeforeRender(null,{environment:{}},null,null,result.face.material);
  assert.equal(shader.uniforms.chiEnvironmentScale.value,SKIN.environment,'photographic strands and skin share sky fill');
  result.face.onBeforeRender(null,{},null,null,result.face.material);
  assert.equal(shader.uniforms.chiEnvironmentScale.value,1,'no extra fill when a scene has no environment');

 }
 const low=figure();low.root.userData.chiPhotoFace={get facial_hair(){throw Error('Light must not decode a facial mask');}};
 assert.equal(dressHair(low.root,{lod:2,person:'floor',style:{cut:Object.keys(HAIR_CUTS)[0],facial:[]}}),null);
 console.log('T-3864 photographed roots: capped near geometry, one facial layer/palette, no GPU mask and zero Light allocation: PASS');
}

// Photo hairlines follow the actual varied head without expanding geometry,
// materials or texture budgets. The original cap and children's heads stay intact.
{
  const {root,cap}=figure();cap.geometry.translate(0,.04/UNIT,0); // deliberately receding stock cap
  const original=cap.geometry,points=original.attributes.position.array.slice(),material=cap.material;
  const face={id:'frontal-woman',sex:'female',eyes:{centres_uv:[[.4,.5],[.6,.5]]},hair_projection:{hairline_v:.34}};
  const result=fitPhotoHairline(root,face);assert(result,'reference hairline fitted');
  assert.notEqual(cap.geometry,original);assert.equal(cap.geometry.attributes.position.count,original.attributes.position.count);
  assert.equal(cap.geometry.index.count,original.index.count);assert.equal(cap.material,material);
  assert.deepEqual(original.attributes.position.array,points,'the shared cap remains unchanged');
  assert(cap.geometry.attributes.position.array.some((v,i)=>v!==points[i]),'front cap moves to the reference');
  const fitted=cap.geometry;fitPhotoHairline(root,face);assert.equal(cap.geometry,fitted,'repeated dressing allocates no geometry');
  const child=figure();assert.equal(fitPhotoHairline(child.root,{...face,population:'child'}),null);
  const known=figure();assert.equal(fitPhotoHairline(known.root,{...face,historical:{shape_mode:'existing_fit'}}),null,'curated historical hair is preserved');
  const hidden=figure(),hiddenCap=hidden.cap.geometry;
  assert.equal(fitPhotoHairline(hidden.root,{...face,hair_projection:{...face.hair_projection,hairline_reliable:false}}),null,'a hat-obscured forehead cannot drive the hairline');
  assert.equal(hidden.cap.geometry,hiddenCap,'unpictured hair allocates no fitted geometry');
  let disposed=false;fitted.addEventListener('dispose',()=>{disposed=true;});original.dispose();assert(disposed,'the source cap releases its fitted geometry');
}

// Published meshes carry normalized integer normals. Triangle cross-products
// must accumulate as floats; otherwise small hair triangles round to zero.
{
  const {root,cap}=figure();cap.geometry.translate(0,.04/UNIT,0);
  const n=cap.geometry.attributes.normal;
  const packed=new Int16Array(n.count*3);
  for(let i=0;i<n.count;i++)for(let k=0;k<3;k++)packed[i*3+k]=Math.round(n.getComponent(i,k)*32767);
  cap.geometry.setAttribute('normal',new THREE.Int16BufferAttribute(packed,3,true));
  fitPhotoHairline(root,{id:'compressed-woman',sex:'female',eyes:{centres_uv:[[.4,.5],[.6,.5]]},hair_projection:{hairline_v:.34}});
  const fitted=cap.geometry.attributes.normal;
  assert(fitted.array instanceof Float32Array,'fitted cap normals accumulate in float precision');
  for(const i of new Set(cap.geometry.index.array))assert(Math.hypot(fitted.getX(i),fitted.getY(i),fitted.getZ(i))>.99,'every drawn cap vertex has a usable lighting normal');
  const surface=metricSurface(cap,root),p=new THREE.Vector3();let inspected=0;
  for(const i of new Set(surface.index)){
    p.fromArray(surface.P,3*i);
    if(Math.abs(p.x)>.07||p.y<1.68||p.y>1.72||p.z<.1)continue;
    assert(p.distanceTo(FACE)>=R_HEAD+.001,'frontal hair stays outside the independently defined skin sphere');inspected++;
  }
  assert(inspected>4,'the clearance assertion examines the frontal cap');
}

// A child keeps its native head/eyes. An intersecting cap clears an independently
// defined sphere without changing its topology, texture or shared source bytes.
{
  const makeChild = () => {
    const f = figure();
    f.skin.geometry.translate(0, .04 / UNIT, -.04 / UNIT); // skin sphere is now centred on C
    const a = f.cap.geometry.attributes.position, v = new THREE.Vector3();
    for (let i=0;i<a.count;i++) { v.fromBufferAttribute(a,i).multiplyScalar(UNIT).sub(C).multiplyScalar(.98).add(C).multiplyScalar(1/UNIT); a.setXYZ(i,v.x,v.y,v.z); }
    return f;
  };
  const {root,cap,skin,skeleton}=makeChild(),source=cap.geometry,skinBytes=skin.geometry.attributes.position.array.slice(),capBytes=source.attributes.position.array.slice();
  const eyes=skeleton.boneInverses.slice(3).map(m=>m.toArray());
  const photo={id:'child-cap-clearance',population:'child',sex:'female'};
  const before = metricSurface(cap, root), head = metricSurface(skin, root), frame = headFrame(skin, root);
  assert(Array.isArray(before.index));
  assert.deepEqual(before.index, Array.from(source.index.array), 'the sampled cap keeps the original winding');
  const result=fitChildHairCap(root,photo);assert(result);assert.equal(result.addedTriangles,0);
  // T-4325. Independently exhaust the head points in source order over
  // two clearance passes. The accelerated search must land on exactly
  // the same floats, including duplicate vertices at the sphere seam.
  const eligible = [], sample = new THREE.Vector3(), normal = new THREE.Vector3();
  for (let j = 0; j < head.count; j++) {
    sample.fromArray(head.P, 3 * j).sub(frame.o);
    if (sample.dot(frame.y) > 0 && sample.lengthSq() < .2 ** 2) eligible.push(j);
  }
  const expected = capBytes.slice(), inv = before.R.clone().invert();
  for (const i of new Set(before.index)) {
    sample.fromArray(before.P, 3 * i).sub(frame.o);
    if (sample.dot(frame.y) < .025 || sample.lengthSq() > .2 ** 2) continue;
    sample.fromArray(before.P, 3 * i);
    const at = new THREE.Vector3();
    let moved = false;
    for (let pass = 0; pass < 2; pass++) {
      let nearest = -1, distance = Infinity;
      for (const j of eligible) {
        const d = sample.distanceToSquared(at.fromArray(head.P, 3 * j));
        if (d < distance) { nearest = j; distance = d; }
      }
      normal.fromArray(head.N, 3 * nearest);
      const gap = at.fromArray(head.P, 3 * nearest).subVectors(sample, at).dot(normal);
      if (gap < .0025) { sample.addScaledVector(normal, .0025 - gap); moved = true; }
    }
    if (moved) sample.applyMatrix4(inv).toArray(expected, 3 * i);
  }
  assert.deepEqual(cap.geometry.attributes.position.array, expected, 'child cap matches an exhaustive skull scan');
  assert.equal(cap.geometry.index.count,source.index.count);assert.equal(cap.geometry.attributes.position.count,source.attributes.position.count);
  assert.deepEqual(source.attributes.position.array,capBytes,'the shared cap remains untouched');
  assert.deepEqual(skin.geometry.attributes.position.array,skinBytes,'the child head is unchanged');
  assert.deepEqual(skeleton.boneInverses.slice(3).map(m=>m.toArray()),eyes,'eye proportions are unchanged');
  const surface=metricSurface(cap,root),v=new THREE.Vector3();let checked=0;
  for(const i of new Set(surface.index)){
    v.fromArray(surface.P,3*i);if(v.y<1.67)continue;
    assert(v.distanceTo(C)>=R_HEAD+.0023,'cap clears the independent skin sphere');checked++;
  }
  assert(checked>100);const fitted=cap.geometry;fitChildHairCap(root,photo);assert.equal(cap.geometry,fitted);
  // T-4367. Share one source and face across two cuts to exercise the cap
  // cache. A centre-part curl must keep the crown, rear, skin and topology.
  const girl = makeChild();
  girl.skin.geometry = skin.geometry;
  girl.cap.geometry = source;
  fitChildHairCap(girl.root, photo, 'girl_curls_1812');
  const curled = metricSurface(girl.cap, girl.root);
  assert.deepEqual(curled.index, surface.index);
  assert.equal(girl.cap.geometry.attributes.uv, source.attributes.uv);
  let eased = 0;
  const point = new THREE.Vector3();
  for (const i of new Set(surface.index)) {
    point.fromArray(surface.P, 3*i);
    v.fromArray(curled.P, 3*i);
    assert(v.distanceTo(C) >= R_HEAD + .0023, 'curls clear the skull');
    if (point.z < C.z || point.y > 1.74) assert(v.equals(point), 'rear and crown stay fixed');
    if (v.y < point.y - .001) eased++;
  }
  assert(eased > 0, 'front edge follows the part');
  assert.deepEqual(source.attributes.position.array, capBytes);
  assert.deepEqual(skin.geometry.attributes.position.array, skinBytes);
  const sliced=makeChild(),steps=fitChildHairCapSteps(sliced.root,{...photo,id:'sliced-child'});let r=steps.next(),slices=1;
  while(!r.done){r=steps.next();slices++;}assert(slices>2,'the cap repair is divided across native build slices');
  assert.equal(fitChildHairCap(figure().root,{...photo,population:'adult'}),null);
  let disposed=false;fitted.addEventListener('dispose',()=>disposed=true);source.dispose();assert(disposed,'source disposal releases the fitted cap');
}

// T-3901: exports store positions as normalized Int16 on the body's own box, and three.js
// wraps a write past the box's edge to the far side. A child's crown that sits at the top of
// that box and is lifted clear of the skull must stay a lift, not drop to the feet as a
// line from the head to the ground (John H. Hamline jr., child_boy_1904 lod 2-3).
{
  const U = 1.7535;   // the crown of the shrunk cap (1.7531 m) at the very top of the stored box
  const f = figure(U);
  f.skin.geometry.translate(0, .04 / U, -.04 / U);
  const a = f.cap.geometry.attributes.position, v = new THREE.Vector3(), q = new Int16Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).multiplyScalar(U).sub(C).multiplyScalar(.98).add(C).multiplyScalar(1 / U);
    for (const [c, x] of [v.x, v.y, v.z].entries()) { assert(Math.abs(x) <= 1); q[3 * i + c] = Math.round(x * 32767); }
  }
  f.cap.geometry.setAttribute('position', new THREE.BufferAttribute(q, 3, true));
  assert(fitChildHairCap(f.root, { id: 'child-cap-int16', population: 'child', sex: 'male' }));
  const s = metricSurface(f.cap, f.root);
  let low = Infinity, high = -Infinity;
  for (const i of new Set(s.index)) { low = Math.min(low, s.P[3 * i + 1]); high = Math.max(high, s.P[3 * i + 1]); }
  assert(low > C.y, `no fitted point leaves the head (lowest ${low.toFixed(3)} m): a wrapped Int16 drops to the feet`);
  assert(high > 1.7535, 'the crown is lifted past the top of the stored box');
}

// 1. The cards lie over the cap, a few millimetres off it, and are skinned exactly as the cap.
{
  const fig=figure();dressSkin(fig.root);const original=fig.cap.material,key=original.customProgramCacheKey();
  fig.root.userData.chiPhotoFace={id:'reference-hair',sex:'female',reference_pool:'european',hair_projection:{fallback_gain:[1.2,1,.9]}};
  dressHair(fig.root,{lod:2,style:{cut:'drawn_back_bun_1904',colour:'dark_brown',facial:[]}});
  assert.notEqual(fig.cap.material,original,'the source hair tint is owned');
  assert.equal(fig.cap.material.onBeforeCompile,original.onBeforeCompile,'colour-only clones retain the native strand-lighting shader');
  assert.equal(fig.cap.material.customProgramCacheKey(),key,'the shader variant remains shared');
  assert.equal(fig.cap.material.map,original.map,'no extra hair texture');
}
{
  const { root, cap } = figure();
  const style = PEOPLE_HAIR.pa1904_otis_f_r_c1900_hans_johnson;
  const g = growHair({ hair: cap, skin: null, root, style: { ...style, facial: [] }, lod: 0, seed: 'a' });
  assert(g && g.grown.scalp > 100, `cards grown: ${g?.grown.scalp}`);
  assert(g.grown.scalp <= CARDS.lods[0].scalp);
  const n = g.position.length / 3;
  assert.equal(g.normal.length, 3 * n); assert.equal(g.strand.length, 3 * n); assert.equal(g.card.length, 4 * n);
  assert(g.index.every(i => i >= 0 && i < n), 'indices in range');
  let off = [Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(g.position[3 * i] - C.x, g.position[3 * i + 1] - C.y, g.position[3 * i + 2] - C.z) - R_HEAD;
    off = [Math.min(off[0], d), Math.max(off[1], d)];
  }
  // Chords of a curved scalp dip a little inside; a lifted tip stands a few millimetres out.
  assert(off[0] > -.004 && off[1] < .012, `cards hug the cap: ${off.map(x => (x * 1000).toFixed(1)).join('..')} mm`);
  for (let i = 0; i < n; i++) assert.equal(g.skinIndex[4 * i], 1, 'skinned to the head as the cap is');
  // Same person, same hair; another person, other hair.
  const again = growHair({ hair: cap, root, style: { ...style, facial: [] }, lod: 0, seed: 'a' });
  assert.deepEqual(again.position, g.position, 'seeded: the same every load');
  // T-3639: grown in steps over a build's frames, the same cards: growHair is their whole run.
  const steps = growHairSteps({ hair: cap, root, style: { ...style, facial: [] }, lod: 0, seed: 'a' });
  let r = steps.next(), taken = 1;
  while (!r.done) { r = steps.next(); taken++; }
  assert(taken > 2, `grown over ${taken} steps`);
  assert.deepEqual(r.value.position, g.position, 'in steps, the same cards');
  assert.deepEqual(r.value.index, g.index);
  const other = growHair({ hair: cap, root, style: { ...style, facial: [] }, lod: 0, seed: 'b' });
  assert.notDeepEqual(other.position.slice(0, 30), g.position.slice(0, 30), 'another person, another head of hair');
  const near1 = growHair({ hair: cap, root, style: { ...style, facial: [] }, lod: 1, seed: 'a' });
  assert(near1.position.length < g.position.length, 'LOD1 grows less than LOD0');
  assert.equal(growHair({ hair: cap, root, style, lod: 2, seed: 'a' }), null, 'LOD2 grows none');
  // T-3506: a tied cut with a tail grows the tail at LOD0 and, alone, at LOD2.
  const tied = { ...style, cut: 'tied_high_1812', facial: [], tail_cm: 20 };
  const t0 = growHair({ hair: cap, root, style: tied, lod: 0, seed: 'a' });
  assert(t0.grown.tail > 0 && t0.grown.scalp > 0, 'a tied cut grows its tail beside the scalp');
  const t2 = growHair({ hair: cap, root, style: tied, lod: 2, seed: 'a' });
  assert(t2 && t2.grown.tail === CARDS.lods[2].tail && t2.grown.scalp === 0, 'LOD2 grows the tail alone');
  assert.equal(growHair({ hair: cap, root, style: { ...tied, tail_cm: 0 }, lod: 2, seed: 'a' }), null, 'no tail, nothing at LOD2');
}

// Photo defaults use the portrait's one facial layer. Visitors keep explicit choices.
{
  const style={cut:'short_side_part_1904',colour:'dark_brown',facial:['moustache','brows_straight']};
  for(const visitor of [false,true]){
    const {root}=figure();root.userData.chiPhotoFace={id:'photo-facial-layer-test',customize_colour:visitor};
    const done=dressHair(root,{lod:0,person:'photo-facial-layer-test',year:1904,style});
    assert.equal(done.grown.facial.moustache>0,visitor,'only a visitor-selected moustache grows over a photograph');
    assert(!done.grown.facial.brows_straight,'photographed eyebrows stay a single layer');
    assert.deepEqual(style.facial,['moustache','brows_straight'],'the appearance table remains immutable');
  }
}

// 2. dressHair: one skinned sibling of the cap, no texture, its card vertices skinned to the
//    same world points the cap's own would be, the cap made solid beneath them.
{
  const { root, cap, skin, skeleton } = figure();
  // Hans is clean-shaven; a moustache is grown here through a style of the same table.
  const done = dressHair(root, { lod: 0, person: 'pa1904_otis_f_r_c1900_hans_johnson', year: 1904, style: { ...PEOPLE_HAIR.pa1904_otis_f_r_c1900_hans_johnson, facial: ['moustache'] } });
  assert(done?.mesh?.isSkinnedMesh, 'a skinned card mesh');
  const mesh = done.mesh;
  assert.equal(mesh.parent, cap.parent, 'beside the cap');
  assert.equal(mesh.skeleton, cap.skeleton, 'on the cap\'s own skeleton');
  assert.equal(mesh.castShadow, false);
  assert.equal(mesh.material.map, null, 'no texture');
  assert.equal(mesh.material.name, 'hair_cards');
  assert.equal(cap.material.alphaTest, CARDS.cap_alpha_test, 'the cap is solid beneath the cards');
  assert(done.grown.facial.moustache > 0, 'a moustache is grown');
  // Pose the head; a card vertex moves exactly as a cap point there would.
  skeleton.bones[1].rotation.set(.3, -.4, .1); root.updateMatrixWorld(true); skeleton.update();
  const pos = mesh.geometry.attributes.position, v = new THREE.Vector3();
  for (const i of [0, Math.floor(pos.count / 2), pos.count - 1]) {
    const metric = v.fromBufferAttribute(pos, i).clone();
    const card = mesh.applyBoneTransform(i, v.clone()).applyMatrix4(mesh.matrixWorld);
    // The cap's geometry for that metric point is metric / UNIT; skin it as the cap would be.
    const q = metric.clone().sub(new THREE.Vector3()).divideScalar(UNIT);
    const capWorld = q.applyMatrix4(cap.bindMatrix).applyMatrix4(new THREE.Matrix4().multiplyMatrices(skeleton.bones[1].matrixWorld, skeleton.boneInverses[1]));
    assert(card.distanceTo(capWorld) < 1e-5, `card vertex ${i} skins with the cap: ${card.distanceTo(capWorld)}`);
  }
  // The moustache sits below the eyes, in front, within its region (and the length it falls).
  const f = headFrame(cap, root), r = FACIAL_HAIR.moustache.region_cm;
  const cards = mesh.geometry.attributes.chiCard;
  let roots = 0;
  for (let i = 0; i < pos.count; i++) {
    if (cards.getY(i) !== 0) continue;
    const l = v.fromBufferAttribute(pos, i).clone().sub(f.o);
    const y = l.dot(f.y) * 100, z = l.dot(f.z) * 100;
    if (z > 1 && y < -3) { roots++; assert(y > r.y[0] - 1 && y < r.y[1] + 1, `a moustache root at ${y.toFixed(2)} cm`); }
  }
  assert(roots > 0, 'moustache roots found in front of the face');
  // Shader: spliced once at each anchor, a key of its own, under any prior hook.
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mesh.material.onBeforeCompile(shader, null);
  for (const marker of ['if ( vChiSkinP.y > hatY ) discard;', 'void chiHairDirect(', 'normal = normalize( normal * faceDirection );', 'float tipAt = 1.0 - h * 0.45;'])
    assert.equal(shader.fragmentShader.split(marker).length, 2, `once: ${marker}`);
  const fragment = shader.fragmentShader;
  assert(fragment.indexOf('fwidth( s )') >= 0 && fragment.indexOf('fwidth( s )') < fragment.indexOf('if ( vChiSkinP.y > hatY ) discard;'),
    'sample the strand footprint before hat clipping');
  assert(fragment.includes('mix( tipAt, 0.775, unresolved )') && fragment.includes('1.075, unresolved )'),
    'subpixel strands average both taper and pigment');
  assert(fragment.includes('hatY - vChiSkinP.y'), 'shade follows the active hat band');
  assert(shader.vertexShader.includes('attribute vec3 chiStrandT;') && shader.vertexShader.includes('tObj = ( skinMatrix * vec4( tObj, 0.0 ) ).xyz;'));
  // T-4324 round 3: the filtered strand edge (human-strand-edge.js) is on by default, so its samples uniform and key ride along.
  assert.deepEqual(Object.keys(shader.uniforms).sort(), ['chiCards', 'chiHair', 'chiHairMotion', 'chiHairRoot', 'chiHatAt', 'chiHatRim', 'chiSkinRest', 'chiStrandSamples']);
  assert.equal(mesh.material.customProgramCacheKey(), '|chicago-strands-v3-motion|strand-edge-h39-v1');
  assert(shader.uniforms.chiHairMotion, 'the near scalp has its own motion uniform');
  // A hat put on later: strands above its band are cut; taken off, none are.
  skeleton.bones[1].rotation.set(0, 0, 0); root.updateMatrixWorld(true);
  const hatGeo = new THREE.CylinderGeometry(.1, .1, .15, 24, 1, true);
  hatGeo.translate(C.x, 1.69 + .075, C.z);
  hatGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(hatGeo.attributes.position.count * 4).fill(0).map((_, k) => (k % 4 === 0 ? 1 : 0)), 4));
  hatGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(hatGeo.attributes.position.count * 4).fill(0).map((_, k) => (k % 4 === 0 ? 1 : 0)), 4));
  const hatBones = skeleton.bones, hatInv = hatBones.map(b => new THREE.Matrix4().copy(b.matrixWorld).invert());
  const hat = new THREE.SkinnedMesh(hatGeo, new THREE.MeshStandardMaterial({ name: 'headwear__silk_top_hat' }));
  hat.name = 'livery:top_hat';
  cap.parent.add(hat); hat.bind(new THREE.Skeleton(hatBones, hatInv), new THREE.Matrix4().copy(root.matrixWorld));   // its own binds, in metres from the root, as a livery file
  for (let k = 0; k < 30; k++) mesh.onBeforeRender();
  mesh.onBeforeRender();
  const band = mesh.material.userData.chiCards.value.z;
  assert(Math.abs(band - 1.69) < 1e-3, `the hat's band cuts the strands at 1.69 m: ${band}`);
  hat.removeFromParent();
  for (let k = 0; k < 31; k++) mesh.onBeforeRender();
  assert(mesh.material.userData.chiCards.value.z > 100, 'no hat, no cut');
  // The far levels keep the cap alone.
  assert.equal(dressHair(figure().root, { lod: 2, person: 'pa1904_otis_f_r_c1900_hans_johnson', year: 1904 }), null);
}

// T-3792: per-body uniforms retain one shared program, and motion never rewrites
// CPU geometry or moves another body's hair. Light tails keep the static path.
{
  const a = figure(), b = figure(), style = { cut: 'short_side_part_1904', colour: 'dark_brown', facial: [] };
  const ha = dressHair(a.root, { lod: 1, person: 'shared-hair-test', year: 1904, style });
  const hb = dressHair(b.root, { lod: 1, person: 'shared-hair-test', year: 1904, style });
  assert(ha?.runtime && hb?.runtime);
  assert.notEqual(ha.mesh.material, hb.mesh.material, 'two bodies own independent material uniforms');
  assert.equal(ha.mesh.material.customProgramCacheKey(), hb.mesh.material.customProgramCacheKey(), 'the GPU program remains shared');
  assert.equal(ha.mesh.material.alphaToCoverage,true,'existing MSAA resolves strand edges');
  assert.equal(ha.mesh.material.alphaHash,false,'no noisy hashing without temporal accumulation');
  assert.equal(ha.mesh.material.alphaTest,.5,'MSAA-off devices retain the original deterministic cutoff');
  assert(ha.runtime.triangles>0,'existing styles also count against the near-card triangle budget');
  assert.equal(ha.runtime.triangles,(ha.mesh.geometry.index.count+(ha.face?.geometry.index.count??0))/3);
  assert.equal(ha.runtime.addedTriangles,0,'existing style triangles are distinct from newly introduced geometry');
  ha.runtime.enable(false);assert(!ha.mesh.visible&&a.cap.visible&&a.skin.visible,'admission changes only optional cards');
  ha.runtime.enable(true);assert(ha.mesh.visible,'a close head can regain its detail');
  const before = ha.mesh.geometry.attributes.position.array.slice();
  ha.runtime.advance(.1, { root: a.root, heading: 0 }, { motion_m: .008 });
  assert.notEqual(ha.mesh.material.userData.chiHairMotion.value.x,0);
  assert.equal(hb.mesh.material.userData.chiHairMotion.value.x,0,'a neighbouring body remains still');
  assert.deepEqual(ha.mesh.geometry.attributes.position.array,before,'motion is a GPU deformation, without CPU buffer rewrites');
  // T-4303: a card vertex by the body (here the synthetic face) bends only as far as its room.
  const bend = Array.from(ha.mesh.geometry.attributes.chiHairFree.array);
  assert(bend.every(x=>x>=0&&x<=1)&&bend.filter(x=>x===1).length>=.95*bend.length,'scalp vertices can bend');
  let disposedA=0,disposedB=0;
  ha.mesh.material.addEventListener('dispose',()=>disposedA++);hb.mesh.material.addEventListener('dispose',()=>disposedB++);
  ha.dispose();ha.dispose();assert.equal(disposedA,1);assert.equal(disposedB,0);hb.dispose();assert.equal(disposedB,1);
  const far = dressHair(figure().root,{lod:2,person:'static-tail-test',year:1812,style:{cut:'tied_high_1812',colour:'dark_brown',facial:[],tail_cm:20}});
  assert(far?.mesh);assert.equal(far.runtime,null);assert.equal(far.mesh.material.userData.chiHairMotion,null);
  assert(!far.mesh.geometry.attributes.chiHairFree,'Light adds no dynamic vertex buffer');far.dispose();
}

// 3. The table: every row's cut, pieces and colour exist; every choice is graded and said why;
//    every person named is a person of that year.
const people = {};
for (const year of [1835, 1904]) {
  const doc = JSON.parse(await fs.readFile(new URL(`data/sidecars/${year}/people.json`, here), 'utf8'));
  for (const p of doc.people ?? doc) people[p.id] = year;
}
for (const [id, row] of Object.entries(PEOPLE_HAIR)) {
  assert(HAIR_CUTS[row.cut], `${id}: cut ${row.cut}`);
  assert(HAIR_COLOURS[row.colour], `${id}: colour ${row.colour}`);
  for (const piece of row.facial) assert(FACIAL_HAIR[piece], `${id}: ${piece}`);
  assert(['reconstructed', 'inferred', 'attested'].includes(row.grade), `${id}: grade`);
  assert(row.grade === 'reconstructed' || row.source_id, `${id}: a sourced grade names its source`);
  assert(row.basis.length >= 60, `${id}: basis`);
  assert(people[id], `${id} is a person in the people sidecars`);
}
for (const [year, row] of Object.entries(ERA_DEFAULT)) assert(HAIR_CUTS[row.cut] && HAIR_COLOURS[row.colour], `era ${year}`);
assert.equal(hairFor('rc_bardwell_otis', 1835).cut, 'brushed_forward_1835');
assert.equal(hairFor('someone_else', 1904).cut, ERA_DEFAULT[1904].cut);
assert.equal(hairFor(null, 1600), null, 'no era, no hair grown');
// T-3452: the era defaults are men's cuts, so every woman a standing figure draws has her own
// row; and the 1812 private (anonymous, no person id) grows no strands under his felt cap,
// because no era cut is set for 1812 — the cleared short04 cap he was dressed over shows instead.
{
  const sexOf = JSON.parse(await fs.readFile(new URL('data/humans/variation/axes.json', here), 'utf8')).assets;
  for (const year of ['1812', '1835', '1904']) {
    let index;
    try { index = JSON.parse(await fs.readFile(new URL(`data/humans/instances/${year}/index.json`, here), 'utf8')); } catch { continue; }
    for (const id of index.instances) {
      const rec = JSON.parse(await fs.readFile(new URL(`data/humans/instances/${year}/${id}.json`, here), 'utf8'));
      if (sexOf[rec.appearance.asset_id]?.sex !== 'female') continue;
      // T-3464: or her own looks file (data/humans/variation/looks/), whose hair names her cut and colour.
      let looks = null;
      try { looks = JSON.parse(await fs.readFile(new URL(`data/humans/variation/looks/${rec.person_id}.json`, here), 'utf8')); } catch { /* none */ }
      assert(rec.person_id && (PEOPLE_HAIR[rec.person_id] || (looks?.hair?.cut && looks.hair.drawn)), `${id}: a woman drawn in the town has her own hair row`);
    }
  }
}
assert.equal(hairFor(null, 1812), null, 'the 1812 private grows no strand hair under his cap');

// 4. Eyes: the iris and pupil take a cornea's dome, each eye about its own disc, once.
{
  const g = new THREE.BufferGeometry(), p = [], n = [];
  for (const side of [-1, 1]) for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, r = k % 2 ? .006 : .002;
    p.push(side * .03 + Math.cos(a) * r, 1.64 + Math.sin(a) * r, .125); n.push(0, 0, 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  const iris = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'eyes__iris', roughness: .4 }));
  const root = new THREE.Group(); root.add(iris);
  assert(domeCornea(iris, root), 'domed');
  assert(!domeCornea(iris, root), 'once per geometry');
  const nn = g.attributes.normal;
  for (let i = 0; i < nn.count; i++) {
    const px = g.attributes.position.getX(i) - Math.sign(g.attributes.position.getX(i)) * .03, py = g.attributes.position.getY(i) - 1.64;
    const r = Math.hypot(px, py), tilt = Math.hypot(nn.getX(i), nn.getY(i));
    assert(nn.getZ(i) > .5, 'still facing out');
    if (r > .004) assert(tilt > .4 && (nn.getX(i) * px + nn.getY(i) * py) > 0, `the rim tilts outward: ${tilt}`);
  }
  dressSkin(root);
  // T-3762: the reviewed broader reflection replaces the old sharp glare.
  // Keep exact calibration checks and the eye's gloss relative to the skin.
  assert.equal(iris.material.roughness, .14, 'the cornea has the reviewed softer highlight');
  assert.equal(iris.material.envMapIntensity, 1.4, 'the cornea retains a bounded sky catchlight');
  assert(iris.material.roughness < SKIN.roughness, 'the cornea remains glossier than skin');
}

// 4b. A worn-up bun shares the cap's material and comes first in the file (T-3423): the
//     strands still grow from the scalp cap, the largest hair mesh, never from the bun.
{
  const { root, cap } = figure();
  const bunGeom = new THREE.SphereGeometry(.035, 8, 6);
  const n = bunGeom.attributes.position.count;
  bunGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(4 * n).fill(0).map((_, i) => (i % 4 ? 0 : 1)), 4));
  bunGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(4 * n).fill(0).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const bun = new THREE.SkinnedMesh(bunGeom, new THREE.MeshStandardMaterial({ name: 'hair__makehuman_short04' }));
  cap.parent.add(bun); cap.parent.children.splice(cap.parent.children.indexOf(bun), 1); cap.parent.children.unshift(bun);
  bun.bind(cap.skeleton, new THREE.Matrix4());
  const mary = dressHair(root, { lod: 0, person: 'rc_flynn_mary', year: 1835 });
  assert(mary?.grown.scalp > 100, 'Mary\'s hair grows over her cap');
  assert.equal(mary.mesh.skeleton, cap.skeleton);
  assert.equal(cap.material.alphaTest, CARDS.cap_alpha_test, 'the cap, not the bun, is made solid beneath the cards');
  assert.equal(hairFor('rc_flynn_mary', 1835).cut, 'centre_part_knot_1835', 'a woman\'s cut, not the era\'s man\'s');
}

// 4c. A cap that is a cleared woman's hairstyle with its own strands (Mattie's bun, T-3434)
//     grows no scalp cards, keeps its own alpha cut, and still grows brows and lashes.
{
  const { root, cap } = figure();
  const before = cap.material.alphaTest;
  const mattie = dressHair(root, { lod: 0, person: 'glessner_williamson_martha_l', year: 1904 });
  assert.equal(hairFor('glessner_williamson_martha_l', 1904).cut, 'drawn_back_bun_1904');
  assert.equal(HAIR_CUTS.drawn_back_bun_1904.scalp_cards, false);
  assert(mattie === null || mattie.grown.scalp === 0, `no scalp cards over her bun: ${mattie?.grown.scalp}`);
  assert.equal(cap.material.alphaTest, before, 'her cap keeps its own alpha cut');
  assert(FACIAL_HAIR.lashes_upper && hairFor('rc_flynn_mary', 1835).facial.includes('lashes_upper'), 'both women grow lashes');
  // T-3493 (owner: lashes read "like they are double eyebrows ... her eyelashes dont move"):
  // lashes root on the upper lid's own edge, free of the skin, and a brow colour of a row's own
  // names a colour of the table.
  const lash = FACIAL_HAIR.lashes_upper;
  assert(lash.lid === 'upper' && lash.per_cm > 0 && lash.rise > 0 && !lash.region_cm, 'lashes grow on the lid edge, not combed over a region');
  for (const [id, row] of Object.entries(PEOPLE_HAIR)) if (row.brow_colour) assert(HAIR_COLOURS[row.brow_colour], `${id}: brow colour ${row.brow_colour}`);
  assert.equal(hairFor('glessner_frances_m', 1904).brow_colour, 'light_brown', 'Frances\'s brows are lighter than her hair');
  // T-3456 (owner: brows "super clumpy bunchy"): the fine brow is rooted point by point and
  // evenly spaced, its hairs rising at the nose and falling at the tail.
  const brow = FACIAL_HAIR.brows_fine;
  assert(brow.exact && brow.even > 0, 'fine brows are rooted point by point, evenly');
  assert(brow.fall_ends[0] < 0 && brow.fall_ends[1] > 0, 'fine brow hairs rise at the nose, fall at the tail');
}

// 4d. A bald crown (T-3440, Glessner): cards root only below the bald line, the cap (a full
//     head of hair in its texture) is never drawn, near or far, and an undercoat in the hair's
//     colour lies on the cap's own triangles where the fringe grows, skinned with the cap.
{
  // A cap that comes down the sides and back, as a real one does, below the bald line.
  const lowCap = () => {
    const fig = figure(), g = fig.cap.geometry, pos = g.attributes.position, kept = [];
    const full = new THREE.SphereGeometry(R_HEAD, 48, 32).index.array;
    for (let t = 0; t < full.length; t += 3) {
      const ys = [full[t], full[t + 1], full[t + 2]].map(i => pos.getY(i) * UNIT - C.y), zs = [full[t], full[t + 1], full[t + 2]].map(i => pos.getZ(i) * UNIT - C.z);
      if (Math.min(...ys) > -.06 && Math.max(...zs) < .06) kept.push(full[t], full[t + 1], full[t + 2]);
    }
    g.setIndex(kept);
    return fig;
  };
  const { root, cap, skin } = lowCap();
  const row = hairFor('glessner_john_j', 1904), cut = HAIR_CUTS[row.cut];
  assert(cut.bald && row.grade === 'attested' && row.source_id, 'his fringe is read from his portrait');
  const g = growHair({ hair: cap, skin, root, style: { ...row, facial: [] }, lod: 0, seed: 'glessner_john_j' });
  assert(g.grown.scalp > 100, `a fringe grows: ${g.grown.scalp}`);
  const f = headFrame(cap, root), v = new THREE.Vector3();
  // Every fringe card's root (its first two vertices) is on the fringe; the thin cover over the
  // crown (T-3553, `cut.crown`) roots only above the line, few and fine.
  assert(cut.crown && g.grown.crown > 50 && g.grown.crown <= Math.round(CARDS.lods[0].scalp * cut.crown.share), `a thin crown: ${g.grown.crown}`);
  const crownFrom = g.crownFrom;
  let crownRoots = 0, crownOnTop = 0;
  for (let i = 0; i < g.card.length / 4; i++) {
    if (g.card[4 * i + 1] !== 0) continue;
    const onFringe = keepsHair(cut, f, v.fromArray(g.position, 3 * i).addScaledVector(f.y, -.003));
    if (i < crownFrom) assert(onFringe, 'no fringe card roots on the bald crown');
    else { crownRoots++; if (!onFringe) crownOnTop++; }
  }
  assert(crownRoots > 0 && crownOnTop / crownRoots > .9, `the thin cover roots over the crown: ${crownOnTop} of ${crownRoots}`);
  // T-4367. Fine temple hairs lose the flat ribbon end, including at LOD1
  // resolutions where the strand pattern itself is smaller than a pixel.
  const widthAt = i => v.fromArray(g.position, 3*i).distanceTo(new THREE.Vector3().fromArray(g.position, 3*(i+1)));
  let rootWidth = 0, tips = 0;
  for (let i = 0; i < crownFrom; i += 2) {
    if (g.card[4*i+1] === 0) rootWidth = widthAt(i);
    if (g.card[4*i+1] === 1) {
      const w = widthAt(i);
      assert(w > 0 && w < rootWidth * .2, 'each ribbon tapers to a fine, nonzero tip');
      tips++;
    }
  }
  assert.equal(tips, g.grown.scalp);
  assert(g.undercoat?.length > 30, 'an undercoat where the fringe grows');
  for (const i of g.undercoat) assert(!g.scalp.bare?.[i], 'the undercoat is never on the bald crown');
  const done = dressHair(root, { lod: 0, person: 'glessner_john_j', year: 1904 });
  assert(done && cap.visible === false, 'the cap is not drawn over a bald crown');
  const under = cap.parent.children.find(o => o.name === 'hair_undercoat');
  assert(under?.isSkinnedMesh && under.skeleton === cap.skeleton && !under.material.map, 'the undercoat is skinned with the cap, no texture');
  const far = lowCap();
  assert.equal(dressHair(far.root, { lod: 2, person: 'glessner_john_j', year: 1904 }), null);
  assert.equal(far.cap.visible, false, 'far off, the head reads bare, not capped in dark hair');
  for (const piece of row.facial) assert(FACIAL_HAIR[piece], piece);
}

// 4e. Spectacles (T-3440): only for a person whose portrait shows them, with its source;
//     round rims centred in front of each eye, a bridge, temples back to the ears, all skinned
//     to the head bone; none at the far levels.
{
  for (const [id, sp] of Object.entries(PEOPLE_SPECTACLES)) {
    assert(sp.grade === 'attested' && sp.sources.length && sp.basis.length >= 60, `${id}: spectacles sourced`);
    assert(people[id], `${id} is a person`);
  }
  assert.equal(spectaclesFor('pa1904_otis_f_r_c1900_hans_johnson'), null);
  const { root, skin } = figure();
  const fit = fitSpectacles(skin, root, PEOPLE_SPECTACLES.glessner_john_j);
  assert(fit, 'fitted');
  const f = fit.frame, P = fit.lens.position;
  // The two lens centres: in front of the eyes, one either side of the nose.
  const c1 = new THREE.Vector3().fromArray(P, 0), c2 = new THREE.Vector3().fromArray(P, 3 * (P.length / 6));
  for (const c of [c1, c2]) {
    const l = c.clone().sub(f.o);
    assert(l.dot(f.z) > .005 && Math.abs(l.dot(f.y)) < .01, `a lens in front of an eye: ${l.toArray().map(x => x.toFixed(3))}`);
  }
  assert(Math.sign(c1.clone().sub(f.o).dot(f.x)) !== Math.sign(c2.clone().sub(f.o).dot(f.x)), 'one lens either side');
  const done = dressSpectacles(root, { lod: 0, person: 'glessner_john_j' });
  assert.equal(done?.meshes.length, 2, 'wire and lenses');
  const head = skin.skeleton.bones.findIndex(b => b.name === 'head');
  for (const m of done.meshes) {
    assert(m.isSkinnedMesh && m.skeleton === skin.skeleton, 'skinned to the face\'s skeleton');
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) assert(si.getX(i) === head && sw.getX(i) === 1, 'wholly on the head bone');
  }
  const reference=(JSON.parse(await fs.readFile(new URL('data/humans/variation/person_photo_references.json',here)))).people.find(p=>p.person_id.endsWith('alice_m_sterling'));
  const light=figure().root;light.userData.chiPhotoFace={historical:{spectacles:reference.spectacles}};
  const lightSpecs=dressSpectacles(light,{lod:2,person:reference.person_id});
  assert.equal(lightSpecs?.meshes.length,2,'Alice’s explicit photographic wire spectacles remain in the close Light model');
  const triangles=lightSpecs.meshes.reduce((n,m)=>n+m.geometry.index.count/3,0);
  assert(triangles<=1600,'the existing small spectacle geometry budget also bounds Light');
  assert(lightSpecs.meshes.every(m=>!m.material.map),'spectacles add no texture');
  const multiView=figure().root;multiView.userData.chiLikenessSkin={spectacles:reference.spectacles};
  const multiSpecs=dressSpectacles(multiView,{lod:2,person:reference.person_id});
  assert.equal(multiSpecs?.meshes.length,2,'a full-head multi-view skin retains Alice’s separate period spectacles');
  assert.equal(multiSpecs.meshes.reduce((n,m)=>n+m.geometry.index.count/3,0),triangles,'the full-head path adds no spectacle geometry');
  assert.equal(dressSpectacles(light,{lod:3,person:reference.person_id}),null,'the far silhouette still has no spectacle geometry');
  assert.equal(dressSpectacles(figure().root, { lod: 2, person: 'glessner_john_j' }), null, 'none far off');
  assert.equal(dressSpectacles(figure().root, { lod: 0, person: 'rc_flynn_mary' }), null, 'none for someone without');
}

// 5. Every person: humans.js grows each near body's hair after it measures its height.
const humans = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
assert(/import \{ dressHair(Steps)?(, dressHeadcloth)? \} from '\.\/human-hair\.js';/.test(humans));
assert(/this\.proxy\.scale\.y = [^\n]*\n[\s\S]{0,400}dressHair(Steps)?\(scene, \{ lod,/.test(humans), 'build() grows the hair, after the height is measured');
assert(/dressHair(Steps)?\(scene[^\n]*\n[\s\S]{0,800}dressSpectacles\(scene, \{ lod,/.test(humans), 'build() puts on spectacles after the hair (T-3440)');
// Liberty: the hair supplement under L418 names this ticket.
const liberties = await fs.readFile(new URL('docs/LIBERTIES.md', here), 'utf8');
assert(/\*\*Strand hair, beards and eyes \(2026-11-06, T-3414\):\*\*/.test(liberties), 'L418 carries the hair supplement');
hooks.deregister();
console.log('human-hair: cards hug the cap and skin with it, seeded per person, near levels only, facial hair in its region, no texture, spliced once, cut under a hat, table graded, cornea domed, bald crown and spectacles (T-3440), grown in steps (T-3639), every body: PASS');
