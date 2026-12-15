/**
 * Reconstructed basal foliage of a grass clump. The species, its site, colour,
 * width, maturity and maximum height all come from the existing matrix draw.
 * A fine tiller is a leaf of that same plant. Nothing is planted off the
 * approved station, even at a wet or trampled edge.
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js';

// The near and carry rings share their template with the low mat form.
// Only these two species carry a mat tile. The placement and its dates still
// come from each zone's own draw. No clover is mixed into a grass stand.
export function matFamily(sp) {
  if (sp.form !== 'mat_prostrate') return 0;
  if (sp.id === 'trifolium_repens') return -1;
  if (sp.id === 'polygonum_aviculare') return -2;
  return 0;
}

// Visual responses of the basal foliage, not a second species lottery.
// Ground already selects the community, including era-specific replacements.
// 0 mixed prairie, 1 wet grass, 2 tussock, 3 woody litter, 4 sand, 5 lot.
export function swardFamily(sp, zone) {
  const mat = matFamily(sp);
  if (mat) return mat;
  if (zone === 5 || zone === 6 || zone === 7) return 3;
  if (zone === 8 || zone === 9) return 4;
  if (zone === 10 || zone === 11) return 5;
  if (sp.form === 'sedge_tussock') return 2;
  if (zone === 1 || zone === 3) return 1;
  return 0;
}

// A broken fork and scraps of last year's canopy on an outward, almost
// horizontal fan. Strokes share the atlas's light, straw and roll channels.
function paintLitter(ctx, rand) {
  for (let j = 0; j < 22; j++) {
    ctx.save();
    ctx.translate(.12+.76*rand(),.15+.74*rand());
    ctx.rotate(rand()*6.28);
    const r = 65+Math.floor(rand()*110);
    for (const s of [-1,1]) {
      ctx.fillStyle = 'rgb('+(r+s*20)+',255,'+(128+s*58)+')';
      ctx.beginPath();
      ctx.moveTo(0,.11);
      ctx.bezierCurveTo(.07*s,.08,.04*s,-.04,0,-.1);
      ctx.lineTo(.012*s,-.016);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.lineCap = 'round';
  for (const pass of [0,1]) {
    ctx.strokeStyle = pass ? 'rgb(151,255,158)' : 'rgb(39,255,67)';
    ctx.lineWidth = pass ? .017 : .036;
    ctx.beginPath();
    ctx.moveTo(.21,.94); ctx.lineTo(.43,.58); ctx.lineTo(.58,.43); ctx.lineTo(.69,.1);
    ctx.moveTo(.43,.58); ctx.lineTo(.35,.38); ctx.lineTo(.38,.24);
    ctx.moveTo(.58,.43); ctx.lineTo(.8,.31);
    ctx.stroke();
    ctx.translate(.004,-.005);
  }
}

function paintMat(ctx, clover, rand) {
  for (let k = 0; k < (clover ? 15 : 6); k++) {
    const x = .1 + .8*rand(), y = .12 + .73*rand();
    ctx.strokeStyle = 'rgb(85,30,128)';
    ctx.lineWidth = .007;
    ctx.beginPath();
    ctx.moveTo(.5,1);
    ctx.lineTo(x,y);
    ctx.stroke();
    const angle = rand()*6.28;
    for (let i = 0; i < (clover ? 3 : 8); i++) {
      const f = clover ? 1 : .2+i*.11;
      ctx.save();
      ctx.translate(.5+(x-.5)*f, 1+(y-1)*f);
      ctx.rotate(clover ? angle+i*2.094 : (i%2 ? 1 : -1) + .6*(x-.5));
      ctx.fillStyle = 'rgb('+Math.round(106+rand()*116)+',0,'+Math.floor(rand()*255)+')';
      ctx.beginPath();
      if (clover) {
        ctx.moveTo(0,0);
        ctx.bezierCurveTo(-.122,-.069,-.051,-.14,0,-.108);
        ctx.bezierCurveTo(.051,-.14,.122,-.069,0,0);
      } else {
        ctx.moveTo(0,0);
        ctx.quadraticCurveTo(-.05,-.055,0,-.122);
        ctx.quadraticCurveTo(.05,-.055,0,0);
      }
      ctx.fill();
      ctx.strokeStyle = 'rgb(216,0,130)';
      ctx.lineWidth = .008;
      ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(0,-.076);
      if (clover) { ctx.moveTo(-.039,-.06); ctx.lineTo(0,-.082); ctx.lineTo(.039,-.06); }
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function swardAtlas() {
  const tile = 136; // eight tiles stay below the old 480 × 320 allocation
  const canvas = document.createElement('canvas');
  canvas.width = 4 * tile;
  canvas.height = 2 * tile;
  const ctx = canvas.getContext('2d');
  let state = 0x61835;
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Each blade is a bent, tapered ribbon. Encode light, dry straw and roll
  // separately, so thin interleaved blades can shade each other in a single
  // alpha-tested draw and still take the species colour and seasonal controls.
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate((i % 4) * tile, (1 - Math.floor(i / 4)) * tile);
    ctx.scale(tile, tile);
    ctx.beginPath();
    ctx.rect(.008, .008, .984, .984);
    ctx.clip();
    if (i >= 4 && i <= 6) {
      if (i === 6) paintLitter(ctx, rand);
      else paintMat(ctx, i === 4, rand);
      ctx.restore();
      continue;
    }
    // The final tile is low, spreading regrowth between taller blades.
    const basal = i === 7;
    for (let j = 0; j < (basal ? 64 : 35); j++) {
      // Low tillers share a handful of offset crowns. Vary the bearing
      // inside each group so their overlapping tips separate in silhouette.
      const crown = (j % 9 + .5)/9;
      const x = basal ? crown + .064*(rand()-.5) : .24 + .52*rand();
      const target = .06 + .88*rand();
      const lean = (target-x)*(basal ? .32 : .84)
        + (basal ? .105*Math.sin(crown*19.) : 0.);
      const old = j < (basal ? 15 : 6);
      const length = (old ? .23 : .48) + rand() * (old ? .24 : .5);
      const fall = old ? .44 : (basal ? .17 : .6) * Math.abs(lean);
      const half = (.005 + .012 * rand()) * (basal ? .59 : .86);
      const light = Math.round(87 + 117 * rand());
      const roll = Math.floor(rand() * 255);
      const bend = (rand() - .5) * (basal ? .43 : .21);
      const point = (t, side) => [
        x + lean * t * t + bend * t * (1-t) + side * half * (1 - t*t),
        1 - length * (t + t*(1-t)*.74 - fall*t*t),
      ];
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(...point(0, 0));
        for (let k = 0; k <= 8; k++) ctx.lineTo(...point(k/8, side));
        for (let k = 7; k >= 0; k--) ctx.lineTo(...point(k/8, -side*.08));
        ctx.closePath();
        ctx.fillStyle = 'rgb('+(light+side*22)+','+(old ? 255 : 0)+','+roll+')';
        ctx.fill();
      }
    }
    ctx.restore();
  }
  const map = paintedOnce(new THREE.CanvasTexture(canvas));
  map.name = 'prairie-basal-leaves';
  map.colorSpace = THREE.NoColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 2;
  return map;
}
