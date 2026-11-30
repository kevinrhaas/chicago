// SPDX-License-Identifier: GPL-3.0-or-later
// Real expression collaborators for tests that evaluate an extracted native actor/layer.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const three = process.env.C4D_THREE_MODULE ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
registerHooks({ resolve: (specifier, context, next) => specifier === 'three' ? { url: three, shortCircuit: true } : next(specifier, context) });
export const THREE = await import(three);
export const { createHumanExpression, createExpressionPool } = await import('../renderers/web/js/human-expression.js');

/** Lift the exact native distance predicate and standalone-pool owner with their constants. */
export function expressionTestScope(source, THREE) {
  const start = source.indexOf('export const HUMAN_TIERS'), last = source.indexOf('export const RECHECK_S', start), end = source.indexOf(';', last) + 1;
  const poolStart = source.indexOf('const standaloneExpressions = new Map();'), poolEnd = source.indexOf('export class HumanActor', poolStart);
  assert(start >= 0 && last > start && end > last && poolStart >= 0 && poolEnd > poolStart, 'native expression scope must resolve');
  const code = source.slice(start, end).replace(/^export /gm, '') + '\n' + source.slice(poolStart, poolEnd);
  return new Function('THREE', 'createExpressionPool', `${code}\nreturn { humanHoldsEye, standaloneExpressionPool };`)(THREE, createExpressionPool);
}
