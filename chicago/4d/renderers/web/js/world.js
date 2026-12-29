/**
 * world.js — sky, sun, light, environment, tone mapping.
 *
 * The sun is not art-directed. `data/scenes/1835.json` records a lighting
 * moment ("10:00", 1 July 1835) and `data/datum.json` records where that is
 * (41.8867 N, 87.6380 W); the azimuth and elevation are computed from those two
 * facts and drive both the sky and the single directional light. If the scene
 * date moves, the shadows move.
 *
 * On the clock: standard time zones did not exist in 1835 — they arrive with the
 * railroads in 1883. A time written against an 1835 scene can only mean LOCAL
 * MEAN time at that longitude, so that is how it is read here. It matters: the
 * datum longitude is 5h 50m west of Greenwich, nearly ten minutes off the
 * Central Standard meridian, and reading 10:00 as CST would put the sun in the
 * wrong place by about two and a half degrees.
 *
 * The sky's ABSOLUTE brightness, on the other hand, is not physics and has to be
 * calibrated — see SKY_EXPOSURE below.
 */

import * as THREE from 'three';
import { closeSun, CLOSE_TEXEL_M, stableTreeShadows } from './prairie-light.js';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  cloudSkyUniforms, createSkyClouds, installCloudShade, SKY_UNIFORMS_GLSL, SKY_COMPOSITE_GLSL,
} from './sky-clouds.js';
import {
  gradeAt, resolveTime, minutesOf, isHorizonReference, publishDaylight, NIGHT_KEY, NIGHT_KEY_COLOR,
  NIGHT_KEY_AZIMUTH, NIGHT_KEY_ELEVATION, LOW_SUN_COLOR, NIGHT_SKY_ZENITH,
  NIGHT_SKY_HORIZON, TWILIGHT_GLOW, DUSK_SKY_ZENITH, DUSK_SKY_HORIZON,
  SKY_FLOOR_HORIZON, SKY_FLOOR_ZENITH, moonlitGrade, setYearLight, setYearClock, clockAheadHours,
} from './time-of-day.js';
import { fairLook, fairClockAheadMin, FAIR_HAZE } from './fair-air-1933.js';
import { createNightSky } from './night-sky.js';
import { skyDirection as skyDirectionOf } from './sky-ephemeris.js';
import { installRainWet } from './rain-wet.js';

// T-3921: the clouds' shadows go into three's lit-material chunks before anything
// compiles (sky-clouds.js installCloudShade; off until the clouds' first picture).
installCloudShade();
// T-4161: and the rain's wet, the same way (rain-wet.js; nothing until the town is wet).
installRainWet();

const DEG = Math.PI / 180;

/**
 * The one free constant in the sky, and why it has a number rather than a
 * default.
 *
 * Preetham's model — which `Sky.js` implements — produces radiance in arbitrary
 * units: its `EE = 1000.0` "sun intensity" is a convention, not a measurement,
 * so the model fixes the sky's COLOUR but says nothing about where that colour
 * should sit on the exposure scale. three's own example papers over this by
 * running the whole scene at `toneMappingExposure = 0.5`, which is not available
 * here: the same exposure lights the buildings, and their albedo is evidence.
 *
 * So the sky gets its own exposure, and the number is measured rather than
 * dialled by eye. Against `dupage_tallgrass_2018-07-24.jpg` — a verified 24 July
 * photograph of Illinois tallgrass at this latitude, framed the way the standard
 * `prairie_west` shot is framed — the sky reads sRGB (101,153,209) about 15°
 * above the horizon, (125,165,205) at 8°, (137,166,200) at 4°. Running this
 * shader through the same ACES + sRGB chain the renderer uses, 0.045 lands the
 * 1835 sky within a few units of all three at the shot's own view azimuth. The
 * scene default of 1.0 rendered (245,252,255) — a white wash at every elevation,
 * which is what the baseline showed.
 *
 * It is applied to the sky ALONE. It is deliberately NOT a change to
 * `toneMappingExposure`, which would move the ground, the water and every
 * documented wall colour with it.
 *
 * What it does NOT fix, because a single scalar cannot: the SHAPE of the sky
 * with elevation. Exposure moves all three channels at every elevation together;
 * the error against the photograph was concentrated in red and green, and only
 * near the horizon. That is HORIZON_RESTORE below.
 */
const SKY_EXPOSURE = 0.045;
/**
 * T-4180: the 1871 coal smoke's veil over the sky is the sky's own brightness times this, in the
 * smoke's grey-brown: a pale, milky sky rather than a darker one. Reconstructed by eye
 * (L-1871-city-weathering-4025), not measured.
 */
export const VEIL_LIFT = 1.15;

/**
 * The calibrated exposure the whole scene is graded at, and the one number the
 * brightness aid is allowed to move.
 *
 * K24. `toneMappingExposure` lights the ground, the water and every documented
 * wall colour together — which is exactly why SKY_EXPOSURE above refuses to use
 * it, and exactly why a visitor-facing brightness control has to be built as an
 * accommodation rather than as a second grade. 0.95 is the calibrated position:
 * every gate in `tools/smoke_renderer.mjs`, every frame `tools/critic_shots.mjs`
 * takes and every reading `tools/light_probe.mjs` reports is taken here, and the
 * aid below is off at boot so they stay taken here.
 *
 * T-3428 (owner, 2026-11-06): the ceiling is TWO STOPS — 4x — and it is no longer
 * exposure alone. One stop of exposure was the old ceiling, and the owner found a
 * shaded front (the Glessner house under the parkway elms on a jaunt stop) still
 * too dark at it, because exposure lifts the sunlit roofs and the sky into the
 * ACES shoulder long before a wall in shade has moved. So the aid now splits its
 * stops three ways:
 *
 *   - EXPOSURE takes half of them (4x → 2x, the old ceiling), lifting everything.
 *   - The SKY FILL takes the other half (4x → 2x on `environmentIntensity`, the
 *     flora's published fill and the leaves' transmitted skylight). The fill is
 *     nearly all of the light on a surface in shade and a small part of it in
 *     sun, so a facade in shade gets the whole 4x and a sunlit roof about 2.3x.
 *   - The SKY ITSELF (the dome and the haze matched to it) is held back to a
 *     quarter of the stops, 4x → 1.41x, so it keeps its blue rather than washing
 *     to white at the top of the slider.
 *
 * Still an accommodation and not a second grade: no material or record changes,
 * nothing is baked from it, and 0 is the calibrated frame exactly (every factor
 * is 2^0). A visitor's stored stop from the old 0..1 slider means the same
 * exposure it did plus the fill, which is only ever brighter in shade.
 */
const BASE_EXPOSURE = 0.95;
/** T-4631: the share of the night sky's fill a city alight takes, beside the fire (setFireKey). Reconstructed. */
export const FIRE_FILL_TAKE = 0.6;
const MAX_BRIGHTNESS_STOPS = 2;
/** T-3428: the share of the aid's stops each of the three takes. */
const BRIGHT_EXPOSURE_SHARE = 0.5;
const BRIGHT_FILL_SHARE = 0.5;
const BRIGHT_SKY_SHARE = 0.25;
/**
 * T-4068 (the door transition: "exposure and grade ease from street to room over about a
 * second"). Stepping in off the street the eye opens up and the sky's fill falls away: at
 * `setIndoor(1)` the exposure is raised INDOOR_EXPOSURE_STOPS and the environment's fill is
 * scaled by INDOOR_FILL, so a room lit by its windows keeps about the light it had (2^0.75 x
 * 0.6 = 1.01) while the street seen back through the door reads brighter, as it does from a
 * room. Ours, not a record. At 0 (the street, and every capture) both are exactly 1.
 */
const INDOOR_EXPOSURE_STOPS = 0.75;
const INDOOR_FILL = 0.6;

/**
 * Putting the colour back into Preetham's horizon.
 *
 * THE DEFECT. Follow the model down to the horizon and watch the wavelength
 * dependence leave it. `Sky.js` builds in-scatter as
 *
 *     Lin = ( sunE * (betaR*rPhase + betaM*mPhase) / (betaR + betaM) * (1 - Fex) ) ^ 1.5
 *
 * and `Fex`, the extinction, is by far the strongest wavelength-dependent factor
 * in it. Along a horizon ray the model's own optical-length term runs to ~26×
 * the zenith path at 1° up and ~37× at the horizontal, so `Fex` has gone to
 * zero in all three channels and `1 - Fex` is 1, 1, 1. What is left is the
 * ratio of the two phase functions, and those are almost achromatic:
 * evaluated for this scene at 1° up, the red:green:blue in-scatter comes out
 * 0.816 : 0.919 : 1.000. The model therefore renders a WHITE horizon and hands
 * the whitening job to a neutral, so the band above the skyline arrived as
 * sRGB (181,191,195) at saturation 0.072.
 *
 * The photograph disagrees, and not by a little. `bar/dupage_tallgrass_
 * 2018-07-24.jpg` reads (136,163,192) at saturation 0.288 immediately above its
 * own sky/land step — B-R +55 against our +14. Note WHERE the error is: our
 * blue is essentially right (195 against 191). The whole of it is red +45 and
 * green +28. The horizon was not short of blue, it was carrying red and green
 * that a real horizon does not carry.
 *
 * THE CORRECTION. So this restores the channel dependence the saturated `1-Fex`
 * threw away, and does it the only way that leaves everything else alone: red
 * and green are attenuated toward the horizon, blue is not touched at all, and
 * the attenuation dies out with height fast enough that the upper sky renders as
 * the model built it — 0.3 % of the green at 30°, 0.03 % at 40°, nothing that
 * survives rounding to 8 bits anywhere above that.
 *
 *     scale(channel) = 1 - A * exp( -( sin(elevation) / E ) ^ P )
 *
 * A, E and P are FITTED — to the photograph, not by eye. The bar's sky was
 * sampled at ten elevations from 16° down to 0.5°, and A and E were solved by
 * running each candidate back through this scene's own shader, exposure, ACES
 * curve and sRGB encode and least-squaring against those samples
 * (`gaa_fit4.mjs` in the working directory). Residuals: 1.6 units RMS in red,
 * 1.0 in green, worst case 4, and the last degree — the elevation the
 * verification actually reads — lands within one unit on both.
 *
 * Red and green have to be solved TOGETHER, which is easy to get wrong: ACES is
 * not a per-channel curve. Its input matrix row for red is
 * (0.597, 0.355, 0.048), so taking green out takes red with it, and fitting the
 * two channels separately produced a pair that each looked right alone and
 * overshot red by 10 units together. The exponent is shared and lands at 1.6; a
 * plain exponential (P = 1) fits the middle of the band and then overshoots the
 * last degree, which is exactly where the check is.
 *
 * WHAT IT IS NOT. It is not exposure and it is not a tone curve: the patch
 * multiplies `texColor` inside the SKY shader. It is not "add blue": blue is
 * untouched, and every unit of the change is red and green coming off.
 *
 * WHAT IT NOW ALSO IS, since W1. This used to say the patch reached nothing but
 * the backdrop, because the PMREM built from this sky was disposed unused. It is
 * installed now, so the fit below no longer decides only what the horizon LOOKS
 * like — it decides what colour the light coming from that horizon IS, and it
 * reaches every wall in the town. The fit was made against a photograph and is
 * the better authority for both jobs, but a future change to it is a change to
 * the lighting and must be measured with `tools/light_probe.mjs`, not only with
 * a capture of the sky.
 *
 * ITS ONE HONEST COST, so nobody has to rediscover it. The fit is azimuth-blind,
 * because the model's horizon goes achromatic in every direction and the defect
 * is therefore the same in every direction — but the model's horizon BRIGHTNESS
 * is not the same in every direction. `prairie_west` looks south, within 19° of
 * the sun's azimuth and into the forward-scattering lobe, and the bar photograph
 * is framed the same way. The anti-sun views (`river_bank`, looking north) start
 * darker, so subtracting the same fraction of red and green leaves them bluer
 * and DARKER than the photograph: measured at 1° above the north horizon,
 * (104,132,166) — hue improved (B-R +62 against the bar's +55, where before it
 * was +17) but luminance down to 128 against the bar's 160, because red and
 * green are most of what luminance is. So the render brackets the photograph
 * rather than sitting on it, and it now brackets from the blue side instead of
 * the grey side.
 *
 * A floor keyed on the horizon's own chromaticity was tried and thrown away: it
 * scales with the blue channel, and the anti-sun blue is low too, so it moved
 * B-R by three units and earned nothing. Fixing this properly means an azimuth
 * term, and an azimuth term needs a second VERIFIED July photograph shot away
 * from the sun to fit against. `bar/REFERENCES.md` does not have one, and
 * guessing the anti-sun sky from the solar one is exactly the kind of invention
 * this project does not do.
 */
const HORIZON_RESTORE = {
  /** red: how much comes off at the horizon, and the scale in sin(elevation) */
  redAmount: 0.495, redScale: 0.130,
  /** green: two thirds as much to remove, and it reaches a little higher */
  greenAmount: 0.330, greenScale: 0.190,
  /** shared falloff exponent */
  power: 1.6,
};

/**
 * The colour the air itself is, and therefore the colour distance goes to.
 *
 * This is the MEASURED horizon sky of `bar/dupage_tallgrass_2018-07-24.jpg`:
 * sRGB (136,163,192), taken from the twelve pixels immediately above the
 * sky/land step, which is a reading that does not depend on knowing the
 * photograph's field of view.
 *
 * It replaces a hand-picked grey-green (0x98a69d), and the reason is worth
 * keeping. That value was reasoned from "a hazed plain keeps some of its own
 * green", and it does — but it was set so far toward the sward that a
 * fully-hazed surface rendered at sRGB (143,157,130): GREENER than the sky it
 * was supposed to converge on, and REDDER than it was blue (B-R -13). Real
 * aerial perspective pushes distance toward the sky, i.e. BLUE — the bar's own
 * most distant land reads (118,146,145), B-R +27. With a haze that goes the
 * other way, no amount of distance can make ground and air meet: the horizon
 * stayed a step rather than a convergence (63 luminance across four pixels,
 * where the note below this one had designed for 15).
 *
 * The green does not disappear, it just stops being IN the air: the ground
 * keeps its own colour and the haze mixes it toward the sky, which is the
 * order the physics happens in. A fully-hazed surface now renders sRGB
 * (152,175,195) — B-R +43, and 12 luminance off this scene's own horizon sky.
 *
 * Shared with the water's grazing-angle term in terrain.js, and with the
 * horizon-timber band in trees.js, so the river, the far ground and the far
 * timber all agree about what distance looks like. Changing it here without
 * changing it there splits the scene's idea of distance in three.
 */
