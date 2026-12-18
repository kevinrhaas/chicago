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
    // Keep the same four draws per scrap. Their age and the split
    // below follow the same seed on every visit to this woodland.
    const split=j%3===0, spread=.63+(r-65)/193;
    ctx.scale(spread,.72+.23*Math.sin(j*4.17));
    for (const s of [-1,1]) {
      ctx.fillStyle = 'rgb('+(r+s*20)+',255,'+(128+s*58)+')';
      ctx.beginPath();
      ctx.moveTo(0,.11);
      ctx.quadraticCurveTo(.042*s,.092,.044*s,.031);
      if(split && s===1) ctx.lineTo(.014,-.006);
      ctx.lineTo(.047*s,-.013);
      ctx.quadraticCurveTo(.035*s,-.062,0,-.1);
      ctx.lineTo(.009*s,-.016);
      ctx.fill();
    }
    ctx.strokeStyle='rgb('+(r+61)+',255,134)';
    ctx.lineWidth=.008;
    ctx.beginPath();
    ctx.moveTo(-.013,.147); ctx.quadraticCurveTo(.012,.063,0,-.076);
    ctx.moveTo(-.036,-.023); ctx.lineTo(.003,.012);
    if(!split) ctx.lineTo(.034,-.018);
    ctx.stroke();
    ctx.restore();
  }
  ctx.lineCap = 'round';
  for (const pass of [0,1]) {
    ctx.strokeStyle = pass ? 'rgb(151,255,158)' : 'rgb(39,255,67)';
    ctx.lineWidth = pass ? .017 : .036;
    ctx.beginPath();
    ctx.moveTo(.21,.94); ctx.lineTo(.43,.58); ctx.lineTo(.58,.43); ctx.lineTo(.69,.1);
    ctx.moveTo(.43,.58); ctx.lineTo(.35,.38); ctx.lineTo(.38,.24);
    ctx.moveTo(.58,.43); ctx.lineTo(.73,.37); ctx.lineTo(.8,.31);
    ctx.moveTo(.73,.37); ctx.lineTo(.82,.38);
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
      ctx.stroke();
      // Shallow chevrons on clover, alternate ribs on knotweed.
      ctx.strokeStyle=clover ? 'rgb(236,0,151)' : 'rgb(171,0,125)';
      ctx.lineWidth=clover ? .019 : .006;
      ctx.beginPath();
      if (clover) {
        ctx.moveTo(-.046,-.056); ctx.lineTo(0,-.082); ctx.lineTo(.046,-.056);
      } else {
        ctx.moveTo(-.019,-.062); ctx.lineTo(0,-.039);
        ctx.moveTo(0,-.05); ctx.lineTo(.018,-.073);
      }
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
      const x = .09 + .82*crown + .074*(rand()-.5);
      // T-4381. Shoots from a shared runner bow together, with a few
      // crossings. Avoid a fan converging on the centre of every tile.
      const drift = .19*Math.sin(crown*12.6 + i*2.4);
      // Keep drooping tips inside the tile to avoid a clipped end.
      const lean = Math.max(.046-x, Math.min(.954-x, drift + (rand()-.5)*(basal ? .34 : .41)));
      const old = j < (basal ? 15 : 6);
      const length = (old ? .23 : .48) + rand() * (old ? .24 : .5);
      const fall = old ? .56 : (basal ? .47 : .72) * Math.abs(lean);
      const half = (.005 + .011 * rand()) * (basal ? .59 : .74);
      const light = Math.round(98 + 94 * rand());
      const roll = Math.floor(rand() * 255);
      // Older leaves lean out and over. The fresh blades often
      // counter-bend as they emerge between older neighbours.
      const bend = (rand() - .5) * (basal ? .57 : .38) - .48*lean;
      const point = (t, side) => [
        x + lean*t*t + bend*t*(1-t) + side*half*(1-t*t),
        1 - length*(t + t*(1-t)*.74 - fall*t*t*t),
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
