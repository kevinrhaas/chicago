/**
 * shared-ones.js — one page buffer of 1.0s behind every all-reconstructed `_confidence` channel.
 *
 * The owner's iPhone, 2026-12-08 (1871 over the phone's memory, 936 MB on production against
 * the 925 a phone is allowed): the 1871 city writes a float `_confidence` of exactly 1 at every
 * vertex of its landmarks, grounds, openings, fronts, river front, street surfaces and viaduct,
 * and each mesh owned its own copy. A phone lets a layer's page arrays go once uploaded
 * (upload-release.js), but a mesh not yet drawn (a ground cell, a landmark out of reach) keeps
 * them, and the heap snapshot of the phone's arrival found 17.6 MB of these copies, all 1s.
 *
 * Here every such channel is a VIEW of one shared Float32Array: the page holds one buffer, and
 * WebGL's bufferData uploads only the view's own length, so the GPU holds what it did. The
 * values are read (confidence.js ranges, census) and never written, so sharing changes no
 * pixel and no reading. A view never outlives its need of the buffer: when a larger count is
 * asked for, a new, larger buffer is made and the old one goes with the last view on it.
 */

import * as THREE from 'three';

let ones = new Float32Array(0);

/** A `_confidence` attribute of `count` vertices, every one 1 (reconstructed), on the shared page buffer. */
export function onesAttribute(count) {
  const n = Math.max(0, Math.floor(count));
  if (n > ones.length) ones = new Float32Array(Math.max(n, ones.length * 2, 1 << 16)).fill(1);
  return new THREE.BufferAttribute(ones.subarray(0, n), 1);
}

/** QA: the length of the shared buffer (tools/test_shared_ones.mjs). */
export function sharedOnesLength() { return ones.length; }