export const HORIZON_HAZE = 0x88a3c0;

/**
 * THE GROUND'S HALF OF THE ENVIRONMENT — a reflectance, not a colour.
 *
 * An environment map of an analytic sky has a defect nothing in the sky model
 * can fix: the model is defined over the whole sphere, so it paints the ground
 * half too, and it paints it BLUE. Install that as `scene.environment` and every
 * downward-facing surface in the town — an eave's underside, the shaded side of
 * a log wall, the interior of a crown — is lit by sky from below as well as
 * above. That is not aerial physics, it is a hole in the model, and it is the
 * whole of why the last attempt "swamped albedo": the environment it installed
 * had no ground in it, so it replaced the warm bounce with more sky and every
 * surface converged on the sky's hue regardless of what it was made of.
 *
 * So the environment is built with a ground in it. Its radiance is DERIVED, and
 * from numbers already committed rather than picked:
 *
 *     L_ground = reflectance * E_horizontal / PI
 *
 * `reflectance` is the dun `0x7a6b4e` the hemisphere light already carried as
 * its ground colour. Read as a reflectance — which is what its numbers already
 * are, linear (0.195, 0.144, 0.074), a 15 % reflector — it is a plausible
 * prairie-and-mud albedo and needs no new constant. What was missing was the
 * other factor: the old rig applied that colour at a hand-picked intensity, so
 * the bounce bore no relation to how much light was actually falling on the
 * ground it was supposed to be bouncing off.
 *
 * `E_horizontal` is the light this scene actually delivers to a horizontal
 * surface: the sun's own term, computed here from its colour, intensity and
 * elevation, plus SKY_FILL_UP below.
 */
const GROUND_REFLECTANCE = 0x7a6b4e;

/**
 * The fill the environment actually delivers, MEASURED — and the discrepancy
 * that came out of measuring it, which is the finding of this phase.
 *
 * `SKY_FILL_UP` is the irradiance on an upward-facing white Lambertian card from
 * this environment at intensity 1, sun excluded, reported by a committed
 * instrument:
 *
 *     node tools/light_probe.mjs
 *
 * `CALIBRATED_FILL_UP` is the same reading taken from the rig this phase
 * replaces — a `HemisphereLight(0xa8c4e0, 0x7a6b4e, 2.4)` plus a second at 0.20.
 *
 *     measured 2026-08-14      R       G       B     luminance
 *     the old hemisphere    1.0440  1.4565  1.9535     1.4047
 *     this sky, at 1        0.3663  0.7916  1.5492     0.7558
 *
 * THE OLD FILL WAS NOT THE SKY. It delivered 1.86x the luminance of the sky it
 * stood for and nearly three times the red, at a scene exposure calibrated so
 * that same sky renders within a few units of a verified photograph. So the town
 * was lit by a fill that contradicted its own backdrop, and every later
 * calibration — the sward's density, the wall colours, the crown contrast — was
 * measured under it.
 *
 * WHICH LEAVES A CHOICE, and it was made by measuring both halves of it rather
 * than by argument. RENDERING §4 W1 says to rebalance "so total illuminance
 * stays calibrated rather than doubled", which here means scaling the sky back
 * UP by 1.858 to restore the luminance the old fill delivered. That was built
 * and measured, and it fails the acceptance it was built to satisfy:
 *
 *     log wall R/B retained, against a white card in the same light
 *       the old hemisphere fill                85 %
 *       this environment at its own magnitude  76 %
 *       this environment scaled to 1.858       62 %
 *
 * Scaling a sky that is genuinely blue — the calibrated zenith is B/R 4.2 —
 * until it carries a hand-picked fill's luminance puts nearly three times the
 * blue on every surface, and the browns converge toward it. That is the 2026-08
 * failure this file already records, arrived at from the other direction.
 *
 * So the environment is installed at ITS OWN MAGNITUDE — `environmentIntensity`
 * stays 1 and there is no invented scalar anywhere in the fill. The scene's
 * total illuminance falls 16 % as a result, which is the honest consequence of
 * lighting the town with the sky it is calibrated against, and every number it
 * moves is measured in `docs/STATUS.md` rather than left to be discovered.
 *
 * NEITHER FIGURE IS FREE TO DRIFT. `tools/smoke_renderer.mjs` re-measures the
 * fill through the same probe and fails if the rig has moved more than 5 % from
 * what is written here, because a stale figure would mis-derive both the ground
 * bounce and the intensity, and a bounce wrong in the direction of "too dark" is
 * exactly the failure this phase exists to retire.
 */
const SKY_FILL_UP = [0.3663, 0.7916, 1.5492];
const CALIBRATED_FILL_UP = [1.0440, 1.4565, 1.9535];
/** The environment is installed as measured. Named, rather than left implicit,
 *  because "1" here is a decision and not a default. */
const ENV_INTENSITY = 1.0;

/**
 * T-4611 — THE COLOUR OF THE FILL, where a scene declares it.
 *
 * The fill above is the analytic sky's own, and its colour is single-scatter
 * Rayleigh: blue over red 4.23 on an upward white card. No daylight is that
 * blue. The CIE daylight locus, which is where measured skylight sits, reaches
 * blue over red 2.0 at 12,000 K and only 2.8 at 25,000 K, its far end; the air
 * scatters light many times and carries haze, and the model's one bounce leaves
 * both out. On dun prairie the surplus hides. On the pale paving of the two
 * fairs every shadow drew teal, and in the 1871 streets, where the declared 6x
 * sky makes the fill most of the light, shaded brick drew navy (walkthrough
 * audit, 2026-12-24).
 *
 * So a scene may name the colour temperature its skylight is drawn at,
 * `lighting.skylight_cct_k`, and the environment is baked with the sky scaled
 * channel by channel to that point on the locus AT THE SAME LUMINANCE. The
 * amount of fill does not move, the backdrop sky is not touched, and a scene
 * that names nothing is lit exactly as before, which is how 1812, 1835 and 1904
 * keep the fill their walls, sward and photograph matches were measured under.
 * The figure is a reconstruction, bounded by the locus, and is recorded as a
 * liberty: no record of any scene's sky colour exists.
 */
const LUMA = [0.2126, 0.7152, 0.0722];
/** Linear sRGB of CIE daylight at `kelvin` (4,000 to 25,000 K), luminance 1. */
export function daylightRgb(kelvin) {
  const t = Math.min(25000, Math.max(4000, kelvin));
  const x = t > 7000
    ? -2.0064e9 / t ** 3 + 1.9018e6 / t ** 2 + 0.24748e3 / t + 0.237040
    : -4.6070e9 / t ** 3 + 2.9678e6 / t ** 2 + 0.09911e3 / t + 0.244063;
  const y = -3 * x * x + 2.87 * x - 0.275;
  const X = x / y, Z = (1 - x - y) / y;
  const rgb = [
    3.2406 * X - 1.5372 - 0.4986 * Z,
    -0.9689 * X + 1.8758 + 0.0415 * Z,
    0.0557 * X - 0.2040 + 1.0570 * Z,
  ];
  const l = rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2];
  return rgb.map((v) => v / l);
}
/** What each channel of the baked sky is multiplied by so its fill on an upward
 *  card has the colour of daylight at `kelvin` and the luminance it had. */
export function skylightTint(kelvin) {
  if (!(kelvin > 0)) return [1, 1, 1];
  const l = SKY_FILL_UP[0] * LUMA[0] + SKY_FILL_UP[1] * LUMA[1] + SKY_FILL_UP[2] * LUMA[2];
  return daylightRgb(kelvin).map((v, i) => (v * l) / SKY_FILL_UP[i]);
}

/**
 * Exponential-squared haze, and since T-1635 the density is DERIVED rather than
 * tuned. `FogExp2` leaves a surface exp(-(d * density)^2) of its own colour at
 * distance d, so at 0.00089 the air takes 0.8 % at 100 m, 6.9 % at 300 m, 32 %
 * at 700 m, 68 % at 1,200 m, 83 % at 1,500 m, and the last representable 8-bit
 * step of it at 2,644.9 m.
 *
 * WHAT SETS IT, AND IT IS A MEASUREMENT OF COMMITTED GEOMETRY. The air here
 * exists to close the horizon over the apron. docs/LIBERTIES.md L17 carries each
 * boundary vertex of the modelled box outward past the box — geometry for the
 * horizon only, nothing modelled, sampled or claimed — and the fog has to be
 * total by the time the eye reaches that apron's OUTER EDGE, or the edge itself
 * reads as a landform. The apron's width is not a choice either:
 * `generators/terrain_gen.py` derives it from the box so the publish step's
 * quantiser lattice divides the terrain grid (T-0152) and publishes it as
 * `heightfield.json`'s `skirt.margin_m`, which for the committed field is
 * **2,659.84 m**. Solve `hazeReachM(density) <= 2659.84` and the thinnest air
 * this scene is allowed is 0.0008850. 0.00089 is that bound rounded up to two
 * figures; the haze goes total 14.9 m inside the apron's edge.
 *
 * THE NUMBER IT REPLACES WAS THE SAME ARGUMENT AGAINST A BOX THREE MOVES AGO.
 * 0.00125 is total at 1,883 m, and it was set against L17 as L17 was first
 * written: a heightfield covering "a 640 m square", "a radial skirt carried out
 * to 1400 m", and the standing condition that "the scene's fog is total by
 * 1500 m". All three of those figures have since been retired inside L17 itself
 * — the box was extended east, north and south, and the apron was re-derived
 * with it — so the distance the fog is actually asked to close over ran 776.7 m
 * past the air that was built for it, and nothing re-thinned the air to match.
 * What was left of it is what the owner reported from the air: past about 1.2 km
 * the plain was a featureless band with the far timber standing in it, because
 * one tenth of the prairie's own colour survived the trip. Just under a third of
 * it does now, and the same reading at 1,500 m goes 3.0 % to 16.8 %.
 *
 * SO THIS IS NOT A LOOK, AND IT IS NOT A CLAIM ABOUT JULY WEATHER EITHER. No
 * source reached describes visibility over the 1835 prairie, and none is cited
 * here: the air is as clear as the modelled world allows and no clearer, which
 * is a stated liberty and is recorded as one in L17. Read as meteorological
 * visibility (the 2 % contrast distance) it is still only 2.2 km, up from
 * 1.6 km — mist, not a clear summer day. That gap is a fact about how much
 * ground has been built, not about the weather, and it closes by building
 * ground.
 *
 * IT IS GATED, NOT PROMISED. `tools/check_haze_reach.mjs` reads this literal,
 * the copy in `trees.js` and every epoch's published `skirt.margin_m`, and
 * refuses a density whose total distance runs past the apron it has to close
 * over. L17's standing condition is therefore held by a check on every commit
 * instead of by a sentence in this block that the next box extension can quietly
 * make false — which is exactly what happened to the last one.
 *
 * WHAT IT COSTS, MEASURED. `terrain.js`'s `hazeReachM()` derives the ground cull
 * from this density, so thinning the air pushes the reach out 761.7 m (1,883.2
 * -> 2,644.9). Read on the published mirror at desktop 1280x800, at T-0135's
 * five stands and all three sealed tiers, this tree against dev's: the triangle
 * and draw-call counts are IDENTICAL at all fifteen readings, and identical
 * again at the owner's own pose (fly, e 120, n -420, 183 m, yaw 0, pitch -8 —
 * 1,072,186 triangles, 89 calls, 30 of 217 ground tiles drawn, at both
 * densities). The ground's culling grid is cut at 240 m and what lies between
 * the two reaches at these stands is apron, which T-1595's sliver merge already
 * submits as one always-drawn mesh of 2,489 triangles. The reach moved and the
 * frame did not.
 */
const HAZE_DENSITY = 0.00089;
// T-3654: the 1871 municipal field has a 20 km horizon apron.
// A visual reconstruction, not recorded weather; checked against that apron.
const CITY_HAZE_DENSITY = 0.00012;

/**
 * ROADMAP R-W3b(a) — HOW FAR FROM THE VISITOR THE SUN'S SHADOW REACHES, in
 * metres, as the half-width of the orthographic box that follows them.
 *
 * Exported because it is a claim a gate can read: `tools/smoke_renderer.mjs`
 * asserts that the shipped rig carries this reach at the texel size the block
 * beside `light.shadow` documents, and `tools/measure_shadow_reach.mjs` prints
 * what each candidate value would cost. The full reasoning, the measured
 * coverage it buys and the draw-call ceiling that decides the number are in that
 * block — read it before changing this.
 */
export const SHADOW_REACH_M = 240;

/**
 * THE SHADOW BIASES ARE FRACTIONS OF A TEXEL, NOT LENGTHS — T-3054.
 *
 * A shadow map is a raster, so a wall lit at a slant spans more depth inside
 * one of its texels than the wall is thick, and without an allowance it finds
 * itself behind its own stored depth and shadows itself in blocks. The two
 * allowances are `bias` (depth, toward the light) and `normalBias` (along the
 * receiver's own normal), and how much either must allow scales with the
 * TEXEL: the depth a face spans in one texel is the texel times the tangent of
 * the sun's angle off the face's normal. -0.0004 and 0.045 m were tuned on the
 * 11.7 cm texel `full` and `balanced` draw. The `light` tier draws 23.4 cm
 * (1024 over +/-120 m, `setShadowRig`) and kept both, which is half the
 * allowance its texel needs: at the scene's 12:30 sun a south wall is lit
 * about 70 degrees off its normal, and it shadowed itself.
 *
 * The owner saw it on his iPhone on 2026-10-23 as the 1835 freight shed by the
 * Dearborn draw going "very pixelated when I moved around it": blotches of the
 * wall's own shadow on a pale untextured board front. Measured at 375x636 on
 * the phone profile: with the sun's shadow off the blotches vanish; doubling
 * `normalBias` alone clears the shed's boards and not the D4 cottage's
 * clapboards; doubling both clears both, leaving only the eaves' real shadow.
 *
 * So both are stated per texel and `setShadowRig` re-derives them with the
 * map: exactly -0.0004 and 0.045 m on `full` and `balanced` (unchanged), and
 * twice that on `light`. `tools/check_shadow_bias.mjs` holds it.
 */
