// SPDX-License-Identifier: GPL-3.0-or-later
// T-4700. Pick the visit's material variants once, before any town assets
// are created. A detail change must not produce two kinds of the same road
// when a tile is evicted and recreated. Live Ultra, XR and evidence checks
// stay with their existing passes. Never change the saved graphics settings.
export function resolveStreetRealism(params, { eligible, detail, touch, year } = {}) {
  const full = !!eligible && !touch && detail === 'full';
  const defaults = full && params.get('realism') !== '0';
  const enabled = (name, normal = defaults) =>
    params.has(name) ? params.get(name) === '1' : normal;
  return Object.freeze({
    plankWear: enabled('plankWear'),
    hexGrit: enabled('hexGrit'),
    rootDetail: enabled('rootDetail'),
    barkRelief: enabled('barkRelief'),
    riverGlint: year === '1871' && enabled('riverGlint'),
    cloudRims: enabled('cloudRims'),
    flagCloth: enabled('flagCloth'),
    sharedGusts: enabled('sharedGusts'),
    lampFalloff: (year === '1871' || year === '1904') && enabled('lampFalloff'),
    windowGlass: year === '1871' && enabled('windowGlass'),
    momentum: enabled('momentum'),
    roomEcho: enabled('roomEcho'),
    paneRefl: year === '1904' && enabled('paneRefl'),
    pierFlow: year === '1871' && enabled('pierFlow'),
    neutral: params.has('grade') ? params.get('grade') === 'neutral' : defaults,
    // These effects only draw into the existing Ultra target.
    softSmoke: enabled('softSmoke'),
    wetReflections: !!eligible && enabled('wetReflections'),
    brickBounce: !!eligible && year === '1871' && enabled('brickBounce'),
    sunHaze: !!eligible && enabled('sunHaze'),
    // Keep the extra steering cost explicit until the sparse-frame tests pass.
    reciprocal: !!eligible && year === '1893' && enabled('reciprocal', false),
  });
}
