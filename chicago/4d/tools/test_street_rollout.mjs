// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { resolveStreetRealism } from '../renderers/web/js/street-realism.js';
const pick = (year, query = '', opts = {}) => resolveStreetRealism(
  new URLSearchParams(query), { year, eligible:true, detail:'full', ...opts });
const years = ['1812','1835','1871','1893','1904','1933'];
const none = p => assert.ok(Object.values(p).every(v => v === false));
for (const year of years) {
  const p = pick(year);
  assert.ok(Object.isFrozen(p));
  for (const name of ['plankWear','hexGrit','rootDetail','barkRelief','cloudRims','momentum','roomEcho','neutral','softSmoke','sunHaze'])
    assert.equal(p[name],true,name);
  assert.equal(p.riverGlint, year === '1871');
  for (const flag of ['barkRelief', 'riverGlint', 'cloudRims']) {
    const only = pick(year, 'realism=0&' + flag + '=1');
    assert.equal(only[flag], flag !== 'riverGlint' || year === '1871');
    none(Object.fromEntries(Object.entries(only).filter(([key]) => key !== flag)));
  }
  const street = {
    flagCloth: true,
    sharedGusts: true,
    wetReflections: true,
    lampFalloff: year === '1871' || year === '1904',
    windowGlass: year === '1871',
  };
  for (const [flag, expected] of Object.entries(street)) {
    assert.equal(p[flag], expected, year + ' ' + flag);
    const only = pick(year, 'realism=0&' + flag + '=1');
    assert.equal(only[flag], expected);
    none(Object.fromEntries(Object.entries(only).filter(([key]) => key !== flag)));
  }
  assert.equal(p.pierFlow, year === '1871');
  assert.equal(p.brickBounce, year === '1871');
  assert.equal(p.paneRefl, year === '1904');
  assert.equal(p.reciprocal,false);
  none(pick(year,'realism=0'));
  for (const opts of [{eligible:false},{touch:true},{detail:'light'},{detail:'balanced'}])
    none(pick(year,'',opts));
  for (const name of Object.keys(p)) {
    const q = name === 'neutral' ? 'grade=aces' : name+'=0';
    assert.deepEqual(pick(year,q),{...p,[name]:false});
  }
  assert.equal(pick(year,'grade=cinema').neutral,false);
  assert.equal(pick(year,'realism=0&grade=neutral').neutral,true);
  assert.equal(pick(year,'realism=0&hexGrit=1').hexGrit,true);
  assert.equal(pick(year,'reciprocal=1').reciprocal,year === '1893');
  none(pick(year,'sunHaze=1&brickBounce=1&reciprocal=1&wetReflections=1',{eligible:false}));
}
console.log('Street rollout: six years, boot profiles, individual controls, grade and rollback passed');