const FULL_TEXEL_M = (2 * SHADOW_REACH_M) / 4096;
export const SHADOW_BIAS_TEXELS = -0.0004 / FULL_TEXEL_M;
export const SHADOW_NORMAL_BIAS_TEXELS = 0.045 / FULL_TEXEL_M;

/** The depth and normal biases for a shadow texel of `texelM` metres. */
export function shadowBiasFor(texelM) {
  return { bias: SHADOW_BIAS_TEXELS * texelM, normalBias: SHADOW_NORMAL_BIAS_TEXELS * texelM };
}

/**
 * THE HAZE FOLLOWS THE SKY IT CONVERGES ON — T-1631.
 *
 * THE DEFECT, and it is one number. `HORIZON_HAZE` above is the horizon sky of
 * the BAR PHOTOGRAPH, sRGB (136,163,192), L 159.4. This scene's own horizon sky
 * is not that colour in any direction, and the two notes that knew it never met:
 * HORIZON_RESTORE's "one honest cost" records the render at 1° above the NORTH
 * horizon as (104,132,166), L 128, because the anti-sun sky starts darker and an
 * azimuth-blind fit takes the same red and green off it; and `trees.js` records
 * the fully-fogged pixel as "four levels BELOW the horizon sky, which is what
 * airlight is supposed to do" — true on the solar side, where that note was
 * measured, and false everywhere else.
 *
 * Sampled here rather than argued about: the scene's own sky at 1° elevation,
 * every 10° of bearing, reads L 122 due north rising to L 148 due south. The fog
 * is L 159. **The haze is brighter than the sky it is supposed to be converging
 * on at every azimuth on the compass** — by 11 luminance toward the sun and by
 * 37 away from it.
 *
 * WHAT THAT LOOKS LIKE, which is what the ticket was filed for. Distance cannot
 * then fade into the sky; it can only rise out of it. A visitor flying north at
 * 600 ft sees the ground past the drawn town converge on a flat sheet 31
 * luminance BRIGHTER than the sky above it, with a hard step where the two meet
 * — and a bright flat blue-grey sheet under a darker sky, with trees standing up
 * out of it, is what a lake looks like from the air. Measured at that pose
 * (e 120, n -420, 183 m, yaw 0, pitch -8°): the pixel below the step reads
 * (136,163,192) against (103,131,165) above it. Turn the fog off and the same
 * pixel reads (109,125,84) — GREEN. The ground was there the whole time and the
 * reach was never the fault: the haze was painting land the colour of water.
 *
 * THE FIX IS A SAMPLE, NOT A FIT. `HORIZON_RESTORE` refused an azimuth term
 * because fitting one honestly needs a second verified July photograph shot away
 * from the sun, and `bar/REFERENCES.md` has none. That refusal stands and this
 * does not touch it: the fog is not being fitted to anything. It is being told
 * to converge on the sky THIS SCENE ALREADY DRAWS, read off the shader at boot.
 * Nothing is invented, no photograph is guessed at, and the sky is unchanged —
 * what changes is that distance now goes toward the air that is actually there
 * instead of toward the air over a different photograph.
 *
 * WHAT IT COSTS. Thirty-six one-pixel renders of the sky box, once, at boot. Per
 * frame it is a bearing, a table index and a colour copy; no geometry is added,
 * no reach moves, and `hazeReachM()` is untouched because it reads the DENSITY,
 * which does not change. The consumers that copy the haze follow it live —
 * `terrain.js`'s water `uSky` and `trees.js`'s horizon band — and the release
 * smoke already asserts the band against `scene.fog.color` rather than against a
 * hex, so that coupling is gated rather than promised.
 */
const HORIZON_RING_STEPS = 36;
/** The elevation the ring is read at: the one the committed readings are at. */
const HORIZON_SAMPLE_DEG = 1.0;
/**
 * The anti-sun reading this sampler has to reproduce, from HORIZON_RESTORE's own
 * measurement at 1° above the north horizon. The guard is deliberately loose —
 * its job is to catch a sampler that has stopped reading the sky at all (a white
 * wash from a lost shader marker, a linear-space read at a third the radiance),
 * not to re-litigate a unit. A ring that misses it is reported and the fixed
 * constant is kept, because a haze read off nothing is worse than a stale one.
 */
const HORIZON_RING_NORTH = [104, 132, 166];
const HORIZON_RING_TOLERANCE = 14;

/**
 * Read this scene's own sky at the horizon, all the way round.
 *
 * The sky is lifted into a bare scene for the pass for the same reason the PMREM
 * build above lifts it: everything else in the world would be in the way. It is
 * put back before this returns.
 *
 * The render target carries `SRGBColorSpace`, so what comes back is the DISPLAY
 * colour — which is the space `FogExp2` lerps in (three r185 runs fog after the
 * tone curve and the colour-space encode, and uploads the fog uniform through
 * `getUnlitUniformColorSpace()`). Reading it in any other space would give a fog
 * that is arithmetically defensible and visibly wrong, which is the exact bug
 * `terrain.js`'s `uSky` note records having shipped once already.
 *
 * @returns {THREE.Color[] | null} one colour per 10° of bearing, or null
 */
function sampleHorizonRing(renderer, sky, problems = [], validate = true) {
  const stage = new THREE.Scene();
  // One pixel per bearing, side by side in one target, read back once: each step
  // renders the same 1 x 1 view into its own pixel (viewport and scissor), so the
  // colours are the ones a 1 x 1 target per step gave, for one GPU round trip
  // instead of 36 (T-3643).
  const rt = new THREE.WebGLRenderTarget(HORIZON_RING_STEPS, 1, { colorSpace: THREE.SRGBColorSpace });
  const cam = new THREE.PerspectiveCamera(1, 1, 0.1, 1e6);
  const prevTarget = renderer.getRenderTarget();
  const px = new Uint8Array(4 * HORIZON_RING_STEPS);
  const el = HORIZON_SAMPLE_DEG * Math.PI / 180;
  const ring = [];
  try {
    stage.add(sky);
    rt.scissorTest = true;
    for (let i = 0; i < HORIZON_RING_STEPS; i++) {
      const b = (i / HORIZON_RING_STEPS) * Math.PI * 2;
      // ENU bearing 0 is north and the renderer's north is -Z, so a bearing of
      // b looks along (sin b, ., -cos b) — the same mapping `enuToWorld` uses.
      cam.position.set(0, 0, 0);
      cam.up.set(0, 1, 0);
      cam.lookAt(Math.sin(b) * Math.cos(el), Math.sin(el), -Math.cos(b) * Math.cos(el));
      cam.updateMatrixWorld();
      rt.viewport.set(i, 0, 1, 1);
      rt.scissor.set(i, 0, 1, 1);
      renderer.setRenderTarget(rt);
      renderer.render(stage, cam);
    }
    renderer.readRenderTargetPixels(rt, 0, 0, HORIZON_RING_STEPS, 1, px);
    for (let i = 0; i < HORIZON_RING_STEPS; i++) {
      ring.push(new THREE.Color().setRGB(px[4 * i] / 255, px[4 * i + 1] / 255, px[4 * i + 2] / 255,
        THREE.SRGBColorSpace));
    }
  } catch (err) {
    problems.push(`world: the horizon ring could not be sampled (${err?.message || err}); `
      + 'the haze is the fixed constant');
    return null;
  } finally {
    renderer.setRenderTarget(prevTarget);
    rt.dispose();
    stage.remove(sky);
  }
  // The committed reading is of 1 July 1835 at 12:30 local mean solar time.
  // Other dates and hours are taken as rendered, not held to that July reading.
  if (!validate) return ring;
  const north = ring[0].getHex(THREE.SRGBColorSpace);
  const got = [(north >> 16) & 255, (north >> 8) & 255, north & 255];
  const off = Math.max(...got.map((v, i) => Math.abs(v - HORIZON_RING_NORTH[i])));
  if (off > HORIZON_RING_TOLERANCE) {
    const said = `world: the sampled horizon sky due north is (${got.join(',')}), `
      + `${off} off the measured (${HORIZON_RING_NORTH.join(',')}) — the haze is `
      + 'the fixed constant until someone says which of the two moved';
    problems.push(said);
    console.warn(`[4D Chicago] ${said}`);
    return null;
  }
  return ring;
}

/**
 * Solar azimuth and elevation, NOAA's algorithm.
 *
 * @param {object} o
 * @param {number} o.lat            degrees north
 * @param {number} o.lon            degrees east (negative west)
 * @param {string} o.date           'YYYY-MM-DD'
 * @param {string} o.localMeanTime  'HH:MM', local mean solar time at `lon`
 * @returns {{azimuthDeg:number, elevationDeg:number, declinationDeg:number,
 *            equationOfTimeMin:number, utcHours:number}}
 */
export function solarPosition({ lat, lon, date, localMeanTime = '12:00' }) {
  const [y, mo, d] = date.split('-').map(Number);
  const [hh, mm] = localMeanTime.split(':').map(Number);
  const localHours = hh + (mm || 0) / 60;

  // Local mean time -> UTC. Longitude west is negative, so this adds.
  // T-4595: 1933 only keeps a clock ahead of the sun (time-of-day.js setYearClock); 0 for every other year.
  const utcHours = localHours - lon / 15 - clockAheadHours(date);

  // Julian day (Fliegel & Van Flandern), then centuries from J2000.0.
  const a = Math.floor((14 - mo) / 12);
  const yy = y + 4800 - a;
  const mm2 = mo + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm2 + 2) / 5) + 365 * yy + Math.floor(yy / 4)
    - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  const jd = jdn - 0.5 + utcHours / 24;
  const T = (jd - 2451545.0) / 36525;

  const L0 = mod360(280.46646 + T * (36000.76983 + 0.0003032 * T));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * DEG) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(2 * M * DEG) * (0.019993 - 0.000101 * T)
    + Math.sin(3 * M * DEG) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * DEG);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * DEG);

  const decl = Math.asin(Math.sin(eps * DEG) * Math.sin(lambda * DEG)) / DEG;

  const varY = Math.tan(eps / 2 * DEG) ** 2;
  const eqTime = 4 / DEG * (
    varY * Math.sin(2 * L0 * DEG)
    - 2 * e * Math.sin(M * DEG)
    + 4 * e * varY * Math.sin(M * DEG) * Math.cos(2 * L0 * DEG)
    - 0.5 * varY * varY * Math.sin(4 * L0 * DEG)
    - 1.25 * e * e * Math.sin(2 * M * DEG)
  );

  const trueSolarMin = mod(utcHours * 60 + eqTime + 4 * lon, 1440);
  const hourAngle = trueSolarMin / 4 - 180;

  const latR = lat * DEG, declR = decl * DEG, haR = hourAngle * DEG;
  const cosZenith = Math.min(1, Math.max(-1,
    Math.sin(latR) * Math.sin(declR) + Math.cos(latR) * Math.cos(declR) * Math.cos(haR)));
  const zenith = Math.acos(cosZenith);
  const elevation = 90 - zenith / DEG;

  let azimuth;
  const denom = Math.cos(latR) * Math.sin(zenith);
  if (Math.abs(denom) < 1e-9) {
    azimuth = hourAngle > 0 ? 180 : 0;
  } else {
    const cosAz = Math.min(1, Math.max(-1,
      (Math.sin(latR) * cosZenith - Math.sin(declR)) / denom));
    const a = Math.acos(cosAz) / DEG;
    // NOAA's branch, and it is easy to get backwards: before local solar noon
    // the sun is EAST of south, after it is west. Getting this wrong put the
    // 10 a.m. July sun in the north-east and the shadows on the wrong side.
    azimuth = hourAngle > 0 ? mod360(a + 180) : mod360(540 - a);
  }

  return {
    azimuthDeg: mod360(azimuth),
    elevationDeg: elevation,
    declinationDeg: decl,
    equationOfTimeMin: eqTime,
    utcHours,
  };
}

/** Compass bearing + elevation -> a unit direction in three's world frame. */
export function sunDirection(azimuthDeg, elevationDeg, target = new THREE.Vector3()) {
  const az = azimuthDeg * DEG;
  const el = elevationDeg * DEG;
  const horiz = Math.cos(el);
  return target.set(
    Math.sin(az) * horiz,     // +x east
    Math.sin(el),             // +y up
    -Math.cos(az) * horiz,    // -z north
  ).normalize();
}

function mod(a, n) { return ((a % n) + n) % n; }
function mod360(a) { return mod(a, 360); }

/**
 * Build the sky, the sun and the environment for a scene.
 *
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {THREE.Scene} o.scene
 * @param {object} o.sceneJson   data/scenes/<year>.json
 * @param {object} o.datum       data/datum.json
 * @param {boolean} o.lowSpec    smaller shadow map, cheaper env
 * @param {string[]} [o.problems] collector, same list the scene loader writes to
 * @param {string|null} [o.dataBase] where data/ is published (T-4032: the stars)
 */
export function createWorld({
  renderer, scene, sceneJson, datum, lowSpec = false, problems = [], dataBase = null,
}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = BASE_EXPOSURE;
  renderer.shadowMap.enabled = true;
  // PCF on every device (T-3643). three r185 deprecates PCFSoftShadowMap: its
  // first shadow render swaps it for PCFShadowMap, which is what every frame has
  // drawn with since. Until that swap, a program compiles with BASIC shadows
  // under the old type's key, so the whole boot compile (main.js compileAsync)
  // was thrown away and each material compiled again, mid-walk, the first time
  // it came into view. Booting with the type three draws anyway keeps them.
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // T-3654: an explicitly declared presentation calibration, independent of
  // the dated solar position. The 1871 afternoon uses 6x; omitted is exactly
  // the established 1812/1835/1904 exposure. Dome, PMREM and sampled haze share
  // this value, including after a time change or the visitor's brightness aid.
  const sceneSkyExposure = SKY_EXPOSURE * (sceneJson.lighting?.sky_exposure_multiplier ?? 1);
  // T-4611: the colour the scene's skylight is drawn at (see skylightTint). Omitted
  // is the sky's own colour, to the bit.
  const fillTint = skylightTint(sceneJson.lighting?.skylight_cct_k);
  const FILL_UP = SKY_FILL_UP.map((v, i) => v * ENV_INTENSITY * fillTint[i]);
  // T-4595: the 1933 fair's own evening, night, clock and air (fair-air-1933.js); null for every other year.
  const fair1933 = sceneJson.id === '1933';
  setYearLight(fair1933 ? fairLook : null);
  setYearClock(fair1933 ? fairClockAheadMin : null);
  let sunDate = sceneJson.target_date;
  // T-3331: the hour the sun is computed for. The scene's own unless the visitor's
  // Time of day (or a jaunt stop) moved it.
  const sceneTime = sceneJson.lighting?.local_time ?? '12:00';
  let sunTime = sceneTime;
  let sun = solarPosition({
    lat: datum.origin_lat,
    lon: datum.origin_lon,
    date: sceneJson.target_date,
    localMeanTime: sceneTime,
  });
  const dir = sunDirection(sun.azimuthDeg, sun.elevationDeg);

  // Prairie haze and woodsmoke, per the scene's own lighting note. Turbidity 6
  // is hazier than a clear modern day and cheaper than any volumetric. It is the
  // aerosol term: it whitens the horizon and leaves the zenith alone, which is
  // the right shape — at 24° up it moves the sky by three or four units out of
  // 255, and at 3° up by fourteen.
  const sky = new Sky();
  sky.name = 'sky';
  sky.scale.setScalar(45000);
  sky.material.uniforms.turbidity.value = 6.0;
  sky.material.uniforms.rayleigh.value = 2.2;
  sky.material.uniforms.mieCoefficient.value = 0.006;
  sky.material.uniforms.mieDirectionalG.value = 0.82;
  sky.material.uniforms.sunPosition.value.copy(dir).multiplyScalar(45000 * 0.9);

  // The vendored Sky's own cloud layer stays off. It is an fbm field on by default
  // (coverage 0.4) whose `time` uniform nothing here drives: one frozen flat noise
  // field over a specific hour of a specific day. The clouds this sky draws are
  // sky-clouds.js's (T-3900): a lit volume marched into a sky picture, composited
  // below, recorded as liberty L-sky-clouds-3900 (there is no weather record for any
  // scene's day, so they are a season's typical sky, never a claim about that one).
  sky.material.uniforms.cloudCoverage.value = 0.0;
  sky.material.uniforms.cloudDensity.value = 0.0;

  // The sky's own exposure (see SKY_EXPOSURE). Patched into the vendored shader
  // rather than forked: vendor/ is read-only and pinned by sha256 in
  // vendor/MANIFEST, so this marker cannot move underneath us without a
  // deliberate three bump — and if a bump ever does move it, say so out loud
  // instead of silently rendering the white sky again.
  sky.material.uniforms.skyExposure = { value: sceneSkyExposure };
  sky.material.uniforms.horizonAmount = {
    value: new THREE.Vector2(HORIZON_RESTORE.redAmount, HORIZON_RESTORE.greenAmount),
  };
  sky.material.uniforms.horizonScale = {
    value: new THREE.Vector2(HORIZON_RESTORE.redScale, HORIZON_RESTORE.greenScale),
  };
  sky.material.uniforms.horizonPower = { value: HORIZON_RESTORE.power };
  // T-3331 — twilight and night. The sky model goes black once the sun is 2.3°
  // under the horizon (the vendored shader's cutoffAngle), so below it the sky is
  // its own term: a night sky graded zenith to horizon, and the glow on the horizon
  // toward the sun through twilight. Both amounts are exactly 0 from 6° up, so a
  // daytime sky is the shipped sky to the bit (time-of-day.js gradeAt).
  sky.material.uniforms.nightAmount = { value: 0 };
  sky.material.uniforms.glowAmount = { value: 0 };
  sky.material.uniforms.nightZenith = { value: new THREE.Vector3(...NIGHT_SKY_ZENITH) };
  sky.material.uniforms.nightHorizon = { value: new THREE.Vector3(...NIGHT_SKY_HORIZON) };
  sky.material.uniforms.twilightGlow = { value: new THREE.Vector3(...TWILIGHT_GLOW) };
  // T-3921: how far the model's sunset term reads the SUN's air path (gradeAt lowSunSky).
  sky.material.uniforms.lowSunSky = { value: 0 };
  // T-3921: the sky's many-times-scattered light, opposite a low sun (gradeAt skyFloor).
  sky.material.uniforms.floorHorizon = { value: new THREE.Vector3() };
  sky.material.uniforms.floorZenith = { value: new THREE.Vector3() };
  // T-4611: 1 in every frame a visitor sees; the scene's skylight tint for the
  // environment bake alone.
  sky.material.uniforms.bakeTint = { value: new THREE.Vector3(1, 1, 1) };
  // Clouds (sky-clouds.js): off until their first picture is marched.
  Object.assign(sky.material.uniforms, cloudSkyUniforms());

  const skyFrag = sky.material.fragmentShader;
  const declared = skyFrag.replace('uniform float time;', /* glsl */`uniform float time;
		uniform float skyExposure;
		uniform vec2 horizonAmount;
		uniform vec2 horizonScale;
		uniform float horizonPower;
		uniform float nightAmount;
		uniform float glowAmount;
		uniform vec3 nightZenith;
		uniform vec3 nightHorizon;
		uniform vec3 twilightGlow;
		uniform float lowSunSky;
		uniform vec3 floorHorizon;
		uniform vec3 floorZenith;
		uniform vec3 bakeTint;
		${SKY_UNIFORMS_GLSL}`);
  // `direction` is the vendored shader's own view ray, already normalised, so
  // direction.y IS sin(elevation) and no trig is needed. Clamped at 0 because
  // the box is drawn below the horizon too and a negative elevation would run
  // the exponential the wrong way; the sliver of sky under the horizontal is
  // a tenth of a degree at eye height and the ground covers it.
  // T-3921 — the low-sun sky away from the sun. Preetham's sunset term multiplies the
  // in-scatter by the extinction along the VIEW ray, which at a low sun turns every
  // horizon ray but the sun's own red-black (blue gone, red 0.12 at 2° up): a navy to
  // near-black sky opposite an 18:30 July sun. The light that reaches that air is
  // reddened by the SUN's path, which is the same for every view; the larger of the
  // two keeps the zenith as it was and lets the far horizon carry the sun's own pink.
  // Weighted by lowSunSky, 0 from 14° up, so a daytime sky is unchanged to the bit.
  const lowSunTerm = 'pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) )';
  const lowSunFixed = declared.replace(lowSunTerm, /* glsl */`pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * chiSunsetFex, vec3( 1.0 / 2.0 ) )`)
    .replace('vec3 Lin = pow(', /* glsl */`float chiSunZen = acos( clamp( dot( up, vSunDirection ), 0.0, 1.0 ) );
			float chiSunPath = 1.0 / ( cos( chiSunZen ) + 0.15 * pow( 93.885 - ( ( chiSunZen * 180.0 ) / pi ), -1.253 ) );
			vec3 chiSunFex = exp( -( vBetaR * rayleighZenithLength + vBetaM * mieZenithLength ) * chiSunPath );
			vec3 chiSunsetFex = mix( Fex, max( Fex, chiSunFex ), lowSunSky );
			vec3 Lin = pow(`);
  if (!lowSunFixed.includes('chiSunsetFex, vec3') || !lowSunFixed.includes('vec3 chiSunsetFex')) {
    problems.push('world: the low-sun sky term could not be patched; the sky away from a low sun draws near-black');
  }
  const patched = lowSunFixed.replace('gl_FragColor = vec4( texColor, 1.0 );', /* glsl */`
			// Restore the wavelength dependence Preetham's saturated (1 - Fex)
			// term loses at the horizon. See HORIZON_RESTORE. Red and green only:
			// the blue channel already matches the reference photograph.
			vec2 chiFade = exp( -pow( max( direction.y, 0.0 ) / horizonScale, vec2( horizonPower ) ) );
			texColor.rg *= max( vec2( 0.0 ), vec2( 1.0 ) - horizonAmount * chiFade );

			// T-4611: bakeTint is 1 in every drawn frame; in the environment bake it sets the
			// daylight sky's colour (skylightTint). The night and twilight terms below keep theirs.
			vec3 chiOut = texColor * skyExposure * bakeTint;
			// T-3331 — the night sky and the twilight glow (see nightAmount above).
			float chiUp = max( direction.y, 0.0 );
			vec2 chiSunH = vSunDirection.xz;
			vec2 chiDirH = direction.xz;
			float chiToward = 0.5 + 0.5 * dot( chiDirH, chiSunH )
				/ max( length( chiDirH ) * length( chiSunH ), 1e-4 );
			chiOut += nightAmount * mix( nightHorizon, nightZenith, sqrt( chiUp ) );
			chiOut += glowAmount * twilightGlow * chiToward * chiToward * chiToward * exp( -chiUp * 6.0 );
			// T-3921 — the sky's many-times-scattered light, which the single-scatter model
			// leaves out and a low sun shows: strongest opposite the sun, paler to the horizon.
			float chiAway = 0.4 + 0.6 * ( 0.5 - 0.5 * dot( direction, vSunDirection ) );
			chiOut += chiAway * mix( floorHorizon, floorZenith, sqrt( chiUp ) );
${SKY_COMPOSITE_GLSL}
			gl_FragColor = vec4( chiOut, 1.0 );`);
  if (!patched.includes('nightAmount * mix')) {
    problems.push('world: the night sky could not be patched into the sky shader; night will draw a black sky');
  }
  sky.material.fragmentShader = patched;
  // Both markers are load-bearing and they fail differently: without the first
  // the sky renders at the model's arbitrary scale (a white wash at every
  // elevation), without the second it renders Preetham's white horizon under a
  // correctly exposed zenith. Check them separately so the message names the
  // one that actually broke rather than guessing.
  const lost = [];
  if (declared === skyFrag) lost.push('the exposure uniform (the sky will read as a white wash)');
  if (!patched.includes('chiOut')) lost.push('the horizon restore (the skyline will read grey, not blue)');
  if (lost.length) {
    const said = `world: the vendored Sky shader no longer carries ${lost.join(' or ')}`;
    problems.push(said);
    // Also to the console, because the caller is not obliged to pass a collector
    // and a silent fallback to the white sky is exactly the failure this guards.
    console.warn(`[4D Chicago] ${said}`);
  }
  // THE HAZE AT THE HORIZON FROM THE AIR (the 2026-12-05 playtest, 1812 at 469 ft: "the edge of
  // the world is a flat grey slab"). The fog takes the ground to the clear sky's own colour at the
  // horizon (HORIZON_RING), but the clouds since T-3921 brighten the sky there, so from high up the
  // whole fogged plain ended in a hard straight step against a brighter horizon, and read as the end
  // of the map. With the eye up (`setEyeAltitude`), a band of the same haze is laid over the sky
  // from the horizon up, and thickens with height, so the plain fades into it with no step; on
  // the ground the band is nothing and the sky is the shipped sky to the bit. The colour is the
  // fog's own, as the renderer hands it to the fog (output space to the screen and to Ultra's
  // XR-flagged frame, working space into any other target), so the two are one colour wherever
  // they meet. The env bake and the horizon
  // sampler render other scenes and never see it.
  sky.material.uniforms.uHazeBand = { value: 0 };
  sky.material.uniforms.uHazeColor = { value: new THREE.Vector3() };
  // T-4180: and the 1871 coal smoke's veil over the whole dome (coal-smoke-1871.js), paler and
  // greyer toward the horizon; 0 (nothing) in every other scene and from above the smoke.
  sky.material.uniforms.uHazeVeil = { value: 0 };
  // T-4180 (look check, 2026-12-14): the veil's own colour. Mixed toward the haze's colour the dome
  // went DARKER and duller (the fog colour sits well under the sky's brightness: 0x6d6e72 at State
  // and Madison), a deeper blue where the period's views show a pale, milky sky. So the veil takes
  // the sky's own brightness, lifted a little (VEIL_LIFT), never under the haze's, in the smoke's
  // grey-brown (`uVeilTint`, coal.tint scaled to unit luminance).
  sky.material.uniforms.uVeilTint = { value: new THREE.Vector3(1, 1, 1) };
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('uniform float time;', 'uniform float time;\n\t\tuniform float uHazeBand;\n\t\tuniform vec3 uHazeColor;\n\t\tuniform float uHazeVeil;\n\t\tuniform vec3 uVeilTint;')
    .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
			if ( uHazeBand > 0.0 ) gl_FragColor.rgb = mix( gl_FragColor.rgb, uHazeColor, 1.0 - smoothstep( 0.0, uHazeBand, direction.y ) );
			if ( uHazeVeil > 0.0 ) {
				const vec3 veilLuma = vec3( 0.2126, 0.7152, 0.0722 );
				vec3 veilColor = uVeilTint * max( dot( gl_FragColor.rgb, veilLuma ) * ${VEIL_LIFT.toFixed(2)}, dot( uHazeColor, veilLuma ) );
				gl_FragColor.rgb = mix( gl_FragColor.rgb, veilColor, uHazeVeil * ( 1.0 - 0.35 * smoothstep( 0.0, 0.7, direction.y ) ) );
			}`);
  if (!sky.material.fragmentShader.includes('smoothstep( 0.0, uHazeBand, direction.y )')) problems.push('world: the sky\'s horizon haze could not be patched; from the air the plain ends in a step');
  const hazeRGB = new THREE.Color();
  sky.onBeforeRender = (r, drawn) => {
    const u = sky.material.uniforms;
    const band = Math.max(hazeBand, coal.band);
    if (drawn !== scene || !scene.fog || !(band > 0 || coal.veil > 0)) { u.uHazeBand.value = 0; u.uHazeVeil.value = 0; return; }
    u.uHazeBand.value = band;
    u.uHazeVeil.value = coal.veil;
    if (coal.veil > 0) {
      const [tr, tg, tb] = coal.tint, l = 0.2126 * tr + 0.7152 * tg + 0.0722 * tb || 1;
      u.uVeilTint.value.set(tr / l, tg / l, tb / l);
    }
    // Kevin 2026-12-20 (1933 at 144 ft, a dark navy bar along the lake horizon): the colour must
    // be in the space three encodes THIS draw into, by three's own rule (WebGLPrograms
    // outputColorSpace, also program-warm.js): the screen's for the canvas AND for an XR-flagged
    // target, working space for any other target. Ultra (ultra.js) draws the town into an
    // XR-flagged sRGB frame, so "any target means linear" handed the sky linear haze inside an
    // sRGB frame: (95,119,149) arrived as (29,47,77), solid under the horizon where the band is
    // whole, and a navy stripe over it from higher up (the Dec 17 "blue lines across the skyline").
    const target = r.getRenderTarget();
    const space = target === null ? r.outputColorSpace
      : target.isXRRenderTarget === true ? target.texture.colorSpace : THREE.ColorManagement.workingColorSpace;
    scene.fog.color.getRGB(hazeRGB, space);
    u.uHazeColor.value.set(hazeRGB.r, hazeRGB.g, hazeRGB.b);
  };
  let hazeBand = 0;
  // T-4180: the 1871 coal smoke in force (coal-smoke-1871.js smokeLook); identities elsewhere.
  const coal = { k: 0, density: 0, tint: [1, 1, 1], tintK: 0, veil: 0, band: 0, sun: 1, fill: 1, shadow: 1 };
  sky.material.needsUpdate = true;
  scene.add(sky);

  // T-4752. The cloud cube, environment and horizon use offscreen programs.
  // Drawing the visible sky into one of them left its material in linear
  // space. warmBeforeDraw then skipped the sky on the next street frame.
  // Share the dome, live uniforms and haze hook, but let three track the
  // offscreen program separately. Only this mesh moves between probe scenes.
  const probeSky = new THREE.Mesh(sky.geometry, sky.material.clone());
  probeSky.material.uniforms = sky.material.uniforms;
  probeSky.scale.copy(sky.scale);
  probeSky.onBeforeRender = sky.onBeforeRender;

  // The sky IS the environment. One PMREM pass at boot; nothing animates it.
  //
  // The sun disc MUST be switched off for that pass. Its radiance runs to five
  // or six figures in linear space, which overflows the half-float cube target
  // PMREM blurs through; the overflow becomes Inf, the blur turns Inf into NaN,
  // and a NaN environment map makes every lit surface in the scene render pure
  // black while the sky itself — an unlit shader — keeps looking fine. That is
  // a genuinely baffling failure to debug from the symptom, so it is written
  // down here rather than rediscovered. The disc goes straight back on for the
  // real render, where tone mapping handles it.
  const light = new THREE.DirectionalLight(0xfff2dc, 3.0);
  light.name = 'sun';
  light.castShadow = true;
  light.position.copy(dir).multiplyScalar(320);
  light.target.position.set(0, 0, 0);
  scene.add(light);
  scene.add(light.target);

  // One shadow camera that follows the walker, and its reach is what decides how
  // much of the town can cast a shadow at all — ROADMAP R-W3b(a).
  //
  // IT USED TO BE +/-60 m, on the reasoning that this covers what you can resolve
  // on foot. Measured on the published mirror at eight anchors, that box holds
  // **5 to 8 of the town's 331 structures and 0 to 41 of its 730 stems**: from
  // South Water Street 8 buildings and 12 trees cast a shadow and the other 323
  // and 718 meet the ground with nothing under them. The mid-field town and the
  // whole river timber were floating, and no amount of light fixes that, because
  // the geometry was being clipped out of the depth map before it was drawn.
  //
  // 120 m doubled the reach and the map doubled with it, so THE TEXEL SIZE WAS
  // UNCHANGED — 11.7 cm on desktop, 23.4 cm on a phone, exactly what the old rig
  // resolved. Nothing a visitor stands next to got softer to buy it.
  //
  // R-W3b(a) STOPPED AT 120 m FOR ONE REASON, and it was not resolution: **the
  // reach is draw-call-bound, not fill-bound.** Every batch that enters the box
  // is another draw call in the shadow pass, and the budget is 80. Measured then
  // at the worst station (`green_tree`): 70 calls at 60 m, 74 at 120, 78 at 150
  // and **exactly 80 at 180** — the ceiling, with the town still two thirds
  // outside the box. It named the two routes past it: fewer batches (R-W5a2) or
  // true cascades (R-W3b(b)).
  //
  // **240 m, 2026-08-17 — R-W5a2 took the first route and the ceiling moved.**
  // Carrying roughness per vertex collapsed the town's 16 building batches to
  // ONE, which is one call saved in the colour pass and one saved in the shadow
  // pass for every batch that was entering the box. Re-measured on the published
  // mirror, same instrument, same anchors: `green_tree` reads **48 calls at
  // ±120 m and 50 at ±240**, `south_water` 40 and 41, `forks` 47 and 47 — against
  // the 74 the same station read before the merge. The reach doubled again and
  // the frame is 30 calls under budget instead of 6.
  //
  // WHY 240 AND NOT MORE, and it is a resolution answer this time rather than a
  // budget one. The map has to double with the box or the texel grows, and 4096²
  // is the largest map worth asking a browser for: 2·240/4096 is **11.7 cm**, the
  // same texel this rig has resolved since R-W3b(a), and 2·240/2048 is **23.4 cm**
  // on a phone, likewise unchanged. ±360 m would need 6144² to hold that, or it
  // buys its reach by blurring the eave shadow a visitor is standing under —
  // which is the trade R-W3b(a) refused and this parcel is not reopening. Past
  // here the honest route is still R-W3b(b), true cascades, which spends texels
  // where they are looked at instead of spreading them evenly over 480 m.
  const half = SHADOW_REACH_M;
  const cam = light.shadow.camera;
  cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
  cam.near = 1; cam.far = 900;
  cam.updateProjectionMatrix();
  // 4096 over a 480 m frustum is 11.7 cm per texel — the same figure the 2048
  // over 240 m carried, and the 1024 over 120 m before that. The phone's map
  // doubles too, for the same reason and the same result. `bias` and
  // `normalBias` below are in world units and are calibrated to the TEXEL, not
  // to the reach, which is why holding the texel size is what lets them stand.
  const baseMap = lowSpec ? 2048 : 4096;
  light.shadow.mapSize.setScalar(baseMap);
  leanShadowColour(light.shadow);
  // -0.0004 and 0.045 m at 4096 over ±240 m; a lowSpec device's 2048 gets twice
  // both, and `setShadowRig` re-derives them for each tier's map (T-3054).
  Object.assign(light.shadow, shadowBiasFor((2 * half) / baseMap));

  // THE FILL. One PMREM at boot, and it IS the fill — there is no hemisphere
  // light any more. See GROUND_REFLECTANCE for why the environment is built with
  // a ground in it, and why a sky-only environment is what swamped albedo the
  // last time this was tried.
  //
  // THE SUN DISC MUST BE SWITCHED OFF for the pass. Its radiance runs to five or
  // six figures in linear space, which overflows the half-float cube target
  // PMREM blurs through; the overflow becomes Inf, the blur turns Inf into NaN,
  // and a NaN environment map makes every lit surface in the scene render pure
  // black while the sky itself — an unlit shader — keeps looking fine. That is a
  // genuinely baffling failure to debug from the symptom, so it is written down
  // here rather than rediscovered. The disc goes straight back on for the real
  // render, where the direct sun is the directional light above and tone mapping
  // handles the disc.
  const reflectance = new THREE.Color(GROUND_REFLECTANCE);
  // L = reflectance * E_h / PI, with E_h the sun's horizontal term plus the
  // measured sky fill. Written straight into the working colour space: this is a
  // radiance, not a colour anyone authored, and pushing it through the sRGB
  // transfer would darken it by a factor of three for no reason.
  // T-3331: the key's own height (the sun's, or by night the night key's) and the
  // fill's share at this hour (1 by day, so the daytime dome is unchanged).
  const groundRadianceFor = (keyElevationDeg, fillK = 1) => {
    const sunHorizontal = new THREE.Color(light.color).multiplyScalar(
      light.intensity * Math.max(0, Math.sin(keyElevationDeg * DEG)));
    return new THREE.Color().setRGB(
      reflectance.r * (sunHorizontal.r + FILL_UP[0] * fillK) / Math.PI,
      reflectance.g * (sunHorizontal.g + FILL_UP[1] * fillK) / Math.PI,
      reflectance.b * (sunHorizontal.b + FILL_UP[2] * fillK) / Math.PI,
      THREE.LinearSRGBColorSpace,
    );
  };
  const groundRadiance = groundRadianceFor(sun.elevationDeg);

  // The lower hemisphere, seen from inside. `renderOrder` is load-bearing: the
  // Sky shader forces its own depth to the far plane and writes no depth, so the
  // dome has to be drawn FIRST for the depth test to keep the sky off the ground
  // half. Drawn second, it would be a sphere painted over a sky that had already
  // won every pixel.
  const groundGeo = new THREE.SphereGeometry(
    1, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({
    color: groundRadiance, side: THREE.BackSide, fog: false, toneMapped: false,
  });
  const groundDome = new THREE.Mesh(groundGeo, groundMat);
  groundDome.renderOrder = -1;
  // T-2481: baked again whenever the Season setting moves the sun.
  // T-3728 (Bill's PC, 2026-11-23): ONE generator, kept. A new one each bake made its
  // blur and filtering shaders afresh and `dispose` let their programs go, so every Season
  // or hour change (a jaunt's own season, at its start) linked them again inside the frame:
  // about 1.3 s of the jaunt start on the UHD 630. Kept, the second bake is draws only.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const bakeEnvironment = () => {
    const envScene = new THREE.Scene();
    // The town is lit by the clear sky: the clouds are a picture over it, never a fill.
    const cloudsOn = sky.material.uniforms.uCloudOn.value;
    sky.material.uniforms.uCloudOn.value = 0;
    sky.material.uniforms.showSunDisc.value = false;
    // Nor by the low-sun sky floor (T-3921): the fill's own collapse is envBoost's.
    const floorH = sky.material.uniforms.floorHorizon.value.clone();
    const floorZ = sky.material.uniforms.floorZenith.value.clone();
    sky.material.uniforms.floorHorizon.value.set(0, 0, 0);
    sky.material.uniforms.floorZenith.value.set(0, 0, 0);
    sky.material.uniforms.bakeTint.value.set(...fillTint);
    envScene.add(groundDome);
    envScene.add(probeSky);
    try {
      return pmrem.fromScene(envScene);
    } finally {
      envScene.remove(probeSky);
      sky.material.uniforms.showSunDisc.value = true;
      sky.material.uniforms.bakeTint.value.set(1, 1, 1);
      sky.material.uniforms.uCloudOn.value = cloudsOn;
      sky.material.uniforms.floorHorizon.value.copy(floorH);
      sky.material.uniforms.floorZenith.value.copy(floorZ);
      // The blur target holds 6 MB until the next bake (T-4009).
      // Three sets it up again for that one.
      if (lowSpec) pmrem._pingPongRenderTarget?.dispose();
    }
  };
  let envRT = bakeEnvironment();

  // Clouds (sky-clouds.js): marched into a sky picture on the first frame, relit with
  // the sun. Null where WebGL2 is missing, and then the sky is the clear one.
  let clouds = null;
  try {
    clouds = createSkyClouds({
      renderer, sky: probeSky, seed: String(sceneJson.target_date ?? ''), lowSpec, problems,
    });
  } catch (err) {
    problems.push(`world: the clouds could not be made (${err?.message ?? err}); the sky stays clear`);
    clouds = null;
  }
  // T-4032: the Moon and the naked-eye stars for the date and hour (night-sky.js). Two
  // draws at night, none by day; the Moon also sets the night key below (applyGrade).
  let nightSky = null;
  try {
    nightSky = createNightSky({
      renderer, scene, lat: datum.origin_lat, lon: datum.origin_lon, dataBase, problems,
    });
  } catch (err) {
    problems.push(`world: the moon and stars could not be made (${err?.message ?? err}); the night is drawn without them`);
    nightSky = null;
  }

  scene.environment = envRT.texture;
  scene.environmentIntensity = ENV_INTENSITY;

  /**
   * THE FILL, STATED — because one important surface cannot read it.
   *
   * `scene.environment` reaches `MeshStandardMaterial` and nothing else: three
   * applies a scene environment only to the physical materials, so the terrain,
   * the streets, the buildings and the near timber receive this fill and the
   * sward does not — `flora.js` draws with `MeshLambertMaterial` and its own
   * shader, and it used to find the hemisphere light by traversing the scene.
   *
   * Removing the hemisphere light would therefore have darkened the prairie by
   * the whole of its fill while every other surface was merely getting the same
   * light from a better-shaped source. So the fill is published here as a value
   * rather than left to be sniffed out of the light list, and flora.js reads it.
   * It is the fill as installed, so the sward and the town are lit by one sky.
   * It is the sky's own fill, so the sward moves with the town rather than
   * staying lit by a fill the town no longer has. That is a real change to the
   * prairie and a stated one, measured in docs/STATUS.md with this phase's
   * frames — not a silent re-tune of a layer calibrated by another phase.
   */
  scene.userData.chiSkyFill = FILL_UP.slice();

  // Aerial perspective. Exponential-squared rather than the linear ramp it
  // replaces, because linear fog starts at nothing and then turns on: with
  // near 340 / far 1500 the whole walkable town sat at exactly zero haze and the
  // ground at 400 m was the same colour as the ground at 3 m, which is what the
  // baseline showed. Exp2 has no near plane — it is small everywhere and never
  // zero, so distance reads continuously.
  //
  // The colour is HORIZON_HAZE — the photograph's own horizon sky. Distance
  // goes toward the AIR, and the air over a July plain is blue; the prairie's
  // green survives in the mix because the fog only reaches 95 % at the far edge
  // of what is drawn, not because the fog itself is green. See the constant for
  // what the green-tinted haze it replaces did to the horizon.
  scene.fog = new THREE.FogExp2(HORIZON_HAZE, sceneJson.id === '1871' ? CITY_HAZE_DENSITY : fair1933 ? FAIR_HAZE.density : HAZE_DENSITY);
  // The density as installed; `setEyeAltitude` only ever thickens it from here.
  const hazeBaseDensity = scene.fog.density;
  let hazeAltStep = 0;
  // T-4161: the haze in falling rain or snow, thicker by `density` and greyer by `grey` (0..1),
  // and a lightning flash's share (0..1) of the sky's light, both 1/0 in dry weather.
  const weatherHaze = { density: 1, grey: 0 };
  let flash = 0;
  const _hazeGrey = new THREE.Color();
  // T-4180: the air's density (installed, from the air, in the weather) and the 1871 coal smoke's
  // over it: two exp2 media are one of density sqrt(a^2 + b^2) (coal-smoke-1871.js).
  const hazeDensityNow = () => {
    const air = hazeBaseDensity * (1 + (fair1933 ? FAIR_HAZE.altitudeGain : 0.6) * hazeAltStep) * weatherHaze.density;
    return coal.density > 0 ? Math.hypot(air, coal.density) : air;
  };

  // The haze COLOUR is not this constant for long: `aim()` below replaces it
  // every time the view turns far enough, with the colour this scene's own sky
  // is at the horizon the visitor is looking at. See HORIZON_RING. The constant
  // is what the fog is installed with, what it falls back to if the ring cannot
  // be sampled, and the solar-side reading the ring is checked against.
  let ring = sampleHorizonRing(renderer, probeSky, problems, isHorizonReference(sunDate, sunTime));

  const offset = new THREE.Vector3();
  const lastFollow = new THREE.Vector3();
  const shadowRig = {
    reachM: half,
    mapSize: light.shadow.mapSize.x,
    texelM: (2 * half) / light.shadow.mapSize.x,
    /** R-BUG6. Whether `follow` quantises the box onto its own texel grid. */
    snapped: true,
    /** T-3553: the visitor is carried; the box rides with them unquantised (`setCarried`). */
    carried: false,
  };

  /**
   * R-BUG6 — THE SHADOW BOX MOVES IN WHOLE TEXELS, NOT WITH THE WALKER.
   *
   * The box follows the visitor, so before this it was re-centred on their exact
   * position every frame. A shadow map is a raster: its samples are a lattice
   * fixed to the box, so sliding the box by a fraction of a texel re-quantises
   * every shadow edge in the scene at once. Nothing in the world moved and every
   * boundary is redrawn slightly differently — which is what a visitor sees as
   * crawl along an eave line. Measured with the camera held perfectly still and
   * the box slid half a texel (`measure_river_edge.mjs --box-drift`): 2,023
   * changed pixels at `from_above` and 5,650 at `descend_main_stem`, both **0**
   * with the rounding below. The 2 mm nudge that opened R-BUG6 sees only 1.7 % of
   * this, because 2 mm is 1.7 % of a texel — see that parcel's finding 3 before
   * measuring a shadow box by moving a camera.
   *
   * The fix is the standard one and it is arithmetic rather than a tuning: round
   * the centre onto a world-anchored lattice of the box's OWN texel size, in the
   * light's own plane. Two consequences worth stating:
   *
   *   - the offset is at most half a texel — 5.9 cm on desktop, 11.7 cm on a
   *     phone — so no shadow moves anywhere a visitor could measure it, and
   *     nothing about the reach, the map size or the texel size changes;
   *   - the rounding is in LIGHT space, on the two axes of the map, so the box
   *     never moves along the sun's direction. Depth is untouched, which is what
   *     keeps `bias` and `normalBias` calibrated to the texel the way the block
   *     above says they are.
   *
   * The lattice has to be anchored to the world rather than to the walker, or
   * the rounding would simply follow them and quantise nothing.
   */
  const snapRight = new THREE.Vector3();
  const snapUp = new THREE.Vector3();
  const snapBasis = () => {
    // The basis three itself will use: the shadow camera is placed at the light
    // and aimed at the target, so its right and up axes are fixed as long as the
    // sun is (the sun here is one date and one time — see the module header).
    const basis = new THREE.Matrix4().lookAt(
      dir.clone().multiplyScalar(320), new THREE.Vector3(), cam.up,
    );
    snapRight.setFromMatrixColumn(basis, 0);
    snapUp.setFromMatrixColumn(basis, 1);
  };
  snapBasis();
  const snapCentre = new THREE.Vector3();
  function centreFor(position, texel = shadowRig.texelM) {
    snapCentre.set(position.x, 0, position.z);
    if (!shadowRig.snapped || shadowRig.carried) return snapCentre;
    const e = snapCentre.dot(snapRight);
    const u = snapCentre.dot(snapUp);
    return snapCentre
      .addScaledVector(snapRight, Math.round(e / texel) * texel - e)
      .addScaledVector(snapUp, Math.round(u / texel) * texel - u);
  }
  // T-4507. Allocate only on an Ultra frame. Removing the light restores the
  // original program keys and releases the depth and colour attachments.
  let close = null;
  function streetShadows(enabled) {
    if (!enabled) {
      if (close) {
        scene.remove(close, close.target);
        close.dispose();
        close = null;
      }
      return;
    }
    if (!close) {
      close = closeSun(shadowBiasFor(CLOSE_TEXEL_M));
      leanShadowColour(close.shadow);
      scene.add(close, close.target);
      renderer.shadowMap.needsUpdate = true;
    }
    close.target.position.copy(centreFor(lastFollow, CLOSE_TEXEL_M));
    close.target.updateMatrixWorld();
    close.position.copy(close.target.position).addScaledVector(dir, 320);
    close.updateMatrixWorld();
  }
  let brightness = 0;
  // The haze's own state: which of the ring's 36 bearings the fog is currently
  // set to, so `aim()` writes a uniform when the view has actually turned that
  // far and not once per frame.
  let hazeSlot = -1;

  // T-4613 — THE HAZE FROM THE AIR TAKES THE SKY AS SHOWN. (The walkthrough audit, 2026-12-24,
  // 1871 at 220 m: "the haze is heavy and the clouds vanish"; the far city ended in a slate wall.)
  // The ring above is the CLEAR sky's horizon, and that is right on the ground, where the far end
  // of a street meets little sky. From the air the fogged plain meets the horizon as it is shown,
  // clouds and all, and at a low sun the two part company: on 8 October 1871 at 16:00 the clear
  // horizon due north reads sRGB (107,116,133) and the horizon shown above it (174,187,206), a
  // band of clouds seen edge on. The altitude band (setEyeAltitude) then laid that darker colour
  // over the only strip of sky a downward view shows.
  // So with the eye up, the haze leans toward a second ring: the same 36 readings at the same
  // elevation with the clouds ON, each bearing averaged with its three neighbours either side
  // (a cloud and the gap beside it must not make the far plain flicker as the view turns). The
  // share is the altitude step's own (nothing below 30 m, all of it by 300 m), by day only: at
  // night the ring and the sky are both dark, and the fire nights keep their own haze
  // (city-fire.js). It is read when the eye first goes up and again every ALOFT_RESAMPLE_MS
  // while it stays up, half way toward the new reading each time, since the clouds drift. On
  // the ground no number moves.
  const ALOFT_RESAMPLE_MS = 45000;
  /** The first readings come close together: at boot the cloud picture may not be marched yet. */
  const ALOFT_SETTLE_MS = 6000;
  const ALOFT_BLUR = [1, 2, 3, 4, 3, 2, 1];
  let aloftRing = null;
  let aloftReadAt = -Infinity;
  let aloftReads = 0;
  const _aloft = new THREE.Color();
  // Not in 1933: that fair's air from the air is its own work (the ticket leaves it out), so its
  // day share is 0 and nothing here reads or moves.
  const aloftYear = sceneJson.id !== '1933';
  const aloftDay = () => (aloftYear ? Math.min(1, Math.max(0, (sun.elevationDeg + 2) / 8)) : 0);
  const aloftShare = () => (aloftRing ? hazeAltStep * aloftDay() : 0);
  function readAloftRing() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - aloftReadAt < (aloftReads < 3 ? ALOFT_SETTLE_MS : ALOFT_RESAMPLE_MS)) return;
    aloftReadAt = now;
    aloftReads++;
    const read = atCalibratedSky(() => sampleHorizonRing(renderer, probeSky, [], false));
    if (!read || !ring || read.length !== ring.length) return;
    const n = read.length, half = (ALOFT_BLUR.length - 1) / 2;
    const next = read.map((_, i) => {
      const c = new THREE.Color(0, 0, 0);
      let w = 0;
      ALOFT_BLUR.forEach((k, j) => {
        const r = read[(i + j - half + n) % n];
        c.r += r.r * k; c.g += r.g * k; c.b += r.b * k; w += k;
      });
      return c.multiplyScalar(1 / w);
    });
    aloftRing = aloftRing ? aloftRing.map((c, i) => c.lerp(next[i], 0.5)) : next;
    hazeSlot = -1;   // the next aim() writes it
  }

  // T-3331 — THE RELIGHT. One function takes the sun (date and hour) to every
  // number the frame is lit by: the sky's sun and its night and twilight terms, the
  // key light (the sun, or by night the night key), the fill's share, the ground
  // dome, the exposure the dark-adapted eye adds, and the grade the unlit layers
  // are told. time-of-day.js gradeAt holds the curves; from 14° up every factor is
  // its identity, so the scene's own hour draws the shipped frame.
  const SUN_COLOR = new THREE.Color(0xfff2dc);
  const SUN_INTENSITY = 3.0;
  const lowSun = new THREE.Color(LOW_SUN_COLOR);
  const nightColor = new THREE.Color(NIGHT_KEY_COLOR);
  const skySun = new THREE.Vector3();
  let grade = gradeAt(sun.elevationDeg);
  let keyElevation = sun.elevationDeg;
  // T-4068: how far in from the street the eye is (0 street .. 1 room), set by setIndoor.
  let indoor = 0;
  // T-4072: the stops the room's own light meters (interior-light: setIndoorStops), else T-4068's.
  let indoorStops = null;
  const indoorExposure = () => (indoor > 0 ? 2 ** (indoor * (indoorStops ?? INDOOR_EXPOSURE_STOPS)) : 1);
  const indoorFill = () => (indoor > 0 ? 1 + (INDOOR_FILL - 1) * indoor : 1);
  // T-4161: a lightning flash lights the town from the whole sky for a moment; by night it is
  // most of the light there is, by day a lift a storm's gloom makes plain.
  const flashLift = () => (flash > 0 ? 1 + flash * (2.5 + 14 * (grade?.night ?? 0)) : 1);
  // T-4631: what a city alight leaves of the night key (1: all of it; setFireKey), and of the
  // night sky's blue fill with it (FIRE_FILL_TAKE of what the key gives up: a wall turned from
  // the fire stood lavender in it; city-fire.js lights it from the lit smoke instead).
  let fireKey = 1;
  const fireFill = () => 1 - FIRE_FILL_TAKE * (1 - fireKey);
  // The key as it stands: the scene's own, less the coal smoke's share (T-4180), then the fire's.
  const setKey = () => {
    light.intensity = keyIntensity * coal.sun;
    light.intensity *= fireKey;
  };
  const envNow = () => ENV_INTENSITY * grade.envBoost * fillLift() * indoorFill() * fireFill() * flashLift() * coal.fill;
  const skyNow = () => sceneSkyExposure * skyHold() * (flash > 0 ? 1 + flash * (1.5 + 8 * (grade?.night ?? 0)) : 1);
  const exposureNow = () => BASE_EXPOSURE * (2 ** (brightness * BRIGHT_EXPOSURE_SHARE)) * grade.adapt * indoorExposure();
  // T-3428: the aid's fill lift, and what the sky and the haze are scaled by so they
  // rise by the sky's share only (the exposure would otherwise carry them its whole
  // share). All three are exactly 1 at 0.
  const fillLift = () => 2 ** (brightness * BRIGHT_FILL_SHARE);
  const skyHold = () => 2 ** (brightness * (BRIGHT_SKY_SHARE - BRIGHT_EXPOSURE_SHARE));
  // The environment bake and the horizon sample read the sky as calibrated, never
  // through the aid's hold, or the fill and haze baked from it would carry it twice.
  const atCalibratedSky = (fn) => {
    const u = sky.material.uniforms.skyExposure;
    const held = u.value;
    u.value = sceneSkyExposure;
    try { return fn(); } finally { u.value = held; }
  };
  // The env bake and the haze sample read the clear sky (sky-clouds.js).
  const withoutClouds = (fn) => {
    const u = sky.material.uniforms.uCloudOn;
    const held = u.value;
    u.value = 0;
    try { return fn(); } finally { u.value = held; }
  };
  const _keyNight = new THREE.Vector3();
  const _keyMoon = new THREE.Vector3();
  const _keyMoonSky = new THREE.Vector3();
  let moonNow = { share: 0, up: 0, moon: null };
  // T-4180: the key's intensity before the coal smoke takes its share.
  let keyIntensity = 0;
  function applyGrade() {
    // T-4032: the Moon where it stands at this date and hour, and its share of the night
    // (exactly gradeAt's numbers by day: time-of-day.js moonlitGrade).
    moonNow = nightSky?.setTime({
      date: sunDate, time: sunTime, sunAzimuthDeg: sun.azimuthDeg, sunElevationDeg: sun.elevationDeg,
    }) ?? { share: 0, up: 0, moon: null };
    grade = moonlitGrade(gradeAt(sun.elevationDeg), moonNow.share);
    sunDirection(sun.azimuthDeg, sun.elevationDeg, skySun);
    sky.material.uniforms.sunPosition.value.copy(skySun).multiplyScalar(45000 * 0.9);
    sky.material.uniforms.nightAmount.value = grade.night;
    sky.material.uniforms.glowAmount.value = grade.glow;
    sky.material.uniforms.nightZenith.value.set(...NIGHT_SKY_ZENITH)
      .lerp(new THREE.Vector3(...DUSK_SKY_ZENITH), grade.dusk).multiplyScalar(grade.moonSky);
    sky.material.uniforms.nightHorizon.value.set(...NIGHT_SKY_HORIZON)
      .lerp(new THREE.Vector3(...DUSK_SKY_HORIZON), grade.dusk).multiplyScalar(grade.moonSky);
    scene.environmentIntensity = envNow();
    sky.material.uniforms.lowSunSky.value = grade.lowSunSky;
    sky.material.uniforms.floorHorizon.value.set(...SKY_FLOOR_HORIZON).multiplyScalar(grade.skyFloor);
    sky.material.uniforms.floorZenith.value.set(...SKY_FLOOR_ZENITH).multiplyScalar(grade.skyFloor);
    sky.material.uniforms.skyExposure.value = skyNow();
    if (grade.sunK > 0) {
      // A sun on the horizon is held a degree up for the shadow map: a light from
      // under the ground plane would cast every shadow through it.
      keyElevation = Math.max(sun.elevationDeg, 1.0);
      sunDirection(sun.azimuthDeg, keyElevation, dir);
      light.color.copy(SUN_COLOR).lerp(lowSun, grade.warm);
      keyIntensity = SUN_INTENSITY * grade.sunK;
    } else {
      // T-4032: the night key comes from the Moon while it is up (held 3° up for the
      // shadow map, as the sun is held 1°), from the fixed sky key while it is down,
      // and its strength follows the Moon's share between the walkable limits.
      sunDirection(NIGHT_KEY_AZIMUTH, NIGHT_KEY_ELEVATION, _keyNight);
      if (moonNow.up > 0 && moonNow.moon) {
        sunDirection(moonNow.moon.azimuthDeg, Math.max(moonNow.moon.elevationDeg, 3), _keyMoon);
        _keyNight.lerp(_keyMoon, moonNow.up).normalize();
      }
      dir.copy(_keyNight);
      keyElevation = Math.asin(Math.min(1, Math.max(-1, dir.y))) / DEG;
      light.color.copy(nightColor);
      keyIntensity = NIGHT_KEY * grade.nightK * grade.moonKey;
    }
    // T-4180: what of the key the 1871 coal smoke leaves (1 elsewhere); T-4631: and the Great Fire
    setKey();
    // T-4162: the clouds take the Moon's light while it is up (sky-clouds.js lightNow), as
    // strong against the noon sun as the night key is: a moonlit cloud is as bright as a
    // moonlit wall.
    const moonLit = moonNow.up > 0 && moonNow.moon && grade.sunK <= 0;
    clouds?.setSun({
      dir: skySun, elevDeg: sun.elevationDeg, date: sunDate, exposure: sceneSkyExposure,
      moon: moonLit ? {
        dir: _keyMoonSky.set(...skyDirectionOf(moonNow.moon.azimuthDeg, moonNow.moon.elevationDeg)),
        elevDeg: moonNow.moon.elevationDeg, color: nightColor,
        k: (NIGHT_KEY * grade.nightK * grade.moonKey * moonNow.up) / SUN_INTENSITY,
      } : null,
    });
    scene.userData.chiSkyFill = FILL_UP.map((v) => v * grade.fillK * fillLift());
    groundMat.color.copy(groundRadianceFor(keyElevation, grade.fillK));
    renderer.toneMappingExposure = exposureNow();
    // What an unlit, display-space layer should be multiplied by: the light on a
    // level surface against a 30° sun, through the eye's adaptation, as a display
    // value. Exactly 1 whenever the sun is fully up and the fill whole.
    let display = 1;
    if (grade.sunK < 1 || grade.fillK < 1) {
      const flat = keyIntensity * coal.sun * Math.max(0, Math.sin(keyElevation * DEG)) + 0.9 * grade.fillK;   // T-4631: the hour's key, whatever a fire leaves of it
      const ref = SUN_INTENSITY * 0.5 + 0.9;
      display = Math.min(1, Math.pow(Math.max(0, flat / ref) * grade.adapt, 1 / 2.2));
    }
    // A changed lift has to reach the haze too: forget the slot so the next aim() writes it.
    hazeSlot = -1;
    publishDaylight({
      display, grade, elevationDeg: sun.elevationDeg, sunTime, sunDate, lift: fillLift(),
    });
  }
  applyGrade();
  const aimForward = new THREE.Vector3();

  return {
    sky, light, streetShadows,
    trackTreeShadows: shade => stableTreeShadows(shade, () => close !== null),
    /** sky-clouds.js, or null. */
    get clouds() { return clouds; },
    /** Once a frame, before the draw: the clouds' re-projection and background march. */
    updateClouds(camera, dt) { clouds?.update(camera, dt, skyHold()); nightSky?.update(camera); },
    /** T-4032: the Moon and the stars (night-sky.js), or null. */
    get nightSky() { return nightSky; },
    /** T-4032: the Moon at the date and hour in force and its share of the night. */
    get moon() { return moonNow; },
    get sun() { return sun; },
    get direction() { return dir.clone(); },
    /** The sampled horizon sky, or null where the sampler could not read it. */
    get horizonRing() { return ring; },
    /** T-4613: the horizon as shown (clouds on, each bearing averaged with its neighbours), read
     *  while the eye is up, and the share of it the haze takes now (0 on the ground and by night). */
    get aloftHaze() { return { ring: aloftRing, share: aloftShare(), reads: aloftReads }; },
    /**
     * The eye's height over the ground (m), each frame: from 30 m up the haze thickens (to 1.6
     * times its density by 300 m) and lays its band over the horizon sky (to about six degrees),
     * so the plain fades out with no edge; below, nothing changes. Stepped, so a steady flight
     * writes nothing. See THE HAZE AT THE HORIZON FROM THE AIR.
     */
    setEyeAltitude(m) {
      if (!scene.fog) return;
      // Kevin 2026-12-17 ("occasional blue lines across the skyline", 1893 and 1933): in steps of
      // 1/20 the band came on whole at about 55 m, a dark stripe over the horizon in one frame. Now
      // in steps of 1/400 and from nothing, so it grows in as the eye rises and never snaps.
      const t = Math.min(1, Math.max(0, ((Number(m) || 0) - 30) / 270));
      const a = Math.round(t * t * (3 - 2 * t) * 400) / 400;
      if (a > 0 && aloftDay() > 0) readAloftRing();   // T-4613: the horizon as shown, while the eye is up
      if (a === hazeAltStep) return;
      hazeAltStep = a;
      if (aloftRing) hazeSlot = -1;   // T-4613: the haze's colour moves with the height too
      scene.fog.density = hazeDensityNow();
      hazeBand = a > 0 ? 0.102 * Math.min(1, a * 8) * (0.12 + 0.88 * a) : 0;
    },
    /**
     * T-4161: falling rain or snow thickens the haze (`density`, a factor, 1 in dry weather) and
     * greys it toward its own brightness (`grey`, 0..1), so the far town goes soft and colourless
     * in a downpour or a snowfall. Written only when it changes.
     */
    setWeatherHaze({ density = 1, grey = 0 } = {}) {
      const d = Math.max(1, Number(density) || 1), g = Math.min(1, Math.max(0, Number(grey) || 0));
      if (d === weatherHaze.density && g === weatherHaze.grey) return false;
      weatherHaze.density = d; weatherHaze.grey = g;
      if (scene.fog) scene.fog.density = hazeDensityNow();
      hazeSlot = -1;   // the next aim() writes the greyed colour
      return true;
    },
    get weatherHaze() { return { ...weatherHaze }; },
    /**
     * T-4180: the 1871 coal smoke (coal-smoke-1871.js smokeLook): a second exp2 medium in the
     * haze, its colour warmed to the smoke's, a veil and band over the sky, the sun's key dimmed
     * and the sky's fill lifted, the shadow weakened. Written only when the look changes; null
     * or k 0 restores every identity.
     */
    setCoalSmoke(look) {
      const n = {
        k: Number(look?.k) || 0, density: Math.max(0, Number(look?.density) || 0),
        tint: Array.isArray(look?.tint) && look.tint.length === 3 ? look.tint.map(Number) : [1, 1, 1],
        tintK: Math.min(1, Math.max(0, Number(look?.tintK) || 0)), veil: Math.min(1, Math.max(0, Number(look?.veil) || 0)),
        band: Math.max(0, Number(look?.band) || 0), sun: Math.min(1, Math.max(0, Number(look?.sun ?? 1))),
        fill: Math.max(1, Number(look?.fill ?? 1)), shadow: Math.min(1, Math.max(0, Number(look?.shadow ?? 1))),
      };
      if (!(n.k > 0)) Object.assign(n, { k: 0, density: 0, tintK: 0, veil: 0, band: 0, sun: 1, fill: 1, shadow: 1 });
      if (['k', 'density', 'tintK', 'veil', 'band', 'sun', 'fill', 'shadow'].every((f) => n[f] === coal[f])
        && n.tint.every((v, i) => v === coal.tint[i])) return false;
      Object.assign(coal, n);
      if (scene.fog) scene.fog.density = hazeDensityNow();
      setKey();
      light.shadow.intensity = coal.shadow;
      scene.environmentIntensity = envNow();
      groundMat.color.copy(groundRadianceFor(keyElevation, grade.fillK));
      hazeSlot = -1;   // the next aim() writes the smoke's colour
      return true;
    },
    get coalSmoke() { return { ...coal, tint: coal.tint.slice() }; },
    /**
     * T-4631: the share of the key light a city alight leaves, 0..1 (1: all of it). By night the
     * key is the Moon's or the walkable night's cool light from the south-east; beside the Great
     * Fire the eye is full of the fire and sees none of it, and the walls it lit stood cold
     * blue-grey between orange neighbours (the walkthrough of 2026-12-24, the Court House wing).
     * city-fire.js says how much is left, each frame, and puts its own light in its place.
     * Stepped (1/50), so a steady fire writes nothing; the hour's own key is untouched.
     */
    setFireKey(k) {
      const v = Math.round(Math.min(1, Math.max(0, Number.isFinite(Number(k)) ? Number(k) : 1)) * 50) / 50;
      if (v === fireKey) return false;
      fireKey = v;
      setKey();
      scene.environmentIntensity = envNow();
      return true;
    },
    get fireKey() { return fireKey; },
    /**
     * T-4161: a lightning flash, 0 (none) to 1 (a near strike): the sky's fill and the sky itself
     * lifted for its moment (lightning.js drives the envelope). Two uniforms; cheap each frame.
     */
    setFlash(k) {
      const f = Math.min(1, Math.max(0, Number(k) || 0));
      if (f === flash) return f;
      flash = f;
      scene.environmentIntensity = envNow();
      sky.material.uniforms.skyExposure.value = skyNow();
      return f;
    },
    get flash() { return flash; },
    /**
     * Point the haze at the sky the visitor is looking at — T-1631, and see
     * HORIZON_RING above for why the fog cannot be one colour.
     *
     * Called once a frame from the render loop, after the walker has moved the
     * camera and before anything is submitted. It is a bearing, a table index
     * and — only when the index moved — a colour copy, so standing still costs
     * nothing and a full turn costs 36 uniform writes.
     *
     * @param {THREE.Camera} camera the camera about to render
     * @returns {boolean} whether the haze colour changed this frame
     */
    aim(camera) {
      if (!ring || !camera || !scene.fog) return false;
      camera.getWorldDirection(aimForward);
      // Bearing from the renderer's north (-Z), the same mapping the sampler
      // used. atan2 of (east, north) rather than of the raw axes, so a camera
      // looking straight down still yields the bearing it is facing.
      const bearing = Math.atan2(aimForward.x, -aimForward.z);
      const turns = bearing / (Math.PI * 2);
      const slot = ((Math.round(turns * HORIZON_RING_STEPS) % HORIZON_RING_STEPS)
        + HORIZON_RING_STEPS) % HORIZON_RING_STEPS;
      if (slot === hazeSlot) return false;
      hazeSlot = slot;
      scene.fog.color.copy(ring[slot]).multiplyScalar(skyHold());
      // T-4613: from the air, toward the horizon as shown (clouds and all); nothing on the ground.
      const aloft = aloftShare();
      if (aloft > 0) scene.fog.color.lerp(_aloft.copy(aloftRing[slot]).multiplyScalar(skyHold()), aloft);
      if (weatherHaze.grey > 0) {
        // T-4161: rain or snow takes the colour out of the distance (a touch darker, too).
        const l = 0.2126 * scene.fog.color.r + 0.7152 * scene.fog.color.g + 0.0722 * scene.fog.color.b;
        scene.fog.color.lerp(_hazeGrey.setRGB(l * 0.94, l * 0.95, l * 0.97), weatherHaze.grey);
      }
      if (coal.tintK > 0) {
        // T-4180: the 1871 coal smoke's warm grey-brown, at the sky's own brightness
        const l = 0.2126 * scene.fog.color.r + 0.7152 * scene.fog.color.g + 0.0722 * scene.fog.color.b;
        scene.fog.color.lerp(_hazeGrey.setRGB(l * coal.tint[0], l * coal.tint[1], l * coal.tint[2]), coal.tintK);
      }
      return true;
    },
    /** The environment map this rig installed, and the fill it delivers. */
    get environment() { return envRT.texture; },
    skyFill: FILL_UP.slice(), envIntensity: ENV_INTENSITY,
    /**
     * R-W3b(a). The shadow rig as a claim rather than as three internals: how
     * far from the visitor a shadow can be cast, and how coarsely it is
     * resolved. A gate reading `light.shadow.camera.right` reads the same
     * number, but reading it here is reading what this module MEANT.
     */
    shadowRig,
    /**
     * Harness only — set the reach and report what took effect.
     *
     * It exists because of R-A1's finding: an assertion that the rig carries a
     * documented reach passes identically whether the reach reaches the screen
     * or reaches nothing. The gate winds the reach back to the pre-R-W3b(a)
     * ±60 m, photographs the same held frame and requires it to CHANGE — which
     * is a thing you cannot ask without being able to move the number.
     */
    setShadowReach(metres) {
      const r = Math.max(1, Number(metres) || 0);
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
      cam.updateProjectionMatrix();
      light.shadow.needsUpdate = true;
      shadowRig.reachM = r;
      shadowRig.texelM = (2 * r) / light.shadow.mapSize.x;
      return r;
    },
    /**
     * THE SCENE-DETAIL RIG — T-0115. The reach AND the map together, so the
     * TEXEL is what stays fixed.
     *
     * `setShadowReach` above moves the box and leaves the map alone, which is
     * exactly what the gate's liveness check wants: wind the reach back, watch
     * the frame change, wind it forward. It is the wrong instrument for a
     * detail level, because a level that halves the box and keeps a 4096² map
     * pays the same fill and the same memory for a smaller shadow — it buys
     * nothing except a shorter reach. Halving the map with the box is what
     * makes the step affordable, and it holds the one number the block by
     * `light.shadow` says must hold: 2·120/2048 is 11.7 cm on desktop and
     * 2·120/1024 is 23.4 cm on a phone, both the texel this rig has resolved
     * since R-W3b(a). Nothing a visitor stands next to gets softer; what the
     * step costs is reach, and it costs it where the visitor asked for a
     * cheaper frame.
     *
     * T-4174: `mapScale` is Ultra's (ultra.js ULTRA.shadowMapScale): the same reach on a
     * finer map, held under the context's largest texture. Every tier below it passes 1.
     *
     * @param {number} metres half-width of the box, in metres
     * @param {number} [mapScale] the map against this tier's own, at the same reach
     * @returns {{reachM:number, mapSize:number, texelM:number}} what took effect
     */
    setShadowRig(metres, mapScale = 1) {
      const r = Math.max(1, Number(metres) || 0);
      const scale = Number.isFinite(mapScale) && mapScale > 0 ? mapScale : 1;
      const maxMap = renderer.capabilities?.maxTextureSize || 4096;
      const map = Math.min(scale === 1 ? Infinity : maxMap,
        Math.max(512, Math.round(baseMap * scale * (r / SHADOW_REACH_M))));
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
      cam.updateProjectionMatrix();
      if (map !== light.shadow.mapSize.x) {
        // A shadow map is sized at allocation, so the old render target has to
        // go before three will build one at the new size. Disposing without
        // clearing the handle leaves three re-using a destroyed texture.
        light.shadow.mapSize.setScalar(map);
        light.shadow.map?.dispose();
        light.shadow.map = null;
        // A paced frame still needs a new depth target before its colour pass.
        renderer.shadowMap.needsUpdate = true;
      }
      light.shadow.needsUpdate = true;
      shadowRig.reachM = r;
      shadowRig.mapSize = map;
      shadowRig.texelM = (2 * r) / map;
      // T-3054: the biases hold their fraction of the texel the map just took.
      Object.assign(light.shadow, shadowBiasFor(shadowRig.texelM));
      return { reachM: r, mapSize: map, texelM: shadowRig.texelM };
    },
    /**
     * K24. The visitor's brightness aid, in stops above the calibrated grade.
     *
     * T-3428: up to two stops (4x), split between the exposure, the sky fill and
     * a hold on the sky — see BASE_EXPOSURE. It moves no material and no record,
     * so it cannot become a second reconstruction, and dropping it back to 0
     * returns the calibrated frame exactly, which is the third assertion the
     * smoke takes of it.
     *
     * @param {number} stops 0 = calibrated, clamped to [0, MAX_BRIGHTNESS_STOPS]
     */
    setBrightness(stops) {
      const s = Math.min(MAX_BRIGHTNESS_STOPS, Math.max(0, Number(stops) || 0));
      if (s === brightness) return s;
      brightness = s;
      applyGrade();
      return s;
    },
    /** The aid's current position, so a gate can assert it rather than assume it. */
    get brightness() { return brightness; },
    /**
     * T-4068: how far in from the street the eye is, 0 (the street) to 1 (a room), eased by
     * the door transition (interior-entry.js). Moves the exposure and the fill only (see
     * INDOOR_EXPOSURE_STOPS), two uniforms, so it is cheap every frame; 0 is the calibrated
     * frame exactly.
     */
    setIndoor(mix) {
      const m = Math.min(1, Math.max(0, Number(mix) || 0));
      if (m === indoor) return m;
      indoor = m;
      renderer.toneMappingExposure = exposureNow();
      scene.environmentIntensity = envNow();
      return m;
    },
    get indoor() { return indoor; },
    /**
     * T-4072: how many stops the eye opens by inside, metered from the room's own light
     * (interiors/lib/light.mjs meterStops); null goes back to T-4068's fixed INDOOR_EXPOSURE_STOPS.
     * One uniform, so it is cheap every frame.
     */
    setIndoorStops(stops) {
      const s = stops === null || stops === undefined || !Number.isFinite(Number(stops)) ? null : Number(stops);
      if (s === indoorStops) return s;
      indoorStops = s;
      if (indoor > 0) renderer.toneMappingExposure = exposureNow();
      return s;
    },
    get indoorStops() { return indoorStops ?? INDOOR_EXPOSURE_STOPS; },
    /**
     * T-4072: the street's light as a room's windows see it, for interiors/lib/light.mjs, all
     * linear rgb in scene units: key (the sun's or the night key's irradiance square to it) and
     * keyDir (toward it, [east, north, up]), fillUp (the sky's on a level surface, the fill as
     * world.js installs it, before setIndoor's), ground (the street's radiance), exposure (the
     * street's, before setIndoor's), sunK and nightK (time-of-day.js's grade).
     */
    interiorDaylight() {
      const k = light.intensity;
      return {
        key: [light.color.r * k, light.color.g * k, light.color.b * k],
        keyDir: [dir.x, -dir.z, dir.y],
        fillUp: FILL_UP.map((v) => v * grade.fillK * grade.envBoost * fillLift()),
        ground: [groundMat.color.r, groundMat.color.g, groundMat.color.b],
        exposure: BASE_EXPOSURE * (2 ** (brightness * BRIGHT_EXPOSURE_SHARE)) * grade.adapt,
        sunK: grade.sunK, nightK: grade.nightK,
      };
    },
    /** The calibrated position, named so the HUD does not restate the number. */
    baseExposure: BASE_EXPOSURE,
    maxBrightnessStops: MAX_BRIGHTNESS_STOPS,
    /** Keep the shadow frustum on the walker, quantised onto its own texel grid
     *  (R-BUG6 — see `centreFor`). Cheap; call every frame. */
    follow(position) {
      lastFollow.copy(position);
      light.target.position.copy(centreFor(position));
      light.target.updateMatrixWorld();
      offset.copy(dir).multiplyScalar(320);
      light.position.copy(light.target.position).add(offset);
      light.updateMatrixWorld();
    },
    /**
     * T-3553 (Kevin, 2026-12-01, aboard Nolan's wagon: "the horse leader and the top of the
     * tails and part of the horses are jittery"). R-BUG6's lattice is anchored to the WORLD,
     * which is right for everything that stands still. A visitor carried by a team, a saddle
     * or a boat travels with the horses, the teamster and the wagon beside the eye, so those
     * slide through the world's lattice at the team's pace: every shadow edge on them (a tail
     * on a rump, a harness strap, a hat brim) is re-quantised to the next 11.7 cm texel (23.4
     * cm on a phone) as they go, which is the jitter. Carried, the box rides with the visitor
     * unquantised, so what travels with them holds still in the lattice and their shadows hold
     * still on them; the street's own shadows, going by anyway, are the ones re-quantised.
     * On foot the world-anchored lattice is back the next frame.
     */
    setCarried(on) {
      const carried = !!on;
      if (shadowRig.carried === carried) return false;
      shadowRig.carried = carried;
      light.shadow.needsUpdate = true;
      return true;
    },
    /**
     * Harness only — R-BUG6's own liveness handle, and it exists for the reason
     * R-A1 wrote down: "the box did not move" passes identically on a rig that
     * quantises and on a rig whose `follow` is never called, so the gate takes
     * the same millimetre with this off and requires the box to MOVE. It is also
     * how `--box-drift` photographs the before state on the shipped build.
     */
    setShadowSnap(on) {
      shadowRig.snapped = !!on;
      light.shadow.needsUpdate = true;
      return shadowRig.snapped;
    },
    describe() {
      return `sun ${sun.elevationDeg.toFixed(1)}° up, bearing ${sun.azimuthDeg.toFixed(1)}°`
        + ` (${sunTime} local mean time, ${sunDate})`;
    },
    /** The date the sun is computed for: the scene's own, unless the Season setting moved it. */
    get sunDate() { return sunDate; },
    /** T-3331: the hour the sun is computed for, 'HH:MM' local mean solar time. */
    get sunTime() { return sunTime; },
    /** The scene's own hour, which the Time of day's `daytime` names. */
    sceneTime,
    /** T-3331: the grade in force (time-of-day.js gradeAt) and the exposure the eye adds. */
    get grade() { return grade; },
    /**
     * T-3331 — a Time of day value ('HH:MM' or a name) as the clock time it stands
     * for on `date` (default the date in force): daybreak and sunset are solved
     * against that date's sun.
     */
    resolveTime(value, date = sunDate) {
      const elevationAt = (min) => solarPosition({
        lat: datum.origin_lat, lon: datum.origin_lon, date,
        localMeanTime: `${Math.floor(min / 60)}:${min % 60}`,
      }).elevationDeg;
      return resolveTime(value, { sceneTime, elevationAt });
    },
    /**
     * T-2481 + T-3331 — move the sun to a date and an hour: its bearing and height,
     * the sky, the key, the fill baked from them, the horizon haze sampled off that
     * sky and the shadow lattice. One PMREM bake and one horizon sample, on a
     * change only.
     * @param {object} o
     * @param {string} [o.date] 'YYYY-MM-DD'; empty is the scene's own date; undefined keeps it
     * @param {string} [o.time] 'HH:MM'; empty is the scene's own hour; undefined keeps it
     * @returns {boolean} whether anything moved
     */
    setSun({ date, time } = {}) {
      const wantDate = date === undefined ? sunDate : (date || sceneJson.target_date);
      const wantTime = time === undefined ? sunTime
        : (minutesOf(time) !== null ? time : sceneTime);
      if (wantDate === sunDate && wantTime === sunTime) return false;
      sunDate = wantDate;
      sunTime = wantTime;
      sun = solarPosition({
        lat: datum.origin_lat, lon: datum.origin_lon, date: sunDate, localMeanTime: sunTime,
      });
      applyGrade();
      const old = envRT;
      envRT = atCalibratedSky(bakeEnvironment);
      scene.environment = envRT.texture;
      old.dispose();
      // A scene's own hour is not necessarily the measured July 1835 timestamp.
      // Keep its guard exactly there; every other sky supplies its own haze.
      ring = atCalibratedSky(() => withoutClouds(() => sampleHorizonRing(renderer, probeSky, [], isHorizonReference(sunDate, sunTime)))) ?? ring;
      // T-4613: another hour's sky; the ring from the air is read afresh the next time the eye is up.
      aloftRing = null; aloftReadAt = -Infinity; aloftReads = 0;
      hazeSlot = -1;
      snapBasis();
      this.follow(lastFollow);
      light.shadow.needsUpdate = true;
      return true;
    },
    /** T-2481 — the Season's date, at the hour in force. */
    setSunDate(date) { return this.setSun({ date: date || '' }); },
    /** T-3331 — the Time of day's hour, on the date in force. */
    setSunTime(time) { return this.setSun({ time: time || '' }); },
    dispose() {
      streetShadows(false);
      nightSky?.dispose();
      clouds?.dispose();
      envRT.dispose();
      pmrem.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      sky.geometry.dispose();
      probeSky.material.dispose();
      sky.material.dispose();
    },
  };
}

/**
 * T-4163 (the 1871 desktop memory row, 2026-12-12). THE SUN'S SHADOW MAP KEEPS NO COLOUR WORTH
 * HAVING. three (0.185) makes a directional light's PCF map as a render target with a depth
 * texture, which is all the lit shaders sample (`shadow.map.depthTexture || shadow.map.texture`),
 * and with the render target's default RGBA8 colour texture beside it, the same size, which the
 * shadow pass writes and nothing ever reads: 64 MB of GPU memory at a desktop's 4096², 16 MB at
 * a phone's 2048². Each map three makes (at boot, and again whenever `setShadowRig` resizes it)
 * is caught as it is assigned and its colour made one byte a texel (R8, colour-renderable in
 * WebGL2): a quarter of the bytes, the depth and so every shadow unchanged. A VSM map (RG half
 * float, which IS read) and a point light's cube are left as three makes them. `?lean-shadow=0`
 * keeps three's own (the before).
 */
function leanShadowColour(shadow) {
  try { if (new URLSearchParams(globalThis.location?.search ?? '').get('lean-shadow') === '0') return; } catch { /* no page */ }
  let map = shadow.map ?? null;
  Object.defineProperty(shadow, 'map', {
    configurable: true, enumerable: true,
    get() { return map; },
    set(value) {
      const t = value?.isWebGLRenderTarget && !value.isWebGLCubeRenderTarget ? value.texture : null;
      if (t && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType) {
        t.format = THREE.RedFormat;
        t.generateMipmaps = false;
      }
      map = value;
    },
  });
}
